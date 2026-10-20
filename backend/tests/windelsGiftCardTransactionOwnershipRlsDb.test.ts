import type { Request, Response } from 'express';
import { expect } from 'vitest';
import {
  afterAllDb,
  beforeAllDb,
  describeDb,
  itDb,
  TEST_SUPER_CONTEXT,
  uniq,
} from './dbGate.js';
import {
  getTenantContext,
  runWithTenantContext,
  withTenantContext,
  type RequestContext,
} from '../src/config/database.js';
import { windelsTenantUserGuard } from '../src/middleware/windels.auth.middleware.js';
import { WINDELS_HEADERS } from '../src/services/windels/windels.constants.js';
import { getGiftCardTransactionStatus } from '../src/services/windels/windels.gateway.service.js';

let tenantA: number | null = null;
let tenantB: number | null = null;
let userA: number | null = null;
let userB: number | null = null;
let ownCodeA: string | null = null;
let ownedCodeB: string | null = null;
let bearerCode: string | null = null;
const cardIds: number[] = [];

const HEADERLESS_WMPC_CONTEXT: RequestContext = {
  tenantId: null,
  userId: null,
  platformRole: null,
  tenantRole: null,
  serviceIdentity: 'windels.gift-card-ownership-test',
  requestId: 'windels-gift-card-ownership-test',
};

async function cleanup() {
  await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    if (cardIds.length) {
      await tx.giftCardRedemption.deleteMany({ where: { card_id: { in: cardIds } } });
      await tx.giftCard.deleteMany({ where: { id: { in: cardIds } } });
    }
    if (userA !== null) await tx.user.deleteMany({ where: { id: userA } });
    if (userB !== null) await tx.user.deleteMany({ where: { id: userB } });
    if (tenantA !== null) await tx.tenant.deleteMany({ where: { id: tenantA } });
    if (tenantB !== null) await tx.tenant.deleteMany({ where: { id: tenantB } });

    tenantA = null;
    tenantB = null;
    userA = null;
    userB = null;
    ownCodeA = null;
    ownedCodeB = null;
    bearerCode = null;
    cardIds.length = 0;
  });
}

async function seed() {
  await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    const suffix = uniq();
    const role = await tx.role.findUnique({ where: { name: 'CUSTOMER' } });
    if (!role) throw new Error('CUSTOMER role fixture is required');

    const [a, b] = await Promise.all([
      tx.tenant.create({
        data: { name: `windels-gift-card-a-${suffix}`, slug: `windels-gift-card-a-${suffix}` },
        select: { id: true },
      }),
      tx.tenant.create({
        data: { name: `windels-gift-card-b-${suffix}`, slug: `windels-gift-card-b-${suffix}` },
        select: { id: true },
      }),
    ]);
    tenantA = a.id;
    tenantB = b.id;

    const [customerA, customerB] = await Promise.all([
      tx.user.create({
        data: {
          tenant_id: a.id,
          email: `windels-gift-card-a-${suffix}@example.test`,
          password_hash: 'not-a-login-credential',
          first_name: 'WINDELS',
          last_name: 'Gift Card A',
          role_id: role.id,
        },
        select: { id: true },
      }),
      tx.user.create({
        data: {
          tenant_id: b.id,
          email: `windels-gift-card-b-${suffix}@example.test`,
          password_hash: 'not-a-login-credential',
          first_name: 'WINDELS',
          last_name: 'Gift Card B',
          role_id: role.id,
        },
        select: { id: true },
      }),
    ]);
    userA = customerA.id;
    userB = customerB.id;

    ownCodeA = `WINDELS-GC-OWN-A-${suffix}`;
    ownedCodeB = `WINDELS-GC-OWNED-B-${suffix}`;
    bearerCode = `WINDELS-GC-BEARER-${suffix}`;

    const cards = await Promise.all([
      tx.giftCard.create({
        data: { code: ownCodeA, amount: 500, status: 'ACTIVE', owner_id: customerA.id, tenant_id: a.id },
        select: { id: true },
      }),
      tx.giftCard.create({
        data: { code: ownedCodeB, amount: 800, status: 'ACTIVE', owner_id: customerB.id, tenant_id: b.id },
        select: { id: true },
      }),
      tx.giftCard.create({
        data: { code: bearerCode, amount: 300, status: 'ACTIVE', tenant_id: a.id },
        select: { id: true },
      }),
    ]);
    cardIds.push(...cards.map((card) => card.id));

    await tx.giftCardRedemption.createMany({
      data: [
        { card_id: cards[0].id, user_id: customerA.id, amount: 25, balance_after: 475, status: 'COMPLETED', tenant_id: a.id },
        { card_id: cards[1].id, user_id: customerB.id, amount: 40, balance_after: 760, status: 'COMPLETED', tenant_id: b.id },
        { card_id: cards[2].id, user_id: customerA.id, amount: 10, balance_after: 290, status: 'COMPLETED', tenant_id: a.id },
      ],
    });
  });
}

