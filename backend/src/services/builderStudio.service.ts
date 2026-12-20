import { PrismaClient, Prisma } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { createError } from '../middleware/errorHandler.js';
import { withTenantId, withTenantContext, withFreshTenantContext } from '../config/database.js';
import { createAuditLog } from './auditLog.service.js';
import { assertCan, resolveTargetVendor, type BuilderActor } from './builder/permissions.js';
import { builderActorContext, builderPublicContext } from './visualBuilder.service.js';
import {
  assertMediaUpload, assignVariant, normalizeMediaFolder, sanitizeFormFields,
  sanitizeMediaFilename, validateVariants, variantPerformance,
  type ExperimentVariant, type FormFieldDefinition,
} from './builder/phase2.js';
import { trackEvent } from './analytics.service.js';
import {
  PROMOTIONAL_MEDIA_FOLDER, validatePromotionalMediaUpload,
} from '../utils/promotionalMedia.js';

const prisma = new PrismaClient(prismaClientOptions());

// ============================================================
// Builder Studio (2026-08-19) — media library, visual form designer and
// document A/B testing.
//
// Split out of visualBuilder.service.ts because these are AUTHORING concerns
// with their own tables and lifecycles; the render path stays in the builder
// service. Both share builder/permissions.ts, so the store-isolation rules
// are defined exactly once.
// ============================================================

// ---- Media library (§38) --------------------------------------------------

export interface MediaAssetView {
  id: number; url: string; filename: string; mimeType: string; sizeBytes: number;
  width: number | null; height: number | null; alt: string | null; folder: string;
  vendorId: number | null; createdAt: Date;
}

function mediaView(row: {
  id: number; url: string; filename: string; mime_type: string; size_bytes: number;
  width: number | null; height: number | null; alt: string | null; folder: string;
  vendor_id: number | null; created_at: Date;
}): MediaAssetView {
  return {
    id: row.id, url: row.url, filename: row.filename, mimeType: row.mime_type,
    sizeBytes: row.size_bytes, width: row.width, height: row.height, alt: row.alt,
    folder: row.folder, vendorId: row.vendor_id, createdAt: row.created_at,
  };
}

export async function listMedia(actor: BuilderActor, opts: { folder?: string; search?: string; take?: number } = {}) {
  assertCan(actor, 'view', null);
  return withFreshTenantContext(builderPublicContext(), async (dbtx) => {
    const isAdmin = ['ADMIN', 'SUPER_ADMIN', 'DEVELOPER'].includes(actor.role);
    const rows = await dbtx.builderMediaAsset.findMany({
      where: {
        // A merchant sees their own library plus the marketplace-wide assets.
        ...(isAdmin ? {} : { OR: [{ vendor_id: { in: actor.vendorIds } }, { vendor_id: null }] }),
        ...(opts.folder ? { folder: normalizeMediaFolder(opts.folder) } : {}),
        ...(opts.search ? { filename: { contains: opts.search, mode: 'insensitive' as const } } : {}),
      },
      orderBy: { created_at: 'desc' },
      take: Math.min(Math.max(1, opts.take ?? 100), 300),
    });
    return rows.map(mediaView);
  });
}

export async function listMediaFolders(actor: BuilderActor) {
  assertCan(actor, 'view', null);
  return withFreshTenantContext(builderPublicContext(), async (dbtx) => {
    const isAdmin = ['ADMIN', 'SUPER_ADMIN', 'DEVELOPER'].includes(actor.role);
    const rows = await dbtx.builderMediaAsset.groupBy({
      by: ['folder'],
      where: isAdmin ? {} : { OR: [{ vendor_id: { in: actor.vendorIds } }, { vendor_id: null }] },
      _count: true,
    });
    return rows.map((row) => ({ folder: row.folder, count: row._count })).sort((a, b) => a.folder.localeCompare(b.folder));
  });
}

export interface UploadedFile {
  filename: string; originalname: string; mimetype: string; size: number;
}

/**
 * Register an upload that multer has already written to disk. The file type
 * and size are re-checked here (the middleware's filter is broader — it also
 * serves chat attachments), and the stored URL is built from the generated
 * disk name, never from the client's filename.
 */
