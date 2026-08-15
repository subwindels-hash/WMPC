import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { describeDb } from './dbGate.js';
import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../src/config/prismaAdapter.js';
import {
  createAssetAudit,
  listAssetAudits,
  getAssetAudit,
  getLatestAudit,
  closeAssetAudit,
  updateAssetAudit,
  deleteAssetAudit,
} from '../src/services/assetAudit.service.js';

const prisma = new PrismaClient(prismaClientOptions());

// Helper to create test data
function assetAuditData(overrides: Partial<Parameters<typeof createAssetAudit>[0]> = {}) {
  return {
    assetId: 1,
    auditType: 'PERIODIC',
    auditor: 'John Doe',
    findings: { condition: 'Good', issues: [] },
    status: 'OPEN',
    ...overrides,
  };
}

describeDb('AssetAudit Service', () => {
  beforeAll(async () => {
    // Clean up any existing test data
    await prisma.assetAudit.deleteMany({
      where: { auditor: { contains: 'John' } },
    });
  });

  afterAll(async () => {
    // Clean up test data
    await prisma.assetAudit.deleteMany({
      where: { auditor: { contains: 'John' } },
    });
  });

  describeDb('createAssetAudit', () => {
    it('creates an Asset Audit with required fields', async () => {
      const data = assetAuditData();
      const result = await createAssetAudit(data);

      expect(result).toBeDefined();
      expect(result.id).toBeDefined();
      expect(result.asset_id).toBe(data.assetId);
      expect(result.audit_type).toBe('PERIODIC');
      expect(result.auditor).toBe(data.auditor);
      expect(result.findings).toEqual(data.findings);
      expect(result.status).toBe('OPEN');
    });

    it('creates an Asset Audit with different audit types', async () => {
      const types = ['PERIODIC', 'SURPRISE', 'DISPOSAL'];
      
      for (const type of types) {
        const data = assetAuditData({ auditType: type, auditor: `Auditor ${type}` });
        const result = await createAssetAudit(data);
        expect(result.audit_type).toBe(type);
      }
    });

    it('creates an Asset Audit with default values', async () => {
      const data = assetAuditData({
        auditType: undefined,
        auditor: undefined,
        findings: undefined,
        status: undefined,
        conductedAt: undefined,
      });
      const result = await createAssetAudit(data);

      expect(result).toBeDefined();
      expect(result.audit_type).toBe('PERIODIC');
      expect(result.auditor).toBeNull();
      expect(result.findings).toEqual({});
      expect(result.status).toBe('OPEN');
    });

    it('creates an Asset Audit with findings', async () => {
      const data = assetAuditData({
        findings: {
          condition: 'Fair',
          issues: ['Wear and tear', 'Minor damage'],
          recommendations: ['Repair', 'Replace'],
        },
      });
      const result = await createAssetAudit(data);

      expect(result).toBeDefined();
      expect(result.findings).toEqual(data.findings);
    });
  });

  describeDb('listAssetAudits', () => {
    it('returns an array of Asset Audits', async () => {
      const results = await listAssetAudits();
      expect(Array.isArray(results)).toBe(true);
    });

    it('filters by assetId', async () => {
      const data = assetAuditData({ assetId: 42, auditor: 'Asset 42 Auditor' });
      await createAssetAudit(data);

      const results = await listAssetAudits(42);
      expect(results.every(a => a.asset_id === 42)).toBe(true);
    });

    it('filters by auditType', async () => {
      const data = assetAuditData({ auditType: 'SURPRISE', auditor: 'Surprise Auditor' });
      await createAssetAudit(data);

      const results = await listAssetAudits(undefined, 'SURPRISE');
      expect(results.every(a => a.audit_type === 'SURPRISE')).toBe(true);
    });

    it('filters by status', async () => {
      const data = assetAuditData({ status: 'RESOLVED', auditor: 'Resolved Auditor' });
      await createAssetAudit(data);

      const results = await listAssetAudits(undefined, undefined, 'RESOLVED');
      expect(results.every(a => a.status === 'RESOLVED')).toBe(true);
    });

    it('filters by auditor', async () => {
      const data = assetAuditData({ auditor: 'Jane Smith' });
      await createAssetAudit(data);

      const results = await listAssetAudits(undefined, undefined, undefined, 'Jane Smith');
      expect(results.every(a => a.auditor === 'Jane Smith')).toBe(true);
    });
  });

  describeDb('getAssetAudit', () => {
    it('retrieves a specific Asset Audit by ID', async () => {
      const data = assetAuditData();
      const created = await createAssetAudit(data);

      const result = await getAssetAudit(created.id);

      expect(result).toBeDefined();
      expect(result?.id).toBe(created.id);
      expect(result?.asset_id).toBe(data.assetId);
      expect(result?.audit_type).toBe(data.auditType);
    });

    it('returns null for non-existent ID', async () => {
      const result = await getAssetAudit(999999);
      expect(result).toBeNull();
    });
  });

  describeDb('getLatestAudit', () => {
    it('retrieves the latest audit for an asset', async () => {
      const assetId = 100;
      await createAssetAudit({ assetId, auditor: 'Audit 1' });
      await createAssetAudit({ assetId, auditor: 'Audit 2' });
      const latest = await createAssetAudit({ assetId, auditor: 'Audit 3' });

      const result = await getLatestAudit(assetId);

      expect(result).toBeDefined();
      expect(result?.id).toBe(latest.id);
      expect(result?.auditor).toBe('Audit 3');
    });

    it('returns null for asset with no audits', async () => {
      const result = await getLatestAudit(999999);
      expect(result).toBeNull();
    });
  });

  describeDb('closeAssetAudit', () => {
    it('closes an Asset Audit', async () => {
      const data = assetAuditData({ status: 'OPEN' });
      const created = await createAssetAudit(data);

      const result = await closeAssetAudit(created.id);

      expect(result).toBeDefined();
      expect(result.status).toBe('CLOSED');
    });

    it('can close an already closed audit', async () => {
      const data = assetAuditData({ status: 'CLOSED' });
      const created = await createAssetAudit(data);

      const result = await closeAssetAudit(created.id);

      expect(result).toBeDefined();
      expect(result.status).toBe('CLOSED');
    });
  });

  describeDb('updateAssetAudit', () => {
    it('updates an Asset Audit', async () => {
      const data = assetAuditData();
      const created = await createAssetAudit(data);

      const result = await updateAssetAudit(created.id, {
        auditType: 'SURPRISE',
        auditor: 'Updated Auditor',
        findings: { condition: 'Excellent' },
        status: 'RESOLVED',
      });

      expect(result).toBeDefined();
      expect(result.audit_type).toBe('SURPRISE');
      expect(result.auditor).toBe('Updated Auditor');
      expect(result.findings).toEqual({ condition: 'Excellent' });
      expect(result.status).toBe('RESOLVED');
    });

    it('partially updates an Asset Audit', async () => {
      const data = assetAuditData();
      const created = await createAssetAudit(data);

      const result = await updateAssetAudit(created.id, {
        status: 'CLOSED',
      });

      expect(result).toBeDefined();
      expect(result.status).toBe('CLOSED');
      expect(result.audit_type).toBe(data.auditType); // Unchanged
      expect(result.auditor).toBe(data.auditor); // Unchanged
    });
  });

  describeDb('deleteAssetAudit', () => {
    it('deletes an Asset Audit', async () => {
      const data = assetAuditData();
      const created = await createAssetAudit(data);

      const result = await deleteAssetAudit(created.id);

      expect(result).toBeDefined();
      expect(result.id).toBe(created.id);

      // Verify it's deleted
      const deleted = await getAssetAudit(created.id);
      expect(deleted).toBeNull();
    });
  });
});
