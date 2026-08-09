import { PrismaClient, Prisma } from '@prisma/client';
import { createError } from '../middleware/errorHandler.js';
import { isProductVisible, resolveRegionPrice, type DisplayRule, type CustomerLocation, type RegionPrice } from './locationEngine.js';

const prisma = new PrismaClient();

// ============================================================
// Session 10 — Location service (Steps 113–120)
// Hierarchical reads (countries/states/cities), vendor display/shipping
// location CRUD + defaults, region pricing, admin CRUD, analytics, and the
// geo-filter applied to storefront feed + recommendations.
// ============================================================

// ---- Hierarchical reads (public) ----

export async function listCountries(opts: { enabledForDisplay?: boolean } = {}) {
  return prisma.country.findMany({
    where: { is_active: true, ...(opts.enabledForDisplay ? { enabled_for_display: true } : {}) },
    orderBy: { name: 'asc' },
  });
}

export async function listStates(countryId: number) {
  return prisma.state.findMany({ where: { country_id: countryId, is_active: true }, orderBy: { name: 'asc' } });
}

export async function listCities(stateId: number) {
  return prisma.city.findMany({ where: { state_id: stateId, is_active: true }, orderBy: { name: 'asc' } });
}

export async function searchLocations(q: string, limit = 20) {
  const term = q.trim();
  if (!term) return { countries: [], states: [], cities: [] };
  const [countries, states, cities] = await Promise.all([
    prisma.country.findMany({ where: { name: { contains: term, mode: 'insensitive' } }, take: limit }),
    prisma.state.findMany({ where: { name: { contains: term, mode: 'insensitive' } }, include: { country: { select: { iso2: true, name: true } } }, take: limit }),
    prisma.city.findMany({ where: { name: { contains: term, mode: 'insensitive' } }, include: { country: { select: { iso2: true, name: true } }, state: { select: { name: true } } }, take: limit }),
  ]);
  return { countries, states, cities };
}

// ---- Vendor product display/shipping locations ----

export async function getProductDisplayRules(productId: number): Promise<DisplayRule[]> {
  const rows = await prisma.productDisplayLocation.findMany({ where: { product_id: productId } });
  return rows.map((r) => ({ countryId: r.country_id, stateId: r.state_id, cityId: r.city_id, ruleType: r.rule_type, isWorldwide: r.is_worldwide }));
}

export async function setProductDisplayLocations(
  vendorId: number,
  productId: number,
  input: { worldwide?: boolean; rules?: Array<{ countryId: number; stateId?: number | null; cityId?: number | null; ruleType: 'INCLUDE' | 'EXCLUDE' }> }
) {
  await assertOwnsProduct(vendorId, productId);
  await prisma.productDisplayLocation.deleteMany({ where: { product_id: productId } });
  if (input.worldwide) {
    return prisma.productDisplayLocation.create({ data: { product_id: productId, country_id: 0, is_worldwide: true, created_by: vendorId } });
  }
  const rules = input.rules ?? [];
  if (rules.length === 0) return { cleared: true };
  return prisma.productDisplayLocation.createMany({
    data: rules.map((r) => ({ product_id: productId, country_id: r.countryId, state_id: r.stateId ?? null, city_id: r.cityId ?? null, rule_type: r.ruleType, created_by: vendorId })),
  });
}

export async function setProductShippingLocations(
  vendorId: number,
  productId: number,
  input: { worldwide?: boolean; rules?: Array<{ countryId: number; stateId?: number | null; cityId?: number | null; ruleType: 'INCLUDE' | 'EXCLUDE'; shippingRate?: number; deliveryDaysMin?: number; deliveryDaysMax?: number }> }
) {
  await assertOwnsProduct(vendorId, productId);
  await prisma.productShippingLocation.deleteMany({ where: { product_id: productId } });
  if (input.worldwide) {
    return prisma.productShippingLocation.create({ data: { product_id: productId, country_id: 0, is_worldwide: true, created_by: vendorId } });
  }
  const rules = input.rules ?? [];
  if (rules.length === 0) return { cleared: true };
  return prisma.productShippingLocation.createMany({
    data: rules.map((r) => ({
      product_id: productId, country_id: r.countryId, state_id: r.stateId ?? null, city_id: r.cityId ?? null, rule_type: r.ruleType,
      shipping_rate: r.shippingRate ?? null, delivery_days_min: r.deliveryDaysMin ?? null, delivery_days_max: r.deliveryDaysMax ?? null, created_by: vendorId,
    })) as never,
  });
}

// ---- Vendor defaults ----

