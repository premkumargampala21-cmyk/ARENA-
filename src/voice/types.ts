export type VoiceGender = 'male' | 'female';

export type VoicePackId =
  | 'mass_legend'
  | 'female_mass_hero'
  | 'friendly_male'
  | 'friendly_female';

export type DialogueStyleId =
  | 'mass_hero'
  | 'comedy'
  | 'action_thriller'
  | 'hero_elevation'
  | 'motivational'
  | 'mixed_cinema';

export type VoiceLanguage = 'te' | 'te-en';

export type GameVoiceEvent =
  | 'game_start'
  | 'first_score'
  | 'score_milestone'
  | 'near_obstacle'
  | 'near_miss'
  | 'high_score'
  | 'game_over'
  | 'level_complete'
  | 'new_record'
  | 'personal_best'
  | 'final_victory'
  | 'drone_kill'
  | 'quiz_correct'
  | 'quiz_wrong';

export interface VoicePackMeta {
  id: VoicePackId;
  name: string;
  teluguBadge: string;
  gender: VoiceGender;
  tagline: string;
  description: string;
  personaPrompt: string;
  accentHex: string;
  envVarName: string;
  elevenLabsSettings: {
    stability: number;
    similarity_boost: number;
    style: number;
    use_speaker_boost: boolean;
  };
}

export interface VoicePreferences {
  enabled: boolean;
  gender: VoiceGender;
  voicePack: VoicePackId;
  style: DialogueStyleId;
  language: VoiceLanguage;
  speed: number; // 0.75 to 1.10, default 0.90
  volume: number; // 0.0 to 1.0, default 0.90
  randomDialogue: boolean;
}

export interface DialogueStyleMeta {
  id: DialogueStyleId;
  name: string;
  teluguLabel: string;
  tagline: string;
  accentHex: string;
  deliveryBase: string;
}

export interface CinematicDialogueLine {
  id: string;
  style: DialogueStyleId;
  events: GameVoiceEvent[];
  telugu: string;
  tenglish: string;
  transliteration: string;
  emotionDirection: string;
  tone: 'hype' | 'roast' | 'quiz' | 'thriller' | 'victory';
}

export interface ActiveVoiceSubtitle {
  seqId: number;
  lineId: string;
  event: GameVoiceEvent;
  voicePack: VoicePackId;
  style: DialogueStyleId;
  gender: VoiceGender;
  language: VoiceLanguage;
  displayText: string;
  transliteration: string;
  tone: CinematicDialogueLine['tone'];
  source: 'elevenlabs-mp3' | 'gemini-tts' | 'loading' | 'subtitle-only';
  errorNotice?: string;
}

export interface EventSchedulePolicy {
  priority: number; // 1 (lowest) to 6 (highest)
  cooldownMs: number;
  interruptsLower: boolean;
  maxQueueAgeMs: number;
}

export interface QueuedDialogueItem {
  id: string;
  event: GameVoiceEvent;
  line: CinematicDialogueLine;
  priority: number;
  enqueuedAtMs: number;
  maxAgeMs: number;
  dedupeKey?: string;
}

export interface VoicePreloadState {
  status: 'idle' | 'preloading' | 'ready';
  loadedCount: number;
  totalCount: number;
  packId: VoicePackId;
}
