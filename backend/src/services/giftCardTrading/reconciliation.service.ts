import { Prisma } from '@prisma/client';
import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../../config/prismaAdapter.js';
import { withTenantContext, withTenantId } from '../../config/database.js';
import type { RequestContext } from '../../config/database.js';
import { createError } from '../../middleware/errorHandler.js';
import { sanitizeForAuditAndLogs, decryptSensitivePayload } from './securityCrypto.js';
import {
  applyProviderOutcome,
  resolveCustomerTenant,
  runRedemptionReconciliation,
} from './giftCardTrading.service.js';
import { createProviderAdapter, type NormalizedProviderRedemptionResult } from './providerAdapter.js';
import { adminReconcileWithdrawals } from './withdrawal.service.js';

const prisma = new PrismaClient(prismaClientOptions());
const PLATFORM_CONTEXT: RequestContext = {
  tenantId: null,
  userId: null,
  platformRole: 'SUPER_ADMIN',
  tenantRole: null,
  serviceIdentity: 'job.gift-card-trading-reconciliation',
};

export async function runGiftCardTradingReconciliationSweep(limit = 100) {
  const boundedLimit = Math.max(1, Math.min(limit, 500));
  const now = new Date();
  const expiredQuotes = await withTenantContext(PLATFORM_CONTEXT, (tx) =>
    tx.giftCardTradeQuote.updateMany({
      where: { status: 'ACTIVE', expires_at: { lte: now } },
      data: { status: 'EXPIRED' },
    }),
  );
  const rows = await withTenantContext(PLATFORM_CONTEXT, (tx) =>
    tx.giftCardTradeRedemption.findMany({
      where: {
        status: { in: ['PENDING_SUBMISSION', 'SUBMITTED', 'UNDER_REVIEW', 'VERIFICATION_PENDING', 'VERIFIED', 'PROCESSING', 'SETTLEMENT_PENDING'] },
        OR: [
          { last_polled_at: null },
          { last_polled_at: { lte: new Date(now.getTime() - 60_000) } },
        ],
      },
      include: { provider: true, product: true },
      orderBy: { updated_at: 'asc' },
      take: boundedLimit,
    }),
  );
  let polled = 0;
  let retriedSubmissions = 0;
  let failed = 0;

  for (const row of rows) {
    try {
      const adapter = await createProviderAdapter(row.provider);
      if (!adapter.capabilities.canSettle || !adapter.capabilities.canRedeem) {
        throw createError(503, 'PROVIDER_CAPABILITY_UNAVAILABLE', 'Provider is not settlement-capable');
      }
      let response: NormalizedProviderRedemptionResult;
      if (row.provider_reference) {
        if (!adapter.capabilities.canPollStatus) continue;
        response = await adapter.getRedemptionStatus(row.provider_reference);
        polled += 1;
      } else if (row.status === 'PENDING_SUBMISSION' && row.encrypted_credentials) {
        // A provider timeout may have happened after it accepted the request.
        // Retry with exactly the original idempotency key; the adapter contract
        // requires provider-side idempotency and never invents a new operation.
        const credentials = decryptSensitivePayload<{
          code?: string; pin?: string; imageUrl?: string; receiptUrl?: string;
        }>(row.encrypted_credentials);
        response = await adapter.submitRedemption({
          redemptionUid: row.redemption_uid,
          idempotencyKey: row.idempotency_key,
          externalProductCode: row.product.external_product_code,
          brand: row.product.brand,
          country: row.product.country,
          currency: row.product.currency,
          cardType: row.product.card_type,
          cardAmount: row.requested_card_amount.toString(),
          quotedRate: row.quoted_rate.toString(),
          expectedNetPayoutNgn: row.net_payout_ngn.toString(),
          code: credentials.code,
          pin: credentials.pin,
          imageUrl: credentials.imageUrl,
          receiptUrl: credentials.receiptUrl,
          purchaseReference: row.purchase_reference ?? undefined,
        });
        retriedSubmissions += 1;
      } else {
        continue;
      }
      const tenantId = await resolveCustomerTenant(row.user_id);
      await applyProviderOutcome({
        redemptionId: row.id,
        tenantId,
        userId: row.user_id,
        source: 'RECONCILIATION_JOB',
        result: response,
      });
      await withTenantContext({ ...PLATFORM_CONTEXT, tenantId: row.tenant_id ?? null }, (tx) =>
        tx.giftCardTradeRedemption.update({ where: { id: row.id }, data: { last_polled_at: new Date(), retry_count: { increment: 1 } } }),
      );
    } catch (error) {
      failed += 1;
      await withTenantContext({ ...PLATFORM_CONTEXT, tenantId: row.tenant_id ?? null }, async (tx) => {
        await tx.giftCardTradeRedemption.update({
          where: { id: row.id },
          data: { last_polled_at: new Date(), retry_count: { increment: 1 } },
        });
        await tx.giftCardTradeStatusEvent.create({
          data: withTenantId({
            redemption_id: row.id,
            previous_status: row.status,
            new_status: row.status,
            source: 'RECONCILIATION_JOB',
            correlation_id: row.redemption_uid,
            reason: 'Provider poll/retry failed; no financial status transition was inferred',
            sanitized_payload: sanitizeForAuditAndLogs({
              code: (error as { code?: string }).code ?? 'RECONCILIATION_ERROR',
              message: (error as Error).message,
            }) as Prisma.InputJsonValue,
          }),
        });
      });
    }
  }

  const financial = await runRedemptionReconciliation();
  const payout = await adminReconcileWithdrawals(0).catch((error) => ({
    checked: 0,
    results: [{ status: 'FAILED', error: sanitizeForAuditAndLogs((error as Error).message) }],
  }));
  return {
    expiredQuotes: expiredQuotes.count,
    candidates: rows.length,
    polled,
    retriedSubmissions,
    failed,
    financialReconciliation: financial,
    payoutReconciliation: payout,
  };
}
