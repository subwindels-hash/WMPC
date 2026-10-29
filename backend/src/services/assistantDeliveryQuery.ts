/**
 * Reads real shipping rules for the assistant's delivery answers.
 *
 * Uses the same `ProductShippingLocation` rows the checkout seam uses
 * (`shipment.service` → `isShippingAllowed`), so the assistant and checkout can
 * never disagree about where a product ships or how long it takes.
 */
import { withFreshTenantContext } from '../config/database.js';
import { getServiceContext } from '../config/database.js';
import type { DeliveryCandidate, DeliveryRule } from './assistantDelivery.js';

type DeliveryDb = {
  city: { findMany: (args: unknown) => Promise<Array<{ id: number; name: string; state_id: number }>> };
  state: { findMany: (args: unknown) => Promise<Array<{ id: number; name: string }>> };
  country: { findFirst: (args: unknown) => Promise<{ id: number; iso2: string } | null> };
  productShippingLocation: { findMany: (args: unknown) => Promise<Array<Record<string, unknown>>> };
  vendorDefaultLocation: { findMany: (args: unknown) => Promise<Array<Record<string, unknown>>> };
};

const DEFAULT_COUNTRY = 'NG';

function serviceContext() {
  return getServiceContext('assistantDeliveryQuery');
}

/** Tenant-scoped read, matching how every other assistant read runs. */
function read<T>(fn: (db: DeliveryDb) => Promise<T>): Promise<T> {
  return withFreshTenantContext(serviceContext() as never, (tx) => fn(tx as unknown as DeliveryDb));
}

/**
 * Resolve a free-text destination ("Abuja", "Lagos", "Abuja, FCT") to the
 * location ids the shipping rules use. Returns null when the place cannot be
 * resolved — the caller must then say so instead of inventing an estimate.
 */
export async function resolveDestination(place: string): Promise<{ cityId: number | null; stateId: number | null; countryId: number | null; label: string } | null> {
  const term = String(place ?? '').trim();
  if (!term) return null;
  // "Abuja, FCT" → "Abuja"; shipping rules match on the city name.
  const cityTerm = term.split(',')[0].trim();
  if (!cityTerm) return null;

  return read(async (db) => {
    const country = await db.country.findFirst({ where: { OR: [{ iso2: DEFAULT_COUNTRY }, { name: { contains: 'Nigeria', mode: 'insensitive' } }] } }).catch(() => null);
    const cities = await db.city.findMany({ where: { name: { equals: cityTerm, mode: 'insensitive' } }, take: 5 }).catch(() => []);
    if (cities.length) {
      return { cityId: cities[0].id, stateId: cities[0].state_id, countryId: country?.id ?? null, label: cities[0].name };
    }
    // Fall back to a state name ("FCT", "Lagos State"): rules can target states.
    const states = await db.state.findMany({ where: { name: { contains: cityTerm, mode: 'insensitive' } }, take: 5 }).catch(() => []);
    if (states.length) {
      return { cityId: null, stateId: states[0].id, countryId: country?.id ?? null, label: states[0].name };
    }
    return null;
  });
}

interface ShippingRow {
  product_id: number;
  country_id: number;
  state_id: number | null;
  city_id: number | null;
  is_worldwide: boolean;
  rule_type: string;
  shipping_rate: unknown;
  delivery_days_min: number | null;
  delivery_days_max: number | null;
}

/**
 * Pick the most specific covering rule for one product.
 *
 * Specificity matches how checkout reasons: a city rule beats a state rule,
 * which beats a country rule, which beats a worldwide rule. An `EXCLUDE` rule
 * that matches removes the product from delivery to that place.
 */
export function pickCoveringRule(rows: ShippingRow[], destination: { cityId: number | null; stateId: number | null; countryId: number | null }): { covered: boolean; excluded: boolean; rule: ShippingRow | null } {
  const applicable = rows.filter(row => {
    if (row.is_worldwide) return true;
    if (row.city_id != null) return destination.cityId != null && row.city_id === destination.cityId;
    if (row.state_id != null) return destination.stateId != null && row.state_id === destination.stateId;
    if (row.country_id != null) return destination.countryId != null && row.country_id === destination.countryId;
    return false;
  });
  if (!applicable.length) return { covered: false, excluded: false, rule: null };

  const score = (row: ShippingRow) => (row.city_id != null ? 4 : row.state_id != null ? 3 : row.is_worldwide ? 1 : 2);
  const sorted = [...applicable].sort((a, b) => score(b) - score(a));
  const best = sorted[0];

  // An EXCLUDE at the most specific level means "does not ship here".
  if (String(best.rule_type).toUpperCase() === 'EXCLUDE') return { covered: false, excluded: true, rule: best };
  return { covered: true, excluded: false, rule: best };
}

/**
 * Delivery rules for the given products, for one destination.
 *
 * A product with **no shipping rows at all** is reported as `unconfigured`
 * rather than "does not deliver": the checkout seam treats that vendor as
 * worldwide, and the assistant must not contradict checkout.
 */
export async function deliveryRulesFor(products: DeliveryCandidate[], destination: { cityId: number | null; stateId: number | null; countryId: number | null }): Promise<DeliveryRule[]> {
  const ids = products.map(product => product.id).filter(id => Number.isSafeInteger(id) && id > 0);
  if (!ids.length) return [];

  return read(async (db) => {
    const rows = (await db.productShippingLocation.findMany({ where: { product_id: { in: ids } } }).catch(() => [])) as unknown as ShippingRow[];
    const grouped = new Map<number, ShippingRow[]>();
    for (const row of rows) {
      const list = grouped.get(row.product_id) ?? [];
      list.push(row);
      grouped.set(row.product_id, list);
    }
    return ids.map((productId): DeliveryRule => {
      const productRows = grouped.get(productId) ?? [];
      if (!productRows.length) return { productId, covered: false, unconfigured: true };
      const picked = pickCoveringRule(productRows, destination);
      if (picked.excluded) return { productId, covered: false };
      if (!picked.covered || !picked.rule) return { productId, covered: false };
      return {
        productId,
        covered: true,
        minDays: picked.rule.delivery_days_min ?? null,
        maxDays: picked.rule.delivery_days_max ?? null,
        shippingRate: picked.rule.shipping_rate == null ? null : Number(picked.rule.shipping_rate),
      };
    });
  });
}
