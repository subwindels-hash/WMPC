import { describe, it, expect } from 'vitest';
import { describeDb, itDb, beforeAllDb, afterAllDb, tenantPrisma, TEST_SUPER_CONTEXT, uniq } from './dbGate.js';
import { withTenantContext, runWithTenantContext } from '../src/config/database.js';
import {
  searchWmpcProducts,
  addToWmpcCart,
  checkoutWmpc,
  resumeWmpcCheckout,
  assistantSearchWmpc,
} from '../src/services/whatsapp/whatsApp.shopping.service.js';
import { createTypedProduct } from '../src/services/productTypeEngine.service.js';

const prisma = tenantPrisma();

// ---------------------------------------------------------------------------
// Session 36 Module 4 — WhatsApp commerce bridge (spec §19).
// Run against real PostgreSQL 17.10 under full FORCE RLS.
// Proves the bot is a CHANNEL into the ONE checkout engine:
//   bot search → REAL products; bot checkout → server-created PENDING order +
//   gateway intent (same createOrder the web uses); payment resume from the
//   /checkout/wa landing page → payOrderWithWallet → Module 2 entitlement
//   dispatch (TicketPurchase for EVENT_TICKET). Verified-identity and
//   account-ownership rules are enforced; provisional identities cannot pay.
// ID range 865xxx (unclaimed — suites own 860/861/862/863).
// ---------------------------------------------------------------------------

const VENDOR = 865001;
const CUSTOMER = 865002;
const EVENT = 865101;
const TICKET = 865102;
const WA_ID = '2348012345678';

/** Product id created during seeding (autoincrement — captured, not assumed). */
let PRODUCT_ID = 0;

