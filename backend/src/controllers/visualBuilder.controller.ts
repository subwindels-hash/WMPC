import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';
import * as builder from '../services/visualBuilder.service.js';
import { BUILDER_DOCUMENT_KINDS, WIDGET_REGISTRY, WIDGET_GROUPS } from '../services/builder/schema.js';

// ============================================================
// Visual builder HTTP surface (/api/v1/builder).
//
// Every mutation resolves the ACTOR server-side (role + owned storefronts)
// and hands it to the service, which enforces the permission rules. The
// frontend's role checks are convenience only — authorization never depends
// on them (spec §31, §40).
// ============================================================

async function actor(req: Request) {
  if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
  // The JWT/request user carries `roleName`; reading a non-existent `role`
  // property silently made every caller a CUSTOMER, so an ADMIN or SUPER_ADMIN
  // was refused PAGE documents and merchant rules were applied to admins.
  const roleName = req.user.roleName ?? (req.user as { role?: string }).role ?? 'CUSTOMER';
  return builder.resolveActor(req.user.userId, String(roleName));
}

const idParam = z.coerce.number().int().positive();
const kindEnum = z.enum(BUILDER_DOCUMENT_KINDS);

const createSchema = z.object({
  kind: kindEnum.default('PAGE'),
  title: z.string().min(1).max(200),
  slug: z.string().max(160).optional(),
  vendorId: z.coerce.number().int().positive().nullable().optional(),
  templateId: z.coerce.number().int().positive().optional(),
  isTemplate: z.boolean().optional(),
  initialTree: z.unknown().optional(),
});

const saveSchema = z.object({
  tree: z.unknown().optional(),
  title: z.string().min(1).max(200).optional(),
  seo: z.record(z.string(), z.unknown()).optional(),
  settings: z.record(z.string(), z.unknown()).optional(),
  conditions: z.array(z.record(z.string(), z.unknown())).max(10).optional(),
  customCss: z.string().max(40_000).optional(),
  expectedRevision: z.coerce.number().int().min(0).optional(),
});

const componentSchema = z.object({
  id: z.coerce.number().int().positive().optional(),
  name: z.string().min(1).max(160),
  slug: z.string().max(160).optional(),
  tree: z.unknown().refine((value) => value !== undefined, 'tree is required'),
  category: z.string().max(60).optional(),
  vendorId: z.coerce.number().int().positive().nullable().optional(),
  isShared: z.boolean().optional(),
});

const themeSchema = z.object({
  vendorId: z.coerce.number().int().positive().nullable().optional(),
  name: z.string().max(80).optional(),
  colors: z.record(z.string(), z.unknown()).optional(),
  typography: z.record(z.string(), z.unknown()).optional(),
  breakpoints: z.record(z.string(), z.unknown()).optional(),
  customCss: z.string().max(40_000).optional(),
});

const renderSchema = z.object({
  kind: kindEnum.default('PAGE'),
  slug: z.string().max(160).optional(),
  vendorId: z.coerce.number().int().positive().nullable().optional(),
  store: z.string().max(160).optional(),
  productId: z.coerce.number().int().positive().optional(),
  categoryId: z.coerce.number().int().positive().optional(),
  device: z.enum(['desktop', 'tablet', 'mobile']).optional(),
  country: z.string().max(4).optional(),
  visitorId: z.string().max(120).optional(),
});

// ---- Editor metadata (public to authenticated builder users) ----

export async function widgetCatalog(_req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, {
      groups: WIDGET_GROUPS,
      widgets: Object.values(WIDGET_REGISTRY),
      kinds: BUILDER_DOCUMENT_KINDS,
    });
  } catch (error) { next(error); }
}

export async function vendorCatalog(req: Request, res: Response, next: NextFunction) {
  try {
    const vendorId = req.query.vendorId ? Number(req.query.vendorId) : undefined;
    successResponse(res, await builder.getBuilderCatalog(await actor(req), Number.isInteger(vendorId) && vendorId! > 0 ? vendorId : undefined));
  } catch (error) { next(error); }
}

// ---- Documents ----

export async function listDocuments(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await builder.listDocuments(await actor(req), {
      kind: typeof req.query.kind === 'string' ? req.query.kind.toUpperCase() : undefined,
      vendorId: req.query.vendorId ? Number(req.query.vendorId) : undefined,
      // Storefront-wide document search (B3): matches title, slug, SEO and tree text.
      q: typeof req.query.q === 'string' ? req.query.q : undefined,
      status: typeof req.query.status === 'string' ? req.query.status.toUpperCase() : undefined,
    }));
  } catch (error) { next(error); }
}

