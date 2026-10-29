import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import { PrismaClient, Prisma } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { createError } from '../middleware/errorHandler.js';

const prisma = new PrismaClient(prismaClientOptions());

// ============================================================
// Session 21 Step 241 — Low-Code / No-Code Development Platform
// App builder (page/screen builder, component library, AI UI generator),
// business logic builder (visual workflows, decision tables, formulas),
// data builder (custom objects/tables/relationships, schema versioning),
// API builder (REST/GraphQL generators, webhooks), report builder.
// ============================================================

export function validateLowCodeApp(input: { name: string; slug: string }): { ok: boolean; error?: string } {
  if (!input.name.trim()) return { ok: false, error: 'name required' };
  if (!/^[a-z0-9-]+$/.test(input.slug)) return { ok: false, error: 'slug must be kebab-case' };
  return { ok: true };
}

export function pageBlockCount(pages: Array<{ blocks: unknown[] }>): { total: number; maxPerPage: number } {
  const counts = pages.map(p => Array.isArray(p.blocks) ? p.blocks.length : 0);
  return { total: counts.reduce((a, b) => a + b, 0), maxPerPage: counts.length ? Math.max(...counts) : 0 };
}

export function aiGenerateUi(prompt: string): Array<{ type: string; config: Record<string, unknown> }> {
  const p = prompt.toLowerCase();
  const blocks: Array<{ type: string; config: Record<string, unknown> }> = [{ type: 'hero', config: { title: 'Welcome' } }];
  if (p.includes('product')) blocks.push({ type: 'product_grid', config: { columns: 4 } });
  if (p.includes('form') || p.includes('contact')) blocks.push({ type: 'form', config: { fields: ['name', 'email'] } });
  if (p.includes('pricing')) blocks.push({ type: 'pricing', config: { plans: 3 } });
  if (p.includes('testimonial')) blocks.push({ type: 'testimonials', config: { count: 3 } });
  if (p.includes('footer')) blocks.push({ type: 'footer', config: {} });
  return blocks;
}

export function endpointMethodValid(method: string): boolean {
  return ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].includes(method.toUpperCase());
}

// ---- Prisma wrappers ----

export async function createApp(input: { name: string; slug: string; description?: string; appType?: string; ownerId?: number }) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('lowCode.service'), async (dbtx) => {
  const prisma = dbtx;

  const v = validateLowCodeApp(input);
  if (!v.ok) throw createError(400, 'INVALID_APP', v.error!);
  return prisma.lowCodeApp.create({ data: withTenantId({ name: input.name, slug: input.slug, description: input.description, app_type: input.appType ?? 'WEB', owner_id: input.ownerId }) });
  });}

export async function listApps(ownerId?: number) {
  const { resolveAdminReadContext, resolveUserReadContext } = await import('./admin.service.js');
  const ctx = ownerId ? await resolveUserReadContext(ownerId) : resolveAdminReadContext();
  return withTenantContext(ctx, (tx) =>
    tx.lowCodeApp.findMany({ where: ownerId ? { owner_id: ownerId } : {}, orderBy: { created_at: 'desc' }, take: 50 }),
  );
}

export async function addObject(appId: number, name: string, fields: Array<Record<string, unknown>>) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('lowCode.service'), async (dbtx) => {
  const prisma = dbtx;

  const app = await prisma.lowCodeApp.findUnique({ where: { id: appId } });
  if (!app) throw createError(404, 'NOT_FOUND', 'App not found');
  return prisma.lowCodeObject.create({ data: withTenantId({ app_id: appId, name, fields: fields as Prisma.InputJsonValue }) });
  });}

export async function addPage(appId: number, route: string, blocks: Array<Record<string, unknown>>, isHome = false) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('lowCode.service'), async (dbtx) => {
  const prisma = dbtx;

  if (!route.startsWith('/')) throw createError(400, 'INVALID_ROUTE', 'route must start with /');
  return prisma.lowCodePage.create({ data: withTenantId({ app_id: appId, route, blocks: blocks as Prisma.InputJsonValue, is_home: isHome }) });
  });}

export async function addEndpoint(appId: number, method: string, path: string, logic?: Record<string, unknown>) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('lowCode.service'), async (dbtx) => {
  const prisma = dbtx;

  if (!endpointMethodValid(method)) throw createError(400, 'INVALID_METHOD', 'method must be GET/POST/PUT/PATCH/DELETE');
  return prisma.lowCodeEndpoint.create({ data: withTenantId({ app_id: appId, method: method.toUpperCase(), path, logic: (logic ?? {}) as Prisma.InputJsonValue }) });
  });}
