import { Prisma, type SmsProviderConfig } from '@prisma/client';
import { withFreshTenantContext, withTenantContext, type RequestContext } from '../../config/database.js';
import { authIdentityContext } from '../auth.service.js';
import { createError } from '../../middleware/errorHandler.js';
import { decryptSecret, encryptSecret, secretsMasterKey } from '../secretsKeyManagement.service.js';
import { validateSmsProviderUrl } from './gateway.js';
import type { SmsMessageType } from './smsRules.js';

const PROVIDER_CODE = 'EUDOR';
const SECRET_REF = 'sms.provider.eudor.api_key';

export const smsPlatformContext: RequestContext = {
  tenantId: null, userId: null, platformRole: 'SUPER_ADMIN', tenantRole: null,
  serviceIdentity: 'sms.platform', requestId: undefined,
};

/** A tenant ADMIN is not a platform administrator. Resolve the role and
 * tenant from the database, never from a JWT claim or a client tenant header. */
async function smsAdminScope(actorId: number): Promise<{ context: RequestContext; where: { tenant_id?: number } }> {
  const actor = await withFreshTenantContext(authIdentityContext(), (tx) => tx.user.findUnique({
    where: { id: actorId }, select: { tenant_id: true, account_status: true, role: { select: { name: true } } },
  }));
  if (!actor || actor.account_status !== 'ACTIVE' || !['ADMIN', 'SUPER_ADMIN'].includes(actor.role.name)) {
    throw createError(403, 'FORBIDDEN', 'SMS administration requires an active administrator');
  }
  if (actor.role.name === 'SUPER_ADMIN') return { context: { ...smsPlatformContext, userId: actorId }, where: {} };
  if (actor.tenant_id === null) throw createError(403, 'SMS_ADMIN_TENANT_REQUIRED', 'SMS administrators must belong to a tenant');
  return { context: { tenantId: actor.tenant_id, userId: actorId, platformRole: null, tenantRole: 'ADMIN',
    serviceIdentity: 'sms.tenant-admin', requestId: undefined }, where: { tenant_id: actor.tenant_id } };
}

async function audit(tx: Prisma.TransactionClient, actorId: number, action: string, entity: string, entityId: number, metadata: Record<string, unknown>): Promise<void> {
  const actor = await tx.user.findUnique({ where: { id: actorId }, select: { tenant_id: true, role: { select: { name: true } } } });
  await tx.auditLog.create({ data: {
    tenant_id: actor?.tenant_id ?? null, user_id: actorId, role: actor?.role.name ?? null, action_type: action,
    entity_type: entity, entity_id: entityId, metadata: metadata as Prisma.InputJsonValue,
  } });
}

function viewProvider(row: SmsProviderConfig | null) {
  return row ? {
    id: row.id, code: row.code, apiUrl: row.api_url, enabled: row.is_enabled,
    hasApiKey: Boolean(row.secret_key_ref), agreementReference: row.agreement_reference,
    timeoutMs: row.timeout_ms, updatedAt: row.updated_at,
  } : { id: null, code: PROVIDER_CODE, apiUrl: '', enabled: false, hasApiKey: false, agreementReference: null, timeoutMs: 15000, updatedAt: null };
}

/** This view contains no plaintext or encrypted secret. Only privileged routes call it. */
export async function getSmsProviderConfig() {
  return withTenantContext(smsPlatformContext, async (tx) => viewProvider(await tx.smsProviderConfig.findUnique({ where: { code: PROVIDER_CODE } })));
}

export interface SmsProviderUpdate {
  apiUrl?: string; apiKey?: string; enabled?: boolean; agreementReference?: string; timeoutMs?: number;
}

