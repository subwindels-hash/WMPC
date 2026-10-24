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

// ============================================================
// PREMIUM DELIVERY PACKAGE (2026-10-24)
//
// A purchased WMPC Gift Card is delivered as a complete package: front image,
// back image, value/currency, serial, order reference, QR verification link,
// redemption instructions, expiry and region restrictions.
//
// Credentials are NOT part of the package. The card code and PIN are revealed
// only through the authenticated endpoint in giftCardStore.service
// (`revealGiftCardCredentials`), so a screenshot, a shared link, a cached API
// response or an image URL can never expose them.
// ============================================================

export interface GiftCardPackage {
  card_id: number;
  serial: string | null;
  status: string;
  raw_status: string;
  product_name: string;
  issuer: string;
  theme: { key: string; name: string; description: string };
  value: { amount: number; currency: string; formatted: string };
  balance: { amount: number; formatted: string };
  issued_at: string | null;
  expires_at: string | null;
  expiry_label: string;
  region: { code: string; name: string; restriction_note: string | null };
  order: { id: number | null; order_number: string | null; paid_at: string | null };
  front_image_url: string;
  back_image_url: string;
  qr: { payload: string | null; image_url: string };
  barcode: { payload: string; image_url: string };
  redemption_instructions: string[];
  support_url: string;
  credentials: { reveal_required: true; endpoint: string; pin_required: boolean };
  gift: { recipient_name: string | null; recipient_email: string | null; sender_name: string | null; message: string | null };
  claimable: boolean;
}

/** Render (idempotently) and persist a card's premium front/back artwork. */
export async function ensureGiftCardArtworkPaths(cardId: number): Promise<{ front_key: string; back_key: string }> {
  const card = await withTenantContext(giftCardDeliveryContext(), async (dbtx) => dbtx.giftCard.findUnique({ where: { id: cardId } }));
  if (!card) throw createError(404, 'NOT_FOUND', 'Gift card not found');
  if (card.front_image_path && card.back_image_path) {
    return { front_key: card.front_image_path, back_key: card.back_image_path };
  }

  const [purchase, region, product] = await withTenantContext(giftCardDeliveryContext(), async (dbtx) => {
    const [p, r, prod] = await Promise.all([
      dbtx.giftCardPurchase.findFirst({ where: { card_id: card.id } }),
      card.region_code ? dbtx.giftCardRegion.findUnique({ where: { country_code: card.region_code } }) : Promise.resolve(null),
      card.product_id ? dbtx.giftCardProduct.findUnique({ where: { id: card.product_id } }) : Promise.resolve(null),
    ]);
    return [p, r, prod] as const;
  });
  const order = purchase
    ? await withTenantContext(giftCardDeliveryContext(), async (dbtx) => dbtx.order.findUnique({ where: { id: purchase.order_id }, select: { order_number: true } }))
    : null;

  const { renderCardArtwork, saveCardArtwork } = await import('./giftCardArtwork.service.js');
  const { maskGiftCardCode, maskGiftCardPin } = await import('./giftCardDesign.js');
  const { buildRestrictionSummary } = await import('./giftCardCatalog.service.js');

  const base = env.FRONTEND_URL.replace(/\/+$/, '');
  // The QR encodes a non-guessable reference (128-bit), never the code/PIN.
  const { generateQrReference } = await import('./giftCardSecrets.js');
  const qrReference: string = card.qr_reference ?? generateQrReference();
  const qrPayload = `${base}/gift-cards/verify/${encodeURIComponent(qrReference)}`;
  const artwork = await renderCardArtwork({
    productName: product?.name ?? 'WMPC Gift Card',
    issuer: product?.issuer ?? 'WINDELS Marketplace Community (WMPC)',
    cardNumber: card.card_number ?? `WMPC-GC-${card.id}`,
    amount: Number(card.amount),
    currency: card.currency,
    themeKey: card.theme_key ?? 'PREMIUM_BLACK',
    recipientName: card.recipient_name,
    message: card.recipient_message,
    expiresAt: card.expires_at,
    orderNumber: order?.order_number ?? null,
    regionRestrictions: buildRestrictionSummary({
      countryName: region?.country_name ?? 'Global',
      currency: card.currency,
      note: region?.restriction_note ?? null,
      redemptionEnabled: region ? region.redemption_enabled : true,
    }),
    redemptionUrl: product?.redemption_url ?? `${base}/gift-cards`,
    supportUrl: product?.support_url ?? `${base}/help`,
    issuedAt: card.issued_at,
    // Masked on the artwork by design: the printed back never carries the
    // redeemable secret.
    codeMasked: maskGiftCardCode(card.code),
    pinMasked: card.pin_hash || card.pin_encrypted ? maskGiftCardPin('000000') : maskGiftCardPin(null),
    qrPayload,
    barcodePayload: card.card_number ?? `WMPC-GC-${card.id}`,
  });
  const saved = await saveCardArtwork(card.id, artwork, card.artwork_version ?? 1);

  await withTenantContext(giftCardDeliveryContext(), async (dbtx) => {
    await dbtx.giftCard.update({
      where: { id: card.id },
      data: { front_image_path: saved.front_key, back_image_path: saved.back_key, qr_reference: qrReference },
    });
  });
  return saved;
}

