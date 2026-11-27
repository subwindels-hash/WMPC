import { PrismaClient, Prisma, GatewayName, PaymentIntent, PaymentAttempt } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import crypto from 'crypto';
import {
  withTenantId,
  withTenantContext,
  withFreshTenantContext,
  getServiceContext,
  getTenantContext,
  runWithTenantContext,
} from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';
import { gateways, settleGatewayPaymentSuccess } from './paymentGateway.service.js';
import type { VerifyResult } from './gateways/types.js';
import {
  smartProviderScore,
  geoBillingDecide,
  failoverSelect,
  webhookEventNormalize,
  updateIntentStatus,
  recordAttempt,
  selectProvider,
  upsertProviderAccount,
  listProviderAccounts,
  listAttempts,
  listGeoRules,
  listHealth,
  ingestWebhook,
  markWebhookProcessed,
} from './paymentIntentEngine.service.js';
import { emitFinancialEvent } from './financialEvents.service.js';
import { assertFeatureEnabled, FEATURE_KEYS } from './platformFeatureControl.service.js';
import { providerFeatureKey, methodFeatureKey } from './platformFeatureControl.catalog.js';

const prisma = new PrismaClient(prismaClientOptions());

// ============================================================
// Session 32.1 — Real Provider Execution for the Payment Intent
// Engine (S30). Wires the existing Step 17 gateway adapters
// (Paystack/Flutterwave/Stripe/PayPal/Blockonomics) into the
// intent lifecycle: routing (geo rules → smart score → failover
// semantics from the engine) → idempotent attempt → adapter
// initialize/verify/webhook → state machine → financial events.
// LIVE when provider env keys are configured, SANDBOX simulation
// otherwise (existing sandboxIsolation contract — never touches
// real funds). No new gateway/payment system is built here.
// ============================================================

export interface ProviderCapability {
  countries: string[];
  currencies: string[];
  methods: string[];
  feePercent: number;
  fixedFee: number;
  settlementSupported: boolean;
}

/** Static capability catalog per adapter (defaults; ProviderAccount rows override via admin). */
export const PROVIDER_CAPABILITIES: Record<string, ProviderCapability> = {
  PAYSTACK: { countries: ['NG', 'GH', 'ZA', 'KE', '*'], currencies: ['NGN', 'GHS', 'ZAR', 'KES', 'USD'], methods: ['card', 'bank_transfer', 'ussd', 'mobile_money', '*'], feePercent: 1.5, fixedFee: 100, settlementSupported: true },
  FLUTTERWAVE: { countries: ['NG', 'GH', 'KE', 'UG', 'ZA', 'TZ', '*'], currencies: ['NGN', 'GHS', 'KES', 'UGX', 'ZAR', 'USD', 'GBP', 'EUR'], methods: ['card', 'bank_transfer', 'mobile_money', 'ussd', '*'], feePercent: 1.4, fixedFee: 0, settlementSupported: true },
  STRIPE: { countries: ['US', 'GB', 'CA', 'AU', 'DE', 'FR', '*'], currencies: ['USD', 'GBP', 'EUR', 'CAD', 'AUD'], methods: ['card', 'wallet', '*'], feePercent: 2.9, fixedFee: 30, settlementSupported: true },
  PAYPAL: { countries: ['US', 'GB', 'DE', 'FR', '*'], currencies: ['USD', 'GBP', 'EUR'], methods: ['wallet', 'card', '*'], feePercent: 3.49, fixedFee: 0, settlementSupported: true },
  BLOCKONOMICS: { countries: ['*'], currencies: ['BTC', 'USD'], methods: ['crypto', '*'], feePercent: 1.0, fixedFee: 0, settlementSupported: false },
};

export type ExecutionMode = 'LIVE' | 'SANDBOX' | 'UNAVAILABLE';

/** LIVE = adapter env keys configured; SANDBOX = simulated (no real funds); UNAVAILABLE = no adapter exists. */
export function executionMode(provider: string): { mode: ExecutionMode; reason: string } {
  const adapter = gateways[provider as GatewayName];
  if (!adapter) return { mode: 'UNAVAILABLE', reason: `no Step 17 adapter registered for ${provider}` };
  return adapter.isConfigured()
    ? { mode: 'LIVE', reason: `${provider} live — provider API keys configured` }
    : { mode: 'SANDBOX', reason: `${provider} sandbox — no API keys; deterministic simulation, no real funds moved` };
}

export function adapterForProvider(provider: string) {
  return gateways[provider as GatewayName] ?? null;
}

