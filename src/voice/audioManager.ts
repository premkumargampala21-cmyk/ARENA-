import { audioEngine } from '../game/audio.ts';
import {
  getCandidatesForEvent,
  getDialogueLineById,
} from './dialogueCatalog.ts';
import type {
  ActiveVoiceSubtitle,
  CinematicDialogueLine,
  GameVoiceEvent,
  QueuedDialogueItem,
  VoicePackId,
  VoicePreferences,
  VoicePreloadState,
} from './types.ts';
import {
  DEFAULT_VOICE_PREFERENCES,
  EVENT_POLICIES,
  VOICE_PACK_META,
  VOICE_SPEED_DEFAULT,
  buildVoiceCacheKey,
  clampVoiceSpeed,
  clampVoiceVolume,
  dequeueNextValidDialogue,
  enqueueDialogueItem,
  evaluateVoiceSchedule,
  getDialogueSpokenText,
  getPrewarmLineIds,
  getVoiceStorageKey,
  sanitizeVoicePreferences,
  selectDialogueForEvent,
  wrapPcm16AsWav,
} from './voiceRules.ts';
import type { SchedulerSnapshot } from './voiceRules.ts';

const MAX_MEMORY_CLIPS = 72;
const PCM_SAMPLE_RATE = 24000;
const BROWSER_CACHE_NAME = 'free-looms-voice-assets-v2';
const MIN_STREAM_CHUNK_BYTES = 2400;
const STALE_REACTIVE_EVENT_MS = 1400;

interface CachedAudioAsset {
  bytes: Uint8Array;
  mimeType: 'audio/mpeg' | 'audio/wav' | 'audio/l16';
  source: 'elevenlabs-mp3' | 'gemini-tts';
  audioBuffer?: AudioBuffer;
  blobUrl?: string;
}

interface ManifestResponse {
  elevenLabsConfigured: boolean;
  packs: Record<
    VoicePackId,
    {
      availableLineIds: {
        te: string[];
        'te-en': string[];
      };
    }
  >;
}

export interface VoicePreviewResult {
  ok: boolean;
  line: CinematicDialogueLine;
  cached: boolean;
  source?: ActiveVoiceSubtitle['source'];
  latencyMs?: number;
  error?: string;
}

export function loadPlayerVoicePreferences(
  playerScopeKey: string,
): VoicePreferences {
  if (typeof window === 'undefined') {
    return { ...DEFAULT_VOICE_PREFERENCES };
  }
  try {
    const key = getVoiceStorageKey(playerScopeKey);
    const raw = window.localStorage.getItem(key);
    if (!raw) return { ...DEFAULT_VOICE_PREFERENCES };
    return sanitizeVoicePreferences(JSON.parse(raw) as Partial<VoicePreferences>);
  } catch {
    return { ...DEFAULT_VOICE_PREFERENCES };
  }
}

export function savePlayerVoicePreferences(
  playerScopeKey: string,
  prefs: VoicePreferences,
): VoicePreferences {
  const clean = sanitizeVoicePreferences(prefs);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(
        getVoiceStorageKey(playerScopeKey),
        JSON.stringify(clean),
      );
    } catch {
      // Ignore storage quota errors
    }
  }
  return clean;
}

function pcm16LeToFloat32(pcmBytes: Uint8Array): Float32Array<ArrayBuffer> {
  const sampleCount = Math.floor(pcmBytes.byteLength / 2);
  const floats = new Float32Array(new ArrayBuffer(sampleCount * 4));
  const view = new DataView(
    pcmBytes.buffer,
    pcmBytes.byteOffset,
    sampleCount * 2,
  );
  for (let i = 0; i < sampleCount; i += 1) {
    floats[i] = view.getInt16(i * 2, true) / 32768;
  }
  return floats;
}

function concatUint8Arrays(chunks: Uint8Array[]): Uint8Array {
  let total = 0;
  for (const c of chunks) total += c.byteLength;
  const out = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.byteLength;
  }
  return out;
}

function buildBrowserCacheUrl(cacheKey: string): string {
  return `https://voice-assets.local/${encodeURIComponent(cacheKey)}`;
}

/**
 * Dedicated Smart AudioManager
 * - Preloads & decodes core voice recordings into memory AudioBuffers before Play
 * - Loads remaining pack clips silently in the background without blocking 60 FPS gameplay
 * - Priority queue with cooldowns, outdated queue discard, and per-obstacle deduplication
 * - Never overlaps two voice recordings; automatically ducks background music while speaking
 * - Zero gameplay API stalls: serves pre-generated MP3 assets & RAM/Cache API buffers first
 */
export class SmartAudioManager {
  private prefs: VoicePreferences = { ...DEFAULT_VOICE_PREFERENCES };
  private subtitleListener: ((subtitle: ActiveVoiceSubtitle | null) => void) | null =
    null;
  private preloadListeners = new Set<(state: VoicePreloadState) => void>();

  // L1 RAM decoded cache
  private memoryCache = new Map<string, CachedAudioAsset>();
  private inFlightLoads = new Map<string, Promise<CachedAudioAsset | null>>();

  // Manifest of pre-generated disk MP3s per pack
  private manifest: ManifestResponse | null = null;
  private manifestFetchedAt = 0;

  // Persistent Web Audio pipeline
  private audioCtx: AudioContext | null = null;
  private gainNode: GainNode | null = null;
  private activeSources = new Set<AudioBufferSourceNode>();
  private activeHtmlAudio: HTMLAudioElement | null = null;
  private activeUtterance: SpeechSynthesisUtterance | null = null;
  private activeAbortController: AbortController | null = null;
  private streamEndTimer: number | null = null;

  // Priority queue + deduplication + cooldown scheduler
  private pendingQueue: QueuedDialogueItem[] = [];
  private triggeredDedupeKeys = new Set<string>();
  private recentLineIds: string[] = [];
  private isPausedByGame = false;
  private playbackToken = 0;
  private seqId = 1;

