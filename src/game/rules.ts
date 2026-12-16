import {
  ACHIEVEMENT_DEFS,
  DIFFICULTY_CONFIGS,
  DIFFICULTY_ORDER,
  getSagaLevelConfig,
} from './config.ts';
import type {
  ActionDrone,
  BirdState,
  DifficultyConfig,
  DifficultyId,
  GameModeId,
  GlobalLeaderboardEntry,
  LeaderboardEntry,
  PipeObstacle,
  PlasmaBolt,
  PlayerProfile,
  SagaLevelConfig,
  SagaLevelProgress,
} from './types.ts';

export type FlightPhysicsConfig = Pick<
  DifficultyConfig,
  | 'pipeSpeed'
  | 'pipeGap'
  | 'pipeSpacing'
  | 'pipeWidth'
  | 'gravity'
  | 'flapVelocity'
  | 'maxFallSpeed'
  | 'movingAmplitude'
  | 'movingSpeed'
>;

export const WORLD_GROUND_HEIGHT = 56;
export const BIRD_HITBOX_INSET = 4;
export const MAX_DT = 0.05;

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function circleIntersectsRect(
  cx: number,
  cy: number,
  radius: number,
  rx: number,
  ry: number,
  rw: number,
  rh: number,
): boolean {
  const closestX = clamp(cx, rx, rx + rw);
  const closestY = clamp(cy, ry, ry + rh);
  const dx = cx - closestX;
  const dy = cy - closestY;
  return dx * dx + dy * dy < radius * radius;
}

export function circlesIntersect(
  ax: number,
  ay: number,
  ar: number,
  bx: number,
  by: number,
  br: number,
): boolean {
  const dx = ax - bx;
  const dy = ay - by;
  const sum = ar + br;
  return dx * dx + dy * dy < sum * sum;
}

export function checkWorldCollision(
  bird: BirdState,
  pipes: PipeObstacle[],
  worldHeight: number,
  groundHeight: number = WORLD_GROUND_HEIGHT,
): 'none' | 'ground' | 'pipe' {
  const effectiveRadius = Math.max(6, bird.radius - BIRD_HITBOX_INSET);
  const floorY = worldHeight - groundHeight;

  if (bird.y + effectiveRadius >= floorY) {
    return 'ground';
  }

  for (let i = 0; i < pipes.length; i += 1) {
    const p = pipes[i];

    // Quiz gates have two open answer lanes (Top A & Bottom B) separated by a thin divider bar
    if (p.quizQuestion) {
      const midY = (worldHeight - groundHeight) * 0.5;
      if (
        circleIntersectsRect(
          bird.x,
          bird.y,
          effectiveRadius,
          p.x,
          midY - 11,
          p.width,
          22,
        )
      ) {
        return 'pipe';
      }
      continue;
    }

    const halfGap = p.gapHeight / 2;
    const topPipeBottom = p.gapY - halfGap;
    const bottomPipeTop = p.gapY + halfGap;

    if (
      circleIntersectsRect(
        bird.x,
        bird.y,
        effectiveRadius,
        p.x,
        -400,
        p.width,
        topPipeBottom + 400,
      )
    ) {
      return 'pipe';
    }

    if (
      circleIntersectsRect(
        bird.x,
        bird.y,
        effectiveRadius,
        p.x,
        bottomPipeTop,
        p.width,
        Math.max(0, floorY - bottomPipeTop),
      )
    ) {
      return 'pipe';
    }
  }

  return 'none';
}

/**
 * Evaluates whether the player chose Gate A (top half) or Gate B (bottom half) when crossing a Quiz Gate.
 */
export function evaluateQuizGateChoice(
  birdY: number,
  worldHeight: number,
  correctOption: 'A' | 'B',
  groundHeight: number = WORLD_GROUND_HEIGHT,
): { chosen: 'A' | 'B'; isCorrect: boolean } {
  const midY = (worldHeight - groundHeight) * 0.5;
  const chosen: 'A' | 'B' = birdY < midY ? 'A' : 'B';
  return { chosen, isCorrect: chosen === correctOption };
}

/**
 * Checks Action Blaster bolt hits against active drones.
 */