export async function saveSmsProviderConfig(actorId: number, input: SmsProviderUpdate) {
  return withTenantContext(smsPlatformContext, async (tx) => {
    const current = await tx.smsProviderConfig.findUnique({ where: { code: PROVIDER_CODE } });
    const requestedUrl = input.apiUrl?.trim() || current?.api_url || '';
    // An operator must always be able to pause an existing provider, even if
    // its hostname has since been removed from the allowlist. Never permit a
    // new or changed URL, or re-enabling, without validating the allowlist.
    const safePause = input.enabled === false && current && requestedUrl === current.api_url;
    const apiUrl = safePause ? current.api_url : validateSmsProviderUrl(requestedUrl);
    const timeoutMs = input.timeoutMs ?? current?.timeout_ms ?? 15000;
    if (!Number.isInteger(timeoutMs) || timeoutMs < 1000 || timeoutMs > 60000) throw createError(400, 'SMS_INVALID_TIMEOUT', 'Timeout must be 1000–60000 ms');
    const agreementReference = (input.agreementReference ?? current?.agreement_reference ?? '').trim();
    const apiKey = input.apiKey?.trim();
    if (apiKey && apiKey.length > 1024) throw createError(400, 'SMS_INVALID_CREDENTIAL', 'Credential is too long');
    const secretKeyRef = apiKey ? SECRET_REF : current?.secret_key_ref ?? null;
    const enabled = input.enabled ?? current?.is_enabled ?? false;
    if (enabled && (!secretKeyRef || agreementReference.length < 10)) {
      throw createError(400, 'SMS_AGREEMENT_REQUIRED', 'A stored API key and a verifiable reseller agreement reference are required before enabling');
    }
    if (apiKey) {
      const encrypted = encryptSecret(apiKey, secretsMasterKey());
      await tx.secretEntry.upsert({
        where: { key: SECRET_REF },
        create: { key: SECRET_REF, encrypted_value: encrypted, category: 'api', description: 'Eudor SMS provider key', last_rotated: new Date() },
        update: { encrypted_value: encrypted, is_active: true, last_rotated: new Date() },
      });
    }
    const data = { api_url: apiUrl, timeout_ms: timeoutMs, is_enabled: enabled,
      agreement_reference: agreementReference || null, secret_key_ref: secretKeyRef };
    const saved = await tx.smsProviderConfig.upsert({
      where: { code: PROVIDER_CODE }, create: { code: PROVIDER_CODE, ...data }, update: data,
    });
    await audit(tx, actorId, 'sms_provider_configuration_changed', 'sms_provider', saved.id, {
      enabled, credentialsUpdated: Boolean(apiKey), agreementReference: agreementReference || null, apiHost: new URL(apiUrl).hostname,
    });
    return viewProvider(saved);
  });
}

/** Only called by the server worker. Never return this result to an HTTP client. */
export async function getSmsGatewayCredentials(providerId: number, purpose: 'submission' | 'reconciliation' = 'submission') {
  return withTenantContext(smsPlatformContext, async (tx) => {
    const provider = await tx.smsProviderConfig.findUnique({ where: { id: providerId } });
    if (!provider || provider.code !== PROVIDER_CODE || (purpose === 'submission' && !provider.is_enabled) || !provider.secret_key_ref || !provider.agreement_reference) return null;
    const secret = await tx.secretEntry.findUnique({ where: { key: provider.secret_key_ref } });
    if (!secret?.is_active) return null;
    try {
      return { baseUrl: validateSmsProviderUrl(provider.api_url), apiKey: decryptSecret(secret.encrypted_value, secretsMasterKey()), timeoutMs: provider.timeout_ms };
    } catch { return null; }
  });
}

export interface CreateSmsPriceInput {
  messageType: SmsMessageType; userId?: number; minMonthlySegments: number;
  retailKobo: number; wholesaleKobo: number; costReference: string; allowBelowCost?: boolean; reason?: string;
}

