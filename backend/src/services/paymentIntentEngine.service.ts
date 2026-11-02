import { PrismaClient, Prisma } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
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
import { emitFinancialEvent } from './financialEvents.service.js';
import crypto from 'crypto';

const prisma = new PrismaClient(prismaClientOptions());

// ------------------------------------------------------------------
// Module 25 (2026-08-12) — Wallet/escrow/payments read posture.
// Admin payment-engine consoles (intents, attempts, geo rules,
// reconciliations, disputes, webhooks, health) span ALL tenants.
// Several of these tables already carry FORCE RLS (foundation) —
// an unscoped base read returns ZERO rows TODAY, not just post-FORCE.
// ------------------------------------------------------------------
export function paymentIntentPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'paymentIntentEngine.admin',
    requestId: undefined,
  };
}

// ============================================================
// Session 32 hook — important intent transitions are published to
// the Financial Event Bus (Revenue Guardian ↔ Payment ↔ Settlement).
// Deterministic event keys (pi:<intent_key>:<outcome>) make every
// emission idempotent; emission failures never break the financial
// operation (logged — records are re-derivable + replayable).
// ============================================================

const INTENT_EVENT_MAP: Record<string, { type: string; outcome: string }> = {
  SUCCEEDED: { type: 'payment_intent.succeeded', outcome: 'succeeded' },
  FAILED: { type: 'payment_intent.failed', outcome: 'failed' },
  DISPUTED: { type: 'payment_intent.disputed', outcome: 'disputed' },
  REFUNDED: { type: 'payment_intent.refunded', outcome: 'refunded' },
  PARTIALLY_REFUNDED: { type: 'payment_intent.refunded', outcome: 'partially_refunded' },
};

function intentEventPayload(intent: { id: number; intent_key: string; customer_id: number | null; merchant_id: number | null; order_id: number | null; product_type: string | null; amount: unknown; currency: string | null; tenant_id: number | null; metadata: unknown }, context?: { recentFailureCount?: number; recoveryCaseId?: number }) {
  const meta = (intent.metadata ?? {}) as Record<string, unknown>;
  return {
    intent_id: intent.id,
    reference: intent.intent_key,
    customer_id: intent.customer_id ?? undefined,
    merchant_id: intent.merchant_id ?? undefined,
    order_id: intent.order_id ?? undefined,
    product_type: intent.product_type ?? undefined,
    amount: Number(intent.amount),
    currency: intent.currency ?? 'NGN',
    tenant_id: intent.tenant_id ?? undefined,
    vendor_category: meta.vendor_category,
    recovery_case_id: meta.recovery_case_id ?? context?.recoveryCaseId,
    recent_failure_count: context?.recentFailureCount,
  };
}

// ============================================================
// Session 30 — Multi-Provider Payment Gateways & Geo-Billing Engine
// Central financial transaction infrastructure: normalized Payment
// Intent + Geo-Billing & Routing + Provider Selection + Failover +
// Webhook Gateway + Reconciliation + Disputes + Admin Control Center.
// Extends the existing gateway adapters (Step 17), PaymentTransaction,
// Wallet/WalletLedger, Escrow, Currency/FxRate, external gift-card
// engine (S26), Revenue Guardian (S29), settlement (S26). All payment-
// enabled modules use this engine — no module implements its own
// payment processing. No duplicate systems.
// ============================================================

export const INTENT_STATES = ['CREATED','PENDING','REQUIRES_ACTION','AUTHORIZED','PROCESSING','SUCCEEDED','FAILED','CANCELLED','REFUNDED','PARTIALLY_REFUNDED','DISPUTED'] as const;

export const INTENT_TRANSITIONS: Record<string, string[]> = {
  CREATED: ['PENDING', 'REQUIRES_ACTION', 'FAILED', 'CANCELLED'],
  PENDING: ['REQUIRES_ACTION', 'AUTHORIZED', 'PROCESSING', 'FAILED', 'CANCELLED'],
  REQUIRES_ACTION: ['AUTHORIZED', 'PROCESSING', 'FAILED', 'CANCELLED'],
  AUTHORIZED: ['PROCESSING', 'SUCCEEDED', 'FAILED', 'CANCELLED', 'DISPUTED'],
  PROCESSING: ['SUCCEEDED', 'FAILED', 'DISPUTED'],
  SUCCEEDED: ['REFUNDED', 'PARTIALLY_REFUNDED', 'DISPUTED'],
  DISPUTED: ['REFUNDED', 'PARTIALLY_REFUNDED', 'SUCCEEDED'],
  REFUNDED: [],
  PARTIALLY_REFUNDED: ['REFUNDED', 'SUCCEEDED'],
  FAILED: [],
  CANCELLED: [],
};

export const KNOWN_PROVIDERS = ['PAYSTACK','FLUTTERWAVE','STRIPE','PAYPAL','BLOCKONOMICS','BANK_TRANSFER','LOCAL','REGIONAL'] as const;

export function intentState(current: string, next: string): { allowed: boolean; reason: string } {
  const allowed = (INTENT_TRANSITIONS[current] ?? []).includes(next);
  return { allowed, reason: allowed ? `${current} → ${next}` : `cannot transition ${current} → ${next}` };
}

export function toMinorUnits(amount: number, decimals = 2): number {
  return Math.round(amount * Math.pow(10, decimals));
}

export function fromMinorUnits(minor: number, decimals = 2): number {
  return minor / Math.pow(10, decimals);
}

