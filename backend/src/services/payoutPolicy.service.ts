// ============================================================
// WMPC — Automatic Vendor Payout policy (Session 38, 2026-10-25)
//
// The single source of truth for *when* a vendor becomes payable. The rules the
// business asked for are defaults, not hard-coded branches:
//
//   PHYSICAL  → 5 × 24h after verified delivery AND completion
//   DIGITAL   → 2 × 24h after verified payment
//   FOOD      → verified delivery + completion (no invented extra wait)
//   SERVICE   → verified professional-service completion
//
// Design notes
//  • Delays are applied to UTC instants (millisecond arithmetic), never to
//    calendar fields: changing the platform timezone (or a DST transition)
//    cannot move a payout clock. The timezone is used for *display* only.
//  • The policy lives in the existing `platform_settings` table under the
//    `vendor_payout_policy` key — no second settings store.
//  • Normalisation is fail-closed: an invalid stored policy falls back to the
//    documented defaults instead of silently paying early.
// ============================================================

import { PrismaClient, Prisma } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantContext, getServiceContext } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';

const prisma = new PrismaClient(prismaClientOptions());

export const PAYOUT_CATEGORIES = ['PHYSICAL', 'DIGITAL', 'FOOD', 'SERVICE'] as const;
export type PayoutCategory = (typeof PAYOUT_CATEGORIES)[number];

export const PAYOUT_TRIGGERS = ['PAYMENT_CONFIRMED', 'DELIVERED_AND_COMPLETED', 'SERVICE_COMPLETED'] as const;

/** Mirrors marketplaceFunding.FUNDING_MODES (declared here to avoid a cycle). */
export const FUNDING_MODES = [
  'PROVIDER_MARKETPLACE_BALANCE',
  'PROVIDER_SUBACCOUNT',
  'DEDICATED_BANK_ACCOUNT',
  'ESCROW_PER_ORDER',
] as const;
export type PayoutTrigger = (typeof PAYOUT_TRIGGERS)[number];

export const PAYOUT_MODES = ['LIVE', 'STAGING', 'OFF'] as const;
export type PayoutMode = (typeof PAYOUT_MODES)[number];

export const PAYOUT_PROVIDERS = ['SANDBOX', 'PAYSTACK', 'FLUTTERWAVE', 'BANK_TRANSFER'] as const;
export type PayoutProviderKey = (typeof PAYOUT_PROVIDERS)[number];

/** `platform_settings.key` — the Super Admin-managed policy row. */
export const PAYOUT_POLICY_SETTING_KEY = 'vendor_payout_policy';

function resolvePayoutPolicySettingKey(): string {
  if (process.env.NODE_ENV === 'test' && process.env.WMPC_PAYOUT_POLICY_SETTING_NAME) {
    return process.env.WMPC_PAYOUT_POLICY_SETTING_NAME;
  }
  return PAYOUT_POLICY_SETTING_KEY;
}

export const DEFAULT_PLATFORM_TIMEZONE = 'Africa/Lagos';
export const MS_PER_DAY = 24 * 60 * 60 * 1000;

export interface CategoryPayoutPolicy {
  enabled: boolean;
  trigger: PayoutTrigger;
  /** Whole days added to the verified trigger instant (0 = pay on trigger). */
  delay_days: number;
  /** Optional per-category minimum; null = use the platform minimum. */
  min_amount: number | null;
}

