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
  return builder.resolveActor(req.user.userId, (req.user as { role?: string }).role ?? 'CUSTOMER');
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
});

const saveSchema = z.object({
  tree: z.unknown().optional(),
  title: z.string().min(1).max(200).optional(),
  seo: z.record(z.unknown()).optional(),
  settings: z.record(z.unknown()).optional(),
  conditions: z.array(z.record(z.unknown())).max(10).optional(),
  customCss: z.string().max(40_000).optional(),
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
  colors: z.record(z.unknown()).optional(),
  typography: z.record(z.unknown()).optional(),
  breakpoints: z.record(z.unknown()).optional(),
  customCss: z.string().max(40_000).optional(),
});

const renderSchema = z.object({
  kind: kindEnum.default('PAGE'),
  slug: z.string().max(160).optional(),
  vendorId: z.coerce.number().int().positive().nullable().optional(),
  productId: z.coerce.number().int().positive().optional(),
  categoryId: z.coerce.number().int().positive().optional(),
  device: z.enum(['desktop', 'tablet', 'mobile']).optional(),
  country: z.string().max(4).optional(),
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

// ---- Documents ----

export async function listDocuments(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await builder.listDocuments(await actor(req), {
      kind: typeof req.query.kind === 'string' ? req.query.kind.toUpperCase() : undefined,
      vendorId: req.query.vendorId ? Number(req.query.vendorId) : undefined,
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
    successResponse(res, await builder.publishDocument(await actor(req), idParam.parse(req.params.id), { label }));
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
    const document = await builder.getDocument(await actor(req), id);
    successResponse(res, await builder.renderDocument({
      kind: document.kind as never,
      slug: document.slug,
      vendorId: document.vendorId,
      preview: true,
      context: {
        authenticated: true,
        device: typeof req.query.device === 'string' ? req.query.device as 'desktop' : 'desktop',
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

// ---- Public storefront render ----

export async function renderPublished(req: Request, res: Response, next: NextFunction) {
  try {
    const input = renderSchema.parse({ ...req.query, ...req.params });
    successResponse(res, await builder.renderDocument({
      kind: input.kind,
      slug: input.slug,
      vendorId: input.vendorId ?? null,
      productId: input.productId,
      categoryId: input.categoryId,
      context: {
        authenticated: !!req.user,
        role: (req.user as { role?: string } | undefined)?.role ?? null,
        device: input.device ?? 'desktop',
        country: input.country ?? null,
      },
    }));
  } catch (error) { next(error); }
}
