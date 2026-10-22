import { describe, it, expect } from 'vitest';
import { describeDb, itDb, beforeAllDb, afterAllDb, tenantPrisma, TEST_SUPER_CONTEXT } from './dbGate.js';
import { withTenantContext } from '../src/config/database.js';
import {
  PRODUCT_TYPE_CARDS,
  WORKFLOW_FIELDS,
  validateTypedProduct,
  listProductTypes,
  getProductTypeSchema,
  setProductTypeAvailability,
  createTypedProduct,
  getTypedProduct,
  availabilityAllowsType,
} from '../src/services/productTypeEngine.service.js';

const prisma = tenantPrisma();

// ---------------------------------------------------------------------------
// Session 36 — Product Commerce Type Engine (Module 1)
// Run against real PostgreSQL 17.10 under full FORCE RLS.
// Covers: type registry + discovery, per-type workflow schemas, backend
// per-type validation (spec §27), unified typed-create across all types,
// SuperAdmin enable/disable + availability scope (spec §22), and tenant
// isolation (a vendor can never attach another vendor's products/events).
// ---------------------------------------------------------------------------

const VENDOR_A = 862001;
const VENDOR_B = 862002;
const EVENT_A = 862101;
const EVENT_B = 862102;
const TICKET_A = 862201;

async function seedFixtures() {
  await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    const q = (tx as unknown as { $executeRawUnsafe: (s: string) => Promise<unknown> }).$executeRawUnsafe.bind(tx);
    const run = async (sql: string) => (tx as unknown as { $queryRawUnsafe: (s: string, ...v: unknown[]) => Promise<Array<Record<string, unknown>>> }).$queryRawUnsafe.bind(tx)(sql) as unknown;
    // Reuse the existing role on databases that already have the seeded VENDOR name.
    await q(`INSERT INTO roles (id, name, updated_at) VALUES (9002, 'VENDOR', NOW()) ON CONFLICT DO NOTHING`);
    const roleRows = await run(`SELECT id FROM roles WHERE name = 'VENDOR' LIMIT 1`) as Array<{ id: number }>;
    const vendorRoleId = roleRows[0]?.id ?? 9100;
    for (const [id, email] of [
      [VENDOR_A, 'pte-vendor-a@example.com'],
      [VENDOR_B, 'pte-vendor-b@example.com'],
    ]) {
      await q(`INSERT INTO users (id, tenant_id, email, password_hash, first_name, last_name, role_id, updated_at)
               VALUES (${id}, 1, '${email}', 'x', 'Pte', 'Vendor', ${vendorRoleId}, NOW()) ON CONFLICT (id) DO NOTHING`);
    }
    // The typed ANIMAL workflow must pass the same verified-seller gate as
    // the dedicated animal marketplace writer.
    await q(`INSERT INTO animal_seller_eligibility (tenant_id, vendor_id, status, requested_categories, created_at, updated_at)
             VALUES (1, ${VENDOR_A}, 'APPROVED', ARRAY['GOATS'], NOW(), NOW())
             ON CONFLICT (vendor_id) DO UPDATE SET status = 'APPROVED', requested_categories = ARRAY['GOATS'], tenant_id = 1`);
    for (const [id, vendorId, title] of [
      [EVENT_A, VENDOR_A, 'PTE Masterclass A'],
      [EVENT_B, VENDOR_B, 'PTE Conference B'],
    ]) {
      await q(`INSERT INTO events (id, tenant_id, vendor_id, title, slug, start_time, end_time, status, updated_at)
               VALUES (${id}, 1, ${vendorId}, '${title}', 'pte-event-${id}', NOW() + INTERVAL '7 days', NOW() + INTERVAL '8 days', 'PUBLISHED', NOW())
               ON CONFLICT (id) DO NOTHING`);
    }
    await q(`INSERT INTO event_tickets (id, tenant_id, event_id, name, price, quantity_total, created_at)
             VALUES (${TICKET_A}, 1, ${EVENT_A}, 'General Admission', 5000, 100, NOW()) ON CONFLICT (id) DO NOTHING`);
    // Guard later suites that rely on autoincrement: advance sequences past our explicit ids.
    await q(`SELECT setval(pg_get_serial_sequence('users','id'), GREATEST((SELECT COALESCE(MAX(id),1) FROM users), ${VENDOR_B}))`);
    await q(`SELECT setval(pg_get_serial_sequence('roles','id'), GREATEST((SELECT COALESCE(MAX(id),1) FROM roles), 9100))`);
    await q(`SELECT setval(pg_get_serial_sequence('events','id'), GREATEST((SELECT COALESCE(MAX(id),1) FROM events), ${EVENT_B}))`);
    await q(`SELECT setval(pg_get_serial_sequence('event_tickets','id'), GREATEST((SELECT COALESCE(MAX(id),1) FROM event_tickets), ${TICKET_A}))`);
  });
}

