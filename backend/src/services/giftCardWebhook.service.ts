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
import dns from 'node:dns/promises';
import net from 'node:net';
import { Prisma } from '@prisma/client';
import { withTenantContext, withFreshTenantContext, getServiceContext, withTenantId, runWithTenantContext } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';
import { openWebhookSecret } from './secretsKeyManagement.service.js';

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

/* ------------------------------------------------------------------ *
 * Destination safety (SSRF): endpoints must be public HTTPS URLs.
 * ------------------------------------------------------------------ */

const isProductionRuntime = () => process.env.NODE_ENV === 'production';

/** True for loopback, private, link-local, CGNAT, multicast/reserved and unspecified addresses. */
export function isPrivateAddress(address: string): boolean {
  const ip = address.replace(/^\[|\]$/g, '');
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split('.').map(Number);
    return a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254)
      || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 198 && (b === 18 || b === 19)) || a >= 224;
  }
  if (net.isIPv6(ip)) {
    const lower = ip.toLowerCase();
    if (lower === '::' || lower === '::1') return true;
    const mapped = lower.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    if (mapped) return isPrivateAddress(mapped[1]);
    return /^(fc|fd)/.test(lower) || /^fe[89ab]/.test(lower) || lower.startsWith('ff');
  }
  return false;
}

/**
 * Validate a developer webhook URL at registration time. Production requires
 * HTTPS to a public host (no IP literals in private ranges, no localhost, no
 * credentials in the URL). Non-production runtimes additionally accept
 * http://localhost-style URLs for local receivers and tests.
 */
export function assertWebhookUrl(raw: string): string {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw createError(400, 'INVALID_WEBHOOK_URL', 'url must be an absolute URL');
  }
  if (url.username || url.password) throw createError(400, 'INVALID_WEBHOOK_URL', 'url must not contain credentials');
  const host = url.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  const local = host === 'localhost' || host.endsWith('.localhost') || isPrivateAddress(host);
  if (isProductionRuntime()) {
    if (url.protocol !== 'https:') throw createError(400, 'INVALID_WEBHOOK_URL', 'Webhook endpoints must use HTTPS');
    if (local || host.endsWith('.internal') || host.endsWith('.local')) {
      throw createError(400, 'INVALID_WEBHOOK_URL', 'Webhook endpoints must be publicly reachable hosts');
    }
  } else if (url.protocol !== 'https:' && !(url.protocol === 'http:' && local)) {
    throw createError(400, 'INVALID_WEBHOOK_URL', 'Webhook endpoints must use HTTPS (plain HTTP is accepted only for local development receivers)');
  }
  return url.toString();
}

/** Delivery-time re-check (DNS rebinding): every resolved address must be public in production. */
async function destinationAllowed(raw: string): Promise<boolean> {
  if (!isProductionRuntime()) return true;
  try {
    const url = new URL(raw);
    if (url.protocol !== 'https:') return false;
    const host = url.hostname.replace(/^\[|\]$/g, '');
    const addresses = net.isIP(host) ? [host] : (await dns.lookup(host, { all: true })).map((a) => a.address);
    return addresses.length > 0 && addresses.every((address) => !isPrivateAddress(address));
  } catch {
    return false;
  }
}

/** Normalize a subscription list to supported event types ('*' = all). */
export function normalizeWebhookEvents(events: string[] | undefined): string[] {
  const list = [...new Set(events ?? [])];
  if (list.length === 0) return ['*'];
  const supported = new Set<string>([...GIFT_CARD_EVENTS, '*']);
  const unknown = list.filter((event) => !supported.has(event));
  if (unknown.length) throw createError(400, 'INVALID_WEBHOOK_EVENT', `Unsupported event(s): ${unknown.join(', ')}`);
  return list;
}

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
  // Fresh transaction: dispatch is called after the business transaction
  // commits and must never join (or be rolled back with) a caller's tx.
  const fanout = await withFreshTenantContext(getServiceContext('giftCardWebhook'), async (db) => {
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
  const prepared = await withFreshTenantContext(getServiceContext('giftCardWebhook'), async (db) => {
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
    await withFreshTenantContext(getServiceContext('giftCardWebhook'), async (db) => {
      await db.webhookDelivery.update({ where: { id: deliveryId }, data: { status: 'DEAD', last_error: 'Endpoint disabled or missing secret' } });
    });
    return { status: 'DEAD', attempts: delivery.attempts, error: 'Endpoint disabled or missing secret' };
  }

  if (!(await destinationAllowed(endpoint.url))) {
    await withFreshTenantContext(getServiceContext('giftCardWebhook'), async (db) => {
      await db.webhookDelivery.update({ where: { id: deliveryId }, data: { status: 'DEAD', last_error: 'Destination blocked: endpoints must resolve to public HTTPS hosts' } });
    });
    return { status: 'DEAD', attempts: delivery.attempts, error: 'Destination blocked' };
  }

  const body = JSON.stringify(delivery.payload);
  const timestamp = new Date().toISOString();
  let signingSecret: string;
  try {
    signingSecret = openWebhookSecret(endpoint.secret);
  } catch {
    await withFreshTenantContext(getServiceContext('giftCardWebhook'), async (db) => {
      await db.webhookDelivery.update({ where: { id: deliveryId }, data: { status: 'DEAD', last_error: 'Webhook signing secret unavailable' } });
    });
    return { status: 'DEAD', attempts: delivery.attempts, error: 'Webhook signing secret unavailable' };
  }
  const signature = signGiftCardWebhook(body, timestamp, signingSecret);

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
      redirect: 'manual', // never follow redirects to an unvalidated destination
      signal: AbortSignal.timeout(10_000),
    });
    outcome = res.ok ? { status: 'DELIVERED' } : { status: 'FAILED', error: `HTTP ${res.status}` };
  } catch (e) {
    outcome = { status: 'FAILED', error: (e as Error).message.slice(0, 200) };
  }

  return withFreshTenantContext(getServiceContext('giftCardWebhook'), async (db) => {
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
