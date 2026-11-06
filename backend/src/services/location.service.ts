import { withTenantId, withTenantContext, withFreshTenantContext, getServiceContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { PrismaClient, Prisma } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { createError } from '../middleware/errorHandler.js';
import { authIdentityContext } from './auth.service.js';
import { isProductVisible, isServiceMarketVisible, resolveRegionPrice, type DisplayRule, type CustomerLocation, type RegionPrice } from './locationEngine.js';

const prisma = new PrismaClient(prismaClientOptions());


// ------------------------------------------------------------------
// Module 14 — product-location read posture.
// Product display rules, region pricing, and effective prices are
// PRODUCT-owned rows read from PUBLIC surfaces (product page, feed,
// search, checkout) across the whole mall. Post-FORCE, unscoped base
// reads would return zero rows. These reads run under the explicit
// SUPER_ADMIN context (constructed directly — the ambient request
// context always wins inside getServiceContext). Geo reference tables
// (countries/states/cities) are platform-global and stay unwrapped.
// ------------------------------------------------------------------
export function locationPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'location.public',
    requestId: undefined,
  };
}

export async function listCountries(opts: { enabledForDisplay?: boolean } = {}) {
  return prisma.country.findMany({ where: { is_active: true, ...(opts.enabledForDisplay ? { enabled_for_display: true } : {}) }, orderBy: { name: 'asc' } });
}
export async function listStates(countryId: number) {
  return prisma.state.findMany({ where: { country_id: countryId, is_active: true }, orderBy: { name: 'asc' } });
}
export async function listCities(stateId: number) {
  return prisma.city.findMany({ where: { state_id: stateId, is_active: true }, orderBy: { name: 'asc' } });
}
export async function findStateByName(countryId: number, name: string) {
  return prisma.state.findFirst({ where: { country_id: countryId, is_active: true, OR: [{ code: name.toUpperCase() }, { name: { contains: name, mode: 'insensitive' as const } }] } });
}
export async function findCityByName(stateId: number, name: string) {
  return prisma.city.findFirst({ where: { state_id: stateId, is_active: true, name: { contains: name, mode: 'insensitive' as const } } });
}
/**
 * Reverse geocoding (Christmas homepage §5 "Use current location").
 *
 * Resolves browser coordinates to the NEAREST city already in the WMPC
 * location database using the haversine great-circle distance — no external
 * geocoding provider, no new credentials, and it reuses the same
 * country/state/city rows that drive delivery, vendors and region pricing.
 *
 * A provider adapter can later refine this (see `reverseGeocodeProvider`
 * seam below); the DB path is the always-available default.
 */
export function haversineKm(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const R = 6371; // mean earth radius (km)
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(bLat - aLat);
  const dLng = toRad(bLng - aLng);
  const lat1 = toRad(aLat);
  const lat2 = toRad(bLat);
  const h = Math.sin(dLat / 2) ** 2 + Math.sin(dLng / 2) ** 2 * Math.cos(lat1) * Math.cos(lat2);
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

export async function reverseGeocode(lat: number, lng: number, opts: { maxKm?: number } = {}) {
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
    throw createError(400, 'INVALID_COORDINATES', 'Latitude/longitude are out of range');
  }
  const maxKm = opts.maxKm ?? 250;

  // Bounding-box prefilter so we never scan the whole city table: 1 degree of
  // latitude is ~111 km, longitude shrinks by cos(lat).
  const latDelta = maxKm / 111;
  const lngDelta = maxKm / Math.max(1, 111 * Math.cos((lat * Math.PI) / 180));

  const candidates = await prisma.city.findMany({
    where: {
      is_active: true,
      lat: { not: null, gte: lat - latDelta, lte: lat + latDelta },
      lng: { not: null, gte: lng - lngDelta, lte: lng + lngDelta },
    },
    include: {
      state: { select: { id: true, name: true, code: true } },
      country: { select: { id: true, name: true, iso2: true, currency: true } },
    },
    take: 500,
  });

  type Candidate = (typeof candidates)[number];
  let nearest: { city: Candidate; distanceKm: number } | null = null;
  for (const city of candidates) {
    if (city.lat == null || city.lng == null) continue;
    const distanceKm = haversineKm(lat, lng, Number(city.lat), Number(city.lng));
    if (!nearest || distanceKm < nearest.distanceKm) nearest = { city, distanceKm };
  }

  if (!nearest) {
    // Outside every known city radius — a documented unknown, not an error.
    return { matched: false as const, city: null, state: null, country: null, distanceKm: null };
  }

  return {
    matched: true as const,
    city: { id: nearest.city.id, name: nearest.city.name },
    state: nearest.city.state,
    country: nearest.city.country,
    distanceKm: Math.round(nearest.distanceKm * 10) / 10,
  };
}

