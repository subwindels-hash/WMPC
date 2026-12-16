import { PrismaClient, Prisma } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext, onPostCommit } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';
import crypto from 'node:crypto';
import {
  resolveProviderAdapter,
  setEgcSecret,
  getEgcSecret,
  type ProviderCatalog,
} from './externalGiftCardMarketplace.adapter.js';
import { encryptSecret } from './secretsKeyManagement.service.js';
import { recordAdminAudit } from './adminAudit.service.js';
import { isCommercialActivityAllowed, type CommercialActivity, type CommercialApprovalRecord } from './commercialEligibility.js';

const prisma = new PrismaClient(prismaClientOptions());

// ============================================================
// EXTERNAL GIFT CARD MARKETPLACE — core service (SEPARATE system).
// Sells third-party gift-card catalogs sourced through the provider
// adapter layer. The internal WMPC Gift Card platform is untouched:
// separate tables, separate services, separate config, separate
// audit/reporting. Tenant-isolated like every other domain.
// ============================================================

// ------------------------------------------------------------------
// Read posture (module doctrine, mirroring the rest of the platform):
// - Public catalog browse is a MALL surface (like products/search):
//   runs under an explicit SUPER_ADMIN platform context.
// - Orders / my-gift-cards are the USER's OWN rows: user context
//   (record-derived tenant).
// - Admin surfaces (providers, pricing rules, syncs, order console)
//   are platform-wide SUPER_ADMIN consoles.
// ------------------------------------------------------------------
export function egcMarketplacePlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'egc.marketplace.public',
    requestId: undefined,
  };
}

export async function resolveEgcUserTenant(userId: number): Promise<number | null> {
  const u = await withTenantContext(
    { tenantId: null, userId: null, platformRole: 'SUPER_ADMIN', tenantRole: null, serviceIdentity: 'egc.user-tenant', requestId: undefined },
    (tx) => tx.user.findUnique({ where: { id: userId }, select: { tenant_id: true } }),
  );
  return u?.tenant_id ?? null;
}

function egcUserContext(tenantId: number | null): RequestContext {
  return {
    tenantId,
    userId: null,
    platformRole: tenantId === null ? 'SUPER_ADMIN' : null,
    tenantRole: null,
    serviceIdentity: 'egc.marketplace.user',
    requestId: undefined,
  };
}

