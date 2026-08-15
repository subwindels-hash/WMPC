import { describe, it, expect } from 'vitest';
import { describeDb, itDb, beforeAllDb, afterAllDb, tenantPrisma, TEST_SUPER_CONTEXT, uniq } from './dbGate.js';
import { withTenantContext, runWithTenantContext } from '../src/config/database.js';
import {
  searchWmpcProducts,
  addToWmpcCart,
  checkoutWmpc,
  resumeTelegramCheckout,
  assistantSearchWmpc,
} from '../src/services/telegram/telegram.shopping.service.js';
import { createTypedProduct } from '../src/services/productTypeEngine.service.js';

const prisma = tenantPrisma();

// ---------------------------------------------------------------------------
// Session 36 Module 4 — Telegram commerce bridge (spec §19).
// Run against real PostgreSQL 17.10 under full FORCE RLS. Mirrors the
// WhatsApp bridge suite: the Telegram bot is a CHANNEL into the ONE checkout
// engine — bot checkout creates the order via createOrder, and the /checkout/tg
// landing-page resume pays it through payOrderWithWallet so Module 2's
// entitlement dispatcher fires (EVENT_TICKET → TicketPurchase).
// ID range 865xxx (unclaimed — suites own 860/861/862/863).
// ---------------------------------------------------------------------------

const VENDOR = 865004;
const CUSTOMER = 865005;
const EVENT = 865105;
const TICKET = 865106;
const TG_ID = '999000456';

let PRODUCT_ID = 0;

const CUSTOMER_CTX = {
  tenantId: 1,
  userId: CUSTOMER,
  platformRole: 'CUSTOMER' as const,
  tenantRole: 'CUSTOMER' as const,
  serviceIdentity: 'vitest.tgbridge',
  requestId: 'tgbridge',
};

async function seedFixtures() {
  await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    const q = (tx as unknown as { $executeRawUnsafe: (s: string) => Promise<unknown> }).$executeRawUnsafe.bind(tx);
    const run = async (sql: string) =>
      ((tx as unknown as { $queryRawUnsafe: (s: string) => Promise<Array<Record<string, unknown>>> }).$queryRawUnsafe.bind(tx)(sql) as unknown);
    await q(`INSERT INTO roles (id, name, updated_at) VALUES (9001, 'CUSTOMER', NOW()) ON CONFLICT (id) DO NOTHING`);
    await q(`INSERT INTO roles (id, name, updated_at) VALUES (9002, 'VENDOR', NOW()) ON CONFLICT (id) DO NOTHING`);
    const vendorRole = ((await run(`SELECT id FROM roles WHERE name = 'VENDOR' LIMIT 1`)) as Array<{ id: number }>)[0]?.id ?? 9002;
    const customerRole = ((await run(`SELECT id FROM roles WHERE name = 'CUSTOMER' LIMIT 1`)) as Array<{ id: number }>)[0]?.id ?? 9001;
    await q(`INSERT INTO users (id, tenant_id, email, password_hash, first_name, last_name, role_id, updated_at)
             VALUES (${VENDOR}, 1, 'tgb-vendor@example.com', 'x', 'Tg', 'Vendor', ${vendorRole}, NOW()) ON CONFLICT (id) DO NOTHING`);
    await q(`INSERT INTO users (id, tenant_id, email, password_hash, first_name, last_name, role_id, updated_at)
             VALUES (${CUSTOMER}, 1, 'tgb-customer@example.com', 'x', 'Tg', 'Customer', ${customerRole}, NOW()) ON CONFLICT (id) DO NOTHING`);
    await q(`INSERT INTO wallets (id, tenant_id, user_id, balance, updated_at) VALUES (${VENDOR}, 1, ${VENDOR}, 0, NOW()) ON CONFLICT (id) DO NOTHING`);
    await q(`INSERT INTO wallets (id, tenant_id, user_id, balance, updated_at) VALUES (${CUSTOMER}, 1, ${CUSTOMER}, 1000000, NOW()) ON CONFLICT (id) DO NOTHING`);
    await q(`INSERT INTO events (id, tenant_id, vendor_id, title, slug, start_time, end_time, status, updated_at)
             VALUES (${EVENT}, 1, ${VENDOR}, 'TG Bridge Masterclass', 'tgb-event-${EVENT}', NOW() + INTERVAL '7 days', NOW() + INTERVAL '8 days', 'PUBLISHED', NOW())
             ON CONFLICT (id) DO NOTHING`);
    await q(`INSERT INTO event_tickets (id, tenant_id, event_id, name, price, quantity_total, quantity_sold, created_at)
             VALUES (${TICKET}, 1, ${EVENT}, 'General Admission', 5000, 100, 0, NOW()) ON CONFLICT (id) DO NOTHING`);
    await q(`INSERT INTO identity_federations (id, tenant_id, provider, user_id, external_id, created_at)
             VALUES (865303, 1, 'telegram', ${CUSTOMER}, '${TG_ID}', NOW()) ON CONFLICT (id) DO NOTHING`);
    for (const [t, max] of [['users', CUSTOMER], ['roles', 9002], ['events', EVENT], ['event_tickets', TICKET], ['identity_federations', 865303]] as Array<[string, number]>) {
      await q(`SELECT setval(pg_get_serial_sequence('${t}','id'), GREATEST((SELECT COALESCE(MAX(id),1) FROM ${t}), ${max}))`);
    }
  });
  const created = await runWithTenantContext(
    { tenantId: 1, userId: VENDOR, platformRole: 'VENDOR', tenantRole: 'VENDOR', serviceIdentity: 'vitest.tgbridge', requestId: 'tgbridge-seed' },
    () => createTypedProduct(VENDOR, 'EVENT_TICKET', {
      name: `TGB Bridge Masterclass Ticket ${uniq()}`,
      description: 'Telegram bridge event ticket product fixture',
      price: 5000,
      eventId: EVENT,
      ticketTypeId: TICKET,
      publish: true,
    }),
  );
  PRODUCT_ID = created.product.id;
}