export async function getVendorDefaults(vendorId: number) {
  let row = await prisma.vendorDefaultLocation.findUnique({ where: { vendor_id: vendorId } });
  if (!row) row = await prisma.vendorDefaultLocation.create({ data: { vendor_id: vendorId } });
  return row;
}

export async function updateVendorDefaults(vendorId: number, data: Partial<Prisma.VendorDefaultLocationUpdateInput>) {
  await prisma.vendorDefaultLocation.upsert({
    where: { vendor_id: vendorId },
    update: data,
    create: { vendor_id: vendorId, ...data } as never,
  });
  return getVendorDefaults(vendorId);
}

// ---- Region pricing ----

export async function setRegionPricing(vendorId: number, productId: number, input: { countryId: number; stateId?: number; cityId?: number; price: number; comparePrice?: number; currencyCode?: string; validUntil?: Date }) {
  await assertOwnsProduct(vendorId, productId);
  return prisma.productRegionPricing.create({
    data: {
      product_id: productId, country_id: input.countryId, state_id: input.stateId, city_id: input.cityId,
      price: input.price, compare_price: input.comparePrice, currency_code: input.currencyCode ?? 'NGN', valid_until: input.validUntil,
    },
  });
}

export async function getRegionPricing(productId: number) {
  return prisma.productRegionPricing.findMany({ where: { product_id: productId }, orderBy: { created_at: 'desc' } });
}

/**
 * Session 12 — Step 125 readiness gate (pure, unit-tested): the location
 * module is production-ready when the hierarchy is seeded (>=1 country) and
 * the four migration feature flags (location_control_v1 / geo_filtering_v1 /
 * geo_ip_detection_v1 / region_pricing_v1) are present so rollback is
 * possible. Zone-rate count is informational, not a gate (0 = vendors simply
 * haven't configured rates).
 */
export function locationModuleReady(countryCount: number, locationFlagCount: number): boolean {
  return countryCount >= 1 && locationFlagCount >= 4;
}

/** Resolve the effective price for a product at a location (region price or base). */
export async function effectivePrice(productId: number, customer: CustomerLocation | null) {
  const base = await prisma.product.findUnique({ where: { id: productId }, select: { price: true } });
  if (!base) throw createError(404, 'NOT_FOUND', 'Product not found');
  if (!customer || customer.countryId == null) return Number(base.price);
  const rows = await prisma.productRegionPricing.findMany({ where: { product_id: productId, is_active: true } });
  const region = resolveRegionPrice(rows.map((r) => ({ countryId: r.country_id, stateId: r.state_id, cityId: r.city_id, price: Number(r.price), isActive: r.is_active, validUntil: r.valid_until, createdAt: r.created_at })) as RegionPrice[], customer);
  return region ?? Number(base.price);
}

/**
 * Session 11 — surface region pricing on product payloads ("location-based
 * pricing display", Mega Prompt). Additive: attaches a `region_price` field
 * (effective region price at the customer's location, or null when no region
 * price applies / location unknown) to each product in a batch. The base
 * `price` is preserved untouched — the same additive pattern as Session 6's
 * flash `display_price`. One batched query per call.
 */
export async function enrichWithRegionPricing<T extends { id: number; price: unknown }>(
  products: T[],
  customer: CustomerLocation | null | undefined
): Promise<Array<T & { region_price: number | null }>> {
  if (!customer || customer.countryId == null || products.length === 0) {
    return products.map((p) => ({ ...p, region_price: null }));
  }
  const ids = products.map((p) => p.id);
  const rows = await prisma.productRegionPricing.findMany({
    where: { product_id: { in: ids }, is_active: true },
  });
  const byProduct = new Map<number, RegionPrice[]>();
  for (const r of rows) {
    const arr = byProduct.get(r.product_id) ?? [];
    arr.push({ countryId: r.country_id, stateId: r.state_id, cityId: r.city_id, price: Number(r.price), isActive: r.is_active, validUntil: r.valid_until, createdAt: r.created_at });
    byProduct.set(r.product_id, arr);
  }
  return products.map((p) => {
    const pricings = byProduct.get(p.id) ?? [];
    if (pricings.length === 0) return { ...p, region_price: null };
    const resolved = resolveRegionPrice(pricings, customer);
    return { ...p, region_price: resolved };
  });
}

// ---- Admin CRUD ----

