import crypto from 'node:crypto';
import { Prisma } from '@prisma/client';
import { withTenantContext, withTenantId, type RequestContext } from '../../config/database.js';
import { createError } from '../../middleware/errorHandler.js';
import { authIdentityContext } from '../auth.service.js';
import { encryptSecret, decryptSecret, secretsMasterKey } from '../secretsKeyManagement.service.js';
import { creditWalletInTx, debitWalletInTx } from '../wallet.service.js';
import {
  assertIdempotencyKey, calculateSmsSegments, normalizeNigerianMobile, normalizeRecipients,
  normalizeSenderName, selectPriceRule, type SmsMessageType,
} from './smsRules.js';

const MAX_RECIPIENTS = 500;
const DAILY_RECIPIENT_LIMIT = 5000;

async function customerContext(userId: number): Promise<RequestContext> {
  const identity = await withTenantContext(authIdentityContext(), (tx) => tx.user.findUnique({
    where: { id: userId }, select: { id: true, tenant_id: true, account_status: true },
  }));
  if (!identity || identity.account_status !== 'ACTIVE') throw createError(403, 'SMS_ACCOUNT_INACTIVE', 'An active account is required');
  return {
    tenantId: identity.tenant_id, userId, platformRole: identity.tenant_id === null ? 'SUPER_ADMIN' : null,
    tenantRole: null, serviceIdentity: 'sms.customer', requestId: undefined,
  };
}

function assertSmsEnabled(): void {
  if (process.env.WMPC_SMS_ENABLED !== 'true') {
    throw createError(503, 'SMS_SERVICE_DISABLED', 'SMS sending is not enabled. No message has been submitted or charged.');
  }
}

export interface CampaignInput {
  senderId: number; body: string; recipients: string[]; messageType: SmsMessageType; scheduledAt?: string;
}
interface NormalizedCampaign extends CampaignInput {
  recipients: string[]; duplicates: number; scheduleKey: string | null;
  segmentsInfo: ReturnType<typeof calculateSmsSegments>;
}

function normalizeCampaign(input: CampaignInput): NormalizedCampaign {
  if (!Number.isInteger(input.senderId) || input.senderId <= 0 || !['TRANSACTIONAL', 'PROMOTIONAL', 'OTP'].includes(input.messageType)) {
    throw createError(400, 'SMS_INVALID_REQUEST', 'A valid sender and message type are required');
  }
  const segmentsInfo = calculateSmsSegments(input.body);
  const { recipients, duplicates } = normalizeRecipients(input.recipients, MAX_RECIPIENTS);
  let scheduleKey: string | null = null;
  if (input.scheduledAt) {
    const date = new Date(input.scheduledAt);
    if (!Number.isFinite(date.getTime())) {
      throw createError(400, 'SMS_INVALID_SCHEDULE', 'Schedule must be a valid date');
    }
    scheduleKey = date.toISOString();
  }
  return { ...input, recipients, duplicates, scheduleKey, segmentsInfo };
}

function requestHash(input: NormalizedCampaign): string {
  return crypto.createHash('sha256').update(JSON.stringify({
    senderId: input.senderId, body: input.body, recipients: input.recipients,
    messageType: input.messageType, scheduledAt: input.scheduleKey,
  })).digest('hex');
}

function monthStart(now: Date): Date { return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)); }
function dayStart(now: Date): Date { return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())); }

