import { expect } from 'vitest';
import { describeDb, itDb, beforeAllDb, afterAllDb, tenantPrisma, uniq, TEST_SUPER_CONTEXT } from './dbGate.js';
import { withTenantContext } from '../src/config/database.js';
import {
  createTemplate,
  createBatch,
  listCards,
  activateCard,
  redeemCard,
  hashGiftCardCode,
  transferGiftCard,
  acceptGiftCardTransfer,
  declineGiftCardTransfer,
  lockGiftCard,
  unlockGiftCard,
  cancelGiftCard,
  listTransfers,
  listRedemptionAttempts,
  issueGiftCardsForPaidOrder,
} from '../src/services/giftCardPlatform.service.js';
import { validateCheckoutGiftCard } from '../src/services/giftCardCheckout.service.js';
import { payOrderWithWallet } from '../src/services/order.service.js';

const prisma = tenantPrisma();

// ---------------------------------------------------------------------------
// WMPC Gift Card — first-party ownership, transfer, locking, cancellation,
// security hardening and purchase→issuance (session 35 scope correction).
// The module is a native WMPC store-value product: WMPC mints, owns, assigns,
// transfers, locks, cancels and redeems. No Apple/Google gift card engine
// exists or is referenced anywhere in the module.
// ---------------------------------------------------------------------------

async function mintCard(amount = 5000, opts: { ownerId?: number } = {}) {
  const template = await createTemplate(`FP Tpl ${uniq()}`, `fp-tpl-${uniq()}`, {}, [amount]);
  const batch = await createBatch(template.id, 1, [amount], 1);
  const cards = await listCards(undefined, batch.id);
  const card = cards[0];
  await activateCard(card.id);
  if (opts.ownerId != null) {
    await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
      await (tx as any).giftCard.update({ where: { id: card.id }, data: { owner_id: opts.ownerId } });
    });
  }
  return card;
}

function createErrorOf(e: unknown): { status?: number; code?: string; message?: string } {
  return (e ?? {}) as { status?: number; code?: string; message?: string };
}

describeDb('WMPC Gift Card — first-party mint & token integrity', () => {
  beforeAllDb(async () => {
    await prisma.giftCard.deleteMany({});
    await prisma.giftCardBatch.deleteMany({});
    await prisma.giftCardTemplate.deleteMany({});
    await prisma.giftCardRedemption.deleteMany({});
    await prisma.giftCardRedemptionAttempt.deleteMany({});
    await prisma.giftCardTransfer.deleteMany({});
    await prisma.giftCardDistribution.deleteMany({});
  });

  afterAllDb(async () => {
    await prisma.giftCard.deleteMany({});
    await prisma.giftCardBatch.deleteMany({});
    await prisma.giftCardTemplate.deleteMany({});
    await prisma.giftCardRedemption.deleteMany({});
    await prisma.giftCardRedemptionAttempt.deleteMany({});
    await prisma.giftCardTransfer.deleteMany({});
    await prisma.giftCardDistribution.deleteMany({});
  });

  itDb('mints a WMPC code with a stored sha256 hash (not code-only security)', async () => {
    const card = await mintCard(5000);
    expect(card.code).toMatch(/^WMPC-[0-9A-F]{12}$/);
    // listCards() deliberately omits code_hash/pin_hash (credential hashes never
    // leave the server), so integrity is asserted against the persisted row.
    const stored = await prisma.giftCard.findUnique({ where: { id: card.id } });
    expect(stored?.code_hash).toBe(hashGiftCardCode(card.code));
  });

  itDb('rejects a card whose stored code hash disagrees with the presented code', async () => {
    const card = await mintCard(5000);
    // Tamper with the stored hash — verification must fail, not silently pass.
    await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
      await (tx as any).giftCard.update({ where: { id: card.id }, data: { code_hash: '0'.repeat(64) } });
    });
    let err: any;
    try {
      await validateCheckoutGiftCard({ code: card.code, amount: 1000, userId: 1 });
    } catch (e) { err = e; }
    expect(createErrorOf(err).code).toBe('GIFT_CARD_INVALID_CODE');
  });

  itDb('partial redemption preserves the remaining balance (50k → 15k → 35k)', async () => {
    const card = await mintCard(50000);
    const first = await redeemCard(card.id, undefined, 1, 15000);
    expect(first.status).toBe('PARTIAL');
    const v = await validateCheckoutGiftCard({ code: card.code, amount: 1, userId: 1 });
    expect(v.balance).toBe(35000);
  });
});

