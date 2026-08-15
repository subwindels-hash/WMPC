import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import { PrismaClient, Prisma } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { renderTemplate } from '../utils/email.js';
import { createError } from '../middleware/errorHandler.js';

const prisma = new PrismaClient(prismaClientOptions());

// ============================================================
// Session 6 — Email templates (Step 58)
// DB-backed templates rendered through the existing renderTemplate helper.
// ============================================================

export interface EmailTemplateSeed {
  name: string;
  subject: string;
  body: string;
  description?: string;
}

/** Built-in templates (seeded on first read). Pure (unit-tested shape). */
export function builtinTemplates(): EmailTemplateSeed[] {
  return [
    {
      name: 'order_confirmation',
      subject: 'Your WMPC order {{order_number}} is confirmed',
      body: 'Hi {{first_name}},\n\nYour order {{order_number}} for {{total}} is confirmed. We will notify you when it ships.\n\nThank you for shopping on WMPC.',
      description: 'Sent to a customer after a successful order.',
    },
    {
      name: 'password_reset',
      subject: 'Reset your WMPC password',
      body: 'Hi {{first_name}},\n\nUse this link to reset your password: {{reset_link}}\n\nIf you did not request this, ignore this email.',
      description: 'Password reset email.',
    },
    {
      name: 'payout_processed',
      subject: 'Your WMPC payout of {{amount}} was processed',
      body: 'Hi {{first_name}},\n\nA payout of {{amount}} has been processed to your account.',
      description: 'Vendor payout confirmation.',
    },
  ];
}

/**
 * Render a named template with variables. Pure-ish: reads DB for the template,
 * then applies the existing renderTemplate. Falls back to built-ins if a DB
 * row is missing so the feature works pre-seed.
 */
export async function renderNamedTemplate(name: string, vars: Record<string, string>) {
  const dbTpl = await prisma.emailTemplate.findUnique({ where: { name } });
  let subject: string;
  let body: string;
  if (dbTpl) {
    subject = dbTpl.subject;
    body = dbTpl.body;
  } else {
    const builtin = builtinTemplates().find((t) => t.name === name);
    if (!builtin) throw createError(404, 'TEMPLATE_NOT_FOUND', `Email template '${name}' not found`);
    subject = builtin.subject;
    body = builtin.body;
  }
  return {
    subject: renderTemplate(subject, vars),
    body: renderTemplate(body, vars),
  };
}

export async function listTemplates() {
  await ensureBuiltinTemplates();
  return prisma.emailTemplate.findMany({ orderBy: { name: 'asc' } });
}

export async function upsertTemplate(adminId: number, name: string, subject: string, body: string, description?: string) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('emailTemplate.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.emailTemplate.upsert({
    where: { name },
    update: { subject, body, description, updated_by: adminId },
    create: { name, subject, body, description, updated_by: adminId },
  });
  });}

export async function ensureBuiltinTemplates(): Promise<void> {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('emailTemplate.service'), async (dbtx) => {
  const prisma = dbtx;

  const existing = await prisma.emailTemplate.findMany({ select: { name: true } });
  const have = new Set(existing.map((t) => t.name));
  const missing = builtinTemplates().filter((t) => !have.has(t.name));
  if (missing.length === 0) return;
  await prisma.emailTemplate.createMany({
    data: missing.map((t) => ({ name: t.name, subject: t.subject, body: t.body, description: t.description })) as Prisma.EmailTemplateCreateManyInput[],
  });
  });}
