import React, { useEffect, useRef, useState } from 'react';
import {
  DEFAULT_CAMPUS_BG_URL,
  DEFAULT_PILOT_AVATAR_URL,
  GAME_MODE_CONFIGS,
  QUIZ_QUESTIONS,
  getSagaLevelConfig,
} from '../game/config';
import { audioEngine } from '../game/audio';
import {
  QuizSlowMoStage,
  WORLD_GROUND_HEIGHT,
  applyFlapImpulse,
  checkWorldCollision,
  circlesIntersect,
  computeQuizSlowMoTarget,
  computeSafeGapY,
  computeStarsForScore,
  evaluateQuizGateChoice,
  resolveBoltHits,
  stepBirdPhysics,
  stepObstacles,
  stepTimeScale,
} from '../game/rules';
import { cinematicVoiceEngine } from '../voice/voiceEngine';
import {
  ActionDrone,
  AppSettings,
  ArmedBoosters,
  BirdSkinId,
  BirdState,
  BirdTrailId,
  DifficultyId,
  GameModeId,
  Particle,
  PipeObstacle,
  PlasmaBolt,
  PowerUpItem,
  QuizQuestion,
  RunTelemetry,
  ScorePopup,
  ScreenId,
  WorldChallengeMatch,
} from '../game/types';
import { getBirdSkinDef, getBirdTrailDef } from '../game/shop';
import { CoinBalanceBadge, SkyCoinIcon } from './ShopAndTasksScreens';
import { VsmCollegeLogo } from './VsmBrandMark';

interface GameCanvasProps {
  screen: ScreenId;
  difficulty: DifficultyId;
  sagaLevelNumber: number;
  gameMode: GameModeId;
  runNonce: number;
  faceAvatarUrl: string | null;
  campusBgUrl: string | null;
  customLogoUrl: string | null;
  bestScoreForDifficulty: number;
  coins: number;
  equippedSkin: BirdSkinId;
  equippedTrail: BirdTrailId;
  armedBoosters?: ArmedBoosters;
  activeWorldChallenge?: WorldChallengeMatch | null;
  settings: AppSettings;
  onTogglePause: () => void;
  onRestartRun: () => void;
  onToggleMute: () => void;
  onFlightStarted?: () => void;
  onRunComplete: (telemetry: RunTelemetry) => void;
}

const MAX_PARTICLES = 140;
const MAX_POPUPS = 16;
const MAX_BOLTS = 24;
const MAX_TRAIL_POINTS = 26;

interface SkyCoinItem {
  id: number;
  x: number;
  y: number;
  baseY: number;
  radius: number;
  phase: number;
  collected: boolean;
}

interface TrailPoint {
  active: boolean;
  x: number;
  y: number;
  age: number;
}

function createTrailPool(): TrailPoint[] {
  const pool: TrailPoint[] = [];
  for (let i = 0; i < MAX_TRAIL_POINTS; i += 1) {
    pool.push({ active: false, x: 0, y: 0, age: 0 });
  }
  return pool;
}

function createParticlePool(): Particle[] {
  const pool: Particle[] = [];
  for (let i = 0; i < MAX_PARTICLES; i += 1) {
    pool.push({
      active: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      size: 4,
      life: 0,
      maxLife: 0.5,
      color: '#F5B700',
      gravity: 300,
      shape: 'circle',
      rotation: 0,
      vr: 0,
    });
  }
  return pool;
}

function createPopupPool(): ScorePopup[] {
  const pool: ScorePopup[] = [];
  for (let i = 0; i < MAX_POPUPS; i += 1) {
    pool.push({
      active: false,
      x: 0,
      y: 0,
      text: '+1',
      life: 0,
      maxLife: 0.85,
      color: '#FFD24C',
    });
  }
  return pool;
}

function createBoltPool(): PlasmaBolt[] {
  const pool: PlasmaBolt[] = [];
  for (let i = 0; i < MAX_BOLTS; i += 1) {
    pool.push({
      active: false,
      x: 0,
      y: 0,
      vx: 640,
      radius: 8,
    });
  }
  return pool;
}

