import type {
  AppSettings,
  BirdSkinId,
  BirdTrailId,
  DifficultyId,
  PlayerProfile,
} from './types.ts';

const KEYS = {
  PROFILE: 'vsm_face_flyer_profile_v2',
  SETTINGS: 'vsm_face_flyer_settings_v2',
  FACE_AVATAR: 'vsm_face_flyer_local_face_v1',
  CAMPUS_BG: 'vsm_face_flyer_custom_bg_v1',
  COLLEGE_LOGO: 'vsm_face_flyer_custom_logo_v1',
  GAME_LOGO: 'vsm_face_flyer_custom_gamelogo_v1',
} as const;

export const DEFAULT_SETTINGS: AppSettings = {
  sfxEnabled: true,
  sfxVolume: 0.75,
  musicEnabled: true,
  musicVolume: 0.32,
  teluguRoastEnabled: true,
  reducedMotion: false,
};

function generatePlayerId(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 6; i += 1) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  return `FL-${suffix}`;
}

export function createDefaultProfile(): PlayerProfile {
  const now = new Date().toISOString();
  return {
    playerId: generatePlayerId(),
    nickname: '',
    countryCode: 'IN',
    photoURL: '',
    highestScore: 0,
    bestByDifficulty: {
      easy: 0,
      medium: 0,
      hard: 0,
      extreme: 0,
    },
    gamesPlayed: 0,
    totalObstaclesCleared: 0,
    dronesDefeatedTotal: 0,
    quizCorrectTotal: 0,
    unlockedLevels: ['easy'],
    completedLevels: [],
    sagaProgress: {},
    highestUnlockedSagaLevel: 1,
    coins: 0,
    ownedSkins: ['classic'],
    ownedTrails: ['classic'],
    equippedSkin: 'classic',
    equippedTrail: 'classic',
    claimedTaskIds: [],
    lastDailySpinAt: null,
    totalDailySpins: 0,
    dailyStreak: 0,
    lastDailyStreakDate: null,
    claimedChestIds: [],
    boosters: {
      shield: 1,
      magnet: 1,
      doubleCoins: 0,
    },
    achievements: [],
    hasCompletedRegistration: false,
    createdAt: now,
    updatedAt: now,
  };
}