export async function getDocument(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await builder.getDocument(await actor(req), idParam.parse(req.params.id)));
  } catch (error) { next(error); }
}

export async function createDocument(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await builder.createDocument(await actor(req), createSchema.parse(req.body)), 201);
  } catch (error) { next(error); }
}

export async function saveDraft(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await builder.saveDraft(await actor(req), idParam.parse(req.params.id), saveSchema.parse(req.body)));
  } catch (error) { next(error); }
}

export async function validateDraft(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await builder.validateDraft(await actor(req), idParam.parse(req.params.id)));
  } catch (error) { next(error); }
}

export async function publishDocument(req: Request, res: Response, next: NextFunction) {
  try {
    const label = typeof req.body?.label === 'string' ? req.body.label : undefined;
    // B3 scheduled publishing: a future scheduledAt schedules the publish,
    // explicit null cancels a pending schedule, omission publishes now.
    const scheduledAt =
      req.body && 'scheduledAt' in req.body
        ? req.body.scheduledAt === null
          ? null
          : String(req.body.scheduledAt)
        : undefined;
    successResponse(res, await builder.publishDocument(await actor(req), idParam.parse(req.params.id), { label, scheduledAt }));
  } catch (error) { next(error); }
}

export async function unpublishDocument(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await builder.unpublishDocument(await actor(req), idParam.parse(req.params.id)));
  } catch (error) { next(error); }
}

export async function deleteDocument(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await builder.deleteDocument(await actor(req), idParam.parse(req.params.id)));
  } catch (error) { next(error); }
}

export async function listVersions(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await builder.listVersions(await actor(req), idParam.parse(req.params.id)));
  } catch (error) { next(error); }
}

export async function restoreVersion(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await builder.restoreVersion(await actor(req), idParam.parse(req.params.id), idParam.parse(req.params.versionId)));
  } catch (error) { next(error); }
}

// ---- Preview (author-only draft render) ----

export async function previewDocument(req: Request, res: Response, next: NextFunction) {
  try {
    const id = idParam.parse(req.params.id);
    const resolvedActor = await actor(req);
    const document = await builder.getDocument(resolvedActor, id);
    const device = req.query.device === 'mobile' || req.query.device === 'tablet' ? req.query.device : 'desktop';
    successResponse(res, await builder.renderDocument({
      id: document.id,
      kind: document.kind as never,
      slug: document.slug,
      vendorId: document.vendorId,
      preview: true,
      context: {
        authenticated: true,
        role: resolvedActor.role,
        device,
      },
    }));
  } catch (error) { next(error); }
}

// ---- Components + theme ----

export async function listComponents(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await builder.listComponents(await actor(req))); } catch (error) { next(error); }
}

export async function saveComponent(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await builder.saveComponent(await actor(req), componentSchema.parse(req.body) as Parameters<typeof builder.saveComponent>[1])); } catch (error) { next(error); }
}

export async function deleteComponent(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await builder.deleteComponent(await actor(req), idParam.parse(req.params.id))); } catch (error) { next(error); }
}

export async function getTheme(req: Request, res: Response, next: NextFunction) {
  try {
    const vendorId = req.query.vendorId ? Number(req.query.vendorId) : null;
    successResponse(res, await builder.getTheme(vendorId));
  } catch (error) { next(error); }
}

export async function saveTheme(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await builder.saveTheme(await actor(req), themeSchema.parse(req.body))); } catch (error) { next(error); }
}

// ---- Import / export ----

export async function exportDocument(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await builder.exportDocument(await actor(req), idParam.parse(req.params.id))); } catch (error) { next(error); }
}

export async function importDocument(req: Request, res: Response, next: NextFunction) {
  try {
    const vendorId = req.body?.vendorId ? Number(req.body.vendorId) : undefined;
    successResponse(res, await builder.importDocument(await actor(req), req.body?.document ?? {}, { vendorId }), 201);
  } catch (error) { next(error); }
}

// ---- Whole-store design bundles (B3) ----

const designImportSchema = z.object({
  vendorId: z.coerce.number().int().positive().nullable().optional(),
  replace: z.boolean().optional(),
});

export async function exportDesign(req: Request, res: Response, next: NextFunction) {
  try {
    const vendorId = req.query.vendorId ? Number(req.query.vendorId) : undefined;
    successResponse(res, await builder.exportDesign(await actor(req), { vendorId }));
  } catch (error) { next(error); }
}

