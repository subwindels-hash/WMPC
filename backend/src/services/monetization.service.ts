import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { PrismaClient, Prisma } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { createError } from '../middleware/errorHandler.js';
import { recordAdminAudit } from './adminAudit.service.js';

const prisma = new PrismaClient(prismaClientOptions());

// ------------------------------------------------------------------
// Module 53 (2026-08-12) — Monetization read posture.
// listFeatured / listBanners are PUBLIC mall surfaces
// (GET /monetization/featured, GET /monetization/banners) and the
// admin banner console. quoteFeaturedPlacement only reads
// platform_settings (platform-global, no tenant_id). Constructed
// directly (ambient ALS always wins inside getServiceContext).
// ------------------------------------------------------------------
export function monetizationPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'monetization.public',
    requestId: undefined,
  };
}

// ============================================================
// Session 6 follow-up — Platform monetization (Step 67)
// Featured product placements + banner ads. Pure active-window helpers
// (unit-tested) + thin Prisma CRUD.
// ============================================================

export interface Windowed {
  start_at: Date;
  end_at: Date;
  is_active: boolean;
}

/** Is a placement/ad live right now? Pure (unit-tested). */
export function isWindowLive(item: Windowed, now: Date): boolean {
  return item.is_active && now >= item.start_at && now <= item.end_at;
}

// ---- Featured placements ----

/**
 * Server-side featured-placement price. Pure (unit-tested).
 * Billable days are calendar days started (ceil), minimum 1 day; the daily
 * rate comes from PlatformSetting.featured_placement_daily_rate (never the
 * request body — S4 doctrine: money is computed from server state).
 */
export function featuredPlacementPrice(startAt: Date, endAt: Date, dailyRate: number): { days: number; price: number } {
  const ms = endAt.getTime() - startAt.getTime();
  if (!(ms > 0)) return { days: 0, price: 0 };
  const days = Math.max(1, Math.ceil(ms / 86_400_000));
  const price = Math.round(days * dailyRate * 100) / 100;
  return { days, price };
}

/** Deterministic idempotency reference for a placement purchase window. Pure. */
export function featuredReferenceFor(productId: number, startAt: Date, endAt: Date): string {
  return `FEATURED-${productId}-${startAt.getTime()}-${endAt.getTime()}`;
}

async function resolveFeaturedDailyRate(): Promise<number> {
  // Intentionally NOT wrapped in withTenantContext: platform_settings
  // is platform-global (no tenant_id) — same as branding footer.
  try {
    const row = await prisma.platformSetting.findUnique({ where: { key: 'featured_placement_daily_rate' } });
    const raw = (row?.value as { rate?: unknown } | null)?.rate;
    const n = typeof raw === 'number' ? raw : Number(raw);
    if (Number.isFinite(n) && n > 0) return n;
  } catch { /* fall through to default */ }
  return 1000; // ₦1,000/day default until an admin prices it in settings
}

/** Public quote for the vendor UI — server-priced, no side effects. */
export async function quoteFeaturedPlacement(input: { startAt?: Date; endAt: Date }) {
  // Intentionally NOT wrapped in withTenantContext: only reads
  // platform_settings via resolveFeaturedDailyRate (platform-global).
  const startAt = input.startAt ?? new Date();
  if (input.endAt <= startAt) throw createError(400, 'INVALID_WINDOW', 'endAt must be after startAt');
  const dailyRate = await resolveFeaturedDailyRate();
  const { days, price } = featuredPlacementPrice(startAt, input.endAt, dailyRate);
  return { startAt, endAt: input.endAt, days, dailyRate, price, currency: 'NGN' };
}

export async function listFeatured(opts: { vendorId?: number; activeOnly?: boolean } = {}) {
  // Module 53 — public featured-placement mall (any tenant's slot must show).
  return withTenantContext(monetizationPlatformContext(), async (dbtx) => {
  const prisma = dbtx;
  const where: Record<string, unknown> = {};
  if (opts.vendorId) where.vendor_id = opts.vendorId;
  if (opts.activeOnly) {
    where.is_active = true;
    where.start_at = { lte: new Date() };
    where.end_at = { gte: new Date() };
  }
  return prisma.featuredPlacement.findMany({
    where,
    include: { product: { select: { id: true, name: true, price: true, vendor_id: true } } },
    orderBy: { end_at: 'asc' },
  });
  });
}