/** Each change creates a new rule; campaign price snapshots are never rewritten. */
export async function createSmsPriceRule(actorId: number, input: CreateSmsPriceInput) {
  if (!['TRANSACTIONAL', 'PROMOTIONAL', 'OTP'].includes(input.messageType) ||
      !Number.isInteger(input.retailKobo) || input.retailKobo <= 0 || input.retailKobo > 100000 ||
      !Number.isInteger(input.wholesaleKobo) || input.wholesaleKobo <= 0 || input.wholesaleKobo > 100000 ||
      input.costReference.trim().length < 10 || input.costReference.trim().length > 500 ||
      !Number.isInteger(input.minMonthlySegments) || input.minMonthlySegments < 0 || input.minMonthlySegments > 100000000) {
    throw createError(400, 'SMS_INVALID_PRICE', 'Invalid pricing rule');
  }
  const belowCost = input.retailKobo < input.wholesaleKobo;
  const reason = (input.reason ?? '').trim();
  if (belowCost && (!input.allowBelowCost || reason.length < 10)) {
    throw createError(409, 'SMS_BELOW_COST', 'A below-cost price requires explicit super-admin approval and a reason of at least 10 characters');
  }
  return withTenantContext(smsPlatformContext, async (tx) => {
    const provider = await tx.smsProviderConfig.findUnique({ where: { code: PROVIDER_CODE } });
    if (!provider) throw createError(409, 'SMS_PROVIDER_NOT_CONFIGURED', 'Configure the SMS provider before creating prices');
    if (input.userId && !(await tx.user.findUnique({ where: { id: input.userId }, select: { id: true } }))) {
      throw createError(404, 'SMS_CUSTOMER_NOT_FOUND', 'Customer not found');
    }
    const row = await tx.smsPriceRule.create({ data: {
      provider_id: provider.id, message_type: input.messageType, user_id: input.userId ?? null,
      min_monthly_segments: input.minMonthlySegments, retail_kobo: input.retailKobo,
      wholesale_kobo: input.wholesaleKobo, cost_reference: input.costReference.trim(), below_cost_reason: belowCost ? reason : null, created_by: actorId,
    } });
    await audit(tx, actorId, 'sms_price_created', 'sms_price_rule', row.id, {
      messageType: row.message_type, userId: row.user_id, retailKobo: row.retail_kobo,
      wholesaleKobo: row.wholesale_kobo, costReference: row.cost_reference, minMonthlySegments: row.min_monthly_segments, belowCostReason: row.below_cost_reason,
    });
    return row;
  });
}

export async function listSmsPrices() {
  return withTenantContext(smsPlatformContext, (tx) => tx.smsPriceRule.findMany({ orderBy: { id: 'desc' }, take: 200 }));
}

export async function deactivateSmsPrice(actorId: number, id: number) {
  return withTenantContext(smsPlatformContext, async (tx) => {
    const rule = await tx.smsPriceRule.findUnique({ where: { id } });
    if (!rule) throw createError(404, 'SMS_PRICE_NOT_FOUND', 'Price rule not found');
    const saved = await tx.smsPriceRule.update({ where: { id }, data: { is_active: false } });
    await audit(tx, actorId, 'sms_price_deactivated', 'sms_price_rule', id, {});
    return saved;
  });
}

export async function listSmsAccountReviews(actorId: number) {
  const scope = await smsAdminScope(actorId);
  return withFreshTenantContext(scope.context, (tx) => tx.smsAccount.findMany({
    where: scope.where, select: { id: true, user_id: true, status: true, created_at: true, reviewed_at: true },
    orderBy: { created_at: 'desc' }, take: 250,
  }));
}