export interface VendorPayoutPolicy {
  version: number;
  enabled: boolean;
  mode: PayoutMode;
  timezone: string;
  min_payout_amount: number;
  max_payout_amount: number | null;
  processing_fee_pct: number;
  tax_withholding_pct: number;
  reserve_pct: number;
  allowed_providers: PayoutProviderKey[];
  require_verified_bank_account: boolean;
  manual_review_above: number | null;
  /**
   * Where payout money comes from. The engine never assumes a provider can hold
   * customer funds: `ESCROW_PER_ORDER` (the default, and the only mode the
   * sandbox actually supports) funds each payout from that order's own escrow
   * hold, while the other modes draw on a funding account whose balance must
   * cover the payable before anything is submitted.
   */
  funding_mode: 'PROVIDER_MARKETPLACE_BALANCE' | 'PROVIDER_SUBACCOUNT' | 'DEDICATED_BANK_ACCOUNT' | 'ESCROW_PER_ORDER';
  /** Stable key of the funding account row (defaults to wmpc-marketplace-<ccy>). */
  funding_account_key: string | null;
  /** Tell authorised finance admins when a payout is parked for funding. */
  notify_finance_on_funding_delay: boolean;
  categories: Record<PayoutCategory, CategoryPayoutPolicy>;
  retry: { max_attempts: number; base_delay_minutes: number };
  sweep_interval_seconds: number;
  live_payouts_confirmed_at: string | null;
  live_payouts_confirmed_by: number | null;
  updated_at: string | null;
  updated_by: number | null;
}

export function defaultVendorPayoutPolicy(): VendorPayoutPolicy {
  return {
    version: 1,
    enabled: true,
    // Staging is the safe default: settlements are scheduled, evaluated and the
    // transfer instruction is created, but no money leaves the platform until a
    // Super Admin explicitly switches to LIVE after provider verification.
    mode: 'STAGING',
    timezone: DEFAULT_PLATFORM_TIMEZONE,
    min_payout_amount: 100,
    max_payout_amount: null,
    processing_fee_pct: 1.5,
    tax_withholding_pct: 7.5,
    reserve_pct: 0,
    allowed_providers: ['SANDBOX', 'PAYSTACK', 'FLUTTERWAVE', 'BANK_TRANSFER'],
    require_verified_bank_account: true,
    manual_review_above: null,
    funding_mode: 'ESCROW_PER_ORDER',
    funding_account_key: null,
    notify_finance_on_funding_delay: true,
    categories: {
      PHYSICAL: { enabled: true, trigger: 'DELIVERED_AND_COMPLETED', delay_days: 5, min_amount: null },
      DIGITAL: { enabled: true, trigger: 'PAYMENT_CONFIRMED', delay_days: 2, min_amount: null },
      FOOD: { enabled: true, trigger: 'DELIVERED_AND_COMPLETED', delay_days: 0, min_amount: null },
      SERVICE: { enabled: true, trigger: 'SERVICE_COMPLETED', delay_days: 0, min_amount: null },
    },
    retry: { max_attempts: 3, base_delay_minutes: 60 },
    sweep_interval_seconds: 60,
    live_payouts_confirmed_at: null,
    live_payouts_confirmed_by: null,
    updated_at: null,
    updated_by: null,
  };
}

// ------------------------------------------------------------------
// Pure helpers (unit-tested; no DB, no clock)
// ------------------------------------------------------------------

function num(value: unknown, fallback: number): number {
  const n = typeof value === 'string' ? Number(value) : value;
  return typeof n === 'number' && Number.isFinite(n) ? n : fallback;
}

function bool(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

function clampPct(value: unknown, fallback: number): number {
  const n = num(value, fallback);
  return Math.min(100, Math.max(0, n));
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/** True when the string is a valid IANA timezone for `Intl`. */
export function isValidTimeZone(timeZone: string): boolean {
  if (!timeZone || typeof timeZone !== 'string') return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone }).format(new Date(0));
    return true;
  } catch {
    return false;
  }
}

/**
 * Normalise an arbitrary stored/supplied policy into a complete, safe policy.
 * Unknown fields are dropped, invalid values fall back to defaults, and
 * category triggers are constrained to the semantics of that category:
 * a digital payout may only be clocked from payment confirmation (there is
 * nothing to deliver), while a physical/food payout may never be released
 * before verified delivery+completion.
 */
