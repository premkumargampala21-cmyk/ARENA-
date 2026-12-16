import type { GameModeId, GlobalLeaderboardEntry, WorldChallengeMatch, WorldOnlinePlayer, WorldPresenceSnapshot } from './types.ts';

export interface CountryInfo {
  code: string;
  name: string;
  flag: string;
}

export const COUNTRY_DIRECTORY: Record<string, CountryInfo> = {
  IN: { code: 'IN', name: 'India', flag: '🇮🇳' },
  US: { code: 'US', name: 'United States', flag: '🇺🇸' },
  GB: { code: 'GB', name: 'United Kingdom', flag: '🇬🇧' },
  CA: { code: 'CA', name: 'Canada', flag: '🇨🇦' },
  AU: { code: 'AU', name: 'Australia', flag: '🇦🇺' },
  JP: { code: 'JP', name: 'Japan', flag: '🇯🇵' },
  KR: { code: 'KR', name: 'South Korea', flag: '🇰🇷' },
  DE: { code: 'DE', name: 'Germany', flag: '🇩🇪' },
  FR: { code: 'FR', name: 'France', flag: '🇫🇷' },
  BR: { code: 'BR', name: 'Brazil', flag: '🇧🇷' },
  SG: { code: 'SG', name: 'Singapore', flag: '🇸🇬' },
  AE: { code: 'AE', name: 'UAE', flag: '🇦🇪' },
  ID: { code: 'ID', name: 'Indonesia', flag: '🇮🇩' },
  PH: { code: 'PH', name: 'Philippines', flag: '🇵🇭' },
  MX: { code: 'MX', name: 'Mexico', flag: '🇲🇽' },
  IT: { code: 'IT', name: 'Italy', flag: '🇮🇹' },
  ES: { code: 'ES', name: 'Spain', flag: '🇪🇸' },
  NL: { code: 'NL', name: 'Netherlands', flag: '🇳🇱' },
  ZA: { code: 'ZA', name: 'South Africa', flag: '🇿🇦' },
  NG: { code: 'NG', name: 'Nigeria', flag: '🇳🇬' },
  MY: { code: 'MY', name: 'Malaysia', flag: '🇲🇾' },
  TH: { code: 'TH', name: 'Thailand', flag: '🇹🇭' },
  NZ: { code: 'NZ', name: 'New Zealand', flag: '🇳🇿' },
  SE: { code: 'SE', name: 'Sweden', flag: '🇸🇪' },
  TR: { code: 'TR', name: 'Turkey', flag: '🇹🇷' },
};

const WORLD_CIRCUIT_TRIALS: Array<{
  id: string;
  title: string;
  countryCode: string;
  targetOffset: number;
  mode: GameModeId;
}> = [
  { id: 'circuit_tokyo', title: 'Tokyo Sky Circuit', countryCode: 'JP', targetOffset: 4, mode: 'classic' },
  { id: 'circuit_rio', title: 'Rio Horizon Cup', countryCode: 'BR', targetOffset: 5, mode: 'action' },
  { id: 'circuit_london', title: 'London Cloud Rally', countryCode: 'GB', targetOffset: 4, mode: 'quiz' },
  { id: 'circuit_sydney', title: 'Sydney Sunburst Run', countryCode: 'AU', targetOffset: 6, mode: 'classic' },
  { id: 'circuit_seoul', title: 'Seoul Starlight Sprint', countryCode: 'KR', targetOffset: 5, mode: 'action' },
  { id: 'circuit_dubai', title: 'Dubai Golden Spire', countryCode: 'AE', targetOffset: 6, mode: 'classic' },
  { id: 'circuit_singapore', title: 'Singapore Marina Dash', countryCode: 'SG', targetOffset: 4, mode: 'quiz' },
  { id: 'circuit_newyork', title: 'New York Skyline Duel', countryCode: 'US', targetOffset: 5, mode: 'classic' },
];

export function getCountryInfo(rawCode?: string): CountryInfo {
  const code = (rawCode || 'IN').toUpperCase().slice(0, 2);
  if (COUNTRY_DIRECTORY[code]) {
    return COUNTRY_DIRECTORY[code];
  }
  const safeCode = /^[A-Z]{2}$/.test(code) ? code : 'IN';
  const flag = String.fromCodePoint(
    0x1f1e6 + (safeCode.charCodeAt(0) - 65),
    0x1f1e6 + (safeCode.charCodeAt(1) - 65),
  );
  return {
    code: safeCode,
    name: safeCode,
    flag,
  };
}

export function sanitizeCountryCode(raw?: string): string {
  const cleaned = String(raw || 'IN')
    .trim()
    .toUpperCase()
    .slice(0, 2);
  return /^[A-Z]{2}$/.test(cleaned) ? cleaned : 'IN';
}