export async function searchLocations(q: string, limit = 20) {
  const term = q.trim();
  if (!term) return { countries: [], states: [], cities: [] };
  const [countries, states, cities] = await Promise.all([
    prisma.country.findMany({ where: { name: { contains: term, mode: 'insensitive' as const } }, take: limit }),
    prisma.state.findMany({ where: { name: { contains: term, mode: 'insensitive' as const } }, include: { country: { select: { iso2: true, name: true } } }, take: limit }),
    prisma.city.findMany({ where: { name: { contains: term, mode: 'insensitive' as const } }, include: { country: { select: { iso2: true, name: true } }, state: { select: { name: true } } }, take: limit }),
  ]);
  return { countries, states, cities };
}

export async function getProductDisplayRules(productId: number): Promise<DisplayRule[]> {
  // Module 14 — cross-tenant product-location read.
  return withTenantContext(locationPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    const rows = await prisma.productDisplayLocation.findMany({ where: { product_id: productId } });
    return rows.map((r) => ({ countryId: r.country_id, stateId: r.state_id, cityId: r.city_id, ruleType: r.rule_type, isWorldwide: r.is_worldwide }));
  });
}
export async function setProductDisplayLocations(vendorId: number, productId: number, input: { worldwide?: boolean; rules?: Array<{ countryId: number; stateId?: number | null; cityId?: number | null; ruleType: 'INCLUDE' | 'EXCLUDE' }> }) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('location.service'), async (dbtx) => {
  const prisma = dbtx;

  await assertOwnsProduct(vendorId, productId);
  await prisma.productDisplayLocation.deleteMany({ where: { product_id: productId } });
  if (input.worldwide) return prisma.productDisplayLocation.create({ data: withTenantId({ product_id: productId, country_id: 0, is_worldwide: true, created_by: vendorId }) });
  const rules = input.rules ?? [];
  if (rules.length === 0) return { cleared: true };
  // product_display_locations carries a tenant_isolation RLS policy whose
  // WITH CHECK compares tenant_id against the withTenantContext GUC — rows
  // must be stamped (like the worldwide create above) or multi-rule saves 500.
  return prisma.productDisplayLocation.createMany({ data: rules.map((r) => withTenantId({ product_id: productId, country_id: r.countryId, state_id: r.stateId ?? null, city_id: r.cityId ?? null, rule_type: r.ruleType, created_by: vendorId })) });
  });}
export async function setProductShippingLocations(vendorId: number, productId: number, input: { worldwide?: boolean; rules?: Array<{ countryId: number; stateId?: number | null; cityId?: number | null; ruleType: 'INCLUDE' | 'EXCLUDE'; shippingRate?: number; deliveryDaysMin?: number; deliveryDaysMax?: number }> }) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('location.service'), async (dbtx) => {
  const prisma = dbtx;

  await assertOwnsProduct(vendorId, productId);
  await prisma.productShippingLocation.deleteMany({ where: { product_id: productId } });
  if (input.worldwide) return prisma.productShippingLocation.create({ data: withTenantId({ product_id: productId, country_id: 0, is_worldwide: true, created_by: vendorId }) });
  const rules = input.rules ?? [];
  if (rules.length === 0) return { cleared: true };
  // product_shipping_locations: same tenant_isolation WITH CHECK — stamp rows.
  return prisma.productShippingLocation.createMany({ data: rules.map((r) => withTenantId({ product_id: productId, country_id: r.countryId, state_id: r.stateId ?? null, city_id: r.cityId ?? null, rule_type: r.ruleType, shipping_rate: r.shippingRate ?? null, delivery_days_min: r.deliveryDaysMin ?? null, delivery_days_max: r.deliveryDaysMax ?? null, created_by: vendorId })) as never });
  });}

