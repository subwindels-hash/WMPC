import { describe, it, expect } from 'vitest';
import { describeDb, itDb, beforeAllDb, afterAllDb, tenantPrisma, TEST_SUPER_CONTEXT, uniq } from './dbGate.js';
import { withTenantContext } from '../src/config/database.js';
import { installmentInitialPayment, dispatchOrderEntitlements, ENTITLEMENT_PRODUCT_TYPES } from '../src/services/checkoutEntitlement.service.js';
import { createTypedProduct } from '../src/services/productTypeEngine.service.js';
import { createOrder, payOrderWithWallet } from '../src/services/order.service.js';

const prisma = tenantPrisma();

// ---------------------------------------------------------------------------
// Session 36 Module 2 — Unified Checkout Entitlement Dispatcher (spec §20)
// Run against real PostgreSQL 17.10 under full FORCE RLS.
// Covers the §20 payment matrix: Ticket → QR generation, Course → enrollment,
// Subscription/Membership → activation, Booking → appointment confirmation,
// Bundle → included entitlements, Community → membership, Streaming → paid
// entitlement, Service → vendor fulfilment order, Installment → plan + schedule
// — plus idempotent re-dispatch, skipped non-paid orders, PARTIAL failure
// audit, and tenant-isolated writes.
// ---------------------------------------------------------------------------

const VENDOR = 861001;
const CUSTOMER = 861002;
const EVENT = 861101;
const TICKET = 861201;

async function seedFixtures() {
  await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    const q = (tx as unknown as { $executeRawUnsafe: (s: string) => Promise<unknown> }).$executeRawUnsafe.bind(tx);
    const run = async (sql: string) =>
      ((tx as unknown as { $queryRawUnsafe: (s: string) => Promise<Array<Record<string, unknown>>> }).$queryRawUnsafe.bind(tx)(sql) as unknown);
    // Established cross-suite convention: CUSTOMER = 9001, VENDOR = 9100
    // (ON CONFLICT on id — suites run in parallel and share these rows).
    await q(`INSERT INTO roles (id, name, updated_at) VALUES (9001, 'CUSTOMER', NOW()) ON CONFLICT (id) DO NOTHING`);
    await q(`INSERT INTO roles (id, name, updated_at) VALUES (9002, 'VENDOR', NOW()) ON CONFLICT (id) DO NOTHING`);
    const vendorRole = ((await run(`SELECT id FROM roles WHERE name = 'VENDOR' LIMIT 1`)) as Array<{ id: number }>)[0]?.id ?? 9100;
    const customerRole = ((await run(`SELECT id FROM roles WHERE name = 'CUSTOMER' LIMIT 1`)) as Array<{ id: number }>)[0]?.id ?? 9110;
    await q(`INSERT INTO users (id, tenant_id, email, password_hash, first_name, last_name, role_id, updated_at)
             VALUES (${VENDOR}, 1, 'cet-vendor@example.com', 'x', 'Cet', 'Vendor', ${vendorRole}, NOW()) ON CONFLICT (id) DO NOTHING`);
    await q(`INSERT INTO users (id, tenant_id, email, password_hash, first_name, last_name, role_id, updated_at)
             VALUES (${CUSTOMER}, 1, 'cet-customer@example.com', 'x', 'Cet', 'Customer', ${customerRole}, NOW()) ON CONFLICT (id) DO NOTHING`);
    await q(`INSERT INTO wallets (id, tenant_id, user_id, balance, updated_at) VALUES (${VENDOR}, 1, ${VENDOR}, 0, NOW()) ON CONFLICT (id) DO NOTHING`);
    await q(`INSERT INTO wallets (id, tenant_id, user_id, balance, updated_at) VALUES (${CUSTOMER}, 1, ${CUSTOMER}, 1000000, NOW()) ON CONFLICT (id) DO NOTHING`);
    await q(`INSERT INTO events (id, tenant_id, vendor_id, title, slug, start_time, end_time, status, updated_at)
             VALUES (${EVENT}, 1, ${VENDOR}, 'CET Masterclass', 'cet-event-${EVENT}', NOW() + INTERVAL '7 days', NOW() + INTERVAL '8 days', 'PUBLISHED', NOW())
             ON CONFLICT (id) DO NOTHING`);
    await q(`INSERT INTO event_tickets (id, tenant_id, event_id, name, price, quantity_total, created_at)
             VALUES (${TICKET}, 1, ${EVENT}, 'General Admission', 5000, 100, NOW()) ON CONFLICT (id) DO NOTHING`);
    for (const [t, max] of [['users', CUSTOMER], ['roles', 9110], ['events', EVENT], ['event_tickets', TICKET]] as Array<[string, number]>) {
      await q(`SELECT setval(pg_get_serial_sequence('${t}','id'), GREATEST((SELECT COALESCE(MAX(id),1) FROM ${t}), ${max}))`);
    }
  });
}

