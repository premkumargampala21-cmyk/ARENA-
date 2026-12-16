import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronDown,
  Crown,
  Infinity as InfinityIcon,
  Lock,
  Play,
  Sparkles,
  Star,
} from 'lucide-react';
import {
  DEFAULT_SAGA_MAP_BG_URL,
  GAME_MODE_CONFIGS,
  GAME_MODE_ORDER,
  getSagaLevelConfig,
  getSagaWorldMeta,
} from '../game/config';
import { getTotalSagaStars } from '../game/rules';
import { GameModeId, PlayerProfile, SagaLevelConfig } from '../game/types';
import { CoinBalanceBadge } from './ShopAndTasksScreens';
import { PilotAvatar, VsmCollegeLogo } from './VsmBrandMark';

interface SagaLevelMapScreenProps {
  profile: PlayerProfile;
  selectedSagaLevel: number;
  selectedMode: GameModeId;
  faceAvatarUrl: string | null;
  customLogoUrl: string | null;
  claimableTasksCount: number;
  onSelectMode: (mode: GameModeId) => void;
  onSelectSagaLevel: (levelNumber: number) => void;
  onPlaySagaLevel: (levelNumber: number, modeOverride?: GameModeId) => void;
  onOpenShop: () => void;
  onBack: () => void;
}

const NODE_X_PERCENT = [
  24, 50, 76, 56, 26,
  30, 62, 78, 52, 24,
  28, 58, 76, 54, 24,
  32, 66, 78, 50, 50,
];

const ROW_STEP_PX = 128;
const CHAPTER_BANNER_EXTRA_PX = 116;
const TOP_OFFSET_PX = 152;
const BANNER_ABOVE_NODE_PX = 136;

function computeNodePositions(levelCount: number): {
  nodes: Array<{ level: SagaLevelConfig; xPct: number; yPx: number }>;
  worldIndices: number[];
  chapterY: Record<number, number>;
  totalHeightPx: number;
} {
  const safeCount = Math.max(20, levelCount);
  const nodes: Array<{ level: SagaLevelConfig; xPct: number; yPx: number }> = [];
  const worldIndices: number[] = [];
  const chapterY: Record<number, number> = {};
  let cursorY = TOP_OFFSET_PX;

  for (let i = 0; i < safeCount; i += 1) {
    const level = getSagaLevelConfig(i + 1);
    if (i % 5 === 0) {
      if (i > 0) {
        cursorY += CHAPTER_BANNER_EXTRA_PX;
      }
      worldIndices.push(level.worldIndex);
      chapterY[level.worldIndex] = cursorY - BANNER_ABOVE_NODE_PX;
    }
    nodes.push({
      level,
      xPct: NODE_X_PERCENT[i % NODE_X_PERCENT.length] ?? 50,
      yPx: cursorY,
    });
    cursorY += ROW_STEP_PX;
  }

  return {
    nodes,
    worldIndices,
    chapterY,
    totalHeightPx: cursorY + 40,
  };
}

function buildCubicRoadSegment(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): string {
  const midY = (y1 + y2) / 2;
  return `M ${x1} ${y1} C ${x1} ${midY}, ${x2} ${midY}, ${x2} ${y2}`;
}

