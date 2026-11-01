import { withFreshTenantContext } from '../config/database.js';
import { pageBuilderPlatformContext } from './pageBuilder.service.js';
import { UNVERIFIED_INFORMATION, type VerifiedFactResult } from './marketplaceFactKnowledge.service.js';

/**
 * WMPC — PLATFORM POLICY FACTS (delivery, subscriptions, payment options)
 *
 * Requirement §2 asks the assistant to understand shipping, payment methods,
 * refunds and subscriptions — not just products. Until now those questions were
 * answered from curated help articles, which is fine for prose but cannot answer
 * "what is the delivery charge?" or "can I pay on delivery?" when the operator
 * changes the setting: the article would still describe the old rule.
 *
 * Every answer below is computed from the live configuration rows at question
 * time, and declines with the mandated fallback when the setting does not exist.
 * No fee, threshold or plan price is ever generated.
 */

const money = (value: number, currency = 'NGN'): string =>
  `${currency === 'NGN' ? '₦' : `${currency} `}${Math.round(value).toLocaleString('en-NG')}`;

type DeliveryPolicyRow = {
  cod_enabled: boolean;
  cod_fee_amount: unknown;
  pickup_points_enabled: boolean;
  min_delivery_charge: unknown;
  free_delivery_threshold: unknown;
  vendor_dispatch_deadline_hours: number;
  escrow_release_after_delivery_days: number;
  delivery_otp_required: boolean;
};

type SubscriptionPlanRow = {
  name: string;
  price: unknown;
  currency: string | null;
  interval: string | null;
  description: string | null;
};

/** "How much is delivery / is cash on delivery available?" */
export async function deliveryPolicyAnswer(): Promise<VerifiedFactResult | undefined> {
  const policy = await withFreshTenantContext(pageBuilderPlatformContext(), async (db) => {
    const table = (db as unknown as { deliveryPolicy?: { findFirst: (args: unknown) => Promise<DeliveryPolicyRow | null> } }).deliveryPolicy;
    if (!table?.findFirst) return null;
    return table.findFirst({ where: { policy_key: 'PLATFORM' }, orderBy: { id: 'asc' } });
  }).catch(() => null);

  // No policy row means the platform is running on code defaults, which are not
  // a published commitment. Say so with the mandated fallback instead of letting
  // the question fall through to a generic article that never states a charge.
  if (!policy) return { intent: 'delivery_policy', source: 'platform_policy', answer: UNVERIFIED_INFORMATION };

  const minimum = Number(policy.min_delivery_charge ?? 0);
  const freeOver = policy.free_delivery_threshold == null ? null : Number(policy.free_delivery_threshold);
  const lines = [
    minimum > 0
      ? `Delivery charges start at ${money(minimum)}.`
      : 'The platform does not apply a fixed minimum delivery charge; the charge comes from the vendor and destination zone at checkout.',
    freeOver != null && freeOver > 0 ? `Delivery is free on orders above ${money(freeOver)}.` : null,
    `Vendors are expected to dispatch within ${policy.vendor_dispatch_deadline_hours} hours of accepting an order.`,
    policy.cod_enabled
      ? `Cash on delivery is available${Number(policy.cod_fee_amount) > 0 ? ` with a ${money(Number(policy.cod_fee_amount))} handling fee` : ''}.`
      : 'Cash on delivery is not enabled on this marketplace.',
    policy.pickup_points_enabled ? 'Pickup points are available for collection.' : 'Pickup points are not offered at the moment.',
    policy.delivery_otp_required ? 'Deliveries are confirmed with a one-time code at handover.' : null,
  ].filter((line): line is string => Boolean(line));

  return {
    intent: 'delivery_policy',
    source: 'platform_policy',
    answer: lines.join(' '),
  };
}

