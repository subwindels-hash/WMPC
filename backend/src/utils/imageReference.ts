import { z } from 'zod';

// ============================================================
// Stored image references — event covers, vendor logos/covers, avatars.
//
// The platform stores two kinds of image reference:
//   * root-relative paths it serves itself: `/uploads/<file>`, written by
//     every upload endpoint (blog, product, builder, chat, event covers), and
//     `/images/...`, static artwork shipped with the web app;
//   * absolute http(s) URLs on an external host or CDN.
//
// Event covers and vendor profile images used to be validated with
// `z.string().url()`, which rejects the platform's own `/uploads/...` paths.
// The only thing those records could hold was a hotlink to a third-party
// host — which is exactly how the seeded "Lagos Fashion Week Live" cover
// broke: the stock-photo host became unreachable and every card rendered a
// broken image. This module normalises both forms the same way everywhere
// and rejects anything that is not safe to place in an <img src>.
// ============================================================

export const IMAGE_REFERENCE_MAX_LENGTH = 2048;

/** Root-relative prefixes that resolve to publicly served platform images. */
export const PLATFORM_IMAGE_PREFIXES = ['/uploads/', '/images/'] as const;

const INVALID_IMAGE_REFERENCE_MESSAGE =
  'Use an uploaded image (/uploads/…), a platform image (/images/…) or an absolute https:// image URL';

/**
 * Normalise a stored/submitted image reference, or return null when it is
 * missing, malformed or unsafe.
 *
 *   " /uploads/a.jpg "        → "/uploads/a.jpg"
 *   "uploads/a.jpg"           → "/uploads/a.jpg"      (saved without the slash)
 *   "//cdn.example/a.jpg"     → "https://cdn.example/a.jpg"
 *   "https://cdn.example/a b" → "https://cdn.example/a%20b"
 *   "javascript:…", "data:…", "file:…", "/api/x", "/uploads/../.env" → null
 */
export function normalizeImageReference(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const raw = value.trim();
  if (!raw || raw.length > IMAGE_REFERENCE_MAX_LENGTH) return null;
  // Control characters and backslashes are never legitimate in an image URL
  // and are a classic way to smuggle an alternative parse (`/\evil.example`).
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f\\]/.test(raw)) return null;

  // Protocol-relative URLs inherit the page scheme; pin them to https.
  if (raw.startsWith('//')) return normalizeAbsolute(`https:${raw}`);
  if (raw.startsWith('/')) return normalizePlatformPath(raw);
  // Platform paths saved without their leading slash ("uploads/a.jpg").
  if (/^(uploads|images)\//.test(raw)) return normalizePlatformPath(`/${raw}`);
  return normalizeAbsolute(raw);
}

export interface ImageReferenceBaseUrls {
  /** Public origin that serves the API's uploaded media (`/uploads/...`). */
  publicBaseUrl: string;
  /** Storefront origin that serves app assets (`/images/...`). */
  frontendBaseUrl: string;
}

/**
 * Resolve a stored image reference to an absolute URL for server-side fetching.
 * Platform uploads and static artwork are relative in the catalogue, so a
 * direct `fetch('/uploads/...')` fails in Node. Absolute HTTP(S) references
 * remain unchanged; unsafe/malformed paths are rejected by the shared
 * normaliser before they can be fetched.
 */
export function resolveImageReference(value: unknown, bases: ImageReferenceBaseUrls): string | null {
  const normalized = normalizeImageReference(value);
  if (!normalized) return null;
  if (normalized.startsWith('http://') || normalized.startsWith('https://')) return normalized;

  const base = normalized.startsWith('/uploads/') ? bases.publicBaseUrl : bases.frontendBaseUrl;
  try {
    const baseUrl = new URL(base);
    if ((baseUrl.protocol !== 'https:' && baseUrl.protocol !== 'http:') || !baseUrl.hostname || baseUrl.username || baseUrl.password) {
      return null;
    }
    return new URL(normalized, baseUrl).toString();
  } catch {
    return null;
  }
}

function normalizePlatformPath(path: string): string | null {
  const collapsed = path.replace(/\/{2,}/g, '/');
  let decoded: string;
  try {
    decoded = decodeURI(collapsed);
  } catch {
    return null; // malformed percent-encoding
  }
  if (decoded.split('/').some((segment) => segment === '..' || segment === '.')) return null;
  if (!PLATFORM_IMAGE_PREFIXES.some((prefix) => collapsed.startsWith(prefix))) return null;
  if (collapsed.length <= collapsed.indexOf('/', 1) + 1) return null; // bare "/uploads/"
  return collapsed.replace(/ /g, '%20');
}

function normalizeAbsolute(value: string): string | null {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  if (!url.hostname) return null;
  // Credentials in an image URL leak to every viewer and to the optimizer.
  if (url.username || url.password) return null;
  const normalized = url.toString();
  return normalized.length <= IMAGE_REFERENCE_MAX_LENGTH ? normalized : null;
}

/** Required image reference: normalised, or a validation issue. */
export const imageReferenceSchema = z
  .string()
  .max(IMAGE_REFERENCE_MAX_LENGTH)
  .transform((value, ctx) => {
    const normalized = normalizeImageReference(value);
    if (!normalized) {
      ctx.addIssue({ code: 'custom', message: INVALID_IMAGE_REFERENCE_MESSAGE });
      return z.NEVER;
    }
    return normalized;
  });

/**
 * Optional image reference for create/update payloads. Omitted stays
 * `undefined` (field untouched); `null`, an empty or whitespace-only string
 * clears the image. The outer `.optional()` keeps the key optional (an absent
 * key never reaches the preprocess step).
 */
export const optionalImageReferenceSchema = z
  .preprocess(
    (value) => (typeof value === 'string' && value.trim() === '' ? null : value),
    imageReferenceSchema.nullable(),
  )
  .optional();