/** Keep live provider PENDING results confirmable instead of converting them to failure. */
export function providerConfirmationDisposition(status: VerifyResult['status']): 'SUCCEEDED' | 'PENDING' | 'FAILED' {
  if (status === 'SUCCESS') return 'SUCCEEDED';
  if (status === 'PENDING') return 'PENDING';
  return 'FAILED';
}

/** Deterministic per-attempt idempotency key (attempt N of an intent). */
export function attemptKey(intentKeyVal: string, attemptNumber: number): string {
  return `${intentKeyVal}:a${attemptNumber}`;
}

/** Deterministic sandbox outcome — tests/dev never hit real providers; default success, forceable. */
export function sandboxOutcome(opts: { force?: 'success' | 'failure'; amount: number }): { success: boolean; reason: string } {
  if (opts.force === 'success') return { success: true, reason: 'sandbox forced success' };
  if (opts.force === 'failure') return { success: false, reason: 'sandbox forced failure' };
  if (!(opts.amount > 0)) return { success: false, reason: 'sandbox rejected non-positive amount' };
  return { success: true, reason: 'sandbox default success' };
}

/** Provider-agnostic intent reference extraction from a verified webhook payload. */
export function webhookReferenceFor(provider: string, raw: Record<string, unknown>): string | null {
  const anyRaw = raw as Record<string, any>; // provider payloads are heterogeneous JSON
  const candidate =
    anyRaw?.data?.object?.metadata?.reference ?? // Stripe (payment_intent.*)
    anyRaw?.data?.reference ?? // Paystack / Flutterwave (charge.completed / etc.)
    anyRaw?.reference ??
    anyRaw?.intent_key ??
    anyRaw?.data?.tx_ref ??
    null;
  if (!candidate) return null;
  const ref = String(candidate);
  return ref.length > 0 && ref.length <= 128 ? ref : null;
}

/** Deterministic provider-event dedupe id (provider id when present, else content hash — identical replays dedupe). */
export function webhookEventIdFor(rawBody: string, parsed: Record<string, unknown> | null): string {
  const id = (parsed as Record<string, any> | null)?.id ?? (parsed as Record<string, any> | null)?.event_id;
  if (id) return String(id);
  return `hash:${crypto.createHash('sha256').update(rawBody).digest('hex').slice(0, 32)}`;
}

/**
 * Fold the LATEST ProviderHealthMetric per provider into the ProviderAccount
 * rows consumed by smartProviderScore (pure). Before this, recorded health was
 * a dead seam — routing always scored the 95/99 defaults. First row per
 * provider wins because listHealth orders by period DESC (latest first).
 */
export function mergeHealthIntoAccounts<T extends { provider: string }>(
  accounts: T[],
  healthRows: Array<{ provider: string; success_rate: unknown; availability: unknown; avg_latency_ms: number | null }>
): Array<T & { success_rate?: number; availability?: number; avg_latency_ms?: number | null }> {
  const latest = new Map<string, { success_rate: number; availability: number; avg_latency_ms: number | null }>();
  for (const h of healthRows) {
    if (!latest.has(h.provider)) {
      latest.set(h.provider, { success_rate: Number(h.success_rate), availability: Number(h.availability), avg_latency_ms: h.avg_latency_ms });
    }
  }
  return accounts.map((a) => {
    const m = latest.get(a.provider);
    if (!m) return { ...a };
    return { ...a, success_rate: m.success_rate, availability: m.availability, avg_latency_ms: m.avg_latency_ms ?? null };
  });
}

/**
 * Session 35 — Provider health-rollup scheduler (carried item #2)
 * Aggregates the latest ProviderHealthMetric per provider into a lightweight
 * rollup table (or can be consumed directly). Runs periodically.
 * Pure + idempotent — safe to call from BullMQ or sweeps.job.
 */
export async function runProviderHealthRollup() {
  const healthRows = await listHealth();
  const latest = new Map<string, any>();
  for (const h of healthRows) {
    if (!latest.has(h.provider)) latest.set(h.provider, h);
  }
  // For now we simply return the latest snapshot (can be stored in a
  // ProviderHealthRollup table later if product owner requests persistence).
  return Array.from(latest.values());
}

/**
 * Pick the execution provider for an intent: geo-billing rule first (engine
 * helper), then smart score, then engine failover semantics (FAILED/PENDING/
 * SUCCEEDED attempts are never retried — double-charge protection).
 */
