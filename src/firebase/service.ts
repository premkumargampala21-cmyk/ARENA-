import {
  GoogleAuthProvider,
  User,
  linkWithPopup,
  signInAnonymously,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  where,
} from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import {
  DifficultyId,
  GameModeId,
  GlobalLeaderboardEntry,
  SiteBrandingConfig,
} from '../game/types';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  OperationType,
  auth,
  db,
  handleFirestoreError,
  storage,
} from './client';
import { sanitizeHttpsUrl, sanitizeTextInput } from '../game/sanitize';

export interface CloudPlayerRecord {
  uid: string;
  displayName: string;
  photoURL: string;
  countryCode: string;
  bestScore: number;
  bestByDifficulty: Record<DifficultyId, number>;
  totalGames: number;
  unlockedLevels: DifficultyId[];
  completedLevels: DifficultyId[];
  achievementsCount: number;
  isModerated: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface CloudScoreRecord {
  scoreId: string;
  uid: string;
  displayName: string;
  score: number;
  difficulty: DifficultyId;
  gameMode: GameModeId;
  durationSeconds: number;
  createdAt?: string;
}

export function detectCountryCode(): string {
  try {
    const locale = navigator.language || 'en-IN';
    const parts = locale.split('-');
    const region = (parts[1] || 'IN').toUpperCase().replace(/[^A-Z0-9-]/g, '');
    return region.length >= 2 && region.length <= 8 ? region : 'IN';
  } catch {
    return 'IN';
  }
}

export function isVerifiedAdminUser(user: User | null): boolean {
  if (!user) return false;
  return Boolean(
    user.emailVerified && user.email === BOOTSTRAPPED_ADMIN_EMAIL,
  );
}

export async function checkIsAdmin(user: User | null): Promise<boolean> {
  if (!user) return false;
  if (isVerifiedAdminUser(user)) return true;
  try {
    const snap = await getDoc(doc(db, 'admins', user.uid));
    return snap.exists();
  } catch {
    return false;
  }
}

export async function tryAnonymousSignIn(): Promise<{
  user: User | null;
  anonymousDisabled: boolean;
  errorMessage?: string;
}> {
  if (auth.currentUser) {
    return { user: auth.currentUser, anonymousDisabled: false };
  }
  try {
    const cred = await signInAnonymously(auth);
    return { user: cred.user, anonymousDisabled: false };
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code || '';
    const isDisabled =
      code === 'auth/operation-not-allowed' ||
      code === 'auth/admin-restricted-operation' ||
      code === 'auth/configuration-not-found';
    return {
      user: null,
      anonymousDisabled: isDisabled,
      errorMessage: err instanceof Error ? err.message : String(err),
    };
  }
}

export async function signInOrLinkGoogle(): Promise<User> {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });

  if (auth.currentUser && auth.currentUser.isAnonymous) {
    try {
      const linked = await linkWithPopup(auth.currentUser, provider);
      return linked.user;
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      if (
        code === 'auth/credential-already-in-use' ||
        code === 'auth/email-already-in-use'
      ) {
        const res = await signInWithPopup(auth, provider);
        return res.user;
      }
      throw err;
    }
  }

  const res = await signInWithPopup(auth, provider);
  return res.user;
}

export async function signOutAccount(): Promise<void> {
  await signOut(auth);
}

function timestampToIso(val: unknown): string {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

/**
 * Compresses a dataUrl image to JPEG and uploads to Firebase Storage.
 * Returns HTTPS download URL on success, or empty string if Storage is unavailable/unconfigured.
 */
export async function uploadCompressedAssetToStorage(
  storagePath: string,
  dataUrl: string,
  maxDimension = 256,
  quality = 0.82,
): Promise<string> {
  try {
    const blob = await compressDataUrlToBlob(dataUrl, maxDimension, quality);
    if (!blob) return '';
    const storageRef = ref(storage, storagePath);
    await uploadBytes(storageRef, blob, {
      contentType: 'image/jpeg',
      cacheControl: 'public, max-age=86400',
    });
    const url = await getDownloadURL(storageRef);
    return url.startsWith('https://') && url.length <= 500 ? url : '';
  } catch {
    // Graceful fallback if Firebase Storage bucket rules or service aren't enabled yet
    return '';
  }
}

function compressDataUrlToBlob(
  dataUrl: string,
  maxDim: number,
  quality: number,
): Promise<Blob | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(
        1,
        maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1),
      );
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(null);
        return;
      }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      canvas.toBlob((b) => resolve(b), 'image/jpeg', quality);
    };
    img.onerror = () => resolve(null);
    img.src = dataUrl;
  });
}