/** Approval must be based on externally verified identity and legitimate use. */
export async function reviewSmsAccount(actorId: number, accountId: number, status: 'APPROVED' | 'REJECTED' | 'SUSPENDED', evidence: string) {
  const note = evidence.trim();
  if (!['APPROVED', 'REJECTED', 'SUSPENDED'].includes(status) || note.length < 10 || note.length > 500) {
    throw createError(400, 'SMS_ACCOUNT_REVIEW_INVALID', 'Provide the review status and an evidence reference of 10–500 characters');
  }
  const scope = await smsAdminScope(actorId);
  return withFreshTenantContext(scope.context, async (tx) => {
    const account = await tx.smsAccount.findFirst({ where: { id: accountId, ...scope.where } });
    if (!account) throw createError(404, 'SMS_ACCOUNT_NOT_FOUND', 'SMS account not found');
    if (status === 'APPROVED' && account.user_id === actorId) throw createError(403, 'SMS_SELF_APPROVAL_FORBIDDEN', 'Another administrator must approve your SMS account');
    const updated = await tx.smsAccount.update({ where: { id: accountId }, data: { status, review_note: note, reviewed_by: actorId, reviewed_at: new Date() },
      select: { id: true, user_id: true, status: true, reviewed_at: true } });
    await audit(tx, actorId, 'sms_account_reviewed', 'sms_account', accountId, { from: account.status, to: status, evidence: note });
    return updated;
  });
}

export async function listSenderApprovals(actorId: number) {
  const scope = await smsAdminScope(actorId);
  return withFreshTenantContext(scope.context, (tx) => tx.smsSenderId.findMany({
    where: scope.where, orderBy: { created_at: 'desc' }, take: 100,
    select: { id: true, user_id: true, name: true, status: true, created_at: true },
  }));
}

export async function reviewSender(actorId: number, id: number, status: 'APPROVED' | 'REJECTED', evidence: string) {
  const note = evidence.trim();
  if (note.length < 10 || note.length > 1000) throw createError(400, 'SMS_SENDER_EVIDENCE_REQUIRED', 'Provide a review reason or provider approval reference (10–1000 characters)');
  const scope = await smsAdminScope(actorId);
  return withFreshTenantContext(scope.context, async (tx) => {
    const row = await tx.smsSenderId.findFirst({ where: { id, ...scope.where } });
    if (!row) throw createError(404, 'SMS_SENDER_NOT_FOUND', 'Sender ID not found');
    if (status === 'APPROVED' && row.user_id === actorId) throw createError(403, 'SMS_SELF_APPROVAL_FORBIDDEN', 'Another administrator must approve your sender ID');
    const saved = await tx.smsSenderId.update({ where: { id }, data: { status, review_note: note, reviewed_by: actorId } });
    await audit(tx, actorId, 'sms_sender_reviewed', 'sms_sender_id', id, { status, evidence: note, ownerUserId: row.user_id });
    return { id: saved.id, userId: saved.user_id, name: saved.name, status: saved.status };
  });
}

export async function smsOperationsSummary(actorId: number) {
  const scope = await smsAdminScope(actorId);
  return withFreshTenantContext(scope.context, async (tx) => {
    const grouped = await tx.smsMessage.groupBy({ by: ['status'], where: scope.where, _count: { _all: true }, _sum: { retail_kobo: true, actual_cost_kobo: true } });
    const uncosted = await tx.smsMessage.count({ where: { ...scope.where, status: { in: ['ACCEPTED', 'SENT', 'DELIVERED', 'FAILED', 'UNKNOWN'] }, actual_cost_kobo: null } });
    const refunded = await tx.smsMessage.aggregate({ where: { ...scope.where, refunded_at: { not: null } }, _sum: { retail_kobo: true }, _count: { _all: true } });
    return {
      statuses: grouped.map((entry) => ({ status: entry.status, count: entry._count._all, reservedKobo: entry._sum.retail_kobo ?? 0 })),
      refundedKobo: refunded._sum.retail_kobo ?? 0, uncostedMessages: uncosted,
      // No provider invoice/import exists yet: an estimated wholesale rate is
      // not an actual cost, so never publish an invented gross margin.
      actualGrossMarginKobo: null,
    };
  });
}

/** Estimate commitments from immutable campaign price snapshots, not invoices.
 * Only the SUPER_ADMIN route exposes this aggregate; actual margin is unknown. */
