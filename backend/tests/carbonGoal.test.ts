import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { PrismaClient } from '@prisma/client';
import {
  createCarbonGoal,
  listCarbonGoals,
  getCarbonGoal,
  getCarbonGoalByYear,
  getLatestCarbonGoal,
  getCarbonGoalProgress,
  getCarbonGoalsWithProgress,
  updateCurrentTons,
  updateCarbonGoal,
  deleteCarbonGoal,
} from '../src/services/carbonGoal.service.js';

const prisma = new PrismaClient();

// Helper to create test data
function carbonGoalData(overrides: Partial<Parameters<typeof createCarbonGoal>[0]> = {}) {
  return {
    year: 2024 + Math.floor(Date.now() / 10000) % 10,
    targetTons: 1000.00,
    baselineTons: 1500.00,
    currentTons: 500.00,
    status: 'ON_TRACK',
    ...overrides,
  };
}

describe('CarbonGoal Service', () => {
  beforeAll(async () => {
    await prisma.carbonGoal.deleteMany({
      where: { target_tons: { gt: 0 } },
    });
  });

  afterAll(async () => {
    await prisma.carbonGoal.deleteMany({
      where: { target_tons: { gt: 0 } },
    });
  });

  describe('createCarbonGoal', () => {
    it('creates a Carbon Goal with required fields', async () => {
      const data = carbonGoalData();
      const result = await createCarbonGoal(data);
      expect(result).toBeDefined();
      expect(result.id).toBeDefined();
      expect(result.year).toBe(data.year);
      expect(result.target_tons).toBe(1000.00);
      expect(result.baseline_tons).toBe(1500.00);
      expect(result.current_tons).toBe(500.00);
      expect(result.status).toBe('ON_TRACK');
    });

    it('creates a Carbon Goal with default current tons', async () => {
      const data = carbonGoalData({ currentTons: undefined });
      const result = await createCarbonGoal(data);
      expect(result).toBeDefined();
      expect(result.current_tons).toBe(0);
    });

    it('creates Carbon Goals for different years', async () => {
      const years = [2024, 2025, 2026, 2027, 2028];
      for (const year of years) {
        const data = carbonGoalData({ year });
        const result = await createCarbonGoal(data);
        expect(result.year).toBe(year);
      }
    });

    it('creates Carbon Goals with different statuses', async () => {
      const statuses = ['ON_TRACK', 'BEHIND', 'ACHIEVED'];
      for (const status of statuses) {
        const data = carbonGoalData({ status, year: 2024 + statuses.indexOf(status) });
        const result = await createCarbonGoal(data);
        expect(result.status).toBe(status);
      }
    });
  });

  describe('listCarbonGoals', () => {
    it('returns an array of Carbon Goals', async () => {
      const results = await listCarbonGoals();
      expect(Array.isArray(results)).toBe(true);
    });

    it('filters by year', async () => {
      const year = 2030;
      const data = carbonGoalData({ year });
      await createCarbonGoal(data);
      const results = await listCarbonGoals(year);
      expect(results.every(g => g.year === year)).toBe(true);
    });

    it('filters by status', async () => {
      const status = 'BEHIND';
      const data = carbonGoalData({ status, year: 2031 });
      await createCarbonGoal(data);
      const results = await listCarbonGoals(undefined, status);
      expect(results.every(g => g.status === status)).toBe(true);
    });

    it('orders by year descending', async () => {
      const data1 = carbonGoalData({ year: 2024 });
      const data2 = carbonGoalData({ year: 2025 });
      await createCarbonGoal(data1);
      await createCarbonGoal(data2);
      const results = await listCarbonGoals();
      expect(results.length).toBeGreaterThanOrEqual(2);
      expect(results[0].year >= results[1].year).toBe(true);
    });
  });

  describe('getCarbonGoal', () => {
    it('retrieves a specific Carbon Goal by ID', async () => {
      const data = carbonGoalData();
      const created = await createCarbonGoal(data);
      const result = await getCarbonGoal(created.id);
      expect(result).toBeDefined();
      expect(result?.id).toBe(created.id);
    });

    it('returns null for non-existent ID', async () => {
      const result = await getCarbonGoal(999999);
      expect(result).toBeNull();
    });
  });

  describe('getCarbonGoalByYear', () => {
    it('retrieves a Carbon Goal by year', async () => {
      const year = 2035;
      const data = carbonGoalData({ year });
      const created = await createCarbonGoal(data);
      const result = await getCarbonGoalByYear(year);
      expect(result).toBeDefined();
      expect(result?.id).toBe(created.id);
      expect(result?.year).toBe(year);
    });

    it('returns null for non-existent year', async () => {
      const result = await getCarbonGoalByYear(9999);
      expect(result).toBeNull();
    });
  });

  describe('getLatestCarbonGoal', () => {
    it('returns the latest Carbon Goal', async () => {
      const data1 = carbonGoalData({ year: 2024 });
      const data2 = carbonGoalData({ year: 2026 });
      await createCarbonGoal(data1);
      const created2 = await createCarbonGoal(data2);
      const result = await getLatestCarbonGoal();
      expect(result).toBeDefined();
      expect(result?.year).toBe(2026);
    });

    it('returns null for no goals', async () => {
      await prisma.carbonGoal.deleteMany({});
      const result = await getLatestCarbonGoal();
      expect(result).toBeNull();
    });
  });

  describe('getCarbonGoalProgress', () => {
    it('returns progress percentage and reduction', async () => {
      const data = carbonGoalData({
        targetTons: 1000,
        baselineTons: 1500,
        currentTons: 500,
      });
      const created = await createCarbonGoal(data);
      const result = await getCarbonGoalProgress(created.id);
      expect(result).toBeDefined();
      expect(result?.progress_percentage).toBe(50);
      expect(result?.reduction_tons).toBe(1000);
      expect(result?.reduction_percentage).toBeCloseTo(66.6667);
    });

    it('returns null for non-existent goal', async () => {
      const result = await getCarbonGoalProgress(999999);
      expect(result).toBeNull();
    });

    it('calculates 100% progress when target achieved', async () => {
      const data = carbonGoalData({
        targetTons: 1000,
        baselineTons: 1500,
        currentTons: 1000,
      });
      const created = await createCarbonGoal(data);
      const result = await getCarbonGoalProgress(created.id);
      expect(result).toBeDefined();
      expect(result?.progress_percentage).toBe(100);
    });
  });

  describe('getCarbonGoalsWithProgress', () => {
    it('returns all goals with progress calculations', async () => {
      const data1 = carbonGoalData({ year: 2024 });
      const data2 = carbonGoalData({ year: 2025 });
      await createCarbonGoal(data1);
      await createCarbonGoal(data2);
      const results = await getCarbonGoalsWithProgress();
      expect(results).toBeDefined();
      expect(results.length).toBeGreaterThanOrEqual(2);
      expect(results[0].progress_percentage).toBeDefined();
      expect(results[0].reduction_tons).toBeDefined();
    });
  });

  describe('updateCurrentTons', () => {
    it('updates current tons and status', async () => {
      const data = carbonGoalData({
        targetTons: 1000,
        baselineTons: 1500,
        currentTons: 0,
        status: 'ON_TRACK',
      });
      const created = await createCarbonGoal(data);
      const result = await updateCurrentTons(created.id, 800);
      expect(result).toBeDefined();
      expect(result.current_tons).toBe(800);
      expect(result.status).toBe('BEHIND');
    });

    it('sets status to ACHIEVED when target met', async () => {
      const data = carbonGoalData({
        targetTons: 1000,
        baselineTons: 1500,
        currentTons: 0,
      });
      const created = await createCarbonGoal(data);
      const result = await updateCurrentTons(created.id, 1200);
      expect(result).toBeDefined();
      expect(result.status).toBe('ACHIEVED');
    });

    it('sets status to ON_TRACK when below baseline', async () => {
      const data = carbonGoalData({
        targetTons: 1000,
        baselineTons: 1500,
        currentTons: 0,
      });
      const created = await createCarbonGoal(data);
      const result = await updateCurrentTons(created.id, 400);
      expect(result).toBeDefined();
      expect(result.status).toBe('ON_TRACK');
    });
  });

  describe('updateCarbonGoal', () => {
    it('updates a Carbon Goal', async () => {
      const data = carbonGoalData();
      const created = await createCarbonGoal(data);
      const result = await updateCarbonGoal(created.id, {
        year: 2030,
        targetTons: 2000,
        baselineTons: 2500,
        currentTons: 1000,
        status: 'BEHIND',
      });
      expect(result).toBeDefined();
      expect(result.year).toBe(2030);
      expect(result.target_tons).toBe(2000);
      expect(result.baseline_tons).toBe(2500);
      expect(result.current_tons).toBe(1000);
      expect(result.status).toBe('BEHIND');
    });

    it('partially updates a Carbon Goal', async () => {
      const data = carbonGoalData();
      const created = await createCarbonGoal(data);
      const result = await updateCarbonGoal(created.id, {
        targetTons: 1200,
      });
      expect(result).toBeDefined();
      expect(result.target_tons).toBe(1200);
      expect(result.year).toBe(data.year); // Unchanged
    });
  });

  describe('deleteCarbonGoal', () => {
    it('deletes a Carbon Goal', async () => {
      const data = carbonGoalData();
      const created = await createCarbonGoal(data);
      const result = await deleteCarbonGoal(created.id);
      expect(result).toBeDefined();
      expect(result.id).toBe(created.id);
      const deleted = await getCarbonGoal(created.id);
      expect(deleted).toBeNull();
    });
  });
});