export function providerEligible(p: { countries: string[]; currencies: string[]; methods: string[]; is_active: boolean; settlement_supported: boolean }, ctx: { country: string; currency: string; method: string; needsSettlement: boolean }): { eligible: boolean; reasons: string[] } {
  const reasons: string[] = [];
  if (!p.is_active) reasons.push('provider inactive');
  if (!p.countries.includes(ctx.country) && !p.countries.includes('*')) reasons.push(`does not support ${ctx.country}`);
  if (!p.currencies.includes(ctx.currency) && !p.currencies.includes('*')) reasons.push(`does not support ${ctx.currency}`);
  if (!p.methods.includes(ctx.method) && !p.methods.includes('*')) reasons.push(`does not support method ${ctx.method}`);
  if (ctx.needsSettlement && !p.settlement_supported) reasons.push('settlement not supported');
  return { eligible: reasons.length === 0, reasons };
}

export function smartProviderScore(p: { fee_percent: number; fixed_fee: number; success_rate: number; availability: number; avg_latency_ms?: number | null; countries?: string[]; currencies?: string[]; methods?: string[]; is_active?: boolean; settlement_supported?: boolean }, base: { country: string; currency: string; method: string; needsSettlement: boolean }): { score: number; reasons: string[] } {
  const elig = providerEligible({ countries: p.countries ?? ['*'], currencies: p.currencies ?? ['*'], methods: p.methods ?? ['*'], is_active: p.is_active ?? true, settlement_supported: p.settlement_supported ?? true }, base);
  if (!elig.eligible) return { score: 0, reasons: elig.reasons };
  let score = 50;
  const reasons: string[] = [];
  score += Math.min(25, (Number(p.success_rate) - 90) * 2.5);
  reasons.push(`success rate ${p.success_rate}%`);
  score += Math.min(15, Number(p.availability) - 85);
  reasons.push(`availability ${p.availability}%`);
  score -= Math.min(20, Number(p.fee_percent) * 4);
  reasons.push(`fee ${p.fee_percent}% + ${p.fixed_fee}`);
  if (p.avg_latency_ms) { score -= Math.min(10, Math.round(p.avg_latency_ms / 500)); reasons.push(`latency ${p.avg_latency_ms}ms`); }
  return { score: Math.max(0, Math.min(100, Math.round(score))), reasons };
}

export function geoBillingDecide(rules: Array<{ country?: string | null; currency?: string | null; payment_method?: string | null; product_type?: string | null; transaction_type?: string | null; preferred_provider?: string | null; priority: number; is_active: boolean }>, ctx: { country?: string; currency?: string; method?: string; productType?: string; transactionType?: string }): { provider: string | null; matched: boolean; rule: string } {
  const sorted = rules.filter(r => r.is_active).sort((a, b) => a.priority - b.priority);
  for (const r of sorted) {
    const match =
      (!r.country || r.country === ctx.country) &&
      (!r.currency || r.currency === ctx.currency) &&
      (!r.payment_method || r.payment_method === ctx.method) &&
      (!r.product_type || r.product_type === ctx.productType) &&
      (!r.transaction_type || r.transaction_type === ctx.transactionType);
    if (match && r.preferred_provider) return { provider: r.preferred_provider, matched: true, rule: `priority ${r.priority} rule` };
  }
  return { provider: null, matched: false, rule: 'no rule matched' };
}

export function failoverSelect(attempts: Array<{ provider: string; status: string }>, eligible: string[], excludeFailed: boolean): { provider: string | null; reason: string } {
  const used = new Set(attempts.map(a => a.provider));
  if (excludeFailed) {
    const excluded = new Set(attempts.filter(a => a.status === 'FAILED' || a.status === 'PENDING' || a.status === 'SUCCEEDED').map(a => a.provider));
    for (const p of eligible) if (!excluded.has(p)) return { provider: p, reason: `failover to ${p} (${excluded.size} exhausted excluded)` };
    return { provider: null, reason: 'all eligible providers exhausted (failed/pending/succeeded — never retry may-have-succeeded)' };
  }
  for (const p of eligible) if (!used.has(p)) return { provider: p, reason: `next eligible ${p}` };
  return { provider: null, reason: 'no unused eligible provider' };
}

export function attemptIdempotency(existing: { status: string } | null, key: string): { ok: boolean; reason: string } {
  if (!existing) return { ok: true, reason: 'new attempt' };
  if (existing.status === 'SUCCEEDED') return { ok: false, reason: `duplicate idempotency key ${key} — attempt already succeeded` };
  return { ok: false, reason: `duplicate idempotency key ${key} — attempt ${existing.status}` };
}

export function splitAllocation(gross: number, splits: Array<{ label: string; pct: number }>): Array<{ label: string; amount: number }> {
  const totalPct = splits.reduce((a, s) => a + s.pct, 0);
  if (totalPct > 100) throw createError(400, 'SPLIT_OVERFLOW', `splits total ${totalPct}% > 100%`);
  let assigned = 0;
  const out = splits.map((s, i) => {
    const amount = i === splits.length - 1 ? Math.round((gross - assigned) * 100) / 100 : Math.round(gross * (s.pct / 100) * 100) / 100;
    assigned += amount;
    return { label: s.label, amount };
  });
  return out;
}

export function webhookIdempotency(existing: { status: string } | null, eventId: string): { ok: boolean; reason: string } {
  if (!existing) return { ok: true, reason: 'new event' };
  if (existing.status === 'PROCESSED' || existing.status === 'DUPLICATE' || existing.status === 'VERIFIED') {
    return { ok: false, reason: `duplicate webhook event ${eventId}` };
  }
  return { ok: true, reason: 'retry of failed event' };
}

export function reconciliationCompare(wmpcAmount: number, providerAmount: number): { match: boolean; discrepancy: number } {
  const discrepancy = Math.round((wmpcAmount - providerAmount) * 100) / 100;
  return { match: Math.abs(discrepancy) < 0.01, discrepancy };
}

export function disputeDeadline(receivedAt: Date, days = 14): Date {
  const d = new Date(receivedAt);
  d.setDate(d.getDate() + days);
  return d;
}

