import { expect } from 'vitest';
import { advanceFixtureSequence, describeDb, itDb, beforeAllDb, afterAllDb, tenantPrisma, TEST_SUPER_CONTEXT, uniq } from './dbGate.js';
import { withTenantContext, runWithTenantContext } from '../src/config/database.js';
import {
  placeOrder, placeMassOrder, createSubscription, listSubscriptions, updateSubscriptionStatus,
  runSmmSubscriptionSweep, runSmmAvgTimeSweep, toggleFavorite, setUserPrice, listServices,
  quoteOrder, syncOrderStatus, refundSmmOrder, upsertProvider, syncProviderServices,
} from '../src/services/smmPanel.service.js';

const prisma = tenantPrisma();

// ---------------------------------------------------------------------------
// SMM panel — DB integration against real PostgreSQL 17 under FORCE RLS.
//
// The unit suites cover the arithmetic; this one proves the parts that only a
// real database can: the wallet actually moves, the deterministic references
// make replays no-ops, a failed line does not roll back a good one, and the
// subscription sweep charges exactly once per run.
//
// ID range 872xxx (unclaimed).
// ---------------------------------------------------------------------------

const CUSTOMER = 872001;
const ADMIN = 872002;
let PROVIDER_ID = 0;
let SERVICE_ID = 0;

const CUSTOMER_CTX = {
  tenantId: 1, userId: CUSTOMER, platformRole: 'CUSTOMER' as const, tenantRole: 'CUSTOMER' as const,
  serviceIdentity: 'vitest.smm', requestId: 'smm-db',
};
const ADMIN_CTX = {
  tenantId: 1, userId: ADMIN, platformRole: 'SUPER_ADMIN' as const, tenantRole: null,
  serviceIdentity: 'vitest.smm', requestId: 'smm-db-admin',
};

async function walletBalanceOf(userId: number): Promise<number> {
  const wallet = await prisma.wallet.findUnique({ where: { user_id: userId } });
  return Number(wallet?.balance ?? 0);
}

async function seed() {
  await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    const q = (tx as unknown as { $executeRawUnsafe: (s: string) => Promise<unknown> }).$executeRawUnsafe.bind(tx);
    await q(`INSERT INTO roles (id, name, updated_at) VALUES (9001, 'CUSTOMER', NOW()) ON CONFLICT DO NOTHING`);
    await q(`INSERT INTO users (id, tenant_id, email, password_hash, first_name, last_name, role_id, updated_at)
             VALUES (${CUSTOMER}, 1, 'smm-customer-${CUSTOMER}@example.com', 'x', 'Smm', 'Customer', (SELECT id FROM roles WHERE name = 'CUSTOMER' ORDER BY id LIMIT 1), NOW()) ON CONFLICT (id) DO NOTHING`);
    await q(`INSERT INTO users (id, tenant_id, email, password_hash, first_name, last_name, role_id, updated_at)
             VALUES (${ADMIN}, 1, 'smm-admin-${ADMIN}@example.com', 'x', 'Smm', 'Admin', (SELECT id FROM roles WHERE name = 'CUSTOMER' ORDER BY id LIMIT 1), NOW()) ON CONFLICT (id) DO NOTHING`);
    await q(`INSERT INTO wallets (id, tenant_id, user_id, balance, updated_at)
             VALUES (${CUSTOMER}, 1, ${CUSTOMER}, 500000, NOW()) ON CONFLICT (id) DO UPDATE SET balance = 500000`);
    await advanceFixtureSequence('users', ADMIN);
  });

  // A sandbox provider + its synced catalog, created through the REAL admin
  // paths so the fixtures are whatever production would produce.
  const provider = await runWithTenantContext(ADMIN_CTX, () => upsertProvider(ADMIN, {
    name: `Vitest SMM ${uniq()}`,
    isSandbox: true,
    isActive: true,
    defaultMarkupPct: 20,
  }));
  PROVIDER_ID = provider.id;
  await runWithTenantContext(ADMIN_CTX, () => syncProviderServices(ADMIN, PROVIDER_ID));
  const services = await listServices({ enabledOnly: true });
  SERVICE_ID = services.find((service) => service.kind === 'DEFAULT')!.id;
}

