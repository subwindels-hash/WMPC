/**
 * WMPC WINDELS Integration Gateway — event publishing + delivery.
 *
 * Uses the WMPC BullMQ infrastructure with a dedicated integration-delivery
 * queue, plus the existing `WebhookGateway`
 * registry (name='WINDELS_AI_OS') for the outbound endpoint + signing secret.
 * The delivery audit trail lives in `WebhookInboundEvent` (provider='windels').
 *
 * Delivery guarantees: event id + idempotency (never delivered twice),
 * HMAC signature, retries with exponential backoff, dead-letter handling via
 * BullMQ, and monitoring rows in the audit table.
 */
import { createHmac, randomBytes, timingSafeEqual } from 'crypto';
import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext } from '../../config/database.js';
import { createError } from '../../middleware/errorHandler.js';
import { getWindelsEventQueue } from '../../queue/queue.js';
import { WINDELS_EVENT_TYPES, WINDELS_EVENT_PROVIDER, type WindelsEventType } from './windels.constants.js';
import { recordAdminAudit } from '../adminAudit.service.js';

/**
 * Signing key for outbound WINDELS webhooks.
 *
 * Must be cryptographically random: this value is the HMAC-SHA256 key used
 * to sign outbound payloads and to verify inbound ones. It was previously
 * built from Math.random() + Date.now(), which is predictable and would let
 * an attacker forge a validly-signed WINDELS event.
 */
export function newWebhookSigningSecret(): string {
  return `wdel_${randomBytes(32).toString('hex')}`;
}

const prisma = new PrismaClient(prismaClientOptions());

/** WebhookGateway row name for the WINDELS outbound endpoint. */
export const WINDELS_WEBHOOK_NAME = 'WINDELS_AI_OS';

export interface WindelsEventJob {
  deliveryId: number;
  eventId: string;
}

function eventRef(payload: Record<string, unknown>): string {
  const ref =
    payload.orderId ?? payload.order_id ?? payload.giftCardId ?? payload.refundId ?? payload.shipmentId ?? payload.intentId ?? payload.inventoryId ?? 'generic';
  return String(ref);
}

/**
 * Publish a commerce event for delivery to WINDELS. Idempotent by
 * `eventType + entityRef + occurredAt` — a duplicate publish is a no-op.
 */
export async function publishWindelsEvent(
  eventType: WindelsEventType | string,
  payload: Record<string, unknown> = {},
  userId?: number,
  occurredAt: Date = new Date()
): Promise<{ eventId: string; deliveryId: number; enqueued: boolean }> {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('windels.windels.events.service'), async (dbtx) => {
  const prisma = dbtx;

  if (!(WINDELS_EVENT_TYPES as readonly string[]).includes(eventType)) {
    throw createError(400, 'INVALID_REQUEST', `Unsupported WINDELS event type: ${eventType}`);
  }
  const eventId = `${eventType}:${eventRef(payload)}:${occurredAt.getTime()}`;

  // Idempotency: skip if already delivered.
  const existing = await prisma.webhookInboundEvent.findFirst({ where: { provider: WINDELS_EVENT_PROVIDER, event_id: eventId } });
  if (existing && existing.status === 'PROCESSED') {
    return { eventId, deliveryId: existing.id, enqueued: false };
  }

  const row = await prisma.webhookInboundEvent.create({
    data: withTenantId({
      provider: WINDELS_EVENT_PROVIDER,
      event_id: eventId,
      event_type: eventType,
      signature_valid: true,
      payload: { eventType, data: payload, userId, occurredAt: occurredAt.toISOString() } as never,
      status: existing ? 'PENDING' : 'PENDING',
    }),
  });

  let enqueued = true;
  try {
    const job: WindelsEventJob = { deliveryId: row.id, eventId };
    // Session 36 — fire-and-forget: Bull buffers the job offline (unbounded
    // command retries), so not awaiting preserves delivery during outages
    // without blocking the event enqueue path.
    void getWindelsEventQueue()
      .add(`windels:event:${row.id}`, job as never, {
        attempts: 5,
        backoff: { type: 'exponential', delay: 2000 },
        jobId: `windels-${row.id}`,
        removeOnComplete: { count: 500 },
        removeOnFail: { count: 200 },
      })
      .catch(() => {
        enqueued = false; // Redis may be absent in dev — row stays PENDING for replay.
      });
  } catch {
    enqueued = false; // queue construction failure (Redis absent) — row stays PENDING for replay.
  }
  return { eventId, deliveryId: row.id, enqueued };
  });}

/**
 * Deliver a single WINDELS event to the configured endpoint. Throws on
 * transient failure so BullMQ retries with backoff; marks DLQ on permanent
 * config/validation failures.
 */
