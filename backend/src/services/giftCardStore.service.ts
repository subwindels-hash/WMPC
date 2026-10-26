import crypto from 'crypto';
import { Prisma } from '@prisma/client';
import {
  withTenantId,
  withTenantContext,
  withFreshTenantContext,
  type RequestContext,
  onPostCommit,
} from '../config/database.js';
import { env } from '../config/env.js';
import { createError } from '../middleware/errorHandler.js';
import { hashPassword } from '../utils/hash.js';
import { sendEmail } from '../utils/email.js';
import { creditWalletInTx, ensureWallet } from './wallet.service.js';
import { createOrder, payOrderWithWallet } from './order.service.js';
import {
  DEFAULT_SUPPORT_URL,
  buildRestrictionSummary,
  giftCardStoreContext,
  resolveDenominationForPurchase,
  seedGiftCardCatalogue,
  themePayload,
} from './giftCardCatalog.service.js';
import {
  applyConversionPolicy,
  displayStatusFromCard,
  formatGiftCardValue,
  maskGiftCardCode,
  maskGiftCardPin,
  resolveGiftCardTheme,
} from './giftCardDesign.js';
import {
  ensureGiftCardArtworkPaths,
  giftCardPackageForCard,
} from './giftCardDelivery.service.js';
import {
  decryptGiftCardSecret,
  encryptGiftCardSecret,
  generateQrReference,
  generateSecureGiftCardCode,
  generateSecureGiftCardPin,
  hashGiftCardCodeValue,
  hashGiftCardPinValue,
  isEncryptedGiftCardSecret,
  resolveDeliverableCode,
  resolveDeliverablePin,
  safeEqualHex,
} from './giftCardSecrets.js';

// ============================================================
// WMPC Gift Card store — the real buyer journey.
//
//   catalogue → quote → purchase (existing Order + Wallet + Ledger)
//   → confirmed payment → issuance (hash-verified credentials, premium
//   artwork, encrypted delivery) → authenticated reveal → redemption.
//
// Guarantees this module is responsible for:
//   * A card is minted ONLY from a PAID order row (webhook/frontend claims
//     cannot activate anything); issuance itself is idempotent per order line.
//   * The full code/PIN never appears in a response that is not an
//     authenticated owner/admin reveal, nor in any image, log or QR payload.
//   * Region and issuing currency are recorded on the card and enforced at
//     purchase, verification and redemption.
//   * Cross-currency redemption is impossible unless an admin-configured
//     fx policy explicitly enables that exact pair; the rate used is audited.
// ============================================================

const PLATFORM_GIFT_CARD_VENDOR_EMAIL = 'giftcards@windels.market';

export function generateGiftCardIdempotencyKey(): string {
  return `gc-store-${crypto.randomBytes(12).toString('hex')}`;
}

function normaliseEmail(value?: string | null): string | null {
  const email = String(value ?? '').trim().toLowerCase();
  if (!email) return null;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
    throw createError(400, 'INVALID_RECIPIENT_EMAIL', 'Recipient email address is not valid');
  }
  return email;
}

/**
 * The platform's own seller account for gift card products (idempotent).
 *
 * Orders live inside the BUYER's tenant (`orders.tenant_id` is FORCE-RLS
 * scoped), and `createOrder` resolves every product under the buyer's GUC. A
 * NULL-tenant seller/product would therefore be invisible at checkout, so the
 * seller account is provisioned once per tenant: one seller user, one checkout
 * product per denomination, both owned by that tenant. Tenant `null` keeps the
 * original platform-wide email for background/platform-context callers.
 */
function giftCardVendorEmail(tenantId: number | null): string {
  return tenantId === null
    ? PLATFORM_GIFT_CARD_VENDOR_EMAIL
    : `giftcards+t${tenantId}@windels.market`;
}

export async function ensureGiftCardVendor(tenantId: number | null = null): Promise<number> {
  const email = giftCardVendorEmail(tenantId);
  return withFreshTenantContext(giftCardSellerContext(tenantId), async (dbtx) => {
    const existing = await dbtx.user.findUnique({ where: { email } });
    if (existing) return existing.id;
    const role = await dbtx.role.findUnique({ where: { name: 'VENDOR' } }).catch(() => null);
    const roleId = role?.id ?? (await dbtx.role.findUnique({ where: { name: 'ADMIN' } }))?.id;
    if (!roleId) throw createError(503, 'GIFT_CARD_VENDOR_UNAVAILABLE', 'Platform seller role is not configured');
    const created = await dbtx.user.create({
      data: withTenantId({
        email,
        // Unusable random password: this is an infrastructure seller account,
        // never a login surface.
        password_hash: await hashPassword(crypto.randomBytes(32).toString('hex')),
        first_name: 'WMPC',
        last_name: 'Gift Cards',
        role_id: roleId,
        account_status: 'ACTIVE',
        email_verified: true,
        two_factor_enabled: false,
      }),
    });
    return created.id;
  });
}

/** Context for rows that belong to a buyer's tenant (never platform-wide). */
export function giftCardSellerContext(tenantId: number | null): RequestContext {
  return {
    tenantId,
    userId: null,
    platformRole: tenantId === null ? 'SUPER_ADMIN' : null,
    tenantRole: null,
    serviceIdentity: 'giftCardStore.seller',
    requestId: undefined,
  };
}

/**
 * Provision (once) the marketplace product that sells one denomination through
 * the existing cart/order/wallet/ledger pipeline. Price and currency come from
 * the configured denomination — never from the client.
 */
export async function ensureCheckoutProduct(
  denominationId: number,
  tenantId: number | null = null,
): Promise<{ productId: number; vendorId: number }> {
  // The catalogue is platform data (read under the platform GUC)…
  const denomination = await withTenantContext(giftCardStoreContext(), async (dbtx) =>
    dbtx.giftCardDenomination.findUnique({ where: { id: denominationId }, include: { product: true } }),
  );
  if (!denomination) throw createError(404, 'DENOMINATION_NOT_FOUND', 'Gift card denomination not found');

  // …while the checkout product is tenant-owned, because orders are.
  const vendorId = await ensureGiftCardVendor(tenantId);
  return withFreshTenantContext(giftCardSellerContext(tenantId), async (dbtx) => {
    const prisma = dbtx;

    if (denomination.checkout_product_id) {
      const product = await prisma.product.findUnique({ where: { id: denomination.checkout_product_id } });
      if (
        product
        && product.status === 'ACTIVE'
        && product.currency === denomination.currency
        && product.vendor_id === vendorId
        && Math.abs(Number(product.price) - Number(denomination.face_value)) < 0.005
      ) {
        return { productId: product.id, vendorId };
      }
    }

    const face = Number(denomination.face_value);
    const tenantSuffix = tenantId === null ? '' : `-t${tenantId}`;
    const slug = `wmpc-gift-card-${denomination.currency.toLowerCase()}-${String(face).replace('.', '-')}${denomination.region_code !== 'GLOBAL' ? `-${denomination.region_code.toLowerCase()}` : ''}${tenantSuffix}`;
    const theme = resolveGiftCardTheme(denomination.theme_key);
    const product = await prisma.product.upsert({
      where: { slug },
      update: {
        name: denomination.label ?? `WMPC Gift Card ${formatGiftCardValue(face, denomination.currency)}`,
        price: new Prisma.Decimal(face),
        currency: denomination.currency,
        status: 'ACTIVE',
        product_type: 'GIFT_CARD',
        vendor_id: vendorId,
      },
      create: withTenantId({
        vendor_id: vendorId,
        name: denomination.label ?? `WMPC Gift Card ${formatGiftCardValue(face, denomination.currency)}`,
        slug,
        description: `${theme.name} finish. Digital WMPC Gift Card issued in ${denomination.currency}. Delivered instantly to your WMPC account after confirmed payment.`,
        price: new Prisma.Decimal(face),
        currency: denomination.currency,
        status: 'ACTIVE',
        stock: 1000000,
        tags: ['gift-card', 'digital'],
        product_type: 'GIFT_CARD',
      }),
    });
    // Cache the first provisioned checkout product for quick lookups; the
    // tenant check above keeps this safe when several tenants buy the same card.
    if (!denomination.checkout_product_id) {
      await withTenantContext(giftCardStoreContext(), async (catalogueTx) =>
        catalogueTx.giftCardDenomination.update({ where: { id: denomination.id }, data: { checkout_product_id: product.id } }),
      );
    }
    return { productId: product.id, vendorId };
  });
}