export function normalizeVendorPayoutPolicy(input: unknown): VendorPayoutPolicy {
  const base = defaultVendorPayoutPolicy();
  const raw = (input && typeof input === 'object' && !Array.isArray(input) ? input : {}) as Record<string, unknown>;
  const rawCategories = (raw.categories && typeof raw.categories === 'object' ? raw.categories : {}) as Record<string, unknown>;
  const rawRetry = (raw.retry && typeof raw.retry === 'object' ? raw.retry : {}) as Record<string, unknown>;
  const rawProviders = Array.isArray(raw.allowed_providers) ? raw.allowed_providers : base.allowed_providers;

  const allowedProviders = rawProviders
    .map((p) => String(p).toUpperCase())
    .filter((p): p is PayoutProviderKey => (PAYOUT_PROVIDERS as readonly string[]).includes(p));
  const providers = allowedProviders.length ? [...new Set(allowedProviders)] : base.allowed_providers;

  const timezone = typeof raw.timezone === 'string' && isValidTimeZone(raw.timezone) ? raw.timezone : base.timezone;
  const mode = (PAYOUT_MODES as readonly string[]).includes(String(raw.mode)) ? (String(raw.mode) as PayoutMode) : base.mode;

  const categories = {} as Record<PayoutCategory, CategoryPayoutPolicy>;
  for (const category of PAYOUT_CATEGORIES) {
    const rawCategory = (rawCategories[category] && typeof rawCategories[category] === 'object' ? rawCategories[category] : {}) as Record<string, unknown>;
    const fallback = base.categories[category];
    const triggerCandidate = String(rawCategory.trigger ?? fallback.trigger).toUpperCase();
    const trigger = (PAYOUT_TRIGGERS as readonly string[]).includes(triggerCandidate)
      ? (triggerCandidate as PayoutTrigger)
      : fallback.trigger;
    // Hard business invariants — a configuration can never bypass them.
    const enforcedTrigger: PayoutTrigger = category === 'DIGITAL'
      ? 'PAYMENT_CONFIRMED'
      : category === 'SERVICE'
        ? 'SERVICE_COMPLETED'
        : 'DELIVERED_AND_COMPLETED';
    const delay = Math.min(90, Math.max(0, Math.round(num(rawCategory.delay_days, fallback.delay_days))));
    const minCandidate = rawCategory.min_amount;
    const minAmount = minCandidate === null || minCandidate === undefined || minCandidate === ''
      ? null
      : Math.max(0, round2(num(minCandidate, 0)));
    categories[category] = {
      enabled: bool(rawCategory.enabled, fallback.enabled),
      trigger: enforcedTrigger === trigger ? trigger : enforcedTrigger,
      delay_days: delay,
      min_amount: minAmount,
    };
  }

  const minPayout = Math.max(0, round2(num(raw.min_payout_amount, base.min_payout_amount)));
  const maxRaw = raw.max_payout_amount;
  const maxPayout = maxRaw === null || maxRaw === undefined || maxRaw === ''
    ? null
    : Math.max(0, round2(num(maxRaw, 0)));
  const manualReviewRaw = raw.manual_review_above;
  const manualReviewAbove = manualReviewRaw === null || manualReviewRaw === undefined || manualReviewRaw === ''
    ? null
    : Math.max(0, round2(num(manualReviewRaw, 0)));

  return {
    version: Math.max(1, Math.round(num(raw.version, base.version))),
    enabled: bool(raw.enabled, base.enabled),
    mode,
    timezone,
    min_payout_amount: minPayout,
    // A max lower than the minimum would deadlock every payout; treat it as unset.
    max_payout_amount: maxPayout !== null && maxPayout >= minPayout ? maxPayout : null,
    processing_fee_pct: clampPct(raw.processing_fee_pct, base.processing_fee_pct),
    tax_withholding_pct: clampPct(raw.tax_withholding_pct, base.tax_withholding_pct),
    reserve_pct: clampPct(raw.reserve_pct, base.reserve_pct),
    allowed_providers: providers,
    require_verified_bank_account: bool(raw.require_verified_bank_account, base.require_verified_bank_account),
    manual_review_above: manualReviewAbove !== null && manualReviewAbove > 0 ? manualReviewAbove : null,
    funding_mode: (FUNDING_MODES as readonly string[]).includes(String(raw.funding_mode))
      ? (String(raw.funding_mode) as VendorPayoutPolicy['funding_mode'])
      : base.funding_mode,
    funding_account_key:
      typeof raw.funding_account_key === 'string' && raw.funding_account_key.trim()
        ? raw.funding_account_key.trim().slice(0, 120)
        : null,
    notify_finance_on_funding_delay: bool(raw.notify_finance_on_funding_delay, base.notify_finance_on_funding_delay),
    categories,
    retry: {
      max_attempts: Math.min(10, Math.max(1, Math.round(num(rawRetry.max_attempts, base.retry.max_attempts)))),
      base_delay_minutes: Math.min(24 * 60, Math.max(1, Math.round(num(rawRetry.base_delay_minutes, base.retry.base_delay_minutes)))),
    },
    sweep_interval_seconds: Math.min(3600, Math.max(15, Math.round(num(raw.sweep_interval_seconds, base.sweep_interval_seconds)))),
    live_payouts_confirmed_at: typeof raw.live_payouts_confirmed_at === 'string' ? raw.live_payouts_confirmed_at : null,
    live_payouts_confirmed_by: raw.live_payouts_confirmed_by == null ? null : Math.round(num(raw.live_payouts_confirmed_by, 0)) || null,
    updated_at: typeof raw.updated_at === 'string' ? raw.updated_at : null,
    updated_by: raw.updated_by == null ? null : Math.round(num(raw.updated_by, 0)) || null,
  };
}

