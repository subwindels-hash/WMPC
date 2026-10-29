import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import { PrismaClient, Prisma } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { createError } from '../middleware/errorHandler.js';
import { resolveAdminReadContext, resolveUserReadContext } from './admin.service.js';
import { hasConflict as canonicalHasConflict } from './schedulingCalendar.service.js';
import {
  encryptSecret as canonicalEncryptSecret,
  decryptSecret as canonicalDecryptSecret,
  storeSecret as canonicalStoreSecret,
  listSecrets as canonicalListSecrets,
  secretsMasterKey as canonicalSecretsMasterKey,
} from './secretsKeyManagement.service.js';
const prisma = new PrismaClient(prismaClientOptions());

// Session 19 — Scheduling (173), Forms (174), Secrets (175), ADR Repository (180).

// ---- Scheduling (173) ----
export async function createEvent(ownerId: number, input: { title: string; description?: string; eventType?: string; startTime: string; endTime: string; timezone?: string; attendees?: Array<Record<string, unknown>> }) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('intelligence.service'), async (dbtx) => {
  const prisma = dbtx;

  const start = new Date(input.startTime), end = new Date(input.endTime);
  if (end <= start) throw createError(400, 'INVALID_TIME', 'end must be after start');
  return prisma.calendarEvent.create({ data: withTenantId({ owner_id: ownerId, title: input.title, description: input.description, event_type: input.eventType ?? 'MEETING', start_time: start, end_time: end, timezone: input.timezone ?? 'Africa/Lagos', attendees: (input.attendees ?? []) as Prisma.InputJsonValue }) });
  });}
export async function listEvents(ownerId: number, from?: Date, to?: Date) {
  return withTenantContext(await resolveUserReadContext(ownerId), (tx) =>
    tx.calendarEvent.findMany({ where: { owner_id: ownerId, ...(from || to ? { start_time: { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) } } : {}) }, orderBy: { start_time: 'asc' }, take: 100 }),
  );
}
/** Check for scheduling conflicts (overlap). Pure — delegates to the canonical scheduling engine. */
export function hasConflict(a: { start: Date; end: Date }, b: { start: Date; end: Date }): boolean {
  return canonicalHasConflict(a, b);
}

// ---- Forms Builder (174) ----
export async function createForm(input: { name: string; slug?: string; description?: string; fields?: Array<Record<string, unknown>> }) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('intelligence.service'), async (dbtx) => {
  const prisma = dbtx;

  const slug = input.slug || input.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
  return prisma.dynamicForm.create({ data: withTenantId({ name: input.name, slug, description: input.description, fields: (input.fields ?? []) as Prisma.InputJsonValue }) });
  });}
export async function listForms() {
  return withTenantContext(resolveAdminReadContext(), (tx) =>
    tx.dynamicForm.findMany({ where: { is_active: true }, orderBy: { name: 'asc' } }),
  );
}
export async function submitForm(formId: number, userId: number | null, data: Record<string, unknown>) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('intelligence.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.formSubmission.create({ data: withTenantId({ form_id: formId, user_id: userId, data: data as Prisma.InputJsonValue }) });
  });}
/** Validate submission data against required fields. Pure (unit-tested). */
export function validateSubmission(fields: Array<{ name: string; required?: boolean }>, data: Record<string, unknown>): { ok: boolean; missing: string[] } {
  const missing = fields.filter(f => f.required && (data[f.name] === undefined || data[f.name] === null || data[f.name] === '')).map(f => f.name);
  return { ok: missing.length === 0, missing };
}

// ---- Secrets Management (175) — delegates to the canonical secrets engine ----
// Deep Batch 2 (Session 19 audit): the /intelligence mount previously carried
// its OWN AES-256-GCM implementation with an INCOMPATIBLE wire format (base64
// iv(12)+tag+ciphertext) vs the canonical secretsKeyManagement.service (hex
// iv(16):ciphertext:tag) — both writing the SAME secret_entry table. A secret
// stored via one surface could not be decrypted via the other. Per the
// no-duplicate doctrine, /intelligence now delegates to the canonical engine:
// one encryption implementation, one wire format.

export function encryptSecret(plaintext: string, masterKey: string): string {
  return canonicalEncryptSecret(plaintext, masterKey);
}
export function decryptSecret(encrypted: string, masterKey: string): string {
  return canonicalDecryptSecret(encrypted, masterKey);
}
export async function storeSecret(key: string, plaintext: string, masterKey: string, input?: { description?: string; category?: string; rotationDays?: number }) {
  return canonicalStoreSecret(key, plaintext, masterKey, input);
}
export async function listSecrets() {
  return canonicalListSecrets();
}
/** Canonical master-key resolution, so no surface picks its own env var again. */
export function secretsMasterKey(): string {
  return canonicalSecretsMasterKey();
}

// ---- ADR Repository (180) ----
export async function createAdr(creatorId: number, input: { title: string; context: string; decision: string; consequences?: string; tags?: string[] }) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('intelligence.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.architectureDecision.create({ data: withTenantId({ title: input.title, context: input.context, decision: input.decision, consequences: input.consequences, tags: input.tags ?? [], created_by: creatorId }) });
  });}
export async function listAdrs(status?: string) {
  return withTenantContext(resolveAdminReadContext(), (tx) =>
    tx.architectureDecision.findMany({ where: status ? { status } : {}, orderBy: { created_at: 'desc' } }),
  );
}
