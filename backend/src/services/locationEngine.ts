// ============================================================
// Session 10 — Location filtering engine (Steps 113–120)
// Pure functions implementing the spec's visibility matrix + region-pricing
// resolution. No DB — fully unit-tested. The service layer feeds these.
// ============================================================

export interface CustomerLocation {
  countryId?: number | null;
  stateId?: number | null;
  cityId?: number | null;
}

export interface DisplayRule {
  countryId: number;
  stateId?: number | null;
  cityId?: number | null;
  ruleType: 'INCLUDE' | 'EXCLUDE';
  isWorldwide: boolean;
}

export interface VendorDefault {
  displayWorldwide: boolean;
  displayCountries: number[];
  displayStates: number[];
  displayCities: number[];
  displayRuleType: 'INCLUDE' | 'EXCLUDE';
}

/** Does a rule's location tuple cover the customer's location? Pure. */
export function locationCovers(rule: { countryId: number; stateId?: number | null; cityId?: number | null }, customer: CustomerLocation): boolean {
  if (customer.countryId == null) return false;
  if (rule.countryId !== customer.countryId) return false;
  if (rule.stateId != null && rule.stateId !== customer.stateId) return false;
  if (rule.cityId != null && rule.cityId !== customer.cityId) return false;
  return true;
}

/** Convert a vendor default into a list of display rules (country/state/city). Pure. */
export function vendorDefaultToRules(def: VendorDefault | null): DisplayRule[] {
  if (!def) return [];
  if (def.displayWorldwide) return [{ countryId: 0, ruleType: 'INCLUDE', isWorldwide: true }];
  const rules: DisplayRule[] = [];
  for (const c of def.displayCountries) rules.push({ countryId: c, ruleType: def.displayRuleType, isWorldwide: false });
  for (const s of def.displayStates) rules.push({ countryId: 0, stateId: s, ruleType: def.displayRuleType, isWorldwide: false });
  for (const ci of def.displayCities) rules.push({ countryId: 0, cityId: ci, ruleType: def.displayRuleType, isWorldwide: false });
  return rules;
}

/**
 * Is a product visible to a customer at the given location?
 * Implements the spec's visibility matrix with resolution priority
 * (product-level rules → vendor default → worldwide fallback). Pure (unit-tested).
 */
export function isProductVisible(
  productRules: DisplayRule[],
  vendorDefault: VendorDefault | null,
  customer: CustomerLocation | null | undefined
): boolean {
  // No location data at all → worldwide default (backward compatible).
  if (productRules.length === 0 && !vendorDefault) return true;

  // Product-level rules take precedence over vendor defaults.
  const effective = productRules.length > 0 ? productRules : vendorDefaultToRules(vendorDefault);

  // Worldwide bypass.
  if (effective.some((r) => r.isWorldwide)) return true;

  // Unknown customer location → no filtering (show).
  if (!customer || customer.countryId == null) return true;

  const includes = effective.filter((r) => r.ruleType === 'INCLUDE' && !r.isWorldwide);
  const excludes = effective.filter((r) => r.ruleType === 'EXCLUDE' && !r.isWorldwide);

  if (includes.length > 0) {
    return includes.some((r) => locationCovers(r, customer));
  }
  if (excludes.length > 0) {
    return !excludes.some((r) => locationCovers(r, customer));
  }
  return true;
}

// ---- Other Services market discovery ----

export interface ServiceMarketLocation {
  countryId?: number | null;
  countryName?: string | null;
  deliveryMode?: 'REMOTE' | 'ONSITE' | 'HYBRID' | string | null;
}

export interface ServiceCustomerLocation extends CustomerLocation {
  countryName?: string | null;
  countryCode?: string | null;
}