export async function importDesign(req: Request, res: Response, next: NextFunction) {
  try {
    const opts = designImportSchema.parse(req.body ?? {});
    successResponse(
      res,
      await builder.importDesign(await actor(req), (req.body?.design ?? {}) as Record<string, unknown>, {
        vendorId: opts.vendorId,
        replace: opts.replace,
      }),
      201,
    );
  } catch (error) { next(error); }
}

// ---- Storefront-wide document search (B3) ----

export async function searchStorefront(req: Request, res: Response, next: NextFunction) {
  try {
    const storeNumeric = typeof req.query.store === 'string' && /^\d+$/.test(req.query.store) ? Number(req.query.store) : undefined;
    successResponse(res, await builder.searchStorefrontDocuments({
      vendorId: req.query.vendorId ? Number(req.query.vendorId) : (storeNumeric ?? null),
      q: String(req.query.q ?? ''),
      kind: typeof req.query.kind === 'string' ? req.query.kind.toUpperCase() : undefined,
    }));
  } catch (error) { next(error); }
}

// ---- Public storefront render ----

export async function renderPublished(req: Request, res: Response, next: NextFunction) {
  try {
    const input = renderSchema.parse({ ...req.query, ...req.params });
    const storeNumeric = input.store && /^\d+$/.test(input.store) ? Number(input.store) : undefined;
    const base = await builder.renderDocument({
      kind: input.kind,
      slug: input.slug,
      vendorId: input.vendorId ?? storeNumeric ?? null,
      storeSlug: !storeNumeric ? input.store : undefined,
      productId: input.productId,
      categoryId: input.categoryId,
      context: {
        authenticated: !!req.user,
        role: req.user?.roleName ?? null,
        device: input.device ?? 'desktop',
        country: input.country ?? null,
      },
    });
    const visitor = input.visitorId || String(req.headers['x-visitor-id'] ?? req.ip ?? 'anon');
    const assignment = await studio.resolveExperimentDocument(base.id, visitor);
    if (assignment.documentId !== base.id) {
      const swapped = await builder.renderDocument({
        id: assignment.documentId,
        kind: base.kind as never,
        slug: base.slug,
        vendorId: base.vendorId ?? null,
        preview: false,
        productId: input.productId,
        categoryId: input.categoryId,
        context: {
          authenticated: !!req.user,
          role: req.user?.roleName ?? null,
          device: input.device ?? 'desktop',
          country: input.country ?? null,
        },
      }).catch(() => null);
      if (swapped) {
        successResponse(res, { ...swapped, experiment: { id: assignment.experimentId, variant: assignment.variantKey } });
        return;
      }
    }
    successResponse(res, assignment.experimentId ? { ...base, experiment: { id: assignment.experimentId, variant: assignment.variantKey } } : base);
  } catch (error) { next(error); }
}

// ---- Phase 2: media library, forms, experiments, popups, chrome ----

import * as studio from '../services/builderStudio.service.js';

const mediaUpdateSchema = z.object({ alt: z.string().max(300).optional(), folder: z.string().max(60).optional() });
const formSchema = z.object({
  id: z.coerce.number().int().positive().optional(),
  name: z.string().min(1).max(160),
  slug: z.string().max(80).optional(),
  description: z.string().max(500).optional(),
  fields: z.array(z.record(z.string(), z.unknown())).min(1).max(60),
  isActive: z.boolean().optional(),
});
const experimentSchema = z.object({
  documentId: z.coerce.number().int().positive(),
  name: z.string().min(1).max(160),
  goal: z.string().max(60).optional(),
  variants: z.array(z.object({
    key: z.string().max(8).optional(),
    documentId: z.coerce.number().int().positive(),
    weight: z.coerce.number().min(0).max(100).optional(),
  })).min(2).max(5),
});

export async function listMedia(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await studio.listMedia(await actor(req), {
      folder: typeof req.query.folder === 'string' ? req.query.folder : undefined,
      search: typeof req.query.search === 'string' ? req.query.search : undefined,
    }));
  } catch (error) { next(error); }
}

export async function listMediaFolders(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await studio.listMediaFolders(await actor(req))); } catch (error) { next(error); }
}

export async function uploadMedia(req: Request, res: Response, next: NextFunction) {
  try {
    const file = (req as { file?: studio.UploadedFile }).file;
    successResponse(res, await studio.registerMedia(await actor(req), file as studio.UploadedFile, {
      alt: typeof req.body?.alt === 'string' ? req.body.alt : undefined,
      folder: typeof req.body?.folder === 'string' ? req.body.folder : undefined,
      vendorId: req.body?.vendorId ? Number(req.body.vendorId) : undefined,
    }), 201);
  } catch (error) { next(error); }
}

