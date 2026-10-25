// ============================================================
// WMPC — Gift card redemption & instant withdrawal policy (Session 39)
//
// ONE policy row answers every configuration question the business asked for
// about turning a verified gift card into money in a bank account:
//
//   • is gift-card redemption switched on, and for which brands/regions?
//   • are instant withdrawals switched on, and through which payout providers?
//   • what are the minimum/maximum/daily limits?
//   • what fee does a withdrawal carry, and who bears it?
//   • how long do freshly settled redemption proceeds stay non-withdrawable?
//   • which amounts are automatic, and which need a *risk* review?
//   • is everything paused globally, or only one payout provider?
//
// Design rules that must never be weakened:
//  1. This is a configuration record, not a ledger. No money is stored here.
//  2. Normalisation is fail-closed: a missing/corrupt value falls back to the
//     safe default (no fee invented, no limit invented, withdrawals NOT made
//     easier), never to "allow everything".
//  3. Enabling *live* money movement is a two-part switch: the deployment-level
//     release gate (`WMPC_INSTANT_WITHDRAWALS_ENABLED` + approval id) AND this
//     policy. Either one alone keeps withdrawals closed.
//  4. Every fee/limit decision is recorded on the withdrawal row
//     (`policy_snapshot`) so a later policy change can never rewrite history.
// ============================================================

import { Prisma } from '@prisma/client';
import { withTenantContext, getServiceContext } from '../../config/database.js';
import { createError } from '../../middleware/errorHandler.js';
import {
  compareMoney2,
  formatMinor2,
  parseNonNegativeMinor2,
  parsePositiveMinor2,
  parseScaledBigInt,
} from './decimalMoney.js';

/** `platform_settings.key` — the Super Admin managed row. */
export const GIFT_CARD_POLICY_SETTING_KEY = 'gift_card_redemption_policy';

export const PAYOUT_GATEWAYS = ['PAYSTACK', 'FLUTTERWAVE'] as const;
export type PayoutGateway = (typeof PAYOUT_GATEWAYS)[number];

export const WITHDRAWAL_FEE_TYPES = ['NONE', 'FLAT', 'PERCENT'] as const;
export type WithdrawalFeeType = (typeof WITHDRAWAL_FEE_TYPES)[number];

export const FEE_BEARERS = ['CUSTOMER', 'PLATFORM'] as const;
export type FeeBearer = (typeof FEE_BEARERS)[number];

export interface GiftCardWithdrawalPolicy {
  version: number;
  /** Customer-facing gift-card redemption (subject to the deployment gate). */
  redemption_enabled: boolean;
  /** Instant withdrawal engine (subject to the deployment gate). */
  instant_withdrawals_enabled: boolean;
  /** Empty = every configured, enabled product brand is supported. */
  allowed_brands: string[];
  /** ISO-3166 alpha-2 regions; empty = every configured product region. */
  allowed_countries: string[];
  payout_gateways: PayoutGateway[];
  paused_globally: boolean;
  paused_gateways: PayoutGateway[];
  pause_reason: string | null;

  min_withdrawal_ngn: number;
  max_withdrawal_ngn: number | null;
  daily_withdrawal_limit_ngn: number | null;
  daily_withdrawal_count_limit: number;

  fee_type: WithdrawalFeeType;
  fee_flat_ngn: number;
  fee_percent: number;
  fee_min_ngn: number;
  fee_max_ngn: number | null;
  fee_bearer: FeeBearer;

  /** Minutes after a provider-confirmed settlement before proceeds are withdrawable. */
  settlement_hold_minutes: number;
  /** Amounts at/above this require a risk review; null = never auto-review. */
  review_threshold_ngn: number | null;
  /** A brand-new beneficiary always gets a risk review when true. */
  review_new_beneficiary: boolean;
  /** Velocity guard: max withdrawals per rolling hour before a risk review. */
  max_withdrawals_per_hour: number;
  /** Automatic processing target, used for UX copy and delay detection only. */
  processing_target_seconds: number;
  provider_confirmation_target_seconds: number;

  updated_at: string | null;
  updated_by: number | null;
}