const COUNTRY_REFERENCE_ALIASES: Record<string, string> = {
  gb: 'united kingdom',
  uk: 'united kingdom',
  'u k': 'united kingdom',
  britain: 'united kingdom',
  'great britain': 'united kingdom',
  usa: 'united states',
  'u s a': 'united states',
  us: 'united states',
  'u s': 'united states',
  'united states of america': 'united states',
  uae: 'united arab emirates',
  ng: 'nigeria',
  'ivory coast': "cote d'ivoire",
  'cabo verde': 'cape verde',
  russia: 'russian federation',
  vietnam: 'viet nam',
  'south korea': 'republic of korea',
};

/** Normalize common ISO/name variants without depending on a database row. */
export function normalizeCountryReference(value?: string | null): string {
  const normalized = (value ?? '')
    .trim()
    .toLowerCase()
    .replace(/[._-]+/g, ' ')
    .replace(/[^a-z\s']/g, '')
    .replace(/\s+/g, ' ')
    .replace(/^the\s+/, '');
  return COUNTRY_REFERENCE_ALIASES[normalized] ?? normalized;
}

/**
 * Country-aware Other Services visibility.
 *
 * Remote and hybrid services can serve an international audience and remain
 * visible in every market. Onsite services with a declared country are shown
 * only in that country. Listings with no declared service market and visitors
 * with no resolved country retain the historical, permissive behaviour.
 * Explicit international browsing simply omits the customer country upstream.
 */
export function isServiceMarketVisible(
  service: ServiceMarketLocation | null | undefined,
  customer: ServiceCustomerLocation | null | undefined,
): boolean {
  if (!service || service.deliveryMode !== 'ONSITE') return true;

  const hasServiceCountry = service.countryId != null || Boolean(service.countryName?.trim());
  if (!hasServiceCountry) return true;

  const hasCustomerCountry = customer?.countryId != null
    || Boolean(customer?.countryName?.trim())
    || Boolean(customer?.countryCode?.trim());
  if (!customer || !hasCustomerCountry) return true;

  if (service.countryId != null && customer.countryId != null) {
    return service.countryId === customer.countryId;
  }

  const serviceCountry = normalizeCountryReference(service.countryName);
  if (!serviceCountry) return false;
  return [customer.countryName, customer.countryCode]
    .map(normalizeCountryReference)
    .some((country) => Boolean(country) && country === serviceCountry);
}

// ---- Shipping-zone validation (Feature 2 — Deep Batch 2) ----
// Mirrors the display matrix for shipping: product-level shipping rules →
// vendor default shipping config → worldwide fallback. Checkout validates the
// customer address against these; unknown locations stay permissive (spec §9
// "OFF | any | unknown → no filtering" — a guard that cannot compute is a
// documented unknown, per the Session-5 addendum).

export interface ShippingRule {
  countryId: number;
  stateId?: number | null;
  cityId?: number | null;
  ruleType: 'INCLUDE' | 'EXCLUDE';
  isWorldwide: boolean;
}

export interface VendorShippingDefault {
  shippingWorldwide: boolean;
  shippingCountries: number[];
  shippingStates: number[];
  shippingCities: number[];
  shippingRuleType: 'INCLUDE' | 'EXCLUDE';
}

/** Convert a vendor default's shipping config into shipping rules. Pure. */
export function vendorShippingDefaultToRules(def: VendorShippingDefault | null): ShippingRule[] {
  if (!def) return [];
  if (def.shippingWorldwide) return [{ countryId: 0, ruleType: 'INCLUDE', isWorldwide: true }];
  const rules: ShippingRule[] = [];
  for (const c of def.shippingCountries) rules.push({ countryId: c, ruleType: def.shippingRuleType, isWorldwide: false });
  for (const s of def.shippingStates) rules.push({ countryId: 0, stateId: s, ruleType: def.shippingRuleType, isWorldwide: false });
  for (const ci of def.shippingCities) rules.push({ countryId: 0, cityId: ci, ruleType: def.shippingRuleType, isWorldwide: false });
  return rules;
}

/**
 * Is a product shippable to the customer's address? Same resolution priority
 * as display (product rules → vendor default → worldwide fallback) and the
 * same visibility matrix. Pure (unit-tested).
 */
export function isShippingAllowed(
  productRules: ShippingRule[],
  vendorDefault: VendorShippingDefault | null,
  customer: CustomerLocation | null | undefined
): boolean {
  if (productRules.length === 0 && !vendorDefault) return true;
  const effective = productRules.length > 0 ? productRules : vendorShippingDefaultToRules(vendorDefault);
  if (effective.some((r) => r.isWorldwide)) return true;
  if (!customer || customer.countryId == null) return true; // unknown address → permissive
  const includes = effective.filter((r) => r.ruleType === 'INCLUDE' && !r.isWorldwide);
  const excludes = effective.filter((r) => r.ruleType === 'EXCLUDE' && !r.isWorldwide);
  if (includes.length > 0) return includes.some((r) => locationCovers(r, customer));
  if (excludes.length > 0) return !excludes.some((r) => locationCovers(r, customer));
  return true;
}

// ---- Shipping zone rates (shipping fee resolution — Deep Batch 2) ----

export interface ZoneRate {
  countryId: number | null;
  stateId: number | null;
  baseRate: number;
  deliveryDaysMin?: number | null;
  deliveryDaysMax?: number | null;
}

/**
 * Pick the applicable shipping-zone rate for a customer location.
 * Specificity: exact country+state > country > global (countryId null);
 * ties broken by the lowest base rate. Returns null when no rate applies
 * (order keeps the previous 0 shipping fee — backward compatible). Pure.
 */
export function resolveShippingRate(
  rates: ZoneRate[],
  customer: CustomerLocation | null | undefined
): { baseRate: number; deliveryDaysMin: number | null; deliveryDaysMax: number | null } | null {
  if (!customer || customer.countryId == null || rates.length === 0) return null;
  const candidates = rates.filter((r) => r.countryId === null || r.countryId === customer.countryId);
  if (candidates.length === 0) return null;
  const inScope = candidates.filter((r) => r.stateId === null || r.stateId === customer.stateId);
  if (inScope.length === 0) return null;
  const specificity = (r: ZoneRate): number => (r.stateId != null ? 2 : r.countryId != null ? 1 : 0);
  inScope.sort((a, b) => specificity(b) - specificity(a) || a.baseRate - b.baseRate);
  const best = inScope[0];
  return { baseRate: best.baseRate, deliveryDaysMin: best.deliveryDaysMin ?? null, deliveryDaysMax: best.deliveryDaysMax ?? null };
}

// ---- Region-based pricing (most-specific-match-wins) ----

export interface RegionPrice {
  countryId: number;
  stateId?: number | null;
  cityId?: number | null;
  price: number;
  isActive: boolean;
  validUntil?: Date | null;
  createdAt: Date;
}

/**
 * Resolve the most-specific active region price for a customer location.
 * Specificity: city > state > country. Ties broken by most-recent createdAt.
 * Returns null if no active, in-window price applies. Pure (unit-tested).
 */
export function resolveRegionPrice(pricings: RegionPrice[], customer: CustomerLocation | null | undefined, now = new Date()): number | null {
  if (!customer || customer.countryId == null) return null;

  const candidates = pricings.filter((p) => {
    if (!p.isActive) return false;
    if (p.validUntil && p.validUntil < now) return false;
    return p.countryId === customer.countryId;
  });
  if (candidates.length === 0) return null;

  const specificity = (p: RegionPrice): number => (p.cityId != null ? 3 : p.stateId != null ? 2 : 1);
  const inScope = candidates.filter((p) => {
    if (p.stateId != null && p.stateId !== customer.stateId) return false;
    if (p.cityId != null && p.cityId !== customer.cityId) return false;
    return true;
  });
  if (inScope.length === 0) return null;

  inScope.sort((a, b) => specificity(b) - specificity(a) || b.createdAt.getTime() - a.createdAt.getTime());
  return inScope[0].price;
}