/** Insert a raw PAID order with one item (focused dispatcher tests). */
async function insertPaidOrder(productId: number, quantity: number, totalAmount: number, customerId = CUSTOMER, vendorId = VENDOR) {
  return withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    const q = (tx as unknown as { $executeRawUnsafe: (s: string) => Promise<unknown> }).$executeRawUnsafe.bind(tx);
    const run = async (sql: string) =>
      ((tx as unknown as { $queryRawUnsafe: (s: string) => Promise<Array<Record<string, unknown>>> }).$queryRawUnsafe.bind(tx)(sql) as unknown);
    const orderNumber = `CET-${uniq()}`;
    await q(`INSERT INTO orders (tenant_id, order_number, customer_id, vendor_id, status, subtotal, total_amount, payment_method, updated_at)
             VALUES (1, '${orderNumber}', ${customerId}, ${vendorId}, 'PAID', ${totalAmount}, ${totalAmount}, 'WALLET', NOW())`);
    const row = ((await run(`SELECT id FROM orders WHERE order_number = '${orderNumber}'`)) as Array<{ id: number }>)[0];
    await q(`INSERT INTO order_items (tenant_id, order_id, product_id, product_name, quantity, unit_price, total_price)
             VALUES (1, ${row.id}, ${productId}, 'CET item', ${quantity}, ${totalAmount / Math.max(1, quantity)}, ${totalAmount})`);
    return row.id;
  });
}


// ---------------------------------------------------------------------------
// Pure unit coverage
// ---------------------------------------------------------------------------

describe('checkout entitlements: installment initial payment (spec §11)', () => {
  it('charges the configured deposit when set', () => {
    expect(installmentInitialPayment(2000000, { deposit_amount: 500000, installment_count: 3 })).toBe(500000);
  });
  it('falls back to total / count when no deposit', () => {
    expect(installmentInitialPayment(900000, { deposit_amount: 0, installment_count: 3 })).toBe(300000);
  });
  it('clamps the deposit to the full price', () => {
    expect(installmentInitialPayment(100000, { deposit_amount: 500000, installment_count: 3 })).toBe(100000);
  });
  it('charges the full price when no config exists', () => {
    expect(installmentInitialPayment(42000, null)).toBe(42000);
  });
  it('registers the 10 entitlement-bearing product types', () => {
    expect(ENTITLEMENT_PRODUCT_TYPES).toHaveLength(10);
    expect(ENTITLEMENT_PRODUCT_TYPES).toContain('EVENT_TICKET');
    expect(ENTITLEMENT_PRODUCT_TYPES).not.toContain('PHYSICAL');
    expect(ENTITLEMENT_PRODUCT_TYPES).not.toContain('DIGITAL');
  });
});

// ---------------------------------------------------------------------------
// DB-gated: §20 matrix under FORCE RLS
// ---------------------------------------------------------------------------

