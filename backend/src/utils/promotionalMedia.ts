import path from 'node:path';

// ============================================================
// Media validation for the mixed-media promotional carousel.
//
// The carousel uses the existing `/builder/media` upload + storage
// systems. That endpoint accepts other builder asset types; when an
// upload is assigned to the carousel folder we apply this narrower
// allow-list. The browser MIME is never trusted by itself: it must
// agree with exactly one permitted filename extension.
// ============================================================

export const PROMOTIONAL_MEDIA_FOLDER = 'promotional-carousel';
export const MAX_PROMOTIONAL_MEDIA_BYTES = 10 * 1024 * 1024;

export type PromotionalMediaKind = 'image' | 'video' | 'captions';

export interface PromotionalMediaRule {
  kind: PromotionalMediaKind;
  mime: string;
  extensions: readonly string[];
}

export const PROMOTIONAL_MEDIA_RULES: readonly PromotionalMediaRule[] = [
  { kind: 'image', mime: 'image/jpeg', extensions: ['.jpg', '.jpeg'] },
  { kind: 'image', mime: 'image/png', extensions: ['.png'] },
  { kind: 'image', mime: 'image/webp', extensions: ['.webp'] },
  { kind: 'video', mime: 'video/mp4', extensions: ['.mp4', '.m4v'] },
  { kind: 'video', mime: 'video/webm', extensions: ['.webm'] },
  { kind: 'captions', mime: 'text/vtt', extensions: ['.vtt'] },
] as const;

export interface UploadedMediaLike {
  originalname?: string;
  mimetype?: string;
  size?: number;
}

/**
 * Strict MIME + extension + size validation. Called after multer has
 * already generated a safe storage filename, so `originalname` is only
 * used to reject mismatched or executable-looking uploads.
 */
export function validatePromotionalMediaUpload(file: UploadedMediaLike | undefined): PromotionalMediaRule {
  if (!file) throw new Error('A media file is required');
  const mime = String(file.mimetype ?? '').trim().toLowerCase();
  const originalname = String(file.originalname ?? '').trim().toLowerCase();
  const extension = path.extname(originalname);
  const rule = PROMOTIONAL_MEDIA_RULES.find((candidate) => (
    candidate.mime === mime && candidate.extensions.includes(extension)
  ));
  if (!rule) {
    throw new Error('Carousel media must be JPEG/PNG/WebP images, MP4/WebM video, or a WebVTT caption file');
  }
  const size = Number(file.size ?? 0);
  if (!Number.isFinite(size) || size <= 0 || size > MAX_PROMOTIONAL_MEDIA_BYTES) {
    throw new Error(`Carousel media must be between 1 byte and ${Math.round(MAX_PROMOTIONAL_MEDIA_BYTES / (1024 * 1024))} MB`);
  }
  return rule;
}

/**
 * Parse a single HTTP byte range for private S3 video streaming.
 * Returns null for absent/malformed ranges (the caller then streams 200).
 */
export function parseByteRange(
  header: string | undefined | null,
  totalBytes?: number,
): { start: number; end: number } | null {
  if (!header || !/^bytes=\d*-\d*$/.test(header.trim())) return null;
  const raw = header.trim().slice('bytes='.length);
  const [startRaw, endRaw] = raw.split('-', 2);
  const max = Number.isFinite(totalBytes) && Number(totalBytes) > 0 ? Number(totalBytes) - 1 : undefined;

  if (!startRaw) {
    const suffixLength = Number(endRaw);
    if (!Number.isFinite(suffixLength) || suffixLength <= 0 || max === undefined) return null;
    return { start: Math.max(0, max - Math.min(suffixLength, max + 1) + 1), end: max };
  }

  const start = Number(startRaw);
  if (!Number.isFinite(start) || start < 0) return null;
  const requestedEnd = endRaw ? Number(endRaw) : (max ?? Number.MAX_SAFE_INTEGER);
  if (!Number.isFinite(requestedEnd) || requestedEnd < start) return null;
  const end = max === undefined ? requestedEnd : Math.min(requestedEnd, max);
  if (end < start || (max !== undefined && start > max)) return null;
  return { start, end };
}