export async function registerMedia(actor: BuilderActor, file: UploadedFile, input: { alt?: string; folder?: string; vendorId?: number | null }) {
  const folder = normalizeMediaFolder(input.folder);
  // The homepage carousel is a narrower surface than the general builder
  // media library: no SVG, PDF or arbitrary audio, and no MIME/extension
  // mismatch. This check happens server-side even though the admin form
  // also sets an `accept` attribute.
  if (folder === PROMOTIONAL_MEDIA_FOLDER) {
    try {
      validatePromotionalMediaUpload(file);
    } catch (error) {
      throw createError(415, 'UNSUPPORTED_PROMOTIONAL_MEDIA', (error as Error).message);
    }
  } else {
    assertMediaUpload(file);
  }
  const vendorId = resolveTargetVendor(actor, input.vendorId);
  assertCan(actor, 'edit', { vendorId });

  return withTenantContext(builderActorContext(actor, vendorId), async (dbtx) => {
    const saved = await dbtx.builderMediaAsset.create({
      data: withTenantId({
        vendor_id: vendorId,
        url: `/uploads/${file.filename}`,
        filename: sanitizeMediaFilename(file.originalname),
        mime_type: file.mimetype,
        size_bytes: Math.max(0, Math.trunc(file.size)),
        alt: input.alt?.slice(0, 300) ?? null,
        folder,
        uploaded_by: actor.userId,
      }) as never,
    });
    await createAuditLog({
      userId: actor.userId, role: actor.role, actionType: 'builder_media_uploaded',
      entityType: 'builder_media_assets', entityId: saved.id,
      metadata: { filename: saved.filename, bytes: saved.size_bytes, vendorId },
    }).catch(() => undefined);
    return mediaView(saved);
  });
}

async function ownedMedia(actor: BuilderActor, id: number) {
  const row = await withFreshTenantContext(builderPublicContext(), async (dbtx) =>
    dbtx.builderMediaAsset.findUnique({ where: { id } })
  );
  if (!row) throw createError(404, 'MEDIA_NOT_FOUND', 'Asset not found');
  assertCan(actor, 'edit', { vendorId: row.vendor_id });
  return row;
}

export async function updateMedia(actor: BuilderActor, id: number, input: { alt?: string; folder?: string }) {
  const row = await ownedMedia(actor, id);
  return withTenantContext(builderActorContext(actor, row.vendor_id, row.tenant_id), async (dbtx) => {
    const saved = await dbtx.builderMediaAsset.update({
      where: { id },
      data: {
        ...(input.alt !== undefined ? { alt: input.alt.slice(0, 300) } : {}),
        ...(input.folder !== undefined ? { folder: normalizeMediaFolder(input.folder) } : {}),
      },
    });
    return mediaView(saved);
  });
}

export async function deleteMedia(actor: BuilderActor, id: number) {
  const row = await ownedMedia(actor, id);
  return withTenantContext(builderActorContext(actor, row.vendor_id, row.tenant_id), async (dbtx) => {
    // The row is removed from the library; the file itself is left on disk so
    // any published page still referencing it does not break retroactively.
    await dbtx.builderMediaAsset.delete({ where: { id } });
    await createAuditLog({
      userId: actor.userId, role: actor.role, actionType: 'builder_media_deleted',
      entityType: 'builder_media_assets', entityId: id, metadata: {},
    }).catch(() => undefined);
    return { id, deleted: true };
  });
}

// ---- Visual form designer (§12, §13) --------------------------------------

export interface FormView {
  id: number; name: string; slug: string; description: string | null;
  fields: FormFieldDefinition[]; isActive: boolean; submissions?: number;
}

function isPlatformAdmin(actor: BuilderActor): boolean {
  return ['ADMIN', 'SUPER_ADMIN', 'DEVELOPER'].includes(actor.role);
}

function vendorFormPrefix(vendorId: number): string {
  return `store-${vendorId}-`;
}

export async function listForms(actor: BuilderActor) {
  assertCan(actor, 'view', null);
  return withFreshTenantContext(builderPublicContext(), async (dbtx) => {
    const isAdmin = isPlatformAdmin(actor);
    const vendorPrefixes = actor.vendorIds.map(vendorFormPrefix);
    const where: Prisma.DynamicFormWhereInput = isAdmin
      ? {}
      : vendorPrefixes.length > 0
        ? { OR: vendorPrefixes.map((prefix) => ({ slug: { startsWith: prefix } })) }
        : { id: -1 };
    const rows = await dbtx.dynamicForm.findMany({ where, orderBy: { name: 'asc' }, take: 200 });
    return rows.map((row) => ({
      id: row.id, name: row.name, slug: row.slug, description: row.description,
      fields: (row.fields ?? []) as unknown as FormFieldDefinition[], isActive: row.is_active,
    }));
  });
}