export function resolveBoltHits(
  bolts: PlasmaBolt[],
  drones: ActionDrone[],
): { defeatedIds: number[]; hitIds: number[] } {
  const defeatedIds: number[] = [];
  const hitIds: number[] = [];

  for (let b = 0; b < bolts.length; b += 1) {
    const bolt = bolts[b];
    if (!bolt.active) continue;
    for (let d = 0; d < drones.length; d += 1) {
      const drone = drones[d];
      if (drone.hp <= 0) continue;
      if (
        circlesIntersect(
          bolt.x,
          bolt.y,
          bolt.radius,
          drone.x,
          drone.y,
          drone.radius,
        )
      ) {
        bolt.active = false;
        drone.hp -= 1;
        drone.hitFlash = 1;
        hitIds.push(drone.id);
        if (drone.hp <= 0) {
          defeatedIds.push(drone.id);
        }
        break;
      }
    }
  }

  return { defeatedIds, hitIds };
}

export function stepBirdPhysics(
  bird: BirdState,
  config: FlightPhysicsConfig,
  rawDt: number,
): BirdState {
  const dt = Math.min(Math.max(rawDt, 0), MAX_DT);
  const nextVy = Math.min(bird.vy + config.gravity * dt, config.maxFallSpeed);
  const nextY = Math.max(bird.radius + 4, bird.y + nextVy * dt);

  const targetRotation =
    nextVy < 0
      ? -0.38
      : clamp(((nextVy - 80) / (config.maxFallSpeed - 80)) * 1.15, -0.2, 1.15);

  const rotLerp = Math.min(1, dt * 11);
  const nextRotation = bird.rotation + (targetRotation - bird.rotation) * rotLerp;

  const scaleLerp = Math.min(1, dt * 12);
  const nextScaleX = bird.scaleX + (1 - bird.scaleX) * scaleLerp;
  const nextScaleY = bird.scaleY + (1 - bird.scaleY) * scaleLerp;

  return {
    ...bird,
    y: nextY,
    vy: nextVy,
    rotation: nextRotation,
    scaleX: nextScaleX,
    scaleY: nextScaleY,
    wingPhase: bird.wingPhase + dt * (nextVy < 0 ? 20 : 9),
    shieldTimer: Math.max(0, bird.shieldTimer - dt),
    doubleScoreTimer: Math.max(0, bird.doubleScoreTimer - dt),
  };
}

export function applyFlapImpulse(
  bird: BirdState,
  config: FlightPhysicsConfig,
): BirdState {
  return {
    ...bird,
    vy: config.flapVelocity,
    rotation: -0.42,
    scaleX: 0.86,
    scaleY: 1.16,
  };
}

export function computeSafeGapY(
  worldHeight: number,
  gapHeight: number,
  moveAmplitude: number,
  randomUnit: number,
  groundHeight: number = WORLD_GROUND_HEIGHT,
): number {
  const playableHeight = Math.max(260, worldHeight - groundHeight);
  const minMargin = 68 + gapHeight / 2 + moveAmplitude;
  const maxMargin = playableHeight - 68 - gapHeight / 2 - moveAmplitude;

  if (maxMargin <= minMargin) {
    return playableHeight / 2;
  }

  return minMargin + clamp(randomUnit, 0, 1) * (maxMargin - minMargin);
}

export function stepObstacles(
  pipes: PipeObstacle[],
  config: FlightPhysicsConfig,
  birdX: number,
  rawDt: number,
  worldHeight: number,
  groundHeight: number = WORLD_GROUND_HEIGHT,
  speedMultiplier = 1,
): { pipes: PipeObstacle[]; scoredCount: number; scoredPipes: PipeObstacle[] } {
  const dt = Math.min(Math.max(rawDt, 0), MAX_DT);
  let scoredCount = 0;
  const scoredPipes: PipeObstacle[] = [];
  const playableHeight = worldHeight - groundHeight;

  const updated: PipeObstacle[] = [];

  for (let i = 0; i < pipes.length; i += 1) {
    const p = pipes[i];
    const nextX = p.x - config.pipeSpeed * speedMultiplier * dt;

    if (nextX + p.width < -90) {
      continue;
    }

    const nextPhase = p.movePhase + p.moveSpeed * dt;
    let nextGapY = p.baseGapY;

    if (p.moveAmplitude > 0 && !p.quizQuestion) {
      const minCenter = 56 + p.gapHeight / 2;
      const maxCenter = playableHeight - 56 - p.gapHeight / 2;
      nextGapY = clamp(
        p.baseGapY + Math.sin(nextPhase) * p.moveAmplitude,
        minCenter,
        Math.max(minCenter, maxCenter),
      );
    }

    let passed = p.passed;
    const pipeCenter = nextX + p.width / 2;
    if (!passed && pipeCenter < birdX) {
      passed = true;
      scoredCount += 1;
    }

    const nextPipe: PipeObstacle = {
      ...p,
      x: nextX,
      gapY: nextGapY,
      movePhase: nextPhase,
      passed,
    };

    if (!p.passed && passed) {
      scoredPipes.push(nextPipe);
    }

    updated.push(nextPipe);
  }

  return { pipes: updated, scoredCount, scoredPipes };
}

