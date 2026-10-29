import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import { resolveAdminReadContext } from './admin.service.js';
import { createError } from '../middleware/errorHandler.js';

const prisma = new PrismaClient(prismaClientOptions());

// ============================================================
// Session 19 Step 174 — Forms & Workflow Builder
// Drag-drop form builder, dynamic/conditional forms, file uploads,
// e-signatures, approval workflows, multi-step forms, validation rules,
// templates, AI form generation, workflow integration. Reuses Workflow
// Engine Step 139 for approval chains + DynamicForm/FormSubmission placeholders.
// ============================================================

export const FIELD_TYPES = ['text','textarea','number','email','phone','select','radio','checkbox','date','file','signature','hidden'] as const;

export function validateSubmission(fields: Array<{ name: string; required?: boolean }>, data: Record<string, unknown>): { ok: boolean; missing: string[] } {
  const missing = fields.filter(f => f.required && (data[f.name] === undefined || data[f.name] === null || data[f.name] === '')).map(f => f.name);
  return { ok: missing.length === 0, missing };
}

export function evaluateConditional(fieldValue: unknown, op: string, expected: unknown): boolean {
  switch (op) {
    case 'equals': return fieldValue === expected;
    case 'not_equals': return fieldValue !== expected;
    case 'contains': return typeof fieldValue === 'string' && typeof expected === 'string' && fieldValue.includes(expected);
    case 'empty': return fieldValue === undefined || fieldValue === null || fieldValue === '';
    case 'not_empty': return fieldValue !== undefined && fieldValue !== null && fieldValue !== '';
    default: return false;
  }
}

export function validateFieldValue(field: { name: string; type: string; required?: boolean; validation?: Record<string, unknown> }, value: unknown): { ok: boolean; error?: string } {
  if (field.required && (value === undefined || value === null || value === '')) return { ok: false, error: `${field.name} is required` };
  if (value === undefined || value === null || value === '') return { ok: true };
  const v = field.validation ?? {};
  if (field.type === 'number' || field.type === 'email' || field.type === 'phone') {
    if (field.type === 'number' && typeof value !== 'number' && isNaN(Number(value))) return { ok: false, error: `${field.name} must be a number` };
    if (field.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value))) return { ok: false, error: `${field.name} must be a valid email` };
    if (field.type === 'phone' && !/^\+?[0-9\s-]{7,15}$/.test(String(value))) return { ok: false, error: `${field.name} must be a valid phone` };
  }
  if (typeof v.minLength === 'number' && String(value).length < v.minLength) return { ok: false, error: `${field.name} too short (min ${v.minLength})` };
  if (typeof v.maxLength === 'number' && String(value).length > v.maxLength) return { ok: false, error: `${field.name} too long (max ${v.maxLength})` };
  if (typeof v.pattern === 'string' && !new RegExp(v.pattern).test(String(value))) return { ok: false, error: `${field.name} fails pattern` };
  return { ok: true };
}

export function multiStepProgress(steps: number, current: number): { pct: number; next: number; isLast: boolean } {
  const safe = Math.max(1, steps);
  const pct = Math.min(100, Math.round((current / safe) * 100));
  return { pct, next: current + 1, isLast: current >= steps };
}

export function aiGenerateForm(prompt: string): Array<{ name: string; type: string; label: string; required: boolean }> {
  const p = prompt.toLowerCase();
  const fields: Array<{ name: string; type: string; label: string; required: boolean }> = [{ name: 'full_name', type: 'text', label: 'Full Name', required: true }];
  if (p.includes('email')) fields.push({ name: 'email', type: 'email', label: 'Email', required: true });
  if (p.includes('phone')) fields.push({ name: 'phone', type: 'phone', label: 'Phone', required: false });
  if (p.includes('feedback') || p.includes('comment') || p.includes('reason')) fields.push({ name: 'comments', type: 'textarea', label: 'Comments', required: false });
  if (p.includes('date') || p.includes('schedule')) fields.push({ name: 'preferred_date', type: 'date', label: 'Preferred Date', required: false });
  if (p.includes('rating') || p.includes('score')) fields.push({ name: 'rating', type: 'number', label: 'Rating (1-5)', required: true });
  return fields;
}

// ---- Prisma wrappers ----

export async function createTemplate(name: string, slug: string, category: string, fields: Array<Record<string, unknown>>, createdBy?: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('formsBuilder.service'), async (dbtx) => {
  const prisma = dbtx;

  if (!slug.match(/^[a-z0-9-]+$/)) throw createError(400, 'INVALID_SLUG', 'slug must be kebab-case');
  return prisma.formTemplate.create({ data: withTenantId({ name, slug, category, fields: fields as any, version: 1, created_by: createdBy }) });
  });}

export async function listTemplates(category?: string) {
  return withTenantContext(resolveAdminReadContext(), (tx) => tx.formTemplate.findMany({ where: category ? { category, is_active: true } : { is_active: true }, orderBy: { name: 'asc' } }));
}

export async function createFormFromTemplate(templateId: number, name: string, slug: string) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('formsBuilder.service'), async (dbtx) => {
  const prisma = dbtx;

  const template = await prisma.formTemplate.findUnique({ where: { id: templateId } });
  if (!template) throw createError(404, 'NOT_FOUND', 'Template not found');
  return prisma.dynamicForm.create({ data: withTenantId({ name, slug, description: `From template ${template.name}`, fields: template.fields as any }) });
  });}