export const SagaLevelMapScreen: React.FC<SagaLevelMapScreenProps> = ({
  profile,
  selectedSagaLevel,
  selectedMode,
  faceAvatarUrl,
  customLogoUrl,
  claimableTasksCount,
  onSelectMode,
  onSelectSagaLevel,
  onPlaySagaLevel,
  onOpenShop,
  onBack,
}) => {
  const highestUnlocked = Math.max(1, profile.highestUnlockedSagaLevel || 1);
  const minimumVisible = Math.max(
    20,
    Math.ceil((Math.max(highestUnlocked, selectedSagaLevel) + 5) / 5) * 5,
  );
  const [extraLevelsLoaded, setExtraLevelsLoaded] = useState(0);
  const visibleLevelCount = minimumVisible + extraLevelsLoaded;

  const layout = useMemo(
    () => computeNodePositions(visibleLevelCount),
    [visibleLevelCount],
  );
  const totalStars = getTotalSagaStars(profile.sagaProgress);
  const activeLevelCfg = getSagaLevelConfig(selectedSagaLevel);
  const activeProgress = profile.sagaProgress[activeLevelCfg.levelNumber];
  const isSelectedUnlocked = activeLevelCfg.levelNumber <= highestUnlocked;
  const activeModeCfg = GAME_MODE_CONFIGS[selectedMode];

  const SVG_W = 600;

  return (
    <div
      data-testid="saga-level-map-screen"
      className="absolute inset-0 z-20 flex flex-col bg-[#050C1B] overflow-hidden"
    >
      {/* Royal Celestial Saga Kingdom Backdrop */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-cover bg-center opacity-22"
        style={{ backgroundImage: `url(${DEFAULT_SAGA_MAP_BG_URL})` }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#050C1B]/92 via-[#0A1B3D]/86 to-[#050C1B]/95"
      />

      {/* Top Sticky Map Header */}
      <header className="relative z-20 flex flex-wrap items-center justify-between gap-2.5 px-4 sm:px-6 py-3 border-b-2 border-[#F5B700]/35 bg-[#071126]">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            data-testid="saga-back-btn"
            onClick={onBack}
            aria-label="Back to main menu"
            className="neo-btn-white w-10 h-10 rounded-xl flex items-center justify-center text-[#FFD24C] cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <VsmCollegeLogo customLogoUrl={customLogoUrl} size="sm" />
          <div className="min-w-0">
            <h1 className="font-display text-lg sm:text-xl font-extrabold text-white tracking-tight truncate leading-tight">
              SKYFACE <span className="text-[#F5B700]">SAGA MAP</span>
            </h1>
            <p className="text-[11px] font-mono-score text-[#38BDF8] truncate">
              UNLIMITED LEVELS · EARN 1★ TO UNLOCK NEXT
            </p>
          </div>
        </div>

        {/* Mode Switcher + Total Stars Counter */}
        <div className="flex items-center gap-2 sm:gap-3">
          <div className="flex items-center gap-1 p-1 rounded-xl bg-[#050C1B] border border-[#38BDF8]/30">
            {GAME_MODE_ORDER.map((mId) => {
              const active = selectedMode === mId;
              return (
                <button
                  key={mId}
                  type="button"
                  onClick={() => onSelectMode(mId)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-display font-bold transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#F5B700] text-[#050C1B]'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {GAME_MODE_CONFIGS[mId].shortLabel}
                </button>
              );
            })}
          </div>

          <div
            data-testid="saga-total-stars"
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0D1E42] border border-[#F5B700]/65 shrink-0"
          >
            <Star className="w-4 h-4 fill-[#F5B700] text-[#FFD24C]" />
            <span className="font-mono-score text-xs sm:text-sm font-extrabold text-[#FFD24C]">
              {totalStars} Stars
            </span>
          </div>

          <CoinBalanceBadge
            coins={profile.coins}
            claimableTasks={claimableTasksCount}
            onClick={onOpenShop}
            compact
            testId="saga-top-right-coins"
          />
        </div>
      </header>

      {/* Scrollable Winding S-Curve Map */}
      <div className="relative z-10 flex-1 overflow-y-auto vsm-scroll px-3 sm:px-6 pt-4 pb-6">
        <div
          className="relative mx-auto w-full max-w-[620px]"
          style={{ height: `${layout.totalHeightPx}px` }}
        >
          {/* SVG Winding Celestial Gold & Electric Sky Path */}
          <svg
            viewBox={`0 0 ${SVG_W} ${layout.totalHeightPx}`}
            preserveAspectRatio="none"
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 w-full h-full"
          >
            <defs>
              <linearGradient id="sagaUnlockedRoad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#FFD24C" />
                <stop offset="50%" stopColor="#F5B700" />
                <stop offset="100%" stopColor="#38BDF8" />
              </linearGradient>
            </defs>

            {layout.nodes.slice(0, -1).map((curr, idx) => {
              const next = layout.nodes[idx + 1];
              const x1 = (curr.xPct / 100) * SVG_W;
              const x2 = (next.xPct / 100) * SVG_W;
              const d = buildCubicRoadSegment(x1, curr.yPx, x2, next.yPx);
              const segUnlocked = next.level.levelNumber <= highestUnlocked;

              return (
                <g key={`road-${curr.level.levelNumber}`}>
                  <path
                    d={d}
                    fill="none"
                    stroke={segUnlocked ? '#050C1B' : 'rgba(56,189,248,0.16)'}
                    strokeWidth={segUnlocked ? 16 : 10}
                    strokeLinecap="round"
                  />
                  <path
                    d={d}
                    fill="none"
                    stroke={segUnlocked ? 'url(#sagaUnlockedRoad)' : '#1D3566'}
                    strokeWidth={segUnlocked ? 8 : 5}
                    strokeDasharray={segUnlocked ? undefined : '10 10'}
                    strokeLinecap="round"
                  />
                </g>
              );
            })}
          </svg>

          {/* Themed World Chapter Banners */}
          {layout.worldIndices.map((worldIndex) => {
            const world = getSagaWorldMeta(worldIndex);
            const topPx = layout.chapterY[world.worldIndex] ?? 0;
            const firstLevelNum = (world.worldIndex - 1) * 5 + 1;
            const lastLevelNum = firstLevelNum + 4;
            const worldUnlocked = highestUnlocked >= firstLevelNum;
            return (
              <div
                key={world.worldIndex}
                data-testid={`saga-world-banner-${world.worldIndex}`}
                style={{ top: `${Math.max(4, topPx)}px` }}
                className="pointer-events-none absolute inset-x-2 sm:inset-x-8 flex justify-center z-10"
              >
                <div
                  className={`px-4 py-2 rounded-2xl bg-[#07132A] border border-[#F5B700]/55 shadow-[0_8px_20px_rgba(2,6,18,0.65)] text-center ${
                    worldUnlocked ? 'opacity-100' : 'opacity-70'
                  }`}
                >
                  <div className="flex items-center justify-center gap-1.5 text-[11px] font-display font-extrabold uppercase tracking-[0.14em] text-[#FFD24C]">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>
                      World {world.worldIndex} · {world.name}
                    </span>
                  </div>
                  <div className="text-[10px] font-mono-score text-[#7DD3FC]">
                    {world.worldIndex <= 4
                      ? world.subtitle
                      : `Levels ${firstLevelNum}–${lastLevelNum} · ${world.subtitle}`}
                  </div>
                </div>
              </div>
            );
          })}

          {/* Interactive Tactile Level Medallions */}
          {layout.nodes.map(({ level, xPct, yPx }) => {
            const prog = profile.sagaProgress[level.levelNumber];
            const stars = prog?.stars ?? 0;
            const isCompleted = Boolean(prog?.completed);
            const isUnlocked = level.levelNumber <= highestUnlocked;
            const isFrontier = level.levelNumber === highestUnlocked;
            const isSelected = level.levelNumber === selectedSagaLevel;
            const isBossNode = level.levelNumber % 5 === 0;

            return (
              <div
                key={level.levelNumber}
                style={{
                  left: `${xPct}%`,
                  top: `${yPx}px`,
                  transform: 'translate(-50%, -50%)',
                }}
                className="absolute z-20 flex flex-col items-center"
              >
                {isFrontier && (
                  <div
                    data-testid="saga-player-pin"
                    className={`pointer-events-none absolute top-1/2 -translate-y-1/2 flex items-center gap-1.5 ${
                      xPct > 55 ? 'right-[78px] flex-row-reverse' : 'left-[78px]'
                    }`}
                  >
                    <div className="relative rounded-full p-0.5 bg-gradient-to-br from-[#FFD24C] to-[#D99000] border border-[#FEF08A]">
                      <PilotAvatar
                        faceUrl={faceAvatarUrl}
                        alt={profile.nickname || 'You are here'}
                        sizeClass="w-11 h-11"
                        ringClass="border-2 border-[#050C1B]"
                      />
                    </div>
                    <div className="hidden sm:block px-2 py-0.5 rounded-lg bg-[#071126] border border-[#F5B700]/60 text-[10px] font-mono-score font-bold text-[#FFD24C] whitespace-nowrap">
                      YOU ARE HERE
                    </div>
                  </div>
                )}

                {/* 3-Star Arc */}
                <div className="flex items-end gap-0.5 mb-1">
                  {[1, 2, 3].map((idx) => {
                    const filled = stars >= idx;
                    return (
                      <Star
                        key={idx}
                        className={`${idx === 2 ? 'w-4 h-4 -translate-y-1' : 'w-3.5 h-3.5'} ${
                          filled
                            ? 'fill-[#F5B700] text-[#FFD24C]'
                            : 'fill-[#08132B] text-slate-600'
                        }`}
                      />
                    );
                  })}
                </div>

                {/* Tactile Circular Level Button */}
                <button
                  type="button"
                  data-testid={`saga-level-${level.levelNumber}`}
                  aria-label={`Level ${level.levelNumber}: ${level.title}${
                    isUnlocked ? '' : ' (Locked)'
                  }`}
                  onClick={() => onSelectSagaLevel(level.levelNumber)}
                  onDoubleClick={() => {
                    if (isUnlocked) onPlaySagaLevel(level.levelNumber);
                  }}
                  className={`relative flex items-center justify-center rounded-full font-display font-extrabold border-2 transition-transform cursor-pointer ${
                    isBossNode ? 'w-[70px] h-[70px]' : 'w-[60px] h-[60px]'
                  } ${
                    !isUnlocked
                      ? 'bg-[#0A1836] border-white/15 text-slate-500 shadow-[0_6px_14px_rgba(0,0,0,0.5)]'
                      : isCompleted
                        ? 'bg-gradient-to-b from-emerald-400 to-emerald-600 border-emerald-200 text-[#050C1B] shadow-[0_6px_18px_rgba(16,185,129,0.35)] hover:-translate-y-0.5 active:translate-y-0.5'
                        : isFrontier
                          ? 'bg-gradient-to-b from-[#FFD24C] to-[#E5A300] border-[#FEF08A] text-[#050C1B] shadow-[0_0_24px_rgba(245,183,0,0.45)] hover:-translate-y-0.5 active:translate-y-0.5'
                          : 'bg-[#0EA5E9] border-[#7DD3FC] text-[#050C1B] shadow-[0_6px_18px_rgba(14,165,233,0.35)] hover:-translate-y-0.5 active:translate-y-0.5'
                  } ${
                    isSelected
                      ? 'ring-4 ring-[#F5B700] ring-offset-2 ring-offset-[#050C1B] scale-105'
                      : ''
                  }`}
                >
                  {!isUnlocked ? (
                    <div className="flex flex-col items-center leading-none">
                      <Lock className="w-4 h-4 mb-0.5" />
                      <span className="text-xs font-mono-score">
                        {level.levelNumber}
                      </span>
                    </div>
                  ) : (
                    <span className="text-2xl sm:text-3xl leading-none">
                      {level.levelNumber}
                    </span>
                  )}

                  {isBossNode && (
                    <span
                      aria-hidden="true"
                      className="absolute -top-2.5 -right-1.5 w-6 h-6 rounded-full bg-[#F5B700] border border-[#050C1B] text-[#050C1B] flex items-center justify-center"
                    >
                      <Crown className="w-3.5 h-3.5" />
                    </span>
                  )}

                  {isCompleted && !isBossNode && (
                    <span
                      aria-hidden="true"
                      className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-[#050C1B] border border-[#F5B700] text-[#FFD24C] flex items-center justify-center"
                    >
                      <Check className="w-3 h-3 stroke-[3]" />
                    </span>
                  )}
                </button>

                <span className="mt-1.5 px-2.5 py-0.5 rounded-lg bg-[#071126]/95 border border-[#38BDF8]/35 text-[10px] font-bold text-slate-200 whitespace-nowrap">
                  {level.title}
                </span>
              </div>
            );
          })}
        </div>

        {/* Unlimited Horizon Loader */}
        <div className="mx-auto max-w-[620px] pt-3 pb-4 flex flex-col items-center gap-2">
          <div className="flex items-center gap-1.5 text-[11px] font-mono-score font-bold uppercase tracking-[0.16em] text-[#FFD24C]">
            <InfinityIcon className="w-4 h-4 text-[#38BDF8]" />
            <span>Endless Sky Realms Continue Forever</span>
          </div>
          <button
            type="button"
            data-testid="saga-load-more-levels"
            onClick={() => setExtraLevelsLoaded((prev) => prev + 10)}
            className="neo-btn-white px-5 py-2.5 rounded-2xl text-sm font-display font-extrabold flex items-center gap-2 cursor-pointer"
          >
            <ChevronDown className="w-4 h-4 text-[#FFD24C]" />
            <span>
              Load Next 10 Levels ({visibleLevelCount + 1}–
              {visibleLevelCount + 10})
            </span>
          </button>
        </div>
      </div>

      {/* Pinned Bottom Selected-Level Launch Dock */}
      <footer
        data-testid="saga-launch-dock"
        className="relative z-20 border-t-2 border-[#F5B700]/35 bg-[#071126] px-4 sm:px-6 py-3.5"
      >
        <div className="max-w-3xl mx-auto flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className="font-display text-xl sm:text-2xl font-extrabold tracking-tight text-white leading-none"
                data-testid="saga-selected-title"
              >
                LEVEL {activeLevelCfg.levelNumber} · {activeLevelCfg.title}
              </span>
              <span className="text-[11px] font-mono-score font-bold uppercase tracking-wider text-[#FFD24C]">
                {activeLevelCfg.worldName}
              </span>
            </div>

            <p className="text-xs text-slate-300 mt-0.5 truncate">
              {activeLevelCfg.tagline}
            </p>

            <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-mono-score font-bold text-slate-200">
              <span className="text-[#FFD24C]">
                ★ {activeLevelCfg.star1Target} · ★★ {activeLevelCfg.star2Target}{' '}
                · ★★★ {activeLevelCfg.star3Target}
              </span>
              <span className="text-white/25" aria-hidden="true">
                |
              </span>
              <span className="text-[#38BDF8]">
                Best {activeProgress?.bestScore ?? 0}
              </span>
              <span
                className="hidden md:inline text-white/25"
                aria-hidden="true"
              >
                |
              </span>
              <span className="hidden md:inline text-slate-400">
                Speed {activeLevelCfg.pipeSpeed} · Gap {activeLevelCfg.pipeGap}px
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isSelectedUnlocked ? (
              <button
                type="button"
                data-start="true"
                data-testid="saga-play-selected-btn"
                onClick={() => onPlaySagaLevel(activeLevelCfg.levelNumber)}
                className="w-full sm:w-auto neo-btn-volt px-6 py-3 rounded-2xl font-display font-extrabold text-sm sm:text-base tracking-tight flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>
                  PLAY LEVEL {activeLevelCfg.levelNumber} ({activeModeCfg.shortLabel})
                </span>
              </button>
            ) : (
              <button
                type="button"
                disabled
                className="w-full sm:w-auto px-5 py-3 rounded-2xl bg-[#050C1B] border border-white/15 text-slate-400 font-display font-bold text-xs sm:text-sm flex items-center justify-center gap-2 cursor-not-allowed whitespace-nowrap"
              >
                <Lock className="w-4 h-4" />
                <span>
                  Clear Level {activeLevelCfg.levelNumber - 1} (1★) to Unlock
                </span>
              </button>
            )}
          </div>
        </div>
      </footer>
    </div>
  );
};