export type QuizSlowMoStage = 'normal' | 'reading' | 'approaching';

/**
 * Computes tactical slow-motion target scale in Quiz mode:
 * - Engages gentle slow-mo (~0.48x) as soon as a question gate pops on screen
 * - Deepens slow-mo (~0.36x) as answers A/B draw near the player so they can think and steer safely
 * - Returns 1.0x immediately once passed/resolved or outside Quiz mode
 */
export function computeQuizSlowMoTarget(
  gameMode: GameModeId,
  birdX: number,
  birdRadius: number,
  pipes: PipeObstacle[],
  screenWidth: number,
): { targetScale: number; active: boolean; stage: QuizSlowMoStage } {
  if (gameMode !== 'quiz') {
    return { targetScale: 1, active: false, stage: 'normal' };
  }

  const nextQuizGate = pipes.find(
    (p) =>
      Boolean(p.quizQuestion) &&
      !p.passed &&
      !p.quizResolved &&
      p.x + p.width / 2 >= birdX - 8,
  );

  if (!nextQuizGate) {
    return { targetScale: 1, active: false, stage: 'normal' };
  }

  // Question hasn't popped into view yet
  if (nextQuizGate.x > screenWidth + 90) {
    return { targetScale: 1, active: false, stage: 'normal' };
  }

  const distToGate = nextQuizGate.x - (birdX + birdRadius);
  if (distToGate <= 275) {
    return { targetScale: 0.36, active: true, stage: 'approaching' };
  }

  return { targetScale: 0.48, active: true, stage: 'reading' };
}

/**
 * Smoothly ramps simulation timeScale toward targetScale without overshooting.
 */
export function stepTimeScale(
  currentScale: number,
  targetScale: number,
  rawDt: number,
): number {
  const dt = Math.min(Math.max(rawDt, 0), MAX_DT);
  const safeCurrent = clamp(currentScale, 0.25, 1.5);
  const safeTarget = clamp(targetScale, 0.25, 1.5);
  const rate = safeTarget < safeCurrent ? 7.5 : 5.5;
  const maxStep = rate * dt;
  const diff = safeTarget - safeCurrent;
  if (Math.abs(diff) <= maxStep) {
    return safeTarget;
  }
  return safeCurrent + Math.sign(diff) * maxStep;
}

export function evaluateLevelProgression(
  unlockedLevels: DifficultyId[],
  completedLevels: DifficultyId[],
  difficulty: DifficultyId,
  score: number,
): {
  nextUnlockedLevels: DifficultyId[];
  nextCompletedLevels: DifficultyId[];
  newlyUnlockedLevel: DifficultyId | null;
  levelCompletedNow: boolean;
} {
  const cfg = DIFFICULTY_CONFIGS[difficulty];
  const unlockedSet = new Set<DifficultyId>(['easy', ...unlockedLevels]);
  const completedSet = new Set<DifficultyId>(completedLevels);

  let newlyUnlockedLevel: DifficultyId | null = null;
  let levelCompletedNow = false;

  if (score >= cfg.targetScore) {
    if (!completedSet.has(difficulty)) {
      completedSet.add(difficulty);
      levelCompletedNow = true;
    }

    if (cfg.nextLevelId && !unlockedSet.has(cfg.nextLevelId)) {
      unlockedSet.add(cfg.nextLevelId);
      newlyUnlockedLevel = cfg.nextLevelId;
    }
  }

  const nextUnlockedLevels = DIFFICULTY_ORDER.filter((id) =>
    unlockedSet.has(id),
  );
  const nextCompletedLevels = DIFFICULTY_ORDER.filter((id) =>
    completedSet.has(id),
  );

  return {
    nextUnlockedLevels,
    nextCompletedLevels,
    newlyUnlockedLevel,
    levelCompletedNow,
  };
}

