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
} from '../src/services/giftCardPlatform.service.js';
import {
  redeemGiftCardToWallet,
  listMyGiftCards,
  listWalletRedemptions,
  reverseWalletRedemption,
  reconcileWalletRedemptions,
} from '../src/services/giftCardWalletRedemption.service.js';
import { validateCheckoutGiftCard } from '../src/services/giftCardCheckout.service.js';
import { withdrawFromWallet, getWallet, getTransactionHistory } from '../src/services/wallet.service.js';
import fs from 'node:fs';
import path from 'node:path';

const prisma = tenantPrisma();

// ---------------------------------------------------------------------------
// WMPC Gift Card → WMPC Wallet Settlement — the §23 acceptance matrix, run
// against real PostgreSQL 17.10 under full FORCE RLS. Full-balance atomic
// conversion: gift card ledger DEBIT ↔ wallet ledger CREDIT, linked through
// gift_card_wallet_redemptions. WMPC-native — no Apple/Google involvement.
// ---------------------------------------------------------------------------

const OWNER = 800001;
const OTHER = 800002;
const NO_WALLET_OWNER = 800003;

async function seedUsers() {
  await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    const q = (tx as unknown as { $executeRawUnsafe: (s: string) => Promise<unknown> }).$executeRawUnsafe.bind(tx);
    await q(`INSERT INTO roles (id, name, updated_at) VALUES (9001, 'CUSTOMER', NOW()) ON CONFLICT DO NOTHING`);
    for (const [id, email] of [[OWNER, 'gcw-owner@example.com'], [OTHER, 'gcw-other@example.com'], [NO_WALLET_OWNER, 'gcw-nowallet@example.com']]) {
      await q(`INSERT INTO users (id, tenant_id, email, password_hash, first_name, last_name, role_id, updated_at)
               VALUES (${id}, 1, '${email}', 'x', 'Gift', 'Wallet', (SELECT id FROM roles WHERE name = 'CUSTOMER' ORDER BY id LIMIT 1), NOW()) ON CONFLICT (id) DO NOTHING`);
    }
    // Wallets: owner + other only (no wallet for NO_WALLET_OWNER).
    await q(`INSERT INTO wallets (id, tenant_id, user_id, balance, updated_at) VALUES (800001, 1, ${OWNER}, 0, NOW()) ON CONFLICT (id) DO NOTHING`);
    await q(`INSERT INTO wallets (id, tenant_id, user_id, balance, updated_at) VALUES (800002, 1, ${OTHER}, 0, NOW()) ON CONFLICT (id) DO NOTHING`);
  });
}

async function resetWallet(userId: number) {
  await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    await (tx as any).wallet.updateMany({ where: { user_id: userId }, data: { balance: 0, is_frozen: false } });
  });
}

async function mintOwnedCard(amount = 100000, ownerId = OWNER, opts: { currency?: string; expiresInMs?: number } = {}) {
  const template = await createTemplate(`WS Tpl ${uniq()}`, `ws-tpl-${uniq()}`, {}, [amount]);
  const batch = await createBatch(template.id, 1, [amount], 1);
  const cards = await listCards(undefined, batch.id);
  const card = cards[0];
  await activateCard(card.id);
  await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    const data: Record<string, unknown> = { owner_id: ownerId };
    if (opts.currency) data.currency = opts.currency;
    if (opts.expiresInMs !== undefined) data.expires_at = new Date(Date.now() + opts.expiresInMs);
    await (tx as any).giftCard.update({ where: { id: card.id }, data });
  });
  return card;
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
  await prisma.walletLedger.deleteMany({ where: { wallet_id: { in: [800001, 800002] } } });
  await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    await (tx as any).wallet.updateMany({ where: { user_id: { in: [OWNER, OTHER] } }, data: { balance: 0 } });
  });
}

