import { expect } from "vitest";
import { describeDb, itDb, beforeAllDb, afterAllDb, tenantPrisma } from './dbGate.js';
import { uniq } from './dbGate.js';
import {
  createApiMonetization,
  listApiMonetizations,
  getApiMonetization,
  getApiMonetizationByApiId,
  updateApiMonetization,
  deleteApiMonetization,
} from '../src/services/apiMonetization.service.js';

const prisma = tenantPrisma();

// Helper to create test data
function apiMonetizationData(overrides: Partial<Parameters<typeof createApiMonetization>[0]> = {}) {
  return {
    apiId: 1,
    pricingModel: 'subscription',
    price: 99.99,
    currency: 'USD',
    ...overrides,
  };
}

describeDb('ApiMonetization Service', () => {
  beforeAllDb(async () => {
    await prisma.apiMonetization.deleteMany({});
    // Clean up any existing test data
    await prisma.apiMonetization.deleteMany({
      where: { pricing_model: 'subscription' },
    });
  });

  afterAllDb(async () => {
    // Clean up test data
    await prisma.apiMonetization.deleteMany({
      where: { pricing_model: 'subscription' },
    });
  });

  describeDb('createApiMonetization', () => {
    itDb('creates an API Monetization entry with required fields', async () => {
      const data = apiMonetizationData();
      const result = await createApiMonetization(data);

      expect(result).toBeDefined();
      expect(result.id).toBeDefined();
      expect(result.api_id).toBe(data.apiId);
      expect(result.pricing_model).toBe('subscription');
      expect(Number(result.price)).toBe(99.99);
      expect(result.currency).toBe('USD');
    });

    itDb('creates an API Monetization entry with defaults', async () => {
      const data = apiMonetizationData({ pricingModel: undefined, price: undefined, currency: undefined });
      const result = await createApiMonetization(data);

      expect(result).toBeDefined();
      expect(result.pricing_model).toBe('free');
      expect(result.price).toBeNull();
      expect(result.currency).toBe('NGN');
    });

    itDb('creates a free API Monetization entry', async () => {
      const data = apiMonetizationData({ pricingModel: 'free', price: 0 });
      const result = await createApiMonetization(data);

      expect(result).toBeDefined();
      expect(result.pricing_model).toBe('free');
    });
  });

  describeDb('listApiMonetizations', () => {
    itDb('returns an array of API Monetization entries', async () => {
      const results = await listApiMonetizations();
      expect(Array.isArray(results)).toBe(true);
    });

    itDb('filters by apiId', async () => {
      const data = apiMonetizationData({ apiId: 42 });
      await createApiMonetization(data);

      const results = await listApiMonetizations(42);
      expect(results.every(m => m.api_id === 42)).toBe(true);
    });

    itDb('filters by pricingModel', async () => {
      const data = apiMonetizationData({ pricingModel: 'pay-per-use' });
      await createApiMonetization(data);

      const results = await listApiMonetizations(undefined, 'pay-per-use');
      expect(results.every(m => m.pricing_model === 'pay-per-use')).toBe(true);
    });
  });

  describeDb('getApiMonetization', () => {
    itDb('retrieves a specific API Monetization entry by ID', async () => {
      const data = apiMonetizationData();
      const created = await createApiMonetization(data);

      const result = await getApiMonetization(created.id);

      expect(result).toBeDefined();
      expect(result?.id).toBe(created.id);
      expect(result?.api_id).toBe(data.apiId);
      expect(result?.pricing_model).toBe(data.pricingModel);
    });

    itDb('returns null for non-existent ID', async () => {
      const result = await getApiMonetization(999999);
      expect(result).toBeNull();
    });
  });

  describeDb('getApiMonetizationByApiId', () => {
    itDb('retrieves an API Monetization entry by api_id', async () => {
      const data = apiMonetizationData();
      const created = await createApiMonetization(data);

      const result = await getApiMonetizationByApiId(data.apiId);

      expect(result).toBeDefined();
      expect(result?.id).toBe(created.id);
      expect(result?.api_id).toBe(data.apiId);
    });

    itDb('returns null for non-existent api_id', async () => {
      const result = await getApiMonetizationByApiId(999999);
      expect(result).toBeNull();
    });
  });

  describeDb('updateApiMonetization', () => {
    itDb('updates an API Monetization entry', async () => {
      const data = apiMonetizationData();
      const created = await createApiMonetization(data);

      const result = await updateApiMonetization(created.id, {
        pricingModel: 'tiered',
        price: 199.99,
        currency: 'EUR',
      });

      expect(result).toBeDefined();
      expect(result.pricing_model).toBe('tiered');
      expect(Number(result.price)).toBe(199.99);
      expect(result.currency).toBe('EUR');
    });

    itDb('partially updates an API Monetization entry', async () => {
      const data = apiMonetizationData();
      const created = await createApiMonetization(data);

      const result = await updateApiMonetization(created.id, {
        price: 299.99,
      });

      expect(result).toBeDefined();
      expect(Number(result.price)).toBe(299.99);
      expect(result.pricing_model).toBe(data.pricingModel); // Unchanged
      expect(result.currency).toBe(data.currency); // Unchanged
    });

    itDb('updates to free pricing', async () => {
      const data = apiMonetizationData({ pricingModel: 'subscription', price: 99.99 });
      const created = await createApiMonetization(data);

      const result = await updateApiMonetization(created.id, {
        pricingModel: 'free',
        price: null,
      });

      expect(result).toBeDefined();
      expect(result.pricing_model).toBe('free');
      expect(result.price).toBeNull();
    });
  });

  describeDb('deleteApiMonetization', () => {
    itDb('deletes an API Monetization entry', async () => {
      const data = apiMonetizationData();
      const created = await createApiMonetization(data);

      const result = await deleteApiMonetization(created.id);

      expect(result).toBeDefined();
      expect(result.id).toBe(created.id);

      // Verify it's deleted
      const deleted = await getApiMonetization(created.id);
      expect(deleted).toBeNull();
    });
  });
});
