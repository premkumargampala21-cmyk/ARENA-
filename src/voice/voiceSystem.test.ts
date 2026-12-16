import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CINEMATIC_DIALOGUE_CATALOG,
  DIALOGUE_STYLE_ORDER,
  getCandidatesForEvent,
  getDialoguesForStyle,
} from './dialogueCatalog.ts';
import type { GameVoiceEvent } from './types.ts';
import {
  DEFAULT_VOICE_PREFERENCES,
  VOICE_PACK_META,
  VOICE_PACK_ORDER,
  VOICE_SPEED_DEFAULT,
  VOICE_SPEED_MAX,
  VOICE_SPEED_MIN,
  buildGeminiDeliveryInstruction,
  buildVoiceCacheKey,
  clampVoiceSpeed,
  dequeueNextValidDialogue,
  enqueueDialogueItem,
  evaluateVoiceSchedule,
  getVoiceStorageKey,
  resolveDefaultPackForGender,
  resolveGeminiVoiceName,
  sanitizeVoicePreferences,
  selectDialogueForEvent,
  wrapPcm16AsWav,
} from './voiceRules.ts';
import { resolveSafeVoiceAssetPath } from '../server/voiceAssets.ts';

const REQUIRED_EVENTS: GameVoiceEvent[] = [
  'game_start',
  'first_score',
  'score_milestone',
  'near_obstacle',
  'near_miss',
  'high_score',
  'game_over',
  'level_complete',
  'new_record',
  'personal_best',
  'final_victory',
];

test('all 6 cinematic dialogue packs contain at least 15 unique original dialogues', () => {
  assert.equal(DIALOGUE_STYLE_ORDER.length, 6);
  const allIds = new Set<string>();
  const allTelugu = new Set<string>();

  for (const style of DIALOGUE_STYLE_ORDER) {
    const lines = getDialoguesForStyle(style);
    assert.ok(
      lines.length >= 15,
      `Expected >= 15 dialogues for ${style}, found ${lines.length}`,
    );
    for (const line of lines) {
      assert.ok(!allIds.has(line.id), `Duplicate line ID: ${line.id}`);
      allIds.add(line.id);
      assert.ok(
        !allTelugu.has(line.telugu),
        `Duplicate Telugu text: ${line.telugu}`,
      );
      allTelugu.add(line.telugu);
      assert.ok(line.telugu.trim().length > 6);
      assert.ok(line.tenglish.trim().length > 6);
      assert.ok(line.transliteration.trim().length > 6);
      assert.ok(line.emotionDirection.trim().length > 8);
    }
  }
  assert.ok(CINEMATIC_DIALOGUE_CATALOG.length >= 90);
});

test('all 4 Telugu voice packs define valid personas, gender mapping, and ElevenLabs tuning', () => {
  assert.deepEqual(VOICE_PACK_ORDER, [
    'mass_legend',
    'female_mass_hero',
    'friendly_male',
    'friendly_female',
  ]);
  for (const packId of VOICE_PACK_ORDER) {
    const meta = VOICE_PACK_META[packId];
    assert.ok(meta.name.length > 4);
    assert.match(meta.personaPrompt, /Andhra Pradesh/i);
    assert.ok(meta.elevenLabsSettings.stability >= 0.3 && meta.elevenLabsSettings.stability <= 0.9);
    assert.ok(meta.envVarName.startsWith('ELEVENLABS_VOICE_ID_'));
  }
  assert.equal(resolveDefaultPackForGender('male'), 'mass_legend');
  assert.equal(resolveDefaultPackForGender('female'), 'female_mass_hero');
  assert.equal(resolveDefaultPackForGender('female', 'friendly_male'), 'friendly_female');
});

test('every required gameplay event resolves to valid dialogues across all 6 styles', () => {
  for (const style of DIALOGUE_STYLE_ORDER) {
    for (const ev of REQUIRED_EVENTS) {
      const candidates = getCandidatesForEvent(style, ev, false);
      assert.ok(
        candidates.length >= 1,
        `Missing dialogue for style=${style}, event=${ev}`,
      );
      assert.ok(
        candidates.some((c) => c.events.includes(ev)),
        `Expected direct event match for style=${style}, event=${ev}`,
      );
    }
  }
});

