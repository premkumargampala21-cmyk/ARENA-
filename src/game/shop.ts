import { getTotalSagaStars } from './rules.ts';
import type {
  BirdSkinId,
  BirdTrailId,
  PlayerProfile,
  RunCoinReward,
} from './types.ts';

export type CosmeticRarity = 'Common' | 'Rare' | 'Epic' | 'Legendary';

export interface BirdSkinDef {
  id: BirdSkinId;
  name: string;
  tagline: string;
  rarity: CosmeticRarity;
  price: number;
  ringPrimary: string;
  ringSecondary: string;
  wingRear: string;
  wingFront: string;
  accentGlow: string;
  crestStyle: 'none' | 'flame' | 'wave' | 'crown' | 'volt' | 'prism';
}

export interface BirdTrailDef {
  id: BirdTrailId;
  name: string;
  tagline: string;
  rarity: CosmeticRarity;
  price: number;
  category: 'Elemental' | 'Color' | 'Legendary';
  colors: string[];
  particleKind: 'breeze' | 'fire' | 'water' | 'sparkle' | 'petal' | 'rainbow';
}

export interface CoinTaskDef {
  id: string;
  title: string;
  description: string;
  rewardCoins: number;
  targetValue: number;
  metric:
    | 'registered'
    | 'gamesPlayed'
    | 'level1Cleared'
    | 'level5Cleared'
    | 'bestScore'
    | 'hasCustomFace'
    | 'totalSagaStars'
    | 'ownedCosmetics';
}

export const BIRD_SKINS: BirdSkinDef[] = [
  {
    id: 'classic',
    name: 'Sky Classic',
    tagline: 'Signature golden-blue wings & halo frame',
    rarity: 'Common',
    price: 0,
    ringPrimary: '#F5B700',
    ringSecondary: '#38BDF8',
    wingRear: '#FFD24C',
    wingFront: '#FFFFFF',
    accentGlow: 'rgba(245, 183, 0, 0.45)',
    crestStyle: 'none',
  },
  {
    id: 'fire_phoenix',
    name: 'Blaze Phoenix',
    tagline: 'Molten flame wings & solar ember crest',
    rarity: 'Common',
    price: 30,
    ringPrimary: '#F97316',
    ringSecondary: '#FACC15',
    wingRear: '#EA580C',
    wingFront: '#FDE047',
    accentGlow: 'rgba(249, 115, 22, 0.55)',
    crestStyle: 'flame',
  },
  {
    id: 'water_wave',
    name: 'Aqua Wave',
    tagline: 'Ocean-sapphire fins & tidal crystal rim',
    rarity: 'Common',
    price: 45,
    ringPrimary: '#06B6D4',
    ringSecondary: '#93C5FD',
    wingRear: '#0284C7',
    wingFront: '#BAE6FD',
    accentGlow: 'rgba(6, 182, 212, 0.55)',
    crestStyle: 'wave',
  },
  {
    id: 'emerald_dragon',
    name: 'Emerald Wind',
    tagline: 'Jade storm feathers & luminous mint edge',
    rarity: 'Rare',
    price: 120,
    ringPrimary: '#10B981',
    ringSecondary: '#A7F3D0',
    wingRear: '#059669',
    wingFront: '#6EE7B7',
    accentGlow: 'rgba(16, 185, 129, 0.52)',
    crestStyle: 'crown',
  },
  {
    id: 'royal_amethyst',
    name: 'Royal Amethyst',
    tagline: 'Imperial violet wings & gilded crown ring',
    rarity: 'Rare',
    price: 250,
    ringPrimary: '#A855F7',
    ringSecondary: '#F5B700',
    wingRear: '#7E22CE',
    wingFront: '#E9D5FF',
    accentGlow: 'rgba(168, 85, 247, 0.52)',
    crestStyle: 'crown',
  },
  {
    id: 'sakura_rose',
    name: 'Sakura Rose',
    tagline: 'Blossom-pink plumage & pearl shimmer rim',
    rarity: 'Epic',
    price: 550,
    ringPrimary: '#EC4899',
    ringSecondary: '#FBCFE8',
    wingRear: '#DB2777',
    wingFront: '#FCE7F3',
    accentGlow: 'rgba(236, 72, 153, 0.52)',
    crestStyle: 'wave',
  },
  {
    id: 'cyber_volt',
    name: 'Cyber Volt',
    tagline: 'High-voltage cyan wings & lightning crown',
    rarity: 'Epic',
    price: 950,
    ringPrimary: '#22D3EE',
    ringSecondary: '#3B82F6',
    wingRear: '#0EA5E9',
    wingFront: '#E0F2FE',
    accentGlow: 'rgba(34, 211, 238, 0.6)',
    crestStyle: 'volt',
  },
  {
    id: 'prism_legend',
    name: 'Prism Legend',
    tagline: 'Animated shifting rainbow aura & golden crest',
    rarity: 'Legendary',
    price: 1800,
    ringPrimary: '#F5B700',
    ringSecondary: '#EC4899',
    wingRear: '#38BDF8',
    wingFront: '#FDE047',
    accentGlow: 'rgba(250, 204, 21, 0.65)',
    crestStyle: 'prism',
  },
  {
    id: 'solar_emperor',
    name: 'Solar Emperor',
    tagline: 'Radiant sun-forged gold wings & sovereign crown',
    rarity: 'Legendary',
    price: 2400,
    ringPrimary: '#FACC15',
    ringSecondary: '#F97316',
    wingRear: '#D97706',
    wingFront: '#FEF08A',
    accentGlow: 'rgba(250, 204, 21, 0.72)',
    crestStyle: 'crown',
  },
  {
    id: 'celestial_god',
    name: 'Celestial Sovereign',
    tagline: 'Mythic astral diamond plumage & chromatic crown',
    rarity: 'Legendary',
    price: 3500,
    ringPrimary: '#E0F2FE',
    ringSecondary: '#F5B700',
    wingRear: '#818CF8',
    wingFront: '#FFFFFF',
    accentGlow: 'rgba(129, 140, 248, 0.72)',
    crestStyle: 'prism',
  },
];

