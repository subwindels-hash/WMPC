import { withTenantContext, type RequestContext } from '../../config/database.js';
import { decryptSecret, secretsMasterKey } from '../secretsKeyManagement.service.js';
import { EudorSmsGateway, type SmsGateway } from './gateway.js';
import { getSmsGatewayCredentials, smsPlatformContext } from './smsAdmin.service.js';
import { refundSmsMessageInTx } from './sms.service.js';
import { canApplyPolledStatus, isPromotionalWindow, type SmsMessageType } from './smsRules.js';

const STALE_CLAIM_MS = 5 * 60 * 1000;
const POLL_INTERVAL_MS = 60 * 1000;
const CIRCUIT_OPEN_MS = 5 * 60 * 1000;
let circuitUntil = 0;

function workerContext(tenantId: number | null, userId: number): RequestContext {
  return { tenantId, userId, platformRole: tenantId === null ? 'SUPER_ADMIN' : null,
    tenantRole: null, serviceIdentity: 'sms.worker', requestId: undefined };
}

/** Claim once, serialized against consent changes and eligibility reviews. */
async function claimForSubmission(id: number, tenantId: number | null, userId: number, clock: () => Date) {
  return withTenantContext(workerContext(tenantId, userId), async (tx) => {
    const msg = await tx.smsMessage.findFirst({ where: { id, user_id: userId, status: 'QUEUED' },
      include: { campaign: { select: { id: true, scheduled_at: true, message_type: true, encoding: true,
        encrypted_body: true, sender_id: true, provider_id: true } } } });
    if (!msg) return null;
    const initialTime = clock();
    if (msg.campaign.scheduled_at > initialTime ||
        (msg.campaign.message_type === 'PROMOTIONAL' && !isPromotionalWindow(initialTime))) return null;
    if (msg.campaign.message_type === 'PROMOTIONAL') {
      // Opt-outs and imports take the same account lock before changing consent.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(${734523}::int, ${userId}::int)`;
    }
    // A revocation that commits before this claim must be observed. An update
    // starting after these shared locks waits until the claim has committed.
    await tx.$queryRaw`SELECT id FROM users WHERE id = ${userId} FOR SHARE`;
    await tx.$queryRaw`SELECT id FROM sms_accounts WHERE user_id = ${userId} FOR SHARE`;
    await tx.$queryRaw`SELECT id FROM sms_sender_ids WHERE id = ${msg.campaign.sender_id} FOR SHARE`;
    await tx.$queryRaw`SELECT id FROM sms_provider_configs WHERE id = ${msg.campaign.provider_id} FOR SHARE`;
    const [user, account, sender, provider] = await Promise.all([
      tx.user.findUnique({ where: { id: userId }, select: { account_status: true } }),
      tx.smsAccount.findUnique({ where: { user_id: userId }, select: { status: true } }),
      tx.smsSenderId.findFirst({ where: { id: msg.campaign.sender_id, user_id: userId }, select: { status: true, name: true } }),
      tx.smsProviderConfig.findUnique({ where: { id: msg.campaign.provider_id }, select: { is_enabled: true } }),
    ]);
    if (!provider?.is_enabled) return null;
    let reason: string | null = null;
    if (!user || user.account_status !== 'ACTIVE') reason = 'account_ineligible_before_submission';
    else if (account?.status !== 'APPROVED') reason = 'sms_account_ineligible_before_submission';
    else if (sender?.status !== 'APPROVED') reason = 'sender_ineligible_before_submission';
    else if (msg.campaign.message_type === 'PROMOTIONAL') {
      const contact = await tx.smsContact.findUnique({ where: { user_id_phone: { user_id: userId, phone: msg.recipient } } });
      if (!contact?.consent_at || contact.opted_out_at) reason = 'consent_revoked_before_submission';
    }
    if (reason) {
      await refundSmsMessageInTx(tx, msg.id, ['QUEUED'], reason);
      return null;
    }
    const claimedAt = clock();
    if (msg.campaign.message_type === 'PROMOTIONAL' && !isPromotionalWindow(claimedAt)) return null;
    // Decrypt before claiming; a broken key leaves the message safely queued.
    const body = decryptSecret(msg.campaign.encrypted_body, secretsMasterKey());
    const claimed = await tx.smsMessage.updateMany({ where: { id, user_id: userId, status: 'QUEUED' },
      data: { status: 'SENDING', claimed_at: claimedAt } });
    if (claimed.count !== 1 || !sender) return null;
    return { id: msg.id, recipient: msg.recipient, reference: msg.provider_reference,
      sender: sender.name, body, messageType: msg.campaign.message_type as SmsMessageType,
      unicode: msg.campaign.encoding === 'UCS-2', claimedAt };
  });
}

