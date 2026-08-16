import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { PrismaClient, Prisma } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { createError } from '../middleware/errorHandler.js';

const prisma = new PrismaClient(prismaClientOptions());

// ============================================================
// Session 20 Step 189 — Edge Computing & Offline Platform
// Offline-first mobile apps, offline POS mode, edge sync, local caching,
// conflict resolution, background sync, remote-branch support, local AI
// inference where supported, bandwidth optimization, intelligent sync
// policies. POS reuses Step 126/omnichannel channels — no second POS core.
// ============================================================

// ------------------------------------------------------------------
// Module 44 (2026-08-12) — Omnichannel / POS edge read posture.
// listDevices / listQueue are AUTH admin consoles (GET /edge/devices,
// GET /edge/queue) — not user-filtered. POS reuses omnichannel
// channels; these lists must span tenants post-FORCE.
// ------------------------------------------------------------------
export function edgeOfflinePlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'edgeOffline.admin',
    requestId: undefined,
  };
}

export const SYNC_MODES = ['HYBRID','PUSH','PULL','MANUAL'] as const;

export function syncStrategy(device: { status: string; sync_mode: string }, queueDepth: number): { strategy: 'IMMEDIATE' | 'BATCH' | 'DEFERRED'; reason: string } {
  if (device.status !== 'ONLINE') return { strategy: 'DEFERRED', reason: 'device offline — queue locally' };
  if (device.sync_mode === 'PUSH' || device.sync_mode === 'HYBRID') {
    if (queueDepth > 100) return { strategy: 'BATCH', reason: `queue depth ${queueDepth} — batch sync` };
    return { strategy: 'IMMEDIATE', reason: 'online + push — sync immediately' };
  }
  if (device.sync_mode === 'PULL') return { strategy: 'BATCH', reason: 'pull mode — sync on schedule' };
  return { strategy: 'DEFERRED', reason: 'manual mode — operator-initiated' };
}

export function conflictResolution(local: Record<string, unknown>, remote: Record<string, unknown>, policy: 'LOCAL_WINS' | 'REMOTE_WINS' | 'MERGE' | 'MANUAL'): { resolution: string; payload: Record<string, unknown>; needsManual: boolean } {
  if (policy === 'LOCAL_WINS') return { resolution: 'LOCAL_WINS', payload: local, needsManual: false };
  if (policy === 'REMOTE_WINS') return { resolution: 'REMOTE_WINS', payload: remote, needsManual: false };
  if (policy === 'MERGE') return { resolution: 'MERGED', payload: { ...remote, ...local }, needsManual: false };
  return { resolution: 'MANUAL', payload: {}, needsManual: true };
}

export function queueBackoff(retries: number, baseMs = 1000, maxMs = 60000): number {
  return Math.min(maxMs, baseMs * Math.pow(2, retries));
}

export function bandwidthOptimization(payloadSizeBytes: number, connection: 'WIFI' | '4G' | '3G' | '2G'): { compress: boolean; delayMs: number; reason: string } {
  if (connection === 'WIFI') return { compress: payloadSizeBytes > 5_000_000, delayMs: 0, reason: 'wifi — minimal delay' };
  if (connection === '4G') return { compress: payloadSizeBytes > 2_000_000, delayMs: 500, reason: '4G — compress large payloads' };
  if (connection === '3G') return { compress: true, delayMs: 2000, reason: '3G — compress + defer' };
  return { compress: true, delayMs: 10000, reason: '2G — compress + heavy deferral' };
}

export function cacheFreshness(updatedAt: Date, maxAgeSec: number, now = new Date()): { fresh: boolean; ageSec: number } {
  const ageSec = Math.round((now.getTime() - new Date(updatedAt).getTime()) / 1000);
  return { fresh: ageSec <= maxAgeSec, ageSec };
}

// ---- Prisma wrappers ----

export async function registerDevice(name: string, deviceType: string, location?: string, syncMode = 'HYBRID') {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('edgeOffline.service'), async (dbtx) => {
  const prisma = dbtx;

  if (!SYNC_MODES.includes(syncMode as any)) throw createError(400, 'INVALID_SYNC_MODE', `sync_mode must be one of ${SYNC_MODES.join(', ')}`);
  return prisma.edgeDevice.create({ data: withTenantId({ name, device_type: deviceType, location, sync_mode: syncMode }) });
  });}

export async function listDevices(deviceType?: string, status?: string) {
  // Module 44 — AUTH admin POS/edge device catalog (spans tenants).
  return withTenantContext(edgeOfflinePlatformContext(), async (dbtx) => {
  const prisma = dbtx;
  return prisma.edgeDevice.findMany({ where: { ...(deviceType ? { device_type: deviceType } : {}), ...(status ? { status } : {}) }, orderBy: { created_at: 'desc' } });
  });
}

export async function upsertCache(deviceId: number, entityType: string, entityId: number, data: Record<string, unknown>, version = 1, expiresAt?: Date) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('edgeOffline.service'), async (dbtx) => {
  const prisma = dbtx;

  const existing = await prisma.edgeCache.findUnique({ where: { device_id_entity_type_entity_id: { device_id: deviceId, entity_type: entityType, entity_id: entityId } } });
  if (existing) return prisma.edgeCache.update({ where: { id: existing.id }, data: { data: data as Prisma.InputJsonValue, version, expires_at: expiresAt } });
  return prisma.edgeCache.create({ data: withTenantId({ device_id: deviceId, entity_type: entityType, entity_id: entityId, data: data as Prisma.InputJsonValue, version, expires_at: expiresAt }) });
  });}

export async function enqueueOperation(deviceId: number, operation: string, payload: Record<string, unknown>) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('edgeOffline.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.offlineQueue.create({ data: withTenantId({ device_id: deviceId, operation, payload: payload as Prisma.InputJsonValue }) });
  });}

export async function listQueue(deviceId?: number, status?: string) {
  // Module 44 — AUTH admin offline-queue console (spans tenants).
  return withTenantContext(edgeOfflinePlatformContext(), async (dbtx) => {
  const prisma = dbtx;
  return prisma.offlineQueue.findMany({ where: { ...(deviceId ? { device_id: deviceId } : {}), ...(status ? { status } : {}) }, orderBy: { created_at: 'asc' }, take: 100 });
  });
}

export async function markSynced(queueId: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('edgeOffline.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.offlineQueue.update({ where: { id: queueId }, data: { status: 'DONE', synced_at: new Date() } });
  });}

export async function openConflict(queueId: number, entityType: string, entityId: number, localPayload: Record<string, unknown>, remotePayload: Record<string, unknown>) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('edgeOffline.service'), async (dbtx) => {
  const prisma = dbtx;

  await prisma.offlineQueue.update({ where: { id: queueId }, data: { status: 'CONFLICT' } });
  return prisma.syncConflict.create({ data: withTenantId({ queue_id: queueId, entity_type: entityType, entity_id: entityId, local_payload: localPayload as Prisma.InputJsonValue, remote_payload: remotePayload as Prisma.InputJsonValue }) });
  });}

export async function resolveConflict(conflictId: number, resolution: string, payload?: Record<string, unknown>) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('edgeOffline.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.syncConflict.update({ where: { id: conflictId }, data: { resolution, status: 'RESOLVED', resolved_at: new Date(), ...(payload ? { local_payload: payload as Prisma.InputJsonValue } : {}) } });
  });}