/**
 * Subscribe to the live public global leaderboard (real Firestore records only, zero fake data).
 */
export function subscribeGlobalLeaderboard(
  onUpdate: (entries: GlobalLeaderboardEntry[]) => void,
  onError?: (err: unknown) => void,
): () => void {
  const path = 'leaderboard';
  const q = query(
    collection(db, path),
    where('isPublic', '==', true),
    limit(100),
  );

  return onSnapshot(
    q,
    (snap) => {
      const list: GlobalLeaderboardEntry[] = [];
      snap.forEach((docSnap) => {
        const d = docSnap.data();
        if (typeof d.displayName === 'string' && typeof d.bestScore === 'number') {
          list.push({
            uid: docSnap.id,
            displayName: d.displayName,
            photoURL: typeof d.photoURL === 'string' ? d.photoURL : '',
            bestScore: d.bestScore,
            bestDifficulty: (d.bestDifficulty as DifficultyId) || 'easy',
            bestMode: (d.bestMode as GameModeId) || 'classic',
            countryCode: typeof d.countryCode === 'string' ? d.countryCode : 'IN',
            updatedAt: timestampToIso(d.updatedAt),
          });
        }
      });

      list.sort((a, b) => {
        if (b.bestScore !== a.bestScore) return b.bestScore - a.bestScore;
        return a.updatedAt.localeCompare(b.updatedAt);
      });
      onUpdate(list);
    },
    (err) => {
      if (onError) {
        onError(err);
      } else {
        handleFirestoreError(err, OperationType.LIST, path);
      }
    },
  );
}

/**
 * Fetch global admin-managed FREE LOOMS branding config once on boot.
 */
export async function fetchSiteBranding(): Promise<SiteBrandingConfig | null> {
  const path = 'siteConfig/branding';
  try {
    const snap = await getDoc(doc(db, 'siteConfig', 'branding'));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      collegeName:
        sanitizeTextInput(d.collegeName, 60) || 'SKYFACE SAGA',
      officialLogoURL: sanitizeHttpsUrl(d.officialLogoURL, 500),
      campusBgURL: sanitizeHttpsUrl(d.campusBgURL, 500),
      gameLogoURL: sanitizeHttpsUrl(d.gameLogoURL, 500),
    };
  } catch {
    return null;
  }
}

/**
 * Ensure player document exists in Firestore and sync displayName / photoURL safely.
 */
