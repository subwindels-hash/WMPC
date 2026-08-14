import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import { authIdentityContext } from './auth.service.js';
import { PrismaClient, Prisma } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { createError } from '../middleware/errorHandler.js';
import { recordAdminAudit } from './adminAudit.service.js';

const prisma = new PrismaClient(prismaClientOptions());

// ============================================================
// Session 4 — Vendor Store Settings service (Step 31, spec §14)
// Every vendor has all 12 categories configured with sane defaults.
// Stored as one JSON blob keyed by StoreSettingCategory so the schema can
// evolve additively. The `delivery` category hosts the location control
// panel config consumed by the Session 10 Location Control Module — a seam,
// not a parallel geography system.
// ============================================================

// The 12 mandatory categories (mirrors StoreSettingCategory enum).
export const STORE_SETTING_CATEGORIES = [
  'CUSTOM_DOMAIN',
  'GENERAL',
  'CHARGES',
  'PROFILE',
  'EMAIL_PREFERENCES',
  'CURRENCY',
  'DELIVERY',
  'STORE_DESIGN',
  'SUPPORT_CHANNELS',
  'LEGAL_PAGES',
  'PAYOUT',
  'PASSWORD',
] as const;

export type StoreSettingCategoryKey = (typeof STORE_SETTING_CATEGORIES)[number];

export function isStoreSettingCategory(key: string): key is StoreSettingCategoryKey {
  return (STORE_SETTING_CATEGORIES as readonly string[]).includes(key);
}

/**
 * Sane defaults for every category. Pure function (unit-tested) — also used
 * to backfill missing keys on read so partial DB blobs are always complete.
 */
export function defaultStoreSettings(): Record<StoreSettingCategoryKey, Record<string, unknown>> {
  return {
    CUSTOM_DOMAIN: { domain: '', verified: false, status: 'none' },
    GENERAL: { store_name: '', tagline: '', what_are_you_selling: '' },
    CHARGES: { show_tax_breakdown: true, show_shipping_estimate: true, include_commission_in_price: false },
    PROFILE: { logo_url: '', description: '', contact_email: '', kyc_status: 'pending' },
    EMAIL_PREFERENCES: { transactional: true, marketing: false, order_updates: true },
    CURRENCY: { primary: 'NGN', supported: ['NGN', 'USD'], auto_convert: false },
    // Location Control Panel seam (Session 10 plugs into these values):
    DELIVERY: {
      shipping_mode: 'STANDARD', // STANDARD | LOCAL_ONLY | INTERNATIONAL
      local_radius_km: null,
      shipping_zones: [], // [{ country: 'NG', rate: 0, days_min: 1, days_max: 3 }] — Session 10 engine
      display_locations: { worldwide: true, includes: [], excludes: [] }, // Session 10 display filtering
      free_shipping_threshold: null,
    },
    STORE_DESIGN: { theme: 'light', primary_color: '#4f46e5', banner_url: '', layout: 'grid' },
    SUPPORT_CHANNELS: { phone: '', email: '', chat_enabled: true, socials: [] },
    LEGAL_PAGES: { terms_url: '', privacy_url: '', refund_policy_url: '' },
    PAYOUT: { method: '', bank_name: '', account_number: '', schedule: 'WEEKLY' },
    PASSWORD: { last_changed_at: null, two_factor_enabled: false },
  };
}

/**
 * Merge a stored (possibly partial) blob over the defaults so every read
 * returns a fully-populated 12-category object. Pure function (unit-tested).
 */
export function buildStoreSettings(
  stored: Record<string, unknown> | null | undefined
): Record<StoreSettingCategoryKey, Record<string, unknown>> {
  const base = defaultStoreSettings();
  if (!stored || typeof stored !== 'object') return base;
  const merged = { ...base };
  for (const key of STORE_SETTING_CATEGORIES) {
    const incoming = (stored as Record<string, unknown>)[key];
    if (incoming && typeof incoming === 'object' && !Array.isArray(incoming)) {
      merged[key] = { ...(base[key] as Record<string, unknown>), ...(incoming as Record<string, unknown>) };
    }
  }
  return merged;
}

