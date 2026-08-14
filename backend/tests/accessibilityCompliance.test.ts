import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { describeDb } from './dbGate.js';
import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../src/config/prismaAdapter.js';
import {
  createAccessibilityCompliance,
  listAccessibilityCompliance,
  getAccessibilityCompliance,
  updateAccessibilityCompliance,
  deleteAccessibilityCompliance,
} from '../src/services/accessibilityCompliance.service.js';

const prisma = new PrismaClient(prismaClientOptions());

// Helper to create test data
function complianceData(overrides: Partial<Parameters<typeof createAccessibilityCompliance>[0]> = {}) {
  return {
    entityType: 'page',
    entityId: 1,
    wcagVersion: '2.2',
    level: 'AA',
    status: 'PASS',
    issues: [],
    ...overrides,
  };
}

describeDb('AccessibilityCompliance Service', () => {
  beforeAll(async () => {
    // Clean up any existing test data
    await prisma.accessibilityCompliance.deleteMany({
      where: { entity_type: 'page' },
    });
  });

  afterAll(async () => {
    // Clean up test data
    await prisma.accessibilityCompliance.deleteMany({
      where: { entity_type: 'page' },
    });
  });

  describeDb('createAccessibilityCompliance', () => {
    it('creates an accessibility compliance record with required fields', async () => {
      const data = complianceData();
      const result = await createAccessibilityCompliance(data);

      expect(result).toBeDefined();
      expect(result.id).toBeDefined();
      expect(result.entity_type).toBe(data.entityType);
      expect(result.entity_id).toBe(data.entityId);
    });

    it('creates an accessibility compliance record with optional fields', async () => {
      const data = complianceData({
        wcagVersion: '2.1',
        level: 'A',
        status: 'FAIL',
        issues: [{ rule: '1.1.1', impact: 'critical' }],
      });
      const result = await createAccessibilityCompliance(data);

      expect(result).toBeDefined();
      expect(result.wcag_version).toBe('2.1');
      expect(result.level).toBe('A');
      expect(result.status).toBe('FAIL');
    });
  });

  describeDb('listAccessibilityCompliance', () => {
    it('returns an array of accessibility compliance records', async () => {
      const results = await listAccessibilityCompliance();
      expect(Array.isArray(results)).toBe(true);
    });

    it('filters by entity type', async () => {
      const data = complianceData({ entityType: 'product' });
      await createAccessibilityCompliance(data);

      const productCompliance = await listAccessibilityCompliance('product');
      expect(productCompliance.every(c => c.entity_type === 'product')).toBe(true);
    });

    it('filters by entity ID', async () => {
      const data = complianceData({ entityId: 999 });
      await createAccessibilityCompliance(data);

      const specificCompliance = await listAccessibilityCompliance(undefined, 999);
      expect(specificCompliance.every(c => c.entity_id === 999)).toBe(true);
    });
  });

  describeDb('getAccessibilityCompliance', () => {
    it('retrieves a specific accessibility compliance record by ID', async () => {
      const data = complianceData();
      const created = await createAccessibilityCompliance(data);

      const result = await getAccessibilityCompliance(created.id);

      expect(result).toBeDefined();
      expect(result?.id).toBe(created.id);
      expect(result?.entity_type).toBe(data.entityType);
    });

    it('returns null for non-existent ID', async () => {
      const result = await getAccessibilityCompliance(999999);
      expect(result).toBeNull();
    });
  });

  describeDb('updateAccessibilityCompliance', () => {
    it('updates an accessibility compliance record', async () => {
      const data = complianceData();
      const created = await createAccessibilityCompliance(data);

      const result = await updateAccessibilityCompliance(created.id, {
        status: 'FAIL',
        level: 'AAA',
      });

      expect(result).toBeDefined();
      expect(result.status).toBe('FAIL');
      expect(result.level).toBe('AAA');
    });

    it('partially updates an accessibility compliance record', async () => {
      const data = complianceData();
      const created = await createAccessibilityCompliance(data);

      const result = await updateAccessibilityCompliance(created.id, {
        status: 'PASS',
      });

      expect(result).toBeDefined();
      expect(result.status).toBe('PASS');
      expect(result.entity_type).toBe(data.entityType); // Unchanged
    });
  });

  describeDb('deleteAccessibilityCompliance', () => {
    it('deletes an accessibility compliance record', async () => {
      const data = complianceData();
      const created = await createAccessibilityCompliance(data);

      const result = await deleteAccessibilityCompliance(created.id);

      expect(result).toBeDefined();
      expect(result.id).toBe(created.id);

      // Verify it's deleted
      const deleted = await getAccessibilityCompliance(created.id);
      expect(deleted).toBeNull();
    });
  });
});
