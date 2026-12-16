import {
  CINEMATIC_DIALOGUE_CATALOG,
  DIALOGUE_STYLE_META,
  DIALOGUE_STYLE_ORDER,
  getCandidatesForEvent,
} from './dialogueCatalog.ts';
import type {
  CinematicDialogueLine,
  DialogueStyleId,
  EventSchedulePolicy,
  GameVoiceEvent,
  QueuedDialogueItem,
  VoiceGender,
  VoiceLanguage,
  VoicePackId,
  VoicePackMeta,
  VoicePreferences,
} from './types.ts';

export const VOICE_SPEED_MIN = 0.75;
export const VOICE_SPEED_MAX = 1.1;
export const VOICE_SPEED_DEFAULT = 0.9;

export const VOICE_PACK_ORDER: VoicePackId[] = [
  'mass_legend',
  'female_mass_hero',
  'friendly_male',
  'friendly_female',
];

export const VOICE_PACK_META: Record<VoicePackId, VoicePackMeta> = {
  mass_legend: {
    id: 'mass_legend',
    name: 'Telugu Mass Legend',
    teluguBadge: 'మాస్ లెజెండ్',
    gender: 'male',
    tagline: 'Deep, Mature & Commanding Royal Telugu Hero',
    description:
      'Original resonant Andhra Pradesh mature male voice with controlled theater punch, warm composed authority, and clear dramatic pauses.',
    personaPrompt:
      'Native Telugu, Andhra Pradesh regional pronunciation. Mature adult male, studio-quality audio. Naturally deep, rich, resonant and commanding original Telugu mass hero voice. Confident, warm, composed with controlled cinematic punch and natural pauses, never shouting or robotic, completely original voice.',
    accentHex: '#F5B700',
    envVarName: 'ELEVENLABS_VOICE_ID_MASS_LEGEND',
    elevenLabsSettings: {
      stability: 0.44,
      similarity_boost: 0.82,
      style: 0.68,
      use_speaker_boost: true,
    },
  },
  female_mass_hero: {
    id: 'female_mass_hero',
    name: 'Female Mass Hero',
    teluguBadge: 'ఫీమేల్ మాస్ హీరో',
    gender: 'female',
    tagline: 'Confident, Expressive & Reassuring Companion',
    description:
      'Original clear Andhra Pradesh adult female voice with smooth conversational Telugu, vibrant celebration energy, and calm composure.',
    personaPrompt:
      'Native Telugu, Andhra Pradesh regional pronunciation. Adult female, studio-quality audio. Warm, clear, naturally expressive confident cinematic game companion. Friendly, expressive, reassuring with smooth conversational Telugu, gentle cinematic emphasis, energetic on achievements and calm during flight, never robotic or shouting, completely original voice.',
    accentHex: '#EC4899',
    envVarName: 'ELEVENLABS_VOICE_ID_FEMALE_MASS_HERO',
    elevenLabsSettings: {
      stability: 0.5,
      similarity_boost: 0.8,
      style: 0.58,
      use_speaker_boost: true,
    },
  },
  friendly_male: {
    id: 'friendly_male',
    name: 'Friendly Male',
    teluguBadge: 'ఫ్రెండ్లీ మేల్',
    gender: 'male',
    tagline: 'Relaxed, Warm & Natural Telugu Companion',
    description:
      'Peaceful conversational Andhra Pradesh male voice with easygoing warmth, gentle encouragement, and soothing clarity.',
    personaPrompt:
      'Native Telugu, Andhra Pradesh regional pronunciation. Friendly adult male, studio-quality audio. Relaxed, warm, natural conversational Telugu voice with gentle reassuring cadence, peaceful pacing, clear articulation and authentic smiles, never robotic.',
    accentHex: '#38BDF8',
    envVarName: 'ELEVENLABS_VOICE_ID_FRIENDLY_MALE',
    elevenLabsSettings: {
      stability: 0.64,
      similarity_boost: 0.78,
      style: 0.36,
      use_speaker_boost: true,
    },
  },
  friendly_female: {
    id: 'friendly_female',
    name: 'Friendly Female',
    teluguBadge: 'ఫ్రెండ్లీ ఫీమేల్',
    gender: 'female',
    tagline: 'Gentle, Peaceful & Natural Telugu Companion',
    description:
      'Soothing, graceful Andhra Pradesh female voice tuned for a serene sky flight with soft, encouraging Telugu expressions.',
    personaPrompt:
      'Native Telugu, Andhra Pradesh regional pronunciation. Gentle adult female, studio-quality audio. Soft, warm, peaceful and naturally expressive conversational Telugu voice with calm reassuring rhythm, smooth pauses and crystal clarity, never robotic.',
    accentHex: '#34D399',
    envVarName: 'ELEVENLABS_VOICE_ID_FRIENDLY_FEMALE',
    elevenLabsSettings: {
      stability: 0.68,
      similarity_boost: 0.78,
      style: 0.32,
      use_speaker_boost: true,
    },
  },
};

