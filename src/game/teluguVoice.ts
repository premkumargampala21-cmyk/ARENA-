import { cinematicVoiceEngine } from '../voice/voiceEngine.ts';
import type { GameVoiceEvent } from '../voice/types.ts';
import type { TeluguRoastEvent } from './types.ts';

export type RoastCategory =
  | 'early_crash'
  | 'mid_crash'
  | 'pro_crash'
  | 'drone_kill'
  | 'quiz_correct'
  | 'quiz_wrong'
  | 'new_best'
  | 'takeoff';

const LEGACY_EVENT_MAP: Record<RoastCategory, GameVoiceEvent> = {
  takeoff: 'game_start',
  early_crash: 'game_over',
  mid_crash: 'game_over',
  pro_crash: 'game_over',
  drone_kill: 'drone_kill',
  quiz_correct: 'quiz_correct',
  quiz_wrong: 'quiz_wrong',
  new_best: 'new_record',
};

/**
 * Compatibility facade forwarding legacy roast triggers cleanly to the
 * upgraded Telugu Cinematic Voice Engine (Gemini 3.8 TTS).
 */
class LegacyTeluguVoiceFacade {
  public setEnabled(enabled: boolean): void {
    cinematicVoiceEngine.updatePreferences({ enabled });
  }

  public subscribe(cb: (evt: TeluguRoastEvent) => void): () => void {
    return cinematicVoiceEngine.subscribe((sub) => {
      if (!sub) return;
      cb({
        id: sub.seqId,
        telugu: sub.displayText,
        transliteration: sub.transliteration,
        tone:
          sub.tone === 'roast'
            ? 'roast'
            : sub.tone === 'quiz'
              ? 'quiz'
              : 'hype',
      });
    });
  }

  public trigger(category: RoastCategory, force = false): TeluguRoastEvent | null {
    const mapped = LEGACY_EVENT_MAP[category];
    const sub = cinematicVoiceEngine.triggerEvent(mapped, { force });
    if (!sub) return null;
    return {
      id: sub.seqId,
      telugu: sub.displayText,
      transliteration: sub.transliteration,
      tone:
        sub.tone === 'roast'
          ? 'roast'
          : sub.tone === 'quiz'
            ? 'quiz'
            : 'hype',
    };
  }
}

export const teluguRoastEngine = new LegacyTeluguVoiceFacade();