export async function upsertPlayerIdentity(params: {
  uid: string;
  displayName: string;
  photoURL: string;
  countryCode: string;
  bestScore: number;
  bestByDifficulty: Record<DifficultyId, number>;
  totalGames: number;
  unlockedLevels: DifficultyId[];
  completedLevels: DifficultyId[];
  achievementsCount: number;
}): Promise<void> {
  const playerRef = doc(db, 'players', params.uid);
  const lbRef = doc(db, 'leaderboard', params.uid);
  const safePhoto =
    params.photoURL.startsWith('https://') && params.photoURL.length <= 500
      ? params.photoURL
      : '';

  try {
    await runTransaction(db, async (tx) => {
      const [pSnap, lSnap] = await Promise.all([tx.get(playerRef), tx.get(lbRef)]);

      if (!pSnap.exists()) {
        tx.set(playerRef, {
          uid: params.uid,
          displayName: params.displayName,
          photoURL: safePhoto,
          countryCode: params.countryCode,
          bestScore: Math.max(0, Math.floor(params.bestScore)),
          bestByDifficulty: {
            easy: Math.max(0, Math.floor(params.bestByDifficulty.easy || 0)),
            medium: Math.max(0, Math.floor(params.bestByDifficulty.medium || 0)),
            hard: Math.max(0, Math.floor(params.bestByDifficulty.hard || 0)),
            extreme: Math.max(0, Math.floor(params.bestByDifficulty.extreme || 0)),
          },
          totalGames: Math.max(0, Math.floor(params.totalGames)),
          unlockedLevels: params.unlockedLevels.slice(0, 4),
          completedLevels: params.completedLevels.slice(0, 4),
          achievementsCount: Math.max(0, Math.floor(params.achievementsCount)),
          isModerated: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.update(playerRef, {
          displayName: params.displayName,
          photoURL: safePhoto,
          countryCode: params.countryCode,
          updatedAt: serverTimestamp(),
        });
      }

      if (lSnap.exists()) {
        tx.update(lbRef, {
          displayName: params.displayName,
          photoURL: safePhoto,
          countryCode: params.countryCode,
          updatedAt: serverTimestamp(),
        });
      }
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `players/${params.uid}`);
  }
}

const sessionProofMap = new Map<string, string>();

async function buildOptionalAuthHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  try {
    const user = auth.currentUser;
    if (user) {
      const idToken = await user.getIdToken();
      if (idToken) {
        headers.Authorization = `Bearer ${idToken}`;
      }
    }
  } catch {
    // Fallback to sessionProof when user token is unavailable
  }
  return headers;
}

/**
 * Start a server-tracked flight session before gameplay begins.
 */
export async function startServerFlightSession(params: {
  uid: string;
  difficulty: DifficultyId;
  gameMode: GameModeId;
}): Promise<string | null> {
  try {
    const headers = await buildOptionalAuthHeaders();
    const res = await fetch('/api/game/session/start', {
      method: 'POST',
      headers,
      body: JSON.stringify(params),
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (typeof data.sessionId === 'string') {
      if (typeof data.sessionProof === 'string') {
        sessionProofMap.set(data.sessionId, data.sessionProof);
      }
      return data.sessionId;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Validate completed run on the Express backend and atomically record score + monotonic leaderboard update in Firestore.
 */
export async function submitValidatedGlobalScore(params: {
  sessionId: string | null;
  uid: string;
  displayName: string;
  photoURL: string;
  countryCode: string;
  score: number;
  difficulty: DifficultyId;
  gameMode: GameModeId;
  durationSeconds: number;
  obstaclesCleared: number;
  enemiesDefeated: number;
  quizCorrect: number;
  bestByDifficulty: Record<DifficultyId, number>;
  unlockedLevels: DifficultyId[];
  completedLevels: DifficultyId[];
  achievementsCount: number;
}): Promise<{
  verified: boolean;
  cloudSynced: boolean;
  error?: string;
}> {
  if (!params.sessionId) {
    return {
      verified: false,
      cloudSynced: false,
      error: 'No active validation session for this flight.',
    };
  }

  // Step 1: Server-side plausibility & anti-replay validation
  let validationData: {
    valid: boolean;
    scoreId?: string;
    validatedScore?: number;
    validatedDuration?: number;
    sessionToken?: string;
    error?: string;
  };
  try {
    const headers = await buildOptionalAuthHeaders();
    const sessionProof = sessionProofMap.get(params.sessionId) || '';
    sessionProofMap.delete(params.sessionId);

    const res = await fetch('/api/game/session/validate', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        sessionId: params.sessionId,
        sessionProof,
        uid: params.uid,
        score: params.score,
        difficulty: params.difficulty,
        gameMode: params.gameMode,
        durationSeconds: params.durationSeconds,
        obstaclesCleared: params.obstaclesCleared,
        enemiesDefeated: params.enemiesDefeated,
        quizCorrect: params.quizCorrect,
      }),
    });
    validationData = await res.json();
    if (!res.ok || !validationData.valid || !validationData.sessionToken || !validationData.scoreId) {
      return {
        verified: false,
        cloudSynced: false,
        error: validationData.error || 'Server score validation failed.',
      };
    }
  } catch {
    return {
      verified: false,
      cloudSynced: false,
      error: 'Score validation server unreachable.',
    };
  }

  const scoreId = validationData.scoreId;
  const validatedScore = validationData.validatedScore ?? params.score;
  const validatedDuration = validationData.validatedDuration ?? params.durationSeconds;
  const sessionToken = validationData.sessionToken;
  const safePhoto = sanitizeHttpsUrl(params.photoURL, 500);

  // Step 2: Atomic Firestore transaction — record score ledger + monotonic player/leaderboard updates
  const scoreRef = doc(db, 'scores', scoreId);
  const playerRef = doc(db, 'players', params.uid);
  const lbRef = doc(db, 'leaderboard', params.uid);

  try {
    await runTransaction(db, async (tx) => {
      const [pSnap, lSnap] = await Promise.all([tx.get(playerRef), tx.get(lbRef)]);

      // Immutable validated score record
      tx.set(scoreRef, {
        scoreId,
        uid: params.uid,
        displayName: params.displayName,
        score: validatedScore,
        difficulty: params.difficulty,
        gameMode: params.gameMode,
        durationSeconds: validatedDuration,
        sessionToken,
        createdAt: serverTimestamp(),
      });

      const prevPlayer = pSnap.exists() ? pSnap.data() : null;
      const prevBest = typeof prevPlayer?.bestScore === 'number' ? prevPlayer.bestScore : 0;
      const nextBest = Math.max(prevBest, validatedScore);
      const prevGames = typeof prevPlayer?.totalGames === 'number' ? prevPlayer.totalGames : 0;

      const mergedDiffs: Record<DifficultyId, number> = {
        easy: Math.max(prevPlayer?.bestByDifficulty?.easy || 0, params.bestByDifficulty.easy || 0),
        medium: Math.max(prevPlayer?.bestByDifficulty?.medium || 0, params.bestByDifficulty.medium || 0),
        hard: Math.max(prevPlayer?.bestByDifficulty?.hard || 0, params.bestByDifficulty.hard || 0),
        extreme: Math.max(prevPlayer?.bestByDifficulty?.extreme || 0, params.bestByDifficulty.extreme || 0),
      };

      if (!pSnap.exists()) {
        tx.set(playerRef, {
          uid: params.uid,
          displayName: params.displayName,
          photoURL: safePhoto,
          countryCode: params.countryCode,
          bestScore: nextBest,
          bestByDifficulty: mergedDiffs,
          totalGames: prevGames + 1,
          unlockedLevels: params.unlockedLevels.slice(0, 4),
          completedLevels: params.completedLevels.slice(0, 4),
          achievementsCount: params.achievementsCount,
          isModerated: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.update(playerRef, {
          displayName: params.displayName,
          photoURL: safePhoto,
          countryCode: params.countryCode,
          bestScore: nextBest,
          bestByDifficulty: mergedDiffs,
          totalGames: prevGames + 1,
          unlockedLevels: params.unlockedLevels.slice(0, 4),
          completedLevels: params.completedLevels.slice(0, 4),
          achievementsCount: params.achievementsCount,
          updatedAt: serverTimestamp(),
        });
      }

      const prevLb = lSnap.exists() ? lSnap.data() : null;
      const prevLbBest = typeof prevLb?.bestScore === 'number' ? prevLb.bestScore : 0;
      const finalLbBest = Math.max(prevLbBest, validatedScore);
      const beatLbRecord = !lSnap.exists() || validatedScore >= prevLbBest;

      if (!lSnap.exists()) {
        tx.set(lbRef, {
          uid: params.uid,
          displayName: params.displayName,
          photoURL: safePhoto,
          bestScore: finalLbBest,
          bestDifficulty: params.difficulty,
          bestMode: params.gameMode,
          countryCode: params.countryCode,
          isPublic: true,
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.update(lbRef, {
          displayName: params.displayName,
          photoURL: safePhoto,
          bestScore: finalLbBest,
          bestDifficulty: beatLbRecord ? params.difficulty : (prevLb?.bestDifficulty || 'easy'),
          bestMode: beatLbRecord ? params.gameMode : (prevLb?.bestMode || 'classic'),
          countryCode: params.countryCode,
          updatedAt: serverTimestamp(),
        });
      }
    });

    return { verified: true, cloudSynced: true };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `scores/${scoreId}`);
  }
}

/* ============================================================================
 * ADMIN DASHBOARD OPERATIONS (Protected by Firestore isAdmin() rules)
 * ========================================================================== */

export async function fetchAdminDashboardData(): Promise<{
  players: CloudPlayerRecord[];
  recentScores: CloudScoreRecord[];
}> {
  try {
    const [playersSnap, scoresSnap] = await Promise.all([
      getDocs(query(collection(db, 'players'), limit(100))),
      getDocs(
        query(collection(db, 'scores'), orderBy('createdAt', 'desc'), limit(25)),
      ),
    ]);

    const players: CloudPlayerRecord[] = [];
    playersSnap.forEach((docSnap) => {
      const d = docSnap.data();
      players.push({
        uid: docSnap.id,
        displayName: String(d.displayName || 'Player'),
        photoURL: String(d.photoURL || ''),
        countryCode: String(d.countryCode || 'IN'),
        bestScore: Number(d.bestScore || 0),
        bestByDifficulty: d.bestByDifficulty || {
          easy: 0,
          medium: 0,
          hard: 0,
          extreme: 0,
        },
        totalGames: Number(d.totalGames || 0),
        unlockedLevels: Array.isArray(d.unlockedLevels)
          ? d.unlockedLevels
          : ['easy'],
        completedLevels: Array.isArray(d.completedLevels)
          ? d.completedLevels
          : [],
        achievementsCount: Number(d.achievementsCount || 0),
        isModerated: Boolean(d.isModerated),
        createdAt: timestampToIso(d.createdAt),
        updatedAt: timestampToIso(d.updatedAt),
      });
    });

    players.sort((a, b) => b.bestScore - a.bestScore);

    const recentScores: CloudScoreRecord[] = [];
    scoresSnap.forEach((docSnap) => {
      const d = docSnap.data();
      recentScores.push({
        scoreId: docSnap.id,
        uid: String(d.uid || ''),
        displayName: String(d.displayName || 'Player'),
        score: Number(d.score || 0),
        difficulty: (d.difficulty as DifficultyId) || 'easy',
        gameMode: (d.gameMode as GameModeId) || 'classic',
        durationSeconds: Number(d.durationSeconds || 0),
        createdAt: timestampToIso(d.createdAt),
      });
    });

    return { players, recentScores };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'players');
  }
}

export async function adminModeratePlayer(params: {
  targetUid: string;
  newDisplayName?: string;
  clearPhoto?: boolean;
}): Promise<void> {
  const playerRef = doc(db, 'players', params.targetUid);
  const lbRef = doc(db, 'leaderboard', params.targetUid);

  try {
    await runTransaction(db, async (tx) => {
      const [pSnap, lSnap] = await Promise.all([tx.get(playerRef), tx.get(lbRef)]);
      if (!pSnap.exists()) return;
      const pData = pSnap.data();
      const nextName = params.newDisplayName ?? pData.displayName;
      const nextPhoto = params.clearPhoto ? '' : pData.photoURL;

      tx.update(playerRef, {
        displayName: nextName,
        photoURL: nextPhoto,
        isModerated: true,
        updatedAt: serverTimestamp(),
      });

      if (lSnap.exists()) {
        tx.update(lbRef, {
          displayName: nextName,
          photoURL: nextPhoto,
          updatedAt: serverTimestamp(),
        });
      }
    });
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `players/${params.targetUid}`,
    );
  }
}

export async function adminSaveSiteBranding(
  uid: string,
  branding: SiteBrandingConfig,
): Promise<void> {
  const path = 'siteConfig/branding';
  try {
    await setDoc(doc(db, 'siteConfig', 'branding'), {
      collegeName: sanitizeTextInput(branding.collegeName, 60) || 'SKYFACE SAGA',
      officialLogoURL: sanitizeHttpsUrl(branding.officialLogoURL, 500),
      campusBgURL: sanitizeHttpsUrl(branding.campusBgURL, 500),
      gameLogoURL: sanitizeHttpsUrl(branding.gameLogoURL, 500),
      updatedBy: uid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
