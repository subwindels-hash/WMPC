import { PrismaClient, Prisma, type BuilderDocument } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { createError } from '../middleware/errorHandler.js';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { createAuditLog } from './auditLog.service.js';
import {
  emptyTree, headingOutline, querySchema, sanitizeCustomCss, sanitizeSeo, sanitizeTree, slugify,
  validateDocumentTree, walkTree, WIDGET_REGISTRY,
  type BuilderDocumentKindName, type BuilderNode, type BuilderTree, type TreeValidationIssue,
} from './builder/schema.js';
import {
  isVisible, planProductQuery, PRODUCT_CARD_SELECT, resolveBinding,
  type QueryScope, type VisibilityContext,
} from './builder/query.js';
import type { VisibilityCondition } from './builder/schema.js';
import {
  assertCan, canCreateKind, resolveTargetVendor,
  type BuilderActor,
} from './builder/permissions.js';
import { isLoopSource, loopBindingSource, normalizePopupSettings, type LoopSource } from './builder/phase2.js';

const prisma = new PrismaClient(prismaClientOptions());

// ============================================================
// WINDELS Visual Store & Page Builder — service layer.
//
//   Next.js editor / storefront
//        ↓  /api/v1/builder
//   controller → permissions (pure) → this service → Prisma
//                                  ↘ schema.ts (sanitize + validate, pure)
//                                  ↘ query.ts  (plan + conditions, pure)
//
// Design decisions worth knowing:
//  • Draft and published trees live in TWO columns on one row. Publishing
//    copies draft → published and snapshots a version; a merchant editing a
//    draft can therefore never damage what customers are currently seeing
//    (§27).
//  • Every write sanitizes the tree first, so the database never contains an
//    unsafe node even if the renderer is bypassed.
//  • Reads for the storefront resolve queries server-side and return only
//    customer-safe projections — the tree carries queries, never data.
// ============================================================

export function builderPublicContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'visualBuilder.public',
    requestId: undefined,
  };
}

const MAX_VERSIONS_KEPT = 50;

// ---- Actor resolution -----------------------------------------------------

/**
 * Build the authorization actor from the authenticated user: their role and
 * the storefronts they may edit. A vendor's storefront id is their
 * VendorProfile id; store managers are attached through the same profile.
 */
export async function resolveActor(userId: number, role: string): Promise<BuilderActor> {
  const vendorIds = await withTenantContext(getServiceContext('visualBuilder.service'), async (dbtx) => {
    const profile = await dbtx.vendorProfile.findUnique({ where: { user_id: userId }, select: { id: true } });
    return profile ? [profile.id] : [];
  });
  return { userId, role: String(role ?? '').toUpperCase(), vendorIds };
}

// ---- Documents ------------------------------------------------------------

export interface DocumentView {
  id: number; vendorId: number | null; kind: string; status: string; slug: string; title: string;
  seo: Record<string, unknown>; settings: Record<string, unknown>; conditions: unknown[];
  isTemplate: boolean; isShared: boolean; draftRevision: number;
  publishedAt: Date | null; updatedAt: Date; hasUnpublishedChanges: boolean;
}

function documentView(row: BuilderDocument): DocumentView {
  return {
    id: row.id,
    vendorId: row.vendor_id,
    kind: row.kind,
    status: row.status,
    slug: row.slug,
    title: row.title,
    seo: (row.seo ?? {}) as Record<string, unknown>,
    settings: (row.settings ?? {}) as Record<string, unknown>,
    conditions: (row.conditions ?? []) as unknown[],
    isTemplate: row.is_template,
    isShared: row.is_shared,
    draftRevision: row.draft_revision,
    publishedAt: row.published_at,
    updatedAt: row.updated_at,
    hasUnpublishedChanges: JSON.stringify(row.draft_tree) !== JSON.stringify(row.published_tree ?? null),
  };
}

export async function listDocuments(actor: BuilderActor, opts: { kind?: string; vendorId?: number } = {}) {
  return withTenantContext(getServiceContext('visualBuilder.service'), async (dbtx) => {
    const role = actor.role;
    const scope: Prisma.BuilderDocumentWhereInput =
      role === 'ADMIN' || role === 'SUPER_ADMIN' || role === 'DEVELOPER'
        ? (opts.vendorId ? { vendor_id: opts.vendorId } : {})
        // A merchant sees their own documents plus shared marketplace templates.
        : { OR: [{ vendor_id: { in: actor.vendorIds } }, { is_shared: true }] };
    const rows = await dbtx.builderDocument.findMany({
      where: { ...scope, ...(opts.kind ? { kind: opts.kind as never } : {}) },
      orderBy: { updated_at: 'desc' },
      take: 200,
    });
    return rows.map(documentView);
  });
}

export async function getDocument(actor: BuilderActor, id: number) {
  const row = await loadDocument(id);
  assertCan(actor, 'view', { vendorId: row.vendor_id, isShared: row.is_shared });
  return { ...documentView(row), draftTree: row.draft_tree, publishedTree: row.published_tree };
}

