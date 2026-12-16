import React, { useRef, useState } from 'react';
import {
  ArrowLeft,
  Award,
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  Crown,
  Image as ImageIcon,
  LogOut,
  Medal,
  Mic,
  Music,
  RefreshCw,
  Shield,
  ShieldAlert,
  Sparkles,
  Trash2,
  Trophy,
  Upload,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  ACHIEVEMENT_DEFS,
  DEFAULT_CAMPUS_BG_URL,
  DEFAULT_COLLEGE_CREST_URL,
  DIFFICULTY_CONFIGS,
  DIFFICULTY_ORDER,
} from '../game/config';
import {
  computeGlobalLeaderboardPage,
  getAchievementProgress,
  validateNickname,
} from '../game/rules';
import { sanitizeSafeImageSrc } from '../game/sanitize';
import {
  AppSettings,
  DifficultyId,
  GlobalLeaderboardEntry,
  PlayerProfile,
} from '../game/types';
import { DIALOGUE_STYLE_META } from '../voice/dialogueCatalog';
import { VoicePreferences } from '../voice/types';
import { cinematicVoiceEngine } from '../voice/voiceEngine';
import { PilotAvatar, VsmCollegeLogo } from './VsmBrandMark';

/* ============================================================================
 * 1. PLAYER PROFILE SCREEN
 * ========================================================================== */
interface ProfileScreenProps {
  profile: PlayerProfile;
  faceAvatarUrl: string | null;
  customLogoUrl: string | null;
  authStatus: {
    uid: string | null;
    signedIn: boolean;
    isAnonymous: boolean;
    email: string | null;
  };
  onUpdateNickname: (nickname: string) => void;
  onLinkGoogle: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onOpenScanner: () => void;
  onResetProgress: () => void;
  onBack: () => void;
}