export function healthScore(m: { success_rate: number; failure_rate: number; availability: number; avg_latency_ms?: number | null }): { score: number; status: 'HEALTHY' | 'DEGRADED' | 'DOWN' } {
  let score = 100;
  score -= (100 - Number(m.success_rate)) * 2;
  score -= Number(m.failure_rate) * 1.5;
  score -= (100 - Number(m.availability));
  if (m.avg_latency_ms && m.avg_latency_ms > 5000) score -= 15;
  score = Math.max(0, Math.min(100, Math.round(score)));
  return { score, status: score >= 85 ? 'HEALTHY' : score >= 60 ? 'DEGRADED' : 'DOWN' };
}

export function feeEstimate(amount: number, p: { fee_percent: number; fixed_fee: number }): { fee: number; total: number } {
  const fee = Math.round((amount * Number(p.fee_percent) / 100 + Number(p.fixed_fee)) * 100) / 100;
  return { fee, total: Math.round((amount + fee) * 100) / 100 };
}

export function sandboxIsolation(environment: string): { isolated: boolean; reason: string } {
  return environment === 'SANDBOX'
    ? { isolated: true, reason: 'sandbox — test keys, no real funds, no production balances affected' }
    : { isolated: false, reason: 'production environment' };
}

export function webhookEventNormalize(provider: string, raw: Record<string, unknown>): { eventType: string; intentRef: string | null; normalized: Record<string, unknown> } {
  const e = (raw as any).event ?? (raw as any).type ?? (raw as any).event_type ?? 'unknown';
  const ref = (raw as any).reference ?? (raw as any).intent_key ?? (raw as any).data?.reference ?? null;
  return { eventType: String(e).toLowerCase().replace(/\./g, '_'), intentRef: ref ? String(ref) : null, normalized: { provider, event_type: e, intent_ref: ref, received_at: new Date().toISOString() } };
}

export function paymentMethodEligible(methods: string[], method: string): boolean {
  return methods.includes(method) || methods.includes('*');
}

// ---- Prisma wrappers ----

function runInScopedAmbientTenant<T>(resolvedTenantId: number | null | undefined, fn: () => Promise<T>): Promise<T> {
  const ambient = getTenantContext();
  if (resolvedTenantId != null && ambient && ambient.tenantId == null) {
    return runWithTenantContext({ ...ambient, tenantId: resolvedTenantId }, fn);
  }
  return fn();
}

function resolveScopedReadTenantId(requestedTenantId?: number): number | undefined {
  const ambient = getTenantContext();
  if (ambient?.tenantId != null && ambient.platformRole !== 'SUPER_ADMIN') {
    if (requestedTenantId != null && requestedTenantId !== ambient.tenantId) {
      throw createError(403, 'TENANT_MISMATCH', 'Requested tenant filter conflicts with active request tenant');
    }
    return ambient.tenantId;
  }
  return requestedTenantId;
}

function resolveExplicitScopedReadTenantId(requestedTenantId?: number): number | undefined {
  const ambient = getTenantContext();
  if (ambient?.tenantId != null && ambient.platformRole !== 'SUPER_ADMIN') {
    if (requestedTenantId != null && requestedTenantId !== ambient.tenantId) {
      throw createError(403, 'TENANT_MISMATCH', 'Requested tenant filter conflicts with active request tenant');
    }
  }
  return requestedTenantId;
}

async function runWithResolvedPaymentIntentScope<
  TInput extends {
    intentKey: string;
    tenantId?: number;
    customerId?: number;
    merchantId?: number;
    orderId?: number;
    productType?: string;
    amount: number;
    currency?: string;
    paymentMethod?: string;
    customerCountry?: string;
    merchantCountry?: string;
    riskLevel?: string;
    metadata?: Record<string, unknown>;
  },
  TResult,
>(input: TInput, fn: (resolvedInput: TInput) => Promise<TResult>): Promise<TResult> {
  const ambient = getTenantContext();
  if (ambient?.userId != null && ambient.platformRole === 'CUSTOMER' && input.customerId != null && input.customerId !== ambient.userId) {
    throw createError(403, 'FORBIDDEN', 'Cannot create a payment intent for another customer');
  }
  if (ambient?.userId != null && ambient.platformRole === 'VENDOR' && input.merchantId != null && input.merchantId !== ambient.userId) {
    throw createError(403, 'FORBIDDEN', 'Cannot create a payment intent for another merchant');
  }
  const refs = await withFreshTenantContext(paymentIntentPlatformContext(), async (idtx) => {
    const order =
      input.orderId != null
        ? await idtx.order.findUnique({ where: { id: input.orderId }, select: { id: true, tenant_id: true, customer_id: true, vendor_id: true } })
        : null;
    const customer =
      input.customerId != null
        ? await idtx.user.findUnique({ where: { id: input.customerId }, select: { id: true, tenant_id: true } })
        : null;
    const merchant =
      input.merchantId != null
        ? await idtx.user.findUnique({ where: { id: input.merchantId }, select: { id: true, tenant_id: true } })
        : null;
    const actor =
      ambient?.userId != null && ambient.platformRole !== 'SUPER_ADMIN'
        ? await idtx.user.findUnique({ where: { id: ambient.userId }, select: { id: true, tenant_id: true } })
        : null;
    const existingIntent = await idtx.paymentIntent.findUnique({
      where: { intent_key: input.intentKey },
      select: { id: true, tenant_id: true, status: true },
    });
    return { order, customer, merchant, actor, existingIntent };
  });

  if (input.orderId != null && !refs.order) {
    throw createError(404, 'ORDER_NOT_FOUND', 'Linked order not found');
  }

  const candidateTenants = [
    ambient?.tenantId ?? null,
    refs.actor?.tenant_id ?? null,
    input.tenantId ?? null,
    refs.order?.tenant_id ?? null,
    refs.customer?.tenant_id ?? null,
    refs.merchant?.tenant_id ?? null,
  ].filter((t): t is number => t != null);

  if (new Set(candidateTenants).size > 1) {
    throw createError(403, 'TENANT_MISMATCH', 'Mismatched tenant ID across request context, body, and linked financial records');
  }

  if (refs.order) {
    if (input.customerId != null && refs.order.customer_id !== input.customerId) {
      throw createError(403, 'FORBIDDEN', 'Customer ID does not match the linked order');
    }
    if (input.merchantId != null && refs.order.vendor_id !== input.merchantId) {
      throw createError(403, 'FORBIDDEN', 'Merchant ID does not match the linked order');
    }
    if (ambient?.userId != null && ambient.platformRole === 'CUSTOMER' && refs.order.customer_id !== ambient.userId) {
      throw createError(403, 'FORBIDDEN', 'Order does not belong to the authenticated customer');
    }
    if (ambient?.userId != null && ambient.platformRole === 'VENDOR' && refs.order.vendor_id !== ambient.userId) {
      throw createError(403, 'FORBIDDEN', 'Order does not belong to the authenticated vendor');
    }
  }

  const resolvedTenantId = candidateTenants[0] ?? undefined;
  if (refs.existingIntent) {
    if (resolvedTenantId != null && refs.existingIntent.tenant_id != null && refs.existingIntent.tenant_id !== resolvedTenantId) {
      throw createError(403, 'TENANT_MISMATCH', 'Payment intent key belongs to another tenant');
    }
    throw createError(409, 'DUPLICATE_INTENT', `intent ${input.intentKey} already exists (${refs.existingIntent.status})`);
  }

  const resolvedInput: TInput = {
    ...input,
    tenantId: resolvedTenantId,
    customerId: input.customerId ?? refs.order?.customer_id ?? (ambient?.platformRole === 'CUSTOMER' ? ambient.userId ?? undefined : undefined),
    merchantId: input.merchantId ?? refs.order?.vendor_id ?? (ambient?.platformRole === 'VENDOR' ? ambient.userId ?? undefined : undefined),
  };

  return runInScopedAmbientTenant(resolvedTenantId, () => fn(resolvedInput));
}

