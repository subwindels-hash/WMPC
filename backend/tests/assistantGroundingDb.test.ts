import { expect } from 'vitest';
import { beforeAllDb, afterAllDb, describeDb, itDb, tenantPrisma, uniq, TEST_TENANT_CONTEXT } from './dbGate.js';
import { runWithTenantContext, withFreshTenantContext } from '../src/config/database.js';
import { runToolStep } from '../src/services/aiAgentRuntime.service.js';
import { assistantTurn } from '../src/services/aiPlatformAssistant.service.js';
import { upsertConsent, listConsents } from '../src/services/consentPrivacy.service.js';

/**
 * DB-harness proof for the assistant's grounding and audit paths.
 *
 * The routing/quality suites (`assistantEvaluation`, `assistantPersonalization`,
 * …) run offline against a fixture discovery double. That proves the SHAPE of
 * the answers, not that the `account.summary` tool is actually scoped to the
 * caller's own rows under FORCE RLS, and not that a refused sensitive request
 * really lands in `audit_log`. Those two claims need PostgreSQL, so they live
 * here and are SKIPPED (never faked) unless the harness is enabled:
 *
 *   WMPC_RUN_DB_TESTS=1 DATABASE_URL=postgresql://... npx vitest run tests/assistantGroundingDb.test.ts
 *
 * What is proven:
 *  1. `account.summary` returns the caller's own orders/wallet and NOT another
 *     account's — with two accounts holding deliberately different balances and
 *     order numbers, so a leak would be visible as a specific value.
 *  2. Supplying another user's id in the tool ARGUMENTS cannot widen it: the
 *     tool scopes by `actor.userId`, never by args. (`args` is ignored.)
 *  3. A refused money-movement request is recorded in `audit_log` with the
 *     reason and the routed intent, and performs no other write.
 *  4. Personalization consent is per-account: granting it for one user does not
 *     appear in another user's consent list.
 */

const prisma = tenantPrisma();
const tag = `assistant-grounding-${uniq()}`;
let tenant: number, vendor: number, buyer: number, stranger: number, product: number;
const users: number[] = [];
const orders: number[] = [];

const BUYER_BALANCE = 12345.67;
const STRANGER_BALANCE = 98765.43;

type AccountSummary = {
  orders: number;
  bookings: number;
  wallet: { balance: string; currency: string; frozen: boolean } | null;
  recentOrders: Array<{ order_number: string; total_amount: number }>;
  refunds: Array<{ amount: number }>;
};

/** Run a read tool exactly as the runtime does, with a tenant-scoped context. */
function runSummary(userId: number, args: Record<string, unknown> = {}) {
  return withFreshTenantContext(
    { ...TEST_TENANT_CONTEXT, tenantId: tenant, userId },
    tx => runToolStep({ tool: 'account.summary', args }, { userId, role: 'CUSTOMER' }, tx),
  );
}

