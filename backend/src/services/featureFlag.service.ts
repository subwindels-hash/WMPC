import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import { PrismaClient, Prisma } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { createError } from '../middleware/errorHandler.js';

const prisma = new PrismaClient(prismaClientOptions());

// ============================================================
// Session 6 — Feature flag system (Steps 53/61)
// Enable/disable without deploy, percentage rollouts, A/B bucketing.
// ============================================================

/** Deterministic hash → 0..99 for stable per-user bucketing. Pure (unit-tested). */
export function bucketForUser(key: string, userId?: number | string | null): number {
  const id = userId === null || userId === undefined ? 'anon' : String(userId);
  let h = 0;
  const combined = `${key}::${id}`;
  for (let i = 0; i < combined.length; i++) {
    h = (h << 5) - h + combined.charCodeAt(i);
    h |= 0; // force int32
  }
  return Math.abs(h) % 100;
}

/**
 * Resolve whether a flag is active for a given user, accounting for global
 * enable + percentage rollout. Pure (unit-tested).
 */
export function flagActiveFor(
  flag: { enabled: boolean; rollout_percentage: number; key: string },
  userId?: number | string | null
): boolean {
  if (!flag.enabled) return false;
  if (flag.rollout_percentage >= 100) return true;
  if (flag.rollout_percentage <= 0) return false;
  return bucketForUser(flag.key, userId) < flag.rollout_percentage;
}

/** Resolve an A/B variant for a user (stable bucket across the variants). Pure. */
export function variantFor(
  flag: { key: string; ab_variants: unknown },
  userId?: number | string | null
): string | null {
  const variants = (flag.ab_variants as string[] | null) ?? [];
  if (variants.length === 0) return null;
  const bucket = bucketForUser(`${flag.key}:variant`, userId);
  return variants[bucket % variants.length];
}

// ---- Public read (no auth): which flags are on for the caller ----

export async function resolveFlagsForUser(userId?: number | null) {
  const flags = await prisma.featureFlag.findMany({ where: { enabled: true } });
  const result: Record<string, boolean> = {};
  for (const f of flags) {
    result[f.key] = flagActiveFor(f, userId);
  }
  return result;
}

// ---- Admin CRUD ----

export async function listFlags() {
  return prisma.featureFlag.findMany({ orderBy: { key: 'asc' } });
}

export async function upsertFlag(
  adminId: number,
  input: { key: string; label: string; description?: string; enabled?: boolean; rolloutPercentage?: number; abVariants?: string[] }
) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('featureFlag.service'), async (dbtx) => {
  const prisma = dbtx;

  if (input.rolloutPercentage !== undefined && (input.rolloutPercentage < 0 || input.rolloutPercentage > 100)) {
    throw createError(400, 'INVALID_ROLLOUT', 'rolloutPercentage must be 0–100');
  }
  return prisma.featureFlag.upsert({
    where: { key: input.key },
    update: {
      label: input.label,
      description: input.description,
      ...(input.enabled !== undefined ? { enabled: input.enabled } : {}),
      ...(input.rolloutPercentage !== undefined ? { rollout_percentage: input.rolloutPercentage } : {}),
      ...(input.abVariants !== undefined ? { ab_variants: input.abVariants as Prisma.InputJsonValue } : {}),
      updated_by: adminId,
    },
    create: {
      key: input.key,
      label: input.label,
      description: input.description,
      enabled: input.enabled ?? false,
      rollout_percentage: input.rolloutPercentage ?? 0,
      ab_variants: (input.abVariants ?? []) as Prisma.InputJsonValue,
      updated_by: adminId,
    },
  });
  });}

export async function deleteFlag(key: string) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('featureFlag.service'), async (dbtx) => {
  const prisma = dbtx;

  try {
    return await prisma.featureFlag.delete({ where: { key } });
  } catch {
    throw createError(404, 'FLAG_NOT_FOUND', 'Feature flag not found');
  }
  });}