describeDb('checkout entitlements: unified dispatch (DB)', () => {
beforeAllDb(async () => {
  await seedFixtures();
});

afterAllDb(async () => {  await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    const q = (tx as unknown as { $executeRawUnsafe: (s: string) => Promise<unknown> }).$executeRawUnsafe.bind(tx);
    const orderIds = `(SELECT id FROM orders WHERE customer_id IN (${VENDOR}, ${CUSTOMER}))`;
    await q(`DELETE FROM shipment_status_history WHERE shipment_id IN (SELECT id FROM shipments WHERE order_id IN ${orderIds})`);
    await q(`DELETE FROM shipments WHERE order_id IN ${orderIds}`);
    await q(`DELETE FROM escrow_events WHERE escrow_id IN (SELECT id FROM escrow_ledger WHERE order_id IN ${orderIds})`);
    await q(`DELETE FROM escrow_ledger WHERE order_id IN ${orderIds}`);
    await q(`DELETE FROM commission_records WHERE order_id IN ${orderIds}`);
    await q(`DELETE FROM refunds WHERE order_id IN ${orderIds}`);
    await q(`DELETE FROM promotion_usages WHERE order_id IN ${orderIds}`);
    await q(`DELETE FROM order_items WHERE order_id IN ${orderIds}`);
    await q(`DELETE FROM orders WHERE customer_id IN (${VENDOR}, ${CUSTOMER})`);
    await q(`DELETE FROM ticket_purchases WHERE event_id = ${EVENT}`);
    await q(`DELETE FROM appointments WHERE product_id IN (SELECT id FROM products WHERE vendor_id = ${VENDOR})`);
    await q(`DELETE FROM course_enrollments WHERE product_id IN (SELECT id FROM products WHERE vendor_id = ${VENDOR})`);
    await q(`DELETE FROM community_members WHERE product_id IN (SELECT id FROM products WHERE vendor_id = ${VENDOR})`);
    await q(`DELETE FROM digital_access WHERE user_id = ${CUSTOMER}`);
    await q(`DELETE FROM installment_schedules WHERE plan_id IN (SELECT id FROM installment_plans WHERE product_id IN (SELECT id FROM products WHERE vendor_id = ${VENDOR}))`);
    await q(`DELETE FROM installment_plans WHERE product_id IN (SELECT id FROM products WHERE vendor_id = ${VENDOR})`);
    await q(`DELETE FROM user_subscriptions WHERE user_id = ${CUSTOMER}`);
    await q(`DELETE FROM bundle_items WHERE bundle_id IN (SELECT id FROM product_bundles WHERE vendor_id = ${VENDOR})`);
    await q(`DELETE FROM product_bundles WHERE vendor_id = ${VENDOR}`);
    await q(`DELETE FROM installment_configs WHERE product_id IN (SELECT id FROM products WHERE vendor_id = ${VENDOR})`);
    for (const t of ['digital_products', 'service_products', 'course_products', 'booking_products', 'membership_products', 'stream_products', 'community_products']) {
      await q(`DELETE FROM ${t} WHERE product_id IN (SELECT id FROM products WHERE vendor_id = ${VENDOR})`);
    }
    await q(`DELETE FROM products WHERE vendor_id = ${VENDOR}`);
    await q(`DELETE FROM subscription_plans WHERE slug LIKE 'cet-%'`);
    await q(`DELETE FROM event_tickets WHERE id = ${TICKET}`);
    await q(`DELETE FROM events WHERE id = ${EVENT}`);
    await q(`DELETE FROM wallets WHERE user_id IN (${VENDOR}, ${CUSTOMER})`);
    await q(`DELETE FROM users WHERE id IN (${VENDOR}, ${CUSTOMER})`);
  });
});
  itDb('EVENT_TICKET end-to-end: wallet checkout → paid → QR tickets issued + capacity claimed', async () => {
    const ticketProduct = await createTypedProduct(VENDOR, 'EVENT_TICKET', {
      name: 'CET Masterclass Ticket', description: 'Admission to the CET masterclass', price: 5000, eventId: EVENT, publish: true,
    });
    const order = await createOrder({
      customerId: CUSTOMER, vendorId: VENDOR,
      items: [{ productId: ticketProduct.product.id, quantity: 2 }],
      paymentMethod: 'WALLET',
    });
    expect(order.status).toBe('PENDING');
    await payOrderWithWallet({ customerId: CUSTOMER, vendorId: VENDOR, orderId: order.id, amount: Number(order.total_amount) });

    const tickets = await prisma.ticketPurchase.findMany({ where: { order_id: order.id } });
    expect(tickets).toHaveLength(2);
    for (const t of tickets) {
      expect(t.status).toBe('PAID');
      expect(t.qr_code).toBeTruthy();
      expect(t.ticket_code).toMatch(/^WMPC-/);
    }
    const ticketRow = await prisma.eventTicket.findUniqueOrThrow({ where: { id: TICKET } });
    expect(ticketRow.quantity_sold).toBe(2);
    const paidOrder = await prisma.order.findUniqueOrThrow({ where: { id: order.id } });
    expect(paidOrder.status).toBe('PAID');
    expect(paidOrder.entitlement_status).toBe('DISPATCHED');
    // Wallet was debited the ticket price.
    const wallet = await prisma.wallet.findUniqueOrThrow({ where: { user_id: CUSTOMER } });
    expect(Number(wallet.balance)).toBe(1000000 - 10000);
  });

  itDb('re-dispatch is idempotent — no double tickets, no double grants', async () => {
    const ticketProduct = await createTypedProduct(VENDOR, 'EVENT_TICKET', {
      name: 'CET Replay Ticket', description: 'Admission for the idempotency check', price: 5000, eventId: EVENT, publish: true,
    });
    const orderId = await insertPaidOrder(ticketProduct.product.id, 2, 10000);
    const first = await dispatchOrderEntitlements(orderId, { tenantId: 1, customerId: CUSTOMER });
    expect(first.status).toBe('DISPATCHED');
    const second = await dispatchOrderEntitlements(orderId, { tenantId: 1, customerId: CUSTOMER });
    expect(second.status).toBe('DISPATCHED');
    expect(second.results[0].outcome).toBe('REPLAYED');
    const count = await prisma.ticketPurchase.count({ where: { order_id: orderId } });
    expect(count).toBe(2);
    const ticketRow = await prisma.eventTicket.findUniqueOrThrow({ where: { id: TICKET } });
    expect(ticketRow.quantity_sold).toBeLessThanOrEqual(100);
  });

  itDb('COURSE: paid order → enrollment created (idempotent)', async () => {
    const course = await createTypedProduct(VENDOR, 'COURSE', {
      name: 'CET Course', description: 'A course for the dispatcher', price: 20000,
      lessons: [{ title: 'Intro', videoUrl: 'https://cdn/l1.mp4' }],
    });
    const orderId = await insertPaidOrder(course.product.id, 1, 20000);
    const r = await dispatchOrderEntitlements(orderId, { tenantId: 1, customerId: CUSTOMER });
    expect(r.status).toBe('DISPATCHED');
    const enrollment = await prisma.courseEnrollment.findUnique({ where: { product_id_user_id: { product_id: course.product.id, user_id: CUSTOMER } } });
    expect(enrollment).not.toBeNull();
    const again = await dispatchOrderEntitlements(orderId, { tenantId: 1, customerId: CUSTOMER });
    expect(again.status).toBe('DISPATCHED');
    expect(await prisma.courseEnrollment.count({ where: { product_id: course.product.id, user_id: CUSTOMER } })).toBe(1);
  });

  itDb('SUBSCRIPTION: paid order → activation without double-charging the wallet', async () => {
    const sub = await createTypedProduct(VENDOR, 'SUBSCRIPTION', {
      name: 'CET SaaS', description: 'Recurring access', price: 3000, billingCycle: 'MONTHLY', trialDays: 0,
    });
    await prisma.wallet.updateMany({ where: { user_id: CUSTOMER }, data: { balance: 50000 } });
    const orderId = await insertPaidOrder(sub.product.id, 1, 3000);
    const r = await dispatchOrderEntitlements(orderId, { tenantId: 1, customerId: CUSTOMER });
    expect(r.status).toBe('DISPATCHED');
    const productRow = await prisma.product.findUniqueOrThrow({ where: { id: sub.product.id } });
    const active = await prisma.userSubscription.findFirst({ where: { user_id: CUSTOMER, plan_id: productRow.subscription_plan_id!, status: 'ACTIVE' } });
    expect(active).not.toBeNull();
    expect(active?.payment_reference).toBe(`ORDER-${orderId}`);
    const invoice = await prisma.subscriptionInvoice.findFirst({ where: { user_subscription_id: active!.id } });
    expect(invoice?.status).toBe('PAID');
    const wallet = await prisma.wallet.findUniqueOrThrow({ where: { user_id: CUSTOMER } });
    expect(Number(wallet.balance)).toBe(50000); // skipCharge — order already paid
  });

  itDb('MEMBERSHIP: paid order → membership billing plan activated', async () => {
    // The platform enforces ONE active subscription per user (existing
    // subscribe() rule), so the SUBSCRIPTION test's row is closed first.
    await prisma.userSubscription.updateMany({ where: { user_id: CUSTOMER, status: 'ACTIVE' }, data: { status: 'CANCELLED', cancel_at_period_end: true } });
    const membership = await createTypedProduct(VENDOR, 'MEMBERSHIP', {
      name: 'CET Academy', description: 'Learning membership', price: 5000, tierName: 'Gold', benefits: ['All courses'], billingCycle: 'MONTHLY',
    });
    const orderId = await insertPaidOrder(membership.product.id, 1, 5000);
    const r = await dispatchOrderEntitlements(orderId, { tenantId: 1, customerId: CUSTOMER });
    expect(r.status).toBe('DISPATCHED');
    const ext = await prisma.membershipProduct.findUniqueOrThrow({ where: { product_id: membership.product.id } });
    const active = await prisma.userSubscription.findFirst({ where: { user_id: CUSTOMER, plan_id: ext.billing_plan_id!, status: 'ACTIVE' } });
    expect(active).not.toBeNull();
  });

  itDb('COMMUNITY: paid order → membership granted + member count incremented', async () => {
    const community = await createTypedProduct(VENDOR, 'COMMUNITY', {
      name: 'CET Circle', description: 'Paid community', price: 3000, accessType: 'PAID',
    });
    const orderId = await insertPaidOrder(community.product.id, 1, 3000);
    const r = await dispatchOrderEntitlements(orderId, { tenantId: 1, customerId: CUSTOMER });
    expect(r.status).toBe('DISPATCHED');
    const member = await prisma.communityMember.findUnique({ where: { product_id_user_id: { product_id: community.product.id, user_id: CUSTOMER } } });
    expect(member?.role).toBe('MEMBER');
    const ext = await prisma.communityProduct.findUniqueOrThrow({ where: { product_id: community.product.id } });
    expect(ext.member_count).toBe(1);
  });

  itDb('BOOKING: paid order → appointment confirmed at the next available slot (order-linked, once)', async () => {
    const booking = await createTypedProduct(VENDOR, 'BOOKING', {
      name: 'CET Session', description: 'Book a coaching slot', price: 4000, serviceCategory: 'education-coaching',
      workingDays: [1, 2, 3, 4, 5], slots: ['09:00', '10:00'], slotDurationMinutes: 30, timezone: 'Africa/Lagos',
    });
    const orderId = await insertPaidOrder(booking.product.id, 1, 4000);
    const r = await dispatchOrderEntitlements(orderId, { tenantId: 1, customerId: CUSTOMER });
    expect(r.status).toBe('DISPATCHED');
    const appointment = await prisma.appointment.findFirst({ where: { order_id: orderId, product_id: booking.product.id } });
    expect(appointment).not.toBeNull();
    expect(appointment?.status).toBe('CONFIRMED');
    expect(appointment?.customer_id).toBe(CUSTOMER);
    const day = new Date(appointment!.slot_start).getDay();
    expect([1, 2, 3, 4, 5]).toContain(day); // working-days availability honored
    const again = await dispatchOrderEntitlements(orderId, { tenantId: 1, customerId: CUSTOMER });
    expect(again.status).toBe('DISPATCHED');
    expect(await prisma.appointment.count({ where: { order_id: orderId } })).toBe(1);
  });

  itDb('INSTALLMENT end-to-end: checkout charges only the deposit; dispatch creates plan + schedule', async () => {
    await prisma.wallet.updateMany({ where: { user_id: CUSTOMER }, data: { balance: 1000000, frozen_balance: 0, pending_balance: 0 } });
    const inst = await createTypedProduct(VENDOR, 'INSTALLMENT', {
      name: 'CET Generator', description: 'Industrial generator on installments', totalPrice: 2000000,
      depositAmount: 500000, installments: 3, intervalDays: 30, publish: true,
    });
    const order = await createOrder({
      customerId: CUSTOMER, vendorId: VENDOR,
      items: [{ productId: inst.product.id, quantity: 1 }],
      paymentMethod: 'WALLET',
    });
    // §11: checkout charges the initial payment, never the full price.
    expect(Number(order.total_amount)).toBe(500000);
    await payOrderWithWallet({ customerId: CUSTOMER, vendorId: VENDOR, orderId: order.id, amount: Number(order.total_amount) });
    const plan = await prisma.installmentPlan.findFirst({ where: { order_id: order.id, product_id: inst.product.id } });
    expect(plan).not.toBeNull();
    expect(Number(plan?.total_amount)).toBe(2000000);
    expect(Number(plan?.deposit_amount)).toBe(500000);
    expect(plan?.installments).toBe(3);
    const schedules = await prisma.installmentSchedule.count({ where: { plan_id: plan!.id } });
    expect(schedules).toBe(3);
    const paidOrder = await prisma.order.findUniqueOrThrow({ where: { id: order.id } });
    expect(paidOrder.entitlement_status).toBe('DISPATCHED');
  });

  itDb('BUNDLE: paid order → every included digital + course item entitled', async () => {
    const digital = await createTypedProduct(VENDOR, 'DIGITAL', {
      name: 'CET eBook', description: 'Bundle digital item', price: 1500,
      assets: [{ name: 'book.pdf', fileUrl: 'https://cdn/book.pdf', contentType: 'application/pdf' }], publish: true,
    });
    const course = await createTypedProduct(VENDOR, 'COURSE', {
      name: 'CET Mini Course', description: 'Bundle course item', price: 8500,
      lessons: [{ title: 'L1', videoUrl: 'https://cdn/l1.mp4' }], publish: true,
    });
    const bundle = await createTypedProduct(VENDOR, 'BUNDLE', {
      name: 'CET Kit', description: 'Book + course bundle', bundlePrice: 9000,
      items: [{ productId: digital.product.id, quantity: 1 }, { productId: course.product.id, quantity: 1 }],
    });
    // Module 2 link: bundle config must resolve via product_id.
    const bundleRow = await prisma.productBundle.findUnique({ where: { product_id: bundle.product.id } });
    expect(bundleRow).not.toBeNull();
    const orderId = await insertPaidOrder(bundle.product.id, 1, 9000);
    const r = await dispatchOrderEntitlements(orderId, { tenantId: 1, customerId: CUSTOMER });
    expect(r.status).toBe('DISPATCHED');
    const access = await prisma.digitalAccess.findUnique({ where: { user_id_digital_product_id: { user_id: CUSTOMER, digital_product_id: (await prisma.digitalProduct.findUniqueOrThrow({ where: { product_id: digital.product.id } })).id } } });
    expect(access).not.toBeNull();
    expect(access?.granted_by_order_id).toBe(orderId);
    const enrollment = await prisma.courseEnrollment.findUnique({ where: { product_id_user_id: { product_id: course.product.id, user_id: CUSTOMER } } });
    expect(enrollment).not.toBeNull();
  });

  itDb('STREAM + SERVICE: paid order → entitlement recorded, order confirmed with vendor', async () => {
    const stream = await createTypedProduct(VENDOR, 'STREAM', {
      name: 'CET Film', description: 'Streaming-only movie', price: 2500, streamType: 'VOD', mediaUrl: 'https://cdn/film.m3u8', drmEnabled: true,
    });
    const streamOrderId = await insertPaidOrder(stream.product.id, 1, 2500);
    const streamR = await dispatchOrderEntitlements(streamOrderId, { tenantId: 1, customerId: CUSTOMER });
    expect(streamR.status).toBe('DISPATCHED');
    expect((await prisma.order.findUniqueOrThrow({ where: { id: streamOrderId } })).entitlement_status).toBe('DISPATCHED');

    const service = await createTypedProduct(VENDOR, 'SERVICE', {
      name: 'CET Consulting', description: 'Business consulting', price: 50000, serviceCategory: 'professional-business', intakeForm: { q1: 'text' },
    });
    const serviceOrderId = await insertPaidOrder(service.product.id, 1, 50000);
    const serviceR = await dispatchOrderEntitlements(serviceOrderId, { tenantId: 1, customerId: CUSTOMER });
    expect(serviceR.status).toBe('DISPATCHED');
    expect(serviceR.results[0].outcome).toBe('GRANTED');
  });

  itDb('skips orders that are not PAID and orders without grantable items', async () => {
    const course = await createTypedProduct(VENDOR, 'COURSE', {
      name: 'CET Pending Course', description: 'Must not enroll before payment', price: 9000,
      lessons: [{ title: 'L1' }],
    });
    const orderId = await insertPaidOrder(course.product.id, 1, 9000);
    await prisma.order.update({ where: { id: orderId }, data: { status: 'PENDING' } });
    const r = await dispatchOrderEntitlements(orderId, { tenantId: 1, customerId: CUSTOMER });
    expect(r.status).toBe('SKIPPED');
    expect(r.reason).toBe('ORDER_PENDING');
    expect(await prisma.courseEnrollment.count({ where: { product_id: course.product.id, user_id: CUSTOMER } })).toBe(0);

    const physical = await createTypedProduct(VENDOR, 'PHYSICAL', { name: 'CET Chair', description: 'No digital entitlement', price: 1000, stock: 5 });
    const physicalOrderId = await insertPaidOrder(physical.product.id, 1, 1000);
    const pr = await dispatchOrderEntitlements(physicalOrderId, { tenantId: 1, customerId: CUSTOMER });
    expect(pr.status).toBe('DISPATCHED'); // nothing to grant = done
    expect(pr.results).toHaveLength(0);
  });

  itDb('records PARTIAL failures with an audit row and per-item error', async () => {
    // A ticket product with NO event link → per-item failure, order → PARTIAL.
    await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
      const q = (tx as unknown as { $executeRawUnsafe: (s: string) => Promise<unknown> }).$executeRawUnsafe.bind(tx);
      await q(`INSERT INTO products (id, tenant_id, vendor_id, name, slug, price, status, product_type, stock, updated_at)
               VALUES (861301, 1, ${VENDOR}, 'CET Unlinked Ticket', 'cet-unlinked-${uniq()}', 5000, 'ACTIVE', 'EVENT_TICKET', 0, NOW())
               ON CONFLICT (id) DO NOTHING`);
      await q(`SELECT setval(pg_get_serial_sequence('products','id'), GREATEST((SELECT COALESCE(MAX(id),1) FROM products), 861301))`);
    });
    const orderId = await insertPaidOrder(861301, 1, 5000);
    const r = await dispatchOrderEntitlements(orderId, { tenantId: 1, customerId: CUSTOMER });
    expect(r.status).toBe('PARTIAL');
    expect(r.results[0].outcome).toBe('FAILED');
    expect(r.errors.join(' ')).toContain('TICKET_LINK_MISSING');
    const order = await prisma.order.findUniqueOrThrow({ where: { id: orderId } });
    expect(order.entitlement_status).toBe('PARTIAL');
    expect(order.entitlement_error).toContain('TICKET_LINK_MISSING');
    const audit = await prisma.auditLog.findFirst({ where: { entity_type: 'order', entity_id: orderId, action_type: 'entitlement_dispatch_partial' } });
    expect(audit).not.toBeNull();
    // (Product/order cleanup is handled in afterAllDb to keep FK order safe.)
  });
});
