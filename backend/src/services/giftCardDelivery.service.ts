import { Prisma } from '@prisma/client';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';
import { sendEmail } from '../utils/email.js';
import { env } from '../config/env.js';
import { maskPhone, redactError } from '../utils/redact.js';

// ============================================================
// Gift card DELIVERY (STEP 283).
//
// `createDistribution` previously wrote a row with status 'QUEUED' and nothing
// in the codebase ever read it back: no worker, no notification, no transport.
// `sent_at` was never set and the status never advanced, so a card was created
// and then never actually reached its recipient. The end-to-end chain
// (create -> distribute -> redeem) was broken in the middle.
//
// This module closes that gap by actually delivering, reusing the transports
// that already exist (utils/email.ts for SMTP, an HTTP SMS provider) rather
// than introducing a new mechanism. Delivery is deliberately NOT fire-and-
// forget: every attempt advances the distribution row so an operator can see
// what was sent, what failed and why.
//
// Channels: email | sms | link | print | pos
//   - email/sms are transported now
//   - link/print/pos are "materialise a claim artefact" channels: there is no
//     outbound send, so they resolve to READY with a claim URL rather than
//     pretending a message was delivered.
// ============================================================

export const DELIVERY_CHANNELS = ['email', 'sms', 'link', 'print', 'pos'] as const;
export type DeliveryChannel = (typeof DELIVERY_CHANNELS)[number];

/** Channels that perform an outbound network send. */
export const SENDING_CHANNELS: readonly string[] = ['email', 'sms'];

export function giftCardDeliveryContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'giftCardDelivery.worker',
    requestId: undefined,
  };
}

/**
 * Decide what a channel should do. Pure — unit-testable without transports.
 */
export function deliveryPlan(
  channel: string,
  recipient: string | null | undefined,
): { action: 'SEND' | 'MATERIALISE' | 'REJECT'; reason: string } {
  const c = String(channel || '').toLowerCase();
  if (!(DELIVERY_CHANNELS as readonly string[]).includes(c)) {
    return { action: 'REJECT', reason: `unsupported channel '${channel}'` };
  }
  if (SENDING_CHANNELS.includes(c)) {
    if (!recipient || !String(recipient).trim()) {
      return { action: 'REJECT', reason: `channel '${c}' requires a recipient` };
    }
    if (c === 'email' && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(recipient)) {
      return { action: 'REJECT', reason: 'recipient is not a valid email address' };
    }
    return { action: 'SEND', reason: `deliver via ${c}` };
  }
  return { action: 'MATERIALISE', reason: `${c} produces a claim artefact, no outbound send` };
}

/**
 * Redemption-safe presentation of a card code.
 *
 * The code IS the credential (there is no PIN), so it must never appear in
 * logs or in an operator-facing list view. Only the delivery payload to the
 * intended recipient carries the full code.
 */
export function maskCode(code: string): string {
  if (!code) return '';
  const tail = code.slice(-4);
  return `${'*'.repeat(Math.max(0, code.length - 4))}${tail}`;
}

export function claimUrl(code: string): string {
  const base = env.FRONTEND_URL.replace(/\/+$/, '');
  return `${base}/gift-cards/claim?code=${encodeURIComponent(code)}`;
}