/**
 * Map an order to exactly one of the four payout categories.
 *
 * Precedence: a kitchen order proves the FOOD pipeline (a mixed vendor may sell
 * both food and physical goods); then the vendor profile's declared type; then
 * the order's product types.
 */
export function resolvePayoutCategory(input: {
  vendorType?: string | null;
  productTypes?: Array<string | null | undefined>;
  hasKitchenOrder?: boolean;
}): PayoutCategory {
  if (input.hasKitchenOrder) return 'FOOD';
  const vendorType = String(input.vendorType ?? '').toUpperCase();
  if (vendorType === 'FOOD') return 'FOOD';
  if (vendorType === 'DIGITAL') return 'DIGITAL';
  if (vendorType === 'SERVICE') return 'SERVICE';

  const types = (input.productTypes ?? []).map((t) => String(t ?? '').toUpperCase()).filter(Boolean);
  if (types.length === 0) {
    return vendorType === 'PHYSICAL' ? 'PHYSICAL' : 'PHYSICAL';
  }
  const serviceTypes = new Set(['SERVICE', 'BOOKING']);
  const digitalTypes = new Set(['DIGITAL', 'COURSE', 'SUBSCRIPTION', 'STREAM', 'MEMBERSHIP', 'COMMUNITY', 'GIFT_CARD', 'EVENT_TICKET']);
  if (types.some((t) => serviceTypes.has(t))) return 'SERVICE';
  if (types.every((t) => digitalTypes.has(t))) return 'DIGITAL';
  return 'PHYSICAL';
}

/** Legacy vendor-category strings (Session 31) → the payout category. */
export function payoutCategoryFromVendorCategory(vendorCategory: string, productType?: string | null): PayoutCategory {
  const category = String(vendorCategory ?? '').toUpperCase();
  if (category === 'FOOD') return 'FOOD';
  if (category === 'DIGITAL') return 'DIGITAL';
  if (category === 'SERVICE') return 'SERVICE';
  if (category === 'PHYSICAL') return 'PHYSICAL';
  // GENERAL / unknown: derive from the product type, defaulting to PHYSICAL.
  return resolvePayoutCategory({ vendorType: 'GENERAL', productTypes: productType ? [productType] : [] });
}

/**
 * The exact instant a payout becomes due.
 *
 * 24-hour days are added in UTC milliseconds — deliberately NOT via
 * `Date.setDate()` (calendar) and NOT in the display timezone. A policy
 * timezone change, a server TZ change or a DST transition can therefore never
 * shorten or lengthen the payout delay.
 */
export function computePayoutDueAt(triggeredAt: Date | string, delayDays: number): Date {
  const start = triggeredAt instanceof Date ? triggeredAt : new Date(triggeredAt);
  if (Number.isNaN(start.getTime())) throw createError(400, 'INVALID_TRIGGER_TIME', 'Payout trigger time is invalid');
  const days = Math.max(0, Math.round(Number(delayDays) || 0));
  return new Date(start.getTime() + days * MS_PER_DAY);
}

