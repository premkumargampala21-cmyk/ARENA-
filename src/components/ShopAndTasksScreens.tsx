import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Flame,
  Gift,
  Palette,
  ShoppingBag,
  Sparkles,
  Waves,
} from 'lucide-react';
import { DEFAULT_PILOT_AVATAR_URL } from '../game/config';
import {
  BIRD_SKINS,
  BIRD_TRAILS,
  BirdSkinDef,
  BirdTrailDef,
  COIN_TASKS,
  CosmeticRarity,
  getBirdSkinDef,
  getBirdTrailDef,
  getTaskProgress,
} from '../game/shop';
import { BirdSkinId, BirdTrailId, PlayerProfile } from '../game/types';
import { VsmCollegeLogo } from './VsmBrandMark';

const RARITY_TEXT_CLASS: Record<CosmeticRarity, string> = {
  Common: 'text-slate-300',
  Rare: 'text-[#38BDF8]',
  Epic: 'text-fuchsia-300',
  Legendary: 'text-[#FFD24C]',
};

/**
 * Custom world-matched inline SVG Golden Sky Coin icon
 */
export const SkyCoinIcon: React.FC<{ className?: string }> = ({
  className = 'w-4 h-4',
}) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
    <circle
      cx="12"
      cy="12"
      r="10.5"
      fill="#C98A00"
      stroke="#FEF08A"
      strokeWidth="1.4"
    />
    <circle cx="12" cy="12" r="8.2" fill="#F5B700" />
    <path
      d="M7.5 6.5C9.5 4.9 13 4.5 16 6"
      stroke="#FEF08A"
      strokeWidth="1.6"
      strokeLinecap="round"
      fill="none"
    />
    <path
      d="M12 7.2L13.3 10.2L16.6 10.5L14.1 12.6L14.9 15.8L12 14.1L9.1 15.8L9.9 12.6L7.4 10.5L10.7 10.2Z"
      fill="#050C1B"
    />
  </svg>
);

interface CoinBalanceBadgeProps {
  coins: number;
  claimableTasks?: number;
  onClick?: () => void;
  compact?: boolean;
  testId?: string;
}

export const CoinBalanceBadge: React.FC<CoinBalanceBadgeProps> = ({
  coins,
  claimableTasks = 0,
  onClick,
  compact = false,
  testId = 'top-right-coin-badge',
}) => {
  const formatted = Math.max(0, Math.floor(coins)).toLocaleString();
  const baseClass = compact
    ? 'h-9 sm:h-11 px-2.5 sm:px-3 rounded-xl bg-[#0D1E42] border border-[#F5B700]/70 shadow-[0_4px_14px_rgba(245,183,0,0.2)] text-[#FFD24C] flex items-center gap-1.5 whitespace-nowrap shrink-0'
    : 'px-3 py-2 rounded-xl bg-[#0D1E42] hover:bg-[#132957] border border-[#F5B700]/75 shadow-[0_4px_14px_rgba(245,183,0,0.2)] text-[#FFD24C] flex items-center gap-2 transition-colors whitespace-nowrap shrink-0';

  if (!onClick) {
    return (
      <div
        data-testid={testId}
        aria-label={`Coins balance: ${formatted}`}
        className={baseClass}
      >
        <SkyCoinIcon className={compact ? 'w-4 h-4 sm:w-5 sm:h-5' : 'w-5 h-5'} />
        <span className="font-mono-score tabular-nums text-xs sm:text-sm font-extrabold text-[#FFD24C]">
          {formatted}
        </span>
      </div>
    );
  }

  return (
    <button
      type="button"
      data-testid={testId}
      onClick={onClick}
      aria-label={`Coins balance: ${formatted}. Open Sky Shop`}
      title="Open Sky Shop (Skins & Tails)"
      className={`${baseClass} cursor-pointer active:translate-y-0.5`}
    >
      <SkyCoinIcon className={compact ? 'w-4 h-4 sm:w-5 sm:h-5' : 'w-5 h-5'} />
      <span className="font-mono-score tabular-nums text-xs sm:text-sm font-extrabold text-[#FFD24C]">
        {formatted}
      </span>
      {!compact && claimableTasks > 0 && (
        <span className="hidden sm:inline text-[10px] font-mono-score font-extrabold text-emerald-300 border-l border-[#F5B700]/30 pl-2">
          +{claimableTasks} Task{claimableTasks > 1 ? 's' : ''}
        </span>
      )}
    </button>
  );
};

