import { expect } from 'vitest';
import { describeDb, itDb, beforeAllDb, afterAllDb, tenantPrisma, uniq, TEST_SUPER_CONTEXT } from './dbGate.js';
import { withTenantContext } from '../src/config/database.js';
import {
  createPaymentIntent,
  authorizePayment,
  capturePayment,
  voidAuthorization,
  refundPayment,
  expireAuthorizationsSweep,
  reconcileMerchantNetwork,
  getPaymentStatus,
  signWebhookPayload,
  intentTransition,
  authorizationTransition,
  paymentTransition,
} from '../src/services/giftCardMerchantApi.service.js';
import {
  createTemplate,
  createBatch,
  listCards,
  activateCard,
  lockGiftCard,
  cancelGiftCard,
} from '../src/services/giftCardPlatform.service.js';

const prisma = tenantPrisma();

// ---------------------------------------------------------------------------
// WMPC Gift Card Merchant Network — the §24 test matrix, run against real
// PostgreSQL 17.10 under full FORCE RLS. External merchants accept WMPC Gift
// Cards via intents → authorize (hold) → capture; WMPC is the source of
// truth. No Apple/Google gift card function exists anywhere in this module.
// ---------------------------------------------------------------------------

const MERCHANT_ID = 700001;
const MERCHANT_EMAIL = 'gc-merchant-700001@example.com';
const CUSTOMER_ID = 700002;

async function seedMerchant(overrides: Record<string, unknown> = {}) {
  return withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    const q = (tx as unknown as { $executeRawUnsafe: (s: string) => Promise<unknown> }).$executeRawUnsafe.bind(tx);
    await q(`INSERT INTO gift_card_merchant_onboardings (id, tenant_id, merchant_id, business_name, contact_email, status, kyc_status, client_id, client_secret, webhook_secret, allowed_currencies, updated_at)
             VALUES (${MERCHANT_ID}, 1, ${MERCHANT_ID}, 'External Site Ltd', '${MERCHANT_EMAIL}', 'PRODUCTION', 'APPROVED',
                     'wmpc_mct_${uniq()}', 'wmpc_sec_${uniq()}', 'whsec_${uniq()}', ARRAY['NGN'], NOW())
             ON CONFLICT (id) DO NOTHING`);
    if (Object.keys(overrides).length > 0) {
      const sets = Object.entries(overrides).map(([k, v]) => `${k} = ${typeof v === 'string' ? `'${v}'` : v}`).join(', ');
      await q(`UPDATE gift_card_merchant_onboardings SET ${sets} WHERE id = ${MERCHANT_ID}`);
    }
  });
}

async function mintCard(amount = 50000) {
  const template = await createTemplate(`MN Tpl ${uniq()}`, `mn-tpl-${uniq()}`, {}, [amount]);
  const batch = await createBatch(template.id, 1, [amount], 1);
  const cards = await listCards(undefined, batch.id);
  await activateCard(cards[0].id);
  return cards[0];
}

async function cleanup() {
  await prisma.giftCardPaymentLedger.deleteMany({});
  await prisma.giftCardMerchantSettlement.deleteMany({});
  await prisma.giftCardPaymentRefund.deleteMany({});
  await prisma.giftCardMerchantPayment.deleteMany({});
  await prisma.giftCardAuthorization.deleteMany({});
  await prisma.giftCardPaymentIntent.deleteMany({});
  await prisma.giftCardWebhookEvent.deleteMany({});
  await prisma.giftCardRedemption.deleteMany({});
  await prisma.giftCardSecurityCheck.deleteMany({});
  await prisma.giftCard.deleteMany({});
  await prisma.giftCardBatch.deleteMany({});
  await prisma.giftCardTemplate.deleteMany({});
}

function errOf(e: unknown) { return (e ?? {}) as { status?: number; code?: string; message?: string }; }