async function quoteInTx(tx: Prisma.TransactionClient, userId: number, input: NormalizedCampaign, now: Date) {
  // email_verified is automatically set for password sign-ups; it is not
  // proof of ownership. Explicit operator review is the SMS access gate.
  const account = await tx.smsAccount.findUnique({ where: { user_id: userId }, select: { status: true } });
  if (account?.status !== 'APPROVED') throw createError(403, 'SMS_ACCOUNT_APPROVAL_REQUIRED', 'Request SMS access and wait for operator approval before sending');
  const provider = await tx.smsProviderConfig.findFirst({ where: { code: 'EUDOR', is_enabled: true } });
  if (!provider || !provider.secret_key_ref || !provider.agreement_reference) {
    throw createError(503, 'SMS_PROVIDER_NOT_CONFIGURED', 'SMS provider is not enabled');
  }
  const sender = await tx.smsSenderId.findFirst({ where: { id: input.senderId, user_id: userId, status: 'APPROVED' } });
  if (!sender) throw createError(403, 'SMS_SENDER_NOT_APPROVED', 'Choose a sender ID approved for your account');
  const [usage, rules] = await Promise.all([
    tx.smsCampaign.aggregate({ where: { user_id: userId, created_at: { gte: monthStart(now) } }, _sum: { billable_segments: true } }),
    tx.smsPriceRule.findMany({ where: { provider_id: provider.id, message_type: input.messageType, is_active: true,
      OR: [{ user_id: null }, { user_id: userId }] } }),
  ]);
  const price = selectPriceRule(rules, userId, usage._sum.billable_segments ?? 0);
  if (!price) throw createError(503, 'SMS_PRICE_NOT_CONFIGURED', 'No retail price is configured for this message type');
  const billableSegments = input.segmentsInfo.segments * input.recipients.length;
  const totalKobo = billableSegments * price.retail_kobo;
  if (!Number.isSafeInteger(totalKobo) || totalKobo <= 0 || totalKobo > 2_000_000_000) {
    throw createError(400, 'SMS_CAMPAIGN_TOO_LARGE', 'Campaign charge is outside supported limits');
  }
  let consentMissing = 0;
  if (input.messageType === 'PROMOTIONAL') {
    const contacts = await tx.smsContact.count({ where: { user_id: userId, phone: { in: input.recipients }, consent_at: { not: null }, opted_out_at: null } });
    consentMissing = input.recipients.length - contacts;
  }
  return { provider, sender, price, billableSegments, totalKobo, consentMissing };
}

function quoteView(input: NormalizedCampaign, quote: Awaited<ReturnType<typeof quoteInTx>>) {
  return {
    recipientCount: input.recipients.length, duplicatesRemoved: input.duplicates,
    encoding: input.segmentsInfo.encoding, characterUnits: input.segmentsInfo.units,
    segmentsPerRecipient: input.segmentsInfo.segments, billableSegments: quote.billableSegments,
    pricePerSegmentKobo: quote.price.retail_kobo, estimatedTotalKobo: quote.totalKobo,
    currency: 'NGN', missingPromotionalConsent: quote.consentMissing,
    restrictions: input.messageType === 'PROMOTIONAL'
      ? ['Recorded opt-in is required for each recipient.', 'Promotional messages are dispatched between 08:00 and 20:00 WAT.', 'DND restrictions apply.']
      : ['Delivery is not guaranteed; provider acceptance is not delivery.'],
  };
}

function assertSchedule(input: NormalizedCampaign, now: Date): void {
  if (input.scheduleKey && (new Date(input.scheduleKey).getTime() < now.getTime() - 30000 || new Date(input.scheduleKey).getTime() > now.getTime() + 30 * 86400000)) {
    throw createError(400, 'SMS_INVALID_SCHEDULE', 'Schedule must be in the future and no more than 30 days away');
  }
}

export async function quoteSmsCampaign(userId: number, payload: CampaignInput) {
  const input = normalizeCampaign(payload);
  const now = new Date();
  assertSchedule(input, now);
  const ctx = await customerContext(userId);
  return withTenantContext(ctx, async (tx) => quoteView(input, await quoteInTx(tx, userId, input, now)));
}

function reference(): string { return `W${crypto.randomBytes(7).toString('hex').toUpperCase()}`; }