export function pickExecutionProvider(input: {
  accounts: Array<{ provider: string; countries: string[]; currencies: string[]; methods: string[]; is_active: boolean; settlement_supported: boolean; fee_percent: unknown; fixed_fee: unknown; success_rate?: number | null; availability?: number | null; avg_latency_ms?: number | null }>;
  geoRules: Array<{ country?: string | null; currency?: string | null; payment_method?: string | null; product_type?: string | null; transaction_type?: string | null; preferred_provider?: string | null; priority: number; is_active: boolean }>;
  ctx: { country: string; currency: string; method: string; needsSettlement: boolean; productType?: string; transactionType?: string };
  attempts: Array<{ provider: string; status: string }>;
}): { provider: string | null; score: number; reasons: string[]; geoRule: string } {
  const geo = geoBillingDecide(input.geoRules, {
    country: input.ctx.country,
    currency: input.ctx.currency,
    method: input.ctx.method,
    productType: input.ctx.productType,
    transactionType: input.ctx.transactionType,
  });

  const scored = input.accounts.map((a) => ({
    provider: a.provider,
    ...smartProviderScore(
      {
        fee_percent: Number(a.fee_percent),
        fixed_fee: Number(a.fixed_fee),
        success_rate: Number(a.success_rate ?? 95),
        availability: Number(a.availability ?? 99),
        avg_latency_ms: a.avg_latency_ms ?? null,
        countries: a.countries,
        currencies: a.currencies,
        methods: a.methods,
        is_active: a.is_active,
        settlement_supported: a.settlement_supported,
      },
      { country: input.ctx.country, currency: input.ctx.currency, method: input.ctx.method, needsSettlement: input.ctx.needsSettlement }
    ),
  }));

  // Score-ordered eligible candidates (score 0 = ineligible, reasons recorded by the engine helper)
  const candidates = scored.filter((s) => s.score > 0).sort((x, y) => y.score - x.score);
  const byProvider = new Map(candidates.map((c) => [c.provider, c]));

  // Ordered preference: geo rule winner first (when eligible), then best score;
  // failoverSelect applies the engine's never-retry exclusion with auditable reason.
  const ordered: string[] = [];
  if (geo.provider && byProvider.has(geo.provider)) ordered.push(geo.provider);
  for (const c of candidates) if (!ordered.includes(c.provider)) ordered.push(c.provider);

  const pick = failoverSelect(input.attempts, ordered, true);
  if (!pick.provider) {
    return {
      provider: null,
      score: 0,
      reasons: [pick.reason, ...scored.filter((s) => s.score === 0).map((s) => `${s.provider}: ${s.reasons.join('; ')}`)],
      geoRule: geo.rule,
    };
  }
  const chosen = byProvider.get(pick.provider);
  const geoNote = geo.provider === pick.provider ? `geo-billing ${geo.rule}` : geo.matched ? `geo rule preferred provider unavailable/exhausted (${geo.rule})` : geo.rule;
  return { provider: pick.provider, score: chosen?.score ?? 0, reasons: [geoNote, pick.reason, ...(chosen?.reasons ?? [])], geoRule: geo.rule };
}

/** Idempotently sync ProviderAccount rows from the capability catalog + live env config. */
export async function syncProviderAccounts(tenantId = 0) {
  const synced: Array<{ provider: string; mode: ExecutionMode; accountId: number }> = [];
  for (const [provider, caps] of Object.entries(PROVIDER_CAPABILITIES)) {
    const mode = executionMode(provider);
    const account = await upsertProviderAccount({
      tenantId,
      provider,
      isActive: true,
      countries: [...caps.countries],
      currencies: [...caps.currencies],
      methods: [...caps.methods],
      feePercent: caps.feePercent,
      fixedFee: caps.fixedFee,
      settlementSupported: caps.settlementSupported,
      config: { mode: mode.mode, note: mode.reason, synced_at: new Date().toISOString(), source: 'session32.provider-sync' },
    });
    synced.push({ provider, mode: mode.mode, accountId: account.id });
  }
  return synced;
}

export function executionModeMatrix() {
  return Object.keys(PROVIDER_CAPABILITIES).map((provider) => ({ provider, ...executionMode(provider), capabilities: PROVIDER_CAPABILITIES[provider] }));
}

/**
 * LIVE-mode money landing for a SUCCEEDED intent (Session 30 Deep Batch 2).
 * The provider has captured real funds; the canonical Step 17 settle chain
 * must record them (PaymentTransaction SUCCESS → order PENDING→PAID claim →
 * escrow hold → stock/digital/loyalty hooks → wallet top-up) or the money is
 * in the air. Deterministic gateway_reference = intent_key makes confirm/webhook
 * replays exact replays (unique (gateway, reference)). SANDBOX intents NEVER
 * touch money (sandboxIsolation contract). A settlement failure never reverts
 * the intent (provider money may already be captured — never retry
 * may-have-succeeded); it is surfaced as a financial event for reconciliation
 * + Revenue Guardian review.
 */