export const DEFAULT_VOICE_PREFERENCES: VoicePreferences = {
  enabled: true,
  gender: 'male',
  voicePack: 'mass_legend',
  style: 'mass_hero',
  language: 'te',
  speed: VOICE_SPEED_DEFAULT,
  volume: 0.9,
  randomDialogue: true,
};

export const EVENT_POLICIES: Record<GameVoiceEvent, EventSchedulePolicy> = {
  near_obstacle: { priority: 1, cooldownMs: 9000, interruptsLower: false, maxQueueAgeMs: 900 },
  first_score: { priority: 2, cooldownMs: 5500, interruptsLower: false, maxQueueAgeMs: 1800 },
  score_milestone: { priority: 2, cooldownMs: 7500, interruptsLower: false, maxQueueAgeMs: 1800 },
  near_miss: { priority: 2, cooldownMs: 7000, interruptsLower: false, maxQueueAgeMs: 1400 },
  drone_kill: { priority: 2, cooldownMs: 6500, interruptsLower: false, maxQueueAgeMs: 1200 },
  quiz_correct: { priority: 3, cooldownMs: 4200, interruptsLower: true, maxQueueAgeMs: 1800 },
  quiz_wrong: { priority: 3, cooldownMs: 4200, interruptsLower: true, maxQueueAgeMs: 1800 },
  game_start: { priority: 3, cooldownMs: 3500, interruptsLower: true, maxQueueAgeMs: 2200 },
  high_score: { priority: 4, cooldownMs: 10000, interruptsLower: true, maxQueueAgeMs: 2800 },
  personal_best: { priority: 4, cooldownMs: 8500, interruptsLower: true, maxQueueAgeMs: 2800 },
  game_over: { priority: 4, cooldownMs: 2400, interruptsLower: true, maxQueueAgeMs: 2500 },
  level_complete: { priority: 5, cooldownMs: 4000, interruptsLower: true, maxQueueAgeMs: 3500 },
  new_record: { priority: 5, cooldownMs: 5000, interruptsLower: true, maxQueueAgeMs: 3500 },
  final_victory: { priority: 6, cooldownMs: 3000, interruptsLower: true, maxQueueAgeMs: 4000 },
};

export function resolveDefaultPackForGender(
  gender: VoiceGender,
  currentPack?: VoicePackId,
): VoicePackId {
  if (currentPack && VOICE_PACK_META[currentPack]?.gender === gender) {
    return currentPack;
  }
  const isFriendly =
    currentPack === 'friendly_male' || currentPack === 'friendly_female';
  if (gender === 'female') {
    return isFriendly ? 'friendly_female' : 'female_mass_hero';
  }
  return isFriendly ? 'friendly_male' : 'mass_legend';
}

export function clampVoiceSpeed(speed: number): number {
  if (!Number.isFinite(speed)) return VOICE_SPEED_DEFAULT;
  const clamped = Math.max(VOICE_SPEED_MIN, Math.min(VOICE_SPEED_MAX, speed));
  return Math.round(clamped * 100) / 100;
}

export function clampVoiceVolume(volume: number): number {
  if (!Number.isFinite(volume)) return 0.9;
  const clamped = Math.max(0, Math.min(1, volume));
  return Math.round(clamped * 100) / 100;
}