/** Ensure the caller is a vendor and return their user id (ownership scope). */
async function assertVendor(userId: number): Promise<void> {
  // Module 15 — identity read is platform-level (module 12 doctrine).
  const user = await withTenantContext(authIdentityContext(), async (dbtx) =>
    dbtx.user.findUnique({
      where: { id: userId },
      select: { role: { select: { name: true } } },
    }),
  );
  if (!user || user.role.name !== 'VENDOR') {
    throw createError(403, 'NOT_VENDOR', 'Only vendor accounts can manage store settings');
  }
}

/** Get (or lazily create with defaults) a vendor's store settings. */
export async function getStoreSettings(vendorId: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('vendorStore.service'), async (dbtx) => {
  const prisma = dbtx;

  await assertVendor(vendorId);
  let row = await prisma.vendorStoreSetting.findUnique({ where: { vendor_id: vendorId } });
  if (!row) {
    row = await prisma.vendorStoreSetting.create({
    data: withTenantId({ vendor_id: vendorId, settings: defaultStoreSettings() as unknown as Prisma.InputJsonValue }),
    });
  }
  return {
    vendorId: row.vendor_id,
    categories: buildStoreSettings(row.settings as Record<string, unknown>),
    updatedAt: row.updated_at,
  };
  });}

/**
 * Upsert store settings. Accepts either a full { categories } blob or a
 * single-category patch { category, value }. Records an audit-log entry on
 * every change. Returns the fully-merged settings.
 */
export async function updateStoreSettings(
  vendorId: number,
  changedBy: number,
  input: { categories?: Record<string, unknown>; category?: string; value?: Record<string, unknown> }
) {
  // Module 8/phase 3 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('vendorStore.service'), async (dbtx) => {
  const prisma = dbtx;

  await assertVendor(vendorId);

  let patch: Record<string, unknown> = {};
  if (input.category) {
    if (!isStoreSettingCategory(input.category)) {
      throw createError(400, 'INVALID_CATEGORY', `Unknown store setting category: ${input.category}`);
    }
    if (!input.value || typeof input.value !== 'object' || Array.isArray(input.value)) {
      throw createError(400, 'INVALID_VALUE', 'Category value must be a JSON object');
    }
    patch = { [input.category]: input.value };
  } else if (input.categories && typeof input.categories === 'object') {
    // Validate keys; ignore unknown ones (additive/forward-compatible).
    patch = {};
    for (const [k, v] of Object.entries(input.categories)) {
      if (isStoreSettingCategory(k) && v && typeof v === 'object' && !Array.isArray(v)) {
        patch[k] = v;
      }
    }
  } else {
    throw createError(400, 'INVALID_INPUT', 'Provide either categories or { category, value }');
  }

  const existing = await prisma.vendorStoreSetting.findUnique({ where: { vendor_id: vendorId } });
  const merged = buildStoreSettings({
    ...(existing?.settings as Record<string, unknown> | undefined),
    ...patch,
  });

  const row = await prisma.vendorStoreSetting.upsert({
    where: { vendor_id: vendorId },
    update: { settings: merged as unknown as Prisma.InputJsonValue },
    create: { vendor_id: vendorId, settings: merged as unknown as Prisma.InputJsonValue },
  });

  await prisma.auditLog.create({
    data: withTenantId({
      user_id: changedBy,
      role: 'VENDOR',
      action_type: 'update_store_settings',
      entity_type: 'vendor_store_setting',
      entity_id: vendorId,
      metadata: { categories: Object.keys(patch) },
    }),
  });

  return {
    vendorId: row.vendor_id,
    categories: buildStoreSettings(row.settings as Record<string, unknown>),
    updatedAt: row.updated_at,
  };
  });}
