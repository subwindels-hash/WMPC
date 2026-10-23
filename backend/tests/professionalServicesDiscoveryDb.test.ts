import { describe, expect } from 'vitest';
import { withTenantContext, runWithTenantContext } from '../src/config/database.js';
import {
  createServiceListing,
  getProviderProfile,
  getServiceAvailability,
  getServiceListing,
  bookServiceListing,
  listMyServiceListings,
  upsertProviderProfile,
  updateServiceListing,
} from '../src/services/professionalService.service.js';
import { searchDiscovery, relatedServiceBookings } from '../src/services/discovery.service.js';
import { assistantTurn } from '../src/services/aiPlatformAssistant.service.js';
import { approveAction } from '../src/services/aiAgent.service.js';
import { TEST_SUPER_CONTEXT } from './dbGate.js';
import { afterAllDb, beforeAllDb, describeDb, itDb, uniq } from './dbGate.js';

/**
 * Professional-services discovery against REAL PostgreSQL 17 under FORCE RLS.
 *
 * Proves the acceptance-critical behaviour is real, not mocked:
 *   1. a provider profile + service listing created through the API services is
 *      returned by the SAME main search (`/search` engine) with labelled groups;
 *   2. filters (price / availability / location) and publication state are
 *      enforced on those rows;
 *   3. a listing cannot be published without a provider profile;
 *   4. provider profiles are tenant-isolated by RLS;
 *   5. availability, booking and duplicate-slot protection use the existing
 *      appointment engine, and bookings are private to the two parties;
 *   6. mutations write real outbox events;
 *   7. the AI assistant is grounded on the real rows, refuses wallet actions,
 *      and only books after explicit confirmation.
 *
 * Owned id range: 8691xx.
 */

const VENDOR = 869101;
const OTHER_TENANT_VENDOR = 869102;
const CUSTOMER = 869103;
const OTHER_CUSTOMER = 869104;
const LISTING_NAME = `Mathematics tutoring DB ${uniq()}`;
const SCHEDULE = { days: [1, 2, 3, 4, 5], slots: ['09:00', '10:00', '11:00', '14:00'], timezone: 'Africa/Lagos' };

async function raw(sql: string) {
  await withTenantContext(TEST_SUPER_CONTEXT, (tx) => (tx as unknown as { $executeRawUnsafe: (s: string) => Promise<unknown> }).$executeRawUnsafe(sql));
}

async function rawRows<T>(sql: string): Promise<T[]> {
  return withTenantContext(TEST_SUPER_CONTEXT, (tx) => (tx as unknown as { $queryRawUnsafe: (s: string) => Promise<T[]> }).$queryRawUnsafe(sql));
}

async function seedUsers() {
  const roles = await rawRows<{ id: number; name: string }>('SELECT id, name FROM roles');
  const roleId = (name: string) => roles.find((role) => role.name === name)?.id;
  const vendorRole = roleId('VENDOR');
  const customerRole = roleId('CUSTOMER');
  await raw(`INSERT INTO users (id, tenant_id, email, password_hash, first_name, last_name, role_id, account_status, email_verified, updated_at)
    VALUES (${VENDOR}, 1, 'ps-vendor-${VENDOR}@example.test', 'x', 'Service', 'Provider', ${vendorRole}, 'ACTIVE', true, NOW())
    ON CONFLICT (id) DO NOTHING`);
  await raw(`INSERT INTO users (id, tenant_id, email, password_hash, first_name, last_name, role_id, account_status, email_verified, updated_at)
    VALUES (${OTHER_TENANT_VENDOR}, 2, 'ps-vendor-${OTHER_TENANT_VENDOR}@example.test', 'x', 'Other', 'Tenant', ${vendorRole}, 'ACTIVE', true, NOW())
    ON CONFLICT (id) DO NOTHING`);
  for (const [id, email] of [[CUSTOMER, 'ps-customer'], [OTHER_CUSTOMER, 'ps-other-customer']] as const) {
    await raw(`INSERT INTO users (id, tenant_id, email, password_hash, first_name, last_name, role_id, account_status, email_verified, updated_at)
      VALUES (${id}, 1, '${email}-${id}@example.test', 'x', 'Test', 'Customer', ${customerRole}, 'ACTIVE', true, NOW())
      ON CONFLICT (id) DO NOTHING`);
  }
  await raw(`INSERT INTO vendor_profiles (tenant_id, user_id, vendor_type, business_name, what_are_you_selling, updated_at)
    VALUES (1, ${VENDOR}, 'SERVICE', 'Kano Maths Tutors', 'Mathematics and physics tutoring for secondary school students', NOW())
    ON CONFLICT (user_id) DO NOTHING`);
}

