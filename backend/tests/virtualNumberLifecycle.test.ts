import { expect } from 'vitest';
import { describeDb, itDb, beforeAllDb, afterAllDb, tenantPrisma, uniq, TEST_SUPER_CONTEXT } from './dbGate.js';
import { withTenantContext } from '../src/config/database.js';
import { purchaseService, assignVirtualNumber, renewVirtualNumber, suspendVirtualNumber, resumeVirtualNumber, releaseVirtualNumber, listMyOrders, ensureDefaultCatalog } from '../src/services/nigerianService.service.js';
import { getWallet } from '../src/services/wallet.service.js';

const prisma = tenantPrisma();

// ---------------------------------------------------------------------------
// Virtual number lifecycle completion (session 35): assign / renew /
// suspend / resume on top of the existing activate-on-purchase + release.
// WMPC-side state is authoritative; money moves through the wallet ledger.
// ---------------------------------------------------------------------------

const SUBSCRIBER = 830001;
const ASSIGNEE = 830002;

async function seedUsers() {
  await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    const q = (tx as unknown as { $executeRawUnsafe: (s: string) => Promise<unknown> }).$executeRawUnsafe.bind(tx);
    await q(`INSERT INTO roles (id, name, updated_at) VALUES (9001, 'CUSTOMER', NOW()) ON CONFLICT DO NOTHING`);
    for (const [id, email] of [[SUBSCRIBER, 'vn-subscriber@example.com'], [ASSIGNEE, 'vn-assignee@example.com']]) {
      await q(`INSERT INTO users (id, tenant_id, email, password_hash, first_name, last_name, role_id, updated_at)
               VALUES (${id}, 1, '${email}', 'x', 'Number', 'User', (SELECT id FROM roles WHERE name = 'CUSTOMER' ORDER BY id LIMIT 1), NOW()) ON CONFLICT (id) DO NOTHING`);
    }
    await q(`INSERT INTO wallets (id, tenant_id, user_id, balance, updated_at) VALUES (830001, 1, ${SUBSCRIBER}, 100000, NOW())
             ON CONFLICT (id) DO UPDATE SET balance = 100000`);
  });
}

function errOf(e: unknown) { return (e ?? {}) as { status?: number; code?: string; message?: string }; }

async function buyNumber(): Promise<number> {
  const order = await purchaseService(SUBSCRIBER, {
    serviceType: 'VIRTUAL_NUMBER', destination: '+1 500 555 0100', productCode: 'US-LOCAL',
    amount: 2000, paymentMethod: 'WALLET', idempotencyKey: `VN-${uniq()}`,
  });
  const orderId = (order as { id?: number }).id!;
  expect((order as { status?: string }).status).toBe('SUCCESS');
  return orderId;
}

describeDb('Virtual number lifecycle — assign / renew / suspend / resume', () => {
  beforeAllDb(async () => {
    await seedUsers();
    await ensureDefaultCatalog();
    await prisma.nigerianServiceOrder.deleteMany({});
    await prisma.walletLedger.deleteMany({ where: { wallet_id: 830001 } });
  });
  afterAllDb(async () => {
    await prisma.nigerianServiceOrder.deleteMany({});
    await prisma.walletLedger.deleteMany({ where: { wallet_id: 830001 } });
  });

  itDb('an ACTIVE number can be assigned to another WMPC user', async () => {
    const orderId = await buyNumber();
    const assigned = await assignVirtualNumber(SUBSCRIBER, orderId, { assignedUserId: ASSIGNEE, note: 'Front desk' });
    const payload = (assigned as { resource_assigned_to?: { assignedUserId?: number } }).resource_assigned_to;
    expect(payload?.assignedUserId).toBe(ASSIGNEE);
  });

  itDb('renewal debits the configured monthly fee and extends the expiry', async () => {
    const orderId = await buyNumber();
    const walletBefore = await getWallet(SUBSCRIBER);

    const renewed = await renewVirtualNumber(SUBSCRIBER, orderId, 3);
    const renewedOrder = (renewed as { resource_expires_at?: string | null; renewal_count?: number });
    expect(renewedOrder.resource_expires_at).toBeDefined();
    expect(renewedOrder.renewal_count).toBeGreaterThanOrEqual(3);

    // Renewal fee = 500 NGN/month × 3 = 1500.
    const walletAfter = await getWallet(SUBSCRIBER);
    expect(Number(walletAfter?.balance)).toBe(Math.round((Number(walletBefore?.balance) - 1500) * 100) / 100);

    // A second renewal extends from the current expiry (not from now).
    const first = new Date(renewedOrder.resource_expires_at!);
    const second = await renewVirtualNumber(SUBSCRIBER, orderId, 2);
    const secondExpiry = new Date((second as { resource_expires_at?: string }).resource_expires_at!);
    const expected = new Date(first);
    expected.setMonth(expected.getMonth() + 2);
    expect(Math.abs(secondExpiry.getTime() - expected.getTime())).toBeLessThan(60_000);
  });

  itDb('suspend blocks operations and resume restores the number', async () => {
    const orderId = await buyNumber();
    const suspended = await suspendVirtualNumber(SUBSCRIBER, orderId, 'Lost phone');
    expect((suspended as { resource_status?: string }).resource_status).toBe('SUSPENDED');
    expect((suspended as { resource_suspended_at?: string }).resource_suspended_at).toBeDefined();

    // Cannot suspend twice / renew while suspended.
    let err: any;
    try { await renewVirtualNumber(SUBSCRIBER, orderId, 1); } catch (e) { err = e; }
    expect(errOf(err).code).toBe('NUMBER_NOT_ACTIVE');

    const resumed = await resumeVirtualNumber(SUBSCRIBER, orderId);
    expect((resumed as { resource_status?: string }).resource_status).toBe('ACTIVE');
    expect((resumed as { resource_suspended_at?: string | null }).resource_suspended_at).toBeNull();

    // Still releasable at the end of life.
    const released = await releaseVirtualNumber(SUBSCRIBER, orderId);
    expect((released as { released?: boolean; order?: { resource_status?: string } }).order?.resource_status).toBe('RELEASED');
  });

  itDb('lifecycle operations are owner-scoped', async () => {
    const orderId = await buyNumber();
    let err: any;
    try { await assignVirtualNumber(ASSIGNEE, orderId, { assignedUserId: ASSIGNEE }); } catch (e) { err = e; }
    expect(errOf(err).code).toBe('FORBIDDEN');
    let err2: any;
    try { await suspendVirtualNumber(ASSIGNEE, orderId); } catch (e) { err2 = e; }
    expect(errOf(err2).code).toBe('FORBIDDEN');
  });

  itDb('released numbers reject further lifecycle operations', async () => {
    const orderId = await buyNumber();
    await releaseVirtualNumber(SUBSCRIBER, orderId);
    let err: any;
    try { await renewVirtualNumber(SUBSCRIBER, orderId, 1); } catch (e) { err = e; }
    expect(errOf(err).code).toBe('NUMBER_NOT_ACTIVE');
    let err2: any;
    try { await assignVirtualNumber(SUBSCRIBER, orderId, { assignedUserId: ASSIGNEE }); } catch (e) { err2 = e; }
    expect(errOf(err2).code).toBe('NUMBER_RELEASED');
  });
});
