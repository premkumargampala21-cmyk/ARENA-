export type ScreenId =
  | 'register'
  | 'welcome'
  | 'scanner'
  | 'profile'
  | 'menu'
  | 'levels'
  | 'shop'
  | 'tasks'
  | 'spin'
  | 'challenge'
  | 'playing'
  | 'paused'
  | 'gameover'
  | 'leaderboard'
  | 'achievements'
  | 'settings'
  | 'voiceStudio'
  | 'admin';

export type BoosterId = 'shield' | 'magnet' | 'doubleCoins';

export interface BoosterInventory {
  shield: number;
  magnet: number;
  doubleCoins: number;
}

export interface ArmedBoosters {
  shield: boolean;
  magnet: boolean;
  doubleCoins: boolean;
}

export type BirdSkinId =
  | 'classic'
  | 'fire_phoenix'
  | 'water_wave'
  | 'emerald_dragon'
  | 'royal_amethyst'
  | 'sakura_rose'
  | 'cyber_volt'
  | 'prism_legend'
  | 'solar_emperor'
  | 'celestial_god';

export type BirdTrailId =
  | 'classic'
  | 'fire'
  | 'water'
  | 'gold'
  | 'emerald'
  | 'violet'
  | 'crimson'
  | 'sakura'
  | 'rainbow'
  | 'celestial_nova';

export type DifficultyId = 'easy' | 'medium' | 'hard' | 'extreme';

export type GameModeId = 'classic' | 'action' | 'quiz';

export interface GameModeConfig {
  id: GameModeId;
  name: string;
  shortLabel: string;
  tagline: string;
  controlsHint: string;
  accentHex: string;
}

export interface DifficultyConfig {
  id: DifficultyId;
  name: string;
  tagline: string;
  order: number;
  targetScore: number;
  nextLevelId: DifficultyId | null;
  unlockRequirementText: string;
  pipeSpeed: number;
  pipeGap: number;
  pipeSpacing: number;
  pipeWidth: number;
  gravity: number;
  flapVelocity: number;
  maxFallSpeed: number;
  movingAmplitude: number;
  movingSpeed: number;
  accentHex: string;
}

export interface SagaLevelConfig {
  levelNumber: number;
  title: string;
  tagline: string;
  worldIndex: number;
  worldName: string;
  difficultyTier: DifficultyId;
  recommendedMode: GameModeId;
  star1Target: number;
  star2Target: number;
  star3Target: number;
  pipeSpeed: number;
  pipeGap: number;
  pipeSpacing: number;
  pipeWidth: number;
  gravity: number;
  flapVelocity: number;
  maxFallSpeed: number;
  movingAmplitude: number;
  movingSpeed: number;
  accentHex: string;
}

export interface SagaLevelProgress {
  bestScore: number;
  stars: 0 | 1 | 2 | 3;
  completed: boolean;
}

export interface QuizQuestion {
  id: string;
  prompt: string;
  optionA: string; // Top Gate
  optionB: string; // Bottom Gate
  correct: 'A' | 'B';
  category: string;
}

export interface AchievementDef {
  id: string;
  title: string;
  description: string;
  category: 'Flight' | 'Mastery' | 'Saga';
  targetValue: number;
  metric:
    | 'bestScore'
    | 'gamesPlayed'
    | 'levelsUnlockedCount'
    | 'hasCustomFace'
    | 'hasCustomBackground'
    | 'extremeScore'
    | 'dronesDefeatedTotal'
    | 'quizCorrectTotal'
    | 'totalSagaStars';
}

export interface UnlockedAchievement {
  id: string;
  unlockedAt: string;
}

