import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { PrismaClient, Prisma } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { createError } from '../middleware/errorHandler.js';
const prisma = new PrismaClient(prismaClientOptions());

// ------------------------------------------------------------------
// Module 41 (2026-08-12) — Media / Files read posture.
// listDocuments / getDocument are AUTH DAM surfaces (not
// user-filtered). Post-FORCE an unscoped base read empties
// the document library.
// ------------------------------------------------------------------
export function documentManagementPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'documentManagement.public',
    requestId: undefined,
  };
}

// Session 16 — Step 151: Document & Digital Asset Management.
export async function uploadDocument(uploaderId: number, input: { name: string; docType?: string; fileUrl: string; fileSize?: number; mimeType?: string; tags?: string[]; accessLevel?: string; metadata?: Record<string, unknown> }) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('documentManagement.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.managedDocument.create({ data: withTenantId({ name: input.name, doc_type: input.docType ?? 'general', file_url: input.fileUrl, file_size: input.fileSize, mime_type: input.mimeType, tags: input.tags ?? [], access_level: input.accessLevel ?? 'internal', metadata: input.metadata as Prisma.InputJsonValue, uploaded_by: uploaderId }) });
  });}
export async function listDocuments(opts: { docType?: string; accessLevel?: string; tags?: string[] } = {}) {
  // Module 41 — AUTH DAM document library (not user-filtered).
  return withTenantContext(documentManagementPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.managedDocument.findMany({ where: { ...(opts.docType ? { doc_type: opts.docType } : {}), ...(opts.accessLevel ? { access_level: opts.accessLevel } : {}), ...(opts.tags?.length ? { tags: { hasSome: opts.tags } } : {}) }, orderBy: { created_at: 'desc' }, take: 100 });
  });
}
export async function getDocument(id: number) {
  // Module 41 — by-id document lookup (id is the credential).
  return withTenantContext(documentManagementPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    const doc = await prisma.managedDocument.findUnique({ where: { id } });
    if (!doc) throw createError(404, 'NOT_FOUND', 'Document not found');
    return doc;
  });
}
export async function newVersion(id: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('documentManagement.service'), async (dbtx) => {
  const prisma = dbtx;
 return prisma.managedDocument.update({ where: { id }, data: { version: { increment: 1 } } });
  });}
/** Check if a user role can access a document at the given access level. Pure (unit-tested). */
export function canAccessDocument(userRole: string, accessLevel: string): boolean {
  if (accessLevel === 'public') return true;
  if (accessLevel === 'internal') return true; // authenticated users
  if (accessLevel === 'confidential') return userRole === 'ADMIN' || userRole === 'SUPER_ADMIN';
  if (accessLevel === 'restricted') return userRole === 'SUPER_ADMIN';
  return false;
}
