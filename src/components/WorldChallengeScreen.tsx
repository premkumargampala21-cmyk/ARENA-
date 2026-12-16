import React from 'react';
import {
  ArrowLeft,
  Globe2,
  Play,
  Radio,
  RefreshCw,
  Swords,
  Trophy,
  Users,
} from 'lucide-react';
import { GAME_MODE_CONFIGS, getSagaLevelConfig } from '../game/config';
import { getCountryInfo } from '../game/worldChallenge';
import {
  PlayerProfile,
  WorldChallengeMatch,
  WorldPresenceSnapshot,
} from '../game/types';
import { CoinBalanceBadge, SkyCoinIcon } from './ShopAndTasksScreens';
import { PilotAvatar, VsmCollegeLogo } from './VsmBrandMark';

interface WorldChallengeScreenProps {
  profile: PlayerProfile;
  faceAvatarUrl: string | null;
  customLogoUrl: string | null;
  worldPresence: WorldPresenceSnapshot;
  currentMatch: WorldChallengeMatch | null;
  loadingMatch: boolean;
  claimableTasksCount: number;
  onRerollMatch: () => void;
  onAcceptChallenge: (match: WorldChallengeMatch) => void;
  onOpenShop: () => void;
  onBack: () => void;
}

export const WorldChallengeScreen: React.FC<WorldChallengeScreenProps> = ({
  profile,
  faceAvatarUrl,
  customLogoUrl,
  worldPresence,
  currentMatch,
  loadingMatch,
  claimableTasksCount,
  onRerollMatch,
  onAcceptChallenge,
  onOpenShop,
  onBack,
}) => {
  const playerCountry = getCountryInfo(profile.countryCode);
  const matchLevel = currentMatch
    ? getSagaLevelConfig(currentMatch.levelNumber)
    : null;
  const matchMode = currentMatch
    ? GAME_MODE_CONFIGS[currentMatch.gameMode]
    : null;

  const sourceLabel =
    currentMatch?.source === 'online_player'
      ? 'Live Online Player'
      : currentMatch?.source === 'global_leaderboard'
        ? 'Global Leaderboard Rival'
        : 'Random World Circuit';

  return (
    <div
      data-testid="world-challenge-screen"
      className="absolute inset-0 z-20 flex flex-col neo-dot-grid overflow-hidden"
    >
      {/* Top Studio Header */}
      <header className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-3.5 border-b-2 border-[#F5B700]/35 bg-[#071126] shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            data-testid="world-challenge-back-btn"
            onClick={onBack}
            aria-label="Back to main menu"
            className="neo-btn-white w-10 h-10 rounded-xl flex items-center justify-center text-[#FFD24C] cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <VsmCollegeLogo customLogoUrl={customLogoUrl} size="sm" />
          <div className="min-w-0">
            <h1 className="font-display text-xl sm:text-2xl font-extrabold tracking-tight text-white leading-none truncate">
              WORLD <span className="text-[#F5B700]">CHALLENGES</span>
            </h1>
            <p className="text-[11px] font-mono-score text-[#38BDF8] truncate">
              1V1 RANDOM GLOBAL DUELS · LIVE WORLD LOBBY
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div
            data-testid="world-online-header-count"
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0D1E42] border border-[#38BDF8]/40 text-white text-xs font-bold"
          >
            <Radio className="w-3.5 h-3.5 text-emerald-400" />
            <span className="font-mono-score text-[#FFD24C]">
              {worldPresence.totalOnline}
            </span>
            <span>Online Worldwide</span>
          </div>

          <CoinBalanceBadge
            coins={profile.coins}
            claimableTasks={claimableTasksCount}
            onClick={onOpenShop}
            compact
          />
        </div>
      </header>

      {/* Main Content */}
      <div className="flex-1 overflow-y-auto vsm-scroll px-4 sm:px-6 py-5">
        <div className="max-w-4xl mx-auto space-y-5">
          {/* Live World Online Players Strip */}
          <section
            data-testid="world-online-countries-panel"
            className="neo-card rounded-3xl p-4 sm:p-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[#38BDF8]/15 border border-[#38BDF8]/50 flex items-center justify-center">
                  <Globe2 className="w-5 h-5 text-[#38BDF8]" />
                </div>
                <div>
                  <h2 className="font-display text-base font-extrabold text-white">
                    Live Players Online Around the World
                  </h2>
                  <p className="text-xs text-slate-300">
                    Real-time pilots active in SKYFACE SAGA right now
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1.5 text-sm font-mono-score font-extrabold text-[#FFD24C]">
                <Users className="w-4 h-4 text-emerald-400" />
                <span>
                  {worldPresence.totalOnline}{' '}
                  {worldPresence.totalOnline === 1 ? 'Player' : 'Players'} Online
                </span>
              </div>
            </div>

            {worldPresence.countries.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {worldPresence.countries.map((c) => (
                  <div
                    key={c.countryCode}
                    className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#060E20] border border-[#38BDF8]/25 text-xs"
                  >
                    <span className="text-base leading-none">{c.flag}</span>
                    <span className="font-bold text-white">
                      {c.countryName}
                    </span>
                    <span className="font-mono-score font-extrabold text-[#FFD24C]">
                      {c.count}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-xs text-slate-300">
                Connecting to live world lobby…
              </div>
            )}
          </section>

          {/* 1v1 Random World Rival Match Card */}
          <section
            data-testid="world-challenge-card"
            className="neo-card rounded-3xl p-5 sm:p-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-white/10">
              <div className="flex items-center gap-2">
                <Swords className="w-5 h-5 text-[#FFD24C]" />
                <span className="font-display text-lg font-extrabold text-white">
                  Random World 1v1 Matchup
                </span>
              </div>

              <button
                type="button"
                data-testid="world-challenge-reroll-btn"
                disabled={loadingMatch}
                onClick={onRerollMatch}
                className="neo-btn-white px-3.5 py-2 rounded-xl text-xs font-extrabold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 text-[#38BDF8] ${loadingMatch ? 'animate-spin' : ''}`}
                />
                <span>Find Another Rival</span>
              </button>
            </div>

            {loadingMatch || !currentMatch || !matchLevel || !matchMode ? (
              <div className="py-12 text-center space-y-3">
                <div className="w-8 h-8 mx-auto rounded-full border-2 border-[#F5B700] border-t-transparent animate-spin" />
                <p className="text-sm font-bold text-slate-300">
                  Matching a random challenger from around the world…
                </p>
              </div>
            ) : (
              <>
                {/* Split Versus Arena */}
                <div className="mt-5 grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] items-center gap-4">
                  {/* Player Side */}
                  <div className="rounded-2xl bg-[#050C1B] text-white border border-[#38BDF8]/45 p-4 flex items-center gap-3.5">
                    <PilotAvatar
                      faceUrl={faceAvatarUrl}
                      alt={profile.nickname || 'You'}
                      sizeClass="w-16 h-16"
                      ringClass="border-2 border-[#38BDF8]"
                    />
                    <div className="min-w-0">
                      <div className="text-[11px] font-mono-score font-bold uppercase tracking-wider text-[#38BDF8]">
                        YOU · {playerCountry.flag} {playerCountry.name}
                      </div>
                      <div className="font-display text-lg font-extrabold text-white truncate">
                        {profile.nickname || 'SkyFace Pilot'}
                      </div>
                      <div className="text-xs font-mono-score text-slate-300">
                        Best Score {profile.highestScore}
                      </div>
                    </div>
                  </div>

                  {/* VS Emblem */}
                  <div className="flex flex-col items-center justify-center">
                    <div className="w-12 h-12 rounded-2xl bg-gradient-to-b from-[#FFD24C] to-[#D99000] border-2 border-[#FEF08A]/80 shadow-[0_0_20px_rgba(245,183,0,0.35)] text-[#050C1B] font-display text-xl font-extrabold flex items-center justify-center">
                      VS
                    </div>
                  </div>

                  {/* Random World Challenger Side */}
                  <div
                    data-testid="world-challenge-opponent"
                    className="rounded-2xl bg-gradient-to-br from-[#162F66] to-[#0B1B3D] text-white border border-[#F5B700]/65 p-4 flex items-center gap-3.5"
                  >
                    <div className="w-16 h-16 rounded-full bg-[#050C1B] border-2 border-[#F5B700] flex items-center justify-center text-3xl shrink-0">
                      {currentMatch.opponentFlag}
                    </div>
                    <div className="min-w-0">
                      <div className="text-[11px] font-mono-score font-bold uppercase tracking-wider text-[#FFD24C]">
                        {sourceLabel} · {currentMatch.opponentCountryName}
                      </div>
                      <div className="font-display text-lg font-extrabold text-white truncate">
                        {currentMatch.opponentName}
                      </div>
                      <div className="text-xs font-mono-score font-bold text-[#7DD3FC]">
                        Target to Beat: {currentMatch.targetScore} PTS
                      </div>
                    </div>
                  </div>
                </div>

                {/* Match Stakes Grid */}
                <div className="mt-5 grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="rounded-2xl bg-[#060E20] border border-[#38BDF8]/25 p-3.5">
                    <div className="text-[10px] font-mono-score font-bold uppercase tracking-wider text-slate-400">
                      Assigned Sky Arena
                    </div>
                    <div className="font-display text-sm font-extrabold text-white mt-0.5">
                      Level {matchLevel.levelNumber} · {matchLevel.title}
                    </div>
                    <div className="text-[11px] font-semibold text-[#38BDF8]">
                      {matchLevel.worldName} · {matchMode.shortLabel} Mode
                    </div>
                  </div>

                  <div className="rounded-2xl bg-[#060E20] border border-[#38BDF8]/25 p-3.5">
                    <div className="text-[10px] font-mono-score font-bold uppercase tracking-wider text-slate-400">
                      Victory Goal
                    </div>
                    <div className="font-mono-score text-xl font-extrabold text-white mt-0.5 flex items-center gap-1.5">
                      <Trophy className="w-4 h-4 text-[#FFD24C]" />
                      <span>Score {currentMatch.targetScore}+</span>
                    </div>
                    <div className="text-[11px] text-slate-300">
                      Match or beat rival score to win
                    </div>
                  </div>

                  <div className="rounded-2xl bg-gradient-to-br from-[#F5B700]/20 to-[#060E20] border border-[#F5B700]/65 p-3.5">
                    <div className="text-[10px] font-mono-score font-bold uppercase tracking-wider text-[#FFD24C]">
                      Winner Bonus Reward
                    </div>
                    <div className="font-mono-score text-xl font-extrabold text-[#FFD24C] mt-0.5 flex items-center gap-1.5">
                      <SkyCoinIcon className="w-5 h-5" />
                      <span>+{currentMatch.rewardCoins} Coins</span>
                    </div>
                    <div className="text-[11px] text-slate-300">
                      Added on top of normal flight coins
                    </div>
                  </div>
                </div>

                {/* Accept CTA */}
                <div className="mt-6 flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-3">
                  <button
                    type="button"
                    data-testid="world-challenge-accept-btn"
                    onClick={() => onAcceptChallenge(currentMatch)}
                    className="neo-btn-volt px-7 py-3.5 rounded-2xl font-display font-extrabold text-base tracking-tight flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Play className="w-5 h-5 fill-current" />
                    <span>
                      ACCEPT &amp; FLY CHALLENGE (LVL {currentMatch.levelNumber})
                    </span>
                  </button>
                </div>
              </>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