export function computeStarsForScore(
  score: number,
  levelCfg: SagaLevelConfig,
): 0 | 1 | 2 | 3 {
  if (score >= levelCfg.star3Target) return 3;
  if (score >= levelCfg.star2Target) return 2;
  if (score >= levelCfg.star1Target) return 1;
  return 0;
}

export function getTotalSagaStars(
  sagaProgress: Record<number, SagaLevelProgress> | undefined,
): number {
  if (!sagaProgress) return 0;
  let total = 0;
  for (const key of Object.keys(sagaProgress)) {
    const entry = sagaProgress[Number(key)];
    if (entry && typeof entry.stars === 'number') {
      total += clamp(entry.stars, 0, 3);
    }
  }
  return total;
}

export function evaluateSagaLevelCompletion(
  currentProgress: Record<number, SagaLevelProgress> | undefined,
  currentHighestUnlocked: number,
  levelNumber: number,
  score: number,
): {
  nextSagaProgress: Record<number, SagaLevelProgress>;
  nextHighestUnlockedSagaLevel: number;
  starsEarned: 0 | 1 | 2 | 3;
  clearedNow: boolean;
  newlyUnlockedSagaLevel: number | null;
} {
  const levelCfg = getSagaLevelConfig(levelNumber);
  const starsEarned = computeStarsForScore(score, levelCfg);
  const safeCurrent = currentProgress ? { ...currentProgress } : {};
  const existing = safeCurrent[levelCfg.levelNumber];

  const wasCompleted = Boolean(existing?.completed);
  const completed = wasCompleted || starsEarned >= 1;
  const clearedNow = !wasCompleted && starsEarned >= 1;

  safeCurrent[levelCfg.levelNumber] = {
    bestScore: Math.max(existing?.bestScore ?? 0, score),
    stars: Math.max(existing?.stars ?? 0, starsEarned) as 0 | 1 | 2 | 3,
    completed,
  };

  let nextHighest = Math.max(1, Math.floor(currentHighestUnlocked || 1));
  let newlyUnlockedSagaLevel: number | null = null;

  if (starsEarned >= 1) {
    const candidateNext = levelCfg.levelNumber + 1;
    if (candidateNext > nextHighest) {
      nextHighest = candidateNext;
      newlyUnlockedSagaLevel = candidateNext;
    }
  }

  return {
    nextSagaProgress: safeCurrent,
    nextHighestUnlockedSagaLevel: nextHighest,
    starsEarned,
    clearedNow,
    newlyUnlockedSagaLevel,
  };
}

export function getAchievementProgress(
  metric: (typeof ACHIEVEMENT_DEFS)[number]['metric'],
  profile: PlayerProfile,
  context: { hasCustomFace: boolean; hasCustomBackground: boolean },
): number {
  switch (metric) {
    case 'bestScore':
      return profile.highestScore;
    case 'gamesPlayed':
      return profile.gamesPlayed;
    case 'levelsUnlockedCount':
      return profile.unlockedLevels.length;
    case 'hasCustomFace':
      return context.hasCustomFace ? 1 : 0;
    case 'hasCustomBackground':
      return context.hasCustomBackground ? 1 : 0;
    case 'extremeScore':
      return profile.bestByDifficulty.extreme ?? 0;
    case 'dronesDefeatedTotal':
      return profile.dronesDefeatedTotal ?? 0;
    case 'quizCorrectTotal':
      return profile.quizCorrectTotal ?? 0;
    case 'totalSagaStars':
      return getTotalSagaStars(profile.sagaProgress);
    default:
      return 0;
  }
}