/**
 * Purchase a featured placement. Deep Batch 2 (Session 6): the price is
 * computed server-side, the vendor wallet is charged with a guarded
 * conditional debit (S2/S3 certified pattern — same tables, same ledger,
 * never a parallel wallet), and the placement write lives in the SAME
 * transaction as the charge — no paid-less placement, no placement-less
 * charge. Deterministic reference makes retries idempotent.
 */
export async function createFeaturedPlacement(
  vendorId: number,
  input: { productId: number; slot?: string; startAt?: Date; endAt: Date }
) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('monetization.service'), async (dbtx) => {
  const prisma = dbtx;

  const product = await prisma.product.findUnique({ where: { id: input.productId } });
  if (!product || product.vendor_id !== vendorId) {
    throw createError(403, 'FORBIDDEN', 'You can only feature your own products');
  }
  const startAt = input.startAt ?? new Date();
  if (input.endAt <= startAt) throw createError(400, 'INVALID_WINDOW', 'endAt must be after startAt');

  const dailyRate = await resolveFeaturedDailyRate();
  const { days, price } = featuredPlacementPrice(startAt, input.endAt, dailyRate);
  if (!(price > 0)) throw createError(400, 'INVALID_WINDOW', 'Placement window prices to zero');
  const reference = featuredReferenceFor(input.productId, startAt, input.endAt);

  // Idempotent replay: same product + window → original placement (200, no second charge).
  const existingLedger = await prisma.walletLedger.findUnique({ where: { reference } });
  if (existingLedger) {
    const placement = await prisma.featuredPlacement.findUnique({ where: { product_id: input.productId } });
    return { placement, charged: false, idempotentReplay: true, price, days, dailyRate, reference };
  }

  const slot = input.slot ?? 'HOMEPAGE';
  const endAt = input.endAt;
  try {
    const placement = await (async (tx) => {
      const wallet = await tx.wallet.upsert({
        where: { user_id: vendorId },
        update: {},
        create: { user_id: vendorId },
      });
      if (wallet.is_frozen) throw createError(400, 'WALLET_FROZEN', 'Wallet is frozen');
      const available = Math.round((Number(wallet.balance) - Number(wallet.frozen_balance)) * 100) / 100;
      if (price > available) {
        throw createError(400, 'INSUFFICIENT_BALANCE', `Insufficient wallet balance. Available: ₦${available}, required: ₦${price}`);
      }
      const guard = await tx.wallet.updateMany({
        where: {
          id: wallet.id,
          is_frozen: false,
          balance: { gte: Math.round((price + Number(wallet.frozen_balance)) * 100) / 100 },
        },
        data: { balance: { decrement: price } },
      });
      if (guard.count === 0) {
        throw createError(409, 'BALANCE_RACE', 'Balance changed concurrently — retry the purchase');
      }
      const refreshed = await tx.wallet.findUniqueOrThrow({ where: { id: wallet.id } });
      const balanceAfter = Number(refreshed.balance);
      await tx.walletLedger.create({
        data: withTenantId({
          wallet_id: wallet.id,
          type: 'DEBIT',
          category: 'PLATFORM_FEE',
          amount: price,
          balance_before: Math.round((balanceAfter + price) * 100) / 100,
          balance_after: balanceAfter,
          reference,
          description: `Featured placement for product #${input.productId} (${days} day${days === 1 ? '' : 's'})`,
          related_entity: 'featured_placement',
          status: 'COMPLETED',
          metadata: { contra: 'platform_service_revenue', product_id: input.productId, slot, days },
        }),
      });
      return tx.featuredPlacement.upsert({
        where: { product_id: input.productId },
        update: { slot, start_at: startAt, end_at: endAt, paid_amount: price, is_active: true },
        create: {
          product_id: input.productId,
          vendor_id: vendorId,
          slot,
          start_at: startAt,
          end_at: endAt,
          paid_amount: price,
        },
      });
    })(dbtx);

    await prisma.auditLog.create({
    data: withTenantId({
        user_id: vendorId,
        action_type: 'featured_placement_purchase',
        entity_type: 'featured_placement',
        entity_id: placement.id,
        metadata: { product_id: input.productId, slot, days, price, reference },
      }),
    });

    return { placement, charged: true, price, days, dailyRate, reference };
  } catch (err) {
    // Lost uniqueness race on the ledger reference → the twin request already
    // charged + placed; replay idempotently.
    if ((err as { code?: string }).code === 'P2002') {
      const placement = await prisma.featuredPlacement.findUnique({ where: { product_id: input.productId } });
      return { placement, charged: false, idempotentReplay: true, price, days, dailyRate, reference };
    }
    throw err;
  }
  });}

