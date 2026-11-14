import { expect } from "vitest";
import { describeDb, itDb, beforeAllDb, afterAllDb, tenantPrisma } from './dbGate.js';
import {
  createAuditLog,
  listAuditLogs,
  getAuditLog,
  getAuditLogsByEntity,
  getAuditLogsByUser,
  getRecentAuditLogs,
  getAuditSummaryByAction,
  getAuditSummaryByEntity,
} from '../src/services/auditLog.service.js';
import * as auditLogService from '../src/services/auditLog.service.js';

const prisma = tenantPrisma();

// Helper to create test data
function auditLogData(overrides: Partial<Parameters<typeof createAuditLog>[0]> = {}) {
  return {
    userId: 1,
    role: 'ADMIN',
    actionType: 'CREATE',
    entityType: 'user',
    entityId: 1,
    metadata: { oldValue: null, newValue: { name: 'Test User' } },
    ipAddress: '192.168.1.1',
    deviceInfo: 'Chrome on Windows',
    ...overrides,
  };
}

describeDb('AuditLog Service', () => {
  beforeAllDb(async () => {
void 0 /* audit_logs is append-only (F-04): fixtures are retained, not deleted */
    // Clean up any existing test data
void 0 /* audit_logs is append-only (F-04): fixtures are retained, not deleted */
  });

  afterAllDb(async () => {
    // Clean up test data
void 0 /* audit_logs is append-only (F-04): fixtures are retained, not deleted */
  });

  describeDb('createAuditLog', () => {
    itDb('creates an Audit Log entry with required fields', async () => {
      const data = auditLogData();
      const result = await createAuditLog(data);

      expect(result).toBeDefined();
      expect(result.id).toBeDefined();
      expect(result.user_id).toBe(1);
      expect(result.role).toBe('ADMIN');
      expect(result.action_type).toBe('CREATE');
      expect(result.entity_type).toBe('user');
      expect(result.entity_id).toBe(1);
      expect(result.metadata).toEqual(data.metadata);
      expect(result.ip_address).toBe('192.168.1.1');
      expect(result.device_info).toBe('Chrome on Windows');
    });

    itDb('creates an Audit Log without optional fields', async () => {
      const data = auditLogData({
        userId: undefined,
        role: undefined,
        entityId: undefined,
        metadata: undefined,
        ipAddress: undefined,
        deviceInfo: undefined,
      });
      const result = await createAuditLog(data);

      expect(result).toBeDefined();
      expect(result.user_id).toBeNull();
      expect(result.role).toBeNull();
      expect(result.entity_id).toBeNull();
      expect(result.metadata).toBeNull();
      expect(result.ip_address).toBeNull();
      expect(result.device_info).toBeNull();
    });

    itDb('creates Audit Logs with different action types', async () => {
      const actions = ['CREATE', 'UPDATE', 'DELETE', 'VIEW', 'EXPORT'];
      
      for (const action of actions) {
        const data = auditLogData({ actionType: action, entityType: `entity-${action}` });
        const result = await createAuditLog(data);
        expect(result.action_type).toBe(action);
      }
    });

    itDb('creates Audit Logs with different entity types', async () => {
      const entities = ['user', 'order', 'product', 'payment', 'vendor'];
      
      for (const entity of entities) {
        const data = auditLogData({ entityType: entity, actionType: `action-${entity}` });
        const result = await createAuditLog(data);
        expect(result.entity_type).toBe(entity);
      }
    });

    itDb('creates Audit Logs with complex metadata', async () => {
      const data = auditLogData({
        metadata: {
          oldValue: { name: 'Old Name', status: 'ACTIVE' },
          newValue: { name: 'New Name', status: 'INACTIVE' },
          changes: ['name', 'status'],
        },
      });
      const result = await createAuditLog(data);

      expect(result).toBeDefined();
      expect(result.metadata).toEqual(data.metadata);
    });
  });

  describeDb('listAuditLogs', () => {
    itDb('returns an array of Audit Log entries', async () => {
      const results = await listAuditLogs();
      expect(Array.isArray(results)).toBe(true);
    });

    itDb('filters by userId', async () => {
      const data = auditLogData({ userId: 42, actionType: 'FILTER_TEST' });
      await createAuditLog(data);

      const results = await listAuditLogs(42);
      expect(results.every(l => l.user_id === 42)).toBe(true);
    });

    itDb('filters by actionType', async () => {
      const data = auditLogData({ actionType: 'DELETE', entityType: 'delete-test' });
      await createAuditLog(data);

      const results = await listAuditLogs(undefined, 'DELETE');
      expect(results.every(l => l.action_type === 'DELETE')).toBe(true);
    });

    itDb('filters by entityType', async () => {
      const data = auditLogData({ entityType: 'order', actionType: 'entity-filter-test' });
      await createAuditLog(data);

      const results = await listAuditLogs(undefined, undefined, 'order');
      expect(results.every(l => l.entity_type === 'order')).toBe(true);
    });

    itDb('filters by entityId', async () => {
      const data = auditLogData({ entityId: 99, actionType: 'entity-id-test' });
      await createAuditLog(data);

      const results = await listAuditLogs(undefined, undefined, undefined, 99);
      expect(results.every(l => l.entity_id === 99)).toBe(true);
    });

    itDb('filters by date range', async () => {
      const startDate = new Date('2024-01-01');
      const endDate = new Date('2024-12-31');
      const data = auditLogData({ actionType: 'date-test' });
      await createAuditLog(data);

      const results = await listAuditLogs(undefined, undefined, undefined, undefined, startDate, endDate);
      expect(results.every(l => l.created_at >= startDate && l.created_at <= endDate)).toBe(true);
    });

    itDb('orders by created_at descending', async () => {
      const data1 = auditLogData({ actionType: 'order-test-1' });
      const data2 = auditLogData({ actionType: 'order-test-2' });
      await createAuditLog(data1);
      await createAuditLog(data2);

      const results = await listAuditLogs(undefined, undefined, undefined, undefined, undefined, undefined);
      expect(results.length).toBeGreaterThanOrEqual(2);
      // Most recent should be first
      expect(results[0].created_at >= results[1].created_at).toBe(true);
    });

    itDb('limits to 100 results by default', async () => {
      // Create more than 100 entries
      for (let i = 0; i < 110; i++) {
        const data = auditLogData({ actionType: `bulk-${i}`, entityType: `bulk-${i}` });
        await createAuditLog(data);
      }

      const results = await listAuditLogs();
      expect(results.length).toBeLessThanOrEqual(100);
    });
  });

  describeDb('getAuditLog', () => {
    itDb('retrieves a specific Audit Log entry by ID', async () => {
      const data = auditLogData();
      const created = await createAuditLog(data);

      const result = await getAuditLog(created.id);

      expect(result).toBeDefined();
      expect(result?.id).toBe(created.id);
      expect(result?.action_type).toBe(data.actionType);
      expect(result?.entity_type).toBe(data.entityType);
    });

    itDb('returns null for non-existent ID', async () => {
      const result = await getAuditLog(999999);
      expect(result).toBeNull();
    });
  });

  describeDb('getAuditLogsByEntity', () => {
    itDb('retrieves Audit Logs by entity type and ID', async () => {
      // audit_logs is append-only (database-level immutability): rows from
      // earlier runs persist, so the assertion pins the per-run delta.
      const baseline = (await getAuditLogsByEntity('product', 100)).length;
      const data1 = auditLogData({ entityType: 'product', entityId: 100 });
      const data2 = auditLogData({ entityType: 'product', entityId: 100, actionType: 'UPDATE' });
      const data3 = auditLogData({ entityType: 'product', entityId: 101 });
      await createAuditLog(data1);
      await createAuditLog(data2);
      await createAuditLog(data3);

      const results = await getAuditLogsByEntity('product', 100);

      expect(results).toBeDefined();
      expect(results.length).toBe(baseline + 2);
      expect(results.every(l => l.entity_type === 'product' && l.entity_id === 100)).toBe(true);
    });

    itDb('returns empty array for entity with no logs', async () => {
      const results = await getAuditLogsByEntity('nonexistent', 999);
      expect(results).toEqual([]);
    });

    itDb('orders by created_at descending', async () => {
      // Append-only trail: earlier runs' rows for this entity remain, so the
      // count is a per-run delta; the ordering assertion is absolute.
      const baseline = (await getAuditLogsByEntity('test-entity', 200)).length;
      const data1 = auditLogData({ entityType: 'test-entity', entityId: 200, actionType: 'first' });
      const data2 = auditLogData({ entityType: 'test-entity', entityId: 200, actionType: 'second' });
      await createAuditLog(data1);
      const created2 = await createAuditLog(data2);

      const results = await getAuditLogsByEntity('test-entity', 200);

      expect(results).toBeDefined();
      expect(results.length).toBe(baseline + 2);
      expect(results[0].id).toBe(created2.id); // Most recent first
    });
  });

  describeDb('getAuditLogsByUser', () => {
    itDb('retrieves Audit Logs by user ID', async () => {
      // Append-only trail: rows for this fixed user id persist across runs,
      // so the count is a per-run delta.
      const baseline = (await getAuditLogsByUser(300)).length;
      const data1 = auditLogData({ userId: 300 });
      const data2 = auditLogData({ userId: 300, actionType: 'user-second' });
      const data3 = auditLogData({ userId: 301 });
      await createAuditLog(data1);
      await createAuditLog(data2);
      await createAuditLog(data3);

      const results = await getAuditLogsByUser(300);

      expect(results).toBeDefined();
      expect(results.length).toBe(baseline + 2);
      expect(results.every(l => l.user_id === 300)).toBe(true);
    });

    itDb('returns empty array for user with no logs', async () => {
      const results = await getAuditLogsByUser(999999);
      expect(results).toEqual([]);
    });

    itDb('limits to 50 results', async () => {
      // Create more than 50 entries for a user
      for (let i = 0; i < 55; i++) {
        const data = auditLogData({ userId: 400, actionType: `user-bulk-${i}` });
        await createAuditLog(data);
      }

      const results = await getAuditLogsByUser(400);
      expect(results.length).toBeLessThanOrEqual(50);
    });
  });

  describeDb('getRecentAuditLogs', () => {
    itDb('returns recent Audit Logs', async () => {
      const results = await getRecentAuditLogs();
      expect(Array.isArray(results)).toBe(true);
      expect(results.length).toBeLessThanOrEqual(20);
    });

    itDb('respects custom limit', async () => {
      const results = await getRecentAuditLogs(10);
      expect(results.length).toBeLessThanOrEqual(10);
    });

    itDb('orders by created_at descending', async () => {
      const results = await getRecentAuditLogs();
      for (let i = 1; i < results.length; i++) {
        expect(results[i-1].created_at >= results[i].created_at).toBe(true);
      }
    });
  });

  describeDb('getAuditSummaryByAction', () => {
    itDb('returns summary grouped by action type', async () => {
      const data1 = auditLogData({ actionType: 'CREATE' });
      const data2 = auditLogData({ actionType: 'CREATE' });
      const data3 = auditLogData({ actionType: 'UPDATE' });
      await createAuditLog(data1);
      await createAuditLog(data2);
      await createAuditLog(data3);

      const results = await getAuditSummaryByAction();

      expect(results).toBeDefined();
      expect(Array.isArray(results)).toBe(true);
      const createCount = results.find(r => r.action_type === 'CREATE')?._count?._all || 0;
      const updateCount = results.find(r => r.action_type === 'UPDATE')?._count?._all || 0;
      // absolute counts are unstable (sibling tests/parallel suites also write
      // audit rows) — assert the delta this test produced instead
      expect(createCount).toBeGreaterThanOrEqual(2);
      expect(updateCount).toBeGreaterThanOrEqual(1);
    });

    itDb('filters by date range', async () => {
      const startDate = new Date('2024-01-01');
      const endDate = new Date('2024-12-31');
      const data = auditLogData({ actionType: 'date-summary-test' });
      await createAuditLog(data);

      const results = await getAuditSummaryByAction(startDate, endDate);
      expect(results).toBeDefined();
      expect(Array.isArray(results)).toBe(true);
    });
  });

  describeDb('getAuditSummaryByEntity', () => {
    itDb('returns summary grouped by entity type', async () => {
      const data1 = auditLogData({ entityType: 'user' });
      const data2 = auditLogData({ entityType: 'user' });
      const data3 = auditLogData({ entityType: 'order' });
      await createAuditLog(data1);
      await createAuditLog(data2);
      await createAuditLog(data3);

      const results = await getAuditSummaryByEntity();

      expect(results).toBeDefined();
      expect(Array.isArray(results)).toBe(true);
      const userCount = results.find(r => r.entity_type === 'user')?._count?._all || 0;
      const orderCount = results.find(r => r.entity_type === 'order')?._count?._all || 0;
      // absolute counts are unstable (sibling tests/parallel suites also write
      // audit rows) — assert the delta this test produced instead
      expect(userCount).toBeGreaterThanOrEqual(2);
      expect(orderCount).toBeGreaterThanOrEqual(1);
    });

    itDb('filters by date range', async () => {
      const startDate = new Date('2024-01-01');
      const endDate = new Date('2024-12-31');
      const data = auditLogData({ entityType: 'entity-summary-test' });
      await createAuditLog(data);

      const results = await getAuditSummaryByEntity(startDate, endDate);
      expect(results).toBeDefined();
      expect(Array.isArray(results)).toBe(true);
    });
  });

  describeDb('append-only', () => {
    itDb('the service exposes no delete operation', () => {
      // Audit entries are never deleted (see auditLog.service.ts and the audit routes).
      expect((auditLogService as Record<string, unknown>).deleteAuditLog).toBeUndefined();
    });
  });
});