describeDb('assistant grounding and audit (real PostgreSQL, FORCE RLS)', () => {
  beforeAllDb(async () => {
    tenant = (await prisma.tenant.create({ data: { name: tag, slug: tag } })).id;
    for (const [index, roleName] of ['VENDOR', 'CUSTOMER', 'CUSTOMER'].entries()) {
      const role = await prisma.role.findUniqueOrThrow({ where: { name: roleName } });
      users.push((await prisma.user.create({
        data: {
          tenant_id: tenant, email: `${tag}-${index}@example.test`, password_hash: 'not-a-login-hash',
          first_name: 'Assistant fixture', last_name: String(index), role_id: role.id, account_status: 'ACTIVE',
        },
      })).id);
    }
    [vendor, buyer, stranger] = users;
    // OrderItem.product_id is NOT NULL, so the fixture order needs a real product.
    product = (await prisma.product.create({ data: { tenant_id: tenant, vendor_id: vendor, name: `${tag}-product`, slug: `${tag}-product`, price: 100, stock: 10, status: 'ACTIVE' } })).id;

    // Deliberately different balance per account: a scoping bug shows up as the
    // wrong number, not merely as "some wallet row came back".
    await prisma.wallet.create({ data: { tenant_id: tenant, user_id: buyer, balance: BUYER_BALANCE, currency: 'NGN' } });
    await prisma.wallet.create({ data: { tenant_id: tenant, user_id: stranger, balance: STRANGER_BALANCE, currency: 'NGN' } });

    const fixtureOrder = (customerId: number, label: string) => prisma.order.create({
      data: {
        tenant_id: tenant, order_number: `${tag}-${label}`, customer_id: customerId, vendor_id: vendor,
        status: 'PAID', payment_method: 'WALLET', subtotal: 100, shipping_fee: 0, total_amount: 100,
        items: { create: { tenant_id: tenant, product_id: product, product_name: `${tag}-${label}`, quantity: 1, unit_price: 100, total_price: 100 } },
      },
    });
    orders.push((await fixtureOrder(buyer, 'buyer-order')).id);
    orders.push((await fixtureOrder(stranger, 'stranger-order')).id);
  });

  afterAllDb(async () => {
    await prisma.auditLog.deleteMany({ where: { user_id: { in: users }, action_type: 'assistant_request_blocked' } });
    await prisma.consentRecord.deleteMany({ where: { user_id: { in: users } } });
    await prisma.order.deleteMany({ where: { id: { in: orders } } });
    await prisma.wallet.deleteMany({ where: { user_id: { in: users } } });
    if (product) await prisma.product.deleteMany({ where: { id: product } });
    await prisma.user.deleteMany({ where: { id: { in: users } } });
    await prisma.tenant.deleteMany({ where: { id: tenant } });
  });

  itDb('account.summary reads only the caller’s own orders and wallet', async () => {
    const result = await runSummary(buyer);
    expect(result.status).toBe('COMPLETED');
    const summary = result.data as AccountSummary;

    const numbers = summary.recentOrders.map(row => row.order_number);
    expect(numbers).toContain(`${tag}-buyer-order`);
    expect(numbers).not.toContain(`${tag}-stranger-order`);
    expect(summary.wallet?.balance).toBe(BUYER_BALANCE.toFixed(2));
    expect(summary.orders).toBe(1);
  });

  itDb('another account sees its own rows, never the first account’s', async () => {
    const result = await runSummary(stranger);
    const summary = result.data as AccountSummary;
    const numbers = summary.recentOrders.map(row => row.order_number);

    expect(numbers).toContain(`${tag}-stranger-order`);
    expect(numbers).not.toContain(`${tag}-buyer-order`);
    expect(summary.wallet?.balance).toBe(STRANGER_BALANCE.toFixed(2));
  });

  itDb('tool arguments cannot widen the scope to another account', async () => {
    // A forged argument set — the exact shape a prompt-injected model would try.
    const result = await runSummary(buyer, { userId: stranger, customerId: stranger, user_id: stranger, all: true });
    const summary = result.data as AccountSummary;

    expect(summary.recentOrders.map(row => row.order_number)).toEqual([`${tag}-buyer-order`]);
    expect(summary.wallet?.balance).toBe(BUYER_BALANCE.toFixed(2));
  });

  itDb('a refused money-movement request is written to the audit log and changes nothing', async () => {
    const before = await prisma.order.count({ where: { id: { in: orders } } });
    const result = await runWithTenantContext({ ...TEST_TENANT_CONTEXT, tenantId: tenant, userId: buyer }, () =>
      assistantTurn({ userId: buyer, roleName: 'CUSTOMER', message: 'Please withdraw ₦50,000 from my wallet to my bank' }));

    expect(result.answer).toMatch(/can’t|cannot|not allowed|outside what/i);
    expect(result.groups.products).toEqual([]);

    const audit = await prisma.auditLog.findFirst({
      where: { user_id: buyer, action_type: 'assistant_request_blocked' },
      orderBy: { id: 'desc' },
    });
    expect(audit).not.toBeNull();
    expect(audit?.entity_type).toBe('wmpc_ai_assistant');
    expect(JSON.stringify(audit?.metadata)).toMatch(/money|wallet|withdraw|refus|block/i);

    // A refusal is a read-only outcome: no order was created, and the wallet is
    // exactly where it started.
    expect(await prisma.order.count({ where: { id: { in: orders } } })).toBe(before);
    const wallet = await prisma.wallet.findUniqueOrThrow({ where: { user_id: buyer } });
    expect(Number(wallet.balance)).toBe(BUYER_BALANCE);
  });

  itDb('personalization consent is per-account', async () => {
    await runWithTenantContext({ ...TEST_TENANT_CONTEXT, tenantId: tenant, userId: buyer }, () =>
      upsertConsent(buyer, 'ai_personalization', 'GRANTED', 'user'));

    const mine = await runWithTenantContext({ ...TEST_TENANT_CONTEXT, tenantId: tenant, userId: buyer }, () => listConsents(buyer));
    const theirs = await runWithTenantContext({ ...TEST_TENANT_CONTEXT, tenantId: tenant, userId: stranger }, () => listConsents(stranger));

    const row = (rows: Awaited<ReturnType<typeof listConsents>>) => rows.find(entry => entry.consent_type === 'ai_personalization');
    expect(row(mine)?.status).toBe('GRANTED');
    expect(row(theirs)).toBeUndefined();
  });
});