describeDb('Gift Card → Wallet Settlement — happy path & full balance', () => {
  beforeAllDb(async () => { await cleanupAll(); await seedUsers(); });
  afterAllDb(async () => { await cleanupAll(); });

  itDb('valid owner redemption settles the FULL balance into the WMPC Wallet', async () => {
    await resetWallet(OWNER);
    const card = await mintOwnedCard(100000, OWNER);
    const settlement = await redeemGiftCardToWallet({ cardId: card.id, userId: OWNER, idempotencyKey: `gcr-${uniq()}` });

    expect(settlement.status).toBe('COMPLETED');
    expect(Number(settlement.amount)).toBe(100000);
    expect(settlement.reference).toMatch(/^WMPC-GCR-[0-9A-F]{12}$/);

    // Wallet credit — ledger-based, category GIFT_CARD_REDEMPTION.
    const wallet = await getWallet(OWNER);
    expect(Number(wallet?.balance)).toBe(100000);
    const ledger = await prisma.walletLedger.findUnique({ where: { reference: settlement.reference } });
    expect(ledger).toBeDefined();
    expect(ledger?.type).toBe('CREDIT');
    expect(ledger?.category).toBe('GIFT_CARD_REDEMPTION');
    expect(Number(ledger?.amount)).toBe(100000);

    // Gift-card ledger DEBIT: full balance consumed, card terminal.
    const cardAfter = await prisma.giftCard.findUnique({ where: { id: card.id } });
    expect(cardAfter?.status).toBe('REDEEMED');
    const redemption = await prisma.giftCardRedemption.findUnique({ where: { id: settlement.redemption_id! } });
    expect(redemption).toBeDefined();
    expect(Number(redemption?.amount)).toBe(100000);
    expect(Number(redemption?.balance_after)).toBe(0);

    // Traceable link exists between the two ledgers.
    const link = await prisma.giftCardWalletRedemption.findUnique({ where: { id: settlement.id } });
    expect(link?.wallet_ledger_id).toBe(ledger?.id);
    expect(link?.redemption_id).toBe(redemption?.id);

    // The card can no longer be used at checkout or anywhere else.
    let err: any;
    try { await validateCheckoutGiftCard({ code: card.code, amount: 1, userId: OWNER }); } catch (e) { err = e; }
    expect(errOf(err).code).toBe('GIFT_CARD_UNAVAILABLE');

    // Owner-facing list shows balance 0 + settlement reference.
    const mine = await listMyGiftCards(OWNER);
    const mineCard = mine.find((c) => c.id === card.id);
    expect(mineCard?.balance).toBe(0);
    expect(mineCard?.wallet_settlement?.reference).toBe(settlement.reference);

    // Gift card transaction history records "Redeemed to WMPC Wallet".
    const events = await prisma.giftCardLifecycleEvent.findMany({ where: { card_id: card.id } });
    expect(events.some((e) => e.event === 'WALLET_REDEEMED')).toBe(true);

    // Wallet transaction history shows the credit.
    const history = await getTransactionHistory(OWNER, 1, 50);
    expect(history.transactions.some((h) => h.reference === settlement.reference)).toBe(true);
  });

  itDb('wallet funds remain usable for later payments', async () => {
    await resetWallet(OWNER);
    const card = await mintOwnedCard(50000, OWNER);
    await redeemGiftCardToWallet({ cardId: card.id, userId: OWNER, idempotencyKey: `gcr-${uniq()}` });

    const wallet = await getWallet(OWNER);
    expect(Number(wallet?.balance)).toBe(50000);

    // Later purchase #1: ₦20,000
    await withdrawFromWallet(OWNER, 20000, 'bank', `WDR-${uniq()}`);
    const after1 = await getWallet(OWNER);
    expect(Number(after1?.balance)).toBe(30000);

    // Later purchase #2: ₦5,000
    await withdrawFromWallet(OWNER, 5000, 'bank', `WDR-${uniq()}`);
    const after2 = await getWallet(OWNER);
    expect(Number(after2?.balance)).toBe(25000);
  });
});