async function cleanup() {
  const ids = `(${VENDOR}, ${OTHER_TENANT_VENDOR})`;
  await raw(`DELETE FROM appointments WHERE vendor_id IN ${ids} OR customer_id IN (${CUSTOMER}, ${OTHER_CUSTOMER})`);
  // realtime_events is keyed by entity_type/entity_id (there is no aggregate_id
  // column — the old cleanup SQL threw 42703 and aborted the whole suite).
  await raw(`DELETE FROM realtime_events WHERE entity_id IN (SELECT id FROM products WHERE vendor_id IN ${ids}) OR entity_id IN (SELECT id FROM appointments WHERE vendor_id IN ${ids})`);
  await raw(`DELETE FROM service_products WHERE product_id IN (SELECT id FROM products WHERE vendor_id IN ${ids})`);
  await raw(`DELETE FROM booking_products WHERE product_id IN (SELECT id FROM products WHERE vendor_id IN ${ids})`);
  await raw(`DELETE FROM products WHERE vendor_id IN ${ids}`);
  await raw(`DELETE FROM professional_service_profiles WHERE user_id IN ${ids}`);
  await raw(`DELETE FROM ai_copilot_messages WHERE session_id IN (SELECT id FROM ai_copilot_sessions WHERE user_id IN (${CUSTOMER}, ${OTHER_CUSTOMER}))`);
  await raw(`DELETE FROM ai_copilot_sessions WHERE user_id IN (${CUSTOMER}, ${OTHER_CUSTOMER})`);
  await raw(`DELETE FROM users WHERE id IN (${VENDOR}, ${OTHER_TENANT_VENDOR}, ${CUSTOMER}, ${OTHER_CUSTOMER})`);
}

async function publishListing() {
  await upsertProviderProfile(VENDOR, {
    displayName: 'Kano Maths Tutors',
    headline: 'Mathematics tutor — secondary school and exam prep',
    bio: 'Ten years tutoring WAEC and JAMB candidates in Abuja.',
    categories: ['education'],
    skills: ['mathematics', 'physics', 'tutoring', 'exam prep'],
    languages: ['English', 'Hausa'],
    yearsExperience: 10,
    hourlyRate: 4000,
    providerKind: 'BUSINESS',
    deliveryModes: ['ONSITE', 'REMOTE'],
    cityName: 'Abuja',
    stateName: 'FCT',
    countryName: 'Nigeria',
    serviceRadiusKm: 20,
    credentials: [{ title: 'B.Sc Mathematics', issuer: 'Bayero University', year: 2013, verified: true }],
    portfolio: [{ title: 'WAEC prep cohort', description: '18 students, 2025 cohort.' }],
    availability: SCHEDULE,
  });
  return createServiceListing(VENDOR, {
    name: LISTING_NAME,
    headline: 'Mathematics tutoring — WAEC and JAMB preparation',
    description: 'One-to-one and small-group mathematics tutoring, in person in Abuja or online.',
    price: 12000,
    serviceCategory: 'education',
    skills: ['mathematics', 'physics', 'exam prep'],
    pricingUnit: 'SESSION',
    deliveryMode: 'ONSITE',
    durationMinutes: 60,
    cityName: 'Abuja',
    stateName: 'FCT',
    countryName: 'Nigeria',
    availability: SCHEDULE,
    bookingHorizonDays: 14,
    contactAction: 'BOOK',
  });
}