async function runWithIntentScope<T>(intentId: number, fn: () => Promise<T>): Promise<T> {
  const ambient = getTenantContext();
  const intent = await withFreshTenantContext(paymentIntentPlatformContext(), (idtx) =>
    idtx.paymentIntent.findUnique({ where: { id: intentId }, select: { id: true, tenant_id: true } }),
  );
  if (!intent) throw createError(404, 'NOT_FOUND', 'Intent not found');
  if (ambient?.tenantId != null && intent.tenant_id != null && ambient.tenantId !== intent.tenant_id) {
    throw createError(403, 'TENANT_MISMATCH', 'Payment intent belongs to another tenant');
  }
  return runInScopedAmbientTenant(intent.tenant_id, fn);
}

async function runWithBodyTenantScope<TInput extends { tenantId?: number }, TResult>(
  input: TInput,
  fn: (resolvedInput: TInput) => Promise<TResult>,
): Promise<TResult> {
  const ambient = getTenantContext();
  if (ambient?.tenantId != null && input.tenantId != null && ambient.tenantId !== input.tenantId) {
    throw createError(403, 'TENANT_MISMATCH', 'Request body tenantId conflicts with active request tenant');
  }
  const resolvedTenantId = input.tenantId ?? ambient?.tenantId ?? undefined;
  const resolvedInput = { ...input, tenantId: resolvedTenantId };
  return runInScopedAmbientTenant(resolvedTenantId, () => fn(resolvedInput));
}

async function runWithReconciliationScope<TInput extends { intentId?: number }, TResult>(
  input: TInput,
  fn: () => Promise<TResult>,
): Promise<TResult> {
  const ambient = getTenantContext();
  if (input.intentId == null) return fn();
  const intent = await withFreshTenantContext(paymentIntentPlatformContext(), (idtx) =>
    idtx.paymentIntent.findUnique({ where: { id: input.intentId! }, select: { id: true, tenant_id: true } }),
  );
  if (!intent) throw createError(404, 'INTENT_NOT_FOUND', 'Linked payment intent not found');
  if (ambient?.tenantId != null && intent.tenant_id != null && ambient.tenantId !== intent.tenant_id) {
    throw createError(403, 'TENANT_MISMATCH', 'Linked payment intent belongs to another tenant');
  }
  return runInScopedAmbientTenant(intent.tenant_id, fn);
}

async function runWithReconciliationCaseScope<
  TInput extends { recordId?: number; tenantId?: number },
  TResult,
>(input: TInput, fn: (resolvedInput: TInput) => Promise<TResult>): Promise<TResult> {
  const ambient = getTenantContext();
  if (ambient?.tenantId != null && input.tenantId != null && ambient.tenantId !== input.tenantId) {
    throw createError(403, 'TENANT_MISMATCH', 'Request body tenantId conflicts with active request tenant');
  }
  let recordTenantId: number | null = null;
  if (input.recordId != null) {
    const record = await withFreshTenantContext(paymentIntentPlatformContext(), (idtx) =>
      idtx.reconciliationRecord.findUnique({ where: { id: input.recordId! }, select: { id: true, tenant_id: true } }),
    );
    if (!record) throw createError(404, 'RECONCILIATION_NOT_FOUND', 'Linked reconciliation record not found');
    recordTenantId = record.tenant_id;
    if (recordTenantId != null && input.tenantId != null && recordTenantId !== input.tenantId) {
      throw createError(403, 'TENANT_MISMATCH', 'Case tenantId conflicts with linked reconciliation record tenant');
    }
    if (recordTenantId != null && ambient?.tenantId != null && recordTenantId !== ambient.tenantId) {
      throw createError(403, 'TENANT_MISMATCH', 'Active request tenant conflicts with linked reconciliation record tenant');
    }
  }
  const resolvedTenantId = input.tenantId ?? recordTenantId ?? ambient?.tenantId ?? undefined;
  return runInScopedAmbientTenant(resolvedTenantId, () => fn({ ...input, tenantId: resolvedTenantId }));
}

