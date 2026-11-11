import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import { PrismaClient, Prisma } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { createError } from '../middleware/errorHandler.js';

const prisma = new PrismaClient(prismaClientOptions());

// ============================================================
// Session 6 — Platform settings (Step 53)
// Key-value global config. Sane defaults are seeded/created lazily so the
// admin panel always has the expected categories present.
// ============================================================

export interface PlatformSettingEntry {
  key: string;
  value: unknown;
  category: string;
}

/** Default platform settings (seeded on first read). Pure (unit-tested shape). */
export function defaultPlatformSettings(): PlatformSettingEntry[] {
  return [
    { key: 'commission_default_rate', value: { rate: 5.0 }, category: 'commerce' },
    { key: 'subscription_pricing', value: { currency: 'NGN', plans: [] }, category: 'commerce' },
    { key: 'maintenance_mode', value: { enabled: false, message: '' }, category: 'operations' },
    { key: 'max_coupon_value', value: { amount: 50000, currency: 'NGN' }, category: 'commerce' },
    { key: 'tax_inclusive_pricing', value: { enabled: false }, category: 'finance' },
    // Session 6 Deep Batch 2 — server-side rate card for featured placement
    // purchases (₦/day). monetization.service reads this; admins reprice here.
    { key: 'featured_placement_daily_rate', value: { rate: 1000, currency: 'NGN' }, category: 'commerce' },
  ];
}

export async function getAllSettings() {
  await ensureDefaults();
  return prisma.platformSetting.findMany({ orderBy: [{ category: 'asc' }, { key: 'asc' }] });
}

export async function getSetting(key: string) {
  return prisma.platformSetting.findUnique({ where: { key } });
}

export async function upsertSetting(adminId: number | null, key: string, value: unknown, category = 'general') {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('platformSetting.service'), async (dbtx) => {
  const prisma = dbtx;

  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw createError(400, 'INVALID_VALUE', 'Setting value must be a JSON object');
  }
  return prisma.platformSetting.upsert({
    where: { key },
    update: { value: value as Prisma.InputJsonValue, category, updated_by: adminId },
    create: { key, value: value as Prisma.InputJsonValue, category, updated_by: adminId },
  });
  });}

/** Ensure the default settings exist (idempotent). */
export async function ensureDefaults(): Promise<void> {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('platformSetting.service'), async (dbtx) => {
  const prisma = dbtx;

  const existing = await prisma.platformSetting.findMany({ select: { key: true } });
  const have = new Set(existing.map((s) => s.key));
  const missing = defaultPlatformSettings().filter((d) => !have.has(d.key));
  if (missing.length === 0) return;
  await prisma.platformSetting.createMany({
    data: missing.map((m) => ({ key: m.key, value: m.value as Prisma.InputJsonValue, category: m.category })),
  });
  });}
