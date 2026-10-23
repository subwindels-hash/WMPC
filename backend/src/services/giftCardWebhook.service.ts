// ============================================================
// Developer webhooks for gift-card lifecycle events.
//
// Delivered to the ISSUING developer's registered webhook endpoints
// (WebhookEndpoint rows created via /api/v1/developer/webhooks). Only events
// the real implementation actually fires are dispatched:
//   gift_card.created | activated | redeemed | cancelled | expired |
//   balance_changed   (gift_card.refunded is emitted by the merchant-network
//   refund path where a card payment is restored)
//
// Delivery contract:
//   POST <endpoint.url>  application/json
//   X-WMPC-Event-Id      UUID — stable across retries (receiver dedupe key)
//   X-WMPC-Event-Type    gift_card.*
//   X-WMPC-Timestamp     ISO-8601 delivery time (signed)
//   X-WMPC-Delivery      attempt number
//   X-WMPC-Signature     v1=<hex>  HMAC-SHA256(secret, `${timestamp}.${body}`)
//
// Receivers MUST verify the signature and reject timestamps older than 5
// minutes (replay protection). Payloads carry only non-sensitive card data —
// never card codes, PINs, or credentials. Retries: 8 attempts with backoff
// (1m 5m 15m 1h 3h 6h 12h 24h); duplicate deliveries share the same event id.
// ============================================================

import crypto from 'crypto';
import { Prisma } from '@prisma/client';
import { withTenantContext, getServiceContext, withTenantId, runWithTenantContext } from '../config/database.js';

export const GIFT_CARD_EVENTS = [
  'gift_card.created',
  'gift_card.activated',
  'gift_card.redeemed',
  'gift_card.cancelled',
  'gift_card.expired',
  'gift_card.balance_changed',
  'gift_card.refunded',
] as const;
export type GiftCardEventType = (typeof GIFT_CARD_EVENTS)[number];

export const WEBHOOK_MAX_ATTEMPTS = 8;
export const WEBHOOK_RETRY_MINUTES = [1, 5, 15, 60, 180, 360, 720, 1440];
export const WEBHOOK_SKEW_MS = 5 * 60 * 1000;

export function signGiftCardWebhook(body: string, timestamp: string, secret: string): string {
  return crypto.createHmac('sha256', secret).update(`${timestamp}.${body}`).digest('hex');
}

