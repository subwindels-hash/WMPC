import { withTenantContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { PrismaClient, Prisma } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { createError } from '../middleware/errorHandler.js';

const prisma = new PrismaClient(prismaClientOptions());

// ============================================================
// Auction Module — platform configuration
// Stored as a single PlatformSetting row (key: 'auction_config')
// so Super Admins control the module through the EXISTING
// platform-setting governance surface. Every value here is a
// ceiling/floor that the auction service enforces server-side;
// none of it is client-trusted.
// ============================================================

export interface AuctionAntiSnipingConfig {
  enabled: boolean;
  window_minutes: number;
  extension_minutes: number;
  max_extensions: number | null;
}

export interface AuctionRateLimitConfig {
  bids_per_minute_per_user: number;
  bids_per_hour_per_user: number;
}

export interface AuctionConfig {
  enabled: boolean;
  enabled_categories: number[];       // empty = all categories eligible
  disabled_categories: number[];
  min_duration_minutes: number;
  max_duration_minutes: number;
  min_bid_increment: number;
  max_bid_increment: number;
  min_start_price: number;
  max_start_price: number;
  reserve_price_allowed: boolean;
  buy_now_allowed: boolean;
  anti_sniping: AuctionAntiSnipingConfig;
  payment_deadline_minutes: number;   // winner payment window
  min_payment_deadline_minutes: number;
  max_payment_deadline_minutes: number;
  bidder_verification_required: boolean; // require verified email to bid
  max_active_auctions_per_vendor: number;
  fallback_to_next_bidder: boolean;   // Scenario E policy
  max_fallback_depth: number;
  tie_break: 'FIRST_ACCEPTED';        // published default tie-break rule
  rate_limits: AuctionRateLimitConfig;
  high_value_bid_amount: number;      // risk-signal threshold (NGN)
  new_account_age_hours: number;      // risk-signal threshold (hours)
}

export const DEFAULT_AUCTION_CONFIG: AuctionConfig = {
  enabled: true,
  enabled_categories: [],
  disabled_categories: [],
  min_duration_minutes: 5,
  max_duration_minutes: 10080, // 7 days
  min_bid_increment: 100,
  max_bid_increment: 1_000_000,
  min_start_price: 100,
  max_start_price: 100_000_000,
  reserve_price_allowed: true,
  buy_now_allowed: true,
  anti_sniping: {
    enabled: true,
    window_minutes: 2,
    extension_minutes: 2,
    max_extensions: 12,
  },
  payment_deadline_minutes: 1440, // 24 h
  min_payment_deadline_minutes: 30,
  max_payment_deadline_minutes: 10080,
  bidder_verification_required: false,
  max_active_auctions_per_vendor: 20,
  fallback_to_next_bidder: true,
  max_fallback_depth: 3,
  tie_break: 'FIRST_ACCEPTED',
  rate_limits: {
    bids_per_minute_per_user: 5,
    bids_per_hour_per_user: 30,
  },
  high_value_bid_amount: 5_000_000,
  new_account_age_hours: 72,
};

export const AUCTION_SETTING_KEY = 'auction_config';

export function auctionConfigContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'auctionConfig.service',
    requestId: undefined,
  };
}

/** Merge a partial admin patch over the defaults (pure). */
export function mergeAuctionConfig(
  base: AuctionConfig,
  patch: Partial<AuctionConfig>
): AuctionConfig {
  const merged: AuctionConfig = { ...base, ...patch };
  if (patch.anti_sniping) {
    merged.anti_sniping = { ...base.anti_sniping, ...patch.anti_sniping };
  }
  if (patch.rate_limits) {
    merged.rate_limits = { ...base.rate_limits, ...patch.rate_limits };
  }
  return merged;
}

/** Clamp + validate a config patch. Pure (unit-tested). */
/** The only keys an admin patch may carry. Anything else is dropped. */
export const AUCTION_CONFIG_KEYS = [
  'enabled',
  'enabled_categories',
  'disabled_categories',
  'min_duration_minutes',
  'max_duration_minutes',
  'min_bid_increment',
  'max_bid_increment',
  'min_start_price',
  'max_start_price',
  'reserve_price_allowed',
  'buy_now_allowed',
  'anti_sniping',
  'payment_deadline_minutes',
  'min_payment_deadline_minutes',
  'max_payment_deadline_minutes',
  'bidder_verification_required',
  'max_active_auctions_per_vendor',
  'fallback_to_next_bidder',
  'max_fallback_depth',
  'tie_break',
  'rate_limits',
  'high_value_bid_amount',
  'new_account_age_hours',
] as const;

