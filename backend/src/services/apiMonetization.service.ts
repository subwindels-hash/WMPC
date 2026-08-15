import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';

const prisma = new PrismaClient(prismaClientOptions());

// ------------------------------------------------------------------
// Module 53 (2026-08-12) — Monetization read posture.
// listApiMonetizations / getApiMonetization / getApiMonetizationByApiId
// are PUBLIC read-only routes (GET /api-monetization*). api_id is
// unique. Constructed directly (ambient ALS always wins inside
// getServiceContext).
// ------------------------------------------------------------------
export function apiMonetizationPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'apiMonetization.public',
    requestId: undefined,
  };
}

// ============================================================
// API Monetization Module
// ============================================================

/**
 * Create a new API Monetization entry
 */
export async function createApiMonetization(input: {
  apiId: number;
  pricingModel?: string;
  price?: number;
  currency?: string;
}) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  // Schema enforces UNIQUE(api_id) — one pricing config per API — so
  // create is an idempotent upsert (set-the-pricing semantics).
  return withTenantContext(getServiceContext('apiMonetization.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.apiMonetization.upsert({
    where: { api_id: input.apiId },
    create: withTenantId({
      api_id: input.apiId,
      pricing_model: input.pricingModel || 'free',
      price: input.price,
      currency: input.currency || 'NGN',
    }),
    update: {
      pricing_model: input.pricingModel || 'free',
      price: input.price ?? null,
      currency: input.currency || 'NGN',
    },
  });
  });}

/**
 * List all API Monetization entries
 */
export async function listApiMonetizations(apiId?: number, pricingModel?: string) {
  // Module 53 — public API-pricing catalog (spans tenants).
  return withTenantContext(apiMonetizationPlatformContext(), async (dbtx) => {
  const prisma = dbtx;
  return prisma.apiMonetization.findMany({
    where: {
      api_id: apiId,
      pricing_model: pricingModel,
    },
    orderBy: { created_at: 'desc' },
    take: 50,
  });
  });
}

/**
 * Get a specific API Monetization entry
 */
export async function getApiMonetization(id: number) {
  // Module 53 — public by-id API-pricing detail (id is the credential).
  return withTenantContext(apiMonetizationPlatformContext(), async (dbtx) => {
  const prisma = dbtx;
  return prisma.apiMonetization.findUnique({
    where: { id },
  });
  });
}

/**
 * Get API Monetization by api_id
 */
export async function getApiMonetizationByApiId(apiId: number) {
  // Module 53 — public by-api-id pricing (api id is the credential).
  return withTenantContext(apiMonetizationPlatformContext(), async (dbtx) => {
  const prisma = dbtx;
  return prisma.apiMonetization.findUnique({
    where: { api_id: apiId },
  });
  });
}

/**
 * Update an API Monetization entry
 */
export async function updateApiMonetization(
  id: number,
  input: {
    pricingModel?: string;
    price?: number;
    currency?: string;
  }
) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('apiMonetization.service'), async (dbtx) => {
  const prisma = dbtx;

  const data: Record<string, unknown> = {};
  if (input.pricingModel !== undefined) data.pricing_model = input.pricingModel;
  if (input.price !== undefined) data.price = input.price;
  if (input.currency !== undefined) data.currency = input.currency;

  return prisma.apiMonetization.update({
    where: { id },
    data,
  });
  });}

/**
 * Delete an API Monetization entry
 */
export async function deleteApiMonetization(id: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('apiMonetization.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.apiMonetization.delete({
    where: { id },
  });
  });}
