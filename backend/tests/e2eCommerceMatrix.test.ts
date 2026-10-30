import { describe, it, expect } from 'vitest';
import { describeDb, itDb, beforeAllDb, afterAllDb, tenantPrisma, TEST_SUPER_CONTEXT, uniq } from './dbGate.js';
import { withTenantContext, runWithTenantContext } from '../src/config/database.js';
import { createTypedProduct, setProductTypeAvailability } from '../src/services/productTypeEngine.service.js';
import { createOrder, payOrderWithWallet, createPaymentIntentForOrder } from '../src/services/order.service.js';
import { dispatchOrderEntitlements } from '../src/services/checkoutEntitlement.service.js';
import { grantAccessForOrder } from '../src/services/digitalProduct.service.js';
import { requestRefund, approveRefund } from '../src/services/refund.service.js';
import { getOrCreateProgram, generateLink, attributeReferral } from '../src/services/affiliate.service.js';
import { filterByLocation } from '../src/services/location.service.js';
import { createAnimalFulfillmentForOrder } from '../src/services/animalMarketplace.service.js';
import { updateIntentStatus } from '../src/services/paymentIntentEngine.service.js';

const prisma = tenantPrisma();

// ---------------------------------------------------------------------------
// Session 36 Module 5 — spec §31 E2E commerce test matrix.
// Run against real PostgreSQL 17.10 under full FORCE RLS.
//
// One DB-gated scenario per native product type through the FULL journey
// create → publish → order → pay → entitlement, plus the cross-cutting
// cases the spec lists: affiliate, location, refund, failed payment and the
// SuperAdmin type toggle. Every journey drives the REAL service chain
// (createTypedProduct → createOrder → payOrderWithWallet) — the same chain
// the web/mobile/bot checkouts use — so the Module 2 entitlement dispatcher
// (onPostCommit inside payOrderWithWallet) fires naturally.
// ID range 866xxx (unclaimed — suites own 860/861/862/863/864/865).
// ---------------------------------------------------------------------------

const VENDOR = 866001;
const CUSTOMER = 866002;
const AFFILIATE = 866003;
const ADMIN = 866004;
const EVENT = 866101;
const TICKET = 866102;
const WALLET_TOP_UP = 20_000_000;

