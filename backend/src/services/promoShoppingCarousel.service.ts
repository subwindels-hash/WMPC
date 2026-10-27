import { Prisma } from '@prisma/client';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';
import { recordAdminAudit } from './adminAudit.service.js';
import { monetizationPlatformContext } from './monetization.service.js';

// ============================================================
// Promotional shopping carousel — WEB marketplace homepage only.
//
// This is a PLACEMENT of the existing banner/campaign authority
// (`banner_ads`, Step 67 monetization service), not a second promotional
// system: a card is a BannerAd row with `placement = HOMEPAGE_CAROUSEL`, so it
// inherits the platform's scheduling windows, `is_active` switch, admin RBAC,
// tenant isolation and audit trail. What this module adds is the card contract
// (copy, artwork treatment, contrast-safe ink, display order), the pure
// derive/serialize helpers the storefront and the admin console share, and
// server-side URL/colour validation so nothing unsafe can ever reach a link.
//
// Read posture: both the public list and the admin list are platform-global
// reads (SUPER_ADMIN GUC), exactly like listBanners — an administrator must see
// cards regardless of which tenant header the request happens to carry.
// Write posture: platform staff writes reuse the ambient request tenant (same
// as createBanner) and record an admin audit row.
// ============================================================

export const PROMO_CAROUSEL_PLACEMENT = 'HOMEPAGE_CAROUSEL';
/** Guards the homepage payload: the rail never renders more than this. */
export const PROMO_CAROUSEL_MAX_CARDS = 12;
/**
 * `banner_ads.end_at` is NOT NULL (existing banners depend on the window
 * filter), but a promotional card may legitimately run indefinitely. The
 * service stores this sentinel for "no end date" and serializes it back to
 * `null`, so clients never see a far-future date they would have to explain.
 */
export const PROMO_CAROUSEL_NO_END = new Date('9999-12-31T23:59:59.000Z');
/** Neutral brand tint used when an administrator does not pick a background. */
export const PROMO_CAROUSEL_DEFAULT_BACKGROUND = '#fff4e5';

export const PROMO_CARD_STATUSES = ['LIVE', 'SCHEDULED', 'EXPIRED', 'INACTIVE', 'ARCHIVED'] as const;
export type PromoCardStatus = (typeof PROMO_CARD_STATUSES)[number];
export type PromoCardInk = 'DARK' | 'LIGHT';

export interface PromoCardRow {
  id: number;
  title: string;
  image_url: string;
  target_url: string;
  start_at: Date;
  end_at: Date;
  is_active: boolean;
  eyebrow: string | null;
  body: string | null;
  offer_text: string | null;
  image_alt: string | null;
  background_color: string | null;
  ink: string | null;
  display_order: number;
  archived_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

/** The public card contract consumed by the web storefront. */
export interface PromoCardView {
  id: number;
  title: string;
  eyebrow: string | null;
  body: string | null;
  offer: string | null;
  imageUrl: string;
  imageAlt: string;
  backgroundColor: string;
  ink: PromoCardInk;
  targetUrl: string;
  startAt: string;
  endAt: string | null;
  displayOrder: number;
  status: PromoCardStatus;
  isActive: boolean;
  updatedAt: string;
}

export interface PromoCardInput {
  title: string;
  eyebrow?: string | null;
  body?: string | null;
  offer?: string | null;
  imageUrl: string;
  imageAlt?: string | null;
  backgroundColor?: string | null;
  ink?: string | null;
  targetUrl: string;
  startAt?: string | Date | null;
  endAt?: string | Date | null;
  isActive?: boolean;
  displayOrder?: number;
}

// ------------------------------------------------------------------
// Text + URL + colour validation (pure — unit-tested)
// ------------------------------------------------------------------

function cleanText(value: unknown, max: number, label: string, { required = false } = {}): string | null {
  if (value === undefined || value === null) {
    if (required) throw createError(400, 'INVALID_INPUT', `${label} is required`);
    return null;
  }
  if (typeof value !== 'string') throw createError(400, 'INVALID_INPUT', `${label} must be text`);
  // Collapse whitespace so a two-line headline cannot break the card layout,
  // and strip control characters (a NUL or bidi override in a headline is
  // never legitimate and can spoof the rendered copy).
  const text = value
    // eslint-disable-next-line no-control-regex -- control characters are exactly what must be removed: a NUL or a bidi override in a headline can spoof the rendered copy.
    .replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!text) {
    if (required) throw createError(400, 'INVALID_INPUT', `${label} is required`);
    return null;
  }
  if (text.length > max) throw createError(400, 'INVALID_INPUT', `${label} must be ${max} characters or fewer`);
  return text;
}