/**
 * Mini Hero Preview rendering the player's actual face avatar inside the selected skin & animated tail ribbon
 */
const HeroStylePreview: React.FC<{
  faceAvatarUrl: string | null;
  skin: BirdSkinDef;
  trail: BirdTrailDef;
}> = ({ faceAvatarUrl, skin, trail }) => {
  const avatarSrc = faceAvatarUrl || DEFAULT_PILOT_AVATAR_URL;
  const gradientId = `trail-grad-${trail.id}`;
  const stops = trail.colors;

  return (
    <div className="relative w-full h-36 sm:h-40 rounded-2xl bg-[#050C1B] border border-[#F5B700]/45 overflow-hidden flex items-center justify-center">
      <svg
        viewBox="0 0 360 150"
        className="w-full h-full max-w-[380px]"
        aria-label={`Preview of ${skin.name} skin with ${trail.name} tail`}
      >
        <defs>
          <linearGradient id={gradientId} x1="0%" y1="50%" x2="100%" y2="50%">
            {stops.map((c, idx) => (
              <stop
                key={`${c}-${idx}`}
                offset={`${(idx / Math.max(1, stops.length - 1)) * 100}%`}
                stopColor={c}
                stopOpacity={idx === 0 ? 0.2 : 0.95}
              />
            ))}
          </linearGradient>
          <clipPath id="shop-face-clip">
            <circle cx="222" cy="75" r="32" />
          </clipPath>
        </defs>

        {/* Flowing Bird Tail Ribbon behind character */}
        <path
          d="M 42 82 C 92 52, 134 102, 198 70 L 198 84 C 134 114, 92 70, 42 89 Z"
          fill={`url(#${gradientId})`}
        />
        <path
          d="M 64 74 C 110 56, 146 90, 200 74"
          stroke={stops[stops.length - 1]}
          strokeWidth="3.5"
          strokeLinecap="round"
          fill="none"
          opacity="0.85"
        />
        {stops.map((c, idx) => (
          <circle
            key={`p-${idx}`}
            cx={68 + idx * 24}
            cy={74 + (idx % 2 === 0 ? -12 : 12)}
            r={3.2 + (idx % 3)}
            fill={c}
            opacity="0.9"
          />
        ))}

        {/* Rear Wing */}
        <ellipse
          cx="192"
          cy="72"
          rx="20"
          ry="10.5"
          transform="rotate(-22 192 72)"
          fill={skin.wingRear}
          stroke="#050C1B"
          strokeWidth="2.5"
        />

        {/* Crest Accent */}
        {skin.crestStyle === 'flame' && (
          <path
            d="M214 42 L222 24 L230 40 L236 28 L238 45 Z"
            fill="#F97316"
            stroke="#FEF08A"
            strokeWidth="1.5"
          />
        )}
        {skin.crestStyle === 'wave' && (
          <path
            d="M208 44 Q222 25 238 42 Q226 39 216 45 Z"
            fill="#38BDF8"
            stroke="#E0F2FE"
            strokeWidth="1.5"
          />
        )}
        {(skin.crestStyle === 'crown' || skin.crestStyle === 'prism') && (
          <path
            d="M208 44 L212 30 L222 38 L232 30 L236 44 Z"
            fill="#F5B700"
            stroke="#050C1B"
            strokeWidth="1.6"
          />
        )}
        {skin.crestStyle === 'volt' && (
          <path
            d="M218 42 L226 24 L224 35 L234 33 L222 47 Z"
            fill="#FFD24C"
            stroke="#FFFFFF"
            strokeWidth="1.3"
          />
        )}

        {/* Circular Clipped Player Face Avatar */}
        <circle cx="222" cy="75" r="32" fill="#0D1E42" />
        <image
          href={avatarSrc}
          x="190"
          y="43"
          width="64"
          height="64"
          preserveAspectRatio="xMidYMid slice"
          clipPath="url(#shop-face-clip)"
        />

        {/* Skin Outer Rings */}
        <circle
          cx="222"
          cy="75"
          r="32"
          fill="none"
          stroke={skin.ringPrimary}
          strokeWidth="4.5"
        />
        <circle
          cx="222"
          cy="75"
          r="35.5"
          fill="none"
          stroke={skin.ringSecondary}
          strokeWidth="2"
        />

        {/* Front Wing Fin */}
        <ellipse
          cx="202"
          cy="86"
          rx="16"
          ry="7.5"
          transform="rotate(14 202 86)"
          fill={skin.wingFront}
          stroke="#050C1B"
          strokeWidth="2.2"
        />
      </svg>

      <div className="absolute bottom-2.5 left-3 right-3 flex items-center justify-between text-[11px] font-mono-score text-slate-300 pointer-events-none">
        <span>
          SKIN: <strong className="text-white">{skin.name}</strong>
        </span>
        <span>
          TAIL: <strong className="text-[#FFD24C]">{trail.name}</strong>
        </span>
      </div>
    </div>
  );
};

