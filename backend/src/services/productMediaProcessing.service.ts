/**
 * Product image pipeline (Product Management Engine §2/§13):
 * magic-byte verification (reuses upload.middleware), malware-scanned storage
 * (local/S3 via storePublicBuffer), WebP responsive variants, SHA-256
 * duplicate detection and dimension extraction — all with the already
 * installed `sharp`. AVIF is emitted as the large variant when the sharp
 * build supports it; failures fall back to WebP (never faked).
 */
import crypto from 'crypto';
import sharp from 'sharp';
import { createError } from '../middleware/errorHandler.js';
import { verifyImageBuffer, storePublicBuffer } from '../middleware/upload.middleware.js';
import { env } from '../config/env.js';

export interface ProcessedImage {
  url: string;
  variants: { thumb: string; medium: string; large: string; avif?: string };
  contentHash: string;
  width: number;
  height: number;
  sizeBytes: number;
}

export async function processProductImage(buffer: Buffer, declaredMime: string): Promise<ProcessedImage> {
  await verifyImageBuffer(buffer, declaredMime);
  const contentHash = crypto.createHash('sha256').update(buffer).digest('hex');
  const meta = await sharp(buffer).metadata();
  const width = meta.width ?? 0;
  const height = meta.height ?? 0;

  const variant = async (maxEdge: number, format: 'webp' | 'avif') => {
    const resized = sharp(buffer)
      .rotate()
      .resize(maxEdge, maxEdge, { fit: 'inside', withoutEnlargement: true });
    const encoded = format === 'webp'
      ? resized.webp({ quality: 82 })
      : resized.avif({ quality: 60 });
    const out = await encoded.toBuffer();
    return storePublicBuffer(out, format === 'webp' ? '.webp' : '.avif', format === 'webp' ? 'image/webp' : 'image/avif');
  };

  const [thumb, medium, large] = await Promise.all([variant(320, 'webp'), variant(768, 'webp'), variant(1280, 'webp')]);
  let avif: string | undefined;
  try { avif = await variant(1280, 'avif'); } catch { avif = undefined; }

  return {
    url: large,
    variants: { thumb, medium, large, ...(avif ? { avif } : {}) },
    contentHash, width, height, sizeBytes: buffer.length,
  };
}

/** Server-side crop/reposition (normalized 0–1 region of the source image). */
export async function cropProductImage(buffer: Buffer, declaredMime: string, region: { x: number; y: number; width: number; height: number }) {
  await verifyImageBuffer(buffer, declaredMime);
  const meta = await sharp(buffer).metadata();
  const W = meta.width ?? 0; const H = meta.height ?? 0;
  if (!W || !H) throw createError(422, 'IMAGE_UNREADABLE', 'The image could not be read.');
  const left = Math.max(0, Math.min(W - 1, Math.round(region.x * W)));
  const top = Math.max(0, Math.min(H - 1, Math.round(region.y * H)));
  const width = Math.max(1, Math.min(W - left, Math.round(region.width * W)));
  const height = Math.max(1, Math.min(H - top, Math.round(region.height * H)));
  const cropped = await sharp(buffer).rotate().extract({ left, top, width, height }).toBuffer();
  return processProductImage(cropped, 'image/png');
}

/**
 * Background removal is ONLY offered when an operator configures a real
 * provider (BG_REMOVAL_API_URL/KEY). There is no local fake.
 */
export function backgroundRemovalConfigured(): boolean {
  return Boolean(env.BG_REMOVAL_API_URL && env.BG_REMOVAL_API_KEY);
}

export async function removeBackground(buffer: Buffer, declaredMime: string) {
  if (!backgroundRemovalConfigured()) {
    throw createError(503, 'BG_REMOVAL_NOT_CONFIGURED', 'Background removal is not configured on this marketplace yet. Ask your administrator to connect an image service (BG_REMOVAL_API_URL).');
  }
  await verifyImageBuffer(buffer, declaredMime);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30_000);
  try {
    const form = new FormData();
    form.append('image_file', new Blob([new Uint8Array(buffer)], { type: declaredMime }), 'product-image');
    const res = await fetch(env.BG_REMOVAL_API_URL!, {
      method: 'POST', signal: controller.signal,
      headers: { 'X-Api-Key': env.BG_REMOVAL_API_KEY! },
      body: form,
    });
    if (!res.ok) throw createError(502, 'BG_REMOVAL_FAILED', `Background-removal provider responded ${res.status}`);
    const out = Buffer.from(await res.arrayBuffer());
    return processProductImage(out, 'image/png');
  } finally { clearTimeout(timer); }
}