function randomRef(): string {
  return `WMPC-EGC-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}

// ==================================================================
// PRICING ENGINE (pure — unit-tested)
// ==================================================================
export interface PricingRuleLike {
  id?: number;
  markup_type: string; // FIXED | PERCENT
  markup_value: number | string;
  platform_fee?: number | string;
  discount_pct?: number | string;
  priority?: number;
}

export interface PricingInput {
  providerCost: number;
  rules: PricingRuleLike[]; // already matched to provider/brand/country/currency, sorted by priority asc
  defaultMarkup?: { markup_type: string; markup_value: number; platform_fee?: number; discount_pct?: number };
}

export interface PricingResult {
  customerPrice: number;
  markupAmount: number;
  platformFee: number;
  discountAmount: number;
  appliedRuleId: number | null;
}

/** Round to 2dp, half-up. */
function r2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

/**
 * customerPrice = providerCost + markup + platformFee − discount.
 * Markup: FIXED adds a flat amount; PERCENT is a % of providerCost.
 * Discount is a % off the pre-discount price (promotional).
 * Lowest-priority enabled rule wins; default applies when none matches.
 */
export function computeCustomerPrice(input: PricingInput): PricingResult {
  const rule = input.rules[0] ?? input.defaultMarkup;
  const markupType = rule?.markup_type ?? 'PERCENT';
  const markupValue = Number(rule?.markup_value ?? 0);
  const platformFee = Number(rule?.platform_fee ?? 0);
  const discountPct = Number(rule?.discount_pct ?? 0);
  const markupAmount = markupType === 'FIXED' ? markupValue : r2((input.providerCost * markupValue) / 100);
  const preDiscount = r2(input.providerCost + markupAmount + platformFee);
  const discountAmount = r2((preDiscount * discountPct) / 100);
  const customerPrice = Math.max(0, r2(preDiscount - discountAmount));
  return {
    customerPrice,
    markupAmount: r2(markupAmount),
    platformFee: r2(platformFee),
    discountAmount,
    appliedRuleId: input.rules[0]?.id != null ? input.rules[0].id : null,
  };
}

/** Default platform markup when no rule matches (configurable later via pricing rules). */
const DEFAULT_MARKUP = { markup_type: 'PERCENT', markup_value: 6.25, platform_fee: 0, discount_pct: 0 };

// ==================================================================
// PROVIDERS (admin) + commercial eligibility launch gate
// ==================================================================
export type EGCCommercialActivity = CommercialActivity;
export type EGCCommercialApprovalInput = CommercialApprovalRecord;

/** Production access is fail-closed. Customer-market support is not merchant eligibility. */
export function isEgcProviderLaunchApproved(
  provider: { mode: string; is_active?: boolean; config?: unknown },
  activity: EGCCommercialActivity,
  destinationCountry?: string,
  now = new Date(),
): boolean {
  if (provider.mode === 'SANDBOX') return true;
  if (provider.mode !== 'PRODUCTION') return false;
  const config = provider.config && typeof provider.config === 'object' && !Array.isArray(provider.config)
    ? provider.config as Record<string, unknown> : {};
  return isCommercialActivityAllowed(config.commercialApproval, activity, destinationCountry, now);
}

function assertEgcProviderLaunchApproved(
  provider: { mode: string; is_active?: boolean; config?: unknown },
  activity: EGCCommercialActivity,
  destinationCountry?: string,
): void {
  if (provider.mode !== 'SANDBOX' && !isEgcProviderLaunchApproved(provider, activity, destinationCountry)) {
    throw createError(403, 'PROVIDER_LAUNCH_NOT_APPROVED', 'Production transactions are disabled until Nigerian merchant eligibility, provider resale/API approval, payment approval, legal review, activity, and destination country are documented and approved.');
  }
}

export async function recordProviderCommercialApproval(providerId: number, input: EGCCommercialApprovalInput, actorId: number) {
  const provider = await getProvider(providerId);
  if (!provider) throw createError(404, 'PROVIDER_NOT_FOUND', 'Provider not found');
  const priorConfig = provider.config && typeof provider.config === 'object' && !Array.isArray(provider.config)
    ? provider.config as Record<string, unknown> : {};
  const approval = { ...input, approvedCountries: [...new Set(input.approvedCountries.map((x) => x.toUpperCase()))], settlementCurrencies: [...new Set(input.settlementCurrencies.map((x) => x.toUpperCase()))], reviewedBy: actorId, reviewedAt: new Date().toISOString() };
  const updated = await withTenantContext(getServiceContext('egc.marketplace.admin'), async (tx) =>
    tx.externalGiftCardProvider.update({
      where: { id: providerId },
      data: { config: { ...priorConfig, commercialApproval: approval } as Prisma.InputJsonValue },
    }),
  );
  await recordAdminAudit(actorId, 'external_gift_card_provider_commercial_approval_updated', 'external_gift_card_provider', providerId, {
    providerCode: provider.code, approval, previousLaunchApproved: isEgcProviderLaunchApproved(provider, 'BUY'),
    launchApprovedForBuy: isEgcProviderLaunchApproved(updated, 'BUY'),
  });
  return { id: updated.id, code: updated.code, commercialApproval: approval, launchApprovedForBuy: isEgcProviderLaunchApproved(updated, 'BUY') };
}

export async function listProviders() {
  return withTenantContext(egcMarketplacePlatformContext(), async (tx) =>
    tx.externalGiftCardProvider.findMany({ orderBy: { created_at: 'desc' } }),
  );
}

export async function getProvider(providerId: number) {
  return withTenantContext(egcMarketplacePlatformContext(), async (tx) =>
    tx.externalGiftCardProvider.findUnique({ where: { id: providerId } }),
  );
}

export async function upsertProvider(input: {
  code: string;
  name: string;
  mode?: string;
  baseUrl?: string;
  isActive?: boolean;
  config?: Record<string, unknown>;
  actorId?: number;
}) {
  if (!/^[a-z0-9_-]{2,40}$/.test(input.code)) throw createError(400, 'INVALID_CODE', 'Provider code must be 2-40 chars [a-z0-9_-]');
  const existing = await withTenantContext(egcMarketplacePlatformContext(), (tx) =>
    tx.externalGiftCardProvider.findUnique({ where: { code: input.code } }),
  );
  const proposedMode = input.mode ?? existing?.mode ?? 'SANDBOX';
  const proposedActive = input.isActive ?? (input.mode === 'PRODUCTION' ? false : existing?.is_active ?? true);
  const existingConfig = existing?.config && typeof existing.config === 'object' && !Array.isArray(existing.config)
    ? existing.config as Record<string, unknown> : {};
  const proposedConfig = { ...existingConfig, ...(input.config ?? {}) };
  if (proposedMode === 'PRODUCTION' && proposedActive && !isEgcProviderLaunchApproved({ mode: proposedMode, is_active: true, config: proposedConfig }, 'BUY')) {
    throw createError(403, 'PROVIDER_LAUNCH_NOT_APPROVED', 'A production provider cannot be activated for customer buying without a complete commercial approval record');
  }
  const provider = await withTenantContext(getServiceContext('egc.marketplace.admin'), async (tx) =>
    tx.externalGiftCardProvider.upsert({
      where: { code: input.code },
      update: {
        name: input.name,
        ...(input.mode ? { mode: input.mode } : {}),
        ...(input.baseUrl !== undefined ? { base_url: input.baseUrl } : {}),
        ...(input.isActive !== undefined ? { is_active: input.isActive } : input.mode === 'PRODUCTION' ? { is_active: false } : {}),
        ...(input.config ? { config: proposedConfig as Prisma.InputJsonValue } : {}),
      },
      create: withTenantId({
        code: input.code,
        name: input.name,
        mode: input.mode ?? 'SANDBOX',
        base_url: input.baseUrl ?? null,
        is_active: input.isActive ?? (input.mode !== 'PRODUCTION'),
        config: (input.config ?? {}) as Prisma.InputJsonValue,
      }),
    }),
  );
  await recordAdminAudit(input.actorId, 'external_gift_card_provider_updated', 'external_gift_card_provider', provider.id, {
    code: provider.code, mode: provider.mode, isActive: provider.is_active, baseUrl: provider.base_url,
  });
  return provider;
}

export async function configureProviderCredentials(providerId: number, input: { clientId?: string; clientSecret?: string; apiKey?: string; webhookSecret?: string }, actorId?: number) {
  const provider = await getProvider(providerId);
  if (!provider) throw createError(404, 'PROVIDER_NOT_FOUND', 'Provider not found');
  if (input.clientId) await setEgcSecret(provider.code, 'client_id', input.clientId);
  if (input.clientSecret) await setEgcSecret(provider.code, 'client_secret', input.clientSecret);
  if (input.apiKey) await setEgcSecret(provider.code, 'api_key', input.apiKey);
  if (input.webhookSecret) await setEgcSecret(provider.code, 'webhook_secret', input.webhookSecret);
  const updated = await withTenantContext(getServiceContext('egc.marketplace.admin'), async (tx) =>
    tx.externalGiftCardProvider.update({
      where: { id: providerId },
      data: { status: 'CONFIGURED' },
    }),
  );
  await recordAdminAudit(actorId, 'external_gift_card_provider_credentials_updated', 'external_gift_card_provider', providerId, {
    providerCode: provider.code,
    configuredFields: (['clientId', 'clientSecret', 'apiKey', 'webhookSecret'] as const).filter((field) => Boolean(input[field])),
    secretsIncluded: false,
  });
  return updated;
}

export async function testProviderConnection(providerId: number) {
  const provider = await getProvider(providerId);
  if (!provider) throw createError(404, 'PROVIDER_NOT_FOUND', 'Provider not found');
  assertEgcProviderLaunchApproved(provider, 'BUY');
  const adapter = await resolveProviderAdapter(provider.code, provider.config, provider.base_url);
  const result = await adapter.testConnection();
  await withTenantContext(getServiceContext('egc.marketplace.admin'), async (tx) =>
    tx.externalGiftCardProvider.update({
      where: { id: providerId },
      data: {
        status: result.ok ? 'ONLINE' : 'OFFLINE',
        last_health_check_at: new Date(),
      },
    }),
  );
  return result;
}

// ==================================================================
// CATALOG SYNC (automated — never hand-maintained)
// ==================================================================
export async function syncCatalog(providerId: number, triggeredBy?: number) {
  const provider = await getProvider(providerId);
  if (!provider) throw createError(404, 'PROVIDER_NOT_FOUND', 'Provider not found');
  assertEgcProviderLaunchApproved(provider, 'BUY');
  const adapter = await resolveProviderAdapter(provider.code, provider.config, provider.base_url);

  const sync = await withTenantContext(getServiceContext('egc.marketplace.admin'), async (tx) =>
    tx.externalGiftCardCatalogSync.create({
      data: withTenantId({ provider_id: providerId, status: 'RUNNING', triggered_by: triggeredBy ?? null }),
    }),
  );

  const counts = { brands: 0, products: 0, denominations: 0, skipped: 0 };
  const errors: Array<{ product: string; reason: string }> = [];
  let catalog: ProviderCatalog;
  try {
    catalog = await adapter.fetchCatalog();
  } catch (e) {
    const reason = e instanceof Error ? e.message : String(e);
    await withTenantContext(getServiceContext('egc.marketplace.admin'), async (tx) =>
      tx.externalGiftCardCatalogSync.update({
        where: { id: sync.id },
        data: { status: 'FAILED', errors: [{ product: '*', reason }] as never, finished_at: new Date() },
      }),
    );
    throw createError(502, 'CATALOG_SYNC_FAILED', reason);
  }

  await withTenantContext(getServiceContext('egc.marketplace.admin'), async (tx) => {
    // Brands
    for (const b of catalog.brands) {
      const brand = await tx.externalGiftCardBrand.upsert({
        where: { provider_id_external_id: { provider_id: providerId, external_id: b.externalId } },
        update: { name: b.name, logo_url: b.logoUrl ?? null, category: b.category ?? null },
        create: withTenantId({
          provider_id: providerId,
          external_id: b.externalId,
          name: b.name,
          logo_url: b.logoUrl ?? null,
          category: b.category ?? null,
        }),
      });
      counts.brands += 1;
      // Products
      for (const p of catalog.products.filter((x) => x.brandExternalId === b.externalId)) {
        try {
          const product = await tx.externalGiftCardProduct.upsert({
            where: { provider_id_external_id: { provider_id: providerId, external_id: p.externalId } },
            update: {
              name: p.name,
              country: p.country ?? null,
              currency: p.currency,
              min_denomination: p.minDenomination,
              max_denomination: p.maxDenomination,
              fixed_denominations: (p.fixedDenominations ?? []) as never,
              variable_denominations: p.variableDenominations,
              description: p.description ?? null,
              image_url: p.imageUrl ?? null,
              terms: p.terms ?? null,
              redemption_instructions: p.redemptionInstructions ?? null,
              provider_price: p.providerPrice,
              discount_pct: p.discountPct ?? 0,
              availability: p.availability,
              status: p.status,
              delivery_methods: p.deliveryMethods,
              brand_id: brand.id,
            },
            create: withTenantId({
              provider_id: providerId,
              brand_id: brand.id,
              external_id: p.externalId,
              name: p.name,
              country: p.country ?? null,
              currency: p.currency,
              min_denomination: p.minDenomination,
              max_denomination: p.maxDenomination,
              fixed_denominations: (p.fixedDenominations ?? []) as never,
              variable_denominations: p.variableDenominations,
              description: p.description ?? null,
              image_url: p.imageUrl ?? null,
              terms: p.terms ?? null,
              redemption_instructions: p.redemptionInstructions ?? null,
              provider_price: p.providerPrice,
              discount_pct: p.discountPct ?? 0,
              availability: p.availability,
              status: p.status,
              delivery_methods: p.deliveryMethods,
            }),
          });
          counts.products += 1;
          // Denomination rows for fixed denominations + the min/max band
          const denoms = new Set<number>([...(p.fixedDenominations ?? []), p.minDenomination, p.maxDenomination].map(Number));
          for (const amount of denoms) {
            if (!Number.isFinite(amount) || amount <= 0) continue;
            const priced = computeCustomerPrice({ providerCost: amount, rules: [], defaultMarkup: DEFAULT_MARKUP });
            await tx.externalGiftCardDenomination.upsert({
              where: { product_id_amount: { product_id: product.id, amount } },
              update: { provider_price: amount, customer_price: priced.customerPrice },
              create: withTenantId({
                product_id: product.id,
                amount,
                currency: p.currency,
                provider_price: amount,
                customer_price: priced.customerPrice,
              }),
            });
            counts.denominations += 1;
          }
        } catch (e) {
          counts.skipped += 1;
          errors.push({ product: p.externalId, reason: e instanceof Error ? e.message : String(e) });
        }
      }
    }
  });

  const status = errors.length ? 'PARTIAL' : 'SUCCESS';
  await withTenantContext(getServiceContext('egc.marketplace.admin'), async (tx) =>
    tx.externalGiftCardCatalogSync.update({
      where: { id: sync.id },
      data: { status, counts: counts as never, errors: errors as never, finished_at: new Date() },
    }),
  );
  return { syncId: sync.id, status, counts, errors };
}

// ==================================================================
// CATALOG BROWSE (mall surface)
// ==================================================================
export interface CatalogFilter {
  brandId?: number;
  country?: string;
  currency?: string;
  category?: string;
  search?: string;
  popular?: boolean;
  featured?: boolean;
  page?: number;
  limit?: number;
}

export async function listBrands(filter: { category?: string; search?: string; limit?: number } = {}) {
  return withTenantContext(egcMarketplacePlatformContext(), async (tx) =>
    tx.externalGiftCardBrand.findMany({
      where: {
        is_enabled: true,
        provider: { is: { is_active: true } },
        ...(filter.category ? { category: filter.category } : {}),
        ...(filter.search ? { name: { contains: filter.search, mode: 'insensitive' } } : {}),
      },
      orderBy: { name: 'asc' },
      take: filter.limit ?? 100,
      include: { _count: { select: { products: { where: { is_enabled: true } } } } },
    }),
  );
}

export async function listCatalogProducts(filter: CatalogFilter = {}) {
  const limit = Math.min(100, filter.limit ?? 24);
  const page = filter.page ?? 1;
  return withTenantContext(egcMarketplacePlatformContext(), async (tx) => {
    const where: Prisma.ExternalGiftCardProductWhereInput = {
      is_enabled: true,
      status: 'ACTIVE',
      availability: 'AVAILABLE',
      provider: { is: { is_active: true } },
      ...(filter.brandId ? { brand_id: filter.brandId } : {}),
      ...(filter.country ? { country: filter.country } : {}),
      ...(filter.currency ? { currency: filter.currency } : {}),
      ...(filter.category ? { brand: { category: filter.category } } : {}),
      ...(filter.search ? { name: { contains: filter.search, mode: 'insensitive' } } : {}),
    };
    const [items, total] = await Promise.all([
      tx.externalGiftCardProduct.findMany({
        where,
        include: { brand: { select: { id: true, name: true, logo_url: true, category: true } }, denominations: { where: { is_enabled: true }, orderBy: { amount: 'asc' }, take: 12 } },
        orderBy: filter.popular ? { provider_price: 'asc' } : { created_at: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      tx.externalGiftCardProduct.count({ where }),
    ]);
    return { items, meta: { page, limit, total, pages: Math.ceil(total / limit) } };
  });
}

export async function getCatalogProduct(productId: number) {
  return withTenantContext(egcMarketplacePlatformContext(), async (tx) =>
    tx.externalGiftCardProduct.findFirst({
      where: { id: productId, is_enabled: true, status: 'ACTIVE', provider: { is: { is_active: true } } },
      include: {
        provider: { select: { id: true, code: true, name: true } },
        brand: { select: { id: true, name: true, logo_url: true, category: true } },
        denominations: { where: { is_enabled: true }, orderBy: { amount: 'asc' } },
      },
    }),
  );
}

/** Distinct countries/currencies offered in the catalog (for filters). */
export async function catalogFacets() {
  return withTenantContext(egcMarketplacePlatformContext(), async (tx) => {
    const countries = await tx.externalGiftCardProduct.findMany({ where: { is_enabled: true, provider: { is: { is_active: true } } }, select: { country: true }, distinct: ['country'] });
    const currencies = await tx.externalGiftCardProduct.findMany({ where: { is_enabled: true, provider: { is: { is_active: true } } }, select: { currency: true }, distinct: ['currency'] });
    const categories = await tx.externalGiftCardBrand.findMany({ where: { is_enabled: true, provider: { is: { is_active: true } } }, select: { category: true }, distinct: ['category'] });
    return {
      countries: countries.map((c) => c.country).filter(Boolean),
      currencies: currencies.map((c) => c.currency),
      categories: categories.map((c) => c.category).filter(Boolean),
    };
  });
}

// ==================================================================
// PRICING RULES (admin)
// ==================================================================
export async function listPricingRules() {
  return withTenantContext(egcMarketplacePlatformContext(), async (tx) =>
    tx.externalGiftCardPricingRule.findMany({ orderBy: [{ priority: 'asc' }, { created_at: 'desc' }] }),
  );
}

export async function upsertPricingRule(input: {
  id?: number;
  providerId?: number | null;
  brandId?: number | null;
  country?: string | null;
  currency?: string | null;
  markupType: string;
  markupValue: number;
  platformFee?: number;
  discountPct?: number;
  priority?: number;
  isEnabled?: boolean;
}) {
  if (!['FIXED', 'PERCENT'].includes(input.markupType)) throw createError(400, 'INVALID_MARKUP_TYPE', 'markupType must be FIXED or PERCENT');
  return withTenantContext(getServiceContext('egc.marketplace.admin'), async (tx) =>
    input.id
      ? tx.externalGiftCardPricingRule.update({
          where: { id: input.id },
          data: {
            markup_type: input.markupType,
            markup_value: input.markupValue,
            platform_fee: input.platformFee ?? 0,
            discount_pct: input.discountPct ?? 0,
            priority: input.priority ?? 100,
            is_enabled: input.isEnabled ?? true,
          },
        })
      : tx.externalGiftCardPricingRule.create({
          data: withTenantId({
            provider_id: input.providerId ?? null,
            brand_id: input.brandId ?? null,
            country: input.country ?? null,
            currency: input.currency ?? null,
            markup_type: input.markupType,
            markup_value: input.markupValue,
            platform_fee: input.platformFee ?? 0,
            discount_pct: input.discountPct ?? 0,
            priority: input.priority ?? 100,
            is_enabled: input.isEnabled ?? true,
          }),
        }),
  );
}

/** Resolve the best matching pricing rules for a product. */
async function matchedRules(product: { provider_id: number; brand_id: number; country: string | null; currency: string }): Promise<PricingRuleLike[]> {
  return withTenantContext(egcMarketplacePlatformContext(), async (tx) => {
    const rows = await tx.externalGiftCardPricingRule.findMany({
      where: {
        is_enabled: true,
        OR: [
          { provider_id: product.provider_id, brand_id: product.brand_id, country: product.country, currency: product.currency },
          { provider_id: product.provider_id, brand_id: product.brand_id, country: null, currency: product.currency },
          { provider_id: product.provider_id, brand_id: null, country: null, currency: null },
          { provider_id: null, brand_id: null, country: null, currency: null },
        ],
      },
      orderBy: [{ priority: 'asc' }],
    });
    return rows.map((r) => ({
      id: r.id,
      markup_type: r.markup_type,
      markup_value: Number(r.markup_value),
      platform_fee: Number(r.platform_fee),
      discount_pct: Number(r.discount_pct),
      priority: r.priority,
    }));
  });
}

/** Public price quote for a product+denomination (used by the product page). */
export async function quotePrice(productId: number, amount: number) {
  const product = await getCatalogProduct(productId);
  if (!product) throw createError(404, 'PRODUCT_NOT_FOUND', 'Gift card product not found');
  if (amount < Number(product.min_denomination) || amount > Number(product.max_denomination)) {
    throw createError(400, 'DENOMINATION_OUT_OF_RANGE', `Denomination must be between ${product.min_denomination} and ${product.max_denomination} ${product.currency}`);
  }
  const rules = await matchedRules(product);
  const pricing = computeCustomerPrice({ providerCost: amount, rules, defaultMarkup: DEFAULT_MARKUP });
  return { productId, amount, currency: product.currency, ...pricing };
}

// ==================================================================
// ORDERS (customer)
// ==================================================================
export interface CreateExternalGiftCardOrderInput {
  customerId: number;
  productId: number;
  denomination: number;
  idempotencyKey: string;
  recipient?: string;
  deliveryMethod?: string;
  wmpcOrderId?: number | null;
}

export async function createExternalGiftCardOrder(input: CreateExternalGiftCardOrderInput) {
  // Idempotent replay: the same key returns the original order.
  const existing = await withTenantContext(egcUserContext(await resolveEgcUserTenant(input.customerId)), async (tx) =>
    tx.externalGiftCardMarketplaceOrder.findUnique({ where: { idempotency_key: input.idempotencyKey } }),
  );
  if (existing) {
    if (existing.customer_id !== input.customerId) throw createError(409, 'IDEMPOTENCY_KEY_CONFLICT', 'This idempotency key is already associated with another customer');
    return existing;
  }

  const product = await getCatalogProduct(input.productId);
  if (!product) throw createError(404, 'PRODUCT_NOT_FOUND', 'Gift card product not found');
  if (input.denomination < Number(product.min_denomination) || input.denomination > Number(product.max_denomination)) {
    throw createError(400, 'DENOMINATION_OUT_OF_RANGE', `Denomination must be between ${product.min_denomination} and ${product.max_denomination} ${product.currency}`);
  }
  if (product.fixed_denominations && Array.isArray(product.fixed_denominations) && (product.fixed_denominations as number[]).length > 0 && !(product.variable_denominations)) {
    const fixed = (product.fixed_denominations as number[]).map(Number);
    if (!fixed.includes(input.denomination)) throw createError(400, 'FIXED_DENOMINATION_ONLY', `This card only supports ${fixed.join(', ')} ${product.currency}`);
  }
  const rules = await matchedRules(product);
  const pricing = computeCustomerPrice({ providerCost: input.denomination, rules, defaultMarkup: DEFAULT_MARKUP });

  const provider = await getProvider(product.provider_id);
  if (!provider || !provider.is_active) throw createError(403, 'PROVIDER_INACTIVE', 'This provider is not enabled for transactions');
  assertEgcProviderLaunchApproved(provider, 'BUY', product.country ?? undefined);
  if (provider.mode === 'PRODUCTION') {
    if (!input.wmpcOrderId) throw createError(402, 'PAID_CHECKOUT_REQUIRED', 'Production gift-card fulfillment requires a linked, paid WMPC checkout order');
    const checkout = await withTenantContext(egcMarketplacePlatformContext(), (tx) =>
      tx.order.findUnique({ where: { id: input.wmpcOrderId! }, select: { customer_id: true, status: true, paid_at: true, payment_reference: true, total_amount: true, currency: true, is_demo: true } }),
    );
    if (!checkout || checkout.customer_id !== input.customerId || checkout.status !== 'PAID' || !checkout.paid_at || !checkout.payment_reference || checkout.is_demo) {
      throw createError(402, 'PAID_CHECKOUT_REQUIRED', 'Linked checkout must belong to this customer and be paid through a verified, non-demo payment');
    }
    if (checkout.currency.toUpperCase() !== product.currency.toUpperCase() || Number(checkout.total_amount.toString()) + 0.000001 < pricing.customerPrice) {
      throw createError(409, 'CHECKOUT_AMOUNT_MISMATCH', 'Paid checkout currency or amount does not cover this gift-card order');
    }
  }
  const tenantId = await resolveEgcUserTenant(input.customerId);
  const adapter = await resolveProviderAdapter(provider.code, provider.config, provider.base_url);

  // Network I/O to the provider happens OUTSIDE any tenant tx.
  let providerResult;
  try {
    providerResult = await adapter.createOrder({
      providerProductId: product.external_id,
      denomination: input.denomination,
      currency: product.currency,
      recipient: input.recipient,
      idempotencyKey: input.idempotencyKey,
    });
  } catch (e) {
    throw createError(502, 'PROVIDER_ORDER_FAILED', e instanceof Error ? e.message : String(e));
  }

  const masterKey = process.env.SECRETS_MASTER_KEY ?? process.env.JWT_ACCESS_SECRET ?? '';
  const codeEncrypted = providerResult.code ? encryptSecret(providerResult.code, masterKey) : null;
  const pinEncrypted = providerResult.pin ? encryptSecret(providerResult.pin, masterKey) : null;

  const order = await withTenantContext(egcUserContext(tenantId), async (tx) => {
    const created = await tx.externalGiftCardMarketplaceOrder.create({
      data: withTenantId({
        order_ref: randomRef(),
        wmpc_order_id: input.wmpcOrderId ?? null,
        idempotency_key: input.idempotencyKey,
        customer_id: input.customerId,
        provider_id: product.provider_id,
        brand_id: product.brand_id,
        product_id: product.id,
        denomination: input.denomination,
        currency: product.currency,
        amount: pricing.customerPrice,
        provider_cost: input.denomination,
        markup_amount: pricing.markupAmount,
        platform_fee: pricing.platformFee,
        status: providerResult.status === 'FAILED' ? 'FAILED' : providerResult.code ? 'FULFILLED' : 'PROCESSING',
        payment_status: provider.mode === 'PRODUCTION' ? 'PAID' : 'PENDING',
        fulfillment_status: providerResult.status === 'FAILED' ? 'FAILED' : providerResult.code ? 'FULFILLED' : 'PROCESSING',
        delivery_status: 'PENDING',
        provider_order_id: providerResult.providerOrderId ?? null,
        failure_reason: providerResult.failureReason ?? null,
      }),
    });
    await tx.externalGiftCardTransaction.create({
      data: withTenantId({
        order_id: created.id,
        type: 'PURCHASE',
        amount: pricing.customerPrice,
        currency: product.currency,
        reference: `EGC-PUR-${created.id}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
        metadata: { provider_order_id: providerResult.providerOrderId ?? null } as never,
      }),
    });
    if (codeEncrypted || providerResult.providerOrderId) {
      await tx.externalGiftCardDelivery.create({
        data: withTenantId({
          order_id: created.id,
          method: input.deliveryMethod ?? 'EMAIL',
          recipient: input.recipient ?? null,
          provider_delivery_id: providerResult.providerDeliveryId ?? null,
          code_encrypted: codeEncrypted,
          pin_encrypted: pinEncrypted,
          status: codeEncrypted ? 'SENT' : 'PENDING',
          delivered_at: codeEncrypted ? new Date() : null,
        }),
      });
      if (codeEncrypted) {
        await tx.externalGiftCardMarketplaceOrder.update({
          where: { id: created.id },
          data: { status: 'FULFILLED', fulfillment_status: 'FULFILLED', delivery_status: 'DELIVERED', fulfilled_at: new Date(), delivered_at: new Date() },
        });
        created.status = 'FULFILLED';
        created.delivery_status = 'DELIVERED';
      }
    }
    return created;
  });

  onPostCommit(async () => {
    try {
      const { notify } = await import('./notification.service.js');
      await notify(input.customerId, {
        type: 'ORDER',
        title: 'Your external gift card is ready 🎁',
        body: `Order ${order.order_ref} — see My Account → Gift Cards → My External Gift Cards.`,
        data: { orderRef: order.order_ref },
      });
    } catch {
      /* best-effort */
    }
  });

  return order;
}

