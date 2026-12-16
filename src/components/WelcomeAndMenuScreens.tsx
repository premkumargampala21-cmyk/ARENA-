import React from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  Award,
  Camera,
  Crown,
  Disc3,
  Gift,
  Globe2,
  LayoutGrid,
  Magnet,
  Map,
  Mic,
  Play,
  Radio,
  Settings,
  Shield,
  ShieldAlert,
  ShoppingBag,
  Sparkles,
  Star,
  Swords,
  Trophy,
  User,
  UserPlus,
  Zap,
} from 'lucide-react';
import {
  ACHIEVEMENT_DEFS,
  GAME_MODE_CONFIGS,
  GAME_MODE_ORDER,
  getSagaLevelConfig,
} from '../game/config';
import { getPilotRankInfo } from '../game/rewards';
import { getTotalSagaStars } from '../game/rules';
import { getBirdSkinDef, getBirdTrailDef } from '../game/shop';
import {
  ArmedBoosters,
  BoosterId,
  GameModeId,
  PlayerProfile,
  ScreenId,
} from '../game/types';
import { DIALOGUE_STYLE_META } from '../voice/dialogueCatalog';
import { VoicePreferences, VoicePreloadState } from '../voice/types';
import { VOICE_PACK_META } from '../voice/voiceRules';
import { CoinBalanceBadge } from './ShopAndTasksScreens';
import { PilotAvatar, VsmCollegeLogo, VsmTitleLockup } from './VsmBrandMark';

const BoosterSelectorBar: React.FC<{
  profile: PlayerProfile;
  armedBoosters: ArmedBoosters;
  onToggleBooster: (id: BoosterId) => void;
  compact?: boolean;
}> = ({ profile, armedBoosters, onToggleBooster, compact = false }) => {
  const items: {
    id: BoosterId;
    label: string;
    qty: number;
    icon: React.ReactNode;
  }[] = [
    {
      id: 'shield',
      label: 'Shield',
      qty: profile.boosters?.shield ?? 0,
      icon: <Shield className="w-3.5 h-3.5 text-[#38BDF8]" />,
    },
    {
      id: 'magnet',
      label: 'Magnet',
      qty: profile.boosters?.magnet ?? 0,
      icon: <Magnet className="w-3.5 h-3.5 text-[#FFD24C]" />,
    },
    {
      id: 'doubleCoins',
      label: '2x Coins',
      qty: profile.boosters?.doubleCoins ?? 0,
      icon: <Zap className="w-3.5 h-3.5 text-amber-300" />,
    },
  ];

  return (
    <div
      data-testid="booster-selector-bar"
      className={`flex flex-wrap items-center gap-1.5 ${
        compact ? 'justify-center sm:justify-start' : 'justify-start'
      }`}
    >
      <span className="text-[10px] font-mono-score font-bold uppercase tracking-wider text-[#38BDF8] mr-1">
        Boosters:
      </span>
      {items.map((item) => {
        const active = armedBoosters[item.id] && item.qty > 0;
        const disabled = item.qty <= 0;
        return (
          <button
            key={item.id}
            type="button"
            disabled={disabled}
            data-testid={`arm-booster-${item.id}`}
            onClick={() => onToggleBooster(item.id)}
            title={
              disabled
                ? `Win ${item.label} boosters from Daily Spin or Star Chests`
                : active
                  ? `${item.label} armed for next flight`
                  : `Arm ${item.label} for next flight`
            }
            className={`px-2.5 py-1 rounded-xl border text-[11px] font-mono-score font-bold flex items-center gap-1 transition-all ${
              disabled
                ? 'bg-[#050C1B]/70 border-white/10 text-slate-500 cursor-not-allowed'
                : active
                  ? 'bg-[#F5B700] border-[#FEF08A] text-[#050C1B] shadow-[0_0_12px_rgba(245,183,0,0.4)] cursor-pointer'
                  : 'bg-[#0A1836] border-[#38BDF8]/35 text-slate-200 hover:border-[#F5B700] cursor-pointer'
            }`}
          >
            {item.icon}
            <span>{item.label}</span>
            <span className={active ? 'text-[#050C1B]' : 'text-[#FFD24C]'}>
              ×{item.qty}
            </span>
          </button>
        );
      })}
    </div>
  );
};

