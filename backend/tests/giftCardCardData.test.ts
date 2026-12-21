import { expect } from 'vitest';
import { describeDb, itDb, beforeAllDb, afterAllDb, tenantPrisma, uniq, TEST_SUPER_CONTEXT } from './dbGate.js';
import { withTenantContext } from '../src/config/database.js';
import {
  createTemplate,
  createBatch,
  listCards,
  activateCard,
  lockGiftCard,
  cancelGiftCard,
  transferGiftCard,
} from '../src/services/giftCardPlatform.service.js';
import {
  giftCardPolicy,
  updateGiftCardPolicy,
  getCardInfo,
  getCardBalance,
  getCardTransactions,
  cardQrPayload,
  cardDisplayStatus,
  defaultCardExpiration,
  expireGiftCardsSweep,
} from '../src/services/giftCardCardData.service.js';
import { createPaymentIntent, authorizePayment, capturePayment } from '../src/services/giftCardMerchantApi.service.js';
import { validateCheckoutGiftCard } from '../src/services/giftCardCheckout.service.js';
import { redeemGiftCardToWallet } from '../src/services/giftCardWalletRedemption.service.js';
import fs from 'node:fs';
import path from 'node:path';

const prisma = tenantPrisma();

// ---------------------------------------------------------------------------
// WMPC Gift Card — complete card information & expiration (§28 matrix), run
// against real PostgreSQL 17.10 under full FORCE RLS.
// Every generated card must have: unique public ID, secure redemption,
// value, issue date, backend-enforced expiration date, accurate balance,
// partial redemption, and universal expiry enforcement (checkout, merchant
// API, wallet, transfer) — and must not depend on Apple/Google.
// ---------------------------------------------------------------------------

const OWNER = 810001;
const OTHER = 810002;
const MERCHANT = 810003;

async function seedUsers() {
  await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    const q = (tx as unknown as { $executeRawUnsafe: (s: string) => Promise<unknown> }).$executeRawUnsafe.bind(tx);
    await q(`INSERT INTO roles (id, name, updated_at) VALUES (9001, 'CUSTOMER', NOW()) ON CONFLICT DO NOTHING`);
    for (const [id, email] of [[OWNER, 'ccd-owner@example.com'], [OTHER, 'ccd-other@example.com']]) {
      await q(`INSERT INTO users (id, tenant_id, email, password_hash, first_name, last_name, role_id, updated_at)
               VALUES (${id}, 1, '${email}', 'x', 'Card', 'Data', (SELECT id FROM roles WHERE name = 'CUSTOMER' ORDER BY id LIMIT 1), NOW()) ON CONFLICT (id) DO NOTHING`);
    }
    await q(`INSERT INTO wallets (id, tenant_id, user_id, balance, updated_at) VALUES (810001, 1, ${OWNER}, 0, NOW()) ON CONFLICT (id) DO NOTHING`);
    await q(`INSERT INTO wallets (id, tenant_id, user_id, balance, updated_at) VALUES (810002, 1, ${OTHER}, 0, NOW()) ON CONFLICT (id) DO NOTHING`);
    await q(`INSERT INTO gift_card_merchant_onboardings (id, tenant_id, merchant_id, business_name, status, kyc_status, client_id, client_secret, webhook_secret, allowed_currencies, updated_at)
             VALUES (${MERCHANT}, 1, ${MERCHANT}, 'Card Data Merchant', 'PRODUCTION', 'APPROVED', 'wmpc_mct_${uniq()}', 'wmpc_sec_${uniq()}', 'whsec', ARRAY['NGN'], NOW())
             ON CONFLICT (id) DO NOTHING`);
  });
}

async function mintCard(amount = 50000, ownerId = OWNER) {
  const template = await createTemplate(`CD Tpl ${uniq()}`, `cd-tpl-${uniq()}`, {}, [amount]);
  const batch = await createBatch(template.id, 1, [amount], 1);
  const cards = await listCards(undefined, batch.id);
  await activateCard(cards[0].id);
  await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    await (tx as any).giftCard.update({ where: { id: cards[0].id }, data: { owner_id: ownerId } });
  });
  return cards[0];
}

function errOf(e: unknown) { return (e ?? {}) as { status?: number; code?: string; message?: string }; }