interface ShopScreenProps {
  profile: PlayerProfile;
  faceAvatarUrl: string | null;
  customLogoUrl: string | null;
  claimableTasksCount: number;
  onBuyOrEquipSkin: (skinId: BirdSkinId) => void;
  onBuyOrEquipTrail: (trailId: BirdTrailId) => void;
  onOpenTasks: () => void;
  onBack: () => void;
}

export const ShopScreen: React.FC<ShopScreenProps> = ({
  profile,
  faceAvatarUrl,
  customLogoUrl,
  claimableTasksCount,
  onBuyOrEquipSkin,
  onBuyOrEquipTrail,
  onOpenTasks,
  onBack,
}) => {
  const [activeTab, setActiveTab] = useState<'skins' | 'trails'>('trails');
  const [previewSkinId, setPreviewSkinId] = useState<BirdSkinId>(
    profile.equippedSkin,
  );
  const [previewTrailId, setPreviewTrailId] = useState<BirdTrailId>(
    profile.equippedTrail,
  );
  const [feedback, setFeedback] = useState<string | null>(null);

  const previewSkin = getBirdSkinDef(previewSkinId);
  const previewTrail = getBirdTrailDef(previewTrailId);

  const handleSkinAction = (skin: BirdSkinDef) => {
    setPreviewSkinId(skin.id);
    const owned = profile.ownedSkins.includes(skin.id);
    if (!owned && profile.coins < skin.price) {
      setFeedback(
        `Need ${skin.price - profile.coins} more coins for ${skin.name}. Spin Daily Wheel or complete Saga Levels!`,
      );
      return;
    }
    onBuyOrEquipSkin(skin.id);
    setFeedback(
      owned
        ? `${skin.name} equipped!`
        : `Unlocked & equipped ${skin.name} (-${skin.price} coins)!`,
    );
  };

  const handleTrailAction = (trail: BirdTrailDef) => {
    setPreviewTrailId(trail.id);
    const owned = profile.ownedTrails.includes(trail.id);
    if (!owned && profile.coins < trail.price) {
      setFeedback(
        `Need ${trail.price - profile.coins} more coins for ${trail.name}. Spin Daily Wheel or complete Saga Levels!`,
      );
      return;
    }
    onBuyOrEquipTrail(trail.id);
    setFeedback(
      owned
        ? `${trail.name} tail equipped!`
        : `Unlocked & equipped ${trail.name} tail (-${trail.price} coins)!`,
    );
  };

  return (
    <div
      data-testid="shop-screen"
      className="absolute inset-0 z-20 flex flex-col neo-dot-grid overflow-hidden"
    >
      {/* Top Studio Header */}
      <header className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-3.5 border-b-2 border-[#F5B700]/35 bg-[#071126] shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="neo-btn-white px-3 py-2 rounded-xl text-xs font-extrabold flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-4 h-4 text-[#FFD24C]" />
            <span>Back</span>
          </button>
          <VsmCollegeLogo customLogoUrl={customLogoUrl} size="sm" />
          <div className="min-w-0">
            <h1 className="font-display text-xl sm:text-2xl font-extrabold tracking-tight text-white leading-none truncate">
              SKY <span className="text-[#F5B700]">SHOP</span>
            </h1>
            <p className="text-[11px] font-mono-score text-[#38BDF8] truncate">
              ROYAL BIRD SKINS &amp; ELEMENTAL TAILS · FIRE, WATER &amp; AURORA
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            data-testid="shop-open-tasks-btn"
            onClick={onOpenTasks}
            className="neo-btn-white px-3 py-2 rounded-xl text-xs font-extrabold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Gift className="w-4 h-4 text-emerald-400" />
            <span>
              Coin Tasks
              {claimableTasksCount > 0 ? ` (${claimableTasksCount})` : ''}
            </span>
          </button>
          <CoinBalanceBadge coins={profile.coins} testId="shop-coin-balance" />
        </div>
      </header>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto vsm-scroll p-4 sm:p-6">
        <div className="max-w-4xl mx-auto space-y-5">
          {/* Live Character & Tail Showcase */}
          <div className="grid grid-cols-1 md:grid-cols-[1.25fr_1fr] gap-4 items-center neo-card rounded-3xl p-4 sm:p-5">
            <HeroStylePreview
              faceAvatarUrl={faceAvatarUrl}
              skin={previewSkin}
              trail={previewTrail}
            />
            <div className="space-y-3">
              <div>
                <div className="text-[11px] font-mono-score font-bold uppercase tracking-wider text-[#FFD24C]">
                  ACTIVE FLIGHT LOADOUT
                </div>
                <h2 className="font-display text-xl font-extrabold text-white mt-0.5">
                  {previewSkin.name} + {previewTrail.name}
                </h2>
                <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                  Collect Sky Coins mid-flight, spin the 24h Fortune Wheel, win
                  World 1v1 Duels, or claim Coin Tasks to unlock legendary skins!
                </p>
              </div>
              {feedback && (
                <div
                  data-testid="shop-feedback"
                  className="text-xs font-bold text-[#050C1B] bg-[#FFD24C] border border-[#FEF08A] rounded-xl px-3 py-2"
                >
                  {feedback}
                </div>
              )}
            </div>
          </div>

          {/* Segmented Category Tabs */}
          <div className="flex items-center justify-between flex-wrap gap-3">
            <div className="inline-flex items-center gap-1 p-1 rounded-2xl bg-[#060E20] border border-[#38BDF8]/30">
              <button
                type="button"
                data-testid="shop-tab-trails"
                onClick={() => setActiveTab('trails')}
                className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-display font-extrabold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                  activeTab === 'trails'
                    ? 'bg-[#F5B700] text-[#050C1B]'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Flame className="w-4 h-4" />
                <span>Bird Tails ({BIRD_TRAILS.length})</span>
              </button>
              <button
                type="button"
                data-testid="shop-tab-skins"
                onClick={() => setActiveTab('skins')}
                className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-display font-extrabold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                  activeTab === 'skins'
                    ? 'bg-[#F5B700] text-[#050C1B]'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Palette className="w-4 h-4" />
                <span>Bird Skins ({BIRD_SKINS.length})</span>
              </button>
            </div>

            <div className="text-xs text-slate-300 font-mono-score font-bold">
              Owned: <span className="text-[#FFD24C]">{profile.ownedSkins.length}/{BIRD_SKINS.length}</span> Skins ·{' '}
              <span className="text-[#38BDF8]">{profile.ownedTrails.length}/{BIRD_TRAILS.length}</span> Tails
            </div>
          </div>

          {/* Items Grid */}
          {activeTab === 'trails' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {BIRD_TRAILS.map((trail) => {
                const owned = profile.ownedTrails.includes(trail.id);
                const equipped = profile.equippedTrail === trail.id;
                const canAfford = profile.coins >= trail.price;
                const gradientCss = `linear-gradient(90deg, ${trail.colors.join(', ')})`;

                return (
                  <div
                    key={trail.id}
                    onMouseEnter={() => setPreviewTrailId(trail.id)}
                    className={`rounded-2xl p-4 border transition-all flex flex-col justify-between gap-3 ${
                      equipped
                        ? 'bg-[#0F234B] border-[#F5B700] shadow-[0_8px_22px_rgba(245,183,0,0.22)]'
                        : 'bg-[#08132B] border-[#38BDF8]/25 hover:border-[#F5B700]/65'
                    }`}
                  >
                    <div>
                      <div className="h-11 rounded-xl bg-[#040A17] border border-white/10 p-2 flex items-center justify-between gap-2 overflow-hidden">
                        <div
                          className="h-3.5 flex-1 rounded-full"
                          style={{ background: gradientCss }}
                        />
                        {trail.id === 'fire' ? (
                          <Flame className="w-4 h-4 text-orange-400 shrink-0" />
                        ) : trail.id === 'water' ? (
                          <Waves className="w-4 h-4 text-cyan-400 shrink-0" />
                        ) : (
                          <Sparkles className="w-4 h-4 text-[#FFD24C] shrink-0" />
                        )}
                      </div>

                      <div className="mt-3 flex items-baseline justify-between gap-2">
                        <h3 className="font-display font-extrabold text-base text-white">
                          {trail.name}
                        </h3>
                        <span
                          className={`text-[11px] font-mono-score font-bold ${RARITY_TEXT_CLASS[trail.rarity]}`}
                        >
                          {trail.rarity}
                        </span>
                      </div>
                      <p className="text-xs text-slate-300 mt-1">
                        {trail.tagline}
                      </p>
                    </div>

                    <button
                      type="button"
                      data-testid={`shop-trail-${trail.id}`}
                      onClick={() => handleTrailAction(trail)}
                      className={`w-full py-2.5 px-3 rounded-xl font-display font-extrabold text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                        equipped
                          ? 'bg-emerald-500/20 border border-emerald-400 text-emerald-200'
                          : owned
                            ? 'neo-btn-white'
                            : canAfford
                              ? 'neo-btn-volt'
                              : 'bg-[#050C1B] border border-white/15 text-slate-400 hover:border-[#F5B700]/50'
                      }`}
                    >
                      {equipped ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          <span>Equipped</span>
                        </>
                      ) : owned ? (
                        <span>Equip Tail</span>
                      ) : (
                        <>
                          <SkyCoinIcon className="w-4 h-4" />
                          <span className="font-mono-score tabular-nums">
                            Buy · {trail.price.toLocaleString()}
                          </span>
                        </>
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {BIRD_SKINS.map((skin) => {
                const owned = profile.ownedSkins.includes(skin.id);
                const equipped = profile.equippedSkin === skin.id;
                const canAfford = profile.coins >= skin.price;

                return (
                  <div
                    key={skin.id}
                    onMouseEnter={() => setPreviewSkinId(skin.id)}
                    className={`rounded-2xl p-4 border transition-all flex flex-col justify-between gap-3 ${
                      equipped
                        ? 'bg-[#0F234B] border-[#F5B700] shadow-[0_8px_22px_rgba(245,183,0,0.22)]'
                        : 'bg-[#08132B] border-[#38BDF8]/25 hover:border-[#F5B700]/65'
                    }`}
                  >
                    <div>
                      <div className="h-12 rounded-xl bg-[#040A17] border border-white/10 px-3 flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span
                            className="w-7 h-7 rounded-full border-2 shrink-0"
                            style={{
                              borderColor: skin.ringPrimary,
                              background: `linear-gradient(135deg, ${skin.wingRear}, ${skin.wingFront})`,
                            }}
                          />
                          <div className="flex items-center gap-1">
                            <span
                              className="w-5 h-2.5 rounded-full"
                              style={{ backgroundColor: skin.wingRear }}
                            />
                            <span
                              className="w-4 h-2 rounded-full"
                              style={{ backgroundColor: skin.wingFront }}
                            />
                          </div>
                        </div>
                        <span className="text-[11px] font-mono-score font-bold text-[#FFD24C]">
                          {skin.rarity}
                        </span>
                      </div>

                      <div className="mt-3 flex items-baseline justify-between gap-2">
                        <h3 className="font-display font-extrabold text-base text-white">
                          {skin.name}
                        </h3>
                        <span className="text-[11px] font-mono-score font-bold tabular-nums text-[#38BDF8]">
                          {skin.price === 0
                            ? 'Free'
                            : `${skin.price.toLocaleString()} Coins`}
                        </span>
                      </div>
                      <p className="text-xs text-slate-300 mt-1">
                        {skin.tagline}
                      </p>
                    </div>

                    <button
                      type="button"
                      data-testid={`shop-skin-${skin.id}`}
                      onClick={() => handleSkinAction(skin)}
                      className={`w-full py-2.5 px-3 rounded-xl font-display font-extrabold text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                        equipped
                          ? 'bg-emerald-500/20 border border-emerald-400 text-emerald-200'
                          : owned
                            ? 'neo-btn-white'
                            : canAfford
                              ? 'neo-btn-volt'
                              : 'bg-[#050C1B] border border-white/15 text-slate-400 hover:border-[#F5B700]/50'
                      }`}
                    >
                      {equipped ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          <span>Equipped</span>
                        </>
                      ) : owned ? (
                        <span>Equip Skin</span>
                      ) : (
                        <>
                          <SkyCoinIcon className="w-4 h-4" />
                          <span className="font-mono-score tabular-nums">
                            Buy · {skin.price.toLocaleString()}
                          </span>
                        </>
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

interface TasksScreenProps {
  profile: PlayerProfile;
  hasCustomFace: boolean;
  customLogoUrl: string | null;
  onClaimTask: (taskId: string) => void;
  onOpenShop: () => void;
  onBack: () => void;
}

export const TasksScreen: React.FC<TasksScreenProps> = ({
  profile,
  hasCustomFace,
  customLogoUrl,
  onClaimTask,
  onOpenShop,
  onBack,
}) => {
  const [recentClaimMsg, setRecentClaimMsg] = useState<string | null>(null);

  const sortedTasks = useMemo(() => {
    const claimedSet = new Set(profile.claimedTaskIds);
    return COIN_TASKS.map((task) => {
      const progress = getTaskProgress(task, profile, { hasCustomFace });
      const isClaimed = claimedSet.has(task.id);
      const isComplete = progress >= task.targetValue;
      const sortRank = !isClaimed && isComplete ? 0 : !isClaimed ? 1 : 2;
      return { task, progress, isClaimed, isComplete, sortRank };
    }).sort((a, b) => a.sortRank - b.sortRank);
  }, [profile, hasCustomFace]);

  const totalClaimedCount = profile.claimedTaskIds.length;
  const totalAvailableCoins = COIN_TASKS.reduce(
    (sum, t) => sum + t.rewardCoins,
    0,
  );

  return (
    <div
      data-testid="tasks-screen"
      className="absolute inset-0 z-20 flex flex-col neo-dot-grid overflow-hidden"
    >
      {/* Top Bar */}
      <header className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-3.5 border-b-2 border-[#F5B700]/35 bg-[#071126] shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="neo-btn-white px-3 py-2 rounded-xl text-xs font-extrabold flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-4 h-4 text-[#FFD24C]" />
            <span>Back</span>
          </button>
          <VsmCollegeLogo customLogoUrl={customLogoUrl} size="sm" />
          <div className="min-w-0">
            <h1 className="font-display text-xl sm:text-2xl font-extrabold tracking-tight text-white leading-none truncate">
              COIN <span className="text-[#F5B700]">TASKS</span>
            </h1>
            <p className="text-[11px] font-mono-score text-[#38BDF8] truncate">
              COMPLETE QUESTS · EARN UP TO {totalAvailableCoins} BONUS COINS
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            data-testid="tasks-open-shop-btn"
            onClick={onOpenShop}
            className="neo-btn-white px-3 py-2 rounded-xl text-xs font-extrabold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <ShoppingBag className="w-4 h-4 text-[#FFD24C]" />
            <span>Sky Shop</span>
          </button>
          <CoinBalanceBadge coins={profile.coins} testId="tasks-coin-balance" />
        </div>
      </header>

      {/* Body */}
      <div className="flex-1 overflow-y-auto vsm-scroll p-4 sm:p-6">
        <div className="max-w-3xl mx-auto space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-medium text-slate-300">
            <span>
              Completed Tasks:{' '}
              <strong className="font-mono-score text-[#FFD24C]">
                {totalClaimedCount}/{COIN_TASKS.length}
              </strong>
            </span>
            {recentClaimMsg && (
              <span
                data-testid="task-claim-feedback"
                className="font-bold text-emerald-300"
              >
                {recentClaimMsg}
              </span>
            )}
          </div>

          <div className="space-y-3">
            {sortedTasks.map(({ task, progress, isClaimed, isComplete }) => {
              const clampedProgress = Math.min(progress, task.targetValue);
              const ratio = Math.min(1, clampedProgress / task.targetValue);
              const canClaim = isComplete && !isClaimed;

              return (
                <div
                  key={task.id}
                  data-testid={`task-row-${task.id}`}
                  className={`rounded-2xl p-4 border flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-colors ${
                    canClaim
                      ? 'bg-[#0F234B] border-[#F5B700] shadow-[0_8px_22px_rgba(245,183,0,0.2)]'
                      : isClaimed
                        ? 'bg-[#060E20] border-white/10 opacity-75'
                        : 'bg-[#08132B] border-[#38BDF8]/25'
                  }`}
                >
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-display font-extrabold text-base text-white">
                        {task.title}
                      </h2>
                      <span className="text-xs font-mono-score font-extrabold text-[#FFD24C] inline-flex items-center gap-1">
                        <SkyCoinIcon className="w-3.5 h-3.5" />+
                        {task.rewardCoins}
                      </span>
                    </div>
                    <p className="text-xs text-slate-300 mt-0.5">
                      {task.description}
                    </p>

                    <div className="mt-2.5 flex items-center gap-2.5">
                      <div className="flex-1 max-w-xs h-2.5 rounded-full bg-[#050C1B] overflow-hidden border border-[#38BDF8]/25">
                        <div
                          className={`h-full transition-transform duration-200 origin-left ${
                            isComplete ? 'bg-[#F5B700]' : 'bg-[#38BDF8]'
                          }`}
                          style={{ transform: `scaleX(${ratio})` }}
                        />
                      </div>
                      <span className="font-mono-score text-[11px] font-bold text-[#FFD24C] tabular-nums">
                        {clampedProgress}/{task.targetValue}
                      </span>
                    </div>
                  </div>

                  <div className="shrink-0">
                    {isClaimed ? (
                      <div className="px-4 py-2 rounded-xl bg-emerald-500/20 border border-emerald-400 text-emerald-200 text-xs font-extrabold flex items-center justify-center gap-1.5">
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Claimed</span>
                      </div>
                    ) : canClaim ? (
                      <button
                        type="button"
                        data-testid={`claim-task-${task.id}`}
                        onClick={() => {
                          onClaimTask(task.id);
                          setRecentClaimMsg(
                            `+${task.rewardCoins} Coins claimed from "${task.title}"!`,
                          );
                        }}
                        className="w-full sm:w-auto neo-btn-volt px-4 py-2.5 rounded-xl font-display font-extrabold text-xs flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                      >
                        <SkyCoinIcon className="w-4 h-4" />
                        <span>Claim +{task.rewardCoins}</span>
                      </button>
                    ) : (
                      <div className="px-4 py-2 rounded-xl bg-[#050C1B] border border-white/15 text-slate-400 text-xs font-bold text-center whitespace-nowrap">
                        In Progress
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