interface WelcomeScreenProps {
  profile: PlayerProfile;
  faceAvatarUrl: string | null;
  customLogoUrl: string | null;
  customGameLogoUrl: string | null;
  selectedSagaLevel: number;
  selectedMode: GameModeId;
  voicePrefs: VoicePreferences;
  voicePreloadState?: VoicePreloadState;
  claimableTasksCount: number;
  worldOnlineCount: number;
  dailySpinReady: boolean;
  dailyStreakReady: boolean;
  armedBoosters: ArmedBoosters;
  onToggleBooster: (id: BoosterId) => void;
  onSelectMode: (mode: GameModeId) => void;
  onStartPlay: () => void;
  onNavigate: (screen: ScreenId) => void;
  onOpenMobileLeaderboard: () => void;
}

export const WelcomeScreen: React.FC<WelcomeScreenProps> = ({
  profile,
  faceAvatarUrl,
  customLogoUrl,
  customGameLogoUrl,
  selectedSagaLevel,
  selectedMode,
  voicePrefs,
  voicePreloadState,
  claimableTasksCount,
  onStartPlay,
  onNavigate,
}) => {
  const sagaCfg = getSagaLevelConfig(selectedSagaLevel);
  const modeCfg = GAME_MODE_CONFIGS[selectedMode];
  const isAudioPreloading =
    voicePrefs.enabled && voicePreloadState?.status === 'preloading';

  return (
    <div className="absolute inset-0 z-20 flex flex-col justify-between p-4 sm:p-7 pb-3 pointer-events-none">
      {/* Measured left-third contrast scrim keeping central architecture & right-sky mascot clear */}
      <div
        aria-hidden="true"
        className="absolute inset-y-0 left-0 w-full md:w-[62%] bg-gradient-to-r from-[#050C1B]/72 via-[#050C1B]/34 to-transparent pointer-events-none"
      />

      {/* Top Corner Clusters */}
      <div className="relative flex items-center justify-between gap-3 pointer-events-auto">
        <div className="flex items-center gap-2 rounded-xl bg-[#0B1730]/90 border border-[#F5B700]/35 px-2.5 sm:px-3.5 py-2 shadow-[0_8px_22px_rgba(2,6,18,0.55)] min-w-0">
          <VsmCollegeLogo customLogoUrl={customLogoUrl} size="sm" />
          <div className="leading-tight min-w-0">
            <div className="font-display font-extrabold text-xs sm:text-sm text-white tracking-tight whitespace-nowrap">
              SKYFACE <span className="text-[#F5B700]">SAGA</span>
            </div>
            <div className="text-[11px] font-medium text-[#FFD24C] truncate">
              <span className="hidden sm:inline">Unlimited Sky Arcade · </span>
              Lvl {sagaCfg.levelNumber}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <CoinBalanceBadge
            coins={profile.coins}
            claimableTasks={claimableTasksCount}
            onClick={() => onNavigate('shop')}
            testId="welcome-top-right-coins"
          />

          <button
            type="button"
            data-testid="welcome-pilot-btn"
            onClick={() => onNavigate('profile')}
            className="flex items-center gap-2.5 rounded-xl bg-[#0B1730]/90 hover:bg-[#132957] border border-white/15 hover:border-[#F5B700]/65 px-2 sm:px-3 py-1.5 shadow-[0_8px_22px_rgba(2,6,18,0.55)] transition-colors cursor-pointer"
          >
            <PilotAvatar
              faceUrl={faceAvatarUrl}
              alt={profile.nickname || 'Pilot'}
              sizeClass="w-8 h-8"
              ringClass="border-2 border-[#F5B700]"
            />
            <div className="hidden sm:block text-left leading-tight">
              <div className="text-xs font-bold text-white max-w-[120px] truncate">
                {profile.nickname || 'SkyFace Pilot'}
              </div>
              <div className="text-[11px] font-mono-score font-semibold text-slate-300 tabular-nums">
                Best {profile.highestScore}
              </div>
            </div>
          </button>
        </div>
      </div>

      {/* Left-Third Open Scenic Hero Composition */}
      <div className="relative my-auto max-w-lg sm:ml-6 lg:ml-10 pointer-events-auto space-y-4">
        <button
          type="button"
          data-testid="welcome-crest-btn"
          aria-label="Customize pilot face or emblem"
          onClick={() => onNavigate('scanner')}
          title="Tap to customize your flying face or emblem"
          className="inline-flex rounded-full hover:scale-105 active:scale-95 transition-transform cursor-pointer"
        >
          <VsmCollegeLogo
            customLogoUrl={customLogoUrl}
            customGameLogoUrl={customGameLogoUrl}
            size="lg"
          />
        </button>

        <VsmTitleLockup
          customGameLogoUrl={customGameLogoUrl}
          variant="scenic"
        />

        <p className="text-sm sm:text-[15px] text-slate-100/95 leading-relaxed max-w-md drop-shadow-[0_2px_8px_rgba(2,6,18,0.95)]">
          Scan your face, soar across unlimited sky worlds and quiz gates,
          collect coins for bird skins and trails, and climb the global
          rankings.
        </p>

        {/* Clean 3-Button Action Strip matching reference composition */}
        <div className="flex flex-wrap items-center gap-3 pt-1">
          <button
            type="button"
            data-testid="welcome-face-start"
            data-start="true"
            disabled={isAudioPreloading}
            onClick={onStartPlay}
            className="bg-[#F5B700] hover:bg-[#FFD24C] active:translate-y-0.5 text-[#050C1B] font-display font-extrabold text-sm px-5 py-3 rounded-xl shadow-[0_6px_22px_rgba(245,183,0,0.42)] flex items-center gap-2 whitespace-nowrap shrink-0 transition-all cursor-pointer disabled:opacity-70"
          >
            <Play className="w-4 h-4 fill-current shrink-0" />
            <span>
              {isAudioPreloading
                ? 'Preparing Audio…'
                : `Play Level ${sagaCfg.levelNumber}`}
            </span>
          </button>

          <button
            type="button"
            data-testid="welcome-menu-btn"
            onClick={() => onNavigate('menu')}
            className="bg-[#0B1730]/90 hover:bg-[#132957] text-white border border-white/20 hover:border-[#F5B700]/65 font-display font-bold text-sm px-5 py-3 rounded-xl shadow-[0_6px_18px_rgba(2,6,18,0.55)] whitespace-nowrap shrink-0 transition-colors cursor-pointer"
          >
            Main Menu
          </button>

          <button
            type="button"
            data-testid="welcome-scan-btn"
            onClick={() => onNavigate('scanner')}
            className="bg-[#0B1730]/90 hover:bg-[#132957] text-slate-100 border border-white/20 hover:border-[#F5B700]/65 font-display font-bold text-sm px-4 py-3 rounded-xl shadow-[0_6px_18px_rgba(2,6,18,0.55)] flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
          >
            <Camera className="w-4 h-4 text-[#F5B700] shrink-0" />
            <span>Scan Face</span>
          </button>
        </div>
      </div>

      {/* Flat Borderless Bottom Control Hint */}
      <div className="relative flex justify-center pointer-events-none">
        <span className="text-[11px] sm:text-xs font-medium text-white/90 drop-shadow-[0_1px_3px_rgba(0,0,0,0.98)] text-center">
          {modeCfg.controlsHint}
        </span>
      </div>
    </div>
  );
};

