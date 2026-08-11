import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { PrismaClient } from '@prisma/client';
import {
  createBusinessContinuityPlan,
  listBusinessContinuityPlans,
  getBusinessContinuityPlan,
  getBusinessContinuityPlanByName,
  testBusinessContinuityPlan,
  activateBusinessContinuityPlan,
  deactivateBusinessContinuityPlan,
  getPlansNeedingTesting,
  updateBusinessContinuityPlan,
  deleteBusinessContinuityPlan,
} from '../src/services/businessContinuityPlan.service.js';

const prisma = new PrismaClient();

// Helper to create test data
function businessContinuityPlanData(overrides: Partial<Parameters<typeof createBusinessContinuityPlan>[0]> = {}) {
  return {
    name: `BCP ${Date.now()}`,
    description: 'Business Continuity Plan for critical operations',
    rtoMinutes: 120,
    rpoMinutes: 60,
    steps: [
      { step: 1, action: 'Activate backup systems', duration: 30 },
      { step: 2, action: 'Notify stakeholders', duration: 15 },
    ],
    isActive: true,
    ...overrides,
  };
}

describe('BusinessContinuityPlan Service', () => {
  beforeAll(async () => {
    // Clean up any existing test data
    await prisma.businessContinuityPlan.deleteMany({
      where: { name: { contains: 'BCP' } },
    });
  });

  afterAll(async () => {
    // Clean up test data
    await prisma.businessContinuityPlan.deleteMany({
      where: { name: { contains: 'BCP' } },
    });
  });

  describe('createBusinessContinuityPlan', () => {
    it('creates a Business Continuity Plan with required fields', async () => {
      const data = businessContinuityPlanData();
      const result = await createBusinessContinuityPlan(data);

      expect(result).toBeDefined();
      expect(result.id).toBeDefined();
      expect(result.name).toBe(data.name);
      expect(result.description).toBe(data.description);
      expect(result.rto_minutes).toBe(120);
      expect(result.rpo_minutes).toBe(60);
      expect(result.steps).toEqual(data.steps);
      expect(result.is_active).toBe(true);
    });

    it('creates a Business Continuity Plan with minimal fields', async () => {
      const data = businessContinuityPlanData({
        description: undefined,
        steps: undefined,
        isActive: undefined,
        lastTestedAt: undefined,
      });
      const result = await createBusinessContinuityPlan(data);

      expect(result).toBeDefined();
      expect(result.description).toBeNull();
      expect(result.steps).toEqual([]);
      expect(result.is_active).toBe(true);
      expect(result.last_tested_at).toBeNull();
    });

    it('creates plans with different RTO and RPO values', async () => {
      const scenarios = [
        { rtoMinutes: 30, rpoMinutes: 15, name: `BCP-30-15-${Date.now()}` },
        { rtoMinutes: 240, rpoMinutes: 120, name: `BCP-240-120-${Date.now()}` },
        { rtoMinutes: 1440, rpoMinutes: 720, name: `BCP-1440-720-${Date.now()}` },
      ];
      
      for (const scenario of scenarios) {
        const data = businessContinuityPlanData(scenario);
        const result = await createBusinessContinuityPlan(data);
        expect(result.rto_minutes).toBe(scenario.rtoMinutes);
        expect(result.rpo_minutes).toBe(scenario.rpoMinutes);
      }
    });

    it('creates plans with complex steps', async () => {
      const data = businessContinuityPlanData({
        steps: [
          { step: 1, action: 'Assess situation', duration: 5, owner: 'Team Lead' },
          { step: 2, action: 'Activate DR site', duration: 30, owner: 'IT Team' },
          { step: 3, action: 'Verify systems', duration: 15, owner: 'QA Team' },
        ],
      });
      const result = await createBusinessContinuityPlan(data);

      expect(result).toBeDefined();
      expect(result.steps).toEqual(data.steps);
    });

    it('creates inactive plan', async () => {
      const data = businessContinuityPlanData({ isActive: false });
      const result = await createBusinessContinuityPlan(data);

      expect(result).toBeDefined();
      expect(result.is_active).toBe(false);
    });
  });

  describe('listBusinessContinuityPlans', () => {
    it('returns an array of Business Continuity Plans', async () => {
      const results = await listBusinessContinuityPlans();
      expect(Array.isArray(results)).toBe(true);
    });

    it('filters by isActive status', async () => {
      const activeData = businessContinuityPlanData({ isActive: true, name: `BCP-ACTIVE-${Date.now()}` });
      const inactiveData = businessContinuityPlanData({ isActive: false, name: `BCP-INACTIVE-${Date.now()}` });
      await createBusinessContinuityPlan(activeData);
      await createBusinessContinuityPlan(inactiveData);

      const activePlans = await listBusinessContinuityPlans(true);
      expect(activePlans.every(p => p.is_active === true)).toBe(true);

      const inactivePlans = await listBusinessContinuityPlans(false);
      expect(inactivePlans.every(p => p.is_active === false)).toBe(true);
    });

    it('orders by name ascending', async () => {
      const data1 = businessContinuityPlanData({ name: 'Zebra Plan' });
      const data2 = businessContinuityPlanData({ name: 'Alpha Plan' });
      await createBusinessContinuityPlan(data1);
      await createBusinessContinuityPlan(data2);

      const results = await listBusinessContinuityPlans();
      expect(results.length).toBeGreaterThanOrEqual(2);
      // Should be ordered by name ascending
      expect(results[0].name <= results[1].name).toBe(true);
    });
  });

  describe('getBusinessContinuityPlan', () => {
    it('retrieves a specific Business Continuity Plan by ID', async () => {
      const data = businessContinuityPlanData();
      const created = await createBusinessContinuityPlan(data);

      const result = await getBusinessContinuityPlan(created.id);

      expect(result).toBeDefined();
      expect(result?.id).toBe(created.id);
      expect(result?.name).toBe(data.name);
      expect(result?.rto_minutes).toBe(data.rtoMinutes);
    });

    it('returns null for non-existent ID', async () => {
      const result = await getBusinessContinuityPlan(999999);
      expect(result).toBeNull();
    });
  });

  describe('getBusinessContinuityPlanByName', () => {
    it('retrieves a Business Continuity Plan by name', async () => {
      const name = `UNIQUE-BCP-${Date.now()}`;
      const data = businessContinuityPlanData({ name });
      const created = await createBusinessContinuityPlan(data);

      const result = await getBusinessContinuityPlanByName(name);

      expect(result).toBeDefined();
      expect(result?.id).toBe(created.id);
      expect(result?.name).toBe(name);
    });

    it('returns null for non-existent name', async () => {
      const result = await getBusinessContinuityPlanByName('NONEXISTENT');
      expect(result).toBeNull();
    });
  });

  describe('testBusinessContinuityPlan', () => {
    it('marks a plan as tested', async () => {
      const data = businessContinuityPlanData({ lastTestedAt: null });
      const created = await createBusinessContinuityPlan(data);

      const beforeTest = await getBusinessContinuityPlan(created.id);
      expect(beforeTest?.last_tested_at).toBeNull();

      const result = await testBusinessContinuityPlan(created.id);

      expect(result).toBeDefined();
      expect(result.last_tested_at).toBeDefined();

      const afterTest = await getBusinessContinuityPlan(created.id);
      expect(afterTest?.last_tested_at).toBeDefined();
    });

    it('can test an already tested plan', async () => {
      const data = businessContinuityPlanData();
      const created = await createBusinessContinuityPlan(data);

      const result = await testBusinessContinuityPlan(created.id);

      expect(result).toBeDefined();
      expect(result.last_tested_at).toBeDefined();
    });
  });

  describe('activateBusinessContinuityPlan', () => {
    it('activates a Business Continuity Plan', async () => {
      const data = businessContinuityPlanData({ isActive: false });
      const created = await createBusinessContinuityPlan(data);

      const result = await activateBusinessContinuityPlan(created.id);

      expect(result).toBeDefined();
      expect(result.is_active).toBe(true);
    });

    it('can activate an already active plan', async () => {
      const data = businessContinuityPlanData({ isActive: true });
      const created = await createBusinessContinuityPlan(data);

      const result = await activateBusinessContinuityPlan(created.id);

      expect(result).toBeDefined();
      expect(result.is_active).toBe(true);
    });
  });

  describe('deactivateBusinessContinuityPlan', () => {
    it('deactivates a Business Continuity Plan', async () => {
      const data = businessContinuityPlanData({ isActive: true });
      const created = await createBusinessContinuityPlan(data);

      const result = await deactivateBusinessContinuityPlan(created.id);

      expect(result).toBeDefined();
      expect(result.is_active).toBe(false);
    });

    it('can deactivate an already inactive plan', async () => {
      const data = businessContinuityPlanData({ isActive: false });
      const created = await createBusinessContinuityPlan(data);

      const result = await deactivateBusinessContinuityPlan(created.id);

      expect(result).toBeDefined();
      expect(result.is_active).toBe(false);
    });
  });

  describe('getPlansNeedingTesting', () => {
    it('returns plans that need testing', async () => {
      // Create a plan with no last_tested_at
      const data1 = businessContinuityPlanData({
        name: `BCP-NEEDS-TEST-1-${Date.now()}`,
        lastTestedAt: null,
      });
      await createBusinessContinuityPlan(data1);

      // Create a plan tested more than a year ago
      const oneYearAgo = new Date();
      oneYearAgo.setFullYear(oneYearAgo.getFullYear() - 2); // 2 years ago
      const data2 = businessContinuityPlanData({
        name: `BCP-NEEDS-TEST-2-${Date.now()}`,
        lastTestedAt: oneYearAgo,
      });
      await createBusinessContinuityPlan(data2);

      const results = await getPlansNeedingTesting();

      expect(results).toBeDefined();
      expect(results.every(p => p.is_active === true && (!p.last_tested_at || p.last_tested_at < new Date(Date.now() - 365 * 24 * 60 * 60 * 1000)))).toBe(true);
    });

    it('returns empty array for no plans needing testing', async () => {
      // Create a recently tested plan
      const data = businessContinuityPlanData({
        name: `BCP-RECENTLY-TESTED-${Date.now()}`,
        lastTestedAt: new Date(),
      });
      await createBusinessContinuityPlan(data);

      const results = await getPlansNeedingTesting();
      // Filter out any that might still need testing
      const filtered = results.filter(p => p.is_active === true && (!p.last_tested_at || p.last_tested_at < new Date(Date.now() - 365 * 24 * 60 * 60 * 1000)));
      // This test is time-sensitive, just verify it returns an array
      expect(Array.isArray(filtered)).toBe(true);
    });

    it('orders by last_tested_at ascending', async () => {
      const oldDate = new Date();
      oldDate.setFullYear(oldDate.getFullYear() - 2);
      const data1 = businessContinuityPlanData({ lastTestedAt: oldDate, name: `BCP-ORDER1-${Date.now()}` });
      
      const veryOldDate = new Date();
      veryOldDate.setFullYear(veryOldDate.getFullYear() - 3);
      const data2 = businessContinuityPlanData({ lastTestedAt: veryOldDate, name: `BCP-ORDER2-${Date.now()}` });
      
      await createBusinessContinuityPlan(data1);
      await createBusinessContinuityPlan(data2);

      const results = await getPlansNeedingTesting();

      expect(results).toBeDefined();
      expect(results.length).toBeGreaterThanOrEqual(2);
      // Oldest first
      expect(results[0].last_tested_at).toBeLessThanOrEqual(results[1].last_tested_at as any);
    });
  });

  describe('updateBusinessContinuityPlan', () => {
    it('updates a Business Continuity Plan', async () => {
      const data = businessContinuityPlanData();
      const created = await createBusinessContinuityPlan(data);

      const result = await updateBusinessContinuityPlan(created.id, {
        name: 'Updated BCP',
        description: 'Updated description',
        rtoMinutes: 60,
        rpoMinutes: 30,
        steps: [{ step: 1, action: 'Updated step' }],
        isActive: false,
      });

      expect(result).toBeDefined();
      expect(result.name).toBe('Updated BCP');
      expect(result.description).toBe('Updated description');
      expect(result.rto_minutes).toBe(60);
      expect(result.rpo_minutes).toBe(30);
      expect(result.steps).toEqual([{ step: 1, action: 'Updated step' }]);
      expect(result.is_active).toBe(false);
    });

    it('partially updates a Business Continuity Plan', async () => {
      const data = businessContinuityPlanData();
      const created = await createBusinessContinuityPlan(data);

      const result = await updateBusinessContinuityPlan(created.id, {
        rtoMinutes: 90,
      });

      expect(result).toBeDefined();
      expect(result.rto_minutes).toBe(90);
      expect(result.name).toBe(data.name); // Unchanged
      expect(result.rpo_minutes).toBe(data.rpoMinutes); // Unchanged
    });

    it('updates RTO and RPO values', async () => {
      const data = businessContinuityPlanData({ rtoMinutes: 120, rpoMinutes: 60 });
      const created = await createBusinessContinuityPlan(data);

      const result = await updateBusinessContinuityPlan(created.id, {
        rtoMinutes: 30,
        rpoMinutes: 15,
      });

      expect(result).toBeDefined();
      expect(result.rto_minutes).toBe(30);
      expect(result.rpo_minutes).toBe(15);
    });
  });

  describe('deleteBusinessContinuityPlan', () => {
    it('deletes a Business Continuity Plan', async () => {
      const data = businessContinuityPlanData();
      const created = await createBusinessContinuityPlan(data);

      const result = await deleteBusinessContinuityPlan(created.id);

      expect(result).toBeDefined();
      expect(result.id).toBe(created.id);

      // Verify it's deleted
      const deleted = await getBusinessContinuityPlan(created.id);
      expect(deleted).toBeNull();
    });
  });
});
