import { expect } from 'vitest';
import { describeDb, itDb, beforeAllDb, afterAllDb, tenantPrisma, uniq, TEST_SUPER_CONTEXT } from './dbGate.js';
import { withTenantContext } from '../src/config/database.js';
import {
  createTemplate,
  createBatch,
  listCards,
  activateCard,
} from '../src/services/giftCardPlatform.service.js';
import {
  setCardPin,
  changeCardPin,
  resetCardPin,
  unlockCardPin,
  checkCardPin,
  generateCardPin,
  hashCardPin,
  reloadGiftCard,
  listCardReloads,
  sendExpiryReminders,
  requestCorporateIssuance,
  approveCorporateIssuance,
  rejectCorporateIssuance,
  listProgramIssuances,
  setProgramKycStatus,
  forecastGiftCardBreakage,
  getCardInfo,
} from '../src/services/giftCardCardData.service.js';
import { validateCheckoutGiftCard } from '../src/services/giftCardCheckout.service.js';
import { redeemGiftCardToWallet } from '../src/services/giftCardWalletRedemption.service.js';
import { getWallet } from '../src/services/wallet.service.js';
import { createCorporateProgram } from '../src/services/giftCardPlatform.service.js';

const prisma = tenantPrisma();

// ---------------------------------------------------------------------------
// Gift card completion (session 35 continuation): PIN activation codes,
// reload/top-up, expiry reminders, corporate approval + AML/KYC, breakage
// forecasting. Run against real PostgreSQL 17.10 under full FORCE RLS.
// ---------------------------------------------------------------------------

const OWNER = 850001;
const OTHER = 850002;

async function seedUsers() {
  await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    const q = (tx as unknown as { $executeRawUnsafe: (s: string) => Promise<unknown> }).$executeRawUnsafe.bind(tx);
    await q(`INSERT INTO roles (id, name, updated_at) VALUES (9001, 'CUSTOMER', NOW()) ON CONFLICT DO NOTHING`);
    for (const [id, email] of [[OWNER, 'comp-owner@example.com'], [OTHER, 'comp-other@example.com']]) {
      await q(`INSERT INTO users (id, tenant_id, email, password_hash, first_name, last_name, role_id, updated_at)
               VALUES (${id}, 1, '${email}', 'x', 'Gift', 'Complete', (SELECT id FROM roles WHERE name = 'CUSTOMER' ORDER BY id LIMIT 1), NOW()) ON CONFLICT (id) DO NOTHING`);
    }
    await q(`INSERT INTO wallets (id, tenant_id, user_id, balance, updated_at) VALUES (850001, 1, ${OWNER}, 200000, NOW())
             ON CONFLICT (id) DO UPDATE SET balance = 200000`);
  });
}

async function mintOwned(amount = 50000, ownerId = OWNER) {
  const template = await createTemplate(`CM Tpl ${uniq()}`, `cm-tpl-${uniq()}`, {}, [amount]);
  const batch = await createBatch(template.id, 1, [amount], 1);
  const cards = await listCards(undefined, batch.id);
  await activateCard(cards[0].id);
  await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    await (tx as any).giftCard.update({ where: { id: cards[0].id }, data: { owner_id: ownerId } });
  });
  return cards[0];
}

function errOf(e: unknown) { return (e ?? {}) as { status?: number; code?: string; message?: string }; }

async function cleanup() {
  await prisma.giftCardBreakageForecast.deleteMany({});
  await prisma.giftCardProgramIssuance.deleteMany({});
  await prisma.giftCardReload.deleteMany({});
  await prisma.giftCardWalletRedemption.deleteMany({});
  await prisma.giftCardRedemption.deleteMany({});
  await prisma.giftCardRedemptionAttempt.deleteMany({});
  await prisma.giftCardSecurityCheck.deleteMany({});
  await prisma.giftCardLifecycleEvent.deleteMany({});
  await prisma.giftCard.deleteMany({});
  await prisma.giftCardBatch.deleteMany({});
  await prisma.giftCardTemplate.deleteMany({});
  await prisma.corporateGiftCardProgram.deleteMany({});
  await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    await (tx as any).wallet.updateMany({ where: { user_id: { in: [OWNER, OTHER] } }, data: { balance: 200000 } });
  });
}

