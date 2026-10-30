import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext, requestTenantForUser } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';
import { authIdentityContext } from './auth.service.js';
const prisma = new PrismaClient(prismaClientOptions());

// ------------------------------------------------------------------
// Module 43 (2026-08-12) — B2B read posture.
// Admin / unscoped account+PO+quote lists are platform consoles.
// Owner/vendor-filtered lists are the USER's OWN data (record-derived).
// Public by-id / by-reg / by-quote-number live on the sibling services.
// ------------------------------------------------------------------
export function b2bPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'b2b.public',
    requestId: undefined,
  };
}

export function b2bUserContext(tenantId: number | null): RequestContext {
  return {
    tenantId,
    userId: null,
    platformRole: tenantId === null ? 'SUPER_ADMIN' : null,
    tenantRole: null,
    serviceIdentity: 'b2b.user',
    requestId: undefined,
  };
}

export async function resolveB2BUserTenant(userId: number): Promise<number | null> {
  // Reuse the tenant already resolved for this user by the auth middleware in
  // this request (same row, same request); only fall back to a second identity
  // transaction when there is no authenticated request context.
  const requestTenant = requestTenantForUser(userId);
  if (requestTenant !== null) return requestTenant;
  const u = await withTenantContext(authIdentityContext(), async (dbtx) =>
    dbtx.user.findUnique({ where: { id: userId }, select: { tenant_id: true } }),
  );
  return u?.tenant_id ?? null;
}

// Session 15 — Step 135: B2B Marketplace.
// Company accounts + purchase orders with payment terms.

export async function createB2BAccount(ownerId: number, input: { companyName: string; regNumber?: string; contactEmail: string; contactPhone?: string; creditLimit?: number; paymentTerms?: string }) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('b2b.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.b2BAccount.create({ data: withTenantId({ owner_id: ownerId, company_name: input.companyName, reg_number: input.regNumber, contact_email: input.contactEmail, contact_phone: input.contactPhone, credit_limit: input.creditLimit ?? 0, payment_terms: input.paymentTerms ?? 'NET_30', status: 'PENDING' }) });
  });}
export async function listB2BAccounts(opts: { ownerId?: number; status?: string } = {}) {
  if (!opts.ownerId) {
    // Module 43 — admin console (unscoped list) is platform-wide.
    return withTenantContext(b2bPlatformContext(), async (dbtx) => {
      const prisma = dbtx;
      return prisma.b2BAccount.findMany({ where: { ...(opts.status ? { status: opts.status } : {}) }, orderBy: { created_at: 'desc' } });
    });
  }
  // Module 43 — owner lists are the user's OWN accounts under the user's tenant.
  return withTenantContext(b2bUserContext(await resolveB2BUserTenant(opts.ownerId)), async (dbtx) => {
    const prisma = dbtx;
    return prisma.b2BAccount.findMany({ where: { owner_id: opts.ownerId, ...(opts.status ? { status: opts.status } : {}) }, orderBy: { created_at: 'desc' } });
  });
}
export async function approveB2BAccount(accountId: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('b2b.service'), async (dbtx) => {
  const prisma = dbtx;
 return prisma.b2BAccount.update({ where: { id: accountId }, data: { status: 'APPROVED' } });
  });}

export async function createPurchaseOrder(accountId: number, vendorId: number, input: { items: Array<{ productId: number; quantity: number; unitPrice: number }>; notes?: string }) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('b2b.service'), async (dbtx) => {
  const prisma = dbtx;

  const total = input.items.reduce((s, i) => s + i.quantity * i.unitPrice, 0);
  const poNumber = `PO-${Date.now().toString(36).toUpperCase()}`;
  return prisma.purchaseOrder.create({ data: withTenantId({ po_number: poNumber, account_id: accountId, vendor_id: vendorId, items: input.items as never, total, notes: input.notes, status: 'SUBMITTED' }) });
  });}
export async function listPurchaseOrders(opts: { accountId?: number; vendorId?: number; status?: string } = {}) {
  if (!opts.vendorId) {
    // Module 43 — admin / buyer PO console is platform-wide.
    return withTenantContext(b2bPlatformContext(), async (dbtx) => {
      const prisma = dbtx;
      return prisma.purchaseOrder.findMany({ where: { ...(opts.accountId ? { account_id: opts.accountId } : {}), ...(opts.status ? { status: opts.status } : {}) }, orderBy: { created_at: 'desc' }, take: 50 });
    });
  }
  // Module 43 — vendor lists are the vendor's OWN POs under the vendor's tenant.
  return withTenantContext(b2bUserContext(await resolveB2BUserTenant(opts.vendorId)), async (dbtx) => {
    const prisma = dbtx;
    return prisma.purchaseOrder.findMany({ where: { vendor_id: opts.vendorId, ...(opts.accountId ? { account_id: opts.accountId } : {}), ...(opts.status ? { status: opts.status } : {}) }, orderBy: { created_at: 'desc' }, take: 50 });
  });
}
export async function updatePOStatus(poId: number, status: string) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('b2b.service'), async (dbtx) => {
  const prisma = dbtx;
 return prisma.purchaseOrder.update({ where: { id: poId }, data: { status } });
  });}