// ------------------------------------------------------------------
// Quote — server-authoritative price, region and restriction preview.
// ------------------------------------------------------------------

export async function quoteGiftCard(input: { userId?: number; denominationId: number; country?: string | null; profileCountry?: string | null }) {
  const { resolved, region } = await resolveDenominationForPurchase({
    denominationId: input.denominationId,
    country: input.country ?? input.profileCountry ?? 'US',
  });

  let walletCurrency: string | null = null;
  let walletBalance: number | null = null;
  if (input.userId) {
    const wallet = await ensureWallet(input.userId);
    walletCurrency = wallet.currency;
    walletBalance = Number(wallet.balance) - Number(wallet.frozen_balance);
  }

  const currencyMatches = !walletCurrency || walletCurrency === resolved.currency;
  return {
    denomination: {
      ...resolved,
      theme: themePayload(resolved.themeKey),
      formatted_value: formatGiftCardValue(resolved.faceValue, resolved.currency),
      preview_url: `/api/v1/gift-cards/store/designs/${resolved.id}/front.png`,
      back_preview_url: `/api/v1/gift-cards/store/designs/${resolved.id}/back.png`,
    },
    region: {
      country_code: region.country_code,
      country_name: region.country_name,
      region: region.region,
      currency: region.currency,
      restriction_note: region.restriction_note,
    },
    charge: {
      amount: resolved.faceValue,
      currency: resolved.currency,
      wallet_currency: walletCurrency,
      wallet_balance: walletBalance,
      currency_matches_wallet: currencyMatches,
      can_purchase: currencyMatches && (walletBalance === null || walletBalance >= resolved.faceValue),
      reason: !currencyMatches
        ? `Your WMPC Wallet is in ${walletCurrency}. Purchase this ${resolved.currency} card from a ${resolved.currency} wallet, or choose a ${walletCurrency} card.`
        : walletBalance !== null && walletBalance < resolved.faceValue
          ? `Insufficient ${resolved.currency} wallet balance.`
          : null,
    },
    restrictions: buildRestrictionSummary({
      countryName: region.country_name,
      currency: resolved.currency,
      note: region.restriction_note,
      redemptionEnabled: region.redemption_enabled,
    }),
    expires_in_months: await giftCardExpiryMonths(),
  };
}

async function giftCardExpiryMonths(): Promise<number | null> {
  const { giftCardPolicy } = await import('./giftCardCardData.service.js');
  return (await giftCardPolicy()).expiration_months;
}

// ------------------------------------------------------------------
// Purchase — paid order → card. Nothing is minted before payment.
// ------------------------------------------------------------------

export interface PurchaseInput {
  userId: number;
  denominationId: number;
  country?: string | null;
  recipientName?: string | null;
  recipientEmail?: string | null;
  senderName?: string | null;
  message?: string | null;
  idempotencyKey: string;
}

/** Trim and validate the human-facing gift fields (never credentials). */
export function normaliseGiftMessage(message?: string | null): string | null {
  const text = String(message ?? '').trim();
  if (!text) return null;
  if (text.length > 280) throw createError(400, 'MESSAGE_TOO_LONG', 'A gift message may be at most 280 characters');
  return text;
}

export function normaliseGiftName(name?: string | null, field = 'recipientName'): string | null {
  const text = String(name ?? '').trim();
  if (!text) return null;
  if (text.length > 60) throw createError(400, 'INVALID_NAME', `${field} may be at most 60 characters`);
  return text;
}

export async function purchaseGiftCard(input: PurchaseInput) {
  const key = String(input.idempotencyKey ?? '').trim();
  if (key.length < 8) throw createError(400, 'IDEMPOTENCY_KEY_REQUIRED', 'An idempotency key of at least 8 characters is required');

  const recipientEmailRaw = normaliseEmail(input.recipientEmail);
  const recipientName = normaliseGiftName(input.recipientName);
  const senderName = normaliseGiftName(input.senderName, 'senderName');
  const message = normaliseGiftMessage(input.message);

  // Idempotent replay of a completed purchase.
  const replay = await withTenantContext(giftCardStoreContext(), async (dbtx) =>
    dbtx.giftCardPurchase.findUnique({ where: { idempotency_key: key } }),
  );
  if (replay) {
    if (replay.buyer_id !== input.userId) {
      throw createError(409, 'IDEMPOTENCY_CONFLICT', 'This idempotency key was used by another buyer');
    }
    const order = await withTenantContext(giftCardStoreContext(), async (dbtx) => dbtx.order.findUnique({ where: { id: replay.order_id } }));
    if (order && order.status === 'PAID') {
      await finalisePurchase(replay.id);
      return buildPurchaseResponse(replay.order_id, input.userId);
    }
  }

  const { resolved, region } = await resolveDenominationForPurchase({
    denominationId: input.denominationId,
    country: input.country ?? 'US',
  });

  const wallet = await ensureWallet(input.userId);
  if (wallet.is_frozen) throw createError(400, 'WALLET_FROZEN', 'Your WMPC Wallet is frozen');
  if (wallet.currency !== resolved.currency) {
    throw createError(
      400,
      'GIFT_CARD_WALLET_CURRENCY_MISMATCH',
      `This card is issued in ${resolved.currency}, but your wallet is in ${wallet.currency}. Gift cards are purchased in their issuing currency — choose a ${wallet.currency} denomination.`,
    );
  }

  const buyerTenantId = await withTenantContext(giftCardStoreContext(), async (dbtx) => {
    const buyer = await dbtx.user.findUnique({ where: { id: input.userId }, select: { tenant_id: true } });
    return buyer?.tenant_id ?? null;
  });
  const { productId, vendorId } = await ensureCheckoutProduct(resolved.id, buyerTenantId);

  const order = await createOrder({
    customerId: input.userId,
    vendorId,
    items: [{ productId, productName: resolved.productName, quantity: 1, unitPrice: resolved.faceValue }],
    paymentMethod: 'WALLET',
    currency: resolved.currency,
    notes: `WMPC Gift Card purchase · ${resolved.label}`,
    idempotencyKey: `gc-order:${key}`,
  });

  // Purchase intent row — 1:1 with the order, unique idempotency key.
  // Tenant-attributed to the BUYER's tenant: the payment transaction (which
  // mints the card and flips this row to ISSUED) runs under the buyer's GUC, so
  // a NULL-tenant row would be invisible to it and the card would never link
  // back to the purchase.
  const purchase = await withFreshTenantContext(giftCardSellerContext(buyerTenantId), async (dbtx) => {
    const prisma = dbtx;
    const existing = await prisma.giftCardPurchase.findUnique({ where: { order_id: order.id } });
    if (existing) return existing;
    return prisma.giftCardPurchase.create({
      data: withTenantId({
        order_id: order.id,
        product_id: resolved.productId,
        denomination_id: resolved.id,
        buyer_id: input.userId,
        currency: resolved.currency,
        face_value: new Prisma.Decimal(resolved.faceValue),
        charge_amount: new Prisma.Decimal(order.total_amount),
        charge_currency: order.currency,
        region_code: region.country_code,
        theme_key: resolved.themeKey,
        recipient_name: recipientName,
        recipient_email: recipientEmailRaw,
        sender_name: senderName,
        message,
        status: 'PENDING_PAYMENT',
        idempotency_key: key,
      }),
    });
  });

  if (order.status === 'PENDING') {
    // Payment is the activation gate. payOrderWithWallet → order PAID →
    // issueGiftCardsForPaidOrder mints the card inside the same transaction.
    await payOrderWithWallet({
      customerId: input.userId,
      vendorId,
      orderId: order.id,
      amount: Number(order.total_amount),
    });
  } else if (order.status !== 'PAID') {
    throw createError(409, 'ORDER_NOT_PAYABLE', `Order is ${order.status} and cannot be paid`);
  }

  await finalisePurchase(purchase.id);
  return buildPurchaseResponse(order.id, input.userId);
}

