import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext, requestTenantForUser } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';
import { authIdentityContext } from './auth.service.js';
import { buildSubjectAccessExport, eraseUserData } from './dataSubjectRights.service.js';

const prisma = new PrismaClient(prismaClientOptions());

// ------------------------------------------------------------------
// Module 52 (2026-08-12) — Legal / Compliance pages read posture.
// listConsents / listPrivacyRequests are the USER's OWN preference
// center (GET /consent/consents, GET /consent/privacy-requests).
// Record-derived tenant via authIdentityContext (module-12 doctrine).
// ------------------------------------------------------------------
export function consentUserContext(tenantId: number | null): RequestContext {
  return {
    tenantId,
    userId: null,
    platformRole: tenantId === null ? 'SUPER_ADMIN' : null,
    tenantRole: null,
    serviceIdentity: 'consentPrivacy.user',
    requestId: undefined,
  };
}

export async function resolveConsentUserTenant(userId: number): Promise<number | null> {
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
// Session 19 Step 172 — Consent & Privacy Preference Center
// Cookie/marketing/email/SMS/push/WhatsApp/AI-personalization/data-sharing
// consent; consent history/versioning, preference center, privacy dashboard,
// self-service export/deletion requests, consent audit trail. Retention and
// right-to-access/delete mechanics remain owned by Data Governance (Step 147).
// ============================================================

export const CONSENT_TYPES = ['cookie','marketing','email','sms','push','whatsapp','ai_personalization','data_sharing'] as const;

export function canGrant(current: string): boolean {
  return current === 'REVOKED' || current === 'EXPIRED';
}

export function revokeAllowed(current: string): boolean {
  return current === 'GRANTED';
}

export function consentValid(record: { status: string; expires_at?: Date | null }, now = new Date()): boolean {
  if (record.status !== 'GRANTED') return false;
  if (record.expires_at && new Date(record.expires_at) < now) return false;
  return true;
}

export function grantSummary(records: Array<{ consent_type: string; status: string }>): { granted: string[]; revoked: string[] } {
  return {
    granted: records.filter(r => r.status === 'GRANTED').map(r => r.consent_type),
    revoked: records.filter(r => r.status !== 'GRANTED').map(r => r.consent_type),
  };
}

export function privacyRequestStatus(steps: Array<{ name: string; done: boolean }>): { done: string[]; pending: string[]; complete: boolean } {
  const done = steps.filter(s => s.done).map(s => s.name);
  const pending = steps.filter(s => !s.done).map(s => s.name);
  return { done, pending, complete: pending.length === 0 };
}

// ---- Prisma wrappers ----

export async function upsertConsent(userId: number, consentType: string, status: 'GRANTED' | 'REVOKED', source = 'user', version = 1) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('consentPrivacy.service'), async (dbtx) => {
  const prisma = dbtx;

  const existing = await prisma.consentRecord.findFirst({ where: { user_id: userId, consent_type: consentType } });
  if (existing) {
    if (status === 'GRANTED' && !canGrant(existing.status)) throw createError(400, 'CONSENT_STATE', `Consent ${consentType} is already ${existing.status}`);
    return prisma.consentRecord.update({
      where: { id: existing.id },
      data: { status, source, version, granted_at: status === 'GRANTED' ? new Date() : existing.granted_at, revoked_at: status === 'REVOKED' ? new Date() : existing.revoked_at },
    });
  }
  return prisma.consentRecord.create({ data: withTenantId({ user_id: userId, consent_type: consentType, status, source, version }) });
  });}

export async function listConsents(userId: number) {
  // Module 52 — the user's OWN consent preference center.
  return withTenantContext(consentUserContext(await resolveConsentUserTenant(userId)), async (dbtx) => {
  const prisma = dbtx;
  return prisma.consentRecord.findMany({ where: { user_id: userId }, orderBy: { created_at: 'desc' } });
  });
}

export async function createConsentVersion(consentType: string, version: number, text: string, effectiveFrom: Date, locale = 'en') {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('consentPrivacy.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.consentVersion.create({ data: withTenantId({ consent_type: consentType, version, text, effective_from: effectiveFrom, locale }) });
  });}

export async function createPrivacyRequest(userId: number, requestType: string) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('consentPrivacy.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.privacyRequest.create({ data: withTenantId({ user_id: userId, request_type: requestType, status: 'SUBMITTED' }) });
  });}

export async function listPrivacyRequests(userId: number) {
  // Module 52 — the user's OWN privacy-request inbox.
  return withTenantContext(consentUserContext(await resolveConsentUserTenant(userId)), async (dbtx) => {
  const prisma = dbtx;
  return prisma.privacyRequest.findMany({ where: { user_id: userId }, orderBy: { requested_at: 'desc' } });
  });
}

/**
 * Complete a privacy request by carrying it out.
 *
 * Phase 9: this used to write status = COMPLETED plus whatever `data` the
 * caller handed it. The caller decided what "completed" meant, and nothing
 * checked that any data had moved. Now the request type drives real work —
 * an erasure erases, an access request assembles the full registry-backed
 * export — and the stored `data` is the receipt that work produced, not a
 * free-text claim about it.
 *
 * `overrides` remains for request types with no automated handler, where a
 * human genuinely did the work offline; it is merged onto the receipt rather
 * than replacing it, so a manual note can never overwrite the machine record.
 */
export async function completePrivacyRequest(requestId: number, overrides?: Record<string, unknown>) {
  const existing = await withTenantContext(getServiceContext('consentPrivacy.service'), async (dbtx) =>
    dbtx.privacyRequest.findUnique({ where: { id: requestId } }),
  );
  if (!existing) throw createError(404, 'NOT_FOUND', 'Privacy request not found');
  if (existing.status === 'COMPLETED') {
    throw createError(409, 'ALREADY_COMPLETED', 'Privacy request is already completed');
  }

  const type = String(existing.request_type).toUpperCase();
  let receipt: Record<string, unknown>;
  if (type.includes('ERAS') || type.includes('DELET')) {
    receipt = { fulfilled: 'ERASURE', erasure: await eraseUserData(existing.user_id) };
  } else if (type.includes('ACCESS') || type.includes('EXPORT') || type.includes('PORTAB')) {
    receipt = { fulfilled: 'ACCESS', export: await buildSubjectAccessExport(existing.user_id) };
  } else {
    // No automated handler. Say so in the record instead of implying one ran.
    receipt = { fulfilled: 'MANUAL', requestType: existing.request_type };
  }

  return withTenantContext(getServiceContext('consentPrivacy.service'), async (dbtx) =>
    dbtx.privacyRequest.update({
      where: { id: requestId },
      data: {
        status: 'COMPLETED',
        data: { ...receipt, ...(overrides ?? {}) } as never,
        completed_at: new Date(),
      },
    }),
  );
}