export function sanitizePlayerLabel(raw?: string, fallback = 'SkyFace Pilot'): string {
  const cleaned = String(raw || '')
    .replace(/[<>&"'`]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 24);
  return cleaned.length >= 2 ? cleaned : fallback;
}

export function aggregateWorldPresence(
  players: WorldOnlinePlayer[],
): WorldPresenceSnapshot {
  const counts = new Map<string, number>();
  for (const p of players) {
    const code = sanitizeCountryCode(p.countryCode);
    counts.set(code, (counts.get(code) ?? 0) + 1);
  }

  const countries = Array.from(counts.entries())
    .map(([countryCode, count]) => {
      const info = getCountryInfo(countryCode);
      return {
        countryCode: info.code,
        countryName: info.name,
        flag: info.flag,
        count,
      };
    })
    .sort((a, b) => b.count - a.count || a.countryName.localeCompare(b.countryName));

  return {
    totalOnline: players.length,
    countries,
    players: players.slice(0, 24),
    updatedAt: new Date().toISOString(),
  };
}

export interface RandomChallengeInput {
  onlinePlayers: WorldOnlinePlayer[];
  leaderboardPlayers: Array<
    Pick<GlobalLeaderboardEntry, 'uid' | 'displayName' | 'countryCode' | 'bestScore' | 'bestMode'>
  >;
  excludeIds: string[];
  playerBestScore: number;
  highestUnlockedSagaLevel: number;
  randomInt: (maxExclusive: number) => number;
  challengeId: string;
}

export function buildRandomWorldChallenge(
  input: RandomChallengeInput,
): WorldChallengeMatch {
  const excludeSet = new Set(input.excludeIds);
  const maxSelectableLevel = Math.max(3, Math.min(30, input.highestUnlockedSagaLevel + 1));
  const modes: GameModeId[] = ['classic', 'action', 'quiz'];

  // 1. Prefer live online players from around the world
  const liveCandidates = input.onlinePlayers.filter(
    (p) => !excludeSet.has(p.publicId),
  );

  // 2. Next prefer real global leaderboard pilots
  const boardCandidates = input.leaderboardPlayers.filter(
    (p) => !excludeSet.has(p.uid) && p.bestScore > 0,
  );

  const pickLevel = () => 1 + input.randomInt(maxSelectableLevel);

  if (liveCandidates.length > 0) {
    const chosen = liveCandidates[input.randomInt(liveCandidates.length)];
    const country = getCountryInfo(chosen.countryCode);
    const targetScore = Math.max(
      4,
      Math.min(45, chosen.bestScore > 0 ? chosen.bestScore : Math.max(5, input.playerBestScore + 2)),
    );
    const rewardCoins = Math.min(180, 45 + targetScore * 3);
    return {
      challengeId: input.challengeId,
      opponentId: chosen.publicId,
      opponentName: chosen.nickname,
      opponentCountryCode: country.code,
      opponentCountryName: country.name,
      opponentFlag: country.flag,
      source: 'online_player',
      targetScore,
      levelNumber: pickLevel(),
      gameMode: modes[input.randomInt(modes.length)],
      rewardCoins,
      createdAt: new Date().toISOString(),
    };
  }

  if (boardCandidates.length > 0) {
    const chosen = boardCandidates[input.randomInt(boardCandidates.length)];
    const country = getCountryInfo(chosen.countryCode);
    const targetScore = Math.max(4, Math.min(50, chosen.bestScore));
    const rewardCoins = Math.min(200, 50 + targetScore * 3);
    return {
      challengeId: input.challengeId,
      opponentId: chosen.uid,
      opponentName: chosen.displayName,
      opponentCountryCode: country.code,
      opponentCountryName: country.name,
      opponentFlag: country.flag,
      source: 'global_leaderboard',
      targetScore,
      levelNumber: pickLevel(),
      gameMode: chosen.bestMode || modes[input.randomInt(modes.length)],
      rewardCoins,
      createdAt: new Date().toISOString(),
    };
  }

  // 3. Honest World Circuit Trial when no other players are online or ranked yet
  const trialCandidates = WORLD_CIRCUIT_TRIALS.filter(
    (t) => !excludeSet.has(t.id),
  );
  const pool = trialCandidates.length > 0 ? trialCandidates : WORLD_CIRCUIT_TRIALS;
  const trial = pool[input.randomInt(pool.length)];
  const country = getCountryInfo(trial.countryCode);
  const baseTarget = Math.max(3, Math.min(24, Math.floor(input.playerBestScore * 0.7) + trial.targetOffset));
  const rewardCoins = Math.min(150, 40 + baseTarget * 3);

  return {
    challengeId: input.challengeId,
    opponentId: trial.id,
    opponentName: trial.title,
    opponentCountryCode: country.code,
    opponentCountryName: country.name,
    opponentFlag: country.flag,
    source: 'world_circuit',
    targetScore: baseTarget,
    levelNumber: pickLevel(),
    gameMode: trial.mode,
    rewardCoins,
    createdAt: new Date().toISOString(),
  };
}

export interface WorldChallengeOutcome {
  won: boolean;
  tied: boolean;
  playerScore: number;
  targetScore: number;
  rewardCoins: number;
  opponentName: string;
  opponentCountryCode: string;
  opponentFlag: string;
}

export function evaluateWorldChallengeOutcome(
  playerScore: number,
  challenge: Pick<
    WorldChallengeMatch,
    'targetScore' | 'rewardCoins' | 'opponentName' | 'opponentCountryCode' | 'opponentFlag'
  >,
): WorldChallengeOutcome {
  const safeScore = Math.max(0, Math.floor(playerScore));
  const won = safeScore >= challenge.targetScore;
  const tied = safeScore === challenge.targetScore;
  return {
    won,
    tied,
    playerScore: safeScore,
    targetScore: challenge.targetScore,
    rewardCoins: won ? challenge.rewardCoins : 0,
    opponentName: challenge.opponentName,
    opponentCountryCode: challenge.opponentCountryCode,
    opponentFlag: challenge.opponentFlag,
  };
}
