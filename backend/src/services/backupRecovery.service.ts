import { PrismaClient } from '@prisma/client';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';

const prisma = new PrismaClient();

// ============================================================
// Session 16 Step 148 — Backup & Disaster Recovery
// Automated/incremental/full backups, PITR, snapshots, cross-region replication, backup encryption/verification, recovery testing; RPO/RTO targets, failover/failback, DR drills, HA, multi-region recovery, incident playbooks.
// ============================================================

export function calculateRpoRto(lastBackupAt: Date, now = new Date()): { rpoMinutes: number; rtoEstimateMinutes: number } {
  const diffMs = now.getTime() - lastBackupAt.getTime();
  const rpoMinutes = Math.floor(diffMs / 60000);
  const rtoEstimateMinutes = Math.ceil(rpoMinutes * 1.5 + 10); // estimate: 1.5x RPO + 10 min overhead
  return { rpoMinutes, rtoEstimateMinutes };
}

export function verifyBackup(checksum: string, expectedChecksum: string): { ok: boolean; verifiedAt: Date } {
  return { ok: checksum === expectedChecksum, verifiedAt: new Date() };
}

export function planDrDrill(type: string, lastTestedAt?: Date): { shouldTest: boolean; daysSinceLastTest: number; nextTestAt: Date } {
  const now = new Date();
  const last = lastTestedAt ?? new Date(0);
  const daysSince = Math.floor((now.getTime() - last.getTime()) / (24 * 60 * 60 * 1000));
  const intervalDays = type === 'failover' ? 90 : type === 'recovery' ? 180 : 30;
  const shouldTest = daysSince >= intervalDays;
  const nextTestAt = new Date(last.getTime() + intervalDays * 24 * 60 * 60 * 1000);
  return { shouldTest, daysSinceLastTest: daysSince, nextTestAt };
}

export function haStatus(serviceLatencies: number[]): { status: 'HEALTHY' | 'DEGRADED' | 'DOWN'; avgLatency: number; uptimePct: number } {
  if (serviceLatencies.length === 0) return { status: 'DOWN', avgLatency: 0, uptimePct: 0 };
  const avg = serviceLatencies.reduce((a, b) => a + b, 0) / serviceLatencies.length;
  const healthyCount = serviceLatencies.filter(l => l < 500).length;
  const uptimePct = Math.round((healthyCount / serviceLatencies.length) * 10000) / 100;
  let status: 'HEALTHY' | 'DEGRADED' | 'DOWN' = 'HEALTHY';
  if (uptimePct < 90) status = 'DOWN';
  else if (uptimePct < 99 || avg > 500) status = 'DEGRADED';
  return { status, avgLatency: Math.round(avg), uptimePct };
}

export async function createBackupRecord(input: { type: string; entityType: string; location: string; sizeBytes?: number; encryption?: string; checksum?: string; rpoTarget?: number; rtoTarget?: number }) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('backupRecovery.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.backupRecord.create({
    data: {
      type: input.type,
      entity_type: input.entityType,
      location: input.location,
      size_bytes: input.sizeBytes,
      encryption: input.encryption ?? 'AES-256-GCM',
      checksum: input.checksum,
      status: 'SUCCESS',
      rpo_target: input.rpoTarget,
      rto_target: input.rtoTarget,
    },
  });
  });}

export async function listBackups(entityType?: string) {
  return prisma.backupRecord.findMany({ where: entityType ? { entity_type: entityType } : {}, orderBy: { created_at: 'desc' }, take: 50 });
}

export async function testRestore(backupId: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('backupRecovery.service'), async (dbtx) => {
  const prisma = dbtx;

  const backup = await prisma.backupRecord.findUnique({ where: { id: backupId } });
  if (!backup) throw createError(404, 'NOT_FOUND', 'Backup not found');
  const start = Date.now();
  // Simulate restore verification
  const success = !!backup.checksum;
  const duration = Date.now() - start + 1000;
  const test = await prisma.restoreTest.create({ data: { backup_id: backupId, status: success ? 'SUCCESS' : 'FAILED', duration_ms: duration, verified: success } });
  if (success) await prisma.backupRecord.update({ where: { id: backupId }, data: { verified_at: new Date(), status: 'SUCCESS' } });
  return test;
  });}

export async function createDrPlan(input: { name: string; description?: string; rpoMinutes: number; rtoMinutes: number; steps: Array<{ order: number; action: string; responsible: string; timeout: number }> }) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('backupRecovery.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.disasterRecoveryPlan.create({ data: { name: input.name, description: input.description, rpo_minutes: input.rpoMinutes, rto_minutes: input.rtoMinutes, steps: input.steps as any, is_active: true } });
  });}

export async function recordFailover(fromRegion: string, toRegion: string, reason: string, initiatedBy?: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('backupRecovery.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.failoverEvent.create({ data: { from_region: fromRegion, to_region: toRegion, reason, status: 'INITIATED', initiated_by: initiatedBy } });
  });}

export async function completeFailover(failoverId: number, success: boolean) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('backupRecovery.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.failoverEvent.update({ where: { id: failoverId }, data: { status: success ? 'COMPLETED' : 'FAILED', completed_at: new Date() } });
  });}

export async function listHaStatus() {
  return prisma.haStatus.findMany({ orderBy: { service_name: 'asc' } });
}

export async function createDrDrill(type: string, createdBy?: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('backupRecovery.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.drDrill.create({ data: { type, status: 'PLANNED', created_by: createdBy } });
  });}