/**
 * Create or update a visually designed form. Field definitions run through
 * `sanitizeFormFields`, so a choice field always has choices and a conditional
 * rule can only reference a field that exists — the designer cannot save a
 * form that would render broken. Vendor forms are isolated via `store-{id}-`
 * slug namespacing so one merchant can never overwrite or read another's form.
 */
export async function saveForm(actor: BuilderActor, input: { id?: number; name: string; slug?: string; description?: string; fields: unknown; isActive?: boolean; vendorId?: number | null }): Promise<FormView> {
  const vendorId = resolveTargetVendor(actor, input.vendorId);
  assertCan(actor, 'create', { vendorId });
  const existing = input.id
    ? await withFreshTenantContext(builderPublicContext(), (dbtx) => dbtx.dynamicForm.findUnique({ where: { id: input.id } }))
    : null;
  if (input.id && !existing) {
    throw createError(404, 'FORM_NOT_FOUND', 'Form not found');
  }
  if (existing && !isPlatformAdmin(actor)) {
    const allowedPrefixes = actor.vendorIds.map(vendorFormPrefix);
    if (!allowedPrefixes.some((prefix) => existing.slug.startsWith(prefix))) {
      throw createError(403, 'BUILDER_FORBIDDEN', 'You do not have permission to edit this form');
    }
  }

  const fields = sanitizeFormFields(input.fields);
  const rawSlug = (input.slug ?? input.name).toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '').slice(0, 64)
    || `form-${Date.now().toString(36)}`;
  const prefix = vendorId ? vendorFormPrefix(vendorId) : '';
  const strippedSlug = prefix && rawSlug.startsWith(prefix) ? rawSlug.slice(prefix.length) : rawSlug;
  const slug = prefix ? `${prefix}${strippedSlug || 'contact'}`.slice(0, 96) : rawSlug;

  return withTenantContext(builderActorContext(actor, vendorId, existing ? existing.tenant_id : undefined), async (dbtx) => {
    const data = {
      name: input.name.trim().slice(0, 160),
      slug: existing ? existing.slug : slug,
      description: input.description?.slice(0, 500) ?? null,
      fields: fields as unknown as Prisma.InputJsonValue,
      is_active: input.isActive ?? true,
    };
    const saved = existing
      ? await dbtx.dynamicForm.update({ where: { id: existing.id }, data })
      : await dbtx.dynamicForm.create({ data: withTenantId(data) as never });
    await createAuditLog({
      userId: actor.userId, role: actor.role,
      actionType: existing ? 'builder_form_updated' : 'builder_form_created',
      entityType: 'dynamic_forms', entityId: saved.id, metadata: { slug: saved.slug, fields: fields.length },
    }).catch(() => undefined);
    return {
      id: saved.id, name: saved.name, slug: saved.slug, description: saved.description,
      fields, isActive: saved.is_active,
    };
  });
}

export async function formSubmissions(actor: BuilderActor, formId: number) {
  assertCan(actor, 'view', null);
  const form = await withFreshTenantContext(builderPublicContext(), (dbtx) =>
    dbtx.dynamicForm.findUnique({ where: { id: formId } })
  );
  if (!form) throw createError(404, 'FORM_NOT_FOUND', 'Form not found');
  if (!isPlatformAdmin(actor)) {
    const allowedPrefixes = actor.vendorIds.map(vendorFormPrefix);
    if (!allowedPrefixes.some((prefix) => form.slug.startsWith(prefix))) {
      throw createError(403, 'BUILDER_FORBIDDEN', 'You do not have permission to view submissions for this form');
    }
  }
  return withFreshTenantContext(builderPublicContext(), async (dbtx) => {
    const rows = await dbtx.formSubmission.findMany({
      where: { form_id: formId }, orderBy: { created_at: 'desc' }, take: 200,
    });
    return rows.map((row) => ({ id: row.id, data: row.data, createdAt: row.created_at }));
  });
}

/**
 * Public storefront form submission: validates required fields against the
 * form's field definitions and stores sanitized submission data under the
 * form's tenant attribution.
 */