/** Safe only before any provider I/O. A compare-and-set prevents an uncertain
 * or concurrently reconciled claim from being put back on the queue. */
async function releaseUnsentClaim(id: number, tenantId: number | null, userId: number, claimedAt: Date) {
  return withTenantContext(workerContext(tenantId, userId), (tx) => tx.smsMessage.updateMany({
    where: { id, user_id: userId, status: 'SENDING', claimed_at: claimedAt, provider_request_id: null, refunded_at: null },
    data: { status: 'QUEUED', claimed_at: null },
  }));
}

async function recordSubmitResult(messageId: number, tenantId: number | null, userId: number, result: Awaited<ReturnType<SmsGateway['submit']>>) {
  return withTenantContext(workerContext(tenantId, userId), async (tx) => {
    if (result.outcome === 'REJECTED') {
      const refunded = await refundSmsMessageInTx(tx, messageId, ['SENDING', 'UNKNOWN'], 'provider_invalid_recipient');
      // A manually refunded UNKNOWN may later receive an authoritative result.
      if (!refunded) await tx.smsMessage.updateMany({ where: { id: messageId, user_id: userId, status: { in: ['SENDING', 'UNKNOWN'] }, refunded_at: { not: null } },
        data: { status: 'REJECTED', provider_status: 'provider_invalid_recipient' } });
      return;
    }
    await tx.smsMessage.updateMany({ where: { id: messageId, user_id: userId, status: { in: ['SENDING', 'UNKNOWN'] } },
      data: { status: result.outcome, provider_request_id: result.requestId ?? null, provider_status: result.reason ?? null } });
  });
}

/** A late authenticated poll cannot regress a terminal state or trigger a refund. */
export async function applyPolledSmsStatus(messageId: number, tenantId: number | null, userId: number, next: 'ACCEPTED' | 'SENT' | 'DELIVERED' | 'FAILED') {
  return withTenantContext(workerContext(tenantId, userId), async (tx) => {
    const row = await tx.smsMessage.findFirst({ where: { id: messageId, user_id: userId }, select: { status: true } });
    if (!row || !canApplyPolledStatus(row.status, next)) return false;
    const updated = await tx.smsMessage.updateMany({ where: { id: messageId, user_id: userId, status: row.status },
      data: { status: next, provider_status: next.toLowerCase() } });
    return updated.count === 1;
  });
}

async function makeGateway(providerId: number, purpose: 'submission' | 'reconciliation' = 'submission'): Promise<SmsGateway | null> {
  const config = await getSmsGatewayCredentials(providerId, purpose);
  if (!config) return null;
  try { return new EudorSmsGateway(config); } catch { return null; }
}

/**
 * PostgreSQL is the durable queue. All sends are claimed before I/O, and a
 * crashed or uncertain send is marked UNKNOWN rather than resubmitted.
 * A single uncertain result opens a local circuit and stops this batch.
 */