/** Whole days between two instants (for audit detail only). */
export function daysBetween(from: Date, to: Date): number {
  return Math.round((to.getTime() - from.getTime()) / MS_PER_DAY);
}

/** Human-readable timestamp in the configured platform timezone (display only). */
export function formatInTimeZone(instant: Date | string, timeZone: string): string {
  const date = instant instanceof Date ? instant : new Date(instant);
  const zone = isValidTimeZone(timeZone) ? timeZone : DEFAULT_PLATFORM_TIMEZONE;
  const formatter = new Intl.DateTimeFormat('en-GB', {
    timeZone: zone,
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit',
    hour12: false,
  });
  const parts = Object.fromEntries(formatter.formatToParts(date).map((p) => [p.type, p.value]));
  return `${parts.year}-${parts.month}-${parts.day} ${parts.hour}:${parts.minute}:${parts.second} (${zone})`;
}

export interface SettlementAmountInput {
  gross: number;
  /** Vendor/category/global commission rate resolved from CommissionRule. */
  commissionPct: number;
  processingFeePct: number;
  taxWithholdingPct: number;
  reservePct?: number;
  affiliateCommission?: number;
  refundAdjustment?: number;
  otherFees?: number;
}

export interface SettlementAmountBreakdown {
  gross: number;
  wmpcFee: number;
  processingFee: number;
  affiliateCommission: number;
  tax: number;
  reserve: number;
  refundAdjustment: number;
  otherFees: number;
  net: number;
}

/**
 * Ledger-accurate vendor payable. Every deduction is explicit and the net can
 * never exceed the gross or go negative (a payout is never raised to cover
 * WMPC's own fees).
 */
export function computeSettlementAmounts(input: SettlementAmountInput): SettlementAmountBreakdown {
  const gross = Math.max(0, round2(num(input.gross, 0)));
  const wmpcFee = round2(gross * clampPct(input.commissionPct, 0) / 100);
  const processingFee = round2(gross * clampPct(input.processingFeePct, 0) / 100);
  const tax = round2(gross * clampPct(input.taxWithholdingPct, 0) / 100);
  const reserve = round2(gross * clampPct(input.reservePct ?? 0, 0) / 100);
  const affiliateCommission = round2(Math.max(0, num(input.affiliateCommission, 0)));
  const refundAdjustment = round2(Math.max(0, num(input.refundAdjustment, 0)));
  const otherFees = round2(Math.max(0, num(input.otherFees, 0)));
  const net = Math.max(0, round2(gross - wmpcFee - processingFee - tax - reserve - affiliateCommission - refundAdjustment - otherFees));
  return { gross, wmpcFee, processingFee, affiliateCommission, tax, reserve, refundAdjustment, otherFees, net };
}

/** Minimum that applies to a category (category override wins when higher). */
export function minimumForCategory(policy: VendorPayoutPolicy, category: PayoutCategory): number {
  const categoryMin = policy.categories[category]?.min_amount;
  return Math.max(policy.min_payout_amount, categoryMin ?? 0);
}

export interface PayoutDecision {
  action: 'PAY' | 'WAIT' | 'SKIP' | 'REVIEW';
  reason: string;
  dueAt?: Date;
}

/**
 * Pure "may this settlement be paid *now*?" decision.
 * `now` is injected so the worker and the tests share one clock.
 */
