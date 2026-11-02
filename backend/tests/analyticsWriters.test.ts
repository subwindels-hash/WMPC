import { readPrismaSchema } from './helpers/prismaSchema.js';
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi, beforeEach } from 'vitest';

const root = path.resolve(__dirname, '..');
const read = (relative: string) => fs.readFileSync(path.join(root, relative), 'utf8');

// ---- Shared fakes for the writer services ----
const { fakePrisma } = vi.hoisted(() => ({
  fakePrisma: {
    productAnalytics: { upsert: vi.fn(async () => ({})) },
    biReport: { create: vi.fn(async (args: any) => ({ id: 1, ...args.data })) },
    enterpriseReport: { create: vi.fn(async (args: any) => ({ id: 2, ...args.data })) },
    apiGateway: { findUnique: vi.fn(async () => ({ id: 9, tenant_id: 7 })) },
    apiAnalytics: { upsert: vi.fn(async (args: any) => ({ ...args.create })) },
    dataCatalog: { findUnique: vi.fn(async () => ({ id: 3, tenant_id: 7 })) },
    dataLineage: { create: vi.fn(async (args: any) => ({ id: 4, ...args.data })) },
  },
}));

vi.mock('../src/config/database.js', () => ({
  prisma: fakePrisma,
  withTenantId: (data: any) => ({ ...data, tenant_id: 7 }),
  withTenantContext: async (_ctx: unknown, cb: (p: unknown) => unknown) => cb(fakePrisma),
  getServiceContext: () => ({}),
}));

vi.mock('../src/services/auth.service.js', () => ({
  authIdentityContext: () => ({ platformRole: 'SUPER_ADMIN' }),
}));

import { incrementProductAnalytics } from '../src/services/productAnalytics.service.js';
import { createBiReport } from '../src/services/biReporting.service.js';
import { recordApiAnalytics } from '../src/services/apiGateway.service.js';
import { recordDataLineage } from '../src/services/dataGovernance.service.js';

beforeEach(() => {
  vi.clearAllMocks();
});

describe('product analytics writer (previously writer-less table)', () => {
  it('upserts view increments with a tenant-stamped create branch', async () => {
    await incrementProductAnalytics(fakePrisma as never, 7, { views: 1 });
    expect(fakePrisma.productAnalytics.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { product_id: 7 },
        create: expect.objectContaining({ product_id: 7, views: 1, tenant_id: 7 }),
        update: expect.objectContaining({ views: { increment: 1 } }),
      })
    );
  });

  it('combines purchases + revenue increments', async () => {
    await incrementProductAnalytics(fakePrisma as never, 7, { purchases: 2, revenue: 90000 });
    const args = fakePrisma.productAnalytics.upsert.mock.calls[0][0];
    expect(args.update).toMatchObject({ purchases: { increment: 2 }, revenue: { increment: 90000 } });
    expect(args.update).not.toHaveProperty('views');
  });

  it('is best-effort: a failing upsert never throws', async () => {
    fakePrisma.productAnalytics.upsert.mockRejectedValueOnce(new Error('db down'));
    await expect(incrementProductAnalytics(fakePrisma as never, 7, { views: 1 })).resolves.toBeUndefined();
  });

  it('is hooked into the authoritative view + purchase flows', () => {
    const storefront = read('src/services/storefront.service.ts');
    const start = storefront.indexOf('export async function recordProductView');
    expect(storefront.slice(start, start + 1600)).toContain("incrementProductAnalytics(prisma as never, productId, { views: 1 })");
    const order = read('src/services/order.service.ts');
    expect(order).toContain('purchases: line.quantity');
    expect(order).toContain('revenue: line.lineTotal');
  });
});

describe('enterprise report writer (previously writer-less table)', () => {
  it('records every generated BI report in the enterprise registry (same tx)', async () => {
    const report = await createBiReport('Revenue Q3', 'revenue', { total: 1000 }, 42);
    expect(report.id).toBe(1);
    expect(fakePrisma.biReport.create).toHaveBeenCalledTimes(1);
    expect(fakePrisma.enterpriseReport.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ name: 'Revenue Q3', tenant_id: 7 }) })
    );
  });
});

describe('API analytics writer (previously writer-less table)', () => {
  it('resolves the gateway tenant and upserts per (api, period) under it', async () => {
    const row = await recordApiAnalytics(9, '2026-08', { callsCount: 120, avgLatencyMs: 45, errorRate: 1.2 });
    expect(fakePrisma.apiGateway.findUnique).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 9 } }));
    expect(fakePrisma.apiAnalytics.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { api_id_period: { api_id: 9, period: '2026-08' } },
        create: expect.objectContaining({ calls_count: 120, tenant_id: 7 }),
        update: expect.objectContaining({ calls_count: { increment: 120 } }),
      })
    );
    expect(row).toBeTruthy();
  });

  it('errors when the gateway does not exist', async () => {
    fakePrisma.apiGateway.findUnique.mockResolvedValueOnce(null);
    await expect(recordApiAnalytics(404, '2026-08', { callsCount: 1 })).rejects.toThrow('API gateway not found');
  });
});

describe('data lineage writer (previously writer-less table)', () => {
  it('writes lineage under the source entry tenant (record-derived)', async () => {
    const row = await recordDataLineage(3, 'table', 5, 'report', { type: 'aggregate' });
    expect(fakePrisma.dataCatalog.findUnique).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 3 } }));
    expect(fakePrisma.dataLineage.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ source_id: 3, target_id: 5, tenant_id: 7 }),
      })
    );
    expect(row).toBeTruthy();
  });

  it('errors when the source catalog entry is missing', async () => {
    fakePrisma.dataCatalog.findUnique.mockResolvedValueOnce(null);
    await expect(recordDataLineage(3, 'table', 5, 'report')).rejects.toThrow('Lineage source catalog entry not found');
  });
});

describe('analytics-writer schema support', () => {
  it('api_analytics carries the (api_id, period) unique key the upsert needs', () => {
    expect(readPrismaSchema()).toContain('@@unique([api_id, period])');
    expect(read('prisma/migrations/20260812100100_api_analytics_unique/migration.sql')).toContain('api_analytics_api_id_period_key');
  });
});
