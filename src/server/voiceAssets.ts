import fs from 'node:fs';
import path from 'node:path';
import { getDialogueLineById } from '../voice/dialogueCatalog.ts';
import {
  VOICE_PACK_META,
  VOICE_PACK_ORDER,
} from '../voice/voiceRules.ts';
import type { VoiceLanguage, VoicePackId } from '../voice/types.ts';

export const VOICE_ASSETS_DIR = path.resolve(
  process.cwd(),
  'data',
  'voice-assets',
);

const VALID_LANGUAGES = new Set<VoiceLanguage>(['te', 'te-en']);
const VALID_EXTS = new Set(['mp3', 'wav']);

// Default stock ElevenLabs multilingual v2 voice IDs used only if ELEVENLABS_API_KEY
// is configured before custom ELEVENLABS_VOICE_ID_* secrets are added.
const DEFAULT_ELEVENLABS_VOICE_IDS: Record<VoicePackId, string> = {
  mass_legend: 'pNInz6obpgDQGcFmaJgB', // Deep mature male fallback
  female_mass_hero: 'EXAVITQu4vr4xnSDxMaL', // Expressive confident female fallback
  friendly_male: 'TxGEqnHWrfWFTfGW9XjX', // Warm relaxed male fallback
  friendly_female: '21m00Tcm4TlvDq8ikWAM', // Gentle calm female fallback
};

const DEFAULT_ADMIN_EMAILS = ['anandhuu0414@gmail.com'];

export function getElevenLabsApiKey(): string {
  return (process.env.ELEVENLABS_API_KEY || '').trim();
}

export function isElevenLabsConfigured(): boolean {
  const key = getElevenLabsApiKey();
  return key.length > 10 && key !== 'MY_ELEVENLABS_API_KEY';
}

export function getElevenLabsPackVoiceConfig(packId: VoicePackId): {
  voiceId: string;
  hasCustomVoiceId: boolean;
  envVarName: string;
} {
  const meta = VOICE_PACK_META[packId];
  const custom = (process.env[meta.envVarName] || '').trim();
  const hasCustomVoiceId =
    custom.length >= 6 && /^[a-zA-Z0-9_-]{6,64}$/.test(custom);
  return {
    voiceId: hasCustomVoiceId ? custom : DEFAULT_ELEVENLABS_VOICE_IDS[packId],
    hasCustomVoiceId,
    envVarName: meta.envVarName,
  };
}

/**
 * Strictly validates inputs against allowlists and enforces directory confinement
 * to guarantee zero path-traversal exposure.
 */
export function resolveSafeVoiceAssetPath(params: {
  packId: string;
  language: string;
  lineId: string;
  ext: 'mp3' | 'wav';
}): string | null {
  const { packId, language, lineId, ext } = params;
  if (!VOICE_PACK_ORDER.includes(packId as VoicePackId)) return null;
  if (!VALID_LANGUAGES.has(language as VoiceLanguage)) return null;
  if (!VALID_EXTS.has(ext)) return null;
  if (!/^[a-z0-9_]{2,24}$/.test(lineId)) return null;
  if (!getDialogueLineById(lineId)) return null;

  const resolved = path.resolve(
    VOICE_ASSETS_DIR,
    packId,
    language,
    `${lineId}.${ext}`,
  );
  if (!resolved.startsWith(VOICE_ASSETS_DIR + path.sep)) {
    return null;
  }
  return resolved;
}

export function readExistingVoiceAsset(params: {
  packId: VoicePackId;
  language: VoiceLanguage;
  lineId: string;
}): { buffer: Buffer; contentType: 'audio/mpeg' | 'audio/wav'; ext: 'mp3' | 'wav' } | null {
  const mp3Path = resolveSafeVoiceAssetPath({ ...params, ext: 'mp3' });
  if (mp3Path && fs.existsSync(mp3Path)) {
    return {
      buffer: fs.readFileSync(mp3Path),
      contentType: 'audio/mpeg',
      ext: 'mp3',
    };
  }
  const wavPath = resolveSafeVoiceAssetPath({ ...params, ext: 'wav' });
  if (wavPath && fs.existsSync(wavPath)) {
    return {
      buffer: fs.readFileSync(wavPath),
      contentType: 'audio/wav',
      ext: 'wav',
    };
  }
  return null;
}

