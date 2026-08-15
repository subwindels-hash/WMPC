import { expect } from 'vitest';
import { describeDb, itDb, beforeAllDb, afterAllDb, tenantPrisma } from './dbGate.js';
import {
  createTemplate,
  createBatch,
  listCards,
  activateCard,
  createDistribution,
  redeemCard,
  runSecurityCheck,
  listRedemptions,
  listDistributions,
  listSecurityChecks,
  adminSummary,
} from '../src/services/giftCardPlatform.service.js';

const prisma = tenantPrisma();

// Super Admin gift card console (STEP 8): redemption monitoring, delivery
// monitoring, fraud checks and the aggregated summary are the read surface the
// dashboard depends on. These suites run against real RLS — every read goes
// through the platform context, and writes are tenant-attributed.
describeDb('Gift Card Admin Console — service reads', () => {
  beforeAllDb(async () => {
    await prisma.giftCard.deleteMany({});
    await prisma.giftCardBatch.deleteMany({});
    await prisma.giftCardTemplate.deleteMany({});
    await prisma.giftCardRedemption.deleteMany({});
    await prisma.giftCardDistribution.deleteMany({});
    await prisma.giftCardSecurityCheck.deleteMany({});
  });

  afterAllDb(async () => {
    await prisma.giftCard.deleteMany({});
    await prisma.giftCardBatch.deleteMany({});
    await prisma.giftCardTemplate.deleteMany({});
    await prisma.giftCardRedemption.deleteMany({});
    await prisma.giftCardDistribution.deleteMany({});
    await prisma.giftCardSecurityCheck.deleteMany({});
  });

  describeDb('listRedemptions', () => {
    itDb('returns redemptions, newest first, and filters by status', async () => {
      const template = await createTemplate(`Console Tpl ${Date.now()}`, `console-tpl-${Date.now()}`, {}, [5000]);
      const batch = await createBatch(template.id, 2, [5000], 1);
      const cards = await listCards(undefined, batch.id);

      await activateCard(cards[0].id);
      const first = await redeemCard(cards[0].id, undefined, 1, 1000); // PARTIAL
      await redeemCard(cards[0].id, undefined, 1, 4000); // COMPLETED

      const all = await listRedemptions();
      expect(Array.isArray(all)).toBe(true);
      expect(all[0].id).toBeGreaterThanOrEqual(first.id);

      const partial = await listRedemptions(undefined, 'PARTIAL');
      expect(partial.every((r) => r.status === 'PARTIAL')).toBe(true);
    });
  });

  describeDb('listDistributions', () => {
    itDb('lists distributions and filters by QUEUED', async () => {
      const template = await createTemplate(`Dist Tpl ${Date.now()}`, `dist-tpl-${Date.now()}`, {}, [3000]);
      const batch = await createBatch(template.id, 1, [3000], 1);
      const cards = await listCards(undefined, batch.id);

      await createDistribution(cards[0].id, 'email', 'buyer@example.com');

      const all = await listDistributions();
      expect(Array.isArray(all)).toBe(true);

      const queued = await listDistributions('QUEUED');
      expect(queued.every((d) => d.status === 'QUEUED')).toBe(true);
    });
  });

  describeDb('listSecurityChecks', () => {
    itDb('lists security checks for a card', async () => {
      const template = await createTemplate(`Sec Tpl ${Date.now()}`, `sec-tpl-${Date.now()}`, {}, [2000]);
      const batch = await createBatch(template.id, 1, [2000], 1);
      const cards = await listCards(undefined, batch.id);

      await runSecurityCheck(cards[0].id, 'velocity', 72, 'FLAG', { attempts: 9 });

      const checks = await listSecurityChecks(cards[0].id);
      expect(checks.length).toBeGreaterThanOrEqual(1);
      expect(checks[0].risk_score).toBe(72);
      expect(checks[0].action).toBe('FLAG');
    });
  });

  describeDb('adminSummary', () => {
    itDb('aggregates counts, values, outstanding balance and redemption rate', async () => {
      const template = await createTemplate(`Sum Tpl ${Date.now()}`, `sum-tpl-${Date.now()}`, {}, [1000, 2000]);
      const batch = await createBatch(template.id, 2, [1000, 2000], 1);
      const cards = await listCards(undefined, batch.id);

      // Redeem one 1000 card fully; the other 2000 card stays unredeemed.
      const small = cards.find((c) => Number(c.amount) === 1000) ?? cards[0];
      await activateCard(small.id);
      await redeemCard(small.id, undefined, 1, 1000);

      const summary = await adminSummary();

      expect(summary.totalCards).toBeGreaterThanOrEqual(2);
      expect(summary.issuedValue).toBeGreaterThanOrEqual(3000);
      expect(summary.redeemedValue).toBeGreaterThanOrEqual(1000);
      expect(summary.outstandingBalance).toBeGreaterThanOrEqual(2000);
      expect(summary.redemptionCount).toBeGreaterThanOrEqual(1);
      expect(summary.redemptionRatePct).toBeGreaterThan(0);
      expect(summary.redemptionRatePct).toBeLessThanOrEqual(100);
      expect(typeof summary.queuedDistributions).toBe('number');
      expect(typeof summary.batchCount).toBe('number');
      expect(typeof summary.cardsByStatus).toBe('object');
      expect(Object.keys(summary.cardsByStatus).length).toBeGreaterThan(0);
    });
  });
});
