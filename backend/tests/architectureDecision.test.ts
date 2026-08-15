import { expect } from "vitest";
import { describeDb, itDb, beforeAllDb, afterAllDb, tenantPrisma } from './dbGate.js';
import { uniq } from './dbGate.js';
import {
  createArchitectureDecision,
  listArchitectureDecisions,
  getArchitectureDecision,
  updateArchitectureDecision,
  deleteArchitectureDecision,
} from '../src/services/architectureDecision.service.js';

const prisma = tenantPrisma();

// Helper to create test data
function architectureDecisionData(overrides: Partial<Parameters<typeof createArchitectureDecision>[0]> = {}) {
  return {
    title: `ADR ${uniq()}: Test Decision`,
    status: 'PROPOSED',
    context: 'This is the context for the decision.',
    decision: 'This is the decision we made.',
    consequences: 'These are the consequences.',
    tags: ['test', 'architecture'],
    createdBy: 1,
    ...overrides,
  };
}

describeDb('ArchitectureDecision Service', () => {
  beforeAllDb(async () => {
    // Clean up any existing test data
    await prisma.architectureDecision.deleteMany({
      where: { title: { contains: 'ADR' } },
    });
  });

  afterAllDb(async () => {
    // Clean up test data
    await prisma.architectureDecision.deleteMany({
      where: { title: { contains: 'ADR' } },
    });
  });

  describeDb('createArchitectureDecision', () => {
    itDb('creates an Architecture Decision with required fields', async () => {
      const data = architectureDecisionData();
      const result = await createArchitectureDecision(data);

      expect(result).toBeDefined();
      expect(result.id).toBeDefined();
      expect(result.title).toBe(data.title);
      expect(result.status).toBe('PROPOSED');
      expect(result.context).toBe(data.context);
      expect(result.decision).toBe(data.decision);
      expect(result.consequences).toBe(data.consequences);
      expect(result.tags).toEqual(data.tags);
      expect(result.created_by).toBe(1);
    });

    itDb('creates an Architecture Decision with minimal fields', async () => {
      const data = architectureDecisionData({
        status: undefined,
        consequences: undefined,
        tags: undefined,
        createdBy: undefined,
      });
      const result = await createArchitectureDecision(data);

      expect(result).toBeDefined();
      expect(result.status).toBe('PROPOSED');
      expect(result.consequences).toBeNull();
      expect(result.tags).toEqual([]);
      expect(result.created_by).toBeNull();
    });

    itDb('creates decisions with different statuses', async () => {
      const statuses = ['PROPOSED', 'ACCEPTED', 'DEPRECATED', 'SUPERSEDED'];
      
      for (const status of statuses) {
        const data = architectureDecisionData({ 
          status,
          title: `ADR ${status} ${uniq()}`,
        });
        const result = await createArchitectureDecision(data);
        expect(result.status).toBe(status);
      }
    });
  });

  describeDb('listArchitectureDecisions', () => {
    itDb('returns an array of Architecture Decisions', async () => {
      const results = await listArchitectureDecisions();
      expect(Array.isArray(results)).toBe(true);
    });

    itDb('filters by status', async () => {
      const data = architectureDecisionData({ status: 'ACCEPTED' });
      await createArchitectureDecision(data);

      const results = await listArchitectureDecisions('ACCEPTED');
      expect(results.every(d => d.status === 'ACCEPTED')).toBe(true);
    });

    itDb('filters by tag', async () => {
      const data = architectureDecisionData({ tags: ['important'] });
      await createArchitectureDecision(data);

      const results = await listArchitectureDecisions(undefined, 'important');
      expect(results.every(d => d.tags.includes('important'))).toBe(true);
    });

    itDb('filters by createdBy', async () => {
      const data = architectureDecisionData({ createdBy: 42 });
      await createArchitectureDecision(data);

      const results = await listArchitectureDecisions(undefined, undefined, 42);
      expect(results.every(d => d.created_by === 42)).toBe(true);
    });
  });

  describeDb('getArchitectureDecision', () => {
    itDb('retrieves a specific Architecture Decision by ID', async () => {
      const data = architectureDecisionData();
      const created = await createArchitectureDecision(data);

      const result = await getArchitectureDecision(created.id);

      expect(result).toBeDefined();
      expect(result?.id).toBe(created.id);
      expect(result?.title).toBe(data.title);
      expect(result?.context).toBe(data.context);
      expect(result?.decision).toBe(data.decision);
    });

    itDb('returns null for non-existent ID', async () => {
      const result = await getArchitectureDecision(999999);
      expect(result).toBeNull();
    });
  });

  describeDb('updateArchitectureDecision', () => {
    itDb('updates an Architecture Decision', async () => {
      const data = architectureDecisionData();
      const created = await createArchitectureDecision(data);

      const result = await updateArchitectureDecision(created.id, {
        title: 'Updated ADR Title',
        status: 'ACCEPTED',
        context: 'Updated context',
        decision: 'Updated decision',
        consequences: 'Updated consequences',
        tags: ['updated', 'adr'],
        createdBy: 2,
      });

      expect(result).toBeDefined();
      expect(result.title).toBe('Updated ADR Title');
      expect(result.status).toBe('ACCEPTED');
      expect(result.context).toBe('Updated context');
      expect(result.decision).toBe('Updated decision');
      expect(result.consequences).toBe('Updated consequences');
      expect(result.tags).toEqual(['updated', 'adr']);
      expect(result.created_by).toBe(2);
    });

    itDb('partially updates an Architecture Decision', async () => {
      const data = architectureDecisionData();
      const created = await createArchitectureDecision(data);

      const result = await updateArchitectureDecision(created.id, {
        status: 'ACCEPTED',
      });

      expect(result).toBeDefined();
      expect(result.status).toBe('ACCEPTED');
      expect(result.title).toBe(data.title); // Unchanged
      expect(result.context).toBe(data.context); // Unchanged
    });

    itDb('updates status to DEPRECATED', async () => {
      const data = architectureDecisionData({ status: 'ACCEPTED' });
      const created = await createArchitectureDecision(data);

      const result = await updateArchitectureDecision(created.id, {
        status: 'DEPRECATED',
      });

      expect(result).toBeDefined();
      expect(result.status).toBe('DEPRECATED');
    });
  });

  describeDb('deleteArchitectureDecision', () => {
    itDb('deletes an Architecture Decision', async () => {
      const data = architectureDecisionData();
      const created = await createArchitectureDecision(data);

      const result = await deleteArchitectureDecision(created.id);

      expect(result).toBeDefined();
      expect(result.id).toBe(created.id);

      // Verify it's deleted
      const deleted = await getArchitectureDecision(created.id);
      expect(deleted).toBeNull();
    });
  });
});