export interface PlayerProfile {
  playerId: string;
  nickname: string;
  countryCode: string;
  photoURL: string; // Firebase Storage HTTPS URL when uploaded
  highestScore: number;
  bestByDifficulty: Record<DifficultyId, number>;
  gamesPlayed: number;
  totalObstaclesCleared: number;
  dronesDefeatedTotal: number;
  quizCorrectTotal: number;
  unlockedLevels: DifficultyId[];
  completedLevels: DifficultyId[];
  sagaProgress: Record<number, SagaLevelProgress>;
  highestUnlockedSagaLevel: number;
  coins: number;
  ownedSkins: BirdSkinId[];
  ownedTrails: BirdTrailId[];
  equippedSkin: BirdSkinId;
  equippedTrail: BirdTrailId;
  claimedTaskIds: string[];
  lastDailySpinAt: string | null;
  totalDailySpins: number;
  dailyStreak: number;
  lastDailyStreakDate: string | null;
  claimedChestIds: string[];
  boosters: BoosterInventory;
  achievements: UnlockedAchievement[];
  hasCompletedRegistration: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface LeaderboardEntry {
  id: string;
  playerId: string;
  nickname: string;
  score: number;
  difficulty: DifficultyId;
  achievedAt: string;
  hasCustomFace: boolean;
}

export interface GlobalLeaderboardEntry {
  uid: string;
  displayName: string;
  photoURL: string;
  bestScore: number;
  bestDifficulty: DifficultyId;
  bestMode: GameModeId;
  countryCode: string;
  updatedAt: string;
}

export interface SiteBrandingConfig {
  collegeName: string;
  officialLogoURL: string;
  campusBgURL: string;
  gameLogoURL: string;
}

export interface AppSettings {
  sfxEnabled: boolean;
  sfxVolume: number;
  musicEnabled: boolean;
  musicVolume: number;
  teluguRoastEnabled: boolean;
  reducedMotion: boolean;
}

export interface RunTelemetry {
  score: number;
  durationSeconds: number;
  obstaclesCleared: number;
  enemiesDefeated: number;
  quizCorrect: number;
  quizWrong: number;
  collectedRunCoins?: number;
  maxFeverStreak?: number;
  nearMissCount?: number;
}

export interface RunCoinReward {
  totalCoins: number;
  scoreCoins: number;
  starCoins: number;
  firstClearBonus: number;
  starUpgradeBonus: number;
  collectedRunCoins?: number;
  boosterMultiplier?: number;
}

export interface RunSummary {
  score: number;
  difficulty: DifficultyId;
  gameMode: GameModeId;
  sagaLevelNumber: number;
  starsEarned: 0 | 1 | 2 | 3;
  newlyUnlockedSagaLevel: number | null;
  coinReward: RunCoinReward;
  previousBestForDifficulty: number;
  isNewOverallBest: boolean;
  isNewDifficultyBest: boolean;
  newlyUnlockedLevel: DifficultyId | null;
  newlyUnlockedAchievements: string[];
  durationSeconds: number;
  obstaclesCleared: number;
  enemiesDefeated: number;
  quizCorrect: number;
  collectedRunCoins?: number;
  maxFeverStreak?: number;
  nearMissCount?: number;
  serverVerified: boolean;
  cloudSynced: boolean;
  syncNote?: string;
  globalRank: number | null;
  achievedAt: string;
  worldChallengeResult?: {
    won: boolean;
    opponentName: string;
    opponentCountryCode: string;
    opponentFlag: string;
    targetScore: number;
    rewardCoins: number;
  };
}

export interface WorldOnlinePlayer {
  publicId: string;
  nickname: string;
  countryCode: string;
  bestScore: number;
  screen: string;
}

export interface WorldCountryPresence {
  countryCode: string;
  countryName: string;
  flag: string;
  count: number;
}

export interface WorldPresenceSnapshot {
  totalOnline: number;
  countries: WorldCountryPresence[];
  players: WorldOnlinePlayer[];
  updatedAt: string;
}

export interface WorldChallengeMatch {
  challengeId: string;
  opponentId: string;
  opponentName: string;
  opponentCountryCode: string;
  opponentCountryName: string;
  opponentFlag: string;
  source: 'online_player' | 'global_leaderboard' | 'world_circuit';
  targetScore: number;
  levelNumber: number;
  gameMode: GameModeId;
  rewardCoins: number;
  createdAt: string;
}

export interface BirdState {
  x: number;
  y: number;
  vy: number;
  radius: number;
  rotation: number;
  scaleX: number;
  scaleY: number;
  wingPhase: number;
  shieldTimer: number;
  doubleScoreTimer: number;
}

export interface PipeObstacle {
  id: number;
  x: number;
  width: number;
  baseGapY: number;
  gapY: number;
  gapHeight: number;
  passed: boolean;
  moveAmplitude: number;
  moveSpeed: number;
  movePhase: number;
  // Optional Quiz Gate metadata in Campus Quiz mode
  quizQuestion?: QuizQuestion;
  quizResolved?: boolean;
}

export interface ActionDrone {
  id: number;
  x: number;
  y: number;
  baseY: number;
  radius: number;
  hp: number;
  maxHp: number;
  speed: number;
  phase: number;
  hitFlash: number;
  kind: 'scout' | 'armored';
}

export interface PlasmaBolt {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  radius: number;
}

export interface PowerUpItem {
  id: number;
  x: number;
  y: number;
  radius: number;
  kind: 'shield' | 'double';
  phase: number;
  collected: boolean;
}

export interface Particle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  color: string;
  gravity: number;
  shape: 'circle' | 'spark' | 'confetti';
  rotation: number;
  vr: number;
}

export interface ScorePopup {
  active: boolean;
  x: number;
  y: number;
  text: string;
  life: number;
  maxLife: number;
  color: string;
}

export interface TeluguRoastEvent {
  id: number;
  telugu: string;
  transliteration: string;
  tone: 'roast' | 'hype' | 'quiz';
}
