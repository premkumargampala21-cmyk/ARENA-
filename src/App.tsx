import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import { auth, testConnection } from './firebase/client';
import {
  checkIsAdmin,
  detectCountryCode,
  fetchSiteBranding,
  signInOrLinkGoogle,
  signOutAccount,
  startServerFlightSession,
  submitValidatedGlobalScore,
  subscribeGlobalLeaderboard,
  tryAnonymousSignIn,
  uploadCompressedAssetToStorage,
  upsertPlayerIdentity,
} from './firebase/service';
import { AdminDashboardScreen } from './components/AdminDashboardScreen';
import {
  AchievementsScreen,
  LeaderboardScreen,
  ProfileScreen,
  SettingsScreen,
} from './components/CommunityAndSettingsScreens';
import { FaceScannerScreen } from './components/FaceScannerScreen';
import { GameCanvas } from './components/GameCanvas';
import { GlobalLeaderboardSidebar } from './components/GlobalLeaderboardSidebar';
import { GameOverModal, PauseModal } from './components/LevelsAndModals';
import { RegistrationScreen } from './components/RegistrationScreen';
import { SagaLevelMapScreen } from './components/SagaLevelMapScreen';
import { ShopScreen, TasksScreen } from './components/ShopAndTasksScreens';
import { VoiceStudioScreen } from './components/VoiceStudioScreen';
import {
  MainMenuScreen,
  WelcomeScreen,
} from './components/WelcomeAndMenuScreens';
import { DailySpinScreen } from './components/DailySpinScreen';
import { WorldChallengeScreen } from './components/WorldChallengeScreen';
import { audioEngine } from './game/audio';
import { getSagaLevelConfig } from './game/config';
import {
  SpinWheelSlice,
  applyDailySpinReward,
  claimDailyStreakReward,
  claimMilestoneChest,
  getDailyStreakState,
  getSpinAvailability,
} from './game/rewards';
import {
  computeGlobalLeaderboardPage,
  evaluateLevelProgression,
  evaluateNewAchievements,
  evaluateSagaLevelCompletion,
} from './game/rules';
import {
  claimTaskReward,
  computeRunCoinReward,
  getClaimableTaskCount,
  purchaseOrEquipSkin,
  purchaseOrEquipTrail,
} from './game/shop';
import {
  loadCustomCampusBg,
  loadCustomCollegeLogo,
  loadCustomGameLogo,
  loadLocalFaceAvatar,
  loadProfile,
  loadSettings,
  resetLocalPlayerProgress,
  saveCustomCampusBg,
  saveCustomCollegeLogo,
  saveCustomGameLogo,
  saveLocalFaceAvatar,
  saveProfile,
  saveSettings,
} from './game/storage';
import {
  AppSettings,
  ArmedBoosters,
  BirdSkinId,
  BirdTrailId,
  BoosterId,
  DifficultyId,
  GameModeId,
  GlobalLeaderboardEntry,
  PlayerProfile,
  RunSummary,
  RunTelemetry,
  ScreenId,
  SiteBrandingConfig,
  WorldChallengeMatch,
  WorldPresenceSnapshot,
} from './game/types';
import {
  evaluateWorldChallengeOutcome,
  getCountryInfo,
} from './game/worldChallenge';
import { DIALOGUE_STYLE_META } from './voice/dialogueCatalog';
import {
  ActiveVoiceSubtitle,
  VoicePreferences,
  VoicePreloadState,
} from './voice/types';
import { VOICE_PACK_META } from './voice/voiceRules';
import {
  audioManager,
  cinematicVoiceEngine,
  loadPlayerVoicePreferences,
  savePlayerVoicePreferences,
} from './voice/voiceEngine';

function resolveInitialScreen(_profile: PlayerProfile): ScreenId {
  if (typeof window !== 'undefined') {
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      return 'playing';
    }
  }
  return 'welcome';
}

