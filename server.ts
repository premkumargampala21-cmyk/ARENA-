import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { GoogleGenAI } from '@google/genai';
import { validateRunPlausibility } from './src/game/scoreValidator.ts';
import {
  aggregateWorldPresence,
  buildRandomWorldChallenge,
  evaluateWorldChallengeOutcome,
  sanitizeCountryCode,
  sanitizePlayerLabel,
} from './src/game/worldChallenge.ts';
import type { WorldChallengeMatch, WorldOnlinePlayer } from './src/game/types.ts';
import {
  DIALOGUE_STYLE_ORDER,
  getDialogueLineById,
  getDialoguesForStyle,
} from './src/voice/dialogueCatalog.ts';
import {
  VOICE_PACK_META,
  VOICE_PACK_ORDER,
  buildGeminiDeliveryInstruction,
  buildVoiceCacheKey,
  getDialogueSpokenText,
  resolveDefaultPackForGender,
  resolveGeminiVoiceName,
  wrapPcm16AsWav,
} from './src/voice/voiceRules.ts';
import type {
  DialogueStyleId,
  VoiceGender,
  VoiceLanguage,
  VoicePackId,
} from './src/voice/types.ts';
import {
  buildPublicVoiceManifest,
  buildVoiceManifest,
  isElevenLabsConfigured,
  readExistingVoiceAsset,
  synthesizeElevenLabsMp3,
  verifyAdminBearerToken,
  writeVoiceAssetToDisk,
} from './src/server/voiceAssets.ts';
import {
  blockExposedRepoFilesMiddleware,
  createHmacCapability,
  createIpRateLimiter,
  securityHeadersMiddleware,
  strictApiCorsMiddleware,
  verifyFirebaseIdTokenUid,
  verifyHmacCapability,
} from './src/server/security.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

// Dedicated server-side Gemini TTS client (apiVersion: "v1beta" required for speechMetadata & speechConfig)
const GEMINI_API_KEY = (process.env.GEMINI_API_KEY || '').trim();
const HAS_CONFIGURED_GEMINI_KEY =
  GEMINI_API_KEY.length > 10 && GEMINI_API_KEY !== 'MY_GEMINI_API_KEY';

const ttsAi = HAS_CONFIGURED_GEMINI_KEY
  ? new GoogleGenAI({
      apiKey: GEMINI_API_KEY,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    })
  : null;

// Primary expressive Voice-Design TTS model with automatic fallback if one model hits quota
const GEMINI_TTS_MODELS = [
  'gemini-3.8-flash-tts',
  'gemini-3.8-flash-lite-tts',
] as const;

async function generateGeminiUnaryWav(params: {
  spokenText: string;
  deliveryInstruction: string;
  voiceName: string;
}): Promise<Buffer> {
  if (!ttsAi) {
    const err = new Error('Gemini TTS is not configured.') as Error & {
      status?: number;
    };
    err.status = 503;
    throw err;
  }

  let lastErr: unknown = null;
  for (const model of GEMINI_TTS_MODELS) {
    try {
      const response = await ttsAi.models.generateContent({
        model,
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: params.spokenText,
                speechMetadata: { style: params.deliveryInstruction },
              },
            ],
          },
        ],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: params.voiceName },
            },
          },
        },
      });
      const b64 =
        response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (!b64) {
        throw new Error(`Empty audio payload from ${model}`);
      }
      const wavBuf = Buffer.from(b64, 'base64');
      if (wavBuf.length < 128) {
        throw new Error(`Malformed audio buffer from ${model}`);
      }
      return wavBuf;
    } catch (err: unknown) {
      lastErr = err;
      const status = (err as { status?: number })?.status;
      // Retry next model on quota (429), transient 5xx, or empty payload
      if (status === 401 || status === 403) {
        throw err;
      }
    }
  }
  throw lastErr ?? new Error('All TTS models failed');
}

// Bounded LRU raw PCM (24kHz mono 16-bit LE) cache + in-flight deduplication shared by stream & WAV routes
const MAX_TTS_CACHE_ITEMS = 220;
const ttsPcmCache = new Map<string, Buffer>();
const ttsInFlight = new Map<string, Promise<Buffer>>();

// Simple per-IP sliding-window rate limiter for uncached TTS generation
const ttsRateBuckets = new Map<string, { count: number; windowStart: number }>();
const TTS_RATE_LIMIT_MAX = 60;
const TTS_RATE_WINDOW_MS = 60_000;

function checkTtsRateLimit(ip: string): boolean {
  const now = Date.now();
  const bucket = ttsRateBuckets.get(ip);
  if (!bucket || now - bucket.windowStart > TTS_RATE_WINDOW_MS) {
    ttsRateBuckets.set(ip, { count: 1, windowStart: now });
    return true;
  }
  if (bucket.count >= TTS_RATE_LIMIT_MAX) {
    return false;
  }
  bucket.count += 1;
  return true;
}

function getCachedPcm(cacheKey: string): Buffer | null {
  const hit = ttsPcmCache.get(cacheKey);
  if (!hit) return null;
  // Refresh LRU order
  ttsPcmCache.delete(cacheKey);
  ttsPcmCache.set(cacheKey, hit);
  return hit;
}

