import { withTenantId, withTenantContext, getServiceContext, requestTenantForUser } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { PrismaClient, Prisma } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { authIdentityContext } from './auth.service.js';

const prisma = new PrismaClient(prismaClientOptions());

// Session 16 — Step 145: CRM Customer 360 — segments + unified view.

// ------------------------------------------------------------------
// Module 46 (2026-08-12) — CRM 360 read posture.
// listSegments is an AUTH admin catalog. customer360 is the USER's
// OWN unified view (record-derived tenant).
// ------------------------------------------------------------------
export function crm360PlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'crm360.admin',
    requestId: undefined,
  };
}

export function crm360UserContext(tenantId: number | null): RequestContext {
  return {
    tenantId,
    userId: null,
    platformRole: tenantId === null ? 'SUPER_ADMIN' : null,
    tenantRole: null,
    serviceIdentity: 'crm360.user',
    requestId: undefined,
  };
}

export async function resolveCrm360UserTenant(userId: number): Promise<number | null> {
  // Reuse the tenant already resolved for this user by the auth middleware in
  // this request (same row, same request); only fall back to a second identity
  // transaction when there is no authenticated request context.
  const requestTenant = requestTenantForUser(userId);
  if (requestTenant !== null) return requestTenant;
  const u = await withTenantContext(authIdentityContext(), async (dbtx) =>
    dbtx.user.findUnique({ where: { id: userId }, select: { tenant_id: true } }),
  );
  return u?.tenant_id ?? null;
}
export async function createSegment(input: { name: string; description?: string; rules?: Record<string, unknown> }) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('crm360.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.customerSegment.create({ data: withTenantId({ name: input.name, description: input.description, rules: (input.rules ?? {}) as Prisma.InputJsonValue }) });
  });}
export async function listSegments() {
  // Module 46 — AUTH admin CRM segment catalog (spans tenants).
  return withTenantContext(crm360PlatformContext(), async (dbtx) => {
  const prisma = dbtx;
  return prisma.customerSegment.findMany({ orderBy: { name: 'asc' } });
  });
}
/** Get a unified customer 360 view from existing data (orders, reviews, wallet, wishlist, loyalty). */
export async function customer360(userId: number) {
  // Module 46 — the user's OWN unified 360 view under the user's OWN tenant.
  return withTenantContext(crm360UserContext(await resolveCrm360UserTenant(userId)), async (dbtx) => {
  const prisma = dbtx;
  const [orders, reviews, wallet, wishlistCount, loyalty, searchHistory] = await Promise.all([
    prisma.order.count({ where: { customer_id: userId } }),
    prisma.review.count({ where: { user_id: userId } }),
    prisma.wallet.findUnique({ where: { user_id: userId }, select: { balance: true, pending_balance: true } }),
    prisma.wishlistItem.count({ where: { user_id: userId } }),
    prisma.loyaltyAccount.findUnique({ where: { user_id: userId }, select: { points_balance: true, tier: true } }),
    prisma.searchHistory.count({ where: { user_id: userId } }),
  ]);
  return { orders, reviews, wallet, wishlistCount, loyalty, searchHistoryCount: searchHistory };
  });
}