async function loadDocument(id: number): Promise<BuilderDocument> {
  const row = await withTenantContext(getServiceContext('visualBuilder.service'), async (dbtx) =>
    dbtx.builderDocument.findUnique({ where: { id } })
  );
  if (!row) throw createError(404, 'DOCUMENT_NOT_FOUND', 'Storefront document not found');
  return row;
}

export interface CreateDocumentInput {
  kind: BuilderDocumentKindName;
  title: string;
  slug?: string;
  vendorId?: number | null;
  templateId?: number;
  isTemplate?: boolean;
}

export async function createDocument(actor: BuilderActor, input: CreateDocumentInput) {
  if (!canCreateKind(actor, input.kind)) {
    throw createError(403, 'BUILDER_FORBIDDEN', `You cannot create a ${input.kind} document`);
  }
  const vendorId = resolveTargetVendor(actor, input.vendorId);
  assertCan(actor, 'create', { vendorId });

  // Cloning a template copies its tree — a merchant may clone a shared
  // marketplace template they are not allowed to edit in place.
  let tree: BuilderTree = emptyTree(input.kind);
  if (input.templateId) {
    const template = await loadDocument(input.templateId);
    if (!template.is_shared && template.vendor_id !== vendorId && !['ADMIN', 'SUPER_ADMIN', 'DEVELOPER'].includes(actor.role)) {
      throw createError(403, 'BUILDER_FORBIDDEN', 'That template is not available to your store');
    }
    tree = sanitizeTree(template.published_tree ?? template.draft_tree);
  }

  const slug = slugify(input.slug || input.title) || `page-${Date.now().toString(36)}`;
  return withTenantContext(getServiceContext('visualBuilder.service'), async (dbtx) => {
    const existing = await dbtx.builderDocument.findFirst({ where: { vendor_id: vendorId, kind: input.kind as never, slug } });
    if (existing) throw createError(409, 'SLUG_TAKEN', `A ${input.kind.toLowerCase()} with the slug "${slug}" already exists for this store`);
    const created = await dbtx.builderDocument.create({
      data: withTenantId({
        vendor_id: vendorId,
        kind: input.kind as never,
        title: input.title.trim().slice(0, 200),
        slug,
        draft_tree: tree as unknown as Prisma.InputJsonValue,
        is_template: input.isTemplate === true,
        created_by: actor.userId,
        status: 'DRAFT',
      }) as never,
    });
    await audit(actor, 'builder_document_created', created.id, { kind: created.kind, slug: created.slug, vendorId });
    return documentView(created);
  });
}

export interface SaveDraftInput {
  tree?: unknown;
  title?: string;
  seo?: unknown;
  settings?: Record<string, unknown>;
  conditions?: unknown[];
  customCss?: string;
}

/**
 * Save the draft. The published tree is untouched — this is the guarantee that
 * a merchant cannot break the live storefront while editing (§27).
 */
export async function saveDraft(actor: BuilderActor, id: number, input: SaveDraftInput) {
  const row = await loadDocument(id);
  assertCan(actor, 'edit', { vendorId: row.vendor_id, isShared: row.is_shared });

  const data: Prisma.BuilderDocumentUpdateInput = {};
  if (input.tree !== undefined) {
    let tree: BuilderTree;
    try {
      tree = sanitizeTree(input.tree);
    } catch (error) {
      const message = (error as Error).message || 'The document tree is invalid';
      throw createError(400, 'INVALID_TREE', message);
    }
    // Advanced code is a privileged surface: strip node-level custom CSS from
    // a merchant's save rather than rejecting the whole document.
    if (!canWriteCode(actor)) stripCustomCss(tree.root);
    data.draft_tree = tree as unknown as Prisma.InputJsonValue;
    data.draft_revision = { increment: 1 };
  }
  if (input.title !== undefined) data.title = input.title.trim().slice(0, 200);
  if (input.seo !== undefined) data.seo = sanitizeSeo(input.seo) as Prisma.InputJsonValue;
  if (input.settings !== undefined) data.settings = sanitizeSettings(input.settings) as Prisma.InputJsonValue;
  if (input.conditions !== undefined) data.conditions = (Array.isArray(input.conditions) ? input.conditions.slice(0, 10) : []) as Prisma.InputJsonValue;
  if (input.customCss !== undefined) {
    assertCan(actor, 'write_custom_css', { vendorId: row.vendor_id });
    const settings = { ...(row.settings as Record<string, unknown> ?? {}), customCss: sanitizeCustomCss(input.customCss) };
    data.settings = settings as Prisma.InputJsonValue;
  }

  return withTenantContext(getServiceContext('visualBuilder.service'), async (dbtx) => {
    const saved = await dbtx.builderDocument.update({ where: { id }, data });
    await audit(actor, 'builder_draft_saved', id, { revision: saved.draft_revision });
    return documentView(saved);
  });
}

function canWriteCode(actor: BuilderActor): boolean {
  return ['DEVELOPER', 'SUPER_ADMIN'].includes(actor.role);
}

function stripCustomCss(node: BuilderNode): void {
  walkTree(node, (current) => { delete current.customCss; });
}