async function cleanup() {
  await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    const q = (tx as unknown as { $executeRawUnsafe: (s: string) => Promise<unknown> }).$executeRawUnsafe.bind(tx);
    const productSet = `(SELECT id FROM products WHERE vendor_id = ${VENDOR})`;
    await q(`DELETE FROM ticket_purchases WHERE event_id = ${EVENT}`);
    await q(`DELETE FROM event_tickets WHERE event_id = ${EVENT}`);
    await q(`DELETE FROM events WHERE id = ${EVENT}`);
    await q(`DELETE FROM payment_intents WHERE order_id IN (SELECT id FROM orders WHERE vendor_id = ${VENDOR} OR customer_id = ${CUSTOMER})`);
    await q(`DELETE FROM shipment_status_history WHERE shipment_id IN (SELECT id FROM shipments WHERE order_id IN (SELECT id FROM orders WHERE vendor_id = ${VENDOR} OR customer_id = ${CUSTOMER}))`);
    await q(`DELETE FROM shipments WHERE order_id IN (SELECT id FROM orders WHERE vendor_id = ${VENDOR} OR customer_id = ${CUSTOMER})`);
    await q(`DELETE FROM escrow_events WHERE escrow_id IN (SELECT id FROM escrow_ledger WHERE order_id IN (SELECT id FROM orders WHERE vendor_id = ${VENDOR} OR customer_id = ${CUSTOMER}))`);
    await q(`DELETE FROM escrow_ledger WHERE order_id IN (SELECT id FROM orders WHERE vendor_id = ${VENDOR} OR customer_id = ${CUSTOMER})`);
    await q(`DELETE FROM commission_records WHERE order_id IN (SELECT id FROM orders WHERE vendor_id = ${VENDOR} OR customer_id = ${CUSTOMER})`);
    await q(`DELETE FROM refunds WHERE order_id IN (SELECT id FROM orders WHERE vendor_id = ${VENDOR} OR customer_id = ${CUSTOMER})`);
    await q(`DELETE FROM promotion_usages WHERE order_id IN (SELECT id FROM orders WHERE vendor_id = ${VENDOR} OR customer_id = ${CUSTOMER})`);
    await q(`DELETE FROM order_items WHERE product_id IN ${productSet}`);
    await q(`DELETE FROM orders WHERE vendor_id = ${VENDOR} OR customer_id = ${CUSTOMER}`);
    await q(`DELETE FROM cart_sessions WHERE user_id = ${CUSTOMER}`);
    await q(`DELETE FROM product_media WHERE product_id IN ${productSet}`);
    await q(`DELETE FROM product_visual_index WHERE product_id IN ${productSet}`);
    await q(`DELETE FROM products WHERE vendor_id = ${VENDOR}`);
    await q(`DELETE FROM identity_federations WHERE id = 865303`);
    await q(`DELETE FROM users WHERE id IN (${VENDOR}, ${CUSTOMER})`);
  });
}

