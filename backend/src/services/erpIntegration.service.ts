import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import { resolveAdminReadContext } from './admin.service.js';
import { createError } from '../middleware/errorHandler.js';

const prisma = new PrismaClient(prismaClientOptions());

// ============================================================
// Session 16 Step 144 — ERP Integration Hub
// POs, procurement, inventory/warehouse sync, manufacturing/production planning, financial accounting (AR/AP/GL/cost centers/fixed assets/budget/tax), HR/payroll sync, supplier mgmt.
// Integration framework: REST/SOAP/GraphQL, webhooks, scheduled/event-based sync, retry policies, conflict resolution, mapping rules, validation.
// ============================================================

export const ERP_TYPES = ['sap', 'oracle', 'netsuite', 'dynamics', 'custom'] as const;
export const CONNECTION_TYPES = ['REST', 'SOAP', 'GraphQL'] as const;
export const ENTITY_TYPES = ['po', 'inventory', 'warehouse', 'financial', 'hr', 'supplier', 'manufacturing'] as const;

export function validateErpConfig(config: { endpoint?: string; auth?: Record<string, unknown>; timeout?: number }): { ok: boolean; error?: string } {
  if (!config.endpoint) return { ok: false, error: 'Endpoint required' };
  try { new URL(config.endpoint); } catch { return { ok: false, error: 'Invalid endpoint URL' }; }
  if (config.timeout !== undefined && (config.timeout < 100 || config.timeout > 60000)) return { ok: false, error: 'Timeout must be 100-60000ms' };
  return { ok: true };
}

export function mapFields(source: Record<string, unknown>, mappingRules: Array<{ source_field: string; target_field: string; transformation?: { type: string; formula?: string } }>): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const rule of mappingRules) {
    let value = source[rule.source_field];
    if (rule.transformation) {
      switch (rule.transformation.type) {
        case 'uppercase': value = typeof value === 'string' ? (value as string).toUpperCase() : value; break;
        case 'lowercase': value = typeof value === 'string' ? (value as string).toLowerCase() : value; break;
        case 'multiply': {
          const factor = Number(rule.transformation.formula ?? 1);
          value = typeof value === 'number' ? (value as number) * factor : value;
          break;
        }
        default: break;
      }
    }
    result[rule.target_field] = value;
  }
  return result;
}

export function resolveConflict(local: Record<string, unknown>, remote: Record<string, unknown>, strategy: string): Record<string, unknown> {
  switch (strategy) {
    case 'local_wins': return local;
    case 'remote_wins': return remote;
    case 'manual': return { local, remote, needs_manual: true };
    default: return { ...local, ...remote };
  }
}

export function retryWithBackoff(attempt: number, baseMs = 1000, maxMs = 30000): number {
  return Math.min(maxMs, Math.round(baseMs * Math.pow(2, attempt) + Math.random() * 1000));
}

export function buildErpPayload(entityType: string, data: Record<string, unknown>): Record<string, unknown> {
  return { entity_type: entityType, timestamp: new Date().toISOString(), data, version: '1.0' };
}

export function parseErpResponse(response: { status: number; data: unknown; error?: string }): { success: boolean; data?: unknown; error?: string } {
  if (response.status >= 200 && response.status < 300) return { success: true, data: response.data };
  return { success: false, error: response.error ?? `HTTP ${response.status}` };
}

export async function createIntegration(input: { name: string; type: string; connectionType?: string; config: Record<string, unknown> }) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('erpIntegration.service'), async (dbtx) => {
  const prisma = dbtx;

  if (!ERP_TYPES.includes(input.type as any)) throw createError(400, 'INVALID_TYPE', `Type must be ${ERP_TYPES.join(', ')}`);
  if (input.connectionType && !CONNECTION_TYPES.includes(input.connectionType as any)) throw createError(400, 'INVALID_CONNECTION', `Connection must be ${CONNECTION_TYPES.join(', ')}`);
  const validation = validateErpConfig(input.config as any);
  if (!validation.ok) throw createError(400, 'INVALID_CONFIG', validation.error!);
  return prisma.erpIntegration.create({ data: withTenantId({ name: input.name, type: input.type, connection_type: input.connectionType ?? 'REST', config: input.config as any, status: 'ACTIVE' }) });
  });}

export async function listIntegrations() {
  return withTenantContext(resolveAdminReadContext(), (tx) => tx.erpIntegration.findMany({ orderBy: { created_at: 'desc' } }));
}

export async function logSync(integrationId: number, entityType: string, entityId: number | undefined, direction: string, status: string, payload?: Record<string, unknown>, error?: string) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('erpIntegration.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.erpSyncLog.create({ data: withTenantId({ integration_id: integrationId, entity_type: entityType, entity_id: entityId, direction, status, payload: payload as any, error }) });
  });}

export async function createMappingRule(integrationId: number, sourceField: string, targetField: string, transformation?: Record<string, unknown>, validation?: Record<string, unknown>) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('erpIntegration.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.erpMappingRule.create({ data: withTenantId({ integration_id: integrationId, source_field: sourceField, target_field: targetField, transformation: transformation as any, validation: validation as any }) });
  });}

export async function listMappingRules(integrationId: number) {
  return withTenantContext(resolveAdminReadContext(), (tx) => tx.erpMappingRule.findMany({ where: { integration_id: integrationId } }));
}

export async function createConflict(integrationId: number, entityType: string, entityId: number | undefined, localData: Record<string, unknown>, remoteData: Record<string, unknown>, strategy = 'manual') {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('erpIntegration.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.erpConflict.create({ data: withTenantId({ integration_id: integrationId, entity_type: entityType, entity_id: entityId, local_data: localData as any, remote_data: remoteData as any, resolution_strategy: strategy, status: 'PENDING' }) });
  });}

export async function resolveConflictRecord(conflictId: number, resolvedBy: number, strategy: string, resolvedData?: Record<string, unknown>) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('erpIntegration.service'), async (dbtx) => {
  const prisma = dbtx;

  const conflict = await prisma.erpConflict.findUnique({ where: { id: conflictId } });
  if (!conflict) throw createError(404, 'NOT_FOUND', 'Conflict not found');
  const finalData = resolvedData ?? resolveConflict(conflict.local_data as any, conflict.remote_data as any, strategy);
  return prisma.erpConflict.update({ where: { id: conflictId }, data: { resolution_strategy: strategy, resolved_by: resolvedBy, resolved_at: new Date(), status: 'RESOLVED', local_data: finalData as any } });
  });}
