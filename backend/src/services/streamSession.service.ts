import { PrismaClient } from '@prisma/client';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';

const prisma = new PrismaClient();

// ============================================================
// Session 14 Step 129 — Streaming Products (deep)
// Video/audio/live streaming, replay access, DRM, adaptive streaming, playback tracking
// Reuses existing vendor live-streaming infra (Step 20) instead of second streaming stack;
// DRM/watermarking reuses Step 129 existing watermarking capability.
// ============================================================

export function computeWatchPct(positionSec: number, durationSec?: number | null): number {
  if (!durationSec || durationSec === 0) return 0;
  return Math.min(100, Math.round((positionSec / durationSec) * 100));
}

export async function createStreamSession(vendorId: number, productId: number, input: { title?: string; scheduledAt?: string; replayUrl?: string; drmEnabled?: boolean }) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('streamSession.service'), async (dbtx) => {
  const prisma = dbtx;

  const product = await prisma.product.findUnique({ where: { id: productId } });
  if (!product || product.vendor_id !== vendorId) throw createError(403, 'FORBIDDEN', 'Not your product');
  if (product.product_type !== 'STREAM') throw createError(400, 'TYPE_MISMATCH', 'Product must be STREAM type');
  return prisma.streamSession.create({
    data: withTenantId({
      product_id: productId,
      title: input.title,
      scheduled_at: input.scheduledAt ? new Date(input.scheduledAt) : undefined,
      replay_url: input.replayUrl,
      drm_enabled: input.drmEnabled ?? false,
    }),
  });
  });}

export async function listSessions(productId: number) {
  return prisma.streamSession.findMany({ where: { product_id: productId }, orderBy: { scheduled_at: 'asc' } });
}

export async function trackPlayback(productId: number, userId: number, input: { sessionId?: number; eventType: string; positionSec: number; durationSec?: number }) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('streamSession.service'), async (dbtx) => {
  const prisma = dbtx;

  const validTypes = ['start', 'pause', 'resume', 'seek', 'complete', 'buffer'];
  if (!validTypes.includes(input.eventType)) throw createError(400, 'INVALID_TYPE', `event_type must be ${validTypes.join(', ')}`);
  return prisma.playbackEvent.create({
    data: withTenantId({
      product_id: productId,
      user_id: userId,
      session_id: input.sessionId,
      event_type: input.eventType,
      position_sec: input.positionSec,
      duration_sec: input.durationSec,
    }),
  });
  });}

export async function playbackSummary(productId: number, userId: number) {
  const events = await prisma.playbackEvent.findMany({ where: { product_id: productId, user_id: userId }, orderBy: { created_at: 'asc' } });
  if (events.length === 0) return { total_events: 0, watch_pct: 0, last_position: 0 };
  const last = events[events.length - 1];
  const maxPos = Math.max(...events.map(e => e.position_sec));
  const duration = events.find(e => e.duration_sec)?.duration_sec ?? last.duration_sec ?? null;
  return {
    total_events: events.length,
    watch_pct: computeWatchPct(maxPos, duration),
    last_position: last.position_sec,
    is_completed: events.some(e => e.event_type === 'complete'),
  };
}