async function callTransactionsThroughGuard(targetUserId: number, code: string) {
  const request = {
    headers: { [WINDELS_HEADERS.userId]: String(targetUserId) },
    tenantId: null,
  } as unknown as Request;
  let contextSeenByNext: RequestContext | undefined;
  let statusResult: Awaited<ReturnType<typeof getGiftCardTransactionStatus>> | undefined;
  let downstreamError: unknown;

  await runWithTenantContext(HEADERLESS_WMPC_CONTEXT, () => new Promise<void>((resolve) => {
    windelsTenantUserGuard(request, {} as Response, (error?: unknown) => {
      if (error) {
        downstreamError = error;
        resolve();
        return;
      }
      contextSeenByNext = getTenantContext();
      void getGiftCardTransactionStatus(code, targetUserId)
        .then((result) => { statusResult = result; })
        .catch((serviceError: unknown) => { downstreamError = serviceError; })
        .finally(resolve);
    });
  }));

  return { request, contextSeenByNext, statusResult, downstreamError };
}

describeDb('WINDELS gift-card transaction reads enforce assigned-card ownership', () => {
  beforeAllDb(async () => {
    await cleanup();
    await seed();
  }, 60_000);

  afterAllDb(cleanup, 60_000);

  itDb('does not disclose an assigned gift card transaction history to a different verified user', async () => {
    const targetUserId = userA;
    const foreignCardCode = ownedCodeB;
    if (targetUserId === null || foreignCardCode === null) {
      throw new Error('WINDELS gift-card ownership fixtures were not seeded');
    }

    const outcome = await callTransactionsThroughGuard(targetUserId, foreignCardCode);
    expect(outcome.downstreamError).toMatchObject({ statusCode: 403, code: 'FORBIDDEN' });
    expect(outcome.statusResult).toBeUndefined();
  }, 60_000);

  itDb('still returns the assigned card history to its owner', async () => {
    const targetUserId = userB;
    const cardCode = ownedCodeB;
    if (targetUserId === null || cardCode === null) {
      throw new Error('WINDELS gift-card ownership fixtures were not seeded');
    }

    const outcome = await callTransactionsThroughGuard(targetUserId, cardCode);
    expect(outcome.downstreamError).toBeUndefined();
    expect(outcome.statusResult?.redemptions).toHaveLength(1);
    expect(outcome.statusResult?.redemptions[0]).toMatchObject({ amount: 40, status: 'COMPLETED' });
  }, 60_000);

  itDb('preserves code-based lookup for an unassigned bearer card', async () => {
    const targetUserId = userA;
    const cardCode = bearerCode;
    if (targetUserId === null || cardCode === null) {
      throw new Error('WINDELS gift-card ownership fixtures were not seeded');
    }

    const outcome = await callTransactionsThroughGuard(targetUserId, cardCode);
    expect(outcome.downstreamError).toBeUndefined();
    expect(outcome.statusResult?.redemptions).toHaveLength(1);
    expect(outcome.statusResult?.redemptions[0]).toMatchObject({ amount: 10, status: 'COMPLETED' });
  }, 60_000);
});