export async function submitSmsCampaign(userId: number, payload: CampaignInput, idempotencyKey: string, expectedTotalKobo: number) {
  const key = assertIdempotencyKey(idempotencyKey);
  const input = normalizeCampaign(payload);
  const hash = requestHash(input);
  const ctx = await customerContext(userId);
  return withTenantContext(ctx, async (tx) => {
    // Serialize all reservations per user, including concurrent retries and
    // daily-quota checks, before reading an idempotency record or price tier.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(${734522}::int, ${userId}::int)`;
    const existing = await tx.smsCampaign.findUnique({ where: { user_id_idempotency_key: { user_id: userId, idempotency_key: key } } });
    if (existing) {
      if (existing.request_hash !== hash) throw createError(409, 'SMS_IDEMPOTENCY_CONFLICT', 'Idempotency-Key was already used for a different campaign');
      // The campaign may now be cancelled, rejected or delivered. Do not
      // guess its current state from the existence of an idempotency record.
      return { id: existing.id, replayed: true, totalKobo: existing.total_kobo, status: 'EXISTING' };
    }
    assertSmsEnabled();
    const now = new Date();
    assertSchedule(input, now);
    const quote = await quoteInTx(tx, userId, input, now);
    if (quote.consentMissing > 0) throw createError(400, 'SMS_CONSENT_REQUIRED', `Recorded promotional consent is missing for ${quote.consentMissing} recipient(s)`);
    if (!Number.isInteger(expectedTotalKobo) || expectedTotalKobo !== quote.totalKobo) {
      throw createError(409, 'SMS_PRICE_CHANGED', 'Quote is missing or has changed. Refresh the campaign estimate before sending.');
    }
    const today = await tx.smsCampaign.aggregate({ where: { user_id: userId, created_at: { gte: dayStart(now) } }, _sum: { recipient_count: true } });
    if ((today._sum.recipient_count ?? 0) + input.recipients.length > DAILY_RECIPIENT_LIMIT) {
      throw createError(429, 'SMS_DAILY_QUOTA_EXCEEDED', 'Daily SMS recipient quota exceeded');
    }
    const wallet = await tx.wallet.findUnique({ where: { user_id: userId }, select: { id: true, currency: true } });
    if (!wallet || wallet.currency !== 'NGN') throw createError(409, 'SMS_NGN_WALLET_REQUIRED', 'A funded NGN wallet is required');
    // Lock first: the shared debit helper reads frozen_balance before its
    // conditional update; row locking prevents a concurrent freeze changing it.
    await tx.$queryRaw`SELECT id FROM wallets WHERE id = ${wallet.id} FOR UPDATE`;
    const campaign = await tx.smsCampaign.create({ data: withTenantId({
      user_id: userId, sender_id: quote.sender.id, provider_id: quote.provider.id,
      idempotency_key: key, request_hash: hash, encrypted_body: encryptSecret(input.body, secretsMasterKey()),
      message_type: input.messageType, encoding: input.segmentsInfo.encoding, segments: input.segmentsInfo.segments,
      recipient_count: input.recipients.length, billable_segments: quote.billableSegments,
      retail_kobo: quote.price.retail_kobo, wholesale_kobo: quote.price.wholesale_kobo, total_kobo: quote.totalKobo,
      price_rule_id: quote.price.id, scheduled_at: input.scheduleKey ? new Date(input.scheduleKey) : now,
    }) });
    await debitWalletInTx(tx, wallet.id, quote.totalKobo / 100, `SMS-CAMPAIGN-${campaign.id}`, {
      category: 'PURCHASE', description: `SMS campaign #${campaign.id} reservation`,
      relatedEntity: 'sms_campaign', relatedEntityId: campaign.id,
      metadata: { contra: 'sms_campaign_reservation', recipientCount: input.recipients.length, segments: quote.billableSegments },
    });
    await tx.smsMessage.createMany({ data: input.recipients.map((recipient) => withTenantId({
      user_id: userId, campaign_id: campaign.id, recipient, retail_kobo: input.segmentsInfo.segments * quote.price.retail_kobo,
      provider_reference: reference(),
    })) });
    await tx.auditLog.create({ data: withTenantId({ user_id: userId, role: 'SMS_CUSTOMER', action_type: 'sms_campaign_reserved',
      entity_type: 'sms_campaign', entity_id: campaign.id,
      metadata: { recipientCount: input.recipients.length, totalKobo: quote.totalKobo, messageType: input.messageType } }) });
    return { id: campaign.id, replayed: false, totalKobo: campaign.total_kobo, status: 'QUEUED' };
  });
}

/** Recover a committed reservation without re-quoting or resubmitting it.
 * This is owner-scoped and waits for any in-progress reservation for this user.
 * A negative lookup is not proof that an earlier request cannot still arrive. */
