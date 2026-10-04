import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';
import { authIdentityContext } from './auth.service.js';
import { validateCheckoutGiftCard } from './giftCardCheckout.service.js';
import { listConfiguredGateways } from './paymentGateway.service.js';
import { getPreferences } from './customerPreference.service.js';
import { featureEnabled } from './platformFeatureControl.service.js';

const prisma = new PrismaClient(prismaClientOptions());

// ============================================================
// Customer Marketplace Experience §18 / §19 / §20 / §22 / §23
//
// ONE authoritative answer to "what will this order actually cost me and
// which instruments pay for it". The storefront, the mobile app and the
// WhatsApp/Telegram channels all call this — there is no per-channel
// pricing logic (§39).
//
// This service DOES NOT move money. It plans. Redemption and debiting
// remain inside order.service's atomic checkout transaction, so a quote can
// never double-charge or double-redeem a gift card (§18).
// ============================================================

/** Money is rounded to 2dp at every step so the parts always re-sum to the whole. */
function money(value: number): number {
  return Math.round(value * 100) / 100;
}

export interface PaymentPlanInput {
  /** Server-computed order total AFTER promo/discount. Never client-quoted. */
  orderTotal: number;
  /** Gift-card balance available to this order (already validated). */
  giftCardAvailable?: number;
  /** Spendable wallet balance (balance minus frozen). */
  walletAvailable?: number;
  /** §20 — apply wallet automatically without an explicit opt-in per order. */
  walletAutoDeduct?: boolean;
  /** Customer explicitly chose to pay with wallet for this order. */
  useWallet?: boolean;
}

export interface PaymentPlan {
  orderTotal: number;
  giftCardApplied: number;
  giftCardRemaining: number;
  walletApplied: number;
  walletRemaining: number;
  /** What a payment provider must still collect. */
  amountDue: number;
  /** True when gift card + wallet settle the order outright. */
  fullyCovered: boolean;
  /** Instruments in the order they are applied. */
  breakdown: { instrument: 'GIFT_CARD' | 'WALLET' | 'PAYMENT_PROVIDER'; amount: number }[];
}

/**
 * Plan the settlement of an order across gift card → wallet → provider.
 * Pure (unit-tested).
 *
 * Application order is fixed and deliberate (§23): gift card first (it is
 * restricted-purpose money that cannot be withdrawn), then wallet, then a
 * payment provider for whatever is left. Each instrument is capped at the
 * remaining balance due, which is what makes double-charging impossible —
 * the parts always sum to exactly orderTotal.
 */
export function planCheckoutPayment(input: PaymentPlanInput): PaymentPlan {
  const orderTotal = money(Math.max(0, input.orderTotal));
  if (!Number.isFinite(orderTotal)) {
    throw createError(400, 'INVALID_AMOUNT', 'Order total must be a finite amount');
  }

  const giftAvailable = money(Math.max(0, input.giftCardAvailable ?? 0));
  const walletAvailable = money(Math.max(0, input.walletAvailable ?? 0));
  const walletEligible = input.useWallet === true || input.walletAutoDeduct === true;

  let due = orderTotal;

  const giftCardApplied = money(Math.min(giftAvailable, due));
  due = money(due - giftCardApplied);

  const walletApplied = walletEligible ? money(Math.min(walletAvailable, due)) : 0;
  due = money(due - walletApplied);

  const breakdown: PaymentPlan['breakdown'] = [];
  if (giftCardApplied > 0) breakdown.push({ instrument: 'GIFT_CARD', amount: giftCardApplied });
  if (walletApplied > 0) breakdown.push({ instrument: 'WALLET', amount: walletApplied });
  if (due > 0) breakdown.push({ instrument: 'PAYMENT_PROVIDER', amount: due });

  return {
    orderTotal,
    giftCardApplied,
    giftCardRemaining: money(giftAvailable - giftCardApplied),
    walletApplied,
    walletRemaining: money(walletAvailable - walletApplied),
    amountDue: due,
    fullyCovered: due === 0,
    breakdown,
  };
}

/**
 * Which payment methods may be offered for the remaining amount.
 * Pure (unit-tested).
 *
 * Providers come from the configured gateway registry and Super Admin
 * feature flags — never hard-coded (§22/§41). When the order is already
 * fully covered by gift card + wallet, no provider is offered at all.
 */