describeDb('WMPC Gift Card — ownership, transfer & accept', () => {
  beforeAllDb(async () => {
    await prisma.giftCard.deleteMany({});
    await prisma.giftCardBatch.deleteMany({});
    await prisma.giftCardTemplate.deleteMany({});
    await prisma.giftCardRedemptionAttempt.deleteMany({});
    await prisma.giftCardTransfer.deleteMany({});
  });

  afterAllDb(async () => {
    await prisma.giftCard.deleteMany({});
    await prisma.giftCardBatch.deleteMany({});
    await prisma.giftCardTemplate.deleteMany({});
    await prisma.giftCardRedemptionAttempt.deleteMany({});
    await prisma.giftCardTransfer.deleteMany({});
  });

  itDb('transfer → accept moves ownership; recipient can then redeem', async () => {
    const card = await mintCard(5000, { ownerId: 101 });
    const transfer = await transferGiftCard({ cardId: card.id, fromUserId: 101, toUserId: 202, message: 'Happy birthday!' });
    expect(transfer.status).toBe('PENDING');

    // Non-recipient cannot accept
    let err: any;
    try { await acceptGiftCardTransfer(transfer.id, 999); } catch (e) { err = e; }
    expect(createErrorOf(err).code).toBe('GIFT_CARD_OWNERSHIP');

    const accepted = await acceptGiftCardTransfer(transfer.id, 202);
    expect(accepted.status).toBe('ACCEPTED');

    const transfers = await listTransfers(card.id);
    expect(transfers[0]?.to_user_id).toBe(202);

    // New owner can redeem; the previous owner cannot.
    const redemption = await redeemCard(card.id, undefined, 202, 1000);
    expect(redemption.status).toBe('PARTIAL');
    let ownerErr: any;
    try { await redeemCard(card.id, undefined, 101, 1000); } catch (e) { ownerErr = e; }
    expect(createErrorOf(ownerErr).code).toBe('GIFT_CARD_OWNERSHIP');
  });

  itDb('only the current owner may transfer an owned card', async () => {
    const card = await mintCard(3000, { ownerId: 101 });
    let err: any;
    try { await transferGiftCard({ cardId: card.id, fromUserId: 555, toUserId: 202 }); } catch (e) { err = e; }
    expect(createErrorOf(err).code).toBe('GIFT_CARD_OWNERSHIP');
  });

  itDb('decline leaves ownership unchanged', async () => {
    const card = await mintCard(3000, { ownerId: 101 });
    const transfer = await transferGiftCard({ cardId: card.id, fromUserId: 101, toUserId: 202 });
    const declined = await declineGiftCardTransfer(transfer.id, 202);
    expect(declined.status).toBe('DECLINED');
    const stillOwned = await prisma.giftCard.findUnique({ where: { id: card.id } });
    expect(stillOwned?.owner_id).toBe(101);
  });
});