const CUSTOMER_CTX = {
  tenantId: 1,
  userId: CUSTOMER,
  platformRole: 'CUSTOMER' as const,
  tenantRole: 'CUSTOMER' as const,
  serviceIdentity: 'vitest.wabridge',
  requestId: 'wabridge',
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
             VALUES (${VENDOR}, 1, 'wab-vendor@example.com', 'x', 'Wa', 'Vendor', ${vendorRole}, NOW()) ON CONFLICT (id) DO NOTHING`);
    await q(`INSERT INTO users (id, tenant_id, email, password_hash, first_name, last_name, role_id, updated_at)
             VALUES (${CUSTOMER}, 1, 'wab-customer@example.com', 'x', 'Wa', 'Customer', ${customerRole}, NOW()) ON CONFLICT (id) DO NOTHING`);
    await q(`INSERT INTO wallets (id, tenant_id, user_id, balance, updated_at) VALUES (${VENDOR}, 1, ${VENDOR}, 0, NOW()) ON CONFLICT (id) DO NOTHING`);
    await q(`INSERT INTO wallets (id, tenant_id, user_id, balance, updated_at) VALUES (${CUSTOMER}, 1, ${CUSTOMER}, 1000000, NOW()) ON CONFLICT (id) DO NOTHING`);
    await q(`INSERT INTO events (id, tenant_id, vendor_id, title, slug, start_time, end_time, status, updated_at)
             VALUES (${EVENT}, 1, ${VENDOR}, 'WA Bridge Masterclass', 'wab-event-${EVENT}', NOW() + INTERVAL '7 days', NOW() + INTERVAL '8 days', 'PUBLISHED', NOW())
             ON CONFLICT (id) DO NOTHING`);
    await q(`INSERT INTO event_tickets (id, tenant_id, event_id, name, price, quantity_total, quantity_sold, created_at)
             VALUES (${TICKET}, 1, ${EVENT}, 'General Admission', 5000, 100, 0, NOW()) ON CONFLICT (id) DO NOTHING`);
    // Verified WhatsApp ↔ WMPC identity link (the bot resolves this).
    await q(`INSERT INTO identity_federations (id, tenant_id, provider, user_id, external_id, created_at)
             VALUES (865301, 1, 'whatsapp', ${CUSTOMER}, '${WA_ID}', NOW()) ON CONFLICT (id) DO NOTHING`);
    for (const [t, max] of [['users', CUSTOMER], ['roles', 9002], ['events', EVENT], ['event_tickets', TICKET], ['identity_federations', 865301]] as Array<[string, number]>) {
      await q(`SELECT setval(pg_get_serial_sequence('${t}','id'), GREATEST((SELECT COALESCE(MAX(id),1) FROM ${t}), ${max}))`);
    }
  });
  // The EVENT_TICKET product must exist before the bridge tests run. Created
  // through the REAL typed-create path under a vendor tenant context (the
  // platform SUPER context would leave the row unstamped → FORCE-RLS reject).
  const created = await runWithTenantContext(
    { tenantId: 1, userId: VENDOR, platformRole: 'VENDOR', tenantRole: 'VENDOR', serviceIdentity: 'vitest.wabridge', requestId: 'wabridge-seed' },
    () => createTypedProduct(VENDOR, 'EVENT_TICKET', {
      name: `WAB Bridge Masterclass Ticket ${uniq()}`,
      description: 'WhatsApp bridge event ticket product fixture',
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
    await q(`DELETE FROM identity_federations WHERE id = 865301`);
    await q(`DELETE FROM users WHERE id IN (${VENDOR}, ${CUSTOMER})`);
  });
}

describeDb('whatsapp commerce bridge: bot → checkout → wallet payment → entitlements (DB)', () => {
beforeAllDb(async () => {
  await seedFixtures();
});

afterAllDb(async () => {
  await cleanup();
});

itDb('bot search returns REAL ACTIVE products (never fabricated)', async () => {
  await runWithTenantContext(CUSTOMER_CTX, async () => {
    // Text search through the SAME pipeline /search + voice use.
    const result = await searchWmpcProducts('WAB Bridge Masterclass Ticket', { limit: 5 });
    const items = (result as any)?.items ?? [];
    expect(items.some((p: any) => p.id === PRODUCT_ID)).toBe(true);
    // AI assistant surface returns REAL products with reasons.
    const ai = await assistantSearchWmpc('WAB Bridge Masterclass Ticket', { limit: 5 });
    expect(ai.matches.length).toBeGreaterThan(0);
    expect(ai.matches.some((m: { product_id: number }) => m.product_id === PRODUCT_ID)).toBe(true);
    expect(ai.matches[0].reason.length).toBeGreaterThan(0);
  });
});

itDb('bot checkout creates a PENDING order + gateway intent through the ONE order engine', async () => {
  await runWithTenantContext(CUSTOMER_CTX, async () => {
    await addToWmpcCart(WA_ID, PRODUCT_ID, 1);
    const checkout = await checkoutWmpc(WA_ID, {});
    expect(checkout.orders.length).toBe(1);
    const { order, intent } = checkout.orders[0];
    expect(order.status).toBe('PENDING');
    expect(order.customer_id).toBe(CUSTOMER);
    expect(Number(order.total_amount)).toBeGreaterThan(0);
    expect(intent).not.toBeNull();
    expect(intent.intent_key).toContain(`ORDER-${order.id}`);
    // Idempotency key proves it is the bot channel's own key.
    const dbOrder = await prisma.order.findUnique({ where: { id: order.id }, select: { idempotency_key: true } });
    expect(dbOrder?.idempotency_key ?? '').toContain('wa:checkout:');
  });
});

itDb('resume checkout pays via wallet and Module 2 dispatches the ticket entitlement', async () => {
  await runWithTenantContext(CUSTOMER_CTX, async () => {
    // Checkout marks the cart CONVERTED, so re-add before replaying checkout
    // (the idempotency key replays the SAME PENDING order — never a duplicate).
    await addToWmpcCart(WA_ID, PRODUCT_ID, 1);
    const checkout = await checkoutWmpc(WA_ID, {}); // idempotent replay → same order
    const orderId = checkout.orders[0].order.id;
    const orderNumber = checkout.orders[0].order.order_number;
    const total = Number(checkout.total);

    const resumed = await resumeWmpcCheckout({ waId: WA_ID, authUserId: CUSTOMER });
    expect(resumed.paidOrders.length).toBe(1);
    expect(resumed.total).toBe(total);
    expect(resumed.paidOrders[0].order_number).toBe(orderNumber);

    const dbOrder = await prisma.order.findUnique({ where: { id: orderId }, select: { status: true } });
    expect(dbOrder?.status).toBe('PAID');

    // Module 2 unified entitlement dispatch: EVENT_TICKET → QR TicketPurchase.
    const ticket = await prisma.ticketPurchase.findFirst({ where: { order_id: orderId } });
    expect(ticket).not.toBeNull();
    expect(ticket?.status).toBe('PAID');
    expect(ticket?.ticket_code).toMatch(/^WMPC-/);
  });
});

itDb('resume is idempotent: replaying after payment finds nothing left to pay (no double charge)', async () => {
  await runWithTenantContext(CUSTOMER_CTX, async () => {
    // The order was already PAID by the previous test → no PENDING rows → 404.
    await expect(resumeWmpcCheckout({ waId: WA_ID, authUserId: CUSTOMER })).rejects.toMatchObject({ code: 'NO_PENDING_ORDER', statusCode: 404 });
    // No second TicketPurchase was issued for the same order.
    const paidOrder = await prisma.order.findFirst({ where: { customer_id: CUSTOMER, status: 'PAID' } });
    expect(paidOrder).not.toBeNull();
    const count = await prisma.ticketPurchase.count({ where: { order_id: paidOrder!.id } });
    expect(count).toBe(1); // exactly the first grant, no duplicates from replay
  });
});

itDb('a different signed-in account cannot pay another identity’s bot order', async () => {
  await expect(resumeWmpcCheckout({ waId: WA_ID, authUserId: 999999 })).rejects.toMatchObject({ code: 'FORBIDDEN', statusCode: 403 });
});

itDb('an unlinked (provisional) WhatsApp identity cannot resume payment', async () => {
  await expect(resumeWmpcCheckout({ waId: '2348099999999', authUserId: CUSTOMER })).rejects.toMatchObject({ code: 'WHATSAPP_VERIFICATION_REQUIRED', statusCode: 401 });
});

itDb('resume with no pending bot checkout returns 404', async () => {
  // New verified identity with no pending order.
  const otherCustomer = 865003;
  await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    const q = (tx as unknown as { $executeRawUnsafe: (s: string) => Promise<unknown> }).$executeRawUnsafe.bind(tx);
    await q(`INSERT INTO users (id, tenant_id, email, password_hash, first_name, last_name, role_id, updated_at)
             VALUES (${otherCustomer}, 1, 'wab-other@example.com', 'x', 'Wa', 'Other', 9001, NOW()) ON CONFLICT (id) DO NOTHING`);
    await q(`INSERT INTO identity_federations (id, tenant_id, provider, user_id, external_id, created_at)
             VALUES (865302, 1, 'whatsapp', ${otherCustomer}, '2348098888888', NOW()) ON CONFLICT (id) DO NOTHING`);
    await q(`SELECT setval(pg_get_serial_sequence('users','id'), GREATEST((SELECT COALESCE(MAX(id),1) FROM users), ${otherCustomer}))`);
    await q(`SELECT setval(pg_get_serial_sequence('identity_federations','id'), GREATEST((SELECT COALESCE(MAX(id),1) FROM identity_federations), 865302))`);
  });
  await expect(
    runWithTenantContext({ ...CUSTOMER_CTX, userId: otherCustomer }, () =>
      resumeWmpcCheckout({ waId: '2348098888888', authUserId: otherCustomer }),
    ),
  ).rejects.toMatchObject({ code: 'NO_PENDING_ORDER', statusCode: 404 });
});
});
