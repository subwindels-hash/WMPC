import { expect, vi } from 'vitest';
import crypto from 'node:crypto';
import { applyProviderWebhookResult, confirmGatewayServicePayment, createGatewayServiceCheckout, getPurchaseQuote, listMyOrders, pollOrderStatus,
  purchaseService, resumeGatewayServiceAfterWalletCredit, resumeMyGatewayService, runServiceReconciliationSweep } from '../src/services/nigerianService.service.js';
import { describeDb, itDb, beforeAllDb, afterAllDb, TEST_SUPER_CONTEXT } from './dbGate.js';
import { withTenantContext } from '../src/config/database.js';
import { createSmsPriceRule, getSmsGatewayCredentials, getSmsProviderConfig, listSmsIssues, refundSmsWithProviderEvidence, reviewSender, reviewSmsAccount, saveSmsProviderConfig, smsFinancialEstimate } from '../src/services/sms/smsAdmin.service.js';
import { cancelQueuedSmsCampaign, getSmsAccount, getSmsBalance, getSmsCampaign, listSmsCampaigns, lookupSmsCampaign, optOutSmsContact, quoteSmsCampaign, requestSmsAccount, requestSmsSender,
  saveSmsContacts, submitSmsCampaign } from '../src/services/sms/sms.service.js';
import { applyPolledSmsStatus, runSmsWorkerPass } from '../src/services/sms/smsWorker.service.js';
import type { SmsGateway } from '../src/services/sms/gateway.js';

// Real PostgreSQL/forced RLS, with a test-only injected HTTP gateway. No live SMS.
const CUSTOMER = 875101;
const OTHER = 875102;
const ADMIN = 875103;
const SAME_TENANT = 875104;
const AGREEMENT = 'vitest-sms-agreement';
let senderId = 0;
let promoSenderId = 0;
let providerId = 0;
let ownsFixtures = false;
const original = { enabled: process.env.WMPC_SMS_ENABLED, hosts: process.env.SMS_EUDOR_ALLOWED_HOSTS };

async function cleanup() {
  await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    await tx.nigerianServiceOrder.deleteMany({ where: { user_id: { in: [CUSTOMER, OTHER, SAME_TENANT] } } });
    await tx.paymentIntent.deleteMany({ where: { intent_key: { startsWith: 'SMS-LEGACY-TEST-' } } });
    await tx.smsMessage.deleteMany({ where: { user_id: { in: [CUSTOMER, OTHER, SAME_TENANT] } } });
    await tx.smsCampaign.deleteMany({ where: { user_id: { in: [CUSTOMER, OTHER, SAME_TENANT] } } });
    await tx.smsContact.deleteMany({ where: { user_id: { in: [CUSTOMER, OTHER, SAME_TENANT] } } });
    await tx.smsAccount.deleteMany({ where: { user_id: { in: [CUSTOMER, OTHER, ADMIN, SAME_TENANT] } } });
    await tx.smsSenderId.deleteMany({ where: { user_id: { in: [CUSTOMER, OTHER, ADMIN, SAME_TENANT] } } });
    await tx.walletLedger.deleteMany({ where: { wallet: { user_id: { in: [CUSTOMER, OTHER] } } } });
    await tx.wallet.deleteMany({ where: { user_id: { in: [CUSTOMER, OTHER, SAME_TENANT] } } });
    await tx.smsPriceRule.deleteMany({ where: { provider: { agreement_reference: AGREEMENT } } });
    await tx.smsProviderConfig.deleteMany({ where: { agreement_reference: AGREEMENT } });
    await tx.secretEntry.deleteMany({ where: { key: 'sms.provider.eudor.api_key' }, });
    await tx.user.deleteMany({ where: { id: { in: [CUSTOMER, OTHER, ADMIN, SAME_TENANT] } } });
  });
}

async function setup() {
  // Refuse to overwrite any operator's Eudor configuration in a non-empty DB.
  const existing = await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => ({
    provider: await tx.smsProviderConfig.findUnique({ where: { code: 'EUDOR' } }),
    secret: await tx.secretEntry.findUnique({ where: { key: 'sms.provider.eudor.api_key' } }),
    users: await tx.user.findMany({ where: { id: { in: [CUSTOMER, OTHER, ADMIN, SAME_TENANT] } }, select: { email: true } }),
  }));
  if ((existing.provider && existing.provider.agreement_reference !== AGREEMENT) ||
      (existing.secret && existing.provider?.agreement_reference !== AGREEMENT) ||
      existing.users.some((user) => !user.email.startsWith('sms-test-87510'))) {
    throw new Error('SMS DB test requires an isolated database without an Eudor configuration or fixture-ID collisions');
  }
  ownsFixtures = true;
  await cleanup();
  process.env.WMPC_SMS_ENABLED = 'true';
  process.env.SMS_EUDOR_ALLOWED_HOSTS = 'sms.example.test';
  await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    await tx.$executeRawUnsafe(`INSERT INTO users (id, tenant_id, email, password_hash, first_name, last_name, role_id, account_status, email_verified, created_at, updated_at)
      VALUES (${CUSTOMER}, 1, 'sms-test-875101@example.test', 'x', 'SMS', 'Customer', (SELECT id FROM roles WHERE name = 'CUSTOMER' LIMIT 1), 'ACTIVE', true, now(), now()),
             (${OTHER}, 2, 'sms-test-875102@example.test', 'x', 'SMS', 'Other', (SELECT id FROM roles WHERE name = 'CUSTOMER' LIMIT 1), 'ACTIVE', false, now(), now()),
             (${ADMIN}, 1, 'sms-test-875103@example.test', 'x', 'SMS', 'Admin', (SELECT id FROM roles WHERE name = 'SUPER_ADMIN' LIMIT 1), 'ACTIVE', true, now(), now()),
             (${SAME_TENANT}, 1, 'sms-test-875104@example.test', 'x', 'SMS', 'Peer', (SELECT id FROM roles WHERE name = 'CUSTOMER' LIMIT 1), 'ACTIVE', true, now(), now())`);
    const wallet = await tx.wallet.create({ data: { tenant_id: 1, user_id: CUSTOMER, balance: 1000, currency: 'NGN' } });
    await tx.walletLedger.create({ data: { tenant_id: 1, wallet_id: wallet.id, type: 'CREDIT', category: 'DEPOSIT',
      amount: 1000, balance_before: 0, balance_after: 1000, reference: 'SMS-TEST-OPENING-875101' } });
  });
  const provider = await saveSmsProviderConfig(ADMIN, { apiUrl: 'https://sms.example.test', apiKey: 'unit-test-only-key',
    agreementReference: AGREEMENT, enabled: true });
  providerId = provider.id!;
  for (const messageType of ['TRANSACTIONAL', 'PROMOTIONAL', 'OTP'] as const) {
    await createSmsPriceRule(ADMIN, { messageType, minMonthlySegments: 0, retailKobo: 500, wholesaleKobo: 200, costReference: 'vitest contract quote' });
  }
  await requestSmsAccount(CUSTOMER);
  const account = await withTenantContext(TEST_SUPER_CONTEXT, (tx) => tx.smsAccount.findUniqueOrThrow({ where: { user_id: CUSTOMER } }));
  await reviewSmsAccount(ADMIN, account.id, 'APPROVED', 'test verified business review');
  const sender = await requestSmsSender(CUSTOMER, 'TestBrand');
  senderId = sender.id;
  promoSenderId = sender.id;
  await reviewSender(ADMIN, senderId, 'APPROVED', 'test provider approval reference');
}