function sanitizeSettings(raw: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const allowed = [
    'trigger', 'triggerValue', 'frequency', 'targetKind', 'targetIds', 'sticky', 'transparent',
    'headerId', 'footerId', 'menuId', 'showBreadcrumbs', 'container', 'popupPosition', 'popupSize',
  ];
  for (const key of allowed) {
    if (raw[key] !== undefined) out[key] = typeof raw[key] === 'string' ? String(raw[key]).slice(0, 500) : raw[key];
  }
  if (typeof raw.customCss === 'string') out.customCss = sanitizeCustomCss(raw.customCss);
  return out;
}

// ---- Publish pipeline (§29) ----------------------------------------------

export interface PublishValidation {
  ok: boolean;
  issues: TreeValidationIssue[];
  warnings: TreeValidationIssue[];
}

/** Validate the draft without publishing — the editor's "Validate" button. */
export async function validateDraft(actor: BuilderActor, id: number): Promise<PublishValidation> {
  const row = await loadDocument(id);
  assertCan(actor, 'view', { vendorId: row.vendor_id, isShared: row.is_shared });
  return validateTreeForPublish(row.draft_tree);
}

export function validateTreeForPublish(tree: unknown): PublishValidation {
  const result = validateDocumentTree(tree);
  const warnings: TreeValidationIssue[] = [];
  if (result.tree) {
    const outline = headingOutline(result.tree.root);
    if (outline.skips.length > 0) {
      warnings.push({ nodeId: 'root', code: 'HEADING_SKIP', message: `Heading levels skip (${outline.skips.join(', ')}) — screen readers and SEO prefer a continuous outline` });
    }
    let hasContent = false;
    walkTree(result.tree.root, (node) => { if (node.type !== 'container' && node.type !== 'section') hasContent = true; });
    if (!hasContent) {
      warnings.push({ nodeId: 'root', code: 'EMPTY_PAGE', message: 'This page has no visible content yet' });
    }
  }
  return { ok: result.ok, issues: result.issues, warnings };
}

/**
 * Publish: validate → snapshot the outgoing published tree as a version →
 * copy draft to published. Validation failures block the publish (§29) rather
 * than shipping a broken storefront.
 */
export async function publishDocument(actor: BuilderActor, id: number, opts: { label?: string } = {}) {
  const row = await loadDocument(id);
  assertCan(actor, 'publish', { vendorId: row.vendor_id, isShared: row.is_shared });

  const validation = validateTreeForPublish(row.draft_tree);
  if (!validation.ok) {
    throw Object.assign(
      createError(422, 'PUBLISH_VALIDATION_FAILED', `The page has ${validation.issues.length} problem(s) that must be fixed before publishing`),
      { details: validation.issues }
    );
  }

  return withTenantContext(getServiceContext('visualBuilder.service'), async (dbtx) => {
    const nextVersion = await nextVersionNumber(dbtx, id);
    await dbtx.builderDocumentVersion.create({
      data: withTenantId({
        document_id: id,
        version: nextVersion,
        label: opts.label?.slice(0, 120) ?? null,
        tree: row.draft_tree as Prisma.InputJsonValue,
        seo: row.seo as Prisma.InputJsonValue,
        settings: row.settings as Prisma.InputJsonValue,
        reason: 'PUBLISH',
        created_by: actor.userId,
      }) as never,
    });
    const published = await dbtx.builderDocument.update({
      where: { id },
      data: {
        published_tree: row.draft_tree as Prisma.InputJsonValue,
        status: 'PUBLISHED',
        published_at: new Date(),
        published_by: actor.userId,
      },
    });
    await pruneVersions(dbtx, id);
    await audit(actor, 'builder_document_published', id, { version: nextVersion, warnings: validation.warnings.length });
    return { ...documentView(published), version: nextVersion, warnings: validation.warnings };
  });
}

export async function unpublishDocument(actor: BuilderActor, id: number) {
  const row = await loadDocument(id);
  assertCan(actor, 'unpublish', { vendorId: row.vendor_id, isShared: row.is_shared });
  return withTenantContext(getServiceContext('visualBuilder.service'), async (dbtx) => {
    const saved = await dbtx.builderDocument.update({
      where: { id },
      // The published tree is KEPT so re-publishing or restoring is possible.
      data: { status: 'UNPUBLISHED' },
    });
    await audit(actor, 'builder_document_unpublished', id, {});
    return documentView(saved);
  });
}

export async function listVersions(actor: BuilderActor, id: number) {
  const row = await loadDocument(id);
  assertCan(actor, 'view', { vendorId: row.vendor_id, isShared: row.is_shared });
  return withTenantContext(getServiceContext('visualBuilder.service'), async (dbtx) => {
    const versions = await dbtx.builderDocumentVersion.findMany({
      where: { document_id: id },
      orderBy: { version: 'desc' },
      take: MAX_VERSIONS_KEPT,
      select: { id: true, version: true, label: true, reason: true, created_by: true, created_at: true, restored_from: true },
    });
    return versions;
  });
}

/**
 * Restore a previous version INTO THE DRAFT (never straight to live). The
 * merchant reviews and republishes — restoring can therefore not blow away a
 * good published storefront by accident (§27).
 */