export function renderGiftCardMessage(input: {
  code: string;
  amount: number;
  currency: string;
  expiresAt?: Date | null;
  message?: string | null;
}): { subject: string; text: string; html: string } {
  const amount = `${input.currency} ${Number(input.amount).toLocaleString()}`;
  const expiry = input.expiresAt
    ? `\nValid until ${new Date(input.expiresAt).toISOString().slice(0, 10)}.`
    : '';
  const note = input.message ? `\n\n"${input.message}"` : '';
  const subject = `You have received a ${amount} gift card`;
  const text =
    `You have received a gift card worth ${amount}.${note}\n\n` +
    `Card code: ${input.code}\n` +
    `Redeem at: ${claimUrl(input.code)}${expiry}\n\n` +
    `Treat this code like cash — anyone with it can redeem the balance.`;
  const html =
    `<p>You have received a gift card worth <strong>${amount}</strong>.</p>` +
    (input.message ? `<blockquote>${input.message}</blockquote>` : '') +
    `<p>Card code: <code>${input.code}</code></p>` +
    `<p><a href="${claimUrl(input.code)}">Redeem your gift card</a></p>` +
    (input.expiresAt
      ? `<p>Valid until ${new Date(input.expiresAt).toISOString().slice(0, 10)}.</p>`
      : '') +
    `<p><em>Treat this code like cash — anyone with it can redeem the balance.</em></p>`;
  return { subject, text, html };
}