// ---- Banner ads ----

// ============================================================
// Customer Marketplace Experience §6 — admin-managed banners.
// Targeting and ranking are PURE (unit-tested); the DB layer only narrows
// by placement + live window. Expired banners can never reach a customer
// because the window filter is applied in SQL *and* re-asserted here.
// ============================================================

export const BANNER_AUDIENCES = ['ALL', 'NEW_CUSTOMERS', 'RETURNING_CUSTOMERS', 'GUESTS'] as const;
export type BannerAudience = (typeof BANNER_AUDIENCES)[number];

export const BANNER_DESTINATION_TYPES = ['URL', 'PRODUCT', 'VENDOR', 'CATEGORY'] as const;
export type BannerDestinationType = (typeof BANNER_DESTINATION_TYPES)[number];

export interface BannerTargeting {
  target_audience: string;
  target_countries: string[];
  target_states: string[];
  target_cities: string[];
}

export interface BannerViewer {
  /** null = signed-out visitor. */
  audience?: 'NEW_CUSTOMERS' | 'RETURNING_CUSTOMERS' | 'GUESTS' | null;
  country?: string | null;
  state?: string | null;
  city?: string | null;
}

function geoMatches(allowed: string[], value: string | null | undefined): boolean {
  // An empty target list means "no restriction" — the banner is global.
  if (!allowed || allowed.length === 0) return true;
  if (!value) return false; // restricted banner + unknown location → do not serve
  const needle = value.trim().toLowerCase();
  return allowed.some((entry) => entry.trim().toLowerCase() === needle);
}

/**
 * Does this banner target the given viewer? Pure (unit-tested).
 * Audience 'ALL' matches everyone; geographic lists are AND-ed and each
 * empty list is unrestricted.
 */
export function bannerMatchesViewer(banner: BannerTargeting, viewer: BannerViewer = {}): boolean {
  const audience = banner.target_audience || 'ALL';
  if (audience !== 'ALL') {
    const viewerAudience = viewer.audience ?? 'GUESTS';
    if (audience !== viewerAudience) return false;
  }
  return (
    geoMatches(banner.target_countries, viewer.country) &&
    geoMatches(banner.target_states, viewer.state) &&
    geoMatches(banner.target_cities, viewer.city)
  );
}

/**
 * Highest priority first, newest first as the tie-break. Pure (unit-tested).
 * Does not mutate the input array.
 */
export function rankBanners<T extends { priority: number; created_at: Date }>(banners: T[]): T[] {
  return [...banners].sort(
    (a, b) => (b.priority ?? 0) - (a.priority ?? 0) || b.created_at.getTime() - a.created_at.getTime()
  );
}

/**
 * Customer-facing destination for a banner. Pure (unit-tested).
 * Entity destinations resolve to canonical WMPC routes so admins never have
 * to hard-code storefront URLs (§34: no hard-coded outdated URLs).
 */
export function resolveBannerDestination(banner: {
  destination_type: string;
  destination_id: number | null;
  target_url: string;
}): string {
  switch (banner.destination_type) {
    case 'PRODUCT':
      return banner.destination_id ? `/products/${banner.destination_id}` : banner.target_url;
    case 'VENDOR':
      return banner.destination_id ? `/stores/${banner.destination_id}` : banner.target_url;
    case 'CATEGORY':
      return banner.destination_id ? `/search?category=${banner.destination_id}` : banner.target_url;
    default:
      return banner.target_url;
  }
}

