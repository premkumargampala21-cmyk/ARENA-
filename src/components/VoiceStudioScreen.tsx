import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Film,
  Gauge,
  Globe,
  Loader2,
  Mic,
  Music,
  Play,
  Shuffle,
  Square,
  UserCheck,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { AppSettings } from '../game/types';
import {
  DIALOGUE_STYLE_META,
  DIALOGUE_STYLE_ORDER,
  getCandidatesForEvent,
  getDialoguesForStyle,
} from '../voice/dialogueCatalog';
import {
  DialogueStyleId,
  GameVoiceEvent,
  VoiceGender,
  VoiceLanguage,
  VoicePackId,
  VoicePreferences,
  VoicePreloadState,
} from '../voice/types';
import { audioManager } from '../voice/audioManager';
import {
  VOICE_PACK_META,
  VOICE_PACK_ORDER,
  VOICE_SPEED_MAX,
  VOICE_SPEED_MIN,
  clampVoiceSpeed,
  clampVoiceVolume,
  getDialogueSpokenText,
  resolveDefaultPackForGender,
} from '../voice/voiceRules';
import { VsmCollegeLogo } from './VsmBrandMark';

interface VoiceStudioScreenProps {
  playerName: string;
  playerScopeLabel: string;
  preferences: VoicePreferences;
  settings: AppSettings;
  preloadState: VoicePreloadState;
  customLogoUrl: string | null;
  onSavePreferences: (next: VoicePreferences) => void;
  onUpdateSettings: (next: AppSettings) => void;
  onBack: () => void;
}

const PREVIEW_EVENTS: { id: GameVoiceEvent; label: string }[] = [
  { id: 'game_start', label: 'Game Start' },
  { id: 'score_milestone', label: 'Milestone' },
  { id: 'near_miss', label: 'Near Miss' },
  { id: 'level_complete', label: 'Level Clear' },
  { id: 'new_record', label: 'New Record' },
  { id: 'game_over', label: 'Game Over' },
];