describeDb('Gift Card → Wallet Settlement — double-spend protection', () => {
  beforeAllDb(async () => { await cleanupAll(); await seedUsers(); });
  afterAllDb(async () => { await cleanupAll(); });

  itDb('a second redemption with a new key is rejected as ALREADY_REDEEMED', async () => {
    const card = await mintOwnedCard(100000, OWNER);
    const first = await redeemGiftCardToWallet({ cardId: card.id, userId: OWNER, idempotencyKey: `gcr-${uniq()}` });
    expect(first.status).toBe('COMPLETED');

    let err: any;
    try { await redeemGiftCardToWallet({ cardId: card.id, userId: OWNER, idempotencyKey: `gcr-${uniq()}` }); } catch (e) { err = e; }
    expect(errOf(err).code).toBe('ALREADY_REDEEMED');

    const wallet = await getWallet(OWNER);
    expect(Number(wallet?.balance)).toBe(100000); // credited exactly once
  });

  itDb('retrying the SAME idempotency key replays the original settlement', async () => {
    await resetWallet(OWNER);
    const card = await mintOwnedCard(50000, OWNER);
    const key = `gcr-${uniq()}`;
    const first = await redeemGiftCardToWallet({ cardId: card.id, userId: OWNER, idempotencyKey: key });
    const replay = await redeemGiftCardToWallet({ cardId: card.id, userId: OWNER, idempotencyKey: key });

    expect(replay.replay).toBe(true);
    expect(replay.reference).toBe(first.reference);
    const wallet = await getWallet(OWNER);
    expect(Number(wallet?.balance)).toBe(50000); // one credit only
  });

  itDb('concurrent redemptions cannot double-credit the wallet', async () => {
    await resetWallet(OWNER);
    const card = await mintOwnedCard(100000, OWNER);
    const results = await Promise.allSettled([
      redeemGiftCardToWallet({ cardId: card.id, userId: OWNER, idempotencyKey: `gcr-a-${uniq()}` }),
      redeemGiftCardToWallet({ cardId: card.id, userId: OWNER, idempotencyKey: `gcr-b-${uniq()}` }),
    ]);
    const fulfilled = results.filter((r) => r.status === 'fulfilled');
    const rejected = results.filter((r) => r.status === 'rejected');
    expect(fulfilled.length).toBe(1);
    expect(rejected.length).toBe(1);

    const wallet = await getWallet(OWNER);
    expect(Number(wallet?.balance)).toBe(100000);
    const completed = await prisma.giftCardWalletRedemption.count({ where: { card_id: card.id, status: 'COMPLETED' } });
    expect(completed).toBe(1);
  });
});

