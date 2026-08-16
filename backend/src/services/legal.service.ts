import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { PrismaClient, LegalDocumentType, DataRequestType } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { createError } from '../middleware/errorHandler.js';
import { authIdentityContext } from './auth.service.js';

const prisma = new PrismaClient(prismaClientOptions());

// ------------------------------------------------------------------
// Module 52 (2026-08-12) — Legal / Compliance pages read posture.
// listDocuments / getActiveDocument are PUBLIC legal pages
// (GET /legal/documents, GET /legal/documents/:type). Acceptance
// status needs the full active catalog (platform). My data-requests
// + GDPR export are the USER's OWN data. Admin data-request list
// is a platform console. Constructed directly (ambient ALS always
// wins inside getServiceContext).
// ------------------------------------------------------------------
export function legalPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'legal.public',
    requestId: undefined,
  };
}

export function legalUserContext(tenantId: number | null): RequestContext {
  return {
    tenantId,
    userId: null,
    platformRole: tenantId === null ? 'SUPER_ADMIN' : null,
    tenantRole: null,
    serviceIdentity: 'legal.user',
    requestId: undefined,
  };
}

export async function resolveLegalUserTenant(userId: number): Promise<number | null> {
  const u = await withTenantContext(authIdentityContext(), async (dbtx) =>
    dbtx.user.findUnique({ where: { id: userId }, select: { tenant_id: true } }),
  );
  return u?.tenant_id ?? null;
}

// ============================================================
// Session 7 — Legal & compliance (Step 79)
// Versioned legal documents (ToS/Privacy/Cookie/Vendor agreement), acceptance
// tracking, and GDPR-style data requests (access/erase/portable). The full
// Data Governance & Privacy (Step 147) and Consent Center (Step 172) extend
// this — it is the marketplace precursor.
// ============================================================

/** Determine whether a user must (re)accept the active documents. Pure (unit-tested). */
export function pendingAcceptance(
  active: Array<{ type: string; id: number; effective_at: Date }>,
  accepted: Array<{ document_id: number }>
): Array<{ type: string; documentId: number }> {
  const acceptedIds = new Set(accepted.map((a) => a.document_id));
  return active
    .filter((d) => !acceptedIds.has(d.id))
    .map((d) => ({ type: d.type, documentId: d.id }));
}

// ---- Documents (admin CRUD; public read active) ----

export async function listDocuments(opts: { activeOnly?: boolean } = {}) {
  // Module 52 — public/admin legal-document catalog (type+version unique; spans tenants).
  return withTenantContext(legalPlatformContext(), async (dbtx) => {
  const prisma = dbtx;
  return prisma.legalDocument.findMany({
    where: opts.activeOnly ? { is_active: true } : {},
    orderBy: [{ type: 'asc' }, { effective_at: 'desc' }],
  });
  });
}

export async function getActiveDocument(type: string) {
  // Module 52 — public by-type legal page (type is the credential).
  return withTenantContext(legalPlatformContext(), async (dbtx) => {
  const prisma = dbtx;
  const doc = await prisma.legalDocument.findFirst({
    where: { type: type as LegalDocumentType, is_active: true },
    orderBy: { effective_at: 'desc' },
  });
  if (!doc) throw createError(404, 'NOT_FOUND', 'No active document of that type');
  return doc;
  });
}

export async function publishDocument(
  adminId: number,
  input: { type: string; version: string; title: string; body: string; effectiveAt?: Date }
) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('legal.service'), async (dbtx) => {
  const prisma = dbtx;

  const effectiveAt = input.effectiveAt ?? new Date();
  return (async (tx) => {
    // Deactivate previous active version of the same type (only one active per type).
    await tx.legalDocument.updateMany({
      where: { type: input.type as LegalDocumentType, is_active: true },
      data: { is_active: false },
    });
    return tx.legalDocument.create({
      data: withTenantId({
        type: input.type as LegalDocumentType,
        version: input.version,
        title: input.title,
        body: input.body,
        effective_at: effectiveAt,
        is_active: true,
        updated_by: adminId,
      }),
    });
  })(dbtx);
  });}