export async function submitPublicForm(formId: number, rawData: Record<string, unknown>, userId?: number | null) {
  const form = await withFreshTenantContext(builderPublicContext(), (dbtx) =>
    dbtx.dynamicForm.findFirst({ where: { id: formId, is_active: true } })
  );
  if (!form) throw createError(404, 'FORM_NOT_FOUND', 'This form is not available');

  const fields = sanitizeFormFields(form.fields);
  const sanitized: Record<string, string | number | boolean> = {};
  for (const field of fields) {
    const val = rawData[field.name];
    if (field.required && (val === undefined || val === null || String(val).trim() === '')) {
      throw createError(400, 'FORM_FIELD_REQUIRED', `"${field.label}" is required`);
    }
    if (val === undefined || val === null) continue;
    if (field.type === 'email' && String(val).trim() !== '' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(val).trim())) {
      throw createError(400, 'INVALID_EMAIL', `"${field.label}" must be a valid email address`);
    }
    if (typeof val === 'boolean') sanitized[field.name] = val;
    else if (typeof val === 'number' && Number.isFinite(val)) sanitized[field.name] = val;
    else {
      const text = String(val);
      let cleaned = '';
      for (let i = 0; i < text.length && cleaned.length < 4000; i++) {
        const code = text.charCodeAt(i);
        if ((code >= 0x00 && code <= 0x08) || code === 0x0B || code === 0x0C || (code >= 0x0E && code <= 0x1F)) continue;
        cleaned += text[i];
      }
      sanitized[field.name] = cleaned;
    }
  }

  return withFreshTenantContext(
    {
      tenantId: form.tenant_id,
      userId: userId ?? null,
      platformRole: 'SUPER_ADMIN',
      tenantRole: null,
      serviceIdentity: 'builderStudio.publicForm',
    },
    async (dbtx) => {
      const created = await dbtx.formSubmission.create({
        data: {
          tenant_id: form.tenant_id,
          form_id: form.id,
          user_id: userId ?? null,
          data: sanitized as Prisma.InputJsonValue,
        },
        select: { id: true, created_at: true },
      });
      return { id: created.id, submitted: true, createdAt: created.created_at };
    }
  );
}

/**
 * Public storefront newsletter opt-in for the builder's `newsletter` widget.
 */
export async function subscribePublicNewsletter(input: { email: string; vendorId?: number | null }) {
  const email = String(input.email ?? '').trim().toLowerCase();
  if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw createError(400, 'INVALID_EMAIL', 'Please enter a valid email address');
  }
  const vendorTenant = input.vendorId
    ? await withFreshTenantContext(builderPublicContext(), async (dbtx) => {
      const profile = await dbtx.vendorProfile.findUnique({ where: { id: input.vendorId! }, select: { tenant_id: true } });
      return profile?.tenant_id ?? null;
    })
    : null;

  return withFreshTenantContext(
    {
      tenantId: vendorTenant,
      userId: null,
      platformRole: 'SUPER_ADMIN',
      tenantRole: null,
      serviceIdentity: 'builderStudio.newsletter',
    },
    async (dbtx) => {
      const existingUser = await dbtx.user.findUnique({ where: { email }, select: { id: true, tenant_id: true } });
      if (existingUser) {
        await dbtx.notificationPreference.upsert({
          where: { user_id_channel: { user_id: existingUser.id, channel: 'EMAIL' } },
          update: { email_enabled: true },
          create: {
            tenant_id: existingUser.tenant_id ?? vendorTenant,
            user_id: existingUser.id,
            channel: 'EMAIL',
            email_enabled: true,
            in_app_enabled: true,
            sms_enabled: false,
          },
        });
      }

      const slug = input.vendorId ? `store-${input.vendorId}-newsletter` : 'store-global-newsletter';
      let form = await dbtx.dynamicForm.findUnique({ where: { slug } });
      if (!form) {
        form = await dbtx.dynamicForm.create({
          data: {
            tenant_id: vendorTenant,
            name: 'Storefront Newsletter Subscribers',
            slug,
            description: 'Email subscribers collected via Store Builder newsletter widgets.',
            fields: [{ name: 'email', label: 'Email', type: 'email', required: true }] as unknown as Prisma.InputJsonValue,
            is_active: true,
          },
        });
      }

      const recent = await dbtx.formSubmission.findMany({
        where: { form_id: form.id },
        orderBy: { created_at: 'desc' },
        take: 200,
        select: { id: true, data: true },
      });
      const already = recent.some((r) => {
        const d = r.data as Record<string, unknown> | null;
        return typeof d?.email === 'string' && d.email.toLowerCase() === email;
      });
      if (!already) {
        await dbtx.formSubmission.create({
          data: {
            tenant_id: form.tenant_id ?? vendorTenant,
            form_id: form.id,
            user_id: existingUser?.id ?? null,
            data: { email, vendorId: input.vendorId ?? null, subscribedAt: new Date().toISOString() } as Prisma.InputJsonValue,
          },
        });
      }
      return { subscribed: true, email };
    }
  );
}

