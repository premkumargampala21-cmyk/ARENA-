import React, { useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Map,
  Play,
  ShieldCheck,
  Sparkles,
  Trophy,
  Upload,
} from 'lucide-react';
import {
  DEFAULT_PILOT_AVATAR_URL,
  DIFFICULTY_CONFIGS,
  DIFFICULTY_ORDER,
  GAME_MODE_CONFIGS,
  GAME_MODE_ORDER,
} from '../game/config';
import { validateNickname } from '../game/rules';
import { sanitizeSafeImageSrc } from '../game/sanitize';
import { DifficultyId, GameModeId, PlayerProfile } from '../game/types';
import { CoinBalanceBadge } from './ShopAndTasksScreens';
import { VsmCollegeLogo } from './VsmBrandMark';

interface RegistrationScreenProps {
  profile: PlayerProfile;
  faceAvatarUrl: string | null;
  customLogoUrl: string | null;
  customGameLogoUrl: string | null;
  selectedDifficulty: DifficultyId;
  selectedMode: GameModeId;
  authStatus: {
    signedIn: boolean;
    isAnonymous: boolean;
    email: string | null;
    anonymousDisabled: boolean;
  };
  onSelectDifficulty: (d: DifficultyId) => void;
  onSelectMode: (m: GameModeId) => void;
  onOpenFaceScanner: () => void;
  onQuickUploadPhoto: (dataUrl: string) => void;
  onCompleteAndPlay: (displayName: string) => void;
  onSaveAndContinueMenu: (displayName: string) => void;
  onSaveAndOpenMap: (displayName: string) => void;
  onLinkGoogle: () => Promise<void>;
  onOpenMobileLeaderboard: () => void;
  onOpenShop: () => void;
  claimableTasksCount: number;
}