export async function settleIntentMoney(intent: {
  id: number;
  intent_key: string;
  customer_id: number | null;
  merchant_id: number | null;
  order_id: number | null;
  amount: unknown;
  currency: string | null;
  tenant_id: number | null;
  metadata?: unknown;
}, provider: string, providerVerification?: VerifyResult): Promise<{ settled: boolean; reason: string }> {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('paymentExecution.service'), async (dbtx) => {
  const prisma = dbtx;

  if (executionMode(provider).mode !== 'LIVE') {
    return { settled: false, reason: 'sandbox — no real funds moved, nothing to settle' };
  }
  const userId = intent.customer_id ?? intent.merchant_id ?? null;
  if (!userId) {
    await emitFinancialEvent({
      eventKey: `settle:${intent.intent_key}:unattributable`,
      eventType: 'payment.settlement_failure',
      aggregateType: 'payment_intent',
      aggregateId: intent.id,
      tenantId: intent.tenant_id,
      payload: { reference: intent.intent_key, intent_id: intent.id, amount: Number(intent.amount), error: 'no attributable user (customer_id/merchant_id null) — manual reconciliation required' },
      emittedBy: 'PAYMENT_ENGINE',
    }).catch(() => undefined);
    return { settled: false, reason: 'no attributable user — flagged for reconciliation' };
  }
  // Deterministic reference = intent_key → exactly one PaymentTransaction per intent
  const existing = await prisma.paymentTransaction.findUnique({
    where: { gateway_gateway_reference: { gateway: provider as GatewayName, gateway_reference: intent.intent_key } },
  });
  if (!existing) {
    try {
      await prisma.paymentTransaction.create({
        data: withTenantId({
          user_id: userId,
          order_id: intent.order_id,
          gateway: provider as GatewayName,
          gateway_reference: intent.intent_key,
          amount: Number(intent.amount),
          currency: intent.currency ?? 'NGN',
          status: 'INITIATED',
          metadata: { ...((intent.metadata && typeof intent.metadata === 'object' && !Array.isArray(intent.metadata)) ? intent.metadata as Record<string, unknown> : {}), source: 'payment_intent', intent_id: intent.id, intent_key: intent.intent_key },
        }),
      });
    } catch (err) {
      if ((err as { code?: string }).code !== 'P2002') throw err; // P2002 = concurrent creation — treat as existing
    }
  }
  try {
    await settleGatewayPaymentSuccess(userId, provider as GatewayName, intent.intent_key, providerVerification);
    return { settled: true, reason: 'funds landed via canonical settle chain' };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await emitFinancialEvent({
      eventKey: `settle:${intent.intent_key}:failed`,
      eventType: 'payment.settlement_failure',
      aggregateType: 'payment_intent',
      aggregateId: intent.id,
      tenantId: intent.tenant_id,
      payload: { reference: intent.intent_key, intent_id: intent.id, customer_id: intent.customer_id, order_id: intent.order_id, amount: Number(intent.amount), currency: intent.currency ?? 'NGN', error: message, provider },
      emittedBy: 'PAYMENT_ENGINE',
    }).catch(() => undefined);
    console.error(`[payment-execution] intent ${intent.intent_key} succeeded but settlement failed:`, message);
    return { settled: false, reason: message };
  }
  });}

// ---- Orchestration ----

function ensureExecutable(intent: PaymentIntent) {
  if (intent.status === 'SUCCEEDED') throw createError(409, 'ALREADY_SUCCEEDED', 'intent already succeeded — never re-charge');
  if (['REFUNDED', 'PARTIALLY_REFUNDED'].includes(intent.status)) throw createError(409, 'INTENT_' + intent.status, 'refunded intents cannot be executed');
  if (intent.status === 'FAILED' || intent.status === 'CANCELLED') {
    throw createError(400, 'INTENT_TERMINAL', `intent is ${intent.status} — create a new intent; terminal intents are never resurrected (auditability)`);
  }
}

async function latestAttempt(
  intentId: number,
  client: PrismaClient | Prisma.TransactionClient = prisma,
): Promise<PaymentAttempt | null> {
  const attempts = await client.paymentAttempt.findMany({ where: { intent_id: intentId }, orderBy: { attempt_number: 'desc' }, take: 1 });
  return attempts[0] ?? null;
}

