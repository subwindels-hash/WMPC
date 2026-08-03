import { PrismaClient, Prisma } from '@prisma/client';
import { createError } from '../middleware/errorHandler.js';
const prisma = new PrismaClient();

// Session 17 — Ecosystem & Extensibility: App Store (154), Theme (155), Tenant (157), Business Rules (158).

// ---- App Store (154) ----
export async function createApp(input: { name: string; appType?: string; developer: string; description?: string; permissions?: string[] }) {
  const slug = input.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
  return prisma.appStoreApp.create({ data: { name: input.name, slug, app_type: input.appType ?? 'marketplace', developer: input.developer, description: input.description, permissions: input.permissions ?? [] } });
}
export async function listApps(opts: { appType?: string; verifiedOnly?: boolean } = {}) {
  return prisma.appStoreApp.findMany({ where: { ...(opts.appType ? { app_type: opts.appType } : {}), ...(opts.verifiedOnly ? { is_verified: true } : {}), is_active: true }, orderBy: { rating: 'desc' }, take: 50 });
}
export async function installApp(appId: number) { return prisma.appStoreApp.update({ where: { id: appId }, data: { install_count: { increment: 1 } } }); }

// ---- Theme Studio (155) ----
export async function createTheme(input: { name: string; config?: Record<string, unknown> }) {
  return prisma.theme.create({ data: { name: input.name, config: (input.config ?? {}) as Prisma.InputJsonValue } });
}
export async function listThemes() { return prisma.theme.findMany({ orderBy: { name: 'asc' } }); }
export async function activateTheme(themeId: number) {
  await prisma.theme.updateMany({ where: { is_active: true }, data: { is_active: false } });
  return prisma.theme.update({ where: { id: themeId }, data: { is_active: true } });
}

// ---- SaaS/Tenant (157) ----
export async function createTenant(input: { name: string; plan?: string; domain?: string }) {
  const slug = input.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
  return prisma.tenant.create({ data: { name: input.name, slug, domain: input.domain, plan: input.plan ?? 'STARTER' } });
}
export async function listTenants(status?: string) { return prisma.tenant.findMany({ where: status ? { status } : {}, orderBy: { created_at: 'desc' } }); }
export async function updateTenantPlan(tenantId: number, plan: string) { return prisma.tenant.update({ where: { id: tenantId }, data: { plan } }); }

// ---- Business Rule Engine (158) ----
export async function createRule(input: { name: string; domain?: string; condition?: Record<string, unknown>; action?: Record<string, unknown>; priority?: number }) {
  return prisma.businessRule.create({ data: { name: input.name, domain: input.domain ?? 'general', condition: (input.condition ?? {}) as Prisma.InputJsonValue, action: (input.action ?? {}) as Prisma.InputJsonValue, priority: input.priority ?? 10 } });
}
export async function listRules(domain?: string) {
  return prisma.businessRule.findMany({ where: { ...(domain ? { domain } : {}), is_active: true }, orderBy: [{ priority: 'asc' }, { name: 'asc' }] });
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