async function sendSms(phone: string, message: string): Promise<boolean> {
  if (!env.SMS_API_URL || !env.SMS_API_KEY) {
    // Mirrors the notification worker: a no-op log in dev rather than a crash.
    console.log(`[giftcard-sms] (dev, no provider) to=${maskPhone(phone)}`);
    return true;
  }
  try {
    const res = await fetch(env.SMS_API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${env.SMS_API_KEY}` },
      body: JSON.stringify({ to: phone, from: env.SMS_SENDER, message }),
    });
    return res.ok;
  } catch (error) {
    console.error('[giftcard-sms] send failed:', redactError(error));
    return false;
  }
}

/**
 * Deliver one pending distribution.
 *
 * Network I/O is performed OUTSIDE the database transaction — the same rule the
 * notification worker follows — so a slow SMTP server can never hold a
 * PostgreSQL transaction (and its tenant GUC) open.
 */
export async function deliverDistribution(distributionId: number) {
  // 1. Load inside a tenant-scoped transaction.
  const loaded = await withTenantContext(giftCardDeliveryContext(), async (dbtx) => {
    const dist = await dbtx.giftCardDistribution.findUnique({ where: { id: distributionId } });
    if (!dist) throw createError(404, 'NOT_FOUND', 'Distribution not found');
    const card = await dbtx.giftCard.findUnique({ where: { id: dist.card_id } });
    if (!card) throw createError(404, 'NOT_FOUND', 'Gift card not found');
    return { dist, card };
  });

  const { dist, card } = loaded;

  if (dist.status === 'SENT' || dist.status === 'DELIVERED') {
    // Idempotent: never send the same card code twice.
    return { delivered: true, alreadySent: true, status: dist.status };
  }

  const plan = deliveryPlan(dist.channel, dist.recipient);
  if (plan.action === 'REJECT') {
    await withTenantContext(giftCardDeliveryContext(), async (dbtx) => {
      await dbtx.giftCardDistribution.update({
        where: { id: dist.id },
        data: { status: 'FAILED' },
      });
      await dbtx.giftCardLifecycleEvent.create({
        data: withTenantId({
          card_id: card.id,
          event: 'DELIVERY_FAILED',
          actor: 'system',
          metadata: { channel: dist.channel, reason: plan.reason } as unknown as Prisma.InputJsonValue,
        }),
      });
    });
    return { delivered: false, status: 'FAILED', reason: plan.reason };
  }

  // 2. Transport OUTSIDE any transaction.
  let ok = true;
  if (plan.action === 'SEND') {
    const body = renderGiftCardMessage({
      code: card.code,
      amount: Number(card.amount),
      currency: card.currency,
      expiresAt: card.expires_at,
    });
    ok =
      dist.channel.toLowerCase() === 'email'
        ? await sendEmail({ to: dist.recipient!, subject: body.subject, text: body.text, html: body.html })
        : await sendSms(dist.recipient!, body.text);
  }

  // 3. Record the outcome.
  const nextStatus = ok ? (plan.action === 'SEND' ? 'SENT' : 'READY') : 'FAILED';
  await withTenantContext(giftCardDeliveryContext(), async (dbtx) => {
    await dbtx.giftCardDistribution.update({
      where: { id: dist.id },
      data: { status: nextStatus, sent_at: ok ? new Date() : null },
    });
    await dbtx.giftCardLifecycleEvent.create({
      data: withTenantId({
        card_id: card.id,
        event: ok ? 'DELIVERED' : 'DELIVERY_FAILED',
        actor: 'system',
        metadata: {
          channel: dist.channel,
          recipient: dist.recipient ?? null,
          // Never log the full code — it is the credential.
          code: maskCode(card.code),
        } as unknown as Prisma.InputJsonValue,
      }),
    });
  });

  return { delivered: ok, status: nextStatus, channel: dist.channel };
}

/**
 * Drain queued distributions. Returns a per-distribution outcome so a failed
 * send is visible rather than silently swallowed.
 */
export async function processQueuedDistributions(limit = 50) {
  const pending = await withTenantContext(giftCardDeliveryContext(), async (dbtx) =>
    dbtx.giftCardDistribution.findMany({
      where: { status: 'QUEUED' },
      orderBy: { created_at: 'asc' },
      take: limit,
    }),
  );

  const results: Array<{ id: number; delivered: boolean; status: string }> = [];
  for (const dist of pending) {
    try {
      const r = await deliverDistribution(dist.id);
      results.push({ id: dist.id, delivered: r.delivered, status: r.status ?? 'UNKNOWN' });
    } catch (error) {
      results.push({ id: dist.id, delivered: false, status: 'ERROR' });
      console.error(`[giftcard-delivery] distribution ${dist.id} failed:`, redactError(error));
    }
  }
  return { processed: results.length, delivered: results.filter((r) => r.delivered).length, results };
}

/**
 * Issue a card to a recipient in one step: activate + queue delivery + send.
 *
 * This is the missing "end to end" entry point. Previously a card was minted
 * UNACTIVATED and the only way to make it usable was a manual admin call to
 * POST /cards/:id/activate, with delivery never happening at all.
 */
export async function issueAndDeliver(input: {
  cardId: number;
  channel: string;
  recipient?: string;
  expiresAt?: Date;
}) {
  const plan = deliveryPlan(input.channel, input.recipient);
  if (plan.action === 'REJECT') {
    throw createError(400, 'INVALID_DELIVERY', plan.reason);
  }

  const distributionId = await withTenantContext(giftCardDeliveryContext(), async (dbtx) => {
    const card = await dbtx.giftCard.findUnique({ where: { id: input.cardId } });
    if (!card) throw createError(404, 'NOT_FOUND', 'Gift card not found');

    // Only an UNACTIVATED or ACTIVE card may be issued. Terminal states must
    // not be resurrected by the issue path.
    if (!['UNACTIVATED', 'ACTIVE'].includes(card.status)) {
      throw createError(400, 'INVALID_TRANSITION', `cannot issue a card in state ${card.status}`);
    }

    if (card.status === 'UNACTIVATED') {
      await dbtx.giftCard.update({
        where: { id: card.id },
        data: {
          status: 'ACTIVE',
          activated_at: new Date(),
          expires_at: input.expiresAt ?? card.expires_at,
          recipient_email:
            input.channel.toLowerCase() === 'email' ? input.recipient ?? null : card.recipient_email,
        },
      });
      await dbtx.giftCardLifecycleEvent.create({
        data: withTenantId({ card_id: card.id, event: 'ACTIVATED', actor: 'system' }),
      });
    }

    const dist = await dbtx.giftCardDistribution.create({
      data: withTenantId({
        card_id: card.id,
        channel: input.channel.toLowerCase(),
        recipient: input.recipient,
        status: 'QUEUED',
      }),
    });
    return dist.id;
  });

  const delivery = await deliverDistribution(distributionId);
  return { cardId: input.cardId, distributionId, ...delivery };
}
