import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import { PrismaClient, Prisma } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { createError } from '../middleware/errorHandler.js';

const prisma = new PrismaClient(prismaClientOptions());

// ============================================================
// Session 21 Step 247 — Marketplace for Apps, Extensions & AI Agents
// (AI Agent Marketplace, v4.7 merge). Extension/plugin/theme/workflow/
// dashboard/report/AI-agent/prompt/automation/connector marketplaces;
// digital signatures, security validation, version management, licensing,
// billing, reviews, auto-updates, third-party agent publishing, per-agent
// permissions, revenue sharing. Installable AI agents draw their capability
// list from the specialized agent categories defined at Step 181.
// ============================================================

export const LISTING_TYPES = ['extension','plugin','theme','workflow','dashboard','report','ai_agent','prompt','automation','connector'] as const;

export function listingApproval(listing: { status: string; permissions: string[]; price: number }): { approved: boolean; reasons: string[] } {
  const reasons: string[] = [];
  if (listing.status === 'REJECTED') reasons.push('previously rejected');
  if (listing.price < 0) reasons.push('negative price');
  if (!listing.permissions.length) reasons.push('no permissions declared — agent cannot operate');
  return { approved: reasons.length === 0 && listing.status !== 'PENDING_REVIEW', reasons };
}

export function revenueShare(listing: { price: number; installs: number }, platformPct: number): { gross: number; platform: number; publisher: number } {
  const gross = Math.round(listing.price * listing.installs * 100) / 100;
  return { gross, platform: Math.round(gross * (platformPct / 100) * 100) / 100, publisher: Math.round(gross * (1 - platformPct / 100) * 100) / 100 };
}

export function capabilityFromAgent(agent: { agent_type: string; config?: Record<string, unknown> }): string[] {
  const caps: string[] = [agent.agent_type];
  if (agent.config?.tools && Array.isArray(agent.config.tools)) caps.push(...agent.config.tools.map(String));
  return caps;
}

export function licenseCompliant(license: string, allowed: string[]): boolean {
  return allowed.includes(license.toLowerCase());
}

// ---- Prisma wrappers ----

export async function createListing(input: { agentId?: number; name: string; slug: string; listingType: string; description?: string; price?: number; license?: string; permissions?: string[]; publisherId?: number }) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('aiAgentMarketplace.service'), async (dbtx) => {
  const prisma = dbtx;

  if (!LISTING_TYPES.includes(input.listingType as any)) throw createError(400, 'INVALID_LISTING_TYPE', `listing_type must be one of ${LISTING_TYPES.join(', ')}`);
  return prisma.agentListing.create({
    data: withTenantId({ agent_id: input.agentId, name: input.name, slug: input.slug, listing_type: input.listingType, description: input.description, price: input.price ?? 0, license: input.license ?? 'proprietary', permissions: (input.permissions ?? []) as Prisma.InputJsonValue, publisher_id: input.publisherId, status: 'PENDING_REVIEW' }),
  });
  });}

export async function listListings(listingType?: string, status?: string) {
  return prisma.agentListing.findMany({ where: { ...(listingType ? { listing_type: listingType } : {}), ...(status ? { status } : {}) }, orderBy: { created_at: 'desc' }, take: 50 });
}

export async function approveListing(listingId: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('aiAgentMarketplace.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.agentListing.update({ where: { id: listingId }, data: { status: 'APPROVED' } });
  });}

export async function installListing(listingId: number, tenantId: number | undefined, userId: number | undefined, grantedPermissions?: string[]) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('aiAgentMarketplace.service'), async (dbtx) => {
  const prisma = dbtx;

  const listing = await prisma.agentListing.findUnique({ where: { id: listingId } });
  if (!listing) throw createError(404, 'NOT_FOUND', 'Listing not found');
  const app = listingApproval({ status: listing.status, permissions: (listing.permissions as string[]) ?? [], price: Number(listing.price) });
  if (!app.approved) throw createError(400, 'NOT_APPROVED', app.reasons.join('; '));
  await prisma.agentListing.update({ where: { id: listingId }, data: { installs: { increment: 1 } } });
  return prisma.agentInstallation.create({ data: withTenantId({ listing_id: listingId, tenant_id: tenantId, user_id: userId, granted_permissions: (grantedPermissions ?? (listing.permissions as string[]) ?? []) as Prisma.InputJsonValue }) });
  });}

export async function listInstallations(status?: string) {
  return prisma.agentInstallation.findMany({ where: status ? { status } : {}, orderBy: { installed_at: 'desc' }, take: 50 });
}
