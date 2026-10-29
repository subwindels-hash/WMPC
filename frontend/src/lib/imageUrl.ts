// ============================================================
// Image source normalisation for rendering.
//
// Mirrors backend/src/utils/imageReference.ts. Stored image references are
// either root-relative platform paths (`/uploads/...` written by the upload
// endpoints, `/images/...` artwork shipped in /public) or absolute http(s)
// URLs. API payloads and older records can still carry junk — "", "null",
// "uploads/x.jpg" without its slash, protocol-relative URLs, unsafe schemes —
// so values are normalised before rendering: a bad value becomes a deliberate
// fallback instead of a broken-image icon or a next/image render error.
// ============================================================

const MAX_IMAGE_SRC_LENGTH = 2048;

/**
 * Local placeholders (served from /public, never a third-party host) used as
 * SmartImage `fallbackSrc` when an image is missing, invalid or fails.
 */
export const IMAGE_FALLBACKS = {
  /** Event card / event page cover. */
  eventCover: '/images/fallbacks/event-cover.svg',
  /** Live vendor card thumbnail — the established marketplace placeholder. */
  liveThumbnail: '/images/marketplace-fallback.png',
} as const;

/** Normalised, render-safe image src — or null when missing/invalid/unsafe. */
export function normalizeImageSrc(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const raw = value.trim();
  if (!raw || raw.length > MAX_IMAGE_SRC_LENGTH) return null;
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f\\]/.test(raw)) return null;
  if (/^(null|undefined|none|n\/a)$/i.test(raw)) return null;
  // In-browser previews and inline graphics (upload previews, QR codes).
  if (raw.startsWith('blob:')) return raw;
  if (raw.startsWith('data:')) return /^data:image\/[a-z0-9.+-]+[;,]/i.test(raw) ? raw : null;
  // Protocol-relative URLs inherit the page scheme; pin them to https.
  if (raw.startsWith('//')) return normalizeAbsolute(`https:${raw}`);
  if (raw.startsWith('/')) return raw.replace(/ /g, '%20');
  // Platform paths saved without their leading slash ("uploads/a.jpg").
  if (/^(uploads|images)\//.test(raw)) return `/${raw}`.replace(/ /g, '%20');
  return normalizeAbsolute(raw);
}

function normalizeAbsolute(value: string): string | null {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  if ((url.protocol !== 'https:' && url.protocol !== 'http:') || !url.hostname) return null;
  if (url.username || url.password) return null;
  return url.toString();
}

export function isLocalImageUri(src: string): boolean {
  return src.startsWith('blob:') || src.startsWith('data:');
}

export function isRemoteImageSrc(src: string): boolean {
  return /^https?:\/\//i.test(src);
}

/**
 * Whether next/image's optimizer may serve this (normalised) src. Mirrors
 * `images.remotePatterns` in next.config.mjs — https on any host, http only
 * on localhost — because next/image throws during render for an
 * unconfigured host. Keep the two in sync.
 */
export function canOptimizeImageSrc(src: string): boolean {
  if (isLocalImageUri(src)) return false;
  if (src.startsWith('/')) return !/\.svg(?:[?#]|$)/i.test(src);
  try {
    const url = new URL(src);
    return url.protocol === 'https:' || (url.protocol === 'http:' && url.hostname === 'localhost');
  } catch {
    return false;
  }
}

/** Up to two initials for a vendor/brand placeholder avatar. */
export function nameInitials(name: string | null | undefined, fallback = 'W'): string {
  const initials = String(name ?? '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => Array.from(part)[0] ?? '')
    .slice(0, 2)
    .join('')
    .toUpperCase();
  return initials || fallback;
}