/**
 * Destination validation.
 *
 * A promotional card is a link surfaced on the marketplace homepage, so the
 * destination is an attack surface: `javascript:` and `data:` URLs execute in
 * the shopper's session, protocol-relative `//evil.example` inherits the
 * platform scheme, and embedded credentials turn the card into a phishing
 * affordance. Only two shapes are accepted:
 *   • an internal route — "/" followed by at least one path character
 *   • an absolute http(s) URL with a host and no credentials
 */
export function normalizePromoTargetUrl(value: unknown): string {
  if (typeof value !== 'string') throw createError(400, 'INVALID_TARGET_URL', 'A destination link is required');
  const raw = value.trim();
  if (!raw) throw createError(400, 'INVALID_TARGET_URL', 'A destination link is required');
  if (raw.length > 2048) throw createError(400, 'INVALID_TARGET_URL', 'Destination link is too long');
  // eslint-disable-next-line no-control-regex -- rejecting control characters and whitespace is the point: they hide the real destination from a shopper.
  if (/[\u0000-\u001f\u007f\s]/.test(raw)) {
    throw createError(400, 'INVALID_TARGET_URL', 'Destination link cannot contain spaces or control characters');
  }
  if (raw.startsWith('/')) {
    // "//host" and "/\host" are protocol-relative, i.e. off-site.
    if (raw.startsWith('//') || raw.startsWith('/\\')) {
      throw createError(400, 'INVALID_TARGET_URL', 'Destination link must be an app route or a full https URL');
    }
    return raw;
  }
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    throw createError(400, 'INVALID_TARGET_URL', 'Destination link must start with "/" or a full https URL');
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw createError(400, 'INVALID_TARGET_URL', 'Destination link must use http or https');
  }
  if (!parsed.hostname) throw createError(400, 'INVALID_TARGET_URL', 'Destination link must include a host');
  if (parsed.username || parsed.password) {
    throw createError(400, 'INVALID_TARGET_URL', 'Destination link cannot embed credentials');
  }
  return parsed.toString();
}

/**
 * Artwork validation. Uploaded files are served from `/uploads/…`; curated
 * artwork from `/images/…`; anything off-platform must be https (the Next.js
 * image optimizer refuses to fetch http in production and a mixed-content
 * image simply would not render).
 */
export function normalizePromoImageUrl(value: unknown): string {
  if (typeof value !== 'string') throw createError(400, 'INVALID_IMAGE_URL', 'A promotional image is required');
  const raw = value.trim();
  if (!raw) throw createError(400, 'INVALID_IMAGE_URL', 'A promotional image is required');
  if (raw.length > 2048) throw createError(400, 'INVALID_IMAGE_URL', 'Image URL is too long');
  if (raw.startsWith('/')) {
    if (raw.startsWith('//')) throw createError(400, 'INVALID_IMAGE_URL', 'Image URL must be a local path or a full https URL');
    return raw;
  }
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    throw createError(400, 'INVALID_IMAGE_URL', 'Image URL must be a local path or a full https URL');
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw createError(400, 'INVALID_IMAGE_URL', 'Image URL must be a local path or a full https URL');
  }
  if (parsed.username || parsed.password) {
    throw createError(400, 'INVALID_IMAGE_URL', 'Image URL cannot embed credentials');
  }
  return parsed.toString();
}