export async function runSmsWorkerPass(options: { limit?: number; now?: Date; gatewayFactory?: (providerId: number, purpose: 'submission' | 'reconciliation') => Promise<SmsGateway | null> } = {}) {
  const clock = options.now ? () => options.now! : () => new Date();
  const now = clock();
  const limit = Number.isFinite(options.limit) ? Math.min(50, Math.max(1, Math.trunc(options.limit!))) : 10;
  const gatewayFactory = options.gatewayFactory ?? makeGateway;
  const staleBefore = new Date(now.getTime() - STALE_CLAIM_MS);
  const stale = await withTenantContext(smsPlatformContext, (tx) => tx.smsMessage.updateMany({
    where: { status: 'SENDING', claimed_at: { lt: staleBefore } },
    data: { status: 'UNKNOWN', provider_status: 'worker_interrupted_outcome_unknown' },
  }));
  const pollBefore = new Date(now.getTime() - POLL_INTERVAL_MS);
  const due = await withTenantContext(smsPlatformContext, (tx) => tx.smsMessage.findMany({
    where: { status: { in: ['ACCEPTED', 'SENT', 'UNKNOWN'] }, provider_request_id: { not: null },
      OR: [{ last_polled_at: null }, { last_polled_at: { lt: pollBefore } }] },
    select: { id: true, tenant_id: true, user_id: true, recipient: true, provider_request_id: true,
      campaign: { select: { provider_id: true } } },
    orderBy: [{ last_polled_at: { sort: 'asc', nulls: 'first' } }, { id: 'asc' }], take: limit,
  }));
  let polled = 0;
  for (const row of due) {
    if (!row.provider_request_id) continue;
    // Record the attempt even if credentials are unavailable. Otherwise the
    // first unpollable records can permanently starve the rest of the queue.
    const claim = await withTenantContext(workerContext(row.tenant_id, row.user_id), (tx) => tx.smsMessage.updateMany({
      where: { id: row.id, user_id: row.user_id, status: { in: ['ACCEPTED', 'SENT', 'UNKNOWN'] },
        OR: [{ last_polled_at: null }, { last_polled_at: { lt: pollBefore } }] },
      data: { last_polled_at: clock() },
    }));
    if (!claim.count) continue;
    let gateway: SmsGateway | null;
    try { gateway = await gatewayFactory(row.campaign.provider_id, 'reconciliation'); } catch { continue; }
    if (!gateway) continue;
    let outcome: Awaited<ReturnType<SmsGateway['status']>>;
    try { outcome = await gateway.status(row.provider_request_id, row.recipient); } catch { continue; }
    if (outcome && ['ACCEPTED', 'SENT', 'DELIVERED', 'FAILED'].includes(outcome)) {
      await applyPolledSmsStatus(row.id, row.tenant_id, row.user_id, outcome as 'ACCEPTED' | 'SENT' | 'DELIVERED' | 'FAILED');
    }
    polled += 1;
  }
  if (process.env.WMPC_SMS_ENABLED !== 'true' || Date.now() < circuitUntil) return { submitted: 0, polled, unknown: 0, stale: stale.count };
  const scanTime = clock();
  const candidates = await withTenantContext(smsPlatformContext, (tx) => tx.smsMessage.findMany({
    where: { status: 'QUEUED', campaign: { scheduled_at: { lte: scanTime }, provider: { is_enabled: true },
      ...(isPromotionalWindow(scanTime) ? {} : { message_type: { not: 'PROMOTIONAL' } }) } },
    select: { id: true, tenant_id: true, user_id: true, campaign: { select: { provider_id: true } } },
    orderBy: { id: 'asc' }, take: limit,
  }));
  let submitted = 0;
  let unknown = 0;
  for (const row of candidates) {
    let gateway: SmsGateway | null;
    try { gateway = await gatewayFactory(row.campaign.provider_id, 'submission'); } catch { continue; }
    if (!gateway) continue; // Leave safely queued; no provider call or debit again.
    const claim = await claimForSubmission(row.id, row.tenant_id, row.user_id, clock);
    if (!claim) continue;
    const { claimedAt, ...request } = claim;
    if (process.env.WMPC_SMS_ENABLED !== 'true' ||
        (request.messageType === 'PROMOTIONAL' && !isPromotionalWindow(clock()))) {
      await releaseUnsentClaim(row.id, row.tenant_id, row.user_id, claimedAt);
      continue;
    }
    let result: Awaited<ReturnType<SmsGateway['submit']>>;
    try { result = await gateway.submit(request); }
    catch { result = { outcome: 'UNKNOWN', reason: 'transport_outcome_unknown' }; }
    await recordSubmitResult(row.id, row.tenant_id, row.user_id, result);
    submitted += 1;
    if (result.outcome === 'UNKNOWN') {
      unknown += 1;
      circuitUntil = Date.now() + CIRCUIT_OPEN_MS;
      break;
    }
  }
  return { submitted, polled, unknown, stale: stale.count };
}