export function sanitizeVoicePreferences(
  input: Partial<VoicePreferences> | null | undefined,
): VoicePreferences {
  if (!input || typeof input !== 'object') {
    return { ...DEFAULT_VOICE_PREFERENCES };
  }

  let voicePack: VoicePackId;
  let gender: VoiceGender;

  if (
    input.voicePack &&
    VOICE_PACK_ORDER.includes(input.voicePack as VoicePackId)
  ) {
    voicePack = input.voicePack as VoicePackId;
    gender = VOICE_PACK_META[voicePack].gender;
  } else {
    gender = input.gender === 'female' ? 'female' : 'male';
    voicePack = resolveDefaultPackForGender(gender);
  }

  const style: DialogueStyleId = DIALOGUE_STYLE_ORDER.includes(
    input.style as DialogueStyleId,
  )
    ? (input.style as DialogueStyleId)
    : DEFAULT_VOICE_PREFERENCES.style;
  const language: VoiceLanguage =
    input.language === 'te-en' ? 'te-en' : 'te';

  return {
    enabled:
      typeof input.enabled === 'boolean'
        ? input.enabled
        : DEFAULT_VOICE_PREFERENCES.enabled,
    gender,
    voicePack,
    style,
    language,
    speed: clampVoiceSpeed(
      typeof input.speed === 'number' ? input.speed : VOICE_SPEED_DEFAULT,
    ),
    volume: clampVoiceVolume(
      typeof input.volume === 'number'
        ? input.volume
        : DEFAULT_VOICE_PREFERENCES.volume,
    ),
    randomDialogue:
      typeof input.randomDialogue === 'boolean'
        ? input.randomDialogue
        : DEFAULT_VOICE_PREFERENCES.randomDialogue,
  };
}

export function getVoiceStorageKey(playerScopeKey: string): string {
  const safeScope = (playerScopeKey || 'guest')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .slice(0, 64);
  return `free_looms_voice_prefs_v1_${safeScope || 'guest'}`;
}

export function getDialogueSpokenText(
  line: CinematicDialogueLine,
  language: VoiceLanguage,
): string {
  return language === 'te-en' ? line.tenglish : line.telugu;
}

/**
 * Selects the next dialogue line avoiding recent repeats when randomDialogue is enabled,
 * or returning the deterministic signature line when randomDialogue is disabled.
 * Optionally prefers already-cached fresh candidates for zero-lag gameplay reactions.
 */
export function selectDialogueForEvent(params: {
  style: DialogueStyleId;
  event: GameVoiceEvent;
  randomDialogue: boolean;
  recentLineIds: string[];
  cachedLineIds?: ReadonlySet<string>;
  preferCached?: boolean;
  randomFn?: () => number;
}): CinematicDialogueLine {
  const {
    style,
    event,
    randomDialogue,
    recentLineIds,
    cachedLineIds,
    preferCached = false,
    randomFn = Math.random,
  } = params;
  const candidates = getCandidatesForEvent(style, event, randomDialogue);
  if (candidates.length === 0) {
    return CINEMATIC_DIALOGUE_CATALOG[0];
  }
  if (!randomDialogue || candidates.length === 1) {
    return candidates[0];
  }

  const recentSet = new Set(recentLineIds.slice(-6));
  const fresh = candidates.filter((c) => !recentSet.has(c.id));
  const basePool = fresh.length > 0 ? fresh : candidates;

  if (preferCached && cachedLineIds && cachedLineIds.size > 0) {
    const cachedFresh = basePool.filter((c) => cachedLineIds.has(c.id));
    if (cachedFresh.length > 0) {
      const idx = Math.floor(
        Math.max(0, Math.min(0.999999, randomFn())) * cachedFresh.length,
      );
      return cachedFresh[idx];
    }
  }

  const idx = Math.floor(
    Math.max(0, Math.min(0.999999, randomFn())) * basePool.length,
  );
  return basePool[idx];
}

export interface SchedulerSnapshot {
  isPlaying: boolean;
  activePriority: number;
  lastGlobalTriggerAt: number;
  lastEventTriggerAt: Partial<Record<GameVoiceEvent, number>>;
}

