import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  CalendarCheck2,
  Check,
  Clock,
  Crown,
  Flame,
  Gift,
  Lock,
  Magnet,
  Shield,
  Sparkles,
  Star,
  Zap,
} from 'lucide-react';
import { getTotalSagaStars } from '../game/rules';
import {
  DAILY_STREAK_REWARDS,
  MILESTONE_CHESTS,
  SPIN_WHEEL_SLICES,
  SpinWheelSlice,
  getDailyStreakState,
  getPilotRankInfo,
  getSpinAvailability,
} from '../game/rewards';
import { PlayerProfile } from '../game/types';
import { CoinBalanceBadge, SkyCoinIcon } from './ShopAndTasksScreens';
import { VsmCollegeLogo } from './VsmBrandMark';

interface DailySpinScreenProps {
  profile: PlayerProfile;
  customLogoUrl: string | null;
  claimableTasksCount: number;
  onSpinReward: (slice: SpinWheelSlice) => void;
  onClaimChest: (chestId: string) => void;
  onClaimDailyStreak: () => void;
  onOpenShop: () => void;
  onBack: () => void;
}

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function buildSlicePath(
  cx: number,
  cy: number,
  r: number,
  startDeg: number,
  endDeg: number,
): string {
  const start = polarToCartesian(cx, cy, r, endDeg);
  const end = polarToCartesian(cx, cy, r, startDeg);
  const largeArc = endDeg - startDeg <= 180 ? '0' : '1';
  return `M ${cx} ${cy} L ${start.x} ${start.y} A ${r} ${r} 0 ${largeArc} 0 ${end.x} ${end.y} Z`;
}

