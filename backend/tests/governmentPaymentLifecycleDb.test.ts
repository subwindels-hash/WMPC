import { afterAll, beforeAll, expect } from 'vitest';
import { describeDb, ensureParentFixtures, itDb, tenantPrisma, uniq } from './dbGate.js';
import {
  getGovernmentPayment,
  initiateGovernmentPayment,
  listMyGovernmentPayments,
} from '../src/services/government/paymentLifecycle.service.js';
import {
  listGovernmentPaymentVerifications,
  recheckGovernmentPayment,
} from '../src/services/government/paymentVerification.service.js';
import { handleGovernmentNotification } from '../src/services/government/paymentNotification.service.js';
import { FixtureGovProvider, fixtureSyncCatalogue, signFixtureNotification } from './support/govFixtureProvider.js';
import { sha256Hex } from '../src/services/government/paymentLifecycle.service.js';

/**
 * Government payment lifecycle against real PostgreSQL (issue #225,
 * Slice 3). The fixture provider stands in for a configured Remita
 * sandbox (Slice 2 adapter is profile-driven; no credentials exist in
 * this environment). Core proofs: idempotent initiation, fail-closed
 * amount/field/provider validation, server-side verification as the
 * only path to PAID, signature-first idempotent notifications, and
 * payer/tenant isolation under FORCE RLS.
 */
const prisma = tenantPrisma();

const AGENCY_CODE = 'TEST-PAY-AGENCY';
const FIXED_CODE = 'TEST-PAY-FIXED';
const ASSESSED_CODE = 'TEST-PAY-ASSESSED';
const DOWN_CODE = 'TEST-PAY-DOWN';

const ENV_KEYS = [
  'WMPC_GOV_PAYMENTS_ENVIRONMENT',
  'WMPC_REMITA_BASE_URL',
  'WMPC_REMITA_MERCHANT_ID',
  'WMPC_REMITA_API_SECRET',
  'WMPC_REMITA_PROFILE_JSON',
] as const;
const savedEnv: Record<string, string | undefined> = {};

let tenantA = 0;
let tenantB = 0;
let payerA = 0;
let payerB = 0;
let unverifiedA = 0;
let fixedServiceId = 0;
let assessedServiceId = 0;
let downServiceId = 0;
let priorConfig: { id: number; is_active: boolean; status: string; merchant_id: string | null } | null = null;
let notificationFloor = 0;
let keySeq = 0;

function fixture() {
  return new FixtureGovProvider(fixtureSyncCatalogue());
}

function nextKey(label: string): string {
  keySeq += 1;
  return `govpay-${label}-${keySeq}-${uniq()}`;
}

async function expectHttpError(promise: Promise<unknown>, statusCode: number, code: string) {
  const error = await promise.catch((caught) => caught);
  expect(error).toMatchObject({ statusCode, code });
  return error;
}

function initiateInput(overrides: {
  serviceId?: number;
  amount?: string | null;
  idempotencyKey: string;
  customFields?: Record<string, string> | null;
}) {
  return {
    serviceId: overrides.serviceId ?? fixedServiceId,
    amount: overrides.amount ?? null,
    currency: 'NGN',
    payer: { name: 'Ada Payer', email: 'ada@example.com', phone: null },
    customFields: overrides.customFields ?? { payer_name: 'Ada Payer' },
    idempotencyKey: overrides.idempotencyKey,
  };
}

async function sendNotification(
  provider: FixtureGovProvider,
  body: Record<string, unknown>,
  opts: { badSignature?: boolean } = {},
) {
  const rawBody = JSON.stringify(body);
  const signature = opts.badSignature ? 'deadbeef' : signFixtureNotification(rawBody);
  return handleGovernmentNotification(
    { providerId: 'REMITA', rawBody, headers: { 'x-fixture-signature': signature } },
    { provider, signatureHeader: 'x-fixture-signature' },
  );
}