export interface ScheduleDecision {
  allow: boolean;
  shouldInterrupt: boolean;
  shouldQueue?: boolean;
  reason?: string;
}

/**
 * Intelligent priority + cooldown gate so dialogues never overlap or spam continuously.
 */
export function evaluateVoiceSchedule(params: {
  event: GameVoiceEvent;
  nowMs: number;
  force?: boolean;
  state: SchedulerSnapshot;
  minGlobalGapMs?: number;
}): ScheduleDecision {
  const { event, nowMs, force = false, state, minGlobalGapMs = 3000 } = params;
  const policy = EVENT_POLICIES[event];

  if (force) {
    return { allow: true, shouldInterrupt: state.isPlaying, shouldQueue: false };
  }

  // Per-event cooldown prevents repeating the same reaction too fast
  const lastSameEvent = state.lastEventTriggerAt[event] ?? 0;
  if (lastSameEvent > 0 && nowMs - lastSameEvent < policy.cooldownMs) {
    return {
      allow: false,
      shouldInterrupt: false,
      shouldQueue: false,
      reason: 'event_cooldown',
    };
  }

  // Never allow overlapping voice recordings
  if (state.isPlaying) {
    if (policy.interruptsLower && policy.priority > state.activePriority) {
      return { allow: true, shouldInterrupt: true, shouldQueue: false };
    }
    // Queue important celebrations (priority >= 4) cleanly if another equal/higher line is playing
    if (policy.priority >= 4) {
      return {
        allow: false,
        shouldInterrupt: false,
        shouldQueue: true,
        reason: 'queued_behind_active',
      };
    }
    return {
      allow: false,
      shouldInterrupt: false,
      shouldQueue: false,
      reason: 'active_higher_or_equal',
    };
  }

  // Global breathing space between ordinary reactions; priority >= 4 can bypass tight gap
  if (
    policy.priority < 4 &&
    state.lastGlobalTriggerAt > 0 &&
    nowMs - state.lastGlobalTriggerAt < minGlobalGapMs
  ) {
    return {
      allow: false,
      shouldInterrupt: false,
      shouldQueue: false,
      reason: 'global_breathing_gap',
    };
  }

  return { allow: true, shouldInterrupt: false, shouldQueue: false };
}

/**
 * Adds a dialogue item into a bounded priority queue, deduplicating by event/dedupeKey
 * and keeping only the highest-priority fresh reactions (max 2 queued).
 */
export function enqueueDialogueItem(
  queue: QueuedDialogueItem[],
  item: QueuedDialogueItem,
  nowMs: number,
  maxQueueSize = 2,
): QueuedDialogueItem[] {
  const fresh = queue.filter(
    (q) =>
      nowMs - q.enqueuedAtMs <= q.maxAgeMs &&
      q.event !== item.event &&
      (!item.dedupeKey || q.dedupeKey !== item.dedupeKey),
  );
  fresh.push(item);
  fresh.sort((a, b) => {
    if (b.priority !== a.priority) return b.priority - a.priority;
    return b.enqueuedAtMs - a.enqueuedAtMs;
  });
  return fresh.slice(0, maxQueueSize);
}

/**
 * Pops the highest-priority non-expired item from the queue, discarding all outdated items.
 */
export function dequeueNextValidDialogue(
  queue: QueuedDialogueItem[],
  nowMs: number,
): { next: QueuedDialogueItem | null; remaining: QueuedDialogueItem[] } {
  const valid = queue.filter((q) => nowMs - q.enqueuedAtMs <= q.maxAgeMs);
  if (valid.length === 0) {
    return { next: null, remaining: [] };
  }
  valid.sort((a, b) => {
    if (b.priority !== a.priority) return b.priority - a.priority;
    return a.enqueuedAtMs - b.enqueuedAtMs;
  });
  const [next, ...remaining] = valid;
  return { next, remaining };
}

/**
 * Maps voice pack / gender to expressive Google Gemini TTS fallback voice persona.
 */
