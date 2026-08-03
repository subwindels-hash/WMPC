import { PrismaClient, Prisma } from '@prisma/client';
import crypto from 'crypto';
import { createError } from '../middleware/errorHandler.js';
const prisma = new PrismaClient();

// Session 19 — Scheduling (173), Forms (174), Secrets (175), ADR Repository (180).

// ---- Scheduling (173) ----
export async function createEvent(ownerId: number, input: { title: string; description?: string; eventType?: string; startTime: string; endTime: string; timezone?: string; attendees?: Array<Record<string, unknown>> }) {
  const start = new Date(input.startTime), end = new Date(input.endTime);
  if (end <= start) throw createError(400, 'INVALID_TIME', 'end must be after start');
  return prisma.calendarEvent.create({ data: { owner_id: ownerId, title: input.title, description: input.description, event_type: input.eventType ?? 'MEETING', start_time: start, end_time: end, timezone: input.timezone ?? 'Africa/Lagos', attendees: (input.attendees ?? []) as Prisma.InputJsonValue } });
}
export async function listEvents(ownerId: number, from?: Date, to?: Date) {
  return prisma.calendarEvent.findMany({ where: { owner_id: ownerId, ...(from || to ? { start_time: { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) } } : {}) }, orderBy: { start_time: 'asc' }, take: 100 });
}
/** Check for scheduling conflicts (overlap). Pure (unit-tested). */
export function hasConflict(a: { start: Date; end: Date }, b: { start: Date; end: Date }): boolean {
  return a.start < b.end && b.start < a.end;
}

// ---- Forms Builder (174) ----
export async function createForm(input: { name: string; slug?: string; description?: string; fields?: Array<Record<string, unknown>> }) {
  const slug = input.slug || input.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
  return prisma.dynamicForm.create({ data: { name: input.name, slug, description: input.description, fields: (input.fields ?? []) as Prisma.InputJsonValue } });
}
export async function listForms() { return prisma.dynamicForm.findMany({ where: { is_active: true }, orderBy: { name: 'asc' } }); }
export async function submitForm(formId: number, userId: number | null, data: Record<string, unknown>) {
  return prisma.formSubmission.create({ data: { form_id: formId, user_id: userId, data: data as Prisma.InputJsonValue } });
}
/** Validate submission data against required fields. Pure (unit-tested). */
export function validateSubmission(fields: Array<{ name: string; required?: boolean }>, data: Record<string, unknown>): { ok: boolean; missing: string[] } {
  const missing = fields.filter(f => f.required && (data[f.name] === undefined || data[f.name] === null || data[f.name] === '')).map(f => f.name);
  return { ok: missing.length === 0, missing };
}

// ---- Secrets Management (175) ----
/** Simple AES-256-GCM encryption (in prod, this delegates to KMS/HSM). */
export function encryptSecret(plaintext: string, masterKey: string): string {
  const iv = crypto.randomBytes(12);
  const key = crypto.createHash('sha256').update(masterKey).digest();
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, encrypted]).toString('base64');
}
export function decryptSecret(encrypted: string, masterKey: string): string {
  const buf = Buffer.from(encrypted, 'base64');
  const iv = buf.subarray(0, 12), tag = buf.subarray(12, 28), data = buf.subarray(28);
  const key = crypto.createHash('sha256').update(masterKey).digest();
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
}
export async function storeSecret(key: string, plaintext: string, masterKey: string, input?: { description?: string; category?: string; rotationDays?: number }) {
  return prisma.secretEntry.create({ data: { key, encrypted_value: encryptSecret(plaintext, masterKey), description: input?.description, category: input?.category ?? 'general', rotation_days: input?.rotationDays } });
}
export async function listSecrets() { return prisma.secretEntry.findMany({ select: { id: true, key: true, description: true, category: true, rotation_days: true, last_rotated: true, is_active: true }, orderBy: { key: 'asc' } }); }

// ---- ADR Repository (180) ----
export async function createAdr(creatorId: number, input: { title: string; context: string; decision: string; consequences?: string; tags?: string[] }) {
  return prisma.architectureDecision.create({ data: { title: input.title, context: input.context, decision: input.decision, consequences: input.consequences, tags: input.tags ?? [], created_by: creatorId } });
}
export async function listAdrs(status?: string) { return prisma.architectureDecision.findMany({ where: status ? { status } : {}, orderBy: { created_at: 'desc' } }); }