describeDb('SMS reseller: wallet, isolation and durable queue (PostgreSQL)', () => {
  beforeAllDb(setup, 120000);
  afterAllDb(async () => { if (ownsFixtures) await cleanup(); if (original.enabled === undefined) delete process.env.WMPC_SMS_ENABLED; else process.env.WMPC_SMS_ENABLED = original.enabled; if (original.hosts === undefined) delete process.env.SMS_EUDOR_ALLOWED_HOSTS; else process.env.SMS_EUDOR_ALLOWED_HOSTS = original.hosts; }, 60000);

  itDb('can immediately disable a configured provider even if its hostname was removed from the allowlist', async () => {
    const hosts = process.env.SMS_EUDOR_ALLOWED_HOSTS;
    delete process.env.SMS_EUDOR_ALLOWED_HOSTS;
    try {
      await expect(saveSmsProviderConfig(ADMIN, { enabled: false, apiUrl: 'https://unapproved.example.test' })).rejects.toMatchObject({ code: 'SMS_PROVIDER_URL_INVALID' });
      expect((await saveSmsProviderConfig(ADMIN, { enabled: false })).enabled).toBe(false);
      expect(await getSmsGatewayCredentials(providerId)).toBeNull();
      await expect(saveSmsProviderConfig(ADMIN, { enabled: true })).rejects.toMatchObject({ code: 'SMS_PROVIDER_URL_INVALID' });
    } finally {
      if (hosts === undefined) delete process.env.SMS_EUDOR_ALLOWED_HOSTS;
      else process.env.SMS_EUDOR_ALLOWED_HOSTS = hosts;
      await saveSmsProviderConfig(ADMIN, { enabled: true });
    }
  });

  itDb('reserves exactly once under concurrent idempotent retries and protects other users', async () => {
    const input = { senderId, body: 'Your order is ready', recipients: ['08012345678', '+2348012345678', '09012345678'], messageType: 'TRANSACTIONAL' as const };
    const quote = await quoteSmsCampaign(CUSTOMER, input);
    expect(quote).toMatchObject({ recipientCount: 2, duplicatesRemoved: 1, billableSegments: 2, estimatedTotalKobo: 1000 });
    const [first, replay] = await Promise.all([
      submitSmsCampaign(CUSTOMER, input, 'sms-test-concurrent-1', 1000),
      submitSmsCampaign(CUSTOMER, input, 'sms-test-concurrent-1', 1000),
    ]);
    expect(first.id).toBe(replay.id);
    expect([first.replayed, replay.replayed].sort()).toEqual([false, true]);
    expect(await lookupSmsCampaign(CUSTOMER, 'sms-test-concurrent-1')).toMatchObject({ found: true, id: first.id, totalKobo: 1000 });
    expect(await lookupSmsCampaign(SAME_TENANT, 'sms-test-concurrent-1')).toEqual({ found: false });
    expect(await lookupSmsCampaign(OTHER, 'sms-test-concurrent-1')).toEqual({ found: false });
    await expect(lookupSmsCampaign(CUSTOMER, 'short')).rejects.toMatchObject({ code: 'SMS_IDEMPOTENCY_REQUIRED' });
    expect((await getSmsBalance(CUSTOMER)).balance).toBe(990);
    await expect(submitSmsCampaign(CUSTOMER, { ...input, body: 'different' }, 'sms-test-concurrent-1', 1000)).rejects.toMatchObject({ code: 'SMS_IDEMPOTENCY_CONFLICT' });
    await expect(getSmsCampaign(OTHER, first.id)).rejects.toMatchObject({ code: 'SMS_CAMPAIGN_NOT_FOUND' });
    await expect(getSmsCampaign(SAME_TENANT, first.id)).rejects.toMatchObject({ code: 'SMS_CAMPAIGN_NOT_FOUND' });
    expect(await listSmsCampaigns(OTHER)).toEqual([]);
    const otherTenant = { tenantId: 2, userId: OTHER, platformRole: 'CUSTOMER', tenantRole: 'CUSTOMER', serviceIdentity: 'sms.rls-test', requestId: undefined };
    expect(await withTenantContext(otherTenant, (tx) => tx.smsCampaign.findUnique({ where: { id: first.id } }))).toBeNull();
    const db = await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => ({
      debits: await tx.walletLedger.count({ where: { reference: `SMS-CAMPAIGN-${first.id}` } }),
      messages: await tx.smsMessage.findMany({ where: { campaign_id: first.id }, orderBy: { id: 'asc' } }),
      campaign: await tx.smsCampaign.findUniqueOrThrow({ where: { id: first.id } }),
    }));
    expect(db.debits).toBe(1);
    expect(db.messages).toHaveLength(2);
    expect(db.messages.every((message) => message.tenant_id === 1 && message.status === 'QUEUED')).toBe(true);
    expect(db.campaign.encrypted_body).not.toContain(input.body);
    expect(JSON.stringify(await getSmsProviderConfig())).not.toContain('unit-test-only-key');
  });

  itDb('waits for an in-flight reservation lock before reporting recovery', async () => {
    let unlock!: () => void;
    let locked!: () => void;
    const holding = new Promise<void>((resolve) => { locked = resolve; });
    const gate = new Promise<void>((resolve) => { unlock = resolve; });
    const context = { tenantId: 1, userId: CUSTOMER, platformRole: null, tenantRole: null, serviceIdentity: 'sms.test-lock', requestId: undefined };
    const writer = withTenantContext(context, async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(${734522}::int, ${CUSTOMER}::int)`;
      locked(); await gate;
    });
    await holding;
    let completed = false;
    const recovery = lookupSmsCampaign(CUSTOMER, 'sms-test-concurrent-1').then((result) => { completed = true; return result; });
    try {
      await new Promise((resolve) => setTimeout(resolve, 50));
      expect(completed).toBe(false);
    } finally { unlock(); await writer; }
    expect(await recovery).toMatchObject({ found: true, totalKobo: 1000 });
  });

  itDb('records acceptance separately, refunds an explicit rejection once and never regresses delivery', async () => {
    const submit = vi.fn()
      .mockResolvedValueOnce({ outcome: 'ACCEPTED', requestId: 'sms-test-accepted' })
      .mockResolvedValueOnce({ outcome: 'REJECTED', reason: 'invalid_recipient' });
    const status = vi.fn().mockResolvedValue('DELIVERED');
    const gateway = { submit, status } as SmsGateway;
    const first = await runSmsWorkerPass({ gatewayFactory: async () => gateway });
    expect(first.submitted).toBe(2);
    expect(submit).toHaveBeenCalledTimes(2);
    expect((await getSmsBalance(CUSTOMER)).balance).toBe(995);
    const rows = await withTenantContext(TEST_SUPER_CONTEXT, (tx) => tx.smsMessage.findMany({ where: { user_id: CUSTOMER }, orderBy: { id: 'asc' } }));
    expect(rows.map((row) => row.status)).toEqual(['ACCEPTED', 'REJECTED']);
    expect(rows[1].refunded_at).not.toBeNull();
    expect(await smsFinancialEstimate()).toEqual({ reservedKobo: 1000, refundedKobo: 500, estimatedNetRetailKobo: 500,
      estimatedWholesaleCommitmentKobo: 200, estimatedContributionKobo: 300, actualGrossMarginKobo: null });
    await runSmsWorkerPass({ gatewayFactory: async () => gateway });
    expect(status).toHaveBeenCalled();
    expect(await applyPolledSmsStatus(rows[0].id, 1, CUSTOMER, 'FAILED')).toBe(false);
    expect((await getSmsCampaign(CUSTOMER, rows[0].campaign_id)).messages[0].status).toBe('DELIVERED');
    expect((await getSmsBalance(CUSTOMER)).balance).toBe(995);
    const refunds = await withTenantContext(TEST_SUPER_CONTEXT, (tx) => tx.walletLedger.count({ where: { reference: `SMS-REFUND-${rows[1].id}` } }));
    expect(refunds).toBe(1);
  });

  itDb('does not let an import undo an opt-out and rejects promotional sends without consent', async () => {
    await saveSmsContacts(CUSTOMER, [{ phone: '07012345678', consentSource: 'signed newsletter form 2026-10-28' }]);
    await optOutSmsContact(CUSTOMER, '07012345678');
    await expect(saveSmsContacts(CUSTOMER, [{ phone: '07012345678', consentSource: 'another claimed form' }])).rejects.toMatchObject({ code: 'SMS_OPT_OUT_LOCKED' });
    const input = { senderId: promoSenderId, body: 'An offer', recipients: ['07012345678'], messageType: 'PROMOTIONAL' as const };
    expect((await quoteSmsCampaign(CUSTOMER, input)).missingPromotionalConsent).toBe(1);
    await expect(submitSmsCampaign(CUSTOMER, input, 'sms-test-optout-1', 500)).rejects.toMatchObject({ code: 'SMS_CONSENT_REQUIRED' });
    // Whichever concurrent operation wins, the final state remains opted out.
    await Promise.allSettled([saveSmsContacts(CUSTOMER, [{ phone: '08066666666', consentSource: 'signed original form reference' }]), optOutSmsContact(CUSTOMER, '08066666666')]);
    const concurrent = await withTenantContext(TEST_SUPER_CONTEXT, (tx) => tx.smsContact.findUniqueOrThrow({ where: { user_id_phone: { user_id: CUSTOMER, phone: '+2348066666666' } } }));
    expect(concurrent.opted_out_at).not.toBeNull();
    expect((await getSmsBalance(CUSTOMER)).balance).toBe(995);
  });

  itDb('imports 500 contacts atomically, consolidating duplicates without clearing opt-outs', async () => {
    const contacts = Array.from({ length: 498 }, (_, index) => ({
      phone: `080${String(index + 20000000).padStart(8, '0')}`, name: `Contact ${index}`,
    }));
    const duplicate = contacts[0].phone;
    const input = [...contacts, { phone: duplicate, name: 'Earlier', consentSource: 'signed form for batch' },
      { phone: `+234${duplicate.slice(1)}`, name: 'Last name' }];
    expect(await saveSmsContacts(OTHER, input)).toEqual({ processed: 500 });
    const saved = await withTenantContext(TEST_SUPER_CONTEXT, (tx) => tx.smsContact.findMany({ where: { user_id: OTHER } }));
    expect(saved).toHaveLength(498);
    expect(saved.find((row) => row.phone === `+234${duplicate.slice(1)}`)).toMatchObject({
      display_name: 'Last name', consent_source: 'signed form for batch', consent_at: expect.any(Date), opted_out_at: null,
    });
    await optOutSmsContact(OTHER, duplicate);
    await expect(saveSmsContacts(OTHER, [
      { phone: '08029999999', name: 'Must roll back' }, { phone: duplicate, consentSource: 'attempted re-subscription' },
    ])).rejects.toMatchObject({ code: 'SMS_OPT_OUT_LOCKED' });
    const after = await withTenantContext(TEST_SUPER_CONTEXT, (tx) => tx.smsContact.findMany({ where: { user_id: OTHER } }));
    expect(after).toHaveLength(498);
    expect(after.find((row) => row.phone === `+234${duplicate.slice(1)}`)?.opted_out_at).not.toBeNull();
  });

  itDb('serializes distinct concurrent reservations without overdrawing and reverses only the winner', async () => {
    const before = (await getSmsBalance(CUSTOMER)).balance;
    const input = { senderId, body: 'a'.repeat(161), recipients: Array.from({ length: 60 }, (_, i) => `080${String(i + 10000000).padStart(8, '0')}`), messageType: 'TRANSACTIONAL' as const };
    const quote = await quoteSmsCampaign(CUSTOMER, input);
    expect(quote.estimatedTotalKobo).toBe(60000);
    const outcomes = await Promise.allSettled([
      submitSmsCampaign(CUSTOMER, input, 'sms-test-distinct-race-1', quote.estimatedTotalKobo),
      submitSmsCampaign(CUSTOMER, input, 'sms-test-distinct-race-2', quote.estimatedTotalKobo),
    ]);
    const winners = outcomes.filter((outcome): outcome is PromiseFulfilledResult<Awaited<ReturnType<typeof submitSmsCampaign>>> => outcome.status === 'fulfilled');
    const failures = outcomes.filter((outcome): outcome is PromiseRejectedResult => outcome.status === 'rejected');
    expect(winners).toHaveLength(1); expect(failures).toHaveLength(1);
    expect(failures[0].reason).toMatchObject({ code: 'BALANCE_RACE' });
    expect((await getSmsBalance(CUSTOMER)).balance).toBe(before - 600);
    expect((await cancelQueuedSmsCampaign(CUSTOMER, winners[0].value.id)).cancelled).toBe(60);
    expect((await getSmsBalance(CUSTOMER)).balance).toBe(before);
    const db = await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => ({
      campaigns: await tx.smsCampaign.count({ where: { user_id: CUSTOMER, idempotency_key: { in: ['sms-test-distinct-race-1', 'sms-test-distinct-race-2'] } } }),
      debit: await tx.walletLedger.count({ where: { reference: `SMS-CAMPAIGN-${winners[0].value.id}` } }),
    }));
    expect(db).toEqual({ campaigns: 1, debit: 1 });
  });

  itDb('fails without sufficient funds, missing cost evidence, or a below-cost approval', async () => {
    await expect(createSmsPriceRule(ADMIN, { messageType: 'OTP', minMonthlySegments: 0, retailKobo: 100, wholesaleKobo: 200, costReference: 'test contract' })).rejects.toMatchObject({ code: 'SMS_BELOW_COST' });
    const input = { senderId, body: 'a'.repeat(1600), recipients: Array.from({ length: 50 }, (_, i) => `080${String(i).padStart(8, '0')}`), messageType: 'OTP' as const };
    const quote = await quoteSmsCampaign(CUSTOMER, input);
    expect(quote.estimatedTotalKobo).toBeGreaterThan(99500);
    await expect(submitSmsCampaign(CUSTOMER, input, 'sms-test-insufficient-1', quote.estimatedTotalKobo)).rejects.toMatchObject({ code: 'BALANCE_RACE' });
    expect((await getSmsBalance(CUSTOMER)).balance).toBe(995);
  });

  itDb('retires new legacy simulated sales but preserves exact terminal historical replays', async () => {
    const input = { serviceType: 'BULK_SMS', destination: '08055555555', amount: 100, idempotencyKey: 'legacy-sms-test-1' };
    const fingerprint = crypto.createHash('sha256').update(JSON.stringify({ catalogId: null, serviceType: 'BULK_SMS',
      destination: input.destination, productCode: null, faceValue: 100, chargeAmount: 100, currency: 'NGN',
      units: null, metadata: null, paymentMethod: 'WALLET' })).digest('hex');
    const legacy = await withTenantContext(TEST_SUPER_CONTEXT, (tx) => tx.nigerianServiceOrder.create({ data: {
      tenant_id: 1, user_id: CUSTOMER, service_type: 'BULK_SMS', provider: 'SANDBOX', destination: '***5555',
      face_value: 100, amount: 100, currency: 'NGN', idempotency_key: input.idempotencyKey,
      status: 'SUCCESS', metadata: { requestFingerprint: fingerprint },
    } }));
    const replay = await purchaseService(CUSTOMER, input);
    expect(replay).toMatchObject({ id: legacy.id, legacy_notice: 'This legacy sandbox result was simulated and is not evidence of fulfilment.' });
    await expect(purchaseService(CUSTOMER, { ...input, amount: 101 })).rejects.toMatchObject({ code: 'IDEMPOTENCY_CONFLICT' });
    await expect(purchaseService(CUSTOMER, { ...input, idempotencyKey: 'legacy-sms-new-1' })).rejects.toMatchObject({ code: 'LEGACY_BULK_SMS_RETIRED' });
    await expect(getPurchaseQuote(input)).rejects.toMatchObject({ code: 'LEGACY_BULK_SMS_RETIRED' });
    await withTenantContext(TEST_SUPER_CONTEXT, (tx) => tx.nigerianServiceOrder.update({ where: { id: legacy.id },
      data: { status: 'PROCESSING', external_ref: 'SBX-LEGACY-WALLET-TEST' } }));
    await expect(purchaseService(CUSTOMER, input)).rejects.toMatchObject({ code: 'LEGACY_BULK_SMS_RETIRED' });
    await expect(pollOrderStatus(legacy.id, CUSTOMER)).rejects.toMatchObject({ code: 'LEGACY_BULK_SMS_RETIRED' });
    await expect(applyProviderWebhookResult('SANDBOX', 'SBX-LEGACY-WALLET-TEST', { status: 'SUCCESS' })).rejects.toMatchObject({ code: 'LEGACY_BULK_SMS_RETIRED' });
    const sweep = await runServiceReconciliationSweep();
    expect(sweep.outcomes.some((item) => item.orderId === legacy.id)).toBe(false);
    expect((await withTenantContext(TEST_SUPER_CONTEXT, (tx) => tx.nigerianServiceOrder.findUniqueOrThrow({ where: { id: legacy.id } }))).status).toBe('PROCESSING');
    expect((await getSmsBalance(CUSTOMER)).balance).toBe(995);
  });

  itDb('preserves terminal legacy gateway replays without resuming simulated fulfillment', async () => {
    const input = { serviceType: 'BULK_SMS', destination: '08055555555', amount: 100, idempotencyKey: 'legacy-gateway-test-1', gateway: 'PAYSTACK' as const };
    const fingerprint = crypto.createHash('sha256').update(JSON.stringify({ catalogId: null, serviceType: 'BULK_SMS',
      destination: input.destination, productCode: null, faceValue: 100, chargeAmount: 100, currency: 'NGN',
      units: null, metadata: null, paymentMethod: 'PAYSTACK' })).digest('hex');
    const order = await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
      const intent = await tx.paymentIntent.create({ data: { tenant_id: 1, customer_id: CUSTOMER, intent_key: 'SMS-LEGACY-TEST-1', amount: 100, currency: 'NGN', status: 'SUCCEEDED' } });
      return tx.nigerianServiceOrder.create({ data: { tenant_id: 1, user_id: CUSTOMER, service_type: 'BULK_SMS', provider: 'SANDBOX',
        destination: '***5555', face_value: 100, amount: 100, currency: 'NGN', payment_method: 'PAYSTACK',
        payment_intent_id: intent.id, payment_reference: 'SMS-LEGACY-TEST-1', payment_authorization_url: 'https://checkout.example.test/still-payable',
        idempotency_key: input.idempotencyKey, status: 'PENDING', metadata: { requestFingerprint: fingerprint } } });
    });
    const replay = await createGatewayServiceCheckout(CUSTOMER, input);
    expect(replay).toMatchObject({ replay: true, order: { id: order.id, payment_authorization_url: null }, payment: { status: 'SUCCEEDED', authorizationUrl: null } });
    expect((await listMyOrders(CUSTOMER)).find((item) => item.id === order.id)?.payment_authorization_url).toBeNull();
    await expect(createGatewayServiceCheckout(CUSTOMER, { ...input, amount: 101 })).rejects.toMatchObject({ code: 'IDEMPOTENCY_CONFLICT' });
    await expect(createGatewayServiceCheckout(OTHER, input)).rejects.toMatchObject({ code: 'LEGACY_BULK_SMS_RETIRED' });
    await expect(confirmGatewayServicePayment(CUSTOMER, order.id)).rejects.toMatchObject({ code: 'LEGACY_BULK_SMS_RETIRED' });
    await expect(resumeMyGatewayService(CUSTOMER, order.id)).rejects.toMatchObject({ code: 'LEGACY_BULK_SMS_RETIRED' });
    await expect(resumeGatewayServiceAfterWalletCredit(CUSTOMER, order.id, 999, 'SMS-LEGACY-TEST-1')).rejects.toMatchObject({ code: 'LEGACY_BULK_SMS_RETIRED' });
    for (const status of ['CREATED', 'PENDING', 'REQUIRES_ACTION', 'AUTHORIZED', 'PROCESSING', 'PARTIALLY_REFUNDED', 'DISPUTED']) {
      await withTenantContext(TEST_SUPER_CONTEXT, (tx) => tx.paymentIntent.update({ where: { id: order.payment_intent_id! }, data: { status } }));
      await expect(createGatewayServiceCheckout(CUSTOMER, input)).rejects.toMatchObject({ code: 'LEGACY_BULK_SMS_RETIRED' });
    }
    for (const status of ['FAILED', 'CANCELLED', 'REFUNDED']) {
      await withTenantContext(TEST_SUPER_CONTEXT, (tx) => tx.paymentIntent.update({ where: { id: order.payment_intent_id! }, data: { status } }));
      expect(await createGatewayServiceCheckout(CUSTOMER, input)).toMatchObject({ order: { payment_authorization_url: null }, payment: { status, authorizationUrl: null } });
    }
    // A corrupt legacy order must not reveal another customer's payment intent.
    await withTenantContext(TEST_SUPER_CONTEXT, (tx) => tx.paymentIntent.update({ where: { id: order.payment_intent_id! }, data: { status: 'SUCCEEDED', customer_id: OTHER } }));
    await expect(createGatewayServiceCheckout(CUSTOMER, input)).rejects.toMatchObject({ code: 'LEGACY_BULK_SMS_RETIRED' });
    await withTenantContext(TEST_SUPER_CONTEXT, (tx) => tx.nigerianServiceOrder.update({ where: { id: order.id }, data: { payment_intent_id: null } }));
    await expect(createGatewayServiceCheckout(CUSTOMER, input)).rejects.toMatchObject({ code: 'LEGACY_BULK_SMS_RETIRED' });
    expect((await getSmsBalance(CUSTOMER)).balance).toBe(995);
  });

  itDb('requires explicit SMS account review and never resets a suspension through a new request', async () => {
    const input = { senderId, body: 'An update', recipients: ['08011111111'], messageType: 'TRANSACTIONAL' as const };
    expect((await getSmsAccount(OTHER)).status).toBe('NOT_REQUESTED');
    expect((await requestSmsAccount(OTHER)).status).toBe('PENDING');
    await expect(quoteSmsCampaign(OTHER, input)).rejects.toMatchObject({ code: 'SMS_ACCOUNT_APPROVAL_REQUIRED' });
    const account = await withTenantContext(TEST_SUPER_CONTEXT, (tx) => tx.smsAccount.findUniqueOrThrow({ where: { user_id: OTHER } }));
    await expect(reviewSmsAccount(CUSTOMER, account.id, 'APPROVED', 'non-admin review forbidden')).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await reviewSmsAccount(ADMIN, account.id, 'SUSPENDED', 'review case identity check');
    expect((await requestSmsAccount(OTHER)).status).toBe('SUSPENDED');
    await expect(quoteSmsCampaign(OTHER, input)).rejects.toMatchObject({ code: 'SMS_ACCOUNT_APPROVAL_REQUIRED' });
    await requestSmsAccount(ADMIN);
    const ownAccount = await withTenantContext(TEST_SUPER_CONTEXT, (tx) => tx.smsAccount.findUniqueOrThrow({ where: { user_id: ADMIN } }));
    await expect(reviewSmsAccount(ADMIN, ownAccount.id, 'APPROVED', 'test self approval forbidden')).rejects.toMatchObject({ code: 'SMS_SELF_APPROVAL_FORBIDDEN' });
    const ownSender = await requestSmsSender(ADMIN, 'SelfBrand');
    await expect(reviewSender(ADMIN, ownSender.id, 'APPROVED', 'test self approval forbidden')).rejects.toMatchObject({ code: 'SMS_SELF_APPROVAL_FORBIDDEN' });
  });

  itDb('replays a scheduled reservation after its time, service disable and account suspension', async () => {
    const input = { senderId, body: 'Scheduled notice', recipients: ['08033333333'], messageType: 'TRANSACTIONAL' as const,
      scheduledAt: new Date(Date.now() + 60_000).toISOString() };
    const created = await submitSmsCampaign(CUSTOMER, input, 'sms-test-scheduled-1', 500);
    const account = await withTenantContext(TEST_SUPER_CONTEXT, (tx) => tx.smsAccount.findUniqueOrThrow({ where: { user_id: CUSTOMER } }));
    await reviewSmsAccount(ADMIN, account.id, 'SUSPENDED', 'test review temporarily suspended');
    process.env.WMPC_SMS_ENABLED = 'false';
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(Date.now() + 5 * 60_000);
    try {
      expect(await submitSmsCampaign(CUSTOMER, input, 'sms-test-scheduled-1', 500)).toMatchObject({ id: created.id, replayed: true });
      expect(await lookupSmsCampaign(CUSTOMER, 'sms-test-scheduled-1')).toMatchObject({ found: true, id: created.id });
      await expect(quoteSmsCampaign(CUSTOMER, input)).rejects.toMatchObject({ code: 'SMS_INVALID_SCHEDULE' });
    } finally { vi.useRealTimers(); process.env.WMPC_SMS_ENABLED = 'true'; }
    await reviewSmsAccount(ADMIN, account.id, 'APPROVED', 'test review access restored');
    expect((await cancelQueuedSmsCampaign(CUSTOMER, created.id)).cancelled).toBe(1);
    expect((await getSmsBalance(CUSTOMER)).balance).toBe(995);
  });

  itDb('allows reconciliation of accepted messages after provider submissions are disabled', async () => {
    const input = { senderId, body: 'Status check', recipients: ['08044444444'], messageType: 'TRANSACTIONAL' as const };
    const created = await submitSmsCampaign(CUSTOMER, input, 'sms-test-reconcile-1', 500);
    const gateway = { submit: vi.fn().mockResolvedValue({ outcome: 'ACCEPTED', requestId: 'sms-test-poll-disabled' }),
      status: vi.fn().mockResolvedValue('DELIVERED') } as SmsGateway;
    await runSmsWorkerPass({ gatewayFactory: async () => gateway });
    await saveSmsProviderConfig(ADMIN, { enabled: false });
    expect(await getSmsGatewayCredentials(providerId)).toBeNull();
    expect(await getSmsGatewayCredentials(providerId, 'reconciliation')).toMatchObject({ baseUrl: 'https://sms.example.test' });
    const purposes: string[] = [];
    await runSmsWorkerPass({ gatewayFactory: async (_id, purpose) => { purposes.push(purpose); return gateway; } });
    expect(purposes).toContain('reconciliation');
    expect((await getSmsCampaign(CUSTOMER, created.id)).messages[0].status).toBe('DELIVERED');
    await saveSmsProviderConfig(ADMIN, { enabled: true });
    expect((await getSmsBalance(CUSTOMER)).balance).toBe(990);
  });

  itDb('rechecks a suspended SMS account before dispatch and refunds the unclaimed message', async () => {
    const input = { senderId, body: 'Suspended notice', recipients: ['08077777777'], messageType: 'TRANSACTIONAL' as const };
    const created = await submitSmsCampaign(CUSTOMER, input, 'sms-test-suspension-1', 500);
    const account = await withTenantContext(TEST_SUPER_CONTEXT, (tx) => tx.smsAccount.findUniqueOrThrow({ where: { user_id: CUSTOMER } }));
    await reviewSmsAccount(ADMIN, account.id, 'SUSPENDED', 'test suspension before dispatch');
    const gateway = { submit: vi.fn(), status: vi.fn() } as SmsGateway;
    await runSmsWorkerPass({ gatewayFactory: async () => gateway });
    expect(gateway.submit).not.toHaveBeenCalled();
    const message = (await getSmsCampaign(CUSTOMER, created.id)).messages[0];
    expect(message.status).toBe('REJECTED'); expect(message.refunded_at).not.toBeNull();
    expect((await getSmsBalance(CUSTOMER)).balance).toBe(990);
    await reviewSmsAccount(ADMIN, account.id, 'APPROVED', 'test account review restored');
  });

  itDb('waits for an in-progress suspension before claiming a queued message', async () => {
    const input = { senderId, body: 'Concurrent suspension', recipients: ['08077777778'], messageType: 'TRANSACTIONAL' as const };
    const created = await submitSmsCampaign(CUSTOMER, input, 'sms-test-review-race', 500);
    let unlock!: () => void;
    let locked!: () => void;
    const holding = new Promise<void>((resolve) => { locked = resolve; });
    const gate = new Promise<void>((resolve) => { unlock = resolve; });
    const writer = withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
      await tx.smsAccount.update({ where: { user_id: CUSTOMER }, data: { status: 'SUSPENDED' } });
      locked(); await gate;
    });
    await holding;
    let entering!: () => void;
    const entered = new Promise<void>((resolve) => { entering = resolve; });
    const gateway = { submit: vi.fn().mockResolvedValue({ outcome: 'ACCEPTED', requestId: 'should-not-send' }), status: vi.fn().mockResolvedValue(null) } as SmsGateway;
    const pass = runSmsWorkerPass({ gatewayFactory: async (_id, purpose) => { if (purpose === 'submission') entering(); return gateway; } });
    try {
      await Promise.race([entered, pass.then(() => { throw new Error('Worker did not find the queued test message'); })]);
      await new Promise((resolve) => setTimeout(resolve, 50));
      expect(gateway.submit).not.toHaveBeenCalled();
    } finally { unlock(); await writer; await pass; }
    expect(gateway.submit).not.toHaveBeenCalled();
    expect((await getSmsCampaign(CUSTOMER, created.id)).messages[0]).toMatchObject({ status: 'REJECTED', refunded_at: expect.any(Date) });
    const account = await withTenantContext(TEST_SUPER_CONTEXT, (tx) => tx.smsAccount.findUniqueOrThrow({ where: { user_id: CUSTOMER } }));
    await reviewSmsAccount(ADMIN, account.id, 'APPROVED', 'test account review restored');
  });

  itDb('requeues safely when SMS is paused after selection but before provider I/O', async () => {
    const input = { senderId, body: 'Pause before I/O', recipients: ['08077777779'], messageType: 'TRANSACTIONAL' as const };
    const before = (await getSmsBalance(CUSTOMER)).balance;
    const created = await submitSmsCampaign(CUSTOMER, input, 'sms-test-pause-before-io', 500);
    const gateway = { submit: vi.fn(), status: vi.fn().mockResolvedValue(null) } as SmsGateway;
    try {
      await runSmsWorkerPass({ gatewayFactory: async (_id, purpose) => {
        if (purpose === 'submission') process.env.WMPC_SMS_ENABLED = 'false';
        return gateway;
      } });
      expect(gateway.submit).not.toHaveBeenCalled();
      expect((await getSmsCampaign(CUSTOMER, created.id)).messages[0]).toMatchObject({ status: 'QUEUED', refunded_at: null });
    } finally { process.env.WMPC_SMS_ENABLED = 'true'; }
    expect((await cancelQueuedSmsCampaign(CUSTOMER, created.id)).cancelled).toBe(1);
    expect((await getSmsBalance(CUSTOMER)).balance).toBe(before);
  });

  itDb('never both submits and automatically refunds a cancellation racing the worker', async () => {
    const before = (await getSmsBalance(CUSTOMER)).balance;
    const firstInput = { senderId, body: 'Cancellation wins', recipients: ['08077777780'], messageType: 'TRANSACTIONAL' as const };
    const first = await submitSmsCampaign(CUSTOMER, firstInput, 'sms-test-cancel-wins', 500);
    let selected!: () => void, releaseSelection!: () => void;
    const selectedPromise = new Promise<void>((resolve) => { selected = resolve; });
    const selectionGate = new Promise<void>((resolve) => { releaseSelection = resolve; });
    const firstGateway = { submit: vi.fn(), status: vi.fn().mockResolvedValue(null) } as SmsGateway;
    const firstPass = runSmsWorkerPass({ gatewayFactory: async (_id, purpose) => {
      if (purpose === 'submission') { selected(); await selectionGate; }
      return firstGateway;
    } });
    try {
      await Promise.race([selectedPromise, firstPass.then(() => { throw new Error('Worker did not select the test message'); })]);
      expect((await cancelQueuedSmsCampaign(CUSTOMER, first.id)).cancelled).toBe(1);
    } finally { releaseSelection(); await firstPass; }
    expect(firstGateway.submit).not.toHaveBeenCalled();
    expect((await getSmsBalance(CUSTOMER)).balance).toBe(before);

    const secondInput = { senderId, body: 'Worker wins', recipients: ['08077777781'], messageType: 'TRANSACTIONAL' as const };
    const second = await submitSmsCampaign(CUSTOMER, secondInput, 'sms-test-worker-wins', 500);
    let claimed!: () => void, finish!: (result: { outcome: 'ACCEPTED'; requestId: string }) => void;
    const claimedPromise = new Promise<void>((resolve) => { claimed = resolve; });
    const outcome = new Promise<{ outcome: 'ACCEPTED'; requestId: string }>((resolve) => { finish = resolve; });
    const secondGateway = { submit: vi.fn().mockImplementation(() => { claimed(); return outcome; }), status: vi.fn().mockResolvedValue(null) } as SmsGateway;
    const secondPass = runSmsWorkerPass({ gatewayFactory: async () => secondGateway });
    try {
      await Promise.race([claimedPromise, secondPass.then(() => { throw new Error('Worker did not claim the test message'); })]);
      expect((await cancelQueuedSmsCampaign(CUSTOMER, second.id)).cancelled).toBe(0);
    } finally { finish({ outcome: 'ACCEPTED', requestId: 'cancel-race-test' }); await secondPass; }
    const message = (await getSmsCampaign(CUSTOMER, second.id)).messages[0];
    expect(message).toMatchObject({ status: 'ACCEPTED', refunded_at: null });
    expect(await refundSmsWithProviderEvidence(ADMIN, message.id, 'Test provider case confirmed unbilled', true)).toEqual({ refunded: true });
    expect((await getSmsBalance(CUSTOMER)).balance).toBe(before);
  });

  itDb('rechecks opt-out at promotional dispatch and refunds without submitting', async () => {
    const before = (await getSmsBalance(CUSTOMER)).balance;
    await saveSmsContacts(CUSTOMER, [{ phone: '08099999999', consentSource: 'signed form for dispatch test' }]);
    const input = { senderId, body: 'Promotional update', recipients: ['08099999999'], messageType: 'PROMOTIONAL' as const };
    const created = await submitSmsCampaign(CUSTOMER, input, 'sms-test-optout-dispatch-1', 500);
    await optOutSmsContact(CUSTOMER, input.recipients[0]);
    const duringWindow = new Date(); duringWindow.setUTCDate(duringWindow.getUTCDate() + 1); duringWindow.setUTCHours(9, 0, 0, 0);
    const gateway = { submit: vi.fn(), status: vi.fn().mockResolvedValue(null) } as SmsGateway;
    await runSmsWorkerPass({ now: duringWindow, gatewayFactory: async () => gateway });
    expect(gateway.submit).not.toHaveBeenCalled();
    const message = (await getSmsCampaign(CUSTOMER, created.id)).messages[0];
    expect(message.status).toBe('REJECTED'); expect(message.refunded_at).not.toBeNull();
    expect((await getSmsBalance(CUSTOMER)).balance).toBe(before);
  });

  itDb('keeps late accepted and rejected results after an UNKNOWN refund without double-crediting', async () => {
    for (const outcome of ['ACCEPTED', 'REJECTED'] as const) {
      const input = { senderId, body: `Late provider result ${outcome}`, recipients: ['08088888888'], messageType: 'TRANSACTIONAL' as const };
      const before = (await getSmsBalance(CUSTOMER)).balance;
      const created = await submitSmsCampaign(CUSTOMER, input, `sms-test-late-${outcome.toLowerCase()}`, 500);
      const messageId = (await getSmsCampaign(CUSTOMER, created.id)).messages[0].id;
      let onSubmit: () => void = () => undefined;
      const entered = new Promise<void>((resolve) => { onSubmit = resolve; });
      let finish: (result: { outcome: 'ACCEPTED' | 'REJECTED'; requestId?: string; reason?: string }) => void = () => undefined;
      const response = new Promise<{ outcome: 'ACCEPTED' | 'REJECTED'; requestId?: string; reason?: string }>((resolve) => { finish = resolve; });
      const gateway = { submit: vi.fn().mockImplementation(() => { onSubmit(); return response; }), status: vi.fn().mockResolvedValue(null) } as SmsGateway;
      const pass = runSmsWorkerPass({ gatewayFactory: async () => gateway });
      await Promise.race([entered, pass.then(() => { throw new Error('Worker did not submit the test message'); })]);
      const providerResult = outcome === 'ACCEPTED' ? { outcome, requestId: 'late-provider-request' } : { outcome, reason: 'invalid_recipient' };
      try {
        // Another worker detects the abandoned claim while the original request is still in flight.
        const stale = await runSmsWorkerPass({ now: new Date(Date.now() + 6 * 60_000), gatewayFactory: async () => gateway });
        expect(stale.stale).toBe(1);
        expect((await getSmsCampaign(CUSTOMER, created.id)).messages[0].status).toBe('UNKNOWN');
        expect(await refundSmsWithProviderEvidence(ADMIN, messageId, 'Provider case late result confirmed unbilled', true)).toEqual({ refunded: true });
      } finally { finish(providerResult); await pass; }
      const message = (await getSmsCampaign(CUSTOMER, created.id)).messages[0];
      expect(message.status).toBe(outcome);
      expect(message.refunded_at).not.toBeNull();
      expect((await getSmsBalance(CUSTOMER)).balance).toBe(before);
      expect(await refundSmsWithProviderEvidence(ADMIN, messageId, 'Provider case late result confirmed unbilled', true)).toEqual({ refunded: false });
      const refunds = await withTenantContext(TEST_SUPER_CONTEXT, (tx) => tx.walletLedger.count({ where: { reference: `SMS-REFUND-${messageId}` } }));
      expect(refunds).toBe(1);
      if (outcome === 'ACCEPTED') {
        expect((await listSmsIssues(ADMIN)).some((item) => item.id === messageId && item.refunded_at !== null)).toBe(true);
        expect(await applyPolledSmsStatus(messageId, 1, CUSTOMER, 'DELIVERED')).toBe(true);
        expect((await listSmsIssues(ADMIN)).some((item) => item.id === messageId && item.status === 'DELIVERED')).toBe(true);
        expect((await getSmsBalance(CUSTOMER)).balance).toBe(before);
      }
    }
  });

  itDb('never resends an unknown result; a verified operator refund is exactly once', async () => {
    const input = { senderId, body: 'An account update', recipients: ['08022222222'], messageType: 'TRANSACTIONAL' as const };
    const created = await submitSmsCampaign(CUSTOMER, input, 'sms-test-unknown-1', 500);
    const submit = vi.fn().mockResolvedValue({ outcome: 'UNKNOWN', reason: 'transport_outcome_unknown' });
    const gateway = { submit, status: vi.fn() } as SmsGateway;
    await runSmsWorkerPass({ gatewayFactory: async () => gateway });
    await runSmsWorkerPass({ gatewayFactory: async () => gateway });
    expect(submit).toHaveBeenCalledTimes(1);
    const campaign = await getSmsCampaign(CUSTOMER, created.id);
    expect(campaign.messages[0].status).toBe('UNKNOWN');
    expect((await getSmsBalance(CUSTOMER)).balance).toBe(985);
    await expect(refundSmsWithProviderEvidence(ADMIN, campaign.messages[0].id, 'short', false)).rejects.toMatchObject({ code: 'SMS_REFUND_EVIDENCE_REQUIRED' });
    expect(await refundSmsWithProviderEvidence(ADMIN, campaign.messages[0].id, 'Provider case 123 confirmed no charge', true)).toEqual({ refunded: true });
    expect(await refundSmsWithProviderEvidence(ADMIN, campaign.messages[0].id, 'Provider case 123 confirmed no charge', true)).toEqual({ refunded: false });
    const refunded = (await getSmsCampaign(CUSTOMER, created.id)).messages[0];
    expect(refunded.status).toBe('UNKNOWN');
    expect(refunded.refunded_at).not.toBeNull();
    expect((await getSmsBalance(CUSTOMER)).balance).toBe(990);
    expect(providerId).toBeGreaterThan(0);
  });

  itDb('moves past an unpollable message so later delivery statuses are not starved', async () => {
    const input = { senderId, body: 'Poll fairness', recipients: ['08060000001', '08060000002'], messageType: 'TRANSACTIONAL' as const };
    const created = await submitSmsCampaign(CUSTOMER, input, 'sms-test-poll-fairness', 1000);
    const messages = (await getSmsCampaign(CUSTOMER, created.id)).messages;
    await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
      for (const item of messages) await tx.smsMessage.update({ where: { id: item.id }, data: { status: 'ACCEPTED', provider_request_id: `poll-${item.id}`, last_polled_at: null } });
    });
    const gateway = { submit: vi.fn(), status: vi.fn().mockResolvedValue('DELIVERED') } as SmsGateway;
    const factory = vi.fn().mockResolvedValueOnce(null).mockResolvedValue(gateway);
    const wasEnabled = process.env.WMPC_SMS_ENABLED;
    process.env.WMPC_SMS_ENABLED = 'false';
    try {
      await runSmsWorkerPass({ limit: 1, gatewayFactory: factory });
      await runSmsWorkerPass({ limit: 1, gatewayFactory: factory });
      expect(gateway.status).toHaveBeenCalledWith(`poll-${messages[1].id}`, messages[1].recipient);
      expect((await getSmsCampaign(CUSTOMER, created.id)).messages.map((m) => m.status)).toEqual(['ACCEPTED', 'DELIVERED']);
    } finally { process.env.WMPC_SMS_ENABLED = wasEnabled; }
  });

  itDb('stops promotional dispatch when a slow batch crosses the 20:00 WAT cutoff', async () => {
    await saveSmsContacts(CUSTOMER, [
      { phone: '08060000003', consentSource: 'signed consent for cutoff test' },
      { phone: '08060000004', consentSource: 'signed consent for cutoff test' },
    ]);
    const input = { senderId, body: 'Cutoff notice', recipients: ['08060000003', '08060000004'], messageType: 'PROMOTIONAL' as const };
    const created = await submitSmsCampaign(CUSTOMER, input, 'sms-test-promotional-cutoff', 1000);
    const justBeforeCutoff = new Date();
    justBeforeCutoff.setUTCDate(justBeforeCutoff.getUTCDate() + 1);
    justBeforeCutoff.setUTCHours(18, 59, 59, 0);
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(justBeforeCutoff);
    const gateway = { submit: vi.fn().mockImplementation(async () => {
      vi.setSystemTime(justBeforeCutoff.getTime() + 2000);
      return { outcome: 'ACCEPTED', requestId: 'cutoff-first' };
    }), status: vi.fn().mockResolvedValue(null) } as SmsGateway;
    try {
      await runSmsWorkerPass({ gatewayFactory: async () => gateway });
      expect(gateway.submit).toHaveBeenCalledTimes(1);
      expect((await getSmsCampaign(CUSTOMER, created.id)).messages.map((m) => m.status)).toEqual(['ACCEPTED', 'QUEUED']);
    } finally { vi.useRealTimers(); }
    expect((await cancelQueuedSmsCampaign(CUSTOMER, created.id)).cancelled).toBe(1);
  });


  itDb('replays a cancelled reservation without claiming it is still queued or charging again', async () => {
    const input = { senderId, body: 'Cancel and recover', recipients: ['08060000005'], messageType: 'TRANSACTIONAL' as const };
    const before = (await getSmsBalance(CUSTOMER)).balance;
    const created = await submitSmsCampaign(CUSTOMER, input, 'sms-test-cancelled-replay', 500);
    expect((await cancelQueuedSmsCampaign(CUSTOMER, created.id)).cancelled).toBe(1);
    expect(await submitSmsCampaign(CUSTOMER, input, 'sms-test-cancelled-replay', 500)).toMatchObject({
      id: created.id, replayed: true, status: 'EXISTING', totalKobo: 500,
    });
    expect((await getSmsCampaign(CUSTOMER, created.id)).messages[0]).toMatchObject({ status: 'REJECTED', refunded_at: expect.any(Date) });
    expect((await getSmsBalance(CUSTOMER)).balance).toBe(before);
  });

});