export function availablePaymentMethods(input: {
  amountDue: number;
  configuredGateways: string[];
  codEnabled: boolean;
  walletEnabled: boolean;
  giftCardEnabled: boolean;
}): string[] {
  const methods: string[] = [];
  if (input.walletEnabled) methods.push('WALLET');
  if (input.giftCardEnabled) methods.push('GIFT_CARD');
  if (input.amountDue <= 0) return methods;
  for (const gateway of input.configuredGateways) methods.push(gateway.toUpperCase());
  if (input.codEnabled) methods.push('CASH_ON_DELIVERY');
  return methods;
}

function planContext(tenantId: number | null): RequestContext {
  return {
    tenantId,
    userId: null,
    platformRole: tenantId === null ? 'SUPER_ADMIN' : null,
    tenantRole: null,
    serviceIdentity: 'checkoutPaymentPlan.user',
    requestId: undefined,
  };
}

/**
 * Feature gate read with a safe fallback: a feature-registry outage must not
 * take checkout down, but it must also not silently enable a method that
 * Super Admin turned off — hence the per-key fallback the caller chooses.
 */
async function featureOn(key: string, fallback: boolean): Promise<boolean> {
  try {
    return await featureEnabled(key);
  } catch {
    return fallback;
  }
}

/**
 * Build a full checkout quote for a customer: gift card validated (not
 * redeemed), wallet read from the ledger-backed balance, auto-deduct honoured
 * from the customer's own preferences, and the method list resolved from
 * platform configuration.
 */
export async function quoteCheckout(
  userId: number,
  input: { orderTotal: number; giftCardCode?: string; giftCardPin?: string; useWallet?: boolean }
) {
  if (!Number.isFinite(input.orderTotal) || input.orderTotal <= 0) {
    throw createError(400, 'INVALID_AMOUNT', 'Order total must be a positive amount');
  }

  const user = await withTenantContext(authIdentityContext(), async (dbtx) =>
    dbtx.user.findUnique({ where: { id: userId }, select: { tenant_id: true } })
  );
  const tenantId = user?.tenant_id ?? null;

  const preferences = await getPreferences(userId);

  // Gift card: validated against the live balance, never redeemed here.
  let giftCardAvailable = 0;
  let giftCard: Awaited<ReturnType<typeof validateCheckoutGiftCard>> | null = null;
  if (input.giftCardCode) {
    giftCard = await validateCheckoutGiftCard({
      code: input.giftCardCode,
      amount: input.orderTotal,
      userId,
      pin: input.giftCardPin,
    });
    giftCardAvailable = Number(giftCard.applyAmount);
  }

  const walletAvailable = await withTenantContext(planContext(tenantId), async (dbtx) => {
    const wallet = await dbtx.wallet.findUnique({ where: { user_id: userId } });
    if (!wallet || wallet.is_frozen) return 0;
    return money(Number(wallet.balance) - Number(wallet.frozen_balance));
  });

  const plan = planCheckoutPayment({
    orderTotal: input.orderTotal,
    giftCardAvailable,
    walletAvailable,
    walletAutoDeduct: preferences.wallet_auto_deduct,
    useWallet: input.useWallet,
  });

  const [walletEnabled, giftCardEnabled, codEnabled] = await Promise.all([
    featureOn('payments.methods.wallet', true),
    featureOn('payments.methods.gift_card', true),
    featureOn('payments.methods.cash_on_delivery', false),
  ]);

  return {
    ...plan,
    currency: preferences.currency,
    walletAutoDeduct: preferences.wallet_auto_deduct,
    giftCard: giftCard
      ? { code: giftCard.code, balance: giftCard.balance, remainingAfter: money(giftCard.balance - plan.giftCardApplied), currency: giftCard.currency }
      : null,
    paymentMethods: availablePaymentMethods({
      amountDue: plan.amountDue,
      configuredGateways: listConfiguredGateways(),
      codEnabled,
      walletEnabled,
      giftCardEnabled,
    }),
  };
}

export { prisma as checkoutPaymentPlanPrisma };
