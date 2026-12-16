import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DIFFICULTY_CONFIGS,
  SAGA_LEVELS,
  getSagaLevelConfig,
  getSagaWorldMeta,
} from './config.ts';
import {
  applyFlapImpulse,
  checkWorldCollision,
  computeGlobalLeaderboardPage,
  computeQuizSlowMoTarget,
  computeSafeGapY,
  computeStarsForScore,
  evaluateLevelProgression,
  evaluateNewAchievements,
  evaluateQuizGateChoice,
  evaluateSagaLevelCompletion,
  getTotalSagaStars,
  resolveBoltHits,
  stepBirdPhysics,
  stepObstacles,
  stepTimeScale,
  validateNickname,
} from './rules.ts';
import {
  sanitizeHttpsUrl,
  sanitizeSafeImageSrc,
  sanitizeTextInput,
} from './sanitize.ts';
import { validateRunPlausibility } from './scoreValidator.ts';
import {
  BIRD_SKINS,
  BIRD_TRAILS,
  COIN_TASKS,
  claimTaskReward,
  computeRunCoinReward,
  getClaimableTaskCount,
  purchaseOrEquipSkin,
  purchaseOrEquipTrail,
} from './shop.ts';
import {
  aggregateWorldPresence,
  buildRandomWorldChallenge,
  evaluateWorldChallengeOutcome,
} from './worldChallenge.ts';
import {
  DAILY_STREAK_REWARDS,
  MILESTONE_CHESTS,
  SPIN_COOLDOWN_MS,
  SPIN_WHEEL_SLICES,
  applyDailySpinReward,
  claimDailyStreakReward,
  claimMilestoneChest,
  formatCountdownMs,
  getDailyStreakState,
  getPilotRankInfo,
  getSpinAvailability,
  pickSpinSlice,
} from './rewards.ts';
import type {
  ActionDrone,
  BirdState,
  GlobalLeaderboardEntry,
  PipeObstacle,
  PlasmaBolt,
  PlayerProfile,
} from './types.ts';

function makeBird(overrides: Partial<BirdState> = {}): BirdState {
  return {
    x: 200,
    y: 260,
    vy: 0,
    radius: 24,
    rotation: 0,
    scaleX: 1,
    scaleY: 1,
    wingPhase: 0,
    shieldTimer: 0,
    doubleScoreTimer: 0,
    ...overrides,
  };
}