async function runWithExecutionIntentScope<T>(intentId: number, fn: () => Promise<T>): Promise<T> {
  const ambient = getTenantContext();
  const intent = await withFreshTenantContext(paymentWebhookContext(null), (idtx) =>
    idtx.paymentIntent.findUnique({
      where: { id: intentId },
      select: { id: true, tenant_id: true, customer_id: true, merchant_id: true },
    }),
  );
  if (!intent) throw createError(404, 'NOT_FOUND', 'Intent not found');
  if (ambient?.tenantId != null && intent.tenant_id != null && ambient.tenantId !== intent.tenant_id) {
    throw createError(403, 'TENANT_MISMATCH', 'Payment intent belongs to another tenant');
  }
  if (ambient?.userId != null && ambient.platformRole === 'CUSTOMER' && intent.customer_id != null && intent.customer_id !== ambient.userId) {
    throw createError(403, 'FORBIDDEN', 'Cannot execute or confirm another customer payment intent');
  }
  if (ambient?.userId != null && ambient.platformRole === 'VENDOR' && intent.merchant_id != null && intent.merchant_id !== ambient.userId) {
    throw createError(403, 'FORBIDDEN', 'Cannot execute or confirm another merchant payment intent');
  }
  if (intent.tenant_id != null && ambient && ambient.tenantId == null) {
    return runWithTenantContext({ ...ambient, tenantId: intent.tenant_id }, fn);
  }
  return fn();
}

/**
 * Execute a payment intent: route → record idempotent attempt → adapter
 * initialize (LIVE → customer redirect / REQUIRES_ACTION) or deterministic
 * sandbox completion. Finalization happens via confirmPaymentIntent or the
 * engine webhook gateway.
 */