describeDb('PIN activation codes — set, verify, enforce, reset', () => {
  beforeAllDb(async () => { await cleanup(); await seedUsers(); });
  afterAllDb(async () => { await cleanup(); });

  itDb('PINs are stored as hashes — never plaintext', async () => {
    const card = await mintOwned();
    await setCardPin(card.id, OWNER, '2468');
    const row = await prisma.giftCard.findUnique({ where: { id: card.id } });
    expect(row?.pin_hash).toBeDefined();
    expect(row?.pin_hash).not.toBe('2468');
    expect(row?.pin_hash).toBe(hashCardPin('2468'));
    expect(generateCardPin()).toMatch(/^\d{4}$/);
  });

  itDb('PIN-protected cards require the PIN at checkout, wallet settlement and merchant authorize', async () => {
    const card = await mintOwned();
    await setCardPin(card.id, OWNER, '1111');

    let e1: any;
    try { await validateCheckoutGiftCard({ code: card.code, amount: 1000, userId: OWNER }); } catch (e) { e1 = e; }
    expect(errOf(e1).code).toBe('GIFT_CARD_PIN_REQUIRED');
    let e2: any;
    try { await validateCheckoutGiftCard({ code: card.code, amount: 1000, userId: OWNER, pin: '9999' }); } catch (e) { e2 = e; }
    expect(errOf(e2).code).toBe('GIFT_CARD_PIN_INVALID');
    const ok = await validateCheckoutGiftCard({ code: card.code, amount: 1000, userId: OWNER, pin: '1111' });
    expect(ok.balance).toBe(50000);

    let e3: any;
    try { await redeemGiftCardToWallet({ cardId: card.id, userId: OWNER, idempotencyKey: `gcr-${uniq()}` }); } catch (e) { e3 = e; }
    expect(errOf(e3).code).toBe('GIFT_CARD_PIN_REQUIRED');
    const settlement = await redeemGiftCardToWallet({ cardId: card.id, userId: OWNER, idempotencyKey: `gcr-${uniq()}`, pin: '1111' });
    expect(settlement.status).toBe('COMPLETED');
  });

  itDb('changing the PIN requires the current PIN', async () => {
    const card = await mintOwned();
    await setCardPin(card.id, OWNER, '2222');
    let err: any;
    try { await changeCardPin(card.id, OWNER, '0000', '3333'); } catch (e) { err = e; }
    expect(errOf(err).code).toBe('GIFT_CARD_PIN_INVALID');
    await changeCardPin(card.id, OWNER, '2222', '3333');
    const info = await validateCheckoutGiftCard({ code: card.code, amount: 1, userId: OWNER, pin: '3333' });
    expect(info.balance).toBe(50000);
  });

  itDb('5 failed PIN attempts suspend the card (velocity guard); admin unlock restores', async () => {
    const card = await mintOwned();
    await setCardPin(card.id, OWNER, '4444');
    for (let i = 0; i < 5; i++) {
      let err: any;
      try { await checkCardPin(card.id, '0000'); } catch (e) { err = e; }
      expect(errOf(err).code).toBe('GIFT_CARD_PIN_INVALID');
    }
    const row = await prisma.giftCard.findUnique({ where: { id: card.id } });
    expect(row?.status).toBe('SUSPENDED');
    const attempts = await prisma.giftCardRedemptionAttempt.count({ where: { card_id: card.id, failure_reason: 'PIN_INVALID' } });
    expect(attempts).toBeGreaterThanOrEqual(5);

    await unlockCardPin(card.id, 1);
    const unlocked = await prisma.giftCard.findUnique({ where: { id: card.id } });
    expect(unlocked?.status).toBe('ACTIVE');
    expect(unlocked?.pin_failed_attempts).toBe(0);
  });

  itDb('admin PIN reset returns the new PIN once and it verifies', async () => {
    const card = await mintOwned();
    await setCardPin(card.id, OWNER, '5555');
    const reset = await resetCardPin(card.id, 1);
    expect(reset.pin).toMatch(/^\d{4}$/);
    const row = await prisma.giftCard.findUnique({ where: { id: card.id } });
    expect(row?.pin_hash).toBe(hashCardPin(reset.pin));
    const ok = await validateCheckoutGiftCard({ code: card.code, amount: 1, userId: OWNER, pin: reset.pin });
    expect(ok.balance).toBe(50000);
  });

  itDb('only the owner can set a PIN', async () => {
    const card = await mintOwned();
    let err: any;
    try { await setCardPin(card.id, OTHER, '1234'); } catch (e) { err = e; }
    expect(errOf(err).code).toBe('GIFT_CARD_OWNERSHIP');
  });
});