export async function lookupSmsCampaign(userId: number, idempotencyKey: string) {
  const key = assertIdempotencyKey(idempotencyKey);
  const ctx = await customerContext(userId);
  return withTenantContext(ctx, async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(${734522}::int, ${userId}::int)`;
    const campaign = await tx.smsCampaign.findUnique({
      where: { user_id_idempotency_key: { user_id: userId, idempotency_key: key } },
      select: { id: true, total_kobo: true, created_at: true },
    });
    return campaign
      ? { found: true as const, id: campaign.id, totalKobo: campaign.total_kobo, createdAt: campaign.created_at }
      : { found: false as const };
  });
}

export async function listSmsCampaigns(userId: number) {
  const ctx = await customerContext(userId);
  return withTenantContext(ctx, async (tx) => {
    const rows = await tx.smsCampaign.findMany({ where: { user_id: userId }, orderBy: { id: 'desc' }, take: 50,
      select: { id: true, message_type: true, encoding: true, segments: true, recipient_count: true, billable_segments: true,
        total_kobo: true, scheduled_at: true, created_at: true, sender: { select: { name: true } },
        messages: { select: { status: true, refunded_at: true } } } });
    return rows.map(({ messages, ...row }) => ({ ...row, statuses: messages.reduce<Record<string, number>>((counts, item) => {
      counts[item.status] = (counts[item.status] ?? 0) + 1; return counts;
    }, {}), refundedCount: messages.filter((message) => message.refunded_at !== null).length }));
  });
}

export async function getSmsCampaign(userId: number, id: number) {
  const ctx = await customerContext(userId);
  return withTenantContext(ctx, async (tx) => {
    const campaign = await tx.smsCampaign.findFirst({ where: { id, user_id: userId }, include: {
      sender: { select: { name: true } },
      messages: { select: { id: true, recipient: true, status: true, retail_kobo: true, refunded_at: true, created_at: true, updated_at: true }, orderBy: { id: 'asc' } },
    } });
    if (!campaign) throw createError(404, 'SMS_CAMPAIGN_NOT_FOUND', 'Campaign not found');
    // Never expose provider references, cost estimates, credentials or ciphertext.
    return { id: campaign.id, messageType: campaign.message_type, body: decryptSecret(campaign.encrypted_body, secretsMasterKey()),
      encoding: campaign.encoding, segments: campaign.segments, recipientCount: campaign.recipient_count,
      billableSegments: campaign.billable_segments, totalKobo: campaign.total_kobo, sender: campaign.sender.name,
      scheduledAt: campaign.scheduled_at, createdAt: campaign.created_at, messages: campaign.messages };
  });
}

export async function listSmsSenders(userId: number) {
  const ctx = await customerContext(userId);
  return withTenantContext(ctx, (tx) => tx.smsSenderId.findMany({ where: { user_id: userId },
    select: { id: true, name: true, status: true, created_at: true }, orderBy: { created_at: 'desc' } }));
}
/** An SMS access request is separate from WMPC login and does not itself approve a user. */
export async function getSmsAccount(userId: number) {
  const ctx = await customerContext(userId);
  return withTenantContext(ctx, async (tx) => {
    const account = await tx.smsAccount.findUnique({ where: { user_id: userId }, select: { status: true, created_at: true, reviewed_at: true } });
    return account ?? { status: 'NOT_REQUESTED', created_at: null, reviewed_at: null };
  });
}

export async function requestSmsAccount(userId: number) {
  const ctx = await customerContext(userId);
  return withTenantContext(ctx, async (tx) => {
    const account = await tx.smsAccount.upsert({
      where: { user_id: userId }, update: {}, create: withTenantId({ user_id: userId }),
      select: { status: true, created_at: true, reviewed_at: true },
    });
    return account;
  });
}

export async function requestSmsSender(userId: number, name: string) {
  const normalized = normalizeSenderName(name);
  const ctx = await customerContext(userId);
  return withTenantContext(ctx, (tx) => tx.smsSenderId.upsert({ where: { user_id_name: { user_id: userId, name: normalized } },
    update: {}, create: withTenantId({ user_id: userId, name: normalized }),
    select: { id: true, name: true, status: true, created_at: true } }));
}

export async function listSmsContacts(userId: number) {
  const ctx = await customerContext(userId);
  return withTenantContext(ctx, (tx) => tx.smsContact.findMany({ where: { user_id: userId }, orderBy: { updated_at: 'desc' }, take: 500,
    select: { id: true, phone: true, display_name: true, consent_source: true, consent_at: true, opted_out_at: true } }));
}

export async function saveSmsContacts(userId: number, contacts: Array<{ phone: string; name?: string; consentSource?: string }>) {
  if (!Array.isArray(contacts) || contacts.length === 0 || contacts.length > MAX_RECIPIENTS) throw createError(400, 'SMS_CONTACT_LIMIT', `Provide 1–${MAX_RECIPIENTS} contacts`);
  const normalized = contacts.map((contact) => ({
    phone: normalizeNigerianMobile(contact.phone), name: contact.name?.trim().slice(0, 120) || null,
    source: contact.consentSource?.trim().slice(0, 500) || null,
  }));
  if (normalized.some((contact) => contact.source && contact.source.length < 10)) throw createError(400, 'SMS_CONSENT_EVIDENCE_REQUIRED', 'Consent source must be at least 10 characters');
  const ctx = await customerContext(userId);
  return withTenantContext(ctx, async (tx) => {
    // Serialize opt-outs and imports for this user. A concurrent import must
    // never clear an opt-out that committed while it was being processed.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(${734523}::int, ${userId}::int)`;
    // Consolidate repeated numbers using the same semantics as sequential
    // imports: the last name wins, while the latest supplied consent persists.
    const byPhone = new Map<string, { phone: string; name: string | null; source: string | null }>();
    for (const contact of normalized) {
      const previous = byPhone.get(contact.phone);
      byPhone.set(contact.phone, { ...contact, source: contact.source ?? previous?.source ?? null });
    }
    const unique = [...byPhone.values()];
    const withConsent = unique.filter((contact) => contact.source).map((contact) => contact.phone);
    if (withConsent.length > 0 && await tx.smsContact.findFirst({ where: {
      user_id: userId, phone: { in: withConsent }, opted_out_at: { not: null },
    }, select: { id: true } })) {
      throw createError(409, 'SMS_OPT_OUT_LOCKED', 'An opted-out contact cannot be re-subscribed through an import');
    }
    const now = new Date();
    const values = unique.map((contact) => Prisma.sql`(${ctx.tenantId}, ${userId}, ${contact.phone}, ${contact.name},
      ${contact.source}, ${contact.source ? now : null}, ${now}, ${now})`);
    // One parameterized statement avoids hundreds of DB round trips inside
    // the 15-second transaction. The advisory lock protects opt-outs/imports.
    await tx.$executeRaw`
      INSERT INTO sms_contacts (tenant_id, user_id, phone, display_name, consent_source, consent_at, created_at, updated_at)
      VALUES ${Prisma.join(values)}
      ON CONFLICT (user_id, phone) DO UPDATE SET
        display_name = EXCLUDED.display_name,
        consent_source = COALESCE(EXCLUDED.consent_source, sms_contacts.consent_source),
        consent_at = CASE WHEN EXCLUDED.consent_source IS NOT NULL THEN EXCLUDED.consent_at ELSE sms_contacts.consent_at END,
        opted_out_at = CASE WHEN EXCLUDED.consent_source IS NOT NULL THEN NULL ELSE sms_contacts.opted_out_at END,
        updated_at = EXCLUDED.updated_at`;
    await tx.auditLog.create({ data: withTenantId({ user_id: userId, role: 'SMS_CUSTOMER', action_type: 'sms_contacts_updated',
      entity_type: 'sms_contact', metadata: { count: normalized.length, uniqueCount: unique.length } }) });
    return { processed: normalized.length };
  });
}