async function runWithDisputeScope<
  TInput extends { tenantId?: number; intentId?: number },
  TResult,
>(input: TInput, fn: (resolvedInput: TInput) => Promise<TResult>): Promise<TResult> {
  const ambient = getTenantContext();
  if (ambient?.tenantId != null && input.tenantId != null && ambient.tenantId !== input.tenantId) {
    throw createError(403, 'TENANT_MISMATCH', 'Request body tenantId conflicts with active request tenant');
  }
  let intentTenantId: number | null = null;
  if (input.intentId != null) {
    const intent = await withFreshTenantContext(paymentIntentPlatformContext(), (idtx) =>
      idtx.paymentIntent.findUnique({ where: { id: input.intentId! }, select: { id: true, tenant_id: true } }),
    );
    if (!intent) throw createError(404, 'INTENT_NOT_FOUND', 'Linked payment intent not found');
    intentTenantId = intent.tenant_id;
    if (intentTenantId != null && input.tenantId != null && intentTenantId !== input.tenantId) {
      throw createError(403, 'TENANT_MISMATCH', 'Dispute tenantId conflicts with linked payment intent tenant');
    }
    if (intentTenantId != null && ambient?.tenantId != null && intentTenantId !== ambient.tenantId) {
      throw createError(403, 'TENANT_MISMATCH', 'Active request tenant conflicts with linked payment intent tenant');
    }
  }
  const resolvedTenantId = input.tenantId ?? intentTenantId ?? ambient?.tenantId ?? undefined;
  return runInScopedAmbientTenant(resolvedTenantId, () => fn({ ...input, tenantId: resolvedTenantId }));
}

export async function createPaymentIntent(input: { intentKey: string; tenantId?: number; customerId?: number; merchantId?: number; orderId?: number; productType?: string; amount: number; currency?: string; paymentMethod?: string; customerCountry?: string; merchantCountry?: string; riskLevel?: string; metadata?: Record<string, unknown> }) {
  // Module 8/phase 2 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return runWithResolvedPaymentIntentScope(input, async (input) =>
  withTenantContext(getServiceContext('paymentIntentEngine.service', { tenantId: input.tenantId ?? null }), async (dbtx) => {
  const prisma = dbtx;

  const existing = await prisma.paymentIntent.findUnique({ where: { intent_key: input.intentKey } });
  if (existing) throw createError(409, 'DUPLICATE_INTENT', `intent ${input.intentKey} already exists (${existing.status})`);
  return prisma.paymentIntent.create({
    data: withTenantId({ intent_key: input.intentKey, tenant_id: input.tenantId, customer_id: input.customerId, merchant_id: input.merchantId, order_id: input.orderId, product_type: input.productType, amount: input.amount, currency: input.currency ?? 'NGN', payment_method: input.paymentMethod ?? 'card', customer_country: input.customerCountry, merchant_country: input.merchantCountry, risk_level: input.riskLevel ?? 'LOW', metadata: (input.metadata ?? {}) as Prisma.InputJsonValue }),
  });
  }));}

export async function listIntents(tenantId?: number, status?: string) {
  // Module 25 — admin intent console (payment_intents is foundation FORCE).
  const scopedTenantId = resolveExplicitScopedReadTenantId(tenantId);
  return withTenantContext(paymentIntentPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.paymentIntent.findMany({ where: { ...(scopedTenantId ? { tenant_id: scopedTenantId } : {}), ...(status ? { status } : {}) }, orderBy: { created_at: 'desc' }, take: 100 });
  });
}

export async function updateIntentStatus(intentId: number, status: string, context?: { recentFailureCount?: number; recoveryCaseId?: number }) {
  // Module 8/phase 2 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return runWithIntentScope(intentId, async () =>
  withTenantContext(getServiceContext('paymentIntentEngine.service'), async (dbtx) => {
  const prisma = dbtx;

  const intent = await prisma.paymentIntent.findUnique({ where: { id: intentId } });
  if (!intent) throw createError(404, 'NOT_FOUND', 'Intent not found');
  const t = intentState(intent.status, status);
  if (!t.allowed) throw createError(400, 'INVALID_STATE', t.reason);
  // Guarded conditional claim (money doctrine): the transition only applies if
  // the validated from-state still holds — concurrent confirm/webhook/admin
  // flips lose the race with a 409 retry signal instead of double-processing.
  // SUCCEEDED gates the LIVE money landing (settleIntentMoney), so the claim
  // must be atomic: exactly one winner per transition.
  const claimed = await prisma.paymentIntent.updateMany({
    where: { id: intentId, status: intent.status },
    data: { status },
  });
  if (claimed.count === 0) {
    throw createError(409, 'INTENT_STATE_CHANGED', `intent ${intentId} state changed concurrently (was ${intent.status}) — retry`);
  }
  const updated = await prisma.paymentIntent.findUniqueOrThrow({ where: { id: intentId } });
  // Session 32 — publish important transitions to the financial event bus
  const mapping = INTENT_EVENT_MAP[status];
  if (mapping) {
    await emitFinancialEvent({
      eventKey: `pi:${intent.intent_key}:${mapping.outcome}`,
      eventType: mapping.type,
      aggregateType: 'payment_intent',
      aggregateId: intent.id,
      tenantId: intent.tenant_id,
      payload: intentEventPayload(updated, context),
      emittedBy: 'PAYMENT_ENGINE',
    }).catch((err: unknown) => console.error('[financial-events] intent event emit failed:', err instanceof Error ? err.message : err));
  }
  return updated;
  }));}