export const DailySpinScreen: React.FC<DailySpinScreenProps> = ({
  profile,
  customLogoUrl,
  claimableTasksCount,
  onSpinReward,
  onClaimChest,
  onClaimDailyStreak,
  onOpenShop,
  onBack,
}) => {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [wheelDeg, setWheelDeg] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [rewardBanner, setRewardBanner] = useState<string | null>(null);
  const spinTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => {
      window.clearInterval(id);
      if (spinTimerRef.current !== null) {
        window.clearTimeout(spinTimerRef.current);
      }
    };
  }, []);

  const availability = useMemo(
    () => getSpinAvailability(profile.lastDailySpinAt, nowMs),
    [profile.lastDailySpinAt, nowMs],
  );
  const streakState = useMemo(() => getDailyStreakState(profile), [profile]);
  const totalStars = useMemo(
    () => getTotalSagaStars(profile.sagaProgress),
    [profile.sagaProgress],
  );
  const pilotRank = useMemo(() => getPilotRankInfo(profile), [profile]);

  const sliceAngle = 360 / SPIN_WHEEL_SLICES.length;

  const handleStartSpin = () => {
    if (spinning || !availability.canSpin) return;

    // Weighted pick using crypto/Math random
    const totalW = SPIN_WHEEL_SLICES.reduce((s, x) => s + x.weight, 0);
    let r = Math.random() * totalW;
    let chosenIdx = 0;
    for (let i = 0; i < SPIN_WHEEL_SLICES.length; i += 1) {
      r -= SPIN_WHEEL_SLICES[i].weight;
      if (r <= 0) {
        chosenIdx = i;
        break;
      }
    }
    const chosenSlice = SPIN_WHEEL_SLICES[chosenIdx];

    // Align slice center under 12 o'clock pointer
    const sliceCenterDeg = chosenIdx * sliceAngle + sliceAngle / 2;
    const targetMod = (360 - sliceCenterDeg + 360) % 360;
    const currentMod = ((wheelDeg % 360) + 360) % 360;
    const deltaMod = (targetMod - currentMod + 360) % 360;
    const totalSpins = 5 * 360;
    const nextDeg = wheelDeg + totalSpins + deltaMod;

    setSpinning(true);
    setRewardBanner(null);
    setWheelDeg(nextDeg);

    if (spinTimerRef.current !== null) {
      window.clearTimeout(spinTimerRef.current);
    }

    spinTimerRef.current = window.setTimeout(() => {
      setSpinning(false);
      setNowMs(Date.now());
      onSpinReward(chosenSlice);
      setRewardBanner(`WON: ${chosenSlice.label}! Next spin resets in 24 hours.`);
    }, 3600);
  };

  const claimedChestsSet = useMemo(
    () => new Set(profile.claimedChestIds ?? []),
    [profile.claimedChestIds],
  );

  return (
    <div
      data-testid="daily-spin-screen"
      className="absolute inset-0 z-20 flex flex-col neo-dot-grid overflow-hidden"
    >
      {/* Top Studio Bar */}
      <header className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-3.5 border-b-2 border-[#F5B700]/35 bg-[#071126] shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            data-testid="spin-back-btn"
            onClick={onBack}
            className="neo-btn-white px-3 py-2 rounded-xl text-xs font-extrabold flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-4 h-4 text-[#FFD24C]" />
            <span>Back</span>
          </button>
          <VsmCollegeLogo customLogoUrl={customLogoUrl} size="sm" />
          <div className="min-w-0">
            <h1 className="font-display text-xl sm:text-2xl font-extrabold tracking-tight text-white leading-none truncate">
              ROYAL <span className="text-[#F5B700]">SPIN &amp; VAULT</span>
            </h1>
            <p className="text-[11px] font-mono-score text-[#38BDF8] truncate">
              24H FORTUNE WHEEL · 7-DAY STREAK · STAR CHESTS
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0D1E42] border border-[#38BDF8]/40 text-xs font-mono-score font-bold text-[#7DD3FC]">
            <Crown className="w-3.5 h-3.5 text-[#FFD24C]" />
            <span>{pilotRank.title}</span>
          </div>
          <CoinBalanceBadge
            coins={profile.coins}
            claimableTasks={claimableTasksCount}
            onClick={onOpenShop}
            compact
            testId="spin-coin-balance"
          />
        </div>
      </header>

      {/* Scrollable Rewards Studio Content */}
      <div className="flex-1 overflow-y-auto vsm-scroll p-4 sm:p-6">
        <div className="max-w-5xl mx-auto space-y-5">
          {rewardBanner && (
            <div
              data-testid="spin-reward-banner"
              className="rounded-2xl bg-gradient-to-r from-[#F5B700] to-[#FFD24C] text-[#050C1B] border-2 border-[#FEF08A] px-4 py-3 flex items-center justify-between gap-3 shadow-[0_6px_20px_rgba(245,183,0,0.3)]"
            >
              <div className="flex items-center gap-2.5 font-display font-extrabold text-sm sm:text-base">
                <Sparkles className="w-5 h-5 shrink-0" />
                <span>{rewardBanner}</span>
              </div>
              <span className="font-mono-score text-xs font-extrabold uppercase tracking-wider px-2.5 py-1 rounded-lg bg-[#050C1B] text-[#FFD24C] shrink-0">
                Credited
              </span>
            </div>
          )}

          {/* Row 1: 24-Hour Fortune Wheel + Daily Streak & Armory */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            {/* 24H Fortune Wheel Card */}
            <section className="lg:col-span-6 neo-card rounded-3xl p-5 sm:p-6 flex flex-col items-center justify-between gap-4 relative overflow-hidden">
              <div className="w-full flex items-center justify-between gap-2">
                <div>
                  <div className="text-[11px] font-mono-score font-bold uppercase tracking-[0.18em] text-[#FFD24C]">
                    DAILY LUCKY WHEEL
                  </div>
                  <h2 className="font-display text-xl sm:text-2xl font-extrabold text-white">
                    Spin for Coins &amp; Boosters
                  </h2>
                </div>
                <span
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-mono-score font-extrabold border ${
                    availability.canSpin
                      ? 'bg-[#F5B700] text-[#050C1B] border-[#FEF08A]'
                      : 'bg-[#08132B] text-[#38BDF8] border-[#38BDF8]/40'
                  }`}
                >
                  {availability.canSpin ? 'READY NOW' : '24H RESET'}
                </span>
              </div>

              {/* Interactive SVG Wheel Stage */}
              <div className="relative w-64 h-64 sm:w-72 sm:h-72 flex items-center justify-center my-1">
                {/* Golden Top Pointer Needle */}
                <div
                  aria-hidden="true"
                  className="absolute -top-2.5 left-1/2 -translate-x-1/2 z-30 drop-shadow-[0_3px_6px_rgba(0,0,0,0.85)]"
                >
                  <svg width="32" height="30" viewBox="0 0 32 30">
                    <polygon
                      points="16,28 3,4 29,4"
                      fill="#FFD24C"
                      stroke="#050C1B"
                      strokeWidth="2.5"
                    />
                    <circle cx="16" cy="7" r="3" fill="#050C1B" />
                  </svg>
                </div>

                {/* Outer Celestial Gold Rim */}
                <div className="w-full h-full rounded-full p-2 bg-gradient-to-br from-[#FFD24C] via-[#D99000] to-[#F5B700] shadow-[0_0_32px_rgba(245,183,0,0.28)] border-2 border-[#FEF08A]/70">
                  <div className="w-full h-full rounded-full overflow-hidden bg-[#050C1B] relative">
                    <svg
                      viewBox="0 0 320 320"
                      className="w-full h-full"
                      style={{
                        transform: `rotate(${wheelDeg}deg)`,
                        transition: spinning
                          ? 'transform 3600ms cubic-bezier(0.12, 0.85, 0.22, 1)'
                          : 'none',
                      }}
                    >
                      {SPIN_WHEEL_SLICES.map((slice, idx) => {
                        const start = idx * sliceAngle;
                        const end = (idx + 1) * sliceAngle;
                        const mid = start + sliceAngle / 2;
                        const labelPos = polarToCartesian(160, 160, 102, mid);

                        return (
                          <g key={slice.id}>
                            <path
                              d={buildSlicePath(160, 160, 156, start, end)}
                              fill={slice.colorHex}
                              stroke="#F5B700"
                              strokeWidth="2"
                            />
                            <g
                              transform={`translate(${labelPos.x}, ${labelPos.y}) rotate(${mid})`}
                            >
                              <text
                                x="0"
                                y="4"
                                textAnchor="middle"
                                fill={slice.accentTextHex}
                                fontSize="14"
                                fontWeight="900"
                                fontFamily="Space Grotesk, sans-serif"
                              >
                                {slice.shortLabel}
                              </text>
                            </g>
                          </g>
                        );
                      })}
                      <circle
                        cx="160"
                        cy="160"
                        r="155"
                        fill="none"
                        stroke="#FEF08A"
                        strokeWidth="3"
                        opacity="0.7"
                      />
                    </svg>
                  </div>
                </div>

                {/* Center Hub Button */}
                <button
                  type="button"
                  data-testid="spin-wheel-center-btn"
                  disabled={!availability.canSpin || spinning}
                  onClick={handleStartSpin}
                  className={`absolute z-20 w-20 h-20 rounded-full border-4 font-display font-extrabold text-xs uppercase tracking-wider flex flex-col items-center justify-center transition-transform ${
                    availability.canSpin && !spinning
                      ? 'bg-gradient-to-b from-[#FFD24C] to-[#E09B00] border-[#050C1B] text-[#050C1B] shadow-[0_4px_14px_rgba(0,0,0,0.65)] hover:scale-105 active:scale-95 cursor-pointer'
                      : 'bg-[#09152E] border-[#F5B700]/50 text-[#FFD24C] cursor-not-allowed'
                  }`}
                >
                  {spinning ? (
                    <span>SPIN…</span>
                  ) : availability.canSpin ? (
                    <>
                      <Zap className="w-5 h-5 mb-0.5 fill-current" />
                      <span>SPIN</span>
                    </>
                  ) : (
                    <>
                      <Clock className="w-4 h-4 mb-0.5 text-[#38BDF8]" />
                      <span className="text-[10px]">LOCKED</span>
                    </>
                  )}
                </button>
              </div>

              {/* Action / 24H Cooldown Footer */}
              <div className="w-full space-y-2">
                {availability.canSpin ? (
                  <button
                    type="button"
                    data-testid="spin-wheel-btn"
                    disabled={spinning}
                    onClick={handleStartSpin}
                    className="w-full neo-btn-volt py-3.5 px-5 rounded-2xl font-display font-extrabold text-base flex items-center justify-center gap-2 cursor-pointer disabled:opacity-70"
                  >
                    <Sparkles className="w-5 h-5" />
                    <span>
                      {spinning ? 'Spinning Fortune Wheel…' : 'SPIN DAILY WHEEL (FREE)'}
                    </span>
                  </button>
                ) : (
                  <div
                    data-testid="spin-cooldown-box"
                    className="w-full rounded-2xl bg-[#060E20] border border-[#38BDF8]/40 px-4 py-3 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-2 text-xs text-slate-300">
                      <Clock className="w-4 h-4 text-[#38BDF8] shrink-0" />
                      <span>Next 24h Spin Unlocks In</span>
                    </div>
                    <span
                      data-testid="spin-cooldown-timer"
                      className="font-mono-score text-base font-extrabold text-[#FFD24C] tabular-nums"
                    >
                      {availability.formattedCountdown}
                    </span>
                  </div>
                )}
                <div className="flex items-center justify-between text-[11px] font-mono-score text-slate-400 px-1">
                  <span>Total Spins: {profile.totalDailySpins ?? 0}</span>
                  <span>Top Prize: 750 Coins + All Boosters</span>
                </div>
              </div>
            </section>

            {/* Right Column: 7-Day Daily Streak + Tactical Booster Armory */}
            <div className="lg:col-span-6 flex flex-col gap-5">
              {/* 7-Day Daily Flight Streak */}
              <section
                data-testid="daily-streak-panel"
                className="neo-card rounded-3xl p-5 flex-1 flex flex-col justify-between gap-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="w-10 h-10 rounded-xl bg-[#F5B700]/15 border border-[#F5B700]/50 flex items-center justify-center text-[#FFD24C]">
                      <CalendarCheck2 className="w-5 h-5" />
                    </div>
                    <div>
                      <h2 className="font-display text-lg font-extrabold text-white">
                        7-Day Pilot Login Streak
                      </h2>
                      <p className="text-xs text-slate-300">
                        Check in daily for escalating Sky Coins &amp; rare powerups
                      </p>
                    </div>
                  </div>
                  <span className="font-mono-score text-xs font-extrabold text-[#38BDF8] px-2.5 py-1 rounded-lg bg-[#060E20] border border-[#38BDF8]/35">
                    Day {streakState.nextClaimDay}/7
                  </span>
                </div>

                <div className="grid grid-cols-4 sm:grid-cols-7 gap-2">
                  {DAILY_STREAK_REWARDS.map((item) => {
                    const completed =
                      streakState.claimedToday
                        ? item.day <= streakState.nextClaimDay
                        : item.day < streakState.nextClaimDay;
                    const isTodayTarget =
                      !streakState.claimedToday &&
                      item.day === streakState.nextClaimDay;

                    return (
                      <div
                        key={item.day}
                        className={`rounded-xl p-2 border text-center flex flex-col items-center justify-between gap-1 ${
                          isTodayTarget
                            ? 'bg-gradient-to-b from-[#F5B700]/25 to-[#09152E] border-[#FFD24C] ring-2 ring-[#F5B700]/60'
                            : completed
                              ? 'bg-emerald-500/15 border-emerald-400/50'
                              : 'bg-[#060E20] border-white/10'
                        }`}
                      >
                        <span className="text-[10px] font-mono-score font-bold text-slate-300">
                          D{item.day}
                        </span>
                        {completed ? (
                          <Check className="w-4 h-4 text-emerald-300" />
                        ) : (
                          <SkyCoinIcon className="w-4 h-4" />
                        )}
                        <span className="font-mono-score text-[11px] font-extrabold text-[#FFD24C]">
                          +{item.coins}
                        </span>
                        {item.bonusLabel && (
                          <span className="text-[9px] font-bold text-[#38BDF8] leading-tight">
                            {item.bonusLabel}
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>

                <button
                  type="button"
                  data-testid="claim-daily-streak-btn"
                  disabled={streakState.claimedToday}
                  onClick={() => {
                    onClaimDailyStreak();
                    setRewardBanner(
                      `Day ${streakState.nextClaimDay} Streak Bonus claimed: +${streakState.nextReward.coins} Sky Coins${streakState.nextReward.bonusLabel ? ` (${streakState.nextReward.bonusLabel})` : ''}!`,
                    );
                  }}
                  className={`w-full py-3 px-4 rounded-2xl font-display font-extrabold text-sm flex items-center justify-center gap-2 transition-all ${
                    streakState.claimedToday
                      ? 'bg-[#060E20] border border-emerald-400/40 text-emerald-300 cursor-not-allowed'
                      : 'neo-btn-volt cursor-pointer'
                  }`}
                >
                  {streakState.claimedToday ? (
                    <>
                      <Check className="w-4 h-4" />
                      <span>Today’s Day {streakState.nextClaimDay} Bonus Claimed</span>
                    </>
                  ) : (
                    <>
                      <Gift className="w-4 h-4" />
                      <span>
                        Claim Day {streakState.nextClaimDay} Bonus (+
                        {streakState.nextReward.coins} Coins)
                      </span>
                    </>
                  )}
                </button>
              </section>

              {/* Tactical Pre-Flight Boosters Inventory */}
              <section className="neo-card rounded-3xl p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Flame className="w-5 h-5 text-[#F5B700]" />
                    <h2 className="font-display text-base font-extrabold text-white">
                      Your Tactical Flight Boosters
                    </h2>
                  </div>
                  <span className="text-[11px] font-mono-score text-[#38BDF8]">
                    Arm on Launch Screen
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2.5">
                  <div className="rounded-2xl bg-[#060E20] border border-[#38BDF8]/30 p-3 text-center">
                    <Shield className="w-5 h-5 text-[#38BDF8] mx-auto" />
                    <div className="font-mono-score text-xl font-extrabold text-white mt-1">
                      {profile.boosters?.shield ?? 0}
                    </div>
                    <div className="text-[11px] font-bold text-[#7DD3FC]">
                      Start Shield
                    </div>
                    <div className="text-[10px] text-slate-400">
                      12s Barrier
                    </div>
                  </div>

                  <div className="rounded-2xl bg-[#060E20] border border-[#F5B700]/35 p-3 text-center">
                    <Magnet className="w-5 h-5 text-[#FFD24C] mx-auto" />
                    <div className="font-mono-score text-xl font-extrabold text-white mt-1">
                      {profile.boosters?.magnet ?? 0}
                    </div>
                    <div className="text-[11px] font-bold text-[#FFD24C]">
                      Coin Magnet
                    </div>
                    <div className="text-[10px] text-slate-400">
                      16s Pull Aura
                    </div>
                  </div>

                  <div className="rounded-2xl bg-[#060E20] border border-amber-400/35 p-3 text-center">
                    <Zap className="w-5 h-5 text-amber-300 mx-auto" />
                    <div className="font-mono-score text-xl font-extrabold text-white mt-1">
                      {profile.boosters?.doubleCoins ?? 0}
                    </div>
                    <div className="text-[11px] font-bold text-amber-300">
                      2x Payout
                    </div>
                    <div className="text-[10px] text-slate-400">
                      Double Coins
                    </div>
                  </div>
                </div>
              </section>
            </div>
          </div>

          {/* Row 2: Star Milestone Treasure Chests */}
          <section
            data-testid="milestone-chests-panel"
            className="neo-card rounded-3xl p-5 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-[#F5B700]/15 border border-[#F5B700]/50 flex items-center justify-center text-[#FFD24C]">
                  <Star className="w-5 h-5 fill-[#F5B700]" />
                </div>
                <div>
                  <h2 className="font-display text-lg font-extrabold text-white">
                    Saga Star Treasure Chests
                  </h2>
                  <p className="text-xs text-slate-300">
                    Earn stars across unlimited Saga Levels to unlock massive royal vaults
                  </p>
                </div>
              </div>

              <div className="px-3 py-1.5 rounded-xl bg-[#060E20] border border-[#F5B700]/45 font-mono-score text-xs font-extrabold text-[#FFD24C]">
                ★ {totalStars} Stars Earned
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              {MILESTONE_CHESTS.map((chest) => {
                const isClaimed = claimedChestsSet.has(chest.id);
                const isReady = !isClaimed && totalStars >= chest.requiredStars;
                const progressRatio = Math.min(
                  1,
                  totalStars / chest.requiredStars,
                );
                const boosterSummary = [
                  chest.boosters.shield ? `${chest.boosters.shield}x Shield` : null,
                  chest.boosters.magnet ? `${chest.boosters.magnet}x Magnet` : null,
                  chest.boosters.doubleCoins
                    ? `${chest.boosters.doubleCoins}x 2xCoins`
                    : null,
                ]
                  .filter(Boolean)
                  .join(' · ');

                return (
                  <div
                    key={chest.id}
                    className={`rounded-2xl p-3.5 border flex flex-col justify-between gap-3 ${
                      isReady
                        ? 'bg-gradient-to-b from-[#F5B700]/20 to-[#09152E] border-[#FFD24C] shadow-[0_6px_18px_rgba(245,183,0,0.2)]'
                        : isClaimed
                          ? 'bg-[#071329] border-emerald-400/35 opacity-80'
                          : 'bg-[#060E20] border-white/10'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-mono-score text-xs font-extrabold text-[#FFD24C]">
                          {chest.requiredStars}★ Goal
                        </span>
                        {isClaimed ? (
                          <Check className="w-4 h-4 text-emerald-300" />
                        ) : !isReady ? (
                          <Lock className="w-3.5 h-3.5 text-slate-400" />
                        ) : (
                          <Gift className="w-4 h-4 text-[#FFD24C]" />
                        )}
                      </div>
                      <h3 className="font-display font-extrabold text-sm text-white mt-1">
                        {chest.title}
                      </h3>
                      <div className="mt-1.5 flex items-center gap-1 font-mono-score text-xs font-extrabold text-[#FFD24C]">
                        <SkyCoinIcon className="w-3.5 h-3.5" />
                        <span>+{chest.rewardCoins}</span>
                      </div>
                      {boosterSummary && (
                        <div className="text-[10px] font-semibold text-[#38BDF8] mt-0.5">
                          + {boosterSummary}
                        </div>
                      )}
                      <div className="mt-2 h-1.5 rounded-full bg-[#0D1E42] overflow-hidden">
                        <div
                          className={`h-full ${
                            isReady || isClaimed ? 'bg-[#F5B700]' : 'bg-[#38BDF8]/70'
                          }`}
                          style={{ width: `${Math.round(progressRatio * 100)}%` }}
                        />
                      </div>
                    </div>

                    <button
                      type="button"
                      data-testid={`claim-chest-${chest.id}`}
                      disabled={!isReady}
                      onClick={() => {
                        onClaimChest(chest.id);
                        setRewardBanner(
                          `Opened ${chest.title}: +${chest.rewardCoins} Sky Coins${boosterSummary ? ` & ${boosterSummary}` : ''}!`,
                        );
                      }}
                      className={`w-full py-2 px-2.5 rounded-xl font-display font-extrabold text-xs transition-all ${
                        isClaimed
                          ? 'bg-emerald-500/15 border border-emerald-400/40 text-emerald-300 cursor-default'
                          : isReady
                            ? 'neo-btn-volt cursor-pointer'
                            : 'bg-[#0C1936] border border-white/10 text-slate-400 cursor-not-allowed'
                      }`}
                    >
                      {isClaimed
                        ? 'Opened'
                        : isReady
                          ? 'Open Chest'
                          : `${Math.max(0, chest.requiredStars - totalStars)}★ Left`}
                    </button>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