/** Validate a PO total against a credit limit. Pure (unit-tested). */
export function validateCredit(usedCredit: number, poTotal: number, creditLimit: number): { ok: boolean; remaining: number } {
  const remaining = creditLimit - usedCredit - poTotal;
  return { ok: remaining >= 0, remaining: Math.max(0, remaining) };
}

// ---- Enhanced: Teams, Quotes (Session 15 Batch 1) ----

export async function createTeam(accountId: number, name: string, members: Array<{ userId: number; role: string; department?: string }>) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('b2b.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.b2BTeam.create({ data: withTenantId({ account_id: accountId, name, members: members as any }) });
  });}

export async function listTeams(accountId: number) {
  // Internal platform query. HTTP handlers must use listTeamsForUser so an
  // account ID alone never grants access to another owner's teams.
  return withTenantContext(b2bPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.b2BTeam.findMany({ where: { account_id: accountId }, orderBy: { created_at: 'desc' } });
  });
}

export async function listTeamsForUser(input: { actorId: number; platformAdmin: boolean; accountId?: number }) {
  return withTenantContext(getServiceContext('b2b.service'), async (db) => {
    let accountIds: number[] | undefined;
    if (!input.platformAdmin) {
      const accounts = await db.b2BAccount.findMany({
        where: { owner_id: input.actorId, ...(input.accountId ? { id: input.accountId } : {}) },
        select: { id: true },
      });
      accountIds = accounts.map(account => account.id);
      if (accountIds.length === 0) return [];
    }
    return db.b2BTeam.findMany({
      where: {
        ...(input.accountId ? { account_id: input.accountId } : {}),
        ...(accountIds ? { account_id: { in: accountIds } } : {}),
      },
      orderBy: { created_at: 'desc' },
      take: 100,
    });
  });
}

export async function createTeamForUser(input: {
  actorId: number;
  platformAdmin: boolean;
  accountId: number;
  name: string;
  members: Array<{ userId: number; role: string; department?: string }>;
}) {
  return withTenantContext(getServiceContext('b2b.service'), async (db) => {
    const account = await db.b2BAccount.findUnique({
      where: { id: input.accountId },
      select: { id: true, owner_id: true, tenant_id: true },
    });
    if (!account) throw createError(404, 'B2B_ACCOUNT_NOT_FOUND', 'B2B account not found');
    if (!input.platformAdmin && account.owner_id !== input.actorId) {
      throw createError(403, 'FORBIDDEN', 'You cannot manage teams for this B2B account');
    }
    return db.b2BTeam.create({
      data: {
        ...withTenantId({ account_id: account.id, name: input.name, members: input.members as never }),
        tenant_id: account.tenant_id,
      },
    });
  });
}

export async function createQuote(accountId: number, vendorId: number, input: { items: Array<{ productId: number; quantity: number; specs?: string }>; notes?: string; quotedPrice?: number; validUntil?: string }) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('b2b.service'), async (dbtx) => {
  const prisma = dbtx;

  const quoteNumber = `QT-${Date.now().toString(36).toUpperCase()}`;
  return prisma.b2BQuote.create({
    data: withTenantId({
      quote_number: quoteNumber,
      account_id: accountId,
      vendor_id: vendorId,
      items: input.items as any,
      notes: input.notes,
      quoted_price: input.quotedPrice,
      valid_until: input.validUntil ? new Date(input.validUntil) : undefined,
      status: 'SENT',
    }),
  });
  });}

export async function listQuotes(opts: { accountId?: number; vendorId?: number; status?: string } = {}) {
  if (!opts.vendorId) {
    // Module 43 — admin / buyer quote console is platform-wide.
    return withTenantContext(b2bPlatformContext(), async (dbtx) => {
      const prisma = dbtx;
      return prisma.b2BQuote.findMany({ where: { ...(opts.accountId ? { account_id: opts.accountId } : {}), ...(opts.status ? { status: opts.status } : {}) }, orderBy: { created_at: 'desc' }, take: 50 });
    });
  }
  // Module 43 — vendor lists are the vendor's OWN quotes under the vendor's tenant.
  return withTenantContext(b2bUserContext(await resolveB2BUserTenant(opts.vendorId)), async (dbtx) => {
    const prisma = dbtx;
    return prisma.b2BQuote.findMany({ where: { vendor_id: opts.vendorId, ...(opts.accountId ? { account_id: opts.accountId } : {}), ...(opts.status ? { status: opts.status } : {}) }, orderBy: { created_at: 'desc' }, take: 50 });
  });
}

export async function acceptQuote(quoteId: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('b2b.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.b2BQuote.update({ where: { id: quoteId }, data: { status: 'ACCEPTED' } });
  });}
