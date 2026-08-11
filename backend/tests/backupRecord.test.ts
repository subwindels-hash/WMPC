import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { PrismaClient } from '@prisma/client';
import {
  createBackupRecord,
  listBackupRecords,
  getBackupRecord,
  getLatestBackups,
  getBackupsNeedingVerification,
  getExpiredBackups,
  verifyBackup,
  getBackupStatistics,
  updateBackupRecord,
  deleteBackupRecord,
} from '../src/services/backupRecord.service.js';

const prisma = new PrismaClient();

// Helper to create test data
function backupRecordData(overrides: Partial<Parameters<typeof createBackupRecord>[0]> = {}) {
  const expiresAt = new Date();
  expiresAt.setDate(expiresAt.getDate() + 30);
  
  return {
    type: 'full',
    entityType: 'database',
    location: 's3://backups/bucket',
    sizeBytes: 1024 * 1024 * 100, // 100 MB
    encryption: 'AES-256-GCM',
    checksum: 'sha256-checksum-here',
    status: 'SUCCESS',
    verifiedAt: new Date(),
    expiresAt,
    rpoTarget: 60,
    rtoTarget: 120,
    ...overrides,
  };
}

describe('BackupRecord Service', () => {
  beforeAll(async () => {
    // Clean up any existing test data
    await prisma.backupRecord.deleteMany({
      where: { location: { contains: 's3://backups' } },
    });
  });

  afterAll(async () => {
    // Clean up test data
    await prisma.backupRecord.deleteMany({
      where: { location: { contains: 's3://backups' } },
    });
  });

  describe('createBackupRecord', () => {
    it('creates a Backup Record with required fields', async () => {
      const data = backupRecordData();
      const result = await createBackupRecord(data);

      expect(result).toBeDefined();
      expect(result.id).toBeDefined();
      expect(result.type).toBe('full');
      expect(result.entity_type).toBe('database');
      expect(result.location).toBe('s3://backups/bucket');
      expect(result.size_bytes).toBe(1024 * 1024 * 100);
      expect(result.encryption).toBe('AES-256-GCM');
      expect(result.checksum).toBe('sha256-checksum-here');
      expect(result.status).toBe('SUCCESS');
      expect(result.rpo_target).toBe(60);
      expect(result.rto_target).toBe(120);
    });

    it('creates a Backup Record with default values', async () => {
      const data = backupRecordData({
        encryption: undefined,
        checksum: undefined,
        status: undefined,
        verifiedAt: undefined,
        rpoTarget: undefined,
        rtoTarget: undefined,
      });
      const result = await createBackupRecord(data);

      expect(result).toBeDefined();
      expect(result.encryption).toBe('AES-256-GCM');
      expect(result.checksum).toBeNull();
      expect(result.status).toBe('SUCCESS');
      expect(result.rpo_target).toBeNull();
      expect(result.rto_target).toBeNull();
    });

    it('creates Backup Records with different types', async () => {
      const types = ['full', 'incremental', 'snapshot'];
      
      for (const type of types) {
        const data = backupRecordData({ type, location: `s3://backups/${type}` });
        const result = await createBackupRecord(data);
        expect(result.type).toBe(type);
      }
    });

    it('creates Backup Records with different entity types', async () => {
      const entities = ['database', 'files', 'warehouse', 'config'];
      
      for (const entity of entities) {
        const data = backupRecordData({ entityType: entity, location: `s3://backups/${entity}` });
        const result = await createBackupRecord(data);
        expect(result.entity_type).toBe(entity);
      }
    });

    it('creates Backup Records with different statuses', async () => {
      const statuses = ['SUCCESS', 'FAILED', 'VERIFYING'];
      
      for (const status of statuses) {
        const data = backupRecordData({ status, location: `s3://backups/${status}` });
        const result = await createBackupRecord(data);
        expect(result.status).toBe(status);
      }
    });

    it('creates a failed backup record', async () => {
      const data = backupRecordData({
        status: 'FAILED',
        checksum: null,
        verifiedAt: null,
        location: 's3://backups/failed',
      });
      const result = await createBackupRecord(data);

      expect(result).toBeDefined();
      expect(result.status).toBe('FAILED');
      expect(result.checksum).toBeNull();
      expect(result.verified_at).toBeNull();
    });
  });

  describe('listBackupRecords', () => {
    it('returns an array of Backup Records', async () => {
      const results = await listBackupRecords();
      expect(Array.isArray(results)).toBe(true);
    });

    it('filters by type', async () => {
      const data = backupRecordData({ type: 'incremental', location: 's3://backups/incremental-test' });
      await createBackupRecord(data);

      const results = await listBackupRecords('incremental');
      expect(results.every(r => r.type === 'incremental')).toBe(true);
    });

    it('filters by entityType', async () => {
      const data = backupRecordData({ entityType: 'files', location: 's3://backups/files-test' });
      await createBackupRecord(data);

      const results = await listBackupRecords(undefined, 'files');
      expect(results.every(r => r.entity_type === 'files')).toBe(true);
    });

    it('filters by status', async () => {
      const data = backupRecordData({ status: 'VERIFYING', location: 's3://backups/verifying-test' });
      await createBackupRecord(data);

      const results = await listBackupRecords(undefined, undefined, 'VERIFYING');
      expect(results.every(r => r.status === 'VERIFYING')).toBe(true);
    });

    it('filters by location', async () => {
      const location = 's3://backups/special-location';
      const data = backupRecordData({ location });
      await createBackupRecord(data);

      const results = await listBackupRecords(undefined, undefined, undefined, location);
      expect(results.every(r => r.location === location)).toBe(true);
    });

    it('orders by created_at descending', async () => {
      const data1 = backupRecordData({ location: 's3://backups/order1' });
      const data2 = backupRecordData({ location: 's3://backups/order2' });
      await createBackupRecord(data1);
      const created2 = await createBackupRecord(data2);

      const results = await listBackupRecords();
      expect(results.length).toBeGreaterThanOrEqual(2);
      expect(results[0].id).toBe(created2.id); // Most recent first
    });
  });

  describe('getBackupRecord', () => {
    it('retrieves a specific Backup Record by ID', async () => {
      const data = backupRecordData();
      const created = await createBackupRecord(data);

      const result = await getBackupRecord(created.id);

      expect(result).toBeDefined();
      expect(result?.id).toBe(created.id);
      expect(result?.type).toBe(data.type);
      expect(result?.entity_type).toBe(data.entityType);
    });

    it('returns null for non-existent ID', async () => {
      const result = await getBackupRecord(999999);
      expect(result).toBeNull();
    });
  });

  describe('getLatestBackups', () => {
    it('returns the latest backup records', async () => {
      const results = await getLatestBackups();
      expect(Array.isArray(results)).toBe(true);
      expect(results.length).toBeLessThanOrEqual(10);
    });

    it('returns backups ordered by created_at descending', async () => {
      const results = await getLatestBackups();
      for (let i = 1; i < results.length; i++) {
        expect(results[i-1].created_at >= results[i].created_at).toBe(true);
      }
    });
  });

  describe('getBackupsNeedingVerification', () => {
    it('returns backups that need verification', async () => {
      const data = backupRecordData({
        status: 'SUCCESS',
        verifiedAt: null,
        checksum: null,
        location: 's3://backups/verify-test',
      });
      await createBackupRecord(data);

      const results = await getBackupsNeedingVerification();

      expect(results).toBeDefined();
      expect(results.every(r => r.status === 'SUCCESS' && r.verified_at === null)).toBe(true);
    });

    it('returns empty array for no backups needing verification', async () => {
      // Clean up any backups that might need verification
      await prisma.backupRecord.updateMany({
        where: { status: 'SUCCESS', verified_at: null },
        data: { verified_at: new Date() },
      });

      const results = await getBackupsNeedingVerification();
      expect(results).toEqual([]);
    });
  });

  describe('getExpiredBackups', () => {
    it('returns expired backup records', async () => {
      const pastDate = new Date();
      pastDate.setDate(pastDate.getDate() - 1); // Yesterday
      
      const data = backupRecordData({
        expiresAt: pastDate,
        location: 's3://backups/expired-test',
      });
      await createBackupRecord(data);

      const results = await getExpiredBackups();

      expect(results).toBeDefined();
      expect(results.every(r => r.expires_at && r.expires_at < new Date())).toBe(true);
    });

    it('orders by expires_at ascending', async () => {
      const pastDate1 = new Date();
      pastDate1.setDate(pastDate1.getDate() - 10);
      const pastDate2 = new Date();
      pastDate2.setDate(pastDate2.getDate() - 5);
      
      const data1 = backupRecordData({ expiresAt: pastDate1, location: 's3://backups/expired1' });
      const data2 = backupRecordData({ expiresAt: pastDate2, location: 's3://backups/expired2' });
      await createBackupRecord(data1);
      await createBackupRecord(data2);

      const results = await getExpiredBackups();

      expect(results).toBeDefined();
      expect(results.length).toBeGreaterThanOrEqual(2);
      // Earliest expiration first
      expect(results[0].expires_at).toBeLessThanOrEqual(results[1].expires_at as any);
    });
  });

  describe('verifyBackup', () => {
    it('marks a backup as verified', async () => {
      const data = backupRecordData({
        status: 'SUCCESS',
        verifiedAt: null,
        location: 's3://backups/verify-me',
      });
      const created = await createBackupRecord(data);

      const beforeVerify = await getBackupRecord(created.id);
      expect(beforeVerify?.verified_at).toBeNull();

      const result = await verifyBackup(created.id);

      expect(result).toBeDefined();
      expect(result.verified_at).toBeDefined();
      expect(result.status).toBe('SUCCESS');

      const afterVerify = await getBackupRecord(created.id);
      expect(afterVerify?.verified_at).toBeDefined();
    });

    it('can verify an already verified backup', async () => {
      const data = backupRecordData({ location: 's3://backups/already-verified' });
      const created = await createBackupRecord(data);

      const result = await verifyBackup(created.id);

      expect(result).toBeDefined();
      expect(result.verified_at).toBeDefined();
    });
  });

  describe('getBackupStatistics', () => {
    it('returns backup statistics', async () => {
      const results = await getBackupStatistics();

      expect(results).toBeDefined();
      expect(results.total).toBeDefined();
      expect(Array.isArray(results.byType)).toBe(true);
      expect(Array.isArray(results.byEntityType)).toBe(true);
      expect(Array.isArray(results.byStatus)).toBe(true);
    });

    it('includes counts for each group', async () => {
      const results = await getBackupStatistics();

      for (const group of results.byType) {
        expect(group._count._all).toBeGreaterThanOrEqual(0);
      }
      for (const group of results.byEntityType) {
        expect(group._count._all).toBeGreaterThanOrEqual(0);
      }
      for (const group of results.byStatus) {
        expect(group._count._all).toBeGreaterThanOrEqual(0);
      }
    });
  });

  describe('updateBackupRecord', () => {
    it('updates a Backup Record', async () => {
      const data = backupRecordData();
      const created = await createBackupRecord(data);

      const result = await updateBackupRecord(created.id, {
        type: 'incremental',
        entityType: 'files',
        location: 's3://backups/updated',
        sizeBytes: 50000000,
        encryption: 'AES-256-CBC',
        checksum: 'new-checksum',
        status: 'VERIFYING',
        rpoTarget: 30,
        rtoTarget: 60,
      });

      expect(result).toBeDefined();
      expect(result.type).toBe('incremental');
      expect(result.entity_type).toBe('files');
      expect(result.location).toBe('s3://backups/updated');
      expect(result.size_bytes).toBe(50000000);
      expect(result.encryption).toBe('AES-256-CBC');
      expect(result.checksum).toBe('new-checksum');
      expect(result.status).toBe('VERIFYING');
      expect(result.rpo_target).toBe(30);
      expect(result.rto_target).toBe(60);
    });

    it('partially updates a Backup Record', async () => {
      const data = backupRecordData();
      const created = await createBackupRecord(data);

      const result = await updateBackupRecord(created.id, {
        status: 'FAILED',
      });

      expect(result).toBeDefined();
      expect(result.status).toBe('FAILED');
      expect(result.type).toBe(data.type); // Unchanged
      expect(result.entity_type).toBe(data.entityType); // Unchanged
    });

    it('updates RPO and RTO targets', async () => {
      const data = backupRecordData({ rpoTarget: 60, rtoTarget: 120 });
      const created = await createBackupRecord(data);

      const result = await updateBackupRecord(created.id, {
        rpoTarget: 15,
        rtoTarget: 30,
      });

      expect(result).toBeDefined();
      expect(result.rpo_target).toBe(15);
      expect(result.rto_target).toBe(30);
    });
  });

  describe('deleteBackupRecord', () => {
    it('deletes a Backup Record', async () => {
      const data = backupRecordData();
      const created = await createBackupRecord(data);

      const result = await deleteBackupRecord(created.id);

      expect(result).toBeDefined();
      expect(result.id).toBe(created.id);

      // Verify it's deleted
      const deleted = await getBackupRecord(created.id);
      expect(deleted).toBeNull();
    });
  });
});