export async function optOutSmsContact(userId: number, phone: string) {
  const normalized = normalizeNigerianMobile(phone);
  const ctx = await customerContext(userId);
  return withTenantContext(ctx, async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(${734523}::int, ${userId}::int)`;
    const contact = await tx.smsContact.upsert({ where: { user_id_phone: { user_id: userId, phone: normalized } },
      create: withTenantId({ user_id: userId, phone: normalized, opted_out_at: new Date() }),
      update: { opted_out_at: new Date(), consent_at: null } });
    await tx.auditLog.create({ data: withTenantId({ user_id: userId, role: 'SMS_CUSTOMER', action_type: 'sms_contact_opted_out', entity_type: 'sms_contact', entity_id: contact.id }) });
    return { optedOut: true };
  });
}

/** Idempotent state claim + compensating credit inside the same wallet tx. */
export async function refundSmsMessageInTx(tx: Prisma.TransactionClient, messageId: number, eligibleStatuses: string[], reason: string, preserveDeliveryStatus = false): Promise<boolean> {
  const msg = await tx.smsMessage.findUnique({ where: { id: messageId } });
  if (!msg || msg.refunded_at || !eligibleStatuses.includes(msg.status)) return false;
  const claim = await tx.smsMessage.updateMany({ where: { id: msg.id, status: msg.status, refunded_at: null },
    data: { ...(preserveDeliveryStatus ? {} : { status: 'REJECTED', provider_status: reason.slice(0, 100) }), refunded_at: new Date() } });
  if (!claim.count) return false;
  const wallet = await tx.wallet.findUnique({ where: { user_id: msg.user_id } });
  if (!wallet) throw createError(500, 'SMS_WALLET_MISSING', 'The original SMS wallet is missing');
  await creditWalletInTx(tx, wallet.id, msg.retail_kobo / 100, `SMS-REFUND-${msg.id}`, {
    category: 'REFUND', description: `SMS message #${msg.id} refund`, relatedEntity: 'sms_message', relatedEntityId: msg.id,
    metadata: { contra: 'sms_campaign_reservation', reason },
  });
  return true;
}

