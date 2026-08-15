import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';
import { scheduleVisualIndex } from './imageSearch.service.js';

const prisma = new PrismaClient(prismaClientOptions());

// ------------------------------------------------------------------
// Module 41 (2026-08-12) — Media / Files read posture.
// listMedia is a PUBLIC by-product-id mall gallery
// (GET /catalog/media/:productId has no auth). Post-FORCE an
// unscoped base read returns zero rows and every product page
// empties its media rail.
// ------------------------------------------------------------------
export function productMediaPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'productMedia.public',
    requestId: undefined,
  };
}

// ============================================================
// Session 14 Step 129 — Media Management
// Unlimited images/video/audio/docs/PDFs/manuals + 360°/3D/AR + AI assets
// + AI 360 Capture Assistant (6-position phone capture → background/align/light/stitch)
// Pure helpers for validation + processing status.
// ============================================================

export const ALLOWED_MEDIA_TYPES = ['image', 'video', 'audio', 'doc', 'pdf', 'manual'] as const;
export const ALLOWED_3D_FORMATS = ['glb', 'gltf', 'usdz', 'obj', 'fbx'] as const;
export const CAPTURE_POSITIONS = ['front', 'back', 'left', 'right', 'top', 'bottom', 'front-left', 'front-right', 'rear-left', 'rear-right'] as const;

export function isValidMediaType(type: string): boolean {
  return (ALLOWED_MEDIA_TYPES as readonly string[]).includes(type);
}

export function isValid3DFormat(format: string): boolean {
  return (ALLOWED_3D_FORMATS as readonly string[]).includes(format.toLowerCase());
}

export function isValidCapturePosition(pos: string): boolean {
  return (CAPTURE_POSITIONS as readonly string[]).includes(pos);
}

/** Check if capture session has minimum required positions (front/back/left/right/top/bottom). Pure. */
export function hasMinimumCaptures(captures: Array<{ position: string }>): boolean {
  const required = ['front', 'back', 'left', 'right', 'top', 'bottom'];
  const present = new Set(captures.map(c => c.position));
  return required.every(r => present.has(r));
}

/** Generate optimized web asset names from capture session. Pure. */
export function generatedAssetNames(productId: number): { spin_url: string; thumbnail: string; model_hint: string } {
  return {
    spin_url: `/products/${productId}/360/spin.json`,
    thumbnail: `/products/${productId}/360/thumb.jpg`,
    model_hint: `/products/${productId}/3d/model.glb`,
  };
}

export async function addMedia(vendorId: number, productId: number, input: { url: string; type?: string; alt?: string; isPrimary?: boolean }) {
  // Module 8/phase 3 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('productMedia.service'), async (dbtx) => {
  const prisma = dbtx;

  const product = await prisma.product.findUnique({ where: { id: productId } });
  if (!product || product.vendor_id !== vendorId) throw createError(403, 'FORBIDDEN', 'Not your product');
  const type = input.type ?? 'image';
  if (!isValidMediaType(type)) throw createError(400, 'INVALID_TYPE', `type must be ${ALLOWED_MEDIA_TYPES.join(', ')}`);
  const count = await prisma.productMedia.count({ where: { product_id: productId } });
  const isPrimary = input.isPrimary ?? count === 0;
  const created = await prisma.productMedia.create({
    data: withTenantId({
      product_id: productId,
      url: input.url,
      type,
      alt: input.alt,
      position: count,
      is_primary: isPrimary,
    }),
  });
  // Module 3 (§18) — primary cover images feed the visual-search index
  // (post-commit, best-effort).
  if (type === 'image' && isPrimary) scheduleVisualIndex(productId, [input.url]);
  return created;
  });}

export async function listMedia(productId: number) {
  // Module 41 — public by-product-id mall gallery (any tenant's product media must show).
  return withTenantContext(productMediaPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.productMedia.findMany({ where: { product_id: productId }, orderBy: { position: 'asc' } });
  });
}

export async function add360Images(vendorId: number, productId: number, images: Array<{ url: string; position: number }>) {
  // Module 8/phase 3 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('productMedia.service'), async (dbtx) => {
  const prisma = dbtx;

  const product = await prisma.product.findUnique({ where: { id: productId } });
  if (!product || product.vendor_id !== vendorId) throw createError(403, 'FORBIDDEN', 'Not your product');
  const created = [];
  for (const img of images) {
    created.push(await prisma.product360Image.create({ data: withTenantId({ product_id: productId, url: img.url, position: img.position }) }));
  }
  return created;
  });}

export async function add3DModel(vendorId: number, productId: number, input: { url: string; format?: string }) {
  // Module 8/phase 3 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('productMedia.service'), async (dbtx) => {
  const prisma = dbtx;

  const product = await prisma.product.findUnique({ where: { id: productId } });
  if (!product || product.vendor_id !== vendorId) throw createError(403, 'FORBIDDEN', 'Not your product');
  const fmt = (input.format ?? 'glb').toLowerCase();
  if (!isValid3DFormat(fmt)) throw createError(400, 'INVALID_FORMAT', `format must be ${ALLOWED_3D_FORMATS.join(', ')}`);
  return prisma.product3DModel.create({ data: withTenantId({ product_id: productId, url: input.url, format: fmt }) });
  });}

export async function createCaptureSession(vendorId: number, productId: number) {
  // Module 8/phase 3 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('productMedia.service'), async (dbtx) => {
  const prisma = dbtx;

  const product = await prisma.product.findUnique({ where: { id: productId } });
  if (!product || product.vendor_id !== vendorId) throw createError(403, 'FORBIDDEN', 'Not your product');
  return prisma.product360CaptureSession.create({
    data: withTenantId({ product_id: productId, status: 'PENDING', captures: [] }),
  });
  });}

export async function addCaptureFrame(vendorId: number, productId: number, sessionId: number, frame: { position: string; url: string }) {
  // Module 8/phase 3 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('productMedia.service'), async (dbtx) => {
  const prisma = dbtx;

  const product = await prisma.product.findUnique({ where: { id: productId } });
  if (!product || product.vendor_id !== vendorId) throw createError(403, 'FORBIDDEN', 'Not your product');
  if (!isValidCapturePosition(frame.position)) throw createError(400, 'INVALID_POSITION', `position must be ${CAPTURE_POSITIONS.join(', ')}`);
  const session = await prisma.product360CaptureSession.findUnique({ where: { id: sessionId } });
  if (!session || session.product_id !== productId) throw createError(404, 'NOT_FOUND', 'Capture session not found');
  const captures = (session.captures as Array<{ position: string; url: string }>) ?? [];
  captures.push(frame);
  const hasMin = hasMinimumCaptures(captures);
  return prisma.product360CaptureSession.update({
    where: { id: sessionId },
    data: {
      captures: captures as any,
      status: hasMin ? 'PROCESSING' : 'PENDING',
      generated_assets: hasMin ? (generatedAssetNames(productId) as any) : undefined,
    },
  });
  });}

export async function completeCaptureSession(vendorId: number, productId: number, sessionId: number) {
  // Module 8/phase 3 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('productMedia.service'), async (dbtx) => {
  const prisma = dbtx;

  const product = await prisma.product.findUnique({ where: { id: productId } });
  if (!product || product.vendor_id !== vendorId) throw createError(403, 'FORBIDDEN', 'Not your product');
  return prisma.product360CaptureSession.update({
    where: { id: sessionId },
    data: { status: 'COMPLETED' },
  });
  });}