test('priority scheduler prevents overlap, enforces cooldowns, and priority queue discards outdated items', () => {
  const blocked = evaluateVoiceSchedule({
    event: 'score_milestone',
    nowMs: 10_000,
    state: {
      isPlaying: true,
      activePriority: 3,
      lastGlobalTriggerAt: 9_000,
      lastEventTriggerAt: {},
    },
  });
  assert.equal(blocked.allow, false);
  assert.equal(blocked.shouldInterrupt, false);

  const interrupt = evaluateVoiceSchedule({
    event: 'final_victory',
    nowMs: 10_000,
    state: {
      isPlaying: true,
      activePriority: 2,
      lastGlobalTriggerAt: 9_500,
      lastEventTriggerAt: {},
    },
  });
  assert.equal(interrupt.allow, true);
  assert.equal(interrupt.shouldInterrupt, true);

  const cooled = evaluateVoiceSchedule({
    event: 'near_obstacle',
    nowMs: 15_000,
    state: {
      isPlaying: false,
      activePriority: 0,
      lastGlobalTriggerAt: 10_000,
      lastEventTriggerAt: { near_obstacle: 12_000 },
    },
  });
  assert.equal(cooled.allow, false);
  assert.equal(cooled.reason, 'event_cooldown');

  // Priority queue keeps highest priority and automatically discards outdated entries
  const lineA = CINEMATIC_DIALOGUE_CATALOG[0];
  const lineB = CINEMATIC_DIALOGUE_CATALOG[1];
  let q = enqueueDialogueItem(
    [],
    {
      id: 'q1',
      event: 'score_milestone',
      line: lineA,
      priority: 2,
      enqueuedAtMs: 1000,
      maxAgeMs: 1500,
    },
    1000,
  );
  q = enqueueDialogueItem(
    q,
    {
      id: 'q2',
      event: 'level_complete',
      line: lineB,
      priority: 5,
      enqueuedAtMs: 1200,
      maxAgeMs: 3500,
    },
    1200,
  );
  // At t=3000ms, q1 is expired (age 2000 > 1500) while q2 (priority 5) is fresh
  const { next, remaining } = dequeueNextValidDialogue(q, 3000);
  assert.equal(next?.id, 'q2');
  assert.equal(remaining.length, 0);
});

test('random selection avoids immediate repeats, prefers cached clips for zero-lag gameplay, and keeps deterministic mode consistent', () => {
  const first = selectDialogueForEvent({
    style: 'mass_hero',
    event: 'game_start',
    randomDialogue: true,
    recentLineIds: [],
    randomFn: () => 0,
  });
  const second = selectDialogueForEvent({
    style: 'mass_hero',
    event: 'game_start',
    randomDialogue: true,
    recentLineIds: [first.id],
    randomFn: () => 0,
  });
  assert.notEqual(first.id, second.id);

  const candidates = getCandidatesForEvent('mass_hero', 'game_start', true);
  const lastCandidate = candidates[candidates.length - 1];
  const cachedPick = selectDialogueForEvent({
    style: 'mass_hero',
    event: 'game_start',
    randomDialogue: true,
    recentLineIds: [],
    cachedLineIds: new Set([lastCandidate.id]),
    preferCached: true,
    randomFn: () => 0,
  });
  assert.equal(cachedPick.id, lastCandidate.id);

  const detA = selectDialogueForEvent({
    style: 'comedy',
    event: 'game_over',
    randomDialogue: false,
    recentLineIds: ['cm_09'],
  });
  const detB = selectDialogueForEvent({
    style: 'comedy',
    event: 'game_over',
    randomDialogue: false,
    recentLineIds: ['cm_09', 'cm_10'],
  });
  assert.equal(detA.id, detB.id);
});

