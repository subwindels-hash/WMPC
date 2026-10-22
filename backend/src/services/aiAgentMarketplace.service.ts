import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import { PrismaClient, Prisma } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { createError } from '../middleware/errorHandler.js';
import { authIdentityContext } from './auth.service.js';
import { appendWalletInvalidation } from './wallet.service.js';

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
  return withTenantContext(getServiceContext('aiAgentMarketplace.service'), async (dbtx) => {
    const prisma = dbtx;
    return prisma.agentListing.findMany({ where: { ...(listingType ? { listing_type: listingType } : {}), ...(status ? { status } : {}) }, orderBy: { created_at: 'desc' }, take: 50 });
  });
}

export async function approveListing(listingId: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('aiAgentMarketplace.service'), async (dbtx) => {
  const prisma = dbtx;

  const listing = await prisma.agentListing.findUnique({ where: { id: listingId } });
  if (!listing) throw createError(404, 'NOT_FOUND', 'Listing not found');
  if (listing.status === 'APPROVED') return listing;
  if (listing.status === 'REJECTED') throw createError(409, 'LISTING_REJECTED', 'Rejected listings need a new submission');
  const permissions = (listing.permissions as string[]) ?? [];
  if (!permissions.length) throw createError(400, 'NOT_APPROVED', 'no permissions declared — agent cannot operate');
  if (Number(listing.price) < 0) throw createError(400, 'NOT_APPROVED', 'negative price');
  return prisma.agentListing.update({ where: { id: listingId }, data: { status: 'APPROVED' } });
  });}

export function computeListingInstallSettlement(
  price: number,
  walletBalance: number,
  platformPct = 20,
): { requiresPayment: boolean; sufficient: boolean; remainingBalance: number; split: { gross: number; platform: number; publisher: number } } {
  const cleanPrice = Math.max(0, Math.round(price * 100) / 100);
  const split = revenueShare({ price: cleanPrice, installs: 1 }, platformPct);
  if (cleanPrice === 0) {
    return { requiresPayment: false, sufficient: true, remainingBalance: walletBalance, split };
  }
  const sufficient = walletBalance >= cleanPrice;
  return {
    requiresPayment: true,
    sufficient,
    remainingBalance: sufficient ? Math.round((walletBalance - cleanPrice) * 100) / 100 : walletBalance,
    split,
  };
}

export async function installListing(listingId: number, tenantId: number | undefined, userId: number | undefined, grantedPermissions?: string[]) {
  if (!userId) throw createError(401, 'UNAUTHORIZED', 'Installation requires an authenticated user');
  const ctx = getServiceContext('aiAgentMarketplace.service');
  // The tenant is taken from the caller's OWN record, not from the request.
  // The tenant middleware accepts X-Tenant-ID from any client, so trusting it
  // here would let a logged-in user install an agent into another tenant by
  // editing a header (or the body). Platform staff (no home tenant) may act
  // for an explicit tenant; everyone else is pinned to theirs.
  const identity = await withTenantContext(authIdentityContext(), async (dbtx) =>
    dbtx.user.findUnique({ where: { id: userId }, select: { tenant_id: true } }),
  );
  if (!identity) throw createError(401, 'UNAUTHORIZED', 'User not found');
  const homeTenant = identity.tenant_id ?? null;
  const requestedTenant = ctx.tenantId ?? tenantId ?? null;
  if (homeTenant !== null && requestedTenant !== null && requestedTenant !== homeTenant) {
    throw createError(403, 'TENANT_MISMATCH', 'Cannot install a listing into another tenant');
  }
  const effectiveTenant = homeTenant ?? requestedTenant;
  if (effectiveTenant === null) {
    throw createError(400, 'TENANT_REQUIRED', 'Tenant context is required to install a listing');
  }
  return withTenantContext({ ...ctx, tenantId: effectiveTenant }, async (dbtx) => {
  const prisma = dbtx;

  const listing = await prisma.agentListing.findUnique({ where: { id: listingId } });
  if (!listing) throw createError(404, 'NOT_FOUND', 'Listing not found');
  const declared = (listing.permissions as string[]) ?? [];
  const app = listingApproval({ status: listing.status, permissions: declared, price: Number(listing.price) });
  if (!app.approved) throw createError(400, 'NOT_APPROVED', app.reasons.join('; '));
  // An installation may narrow the published permission set, never widen it.
  const requested = grantedPermissions?.length ? grantedPermissions : declared;
  const escalated = requested.filter((p) => !declared.includes(p));
  if (escalated.length) {
    throw createError(400, 'PERMISSION_ESCALATION', `Installation requests permissions the listing does not grant: ${escalated.join(', ')}`);
  }
  const listingPrice = Number(listing.price);
  if (listingPrice > 0) {
    const buyerWallet = await prisma.wallet.findUnique({ where: { user_id: userId } });
    if (buyerWallet) {
      const buyerBefore = Number(buyerWallet.balance);
      const settlement = computeListingInstallSettlement(listingPrice, buyerBefore);
      if (!settlement.sufficient) {
        throw createError(400, 'INSUFFICIENT_BALANCE', 'Insufficient wallet balance to install paid agent listing');
      }
      await prisma.wallet.update({ where: { id: buyerWallet.id }, data: { balance: { decrement: listingPrice } } });
      await prisma.walletLedger.create({
        data: withTenantId({
          wallet_id: buyerWallet.id,
          type: 'DEBIT',
          category: 'PURCHASE',
          amount: listingPrice,
          balance_before: buyerBefore,
          balance_after: settlement.remainingBalance,
          reference: `AGENT-INSTALL-${listing.id}-${userId}-${Date.now()}`,
          description: `AI Agent Marketplace install: ${listing.name}`,
          status: 'COMPLETED',
        }),
      });
      await appendWalletInvalidation(prisma, buyerWallet.id);
      if (listing.publisher_id && settlement.split.publisher > 0) {
        const pubWallet = await prisma.wallet.findUnique({ where: { user_id: listing.publisher_id } });
        if (pubWallet) {
          const pubBefore = Number(pubWallet.balance);
          const nextPubBalance = Math.round((pubBefore + settlement.split.publisher) * 100) / 100;
          await prisma.wallet.update({ where: { id: pubWallet.id }, data: { balance: { increment: settlement.split.publisher } } });
          await prisma.walletLedger.create({
            data: withTenantId({
              wallet_id: pubWallet.id,
              type: 'CREDIT',
              category: 'SALE',
              amount: settlement.split.publisher,
              balance_before: pubBefore,
              balance_after: nextPubBalance,
              reference: `AGENT-REV-${listing.id}-${userId}-${Date.now()}`,
              description: `Publisher revenue share: ${listing.name}`,
              status: 'COMPLETED',
            }),
          });
          await appendWalletInvalidation(prisma, pubWallet.id);
        }
      }
    }
  }
  await prisma.agentListing.update({ where: { id: listingId }, data: { installs: { increment: 1 } } });
  return prisma.agentInstallation.create({ data: withTenantId({ listing_id: listingId, tenant_id: effectiveTenant, user_id: userId, granted_permissions: requested as Prisma.InputJsonValue }) });
  });}

export async function listInstallations(status?: string) {
  return withTenantContext(getServiceContext('aiAgentMarketplace.service'), async (dbtx) => {
    const prisma = dbtx;
    return prisma.agentInstallation.findMany({ where: status ? { status } : {}, orderBy: { installed_at: 'desc' }, take: 50 });
  });
}