// ---- Document A/B testing (§26) -------------------------------------------

export interface ExperimentView {
  id: number; documentId: number; name: string; goal: string; status: string;
  startedAt: Date | null; endedAt: Date | null;
  variants: Array<{ id: number; key: string; documentId: number; weight: number } & ReturnType<typeof variantPerformance>>;
}

export async function listExperiments(actor: BuilderActor, documentId?: number): Promise<ExperimentView[]> {
  assertCan(actor, 'view', null);
  return withFreshTenantContext(builderPublicContext(), async (dbtx) => {
    const isAdmin = isPlatformAdmin(actor);
    const rows = await dbtx.builderExperiment.findMany({
      where: {
        ...(documentId ? { document_id: documentId } : {}),
        ...(isAdmin ? {} : { vendor_id: { in: actor.vendorIds } }),
      },
      include: { variants: { orderBy: { key: 'asc' } } },
      orderBy: { created_at: 'desc' },
      take: 100,
    });
    return rows.map((row) => ({
      id: row.id, documentId: row.document_id, name: row.name, goal: row.goal, status: row.status,
      startedAt: row.started_at, endedAt: row.ended_at,
      variants: row.variants.map((variant) => ({
        id: variant.id, key: variant.key, documentId: variant.document_id, weight: variant.weight,
        ...variantPerformance(variant),
      })),
    }));
  });
}

export async function createExperiment(actor: BuilderActor, input: {
  documentId: number; name: string; goal?: string; variants: Array<{ key?: string; documentId?: number; weight?: number }>;
}) {
  const document = await withFreshTenantContext(builderPublicContext(), async (dbtx) =>
    dbtx.builderDocument.findUnique({ where: { id: input.documentId }, select: { id: true, vendor_id: true, tenant_id: true } })
  );
  if (!document) throw createError(404, 'DOCUMENT_NOT_FOUND', 'Document not found');
  assertCan(actor, 'publish', { vendorId: document.vendor_id });
  const variants = validateVariants(input.variants);

  return withTenantContext(builderActorContext(actor, document.vendor_id, document.tenant_id), async (dbtx) => {
    const variantDocumentIds = [...new Set(variants.map((variant) => variant.documentId))];
    if (variantDocumentIds.length !== variants.length) {
      throw createError(400, 'DUPLICATE_VARIANT_DOCUMENT', 'Each variant must use a different document');
    }
    const variantDocs = await dbtx.builderDocument.findMany({
      where: { id: { in: variantDocumentIds } },
      select: { id: true, vendor_id: true },
    });
    if (variantDocs.length !== variantDocumentIds.length) {
      throw createError(400, 'INVALID_VARIANT_DOCUMENT', 'Every variant must be a document belonging to this store');
    }
    if (variantDocs.some((doc) => doc.vendor_id !== document.vendor_id)) {
      throw createError(400, 'INVALID_VARIANT_DOCUMENT', 'Every variant must be a document belonging to this store');
    }

    const experiment = await dbtx.builderExperiment.create({
      data: withTenantId({
        vendor_id: document.vendor_id,
        document_id: input.documentId,
        name: input.name.trim().slice(0, 160),
        goal: (input.goal ?? 'conversion').slice(0, 60),
        status: 'DRAFT',
        created_by: actor.userId,
      }) as never,
    });
    const createdVariants = [];
    for (const variant of variants) {
      const createdVariant = await dbtx.builderExperimentVariant.create({
        data: withTenantId({
          experiment_id: experiment.id, key: variant.key, document_id: variant.documentId, weight: variant.weight,
        }) as never,
      });
      createdVariants.push(createdVariant);
    }
    await createAuditLog({
      userId: actor.userId, role: actor.role, actionType: 'builder_experiment_created',
      entityType: 'builder_experiments', entityId: experiment.id, metadata: { documentId: input.documentId, variants: variants.length },
    }).catch(() => undefined);
    return {
      id: experiment.id,
      documentId: experiment.document_id,
      name: experiment.name,
      goal: experiment.goal,
      status: experiment.status,
      startedAt: experiment.started_at,
      endedAt: experiment.ended_at,
      variants: createdVariants.map((variant) => ({
        id: variant.id,
        key: variant.key,
        documentId: variant.document_id,
        weight: variant.weight,
        ...variantPerformance(variant),
      })),
    };
  });
}