const CUSTOMER_CTX = {
  tenantId: 1,
  userId: CUSTOMER,
  platformRole: 'CUSTOMER' as const,
  tenantRole: 'CUSTOMER' as const,
  serviceIdentity: 'vitest.matrix',
  requestId: 'matrix',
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
             VALUES (${VENDOR}, 1, 'm5-vendor@example.com', 'x', 'M5', 'Vendor', ${vendorRole}, NOW()) ON CONFLICT (id) DO NOTHING`);
    await q(`INSERT INTO users (id, tenant_id, email, password_hash, first_name, last_name, role_id, updated_at)
             VALUES (${CUSTOMER}, 1, 'm5-customer@example.com', 'x', 'M5', 'Customer', ${customerRole}, NOW()) ON CONFLICT (id) DO NOTHING`);
    await q(`INSERT INTO users (id, tenant_id, email, password_hash, first_name, last_name, role_id, updated_at)
             VALUES (${AFFILIATE}, 1, 'm5-affiliate@example.com', 'x', 'M5', 'Affiliate', ${customerRole}, NOW()) ON CONFLICT (id) DO NOTHING`);
    // Admin (refund approver — refunds.processed_by has a User FK).
    await q(`INSERT INTO roles (id, name, updated_at) VALUES (9003, 'ADMIN', NOW()) ON CONFLICT (id) DO NOTHING`);
    await q(`INSERT INTO users (id, tenant_id, email, password_hash, first_name, last_name, role_id, updated_at)
             VALUES (${ADMIN}, 1, 'm5-admin@example.com', 'x', 'M5', 'Admin', 9003, NOW()) ON CONFLICT (id) DO NOTHING`);
    await q(`INSERT INTO wallets (id, tenant_id, user_id, balance, updated_at) VALUES (${VENDOR}, 1, ${VENDOR}, 0, NOW()) ON CONFLICT (id) DO NOTHING`);
    await q(`INSERT INTO wallets (id, tenant_id, user_id, balance, updated_at) VALUES (${CUSTOMER}, 1, ${CUSTOMER}, ${WALLET_TOP_UP}, NOW()) ON CONFLICT (id) DO NOTHING`);
    await q(`INSERT INTO wallets (id, tenant_id, user_id, balance, updated_at) VALUES (${AFFILIATE}, 1, ${AFFILIATE}, 0, NOW()) ON CONFLICT (id) DO NOTHING`);
    await q(`INSERT INTO wallets (id, tenant_id, user_id, balance, updated_at) VALUES (${ADMIN}, 1, ${ADMIN}, 0, NOW()) ON CONFLICT (id) DO NOTHING`);
    await q(`INSERT INTO events (id, tenant_id, vendor_id, title, slug, start_time, end_time, status, updated_at)
             VALUES (${EVENT}, 1, ${VENDOR}, 'M5 Matrix Masterclass', 'm5-event-${EVENT}', NOW() + INTERVAL '7 days', NOW() + INTERVAL '8 days', 'PUBLISHED', NOW())
             ON CONFLICT (id) DO NOTHING`);
    await q(`INSERT INTO event_tickets (id, tenant_id, event_id, name, price, quantity_total, quantity_sold, created_at)
             VALUES (${TICKET}, 1, ${EVENT}, 'General Admission', 5000, 100, 0, NOW())
             ON CONFLICT (id) DO UPDATE SET quantity_sold = 0, quantity_total = 100`);
    // Location fixtures for the §31 location case (display rules + countries).
    await q(`INSERT INTO countries (id, iso2, iso3, name, created_at, updated_at)
             VALUES (866200, 'M5', 'M5X', 'Matrixland', NOW(), NOW()) ON CONFLICT (id) DO NOTHING`);
    await q(`INSERT INTO countries (id, iso2, iso3, name, created_at, updated_at)
             VALUES (866201, 'M6', 'M6X', 'Otherland', NOW(), NOW()) ON CONFLICT (id) DO NOTHING`);
    // Animal policy + eligibility so the ANIMAL journey can clear checkout.
    await q(`INSERT INTO animal_policies (tenant_id, is_active, require_approval, require_documentation, require_seller_verification, updated_by, created_at, updated_at)
             VALUES (1, true, false, false, false, 1, NOW(), NOW()) ON CONFLICT (id) DO NOTHING`);
    await q(`INSERT INTO animal_seller_eligibility (tenant_id, vendor_id, status, requested_categories, created_at, updated_at)
             VALUES (1, ${VENDOR}, 'APPROVED', ARRAY['LIVESTOCK'], NOW(), NOW()) ON CONFLICT (vendor_id) DO NOTHING`);
    // Reset the SuperAdmin type toggles the matrix exercises (STREAM) so a
    // previously aborted run cannot leave the type disabled.
    await q(`UPDATE product_type_capabilities SET is_active = true WHERE product_type = 'STREAM'`);
    for (const [t, max] of [['users', ADMIN], ['roles', 9003], ['events', EVENT], ['event_tickets', TICKET], ['countries', 866201], ['animal_policies', 1]] as Array<[string, number]>) {
      await q(`SELECT setval(pg_get_serial_sequence('${t}','id'), GREATEST((SELECT COALESCE(MAX(id),1) FROM ${t}), ${max}))`);
    }
  });
}

/** Full journey: typed-create (published) → order → wallet pay → entitlement dispatch. */
async function fullJourney(type: string, input: Record<string, unknown>, quantity = 1) {
  const created = await runWithTenantContext(
    { tenantId: 1, userId: VENDOR, platformRole: 'VENDOR', tenantRole: 'VENDOR', serviceIdentity: 'vitest.matrix', requestId: 'matrix-create' },
    () => createTypedProduct(VENDOR, type, { ...input, publish: true } as never),
  );
  const order = await runWithTenantContext(CUSTOMER_CTX, () =>
    createOrder({
      customerId: CUSTOMER,
      vendorId: VENDOR,
      items: [{ productId: created.product.id, quantity }],
      paymentMethod: 'WALLET',
    }),
  );
  expect(order.status).toBe('PENDING');
  // payOrderWithWallet returns the escrow ledger (HELD); the ORDER flips to
  // PAID inside the same transaction.
  await runWithTenantContext(CUSTOMER_CTX, () =>
    payOrderWithWallet({ customerId: CUSTOMER, vendorId: VENDOR, orderId: order.id, amount: Number(order.total_amount) }),
  );
  const paid = await prisma.order.findUniqueOrThrow({ where: { id: order.id } });
  expect(paid.status).toBe('PAID');
  return { product: created.product, order: paid, config: created.config };
}

async function cleanup() {
  await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    const q = (tx as unknown as { $executeRawUnsafe: (s: string) => Promise<unknown> }).$executeRawUnsafe.bind(tx);
    const productSet = `(SELECT id FROM products WHERE vendor_id = ${VENDOR})`;
    const orderSet = `(SELECT id FROM orders WHERE customer_id IN (${CUSTOMER}, ${AFFILIATE}) OR vendor_id = ${VENDOR})`;
    await q(`DELETE FROM ticket_purchases WHERE event_id = ${EVENT}`);
    await q(`DELETE FROM event_tickets WHERE event_id = ${EVENT}`);
    await q(`DELETE FROM events WHERE id = ${EVENT}`);
    await q(`DELETE FROM animal_fulfillments WHERE order_id IN ${orderSet}`);
    await q(`DELETE FROM refunds WHERE order_id IN ${orderSet}`);
    await q(`DELETE FROM affiliate_referrals WHERE order_id IN ${orderSet}`);
    await q(`DELETE FROM affiliate_links WHERE program_id IN (SELECT id FROM affiliate_programs WHERE vendor_id = ${VENDOR})`);
    await q(`DELETE FROM affiliate_programs WHERE vendor_id = ${VENDOR}`);
    await q(`DELETE FROM commission_records WHERE order_id IN ${orderSet}`);
    await q(`DELETE FROM payment_intents WHERE order_id IN ${orderSet}`);
    await q(`DELETE FROM payment_transactions WHERE order_id IN ${orderSet}`);
    await q(`DELETE FROM escrow_events WHERE escrow_id IN (SELECT id FROM escrow_ledger WHERE order_id IN ${orderSet})`);
    await q(`DELETE FROM escrow_ledger WHERE order_id IN ${orderSet}`);
    await q(`DELETE FROM shipment_status_history WHERE shipment_id IN (SELECT id FROM shipments WHERE order_id IN ${orderSet})`);
    await q(`DELETE FROM shipments WHERE order_id IN ${orderSet}`);
    await q(`DELETE FROM fulfilment_groups WHERE order_id IN ${orderSet}`);
    await q(`DELETE FROM promotion_usages WHERE order_id IN ${orderSet}`);
    await q(`DELETE FROM order_items WHERE order_id IN ${orderSet}`);
    await q(`DELETE FROM orders WHERE customer_id IN (${CUSTOMER}, ${AFFILIATE}) OR vendor_id = ${VENDOR}`);
    await q(`DELETE FROM cart_sessions WHERE user_id IN (${CUSTOMER}, ${AFFILIATE})`);
    await q(`DELETE FROM digital_access WHERE user_id = ${CUSTOMER}`);
    await q(`DELETE FROM course_enrollments WHERE user_id = ${CUSTOMER}`);
    await q(`DELETE FROM community_members WHERE user_id = ${CUSTOMER}`);
    await q(`DELETE FROM user_subscriptions WHERE user_id = ${CUSTOMER}`);
    await q(`DELETE FROM installment_schedules WHERE plan_id IN (SELECT id FROM installment_plans WHERE customer_id = ${CUSTOMER})`);
    await q(`DELETE FROM installment_plans WHERE customer_id = ${CUSTOMER}`);
    await q(`DELETE FROM appointments WHERE customer_id = ${CUSTOMER}`);
    await q(`DELETE FROM gift_card_lifecycle_events WHERE card_id IN (SELECT id FROM gift_cards WHERE owner_id = ${CUSTOMER})`);
    await q(`DELETE FROM gift_card_distributions WHERE card_id IN (SELECT id FROM gift_cards WHERE owner_id = ${CUSTOMER})`);
    await q(`DELETE FROM gift_cards WHERE owner_id = ${CUSTOMER}`);
    await q(`DELETE FROM product_display_locations WHERE product_id IN ${productSet}`);
    await q(`DELETE FROM product_media WHERE product_id IN ${productSet}`);
    await q(`DELETE FROM product_visual_index WHERE product_id IN ${productSet}`);
    await q(`DELETE FROM bundle_items WHERE bundle_id IN (SELECT id FROM product_bundles WHERE vendor_id = ${VENDOR})`);
    await q(`DELETE FROM product_bundles WHERE vendor_id = ${VENDOR}`);
    await q(`DELETE FROM installment_configs WHERE product_id IN ${productSet}`);
    for (const t of ['digital_products', 'service_products', 'course_products', 'booking_products', 'membership_products', 'stream_products', 'community_products', 'animal_products']) {
      await q(`DELETE FROM ${t} WHERE product_id IN ${productSet}`);
    }
    await q(`DELETE FROM products WHERE vendor_id = ${VENDOR}`);
    await q(`DELETE FROM subscription_plans WHERE slug LIKE 'm5-%'`);
    await q(`DELETE FROM wallet_ledger WHERE wallet_id IN (SELECT id FROM wallets WHERE user_id IN (${VENDOR}, ${CUSTOMER}, ${AFFILIATE}, ${ADMIN}))`);
    await q(`DELETE FROM wallets WHERE user_id IN (${VENDOR}, ${CUSTOMER}, ${AFFILIATE}, ${ADMIN})`);
    await q(`DELETE FROM animal_seller_eligibility WHERE vendor_id = ${VENDOR}`);
    await q(`DELETE FROM animal_policies WHERE tenant_id = 1`);
    await q(`DELETE FROM countries WHERE id IN (866200, 866201)`);
    await q(`DELETE FROM users WHERE id IN (${VENDOR}, ${CUSTOMER}, ${AFFILIATE}, ${ADMIN})`);
  });
}

describeDb('spec §31 E2E matrix: full create→publish→pay→entitlement per product type (DB)', () => {
beforeAllDb(async () => {
  await seedFixtures();
});

afterAllDb(async () => {
  await cleanup();
});

itDb('PHYSICAL: create → publish → order → pay → stock decremented + escrow HELD', async () => {
  const created = await runWithTenantContext(
    { tenantId: 1, userId: VENDOR, platformRole: 'VENDOR', tenantRole: 'VENDOR', serviceIdentity: 'vitest.matrix', requestId: 'matrix-physical' },
    () => createTypedProduct(VENDOR, 'PHYSICAL', { name: 'M5 Chair', description: 'A matrix physical chair', price: 10000, stock: 5, publish: true }),
  );
  const product = await prisma.product.findUniqueOrThrow({ where: { id: created.product.id } });
  expect(product.status).toBe('ACTIVE');
  expect(product.stock).toBe(5);
  const order = await runWithTenantContext(CUSTOMER_CTX, () =>
    createOrder({ customerId: CUSTOMER, vendorId: VENDOR, items: [{ productId: created.product.id, quantity: 2 }], paymentMethod: 'WALLET' }),
  );
  await runWithTenantContext(CUSTOMER_CTX, () =>
    payOrderWithWallet({ customerId: CUSTOMER, vendorId: VENDOR, orderId: order.id, amount: Number(order.total_amount) }),
  );
  const after = await prisma.product.findUniqueOrThrow({ where: { id: created.product.id } });
  expect(after.stock).toBe(3); // decremented at payment
  const escrow = await prisma.escrowLedger.findFirst({ where: { order_id: order.id } });
  expect(escrow?.status).toBe('HELD');
  expect(Number(escrow?.amount_held)).toBe(20000);
});

itDb('DIGITAL: create → publish → order → pay → grantAccessForOrder grants the library', async () => {
  const { product, order } = await fullJourney('DIGITAL', {
    name: 'M5 eBook', description: 'A matrix digital download', price: 1500,
    assets: [{ name: 'book.pdf', fileUrl: 'https://cdn/m5-book.pdf', contentType: 'application/pdf' }],
  });
  const { granted } = await runWithTenantContext(CUSTOMER_CTX, () => grantAccessForOrder(order.id));
  expect(granted).toBe(1);
  const dp = await prisma.digitalProduct.findUniqueOrThrow({ where: { product_id: product.id } });
  const access = await prisma.digitalAccess.findUnique({ where: { user_id_digital_product_id: { user_id: CUSTOMER, digital_product_id: dp.id } } });
  expect(access).not.toBeNull();
  expect(access?.granted_by_order_id).toBe(order.id);
});

itDb('EVENT_TICKET: create → publish → order → pay → QR tickets issued + capacity claimed', async () => {
  const { product, order } = await fullJourney('EVENT_TICKET', {
    name: 'M5 Masterclass Ticket', description: 'Admission to the matrix masterclass', price: 5000,
    eventId: EVENT, ticketTypeId: TICKET,
  }, 2);
  const tickets = await prisma.ticketPurchase.findMany({ where: { order_id: order.id } });
  expect(tickets).toHaveLength(2);
  for (const t of tickets) {
    expect(t.status).toBe('PAID');
    expect(t.ticket_code).toMatch(/^WMPC-/);
    expect(t.qr_code).toBeTruthy();
  }
  const ticketRow = await prisma.eventTicket.findUniqueOrThrow({ where: { id: TICKET } });
  expect(ticketRow.quantity_sold).toBe(2);
  const dbOrder = await prisma.order.findUniqueOrThrow({ where: { id: order.id } });
  expect(dbOrder.entitlement_status).toBe('DISPATCHED');
  expect(product.product_type).toBe('EVENT_TICKET');
});

itDb('SUBSCRIPTION: create → publish → order → pay → activation, no double charge', async () => {
  const { product, order } = await fullJourney('SUBSCRIPTION', {
    name: 'M5 SaaS', description: 'Recurring matrix access', price: 3000, billingCycle: 'MONTHLY', trialDays: 0,
  });
  const productRow = await prisma.product.findUniqueOrThrow({ where: { id: product.id } });
  const active = await prisma.userSubscription.findFirst({ where: { user_id: CUSTOMER, plan_id: productRow.subscription_plan_id!, status: 'ACTIVE' } });
  expect(active).not.toBeNull();
  expect(active?.payment_reference).toBe(`ORDER-${order.id}`);
  const invoice = await prisma.subscriptionInvoice.findFirst({ where: { user_subscription_id: active!.id } });
  expect(invoice?.status).toBe('PAID');
});

itDb('SERVICE: create → publish → order → pay → entitlement GRANTED (fulfilment order)', async () => {
  const { order } = await fullJourney('SERVICE', {
    name: 'M5 Consulting', description: 'Matrix business consulting', price: 50000, intakeForm: { q1: 'text' },
    // SERVICE workflow fields require a service category (WORKFLOW_FIELDS +
    // validateTypedProduct) — the vendor creation UI always submits one.
    serviceCategory: 'professional-business',
  });
  const dbOrder = await prisma.order.findUniqueOrThrow({ where: { id: order.id } });
  expect(dbOrder.entitlement_status).toBe('DISPATCHED');
  const svcExt = await prisma.serviceProduct.findFirst({ where: { product: { id: { in: (await prisma.orderItem.findMany({ where: { order_id: order.id }, select: { product_id: true } })).map((i) => i.product_id) } } } });
  expect(svcExt).not.toBeNull();
});

itDb('COURSE: create → publish → order → pay → enrollment created', async () => {
  const { product, order } = await fullJourney('COURSE', {
    name: 'M5 Course', description: 'A matrix course', price: 20000,
    lessons: [{ title: 'Intro', videoUrl: 'https://cdn/m5-l1.mp4' }],
  });
  const enrollment = await prisma.courseEnrollment.findUnique({ where: { product_id_user_id: { product_id: product.id, user_id: CUSTOMER } } });
  expect(enrollment).not.toBeNull();
  expect(enrollment?.enrolled_at).toBeTruthy();
  expect((await prisma.order.findUniqueOrThrow({ where: { id: order.id } })).entitlement_status).toBe('DISPATCHED');
});

itDb('BOOKING: create → publish → order → pay → appointment CONFIRMED at next available slot', async () => {
  const { product, order } = await fullJourney('BOOKING', {
    name: 'M5 Coaching', description: 'Book a matrix coaching slot', price: 4000,
    workingDays: [1, 2, 3, 4, 5], slots: ['09:00', '10:00'], slotDurationMinutes: 30, timezone: 'Africa/Lagos',
    serviceCategory: 'education-coaching',
  });
  const appointment = await prisma.appointment.findFirst({ where: { order_id: order.id, product_id: product.id } });
  expect(appointment).not.toBeNull();
  expect(appointment?.status).toBe('CONFIRMED');
  expect(appointment?.customer_id).toBe(CUSTOMER);
});

itDb('BUNDLE: create → publish → order → pay → every inner item entitled', async () => {
  // Inner items: one digital + one course (own ACTIVE products).
  const inner = await runWithTenantContext(
    { tenantId: 1, userId: VENDOR, platformRole: 'VENDOR', tenantRole: 'VENDOR', serviceIdentity: 'vitest.matrix', requestId: 'matrix-bundle' },
    async () => {
      const d = await createTypedProduct(VENDOR, 'DIGITAL', {
        name: 'M5 Bundle eBook', description: 'Inner bundle digital', price: 1500,
        assets: [{ name: 'b.pdf', fileUrl: 'https://cdn/m5-b.pdf', contentType: 'application/pdf' }], publish: true,
      });
      const c = await createTypedProduct(VENDOR, 'COURSE', {
        name: 'M5 Bundle Course', description: 'Inner bundle course', price: 8500,
        lessons: [{ title: 'L1', videoUrl: 'https://cdn/m5-l1.mp4' }], publish: true,
      });
      return { d, c };
    },
  );
  const { product, order } = await fullJourney('BUNDLE', {
    name: 'M5 Kit', description: 'Digital + course bundle', bundlePrice: 9000,
    items: [{ productId: inner.d.product.id, quantity: 1 }, { productId: inner.c.product.id, quantity: 1 }],
  });
  const bundleRow = await prisma.productBundle.findUnique({ where: { product_id: product.id } });
  expect(bundleRow).not.toBeNull();
  const dAccess = await prisma.digitalAccess.findUnique({
    where: { user_id_digital_product_id: { user_id: CUSTOMER, digital_product_id: (await prisma.digitalProduct.findUniqueOrThrow({ where: { product_id: inner.d.product.id } })).id } },
  });
  expect(dAccess).not.toBeNull();
  const cEnroll = await prisma.courseEnrollment.findUnique({ where: { product_id_user_id: { product_id: inner.c.product.id, user_id: CUSTOMER } } });
  expect(cEnroll).not.toBeNull();
  expect((await prisma.order.findUniqueOrThrow({ where: { id: order.id } })).entitlement_status).toBe('DISPATCHED');
});

itDb('MEMBERSHIP: create → publish → order → pay → membership billing plan activated', async () => {
  // The platform enforces ONE active subscription per user (subscribe() rule),
  // so the SUBSCRIPTION test's row is closed before activating the membership.
  await prisma.userSubscription.updateMany({ where: { user_id: CUSTOMER, status: 'ACTIVE' }, data: { status: 'CANCELLED', cancel_at_period_end: true } });
  const { product, order } = await fullJourney('MEMBERSHIP', {
    name: 'M5 Academy', description: 'Matrix learning membership', price: 5000, tierName: 'Gold', benefits: ['All courses'], billingCycle: 'MONTHLY',
  });
  const ext = await prisma.membershipProduct.findUniqueOrThrow({ where: { product_id: product.id } });
  const active = await prisma.userSubscription.findFirst({ where: { user_id: CUSTOMER, plan_id: ext.billing_plan_id!, status: 'ACTIVE' } });
  expect(active).not.toBeNull();
  expect((await prisma.order.findUniqueOrThrow({ where: { id: order.id } })).entitlement_status).toBe('DISPATCHED');
});

itDb('STREAM: create → publish → order → pay → entitlement recorded (order is the entitlement)', async () => {
  const { order } = await fullJourney('STREAM', {
    name: 'M5 Film', description: 'Matrix streaming movie', price: 2500, streamType: 'VOD', mediaUrl: 'https://cdn/m5.m3u8', drmEnabled: true,
  });
  const dbOrder = await prisma.order.findUniqueOrThrow({ where: { id: order.id } });
  expect(dbOrder.entitlement_status).toBe('DISPATCHED');
  expect(dbOrder.status).toBe('PAID');
});

itDb('INSTALLMENT: create → publish → order charges deposit only → pay → plan + schedule', async () => {
  const { product, order } = await fullJourney('INSTALLMENT', {
    name: 'M5 Generator', description: 'Matrix generator on installments', totalPrice: 2000000,
    depositAmount: 500000, installments: 3, intervalDays: 30,
  });
  expect(Number(order.total_amount)).toBe(500000); // deposit-only checkout
  const plan = await prisma.installmentPlan.findFirst({ where: { order_id: order.id, product_id: product.id } });
  expect(plan).not.toBeNull();
  expect(Number(plan?.total_amount)).toBe(2000000);
  expect(Number(plan?.deposit_amount)).toBe(500000);
  expect(plan?.installments).toBe(3);
  expect(await prisma.installmentSchedule.count({ where: { plan_id: plan!.id } })).toBe(3);
});

itDb('COMMUNITY: create → publish → order → pay → membership granted + count incremented', async () => {
  const { product, order } = await fullJourney('COMMUNITY', {
    name: 'M5 Circle', description: 'Matrix paid community', price: 3000, accessType: 'PAID',
  });
  const member = await prisma.communityMember.findUnique({ where: { product_id_user_id: { product_id: product.id, user_id: CUSTOMER } } });
  expect(member?.role).toBe('MEMBER');
  const ext = await prisma.communityProduct.findUniqueOrThrow({ where: { product_id: product.id } });
  expect(ext.member_count).toBe(1);
  expect((await prisma.order.findUniqueOrThrow({ where: { id: order.id } })).entitlement_status).toBe('DISPATCHED');
});

itDb('ANIMAL: create → publish → order → pay → animal fulfilment arranged (policy + eligibility gate passes)', async () => {
  const created = await runWithTenantContext(
    { tenantId: 1, userId: VENDOR, platformRole: 'VENDOR', tenantRole: 'VENDOR', serviceIdentity: 'vitest.matrix', requestId: 'matrix-animal' },
    () => createTypedProduct(VENDOR, 'ANIMAL', {
      name: 'M5 Goat', description: 'A matrix goat listing', price: 80000, animalCategory: 'LIVESTOCK', species: 'West African Dwarf Goat', quantity: 3, confirmedCompliance: true, publish: true,
    }),
  );
  const product = await prisma.product.findUniqueOrThrow({ where: { id: created.product.id } });
  expect(product.status).toBe('ACTIVE');
  expect(product.product_type).toBe('ANIMAL');
  const order = await runWithTenantContext(CUSTOMER_CTX, () =>
    createOrder({
      customerId: CUSTOMER, vendorId: VENDOR,
      items: [{ productId: created.product.id, quantity: 1 }],
      paymentMethod: 'WALLET',
      shippingAddress: { country: 'NG', state: 'FCT', city: 'Abuja', address: '1 Test St' },
    }),
  );
  await runWithTenantContext(CUSTOMER_CTX, () =>
    payOrderWithWallet({ customerId: CUSTOMER, vendorId: VENDOR, orderId: order.id, amount: Number(order.total_amount) }),
  );
  const paidOrder = await prisma.order.findUniqueOrThrow({ where: { id: order.id } });
  expect(paidOrder.status).toBe('PAID');
  const fulfilment = await prisma.animalFulfillment.findUnique({ where: { order_id: order.id } });
  expect(fulfilment).not.toBeNull();
  expect(fulfilment?.status).toBe('ARRANGED');
});

itDb('GIFT_CARD (system type): system product → order → pay → WMPC card minted to buyer', async () => {
  // GIFT_CARD is system-managed (vendorVisible=false) — the platform creates
  // the product row; checkout/payment then mint the buyer's card.
  const slug = `m5-giftcard-${uniq()}`;
  const product = await withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
    tx.product.create({
      data: {
        tenant_id: 1, vendor_id: VENDOR, name: '₦50,000 WMPC Gift Card', slug,
        price: 50000, product_type: 'GIFT_CARD', status: 'ACTIVE', stock: 100,
      },
    }),
  );
  const order = await runWithTenantContext(CUSTOMER_CTX, () =>
    createOrder({ customerId: CUSTOMER, vendorId: VENDOR, items: [{ productId: product.id, quantity: 1 }], paymentMethod: 'WALLET' }),
  );
  await runWithTenantContext(CUSTOMER_CTX, () =>
    payOrderWithWallet({ customerId: CUSTOMER, vendorId: VENDOR, orderId: order.id, amount: Number(order.total_amount) }),
  );
  const card = await prisma.giftCard.findFirst({ where: { owner_id: CUSTOMER }, orderBy: { id: 'desc' } });
  expect(card).not.toBeNull();
  expect(card?.status).toBe('ACTIVE');
  expect(Number(card?.amount)).toBe(50000);
  const item = await prisma.orderItem.findFirst({ where: { order_id: order.id, product_id: product.id } });
  expect(item?.issued_card_id).toBe(card?.id);
});

// ---------------------------------------------------------------------------
// Cross-cutting cases (spec §31)
// ---------------------------------------------------------------------------

itDb('affiliate: paid order attributed through a referral link records PENDING commission', async () => {
  const { order } = await fullJourney('PHYSICAL', { name: 'M5 Affiliate Chair', description: 'Affiliate matrix chair', price: 20000, stock: 10 });
  const program = await runWithTenantContext(
    { tenantId: 1, userId: VENDOR, platformRole: 'VENDOR', tenantRole: 'VENDOR', serviceIdentity: 'vitest.matrix', requestId: 'matrix-aff' },
    () => getOrCreateProgram(VENDOR, { commissionRate: 10 }),
  );
  const link = await runWithTenantContext(CUSTOMER_CTX, () => generateLink(program.id, AFFILIATE));
  const attributed = await runWithTenantContext(CUSTOMER_CTX, () =>
    attributeReferral(link.code, order.id, CUSTOMER, Number(order.total_amount)),
  );
  expect(attributed).not.toBeNull();
  expect(attributed?.status).toBe('PENDING');
  expect(Number(attributed?.commission_amount)).toBe(Math.round((Number(order.total_amount) * 10) / 100));
  expect(attributed?.link_id).toBe(link.id);
});

itDb('location: display-location rule hides product outside the include country', async () => {
  const { product } = await fullJourney('PHYSICAL', { name: 'M5 Loc Chair', description: 'Location-gated matrix chair', price: 9000, stock: 10 });
  await withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
    tx.productDisplayLocation.create({
      data: { product_id: product.id, country_id: 866200, rule_type: 'INCLUDE', is_worldwide: false, tenant_id: 1 },
    }),
  );
  const visible = await filterByLocation([product.id], { countryId: 866200 });
  const hidden = await filterByLocation([product.id], { countryId: 866201 });
  expect(visible).toEqual([product.id]);
  expect(hidden).toEqual([]);
});

itDb('refund: paid order → requestRefund → approveRefund → escrow refunded + money back', async () => {
  const { order } = await fullJourney('PHYSICAL', { name: 'M5 Refund Chair', description: 'Refund matrix chair', price: 12000, stock: 10 });
  const walletBefore = await prisma.wallet.findUniqueOrThrow({ where: { user_id: CUSTOMER } });
  const refund = await runWithTenantContext(CUSTOMER_CTX, () => requestRefund(CUSTOMER, order.id, 'Not as described'));
  expect(refund.status).toBe('PENDING');
  const approved = await runWithTenantContext(CUSTOMER_CTX, () => approveRefund(refund.id, ADMIN));
  expect(approved.status).toBe('COMPLETED');
  const escrow = await prisma.escrowLedger.findFirst({ where: { order_id: order.id } });
  expect(escrow?.status).toBe('REFUNDED');
  const dbOrder = await prisma.order.findUniqueOrThrow({ where: { id: order.id } });
  expect(dbOrder.status).toBe('REFUNDED');
  const walletAfter = await prisma.wallet.findUniqueOrThrow({ where: { user_id: CUSTOMER } });
  expect(Number(walletAfter.balance)).toBe(Number(walletBefore.balance) + Number(order.total_amount));
});

itDb('failed payment: intent FAILED → order stays PENDING, NO entitlement granted', async () => {
  const created = await runWithTenantContext(
    { tenantId: 1, userId: VENDOR, platformRole: 'VENDOR', tenantRole: 'VENDOR', serviceIdentity: 'vitest.matrix', requestId: 'matrix-fail' },
    () => createTypedProduct(VENDOR, 'COURSE', {
      name: 'M5 Fail Course', description: 'Never entitled before payment', price: 20000,
      lessons: [{ title: 'L1', videoUrl: 'https://cdn/m5-fail.mp4' }], publish: true,
    }),
  );
  const order = await runWithTenantContext(CUSTOMER_CTX, () =>
    createOrder({ customerId: CUSTOMER, vendorId: VENDOR, items: [{ productId: created.product.id, quantity: 1 }], paymentMethod: 'PAYSTACK' }),
  );
  const intent = await runWithTenantContext(CUSTOMER_CTX, () => createPaymentIntentForOrder(order));
  expect(intent).not.toBeNull();
  const failed = await runWithTenantContext(CUSTOMER_CTX, () => updateIntentStatus(intent!.id, 'FAILED'));
  expect(failed.status).toBe('FAILED');
  const dbOrder = await prisma.order.findUniqueOrThrow({ where: { id: order.id } });
  expect(dbOrder.status).toBe('PENDING'); // never paid
  const dispatch = await dispatchOrderEntitlements(order.id, { tenantId: 1, customerId: CUSTOMER });
  expect(dispatch.status).toBe('SKIPPED');
  expect(await prisma.courseEnrollment.count({ where: { product_id: created.product.id, user_id: CUSTOMER } })).toBe(0);
});

itDb('admin toggle: disabled type blocks new creation but existing products still sell (no data deletion)', async () => {
  // Full journey for the toggle film FIRST (needs STREAM enabled).
  const { product } = await fullJourney('STREAM', {
    name: 'M5 Toggle Film', description: 'Streaming movie before toggle', price: 2500, streamType: 'VOD', mediaUrl: 'https://cdn/m5-t.m3u8',
  });
  await setProductTypeAvailability(1, 'STREAM', { isActive: false });
  try {
    await expect(
      runWithTenantContext(
        { tenantId: 1, userId: VENDOR, platformRole: 'VENDOR', tenantRole: 'VENDOR', serviceIdentity: 'vitest.matrix', requestId: 'matrix-toggle' },
        () => createTypedProduct(VENDOR, 'STREAM', { name: 'M5 Blocked Film', description: 'Blocked by toggle', price: 100, streamType: 'VOD', mediaUrl: 'https://cdn/x.m3u8' }),
      ),
    ).rejects.toMatchObject({ code: 'TYPE_DISABLED' });
    // Existing ACTIVE product of the disabled type still sells.
    const order = await runWithTenantContext(CUSTOMER_CTX, () =>
      createOrder({ customerId: CUSTOMER, vendorId: VENDOR, items: [{ productId: product.id, quantity: 1 }], paymentMethod: 'WALLET' }),
    );
    await runWithTenantContext(CUSTOMER_CTX, () =>
      payOrderWithWallet({ customerId: CUSTOMER, vendorId: VENDOR, orderId: order.id, amount: Number(order.total_amount) }),
    );
    const dbOrder = await prisma.order.findUniqueOrThrow({ where: { id: order.id } });
    expect(dbOrder.status).toBe('PAID');
    expect(dbOrder.entitlement_status).toBe('DISPATCHED');
    // Re-enable restores creation.
    await setProductTypeAvailability(1, 'STREAM', { isActive: true });
    const recreated = await runWithTenantContext(
      { tenantId: 1, userId: VENDOR, platformRole: 'VENDOR', tenantRole: 'VENDOR', serviceIdentity: 'vitest.matrix', requestId: 'matrix-toggle' },
      () => createTypedProduct(VENDOR, 'STREAM', { name: 'M5 Reenabled Film', description: 'Back after toggle', price: 100, streamType: 'VOD', mediaUrl: 'https://cdn/y.m3u8', publish: true }),
    );
    expect(recreated.product.status).toBe('ACTIVE');
  } finally {
    // Never leave the type disabled for later suites/runs (a mid-test failure
    // must not poison the next run).
    await setProductTypeAvailability(1, 'STREAM', { isActive: true }).catch(() => undefined);
  }
});
});