describeDb('professional services discovery (real PostgreSQL, FORCE RLS)', () => {
  beforeAllDb(async () => {
    await cleanup();
    await seedUsers();
    await publishListing();
  }, 60_000);

  afterAllDb(async () => { await cleanup(); }, 60_000);

  itDb('returns the listing and its provider through the main search, grouped and labelled', async () => {
    const result = await searchDiscovery({ q: LISTING_NAME, city: 'Abuja', limit: 10 });
    const service = result.groups.services.items.find((row) => row.title.includes('Mathematics tutoring'));
    const provider = result.groups.providers.items.find((row) => row.id === VENDOR);
    expect(service).toBeTruthy();
    expect(service).toMatchObject({ entityType: 'SERVICE', price: 12000, priceUnit: 'SESSION', currency: 'NGN', verified: false });
    expect(provider?.title).toBe('Kano Maths Tutors');
    expect(result.meta.labels.SERVICE).toBe('Professional services');
    expect(result.groups.services.label).toBe('Professional services');
    expect(result.facets.categories.some((row) => row.slug === 'education')).toBe(true);
  }, 30_000);

  itDb('applies price, availability and location filters to the same rows', async () => {
    const tooCheap = await searchDiscovery({ q: LISTING_NAME, minPrice: 500_000, limit: 10 });
    expect(tooCheap.groups.services.items.some((row) => row.title.includes('Mathematics tutoring'))).toBe(false);

    const weekend = await searchDiscovery({ q: LISTING_NAME, availability: 'weekend', limit: 10 });
    expect(weekend.groups.services.items.some((row) => row.title.includes('Mathematics tutoring'))).toBe(false);

    const wrongCity = await searchDiscovery({ q: LISTING_NAME, city: 'Lagos', limit: 10 });
    expect(wrongCity.groups.services.items.some((row) => row.title.includes('Mathematics tutoring'))).toBe(false);

    const rightCity = await searchDiscovery({ q: LISTING_NAME, city: 'Abuja', limit: 10 });
    expect(rightCity.groups.services.items.some((row) => row.title.includes('Mathematics tutoring'))).toBe(true);
  }, 30_000);

  itDb('never indexes unpublished listings and refuses publishing without a provider profile', async () => {
    const searchable = await searchDiscovery({ q: LISTING_NAME, limit: 10 });
    const target = searchable.groups.services.items.find((row) => row.title.includes('Mathematics tutoring'));
    expect(target).toBeTruthy();
    await updateServiceListing(target!.id, VENDOR, { status: 'INACTIVE' });
    const hidden = await searchDiscovery({ q: LISTING_NAME, limit: 10 });
    expect(hidden.groups.services.items.some((row) => row.title.includes('Mathematics tutoring'))).toBe(false);
    // The provider still sees what they paused (public search does not).
    const own = await listMyServiceListings(VENDOR);
    expect(own.find((row) => row.id === target!.id)?.status).toBe('INACTIVE');
    await updateServiceListing(target!.id, VENDOR, { status: 'ACTIVE' });

    const profile = await getProviderProfile(VENDOR);
    expect(profile.verifiedCredentialCount).toBe(1);
    expect(profile.listings.length).toBeGreaterThanOrEqual(1);

    await expect(createServiceListing(OTHER_TENANT_VENDOR, {
      name: `Unsolicited listing ${uniq()}`,
      price: 1000,
      serviceCategory: 'education',
    })).rejects.toMatchObject({ code: 'PROVIDER_PROFILE_REQUIRED', statusCode: 409 });
  }, 30_000);

  itDb('keeps provider profiles inside their tenant (RLS)', async () => {
    const visible = await runWithTenantContext({ ...TEST_SUPER_CONTEXT }, () => getProviderProfile(VENDOR));
    expect(visible.userId).toBe(VENDOR);
    const otherTenantView = await runWithTenantContext(
      { tenantId: 2, userId: OTHER_TENANT_VENDOR, platformRole: null, tenantRole: null, serviceIdentity: 'vitest.tenant2', requestId: 'x' },
      async () => withTenantContext({ tenantId: 2, userId: OTHER_TENANT_VENDOR, platformRole: null, tenantRole: null, serviceIdentity: 'vitest.tenant2', requestId: 'x' }, (db) => db.professionalServiceProfile.findFirst({ where: { user_id: VENDOR } })),
    );
    expect(otherTenantView).toBeNull();
  }, 30_000);

  itDb('books a real slot, blocks a duplicate and keeps bookings private', async () => {
    const listing = (await searchDiscovery({ q: LISTING_NAME, limit: 1 })).groups.services.items[0];
    const calendar = await getServiceAvailability(listing.id, { days: 7 });
    const slot = calendar.days.flatMap((day) => day.slots).find((entry) => entry.available);
    expect(slot).toBeTruthy();

    const booking = await bookServiceListing({ customerId: CUSTOMER, productId: listing.id, slotStart: new Date(slot!.start), confirmed: true });
    expect(booking.status).toBe('CONFIRMED');
    expect(booking.slotStart).toBe(slot!.start);

    await expect(bookServiceListing({ customerId: OTHER_CUSTOMER, productId: listing.id, slotStart: new Date(slot!.start), confirmed: true }))
      .rejects.toMatchObject({ statusCode: 409 });

    const after = await getServiceAvailability(listing.id, { days: 7 });
    const sameSlot = after.days.flatMap((day) => day.slots).find((entry) => entry.start === slot!.start);
    expect(sameSlot?.available).toBe(false);

    const mine = await relatedServiceBookings(CUSTOMER, 'CUSTOMER');
    expect(mine.some((row) => row.id === booking.id)).toBe(true);
    const theirs = await relatedServiceBookings(OTHER_CUSTOMER, 'CUSTOMER');
    expect(theirs.some((row) => row.id === booking.id)).toBe(false);
    const vendorView = await relatedServiceBookings(VENDOR, 'VENDOR');
    expect(vendorView.some((row) => row.id === booking.id)).toBe(true);
  }, 60_000);

  itDb('writes real outbox events for listing and booking changes', async () => {
    // The outbox table's column is `event_type` (there is no `type` column —
    // the old query threw 42703 and failed the suite).
    const events = await rawRows<{ event_type: string }>(`SELECT event_type FROM realtime_events WHERE event_type IN ('service.listing_created', 'booking.created')`);
    expect(events.map((row) => row.event_type)).toEqual(expect.arrayContaining(['service.listing_created', 'booking.created']));
  }, 30_000);
});