export const AUCTION_ANTI_SNIPING_KEYS = [
  'enabled',
  'window_minutes',
  'extension_minutes',
  'max_extensions',
] as const;

export const AUCTION_RATE_LIMIT_KEYS = [
  'bids_per_minute_per_user',
  'bids_per_hour_per_user',
] as const;

/**
 * Clamp + validate a config patch. Pure (unit-tested).
 *
 * Besides range/consistency checks this **whitelists** the patch: unknown
 * keys are dropped rather than merged. The admin screen posts the full
 * effective config back, and without the whitelist any stray field (or the
 * operator's audit `reason`) would be persisted into the stored JSON and
 * become part of the live configuration.
 */
/**
 * Cross-field consistency of a complete configuration object.
 *
 * A PATCH may legitimately carry only one side of a min/max pair — the admin
 * form edits fields independently. Checking only within the patch meant
 * `{ min_duration_minutes: 999999 }` was accepted against a stored
 * max_duration_minutes of 10080, persisting a configuration no auction could
 * satisfy and failing later at creation time with an unrelated message. Every
 * write is therefore re-validated against the MERGED result.
 */
export function validateAuctionConfigValues(
  config: AuctionConfig
): { ok: true } | { ok: false; error: string } {
  const pairs: Array<[keyof AuctionConfig, keyof AuctionConfig]> = [
    ['min_duration_minutes', 'max_duration_minutes'],
    ['min_bid_increment', 'max_bid_increment'],
    ['min_start_price', 'max_start_price'],
    ['min_payment_deadline_minutes', 'max_payment_deadline_minutes'],
  ];
  for (const [minKey, maxKey] of pairs) {
    const min = Number(config[minKey]);
    const max = Number(config[maxKey]);
    if (Number.isFinite(min) && Number.isFinite(max) && min > max) {
      return { ok: false, error: `${String(minKey)} cannot exceed ${String(maxKey)}` };
    }
  }
  if (config.payment_deadline_minutes !== undefined) {
    const deadline = Number(config.payment_deadline_minutes);
    if (Number.isFinite(deadline)) {
      if (deadline < Number(config.min_payment_deadline_minutes)) {
        return { ok: false, error: 'payment_deadline_minutes cannot be below min_payment_deadline_minutes' };
      }
      if (deadline > Number(config.max_payment_deadline_minutes)) {
        return { ok: false, error: 'payment_deadline_minutes cannot exceed max_payment_deadline_minutes' };
      }
    }
  }
  const anti = config.anti_sniping;
  if (anti && anti.enabled) {
    if (Number(anti.window_minutes) <= 0 || Number(anti.extension_minutes) <= 0) {
      return { ok: false, error: 'anti_sniping window_minutes and extension_minutes must be greater than zero when enabled' };
    }
  }
  return { ok: true };
}