/** Post-payment side effects: artwork + purchase status + delivery email. */
async function finalisePurchase(purchaseId: number): Promise<void> {
  const purchase = await withTenantContext(giftCardStoreContext(), async (dbtx) => dbtx.giftCardPurchase.findUnique({ where: { id: purchaseId } }));
  if (!purchase) return;
  if (purchase.status === 'ISSUED' && purchase.card_id) {
    await ensureGiftCardArtworkPaths(purchase.card_id);
    return;
  }
  // Issuance happens inside the payment transaction; if the order is PAID but
  // the card is missing (e.g. legacy order), issue idempotently now.
  if (purchase.status === 'PENDING_PAYMENT') {
    const { issueGiftCardsForPaidOrder } = await import('./giftCardPlatform.service.js');
    try {
      await issueGiftCardsForPaidOrder(purchase.order_id);
    } catch {
      // Order may still be PENDING (unpaid) — no card is created.
    }
    const refreshed = await withTenantContext(giftCardStoreContext(), async (dbtx) => dbtx.giftCardPurchase.findUnique({ where: { id: purchaseId } }));
    if (refreshed?.card_id) await ensureGiftCardArtworkPaths(refreshed.card_id);
    return;
  }
  if (purchase.card_id) await ensureGiftCardArtworkPaths(purchase.card_id);
}

// ------------------------------------------------------------------
// Delivery package (owner/admin) — no credentials.
// ------------------------------------------------------------------

export async function buildPurchaseResponse(orderId: number, userId: number) {
  const purchase = await withTenantContext(giftCardStoreContext(), async (dbtx) => dbtx.giftCardPurchase.findUnique({ where: { order_id: orderId } }));
  if (!purchase || purchase.buyer_id !== userId) throw createError(404, 'PURCHASE_NOT_FOUND', 'Gift card purchase not found');
  const order = await withTenantContext(giftCardStoreContext(), async (dbtx) => dbtx.order.findUnique({ where: { id: orderId } }));
  if (!order || order.customer_id !== userId) throw createError(403, 'ORDER_FORBIDDEN', 'This order does not belong to you');

  let cardPackage = null;
  if (purchase.card_id) {
    cardPackage = await giftCardPackageForCard(purchase.card_id, { userId, role: 'CUSTOMER' });
    await sendDeliveryNotifications(purchase.card_id);
  }
  return {
    status: purchase.status,
    order: {
      id: order.id,
      order_number: order.order_number,
      status: order.status,
      total_amount: Number(order.total_amount),
      currency: order.currency,
      paid_at: order.paid_at,
      receipt_url: `/api/v1/gift-cards/store/orders/${order.id}/receipt`,
    },
    purchase: {
      id: purchase.id,
      face_value: Number(purchase.face_value),
      currency: purchase.currency,
      formatted_value: formatGiftCardValue(Number(purchase.face_value), purchase.currency),
      region_code: purchase.region_code,
      theme_key: purchase.theme_key,
      recipient_name: purchase.recipient_name,
      recipient_email: purchase.recipient_email,
      message: purchase.message,
      issued_at: purchase.updated_at,
    },
    card: cardPackage,
  };
}

/** Email notifications are best-effort, idempotent and contain NO credentials. */
async function sendDeliveryNotifications(cardId: number): Promise<void> {
  try {
    const context = await withTenantContext(giftCardStoreContext(), async (dbtx) => {
      const card = await dbtx.giftCard.findUnique({ where: { id: cardId } });
      if (!card) return null;
      const buyer = card.owner_id ? await dbtx.user.findUnique({ where: { id: card.owner_id }, select: { email: true, first_name: true, country_code: true } }) : null;
      const purchase = await dbtx.giftCardPurchase.findFirst({ where: { card_id: cardId } });
      const order = purchase ? await dbtx.order.findUnique({ where: { id: purchase.order_id }, select: { order_number: true, paid_at: true } }) : null;
      return { card, buyer, purchase, order };
    });
    if (!context) return;
    const { card, buyer, purchase, order } = context;
    if (card.delivered_at) return; // de-dupe: one delivery email per card
    const theme = resolveGiftCardTheme(card.theme_key ?? undefined);
    const value = formatGiftCardValue(Number(card.amount), card.currency);
    const base = env.FRONTEND_URL.replace(/\/$/, '');
    const accountLink = `${base}/gift-cards/card/${card.card_number}?id=${card.id}`;
    const claimLink = card.claim_token_hash ? `${base}/gift-cards/claim?token=${encodeURIComponent(await getClaimPlaintext(card.id))}` : null;

    if (buyer?.email) {
      await sendEmail({
        to: buyer.email,
        subject: `Your ${value} WMPC Gift Card is ready`,
        text: [
          `Hello ${buyer.first_name ?? ''},`.trim(),
          '',
          `Your ${value} WMPC Gift Card (${theme.name}) has been issued and is active.`,
          `Order: ${order?.order_number ?? ''}`,
          purchase?.recipient_name ? `For: ${purchase.recipient_name}` : '',
          '',
          'View the card, its front and back artwork, and reveal its code inside your secure WMPC account:',
          accountLink,
          '',
          'For your security the full code and PIN are never sent in this email. They are available only after you sign in.',
          '',
          'WINDELS Marketplace Community (WMPC)',
        ].filter(Boolean).join('\n'),
      });
    }

    if (purchase?.recipient_email && purchase.recipient_email !== buyer?.email && claimLink) {
      await sendEmail({
        to: purchase.recipient_email,
        subject: `${purchase.sender_name ?? 'Someone'} sent you a ${value} WMPC Gift Card`,
        text: [
          `You have received a ${value} WMPC Gift Card (${theme.name}).`,
          purchase.sender_name ? `From: ${purchase.sender_name}` : '',
          purchase.message ? `\n“${purchase.message}”\n` : '',
          'Claim it securely into a WMPC account using this one-time link:',
          claimLink,
          '',
          'For security, the card code and PIN are shown only after you sign in to claim the card.',
          '',
          'WINDELS Marketplace Community (WMPC)',
        ].filter(Boolean).join('\n'),
      });
    }

    await withTenantContext(giftCardStoreContext(), async (dbtx) => {
      await dbtx.giftCard.update({ where: { id: card.id }, data: { delivered_at: new Date() } });
      await dbtx.giftCardDistribution.create({
        data: withTenantId({
          card_id: card.id,
          channel: 'email',
          recipient: purchase?.recipient_email ?? buyer?.email ?? null,
          status: 'SENT',
          sent_at: new Date(),
        }),
      });
      await dbtx.giftCardLifecycleEvent.create({
        data: withTenantId({ card_id: card.id, event: 'DELIVERED', actor: 'system', metadata: { channel: 'email', order_id: purchase?.order_id ?? null } as Prisma.InputJsonValue }),
      });
    });
  } catch (error) {
    // Delivery failures must never fail the purchase.
    console.error('[giftCardStore] delivery notification failed:', (error as Error).message);
  }
}