export function defaultGiftCardPolicy(): GiftCardWithdrawalPolicy {
  return {
    version: 1,
    // Both capabilities are *administratively* available. Actual live money
    // movement still needs the deployment release gate below.
    redemption_enabled: true,
    instant_withdrawals_enabled: true,
    allowed_brands: [],
    allowed_countries: [],
    payout_gateways: ['PAYSTACK', 'FLUTTERWAVE'],
    paused_globally: false,
    paused_gateways: [],
    pause_reason: null,
    min_withdrawal_ngn: 100,
    max_withdrawal_ngn: 1_000_000,
    daily_withdrawal_limit_ngn: 2_000_000,
    daily_withdrawal_count_limit: 10,
    fee_type: 'FLAT',
    fee_flat_ngn: 0,
    fee_percent: 0,
    fee_min_ngn: 0,
    fee_max_ngn: null,
    fee_bearer: 'CUSTOMER',
    // 0 = withdrawable as soon as the provider-confirmed settlement is booked.
    // Any additional hold is a Super Admin decision, never a hidden default,
    // because "instant" is a product promise the provider has to support.
    settlement_hold_minutes: 0,
    review_threshold_ngn: null,
    review_new_beneficiary: false,
    max_withdrawals_per_hour: 5,
    processing_target_seconds: 60,
    provider_confirmation_target_seconds: 300,
    updated_at: null,
    updated_by: null,
  };
}

// ------------------------------------------------------------------
// Pure helpers — unit-testable, no DB and no clock
// ------------------------------------------------------------------

function num(value: unknown, fallback: number): number {
  const n = typeof value === 'string' ? Number(value) : value;
  return typeof n === 'number' && Number.isFinite(n) ? n : fallback;
}