export async function selectProvider(intentId: number, provider: string, reasons: string[], score: number) {
  // Module 8/phase 2 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return runWithIntentScope(intentId, async () =>
  withTenantContext(getServiceContext('paymentIntentEngine.service'), async (dbtx) => {
  const prisma = dbtx;

  const intent = await prisma.paymentIntent.findUnique({ where: { id: intentId }, select: { tenant_id: true } });
  const tenantId = intent ? intent.tenant_id : undefined;
  await prisma.routingDecision.create({ data: withTenantId({ tenant_id: tenantId, intent_id: intentId, selected_provider: provider, reasons: reasons as Prisma.InputJsonValue, score }) });
  return prisma.paymentIntent.update({ where: { id: intentId }, data: { selected_provider: provider, routing_reasons: reasons as Prisma.InputJsonValue } });
  }));}

export async function recordAttempt(input: { intentId: number; attemptNumber: number; provider: string; idempotencyKey: string; status?: string; error?: string }) {
  // Module 8/phase 2 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return runWithIntentScope(input.intentId, async () =>
  withTenantContext(getServiceContext('paymentIntentEngine.service'), async (dbtx) => {
  const prisma = dbtx;

  const existing = await prisma.paymentAttempt.findUnique({ where: { idempotency_key: input.idempotencyKey } });
  const guard = attemptIdempotency(existing, input.idempotencyKey);
  if (!guard.ok) throw createError(409, 'DUPLICATE_ATTEMPT', guard.reason);
  const intent = await prisma.paymentIntent.findUnique({ where: { id: input.intentId }, select: { tenant_id: true } });
  const tenantId = intent ? intent.tenant_id : undefined;
  return prisma.paymentAttempt.create({ data: withTenantId({ tenant_id: tenantId, intent_id: input.intentId, attempt_number: input.attemptNumber, provider: input.provider, idempotency_key: input.idempotencyKey, status: input.status ?? 'CREATED', error: input.error }) });
  }));}

export async function listAttempts(intentId?: number, provider?: string) {
  // Module 25 — admin attempt console (foundation FORCE).
  const scopedTenantId = resolveScopedReadTenantId();
  return withTenantContext(paymentIntentPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.paymentAttempt.findMany({ where: { ...(scopedTenantId ? { tenant_id: scopedTenantId } : {}), ...(intentId ? { intent_id: intentId } : {}), ...(provider ? { provider } : {}) }, orderBy: { created_at: 'asc' }, take: 100 });
  });
}

export async function upsertProviderAccount(input: { tenantId?: number; provider: string; isActive?: boolean; countries?: string[]; currencies?: string[]; methods?: string[]; feePercent?: number; fixedFee?: number; settlementSupported?: boolean; config?: Record<string, unknown> }) {
  // Module 8/phase 2 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return runWithBodyTenantScope(input, async (input) =>
  withTenantContext(getServiceContext('paymentIntentEngine.service', { tenantId: input.tenantId ?? null }), async (dbtx) => {
  const prisma = dbtx;

  const existing = await prisma.providerAccount.findFirst({ where: { tenant_id: input.tenantId ?? 0, provider: input.provider } });
  if (existing) return prisma.providerAccount.update({ where: { id: existing.id }, data: { is_active: input.isActive ?? existing.is_active, countries: input.countries ?? existing.countries, currencies: input.currencies ?? existing.currencies, methods: input.methods ?? existing.methods, fee_percent: input.feePercent ?? existing.fee_percent, fixed_fee: input.fixedFee ?? existing.fixed_fee, settlement_supported: input.settlementSupported ?? existing.settlement_supported, ...(input.config ? { config: input.config as Prisma.InputJsonValue } : {}) } });
  return prisma.providerAccount.create({ data: withTenantId({ tenant_id: input.tenantId ?? 0, provider: input.provider, is_active: input.isActive ?? true, countries: input.countries ?? ['*'], currencies: input.currencies ?? ['*'], methods: input.methods ?? ['*'], fee_percent: input.feePercent ?? 2, fixed_fee: input.fixedFee ?? 0, settlement_supported: input.settlementSupported ?? true, config: (input.config ?? {}) as Prisma.InputJsonValue }) });
  }));}

export async function listProviderAccounts(tenantId?: number, provider?: string) {
  // Module 16 — platform-catalog read (payment-method listing spans
  // tenants; provider_accounts is a foundation FORCE table — an unscoped
  // base read returns zero rows post-FORCE). The explicit tenantId filter
  // still applies under the SUPER_ADMIN GUC.
  const scopedTenantId = resolveScopedReadTenantId(tenantId);
  return withTenantContext(
    { tenantId: null, userId: null, platformRole: 'SUPER_ADMIN', tenantRole: null, serviceIdentity: 'paymentIntentEngine.providerAccounts', requestId: undefined },
    async (dbtx) => {
      const prisma = dbtx;
      return prisma.providerAccount.findMany({ where: { ...(scopedTenantId ? { tenant_id: scopedTenantId } : {}), ...(provider ? { provider } : {}) }, orderBy: { provider: 'asc' } });
    },
  );
}

export async function recordHealth(input: { provider: string; period: string; successRate: number; failureRate: number; avgLatencyMs?: number; errorTypes?: string[]; availability?: number }) {
  // Module 8/phase 2 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('paymentIntentEngine.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.providerHealthMetric.create({ data: withTenantId({ provider: input.provider, period: input.period, success_rate: input.successRate, failure_rate: input.failureRate, avg_latency_ms: input.avgLatencyMs, error_types: (input.errorTypes ?? []) as Prisma.InputJsonValue, availability: input.availability ?? 100 }) });
  });}

export async function listHealth(provider?: string) {
  // Module 25 — admin provider-health console (foundation FORCE).
  return withTenantContext(paymentIntentPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.providerHealthMetric.findMany({ where: provider ? { provider } : {}, orderBy: { period: 'desc' }, take: 100 });
  });
}

