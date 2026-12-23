import { Prisma, PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../../config/prismaAdapter.js';
import { withFreshTenantContext, type RequestContext } from '../../config/database.js';
import { createError } from '../../middleware/errorHandler.js';
import { authIdentityContext } from '../auth.service.js';
import { notify } from '../notification.service.js';

const base = new PrismaClient(prismaClientOptions());

export type Tx = Prisma.TransactionClient;

/** Who is acting. `tenantId` is server-derived; `staff` comes from the DB role. */
export interface Actor { userId: number; tenantId: number; staff: boolean; superAdmin: boolean }

const STAFF_ROLES = ['ADMIN', 'SUPER_ADMIN'];
let defaultTenant: number | undefined;

export async function defaultTenantId(): Promise<number> {
  if (defaultTenant) return defaultTenant;
  const row = await base.tenant.findUnique({ where: { slug: 'wmpc' }, select: { id: true } });
  if (!row) throw createError(503, 'TENANT_UNAVAILABLE', 'Marketplace tenant is not configured');
  defaultTenant = row.id;
  return row.id;
}

/**
 * A signed-in user acts inside their own tenant; only platform staff may scope
 * elsewhere with X-Tenant-ID. Anonymous visitors use the header or the default.
 */
export async function resolveActor(userId: number, headerTenant: number | null): Promise<Actor> {
  const user = await withFreshTenantContext(authIdentityContext(), (tx) =>
    tx.user.findUnique({ where: { id: userId }, select: { tenant_id: true, role: { select: { name: true } } } }));
  if (!user) throw createError(401, 'UNAUTHORIZED', 'User not found');
  const staff = STAFF_ROLES.includes(user.role.name);
  const tenantId = (staff ? headerTenant : null) ?? user.tenant_id ?? headerTenant ?? (await defaultTenantId());
  return { userId, tenantId, staff, superAdmin: user.role.name === 'SUPER_ADMIN' };
}

export function autoContext(tenantId: number, userId: number | null): RequestContext {
  return { tenantId, userId, platformRole: null, tenantRole: null, serviceIdentity: 'automotive.service', requestId: undefined };
}

/** One tenant-scoped transaction (row-level security applies). */
export function inTenant<T>(tenantId: number, userId: number | null, fn: (tx: Tx) => Promise<T>): Promise<T> {
  return withFreshTenantContext(autoContext(tenantId, userId), fn);
}

export async function configFor(tx: Tx, tenantId: number) {
  return (await tx.autoConfig.findUnique({ where: { tenant_id: tenantId } }))
    ?? tx.autoConfig.create({ data: { tenant_id: tenantId } });
}

export async function assertMarketplaceOpen(tx: Tx, tenantId: number) {
  const config = await configFor(tx, tenantId);
  if (!config.marketplace_enabled) throw createError(403, 'AUTOMOTIVE_DISABLED', 'The automotive marketplace is currently unavailable');
  return config;
}

export async function record(tx: Tx, tenantId: number, entityType: string, entityId: number, action: string, actorId: number | null, metadata: Record<string, unknown> = {}) {
  await tx.autoEvent.create({
    data: { tenant_id: tenantId, entity_type: entityType, entity_id: entityId, action, actor_id: actorId, metadata: metadata as Prisma.InputJsonValue },
  });
}

/** Best-effort, always called after the business transaction has committed. */
export async function tell(userId: number, type: 'ORDER' | 'ESCROW' | 'MARKETPLACE', title: string, body: string, data: Record<string, unknown> = {}) {
  try {
    await notify(userId, { type, title, body, data });
  } catch (err) {
    console.error('[automotive] notification failed:', (err as Error).message);
  }
}
