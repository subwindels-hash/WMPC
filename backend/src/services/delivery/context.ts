// ============================================================
// WMPC Delivery Service — tenant contexts
//
// Same doctrine as the rest of the platform (see shipments/orders/escrow):
//
//   deliveryPlatformContext()   provider registry, zones, pickup network,
//                               public tracking (tracking number is the
//                               credential) — cross-tenant reads that must
//                               resolve post-FORCE RLS.
//   deliveryUserContext(t)      a user's OWN deliveries/pickups/returns,
//                               scoped to the record-derived tenant.
//   deliveryServiceContext()    background jobs (deadline sweeps, provider
//                               polling) that run without an ambient request.
// ============================================================

import { getServiceContext, withTenantContext } from '../../config/database.js';
import type { RequestContext } from '../../config/database.js';
import { authIdentityContext } from '../auth.service.js';

export function deliveryPlatformContext(serviceIdentity = 'delivery.platform'): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity,
    requestId: undefined,
  };
}

export function deliveryUserContext(tenantId: number | null, serviceIdentity = 'delivery.user'): RequestContext {
  return {
    tenantId,
    userId: null,
    platformRole: tenantId === null ? 'SUPER_ADMIN' : null,
    tenantRole: null,
    serviceIdentity,
    requestId: undefined,
  };
}

/** Service-scoped context for jobs/workers; ambient request context wins. */
export function deliveryServiceContext(serviceIdentity: string): RequestContext {
  return getServiceContext(serviceIdentity);
}

/** Resolve a user's own tenant for record-scoped delivery reads. */
export async function resolveDeliveryUserTenant(userId: number): Promise<number | null> {
  const user = await withTenantContext(authIdentityContext(), async (dbtx) =>
    dbtx.user.findUnique({ where: { id: userId }, select: { tenant_id: true } }),
  );
  return user?.tenant_id ?? null;
}