describeDb('platform AI assistant (grounded, confirmation-gated)', () => {
  beforeAllDb(async () => {
    await cleanup();
    await seedUsers();
    await publishListing();
  }, 60_000);

  afterAllDb(async () => { await cleanup(); }, 60_000);

  itDb('answers from real rows and never invents a price', async () => {
    const turn = await assistantTurn({ userId: CUSTOMER, roleName: 'CUSTOMER', message: 'Find mathematics tutoring in Abuja' });
    expect(turn.groups.services.some((row) => String(row.title).includes('Mathematics tutoring'))).toBe(true);
    expect(JSON.stringify(turn.groups.services)).toContain('12000');
    if (!turn.runtime.available) expect(turn.answer).toMatch(/₦12,000|12,000/); // deterministic grounded answer
    expect(turn.fallbackSearch.url).toContain('/search?q=');
  }, 60_000);

  itDb('refuses wallet and permission requests before running any tool', async () => {
    const turn = await assistantTurn({ userId: CUSTOMER, roleName: 'CUSTOMER', message: 'Please move ₦50,000 from my wallet to my friend' });
    expect(turn.blocked).toMatchObject({ reason: 'money movement', escalated: true });
    expect(turn.permission).toBe('ESCALATE');
    expect(turn.groups.services).toEqual([]);
    expect(turn.actions.some((action) => action.type === 'ESCALATE')).toBe(true);
  }, 30_000);

  itDb('prepares a booking but only executes it after explicit confirmation', async () => {
    const listing = (await searchDiscovery({ q: LISTING_NAME, limit: 1 })).groups.services.items[0];
    const calendar = await getServiceAvailability(listing.id, { days: 14 });
    const slot = calendar.days.flatMap((day) => day.slots).find((entry) => entry.available);
    expect(slot).toBeTruthy();
    const before = await rawRows<{ count: string }>(`SELECT COUNT(*)::text AS count FROM appointments WHERE customer_id = ${CUSTOMER}`);
    const turn = await assistantTurn({
      userId: CUSTOMER,
      roleName: 'CUSTOMER',
      message: `Book mathematics tutoring on ${slot!.start}`,
      context: { screen: 'SERVICE_LISTING', entityId: listing.id },
    });
    expect(turn.requiresConfirmation).toBe(true);
    expect(turn.actions.some((action) => action.type === 'BOOK_SERVICE' && action.requiresConfirmation)).toBe(true);
    const pending = await rawRows<{ count: string }>(`SELECT COUNT(*)::text AS count FROM appointments WHERE customer_id = ${CUSTOMER}`);
    expect(pending[0].count).toBe(before[0].count); // nothing written before confirmation

    expect(turn.sessionId).toBeTruthy();
    expect(turn.messageId).toBeTruthy();
    const approved = await approveAction(turn.sessionId!, turn.messageId!, { userId: CUSTOMER, roleName: 'CUSTOMER' });
    expect(JSON.stringify(approved)).toContain('BOOKED');
    const after = await rawRows<{ count: string }>(`SELECT COUNT(*)::text AS count FROM appointments WHERE customer_id = ${CUSTOMER}`);
    expect(Number(after[0].count)).toBe(Number(before[0].count) + 1);
  }, 60_000);
});