// ---- Acceptance ----

export async function getAcceptanceStatus(userId: number) {
  // Module 52 — needs the full active catalog (platform) then filters
  // acceptances by the caller's own userId (no cross-tenant disclosure).
  return withTenantContext(legalPlatformContext(), async (dbtx) => {
  const prisma = dbtx;
  const active = await prisma.legalDocument.findMany({
    where: { is_active: true },
    orderBy: { type: 'asc' },
  });
  const accepted = await prisma.legalAcceptance.findMany({ where: { user_id: userId } });
  return {
    pending: pendingAcceptance(
      active.map((d) => ({ type: d.type, id: d.id, effective_at: d.effective_at })),
      accepted.map((a) => ({ document_id: a.document_id }))
    ),
    accepted: accepted.map((a) => a.document_id),
  };
  });
}

export async function acceptDocument(userId: number, documentId: number, ipAddress?: string) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('legal.service'), async (dbtx) => {
  const prisma = dbtx;

  const doc = await prisma.legalDocument.findUnique({ where: { id: documentId } });
  if (!doc || !doc.is_active) throw createError(400, 'INVALID_DOCUMENT', 'Document is not active');
  return prisma.legalAcceptance.upsert({
    where: { user_id_document_id: { user_id: userId, document_id: documentId } },
    update: { accepted_at: new Date(), ip_address: ipAddress },
    create: { user_id: userId, document_id: documentId, ip_address: ipAddress },
  });
  });}

// ---- GDPR data requests ----

export async function createDataRequest(userId: number, type: string, note?: string) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('legal.service'), async (dbtx) => {
  const prisma = dbtx;

  if (!['ACCESS', 'ERASE', 'PORTABLE'].includes(type)) {
    throw createError(400, 'INVALID_TYPE', 'type must be ACCESS, ERASE, or PORTABLE');
  }
  return prisma.dataRequest.create({
    data: withTenantId({ user_id: userId, type: type as DataRequestType, note }),
  });
  });}

export async function listMyDataRequests(userId: number) {
  // Module 52 — the user's OWN GDPR request inbox.
  return withTenantContext(legalUserContext(await resolveLegalUserTenant(userId)), async (dbtx) => {
  const prisma = dbtx;
  return prisma.dataRequest.findMany({ where: { user_id: userId }, orderBy: { created_at: 'desc' } });
  });
}

export async function listAllDataRequests() {
  // Module 52 — AUTH admin GDPR-request console (spans tenants).
  return withTenantContext(legalPlatformContext(), async (dbtx) => {
  const prisma = dbtx;
  return prisma.dataRequest.findMany({ orderBy: { created_at: 'desc' } });
  });
}

export async function fulfillDataRequest(requestId: number, adminId: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('legal.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.dataRequest.update({
    where: { id: requestId },
    data: { status: 'COMPLETED', handled_by: adminId, updated_at: new Date() },
  });
  });}

// ---- GDPR export: assemble a user's data into a JSON object ----

export async function exportUserData(userId: number) {
  // Module 52 — the user's OWN GDPR export (record-derived tenant).
  return withTenantContext(legalUserContext(await resolveLegalUserTenant(userId)), async (dbtx) => {
  const prisma = dbtx;
  const [user, orders, reviews, wallet, wishlist, notifications, searchHistory] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true, first_name: true, last_name: true, phone: true, created_at: true, role: { select: { name: true } } },
    }),
    prisma.order.findMany({ where: { customer_id: userId }, include: { items: true }, take: 500 }),
    prisma.review.findMany({ where: { user_id: userId }, take: 500 }),
    prisma.wallet.findUnique({ where: { user_id: userId } }),
    prisma.wishlistItem.findMany({ where: { user_id: userId }, take: 500 }),
    prisma.notification.findMany({ where: { user_id: userId }, take: 500 }),
    prisma.searchHistory.findMany({ where: { user_id: userId }, take: 200 }),
  ]);
  if (!user) throw createError(404, 'NOT_FOUND', 'User not found');
  return { user, orders, reviews, wallet, wishlist, notifications, searchHistory, exportedAt: new Date().toISOString() };
  });
}