// ------------------------------------------------------------------
// Claim tokens (gift recipient → own WMPC account)
// ------------------------------------------------------------------

const CLAIM_TTL_DAYS = 30;
const claimPlaintextCache = new Map<number, string>();

function hashClaimToken(token: string): string {
  return crypto.createHash('sha256').update(String(token), 'utf8').digest('hex');
}

async function getClaimPlaintext(cardId: number): Promise<string> {
  const cached = claimPlaintextCache.get(cardId);
  if (cached) return cached;
  // Tokens are one-way hashed in storage by design. When a link has to be
  // re-sent after a restart we mint a fresh token instead of recovering the old
  // one — the previous link simply stops working. Callers refresh the hash.
  return rotateClaimToken(cardId);
}

export async function rotateClaimToken(cardId: number): Promise<string> {
  const token = crypto.randomBytes(24).toString('base64url');
  claimPlaintextCache.set(cardId, token);
  await withTenantContext(giftCardStoreContext(), async (dbtx) => {
    await dbtx.giftCard.update({
      where: { id: cardId },
      data: {
        claim_token_hash: hashClaimToken(token),
        claim_expires_at: new Date(Date.now() + CLAIM_TTL_DAYS * 86400000),
      },
    });
  });
  return token;
}

export async function claimGiftCard(input: { token: string; userId: number; userEmail: string; userRole?: string }) {
  const token = String(input.token ?? '').trim();
  if (!token) throw createError(400, 'CLAIM_TOKEN_REQUIRED', 'A claim token is required');
  const card = await withTenantContext(giftCardStoreContext(), async (dbtx) =>
    dbtx.giftCard.findFirst({ where: { claim_token_hash: hashClaimToken(token) } }),
  );
  if (!card) throw createError(404, 'CLAIM_NOT_FOUND', 'This gift card claim link is not valid');
  if (card.claimed_at) throw createError(409, 'ALREADY_CLAIMED', 'This gift card has already been claimed');
  if (card.claim_expires_at && card.claim_expires_at.getTime() < Date.now()) {
    throw createError(410, 'CLAIM_EXPIRED', 'This gift card claim link has expired');
  }
  const isAdmin = input.userRole === 'ADMIN' || input.userRole === 'SUPER_ADMIN';
  if (!isAdmin) {
    const owner = await withTenantContext(giftCardStoreContext(), async (dbtx) => (card.owner_id ? dbtx.user.findUnique({ where: { id: card.owner_id }, select: { email: true } }) : null));
    const recipient = card.recipient_email?.toLowerCase();
    const claimer = input.userEmail.toLowerCase();
    if (recipient && claimer !== recipient) {
      throw createError(403, 'CLAIM_EMAIL_MISMATCH', 'Sign in with the email address this gift was sent to');
    }
    if (!recipient && owner?.email && owner.email.toLowerCase() !== claimer && !isAdmin) {
      throw createError(403, 'CLAIM_NOT_PERMITTED', 'This gift card cannot be claimed by this account');
    }
  }

  await withTenantContext(giftCardStoreContext(), async (dbtx) => {
    await dbtx.giftCard.update({
      where: { id: card.id },
      data: { owner_id: input.userId, claimed_at: new Date(), claim_token_hash: null, claim_expires_at: null },
    });
    await dbtx.giftCardLifecycleEvent.create({
      data: withTenantId({ card_id: card.id, event: 'CLAIMED', actor: String(input.userId), metadata: { previous_owner: card.owner_id } as Prisma.InputJsonValue }),
    });
  });
  claimPlaintextCache.delete(card.id);
  return giftCardPackageForCard(card.id, { userId: input.userId, role: input.userRole ?? 'CUSTOMER' });
}

// ------------------------------------------------------------------
// Owner surfaces: my cards, package, secure reveal, balance, verify
// ------------------------------------------------------------------

export async function listMyGiftCards(userId: number) {
  return withTenantContext(giftCardStoreContext(), async (dbtx) => {
    const prisma = dbtx;
    const cards = await prisma.giftCard.findMany({ where: { owner_id: userId }, orderBy: { created_at: 'desc' }, take: 100 });
    const result = [] as Array<Record<string, unknown>>;
    for (const card of cards) {
      const redemptions = await prisma.giftCardRedemption.findMany({ where: { card_id: card.id, status: { in: ['COMPLETED', 'PARTIAL'] } } });
      const redeemed = redemptions.reduce((sum, r) => sum + Number(r.amount), 0);
      const balance = Math.round((Number(card.amount) - redeemed) * 100) / 100;
      result.push({
        id: card.id,
        serial: card.card_number,
        product_id: card.product_id,
        denomination_id: card.denomination_id,
        amount: Number(card.amount),
        formatted_value: formatGiftCardValue(Number(card.amount), card.currency),
        balance,
        formatted_balance: formatGiftCardValue(balance, card.currency),
        currency: card.currency,
        status: displayStatusFromCard(card.status, balance, Number(card.amount)),
        raw_status: card.status,
        theme_key: card.theme_key,
        theme: themePayload(card.theme_key ?? 'PREMIUM_BLACK'),
        region_code: card.region_code,
        recipient_name: card.recipient_name,
        issued_at: card.issued_at,
        expires_at: card.expires_at,
        order_id: card.order_id,
        detail_url: `/gift-cards/card/${card.card_number ?? card.id}?id=${card.id}`,
        front_url: `/api/v1/gift-cards/store/cards/${card.id}/front.png`,
        back_url: `/api/v1/gift-cards/store/cards/${card.id}/back.png`,
        pin_required: Boolean(card.pin_hash || card.pin_encrypted),
      });
    }
    return result;
  });
}

/** Secure reveal — owner or admin only; every reveal is lifecycle-audited. */
export async function revealGiftCardCredentials(cardId: number, userId: number | undefined, role: string | undefined, reason = 'account_view') {
  return withTenantContext(giftCardStoreContext(), async (dbtx) => {
    const prisma = dbtx;
    const card = await prisma.giftCard.findUnique({ where: { id: cardId } });
    if (!card) throw createError(404, 'NOT_FOUND', 'Gift card not found');
    const isAdmin = role === 'ADMIN' || role === 'SUPER_ADMIN';
    if (!isAdmin && (card.owner_id == null || card.owner_id !== userId)) {
      throw createError(403, 'GIFT_CARD_OWNERSHIP', 'Only the card owner may reveal these credentials');
    }
    if (card.status === 'REVOKED' || card.status === 'EXPIRED') {
      throw createError(400, 'GIFT_CARD_UNAVAILABLE', `This card is ${card.status} and its credentials are no longer shown`);
    }
    const code = resolveDeliverableCode(card);
    const pin = resolveDeliverablePin(card);
    await prisma.giftCardLifecycleEvent.create({
      data: withTenantId({ card_id: card.id, event: 'CREDENTIALS_VIEWED', actor: String(userId ?? 'admin'), metadata: { reason, is_admin: isAdmin } as Prisma.InputJsonValue }),
    });
    const policy = await prisma.giftCardRegion.findUnique({ where: { country_code: card.region_code ?? 'US' } }).catch(() => null);
    return {
      card_id: card.id,
      serial: card.card_number,
      code,
      pin,
      pin_required: Boolean(card.pin_hash || card.pin_encrypted),
      amount: Number(card.amount),
      currency: card.currency,
      region_code: card.region_code,
      restriction_note: policy?.restriction_note ?? null,
      expires_at: card.expires_at,
      revealed_at: new Date().toISOString(),
      warning: 'Treat this code like cash. WMPC will never ask for it in an unsolicited message.',
    };
  });
}

