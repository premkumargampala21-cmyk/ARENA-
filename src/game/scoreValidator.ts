const VALID_DIFFICULTIES = new Set(['easy', 'medium', 'hard', 'extreme']);
const VALID_MODES = new Set(['classic', 'action', 'quiz']);

/**
 * Pure server-side plausibility guard for submitted arcade scores.
 * Blocks impossible scores relative to real server elapsed flight duration and mode scoring rates.
 */
export function validateRunPlausibility(params: {
  score: number;
  durationSeconds: number;
  serverElapsedSeconds: number;
  difficulty: string;
  gameMode: string;
  obstaclesCleared: number;
  enemiesDefeated: number;
  quizCorrect: number;
}): { valid: boolean; reason?: string } {
  const {
    score,
    durationSeconds,
    serverElapsedSeconds,
    difficulty,
    gameMode,
    obstaclesCleared,
    enemiesDefeated,
    quizCorrect,
  } = params;

  if (!Number.isInteger(score) || score < 0 || score > 9999) {
    return { valid: false, reason: 'Score out of valid bounds.' };
  }
  if (
    !Number.isFinite(durationSeconds) ||
    durationSeconds < 0 ||
    durationSeconds > 7200
  ) {
    return { valid: false, reason: 'Invalid flight duration.' };
  }
  if (!VALID_DIFFICULTIES.has(difficulty) || !VALID_MODES.has(gameMode)) {
    return { valid: false, reason: 'Invalid difficulty or game mode.' };
  }

  // Reconcile claimed breakdown against total score (generous margin for 2x boost in Action mode)
  const baseExpected =
    Math.max(0, Math.floor(obstaclesCleared)) +
    Math.max(0, Math.floor(enemiesDefeated)) * 2 +
    Math.max(0, Math.floor(quizCorrect)) * 3;
  const maxDoubleMultiplier = gameMode === 'action' ? 2 : 1;

  if (score > baseExpected * maxDoubleMultiplier + 4) {
    return { valid: false, reason: 'Score breakdown mismatch.' };
  }

  // Maximum points possible per second by mode (with generous grace buffer for combos/quiz gates)
  const effectiveElapsed = Math.max(durationSeconds, serverElapsedSeconds, 1);
  const maxPointsPerSecond =
    gameMode === 'action' ? 3.8 : gameMode === 'quiz' ? 3.2 : 1.9;
  const maxAllowedScore = Math.ceil(effectiveElapsed * maxPointsPerSecond) + 12;

  if (score > 0 && score > maxAllowedScore) {
    return {
      valid: false,
      reason: 'Submitted score exceeds maximum possible flight rate.',
    };
  }

  return { valid: true };
}