export async function executePaymentIntent(intentId: number, opts: { email?: string; sandboxForce?: 'success' | 'failure'; needsSettlement?: boolean; preferredProvider?: string } = {}) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return runWithExecutionIntentScope(intentId, async () =>
  withTenantContext(getServiceContext('paymentExecution.service'), async (dbtx) => {
  const prisma = dbtx;

  const intent = await prisma.paymentIntent.findUnique({ where: { id: intentId } });
  if (!intent) throw createError(404, 'NOT_FOUND', 'Intent not found');
  ensureExecutable(intent);

  // Provider rows: lazily sync from the catalog on first execution (idempotent upsert).
  let accounts = await listProviderAccounts(intent.tenant_id ?? 0);
  if (accounts.length === 0) {
    await syncProviderAccounts(intent.tenant_id ?? 0);
    accounts = await listProviderAccounts(intent.tenant_id ?? 0);
  }
  const geoRules = await listGeoRules(intent.tenant_id ?? undefined);
  const attempts = await listAttempts(intentId);

  // Live health (ProviderHealthMetric) feeds smartProviderScore — the recorded
  // health seam is real, not decorative (latest period per provider wins).
  const healthRows = await listHealth();
  const accountsWithHealth = mergeHealthIntoAccounts(accounts, healthRows);
  const candidateAccounts = opts.preferredProvider
    ? accountsWithHealth.filter((account) => account.provider === opts.preferredProvider!.toUpperCase())
    : accountsWithHealth;
  if (opts.preferredProvider && candidateAccounts.length === 0) {
    throw createError(422, 'PREFERRED_PROVIDER_UNAVAILABLE', `${opts.preferredProvider} is not an eligible configured provider account`);
  }

  const pick = pickExecutionProvider({
    accounts: candidateAccounts,
    geoRules,
    ctx: {
      country: intent.customer_country ?? 'NG',
      currency: intent.currency ?? 'NGN',
      method: intent.payment_method ?? 'card',
      needsSettlement: opts.needsSettlement ?? Boolean(intent.merchant_id),
      productType: intent.product_type ?? undefined,
    },
    attempts,
  });
  if (!pick.provider) throw createError(422, 'NO_ELIGIBLE_PROVIDER', `no eligible provider: ${pick.reasons.join(' | ')}`);

  // Platform Feature Control — stop NEW usage when checkout, the picked
  // provider, or the payment method is toggled off. Existing in-flight
  // transactions (confirm / webhooks / settlement of already-executed
  // intents) are intentionally NOT gated (§6/§19 safe-disable).
  await assertFeatureEnabled(FEATURE_KEYS.PAYMENTS_CHECKOUT);
  const providerKey = providerFeatureKey(pick.provider);
  if (providerKey) await assertFeatureEnabled(providerKey);
  const methodKey = intent.payment_method ? methodFeatureKey(intent.payment_method) : null;
  if (methodKey) await assertFeatureEnabled(methodKey);

  await selectProvider(intentId, pick.provider, pick.reasons, pick.score);

  const attemptNumber = attempts.length + 1;
  const idemKey = attemptKey(intent.intent_key, attemptNumber);
  let attempt: PaymentAttempt;
  try {
    attempt = await recordAttempt({ intentId, attemptNumber, provider: pick.provider, idempotencyKey: idemKey });
  } catch (err) {
    if ((err as { statusCode?: number }).statusCode === 409) throw err;
    throw err;
  }

  const mode = executionMode(pick.provider);
  const email = opts.email;

  // CREATED → PENDING (already-PENDING intents are valid retries — never
  // self-transition; a retry after e.g. EMAIL_REQUIRED must not throw)
  if (intent.status === 'CREATED') {
    await updateIntentStatus(intentId, 'PENDING');
  }

  if (mode.mode === 'LIVE') {
    const adapter = adapterForProvider(pick.provider)!;
    if (!email) {
      await prisma.paymentAttempt.update({ where: { id: attempt.id }, data: { status: 'FAILED', error: 'customer email required for live provider initialization' } });
      throw createError(400, 'EMAIL_REQUIRED', 'customer email is required to initialize a live provider payment');
    }
    const result = await adapter.initialize({
      amount: Number(intent.amount),
      currency: intent.currency,
      reference: intent.intent_key,
      email,
      metadata: { intentId: intent.id, attemptId: attempt.id, attemptNumber, idempotencyKey: idemKey, callbackPath: '/api/v1/payment-intent-engine/webhooks/blockonomics' },
    });
    await prisma.paymentAttempt.update({ where: { id: attempt.id }, data: { status: 'PROCESSING', provider_transaction_id: result.providerTransactionId ?? result.reference } });
    await updateIntentStatus(intentId, 'REQUIRES_ACTION');
    return { intentId, attemptId: attempt.id, attemptNumber, provider: pick.provider, mode: mode.mode, status: 'REQUIRES_ACTION', authorizationUrl: result.authorizationUrl ?? null, reference: intent.intent_key, score: pick.score, reasons: pick.reasons };
  }

  // SANDBOX — deterministic finalize (no external call)
  const outcome = sandboxOutcome({ force: opts.sandboxForce, amount: Number(intent.amount) });
  const current = await prisma.paymentIntent.findUnique({ where: { id: intentId } });
  if (current!.status === 'PENDING') await updateIntentStatus(intentId, 'PROCESSING');
  if (outcome.success) {
    await prisma.paymentAttempt.update({ where: { id: attempt.id }, data: { status: 'SUCCEEDED', provider_transaction_id: `SBX-${idemKey}` } });
    await updateIntentStatus(intentId, 'SUCCEEDED');
    return { intentId, attemptId: attempt.id, attemptNumber, provider: pick.provider, mode: mode.mode, status: 'SUCCEEDED', reference: intent.intent_key, providerTransactionId: `SBX-${idemKey}`, sandboxNote: outcome.reason, score: pick.score, reasons: pick.reasons };
  }
  await prisma.paymentAttempt.update({ where: { id: attempt.id }, data: { status: 'FAILED', error: outcome.reason } });
  await updateIntentStatus(intentId, 'FAILED', { recentFailureCount: attempts.filter((a) => a.status === 'FAILED').length + 1 });
  return { intentId, attemptId: attempt.id, attemptNumber, provider: pick.provider, mode: mode.mode, status: 'FAILED', reference: intent.intent_key, sandboxNote: outcome.reason, score: pick.score, reasons: pick.reasons };
  }));}

/**
 * Confirm an intent after the customer completes the provider flow
 * (LIVE: adapter verify; SANDBOX: deterministic outcome).
 */
