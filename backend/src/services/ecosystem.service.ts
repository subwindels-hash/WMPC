import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { PrismaClient, Prisma } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { createError } from '../middleware/errorHandler.js';
const prisma = new PrismaClient(prismaClientOptions());

// ------------------------------------------------------------------
// Module 39 (2026-08-12) — App Store / Theme Studio read posture.
// listApps delegates to appStore.listApps (already platform-scoped).
// listThemes is the PUBLIC Theme parent-table catalog (complementary
// to ThemePackage). Post-FORCE an unscoped read empties /ecosystem/themes.
// ------------------------------------------------------------------
export function ecosystemPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'ecosystem.public',
    requestId: undefined,
  };
}

// Session 17 — Ecosystem & Extensibility: App Store (154), Theme (155),
// Tenant (157), Business Rules (158).
//
// Deep Batch 2 (Session 17 audit): the /ecosystem surface previously
// re-implemented the App Store, Tenant and Business Rule modules against the
// SAME tables as the canonical services (appStore.service, saasTenant.service,
// businessRule.service) with divergent logic — e.g. ecosystem installApp only
// incremented install_count and never created an AppInstallation row. Per the
// no-duplicate doctrine, this service is now a THIN DELEGATION to the canonical
// engines (one implementation, one behavior); /ecosystem remains mounted as a
// backward-compatible alias. Theme (155) stays here because `Theme` is the
// parent table of ThemePackage (complementary, not a duplicate), and
// `evaluateCondition` is a pure helper retained for its test contract.

function slugify(s: string): string {
  return s.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '').slice(0, 80);
}

// ---- App Store (154) — delegates to appStore.service ----

export async function createApp(input: { name: string; appType?: string; developer: string; description?: string; permissions?: string[] }) {
  const { createApp } = await import('./appStore.service.js');
  return createApp({ name: input.name, slug: slugify(input.name), appType: input.appType, developer: input.developer, description: input.description, permissions: input.permissions });
}

export async function listApps(opts: { appType?: string; verifiedOnly?: boolean } = {}) {
  const { listApps } = await import('./appStore.service.js');
  return listApps(opts.appType, opts.verifiedOnly);
}

export async function installApp(appId: number, userId = 0) {
  // Canonical path creates the AppInstallation row (Deep Batch 2 — the old
  // duplicate only incremented install_count, so installs were untracked).
  const { installApp } = await import('./appStore.service.js');
  return installApp(appId, userId);
}

// ---- Theme Studio (155) — `Theme` parent table (complementary to ThemePackage) ----

export async function createTheme(input: { name: string; config?: Record<string, unknown> }) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('ecosystem.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.theme.create({ data: withTenantId({ name: input.name, config: (input.config ?? {}) as Prisma.InputJsonValue }) });
  });}
export async function listThemes() {
  // Module 39 — public Theme parent-table catalog.
  return withTenantContext(ecosystemPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.theme.findMany({ orderBy: { name: 'asc' } });
  });
}
export async function activateTheme(themeId: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('ecosystem.service'), async (dbtx) => {
  const prisma = dbtx;

  await prisma.theme.updateMany({ where: { is_active: true }, data: { is_active: false } });
  return prisma.theme.update({ where: { id: themeId }, data: { is_active: true } });
  });}

// ---- SaaS/Tenant (157) — delegates to saasTenant.service ----

export async function createTenant(input: { name: string; plan?: string; domain?: string }) {
  const { provisionTenant } = await import('./saasTenant.service.js');
  return provisionTenant({ name: input.name, slug: slugify(input.name), domain: input.domain, plan: input.plan });
}
export async function listTenants(status?: string) {
  const { listTenants } = await import('./saasTenant.service.js');
  return listTenants(status);
}
export async function updateTenantPlan(tenantId: number, plan: string) {
  const { updateTenantPlan } = await import('./saasTenant.service.js');
  return updateTenantPlan(tenantId, plan);
}

// ---- Business Rule Engine (158) — delegates to businessRule.service ----

export async function createRule(input: { name: string; domain?: string; condition?: Record<string, unknown>; action?: Record<string, unknown>; priority?: number }) {
  const { createRule } = await import('./businessRule.service.js');
  return createRule({
    name: input.name,
    domain: input.domain ?? 'general',
    condition: (input.condition ?? {}) as Record<string, unknown>,
    action: (input.action ?? {}) as Record<string, unknown>,
    priority: input.priority,
  });
}
export async function listRules(domain?: string) {
  const { listRules } = await import('./businessRule.service.js');
  return listRules(domain);
}

/** Evaluate a simple condition against a fact object. Pure (unit-tested). */
export function evaluateCondition(condition: { field: string; operator: string; value: unknown }, facts: Record<string, unknown>): boolean {
  const actual = facts[condition.field];
  switch (condition.operator) {
    case 'eq': return actual === condition.value;
    case 'ne': return actual !== condition.value;
    case 'gt': return Number(actual) > Number(condition.value);
    case 'lt': return Number(actual) < Number(condition.value);
    case 'gte': return Number(actual) >= Number(condition.value);
    case 'lte': return Number(actual) <= Number(condition.value);
    case 'in': return Array.isArray(condition.value) && condition.value.includes(actual);
    case 'contains': return typeof actual === 'string' && typeof condition.value === 'string' && actual.includes(condition.value);
    default: return false;
  }
}
