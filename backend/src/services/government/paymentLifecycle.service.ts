/**
 * Government Services & Payments — payment lifecycle (issue #225, Slice 3).
 *
 * Owns the payer-facing transaction lifecycle on top of the Slice 2
 * provider contract: idempotent initiation, reference issuance, and
 * owner-scoped reads. Verification outcomes are applied by
 * paymentVerification.service.ts; provider notifications by
 * paymentNotification.service.ts. This module never advances a
 * transaction to PAID — that happens only through verified provider
 * evidence (fetchStatus or signature-checked notification).
 *
 * Invariants (freeze ticket FF-2026-12-22):
 *   • A reference exists only when the provider returns one; the
 *     provider call happens outside any DB transaction and is never
 *     blind-retried (idempotency key forwarded for provider dedupe).
 *   • Initiation requires the derived availability rule (agency ∧
 *     service AVAILABLE ∧ active provider configuration) — anything
 *     less fails closed with 422 before a row is created.
 *   • Amounts are canonical decimal strings; a fixed catalogue amount
 *     cannot be overridden by the client.
 *   • Every read/write is payer-scoped (user_id = actor) inside the
 *     actor's tenant context (FORCE RLS underneath).
 *   • Provider failures map through a closed HTTP taxonomy; secrets
 *     and provider internals never reach responses or logs.
 */
import { createHash } from 'node:crypto';
import type { GovernmentPaymentStatus, GovernmentServiceField, Prisma } from '@prisma/client';
import {
  withFreshTenantContext,
  withTenantId,
  type RequestContext,
} from '../../config/database.js';
import { createError } from '../../middleware/errorHandler.js';
import { desiredGovEnvironment, deriveAvailability } from '../governmentCatalogue.service.js';
import {
  GovProviderError,
  decimalAmountsEqual,
  isDecimalAmountString,
  normalizePayableAmount,
  type GovProvider,
  type GovProviderErrorCode,
  type GovReferenceResult,
} from './providerContract.js';
import { resolveGovProvider } from './remitaAdapter.js';

/* ------------------------------------------------------------------ */
/* Actor scope (fresh DB read, Slice 2 pattern)                        */
/* ------------------------------------------------------------------ */

export interface GovPayerScope {
  userId: number;
  tenantId: number | null;
  roleName: string;
  email: string;
}

/** Platform-scope context for fresh actor reads (never user-controlled). */
export function govPlatformContext(serviceIdentity: string): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity,
    requestId: undefined,
  };
}

export function scopeContext(scope: GovPayerScope, serviceIdentity: string): RequestContext {
  return {
    tenantId: scope.tenantId,
    userId: scope.userId,
    platformRole: scope.roleName === 'SUPER_ADMIN' ? 'SUPER_ADMIN' : null,
    tenantRole: null,
    serviceIdentity,
    requestId: undefined,
  };
}

/**
 * Resolve the payer scope from a fresh user read: account must be
 * ACTIVE and the email verified (the HTTP middleware enforces the
 * same boundary; services re-check as defence in depth).
 */
export async function resolveGovPayerScope(actorId: number): Promise<GovPayerScope> {
  if (!Number.isInteger(actorId) || actorId <= 0) {
    throw createError(401, 'UNAUTHORIZED', 'Authentication required');
  }
  const actor = await withFreshTenantContext(govPlatformContext('government.paymentLifecycle'), (db) =>
    db.user.findUnique({
      where: { id: actorId },
      select: {
        tenant_id: true,
        email: true,
        email_verified: true,
        account_status: true,
        role: { select: { name: true } },
      },
    }),
  );
  if (!actor || actor.account_status !== 'ACTIVE') {
    throw createError(403, 'FORBIDDEN', 'Only an active account may pay for government services');
  }
  if (!actor.email_verified) {
    throw createError(403, 'EMAIL_VERIFICATION_REQUIRED', 'Verify your email address before making payments');
  }
  return {
    userId: actorId,
    tenantId: actor.tenant_id,
    roleName: actor.role.name,
    email: actor.email,
  };
}

