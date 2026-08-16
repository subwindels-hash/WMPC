import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';

const prisma = new PrismaClient(prismaClientOptions());

// ============================================================
// Session 15 Step 140 — Omnichannel Commerce Platform
// Facebook/Instagram/TikTok Shop, WhatsApp Business, POS, mobile/web, marketplace APIs, social/live/QR commerce — centralized inventory, pricing, order sync, customer mgmt, analytics across channels.
// ============================================================

// ------------------------------------------------------------------
// Module 44 (2026-08-12) — Omnichannel read posture.
// listChannels / listChannelOrders are AUTH admin consoles
// (GET /omnichannel/channels, GET /omnichannel/orders). Channel
// names are globally unique, so the catalog spans tenants —
// constructed directly (ambient ALS always wins inside
// getServiceContext).
// ------------------------------------------------------------------
export function omnichannelPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'omnichannel.admin',
    requestId: undefined,
  };
}

export const CHANNEL_TYPES = ['facebook', 'instagram', 'tiktok', 'whatsapp', 'pos', 'mobile', 'web', 'api', 'social', 'live', 'qr'] as const;

export function isValidChannelType(type: string): boolean {
  return (CHANNEL_TYPES as readonly string[]).includes(type);
}

export function channelSyncStatus(lastSyncAt: Date | null, thresholdMinutes = 60): 'SYNCED' | 'STALE' | 'NEVER' {
  if (!lastSyncAt) return 'NEVER';
  const diff = Date.now() - new Date(lastSyncAt).getTime();
  return diff < thresholdMinutes * 60_000 ? 'SYNCED' : 'STALE';
}

export function mergeInventory(centralQty: number, channelQtys: Array<{ channel_id: number; quantity: number }>): number {
  // Central is source of truth, but subtract reserved across channels
  const totalReserved = channelQtys.reduce((sum, c) => sum + c.quantity, 0);
  return Math.max(0, centralQty - totalReserved);
}

export async function createChannel(input: { name: string; displayName: string; config?: Record<string, unknown> }) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('omnichannel.service'), async (dbtx) => {
  const prisma = dbtx;

  if (!isValidChannelType(input.name)) throw createError(400, 'INVALID_CHANNEL', `Channel must be ${CHANNEL_TYPES.join(', ')}`);
  const existing = await prisma.omnichannelChannel.findUnique({ where: { name: input.name } });
  if (existing) throw createError(409, 'EXISTS', 'Channel already exists');
  return prisma.omnichannelChannel.create({ data: withTenantId({ name: input.name, display_name: input.displayName, config: (input.config ?? {}) as any }) });
  });}

export async function listChannels() {
  // Module 44 — AUTH admin channel catalog (globally unique names span tenants).
  return withTenantContext(omnichannelPlatformContext(), async (dbtx) => {
  const prisma = dbtx;
  return prisma.omnichannelChannel.findMany({ orderBy: { name: 'asc' } });
  });
}

export async function syncInventory(channelId: number, productId: number, quantity: number, price?: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('omnichannel.service'), async (dbtx) => {
  const prisma = dbtx;

  const channel = await prisma.omnichannelChannel.findUnique({ where: { id: channelId } });
  if (!channel) throw createError(404, 'NOT_FOUND', 'Channel not found');
  return prisma.channelInventorySync.upsert({
    where: { channel_id_product_id: { channel_id: channelId, product_id: productId } },
    create: { channel_id: channelId, product_id: productId, quantity, price, last_sync_at: new Date(), status: 'SYNCED' },
    update: { quantity, price, last_sync_at: new Date(), status: 'SYNCED' },
  });
  });}

export async function recordChannelOrder(channelId: number, externalOrderId: string, data: Record<string, unknown>) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('omnichannel.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.channelOrder.upsert({
    where: { channel_id_external_order_id: { channel_id: channelId, external_order_id: externalOrderId } },
    create: { channel_id: channelId, external_order_id: externalOrderId, data: data as any, status: 'PENDING' },
    update: { data: data as any, status: 'PENDING' },
  });
  });}

export async function listChannelOrders(channelId?: number) {
  // Module 44 — AUTH admin channel-order console (spans tenants).
  return withTenantContext(omnichannelPlatformContext(), async (dbtx) => {
  const prisma = dbtx;
  return prisma.channelOrder.findMany({ where: channelId ? { channel_id: channelId } : {}, orderBy: { created_at: 'desc' }, take: 100 });
  });
}