/**
 * Build the delivery package for an authorised caller (owner or admin).
 * Contains NO credentials — `credentials.reveal_required` is always true.
 */
export async function giftCardPackageForCard(cardId: number, viewer: { userId?: number; role?: string }): Promise<GiftCardPackage> {
  const isAdmin = viewer.role === 'ADMIN' || viewer.role === 'SUPER_ADMIN';
  const card = await withTenantContext(giftCardDeliveryContext(), async (dbtx) => dbtx.giftCard.findUnique({ where: { id: cardId } }));
  if (!card) throw createError(404, 'NOT_FOUND', 'Gift card not found');
  if (!isAdmin && (card.owner_id == null || card.owner_id !== viewer.userId)) {
    throw createError(403, 'GIFT_CARD_OWNERSHIP', 'Only the card owner may view this gift card');
  }
  await ensureGiftCardArtworkPaths(card.id);

  const { formatGiftCardValue, displayStatusFromCard, resolveGiftCardTheme, maskGiftCardCode } = await import('./giftCardDesign.js');
  const [fresh, purchase, region, product, redemptions] = await withTenantContext(giftCardDeliveryContext(), async (dbtx) => {
    const [c, p, r, prod, reds] = await Promise.all([
      dbtx.giftCard.findUniqueOrThrow({ where: { id: card.id } }),
      dbtx.giftCardPurchase.findFirst({ where: { card_id: card.id } }),
      dbtx.giftCardRegion.findUnique({ where: { country_code: card.region_code ?? 'US' } }),
      card.product_id ? dbtx.giftCardProduct.findUnique({ where: { id: card.product_id } }) : Promise.resolve(null),
      dbtx.giftCardRedemption.findMany({ where: { card_id: card.id, status: { in: ['COMPLETED', 'PARTIAL'] } } }),
    ]);
    return [c, p, r, prod, reds] as const;
  });
  const order = purchase
    ? await withTenantContext(giftCardDeliveryContext(), async (dbtx) => dbtx.order.findUnique({ where: { id: purchase.order_id }, select: { id: true, order_number: true, paid_at: true } }))
    : null;
  const redeemed = redemptions.reduce((sum, r) => sum + Number(r.amount), 0);
  const balance = Math.round((Number(fresh.amount) - redeemed) * 100) / 100;
  const theme = resolveGiftCardTheme(fresh.theme_key ?? undefined);
  const apiBase = '/api/v1/gift-cards/store';
  const qrImageUrl = `${apiBase}/cards/${fresh.id}/qr.png`;
  const barcodeUrl = `${apiBase}/cards/${fresh.id}/barcode.png`;
  const expiryLabel = fresh.expires_at ? `Valid until ${new Date(fresh.expires_at).toISOString().slice(0, 10)}` : 'No expiry';

  return {
    card_id: fresh.id,
    serial: fresh.card_number,
    status: displayStatusFromCard(fresh.status, balance, Number(fresh.amount)),
    raw_status: fresh.status,
    product_name: product?.name ?? 'WMPC Gift Card',
    issuer: product?.issuer ?? 'WINDELS Marketplace Community (WMPC)',
    theme: { key: theme.key, name: theme.name, description: theme.description },
    value: { amount: Number(fresh.amount), currency: fresh.currency, formatted: formatGiftCardValue(Number(fresh.amount), fresh.currency) },
    balance: { amount: balance, formatted: formatGiftCardValue(balance, fresh.currency) },
    issued_at: fresh.issued_at ? fresh.issued_at.toISOString() : null,
    expires_at: fresh.expires_at ? fresh.expires_at.toISOString() : null,
    expiry_label: expiryLabel,
    region: {
      code: fresh.region_code ?? 'GLOBAL',
      name: region?.country_name ?? 'Global',
      restriction_note: region?.restriction_note ?? null,
    },
    order: { id: order?.id ?? null, order_number: order?.order_number ?? null, paid_at: order?.paid_at ? order.paid_at.toISOString() : null },
    front_image_url: `${apiBase}/cards/${fresh.id}/front.png`,
    back_image_url: `${apiBase}/cards/${fresh.id}/back.png`,
    qr: { payload: fresh.qr_reference ? `${env.FRONTEND_URL.replace(/\/+$/, '')}/gift-cards/verify/${encodeURIComponent(fresh.qr_reference)}` : null, image_url: qrImageUrl },
    barcode: { payload: fresh.card_number ?? '', image_url: barcodeUrl },
    redemption_instructions: [
      'Sign in to your WMPC account at windelslife.com.',
      'Open Account → WMPC Gift Cards to view this card.',
      'Choose “Apply at checkout” to use the balance on an eligible order, or “Redeem to WMPC Wallet”.',
      'Reveal the card code only when you are ready to spend it.',
      `Issued in ${fresh.currency}. Redeemable in ${region?.country_name ?? 'the card’s region'} only.`,
    ],
    support_url: product?.support_url ?? `${env.FRONTEND_URL.replace(/\/+$/, '')}/help`,
    credentials: {
      reveal_required: true,
      endpoint: `/api/v1/gift-cards/store/cards/${fresh.id}/reveal`,
      pin_required: Boolean(fresh.pin_hash || fresh.pin_encrypted),
    },
    gift: {
      recipient_name: fresh.recipient_name,
      recipient_email: fresh.recipient_email,
      sender_name: purchase?.sender_name ?? null,
      message: fresh.recipient_message,
    },
    claimable: Boolean(fresh.claim_token_hash && !fresh.claimed_at),
  };
}

/** Masked code preview for list surfaces (never the full credential). */
export function maskedGiftCardCodeForList(code: string): string {
  return maskCode(code);
}

/**
 * Authorised artwork stream: the same owner/admin gate as the package, then a
 * private-file read. Images never live under the public /uploads path, so a
 * leaked file URL alone yields nothing without a session.
 */
export async function readGiftCardArtworkForViewer(cardId: number, face: 'front' | 'back', viewer: { userId?: number; role?: string }): Promise<Buffer> {
  const pkg = await giftCardPackageForCard(cardId, viewer);
  const card = await withTenantContext(giftCardDeliveryContext(), async (dbtx) => dbtx.giftCard.findUnique({ where: { id: cardId } }));
  const key = face === 'front' ? card?.front_image_path : card?.back_image_path;
  if (!key) throw createError(404, 'ARTWORK_NOT_FOUND', 'Gift card artwork is not available yet');
  const { readCardArtworkFile } = await import('./giftCardArtwork.service.js');
  const buffer = await readCardArtworkFile(key);
  void pkg;
  return buffer;
}