export async function listMyExternalGiftCards(userId: number, limit = 50) {
  return withTenantContext(egcUserContext(await resolveEgcUserTenant(userId)), async (tx) =>
    tx.externalGiftCardMarketplaceOrder.findMany({
      where: { customer_id: userId },
      include: {
        product: { select: { id: true, name: true, image_url: true, redemption_instructions: true, currency: true, brand: { select: { id: true, name: true, logo_url: true, category: true } } } },
        provider: { select: { id: true, code: true, name: true } },
        delivery: { select: { id: true, method: true, status: true, delivered_at: true } },
      },
      orderBy: { created_at: 'desc' },
      take: limit,
    }),
  );
}

export async function getMyExternalGiftCard(userId: number, orderRef: string) {
  return withTenantContext(egcUserContext(await resolveEgcUserTenant(userId)), async (tx) =>
    tx.externalGiftCardMarketplaceOrder.findFirst({
      where: { order_ref: orderRef, customer_id: userId },
      include: {
        product: { select: { id: true, name: true, image_url: true, redemption_instructions: true, currency: true, brand: { select: { id: true, name: true, logo_url: true, category: true } } } },
        provider: { select: { id: true, code: true, name: true } },
        delivery: true,
        transactions: true,
      },
    }),
  );
}

// ==================================================================
// WEBHOOKS (provider → WMPC)
// ==================================================================
export interface WebhookProcessResult {
  eventId: string;
  status: string;
  orderRef?: string;
  detail?: string;
}

