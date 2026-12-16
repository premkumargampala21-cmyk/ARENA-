import React from 'react';
import {
  Crown,
  ExternalLink,
  Medal,
  Radio,
  Swords,
  Trophy,
  UserCheck,
  X,
} from 'lucide-react';
import { DEFAULT_PILOT_AVATAR_URL, DIFFICULTY_CONFIGS } from '../game/config';
import { computeGlobalLeaderboardPage } from '../game/rules';
import { sanitizeSafeImageSrc } from '../game/sanitize';
import { GlobalLeaderboardEntry, WorldPresenceSnapshot } from '../game/types';

interface GlobalLeaderboardSidebarProps {
  entries: GlobalLeaderboardEntry[];
  loading: boolean;
  currentUid: string | null;
  currentPlayerName: string;
  currentBestScore: number;
  currentLocalAvatar: string | null;
  worldPresence: WorldPresenceSnapshot;
  onOpenWorldChallenge: () => void;
  onViewAll: () => void;
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
  hideDesktopSidebar?: boolean;
}

function getRankStyle(rank: number): {
  rowClass: string;
  badgeClass: string;
  scoreClass: string;
} {
  if (rank === 1) {
    return {
      rowClass:
        'bg-gradient-to-r from-[#2B2209] to-[#132957] border border-[#F5B700] shadow-[0_4px_14px_rgba(245,183,0,0.2)]',
      badgeClass: 'bg-[#F5B700] text-[#050C1B] border border-[#FEF08A]',
      scoreClass: 'text-[#FFD24C]',
    };
  }
  if (rank === 2) {
    return {
      rowClass: 'bg-[#0C1D40] border border-[#38BDF8]/55',
      badgeClass: 'bg-slate-200 text-[#050C1B] border border-white',
      scoreClass: 'text-white',
    };
  }
  if (rank === 3) {
    return {
      rowClass: 'bg-[#0A1836] border border-amber-400/50',
      badgeClass: 'bg-amber-500 text-[#050C1B] border border-amber-200',
      scoreClass: 'text-amber-300',
    };
  }
  return {
    rowClass:
      'bg-[#08132B] border border-white/10 hover:border-[#F5B700]/45',
    badgeClass: 'bg-[#050C1B] text-[#38BDF8] border border-[#38BDF8]/30',
    scoreClass: 'text-[#FFD24C]',
  };
}