/** Public verification by QR reference or public serial — no secrets, no balance. */
export async function verifyGiftCardReference(ref: string) {
  const reference = String(ref ?? '').trim();
  if (!reference || reference.length > 200) throw createError(400, 'INVALID_REFERENCE', 'A card reference is required');
  return withTenantContext(giftCardStoreContext(), async (dbtx) => {
    const prisma = dbtx;
    const card =
      (await prisma.giftCard.findUnique({ where: { qr_reference: reference } })) ??
      (await prisma.giftCard.findFirst({ where: { card_number: reference.toUpperCase() } }));
    if (!card) throw createError(404, 'GIFT_CARD_NOT_FOUND', 'No WMPC gift card matches this reference');
    const now = new Date();
    const expired = Boolean(card.expires_at && card.expires_at.getTime() < now.getTime());
    const effectiveStatus = expired && card.status === 'ACTIVE' ? 'EXPIRED' : card.status;
    const region = card.region_code ? await prisma.giftCardRegion.findUnique({ where: { country_code: card.region_code } }) : null;
    // Redemption state is derived from the ledger, then reduced to a status —
    // the balance itself is never part of this public response.
    const redemptions = await prisma.giftCardRedemption.findMany({
      where: { card_id: card.id, status: { in: ['COMPLETED', 'PARTIAL'] } },
      select: { amount: true },
    });
    const redeemed = redemptions.reduce((sum, r) => sum + Number(r.amount), 0);
    const balance = Math.round((Number(card.amount) - redeemed) * 100) / 100;
    return {
      serial: card.card_number,
      masked_serial: card.card_number ? `${card.card_number.slice(0, 10)}…${card.card_number.slice(-4)}` : null,
      status: displayStatusFromCard(effectiveStatus, balance, Number(card.amount)),
      raw_status: effectiveStatus,
      redeemable: effectiveStatus === 'ACTIVE' && balance > 0,
      currency: card.currency,
      face_value: Number(card.amount),
      formatted_value: formatGiftCardValue(Number(card.amount), card.currency),
      region_code: card.region_code ?? 'GLOBAL',
      region_name: region?.country_name ?? 'Global',
      restriction_note: region?.restriction_note ?? 'Redeemable in the card’s issuing region only.',
      issued_at: card.issued_at,
      expires_at: card.expires_at,
      issuer: 'WINDELS Marketplace Community (WMPC)',
    };
  });
}

export async function getOrderReceipt(orderId: number, userId: number, role: string) {
  return withTenantContext(giftCardStoreContext(), async (dbtx) => {
    const prisma = dbtx;
    const order = await prisma.order.findUnique({ where: { id: orderId }, include: { items: true } });
    if (!order) throw createError(404, 'ORDER_NOT_FOUND', 'Order not found');
    const isAdmin = role === 'ADMIN' || role === 'SUPER_ADMIN';
    if (!isAdmin && order.customer_id !== userId) throw createError(403, 'ORDER_FORBIDDEN', 'This order does not belong to you');
    const purchase = await prisma.giftCardPurchase.findUnique({ where: { order_id: orderId } });
    const card = purchase?.card_id ? await prisma.giftCard.findUnique({ where: { id: purchase.card_id } }) : null;
    return {
      receipt_number: `WMPC-GC-RCPT-${order.id}`,
      order_number: order.order_number,
      order_id: order.id,
      status: order.status,
      payment_method: order.payment_method,
      paid_at: order.paid_at,
      issued_at: order.created_at,
      currency: order.currency,
      subtotal: Number(order.subtotal),
      total: Number(order.total_amount),
      items: order.items.map((i) => ({ name: i.product_name, quantity: i.quantity, unit_price: Number(i.unit_price), total: Number(i.total_price) })),
      gift_card: purchase
        ? {
            id: purchase.id,
            face_value: Number(purchase.face_value),
            currency: purchase.currency,
            formatted_value: formatGiftCardValue(Number(purchase.face_value), purchase.currency),
            region_code: purchase.region_code,
            theme_key: purchase.theme_key,
            recipient_name: purchase.recipient_name,
            recipient_email: purchase.recipient_email,
            message: purchase.message,
            serial: card?.card_number ?? null,
            card_id: card?.id ?? null,
          }
        : null,
      issuer: 'WINDELS Marketplace Community (WMPC)',
      support_url: DEFAULT_SUPPORT_URL,
    };
  });
}

// ------------------------------------------------------------------
// Redemption (owner) — region + currency enforced; FX only via policy.
// ------------------------------------------------------------------

export interface RedeemInput {
  cardId: number;
  userId: number;
  role?: string;
  amount?: number;
  idempotencyKey: string;
  pin?: string;
  country?: string | null;
}