  private scheduler: SchedulerSnapshot = {
    isPlaying: false,
    activePriority: 0,
    lastGlobalTriggerAt: 0,
    lastEventTriggerAt: {},
  };

  private preloadState: VoicePreloadState = {
    status: 'idle',
    loadedCount: 0,
    totalCount: 0,
    packId: DEFAULT_VOICE_PREFERENCES.voicePack,
  };
  private backgroundPreloadActive = false;
  private quotaBackoffUntilMs = 0;

  public getPreferences(): VoicePreferences {
    return { ...this.prefs };
  }

  public getPreloadState(): VoicePreloadState {
    return { ...this.preloadState };
  }

  public subscribePreloadState(
    cb: (state: VoicePreloadState) => void,
  ): () => void {
    this.preloadListeners.add(cb);
    cb({ ...this.preloadState });
    return () => {
      this.preloadListeners.delete(cb);
    };
  }

  private emitPreloadState(next: VoicePreloadState): void {
    this.preloadState = next;
    for (const cb of this.preloadListeners) {
      cb({ ...next });
    }
  }

  public updatePreferences(next: Partial<VoicePreferences>): VoicePreferences {
    const prevEnabled = this.prefs.enabled;
    this.prefs = sanitizeVoicePreferences({ ...this.prefs, ...next });

    if (!this.prefs.enabled && prevEnabled) {
      this.stop();
    } else {
      const vol = clampVoiceVolume(this.prefs.volume);
      if (this.gainNode && this.audioCtx) {
        this.gainNode.gain.setTargetAtTime(vol, this.audioCtx.currentTime, 0.015);
      }
      if (this.activeHtmlAudio) {
        this.activeHtmlAudio.volume = vol;
      }
    }
    return { ...this.prefs };
  }

  public subscribe(
    cb: (subtitle: ActiveVoiceSubtitle | null) => void,
  ): () => void {
    this.subtitleListener = cb;
    return () => {
      if (this.subtitleListener === cb) this.subtitleListener = null;
    };
  }