describeDb('telegram commerce bridge: bot → checkout → wallet payment → entitlements (DB)', () => {
beforeAllDb(async () => {
  await seedFixtures();
});

afterAllDb(async () => {
  await cleanup();
});

itDb('bot search + AI assistant return REAL products', async () => {
  await runWithTenantContext(CUSTOMER_CTX, async () => {
    const result = await searchWmpcProducts('TGB Bridge Masterclass Ticket', { limit: 5 });
    const items = (result as any)?.items ?? [];
    expect(items.some((p: any) => p.id === PRODUCT_ID)).toBe(true);
    const ai = await assistantSearchWmpc('TGB Bridge Masterclass Ticket', { limit: 5 });
    expect(ai.matches.length).toBeGreaterThan(0);
    expect(ai.matches.some((m: { product_id: number }) => m.product_id === PRODUCT_ID)).toBe(true);
  });
});

itDb('bot checkout creates a PENDING order with the Telegram idempotency prefix', async () => {
  await runWithTenantContext(CUSTOMER_CTX, async () => {
    await addToWmpcCart(TG_ID, PRODUCT_ID, 1);
    const checkout = await checkoutWmpc(TG_ID, {});
    expect(checkout.orders.length).toBe(1);
    const { order, intent } = checkout.orders[0];
    expect(order.status).toBe('PENDING');
    expect(order.customer_id).toBe(CUSTOMER);
    expect(intent).not.toBeNull();
    const dbOrder = await prisma.order.findUnique({ where: { id: order.id }, select: { idempotency_key: true } });
    expect(dbOrder?.idempotency_key ?? '').toContain('wmpc_tg:');
    expect(dbOrder?.idempotency_key ?? '').toContain(':checkout:');
  });
});

itDb('resume checkout pays via wallet and Module 2 dispatches the ticket entitlement', async () => {
  await runWithTenantContext(CUSTOMER_CTX, async () => {
    // Checkout marks the cart CONVERTED, so re-add before replaying checkout
    // (the idempotency key replays the SAME PENDING order — never a duplicate).
    await addToWmpcCart(TG_ID, PRODUCT_ID, 1);
    const checkout = await checkoutWmpc(TG_ID, {});
    const orderId = checkout.orders[0].order.id;
    const orderNumber = checkout.orders[0].order.order_number;

    const resumed = await resumeTelegramCheckout({ telegramUserId: TG_ID, authUserId: CUSTOMER });
    expect(resumed.paidOrders.length).toBe(1);
    expect(resumed.paidOrders[0].order_number).toBe(orderNumber);

    const dbOrder = await prisma.order.findUnique({ where: { id: orderId }, select: { status: true } });
    expect(dbOrder?.status).toBe('PAID');

    const ticket = await prisma.ticketPurchase.findFirst({ where: { order_id: orderId } });
    expect(ticket).not.toBeNull();
    expect(ticket?.status).toBe('PAID');
    expect(ticket?.ticket_code).toMatch(/^WMPC-/);
  });
});

itDb('a different signed-in account cannot pay another identity’s bot order', async () => {
  await expect(resumeTelegramCheckout({ telegramUserId: TG_ID, authUserId: 999999 })).rejects.toMatchObject({ code: 'FORBIDDEN', statusCode: 403 });
});

itDb('an unlinked (provisional) Telegram identity cannot resume payment', async () => {
  await expect(resumeTelegramCheckout({ telegramUserId: '999777000', authUserId: CUSTOMER })).rejects.toMatchObject({ code: 'TELEGRAM_VERIFICATION_REQUIRED', statusCode: 401 });
});

itDb('resume after payment finds nothing left to pay (no double charge)', async () => {
  await runWithTenantContext(CUSTOMER_CTX, async () => {
    await expect(resumeTelegramCheckout({ telegramUserId: TG_ID, authUserId: CUSTOMER })).rejects.toMatchObject({ code: 'NO_PENDING_ORDER', statusCode: 404 });
  });
});
});