async function cleanupAll() {
  await prisma.giftCardWalletRedemption.deleteMany({});
  await prisma.giftCardPaymentLedger.deleteMany({});
  await prisma.giftCardMerchantSettlement.deleteMany({});
  await prisma.giftCardPaymentRefund.deleteMany({});
  await prisma.giftCardMerchantPayment.deleteMany({});
  await prisma.giftCardAuthorization.deleteMany({});
  await prisma.giftCardPaymentIntent.deleteMany({});
  await prisma.giftCardRedemption.deleteMany({});
  await prisma.giftCardSecurityCheck.deleteMany({});
  await prisma.giftCardLifecycleEvent.deleteMany({});
  await prisma.giftCard.deleteMany({});
  await prisma.giftCardBatch.deleteMany({});
  await prisma.giftCardTemplate.deleteMany({});
  await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    await (tx as any).wallet.updateMany({ where: { user_id: { in: [OWNER, OTHER] } }, data: { balance: 0 } });
    // Reset the admin-configurable gift card policy to defaults between runs.
    await (tx as any).platformSetting.deleteMany({ where: { key: { in: ['gift_card_expiration_months', 'gift_card_allow_no_expiration', 'gift_card_terms'] } } });
  });
}

describeDb('Card information — every generated card is complete (§28)', () => {
  beforeAllDb(async () => { await cleanupAll(); await seedUsers(); });
  afterAllDb(async () => { await cleanupAll(); });

  itDb('every generated card has a unique public card number, issue date and policy-driven expiration', async () => {
    const c1 = await mintCard(50000, OWNER);
    const c2 = await mintCard(50000, OWNER);

    const r1 = await prisma.giftCard.findUnique({ where: { id: c1.id } });
    const r2 = await prisma.giftCard.findUnique({ where: { id: c2.id } });
    expect(r1?.card_number).toMatch(/^WMPC-GC-[0-9A-F]{12}$/);
    expect(r2?.card_number).toMatch(/^WMPC-GC-[0-9A-F]{12}$/);
    expect(r1?.card_number).not.toBe(r2?.card_number); // unique
    expect(r1?.issued_at).toBeDefined();
    expect(r1?.expires_at).toBeDefined(); // mandatory by policy

    // Expiration matches the configured policy (default 12 months).
    const policy = await giftCardPolicy();
    expect(policy.expiration_months).toBe(12);
    expect(policy.allow_no_expiration).toBe(false);
    const issued = new Date(r1!.issued_at!);
    const expected = new Date(issued);
    expected.setMonth(expected.getMonth() + 12);
    const actual = new Date(r1!.expires_at!);
    expect(Math.abs(actual.getTime() - expected.getTime())).toBeLessThan(5 * 60 * 1000);
  });

  itDb('card info includes secure redemption handling and full identity', async () => {
    const card = await mintCard(50000, OWNER);
    const info = await getCardInfo(card.id, OWNER, 'CUSTOMER');
    expect(info.card_number).toMatch(/^WMPC-GC-/);
    expect(info.amount).toBe(50000);
    expect(info.balance).toBe(50000);
    expect(info.status).toBe('ACTIVE');
    expect(info.issued_at).toBeDefined();
    expect(info.expires_at).toBeDefined();
    expect(info.qr_payload).toContain(info.card_number);
    // The QR reference must NOT contain the redemption secret.
    expect(info.qr_payload).not.toContain(card.code);
    // Policy-driven content, not hard-coded.
    expect(info.policy.issuer_name).toContain('WINDELS Marketplace Community');
    expect(info.policy.security_warning).toContain('WMPC');
    expect(info.policy.redemption_instructions.length).toBeGreaterThanOrEqual(3);
    // Owner can reveal the code; a non-owner cannot even read the card.
    expect(info.code).toBe(card.code);
    let err: any;
    try { await getCardInfo(card.id, OTHER, 'CUSTOMER'); } catch (e) { err = e; }
    expect(errOf(err).code).toBe('GIFT_CARD_OWNERSHIP');
  });

  itDb('balance check returns original value, redeemed amount and remaining balance', async () => {
    const card = await mintCard(50000, OWNER);
    await prisma.giftCardRedemption.create({
      data: { tenant_id: 1, card_id: card.id, user_id: OWNER, amount: 15000, balance_after: 35000, status: 'PARTIAL' },
    });
    const bal = await getCardBalance(card.id, OWNER, 'CUSTOMER');
    expect(bal.amount).toBe(50000);
    expect(bal.balance).toBe(35000);
    expect(bal.redeemed_amount).toBe(15000);
    expect(bal.status).toBe('PARTIALLY_REDEEMED'); // display status
    expect((bal as Record<string, unknown>).code).toBeUndefined(); // no secret in balance check
  });

  itDb('transaction history is complete and owner-scoped', async () => {
    const card = await mintCard(50000, OWNER);
    await prisma.giftCardRedemption.create({
      data: { tenant_id: 1, card_id: card.id, user_id: OWNER, amount: 10000, balance_after: 40000, status: 'PARTIAL' },
    });
    const txns = await getCardTransactions(card.id, OWNER, 'CUSTOMER');
    expect(txns.redemptions.length).toBe(1);
    expect(txns.lifecycle_events.some((e) => e.event === 'ACTIVATED')).toBe(true);
    let err: any;
    try { await getCardTransactions(card.id, OTHER, 'CUSTOMER'); } catch (e) { err = e; }
    expect(errOf(err).code).toBe('GIFT_CARD_OWNERSHIP');
  });
});