// ---------------------------------------------------------------------------
// Pure unit coverage: registry, schemas, validation matrix (spec §27)
// ---------------------------------------------------------------------------

describe('product type engine: registry (spec §1/§2)', () => {
  it('ships 14 native commerce types as cards with icon/description/use-cases/key-features', () => {
    expect(PRODUCT_TYPE_CARDS).toHaveLength(14);
    for (const c of PRODUCT_TYPE_CARDS) {
      expect(c.type.length).toBeGreaterThan(0);
      expect(c.icon.length).toBeGreaterThan(0);
      expect(c.description.length).toBeGreaterThan(5);
      expect(c.useCases.length).toBeGreaterThanOrEqual(2);
      expect(c.keyFeatures.length).toBeGreaterThanOrEqual(3);
    }
  });

  it('marks the first-party gift card as system-only (not vendor-creatable)', () => {
    const gc = PRODUCT_TYPE_CARDS.find((c) => c.type === 'GIFT_CARD');
    expect(gc?.vendorVisible).toBe(false);
    const visible = PRODUCT_TYPE_CARDS.filter((c) => c.vendorVisible);
    expect(visible).toHaveLength(13);
  });

  it('exposes a workflow field schema for every vendor-visible type', () => {
    for (const c of PRODUCT_TYPE_CARDS.filter((x) => x.vendorVisible)) {
      const fields = WORKFLOW_FIELDS[c.type] ?? [];
      expect(fields.length).toBeGreaterThanOrEqual(3);
      expect(fields.some((f) => f.key === 'name' && f.required)).toBe(true);
      expect(fields.some((f) => f.key === 'description' && f.required)).toBe(true);
      expect(fields.some((f) => f.group === 'type')).toBe(true);
    }
  });
});