describeDb('Reload / top-up — wallet-funded and platform-funded', () => {
  beforeAllDb(async () => { await cleanup(); await seedUsers(); });
  afterAllDb(async () => { await cleanup(); });

  itDb('owner wallet reload increases the available balance and records both ledgers', async () => {
    const card = await mintOwned(30000, OWNER);
    const walletBefore = await getWallet(OWNER);
    const reload = await reloadGiftCard({
      cardId: card.id, payerUserId: OWNER, actorId: OWNER, amount: 20000,
      idempotencyKey: `reload-${uniq()}`, fundingSource: 'USER_WALLET', reason: 'Top-up',
    });
    expect(reload.status ?? reload).toBeDefined();
    expect(Number(reload.amount)).toBe(20000);

    const info = await getCardInfo(card.id, OWNER, 'CUSTOMER');
    expect(info.amount).toBe(50000); // 30000 + 20000
    expect(info.balance).toBe(50000);
    const row = await prisma.giftCard.findUnique({ where: { id: card.id } });
    expect(Number(row?.reloaded_amount)).toBe(20000);

    const walletAfter = await getWallet(OWNER);
    expect(Number(walletAfter?.balance)).toBe(Math.round((Number(walletBefore?.balance) - 20000) * 100) / 100);

    const reloads = await listCardReloads(card.id);
    expect(reloads.length).toBe(1);
    expect(reloads[0].funding_source).toBe('USER_WALLET');
  });

  itDb('reloads are idempotent by key and platform-funded reloads are admin-audited', async () => {
    const card = await mintOwned(10000, OWNER);
    const key = `reload-${uniq()}`;
    const r1 = await reloadGiftCard({ cardId: card.id, actorId: 1, amount: 5000, idempotencyKey: key, fundingSource: 'PLATFORM', reason: 'Promotional' });
    const r2 = await reloadGiftCard({ cardId: card.id, actorId: 1, amount: 5000, idempotencyKey: key, fundingSource: 'PLATFORM', reason: 'Promotional' });
    expect(r2.replay).toBe(true);
    expect(r2.reference).toBe(r1.reference);
    const row = await prisma.giftCard.findUnique({ where: { id: card.id } });
    expect(Number(row?.amount)).toBe(15000);
    expect(Number(row?.reloaded_amount)).toBe(5000); // exactly one reload
  });

  itDb('redeemed or expired cards reject reloads', async () => {
    const card = await mintOwned(10000, OWNER);
    await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
      await (tx as any).giftCard.update({ where: { id: card.id }, data: { status: 'EXPIRED' } });
    });
    let err: any;
    try { await reloadGiftCard({ cardId: card.id, actorId: 1, amount: 1000, idempotencyKey: `r-${uniq()}`, fundingSource: 'PLATFORM' }); } catch (e) { err = e; }
    expect(errOf(err).code).toBe('INVALID_TRANSITION');
  });
});

describeDb('Expiry reminders — one per card per window', () => {
  beforeAllDb(async () => { await cleanup(); await seedUsers(); });
  afterAllDb(async () => { await cleanup(); });

  itDb('sends at most one reminder per card (guarded claim)', async () => {
    const card = await mintOwned(10000, OWNER);
    await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
      await (tx as any).giftCard.update({ where: { id: card.id }, data: { expires_at: new Date(Date.now() + 3 * 86_400_000) } });
    });
    const sent = await sendExpiryReminders(new Date());
    expect(sent).toBeGreaterThanOrEqual(1);
    const row = await prisma.giftCard.findUnique({ where: { id: card.id } });
    expect(row?.expiry_reminder_sent_at).toBeDefined();
    const sentAgain = await sendExpiryReminders(new Date());
    expect(sentAgain).toBe(0); // no duplicates
  });
});

