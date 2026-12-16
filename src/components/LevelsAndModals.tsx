import React, { useState } from 'react';
import {
  ArrowRight,
  Award,
  Check,
  Disc3,
  Home,
  Map,
  Play,
  RotateCcw,
  Share2,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Star,
  Swords,
  Trophy,
} from 'lucide-react';
import {
  ACHIEVEMENT_DEFS,
  GAME_MODE_CONFIGS,
  getSagaLevelConfig,
} from '../game/config';
import {
  GameModeId,
  PlayerProfile,
  RunSummary,
  ScreenId,
} from '../game/types';
import { SkyCoinIcon } from './ShopAndTasksScreens';
import { PilotAvatar } from './VsmBrandMark';

interface PauseModalProps {
  sagaLevelNumber: number;
  gameMode: GameModeId;
  bestScoreForLevel: number;
  onResume: () => void;
  onRestart: () => void;
  onChangeLevel: () => void;
  onMainMenu: () => void;
}

export const PauseModal: React.FC<PauseModalProps> = ({
  sagaLevelNumber,
  gameMode,
  bestScoreForLevel,
  onResume,
  onRestart,
  onChangeLevel,
  onMainMenu,
}) => {
  const sagaCfg = getSagaLevelConfig(sagaLevelNumber);
  const modeCfg = GAME_MODE_CONFIGS[gameMode];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="pause-title"
      className="absolute inset-0 z-30 flex items-center justify-center p-4 bg-[#030814]/72 backdrop-blur-xs"
    >
      <div className="w-full max-w-sm neo-card rounded-3xl p-6 text-center">
        <div className="text-[11px] font-mono-score font-bold uppercase tracking-[0.2em] text-[#FFD24C]">
          SKYFACE SAGA
        </div>
        <h2
          id="pause-title"
          className="font-display text-3xl font-extrabold tracking-tight text-white mt-0.5"
        >
          FLIGHT PAUSED
        </h2>
        <div className="mt-1.5 flex flex-wrap items-center justify-center gap-1.5 text-xs font-medium text-slate-300">
          <span className="font-bold text-white">
            Level {sagaCfg.levelNumber} · {sagaCfg.title}
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-bold text-[#38BDF8]">{modeCfg.shortLabel}</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono-score text-[#FFD24C]">
            Best {bestScoreForLevel}
          </span>
        </div>

        <div className="mt-6 space-y-2.5">
          <button
            type="button"
            onClick={onResume}
            className="w-full neo-btn-volt py-3 px-4 rounded-2xl font-display font-extrabold text-base flex items-center justify-center gap-2 cursor-pointer"
          >
            <Play className="w-4 h-4 fill-current" />
            <span>Resume Flight</span>
          </button>

          <button
            type="button"
            onClick={onRestart}
            className="w-full neo-btn-white py-2.5 px-4 rounded-2xl font-display font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4 text-[#FFD24C]" />
            <span>Restart Level {sagaCfg.levelNumber}</span>
          </button>

          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <button
              type="button"
              onClick={onChangeLevel}
              className="neo-btn-white py-2.5 px-3 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Map className="w-4 h-4 text-[#38BDF8]" />
              <span>Saga Map</span>
            </button>

            <button
              type="button"
              onClick={onMainMenu}
              className="neo-btn-white py-2.5 px-3 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Home className="w-4 h-4 text-[#FFD24C]" />
              <span>Home</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

interface GameOverModalProps {
  summary: RunSummary;
  profile: PlayerProfile;
  faceAvatarUrl: string | null;
  liveGlobalRank: number | null;
  dailySpinReady?: boolean;
  onPlayAgain: () => void;
  onPlayNextSagaLevel: (nextSagaLevel: number) => void;
  onNavigate: (screen: ScreenId) => void;
}

export const GameOverModal: React.FC<GameOverModalProps> = ({
  summary,
  profile,
  faceAvatarUrl,
  liveGlobalRank,
  dailySpinReady = false,
  onPlayAgain,
  onPlayNextSagaLevel,
  onNavigate,
}) => {
  const [shareStatus, setShareStatus] = useState<'idle' | 'copied'>('idle');
  const sagaCfg = getSagaLevelConfig(summary.sagaLevelNumber);
  const modeCfg = GAME_MODE_CONFIGS[summary.gameMode];
  const nextSagaNumber = sagaCfg.levelNumber + 1;
  const canPlayNextSaga =
    summary.newlyUnlockedSagaLevel === nextSagaNumber ||
    profile.highestUnlockedSagaLevel >= nextSagaNumber;
  const nextSagaCfg = getSagaLevelConfig(nextSagaNumber);

  const unlockedAchievementDefs = ACHIEVEMENT_DEFS.filter((def) =>
    summary.newlyUnlockedAchievements.includes(def.id),
  );

  const effectiveRank = liveGlobalRank ?? summary.globalRank;

  const nextStarHint =
    summary.starsEarned === 0
      ? `Score ${sagaCfg.star1Target}+ to earn ★ & unlock Level ${nextSagaNumber}`
      : summary.starsEarned === 1
        ? `Score ${sagaCfg.star2Target}+ for ★★`
        : summary.starsEarned === 2
          ? `Score ${sagaCfg.star3Target}+ for ★★★ Mastery!`
          : 'Perfect ★★★ Level Mastery!';

  const handleShareScore = async () => {
    const starsStr =
      summary.starsEarned > 0 ? ` (${'★'.repeat(summary.starsEarned)})` : '';
    const shareText = `I just scored ${summary.score} points on Level ${sagaCfg.levelNumber} (${sagaCfg.title})${starsStr} in SKYFACE SAGA${
      effectiveRank ? ` — Global Rank #${effectiveRank}` : ''
    }! Can you beat my score?`;
    const shareUrl = window.location.href;

    try {
      if (navigator.share) {
        await navigator.share({
          title: 'SKYFACE SAGA — Global Sky Score',
          text: shareText,
          url: shareUrl,
        });
        return;
      }
    } catch {
      // Fallback to clipboard copy
    }

    try {
      await navigator.clipboard.writeText(`${shareText} ${shareUrl}`);
      setShareStatus('copied');
      window.setTimeout(() => setShareStatus('idle'), 2600);
    } catch {
      setShareStatus('copied');
      window.setTimeout(() => setShareStatus('idle'), 2600);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="gameover-title"
      className="absolute inset-0 z-30 flex items-center justify-center p-4 bg-[#030814]/76 backdrop-blur-xs overflow-y-auto vsm-scroll"
    >
      <div className="w-full max-w-md neo-card rounded-3xl p-6 text-center my-auto">
        {/* Player Circular Photo & Display Name */}
        <div className="flex flex-col items-center mb-2">
          <div className="relative">
            <PilotAvatar
              faceUrl={faceAvatarUrl}
              alt={profile.nickname || 'Pilot'}
              sizeClass="w-18 h-18"
              ringClass="border-3 border-[#F5B700]"
            />
            {(summary.starsEarned >= 1 || summary.isNewOverallBest) && (
              <div className="absolute -bottom-1 -right-1 w-7 h-7 rounded-full bg-[#F5B700] border-2 border-[#050C1B] text-[#050C1B] flex items-center justify-center">
                <Sparkles className="w-4 h-4" />
              </div>
            )}
          </div>
          <div className="mt-1.5 font-display text-sm font-extrabold text-white">
            {profile.nickname || 'SkyFace Pilot'}
          </div>
        </div>

        {/* 3-Star Award Row */}
        <div
          data-testid="gameover-stars"
          className="flex items-end justify-center gap-2 my-2"
        >
          {[1, 2, 3].map((idx) => {
            const earned = summary.starsEarned >= idx;
            return (
              <Star
                key={idx}
                className={`${idx === 2 ? 'w-11 h-11 -translate-y-1.5' : 'w-9 h-9'} ${
                  earned
                    ? 'fill-[#F5B700] text-[#FFD24C]'
                    : 'fill-[#060E20] text-slate-600'
                }`}
              />
            );
          })}
        </div>

        <h2
          id="gameover-title"
          className="font-display text-3xl font-extrabold tracking-tight text-white leading-none"
        >
          {summary.newlyUnlockedSagaLevel
            ? `LEVEL ${sagaCfg.levelNumber} CLEARED!`
            : summary.starsEarned >= 1
              ? `${summary.starsEarned}-STAR VICTORY!`
              : summary.isNewOverallBest
                ? 'NEW HIGH SCORE!'
                : 'FLIGHT COMPLETE'}
        </h2>

        <p className="text-xs text-slate-300 mt-1.5">
          Level {sagaCfg.levelNumber} · {sagaCfg.title} ({modeCfg.shortLabel}) ·{' '}
          <span className="text-[#FFD24C] font-bold">{nextStarHint}</span>
        </p>

        {/* Server Validation / Cloud Sync Status */}
        <div className="mt-2.5 inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#060E20] border border-[#38BDF8]/30 text-[11px] font-bold text-slate-200">
          <ShieldCheck
            className={`w-3.5 h-3.5 ${
              summary.cloudSynced ? 'text-emerald-400' : 'text-[#38BDF8]'
            }`}
          />
          <span>
            {summary.cloudSynced
              ? 'Server-Verified · Live Global Rank Updated'
              : summary.syncNote || 'Local Run Saved'}
          </span>
        </div>

        {/* 3 Hero Metric Tiles */}
        <div className="mt-4 grid grid-cols-3 gap-2.5">
          <div className="rounded-2xl bg-[#050C1B] border border-[#F5B700]/55 text-white py-3 px-2">
            <div className="text-[10px] font-mono-score uppercase tracking-wider text-slate-400">
              Final Score
            </div>
            <div
              data-testid="gameover-score"
              className="font-mono-score text-2xl font-extrabold text-[#FFD24C] mt-0.5"
            >
              {summary.score}
            </div>
          </div>

          <div className="rounded-2xl bg-[#060E20] border border-[#38BDF8]/25 py-3 px-2">
            <div className="text-[10px] font-mono-score uppercase tracking-wider text-slate-400">
              Best
            </div>
            <div className="font-mono-score text-2xl font-extrabold text-white mt-0.5">
              {profile.highestScore}
            </div>
          </div>

          <div className="rounded-2xl bg-[#060E20] border border-[#38BDF8]/25 py-3 px-2">
            <div className="text-[10px] font-mono-score uppercase tracking-wider text-slate-400">
              Global Rank
            </div>
            <div
              data-testid="gameover-global-rank"
              className="font-mono-score text-2xl font-extrabold text-[#38BDF8] mt-0.5"
            >
              {effectiveRank ? `#${effectiveRank}` : '—'}
            </div>
          </div>
        </div>

        {/* World 1v1 Challenge Outcome Banner */}
        {summary.worldChallengeResult && (
          <div
            data-testid="gameover-world-challenge-result"
            className={`mt-3 rounded-2xl px-3.5 py-2.5 border flex items-center justify-between gap-2 text-left ${
              summary.worldChallengeResult.won
                ? 'bg-[#F5B700] border-[#FEF08A] text-[#050C1B]'
                : 'bg-[#08132B] border-[#38BDF8]/50 text-white'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <Swords
                className={`w-6 h-6 shrink-0 ${
                  summary.worldChallengeResult.won
                    ? 'text-[#050C1B]'
                    : 'text-[#38BDF8]'
                }`}
              />
              <div className="min-w-0">
                <div className="text-xs font-display font-extrabold">
                  {summary.worldChallengeResult.won
                    ? `WORLD DUEL VICTORY! (+${summary.worldChallengeResult.rewardCoins} Coins)`
                    : `WORLD DUEL: Need ${summary.worldChallengeResult.targetScore}+ to Beat Rival`}
                </div>
                <div className="text-[11px] font-mono-score truncate opacity-85">
                  {summary.worldChallengeResult.opponentFlag}{' '}
                  {summary.worldChallengeResult.opponentName} · Target{' '}
                  {summary.worldChallengeResult.targetScore}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('challenge')}
              className="neo-btn-white px-2.5 py-1.5 rounded-lg text-[11px] font-extrabold shrink-0 cursor-pointer"
            >
              Next Duel
            </button>
          </div>
        )}

        {/* Coin Reward Earned Breakdown */}
        {summary.coinReward && summary.coinReward.totalCoins > 0 && (
          <div
            data-testid="gameover-coin-reward"
            className="mt-3 rounded-2xl bg-[#0C1D42] border border-[#F5B700]/65 px-3.5 py-2.5 flex items-center justify-between gap-2 text-left"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <SkyCoinIcon className="w-7 h-7 shrink-0" />
              <div className="min-w-0">
                <div className="text-xs font-display font-extrabold text-[#FFD24C]">
                  +{summary.coinReward.totalCoins} Sky Coins Earned!
                  {(summary.coinReward.boosterMultiplier ?? 1) > 1 && (
                    <span className="ml-1.5 px-1.5 py-0.5 rounded bg-[#F5B700] text-[#050C1B] text-[9px] font-mono-score">
                      2X BOOST
                    </span>
                  )}
                </div>
                <div className="text-[11px] text-slate-300 truncate">
                  {[
                    summary.coinReward.scoreCoins > 0
                      ? `Flight +${summary.coinReward.scoreCoins}`
                      : null,
                    (summary.coinReward.collectedRunCoins ?? 0) > 0
                      ? `Pickups +${summary.coinReward.collectedRunCoins}`
                      : null,
                    summary.coinReward.starCoins > 0
                      ? `Stars +${summary.coinReward.starCoins}`
                      : null,
                    summary.coinReward.firstClearBonus > 0
                      ? `Clear +${summary.coinReward.firstClearBonus}`
                      : null,
                    summary.coinReward.starUpgradeBonus > 0
                      ? `New Star +${summary.coinReward.starUpgradeBonus}`
                      : null,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('shop')}
              className="neo-btn-white px-2.5 py-1.5 rounded-lg text-[11px] font-extrabold flex items-center gap-1 shrink-0 cursor-pointer"
            >
              <ShoppingBag className="w-3.5 h-3.5 text-[#FFD24C]" />
              <span>Shop</span>
            </button>
          </div>
        )}

        {((summary.maxFeverStreak ?? 0) >= 3 ||
          (summary.nearMissCount ?? 0) > 0 ||
          summary.enemiesDefeated > 0 ||
          summary.quizCorrect > 0) && (
          <div className="mt-2.5 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-xs text-[#38BDF8] font-mono-score font-bold">
            {(summary.maxFeverStreak ?? 0) >= 3 && (
              <span>Max Fever Streak: {summary.maxFeverStreak}x</span>
            )}
            {(summary.nearMissCount ?? 0) > 0 && (
              <span>Close Calls: {summary.nearMissCount}</span>
            )}
            {summary.enemiesDefeated > 0 && (
              <span>Drones Blasted: {summary.enemiesDefeated}</span>
            )}
            {summary.quizCorrect > 0 && (
              <span>Quiz Gates: {summary.quizCorrect}</span>
            )}
          </div>
        )}

        {unlockedAchievementDefs.length > 0 && (
          <div className="mt-4 rounded-2xl bg-[#060E20] border border-[#F5B700]/45 p-3 text-left">
            <div className="text-xs font-extrabold text-[#FFD24C] flex items-center gap-1.5">
              <Award className="w-4 h-4" />
              Achievements Unlocked ({unlockedAchievementDefs.length})
            </div>
            <ul className="mt-1 space-y-0.5 text-xs text-slate-300">
              {unlockedAchievementDefs.map((ach) => (
                <li key={ach.id} className="font-bold text-white">
                  {ach.title}
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Primary & Secondary Actions */}
        <div className="mt-5 space-y-2.5">
          {canPlayNextSaga && nextSagaCfg && (
            <button
              type="button"
              data-testid="gameover-next-level"
              onClick={() => onPlayNextSagaLevel(nextSagaCfg.levelNumber)}
              className="w-full neo-btn-volt py-3 px-4 rounded-2xl font-display font-extrabold text-base flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>
                NEXT LEVEL · LVL {nextSagaCfg.levelNumber} ({nextSagaCfg.title})
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>
          )}

          <button
            type="button"
            data-start="true"
            data-testid="gameover-play-again"
            onClick={onPlayAgain}
            className="w-full neo-btn-coral py-3 px-4 rounded-2xl font-display font-extrabold text-base flex items-center justify-center gap-2 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>PLAY LEVEL {sagaCfg.levelNumber} AGAIN</span>
          </button>

          {dailySpinReady && (
            <button
              type="button"
              data-testid="gameover-daily-spin-btn"
              onClick={() => onNavigate('spin')}
              className="w-full py-2.5 px-4 rounded-2xl bg-[#081530] hover:bg-[#0E2147] border border-[#F5B700]/70 text-[#FFD24C] font-display font-extrabold text-xs flex items-center justify-center gap-2 cursor-pointer"
            >
              <Disc3 className="w-4 h-4" />
              <span>FREE 24H DAILY SPIN READY — CLAIM REWARD!</span>
            </button>
          )}

          <div className="grid grid-cols-4 gap-2 pt-1">
            <button
              type="button"
              data-testid="gameover-map-btn"
              onClick={() => onNavigate('levels')}
              className="neo-btn-white py-2.5 px-2 rounded-xl font-extrabold text-xs flex items-center justify-center gap-1 cursor-pointer"
            >
              <Map className="w-3.5 h-3.5 text-[#38BDF8]" />
              <span>MAP</span>
            </button>

            <button
              type="button"
              data-testid="gameover-share-btn"
              onClick={handleShareScore}
              className="neo-btn-white py-2.5 px-2 rounded-xl font-extrabold text-xs flex items-center justify-center gap-1 cursor-pointer"
            >
              {shareStatus === 'copied' ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                  <span className="text-emerald-300">OK</span>
                </>
              ) : (
                <>
                  <Share2 className="w-3.5 h-3.5" />
                  <span>SHARE</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => onNavigate('leaderboard')}
              className="neo-btn-white py-2.5 px-2 rounded-xl font-extrabold text-xs flex items-center justify-center gap-1 cursor-pointer"
            >
              <Trophy className="w-3.5 h-3.5 text-[#FFD24C]" />
              <span>RANKS</span>
            </button>

            <button
              type="button"
              data-testid="gameover-home-btn"
              onClick={() => onNavigate('menu')}
              className="neo-btn-white py-2.5 px-2 rounded-xl font-extrabold text-xs flex items-center justify-center gap-1 cursor-pointer"
            >
              <Home className="w-3.5 h-3.5" />
              <span>HOME</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