export const BIRD_TRAILS: BirdTrailDef[] = [
  {
    id: 'classic',
    name: 'Sky Breeze',
    tagline: 'Soft cloud-white & sky-blue slipstream',
    rarity: 'Common',
    price: 0,
    category: 'Elemental',
    colors: ['#38BDF8', '#BAE6FD', '#FFFFFF'],
    particleKind: 'breeze',
  },
  {
    id: 'fire',
    name: 'Fire Blaze',
    tagline: 'Roaring flame ribbon with rising embers',
    rarity: 'Common',
    price: 25,
    category: 'Elemental',
    colors: ['#DC2626', '#F97316', '#FACC15', '#FEF08A'],
    particleKind: 'fire',
  },
  {
    id: 'water',
    name: 'Water Splash',
    tagline: 'Flowing ocean stream with aqua droplets',
    rarity: 'Common',
    price: 35,
    category: 'Elemental',
    colors: ['#0284C7', '#06B6D4', '#67E8F9', '#E0F2FE'],
    particleKind: 'water',
  },
  {
    id: 'gold',
    name: 'Golden Comet',
    tagline: 'Radiant gold tail with starlight sparks',
    rarity: 'Rare',
    price: 110,
    category: 'Color',
    colors: ['#D97706', '#F5B700', '#FDE047', '#FFFFFF'],
    particleKind: 'sparkle',
  },
  {
    id: 'emerald',
    name: 'Emerald Aurora',
    tagline: 'Vivid green-jade glowing aurora wake',
    rarity: 'Rare',
    price: 180,
    category: 'Color',
    colors: ['#059669', '#10B981', '#34D399', '#A7F3D0'],
    particleKind: 'sparkle',
  },
  {
    id: 'crimson',
    name: 'Ruby Surge',
    tagline: 'Bold crimson-red & coral velocity trail',
    rarity: 'Epic',
    price: 420,
    category: 'Color',
    colors: ['#BE123C', '#F43F5E', '#FB7185', '#FFE4E6'],
    particleKind: 'sparkle',
  },
  {
    id: 'violet',
    name: 'Purple Nebula',
    tagline: 'Deep violet & lilac stardust tail',
    rarity: 'Epic',
    price: 650,
    category: 'Color',
    colors: ['#6D28D9', '#A855F7', '#D8B4FE', '#FAF5FF'],
    particleKind: 'sparkle',
  },
  {
    id: 'sakura',
    name: 'Pink Sakura',
    tagline: 'Drifting rose-pink blossom petal trail',
    rarity: 'Epic',
    price: 850,
    category: 'Color',
    colors: ['#DB2777', '#F472B6', '#FBCFE8', '#FFFFFF'],
    particleKind: 'petal',
  },
  {
    id: 'rainbow',
    name: 'Rainbow Spectrum',
    tagline: 'Multi-color prismatic sky ribbon',
    rarity: 'Legendary',
    price: 1600,
    category: 'Legendary',
    colors: ['#EF4444', '#F97316', '#FACC15', '#22C55E', '#38BDF8', '#A855F7'],
    particleKind: 'rainbow',
  },
  {
    id: 'celestial_nova',
    name: 'Celestial Nova',
    tagline: 'Mythic starfire aurora with diamond comets',
    rarity: 'Legendary',
    price: 2500,
    category: 'Legendary',
    colors: ['#F5B700', '#FDE047', '#38BDF8', '#C084FC', '#EC4899', '#FFFFFF'],
    particleKind: 'rainbow',
  },
];