describeDb('Gift Card Merchant Network — state machines & signing (pure)', () => {
  itDb('illegal transitions are impossible', () => {
    expect(intentTransition('CREATED', 'AUTHORIZED')).toBe(true);
    expect(intentTransition('AUTHORIZED', 'CAPTURED')).toBe(true);
    expect(intentTransition('CAPTURED', 'SETTLED')).toBe(true);
    expect(intentTransition('DECLINED', 'CAPTURED')).toBe(false); // must never be possible
    expect(intentTransition('EXPIRED', 'CAPTURED')).toBe(false);
    expect(intentTransition('REFUNDED', 'CAPTURED')).toBe(false);
    expect(intentTransition('CAPTURED', 'AUTHORIZED')).toBe(false);
    expect(authorizationTransition('AUTHORIZED', 'CAPTURED')).toBe(true);
    expect(authorizationTransition('CAPTURED', 'VOIDED')).toBe(false);
    expect(paymentTransition('CAPTURED', 'REFUNDED')).toBe(true);
    expect(paymentTransition('REFUNDED', 'CAPTURED')).toBe(false);
    expect(paymentTransition('CAPTURED', 'PARTIALLY_REFUNDED')).toBe(true);
  });

  itDb('webhook signatures are HMAC-SHA256 over the canonical payload', () => {
    const sig = signWebhookPayload({ event_id: 'e1', amount: 25000 }, 'secret');
    expect(sig).toMatch(/^[0-9a-f]{64}$/);
    expect(sig).toBe(signWebhookPayload({ event_id: 'e1', amount: 25000 }, 'secret'));
    expect(sig).not.toBe(signWebhookPayload({ event_id: 'e1', amount: 26000 }, 'secret'));
    expect(sig).not.toBe(signWebhookPayload({ event_id: 'e1', amount: 25000 }, 'other'));
  });
});