/** Constant-time verification helper for receivers (also used in tests). */
export function verifyGiftCardWebhook(body: string, timestamp: string, signature: string, secret: string, now = Date.now()): boolean {
  const ts = Date.parse(timestamp);
  if (Number.isNaN(ts) || Math.abs(now - ts) > WEBHOOK_SKEW_MS) return false;
  const expected = signGiftCardWebhook(body, timestamp, secret);
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export interface GiftCardWebhookInput {
  type: GiftCardEventType;
  cardId: number;
  /** Extra non-sensitive fields (reference, amount, balance, currency, status…). */
  data: Record<string, unknown>;
}

/**
 * Queue + attempt delivery of a gift-card event to the issuer's subscribed
 * endpoints. Returns the delivery records (including ones that failed). Safe
 * to call from inside business transactions — all persistence here is
 * self-contained and HTTP I/O happens outside any DB transaction.
 */
export async function dispatchGiftCardEvent(input: GiftCardWebhookInput): Promise<Array<{ eventId: string; endpointId: number; status: string; attempts: number }>> {
  // Read what we need first (card + issuer + endpoints) in one scoped pass.
  const fanout = await withTenantContext(getServiceContext('giftCardWebhook'), async (db) => {
    const card = await db.giftCard.findUnique({ where: { id: input.cardId }, select: { id: true, issuer_user_id: true, owner_id: true, card_number: true, environment: true, status: true, currency: true, amount: true } });
    if (!card?.issuer_user_id) return null;
    const endpoints = await db.webhookEndpoint.findMany({
      where: { user_id: card.issuer_user_id, is_active: true },
    });
    const subscribed = endpoints.filter((ep) => (ep.events ?? []).includes(input.type) || (ep.events ?? []).includes('*'));
    if (subscribed.length === 0) return null;

    // Minimal, non-sensitive payload. card_number is the PUBLIC serial.
    const payload = {
      event_id: '', // filled per delivery row below (stable across retries)
      type: input.type,
      created_at: new Date().toISOString(),
      data: {
        card_id: card.id,
        card_number: card.card_number,
        environment: card.environment,
        currency: card.currency,
        ...input.data,
      },
    };

    const deliveries = [];
    for (const ep of subscribed) {
      const eventId = `evt_${crypto.randomBytes(16).toString('hex')}`;
      const row = await db.webhookDelivery.create({
        data: withTenantId({
          endpoint_id: ep.id,
          event_id: eventId,
          event_type: input.type,
          payload: { ...payload, event_id: eventId } as Prisma.InputJsonValue,
          status: 'PENDING',
          next_retry_at: new Date(),
        }),
      });
      deliveries.push({ row, url: ep.url, secret: ep.secret });
    }
    return deliveries;
  });

  if (!fanout) return [];

  // HTTP I/O outside any DB transaction; record each outcome after.
  const results: Array<{ eventId: string; endpointId: number; status: string; attempts: number }> = [];
  for (const item of fanout) {
    const outcome = await attemptWebhookDelivery(item.row.id);
    results.push({ eventId: item.row.event_id, endpointId: item.row.endpoint_id, status: outcome.status, attempts: outcome.attempts });
  }
  return results;
}

/**
 * Perform (or retry) one delivery attempt. Reads state, performs I/O, writes
 * the outcome — a pooled connection is never pinned during the HTTP call.
 */
export async function attemptWebhookDelivery(deliveryId: number): Promise<{ status: string; attempts: number; error?: string }> {
  const prepared = await withTenantContext(getServiceContext('giftCardWebhook'), async (db) => {
    const delivery = await db.webhookDelivery.findUnique({ where: { id: deliveryId } });
    if (!delivery || delivery.status === 'DELIVERED' || delivery.status === 'DEAD') {
      return { skip: true as const, status: delivery?.status ?? 'MISSING', attempts: delivery?.attempts ?? 0 };
    }
    const endpoint = await db.webhookEndpoint.findUnique({ where: { id: delivery.endpoint_id } });
    return { skip: false as const, delivery, endpoint };
  });
  if (prepared.skip) return { status: prepared.status, attempts: prepared.attempts };

  const { delivery, endpoint } = prepared;
  if (!endpoint?.is_active || !endpoint.url || !endpoint.secret) {
    await withTenantContext(getServiceContext('giftCardWebhook'), async (db) => {
      await db.webhookDelivery.update({ where: { id: deliveryId }, data: { status: 'DEAD', last_error: 'Endpoint disabled or missing secret' } });
    });
    return { status: 'DEAD', attempts: delivery.attempts, error: 'Endpoint disabled or missing secret' };
  }

  const body = JSON.stringify(delivery.payload);
  const timestamp = new Date().toISOString();
  const signature = signGiftCardWebhook(body, timestamp, endpoint.secret);

  let outcome: { status: string; error?: string };
  try {
    const res = await fetch(endpoint.url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-WMPC-Event-Id': delivery.event_id,
        'X-WMPC-Event-Type': delivery.event_type,
        'X-WMPC-Timestamp': timestamp,
        'X-WMPC-Delivery': String(delivery.attempts + 1),
        'X-WMPC-Signature': `v1=${signature}`,
      },
      body,
      signal: AbortSignal.timeout(10_000),
    });
    outcome = res.ok ? { status: 'DELIVERED' } : { status: 'FAILED', error: `HTTP ${res.status}` };
  } catch (e) {
    outcome = { status: 'FAILED', error: (e as Error).message.slice(0, 200) };
  }

  return withTenantContext(getServiceContext('giftCardWebhook'), async (db) => {
    const attempts = delivery.attempts + 1;
    if (outcome.status === 'DELIVERED') {
      await db.webhookDelivery.update({ where: { id: deliveryId }, data: { status: 'DELIVERED', attempts, delivered_at: new Date(), next_retry_at: null, last_error: null } });
      return { status: 'DELIVERED', attempts };
    }
    const finalAttempt = attempts >= WEBHOOK_MAX_ATTEMPTS;
    const backoffMin = WEBHOOK_RETRY_MINUTES[Math.min(attempts, WEBHOOK_RETRY_MINUTES.length) - 1];
    await db.webhookDelivery.update({
      where: { id: deliveryId },
      data: {
        status: finalAttempt ? 'DEAD' : 'FAILED',
        attempts,
        last_error: outcome.error ?? 'delivery failed',
        next_retry_at: finalAttempt ? null : new Date(Date.now() + backoffMin * 60 * 1000),
      },
    });
    return { status: finalAttempt ? 'DEAD' : 'FAILED', attempts, error: outcome.error };
  });
}

/** Sweep: attempt every PENDING/FAILED delivery whose retry time is due. */
export async function retryDueWebhookDeliveries(): Promise<{ attempted: number; delivered: number }> {
  // Keep an ambient request tenant-scoped. Only an ambient-free worker gets
  // the trusted platform context needed to discover and retry every tenant's
  // due deliveries under FORCE RLS. HTTP I/O remains outside DB transactions.
  return runWithTenantContext(getServiceContext('job.giftCardWebhookRetry', { platformRole: 'SUPER_ADMIN' }), async () => {
    const due = await withTenantContext(getServiceContext('job.giftCardWebhookRetry'), async (db) =>
      db.webhookDelivery.findMany({
        where: { status: { in: ['PENDING', 'FAILED'] }, next_retry_at: { lte: new Date() } },
        take: 50,
        select: { id: true },
      }),
    );
    let delivered = 0;
    for (const row of due) {
      const outcome = await attemptWebhookDelivery(row.id);
      if (outcome.status === 'DELIVERED') delivered += 1;
    }
    return { attempted: due.length, delivered };
  });
}