export const COIN_TASKS: CoinTaskDef[] = [
  {
    id: 'task_register_pilot',
    title: 'Welcome Pilot Bonus',
    description: 'Set your display name and enter SKYFACE SAGA',
    rewardCoins: 60,
    targetValue: 1,
    metric: 'registered',
  },
  {
    id: 'task_first_flight',
    title: 'First Sky Takeoff',
    description: 'Complete your first flight in any mode',
    rewardCoins: 45,
    targetValue: 1,
    metric: 'gamesPlayed',
  },
  {
    id: 'task_custom_face',
    title: 'Face Hero Identity',
    description: 'Upload or scan your circular face photo',
    rewardCoins: 70,
    targetValue: 1,
    metric: 'hasCustomFace',
  },
  {
    id: 'task_clear_lvl1',
    title: 'Dawn Valley Clear',
    description: 'Complete Level 1 (Morning Breeze) with 1+ star',
    rewardCoins: 80,
    targetValue: 1,
    metric: 'level1Cleared',
  },
  {
    id: 'task_score_10',
    title: 'Sky Sprinter',
    description: 'Score 10 points in a single flight',
    rewardCoins: 85,
    targetValue: 10,
    metric: 'bestScore',
  },
  {
    id: 'task_flights_5',
    title: 'Frequent Flyer',
    description: 'Complete 5 total flights',
    rewardCoins: 100,
    targetValue: 5,
    metric: 'gamesPlayed',
  },
  {
    id: 'task_stars_6',
    title: 'Star Hunter',
    description: 'Collect 6 total Saga Stars across levels',
    rewardCoins: 120,
    targetValue: 6,
    metric: 'totalSagaStars',
  },
  {
    id: 'task_first_purchase',
    title: 'Style Collector',
    description: 'Unlock your first bird skin or elemental tail',
    rewardCoins: 75,
    targetValue: 1,
    metric: 'ownedCosmetics',
  },
  {
    id: 'task_clear_lvl5',
    title: 'Valley Gatekeeper',
    description: 'Clear Level 5 to unlock Cloud Heights',
    rewardCoins: 150,
    targetValue: 1,
    metric: 'level5Cleared',
  },
  {
    id: 'task_score_25',
    title: 'SkyFace Champion',
    description: 'Reach a single-run high score of 25',
    rewardCoins: 200,
    targetValue: 25,
    metric: 'bestScore',
  },
];

export function getBirdSkinDef(id: BirdSkinId | undefined): BirdSkinDef {
  return BIRD_SKINS.find((s) => s.id === id) ?? BIRD_SKINS[0];
}

export function getBirdTrailDef(id: BirdTrailId | undefined): BirdTrailDef {
  return BIRD_TRAILS.find((t) => t.id === id) ?? BIRD_TRAILS[0];
}

/**
 * Pure level & flight coin reward calculator (scales cleanly for unlimited levels).
 */
export function computeRunCoinReward(params: {
  score: number;
  durationSeconds: number;
  levelNumber: number;
  starsEarned: 0 | 1 | 2 | 3;
  previousStarsOnLevel: 0 | 1 | 2 | 3;
  clearedLevelForFirstTime: boolean;
  collectedRunCoins?: number;
  doubleCoinsActive?: boolean;
}): RunCoinReward {
  const safeScore = Math.max(0, Math.floor(params.score));
  const safeLevel = Math.max(1, Math.floor(params.levelNumber));
  const scoreCoins =
    safeScore > 0 ? safeScore * 3 : params.durationSeconds >= 3 ? 5 : 0;

  const starCoins = params.starsEarned * 15;
  const firstClearBonus = params.clearedLevelForFirstTime
    ? 40 + Math.min(260, safeLevel * 5)
    : 0;
  const newStarsGained = Math.max(
    0,
    params.starsEarned - params.previousStarsOnLevel,
  );
  const starUpgradeBonus =
    !params.clearedLevelForFirstTime && newStarsGained > 0
      ? newStarsGained * 20
      : 0;
  const collectedRunCoins = Math.max(
    0,
    Math.floor(params.collectedRunCoins ?? 0),
  );
  const boosterMultiplier = params.doubleCoinsActive ? 2 : 1;

  const baseCoins =
    scoreCoins +
    starCoins +
    firstClearBonus +
    starUpgradeBonus +
    collectedRunCoins;
  const totalCoins = baseCoins * boosterMultiplier;

  return {
    totalCoins,
    scoreCoins,
    starCoins,
    firstClearBonus,
    starUpgradeBonus,
    collectedRunCoins,
    boosterMultiplier,
  };
}