/**
 * Public homepage banner feed (§5/§6): live window only, targeted to the
 * viewer, ranked by priority, with resolved destinations.
 */
export async function listCustomerBanners(
  opts: { placement?: string; viewer?: BannerViewer; limit?: number } = {}
) {
  const banners = await listBanners({ activeOnly: true, placement: opts.placement });
  const now = new Date();
  const eligible = banners
    .filter((b) => isWindowLive(b, now))
    .filter((b) => bannerMatchesViewer(b as unknown as BannerTargeting, opts.viewer ?? {}));
  return rankBanners(eligible)
    .slice(0, opts.limit ?? 20)
    .map((b) => ({
      id: b.id,
      title: b.title,
      description: b.description,
      imageUrl: b.image_url,
      placement: b.placement,
      priority: b.priority,
      destinationType: b.destination_type,
      destinationId: b.destination_id,
      href: resolveBannerDestination(b),
      startAt: b.start_at,
      endAt: b.end_at,
    }));
}

export async function listBanners(opts: { activeOnly?: boolean; placement?: string } = {}) {
  // Module 53 — public banner mall + admin console (spans tenants).
  return withTenantContext(monetizationPlatformContext(), async (dbtx) => {
  const prisma = dbtx;
  const where: Record<string, unknown> = {};
  if (opts.placement) where.placement = opts.placement;
  if (opts.activeOnly) {
    where.is_active = true;
    where.start_at = { lte: new Date() };
    where.end_at = { gte: new Date() };
  }
  return prisma.bannerAd.findMany({ where, orderBy: { created_at: 'desc' } });
  });
}

export interface BannerWriteInput {
  title: string;
  imageUrl: string;
  targetUrl: string;
  placement?: string;
  startAt?: Date;
  endAt: Date;
  vendorId?: number;
  description?: string;
  destinationType?: BannerDestinationType;
  destinationId?: number;
  priority?: number;
  targetAudience?: BannerAudience;
  targetCountries?: string[];
  targetStates?: string[];
  targetCities?: string[];
}

/**
 * An entity destination is meaningless without its id — fail closed rather
 * than silently serving a banner that links nowhere. Pure (unit-tested).
 */
export function assertBannerDestination(destinationType: string, destinationId?: number | null): void {
  if (destinationType !== 'URL' && !destinationId) {
    throw createError(400, 'BANNER_DESTINATION_REQUIRED', `destinationId is required for ${destinationType} destinations`);
  }
}

export async function createBanner(creatorId: number, input: BannerWriteInput) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('monetization.service'), async (dbtx) => {
  const prisma = dbtx;

  const startAt = input.startAt ?? new Date();
  if (input.endAt <= startAt) throw createError(400, 'INVALID_WINDOW', 'endAt must be after startAt');
  const destinationType = input.destinationType ?? 'URL';
  assertBannerDestination(destinationType, input.destinationId);
  const banner = await prisma.bannerAd.create({
    data: withTenantId({
      title: input.title,
      image_url: input.imageUrl,
      target_url: input.targetUrl,
      placement: input.placement ?? 'STOREFRONT_TOP',
      start_at: startAt,
      end_at: input.endAt,
      vendor_id: input.vendorId ?? null,
      created_by: creatorId,
      description: input.description ?? null,
      destination_type: destinationType,
      destination_id: input.destinationId ?? null,
      priority: input.priority ?? 0,
      target_audience: input.targetAudience ?? 'ALL',
      target_countries: input.targetCountries ?? [],
      target_states: input.targetStates ?? [],
      target_cities: input.targetCities ?? [],
    }),
  });
  // Step 61 audit row — admin-created monetization inventory.
  await prisma.auditLog.create({
    data: withTenantId({
      user_id: creatorId,
      action_type: 'banner_created',
      entity_type: 'banner_ad',
      entity_id: banner.id,
      metadata: { title: banner.title, placement: banner.placement, start_at: banner.start_at, end_at: banner.end_at },
    }),
  });
  return banner;
  });}