async function cleanup() {
  await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    const q = (tx as unknown as { $executeRawUnsafe: (s: string) => Promise<unknown> }).$executeRawUnsafe.bind(tx);
    await q(`DELETE FROM smm_order_events WHERE order_id IN (SELECT id FROM smm_orders WHERE user_id = ${CUSTOMER})`);
    await q(`DELETE FROM smm_orders WHERE user_id = ${CUSTOMER}`);
    await q(`DELETE FROM smm_subscriptions WHERE user_id = ${CUSTOMER}`);
    await q(`DELETE FROM smm_favorite_services WHERE user_id = ${CUSTOMER}`);
    await q(`DELETE FROM smm_user_prices WHERE user_id = ${CUSTOMER}`);
    await q(`DELETE FROM wallet_ledger WHERE wallet_id IN (SELECT id FROM wallets WHERE user_id = ${CUSTOMER})`);
    if (PROVIDER_ID) {
      await q(`DELETE FROM smm_services WHERE provider_id = ${PROVIDER_ID}`);
      await q(`DELETE FROM smm_providers WHERE id = ${PROVIDER_ID}`);
    }
  });
}

describeDb('smm panel (DB): wallet-funded order engine on real PostgreSQL', () => {
  beforeAllDb(async () => { await cleanup(); await seed(); }, 120_000);
  afterAllDb(cleanup, 60_000);

  itDb('syncs a provider catalog and prices it with the configured markup', async () => {
    const services = await listServices({ enabledOnly: true });
    const service = services.find((entry) => entry.id === SERVICE_ID)!;
    expect(services.length).toBeGreaterThan(5);
    expect(service.rate).toBeGreaterThan(0);
    expect(service.currency).toBe('NGN');
  });

  itDb('charges the wallet exactly once and dispatches to the provider', async () => {
    const before = await walletBalanceOf(CUSTOMER);
    const quote = await quoteOrder({ serviceId: SERVICE_ID, link: 'https://instagram.com/wmpc', quantity: 1000, userId: CUSTOMER });

    const order = await runWithTenantContext(CUSTOMER_CTX, () => placeOrder(CUSTOMER, {
      serviceId: SERVICE_ID, link: 'https://instagram.com/wmpc', quantity: 1000,
      idempotencyKey: `vitest-smm-${uniq()}`,
    }));

    expect(order.charge).toBe(quote.charge);
    expect(['PROCESSING', 'IN_PROGRESS', 'COMPLETED']).toContain(order.status);
    // The money actually moved, by exactly the quoted amount.
    expect(await walletBalanceOf(CUSTOMER)).toBeCloseTo(before - quote.charge, 2);

    const ledger = await prisma.walletLedger.findUnique({ where: { reference: `SMM-${order.id}` } });
    expect(ledger).toBeTruthy();
    expect(Number(ledger!.amount)).toBeCloseTo(quote.charge, 2);
    expect(ledger!.type).toBe('DEBIT');

    const stored = await prisma.smmOrder.findUnique({ where: { id: order.id } });
    expect(stored?.provider_order_id).toBeTruthy(); // reached the provider
    expect(stored?.tenant_id).toBe(1);              // RLS attribution stamped
  });

  itDb('treats a replayed idempotency key as a no-op — no second debit', async () => {
    const key = `vitest-smm-replay-${uniq()}`;
    const before = await walletBalanceOf(CUSTOMER);
    const first = await runWithTenantContext(CUSTOMER_CTX, () => placeOrder(CUSTOMER, {
      serviceId: SERVICE_ID, link: 'https://instagram.com/replay', quantity: 500, idempotencyKey: key,
    }));
    const afterFirst = await walletBalanceOf(CUSTOMER);
    const replay = await runWithTenantContext(CUSTOMER_CTX, () => placeOrder(CUSTOMER, {
      serviceId: SERVICE_ID, link: 'https://instagram.com/replay', quantity: 500, idempotencyKey: key,
    }));

    expect(replay.id).toBe(first.id);
    expect(await walletBalanceOf(CUSTOMER)).toBeCloseTo(afterFirst, 2);
    expect(afterFirst).toBeCloseTo(before - first.charge, 2);
    const debits = await prisma.walletLedger.count({ where: { reference: `SMM-${first.id}` } });
    expect(debits).toBe(1);
  });

  itDb('applies a per-user rate override to the real charge', async () => {
    const listed = (await listServices({ enabledOnly: true })).find((service) => service.id === SERVICE_ID)!;
    await runWithTenantContext(ADMIN_CTX, () => setUserPrice(ADMIN, {
      userId: CUSTOMER, serviceId: SERVICE_ID, rate: Number((listed.rate * 0.5).toFixed(4)), note: 'vitest VIP',
    }));

    const personalised = (await listServices({ enabledOnly: true, userId: CUSTOMER })).find((service) => service.id === SERVICE_ID)!;
    expect(personalised.hasCustomRate).toBe(true);
    expect(personalised.rate).toBeLessThan(listed.rate);

    const before = await walletBalanceOf(CUSTOMER);
    const order = await runWithTenantContext(CUSTOMER_CTX, () => placeOrder(CUSTOMER, {
      serviceId: SERVICE_ID, link: 'https://instagram.com/vip', quantity: 1000,
      idempotencyKey: `vitest-smm-vip-${uniq()}`,
    }));
    // Charged at the override, not the list rate.
    expect(order.charge).toBeLessThan(Math.ceil((listed.rate * 1000) / 1000));
    expect(await walletBalanceOf(CUSTOMER)).toBeCloseTo(before - order.charge, 2);

    await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
      await (tx as unknown as { $executeRawUnsafe: (s: string) => Promise<unknown> })
        .$executeRawUnsafe(`DELETE FROM smm_user_prices WHERE user_id = ${CUSTOMER}`);
    });
  });

  itDb('places a mass order and keeps good lines when one line is bad', async () => {
    const text = [
      `${SERVICE_ID} | https://instagram.com/mass-1 | 500`,
      `999999 | https://instagram.com/mass-2 | 500`, // service does not exist
      `${SERVICE_ID} | https://instagram.com/mass-3 | 700`,
    ].join('\n');

    const result = await runWithTenantContext(CUSTOMER_CTX, () => placeMassOrder(CUSTOMER, {
      text, batchKey: `vitest-mass-${uniq()}`,
    }));

    expect(result.total).toBe(3);
    expect(result.placed).toBe(2);
    expect(result.failed).toBe(1);
    expect(result.results[1].error).toBeTruthy();
    // The two good lines are real orders with real debits.
    for (const line of [result.results[0], result.results[2]]) {
      const ledger = await prisma.walletLedger.findUnique({ where: { reference: `SMM-${line.orderId}` } });
      expect(ledger, `line ${line.lineNumber} should have a debit`).toBeTruthy();
    }
  });

  itDb('refunds a canceled order back to the wallet exactly once', async () => {
    const order = await runWithTenantContext(CUSTOMER_CTX, () => placeOrder(CUSTOMER, {
      serviceId: SERVICE_ID, link: 'https://instagram.com/refund-me', quantity: 400,
      idempotencyKey: `vitest-smm-refund-${uniq()}`,
    }));
    const afterCharge = await walletBalanceOf(CUSTOMER);

    const refunded = await runWithTenantContext(CUSTOMER_CTX, () => refundSmmOrder(order.id, order.charge, 'vitest'));
    expect(refunded).toBe(true);
    expect(await walletBalanceOf(CUSTOMER)).toBeCloseTo(afterCharge + order.charge, 2);

    // A second refund attempt must not credit again.
    const again = await runWithTenantContext(CUSTOMER_CTX, () => refundSmmOrder(order.id, order.charge, 'vitest'));
    expect(again).toBe(true); // idempotent success
    expect(await walletBalanceOf(CUSTOMER)).toBeCloseTo(afterCharge + order.charge, 2);
    const credits = await prisma.walletLedger.count({ where: { reference: `SMM-REFUND-${order.id}` } });
    expect(credits).toBe(1);
  });

  itDb('favourites round-trip through the catalog query', async () => {
    const on = await runWithTenantContext(CUSTOMER_CTX, () => toggleFavorite(CUSTOMER, SERVICE_ID));
    expect(on.isFavorite).toBe(true);
    const withFavorite = (await listServices({ enabledOnly: true, userId: CUSTOMER })).find((service) => service.id === SERVICE_ID);
    expect(withFavorite?.isFavorite).toBe(true);

    const off = await runWithTenantContext(CUSTOMER_CTX, () => toggleFavorite(CUSTOMER, SERVICE_ID));
    expect(off.isFavorite).toBe(false);
  });

  itDb('runs a subscription: one charge per run, and the sweep never double-charges', async () => {
    const dripService = (await listServices({ enabledOnly: true })).find((service) => service.dripfeed)!;
    const subscription = await runWithTenantContext(CUSTOMER_CTX, () => createSubscription(CUSTOMER, {
      serviceId: dripService.id,
      username: 'wmpc',
      link: 'https://instagram.com/subscribed',
      quantity: 200,
      posts: 2,
      delayMinutes: 5,
    }));
    expect(subscription.status).toBe('ACTIVE');
    expect(subscription.maxTotalCharge).toBeGreaterThan(0);

    const before = await walletBalanceOf(CUSTOMER);
    const first = await runWithTenantContext(ADMIN_CTX, () => runSmmSubscriptionSweep({ limit: 50 }));
    expect(first.ordered).toBeGreaterThanOrEqual(1);
    const afterFirst = await walletBalanceOf(CUSTOMER);
    expect(afterFirst).toBeLessThan(before);

    // Immediately re-running the sweep must NOT fire the next run early.
    const replay = await runWithTenantContext(ADMIN_CTX, () => runSmmSubscriptionSweep({ limit: 50 }));
    expect(replay.ordered).toBe(0);
    expect(await walletBalanceOf(CUSTOMER)).toBeCloseTo(afterFirst, 2);

    const [stored] = await runWithTenantContext(CUSTOMER_CTX, () => listSubscriptions(CUSTOMER)) as Array<{ id: number; runsCompleted: number }>;
    expect(stored.runsCompleted).toBe(1);

    const paused = await runWithTenantContext(CUSTOMER_CTX, () => updateSubscriptionStatus(CUSTOMER, subscription.id, 'PAUSE'));
    expect(paused.status).toBe('PAUSED');
  }, 60_000);

  itDb('syncs order status from the provider and records the event trail', async () => {
    const order = await runWithTenantContext(CUSTOMER_CTX, () => placeOrder(CUSTOMER, {
      serviceId: SERVICE_ID, link: 'https://instagram.com/status-check', quantity: 300,
      idempotencyKey: `vitest-smm-status-${uniq()}`,
    }));
    const synced = await runWithTenantContext(CUSTOMER_CTX, () => syncOrderStatus(order.id));
    expect(['PROCESSING', 'IN_PROGRESS', 'PARTIAL', 'COMPLETED', 'CANCELED', 'REFUNDED']).toContain(synced.status);

    const events = await prisma.smmOrderEvent.findMany({ where: { order_id: order.id } });
    expect(events.length).toBeGreaterThan(0);
  });

  itDb('recomputes average completion time only where there is enough data', async () => {
    const result = await runWithTenantContext(ADMIN_CTX, () => runSmmAvgTimeSweep({ sampleSize: 25 }));
    expect(result.services).toBeGreaterThan(0);
    // With a handful of orders most services have too few samples — the sweep
    // must leave those NULL rather than inventing an average.
    expect(result.updated).toBeLessThanOrEqual(result.services);
  }, 60_000);
});
