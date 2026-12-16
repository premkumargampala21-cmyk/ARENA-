const CONTROL_CHAR_REGEX = /[\u0000-\u001F\u007F<>`]/g;
const SAFE_DATA_IMAGE_REGEX =
  /^data:image\/(?:png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i;
const SAFE_LOCAL_ASSET_REGEX = /^\/src\/assets\/[a-zA-Z0-9_./-]+$/;

/**
 * Strips control characters, HTML delimiters, and collapses excessive whitespace
 * for player-entered form strings before storage or rendering.
 */
export function sanitizeTextInput(raw: unknown, maxLen = 60): string {
  if (typeof raw !== 'string') return '';
  const cleaned = raw
    .replace(CONTROL_CHAR_REGEX, '')
    .trim()
    .replace(/\s+/g, ' ');
  return cleaned.slice(0, Math.max(0, maxLen));
}

/**
 * Accepts strictly valid HTTPS URLs under maxLen characters; rejects javascript:,
 * data:, vbscript:, http:, or malformed URIs.
 */
export function sanitizeHttpsUrl(raw: unknown, maxLen = 500): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > maxLen || /\s/.test(trimmed)) {
    return '';
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') {
      return '';
    }
    const normalized = parsed.toString();
    return normalized.length <= maxLen ? normalized : '';
  } catch {
    return '';
  }
}

/**
 * Validates dynamic <img> src values: allows HTTPS URLs, safe raster data URLs
 * (PNG/JPEG/WebP — explicitly blocking SVG data URLs), or vetted /src/assets/ paths.
 */
export function sanitizeSafeImageSrc(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const https = sanitizeHttpsUrl(trimmed, 1024);
  if (https) return https;

  if (
    SAFE_LOCAL_ASSET_REGEX.test(trimmed) &&
    !trimmed.includes('..')
  ) {
    return trimmed;
  }

  if (trimmed.length <= 450_000 && SAFE_DATA_IMAGE_REGEX.test(trimmed)) {
    return trimmed;
  }

  return null;
}
