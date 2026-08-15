import { PrismaClient, Prisma } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';

const prisma = new PrismaClient(prismaClientOptions());

// ============================================================
// API Gateway Module
// ============================================================

/**
 * Create a new API Gateway
 */
export async function createApiGateway(input: {
  name: string;
  endpoint: string;
  targetService: string;
  config?: Record<string, unknown>;
  isActive?: boolean;
}) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('apiGateway.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.apiGateway.create({
    data: withTenantId({
      name: input.name,
      endpoint: input.endpoint,
      target_service: input.targetService,
      config: input.config as Prisma.InputJsonValue,
      is_active: input.isActive !== undefined ? input.isActive : true,
    }),
  });
  });}

/**
 * List all API Gateways
 */
export async function listApiGateways(isActive?: boolean) {
  return withTenantContext(apiGatewayPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.apiGateway.findMany({
    where: isActive !== undefined ? { is_active: isActive } : {},
    orderBy: { created_at: 'desc' },
    take: 50,
  });

  });
}

/**
 * Get a specific API Gateway
 */
export async function getApiGateway(id: number) {
  return withTenantContext(apiGatewayPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.apiGateway.findUnique({
    where: { id },
  });

  });
}

/**
 * Update an API Gateway
 */
export async function updateApiGateway(
  id: number,
  input: {
    name?: string;
    endpoint?: string;
    targetService?: string;
    config?: Record<string, unknown>;
    isActive?: boolean;
  }
) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('apiGateway.service'), async (dbtx) => {
  const prisma = dbtx;

  const data: Record<string, unknown> = {};
  if (input.name !== undefined) data.name = input.name;
  if (input.endpoint !== undefined) data.endpoint = input.endpoint;
  if (input.targetService !== undefined) data.target_service = input.targetService;
  if (input.config !== undefined) data.config = input.config;
  if (input.isActive !== undefined) data.is_active = input.isActive;

  return prisma.apiGateway.update({
    where: { id },
    data,
  });
  });}

/**
 * Delete an API Gateway
 */
export async function deleteApiGateway(id: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('apiGateway.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.apiGateway.delete({
    where: { id },
  });
  });}

/**
 * Record API analytics for a registered gateway (previously writer-less
 * table). Resolves the gateway row under the platform identity context and
 * writes under the row's OWN tenant (record-derived, module-12 doctrine) so
 * WITH CHECK passes post-FORCE. Caller: the developer-platform usage sync /
 * scheduled rollup (seam documented here — the in-memory apiUsageMonitor
 * window feeds this on flush).
 */
export async function recordApiAnalytics(
  apiId: number,
  period: string,
  input: { callsCount?: number; avgLatencyMs?: number; errorRate?: number }
): Promise<Record<string, unknown>> {
  const { authIdentityContext } = await import('./auth.service.js');
  const gateway = await withTenantContext(authIdentityContext(), async (dbtx) =>
    dbtx.apiGateway.findUnique({ where: { id: apiId }, select: { id: true, tenant_id: true } })
  );
  if (!gateway) throw new Error('API gateway not found');

  return withTenantContext(
    { tenantId: gateway.tenant_id ?? null, userId: null, platformRole: null, tenantRole: null, serviceIdentity: 'apiGateway.service', requestId: undefined },
    async (dbtx) => {
      const prisma = dbtx;
      return prisma.apiAnalytics.upsert({
        where: { api_id_period: { api_id: apiId, period } },
        create: withTenantId({
          api_id: apiId,
          period,
          calls_count: input.callsCount ?? 0,
          avg_latency: input.avgLatencyMs ?? null,
          error_rate: input.errorRate ?? 0,
        }),
        update: {
          ...(input.callsCount ? { calls_count: { increment: input.callsCount } } : {}),
          ...(input.avgLatencyMs != null ? { avg_latency: input.avgLatencyMs } : {}),
          ...(input.errorRate != null ? { error_rate: input.errorRate } : {}),
        },
      });
    }
  );
}

/**
 * Platform read context (FORCE RLS): public/admin catalog reads by id are
 * the credential — reads run under SUPER_ADMIN platform scope.
 */
export function apiGatewayPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'apiGateway.public',
    requestId: undefined,
  };
}