describeDb('Expiration — backend-enforced everywhere (§9–§12, §22–§23)', () => {
  beforeAllDb(async () => { await cleanupAll(); await seedUsers(); });
  afterAllDb(async () => { await cleanupAll(); });

  async function expireCard(card: { id: number }) {
    await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
      await (tx as any).giftCard.update({ where: { id: card.id }, data: { expires_at: new Date(Date.now() - 60_000) } });
    });
  }

  itDb('expired cards are rejected by checkout, wallet redemption and transfer', async () => {
    const card = await mintCard(50000, OWNER);
    await expireCard(card);

    let e1: any;
    try { await validateCheckoutGiftCard({ code: card.code, amount: 1000, userId: OWNER }); } catch (e) { e1 = e; }
    expect(errOf(e1).code).toBe('GIFT_CARD_EXPIRED');

    let e2: any;
    try { await redeemGiftCardToWallet({ cardId: card.id, userId: OWNER, idempotencyKey: `gcr-${uniq()}` }); } catch (e) { e2 = e; }
    expect(errOf(e2).code).toBe('GIFT_CARD_EXPIRED');

    let e3: any;
    try { await transferGiftCard({ cardId: card.id, fromUserId: OWNER, toUserId: OTHER }); } catch (e) { e3 = e; }
    expect(errOf(e3).code).toBe('GIFT_CARD_EXPIRED');
  });

  itDb('the expiry sweep transitions ACTIVE → EXPIRED and records the lifecycle', async () => {
    const card = await mintCard(50000, OWNER);
    await expireCard(card);
    const swept = await expireGiftCardsSweep();
    expect(swept).toBeGreaterThanOrEqual(1);
    const after = await prisma.giftCard.findUnique({ where: { id: card.id } });
    expect(after?.status).toBe('EXPIRED');
    const events = await prisma.giftCardLifecycleEvent.findMany({ where: { card_id: card.id } });
    expect(events.some((e) => e.event === 'EXPIRED')).toBe(true);
  });

  itDb('a merchant capture after card expiration fails and releases the hold (§11)', async () => {
    const card = await mintCard(50000, OWNER);
    const intent = await createPaymentIntent({
      merchantOnboardingId: MERCHANT, environment: 'PRODUCTION', amount: 10000, currency: 'NGN',
      merchantReference: `CD-${uniq()}`, idempotencyKey: `intent-${uniq()}`,
    });
    const auth = await authorizePayment({
      intentId: intent.id, merchantOnboardingId: MERCHANT, code: card.code, amount: 10000,
      idempotencyKey: `auth-${uniq()}`,
    });
    expect(auth.result).toBe('AUTHORIZED');

    // Card expires AFTER authorization, BEFORE capture.
    await expireCard(card);
    let err: any;
    try { await capturePayment({ intentId: intent.id, merchantOnboardingId: MERCHANT, idempotencyKey: `cap-${uniq()}` }); } catch (e) { err = e; }
    expect(errOf(err).code).toBe('GIFT_CARD_EXPIRED');

    const hold = await prisma.giftCardAuthorization.findUnique({ where: { intent_id: intent.id } });
    expect(hold?.status).toBe('RELEASED');
    const refreshed = await prisma.giftCardPaymentIntent.findUnique({ where: { id: intent.id } });
    expect(refreshed?.status).toBe('FAILED');
    const payments = await prisma.giftCardMerchantPayment.count({ where: { intent_id: intent.id } });
    expect(payments).toBe(0); // no expired-card capture recorded
  });

  itDb('expired-card merchant authorization is declined with reason GIFT_CARD_EXPIRED', async () => {
    const card = await mintCard(50000, OWNER);
    await expireCard(card);
    const intent = await createPaymentIntent({
      merchantOnboardingId: MERCHANT, environment: 'PRODUCTION', amount: 10000, currency: 'NGN',
      merchantReference: `CD-${uniq()}`, idempotencyKey: `intent-${uniq()}`,
    });
    const res = await authorizePayment({
      intentId: intent.id, merchantOnboardingId: MERCHANT, code: card.code, amount: 10000,
      idempotencyKey: `auth-${uniq()}`,
    });
    expect(res.result).toBe('DECLINED');
    expect(res.decline_reason).toBe('EXPIRED');
  });

  itDb('admin policy changes the computed expiration (3 months, then custom)', async () => {
    await updateGiftCardPolicy(1, { expiration_months: 3 });
    const expiry = await defaultCardExpiration();
    const expected = new Date();
    expected.setMonth(expected.getMonth() + 3);
    expect(Math.abs(expiry!.getTime() - expected.getTime())).toBeLessThan(5 * 60 * 1000);

    const policy = await giftCardPolicy();
    expect(policy.expiration_months).toBe(3);

    // Null expiration requires the allow_no_expiration flag.
    let err: any;
    try { await updateGiftCardPolicy(1, { expiration_months: null }); } catch (e) { err = e; }
    expect(errOf(err).code).toBe('INVALID_POLICY');

    await updateGiftCardPolicy(1, { allow_no_expiration: true });
    await updateGiftCardPolicy(1, { expiration_months: null });
    const noExpiry = await defaultCardExpiration();
    expect(noExpiry).toBeNull();

    // Restore the default policy for the rest of the suite (finally-guarded
    // so a failure can never leak a no-expiration policy into later runs).
    try {
      await updateGiftCardPolicy(1, { allow_no_expiration: false, expiration_months: 12 });
    } catch {
      await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
        await (tx as any).platformSetting.deleteMany({ where: { key: { in: ['gift_card_expiration_months', 'gift_card_allow_no_expiration'] } } });
      });
    }
  });
});

