import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { NextFunction, Request, Response } from 'express';

const IS_PROD = process.env.NODE_ENV === 'production';

// Paths in workspace root that must never be served directly over HTTP
const BLOCKED_STATIC_PATHS = new Set([
  '/server.ts',
  '/package.json',
  '/package-lock.json',
  '/bun.lock',
  '/bun.lockb',
  '/tsconfig.json',
  '/vite.config.ts',
  '/eslint.config.mjs',
  '/firebase-applet-config.json',
  '/firebase-blueprint.json',
  '/firestore.rules',
  '/firestore.rules.test.ts',
  '/security_spec.md',
  '/walkthrough.md',
  '/metadata.json',
  '/.env',
  '/.env.example',
  '/.gitignore',
]);

const BLOCKED_PATH_PREFIXES = ['/.env', '/.git', '/data/', '/.aistudio/', '/src/server/'];

/**
 * Blocks direct HTTP requests for environment, config, rules, lockfiles, and server source files.
 */
export function blockExposedRepoFilesMiddleware(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  const reqPath = (req.path || '/').toLowerCase();
  // In Vite dev middleware mode, ES module imports of the public client Firebase config
  // arrive with ?import so Vite transforms them into JS; raw JSON fetches remain blocked.
  if (
    !IS_PROD &&
    reqPath === '/firebase-applet-config.json' &&
    typeof req.query?.import !== 'undefined'
  ) {
    next();
    return;
  }
  if (
    BLOCKED_STATIC_PATHS.has(reqPath) ||
    BLOCKED_PATH_PREFIXES.some((prefix) => reqPath.startsWith(prefix)) ||
    reqPath.includes('..')
  ) {
    res.status(404).end();
    return;
  }
  next();
}

/**
 * Sets baseline browser security headers compatible with Google Fonts, Firebase Auth popups,
 * WebGL/Canvas rendering, and embedded iframe hosting.
 */
export function securityHeadersMiddleware(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader(
    'Permissions-Policy',
    'camera=(self), microphone=(), geolocation=(), payment=(), usb=()',
  );
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');

  if (IS_PROD || req.protocol === 'https') {
    res.setHeader(
      'Strict-Transport-Security',
      'max-age=31536000; includeSubDomains',
    );
  }

  const scriptSrc = IS_PROD
    ? "script-src 'self'"
    : "script-src 'self' 'unsafe-inline'";
  const connectSrc = IS_PROD
    ? "connect-src 'self' https://*.googleapis.com https://*.firebaseio.com https://*.cloudfunctions.net https://*.firebaseapp.com wss://*.firebaseio.com"
    : "connect-src 'self' ws://localhost:* http://localhost:* https://*.googleapis.com https://*.firebaseio.com https://*.cloudfunctions.net https://*.firebaseapp.com wss://*.firebaseio.com";

  res.setHeader(
    'Content-Security-Policy',
    [
      "default-src 'self'",
      scriptSrc,
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      "font-src 'self' https://fonts.gstatic.com data:",
      "img-src 'self' data: blob: https:",
      "media-src 'self' data: blob: https:",
      connectSrc,
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
    ].join('; '),
  );

  next();
}

function getAllowedOrigins(req: Request): Set<string> {
  const allowed = new Set<string>();
  const appUrl = (process.env.APP_URL || '').trim();
  if (appUrl && appUrl !== 'MY_APP_URL') {
    try {
      allowed.add(new URL(appUrl).origin);
    } catch {
      // Ignore malformed APP_URL
    }
  }

  const forwardedHost = String(
    req.get('x-forwarded-host') || req.get('host') || '',
  )
    .split(',')[0]
    .trim();
  if (forwardedHost && /^[a-zA-Z0-9.:-]+$/.test(forwardedHost)) {
    const proto = String(req.get('x-forwarded-proto') || req.protocol || 'http')
      .split(',')[0]
      .trim();
    if (proto === 'http' || proto === 'https') {
      allowed.add(`${proto}://${forwardedHost}`);
    }
    allowed.add(`https://${forwardedHost}`);
    allowed.add(`http://${forwardedHost}`);
  }

  if (!IS_PROD) {
    allowed.add('http://localhost:3000');
    allowed.add('http://127.0.0.1:3000');
  }

  return allowed;
}

/**
 * Enforces strict same-origin / allowlisted CORS (zero wildcards) on /api routes.
 */
