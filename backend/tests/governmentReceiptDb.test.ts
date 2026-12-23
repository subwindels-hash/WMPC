import { afterAll, beforeAll, expect } from 'vitest';
import { describeDb, ensureParentFixtures, itDb, tenantPrisma, uniq } from './dbGate.js';
import { initiateGovernmentPayment } from '../src/services/government/paymentLifecycle.service.js';
import { recheckGovernmentPayment } from '../src/services/government/paymentVerification.service.js';
import { handleGovernmentNotification } from '../src/services/government/paymentNotification.service.js';
import {
  getGovernmentPaymentByReference,
  getGovernmentReceipt,
  listGovernmentPaymentHistory,
  resendGovernmentReceipt,
} from '../src/services/government/paymentReceipt.service.js';
import { FixtureGovProvider, fixtureSyncCatalogue, signFixtureNotification } from './support/govFixtureProvider.js';

/**
 * Government receipts + customer history against real PostgreSQL
 * (issue #225, Slice 4). Proofs: settlement (notification or
 * recheck) issues exactly one WMPC receipt with a queued-then-sent
 * delivery; duplicate notifications cannot double-issue; unsettled
 * payments have no receipt; reads/resends are payer-scoped; history
 * enrichment and RRR retrieval behave; resend appends a new
 * delivery attempt instead of rewriting history. The receipt is
 * WMPC's confirmation — agency_receipt_reference stays NULL.
 */
const prisma = tenantPrisma();

const AGENCY_CODE = 'TEST-RCPT-AGENCY';
const FIXED_CODE = 'TEST-RCPT-FIXED';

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
let payerA2 = 0;
let payerB = 0;
let payerHist = 0;
let fixedServiceId = 0;
let priorConfig: { id: number; is_active: boolean; status: string; merchant_id: string | null } | null = null;
let notificationFloor = 0;
let keySeq = 0;

function fixture() {
  return new FixtureGovProvider(fixtureSyncCatalogue());
}

function nextKey(label: string): string {
  keySeq += 1;
  return `govrcpt-${label}-${keySeq}-${uniq()}`;
}

async function expectHttpError(promise: Promise<unknown>, statusCode: number, code: string) {
  const error = await promise.catch((caught) => caught);
  expect(error).toMatchObject({ statusCode, code });
  return error;
}

function initiateInput(overrides: { idempotencyKey: string; payerEmail?: string | null }) {
  return {
    serviceId: fixedServiceId,
    amount: null,
    currency: 'NGN',
    payer: { name: 'Ada Payer', email: overrides.payerEmail === undefined ? 'ada@example.com' : overrides.payerEmail, phone: null },
    customFields: { payer_name: 'Ada Payer' },
    idempotencyKey: overrides.idempotencyKey,
  };
}

async function sendNotification(
  provider: FixtureGovProvider,
  body: Record<string, unknown>,
) {
  const rawBody = JSON.stringify(body);
  const signature = signFixtureNotification(rawBody);
  return handleGovernmentNotification(
    { providerId: 'REMITA', rawBody, headers: { 'x-fixture-signature': signature } },
    { provider, signatureHeader: 'x-fixture-signature' },
  );
}

/** Initiate + settle PAID via signed notification. Returns the started view. */
async function initiateAndSettleViaNotification(payerId: number, label: string, payerEmail?: string | null) {
  const provider = fixture();
  const started = await initiateGovernmentPayment(
    payerId,
    initiateInput({ idempotencyKey: nextKey(label), payerEmail }),
    provider,
  );
  const body = {
    reference: started.reference,
    status: 'PAID',
    amount: '2500.00',
    currency: 'NGN',
    eventId: `evt-rcpt-${started.id}`,
  };
  const result = await sendNotification(provider, body);
  expect(result).toMatchObject({ outcome: 'PROCESSED', transactionId: started.id, status: 'PAID' });
  return { provider, started, body };
}