/* ------------------------------------------------------------------ */
/* Provider error → HTTP mapping (closed taxonomy)                     */
/* ------------------------------------------------------------------ */

const PROVIDER_HTTP_MAP: Record<GovProviderErrorCode, { status: number; code: string; message: string }> = {
  PROVIDER_NOT_CONFIGURED: {
    status: 503,
    code: 'PROVIDER_NOT_CONFIGURED',
    message: 'Government payments are not configured for this environment yet',
  },
  ENVIRONMENT_FORBIDDEN: {
    status: 403,
    code: 'GOVERNMENT_ENVIRONMENT_FORBIDDEN',
    message: 'This payment environment is not enabled',
  },
  SIGNATURE_INVALID: {
    status: 401,
    code: 'GOVERNMENT_NOTIFICATION_SIGNATURE_INVALID',
    message: 'Notification signature is invalid',
  },
  PROVIDER_UNAVAILABLE: {
    status: 502,
    code: 'GOVERNMENT_PROVIDER_UNAVAILABLE',
    message: 'The government payment provider is temporarily unavailable; please retry',
  },
  PROVIDER_REJECTED: {
    status: 502,
    code: 'GOVERNMENT_PROVIDER_REJECTED',
    message: 'The government payment provider rejected this request',
  },
  PROVIDER_RESPONSE_INVALID: {
    status: 502,
    code: 'GOVERNMENT_PROVIDER_RESPONSE_INVALID',
    message: 'The government payment provider returned an unexpected response',
  },
};

/** Map any provider-contract error to a safe HTTP error (no internals leak). */
export function toGovProviderHttpError(error: unknown): Error {
  if (error instanceof GovProviderError) {
    const mapped = PROVIDER_HTTP_MAP[error.code];
    return createError(mapped.status, mapped.code, mapped.message);
  }
  return error instanceof Error ? error : new Error('Unexpected government payment failure');
}

export function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    (error as { code?: unknown }).code === 'P2002'
  );
}

export function sha256Hex(value: string): string {
  return createHash('sha256').update(value, 'utf8').digest('hex');
}

/* ------------------------------------------------------------------ */
/* Audit                                                               */
/* ------------------------------------------------------------------ */

interface GovAuditInput {
  tenantId: number | null;
  userId: number | null;
  role: string | null;
  actionType: string;
  entityId: number;
  metadata: Prisma.InputJsonObject;
}

/** Write an audit row inside the caller's transaction (sanitised metadata only). */
export async function writeGovAudit(tx: Prisma.TransactionClient, input: GovAuditInput): Promise<void> {
  await tx.auditLog.create({
    data: withTenantId({
      tenant_id: input.tenantId,
      user_id: input.userId,
      role: input.role,
      action_type: input.actionType,
      entity_type: 'government_payment_transaction',
      entity_id: input.entityId,
      metadata: input.metadata,
    }),
  });
}

/* ------------------------------------------------------------------ */
/* Views                                                               */
/* ------------------------------------------------------------------ */

export interface GovTransactionView {
  id: number;
  serviceId: number;
  agencyId: number;
  provider: string;
  environment: string;
  status: GovernmentPaymentStatus;
  amount: string;
  currency: string;
  reference: string | null;
  referenceExpiresAt: string | null;
  payer: { name: string; email: string | null; phone: string | null };
  customFields: Record<string, string> | null;
  failureReason: string | null;
  mismatchDetectedAt: string | null;
  mismatchReason: string | null;
  paidAt: string | null;
  verifiedAt: string | null;
  latestVerification: { outcome: string; detail: string | null; createdAt: string } | null;
  createdAt: string;
  updatedAt: string;
  replayed?: boolean;
}

function canonicalAmount(value: unknown): string {
  const raw = String(value).trim();
  if (!isDecimalAmountString(raw)) return raw;
  try {
    return normalizePayableAmount(raw);
  } catch {
    // Zero/negative catalogue values cannot be normalised; surface
    // them verbatim rather than throwing from a read path.
    return raw;
  }
}