export function decidePayout(input: {
  policy: VendorPayoutPolicy;
  category: PayoutCategory;
  status: string;
  netAmount: number;
  dueAt: Date | null;
  now: Date;
  holdCode?: string | null;
  providerAvailable: boolean;
  transfersInFlight: number;
  confirmedTransferCount: number;
  manualReviewFlag?: string | null;
}): PayoutDecision {
  const { policy, category, status, netAmount, dueAt, now } = input;
  if (status === 'COMPLETED') return { action: 'SKIP', reason: 'already paid' };
  if (status === 'CANCELLED' || status === 'REVERSED') return { action: 'SKIP', reason: `settlement ${status.toLowerCase()}` };
  if (input.confirmedTransferCount > 0) return { action: 'SKIP', reason: 'a confirmed transfer already exists (duplicate-payout guard)' };
  if (!policy.enabled || policy.mode === 'OFF') return { action: 'SKIP', reason: 'automatic payouts are disabled' };
  if (!policy.categories[category]?.enabled) return { action: 'SKIP', reason: `payouts for ${category} are disabled` };
  if (input.holdCode) return { action: 'WAIT', reason: `held: ${input.holdCode}` };
  if (status === 'REQUIRES_REVIEW') return { action: 'REVIEW', reason: 'settlement requires manual review' };
  if (input.manualReviewFlag) return { action: 'REVIEW', reason: `flagged: ${input.manualReviewFlag}` };
  if (input.transfersInFlight > 0) return { action: 'WAIT', reason: 'a transfer is already in flight' };
  if (!dueAt) return { action: 'WAIT', reason: 'payout clock has not started (trigger not verified)' };
  if (Number.isNaN(dueAt.getTime()) || dueAt.getTime() > now.getTime()) {
    return { action: 'WAIT', reason: 'payout is scheduled for a future instant', dueAt: dueAt ?? undefined };
  }
  if (netAmount < minimumForCategory(policy, category)) {
    return { action: 'WAIT', reason: `net below the ${category} minimum payout` };
  }
  if (policy.max_payout_amount !== null && netAmount > policy.max_payout_amount) {
    return { action: 'REVIEW', reason: 'net exceeds the configured settlement limit' };
  }
  if (policy.manual_review_above !== null && netAmount > policy.manual_review_above) {
    return { action: 'REVIEW', reason: 'net exceeds the manual-review threshold' };
  }
  if (!input.providerAvailable) return { action: 'WAIT', reason: 'no permitted payout provider is available' };
  return { action: 'PAY', reason: 'due and all settlement checks passed', dueAt };
}

/** Retry schedule for temporary provider failures (exponential, capped). */
export function payoutRetryAt(policy: VendorPayoutPolicy, failures: number, now = new Date()): { canRetry: boolean; nextRetryAt: Date | null; reason: string } {
  const attempts = Math.max(0, Math.floor(failures));
  if (attempts >= policy.retry.max_attempts) {
    return { canRetry: false, nextRetryAt: null, reason: `maximum of ${policy.retry.max_attempts} payout attempts reached — flagged for investigation` };
  }
  const delayMs = policy.retry.base_delay_minutes * 60 * 1000 * Math.pow(2, attempts);
  return { canRetry: true, nextRetryAt: new Date(now.getTime() + delayMs), reason: `retry ${attempts + 1}/${policy.retry.max_attempts} scheduled in ${Math.round(delayMs / 60000)} min` };
}

/** Display projection for the Super Admin screen (times in the configured zone). */
export function payoutPolicyView(policy: VendorPayoutPolicy) {
  return {
    ...policy,
    display: {
      timezone: policy.timezone,
      categories: Object.fromEntries(
        PAYOUT_CATEGORIES.map((category) => [
          category,
          {
            ...policy.categories[category],
            /** Human sentence the UI renders without re-deriving policy. */
            description: describeCategoryPolicy(category, policy.categories[category]),
          },
        ]),
      ),
    },
  };
}

export function describeCategoryPolicy(category: PayoutCategory, rule: CategoryPayoutPolicy): string {
  const when = rule.trigger === 'PAYMENT_CONFIRMED'
    ? 'verified payment confirmation'
    : rule.trigger === 'SERVICE_COMPLETED'
      ? 'verified service completion'
      : 'verified delivery + completion';
  if (rule.delay_days === 0) return `Pay automatically on ${when}`;
  return `Pay ${rule.delay_days} × 24h after ${when}`;
}

// ------------------------------------------------------------------
// Persistence (platform_settings; short in-process cache)
// ------------------------------------------------------------------