function bool(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function nonNegative(value: unknown, fallback: number): number {
  return Math.max(0, num(value, fallback));
}

function optionalAmount(value: unknown, fallback: number | null): number | null {
  if (value === null) return null;
  if (value === undefined) return fallback;
  const n = num(value, Number.NaN);
  return Number.isFinite(n) && n > 0 ? round2(n) : fallback;
}

function gatewayList(value: unknown, fallback: PayoutGateway[]): PayoutGateway[] {
  if (!Array.isArray(value)) return fallback;
  const allowed = value
    .map((entry) => String(entry).toUpperCase())
    .filter((entry): entry is PayoutGateway => (PAYOUT_GATEWAYS as readonly string[]).includes(entry));
  return [...new Set(allowed)];
}

/**
 * Fail-closed normalisation. Unknown keys are dropped; a value that cannot be
 * trusted falls back to the documented default rather than to a more permissive
 * setting (e.g. an unparseable minimum keeps the platform minimum).
 */
export function normalizeGiftCardPolicy(input: unknown): GiftCardWithdrawalPolicy {
  const base = defaultGiftCardPolicy();
  const raw = (input && typeof input === 'object' && !Array.isArray(input) ? input : {}) as Record<string, unknown>;

  const feeType = (WITHDRAWAL_FEE_TYPES as readonly string[]).includes(String(raw.fee_type).toUpperCase())
    ? (String(raw.fee_type).toUpperCase() as WithdrawalFeeType)
    : base.fee_type;
  const feeBearer = (FEE_BEARERS as readonly string[]).includes(String(raw.fee_bearer).toUpperCase())
    ? (String(raw.fee_bearer).toUpperCase() as FeeBearer)
    : base.fee_bearer;

  const min = Math.max(1, round2(nonNegative(raw.min_withdrawal_ngn, base.min_withdrawal_ngn)));
  const max = optionalAmount(raw.max_withdrawal_ngn, base.max_withdrawal_ngn);
  // A maximum below the minimum would make every request fail: refuse it.
  const safeMax = max !== null && max < min ? min : max;

  const gateways = gatewayList(raw.payout_gateways, base.payout_gateways);
  const pausedGateways = gatewayList(raw.paused_gateways, base.paused_gateways)
    .filter((gateway) => gateways.includes(gateway));

  const brands = Array.isArray(raw.allowed_brands)
    ? [...new Set(raw.allowed_brands.map((b) => String(b).trim().toUpperCase()).filter(Boolean))]
    : base.allowed_brands;
  const countries = Array.isArray(raw.allowed_countries)
    ? [...new Set(raw.allowed_countries.map((c) => String(c).trim().toUpperCase()).filter(Boolean))]
    : base.allowed_countries;

  return {
    version: Math.max(1, Math.round(num(raw.version, base.version))),
    redemption_enabled: bool(raw.redemption_enabled, base.redemption_enabled),
    instant_withdrawals_enabled: bool(raw.instant_withdrawals_enabled, base.instant_withdrawals_enabled),
    allowed_brands: brands,
    allowed_countries: countries,
    payout_gateways: gateways.length ? gateways : base.payout_gateways,
    paused_globally: bool(raw.paused_globally, base.paused_globally),
    paused_gateways: pausedGateways,
    pause_reason: typeof raw.pause_reason === 'string' && raw.pause_reason.trim()
      ? raw.pause_reason.trim().slice(0, 300)
      : null,
    min_withdrawal_ngn: min,
    max_withdrawal_ngn: safeMax,
    daily_withdrawal_limit_ngn: optionalAmount(raw.daily_withdrawal_limit_ngn, base.daily_withdrawal_limit_ngn),
    daily_withdrawal_count_limit: Math.max(1, Math.round(nonNegative(raw.daily_withdrawal_count_limit, base.daily_withdrawal_count_limit))),
    fee_type: feeType,
    fee_flat_ngn: round2(nonNegative(raw.fee_flat_ngn, base.fee_flat_ngn)),
    fee_percent: Math.min(100, nonNegative(raw.fee_percent, base.fee_percent)),
    fee_min_ngn: round2(nonNegative(raw.fee_min_ngn, base.fee_min_ngn)),
    fee_max_ngn: optionalAmount(raw.fee_max_ngn, base.fee_max_ngn),
    fee_bearer: feeBearer,
    settlement_hold_minutes: Math.min(7 * 24 * 60, Math.round(nonNegative(raw.settlement_hold_minutes, base.settlement_hold_minutes))),
    review_threshold_ngn: optionalAmount(raw.review_threshold_ngn, base.review_threshold_ngn),
    review_new_beneficiary: bool(raw.review_new_beneficiary, base.review_new_beneficiary),
    max_withdrawals_per_hour: Math.max(1, Math.round(nonNegative(raw.max_withdrawals_per_hour, base.max_withdrawals_per_hour))),
    processing_target_seconds: Math.max(15, Math.round(nonNegative(raw.processing_target_seconds, base.processing_target_seconds))),
    provider_confirmation_target_seconds: Math.max(
      30,
      Math.round(nonNegative(raw.provider_confirmation_target_seconds, base.provider_confirmation_target_seconds)),
    ),
    updated_at: typeof raw.updated_at === 'string' ? raw.updated_at : null,
    updated_by: typeof raw.updated_by === 'number' ? raw.updated_by : null,
  };
}

/**
 * Service fee for a withdrawal, computed server-side only. A client can never
 * propose its own fee — the fee is always derived from this policy, and it is
 * computed in exact minor units (no floating point touches real money).
 *
 * Returns money as 2-dp strings.
 */
export function computeWithdrawalFee(
  policy: Pick<GiftCardWithdrawalPolicy, 'fee_type' | 'fee_flat_ngn' | 'fee_percent' | 'fee_min_ngn' | 'fee_max_ngn' | 'fee_bearer'>,
  principalNgn: string | number,
): { feeNgn: string; totalDebitNgn: string; feeBearer: FeeBearer } {
  const principalMinor = parsePositiveMinor2(principalNgn, 'amountNgn');
  let feeMinor = 0n;
  if (policy.fee_type === 'FLAT') {
    feeMinor = parseNonNegativeMinor2(policy.fee_flat_ngn, 'feeFlatNgn');
  } else if (policy.fee_type === 'PERCENT') {
    // percent is stored with 4 decimals -> 1.5000 => 15000 in 10^4 units.
    const pct4 = parseScaledBigInt(policy.fee_percent, 4, 'feePercent');
    feeMinor = (principalMinor * pct4 + 100n * 10_000n / 2n) / (100n * 10_000n);
    feeMinor = feeMinor < 0n ? 0n : feeMinor;
  }
  if (policy.fee_type !== 'NONE') {
    const minMinor = parseNonNegativeMinor2(policy.fee_min_ngn, 'feeMinNgn');
    if (feeMinor < minMinor) feeMinor = minMinor;
    if (policy.fee_max_ngn !== null) {
      const maxMinor = parseNonNegativeMinor2(policy.fee_max_ngn, 'feeMaxNgn');
      if (feeMinor > maxMinor) feeMinor = maxMinor;
    }
  }
  // A fee at or above the principal would be nonsense (the customer would
  // receive nothing); refuse to compute rather than silently round it away.
  if (feeMinor >= principalMinor) {
    throw createError(422, 'WITHDRAWAL_FEE_EXCEEDS_AMOUNT', 'The configured withdrawal fee is not smaller than the requested amount');
  }
  const totalMinor = policy.fee_bearer === 'PLATFORM' ? principalMinor : principalMinor + feeMinor;
  return {
    feeNgn: formatMinor2(feeMinor),
    totalDebitNgn: formatMinor2(totalMinor),
    feeBearer: policy.fee_bearer,
  };
}

/** True when the configured brand/region allowlist permits this product. */
export function isBrandRegionSupported(
  policy: Pick<GiftCardWithdrawalPolicy, 'allowed_brands' | 'allowed_countries'>,
  product: { brand: string; country: string },
): boolean {
  const brand = product.brand.trim().toUpperCase();
  const country = product.country.trim().toUpperCase();
  const brandOk = policy.allowed_brands.length === 0 || policy.allowed_brands.includes(brand);
  const countryOk = policy.allowed_countries.length === 0 || policy.allowed_countries.includes(country);
  return brandOk && countryOk;
}

/** Reasons a payout provider may not be used right now (empty = usable). */
export function gatewayBlockers(
  policy: Pick<GiftCardWithdrawalPolicy, 'paused_globally' | 'paused_gateways' | 'payout_gateways' | 'instant_withdrawals_enabled' | 'pause_reason'>,
  gateway: PayoutGateway,
): string[] {
  const blockers: string[] = [];
  if (!policy.instant_withdrawals_enabled) blockers.push('INSTANT_WITHDRAWALS_DISABLED');
  if (!policy.payout_gateways.includes(gateway)) blockers.push('PAYOUT_PROVIDER_NOT_PERMITTED');
  if (policy.paused_globally) blockers.push('WITHDRAWALS_PAUSED');
  if (policy.paused_gateways.includes(gateway)) blockers.push('PAYOUT_PROVIDER_PAUSED');
  return blockers;
}

/**
 * Deployment-level release gate for live withdrawals. Deliberately separate
 * from `releaseGate.assertGiftCardTradingReleaseEnabled` so that trading can be
 * enabled for staging while customer money still cannot leave the platform.
 */
export interface InstantWithdrawalReleaseGate {
  enabled: boolean;
  blockers: string[];
}

export function getInstantWithdrawalReleaseGate(
  environment: Record<string, string | undefined> = process.env,
): InstantWithdrawalReleaseGate {
  const blockers: string[] = [];
  if (environment.WMPC_INSTANT_WITHDRAWALS_ENABLED !== 'true') {
    blockers.push('WMPC_INSTANT_WITHDRAWALS_ENABLED is not true');
  }
  const approvalId = environment.WMPC_INSTANT_WITHDRAWALS_APPROVAL_ID?.trim();
  if (!approvalId || approvalId.length < 8 || approvalId.length > 120) {
    blockers.push('WMPC_INSTANT_WITHDRAWALS_APPROVAL_ID is missing or invalid');
  }
  return { enabled: blockers.length === 0, blockers };
}

export function assertInstantWithdrawalReleaseEnabled(): void {
  const gate = getInstantWithdrawalReleaseGate();
  if (!gate.enabled) {
    throw createError(
      503,
      'INSTANT_WITHDRAWALS_NOT_RELEASED',
      `Instant WMPC wallet withdrawals are not released for this environment: ${gate.blockers.join('; ')}`,
    );
  }
}

// ------------------------------------------------------------------
// Persistence
// ------------------------------------------------------------------

interface CacheEntry {
  policy: GiftCardWithdrawalPolicy;
  loadedAt: number;
}

let cache: CacheEntry | null = null;
const CACHE_TTL_MS = 5_000;

export function invalidateGiftCardPolicyCache(): void {
  cache = null;
}

export function parseStoredGiftCardPolicy(value: unknown): GiftCardWithdrawalPolicy {
  return normalizeGiftCardPolicy(value);
}

export async function loadGiftCardPolicy(options: { fresh?: boolean } = {}): Promise<GiftCardWithdrawalPolicy> {
  if (!options.fresh && cache && Date.now() - cache.loadedAt < CACHE_TTL_MS) return cache.policy;
  const row = await withTenantContext(getServiceContext('giftCardPolicy.service'), (tx) =>
    tx.platformSetting.findUnique({ where: { key: GIFT_CARD_POLICY_SETTING_KEY } }),
  );
  const policy = parseStoredGiftCardPolicy(row?.value ?? {});
  policy.updated_at = row?.updated_at?.toISOString() ?? null;
  policy.updated_by = row?.updated_by ?? null;
  cache = { policy, loadedAt: Date.now() };
  return policy;
}

export interface SaveGiftCardPolicyInput extends Partial<Omit<GiftCardWithdrawalPolicy, 'version'>> {
  /** Required to switch instant withdrawals ON: a deliberate, auditable act. */
  confirmInstantWithdrawals?: boolean;
  actorId?: number;
  reason?: string;
}

/**
 * Persist the policy. Turning instant withdrawals ON requires an explicit
 * confirmation flag and is recorded with who/when — so a stray PATCH can never
 * be the reason money started moving automatically.
 */
export async function saveGiftCardPolicy(input: SaveGiftCardPolicyInput): Promise<GiftCardWithdrawalPolicy> {
  const current = await loadGiftCardPolicy({ fresh: true });
  const { confirmInstantWithdrawals, actorId, reason, ...rest } = input;
  const next = normalizeGiftCardPolicy({
    ...current,
    ...rest,
    version: current.version + 1,
  });

  if (next.instant_withdrawals_enabled && !current.instant_withdrawals_enabled && !confirmInstantWithdrawals) {
    throw createError(
      400,
      'INSTANT_WITHDRAWALS_NOT_CONFIRMED',
      'Enabling instant withdrawals requires confirmInstantWithdrawals=true after staging verification (funding, provider sandbox, webhook security, reconciliation).',
    );
  }
  if (next.paused_globally && !current.paused_globally && !next.pause_reason) {
    throw createError(400, 'PAUSE_REASON_REQUIRED', 'A reason is required when pausing withdrawals');
  }
  next.updated_at = new Date().toISOString();
  next.updated_by = actorId ?? null;

  await withTenantContext(getServiceContext('giftCardPolicy.service'), async (tx) => {
    await tx.platformSetting.upsert({
      where: { key: GIFT_CARD_POLICY_SETTING_KEY },
      update: {
        value: next as unknown as Prisma.InputJsonValue,
        category: 'finance',
        updated_by: actorId ?? null,
      },
      create: {
        key: GIFT_CARD_POLICY_SETTING_KEY,
        value: next as unknown as Prisma.InputJsonValue,
        category: 'finance',
        updated_by: actorId ?? null,
      },
    });
  });

  invalidateGiftCardPolicyCache();
  cache = { policy: next, loadedAt: Date.now() };
  void reason;
  return next;
}

/** Test helper: a policy object without touching `platform_settings`. */
export function giftCardPolicyWith(overrides: Record<string, unknown>): GiftCardWithdrawalPolicy {
  return normalizeGiftCardPolicy({ ...defaultGiftCardPolicy(), ...overrides });
}

/**
 * Customer-facing description of what they may withdraw. Contains no provider
 * credentials and no internal risk thresholds beyond what affects the customer.
 */
export function describeWithdrawalPolicy(policy: GiftCardWithdrawalPolicy) {
  return {
    enabled: policy.instant_withdrawals_enabled && !policy.paused_globally,
    paused: policy.paused_globally,
    pauseReason: policy.paused_globally ? policy.pause_reason : null,
    minWithdrawalNgn: formatMinor2(BigInt(Math.round(policy.min_withdrawal_ngn * 100))),
    maxWithdrawalNgn: policy.max_withdrawal_ngn === null ? null : formatMinor2(BigInt(Math.round(policy.max_withdrawal_ngn * 100))),
    dailyLimitNgn: policy.daily_withdrawal_limit_ngn === null ? null : formatMinor2(BigInt(Math.round(policy.daily_withdrawal_limit_ngn * 100))),
    dailyCountLimit: policy.daily_withdrawal_count_limit,
    feeType: policy.fee_type,
    feeFlatNgn: formatMinor2(BigInt(Math.round(policy.fee_flat_ngn * 100))),
    feePercent: policy.fee_percent,
    feeMinNgn: formatMinor2(BigInt(Math.round(policy.fee_min_ngn * 100))),
    feeMaxNgn: policy.fee_max_ngn === null ? null : formatMinor2(BigInt(Math.round(policy.fee_max_ngn * 100))),
    feeBearer: policy.fee_bearer,
    settlementHoldMinutes: policy.settlement_hold_minutes,
    payoutGateways: policy.payout_gateways,
    processingTargetSeconds: policy.processing_target_seconds,
    providerConfirmationTargetSeconds: policy.provider_confirmation_target_seconds,
    policyVersion: policy.version,
  };
}

/** Guard used by limit checks; keeps money comparisons in 2-dp space. */
export function exceedsAmount(amountNgn: string, limitNgn: number | null): boolean {
  if (limitNgn === null) return false;
  return compareMoney2(amountNgn, formatMinor2(BigInt(Math.round(limitNgn * 100)))) > 0;
}
