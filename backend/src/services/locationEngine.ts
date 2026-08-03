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