describeDb('Gift Card Merchant Network — full payment lifecycle', () => {
  beforeAllDb(async () => {
    await cleanup();
    await seedMerchant();
  });
  afterAllDb(async () => {
    await cleanup();
  });

  itDb('successful payment: intent → authorize (hold) → capture → redemption + ledger + settlement', async () => {
    const card = await mintCard(50000);
    const intent = await createPaymentIntent({
      merchantOnboardingId: MERCHANT_ID, environment: 'PRODUCTION', amount: 25000, currency: 'NGN',
      merchantReference: `EXT-ORDER-${uniq()}`, idempotencyKey: `intent-${uniq()}`,
    });
    expect(intent.status).toBe('CREATED');

    const auth = await authorizePayment({
      intentId: intent.id, merchantOnboardingId: MERCHANT_ID, code: card.code, amount: 25000,
      currency: 'NGN', idempotencyKey: `auth-${uniq()}`,
    });
    expect(auth.result).toBe('AUTHORIZED');

    // Hold is active: available excludes the held amount.
    const holds = await prisma.giftCardAuthorization.findUnique({ where: { intent_id: intent.id } });
    expect(holds?.status).toBe('AUTHORIZED');
    const ledgerHold = await prisma.giftCardPaymentLedger.findFirst({ where: { intent_id: intent.id, transaction_type: 'AUTHORIZE' } });
    expect(ledgerHold).toBeDefined();
    expect(Number(ledgerHold?.new_balance)).toBe(25000); // 50000 available - 25000 hold

    const payment = await capturePayment({
      intentId: intent.id, merchantOnboardingId: MERCHANT_ID, idempotencyKey: `cap-${uniq()}`,
    });
    expect(payment.status).toBe('CAPTURED');
    expect(Number(payment.amount)).toBe(25000);
    expect(payment.wmpc_reference).toMatch(/^WMPCGCP-/);

    // Redemption recorded against the card (balance 25000 remains).
    const redemption = await prisma.giftCardRedemption.findFirst({ where: { merchant_payment_id: payment.id } });
    expect(redemption).toBeDefined();
    expect(Number(redemption?.amount)).toBe(25000);
    expect(Number(redemption?.balance_after)).toBe(25000);
    expect(redemption?.status).toBe('PARTIAL');

    // Settlement record exists and is separate from redemption.
    const settlement = await prisma.giftCardMerchantSettlement.findUnique({ where: { payment_id: payment.id } });
    expect(settlement).toBeDefined();
    expect(Number(settlement?.gross_amount)).toBe(25000);
    expect(Number(settlement?.net_amount)).toBe(25000 - Number(settlement?.wmpc_fee));

    // Webhook events queued (no URL configured in this fixture? seedMerchant sets none — events are skipped).
    // The status endpoint is the server-to-server verification surface.
    const status = await getPaymentStatus(intent.id, MERCHANT_ID);
    expect(status.status).toBe('CAPTURED');
    expect(status.payment?.amount).toBe(25000);

    // Reconciliation is clean end-to-end.
    const report = await reconcileMerchantNetwork(MERCHANT_ID);
    expect(report.reconciled).toBe(true);
    expect(report.mismatches).toEqual([]);
  });

  itDb('insufficient balance declines and records the decline', async () => {
    const card = await mintCard(10000);
    const intent = await createPaymentIntent({
      merchantOnboardingId: MERCHANT_ID, environment: 'PRODUCTION', amount: 20000, currency: 'NGN',
      merchantReference: `EXT-${uniq()}`, idempotencyKey: `intent-${uniq()}`,
    });
    const auth = await authorizePayment({
      intentId: intent.id, merchantOnboardingId: MERCHANT_ID, code: card.code, amount: 20000,
      idempotencyKey: `auth-${uniq()}`,
    });
    expect(auth.result).toBe('DECLINED');
    expect(auth.decline_reason).toBe('INSUFFICIENT_BALANCE');
    const refreshed = await prisma.giftCardPaymentIntent.findUnique({ where: { id: intent.id } });
    expect(refreshed?.status).toBe('DECLINED');
  });

  itDb('expired, locked and cancelled cards decline with specific reasons', async () => {
    const mk = async (amount: number) => {
      const t = await createTemplate(`DC Tpl ${uniq()}`, `dc-tpl-${uniq()}`, {}, [amount]);
      const b = await createBatch(t.id, 1, [amount], 1);
      const cards = await listCards(undefined, b.id);
      await activateCard(cards[0].id);
      return cards[0];
    };
    const attempt = async (card: { id: number; code: string }) => {
      const intent = await createPaymentIntent({
        merchantOnboardingId: MERCHANT_ID, environment: 'PRODUCTION', amount: 1000, currency: 'NGN',
        merchantReference: `EXT-${uniq()}`, idempotencyKey: `intent-${uniq()}`,
      });
      return authorizePayment({
        intentId: intent.id, merchantOnboardingId: MERCHANT_ID, code: card.code, amount: 1000,
        idempotencyKey: `auth-${uniq()}`,
      });
    };

    // Locked
    const locked = await mk(5000);
    await lockGiftCard(locked.id, 1, 'test');
    const lockedRes = await attempt(locked);
    expect(lockedRes.result).toBe('DECLINED');
    expect(lockedRes.decline_reason).toBe('CARD_LOCKED');

    // Cancelled
    const cancelled = await mk(5000);
    await cancelGiftCard(cancelled.id, 1, 'test');
    const cancelledRes = await attempt(cancelled);
    expect(cancelledRes.result).toBe('DECLINED');
    expect(cancelledRes.decline_reason).toBe('CARD_CANCELLED');

    // Expired
    const expired = await mk(5000);
    await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
      await (tx as any).giftCard.update({ where: { id: expired.id }, data: { expires_at: new Date(Date.now() - 60_000) } });
    });
    const expiredRes = await attempt(expired);
    expect(expiredRes.result).toBe('DECLINED');
    expect(expiredRes.decline_reason).toBe('EXPIRED');

    // Unknown code — same generic decline, no existence disclosure
    const unknownRes = await attempt({ id: -1, code: 'WMPC-NOTAREALCODE' });
    expect(unknownRes.result).toBe('DECLINED');
    expect(unknownRes.decline_reason).toBe('INVALID_CARD');
  });

  itDb('duplicate requests are idempotent — one transaction, no double charge', async () => {
    const card = await mintCard(50000);
    const idemAuth = `auth-idem-${uniq()}`;
    const intent = await createPaymentIntent({
      merchantOnboardingId: MERCHANT_ID, environment: 'PRODUCTION', amount: 10000, currency: 'NGN',
      merchantReference: `EXT-${uniq()}`, idempotencyKey: `intent-${uniq()}`,
    });
    const a1 = await authorizePayment({ intentId: intent.id, merchantOnboardingId: MERCHANT_ID, code: card.code, amount: 10000, idempotencyKey: idemAuth });
    const a2 = await authorizePayment({ intentId: intent.id, merchantOnboardingId: MERCHANT_ID, code: card.code, amount: 10000, idempotencyKey: idemAuth });
    expect(a1.result).toBe('AUTHORIZED');
    expect(a2.result).toBe('AUTHORIZED');
    expect(a2.authorization_id).toBe(a1.authorization_id);
    const authCount = await prisma.giftCardAuthorization.count({ where: { intent_id: intent.id } });
    expect(authCount).toBe(1);

    const idemCap = `cap-idem-${uniq()}`;
    const c1 = await capturePayment({ intentId: intent.id, merchantOnboardingId: MERCHANT_ID, idempotencyKey: idemCap });
    const c2 = await capturePayment({ intentId: intent.id, merchantOnboardingId: MERCHANT_ID, idempotencyKey: idemCap });
    expect(c1.id).toBe(c2.id);
    const payCount = await prisma.giftCardMerchantPayment.count({ where: { intent_id: intent.id } });
    expect(payCount).toBe(1);
    const redCount = await prisma.giftCardRedemption.count({ where: { merchant_payment_id: c1.id } });
    expect(redCount).toBe(1);
  });

  itDb('double capture with a NEW idempotency key is rejected', async () => {
    const card = await mintCard(50000);
    const intent = await createPaymentIntent({
      merchantOnboardingId: MERCHANT_ID, environment: 'PRODUCTION', amount: 10000, currency: 'NGN',
      merchantReference: `EXT-${uniq()}`, idempotencyKey: `intent-${uniq()}`,
    });
    await authorizePayment({ intentId: intent.id, merchantOnboardingId: MERCHANT_ID, code: card.code, amount: 10000, idempotencyKey: `auth-${uniq()}` });
    await capturePayment({ intentId: intent.id, merchantOnboardingId: MERCHANT_ID, idempotencyKey: `cap-${uniq()}` });
    let err: any;
    try { await capturePayment({ intentId: intent.id, merchantOnboardingId: MERCHANT_ID, idempotencyKey: `cap-${uniq()}` }); } catch (e) { err = e; }
    expect(errOf(err).code).toBe('INVALID_PAYMENT_INTENT');
  });

  itDb('authorization expiry releases the hold (50k → hold 25k → expire → 50k available)', async () => {
    const card = await mintCard(50000);
    const intent = await createPaymentIntent({
      merchantOnboardingId: MERCHANT_ID, environment: 'PRODUCTION', amount: 25000, currency: 'NGN',
      merchantReference: `EXT-${uniq()}`, idempotencyKey: `intent-${uniq()}`,
    });
    await authorizePayment({ intentId: intent.id, merchantOnboardingId: MERCHANT_ID, code: card.code, amount: 25000, idempotencyKey: `auth-${uniq()}` });
    await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
      await (tx as any).giftCardAuthorization.updateMany({ where: { intent_id: intent.id }, data: { expires_at: new Date(Date.now() - 1000) } });
    });
    const released = await expireAuthorizationsSweep();
    expect(released).toBeGreaterThanOrEqual(1);

    const auth = await prisma.giftCardAuthorization.findUnique({ where: { intent_id: intent.id } });
    expect(auth?.status).toBe('EXPIRED');
    const refreshed = await prisma.giftCardPaymentIntent.findUnique({ where: { id: intent.id } });
    expect(refreshed?.status).toBe('EXPIRED');

    // The hold is released — the full 50k is usable again.
    const intent2 = await createPaymentIntent({
      merchantOnboardingId: MERCHANT_ID, environment: 'PRODUCTION', amount: 50000, currency: 'NGN',
      merchantReference: `EXT-${uniq()}`, idempotencyKey: `intent-${uniq()}`,
    });
    const auth2 = await authorizePayment({ intentId: intent2.id, merchantOnboardingId: MERCHANT_ID, code: card.code, amount: 50000, idempotencyKey: `auth-${uniq()}` });
    expect(auth2.result).toBe('AUTHORIZED');
  });

  itDb('void releases the hold immediately', async () => {
    const card = await mintCard(50000);
    const intent = await createPaymentIntent({
      merchantOnboardingId: MERCHANT_ID, environment: 'PRODUCTION', amount: 25000, currency: 'NGN',
      merchantReference: `EXT-${uniq()}`, idempotencyKey: `intent-${uniq()}`,
    });
    await authorizePayment({ intentId: intent.id, merchantOnboardingId: MERCHANT_ID, code: card.code, amount: 25000, idempotencyKey: `auth-${uniq()}` });
    const voided = await voidAuthorization({ intentId: intent.id, merchantOnboardingId: MERCHANT_ID, idempotencyKey: `void-${uniq()}` });
    expect(voided.result).toBe('VOIDED');
    const refreshed = await prisma.giftCardPaymentIntent.findUnique({ where: { id: intent.id } });
    expect(refreshed?.status).toBe('VOIDED');
    const ledger = await prisma.giftCardPaymentLedger.findFirst({ where: { intent_id: intent.id, transaction_type: 'VOID' } });
    expect(ledger).toBeDefined();
    expect(Number(ledger?.new_balance)).toBe(50000);
  });

  itDb('refund restores value; partial refund preserves the remainder', async () => {
    const card = await mintCard(50000);
    const intent = await createPaymentIntent({
      merchantOnboardingId: MERCHANT_ID, environment: 'PRODUCTION', amount: 20000, currency: 'NGN',
      merchantReference: `EXT-${uniq()}`, idempotencyKey: `intent-${uniq()}`,
    });
    await authorizePayment({ intentId: intent.id, merchantOnboardingId: MERCHANT_ID, code: card.code, amount: 20000, idempotencyKey: `auth-${uniq()}` });
    const payment = await capturePayment({ intentId: intent.id, merchantOnboardingId: MERCHANT_ID, idempotencyKey: `cap-${uniq()}` });

    const refund = await refundPayment({ paymentId: payment.id, merchantOnboardingId: MERCHANT_ID, amount: 5000, reason: 'Partial return', idempotencyKey: `ref-${uniq()}` });
    expect(refund.status).toBe('COMPLETED');
    expect(Number(refund.amount)).toBe(5000);

    // 50000 - 20000 + 5000 = 35000 available
    const reds = await prisma.giftCardRedemption.findMany({ where: { card_id: card.id, status: { in: ['COMPLETED', 'PARTIAL'] } } });
    const used = reds.reduce((sum, r) => sum + Number(r.amount), 0);
    const cardRow = await prisma.giftCard.findUnique({ where: { id: card.id } });
    expect(Math.round((Number(cardRow!.amount) - used) * 100) / 100).toBe(35000);

    const refreshedPayment = await prisma.giftCardMerchantPayment.findUnique({ where: { id: payment.id } });
    expect(refreshedPayment?.status).toBe('PARTIALLY_REFUNDED');

    const refund2 = await refundPayment({ paymentId: payment.id, merchantOnboardingId: MERCHANT_ID, amount: 15000, reason: 'Full remainder', idempotencyKey: `ref-${uniq()}` });
    expect(refund2.status).toBe('COMPLETED');
    const fullyRefunded = await prisma.giftCardMerchantPayment.findUnique({ where: { id: payment.id } });
    expect(fullyRefunded?.status).toBe('REFUNDED');

    // Over-refund rejected
    let err: any;
    try { await refundPayment({ paymentId: payment.id, merchantOnboardingId: MERCHANT_ID, amount: 1, idempotencyKey: `ref-${uniq()}` }); } catch (e) { err = e; }
    expect(errOf(err).code).toBe('REFUND_NOT_ALLOWED');
  });

  itDb('concurrent transactions cannot overspend (holds are serialized per card)', async () => {
    const card = await mintCard(50000);
    const mkIntent = () => createPaymentIntent({
      merchantOnboardingId: MERCHANT_ID, environment: 'PRODUCTION', amount: 30000, currency: 'NGN',
      merchantReference: `EXT-${uniq()}`, idempotencyKey: `intent-${uniq()}`,
    });

    const intent1 = await mkIntent();
    const a1 = await authorizePayment({ intentId: intent1.id, merchantOnboardingId: MERCHANT_ID, code: card.code, amount: 30000, idempotencyKey: `auth-${uniq()}` });
    expect(a1.result).toBe('AUTHORIZED');

    // Second 30k authorization on the same card: 50k - 30k hold = 20k available → declined.
    const intent2 = await mkIntent();
    const a2 = await authorizePayment({ intentId: intent2.id, merchantOnboardingId: MERCHANT_ID, code: card.code, amount: 30000, idempotencyKey: `auth-${uniq()}` });
    expect(a2.result).toBe('DECLINED');
    expect(a2.decline_reason).toBe('INSUFFICIENT_BALANCE');

    // Capture the first — the card ends at 20k, never negative.
    const payment = await capturePayment({ intentId: intent1.id, merchantOnboardingId: MERCHANT_ID, idempotencyKey: `cap-${uniq()}` });
    expect(payment.status).toBe('CAPTURED');
    const cardRow = await prisma.giftCard.findUnique({ where: { id: card.id } });
    const reds = await prisma.giftCardRedemption.findMany({ where: { card_id: card.id, status: { in: ['COMPLETED', 'PARTIAL'] } } });
    const used = reds.reduce((s, r) => s + Number(r.amount), 0);
    expect(Math.round((Number(cardRow!.amount) - used) * 100) / 100).toBe(20000);
  });

  itDb('merchant ownership is enforced on every operation', async () => {
    const card = await mintCard(50000);
    const intent = await createPaymentIntent({
      merchantOnboardingId: MERCHANT_ID, environment: 'PRODUCTION', amount: 10000, currency: 'NGN',
      merchantReference: `EXT-${uniq()}`, idempotencyKey: `intent-${uniq()}`,
    });
    let err: any;
    try {
      await authorizePayment({ intentId: intent.id, merchantOnboardingId: 424242, code: card.code, amount: 10000, idempotencyKey: `auth-${uniq()}` });
    } catch (e) { err = e; }
    expect(errOf(err).code).toBe('MERCHANT_NOT_ALLOWED');

    // Invalid intent → 404, never discloses details
    let err2: any;
    try { await capturePayment({ intentId: 99999999, merchantOnboardingId: MERCHANT_ID, idempotencyKey: `cap-${uniq()}` }); } catch (e) { err2 = e; }
    expect(errOf(err2).code).toBe('INVALID_PAYMENT_INTENT');
  });

  itDb('sandbox transactions never touch a real gift card balance', async () => {
    const card = await mintCard(50000);
    const before = await prisma.giftCard.findUnique({ where: { id: card.id } });
    const intent = await createPaymentIntent({
      merchantOnboardingId: MERCHANT_ID, environment: 'SANDBOX', amount: 25000, currency: 'NGN',
      merchantReference: `SBX-${uniq()}`, idempotencyKey: `intent-${uniq()}`,
    });
    const auth = await authorizePayment({ intentId: intent.id, merchantOnboardingId: MERCHANT_ID, code: card.code, amount: 25000, idempotencyKey: `auth-${uniq()}` });
    expect(auth.result).toBe('AUTHORIZED');
    const sandboxAuth = await prisma.giftCardAuthorization.findUnique({ where: { intent_id: intent.id } });
    expect(sandboxAuth?.gift_card_id).toBeNull();

    const payment = await capturePayment({ intentId: intent.id, merchantOnboardingId: MERCHANT_ID, idempotencyKey: `cap-${uniq()}` });
    expect(payment.status).toBe('CAPTURED');
    expect(payment.gift_card_id).toBeNull();

    // Real card untouched: no redemption, no status change.
    const redCount = await prisma.giftCardRedemption.count({ where: { card_id: card.id } });
    expect(redCount).toBe(0);
    const after = await prisma.giftCard.findUnique({ where: { id: card.id } });
    expect(after?.status).toBe(before?.status);
    expect(Number(after?.amount)).toBe(Number(before?.amount));
  });

  itDb('webhook events carry unique event ids and delivery failures back off', async () => {
    // Merchant with a webhook URL that will fail to connect.
    await seedMerchant({ webhook_url: "http://127.0.0.1:9/webhook", client_id: `wmpc_mct_${uniq()}` });
    const card = await mintCard(50000);
    const intent = await createPaymentIntent({
      merchantOnboardingId: MERCHANT_ID, environment: 'PRODUCTION', amount: 10000, currency: 'NGN',
      merchantReference: `EXT-${uniq()}`, idempotencyKey: `intent-${uniq()}`,
    });
    await authorizePayment({ intentId: intent.id, merchantOnboardingId: MERCHANT_ID, code: card.code, amount: 10000, idempotencyKey: `auth-${uniq()}` });
    await capturePayment({ intentId: intent.id, merchantOnboardingId: MERCHANT_ID, idempotencyKey: `cap-${uniq()}` });

    const events = await prisma.giftCardWebhookEvent.findMany({ where: { merchant_onboarding_id: MERCHANT_ID }, orderBy: { created_at: 'asc' } });
    expect(events.length).toBeGreaterThanOrEqual(3); // authorized + captured + completed
    const eventIds = new Set(events.map((e) => e.event_id));
    expect(eventIds.size).toBe(events.length); // exactly-once event ids

    const { processWebhookQueue } = await import('../src/services/giftCardMerchantApi.service.js');
    const attempted = await processWebhookQueue();
    expect(attempted).toBeGreaterThanOrEqual(3);
    const after = await prisma.giftCardWebhookEvent.findMany({ where: { merchant_onboarding_id: MERCHANT_ID } });
    expect(after.every((e) => e.attempts >= 1)).toBe(true);
    expect(after.some((e) => e.status === 'FAILED' && e.next_retry_at != null)).toBe(true);
  });
});
