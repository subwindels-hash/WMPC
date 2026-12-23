/**
 * Government Services & Payments — provider notifications (issue #225, Slice 3).
 *
 * Webhook entry point for provider payment notifications. Safety
 * order is deliberate:
 *   1. The signature is verified by the provider adapter BEFORE the
 *      body is trusted or parsed for business fields. Invalid
 *      signatures are recorded (hash only, no payload) and rejected.
 *   2. Idempotency: provider event ids and byte-identical
 *      redeliveries are deduplicated by unique indexes — duplicate
 *      or delayed notifications can never double-process.
 *   3. The transaction is located by its issued reference under a
 *      platform-scope read, then ALL writes happen inside that
 *      transaction's own tenant context (FORCE RLS), applying the
 *      same fail-closed evaluation as the payer recheck flow.
 *   4. Amount/currency/reference mismatches never settle: they are
 *      recorded durably (notification + verification rows) for the
 *      Slice 5 reconciliation queue, and acknowledged so the
 *      provider does not retry poison forever.
 *
 * The signature header name is profile-driven (Remita profile at
 * provisioning): production reads it from the resolved Remita
 * config; tests inject the fixture provider + header name.
 */
import type { GovernmentPaymentStatus, Prisma } from '@prisma/client';
import { withFreshTenantContext, withTenantId, type RequestContext } from '../../config/database.js';
import { createError } from '../../middleware/errorHandler.js';
import {
  GovProviderError,
  isDecimalAmountString,
  type GovNotification,
  type GovProvider,
} from './providerContract.js';
import { resolveGovProvider, resolveRemitaConfig } from './remitaAdapter.js';
import {
  govPlatformContext,
  isUniqueViolation,
  sha256Hex,
  toGovProviderHttpError,
} from './paymentLifecycle.service.js';
import { applyReportedOutcome, type ReportedPaymentEvidence } from './paymentVerification.service.js';
import { dispatchReceiptDeliveryBestEffort } from './paymentReceipt.service.js';

export type GovNotificationOutcome = 'PROCESSED' | 'DUPLICATE' | 'MISMATCH' | 'UNKNOWN_REFERENCE';

export interface GovNotificationHandleResult {
  outcome: GovNotificationOutcome;
  transactionId: number | null;
  status: GovernmentPaymentStatus | null;
}

export interface GovNotificationDeps {
  /** Injectable provider for tests; production resolves from environment. */
  provider?: GovProvider | null;
  /** Signature header name override (tests); production reads the Remita profile. */
  signatureHeader?: string | null;
}

function headerValue(
  headers: Record<string, string | string[] | undefined>,
  name: string | null,
): string | null {
  if (!name) return null;
  const value = headers[name.toLowerCase()];
  if (Array.isArray(value)) return value[0] ?? null;
  return typeof value === 'string' && value !== '' ? value : null;
}

function safeJsonPayload(rawBody: string): Prisma.InputJsonObject | null {
  try {
    const parsed = JSON.parse(rawBody) as unknown;
    if (parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed)) {
      // The adapter has already signature-verified and structurally
      // validated this body; the parsed JSON is stored verbatim.
      return parsed as Prisma.InputJsonObject;
    }
    return null;
  } catch {
    return null;
  }
}

interface RejectedNotificationRecord {
  provider: GovProvider['provider'];
  environment: GovProvider['environment'];
  payloadHash: string;
  signatureValid: boolean;
  outcome: 'SIGNATURE_REJECTED' | 'RESPONSE_INVALID';
}

/** Best-effort recording of rejected notifications (hash only — untrusted body is never stored). */
async function recordRejectedNotification(record: RejectedNotificationRecord): Promise<void> {
  try {
    await withFreshTenantContext(govPlatformContext('government.notification'), (db) =>
      db.governmentPaymentNotification.create({
        data: withTenantId({
          provider: record.provider,
          environment: record.environment,
          payload_hash: record.payloadHash,
          signature_valid: record.signatureValid,
          outcome: record.outcome,
        }),
      }),
    );
  } catch {
    // Recording must never mask the security response (401/400).
  }
}

/**
 * Handle one provider notification. Throws mapped HTTP errors for
 * signature failures (401), malformed bodies (400/502), unsupported
 * providers (400), and unconfigured providers (503). All
 * signature-valid outcomes return normally for a 200 acknowledgement.
 */