export async function cancelQueuedSmsCampaign(userId: number, id: number) {
  const ctx = await customerContext(userId);
  return withTenantContext(ctx, async (tx) => {
    const campaign = await tx.smsCampaign.findFirst({ where: { id, user_id: userId }, select: { id: true } });
    if (!campaign) throw createError(404, 'SMS_CAMPAIGN_NOT_FOUND', 'Campaign not found');
    const queued = await tx.smsMessage.findMany({ where: { campaign_id: id, user_id: userId, status: 'QUEUED' }, select: { id: true } });
    let refunded = 0;
    for (const item of queued) if (await refundSmsMessageInTx(tx, item.id, ['QUEUED'], 'customer_cancelled_before_submission')) refunded += 1;
    return { cancelled: refunded, note: 'Only messages not yet claimed for submission were cancelled.' };
  });
}

export async function listSmsTransactions(userId: number) {
  const ctx = await customerContext(userId);
  return withTenantContext(ctx, async (tx) => {
    const wallet = await tx.wallet.findUnique({ where: { user_id: userId }, select: { id: true } });
    if (!wallet) return [];
    return tx.walletLedger.findMany({ where: { wallet_id: wallet.id, related_entity: { in: ['sms_campaign', 'sms_message'] } },
      orderBy: { created_at: 'desc' }, take: 100,
      select: { id: true, type: true, amount: true, reference: true, description: true, created_at: true, related_entity: true, related_entity_id: true } });
  });
}


export async function getSmsBalance(userId: number) {
  const ctx = await customerContext(userId);
  return withTenantContext(ctx, async (tx) => {
    const wallet = await tx.wallet.findUnique({ where: { user_id: userId }, select: { balance: true, frozen_balance: true, currency: true, is_frozen: true } });
    if (!wallet) return { currency: 'NGN', balance: 0, availableBalance: 0, isFrozen: false };
    return { currency: wallet.currency, balance: Number(wallet.balance),
      availableBalance: Math.max(0, Number(wallet.balance) - Number(wallet.frozen_balance)), isFrozen: wallet.is_frozen };
  });
}

export async function getSmsMessage(userId: number, id: number) {
  const ctx = await customerContext(userId);
  return withTenantContext(ctx, async (tx) => {
    const row = await tx.smsMessage.findFirst({ where: { id, user_id: userId },
      select: { id: true, campaign_id: true, recipient: true, status: true, retail_kobo: true, refunded_at: true, created_at: true, updated_at: true } });
    if (!row) throw createError(404, 'SMS_MESSAGE_NOT_FOUND', 'Message not found');
    return row;
  });
}
