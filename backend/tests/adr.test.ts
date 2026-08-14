import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { describeDb } from './dbGate.js';
import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../src/config/prismaAdapter.js';
import {
  createAdr,
  listAdrs,
  getAdr,
  updateAdr,
  deleteAdr,
  searchAdrs,
} from '../src/services/adr.service.js';

const prisma = new PrismaClient(prismaClientOptions());

// Helper to create test data
function adrData(overrides: Partial<Parameters<typeof createAdr>[0]> = {}) {
  return {
    title: `Test ADR ${Date.now()}`,
    context: 'Test context for ADR',
    decision: 'Test decision for ADR',
    consequences: 'Test consequences',
    status: 'PROPOSED',
    tags: ['test', 'architecture'],
    ...overrides,
  };
}

describeDb('ADR Service', () => {
  beforeAll(async () => {
    // Clean up any existing test data
    await prisma.adr.deleteMany({
      where: { title: { contains: 'Test ADR' } },
    });
  });

  afterAll(async () => {
    // Clean up test data
    await prisma.adr.deleteMany({
      where: { title: { contains: 'Test ADR' } },
    });
  });

  describeDb('createAdr', () => {
    it('creates an ADR with required fields', async () => {
      const data = adrData({ consequences: undefined, tags: undefined });
      const result = await createAdr(data);

      expect(result).toBeDefined();
      expect(result.id).toBeDefined();
      expect(result.title).toBe(data.title);
      expect(result.context).toBe(data.context);
      expect(result.decision).toBe(data.decision);
      expect(result.status).toBe('PROPOSED');
    });

    it('creates an ADR with all optional fields', async () => {
      const data = adrData({
        status: 'ACCEPTED',
        tags: ['architecture', 'decision'],
      });
      const result = await createAdr(data);

      expect(result).toBeDefined();
      expect(result.status).toBe('ACCEPTED');
      expect(result.tags).toEqual(data.tags);
    });
  });

  describeDb('listAdrs', () => {
    it('returns an array of ADRs', async () => {
      const results = await listAdrs();
      expect(Array.isArray(results)).toBe(true);
    });

    it('filters by status', async () => {
      const data = adrData({ status: 'ACCEPTED' });
      await createAdr(data);

      const acceptedAdrs = await listAdrs('ACCEPTED');
      expect(acceptedAdrs.every(a => a.status === 'ACCEPTED')).toBe(true);
    });

    it('filters by tag', async () => {
      const data = adrData({ tags: ['special-tag'] });
      await createAdr(data);

      const taggedAdrs = await listAdrs(undefined, 'special-tag');
      expect(taggedAdrs.every(a => a.tags.includes('special-tag'))).toBe(true);
    });
  });

  describeDb('getAdr', () => {
    it('retrieves a specific ADR by ID', async () => {
      const data = adrData();
      const created = await createAdr(data);

      const result = await getAdr(created.id);

      expect(result).toBeDefined();
      expect(result?.id).toBe(created.id);
      expect(result?.title).toBe(data.title);
    });

    it('returns null for non-existent ID', async () => {
      const result = await getAdr(999999);
      expect(result).toBeNull();
    });
  });

  describeDb('updateAdr', () => {
    it('updates an ADR', async () => {
      const data = adrData();
      const created = await createAdr(data);

      const result = await updateAdr(created.id, {
        title: 'Updated ADR Title',
        status: 'DEPRECATED',
      });

      expect(result).toBeDefined();
      expect(result.title).toBe('Updated ADR Title');
      expect(result.status).toBe('DEPRECATED');
    });

    it('partially updates an ADR', async () => {
      const data = adrData();
      const created = await createAdr(data);

      const result = await updateAdr(created.id, {
        status: 'SUPERSEDED',
      });

      expect(result).toBeDefined();
      expect(result.status).toBe('SUPERSEDED');
      expect(result.title).toBe(data.title); // Unchanged
    });
  });

  describeDb('deleteAdr', () => {
    it('deletes an ADR', async () => {
      const data = adrData();
      const created = await createAdr(data);

      const result = await deleteAdr(created.id);

      expect(result).toBeDefined();
      expect(result.id).toBe(created.id);

      // Verify it's deleted
      const deleted = await getAdr(created.id);
      expect(deleted).toBeNull();
    });
  });

  describeDb('searchAdrs', () => {
    it('searches ADRs by title', async () => {
      const data = adrData({ title: 'Unique Searchable ADR Title' });
      await createAdr(data);

      const results = await searchAdrs('Searchable');

      expect(results.length).toBeGreaterThan(0);
      expect(results.some(r => r.title.includes('Searchable'))).toBe(true);
    });

    it('returns empty array when no matches found', async () => {
      const results = await searchAdrs('NonExistentTitle12345');
      expect(results).toEqual([]);
    });
  });
});
