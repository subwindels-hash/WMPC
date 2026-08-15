import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { describeDb } from './dbGate.js';
import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../src/config/prismaAdapter.js';
import {
  createAssessmentResult,
  listAssessmentResults,
  getAssessmentResult,
  getAssessmentResultByUser,
  updateAssessmentResult,
  deleteAssessmentResult,
} from '../src/services/assessmentResult.service.js';

const prisma = new PrismaClient(prismaClientOptions());

// Helper to create test data
function assessmentResultData(overrides: Partial<Parameters<typeof createAssessmentResult>[0]> = {}) {
  return {
    assessmentId: 1,
    userId: 1,
    score: 85,
    answers: {
      q1: 'A',
      q2: true,
      q3: 'Essay answer',
    },
    passed: true,
    completedAt: new Date(),
    ...overrides,
  };
}

describeDb('AssessmentResult Service', () => {
  beforeAll(async () => {
    // Clean up any existing test data
    await prisma.assessmentResult.deleteMany({
      where: { score: { gt: 80 } },
    });
  });

  afterAll(async () => {
    // Clean up test data
    await prisma.assessmentResult.deleteMany({
      where: { score: { gt: 80 } },
    });
  });

  describeDb('createAssessmentResult', () => {
    it('creates an Assessment Result with required fields', async () => {
      const data = assessmentResultData();
      const result = await createAssessmentResult(data);

      expect(result).toBeDefined();
      expect(result.id).toBeDefined();
      expect(result.assessment_id).toBe(data.assessmentId);
      expect(result.user_id).toBe(data.userId);
      expect(result.score).toBe(85);
      expect(result.answers).toEqual(data.answers);
      expect(result.passed).toBe(true);
    });

    it('creates a failing Assessment Result', async () => {
      const data = assessmentResultData({ score: 45, passed: false });
      const result = await createAssessmentResult(data);

      expect(result).toBeDefined();
      expect(result.score).toBe(45);
      expect(result.passed).toBe(false);
    });

    it('creates an Assessment Result with minimal fields', async () => {
      const data = assessmentResultData({
        answers: undefined,
        passed: undefined,
        completedAt: undefined,
      });
      const result = await createAssessmentResult(data);

      expect(result).toBeDefined();
      expect(result.answers).toEqual({});
      expect(result.passed).toBeNull();
    });

    it('creates a perfect score Assessment Result', async () => {
      const data = assessmentResultData({ score: 100 });
      const result = await createAssessmentResult(data);

      expect(result).toBeDefined();
      expect(result.score).toBe(100);
    });
  });

  describeDb('listAssessmentResults', () => {
    it('returns an array of Assessment Results', async () => {
      const results = await listAssessmentResults();
      expect(Array.isArray(results)).toBe(true);
    });

    it('filters by assessmentId', async () => {
      const data = assessmentResultData({ assessmentId: 42 });
      await createAssessmentResult(data);

      const results = await listAssessmentResults(42);
      expect(results.every(r => r.assessment_id === 42)).toBe(true);
    });

    it('filters by userId', async () => {
      const data = assessmentResultData({ userId: 99 });
      await createAssessmentResult(data);

      const results = await listAssessmentResults(undefined, 99);
      expect(results.every(r => r.user_id === 99)).toBe(true);
    });

    it('filters by passed status', async () => {
      const passedData = assessmentResultData({ passed: true, score: 90 });
      const failedData = assessmentResultData({ passed: false, score: 50, userId: 2 });
      await createAssessmentResult(passedData);
      await createAssessmentResult(failedData);

      const passedResults = await listAssessmentResults(undefined, undefined, true);
      expect(passedResults.every(r => r.passed === true)).toBe(true);

      const failedResults = await listAssessmentResults(undefined, undefined, false);
      expect(failedResults.every(r => r.passed === false)).toBe(true);
    });
  });

  describeDb('getAssessmentResult', () => {
    it('retrieves a specific Assessment Result by ID', async () => {
      const data = assessmentResultData();
      const created = await createAssessmentResult(data);

      const result = await getAssessmentResult(created.id);

      expect(result).toBeDefined();
      expect(result?.id).toBe(created.id);
      expect(result?.score).toBe(data.score);
    });

    it('returns null for non-existent ID', async () => {
      const result = await getAssessmentResult(999999);
      expect(result).toBeNull();
    });
  });

  describeDb('getAssessmentResultByUser', () => {
    it('retrieves an Assessment Result by assessment_id and user_id', async () => {
      const data = assessmentResultData();
      const created = await createAssessmentResult(data);

      const result = await getAssessmentResultByUser(data.assessmentId, data.userId);

      expect(result).toBeDefined();
      expect(result?.id).toBe(created.id);
      expect(result?.assessment_id).toBe(data.assessmentId);
      expect(result?.user_id).toBe(data.userId);
    });

    it('returns null for non-existent combination', async () => {
      const result = await getAssessmentResultByUser(999, 999);
      expect(result).toBeNull();
    });
  });

  describeDb('updateAssessmentResult', () => {
    it('updates an Assessment Result', async () => {
      const data = assessmentResultData();
      const created = await createAssessmentResult(data);

      const result = await updateAssessmentResult(created.id, {
        score: 95,
        passed: true,
        answers: { q1: 'B', q2: false, q3: 'Updated answer' },
      });

      expect(result).toBeDefined();
      expect(result.score).toBe(95);
      expect(result.passed).toBe(true);
      expect(result.answers).toEqual({ q1: 'B', q2: false, q3: 'Updated answer' });
    });

    it('partially updates an Assessment Result', async () => {
      const data = assessmentResultData();
      const created = await createAssessmentResult(data);

      const result = await updateAssessmentResult(created.id, {
        score: 75,
      });

      expect(result).toBeDefined();
      expect(result.score).toBe(75);
      expect(result.passed).toBe(data.passed); // Unchanged
    });

    it('updates passed status based on score', async () => {
      const data = assessmentResultData({ score: 85, passed: true });
      const created = await createAssessmentResult(data);

      const result = await updateAssessmentResult(created.id, {
        score: 65,
        passed: false,
      });

      expect(result).toBeDefined();
      expect(result.score).toBe(65);
      expect(result.passed).toBe(false);
    });
  });

  describeDb('deleteAssessmentResult', () => {
    it('deletes an Assessment Result', async () => {
      const data = assessmentResultData();
      const created = await createAssessmentResult(data);

      const result = await deleteAssessmentResult(created.id);

      expect(result).toBeDefined();
      expect(result.id).toBe(created.id);

      // Verify it's deleted
      const deleted = await getAssessmentResult(created.id);
      expect(deleted).toBeNull();
    });
  });
});