function safeGetItem(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSetItem(key: string, value: string): boolean {
  try {
    window.localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

function safeRemoveItem(key: string): void {
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Ignore storage unavailability
  }
}

export function loadProfile(): PlayerProfile {
  const raw =
    safeGetItem(KEYS.PROFILE) || safeGetItem('vsm_face_flyer_profile_v1');
  if (!raw) {
    const fresh = createDefaultProfile();
    saveProfile(fresh);
    return fresh;
  }
  try {
    const parsed = JSON.parse(raw) as Partial<PlayerProfile>;
    const defaults = createDefaultProfile();
    const nickname =
      typeof parsed.nickname === 'string' ? parsed.nickname.trim() : '';
    const parsedSagaProgress =
      parsed.sagaProgress && typeof parsed.sagaProgress === 'object'
        ? parsed.sagaProgress
        : {};
    const parsedHighestSaga =
      typeof parsed.highestUnlockedSagaLevel === 'number' &&
      Number.isFinite(parsed.highestUnlockedSagaLevel) &&
      parsed.highestUnlockedSagaLevel >= 1
        ? Math.floor(parsed.highestUnlockedSagaLevel)
        : 1;

    return {
      ...defaults,
      ...parsed,
      playerId:
        typeof parsed.playerId === 'string' && parsed.playerId.length >= 4
          ? parsed.playerId
          : defaults.playerId,
      nickname,
      countryCode:
        typeof parsed.countryCode === 'string' && parsed.countryCode.length >= 2
          ? parsed.countryCode
          : 'IN',
      photoURL: typeof parsed.photoURL === 'string' ? parsed.photoURL : '',
      bestByDifficulty: {
        easy: parsed.bestByDifficulty?.easy ?? 0,
        medium: parsed.bestByDifficulty?.medium ?? 0,
        hard: parsed.bestByDifficulty?.hard ?? 0,
        extreme: parsed.bestByDifficulty?.extreme ?? 0,
      },
      dronesDefeatedTotal: parsed.dronesDefeatedTotal ?? 0,
      quizCorrectTotal: parsed.quizCorrectTotal ?? 0,
      sagaProgress: parsedSagaProgress,
      highestUnlockedSagaLevel: parsedHighestSaga,
      coins:
        typeof parsed.coins === 'number' && Number.isFinite(parsed.coins) && parsed.coins >= 0
          ? Math.floor(parsed.coins)
          : 0,
      ownedSkins:
        Array.isArray(parsed.ownedSkins) && parsed.ownedSkins.length > 0
          ? (Array.from(new Set<BirdSkinId>(['classic', ...parsed.ownedSkins])) as BirdSkinId[])
          : ['classic'],
      ownedTrails:
        Array.isArray(parsed.ownedTrails) && parsed.ownedTrails.length > 0
          ? (Array.from(new Set<BirdTrailId>(['classic', ...parsed.ownedTrails])) as BirdTrailId[])
          : ['classic'],
      equippedSkin:
        typeof parsed.equippedSkin === 'string'
          ? (parsed.equippedSkin as BirdSkinId)
          : 'classic',
      equippedTrail:
        typeof parsed.equippedTrail === 'string'
          ? (parsed.equippedTrail as BirdTrailId)
          : 'classic',
      claimedTaskIds: Array.isArray(parsed.claimedTaskIds)
        ? parsed.claimedTaskIds.filter((x): x is string => typeof x === 'string')
        : [],
      lastDailySpinAt:
        typeof parsed.lastDailySpinAt === 'string' ? parsed.lastDailySpinAt : null,
      totalDailySpins:
        typeof parsed.totalDailySpins === 'number' &&
        Number.isFinite(parsed.totalDailySpins) &&
        parsed.totalDailySpins >= 0
          ? Math.floor(parsed.totalDailySpins)
          : 0,
      dailyStreak:
        typeof parsed.dailyStreak === 'number' &&
        Number.isFinite(parsed.dailyStreak) &&
        parsed.dailyStreak >= 0
          ? Math.floor(parsed.dailyStreak)
          : 0,
      lastDailyStreakDate:
        typeof parsed.lastDailyStreakDate === 'string'
          ? parsed.lastDailyStreakDate
          : null,
      claimedChestIds: Array.isArray(parsed.claimedChestIds)
        ? parsed.claimedChestIds.filter((x): x is string => typeof x === 'string')
        : [],
      boosters: {
        shield:
          typeof parsed.boosters?.shield === 'number' && parsed.boosters.shield >= 0
            ? Math.floor(parsed.boosters.shield)
            : defaults.boosters.shield,
        magnet:
          typeof parsed.boosters?.magnet === 'number' && parsed.boosters.magnet >= 0
            ? Math.floor(parsed.boosters.magnet)
            : defaults.boosters.magnet,
        doubleCoins:
          typeof parsed.boosters?.doubleCoins === 'number' &&
          parsed.boosters.doubleCoins >= 0
            ? Math.floor(parsed.boosters.doubleCoins)
            : defaults.boosters.doubleCoins,
      },
      hasCompletedRegistration:
        typeof parsed.hasCompletedRegistration === 'boolean'
          ? parsed.hasCompletedRegistration
          : nickname.length >= 2 && nickname !== 'VSM Flyer',
      unlockedLevels:
        Array.isArray(parsed.unlockedLevels) && parsed.unlockedLevels.length > 0
          ? (Array.from(
              new Set<DifficultyId>(['easy', ...parsed.unlockedLevels]),
            ) as DifficultyId[])
          : ['easy'],
      completedLevels: Array.isArray(parsed.completedLevels)
        ? parsed.completedLevels
        : [],
      achievements: Array.isArray(parsed.achievements)
        ? parsed.achievements
        : [],
    };
  } catch {
    const fresh = createDefaultProfile();
    saveProfile(fresh);
    return fresh;
  }
}

export function saveProfile(profile: PlayerProfile): void {
  safeSetItem(KEYS.PROFILE, JSON.stringify(profile));
}

export function loadSettings(): AppSettings {
  const raw =
    safeGetItem(KEYS.SETTINGS) || safeGetItem('vsm_face_flyer_settings_v1');
  if (!raw) return DEFAULT_SETTINGS;
  try {
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    return {
      sfxEnabled: parsed.sfxEnabled ?? DEFAULT_SETTINGS.sfxEnabled,
      sfxVolume:
        typeof parsed.sfxVolume === 'number'
          ? Math.max(0, Math.min(1, parsed.sfxVolume))
          : DEFAULT_SETTINGS.sfxVolume,
      musicEnabled: parsed.musicEnabled ?? DEFAULT_SETTINGS.musicEnabled,
      musicVolume:
        typeof parsed.musicVolume === 'number'
          ? Math.max(0, Math.min(1, parsed.musicVolume))
          : DEFAULT_SETTINGS.musicVolume,
      teluguRoastEnabled:
        parsed.teluguRoastEnabled ?? DEFAULT_SETTINGS.teluguRoastEnabled,
      reducedMotion: parsed.reducedMotion ?? DEFAULT_SETTINGS.reducedMotion,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: AppSettings): void {
  safeSetItem(KEYS.SETTINGS, JSON.stringify(settings));
}

export function loadLocalFaceAvatar(): string | null {
  return safeGetItem(KEYS.FACE_AVATAR);
}

export function saveLocalFaceAvatar(dataUrl: string | null): boolean {
  if (!dataUrl) {
    safeRemoveItem(KEYS.FACE_AVATAR);
    return true;
  }
  return safeSetItem(KEYS.FACE_AVATAR, dataUrl);
}

export function loadCustomCampusBg(): string | null {
  return safeGetItem(KEYS.CAMPUS_BG);
}

export function saveCustomCampusBg(dataUrl: string | null): boolean {
  if (!dataUrl) {
    safeRemoveItem(KEYS.CAMPUS_BG);
    return true;
  }
  return safeSetItem(KEYS.CAMPUS_BG, dataUrl);
}

export function loadCustomCollegeLogo(): string | null {
  return safeGetItem(KEYS.COLLEGE_LOGO);
}

export function saveCustomCollegeLogo(dataUrl: string | null): boolean {
  if (!dataUrl) {
    safeRemoveItem(KEYS.COLLEGE_LOGO);
    return true;
  }
  return safeSetItem(KEYS.COLLEGE_LOGO, dataUrl);
}

export function loadCustomGameLogo(): string | null {
  return safeGetItem(KEYS.GAME_LOGO);
}

export function saveCustomGameLogo(dataUrl: string | null): boolean {
  if (!dataUrl) {
    safeRemoveItem(KEYS.GAME_LOGO);
    return true;
  }
  return safeSetItem(KEYS.GAME_LOGO, dataUrl);
}

export function resetLocalPlayerProgress(): PlayerProfile {
  const freshProfile = createDefaultProfile();
  saveProfile(freshProfile);
  return freshProfile;
}