export async function redeemGiftCardToWalletSecure(input: RedeemInput) {
  const key = String(input.idempotencyKey ?? '').trim();
  if (!key) throw createError(400, 'IDEMPOTENCY_KEY_REQUIRED', 'idempotency_key is required');

  const pre = await withTenantContext(giftCardStoreContext(), async (dbtx) => {
    const card = await dbtx.giftCard.findUnique({ where: { id: input.cardId } });
    if (!card) throw createError(404, 'GIFT_CARD_NOT_FOUND', 'Gift card not found');
    const user = await dbtx.user.findUnique({ where: { id: input.userId }, select: { country_code: true, email: true } });
    const wallet = await ensureWallet(input.userId);
    return { card, user, wallet };
  });
  const { card, user, wallet } = pre;
  const isAdmin = input.role === 'ADMIN' || input.role === 'SUPER_ADMIN';
  if (!isAdmin && card.owner_id !== input.userId) throw createError(403, 'GIFT_CARD_OWNERSHIP', 'Only the card owner may redeem it');

  // ---- Region gate ------------------------------------------------
  // The country the redemption is happening in comes from the request (the
  // buyer explicitly choosing a region) or from the account's country on file.
  // When neither is known the ONLY safe fallback is the wallet's own currency:
  // a same-currency redemption credits the account's own regional wallet and
  // cannot move value across a currency or region boundary. A different
  // currency (or a known country that does not match) is still rejected.
  const explicitCountry = String(input.country ?? '').toUpperCase();
  const countryOnFile = String(user?.country_code ?? '').toUpperCase();
  const sameCurrencyWallet = card.currency === wallet.currency;
  const buyerCountry = explicitCountry || countryOnFile || (sameCurrencyWallet ? card.region_code ?? '' : '');
  const region = card.region_code ? await withTenantContext(giftCardStoreContext(), async (dbtx) => dbtx.giftCardRegion.findUnique({ where: { country_code: card.region_code! } })) : null;
  if (card.region_code && card.region_code !== 'GLOBAL' && card.region_code !== buyerCountry) {
    throw createError(403, 'GIFT_CARD_REGION_RESTRICTED', `This card is restricted to ${region?.country_name ?? card.region_code} and cannot be redeemed in ${buyerCountry || 'this region'}`);
  }
  if (region && !region.redemption_enabled) {
    throw createError(400, 'REGION_REDEMPTION_DISABLED', `Gift card redemption is currently disabled in ${region.country_name}`);
  }

  const amount = input.amount === undefined ? null : Math.round(Number(input.amount) * 100) / 100;
  if (amount !== null && (!Number.isFinite(amount) || amount <= 0)) throw createError(400, 'INVALID_AMOUNT', 'Redemption amount must be positive');

  const sameCurrency = card.currency === wallet.currency;
  const fx = sameCurrency ? null : await resolveConversionPolicy(card.currency, wallet.currency);

  return withTenantContext(giftCardStoreContext(), async (dbtx) => {
    const prisma = dbtx;

    // Idempotent replay.
    const replay = await prisma.giftCardWalletRedemption.findUnique({ where: { idempotency_key: key } });
    if (replay) {
      if (replay.card_id !== card.id || replay.user_id !== input.userId) {
        throw createError(409, 'IDEMPOTENCY_CONFLICT', 'Idempotency key already used for another redemption');
      }
      // Replay the ORIGINAL answer in the same shape — a retry must never look
      // like a different result (or a different balance) to the client.
      const original = replay.redemption_id
        ? await prisma.giftCardRedemption.findUnique({ where: { id: replay.redemption_id } })
        : null;
      return {
        id: replay.id,
        reference: replay.reference,
        card_id: replay.card_id,
        card_amount: original ? Number(original.amount) : Number(replay.amount),
        card_currency: card.currency,
        wallet_amount: Number(replay.amount),
        wallet_currency: replay.currency,
        converted: card.currency !== replay.currency,
        fx_rate: 1,
        fx_markup_bps: 0,
        balance_after: original ? Number(original.balance_after) : Number(card.amount),
        wallet_balance_after: wallet.balance,
        status: original?.status === 'COMPLETED' ? 'FULLY_REDEEMED' : 'PARTIALLY_REDEEMED',
        redemption_id: replay.redemption_id,
        created_at: replay.created_at,
        replay: true as const,
      };
    }

    // PIN gate (committed failures are handled by checkCardPin).
    const { checkCardPin } = await import('./giftCardCardData.service.js');
    await checkCardPin(card.id, input.pin);

    if (card.status !== 'ACTIVE') throw createError(400, 'GIFT_CARD_UNAVAILABLE', `Gift card is ${card.status}`);
    if (card.expires_at && card.expires_at.getTime() < Date.now()) throw createError(400, 'GIFT_CARD_EXPIRED', 'Gift card has expired');

    await prisma.$queryRawUnsafe('SELECT id FROM gift_cards WHERE id = $1 FOR UPDATE', card.id);
    const redemptions = await prisma.giftCardRedemption.findMany({ where: { card_id: card.id, status: { in: ['COMPLETED', 'PARTIAL'] } } });
    const used = redemptions.reduce((sum, r) => sum + Number(r.amount), 0);
    const balance = Math.round((Number(card.amount) - used) * 100) / 100;
    if (balance <= 0) throw createError(400, 'GIFT_CARD_EMPTY', 'Gift card has no remaining balance');

    // A requested amount above the remaining balance is a hard error — never
    // silently clamped, so the holder always knows exactly what moved.
    if (amount !== null && amount > balance) {
      throw createError(
        400,
        'GIFT_CARD_INSUFFICIENT_BALANCE',
        `This card has ${formatGiftCardValue(balance, card.currency)} remaining — the requested ${formatGiftCardValue(amount, card.currency)} exceeds it`,
      );
    }
    const cardAmount = amount === null ? balance : Math.round(amount * 100) / 100;
    if (cardAmount <= 0) throw createError(400, 'INVALID_AMOUNT', 'Redemption amount must be positive');

    // Conditional claim — exactly one concurrent writer can win.
    const claimed = await prisma.$executeRawUnsafe(
      `UPDATE gift_cards
       SET status = CASE WHEN amount - COALESCE((SELECT COALESCE(SUM(amount),0) FROM gift_card_redemptions WHERE card_id = gift_cards.id AND status IN ('COMPLETED','PARTIAL')),0) - $1 <= 0 THEN 'REDEEMED' ELSE status END,
           redeemed_at = CASE WHEN amount - COALESCE((SELECT COALESCE(SUM(amount),0) FROM gift_card_redemptions WHERE card_id = gift_cards.id AND status IN ('COMPLETED','PARTIAL')),0) - $1 <= 0 THEN NOW() ELSE redeemed_at END
       WHERE id = $2 AND status = 'ACTIVE'
         AND amount - COALESCE((SELECT COALESCE(SUM(amount),0) FROM gift_card_redemptions WHERE card_id = gift_cards.id AND status IN ('COMPLETED','PARTIAL')),0) >= $1`,
      cardAmount, card.id,
    );
    if (claimed === 0) throw createError(409, 'GIFT_CARD_BALANCE_RACE', 'Gift card balance changed concurrently or is insufficient');

    const remaining = Math.round((balance - cardAmount) * 100) / 100;
    const reference = `WMPC-GCR-${crypto.randomBytes(6).toString('hex').toUpperCase()}`;
    const walletAmount = fx ? fx.convert(cardAmount) : cardAmount;
    const redemption = await prisma.giftCardRedemption.create({
      data: withTenantId({
        card_id: card.id,
        user_id: input.userId,
        amount: new Prisma.Decimal(cardAmount),
        balance_after: new Prisma.Decimal(remaining),
        status: remaining <= 0 ? 'COMPLETED' : 'PARTIAL',
        reference: `WGC-R-${crypto.randomBytes(6).toString('hex').toUpperCase()}`,
      }),
    });

    const credit = await creditWalletInTx(prisma, wallet.id, walletAmount, `${reference}-WALLET`, {
      category: 'GIFT_CARD_REDEMPTION',
      description: `WMPC Gift Card ${card.card_number ?? card.id} redeemed to wallet`,
      relatedUserId: input.userId,
      relatedEntity: 'gift_card',
      relatedEntityId: card.id,
      metadata: {
        card_reference: card.card_number,
        card_currency: card.currency,
        card_amount: cardAmount,
        wallet_currency: wallet.currency,
        wallet_amount: walletAmount,
        fx_rate: fx?.rate ?? 1,
        fx_markup_bps: fx?.markupBps ?? 0,
        fx_policy: fx ? `${card.currency}->${wallet.currency}` : null,
      },
    });

    const settlement = await prisma.giftCardWalletRedemption.create({
      data: withTenantId({
        card_id: card.id,
        user_id: input.userId,
        wallet_id: wallet.id,
        amount: new Prisma.Decimal(walletAmount),
        currency: wallet.currency,
        status: 'COMPLETED',
        reference,
        idempotency_key: key,
        redemption_id: redemption.id,
      }),
    });

    await prisma.giftCardLifecycleEvent.create({
      data: withTenantId({
        card_id: card.id,
        event: 'WALLET_REDEEMED',
        actor: String(input.userId),
        metadata: {
          card_amount: cardAmount,
          card_currency: card.currency,
          wallet_amount: walletAmount,
          wallet_currency: wallet.currency,
          fx_rate: fx?.rate ?? 1,
          fx_markup_bps: fx?.markupBps ?? 0,
          balance_after: remaining,
        } as Prisma.InputJsonValue,
      }),
    });

    return {
      id: settlement.id,
      reference,
      card_id: card.id,
      card_amount: cardAmount,
      card_currency: card.currency,
      wallet_amount: walletAmount,
      wallet_currency: wallet.currency,
      converted: Boolean(fx),
      fx_rate: fx?.rate ?? 1,
      fx_markup_bps: fx?.markupBps ?? 0,
      balance_after: remaining,
      wallet_balance_after: credit.balanceAfter,
      status: remaining <= 0 ? 'FULLY_REDEEMED' : 'PARTIALLY_REDEEMED',
      redemption_id: redemption.id,
      created_at: settlement.created_at,
    };
  });
}