describe('product type engine: per-type validation (spec §27)', () => {
  const base = { name: 'Product X', description: 'A thorough product description', price: 5000 };

  it('rejects unknown types', () => {
    const r = validateTypedProduct('HOLOGRAM', base);
    expect(r.ok).toBe(false);
    expect(r.errors[0]).toContain('INVALID_TYPE');
  });

  it('PHYSICAL: stock required, non-negative integer', () => {
    expect(validateTypedProduct('PHYSICAL', base).ok).toBe(false);
    expect(validateTypedProduct('PHYSICAL', { ...base, stock: 5 }).ok).toBe(true);
    expect(validateTypedProduct('PHYSICAL', { ...base, stock: -1 }).ok).toBe(false);
  });

  it('DIGITAL: at least one valid digital asset (spec §27)', () => {
    expect(validateTypedProduct('DIGITAL', base).ok).toBe(false);
    expect(validateTypedProduct('DIGITAL', { ...base, assets: [] }).ok).toBe(false);
    expect(validateTypedProduct('DIGITAL', { ...base, assets: [{ name: 'a.pdf', fileUrl: 'https://cdn/a.pdf', fileSizeBytes: 10 }] }).ok).toBe(true);
    expect(validateTypedProduct('DIGITAL', { ...base, assets: [{ name: '', fileUrl: '' }] }).ok).toBe(false);
  });

  it('EVENT_TICKET: event link required', () => {
    expect(validateTypedProduct('EVENT_TICKET', base).ok).toBe(false);
    expect(validateTypedProduct('EVENT_TICKET', { ...base, eventId: 1 }).ok).toBe(true);
  });

  it('SUBSCRIPTION: billing interval + recurring price required', () => {
    expect(validateTypedProduct('SUBSCRIPTION', base).ok).toBe(false);
    expect(validateTypedProduct('SUBSCRIPTION', { ...base, billingCycle: 'WEEKLY' }).ok).toBe(true);
    expect(validateTypedProduct('SUBSCRIPTION', { ...base, billingCycle: 'FORTNIGHTLY' }).ok).toBe(false);
  });

  it('COURSE: at least one lesson', () => {
    expect(validateTypedProduct('COURSE', base).ok).toBe(false);
    expect(validateTypedProduct('COURSE', { ...base, lessons: [{ title: 'Lesson 1', videoUrl: 'https://cdn/l1.mp4' }] }).ok).toBe(true);
    expect(validateTypedProduct('COURSE', { ...base, lessons: [{ title: '' }] }).ok).toBe(false);
  });

  it('SERVICE: requires a valid marketplace category', () => {
    expect(validateTypedProduct('SERVICE', base).ok).toBe(false);
    expect(validateTypedProduct('SERVICE', { ...base, serviceCategory: 'cleaning' }).ok).toBe(true);
    expect(validateTypedProduct('SERVICE', { ...base, serviceCategory: 'not-a-category' }).ok).toBe(false);
  });

  it('BOOKING: availability/calendar configuration required', () => {
    expect(validateTypedProduct('BOOKING', base).ok).toBe(false);
    expect(validateTypedProduct('BOOKING', { ...base, serviceCategory: 'education-coaching', workingDays: [1, 2, 3], slots: ['09:00', '10:00'], slotDurationMinutes: 30 }).ok).toBe(true);
    expect(validateTypedProduct('BOOKING', { ...base, workingDays: [1], slots: [], slotDurationMinutes: 2 }).ok).toBe(false);
  });

  it('BUNDLE: at least 2 referenced products', () => {
    expect(validateTypedProduct('BUNDLE', { ...base, price: undefined, bundlePrice: 8000 }).ok).toBe(false);
    expect(validateTypedProduct('BUNDLE', { ...base, price: undefined, bundlePrice: 8000, items: [{ productId: 1 }, { productId: 2 }] }).ok).toBe(true);
    expect(validateTypedProduct('BUNDLE', { ...base, price: undefined, bundlePrice: 8000, items: [{ productId: 1 }] }).ok).toBe(false);
  });

  it('MEMBERSHIP: tier + recurring interval', () => {
    expect(validateTypedProduct('MEMBERSHIP', base).ok).toBe(false);
    expect(validateTypedProduct('MEMBERSHIP', { ...base, tierName: 'Gold', billingCycle: 'MONTHLY' }).ok).toBe(true);
  });

  it('STREAM: valid streaming media required (spec §27)', () => {
    expect(validateTypedProduct('STREAM', base).ok).toBe(false);
    expect(validateTypedProduct('STREAM', { ...base, streamType: 'VOD' }).ok).toBe(false);
    expect(validateTypedProduct('STREAM', { ...base, streamType: 'VOD', mediaUrl: 'https://cdn/film.m3u8' }).ok).toBe(true);
    expect(validateTypedProduct('STREAM', { ...base, streamType: 'LIVE', streamId: 5 }).ok).toBe(true);
  });

  it('INSTALLMENT: deposit + schedule reconciles to total (spec §27)', () => {
    const ok = { ...base, price: undefined, totalPrice: 2000000, depositAmount: 500000, installments: 3, intervalDays: 30 };
    expect(validateTypedProduct('INSTALLMENT', ok).ok).toBe(true);
    expect(validateTypedProduct('INSTALLMENT', { ...ok, depositAmount: 2500000 }).ok).toBe(false); // deposit ≥ total
    expect(validateTypedProduct('INSTALLMENT', { ...ok, installments: 0 }).ok).toBe(false);
    expect(validateTypedProduct('INSTALLMENT', { ...ok, intervalDays: 0 }).ok).toBe(false);
  });

  it('COMMUNITY: access type enum', () => {
    expect(validateTypedProduct('COMMUNITY', { ...base, accessType: 'PAID' }).ok).toBe(true);
    expect(validateTypedProduct('COMMUNITY', { ...base, accessType: 'MYSTERY' }).ok).toBe(false);
  });

  it('ANIMAL: species + quantity + mandatory compliance confirmation', () => {
    expect(validateTypedProduct('ANIMAL', { ...base, species: 'Goat', quantity: 2 }).ok).toBe(false);
    expect(validateTypedProduct('ANIMAL', { ...base, species: 'Goat', quantity: 2, confirmedCompliance: true }).ok).toBe(true);
  });

  it('availability scope: include/exclude country + vendor category', () => {
    expect(availabilityAllowsType({}, { countryId: 5 })).toBe(true);
    expect(availabilityAllowsType({ enabledCountries: [5, 7] }, { countryId: 5 })).toBe(true);
    expect(availabilityAllowsType({ enabledCountries: [5, 7] }, { countryId: 9 })).toBe(false);
    expect(availabilityAllowsType({ disabledCountries: [9] }, { countryId: 9 })).toBe(false);
    expect(availabilityAllowsType({ disabledCountries: [9] }, { countryId: 5 })).toBe(true);
    expect(availabilityAllowsType({ enabledVendorCategories: [3] }, { vendorCategoryId: 3 })).toBe(true);
    expect(availabilityAllowsType({ enabledVendorCategories: [3] }, { vendorCategoryId: 8 })).toBe(false);
    expect(availabilityAllowsType({ enabledCountries: 'ALL' }, { countryId: 42 })).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// DB-gated: discovery, typed-create, SuperAdmin control, tenant isolation
// ---------------------------------------------------------------------------

describeDb('product type engine: discovery + typed-create (DB)', () => {
  beforeAllDb(async () => {
    await seedFixtures();
  });

  afterAllDb(async () => {
    await withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
      const q = (tx as unknown as { $executeRawUnsafe: (s: string) => Promise<unknown> }).$executeRawUnsafe.bind(tx);
      await q(`DELETE FROM installment_configs WHERE product_id IN (SELECT id FROM products WHERE vendor_id IN (${VENDOR_A}, ${VENDOR_B}))`);
      await q(`DELETE FROM bundle_items WHERE bundle_id IN (SELECT id FROM product_bundles WHERE vendor_id IN (${VENDOR_A}, ${VENDOR_B}))`);
      await q(`DELETE FROM product_bundles WHERE vendor_id IN (${VENDOR_A}, ${VENDOR_B})`);
      await q(`DELETE FROM digital_products WHERE product_id IN (SELECT id FROM products WHERE vendor_id IN (${VENDOR_A}, ${VENDOR_B}))`);
      await q(`DELETE FROM service_products WHERE product_id IN (SELECT id FROM products WHERE vendor_id IN (${VENDOR_A}, ${VENDOR_B}))`);
      await q(`DELETE FROM course_products WHERE product_id IN (SELECT id FROM products WHERE vendor_id IN (${VENDOR_A}, ${VENDOR_B}))`);
      await q(`DELETE FROM booking_products WHERE product_id IN (SELECT id FROM products WHERE vendor_id IN (${VENDOR_A}, ${VENDOR_B}))`);
      await q(`DELETE FROM membership_products WHERE product_id IN (SELECT id FROM products WHERE vendor_id IN (${VENDOR_A}, ${VENDOR_B}))`);
      await q(`DELETE FROM stream_products WHERE product_id IN (SELECT id FROM products WHERE vendor_id IN (${VENDOR_A}, ${VENDOR_B}))`);
      await q(`DELETE FROM community_products WHERE product_id IN (SELECT id FROM products WHERE vendor_id IN (${VENDOR_A}, ${VENDOR_B}))`);
      await q(`DELETE FROM animal_products WHERE product_id IN (SELECT id FROM products WHERE vendor_id IN (${VENDOR_A}, ${VENDOR_B}))`);
      await q(`DELETE FROM products WHERE vendor_id IN (${VENDOR_A}, ${VENDOR_B})`);
      await q(`DELETE FROM subscription_plans WHERE slug LIKE 'pte-%'`);
      await q(`DELETE FROM product_type_capabilities WHERE product_type IN ('STREAM', 'PHYSICAL') AND tenant_id = 1`);
      await q(`DELETE FROM event_tickets WHERE id = ${TICKET_A}`);
      await q(`DELETE FROM events WHERE id IN (${EVENT_A}, ${EVENT_B})`);
      await q(`DELETE FROM animal_seller_eligibility WHERE vendor_id IN (${VENDOR_A}, ${VENDOR_B})`);
      await q(`DELETE FROM users WHERE id IN (${VENDOR_A}, ${VENDOR_B})`);
    });
  });

  itDb('discovers vendor-visible types with cards, hiding the system gift-card type', async () => {
    const types = await listProductTypes({});
    expect(types).toHaveLength(13);
    expect(types.map((t) => t.type)).not.toContain('GIFT_CARD');
    const physical = types.find((t) => t.type === 'PHYSICAL');
    expect(physical?.useCases.length).toBeGreaterThan(0);
    expect(physical?.keyFeatures.length).toBeGreaterThan(0);
  });

  itDb('returns the per-type workflow schema; rejects unknown types', async () => {
    const schema = await getProductTypeSchema('INSTALLMENT');
    expect(schema.fields.some((f) => f.key === 'depositAmount' && f.required)).toBe(true);
    await expect(getProductTypeSchema('HOLOGRAM')).rejects.toMatchObject({ code: 'UNKNOWN_PRODUCT_TYPE' });
  });

  itDb('creates a PHYSICAL product as DRAFT; publish flag activates', async () => {
    const draft = await createTypedProduct(VENDOR_A, 'PHYSICAL', { name: 'PTE Bag', description: 'A strong leather bag', price: 25000, stock: 12 });
    expect(draft.product.product_type).toBe('PHYSICAL');
    expect(draft.product.status).toBe('DRAFT');
    const live = await createTypedProduct(VENDOR_A, 'PHYSICAL', { name: 'PTE Watch', description: 'A nice wrist watch', price: 9000, stock: 3, publish: true });
    expect(live.product.status).toBe('ACTIVE');
  });

  itDb('creates a DIGITAL product with asset + license config; blocks asset-less', async () => {
    await expect(createTypedProduct(VENDOR_A, 'DIGITAL', { name: 'PTE NoFile', description: 'Nothing to deliver', price: 100 })).rejects.toMatchObject({ code: 'TYPE_VALIDATION_FAILED' });
    const created = await createTypedProduct(VENDOR_A, 'DIGITAL', {
      name: 'PTE eBook', description: 'A complete eBook about WMPC', price: 1500,
      assets: [
        { name: 'book.pdf', fileUrl: 'https://cdn.wmpc/book.pdf', fileSizeBytes: 2048, contentType: 'application/pdf' },
        { name: 'bonus.zip', fileUrl: 'https://cdn.wmpc/bonus.zip', fileSizeBytes: 512, contentType: 'application/zip' },
      ],
      licenseEnabled: true, maxDownloads: 5, expiryDays: 30,
    });
    const full = await getTypedProduct(created.product.id);
    expect(full.digital_product?.license_enabled).toBe(true);
    expect(full.digital_product?.max_downloads).toBe(5);
  });

  itDb('creates an INSTALLMENT product with a stored vendor config; rejects non-reconciling schedule', async () => {
    await expect(createTypedProduct(VENDOR_A, 'INSTALLMENT', {
      name: 'PTE Generator', description: 'Industrial generator, pay in installments', totalPrice: 2000000,
      depositAmount: 2500000, installments: 3, intervalDays: 30,
    })).rejects.toMatchObject({ code: 'TYPE_VALIDATION_FAILED' });
    const created = await createTypedProduct(VENDOR_A, 'INSTALLMENT', {
      name: 'PTE Generator', description: 'Industrial generator, pay in installments', totalPrice: 2000000,
      depositAmount: 500000, installments: 3, intervalDays: 30,
    });
    const full = await getTypedProduct(created.product.id);
    expect(Number(full.installment_config?.deposit_amount)).toBe(500000);
    expect(full.installment_config?.installment_count).toBe(3);
    expect(full.installment_config?.interval_days).toBe(30);
  });

  itDb('creates a BUNDLE referencing own ACTIVE products; blocks foreign/cyclic/duplicate items', async () => {
    const p1 = await createTypedProduct(VENDOR_A, 'PHYSICAL', { name: 'PTE Shirt', description: 'Cotton shirt', price: 8000, stock: 5, publish: true });
    const p2 = await createTypedProduct(VENDOR_A, 'PHYSICAL', { name: 'PTE Cap', description: 'Cotton cap', price: 3000, stock: 5, publish: true });
    const foreign = await createTypedProduct(VENDOR_B, 'PHYSICAL', { name: 'PTE Mug B', description: 'Vendor B mug', price: 1000, stock: 5, publish: true });

    await expect(createTypedProduct(VENDOR_A, 'BUNDLE', {
      name: 'PTE Kit', description: 'Shirt + cap kit', bundlePrice: 10000, items: [{ productId: p1.product.id }],
    })).rejects.toMatchObject({ code: 'TYPE_VALIDATION_FAILED' });
    await expect(createTypedProduct(VENDOR_A, 'BUNDLE', {
      name: 'PTE Kit', description: 'Shirt + cap kit', bundlePrice: 10000,
      items: [{ productId: p1.product.id, quantity: 1 }, { productId: foreign.product.id, quantity: 1 }],
    })).rejects.toMatchObject({ code: 'BUNDLE_ITEM_FORBIDDEN' });

    const bundle = await createTypedProduct(VENDOR_A, 'BUNDLE', {
      name: 'PTE Kit', description: 'Shirt + cap kit', bundlePrice: 10000,
      items: [{ productId: p1.product.id, quantity: 1 }, { productId: p2.product.id, quantity: 1 }],
    });
    expect(bundle.config.itemCount).toBe(2);

    // Bundles cannot contain other bundles (cycle protection).
    await expect(createTypedProduct(VENDOR_A, 'BUNDLE', {
      name: 'PTE Mega Kit', description: 'Contains a bundle', bundlePrice: 15000,
      items: [{ productId: bundle.product.id, quantity: 1 }, { productId: p1.product.id, quantity: 1 }],
    })).rejects.toMatchObject({ code: 'BUNDLE_CYCLE' });
  });

  itDb('links an EVENT_TICKET product to the vendor’s own event + ticket type', async () => {
    await expect(createTypedProduct(VENDOR_A, 'EVENT_TICKET', {
      name: 'PTE Ticket', description: 'Admission to conference B (not yours)', price: 5000, eventId: EVENT_B,
    })).rejects.toMatchObject({ code: 'EVENT_FORBIDDEN' });
    const created = await createTypedProduct(VENDOR_A, 'EVENT_TICKET', {
      name: 'PTE Ticket', description: 'Admission to the masterclass', price: 5000, eventId: EVENT_A,
    });
    const row = await prisma.product.findUnique({ where: { id: created.product.id } });
    expect(row?.event_id).toBe(EVENT_A);
    expect(row?.ticket_type_id).toBe(TICKET_A);
  });

  itDb('creates a SUBSCRIPTION product with an auto-created billing plan', async () => {
    const created = await createTypedProduct(VENDOR_A, 'SUBSCRIPTION', {
      name: 'PTE SaaS', description: 'Recurring software access', price: 3000, billingCycle: 'MONTHLY', trialDays: 7, features: ['Reports', 'API'],
    });
    const row = await prisma.product.findUnique({ where: { id: created.product.id } });
    expect(row?.subscription_plan_id).not.toBeNull();
    const plan = await prisma.subscriptionPlan.findUnique({ where: { id: row!.subscription_plan_id! } });
    expect(plan?.billing_cycle).toBe('MONTHLY');
    expect(Number(plan?.price)).toBe(3000);
  });

  itDb('writes the right extension row for SERVICE/COURSE/BOOKING/MEMBERSHIP/STREAM/COMMUNITY/ANIMAL', async () => {
    const service = await createTypedProduct(VENDOR_A, 'SERVICE', { name: 'PTE Consulting', description: 'Business consulting session', price: 50000, serviceCategory: 'professional-business', intakeForm: { q1: 'text' }, milestones: [{ title: 'Kickoff' }] });
    expect((await getTypedProduct(service.product.id)).service_extension?.product_id).toBe(service.product.id);
    expect((await prisma.product.findUniqueOrThrow({ where: { id: service.product.id } })).tags).toContain('service-category:professional-business');

    const course = await createTypedProduct(VENDOR_A, 'COURSE', { name: 'PTE Course', description: 'Learn WMPC in 10 lessons', price: 20000, lessons: [{ title: 'Intro', videoUrl: 'https://cdn/l1.mp4', durationMin: 10 }], certificateEnabled: true });
    expect((await getTypedProduct(course.product.id)).course_extension?.product_id).toBe(course.product.id);

    const booking = await createTypedProduct(VENDOR_A, 'BOOKING', { name: 'PTE Session', description: 'Book a coaching slot', price: 4000, serviceCategory: 'education-coaching', workingDays: [1, 2, 3], slots: ['09:00', '10:00'], slotDurationMinutes: 30, timezone: 'Africa/Lagos' });
    const bookingFull = await getTypedProduct(booking.product.id);
    expect(bookingFull.booking_extension?.timezone).toBe('Africa/Lagos');

    const membership = await createTypedProduct(VENDOR_A, 'MEMBERSHIP', { name: 'PTE Academy', description: 'Learning membership', price: 5000, tierName: 'Gold', benefits: ['All courses'], billingCycle: 'MONTHLY' });
    expect((await getTypedProduct(membership.product.id)).membership_extension?.tier_name).toBe('Gold');

    const stream = await createTypedProduct(VENDOR_A, 'STREAM', { name: 'PTE Film', description: 'Streaming-only movie', price: 2500, streamType: 'VOD', mediaUrl: 'https://cdn/film.m3u8', drmEnabled: true });
    expect((await getTypedProduct(stream.product.id)).stream_extension?.drm_enabled).toBe(true);

    const community = await createTypedProduct(VENDOR_A, 'COMMUNITY', { name: 'PTE Circle', description: 'Paid community access', price: 3000, accessType: 'PAID' });
    expect((await getTypedProduct(community.product.id)).community_extension?.access_type).toBe('PAID');

    const animal = await createTypedProduct(VENDOR_A, 'ANIMAL', { name: 'PTE Goats', description: 'Healthy breeding goats with vet docs', price: 45000, animalCategory: 'GOATS', species: 'Capra aegagrus', sex: 'FEMALE', quantity: 3, confirmedCompliance: true });
    const fullAnimal = await getTypedProduct(animal.product.id);
    expect(fullAnimal.animal_extension?.species).toBe('Capra aegagrus');
    expect(fullAnimal.status).toBe(animal.product.status);
  });

  itDb('blocks typed animal creation until the vendor has approved seller eligibility', async () => {
    const name = `PTE Unapproved Animal ${Date.now()}`;
    await expect(createTypedProduct(VENDOR_B, 'ANIMAL', {
      name,
      description: 'This listing must be blocked until seller approval.',
      price: 12000,
      animalCategory: 'GOATS',
      species: 'West African Dwarf Goat',
      quantity: 1,
      confirmedCompliance: true,
      publish: true,
    })).rejects.toMatchObject({ code: 'ANIMAL_SELLER_NOT_ELIGIBLE', statusCode: 403 });
    expect(await prisma.product.count({ where: { vendor_id: VENDOR_B, name } })).toBe(0);
  });

  itDb('blocks vendors from creating the system-managed gift-card type', async () => {
    await expect(createTypedProduct(VENDOR_A, 'GIFT_CARD', { name: 'GC', description: 'System type attempt', price: 1000 })).rejects.toMatchObject({ code: 'SYSTEM_PRODUCT_TYPE' });
  });

  itDb('SuperAdmin can disable/enable a type (never deletes data) and scope by country', async () => {
    await setProductTypeAvailability(1, 'STREAM', { isActive: false });
    const hidden = await listProductTypes({});
    expect(hidden.map((t) => t.type)).not.toContain('STREAM');
    await expect(createTypedProduct(VENDOR_A, 'STREAM', { name: 'PTE Film 2', description: 'Streaming-only movie', price: 2500, streamType: 'VOD', mediaUrl: 'https://cdn/f2.m3u8' })).rejects.toMatchObject({ code: 'TYPE_DISABLED' });
    await setProductTypeAvailability(1, 'STREAM', { isActive: true });
    const restored = await listProductTypes({});
    expect(restored.map((t) => t.type)).toContain('STREAM');

    await setProductTypeAvailability(1, 'PHYSICAL', { availabilityScope: { disabledCountries: [12], note: 'Pilot' } });
    const excluded = await listProductTypes({ countryId: 12 });
    expect(excluded.map((t) => t.type)).not.toContain('PHYSICAL');
    const included = await listProductTypes({ countryId: 30 });
    expect(included.map((t) => t.type)).toContain('PHYSICAL');
  });
});