// ------------------------------------------------------------------
// Vendor location defaults are the vendor's OWN row. They previously ran
// under the ambient service context: for a header-less vendor the tenant
// GUC was NULL, so the lazy create in getVendorDefaults stamped a NULL
// tenant_id and violated RLS — GET /locations/defaults returned 500 and
// the vendor location dashboard could never load (verified on a live
// embedded-PG staging stack). Resolve the vendor's tenant from the user
// row and run under it (record-derived posture, cf. wallet/orders).
// ------------------------------------------------------------------
export function locationVendorContext(tenantId: number | null): RequestContext {
  return {
    tenantId,
    userId: null,
    platformRole: tenantId === null ? 'SUPER_ADMIN' : null,
    tenantRole: null,
    serviceIdentity: 'location.vendor',
    requestId: undefined,
  };
}

export async function resolveLocationVendorTenant(userId: number): Promise<number | null> {
  const u = await withFreshTenantContext(authIdentityContext(), async (dbtx) =>
    dbtx.user.findUnique({ where: { id: userId }, select: { tenant_id: true } }),
  );
  return u?.tenant_id ?? null;
}

export async function getVendorDefaults(vendorId: number) {
  const tenantId = await resolveLocationVendorTenant(vendorId);
  return withTenantContext(locationVendorContext(tenantId), async (dbtx) => {
  const prisma = dbtx;

  let row = await prisma.vendorDefaultLocation.findUnique({ where: { vendor_id: vendorId } });
  if (!row) row = await prisma.vendorDefaultLocation.create({ data: withTenantId({ vendor_id: vendorId }) });
  return row;
  });}
export async function updateVendorDefaults(vendorId: number, data: Partial<Prisma.VendorDefaultLocationUpdateInput>) {
  const tenantId = await resolveLocationVendorTenant(vendorId);
  return withTenantContext(locationVendorContext(tenantId), async (dbtx) => {
  const prisma = dbtx;

  await prisma.vendorDefaultLocation.upsert({ where: { vendor_id: vendorId }, update: data, create: withTenantId({ vendor_id: vendorId, ...data }) as never });
  return getVendorDefaults(vendorId);
  });}
export async function setRegionPricing(vendorId: number, productId: number, input: { countryId: number; stateId?: number; cityId?: number; price: number; comparePrice?: number; currencyCode?: string; validUntil?: Date }) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('location.service'), async (dbtx) => {
  const prisma = dbtx;

  await assertOwnsProduct(vendorId, productId);
  return prisma.productRegionPricing.create({ data: withTenantId({ product_id: productId, country_id: input.countryId, state_id: input.stateId, city_id: input.cityId, price: input.price, compare_price: input.comparePrice, currency_code: input.currencyCode ?? 'NGN', valid_until: input.validUntil }) });
  });}
