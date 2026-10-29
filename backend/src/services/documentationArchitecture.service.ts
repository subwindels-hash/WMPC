import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import { resolveAdminReadContext } from './admin.service.js';
import { PrismaClient, Prisma } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { createError } from '../middleware/errorHandler.js';

const prisma = new PrismaClient(prismaClientOptions());

// ============================================================
// Session 21 Step 267 — Documentation Architecture
// Replaces the single spec with a 16-volume structured library (Core
// Platform; Marketplace & Commerce; Product Catalog & Inventory; Fintech,
// Wallet & Payments; AI Platform & AI Agent OS; Cybersecurity & SOC;
// Search/Analytics/BI; Developer Platform & SDKs; API & Integration Specs;
// Database & Data Architecture; Infrastructure & DevOps; UI/UX Design
// System; Operations & Support; Governance, Risk & Compliance; Deployment/
// DR/BC; Administrator/Vendor/Customer Guides).
// ============================================================

export const DOC_VOLUMES = [
  { volume: 1, title: 'Core Platform' },
  { volume: 2, title: 'Marketplace & Commerce' },
  { volume: 3, title: 'Product Catalog & Inventory' },
  { volume: 4, title: 'Fintech, Wallet & Payments' },
  { volume: 5, title: 'AI Platform & AI Agent OS' },
  { volume: 6, title: 'Cybersecurity & SOC' },
  { volume: 7, title: 'Search / Analytics / BI' },
  { volume: 8, title: 'Developer Platform & SDKs' },
  { volume: 9, title: 'API & Integration Specs' },
  { volume: 10, title: 'Database & Data Architecture' },
  { volume: 11, title: 'Infrastructure & DevOps' },
  { volume: 12, title: 'UI/UX Design System' },
  { volume: 13, title: 'Operations & Support' },
  { volume: 14, title: 'Governance, Risk & Compliance' },
  { volume: 15, title: 'Deployment / DR / BC' },
  { volume: 16, title: 'Administrator / Vendor / Customer Guides' },
] as const;

export function volumeForTopic(topic: string): number | null {
  const t = topic.toLowerCase();
  const map: Array<[string, number]> = [
    ['payment', 4], ['wallet', 4], ['fintech', 4],
    ['ai agent', 5], ['ai', 5], ['agent', 5],
    ['security', 6], ['soc', 6], ['cyber', 6],
    ['search', 7], ['analytics', 7], ['bi', 7],
    ['sdk', 8], ['developer', 8],
    ['api', 9], ['integration', 9],
    ['database', 10], ['data', 10],
    ['infra', 11], ['devops', 11], ['deployment', 15], ['dr', 15], ['disaster', 15],
    ['design', 12], ['ui', 12], ['ux', 12],
    ['operations', 13], ['support', 13],
    ['governance', 14], ['compliance', 14], ['risk', 14],
    ['admin', 16], ['vendor', 2], ['customer', 2],
    ['marketplace', 2], ['commerce', 2],
    ['catalog', 3], ['inventory', 3], ['product', 3],
    ['platform', 1], ['core', 1],
  ];
  for (const [key, vol] of map) if (t.includes(key)) return vol;
  return null;
}

export function docCoverage(volumes: Array<{ volume: number; pages: unknown[] }>): { populated: number; total: number; pct: number } {
  const populated = volumes.filter(v => Array.isArray(v.pages) && v.pages.length > 0).length;
  return { populated, total: volumes.length, pct: volumes.length ? Math.round((populated / volumes.length) * 100) : 0 };
}

// ---- Prisma wrappers ----

export async function createVolume(volume: number, title: string, description?: string) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('documentationArchitecture.service'), async (dbtx) => {
  const prisma = dbtx;

  if (volume < 1 || volume > 16) throw createError(400, 'INVALID_VOLUME', 'volume must be 1-16');
  return prisma.documentationVolume.create({ data: withTenantId({ volume, title, description }) });
  });}

export async function listVolumes() {
  return withTenantContext(resolveAdminReadContext(), (tx) => tx.documentationVolume.findMany({ orderBy: { volume: 'asc' } }));
}

export async function addDocPage(volumeId: number, title: string, slug: string, content: string) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('documentationArchitecture.service'), async (dbtx) => {
  const prisma = dbtx;

  if (!/^[a-z0-9-]+$/.test(slug)) throw createError(400, 'INVALID_SLUG', 'slug must be kebab-case');
  return prisma.documentationPage.create({ data: withTenantId({ volume_id: volumeId, title, slug, content }) });
  });}

export async function listDocPages(volumeId: number) {
  return withTenantContext(resolveAdminReadContext(), (tx) => tx.documentationPage.findMany({ where: { volume_id: volumeId }, orderBy: { title: 'asc' } }));
}