export async function smsFinancialEstimate() {
  return withTenantContext(smsPlatformContext, async (tx) => {
    const [row] = await tx.$queryRaw<Array<{ reserved: string; refunded: string; estimated_cost: string }>>`
      SELECT COALESCE(SUM(m.retail_kobo::numeric), 0)::text AS reserved,
             COALESCE(SUM(CASE WHEN m.refunded_at IS NOT NULL THEN m.retail_kobo::numeric ELSE 0 END), 0)::text AS refunded,
             COALESCE(SUM(CASE WHEN m.status <> 'REJECTED' THEN c.wholesale_kobo::numeric * c.segments ELSE 0 END), 0)::text AS estimated_cost
      FROM sms_messages m JOIN sms_campaigns c ON c.id = m.campaign_id`;
    const reserved = BigInt(row.reserved), refunded = BigInt(row.refunded), estimatedCost = BigInt(row.estimated_cost);
    const safe = (amount: bigint): number | null => amount <= BigInt(Number.MAX_SAFE_INTEGER) && amount >= -BigInt(Number.MAX_SAFE_INTEGER) ? Number(amount) : null;
    return {
      reservedKobo: safe(reserved), refundedKobo: safe(refunded), estimatedNetRetailKobo: safe(reserved - refunded),
      estimatedWholesaleCommitmentKobo: safe(estimatedCost), estimatedContributionKobo: safe(reserved - refunded - estimatedCost),
      actualGrossMarginKobo: null,
    };
  });
}

/** Refund an ambiguous/failed outcome only after a privileged operator verifies
 * with the provider that it was not billed. The confirmation is auditable. */
export async function refundSmsWithProviderEvidence(actorId: number, messageId: number, evidence: string, providerConfirmedUnbilled: boolean) {
  const reason = evidence.trim();
  if (!providerConfirmedUnbilled || reason.length < 20 || reason.length > 1000) {
    throw createError(400, 'SMS_REFUND_EVIDENCE_REQUIRED', 'Provider non-billing confirmation and a detailed evidence reference are required');
  }
  const message = await withTenantContext(smsPlatformContext, (tx) => tx.smsMessage.findUnique({ where: { id: messageId },
    select: { id: true, user_id: true, tenant_id: true } }));
  if (!message) throw createError(404, 'SMS_MESSAGE_NOT_FOUND', 'Message not found');
  const ctx: RequestContext = { tenantId: message.tenant_id, userId: message.user_id,
    platformRole: message.tenant_id === null ? 'SUPER_ADMIN' : null, tenantRole: null,
    serviceIdentity: 'sms.admin-refund', requestId: undefined };
  return withTenantContext(ctx, async (tx) => {
    const { refundSmsMessageInTx } = await import('./sms.service.js');
    const refunded = await refundSmsMessageInTx(tx, messageId, ['FAILED', 'UNKNOWN', 'ACCEPTED', 'SENT'], 'provider_unbilled_verified', true);
    if (refunded) {
      await tx.auditLog.create({ data: { tenant_id: message.tenant_id, user_id: actorId, role: 'SUPER_ADMIN',
        action_type: 'sms_refund_provider_evidence', entity_type: 'sms_message', entity_id: messageId,
        metadata: { evidence: reason, ownerUserId: message.user_id, providerConfirmedUnbilled: true } } });
    }
    return { refunded };
  });
}


export async function listSmsIssues(actorId: number) {
  const scope = await smsAdminScope(actorId);
  return withFreshTenantContext(scope.context, async (tx) => {
    const rows = await tx.smsMessage.findMany({ where: { ...scope.where, OR: [
      { status: { in: ['UNKNOWN', 'FAILED'] } },
      // A late accepted/delivered result after a refund needs renewed financial review.
      { refunded_at: { not: null }, status: { in: ['ACCEPTED', 'SENT', 'DELIVERED'] } },
    ] },
      select: { id: true, user_id: true, campaign_id: true, recipient: true, status: true, provider_request_id: true, provider_status: true, refunded_at: true, created_at: true },
      orderBy: { updated_at: 'desc' }, take: 100 });
    return rows.map(({ recipient, ...row }) => ({ ...row, recipient: `••••${recipient.slice(-4)}` }));
  });
}
