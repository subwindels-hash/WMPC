import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { describeDb } from './dbGate.js';
import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../src/config/prismaAdapter.js';
import {
  createAssetAssignment,
  listAssetAssignments,
  getAssetAssignment,
  getCurrentAssignment,
  returnAssetAssignment,
  updateAssetAssignment,
  deleteAssetAssignment,
} from '../src/services/assetAssignment.service.js';

const prisma = new PrismaClient(prismaClientOptions());

// Helper to create test data
function assetAssignmentData(overrides: Partial<Parameters<typeof createAssetAssignment>[0]> = {}) {
  return {
    assetId: 1,
    assigneeId: 1,
    assignedBy: 1,
    ...overrides,
  };
}

describeDb('AssetAssignment Service', () => {
  beforeAll(async () => {
    // Clean up any existing test data
    await prisma.assetAssignment.deleteMany({
      where: { assignee_id: { in: [1, 2, 42, 99] } },
    });
  });

  afterAll(async () => {
    // Clean up test data
    await prisma.assetAssignment.deleteMany({
      where: { assignee_id: { in: [1, 2, 42, 99] } },
    });
  });

  describeDb('createAssetAssignment', () => {
    it('creates an Asset Assignment with required fields', async () => {
      const data = assetAssignmentData();
      const result = await createAssetAssignment(data);

      expect(result).toBeDefined();
      expect(result.id).toBeDefined();
      expect(result.asset_id).toBe(data.assetId);
      expect(result.assignee_id).toBe(data.assigneeId);
      expect(result.assigned_by).toBe(data.assignedBy);
    });

    it('creates an Asset Assignment with default assignedAt', async () => {
      const data = assetAssignmentData({ assignedAt: undefined });
      const result = await createAssetAssignment(data);

      expect(result).toBeDefined();
      expect(result.assigned_at).toBeDefined();
    });

    it('creates an Asset Assignment without assignedBy', async () => {
      const data = assetAssignmentData({ assignedBy: undefined });
      const result = await createAssetAssignment(data);

      expect(result).toBeDefined();
      expect(result.assigned_by).toBeNull();
    });

    it('creates assignments for different assets and assignees', async () => {
      const data1 = assetAssignmentData({ assetId: 1, assigneeId: 1 });
      const data2 = assetAssignmentData({ assetId: 2, assigneeId: 2 });
      const data3 = assetAssignmentData({ assetId: 3, assigneeId: 3 });
      
      const result1 = await createAssetAssignment(data1);
      const result2 = await createAssetAssignment(data2);
      const result3 = await createAssetAssignment(data3);

      expect(result1.asset_id).toBe(1);
      expect(result2.asset_id).toBe(2);
      expect(result3.asset_id).toBe(3);
    });
  });

  describeDb('listAssetAssignments', () => {
    it('returns an array of Asset Assignments', async () => {
      const results = await listAssetAssignments();
      expect(Array.isArray(results)).toBe(true);
    });

    it('filters by assetId', async () => {
      const data = assetAssignmentData({ assetId: 42 });
      await createAssetAssignment(data);

      const results = await listAssetAssignments(42);
      expect(results.every(a => a.asset_id === 42)).toBe(true);
    });

    it('filters by assigneeId', async () => {
      const data = assetAssignmentData({ assigneeId: 99 });
      await createAssetAssignment(data);

      const results = await listAssetAssignments(undefined, 99);
      expect(results.every(a => a.assignee_id === 99)).toBe(true);
    });

    it('filters by returned status', async () => {
      // Create a returned assignment
      const data1 = assetAssignmentData();
      const created1 = await createAssetAssignment(data1);
      await returnAssetAssignment(created1.id);

      // Create an active assignment
      const data2 = assetAssignmentData({ assetId: 2, assigneeId: 2 });
      await createAssetAssignment(data2);

      const returnedAssignments = await listAssetAssignments(undefined, undefined, true);
      expect(returnedAssignments.every(a => a.returned_at !== null)).toBe(true);

      const activeAssignments = await listAssetAssignments(undefined, undefined, false);
      expect(activeAssignments.every(a => a.returned_at === null)).toBe(true);
    });
  });

  describeDb('getAssetAssignment', () => {
    it('retrieves a specific Asset Assignment by ID', async () => {
      const data = assetAssignmentData();
      const created = await createAssetAssignment(data);

      const result = await getAssetAssignment(created.id);

      expect(result).toBeDefined();
      expect(result?.id).toBe(created.id);
      expect(result?.asset_id).toBe(data.assetId);
      expect(result?.assignee_id).toBe(data.assigneeId);
    });

    it('returns null for non-existent ID', async () => {
      const result = await getAssetAssignment(999999);
      expect(result).toBeNull();
    });
  });

  describeDb('getCurrentAssignment', () => {
    it('retrieves the current (not returned) assignment for an asset', async () => {
      const data = assetAssignmentData();
      const created = await createAssetAssignment(data);

      const result = await getCurrentAssignment(data.assetId);

      expect(result).toBeDefined();
      expect(result?.id).toBe(created.id);
      expect(result?.returned_at).toBeNull();
    });

    it('returns null for asset with no current assignment', async () => {
      // Create and return an assignment
      const data = assetAssignmentData();
      const created = await createAssetAssignment(data);
      await returnAssetAssignment(created.id);

      const result = await getCurrentAssignment(data.assetId);
      expect(result).toBeNull();
    });

    it('returns the most recent active assignment', async () => {
      const assetId = 100;
      const data1 = assetAssignmentData({ assetId, assigneeId: 1 });
      const data2 = assetAssignmentData({ assetId, assigneeId: 2 });
      await createAssetAssignment(data1);
      const created2 = await createAssetAssignment(data2);

      const result = await getCurrentAssignment(assetId);

      expect(result).toBeDefined();
      expect(result?.id).toBe(created2.id);
      expect(result?.assignee_id).toBe(2);
    });
  });

  describeDb('returnAssetAssignment', () => {
    it('marks an Asset Assignment as returned', async () => {
      const data = assetAssignmentData();
      const created = await createAssetAssignment(data);

      const beforeReturn = await getAssetAssignment(created.id);
      expect(beforeReturn?.returned_at).toBeNull();

      const result = await returnAssetAssignment(created.id);

      expect(result).toBeDefined();
      expect(result.returned_at).toBeDefined();

      const afterReturn = await getAssetAssignment(created.id);
      expect(afterReturn?.returned_at).toBeDefined();
    });
  });

  describeDb('updateAssetAssignment', () => {
    it('updates an Asset Assignment', async () => {
      const data = assetAssignmentData();
      const created = await createAssetAssignment(data);

      const result = await updateAssetAssignment(created.id, {
        assigneeId: 2,
        assignedBy: 2,
      });

      expect(result).toBeDefined();
      expect(result.assignee_id).toBe(2);
      expect(result.assigned_by).toBe(2);
    });

    it('partially updates an Asset Assignment', async () => {
      const data = assetAssignmentData();
      const created = await createAssetAssignment(data);

      const result = await updateAssetAssignment(created.id, {
        assigneeId: 3,
      });

      expect(result).toBeDefined();
      expect(result.assignee_id).toBe(3);
      expect(result.assigned_by).toBe(data.assignedBy); // Unchanged
    });

    it('updates returnedAt timestamp', async () => {
      const data = assetAssignmentData();
      const created = await createAssetAssignment(data);

      const returnDate = new Date('2024-01-15');
      const result = await updateAssetAssignment(created.id, {
        returnedAt: returnDate,
      });

      expect(result).toBeDefined();
      expect(result.returned_at).toEqual(returnDate);
    });
  });

  describeDb('deleteAssetAssignment', () => {
    it('deletes an Asset Assignment', async () => {
      const data = assetAssignmentData();
      const created = await createAssetAssignment(data);

      const result = await deleteAssetAssignment(created.id);

      expect(result).toBeDefined();
      expect(result.id).toBe(created.id);

      // Verify it's deleted
      const deleted = await getAssetAssignment(created.id);
      expect(deleted).toBeNull();
    });
  });
});