export function validateAuctionConfigPatch(
  patch: Partial<AuctionConfig>
): { ok: true; value: Partial<AuctionConfig> } | { ok: false; error: string } {
  const p = patch as Record<string, unknown>;

  const numKeys: (keyof AuctionConfig)[] = [
    'min_duration_minutes', 'max_duration_minutes',
    'min_bid_increment', 'max_bid_increment',
    'min_start_price', 'max_start_price',
    'payment_deadline_minutes', 'min_payment_deadline_minutes',
    'max_payment_deadline_minutes', 'max_active_auctions_per_vendor',
    'max_fallback_depth', 'high_value_bid_amount', 'new_account_age_hours',
  ];
  for (const key of numKeys) {
    const v = p[key];
    if (v !== undefined && (typeof v !== 'number' || !Number.isFinite(v) || v < 0)) {
      return { ok: false, error: `${key} must be a non-negative number` };
    }
  }

  const boolKeys: (keyof AuctionConfig)[] = [
    'enabled', 'reserve_price_allowed', 'buy_now_allowed',
    'bidder_verification_required', 'fallback_to_next_bidder',
  ];
  for (const key of boolKeys) {
    const v = p[key];
    if (v !== undefined && typeof v !== 'boolean') {
      return { ok: false, error: `${key} must be a boolean` };
    }
  }

  for (const key of ['enabled_categories', 'disabled_categories'] as const) {
    const v = p[key];
    if (v !== undefined) {
      if (!Array.isArray(v) || v.some((n) => typeof n !== 'number' || !Number.isInteger(n))) {
        return { ok: false, error: `${key} must be an array of category ids` };
      }
    }
  }

  if (p.min_duration_minutes !== undefined && p.max_duration_minutes !== undefined &&
      Number(p.min_duration_minutes) > Number(p.max_duration_minutes)) {
    return { ok: false, error: 'min_duration_minutes cannot exceed max_duration_minutes' };
  }
  if (p.min_bid_increment !== undefined && p.max_bid_increment !== undefined &&
      Number(p.min_bid_increment) > Number(p.max_bid_increment)) {
    return { ok: false, error: 'min_bid_increment cannot exceed max_bid_increment' };
  }
  if (p.min_start_price !== undefined && p.max_start_price !== undefined &&
      Number(p.min_start_price) > Number(p.max_start_price)) {
    return { ok: false, error: 'min_start_price cannot exceed max_start_price' };
  }
  if (p.min_payment_deadline_minutes !== undefined && p.max_payment_deadline_minutes !== undefined &&
      Number(p.min_payment_deadline_minutes) > Number(p.max_payment_deadline_minutes)) {
    return { ok: false, error: 'min_payment_deadline_minutes cannot exceed max_payment_deadline_minutes' };
  }

  if (p.anti_sniping !== undefined) {
    if (p.anti_sniping === null || typeof p.anti_sniping !== 'object' || Array.isArray(p.anti_sniping)) {
      return { ok: false, error: 'anti_sniping must be an object' };
    }
    const as = p.anti_sniping as Record<string, unknown>;
    if (as.enabled !== undefined && typeof as.enabled !== 'boolean') {
      return { ok: false, error: 'anti_sniping.enabled must be a boolean' };
    }
    if (as.window_minutes !== undefined &&
        (typeof as.window_minutes !== 'number' || as.window_minutes < 0)) {
      return { ok: false, error: 'anti_sniping.window_minutes must be >= 0' };
    }
    if (as.extension_minutes !== undefined &&
        (typeof as.extension_minutes !== 'number' || as.extension_minutes < 0)) {
      return { ok: false, error: 'anti_sniping.extension_minutes must be >= 0' };
    }
    if (as.max_extensions !== undefined && as.max_extensions !== null &&
        (typeof as.max_extensions !== 'number' || as.max_extensions < 0)) {
      return { ok: false, error: 'anti_sniping.max_extensions must be a non-negative integer or null' };
    }
  }

  if (p.rate_limits !== undefined) {
    if (p.rate_limits === null || typeof p.rate_limits !== 'object' || Array.isArray(p.rate_limits)) {
      return { ok: false, error: 'rate_limits must be an object' };
    }
    const rl = p.rate_limits as Record<string, unknown>;
    for (const key of AUCTION_RATE_LIMIT_KEYS) {
      if (rl[key] !== undefined && (typeof rl[key] !== 'number' || (rl[key] as number) < 0)) {
        return { ok: false, error: `rate_limits.${key} must be >= 0` };
      }
    }
  }

  if (p.tie_break !== undefined && p.tie_break !== 'FIRST_ACCEPTED') {
    return { ok: false, error: 'tie_break must be FIRST_ACCEPTED' };
  }

  // Whitelist — unknown keys never reach PlatformSetting.value.
  const value: Record<string, unknown> = {};
  for (const key of AUCTION_CONFIG_KEYS) {
    if (p[key] === undefined) continue;
    if (key === 'anti_sniping') {
      const src = p.anti_sniping as Record<string, unknown>;
      const nested: Record<string, unknown> = {};
      for (const k of AUCTION_ANTI_SNIPING_KEYS) if (src[k] !== undefined) nested[k] = src[k];
      value[key] = nested;
    } else if (key === 'rate_limits') {
      const src = p.rate_limits as Record<string, unknown>;
      const nested: Record<string, unknown> = {};
      for (const k of AUCTION_RATE_LIMIT_KEYS) if (src[k] !== undefined) nested[k] = src[k];
      value[key] = nested;
    } else {
      value[key] = p[key];
    }
  }

  return { ok: true, value: value as Partial<AuctionConfig> };
}