describeDb('Gift Card → Wallet Settlement — rejection gates', () => {
  beforeAllDb(async () => { await cleanupAll(); await seedUsers(); });
  afterAllDb(async () => { await cleanupAll(); });

  itDb('expired cards cannot be converted', async () => {
    const card = await mintOwnedCard(50000, OWNER, { expiresInMs: -60_000 });
    let err: any;
    try { await redeemGiftCardToWallet({ cardId: card.id, userId: OWNER, idempotencyKey: `gcr-${uniq()}` }); } catch (e) { err = e; }
    expect(errOf(err).code).toBe('GIFT_CARD_EXPIRED');
    const wallet = await getWallet(OWNER);
    expect(Number(wallet?.balance)).toBe(0);
  });

  itDb('locked cards cannot be converted', async () => {
    const card = await mintOwnedCard(50000, OWNER);
    await lockGiftCard(card.id, 1, 'test');
    let err: any;
    try { await redeemGiftCardToWallet({ cardId: card.id, userId: OWNER, idempotencyKey: `gcr-${uniq()}` }); } catch (e) { err = e; }
    expect(errOf(err).code).toBe('CARD_LOCKED');
  });

  itDb('cancelled cards cannot be converted', async () => {
    const card = await mintOwnedCard(50000, NO_WALLET_OWNER); // no wallet → cancel has no refund side-effect
    await cancelGiftCard(card.id, 1, 'test');
    let err: any;
    try { await redeemGiftCardToWallet({ cardId: card.id, userId: NO_WALLET_OWNER, idempotencyKey: `gcr-${uniq()}` }); } catch (e) { err = e; }
    expect(errOf(err).code).toBe('CARD_CANCELLED');
  });

  itDb('unauthorized users cannot redeem another owner card into their wallet', async () => {
    const card = await mintOwnedCard(50000, OWNER);
    let err: any;
    try { await redeemGiftCardToWallet({ cardId: card.id, userId: OTHER, idempotencyKey: `gcr-${uniq()}` }); } catch (e) { err = e; }
    expect(errOf(err).code).toBe('GIFT_CARD_OWNERSHIP');
    const otherWallet = await getWallet(OTHER);
    expect(Number(otherWallet?.balance)).toBe(0);
  });

  itDb('a frozen wallet rejects the conversion and the gift card is NOT consumed (atomicity)', async () => {
    const card = await mintOwnedCard(50000, OWNER);
    await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
      await (tx as any).wallet.update({ where: { user_id: OWNER }, data: { is_frozen: true } });
    });
    let err: any;
    try { await redeemGiftCardToWallet({ cardId: card.id, userId: OWNER, idempotencyKey: `gcr-${uniq()}` }); } catch (e) { err = e; }
    expect(errOf(err).code).toBe('WALLET_FROZEN');
    await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
      await (tx as any).wallet.update({ where: { user_id: OWNER }, data: { is_frozen: false } });
    });

    // Neither side moved: card still ACTIVE with full balance, wallet at 0.
    const cardAfter = await prisma.giftCard.findUnique({ where: { id: card.id } });
    expect(cardAfter?.status).toBe('ACTIVE');
    const reds = await prisma.giftCardRedemption.findMany({ where: { card_id: card.id, status: { in: ['COMPLETED', 'PARTIAL'] } } });
    expect(reds.length).toBe(0);
    const wallet = await getWallet(OWNER);
    expect(Number(wallet?.balance)).toBe(0);

    // And the same card can be redeemed once unfrozen.
    const settlement = await redeemGiftCardToWallet({ cardId: card.id, userId: OWNER, idempotencyKey: `gcr-${uniq()}` });
    expect(settlement.status).toBe('COMPLETED');
  });

  itDb('currency mismatch is rejected without silent conversion', async () => {
    const card = await mintOwnedCard(50000, OWNER, { currency: 'USD' });
    let err: any;
    try { await redeemGiftCardToWallet({ cardId: card.id, userId: OWNER, idempotencyKey: `gcr-${uniq()}` }); } catch (e) { err = e; }
    expect(errOf(err).code).toBe('CURRENCY_NOT_SUPPORTED');
    const cardAfter = await prisma.giftCard.findUnique({ where: { id: card.id } });
    expect(cardAfter?.status).toBe('ACTIVE');
  });

  itDb('active merchant holds block the conversion (no doomed captures)', async () => {
    const card = await mintOwnedCard(50000, OWNER);
    await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
      await (tx as any).giftCardAuthorization.create({
        data: { tenant_id: 1, intent_id: 0, gift_card_id: card.id, merchant_onboarding_id: 0, amount: 10000, currency: 'NGN', status: 'AUTHORIZED', expires_at: new Date(Date.now() + 60_000) },
      });
    });
    let err: any;
    try { await redeemGiftCardToWallet({ cardId: card.id, userId: OWNER, idempotencyKey: `gcr-${uniq()}` }); } catch (e) { err = e; }
    expect(errOf(err).code).toBe('GIFT_CARD_HOLDS_ACTIVE');
  });
});

