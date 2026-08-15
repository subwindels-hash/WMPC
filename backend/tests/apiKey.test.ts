import { expect } from "vitest";
import { describeDb, itDb, beforeAllDb, afterAllDb, tenantPrisma } from './dbGate.js';
import { uniq } from './dbGate.js';
import {
  createApiKey,
  listApiKeys,
  getApiKey,
  getApiKeyByPrefix,
  updateApiKey,
  deleteApiKey,
} from '../src/services/apiKey.service.js';

const prisma = tenantPrisma();

// Helper to create test data
function apiKeyData(overrides: Partial<Parameters<typeof createApiKey>[0]> = {}) {
  return {
    userId: 1,
    name: `Test API Key ${uniq()}`,
    keyHash: `hash-${uniq()}`,
    keyPrefix: String(uniq()).slice(-8),
    scopes: ['products:read', 'orders:write'],
    isActive: true,
    ...overrides,
  };
}

describeDb('ApiKey Service', () => {
  beforeAllDb(async () => {
    await prisma.apiKey.deleteMany({});
    // Clean up any existing test data
    await prisma.apiKey.deleteMany({
      where: { name: { contains: 'Test API Key' } },
    });
  });

  afterAllDb(async () => {
    // Clean up test data
    await prisma.apiKey.deleteMany({
      where: { name: { contains: 'Test API Key' } },
    });
  });

  describeDb('createApiKey', () => {
    itDb('creates an API Key with required fields', async () => {
      const data = apiKeyData();
      const result = await createApiKey(data);

      expect(result).toBeDefined();
      expect(result.id).toBeDefined();
      expect(result.user_id).toBe(data.userId);
      expect(result.name).toBe(data.name);
      expect(result.key_hash).toBe(data.keyHash);
      expect(result.key_prefix).toBe(data.keyPrefix);
      expect(result.scopes).toEqual(data.scopes);
      expect(result.is_active).toBe(true);
    });

    itDb('creates an API Key with minimal scopes', async () => {
      const data = apiKeyData({ scopes: [] });
      const result = await createApiKey(data);

      expect(result).toBeDefined();
      expect(result.scopes).toEqual([]);
    });
  });

  describeDb('listApiKeys', () => {
    itDb('returns an array of API Keys', async () => {
      const results = await listApiKeys();
      expect(Array.isArray(results)).toBe(true);
    });

    itDb('filters by userId', async () => {
      const data = apiKeyData({ userId: 42 });
      await createApiKey(data);

      const results = await listApiKeys(42);
      expect(results.every(k => k.user_id === 42)).toBe(true);
    });

    itDb('filters by isActive status', async () => {
      const activeData = apiKeyData({ isActive: true });
      const inactiveData = apiKeyData({ isActive: false });
      await createApiKey(activeData);
      await createApiKey(inactiveData);

      const activeKeys = await listApiKeys(undefined, true);
      expect(activeKeys.every(k => k.is_active === true)).toBe(true);
    });
  });

  describeDb('getApiKey', () => {
    itDb('retrieves a specific API Key by ID', async () => {
      const data = apiKeyData();
      const created = await createApiKey(data);

      const result = await getApiKey(created.id);

      expect(result).toBeDefined();
      expect(result?.id).toBe(created.id);
      expect(result?.name).toBe(data.name);
      expect(result?.key_hash).toBe(data.keyHash);
    });

    itDb('returns null for non-existent ID', async () => {
      const result = await getApiKey(999999);
      expect(result).toBeNull();
    });
  });

  describeDb('getApiKeyByPrefix', () => {
    itDb('retrieves an API Key by key prefix', async () => {
      const data = apiKeyData();
      const created = await createApiKey(data);

      const result = await getApiKeyByPrefix(data.keyPrefix);

      expect(result).toBeDefined();
      expect(result?.id).toBe(created.id);
      expect(result?.key_prefix).toBe(data.keyPrefix);
    });

    itDb('returns null for non-existent prefix', async () => {
      const result = await getApiKeyByPrefix('nonexistent');
      expect(result).toBeNull();
    });
  });

  describeDb('updateApiKey', () => {
    itDb('updates an API Key', async () => {
      const data = apiKeyData();
      const created = await createApiKey(data);

      const result = await updateApiKey(created.id, {
        name: 'Updated API Key',
        scopes: ['products:read', 'products:write'],
        isActive: false,
      });

      expect(result).toBeDefined();
      expect(result.name).toBe('Updated API Key');
      expect(result.scopes).toEqual(['products:read', 'products:write']);
      expect(result.is_active).toBe(false);
    });

    itDb('partially updates an API Key', async () => {
      const data = apiKeyData();
      const created = await createApiKey(data);

      const result = await updateApiKey(created.id, {
        isActive: false,
      });

      expect(result).toBeDefined();
      expect(result.is_active).toBe(false);
      expect(result.name).toBe(data.name); // Unchanged
    });

    itDb('updates lastUsedAt timestamp', async () => {
      const data = apiKeyData();
      const created = await createApiKey(data);

      const now = new Date();
      const result = await updateApiKey(created.id, {
        lastUsedAt: now,
      });

      expect(result).toBeDefined();
      expect(result.last_used_at).toEqual(now);
    });
  });

  describeDb('deleteApiKey', () => {
    itDb('deletes an API Key', async () => {
      const data = apiKeyData();
      const created = await createApiKey(data);

      const result = await deleteApiKey(created.id);

      expect(result).toBeDefined();
      expect(result.id).toBe(created.id);

      // Verify it's deleted
      const deleted = await getApiKey(created.id);
      expect(deleted).toBeNull();
    });
  });
});