export async function adminUpsertCountry(input: { iso2: string; iso3: string; name: string; phoneCode?: string; currency?: string; region?: string; enabledForDisplay?: boolean; enabledForShipping?: boolean }) {
  return prisma.country.upsert({
    where: { iso2: input.iso2.toUpperCase() },
    update: { iso3: input.iso3, name: input.name, phone_code: input.phoneCode, currency: input.currency, region: input.region, enabled_for_display: input.enabledForDisplay ?? true, enabled_for_shipping: input.enabledForShipping ?? true },
    create: { iso2: input.iso2.toUpperCase(), iso3: input.iso3.toUpperCase(), name: input.name, phone_code: input.phoneCode, currency: input.currency, region: input.region, enabled_for_display: input.enabledForDisplay ?? true, enabled_for_shipping: input.enabledForShipping ?? true },
  });
}

export async function adminToggleCountry(iso2: string, field: 'display' | 'shipping', enabled: boolean) {
  const country = await prisma.country.findUnique({ where: { iso2: iso2.toUpperCase() } });
  if (!country) throw createError(404, 'NOT_FOUND', 'Country not found');
  return prisma.country.update({ where: { id: country.id }, data: field === 'display' ? { enabled_for_display: enabled } : { enabled_for_shipping: enabled } });
}

// ---- Analytics ----

export async function locationAnalytics() {
  const [totalCountries, enabledDisplay, enabledShipping, productsWithDisplayRules, productsWithShippingRules, regionPricingCount, vendorDefaultsCount] = await Promise.all([
    prisma.country.count(),
    prisma.country.count({ where: { enabled_for_display: true } }),
    prisma.country.count({ where: { enabled_for_shipping: true } }),
    prisma.productDisplayLocation.groupBy({ by: ['product_id'], _count: true }),
    prisma.productShippingLocation.groupBy({ by: ['product_id'], _count: true }),
    prisma.productRegionPricing.count(),
    prisma.vendorDefaultLocation.count(),
  ]);
  return {
    totalCountries,
    enabledForDisplay: enabledDisplay,
    enabledForShipping: enabledShipping,
    productsWithDisplayRules: productsWithDisplayRules.length,
    productsWithShippingRules: productsWithShippingRules.length,
    regionPricingCount,
    vendorDefaultsCount,
  };
}

// ---- Geo-filter application (used by storefront feed + recommendations) ----

/**
 * Filter a list of products by visibility for a customer location.
 * Loads each product's display rules + vendor defaults in bulk. Pure post-filter
 * (DB-level pushdown is the production target via ES nested mappings).
 */
export async function filterByLocation(productIds: number[], customer: CustomerLocation | null): Promise<number[]> {
  if (!customer || customer.countryId == null) return productIds; // no filtering when unknown
  if (productIds.length === 0) return [];

  const [displayRules, vendorDefaults] = await Promise.all([
    prisma.productDisplayLocation.findMany({ where: { product_id: { in: productIds } } }),
    prisma.vendorDefaultLocation.findMany(),
  ]);

  const rulesByProduct = new Map<number, DisplayRule[]>();
  for (const r of displayRules) {
    const arr = rulesByProduct.get(r.product_id) ?? [];
    arr.push({ countryId: r.country_id, stateId: r.state_id, cityId: r.city_id, ruleType: r.rule_type, isWorldwide: r.is_worldwide });
    rulesByProduct.set(r.product_id, arr);
  }
  const defaultByVendor = new Map<number, any>();
  for (const d of vendorDefaults) defaultByVendor.set(d.vendor_id, d);

  // Resolve vendor id per product (lightweight query).
  const products = await prisma.product.findMany({ where: { id: { in: productIds } }, select: { id: true, vendor_id: true } });
  const vendorByProduct = new Map<number, number>();
  for (const p of products) vendorByProduct.set(p.id, p.vendor_id);

  return productIds.filter((id) => {
    const rules = rulesByProduct.get(id) ?? [];
    const def = defaultByVendor.get(vendorByProduct.get(id) ?? -1) ?? null;
    return isProductVisible(rules, def ? toVendorDefault(def) : null, customer);
  });
}

function toVendorDefault(d: any) {
  return {
    displayWorldwide: d.display_worldwide,
    displayCountries: d.display_countries as number[],
    displayStates: d.display_states as number[],
    displayCities: d.display_cities as number[],
    displayRuleType: d.display_rule_type as 'INCLUDE' | 'EXCLUDE',
  };
}

async function assertOwnsProduct(vendorId: number, productId: number) {
  const p = await prisma.product.findUnique({ where: { id: productId } });
  if (!p || p.vendor_id !== vendorId) throw createError(403, 'FORBIDDEN', 'You can only manage locations for your own products');
}
