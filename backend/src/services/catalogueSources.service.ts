import { legacyLadderDecision, DEFAULT_PRODUCT_CODE } from './giftCardCataloguePolicy.js';
import { DEFAULT_GIFT_CARD_FX_CONFIG, resolveGiftCardRateFromRows } from './giftCardFx.service.js';
import type { Prisma } from '@prisma/client';
import { withFreshTenantContext } from '../config/database.js';
import { meaningfulTokens } from './discoveryIntent.js';
import type { DiscoveryItem } from './discoveryIntent.js';
import { isGiftCardQuery, normalizeCatalogueQuery, giftCardSelection } from './catalogueQuery.js';

export interface CatalogueSourceQuery {
  q?: string; productType?: string; currency?: string; denomination?: number;
  minPrice?: number; maxPrice?: number; country?: string; categoryId?: number;
  countryId?: number | null; stateId?: number | null; cityId?: number | null; tags?: string[]; vendorType?: string;
  vendorId?: number; minRating?: number; verifiedOnly?: boolean; city?: string; state?: string;
}
const context = { tenantId: null, userId: null, platformRole: 'SUPER_ADMIN', tenantRole: null, serviceIdentity: 'catalogue.public-offers' };

/** Adapter registry for purchase catalogues that are NOT Product rows yet.
 * Reads are side-effect free: never seed, issue, provision or reveal a card.
 * Only explicitly selected configuration columns may leave this boundary.
 */