export function toTransactionView(
  tx: {
    id: number;
    service_id: number;
    agency_id: number;
    provider: string;
    environment: string;
    status: GovernmentPaymentStatus;
    amount: unknown;
    currency: string;
    payer_name: string;
    payer_email: string | null;
    payer_phone: string | null;
    custom_fields: unknown;
    failure_reason: string | null;
    mismatch_detected_at: Date | null;
    mismatch_reason: string | null;
    paid_at: Date | null;
    verified_at: Date | null;
    created_at: Date;
    updated_at: Date;
  },
  activeReference: { reference: string; expires_at: Date | null } | null,
  latestVerification?: { outcome: string; detail: string | null; created_at: Date } | null,
  replayed = false,
): GovTransactionView {
  const view: GovTransactionView = {
    id: tx.id,
    serviceId: tx.service_id,
    agencyId: tx.agency_id,
    provider: tx.provider,
    environment: tx.environment,
    status: tx.status,
    amount: canonicalAmount(tx.amount),
    currency: tx.currency,
    reference: activeReference?.reference ?? null,
    referenceExpiresAt: activeReference?.expires_at?.toISOString() ?? null,
    payer: { name: tx.payer_name, email: tx.payer_email, phone: tx.payer_phone },
    customFields:
      tx.custom_fields !== null && typeof tx.custom_fields === 'object' && !Array.isArray(tx.custom_fields)
        ? (tx.custom_fields as Record<string, string>)
        : null,
    failureReason: tx.failure_reason,
    mismatchDetectedAt: tx.mismatch_detected_at?.toISOString() ?? null,
    mismatchReason: tx.mismatch_reason,
    paidAt: tx.paid_at?.toISOString() ?? null,
    verifiedAt: tx.verified_at?.toISOString() ?? null,
    latestVerification: latestVerification
      ? {
          outcome: latestVerification.outcome,
          detail: latestVerification.detail,
          createdAt: latestVerification.created_at.toISOString(),
        }
      : null,
    createdAt: tx.created_at.toISOString(),
    updatedAt: tx.updated_at.toISOString(),
  };
  if (replayed) view.replayed = true;
  return view;
}

/* ------------------------------------------------------------------ */
/* Reference / expiry helpers                                          */
/* ------------------------------------------------------------------ */

type ReferenceRow = {
  id: number;
  reference: string;
  expires_at: Date | null;
  status: string;
};

/** The transaction's current ACTIVE reference, if any. */
export async function findActiveReference(
  tx: Prisma.TransactionClient,
  transactionId: number,
): Promise<ReferenceRow | null> {
  return tx.governmentPaymentReference.findFirst({
    where: { transaction_id: transactionId, status: 'ACTIVE' },
    orderBy: [{ created_at: 'desc' }, { id: 'desc' }],
    select: { id: true, reference: true, expires_at: true, status: true },
  });
}

/**
 * Lazy local expiry: a PENDING transaction whose reference expiry has
 * passed becomes EXPIRED (recorded + audited). EXPIRED is not
 * terminal for truth — a later verified PAID still settles it.
 * Returns the (possibly updated) status.
 */
export async function expireTransactionIfDue(
  tx: Prisma.TransactionClient,
  input: {
    id: number;
    tenantId: number | null;
    userId: number;
    role: string | null;
    status: GovernmentPaymentStatus;
    reference: ReferenceRow | null;
  },
): Promise<GovernmentPaymentStatus> {
  if (
    input.status !== 'PENDING' ||
    !input.reference?.expires_at ||
    input.reference.expires_at.getTime() > Date.now()
  ) {
    return input.status;
  }
  await tx.governmentPaymentTransaction.update({
    where: { id: input.id },
    data: { status: 'EXPIRED' },
  });
  await writeGovAudit(tx, {
    tenantId: input.tenantId,
    userId: input.userId,
    role: input.role,
    actionType: 'government_payment_expired',
    entityId: input.id,
    metadata: { fromStatus: 'PENDING', toStatus: 'EXPIRED', reference: input.reference.reference },
  });
  return 'EXPIRED';
}

/* ------------------------------------------------------------------ */
/* Initiation                                                          */
/* ------------------------------------------------------------------ */