export function writeVoiceAssetToDisk(params: {
  packId: VoicePackId;
  language: VoiceLanguage;
  lineId: string;
  ext: 'mp3' | 'wav';
  buffer: Buffer;
}): boolean {
  const targetPath = resolveSafeVoiceAssetPath(params);
  if (!targetPath) return false;
  fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  fs.writeFileSync(targetPath, params.buffer);
  return true;
}

/**
 * Generates an optimized MP3 audio recording using ElevenLabs Multilingual v2 API.
 * Strictly server-side; never called from client JS.
 */
export async function synthesizeElevenLabsMp3(params: {
  packId: VoicePackId;
  spokenText: string;
}): Promise<Buffer> {
  const apiKey = getElevenLabsApiKey();
  if (!isElevenLabsConfigured()) {
    const err = new Error(
      'ElevenLabs API key is not configured on the server.',
    ) as Error & { status?: number };
    err.status = 503;
    throw err;
  }

  const { voiceId } = getElevenLabsPackVoiceConfig(params.packId);
  const meta = VOICE_PACK_META[params.packId];
  const url = `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}?output_format=mp3_44100_64`;

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'xi-api-key': apiKey,
      'Content-Type': 'application/json',
      Accept: 'audio/mpeg',
    },
    body: JSON.stringify({
      text: params.spokenText,
      model_id: 'eleven_multilingual_v2',
      voice_settings: meta.elevenLabsSettings,
    }),
  });

  if (!response.ok) {
    let detail = `ElevenLabs API error (${response.status})`;
    try {
      const json = (await response.json()) as {
        detail?: { message?: string } | string;
      };
      if (typeof json.detail === 'string') detail = json.detail;
      else if (json.detail?.message) detail = json.detail.message;
    } catch {
      // keep fallback detail
    }
    const err = new Error(detail) as Error & { status?: number };
    err.status = response.status;
    throw err;
  }

  const arrayBuf = await response.arrayBuffer();
  const buf = Buffer.from(arrayBuf);
  if (buf.length < 256) {
    const err = new Error('Malformed MP3 returned by ElevenLabs') as Error & {
      status?: number;
    };
    err.status = 502;
    throw err;
  }
  return buf;
}

export interface VoiceManifestPayload {
  elevenLabsConfigured: boolean;
  packs: Record<
    VoicePackId,
    {
      id: VoicePackId;
      name: string;
      gender: 'male' | 'female';
      envVarName: string;
      hasCustomVoiceId: boolean;
      mp3CountTe: number;
      mp3CountTeEn: number;
      availableLineIds: {
        te: string[];
        'te-en': string[];
      };
    }
  >;
}

/**
 * Returns public voice asset availability manifest (contains zero secrets).
 */
export function buildVoiceManifest(): VoiceManifestPayload {
  const packs = {} as VoiceManifestPayload['packs'];

  for (const packId of VOICE_PACK_ORDER) {
    const meta = VOICE_PACK_META[packId];
    const cfg = getElevenLabsPackVoiceConfig(packId);
    const available: { te: string[]; 'te-en': string[] } = {
      te: [],
      'te-en': [],
    };

    for (const lang of ['te', 'te-en'] as const) {
      const dir = path.resolve(VOICE_ASSETS_DIR, packId, lang);
      if (!dir.startsWith(VOICE_ASSETS_DIR + path.sep)) continue;
      if (!fs.existsSync(dir)) continue;
      try {
        const files = fs.readdirSync(dir);
        const ids = new Set<string>();
        for (const f of files) {
          const match = /^([a-z0-9_]{2,24})\.(mp3|wav)$/.exec(f);
          if (match && getDialogueLineById(match[1])) {
            ids.add(match[1]);
          }
        }
        available[lang] = Array.from(ids);
      } catch {
        // Ignore directory read issues
      }
    }

    packs[packId] = {
      id: packId,
      name: meta.name,
      gender: meta.gender,
      envVarName: cfg.envVarName,
      hasCustomVoiceId: cfg.hasCustomVoiceId,
      mp3CountTe: available.te.length,
      mp3CountTeEn: available['te-en'].length,
      availableLineIds: available,
    };
  }

  return {
    elevenLabsConfigured: isElevenLabsConfigured(),
    packs,
  };
}