describeDb('WMPC Gift Card — lock/unlock, cancellation & refund', () => {
  beforeAllDb(async () => {
    await prisma.giftCard.deleteMany({});
    await prisma.giftCardBatch.deleteMany({});
    await prisma.giftCardTemplate.deleteMany({});
    await prisma.giftCardRedemptionAttempt.deleteMany({});
    // Scoped to this suite's fixture wallet (user 9001). The evidence database
    // is shared with parallel suites — unbounded deletes erase their ledgers.
    await prisma.walletLedger.deleteMany({ where: { wallet: { user_id: 9001 } } });
    await prisma.wallet.deleteMany({ where: { user_id: 9001 } });
    // role + owner user + wallet fixtures (users FKs require a role row)
    await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
      const q = (tx as any).$executeRawUnsafe.bind(tx);
      await q(`INSERT INTO roles (id, name, updated_at) VALUES (9001, 'CUSTOMER', NOW()) ON CONFLICT (id) DO NOTHING`);
      await q(`INSERT INTO users (id, tenant_id, email, password_hash, first_name, last_name, role_id, updated_at)
               VALUES (9001, 1, 'gc-owner-9001@example.com', 'x', 'Gift', 'Owner', 9001, NOW())
               ON CONFLICT (id) DO NOTHING`);
      await q(`INSERT INTO wallets (id, tenant_id, user_id, balance, updated_at)
               VALUES (9001, 1, 9001, 0, NOW()) ON CONFLICT (id) DO NOTHING`);
    });
  });

  afterAllDb(async () => {
    await prisma.giftCard.deleteMany({});
    await prisma.giftCardBatch.deleteMany({});
    await prisma.giftCardTemplate.deleteMany({});
    await prisma.giftCardRedemptionAttempt.deleteMany({});
    await prisma.walletLedger.deleteMany({ where: { wallet: { user_id: 9001 } } });
    await prisma.wallet.deleteMany({ where: { user_id: 9001 } });
  });

  itDb('locked card cannot be redeemed; unlock restores redemption', async () => {
    const card = await mintCard(5000, { ownerId: 9001 });
    const locked = await lockGiftCard(card.id, 1, 'Fraud review');
    expect(locked.status).toBe('SUSPENDED');

    let err: any;
    try { await redeemCard(card.id, undefined, 9001, 1000); } catch (e) { err = e; }
    expect(createErrorOf(err).code).toBe('NO_BALANCE');

    const attempts = await listRedemptionAttempts(card.id);
    expect(attempts.some((a) => a.failure_reason === 'SUSPENDED')).toBe(true);

    const unlocked = await unlockGiftCard(card.id, 1);
    expect(unlocked.status).toBe('ACTIVE');
    const redemption = await redeemCard(card.id, undefined, 9001, 1000);
    expect(redemption.status).toBe('PARTIAL');
  });

  itDb('cancel refunds the outstanding balance to the owner wallet via the ledger', async () => {
    const card = await mintCard(10000, { ownerId: 9001 });
    await redeemCard(card.id, undefined, 9001, 4000); // outstanding 6000
    const cancelled = await cancelGiftCard(card.id, 1, 'Customer requested');
    expect(cancelled.status).toBe('REVOKED');
    expect(Number(cancelled.outstanding_refunded)).toBe(6000);

    const wallet = await prisma.wallet.findUnique({ where: { user_id: 9001 } });
    expect(Number(wallet?.balance)).toBe(6000);
    const ledger = await prisma.walletLedger.findFirst({ where: { related_entity_id: card.id, category: 'REFUND' } });
    expect(ledger).toBeDefined();
    expect(Number(ledger?.amount)).toBe(6000);

    // Cancelled card can no longer be redeemed
    let err: any;
    try { await redeemCard(card.id, undefined, 9001, 100); } catch (e) { err = e; }
    expect(createErrorOf(err).code).toBe('NO_BALANCE');
  });
});

describeDb('WMPC Gift Card — attempt velocity & suspicious-pattern guard', () => {
  beforeAllDb(async () => {
    await prisma.giftCard.deleteMany({});
    await prisma.giftCardBatch.deleteMany({});
    await prisma.giftCardTemplate.deleteMany({});
    await prisma.giftCardRedemptionAttempt.deleteMany({});
    await prisma.giftCardSecurityCheck.deleteMany({});
    await prisma.giftCardLifecycleEvent.deleteMany({});
  });

  afterAllDb(async () => {
    await prisma.giftCard.deleteMany({});
    await prisma.giftCardBatch.deleteMany({});
    await prisma.giftCardTemplate.deleteMany({});
    await prisma.giftCardRedemptionAttempt.deleteMany({});
    await prisma.giftCardSecurityCheck.deleteMany({});
    await prisma.giftCardLifecycleEvent.deleteMany({});
  });

  itDb('5 failed attempts in 10 minutes auto-suspend the card and raise a BLOCK check', async () => {
    const card = await mintCard(5000, { ownerId: 9001 });
    // Wrong-owner attempts fail with OWNERSHIP and are all recorded.
    for (let i = 0; i < 5; i++) {
      let err: any;
      try { await redeemCard(card.id, undefined, 9999, 100); } catch (e) { err = e; }
      expect(createErrorOf(err).code).toBe('GIFT_CARD_OWNERSHIP');
    }
    const refreshed = await prisma.giftCard.findUnique({ where: { id: card.id } });
    expect(refreshed?.status).toBe('SUSPENDED');

    const checks = await prisma.giftCardSecurityCheck.findMany({ where: { card_id: card.id } });
    expect(checks.some((c) => c.check_type === 'attempt_velocity' && c.action === 'BLOCK' && c.risk_score >= 80)).toBe(true);

    const attempts = await listRedemptionAttempts(card.id, false);
    expect(attempts.length).toBeGreaterThanOrEqual(5);
    expect(attempts.every((a) => a.success === false)).toBe(true);

    // Admin review unlocks; the card is redeemable again.
    await unlockGiftCard(card.id, 1);
    const redemption = await redeemCard(card.id, undefined, 9001, 100);
    expect(redemption.status).toBe('PARTIAL');
  });
});