export interface InitiateGovernmentPaymentInput {
  serviceId: number;
  /** Client-asserted amount; must match a fixed catalogue amount when one exists. */
  amount?: string | null;
  currency?: string | null;
  payer: { name: string; email?: string | null; phone?: string | null };
  customFields?: Record<string, string> | null;
  idempotencyKey: string;
}

const MAX_CUSTOM_FIELD_VALUE = 512;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_PATTERN = /^[+0-9][0-9\s-]{6,19}$/;

function selectOptionValues(options: unknown): string[] | null {
  if (!Array.isArray(options)) return null;
  const values: string[] = [];
  for (const entry of options) {
    if (typeof entry === 'string') values.push(entry);
    else if (entry !== null && typeof entry === 'object' && typeof (entry as { value?: unknown }).value === 'string') {
      values.push((entry as { value: string }).value);
    }
  }
  return values.length > 0 ? values : null;
}

/**
 * Validate submitted payer field values against the service's
 * provider-defined field schema. Fail-closed: unknown keys, missing
 * required values, and malformed typed values are rejected.
 */
export function validateCustomFields(
  fields: GovernmentServiceField[],
  submitted: Record<string, string> | null | undefined,
): Record<string, string> | null {
  const input = submitted ?? {};
  const keys = Object.keys(input);
  if (keys.length === 0 && fields.every((f) => !f.required)) return null;

  const byKey = new Map(fields.map((f) => [f.field_key, f]));
  for (const key of keys) {
    if (!byKey.has(key)) {
      throw createError(422, 'GOVERNMENT_FIELD_UNKNOWN', `Unknown field "${key}" for this service`);
    }
  }

  const validated: Record<string, string> = {};
  for (const field of fields) {
    const raw = input[field.field_key];
    const value = typeof raw === 'string' ? raw.trim() : '';
    if (value === '') {
      if (field.required) {
        throw createError(422, 'GOVERNMENT_FIELD_REQUIRED', `Field "${field.field_key}" is required`);
      }
      continue;
    }
    if (value.length > MAX_CUSTOM_FIELD_VALUE) {
      throw createError(422, 'GOVERNMENT_FIELD_INVALID', `Field "${field.field_key}" is too long`);
    }
    const type = field.field_type.toUpperCase();
    if (type === 'EMAIL' && !EMAIL_PATTERN.test(value)) {
      throw createError(422, 'GOVERNMENT_FIELD_INVALID', `Field "${field.field_key}" must be a valid email address`);
    }
    if (type === 'PHONE' && !PHONE_PATTERN.test(value)) {
      throw createError(422, 'GOVERNMENT_FIELD_INVALID', `Field "${field.field_key}" must be a valid phone number`);
    }
    if (type === 'NUMBER' && !isDecimalAmountString(value)) {
      throw createError(422, 'GOVERNMENT_FIELD_INVALID', `Field "${field.field_key}" must be a number`);
    }
    if (type === 'DATE' && Number.isNaN(Date.parse(value))) {
      throw createError(422, 'GOVERNMENT_FIELD_INVALID', `Field "${field.field_key}" must be a valid date`);
    }
    if (type === 'SELECT') {
      const allowed = selectOptionValues(field.options);
      if (allowed && !allowed.includes(value)) {
        throw createError(422, 'GOVERNMENT_FIELD_INVALID', `Field "${field.field_key}" has an unsupported value`);
      }
    }
    validated[field.field_key] = value;
  }
  return Object.keys(validated).length > 0 ? validated : null;
}

interface PreparedInitiation {
  transactionId: number;
  replayed: boolean;
  providerServiceCode: string;
  amount: string;
  currency: string;
  payer: { name: string; email: string | null; phone: string | null };
  customFields: Record<string, string> | null;
  idempotencyKey: string;
}

/**
 * Initiate a government payment: validate against the catalogue,
 * persist the transaction idempotently, obtain a provider reference,
 * and return the payable view. Safe to retry with the same
 * idempotency key — a retry either returns the existing transaction
 * or resumes reference issuance for a CREATED one.
 */