/** Read the live auction configuration (DB row or defaults). */
/**
 * Turn whatever is stored in `PlatformSetting.value` into a usable config.
 *
 * Stored JSON is not automatically trustworthy. A hand-edited row, a partial
 * write from an older version, or `{"enabled": "false"}` — a **string**, which
 * is truthy — must never leave the module looking enabled. Anything that fails
 * validation falls back to the defaults with `enabled: false`: fail closed on
 * the safety switch. Closing, payment expiry and reconciliation keep running
 * because they never read `enabled`.
 */
export function resolveStoredAuctionConfig(
  stored: unknown
): { config: AuctionConfig; valid: boolean; error?: string } {
  if (stored == null) return { config: DEFAULT_AUCTION_CONFIG, valid: true };
  if (typeof stored !== 'object' || Array.isArray(stored)) {
    return {
      config: { ...DEFAULT_AUCTION_CONFIG, enabled: false },
      valid: false,
      error: 'stored config is not an object',
    };
  }
  const validation = validateAuctionConfigPatch(stored as Partial<AuctionConfig>);
  if (!validation.ok) {
    return {
      config: { ...DEFAULT_AUCTION_CONFIG, enabled: false },
      valid: false,
      error: validation.error,
    };
  }
  return { config: mergeAuctionConfig(DEFAULT_AUCTION_CONFIG, validation.value), valid: true };
}

export async function getAuctionConfig(): Promise<AuctionConfig> {
  return withTenantContext(auctionConfigContext(), async (tx) => {
    const row = await tx.platformSetting.findUnique({
      where: { key: AUCTION_SETTING_KEY },
    });
    if (!row) return DEFAULT_AUCTION_CONFIG;
    const resolved = resolveStoredAuctionConfig(row.value);
    if (!resolved.valid) {
      // Loud, because a silently "restored" default would re-enable a module an
      // operator had switched off.
      console.error('[auctionConfig] stored config rejected — failing closed:', resolved.error);
    }
    return resolved.config;
  });
}

/**
 * Update configuration (Super Admin only — RBAC enforced on the
 * route). Validated, then upserted with an audit entry via the
 * caller (adminAudit.service).
 */
export async function updateAuctionConfig(
  adminId: number,
  patch: Partial<AuctionConfig>
): Promise<AuctionConfig> {
  const validation = validateAuctionConfigPatch(patch);
  if (!validation.ok) {
    throw createError(400, 'AUCTION_CONFIG_INVALID', validation.error);
  }
  // PlatformSetting is a platform-global table (no tenant_id column) — run
  // under the explicit platform context so withTenantId cannot try to stamp
  // a tenant onto a row that has no such column.
  return withTenantContext(auctionConfigContext(), async (tx) => {
    const existing = await tx.platformSetting.findUnique({
      where: { key: AUCTION_SETTING_KEY },
    });
    const base = existing
      ? mergeAuctionConfig(DEFAULT_AUCTION_CONFIG, (existing.value ?? {}) as Partial<AuctionConfig>)
      : DEFAULT_AUCTION_CONFIG;
    const next = mergeAuctionConfig(base, validation.value);
    const consistency = validateAuctionConfigValues(next);
    if (!consistency.ok) {
      throw createError(400, 'AUCTION_CONFIG_INVALID', consistency.error);
    }
    const value = {
      key: AUCTION_SETTING_KEY,
      value: next as unknown as Prisma.InputJsonValue,
      category: 'auction',
      updated_by: adminId,
    };
    const saved = existing
      ? await tx.platformSetting.update({ where: { key: AUCTION_SETTING_KEY }, data: value })
      : await tx.platformSetting.create({ data: value });
    return mergeAuctionConfig(DEFAULT_AUCTION_CONFIG, (saved.value ?? {}) as Partial<AuctionConfig>);
  });
}

/** Is a product category allowed to host auctions? Pure. */
export function isCategoryAuctionEligible(
  config: AuctionConfig,
  categoryId: number | null | undefined
): boolean {
  if (config.enabled_categories.length > 0 && categoryId != null) {
    if (!config.enabled_categories.includes(categoryId)) return false;
  }
  if (categoryId != null && config.disabled_categories.includes(categoryId)) return false;
  return true;
}