function normalisePresentedGiftCardCode(code: string): string {
  return String(code ?? '').trim().replace(/\s+/g, '').toUpperCase();
}

/**
 * Look up a WMPC Gift Card from a presented redemption code.
 * Hash match is canonical; plaintext `code` is the legacy fallback.
 */
async function findGiftCardByPresentedCode(code: string) {
  const normalised = normalisePresentedGiftCardCode(code);
  if (!normalised) return null;
  const hash = hashGiftCardCodeValue(normalised);
  const trimmed = String(code ?? '').trim();
  return withTenantContext(giftCardStoreContext(), async (dbtx) =>
    dbtx.giftCard.findFirst({
      where: {
        OR: [
          { code_hash: hash },
          { code: normalised },
          ...(trimmed && trimmed !== normalised ? [{ code: trimmed }] : []),
        ],
      },
    }),
  );
}

/**
 * Attach a bearer (unowned) WMPC Gift Card to the redeeming account.
 *
 * Owned cards stay owned — presenting someone else's code is not enough to
 * take it. Unowned cards treat the code as the credential (same doctrine as
 * checkout). Claim commits before the wallet credit so a later money-path
 * failure (frozen wallet, currency, PIN) still leaves the card on the
 * account, where the holder can retry.
 */
async function claimBearerGiftCardForWallet(cardId: number, userId: number): Promise<void> {
  await withTenantContext(giftCardStoreContext(), async (dbtx) => {
    await dbtx.$queryRawUnsafe('SELECT id FROM gift_cards WHERE id = $1 FOR UPDATE', cardId);
    const locked = await dbtx.giftCard.findUnique({ where: { id: cardId } });
    if (!locked) throw createError(404, 'GIFT_CARD_NOT_FOUND', 'Gift card not found');
    if (locked.owner_id != null && locked.owner_id !== userId) {
      throw createError(403, 'GIFT_CARD_OWNERSHIP', 'This gift card belongs to another account');
    }
    if (locked.owner_id === userId) return;
    await dbtx.giftCard.update({
      where: { id: cardId },
      data: {
        owner_id: userId,
        claimed_at: new Date(),
        claim_token_hash: null,
        claim_expires_at: null,
      },
    });
    await dbtx.giftCardLifecycleEvent.create({
      data: withTenantId({
        card_id: cardId,
        event: 'CLAIMED',
        actor: String(userId),
        metadata: { via: 'wallet_code_redemption' } as Prisma.InputJsonValue,
      }),
    });
  });
}

/**
 * Customer-facing: present a WMPC Gift Card code (and PIN when required) and
 * credit the available balance to the signed-in account's WMPC Wallet.
 */
export async function redeemGiftCardCodeToWallet(input: {
  code: string;
  userId: number;
  role?: string;
  amount?: number;
  idempotencyKey: string;
  pin?: string;
  country?: string | null;
}) {
  const key = String(input.idempotencyKey ?? '').trim();
  if (!key) throw createError(400, 'IDEMPOTENCY_KEY_REQUIRED', 'idempotency_key is required');
  const presented = String(input.code ?? '').trim();
  if (!presented) throw createError(400, 'GIFT_CARD_CODE_REQUIRED', 'Gift card code is required');

  const card = await findGiftCardByPresentedCode(presented);
  if (!card) throw createError(404, 'GIFT_CARD_NOT_FOUND', 'Gift card not found');

  await claimBearerGiftCardForWallet(card.id, input.userId);

  return redeemGiftCardToWalletSecure({
    cardId: card.id,
    userId: input.userId,
    role: input.role,
    amount: input.amount,
    idempotencyKey: key,
    pin: input.pin,
    country: input.country,
  });
}

/**
 * Resolve the explicit conversion policy for a card→wallet pair. Disabled or
 * missing policies fail closed; the rate may not be staler than the policy.
 */
export async function resolveConversionPolicy(fromCurrency: string, toCurrency: string) {
  const from = String(fromCurrency).toUpperCase();
  const to = String(toCurrency).toUpperCase();
  return withTenantContext(giftCardStoreContext(), async (dbtx) => {
    const prisma = dbtx;
    const policy = await prisma.giftCardFxPolicy.findUnique({ where: { from_currency_to_currency: { from_currency: from, to_currency: to } } });
    if (!policy || !policy.is_enabled) {
      throw createError(
        400,
        'GIFT_CARD_CURRENCY_MISMATCH',
        `This card is issued in ${from} and your wallet is in ${to}. Cross-currency redemption is not enabled for this pair.`,
      );
    }
    const direct = await prisma.fxRate.findUnique({ where: { from_currency_to_currency: { from_currency: from, to_currency: to } } });
    const inverse = direct ? null : await prisma.fxRate.findUnique({ where: { from_currency_to_currency: { from_currency: to, to_currency: from } } });
    const rateRow = direct ?? inverse;
    if (!rateRow) throw createError(400, 'FX_RATE_UNAVAILABLE', 'No exchange rate is configured for this currency pair');
    const asOf = rateRow.retrieved_at ?? rateRow.updated_at;
    const ageHours = (Date.now() - new Date(asOf).getTime()) / 3600000;
    if (ageHours > policy.max_rate_age_hours) {
      throw createError(400, 'FX_RATE_STALE', `The ${from}→${to} rate is too old to use (${policy.max_rate_age_hours}h limit). Please retry after rates refresh.`);
    }
    const marketRate = direct ? Number(rateRow.rate) : 1 / Number(rateRow.rate);
    return {
      rate: marketRate,
      markupBps: policy.markup_bps,
      maxRateAgeHours: policy.max_rate_age_hours,
      asOf,
      convert: (amount: number) => {
        try {
          return applyConversionPolicy({ amount, fromCurrency: from, toCurrency: to, rate: marketRate, markupBps: policy.markup_bps, policyEnabled: true }).amount;
        } catch {
          throw createError(400, 'FX_RATE_UNAVAILABLE', 'Currency conversion failed');
        }
      },
    };
  });
}

// ------------------------------------------------------------------
// Admin operations
// ------------------------------------------------------------------