type CacheEntry = { policy: VendorPayoutPolicy; loadedAt: number };
let cache: CacheEntry | null = null;
const CACHE_TTL_MS = 5_000;

export function invalidatePayoutPolicyCache(): void {
  cache = null;
}

export function parseStoredPayoutPolicy(value: unknown): VendorPayoutPolicy {
  return normalizeVendorPayoutPolicy(value);
}

/** Load the platform policy (defaults when the row does not exist yet). */
export async function loadVendorPayoutPolicy(options: { fresh?: boolean } = {}): Promise<VendorPayoutPolicy> {
  if (!options.fresh && cache && Date.now() - cache.loadedAt < CACHE_TTL_MS) return cache.policy;
  const settingKey = resolvePayoutPolicySettingKey();
  const row = await withTenantContext(getServiceContext('payoutPolicy.service'), async (dbtx) =>
    dbtx.platformSetting.findUnique({ where: { key: settingKey } }),
  );
  const policy = parseStoredPayoutPolicy(row?.value ?? {});
  policy.updated_at = row?.updated_at?.toISOString() ?? null;
  policy.updated_by = row?.updated_by ?? null;
  cache = { policy, loadedAt: Date.now() };
  return policy;
}

export interface SavePayoutPolicyInput extends Partial<Omit<VendorPayoutPolicy, 'version'>> {
  /** Required to switch to LIVE: a deliberate, auditable confirmation. */
  confirmLivePayouts?: boolean;
  actorId?: number;
}

/**
 * Persist the policy. Switching to LIVE requires `confirmLivePayouts` and is
 * recorded with who/when in the policy row itself (on top of the audit log).
 */
export async function saveVendorPayoutPolicy(input: SavePayoutPolicyInput): Promise<VendorPayoutPolicy> {
  const current = await loadVendorPayoutPolicy({ fresh: true });
  const mergedInput: Record<string, unknown> = {
    ...current,
    ...input,
    version: current.version + 1,
    live_payouts_confirmed_at: current.live_payouts_confirmed_at,
    live_payouts_confirmed_by: current.live_payouts_confirmed_by,
  };
  const next = normalizeVendorPayoutPolicy(mergedInput);

  if (next.mode === 'LIVE' && !input.confirmLivePayouts && current.mode !== 'LIVE') {
    throw createError(400, 'LIVE_PAYOUTS_NOT_CONFIRMED',
      'Switching to LIVE payouts requires confirmLivePayouts=true after staging verification (provider, webhook signature, bank settlement and duplicate-payout protections).');
  }
  if (next.mode === 'LIVE' && current.mode !== 'LIVE') {
    next.live_payouts_confirmed_at = new Date().toISOString();
    next.live_payouts_confirmed_by = input.actorId ?? null;
  }
  if (next.mode !== 'LIVE') {
    next.live_payouts_confirmed_at = null;
    next.live_payouts_confirmed_by = null;
  }
  next.updated_at = new Date().toISOString();
  next.updated_by = input.actorId ?? null;

  const settingKey = resolvePayoutPolicySettingKey();
  await withTenantContext(getServiceContext('payoutPolicy.service'), async (dbtx) => {
    await dbtx.platformSetting.upsert({
      where: { key: settingKey },
      update: { value: next as unknown as Prisma.InputJsonValue, category: 'finance', updated_by: input.actorId ?? null },
      create: { key: settingKey, value: next as unknown as Prisma.InputJsonValue, category: 'finance', updated_by: input.actorId ?? null },
    });
  });
  invalidatePayoutPolicyCache();
  cache = { policy: next, loadedAt: Date.now() };
  return next;
}

/** Test/worker helper: build a policy without touching settings. */
export function policyWith(overrides: Record<string, unknown>): VendorPayoutPolicy {
  const base = defaultVendorPayoutPolicy();
  return normalizeVendorPayoutPolicy({
    ...base,
    ...overrides,
    categories: { ...base.categories, ...(overrides.categories as Record<string, unknown> | undefined) },
    retry: { ...base.retry, ...(overrides.retry as Record<string, unknown> | undefined) },
  });
}