function makeProfile(overrides: Partial<PlayerProfile> = {}): PlayerProfile {
  return {
    playerId: 'FL-TEST01',
    nickname: 'Aviator',
    countryCode: 'IN',
    photoURL: '',
    highestScore: 0,
    bestByDifficulty: { easy: 0, medium: 0, hard: 0, extreme: 0 },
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
    boosters: { shield: 0, magnet: 0, doubleCoins: 0 },
    achievements: [],
    hasCompletedRegistration: true,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

test('flap impulse applies negative velocity and squash/stretch', () => {
  const cfg = DIFFICULTY_CONFIGS.easy;
  const flapped = applyFlapImpulse(makeBird({ vy: 220 }), cfg);
  assert.equal(flapped.vy, cfg.flapVelocity);
  assert.ok(flapped.vy < 0);
  assert.ok(flapped.scaleY > 1);
  assert.ok(flapped.scaleX < 1);
});

test('stepBirdPhysics applies gravity and decays active power-up timers', () => {
  const cfg = DIFFICULTY_CONFIGS.medium;
  const bird = makeBird({ y: 200, vy: 0, shieldTimer: 2, doubleScoreTimer: 1 });
  const next = stepBirdPhysics(bird, cfg, 0.04);
  assert.ok(next.vy > 0);
  assert.ok(next.y > 200);
  assert.ok(next.shieldTimer < 2);
  assert.ok(next.doubleScoreTimer < 1);
});

test('collision detects ground, solid pipes, and quiz divider bar accurately', () => {
  const worldHeight = 600;
  const pipe: PipeObstacle = {
    id: 1,
    x: 180,
    width: 74,
    baseGapY: 300,
    gapY: 300,
    gapHeight: 160,
    passed: false,
    moveAmplitude: 0,
    moveSpeed: 0,
    movePhase: 0,
  };

  assert.equal(checkWorldCollision(makeBird({ x: 210, y: 300 }), [pipe], worldHeight), 'none');
  assert.equal(checkWorldCollision(makeBird({ x: 210, y: 180 }), [pipe], worldHeight), 'pipe');
  assert.equal(checkWorldCollision(makeBird({ x: 210, y: 540 }), [], worldHeight), 'ground');

  // Quiz gate lets player fly cleanly through upper/lower lanes while blocking center divider
  const quizPipe: PipeObstacle = {
    ...pipe,
    quizQuestion: {
      id: 'q1',
      prompt: 'Test?',
      optionA: 'Top',
      optionB: 'Bottom',
      correct: 'A',
      category: 'CS',
    },
  };
  const midY = (worldHeight - 56) * 0.5;
  assert.equal(checkWorldCollision(makeBird({ x: 210, y: midY - 120 }), [quizPipe], worldHeight), 'none');
  assert.equal(checkWorldCollision(makeBird({ x: 210, y: midY }), [quizPipe], worldHeight), 'pipe');
});

test('evaluateQuizGateChoice accurately maps top half to A and bottom half to B', () => {
  const topRes = evaluateQuizGateChoice(140, 600, 'A');
  assert.equal(topRes.chosen, 'A');
  assert.equal(topRes.isCorrect, true);

  const botRes = evaluateQuizGateChoice(430, 600, 'A');
  assert.equal(botRes.chosen, 'B');
  assert.equal(botRes.isCorrect, false);
});

test('Action Blaster resolveBoltHits damages and defeats drones and consumes bolts', () => {
  const bolts: PlasmaBolt[] = [
    { active: true, x: 300, y: 220, vx: 620, radius: 9 },
    { active: true, x: 100, y: 400, vx: 620, radius: 9 },
  ];
  const drones: ActionDrone[] = [
    {
      id: 7,
      x: 305,
      y: 222,
      baseY: 222,
      radius: 22,
      hp: 1,
      maxHp: 1,
      speed: 140,
      phase: 0,
      hitFlash: 0,
      kind: 'scout',
    },
  ];

  const { defeatedIds, hitIds } = resolveBoltHits(bolts, drones);
  assert.deepEqual(hitIds, [7]);
  assert.deepEqual(defeatedIds, [7]);
  assert.equal(bolts[0].active, false);
  assert.equal(bolts[1].active, true);
});

test('stepObstacles increments score once per cleared pipe and oscillates moving pipes', () => {
  const cfg = DIFFICULTY_CONFIGS.medium;
  const pipes: PipeObstacle[] = [
    {
      id: 1,
      x: 165,
      width: 74,
      baseGapY: 260,
      gapY: 260,
      gapHeight: cfg.pipeGap,
      passed: false,
      moveAmplitude: cfg.movingAmplitude,
      moveSpeed: cfg.movingSpeed,
      movePhase: 0,
    },
  ];

  const r1 = stepObstacles(pipes, cfg, 200, 0.04, 640);
  assert.equal(r1.scoredCount, 1);
  assert.equal(r1.pipes[0].passed, true);
  assert.notEqual(r1.pipes[0].gapY, 260);

  const r2 = stepObstacles(r1.pipes, cfg, 200, 0.04, 640);
  assert.equal(r2.scoredCount, 0);
});

test('level progression unlocks next tier upon meeting target score', () => {
  const res = evaluateLevelProgression(['easy'], [], 'easy', 5);
  assert.deepEqual(res.nextUnlockedLevels, ['easy', 'medium']);
  assert.deepEqual(res.nextCompletedLevels, ['easy']);
  assert.equal(res.newlyUnlockedLevel, 'medium');
});

test('achievements evaluate flight, drone hunter, and quiz topper milestones', () => {
  const profile = makeProfile({
    highestScore: 16,
    gamesPlayed: 1,
    dronesDefeatedTotal: 6,
    quizCorrectTotal: 5,
    unlockedLevels: ['easy', 'medium'],
  });
  const unlocked = evaluateNewAchievements(profile, {
    hasCustomFace: true,
    hasCustomBackground: false,
  });
  assert.ok(unlocked.includes('first_flight'));
  assert.ok(unlocked.includes('honors_flyer'));
  assert.ok(unlocked.includes('custom_pilot'));
  assert.ok(unlocked.includes('drone_hunter'));
  assert.ok(unlocked.includes('quiz_topper'));
});

test('computeGlobalLeaderboardPage sorts, paginates, filters, and finds personal rank', () => {
  const entries: GlobalLeaderboardEntry[] = Array.from({ length: 14 }, (_, idx) => ({
    uid: `u${idx + 1}`,
    displayName: `Player ${idx + 1}`,
    photoURL: '',
    bestScore: (idx + 1) * 5,
    bestDifficulty: idx % 2 === 0 ? 'easy' : 'hard',
    bestMode: 'classic',
    countryCode: 'IN',
    updatedAt: `2026-01-${String(idx + 1).padStart(2, '0')}T10:00:00.000Z`,
  }));

  const page1 = computeGlobalLeaderboardPage(entries, 'all', 'u12', 1, 10);
  assert.equal(page1.topTen.length, 10);
  assert.equal(page1.pageEntries.length, 10);
  assert.equal(page1.totalPages, 2);
  assert.equal(page1.pageEntries[0].uid, 'u14'); // 70 pts
  assert.equal(page1.personalRank, 3); // u12 = 60 pts -> rank 3

  const page2 = computeGlobalLeaderboardPage(entries, 'all', 'u12', 2, 10);
  assert.equal(page2.pageEntries.length, 4);

  const hardOnly = computeGlobalLeaderboardPage(entries, 'hard', 'u12', 1, 10);
  assert.equal(hardOnly.totalEntries, 7);
});

test('validateNickname rejects empty or invalid display names', () => {
  assert.equal(validateNickname('   ').valid, false);
  assert.equal(validateNickname('A').valid, false);
  assert.equal(validateNickname('Bad<Script>').valid, false);
  const ok = validateNickname('  Ravi Teja  ');
  assert.equal(ok.valid, true);
  assert.equal(ok.sanitized, 'Ravi Teja');
});

test('validateRunPlausibility accepts real flights and blocks tampered scores', () => {
  const validClassic = validateRunPlausibility({
    score: 18,
    durationSeconds: 22,
    serverElapsedSeconds: 23,
    difficulty: 'medium',
    gameMode: 'classic',
    obstaclesCleared: 18,
    enemiesDefeated: 0,
    quizCorrect: 0,
  });
  assert.equal(validClassic.valid, true);

  // Impossible 500 points in 3 seconds
  const impossibleRate = validateRunPlausibility({
    score: 500,
    durationSeconds: 3,
    serverElapsedSeconds: 3,
    difficulty: 'easy',
    gameMode: 'classic',
    obstaclesCleared: 500,
    enemiesDefeated: 0,
    quizCorrect: 0,
  });
  assert.equal(impossibleRate.valid, false);

  // Claimed score does not match obstacles/enemies/quiz breakdown
  const tamperedBreakdown = validateRunPlausibility({
    score: 40,
    durationSeconds: 60,
    serverElapsedSeconds: 60,
    difficulty: 'easy',
    gameMode: 'classic',
    obstaclesCleared: 2,
    enemiesDefeated: 0,
    quizCorrect: 0,
  });
  assert.equal(tamperedBreakdown.valid, false);
});

test('computeSafeGapY stays safely within playable bounds', () => {
  const y = computeSafeGapY(700, 160, 40, 0.5);
  assert.ok(y > 160);
  assert.ok(y < 540);
});

test('SAGA_LEVELS defines 20 progressively tuned levels with monotonic star targets', () => {
  assert.equal(SAGA_LEVELS.length, 20);
  for (let i = 0; i < SAGA_LEVELS.length; i += 1) {
    const lvl = SAGA_LEVELS[i];
    assert.equal(lvl.levelNumber, i + 1);
    assert.ok(lvl.star1Target < lvl.star2Target);
    assert.ok(lvl.star2Target < lvl.star3Target);
    if (i > 0) {
      assert.ok(lvl.pipeSpeed > SAGA_LEVELS[i - 1].pipeSpeed);
    }
  }
});

test('Saga level star calculation and unlocking works progressively like Candy Crush', () => {
  const lvl1 = getSagaLevelConfig(1);
  assert.equal(computeStarsForScore(0, lvl1), 0);
  assert.equal(computeStarsForScore(lvl1.star1Target, lvl1), 1);
  assert.equal(computeStarsForScore(lvl1.star2Target, lvl1), 2);
  assert.equal(computeStarsForScore(lvl1.star3Target, lvl1), 3);

  // Failing Level 1 keeps Level 2 locked
  const failRun = evaluateSagaLevelCompletion({}, 1, 1, 1);
  assert.equal(failRun.starsEarned, 0);
  assert.equal(failRun.nextHighestUnlockedSagaLevel, 1);
  assert.equal(failRun.newlyUnlockedSagaLevel, null);

  // Earning 2 stars on Level 1 clears it and unlocks Level 2
  const clearRun = evaluateSagaLevelCompletion(
    failRun.nextSagaProgress,
    1,
    1,
    lvl1.star2Target,
  );
  assert.equal(clearRun.starsEarned, 2);
  assert.equal(clearRun.clearedNow, true);
  assert.equal(clearRun.nextHighestUnlockedSagaLevel, 2);
  assert.equal(clearRun.newlyUnlockedSagaLevel, 2);
  assert.equal(getTotalSagaStars(clearRun.nextSagaProgress), 2);

  // Replaying Level 1 with lower score preserves higher earned stars
  const replayLower = evaluateSagaLevelCompletion(
    clearRun.nextSagaProgress,
    2,
    1,
    lvl1.star1Target,
  );
  assert.equal(replayLower.nextSagaProgress[1].stars, 2);
  assert.equal(getTotalSagaStars(replayLower.nextSagaProgress), 2);
});

test('computeRunCoinReward awards flight coins, star coins, first-clear bonus, and star upgrade bonus', () => {
  const firstClear = computeRunCoinReward({
    score: 10,
    durationSeconds: 18,
    levelNumber: 1,
    starsEarned: 2,
    previousStarsOnLevel: 0,
    clearedLevelForFirstTime: true,
  });
  assert.equal(firstClear.scoreCoins, 30);
  assert.equal(firstClear.starCoins, 30);
  assert.equal(firstClear.firstClearBonus, 45);
  assert.equal(firstClear.starUpgradeBonus, 0);
  assert.equal(firstClear.totalCoins, 105);

  const upgradeReplay = computeRunCoinReward({
    score: 14,
    durationSeconds: 22,
    levelNumber: 1,
    starsEarned: 3,
    previousStarsOnLevel: 2,
    clearedLevelForFirstTime: false,
  });
  assert.equal(upgradeReplay.firstClearBonus, 0);
  assert.equal(upgradeReplay.starUpgradeBonus, 20);
  assert.equal(upgradeReplay.totalCoins, 42 + 45 + 20);
});

test('Unlimited Saga levels generate smoothly beyond Level 20 and unlock infinitely', () => {
  const lvl20 = getSagaLevelConfig(20);
  const clear20 = evaluateSagaLevelCompletion({}, 20, 20, lvl20.star1Target);
  assert.equal(clear20.clearedNow, true);
  assert.equal(clear20.nextHighestUnlockedSagaLevel, 21);
  assert.equal(clear20.newlyUnlockedSagaLevel, 21);

  const lvl21 = getSagaLevelConfig(21);
  const lvl25 = getSagaLevelConfig(25);
  const lvl100 = getSagaLevelConfig(100);

  assert.equal(lvl21.levelNumber, 21);
  assert.equal(lvl21.worldIndex, 5);
  assert.equal(getSagaWorldMeta(5).name, 'Starlight Horizon');
  assert.ok(lvl21.star1Target < lvl21.star2Target);
  assert.ok(lvl21.star2Target < lvl21.star3Target);

  assert.equal(lvl25.worldIndex, 5);
  assert.ok(lvl25.title.includes('Boss'));

  assert.equal(lvl100.levelNumber, 100);
  assert.equal(lvl100.worldIndex, 20);
  assert.ok(lvl100.pipeGap >= 118); // Fair playable cap even at level 100
  assert.ok(lvl100.star1Target < lvl100.star2Target);

  // Clearing Level 99 unlocks Level 100
  const lvl99 = getSagaLevelConfig(99);
  const clear99 = evaluateSagaLevelCompletion({}, 99, 99, lvl99.star1Target);
  assert.equal(clear99.nextHighestUnlockedSagaLevel, 100);
  assert.equal(clear99.newlyUnlockedSagaLevel, 100);

  // Coin reward scales smoothly beyond level 20
  const reward35 = computeRunCoinReward({
    score: 40,
    durationSeconds: 50,
    levelNumber: 35,
    starsEarned: 2,
    previousStarsOnLevel: 0,
    clearedLevelForFirstTime: true,
  });
  assert.ok(reward35.firstClearBonus > 140);
});

test('Sky Shop supports low starter prices up to high Legendary skins and tails', () => {
  assert.ok(BIRD_SKINS.length >= 10);
  assert.ok(BIRD_TRAILS.length >= 10);
  assert.ok(BIRD_TRAILS.some((t) => t.id === 'fire'));
  assert.ok(BIRD_TRAILS.some((t) => t.id === 'water'));
  assert.ok(BIRD_TRAILS.some((t) => t.id === 'rainbow'));
  assert.ok(BIRD_TRAILS.some((t) => t.id === 'celestial_nova'));

  // Low-to-high pricing curve: starter Common (25-45) -> Legendary (1600-3500)
  const fireTrail = BIRD_TRAILS.find((t) => t.id === 'fire')!;
  const celestialTrail = BIRD_TRAILS.find((t) => t.id === 'celestial_nova')!;
  const phoenixSkin = BIRD_SKINS.find((s) => s.id === 'fire_phoenix')!;
  const celestialSkin = BIRD_SKINS.find((s) => s.id === 'celestial_god')!;
  assert.equal(fireTrail.price, 25);
  assert.equal(phoenixSkin.price, 30);
  assert.ok(celestialTrail.price >= 2000);
  assert.ok(celestialSkin.price >= 3000);
  assert.equal(celestialSkin.rarity, 'Legendary');

  const broke = makeProfile({ coins: 20 });
  const denied = purchaseOrEquipTrail(broke, 'fire');
  assert.equal(denied.success, false);
  assert.equal(denied.action, 'insufficient');
  assert.equal(denied.nextProfile.coins, 20);

  const funded = makeProfile({ coins: 100 });
  const boughtFire = purchaseOrEquipTrail(funded, 'fire');
  assert.equal(boughtFire.success, true);
  assert.equal(boughtFire.action, 'purchased');
  assert.equal(boughtFire.nextProfile.equippedTrail, 'fire');
  assert.equal(boughtFire.nextProfile.coins, 75);

  const boughtSkin = purchaseOrEquipSkin(boughtFire.nextProfile, 'water_wave');
  assert.equal(boughtSkin.success, true);
  assert.equal(boughtSkin.action, 'purchased');
  assert.equal(boughtSkin.nextProfile.equippedSkin, 'water_wave');
  assert.equal(boughtSkin.nextProfile.coins, 30);

  // Legendary skin requires high coin savings
  const denyLegend = purchaseOrEquipSkin(boughtSkin.nextProfile, 'celestial_god');
  assert.equal(denyLegend.success, false);
  assert.equal(denyLegend.action, 'insufficient');

  // Re-equipping owned skin costs 0 coins
  const reEquip = purchaseOrEquipSkin(boughtSkin.nextProfile, 'classic');
  assert.equal(reEquip.success, true);
  assert.equal(reEquip.action, 'equipped');
  assert.equal(reEquip.nextProfile.coins, 30);
});

test('Coin Tasks track progress, grant coins on claim, and prevent duplicate claims', () => {
  assert.ok(COIN_TASKS.length >= 8);
  const profile = makeProfile({
    hasCompletedRegistration: true,
    gamesPlayed: 1,
    coins: 0,
  });

  const claimable = getClaimableTaskCount(profile, { hasCustomFace: false });
  assert.ok(claimable >= 2); // Welcome Pilot Bonus + First Sky Takeoff

  const claim1 = claimTaskReward(profile, 'task_register_pilot', {
    hasCustomFace: false,
  });
  assert.equal(claim1.success, true);
  assert.equal(claim1.rewardCoins, 60);
  assert.equal(claim1.nextProfile.coins, 60);

  // Duplicate claim is blocked
  const duplicate = claimTaskReward(claim1.nextProfile, 'task_register_pilot', {
    hasCustomFace: false,
  });
  assert.equal(duplicate.success, false);
  assert.equal(duplicate.nextProfile.coins, 60);

  // Unfinished task cannot be claimed
  const tooEarly = claimTaskReward(claim1.nextProfile, 'task_score_25', {
    hasCustomFace: false,
  });
  assert.equal(tooEarly.success, false);
});

test('World Presence aggregates live online players accurately by country worldwide', () => {
  const snapshot = aggregateWorldPresence([
    { publicId: 'wp_1', nickname: 'Anand', countryCode: 'IN', bestScore: 22, screen: 'menu' },
    { publicId: 'wp_2', nickname: 'Riya', countryCode: 'IN', bestScore: 15, screen: 'playing' },
    { publicId: 'wp_3', nickname: 'Kenji', countryCode: 'JP', bestScore: 30, screen: 'levels' },
  ]);

  assert.equal(snapshot.totalOnline, 3);
  assert.equal(snapshot.countries.length, 2);
  assert.equal(snapshot.countries[0].countryCode, 'IN');
  assert.equal(snapshot.countries[0].count, 2);
  assert.equal(snapshot.countries[1].countryCode, 'JP');
  assert.equal(snapshot.countries[1].count, 1);
});

test('Random World Challenge prioritizes live online players, supports circuit fallback, and awards coins on win', () => {
  const liveMatch = buildRandomWorldChallenge({
    onlinePlayers: [
      { publicId: 'wp_self', nickname: 'Anand', countryCode: 'IN', bestScore: 10, screen: 'challenge' },
      { publicId: 'wp_rival', nickname: 'Sora', countryCode: 'JP', bestScore: 14, screen: 'playing' },
    ],
    leaderboardPlayers: [],
    excludeIds: ['wp_self'],
    playerBestScore: 10,
    highestUnlockedSagaLevel: 5,
    randomInt: () => 0,
    challengeId: 'chl_test1',
  });

  assert.equal(liveMatch.source, 'online_player');
  assert.equal(liveMatch.opponentName, 'Sora');
  assert.equal(liveMatch.opponentCountryCode, 'JP');
  assert.equal(liveMatch.targetScore, 14);
  assert.ok(liveMatch.rewardCoins >= 45);

  const win = evaluateWorldChallengeOutcome(15, liveMatch);
  assert.equal(win.won, true);
  assert.equal(win.rewardCoins, liveMatch.rewardCoins);

  const loss = evaluateWorldChallengeOutcome(10, liveMatch);
  assert.equal(loss.won, false);
  assert.equal(loss.rewardCoins, 0);

  // Solo player gets an honest Random World Circuit trial
  const soloMatch = buildRandomWorldChallenge({
    onlinePlayers: [
      { publicId: 'wp_self', nickname: 'Anand', countryCode: 'IN', bestScore: 5, screen: 'challenge' },
    ],
    leaderboardPlayers: [],
    excludeIds: ['wp_self'],
    playerBestScore: 5,
    highestUnlockedSagaLevel: 3,
    randomInt: () => 0,
    challengeId: 'chl_test2',
  });
  assert.equal(soloMatch.source, 'world_circuit');
  assert.ok(soloMatch.targetScore >= 3);
  assert.ok(soloMatch.rewardCoins >= 40);
});

test('Daily Spin Wheel enforces strict 24-hour cooldown and unlocks cleanly after 24 hours', () => {
  assert.equal(SPIN_WHEEL_SLICES.length, 8);
  assert.equal(formatCountdownMs(3661_000), '01:01:01');

  const t0 = Date.UTC(2026, 5, 10, 8, 0, 0);
  const p0 = makeProfile({ coins: 100 });

  // Ready initially
  const avail0 = getSpinAvailability(p0.lastDailySpinAt, t0);
  assert.equal(avail0.canSpin, true);
  assert.equal(avail0.remainingMs, 0);

  // Spin and win Jackpot or Magnet slice
  const picked = pickSpinSlice(0.99);
  const spinRes = applyDailySpinReward(p0, picked.slice, t0);
  assert.equal(spinRes.success, true);
  assert.equal(spinRes.nextProfile.totalDailySpins, 1);
  assert.equal(spinRes.nextProfile.coins, 100 + picked.slice.rewardCoins);

  // 23 hours 59 minutes later -> still locked with 00:01:00 left
  const almost24h = t0 + SPIN_COOLDOWN_MS - 60_000;
  const availLocked = getSpinAvailability(spinRes.nextProfile.lastDailySpinAt, almost24h);
  assert.equal(availLocked.canSpin, false);
  assert.equal(availLocked.formattedCountdown, '00:01:00');

  const denied = applyDailySpinReward(spinRes.nextProfile, SPIN_WHEEL_SLICES[0], almost24h);
  assert.equal(denied.success, false);
  assert.equal(denied.nextProfile.coins, spinRes.nextProfile.coins);

  // Exactly 24h later -> unlocked again
  const after24h = t0 + SPIN_COOLDOWN_MS;
  const availUnlocked = getSpinAvailability(spinRes.nextProfile.lastDailySpinAt, after24h);
  assert.equal(availUnlocked.canSpin, true);

  const secondSpin = applyDailySpinReward(spinRes.nextProfile, SPIN_WHEEL_SLICES[2], after24h);
  assert.equal(secondSpin.success, true);
  assert.equal(secondSpin.nextProfile.totalDailySpins, 2);
  assert.equal(
    secondSpin.nextProfile.coins,
    spinRes.nextProfile.coins + SPIN_WHEEL_SLICES[2].rewardCoins,
  );
});

test('Star Milestone Chests, 7-Day Daily Streak, Pilot Rank, and 2x Coin Booster compute rewards cleanly', () => {
  const starter = makeProfile({
    sagaProgress: {
      1: { bestScore: 10, stars: 3, completed: true },
      2: { bestScore: 12, stars: 2, completed: true },
    },
    highestUnlockedSagaLevel: 3,
    highestScore: 12,
  });

  // 5 stars unlocks first Bronze Sky Chest
  const firstChest = MILESTONE_CHESTS[0];
  const claimChest = claimMilestoneChest(starter, firstChest.id);
  assert.equal(claimChest.success, true);
  assert.equal(claimChest.nextProfile.coins, firstChest.rewardCoins);
  assert.equal(claimChest.nextProfile.boosters.shield, 1);

  // Duplicate chest claim blocked
  const dupChest = claimMilestoneChest(claimChest.nextProfile, firstChest.id);
  assert.equal(dupChest.success, false);

  // Higher star chest blocked until stars earned
  const lockedChest = claimMilestoneChest(claimChest.nextProfile, 'chest_stars_15');
  assert.equal(lockedChest.success, false);

  // Daily Streak Day 1 -> Day 2
  const day1 = claimDailyStreakReward(claimChest.nextProfile, '2026-06-10');
  assert.equal(day1.success, true);
  assert.equal(day1.reward.coins, DAILY_STREAK_REWARDS[0].coins);
  assert.equal(day1.nextProfile.dailyStreak, 1);

  const dupToday = claimDailyStreakReward(day1.nextProfile, '2026-06-10');
  assert.equal(dupToday.success, false);

  const day2State = getDailyStreakState(day1.nextProfile, '2026-06-11');
  assert.equal(day2State.claimedToday, false);
  assert.equal(day2State.nextClaimDay, 2);

  // Pilot Rank calculation
  const rank = getPilotRankInfo(day1.nextProfile);
  assert.ok(rank.points > 0);
  assert.ok(rank.title.length > 0);

  // In-run coin pickups + 2x Coin Booster multiplier
  const boostedRun = computeRunCoinReward({
    score: 10,
    durationSeconds: 18,
    levelNumber: 1,
    starsEarned: 2,
    previousStarsOnLevel: 0,
    clearedLevelForFirstTime: true,
    collectedRunCoins: 15,
    doubleCoinsActive: true,
  });
  assert.equal(boostedRun.collectedRunCoins, 15);
  assert.equal(boostedRun.boosterMultiplier, 2);
  assert.equal(boostedRun.totalCoins, (30 + 30 + 45 + 15) * 2);
});

test('Quiz Slow-Motion activates when question pops in, deepens near answers, and ramps smoothly', () => {
  const baseGate: PipeObstacle = {
    id: 9,
    x: 1100,
    width: 82,
    baseGapY: 300,
    gapY: 300,
    gapHeight: 160,
    passed: false,
    moveAmplitude: 0,
    moveSpeed: 0,
    movePhase: 0,
    quizQuestion: {
      id: 'q-slow',
      prompt: 'Which data structure uses LIFO?',
      optionA: 'Stack',
      optionB: 'Queue',
      correct: 'A',
      category: 'CS',
    },
  };

  // Classic mode never triggers quiz slow-mo
  assert.deepEqual(computeQuizSlowMoTarget('classic', 200, 24, [{ ...baseGate, x: 350 }], 900), {
    targetScale: 1,
    active: false,
    stage: 'normal',
  });

  // Off-screen far right stays at normal speed
  assert.deepEqual(computeQuizSlowMoTarget('quiz', 200, 24, [{ ...baseGate, x: 1050 }], 900), {
    targetScale: 1,
    active: false,
    stage: 'normal',
  });

  // Question pops into screen -> reading slow-mo (0.48x)
  assert.deepEqual(computeQuizSlowMoTarget('quiz', 200, 24, [{ ...baseGate, x: 760 }], 900), {
    targetScale: 0.48,
    active: true,
    stage: 'reading',
  });

  // Gate approaches player -> deeper approaching slow-mo (0.36x)
  assert.deepEqual(computeQuizSlowMoTarget('quiz', 200, 24, [{ ...baseGate, x: 420 }], 900), {
    targetScale: 0.36,
    active: true,
    stage: 'approaching',
  });

  // Once passed/resolved -> immediately returns to 1.0x
  assert.deepEqual(
    computeQuizSlowMoTarget('quiz', 200, 24, [{ ...baseGate, x: 420, passed: true }], 900),
    { targetScale: 1, active: false, stage: 'normal' },
  );

  // stepTimeScale smoothly ramps without overshooting
  const slowed = stepTimeScale(1, 0.36, 0.04);
  assert.ok(slowed < 1 && slowed >= 0.36);
  const settled = stepTimeScale(0.38, 0.36, 0.04);
  assert.equal(settled, 0.36);
});

test('Sanitization helpers strip HTML/control payloads and block unsafe image/URL schemes', () => {
  assert.equal(
    sanitizeTextInput('  <b>Pilot\u0007 Name</b>`  ', 40),
    'bPilot Name/b',
  );

  // Strict HTTPS URLs only
  assert.equal(sanitizeHttpsUrl('https://example.com/logo.png'), 'https://example.com/logo.png');
  assert.equal(sanitizeHttpsUrl('javascript:alert(1)'), '');
  assert.equal(sanitizeHttpsUrl('http://example.com/logo.png'), '');
  assert.equal(sanitizeHttpsUrl('data:text/html,<script>alert(1)</script>'), '');

  // Safe image sources allow HTTPS, raster PNG/JPEG/WebP data URLs, and vetted local assets
  assert.equal(sanitizeSafeImageSrc('https://cdn.example.com/avatar.jpg'), 'https://cdn.example.com/avatar.jpg');
  assert.equal(sanitizeSafeImageSrc('/src/assets/vsm-pilot.png'), '/src/assets/vsm-pilot.png');
  assert.equal(sanitizeSafeImageSrc('data:image/png;base64,iVBORw0KGgo='), 'data:image/png;base64,iVBORw0KGgo=');

  // Blocks SVG XSS data URLs, javascript:, and path traversal
  assert.equal(sanitizeSafeImageSrc('data:image/svg+xml;base64,PHN2ZyBvbmxvYWQ9YWxlcnQoMSk+PC9zdmc+'), null);
  assert.equal(sanitizeSafeImageSrc('javascript:alert(1)'), null);
  assert.equal(sanitizeSafeImageSrc('/src/assets/../../etc/passwd'), null);
});