export interface PublicVoiceManifestPayload {
  packs: Record<
    VoicePackId,
    {
      id: VoicePackId;
      name: string;
      gender: 'male' | 'female';
      mp3CountTe: number;
      mp3CountTeEn: number;
      availableLineIds: {
        te: string[];
        'te-en': string[];
      };
    }
  >;
}

/**
 * Public-safe voice pack availability manifest (omits internal env var names and provider keys).
 */
export function buildPublicVoiceManifest(): PublicVoiceManifestPayload {
  const full = buildVoiceManifest();
  const packs = {} as PublicVoiceManifestPayload['packs'];
  for (const packId of VOICE_PACK_ORDER) {
    const p = full.packs[packId];
    packs[packId] = {
      id: p.id,
      name: p.name,
      gender: p.gender,
      mp3CountTe: p.mp3CountTe,
      mp3CountTeEn: p.mp3CountTeEn,
      availableLineIds: p.availableLineIds,
    };
  }
  return { packs };
}

let cachedFirebaseWebApiKey: string | null = null;

function getFirebaseWebApiKey(): string | null {
  if (cachedFirebaseWebApiKey !== null) return cachedFirebaseWebApiKey;
  try {
    const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (!fs.existsSync(cfgPath)) return null;
    const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as {
      apiKey?: string;
    };
    cachedFirebaseWebApiKey =
      typeof parsed.apiKey === 'string' && parsed.apiKey.length > 10
        ? parsed.apiKey
        : null;
    return cachedFirebaseWebApiKey;
  } catch {
    return null;
  }
}

function getAllowedAdminEmails(): Set<string> {
  const raw = (process.env.ADMIN_EMAILS || '').trim();
  const list = raw
    ? raw
        .split(',')
        .map((e) => e.trim().toLowerCase())
        .filter(Boolean)
    : [];
  return new Set([...DEFAULT_ADMIN_EMAILS, ...list]);
}

/**
 * Server-side Firebase ID token verification for admin-only asset generation routes.
 */
export async function verifyAdminBearerToken(
  authHeader: string | undefined,
): Promise<{ ok: true; email: string; uid: string } | { ok: false; status: number; error: string }> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return {
      ok: false,
      status: 401,
      error: 'Admin authentication token required.',
    };
  }
  const idToken = authHeader.slice(7).trim();
  if (idToken.length < 32 || idToken.length > 4096) {
    return { ok: false, status: 401, error: 'Invalid authentication token.' };
  }

  const webApiKey = getFirebaseWebApiKey();
  if (!webApiKey) {
    return {
      ok: false,
      status: 503,
      error: 'Firebase authentication verification is unavailable.',
    };
  }

  try {
    const res = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(webApiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      },
    );
    if (!res.ok) {
      return {
        ok: false,
        status: 401,
        error: 'Session expired or invalid. Please sign in again.',
      };
    }
    const data = (await res.json()) as {
      users?: Array<{
        localId?: string;
        email?: string;
        emailVerified?: boolean;
      }>;
    };
    const user = data.users?.[0];
    const email = (user?.email || '').trim().toLowerCase();
    const uid = user?.localId || '';
    if (!uid || !email || !user?.emailVerified) {
      return {
        ok: false,
        status: 403,
        error: 'Verified admin Google account required.',
      };
    }

    const allowed = getAllowedAdminEmails();
    if (!allowed.has(email)) {
      return {
        ok: false,
        status: 403,
        error: 'This account does not have administrator privileges.',
      };
    }

    return { ok: true, email, uid };
  } catch {
    return {
      ok: false,
      status: 502,
      error: 'Unable to verify administrator credentials right now.',
    };
  }
}
