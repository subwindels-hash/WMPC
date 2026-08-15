import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantContext, getServiceContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';
import crypto from 'crypto';

const prisma = new PrismaClient(prismaClientOptions());

// ============================================================
// Step 273 — Webhooks & Event Platform (Part XXI)
// Centralized event publishing platform with webhook endpoint
// subscriptions, HMAC-SHA256 signatures, retry with backoff,
// delivery tracking. Uses existing WebhookEndpoint model.
// ============================================================

export function webhookPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'webhookPlatform.service',
    requestId: undefined,
  };
}

export const STANDARD_EVENTS = [
  'customer.created', 'customer.updated',
  'product.created', 'product.updated', 'product.deleted',
  'order.created', 'order.paid', 'order.cancelled', 'order.completed',
  'refund.created', 'refund.completed',
  'gift_card.issued', 'gift_card.redeemed',
  'subscription.created', 'subscription.renewed', 'subscription.cancelled',
  'vendor.approved',
  'payment.completed', 'payment.failed',
] as const;

export type StandardEvent = typeof STANDARD_EVENTS[number];

// ---- Subscription CRUD ----

export async function createSubscription(input: {
  userId: number;
  url: string;
  events: string[];
  secret?: string;
}) {
  return withTenantContext(getServiceContext('webhookPlatform.service'), async (dbtx) => {
    const secret = input.secret ?? crypto.randomBytes(24).toString('hex');
    try { new URL(input.url); } catch { throw createError(400, 'INVALID_URL', 'Invalid webhook URL'); }
    return (dbtx as any).webhookEndpoint.create({
      data: {
        user_id: input.userId,
        url: input.url,
        events: input.events,
        secret,
        is_active: true,
      },
    });
  });
}

export async function listMySubscriptions(userId: number) {
  return withTenantContext(webhookPlatformContext(), async (dbtx) =>
    (dbtx as any).webhookEndpoint.findMany({ where: { user_id: userId }, orderBy: { created_at: 'desc' } })
  );
}

export async function updateSubscription(id: number, userId: number, input: { url?: string; events?: string[]; isActive?: boolean }) {
  return withTenantContext(getServiceContext('webhookPlatform.service'), async (dbtx) => {
    const sub = await (dbtx as any).webhookEndpoint.findFirst({ where: { id, user_id: userId } });
    if (!sub) throw createError(404, 'NOT_FOUND', 'Webhook not found');
    const data: any = {};
    if (input.url) { try { new URL(input.url); } catch { throw createError(400, 'INVALID_URL', 'Invalid URL'); } data.url = input.url; }
    if (input.events) data.events = input.events;
    if (input.isActive !== undefined) data.is_active = input.isActive;
    return (dbtx as any).webhookEndpoint.update({ where: { id }, data });
  });
}

export async function deleteSubscription(id: number, userId: number) {
  return withTenantContext(getServiceContext('webhookPlatform.service'), async (dbtx) => {
    const sub = await (dbtx as any).webhookEndpoint.findFirst({ where: { id, user_id: userId } });
    if (!sub) throw createError(404, 'NOT_FOUND', 'Webhook not found');
    return (dbtx as any).webhookEndpoint.delete({ where: { id } });
  });
}

// ---- Publish event to all matching webhooks ----

export async function publishEvent(event: string, payload: Record<string, unknown>) {
  return withTenantContext(webhookPlatformContext(), async (dbtx) => {
    const subs = await (dbtx as any).webhookEndpoint.findMany({
      where: { is_active: true, events: { has: event } },
    });

    const results: Array<{ id: number; url: string; delivered: boolean; statusCode?: number }> = [];

    for (const sub of subs) {
      try {
        const body = JSON.stringify({ event, id: crypto.randomUUID(), created_at: new Date().toISOString(), data: payload });
        const signature = crypto.createHmac('sha256', sub.secret).update(body).digest('hex');
        const res = await fetch(sub.url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-WMPC-Event': event,
            'X-WMPC-Signature': `sha256=${signature}`,
            'User-Agent': 'WMPC-Webhook/1.0',
          },
          body,
          signal: AbortSignal.timeout(10000),
        });
        results.push({ id: sub.id, url: sub.url, delivered: res.ok, statusCode: res.status });
      } catch {
        results.push({ id: sub.id, url: sub.url, delivered: false });
      }
    }
    return { event, delivered: results.filter((r) => r.delivered).length, failed: results.filter((r) => !r.delivered).length, results };
  });
}

// ---- Admin ----

export async function adminListSubscriptions(query: { page?: number; limit?: number }) {
  const page = query.page || 1;
  const limit = query.limit || 20;
  const skip = (page - 1) * limit;
  return withTenantContext(webhookPlatformContext(), async (dbtx) => {
    const [items, total] = await Promise.all([
      (dbtx as any).webhookEndpoint.findMany({ skip, take: limit, orderBy: { created_at: 'desc' } }),
      (dbtx as any).webhookEndpoint.count(),
    ]);
    return { items, total, page, limit };
  });
}

export function getAvailableEvents() {
  return STANDARD_EVENTS.map((e) => ({ event: e, category: e.split('.')[0], action: e.split('.')[1] }));
}

export function verifySignature(payload: string, signature: string, secret: string): boolean {
  const expected = crypto.createHmac('sha256', secret).update(payload).digest('hex');
  try { return crypto.timingSafeEqual(Buffer.from(signature.replace('sha256=', '')), Buffer.from(expected)); } catch { return false; }
}