describeDb('Corporate approval workflow + AML/KYC + budget enforcement', () => {
  beforeAllDb(async () => { await cleanup(); await seedUsers(); });
  afterAllDb(async () => { await cleanup(); });

  itDb('approval-required programs mint the card only after admin approval (guarded budget claim)', async () => {
    const program = await createCorporateProgram(`Approval Prog ${uniq()}`, 200000, 'rewards');
    await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
      await (tx as any).corporateGiftCardProgram.update({ where: { id: program.id }, data: { requires_approval: true } });
    });
    const issuance = await requestCorporateIssuance({ programId: program.id, amount: 50000, recipientEmail: 'emp@corp.example.com', requestedBy: 1 });
    expect(issuance.status).toBe('PENDING_APPROVAL');
    expect(issuance.card_id).toBeNull();

    const approved = await approveCorporateIssuance(issuance.id, 1);
    expect(approved.status).toBe('ISSUED');
    expect(approved.card_code).toMatch(/^WMPC-/);
    expect(approved.card_id).toBeDefined();

    const prog = await prisma.corporateGiftCardProgram.findUnique({ where: { id: program.id } });
    expect(Number(prog?.spent)).toBe(50000);

    const card = await prisma.giftCard.findUnique({ where: { id: approved.card_id! } });
    expect(card?.status).toBe('ACTIVE');
    expect(Number(card?.amount)).toBe(50000);

    // Budget enforcement: over-budget requests fail with no card minted.
    let err: any;
    try { await requestCorporateIssuance({ programId: program.id, amount: 300000, requestedBy: 1 }); } catch (e) { err = e; }
    expect(errOf(err).code).toBe('BUDGET_EXCEEDED');

    // Rejection path.
    const second = await requestCorporateIssuance({ programId: program.id, amount: 10000, requestedBy: 1 });
    const rejected = await rejectCorporateIssuance(second.id, 1, 'Wrong recipient');
    expect(rejected.status).toBe('REJECTED');
    const issuances = await listProgramIssuances(program.id);
    expect(issuances.some((i) => i.status === 'REJECTED')).toBe(true);
  });

  itDb('AML threshold blocks issuance until corporate KYC is approved', async () => {
    const program = await createCorporateProgram(`AML Prog ${uniq()}`, 10_000_000, 'incentives');
    await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
      await (tx as any).corporateGiftCardProgram.update({ where: { id: program.id }, data: { aml_threshold: 2_000_000, kyc_status: 'PENDING' } });
    });
    let err: any;
    try { await requestCorporateIssuance({ programId: program.id, amount: 2_500_000, requestedBy: 1 }); } catch (e) { err = e; }
    expect(errOf(err).code).toBe('KYC_REQUIRED');

    await setProgramKycStatus(program.id, 'APPROVED', 1);
    const issuance = await requestCorporateIssuance({ programId: program.id, amount: 2_500_000, requestedBy: 1 });
    expect(issuance.status).toBe('ISSUED'); // auto-approved (requires_approval false)
  });
});

describeDb('Breakage forecasting — deterministic unused-balance prediction', () => {
  beforeAllDb(async () => { await cleanup(); await seedUsers(); });
  afterAllDb(async () => { await cleanup(); });

  itDb('forecasts outstanding balance, expected redemptions and breakage', async () => {
    await mintOwned(100000, OWNER);
    const forecast = await forecastGiftCardBreakage();
    expect(forecast.card_count).toBeGreaterThanOrEqual(1);
    expect(forecast.total_outstanding).toBeGreaterThanOrEqual(100000);
    expect(forecast.expected_redemptions).toBeGreaterThan(0);
    expect(forecast.expected_redemptions).toBeLessThanOrEqual(forecast.total_outstanding);
    expect(Math.abs((forecast.expected_redemptions + forecast.forecast_breakage) - forecast.total_outstanding)).toBeLessThan(1);
    expect(forecast.redemption_rate_assumption).toBeGreaterThan(0);
    const snapshots = await prisma.giftCardBreakageForecast.count();
    expect(snapshots).toBeGreaterThanOrEqual(1);
  });
});
