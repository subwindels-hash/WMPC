import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { deriveOperationsStatus, isProviderDegraded } from '../src/services/operationsOverview.service.js';

const root = path.resolve(__dirname, '../..');
const read = (file: string) => fs.readFileSync(path.join(root, file), 'utf8');
const healthy = { databaseReachable: true, queueUnavailable: 0, failedJobs: 0, activeCriticalAlerts: 0, activeHighAlerts: 0, criticalSupportTickets: 0, degradedProviders: 0 };

describe('operations dashboard', () => {
  it('fails critical for database, critical alert, or critical support conditions', () => {
    expect(deriveOperationsStatus({ ...healthy, databaseReachable: false }).status).toBe('CRITICAL');
    expect(deriveOperationsStatus({ ...healthy, activeCriticalAlerts: 1 }).status).toBe('CRITICAL');
    expect(deriveOperationsStatus({ ...healthy, criticalSupportTickets: 1 }).status).toBe('CRITICAL');
  });

  it('reports degraded queue/provider conditions without claiming an outage', () => {
    expect(deriveOperationsStatus({ ...healthy, failedJobs: 2 })).toMatchObject({ status: 'DEGRADED', reasons: ['2 failed queue job(s)'] });
    expect(deriveOperationsStatus({ ...healthy, degradedProviders: 1 }).status).toBe('DEGRADED');
    expect(deriveOperationsStatus(healthy)).toEqual({ status: 'HEALTHY', reasons: [] });
    expect(isProviderDegraded({ availability: 98.9, failureRate: 0 })).toBe(true);
    expect(isProviderDegraded({ availability: 99.9, failureRate: 5.1 })).toBe(true);
  });

  it('exposes one protected aggregate endpoint and an actionable admin page', () => {
    const routes = read('backend/src/routes/admin.routes.ts');
    const controller = read('backend/src/controllers/admin.controller.ts');
    const page = read('frontend/src/app/dashboard/admin/operations/page.tsx');
    expect(routes).toContain("'/operations-overview', requireRoles('ADMIN', 'SUPER_ADMIN')");
    expect(controller).toContain('getQueueOperationsSnapshot');
    expect(controller).toContain('providerHealthMetric.findMany');
    expect(page).toContain("api.get('/admin/operations-overview')");
    expect(page).toContain('30_000');
    expect(page).toContain('/commerce-os/alerts/${id}/acknowledge');
  });

  it('does not turn telemetry failures into fabricated zeroes', () => {
    const controller = read('backend/src/controllers/admin.controller.ts');
    const page = read('frontend/src/app/dashboard/admin/operations/page.tsx');
    expect(controller).toContain("queueUnavailable = 5");
    expect(controller).toContain("error: 'Queue telemetry unavailable'");
    expect(page).toContain('Telemetry is stale');
  });
});
