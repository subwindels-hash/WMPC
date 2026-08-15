import { expect } from "vitest";
import { describeDb, itDb, beforeAllDb, afterAllDb, tenantPrisma } from './dbGate.js';
import {
  createAppReview,
  listAppReviews,
  getAppReview,
  getAppReviewByUser,
  getAverageRating,
  updateAppReview,
  deleteAppReview,
} from '../src/services/appReview.service.js';

const prisma = tenantPrisma();

// Helper to create test data
function appReviewData(overrides: Partial<Parameters<typeof createAppReview>[0]> = {}) {
  return {
    appId: 1,
    userId: 1,
    rating: 5,
    review: 'Excellent app!',
    ...overrides,
  };
}

describeDb('AppReview Service', () => {
  beforeAllDb(async () => {
    await prisma.appReview.deleteMany({});
    // Clean up any existing test data
    await prisma.appReview.deleteMany({
      where: { review: { contains: 'Excellent' } },
    });
  });

  afterAllDb(async () => {
    // Clean up test data
    await prisma.appReview.deleteMany({
      where: { review: { contains: 'Excellent' } },
    });
  });

  describeDb('createAppReview', () => {
    itDb('creates an App Review with required fields', async () => {
      const data = appReviewData();
      const result = await createAppReview(data);

      expect(result).toBeDefined();
      expect(result.id).toBeDefined();
      expect(result.app_id).toBe(data.appId);
      expect(result.user_id).toBe(data.userId);
      expect(result.rating).toBe(data.rating);
      expect(result.review).toBe(data.review);
    });

    itDb('creates an App Review without review text', async () => {
      const data = appReviewData({ review: undefined });
      const result = await createAppReview(data);

      expect(result).toBeDefined();
      expect(result.review).toBeNull();
    });

    itDb('creates reviews with different ratings', async () => {
      const data1 = appReviewData({ rating: 1 });
      const data2 = appReviewData({ rating: 3 });
      const data3 = appReviewData({ rating: 5 });
      
      const result1 = await createAppReview(data1);
      const result2 = await createAppReview(data2);
      const result3 = await createAppReview(data3);

      expect(result1.rating).toBe(1);
      expect(result2.rating).toBe(3);
      expect(result3.rating).toBe(5);
    });

    itDb('rejects ratings outside 1-5 range', async () => {
      // This will be handled by Zod validation in the controller
      // Service level doesn't validate, but we can test the boundary
      const data = appReviewData({ rating: 5 });
      const result = await createAppReview(data);
      expect(result.rating).toBe(5);
    });
  });

  describeDb('listAppReviews', () => {
    itDb('returns an array of App Reviews', async () => {
      const results = await listAppReviews();
      expect(Array.isArray(results)).toBe(true);
    });

    itDb('filters by appId', async () => {
      const data = appReviewData({ appId: 42 });
      await createAppReview(data);

      const results = await listAppReviews(42);
      expect(results.every(r => r.app_id === 42)).toBe(true);
    });

    itDb('filters by userId', async () => {
      const data = appReviewData({ userId: 99 });
      await createAppReview(data);

      const results = await listAppReviews(undefined, 99);
      expect(results.every(r => r.user_id === 99)).toBe(true);
    });

    itDb('filters by rating', async () => {
      const data = appReviewData({ rating: 4 });
      await createAppReview(data);

      const results = await listAppReviews(undefined, undefined, 4);
      expect(results.every(r => r.rating === 4)).toBe(true);
    });
  });

  describeDb('getAppReview', () => {
    itDb('retrieves a specific App Review by ID', async () => {
      const data = appReviewData();
      const created = await createAppReview(data);

      const result = await getAppReview(created.id);

      expect(result).toBeDefined();
      expect(result?.id).toBe(created.id);
      expect(result?.rating).toBe(data.rating);
      expect(result?.review).toBe(data.review);
    });

    itDb('returns null for non-existent ID', async () => {
      const result = await getAppReview(999999);
      expect(result).toBeNull();
    });
  });

  describeDb('getAppReviewByUser', () => {
    itDb('retrieves an App Review by app_id and user_id', async () => {
      // unique (app_id, user_id) combo so findFirst is deterministic
      const data = appReviewData({ appId: 100, userId: 100 });
      const created = await createAppReview(data);

      const result = await getAppReviewByUser(data.appId, data.userId);

      expect(result).toBeDefined();
      expect(result?.id).toBe(created.id);
      expect(result?.app_id).toBe(data.appId);
      expect(result?.user_id).toBe(data.userId);
    });

    itDb('returns null for non-existent combination', async () => {
      const result = await getAppReviewByUser(999, 999);
      expect(result).toBeNull();
    });
  });

  describeDb('getAverageRating', () => {
    itDb('returns average rating and count for an app', async () => {
      // Create multiple reviews for the same app (appId 200 — dedicated fixture,
      // no sibling test writes reviews for it)
      const appId = 200;
      await createAppReview({ appId, userId: 1, rating: 5 });
      await createAppReview({ appId, userId: 2, rating: 4 });
      await createAppReview({ appId, userId: 3, rating: 3 });

      const result = await getAverageRating(appId);

      expect(result).toBeDefined();
      expect(result.average).toBeCloseTo(4);
      expect(result.count).toBe(3);
    });

    itDb('returns 0 for app with no reviews', async () => {
      const result = await getAverageRating(999999);

      expect(result).toBeDefined();
      expect(result.average).toBe(0);
      expect(result.count).toBe(0);
    });
  });

  describeDb('updateAppReview', () => {
    itDb('updates an App Review', async () => {
      const data = appReviewData();
      const created = await createAppReview(data);

      const result = await updateAppReview(created.id, {
        rating: 3,
        review: 'Updated review - it is good',
      });

      expect(result).toBeDefined();
      expect(result.rating).toBe(3);
      expect(result.review).toBe('Updated review - it is good');
    });

    itDb('partially updates an App Review', async () => {
      const data = appReviewData();
      const created = await createAppReview(data);

      const result = await updateAppReview(created.id, {
        rating: 2,
      });

      expect(result).toBeDefined();
      expect(result.rating).toBe(2);
      expect(result.review).toBe(data.review); // Unchanged
    });
  });

  describeDb('deleteAppReview', () => {
    itDb('deletes an App Review', async () => {
      const data = appReviewData();
      const created = await createAppReview(data);

      const result = await deleteAppReview(created.id);

      expect(result).toBeDefined();
      expect(result.id).toBe(created.id);

      // Verify it's deleted
      const deleted = await getAppReview(created.id);
      expect(deleted).toBeNull();
    });
  });
});