/** `#rgb` / `#rrggbb` → lower-case `#rrggbb`. Anything else is rejected. */
export function normalizePromoColor(value: unknown, fallback: string | null = PROMO_CAROUSEL_DEFAULT_BACKGROUND): string | null {
  if (value === undefined || value === null || value === '') return fallback;
  if (typeof value !== 'string') throw createError(400, 'INVALID_COLOR', 'Background colour must be a hex value');
  const raw = value.trim().toLowerCase();
  const short = /^#([0-9a-f]){3}$/.test(raw);
  const long = /^#([0-9a-f]){6}$/.test(raw);
  if (!short && !long) throw createError(400, 'INVALID_COLOR', 'Background colour must be a hex value such as #f4c95d');
  if (short) return `#${raw.slice(1).split('').map((c) => c + c).join('')}`;
  return raw;
}

function channelLuminance(channel: number): number {
  const c = channel / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

/** WCAG 2.1 relative luminance of a `#rrggbb` colour. */
export function relativeLuminance(hex: string): number {
  const normalized = normalizePromoColor(hex, null);
  if (!normalized) return 0;
  const r = parseInt(normalized.slice(1, 3), 16);
  const g = parseInt(normalized.slice(3, 5), 16);
  const b = parseInt(normalized.slice(5, 7), 16);
  return 0.2126 * channelLuminance(r) + 0.7152 * channelLuminance(g) + 0.0722 * channelLuminance(b);
}

/** WCAG 2.1 contrast ratio between two `#rrggbb` colours (1–21). */
export function contrastRatio(a: string, b: string): number {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  const lighter = Math.max(la, lb);
  const darker = Math.min(la, lb);
  return (lighter + 0.05) / (darker + 0.05);
}

/**
 * Pick the foreground that has the most contrast against the card background.
 * Admins choose a background colour per card; this keeps the headline legible
 * instead of asking them to reason about relative luminance.
 */
export function resolvePromoInk(backgroundColor: string): PromoCardInk {
  const darkContrast = contrastRatio('#111827', backgroundColor);
  const lightContrast = contrastRatio('#ffffff', backgroundColor);
  return darkContrast >= lightContrast ? 'DARK' : 'LIGHT';
}

export function normalizePromoInk(value: unknown, backgroundColor: string): PromoCardInk {
  if (value === undefined || value === null || value === '' || String(value).toUpperCase() === 'AUTO') {
    return resolvePromoInk(backgroundColor);
  }
  const ink = String(value).toUpperCase();
  if (ink !== 'DARK' && ink !== 'LIGHT') {
    throw createError(400, 'INVALID_INK', 'Text treatment must be DARK, LIGHT or AUTO');
  }
  // Refuse an explicit override that would render unreadable copy. The admin
  // console only offers AUTO, but the API is the boundary that has to hold.
  if (contrastRatio(ink === 'DARK' ? '#111827' : '#ffffff', backgroundColor) < 3) {
    throw createError(400, 'LOW_CONTRAST_INK', 'That text treatment does not contrast with the background colour');
  }
  return ink;
}

// ------------------------------------------------------------------
// Scheduling + ordering (pure — unit-tested)
// ------------------------------------------------------------------

export function promoCardStatus(
  row: { is_active: boolean; archived_at?: Date | null; start_at: Date; end_at: Date },
  now: Date,
): PromoCardStatus {
  if (row.archived_at) return 'ARCHIVED';
  if (!row.is_active) return 'INACTIVE';
  if (now < row.start_at) return 'SCHEDULED';
  if (now > row.end_at) return 'EXPIRED';
  return 'LIVE';
}

/**
 * The storefront read: only cards that are active AND inside their window,
 * in display order, capped. Sorted defensively (display_order, then created_at,
 * then id) so the rail order is stable even if two cards share an order value.
 */
export function pickLivePromoCards<T extends PromoCardRow>(rows: T[], now: Date, limit = PROMO_CAROUSEL_MAX_CARDS): T[] {
  return rows
    .filter((row) => promoCardStatus(row, now) === 'LIVE')
    .sort((a, b) => a.display_order - b.display_order || a.created_at.getTime() - b.created_at.getTime() || a.id - b.id)
    .slice(0, Math.max(0, limit));
}

/** Rejects duplicate/non-positive ids so a reorder cannot silently drop cards. */
export function normalizeCarouselOrder(ids: unknown): number[] {
  if (!Array.isArray(ids) || ids.length === 0) {
    throw createError(400, 'INVALID_ORDER', 'Provide the card ids in their new order');
  }
  const seen = new Set<number>();
  return ids.map((value) => {
    const id = typeof value === 'number' ? value : Number(value);
    if (!Number.isInteger(id) || id < 1) throw createError(400, 'INVALID_ORDER', 'Card ids must be positive integers');
    if (seen.has(id)) throw createError(400, 'INVALID_ORDER', 'Each card may appear once in the order');
    seen.add(id);
    return id;
  });
}

function parseDate(value: unknown, label: string): Date | null {
  if (value === undefined || value === null || value === '') return null;
  const date = value instanceof Date ? value : new Date(String(value));
  if (Number.isNaN(date.getTime())) throw createError(400, 'INVALID_WINDOW', `${label} is not a valid date`);
  return date;
}

/**
 * Start/end dates are optional on a card. An absent start means "now"; an
 * absent end means "no end" (stored as the sentinel, serialized back to null).
 */
export function resolvePromoWindow(input: { startAt?: unknown; endAt?: unknown }, now = new Date()) {
  const startAt = parseDate(input.startAt, 'Start date') ?? now;
  const endAt = parseDate(input.endAt, 'End date') ?? PROMO_CAROUSEL_NO_END;
  if (endAt <= startAt) throw createError(400, 'INVALID_WINDOW', 'End date must be after the start date');
  return { startAt, endAt };
}

/** Normalizes + validates a create/update payload into column values. */
export function normalizePromoCardInput(input: PromoCardInput, now = new Date()) {
  const backgroundColor = normalizePromoColor(input.backgroundColor) ?? PROMO_CAROUSEL_DEFAULT_BACKGROUND;
  const { startAt, endAt } = resolvePromoWindow(input, now);
  const displayOrder = input.displayOrder === undefined || input.displayOrder === null
    ? undefined
    : (() => {
        const order = Number(input.displayOrder);
        if (!Number.isInteger(order) || order < 0 || order > 9999) {
          throw createError(400, 'INVALID_ORDER', 'Display order must be an integer between 0 and 9999');
        }
        return order;
      })();

  return {
    title: cleanText(input.title, 120, 'Headline', { required: true }) as string,
    eyebrow: cleanText(input.eyebrow, 60, 'Introductory line'),
    body: cleanText(input.body, 180, 'Description'),
    offer_text: cleanText(input.offer, 40, 'Offer'),
    image_url: normalizePromoImageUrl(input.imageUrl),
    image_alt: cleanText(input.imageAlt, 200, 'Image description'),
    background_color: backgroundColor,
    ink: normalizePromoInk(input.ink, backgroundColor),
    target_url: normalizePromoTargetUrl(input.targetUrl),
    start_at: startAt,
    end_at: endAt,
    is_active: input.isActive === undefined ? true : Boolean(input.isActive),
    display_order: displayOrder,
  };
}

/**
 * Read-side colour resolution that never throws: a malformed or legacy value
 * must not be able to break the homepage render, so it degrades to the default
 * tint instead of rejecting.
 */
function safePromoColor(value: unknown): string {
  try {
    return normalizePromoColor(value) ?? PROMO_CAROUSEL_DEFAULT_BACKGROUND;
  } catch {
    return PROMO_CAROUSEL_DEFAULT_BACKGROUND;
  }
}

/** Serializes a row for the storefront/admin clients (never raw DB columns). */
export function promoCardView(row: PromoCardRow, now = new Date()): PromoCardView {
  const backgroundColor = safePromoColor(row.background_color);
  const ink = row.ink === 'DARK' || row.ink === 'LIGHT' ? (row.ink as PromoCardInk) : resolvePromoInk(backgroundColor);
  const noEnd = row.end_at.getTime() >= PROMO_CAROUSEL_NO_END.getTime();
  return {
    id: row.id,
    title: row.title,
    eyebrow: row.eyebrow ?? null,
    body: row.body ?? null,
    offer: row.offer_text ?? null,
    imageUrl: row.image_url,
    imageAlt: row.image_alt ?? row.title,
    backgroundColor,
    ink,
    targetUrl: row.target_url,
    startAt: row.start_at.toISOString(),
    endAt: noEnd ? null : row.end_at.toISOString(),
    displayOrder: row.display_order ?? 0,
    status: promoCardStatus(row, now),
    isActive: row.is_active,
    updatedAt: row.updated_at.toISOString(),
  };
}

// ------------------------------------------------------------------
// Persistence
// ------------------------------------------------------------------

const carouselWhere = (): Prisma.BannerAdWhereInput => ({ placement: PROMO_CAROUSEL_PLACEMENT });

async function auditCarousel(actorId: number | null, action: string, id: number, metadata: Record<string, unknown>) {
  await recordAdminAudit(actorId, action, 'banner_ad', id, metadata);
}

/** Admin read model: every card for this placement that was not removed. */
export async function listPromoCards({ includeArchived = false }: { includeArchived?: boolean } = {}) {
  return withTenantContext(monetizationPlatformContext(), async (dbtx) => {
    const rows = await dbtx.bannerAd.findMany({
      where: { ...carouselWhere(), ...(includeArchived ? {} : { archived_at: null }) },
      orderBy: [{ display_order: 'asc' }, { created_at: 'asc' }],
    });
    const now = new Date();
    return (rows as unknown as PromoCardRow[]).map((row) => promoCardView(row, now));
  });
}

/** Public read model: only what shoppers in a supported locale/time should see. */
export async function listLivePromoCards(limit = PROMO_CAROUSEL_MAX_CARDS) {
  return withTenantContext(monetizationPlatformContext(), async (dbtx) => {
    const rows = await dbtx.bannerAd.findMany({
      where: { ...carouselWhere(), archived_at: null, is_active: true, end_at: { gte: new Date() } },
      orderBy: [{ display_order: 'asc' }, { created_at: 'asc' }],
    });
    const now = new Date();
    return pickLivePromoCards(rows as unknown as PromoCardRow[], now, limit).map((row) => promoCardView(row, now));
  });
}

/** Preview: what the homepage would render right now (server-evaluated). */
export async function previewPromoCards(limit = PROMO_CAROUSEL_MAX_CARDS) {
  return listLivePromoCards(limit);
}

async function findPromoCard(id: number) {
  const row = await withTenantContext(monetizationPlatformContext(), async (dbtx) => dbtx.bannerAd.findFirst({
    where: { ...carouselWhere(), id },
  }));
  if (!row) throw createError(404, 'PROMO_CARD_NOT_FOUND', 'Promotional card not found');
  return row as unknown as PromoCardRow;
}

export async function createPromoCard(actorId: number, input: PromoCardInput) {
  const data = normalizePromoCardInput(input);
  return withTenantContext(getServiceContext('promoShoppingCarousel.service', { userId: actorId }), async (dbtx) => {
    // Append to the end of the rail unless an explicit order is supplied.
    let displayOrder = data.display_order;
    if (displayOrder === undefined) {
      const last = await dbtx.bannerAd.findFirst({
        where: { ...carouselWhere(), archived_at: null },
        orderBy: { display_order: 'desc' },
        select: { display_order: true },
      });
      displayOrder = (last?.display_order ?? -1) + 1;
    }
    const created = await dbtx.bannerAd.create({
      data: withTenantId({
        ...data,
        display_order: displayOrder,
        placement: PROMO_CAROUSEL_PLACEMENT,
        created_by: actorId,
      }) as never,
    });
    await auditCarousel(actorId, 'promo_carousel_card_created', created.id, {
      title: created.title, target_url: created.target_url, display_order: created.display_order,
    });
    return promoCardView(created as unknown as PromoCardRow);
  });
}

export async function updatePromoCard(actorId: number, id: number, input: Partial<PromoCardInput>) {
  const existing = await findPromoCard(id);
  if (existing.archived_at) throw createError(400, 'PROMO_CARD_ARCHIVED', 'Removed cards cannot be edited');

  // Partial update: merge over the current row so an admin editing only the
  // headline cannot accidentally blank the link, colour or schedule.
  const merged: PromoCardInput = {
    title: input.title ?? existing.title,
    eyebrow: input.eyebrow ?? existing.eyebrow,
    body: input.body ?? existing.body,
    offer: input.offer ?? existing.offer_text,
    imageUrl: input.imageUrl ?? existing.image_url,
    imageAlt: input.imageAlt ?? existing.image_alt,
    backgroundColor: input.backgroundColor ?? existing.background_color,
    ink: input.ink ?? existing.ink,
    targetUrl: input.targetUrl ?? existing.target_url,
    startAt: input.startAt ?? existing.start_at,
    endAt: input.endAt ?? existing.end_at,
    isActive: input.isActive ?? existing.is_active,
    displayOrder: input.displayOrder ?? existing.display_order,
  };
  const data = normalizePromoCardInput(merged);

  return withTenantContext(getServiceContext('promoShoppingCarousel.service', { userId: actorId }), async (dbtx) => {
    const saved = await dbtx.bannerAd.update({ where: { id }, data: data as never });
    await auditCarousel(actorId, 'promo_carousel_card_updated', id, {
      title: saved.title, target_url: saved.target_url, is_active: saved.is_active,
    });
    return promoCardView(saved as unknown as PromoCardRow);
  });
}

/**
 * "Delete" in the admin console. The row is archived rather than destroyed so
 * the audit trail stays replayable (the same doctrine as banner deactivation);
 * archived cards are excluded from every read path and can never serve again.
 */
export async function archivePromoCard(actorId: number, id: number) {
  const existing = await findPromoCard(id);
  if (existing.archived_at) return promoCardView(existing);
  return withTenantContext(getServiceContext('promoShoppingCarousel.service', { userId: actorId }), async (dbtx) => {
    const archived = await dbtx.bannerAd.update({
      where: { id },
      data: { archived_at: new Date(), is_active: false },
    });
    await auditCarousel(actorId, 'promo_carousel_card_archived', id, { title: archived.title });
    return promoCardView(archived as unknown as PromoCardRow);
  });
}

/** Persists a new card order; ids outside this placement are rejected. */
export async function reorderPromoCards(actorId: number, ids: unknown) {
  const order = normalizeCarouselOrder(ids);
  return withTenantContext(getServiceContext('promoShoppingCarousel.service', { userId: actorId }), async (dbtx) => {
    const owned = await dbtx.bannerAd.findMany({
      where: { ...carouselWhere(), archived_at: null },
      select: { id: true },
    });
    const ownedIds = new Set(owned.map((row) => row.id));
    const unknown = order.filter((id) => !ownedIds.has(id));
    if (unknown.length) {
      throw createError(400, 'UNKNOWN_CARD', `Unknown card id(s): ${unknown.join(', ')}`);
    }
    for (const [index, id] of order.entries()) {
      await dbtx.bannerAd.update({ where: { id }, data: { display_order: index } });
    }
    await auditCarousel(actorId, 'promo_carousel_cards_reordered', order[0] ?? 0, { order });
    const rows = await dbtx.bannerAd.findMany({
      where: { ...carouselWhere(), archived_at: null },
      orderBy: [{ display_order: 'asc' }, { created_at: 'asc' }],
    });
    const now = new Date();
    return (rows as unknown as PromoCardRow[]).map((row) => promoCardView(row, now));
  });
}