export const RegistrationScreen: React.FC<RegistrationScreenProps> = ({
  profile,
  faceAvatarUrl,
  customLogoUrl,
  customGameLogoUrl,
  selectedDifficulty,
  selectedMode,
  authStatus,
  onSelectDifficulty,
  onSelectMode,
  onOpenFaceScanner,
  onQuickUploadPhoto,
  onCompleteAndPlay,
  onSaveAndContinueMenu,
  onSaveAndOpenMap,
  onLinkGoogle,
  onOpenMobileLeaderboard,
  onOpenShop,
  claimableTasksCount,
}) => {
  const [nameInput, setNameInput] = useState(
    profile.nickname && profile.nickname !== 'VSM Flyer'
      ? profile.nickname
      : '',
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [uploadBusy, setUploadBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handlePhotoFile = (file: File) => {
    if (!file.type.startsWith('image/')) {
      setErrorMsg('Please upload a JPG, PNG, or WebP photo.');
      return;
    }
    setUploadBusy(true);
    setErrorMsg(null);
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const size = 256;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const minSide = Math.min(img.naturalWidth, img.naturalHeight);
          const sx = (img.naturalWidth - minSide) / 2;
          const sy = (img.naturalHeight - minSide) / 2;
          ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
          onQuickUploadPhoto(canvas.toDataURL('image/jpeg', 0.88));
        }
        setUploadBusy(false);
      };
      img.onerror = () => {
        setErrorMsg('Could not decode this photo. Try another image.');
        setUploadBusy(false);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const validateAndRun = (action: 'play' | 'menu' | 'map') => {
    const check = validateNickname(nameInput);
    if (!check.valid) {
      setErrorMsg(check.error);
      return;
    }
    setErrorMsg(null);
    if (action === 'play') {
      onCompleteAndPlay(check.sanitized);
    } else if (action === 'map') {
      onSaveAndOpenMap(check.sanitized);
    } else {
      onSaveAndContinueMenu(check.sanitized);
    }
  };

  const avatarPreview =
    sanitizeSafeImageSrc(faceAvatarUrl) || DEFAULT_PILOT_AVATAR_URL;

  return (
    <div
      data-testid="registration-screen"
      className="absolute inset-0 z-20 flex flex-col overflow-y-auto vsm-scroll p-4 sm:p-6 neo-dot-grid"
    >
      {/* Top Studio Header */}
      <div className="flex items-center justify-between gap-3 max-w-3xl w-full mx-auto">
        <div className="flex items-center gap-3 min-w-0">
          <VsmCollegeLogo
            customLogoUrl={customLogoUrl}
            customGameLogoUrl={customGameLogoUrl}
            size="md"
          />
          <div className="min-w-0">
            <div className="text-[11px] font-mono-score font-bold uppercase tracking-[0.18em] text-[#38BDF8]">
              FLY YOUR FACE · UNLIMITED SKY ARCADE
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-white leading-none truncate">
              SKYFACE <span className="text-[#F5B700]">SAGA</span>
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenMobileLeaderboard}
            className="lg:hidden neo-btn-white px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 shrink-0 cursor-pointer"
          >
            <Trophy className="w-4 h-4 text-[#FFD24C]" />
            <span>Top 10</span>
          </button>
          <CoinBalanceBadge
            coins={profile.coins}
            claimableTasks={claimableTasksCount}
            onClick={onOpenShop}
            testId="reg-top-right-coins"
          />
        </div>
      </div>

      {/* Main Split Royal Studio Onboarding */}
      <div className="my-auto py-4 max-w-3xl w-full mx-auto">
        <div className="neo-card rounded-3xl overflow-hidden grid grid-cols-1 md:grid-cols-[248px_1fr]">
          {/* Left Midnight Pilot Avatar Stage */}
          <div className="bg-[#060E20] text-white p-6 flex flex-col items-center justify-center text-center border-b md:border-b-0 md:border-r border-[#F5B700]/30">
            <div className="text-[10px] font-mono-score font-bold uppercase tracking-[0.2em] text-[#FFD24C] mb-3">
              PILOT AVATAR STUDIO
            </div>

            <button
              type="button"
              data-testid="clickable-face-start"
              onClick={() => validateAndRun('play')}
              title="Click your face avatar to start flying!"
              className="group relative w-36 h-36 rounded-full p-1.5 bg-gradient-to-br from-[#FFD24C] to-[#D99000] border-2 border-[#FEF08A]/70 shadow-[0_0_24px_rgba(245,183,0,0.3)] hover:scale-[1.03] active:scale-[0.98] transition-transform cursor-pointer"
            >
              <div className="w-full h-full rounded-full overflow-hidden bg-[#0D1E42] border-2 border-[#050C1B] relative">
                <img
                  src={avatarPreview}
                  alt="Player flying character preview"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-x-0 bottom-0 py-1.5 px-3 bg-[#050C1B]/90 text-[10px] font-mono-score font-extrabold uppercase tracking-wider text-[#FFD24C] group-hover:bg-[#F5B700] group-hover:text-[#050C1B] transition-colors">
                  Tap to Fly
                </div>
              </div>
            </button>

            <div className="mt-4 flex flex-wrap items-center justify-center gap-2 w-full">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handlePhotoFile(f);
                }}
              />
              <button
                type="button"
                data-testid="reg-upload-photo-btn"
                disabled={uploadBusy}
                onClick={() => fileInputRef.current?.click()}
                className="px-3 py-1.5 rounded-xl bg-[#0F2147] hover:bg-[#162F66] border border-[#38BDF8]/40 text-xs font-bold text-white flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5 text-[#38BDF8]" />
                <span>{uploadBusy ? 'Saving…' : 'Upload'}</span>
              </button>
              <button
                type="button"
                data-testid="reg-camera-scan-btn"
                onClick={onOpenFaceScanner}
                className="px-3 py-1.5 rounded-xl bg-[#F5B700] hover:bg-[#FFD24C] text-xs font-extrabold text-[#050C1B] flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Camera className="w-3.5 h-3.5" />
                <span>Camera</span>
              </button>
            </div>
          </div>

          {/* Right Royal Navy Registration Form */}
          <div className="p-5 sm:p-7 flex flex-col justify-between gap-5 bg-[#09152E]">
            <div className="space-y-4">
              <div>
                <label
                  htmlFor="player-display-name"
                  className="block text-xs font-mono-score font-bold uppercase tracking-wider text-[#FFD24C] mb-1.5"
                >
                  Player Callsign *
                </label>
                <input
                  id="player-display-name"
                  data-testid="reg-name-input"
                  type="text"
                  maxLength={24}
                  value={nameInput}
                  onChange={(e) => {
                    setNameInput(e.target.value);
                    if (errorMsg) setErrorMsg(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') validateAndRun('play');
                  }}
                  placeholder="Enter your player name (e.g. Ravi)"
                  className="w-full px-4 py-3 rounded-xl bg-[#050C1B] border border-[#38BDF8]/40 focus:border-[#F5B700] focus:outline-none focus:ring-2 focus:ring-[#F5B700]/40 text-white placeholder:text-slate-500 text-sm font-bold"
                />
                {errorMsg && (
                  <p
                    data-testid="reg-name-error"
                    className="mt-1.5 text-xs font-bold text-rose-300"
                  >
                    {errorMsg}
                  </p>
                )}
              </div>

              {/* Game Mode Selector */}
              <div>
                <div className="text-xs font-mono-score font-bold uppercase tracking-wider text-slate-300 mb-1.5">
                  Arcade Mode
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {GAME_MODE_ORDER.map((mId) => {
                    const mCfg = GAME_MODE_CONFIGS[mId];
                    const active = selectedMode === mId;
                    return (
                      <button
                        key={mId}
                        type="button"
                        data-testid={`reg-mode-${mId}`}
                        onClick={() => onSelectMode(mId)}
                        className={`px-2.5 py-2.5 rounded-xl border text-center font-display text-xs font-extrabold transition-all cursor-pointer ${
                          active
                            ? 'bg-[#F5B700] border-[#FEF08A] text-[#050C1B] shadow-[0_4px_14px_rgba(245,183,0,0.28)]'
                            : 'bg-[#060E20] border-[#38BDF8]/25 text-slate-200 hover:border-[#F5B700]/60'
                        }`}
                      >
                        {mCfg.shortLabel}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Difficulty Tier Selector */}
              <div>
                <div className="text-xs font-mono-score font-bold uppercase tracking-wider text-slate-300 mb-1.5">
                  Difficulty Tier
                </div>
                <div className="grid grid-cols-4 gap-1.5">
                  {DIFFICULTY_ORDER.map((dId) => {
                    const dCfg = DIFFICULTY_CONFIGS[dId];
                    const unlocked = profile.unlockedLevels.includes(dId);
                    const active = selectedDifficulty === dId;
                    return (
                      <button
                        key={dId}
                        type="button"
                        disabled={!unlocked}
                        onClick={() => unlocked && onSelectDifficulty(dId)}
                        className={`px-2 py-2 rounded-xl border text-xs font-extrabold transition-colors ${
                          !unlocked
                            ? 'bg-[#050C1B] border-white/10 text-slate-600 cursor-not-allowed'
                            : active
                              ? 'bg-[#38BDF8] border-[#7DD3FC] text-[#050C1B] cursor-pointer'
                              : 'bg-[#060E20] border-[#38BDF8]/25 text-slate-200 hover:border-[#F5B700]/60 cursor-pointer'
                        }`}
                      >
                        {dCfg.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Primary Actions */}
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                <button
                  type="button"
                  data-start="true"
                  data-testid="reg-play-now-btn"
                  onClick={() => validateAndRun('play')}
                  className="flex-1 neo-btn-volt py-3.5 px-5 rounded-2xl font-display text-base font-extrabold tracking-tight flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
                >
                  <Play className="w-5 h-5 fill-current" />
                  <span>PLAY NOW</span>
                </button>

                <button
                  type="button"
                  data-testid="reg-saga-map-btn"
                  onClick={() => validateAndRun('map')}
                  className="neo-btn-white py-3.5 px-4 rounded-2xl font-display text-sm font-extrabold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Map className="w-4 h-4 text-[#FFD24C]" />
                  <span>Saga Map</span>
                </button>

                <button
                  type="button"
                  data-testid="reg-save-menu-btn"
                  onClick={() => validateAndRun('menu')}
                  className="neo-btn-coral py-3.5 px-4 rounded-2xl font-display text-sm font-extrabold cursor-pointer whitespace-nowrap"
                >
                  Menu
                </button>
              </div>

              {/* Seamless Cloud Account Strip */}
              <div className="pt-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 text-slate-300 font-medium">
                  {authStatus.signedIn ? (
                    <>
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                      <span>
                        {authStatus.isAnonymous
                          ? 'Instant Global Guest Active'
                          : `Signed in as ${authStatus.email || 'Google Account'}`}
                      </span>
                    </>
                  ) : (
                    <>
                      <ShieldCheck className="w-4 h-4 text-[#38BDF8] shrink-0" />
                      <span>
                        {authStatus.anonymousDisabled
                          ? 'Sign in with Google for global rankings'
                          : 'Connecting to Global Arcade…'}
                      </span>
                    </>
                  )}
                </div>

                {(!authStatus.signedIn || authStatus.isAnonymous) && (
                  <button
                    type="button"
                    data-testid="reg-google-link-btn"
                    disabled={googleBusy}
                    onClick={async () => {
                      setGoogleBusy(true);
                      try {
                        await onLinkGoogle();
                      } catch {
                        setErrorMsg('Google sign-in popup was cancelled.');
                      } finally {
                        setGoogleBusy(false);
                      }
                    }}
                    className="px-3 py-1.5 rounded-lg bg-[#0F2147] hover:bg-[#17326A] border border-[#F5B700]/45 text-[#FFD24C] font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>
                      {googleBusy
                        ? 'Connecting…'
                        : authStatus.isAnonymous
                          ? 'Link Google'
                          : 'Sign in with Google'}
                    </span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