/**
 * Update an existing banner (§6: admins must be able to *manage*, not only
 * create and deactivate). Audited like creation; the active window is
 * re-validated so an edit can never produce end_at <= start_at.
 */
export async function updateBanner(id: number, actorId: number, input: Partial<BannerWriteInput> & { isActive?: boolean }) {
  return withTenantContext(getServiceContext('monetization.service'), async (dbtx) => {
    const prisma = dbtx;
    const existing = await prisma.bannerAd.findUnique({ where: { id } });
    if (!existing) throw createError(404, 'BANNER_NOT_FOUND', 'Banner not found');

    const startAt = input.startAt ?? existing.start_at;
    const endAt = input.endAt ?? existing.end_at;
    if (endAt <= startAt) throw createError(400, 'INVALID_WINDOW', 'endAt must be after startAt');

    const destinationType = input.destinationType ?? existing.destination_type;
    const destinationId = input.destinationId ?? existing.destination_id;
    assertBannerDestination(destinationType, destinationId);

    const banner = await prisma.bannerAd.update({
      where: { id },
      data: {
        ...(input.title !== undefined ? { title: input.title } : {}),
        ...(input.imageUrl !== undefined ? { image_url: input.imageUrl } : {}),
        ...(input.targetUrl !== undefined ? { target_url: input.targetUrl } : {}),
        ...(input.placement !== undefined ? { placement: input.placement } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(input.priority !== undefined ? { priority: input.priority } : {}),
        ...(input.targetAudience !== undefined ? { target_audience: input.targetAudience } : {}),
        ...(input.targetCountries !== undefined ? { target_countries: input.targetCountries } : {}),
        ...(input.targetStates !== undefined ? { target_states: input.targetStates } : {}),
        ...(input.targetCities !== undefined ? { target_cities: input.targetCities } : {}),
        ...(input.isActive !== undefined ? { is_active: input.isActive } : {}),
        destination_type: destinationType,
        destination_id: destinationType === 'URL' ? null : destinationId,
        start_at: startAt,
        end_at: endAt,
      },
    });

    await prisma.auditLog.create({
      data: withTenantId({
        user_id: actorId,
        action_type: 'banner_updated',
        entity_type: 'banner_ad',
        entity_id: banner.id,
        metadata: { title: banner.title, placement: banner.placement, start_at: banner.start_at, end_at: banner.end_at, is_active: banner.is_active },
      }),
    });
    return banner;
  });
}

/**
 * Deactivate a banner (deep Batch 2, Session 6): DELETES are destructive and
 * unauditable; Step 61 requires admin actions be reversible where applicable.
 * The row stays (reversible via reactivation by re-creation or future admin
 * restore), the route keeps its DELETE verb for API compatibility.
 */
export async function deactivateBanner(id: number, actorId?: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('monetization.service'), async (dbtx) => {
  const prisma = dbtx;

  try {
    const banner = await prisma.bannerAd.update({ where: { id }, data: { is_active: false } });
    if (actorId) {
      await prisma.auditLog.create({
    data: withTenantId({
          user_id: actorId,
          action_type: 'banner_deactivated',
          entity_type: 'banner_ad',
          entity_id: banner.id,
          metadata: { title: banner.title, placement: banner.placement },
        }),
      });
    }
    return banner;
  } catch (err) {
    if ((err as { code?: string }).code === 'P2025') throw createError(404, 'BANNER_NOT_FOUND', 'Banner not found');
    throw err;
  }
  });}

/** @deprecated Destructive — superseded by deactivateBanner (kept for potential admin tooling reuse). */
export async function deleteBanner(id: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('monetization.service'), async (dbtx) => {
  const prisma = dbtx;

  try {
    return await prisma.bannerAd.delete({ where: { id } });
  } catch {
    throw createError(404, 'BANNER_NOT_FOUND', 'Banner not found');
  }
  });}

// Re-export Prisma type for callers that build JSON inputs.
export type { Prisma };