export const VoiceStudioScreen: React.FC<VoiceStudioScreenProps> = ({
  playerName,
  playerScopeLabel,
  preferences,
  settings,
  preloadState,
  customLogoUrl,
  onSavePreferences,
  onUpdateSettings,
  onBack,
}) => {
  const [draft, setDraft] = useState<VoicePreferences>(preferences);
  const draftRef = useRef<VoicePreferences>(preferences);
  const [previewEvent, setPreviewEvent] = useState<GameVoiceEvent>('game_start');
  const [previewBusy, setPreviewBusy] = useState<string | null>(null);
  const [previewTranscript, setPreviewTranscript] = useState<{
    text: string;
    transliteration: string;
    label: string;
    cached: boolean;
    sourceLabel: string;
  } | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const updateDraft = (updater: (prev: VoicePreferences) => VoicePreferences) => {
    const next = updater(draftRef.current);
    draftRef.current = next;
    setDraft(next);
  };

  useEffect(() => {
    draftRef.current = preferences;
    setDraft(preferences);
  }, [preferences]);

  const sampleLine = useMemo(() => {
    const list = getCandidatesForEvent(draft.style, previewEvent, false);
    return list[0];
  }, [draft.style, previewEvent]);

  const isDirty = useMemo(
    () => JSON.stringify(draft) !== JSON.stringify(preferences),
    [draft, preferences],
  );

  const selectGender = (gender: VoiceGender) => {
    updateDraft((prev) => ({
      ...prev,
      gender,
      voicePack: resolveDefaultPackForGender(gender, prev.voicePack),
    }));
  };

  const selectVoicePack = (packId: VoicePackId) => {
    const pack = VOICE_PACK_META[packId];
    updateDraft((prev) => ({
      ...prev,
      voicePack: packId,
      gender: pack.gender,
    }));
  };

  const runPreview = async (
    targetKey: string,
    packOverride?: VoicePackId,
  ) => {
    setPreviewError(null);
    setPreviewBusy(targetKey);
    const activePack = packOverride ?? draft.voicePack;
    const packMeta = VOICE_PACK_META[activePack];
    const effectivePrefs: VoicePreferences = {
      ...draft,
      enabled: true,
      voicePack: activePack,
      gender: packMeta.gender,
    };

    const res = await audioManager.previewVoice(effectivePrefs, previewEvent);

    setPreviewBusy(null);
    const srcLabel =
      res.source === 'elevenlabs-mp3'
        ? 'Studio MP3'
        : res.cached
          ? 'Instant Buffer'
          : 'Live Stream';

    if (res.ok) {
      setPreviewTranscript({
        text: getDialogueSpokenText(res.line, effectivePrefs.language),
        transliteration: res.line.transliteration,
        label: `${packMeta.name} · ${DIALOGUE_STYLE_META[res.line.style].name}`,
        cached: res.cached,
        sourceLabel: srcLabel,
      });
    } else if (res.error && res.error !== 'Superseded by newer event') {
      setPreviewTranscript({
        text: getDialogueSpokenText(res.line, effectivePrefs.language),
        transliteration: res.line.transliteration,
        label: `${packMeta.name} · ${DIALOGUE_STYLE_META[res.line.style].name}`,
        cached: false,
        sourceLabel: 'Subtitle Fallback',
      });
      setPreviewError(res.error);
    }
  };

  const handleSave = () => {
    const latest = draftRef.current;
    onSavePreferences(latest);
    const packMeta = VOICE_PACK_META[latest.voicePack];
    setSavedNotice(
      `Saved for ${playerName || 'Pilot'}: ${packMeta.name} · ${DIALOGUE_STYLE_META[latest.style].name} (${latest.speed.toFixed(2)}x)`,
    );
    window.setTimeout(() => setSavedNotice(null), 3200);
  };

  const speedLabel =
    draft.speed <= 0.82
      ? 'Dramatic Slow'
      : draft.speed <= 0.95
        ? 'Natural Cinema'
        : 'Energetic Fast';

  return (
    <div
      data-testid="voice-studio-screen"
      className="absolute inset-0 z-20 flex items-center justify-center p-3 sm:p-5 neo-dot-grid overflow-y-auto vsm-scroll"
    >
      <div className="w-full max-w-4xl arcade-card rounded-2xl shadow-2xl overflow-hidden my-auto">
        {/* Top Studio Bar */}
        <header className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-4 border-b border-[#38BDF8]/25 bg-[#071126]">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              data-testid="voice-back-btn"
              onClick={() => {
                audioManager.stop();
                onBack();
              }}
              aria-label="Back to previous screen"
              className="w-10 h-10 rounded-xl bg-[#0F2147] hover:bg-[#17326A] border border-[#38BDF8]/30 flex items-center justify-center text-white transition-colors cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <VsmCollegeLogo customLogoUrl={customLogoUrl} size="sm" />
            <div className="min-w-0">
              <h1 className="font-display text-lg sm:text-xl font-black text-white tracking-wide truncate">
                TELUGU <span className="text-[#F5B700]">VOICE STUDIO</span>
              </h1>
              <p className="text-xs text-[#38BDF8] truncate">
                4 original Andhra Pradesh voice packs · Peaceful ambient sound &amp; zero-lag audio
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="hidden md:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#060F24] border border-white/10 text-[11px] text-slate-300">
              <UserCheck className="w-3.5 h-3.5 text-[#38BDF8]" />
              <span className="truncate max-w-[125px]">
                {playerName || 'Pilot'} ({playerScopeLabel})
              </span>
            </div>

            <button
              type="button"
              role="switch"
              data-testid="voice-master-toggle"
              aria-checked={draft.enabled}
              aria-label="Toggle cinematic dialogue voice on or off"
              onClick={() =>
                updateDraft((prev) => ({ ...prev, enabled: !prev.enabled }))
              }
              className={`px-3 py-2 rounded-xl text-xs font-display font-bold flex items-center gap-1.5 transition-colors cursor-pointer ${
                draft.enabled
                  ? 'bg-[#F5B700] text-[#050C1B]'
                  : 'bg-[#050C1B] text-slate-400 border border-white/15'
              }`}
            >
              {draft.enabled ? (
                <Volume2 className="w-4 h-4" />
              ) : (
                <VolumeX className="w-4 h-4" />
              )}
              <span>{draft.enabled ? 'Dialogue ON' : 'Dialogue OFF'}</span>
            </button>
          </div>
        </header>

        {/* Scrollable Studio Body */}
        <div className="p-4 sm:p-6 space-y-5 max-h-[62vh] overflow-y-auto vsm-scroll">
          {savedNotice && (
            <div
              role="status"
              data-testid="voice-saved-notice"
              className="rounded-xl bg-emerald-500/15 border border-emerald-400/45 px-4 py-3 text-xs text-emerald-100 flex items-center gap-2"
            >
              <Check className="w-4 h-4 text-emerald-300 shrink-0" />
              <span>{savedNotice}</span>
            </div>
          )}

          {/* 1. FOUR SELECTABLE TELUGU VOICE PACKS + MALE/FEMALE QUICK SWITCH */}
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display font-bold text-sm sm:text-base text-white flex items-center gap-2">
                <Mic className="w-4 h-4 text-[#F5B700]" />
                <span>1. Select Voice Pack (4 Original Personas)</span>
              </h2>

              <div className="flex items-center gap-1.5 bg-[#060F24] p-1 rounded-xl border border-white/10">
                <button
                  type="button"
                  data-testid="voice-gender-male"
                  aria-pressed={draft.gender === 'male'}
                  onClick={() => selectGender('male')}
                  className={`px-3 py-1 rounded-lg text-xs font-display font-bold transition-colors cursor-pointer ${
                    draft.gender === 'male'
                      ? 'bg-[#F5B700] text-[#050C1B]'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Male Voices
                </button>
                <button
                  type="button"
                  data-testid="voice-gender-female"
                  aria-pressed={draft.gender === 'female'}
                  onClick={() => selectGender('female')}
                  className={`px-3 py-1 rounded-lg text-xs font-display font-bold transition-colors cursor-pointer ${
                    draft.gender === 'female'
                      ? 'bg-[#F5B700] text-[#050C1B]'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Female Voices
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {VOICE_PACK_ORDER.map((packId) => {
                const pack = VOICE_PACK_META[packId];
                const selected = draft.voicePack === packId;
                const busy = previewBusy === packId;
                const legacyPreviewTestId =
                  packId === 'mass_legend'
                    ? 'voice-preview-male'
                    : packId === 'female_mass_hero'
                      ? 'voice-preview-female'
                      : `voice-preview-${packId}`;

                return (
                  <div
                    key={packId}
                    className={`rounded-xl border p-3.5 transition-all flex flex-col justify-between gap-2.5 ${
                      selected
                        ? 'bg-[#12264A] border-[#F5B700] shadow-[0_0_20px_rgba(245,183,0,0.16)]'
                        : 'bg-[#060E20] border-white/12 hover:border-[#38BDF8]/40'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-display font-extrabold text-sm sm:text-base text-white">
                          {pack.name}
                        </span>
                        <span
                          className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded"
                          style={{
                            color: selected ? '#050C1B' : pack.accentHex,
                            backgroundColor: selected
                              ? '#F5B700'
                              : 'rgba(255,255,255,0.06)',
                          }}
                        >
                          {selected ? 'Active' : pack.gender}
                        </span>
                      </div>
                      <div
                        className="text-[11px] font-semibold mt-0.5"
                        style={{ color: pack.accentHex }}
                      >
                        {pack.teluguBadge} · {pack.tagline}
                      </div>
                      <p className="text-[11px] text-slate-300 mt-1 leading-relaxed">
                        {pack.description}
                      </p>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-1">
                      <button
                        type="button"
                        data-testid={`voice-pack-${packId}`}
                        aria-pressed={selected}
                        onClick={() => selectVoicePack(packId)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-display font-bold transition-colors cursor-pointer ${
                          selected
                            ? 'bg-[#F5B700]/20 text-[#FFD24C] border border-[#F5B700]/50'
                            : 'bg-[#0F2147] hover:bg-[#17326A] text-slate-200 border border-white/15'
                        }`}
                      >
                        {selected ? 'Selected' : 'Use Pack'}
                      </button>

                      <button
                        type="button"
                        data-testid={legacyPreviewTestId}
                        disabled={previewBusy !== null}
                        onClick={() => runPreview(packId, packId)}
                        className="px-3 py-1.5 rounded-lg bg-[#0EA5E9]/20 hover:bg-[#0EA5E9]/32 border border-[#38BDF8]/45 text-[#BAE6FD] text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60"
                      >
                        {busy ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Play className="w-3.5 h-3.5 fill-current" />
                        )}
                        <span>{busy ? 'Loading…' : 'Preview'}</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* 2. CINEMATIC DIALOGUE STYLES (6 PACKS) */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display font-bold text-sm sm:text-base text-white flex items-center gap-2">
                <Film className="w-4 h-4 text-[#F5B700]" />
                <span>2. Dialogue Script Style (96 Original Lines)</span>
              </h2>
              <span className="text-[11px] text-[#F5B700] font-mono-score">
                16 Variations / Style
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {DIALOGUE_STYLE_ORDER.map((styleId: DialogueStyleId) => {
                const meta = DIALOGUE_STYLE_META[styleId];
                const active = draft.style === styleId;
                const count = getDialoguesForStyle(styleId).length;
                return (
                  <button
                    key={styleId}
                    type="button"
                    data-testid={`voice-style-${styleId}`}
                    aria-pressed={active}
                    onClick={() =>
                      updateDraft((prev) => ({ ...prev, style: styleId }))
                    }
                    className={`text-left rounded-xl p-3 border transition-all cursor-pointer ${
                      active
                        ? 'bg-[#12264A] border-[#F5B700] shadow-[0_0_16px_rgba(245,183,0,0.16)]'
                        : 'bg-[#060E20] border-white/10 hover:border-[#38BDF8]/40'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display font-bold text-sm text-white">
                        {meta.name}
                      </span>
                      <span
                        className="text-[10px] font-mono-score font-bold px-1.5 py-0.5 rounded bg-[#050C1B]/80"
                        style={{ color: meta.accentHex }}
                      >
                        {count} lines
                      </span>
                    </div>
                    <div
                      className="text-[11px] font-semibold mt-0.5"
                      style={{ color: meta.accentHex }}
                    >
                      {meta.teluguLabel}
                    </div>
                    <p className="text-[11px] text-slate-300 mt-1 leading-snug">
                      {meta.tagline}
                    </p>
                  </button>
                );
              })}
            </div>
          </section>

          {/* 3. LANGUAGE, SPEAKING SPEED, VOICE VOLUME & PEACEFUL BACKGROUND MUSIC */}
          <section className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {/* Language & Random Cycling */}
            <div className="rounded-xl bg-[#060E20] border border-white/10 p-4 space-y-3">
              <div className="flex items-center gap-2 text-xs font-display font-bold uppercase tracking-wider text-[#38BDF8]">
                <Globe className="w-4 h-4" />
                <span>Telugu Language &amp; Variety</span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    {
                      id: 'te' as VoiceLanguage,
                      title: 'Pure Telugu',
                      sub: 'తెలుగు (Andhra)',
                    },
                    {
                      id: 'te-en' as VoiceLanguage,
                      title: 'Telugu + English',
                      sub: 'Natural Tenglish',
                    },
                  ] as const
                ).map((lang) => {
                  const active = draft.language === lang.id;
                  return (
                    <button
                      key={lang.id}
                      type="button"
                      data-testid={`voice-lang-${lang.id}`}
                      aria-pressed={active}
                      onClick={() =>
                        updateDraft((prev) => ({ ...prev, language: lang.id }))
                      }
                      className={`p-2.5 rounded-lg border text-left transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#0EA5E9]/20 border-[#38BDF8] text-white'
                          : 'bg-[#050C1B] border-white/10 text-slate-300 hover:border-white/25'
                      }`}
                    >
                      <div className="text-xs font-bold">{lang.title}</div>
                      <div className="text-[10px] text-slate-400">
                        {lang.sub}
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-white/10">
                <div className="flex items-center gap-2">
                  <Shuffle className="w-4 h-4 text-[#F5B700]" />
                  <div>
                    <div className="text-xs font-bold text-white">
                      Random Dialogue Cycling
                    </div>
                    <div className="text-[10px] text-slate-400">
                      Avoids repeating recent lines
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  data-testid="voice-random-toggle"
                  aria-checked={draft.randomDialogue}
                  onClick={() =>
                    updateDraft((prev) => ({
                      ...prev,
                      randomDialogue: !prev.randomDialogue,
                    }))
                  }
                  className={`px-3 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                    draft.randomDialogue
                      ? 'bg-[#F5B700] text-[#050C1B]'
                      : 'bg-[#050C1B] text-slate-400 border border-white/15'
                  }`}
                >
                  {draft.randomDialogue ? 'ON' : 'OFF'}
                </button>
              </div>
            </div>

            {/* Speaking Speed & Voice Volume */}
            <div className="rounded-xl bg-[#060E20] border border-white/10 p-4 space-y-3.5">
              <div>
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span className="font-display font-bold uppercase tracking-wider text-[#38BDF8] flex items-center gap-1.5">
                    <Gauge className="w-4 h-4" />
                    <span>Speaking Speed</span>
                  </span>
                  <span
                    data-testid="voice-speed-value"
                    className="font-mono-score font-bold text-[#FFD24C]"
                  >
                    {draft.speed.toFixed(2)}x · {speedLabel}
                  </span>
                </div>
                <input
                  type="range"
                  data-testid="voice-speed-slider"
                  aria-label="Voice speaking speed"
                  min={VOICE_SPEED_MIN}
                  max={VOICE_SPEED_MAX}
                  step={0.05}
                  value={draft.speed}
                  onChange={(e) =>
                    updateDraft((prev) => ({
                      ...prev,
                      speed: clampVoiceSpeed(Number(e.target.value)),
                    }))
                  }
                  className="w-full accent-[#F5B700]"
                />
                <div className="flex justify-between text-[10px] text-slate-400 font-mono-score mt-0.5">
                  <span>0.75x Slow</span>
                  <span>0.90x Default</span>
                  <span>1.10x Brisk</span>
                </div>
              </div>

              <div className="pt-2 border-t border-white/10">
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span className="font-display font-bold uppercase tracking-wider text-slate-200 flex items-center gap-1.5">
                    <Volume2 className="w-4 h-4 text-[#F5B700]" />
                    <span>Voice Volume</span>
                  </span>
                  <span
                    data-testid="voice-volume-value"
                    className="font-mono-score font-bold text-white"
                  >
                    {Math.round(draft.volume * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  data-testid="voice-volume-slider"
                  aria-label="Dialogue voice volume"
                  min={0}
                  max={1}
                  step={0.05}
                  value={draft.volume}
                  onChange={(e) =>
                    updateDraft((prev) => ({
                      ...prev,
                      volume: clampVoiceVolume(Number(e.target.value)),
                    }))
                  }
                  className="w-full accent-[#38BDF8]"
                />
              </div>
            </div>

            {/* Peaceful Background Music Controls (with automatic ducking) */}
            <div className="sm:col-span-2 rounded-xl bg-[#060E20] border border-white/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-[#0EA5E9]/15 border border-[#38BDF8]/35 flex items-center justify-center text-[#38BDF8] shrink-0">
                  <Music className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-display font-bold text-white">
                    Peaceful Ambient Sky Music
                  </div>
                  <div className="text-[11px] text-slate-400">
                    Softly ducks automatically whenever Telugu dialogue speaks
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-2 min-w-[170px]">
                  <span className="text-[11px] font-mono-score text-slate-300">
                    {Math.round(settings.musicVolume * 100)}%
                  </span>
                  <input
                    type="range"
                    data-testid="voice-music-volume-slider"
                    aria-label="Background music volume"
                    min={0}
                    max={1}
                    step={0.05}
                    value={settings.musicVolume}
                    disabled={!settings.musicEnabled}
                    onChange={(e) =>
                      onUpdateSettings({
                        ...settings,
                        musicVolume: Number(e.target.value),
                      })
                    }
                    className="w-28 sm:w-36 accent-[#38BDF8]"
                  />
                </div>

                <button
                  type="button"
                  role="switch"
                  data-testid="voice-music-toggle"
                  aria-checked={settings.musicEnabled}
                  onClick={() =>
                    onUpdateSettings({
                      ...settings,
                      musicEnabled: !settings.musicEnabled,
                    })
                  }
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                    settings.musicEnabled
                      ? 'bg-[#0EA5E9] text-[#050C1B]'
                      : 'bg-[#050C1B] text-slate-400 border border-white/15'
                  }`}
                >
                  {settings.musicEnabled ? 'Music ON' : 'Music OFF'}
                </button>
              </div>
            </div>
          </section>

          {/* 4. LIVE EVENT AUDITION DECK */}
          <section className="rounded-xl bg-[#1D1714] border border-[#38BDF8]/25 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-display font-bold text-white uppercase tracking-wider">
                Live Event Dialogue Audition
              </div>
              <div className="flex flex-wrap gap-1.5">
                {PREVIEW_EVENTS.map((ev) => (
                  <button
                    key={ev.id}
                    type="button"
                    onClick={() => setPreviewEvent(ev.id)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                      previewEvent === ev.id
                        ? 'bg-[#F5B700] text-[#050C1B]'
                        : 'bg-[#0E1E3B] text-slate-300 hover:text-white border border-white/10'
                    }`}
                  >
                    {ev.label}
                  </button>
                ))}
              </div>
            </div>

            {sampleLine && (
              <div className="rounded-lg bg-[#050C1B] border border-white/10 p-3">
                <div className="flex items-center justify-between gap-2 text-[10px] uppercase tracking-wider text-[#38BDF8] font-bold">
                  <span>
                    {previewTranscript?.label ??
                      `${VOICE_PACK_META[draft.voicePack].name} · ${DIALOGUE_STYLE_META[draft.style].name}`}
                  </span>
                  <span className="text-emerald-300">
                    {previewTranscript
                      ? previewTranscript.sourceLabel
                      : preloadState.status === 'ready'
                        ? 'Audio Ready'
                        : 'Preloading…'}
                  </span>
                </div>
                <div
                  data-testid="voice-preview-transcript"
                  className="mt-1 text-sm sm:text-base font-extrabold text-[#FFD24C]"
                >
                  {previewTranscript?.text ??
                    getDialogueSpokenText(sampleLine, draft.language)}
                </div>
                <div className="text-[11px] text-slate-400 italic mt-0.5">
                  “
                  {previewTranscript?.transliteration ??
                    sampleLine.transliteration}
                  ”
                </div>
                {previewError && (
                  <div className="mt-2 text-[11px] text-amber-300">
                    {previewError}
                  </div>
                )}
              </div>
            )}
          </section>
        </div>

        {/* Pinned Action Bar — Preview, Stop, Save always visible */}
        <footer className="flex flex-wrap items-center justify-between gap-2.5 px-4 sm:px-6 py-3.5 border-t border-[#38BDF8]/25 bg-[#071126]">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="voice-preview-active"
              disabled={previewBusy !== null}
              onClick={() => runPreview('active')}
              className="px-4 py-2.5 rounded-xl bg-[#0EA5E9] hover:bg-[#38BDF8] text-[#050C1B] font-display font-extrabold text-xs sm:text-sm flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60"
            >
              {previewBusy === 'active' ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Play className="w-4 h-4 fill-current" />
              )}
              <span>
                {previewBusy === 'active' ? 'Preparing Voice…' : 'Preview Voice'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => audioManager.stop()}
              className="px-3.5 py-2.5 rounded-xl bg-[#050C1B] hover:bg-[#0F2147] border border-white/15 text-slate-200 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Square className="w-3.5 h-3.5 fill-current" />
              <span>Stop</span>
            </button>
          </div>

          <button
            type="button"
            data-testid="voice-save-btn"
            onClick={handleSave}
            className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#F5B700] to-[#FFD24C] hover:brightness-105 text-[#050C1B] font-display font-extrabold text-xs sm:text-sm flex items-center gap-1.5 arcade-glow-gold transition-all cursor-pointer"
          >
            <Check className="w-4 h-4" />
            <span>{isDirty ? 'Save Preferences' : 'Preferences Saved'}</span>
          </button>
        </footer>
      </div>
    </div>
  );
};