test('speed clamping, pack-scoped cache key, WAV wrapping, path traversal confinement, and per-player storage keys work properly', () => {
  assert.equal(DEFAULT_VOICE_PREFERENCES.speed, 0.9);
  assert.equal(clampVoiceSpeed(0.5), VOICE_SPEED_MIN);
  assert.equal(clampVoiceSpeed(1.5), VOICE_SPEED_MAX);
  assert.equal(clampVoiceSpeed(Number.NaN), VOICE_SPEED_DEFAULT);

  assert.equal(resolveGeminiVoiceName('mass_legend'), 'Charon');
  assert.equal(resolveGeminiVoiceName('female_mass_hero'), 'Kore');
  assert.equal(resolveGeminiVoiceName('friendly_male'), 'Fenrir');
  assert.equal(resolveGeminiVoiceName('friendly_female'), 'Zephyr');

  const prompt = buildGeminiDeliveryInstruction({
    gender: 'female',
    voicePack: 'female_mass_hero',
    style: 'comedy',
    language: 'te-en',
    speed: 0.9,
    emotionDirection: 'Playful chuckle',
  });
  assert.match(prompt, /Andhra Pradesh/i);
  assert.match(prompt, /Playful chuckle/i);

  const keyA = getVoiceStorageKey('player-A-uid');
  const keyB = getVoiceStorageKey('player-B-uid');
  assert.notEqual(keyA, keyB);

  const cacheKey90 = buildVoiceCacheKey({
    lineId: 'mh_01',
    gender: 'male',
    voicePack: 'mass_legend',
    language: 'te',
    speed: 0.9,
  });
  const cacheKey105 = buildVoiceCacheKey({
    lineId: 'mh_01',
    gender: 'male',
    voicePack: 'mass_legend',
    language: 'te',
    speed: 1.05,
  });
  const friendlyKey = buildVoiceCacheKey({
    lineId: 'mh_01',
    gender: 'male',
    voicePack: 'friendly_male',
    language: 'te',
  });
  assert.equal(cacheKey90, 'mh_01|mass_legend|te');
  assert.equal(cacheKey90, cacheKey105);
  assert.notEqual(cacheKey90, friendlyKey);

  // Server disk path confinement blocks traversal and unknown IDs
  assert.ok(
    resolveSafeVoiceAssetPath({
      packId: 'mass_legend',
      language: 'te',
      lineId: 'mh_01',
      ext: 'mp3',
    }),
  );
  assert.equal(
    resolveSafeVoiceAssetPath({
      packId: '../etc',
      language: 'te',
      lineId: 'mh_01',
      ext: 'mp3',
    }),
    null,
  );
  assert.equal(
    resolveSafeVoiceAssetPath({
      packId: 'mass_legend',
      language: 'te',
      lineId: '../../passwd',
      ext: 'mp3',
    }),
    null,
  );

  // PCM-to-WAV header wrapping produces a valid 44-byte RIFF/WAVE header + payload
  const samplePcm = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]);
  const wav = wrapPcm16AsWav(samplePcm, 24000, 1);
  assert.equal(wav.byteLength, 44 + samplePcm.byteLength);
  assert.equal(String.fromCharCode(wav[0], wav[1], wav[2], wav[3]), 'RIFF');
  assert.equal(String.fromCharCode(wav[8], wav[9], wav[10], wav[11]), 'WAVE');
  assert.deepEqual(Array.from(wav.subarray(44)), Array.from(samplePcm));

  const sanitized = sanitizeVoicePreferences({
    voicePack: 'friendly_female',
    style: 'hero_elevation',
    language: 'te-en',
    speed: 0.95,
    volume: 0.8,
    enabled: true,
    randomDialogue: false,
  });
  assert.equal(sanitized.voicePack, 'friendly_female');
  assert.equal(sanitized.gender, 'female');
  assert.equal(sanitized.style, 'hero_elevation');
  assert.equal(sanitized.randomDialogue, false);
});