export async function confirmPaymentIntent(intentId: number, opts: { sandboxForce?: 'success' | 'failure' } = {}) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return runWithExecutionIntentScope(intentId, async () =>
  withTenantContext(getServiceContext('paymentExecution.service'), async (dbtx) => {
  const prisma = dbtx;

  const intent = await prisma.paymentIntent.findUnique({ where: { id: intentId } });
  if (!intent) throw createError(404, 'NOT_FOUND', 'Intent not found');
  ensureExecutable(intent);
  if (!['REQUIRES_ACTION', 'PROCESSING', 'PENDING'].includes(intent.status)) {
    throw createError(400, 'NOT_CONFIRMABLE', `intent is ${intent.status} — only REQUIRES_ACTION/PROCESSING/PENDING intents confirm`);
  }
  const provider = intent.selected_provider;
  if (!provider) throw createError(400, 'NO_PROVIDER_SELECTED', 'execute the intent before confirming');
  const mode = executionMode(provider);
  const attempt = await latestAttempt(intentId, prisma);

  let succeeded: boolean;
  let providerPending = false;
  let note: string;
  let providerTx: string | undefined;
  let providerVerification: VerifyResult | undefined;
  if (mode.mode === 'LIVE') {
    const adapter = adapterForProvider(provider)!;
    const result = await adapter.verify(intent.intent_key, { providerTransactionId: attempt?.provider_transaction_id ?? undefined });
    const disposition = providerConfirmationDisposition(result.status);
    succeeded = disposition === 'SUCCEEDED';
    providerPending = disposition === 'PENDING';
    note = `live verify → ${result.status}`;
    providerTx = result.providerTransactionId ?? result.reference;
    providerVerification = result;
  } else {
    const outcome = sandboxOutcome({ force: opts.sandboxForce, amount: Number(intent.amount) });
    succeeded = outcome.success;
    note = outcome.reason;
    providerTx = `SBX-${intent.intent_key}`;
  }

  // A valid provider response that says payment is still pending must remain
  // confirmable. In particular, a crypto intent can take minutes to confirm;
  // treating PENDING as FAILED would close the intent before its callback lands.
  if (providerPending) {
    return { intentId, provider, mode: mode.mode, status: 'PENDING', note, providerTransactionId: providerTx };
  }

  if (intent.status === 'REQUIRES_ACTION' || intent.status === 'PENDING') await updateIntentStatus(intentId, 'PROCESSING');
  if (attempt && attempt.status !== 'SUCCEEDED') {
    await prisma.paymentAttempt.update({ where: { id: attempt.id }, data: { status: succeeded ? 'SUCCEEDED' : 'FAILED', provider_transaction_id: providerTx ?? attempt.provider_transaction_id, error: succeeded ? null : note } });
  }
  if (succeeded) {
    await updateIntentStatus(intentId, 'SUCCEEDED');
    // LIVE: provider captured real funds — land them via the canonical settle
    // chain (PaymentTransaction/order/escrow/wallet). SANDBOX: no-op.
    await settleIntentMoney(intent, provider, providerVerification);
  } else {
    const failedCount = await prisma.paymentAttempt.count({ where: { intent_id: intentId, status: 'FAILED' } });
    await updateIntentStatus(intentId, 'FAILED', { recentFailureCount: failedCount + 1 });
  }
  return { intentId, provider, mode: mode.mode, status: succeeded ? 'SUCCEEDED' : 'FAILED', note, providerTransactionId: providerTx };
  }));}

/**
 * Engine webhook gateway (Session 30 webhook contract, Session 32 wiring):
 * provider → signature verification (Step 17 adapter) → idempotent ingest →
 * normalize → settle intent → mark processed → financial events.
 * Requires real provider secrets (GATEWAY_NOT_CONFIGURED otherwise — sandbox
 * flows finalize via /confirm, never via unsigned webhooks).
 */
function paymentWebhookContext(tenantId: number | null): RequestContext {
  return {
    tenantId,
    userId: null,
    platformRole: tenantId === null ? 'SUPER_ADMIN' : null,
    tenantRole: null,
    serviceIdentity: 'paymentExecution.webhook',
    requestId: undefined,
  };
}