/** Map a provider event type to a marketplace action. */
function applyWebhookEvent(tx: Prisma.TransactionClient, providerId: number, event: { eventId: string; eventType: string; providerOrderId?: string; wmpcOrderRef?: string; payload: Record<string, unknown> }): Promise<{ status: string; orderRef?: string; detail?: string }> {
  const type = event.eventType.toUpperCase();
  return (async () => {
    const orderRef = event.wmpcOrderRef ?? null;
    if (!orderRef && event.providerOrderId) {
      const byProvider = await tx.externalGiftCardMarketplaceOrder.findFirst({ where: { provider_order_id: event.providerOrderId } });
      if (byProvider) return applyToOrder(tx, byProvider.id, type, event.payload);
      return { status: 'IGNORED', detail: 'no matching marketplace order (may be an external system order)' };
    }
    if (orderRef) {
      const byRef = await tx.externalGiftCardMarketplaceOrder.findUnique({ where: { order_ref: orderRef } });
      if (byRef) return applyToOrder(tx, byRef.id, type, event.payload);
      return { status: 'IGNORED', detail: `order ${orderRef} not found` };
    }
    return { status: 'IGNORED', detail: 'event carries no order reference' };
  })();
}

async function applyToOrder(tx: Prisma.TransactionClient, orderId: number, type: string, payload: Record<string, unknown>): Promise<{ status: string; orderRef?: string; detail?: string }> {
  const order = await tx.externalGiftCardMarketplaceOrder.findUnique({ where: { id: orderId } });
  if (!order) return { status: 'IGNORED', detail: 'order missing' };
  const masterKey = process.env.SECRETS_MASTER_KEY ?? process.env.JWT_ACCESS_SECRET ?? '';
  const code = typeof payload.code === 'string' ? payload.code : undefined;
  const pin = typeof payload.pin === 'string' ? payload.pin : undefined;
  const providerDeliveryId = typeof payload.providerDeliveryId === 'string' ? payload.providerDeliveryId : (typeof payload.deliveryId === 'string' ? payload.deliveryId : undefined);

  switch (type) {
    case 'ORDER_CONFIRMED':
      await tx.externalGiftCardMarketplaceOrder.update({ where: { id: orderId }, data: { status: 'PROCESSING', fulfillment_status: 'PROCESSING' } });
      return { status: 'PROCESSED', orderRef: order.order_ref, detail: 'order confirmed by provider' };
    case 'FULFILLMENT':
    case 'DELIVERY': {
      const codeEnc = code ? encryptSecret(code, masterKey) : null;
      const pinEnc = pin ? encryptSecret(pin, masterKey) : null;
      const delivery = await tx.externalGiftCardDelivery.upsert({
        where: { order_id: orderId },
        update: { code_encrypted: codeEnc ?? undefined, pin_encrypted: pinEnc ?? undefined, provider_delivery_id: providerDeliveryId ?? undefined, status: 'SENT', delivered_at: new Date() },
        create: withTenantId({ order_id: orderId, method: 'API', provider_delivery_id: providerDeliveryId ?? null, code_encrypted: codeEnc, pin_encrypted: pinEnc, status: 'SENT', delivered_at: new Date() }),
      });
      void delivery;
      await tx.externalGiftCardMarketplaceOrder.update({
        where: { id: orderId },
        data: { status: 'FULFILLED', fulfillment_status: 'FULFILLED', delivery_status: 'DELIVERED', fulfilled_at: new Date(), delivered_at: new Date() },
      });
      return { status: 'PROCESSED', orderRef: order.order_ref, detail: 'gift card fulfilled and delivered' };
    }
    case 'FAILURE':
      await tx.externalGiftCardMarketplaceOrder.update({
        where: { id: orderId },
        data: { status: 'FAILED', fulfillment_status: 'FAILED', failure_reason: typeof payload.reason === 'string' ? payload.reason : 'provider reported failure' },
      });
      return { status: 'PROCESSED', orderRef: order.order_ref, detail: 'order marked failed' };
    case 'CANCELLATION':
      await tx.externalGiftCardMarketplaceOrder.update({ where: { id: orderId }, data: { status: 'CANCELLED' } });
      return { status: 'PROCESSED', orderRef: order.order_ref, detail: 'order cancelled' };
    case 'REFUND':
      await tx.externalGiftCardMarketplaceOrder.update({ where: { id: orderId }, data: { status: 'REFUNDED', refund_status: 'PROCESSED', payment_status: 'REFUNDED' } });
      await tx.externalGiftCardTransaction.create({ data: withTenantId({ order_id: orderId, type: 'REFUND', amount: order.amount, currency: order.currency, reference: `EGC-RF-${orderId}-${Date.now()}`, metadata: { source: 'webhook' } as never }) });
      return { status: 'PROCESSED', orderRef: order.order_ref, detail: 'order refunded' };
    default:
      return { status: 'IGNORED', detail: `unhandled event type ${type}` };
  }
}