function setCachedPcm(cacheKey: string, pcm: Buffer): void {
  if (ttsPcmCache.has(cacheKey)) {
    ttsPcmCache.delete(cacheKey);
  } else if (ttsPcmCache.size >= MAX_TTS_CACHE_ITEMS) {
    const oldestKey = ttsPcmCache.keys().next().value;
    if (oldestKey) ttsPcmCache.delete(oldestKey);
  }
  ttsPcmCache.set(cacheKey, pcm);
}

function stripWavHeaderIfPresent(buf: Buffer): Buffer {
  if (
    buf.length > 44 &&
    buf.toString('ascii', 0, 4) === 'RIFF' &&
    buf.toString('ascii', 8, 12) === 'WAVE'
  ) {
    return buf.subarray(44);
  }
  return buf;
}

// Server-side HMAC signing secret (process.env or ephemeral secure random key)
const SIGNING_SECRET =
  process.env.SCORE_SIGNING_SECRET && process.env.SCORE_SIGNING_SECRET.length >= 16
    ? process.env.SCORE_SIGNING_SECRET
    : crypto.randomBytes(32).toString('hex');

interface ActiveGameSession {
  sessionId: string;
  uid: string;
  difficulty: 'easy' | 'medium' | 'hard' | 'extreme';
  gameMode: 'classic' | 'action' | 'quiz';
  startedAtMs: number;
  consumed: boolean;
}

const VALID_DIFFICULTIES = new Set(['easy', 'medium', 'hard', 'extreme']);
const VALID_MODES = new Set(['classic', 'action', 'quiz']);
const VALID_ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;

// Bounded in-memory session registry preventing duplicate submissions and score tampering
const activeSessions = new Map<string, ActiveGameSession>();
const SESSION_TTL_MS = 1000 * 60 * 45; // 45 min max single flight

function pruneExpiredSessions(now: number): void {
  if (activeSessions.size < 200) return;
  for (const [id, session] of activeSessions.entries()) {
    if (now - session.startedAtMs > SESSION_TTL_MS || session.consumed) {
      activeSessions.delete(id);
    }
  }
}

function signSessionProof(payload: string): string {
  return crypto
    .createHmac('sha256', SIGNING_SECRET)
    .update(payload)
    .digest('base64url')
    .slice(0, 48);
}

// Bounded in-memory Live World Presence tracker (75s heartbeat TTL, privacy-safe public IDs)
interface StoredPresenceEntry extends WorldOnlinePlayer {
  sessionId: string;
  lastSeenMs: number;
}

const PRESENCE_TTL_MS = 75_000;
const MAX_PRESENCE_ENTRIES = 5000;
const onlinePresenceMap = new Map<string, StoredPresenceEntry>();

function toPublicPlayerId(sessionId: string): string {
  return `wp_${crypto
    .createHmac('sha256', SIGNING_SECRET)
    .update(sessionId)
    .digest('hex')
    .slice(0, 12)}`;
}

function pruneOnlinePresence(now: number): void {
  for (const [key, entry] of onlinePresenceMap.entries()) {
    if (now - entry.lastSeenMs > PRESENCE_TTL_MS) {
      onlinePresenceMap.delete(key);
    }
  }
  if (onlinePresenceMap.size > MAX_PRESENCE_ENTRIES) {
    const excess = onlinePresenceMap.size - MAX_PRESENCE_ENTRIES;
    let removed = 0;
    for (const key of onlinePresenceMap.keys()) {
      onlinePresenceMap.delete(key);
      removed += 1;
      if (removed >= excess) break;
    }
  }
}

function getActiveWorldPlayers(now: number): WorldOnlinePlayer[] {
  pruneOnlinePresence(now);
  return Array.from(onlinePresenceMap.values()).map((entry) => ({
    publicId: entry.publicId,
    nickname: entry.nickname,
    countryCode: entry.countryCode,
    bestScore: entry.bestScore,
    screen: entry.screen,
  }));
}

// Bounded single-use World Challenge registry (prevents duplicate challenge reward claims)
interface StoredWorldChallenge {
  match: WorldChallengeMatch;
  sessionId: string;
  createdAtMs: number;
  consumed: boolean;
}

const CHALLENGE_TTL_MS = 1000 * 60 * 30;
const activeWorldChallenges = new Map<string, StoredWorldChallenge>();

function pruneWorldChallenges(now: number): void {
  if (activeWorldChallenges.size < 100) return;
  for (const [id, item] of activeWorldChallenges.entries()) {
    if (item.consumed || now - item.createdAtMs > CHALLENGE_TTL_MS) {
      activeWorldChallenges.delete(id);
    }
  }
}