describeDb('Card status & security invariants (§14–§16, §21)', () => {
  beforeAllDb(async () => { await cleanupAll(); await seedUsers(); });
  afterAllDb(async () => { await cleanupAll(); });

  itDb('display status covers PARTIALLY_REDEEMED and BALANCE_EXHAUSTED', () => {
    expect(cardDisplayStatus('ACTIVE', 35000, 50000)).toBe('PARTIALLY_REDEEMED');
    expect(cardDisplayStatus('ACTIVE', 0, 50000)).toBe('BALANCE_EXHAUSTED');
    expect(cardDisplayStatus('ACTIVE', 50000, 50000)).toBe('ACTIVE');
    expect(cardDisplayStatus('EXPIRED', 50000, 50000)).toBe('EXPIRED');
    expect(cardDisplayStatus('SUSPENDED', 50000, 50000)).toBe('SUSPENDED');
  });

  itDb('zero-balance cards cannot be overspent and become exhausted', async () => {
    const card = await mintCard(50000, OWNER);
    // Full spend through the wallet settlement path.
    const settlement = await redeemGiftCardToWallet({ cardId: card.id, userId: OWNER, idempotencyKey: `gcr-${uniq()}` });
    expect(settlement.status).toBe('COMPLETED');
    const after = await prisma.giftCard.findUnique({ where: { id: card.id } });
    expect(after?.status).toBe('REDEEMED');
    let err: any;
    try { await validateCheckoutGiftCard({ code: card.code, amount: 1, userId: OWNER }); } catch (e) { err = e; }
    expect(errOf(err).code).toBe('GIFT_CARD_UNAVAILABLE');
  });

  itDb('locked and cancelled cards cannot be redeemed at checkout', async () => {
    const locked = await mintCard(50000, OWNER);
    await lockGiftCard(locked.id, 1, 'test');
    let e1: any;
    try { await validateCheckoutGiftCard({ code: locked.code, amount: 1000, userId: OWNER }); } catch (e) { e1 = e; }
    expect(errOf(e1).code).toBe('GIFT_CARD_UNAVAILABLE');

    const cancelled = await mintCard(50000, OWNER);
    await cancelGiftCard(cancelled.id, 1, 'test');
    let e2: any;
    try { await validateCheckoutGiftCard({ code: cancelled.code, amount: 1000, userId: OWNER }); } catch (e) { e2 = e; }
    expect(errOf(e2).code).toBe('GIFT_CARD_UNAVAILABLE');
  });

  itDb('the module remains WMPC-native — no Apple/Google gift card infrastructure', () => {
    const src = fs.readFileSync(path.join(process.cwd(), 'src/services/giftCardCardData.service.ts'), 'utf8');
    expect(src).not.toMatch(/pkpass|itunes|apple_wallet|google_wallet|passkit|@apple|@google/i);
  });
});