export function getTaskProgress(
  task: CoinTaskDef,
  profile: PlayerProfile,
  context: { hasCustomFace: boolean },
): number {
  switch (task.metric) {
    case 'registered':
      return profile.hasCompletedRegistration || profile.nickname.trim().length >= 2
        ? 1
        : 0;
    case 'gamesPlayed':
      return profile.gamesPlayed;
    case 'level1Cleared':
      return profile.sagaProgress[1]?.completed ? 1 : 0;
    case 'level5Cleared':
      return profile.sagaProgress[5]?.completed ? 1 : 0;
    case 'bestScore':
      return profile.highestScore;
    case 'hasCustomFace':
      return context.hasCustomFace ? 1 : 0;
    case 'totalSagaStars':
      return getTotalSagaStars(profile.sagaProgress);
    case 'ownedCosmetics': {
      const extraSkins = profile.ownedSkins.filter((id) => id !== 'classic').length;
      const extraTrails = profile.ownedTrails.filter((id) => id !== 'classic').length;
      return extraSkins + extraTrails;
    }
    default:
      return 0;
  }
}

export function getClaimableTaskCount(
  profile: PlayerProfile,
  context: { hasCustomFace: boolean },
): number {
  const claimed = new Set(profile.claimedTaskIds);
  let count = 0;
  for (const task of COIN_TASKS) {
    if (claimed.has(task.id)) continue;
    if (getTaskProgress(task, profile, context) >= task.targetValue) {
      count += 1;
    }
  }
  return count;
}

export function claimTaskReward(
  profile: PlayerProfile,
  taskId: string,
  context: { hasCustomFace: boolean },
): {
  success: boolean;
  rewardCoins: number;
  nextProfile: PlayerProfile;
  reason?: string;
} {
  const task = COIN_TASKS.find((t) => t.id === taskId);
  if (!task) {
    return {
      success: false,
      rewardCoins: 0,
      nextProfile: profile,
      reason: 'Task not found.',
    };
  }
  if (profile.claimedTaskIds.includes(taskId)) {
    return {
      success: false,
      rewardCoins: 0,
      nextProfile: profile,
      reason: 'Task reward already claimed.',
    };
  }
  const progress = getTaskProgress(task, profile, context);
  if (progress < task.targetValue) {
    return {
      success: false,
      rewardCoins: 0,
      nextProfile: profile,
      reason: 'Task is not completed yet.',
    };
  }

  return {
    success: true,
    rewardCoins: task.rewardCoins,
    nextProfile: {
      ...profile,
      coins: profile.coins + task.rewardCoins,
      claimedTaskIds: [...profile.claimedTaskIds, taskId],
      updatedAt: new Date().toISOString(),
    },
  };
}

export function purchaseOrEquipSkin(
  profile: PlayerProfile,
  skinId: BirdSkinId,
): {
  success: boolean;
  action: 'equipped' | 'purchased' | 'insufficient';
  nextProfile: PlayerProfile;
} {
  const skin = getBirdSkinDef(skinId);
  if (profile.ownedSkins.includes(skin.id)) {
    return {
      success: true,
      action: 'equipped',
      nextProfile: {
        ...profile,
        equippedSkin: skin.id,
        updatedAt: new Date().toISOString(),
      },
    };
  }
  if (profile.coins < skin.price) {
    return {
      success: false,
      action: 'insufficient',
      nextProfile: profile,
    };
  }
  return {
    success: true,
    action: 'purchased',
    nextProfile: {
      ...profile,
      coins: profile.coins - skin.price,
      ownedSkins: [...profile.ownedSkins, skin.id],
      equippedSkin: skin.id,
      updatedAt: new Date().toISOString(),
    },
  };
}

export function purchaseOrEquipTrail(
  profile: PlayerProfile,
  trailId: BirdTrailId,
): {
  success: boolean;
  action: 'equipped' | 'purchased' | 'insufficient';
  nextProfile: PlayerProfile;
} {
  const trail = getBirdTrailDef(trailId);
  if (profile.ownedTrails.includes(trail.id)) {
    return {
      success: true,
      action: 'equipped',
      nextProfile: {
        ...profile,
        equippedTrail: trail.id,
        updatedAt: new Date().toISOString(),
      },
    };
  }
  if (profile.coins < trail.price) {
    return {
      success: false,
      action: 'insufficient',
      nextProfile: profile,
    };
  }
  return {
    success: true,
    action: 'purchased',
    nextProfile: {
      ...profile,
      coins: profile.coins - trail.price,
      ownedTrails: [...profile.ownedTrails, trail.id],
      equippedTrail: trail.id,
      updatedAt: new Date().toISOString(),
    },
  };
}