export default function App() {
  const [profile, setProfile] = useState<PlayerProfile>(() => loadProfile());
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());

  // Local device assets + global admin branding merge
  const [faceAvatarUrl, setFaceAvatarUrl] = useState<string | null>(() =>
    loadLocalFaceAvatar(),
  );
  const [localCampusBgUrl, setLocalCampusBgUrl] = useState<string | null>(() =>
    loadCustomCampusBg(),
  );
  const [localLogoUrl, setLocalLogoUrl] = useState<string | null>(() =>
    loadCustomCollegeLogo(),
  );
  const [localGameLogoUrl, setLocalGameLogoUrl] = useState<string | null>(() =>
    loadCustomGameLogo(),
  );
  const [siteBranding, setSiteBranding] = useState<SiteBrandingConfig>({
    collegeName: 'SKYFACE SAGA',
    officialLogoURL: '',
    campusBgURL: '',
    gameLogoURL: '',
  });

  // Firebase Auth & Live Global Leaderboard state
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [anonymousDisabled, setAnonymousDisabled] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [globalLeaderboard, setGlobalLeaderboard] = useState<
    GlobalLeaderboardEntry[]
  >([]);
  const [leaderboardLoading, setLeaderboardLoading] = useState(true);
  const [mobileLeaderboardOpen, setMobileLeaderboardOpen] = useState(false);

  // Active Arcade Navigation, Saga Level (1..20) & Mode State
  const [screen, setScreen] = useState<ScreenId>(() =>
    resolveInitialScreen(profile),
  );
  const [selectedSagaLevel, setSelectedSagaLevel] = useState<number>(() =>
    Math.max(1, profile.highestUnlockedSagaLevel || 1),
  );
  const [selectedDifficulty, setSelectedDifficulty] =
    useState<DifficultyId>('easy');
  const [selectedMode, setSelectedMode] = useState<GameModeId>('classic');
  const [runNonce, setRunNonce] = useState(1);
  const [lastRunSummary, setLastRunSummary] = useState<RunSummary | null>(null);
  const [armedBoosters, setArmedBoosters] = useState<ArmedBoosters>({
    shield: false,
    magnet: false,
    doubleCoins: false,
  });
  const runDoubleCoinsActiveRef = useRef(false);

  // Live World Online Presence & Random 1v1 World Challenge state
  const presenceSessionIdRef = useRef<string>(
    `prs_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36)}`,
  );
  const initialCountry = getCountryInfo(profile.countryCode || detectCountryCode());
  const [worldPresence, setWorldPresence] = useState<WorldPresenceSnapshot>({
    totalOnline: 1,
    countries: [
      {
        countryCode: initialCountry.code,
        countryName: initialCountry.name,
        flag: initialCountry.flag,
        count: 1,
      },
    ],
    players: [],
    updatedAt: new Date().toISOString(),
  });
  const [pendingWorldChallenge, setPendingWorldChallenge] =
    useState<WorldChallengeMatch | null>(null);
  const [activeWorldChallenge, setActiveWorldChallenge] =
    useState<WorldChallengeMatch | null>(null);
  const [loadingWorldChallenge, setLoadingWorldChallenge] = useState(false);
  const recentOpponentIdsRef = useRef<string[]>([]);
  const challengeProofMapRef = useRef<Map<string, string>>(new Map());

  // Active server-tracked flight session ID (prevents replay & score tampering)
  const activeSessionIdRef = useRef<string | null>(null);

  // Per-player independent Telugu Cinematic Voice preferences (scoped by Firebase UID or local playerId)
  const playerVoiceScopeKey = firebaseUser?.uid || profile.playerId;
  const [voicePrefs, setVoicePrefs] = useState<VoicePreferences>(() =>
    loadPlayerVoicePreferences(profile.playerId),
  );
  const [voiceStudioReturnScreen, setVoiceStudioReturnScreen] =
    useState<ScreenId>('welcome');
  const [hubReturnScreen, setHubReturnScreen] = useState<'welcome' | 'menu'>(
    'welcome',
  );

  // Floating Telugu Cinematic Voice Subtitle Banner
  const [activeVoiceSubtitle, setActiveVoiceSubtitle] =
    useState<ActiveVoiceSubtitle | null>(null);

  // Effective branding merges local user override > admin global branding > default
  const effectiveCampusBgUrl =
    localCampusBgUrl || siteBranding.campusBgURL || null;
  const effectiveLogoUrl =
    localLogoUrl || siteBranding.officialLogoURL || null;
  const effectiveGameLogoUrl =
    localGameLogoUrl || siteBranding.gameLogoURL || null;

  // Reload independent voice preferences whenever the active player changes
  useEffect(() => {
    const scopedPrefs = loadPlayerVoicePreferences(playerVoiceScopeKey);
    setVoicePrefs(scopedPrefs);
    cinematicVoiceEngine.updatePreferences(scopedPrefs);
  }, [playerVoiceScopeKey]);

  const [voicePreloadState, setVoicePreloadState] = useState<VoicePreloadState>(
    () => audioManager.getPreloadState(),
  );

  // Sync audio & Telugu cinematic voice engine with settings
  useEffect(() => {
    audioEngine.updateSettings(settings);
    saveSettings(settings);
  }, [settings]);

  useEffect(() => {
    audioManager.updatePreferences(voicePrefs);
    void audioManager.preloadPackCore(voicePrefs);
  }, [voicePrefs]);

  useEffect(() => {
    return audioManager.subscribePreloadState(setVoicePreloadState);
  }, []);

  // Subscribe to Telugu cinematic voice subtitle events
  useEffect(() => {
    let hideTimer: number | null = null;
    const unsub = cinematicVoiceEngine.subscribe((evt) => {
      setActiveVoiceSubtitle(evt);
      if (hideTimer !== null) window.clearTimeout(hideTimer);
      if (evt) {
        hideTimer = window.setTimeout(() => {
          setActiveVoiceSubtitle((curr) =>
            curr?.seqId === evt.seqId ? null : curr,
          );
        }, 4400);
      }
    });
    return () => {
      unsub();
      if (hideTimer !== null) window.clearTimeout(hideTimer);
    };
  }, []);

  // Sync document.body.dataset.state & audio lifecycle across game states
  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.body.dataset.state =
        screen === 'welcome'
          ? 'title'
          : screen === 'playing' || screen === 'paused' || screen === 'gameover'
            ? screen
            : 'hub';
    }
    if (screen === 'paused') {
      audioEngine.pauseMusic();
      cinematicVoiceEngine.pause();
    } else if (screen === 'playing') {
      audioEngine.resumeMusic();
      cinematicVoiceEngine.resume();
    } else if (screen !== 'gameover' && screen !== 'voiceStudio') {
      audioEngine.stopMusic();
      cinematicVoiceEngine.stop();
    } else {
      audioEngine.stopMusic();
    }
  }, [screen]);

  // Live World Online Presence heartbeat (every 20s + clean pagehide disconnect)
  useEffect(() => {
    let active = true;
    const sessionId = presenceSessionIdRef.current;

    const sendHeartbeat = async () => {
      try {
        const res = await fetch('/api/presence/heartbeat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            sessionId,
            nickname: profile.nickname || 'SkyFace Pilot',
            countryCode: profile.countryCode || detectCountryCode(),
            bestScore: profile.highestScore,
            screen,
          }),
        });
        if (res.ok && active) {
          const data = (await res.json()) as WorldPresenceSnapshot;
          if (typeof data?.totalOnline === 'number') {
            setWorldPresence(data);
          }
        }
      } catch {
        // Keep last known presence snapshot on transient network hiccups
      }
    };

    void sendHeartbeat();
    const timer = window.setInterval(sendHeartbeat, 20_000);

    const handleLeave = () => {
      try {
        const blob = new Blob([JSON.stringify({ sessionId })], {
          type: 'application/json',
        });
        navigator.sendBeacon('/api/presence/leave', blob);
      } catch {
        // Ignore unload beacon failures
      }
    };
    window.addEventListener('pagehide', handleLeave);

    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener('pagehide', handleLeave);
    };
  }, [profile.nickname, profile.countryCode, profile.highestScore, screen]);

  const requestRandomWorldChallenge = useCallback(async () => {
    setLoadingWorldChallenge(true);
    try {
      const res = await fetch('/api/challenges/match', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId: presenceSessionIdRef.current,
          playerBestScore: profile.highestScore,
          highestUnlockedSagaLevel: profile.highestUnlockedSagaLevel,
          excludeIds: [
            ...(firebaseUser?.uid ? [firebaseUser.uid] : []),
            ...recentOpponentIdsRef.current.slice(-6),
          ],
          leaderboardSnapshot: globalLeaderboard.slice(0, 30).map((e) => ({
            uid: e.uid,
            displayName: e.displayName,
            countryCode: e.countryCode,
            bestScore: e.bestScore,
            bestMode: e.bestMode,
          })),
        }),
      });
      if (res.ok) {
        const payload = (await res.json()) as {
          match?: WorldChallengeMatch;
          challengeProof?: string;
          presence?: WorldPresenceSnapshot;
        };
        if (payload.match) {
          if (typeof payload.challengeProof === 'string') {
            challengeProofMapRef.current.set(
              payload.match.challengeId,
              payload.challengeProof,
            );
          }
          setPendingWorldChallenge(payload.match);
          recentOpponentIdsRef.current = [
            ...recentOpponentIdsRef.current.slice(-5),
            payload.match.opponentId,
          ];
        }
        if (payload.presence) {
          setWorldPresence(payload.presence);
        }
      }
    } catch {
      // Ignore transient match fetch errors
    } finally {
      setLoadingWorldChallenge(false);
    }
  }, [
    profile.highestScore,
    profile.highestUnlockedSagaLevel,
    firebaseUser?.uid,
    globalLeaderboard,
  ]);

  // Auto-match a random world rival whenever player opens the World Challenge screen
  useEffect(() => {
    if (screen === 'challenge' && !pendingWorldChallenge && !loadingWorldChallenge) {
      void requestRandomWorldChallenge();
    }
  }, [
    screen,
    pendingWorldChallenge,
    loadingWorldChallenge,
    requestRandomWorldChallenge,
  ]);

  // Boot Firebase Auth (Anonymous-first with graceful fallback), testConnection, global branding, and live Leaderboard
  useEffect(() => {
    let cancelled = false;
    testConnection().catch(() => {});

    fetchSiteBranding()
      .then((b) => {
        if (b && !cancelled) setSiteBranding(b);
      })
      .catch(() => {});

    const unsubAuth = onAuthStateChanged(auth, async (user) => {
      if (cancelled) return;
      if (user) {
        setFirebaseUser(user);
        setAnonymousDisabled(false);
        const adminOk = await checkIsAdmin(user);
        if (!cancelled) setIsAdmin(adminOk);
      } else {
        setFirebaseUser(null);
        setIsAdmin(false);
        const anonRes = await tryAnonymousSignIn();
        if (!cancelled && anonRes.anonymousDisabled) {
          setAnonymousDisabled(true);
        }
      }
    });

    const unsubLb = subscribeGlobalLeaderboard(
      (entries) => {
        if (!cancelled) {
          setGlobalLeaderboard(entries);
          setLeaderboardLoading(false);
        }
      },
      () => {
        if (!cancelled) {
          setLeaderboardLoading(false);
        }
      },
    );

    return () => {
      cancelled = true;
      unsubAuth();
      unsubLb();
    };
  }, []);

  const currentUid = firebaseUser?.uid ?? null;

  const liveGlobalRank = useMemo(() => {
    if (!currentUid) return null;
    return computeGlobalLeaderboardPage(
      globalLeaderboard,
      'all',
      currentUid,
      1,
      10,
    ).personalRank;
  }, [globalLeaderboard, currentUid]);

  const claimableTasksCount = useMemo(
    () =>
      getClaimableTaskCount(profile, {
        hasCustomFace: Boolean(faceAvatarUrl),
      }),
    [profile, faceAvatarUrl],
  );

  const handleClaimTask = useCallback(
    (taskId: string) => {
      setProfile((prev) => {
        const res = claimTaskReward(prev, taskId, {
          hasCustomFace: Boolean(faceAvatarUrl),
        });
        if (!res.success) return prev;
        audioEngine.playPowerUp();
        saveProfile(res.nextProfile);
        return res.nextProfile;
      });
    },
    [faceAvatarUrl],
  );

  const handleBuyOrEquipSkin = useCallback((skinId: BirdSkinId) => {
    setProfile((prev) => {
      const res = purchaseOrEquipSkin(prev, skinId);
      if (!res.success) return prev;
      if (res.action === 'purchased') audioEngine.playPowerUp();
      else audioEngine.playClick();
      saveProfile(res.nextProfile);
      return res.nextProfile;
    });
  }, []);

  const handleBuyOrEquipTrail = useCallback((trailId: BirdTrailId) => {
    setProfile((prev) => {
      const res = purchaseOrEquipTrail(prev, trailId);
      if (!res.success) return prev;
      if (res.action === 'purchased') audioEngine.playPowerUp();
      else audioEngine.playClick();
      saveProfile(res.nextProfile);
      return res.nextProfile;
    });
  }, []);

  const handleToggleBooster = useCallback((boosterId: BoosterId) => {
    setArmedBoosters((prev) => {
      const nextVal = !prev[boosterId];
      if (nextVal && (profile.boosters?.[boosterId] ?? 0) <= 0) {
        return prev;
      }
      audioEngine.playClick();
      return { ...prev, [boosterId]: nextVal };
    });
  }, [profile.boosters]);

  const handleSpinReward = useCallback((slice: SpinWheelSlice) => {
    setProfile((prev) => {
      const res = applyDailySpinReward(prev, slice);
      if (!res.success) return prev;
      audioEngine.playPowerUp();
      saveProfile(res.nextProfile);
      return res.nextProfile;
    });
  }, []);

  const handleClaimChest = useCallback((chestId: string) => {
    setProfile((prev) => {
      const res = claimMilestoneChest(prev, chestId);
      if (!res.success) return prev;
      audioEngine.playPowerUp();
      saveProfile(res.nextProfile);
      return res.nextProfile;
    });
  }, []);

  const handleClaimDailyStreak = useCallback(() => {
    setProfile((prev) => {
      const res = claimDailyStreakReward(prev);
      if (!res.success) return prev;
      audioEngine.playPowerUp();
      saveProfile(res.nextProfile);
      return res.nextProfile;
    });
  }, []);

  const dailySpinReady = getSpinAvailability(profile.lastDailySpinAt).canSpin;
  const dailyStreakReady = !getDailyStreakState(profile).claimedToday;

  // Sync player identity to Firestore whenever authenticated + registered
  const syncPlayerIdentityToCloud = useCallback(
    async (
      nextProfile: PlayerProfile,
      overridePhotoUrl?: string,
      overrideUser?: User | null,
    ) => {
      const user = overrideUser ?? firebaseUser;
      if (!user || !nextProfile.nickname || nextProfile.nickname.length < 2) {
        return;
      }
      try {
        await upsertPlayerIdentity({
          uid: user.uid,
          displayName: nextProfile.nickname,
          photoURL: overridePhotoUrl ?? nextProfile.photoURL,
          countryCode: nextProfile.countryCode || detectCountryCode(),
          bestScore: nextProfile.highestScore,
          bestByDifficulty: nextProfile.bestByDifficulty,
          totalGames: nextProfile.gamesPlayed,
          unlockedLevels: nextProfile.unlockedLevels,
          completedLevels: nextProfile.completedLevels,
          achievementsCount: nextProfile.achievements.length,
        });
      } catch {
        // Non-blocking sync; local profile remains authoritative offline
      }
    },
    [firebaseUser],
  );

  // Request a fresh server-tracked flight session before flight starts
  const initiateFlightSession = useCallback(
    async (diff: DifficultyId, mode: GameModeId) => {
      const uid = firebaseUser?.uid || profile.playerId;
      activeSessionIdRef.current = null;
      const sessionId = await startServerFlightSession({
        uid,
        difficulty: diff,
        gameMode: mode,
      });
      activeSessionIdRef.current = sessionId;
    },
    [firebaseUser, profile.playerId],
  );

  const navigate = useCallback(
    (next: ScreenId) => {
      if (next === 'admin' && !isAdmin) {
        return;
      }
      audioEngine.playClick();
      if (screen === 'welcome' || screen === 'menu') {
        setHubReturnScreen(screen);
      }
      if (next === 'voiceStudio' && screen !== 'voiceStudio') {
        setVoiceStudioReturnScreen(screen);
      }
      setMobileLeaderboardOpen(false);
      setScreen(next);
    },
    [screen, isAdmin],
  );

  const handleSaveVoicePreferences = useCallback(
    (nextPrefs: VoicePreferences) => {
      const saved = savePlayerVoicePreferences(playerVoiceScopeKey, nextPrefs);
      setVoicePrefs(saved);
      cinematicVoiceEngine.updatePreferences(saved);
      setSettings((prev) =>
        prev.teluguRoastEnabled === saved.enabled
          ? prev
          : { ...prev, teluguRoastEnabled: saved.enabled },
      );
      if (saved.enabled) {
        cinematicVoiceEngine.prewarmCoreClips(saved);
      }
    },
    [playerVoiceScopeKey],
  );

  const startFlight = useCallback(
    (
      levelOverride?: DifficultyId,
      modeOverride?: GameModeId,
      sagaLevelOverride?: number,
      challengeOverride?: WorldChallengeMatch | null,
    ) => {
      audioEngine.unlock();
      cinematicVoiceEngine.unlock();
      audioEngine.playClick();
      const targetSagaNum = sagaLevelOverride ?? selectedSagaLevel;
      const sagaCfg = getSagaLevelConfig(targetSagaNum);
      const targetLevel = levelOverride ?? sagaCfg.difficultyTier;
      const targetMode = modeOverride ?? selectedMode;
      setActiveWorldChallenge(challengeOverride ?? null);
      setSelectedSagaLevel(sagaCfg.levelNumber);
      setSelectedDifficulty(targetLevel);
      setSelectedMode(targetMode);
      setLastRunSummary(null);
      setMobileLeaderboardOpen(false);
      setRunNonce((n) => n + 1);
      setScreen('playing');
      initiateFlightSession(targetLevel, targetMode);
      cinematicVoiceEngine.prewarmCoreClips(voicePrefs);
    },
    [selectedSagaLevel, selectedMode, initiateFlightSession, voicePrefs],
  );

  // Title screen Enter/Space start handshake when not focusing another interactive control
  useEffect(() => {
    if (screen !== 'welcome') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== 'Enter' && e.code !== 'Space') return;
      const activeEl = document.activeElement;
      if (
        activeEl &&
        ['BUTTON', 'A', 'INPUT', 'SELECT', 'TEXTAREA'].includes(activeEl.tagName)
      ) {
        return;
      }
      e.preventDefault();
      startFlight();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [screen, startFlight]);

  const handleAcceptWorldChallenge = useCallback(
    (match: WorldChallengeMatch) => {
      const cfg = getSagaLevelConfig(match.levelNumber);
      setPendingWorldChallenge(null);
      startFlight(cfg.difficultyTier, match.gameMode, cfg.levelNumber, match);
    },
    [startFlight],
  );

  const handleTogglePause = useCallback(() => {
    setScreen((prev) => {
      if (prev === 'playing') {
        audioEngine.stopMusic();
        return 'paused';
      }
      if (prev === 'paused') {
        if (settings.musicEnabled) audioEngine.startMusic();
        return 'playing';
      }
      return prev;
    });
  }, [settings.musicEnabled]);

  const handleToggleMute = useCallback(() => {
    setSettings((prev) => {
      const currentlyMuted = !prev.sfxEnabled && !prev.musicEnabled;
      return {
        ...prev,
        sfxEnabled: currentlyMuted,
        musicEnabled: currentlyMuted,
      };
    });
  }, []);

  const handleSaveFaceAvatar = useCallback(
    async (dataUrl: string | null) => {
      saveLocalFaceAvatar(dataUrl);
      setFaceAvatarUrl(dataUrl);

      let uploadedPhotoUrl = '';
      if (dataUrl && firebaseUser) {
        uploadedPhotoUrl = await uploadCompressedAssetToStorage(
          `avatars/${firebaseUser.uid}.jpg`,
          dataUrl,
          256,
          0.82,
        );
      }

      setProfile((prev) => {
        const nextBase: PlayerProfile = {
          ...prev,
          photoURL: dataUrl ? uploadedPhotoUrl || prev.photoURL : '',
          updatedAt: new Date().toISOString(),
        };
        const newlyUnlocked = evaluateNewAchievements(nextBase, {
          hasCustomFace: Boolean(dataUrl),
          hasCustomBackground: Boolean(effectiveCampusBgUrl),
        });
        const now = new Date().toISOString();
        const next: PlayerProfile = {
          ...nextBase,
          achievements: [
            ...nextBase.achievements,
            ...newlyUnlocked.map((id) => ({ id, unlockedAt: now })),
          ],
        };
        saveProfile(next);
        syncPlayerIdentityToCloud(next, next.photoURL);
        return next;
      });
    },
    [firebaseUser, effectiveCampusBgUrl, syncPlayerIdentityToCloud],
  );

  const handleCompleteRegistration = useCallback(
    async (displayName: string, nextAction: 'play' | 'menu' | 'levels') => {
      const now = new Date().toISOString();
      const countryCode = detectCountryCode();
      const updated: PlayerProfile = {
        ...profile,
        nickname: displayName,
        countryCode,
        hasCompletedRegistration: true,
        updatedAt: now,
      };
      setProfile(updated);
      saveProfile(updated);

      // Upload local avatar to Firebase Storage if present and not uploaded yet
      let cloudPhoto = updated.photoURL;
      if (faceAvatarUrl && !cloudPhoto && firebaseUser) {
        cloudPhoto = await uploadCompressedAssetToStorage(
          `avatars/${firebaseUser.uid}.jpg`,
          faceAvatarUrl,
          256,
          0.82,
        );
        if (cloudPhoto) {
          const withPhoto = { ...updated, photoURL: cloudPhoto };
          setProfile(withPhoto);
          saveProfile(withPhoto);
          syncPlayerIdentityToCloud(withPhoto, cloudPhoto);
        } else {
          syncPlayerIdentityToCloud(updated);
        }
      } else {
        syncPlayerIdentityToCloud(updated);
      }

      if (nextAction === 'play') {
        startFlight();
      } else if (nextAction === 'levels') {
        navigate('levels');
      } else {
        navigate('menu');
      }
    },
    [
      profile,
      faceAvatarUrl,
      firebaseUser,
      syncPlayerIdentityToCloud,
      startFlight,
      navigate,
    ],
  );

  const handleUpdateNickname = useCallback(
    (nickname: string) => {
      setProfile((prev) => {
        const next: PlayerProfile = {
          ...prev,
          nickname,
          hasCompletedRegistration: true,
          updatedAt: new Date().toISOString(),
        };
        saveProfile(next);
        syncPlayerIdentityToCloud(next);
        return next;
      });
    },
    [syncPlayerIdentityToCloud],
  );

  const handleLinkGoogle = useCallback(async () => {
    const user = await signInOrLinkGoogle();
    setFirebaseUser(user);
    setAnonymousDisabled(false);
    const adminOk = await checkIsAdmin(user);
    setIsAdmin(adminOk);

    // Sync profile & photo immediately after Google sign-in
    let photoUrl = profile.photoURL || user.photoURL || '';
    if (faceAvatarUrl && !profile.photoURL) {
      const uploaded = await uploadCompressedAssetToStorage(
        `avatars/${user.uid}.jpg`,
        faceAvatarUrl,
        256,
        0.82,
      );
      if (uploaded) photoUrl = uploaded;
    }

    const nextProfile: PlayerProfile = {
      ...profile,
      nickname:
        profile.nickname && profile.nickname.length >= 2
          ? profile.nickname
          : (user.displayName || 'SkyFace Pilot').slice(0, 24),
      photoURL: photoUrl,
      updatedAt: new Date().toISOString(),
    };
    setProfile(nextProfile);
    saveProfile(nextProfile);
    await syncPlayerIdentityToCloud(nextProfile, photoUrl, user);
  }, [profile, faceAvatarUrl, syncPlayerIdentityToCloud]);

  const handleSignOut = useCallback(async () => {
    await signOutAccount();
    setFirebaseUser(null);
    setIsAdmin(false);
  }, []);

  const handleRunComplete = useCallback(
    (telemetry: RunTelemetry) => {
      const now = new Date().toISOString();
      const sagaCfg = getSagaLevelConfig(selectedSagaLevel);
      const diff = sagaCfg.difficultyTier;
      const mode = selectedMode;
      const { score, durationSeconds, obstaclesCleared, enemiesDefeated, quizCorrect } =
        telemetry;

      const prevBestForDiff = profile.bestByDifficulty[diff] ?? 0;
      const isNewDifficultyBest = score > prevBestForDiff;
      const isNewOverallBest = score > profile.highestScore;

      if (isNewOverallBest && score > 0) {
        cinematicVoiceEngine.triggerEvent('new_record', { force: true });
      } else if (isNewDifficultyBest && score > 0) {
        cinematicVoiceEngine.triggerEvent('personal_best', { force: true });
      }

      const progression = evaluateLevelProgression(
        profile.unlockedLevels,
        profile.completedLevels,
        diff,
        score,
      );

      const prevStarsOnLevel =
        (profile.sagaProgress[sagaCfg.levelNumber]?.stars ?? 0) as 0 | 1 | 2 | 3;

      const sagaOutcome = evaluateSagaLevelCompletion(
        profile.sagaProgress,
        profile.highestUnlockedSagaLevel,
        sagaCfg.levelNumber,
        score,
      );

      const coinReward = computeRunCoinReward({
        score,
        durationSeconds,
        levelNumber: sagaCfg.levelNumber,
        starsEarned: sagaOutcome.starsEarned,
        previousStarsOnLevel: prevStarsOnLevel,
        clearedLevelForFirstTime: sagaOutcome.clearedNow,
        collectedRunCoins: telemetry.collectedRunCoins ?? 0,
        doubleCoinsActive: runDoubleCoinsActiveRef.current,
      });
      runDoubleCoinsActiveRef.current = false;

      const activeDuel = activeWorldChallenge;
      const duelOutcome = activeDuel
        ? evaluateWorldChallengeOutcome(score, activeDuel)
        : null;
      const duelBonusCoins = duelOutcome?.rewardCoins ?? 0;

      if (activeDuel) {
        setActiveWorldChallenge(null);
        const challengeProof =
          challengeProofMapRef.current.get(activeDuel.challengeId) || '';
        challengeProofMapRef.current.delete(activeDuel.challengeId);
        fetch('/api/challenges/complete', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            challengeId: activeDuel.challengeId,
            challengeProof,
            sessionId: presenceSessionIdRef.current,
            score,
          }),
        }).catch(() => {});
      }

      // Keep difficulty tier unlocked whenever player reaches higher Saga worlds
      const nextUnlockedTiers = new Set<DifficultyId>(progression.nextUnlockedLevels);
      if (sagaOutcome.nextHighestUnlockedSagaLevel >= 6) nextUnlockedTiers.add('medium');
      if (sagaOutcome.nextHighestUnlockedSagaLevel >= 11) nextUnlockedTiers.add('hard');
      if (sagaOutcome.nextHighestUnlockedSagaLevel >= 16) nextUnlockedTiers.add('extreme');

      const updatedBase: PlayerProfile = {
        ...profile,
        nickname: profile.nickname || 'SkyFace Pilot',
        highestScore: Math.max(profile.highestScore, score),
        bestByDifficulty: {
          ...profile.bestByDifficulty,
          [diff]: Math.max(prevBestForDiff, score),
        },
        gamesPlayed: profile.gamesPlayed + 1,
        totalObstaclesCleared:
          profile.totalObstaclesCleared + obstaclesCleared,
        dronesDefeatedTotal: profile.dronesDefeatedTotal + enemiesDefeated,
        quizCorrectTotal: profile.quizCorrectTotal + quizCorrect,
        unlockedLevels: Array.from(nextUnlockedTiers),
        completedLevels: progression.nextCompletedLevels,
        sagaProgress: sagaOutcome.nextSagaProgress,
        highestUnlockedSagaLevel: sagaOutcome.nextHighestUnlockedSagaLevel,
        coins: profile.coins + coinReward.totalCoins + duelBonusCoins,
        updatedAt: now,
      };

      const newlyUnlockedAchievements = evaluateNewAchievements(updatedBase, {
        hasCustomFace: Boolean(faceAvatarUrl),
        hasCustomBackground: Boolean(effectiveCampusBgUrl),
      });

      const finalProfile: PlayerProfile = {
        ...updatedBase,
        achievements: [
          ...updatedBase.achievements,
          ...newlyUnlockedAchievements.map((id) => ({ id, unlockedAt: now })),
        ],
      };

      saveProfile(finalProfile);
      setProfile(finalProfile);

      const initialSummary: RunSummary = {
        score,
        difficulty: diff,
        gameMode: mode,
        sagaLevelNumber: sagaCfg.levelNumber,
        starsEarned: sagaOutcome.starsEarned,
        newlyUnlockedSagaLevel: sagaOutcome.newlyUnlockedSagaLevel,
        coinReward,
        previousBestForDifficulty: prevBestForDiff,
        isNewOverallBest,
        isNewDifficultyBest,
        newlyUnlockedLevel: progression.newlyUnlockedLevel,
        newlyUnlockedAchievements,
        durationSeconds,
        obstaclesCleared,
        enemiesDefeated,
        quizCorrect,
        collectedRunCoins: telemetry.collectedRunCoins ?? 0,
        maxFeverStreak: telemetry.maxFeverStreak ?? 0,
        nearMissCount: telemetry.nearMissCount ?? 0,
        serverVerified: false,
        cloudSynced: false,
        syncNote: firebaseUser
          ? 'Verifying flight with Global Arcade server...'
          : 'Sign in with Google to publish score globally',
        globalRank: liveGlobalRank,
        achievedAt: now,
        worldChallengeResult: duelOutcome
          ? {
              won: duelOutcome.won,
              opponentName: duelOutcome.opponentName,
              opponentCountryCode: duelOutcome.opponentCountryCode,
              opponentFlag: duelOutcome.opponentFlag,
              targetScore: duelOutcome.targetScore,
              rewardCoins: duelOutcome.rewardCoins,
            }
          : undefined,
      };

      setLastRunSummary(initialSummary);
      setScreen('gameover');

      // Validate run on Express server + write atomically to Firestore if authenticated
      const sessionId = activeSessionIdRef.current;
      activeSessionIdRef.current = null;

      if (firebaseUser) {
        submitValidatedGlobalScore({
          sessionId,
          uid: firebaseUser.uid,
          displayName: finalProfile.nickname || 'SkyFace Pilot',
          photoURL: finalProfile.photoURL,
          countryCode: finalProfile.countryCode || detectCountryCode(),
          score,
          difficulty: diff,
          gameMode: mode,
          durationSeconds,
          obstaclesCleared,
          enemiesDefeated,
          quizCorrect,
          bestByDifficulty: finalProfile.bestByDifficulty,
          unlockedLevels: finalProfile.unlockedLevels,
          completedLevels: finalProfile.completedLevels,
          achievementsCount: finalProfile.achievements.length,
        })
          .then((res) => {
            setLastRunSummary((curr) =>
              curr && curr.achievedAt === now
                ? {
                    ...curr,
                    serverVerified: res.verified,
                    cloudSynced: res.cloudSynced,
                    syncNote: res.cloudSynced
                      ? 'Server-Verified · Live Global Rank Updated'
                      : res.error || 'Saved locally (offline fallback)',
                  }
                : curr,
            );
          })
          .catch(() => {
            setLastRunSummary((curr) =>
              curr && curr.achievedAt === now
                ? {
                    ...curr,
                    syncNote: 'Saved locally (cloud sync pending)',
                  }
                : curr,
            );
          });
      }
    },
    [
      selectedSagaLevel,
      selectedMode,
      activeWorldChallenge,
      profile,
      faceAvatarUrl,
      effectiveCampusBgUrl,
      firebaseUser,
      liveGlobalRank,
    ],
  );

  const authSummary = {
    uid: currentUid,
    signedIn: Boolean(firebaseUser),
    isAnonymous: Boolean(firebaseUser?.isAnonymous),
    email: firebaseUser?.email ?? null,
    anonymousDisabled,
  };

  const effectiveArmedBoosters: ArmedBoosters = {
    shield: armedBoosters.shield && (profile.boosters?.shield ?? 0) > 0,
    magnet: armedBoosters.magnet && (profile.boosters?.magnet ?? 0) > 0,
    doubleCoins:
      armedBoosters.doubleCoins && (profile.boosters?.doubleCoins ?? 0) > 0,
  };

  return (
    <main className="relative w-full h-full flex overflow-hidden bg-[#050C1B] text-slate-50">
      {/* Permanent Left-Side Global Leaderboard (Desktop) + Collapsible Mobile Drawer */}
      <GlobalLeaderboardSidebar
        entries={globalLeaderboard}
        loading={leaderboardLoading}
        currentUid={currentUid}
        currentPlayerName={profile.nickname}
        currentBestScore={profile.highestScore}
        currentLocalAvatar={faceAvatarUrl}
        worldPresence={worldPresence}
        onOpenWorldChallenge={() => navigate('challenge')}
        onViewAll={() => navigate('leaderboard')}
        mobileOpen={mobileLeaderboardOpen}
        onCloseMobile={() => setMobileLeaderboardOpen(false)}
        hideDesktopSidebar={screen === 'welcome'}
      />

      {/* Right-Side Full-Height Interactive Arcade Stage */}
      <div className="relative flex-1 h-full overflow-hidden">
        <GameCanvas
          screen={screen}
          difficulty={selectedDifficulty}
          sagaLevelNumber={selectedSagaLevel}
          gameMode={selectedMode}
          runNonce={runNonce}
          faceAvatarUrl={faceAvatarUrl}
          campusBgUrl={effectiveCampusBgUrl}
          customLogoUrl={effectiveLogoUrl}
          bestScoreForDifficulty={
            profile.sagaProgress[selectedSagaLevel]?.bestScore ??
            profile.bestByDifficulty[selectedDifficulty] ??
            0
          }
          coins={profile.coins}
          equippedSkin={profile.equippedSkin}
          equippedTrail={profile.equippedTrail}
          armedBoosters={effectiveArmedBoosters}
          activeWorldChallenge={activeWorldChallenge}
          settings={settings}
          onTogglePause={handleTogglePause}
          onRestartRun={() =>
            startFlight(
              selectedDifficulty,
              selectedMode,
              selectedSagaLevel,
              activeWorldChallenge,
            )
          }
          onToggleMute={handleToggleMute}
          onFlightStarted={() => {
            if (!activeSessionIdRef.current) {
              initiateFlightSession(selectedDifficulty, selectedMode);
            }
            const usedShield =
              armedBoosters.shield && (profile.boosters?.shield ?? 0) > 0;
            const usedMagnet =
              armedBoosters.magnet && (profile.boosters?.magnet ?? 0) > 0;
            const usedDouble =
              armedBoosters.doubleCoins &&
              (profile.boosters?.doubleCoins ?? 0) > 0;
            runDoubleCoinsActiveRef.current = usedDouble;

            if (usedShield || usedMagnet || usedDouble) {
              setProfile((prev) => {
                const next: PlayerProfile = {
                  ...prev,
                  boosters: {
                    shield: Math.max(
                      0,
                      (prev.boosters?.shield ?? 0) - (usedShield ? 1 : 0),
                    ),
                    magnet: Math.max(
                      0,
                      (prev.boosters?.magnet ?? 0) - (usedMagnet ? 1 : 0),
                    ),
                    doubleCoins: Math.max(
                      0,
                      (prev.boosters?.doubleCoins ?? 0) - (usedDouble ? 1 : 0),
                    ),
                  },
                };
                saveProfile(next);
                return next;
              });
              setArmedBoosters({
                shield: false,
                magnet: false,
                doubleCoins: false,
              });
            }
          }}
          onRunComplete={handleRunComplete}
        />

        {/* Floating Telugu Cinematic Voice Subtitle Overlay (Non-blocking, hidden in Voice Studio) */}
        {activeVoiceSubtitle &&
          voicePrefs.enabled &&
          screen !== 'voiceStudio' && (
            <div
              data-testid="telugu-roast-banner"
              className="pointer-events-none absolute bottom-16 left-1/2 -translate-x-1/2 z-40 max-w-md w-[90%] sm:w-auto px-4 py-2.5 rounded-2xl bg-[#071126]/95 border border-[#F5B700]/75 shadow-[0_10px_28px_rgba(2,6,18,0.65)] text-center"
            >
              <div className="flex items-center justify-center gap-2 text-[10px] font-mono-score font-bold uppercase tracking-[0.16em] text-[#FFD24C]">
                <span>
                  {VOICE_PACK_META[activeVoiceSubtitle.voicePack]?.name ??
                    (activeVoiceSubtitle.gender === 'female' ? 'Female' : 'Male')}{' '}
                  · {DIALOGUE_STYLE_META[activeVoiceSubtitle.style].name}
                </span>
              </div>
              <div className="mt-0.5 text-sm sm:text-base font-display font-extrabold text-white">
                {activeVoiceSubtitle.displayText}
              </div>
              <div className="text-[11px] text-slate-300 italic">
                “{activeVoiceSubtitle.transliteration}”
              </div>
            </div>
          )}

        {/* Screen 0: Player Registration Screen */}
        {screen === 'register' && (
          <RegistrationScreen
            profile={profile}
            faceAvatarUrl={faceAvatarUrl}
            customLogoUrl={effectiveLogoUrl}
            customGameLogoUrl={effectiveGameLogoUrl}
            selectedDifficulty={selectedDifficulty}
            selectedMode={selectedMode}
            authStatus={authSummary}
            onSelectDifficulty={(d) => {
              setSelectedDifficulty(d);
              const mappedStart =
                d === 'easy' ? 1 : d === 'medium' ? 6 : d === 'hard' ? 11 : 16;
              if (mappedStart <= profile.highestUnlockedSagaLevel) {
                setSelectedSagaLevel(mappedStart);
              }
            }}
            onSelectMode={setSelectedMode}
            onOpenFaceScanner={() => navigate('scanner')}
            onQuickUploadPhoto={(dataUrl) => {
              handleSaveFaceAvatar(dataUrl);
            }}
            onCompleteAndPlay={(name) => handleCompleteRegistration(name, 'play')}
            onSaveAndContinueMenu={(name) =>
              handleCompleteRegistration(name, 'menu')
            }
            onSaveAndOpenMap={(name) =>
              handleCompleteRegistration(name, 'levels')
            }
            onLinkGoogle={handleLinkGoogle}
            onOpenMobileLeaderboard={() => setMobileLeaderboardOpen(true)}
            onOpenShop={() => navigate('shop')}
            claimableTasksCount={claimableTasksCount}
          />
        )}

        {/* Screen 1: Welcome Screen */}
        {screen === 'welcome' && (
          <WelcomeScreen
            profile={profile}
            faceAvatarUrl={faceAvatarUrl}
            customLogoUrl={effectiveLogoUrl}
            customGameLogoUrl={effectiveGameLogoUrl}
            selectedSagaLevel={selectedSagaLevel}
            selectedMode={selectedMode}
            voicePrefs={voicePrefs}
            voicePreloadState={voicePreloadState}
            claimableTasksCount={claimableTasksCount}
            worldOnlineCount={worldPresence.totalOnline}
            dailySpinReady={dailySpinReady}
            dailyStreakReady={dailyStreakReady}
            armedBoosters={effectiveArmedBoosters}
            onToggleBooster={handleToggleBooster}
            onSelectMode={setSelectedMode}
            onStartPlay={() => startFlight()}
            onNavigate={navigate}
            onOpenMobileLeaderboard={() => setMobileLeaderboardOpen(true)}
          />
        )}

        {/* Screen 2: Face Scanner Screen */}
        {screen === 'scanner' && (
          <FaceScannerScreen
            currentFaceUrl={faceAvatarUrl}
            customLogoUrl={effectiveLogoUrl}
            onSaveFace={(dataUrl) => {
              handleSaveFaceAvatar(dataUrl);
            }}
            onBack={() => navigate(hubReturnScreen)}
            onPlayNow={() => startFlight()}
          />
        )}

        {/* Screen 3: Player Profile Screen */}
        {screen === 'profile' && (
          <ProfileScreen
            profile={profile}
            faceAvatarUrl={faceAvatarUrl}
            customLogoUrl={effectiveLogoUrl}
            authStatus={authSummary}
            onUpdateNickname={handleUpdateNickname}
            onLinkGoogle={handleLinkGoogle}
            onSignOut={handleSignOut}
            onOpenScanner={() => navigate('scanner')}
            onResetProgress={() => {
              const fresh = resetLocalPlayerProgress();
              setProfile(fresh);
              setSelectedDifficulty('easy');
              setSelectedSagaLevel(1);
            }}
            onBack={() => navigate(hubReturnScreen)}
          />
        )}

        {/* Screen 4: Main Menu */}
        {screen === 'menu' && (
          <MainMenuScreen
            profile={profile}
            faceAvatarUrl={faceAvatarUrl}
            customLogoUrl={effectiveLogoUrl}
            selectedSagaLevel={selectedSagaLevel}
            selectedMode={selectedMode}
            voicePrefs={voicePrefs}
            claimableTasksCount={claimableTasksCount}
            worldOnlineCount={worldPresence.totalOnline}
            dailySpinReady={dailySpinReady}
            dailyStreakReady={dailyStreakReady}
            armedBoosters={effectiveArmedBoosters}
            onToggleBooster={handleToggleBooster}
            isAdmin={isAdmin}
            onSelectMode={setSelectedMode}
            onStartPlay={() => startFlight()}
            onNavigate={navigate}
            onOpenMobileLeaderboard={() => setMobileLeaderboardOpen(true)}
            onBack={() => navigate('welcome')}
          />
        )}

        {/* Screen 5: Candy Crush-Style 20-Level Winding Saga Map */}
        {screen === 'levels' && (
          <SagaLevelMapScreen
            profile={profile}
            selectedSagaLevel={selectedSagaLevel}
            selectedMode={selectedMode}
            faceAvatarUrl={faceAvatarUrl}
            customLogoUrl={effectiveLogoUrl}
            claimableTasksCount={claimableTasksCount}
            onSelectMode={setSelectedMode}
            onSelectSagaLevel={(lvlNum) => {
              audioEngine.playClick();
              setSelectedSagaLevel(lvlNum);
              setSelectedDifficulty(getSagaLevelConfig(lvlNum).difficultyTier);
            }}
            onPlaySagaLevel={(lvlNum, modeOverride) => {
              const cfg = getSagaLevelConfig(lvlNum);
              startFlight(
                cfg.difficultyTier,
                modeOverride ?? selectedMode,
                cfg.levelNumber,
              );
            }}
            onOpenShop={() => navigate('shop')}
            onBack={() => navigate(hubReturnScreen)}
          />
        )}

        {/* Screen 5b: Sky Shop (Bird Skins & Elemental/Color Tails) */}
        {screen === 'shop' && (
          <ShopScreen
            profile={profile}
            faceAvatarUrl={faceAvatarUrl}
            customLogoUrl={effectiveLogoUrl}
            claimableTasksCount={claimableTasksCount}
            onBuyOrEquipSkin={handleBuyOrEquipSkin}
            onBuyOrEquipTrail={handleBuyOrEquipTrail}
            onOpenTasks={() => navigate('tasks')}
            onBack={() => navigate(hubReturnScreen)}
          />
        )}

        {/* Screen 5c: Coin Tasks & Quests */}
        {screen === 'tasks' && (
          <TasksScreen
            profile={profile}
            hasCustomFace={Boolean(faceAvatarUrl)}
            customLogoUrl={effectiveLogoUrl}
            onClaimTask={handleClaimTask}
            onOpenShop={() => navigate('shop')}
            onBack={() => navigate(hubReturnScreen)}
          />
        )}

        {/* Screen 5d: World 1v1 Random Challenges & Live World Online Players */}
        {screen === 'challenge' && (
          <WorldChallengeScreen
            profile={profile}
            faceAvatarUrl={faceAvatarUrl}
            customLogoUrl={effectiveLogoUrl}
            worldPresence={worldPresence}
            currentMatch={pendingWorldChallenge}
            loadingMatch={loadingWorldChallenge}
            claimableTasksCount={claimableTasksCount}
            onRerollMatch={() => void requestRandomWorldChallenge()}
            onAcceptChallenge={handleAcceptWorldChallenge}
            onOpenShop={() => navigate('shop')}
            onBack={() => navigate(hubReturnScreen)}
          />
        )}

        {/* Screen 5e: 24-Hour Daily Spin Wheel & Reward Vault */}
        {screen === 'spin' && (
          <DailySpinScreen
            profile={profile}
            customLogoUrl={effectiveLogoUrl}
            claimableTasksCount={claimableTasksCount}
            onSpinReward={handleSpinReward}
            onClaimChest={handleClaimChest}
            onClaimDailyStreak={handleClaimDailyStreak}
            onOpenShop={() => navigate('shop')}
            onBack={() => navigate(hubReturnScreen)}
          />
        )}

        {/* Screen 7: Pause Modal */}
        {screen === 'paused' && (
          <PauseModal
            sagaLevelNumber={selectedSagaLevel}
            gameMode={selectedMode}
            bestScoreForLevel={
              profile.sagaProgress[selectedSagaLevel]?.bestScore ?? 0
            }
            onResume={handleTogglePause}
            onRestart={() =>
              startFlight(selectedDifficulty, selectedMode, selectedSagaLevel)
            }
            onChangeLevel={() => navigate('levels')}
            onMainMenu={() => navigate('menu')}
          />
        )}

        {/* Screen 8: Upgraded Game-Over Modal with 1-3 Golden Stars */}
        {screen === 'gameover' && lastRunSummary && (
          <GameOverModal
            summary={lastRunSummary}
            profile={profile}
            faceAvatarUrl={faceAvatarUrl}
            liveGlobalRank={liveGlobalRank}
            dailySpinReady={dailySpinReady}
            onPlayAgain={() =>
              startFlight(selectedDifficulty, selectedMode, selectedSagaLevel)
            }
            onPlayNextSagaLevel={(nextSagaNum) => {
              const nextCfg = getSagaLevelConfig(nextSagaNum);
              startFlight(nextCfg.difficultyTier, selectedMode, nextCfg.levelNumber);
            }}
            onNavigate={navigate}
          />
        )}

        {/* Screen 9: Full Paginated Global Leaderboard */}
        {screen === 'leaderboard' && (
          <LeaderboardScreen
            entries={globalLeaderboard}
            loading={leaderboardLoading}
            currentUid={currentUid}
            profile={profile}
            faceAvatarUrl={faceAvatarUrl}
            customLogoUrl={effectiveLogoUrl}
            onPlayNow={() => startFlight()}
            onBack={() => navigate(hubReturnScreen)}
          />
        )}

        {/* Screen 10: Achievements */}
        {screen === 'achievements' && (
          <AchievementsScreen
            profile={profile}
            hasCustomFace={Boolean(faceAvatarUrl)}
            hasCustomBackground={Boolean(effectiveCampusBgUrl)}
            customLogoUrl={effectiveLogoUrl}
            onBack={() => navigate(hubReturnScreen)}
          />
        )}

        {/* Screen 11: Settings & FREE LOOMS Branding */}
        {screen === 'settings' && (
          <SettingsScreen
            settings={settings}
            voicePrefs={voicePrefs}
            campusBgUrl={effectiveCampusBgUrl}
            customLogoUrl={effectiveLogoUrl}
            customGameLogoUrl={effectiveGameLogoUrl}
            isAdmin={isAdmin}
            onUpdateSettings={setSettings}
            onToggleVoiceEnabled={(enabled) =>
              handleSaveVoicePreferences({ ...voicePrefs, enabled })
            }
            onOpenVoiceStudio={() => navigate('voiceStudio')}
            onUpdateCampusBg={(dataUrl) => {
              saveCustomCampusBg(dataUrl);
              setLocalCampusBgUrl(dataUrl);
            }}
            onUpdateCollegeLogo={(dataUrl) => {
              saveCustomCollegeLogo(dataUrl);
              setLocalLogoUrl(dataUrl);
            }}
            onUpdateGameLogo={(dataUrl) => {
              saveCustomGameLogo(dataUrl);
              setLocalGameLogoUrl(dataUrl);
            }}
            onOpenScanner={() => navigate('scanner')}
            onOpenAdmin={() => navigate('admin')}
            onBack={() => navigate(hubReturnScreen)}
          />
        )}

        {/* Screen 11b: Telugu Cinematic Voice & Audio Studio */}
        {screen === 'voiceStudio' && (
          <VoiceStudioScreen
            playerName={profile.nickname || 'Pilot'}
            playerScopeLabel={profile.playerId}
            preferences={voicePrefs}
            settings={settings}
            preloadState={voicePreloadState}
            customLogoUrl={effectiveLogoUrl}
            onSavePreferences={handleSaveVoicePreferences}
            onUpdateSettings={setSettings}
            onBack={() => navigate(voiceStudioReturnScreen)}
          />
        )}

        {/* Screen 12: Protected Admin Dashboard (strictly gated to verified admins) */}
        {screen === 'admin' && isAdmin && (
          <AdminDashboardScreen
            isAdmin={isAdmin}
            adminUid={currentUid}
            adminEmail={firebaseUser?.email ?? null}
            currentBranding={siteBranding}
            onSignInGoogle={handleLinkGoogle}
            onBrandingUpdated={setSiteBranding}
            onBack={() => navigate(hubReturnScreen)}
          />
        )}
      </div>
    </main>
  );
}