export async function setExperimentStatus(actor: BuilderActor, experimentId: number, status: 'RUNNING' | 'PAUSED' | 'COMPLETED') {
  const experiment = await withFreshTenantContext(builderPublicContext(), (dbtx) =>
    dbtx.builderExperiment.findUnique({ where: { id: experimentId } })
  );
  if (!experiment) throw createError(404, 'EXPERIMENT_NOT_FOUND', 'Experiment not found');
  assertCan(actor, 'publish', { vendorId: experiment.vendor_id });
  if (experiment.status === 'COMPLETED') throw createError(409, 'EXPERIMENT_COMPLETED', 'This experiment has already finished');

  return withTenantContext(builderActorContext(actor, experiment.vendor_id, experiment.tenant_id), async (dbtx) => {
    const saved = await dbtx.builderExperiment.update({
      where: { id: experimentId },
      data: {
        status,
        ...(status === 'RUNNING' && !experiment.started_at ? { started_at: new Date() } : {}),
        ...(status === 'COMPLETED' ? { ended_at: new Date() } : {}),
      },
    });
    return { id: saved.id, status: saved.status, startedAt: saved.started_at, endedAt: saved.ended_at };
  });
}

/**
 * Which document a visitor should actually see. Returns the original document
 * when no experiment is running, so the storefront calls this unconditionally
 * and A/B testing is invisible until someone starts a test.
 */
export async function resolveExperimentDocument(documentId: number, visitorId: string): Promise<{
  documentId: number; experimentId: number | null; variantKey: string | null;
}> {
  const experiment = await withFreshTenantContext(builderPublicContext(), async (dbtx) =>
    dbtx.builderExperiment.findFirst({
      where: { document_id: documentId, status: 'RUNNING' },
      include: { variants: true },
      orderBy: { started_at: 'desc' },
    })
  );
  if (!experiment || experiment.variants.length === 0) {
    return { documentId, experimentId: null, variantKey: null };
  }
  const variants: ExperimentVariant[] = experiment.variants.map((variant) => ({
    key: variant.key, documentId: variant.document_id, weight: variant.weight,
  }));
  const chosen = assignVariant(visitorId, variants);
  if (!chosen) return { documentId, experimentId: experiment.id, variantKey: null };

  // Impressions are counted with an atomic increment — no read-modify-write.
  withFreshTenantContext(builderPublicContext(), async (dbtx) => {
    await dbtx.builderExperimentVariant.updateMany({
      where: { experiment_id: experiment.id, key: chosen.key },
      data: { impressions: { increment: 1 } },
    });
  }).catch(() => undefined);

  // B3 (2026-12-20): the counter above stays the experiment's source of truth;
  // this event also feeds the platform analytics module, which previously never
  // saw experiment traffic. Fire-and-forget — analytics latency must never
  // slow a storefront render.
  trackEvent({
    eventType: 'EXPERIMENT_IMPRESSION',
    entityType: 'builder_document',
    entityId: chosen.documentId,
    sessionId: visitorId,
    metadata: { experimentId: experiment.id, variantKey: chosen.key, documentId },
  }).catch(() => undefined);

  return { documentId: chosen.documentId, experimentId: experiment.id, variantKey: chosen.key };
}

/** Record a goal completion for the variant this visitor was assigned. */
export async function recordConversion(experimentId: number, visitorId: string) {
  const experiment = await withFreshTenantContext(builderPublicContext(), async (dbtx) =>
    dbtx.builderExperiment.findFirst({ where: { id: experimentId, status: 'RUNNING' }, include: { variants: true } })
  );
  if (!experiment) return { recorded: false };
  const chosen = assignVariant(visitorId, experiment.variants.map((variant) => ({
    key: variant.key, documentId: variant.document_id, weight: variant.weight,
  })));
  if (!chosen) return { recorded: false };
  await withFreshTenantContext(builderPublicContext(), async (dbtx) => {
    await dbtx.builderExperimentVariant.updateMany({
      where: { experiment_id: experimentId, key: chosen.key },
      data: { conversions: { increment: 1 } },
    });
    // B3 (2026-12-20): feed the platform analytics module alongside the
    // private experiment counter (same reasoning as the impression feed).
    await trackEvent({
      eventType: 'EXPERIMENT_CONVERSION',
      entityType: 'builder_document',
      entityId: chosen.documentId,
      sessionId: visitorId,
      metadata: { experimentId, variantKey: chosen.key, goal: experiment.goal },
    }).catch(() => undefined);
  });
  return { recorded: true, variantKey: chosen.key };
}