export function evaluateNewAchievements(
  profile: PlayerProfile,
  context: { hasCustomFace: boolean; hasCustomBackground: boolean },
): string[] {
  const existingIds = new Set(profile.achievements.map((a) => a.id));
  const newlyUnlocked: string[] = [];

  for (const def of ACHIEVEMENT_DEFS) {
    if (existingIds.has(def.id)) continue;
    const progress = getAchievementProgress(def.metric, profile, context);
    if (progress >= def.targetValue) {
      newlyUnlocked.push(def.id);
    }
  }

  return newlyUnlocked;
}

export function computeLeaderboardView(
  entries: LeaderboardEntry[],
  filter: 'all' | DifficultyId,
  currentPlayerId: string,
): {
  topEntries: LeaderboardEntry[];
  personalRank: number | null;
  personalBestEntry: LeaderboardEntry | null;
  totalRankedEntries: number;
} {
  const filtered =
    filter === 'all'
      ? [...entries]
      : entries.filter((entry) => entry.difficulty === filter);

  const bestMap = new Map<string, LeaderboardEntry>();
  for (const entry of filtered) {
    const key =
      filter === 'all' ? entry.playerId : `${entry.playerId}:${entry.difficulty}`;
    const existing = bestMap.get(key);
    if (
      !existing ||
      entry.score > existing.score ||
      (entry.score === existing.score &&
        entry.achievedAt < existing.achievedAt)
    ) {
      bestMap.set(key, entry);
    }
  }

  const sorted = Array.from(bestMap.values()).sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.achievedAt.localeCompare(b.achievedAt);
  });

  const personalIdx = sorted.findIndex((e) => e.playerId === currentPlayerId);
  const personalRank = personalIdx >= 0 ? personalIdx + 1 : null;
  const personalBestEntry = personalIdx >= 0 ? sorted[personalIdx] : null;

  return {
    topEntries: sorted.slice(0, 10),
    personalRank,
    personalBestEntry,
    totalRankedEntries: sorted.length,
  };
}

/**
 * Filters, sorts, and paginates global Firestore leaderboard records with personal rank lookup.
 */
export function computeGlobalLeaderboardPage(
  entries: GlobalLeaderboardEntry[],
  filter: 'all' | DifficultyId,
  currentUid: string | null,
  page = 1,
  pageSize = 10,
): {
  pageEntries: GlobalLeaderboardEntry[];
  topTen: GlobalLeaderboardEntry[];
  totalEntries: number;
  totalPages: number;
  currentPage: number;
  personalRank: number | null;
  personalEntry: GlobalLeaderboardEntry | null;
} {
  const filtered =
    filter === 'all'
      ? [...entries]
      : entries.filter((e) => e.bestDifficulty === filter);

  filtered.sort((a, b) => {
    if (b.bestScore !== a.bestScore) return b.bestScore - a.bestScore;
    return a.updatedAt.localeCompare(b.updatedAt);
  });

  const totalEntries = filtered.length;
  const totalPages = Math.max(1, Math.ceil(totalEntries / pageSize));
  const currentPage = clamp(page, 1, totalPages);
  const start = (currentPage - 1) * pageSize;

  const personalIdx = currentUid
    ? filtered.findIndex((e) => e.uid === currentUid)
    : -1;

  return {
    pageEntries: filtered.slice(start, start + pageSize),
    topTen: filtered.slice(0, 10),
    totalEntries,
    totalPages,
    currentPage,
    personalRank: personalIdx >= 0 ? personalIdx + 1 : null,
    personalEntry: personalIdx >= 0 ? filtered[personalIdx] : null,
  };
}

export function validateNickname(raw: string): {
  valid: boolean;
  sanitized: string;
  error: string | null;
} {
  const trimmed = raw.trim().replace(/\s+/g, ' ');
  if (trimmed.length < 2) {
    return {
      valid: false,
      sanitized: trimmed,
      error: 'Display name must be at least 2 characters.',
    };
  }
  if (trimmed.length > 24) {
    return {
      valid: false,
      sanitized: trimmed.slice(0, 24),
      error: 'Display name must be 24 characters or fewer.',
    };
  }
  if (!/^[a-zA-Z0-9 _.-]+$/.test(trimmed)) {
    return {
      valid: false,
      sanitized: trimmed,
      error: 'Use only letters, numbers, spaces, dots, hyphens, or underscores.',
    };
  }
  return { valid: true, sanitized: trimmed, error: null };
}