const LeaderboardPanelContent: React.FC<{
  entries: GlobalLeaderboardEntry[];
  loading: boolean;
  currentUid: string | null;
  currentPlayerName: string;
  currentBestScore: number;
  currentLocalAvatar: string | null;
  worldPresence: WorldPresenceSnapshot;
  onOpenWorldChallenge: () => void;
  onViewAll: () => void;
  onCloseMobile?: () => void;
}> = ({
  entries,
  loading,
  currentUid,
  currentPlayerName,
  currentBestScore,
  currentLocalAvatar,
  worldPresence,
  onOpenWorldChallenge,
  onViewAll,
  onCloseMobile,
}) => {
  const { topTen, personalRank, personalEntry, totalEntries } =
    computeGlobalLeaderboardPage(entries, 'all', currentUid, 1, 10);

  return (
    <div className="h-full flex flex-col bg-[#060F24] border-r-2 border-[#F5B700]/35 text-slate-100 select-none">
      {/* Studio Rail Header */}
      <div className="px-4 py-3.5 border-b border-[#F5B700]/30 bg-[#081530] flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-b from-[#FFD24C] to-[#D99000] border border-[#FEF08A]/70 flex items-center justify-center text-[#050C1B] shrink-0">
            <Trophy className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h2 className="font-display text-sm font-extrabold uppercase tracking-tight text-white truncate">
              Global Top 10
            </h2>
            <p className="text-[11px] font-mono-score text-[#38BDF8] truncate">
              LIVE WORLD RANKINGS
            </p>
          </div>
        </div>
        {onCloseMobile && (
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close leaderboard drawer"
            className="lg:hidden neo-btn-white w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Live World Online Radar + Quick 1v1 Duel */}
      <div
        data-testid="sidebar-world-online"
        className="px-3.5 py-3 border-b border-[#38BDF8]/20 bg-[#091836] space-y-2"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-extrabold text-white">
            <Radio className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span
              data-testid="sidebar-online-count"
              className="font-mono-score text-[#FFD24C]"
            >
              {worldPresence.totalOnline}
            </span>
            <span>Online Worldwide</span>
          </div>
          <button
            type="button"
            data-testid="sidebar-world-challenge-btn"
            onClick={() => {
              onOpenWorldChallenge();
              onCloseMobile?.();
            }}
            className="px-2.5 py-1 rounded-lg bg-[#F5B700] hover:bg-[#FFD24C] active:translate-y-0.5 text-[10px] font-display font-extrabold text-[#050C1B] flex items-center gap-1 cursor-pointer transition-all shrink-0"
          >
            <Swords className="w-3 h-3" />
            <span>1v1 Duel</span>
          </button>
        </div>

        {worldPresence.countries.length > 0 && (
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] font-mono-score font-semibold text-[#7DD3FC]">
            {worldPresence.countries.slice(0, 4).map((c) => (
              <span key={c.countryCode} className="whitespace-nowrap">
                {c.flag} {c.countryCode} {c.count}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Live Top 10 Scroll List */}
      <div className="flex-1 overflow-y-auto vsm-scroll p-3 space-y-2">
        {loading ? (
          <div className="py-10 text-center space-y-2">
            <div className="w-6 h-6 mx-auto rounded-full border-2 border-[#F5B700] border-t-transparent animate-spin" />
            <p className="text-xs font-medium text-slate-300">
              Syncing live global scores…
            </p>
          </div>
        ) : topTen.length === 0 ? (
          <div
            data-testid="sidebar-leaderboard-empty"
            className="my-6 p-5 rounded-2xl bg-[#08132B] border border-dashed border-[#F5B700]/35 text-center"
          >
            <Trophy className="w-8 h-8 mx-auto text-[#F5B700]" />
            <p className="mt-2.5 font-display text-sm font-extrabold text-white">
              No Global Scores Yet
            </p>
            <p className="mt-1 text-xs text-slate-300 leading-relaxed">
              Set the very first verified SKYFACE SAGA record on the live global
              board!
            </p>
          </div>
        ) : (
          topTen.map((entry, idx) => {
            const rank = idx + 1;
            const isSelf = Boolean(currentUid && entry.uid === currentUid);
            const style = getRankStyle(rank);
            const avatarSrc =
              sanitizeSafeImageSrc(entry.photoURL) ||
              (isSelf ? sanitizeSafeImageSrc(currentLocalAvatar) : null) ||
              DEFAULT_PILOT_AVATAR_URL;

            return (
              <div
                key={entry.uid}
                data-testid={`sidebar-rank-${rank}`}
                className={`flex items-center gap-2.5 px-2.5 py-2 rounded-xl transition-colors ${style.rowClass} ${
                  isSelf ? 'ring-2 ring-[#F5B700]' : ''
                }`}
              >
                <div
                  className={`w-7 h-7 rounded-lg font-mono-score text-xs font-extrabold flex items-center justify-center shrink-0 ${style.badgeClass}`}
                >
                  {rank === 1 ? (
                    <Crown className="w-4 h-4" />
                  ) : rank <= 3 ? (
                    <Medal className="w-3.5 h-3.5" />
                  ) : (
                    rank
                  )}
                </div>

                <div className="w-9 h-9 rounded-full overflow-hidden shrink-0 border-2 border-[#F5B700]/60 bg-[#050C1B]">
                  <img
                    src={avatarSrc}
                    alt={`${entry.displayName} avatar`}
                    className="w-full h-full object-cover"
                  />
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-extrabold text-white truncate">
                      {entry.displayName}
                    </span>
                    {isSelf && (
                      <span className="text-[9px] font-mono-score font-extrabold uppercase px-1.5 py-0.5 rounded bg-[#F5B700] text-[#050C1B] shrink-0">
                        You
                      </span>
                    )}
                  </div>
                  <div className="text-[10px] font-mono-score text-slate-300 flex items-center gap-1">
                    <span className="capitalize">
                      {DIFFICULTY_CONFIGS[entry.bestDifficulty]?.name ||
                        entry.bestDifficulty}
                    </span>
                    <span>·</span>
                    <span>{entry.countryCode || 'IN'}</span>
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <div
                    className={`font-mono-score text-base font-extrabold leading-none ${style.scoreClass}`}
                  >
                    {entry.bestScore}
                  </div>
                  <div className="text-[9px] font-mono-score uppercase tracking-wider text-slate-400 mt-0.5">
                    PTS
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Personal Rank Royal Footer */}
      <div className="p-3 border-t border-[#F5B700]/30 bg-[#081530] space-y-2">
        <div className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl bg-[#050C1B] border border-[#38BDF8]/30 text-white">
          <div className="flex items-center gap-2 min-w-0">
            <UserCheck className="w-4 h-4 text-[#FFD24C] shrink-0" />
            <div className="min-w-0">
              <div className="text-[10px] font-mono-score uppercase tracking-wider text-[#38BDF8]">
                Your Global Rank
              </div>
              <div className="text-xs font-bold text-white truncate">
                {currentPlayerName || 'Unregistered Pilot'}
              </div>
            </div>
          </div>
          <div className="text-right shrink-0">
            <div className="font-mono-score text-sm font-extrabold text-[#FFD24C]">
              {personalRank ? `#${personalRank}` : 'Unranked'}
            </div>
            <div className="text-[10px] font-mono-score text-slate-300">
              Best {personalEntry ? personalEntry.bestScore : currentBestScore}
            </div>
          </div>
        </div>

        <button
          type="button"
          data-testid="sidebar-view-all-btn"
          onClick={() => {
            onViewAll();
            onCloseMobile?.();
          }}
          className="w-full neo-btn-white py-2 px-3 rounded-xl text-xs font-display font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <span>View Full Global Board ({totalEntries})</span>
          <ExternalLink className="w-3.5 h-3.5 text-[#FFD24C]" />
        </button>
      </div>
    </div>
  );
};

export const GlobalLeaderboardSidebar: React.FC<
  GlobalLeaderboardSidebarProps
> = ({
  entries,
  loading,
  currentUid,
  currentPlayerName,
  currentBestScore,
  currentLocalAvatar,
  worldPresence,
  onOpenWorldChallenge,
  onViewAll,
  mobileOpen = false,
  onCloseMobile,
  hideDesktopSidebar = false,
}) => {
  return (
    <>
      {!hideDesktopSidebar && (
        <aside
          data-testid="desktop-global-leaderboard"
          aria-label="Global Top 10 Leaderboard"
          className="hidden lg:flex lg:flex-col w-[300px] xl:w-[328px] shrink-0 h-full z-20"
        >
          <LeaderboardPanelContent
            entries={entries}
            loading={loading}
            currentUid={currentUid}
            currentPlayerName={currentPlayerName}
            currentBestScore={currentBestScore}
            currentLocalAvatar={currentLocalAvatar}
            worldPresence={worldPresence}
            onOpenWorldChallenge={onOpenWorldChallenge}
            onViewAll={onViewAll}
          />
        </aside>
      )}

      {mobileOpen && (
        <div
          data-testid="mobile-leaderboard-drawer"
          className="lg:hidden fixed inset-0 z-50 flex"
        >
          <div className="w-[300px] max-w-[86vw] h-full shadow-2xl">
            <LeaderboardPanelContent
              entries={entries}
              loading={loading}
              currentUid={currentUid}
              currentPlayerName={currentPlayerName}
              currentBestScore={currentBestScore}
              currentLocalAvatar={currentLocalAvatar}
              worldPresence={worldPresence}
              onOpenWorldChallenge={onOpenWorldChallenge}
              onViewAll={onViewAll}
              onCloseMobile={onCloseMobile}
            />
          </div>
          <button
            type="button"
            aria-label="Dismiss global leaderboard"
            onClick={onCloseMobile}
            className="flex-1 bg-[#050C1B]/70"
          />
        </div>
      )}
    </>
  );
};