/** "What subscription plans do you have?" */
export async function subscriptionPlansAnswer(): Promise<VerifiedFactResult | undefined> {
  const plans = await withFreshTenantContext(pageBuilderPlatformContext(), async (db) => {
    const table = (db as unknown as { subscriptionPlan?: { findMany: (args: unknown) => Promise<SubscriptionPlanRow[]> } }).subscriptionPlan;
    if (!table?.findMany) return [];
    return table.findMany({ where: { is_active: true }, take: 10, orderBy: { id: 'asc' } });
  }).catch(() => [] as SubscriptionPlanRow[]);

  if (!plans.length) return undefined;

  const listed = plans.slice(0, 6).map((plan) => {
    const price = Number(plan.price ?? 0);
    const interval = plan.interval ? ` per ${String(plan.interval).toLowerCase()}` : '';
    return `• ${plan.name} — ${money(price, plan.currency || 'NGN')}${interval}`;
  });

  return {
    intent: 'subscription_plans',
    source: 'platform_policy',
    answer: [
      `WMPC currently offers ${plans.length} active subscription plan${plans.length === 1 ? '' : 's'}:`,
      ...listed,
      'Current pricing and inclusions are shown on the subscription page.',
    ].join('\n'),
  };
}

/**
 * "Do you accept card payments / bank transfer?"
 *
 * Answers only from configuration that actually exists on this installation:
 * a payment provider is "configured" when its credentials are present, never
 * because the platform "usually" supports it.
 */
export async function paymentMethodsAnswer(): Promise<VerifiedFactResult | undefined> {
  const delivery = await withFreshTenantContext(pageBuilderPlatformContext(), async (db) => {
    const table = (db as unknown as { deliveryPolicy?: { findFirst: (args: unknown) => Promise<Pick<DeliveryPolicyRow, 'cod_enabled' | 'cod_fee_amount'> | null> } }).deliveryPolicy;
    if (!table?.findFirst) return null;
    return table.findFirst({ where: { policy_key: 'PLATFORM' }, select: { cod_enabled: true, cod_fee_amount: true } });
  }).catch(() => null);

  const providerConfigured = Boolean(process.env.PAYSTACK_SECRET_KEY?.trim());
  const methods: string[] = [];
  if (providerConfigured) {
    methods.push('card, bank transfer and USSD payments through the configured Paystack integration');
  }
  if (delivery?.cod_enabled) {
    const fee = Number(delivery.cod_fee_amount ?? 0);
    methods.push(`cash on delivery${fee > 0 ? ` (a ${money(fee)} handling fee applies)` : ''}`);
  }

  // Nothing configured is a verifiable fact about configuration, but it is not
  // an answer to "how can I pay". Decline in the mandated words rather than
  // letting a product/service search answer a payment question.
  if (!methods.length) return { intent: 'payment_methods', source: 'platform_policy', answer: UNVERIFIED_INFORMATION };

  return {
    intent: 'payment_methods',
    source: 'platform_policy',
    answer: `WMPC accepts ${methods.join(' and ')}. Available options are shown at checkout, and a method is only offered when the order and vendor support it.`,
  };
}

/** Route a platform-policy question to the right live lookup. */
export async function answerPlatformPolicy(message: string): Promise<VerifiedFactResult | undefined> {
  const text = String(message ?? '').trim();
  if (!text) return undefined;

  if (/\b(delivery|shipping)\s+(?:fee|fee[s]?|charge|charges|cost|price|rates?)\b|\bhow much (?:is|for) (?:delivery|shipping)\b|\bcash on delivery\b|\bcod\b|\bpickup point/i.test(text)) {
    return deliveryPolicyAnswer();
  }
  if (/\bsubscription (?:plans?|pricing|packages?)\b|\bwhat plans?\b|\bdo you (?:have|offer) (?:plans?|subscriptions?)\b/i.test(text)) {
    return subscriptionPlansAnswer();
  }
  if (/\bpayment methods?\b|\bhow can i pay\b|\bdo you (?:accept|take) (?:\w+ )?payments?\b|\bcan i pay (?:with|on|by)\b|\baccept card\b/i.test(text)) {
    return paymentMethodsAnswer();
  }
  return undefined;
}

/** Exported for tests; keeps the mandated fallback text in one place. */
export const POLICY_UNVERIFIED_INFORMATION = UNVERIFIED_INFORMATION;
