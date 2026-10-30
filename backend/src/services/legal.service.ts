import { withTenantId, withTenantContext, getServiceContext, requestTenantForUser } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { PrismaClient, LegalDocumentType, DataRequestType } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { createError } from '../middleware/errorHandler.js';
import { authIdentityContext } from './auth.service.js';
import { buildSubjectAccessExport, eraseUserData } from './dataSubjectRights.service.js';
import { notifyWebsiteContentChanged } from './websiteContentIndex.service.js';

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
  const prevDocs = await prisma.legalDocument.findMany({
    where: { type: input.type as LegalDocumentType, is_active: true },
    select: { id: true, tenant_id: true },
  });
  return (async (tx) => {
    // Deactivate previous active version of the same type (only one active per type).
    await tx.legalDocument.updateMany({
      where: { type: input.type as LegalDocumentType, is_active: true },
      data: { is_active: false },
    });
    const created = await tx.legalDocument.create({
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
    return { created, prevDocs };
  })(dbtx);
  }).then(async ({ created, prevDocs }) => {
    for (const prev of prevDocs) {
      await notifyWebsiteContentChanged({
        entityType: 'LEGAL_DOCUMENT',
        entityId: prev.id,
        action: 'UNPUBLISH',
        tenantId: prev.tenant_id ?? null,
      });
    }
    if (created?.id) {
      await notifyWebsiteContentChanged({
        entityType: 'LEGAL_DOCUMENT',
        entityId: created.id,
        action: 'UPSERT',
        tenantId: created.tenant_id ?? null,
      });
    }
    return created;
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

/**
 * Fulfil a data request — by actually fulfilling it.
 *
 * Phase 9: this used to set status = COMPLETED and nothing else. An ERASE
 * request could be closed while every row survived, and the database would
 * show a tidy record of compliance that had never happened. The status is
 * now a consequence of the work rather than a substitute for it: the
 * erasure or export runs first, and only a successful run closes the
 * request. A failure leaves it open, which is the honest state.
 */
export async function fulfillDataRequest(requestId: number, adminId: number) {
  const existing = await withTenantContext(getServiceContext('legal.service'), async (dbtx) =>
    dbtx.dataRequest.findUnique({ where: { id: requestId } }),
  );
  if (!existing) throw createError(404, 'NOT_FOUND', 'Data request not found');
  if (existing.status === 'COMPLETED') {
    throw createError(409, 'ALREADY_COMPLETED', 'Data request is already completed');
  }

  let result: Record<string, unknown>;
  if (existing.type === 'ERASE') {
    result = { erasure: await eraseUserData(existing.user_id) };
  } else {
    // ACCESS and PORTABLE both answer "what do you hold about me"; the
    // difference is the delivery format, not the contents.
    result = { export: await buildSubjectAccessExport(existing.user_id) };
  }

  const updated = await withTenantContext(getServiceContext('legal.service'), async (dbtx) =>
    dbtx.dataRequest.update({
      where: { id: requestId },
      data: { status: 'COMPLETED', handled_by: adminId, updated_at: new Date() },
    }),
  );
  return { ...updated, result };
}

// ---- GDPR export: assemble a user's data into a JSON object ----

export async function exportUserData(userId: number) {
  // Phase 9: was seven hand-picked tables capped at 500 rows each, out of the
  // 120 that hold personal data. Delegates to the registry-driven export so
  // there is exactly one answer to "what do we hold about this person", and
  // one place that has to stay current.
  return buildSubjectAccessExport(userId);
}