export async function getRegionPricing(productId: number) {
  // Module 14 — cross-tenant product-location read.
  return withTenantContext(locationPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.productRegionPricing.findMany({ where: { product_id: productId }, orderBy: { created_at: 'desc' } });
  });
}
export function locationModuleReady(countryCount: number, locationFlagCount: number): boolean {
  return countryCount >= 1 && locationFlagCount >= 4;
}
export async function effectivePrice(productId: number, customer: CustomerLocation | null) {
  // Module 14 — cross-tenant product price read (public checkout/page).
  return withTenantContext(locationPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    const base = await prisma.product.findUnique({ where: { id: productId }, select: { price: true } });
    if (!base) throw createError(404, 'NOT_FOUND', 'Product not found');
    if (!customer || customer.countryId == null) return Number(base.price);
    const rows = await prisma.productRegionPricing.findMany({ where: { product_id: productId, is_active: true } });
    const region = resolveRegionPrice(rows.map((r) => ({ countryId: r.country_id, stateId: r.state_id, cityId: r.city_id, price: Number(r.price), isActive: r.is_active, validUntil: r.valid_until, createdAt: r.created_at })) as RegionPrice[], customer);
    return region ?? Number(base.price);
  });
}
export async function enrichWithRegionPricing<T extends { id: number; price: unknown }>(products: T[], customer: CustomerLocation | null | undefined): Promise<Array<T & { region_price: number | null }>> {
  if (!customer || customer.countryId == null || products.length === 0) return products.map((p) => ({ ...p, region_price: null }));
  // Module 14 — cross-tenant region-pricing enrichment (feed/search pools).
  return withTenantContext(locationPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    const ids = products.map((p) => p.id);
    const rows = await prisma.productRegionPricing.findMany({ where: { product_id: { in: ids }, is_active: true } });
    const byProduct = new Map<number, RegionPrice[]>();
    for (const r of rows) { const arr = byProduct.get(r.product_id) ?? []; arr.push({ countryId: r.country_id, stateId: r.state_id, cityId: r.city_id, price: Number(r.price), isActive: r.is_active, validUntil: r.valid_until, createdAt: r.created_at }); byProduct.set(r.product_id, arr); }
    return products.map((p) => { const pricings = byProduct.get(p.id) ?? []; if (pricings.length === 0) return { ...p, region_price: null }; return { ...p, region_price: resolveRegionPrice(pricings, customer) }; });
  });
}
export async function adminUpsertCountry(input: { iso2: string; iso3: string; name: string; phoneCode?: string; currency?: string; region?: string; enabledForDisplay?: boolean; enabledForShipping?: boolean }) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('location.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.country.upsert({ where: { iso2: input.iso2.toUpperCase() }, update: { iso3: input.iso3, name: input.name, phone_code: input.phoneCode, currency: input.currency, region: input.region, enabled_for_display: input.enabledForDisplay ?? true, enabled_for_shipping: input.enabledForShipping ?? true }, create: { iso2: input.iso2.toUpperCase(), iso3: input.iso3.toUpperCase(), name: input.name, phone_code: input.phoneCode, currency: input.currency, region: input.region, enabled_for_display: input.enabledForDisplay ?? true, enabled_for_shipping: input.enabledForShipping ?? true } });
  });}
export async function adminToggleCountry(iso2: string, field: 'display' | 'shipping', enabled: boolean) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('location.service'), async (dbtx) => {
  const prisma = dbtx;

  const country = await prisma.country.findUnique({ where: { iso2: iso2.toUpperCase() } });
  if (!country) throw createError(404, 'NOT_FOUND', 'Country not found');
  return prisma.country.update({ where: { id: country.id }, data: field === 'display' ? { enabled_for_display: enabled } : { enabled_for_shipping: enabled } });
  });}
