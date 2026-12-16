import { getTotalSagaStars } from './rules.ts';
import type { BoosterId, BoosterInventory, PlayerProfile } from './types.ts';

export const SPIN_COOLDOWN_MS = 24 * 60 * 60 * 1000;

export interface SpinWheelSlice {
  id: string;
  label: string;
  shortLabel: string;
  rewardCoins: number;
  rewardBooster?: BoosterId;
  boosterQty: number;
  allBoostersBonus?: number;
  weight: number;
  colorHex: string;
  accentTextHex: string;
}

export const SPIN_WHEEL_SLICES: SpinWheelSlice[] = [
  {
    id: 'spin_50',
    label: '+50 Sky Coins',
    shortLabel: '+50',
    rewardCoins: 50,
    boosterQty: 0,
    weight: 22,
    colorHex: '#0F2552',
    accentTextHex: '#FFD24C',
  },
  {
    id: 'spin_magnet',
    label: '+2 Coin Magnets & 25 Coins',
    shortLabel: '2x MAG',
    rewardCoins: 25,
    rewardBooster: 'magnet',
    boosterQty: 2,
    weight: 14,
    colorHex: '#133C6E',
    accentTextHex: '#38BDF8',
  },
  {
    id: 'spin_120',
    label: '+120 Sky Coins',
    shortLabel: '+120',
    rewardCoins: 120,
    boosterQty: 0,
    weight: 18,
    colorHex: '#1B3A75',
    accentTextHex: '#FFD24C',
  },
  {
    id: 'spin_shield',
    label: '+2 Start Shields & 25 Coins',
    shortLabel: '2x SHD',
    rewardCoins: 25,
    rewardBooster: 'shield',
    boosterQty: 2,
    weight: 13,
    colorHex: '#0D2B5B',
    accentTextHex: '#7DD3FC',
  },
  {
    id: 'spin_250',
    label: '+250 Sky Coins',
    shortLabel: '+250',
    rewardCoins: 250,
    boosterQty: 0,
    weight: 12,
    colorHex: '#7C4D00',
    accentTextHex: '#FEF08A',
  },
  {
    id: 'spin_double',
    label: '+2 Double Coin Boosts',
    shortLabel: '2x COIN',
    rewardCoins: 40,
    rewardBooster: 'doubleCoins',
    boosterQty: 2,
    weight: 10,
    colorHex: '#1E2F6F',
    accentTextHex: '#FFD24C',
  },
  {
    id: 'spin_450',
    label: '+450 Sky Coins',
    shortLabel: '+450',
    rewardCoins: 450,
    boosterQty: 0,
    weight: 7,
    colorHex: '#9A6300',
    accentTextHex: '#FFFFFF',
  },
  {
    id: 'spin_jackpot',
    label: '750 JACKPOT + ALL BOOSTERS!',
    shortLabel: '750★',
    rewardCoins: 750,
    boosterQty: 0,
    allBoostersBonus: 1,
    weight: 4,
    colorHex: '#F5B700',
    accentTextHex: '#060E20',
  },
];

