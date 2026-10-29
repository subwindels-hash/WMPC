import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import { resolveAdminReadContext } from './admin.service.js';
import { createError } from '../middleware/errorHandler.js';

const prisma = new PrismaClient(prismaClientOptions());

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

/**
 * Assess whether a backup record is restorable, and why not if it isn't.
 *
 * Pure + unit-tested. Previously `testRestore` treated "a checksum string is
 * present" as a successful restore verification, which passes for an expired,
 * zero-byte or already-FAILED backup. Real verification is a provider-side
 * restore (see `scripts/pg-evidence/dr-restore-drill.mjs`, which restores into
 * a fresh database and compares sha256 per table); this function performs the
 * record-level preflight that must hold before that drill is even attempted.
 */
export interface BackupIntegrity {
  restorable: boolean;
  failures: string[];
  warnings: string[];
  /** 0–100 confidence that a restore from this record would succeed. */
  confidence: number;
}

export function assessBackupIntegrity(
  backup: {
    status?: string | null;
    checksum?: string | null;
    size_bytes?: number | null;
    location?: string | null;
    encryption?: string | null;
    created_at?: Date | null;
    expires_at?: Date | null;
    verified_at?: Date | null;
  },
  now: Date = new Date(),
): BackupIntegrity {
  const failures: string[] = [];
  const warnings: string[] = [];

  if (backup.status === 'FAILED') failures.push('backup_status_failed');
  if (!backup.checksum || !backup.checksum.trim()) failures.push('checksum_missing');
  if (!backup.location || !backup.location.trim()) failures.push('location_missing');
  if (backup.size_bytes != null && backup.size_bytes <= 0) failures.push('empty_backup');
  if (backup.expires_at && backup.expires_at.getTime() <= now.getTime()) failures.push('backup_expired');

  if (backup.size_bytes == null) warnings.push('size_unknown');
  if (!backup.encryption) warnings.push('encryption_not_recorded');
  if (!backup.verified_at) warnings.push('never_verified');
  if (backup.created_at) {
    const ageDays = (now.getTime() - backup.created_at.getTime()) / 86_400_000;
    if (ageDays > 30) warnings.push('older_than_retention_window');
  }

  const restorable = failures.length === 0;
  const confidence = restorable ? Math.max(0, 100 - warnings.length * 15) : 0;
  return { restorable, failures, warnings, confidence };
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
    data: withTenantId({
      type: input.type,
      entity_type: input.entityType,
      location: input.location,
      size_bytes: input.sizeBytes,
      encryption: input.encryption ?? 'AES-256-GCM',
      checksum: input.checksum,
      status: 'SUCCESS',
      rpo_target: input.rpoTarget,
      rto_target: input.rtoTarget,
    }),
  });
  });}

export async function listBackups(entityType?: string) {
  return withTenantContext(resolveAdminReadContext(), (tx) => tx.backupRecord.findMany({ where: entityType ? { entity_type: entityType } : {}, orderBy: { created_at: 'desc' }, take: 50 }));
}

export async function testRestore(backupId: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('backupRecovery.service'), async (dbtx) => {
  const prisma = dbtx;

  const backup = await prisma.backupRecord.findUnique({ where: { id: backupId } });
  if (!backup) throw createError(404, 'NOT_FOUND', 'Backup not found');
  const start = Date.now();

  // Record-level preflight. A green result here means the record is coherent
  // enough to attempt a real restore — it is NOT proof the bytes restore. The
  // authoritative check is the out-of-band drill
  // (scripts/pg-evidence/dr-restore-drill.mjs) which restores into a fresh
  // database and compares sha256 per table; its outcome is recorded by
  // `recordVerifiedRestore` below.
  const integrity = assessBackupIntegrity(backup);
  const duration = Date.now() - start;

  const test = await prisma.restoreTest.create({
    data: withTenantId({
      backup_id: backupId,
      status: integrity.restorable ? 'SUCCESS' : 'FAILED',
      duration_ms: duration,
      // `verified` stays FALSE for a preflight: only an executed restore drill
      // may claim verification.
      verified: false,
    }),
  });

  await prisma.backupRecord.update({
    where: { id: backupId },
    data: { status: integrity.restorable ? 'SUCCESS' : 'FAILED' },
  });

  return { ...test, integrity };
  });}

/**
 * Record the outcome of an EXECUTED restore drill (real bytes restored and
 * content-verified out of band). This is the only path that may set
 * `verified: true` / `verified_at` — `testRestore` performs a preflight only.
 */
export async function recordVerifiedRestore(input: {
  backupId: number;
  success: boolean;
  durationMs: number;
  tablesVerified?: number;
  transcriptPath?: string;
}) {
  return withTenantContext(getServiceContext('backupRecovery.service'), async (dbtx) => {
    const prisma = dbtx;
    const backup = await prisma.backupRecord.findUnique({ where: { id: input.backupId } });
    if (!backup) throw createError(404, 'NOT_FOUND', 'Backup not found');

    const test = await prisma.restoreTest.create({
      data: withTenantId({
        backup_id: input.backupId,
        status: input.success ? 'SUCCESS' : 'FAILED',
        duration_ms: Math.max(0, Math.round(input.durationMs)),
        verified: input.success,
      }),
    });

    if (input.success) {
      await prisma.backupRecord.update({
        where: { id: input.backupId },
        data: { verified_at: new Date(), status: 'SUCCESS' },
      });
    }
    return { ...test, tablesVerified: input.tablesVerified, transcriptPath: input.transcriptPath };
  });
}

export async function createDrPlan(input: { name: string; description?: string; rpoMinutes: number; rtoMinutes: number; steps: Array<{ order: number; action: string; responsible: string; timeout: number }> }) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('backupRecovery.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.disasterRecoveryPlan.create({ data: withTenantId({ name: input.name, description: input.description, rpo_minutes: input.rpoMinutes, rto_minutes: input.rtoMinutes, steps: input.steps as any, is_active: true }) });
  });}

export async function recordFailover(fromRegion: string, toRegion: string, reason: string, initiatedBy?: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('backupRecovery.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.failoverEvent.create({ data: withTenantId({ from_region: fromRegion, to_region: toRegion, reason, status: 'INITIATED', initiated_by: initiatedBy }) });
  });}

export async function completeFailover(failoverId: number, success: boolean) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('backupRecovery.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.failoverEvent.update({ where: { id: failoverId }, data: { status: success ? 'COMPLETED' : 'FAILED', completed_at: new Date() } });
  });}

export async function listHaStatus() {
  return withTenantContext(resolveAdminReadContext(), (tx) => tx.haStatus.findMany({ orderBy: { service_name: 'asc' } }));
}

export async function createDrDrill(type: string, createdBy?: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('backupRecovery.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.drDrill.create({ data: withTenantId({ type, status: 'PLANNED', created_by: createdBy }) });
  });}
