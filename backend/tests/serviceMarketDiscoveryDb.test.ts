import { expect } from 'vitest';
import { withTenantContext } from '../src/config/database.js';
import { upsertProviderProfile, createServiceListing } from '../src/services/professionalService.service.js';
import { searchProducts } from '../src/services/search.service.js';
import { afterAllDb, beforeAllDb, describeDb, itDb, TEST_SUPER_CONTEXT, uniq } from './dbGate.js';

/** Isolated international-provider fixtures; no seeded Nigerian rows are changed. */
const UK_VENDOR = 869201;
const US_VENDOR = 869202;
const VENDORS = [UK_VENDOR, US_VENDOR] as const;
const suffix = uniq().replace(/[^0-9]/g, '').slice(-9);
let ukOnsiteId = 0;
let usOnsiteId = 0;
let usRemoteId = 0;
let nigerianOnsiteBaseline: number[] = [];
const ownedVendorIds = new Set<number>();

async function raw(sql: string) {
  await withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
    (tx as unknown as { $executeRawUnsafe: (query: string) => Promise<unknown> }).$executeRawUnsafe(sql));
}

async function rawRows<T>(sql: string): Promise<T[]> {
  return withTenantContext(TEST_SUPER_CONTEXT, (tx) =>
    (tx as unknown as { $queryRawUnsafe: (query: string) => Promise<T[]> }).$queryRawUnsafe(sql));
}

async function cleanup() {
  if (ownedVendorIds.size === 0) return;
  const ids = `(${[...ownedVendorIds].join(',')})`;
  await raw(`DELETE FROM realtime_events WHERE entity_id IN (SELECT id FROM products WHERE vendor_id IN ${ids})`);
  await raw(`DELETE FROM service_products WHERE product_id IN (SELECT id FROM products WHERE vendor_id IN ${ids})`);
  await raw(`DELETE FROM booking_products WHERE product_id IN (SELECT id FROM products WHERE vendor_id IN ${ids})`);
  await raw(`DELETE FROM products WHERE vendor_id IN ${ids}`);
  await raw(`DELETE FROM professional_service_profiles WHERE user_id IN ${ids}`);
  await raw(`DELETE FROM vendor_profiles WHERE user_id IN ${ids}`);
  await raw(`DELETE FROM users WHERE id IN ${ids}`);
}

async function searchIds(country: 'GB' | 'US' | 'NG') {
  const result = await searchProducts({ productType: 'SERVICE', department: 'services', country, limit: 100 });
  expect((result.meta as { geoFiltered?: boolean }).geoFiltered).toBe(true);
  return (result.items as Array<{ id: number }>).map((item) => item.id);
}