async function cleanupSuiteRows() {
  await prisma.governmentPaymentNotification.deleteMany({ where: { id: { gt: notificationFloor } } });
  // audit_logs rows are intentionally NOT deleted: the table is
  // append-only by design (runtime role has no DELETE grant), and the
  // rows die with their (deleted) transaction ids harmlessly.
  await prisma.governmentPaymentTransaction.deleteMany({
    where: { user_id: { in: [payerA, payerB, unverifiedA] } },
  });
  await prisma.governmentService.deleteMany({
    where: { provider_service_code: { startsWith: 'TEST-PAY-' } },
  });
  await prisma.governmentAgency.deleteMany({ where: { provider_code: AGENCY_CODE } });
  await prisma.user.deleteMany({ where: { id: { in: [payerA, payerB, unverifiedA] } } });
  await prisma.tenant.deleteMany({ where: { id: { in: [tenantA, tenantB] } } });
}

describeDb('government payment lifecycle — real PostgreSQL/RLS', () => {
  beforeAll(async () => {
    for (const key of ENV_KEYS) {
      savedEnv[key] = process.env[key];
      delete process.env[key];
    }
    await ensureParentFixtures();

    const tag = uniq();
    const [tA, tB] = await Promise.all([
      prisma.tenant.create({ data: { name: `GovPay Alpha ${tag}`, slug: `govpay-alpha-${tag}` } }),
      prisma.tenant.create({ data: { name: `GovPay Beta ${tag}`, slug: `govpay-beta-${tag}` } }),
    ]);
    tenantA = tA.id;
    tenantB = tB.id;

    const customerRole = await prisma.role.findUniqueOrThrow({ where: { name: 'CUSTOMER' } });
    const mkUser = (email: string, tenantId: number, verified: boolean) =>
      prisma.user.create({
        data: {
          email,
          first_name: 'GovPay',
          last_name: 'Tester',
          password_hash: 'x',
          role_id: customerRole.id,
          tenant_id: tenantId,
          email_verified: verified,
          account_status: 'ACTIVE',
        },
        select: { id: true },
      });
    payerA = (await mkUser(`govpay-a-${tag}@example.test`, tenantA, true)).id;
    payerB = (await mkUser(`govpay-b-${tag}@example.test`, tenantB, true)).id;
    unverifiedA = (await mkUser(`govpay-u-${tag}@example.test`, tenantA, false)).id;

    priorConfig = await prisma.governmentProviderConfiguration.findFirst({
      where: { provider: 'REMITA', environment: 'SANDBOX' },
      select: { id: true, is_active: true, status: true, merchant_id: true },
    });
    await prisma.governmentProviderConfiguration.deleteMany({
      where: { provider: 'REMITA', environment: 'SANDBOX' },
    });
    await prisma.governmentProviderConfiguration.create({
      data: {
        provider: 'REMITA',
        environment: 'SANDBOX',
        is_active: true,
        status: 'SANDBOX_READY',
        merchant_id: 'TEST-MERCHANT',
      },
    });

    const agency = await prisma.governmentAgency.create({
      data: {
        provider: 'REMITA',
        provider_code: AGENCY_CODE,
        name: 'Test Pay Agency',
        level: 'FEDERAL',
        status: 'AVAILABLE',
        source: 'ADMIN_MANAGED',
      },
    });

    const fixed = await prisma.governmentService.create({
      data: {
        agency_id: agency.id,
        provider: 'REMITA',
        provider_service_code: FIXED_CODE,
        name: 'Test fixed levy',
        amount: '2500.00',
        currency: 'NGN',
        status: 'AVAILABLE',
        source: 'ADMIN_MANAGED',
      },
    });
    fixedServiceId = fixed.id;
    await prisma.governmentServiceField.createMany({
      data: [
        { service_id: fixed.id, field_key: 'payer_name', label: 'Payer name', field_type: 'TEXT', required: true, sort_order: 1 },
        { service_id: fixed.id, field_key: 'contact_email', label: 'Contact email', field_type: 'EMAIL', required: false, sort_order: 2 },
        { service_id: fixed.id, field_key: 'tax_id', label: 'Tax ID', field_type: 'TEXT', required: false, sort_order: 3 },
      ],
    });

    const assessed = await prisma.governmentService.create({
      data: {
        agency_id: agency.id,
        provider: 'REMITA',
        provider_service_code: ASSESSED_CODE,
        name: 'Test assessed fee',
        amount: null,
        currency: 'NGN',
        status: 'AVAILABLE',
        source: 'ADMIN_MANAGED',
      },
    });
    assessedServiceId = assessed.id;
    await prisma.governmentServiceField.create({
      data: { service_id: assessed.id, field_key: 'payer_name', label: 'Payer name', field_type: 'TEXT', required: true, sort_order: 1 },
    });

    const down = await prisma.governmentService.create({
      data: {
        agency_id: agency.id,
        provider: 'REMITA',
        provider_service_code: DOWN_CODE,
        name: 'Test unavailable service',
        amount: '100.00',
        currency: 'NGN',
        status: 'UNAVAILABLE',
        source: 'ADMIN_MANAGED',
      },
    });
    downServiceId = down.id;

    const lastNotification = await prisma.governmentPaymentNotification.findFirst({
      orderBy: { id: 'desc' },
      select: { id: true },
    });
    notificationFloor = lastNotification?.id ?? 0;
  });

  afterAll(async () => {
    await cleanupSuiteRows();
    await prisma.governmentProviderConfiguration.deleteMany({
      where: { provider: 'REMITA', environment: 'SANDBOX' },
    });
    if (priorConfig) {
      await prisma.governmentProviderConfiguration.create({
        data: {
          provider: 'REMITA',
          environment: 'SANDBOX',
          is_active: priorConfig.is_active,
          status: priorConfig.status,
          merchant_id: priorConfig.merchant_id,
        },
      });
    }
    for (const key of ENV_KEYS) {
      if (savedEnv[key] === undefined) delete process.env[key];
      else process.env[key] = savedEnv[key];
    }
  });

  itDb('initiates idempotently and mints exactly one provider reference', async () => {
    const provider = fixture();
    const key = nextKey('happy');
    const first = await initiateGovernmentPayment(payerA, initiateInput({ idempotencyKey: key }), provider);
    expect(first.status).toBe('PENDING');
    expect(first.reference).toBe(`TEST-RRR-${key}`);
    expect(first.amount).toBe('2500.00');
    expect(first.currency).toBe('NGN');
    expect(first.payer.name).toBe('Ada Payer');
    expect(provider.generateReferenceCalls).toBe(1);

    const replay = await initiateGovernmentPayment(payerA, initiateInput({ idempotencyKey: key }), provider);
    expect(replay.id).toBe(first.id);
    expect(replay.replayed).toBe(true);
    expect(provider.generateReferenceCalls).toBe(1);
  });

  itDb('rejects idempotency-key reuse with a different amount fingerprint', async () => {
    const provider = fixture();
    const key = nextKey('conflict');
    await initiateGovernmentPayment(payerA, initiateInput({ idempotencyKey: key }), provider);
    await expectHttpError(
      initiateGovernmentPayment(payerA, initiateInput({ idempotencyKey: key, amount: '999.00' }), provider),
      409,
      'GOVERNMENT_IDEMPOTENCY_CONFLICT',
    );
  });

  itDb('validates fixed amounts and provider-defined fields before creating rows', async () => {
    const provider = fixture();

    const wrongAmountKey = nextKey('wrongamount');
    await expectHttpError(
      initiateGovernmentPayment(payerA, initiateInput({ idempotencyKey: wrongAmountKey, amount: '10.00' }), provider),
      422,
      'GOVERNMENT_AMOUNT_MISMATCH',
    );
    expect(
      await prisma.governmentPaymentTransaction.count({
        where: { user_id: payerA, idempotency_key: wrongAmountKey },
      }),
    ).toBe(0);

    await expectHttpError(
      initiateGovernmentPayment(
        payerA,
        initiateInput({ idempotencyKey: nextKey('missingfield'), customFields: {} }),
        provider,
      ),
      422,
      'GOVERNMENT_FIELD_REQUIRED',
    );

    await expectHttpError(
      initiateGovernmentPayment(
        payerA,
        initiateInput({
          idempotencyKey: nextKey('unknownfield'),
          customFields: { payer_name: 'Ada', forged_field: 'x' },
        }),
        provider,
      ),
      422,
      'GOVERNMENT_FIELD_UNKNOWN',
    );
  });

  itDb('assessed services require a valid client amount', async () => {
    const provider = fixture();
    await expectHttpError(
      initiateGovernmentPayment(
        payerA,
        initiateInput({ idempotencyKey: nextKey('noamount'), serviceId: assessedServiceId }),
        provider,
      ),
      422,
      'GOVERNMENT_AMOUNT_REQUIRED',
    );
    await expectHttpError(
      initiateGovernmentPayment(
        payerA,
        initiateInput({ idempotencyKey: nextKey('zeroamount'), serviceId: assessedServiceId, amount: '0' }),
        provider,
      ),
      422,
      'GOVERNMENT_AMOUNT_INVALID',
    );
    const ok = await initiateGovernmentPayment(
      payerA,
      initiateInput({ idempotencyKey: nextKey('assessed'), serviceId: assessedServiceId, amount: '700.5' }),
      provider,
    );
    expect(ok.status).toBe('PENDING');
    expect(ok.amount).toBe('700.50');
  });

  itDb('fails closed with no provider configured, then resumes on same-key retry', async () => {
    const key = nextKey('resume');
    await expectHttpError(initiateGovernmentPayment(payerA, initiateInput({ idempotencyKey: key }), null), 503, 'PROVIDER_NOT_CONFIGURED');
    const created = await prisma.governmentPaymentTransaction.findFirst({
      where: { user_id: payerA, idempotency_key: key },
      select: { id: true, status: true },
    });
    expect(created?.status).toBe('CREATED');

    const provider = fixture();
    const resumed = await initiateGovernmentPayment(payerA, initiateInput({ idempotencyKey: key }), provider);
    expect(resumed.id).toBe(created?.id);
    expect(resumed.status).toBe('PENDING');
    expect(resumed.reference).toBe(`TEST-RRR-${key}`);
    expect(provider.generateReferenceCalls).toBe(1);
  });

  itDb('refuses unavailable services and unverified payers', async () => {
    const provider = fixture();
    const downKey = nextKey('down');
    await expectHttpError(
      initiateGovernmentPayment(payerA, initiateInput({ idempotencyKey: downKey, serviceId: downServiceId }), provider),
      422,
      'GOVERNMENT_SERVICE_UNAVAILABLE',
    );
    expect(
      await prisma.governmentPaymentTransaction.count({
        where: { user_id: payerA, idempotency_key: downKey },
      }),
    ).toBe(0);

    await expectHttpError(
      initiateGovernmentPayment(unverifiedA, initiateInput({ idempotencyKey: nextKey('unverified') }), provider),
      403,
      'EMAIL_VERIFICATION_REQUIRED',
    );
  });

  itDb('recheck settles PAID only on matching provider evidence, then is terminal', async () => {
    const provider = fixture();
    const started = await initiateGovernmentPayment(
      payerA,
      initiateInput({ idempotencyKey: nextKey('recheckok') }),
      provider,
    );
    const settled = await recheckGovernmentPayment(payerA, started.id, provider);
    expect(settled.status).toBe('PAID');
    expect(settled.paidAt).not.toBeNull();
    expect(settled.latestVerification?.outcome).toBe('PAID_CONFIRMED');
    expect(
      await prisma.governmentPaymentVerification.count({ where: { transaction_id: started.id } }),
    ).toBe(1);

    const again = await recheckGovernmentPayment(payerA, started.id, provider);
    expect(again.status).toBe('PAID');
    expect(
      await prisma.governmentPaymentVerification.count({ where: { transaction_id: started.id } }),
    ).toBe(1);
  });

  itDb('recheck amount mismatch fails closed and is recorded durably', async () => {
    const provider = fixture();
    const started = await initiateGovernmentPayment(
      payerA,
      initiateInput({ idempotencyKey: nextKey('recheckbad') }),
      provider,
    );
    provider.statusOverride = (reference) => ({
      reference,
      status: 'PAID',
      providerStatus: 'PAID',
      amount: '1.00',
      currency: 'NGN',
      paidAt: new Date().toISOString(),
    });
    const view = await recheckGovernmentPayment(payerA, started.id, provider);
    expect(view.status).toBe('PENDING');
    expect(view.mismatchReason).toBe('AMOUNT_MISMATCH');
    expect(view.mismatchDetectedAt).not.toBeNull();
    const rows = await prisma.governmentPaymentVerification.findMany({
      where: { transaction_id: started.id },
      select: { outcome: true, detail: true, source: true },
    });
    expect(rows).toEqual([{ outcome: 'MISMATCH', detail: 'AMOUNT_MISMATCH', source: 'RECHECK' }]);
  });

  itDb('signed notification settles once; duplicate deliveries cannot double-process', async () => {
    const provider = fixture();
    const started = await initiateGovernmentPayment(
      payerA,
      initiateInput({ idempotencyKey: nextKey('notify') }),
      provider,
    );
    const body = {
      reference: started.reference,
      status: 'PAID',
      amount: '2500.00',
      currency: 'NGN',
      eventId: `evt-gov-${started.id}`,
    };
    const first = await sendNotification(provider, body);
    expect(first).toMatchObject({ outcome: 'PROCESSED', transactionId: started.id, status: 'PAID' });

    const duplicate = await sendNotification(provider, body);
    expect(duplicate.outcome).toBe('DUPLICATE');

    expect((await getGovernmentPayment(payerA, started.id)).status).toBe('PAID');
    expect(
      await prisma.governmentPaymentVerification.count({ where: { transaction_id: started.id } }),
    ).toBe(1);
    expect(
      await prisma.governmentPaymentNotification.count({ where: { transaction_id: started.id } }),
    ).toBe(1);
  });

  itDb('byte-identical redelivery without an event id is also a duplicate', async () => {
    const provider = fixture();
    const started = await initiateGovernmentPayment(
      payerA,
      initiateInput({ idempotencyKey: nextKey('notifyhash') }),
      provider,
    );
    const body = { reference: started.reference, status: 'PAID', amount: '2500.00', currency: 'NGN' };
    expect((await sendNotification(provider, body)).outcome).toBe('PROCESSED');
    expect((await sendNotification(provider, body)).outcome).toBe('DUPLICATE');
    expect(
      await prisma.governmentPaymentVerification.count({ where: { transaction_id: started.id } }),
    ).toBe(1);
  });

  itDb('bad signatures are rejected, recorded hash-only, and never mutate state', async () => {
    const provider = fixture();
    const started = await initiateGovernmentPayment(
      payerA,
      initiateInput({ idempotencyKey: nextKey('badsig') }),
      provider,
    );
    const body = {
      reference: started.reference,
      status: 'PAID',
      amount: '2500.00',
      currency: 'NGN',
      eventId: `evt-gov-bad-${started.id}`,
    };
    await expectHttpError(
      sendNotification(provider, body, { badSignature: true }),
      401,
      'GOVERNMENT_NOTIFICATION_SIGNATURE_INVALID',
    );
    expect((await getGovernmentPayment(payerA, started.id)).status).toBe('PENDING');
    const row = await prisma.governmentPaymentNotification.findFirst({
      where: { payload_hash: sha256Hex(JSON.stringify(body)) },
      select: { signature_valid: true, outcome: true, payload: true, transaction_id: true },
    });
    expect(row).toMatchObject({ signature_valid: false, outcome: 'SIGNATURE_REJECTED', payload: null, transaction_id: null });
  });

  itDb('notification amount mismatch never settles and is recorded fail-closed', async () => {
    const provider = fixture();
    const started = await initiateGovernmentPayment(
      payerA,
      initiateInput({ idempotencyKey: nextKey('notifymismatch'), serviceId: assessedServiceId, amount: '700.50' }),
      provider,
    );
    const result = await sendNotification(provider, {
      reference: started.reference,
      status: 'PAID',
      amount: '701.00',
      currency: 'NGN',
      eventId: `evt-gov-mismatch-${started.id}`,
    });
    expect(result).toMatchObject({ outcome: 'MISMATCH', transactionId: started.id });
    const view = await getGovernmentPayment(payerA, started.id);
    expect(view.status).toBe('PENDING');
    expect(view.mismatchReason).toBe('AMOUNT_MISMATCH');
    const notification = await prisma.governmentPaymentNotification.findFirst({
      where: { transaction_id: started.id },
      select: { outcome: true },
    });
    expect(notification?.outcome).toBe('MISMATCH');
  });

  itDb('unknown references are acknowledged and recorded without a tenant', async () => {
    const provider = fixture();
    const result = await sendNotification(provider, {
      reference: 'TEST-RRR-does-not-exist',
      status: 'PAID',
      amount: '10.00',
      currency: 'NGN',
      eventId: 'evt-gov-unknown-1',
    });
    expect(result).toMatchObject({ outcome: 'UNKNOWN_REFERENCE', transactionId: null });
    const row = await prisma.governmentPaymentNotification.findFirst({
      where: { event_id: 'evt-gov-unknown-1' },
      select: { outcome: true, tenant_id: true, signature_valid: true },
    });
    expect(row).toMatchObject({ outcome: 'UNKNOWN_REFERENCE', tenant_id: null, signature_valid: true });
  });

  itDb('payer isolation: other tenants cannot read, recheck, or list verifications', async () => {
    const provider = fixture();
    const started = await initiateGovernmentPayment(
      payerA,
      initiateInput({ idempotencyKey: nextKey('isolation') }),
      provider,
    );
    await expectHttpError(getGovernmentPayment(payerB, started.id), 404, 'GOVERNMENT_PAYMENT_NOT_FOUND');
    await expectHttpError(
      recheckGovernmentPayment(payerB, started.id, provider),
      404,
      'GOVERNMENT_PAYMENT_NOT_FOUND',
    );
    await expectHttpError(
      listGovernmentPaymentVerifications(payerB, started.id, { page: 1, limit: 20 }),
      404,
      'GOVERNMENT_PAYMENT_NOT_FOUND',
    );
    const mine = await listMyGovernmentPayments(payerB, { status: null, page: 1, limit: 20 });
    expect(mine.items.some((item) => item.id === started.id)).toBe(false);
  });

  itDb('owner history and verification history read back correctly', async () => {
    const provider = fixture();
    const a = await initiateGovernmentPayment(payerA, initiateInput({ idempotencyKey: nextKey('hist-a') }), provider);
    const b = await initiateGovernmentPayment(
      payerA,
      initiateInput({ idempotencyKey: nextKey('hist-b'), serviceId: assessedServiceId, amount: '42.00' }),
      provider,
    );
    await recheckGovernmentPayment(payerA, a.id, provider);

    const list = await listMyGovernmentPayments(payerA, { status: null, page: 1, limit: 100 });
    const ids = list.items.map((item) => item.id);
    expect(ids).toContain(a.id);
    expect(ids).toContain(b.id);
    expect(list.items.find((item) => item.id === a.id)?.status).toBe('PAID');

    const history = await listGovernmentPaymentVerifications(payerA, a.id, { page: 1, limit: 20 });
    expect(history.total).toBe(1);
    expect(history.items[0]).toMatchObject({ source: 'RECHECK', outcome: 'PAID_CONFIRMED' });
  });

  itDb('local expiry is lazy, audited, and a verified late payment still settles', async () => {
    const provider = fixture();
    const started = await initiateGovernmentPayment(
      payerA,
      initiateInput({ idempotencyKey: nextKey('expiry') }),
      provider,
    );
    await prisma.governmentPaymentReference.updateMany({
      where: { transaction_id: started.id },
      data: { expires_at: new Date(Date.now() - 60_000) },
    });
    const expired = await getGovernmentPayment(payerA, started.id);
    expect(expired.status).toBe('EXPIRED');
    const audit = await prisma.auditLog.findFirst({
      where: { entity_type: 'government_payment_transaction', entity_id: started.id, action_type: 'government_payment_expired' },
      select: { id: true },
    });
    expect(audit).not.toBeNull();

    provider.statusOverride = (reference) => ({
      reference,
      status: 'PAID',
      providerStatus: 'PAID',
      amount: '2500.00',
      currency: 'NGN',
      paidAt: new Date().toISOString(),
    });
    const settled = await recheckGovernmentPayment(payerA, started.id, provider);
    expect(settled.status).toBe('PAID');
  });
});