export async function processProviderWebhook(providerId: number, rawBody: string, headers: Record<string, string | undefined>): Promise<WebhookProcessResult> {
  const provider = await getProvider(providerId);
  if (!provider) throw createError(404, 'PROVIDER_NOT_FOUND', 'Provider not found');

  const adapter = await resolveProviderAdapter(provider.code, provider.config, provider.base_url);
  // Generic HMAC verification when a webhook secret is configured (provider
  // adapters may override with their own scheme via verifyWebhook).
  const webhookSecret = await getEgcSecret(provider.code, 'webhook_secret');
  if (webhookSecret && !adapter.verifyWebhook) {
    const expected = crypto.createHmac('sha256', webhookSecret).update(rawBody || '').digest('hex');
    const provided = headers['x-egc-signature'] ?? headers['x-provider-signature'];
    if (!provided || provided.toLowerCase() !== expected.toLowerCase()) {
      throw createError(401, 'WEBHOOK_SIGNATURE_INVALID', 'Webhook signature mismatch');
    }
  }
  let payload: Record<string, unknown>;
  if (adapter.verifyWebhook) {
    payload = await adapter.verifyWebhook(rawBody, headers);
  } else {
    try {
      payload = JSON.parse(rawBody || '{}') as Record<string, unknown>;
    } catch {
      throw createError(400, 'INVALID_WEBHOOK', 'Webhook body is not valid JSON');
    }
  }

  const eventId = String(payload.eventId ?? payload.id ?? `${provider.code}-${crypto.createHash('sha256').update(rawBody).digest('hex').slice(0, 16)}`);
  const eventType = String(payload.eventType ?? payload.type ?? 'UNKNOWN');
  const event: { eventId: string; eventType: string; providerOrderId?: string; wmpcOrderRef?: string; payload: Record<string, unknown> } = {
    eventId,
    eventType,
    providerOrderId: payload.providerOrderId ? String(payload.providerOrderId) : undefined,
    wmpcOrderRef: payload.wmpcOrderRef ? String(payload.wmpcOrderRef) : undefined,
    payload,
  };

  const tenantId = provider.tenant_id ?? null;
  return withTenantContext(tenantId ? { tenantId, userId: null, platformRole: null, tenantRole: null, serviceIdentity: 'egc.webhook', requestId: undefined } : egcMarketplacePlatformContext(), async (tx) => {
    // Idempotency: the same event_id can never be processed twice.
    const seen = await tx.externalGiftCardWebhookEvent.findUnique({ where: { event_id: eventId } });
    if (seen) return { eventId, status: 'DUPLICATE', detail: 'event already received' };

    await tx.externalGiftCardWebhookEvent.create({ data: withTenantId({ provider_id: providerId, event_id: eventId, event_type: eventType, payload: payload as Prisma.InputJsonValue }) });
    const result = await applyWebhookEvent(tx, providerId, event);
    await tx.externalGiftCardWebhookEvent.update({
      where: { event_id: eventId },
      data: { status: result.status === 'IGNORED' ? 'IGNORED' : 'PROCESSED', processed_at: new Date() },
    });
    return { eventId, status: result.status, orderRef: result.orderRef, detail: result.detail };
  });
}

