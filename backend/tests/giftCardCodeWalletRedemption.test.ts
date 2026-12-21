import { expect } from 'vitest';
import { describeDb, itDb, beforeAllDb, afterAllDb, tenantPrisma, uniq, TEST_SUPER_CONTEXT } from './dbGate.js';
import { withTenantContext } from '../src/config/database.js';
import {
  createTemplate,
  createBatch,
  listCards,
  activateCard,
} from '../src/services/giftCardPlatform.service.js';
import { redeemGiftCardCodeToWallet } from '../src/services/giftCardStore.service.js';
import { getWallet } from '../src/services/wallet.service.js';

const prisma = tenantPrisma();

const OWNER = 810001;
const OTHER = 810002;

async function seedUsers() {
  await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    const q = (tx as unknown as { $executeRawUnsafe: (s: string) => Promise<unknown> }).$executeRawUnsafe.bind(tx);
    await q(`INSERT INTO roles (id, name, updated_at) VALUES (9001, 'CUSTOMER', NOW()) ON CONFLICT DO NOTHING`);
    for (const [id, email] of [[OWNER, 'gc-code-owner@example.com'], [OTHER, 'gc-code-other@example.com']] as const) {
      await q(`INSERT INTO users (id, tenant_id, email, password_hash, first_name, last_name, role_id, updated_at)
               VALUES (${id}, 1, '${email}', 'x', 'Gift', 'Code', (SELECT id FROM roles WHERE name = 'CUSTOMER' ORDER BY id LIMIT 1), NOW()) ON CONFLICT (id) DO NOTHING`);
    }
    await q(`INSERT INTO wallets (id, tenant_id, user_id, balance, updated_at) VALUES (810001, 1, ${OWNER}, 0, NOW()) ON CONFLICT (id) DO NOTHING`);
    await q(`INSERT INTO wallets (id, tenant_id, user_id, balance, updated_at) VALUES (810002, 1, ${OTHER}, 0, NOW()) ON CONFLICT (id) DO NOTHING`);
  });
}

async function resetWallet(userId: number) {
  await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    await (tx as { wallet: { updateMany: (args: unknown) => Promise<unknown> } }).wallet.updateMany({
      where: { user_id: userId },
      data: { balance: 0, is_frozen: false },
    });
  });
}

async function mintCard(amount: number, ownerId: number | null) {
  const template = await createTemplate(`Code Tpl ${uniq()}`, `code-tpl-${uniq()}`, {}, [amount]);
  const batch = await createBatch(template.id, 1, [amount], 1);
  const cards = await listCards(undefined, batch.id);
  const card = cards[0];
  await activateCard(card.id);
  await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    await (tx as { giftCard: { update: (args: unknown) => Promise<unknown> } }).giftCard.update({
      where: { id: card.id },
      data: { owner_id: ownerId },
    });
  });
  return card;
}

function errOf(e: unknown) {
  return (e ?? {}) as { statusCode?: number; code?: string; message?: string };
}

async function cleanupAll() {
  await prisma.giftCardWalletRedemption.deleteMany({});
  await prisma.giftCardRedemption.deleteMany({});
  await prisma.giftCardRedemptionAttempt.deleteMany({}).catch(() => undefined);
  await prisma.giftCardDistribution.deleteMany({});
  await prisma.giftCardLifecycleEvent.deleteMany({});
  await prisma.giftCard.deleteMany({});
  await prisma.giftCardBatch.deleteMany({});
  await prisma.giftCardTemplate.deleteMany({});
  await prisma.walletLedger.deleteMany({ where: { wallet_id: { in: [810001, 810002] } } });
  await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    await (tx as { wallet: { updateMany: (args: unknown) => Promise<unknown> } }).wallet.updateMany({
      where: { user_id: { in: [OWNER, OTHER] } },
      data: { balance: 0 },
    });
  });
}

describeDb('WMPC Gift Card code → account wallet', () => {
  beforeAllDb(async () => { await cleanupAll(); await seedUsers(); });
  afterAllDb(async () => { await cleanupAll(); });

  itDb('credits the wallet from an owned card code (case-insensitive)', async () => {
    await resetWallet(OWNER);
    const card = await mintCard(25000, OWNER);
    const settlement = await redeemGiftCardCodeToWallet({
      code: String(card.code).toLowerCase(),
      userId: OWNER,
      idempotencyKey: `gcc-${uniq()}`,
    });

    expect(settlement.status).toBe('FULLY_REDEEMED');
    expect(Number(settlement.wallet_amount)).toBe(25000);
    const wallet = await getWallet(OWNER);
    expect(Number(wallet?.balance)).toBe(25000);
    const cardAfter = await prisma.giftCard.findUnique({ where: { id: card.id } });
    expect(cardAfter?.status).toBe('REDEEMED');
    expect(cardAfter?.owner_id).toBe(OWNER);
  });

  itDb('claims an unowned bearer card onto the account then credits the wallet', async () => {
    await resetWallet(OWNER);
    const card = await mintCard(10000, null);
    expect(card.owner_id ?? null).toBeNull();

    const settlement = await redeemGiftCardCodeToWallet({
      code: card.code,
      userId: OWNER,
      idempotencyKey: `gcc-${uniq()}`,
    });

    expect(Number(settlement.wallet_amount)).toBe(10000);
    const cardAfter = await prisma.giftCard.findUnique({ where: { id: card.id } });
    expect(cardAfter?.owner_id).toBe(OWNER);
    expect(cardAfter?.status).toBe('REDEEMED');
    const wallet = await getWallet(OWNER);
    expect(Number(wallet?.balance)).toBe(10000);
  });

  itDb('rejects another account\'s card even when the code is presented', async () => {
    await resetWallet(OWNER);
    await resetWallet(OTHER);
    const card = await mintCard(8000, OTHER);
    let err: unknown;
    try {
      await redeemGiftCardCodeToWallet({ code: card.code, userId: OWNER, idempotencyKey: `gcc-${uniq()}` });
    } catch (e) { err = e; }
    expect(errOf(err).code).toBe('GIFT_CARD_OWNERSHIP');
    const wallet = await getWallet(OWNER);
    expect(Number(wallet?.balance)).toBe(0);
    const cardAfter = await prisma.giftCard.findUnique({ where: { id: card.id } });
    expect(cardAfter?.owner_id).toBe(OTHER);
    expect(cardAfter?.status).toBe('ACTIVE');
  });

  itDb('rejects an unknown code without crediting the wallet', async () => {
    await resetWallet(OWNER);
    let err: unknown;
    try {
      await redeemGiftCardCodeToWallet({ code: 'WMPC-NOT-A-REAL-CARD', userId: OWNER, idempotencyKey: `gcc-${uniq()}` });
    } catch (e) { err = e; }
    expect(errOf(err).code).toBe('GIFT_CARD_NOT_FOUND');
    const wallet = await getWallet(OWNER);
    expect(Number(wallet?.balance)).toBe(0);
  });

  itDb('replays the original settlement for the same idempotency key', async () => {
    await resetWallet(OWNER);
    const card = await mintCard(5000, OWNER);
    const key = `gcc-${uniq()}`;
    const first = await redeemGiftCardCodeToWallet({ code: card.code, userId: OWNER, idempotencyKey: key });
    const replay = await redeemGiftCardCodeToWallet({ code: card.code, userId: OWNER, idempotencyKey: key });
    expect(replay.reference).toBe(first.reference);
    expect((replay as { replay?: boolean }).replay).toBe(true);
    const wallet = await getWallet(OWNER);
    expect(Number(wallet?.balance)).toBe(5000);
  });
});