async function createApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(blockExposedRepoFilesMiddleware);
  app.use(securityHeadersMiddleware);
  app.use(express.json({ limit: '64kb' }));

  const apiGeneralLimiter = createIpRateLimiter({
    maxRequests: 150,
    windowMs: 60_000,
    message: 'API rate limit exceeded. Please retry shortly.',
  });
  const gameWriteLimiter = createIpRateLimiter({
    maxRequests: 50,
    windowMs: 60_000,
    message: 'Too many game requests. Please retry in a moment.',
  });
  const adminLimiter = createIpRateLimiter({
    maxRequests: 20,
    windowMs: 60_000,
    message: 'Administrator rate limit exceeded.',
  });

  app.use('/api', strictApiCorsMiddleware, apiGeneralLimiter);

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  // Public voice manifest showing only display pack info & audio availability (zero secrets/env names)
  app.get('/api/voice/manifest', (_req, res) => {
    res.setHeader('Cache-Control', 'no-cache');
    res.json(buildPublicVoiceManifest());
  });

  // Admin-only voice manifest containing provider config & secret variable mapping
  app.get('/api/admin/voice/manifest', adminLimiter, async (req, res) => {
    const authResult = await verifyAdminBearerToken(req.headers.authorization);
    if (!authResult.ok) {
      res.status(authResult.status).json({ error: authResult.error });
      return;
    }
    res.setHeader('Cache-Control', 'no-store');
    res.json(buildVoiceManifest());
  });

  // Static pre-generated MP3/WAV audio asset delivery (zero API calls during gameplay!)
  app.get('/api/voice/assets/:packId/:language/:fileName', (req, res) => {
    const packId = String(req.params.packId || '').trim();
    const language = String(req.params.language || '').trim();
    const rawFile = String(req.params.fileName || '').trim();
    const lineId = rawFile.replace(/\.(mp3|wav)$/i, '');

    if (
      !VOICE_PACK_ORDER.includes(packId as VoicePackId) ||
      (language !== 'te' && language !== 'te-en') ||
      !getDialogueLineById(lineId)
    ) {
      res.status(400).json({ error: 'Invalid voice asset request.' });
      return;
    }

    const asset = readExistingVoiceAsset({
      packId: packId as VoicePackId,
      language: language as VoiceLanguage,
      lineId,
    });

    if (!asset) {
      res.status(404).json({ error: 'Pre-generated voice asset not found.' });
      return;
    }

    res.setHeader('Content-Type', asset.contentType);
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.setHeader(
      'X-Voice-Source',
      asset.ext === 'mp3' ? 'elevenlabs-mp3' : 'local-wav',
    );
    res.setHeader('X-Voice-Cache', 'HIT');
    res.send(asset.buffer);
  });

  /**
   * Admin-only batch operation to pre-generate fixed Telugu dialogue MP3 assets on disk
   * using server-side ElevenLabs credentials (or studio WAV fallback when ElevenLabs key is unset).
   */
  app.post('/api/admin/voice/generate-assets', adminLimiter, async (req, res) => {
    const authResult = await verifyAdminBearerToken(req.headers.authorization);
    if (!authResult.ok) {
      res.status(authResult.status).json({ error: authResult.error });
      return;
    }

    const body = req.body ?? {};
    const packId = String(body.voicePack || '').trim() as VoicePackId;
    const style = String(body.style || 'mass_hero').trim() as DialogueStyleId;
    const language: VoiceLanguage = body.language === 'te-en' ? 'te-en' : 'te';
    const forceRegenerate = Boolean(body.forceRegenerate);
    const maxBatch = Math.max(1, Math.min(20, Number(body.limit) || 16));

    if (
      !VOICE_PACK_ORDER.includes(packId) ||
      !DIALOGUE_STYLE_ORDER.includes(style)
    ) {
      res.status(400).json({ error: 'Invalid voicePack or dialogue style.' });
      return;
    }

    const useElevenLabs = isElevenLabsConfigured();
    if (!useElevenLabs && !ttsAi) {
      res.status(503).json({
        error:
          'Configure ELEVENLABS_API_KEY (or GEMINI_API_KEY) in server Secrets to generate dialogue assets.',
      });
      return;
    }

    const lines = getDialoguesForStyle(style).slice(0, maxBatch);
    const generated: string[] = [];
    const skipped: string[] = [];
    const failed: Array<{ lineId: string; error: string }> = [];

    for (const line of lines) {
      if (!forceRegenerate) {
        const existing = readExistingVoiceAsset({
          packId,
          language,
          lineId: line.id,
        });
        if (existing && (!useElevenLabs || existing.ext === 'mp3')) {
          skipped.push(line.id);
          continue;
        }
      }

      const spokenText = getDialogueSpokenText(line, language);
      try {
        if (useElevenLabs) {
          const mp3Buf = await synthesizeElevenLabsMp3({
            packId,
            spokenText,
          });
          writeVoiceAssetToDisk({
            packId,
            language,
            lineId: line.id,
            ext: 'mp3',
            buffer: mp3Buf,
          });
          generated.push(line.id);
        } else if (ttsAi) {
          const packMeta = VOICE_PACK_META[packId];
          const deliveryInstruction = buildGeminiDeliveryInstruction({
            gender: packMeta.gender,
            voicePack: packId,
            style: line.style,
            language,
            emotionDirection: line.emotionDirection,
          });
          const voiceName = resolveGeminiVoiceName(packId);
          const wavBuf = await generateGeminiUnaryWav({
            spokenText,
            deliveryInstruction,
            voiceName,
          });
          writeVoiceAssetToDisk({
            packId,
            language,
            lineId: line.id,
            ext: 'wav',
            buffer: wavBuf,
          });
          const cacheKey = buildVoiceCacheKey({
            lineId: line.id,
            gender: packMeta.gender,
            voicePack: packId,
            language,
          });
          setCachedPcm(cacheKey, stripWavHeaderIfPresent(wavBuf));
          generated.push(line.id);
        }
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Generation failed';
        failed.push({ lineId: line.id, error: msg });
        if ((err as { status?: number })?.status === 429) {
          break; // Stop batch cleanly on provider quota limit
        }
      }
    }

    res.json({
      ok: true,
      engine: useElevenLabs ? 'elevenlabs-mp3' : 'studio-wav-fallback',
      voicePack: packId,
      style,
      language,
      generatedCount: generated.length,
      skippedCount: skipped.length,
      failedCount: failed.length,
      failed,
      manifest: buildVoiceManifest(),
    });
  });

  /**
   * Low-latency streaming TTS endpoint (raw 24kHz mono 16-bit LE PCM chunks or pre-generated MP3).
   * Always serves pre-generated disk MP3s first with zero external API calls!
   */
  app.post('/api/voice/stream', async (req, res) => {
    const body = req.body ?? {};
    const lineId = typeof body.lineId === 'string' ? body.lineId.trim() : '';
    const requestedPack =
      typeof body.voicePack === 'string' &&
      VOICE_PACK_ORDER.includes(body.voicePack as VoicePackId)
        ? (body.voicePack as VoicePackId)
        : null;
    const gender: VoiceGender | null = requestedPack
      ? VOICE_PACK_META[requestedPack].gender
      : body.gender === 'male' || body.gender === 'female'
        ? body.gender
        : null;
    const language: VoiceLanguage | null =
      body.language === 'te' || body.language === 'te-en' ? body.language : null;

    const line = getDialogueLineById(lineId);
    if (!line || !gender || !language) {
      res.status(400).json({ error: 'Invalid voice stream parameters.' });
      return;
    }

    const packId: VoicePackId =
      requestedPack ?? resolveDefaultPackForGender(gender);

    // 1. Check pre-generated disk MP3/WAV asset first (zero API call, instant delivery!)
    const diskAsset = readExistingVoiceAsset({
      packId,
      language,
      lineId: line.id,
    });
    if (diskAsset) {
      res.setHeader('Content-Type', diskAsset.contentType);
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.setHeader('X-Voice-Cache', 'HIT');
      res.setHeader(
        'X-Voice-Source',
        diskAsset.ext === 'mp3' ? 'elevenlabs-mp3' : 'local-wav',
      );
      res.send(diskAsset.buffer);
      return;
    }

    const cacheKey = buildVoiceCacheKey({
      lineId: line.id,
      gender,
      voicePack: packId,
      language,
    });

    // 2. Check server RAM PCM cache
    const cached = getCachedPcm(cacheKey);
    if (cached) {
      res.setHeader('Content-Type', 'audio/l16; rate=24000; channels=1');
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.setHeader('X-Voice-Cache', 'HIT');
      res.setHeader('X-Voice-Source', 'gemini-pcm');
      res.send(cached);
      return;
    }

    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    if (!checkTtsRateLimit(clientIp)) {
      res.status(429).json({
        error: 'Voice generation rate limit reached. Please try again in a moment.',
      });
      return;
    }

    // 3. If ElevenLabs is configured, generate once, persist MP3 to disk, and serve!
    if (isElevenLabsConfigured()) {
      try {
        const spokenText = getDialogueSpokenText(line, language);
        const mp3Buf = await synthesizeElevenLabsMp3({
          packId,
          spokenText,
        });
        writeVoiceAssetToDisk({
          packId,
          language,
          lineId: line.id,
          ext: 'mp3',
          buffer: mp3Buf,
        });
        res.setHeader('Content-Type', 'audio/mpeg');
        res.setHeader('Cache-Control', 'public, max-age=86400');
        res.setHeader('X-Voice-Cache', 'MISS');
        res.setHeader('X-Voice-Source', 'elevenlabs-mp3');
        res.send(mp3Buf);
        return;
      } catch (err: unknown) {
        console.error(
          '[FREE LOOMS ElevenLabs] synthesis error, falling back if available:',
          (err as Error)?.message || err,
        );
        if (!ttsAi) {
          const status =
            typeof (err as { status?: unknown })?.status === 'number'
              ? (err as { status: number }).status
              : 502;
          res.status(status >= 400 && status < 600 ? status : 502).json({
            error: 'ElevenLabs voice generation unavailable right now.',
          });
          return;
        }
      }
    }

    if (!ttsAi) {
      res.status(503).json({
        error: 'Voice synthesis service is temporarily unavailable.',
      });
      return;
    }

    // If another request is already synthesizing this exact clip, await it instead of calling TTS twice
    const existing = ttsInFlight.get(cacheKey);
    if (existing) {
      try {
        const pcm = await existing;
        res.setHeader('Content-Type', 'audio/l16; rate=24000; channels=1');
        res.setHeader('Cache-Control', 'public, max-age=86400');
        res.setHeader('X-Voice-Cache', 'HIT');
        res.setHeader('X-Voice-Source', 'gemini-pcm');
        res.send(pcm);
      } catch (err: unknown) {
        const status =
          typeof (err as { status?: unknown })?.status === 'number'
            ? (err as { status: number }).status
            : 502;
        res.status(status >= 400 && status < 600 ? status : 502).json({
          error: 'Unable to synthesize voice clip right now.',
        });
      }
      return;
    }

    const spokenText = getDialogueSpokenText(line, language);
    const deliveryInstruction = buildGeminiDeliveryInstruction({
      gender,
      voicePack: packId,
      style: line.style,
      language,
      emotionDirection: line.emotionDirection,
    });
    const voiceName = resolveGeminiVoiceName(packId);

    let clientClosed = false;
    res.on('close', () => {
      if (!res.writableEnded) {
        clientClosed = true;
      }
    });

    let headersSent = false;
    const pcmChunks: Buffer[] = [];

    let resolveInFlight!: (buf: Buffer) => void;
    let rejectInFlight!: (err: unknown) => void;
    const inFlightPromise = new Promise<Buffer>((resolve, reject) => {
      resolveInFlight = resolve;
      rejectInFlight = reject;
    });
    inFlightPromise.catch(() => {});
    ttsInFlight.set(cacheKey, inFlightPromise);

    try {
      let streamSucceeded = false;
      let lastStreamErr: unknown = null;

      for (const model of GEMINI_TTS_MODELS) {
        if (headersSent) break;
        try {
          const responseStream = await ttsAi.models.generateContentStream({
            model,
            contents: [
              {
                role: 'user',
                parts: [
                  {
                    text: spokenText,
                    speechMetadata: {
                      style: deliveryInstruction,
                    },
                  },
                ],
              },
            ],
            config: {
              responseModalities: ['AUDIO'],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: { voiceName },
                },
              },
            },
          });

          for await (const chunk of responseStream) {
            const b64 =
              chunk.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
            if (!b64) continue;
            const rawChunk = Buffer.from(b64, 'base64');
            if (rawChunk.length === 0) continue;

            pcmChunks.push(rawChunk);

            if (!clientClosed) {
              if (!headersSent) {
                headersSent = true;
                res.status(200);
                res.setHeader(
                  'Content-Type',
                  'audio/l16; rate=24000; channels=1',
                );
                res.setHeader('Cache-Control', 'no-transform');
                res.setHeader('X-Voice-Cache', 'MISS');
                res.setHeader('X-Voice-Source', 'gemini-pcm');
                res.flushHeaders?.();
              }
              res.write(rawChunk);
            }
          }

          if (pcmChunks.length > 0) {
            streamSucceeded = true;
            break;
          }
        } catch (modelErr: unknown) {
          lastStreamErr = modelErr;
          const status = (modelErr as { status?: number })?.status;
          if (headersSent || status === 401 || status === 403) {
            throw modelErr;
          }
          pcmChunks.length = 0;
        }
      }

      if (!streamSucceeded && lastStreamErr) {
        throw lastStreamErr;
      }

      const fullPcm = Buffer.concat(pcmChunks);
      if (fullPcm.length < 128) {
        throw new Error('Empty audio stream returned by TTS');
      }

      setCachedPcm(cacheKey, fullPcm);
      // Persist to disk as WAV so future sessions & reloads never need to call TTS again!
      writeVoiceAssetToDisk({
        packId,
        language,
        lineId: line.id,
        ext: 'wav',
        buffer: Buffer.from(wrapPcm16AsWav(fullPcm)),
      });
      resolveInFlight(fullPcm);

      if (!clientClosed) {
        res.end();
      }
    } catch (err: unknown) {
      rejectInFlight(err);
      const status =
        typeof (err as { status?: unknown })?.status === 'number'
          ? (err as { status: number }).status
          : 502;
      const errMsg =
        status === 429
          ? 'Voice quota limit reached. Try again shortly.'
          : 'Unable to stream voice clip right now.';
      console.error('[VOICE STREAM] error status:', status);

      if (!clientClosed) {
        if (!headersSent) {
          res.status(status >= 400 && status < 600 ? status : 502).json({
            error: errMsg,
          });
        } else {
          res.end();
        }
      }
    } finally {
      ttsInFlight.delete(cacheKey);
    }
  });

  // Complete MP3/WAV synthesis endpoint (shares disk assets & RAM cache with /api/voice/stream)
  app.post('/api/voice/synthesize', async (req, res) => {
    const body = req.body ?? {};
    const lineId = typeof body.lineId === 'string' ? body.lineId.trim() : '';
    const requestedPack =
      typeof body.voicePack === 'string' &&
      VOICE_PACK_ORDER.includes(body.voicePack as VoicePackId)
        ? (body.voicePack as VoicePackId)
        : null;
    const gender: VoiceGender | null = requestedPack
      ? VOICE_PACK_META[requestedPack].gender
      : body.gender === 'male' || body.gender === 'female'
        ? body.gender
        : null;
    const language: VoiceLanguage | null =
      body.language === 'te' || body.language === 'te-en' ? body.language : null;

    const line = getDialogueLineById(lineId);
    if (!line || !gender || !language) {
      res.status(400).json({
        error: 'Invalid voice synthesis parameters.',
      });
      return;
    }

    const packId: VoicePackId =
      requestedPack ?? resolveDefaultPackForGender(gender);

    const diskAsset = readExistingVoiceAsset({
      packId,
      language,
      lineId: line.id,
    });
    if (diskAsset) {
      res.setHeader('Content-Type', diskAsset.contentType);
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.setHeader('X-Voice-Cache', 'HIT');
      res.setHeader(
        'X-Voice-Source',
        diskAsset.ext === 'mp3' ? 'elevenlabs-mp3' : 'local-wav',
      );
      res.send(diskAsset.buffer);
      return;
    }

    const cacheKey = buildVoiceCacheKey({
      lineId: line.id,
      gender,
      voicePack: packId,
      language,
    });

    const cachedPcm = getCachedPcm(cacheKey);
    if (cachedPcm) {
      const wavBuffer = Buffer.from(wrapPcm16AsWav(cachedPcm));
      res.setHeader('Content-Type', 'audio/wav');
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.setHeader('X-Voice-Cache', 'HIT');
      res.send(wavBuffer);
      return;
    }

    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    if (!checkTtsRateLimit(clientIp)) {
      res.status(429).json({
        error: 'Voice generation rate limit reached. Please try again in a moment.',
      });
      return;
    }

    if (isElevenLabsConfigured()) {
      try {
        const spokenText = getDialogueSpokenText(line, language);
        const mp3Buf = await synthesizeElevenLabsMp3({ packId, spokenText });
        writeVoiceAssetToDisk({
          packId,
          language,
          lineId: line.id,
          ext: 'mp3',
          buffer: mp3Buf,
        });
        res.setHeader('Content-Type', 'audio/mpeg');
        res.setHeader('Cache-Control', 'public, max-age=86400');
        res.setHeader('X-Voice-Cache', 'MISS');
        res.setHeader('X-Voice-Source', 'elevenlabs-mp3');
        res.send(mp3Buf);
        return;
      } catch (err: unknown) {
        if (!ttsAi) {
          const status =
            typeof (err as { status?: unknown })?.status === 'number'
              ? (err as { status: number }).status
              : 502;
          res.status(status >= 400 && status < 600 ? status : 502).json({
            error: 'ElevenLabs voice generation unavailable right now.',
          });
          return;
        }
      }
    }

    if (!ttsAi) {
      res.status(503).json({
        error: 'Voice synthesis service is temporarily unavailable.',
      });
      return;
    }

    try {
      let pending = ttsInFlight.get(cacheKey);
      if (!pending) {
        const spokenText = getDialogueSpokenText(line, language);
        const deliveryInstruction = buildGeminiDeliveryInstruction({
          gender,
          voicePack: packId,
          style: line.style,
          language,
          emotionDirection: line.emotionDirection,
        });
        const voiceName = resolveGeminiVoiceName(packId);

        pending = (async () => {
          try {
            const wavBuf = await generateGeminiUnaryWav({
              spokenText,
              deliveryInstruction,
              voiceName,
            });
            const pcmBuf = stripWavHeaderIfPresent(wavBuf);
            setCachedPcm(cacheKey, pcmBuf);
            writeVoiceAssetToDisk({
              packId,
              language,
              lineId: line.id,
              ext: 'wav',
              buffer: wavBuf,
            });
            return pcmBuf;
          } finally {
            ttsInFlight.delete(cacheKey);
          }
        })();

        ttsInFlight.set(cacheKey, pending);
      }

      const pcmBuffer = await pending;
      const wavBuffer = Buffer.from(wrapPcm16AsWav(pcmBuffer));
      res.setHeader('Content-Type', 'audio/wav');
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.setHeader('X-Voice-Cache', 'MISS');
      res.send(wavBuffer);
    } catch (err: unknown) {
      const status =
        typeof (err as { status?: unknown })?.status === 'number'
          ? (err as { status: number }).status
          : 502;
      const errMsg =
        status === 429
          ? 'Voice quota limit reached. Try again shortly.'
          : 'Unable to synthesize voice clip right now.';
      console.error('[VOICE SYNTH] error status:', status);
      res.status(status >= 400 && status < 600 ? status : 502).json({
        error: errMsg,
      });
    }
  });

  // 1. Issue a server-tracked flight session before a run starts
  app.post('/api/game/session/start', gameWriteLimiter, async (req, res) => {
    const { uid, difficulty, gameMode } = req.body ?? {};
    if (
      typeof uid !== 'string' ||
      !VALID_ID_REGEX.test(uid) ||
      typeof difficulty !== 'string' ||
      !VALID_DIFFICULTIES.has(difficulty) ||
      typeof gameMode !== 'string' ||
      !VALID_MODES.has(gameMode)
    ) {
      res.status(400).json({ error: 'Invalid session start parameters.' });
      return;
    }

    const tokenCheck = await verifyFirebaseIdTokenUid(req.headers.authorization);
    if (tokenCheck.provided) {
      if (!tokenCheck.ok) {
        res.status(401).json({ error: 'Invalid player session token.' });
        return;
      }
      if (tokenCheck.uid !== uid) {
        res.status(403).json({ error: 'Player identity mismatch.' });
        return;
      }
    } else if (!uid.startsWith('FL-')) {
      res.status(401).json({ error: 'Authentication required for cloud player IDs.' });
      return;
    }

    const now = Date.now();
    pruneExpiredSessions(now);

    const sessionId = `run_${crypto.randomBytes(12).toString('hex')}`;
    activeSessions.set(sessionId, {
      sessionId,
      uid,
      difficulty: difficulty as ActiveGameSession['difficulty'],
      gameMode: gameMode as ActiveGameSession['gameMode'],
      startedAtMs: now,
      consumed: false,
    });

    const sessionProof = createHmacCapability(
      SIGNING_SECRET,
      `start:${sessionId}:${uid}`,
    );

    res.json({
      sessionId,
      sessionProof,
      startedAt: now,
    });
  });

  // 2. Validate completed run on the server and return a single-use cryptographic proof token
  app.post('/api/game/session/validate', gameWriteLimiter, async (req, res) => {
    const {
      sessionId,
      sessionProof,
      uid,
      score,
      difficulty,
      gameMode,
      durationSeconds,
      obstaclesCleared = 0,
      enemiesDefeated = 0,
      quizCorrect = 0,
    } = req.body ?? {};

    if (
      typeof sessionId !== 'string' ||
      !VALID_ID_REGEX.test(sessionId) ||
      typeof uid !== 'string' ||
      !VALID_ID_REGEX.test(uid)
    ) {
      res.status(400).json({ valid: false, error: 'Invalid session or player ID.' });
      return;
    }

    const tokenCheck = await verifyFirebaseIdTokenUid(req.headers.authorization);
    if (tokenCheck.provided) {
      if (!tokenCheck.ok) {
        res.status(401).json({ valid: false, error: 'Invalid player session token.' });
        return;
      }
      if (tokenCheck.uid !== uid) {
        res.status(403).json({ valid: false, error: 'Player identity mismatch.' });
        return;
      }
    } else if (
      !verifyHmacCapability(
        SIGNING_SECRET,
        `start:${sessionId}:${uid}`,
        sessionProof,
      )
    ) {
      res.status(401).json({ valid: false, error: 'Session verification required.' });
      return;
    }

    const session = activeSessions.get(sessionId);
    if (!session) {
      res.status(404).json({
        valid: false,
        error: 'Flight session expired or not found. Start a new run to record scores.',
      });
      return;
    }

    if (session.consumed) {
      res.status(409).json({
        valid: false,
        error: 'Duplicate score submission rejected.',
      });
      return;
    }

    if (
      session.uid !== uid ||
      session.difficulty !== difficulty ||
      session.gameMode !== gameMode
    ) {
      res.status(403).json({
        valid: false,
        error: 'Session parameters do not match authenticated flight.',
      });
      return;
    }

    const serverElapsedSeconds = Math.max(
      1,
      Math.round((Date.now() - session.startedAtMs) / 1000),
    );

    const check = validateRunPlausibility({
      score: Number(score),
      durationSeconds: Number(durationSeconds),
      serverElapsedSeconds,
      difficulty,
      gameMode,
      obstaclesCleared: Number(obstaclesCleared) || 0,
      enemiesDefeated: Number(enemiesDefeated) || 0,
      quizCorrect: Number(quizCorrect) || 0,
    });

    if (!check.valid) {
      session.consumed = true;
      res.status(422).json({
        valid: false,
        error: check.reason || 'Score validation failed.',
      });
      return;
    }

    // Consume session so identical score cannot be replayed
    session.consumed = true;
    const validatedScore = Math.floor(Number(score));
    const validatedDuration = Math.max(
      1,
      Math.min(7200, Math.round(Number(durationSeconds) || serverElapsedSeconds)),
    );
    const proofPayload = `${sessionId}.${uid}.${validatedScore}.${difficulty}.${gameMode}.${validatedDuration}`;
    const sessionToken = `${sessionId.slice(4, 14)}.${signSessionProof(proofPayload)}`;

    res.json({
      valid: true,
      scoreId: sessionId,
      validatedScore,
      validatedDuration,
      sessionToken,
      serverTimestamp: new Date().toISOString(),
    });
  });

  // 3. Live World Online Presence (real active browser sessions grouped by country)
  app.post('/api/presence/heartbeat', gameWriteLimiter, (req, res) => {
    const { sessionId, nickname, countryCode, bestScore, screen } = req.body ?? {};
    if (typeof sessionId !== 'string' || !VALID_ID_REGEX.test(sessionId)) {
      res.status(400).json({ error: 'Invalid presence sessionId.' });
      return;
    }

    const now = Date.now();
    const safeNick = sanitizePlayerLabel(nickname);
    const safeCountry = sanitizeCountryCode(countryCode);
    const safeBest = Math.max(0, Math.min(99999, Math.floor(Number(bestScore) || 0)));
    const safeScreen =
      typeof screen === 'string' && /^[a-zA-Z]{2,20}$/.test(screen)
        ? screen
        : 'welcome';

    onlinePresenceMap.set(sessionId, {
      sessionId,
      publicId: toPublicPlayerId(sessionId),
      nickname: safeNick,
      countryCode: safeCountry,
      bestScore: safeBest,
      screen: safeScreen,
      lastSeenMs: now,
    });

    const activePlayers = getActiveWorldPlayers(now);
    res.json(aggregateWorldPresence(activePlayers));
  });

  app.get('/api/presence/online', (_req, res) => {
    const activePlayers = getActiveWorldPlayers(Date.now());
    res.setHeader('Cache-Control', 'no-cache');
    res.json(aggregateWorldPresence(activePlayers));
  });

  app.post('/api/presence/leave', gameWriteLimiter, (req, res) => {
    const { sessionId } = req.body ?? {};
    if (typeof sessionId === 'string' && VALID_ID_REGEX.test(sessionId)) {
      onlinePresenceMap.delete(sessionId);
    }
    res.json({ ok: true });
  });

  // 4. Random World 1v1 Challenge Matchmaker (matches live online/world players or global circuit)
  app.post('/api/challenges/match', gameWriteLimiter, (req, res) => {
    const {
      sessionId,
      playerBestScore = 0,
      highestUnlockedSagaLevel = 1,
      excludeIds = [],
      leaderboardSnapshot = [],
    } = req.body ?? {};

    if (typeof sessionId !== 'string' || !VALID_ID_REGEX.test(sessionId)) {
      res.status(400).json({ error: 'Invalid sessionId for challenge match.' });
      return;
    }

    const now = Date.now();
    pruneWorldChallenges(now);

    const selfPublicId = toPublicPlayerId(sessionId);
    const safeExcludes: string[] = [selfPublicId];
    if (Array.isArray(excludeIds)) {
      for (const id of excludeIds.slice(0, 20)) {
        if (typeof id === 'string' && VALID_ID_REGEX.test(id)) {
          safeExcludes.push(id);
        }
      }
    }

    const safeBoard = Array.isArray(leaderboardSnapshot)
      ? leaderboardSnapshot
          .slice(0, 40)
          .filter(
            (e): e is Record<string, unknown> =>
              Boolean(e) && typeof e === 'object',
          )
          .map((e) => ({
            uid:
              typeof e.uid === 'string' && VALID_ID_REGEX.test(e.uid)
                ? e.uid
                : '',
            displayName: sanitizePlayerLabel(String(e.displayName || '')),
            countryCode: sanitizeCountryCode(String(e.countryCode || 'IN')),
            bestScore: Math.max(0, Math.min(99999, Math.floor(Number(e.bestScore) || 0))),
            bestMode: (VALID_MODES.has(String(e.bestMode))
              ? String(e.bestMode)
              : 'classic') as 'classic' | 'action' | 'quiz',
          }))
          .filter((e) => e.uid.length > 0)
      : [];

    const challengeId = `chl_${crypto.randomBytes(10).toString('hex')}`;
    const onlinePlayers = getActiveWorldPlayers(now);
    const match = buildRandomWorldChallenge({
      onlinePlayers,
      leaderboardPlayers: safeBoard,
      excludeIds: safeExcludes,
      playerBestScore: Math.max(0, Math.min(99999, Math.floor(Number(playerBestScore) || 0))),
      highestUnlockedSagaLevel: Math.max(1, Math.min(500, Math.floor(Number(highestUnlockedSagaLevel) || 1))),
      randomInt: (maxExclusive) =>
        maxExclusive > 1 ? crypto.randomInt(0, maxExclusive) : 0,
      challengeId,
    });

    activeWorldChallenges.set(challengeId, {
      match,
      sessionId,
      createdAtMs: now,
      consumed: false,
    });

    const challengeProof = createHmacCapability(
      SIGNING_SECRET,
      `challenge:${challengeId}:${sessionId}`,
    );

    res.json({
      match,
      challengeProof,
      presence: aggregateWorldPresence(onlinePlayers),
    });
  });

  app.post('/api/challenges/complete', gameWriteLimiter, (req, res) => {
    const { challengeId, challengeProof, sessionId, score } = req.body ?? {};
    if (
      typeof challengeId !== 'string' ||
      !VALID_ID_REGEX.test(challengeId) ||
      typeof sessionId !== 'string' ||
      !VALID_ID_REGEX.test(sessionId)
    ) {
      res.status(400).json({ error: 'Invalid challenge completion request.' });
      return;
    }

    if (
      !verifyHmacCapability(
        SIGNING_SECRET,
        `challenge:${challengeId}:${sessionId}`,
        challengeProof,
      )
    ) {
      res.status(403).json({ error: 'Challenge verification failed.' });
      return;
    }

    const stored = activeWorldChallenges.get(challengeId);
    if (!stored || stored.sessionId !== sessionId) {
      res.status(404).json({ error: 'Challenge not found or expired.' });
      return;
    }
    if (stored.consumed) {
      res.status(409).json({ error: 'Challenge result already recorded.' });
      return;
    }

    stored.consumed = true;
    const outcome = evaluateWorldChallengeOutcome(Number(score) || 0, stored.match);
    res.json(outcome);
  });

  // Explicit 404 for unknown API paths so malformed /api probes never fall through to SPA HTML
  app.all('/api/*', (_req, res) => {
    res.status(404).json({ error: 'Endpoint not found.' });
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir, { dotfiles: 'deny' }));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  // Global production-safe error handler (never exposes stack traces or internal details)
  app.use(
    (
      err: unknown,
      _req: express.Request,
      res: express.Response,
      _next: express.NextFunction,
    ) => {
      if (
        err instanceof SyntaxError &&
        'status' in err &&
        (err as { status?: number }).status === 400
      ) {
        res.status(400).json({ error: 'Invalid JSON request payload.' });
        return;
      }
      res.status(500).json({ error: 'Internal server error.' });
    },
  );

  return app;
}

createApp().then((app) => {
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SKYFACE SAGA server running on http://0.0.0.0:${PORT}`);
  });
});