// ==================================================================
// ADMIN — orders console + monitoring
// ==================================================================
export async function adminListOrders(filter: { status?: string; providerId?: number; search?: string; page?: number; limit?: number } = {}) {
  const limit = Math.min(100, filter.limit ?? 25);
  const page = filter.page ?? 1;
  return withTenantContext(egcMarketplacePlatformContext(), async (tx) => {
    const where: Prisma.ExternalGiftCardMarketplaceOrderWhereInput = {
      ...(filter.status ? { status: filter.status } : {}),
      ...(filter.providerId ? { provider_id: filter.providerId } : {}),
      ...(filter.search
        ? { OR: [{ order_ref: { contains: filter.search, mode: 'insensitive' } }, { provider_order_id: { contains: filter.search, mode: 'insensitive' } }] }
        : {}),
    };
    const [items, total] = await Promise.all([
      tx.externalGiftCardMarketplaceOrder.findMany({
        where,
        include: {
          product: { select: { name: true, brand: { select: { name: true } } } },
          provider: { select: { code: true, name: true } },
          delivery: { select: { status: true, delivered_at: true } },
        },
        orderBy: { created_at: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      tx.externalGiftCardMarketplaceOrder.count({ where }),
    ]);
    return { items, meta: { page, limit, total, pages: Math.ceil(total / limit) } };
  });
}

export async function adminListSyncs(limit = 20) {
  return withTenantContext(egcMarketplacePlatformContext(), async (tx) =>
    tx.externalGiftCardCatalogSync.findMany({ include: { provider: { select: { code: true, name: true } } }, orderBy: { started_at: 'desc' }, take: limit }),
  );
}

export async function egcMonitoringSummary() {
  return withTenantContext(egcMarketplacePlatformContext(), async (tx) => {
    const [providers, products, brands, orders, failed, webhookFailures, syncFailures] = await Promise.all([
      tx.externalGiftCardProvider.count(),
      tx.externalGiftCardProduct.count({ where: { is_enabled: true } }),
      tx.externalGiftCardBrand.count({ where: { is_enabled: true } }),
      tx.externalGiftCardMarketplaceOrder.count(),
      tx.externalGiftCardMarketplaceOrder.count({ where: { status: 'FAILED' } }),
      tx.externalGiftCardWebhookEvent.count({ where: { status: { in: ['FAILED', 'IGNORED'] } } }),
      tx.externalGiftCardCatalogSync.count({ where: { status: { in: ['FAILED', 'PARTIAL'] } } }),
    ]);
    return { providers, products, brands, orders, failedOrders: failed, webhookFailures, syncFailures };
  });
}

/** Redact secrets from any provider row before it leaves the service. */
export function redactProvider(provider: { code: string; config?: unknown; [k: string]: unknown }): Record<string, unknown> {
  const copy = { ...provider };
  delete copy.config;
  return copy;
}
