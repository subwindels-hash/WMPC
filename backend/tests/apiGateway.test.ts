import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { describeDb } from './dbGate.js';
import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../src/config/prismaAdapter.js';
import {
  createApiGateway,
  listApiGateways,
  getApiGateway,
  updateApiGateway,
  deleteApiGateway,
} from '../src/services/apiGateway.service.js';

const prisma = new PrismaClient(prismaClientOptions());

// Helper to create test data
function apiGatewayData(overrides: Partial<Parameters<typeof createApiGateway>[0]> = {}) {
  return {
    name: `Test API Gateway ${Date.now()}`,
    endpoint: `https://api-gateway-${Date.now()}.example.com`,
    targetService: 'user-service',
    config: { timeout: 30000, retries: 3 },
    isActive: true,
    ...overrides,
  };
}

describeDb('ApiGateway Service', () => {
  beforeAll(async () => {
    // Clean up any existing test data
    await prisma.apiGateway.deleteMany({
      where: { name: { contains: 'Test API Gateway' } },
    });
  });

  afterAll(async () => {
    // Clean up test data
    await prisma.apiGateway.deleteMany({
      where: { name: { contains: 'Test API Gateway' } },
    });
  });

  describeDb('createApiGateway', () => {
    it('creates an API Gateway with required fields', async () => {
      const data = apiGatewayData();
      const result = await createApiGateway(data);

      expect(result).toBeDefined();
      expect(result.id).toBeDefined();
      expect(result.name).toBe(data.name);
      expect(result.endpoint).toBe(data.endpoint);
      expect(result.target_service).toBe(data.targetService);
      expect(result.config).toEqual(data.config);
      expect(result.is_active).toBe(true);
    });

    it('creates an API Gateway with minimal fields', async () => {
      const data = apiGatewayData({ config: undefined, isActive: undefined });
      const result = await createApiGateway(data);

      expect(result).toBeDefined();
      expect(result.is_active).toBe(true);
      expect(result.config).toEqual({});
    });
  });

  describeDb('listApiGateways', () => {
    it('returns an array of API Gateways', async () => {
      const results = await listApiGateways();
      expect(Array.isArray(results)).toBe(true);
    });

    it('filters by isActive status', async () => {
      // Create active and inactive gateways
      const activeData = apiGatewayData({ isActive: true });
      const inactiveData = apiGatewayData({ isActive: false });
      await createApiGateway(activeData);
      await createApiGateway(inactiveData);

      const activeGateways = await listApiGateways(true);
      expect(activeGateways.every(g => g.is_active === true)).toBe(true);

      const inactiveGateways = await listApiGateways(false);
      expect(inactiveGateways.every(g => g.is_active === false)).toBe(true);
    });
  });

  describeDb('getApiGateway', () => {
    it('retrieves a specific API Gateway by ID', async () => {
      const data = apiGatewayData();
      const created = await createApiGateway(data);

      const result = await getApiGateway(created.id);

      expect(result).toBeDefined();
      expect(result?.id).toBe(created.id);
      expect(result?.name).toBe(data.name);
      expect(result?.endpoint).toBe(data.endpoint);
    });

    it('returns null for non-existent ID', async () => {
      const result = await getApiGateway(999999);
      expect(result).toBeNull();
    });
  });

  describeDb('updateApiGateway', () => {
    it('updates an API Gateway', async () => {
      const data = apiGatewayData();
      const created = await createApiGateway(data);

      const result = await updateApiGateway(created.id, {
        name: 'Updated API Gateway',
        endpoint: 'https://updated.example.com',
        targetService: 'order-service',
        isActive: false,
      });

      expect(result).toBeDefined();
      expect(result.name).toBe('Updated API Gateway');
      expect(result.endpoint).toBe('https://updated.example.com');
      expect(result.target_service).toBe('order-service');
      expect(result.is_active).toBe(false);
    });

    it('partially updates an API Gateway', async () => {
      const data = apiGatewayData();
      const created = await createApiGateway(data);

      const result = await updateApiGateway(created.id, {
        isActive: false,
      });

      expect(result).toBeDefined();
      expect(result.is_active).toBe(false);
      expect(result.name).toBe(data.name); // Unchanged
      expect(result.endpoint).toBe(data.endpoint); // Unchanged
    });
  });

  describeDb('deleteApiGateway', () => {
    it('deletes an API Gateway', async () => {
      const data = apiGatewayData();
      const created = await createApiGateway(data);

      const result = await deleteApiGateway(created.id);

      expect(result).toBeDefined();
      expect(result.id).toBe(created.id);

      // Verify it's deleted
      const deleted = await getApiGateway(created.id);
      expect(deleted).toBeNull();
    });
  });
});
