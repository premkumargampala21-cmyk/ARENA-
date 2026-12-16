import React, { useState } from 'react';
import {
  DEFAULT_FREE_LOOMS_LOGO_URL,
  DEFAULT_PILOT_AVATAR_URL,
} from '../game/config';
import { sanitizeSafeImageSrc } from '../game/sanitize';

interface VsmCollegeLogoProps {
  customLogoUrl?: string | null;
  customGameLogoUrl?: string | null;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const SIZE_MAP = {
  sm: 'w-9 h-9',
  md: 'w-11 h-11',
  lg: 'w-16 h-16',
  xl: 'w-24 h-24',
};

export const VsmCollegeLogo: React.FC<VsmCollegeLogoProps> = ({
  customLogoUrl,
  customGameLogoUrl,
  size = 'md',
  className = '',
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const src =
    sanitizeSafeImageSrc(customLogoUrl) ||
    sanitizeSafeImageSrc(customGameLogoUrl) ||
    DEFAULT_FREE_LOOMS_LOGO_URL;

  return (
    <div
      className={`relative shrink-0 rounded-full overflow-hidden border-2 border-[#F5B700] bg-[#0B1730] shadow-[0_3px_10px_rgba(245,183,0,0.35)] flex items-center justify-center ${SIZE_MAP[size]} ${className}`}
    >
      {!imgFailed ? (
        <img
          src={src}
          alt="SKYFACE SAGA Official Logo"
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover scale-[1.06]"
        />
      ) : (
        <svg
          viewBox="0 0 64 64"
          className="w-4/5 h-4/5"
          aria-label="SKYFACE SAGA Emblem"
        >
          <path
            d="M32 6 L54 14 V32 C54 46 44 54 32 58 C20 54 10 46 10 32 V14 Z"
            fill="#071126"
            stroke="#F5B700"
            strokeWidth="3"
          />
          <text
            x="32"
            y="38"
            textAnchor="middle"
            fill="#FFD24C"
            fontSize="18"
            fontWeight="800"
            fontFamily="Bricolage Grotesque, sans-serif"
          >
            SF
          </text>
        </svg>
      )}
    </div>
  );
};

interface PilotAvatarProps {
  faceUrl?: string | null;
  alt?: string;
  sizeClass?: string;
  ringClass?: string;
}

export const PilotAvatar: React.FC<PilotAvatarProps> = ({
  faceUrl,
  alt = 'Player avatar',
  sizeClass = 'w-12 h-12',
  ringClass = 'border-2 border-[#F5B700]',
}) => {
  const [failed, setFailed] = useState(false);
  const src = sanitizeSafeImageSrc(faceUrl) || DEFAULT_PILOT_AVATAR_URL;

  return (
    <div
      className={`relative shrink-0 rounded-full overflow-hidden bg-[#0F2147] flex items-center justify-center ${sizeClass} ${ringClass}`}
    >
      {!failed ? (
        <img
          src={src}
          alt={alt}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="w-full h-full object-cover"
        />
      ) : (
        <svg viewBox="0 0 48 48" className="w-3/4 h-3/4" aria-hidden="true">
          <circle cx="24" cy="18" r="9" fill="#F5B700" />
          <path d="M8 42 C10 32 38 32 40 42" fill="#38BDF8" />
        </svg>
      )}
    </div>
  );
};

export const VsmTitleLockup: React.FC<{
  className?: string;
  customGameLogoUrl?: string | null;
  variant?: 'default' | 'scenic';
}> = ({ className = '', customGameLogoUrl, variant = 'default' }) => {
  const safeLogoUrl = sanitizeSafeImageSrc(customGameLogoUrl);
  if (safeLogoUrl) {
    return (
      <div className={`flex flex-col items-start ${className}`}>
        <img
          src={safeLogoUrl}
          alt="SKYFACE SAGA Official Game Logo"
          referrerPolicy="no-referrer"
          className="max-h-24 sm:max-h-32 w-auto object-contain"
        />
      </div>
    );
  }

  if (variant === 'scenic') {
    return (
      <div className={`select-none ${className}`}>
        {/* Gold diamond ornamental top hairline */}
        <svg
          viewBox="0 0 320 12"
          className="w-60 sm:w-72 h-3 mb-2"
          aria-hidden="true"
        >
          <line
            x1="0"
            y1="6"
            x2="152"
            y2="6"
            stroke="#F5B700"
            strokeWidth="1.25"
            strokeOpacity="0.85"
          />
          <polygon points="160,1 165,6 160,11 155,6" fill="#F5B700" />
          <line
            x1="168"
            y1="6"
            x2="320"
            y2="6"
            stroke="#F5B700"
            strokeWidth="1.25"
            strokeOpacity="0.85"
          />
        </svg>

        <div className="text-[11px] sm:text-xs font-mono-score font-bold uppercase tracking-[0.22em] text-[#FFD24C] drop-shadow-[0_2px_6px_rgba(2,6,18,0.95)] mb-1">
          FLY YOUR FACE · SKYFACE ARCADE
        </div>

        <h1 className="font-display font-extrabold text-4xl sm:text-5xl lg:text-[58px] leading-[0.95] tracking-[-0.02em] drop-shadow-[0_4px_0_rgba(5,12,27,0.96)]">
          <span className="text-white">SKYFACE </span>
          <span className="text-[#F5B700]">SAGA</span>
        </h1>

        <div className="flex items-center gap-2.5 mt-2.5 max-w-[290px]">
          <span className="h-[1.5px] flex-1 bg-[#F5B700]/75" aria-hidden="true" />
          <span className="text-[10px] font-mono-score font-bold uppercase tracking-[0.26em] text-[#FFE58F] drop-shadow-[0_1px_4px_rgba(2,6,18,0.95)] whitespace-nowrap">
            SOAR HIGH
          </span>
          <span className="h-[1.5px] flex-1 bg-[#F5B700]/75" aria-hidden="true" />
        </div>
      </div>
    );
  }

  return (
    <div className={`select-none ${className}`}>
      <div className="inline-flex items-center gap-2 text-[11px] font-mono-score font-bold uppercase tracking-[0.22em] text-slate-300 mb-1.5">
        <span className="text-[#38BDF8]">FLY YOUR FACE</span>
        <span aria-hidden="true" className="text-slate-500">
          /
        </span>
        <span className="text-[#FFD24C]">UNLIMITED SKY ARCADE</span>
      </div>
      <h1 className="font-display font-extrabold text-4xl sm:text-6xl lg:text-[62px] leading-[0.94] tracking-[-0.03em] text-white">
        SKYFACE{' '}
        <span className="inline-block bg-gradient-to-r from-[#F5B700] to-[#FFD24C] text-[#050C1B] px-3 py-0.5 rounded-xl border border-[#FFE58F] shadow-[0_4px_16px_rgba(245,183,0,0.4)]">
          SAGA
        </span>
      </h1>
    </div>
  );
};