export async function restoreVersion(actor: BuilderActor, id: number, versionId: number) {
  const row = await loadDocument(id);
  assertCan(actor, 'restore', { vendorId: row.vendor_id, isShared: row.is_shared });
  return withTenantContext(getServiceContext('visualBuilder.service'), async (dbtx) => {
    const version = await dbtx.builderDocumentVersion.findFirst({ where: { id: versionId, document_id: id } });
    if (!version) throw createError(404, 'VERSION_NOT_FOUND', 'That version does not belong to this document');
    const nextVersion = await nextVersionNumber(dbtx, id);
    // Snapshot the current draft first so a restore is itself undoable.
    await dbtx.builderDocumentVersion.create({
      data: withTenantId({
        document_id: id, version: nextVersion, tree: row.draft_tree as Prisma.InputJsonValue,
        seo: row.seo as Prisma.InputJsonValue, settings: row.settings as Prisma.InputJsonValue,
        reason: 'RESTORE', restored_from: version.version, created_by: actor.userId,
      }) as never,
    });
    const saved = await dbtx.builderDocument.update({
      where: { id },
      data: {
        draft_tree: version.tree as Prisma.InputJsonValue,
        seo: version.seo as Prisma.InputJsonValue,
        settings: version.settings as Prisma.InputJsonValue,
        draft_revision: { increment: 1 },
      },
    });
    await audit(actor, 'builder_version_restored', id, { restoredFrom: version.version });
    return documentView(saved);
  });
}

export async function deleteDocument(actor: BuilderActor, id: number) {
  const row = await loadDocument(id);
  assertCan(actor, 'delete', { vendorId: row.vendor_id, isShared: row.is_shared });
  return withTenantContext(getServiceContext('visualBuilder.service'), async (dbtx) => {
    // Archive rather than hard-delete: published history stays auditable.
    const saved = await dbtx.builderDocument.update({ where: { id }, data: { status: 'ARCHIVED' } });
    await audit(actor, 'builder_document_archived', id, { slug: row.slug, kind: row.kind });
    return documentView(saved);
  });
}

async function nextVersionNumber(dbtx: Prisma.TransactionClient, documentId: number): Promise<number> {
  const latest = await dbtx.builderDocumentVersion.findFirst({
    where: { document_id: documentId }, orderBy: { version: 'desc' }, select: { version: true },
  });
  return (latest?.version ?? 0) + 1;
}

async function pruneVersions(dbtx: Prisma.TransactionClient, documentId: number): Promise<void> {
  const keep = await dbtx.builderDocumentVersion.findMany({
    where: { document_id: documentId }, orderBy: { version: 'desc' }, take: MAX_VERSIONS_KEPT, select: { id: true },
  });
  if (keep.length < MAX_VERSIONS_KEPT) return;
  await dbtx.builderDocumentVersion.deleteMany({
    where: { document_id: documentId, id: { notIn: keep.map((version) => version.id) } },
  });
}

async function audit(actor: BuilderActor, actionType: string, entityId: number, metadata: Record<string, unknown>): Promise<void> {
  await createAuditLog({
    userId: actor.userId,
    role: actor.role,
    actionType,
    entityType: 'builder_document',
    entityId,
    metadata,
  }).catch(() => undefined);
}

// ---- Reusable components (§15) -------------------------------------------

export async function listComponents(actor: BuilderActor) {
  return withTenantContext(getServiceContext('visualBuilder.service'), async (dbtx) => {
    const rows = await dbtx.builderComponent.findMany({
      where: ['ADMIN', 'SUPER_ADMIN', 'DEVELOPER'].includes(actor.role)
        ? {}
        : { OR: [{ vendor_id: { in: actor.vendorIds } }, { is_shared: true }] },
      orderBy: { updated_at: 'desc' },
      take: 200,
    });
    return rows;
  });
}

export async function saveComponent(actor: BuilderActor, input: { id?: number; name: string; slug?: string; tree: unknown; category?: string; vendorId?: number | null; isShared?: boolean }) {
  const vendorId = resolveTargetVendor(actor, input.vendorId);
  assertCan(actor, 'edit', { vendorId });
  if (input.isShared) assertCan(actor, 'manage_shared_templates', { vendorId });
  const tree = sanitizeTree(input.tree);
  const slug = slugify(input.slug || input.name) || `component-${Date.now().toString(36)}`;

  return withTenantContext(getServiceContext('visualBuilder.service'), async (dbtx) => {
    const data = {
      name: input.name.trim().slice(0, 160),
      slug,
      tree: tree as unknown as Prisma.InputJsonValue,
      category: (input.category ?? 'section').slice(0, 60),
      is_shared: input.isShared === true,
      vendor_id: vendorId,
      created_by: actor.userId,
    };
    const saved = input.id
      ? await dbtx.builderComponent.update({ where: { id: input.id }, data })
      : await dbtx.builderComponent.create({ data: withTenantId(data) as never });
    await audit(actor, input.id ? 'builder_component_updated' : 'builder_component_created', saved.id, { slug });
    return saved;
  });
}

// ---- Global design system (§14) ------------------------------------------

const HEX = /^#([A-Fa-f0-9]{3}|[A-Fa-f0-9]{6})$/;
const COLOR_KEYS = ['primary', 'secondary', 'accent', 'background', 'surface', 'text', 'muted', 'success', 'warning', 'error'];
const TYPO_KEYS = ['heading', 'subheading', 'body', 'caption', 'button'];

