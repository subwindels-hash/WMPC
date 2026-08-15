import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { describeDb } from './dbGate.js';
import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../src/config/prismaAdapter.js';
import {
  createAssessment,
  listAssessments,
  getAssessment,
  updateAssessment,
  deleteAssessment,
} from '../src/services/assessment.service.js';

const prisma = new PrismaClient(prismaClientOptions());

// Helper to create test data
function assessmentData(overrides: Partial<Parameters<typeof createAssessment>[0]> = {}) {
  return {
    programId: 1,
    title: `Test Assessment ${Date.now()}`,
    questions: [
      { id: 1, text: 'Question 1', type: 'multiple_choice', options: ['A', 'B', 'C'] },
      { id: 2, text: 'Question 2', type: 'true_false' },
    ],
    passingScore: 70,
    durationMin: 60,
    ...overrides,
  };
}

describeDb('Assessment Service', () => {
  beforeAll(async () => {
    // Clean up any existing test data
    await prisma.assessment.deleteMany({
      where: { title: { contains: 'Test Assessment' } },
    });
  });

  afterAll(async () => {
    // Clean up test data
    await prisma.assessment.deleteMany({
      where: { title: { contains: 'Test Assessment' } },
    });
  });

  describeDb('createAssessment', () => {
    it('creates an Assessment with required fields', async () => {
      const data = assessmentData();
      const result = await createAssessment(data);

      expect(result).toBeDefined();
      expect(result.id).toBeDefined();
      expect(result.program_id).toBe(data.programId);
      expect(result.title).toBe(data.title);
      expect(result.questions).toEqual(data.questions);
      expect(result.passing_score).toBe(70);
      expect(result.duration_min).toBe(60);
    });

    it('creates an Assessment with custom passing score and duration', async () => {
      const data = assessmentData({ passingScore: 85, durationMin: 90 });
      const result = await createAssessment(data);

      expect(result).toBeDefined();
      expect(result.passing_score).toBe(85);
      expect(result.duration_min).toBe(90);
    });

    it('creates an Assessment with empty questions array', async () => {
      const data = assessmentData({ questions: [] });
      const result = await createAssessment(data);

      expect(result).toBeDefined();
      expect(result.questions).toEqual([]);
    });
  });

  describeDb('listAssessments', () => {
    it('returns an array of Assessments', async () => {
      const results = await listAssessments();
      expect(Array.isArray(results)).toBe(true);
    });

    it('filters by programId', async () => {
      const data = assessmentData({ programId: 42 });
      await createAssessment(data);

      const results = await listAssessments(42);
      expect(results.every(a => a.program_id === 42)).toBe(true);
    });
  });

  describeDb('getAssessment', () => {
    it('retrieves a specific Assessment by ID', async () => {
      const data = assessmentData();
      const created = await createAssessment(data);

      const result = await getAssessment(created.id);

      expect(result).toBeDefined();
      expect(result?.id).toBe(created.id);
      expect(result?.title).toBe(data.title);
      expect(result?.program_id).toBe(data.programId);
    });

    it('returns null for non-existent ID', async () => {
      const result = await getAssessment(999999);
      expect(result).toBeNull();
    });
  });

  describeDb('updateAssessment', () => {
    it('updates an Assessment', async () => {
      const data = assessmentData();
      const created = await createAssessment(data);

      const result = await updateAssessment(created.id, {
        title: 'Updated Assessment',
        passingScore: 80,
        durationMin: 120,
      });

      expect(result).toBeDefined();
      expect(result.title).toBe('Updated Assessment');
      expect(result.passing_score).toBe(80);
      expect(result.duration_min).toBe(120);
    });

    it('partially updates an Assessment', async () => {
      const data = assessmentData();
      const created = await createAssessment(data);

      const result = await updateAssessment(created.id, {
        title: 'Partially Updated',
      });

      expect(result).toBeDefined();
      expect(result.title).toBe('Partially Updated');
      expect(result.passing_score).toBe(data.passingScore); // Unchanged
      expect(result.duration_min).toBe(data.durationMin); // Unchanged
    });

    it('updates questions array', async () => {
      const data = assessmentData();
      const created = await createAssessment(data);

      const newQuestions = [
        { id: 1, text: 'New Question 1', type: 'essay' },
      ];
      const result = await updateAssessment(created.id, {
        questions: newQuestions,
      });

      expect(result).toBeDefined();
      expect(result.questions).toEqual(newQuestions);
    });
  });

  describeDb('deleteAssessment', () => {
    it('deletes an Assessment', async () => {
      const data = assessmentData();
      const created = await createAssessment(data);

      const result = await deleteAssessment(created.id);

      expect(result).toBeDefined();
      expect(result.id).toBe(created.id);

      // Verify it's deleted
      const deleted = await getAssessment(created.id);
      expect(deleted).toBeNull();
    });
  });
});