describeDb('Other Services international market discovery (real PostgreSQL)', () => {
  beforeAllDb(async () => {
    // Self-contained country fixtures: the suite owns its international
    // market assumptions, so NG/GB/US exist regardless of what else the
    // database has been seeded with (idempotent — ON CONFLICT on the iso2
    // key). NG is required for the geo-filtered Nigerian searches below.
    await raw(`INSERT INTO countries (iso2, iso3, name, phone_code, currency, region, subregion)
      VALUES ('NG', 'NGA', 'Nigeria', '+234', 'NGN', 'Africa', 'Western Africa'),
             ('GB', 'GBR', 'United Kingdom', '+44', 'GBP', 'Europe', 'Northern Europe'),
             ('US', 'USA', 'United States', '+1', 'USD', 'Americas', 'Northern America')
      ON CONFLICT (iso2) DO UPDATE SET updated_at = NOW()`);
    const occupied = await rawRows<{ owner: string; count: number }>(`
      SELECT 'users' AS owner, count(*)::int AS count FROM users WHERE id IN (${VENDORS.join(',')})
      UNION ALL SELECT 'vendors', count(*)::int FROM vendor_profiles WHERE user_id IN (${VENDORS.join(',')})
      UNION ALL SELECT 'services', count(*)::int FROM products WHERE vendor_id IN (${VENDORS.join(',')})`);
    const collisions = occupied.filter((row) => Number(row.count) > 0);
    if (collisions.length > 0) {
      throw new Error(`Reserved service-market fixture IDs are already in use: ${JSON.stringify(collisions)}`);
    }

    const countries = await rawRows<{ id: number; iso2: string; name: string }>(
      "SELECT id, iso2, name FROM countries WHERE iso2 IN ('GB', 'US')",
    );
    const gb = countries.find((country) => country.iso2 === 'GB');
    const us = countries.find((country) => country.iso2 === 'US');
    if (!gb || !us) throw new Error('GB and US country fixtures are required');

    for (const [id, label] of [[UK_VENDOR, 'UK'], [US_VENDOR, 'US']] as const) {
      await raw(`INSERT INTO users (id, tenant_id, email, password_hash, first_name, last_name, role_id, account_status, email_verified, updated_at)
        VALUES (${id}, 1, 'service-market-${label.toLowerCase()}-${suffix}@example.test', 'x', '${label}', 'Provider', (SELECT id FROM roles WHERE name = 'VENDOR' LIMIT 1), 'ACTIVE', true, NOW())`);
      ownedVendorIds.add(id);
      await raw(`INSERT INTO vendor_profiles (tenant_id, user_id, vendor_type, business_name, what_are_you_selling, updated_at)
        VALUES (1, ${id}, 'SERVICE', '${label} Other Services ${suffix}', 'International professional and local services', NOW())`);
    }

    await upsertProviderProfile(UK_VENDOR, {
      displayName: 'London Local Services',
      headline: 'Onsite home and property services in London',
      categories: ['home-services'],
      currency: 'GBP',
      deliveryModes: ['ONSITE'],
      countryId: gb.id,
      countryName: gb.name,
      cityName: 'London',
    });
    await upsertProviderProfile(US_VENDOR, {
      displayName: 'United States Local and Remote Services',
      headline: 'Onsite services in New York and remote consulting worldwide',
      categories: ['home-services', 'tech-digital'],
      currency: 'USD',
      deliveryModes: ['ONSITE', 'REMOTE'],
      countryId: us.id,
      countryName: us.name,
      cityName: 'New York',
    });

    const ukOnsite = await createServiceListing(UK_VENDOR, {
      name: `London furniture assembly ${suffix}`,
      description: 'Onsite furniture assembly for London customers.',
      price: 120,
      serviceCategory: 'home-services',
      deliveryMode: 'ONSITE',
      countryId: gb.id,
      countryName: gb.name,
      cityName: 'London',
    });
    const usOnsite = await createServiceListing(US_VENDOR, {
      name: `New York furniture assembly ${suffix}`,
      description: 'Onsite furniture assembly for New York customers.',
      price: 140,
      serviceCategory: 'home-services',
      deliveryMode: 'ONSITE',
      countryId: us.id,
      countryName: us.name,
      cityName: 'New York',
    });
    const usRemote = await createServiceListing(US_VENDOR, {
      name: `International software consultation ${suffix}`,
      description: 'Remote software consultation for customers in supported countries.',
      price: 150,
      serviceCategory: 'tech-digital',
      deliveryMode: 'REMOTE',
      countryId: us.id,
      countryName: us.name,
      cityName: 'New York',
    });
    ukOnsiteId = ukOnsite.id;
    usOnsiteId = usOnsite.id;
    usRemoteId = usRemote.id;
    expect(ukOnsite.currency).toBe('GBP');
    expect(usOnsite.currency).toBe('USD');
    expect(usRemote.deliveryMode).toBe('REMOTE');

    const baseline = await searchProducts({ productType: 'SERVICE', department: 'services', country: 'NG', limit: 100 });
    nigerianOnsiteBaseline = (baseline.items as Array<{ id: number; service_extension?: { delivery_mode?: string } | null }>)
      .filter((item) => item.service_extension?.delivery_mode === 'ONSITE')
      .map((item) => item.id);
  }, 90_000);

  afterAllDb(async () => { await cleanup(); }, 60_000);

  itDb('shows UK onsite and international remote services to GB visitors, not US onsite services', async () => {
    const ids = await searchIds('GB');
    expect(ids).toContain(ukOnsiteId);
    expect(ids).toContain(usRemoteId);
    expect(ids).not.toContain(usOnsiteId);
  });

  itDb('shows US onsite and remote services to US visitors, not UK onsite services', async () => {
    const ids = await searchIds('US');
    expect(ids).toContain(usOnsiteId);
    expect(ids).toContain(usRemoteId);
    expect(ids).not.toContain(ukOnsiteId);
  });

  itDb('keeps Nigerian onsite listings available and hides only mismatched onsite markets', async () => {
    const ids = await searchIds('NG');
    expect(ids).toContain(usRemoteId);
    expect(ids).not.toContain(ukOnsiteId);
    expect(ids).not.toContain(usOnsiteId);
    for (const id of nigerianOnsiteBaseline) expect(ids).toContain(id);
  });
});