export async function initiateGovernmentPayment(
  actorId: number,
  input: InitiateGovernmentPaymentInput,
  provider: GovProvider | null = resolveGovProvider(),
): Promise<GovTransactionView> {
  const scope = await resolveGovPayerScope(actorId);
  const ctx = scopeContext(scope, 'government.paymentLifecycle');

  // Phase 1 (transaction): replay check + catalogue validation + create.
  type Phase1Result =
    | { kind: 'view'; view: GovTransactionView }
    | { kind: 'prepared'; prepared: PreparedInitiation };
  const prepared: Phase1Result = await withFreshTenantContext(ctx, async (tx): Promise<Phase1Result> => {
    const existing = await tx.governmentPaymentTransaction.findUnique({
      where: { user_id_idempotency_key: { user_id: scope.userId, idempotency_key: input.idempotencyKey } },
      include: { references: { where: { status: 'ACTIVE' }, orderBy: [{ created_at: 'desc' }, { id: 'desc' }], take: 1 } },
    });
    if (existing) {
      const sameFingerprint =
        existing.service_id === input.serviceId &&
        (!input.amount || decimalAmountsEqual(String(existing.amount), canonicalAmount(input.amount))) &&
        (!input.currency || existing.currency === input.currency.toUpperCase());
      if (!sameFingerprint) {
        throw createError(
          409,
          'GOVERNMENT_IDEMPOTENCY_CONFLICT',
          'This idempotency key was already used for a different payment',
        );
      }
      if (existing.status !== 'CREATED') {
        return { kind: 'view', view: toTransactionView(existing, existing.references[0] ?? null, null, true) };
      }
      // CREATED + no reference yet: fall through and resume issuance
      // against the existing row (provider dedupes on the same key).
      return {
        kind: 'prepared',
        prepared: {
          transactionId: existing.id,
          replayed: true,
          providerServiceCode: '',
          amount: canonicalAmount(existing.amount),
          currency: existing.currency,
          payer: { name: existing.payer_name, email: existing.payer_email, phone: existing.payer_phone },
          customFields:
            existing.custom_fields !== null && typeof existing.custom_fields === 'object' && !Array.isArray(existing.custom_fields)
              ? (existing.custom_fields as Record<string, string>)
              : null,
          idempotencyKey: input.idempotencyKey,
        },
      };
    }

    const service = await tx.governmentService.findUnique({
      where: { id: input.serviceId },
      include: { agency: true, fields: { orderBy: [{ sort_order: 'asc' }, { id: 'asc' }] } },
    });
    if (!service) {
      throw createError(404, 'GOVERNMENT_SERVICE_NOT_FOUND', 'Government service not found');
    }

    const environment = provider?.environment ?? desiredGovEnvironment();
    const config = await tx.governmentProviderConfiguration.findUnique({
      where: { provider_environment: { provider: service.provider, environment } },
      select: { is_active: true },
    });
    const availability = deriveAvailability({
      serviceStatus: service.status,
      agencyStatus: service.agency.status,
      providerActive: config?.is_active === true,
    });
    if (availability !== 'AVAILABLE' || (provider && service.provider !== provider.provider)) {
      throw createError(422, 'GOVERNMENT_SERVICE_UNAVAILABLE', 'This government service is not available for payment');
    }

    // Amount: fixed catalogue charge wins; assessed services require
    // the client amount. Client assertions must never contradict.
    let amount: string;
    if (service.amount !== null && service.amount !== undefined) {
      amount = canonicalAmount(service.amount);
      if (input.amount && !decimalAmountsEqual(canonicalAmount(input.amount), amount)) {
        throw createError(422, 'GOVERNMENT_AMOUNT_MISMATCH', 'This service has a fixed charge that differs from the submitted amount');
      }
    } else {
      if (!input.amount) {
        throw createError(422, 'GOVERNMENT_AMOUNT_REQUIRED', 'This service requires an amount');
      }
      if (!isDecimalAmountString(input.amount)) {
        throw createError(422, 'GOVERNMENT_AMOUNT_INVALID', 'Amount must be a decimal string with at most two fraction digits');
      }
      try {
        amount = normalizePayableAmount(input.amount);
      } catch {
        throw createError(422, 'GOVERNMENT_AMOUNT_INVALID', 'Amount must be greater than zero');
      }
    }
    const currency = service.currency.toUpperCase();
    if (input.currency && input.currency.toUpperCase() !== currency) {
      throw createError(422, 'GOVERNMENT_CURRENCY_MISMATCH', 'This service is charged in a different currency');
    }

    const customFields = validateCustomFields(service.fields, input.customFields);
    const payerName = input.payer.name.trim();
    if (!payerName) {
      throw createError(422, 'GOVERNMENT_PAYER_INVALID', 'Payer name is required');
    }

    const created = await tx.governmentPaymentTransaction.create({
      data: withTenantId({
        user_id: scope.userId,
        agency_id: service.agency_id,
        service_id: service.id,
        provider: service.provider,
        environment,
        status: 'CREATED',
        amount,
        currency,
        idempotency_key: input.idempotencyKey,
        payer_name: payerName,
        payer_email: input.payer.email?.trim() ? input.payer.email.trim() : null,
        payer_phone: input.payer.phone?.trim() ? input.payer.phone.trim() : null,
        custom_fields: customFields ?? undefined,
      }),
      select: { id: true },
    });
    await writeGovAudit(tx, {
      tenantId: scope.tenantId,
      userId: scope.userId,
      role: scope.roleName,
      actionType: 'government_payment_initiated',
      entityId: created.id,
      metadata: { serviceId: service.id, agencyId: service.agency_id, amount, currency, status: 'CREATED' },
    });

    return {
      kind: 'prepared',
      prepared: {
        transactionId: created.id,
        replayed: false,
        providerServiceCode: service.provider_service_code,
        amount,
        currency,
        payer: {
          name: payerName,
          email: input.payer.email?.trim() ? input.payer.email.trim() : null,
          phone: input.payer.phone?.trim() ? input.payer.phone.trim() : null,
        },
        customFields,
        idempotencyKey: input.idempotencyKey,
      },
    };
  });

  if (prepared.kind === 'view') return prepared.view;
  const plan = prepared.prepared;

  if (!provider) {
    throw toGovProviderHttpError(new GovProviderError('PROVIDER_NOT_CONFIGURED', 'No government payment provider is configured'));
  }

  // For a resumed CREATED row we need the catalogue service code.
  if (!plan.providerServiceCode) {
    plan.providerServiceCode = await withFreshTenantContext(ctx, async (tx) => {
      const row = await tx.governmentPaymentTransaction.findUnique({
        where: { id: plan.transactionId },
        select: { service: { select: { provider_service_code: true } } },
      });
      return row?.service.provider_service_code ?? '';
    });
  }

  // Phase 2 (no DB transaction held): ask the provider for a reference.
  let issued: GovReferenceResult;
  try {
    issued = await provider.generateReference({
      providerServiceCode: plan.providerServiceCode,
      amount: plan.amount,
      currency: plan.currency,
      payer: plan.payer,
      idempotencyKey: plan.idempotencyKey,
      customFields: plan.customFields ?? undefined,
    });
  } catch (error) {
    throw toGovProviderHttpError(error);
  }

  // Phase 3 (transaction): persist reference + flip to PENDING.
  const expiresAt = issued.expiresAt && !Number.isNaN(Date.parse(issued.expiresAt)) ? new Date(issued.expiresAt) : null;
  try {
    return await withFreshTenantContext(ctx, async (tx) => {
      await tx.governmentPaymentReference.create({
        data: withTenantId({
          transaction_id: plan.transactionId,
          provider: provider.provider,
          environment: provider.environment,
          reference: issued.reference,
          amount: plan.amount,
          currency: plan.currency,
          status: 'ACTIVE',
          provider_status: issued.providerStatus || null,
          expires_at: expiresAt ?? undefined,
        }),
      });
      const updated = await tx.governmentPaymentTransaction.update({
        where: { id: plan.transactionId },
        data: { status: 'PENDING' },
      });
      await writeGovAudit(tx, {
        tenantId: scope.tenantId,
        userId: scope.userId,
        role: scope.roleName,
        actionType: 'government_payment_reference_issued',
        entityId: plan.transactionId,
        metadata: { reference: issued.reference, amount: plan.amount, currency: plan.currency, status: 'PENDING' },
      });
      return toTransactionView(updated, { reference: issued.reference, expires_at: expiresAt }, null, plan.replayed);
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      // Concurrent duplicate issuance minted the same provider
      // reference under another transaction attempt: surface the
      // already-persisted state rather than minting a second one.
      return withFreshTenantContext(ctx, async (tx) => {
        const existing = await tx.governmentPaymentTransaction.findUnique({
          where: { id: plan.transactionId },
          include: { references: { where: { status: 'ACTIVE' }, orderBy: [{ created_at: 'desc' }, { id: 'desc' }], take: 1 } },
        });
        if (existing) return toTransactionView(existing, existing.references[0] ?? null, null, true);
        throw error;
      });
    }
    throw error;
  }
}

/* ------------------------------------------------------------------ */
/* Owner-scoped reads                                                  */
/* ------------------------------------------------------------------ */

const transactionInclude: Prisma.GovernmentPaymentTransactionInclude = {
  references: {
    where: { status: 'ACTIVE' },
    orderBy: [{ created_at: 'desc' }, { id: 'desc' }],
    take: 1,
  },
};

/** Load one of the actor's own transactions (404 hides existence across owners/tenants). */
export async function getGovernmentPayment(actorId: number, transactionId: number): Promise<GovTransactionView> {
  const scope = await resolveGovPayerScope(actorId);
  const ctx = scopeContext(scope, 'government.paymentLifecycle');
  return withFreshTenantContext(ctx, async (tx) => {
    const row = await tx.governmentPaymentTransaction.findFirst({
      where: { id: transactionId, user_id: scope.userId },
      include: transactionInclude,
    });
    if (!row) {
      throw createError(404, 'GOVERNMENT_PAYMENT_NOT_FOUND', 'Government payment not found');
    }
    const activeReference = row.references[0] ?? null;
    const status = await expireTransactionIfDue(tx, {
      id: row.id,
      tenantId: row.tenant_id,
      userId: row.user_id,
      role: scope.roleName,
      status: row.status,
      reference: activeReference,
    });
    if (status !== row.status) row.status = status;
    const latest = await tx.governmentPaymentVerification.findFirst({
      where: { transaction_id: row.id },
      orderBy: [{ created_at: 'desc' }, { id: 'desc' }],
      select: { outcome: true, detail: true, created_at: true },
    });
    return toTransactionView(row, activeReference, latest);
  });
}

export interface GovPaymentListResult {
  items: GovTransactionView[];
  total: number;
  page: number;
  limit: number;
}

/** The actor's own transaction history (newest first). */
export async function listMyGovernmentPayments(
  actorId: number,
  filters: { status?: GovernmentPaymentStatus | null; page: number; limit: number },
): Promise<GovPaymentListResult> {
  const scope = await resolveGovPayerScope(actorId);
  const ctx = scopeContext(scope, 'government.paymentLifecycle');
  return withFreshTenantContext(ctx, async (tx) => {
    const where: Prisma.GovernmentPaymentTransactionWhereInput = { user_id: scope.userId };
    if (filters.status) where.status = filters.status;
    const [rows, total] = await Promise.all([
      tx.governmentPaymentTransaction.findMany({
        where,
        include: transactionInclude,
        orderBy: [{ created_at: 'desc' }, { id: 'desc' }],
        skip: (filters.page - 1) * filters.limit,
        take: filters.limit,
      }),
      tx.governmentPaymentTransaction.count({ where }),
    ]);
    const items: GovTransactionView[] = [];
    for (const row of rows) {
      const activeReference = row.references[0] ?? null;
      const status = await expireTransactionIfDue(tx, {
        id: row.id,
        tenantId: row.tenant_id,
        userId: row.user_id,
        role: scope.roleName,
        status: row.status,
        reference: activeReference,
      });
      if (status !== row.status) row.status = status;
      items.push(toTransactionView(row, activeReference, null));
    }
    return { items, total, page: filters.page, limit: filters.limit };
  });
}