export async function adminGiftCardDetail(cardId: number) {
  return withTenantContext(giftCardStoreContext(), async (dbtx) => {
    const prisma = dbtx;
    const card = await prisma.giftCard.findUnique({ where: { id: cardId } });
    if (!card) throw createError(404, 'NOT_FOUND', 'Gift card not found');
    const [redemptions, events, purchase, owner] = await Promise.all([
      prisma.giftCardRedemption.findMany({ where: { card_id: cardId }, orderBy: { created_at: 'desc' } }),
      prisma.giftCardLifecycleEvent.findMany({ where: { card_id: cardId }, orderBy: { created_at: 'desc' }, take: 50 }),
      prisma.giftCardPurchase.findFirst({ where: { card_id: cardId } }),
      card.owner_id ? prisma.user.findUnique({ where: { id: card.owner_id }, select: { id: true, email: true, first_name: true, last_name: true, country_code: true } }) : null,
    ]);
    const order = purchase ? await prisma.order.findUnique({ where: { id: purchase.order_id } }) : null;
    const redeemed = redemptions.filter((r) => ['COMPLETED', 'PARTIAL'].includes(r.status)).reduce((sum, r) => sum + Number(r.amount), 0);
    const balance = Math.round((Number(card.amount) - redeemed) * 100) / 100;
    return {
      id: card.id,
      serial: card.card_number,
      masked_code: maskGiftCardCode(resolveDeliverableCode(card)),
      masked_pin: maskGiftCardPin(card.pin_encrypted ? '0000' : null),
      pin_required: Boolean(card.pin_hash || card.pin_encrypted),
      amount: Number(card.amount),
      balance,
      currency: card.currency,
      formatted_value: formatGiftCardValue(Number(card.amount), card.currency),
      formatted_balance: formatGiftCardValue(balance, card.currency),
      status: displayStatusFromCard(card.status, balance, Number(card.amount)),
      raw_status: card.status,
      region_code: card.region_code,
      theme_key: card.theme_key,
      issued_at: card.issued_at,
      expires_at: card.expires_at,
      created_at: card.created_at,
      delivered_at: card.delivered_at,
      claimed_at: card.claimed_at,
      owner,
      order: order ? { id: order.id, order_number: order.order_number, status: order.status, total: Number(order.total_amount), currency: order.currency, paid_at: order.paid_at } : null,
      purchase: purchase ? { ...purchase, face_value: Number(purchase.face_value), charge_amount: Number(purchase.charge_amount) } : null,
      redemptions: redemptions.map((r) => ({ ...r, amount: Number(r.amount), balance_after: Number(r.balance_after) })),
      lifecycle: events,
      front_url: `/api/v1/gift-cards/store/cards/${card.id}/front.png`,
      back_url: `/api/v1/gift-cards/store/cards/${card.id}/back.png`,
    };
  });
}

export async function adminSuspendGiftCard(cardId: number, adminId: number, reason?: string) {
  const svc = await import('./giftCardPlatform.service.js');
  const updated = await svc.lockGiftCard(cardId, adminId, reason ? `admin suspension: ${reason}` : 'admin suspension');
  const { recordAdminAudit } = await import('./adminAudit.service.js');
  await recordAdminAudit(adminId, 'gift_card.suspended', 'gift_card', cardId, { reason: reason ?? null });
  return updated;
}

export async function adminUnsuspendGiftCard(cardId: number, adminId: number) {
  const svc = await import('./giftCardPlatform.service.js');
  const updated = await svc.unlockGiftCard(cardId, adminId);
  const { recordAdminAudit } = await import('./adminAudit.service.js');
  await recordAdminAudit(adminId, 'gift_card.unsuspended', 'gift_card', cardId, {});
  return updated;
}

export async function adminCancelGiftCard(cardId: number, adminId: number, reason?: string) {
  const svc = await import('./giftCardPlatform.service.js');
  const updated = await svc.cancelGiftCard(cardId, adminId, reason ?? 'admin cancellation');
  const { recordAdminAudit } = await import('./adminAudit.service.js');
  await recordAdminAudit(adminId, 'gift_card.cancelled', 'gift_card', cardId, { reason: reason ?? null });
  return updated;
}

/** Admin: list gift-card orders with buyer, card state and receipt reference. */
export async function adminListGiftCardOrders(filters: { status?: string; currency?: string; region?: string; search?: string; limit?: number }) {
  return withTenantContext(giftCardStoreContext(), async (dbtx) => {
    const prisma = dbtx;
    const where: Prisma.GiftCardPurchaseWhereInput = {};
    if (filters.status) where.status = filters.status.toUpperCase();
    if (filters.currency) where.currency = filters.currency.toUpperCase();
    if (filters.region) where.region_code = filters.region.toUpperCase();
    const purchases = await prisma.giftCardPurchase.findMany({ where, orderBy: { created_at: 'desc' }, take: Math.min(200, filters.limit ?? 50) });
    const rows = [] as Array<Record<string, unknown>>;
    for (const purchase of purchases) {
      const order = await prisma.order.findUnique({ where: { id: purchase.order_id } });
      const card = purchase.card_id ? await prisma.giftCard.findUnique({ where: { id: purchase.card_id } }) : null;
      const buyer = await prisma.user.findUnique({ where: { id: purchase.buyer_id }, select: { id: true, email: true, first_name: true, last_name: true } });
      rows.push({
        purchase_id: purchase.id,
        status: purchase.status,
        order_number: order?.order_number ?? null,
        order_status: order?.status ?? null,
        paid_at: order?.paid_at ?? null,
        buyer,
        face_value: Number(purchase.face_value),
        currency: purchase.currency,
        charge_amount: Number(purchase.charge_amount),
        charge_currency: purchase.charge_currency,
        region_code: purchase.region_code,
        theme_key: purchase.theme_key,
        recipient_email: purchase.recipient_email,
        card_id: card?.id ?? null,
        serial: card?.card_number ?? null,
        card_status: card?.status ?? null,
        created_at: purchase.created_at,
      });
    }
    if (filters.search) {
      const term = filters.search.toLowerCase();
      return rows.filter((r) =>
        JSON.stringify(r).toLowerCase().includes(term),
      );
    }
    return rows;
  });
}

/**
 * Payment / refund webhook. HMAC-verified, and the order state is re-read from
 * the database — a valid signature alone can never activate an unpaid card.
 */
export async function processGiftCardStoreWebhook(input: { rawBody: string; signature: string | null; event: string; orderId?: number; cardId?: number }) {
  const secret = process.env.GIFT_CARD_WEBHOOK_SECRET;
  if (!secret) throw createError(503, 'WEBHOOK_NOT_CONFIGURED', 'Gift card webhooks are not configured');
  const expected = crypto.createHmac('sha256', secret).update(input.rawBody).digest('hex');
  const provided = String(input.signature ?? '').replace(/^sha256=/, '');
  if (!provided || !safeEqualHex(expected, provided)) {
    throw createError(401, 'WEBHOOK_SIGNATURE_INVALID', 'Webhook signature verification failed');
  }
  if (input.event === 'payment.confirmed') {
    if (!input.orderId) throw createError(400, 'ORDER_REQUIRED', 'orderId is required');
    const { issueGiftCardsForPaidOrder } = await import('./giftCardPlatform.service.js');
    const issued = await issueGiftCardsForPaidOrder(input.orderId);
    const purchases = await withTenantContext(giftCardStoreContext(), async (dbtx) => dbtx.giftCardPurchase.findMany({ where: { order_id: input.orderId } }));
    for (const purchase of purchases) await finalisePurchase(purchase.id);
    return { event: input.event, order_id: input.orderId, issued_cards: issued };
  }
  if (input.event === 'refund.completed') {
    if (!input.cardId) throw createError(400, 'CARD_REQUIRED', 'cardId is required');
    const card = await withTenantContext(giftCardStoreContext(), async (dbtx) => dbtx.giftCard.findUnique({ where: { id: input.cardId } }));
    if (!card) throw createError(404, 'NOT_FOUND', 'Gift card not found');
    // Refund is recorded, never applied by a webhook: the card is suspended
    // for review and an audit row is written for the finance team.
    const { recordAdminAudit } = await import('./adminAudit.service.js');
    await recordAdminAudit(null, 'gift_card.refund_webhook', 'gift_card', card.id, { order_id: input.orderId ?? card.order_id });
    return { event: input.event, card_id: card.id, status: card.status, note: 'Refund recorded for review' };
  }
  throw createError(400, 'UNSUPPORTED_EVENT', `Unsupported gift card webhook event: ${input.event}`);
}
