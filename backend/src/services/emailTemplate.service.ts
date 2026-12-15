import { withTenantContext, type RequestContext } from '../config/database.js';
import { Prisma } from '@prisma/client';
import { renderTemplate } from '../utils/email.js';
import { createError } from '../middleware/errorHandler.js';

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
      name: 'email_verification',
      subject: 'Verify your WMPC email address',
      body: 'Hi {{first_name}},\n\nPlease verify your email address to unlock your WMPC dashboard: {{verify_link}}\n\nThis secure link expires in 24 hours. Your account is scheduled for deletion if your email remains unverified five days after registration. If the link expires, sign in and request a new one. If you did not create this account, ignore this email.',
      description: 'Mandatory address verification for newly registered accounts; access to dashboards requires verification.',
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
  // Same platform context as the console: the definition is shared by every
  // tenant, and a tenant-scoped read would find nothing (and would break the
  // moment FORCE ROW LEVEL SECURITY is enabled on this table).
  const dbTpl = await withTenantContext(emailTemplatePlatformContext(), async (dbtx) =>
    dbtx.emailTemplate.findUnique({ where: { name } }),
  );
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

/**
 * Context for email-template reads and writes.
 *
 * These rows are platform-wide: `name` is globally unique and `tenant_id` is
 * NULL on every row, so a template is one shared definition rather than
 * per-tenant copy. A tenant-scoped context therefore cannot see them (the
 * policy's USING clause matches `tenant_id = app.tenant_id` or super-admin),
 * and cannot insert them either — which is why listing the console threw
 * "new row violates row-level security policy for table email_templates".
 *
 * Platform-owned surfaces are read under the same super-admin service context
 * as gift-card platform templates (module 27), so the policy admits them on
 * purpose rather than by bypassing RLS on the base connection.
 */
export function emailTemplatePlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'emailTemplate.platform',
    requestId: undefined,
  };
}

export async function listTemplates() {
  await ensureBuiltinTemplates();
  return withTenantContext(emailTemplatePlatformContext(), async (dbtx) =>
    dbtx.emailTemplate.findMany({ orderBy: { name: 'asc' } }),
  );
}

export async function upsertTemplate(adminId: number, name: string, subject: string, body: string, description?: string) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(emailTemplatePlatformContext(), async (dbtx) => {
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
  return withTenantContext(emailTemplatePlatformContext(), async (dbtx) => {
  const prisma = dbtx;

  const existing = await prisma.emailTemplate.findMany({ select: { name: true } });
  const have = new Set(existing.map((t) => t.name));
  const missing = builtinTemplates().filter((t) => !have.has(t.name));
  if (missing.length === 0) return;
  await prisma.emailTemplate.createMany({
    data: missing.map((t) => ({ name: t.name, subject: t.subject, body: t.body, description: t.description })) as Prisma.EmailTemplateCreateManyInput[],
  });
  });}