export async function locationAnalytics() {
  const [totalCountries, enabledDisplay, enabledShipping, [productsWithDisplayRules, productsWithShippingRules, regionPricingCount, vendorDefaultsCount]] = await Promise.all([
    prisma.country.count(),
    prisma.country.count({ where: { enabled_for_display: true } }),
    prisma.country.count({ where: { enabled_for_shipping: true } }),
    withTenantContext(locationPlatformContext(), (tx) =>
      Promise.all([
        tx.productDisplayLocation.groupBy({ by: ['product_id'], _count: true }),
        tx.productShippingLocation.groupBy({ by: ['product_id'], _count: true }),
        tx.productRegionPricing.count(),
        tx.vendorDefaultLocation.count(),
      ]),
    ),
  ]);
  return { totalCountries, enabledForDisplay: enabledDisplay, enabledForShipping: enabledShipping, productsWithDisplayRules: productsWithDisplayRules.length, productsWithShippingRules: productsWithShippingRules.length, regionPricingCount, vendorDefaultsCount };
}
export async function filterByLocation(productIds: number[], customer: CustomerLocation | null): Promise<number[]> {
  if (!customer || customer.countryId == null) return productIds;
  if (productIds.length === 0) return [];
  // Module 14 posture (see locationPlatformContext): display rules are
  // PRODUCT-owned rows read from PUBLIC mall surfaces (feed/search/checkout)
  // across every tenant. Post-FORCE, an unscoped base-client read returns
  // ZERO rows — which silently turned every rule into the worldwide default
  // (location filtering was a no-op). Run the read under the explicit
  // platform context; when called inside an existing platform tx the outer
  // tx is reused (ALS-scoped), so no nested transaction is opened.
  return withTenantContext(locationPlatformContext(), async (dbtx) => {
  const prisma = dbtx;
  const [displayRules, vendorDefaults] = await Promise.all([prisma.productDisplayLocation.findMany({ where: { product_id: { in: productIds } } }), prisma.vendorDefaultLocation.findMany()]);
  const rulesByProduct = new Map<number, DisplayRule[]>();
  for (const r of displayRules) { const arr = rulesByProduct.get(r.product_id) ?? []; arr.push({ countryId: r.country_id, stateId: r.state_id, cityId: r.city_id, ruleType: r.rule_type, isWorldwide: r.is_worldwide }); rulesByProduct.set(r.product_id, arr); }
  const defaultByVendor = new Map<number, any>();
  for (const d of vendorDefaults) defaultByVendor.set(d.vendor_id, d);
  const [products, country] = await Promise.all([
    prisma.product.findMany({
      where: { id: { in: productIds } },
      select: {
        id: true,
        vendor_id: true,
        service_extension: { select: { country_id: true, country_name: true, delivery_mode: true } },
      },
    }),
    prisma.country.findUnique({ where: { id: customer.countryId! }, select: { name: true, iso2: true } }),
  ]);
  const productById = new Map(products.map((product) => [product.id, product]));
  const serviceCustomer = { ...customer, countryName: country?.name ?? null, countryCode: country?.iso2 ?? null };
  return productIds.filter((id) => {
    const product = productById.get(id);
    const rules = rulesByProduct.get(id) ?? [];
    const def = defaultByVendor.get(product?.vendor_id ?? -1) ?? null;
    if (!isProductVisible(rules, def ? toVendorDefault(def) : null, customer)) return false;
    const service = product?.service_extension;
    return isServiceMarketVisible(service ? {
      countryId: service.country_id,
      countryName: service.country_name,
      deliveryMode: service.delivery_mode,
    } : null, serviceCustomer);
  });
  });}
function toVendorDefault(d: any) { return { displayWorldwide: d.display_worldwide, displayCountries: d.display_countries as number[], displayStates: d.display_states as number[], displayCities: d.display_cities as number[], displayRuleType: d.display_rule_type as 'INCLUDE' | 'EXCLUDE' }; }
async function assertOwnsProduct(vendorId: number, productId: number) {
  const product = await withTenantContext(locationPlatformContext(), (tx) =>
    tx.product.findFirst({ where: { id: productId, vendor_id: vendorId } }),
  );
  if (!product) throw createError(403, 'FORBIDDEN', 'You do not own this product');
}

// ---- Session 12 Steps 113–125 completion: bulk apply, temporary vendor location override, CSV import ----

export interface TemporaryVendorLocationOverride {
  vendorId: number;
  countryIds: number[];
  stateIds?: number[];
  cityIds?: number[];
  ruleType: 'INCLUDE' | 'EXCLUDE';
  expiresAt: Date;
}

const temporaryVendorOverrides = new Map<number, TemporaryVendorLocationOverride>();

/** Set or replace a temporary vendor location override with automatic expiry (Step 120). */
export function setTemporaryVendorLocationOverride(override: TemporaryVendorLocationOverride): TemporaryVendorLocationOverride {
  if (!(override.expiresAt instanceof Date) || override.expiresAt.getTime() <= Date.now()) {
    throw createError(400, 'INVALID_OVERRIDE_EXPIRY', 'Temporary location override expiry must be in the future');
  }
  temporaryVendorOverrides.set(override.vendorId, override);
  return override;
}