export function resolveGeminiVoiceName(
  genderOrPack: VoiceGender | VoicePackId,
): 'Charon' | 'Fenrir' | 'Kore' | 'Zephyr' {
  if (genderOrPack === 'mass_legend' || genderOrPack === 'male') return 'Charon';
  if (genderOrPack === 'friendly_male') return 'Fenrir';
  if (genderOrPack === 'friendly_female') return 'Zephyr';
  return 'Kore';
}

/**
 * Builds concise, natural-language delivery instructions tailored to the selected Andhra Pradesh voice pack.
 */
export function buildGeminiDeliveryInstruction(params: {
  gender: VoiceGender;
  voicePack?: VoicePackId;
  style: DialogueStyleId;
  language: VoiceLanguage;
  speed?: number;
  emotionDirection: string;
}): string {
  const { gender, style, language, emotionDirection } = params;
  const packId =
    params.voicePack ?? resolveDefaultPackForGender(gender);
  const packMeta = VOICE_PACK_META[packId];
  const styleMeta = DIALOGUE_STYLE_META[style];

  const langDesc =
    language === 'te-en'
      ? 'Natural Andhra Pradesh Telugu blended smoothly with casual English words, relaxed cinema pace (~0.90x), crisp unclipped start and end'
      : 'Pure crystal-clear natural Andhra Pradesh Telugu with authentic intonation, relaxed cinema pace (~0.90x), crisp unclipped start and end';

  return `${packMeta.personaPrompt} Style: ${styleMeta.deliveryBase}. Cue: ${emotionDirection}. ${langDesc}.`;
}

/**
 * Bucket speed into 0.05 increments (retained for display/telemetry).
 */
export function getSpeedCacheBucket(speed: number): string {
  const clamped = clampVoiceSpeed(speed);
  const rounded = Math.round(clamped * 20) / 20;
  return rounded.toFixed(2);
}

/**
 * Speed-independent cache key scoped by voicePack so all 4 packs cache independently
 * and slider speed changes never cause cache misses.
 */
export function buildVoiceCacheKey(params: {
  lineId: string;
  gender: VoiceGender;
  voicePack?: VoicePackId;
  language: VoiceLanguage;
  speed?: number;
}): string {
  const pack = params.voicePack ?? resolveDefaultPackForGender(params.gender);
  return `${params.lineId}|${pack}|${params.language}`;
}

/**
 * Wraps raw 24kHz mono 16-bit little-endian PCM bytes in a standard 44-byte RIFF WAV container.
 */
export function wrapPcm16AsWav(
  pcmBytes: Uint8Array,
  sampleRate = 24000,
  numChannels = 1,
): Uint8Array {
  const bitsPerSample = 16;
  const byteRate = (sampleRate * numChannels * bitsPerSample) / 8;
  const blockAlign = (numChannels * bitsPerSample) / 8;
  const dataSize = pcmBytes.byteLength;
  const wav = new Uint8Array(44 + dataSize);
  const view = new DataView(wav.buffer);

  // "RIFF"
  view.setUint32(0, 0x52494646, false);
  view.setUint32(4, 36 + dataSize, true);
  // "WAVE"
  view.setUint32(8, 0x57415645, false);
  // "fmt "
  view.setUint32(12, 0x666d7420, false);
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitsPerSample, true);
  // "data"
  view.setUint32(36, 0x64617461, false);
  view.setUint32(40, dataSize, true);
  wav.set(pcmBytes, 44);
  return wav;
}

/**
 * Picks high-frequency core line IDs to preload before enabling Play.
 * Covers game_start, game_over, first_score, near_miss, score_milestone, level_complete, new_record.
 */
export function getPrewarmLineIds(
  style: DialogueStyleId,
  randomDialogue: boolean,
): string[] {
  const keyEvents: GameVoiceEvent[] = [
    'game_start',
    'game_over',
    'first_score',
    'near_miss',
    'score_milestone',
    'level_complete',
    'new_record',
  ];
  const ids = new Set<string>();
  for (const ev of keyEvents) {
    const candidates = getCandidatesForEvent(style, ev, false);
    if (candidates[0]) ids.add(candidates[0].id);
    if (randomDialogue && candidates[1]) ids.add(candidates[1].id);
  }
  return Array.from(ids);
}