export async function createGeoRule(input: { tenantId?: number; country?: string; currency?: string; paymentMethod?: string; productType?: string; transactionType?: string; preferredProvider?: string; priority?: number }) {
  // Module 8/phase 2 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return runWithBodyTenantScope(input, async (input) =>
  withTenantContext(getServiceContext('paymentIntentEngine.service', { tenantId: input.tenantId ?? null }), async (dbtx) => {
  const prisma = dbtx;

  return prisma.geoBillingRule.create({ data: withTenantId({ tenant_id: input.tenantId, country: input.country, currency: input.currency, payment_method: input.paymentMethod, product_type: input.productType, transaction_type: input.transactionType, preferred_provider: input.preferredProvider, priority: input.priority ?? 100 }) });
  }));}

export async function listGeoRules(tenantId?: number) {
  // Module 25 — admin geo-billing console (foundation FORCE).
  const scopedTenantId = resolveScopedReadTenantId(tenantId);
  return withTenantContext(paymentIntentPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.geoBillingRule.findMany({ where: scopedTenantId ? { tenant_id: scopedTenantId } : {}, orderBy: { priority: 'asc' }, take: 100 });
  });
}

export async function createReconciliation(input: { intentId?: number; providerTransactionId?: string; wmpcAmount: number; providerAmount: number; notes?: string }) {
  // Module 8/phase 2 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return runWithReconciliationScope(input, async () =>
  withTenantContext(getServiceContext('paymentIntentEngine.service'), async (dbtx) => {
  const prisma = dbtx;

  const cmp = reconciliationCompare(input.wmpcAmount, input.providerAmount);
  // Keep the reconciliation row and its event in the linked intent's tenant
  // when a platform admin starts reconciliation with no ambient tenant GUC.
  const intent = input.intentId ? await prisma.paymentIntent.findUnique({ where: { id: input.intentId }, select: { tenant_id: true } }) : null;
  const tenantId = intent ? intent.tenant_id : undefined;
  const record = await prisma.reconciliationRecord.create({ data: withTenantId({ tenant_id: tenantId, intent_id: input.intentId, provider_transaction_id: input.providerTransactionId, wmpc_amount: input.wmpcAmount, provider_amount: input.providerAmount, match: cmp.match, discrepancy: cmp.discrepancy, status: cmp.match ? 'MATCHED' : 'MISMATCHED', notes: input.notes }) });
  // Session 32 — mismatches are revenue-risk signals for the Guardian (never silently fixed)
  if (!cmp.match) {
    await emitFinancialEvent({
      eventKey: `recon:${record.id}:mismatch`,
      eventType: 'payment.reconciliation_mismatch',
      aggregateType: 'reconciliation_record',
      aggregateId: record.id,
      tenantId: tenantId ?? undefined,
      payload: { reference: input.providerTransactionId ?? `recon-${record.id}`, discrepancy: cmp.discrepancy, wmpc_amount: input.wmpcAmount, provider_amount: input.providerAmount, amount: Math.abs(cmp.discrepancy), intent_id: input.intentId, tenant_id: tenantId },
      emittedBy: 'PAYMENT_ENGINE',
    }).catch((err: unknown) => console.error('[financial-events] reconciliation mismatch emit failed:', err instanceof Error ? err.message : err));
  }
  return record;
  }));}

export async function listReconciliations(status?: string) {
  // Module 25 — admin reconciliation console (foundation FORCE).
  const scopedTenantId = resolveScopedReadTenantId();
  return withTenantContext(paymentIntentPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.reconciliationRecord.findMany({ where: { ...(scopedTenantId ? { tenant_id: scopedTenantId } : {}), ...(status ? { status } : {}) }, orderBy: { created_at: 'desc' }, take: 100 });
  });
}

export async function createReconciliationCase(input: { recordId?: number; tenantId?: number; caseType: string; detail?: string }) {
  // Module 8/phase 2 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return runWithReconciliationCaseScope(input, async (input) =>
  withTenantContext(getServiceContext('paymentIntentEngine.service', { tenantId: input.tenantId ?? null }), async (dbtx) => {
  const prisma = dbtx;

  const record = input.recordId
    ? await prisma.reconciliationRecord.findUnique({ where: { id: input.recordId }, select: { tenant_id: true } })
    : null;
  const tenantId = record ? record.tenant_id : input.tenantId;
  const c = await prisma.reconciliationCase.create({ data: withTenantId({ record_id: input.recordId, tenant_id: tenantId, case_type: input.caseType, detail: input.detail }) });
  if (input.recordId) await prisma.reconciliationRecord.update({ where: { id: input.recordId }, data: { status: 'FAILED' } });
  return c;
  }));}

export async function listReconciliationCases(status?: string) {
  // Module 25 — admin reconciliation-case console (foundation FORCE).
  const scopedTenantId = resolveScopedReadTenantId();
  return withTenantContext(paymentIntentPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.reconciliationCase.findMany({ where: { ...(scopedTenantId ? { tenant_id: scopedTenantId } : {}), ...(status ? { status } : {}) }, orderBy: { created_at: 'desc' }, take: 50 });
  });
}

export async function resolveReconciliationCase(caseId: number) {
  // Module 8/phase 2 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  const ambient = getTenantContext();
  const caseRow = await withFreshTenantContext(paymentIntentPlatformContext(), (idtx) =>
    idtx.reconciliationCase.findUnique({ where: { id: caseId }, select: { id: true, tenant_id: true } }),
  );
  if (!caseRow) throw createError(404, 'NOT_FOUND', 'Reconciliation case not found');
  if (ambient?.tenantId != null && caseRow.tenant_id != null && ambient.tenantId !== caseRow.tenant_id) {
    throw createError(403, 'TENANT_MISMATCH', 'Reconciliation case belongs to another tenant');
  }
  return runInScopedAmbientTenant(caseRow.tenant_id, () =>
  withTenantContext(getServiceContext('paymentIntentEngine.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.reconciliationCase.update({ where: { id: caseId }, data: { status: 'RESOLVED', resolved_at: new Date() } });
  }));}