/** Resolve active temporary vendor location override if not expired; auto-evicts expired entries. */
export function getActiveVendorLocationOverride(vendorId: number, now = new Date()): TemporaryVendorLocationOverride | null {
  const entry = temporaryVendorOverrides.get(vendorId);
  if (!entry) return null;
  if (entry.expiresAt.getTime() <= now.getTime()) {
    temporaryVendorOverrides.delete(vendorId);
    return null;
  }
  return entry;
}

/** Parse and normalize CSV rows (`countryIso2,stateCode,stateName,cityName,lat,lng`) for admin location import/merge (Step 122). */
export function parseLocationImportCsv(csvText: string): Array<{
  countryIso2: string;
  stateCode: string;
  stateName: string;
  cityName?: string;
  lat?: number;
  lng?: number;
}> {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !l.startsWith('#'));
  const results: Array<{ countryIso2: string; stateCode: string; stateName: string; cityName?: string; lat?: number; lng?: number }> = [];
  for (let i = 0; i < lines.length; i++) {
    const cols = lines[i].split(',').map((c) => c.trim());
    if (i === 0 && cols[0].toLowerCase().includes('country')) continue;
    const [countryIso2, stateCode, stateName, cityName, latRaw, lngRaw] = cols;
    if (!countryIso2 || !stateCode || !stateName) continue;
    const lat = latRaw ? Number(latRaw) : undefined;
    const lng = lngRaw ? Number(lngRaw) : undefined;
    results.push({
      countryIso2: countryIso2.toUpperCase(),
      stateCode: stateCode.toUpperCase(),
      stateName,
      ...(cityName ? { cityName } : {}),
      ...(Number.isFinite(lat) ? { lat } : {}),
      ...(Number.isFinite(lng) ? { lng } : {}),
    });
  }
  return results;
}

/** Bulk-apply display and/or shipping location rules across multiple vendor products (Step 119). */
export async function bulkApplyProductLocations(
  vendorId: number,
  productIds: number[],
  input: {
    display?: Parameters<typeof setProductDisplayLocations>[2];
    shipping?: Parameters<typeof setProductShippingLocations>[2];
  },
) {
  const uniqueIds = Array.from(new Set(productIds.filter((id) => Number.isInteger(id) && id > 0)));
  if (uniqueIds.length === 0) throw createError(400, 'EMPTY_PRODUCTS', 'At least one productId is required');
  for (const productId of uniqueIds) {
    if (input.display) await setProductDisplayLocations(vendorId, productId, input.display);
    if (input.shipping) await setProductShippingLocations(vendorId, productId, input.shipping);
  }
  return { updatedProducts: uniqueIds.length, productIds: uniqueIds };
}

/** Admin upsert state and optional city rows from parsed CSV or direct payload (Steps 121–122). */
export async function adminImportLocationsCsv(csvText: string) {
  const rows = parseLocationImportCsv(csvText);
  let statesUpserted = 0;
  let citiesUpserted = 0;
  for (const row of rows) {
    const country = await prisma.country.findUnique({ where: { iso2: row.countryIso2 } });
    if (!country) continue;
    const state = await prisma.state.upsert({
      where: { country_id_code: { country_id: country.id, code: row.stateCode } },
      update: { name: row.stateName, is_active: true },
      create: { country_id: country.id, code: row.stateCode, name: row.stateName, is_active: true },
    });
    statesUpserted++;
    if (row.cityName) {
      const existingCity = await prisma.city.findFirst({ where: { state_id: state.id, name: row.cityName } });
      if (existingCity) {
        await prisma.city.update({
          where: { id: existingCity.id },
          data: { is_active: true, ...(row.lat !== undefined ? { lat: row.lat } : {}), ...(row.lng !== undefined ? { lng: row.lng } : {}) },
        });
      } else {
        await prisma.city.create({
          data: { country_id: country.id, state_id: state.id, name: row.cityName, is_active: true, lat: row.lat ?? null, lng: row.lng ?? null },
        });
      }
      citiesUpserted++;
    }
  }
  return { parsedRows: rows.length, statesUpserted, citiesUpserted };
}