export function sanitizeThemeColors(raw: unknown): Record<string, string> {
  const input = (raw ?? {}) as Record<string, unknown>;
  const out: Record<string, string> = {};
  for (const key of COLOR_KEYS) {
    const value = String(input[key] ?? '').trim();
    if (HEX.test(value)) out[key] = value;
  }
  return out;
}

export function sanitizeThemeTypography(raw: unknown): Record<string, Record<string, string | number>> {
  const input = (raw ?? {}) as Record<string, unknown>;
  const out: Record<string, Record<string, string | number>> = {};
  for (const key of TYPO_KEYS) {
    const entry = input[key];
    if (!entry || typeof entry !== 'object') continue;
    const { family, size, weight, lineHeight, letterSpacing } = entry as Record<string, unknown>;
    const style: Record<string, string | number> = {};
    if (typeof family === 'string') style.family = family.replace(/[^a-zA-Z0-9 ,'-]/g, '').slice(0, 120);
    if (typeof size === 'string' || typeof size === 'number') style.size = String(size).slice(0, 20);
    if (typeof weight === 'string' || typeof weight === 'number') style.weight = String(weight).slice(0, 10);
    if (typeof lineHeight === 'string' || typeof lineHeight === 'number') style.lineHeight = String(lineHeight).slice(0, 10);
    if (typeof letterSpacing === 'string' || typeof letterSpacing === 'number') style.letterSpacing = String(letterSpacing).slice(0, 10);
    if (Object.keys(style).length) out[key] = style;
  }
  return out;
}

export async function getTheme(vendorId: number | null) {
  return withTenantContext(builderPublicContext(), async (dbtx) =>
    dbtx.builderTheme.findFirst({ where: { vendor_id: vendorId } })
  );
}

export async function saveTheme(actor: BuilderActor, input: { vendorId?: number | null; name?: string; colors?: unknown; typography?: unknown; breakpoints?: unknown; customCss?: string }) {
  const vendorId = resolveTargetVendor(actor, input.vendorId);
  assertCan(actor, 'manage_theme', { vendorId });
  const colors = sanitizeThemeColors(input.colors);
  const typography = sanitizeThemeTypography(input.typography);
  const breakpoints = sanitizeBreakpoints(input.breakpoints);
  let customCss: string | undefined;
  if (input.customCss !== undefined) {
    assertCan(actor, 'write_custom_css', { vendorId });
    customCss = sanitizeCustomCss(input.customCss);
  }

  return withTenantContext(getServiceContext('visualBuilder.service'), async (dbtx) => {
    const existing = await dbtx.builderTheme.findFirst({ where: { vendor_id: vendorId } });
    const data = {
      vendor_id: vendorId,
      name: (input.name ?? existing?.name ?? 'Default').slice(0, 80),
      colors: colors as Prisma.InputJsonValue,
      typography: typography as Prisma.InputJsonValue,
      breakpoints: breakpoints as Prisma.InputJsonValue,
      ...(customCss !== undefined ? { custom_css: customCss } : {}),
    };
    const saved = existing
      ? await dbtx.builderTheme.update({ where: { id: existing.id }, data })
      : await dbtx.builderTheme.create({ data: withTenantId(data) as never });
    await audit(actor, 'builder_theme_updated', saved.id, { vendorId });
    return saved;
  });
}

export function sanitizeBreakpoints(raw: unknown): { tablet: number; mobile: number } {
  const input = (raw ?? {}) as Record<string, unknown>;
  const tablet = Number(input.tablet);
  const mobile = Number(input.mobile);
  return {
    tablet: Number.isFinite(tablet) ? Math.min(1600, Math.max(600, Math.trunc(tablet))) : 1024,
    mobile: Number.isFinite(mobile) ? Math.min(900, Math.max(320, Math.trunc(mobile))) : 640,
  };
}

// ---- Storefront rendering (§36) ------------------------------------------

export interface RenderRequest {
  kind: BuilderDocumentKindName;
  slug?: string;
  vendorId?: number | null;
  /** Preview the draft instead of the published tree (author-only). */
  preview?: boolean;
  productId?: number;
  categoryId?: number;
  context?: Partial<VisibilityContext>;
}

export interface RenderedDocument {
  id: number;
  kind: string;
  slug: string;
  title: string;
  seo: Record<string, unknown>;
  settings: Record<string, unknown>;
  tree: BuilderTree;
  /** Resolved live data keyed by node id — the tree itself stays data-free. */
  data: Record<string, unknown>;
  theme: { colors: Record<string, unknown>; typography: Record<string, unknown>; breakpoints: Record<string, unknown>; customCss?: string | null } | null;
}

/**
 * Resolve a published document for the storefront: pick the tree, drop nodes
 * whose server-side conditions fail, then execute each node's query against
 * the real marketplace tables.
 */
export async function renderDocument(request: RenderRequest): Promise<RenderedDocument> {
  const row = await withTenantContext(builderPublicContext(), async (dbtx) =>
    dbtx.builderDocument.findFirst({
      where: {
        kind: request.kind as never,
        ...(request.slug ? { slug: request.slug } : {}),
        vendor_id: request.vendorId ?? null,
        ...(request.preview ? {} : { status: 'PUBLISHED' }),
      },
      orderBy: { updated_at: 'desc' },
    })
  );
  if (!row) throw createError(404, 'DOCUMENT_NOT_FOUND', 'No published storefront document matches this address');

  const rawTree = (request.preview ? row.draft_tree : row.published_tree) ?? row.draft_tree;
  const parsed = validateDocumentTree(rawTree);
  if (!parsed.tree) throw createError(500, 'DOCUMENT_CORRUPT', 'The published document could not be read');

  const context: VisibilityContext = {
    authenticated: false,
    device: 'desktop',
    vendorId: row.vendor_id,
    productId: request.productId ?? null,
    categoryId: request.categoryId ?? null,
    ...request.context,
  };
  const tree: BuilderTree = { version: 1, root: pruneHidden(parsed.tree.root, context) ?? parsed.tree.root };
  const data = await resolveTreeData(tree.root, {
    vendorId: row.vendor_id,
    vendorUserId: await storeOwnerUserId(row.vendor_id),
    productId: request.productId ?? null,
    categoryId: request.categoryId ?? null,
  });
  const theme = await getTheme(row.vendor_id);

  return {
    id: row.id,
    kind: row.kind,
    slug: row.slug,
    title: row.title,
    seo: (row.seo ?? {}) as Record<string, unknown>,
    settings: (row.settings ?? {}) as Record<string, unknown>,
    tree,
    data,
    theme: theme
      ? {
        colors: theme.colors as Record<string, unknown>,
        typography: theme.typography as Record<string, unknown>,
        breakpoints: theme.breakpoints as Record<string, unknown>,
        customCss: theme.custom_css,
      }
      : null,
  };
}

/**
 * VendorProfile id → owning User id. Product rows reference the USER, so every
 * product query needs this translation; store/profile reads use the profile id
 * directly. Returns null for marketplace-wide documents.
 */
export async function storeOwnerUserId(vendorProfileId: number | null): Promise<number | null> {
  if (!vendorProfileId) return null;
  const profile = await withTenantContext(builderPublicContext(), async (dbtx) =>
    dbtx.vendorProfile.findUnique({ where: { id: vendorProfileId }, select: { user_id: true } })
  );
  return profile?.user_id ?? null;
}

/** Remove nodes whose conditions fail — they are absent from the HTML, not hidden. */
export function pruneHidden(node: BuilderNode, context: VisibilityContext): BuilderNode | null {
  if (!isVisible(node.conditions, context)) return null;
  if (!node.children?.length) return node;
  const children = node.children
    .map((child) => pruneHidden(child, context))
    .filter((child): child is BuilderNode => child !== null);
  return { ...node, children };
}

/**
 * Execute every queryable node's query. One round trip per node, capped by the
 * schema's 48-row limit, with a customer-safe projection.
 */
export async function resolveTreeData(root: BuilderNode, scope: QueryScope): Promise<Record<string, unknown>> {
  const nodes: BuilderNode[] = [];
  walkTree(root, (node) => {
    const definition = WIDGET_REGISTRY[node.type];
    if (definition?.dynamic || node.query) nodes.push(node);
  });

  const data: Record<string, unknown> = {};
  await withTenantContext(builderPublicContext(), async (dbtx) => {
    for (const node of nodes.slice(0, 40)) {
      try {
        data[node.id] = await resolveNodeData(dbtx, node, scope);
      } catch {
        // A single failing widget must never take down the storefront page.
        data[node.id] = null;
      }
    }
  });
  return data;
}

async function resolveNodeData(dbtx: Prisma.TransactionClient, node: BuilderNode, scope: QueryScope): Promise<unknown> {
  const query = node.query;

  if (node.type === 'product' && node.props?.productId) {
    return dbtx.product.findFirst({
      where: { id: Number(node.props.productId), status: 'PUBLISHED', ...(scope.vendorUserId ? { vendor_id: scope.vendorUserId } : {}) },
      select: PRODUCT_CARD_SELECT,
    });
  }

  if (query?.source === 'categories' || node.type === 'product_categories' || node.type === 'store_categories') {
    return dbtx.productCategory.findMany({
      where: { is_active: true },
      orderBy: { name: 'asc' },
      take: Math.min(query?.limit ?? 12, 48),
      select: { id: true, name: true, slug: true, parent_id: true },
    });
  }

  if (query?.source === 'reviews' || node.type === 'product_reviews' || node.type === 'store_reviews') {
    return dbtx.review.findMany({
      where: { status: 'PUBLISHED', ...(scope.productId ? { product_id: scope.productId } : {}) },
      orderBy: { created_at: 'desc' },
      take: Math.min(Number(node.props?.limit ?? query?.limit ?? 6), 24),
      select: { id: true, rating: true, title: true, body: true, created_at: true, is_verified_purchase: true },
    });
  }

  // Loop datasets (§23): a loop resolves ITS OWN source and hands each row to
  // its children through the binding context, so one designed card can repeat
  // over products, stores, reviews, categories, collections or blog posts.
  const loopSource = node.type === 'loop' ? String(node.props?.source ?? query?.source ?? 'products') : null;
  if (loopSource && isLoopSource(loopSource)) {
    return resolveLoopRows(dbtx, loopSource, node, scope);
  }

  if (query?.source === 'stores' || node.type === 'store_list') {
    return dbtx.vendorProfile.findMany({
      where: { is_verified: true },
      orderBy: { created_at: 'desc' },
      take: Math.min(query?.limit ?? 12, 48),
      select: { id: true, business_name: true, business_description: true, logo_url: true, is_verified: true, vendor_type: true },
    });
  }

  if (query?.source === 'blog' || node.type === 'blog_posts') {
    return dbtx.blogPost.findMany({
      where: { status: 'PUBLISHED' },
      orderBy: { created_at: 'desc' },
      take: Math.min(Number(node.props?.limit ?? query?.limit ?? 6), 24),
      select: { id: true, title: true, slug: true, excerpt: true, cover_image_url: true, created_at: true, views: true },
    });
  }

  if (node.type === 'form' && node.props?.formId) {
    // The form widget renders REAL fields from the forms service.
    const form = await dbtx.dynamicForm.findFirst({
      where: { OR: [{ id: Number(node.props.formId) || 0 }, { slug: String(node.props.formId) }], is_active: true },
      select: { id: true, name: true, slug: true, fields: true },
    });
    return form;
  }

  if (node.type === 'navigation' || node.type === 'mega_menu') {
    // A menu widget points at a MENU document; its tree is the menu.
    const menuId = Number(node.props?.menuId);
    if (!Number.isInteger(menuId) || menuId <= 0) return null;
    const menu = await dbtx.builderDocument.findFirst({
      where: { id: menuId, kind: 'MENU', status: 'PUBLISHED' },
      select: { id: true, title: true, published_tree: true },
    });
    return menu ? { id: menu.id, title: menu.title, tree: menu.published_tree } : null;
  }

  if (node.type === 'store_name' || node.type === 'store_logo' || node.type === 'store_description' || node.type === 'seller_card' || node.type === 'store_contact') {
    if (!scope.vendorId) return null;
    return dbtx.vendorProfile.findUnique({
      where: { id: scope.vendorId },
      select: { id: true, business_name: true, business_description: true, logo_url: true, is_verified: true, vendor_type: true },
    });
  }

  // Everything else is a product query. Widget-level defaults (best sellers →
  // sales, new arrivals → newest) are applied when no explicit query exists.
  const effective = querySchema.parse(query ?? defaultQueryForWidget(node));
  const plan = planProductQuery(effective, {
    vendorId: scope.vendorId,
    vendorUserId: scope.vendorUserId,
    productId: node.type === 'related_products' || node.type === 'recommended_products' ? scope.productId : null,
    categoryId: scope.categoryId,
  });
  return dbtx.product.findMany({
    where: plan.where,
    orderBy: plan.orderBy,
    take: Math.min(Number(node.props?.limit ?? plan.take), 48),
    skip: plan.skip,
    select: PRODUCT_CARD_SELECT,
  });
}

/**
 * Rows for a loop, plus the binding source its children should read. Each
 * source has a fixed customer-safe projection — a loop cannot select columns.
 */
async function resolveLoopRows(dbtx: Prisma.TransactionClient, source: LoopSource, node: BuilderNode, scope: QueryScope) {
  const limit = Math.min(Number(node.props?.limit ?? node.query?.limit ?? 12), 48);
  const bindingSource = loopBindingSource(source);
  let rows: unknown[] = [];

  switch (source) {
    case 'categories':
      rows = await dbtx.productCategory.findMany({
        where: { is_active: true }, orderBy: { name: 'asc' }, take: limit,
        select: { id: true, name: true, slug: true },
      });
      break;
    case 'stores':
      rows = await dbtx.vendorProfile.findMany({
        where: { is_verified: true }, orderBy: { created_at: 'desc' }, take: limit,
        select: { id: true, business_name: true, business_description: true, logo_url: true, is_verified: true },
      });
      break;
    case 'reviews':
      rows = await dbtx.review.findMany({
        where: { status: 'PUBLISHED', ...(scope.productId ? { product_id: scope.productId } : {}) },
        orderBy: { created_at: 'desc' }, take: limit,
        select: { id: true, rating: true, title: true, body: true, created_at: true, is_verified_purchase: true },
      });
      break;
    case 'blog':
      rows = await dbtx.blogPost.findMany({
        where: { status: 'PUBLISHED' }, orderBy: { created_at: 'desc' }, take: limit,
        select: { id: true, title: true, slug: true, excerpt: true, cover_image_url: true },
      });
      break;
    case 'collections':
    case 'products':
    default: {
      const plan = planProductQuery(querySchema.parse(node.query ?? defaultQueryForWidget(node)), {
        vendorId: scope.vendorId, vendorUserId: scope.vendorUserId, categoryId: scope.categoryId,
      });
      rows = await dbtx.product.findMany({ where: plan.where, orderBy: plan.orderBy, take: limit, skip: plan.skip, select: PRODUCT_CARD_SELECT });
    }
  }
  return { source, bindingSource, rows };
}

/** Widget-implied query defaults (§24) when the merchant did not configure one. */
export function defaultQueryForWidget(node: BuilderNode): BuilderQueryInput {
  switch (node.type) {
    case 'best_sellers': return baseQuery('sales');
    case 'new_arrivals': return baseQuery('newest');
    case 'featured_products': return { ...baseQuery('popularity'), featuredOnly: true };
    case 'flash_sale': return baseQuery('popularity');
    default: return baseQuery('newest');
  }
}

type BuilderQueryInput = {
  source: 'products'; sort: 'newest' | 'sales' | 'popularity'; limit: number; offset: number; featuredOnly?: boolean;
};

function baseQuery(sort: 'newest' | 'sales' | 'popularity'): BuilderQueryInput {
  return { source: 'products', sort, limit: 12, offset: 0 };
}

// ---- Import / export (§30) ------------------------------------------------

export async function exportDocument(actor: BuilderActor, id: number) {
  const row = await loadDocument(id);
  assertCan(actor, 'export', { vendorId: row.vendor_id, isShared: row.is_shared });
  return {
    schema: 'windels.builder.document/1',
    kind: row.kind,
    title: row.title,
    slug: row.slug,
    tree: row.published_tree ?? row.draft_tree,
    seo: row.seo,
    settings: row.settings,
    exportedAt: new Date().toISOString(),
  };
}

/**
 * Import a document from the WINDELS JSON schema. The tree is re-sanitized
 * through the same path as a normal save — an import can never smuggle in a
 * widget type, style or URL that a live edit would reject (§30).
 */
export async function importDocument(actor: BuilderActor, payload: Record<string, unknown>, opts: { vendorId?: number | null } = {}) {
  if (payload?.schema !== 'windels.builder.document/1') {
    throw createError(400, 'UNSUPPORTED_IMPORT', 'Only windels.builder.document/1 exports can be imported');
  }
  const kind = String(payload.kind ?? 'PAGE') as BuilderDocumentKindName;
  const created = await createDocument(actor, {
    kind,
    title: String(payload.title ?? 'Imported page').slice(0, 200),
    slug: `${slugify(String(payload.slug ?? 'imported'))}-${Date.now().toString(36)}`,
    vendorId: opts.vendorId,
  });
  return saveDraft(actor, created.id, {
    tree: payload.tree,
    seo: payload.seo,
    settings: (payload.settings ?? {}) as Record<string, unknown>,
  });
}

export { WIDGET_REGISTRY, validateDocumentTree, sanitizeTree, emptyTree, resolveBinding };

// ============================================================
// Phase 2 render path (2026-08-19): storefront chrome (header/footer/menus),
// popups and loop datasets. All three are read-only, published-only surfaces
// resolved server-side, so they add zero client JavaScript beyond the popup
// runtime's own small component.
// ============================================================

/**
 * Header + footer for a storefront. Falls back to the marketplace-wide
 * documents (vendor_id NULL) when a store has not designed its own, so a new
 * store still gets consistent chrome instead of a bare page.
 */
export async function renderChrome(vendorId: number | null, context: Partial<VisibilityContext> = {}): Promise<{
  header: RenderedDocument | null; footer: RenderedDocument | null;
}> {
  const load = async (kind: 'HEADER' | 'FOOTER') => {
    for (const owner of [vendorId, null]) {
      if (owner === null && vendorId === null) continue;
      try {
        return await renderDocument({ kind, vendorId: owner, context });
      } catch {
        // Not designed at this level — try the marketplace default next.
      }
    }
    try {
      return await renderDocument({ kind, vendorId: null, context });
    } catch {
      return null;
    }
  };
  const [header, footer] = await Promise.all([load('HEADER'), load('FOOTER')]);
  return { header, footer };
}

export interface ActivePopup {
  id: number;
  title: string;
  settings: ReturnType<typeof normalizePopupSettings>;
  tree: BuilderTree;
  data: Record<string, unknown>;
}

/**
 * Published popups for a storefront, with their triggers normalized and their
 * server-side conditions already applied — a popup a visitor is not eligible
 * for is never sent to the browser at all.
 */
export async function listActivePopups(vendorId: number | null, context: Partial<VisibilityContext> = {}): Promise<ActivePopup[]> {
  const rows = await withTenantContext(builderPublicContext(), async (dbtx) =>
    dbtx.builderDocument.findMany({
      where: { kind: 'POPUP', status: 'PUBLISHED', vendor_id: vendorId },
      orderBy: { updated_at: 'desc' },
      take: 10,
    })
  );

  const visibility: VisibilityContext = { authenticated: false, device: 'desktop', vendorId, ...context };
  const popups: ActivePopup[] = [];
  for (const row of rows) {
    const conditions = (row.conditions ?? []) as VisibilityCondition[];
    if (!isVisible(conditions, visibility)) continue;
    const parsed = validateDocumentTree(row.published_tree ?? row.draft_tree);
    if (!parsed.tree) continue;
    const pruned = pruneHidden(parsed.tree.root, visibility);
    if (!pruned) continue;
    popups.push({
      id: row.id,
      title: row.title,
      settings: normalizePopupSettings(row.settings as Record<string, unknown>),
      tree: { version: 1, root: pruned },
      data: await resolveTreeData(pruned, { vendorId, vendorUserId: await storeOwnerUserId(vendorId) }),
    });
  }
  return popups;
}