describeDb('WMPC Gift Card — purchase → issuance (WMPC sells first-party cards)', () => {
  // This suite's purchase→issuance order, captured when the test creates it.
  // Cleanup is scoped to it: tenant_id=1 alone would erase every parallel
  // suite's orders and wallets in the shared evidence database.
  const issuanceOrderIds: number[] = [];
  async function deleteIssuanceFixtures() {
    if (!issuanceOrderIds.length) return;
    const orderIds = [...issuanceOrderIds];
    await prisma.escrowEvent.deleteMany({ where: { escrow: { order_id: { in: orderIds } } } });
    await prisma.escrowLedger.deleteMany({ where: { order_id: { in: orderIds } } });
    await prisma.orderItem.deleteMany({ where: { order_id: { in: orderIds } } });
    await prisma.shipment.deleteMany({ where: { order_id: { in: orderIds } } });
    await prisma.fulfilmentGroup.deleteMany({ where: { order_id: { in: orderIds } } });
    await prisma.commissionRecord.deleteMany({ where: { order_id: { in: orderIds } } });
    await prisma.orderStatusHistory.deleteMany({ where: { order_id: { in: orderIds } } });
    await prisma.order.deleteMany({ where: { id: { in: orderIds } } });
  }
  beforeAllDb(async () => {
    await deleteIssuanceFixtures();
    await prisma.product.deleteMany({ where: { tenant_id: 1, vendor_id: 9002 } });
    await prisma.giftCard.deleteMany({});
    await prisma.giftCardBatch.deleteMany({});
    await prisma.giftCardTemplate.deleteMany({});
    await prisma.giftCardDistribution.deleteMany({});
    await prisma.walletLedger.deleteMany({ where: { wallet: { user_id: { in: [9001, 9002] } } } });
    await prisma.wallet.deleteMany({ where: { tenant_id: 1, user_id: 9001 } });
    await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
      const q = (tx as any).$executeRawUnsafe.bind(tx);
      await q(`INSERT INTO roles (id, name, updated_at) VALUES (9001, 'CUSTOMER', NOW()) ON CONFLICT (id) DO NOTHING`);
      await q(`INSERT INTO roles (id, name, updated_at) VALUES (9002, 'VENDOR', NOW()) ON CONFLICT (id) DO NOTHING`);
      await q(`INSERT INTO users (id, tenant_id, email, password_hash, first_name, last_name, role_id, updated_at)
               VALUES (9001, 1, 'gc-buyer-9001@example.com', 'x', 'Gift', 'Buyer', 9001, NOW())
               ON CONFLICT (id) DO NOTHING`);
      await q(`INSERT INTO users (id, tenant_id, email, password_hash, first_name, last_name, role_id, updated_at)
               VALUES (9002, 1, 'gc-seller-9002@example.com', 'x', 'WMPC', 'Store', 9002, NOW())
               ON CONFLICT (id) DO NOTHING`);
      await q(`INSERT INTO wallets (id, tenant_id, user_id, balance, updated_at)
               VALUES (9001, 1, 9001, 100000, NOW()) ON CONFLICT (id) DO NOTHING`);
    });
  });

  afterAllDb(async () => {
    await deleteIssuanceFixtures();
    await prisma.product.deleteMany({ where: { tenant_id: 1, vendor_id: 9002 } });
    await prisma.giftCard.deleteMany({});
    await prisma.giftCardBatch.deleteMany({});
    await prisma.giftCardTemplate.deleteMany({});
    await prisma.giftCardDistribution.deleteMany({});
    await prisma.walletLedger.deleteMany({ where: { wallet: { user_id: { in: [9001, 9002] } } } });
    await prisma.wallet.deleteMany({ where: { tenant_id: 1, user_id: 9001 } });
  });

  itDb('a paid order for a GIFT_CARD product mints one WMPC card into the buyer account (idempotent)', async () => {
    const slug = `wmpc-giftcard-${uniq()}`;
    const product = await prisma.product.create({
      data: {
        tenant_id: 1,
        vendor_id: 9002,
        name: '₦50,000 WMPC Gift Card',
        slug,
        price: 50000,
        product_type: 'GIFT_CARD',
        status: 'ACTIVE',
        stock: 100,
      },
    });
    const order = await prisma.order.create({
      data: {
        tenant_id: 1,
        order_number: `WMPC-${uniq()}`,
        customer_id: 9001,
        vendor_id: 9002,
        status: 'PENDING',
        subtotal: 50000,
        total_amount: 50000,
        payment_method: 'WALLET',
      },
    });
    issuanceOrderIds.push(order.id);
    const item = await prisma.orderItem.create({
      data: {
        tenant_id: 1,
        order_id: order.id,
        product_id: product.id,
        product_name: product.name,
        quantity: 1,
        unit_price: 50000,
        total_price: 50000,
      },
    });

    await payOrderWithWallet({ customerId: 9001, vendorId: 9002, orderId: order.id, amount: 50000 });

    const cards = await listCards(undefined, undefined, 9001);
    expect(cards.length).toBeGreaterThanOrEqual(1);
    const card = cards.find((c) => Number(c.amount) === 50000 && c.owner_id === 9001);
    expect(card).toBeDefined();
    expect(card?.status).toBe('ACTIVE');
    const stored = await prisma.giftCard.findUnique({ where: { id: card!.id } });
    expect(stored?.code_hash).toBe(hashGiftCardCode(card!.code));

    // Delivered to the buyer's WMPC account
    const dist = await prisma.giftCardDistribution.findFirst({ where: { card_id: card!.id } });
    expect(dist?.channel).toBe('account');
    expect(dist?.status).toBe('DELIVERED');

    // Idempotency: re-running issuance issues nothing new
    const issuedAgain = await issueGiftCardsForPaidOrder(order.id);
    expect(issuedAgain).toBe(0);
    const after = await prisma.giftCard.count({ where: { owner_id: 9001 } });
    expect(after).toBe(cards.length);

    // Platform-minted cards have carried a CSPRNG activation PIN since the
    // 2026-10-24 gift-card store issuance change, and checkCardPin() is the
    // central gate EVERY redemption path calls — first-party redeem and checkout
    // validation both. The buyer receives that PIN in the post-commit delivery
    // package, so resolve it the same way the delivery does. Redeeming with no
    // PIN reported GIFT_CARD_PIN_REQUIRED here, which read like broken issuance
    // while the gate was doing exactly its job.
    const { resolveDeliverablePin } = await import('../src/services/giftCardSecrets.js');
    const minted = await prisma.giftCard.findUnique({ where: { id: card!.id } });
    const deliveredPin = resolveDeliverablePin({ pin_encrypted: minted?.pin_encrypted ?? null }) ?? undefined;
    expect(deliveredPin).toBeTruthy();

    // The buyer can redeem it directly on WMPC — 15k of 50k leaves 35k
    const first = await redeemCard(card!.id, undefined, 9001, 15000, deliveredPin);
    expect(first.status).toBe('PARTIAL');
    const v = await validateCheckoutGiftCard({ code: card!.code, amount: 1, userId: 9001, pin: deliveredPin });
    expect(v.balance).toBe(35000);

    void item;
  });
});