export const publicCatalogueSources = [{
  name: 'gift_card_denominations',
  accepts: (q: CatalogueSourceQuery) => (!q.productType || q.productType.toUpperCase() === 'GIFT_CARD') && (!q.q?.trim() || isGiftCardQuery(q.q) || q.productType?.toUpperCase() === 'GIFT_CARD'),
  search: async (query: CatalogueSourceQuery): Promise<DiscoveryItem[]> => {
    // These attributes do not exist on an unprovisioned first-party offer;
    // never pretend they match a vendor/category/rating/location filter.
    if (query.verifiedOnly || query.countryId || query.stateId || query.cityId || query.tags?.length || query.vendorType || query.categoryId || query.vendorId || query.minRating || query.city || query.state) return [];
    const selection = { ...giftCardSelection(query.q ?? ''), ...(query.currency ? { currency: query.currency.toUpperCase() } : {}), ...(query.denomination != null ? { denomination: query.denomination } : {}) };
    return withFreshTenantContext(context, async db => {
      const regions = await db.giftCardRegion.findMany({ where: { is_active: true, purchase_enabled: true, ...(query.country ? { OR: [{ country_code: { equals: query.country, mode: 'insensitive' as const } }, { country_name: { equals: query.country, mode: 'insensitive' as const } }] } : {}), ...(selection.currency ? { currency: selection.currency } : {}) }, select: { country_code: true, currency: true } });
      if (!regions.length) return [];
      // Mirror the store's retirement policy, but never seed, retire or refresh
      // rates during discovery. Strict reads must propagate DB failures.
      const setting = await db.platformSetting.findUnique({ where: { key: 'giftcard.fx' }, select: { value: true } });
      const config = setting?.value && typeof setting.value === 'object' && !Array.isArray(setting.value) ? setting.value as Record<string, unknown> : {};
      const base = String(config.baseCurrency ?? DEFAULT_GIFT_CARD_FX_CONFIG.baseCurrency);
      const maxAge = Number(config.maxRateAgeMinutes) > 0 ? Math.floor(Number(config.maxRateAgeMinutes)) : DEFAULT_GIFT_CARD_FX_CONFIG.maxRateAgeMinutes;
      const groups = await db.giftCardDenomination.groupBy({ by: ['currency', 'derivation'], where: { is_active: true, region_code: 'GLOBAL', product: { code: DEFAULT_PRODUCT_CODE } } });
      const legacyOnly = [...new Set(groups.map(row => row.currency))].filter(currency => currency !== base && groups.filter(row => row.currency === currency).every(row => row.derivation === 'LEGACY_SEED'));
      const rates = legacyOnly.length ? await db.fxRate.findMany({ where: { OR: [{ from_currency: { in: [base, ...legacyOnly] } }, { to_currency: { in: [base, ...legacyOnly] } }] }, select: { from_currency: true, to_currency: true, rate: true, provider: true, source: true, retrieved_at: true, updated_at: true } }) : [];
      const storedRates = rates.map(row => ({ ...row, rate: String(row.rate) }));
      const retired = new Set(legacyOnly.filter(currency => legacyLadderDecision({ currency, baseCurrency: base, activeRows: [{ derivation: 'LEGACY_SEED' }], storedRateAvailable: Boolean(resolveGiftCardRateFromRows(storedRates, base, currency, new Date(), maxAge)) }).retire));
      const currencies = [...new Set(regions.map(row => row.currency))].filter(currency => !retired.has(currency));
      const extraTerms = meaningfulTokens(normalizeCatalogueQuery(query.q ?? '')).filter(t => !['gift', 'card', 'wmpc', 'digital', 'buy', 'purchase', 'want', 'show', 'all', 'please', 'send', 'someone', 'to'].includes(t) && !/^[₦$€£]?\d/.test(t) && t !== selection.currency?.toLowerCase());
      const rows = await db.giftCardDenomination.findMany({
        where: {
          is_active: true, superseded_at: null, product: { code: DEFAULT_PRODUCT_CODE, is_active: true, ...(extraTerms.length ? { AND: extraTerms.map(term => ({ OR: [{ name: { contains: term, mode: 'insensitive' as const } }, { description: { contains: term, mode: 'insensitive' as const } }] })) } : {}) },
          currency: { in: currencies },
          OR: [{ region_code: 'GLOBAL' }, { region_code: { in: regions.map(row => row.country_code) } }],
          face_value: { gt: 0, ...(selection.denomination != null ? { equals: selection.denomination } : {}), ...(query.minPrice != null ? { gte: query.minPrice } : {}), ...(query.maxPrice != null ? { lte: query.maxPrice } : {}) },
        },
        select: { id: true, currency: true, face_value: true, region_code: true, checkout_product_id: true, product: { select: { name: true, description: true } } },
        orderBy: [{ currency: 'asc' }, { face_value: 'asc' }], take: 200,
      });
      return rows.filter(row => regions.some(region => region.currency === row.currency && (row.region_code === 'GLOBAL' || row.region_code === region.country_code))).map((row): DiscoveryItem => ({
        entityType: 'PRODUCT', id: row.id, source: 'gift_card_denominations', sourceKey: `gift-card-denomination:${row.id}`, productType: 'GIFT_CARD',
        denomination: Number(row.face_value), title: `${row.product.name} — ${row.currency} ${row.face_value}`, description: `${row.product.description ?? ''} Face value only; fees and tax are confirmed by the purchase quote.`,
        category: 'Gift cards', categorySlug: 'gift-cards', currency: row.currency, price: Number(row.face_value), priceUnit: 'face value',
        rating: 0, ratingCount: 0, verified: false, image: `/api/v1/gift-cards/store/designs/${row.id}/front.png`,
        url: `/gift-cards?currency=${encodeURIComponent(row.currency)}&denominationId=${row.id}${row.region_code !== 'GLOBAL' ? `&country=${row.region_code}` : ''}`,
        availabilityStatus: 'CONFIGURED_OFFER', score: 100, matchedOn: ['specialized-catalogue'],
        // No stock quantity, fake vendor, issued card ID/code/PIN or balance.
      }));
    });
  },
}];

export async function searchPublicCatalogueSources(query: CatalogueSourceQuery): Promise<DiscoveryItem[]> {
  return (await Promise.all(publicCatalogueSources.filter(source => source.accepts(query)).map(source => source.search(query)))).flat();
}

/** Checkout backing rows are implementation details of the specialized source,
 * including withdrawn denominations. They must not reappear as public stock. */
export async function giftCardBackingProductIds(db: Pick<Prisma.TransactionClient, 'giftCardDenomination'>): Promise<number[]> {
  const rows = await db.giftCardDenomination.findMany({ where: { checkout_product_id: { not: null } }, select: { checkout_product_id: true } });
  return rows.map(row => row.checkout_product_id!).filter(Number.isSafeInteger);
}
