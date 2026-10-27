import { PrismaClient, Prisma } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { createError } from '../middleware/errorHandler.js';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import { createAuditLog } from './auditLog.service.js';
import { assertCan, resolveTargetVendor, type BuilderActor } from './builder/permissions.js';
import { builderPublicContext } from './visualBuilder.service.js';
import {
  assertMediaUpload, assignVariant, normalizeMediaFolder, sanitizeFormFields,
  sanitizeMediaFilename, validateVariants, variantPerformance,
  type ExperimentVariant, type FormFieldDefinition,
} from './builder/phase2.js';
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
  return withTenantContext(getServiceContext('builderStudio.service'), async (dbtx) => {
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
  return withTenantContext(getServiceContext('builderStudio.service'), async (dbtx) => {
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

  return withTenantContext(getServiceContext('builderStudio.service'), async (dbtx) => {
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
  const row = await withTenantContext(getServiceContext('builderStudio.service'), async (dbtx) =>
    dbtx.builderMediaAsset.findUnique({ where: { id } })
  );
  if (!row) throw createError(404, 'MEDIA_NOT_FOUND', 'Asset not found');
  assertCan(actor, 'edit', { vendorId: row.vendor_id });
  return row;
}

export async function updateMedia(actor: BuilderActor, id: number, input: { alt?: string; folder?: string }) {
  await ownedMedia(actor, id);
  return withTenantContext(getServiceContext('builderStudio.service'), async (dbtx) => {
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
  await ownedMedia(actor, id);
  return withTenantContext(getServiceContext('builderStudio.service'), async (dbtx) => {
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

export async function listForms(actor: BuilderActor) {
  assertCan(actor, 'view', null);
  return withTenantContext(getServiceContext('builderStudio.service'), async (dbtx) => {
    const rows = await dbtx.dynamicForm.findMany({ orderBy: { name: 'asc' }, take: 200 });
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
 * form that would render broken.
 */
export async function saveForm(actor: BuilderActor, input: { id?: number; name: string; slug?: string; description?: string; fields: unknown; isActive?: boolean }): Promise<FormView> {
  // Forms are not store-scoped documents, so the check is "may this actor
  // author builder content at all" — the `create` capability — rather than
  // ownership of a document that does not exist.
  assertCan(actor, 'create', null);
  const fields = sanitizeFormFields(input.fields);
  const slug = (input.slug ?? input.name).toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '').slice(0, 80)
    || `form-${Date.now().toString(36)}`;

  return withTenantContext(getServiceContext('builderStudio.service'), async (dbtx) => {
    const data = {
      name: input.name.trim().slice(0, 160),
      slug,
      description: input.description?.slice(0, 500) ?? null,
      fields: fields as unknown as Prisma.InputJsonValue,
      is_active: input.isActive ?? true,
    };
    const saved = input.id
      ? await dbtx.dynamicForm.update({ where: { id: input.id }, data })
      : await dbtx.dynamicForm.create({ data: withTenantId(data) as never });
    await createAuditLog({
      userId: actor.userId, role: actor.role,
      actionType: input.id ? 'builder_form_updated' : 'builder_form_created',
      entityType: 'dynamic_forms', entityId: saved.id, metadata: { slug, fields: fields.length },
    }).catch(() => undefined);
    return {
      id: saved.id, name: saved.name, slug: saved.slug, description: saved.description,
      fields, isActive: saved.is_active,
    };
  });
}

export async function formSubmissions(actor: BuilderActor, formId: number) {
  assertCan(actor, 'view', null);
  return withTenantContext(getServiceContext('builderStudio.service'), async (dbtx) => {
    const rows = await dbtx.formSubmission.findMany({
      where: { form_id: formId }, orderBy: { created_at: 'desc' }, take: 200,
    });
    return rows.map((row) => ({ id: row.id, data: row.data, createdAt: row.created_at }));
  });
}

// ---- Document A/B testing (§26) -------------------------------------------

export interface ExperimentView {
  id: number; documentId: number; name: string; goal: string; status: string;
  startedAt: Date | null; endedAt: Date | null;
  variants: Array<{ id: number; key: string; documentId: number; weight: number } & ReturnType<typeof variantPerformance>>;
}

export async function listExperiments(actor: BuilderActor, documentId?: number): Promise<ExperimentView[]> {
  return withTenantContext(getServiceContext('builderStudio.service'), async (dbtx) => {
    const isAdmin = ['ADMIN', 'SUPER_ADMIN', 'DEVELOPER'].includes(actor.role);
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
  const document = await withTenantContext(getServiceContext('builderStudio.service'), async (dbtx) =>
    dbtx.builderDocument.findUnique({ where: { id: input.documentId }, select: { id: true, vendor_id: true } })
  );
  if (!document) throw createError(404, 'DOCUMENT_NOT_FOUND', 'Document not found');
  assertCan(actor, 'publish', { vendorId: document.vendor_id });
  const variants = validateVariants(input.variants);

  return withTenantContext(getServiceContext('builderStudio.service'), async (dbtx) => {
    // Every variant must belong to the same store as the experiment — an
    // experiment cannot quietly serve another merchant's page.
    //
    // Two variants pointing at the SAME document is a different mistake: the
    // `in` query returns one row for it, so the old length comparison reported
    // the misleading "belonging to this store" error and made an experiment
    // impossible to create from a picker that defaults both variants to the
    // open document. Compare DISTINCT ids and say what is actually wrong.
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
    for (const variant of variants) {
      await dbtx.builderExperimentVariant.create({
        data: withTenantId({
          experiment_id: experiment.id, key: variant.key, document_id: variant.documentId, weight: variant.weight,
        }) as never,
      });
    }
    await createAuditLog({
      userId: actor.userId, role: actor.role, actionType: 'builder_experiment_created',
      entityType: 'builder_experiments', entityId: experiment.id, metadata: { documentId: input.documentId, variants: variants.length },
    }).catch(() => undefined);
    const [view] = await listExperiments(actor, input.documentId);
    return view;
  });
}

export async function setExperimentStatus(actor: BuilderActor, experimentId: number, status: 'RUNNING' | 'PAUSED' | 'COMPLETED') {
  return withTenantContext(getServiceContext('builderStudio.service'), async (dbtx) => {
    const experiment = await dbtx.builderExperiment.findUnique({ where: { id: experimentId } });
    if (!experiment) throw createError(404, 'EXPERIMENT_NOT_FOUND', 'Experiment not found');
    assertCan(actor, 'publish', { vendorId: experiment.vendor_id });
    if (experiment.status === 'COMPLETED') throw createError(409, 'EXPERIMENT_COMPLETED', 'This experiment has already finished');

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
  const experiment = await withTenantContext(builderPublicContext(), async (dbtx) =>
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
  withTenantContext(getServiceContext('builderStudio.service'), async (dbtx) => {
    await dbtx.builderExperimentVariant.updateMany({
      where: { experiment_id: experiment.id, key: chosen.key },
      data: { impressions: { increment: 1 } },
    });
  }).catch(() => undefined);

  return { documentId: chosen.documentId, experimentId: experiment.id, variantKey: chosen.key };
}

/** Record a goal completion for the variant this visitor was assigned. */
export async function recordConversion(experimentId: number, visitorId: string) {
  const experiment = await withTenantContext(builderPublicContext(), async (dbtx) =>
    dbtx.builderExperiment.findFirst({ where: { id: experimentId, status: 'RUNNING' }, include: { variants: true } })
  );
  if (!experiment) return { recorded: false };
  const chosen = assignVariant(visitorId, experiment.variants.map((variant) => ({
    key: variant.key, documentId: variant.document_id, weight: variant.weight,
  })));
  if (!chosen) return { recorded: false };
  await withTenantContext(getServiceContext('builderStudio.service'), async (dbtx) => {
    await dbtx.builderExperimentVariant.updateMany({
      where: { experiment_id: experimentId, key: chosen.key },
      data: { conversions: { increment: 1 } },
    });
  });
  return { recorded: true, variantKey: chosen.key };
}