export function formatCountdownMs(remainingMs: number): string {
  const safeSec = Math.max(0, Math.ceil(remainingMs / 1000));
  const hours = Math.floor(safeSec / 3600);
  const mins = Math.floor((safeSec % 3600) / 60);
  const secs = safeSec % 60;
  return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function getSpinAvailability(
  lastDailySpinAt: string | null | undefined,
  nowMs: number = Date.now(),
): {
  canSpin: boolean;
  remainingMs: number;
  nextSpinAtMs: number;
  formattedCountdown: string;
} {
  if (!lastDailySpinAt) {
    return {
      canSpin: true,
      remainingMs: 0,
      nextSpinAtMs: nowMs,
      formattedCountdown: '00:00:00',
    };
  }
  const parsed = Date.parse(lastDailySpinAt);
  if (!Number.isFinite(parsed)) {
    return {
      canSpin: true,
      remainingMs: 0,
      nextSpinAtMs: nowMs,
      formattedCountdown: '00:00:00',
    };
  }

  const nextSpinAtMs = parsed + SPIN_COOLDOWN_MS;
  const remainingMs = Math.max(0, nextSpinAtMs - nowMs);
  return {
    canSpin: remainingMs === 0,
    remainingMs,
    nextSpinAtMs,
    formattedCountdown: formatCountdownMs(remainingMs),
  };
}

export function pickSpinSlice(randomUnit: number = Math.random()): {
  slice: SpinWheelSlice;
  index: number;
} {
  const totalWeight = SPIN_WHEEL_SLICES.reduce((sum, s) => sum + s.weight, 0);
  const clamped = Math.max(0, Math.min(0.999999, randomUnit));
  let cursor = clamped * totalWeight;

  for (let i = 0; i < SPIN_WHEEL_SLICES.length; i += 1) {
    cursor -= SPIN_WHEEL_SLICES[i].weight;
    if (cursor <= 0) {
      return { slice: SPIN_WHEEL_SLICES[i], index: i };
    }
  }
  return {
    slice: SPIN_WHEEL_SLICES[0],
    index: 0,
  };
}

export function applyDailySpinReward(
  profile: PlayerProfile,
  slice: SpinWheelSlice,
  nowMs: number = Date.now(),
): {
  success: boolean;
  reason?: string;
  slice: SpinWheelSlice;
  nextProfile: PlayerProfile;
} {
  const availability = getSpinAvailability(profile.lastDailySpinAt, nowMs);
  if (!availability.canSpin) {
    return {
      success: false,
      reason: `Next free spin unlocks in ${availability.formattedCountdown}.`,
      slice,
      nextProfile: profile,
    };
  }

  const nextBoosters: BoosterInventory = {
    shield: profile.boosters?.shield ?? 0,
    magnet: profile.boosters?.magnet ?? 0,
    doubleCoins: profile.boosters?.doubleCoins ?? 0,
  };

  if (slice.rewardBooster && slice.boosterQty > 0) {
    nextBoosters[slice.rewardBooster] += slice.boosterQty;
  }
  if (slice.allBoostersBonus && slice.allBoostersBonus > 0) {
    nextBoosters.shield += slice.allBoostersBonus;
    nextBoosters.magnet += slice.allBoostersBonus;
    nextBoosters.doubleCoins += slice.allBoostersBonus;
  }

  const nowIso = new Date(nowMs).toISOString();
  return {
    success: true,
    slice,
    nextProfile: {
      ...profile,
      coins: profile.coins + slice.rewardCoins,
      boosters: nextBoosters,
      lastDailySpinAt: nowIso,
      totalDailySpins: (profile.totalDailySpins ?? 0) + 1,
      updatedAt: nowIso,
    },
  };
}

export interface MilestoneChestDef {
  id: string;
  title: string;
  requiredStars: number;
  rewardCoins: number;
  boosters: Partial<BoosterInventory>;
}

export const MILESTONE_CHESTS: MilestoneChestDef[] = [
  {
    id: 'chest_stars_5',
    title: 'Bronze Sky Chest',
    requiredStars: 5,
    rewardCoins: 100,
    boosters: { shield: 1 },
  },
  {
    id: 'chest_stars_15',
    title: 'Silver Wing Vault',
    requiredStars: 15,
    rewardCoins: 240,
    boosters: { magnet: 2 },
  },
  {
    id: 'chest_stars_30',
    title: 'Royal Gold Chest',
    requiredStars: 30,
    rewardCoins: 450,
    boosters: { shield: 2, doubleCoins: 1 },
  },
  {
    id: 'chest_stars_50',
    title: 'Astral Sapphire Vault',
    requiredStars: 50,
    rewardCoins: 800,
    boosters: { shield: 2, magnet: 2, doubleCoins: 2 },
  },
  {
    id: 'chest_stars_100',
    title: 'Celestial Sovereign Chest',
    requiredStars: 100,
    rewardCoins: 1600,
    boosters: { shield: 4, magnet: 4, doubleCoins: 3 },
  },
];

export function claimMilestoneChest(
  profile: PlayerProfile,
  chestId: string,
  nowMs: number = Date.now(),
): {
  success: boolean;
  reason?: string;
  chest?: MilestoneChestDef;
  nextProfile: PlayerProfile;
} {
  const chest = MILESTONE_CHESTS.find((c) => c.id === chestId);
  if (!chest) {
    return { success: false, reason: 'Chest not found.', nextProfile: profile };
  }
  const claimed = profile.claimedChestIds ?? [];
  if (claimed.includes(chest.id)) {
    return {
      success: false,
      reason: 'Chest already claimed.',
      chest,
      nextProfile: profile,
    };
  }
  const totalStars = getTotalSagaStars(profile.sagaProgress);
  if (totalStars < chest.requiredStars) {
    return {
      success: false,
      reason: `Earn ${chest.requiredStars} Saga Stars to open.`,
      chest,
      nextProfile: profile,
    };
  }

  const nextBoosters: BoosterInventory = {
    shield: (profile.boosters?.shield ?? 0) + (chest.boosters.shield ?? 0),
    magnet: (profile.boosters?.magnet ?? 0) + (chest.boosters.magnet ?? 0),
    doubleCoins:
      (profile.boosters?.doubleCoins ?? 0) + (chest.boosters.doubleCoins ?? 0),
  };

  return {
    success: true,
    chest,
    nextProfile: {
      ...profile,
      coins: profile.coins + chest.rewardCoins,
      boosters: nextBoosters,
      claimedChestIds: [...claimed, chest.id],
      updatedAt: new Date(nowMs).toISOString(),
    },
  };
}

export interface DailyStreakRewardDef {
  day: number;
  coins: number;
  bonusLabel?: string;
  boosters?: Partial<BoosterInventory>;
}

export const DAILY_STREAK_REWARDS: DailyStreakRewardDef[] = [
  { day: 1, coins: 50 },
  { day: 2, coins: 85, bonusLabel: '+1 Shield', boosters: { shield: 1 } },
  { day: 3, coins: 120 },
  { day: 4, coins: 175, bonusLabel: '+1 Magnet', boosters: { magnet: 1 } },
  { day: 5, coins: 240 },
  { day: 6, coins: 320, bonusLabel: '+1 2x Coins', boosters: { doubleCoins: 1 } },
  {
    day: 7,
    coins: 550,
    bonusLabel: '+2 Shield & Magnet',
    boosters: { shield: 2, magnet: 2 },
  },
];

export function getLocalDateKey(nowMs: number = Date.now()): string {
  const d = new Date(nowMs);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function getPreviousDateKey(todayKey: string): string {
  const [y, m, d] = todayKey.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, (d || 1) - 1);
  return getLocalDateKey(dt.getTime());
}

export function getDailyStreakState(
  profile: PlayerProfile,
  todayKey: string = getLocalDateKey(),
): {
  claimedToday: boolean;
  effectiveStreak: number;
  nextClaimDay: number;
  nextReward: DailyStreakRewardDef;
} {
  const lastDate = profile.lastDailyStreakDate;
  const claimedToday = lastDate === todayKey;
  const yesterdayKey = getPreviousDateKey(todayKey);
  const currentStreak = profile.dailyStreak ?? 0;

  if (claimedToday) {
    const dayIndex = Math.max(1, ((currentStreak - 1) % 7) + 1);
    return {
      claimedToday: true,
      effectiveStreak: currentStreak,
      nextClaimDay: dayIndex,
      nextReward: DAILY_STREAK_REWARDS[dayIndex - 1],
    };
  }

  const continuing = lastDate === yesterdayKey;
  const effectiveStreak = continuing ? currentStreak : 0;
  const nextClaimDay = (effectiveStreak % 7) + 1;
  return {
    claimedToday: false,
    effectiveStreak,
    nextClaimDay,
    nextReward: DAILY_STREAK_REWARDS[nextClaimDay - 1],
  };
}

export function claimDailyStreakReward(
  profile: PlayerProfile,
  todayKey: string = getLocalDateKey(),
  nowMs: number = Date.now(),
): {
  success: boolean;
  reason?: string;
  reward: DailyStreakRewardDef;
  nextProfile: PlayerProfile;
} {
  const state = getDailyStreakState(profile, todayKey);
  if (state.claimedToday) {
    return {
      success: false,
      reason: 'Today’s daily streak bonus is already claimed.',
      reward: state.nextReward,
      nextProfile: profile,
    };
  }

  const nextBoosters: BoosterInventory = {
    shield: (profile.boosters?.shield ?? 0) + (state.nextReward.boosters?.shield ?? 0),
    magnet: (profile.boosters?.magnet ?? 0) + (state.nextReward.boosters?.magnet ?? 0),
    doubleCoins:
      (profile.boosters?.doubleCoins ?? 0) +
      (state.nextReward.boosters?.doubleCoins ?? 0),
  };

  const nextStreak = state.effectiveStreak + 1;
  return {
    success: true,
    reward: state.nextReward,
    nextProfile: {
      ...profile,
      coins: profile.coins + state.nextReward.coins,
      boosters: nextBoosters,
      dailyStreak: nextStreak,
      lastDailyStreakDate: todayKey,
      updatedAt: new Date(nowMs).toISOString(),
    },
  };
}

export interface PilotRankInfo {
  title: string;
  tierIndex: number;
  points: number;
  progressPct: number;
  nextTitle: string | null;
  nextPointsRequired: number | null;
  badgeColorHex: string;
}

const PILOT_RANK_TIERS = [
  { title: 'Sky Cadet', minPoints: 0, badgeColorHex: '#38BDF8' },
  { title: 'Wing Ace', minPoints: 120, badgeColorHex: '#60A5FA' },
  { title: 'Cloud Commander', minPoints: 350, badgeColorHex: '#F5B700' },
  { title: 'Storm Captain', minPoints: 750, badgeColorHex: '#FBBF24' },
  { title: 'Celestial Legend', minPoints: 1400, badgeColorHex: '#FFD24C' },
];

export function getPilotRankInfo(profile: PlayerProfile): PilotRankInfo {
  const stars = getTotalSagaStars(profile.sagaProgress);
  const unlockedLvl = Math.max(1, profile.highestUnlockedSagaLevel || 1);
  const points =
    stars * 18 +
    Math.max(0, profile.highestScore) * 6 +
    (unlockedLvl - 1) * 25 +
    Math.max(0, profile.gamesPlayed) * 4;

  let tierIndex = 0;
  for (let i = 0; i < PILOT_RANK_TIERS.length; i += 1) {
    if (points >= PILOT_RANK_TIERS[i].minPoints) {
      tierIndex = i;
    }
  }

  const curr = PILOT_RANK_TIERS[tierIndex];
  const next = PILOT_RANK_TIERS[tierIndex + 1] ?? null;
  const progressPct = next
    ? Math.min(
        100,
        Math.max(
          0,
          Math.round(
            ((points - curr.minPoints) / (next.minPoints - curr.minPoints)) * 100,
          ),
        ),
      )
    : 100;

  return {
    title: curr.title,
    tierIndex: tierIndex + 1,
    points,
    progressPct,
    nextTitle: next?.title ?? null,
    nextPointsRequired: next?.minPoints ?? null,
    badgeColorHex: curr.badgeColorHex,
  };
}