export const GameCanvas: React.FC<GameCanvasProps> = ({
  screen,
  difficulty,
  sagaLevelNumber,
  gameMode,
  runNonce,
  faceAvatarUrl,
  campusBgUrl,
  customLogoUrl,
  bestScoreForDifficulty,
  coins,
  equippedSkin,
  equippedTrail,
  armedBoosters = { shield: false, magnet: false, doubleCoins: false },
  activeWorldChallenge = null,
  settings,
  onTogglePause,
  onRestartRun,
  onToggleMute,
  onFlightStarted,
  onRunComplete,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Discrete React HUD values updated only on score / mode events (never 60Hz)
  const [hudScore, setHudScore] = useState(0);
  const [hudRunCoins, setHudRunCoins] = useState(0);
  const [isReadyHover, setIsReadyHover] = useState(true);
  const [targetBannerText, setTargetBannerText] = useState<string | null>(null);
  const [activeQuizQuestion, setActiveQuizQuestion] =
    useState<QuizQuestion | null>(null);
  const [quizSlowMoStage, setQuizSlowMoStage] =
    useState<QuizSlowMoStage>('normal');
  const [hudPowerUps, setHudPowerUps] = useState<{
    shield: boolean;
    doubleScore: boolean;
    magnet: boolean;
    doubleCoins: boolean;
    fever: boolean;
    streak: number;
    dronesDefeated: number;
  }>({
    shield: false,
    doubleScore: false,
    magnet: false,
    doubleCoins: false,
    fever: false,
    streak: 0,
    dronesDefeated: 0,
  });

  // Latest props accessible inside RAF via refs
  const screenRef = useRef<ScreenId>(screen);
  const difficultyRef = useRef<DifficultyId>(difficulty);
  const sagaLevelRef = useRef<number>(sagaLevelNumber);
  const gameModeRef = useRef<GameModeId>(gameMode);
  const settingsRef = useRef<AppSettings>(settings);
  const bestScoreRef = useRef<number>(bestScoreForDifficulty);
  const equippedSkinRef = useRef<BirdSkinId>(equippedSkin);
  const equippedTrailRef = useRef<BirdTrailId>(equippedTrail);
  const armedBoostersRef = useRef<ArmedBoosters>(armedBoosters);
  const callbacksRef = useRef({
    onTogglePause,
    onRestartRun,
    onToggleMute,
    onFlightStarted,
    onRunComplete,
  });

  useEffect(() => {
    armedBoostersRef.current = armedBoosters;
  }, [armedBoosters]);

  useEffect(() => {
    equippedSkinRef.current = equippedSkin;
    needsStaticRedrawRef.current = true;
    wakeLoopRef.current();
  }, [equippedSkin]);

  useEffect(() => {
    equippedTrailRef.current = equippedTrail;
    needsStaticRedrawRef.current = true;
    wakeLoopRef.current();
  }, [equippedTrail]);

  useEffect(() => {
    bestScoreRef.current = bestScoreForDifficulty;
  }, [bestScoreForDifficulty]);

  useEffect(() => {
    screenRef.current = screen;
  }, [screen]);

  useEffect(() => {
    difficultyRef.current = difficulty;
  }, [difficulty]);

  useEffect(() => {
    sagaLevelRef.current = sagaLevelNumber;
  }, [sagaLevelNumber]);

  useEffect(() => {
    gameModeRef.current = gameMode;
  }, [gameMode]);

  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);

  useEffect(() => {
    callbacksRef.current = {
      onTogglePause,
      onRestartRun,
      onToggleMute,
      onFlightStarted,
      onRunComplete,
    };
  }, [
    onTogglePause,
    onRestartRun,
    onToggleMute,
    onFlightStarted,
    onRunComplete,
  ]);

  // Cached HTMLImageElements & pre-scaled offscreen backdrop for fast 1:1 blits
  const bgImgRef = useRef<HTMLImageElement | null>(null);
  const bgCacheRef = useRef<{
    canvas: HTMLCanvasElement;
    drawW: number;
    drawH: number;
    valid: boolean;
  } | null>(null);
  const avatarImgRef = useRef<HTMLImageElement | null>(null);
  const needsStaticRedrawRef = useRef(true);
  const wakeLoopRef = useRef<() => void>(() => {});

  useEffect(() => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      bgImgRef.current = img;
      if (bgCacheRef.current) bgCacheRef.current.valid = false;
      needsStaticRedrawRef.current = true;
      wakeLoopRef.current();
    };
    img.onerror = () => {
      bgImgRef.current = null;
      if (bgCacheRef.current) bgCacheRef.current.valid = false;
      needsStaticRedrawRef.current = true;
      wakeLoopRef.current();
    };
    img.src = campusBgUrl || DEFAULT_CAMPUS_BG_URL;
  }, [campusBgUrl]);

  useEffect(() => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      avatarImgRef.current = img;
      needsStaticRedrawRef.current = true;
      wakeLoopRef.current();
    };
    img.onerror = () => {
      avatarImgRef.current = null;
      needsStaticRedrawRef.current = true;
      wakeLoopRef.current();
    };
    img.src = faceAvatarUrl || DEFAULT_PILOT_AVATAR_URL;
  }, [faceAvatarUrl]);

  useEffect(() => {
    needsStaticRedrawRef.current = true;
    wakeLoopRef.current();
  }, [screen, difficulty, sagaLevelNumber, gameMode, runNonce]);

  // Mutable simulation state inside ref
  const simRef = useRef({
    width: 1000,
    height: 720,
    phase: 'ready' as 'ready' | 'flying' | 'dying' | 'dead',
    bird: {
      x: 240,
      y: 300,
      vy: 0,
      radius: 26,
      rotation: 0,
      scaleX: 1,
      scaleY: 1,
      wingPhase: 0,
      shieldTimer: 0,
      doubleScoreTimer: 0,
    } as BirdState,
    pipes: [] as PipeObstacle[],
    skyCoins: [] as SkyCoinItem[],
    drones: [] as ActionDrone[],
    bolts: createBoltPool(),
    boltCursor: 0,
    powerUps: [] as PowerUpItem[],
    nextPipeId: 1,
    nextCoinId: 1,
    nextDroneId: 1,
    nextPowerUpId: 1,
    pipeSpawnCount: 0,
    quizCursor: 0,
    droneSpawnTimer: 1.5,
    powerUpSpawnTimer: 6.5,
    fireCooldown: 0,
    invulnTimer: 0,
    magnetTimer: 0,
    feverTimer: 0,
    doubleCoinsActive: false,
    precisionStreak: 0,
    maxFeverStreak: 0,
    nearMissCount: 0,
    collectedRunCoins: 0,
    score: 0,
    obstaclesCleared: 0,
    enemiesDefeated: 0,
    quizCorrect: 0,
    quizWrong: 0,
    starsCelebrated: 0,
    firstScoreSpoken: false,
    highScoreSpoken: false,
    personalBestSpoken: false,
    lastMilestoneScore: 0,
    warnedPipeId: 0,
    flightTimeSeconds: 0,
    bgScroll: 0,
    groundScroll: 0,
    ambientTime: 0,
    hitstopTimer: 0,
    deathTimer: 0,
    shakeTrauma: 0,
    flashAlpha: 0,
    lastPowerUpHudKey: '',
    lastQuizPromptId: '',
    quizTimeScale: 1,
    lastQuizSlowMoStage: 'normal' as QuizSlowMoStage,
    particles: createParticlePool(),
    particleCursor: 0,
    trailPoints: createTrailPool(),
    trailHead: 0,
    trailSampleTimer: 0,
    trailParticleTimer: 0,
    popups: createPopupPool(),
    popupCursor: 0,
  });

  const spawnParticles = (
    x: number,
    y: number,
    count: number,
    opts: {
      colors: string[];
      speedMin: number;
      speedMax: number;
      sizeMin: number;
      sizeMax: number;
      lifeMin: number;
      lifeMax: number;
      gravity: number;
      shape: 'circle' | 'spark' | 'confetti';
      angleMin?: number;
      angleMax?: number;
    },
  ) => {
    if (settingsRef.current.reducedMotion) return;
    const sim = simRef.current;
    const aMin = opts.angleMin ?? 0;
    const aMax = opts.angleMax ?? Math.PI * 2;
    for (let i = 0; i < count; i += 1) {
      const p = sim.particles[sim.particleCursor];
      sim.particleCursor = (sim.particleCursor + 1) % MAX_PARTICLES;

      const angle = aMin + Math.random() * (aMax - aMin);
      const speed =
        opts.speedMin + Math.random() * (opts.speedMax - opts.speedMin);
      const life = opts.lifeMin + Math.random() * (opts.lifeMax - opts.lifeMin);

      p.active = true;
      p.x = x;
      p.y = y;
      p.vx = Math.cos(angle) * speed;
      p.vy = Math.sin(angle) * speed;
      p.size = opts.sizeMin + Math.random() * (opts.sizeMax - opts.sizeMin);
      p.life = life;
      p.maxLife = life;
      p.color = opts.colors[i % opts.colors.length];
      p.gravity = opts.gravity;
      p.shape = opts.shape;
      p.rotation = Math.random() * Math.PI * 2;
      p.vr = (Math.random() - 0.5) * 10;
    }
  };

  const spawnPopup = (x: number, y: number, text: string, color: string) => {
    const sim = simRef.current;
    const pop = sim.popups[sim.popupCursor];
    sim.popupCursor = (sim.popupCursor + 1) % MAX_POPUPS;
    pop.active = true;
    pop.x = x;
    pop.y = y;
    pop.text = text;
    pop.life = 0.9;
    pop.maxLife = 0.9;
    pop.color = color;
  };

  const createNextPipe = (x: number): PipeObstacle => {
    const sim = simRef.current;
    const cfg = getSagaLevelConfig(sagaLevelRef.current);
    const mode = gameModeRef.current;
    sim.pipeSpawnCount += 1;

    // In Loom Quiz mode, every 2nd obstacle is a glowing live Quiz Gate
    if (mode === 'quiz' && sim.pipeSpawnCount % 2 === 0) {
      const q = QUIZ_QUESTIONS[sim.quizCursor % QUIZ_QUESTIONS.length];
      sim.quizCursor += 1;
      const midY = (sim.height - WORLD_GROUND_HEIGHT) * 0.5;
      return {
        id: sim.nextPipeId++,
        x,
        width: cfg.pipeWidth + 14,
        baseGapY: midY,
        gapY: midY,
        gapHeight: sim.height - WORLD_GROUND_HEIGHT,
        passed: false,
        moveAmplitude: 0,
        moveSpeed: 0,
        movePhase: 0,
        quizQuestion: q,
        quizResolved: false,
      };
    }

    const gapY = computeSafeGapY(
      sim.height,
      cfg.pipeGap,
      cfg.movingAmplitude,
      0.18 + Math.random() * 0.64,
    );

    // Spawn collectible floating Sky Coins inside or right after obstacle gap
    if (sim.pipeSpawnCount % 2 === 1 || Math.random() < 0.72) {
      sim.skyCoins.push({
        id: sim.nextCoinId++,
        x: x + cfg.pipeWidth * 0.5,
        y: gapY,
        baseY: gapY,
        radius: 13,
        phase: Math.random() * Math.PI * 2,
        collected: false,
      });
    }

    return {
      id: sim.nextPipeId++,
      x,
      width: cfg.pipeWidth,
      baseGapY: gapY,
      gapY,
      gapHeight: cfg.pipeGap,
      passed: false,
      moveAmplitude: cfg.movingAmplitude,
      moveSpeed: cfg.movingSpeed,
      movePhase: Math.random() * Math.PI * 2,
    };
  };

  const resetRunState = () => {
    const sim = simRef.current;
    const playableH = Math.max(300, sim.height - WORLD_GROUND_HEIGHT);
    const birdX = Math.max(92, Math.min(sim.width * 0.27, 290));
    const birdRadius = sim.width < 520 ? 22 : 26;

    sim.phase = 'ready';
    sim.bird = {
      x: birdX,
      y: playableH * 0.45,
      vy: 0,
      radius: birdRadius,
      rotation: 0,
      scaleX: 1,
      scaleY: 1,
      wingPhase: 0,
      shieldTimer: 0,
      doubleScoreTimer: 0,
    };
    sim.pipes = [];
    sim.skyCoins = [];
    sim.drones = [];
    sim.powerUps = [];
    sim.nextPipeId = 1;
    sim.nextCoinId = 1;
    sim.nextDroneId = 1;
    sim.nextPowerUpId = 1;
    sim.pipeSpawnCount = 0;
    sim.quizCursor = Math.floor(Math.random() * QUIZ_QUESTIONS.length);
    sim.droneSpawnTimer = 1.6;
    sim.powerUpSpawnTimer = 6.0;
    sim.fireCooldown = 0;
    sim.invulnTimer = 0;
    sim.magnetTimer = 0;
    sim.feverTimer = 0;
    sim.doubleCoinsActive = false;
    sim.precisionStreak = 0;
    sim.maxFeverStreak = 0;
    sim.nearMissCount = 0;
    sim.collectedRunCoins = 0;
    sim.score = 0;
    sim.obstaclesCleared = 0;
    sim.enemiesDefeated = 0;
    sim.quizCorrect = 0;
    sim.quizWrong = 0;
    sim.starsCelebrated = 0;
    sim.firstScoreSpoken = false;
    sim.highScoreSpoken = false;
    sim.personalBestSpoken = false;
    sim.lastMilestoneScore = 0;
    sim.warnedPipeId = 0;
    sim.flightTimeSeconds = 0;
    sim.hitstopTimer = 0;
    sim.deathTimer = 0;
    sim.shakeTrauma = 0;
    sim.flashAlpha = 0;
    sim.lastPowerUpHudKey = '';
    sim.lastQuizPromptId = '';
    sim.quizTimeScale = 1;
    sim.lastQuizSlowMoStage = 'normal';

    for (let i = 0; i < MAX_PARTICLES; i += 1) sim.particles[i].active = false;
    for (let i = 0; i < MAX_TRAIL_POINTS; i += 1) sim.trailPoints[i].active = false;
    sim.trailHead = 0;
    sim.trailSampleTimer = 0;
    sim.trailParticleTimer = 0;
    for (let i = 0; i < MAX_POPUPS; i += 1) sim.popups[i].active = false;
    for (let i = 0; i < MAX_BOLTS; i += 1) sim.bolts[i].active = false;

    setHudScore(0);
    setHudRunCoins(0);
    setIsReadyHover(true);
    setTargetBannerText(null);
    setActiveQuizQuestion(null);
    setQuizSlowMoStage('normal');
    setHudPowerUps({
      shield: false,
      doubleScore: false,
      magnet: false,
      doubleCoins: false,
      fever: false,
      streak: 0,
      dronesDefeated: 0,
    });
    needsStaticRedrawRef.current = true;
    wakeLoopRef.current();
  };

  useEffect(() => {
    resetRunState();
  }, [runNonce, difficulty, sagaLevelNumber, gameMode]);

  const firePlasmaBolt = () => {
    if (screenRef.current !== 'playing') return;
    if (gameModeRef.current !== 'action') return;
    const sim = simRef.current;
    if (sim.phase !== 'flying') return;
    if (sim.fireCooldown > 0) return;

    sim.fireCooldown = 0.22;
    const bolt = sim.bolts[sim.boltCursor];
    sim.boltCursor = (sim.boltCursor + 1) % MAX_BOLTS;
    bolt.active = true;
    bolt.x = sim.bird.x + sim.bird.radius + 8;
    bolt.y = sim.bird.y;
    bolt.vx = 680;
    bolt.radius = 8;

    audioEngine.playLaser();
    spawnParticles(bolt.x, bolt.y, 5, {
      colors: ['#38BDF8', '#FFFFFF', '#F5B700'],
      speedMin: 60,
      speedMax: 160,
      sizeMin: 2,
      sizeMax: 4,
      lifeMin: 0.14,
      lifeMax: 0.26,
      gravity: 0,
      shape: 'spark',
      angleMin: -0.5,
      angleMax: 0.5,
    });
  };

  const triggerFlap = () => {
    if (screenRef.current !== 'playing') return;
    const sim = simRef.current;
    if (sim.phase === 'dying' || sim.phase === 'dead') return;

    audioEngine.unlock();
    cinematicVoiceEngine.unlock();
    const cfg = getSagaLevelConfig(sagaLevelRef.current);

    if (sim.phase === 'ready') {
      sim.phase = 'flying';
      sim.flightTimeSeconds = 0;

      // Apply armed pre-flight tactical boosters
      const boosters = armedBoostersRef.current;
      if (boosters.shield) {
        sim.bird.shieldTimer = 10;
      }
      if (boosters.magnet) {
        sim.magnetTimer = 15;
      }
      if (boosters.doubleCoins) {
        sim.doubleCoinsActive = true;
      }
      setHudPowerUps({
        shield: sim.bird.shieldTimer > 0,
        doubleScore: sim.bird.doubleScoreTimer > 0,
        magnet: sim.magnetTimer > 0,
        doubleCoins: sim.doubleCoinsActive,
        fever: false,
        streak: 0,
        dronesDefeated: 0,
      });

      setIsReadyHover(false);
      callbacksRef.current.onFlightStarted?.();
      cinematicVoiceEngine.resetRunSession();
      cinematicVoiceEngine.triggerEvent('game_start');

      const firstX = Math.max(sim.width + 60, sim.bird.x + 410);
      sim.pipes = [];
      const spacing =
        gameModeRef.current === 'quiz'
          ? Math.max(cfg.pipeSpacing, 355)
          : cfg.pipeSpacing;
      for (let i = 0; i < 4; i += 1) {
        sim.pipes.push(createNextPipe(firstX + i * spacing));
      }
      if (settingsRef.current.musicEnabled) {
        audioEngine.startMusic();
      }
    }

    sim.bird = applyFlapImpulse(sim.bird, cfg);
    audioEngine.playFlap();

    spawnParticles(sim.bird.x - sim.bird.radius * 0.65, sim.bird.y + 6, 6, {
      colors:
        gameModeRef.current === 'action'
          ? ['#38BDF8', '#F5B700', '#FFFFFF']
          : ['#F5B700', '#FFD24C', '#FFFFFF'],
      speedMin: 50,
      speedMax: 150,
      sizeMin: 2.5,
      sizeMax: 5.5,
      lifeMin: 0.22,
      lifeMax: 0.42,
      gravity: 260,
      shape: 'circle',
      angleMin: Math.PI * 0.65,
      angleMax: Math.PI * 1.35,
    });
  };

  // Global keyboard shortcuts during gameplay/paused states
  useEffect(() => {
    const heldKeys = new Set<string>();

    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      const curScreen = screenRef.current;
      if (curScreen !== 'playing' && curScreen !== 'paused') return;

      if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
        if (curScreen === 'playing') {
          e.preventDefault();
          if (!heldKeys.has(e.code)) {
            heldKeys.add(e.code);
            triggerFlap();
          }
        }
        return;
      }

      if (
        (e.code === 'KeyF' || e.code === 'Enter' || e.code === 'ArrowRight') &&
        curScreen === 'playing' &&
        gameModeRef.current === 'action'
      ) {
        e.preventDefault();
        firePlasmaBolt();
        return;
      }

      if (e.code === 'KeyP' || e.code === 'Escape') {
        e.preventDefault();
        if (!heldKeys.has(e.code)) {
          heldKeys.add(e.code);
          callbacksRef.current.onTogglePause();
        }
        return;
      }

      if (e.code === 'KeyR' && curScreen === 'playing') {
        e.preventDefault();
        if (!heldKeys.has(e.code)) {
          heldKeys.add(e.code);
          callbacksRef.current.onRestartRun();
        }
        return;
      }

      if (e.code === 'KeyM') {
        e.preventDefault();
        if (!heldKeys.has(e.code)) {
          heldKeys.add(e.code);
          callbacksRef.current.onToggleMute();
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      heldKeys.delete(e.code);
    };

    const onBlur = () => {
      heldKeys.clear();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, []);

  // Mount Canvas + ResizeObserver + single 60fps RAF loop
  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const syncSize = () => {
      const rect = container.getBoundingClientRect();
      const w = Math.max(320, Math.round(rect.width));
      const h = Math.max(420, Math.round(rect.height));
      const dpr = w * h > 700000 ? 1 : Math.min(window.devicePixelRatio || 1, 1.5);

      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      if (bgCacheRef.current) bgCacheRef.current.valid = false;
      needsStaticRedrawRef.current = true;
      wakeLoopRef.current();

      const sim = simRef.current;
      sim.width = w;
      sim.height = h;
      sim.bird.x = Math.max(88, Math.min(w * 0.27, 290));
      sim.bird.radius = w < 520 ? 22 : 26;
      if (sim.phase === 'ready') {
        sim.bird.y = Math.max(120, (h - WORLD_GROUND_HEIGHT) * 0.45);
      }
    };

    syncSize();
    const ro = new ResizeObserver(syncSize);
    ro.observe(container);

    let rafId = 0;
    let lastTs = performance.now();
    let lastAmbientDraw = 0;

    const addPoints = (pts: number, popupText?: string, color = '#FFD24C') => {
      const sim = simRef.current;
      const cfg = getSagaLevelConfig(sagaLevelRef.current);
      const multiplier = sim.bird.doubleScoreTimer > 0 ? 2 : 1;
      const totalAdded = pts * multiplier;
      const prevScore = sim.score;
      sim.score += totalAdded;
      setHudScore(sim.score);

      spawnPopup(
        sim.bird.x + 14,
        sim.bird.y - 34,
        popupText ?? `+${totalAdded}`,
        multiplier > 1 ? '#38BDF8' : color,
      );

      let starVoiceTriggered = false;
      const newStars = computeStarsForScore(sim.score, cfg);
      if (newStars > sim.starsCelebrated) {
        sim.starsCelebrated = newStars;
        audioEngine.playLevelUnlock();
        starVoiceTriggered = true;

        const banner =
          newStars === 1
            ? `★ Level ${cfg.levelNumber} Cleared! Level ${cfg.levelNumber + 1} Unlocked!`
            : newStars === 2
              ? `★★ 2 Golden Stars Earned on Level ${cfg.levelNumber}!`
              : `★★★ PERFECT 3 STARS on Level ${cfg.levelNumber}!`;

        setTargetBannerText(banner);
        window.setTimeout(() => setTargetBannerText(null), 2600);

        if (newStars === 3) {
          cinematicVoiceEngine.triggerEvent('final_victory');
        } else {
          cinematicVoiceEngine.triggerEvent('level_complete');
        }

        spawnPopup(
          sim.bird.x,
          sim.bird.y - 64,
          newStars === 3 ? '★★★ 3 STARS!' : newStars === 2 ? '★★ 2 STARS!' : '★ CLEARED!',
          '#FFD24C',
        );
        spawnParticles(sim.width * 0.5, sim.height * 0.28, 34, {
          colors: ['#F5B700', '#FFFFFF', '#38BDF8', '#FFD24C'],
          speedMin: 110,
          speedMax: 340,
          sizeMin: 5,
          sizeMax: 9,
          lifeMin: 0.65,
          lifeMax: 1.25,
          gravity: 340,
          shape: 'confetti',
        });
      }

      if (!starVoiceTriggered) {
        const levelBest = bestScoreRef.current;
        if (
          !sim.personalBestSpoken &&
          levelBest > 0 &&
          prevScore <= levelBest &&
          sim.score > levelBest
        ) {
          sim.personalBestSpoken = true;
          cinematicVoiceEngine.triggerEvent('personal_best');
        } else if (!sim.firstScoreSpoken && prevScore === 0 && sim.score >= 1) {
          sim.firstScoreSpoken = true;
          cinematicVoiceEngine.triggerEvent('first_score');
        } else if (!sim.highScoreSpoken && sim.score >= 15) {
          sim.highScoreSpoken = true;
          cinematicVoiceEngine.triggerEvent('high_score');
        } else if (
          sim.score >= 5 &&
          Math.floor(sim.score / 5) > Math.floor(sim.lastMilestoneScore / 5)
        ) {
          sim.lastMilestoneScore = sim.score;
          cinematicVoiceEngine.triggerEvent('score_milestone');
        }
      }
    };

    const drawCampusBackdrop = (
      c: CanvasRenderingContext2D,
      w: number,
      h: number,
      scroll: number,
      isAmbient: boolean,
    ) => {
      const groundY = h - WORLD_GROUND_HEIGHT;
      const skyGrad = c.createLinearGradient(0, 0, 0, groundY);
      skyGrad.addColorStop(0, '#040B1A');
      skyGrad.addColorStop(0.55, '#0A1B3D');
      skyGrad.addColorStop(1, '#15346B');
      c.fillStyle = skyGrad;
      c.fillRect(0, 0, w, h);

      const bgImg = bgImgRef.current;
      if (bgImg && bgImg.naturalWidth > 0 && bgImg.naturalHeight > 0) {
        const scale = Math.max(
          w / bgImg.naturalWidth,
          groundY / bgImg.naturalHeight,
        );
        const drawW = Math.ceil(bgImg.naturalWidth * scale);
        const drawH = Math.ceil(bgImg.naturalHeight * scale);
        const drawY = Math.min(0, groundY - drawH);

        if (
          !bgCacheRef.current ||
          !bgCacheRef.current.valid ||
          bgCacheRef.current.drawW !== drawW ||
          bgCacheRef.current.drawH !== drawH
        ) {
          const off =
            bgCacheRef.current?.canvas || document.createElement('canvas');
          off.width = drawW;
          off.height = drawH;
          const octx = off.getContext('2d');
          if (octx) {
            octx.drawImage(bgImg, 0, 0, drawW, drawH);
          }
          bgCacheRef.current = { canvas: off, drawW, drawH, valid: true };
        }

        const cachedBg = bgCacheRef.current.canvas;
        const offsetX = -Math.floor((scroll * 0.22) % drawW);
        for (let x = offsetX; x < w; x += drawW) {
          c.drawImage(cachedBg, x, drawY);
        }

        // Royal dark-blue & celestial gold twilight scrim so obstacles & face glow cleanly
        const scrim = c.createLinearGradient(0, 0, 0, groundY);
        if (isAmbient) {
          scrim.addColorStop(0, 'rgba(4, 11, 26, 0.72)');
          scrim.addColorStop(0.6, 'rgba(10, 27, 61, 0.56)');
          scrim.addColorStop(1, 'rgba(17, 45, 96, 0.74)');
        } else {
          scrim.addColorStop(0, 'rgba(4, 11, 26, 0.58)');
          scrim.addColorStop(0.55, 'rgba(10, 27, 61, 0.42)');
          scrim.addColorStop(1, 'rgba(17, 45, 96, 0.58)');
        }
        c.fillStyle = scrim;
        c.fillRect(0, 0, w, groundY);
      }

      // Soft starlight glints & royal twilight clouds
      c.save();
      c.fillStyle = 'rgba(255, 210, 76, 0.45)';
      for (let s = 0; s < 14; s += 1) {
        const sx = ((s * 197 - scroll * 0.04) % (w + 40) + (w + 40)) % (w + 40) - 20;
        const sy = 24 + ((s * 83) % Math.max(120, groundY * 0.55));
        c.beginPath();
        c.arc(sx, sy, s % 3 === 0 ? 1.8 : 1.1, 0, Math.PI * 2);
        c.fill();
      }
      c.fillStyle = 'rgba(56, 189, 248, 0.1)';
      const cloudSpan = w + 260;
      for (let i = 0; i < 4; i += 1) {
        const cx =
          cloudSpan -
          ((scroll * (0.08 + i * 0.015) + i * 310) % cloudSpan) -
          120;
        const cy = 62 + (i % 3) * 44;
        c.beginPath();
        c.ellipse(cx, cy, 68 + i * 10, 18, 0, 0, Math.PI * 2);
        c.ellipse(cx + 34, cy - 8, 44, 15, 0, 0, Math.PI * 2);
        c.fill();
      }
      c.restore();
    };

    const drawGround = (
      c: CanvasRenderingContext2D,
      w: number,
      h: number,
      scroll: number,
    ) => {
      const groundY = h - WORLD_GROUND_HEIGHT;

      // Crisp obsidian top edge + celestial gold trim strip
      c.fillStyle = '#040915';
      c.fillRect(0, groundY, w, 3);
      c.fillStyle = '#F5B700';
      c.fillRect(0, groundY + 3, w, 6);

      const gGrad = c.createLinearGradient(0, groundY + 9, 0, h);
      gGrad.addColorStop(0, '#0E2046');
      gGrad.addColorStop(1, '#040A18');
      c.fillStyle = gGrad;
      c.fillRect(0, groundY + 9, w, WORLD_GROUND_HEIGHT - 9);

      // Diagonal royal gold speed chevrons
      c.save();
      c.beginPath();
      c.rect(0, groundY + 9, w, 14);
      c.clip();
      c.fillStyle = 'rgba(245, 183, 0, 0.28)';
      const stripeStep = 36;
      const offset = -(scroll % stripeStep);
      for (let x = offset - stripeStep; x < w + stripeStep; x += stripeStep) {
        c.beginPath();
        c.moveTo(x, groundY + 23);
        c.lineTo(x + 14, groundY + 9);
        c.lineTo(x + 26, groundY + 9);
        c.lineTo(x + 12, groundY + 23);
        c.closePath();
        c.fill();
      }
      c.restore();
    };

    const drawQuizGate = (
      c: CanvasRenderingContext2D,
      p: PipeObstacle,
      h: number,
    ) => {
      const q = p.quizQuestion!;
      const groundY = h - WORLD_GROUND_HEIGHT;
      const midY = groundY * 0.5;
      const cx = p.x + p.width / 2;

      // Top Gate A glowing lane
      c.save();
      c.fillStyle = p.passed
        ? 'rgba(56, 189, 248, 0.08)'
        : 'rgba(14, 165, 233, 0.2)';
      c.fillRect(p.x, 0, p.width, midY - 12);
      c.strokeStyle = 'rgba(56, 189, 248, 0.72)';
      c.lineWidth = 2;
      c.strokeRect(p.x, 2, p.width, midY - 14);

      // Bottom Gate B glowing lane
      c.fillStyle = p.passed
        ? 'rgba(245, 183, 0, 0.08)'
        : 'rgba(245, 183, 0, 0.18)';
      c.fillRect(p.x, midY + 12, p.width, groundY - (midY + 12));
      c.strokeStyle = 'rgba(245, 183, 0, 0.72)';
      c.strokeRect(p.x, midY + 12, p.width, groundY - (midY + 14));

      // Solid Center Divider Bar (collision hazard)
      const divGrad = c.createLinearGradient(p.x, midY - 11, p.x, midY + 11);
      divGrad.addColorStop(0, '#FFD24C');
      divGrad.addColorStop(0.5, '#07142E');
      divGrad.addColorStop(1, '#38BDF8');
      c.fillStyle = divGrad;
      c.beginPath();
      c.roundRect(p.x - 4, midY - 11, p.width + 8, 22, 6);
      c.fill();
      c.strokeStyle = '#FFFFFF';
      c.lineWidth = 1.5;
      c.stroke();

      // Gate A & B labels
      c.textAlign = 'center';
      c.font = '800 22px "Barlow Condensed", Outfit, sans-serif';
      c.fillStyle = '#38BDF8';
      c.fillText('A', cx, midY * 0.44);
      c.font = '700 12px "Plus Jakarta Sans", sans-serif';
      c.fillStyle = '#FFFFFF';
      c.fillText(q.optionA.slice(0, 15), cx, midY * 0.44 + 18);

      c.font = '800 22px "Barlow Condensed", Outfit, sans-serif';
      c.fillStyle = '#FFD24C';
      c.fillText('B', cx, midY + midY * 0.46);
      c.font = '700 12px "Plus Jakarta Sans", sans-serif';
      c.fillStyle = '#FFFFFF';
      c.fillText(q.optionB.slice(0, 15), cx, midY + midY * 0.46 + 18);
      c.restore();
    };

    const drawPipePair = (
      c: CanvasRenderingContext2D,
      p: PipeObstacle,
      h: number,
      accentHex: string,
    ) => {
      if (p.quizQuestion) {
        drawQuizGate(c, p, h);
        return;
      }

      const groundY = h - WORLD_GROUND_HEIGHT;
      const topBottom = p.gapY - p.gapHeight / 2;
      const bottomTop = p.gapY + p.gapHeight / 2;
      const capHeight = 24;
      const capOverhang = 6;

      const drawColumn = (
        x: number,
        y: number,
        w: number,
        colH: number,
        isTop: boolean,
      ) => {
        if (colH <= 0) return;

        // Royal Midnight Cobalt & Electric Sapphire Arcade Pillars
        const bodyGrad = c.createLinearGradient(x, 0, x + w, 0);
        bodyGrad.addColorStop(0, '#07142C');
        bodyGrad.addColorStop(0.28, '#173E80');
        bodyGrad.addColorStop(0.62, '#0F2A59');
        bodyGrad.addColorStop(1, '#061126');
        c.fillStyle = bodyGrad;
        c.fillRect(x, y, w, colH);

        // Crisp sky-cyan specular highlight stripe
        c.fillStyle = 'rgba(125, 211, 252, 0.34)';
        c.fillRect(x + 9, y, 5, colH);

        c.strokeStyle = '#040A18';
        c.lineWidth = 2.4;
        c.strokeRect(x, y, w, colH);

        // Celestial Gold capital cap
        const capY = isTop ? y + colH - capHeight : y;
        const capX = x - capOverhang;
        const capW = w + capOverhang * 2;
        const capGrad = c.createLinearGradient(capX, 0, capX + capW, 0);
        capGrad.addColorStop(0, '#9A6D00');
        capGrad.addColorStop(0.32, '#FFE074');
        capGrad.addColorStop(0.65, '#F5B700');
        capGrad.addColorStop(1, '#855A00');

        c.fillStyle = capGrad;
        c.beginPath();
        c.roundRect(capX, capY, capW, capHeight, 5);
        c.fill();
        c.strokeStyle = '#040A18';
        c.lineWidth = 2.2;
        c.stroke();

        c.fillStyle = 'rgba(255, 255, 255, 0.45)';
        c.fillRect(capX + 6, capY + 4, capW - 12, 3);

        if (p.moveAmplitude > 0) {
          c.fillStyle = '#050C1B';
          const midX = capX + capW / 2;
          const midY = capY + capHeight / 2 + 1;
          c.beginPath();
          if (isTop) {
            c.moveTo(midX - 6, midY + 3);
            c.lineTo(midX, midY - 4);
            c.lineTo(midX + 6, midY + 3);
          } else {
            c.moveTo(midX - 6, midY - 3);
            c.lineTo(midX, midY + 4);
            c.lineTo(midX + 6, midY - 3);
          }
          c.closePath();
          c.fill();
        }
      };

      drawColumn(p.x, 0, p.width, topBottom, true);
      drawColumn(
        p.x,
        bottomTop,
        p.width,
        Math.max(0, groundY - bottomTop),
        false,
      );

      if (!p.passed) {
        c.save();
        c.strokeStyle = accentHex;
        c.globalAlpha = 0.24;
        c.setLineDash([4, 6]);
        c.lineWidth = 1.5;
        c.beginPath();
        c.moveTo(p.x + p.width / 2, topBottom + 10);
        c.lineTo(p.x + p.width / 2, bottomTop - 10);
        c.stroke();
        c.restore();
      }
    };

    const drawDrone = (c: CanvasRenderingContext2D, drone: ActionDrone) => {
      c.save();
      c.translate(drone.x, drone.y);

      // Electric rotor halo
      c.strokeStyle =
        drone.kind === 'armored'
          ? 'rgba(249, 115, 22, 0.7)'
          : 'rgba(56, 189, 248, 0.7)';
      c.lineWidth = 2.5;
      c.beginPath();
      c.arc(0, 0, drone.radius + 4, 0, Math.PI * 2);
      c.stroke();

      // Core hull
      c.fillStyle =
        drone.hitFlash > 0.1
          ? '#FFFFFF'
          : drone.kind === 'armored'
            ? '#7C2D12'
            : '#342820';
      c.beginPath();
      c.arc(0, 0, drone.radius, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = drone.kind === 'armored' ? '#F97316' : '#38BDF8';
      c.lineWidth = 2.5;
      c.stroke();

      // Glowing scanner eye
      c.fillStyle = '#EF4444';
      c.beginPath();
      c.arc(-6, 0, 5.5, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#FFFFFF';
      c.beginPath();
      c.arc(-7.5, -1.5, 2, 0, Math.PI * 2);
      c.fill();

      // HP indicator bar for armored drone
      if (drone.maxHp > 1) {
        c.fillStyle = '#161210';
        c.fillRect(-16, -drone.radius - 10, 32, 5);
        c.fillStyle = '#F5B700';
        c.fillRect(
          -15,
          -drone.radius - 9,
          30 * (drone.hp / drone.maxHp),
          3,
        );
      }

      c.restore();
    };

    const drawPowerUp = (c: CanvasRenderingContext2D, item: PowerUpItem) => {
      c.save();
      c.translate(item.x, item.y);
      const isShield = item.kind === 'shield';
      const primary = isShield ? '#38BDF8' : '#F5B700';

      c.fillStyle = isShield
        ? 'rgba(56, 189, 248, 0.24)'
        : 'rgba(245, 183, 0, 0.24)';
      c.beginPath();
      c.arc(0, 0, item.radius + 6, 0, Math.PI * 2);
      c.fill();

      c.fillStyle = '#231C18';
      c.strokeStyle = primary;
      c.lineWidth = 2.5;
      c.beginPath();
      c.arc(0, 0, item.radius, 0, Math.PI * 2);
      c.fill();
      c.stroke();

      c.fillStyle = primary;
      c.font = '800 13px "Barlow Condensed", Outfit, sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(isShield ? 'SHD' : '2X', 0, 1);
      c.restore();
    };

    const drawSkyCoin = (
      c: CanvasRenderingContext2D,
      coin: SkyCoinItem,
      feverActive: boolean,
    ) => {
      c.save();
      c.translate(coin.x, coin.y);
      const scaleX = 0.65 + Math.abs(Math.cos(coin.phase * 1.4)) * 0.35;

      // Outer golden halo
      c.fillStyle = feverActive
        ? 'rgba(255, 210, 76, 0.38)'
        : 'rgba(245, 183, 0, 0.22)';
      c.beginPath();
      c.arc(0, 0, coin.radius + 5, 0, Math.PI * 2);
      c.fill();

      c.scale(scaleX, 1);
      c.fillStyle = '#F5B700';
      c.strokeStyle = '#FFF3B0';
      c.lineWidth = 2;
      c.beginPath();
      c.arc(0, 0, coin.radius, 0, Math.PI * 2);
      c.fill();
      c.stroke();

      c.fillStyle = '#78350F';
      c.font = '800 11px "Bricolage Grotesque", sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText('★', 0, 1);
      c.restore();
    };

    const drawBirdTrail = (
      c: CanvasRenderingContext2D,
      bird: BirdState,
      ambientTime: number,
      isStaticPreview: boolean,
    ) => {
      const trailDef = getBirdTrailDef(equippedTrailRef.current);
      const colors = trailDef.colors;
      const sim = simRef.current;

      // Build ordered tail polyline (newest -> oldest) without allocating arrays per segment
      const ptsX: number[] = [];
      const ptsY: number[] = [];

      if (isStaticPreview) {
        const count = 16;
        for (let i = 0; i < count; i += 1) {
          const t = i / (count - 1);
          ptsX.push(bird.x - bird.radius * 0.65 - t * 118);
          ptsY.push(
            bird.y + Math.sin(ambientTime * 6 - t * 5.2) * (6 + t * 10),
          );
        }
      } else {
        ptsX.push(bird.x - bird.radius * 0.55);
        ptsY.push(bird.y);
        for (let i = 0; i < MAX_TRAIL_POINTS; i += 1) {
          const idx =
            (sim.trailHead - 1 - i + MAX_TRAIL_POINTS) % MAX_TRAIL_POINTS;
          const pt = sim.trailPoints[idx];
          if (!pt.active) break;
          ptsX.push(pt.x);
          ptsY.push(pt.y);
        }
      }

      if (ptsX.length < 2) return;

      c.save();
      c.lineCap = 'round';
      c.lineJoin = 'round';

      if (trailDef.particleKind === 'rainbow') {
        // Multi-band prismatic sky rainbow tail
        const bandCount = colors.length;
        for (let b = 0; b < bandCount; b += 1) {
          const bandOffset = (b - (bandCount - 1) / 2) * 3.6;
          c.strokeStyle = colors[b];
          c.globalAlpha = 0.84;
          c.lineWidth = 4.2;
          c.beginPath();
          for (let i = 0; i < ptsX.length; i += 1) {
            const taper = 1 - i / ptsX.length;
            const py = ptsY[i] + bandOffset * (0.45 + taper * 0.75);
            if (i === 0) c.moveTo(ptsX[i], py);
            else c.lineTo(ptsX[i], py);
          }
          c.stroke();
        }
      } else if (trailDef.particleKind === 'fire') {
        // Flickering multi-layer Fire Blaze tail
        for (let i = 0; i < ptsX.length - 1; i += 1) {
          const t = 1 - i / (ptsX.length - 1);
          const flicker = Math.sin(ambientTime * 28 + i * 1.9) * 3.2 * t;
          c.globalAlpha = t * 0.85;
          c.strokeStyle = colors[0];
          c.lineWidth = Math.max(2, t * 24);
          c.beginPath();
          c.moveTo(ptsX[i], ptsY[i] + flicker * 0.5);
          c.lineTo(ptsX[i + 1], ptsY[i + 1] + flicker);
          c.stroke();

          c.strokeStyle = colors[1];
          c.lineWidth = Math.max(1.5, t * 15);
          c.stroke();

          c.strokeStyle = colors[2];
          c.lineWidth = Math.max(1, t * 7.5);
          c.stroke();
        }
      } else if (trailDef.particleKind === 'water') {
        // Flowing aqua wave ribbon + bright water crest
        for (let i = 0; i < ptsX.length - 1; i += 1) {
          const t = 1 - i / (ptsX.length - 1);
          const wave = Math.sin(ambientTime * 14 + i * 0.8) * 4 * (1 - t * 0.4);
          c.globalAlpha = t * 0.82;
          c.strokeStyle = colors[0];
          c.lineWidth = Math.max(2, t * 22);
          c.beginPath();
          c.moveTo(ptsX[i], ptsY[i] + wave * 0.4);
          c.lineTo(ptsX[i + 1], ptsY[i + 1] + wave);
          c.stroke();

          c.strokeStyle = colors[1];
          c.lineWidth = Math.max(1.5, t * 13);
          c.stroke();

          c.strokeStyle = colors[3] || '#E0F2FE';
          c.lineWidth = Math.max(1, t * 4.5);
          c.stroke();
        }
      } else {
        // Luminous tapered color ribbon (Gold, Emerald, Crimson, Violet, Sakura, Classic Breeze)
        for (let i = 0; i < ptsX.length - 1; i += 1) {
          const t = 1 - i / (ptsX.length - 1);
          const colIdx = Math.min(
            colors.length - 1,
            Math.floor((1 - t) * colors.length),
          );
          c.globalAlpha = t * (trailDef.id === 'classic' ? 0.45 : 0.82);
          c.strokeStyle = colors[colIdx];
          c.lineWidth = Math.max(
            1.5,
            t * (trailDef.id === 'classic' ? 14 : 20),
          );
          c.beginPath();
          c.moveTo(ptsX[i], ptsY[i]);
          c.lineTo(ptsX[i + 1], ptsY[i + 1]);
          c.stroke();

          if (trailDef.id !== 'classic') {
            c.globalAlpha = t * 0.72;
            c.strokeStyle = colors[colors.length - 1];
            c.lineWidth = Math.max(1, t * 6.5);
            c.stroke();
          }
        }
      }

      c.restore();
    };

    const drawBird = (
      c: CanvasRenderingContext2D,
      bird: BirdState,
      flash: number,
      showReadyRing: boolean,
      ambientTime: number,
    ) => {
      const skin = getBirdSkinDef(equippedSkinRef.current);
      const prismHue = Math.floor((ambientTime * 140) % 360);
      const activeRingPrimary =
        skin.crestStyle === 'prism'
          ? `hsl(${prismHue}, 95%, 60%)`
          : skin.ringPrimary;
      const activeRingSecondary =
        skin.crestStyle === 'prism'
          ? `hsl(${(prismHue + 120) % 360}, 95%, 65%)`
          : skin.ringSecondary;
      const activeWingRear =
        skin.crestStyle === 'prism'
          ? `hsl(${(prismHue + 40) % 360}, 92%, 58%)`
          : skin.wingRear;

      c.save();
      c.translate(bird.x, bird.y);

      // Soft skin aura glow
      c.save();
      c.fillStyle = skin.accentGlow;
      c.globalAlpha = 0.25;
      c.beginPath();
      c.arc(0, 0, bird.radius + 7, 0, Math.PI * 2);
      c.fill();
      c.restore();

      // Pulsing tap-face ring during Ready hover state
      if (showReadyRing) {
        const pulse = 1 + Math.sin(ambientTime * 5) * 0.08;
        c.save();
        c.strokeStyle = 'rgba(56, 189, 248, 0.72)';
        c.lineWidth = 2.5;
        c.setLineDash([6, 5]);
        c.beginPath();
        c.arc(0, 0, (bird.radius + 13) * pulse, 0, Math.PI * 2);
        c.stroke();
        c.restore();
      }

      // Active Shield energy dome
      if (bird.shieldTimer > 0) {
        c.save();
        c.strokeStyle = '#38BDF8';
        c.fillStyle = 'rgba(56, 189, 248, 0.16)';
        c.lineWidth = 3;
        c.beginPath();
        c.arc(0, 0, bird.radius + 9, 0, Math.PI * 2);
        c.fill();
        c.stroke();
        c.restore();
      }

      // Active 2x Golden aura
      if (bird.doubleScoreTimer > 0) {
        c.save();
        c.strokeStyle = '#FFD24C';
        c.lineWidth = 2;
        c.setLineDash([4, 4]);
        c.beginPath();
        c.arc(0, 0, bird.radius + 14, 0, Math.PI * 2);
        c.stroke();
        c.restore();
      }

      c.rotate(bird.rotation);
      c.scale(bird.scaleX, bird.scaleY);

      const r = bird.radius;
      const wingSwing = Math.sin(bird.wingPhase) * 7;

      // Drop shadow
      c.save();
      c.fillStyle = 'rgba(5, 11, 24, 0.4)';
      c.beginPath();
      c.ellipse(0, r + 4, r * 0.75, 5, 0, 0, Math.PI * 2);
      c.fill();
      c.restore();

      // Rear styled skin wing
      c.save();
      c.translate(-r * 0.55, 2);
      c.rotate(-0.35 + wingSwing * 0.05);
      c.fillStyle = activeWingRear;
      c.strokeStyle = '#161210';
      c.lineWidth = 2;
      c.beginPath();
      c.ellipse(-8, 0, 15, 8, -0.25, 0, Math.PI * 2);
      c.fill();
      c.stroke();
      c.restore();

      // Top Skin Crest / Crown Accent
      if (skin.crestStyle !== 'none') {
        c.save();
        c.lineWidth = 1.6;
        c.strokeStyle = '#161210';
        if (skin.crestStyle === 'flame') {
          c.fillStyle = '#F97316';
          c.beginPath();
          c.moveTo(-7, -r + 2);
          c.lineTo(-1, -r - 13);
          c.lineTo(4, -r - 3);
          c.lineTo(9, -r - 11);
          c.lineTo(11, -r + 3);
          c.closePath();
          c.fill();
          c.stroke();
        } else if (skin.crestStyle === 'wave') {
          c.fillStyle = skin.ringPrimary;
          c.beginPath();
          c.moveTo(-10, -r + 2);
          c.quadraticCurveTo(0, -r - 14, 12, -r + 1);
          c.quadraticCurveTo(2, -r - 4, -10, -r + 2);
          c.fill();
          c.stroke();
        } else if (skin.crestStyle === 'volt') {
          c.fillStyle = '#22D3EE';
          c.beginPath();
          c.moveTo(-4, -r + 2);
          c.lineTo(4, -r - 14);
          c.lineTo(2, -r - 4);
          c.lineTo(10, -r - 6);
          c.lineTo(-1, -r + 4);
          c.closePath();
          c.fill();
          c.stroke();
        } else {
          // Crown or Prism crown
          c.fillStyle = skin.crestStyle === 'prism' ? activeRingPrimary : '#F5B700';
          c.beginPath();
          c.moveTo(-10, -r + 2);
          c.lineTo(-8, -r - 9);
          c.lineTo(0, -r - 3);
          c.lineTo(8, -r - 9);
          c.lineTo(10, -r + 2);
          c.closePath();
          c.fill();
          c.stroke();
        }
        c.restore();
      }

      // Circular clipped face avatar (unmodified natural photo)
      c.save();
      c.beginPath();
      c.arc(0, 0, r, 0, Math.PI * 2);
      c.closePath();
      c.fillStyle = '#122340';
      c.fill();
      c.clip();

      const avatar = avatarImgRef.current;
      if (avatar && avatar.naturalWidth > 0 && avatar.naturalHeight > 0) {
        const minSide = Math.min(avatar.naturalWidth, avatar.naturalHeight);
        const sx = (avatar.naturalWidth - minSide) / 2;
        const sy = (avatar.naturalHeight - minSide) / 2;
        c.drawImage(avatar, sx, sy, minSide, minSide, -r, -r, r * 2, r * 2);
      } else {
        c.fillStyle = '#F5B700';
        c.fillRect(-r, -r, r * 2, r * 2);
        c.fillStyle = '#231C18';
        c.beginPath();
        c.arc(6, -5, 4, 0, Math.PI * 2);
        c.fill();
      }
      c.restore();

      // Skin primary + secondary outer frame rings
      c.beginPath();
      c.arc(0, 0, r, 0, Math.PI * 2);
      c.strokeStyle = activeRingPrimary;
      c.lineWidth = 3.6;
      c.stroke();

      c.beginPath();
      c.arc(0, 0, r + 2.5, 0, Math.PI * 2);
      c.strokeStyle = activeRingSecondary;
      c.lineWidth = 1.7;
      c.stroke();

      // Forward skin wing fin
      c.save();
      c.translate(-r * 0.45, 7);
      c.rotate(0.2 + wingSwing * 0.07);
      c.fillStyle = skin.wingFront;
      c.strokeStyle = '#161210';
      c.lineWidth = 1.8;
      c.beginPath();
      c.ellipse(-4, 0, 11.5, 5.8, -0.15, 0, Math.PI * 2);
      c.fill();
      c.stroke();
      c.restore();

      if (flash > 0.01) {
        c.save();
        c.globalAlpha = Math.min(0.85, flash);
        c.fillStyle = '#FFFFFF';
        c.beginPath();
        c.arc(0, 0, r + 2, 0, Math.PI * 2);
        c.fill();
        c.restore();
      }

      c.restore();
    };

    let rafRunning = false;
    const scheduleTick = () => {
      if (rafRunning) return;
      rafRunning = true;
      lastTs = performance.now();
      rafId = window.requestAnimationFrame(tick);
    };
    wakeLoopRef.current = scheduleTick;

    const handleCrash = () => {
      const sim = simRef.current;
      // Shield absorbs one non-ground collision!
      if (sim.bird.shieldTimer > 0 && sim.invulnTimer <= 0) {
        sim.bird.shieldTimer = 0;
        sim.invulnTimer = 1.1;
        sim.bird.vy = -280;
        sim.shakeTrauma = 0.55;
        audioEngine.playPowerUp();
        spawnPopup(sim.bird.x, sim.bird.y - 36, 'SHIELD SAVED!', '#38BDF8');
        spawnParticles(sim.bird.x, sim.bird.y, 18, {
          colors: ['#38BDF8', '#FFFFFF'],
          speedMin: 80,
          speedMax: 240,
          sizeMin: 3,
          sizeMax: 6,
          lifeMin: 0.25,
          lifeMax: 0.55,
          gravity: 160,
          shape: 'spark',
        });
        return;
      }

      sim.phase = 'dying';
      sim.hitstopTimer = 0.055;
      sim.deathTimer = 0.45;
      sim.shakeTrauma = 1;
      sim.flashAlpha = 0.85;
      sim.bird.vy = -210;
      audioEngine.stopMusic();
      audioEngine.playCollision();

      // Emit cinematic game_over dialogue unless player just broke their personal best
      // (App.tsx triggers higher-priority new_record / personal_best on run completion)
      if (!(bestScoreRef.current > 0 && sim.score > bestScoreRef.current)) {
        cinematicVoiceEngine.triggerEvent('game_over');
      }

      spawnParticles(sim.bird.x, sim.bird.y, 26, {
        colors: ['#F5B700', '#FFFFFF', '#F97316', '#38BDF8'],
        speedMin: 90,
        speedMax: 310,
        sizeMin: 3.5,
        sizeMax: 7.5,
        lifeMin: 0.35,
        lifeMax: 0.72,
        gravity: 480,
        shape: 'spark',
      });
    };

    const tick = (now: number) => {
      rafRunning = false;
      const curScreen = screenRef.current;
      const isStaticModalScreen =
        curScreen !== 'playing' && curScreen !== 'welcome';

      // Draw once behind static menus/modals and sleep completely (0% idle CPU)
      if (isStaticModalScreen && !needsStaticRedrawRef.current) {
        return;
      }

      if (
        curScreen === 'welcome' &&
        !needsStaticRedrawRef.current &&
        now - lastAmbientDraw < 33
      ) {
        scheduleTick();
        return;
      }

      const rawDt = Math.max(0, (now - lastTs) / 1000);
      lastTs = now;
      if (curScreen === 'welcome') lastAmbientDraw = now;
      needsStaticRedrawRef.current = false;
      const dt = Math.min(rawDt, 0.05);

      const sim = simRef.current;
      const cfg = getSagaLevelConfig(sagaLevelRef.current);
      const mode = gameModeRef.current;
      const isGameplayScreen =
        curScreen === 'playing' ||
        curScreen === 'paused' ||
        curScreen === 'gameover';
      const isAmbient = !isGameplayScreen;

      if (isAmbient && curScreen === 'welcome') {
        sim.ambientTime += dt;
        const speedMult = settingsRef.current.reducedMotion ? 0.25 : 1;
        sim.bgScroll += 38 * dt * speedMult;
        sim.groundScroll += 65 * dt * speedMult;
      } else if (curScreen === 'playing') {
        if (sim.hitstopTimer > 0) {
          sim.hitstopTimer = Math.max(0, sim.hitstopTimer - dt);
        } else if (sim.phase === 'ready') {
          sim.ambientTime += dt;
          sim.bgScroll += 55 * dt;
          sim.groundScroll += cfg.pipeSpeed * 0.45 * dt;
          const baseHoverY = (sim.height - WORLD_GROUND_HEIGHT) * 0.44;
          sim.bird.y = baseHoverY + Math.sin(sim.ambientTime * 4.2) * 11;
          sim.bird.rotation = Math.sin(sim.ambientTime * 4.2) * 0.08;
          sim.bird.wingPhase += dt * 10;
        } else if (sim.phase === 'flying') {
          sim.flightTimeSeconds += dt;
          sim.fireCooldown = Math.max(0, sim.fireCooldown - dt);
          sim.invulnTimer = Math.max(0, sim.invulnTimer - dt);
          sim.magnetTimer = Math.max(0, sim.magnetTimer - dt);
          if (sim.feverTimer > 0) {
            sim.feverTimer = Math.max(0, sim.feverTimer - dt);
            if (sim.feverTimer === 0 && sim.precisionStreak >= 3) {
              sim.precisionStreak = 0;
            }
          }

          // Quiz Think-Time Slow-Motion: gently slows world & bird together when question pops & answers draw near
          const slowInfo = computeQuizSlowMoTarget(
            mode,
            sim.bird.x,
            sim.bird.radius,
            sim.pipes,
            sim.width,
          );
          sim.quizTimeScale = stepTimeScale(
            sim.quizTimeScale,
            slowInfo.targetScale,
            dt,
          );
          const simDt = dt * sim.quizTimeScale;
          if (slowInfo.stage !== sim.lastQuizSlowMoStage) {
            sim.lastQuizSlowMoStage = slowInfo.stage;
            setQuizSlowMoStage(slowInfo.stage);
          }

          // Progressive obstacle speed increase as score climbs
          const progressiveSpeedMult = 1 + Math.min(0.28, sim.score * 0.008);
          sim.bgScroll += cfg.pipeSpeed * progressiveSpeedMult * 0.35 * simDt;
          sim.groundScroll += cfg.pipeSpeed * progressiveSpeedMult * simDt;

          sim.bird = stepBirdPhysics(sim.bird, cfg, simDt);

          // Update zero-GC elemental bird tail points & emit themed tail particles
          const trailShiftX = cfg.pipeSpeed * progressiveSpeedMult * simDt;
          for (let i = 0; i < MAX_TRAIL_POINTS; i += 1) {
            const tp = sim.trailPoints[i];
            if (!tp.active) continue;
            tp.x -= trailShiftX;
            tp.age += simDt;
            if (tp.age > 0.65 || tp.x < -60) {
              tp.active = false;
            }
          }
          sim.trailSampleTimer -= simDt;
          if (sim.trailSampleTimer <= 0) {
            sim.trailSampleTimer = 0.02;
            const slot = sim.trailPoints[sim.trailHead];
            slot.active = true;
            slot.x = sim.bird.x - sim.bird.radius * 0.58;
            slot.y = sim.bird.y + (Math.random() - 0.5) * 3;
            slot.age = 0;
            sim.trailHead = (sim.trailHead + 1) % MAX_TRAIL_POINTS;
          }
          sim.trailParticleTimer -= simDt;
          if (sim.trailParticleTimer <= 0 && !settingsRef.current.reducedMotion) {
            const activeTrail = getBirdTrailDef(equippedTrailRef.current);
            sim.trailParticleTimer = activeTrail.id === 'classic' ? 0.14 : 0.045;
            spawnParticles(
              sim.bird.x - sim.bird.radius * 0.85,
              sim.bird.y + (Math.random() - 0.5) * 10,
              activeTrail.id === 'classic' ? 1 : 2,
              {
                colors: activeTrail.colors,
                speedMin: 40,
                speedMax: 115,
                sizeMin: activeTrail.particleKind === 'fire' ? 3 : 2.5,
                sizeMax: activeTrail.particleKind === 'fire' ? 6.2 : 5,
                lifeMin: 0.22,
                lifeMax: 0.44,
                gravity:
                  activeTrail.particleKind === 'fire'
                    ? -120
                    : activeTrail.particleKind === 'water'
                      ? 210
                      : 20,
                shape:
                  activeTrail.particleKind === 'sparkle' ||
                  activeTrail.particleKind === 'rainbow'
                    ? 'spark'
                    : activeTrail.particleKind === 'petal'
                      ? 'confetti'
                      : 'circle',
                angleMin: Math.PI * 0.72,
                angleMax: Math.PI * 1.28,
              },
            );
          }

          const obsResult = stepObstacles(
            sim.pipes,
            cfg,
            sim.bird.x,
            simDt,
            sim.height,
            WORLD_GROUND_HEIGHT,
            progressiveSpeedMult,
          );
          sim.pipes = obsResult.pipes;

          // Spawn next obstacle ahead
          const lastPipe = sim.pipes[sim.pipes.length - 1];
          const spacing =
            mode === 'quiz' ? Math.max(cfg.pipeSpacing, 355) : cfg.pipeSpacing;
          if (!lastPipe || lastPipe.x < sim.width + 140) {
            const nextX = lastPipe ? lastPipe.x + spacing : sim.width + 120;
            sim.pipes.push(createNextPipe(nextX));
          }

          // Advance & collect floating Sky Coins (with optional Magnet pull!)
          for (let i = sim.skyCoins.length - 1; i >= 0; i -= 1) {
            const coin = sim.skyCoins[i];
            coin.x -= cfg.pipeSpeed * progressiveSpeedMult * simDt;
            coin.phase += simDt * 4.5;
            coin.y = coin.baseY + Math.sin(coin.phase) * 10;

            if (sim.magnetTimer > 0) {
              const dx = sim.bird.x - coin.x;
              const dy = sim.bird.y - coin.y;
              const dist = Math.hypot(dx, dy);
              if (dist > 1 && dist < 245) {
                const pull = 460 * simDt;
                coin.x += (dx / dist) * pull;
                coin.baseY += (dy / dist) * pull;
                coin.y = coin.baseY;
              }
            }

            if (
              !coin.collected &&
              circlesIntersect(
                sim.bird.x,
                sim.bird.y,
                sim.bird.radius + 4,
                coin.x,
                coin.y,
                coin.radius + 4,
              )
            ) {
              coin.collected = true;
              const coinGain = sim.feverTimer > 0 ? 4 : 2;
              sim.collectedRunCoins += coinGain;
              setHudRunCoins(sim.collectedRunCoins);
              audioEngine.playPowerUp();
              spawnPopup(
                coin.x,
                coin.y - 18,
                sim.feverTimer > 0 ? `+${coinGain} FEVER!` : `+${coinGain} COINS`,
                '#FFD24C',
              );
              spawnParticles(coin.x, coin.y, 8, {
                colors: ['#FFD24C', '#F5B700', '#FFFFFF'],
                speedMin: 60,
                speedMax: 165,
                sizeMin: 2.5,
                sizeMax: 5,
                lifeMin: 0.24,
                lifeMax: 0.45,
                gravity: 110,
                shape: 'spark',
              });
              sim.skyCoins.splice(i, 1);
              continue;
            }
            if (coin.x < -50) {
              sim.skyCoins.splice(i, 1);
            }
          }

          // Update active Quiz question banner when approaching a Quiz Gate
          if (mode === 'quiz') {
            const upcomingQuiz = sim.pipes.find(
              (p) => p.quizQuestion && !p.passed && p.x < sim.width + 90,
            );
            const nextPromptId = upcomingQuiz?.quizQuestion?.id || '';
            if (nextPromptId !== sim.lastQuizPromptId) {
              sim.lastQuizPromptId = nextPromptId;
              setActiveQuizQuestion(upcomingQuiz?.quizQuestion || null);
            }
          }

          // Near-obstacle warning when approaching a solid pipe lip closely
          for (let i = 0; i < sim.pipes.length; i += 1) {
            const p = sim.pipes[i];
            if (p.passed || p.quizQuestion || p.id === sim.warnedPipeId) continue;
            const dx = p.x - (sim.bird.x + sim.bird.radius);
            if (dx > 14 && dx < 105) {
              const topEdge = p.gapY - p.gapHeight / 2;
              const botEdge = p.gapY + p.gapHeight / 2;
              const birdTop = sim.bird.y - sim.bird.radius;
              const birdBot = sim.bird.y + sim.bird.radius;
              if (birdTop < topEdge + 16 || birdBot > botEdge - 16) {
                sim.warnedPipeId = p.id;
                cinematicVoiceEngine.triggerEvent('near_obstacle', {
                  dedupeKey: `near_obstacle:${p.id}`,
                });
              }
              break;
            }
          }

          // Evaluate scored pipes, Center-Gap Fever Streaks, Near-Miss Coins & Quiz Gates
          if (obsResult.scoredPipes.length > 0) {
            for (const sp of obsResult.scoredPipes) {
              if (sp.quizQuestion) {
                const res = evaluateQuizGateChoice(
                  sim.bird.y,
                  sim.height,
                  sp.quizQuestion.correct,
                );
                if (res.isCorrect) {
                  sim.quizCorrect += 1;
                  audioEngine.playPowerUp();
                  addPoints(3, '+3 QUIZ!', '#38BDF8');
                  cinematicVoiceEngine.triggerEvent('quiz_correct');
                  spawnParticles(sim.bird.x, sim.bird.y, 16, {
                    colors: ['#38BDF8', '#F5B700', '#FFFFFF'],
                    speedMin: 80,
                    speedMax: 220,
                    sizeMin: 3,
                    sizeMax: 6.5,
                    lifeMin: 0.32,
                    lifeMax: 0.6,
                    gravity: 160,
                    shape: 'confetti',
                  });
                } else {
                  sim.quizWrong += 1;
                  audioEngine.playQuizWrong();
                  spawnPopup(sim.bird.x, sim.bird.y - 36, 'WRONG!', '#F87171');
                  cinematicVoiceEngine.triggerEvent('quiz_wrong');
                }
              } else {
                sim.obstaclesCleared += 1;
                audioEngine.playScore();

                // Detect center-gap bullseye streak for Sky Fever + razor-thin near miss bonus
                const topClear =
                  sim.bird.y - sim.bird.radius - (sp.gapY - sp.gapHeight / 2);
                const botClear =
                  sp.gapY + sp.gapHeight / 2 - (sim.bird.y + sim.bird.radius);
                const minClearance = Math.min(topClear, botClear);
                const centerOffset = Math.abs(sim.bird.y - sp.gapY);

                if (centerOffset <= sp.gapHeight * 0.24) {
                  sim.precisionStreak += 1;
                  sim.maxFeverStreak = Math.max(
                    sim.maxFeverStreak,
                    sim.precisionStreak,
                  );
                  if (sim.precisionStreak === 3) {
                    sim.feverTimer = 6.5;
                    audioEngine.playPowerUp();
                    spawnPopup(
                      sim.bird.x,
                      sim.bird.y - 54,
                      'SKY FEVER! 2X COINS',
                      '#38BDF8',
                    );
                  } else if (sim.precisionStreak > 3) {
                    sim.feverTimer = 6.5;
                  }
                } else if (sim.feverTimer <= 0) {
                  sim.precisionStreak = 0;
                }

                addPoints(1);

                if (minClearance >= 0 && minClearance < 20) {
                  sim.nearMissCount += 1;
                  sim.collectedRunCoins += 2;
                  setHudRunCoins(sim.collectedRunCoins);
                  spawnPopup(
                    sim.bird.x - 10,
                    sim.bird.y + 34,
                    'CLOSE CALL +2¢',
                    '#38BDF8',
                  );
                  cinematicVoiceEngine.triggerEvent('near_miss', {
                    dedupeKey: `near_miss:${sp.id}`,
                  });
                }

                spawnParticles(sim.bird.x, sim.bird.y, 10, {
                  colors: ['#F5B700', '#FFD24C', '#FFFFFF'],
                  speedMin: 70,
                  speedMax: 190,
                  sizeMin: 3,
                  sizeMax: 6,
                  lifeMin: 0.28,
                  lifeMax: 0.52,
                  gravity: 120,
                  shape: 'spark',
                });
              }
            }
          }

          // ACTION BLASTER MODE: Drones, Plasma Bolts, Power-Ups
          if (mode === 'action') {
            sim.droneSpawnTimer -= dt;
            if (sim.droneSpawnTimer <= 0) {
              sim.droneSpawnTimer = Math.max(
                1.05,
                2.25 - difficultyRef.current.length * 0.08 - sim.score * 0.015,
              );
              const playableH = sim.height - WORLD_GROUND_HEIGHT;
              const isArmored = sim.score >= 8 && Math.random() < 0.35;
              const baseY = 90 + Math.random() * Math.max(120, playableH - 180);
              sim.drones.push({
                id: sim.nextDroneId++,
                x: sim.width + 40,
                y: baseY,
                baseY,
                radius: isArmored ? 23 : 18,
                hp: isArmored ? 2 : 1,
                maxHp: isArmored ? 2 : 1,
                speed: cfg.pipeSpeed * 1.15,
                phase: Math.random() * Math.PI * 2,
                hitFlash: 0,
                kind: isArmored ? 'armored' : 'scout',
              });
            }

            sim.powerUpSpawnTimer -= dt;
            if (sim.powerUpSpawnTimer <= 0) {
              sim.powerUpSpawnTimer = 8.5 + Math.random() * 4;
              const playableH = sim.height - WORLD_GROUND_HEIGHT;
              sim.powerUps.push({
                id: sim.nextPowerUpId++,
                x: sim.width + 36,
                y: 110 + Math.random() * Math.max(100, playableH - 220),
                radius: 17,
                kind: Math.random() < 0.52 ? 'shield' : 'double',
                phase: 0,
                collected: false,
              });
            }

            // Advance bolts
            for (let i = 0; i < MAX_BOLTS; i += 1) {
              const b = sim.bolts[i];
              if (!b.active) continue;
              b.x += b.vx * dt;
              if (b.x > sim.width + 40) b.active = false;
            }

            // Advance drones
            for (let i = sim.drones.length - 1; i >= 0; i -= 1) {
              const d = sim.drones[i];
              d.x -= d.speed * dt;
              d.phase += dt * 3.6;
              d.y = d.baseY + Math.sin(d.phase) * 26;
              d.hitFlash = Math.max(0, d.hitFlash - dt * 5);
              if (d.x < -60) {
                sim.drones.splice(i, 1);
              }
            }

            // Resolve bolt-vs-drone hits
            const hitResult = resolveBoltHits(sim.bolts, sim.drones);
            if (hitResult.defeatedIds.length > 0) {
              for (const did of hitResult.defeatedIds) {
                const idx = sim.drones.findIndex((d) => d.id === did);
                if (idx >= 0) {
                  const deadDrone = sim.drones[idx];
                  sim.drones.splice(idx, 1);
                  sim.enemiesDefeated += 1;
                  audioEngine.playExplosion();
                  addPoints(2, '+2 DRONE!', '#38BDF8');
                  if (sim.enemiesDefeated % 2 === 1) {
                    cinematicVoiceEngine.triggerEvent('drone_kill');
                  }
                  spawnParticles(deadDrone.x, deadDrone.y, 18, {
                    colors: ['#38BDF8', '#F97316', '#F5B700', '#FFFFFF'],
                    speedMin: 80,
                    speedMax: 250,
                    sizeMin: 3,
                    sizeMax: 7,
                    lifeMin: 0.28,
                    lifeMax: 0.58,
                    gravity: 200,
                    shape: 'spark',
                  });
                }
              }
            }

            // Advance & collect power-ups
            for (let i = sim.powerUps.length - 1; i >= 0; i -= 1) {
              const item = sim.powerUps[i];
              item.x -= cfg.pipeSpeed * 0.92 * dt;
              item.phase += dt * 4;
              item.y += Math.sin(item.phase) * 28 * dt;
              if (
                !item.collected &&
                circlesIntersect(
                  sim.bird.x,
                  sim.bird.y,
                  sim.bird.radius,
                  item.x,
                  item.y,
                  item.radius + 4,
                )
              ) {
                item.collected = true;
                audioEngine.playPowerUp();
                if (item.kind === 'shield') {
                  sim.bird.shieldTimer = 8;
                  spawnPopup(item.x, item.y - 20, 'SHIELD ON!', '#38BDF8');
                } else {
                  sim.bird.doubleScoreTimer = 8;
                  spawnPopup(item.x, item.y - 20, '2X SCORE!', '#F5B700');
                }
                sim.powerUps.splice(i, 1);
                continue;
              }
              if (item.x < -50) sim.powerUps.splice(i, 1);
            }

            // Drone collision with player
            if (sim.invulnTimer <= 0) {
              for (let i = 0; i < sim.drones.length; i += 1) {
                const d = sim.drones[i];
                if (
                  circlesIntersect(
                    sim.bird.x,
                    sim.bird.y,
                    sim.bird.radius - 4,
                    d.x,
                    d.y,
                    d.radius - 2,
                  )
                ) {
                  sim.drones.splice(i, 1);
                  handleCrash();
                  break;
                }
              }
            }
          }

          // Sync discrete power-up / booster / fever HUD only when changed
          const hudKey = `${sim.bird.shieldTimer > 0 ? 1 : 0}-${sim.bird.doubleScoreTimer > 0 ? 1 : 0}-${sim.magnetTimer > 0 ? 1 : 0}-${sim.doubleCoinsActive ? 1 : 0}-${sim.feverTimer > 0 ? 1 : 0}-${sim.precisionStreak}-${sim.enemiesDefeated}`;
          if (hudKey !== sim.lastPowerUpHudKey) {
            sim.lastPowerUpHudKey = hudKey;
            setHudPowerUps({
              shield: sim.bird.shieldTimer > 0,
              doubleScore: sim.bird.doubleScoreTimer > 0,
              magnet: sim.magnetTimer > 0,
              doubleCoins: sim.doubleCoinsActive,
              fever: sim.feverTimer > 0,
              streak: sim.precisionStreak,
              dronesDefeated: sim.enemiesDefeated,
            });
          }

          // World pipe / ground collision check
          if (sim.phase === 'flying') {
            const hit = checkWorldCollision(sim.bird, sim.pipes, sim.height);
            if (hit === 'ground') {
              sim.bird.shieldTimer = 0; // Ground is always fatal
              handleCrash();
            } else if (hit === 'pipe' && sim.invulnTimer <= 0) {
              handleCrash();
            }
          }
        } else if (sim.phase === 'dying') {
          sim.deathTimer -= dt;
          const floorY = sim.height - WORLD_GROUND_HEIGHT - sim.bird.radius;
          sim.bird.vy = Math.min(sim.bird.vy + 1400 * dt, 700);
          sim.bird.y = Math.min(floorY, sim.bird.y + sim.bird.vy * dt);
          sim.bird.rotation = Math.min(1.45, sim.bird.rotation + 4.5 * dt);

          if (sim.deathTimer <= 0) {
            sim.phase = 'dead';
            const durationSeconds = Math.max(
              1,
              Math.round(sim.flightTimeSeconds),
            );
            callbacksRef.current.onRunComplete({
              score: sim.score,
              durationSeconds,
              obstaclesCleared: sim.obstaclesCleared,
              enemiesDefeated: sim.enemiesDefeated,
              quizCorrect: sim.quizCorrect,
              quizWrong: sim.quizWrong,
              collectedRunCoins: sim.collectedRunCoins,
              maxFeverStreak: sim.maxFeverStreak,
              nearMissCount: sim.nearMissCount,
            });
          }
        }
      }

      // Decay FX outside pause
      if (curScreen !== 'paused') {
        sim.shakeTrauma = Math.max(0, sim.shakeTrauma - dt * 2.4);
        sim.flashAlpha = Math.max(0, sim.flashAlpha - dt * 4.2);

        for (let i = 0; i < MAX_PARTICLES; i += 1) {
          const p = sim.particles[i];
          if (!p.active) continue;
          p.life -= dt;
          if (p.life <= 0) {
            p.active = false;
            continue;
          }
          p.vy += p.gravity * dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.rotation += p.vr * dt;
        }

        for (let i = 0; i < MAX_POPUPS; i += 1) {
          const pop = sim.popups[i];
          if (!pop.active) continue;
          pop.life -= dt;
          if (pop.life <= 0) {
            pop.active = false;
            continue;
          }
          pop.y -= 52 * dt;
        }
      }

      // --- RENDER ---
      ctx.save();
      if (sim.shakeTrauma > 0 && !settingsRef.current.reducedMotion) {
        const mag = sim.shakeTrauma * sim.shakeTrauma * 11;
        ctx.translate(
          (Math.random() - 0.5) * 2 * mag,
          (Math.random() - 0.5) * 2 * mag,
        );
      }

      drawCampusBackdrop(ctx, sim.width, sim.height, sim.bgScroll, isAmbient);

      if (isAmbient) {
        if (curScreen === 'welcome') {
          const previewBird: BirdState = {
            x: sim.width > 760 ? sim.width * 0.8 : sim.width * 0.82,
            y:
              sim.height * 0.3 +
              Math.sin(sim.ambientTime * 2.6) *
                (settingsRef.current.reducedMotion ? 4 : 15),
            vy: 0,
            radius: sim.width < 520 ? 24 : 32,
            rotation: Math.sin(sim.ambientTime * 2.6) * 0.12,
            scaleX: 1,
            scaleY: 1,
            wingPhase: sim.ambientTime * 9,
            shieldTimer: 0,
            doubleScoreTimer: 0,
          };
          drawBirdTrail(ctx, previewBird, sim.ambientTime, true);
          drawBird(ctx, previewBird, 0, false, sim.ambientTime);
        }
        drawGround(ctx, sim.width, sim.height, sim.groundScroll);
      } else {
        for (let i = 0; i < sim.pipes.length; i += 1) {
          drawPipePair(ctx, sim.pipes[i], sim.height, cfg.accentHex);
        }

        // Draw floating Sky Coins, power-ups, drones, and plasma bolts
        for (let i = 0; i < sim.skyCoins.length; i += 1) {
          drawSkyCoin(ctx, sim.skyCoins[i], sim.feverTimer > 0);
        }
        for (let i = 0; i < sim.powerUps.length; i += 1) {
          drawPowerUp(ctx, sim.powerUps[i]);
        }
        for (let i = 0; i < sim.drones.length; i += 1) {
          drawDrone(ctx, sim.drones[i]);
        }
        for (let i = 0; i < MAX_BOLTS; i += 1) {
          const b = sim.bolts[i];
          if (!b.active) continue;
          ctx.save();
          const bGrad = ctx.createLinearGradient(b.x - 18, b.y, b.x + 8, b.y);
          bGrad.addColorStop(0, 'rgba(56, 189, 248, 0)');
          bGrad.addColorStop(0.5, '#38BDF8');
          bGrad.addColorStop(1, '#FFFFFF');
          ctx.fillStyle = bGrad;
          ctx.beginPath();
          ctx.roundRect(b.x - 18, b.y - 4, 26, 8, 4);
          ctx.fill();
          ctx.restore();
        }

        drawGround(ctx, sim.width, sim.height, sim.groundScroll);
        drawBirdTrail(
          ctx,
          sim.bird,
          sim.ambientTime,
          sim.phase === 'ready',
        );
        drawBird(
          ctx,
          sim.bird,
          sim.flashAlpha,
          sim.phase === 'ready',
          sim.ambientTime,
        );

        // Subtle tactical time-dilation aura when Quiz Think-Time Slow-Mo is engaged
        if (sim.phase === 'flying' && sim.quizTimeScale < 0.88) {
          const slowStrength = Math.min(1, (1 - sim.quizTimeScale) / 0.64);
          ctx.save();
          ctx.strokeStyle = `rgba(56, 189, 248, ${(0.22 * slowStrength).toFixed(2)})`;
          ctx.lineWidth = 6;
          ctx.strokeRect(3, 3, sim.width - 6, sim.height - 6);
          ctx.restore();
        }

        // Pooled particles
        for (let i = 0; i < MAX_PARTICLES; i += 1) {
          const p = sim.particles[i];
          if (!p.active) continue;
          const alpha = Math.max(0, p.life / p.maxLife);
          ctx.save();
          ctx.globalAlpha = alpha;
          ctx.fillStyle = p.color;
          ctx.translate(p.x, p.y);
          if (p.shape === 'confetti') {
            ctx.rotate(p.rotation);
            ctx.fillRect(
              -p.size * 0.7,
              -p.size * 0.35,
              p.size * 1.4,
              p.size * 0.7,
            );
          } else if (p.shape === 'spark') {
            ctx.rotate(p.rotation);
            ctx.beginPath();
            ctx.moveTo(0, -p.size);
            ctx.lineTo(p.size * 0.55, 0);
            ctx.lineTo(0, p.size);
            ctx.lineTo(-p.size * 0.55, 0);
            ctx.closePath();
            ctx.fill();
          } else {
            ctx.beginPath();
            ctx.arc(0, 0, p.size * alpha, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        }

        // Floating score popups
        for (let i = 0; i < MAX_POPUPS; i += 1) {
          const pop = sim.popups[i];
          if (!pop.active) continue;
          const alpha = Math.max(0, pop.life / pop.maxLife);
          ctx.save();
          ctx.globalAlpha = alpha;
          ctx.font = '800 24px "Barlow Condensed", Outfit, sans-serif';
          ctx.textAlign = 'center';
          ctx.strokeStyle = '#161210';
          ctx.lineWidth = 5;
          ctx.strokeText(pop.text, pop.x, pop.y);
          ctx.fillStyle = pop.color;
          ctx.fillText(pop.text, pop.x, pop.y);
          ctx.restore();
        }
      }

      ctx.restore();

      if (curScreen === 'playing' || curScreen === 'welcome') {
        scheduleTick();
      }
    };

    scheduleTick();

    return () => {
      window.cancelAnimationFrame(rafId);
      ro.disconnect();
      wakeLoopRef.current = () => {};
    };
  }, []);

  const activeSagaCfg = getSagaLevelConfig(sagaLevelNumber);
  const modeCfg = GAME_MODE_CONFIGS[gameMode];
  const isMuted = !settings.sfxEnabled && !settings.musicEnabled;
  const liveStars = computeStarsForScore(hudScore, activeSagaCfg);
  const starBarRatio = Math.min(1, hudScore / activeSagaCfg.star3Target);
  const nextStarTarget =
    liveStars === 0
      ? activeSagaCfg.star1Target
      : liveStars === 1
        ? activeSagaCfg.star2Target
        : activeSagaCfg.star3Target;

  return (
    <div
      ref={containerRef}
      className="relative w-full h-full select-none overflow-hidden bg-[#050C1B]"
    >
      <canvas
        ref={canvasRef}
        data-testid="game-canvas"
        aria-label="SKYFACE SAGA gameplay canvas"
        onContextMenu={(e) => {
          if (screen === 'playing' && gameMode === 'action') {
            e.preventDefault();
            firePlasmaBolt();
          }
        }}
        onPointerDown={(e) => {
          if (screen === 'playing') {
            e.preventDefault();
            if (e.button === 2 && gameMode === 'action') {
              firePlasmaBolt();
            } else {
              triggerFlap();
            }
          }
        }}
        className={`block w-full h-full ${screen === 'playing' ? 'cursor-pointer touch-none' : 'pointer-events-none'}`}
      />

      {/* AAA Royal Navy & Gold Gameplay HUD */}
      {(screen === 'playing' || screen === 'paused') && (
        <div className="absolute inset-0 pointer-events-none flex flex-col justify-between p-3 sm:p-5 z-10">
          {/* Top Perimeter Strip */}
          <div className="flex items-start justify-between gap-2 sm:gap-3">
            {/* Top-left compact Logo + Active Saga Level & Live 1-3 Star Meter */}
            <div className="flex items-center gap-2 neo-glass rounded-2xl px-2.5 sm:px-3 py-1.5 sm:py-2 shrink-0">
              <div className="hidden sm:block">
                <VsmCollegeLogo customLogoUrl={customLogoUrl} size="sm" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1 sm:gap-1.5 text-[11px] sm:text-xs font-extrabold text-white">
                  <span
                    data-testid="hud-saga-level"
                    className="font-display tracking-tight text-[#FFD24C]"
                  >
                    LVL {activeSagaCfg.levelNumber}
                  </span>
                  <span className="text-slate-500" aria-hidden="true">
                    ·
                  </span>
                  <span className="font-display text-[#38BDF8]">
                    {modeCfg.shortLabel}
                  </span>
                  <span className="hidden sm:inline text-slate-500">·</span>
                  <span className="hidden sm:inline font-mono-score text-slate-300">
                    Best {Math.max(bestScoreForDifficulty, hudScore)}
                  </span>
                </div>
                <div className="mt-1 flex items-center gap-2">
                  <div className="w-16 sm:w-24 h-2 bg-[#050C1B] rounded-full overflow-hidden border border-[#F5B700]/40">
                    <div
                      className="h-full bg-gradient-to-r from-[#F5B700] to-[#FFD24C] transition-transform duration-150 origin-left"
                      style={{ transform: `scaleX(${starBarRatio})` }}
                    />
                  </div>
                  <span className="text-[11px] font-mono-score font-extrabold text-[#FFD24C] whitespace-nowrap">
                    {'★'.repeat(liveStars)}
                    {'☆'.repeat(3 - liveStars)}{' '}
                    <span className="text-slate-300">
                      {Math.min(hudScore, nextStarTarget)}/{nextStarTarget}
                    </span>
                  </span>
                </div>
              </div>
            </div>

            {/* Top-center Hero Score Counter */}
            <div className="flex flex-col items-center">
              <span className="text-[10px] font-mono-score font-extrabold tracking-[0.22em] uppercase text-[#050C1B] bg-gradient-to-r from-[#F5B700] to-[#FFD24C] px-2.5 py-0.5 rounded-md border border-[#FFE58F]">
                Score
              </span>
              <div
                data-testid="live-score"
                aria-label={`Score ${hudScore}`}
                className="mt-0.5 font-display text-5xl sm:text-6xl font-extrabold text-white leading-none font-mono-score hud-stroke"
              >
                {hudScore}
              </div>

              {/* Active World 1v1 Challenge Target Banner */}
              {activeWorldChallenge && (
                <div
                  data-testid="hud-world-challenge"
                  className={`mt-1 px-3 py-1 rounded-xl border text-[11px] font-extrabold flex items-center gap-1.5 whitespace-nowrap shadow-md ${
                    hudScore >= activeWorldChallenge.targetScore
                      ? 'bg-[#F5B700] border-[#FFE58F] text-[#050C1B]'
                      : 'bg-[#071126]/95 border-[#38BDF8]/45 text-white'
                  }`}
                >
                  <span>{activeWorldChallenge.opponentFlag}</span>
                  <span className="max-w-[115px] truncate">
                    VS {activeWorldChallenge.opponentName}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span
                    className={`font-mono-score ${
                      hudScore >= activeWorldChallenge.targetScore
                        ? 'text-[#050C1B]'
                        : 'text-[#FFD24C]'
                    }`}
                  >
                    {hudScore >= activeWorldChallenge.targetScore
                      ? 'WINNING!'
                      : `Target ${activeWorldChallenge.targetScore}`}
                  </span>
                </div>
              )}

              {/* Active Booster / Fever / Power-Up Indicators */}
              {(hudPowerUps.shield ||
                hudPowerUps.doubleScore ||
                hudPowerUps.magnet ||
                hudPowerUps.doubleCoins ||
                hudPowerUps.fever) && (
                <div className="mt-1 flex flex-wrap items-center justify-center gap-1.5 text-[10px] font-mono-score font-extrabold">
                  {hudPowerUps.fever && (
                    <span className="px-2 py-0.5 rounded-md bg-gradient-to-r from-[#F5B700] to-[#FFD24C] text-[#050C1B] border border-[#FFE58F]">
                      FEVER 2X COINS
                    </span>
                  )}
                  {hudPowerUps.shield && (
                    <span className="px-2 py-0.5 rounded-md bg-[#0EA5E9] text-[#050C1B] border border-[#BAE6FD]">
                      SHIELD
                    </span>
                  )}
                  {hudPowerUps.magnet && (
                    <span className="px-2 py-0.5 rounded-md bg-[#102147] text-[#38BDF8] border border-[#38BDF8]/60">
                      MAGNET
                    </span>
                  )}
                  {hudPowerUps.doubleCoins && (
                    <span className="px-2 py-0.5 rounded-md bg-[#102147] text-[#FFD24C] border border-[#F5B700]/60">
                      2X COINS
                    </span>
                  )}
                  {hudPowerUps.doubleScore && (
                    <span className="px-2 py-0.5 rounded-md bg-[#F5B700] text-[#050C1B]">
                      2X PTS
                    </span>
                  )}
                </div>
              )}
            </div>

            {/* Top-right Coin Balance + Run Coins + Utility Buttons */}
            <div className="flex flex-wrap sm:flex-nowrap items-center justify-end gap-1.5 sm:gap-2 max-w-[148px] sm:max-w-none pointer-events-auto">
              <div className="flex flex-col items-end gap-1 order-1 sm:order-1">
                <CoinBalanceBadge
                  coins={coins}
                  compact
                  testId="hud-coin-balance"
                />
                {hudRunCoins > 0 && (
                  <div
                    data-testid="hud-run-coins"
                    className="px-2 py-0.5 rounded-lg bg-[#071126]/90 border border-[#F5B700]/50 text-[10px] font-mono-score font-extrabold text-[#FFD24C] flex items-center gap-1"
                  >
                    <SkyCoinIcon className="w-3 h-3" />
                    <span>+{hudRunCoins}</span>
                  </div>
                )}
              </div>

              <button
                type="button"
                tabIndex={-1}
                aria-label={isMuted ? 'Unmute audio (M)' : 'Mute audio (M)'}
                title={isMuted ? 'Unmute (M)' : 'Mute (M)'}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onToggleMute();
                }}
                className="neo-btn-white w-9 h-9 sm:w-11 sm:h-11 rounded-xl flex items-center justify-center cursor-pointer order-3 sm:order-2"
              >
                {isMuted ? (
                  <svg
                    viewBox="0 0 24 24"
                    className="w-5 h-5"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                  >
                    <path d="M11 5L6 9H2v6h4l5 4V5z" />
                    <line x1="23" y1="9" x2="17" y2="15" />
                    <line x1="17" y1="9" x2="23" y2="15" />
                  </svg>
                ) : (
                  <svg
                    viewBox="0 0 24 24"
                    className="w-5 h-5"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                  >
                    <path d="M11 5L6 9H2v6h4l5 4V5z" />
                    <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
                    <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
                  </svg>
                )}
              </button>

              <button
                type="button"
                tabIndex={-1}
                aria-label="Restart flight (R)"
                title="Restart (R)"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onRestartRun();
                }}
                className="neo-btn-white w-9 h-9 sm:w-11 sm:h-11 rounded-xl flex items-center justify-center cursor-pointer order-4 sm:order-3"
              >
                <svg
                  viewBox="0 0 24 24"
                  className="w-5 h-5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                >
                  <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
                  <path d="M3 3v5h5" />
                </svg>
              </button>

              <button
                type="button"
                tabIndex={-1}
                aria-label="Pause game (P)"
                title="Pause (P)"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onTogglePause();
                }}
                className="neo-btn-volt w-9 h-9 sm:w-11 sm:h-11 rounded-xl flex items-center justify-center cursor-pointer order-2 sm:order-4"
              >
                <svg
                  viewBox="0 0 24 24"
                  className="w-5 h-5"
                  fill="currentColor"
                >
                  <rect x="6" y="5" width="4" height="14" rx="1" />
                  <rect x="14" y="5" width="4" height="14" rx="1" />
                </svg>
              </button>
            </div>
          </div>

          {/* Live Quiz Prompt Banner in Quiz mode */}
          {screen === 'playing' &&
            gameMode === 'quiz' &&
            activeQuizQuestion && (
              <div
                data-testid="quiz-question-banner"
                className="mx-auto mt-1 max-w-lg px-4 py-2.5 rounded-2xl neo-card text-center"
              >
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <p className="text-[11px] font-mono-score font-bold uppercase tracking-[0.16em] text-[#FFD24C]">
                    Live Sky Quiz · {activeQuizQuestion.category}
                  </p>
                  {quizSlowMoStage !== 'normal' && (
                    <span
                      data-testid="quiz-slowmo-badge"
                      className="px-2 py-0.5 rounded bg-[#0EA5E9] text-[#050C1B] font-mono-score text-[10px] font-extrabold uppercase tracking-wider"
                    >
                      {quizSlowMoStage === 'approaching'
                        ? 'SLOW-MO · PICK A OR B'
                        : 'SLOW-MO · THINK TIME'}
                    </span>
                  )}
                </div>
                <p className="mt-0.5 font-display text-sm sm:text-base font-extrabold text-white">
                  {activeQuizQuestion.prompt}
                </p>
                <div className="mt-1 flex items-center justify-center gap-4 text-xs font-bold">
                  <span className="text-[#38BDF8]">
                    TOP A: {activeQuizQuestion.optionA}
                  </span>
                  <span className="text-[#FFD24C]">
                    BOT B: {activeQuizQuestion.optionB}
                  </span>
                </div>
              </div>
            )}

          {/* Mid-run Star / Level Cleared Celebration Banner */}
          {targetBannerText && (
            <div className="mx-auto mt-2 px-5 py-2 rounded-2xl bg-gradient-to-r from-[#F5B700] to-[#FFD24C] border border-[#FFE58F] shadow-lg text-[#050C1B] font-display font-extrabold text-sm sm:text-base">
              {targetBannerText}
            </div>
          )}

          {/* Initial Ready-Hover Prompt */}
          {screen === 'playing' && isReadyHover && (
            <div className="mx-auto mb-16 sm:mb-20 text-center">
              <div className="inline-block px-5 py-3.5 rounded-2xl neo-glass">
                <div className="text-[11px] font-mono-score font-bold uppercase tracking-[0.16em] text-[#FFD24C]">
                  Level {activeSagaCfg.levelNumber} · {activeSagaCfg.title} (
                  {activeSagaCfg.worldName})
                </div>
                <p className="font-display text-lg sm:text-xl font-extrabold text-white mt-0.5">
                  Tap Your Face, Click, or Press Space to Fly
                </p>
                <p className="text-xs font-medium text-slate-300 mt-1">
                  Score{' '}
                  <strong className="text-[#FFD24C]">
                    {activeSagaCfg.star1Target}
                  </strong>{' '}
                  for ★ Clear ·{' '}
                  <strong className="text-[#FFD24C]">
                    {activeSagaCfg.star2Target}
                  </strong>{' '}
                  for ★★ ·{' '}
                  <strong className="text-[#FFD24C]">
                    {activeSagaCfg.star3Target}
                  </strong>{' '}
                  for ★★★
                </p>
              </div>
            </div>
          )}

          {/* Bottom Strip: Action Mode Fire Button + Compact Ground Control Line */}
          <div className="flex items-end justify-between gap-2">
            <div className="flex-1 min-w-0 h-8 flex items-end justify-center text-center text-[10px] sm:text-[11px] font-mono-score font-bold text-slate-200 truncate px-2">
              {!isReadyHover && modeCfg.controlsHint}
            </div>

            {screen === 'playing' &&
              gameMode === 'action' &&
              !isReadyHover && (
                <button
                  type="button"
                  data-testid="btn-fire-laser"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    e.preventDefault();
                    firePlasmaBolt();
                  }}
                  className="pointer-events-auto mb-14 sm:mb-16 neo-btn-volt px-5 py-3 rounded-2xl font-display font-extrabold text-sm tracking-wide cursor-pointer"
                >
                  BLAST (F)
                </button>
              )}
          </div>
        </div>
      )}
    </div>
  );
};