  private ensureAudioContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    try {
      if (!this.audioCtx) {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext })
            .webkitAudioContext;
        if (!AudioCtx) return null;
        this.audioCtx = new AudioCtx();
        this.gainNode = this.audioCtx.createGain();
        this.gainNode.gain.value = clampVoiceVolume(this.prefs.volume);
        this.gainNode.connect(this.audioCtx.destination);
      }
      if (this.audioCtx.state === 'suspended' && !this.isPausedByGame) {
        this.audioCtx.resume().catch(() => {});
      }
      return this.audioCtx;
    } catch {
      return null;
    }
  }

  public unlock(): void {
    this.ensureAudioContext();
    audioEngine.unlock();
  }

  /**
   * Resets per-run cooldowns, queue, and per-obstacle dedupe set when a fresh flight starts.
   */
  public resetRunSession(): void {
    this.scheduler.lastEventTriggerAt = {};
    this.scheduler.lastGlobalTriggerAt = 0;
    this.pendingQueue = [];
    this.triggeredDedupeKeys.clear();
    this.isPausedByGame = false;
  }

  public pause(): void {
    this.isPausedByGame = true;
    audioEngine.setVoiceDucking(false);
    if (this.activeHtmlAudio && !this.activeHtmlAudio.paused) {
      try {
        this.activeHtmlAudio.pause();
      } catch {
        // Ignore
      }
    }
    if (this.activeUtterance && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.pause();
      } catch {
        // Ignore
      }
    }
    if (
      this.audioCtx &&
      this.audioCtx.state === 'running' &&
      this.activeSources.size > 0
    ) {
      this.audioCtx.suspend().catch(() => {});
    }
  }

  public resume(): void {
    this.isPausedByGame = false;
    if (!this.prefs.enabled) return;
    const hasActiveVoice =
      this.activeSources.size > 0 ||
      Boolean(this.activeHtmlAudio && this.activeHtmlAudio.paused && this.scheduler.isPlaying);
    if (hasActiveVoice) {
      audioEngine.setVoiceDucking(true);
    }
    if (this.audioCtx && this.audioCtx.state === 'suspended') {
      this.audioCtx.resume().catch(() => {});
    }
    if (this.activeUtterance && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.resume();
      } catch {
        // Ignore
      }
    }
    if (
      this.activeHtmlAudio &&
      this.activeHtmlAudio.paused &&
      this.scheduler.isPlaying
    ) {
      this.activeHtmlAudio.play().catch(() => {
        this.finishActiveVoiceAndDrain(this.playbackToken);
      });
    }
  }

  public stop(): void {
    this.playbackToken += 1;
    this.isPausedByGame = false;
    this.pendingQueue = [];
    this.clearActiveAudio();
    this.subtitleListener?.(null);
  }

  private clearActiveAudio(): void {
    audioEngine.setVoiceDucking(false);

    if (this.streamEndTimer !== null) {
      window.clearTimeout(this.streamEndTimer);
      this.streamEndTimer = null;
    }

    if (this.activeAbortController) {
      try {
        this.activeAbortController.abort();
      } catch {
        // Ignore
      }
      this.activeAbortController = null;
    }

    for (const src of this.activeSources) {
      try {
        src.onended = null;
        src.stop();
        src.disconnect();
      } catch {
        // Ignore
      }
    }
    this.activeSources.clear();

    if (this.activeHtmlAudio) {
      try {
        this.activeHtmlAudio.onended = null;
        this.activeHtmlAudio.onerror = null;
        this.activeHtmlAudio.pause();
        this.activeHtmlAudio.currentTime = 0;
      } catch {
        // Ignore
      }
      this.activeHtmlAudio = null;
    }

    if (this.activeUtterance) {
      try {
        this.activeUtterance.onend = null;
        this.activeUtterance.onerror = null;
        if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
          window.speechSynthesis.cancel();
        }
      } catch {
        // Ignore
      }
      this.activeUtterance = null;
    }

    this.scheduler.isPlaying = false;
    this.scheduler.activePriority = 0;
  }

  private finishActiveVoiceAndDrain(expectedToken: number): void {
    if (expectedToken !== this.playbackToken) return;
    this.clearActiveAudio();

    if (!this.prefs.enabled || this.isPausedByGame) return;

    // Drain highest-priority non-expired queued dialogue (discards outdated items automatically)
    const now = Date.now();
    const { next, remaining } = dequeueNextValidDialogue(this.pendingQueue, now);
    this.pendingQueue = remaining;
    if (!next) return;

    this.startDialoguePlayback(next.line, next.event, next.priority, { ...this.prefs });
  }

  private async decodeIntoAudioBuffer(
    asset: CachedAudioAsset,
  ): Promise<AudioBuffer | undefined> {
    if (asset.audioBuffer) return asset.audioBuffer;
    const ctx = this.audioCtx;
    if (!ctx || asset.bytes.byteLength < 64) return undefined;

    try {
      if (asset.mimeType === 'audio/l16') {
        const floats = pcm16LeToFloat32(asset.bytes);
        const buf = ctx.createBuffer(1, floats.length, PCM_SAMPLE_RATE);
        buf.copyToChannel(floats, 0);
        asset.audioBuffer = buf;
        return buf;
      }
      // MP3 or WAV container decoding
      const copy = new ArrayBuffer(asset.bytes.byteLength);
      new Uint8Array(copy).set(asset.bytes);
      const decoded = await ctx.decodeAudioData(copy);
      asset.audioBuffer = decoded;
      return decoded;
    } catch {
      return undefined;
    }
  }

  private storeMemoryCache(cacheKey: string, asset: CachedAudioAsset): void {
    if (this.memoryCache.has(cacheKey)) {
      this.memoryCache.delete(cacheKey);
    } else if (this.memoryCache.size >= MAX_MEMORY_CLIPS) {
      const oldestKey = this.memoryCache.keys().next().value;
      if (oldestKey) {
        const old = this.memoryCache.get(oldestKey);
        if (old?.blobUrl) URL.revokeObjectURL(old.blobUrl);
        this.memoryCache.delete(oldestKey);
      }
    }
    this.memoryCache.set(cacheKey, asset);
    void this.decodeIntoAudioBuffer(asset);
  }

  private getOrBuildBlobUrl(asset: CachedAudioAsset): string {
    if (asset.blobUrl) return asset.blobUrl;
    if (asset.mimeType === 'audio/l16') {
      const wav = wrapPcm16AsWav(asset.bytes, PCM_SAMPLE_RATE, 1);
      const copy = new Uint8Array(wav.byteLength);
      copy.set(wav);
      asset.blobUrl = URL.createObjectURL(new Blob([copy], { type: 'audio/wav' }));
      return asset.blobUrl;
    }
    const copy = new Uint8Array(asset.bytes.byteLength);
    copy.set(asset.bytes);
    asset.blobUrl = URL.createObjectURL(
      new Blob([copy], { type: asset.mimeType }),
    );
    return asset.blobUrl;
  }

  private async readBrowserCache(cacheKey: string): Promise<CachedAudioAsset | null> {
    if (typeof window === 'undefined' || !('caches' in window)) return null;
    try {
      const cache = await window.caches.open(BROWSER_CACHE_NAME);
      const res = await cache.match(buildBrowserCacheUrl(cacheKey));
      if (!res) return null;
      const bytes = new Uint8Array(await res.arrayBuffer());
      if (bytes.byteLength < 128) return null;
      const ct = (res.headers.get('Content-Type') || 'audio/l16').toLowerCase();
      const mimeType: CachedAudioAsset['mimeType'] = ct.includes('mpeg')
        ? 'audio/mpeg'
        : ct.includes('wav')
          ? 'audio/wav'
          : 'audio/l16';
      const source: CachedAudioAsset['source'] =
        res.headers.get('X-Voice-Source') === 'elevenlabs-mp3'
          ? 'elevenlabs-mp3'
          : 'gemini-tts';
      const asset: CachedAudioAsset = { bytes, mimeType, source };
      this.storeMemoryCache(cacheKey, asset);
      return asset;
    } catch {
      return null;
    }
  }

  private async writeBrowserCache(
    cacheKey: string,
    asset: CachedAudioAsset,
  ): Promise<void> {
    if (typeof window === 'undefined' || !('caches' in window)) return;
    try {
      const cache = await window.caches.open(BROWSER_CACHE_NAME);
      const copy = new Uint8Array(asset.bytes.byteLength);
      copy.set(asset.bytes);
      await cache.put(
        buildBrowserCacheUrl(cacheKey),
        new Response(copy, {
          headers: {
            'Content-Type': asset.mimeType,
            'X-Voice-Source': asset.source,
          },
        }),
      );
    } catch {
      // Ignore storage quota errors
    }
  }

  private async fetchManifest(): Promise<ManifestResponse | null> {
    if (this.manifest && Date.now() - this.manifestFetchedAt < 30_000) {
      return this.manifest;
    }
    try {
      const res = await fetch('/api/voice/manifest');
      if (!res.ok) return null;
      const data = (await res.json()) as ManifestResponse;
      this.manifest = data;
      this.manifestFetchedAt = Date.now();
      return data;
    } catch {
      return null;
    }
  }

  private hasStaticAssetInManifest(
    packId: VoicePackId,
    language: 'te' | 'te-en',
    lineId: string,
  ): boolean {
    const list = this.manifest?.packs?.[packId]?.availableLineIds?.[language];
    return Array.isArray(list) && list.includes(lineId);
  }

  /**
   * Loads & decodes a single clip into memory:
   * 1) RAM memoryCache
   * 2) Browser Cache API
   * 3) Pre-generated static MP3/WAV asset (/api/voice/assets/...) — zero external API calls!
   * 4) Optional synthesis fallback (only when allowSynthesis = true, e.g., preloading or Voice Studio preview)
   */
  private async loadClipIntoMemory(
    line: CinematicDialogueLine,
    prefs: VoicePreferences,
    allowSynthesis: boolean,
  ): Promise<CachedAudioAsset | null> {
    const cacheKey = buildVoiceCacheKey({
      lineId: line.id,
      gender: prefs.gender,
      voicePack: prefs.voicePack,
      language: prefs.language,
    });

    const ramHit = this.memoryCache.get(cacheKey);
    if (ramHit) return ramHit;

    const browserHit = await this.readBrowserCache(cacheKey);
    if (browserHit) return browserHit;

    const existing = this.inFlightLoads.get(cacheKey);
    if (existing) return existing;

    const promise = (async (): Promise<CachedAudioAsset | null> => {
      try {
        // 3. Try pre-generated static MP3 asset first (zero ElevenLabs API wait!)
        if (this.hasStaticAssetInManifest(prefs.voicePack, prefs.language, line.id)) {
          const assetRes = await fetch(
            `/api/voice/assets/${encodeURIComponent(prefs.voicePack)}/${encodeURIComponent(prefs.language)}/${encodeURIComponent(line.id)}.mp3`,
          );
          if (assetRes.ok) {
            const bytes = new Uint8Array(await assetRes.arrayBuffer());
            if (bytes.byteLength >= 128) {
              const ct = (assetRes.headers.get('Content-Type') || 'audio/mpeg').toLowerCase();
              const mimeType: CachedAudioAsset['mimeType'] = ct.includes('mpeg')
                ? 'audio/mpeg'
                : 'audio/wav';
              const source: CachedAudioAsset['source'] =
                assetRes.headers.get('X-Voice-Source') === 'elevenlabs-mp3'
                  ? 'elevenlabs-mp3'
                  : 'gemini-tts';
              const asset: CachedAudioAsset = { bytes, mimeType, source };
              this.storeMemoryCache(cacheKey, asset);
              void this.writeBrowserCache(cacheKey, asset);
              return asset;
            }
          }
        }

        if (!allowSynthesis || Date.now() < this.quotaBackoffUntilMs) {
          return null;
        }

        // 4. Fetch & persist via /api/voice/stream
        const res = await fetch('/api/voice/stream', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            lineId: line.id,
            gender: prefs.gender,
            voicePack: prefs.voicePack,
            language: prefs.language,
          }),
        });
        if (res.status === 429) {
          this.quotaBackoffUntilMs = Date.now() + 20_000;
          return null;
        }
        if (!res.ok) return null;

        const bytes = new Uint8Array(await res.arrayBuffer());
        if (bytes.byteLength < 128) return null;
        const ct = (res.headers.get('Content-Type') || 'audio/l16').toLowerCase();
        const mimeType: CachedAudioAsset['mimeType'] = ct.includes('mpeg')
          ? 'audio/mpeg'
          : ct.includes('wav')
            ? 'audio/wav'
            : 'audio/l16';
        const source: CachedAudioAsset['source'] =
          res.headers.get('X-Voice-Source') === 'elevenlabs-mp3'
            ? 'elevenlabs-mp3'
            : 'gemini-tts';
        const asset: CachedAudioAsset = { bytes, mimeType, source };
        this.storeMemoryCache(cacheKey, asset);
        void this.writeBrowserCache(cacheKey, asset);
        return asset;
      } catch {
        return null;
      }
    })();

    this.inFlightLoads.set(cacheKey, promise);
    try {
      return await promise;
    } finally {
      this.inFlightLoads.delete(cacheKey);
    }
  }

  /**
   * Preloads the first required dialogue recordings before enabling Play,
   * then loads remaining pack clips silently in the background.
   * Includes a 2.2s non-blocking failsafe so Play is never stuck if offline.
   */
  public async preloadPackCore(overridePrefs?: VoicePreferences): Promise<void> {
    const prefs = sanitizeVoicePreferences(overridePrefs ?? this.prefs);
    if (typeof window === 'undefined' || !prefs.enabled) {
      this.emitPreloadState({
        status: 'ready',
        loadedCount: 0,
        totalCount: 0,
        packId: prefs.voicePack,
      });
      return;
    }

    const allIds = getPrewarmLineIds(prefs.style, prefs.randomDialogue);
    const coreIds = allIds.slice(0, 2); // game_start + game_over ready before Play
    const remainingIds = allIds.slice(2, 6);

    // Check if core clips are already in RAM
    const alreadyInRam = coreIds.every((id) =>
      this.memoryCache.has(
        buildVoiceCacheKey({
          lineId: id,
          gender: prefs.gender,
          voicePack: prefs.voicePack,
          language: prefs.language,
        }),
      ),
    );

    if (alreadyInRam) {
      this.emitPreloadState({
        status: 'ready',
        loadedCount: coreIds.length,
        totalCount: coreIds.length,
        packId: prefs.voicePack,
      });
      this.preloadRemainingInBackground(remainingIds, prefs);
      return;
    }

    this.emitPreloadState({
      status: 'preloading',
      loadedCount: 0,
      totalCount: coreIds.length,
      packId: prefs.voicePack,
    });

    await this.fetchManifest();

    let loaded = 0;
    const coreTask = (async () => {
      for (let i = 0; i < coreIds.length; i += 1) {
        const line = getDialogueLineById(coreIds[i]);
        if (!line) continue;
        // Preload from RAM, Browser Cache API, or pre-generated disk MP3/WAV assets (zero external API quota burn on page load)
        const asset = await this.loadClipIntoMemory(line, prefs, false);
        if (asset) loaded += 1;
        this.emitPreloadState({
          status: loaded >= coreIds.length ? 'ready' : 'preloading',
          loadedCount: loaded,
          totalCount: coreIds.length,
          packId: prefs.voicePack,
        });
      }
    })();

    // Cap wait to 2.2s so Play button is always crisp & never blocked offline
    await Promise.race([
      coreTask,
      new Promise<void>((resolve) => window.setTimeout(resolve, 2200)),
    ]);

    this.emitPreloadState({
      status: 'ready',
      loadedCount: loaded,
      totalCount: coreIds.length,
      packId: prefs.voicePack,
    });

    // Silently decode any remaining pre-generated disk clips into RAM in background
    const availableStatic =
      this.manifest?.packs?.[prefs.voicePack]?.availableLineIds?.[prefs.language] ?? [];
    const bgIds = Array.from(new Set([...remainingIds, ...availableStatic]));
    this.preloadRemainingInBackground(bgIds, prefs);
  }

  private preloadRemainingInBackground(
    lineIds: string[],
    prefs: VoicePreferences,
  ): void {
    if (this.backgroundPreloadActive || typeof window === 'undefined') return;
    if (!prefs.enabled || lineIds.length === 0) return;

    this.backgroundPreloadActive = true;
    (async () => {
      for (const id of lineIds) {
        if (!this.prefs.enabled) break;
        const line = getDialogueLineById(id);
        if (!line) continue;
        const cacheKey = buildVoiceCacheKey({
          lineId: line.id,
          gender: prefs.gender,
          voicePack: prefs.voicePack,
          language: prefs.language,
        });
        if (this.memoryCache.has(cacheKey)) continue;
        const diskHit = await this.readBrowserCache(cacheKey);
        if (diskHit) continue;

        if (
          this.hasStaticAssetInManifest(prefs.voicePack, prefs.language, line.id)
        ) {
          await this.loadClipIntoMemory(line, prefs, false);
        }
      }
    })().finally(() => {
      this.backgroundPreloadActive = false;
    });
  }

  /**
   * Backward-compatible alias for background pre-warming.
   */
  public prewarmCoreClips(overridePrefs?: VoicePreferences): void {
    void this.preloadPackCore(overridePrefs);
  }

  private getCachedLineIdsForPrefs(prefs: VoicePreferences): Set<string> {
    const suffix = `|${prefs.voicePack}|${prefs.language}`;
    const ids = new Set<string>();
    for (const key of this.memoryCache.keys()) {
      if (key.endsWith(suffix)) {
        ids.add(key.slice(0, key.length - suffix.length));
      }
    }
    return ids;
  }

  /**
   * Non-blocking gameplay event trigger with priority queue, cooldowns,
   * per-obstacle deduplication, and zero-lag cached playback.
   */
  public triggerEvent(
    event: GameVoiceEvent,
    options?: { force?: boolean; dedupeKey?: string },
  ): ActiveVoiceSubtitle | null {
    if (!this.prefs.enabled || this.isPausedByGame) {
      return null;
    }

    if (options?.dedupeKey) {
      if (this.triggeredDedupeKeys.has(options.dedupeKey)) {
        return null;
      }
      this.triggeredDedupeKeys.add(options.dedupeKey);
    }

    const now = Date.now();
    const decision = evaluateVoiceSchedule({
      event,
      nowMs: now,
      force: Boolean(options?.force),
      state: this.scheduler,
    });

    const policy = EVENT_POLICIES[event];
    const cachedLineIds = this.getCachedLineIdsForPrefs(this.prefs);
    const preferCached = cachedLineIds.size > 0;

    if (!decision.allow) {
      if (decision.shouldQueue) {
        const queuedLine = selectDialogueForEvent({
          style: this.prefs.style,
          event,
          randomDialogue: this.prefs.randomDialogue,
          recentLineIds: this.recentLineIds,
          cachedLineIds,
          preferCached,
        });
        this.pendingQueue = enqueueDialogueItem(
          this.pendingQueue,
          {
            id: `${event}-${now}`,
            event,
            line: queuedLine,
            priority: policy.priority,
            enqueuedAtMs: now,
            maxAgeMs: policy.maxQueueAgeMs,
            dedupeKey: options?.dedupeKey,
          },
          now,
        );
      }
      return null;
    }

    const line = selectDialogueForEvent({
      style: this.prefs.style,
      event,
      randomDialogue: this.prefs.randomDialogue,
      recentLineIds: this.recentLineIds,
      cachedLineIds,
      preferCached,
    });

    this.recentLineIds.push(line.id);
    if (this.recentLineIds.length > 16) {
      this.recentLineIds.shift();
    }

    this.scheduler.lastGlobalTriggerAt = now;
    this.scheduler.lastEventTriggerAt[event] = now;

    if (decision.shouldInterrupt) {
      // Discard outdated lower-priority queued items on high-priority interrupt
      this.pendingQueue = this.pendingQueue.filter(
        (q) => q.priority >= policy.priority && now - q.enqueuedAtMs <= q.maxAgeMs,
      );
      this.clearActiveAudio();
    }

    return this.startDialoguePlayback(line, event, policy.priority, {
      ...this.prefs,
    });
  }

  private startDialoguePlayback(
    line: CinematicDialogueLine,
    event: GameVoiceEvent,
    priority: number,
    snapshotPrefs: VoicePreferences,
  ): ActiveVoiceSubtitle {
    const token = ++this.playbackToken;
    const seqId = this.seqId++;

    const subtitle: ActiveVoiceSubtitle = {
      seqId,
      lineId: line.id,
      event,
      voicePack: snapshotPrefs.voicePack,
      style: line.style,
      gender: snapshotPrefs.gender,
      language: snapshotPrefs.language,
      displayText: getDialogueSpokenText(line, snapshotPrefs.language),
      transliteration: line.transliteration,
      tone: line.tone,
      source: 'loading',
    };

    this.scheduler.isPlaying = true;
    this.scheduler.activePriority = priority;

    const dropIfStaleMs = priority <= 2 ? STALE_REACTIVE_EVENT_MS : 0;

    void this.playLineLowLatency({
      line,
      prefs: snapshotPrefs,
      subtitle,
      token,
      dropIfStaleMs,
    });

    return subtitle;
  }

  /**
   * Live Voice Studio preview for any voice pack, style, language, speed, and volume.
   */
  public async previewVoice(
    previewPrefs: VoicePreferences,
    event: GameVoiceEvent = 'game_start',
  ): Promise<VoicePreviewResult> {
    this.unlock();
    const clean = sanitizeVoicePreferences(previewPrefs);
    const candidates = getCandidatesForEvent(clean.style, event, false);
    const line =
      candidates[Math.floor(Math.random() * candidates.length)] ?? candidates[0];

    this.pendingQueue = [];
    this.clearActiveAudio();
    const token = ++this.playbackToken;
    const seqId = this.seqId++;

    const subtitle: ActiveVoiceSubtitle = {
      seqId,
      lineId: line.id,
      event,
      voicePack: clean.voicePack,
      style: line.style,
      gender: clean.gender,
      language: clean.language,
      displayText: getDialogueSpokenText(line, clean.language),
      transliteration: line.transliteration,
      tone: line.tone,
      source: 'loading',
    };

    this.scheduler.isPlaying = true;
    this.scheduler.activePriority = 6;
    this.subtitleListener?.(subtitle);

    return this.playLineLowLatency({
      line,
      prefs: clean,
      subtitle,
      token,
      dropIfStaleMs: 0,
    });
  }

  private async playCachedAssetInstant(params: {
    asset: CachedAudioAsset;
    prefs: VoicePreferences;
    subtitle: ActiveVoiceSubtitle;
    token: number;
    line: CinematicDialogueLine;
    startedAtMs: number;
  }): Promise<VoicePreviewResult> {
    const { asset, prefs, subtitle, token, line, startedAtMs } = params;

    if (token !== this.playbackToken || this.isPausedByGame) {
      return { ok: false, line, cached: true, error: 'Superseded by newer event' };
    }

    const speed = clampVoiceSpeed(prefs.speed);
    const needsPitchPreservingRate = Math.abs(speed - VOICE_SPEED_DEFAULT) > 0.03;
    const ctx = this.ensureAudioContext();

    // Fast path 1: Hardware-scheduled decoded AudioBuffer (~3-10ms latency!)
    if (!needsPitchPreservingRate && ctx && this.gainNode) {
      if (ctx.state === 'suspended') {
        try {
          await ctx.resume();
        } catch {
          // Fall through to HTMLAudioElement
        }
      }
      if (ctx.state === 'running') {
        const buffer = await this.decodeIntoAudioBuffer(asset);
        if (buffer && token === this.playbackToken && !this.isPausedByGame) {
          const source = ctx.createBufferSource();
          source.buffer = buffer;
          this.gainNode.gain.value = clampVoiceVolume(prefs.volume);
          source.connect(this.gainNode);

          this.activeSources.add(source);
          audioEngine.setVoiceDucking(true);
          this.subtitleListener?.({ ...subtitle, source: asset.source });

          source.onended = () => {
            this.activeSources.delete(source);
            if (token === this.playbackToken && this.activeSources.size === 0) {
              this.finishActiveVoiceAndDrain(token);
            }
          };

          source.start(0);
          return {
            ok: true,
            line,
            cached: true,
            source: asset.source,
            latencyMs: Math.round(performance.now() - startedAtMs),
          };
        }
      }
    }

    // Fast path 2: Local in-memory MP3/WAV Blob URL with preservesPitch = true (~15-20ms)
    const blobUrl = this.getOrBuildBlobUrl(asset);
    const audio = new Audio(blobUrl);
    audio.volume = clampVoiceVolume(prefs.volume);
    const relativeRate = Math.max(
      0.8,
      Math.min(1.22, speed / VOICE_SPEED_DEFAULT),
    );
    audio.playbackRate = Number(relativeRate.toFixed(2));
    if ('preservesPitch' in audio) {
      (audio as HTMLAudioElement & { preservesPitch: boolean }).preservesPitch =
        true;
    }

    this.activeHtmlAudio = audio;
    audioEngine.setVoiceDucking(true);
    this.subtitleListener?.({ ...subtitle, source: asset.source });

    audio.onended = () => {
      this.finishActiveVoiceAndDrain(token);
    };
    audio.onerror = () => {
      this.finishActiveVoiceAndDrain(token);
    };

    try {
      await audio.play();
      return {
        ok: true,
        line,
        cached: true,
        source: asset.source,
        latencyMs: Math.round(performance.now() - startedAtMs),
      };
    } catch {
      // If HTMLAudio autoplay is blocked after async delay, fall back to unlocked Web AudioContext buffer
      this.activeHtmlAudio = null;
      if (ctx && this.gainNode) {
        if (ctx.state === 'suspended') {
          await Promise.race([
            ctx.resume().catch(() => {}),
            new Promise<void>((r) => window.setTimeout(r, 140)),
          ]);
        }
        const buffer = await this.decodeIntoAudioBuffer(asset);
        if (buffer && ctx.state === 'running' && token === this.playbackToken && !this.isPausedByGame) {
          const source = ctx.createBufferSource();
          source.buffer = buffer;
          source.playbackRate.value = Number(relativeRate.toFixed(2));
          this.gainNode.gain.value = clampVoiceVolume(prefs.volume);
          source.connect(this.gainNode);
          this.activeSources.add(source);
          audioEngine.setVoiceDucking(true);
          this.subtitleListener?.({ ...subtitle, source: asset.source });
          source.onended = () => {
            this.activeSources.delete(source);
            if (token === this.playbackToken && this.activeSources.size === 0) {
              this.finishActiveVoiceAndDrain(token);
            }
          };
          source.start(0);
          return {
            ok: true,
            line,
            cached: true,
            source: asset.source,
            latencyMs: Math.round(performance.now() - startedAtMs),
          };
        }
      }
      throw new Error('Browser blocked audio playback. Tap the screen to enable sound.');
    }
  }

  /**
   * Last-resort offline/quota safety net using native browser speechSynthesis
   * so players still hear spoken Telugu dialogue even if external TTS APIs are temporarily unavailable.
   */
  private playBrowserSpeechFallback(params: {
    line: CinematicDialogueLine;
    prefs: VoicePreferences;
    subtitle: ActiveVoiceSubtitle;
    token: number;
    startedAtMs: number;
  }): VoicePreviewResult | null {
    const { line, prefs, subtitle, token, startedAtMs } = params;
    if (
      typeof window === 'undefined' ||
      !('speechSynthesis' in window) ||
      typeof SpeechSynthesisUtterance === 'undefined'
    ) {
      return null;
    }
    try {
      const voices = window.speechSynthesis.getVoices();
      const teluguVoice =
        voices.find((v) => v.lang.toLowerCase().startsWith('te')) ||
        voices.find((v) => v.lang.toLowerCase() === 'en-in');
      const spoken =
        teluguVoice && teluguVoice.lang.toLowerCase().startsWith('te')
          ? getDialogueSpokenText(line, prefs.language)
          : line.transliteration;

      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(spoken);
      if (teluguVoice) {
        utterance.voice = teluguVoice;
        utterance.lang = teluguVoice.lang;
      } else {
        utterance.lang = 'te-IN';
      }
      utterance.volume = clampVoiceVolume(prefs.volume);
      utterance.rate = clampVoiceSpeed(prefs.speed);
      utterance.pitch =
        prefs.voicePack === 'mass_legend'
          ? 0.78
          : prefs.voicePack === 'friendly_male'
            ? 0.92
            : prefs.voicePack === 'female_mass_hero'
              ? 1.12
              : 1.06;

      this.activeUtterance = utterance;
      audioEngine.setVoiceDucking(true);
      this.subtitleListener?.({ ...subtitle, source: 'gemini-tts' });

      utterance.onend = () => {
        if (this.activeUtterance === utterance) this.activeUtterance = null;
        this.finishActiveVoiceAndDrain(token);
      };
      utterance.onerror = () => {
        if (this.activeUtterance === utterance) this.activeUtterance = null;
        this.finishActiveVoiceAndDrain(token);
      };

      window.speechSynthesis.speak(utterance);
      return {
        ok: true,
        line,
        cached: false,
        source: 'gemini-tts',
        latencyMs: Math.round(performance.now() - startedAtMs),
      };
    } catch {
      return null;
    }
  }

  private async playLineLowLatency(params: {
    line: CinematicDialogueLine;
    prefs: VoicePreferences;
    subtitle: ActiveVoiceSubtitle;
    token: number;
    dropIfStaleMs: number;
  }): Promise<VoicePreviewResult> {
    const { line, prefs, subtitle, token, dropIfStaleMs } = params;
    const startedAtMs = performance.now();

    const cacheKey = buildVoiceCacheKey({
      lineId: line.id,
      gender: prefs.gender,
      voicePack: prefs.voicePack,
      language: prefs.language,
    });

    try {
      // L1 RAM Cache Hit (~3-10ms)
      const ramAsset = this.memoryCache.get(cacheKey);
      if (ramAsset) {
        return await this.playCachedAssetInstant({
          asset: ramAsset,
          prefs,
          subtitle,
          token,
          line,
          startedAtMs,
        });
      }

      // L2 Browser Cache API Hit (~12-20ms across page reloads)
      const browserAsset = await this.readBrowserCache(cacheKey);
      if (browserAsset) {
        return await this.playCachedAssetInstant({
          asset: browserAsset,
          prefs,
          subtitle,
          token,
          line,
          startedAtMs,
        });
      }

      // L3 Pre-Generated Static MP3 Asset (zero external API calls!)
      if (this.hasStaticAssetInManifest(prefs.voicePack, prefs.language, line.id)) {
        const staticAsset = await this.loadClipIntoMemory(line, prefs, false);
        if (staticAsset) {
          if (
            dropIfStaleMs > 0 &&
            performance.now() - startedAtMs > dropIfStaleMs
          ) {
            this.finishActiveVoiceAndDrain(token);
            return { ok: false, line, cached: true, error: 'Dropped stale event' };
          }
          return await this.playCachedAssetInstant({
            asset: staticAsset,
            prefs,
            subtitle,
            token,
            line,
            startedAtMs,
          });
        }
      }

      // L4 Live Streaming Fallback (auto-persists to disk & browser cache so never fetched twice!)
      const controller = new AbortController();
      this.activeAbortController = controller;

      const response = await fetch('/api/voice/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          lineId: line.id,
          gender: prefs.gender,
          voicePack: prefs.voicePack,
          language: prefs.language,
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        if (response.status === 429) {
          this.quotaBackoffUntilMs = Date.now() + 20_000;
        }
        let message = `Voice service unavailable (${response.status})`;
        try {
          const errJson = (await response.json()) as { error?: string };
          if (errJson?.error) message = errJson.error;
        } catch {
          // keep status message
        }
        throw new Error(message);
      }

      const contentType = (response.headers.get('Content-Type') || '').toLowerCase();
      const wasServerCacheHit = response.headers.get('X-Voice-Cache') === 'HIT';
      const voiceSource: CachedAudioAsset['source'] =
        response.headers.get('X-Voice-Source') === 'elevenlabs-mp3'
          ? 'elevenlabs-mp3'
          : 'gemini-tts';

      // Complete MP3 / WAV / Server HIT response -> decode & play immediately!
      if (
        contentType.includes('mpeg') ||
        contentType.includes('wav') ||
        wasServerCacheHit ||
        !response.body
      ) {
        const bytes = new Uint8Array(await response.arrayBuffer());
        if (bytes.byteLength < 128) {
          throw new Error('Empty audio payload returned');
        }
        const mimeType: CachedAudioAsset['mimeType'] = contentType.includes('mpeg')
          ? 'audio/mpeg'
          : contentType.includes('wav')
            ? 'audio/wav'
            : 'audio/l16';
        const asset: CachedAudioAsset = { bytes, mimeType, source: voiceSource };
        this.storeMemoryCache(cacheKey, asset);
        void this.writeBrowserCache(cacheKey, asset);

        if (
          dropIfStaleMs > 0 &&
          performance.now() - startedAtMs > dropIfStaleMs
        ) {
          this.finishActiveVoiceAndDrain(token);
          return { ok: false, line, cached: wasServerCacheHit, error: 'Dropped stale event' };
        }

        return await this.playCachedAssetInstant({
          asset,
          prefs,
          subtitle,
          token,
          line,
          startedAtMs,
        });
      }

      // Progressive chunked raw PCM streaming (~500ms first-audio TTFB)
      const ctx = this.ensureAudioContext();
      if (ctx && ctx.state === 'suspended' && !this.isPausedByGame) {
        await Promise.race([
          ctx.resume().catch(() => {}),
          new Promise<void>((r) => window.setTimeout(r, 150)),
        ]);
      }
      const canStreamWebAudio = Boolean(ctx && this.gainNode && ctx.state === 'running');

      const reader = response.body.getReader();
      const allChunks: Uint8Array[] = [];
      let pendingBytes: Uint8Array = new Uint8Array(0);
      let nextStartTime = 0;
      let firstChunkScheduled = false;
      let firstAudioLatencyMs = 0;
      let droppedForStaleness = false;

      if (canStreamWebAudio && this.gainNode && ctx) {
        this.gainNode.gain.value = clampVoiceVolume(prefs.volume);
      }

      const schedulePcmSlice = (evenPcm: Uint8Array) => {
        if (!ctx || !this.gainNode || evenPcm.byteLength < 4) return;
        if (token !== this.playbackToken || this.isPausedByGame || droppedForStaleness) {
          return;
        }

        const floats = pcm16LeToFloat32(evenPcm);
        const audioBuffer = ctx.createBuffer(1, floats.length, PCM_SAMPLE_RATE);
        audioBuffer.copyToChannel(floats, 0);

        const source = ctx.createBufferSource();
        source.buffer = audioBuffer;
        source.connect(this.gainNode);

        const nowCtx = ctx.currentTime;
        const startAt =
          !firstChunkScheduled || nextStartTime < nowCtx + 0.008
            ? nowCtx + 0.015
            : nextStartTime;

        source.start(startAt);
        nextStartTime = startAt + audioBuffer.duration;
        this.activeSources.add(source);

        source.onended = () => {
          this.activeSources.delete(source);
        };

        if (!firstChunkScheduled) {
          firstChunkScheduled = true;
          firstAudioLatencyMs = Math.round(performance.now() - startedAtMs);
          audioEngine.setVoiceDucking(true);
          this.subtitleListener?.({ ...subtitle, source: voiceSource });
        }
      };

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (!value || value.byteLength === 0) continue;

        allChunks.push(value);

        if (token !== this.playbackToken || this.isPausedByGame) {
          continue;
        }

        if (
          !firstChunkScheduled &&
          dropIfStaleMs > 0 &&
          performance.now() - startedAtMs > dropIfStaleMs
        ) {
          droppedForStaleness = true;
          this.finishActiveVoiceAndDrain(token);
          continue;
        }

        if (canStreamWebAudio) {
          const combined =
            pendingBytes.byteLength > 0
              ? concatUint8Arrays([pendingBytes, value])
              : value;

          const minBytes = firstChunkScheduled ? 1200 : MIN_STREAM_CHUNK_BYTES;
          if (combined.byteLength >= minBytes) {
            const evenLen = combined.byteLength - (combined.byteLength % 2);
            schedulePcmSlice(combined.subarray(0, evenLen));
            pendingBytes =
              evenLen < combined.byteLength
                ? combined.slice(evenLen)
                : new Uint8Array(0);
          } else {
            pendingBytes = combined;
          }
        }
      }

      if (
        canStreamWebAudio &&
        !droppedForStaleness &&
        token === this.playbackToken &&
        !this.isPausedByGame &&
        pendingBytes.byteLength >= 2
      ) {
        const evenLen = pendingBytes.byteLength - (pendingBytes.byteLength % 2);
        schedulePcmSlice(pendingBytes.subarray(0, evenLen));
      }

      const fullPcm = concatUint8Arrays(allChunks);
      if (fullPcm.byteLength >= 128) {
        const asset: CachedAudioAsset = {
          bytes: fullPcm,
          mimeType: 'audio/l16',
          source: voiceSource,
        };
        this.storeMemoryCache(cacheKey, asset);
        void this.writeBrowserCache(cacheKey, asset);

        if (!firstChunkScheduled && !droppedForStaleness && token === this.playbackToken && !this.isPausedByGame) {
          return await this.playCachedAssetInstant({
            asset,
            prefs,
            subtitle,
            token,
            line,
            startedAtMs,
          });
        }
      }

      if (droppedForStaleness) {
        return { ok: false, line, cached: false, error: 'Dropped stale event' };
      }

      if (token !== this.playbackToken || this.isPausedByGame) {
        return { ok: false, line, cached: false, error: 'Superseded by newer event' };
      }

      if (ctx && nextStartTime > ctx.currentTime) {
        const remainingMs = Math.ceil((nextStartTime - ctx.currentTime) * 1000) + 60;
        this.streamEndTimer = window.setTimeout(() => {
          this.finishActiveVoiceAndDrain(token);
        }, remainingMs);
      } else {
        this.finishActiveVoiceAndDrain(token);
      }

      return {
        ok: true,
        line,
        cached: false,
        source: voiceSource,
        latencyMs: firstAudioLatencyMs || Math.round(performance.now() - startedAtMs),
      };
    } catch (err: unknown) {
      if ((err as { name?: string })?.name === 'AbortError') {
        return { ok: false, line, cached: false, error: 'Aborted' };
      }
      if (token === this.playbackToken) {
        const speechFallback = this.playBrowserSpeechFallback({
          line,
          prefs,
          subtitle,
          token,
          startedAtMs,
        });
        if (speechFallback) {
          return speechFallback;
        }
        const message =
          err instanceof Error ? err.message : 'Unable to play voice audio.';
        this.subtitleListener?.({
          ...subtitle,
          source: 'subtitle-only',
          errorNotice: message,
        });
        this.finishActiveVoiceAndDrain(token);
        return { ok: false, line, cached: false, error: message };
      }
      return { ok: false, line, cached: false };
    }
  }
}

export const audioManager = new SmartAudioManager();
export const VOICE_PACK_INFO = VOICE_PACK_META;