export async function processEngineWebhook(provider: string, headers: Record<string, string | undefined>, rawBody: string) {
  const adapter = adapterForProvider(provider);
  if (!adapter) throw createError(400, 'UNSUPPORTED_PROVIDER', `no adapter for ${provider}`);
  if (!adapter.isConfigured()) {
    throw createError(503, 'GATEWAY_NOT_CONFIGURED', `${provider} webhooks require provider secrets — unsigned webhooks are never accepted (sandbox isolation)`);
  }

  // Verify the provider signature before trusting its reference or doing a
  // privileged lookup. A public webhook's X-Tenant-ID is not an authority;
  // derive the write scope from the matched, persisted intent instead.
  const result = await adapter.verifyWebhook(headers, rawBody);

  let parsed: Record<string, unknown> | null = null;
  try { parsed = JSON.parse(rawBody) as Record<string, unknown>; } catch { parsed = null; }
  const eventId = webhookEventIdFor(rawBody, parsed);
  const normalized = webhookEventNormalize(provider, parsed ?? {});
  const reference = result ? result.reference ?? webhookReferenceFor(provider, parsed ?? {}) : null;

  // The signature-verified provider reference is the credential for this
  // narrow platform lookup. Once resolved, all event, intent and settlement
  // writes run under that intent's stored tenant (never the caller's header).
  const matchedIntent = reference
    ? await withTenantContext(paymentWebhookContext(null), async (dbtx) =>
        dbtx.paymentIntent.findUnique({
          where: { intent_key: reference },
          select: { tenant_id: true },
        }),
      )
    : null;
  const writeContext = matchedIntent
    ? paymentWebhookContext(matchedIntent.tenant_id)
    : paymentWebhookContext(null);

  return withTenantContext(writeContext, async (dbtx) => {
    const prisma = dbtx;
    let inbound;
    try {
      inbound = await ingestWebhook({
        provider,
        eventId,
        eventType: normalized.eventType,
        signatureValid: true,
        payload: (parsed ?? { raw: rawBody }) as Record<string, unknown>,
      });
    } catch (err) {
      if ((err as { code?: string }).code === 'DUPLICATE_WEBHOOK') {
        return { handled: false, duplicate: true, eventId }; // 200 → provider stops retrying; idempotent
      }
      throw err;
    }

    const finishProcessed = async (extra: Record<string, unknown>) => {
      await markWebhookProcessed(inbound.id);
      return { handled: true, duplicate: false, eventId, ...extra };
    };

    if (!result) return finishProcessed({ stateChange: false, reason: 'non-payment provider event' });
    if (!reference) return finishProcessed({ stateChange: false, reason: 'no intent reference in event' });

    const intent = await prisma.paymentIntent.findUnique({ where: { intent_key: reference } });
    if (!intent) return finishProcessed({ stateChange: false, reason: 'unknown intent reference — recorded for reconciliation' });

    try {
      if (result.status === 'SUCCESS') {
        if (intent.status !== 'SUCCEEDED') {
          const attempt = await latestAttempt(intent.id, prisma);
          if (intent.status === 'CREATED') await updateIntentStatus(intent.id, 'PENDING');
          if (intent.status === 'REQUIRES_ACTION' || intent.status === 'PENDING' || intent.status === 'CREATED') {
            await updateIntentStatus(intent.id, 'PROCESSING');
          }
          if (attempt && attempt.status !== 'SUCCEEDED') {
            await prisma.paymentAttempt.update({ where: { id: attempt.id }, data: { status: 'SUCCEEDED', provider_transaction_id: result.providerTransactionId ?? attempt.provider_transaction_id } });
          }
          await updateIntentStatus(intent.id, 'SUCCEEDED');
        }
        // LIVE webhook = real captured funds — land them through the canonical
        // settle chain (idempotent by (gateway, intent_key)); sandbox webhooks
        // never fire (they require provider secrets) and this is a LIVE no-op
        // guard anyway.
        await settleIntentMoney(intent, provider, result);
        return finishProcessed({ stateChange: true, intentStatus: 'SUCCEEDED' });
      }
      if (result.status === 'FAILED') {
        if (!['FAILED', 'SUCCEEDED'].includes(intent.status)) {
          const attempt = await latestAttempt(intent.id, prisma);
          if (intent.status === 'CREATED') await updateIntentStatus(intent.id, 'PENDING');
          if (intent.status === 'REQUIRES_ACTION' || intent.status === 'PENDING' || intent.status === 'CREATED') {
            await updateIntentStatus(intent.id, 'PROCESSING');
          }
          if (attempt) await prisma.paymentAttempt.update({ where: { id: attempt.id }, data: { status: 'FAILED', error: 'provider reported failure via webhook' } });
          const failedCount = await prisma.paymentAttempt.count({ where: { intent_id: intent.id, status: 'FAILED' } });
          await updateIntentStatus(intent.id, 'FAILED', { recentFailureCount: failedCount });
        }
        if (intent.product_type === 'NIGERIAN_SERVICE') {
          const { markGatewayServicePaymentFailed } = await import('./nigerianService.service.js');
          await markGatewayServicePaymentFailed(intent.id, 'Gateway provider reported payment failure');
        }
        return finishProcessed({ stateChange: true, intentStatus: 'FAILED' });
      }
      return finishProcessed({ stateChange: false, reason: 'provider reports PENDING — awaiting final state' });
    } catch (err) {
      await prisma.webhookInboundEvent.update({ where: { id: inbound.id }, data: { status: 'FAILED' } }).catch(() => undefined);
      const message = err instanceof Error ? err.message : String(err);
      await emitFinancialEvent({
        eventKey: `wh:${eventId}:failed`,
        eventType: 'payment.webhook_failure',
        aggregateType: 'webhook_inbound_event',
        aggregateId: inbound.id,
        tenantId: intent.tenant_id,
        payload: { reference, provider, error: message, intent_id: intent.id, customer_id: intent.customer_id, amount: Number(intent.amount) },
        emittedBy: 'WEBHOOK_GATEWAY',
      }).catch(() => undefined);
      throw err;
    }
  });
}
