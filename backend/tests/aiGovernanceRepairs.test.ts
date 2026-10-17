import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

process.env.DATABASE_URL ??= 'postgresql://user:pass@127.0.0.1:5432/unused';

const root = path.resolve('src');
const read = (rel: string): string => fs.readFileSync(path.join(root, rel), 'utf8');

/**
 * Regression cover for the governance defects fixed in the AI-workforce pass.
 * These are offline assertions about guards that must exist in the wiring plus
 * pure-function tests for the decision tables; DB-backed behaviour stays in
 * the gated suites.
 */

describe('audit log exposure', () => {
  it('is authenticated and administrator-gated on every route', () => {
    const source = read('routes/aiAuditLog.routes.ts');
    expect(source).toContain('authenticate');
    expect(source).toContain("requireRoles('ADMIN', 'SUPER_ADMIN')");
    expect(source).not.toContain('Public routes');
  });

  it('registers literal paths before the :id catch-all', () => {
    const source = read('routes/aiAuditLog.routes.ts');
    const idRoute = source.indexOf("router.get('/:id'");
    expect(idRoute).toBeGreaterThan(0);
    expect(source.indexOf("router.get('/by-date'")).toBeLessThan(idRoute);
    expect(source.indexOf("router.get('/high-risk'")).toBeLessThan(idRoute);
  });

  it('reserves deletion for platform authority', () => {
    const source = read('routes/aiAuditLog.routes.ts');
    const deleteLine = source.split('\n').find((l) => l.includes("router.delete('/:id'")) ?? '';
    expect(deleteLine).toContain("requireRoles('SUPER_ADMIN')");
  });

  it('reads through the request tenant instead of a hard-coded SUPER_ADMIN scope', () => {
    const service = read('services/aiAuditLog.service.ts');
    expect(service).not.toContain('aiAuditLogPlatformContext');
    expect(service).not.toContain("serviceIdentity: 'aiAuditLog.public'");
    expect(service).toContain("getServiceContext('aiAuditLog.service')");
  });
});

describe('agent marketplace authorization', () => {
  it('gates listing approval to administrators', () => {
    const source = read('routes/aiAgentMarketplace.routes.ts');
    const approve = source.split('\n').find((l) => l.includes("listings/:id/approve")) ?? '';
    expect(approve).toContain("requireRoles('ADMIN', 'SUPER_ADMIN')");
  });

  it('pins installations to the caller’s own tenant and refuses permission escalation', () => {
    const service = read('services/aiAgentMarketplace.service.ts');
    expect(service).toContain('homeTenant');
    expect(service).toContain("createError(403, 'TENANT_MISMATCH'");
    expect(service).toContain("createError(400, 'PERMISSION_ESCALATION'");
    expect(service).not.toMatch(/tenant_id:\s*tenantId,/);
  });

  it('does not approve a rejected or permissionless listing', () => {
    const service = read('services/aiAgentMarketplace.service.ts');
    expect(service).toContain("createError(409, 'LISTING_REJECTED'");
    expect(service).toContain('no permissions declared');
  });
});

describe('campaign consent', () => {
  it('requires an explicit signal before marketing is sent', async () => {
    const { marketingSendAllowed, isMarketingNotification } = await import('../src/services/campaign.service.js');
    expect(isMarketingNotification('PROMOTION')).toBe(true);
    expect(isMarketingNotification('AFFILIATE')).toBe(true);
    expect(isMarketingNotification('ORDER')).toBe(false);

    // Consent withdrawn beats a stale "enabled" preference row.
    expect(marketingSendAllowed({ channel: 'EMAIL', marketing: true, preference: true, consent: 'revoked' })).toBe(false);
    // No consent on file is not permission to send.
    expect(marketingSendAllowed({ channel: 'EMAIL', marketing: true, preference: null, consent: 'unset' })).toBe(false);
    // Explicit preference or granted consent is enough.
    expect(marketingSendAllowed({ channel: 'EMAIL', marketing: true, preference: true, consent: 'unset' })).toBe(true);
    expect(marketingSendAllowed({ channel: 'EMAIL', marketing: true, preference: null, consent: 'granted' })).toBe(true);
    // An explicit opt-out always wins.
    expect(marketingSendAllowed({ channel: 'EMAIL', marketing: true, preference: false, consent: 'granted' })).toBe(false);

    // Transactional defaults are unchanged.
    expect(marketingSendAllowed({ channel: 'IN_APP', marketing: false, preference: null, consent: 'unset' })).toBe(true);
    expect(marketingSendAllowed({ channel: 'EMAIL', marketing: false, preference: null, consent: 'unset' })).toBe(true);
    expect(marketingSendAllowed({ channel: 'SMS', marketing: false, preference: null, consent: 'unset' })).toBe(false);
  });

  it('wires the campaign type and consent state into the send loop', () => {
    const source = read('services/campaign.service.ts');
    expect(source).toContain('isMarketingNotification(String(campaign.notification_type))');
    expect(source).toContain('marketingConsentState');
    expect(source).toContain('consentValid');
  });
});

describe('revenue guardian tenant scope', () => {
  it('refuses a tenant-bound caller asking for another tenant', async () => {
    const { resolveDashboardTenantScope } = await import('../src/services/revenueGuardian.service.js');
    expect(resolveDashboardTenantScope(1, undefined, 'ADMIN')).toBe(1);
    expect(resolveDashboardTenantScope(1, 1, 'ADMIN')).toBe(1);
    expect(resolveDashboardTenantScope(null, 5, 'ADMIN')).toBe(5);
    expect(resolveDashboardTenantScope(null, 5, 'SUPER_ADMIN')).toBe(5);
    // Only platform authority may aggregate across tenants.
    expect(resolveDashboardTenantScope(null, undefined, 'SUPER_ADMIN')).toBeNull();
    expect(() => resolveDashboardTenantScope(1, 2, 'ADMIN')).toThrow(/another tenant/i);
    expect(() => resolveDashboardTenantScope(1, 2, 'SUPER_ADMIN')).toThrow(/another tenant/i);
    // A scoped admin must choose a tenant rather than read NULL-tenant rows.
    expect(() => resolveDashboardTenantScope(null, undefined, 'ADMIN')).toThrow(/Select a tenant/i);
  });

  it('administrator-gates every revenue-guardian endpoint', () => {
    const source = read('routes/revenueGuardian.routes.ts');
    expect(source).toContain("router.use(requireRoles('ADMIN', 'SUPER_ADMIN'))");
  });

  it('no longer reads the dashboard with the raw module client', () => {
    const source = read('services/revenueGuardian.service.ts');
    const start = source.indexOf('export async function dashboardSnapshot');
    const body = source.slice(start);
    expect(body).toContain('withTenantContext');
    expect(body).toContain('resolveDashboardTenantScope');
    expect(body).toContain('const prisma = dbtx');
  });
});

describe('request identity reaches RLS', () => {
  it('re-enters the ambient context with the verified identity', () => {
    const source = read('middleware/auth.middleware.ts');
    expect(source).toContain('tenantContextStorage.run(ctx');
    expect(source).toContain('platformRole: req.user?.roleName');
    expect(source).toContain('userId: req.user?.userId');
  });

  it('rejects a tenant-bound caller using another tenant header on role-gated routes', () => {
    const source = read('middleware/rbac.middleware.ts');
    expect(source).toContain('TENANT_MISMATCH');
    expect(source).toMatch(/user\.tenant_id !== req\.tenantId/);
  });
});