describeDb('Gift Card → Wallet Settlement — reconciliation & reversal', () => {
  beforeAllDb(async () => { await cleanupAll(); await seedUsers(); });
  afterAllDb(async () => { await cleanupAll(); });

  itDb('every settlement has unique references and reconciles across BOTH ledgers', async () => {
    const c1 = await mintOwnedCard(100000, OWNER);
    const c2 = await mintOwnedCard(40000, OWNER);
    const s1 = await redeemGiftCardToWallet({ cardId: c1.id, userId: OWNER, idempotencyKey: `gcr-${uniq()}` });
    const s2 = await redeemGiftCardToWallet({ cardId: c2.id, userId: OWNER, idempotencyKey: `gcr-${uniq()}` });
    expect(s1.reference).not.toBe(s2.reference);

    const report = await reconcileWalletRedemptions();
    expect(report.settlements_checked).toBeGreaterThanOrEqual(2);
    expect(report.mismatches).toEqual([]);
    expect(report.balanced).toBe(true);
  });

  itDb('admin reversal is a compensating transaction that restores the card and debits the wallet', async () => {
    await resetWallet(OWNER);
    const card = await mintOwnedCard(100000, OWNER);
    const settlement = await redeemGiftCardToWallet({ cardId: card.id, userId: OWNER, idempotencyKey: `gcr-${uniq()}` });
    const walletBefore = await getWallet(OWNER);
    expect(Number(walletBefore?.balance)).toBe(100000);

    const reversal = await reverseWalletRedemption(settlement.id, 1, 'Duplicate settlement');
    expect(reversal.status).toBe('REVERSED');
    expect(reversal.reversal_of_id).toBe(settlement.id);

    // Wallet debited back; card restored with its full balance.
    const walletAfter = await getWallet(OWNER);
    expect(Number(walletAfter?.balance)).toBe(0);
    const cardAfter = await prisma.giftCard.findUnique({ where: { id: card.id } });
    expect(cardAfter?.status).toBe('ACTIVE');
    const reds = await prisma.giftCardRedemption.findMany({ where: { card_id: card.id, status: { in: ['COMPLETED', 'PARTIAL'] } } });
    expect(reds.reduce((s, r) => s + Number(r.amount), 0)).toBe(0); // net debit zero

    // Original transaction untouched; compensating rows exist.
    const original = await prisma.giftCardWalletRedemption.findUnique({ where: { id: settlement.id } });
    expect(original?.status).toBe('COMPLETED');
    const compensatingDebit = await prisma.walletLedger.findFirst({
      where: { wallet_id: original?.wallet_id, category: 'ADJUSTMENT' },
      orderBy: { created_at: 'desc' },
    });
    expect(compensatingDebit).toBeDefined();
    expect(Number(compensatingDebit?.amount)).toBe(100000);

    // Reconciliation still balances after the reversal.
    const report = await reconcileWalletRedemptions(card.id);
    expect(report.balanced).toBe(true);
    expect(report.mismatches).toEqual([]);
  });

  itDb('reversal fails cleanly when the wallet funds were already spent — nothing is partially reversed', async () => {
    await resetWallet(OWNER);
    const card = await mintOwnedCard(50000, OWNER);
    const settlement = await redeemGiftCardToWallet({ cardId: card.id, userId: OWNER, idempotencyKey: `gcr-${uniq()}` });
    await withdrawFromWallet(OWNER, 50000, 'bank', `WDR-${uniq()}`); // spend it all

    let err: any;
    try { await reverseWalletRedemption(settlement.id, 1, 'test'); } catch (e) { err = e; }
    expect(errOf(err).code).toBe('BALANCE_RACE');

    const cardAfter = await prisma.giftCard.findUnique({ where: { id: card.id } });
    expect(cardAfter?.status).toBe('REDEEMED'); // original conversion untouched
  });
});

describeDb('Gift Card → Wallet Settlement — scope guard', () => {
  beforeAllDb(async () => { await cleanupAll(); });
  afterAllDb(async () => { await cleanupAll(); });

  itDb('the module is WMPC-native — no Apple/Google gift card or wallet infrastructure', () => {
    const svc = fs.readFileSync(path.join(process.cwd(), 'src/services/giftCardWalletRedemption.service.ts'), 'utf8');
    // Functional markers only — the file's corrective prose intentionally
    // states the module is NOT Apple/Google; nothing may IMPLEMENT those.
    expect(svc).not.toMatch(/pkpass|itunes|apple_wallet|google_wallet|passkit|@apple|@google/i);
  });

  itDb('admin console can list wallet-redemption settlements', async () => {
    await seedUsers();
    const card = await mintOwnedCard(50000, OWNER);
    await redeemGiftCardToWallet({ cardId: card.id, userId: OWNER, idempotencyKey: `gcr-${uniq()}` });
    const list = await listWalletRedemptions(card.id);
    expect(list.length).toBe(1);
    expect(list[0].status).toBe('COMPLETED');
    expect(list[0].reference).toMatch(/^WMPC-GCR-/);
    await cleanupAll();
  });
});