async function cleanupSuiteRows() {
  await prisma.governmentPaymentNotification.deleteMany({ where: { id: { gt: notificationFloor } } });
  // audit_logs rows are intentionally NOT deleted (append-only; none
  // of the runtime grants permit DELETE). Receipts/deliveries die
  // with their transactions via cascade.
  await prisma.governmentPaymentTransaction.deleteMany({
    where: { user_id: { in: [payerA, payerA2, payerB, payerHist] } },
  });
  await prisma.governmentService.deleteMany({
    where: { provider_service_code: { startsWith: 'TEST-RCPT-' } },
  });
  await prisma.governmentAgency.deleteMany({ where: { provider_code: AGENCY_CODE } });
  await prisma.user.deleteMany({ where: { id: { in: [payerA, payerA2, payerB, payerHist] } } });
  await prisma.tenant.deleteMany({ where: { id: { in: [tenantA, tenantB] } } });
}

describeDb('government receipts + history — real PostgreSQL/RLS', () => {
  beforeAll(async () => {
    for (const key of ENV_KEYS) {
      savedEnv[key] = process.env[key];
      delete process.env[key];
    }
    await ensureParentFixtures();

    const tag = uniq();
    const [tA, tB] = await Promise.all([
      prisma.tenant.create({ data: { name: `GovRcpt Alpha ${tag}`, slug: `govrcpt-alpha-${tag}` } }),
      prisma.tenant.create({ data: { name: `GovRcpt Beta ${tag}`, slug: `govrcpt-beta-${tag}` } }),
    ]);
    tenantA = tA.id;
    tenantB = tB.id;

    const customerRole = await prisma.role.findUniqueOrThrow({ where: { name: 'CUSTOMER' } });
    const mkUser = (email: string, tenantId: number) =>
      prisma.user.create({
        data: {
          email,
          first_name: 'GovRcpt',
          last_name: 'Tester',
          password_hash: 'x',
          role_id: customerRole.id,
          tenant_id: tenantId,
          email_verified: true,
          account_status: 'ACTIVE',
        },
        select: { id: true },
      });
    payerA = (await mkUser(`govrcpt-a-${tag}@example.test`, tenantA)).id;
    payerA2 = (await mkUser(`govrcpt-a2-${tag}@example.test`, tenantA)).id;
    payerB = (await mkUser(`govrcpt-b-${tag}@example.test`, tenantB)).id;
    payerHist = (await mkUser(`govrcpt-h-${tag}@example.test`, tenantA)).id;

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
        name: 'Test Receipt Agency',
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
    await prisma.governmentServiceField.create({
      data: { service_id: fixed.id, field_key: 'payer_name', label: 'Payer name', field_type: 'TEXT', required: true, sort_order: 1 },
    });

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

  itDb('notification PAID issues one WMPC receipt with a sent delivery; agency reference stays NULL', async () => {
    const { started } = await initiateAndSettleViaNotification(payerA, 'notify');

    const receipt = await prisma.governmentPaymentReceipt.findUnique({
      where: { transaction_id: started.id },
      include: { deliveries: true },
    });
    expect(receipt).not.toBeNull();
    expect(receipt?.receipt_number).toMatch(/^WMPC-GOV-[0-9A-F]{12}$/);
    expect(receipt?.receipt_number).not.toBe(started.reference);
    expect(receipt?.reference).toBe(started.reference);
    expect(receipt?.agency_receipt_reference).toBeNull();
    expect(receipt?.tenant_id).toBe(tenantA);
    expect(receipt?.user_id).toBe(payerA);
    // Prisma Decimal stringifies without scale; toFixed(2) reads the stored value.
    expect(receipt?.amount.toFixed(2)).toBe('2500.00');
    expect(receipt?.agency_name).toBe('Test Receipt Agency');
    expect(receipt?.service_name).toBe('Test fixed levy');
    expect(receipt?.deliveries).toHaveLength(1);
    expect(receipt?.deliveries[0]).toMatchObject({
      channel: 'EMAIL',
      status: 'SENT',
      attempts: 1,
      recipient_email: 'ada@example.com',
    });

    const view = await getGovernmentReceipt(payerA, started.id);
    expect(view.issuer).toBe('WMPC');
    expect(view.kind).toBe('WMPC_CONFIRMATION');
    expect(view.receiptNumber).toBe(receipt?.receipt_number);
    expect(view.amount).toBe('2500.00');
    expect(view.reference).toBe(started.reference);
    expect(view.agencyReceipt).toEqual({ reference: null, available: false });
    expect(view.statement).toContain("WMPC's confirmation");
    expect(view.agencyStatement.toLowerCase()).toContain('not an official agency receipt');
    expect(view.delivery?.status).toBe('SENT');
  });

  itDb('duplicate notification deliveries cannot double-issue the receipt', async () => {
    const { provider, started, body } = await initiateAndSettleViaNotification(payerA, 'dup');
    const duplicate = await sendNotification(provider, body);
    expect(duplicate.outcome).toBe('DUPLICATE');

    const receipts = await prisma.governmentPaymentReceipt.findMany({
      where: { transaction_id: started.id },
    });
    expect(receipts).toHaveLength(1);
    const deliveries = await prisma.governmentReceiptDelivery.findMany({
      where: { receipt_id: receipts[0].id },
    });
    expect(deliveries).toHaveLength(1);
  });

  itDb('recheck PAID issues the receipt inside the settlement, exactly once', async () => {
    const provider = fixture();
    const started = await initiateGovernmentPayment(
      payerA,
      initiateInput({ idempotencyKey: nextKey('recheck') }),
      provider,
    );
    const settled = await recheckGovernmentPayment(payerA, started.id, provider);
    expect(settled.status).toBe('PAID');

    const again = await recheckGovernmentPayment(payerA, started.id, provider);
    expect(again.status).toBe('PAID');

    const receipts = await prisma.governmentPaymentReceipt.findMany({
      where: { transaction_id: started.id },
    });
    expect(receipts).toHaveLength(1);
    const deliveries = await prisma.governmentReceiptDelivery.findMany({
      where: { receipt_id: receipts[0].id },
    });
    expect(deliveries).toHaveLength(1);
    expect(deliveries[0].status).toBe('SENT');
  });

  itDb('unsettled payments have no receipt: read and resend answer 409', async () => {
    const provider = fixture();
    const started = await initiateGovernmentPayment(
      payerA,
      initiateInput({ idempotencyKey: nextKey('pending') }),
      provider,
    );
    expect(started.status).toBe('PENDING');
    await expectHttpError(getGovernmentReceipt(payerA, started.id), 409, 'GOVERNMENT_RECEIPT_NOT_AVAILABLE');
    await expectHttpError(resendGovernmentReceipt(payerA, started.id), 409, 'GOVERNMENT_RECEIPT_NOT_AVAILABLE');
    const receipts = await prisma.governmentPaymentReceipt.findMany({
      where: { transaction_id: started.id },
    });
    expect(receipts).toHaveLength(0);
  });

  itDb('historically-PAID rows issue lazily on first receipt read (QUEUED, no dispatch on read)', async () => {
    const { started } = await initiateAndSettleViaNotification(payerA, 'lazy');
    const original = await prisma.governmentPaymentReceipt.findUniqueOrThrow({
      where: { transaction_id: started.id },
    });
    await prisma.governmentReceiptDelivery.deleteMany({ where: { receipt_id: original.id } });
    await prisma.governmentPaymentReceipt.delete({ where: { id: original.id } });

    const view = await getGovernmentReceipt(payerA, started.id);
    expect(view.receiptNumber).toMatch(/^WMPC-GOV-[0-9A-F]{12}$/);
    expect(view.delivery).toMatchObject({ channel: 'EMAIL', status: 'QUEUED', attempts: 0 });

    const again = await getGovernmentReceipt(payerA, started.id);
    expect(again.receiptNumber).toBe(view.receiptNumber);
  });

  itDb('receipt recipient falls back to the account email when the payer form omitted one', async () => {
    const { started } = await initiateAndSettleViaNotification(payerA, 'acctmail', null);
    const receipt = await prisma.governmentPaymentReceipt.findUniqueOrThrow({
      where: { transaction_id: started.id },
      include: { deliveries: true },
    });
    expect(receipt.payer_email).toMatch(/^govrcpt-a-/);
    expect(receipt.deliveries[0].recipient_email).toBe(receipt.payer_email);
    expect(receipt.deliveries[0].status).toBe('SENT');
  });

  itDb('receipt reads and resends are payer-scoped (404 across owners and tenants)', async () => {
    const { started } = await initiateAndSettleViaNotification(payerA, 'scope');
    await expectHttpError(getGovernmentReceipt(payerA2, started.id), 404, 'GOVERNMENT_PAYMENT_NOT_FOUND');
    await expectHttpError(getGovernmentReceipt(payerB, started.id), 404, 'GOVERNMENT_PAYMENT_NOT_FOUND');
    await expectHttpError(resendGovernmentReceipt(payerB, started.id), 404, 'GOVERNMENT_PAYMENT_NOT_FOUND');
    await expectHttpError(getGovernmentPaymentByReference(payerB, String(started.reference)), 404, 'GOVERNMENT_PAYMENT_NOT_FOUND');
    await expectHttpError(getGovernmentPaymentByReference(payerA, 'TEST-RRR-does-not-exist'), 404, 'GOVERNMENT_PAYMENT_NOT_FOUND');
  });

  itDb('RRR retrieval returns the transaction and its receipt for the owner', async () => {
    const { started } = await initiateAndSettleViaNotification(payerA, 'byref');
    const found = await getGovernmentPaymentByReference(payerA, String(started.reference));
    expect(found.transaction.id).toBe(started.id);
    expect(found.transaction.status).toBe('PAID');
    expect(found.transaction.reference).toBe(started.reference);
    expect(found.receipt).not.toBeNull();
    expect(found.receipt?.receiptNumber).toMatch(/^WMPC-GOV-/);

    const pendingProvider = fixture();
    const pending = await initiateGovernmentPayment(
      payerA,
      initiateInput({ idempotencyKey: nextKey('byrefpending') }),
      pendingProvider,
    );
    const foundPending = await getGovernmentPaymentByReference(payerA, String(pending.reference));
    expect(foundPending.transaction.status).toBe('PENDING');
    expect(foundPending.receipt).toBeNull();
  });

  itDb('history enriches rows with receipt availability and honours filters + pagination', async () => {
    const { started: paid } = await initiateAndSettleViaNotification(payerHist, 'histpaid');
    const provider = fixture();
    await initiateGovernmentPayment(payerHist, initiateInput({ idempotencyKey: nextKey('histp1') }), provider);
    await initiateGovernmentPayment(payerHist, initiateInput({ idempotencyKey: nextKey('histp2') }), provider);

    const page1 = await listGovernmentPaymentHistory(payerHist, { status: null, page: 1, limit: 2 });
    expect(page1.total).toBe(3);
    expect(page1.items).toHaveLength(2);

    const paidOnly = await listGovernmentPaymentHistory(payerHist, { status: 'PAID', page: 1, limit: 20 });
    expect(paidOnly.total).toBe(1);
    expect(paidOnly.items[0].id).toBe(paid.id);
    expect(paidOnly.items[0].receipt?.receiptNumber).toMatch(/^WMPC-GOV-/);
    expect(paidOnly.items[0].receipt?.agencyReceiptReference).toBeNull();

    const pendingOnly = await listGovernmentPaymentHistory(payerHist, { status: 'PENDING', page: 1, limit: 20 });
    expect(pendingOnly.total).toBe(2);
    expect(pendingOnly.items.every((item) => item.receipt === null)).toBe(true);
  });

  itDb('resend appends a new delivery attempt and dispatches it without rewriting history', async () => {
    const { started } = await initiateAndSettleViaNotification(payerA, 'resend');
    const afterFirst = await prisma.governmentPaymentReceipt.findUniqueOrThrow({
      where: { transaction_id: started.id },
      include: { deliveries: true },
    });
    expect(afterFirst.deliveries).toHaveLength(1);

    const view = await resendGovernmentReceipt(payerA, started.id);
    expect(view.receiptNumber).toBe(afterFirst.receipt_number);
    expect(view.delivery).toMatchObject({ channel: 'EMAIL', status: 'SENT', attempts: 1 });
    expect(view.delivery?.sentAt).not.toBeNull();

    const deliveries = await prisma.governmentReceiptDelivery.findMany({
      where: { receipt_id: afterFirst.id },
      orderBy: { id: 'asc' },
    });
    expect(deliveries).toHaveLength(2);
    expect(deliveries[0].status).toBe('SENT');
    expect(deliveries[1].status).toBe('SENT');
    expect(deliveries[1].id).toBeGreaterThan(deliveries[0].id);
  });
});