export const ProfileScreen: React.FC<ProfileScreenProps> = ({
  profile,
  faceAvatarUrl,
  customLogoUrl,
  authStatus,
  onUpdateNickname,
  onLinkGoogle,
  onSignOut,
  onOpenScanner,
  onResetProgress,
  onBack,
}) => {
  const [nicknameInput, setNicknameInput] = useState(profile.nickname);
  const [formError, setFormError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);
  const [confirmingReset, setConfirmingReset] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);

  const handleSaveNickname = (e: React.FormEvent) => {
    e.preventDefault();
    const res = validateNickname(nicknameInput);
    if (!res.valid) {
      setFormError(res.error);
      setSavedNotice(false);
      return;
    }
    setFormError(null);
    onUpdateNickname(res.sanitized);
    setNicknameInput(res.sanitized);
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 2400);
  };

  return (
    <div className="absolute inset-0 z-20 flex items-center justify-center p-3 sm:p-5 neo-dot-grid overflow-y-auto vsm-scroll">
      <div className="w-full max-w-3xl arcade-card rounded-2xl shadow-2xl overflow-hidden my-auto">
        <div className="flex items-center justify-between gap-4 px-5 sm:px-7 py-4 border-b border-[#38BDF8]/20 bg-[#071126]">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onBack}
              aria-label="Back to main menu"
              className="w-10 h-10 rounded-xl bg-[#0F2147] hover:bg-[#17326A] border border-[#38BDF8]/30 flex items-center justify-center text-white transition-colors cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <VsmCollegeLogo customLogoUrl={customLogoUrl} size="sm" />
            <div className="min-w-0">
              <h1 className="font-display text-lg sm:text-xl font-bold text-white truncate">
                Player Profile
              </h1>
              <p className="text-xs text-[#38BDF8] truncate">
                Global arcade identity, cloud account &amp; career stats
              </p>
            </div>
          </div>

          <span className="font-mono-score text-xs text-[#FFD24C] whitespace-nowrap shrink-0">
            ID {profile.playerId}
          </span>
        </div>

        <div className="p-5 sm:p-6 space-y-5 max-h-[78vh] overflow-y-auto vsm-scroll">
          {/* Identity & Nickname Editor */}
          <div className="rounded-xl bg-[#0B1A3A] border border-[#38BDF8]/25 p-5 flex flex-col sm:flex-row items-start sm:items-center gap-5">
            <div className="flex flex-col items-center gap-2 shrink-0">
              <PilotAvatar
                faceUrl={faceAvatarUrl}
                alt={profile.nickname || 'Pilot'}
                sizeClass="w-20 h-20"
                ringClass="border-3 border-[#F5B700] shadow-lg"
              />
              <button
                type="button"
                onClick={onOpenScanner}
                className="text-xs font-semibold text-[#F5B700] hover:text-[#FFD24C] flex items-center gap-1 cursor-pointer"
              >
                <Camera className="w-3.5 h-3.5" />
                Change Photo
              </button>
            </div>

            <form
              onSubmit={handleSaveNickname}
              className="flex-1 w-full space-y-2.5"
            >
              <label
                htmlFor="nickname-input"
                className="block text-xs font-semibold text-slate-300"
              >
                Global Display Name
              </label>
              <div className="flex flex-col sm:flex-row gap-2.5">
                <input
                  id="nickname-input"
                  type="text"
                  maxLength={24}
                  value={nicknameInput}
                  onChange={(e) => setNicknameInput(e.target.value)}
                  placeholder="Enter display name"
                  className="flex-1 rounded-xl bg-[#050C1B] border border-[#38BDF8]/35 focus:border-[#F5B700] focus:outline-none px-3.5 py-2.5 text-sm text-white"
                />
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-[#F5B700] hover:bg-[#FFD24C] text-[#050C1B] font-display font-bold text-sm transition-colors cursor-pointer whitespace-nowrap"
                >
                  Save Name
                </button>
              </div>
              {formError && (
                <p role="alert" className="text-xs text-rose-300">
                  {formError}
                </p>
              )}
              {savedNotice && (
                <p
                  role="status"
                  className="text-xs text-emerald-300 flex items-center gap-1"
                >
                  <Check className="w-3.5 h-3.5" />
                  Display name updated &amp; synced!
                </p>
              )}
            </form>
          </div>

          {/* Firebase Account Link Card */}
          <div className="rounded-xl bg-[#09152E] border border-[#38BDF8]/25 p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-xs font-bold text-[#38BDF8]">
                Firebase Cloud Account
              </div>
              <div className="text-xs text-slate-300 mt-0.5">
                {authStatus.signedIn
                  ? authStatus.isAnonymous
                    ? 'Anonymous Guest Session — link Google to keep your global rank across devices.'
                    : `Linked with ${authStatus.email || 'Google Account'}`
                  : 'Not signed in yet — sign in with Google to save global leaderboard scores.'}
              </div>
            </div>

            <div className="flex items-center gap-2">
              {(!authStatus.signedIn || authStatus.isAnonymous) && (
                <button
                  type="button"
                  disabled={authBusy}
                  onClick={async () => {
                    setAuthBusy(true);
                    try {
                      await onLinkGoogle();
                    } catch {
                      // Cancelled
                    } finally {
                      setAuthBusy(false);
                    }
                  }}
                  className="px-3.5 py-2 rounded-lg bg-[#0EA5E9] hover:bg-[#38BDF8] text-[#050C1B] font-display font-bold text-xs flex items-center gap-1.5 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>
                    {authBusy
                      ? 'Linking...'
                      : authStatus.isAnonymous
                        ? 'Link Google Account'
                        : 'Sign in with Google'}
                  </span>
                </button>
              )}
              {authStatus.signedIn && !authStatus.isAnonymous && (
                <button
                  type="button"
                  onClick={() => onSignOut().catch(() => {})}
                  className="px-3 py-2 rounded-lg bg-[#0F2147] hover:bg-[#17326A] border border-white/15 text-xs font-semibold text-slate-200 flex items-center gap-1.5 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sign Out</span>
                </button>
              )}
            </div>
          </div>

          {/* 4-Column Career Metrics */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded-xl bg-[#08132B] border border-white/10 p-4">
              <div className="text-xs text-slate-400">Highest Score</div>
              <div className="font-mono-score text-2xl font-extrabold text-[#F5B700] mt-1">
                {profile.highestScore}
              </div>
            </div>
            <div className="rounded-xl bg-[#08132B] border border-white/10 p-4">
              <div className="text-xs text-slate-400">Games Played</div>
              <div className="font-mono-score text-2xl font-extrabold text-white mt-1">
                {profile.gamesPlayed}
              </div>
            </div>
            <div className="rounded-xl bg-[#08132B] border border-white/10 p-4">
              <div className="text-xs text-slate-400">Drones Blasted</div>
              <div className="font-mono-score text-2xl font-extrabold text-[#38BDF8] mt-1">
                {profile.dronesDefeatedTotal}
              </div>
            </div>
            <div className="rounded-xl bg-[#08132B] border border-white/10 p-4">
              <div className="text-xs text-slate-400">Quiz Gates Won</div>
              <div className="font-mono-score text-2xl font-extrabold text-emerald-300 mt-1">
                {profile.quizCorrectTotal}
              </div>
            </div>
          </div>

          {/* Per-Difficulty Best Records */}
          <div className="rounded-xl bg-[#08132B] border border-white/10 p-4">
            <h2 className="font-display font-bold text-sm text-white mb-3">
              Personal Bests by Difficulty
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {DIFFICULTY_ORDER.map((id) => {
                const cfg = DIFFICULTY_CONFIGS[id];
                const unlocked = profile.unlockedLevels.includes(id);
                return (
                  <div
                    key={id}
                    className="rounded-lg bg-[#050C1B] border border-white/10 p-3"
                  >
                    <div className="text-xs font-semibold text-slate-300">
                      {cfg.name}
                    </div>
                    <div className="font-mono-score text-xl font-bold text-white mt-1">
                      {unlocked ? profile.bestByDifficulty[id] : '—'}
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5">
                      {unlocked ? `Target ${cfg.targetScore}` : 'Locked'}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Local Progress Reset */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/10">
            <div className="text-xs text-slate-400">
              Achievements earned:{' '}
              <span className="font-mono-score text-slate-200">
                {profile.achievements.length}/{ACHIEVEMENT_DEFS.length}
              </span>
            </div>

            {!confirmingReset ? (
              <button
                type="button"
                onClick={() => setConfirmingReset(true)}
                className="text-xs font-semibold text-rose-300 hover:text-rose-200 flex items-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Reset Local Device Stats
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <span className="text-xs text-rose-200">
                  Reset local stats?
                </span>
                <button
                  type="button"
                  onClick={() => {
                    onResetProgress();
                    setConfirmingReset(false);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer"
                >
                  Confirm
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmingReset(false)}
                  className="px-3 py-1.5 rounded-lg bg-[#0F2147] text-slate-200 text-xs font-medium cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
 * 2. FULL PAGINATED GLOBAL LEADERBOARD SCREEN (Live Firestore Records Only)
 * ========================================================================== */
interface LeaderboardScreenProps {
  entries: GlobalLeaderboardEntry[];
  loading: boolean;
  currentUid: string | null;
  profile: PlayerProfile;
  faceAvatarUrl: string | null;
  customLogoUrl: string | null;
  onPlayNow: () => void;
  onBack: () => void;
}

export const LeaderboardScreen: React.FC<LeaderboardScreenProps> = ({
  entries,
  loading,
  currentUid,
  profile,
  faceAvatarUrl,
  customLogoUrl,
  onPlayNow,
  onBack,
}) => {
  const [filter, setFilter] = useState<'all' | DifficultyId>('all');
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 10;

  const {
    pageEntries,
    totalEntries,
    totalPages,
    currentPage,
    personalRank,
    personalEntry,
  } = computeGlobalLeaderboardPage(entries, filter, currentUid, page, PAGE_SIZE);

  const filterOptions: { id: 'all' | DifficultyId; label: string }[] = [
    { id: 'all', label: 'All Levels' },
    { id: 'easy', label: 'Easy' },
    { id: 'medium', label: 'Medium' },
    { id: 'hard', label: 'Hard' },
    { id: 'extreme', label: 'Extreme' },
  ];

  const formatDate = (iso: string) => {
    try {
      return new Intl.DateTimeFormat(undefined, {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      }).format(new Date(iso));
    } catch {
      return '—';
    }
  };

  return (
    <div
      data-testid="full-leaderboard-screen"
      className="absolute inset-0 z-20 flex items-center justify-center p-3 sm:p-5 neo-dot-grid overflow-y-auto vsm-scroll"
    >
      <div className="w-full max-w-4xl arcade-card rounded-2xl shadow-2xl overflow-hidden my-auto">
        <div className="flex items-center justify-between gap-4 px-5 sm:px-7 py-4 border-b border-[#38BDF8]/20 bg-[#071126]">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onBack}
              aria-label="Back to main menu"
              className="w-10 h-10 rounded-xl bg-[#0F2147] hover:bg-[#17326A] border border-[#38BDF8]/30 flex items-center justify-center text-white transition-colors cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <VsmCollegeLogo customLogoUrl={customLogoUrl} size="sm" />
            <div className="min-w-0">
              <h1 className="font-display text-base sm:text-xl font-bold text-white truncate">
                Global Leaderboard
              </h1>
              <p className="text-[11px] sm:text-xs text-[#38BDF8] truncate">
                Live server-verified rankings
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onPlayNow}
            className="px-3 sm:px-4 py-1.5 sm:py-2 rounded-xl bg-[#F5B700] hover:bg-[#FFD24C] text-[#050C1B] font-display font-bold text-xs sm:text-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Fly to Rank
          </button>
        </div>

        <div className="p-5 sm:p-6 space-y-4 max-h-[78vh] overflow-y-auto vsm-scroll">
          {/* Interactive Difficulty Filter Tabs */}
          <div
            role="tablist"
            aria-label="Filter leaderboard by difficulty"
            className="flex items-center gap-1.5 p-1 bg-[#060E20] border border-[#38BDF8]/20 rounded-xl overflow-x-auto"
          >
            {filterOptions.map((opt) => {
              const active = filter === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    setFilter(opt.id);
                    setPage(1);
                  }}
                  className={`flex-1 min-w-[78px] px-3 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-[#F5B700] text-[#050C1B]'
                      : 'text-slate-300 hover:text-white hover:bg-[#142A59]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          {/* Personal Global Ranking Section */}
          <div className="rounded-xl bg-[#0B1A3A] border border-[#38BDF8]/35 p-4 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3.5 min-w-0">
              <PilotAvatar
                faceUrl={faceAvatarUrl}
                alt={profile.nickname || 'Pilot'}
                sizeClass="w-12 h-12"
                ringClass="border-2 border-[#F5B700]"
              />
              <div className="min-w-0">
                <div className="text-xs text-[#38BDF8] font-semibold">
                  Your Global Standing
                </div>
                <div className="font-display font-bold text-base text-white truncate">
                  {profile.nickname || 'Unregistered Pilot'}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-6">
              <div>
                <div className="text-[11px] text-slate-400">Global Rank</div>
                <div className="font-mono-score text-xl font-extrabold text-[#F5B700]">
                  {personalRank ? `#${personalRank}` : 'Unranked'}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-400">Best Score</div>
                <div className="font-mono-score text-xl font-extrabold text-white">
                  {personalEntry
                    ? personalEntry.bestScore
                    : profile.highestScore}
                </div>
              </div>
              <div className="hidden sm:block">
                <div className="text-[11px] text-slate-400">Total Pilots</div>
                <div className="font-mono-score text-xl font-extrabold text-slate-200">
                  {totalEntries}
                </div>
              </div>
            </div>
          </div>

          {/* Paginated Table or Honest Empty State */}
          {loading ? (
            <div className="py-12 text-center text-sm text-slate-300">
              Loading live global rankings...
            </div>
          ) : pageEntries.length === 0 ? (
            <div className="rounded-xl bg-[#060E20] border border-dashed border-[#38BDF8]/30 p-8 text-center">
              <Trophy className="w-10 h-10 text-[#F5B700] mx-auto mb-3 opacity-80" />
              <h2 className="font-display text-lg font-bold text-white">
                No Global Records Yet
                {filter !== 'all'
                  ? ` in ${DIFFICULTY_CONFIGS[filter].name}`
                  : ''}
              </h2>
              <p className="text-sm text-slate-300 mt-1 max-w-md mx-auto">
                Only real server-validated runs appear here — zero fake or
                placeholder scores. Complete a flight to claim Rank #1!
              </p>
              <button
                type="button"
                onClick={onPlayNow}
                className="mt-4 px-5 py-2.5 rounded-xl bg-[#F5B700] hover:bg-[#FFD24C] text-[#050C1B] font-display font-bold text-sm cursor-pointer"
              >
                Start First Flight
              </button>
            </div>
          ) : (
            <>
              <div className="rounded-xl bg-[#060E20] border border-white/10 overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-white/10 text-[11px] font-semibold text-slate-400">
                      <th className="py-3 px-4">Rank</th>
                      <th className="py-3 px-4">Player</th>
                      <th className="py-3 px-4">Tier / Mode</th>
                      <th className="py-3 px-4 text-right">High Score</th>
                      <th className="py-3 px-4 text-right">Updated</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5 text-sm">
                    {pageEntries.map((entry, idx) => {
                      const rank = (currentPage - 1) * PAGE_SIZE + idx + 1;
                      const isSelf = Boolean(
                        currentUid && entry.uid === currentUid,
                      );
                      return (
                        <tr
                          key={entry.uid}
                          className={
                            isSelf
                              ? 'bg-[#0EA5E9]/16'
                              : rank === 1
                                ? 'bg-[#F5B700]/10'
                                : 'hover:bg-white/[0.02]'
                          }
                        >
                          <td className="py-3 px-4 font-mono-score font-bold">
                            <span
                              className={`inline-flex items-center gap-1 ${
                                rank === 1
                                  ? 'text-[#F5B700]'
                                  : rank === 2
                                    ? 'text-slate-200'
                                    : rank === 3
                                      ? 'text-amber-400'
                                      : 'text-slate-400'
                              }`}
                            >
                              {rank === 1 && <Crown className="w-4 h-4" />}
                              {rank === 2 && <Medal className="w-4 h-4" />}
                              {rank === 3 && <Medal className="w-4 h-4" />}
                              #{rank}
                            </span>
                          </td>
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-2.5">
                              <PilotAvatar
                                faceUrl={
                                  entry.photoURL ||
                                  (isSelf ? faceAvatarUrl : null)
                                }
                                alt={entry.displayName}
                                sizeClass="w-8 h-8"
                                ringClass={
                                  rank === 1
                                    ? 'border-2 border-[#F5B700]'
                                    : 'border border-[#38BDF8]/60'
                                }
                              />
                              <div className="min-w-0">
                                <div className="font-semibold text-white truncate flex items-center gap-1.5">
                                  <span>{entry.displayName}</span>
                                  {isSelf && (
                                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#0EA5E9] text-[#050C1B]">
                                      YOU
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-4 text-xs text-slate-300 capitalize">
                            {DIFFICULTY_CONFIGS[entry.bestDifficulty]?.name ||
                              entry.bestDifficulty}{' '}
                            · {entry.bestMode}
                          </td>
                          <td className="py-3 px-4 text-right font-mono-score font-extrabold text-[#FFD24C]">
                            {entry.bestScore}
                          </td>
                          <td className="py-3 px-4 text-right text-xs text-slate-400 whitespace-nowrap">
                            {formatDate(entry.updatedAt)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Pagination Controls */}
              {totalPages > 1 && (
                <div className="flex items-center justify-between text-xs text-slate-300">
                  <span>
                    Page {currentPage} of {totalPages} ({totalEntries} global
                    pilots)
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={currentPage <= 1}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                      className="px-3 py-1.5 rounded-lg bg-[#0F2147] hover:bg-[#17326A] disabled:opacity-40 border border-white/15 flex items-center gap-1 cursor-pointer"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                      Prev
                    </button>
                    <button
                      type="button"
                      disabled={currentPage >= totalPages}
                      onClick={() =>
                        setPage((p) => Math.min(totalPages, p + 1))
                      }
                      className="px-3 py-1.5 rounded-lg bg-[#0F2147] hover:bg-[#17326A] disabled:opacity-40 border border-white/15 flex items-center gap-1 cursor-pointer"
                    >
                      Next
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </>
          )}

          <div className="rounded-xl bg-[#060E20] border border-[#38BDF8]/20 p-3 flex items-start gap-2.5 text-xs text-slate-300">
            <Shield className="w-4 h-4 text-[#38BDF8] shrink-0 mt-0.5" />
            <span>
              All submitted scores are verified through single-use server
              flight sessions and protected by Firebase Firestore Security
              Rules.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
 * 3. ACHIEVEMENTS SCREEN
 * ========================================================================== */
interface AchievementsScreenProps {
  profile: PlayerProfile;
  hasCustomFace: boolean;
  hasCustomBackground: boolean;
  customLogoUrl: string | null;
  onBack: () => void;
}

export const AchievementsScreen: React.FC<AchievementsScreenProps> = ({
  profile,
  hasCustomFace,
  hasCustomBackground,
  customLogoUrl,
  onBack,
}) => {
  const unlockedMap = new Map(
    profile.achievements.map((a) => [a.id, a.unlockedAt]),
  );

  return (
    <div className="absolute inset-0 z-20 flex items-center justify-center p-3 sm:p-5 neo-dot-grid overflow-y-auto vsm-scroll">
      <div className="w-full max-w-4xl arcade-card rounded-2xl shadow-2xl overflow-hidden my-auto">
        <div className="flex items-center justify-between gap-4 px-5 sm:px-7 py-4 border-b border-[#38BDF8]/20 bg-[#071126]">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onBack}
              aria-label="Back to main menu"
              className="w-10 h-10 rounded-xl bg-[#0F2147] hover:bg-[#17326A] border border-[#38BDF8]/30 flex items-center justify-center text-white transition-colors cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <VsmCollegeLogo customLogoUrl={customLogoUrl} size="sm" />
            <div className="min-w-0">
              <h1 className="font-display text-lg sm:text-xl font-bold text-white truncate">
                SKYFACE SAGA Achievements
              </h1>
              <p className="text-xs text-[#38BDF8] truncate">
                Master unlimited Sky Saga levels, Action Blaster, and Sky Quiz milestones
              </p>
            </div>
          </div>

          <span className="font-mono-score text-xs font-bold text-[#FFD24C] whitespace-nowrap shrink-0">
            {profile.achievements.length}/{ACHIEVEMENT_DEFS.length} Earned
          </span>
        </div>

        <div className="p-5 sm:p-6 grid grid-cols-1 md:grid-cols-2 gap-3.5 max-h-[74vh] overflow-y-auto vsm-scroll">
          {ACHIEVEMENT_DEFS.map((def) => {
            const unlockedAt = unlockedMap.get(def.id);
            const isUnlocked = Boolean(unlockedAt);
            const current = getAchievementProgress(def.metric, profile, {
              hasCustomFace,
              hasCustomBackground,
            });
            const pct = Math.min(
              100,
              Math.round((current / def.targetValue) * 100),
            );

            return (
              <div
                key={def.id}
                className={`rounded-xl p-4 border flex flex-col justify-between gap-3 ${
                  isUnlocked
                    ? 'bg-[#0E2142] border-[#F5B700]/55'
                    : 'bg-[#060E20] border-white/10'
                }`}
              >
                <div className="flex items-start gap-3">
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                      isUnlocked
                        ? 'bg-[#F5B700] text-[#050C1B]'
                        : 'bg-[#050C1B] text-slate-500 border border-white/10'
                    }`}
                  >
                    <Award className="w-5 h-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="font-display font-bold text-sm text-white truncate">
                        {def.title}
                      </h2>
                      <span
                        className={`text-[11px] font-semibold shrink-0 ${
                          isUnlocked ? 'text-emerald-300' : 'text-[#38BDF8]'
                        }`}
                      >
                        {isUnlocked ? 'Unlocked' : def.category}
                      </span>
                    </div>
                    <p className="text-xs text-slate-300 mt-0.5 leading-relaxed">
                      {def.description}
                    </p>
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1">
                    <span>
                      {isUnlocked && unlockedAt
                        ? `Earned ${new Date(unlockedAt).toLocaleDateString()}`
                        : 'Progress'}
                    </span>
                    <span className="font-mono-score text-slate-200">
                      {Math.min(current, def.targetValue)}/{def.targetValue}
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-[#050C1B] overflow-hidden">
                    <div
                      className={`h-full ${isUnlocked ? 'bg-[#F5B700]' : 'bg-[#38BDF8]/60'}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
 * 4. SETTINGS & BRANDING SCREEN
 * ========================================================================== */
interface SettingsScreenProps {
  settings: AppSettings;
  voicePrefs: VoicePreferences;
  campusBgUrl: string | null;
  customLogoUrl: string | null;
  customGameLogoUrl: string | null;
  isAdmin: boolean;
  onUpdateSettings: (next: AppSettings) => void;
  onToggleVoiceEnabled: (enabled: boolean) => void;
  onOpenVoiceStudio: () => void;
  onUpdateCampusBg: (dataUrl: string | null) => void;
  onUpdateCollegeLogo: (dataUrl: string | null) => void;
  onUpdateGameLogo: (dataUrl: string | null) => void;
  onOpenScanner: () => void;
  onOpenAdmin: () => void;
  onBack: () => void;
}

export const SettingsScreen: React.FC<SettingsScreenProps> = ({
  settings,
  voicePrefs,
  campusBgUrl,
  customLogoUrl,
  customGameLogoUrl,
  isAdmin,
  onUpdateSettings,
  onToggleVoiceEnabled,
  onOpenVoiceStudio,
  onUpdateCampusBg,
  onUpdateCollegeLogo,
  onUpdateGameLogo,
  onOpenScanner,
  onOpenAdmin,
  onBack,
}) => {
  const bgInputRef = useRef<HTMLInputElement | null>(null);
  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const gameLogoInputRef = useRef<HTMLInputElement | null>(null);
  const [uploadStatus, setUploadStatus] = useState<string | null>(null);

  const handleImageUpload = (
    e: React.ChangeEvent<HTMLInputElement>,
    maxDim: number,
    onDone: (dataUrl: string) => void,
    label: string,
  ) => {
    const file = e.target.files?.[0];
    if (!file || !file.type.startsWith('image/')) return;

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') return;
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(
          1,
          maxDim / Math.max(img.naturalWidth, img.naturalHeight),
        );
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
        canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const compressed = canvas.toDataURL('image/png');
        onDone(compressed);
        setUploadStatus(`${label} updated and saved.`);
        window.setTimeout(() => setUploadStatus(null), 2800);
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  return (
    <div className="absolute inset-0 z-20 flex items-center justify-center p-3 sm:p-5 neo-dot-grid overflow-y-auto vsm-scroll">
      <div className="w-full max-w-3xl arcade-card rounded-2xl shadow-2xl overflow-hidden my-auto">
        <div className="flex items-center justify-between gap-4 px-5 sm:px-7 py-4 border-b border-[#38BDF8]/20 bg-[#071126]">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onBack}
              aria-label="Back to main menu"
              className="w-10 h-10 rounded-xl bg-[#0F2147] hover:bg-[#17326A] border border-[#38BDF8]/30 flex items-center justify-center text-white transition-colors cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <VsmCollegeLogo customLogoUrl={customLogoUrl} size="sm" />
            <div className="min-w-0">
              <h1 className="font-display text-lg sm:text-xl font-bold text-white truncate">
                Settings, Voice &amp; SkyFace Branding
              </h1>
              <p className="text-xs text-[#38BDF8] truncate">
                Audio, Telugu cinematic voice, and custom SKYFACE SAGA assets
              </p>
            </div>
          </div>

          {isAdmin && (
            <button
              type="button"
              onClick={onOpenAdmin}
              className="px-3 py-2 rounded-lg bg-[#0F2147] hover:bg-[#17326A] border border-[#F5B700]/40 text-xs font-bold text-[#FFD24C] flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              <ShieldAlert className="w-3.5 h-3.5" />
              <span>Admin</span>
            </button>
          )}
        </div>

        <div className="p-5 sm:p-6 space-y-5 max-h-[76vh] overflow-y-auto vsm-scroll">
          {uploadStatus && (
            <div
              role="status"
              className="rounded-xl bg-emerald-500/15 border border-emerald-400/40 px-4 py-3 text-xs text-emerald-100 flex items-center gap-2"
            >
              <Check className="w-4 h-4 text-emerald-300 shrink-0" />
              <span>{uploadStatus}</span>
            </div>
          )}

          {/* Audio & Fun Telugu Roast Voice */}
          <div className="rounded-xl bg-[#0B1A3A] border border-[#38BDF8]/25 p-5 space-y-4">
            <h2 className="font-display font-bold text-base text-white">
              Audio, Music &amp; Telugu Roast Commentary
            </h2>

            {/* Telugu Cinematic Voice Studio Row */}
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-white/10">
              <div className="flex items-start gap-2.5 text-sm font-medium text-white">
                <Mic className="w-4 h-4 text-[#F5B700] shrink-0 mt-0.5" />
                <div>
                  <div>Telugu Cinematic Voice Studio</div>
                  <div className="text-xs text-slate-300 mt-0.5">
                    {voicePrefs.gender === 'female' ? 'Female' : 'Male'} Voice ·{' '}
                    <span className="text-[#FFD24C]">
                      {DIALOGUE_STYLE_META[voicePrefs.style].name}
                    </span>{' '}
                    · {voicePrefs.language === 'te-en' ? 'Telugu + English' : 'Telugu'} ·{' '}
                    {voicePrefs.speed.toFixed(2)}x
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  data-testid="settings-open-voice-studio"
                  onClick={onOpenVoiceStudio}
                  className="px-3.5 py-1.5 rounded-lg bg-[#0EA5E9] hover:bg-[#38BDF8] text-[#050C1B] text-xs font-display font-bold cursor-pointer"
                >
                  Open Voice Studio
                </button>
                <button
                  type="button"
                  onClick={() =>
                    cinematicVoiceEngine.previewVoice(voicePrefs, 'game_start')
                  }
                  className="px-3 py-1.5 rounded-lg bg-[#060E20] hover:bg-[#14294D] border border-[#38BDF8]/40 text-xs font-semibold text-[#38BDF8] cursor-pointer"
                >
                  Test Voice
                </button>
                <button
                  type="button"
                  role="switch"
                  aria-checked={voicePrefs.enabled}
                  onClick={() => onToggleVoiceEnabled(!voicePrefs.enabled)}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                    voicePrefs.enabled
                      ? 'bg-[#F5B700] text-[#050C1B]'
                      : 'bg-[#050C1B] text-slate-400 border border-white/15'
                  }`}
                >
                  {voicePrefs.enabled ? 'On' : 'Off'}
                </button>
              </div>
            </div>

            {/* SFX Row */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-2.5 text-sm font-medium text-white">
                  {settings.sfxEnabled ? (
                    <Volume2 className="w-4 h-4 text-[#38BDF8]" />
                  ) : (
                    <VolumeX className="w-4 h-4 text-slate-400" />
                  )}
                  <span>Arcade Sound Effects</span>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={settings.sfxEnabled}
                  onClick={() =>
                    onUpdateSettings({
                      ...settings,
                      sfxEnabled: !settings.sfxEnabled,
                    })
                  }
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                    settings.sfxEnabled
                      ? 'bg-[#F5B700] text-[#050C1B]'
                      : 'bg-[#050C1B] text-slate-400 border border-white/15'
                  }`}
                >
                  {settings.sfxEnabled ? 'On' : 'Muted'}
                </button>
              </div>
              <input
                type="range"
                aria-label="Sound effects volume"
                min={0}
                max={1}
                step={0.05}
                value={settings.sfxVolume}
                disabled={!settings.sfxEnabled}
                onChange={(e) =>
                  onUpdateSettings({
                    ...settings,
                    sfxVolume: parseFloat(e.target.value),
                  })
                }
                className="w-full accent-[#F5B700] disabled:opacity-40"
              />
            </div>

            {/* Background Music Row */}
            <div className="space-y-2 pt-2 border-t border-white/10">
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-2.5 text-sm font-medium text-white">
                  <Music
                    className={`w-4 h-4 ${
                      settings.musicEnabled ? 'text-[#38BDF8]' : 'text-slate-400'
                    }`}
                  />
                  <span>Background Arcade Music</span>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={settings.musicEnabled}
                  onClick={() =>
                    onUpdateSettings({
                      ...settings,
                      musicEnabled: !settings.musicEnabled,
                    })
                  }
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                    settings.musicEnabled
                      ? 'bg-[#F5B700] text-[#050C1B]'
                      : 'bg-[#050C1B] text-slate-400 border border-white/15'
                  }`}
                >
                  {settings.musicEnabled ? 'On' : 'Muted'}
                </button>
              </div>
              <input
                type="range"
                aria-label="Background music volume"
                min={0}
                max={1}
                step={0.05}
                value={settings.musicVolume}
                disabled={!settings.musicEnabled}
                onChange={(e) =>
                  onUpdateSettings({
                    ...settings,
                    musicVolume: parseFloat(e.target.value),
                  })
                }
                className="w-full accent-[#F5B700] disabled:opacity-40"
              />
            </div>

            {/* Reduced Motion Row */}
            <div className="flex items-center justify-between gap-4 pt-2 border-t border-white/10">
              <div>
                <div className="text-sm font-medium text-white">
                  Reduced Motion Effects
                </div>
                <div className="text-xs text-slate-400">
                  Disables camera shake and heavy particle bursts
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={settings.reducedMotion}
                onClick={() =>
                  onUpdateSettings({
                    ...settings,
                    reducedMotion: !settings.reducedMotion,
                  })
                }
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  settings.reducedMotion
                    ? 'bg-[#F5B700] text-[#050C1B]'
                    : 'bg-[#050C1B] text-slate-300 border border-white/15'
                }`}
              >
                {settings.reducedMotion ? 'Enabled' : 'Standard'}
              </button>
            </div>
          </div>

          {/* Custom Sky Backdrop Upload */}
          <div className="rounded-xl bg-[#0B1A3A] border border-[#38BDF8]/25 p-5 space-y-3.5">
            <div>
              <h2 className="font-display font-bold text-base text-white flex items-center gap-2">
                <ImageIcon className="w-4 h-4 text-[#F5B700]" />
                SKYFACE SAGA Sky Backdrop
              </h2>
              <p className="text-xs text-slate-300 mt-0.5">
                Upload a custom photo as your live flying sky backdrop.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-center gap-4">
              <img
                src={sanitizeSafeImageSrc(campusBgUrl) || DEFAULT_CAMPUS_BG_URL}
                alt="Active SKYFACE SAGA sky backdrop preview"
                className="w-full sm:w-44 h-24 rounded-lg object-cover border border-white/15 shrink-0"
              />
              <div className="flex flex-wrap items-center gap-2.5 w-full">
                <button
                  type="button"
                  onClick={() => bgInputRef.current?.click()}
                  className="px-4 py-2 rounded-lg bg-[#F5B700] hover:bg-[#FFD24C] text-[#050C1B] font-display font-bold text-xs flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Upload Backdrop Photo
                </button>
                {campusBgUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      onUpdateCampusBg(null);
                      setUploadStatus('Restored default SKYFACE SAGA backdrop.');
                    }}
                    className="px-3.5 py-2 rounded-lg bg-[#050C1B] hover:bg-[#17326A] text-slate-200 text-xs font-semibold border border-white/10 flex items-center gap-1.5 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Reset
                  </button>
                )}
              </div>
              <input
                ref={bgInputRef}
                type="file"
                accept="image/*"
                onChange={(e) =>
                  handleImageUpload(
                    e,
                    1400,
                    onUpdateCampusBg,
                    'Sky backdrop',
                  )
                }
                className="hidden"
              />
            </div>
          </div>

          {/* Official SKYFACE SAGA Logo + Title Wordmark + Face Scanner */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            {/* Official SKYFACE SAGA Emblem Logo */}
            <div className="rounded-xl bg-[#0B1A3A] border border-white/10 p-4 flex flex-col justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <img
                  src={sanitizeSafeImageSrc(customLogoUrl) || DEFAULT_COLLEGE_CREST_URL}
                  alt="Official SKYFACE SAGA emblem logo"
                  className="w-11 h-11 rounded-full object-cover border-2 border-[#F5B700] shrink-0"
                />
                <div className="min-w-0">
                  <div className="font-display font-bold text-xs text-white">
                    SKYFACE SAGA Logo
                  </div>
                  <div className="text-[11px] text-slate-400">
                    Official arcade emblem
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => logoInputRef.current?.click()}
                  className="flex-1 px-2.5 py-2 rounded-lg bg-[#050C1B] hover:bg-[#17326A] text-[#38BDF8] text-xs font-semibold border border-[#38BDF8]/35 flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Upload
                </button>
                {customLogoUrl && (
                  <button
                    type="button"
                    onClick={() => onUpdateCollegeLogo(null)}
                    className="px-2.5 py-2 rounded-lg bg-[#050C1B] text-slate-300 text-xs border border-white/10 cursor-pointer"
                  >
                    Reset
                  </button>
                )}
              </div>
              <input
                ref={logoInputRef}
                type="file"
                accept="image/*"
                onChange={(e) =>
                  handleImageUpload(
                    e,
                    360,
                    onUpdateCollegeLogo,
                    'SKYFACE SAGA Emblem Logo',
                  )
                }
                className="hidden"
              />
            </div>

            {/* Official Game Title Banner Logo */}
            <div className="rounded-xl bg-[#0B1A3A] border border-white/10 p-4 flex flex-col justify-between gap-3">
              <div>
                <div className="font-display font-bold text-xs text-white">
                  Game Title Logo
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  {customGameLogoUrl
                    ? 'Custom game logo active'
                    : 'Upload custom SKYFACE SAGA wordmark'}
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => gameLogoInputRef.current?.click()}
                  className="flex-1 px-2.5 py-2 rounded-lg bg-[#050C1B] hover:bg-[#17326A] text-[#F5B700] text-xs font-semibold border border-[#F5B700]/35 flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Upload
                </button>
                {customGameLogoUrl && (
                  <button
                    type="button"
                    onClick={() => onUpdateGameLogo(null)}
                    className="px-2.5 py-2 rounded-lg bg-[#050C1B] text-slate-300 text-xs border border-white/10 cursor-pointer"
                  >
                    Reset
                  </button>
                )}
              </div>
              <input
                ref={gameLogoInputRef}
                type="file"
                accept="image/*"
                onChange={(e) =>
                  handleImageUpload(
                    e,
                    640,
                    onUpdateGameLogo,
                    'SKYFACE SAGA Game Logo',
                  )
                }
                className="hidden"
              />
            </div>

            {/* Face Scanner Shortcut */}
            <div className="rounded-xl bg-[#0B1A3A] border border-white/10 p-4 flex flex-col justify-between gap-3">
              <div>
                <div className="font-display font-bold text-xs text-white">
                  Flying Face Avatar
                </div>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Update selfie or upload a new photo anytime.
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenScanner}
                className="w-full px-3 py-2 rounded-lg bg-[#F5B700] hover:bg-[#FFD24C] text-[#050C1B] font-display font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Camera className="w-3.5 h-3.5" />
                Face Studio
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