export async function createDispute(input: { tenantId?: number; intentId?: number; provider?: string; reason?: string; amount: number; deadlineDays?: number }) {
  // Module 8/phase 2 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return runWithDisputeScope(input, async (input) =>
  withTenantContext(getServiceContext('paymentIntentEngine.service', { tenantId: input.tenantId ?? null }), async (dbtx) => {
  const prisma = dbtx;

  // A linked intent is the persisted tenant authority. A platform-admin call
  // may have a null ambient tenant and omit the optional tenantId body field;
  // do not create a tenantless dispute/event when the intent is tenant-owned.
  const intent = input.intentId ? await prisma.paymentIntent.findUnique({ where: { id: input.intentId } }) : null;
  const tenantId = intent ? intent.tenant_id : input.tenantId;
  const dispute = await prisma.paymentDispute.create({ data: withTenantId({ tenant_id: tenantId, intent_id: input.intentId, provider: input.provider, reason: input.reason, amount: input.amount, deadline: disputeDeadline(new Date(), input.deadlineDays ?? 14) }) });
  // Session 32 — dispute = revenue at risk. Key matches the status-transition
  // emission (pi:<intent_key>:disputed) so API- and status-driven paths dedupe.
  await emitFinancialEvent({
    eventKey: intent ? `pi:${intent.intent_key}:disputed` : `dspt:${dispute.id}:created`,
    eventType: 'payment_intent.disputed',
    aggregateType: 'payment_dispute',
    aggregateId: dispute.id,
    tenantId: tenantId ?? undefined,
    payload: intent ? intentEventPayload(intent) : { reference: `dispute-${dispute.id}`, amount: input.amount, reason: input.reason, tenant_id: tenantId },
    emittedBy: 'PAYMENT_ENGINE',
  }).catch((err: unknown) => console.error('[financial-events] dispute emit failed:', err instanceof Error ? err.message : err));
  return dispute;
  }));}

export async function listDisputes(tenantId?: number, status?: string) {
  // Module 25 — admin dispute console (foundation FORCE).
  const scopedTenantId = resolveScopedReadTenantId(tenantId);
  return withTenantContext(paymentIntentPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.paymentDispute.findMany({ where: { ...(scopedTenantId ? { tenant_id: scopedTenantId } : {}), ...(status ? { status } : {}) }, orderBy: { created_at: 'desc' }, take: 50 });
  });
}

export async function resolveDispute(disputeId: number, status: string) {
  // Module 8/phase 2 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  const ambient = getTenantContext();
  const disputeRow = await withFreshTenantContext(paymentIntentPlatformContext(), (idtx) =>
    idtx.paymentDispute.findUnique({ where: { id: disputeId }, select: { id: true, tenant_id: true } }),
  );
  if (!disputeRow) throw createError(404, 'NOT_FOUND', 'Dispute not found');
  if (ambient?.tenantId != null && disputeRow.tenant_id != null && ambient.tenantId !== disputeRow.tenant_id) {
    throw createError(403, 'TENANT_MISMATCH', 'Dispute belongs to another tenant');
  }
  return runInScopedAmbientTenant(disputeRow.tenant_id, () =>
  withTenantContext(getServiceContext('paymentIntentEngine.service'), async (dbtx) => {
  const prisma = dbtx;

  if (!['WON', 'LOST', 'CLOSED'].includes(status)) throw createError(400, 'INVALID_STATUS', 'status must be WON/LOST/CLOSED');
  return prisma.paymentDispute.update({ where: { id: disputeId }, data: { status, resolved_at: new Date() } });
  }));}

export async function ingestWebhook(input: { provider: string; eventId?: string; eventType?: string; signatureValid: boolean; payload: Record<string, unknown> }) {
  // Module 8/phase 2 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('paymentIntentEngine.service'), async (dbtx) => {
  const prisma = dbtx;

  const existing = input.eventId ? await prisma.webhookInboundEvent.findFirst({ where: { event_id: input.eventId } }) : null;
  const guard = webhookIdempotency(existing, input.eventId ?? '');
  if (!guard.ok) {
    if (existing) await prisma.webhookInboundEvent.update({ where: { id: existing.id }, data: { status: 'DUPLICATE' } });
    throw createError(409, 'DUPLICATE_WEBHOOK', guard.reason);
  }
  return prisma.webhookInboundEvent.create({ data: withTenantId({ provider: input.provider, event_id: input.eventId, event_type: input.eventType, signature_valid: input.signatureValid, payload: input.payload as Prisma.InputJsonValue, status: input.signatureValid ? 'VERIFIED' : 'FAILED' }) });
  });}

export async function listWebhookEvents(provider?: string, status?: string) {
  // Module 25 — admin webhook-inbox console (foundation FORCE).
  const scopedTenantId = resolveScopedReadTenantId();
  return withTenantContext(paymentIntentPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.webhookInboundEvent.findMany({ where: { ...(scopedTenantId ? { tenant_id: scopedTenantId } : {}), ...(provider ? { provider } : {}), ...(status ? { status } : {}) }, orderBy: { created_at: 'desc' }, take: 100 });
  });
}

export async function markWebhookProcessed(eventId: number) {
  // Module 8/phase 2 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('paymentIntentEngine.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.webhookInboundEvent.update({ where: { id: eventId }, data: { status: 'PROCESSED' } });
  });}

export async function upsertCurrencyRule(currency: string, minorUnits: number, decimals = 2) {
  // Module 8/phase 2 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('paymentIntentEngine.service'), async (dbtx) => {
  const prisma = dbtx;

  const existing = await prisma.currencyRule.findUnique({ where: { currency } });
  if (existing) return prisma.currencyRule.update({ where: { id: existing.id }, data: { minor_units: minorUnits, decimals } });
  return prisma.currencyRule.create({ data: { currency, minor_units: minorUnits, decimals } });
  });}

export async function listCurrencyRules() {
  return prisma.currencyRule.findMany({ orderBy: { currency: 'asc' } });
}