export async function handleGovernmentNotification(
  input: {
    providerId: string;
    rawBody: string;
    headers: Record<string, string | string[] | undefined>;
  },
  deps: GovNotificationDeps = {},
): Promise<GovNotificationHandleResult> {
  const providerId = input.providerId.trim().toUpperCase();
  if (providerId !== 'REMITA') {
    throw createError(400, 'WEBHOOK_PROVIDER_UNSUPPORTED', 'This notification provider is not supported');
  }

  const provider: GovProvider | null = deps.provider !== undefined ? deps.provider : resolveGovProvider();
  if (!provider) {
    throw toGovProviderHttpError(
      new GovProviderError('PROVIDER_NOT_CONFIGURED', 'No government payment provider is configured'),
    );
  }

  const signatureHeader =
    deps.signatureHeader !== undefined
      ? deps.signatureHeader
      : (resolveRemitaConfig()?.profile.signatureHeader ?? null);
  const signature = headerValue(input.headers, signatureHeader);
  const payloadHash = sha256Hex(input.rawBody);

  let notification: GovNotification;
  try {
    notification = await provider.verifyNotification({ rawBody: input.rawBody, signature });
  } catch (error) {
    const providerError =
      error instanceof GovProviderError
        ? error
        : new GovProviderError('PROVIDER_RESPONSE_INVALID', 'Notification could not be verified');
    await recordRejectedNotification({
      provider: provider.provider,
      environment: provider.environment,
      payloadHash,
      signatureValid: providerError.code !== 'SIGNATURE_INVALID',
      outcome: providerError.code === 'SIGNATURE_INVALID' ? 'SIGNATURE_REJECTED' : 'RESPONSE_INVALID',
    });
    throw toGovProviderHttpError(providerError);
  }

  const platformCtx = govPlatformContext('government.notification');
  const payload = safeJsonPayload(input.rawBody);

  // Platform-scope dedupe fast path + reference lookup (reads only).
  const located = await withFreshTenantContext(platformCtx, async (db) => {
    if (notification.eventId) {
      const duplicate = await db.governmentPaymentNotification.findFirst({
        where: { provider: provider.provider, environment: provider.environment, event_id: notification.eventId },
        select: { id: true, transaction_id: true },
      });
      if (duplicate) return { duplicate: true as const, transactionId: duplicate.transaction_id };
    } else {
      const duplicate = await db.governmentPaymentNotification.findFirst({
        where: {
          provider: provider.provider,
          environment: provider.environment,
          reference: notification.reference,
          payload_hash: payloadHash,
        },
        select: { id: true, transaction_id: true },
      });
      if (duplicate) return { duplicate: true as const, transactionId: duplicate.transaction_id };
    }

    const referenceRow = await db.governmentPaymentReference.findUnique({
      where: {
        provider_environment_reference: {
          provider: provider.provider,
          environment: provider.environment,
          reference: notification.reference,
        },
      },
      select: {
        id: true,
        tenant_id: true,
        transaction_id: true,
        transaction: {
          select: { id: true, tenant_id: true, user_id: true, status: true, amount: true, currency: true },
        },
      },
    });
    return { duplicate: false as const, referenceRow };
  });

  if (located.duplicate) {
    return { outcome: 'DUPLICATE', transactionId: located.transactionId, status: null };
  }

  const reportedFields = {
    event_id: notification.eventId ?? undefined,
    reference: notification.reference,
    reported_status: notification.status,
    provider_status: notification.providerStatus || null,
    reported_amount: notification.amount && isDecimalAmountString(notification.amount) ? notification.amount : undefined,
    reported_currency: notification.currency ?? undefined,
  };

  if (!located.referenceRow) {
    await withFreshTenantContext(platformCtx, (db) =>
      db.governmentPaymentNotification.create({
        data: withTenantId({
          provider: provider.provider,
          environment: provider.environment,
          ...reportedFields,
          payload_hash: payloadHash,
          signature_valid: true,
          outcome: 'UNKNOWN_REFERENCE',
          payload: payload ?? undefined,
          processed_at: new Date(),
        }),
      }),
    );
    return { outcome: 'UNKNOWN_REFERENCE', transactionId: null, status: null };
  }

  const referenceRow = located.referenceRow;
  const tenantCtx: RequestContext = {
    tenantId: referenceRow.tenant_id,
    userId: null,
    platformRole: null,
    tenantRole: null,
    serviceIdentity: 'government.notification',
    requestId: undefined,
  };

  const reported: ReportedPaymentEvidence = {
    status: notification.status,
    providerStatus: notification.providerStatus,
    amount: notification.amount,
    currency: notification.currency,
  };

  try {
    const result = await withFreshTenantContext(tenantCtx, async (tx) => {
      const created = await tx.governmentPaymentNotification.create({
        data: {
          tenant_id: referenceRow.tenant_id,
          transaction_id: referenceRow.transaction_id,
          provider: provider.provider,
          environment: provider.environment,
          ...reportedFields,
          payload_hash: payloadHash,
          signature_valid: true,
          outcome: 'RECEIVED',
          payload: payload ?? undefined,
        },
        select: { id: true },
      });

      const applied = await applyReportedOutcome(tx, {
        transaction: referenceRow.transaction,
        referenceId: referenceRow.id,
        notificationId: created.id,
        source: 'NOTIFICATION',
        reported,
        audit: { userId: null, role: 'SYSTEM' },
      });

      const outcome: GovNotificationOutcome = applied.outcome === 'MISMATCH' ? 'MISMATCH' : 'PROCESSED';
      await tx.governmentPaymentNotification.update({
        where: { id: created.id },
        data: { outcome, processed_at: new Date() },
      });

      return {
        outcome,
        transactionId: referenceRow.transaction_id,
        status: applied.status,
        receiptDeliveryId: applied.receiptDeliveryId,
      };
    });

    // Slice 4: receipt email dispatch after commit, best-effort —
    // the provider acknowledgement is unaffected by a mail failure.
    await dispatchReceiptDeliveryBestEffort(tenantCtx, result.receiptDeliveryId);
    return { outcome: result.outcome, transactionId: result.transactionId, status: result.status };
  } catch (error) {
    if (isUniqueViolation(error)) {
      // A concurrent delivery won the dedupe race; this delivery is a no-op.
      return { outcome: 'DUPLICATE', transactionId: referenceRow.transaction_id, status: null };
    }
    throw error;
  }
}
