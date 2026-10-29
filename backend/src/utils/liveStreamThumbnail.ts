import { normalizeImageReference } from './imageReference.js';

// ============================================================
// Live stream card thumbnail.
//
// Every storefront live section (marketplace "Live Now", enterprise, B2B,
// Christmas) renders `stream.thumbnail_url`, but `live_streams` has no
// thumbnail column and the API never returned one — so real live vendors
// were always shown with a generic placeholder (or a hotlinked stock photo
// that failed to load). The thumbnail is derived from the vendor's own
// published imagery instead, in order of how well it represents the stream:
//
//   1. the vendor's storefront cover image (landscape brand artwork);
//   2. the first photo of a product featured in the stream;
//   3. the vendor's logo.
//
// Every candidate goes through the shared image-reference normaliser, so a
// malformed or unsafe value is skipped rather than shipped to the client.
// ============================================================

interface ThumbnailVendorProfile {
  cover_image_url?: string | null;
  logo_url?: string | null;
}

interface ThumbnailProduct {
  images?: unknown;
}

export interface LiveStreamThumbnailSource {
  vendor?: { vendor_profile?: ThumbnailVendorProfile | null } | null;
  products?: Array<{ product?: ThumbnailProduct | null } | null> | null;
}

/** All image candidates from a product's `images` JSON, in stored order. */
export function productImageCandidates(images: unknown): unknown[] {
  const list = Array.isArray(images)
    ? images
    : images && typeof images === 'object' && Array.isArray((images as { images?: unknown }).images)
      ? (images as { images: unknown[] }).images
      : [];
  return list.map((entry) => (
    entry && typeof entry === 'object' && 'url' in (entry as Record<string, unknown>)
      ? (entry as Record<string, unknown>).url
      : entry
  ));
}

export function liveStreamThumbnail(stream: LiveStreamThumbnailSource): string | null {
  const profile = stream.vendor?.vendor_profile ?? null;
  const productImages = (stream.products ?? []).flatMap((item) => productImageCandidates(item?.product?.images));
  for (const candidate of [profile?.cover_image_url, ...productImages, profile?.logo_url]) {
    const normalized = normalizeImageReference(candidate);
    if (normalized) return normalized;
  }
  return null;
}

/** Returns the stream with a derived `thumbnail_url` (null when none exists). */
export function withLiveStreamThumbnail<T extends LiveStreamThumbnailSource>(stream: T): T & { thumbnail_url: string | null } {
  return { ...stream, thumbnail_url: liveStreamThumbnail(stream) };
}