interface MainMenuScreenProps {
  profile: PlayerProfile;
  faceAvatarUrl: string | null;
  customLogoUrl: string | null;
  selectedSagaLevel: number;
  selectedMode: GameModeId;
  voicePrefs: VoicePreferences;
  claimableTasksCount: number;
  worldOnlineCount: number;
  dailySpinReady: boolean;
  dailyStreakReady: boolean;
  armedBoosters: ArmedBoosters;
  onToggleBooster: (id: BoosterId) => void;
  isAdmin: boolean;
  onSelectMode: (mode: GameModeId) => void;
  onStartPlay: () => void;
  onNavigate: (screen: ScreenId) => void;
  onOpenMobileLeaderboard: () => void;
  onBack: () => void;
}

export const MainMenuScreen: React.FC<MainMenuScreenProps> = ({
  profile,
  faceAvatarUrl,
  customLogoUrl,
  selectedSagaLevel,
  selectedMode,
  voicePrefs,
  claimableTasksCount,
  worldOnlineCount,
  dailySpinReady,
  dailyStreakReady,
  armedBoosters,
  onToggleBooster,
  isAdmin,
  onSelectMode,
  onStartPlay,
  onNavigate,
  onOpenMobileLeaderboard,
  onBack,
}) => {
  const sagaCfg = getSagaLevelConfig(selectedSagaLevel);
  const modeCfg = GAME_MODE_CONFIGS[selectedMode];
  const totalStars = getTotalSagaStars(profile.sagaProgress);
  const pilotRank = getPilotRankInfo(profile);
  const voiceSummary = voicePrefs.enabled
    ? `${voicePrefs.gender === 'female' ? 'Female' : 'Male'} · ${DIALOGUE_STYLE_META[voicePrefs.style].name}`
    : 'Voice Off';

  const activeSkin = getBirdSkinDef(profile.equippedSkin);
  const activeTrail = getBirdTrailDef(profile.equippedTrail);
  const spinHasAction = dailySpinReady || dailyStreakReady;

  const utilityTiles: {
    id: ScreenId;
    title: string;
    meta: string;
    icon: React.ReactNode;
  }[] = [
    {
      id: 'scanner',
      title: 'Face Scanner',
      meta: faceAvatarUrl ? 'Face Active' : 'Mascot',
      icon: <Camera className="w-4 h-4 text-[#38BDF8]" />,
    },
    {
      id: 'leaderboard',
      title: 'Global Ranks',
      meta: `Best ${profile.highestScore}`,
      icon: <Trophy className="w-4 h-4 text-[#FFD24C]" />,
    },
    {
      id: 'profile',
      title: 'Pilot Profile',
      meta: profile.playerId,
      icon: <User className="w-4 h-4 text-[#38BDF8]" />,
    },
    {
      id: 'achievements',
      title: 'Trophies',
      meta: `${profile.achievements.length}/${ACHIEVEMENT_DEFS.length}`,
      icon: <Award className="w-4 h-4 text-[#F5B700]" />,
    },
    {
      id: 'settings',
      title: 'Settings',
      meta: voiceSummary,
      icon: <Settings className="w-4 h-4 text-slate-200" />,
    },
  ];

  return (
    <div className="absolute inset-0 z-20 flex flex-col neo-dot-grid overflow-hidden">
      {/* Top Studio Header with Back Button */}
      <header className="flex flex-wrap items-center justify-between gap-2.5 px-4 sm:px-6 py-3.5 border-b-2 border-[#F5B700]/35 bg-[#071126] shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            data-testid="menu-back-btn"
            onClick={onBack}
            aria-label="Back to home screen"
            className="neo-btn-white w-10 h-10 rounded-xl flex items-center justify-center text-[#FFD24C] cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <VsmCollegeLogo customLogoUrl={customLogoUrl} size="sm" />
          <div className="min-w-0">
            <h1 className="font-display text-xl sm:text-2xl font-extrabold tracking-tight text-white leading-none truncate">
              SKYFACE <span className="text-[#F5B700]">SAGA</span>
            </h1>
            <p className="text-[11px] font-mono-score font-medium text-[#38BDF8] mt-0.5 truncate">
              ROYAL COMMAND DECK · UNLIMITED LEVELS
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid="menu-world-online-btn"
            onClick={() => onNavigate('challenge')}
            className="neo-btn-white px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Radio className="w-3.5 h-3.5 text-emerald-400" />
            <span className="font-mono-score text-[#FFD24C]">
              {worldOnlineCount}
            </span>
            <span>Online</span>
          </button>

          <button
            type="button"
            onClick={onOpenMobileLeaderboard}
            className="lg:hidden neo-btn-white px-3 py-2 rounded-xl text-xs font-bold cursor-pointer"
          >
            Top 10
          </button>

          <button
            type="button"
            data-testid="menu-voice-studio-btn"
            onClick={() => onNavigate('voiceStudio')}
            className="neo-btn-white px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Mic className="w-3.5 h-3.5 text-[#FFD24C]" />
            <span>Voice</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('register')}
            className="neo-btn-white px-3 py-2 rounded-xl text-xs font-bold hidden sm:flex items-center gap-1.5 cursor-pointer"
          >
            <UserPlus className="w-3.5 h-3.5 text-[#38BDF8]" />
            <span>Pilot</span>
          </button>

          {isAdmin && (
            <button
              type="button"
              data-testid="menu-admin-btn"
              onClick={() => onNavigate('admin')}
              className="px-3 py-2 rounded-xl text-xs font-bold border flex items-center gap-1.5 cursor-pointer transition-colors bg-[#F5B700] border-[#FEF08A] text-[#050C1B]"
            >
              <ShieldAlert className="w-3.5 h-3.5" />
              <span>Admin</span>
            </button>
          )}

          <CoinBalanceBadge
            coins={profile.coins}
            claimableTasks={claimableTasksCount}
            onClick={() => onNavigate('shop')}
            testId="menu-top-right-coins"
          />
        </div>
      </header>

      {/* Main Studio Command Bento */}
      <div className="flex-1 overflow-y-auto vsm-scroll p-4 sm:p-6">
        <div className="max-w-5xl mx-auto space-y-4">
          {/* Pilot Rank Progress Ribbon */}
          <div
            data-testid="menu-pilot-rank-banner"
            className="rounded-2xl bg-[#08132B] border border-[#F5B700]/35 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3"
          >
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-[#F5B700]/15 border border-[#F5B700]/60 flex items-center justify-center text-[#FFD24C]">
                <Crown className="w-4 h-4" />
              </div>
              <div>
                <div className="text-[10px] font-mono-score uppercase tracking-wider text-[#38BDF8]">
                  PILOT RANK TIER {pilotRank.tierIndex}
                </div>
                <div className="font-display font-extrabold text-sm text-white">
                  {pilotRank.title}{' '}
                  <span className="font-mono-score text-xs text-[#FFD24C]">
                    ({pilotRank.points} RP)
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-3 flex-1 max-w-sm">
              <div className="flex-1 h-2 rounded-full bg-[#050C1B] border border-white/10 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-[#38BDF8] to-[#F5B700]"
                  style={{ width: `${pilotRank.progressPct}%` }}
                />
              </div>
              <span className="text-[11px] font-mono-score font-bold text-slate-300 whitespace-nowrap">
                {pilotRank.nextTitle
                  ? `Next: ${pilotRank.nextTitle}`
                  : 'MAX RANK'}
              </span>
            </div>
          </div>

          {/* Bento Row 1: Launch Deck + 24H Daily Spin & World Duel */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Launch Deck */}
            <section className="lg:col-span-6 neo-card-dark rounded-3xl p-5 flex flex-col justify-between gap-4">
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-center gap-4 min-w-0">
                  <button
                    type="button"
                    onClick={onStartPlay}
                    title="Click your face to launch flight!"
                    className="rounded-full p-1 bg-gradient-to-br from-[#FFD24C] to-[#D99000] hover:scale-105 transition-transform cursor-pointer shrink-0"
                  >
                    <PilotAvatar
                      faceUrl={faceAvatarUrl}
                      alt={profile.nickname || 'Pilot'}
                      sizeClass="w-16 h-16"
                      ringClass="border-2 border-[#050C1B]"
                    />
                  </button>
                  <div className="min-w-0">
                    <div className="text-[11px] font-mono-score text-slate-300 flex flex-wrap items-center gap-1.5">
                      <span className="text-[#38BDF8]">{profile.playerId}</span>
                      <span aria-hidden="true">/</span>
                      <span>{profile.gamesPlayed} Flights</span>
                      <span aria-hidden="true">/</span>
                      <span className="text-[#FFD24C]">
                        Best {profile.highestScore}
                      </span>
                    </div>
                    <h2 className="font-display text-2xl font-extrabold text-white truncate mt-0.5">
                      {profile.nickname || 'SkyFace Pilot'}
                    </h2>
                    <p className="text-xs text-slate-300 mt-0.5">
                      Next up: Level {sagaCfg.levelNumber} · {sagaCfg.title}
                    </p>
                  </div>
                </div>
              </div>

              <BoosterSelectorBar
                profile={profile}
                armedBoosters={armedBoosters}
                onToggleBooster={onToggleBooster}
              />

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-white/10">
                <div className="inline-flex items-center p-1 rounded-xl bg-[#050C1B] border border-[#38BDF8]/30">
                  {GAME_MODE_ORDER.map((mId) => {
                    const active = selectedMode === mId;
                    return (
                      <button
                        key={mId}
                        type="button"
                        data-testid={`menu-mode-${mId}`}
                        onClick={() => onSelectMode(mId)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-display font-bold transition-colors cursor-pointer ${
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

                <button
                  type="button"
                  data-start="true"
                  onClick={onStartPlay}
                  className="neo-btn-volt px-5 py-3 rounded-2xl font-display font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>
                    Fly Lvl {sagaCfg.levelNumber} · {modeCfg.shortLabel}
                  </span>
                </button>
              </div>
            </section>

            {/* 24H Daily Spin Wheel Featured Vault */}
            <button
              type="button"
              data-testid="menu-daily-spin-tile"
              onClick={() => onNavigate('spin')}
              className="lg:col-span-3 text-left rounded-3xl bg-gradient-to-br from-[#F5B700] via-[#E5A300] to-[#B97B00] border border-[#FEF08A]/70 shadow-[0_12px_26px_rgba(245,183,0,0.22)] active:translate-y-0.5 p-5 flex flex-col justify-between gap-4 transition-all cursor-pointer group"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="w-11 h-11 rounded-2xl bg-[#050C1B] text-[#FFD24C] flex items-center justify-center shrink-0">
                  <Disc3 className="w-6 h-6" />
                </div>
                <span className="px-2.5 py-1 rounded-lg bg-[#050C1B] text-[#FFD24C] font-mono-score text-[11px] font-extrabold">
                  {spinHasAction ? 'FREE NOW' : '24H TIMER'}
                </span>
              </div>

              <div>
                <div className="text-[10px] font-mono-score font-bold uppercase tracking-[0.16em] text-[#050C1B]/80">
                  DAILY FORTUNE &amp; CHESTS
                </div>
                <h3 className="font-display text-2xl font-extrabold text-[#050C1B] leading-tight mt-0.5">
                  Daily Spin Wheel
                </h3>
                <p className="text-xs font-semibold text-[#050C1B]/85 mt-1 leading-snug">
                  Win up to 750 Coins, 7-Day Streak rewards &amp; Star Chests.
                </p>
              </div>

              <div className="flex items-center justify-between pt-2.5 border-t border-[#050C1B]/20 text-xs font-display font-extrabold text-[#050C1B]">
                <span>{spinHasAction ? 'SPIN & CLAIM' : 'VIEW VAULT'}</span>
                <ArrowUpRight className="w-4 h-4 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
              </div>
            </button>

            {/* World 1v1 Duel Featured Arena Card */}
            <button
              type="button"
              data-testid="menu-world-challenge-tile"
              onClick={() => onNavigate('challenge')}
              className="lg:col-span-3 text-left rounded-3xl bg-gradient-to-br from-[#0EA5E9] to-[#0284C7] border border-[#7DD3FC]/60 shadow-[0_12px_26px_rgba(14,165,233,0.22)] active:translate-y-0.5 p-5 flex flex-col justify-between gap-4 transition-all cursor-pointer group"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="w-11 h-11 rounded-2xl bg-[#050C1B] text-[#38BDF8] flex items-center justify-center shrink-0">
                  <Swords className="w-6 h-6" />
                </div>
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#050C1B] text-white font-mono-score text-[11px] font-bold">
                  <Globe2 className="w-3.5 h-3.5 text-[#38BDF8]" />
                  <span>{worldOnlineCount} Live</span>
                </div>
              </div>

              <div>
                <div className="text-[10px] font-mono-score font-bold uppercase tracking-[0.16em] text-[#050C1B]">
                  RANDOM GLOBAL 1V1
                </div>
                <h3 className="font-display text-2xl font-extrabold text-[#050C1B] leading-tight mt-0.5">
                  World Challenge
                </h3>
                <p className="text-xs font-semibold text-[#050C1B]/85 mt-1 leading-snug">
                  Match a random pilot worldwide &amp; earn bonus coins.
                </p>
              </div>

              <div className="flex items-center justify-between pt-2.5 border-t border-[#050C1B]/20 text-xs font-display font-extrabold text-[#050C1B]">
                <span>ENTER ARENA</span>
                <ArrowUpRight className="w-4 h-4 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
              </div>
            </button>
          </div>

          {/* Bento Row 2: 3 Core Progression Pillars */}
          <nav
            aria-label="Primary arcade destinations"
            className="grid grid-cols-1 md:grid-cols-3 gap-4"
          >
            {/* Unlimited Saga Map */}
            <button
              type="button"
              data-testid="menu-saga-map-tile"
              onClick={() => onNavigate('levels')}
              className="group text-left neo-card hover:-translate-y-0.5 rounded-3xl p-5 flex flex-col justify-between gap-4 transition-all cursor-pointer"
            >
              <div className="flex items-center justify-between">
                <div className="w-10 h-10 rounded-xl bg-[#F5B700]/20 border border-[#F5B700]/60 flex items-center justify-center">
                  <Map className="w-5 h-5 text-[#FFD24C]" />
                </div>
                <ArrowUpRight className="w-5 h-5 text-[#FFD24C] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
              </div>
              <div>
                <div className="font-display font-extrabold text-xl text-white">
                  Saga Level Map
                </div>
                <p className="text-xs text-slate-300 mt-1">
                  Unlimited progressive sky worlds with 3-star mastery.
                </p>
              </div>
              <div className="pt-2.5 border-t border-white/10 flex items-center justify-between font-mono-score text-xs font-bold text-slate-200">
                <span>★ {totalStars} Stars</span>
                <span className="text-[#FFD24C]">
                  Lvl {profile.highestUnlockedSagaLevel} · ∞
                </span>
              </div>
            </button>

            {/* Sky Shop */}
            <button
              type="button"
              data-testid="menu-shop-tile"
              onClick={() => onNavigate('shop')}
              className="group text-left neo-card hover:-translate-y-0.5 rounded-3xl p-5 flex flex-col justify-between gap-4 transition-all cursor-pointer"
            >
              <div className="flex items-center justify-between">
                <div className="w-10 h-10 rounded-xl bg-[#38BDF8]/15 border border-[#38BDF8]/50 flex items-center justify-center">
                  <ShoppingBag className="w-5 h-5 text-[#38BDF8]" />
                </div>
                <div className="flex items-center gap-1">
                  {activeTrail.colors.slice(0, 3).map((hex, i) => (
                    <span
                      key={`${hex}-${i}`}
                      className="w-4 h-4 rounded-full border border-white/30"
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
              </div>
              <div>
                <div className="font-display font-extrabold text-xl text-white">
                  Sky Shop
                </div>
                <p className="text-xs text-slate-300 mt-1">
                  Bird skins &amp; fire, water, royal gold &amp; nova tails.
                </p>
              </div>
              <div className="pt-2.5 border-t border-white/10 font-mono-score text-xs font-bold text-[#FFD24C] truncate">
                {activeSkin.name} · {activeTrail.name}
              </div>
            </button>

            {/* Coin Tasks */}
            <button
              type="button"
              data-testid="menu-tasks-tile"
              onClick={() => onNavigate('tasks')}
              className="group text-left neo-card hover:-translate-y-0.5 rounded-3xl p-5 flex flex-col justify-between gap-4 transition-all cursor-pointer"
            >
              <div className="flex items-center justify-between">
                <div className="w-10 h-10 rounded-xl bg-emerald-400/15 border border-emerald-400/50 flex items-center justify-center">
                  <Gift className="w-5 h-5 text-emerald-300" />
                </div>
                {claimableTasksCount > 0 ? (
                  <span className="px-2.5 py-0.5 rounded-lg bg-[#F5B700] text-[#050C1B] font-mono-score text-[11px] font-extrabold">
                    {claimableTasksCount} READY
                  </span>
                ) : (
                  <ArrowUpRight className="w-5 h-5 text-[#38BDF8] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
                )}
              </div>
              <div>
                <div className="font-display font-extrabold text-xl text-white">
                  Coin Tasks
                </div>
                <p className="text-xs text-slate-300 mt-1">
                  Complete quick sky quests to earn bonus Sky Coins.
                </p>
              </div>
              <div className="pt-2.5 border-t border-white/10 font-mono-score text-xs font-bold text-emerald-300">
                {claimableTasksCount > 0
                  ? `${claimableTasksCount} Reward${claimableTasksCount > 1 ? 's' : ''} Ready to Claim!`
                  : `${profile.claimedTaskIds.length} Quests Claimed`}
              </div>
            </button>
          </nav>

          {/* Bento Row 3: Utility Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
            {utilityTiles.map((tile) => (
              <button
                key={tile.id}
                type="button"
                onClick={() => onNavigate(tile.id)}
                className="neo-btn-white rounded-2xl px-3.5 py-3 text-left flex items-center gap-2.5 cursor-pointer"
              >
                <div className="w-8 h-8 rounded-lg bg-[#060E20] border border-[#38BDF8]/25 flex items-center justify-center shrink-0">
                  {tile.icon}
                </div>
                <div className="min-w-0">
                  <div className="font-display font-extrabold text-xs text-white truncate">
                    {tile.title}
                  </div>
                  <div className="font-mono-score text-[10px] text-slate-300 truncate">
                    {tile.meta}
                  </div>
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
