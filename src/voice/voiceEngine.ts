// Re-export SmartAudioManager as cinematicVoiceEngine for full backward compatibility
export {
  SmartAudioManager,
  audioManager,
  audioManager as cinematicVoiceEngine,
  loadPlayerVoicePreferences,
  savePlayerVoicePreferences,
  type VoicePreviewResult,
} from './audioManager.ts';