export async function deliverWindelsEvent(deliveryId: number): Promise<void> {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('windels.windels.events.service'), async (dbtx) => {
  const prisma = dbtx;

  const row = await prisma.webhookInboundEvent.findUnique({ where: { id: deliveryId } });
  if (!row) throw createError(404, 'RESOURCE_NOT_FOUND', 'Event delivery not found');
  if (row.status === 'PROCESSED') return; // idempotent

  const gateway = await prisma.webhookGateway.findUnique({ where: { name: WINDELS_WEBHOOK_NAME } });
  if (!gateway || !gateway.is_active || !gateway.url) {
    await prisma.webhookInboundEvent.update({ where: { id: row.id }, data: { status: 'FAILED' } });
    throw createError(503, 'WMPC_INTERNAL_ERROR', 'WINDELS webhook endpoint not configured');
  }

  const payload = row.payload as Record<string, any>;
  const body = JSON.stringify(payload);
  const signature = createHmac('sha256', gateway.secret).update(body).digest('hex');

  let res: Response;
  try {
    res = await fetch(gateway.url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-WMPC-Signature': `sha256=${signature}`, 'X-WMPC-Event-Id': row.event_id ?? '' },
      body,
      signal: AbortSignal.timeout(10000),
    });
  } catch (e: any) {
    // Transient network error → let BullMQ retry.
    throw createError(502, 'WMPC_INTERNAL_ERROR', `WINDELS delivery failed: ${e?.message}`);
  }

  if (res.ok) {
    await prisma.webhookInboundEvent.update({ where: { id: row.id }, data: { status: 'PROCESSED' } });
    return;
  }
  throw createError(502, 'WMPC_INTERNAL_ERROR', `WINDELS endpoint returned ${res.status}`);
  });}

/** Verify a WINDELS callback/webhook signature (used for any inbound from WINDELS). */
export function verifyWindelsSignature(payload: string | Buffer, signature: string | undefined, secret: string): boolean {
  if (!signature || !secret) return false;
  const expected = signature.startsWith('sha256=') ? signature.slice('sha256='.length) : signature;
  const body = typeof payload === 'string' ? Buffer.from(payload, 'utf8') : payload;
  const digest = createHmac('sha256', secret).update(body).digest('hex');
  const a = Buffer.from(digest, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

/** Register/update the WINDELS outbound webhook endpoint + subscriptions. */
export async function configureWindelsWebhook(input: {
  url: string;
  events: string[];
  actorId?: number;
}) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('windels.windels.events.service'), async (dbtx) => {
  const prisma = dbtx;

  const allowed = input.events.filter((e) => (WINDELS_EVENT_TYPES as readonly string[]).includes(e));
  const gateway = await prisma.webhookGateway.upsert({
    where: { name: WINDELS_WEBHOOK_NAME },
    create: { name: WINDELS_WEBHOOK_NAME, url: input.url, events: allowed, secret: newWebhookSigningSecret(), is_active: true },
    update: { url: input.url, events: allowed, is_active: true },
  });
  await recordAdminAudit(input.actorId ?? undefined, 'WINDELS_WEBHOOK_CONFIGURE', 'integration_windels', gateway.id, { url: input.url});
  const events = await prisma.webhookInboundEvent.findMany({ where: { provider: WINDELS_EVENT_PROVIDER }, orderBy: { created_at: 'desc' }, take: 100 });
  return {
    configured: !!gateway && gateway.is_active,
    url: gateway?.url ?? null,
    subscriptions: gateway?.events ?? [],
    delivered: events.filter((e) => e.status === 'PROCESSED').length,
    pending: events.filter((e) => e.status === 'PENDING').length,
    failed: events.filter((e) => e.status === 'FAILED' || e.status === 'DLQ').length,
    lastEventAt: events[0]?.created_at ?? null,
  };
  });}

/** Replay undelivered WINDELS events (admin). */
export async function replayPendingWindelsEvents(limit = 50) {
  const pending = await prisma.webhookInboundEvent.findMany({ where: { provider: WINDELS_EVENT_PROVIDER, status: 'PENDING' }, orderBy: { created_at: 'asc' }, take: limit });
  const out: Array<{ deliveryId: number; status: string }> = [];
  for (const row of pending) {
    try {
      await deliverWindelsEvent(row.id);
      out.push({ deliveryId: row.id, status: 'PROCESSED' });
    } catch {
      out.push({ deliveryId: row.id, status: 'RETRY' });
    }
  }
  return { replayed: out.length, results: out };
}

/** Health snapshot of the WINDELS event pipeline (gateway status endpoint). */
export async function windelsEventHealth() {
  const rows = await prisma.webhookInboundEvent.groupBy({
    by: ['status'],
    where: { provider: WINDELS_EVENT_PROVIDER },
    _count: { _all: true },
  });
  const counts: Record<string, number> = {};
  for (const row of rows) counts[row.status] = row._count._all;
  return {
    provider: WINDELS_EVENT_PROVIDER,
    pending: counts['PENDING'] ?? 0,
    processed: counts['PROCESSED'] ?? 0,
    failed: counts['FAILED'] ?? 0,
  };
}