export function strictApiCorsMiddleware(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  const originHeader = req.get('origin');
  res.setHeader('Vary', 'Origin');

  if (!originHeader) {
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
    return;
  }

  const allowedOrigins = getAllowedOrigins(req);
  if (!allowedOrigins.has(originHeader)) {
    res.status(403).json({ error: 'Cross-origin request blocked.' });
    return;
  }

  res.setHeader('Access-Control-Allow-Origin', originHeader);
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader(
    'Access-Control-Allow-Headers',
    'Content-Type, Authorization, X-Session-Proof',
  );
  res.setHeader('Access-Control-Max-Age', '600');

  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }

  next();
}

interface RateBucket {
  count: number;
  windowStart: number;
}

/**
 * Bounded per-IP sliding-window rate limiter to protect routes from floods & abuse.
 */
export function createIpRateLimiter(opts: {
  maxRequests: number;
  windowMs: number;
  message?: string;
}) {
  const buckets = new Map<string, RateBucket>();
  const MAX_BUCKETS = 10_000;

  return (req: Request, res: Response, next: NextFunction): void => {
    const now = Date.now();
    const rawIp = req.ip || req.socket.remoteAddress || 'unknown';
    const ipKey = String(rawIp).slice(0, 128);

    if (buckets.size >= MAX_BUCKETS) {
      for (const [key, b] of buckets.entries()) {
        if (now - b.windowStart > opts.windowMs) {
          buckets.delete(key);
        }
      }
      if (buckets.size >= MAX_BUCKETS) {
        const oldest = buckets.keys().next().value;
        if (oldest) buckets.delete(oldest);
      }
    }

    const bucket = buckets.get(ipKey);
    if (!bucket || now - bucket.windowStart >= opts.windowMs) {
      buckets.set(ipKey, { count: 1, windowStart: now });
      next();
      return;
    }

    if (bucket.count >= opts.maxRequests) {
      const retryAfter = Math.max(
        1,
        Math.ceil((bucket.windowStart + opts.windowMs - now) / 1000),
      );
      res.setHeader('Retry-After', String(retryAfter));
      res.status(429).json({
        error: opts.message || 'Too many requests. Please slow down and try again.',
      });
      return;
    }

    bucket.count += 1;
    next();
  };
}

/**
 * Constant-time HMAC digest equality check for capability proofs.
 */
export function verifyHmacCapability(
  secret: string,
  payload: string,
  providedSignature: unknown,
): boolean {
  if (typeof providedSignature !== 'string' || !providedSignature) {
    return false;
  }
  const expected = crypto
    .createHmac('sha256', secret)
    .update(payload)
    .digest('hex');
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(providedSignature, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function createHmacCapability(secret: string, payload: string): string {
  return crypto.createHmac('sha256', secret).update(payload).digest('hex');
}

let cachedWebApiKey: string | null | undefined;

function readFirebaseWebApiKey(): string | null {
  if (cachedWebApiKey !== undefined) return cachedWebApiKey;
  try {
    const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (!fs.existsSync(cfgPath)) {
      cachedWebApiKey = null;
      return null;
    }
    const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as {
      apiKey?: string;
    };
    cachedWebApiKey =
      typeof parsed.apiKey === 'string' && parsed.apiKey.length > 10
        ? parsed.apiKey
        : null;
    return cachedWebApiKey;
  } catch {
    cachedWebApiKey = null;
    return null;
  }
}

/**
 * Verifies a Firebase ID token when Authorization: Bearer is supplied, returning its authoritative UID.
 */
export async function verifyFirebaseIdTokenUid(
  authHeader: string | undefined,
): Promise<
  | { provided: false }
  | { provided: true; ok: true; uid: string }
  | { provided: true; ok: false }
> {
  if (!authHeader) return { provided: false };
  if (!authHeader.startsWith('Bearer ')) return { provided: true, ok: false };
  const idToken = authHeader.slice(7).trim();
  if (idToken.length < 32 || idToken.length > 4096) {
    return { provided: true, ok: false };
  }

  const apiKey = readFirebaseWebApiKey();
  if (!apiKey) return { provided: true, ok: false };

  try {
    const res = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      },
    );
    if (!res.ok) return { provided: true, ok: false };
    const data = (await res.json()) as {
      users?: Array<{ localId?: string }>;
    };
    const uid = data.users?.[0]?.localId;
    if (!uid) return { provided: true, ok: false };
    return { provided: true, ok: true, uid };
  } catch {
    return { provided: true, ok: false };
  }
}
