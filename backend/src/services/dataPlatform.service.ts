
import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
const prisma = new PrismaClient(prismaClientOptions());
// Step 169 Data Platform & Analytics Lake
export function etlStatus(lastRunAt: Date | null, schedule: string | null): 'IDLE'|'RUNNING'|'OVERDUE' {
  if (!lastRunAt) return 'IDLE';
  if (!schedule) return 'IDLE';
  const hoursSince = (Date.now() - lastRunAt.getTime())/ (1000*60*60);
  if (hoursSince > 24) return 'OVERDUE';
  return 'IDLE';
}
export function pipelineHealth(steps: Array<{ status: string }>): { healthy: boolean; failedSteps: number } {
  const failed = steps.filter(s=>s.status==='FAILED').length;
  return { healthy: failed===0, failedSteps: failed };
}
export function datasetSize(sizeBytes?: number): { size: string; bytes: number } {
  const bytes = sizeBytes??0;
  if (bytes < 1024) return { size: `${bytes} B`, bytes };
  if (bytes < 1024*1024) return { size: `${(bytes/1024).toFixed(1)} KB`, bytes };
  if (bytes < 1024*1024*1024) return { size: `${(bytes/1024/1024).toFixed(1)} MB`, bytes };
  return { size: `${(bytes/1024/1024/1024).toFixed(1)} GB`, bytes };
}
export function selfServiceQuery(query: string): { valid: boolean; tables: string[] } {
  const tables: string[] = [];
  const lower = query.toLowerCase();
  if (lower.includes('from')) {
    const match = lower.match(/from\s+(\w+)/);
    if (match) tables.push(match[1]);
  }
  return { valid: query.length>10, tables };
}
export function dataSharingPermission(permission: string, expiresAt?: Date | null): { allowed: boolean; expired: boolean } {
  const expired = expiresAt ? new Date() > expiresAt : false;
  return { allowed: !expired && ['view','edit'].includes(permission), expired };
}
export async function createDataLake(name: string, type: string, location: string, config?: Record<string, unknown>) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('dataPlatform.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.dataLake.create({ data: withTenantId({ name, type, location, config: config as any ?? {}, is_active:true }) });
  });}
export async function createEtlJob(name: string, type: string, source: string, destination: string, schedule?: string) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('dataPlatform.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.etlJob.create({ data: withTenantId({ name, type, source, destination, schedule, status:'IDLE' }) });
  });}