export async function updateMedia(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await studio.updateMedia(await actor(req), idParam.parse(req.params.id), mediaUpdateSchema.parse(req.body)));
  } catch (error) { next(error); }
}

export async function deleteMedia(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await studio.deleteMedia(await actor(req), idParam.parse(req.params.id))); } catch (error) { next(error); }
}

export async function listForms(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await studio.listForms(await actor(req))); } catch (error) { next(error); }
}

export async function saveForm(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await studio.saveForm(await actor(req), formSchema.parse(req.body))); } catch (error) { next(error); }
}

export async function formSubmissions(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await studio.formSubmissions(await actor(req), idParam.parse(req.params.id))); } catch (error) { next(error); }
}

export async function submitPublicForm(req: Request, res: Response, next: NextFunction) {
  try {
    const formId = idParam.parse(req.params.id);
    const raw = req.body && typeof req.body === 'object' && !Array.isArray(req.body)
      ? (req.body as Record<string, unknown>)
      : {};
    const payload = raw.data && typeof raw.data === 'object' && !Array.isArray(raw.data)
      ? (raw.data as Record<string, unknown>)
      : raw;
    successResponse(res, await studio.submitPublicForm(formId, payload, req.user?.userId ?? null), 201);
  } catch (error) { next(error); }
}

const newsletterSchema = z.object({
  email: z.string().trim().min(3).max(254),
  vendorId: z.coerce.number().int().positive().nullable().optional(),
});

export async function subscribeNewsletter(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await studio.subscribePublicNewsletter(newsletterSchema.parse(req.body)), 201);
  } catch (error) { next(error); }
}

export async function listExperiments(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await studio.listExperiments(await actor(req), req.query.documentId ? Number(req.query.documentId) : undefined));
  } catch (error) { next(error); }
}

export async function createExperiment(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await studio.createExperiment(await actor(req), experimentSchema.parse(req.body)), 201); } catch (error) { next(error); }
}

export async function setExperimentStatus(req: Request, res: Response, next: NextFunction) {
  try {
    const status = String(req.body?.status ?? '').toUpperCase();
    if (!['RUNNING', 'PAUSED', 'COMPLETED'].includes(status)) {
      throw createError(400, 'INVALID_STATUS', 'Status must be RUNNING, PAUSED or COMPLETED');
    }
    successResponse(res, await studio.setExperimentStatus(await actor(req), idParam.parse(req.params.id), status as 'RUNNING'));
  } catch (error) { next(error); }
}

/** Public: a visitor reports a goal completion for a running experiment. */
export async function recordConversion(req: Request, res: Response, next: NextFunction) {
  try {
    const visitorId = String(req.body?.visitorId ?? '').slice(0, 80);
    if (visitorId.length < 8) throw createError(400, 'INVALID_VISITOR', 'A visitor id is required');
    successResponse(res, await studio.recordConversion(idParam.parse(req.params.id), visitorId));
  } catch (error) { next(error); }
}

/** Public: active popups for a storefront, conditions already applied. */
export async function listPopups(req: Request, res: Response, next: NextFunction) {
  try {
    const rawStore = typeof req.query.store === 'string' ? req.query.store : undefined;
    const storeNumeric = rawStore && /^\d+$/.test(rawStore) ? Number(rawStore) : undefined;
    const vendorId = req.query.vendorId ? Number(req.query.vendorId) : (storeNumeric ?? null);
    successResponse(res, await builder.listActivePopups(
      vendorId,
      {
        authenticated: !!req.user,
        role: req.user?.roleName ?? null,
        device: typeof req.query.device === 'string' ? req.query.device as 'desktop' : 'desktop',
        country: typeof req.query.country === 'string' ? req.query.country : null,
      },
      !storeNumeric ? rawStore : undefined,
    ));
  } catch (error) { next(error); }
}

/** Public: header + footer for a storefront. */
export async function renderChrome(req: Request, res: Response, next: NextFunction) {
  try {
    const rawStore = typeof req.query.store === 'string' ? req.query.store : undefined;
    const storeNumeric = rawStore && /^\d+$/.test(rawStore) ? Number(rawStore) : undefined;
    const vendorId = req.query.vendorId ? Number(req.query.vendorId) : (storeNumeric ?? null);
    successResponse(res, await builder.renderChrome(
      vendorId,
      { authenticated: !!req.user },
      !storeNumeric ? rawStore : undefined,
    ));
  } catch (error) { next(error); }
}
