import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { describeDb } from './dbGate.js';
import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../src/config/prismaAdapter.js';
import {
  createApiMarketplace,
  listApiMarketplaces,
  getApiMarketplace,
  getApiMarketplaceByApiId,
  updateApiMarketplace,
  deleteApiMarketplace,
} from '../src/services/apiMarketplace.service.js';

const prisma = new PrismaClient(prismaClientOptions());

// Helper to create test data
function apiMarketplaceData(overrides: Partial<Parameters<typeof createApiMarketplace>[0]> = {}) {
  return {
    apiId: 1,
    name: `Test API Marketplace ${Date.now()}`,
    description: 'Test description',
    pricing: { base: 99.99, perRequest: 0.01 },
    isPublic: true,
    ...overrides,
  };
}

describeDb('ApiMarketplace Service', () => {
  beforeAll(async () => {
    // Clean up any existing test data
    await prisma.apiMarketplace.deleteMany({
      where: { name: { contains: 'Test API Marketplace' } },
    });
  });

  afterAll(async () => {
    // Clean up test data
    await prisma.apiMarketplace.deleteMany({
      where: { name: { contains: 'Test API Marketplace' } },
    });
  });

  describeDb('createApiMarketplace', () => {
    it('creates an API Marketplace entry with required fields', async () => {
      const data = apiMarketplaceData();
      const result = await createApiMarketplace(data);

      expect(result).toBeDefined();
      expect(result.id).toBeDefined();
      expect(result.api_id).toBe(data.apiId);
      expect(result.name).toBe(data.name);
      expect(result.description).toBe(data.description);
      expect(result.pricing).toEqual(data.pricing);
      expect(result.is_public).toBe(true);
    });

    it('creates an API Marketplace entry with minimal fields', async () => {
      const data = apiMarketplaceData({ description: undefined, pricing: undefined, isPublic: false });
      const result = await createApiMarketplace(data);

      expect(result).toBeDefined();
      expect(result.description).toBeNull();
      expect(result.pricing).toEqual({});
      expect(result.is_public).toBe(false);
    });
  });

  describeDb('listApiMarketplaces', () => {
    it('returns an array of API Marketplace entries', async () => {
      const results = await listApiMarketplaces();
      expect(Array.isArray(results)).toBe(true);
    });

    it('filters by apiId', async () => {
      const data = apiMarketplaceData({ apiId: 42 });
      await createApiMarketplace(data);

      const results = await listApiMarketplaces(42);
      expect(results.every(m => m.api_id === 42)).toBe(true);
    });

    it('filters by isPublic status', async () => {
      const publicData = apiMarketplaceData({ isPublic: true });
      const privateData = apiMarketplaceData({ isPublic: false });
      await createApiMarketplace(publicData);
      await createApiMarketplace(privateData);

      const publicMarketplaces = await listApiMarketplaces(undefined, true);
      expect(publicMarketplaces.every(m => m.is_public === true)).toBe(true);

      const privateMarketplaces = await listApiMarketplaces(undefined, false);
      expect(privateMarketplaces.every(m => m.is_public === false)).toBe(true);
    });
  });

  describeDb('getApiMarketplace', () => {
    it('retrieves a specific API Marketplace entry by ID', async () => {
      const data = apiMarketplaceData();
      const created = await createApiMarketplace(data);

      const result = await getApiMarketplace(created.id);

      expect(result).toBeDefined();
      expect(result?.id).toBe(created.id);
      expect(result?.name).toBe(data.name);
      expect(result?.api_id).toBe(data.apiId);
    });

    it('returns null for non-existent ID', async () => {
      const result = await getApiMarketplace(999999);
      expect(result).toBeNull();
    });
  });

  describeDb('getApiMarketplaceByApiId', () => {
    it('retrieves an API Marketplace entry by api_id', async () => {
      const data = apiMarketplaceData();
      const created = await createApiMarketplace(data);

      const result = await getApiMarketplaceByApiId(data.apiId);

      expect(result).toBeDefined();
      expect(result?.id).toBe(created.id);
      expect(result?.api_id).toBe(data.apiId);
    });

    it('returns null for non-existent api_id', async () => {
      const result = await getApiMarketplaceByApiId(999999);
      expect(result).toBeNull();
    });
  });

  describeDb('updateApiMarketplace', () => {
    it('updates an API Marketplace entry', async () => {
      const data = apiMarketplaceData();
      const created = await createApiMarketplace(data);

      const result = await updateApiMarketplace(created.id, {
        name: 'Updated API Marketplace',
        description: 'Updated description',
        pricing: { base: 199.99 },
        isPublic: false,
      });

      expect(result).toBeDefined();
      expect(result.name).toBe('Updated API Marketplace');
      expect(result.description).toBe('Updated description');
      expect(result.pricing).toEqual({ base: 199.99 });
      expect(result.is_public).toBe(false);
    });

    it('partially updates an API Marketplace entry', async () => {
      const data = apiMarketplaceData();
      const created = await createApiMarketplace(data);

      const result = await updateApiMarketplace(created.id, {
        isPublic: false,
      });

      expect(result).toBeDefined();
      expect(result.is_public).toBe(false);
      expect(result.name).toBe(data.name); // Unchanged
      expect(result.description).toBe(data.description); // Unchanged
    });
  });

  describeDb('deleteApiMarketplace', () => {
    it('deletes an API Marketplace entry', async () => {
      const data = apiMarketplaceData();
      const created = await createApiMarketplace(data);

      const result = await deleteApiMarketplace(created.id);

      expect(result).toBeDefined();
      expect(result.id).toBe(created.id);

      // Verify it's deleted
      const deleted = await getApiMarketplace(created.id);
      expect(deleted).toBeNull();
    });
  });
});
