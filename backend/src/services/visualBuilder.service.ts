import { PrismaClient, Prisma, type BuilderDocument } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { createError } from '../middleware/errorHandler.js';
import { withTenantId, withTenantContext, withFreshTenantContext, getTenantContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { authIdentityContext } from './auth.service.js';
import { createAuditLog } from './auditLog.service.js';
import { buildStoreSettings } from './vendorStore.service.js';
import { notifyWebsiteContentChanged } from './websiteContentIndex.service.js';
import {
  emptyTree, headingOutline, querySchema, sanitizeCustomCss, sanitizeSeo, sanitizeTree, slugify,
  validateDocumentTree, walkTree, WIDGET_REGISTRY,
  type BuilderDocumentKindName, type BuilderNode, type BuilderTree, type TreeValidationIssue,
} from './builder/schema.js';
import {
  isVisible, planProductQuery, PRODUCT_CARD_SELECT, SERVICE_CARD_SELECT, resolveBinding,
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

export function builderActorContext(
  actor: BuilderActor,
  targetVendorId?: number | null,
  explicitTenantId?: number | null,
): RequestContext {
  const ambientTenant = getTenantContext()?.tenantId;
  const resolvedTenant =
    explicitTenantId !== undefined
      ? explicitTenantId
      : targetVendorId != null && actor.vendorTenants && targetVendorId in actor.vendorTenants
        ? actor.vendorTenants[targetVendorId]
        : actor.tenantId !== undefined
          ? actor.tenantId
          : ambientTenant ?? null;
  const isAdmin = ['ADMIN', 'SUPER_ADMIN', 'DEVELOPER'].includes(String(actor.role ?? '').toUpperCase());
  return {
    tenantId: resolvedTenant,
    userId: actor.userId,
    // Platform-level (NULL-tenant) self-registered vendors and marketplace admins
    // require platformRole='SUPER_ADMIN' for PostgreSQL RLS WITH CHECK (`NULL::TEXT = NULL`
    // evaluates to NULL in SQL). Store-level authorization is ALWAYS enforced above
    // this by `assertCan(actor, ...)` in builder/permissions.ts.
    platformRole: resolvedTenant === null || isAdmin ? 'SUPER_ADMIN' : actor.role,
    tenantRole: actor.role,
    serviceIdentity: 'visualBuilder.service',
    requestId: undefined,
  };
}

const MAX_VERSIONS_KEPT = 50;

// ---- Actor resolution -----------------------------------------------------

/**
 * Build the authorization actor from the authenticated user: their role,
 * tenant attribution and the storefronts they may edit. Uses a fresh identity
 * context so FORCE RLS never hides a header-less vendor's own profile row.
 */
export async function resolveActor(userId: number, role: string): Promise<BuilderActor> {
  const { vendorIds, tenantId, vendorTenants } = await withFreshTenantContext(authIdentityContext(), async (dbtx) => {
    const user = await dbtx.user.findUnique({ where: { id: userId }, select: { tenant_id: true } });
    const profile = await dbtx.vendorProfile.findUnique({ where: { user_id: userId }, select: { id: true, tenant_id: true } });
    const effectiveTenant = profile?.tenant_id ?? user?.tenant_id ?? null;
    return {
      vendorIds: profile ? [profile.id] : [],
      tenantId: effectiveTenant,
      vendorTenants: profile ? { [profile.id]: effectiveTenant } : {},
    };
  });
  return { userId, role: String(role ?? '').toUpperCase(), vendorIds, tenantId, vendorTenants };
}

// ---- Documents ------------------------------------------------------------

export interface DocumentView {
  id: number; vendorId: number | null; kind: string; status: string; slug: string; title: string;
  seo: Record<string, unknown>; settings: Record<string, unknown>; conditions: unknown[];
  isTemplate: boolean; isShared: boolean; draftRevision: number; revision: number;
  publishedAt: Date | null; updatedAt: Date; hasUnpublishedChanges: boolean;
  scheduledAt: Date | null;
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
    revision: row.draft_revision,
    publishedAt: row.published_at,
    updatedAt: row.updated_at,
    hasUnpublishedChanges: JSON.stringify(row.draft_tree) !== JSON.stringify(row.published_tree ?? null),
    scheduledAt: row.scheduled_at,
  };
}

export async function listDocuments(actor: BuilderActor, opts: { kind?: string; status?: string; vendorId?: number; includeArchived?: boolean; q?: string } = {}) {
  assertCan(actor, 'view', null);
  return withFreshTenantContext(builderPublicContext(), async (dbtx) => {
    const role = actor.role;
    const scope: Prisma.BuilderDocumentWhereInput =
      role === 'ADMIN' || role === 'SUPER_ADMIN' || role === 'DEVELOPER'
        ? (opts.vendorId ? { vendor_id: opts.vendorId } : {})
        // A merchant sees their own documents plus shared marketplace templates.
        : { OR: [{ vendor_id: { in: actor.vendorIds } }, { is_shared: true }] };
    const statusFilter: Prisma.BuilderDocumentWhereInput = opts.status
      ? { status: opts.status as never }
      : opts.includeArchived
        ? {}
        : { status: { not: 'ARCHIVED' } };
    const rows = await dbtx.builderDocument.findMany({
      where: {
        ...scope,
        ...statusFilter,
        ...(opts.kind ? { kind: opts.kind as never } : {}),
      },
      orderBy: { updated_at: 'desc' },
      take: 200,
    });
    // Storefront-wide search (B3): filter over title, slug, SEO and tree text.
    const needle = opts.q?.trim().toLowerCase().slice(0, 120);
    const filtered = needle
      ? rows.filter((row) =>
          documentSearchBlob({ title: row.title, slug: row.slug, seo: row.seo, tree: row.draft_tree }).includes(needle),
        )
      : rows;
    return filtered.map(documentView);
  });
}

export async function getDocument(actor: BuilderActor, id: number) {
  const row = await loadDocument(id);
  assertCan(actor, 'view', { vendorId: row.vendor_id, isShared: row.is_shared });
  return { ...documentView(row), draftTree: row.draft_tree, publishedTree: row.published_tree };
}

async function loadDocument(id: number): Promise<BuilderDocument> {
  const row = await withFreshTenantContext(builderPublicContext(), async (dbtx) =>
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
  initialTree?: unknown;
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
  } else if (input.initialTree !== undefined) {
    try {
      tree = sanitizeTree(input.initialTree);
    } catch (error) {
      throw createError(400, 'INVALID_TREE', (error as Error).message || 'The document tree is invalid');
    }
    if (!canWriteCode(actor)) stripCustomCss(tree.root);
  }

  const baseSlug = input.kind === 'HOME' && !input.slug
    ? 'home'
    : (slugify(input.slug || input.title) || `page-${Date.now().toString(36)}`);
  return withTenantContext(builderActorContext(actor, vendorId), async (dbtx) => {
    let slug = baseSlug;
    for (let suffix = 2; suffix <= 50; suffix += 1) {
      const existing = await dbtx.builderDocument.findFirst({ where: { vendor_id: vendorId, kind: input.kind as never, slug } });
      if (!existing) break;
      slug = `${baseSlug}-${suffix}`;
      if (suffix === 50) {
        slug = `${baseSlug}-${Date.now().toString(36)}`;
      }
    }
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
  /** Optimistic concurrency guard: refuses to overwrite newer edits when stale. */
  expectedRevision?: number;
}

/**
 * Save the draft. The published tree is untouched — this is the guarantee that
 * a merchant cannot break the live storefront while editing (§27).
 */
export async function saveDraft(actor: BuilderActor, id: number, input: SaveDraftInput) {
  const row = await loadDocument(id);
  assertCan(actor, 'edit', { vendorId: row.vendor_id, isShared: row.is_shared });

  if (input.expectedRevision !== undefined && row.draft_revision !== input.expectedRevision) {
    throw Object.assign(
      createError(409, 'REVISION_CONFLICT', 'Newer edits were saved for this page in another tab or session. Reload the latest version before saving, or choose to overwrite.'),
      {
        details: [{
          nodeId: 'root',
          code: 'REVISION_CONFLICT',
          message: `Your editor has revision ${input.expectedRevision}, while revision ${row.draft_revision} is already saved.`,
        }],
        currentRevision: row.draft_revision,
      }
    );
  }

  const data: Prisma.BuilderDocumentUpdateInput = {};
  let bumpsRevision = false;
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
    bumpsRevision = true;
  }
  if (input.title !== undefined) { data.title = input.title.trim().slice(0, 200); bumpsRevision = true; }
  if (input.seo !== undefined) { data.seo = sanitizeSeo(input.seo) as Prisma.InputJsonValue; bumpsRevision = true; }
  if (input.settings !== undefined) { data.settings = sanitizeSettings(input.settings) as Prisma.InputJsonValue; bumpsRevision = true; }
  if (input.conditions !== undefined) { data.conditions = (Array.isArray(input.conditions) ? input.conditions.slice(0, 10) : []) as Prisma.InputJsonValue; bumpsRevision = true; }
  if (input.customCss !== undefined) {
    assertCan(actor, 'write_custom_css', { vendorId: row.vendor_id });
    const settings = { ...(row.settings as Record<string, unknown> ?? {}), customCss: sanitizeCustomCss(input.customCss) };
    data.settings = settings as Prisma.InputJsonValue;
    bumpsRevision = true;
  }
  if (bumpsRevision) {
    data.draft_revision = { increment: 1 };
  }

  return withTenantContext(builderActorContext(actor, row.vendor_id, row.tenant_id), async (dbtx) => {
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
export async function publishDocument(actor: BuilderActor, id: number, opts: { label?: string; scheduledAt?: string | Date | null } = {}) {
  const row = await loadDocument(id);
  assertCan(actor, 'publish', { vendorId: row.vendor_id, isShared: row.is_shared });

  // ---- Scheduling (B3): scheduledAt !== undefined changes this endpoint's job.
  // A future date schedules (validated eagerly), null cancels a pending schedule.
  if (opts.scheduledAt !== undefined) {
    if (opts.scheduledAt === null) {
      const saved = await withTenantContext(builderActorContext(actor, row.vendor_id, row.tenant_id), async (dbtx) =>
        dbtx.builderDocument.update({ where: { id }, data: { scheduled_at: null, scheduled_by: null } })
      );
      await audit(actor, 'builder_document_schedule_cancelled', id, {});
      return documentView(saved);
    }
    const when = opts.scheduledAt instanceof Date ? opts.scheduledAt : new Date(String(opts.scheduledAt));
    if (!Number.isFinite(when.getTime()) || when.getTime() <= Date.now()) {
      throw createError(400, 'INVALID_SCHEDULE', 'scheduledAt must be a future date-time');
    }
    const validation = validateTreeForPublish(row.draft_tree);
    if (!validation.ok) {
      throw Object.assign(
        createError(422, 'PUBLISH_VALIDATION_FAILED', `The page has ${validation.issues.length} problem(s) that must be fixed before scheduling`),
        { details: validation.issues }
      );
    }
    const saved = await withTenantContext(builderActorContext(actor, row.vendor_id, row.tenant_id), async (dbtx) =>
      dbtx.builderDocument.update({ where: { id }, data: { scheduled_at: when, scheduled_by: actor.userId } })
    );
    await audit(actor, 'builder_document_scheduled', id, { scheduledAt: when.toISOString() });
    return { ...documentView(saved), warnings: validation.warnings };
  }

  const validation = validateTreeForPublish(row.draft_tree);
  if (!validation.ok) {
    throw Object.assign(
      createError(422, 'PUBLISH_VALIDATION_FAILED', `The page has ${validation.issues.length} problem(s) that must be fixed before publishing`),
      { details: validation.issues }
    );
  }

  return withTenantContext(builderActorContext(actor, row.vendor_id, row.tenant_id), async (dbtx) => {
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
        // An immediate publish supersedes any pending schedule.
        scheduled_at: null,
        scheduled_by: null,
      },
    });
    await pruneVersions(dbtx, id);
    await audit(actor, 'builder_document_published', id, { version: nextVersion, warnings: validation.warnings.length });
    return { ...documentView(published), version: nextVersion, warnings: validation.warnings };
  }).then(async (res) => {
    await notifyWebsiteContentChanged({ entityType: 'BUILDER_PAGE', entityId: id, action: 'UPSERT', tenantId: row.tenant_id ?? null });
    return res;
  });
}

export async function unpublishDocument(actor: BuilderActor, id: number) {
  const row = await loadDocument(id);
  assertCan(actor, 'unpublish', { vendorId: row.vendor_id, isShared: row.is_shared });
  return withTenantContext(builderActorContext(actor, row.vendor_id, row.tenant_id), async (dbtx) => {
    const saved = await dbtx.builderDocument.update({
      where: { id },
      // The published tree is KEPT so re-publishing or restoring is possible.
      data: { status: 'UNPUBLISHED' },
    });
    await audit(actor, 'builder_document_unpublished', id, {});
    return documentView(saved);
  }).then(async (res) => {
    await notifyWebsiteContentChanged({ entityType: 'BUILDER_PAGE', entityId: id, action: 'UNPUBLISH', tenantId: row.tenant_id ?? null });
    return res;
  });
}

export async function listVersions(actor: BuilderActor, id: number) {
  const row = await loadDocument(id);
  assertCan(actor, 'view', { vendorId: row.vendor_id, isShared: row.is_shared });
  return withFreshTenantContext(builderPublicContext(), async (dbtx) => {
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
  return withTenantContext(builderActorContext(actor, row.vendor_id, row.tenant_id), async (dbtx) => {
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
    return { ...documentView(saved), draftTree: saved.draft_tree, publishedTree: saved.published_tree };
  });
}

export async function deleteDocument(actor: BuilderActor, id: number) {
  const row = await loadDocument(id);
  assertCan(actor, 'delete', { vendorId: row.vendor_id, isShared: row.is_shared });
  return withTenantContext(builderActorContext(actor, row.vendor_id, row.tenant_id), async (dbtx) => {
    // Archive rather than hard-delete: published history stays auditable.
    const saved = await dbtx.builderDocument.update({ where: { id }, data: { status: 'ARCHIVED' } });
    await audit(actor, 'builder_document_archived', id, { slug: row.slug, kind: row.kind });
    return documentView(saved);
  }).then(async (res) => {
    await notifyWebsiteContentChanged({ entityType: 'BUILDER_PAGE', entityId: id, action: 'DELETE', tenantId: row.tenant_id ?? null });
    return res;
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
  assertCan(actor, 'view', null);
  return withFreshTenantContext(builderPublicContext(), async (dbtx) => {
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
  const existing = input.id
    ? await withFreshTenantContext(builderPublicContext(), (dbtx) => dbtx.builderComponent.findUnique({ where: { id: input.id } }))
    : null;
  if (input.id && !existing) {
    throw createError(404, 'COMPONENT_NOT_FOUND', 'Saved component not found');
  }
  const vendorId = existing ? existing.vendor_id : resolveTargetVendor(actor, input.vendorId);
  assertCan(actor, 'edit', { vendorId, isShared: existing?.is_shared ?? false });
  if (input.isShared || existing?.is_shared) assertCan(actor, 'manage_shared_templates', { vendorId });

  let tree: BuilderTree;
  try {
    tree = sanitizeTree(input.tree);
  } catch (error) {
    throw createError(400, 'INVALID_TREE', (error as Error).message || 'The component tree is invalid');
  }
  if (!canWriteCode(actor)) stripCustomCss(tree.root);
  const slug = slugify(input.slug || existing?.slug || input.name) || `component-${Date.now().toString(36)}`;

  return withTenantContext(builderActorContext(actor, vendorId, existing ? existing.tenant_id : undefined), async (dbtx) => {
    const data = {
      name: input.name.trim().slice(0, 160),
      slug,
      tree: tree as unknown as Prisma.InputJsonValue,
      category: (input.category ?? existing?.category ?? 'section').slice(0, 60),
      is_shared: input.isShared !== undefined ? input.isShared === true : (existing?.is_shared ?? false),
      vendor_id: vendorId,
      created_by: existing?.created_by ?? actor.userId,
    };
    const saved = existing
      ? await dbtx.builderComponent.update({ where: { id: existing.id }, data })
      : await dbtx.builderComponent.create({ data: withTenantId(data) as never });
    await audit(actor, existing ? 'builder_component_updated' : 'builder_component_created', saved.id, { slug });
    return saved;
  });
}

export async function deleteComponent(actor: BuilderActor, id: number) {
  const existing = await withFreshTenantContext(builderPublicContext(), (dbtx) =>
    dbtx.builderComponent.findUnique({ where: { id } })
  );
  if (!existing) throw createError(404, 'COMPONENT_NOT_FOUND', 'Saved component not found');
  assertCan(actor, 'delete', { vendorId: existing.vendor_id, isShared: existing.is_shared });
  if (existing.is_shared) assertCan(actor, 'manage_shared_templates', { vendorId: existing.vendor_id });
  return withTenantContext(builderActorContext(actor, existing.vendor_id, existing.tenant_id), async (dbtx) => {
    await dbtx.builderComponent.delete({ where: { id } });
    await audit(actor, 'builder_component_deleted', id, { slug: existing.slug });
    return { deleted: true, id };
  });
}

// ---- Vendor catalogue lookup for editor inspector ------------------------

export async function getBuilderCatalog(actor: BuilderActor, vendorIdOverride?: number) {
  const vendorId = resolveTargetVendor(actor, vendorIdOverride);
  assertCan(actor, 'view', { vendorId });
  const vendorUserId = await storeOwnerUserId(vendorId);

  return withFreshTenantContext(builderPublicContext(), async (dbtx) => {
    const store = vendorId
      ? await dbtx.vendorProfile.findUnique({
        where: { id: vendorId },
        select: { id: true, business_name: true, business_description: true, logo_url: true, cover_image_url: true, vendor_type: true, is_verified: true },
      })
      : null;
    const products = vendorUserId
      ? await dbtx.product.findMany({
        where: { vendor_id: vendorUserId, status: 'PUBLISHED' },
        orderBy: { created_at: 'desc' },
        take: 100,
        select: {
          id: true,
          name: true,
          slug: true,
          price: true,
          currency: true,
          stock: true,
          product_type: true,
          images: true,
          category_id: true,
        },
      })
      : [];
    const categories = await dbtx.productCategory.findMany({
      where: { is_active: true },
      orderBy: { name: 'asc' },
      take: 100,
      select: { id: true, name: true, slug: true, parent_id: true },
    });
    const collections = await dbtx.productCollection.findMany({
      orderBy: { created_at: 'desc' },
      take: 60,
      select: { id: true, name: true, slug: true, description: true, is_featured: true },
    });
    const menus = await dbtx.builderDocument.findMany({
      where: {
        kind: 'MENU',
        status: { not: 'ARCHIVED' },
        ...(vendorId ? { OR: [{ vendor_id: vendorId }, { vendor_id: null, is_shared: true }] } : { vendor_id: null }),
      },
      orderBy: { updated_at: 'desc' },
      take: 40,
      select: { id: true, title: true, slug: true, status: true },
    });

    const services = products.filter((item) => item.product_type === 'SERVICE');
    return {
      vendorId,
      store,
      products,
      services,
      categories,
      collections,
      menus,
    };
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
  return withFreshTenantContext(builderPublicContext(), async (dbtx) =>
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

  const existing = await withFreshTenantContext(builderPublicContext(), (dbtx) =>
    dbtx.builderTheme.findFirst({ where: { vendor_id: vendorId } })
  );
  return withTenantContext(builderActorContext(actor, vendorId, existing ? existing.tenant_id : undefined), async (dbtx) => {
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
  /** Explicit document id (used by author draft preview). */
  id?: number;
  kind: BuilderDocumentKindName;
  slug?: string;
  vendorId?: number | null;
  storeSlug?: string;
  store?: string;
  /** Preview the draft instead of the published tree (author-only). */
  preview?: boolean;
  productId?: number;
  categoryId?: number;
  context?: Partial<VisibilityContext>;
}

export interface RenderedDocument {
  id: number;
  vendorId?: number | null;
  status?: string;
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

async function resolveStoreVendorProfileId(
  dbtx: Prisma.TransactionClient,
  vendorId?: number | null,
  storeSlug?: string,
): Promise<number | null | 'NOT_FOUND'> {
  if (typeof vendorId === 'number' && Number.isInteger(vendorId) && vendorId > 0) {
    const byProfile = await dbtx.vendorProfile.findUnique({ where: { id: vendorId }, select: { id: true } });
    if (byProfile) return byProfile.id;
    const byUser = await dbtx.vendorProfile.findUnique({ where: { user_id: vendorId }, select: { id: true } });
    if (byUser) return byUser.id;
    return 'NOT_FOUND';
  }
  if (storeSlug && storeSlug.trim()) {
    const rawTrimmed = storeSlug.trim();
    if (/^\d+$/.test(rawTrimmed)) {
      return resolveStoreVendorProfileId(dbtx, Number(rawTrimmed));
    }
    const targetSlug = slugify(rawTrimmed);
    const profiles = await dbtx.vendorProfile.findMany({
      take: 5000,
      orderBy: { id: 'asc' },
      select: { id: true, business_name: true },
    });
    const matched = profiles.find((item) => slugify(item.business_name) === targetSlug);
    return matched ? matched.id : 'NOT_FOUND';
  }
  return null;
}

/**
 * Resolve a published document for the storefront: pick the tree, drop nodes
 * whose server-side conditions fail, then execute each node's query against
 * the real marketplace tables.
 */
export async function renderDocument(request: RenderRequest): Promise<RenderedDocument> {
  const row = await withFreshTenantContext(builderPublicContext(), async (dbtx) => {
    if (request.id) {
      const byId = await dbtx.builderDocument.findUnique({ where: { id: request.id } });
      if (!byId || byId.status === 'ARCHIVED') return null;
      if (!request.preview && byId.status !== 'PUBLISHED') return null;
      return byId;
    }

    const effectiveVendorId = await resolveStoreVendorProfileId(
      dbtx,
      request.vendorId,
      request.storeSlug ?? request.store,
    );
    if (effectiveVendorId === 'NOT_FOUND') return null;
    const statusFilter = request.preview ? { status: { not: 'ARCHIVED' as const } } : { status: 'PUBLISHED' as const };

    if (request.kind === 'HOME' && (!request.slug || request.slug === 'home')) {
      const exactHome = await dbtx.builderDocument.findFirst({
        where: { kind: 'HOME', slug: 'home', vendor_id: effectiveVendorId, ...statusFilter },
        orderBy: { updated_at: 'desc' },
      });
      if (exactHome) return exactHome;
      return dbtx.builderDocument.findFirst({
        where: { kind: 'HOME', vendor_id: effectiveVendorId, ...statusFilter },
        orderBy: { updated_at: 'desc' },
      });
    }

    if (request.kind === 'PAGE' && request.slug) {
      const exactPage = await dbtx.builderDocument.findFirst({
        where: { kind: 'PAGE', slug: request.slug, vendor_id: effectiveVendorId, ...statusFilter },
        orderBy: { updated_at: 'desc' },
      });
      if (exactPage) return exactPage;
      return dbtx.builderDocument.findFirst({
        where: {
          kind: { in: ['LANDING', 'HOME'] },
          slug: request.slug,
          vendor_id: effectiveVendorId,
          ...statusFilter,
        },
        orderBy: { updated_at: 'desc' },
      });
    }

    return dbtx.builderDocument.findFirst({
      where: {
        kind: request.kind as never,
        ...(request.slug ? { slug: request.slug } : {}),
        vendor_id: effectiveVendorId,
        ...statusFilter,
      },
      orderBy: { updated_at: 'desc' },
    });
  });
  if (!row) throw createError(404, 'DOCUMENT_NOT_FOUND', 'No published storefront document matches this address');

  const rawTree = (request.preview ? row.draft_tree : (row.published_tree ?? null)) ?? (request.preview ? row.published_tree : null);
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
  const expandedRoot = await expandComponentRefs(parsed.tree.root, row.vendor_id);
  const tree: BuilderTree = { version: 1, root: pruneHidden(expandedRoot, context) ?? expandedRoot };
  const data = await resolveTreeData(tree.root, {
    vendorId: row.vendor_id,
    vendorUserId: await storeOwnerUserId(row.vendor_id),
    productId: request.productId ?? null,
    categoryId: request.categoryId ?? null,
  });
  const theme = await getTheme(row.vendor_id);

  return {
    id: row.id,
    vendorId: row.vendor_id,
    status: row.status,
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

function prefixExpandedIds(node: BuilderNode, prefix: string): BuilderNode {
  return {
    ...node,
    id: `${prefix}__${node.id}`.slice(0, 64),
    children: node.children?.map((child) => prefixExpandedIds(child, prefix)),
  };
}

async function expandComponentRefs(root: BuilderNode, vendorId: number | null, depth = 0): Promise<BuilderNode> {
  if (depth > 2) return root;
  const refIds = new Set<number>();
  walkTree(root, (node) => {
    if (node.type === 'component_ref') {
      const cid = Number(node.props?.componentId);
      if (Number.isInteger(cid) && cid > 0) refIds.add(cid);
    }
  });
  if (refIds.size === 0) return root;

  const rows = await withFreshTenantContext(builderPublicContext(), (dbtx) =>
    dbtx.builderComponent.findMany({
      where: {
        id: { in: Array.from(refIds) },
        ...(vendorId ? { OR: [{ vendor_id: vendorId }, { is_shared: true }] } : { is_shared: true }),
      },
      select: { id: true, tree: true },
    })
  );
  const byId = new Map<number, BuilderNode>();
  for (const item of rows) {
    const check = validateDocumentTree(item.tree);
    if (check.tree) byId.set(item.id, check.tree.root);
  }
  if (byId.size === 0) return root;

  const replace = (current: BuilderNode): BuilderNode => {
    if (current.type === 'component_ref') {
      const cid = Number(current.props?.componentId);
      const target = byId.get(cid);
      if (target) {
        const cloned = prefixExpandedIds(target, current.id.slice(0, 24));
        return {
          id: current.id,
          type: 'container',
          styles: current.styles,
          conditions: current.conditions,
          children: cloned.type === 'container' && cloned.children?.length ? cloned.children : [cloned],
        };
      }
    }
    if (!current.children?.length) return current;
    return { ...current, children: current.children.map(replace) };
  };

  return expandComponentRefs(replace(root), vendorId, depth + 1);
}

/**
 * VendorProfile id → owning User id. Product rows reference the USER, so every
 * product query needs this translation; store/profile reads use the profile id
 * directly. Returns null for marketplace-wide documents.
 */
export async function storeOwnerUserId(vendorProfileId: number | null): Promise<number | null> {
  if (!vendorProfileId) return null;
  const profile = await withFreshTenantContext(builderPublicContext(), async (dbtx) =>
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
  await withFreshTenantContext(builderPublicContext(), async (dbtx) => {
    for (const node of nodes.slice(0, 48)) {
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

const STORE_IDENTITY_WIDGETS = new Set([
  'store_header',
  'store_name',
  'store_logo',
  'store_description',
  'store_rating',
  'seller_card',
  'store_contact',
]);

async function resolveStoreIdentityData(dbtx: Prisma.TransactionClient, scope: QueryScope) {
  if (!scope.vendorId) return null;
  const profile = await dbtx.vendorProfile.findUnique({
    where: { id: scope.vendorId },
    select: {
      id: true,
      user_id: true,
      business_name: true,
      business_description: true,
      logo_url: true,
      cover_image_url: true,
      is_verified: true,
      vendor_type: true,
      what_are_you_selling: true,
    },
  });
  if (!profile) return null;

  const ownerUserId = scope.vendorUserId ?? profile.user_id;
  const productAgg = ownerUserId
    ? await dbtx.product.aggregate({
      where: { vendor_id: ownerUserId, status: 'PUBLISHED' },
      _count: { _all: true },
      _avg: { average_rating: true },
    })
    : { _count: { _all: 0 }, _avg: { average_rating: null } };
  const reviewCount = ownerUserId
    ? await dbtx.review.count({ where: { status: 'PUBLISHED', product: { vendor_id: ownerUserId } } })
    : 0;
  const settingRow = ownerUserId
    ? await dbtx.vendorStoreSetting.findUnique({
      where: { vendor_id: ownerUserId },
      select: { settings: true },
    })
    : null;

  const settings = buildStoreSettings((settingRow?.settings ?? null) as Record<string, unknown> | null);
  const generalPayload = (settings.GENERAL ?? {}) as Record<string, unknown>;
  const profilePayload = (settings.PROFILE ?? {}) as Record<string, unknown>;
  const supportPayload = (settings.SUPPORT_CHANNELS ?? {}) as Record<string, unknown>;
  const designPayload = (settings.STORE_DESIGN ?? {}) as Record<string, unknown>;

  return {
    id: profile.id,
    user_id: profile.user_id,
    business_name: String(generalPayload.store_name || profilePayload.displayName || profile.business_name || ''),
    business_description: String(profilePayload.description || profilePayload.bio || profile.business_description || ''),
    tagline: String(generalPayload.tagline || profilePayload.tagline || ''),
    logo_url: String(profilePayload.logo_url || designPayload.logoUrl || profile.logo_url || '') || null,
    cover_image_url: String(designPayload.banner_url || designPayload.bannerUrl || profile.cover_image_url || '') || null,
    is_verified: profile.is_verified,
    vendor_type: profile.vendor_type,
    what_are_you_selling: String(generalPayload.what_are_you_selling || profile.what_are_you_selling || '') || null,
    location: [profilePayload.city, profilePayload.country].filter(Boolean).join(', ') || null,
    support_email: String(supportPayload.email || profilePayload.contact_email || supportPayload.supportEmail || '') || null,
    support_phone: String(supportPayload.phone || supportPayload.supportPhone || '') || null,
    whatsapp_number: String(supportPayload.whatsappNumber || '') || null,
    live_chat_enabled: Boolean(supportPayload.chat_enabled ?? supportPayload.liveChatEnabled),
    response_sla_hours: Number(supportPayload.responseSlaHours ?? 0) || null,
    product_count: productAgg._count._all ?? 0,
    average_rating: productAgg._avg.average_rating != null ? Number(productAgg._avg.average_rating) : null,
    review_count: reviewCount,
  };
}

async function resolveNodeData(dbtx: Prisma.TransactionClient, node: BuilderNode, scope: QueryScope): Promise<unknown> {
  const query = node.query;

  if (STORE_IDENTITY_WIDGETS.has(node.type)) {
    return resolveStoreIdentityData(dbtx, scope);
  }

  if (node.type === 'product' && node.props?.productId) {
    return dbtx.product.findFirst({
      where: { id: Number(node.props.productId), status: 'PUBLISHED', ...(scope.vendorUserId ? { vendor_id: scope.vendorUserId } : {}) },
      select: PRODUCT_CARD_SELECT,
    });
  }

  if (query?.source === 'categories' || node.type === 'product_categories' || node.type === 'store_categories') {
    const take = Math.min(Number(node.props?.limit ?? query?.limit ?? 12), 48);
    if (scope.vendorUserId) {
      const vendorCategories = await dbtx.productCategory.findMany({
        where: {
          is_active: true,
          products: { some: { vendor_id: scope.vendorUserId, status: 'PUBLISHED' } },
        },
        orderBy: { name: 'asc' },
        take,
        select: {
          id: true,
          name: true,
          slug: true,
          parent_id: true,
          _count: { select: { products: { where: { vendor_id: scope.vendorUserId, status: 'PUBLISHED' } } } },
        },
      });
      if (vendorCategories.length > 0 || node.type === 'store_categories') {
        return vendorCategories.map((cat) => ({
          id: cat.id,
          name: cat.name,
          slug: cat.slug,
          parent_id: cat.parent_id,
          product_count: cat._count.products,
        }));
      }
    }
    const categories = await dbtx.productCategory.findMany({
      where: { is_active: true },
      orderBy: { name: 'asc' },
      take,
      select: {
        id: true,
        name: true,
        slug: true,
        parent_id: true,
        _count: { select: { products: { where: { status: 'PUBLISHED' } } } },
      },
    });
    return categories.map((cat) => ({
      id: cat.id,
      name: cat.name,
      slug: cat.slug,
      parent_id: cat.parent_id,
      product_count: cat._count.products,
    }));
  }

  if (query?.source === 'reviews' || node.type === 'product_reviews' || node.type === 'store_reviews') {
    const reviewWhere: Prisma.ReviewWhereInput = { status: 'PUBLISHED' };
    if (scope.productId) {
      reviewWhere.product_id = scope.productId;
    } else if (scope.vendorUserId) {
      reviewWhere.product = { vendor_id: scope.vendorUserId };
    }
    return dbtx.review.findMany({
      where: reviewWhere,
      orderBy: { created_at: 'desc' },
      take: Math.min(Number(node.props?.limit ?? query?.limit ?? 6), 24),
      select: {
        id: true,
        rating: true,
        title: true,
        body: true,
        created_at: true,
        is_verified_purchase: true,
        product: { select: { id: true, name: true } },
      },
    });
  }

  if (node.type === 'featured_collections' || (query?.source === 'collections' && node.type !== 'collection')) {
    const take = Math.min(Number(node.props?.limit ?? query?.limit ?? 6), 24);
    const collectionIds = Array.isArray(node.props?.collectionIds)
      ? (node.props.collectionIds as unknown[]).map((v) => Number(v)).filter((n) => Number.isInteger(n) && n > 0)
      : [];
    const baseWhere: Prisma.ProductCollectionWhereInput = {
      ...(collectionIds.length ? { id: { in: collectionIds } } : {}),
    };
    const scopedRows = scope.vendorUserId && !collectionIds.length
      ? await dbtx.productCollection.findMany({
        where: {
          ...baseWhere,
          products: { some: { product: { vendor_id: scope.vendorUserId, status: 'PUBLISHED' } } },
        },
        orderBy: [{ is_featured: 'desc' }, { created_at: 'desc' }],
        take,
        select: {
          id: true,
          name: true,
          slug: true,
          description: true,
          is_featured: true,
          products: {
            where: { product: { vendor_id: scope.vendorUserId, status: 'PUBLISHED' } },
            take: 1,
            select: { product: { select: { images: true } } },
          },
          _count: {
            select: { products: { where: { product: { vendor_id: scope.vendorUserId, status: 'PUBLISHED' } } } },
          },
        },
      })
      : [];
    if (scopedRows.length > 0) {
      return scopedRows.map((col) => ({
        id: col.id,
        name: col.name,
        slug: col.slug,
        description: col.description,
        is_featured: col.is_featured,
        cover_image: Array.isArray(col.products[0]?.product?.images) ? col.products[0]?.product?.images[0] ?? null : null,
        product_count: col._count.products,
      }));
    }
    if (scope.vendorUserId && !collectionIds.length) {
      return [];
    }
    const globalCols = await dbtx.productCollection.findMany({
      where: collectionIds.length ? baseWhere : { is_featured: true },
      orderBy: [{ is_featured: 'desc' }, { created_at: 'desc' }],
      take,
      select: {
        id: true,
        name: true,
        slug: true,
        description: true,
        is_featured: true,
        products: {
          where: { product: { status: 'PUBLISHED' } },
          take: 1,
          select: { product: { select: { images: true } } },
        },
        _count: { select: { products: { where: { product: { status: 'PUBLISHED' } } } } },
      },
    });
    return globalCols.map((col) => ({
      id: col.id,
      name: col.name,
      slug: col.slug,
      description: col.description,
      is_featured: col.is_featured,
      cover_image: Array.isArray(col.products[0]?.product?.images) ? col.products[0]?.product?.images[0] ?? null : null,
      product_count: col._count.products,
    }));
  }

  // Loop datasets (§23): a loop resolves ITS OWN source and hands each row to
  // its children through the binding context, so one designed card can repeat
  // over products, services, stores, reviews, categories, collections or blog posts.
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
    // The form widget renders REAL fields from the forms service, scoped so a
    // vendor store cannot bind another vendor's private `store-<id>-*` form.
    const rawFormId = node.props.formId;
    const form = await dbtx.dynamicForm.findFirst({
      where: {
        OR: [{ id: Number(rawFormId) || 0 }, { slug: String(rawFormId) }],
        is_active: true,
      },
      select: { id: true, name: true, slug: true, fields: true },
    });
    if (!form) return null;
    const vendorPrefixMatch = /^store-(\d+)-/.exec(form.slug);
    if (vendorPrefixMatch && scope.vendorId && Number(vendorPrefixMatch[1]) !== scope.vendorId) {
      return null;
    }
    return form;
  }

  if (node.type === 'navigation' || node.type === 'mega_menu') {
    // A menu widget points at a MENU document; its tree is the menu.
    const menuId = Number(node.props?.menuId);
    if (!Number.isInteger(menuId) || menuId <= 0) return null;
    const menu = await dbtx.builderDocument.findFirst({
      where: {
        id: menuId,
        kind: 'MENU',
        status: 'PUBLISHED',
        ...(scope.vendorId ? { OR: [{ vendor_id: scope.vendorId }, { vendor_id: null, is_shared: true }] } : {}),
      },
      select: { id: true, title: true, published_tree: true },
    });
    return menu ? { id: menu.id, title: menu.title, tree: menu.published_tree } : null;
  }

  if (node.type === 'service_list' || query?.source === 'services') {
    const effective = querySchema.parse({
      ...(query ?? { source: 'services', sort: 'newest', limit: 12, offset: 0 }),
      source: 'services',
    });
    const plan = planProductQuery(effective, {
      vendorId: scope.vendorId,
      vendorUserId: scope.vendorUserId,
      categoryId: scope.categoryId,
    });
    const deliveryFilter = typeof node.props?.deliveryMode === 'string' && node.props.deliveryMode.trim()
      ? node.props.deliveryMode.trim().toUpperCase()
      : null;
    const where: Prisma.ProductWhereInput = deliveryFilter && ['REMOTE', 'ON_SITE', 'HYBRID'].includes(deliveryFilter)
      ? { ...plan.where, service_extension: { delivery_mode: deliveryFilter as never } }
      : plan.where;
    return dbtx.product.findMany({
      where,
      orderBy: plan.orderBy,
      take: Math.min(Number(node.props?.limit ?? plan.take), 48),
      skip: plan.skip,
      select: SERVICE_CARD_SELECT,
    });
  }

  // Everything else is a product query. Widget-level defaults (best sellers →
  // sales, new arrivals → newest) are applied when no explicit query exists.
  const propCollectionId = node.type === 'collection' && Number(node.props?.collectionId) > 0
    ? Number(node.props?.collectionId)
    : undefined;
  const effective = querySchema.parse({
    ...(query ?? defaultQueryForWidget(node)),
    ...(propCollectionId ? { collectionId: propCollectionId } : {}),
  });
  const plan = planProductQuery(effective, {
    vendorId: scope.vendorId,
    vendorUserId: scope.vendorUserId,
    productId: node.type === 'related_products' || node.type === 'recommended_products' ? scope.productId : null,
    categoryId: scope.categoryId,
  });
  const take = Math.min(Number(node.props?.limit ?? plan.take), 48);
  const products = await dbtx.product.findMany({
    where: plan.where,
    orderBy: plan.orderBy,
    take,
    skip: plan.skip,
    select: PRODUCT_CARD_SELECT,
  });

  // When a vendor drops `featured_products` without an explicit `featuredOnly`
  // query override and has no paid admin FeaturedPlacement rows yet, fall back
  // to their own real published products ordered by popularity so the section
  // shows their genuine catalog (or honest empty state if they have 0 products).
  if (node.type === 'featured_products' && !query && products.length === 0) {
    const fallbackPlan = planProductQuery(
      { source: 'products', sort: 'popularity', limit: take, offset: 0 },
      { vendorId: scope.vendorId, vendorUserId: scope.vendorUserId, categoryId: scope.categoryId }
    );
    return dbtx.product.findMany({
      where: fallbackPlan.where,
      orderBy: fallbackPlan.orderBy,
      take,
      select: PRODUCT_CARD_SELECT,
    });
  }

  return products;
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
        where: {
          status: 'PUBLISHED',
          ...(scope.productId
            ? { product_id: scope.productId }
            : scope.vendorUserId
              ? { product: { vendor_id: scope.vendorUserId } }
              : {}),
        },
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
      rows = await dbtx.productCollection.findMany({
        where: scope.vendorUserId
          ? { products: { some: { product: { vendor_id: scope.vendorUserId, status: 'PUBLISHED' } } } }
          : { is_featured: true },
        orderBy: [{ is_featured: 'desc' }, { created_at: 'desc' }],
        take: limit,
        select: { id: true, name: true, slug: true, description: true, is_featured: true },
      });
      break;
    case 'services': {
      const plan = planProductQuery(
        querySchema.parse({ ...(node.query ?? { source: 'services', sort: 'newest', limit, offset: 0 }), source: 'services' }),
        { vendorId: scope.vendorId, vendorUserId: scope.vendorUserId, categoryId: scope.categoryId }
      );
      rows = await dbtx.product.findMany({ where: plan.where, orderBy: plan.orderBy, take: limit, skip: plan.skip, select: SERVICE_CARD_SELECT });
      break;
    }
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
export function defaultQueryForWidget(nodeOrType: BuilderNode | string): BuilderQueryInput {
  const type = typeof nodeOrType === 'string' ? nodeOrType : nodeOrType.type;
  switch (type) {
    case 'best_sellers': return baseQuery('sales');
    case 'new_arrivals': return baseQuery('newest');
    case 'featured_products': return { ...baseQuery('popularity'), featuredOnly: true };
    case 'flash_sale': return baseQuery('popularity');
    case 'service_list': return { source: 'services', sort: 'newest', limit: 6, offset: 0 };
    default: return baseQuery('newest');
  }
}

type BuilderQueryInput = {
  source: 'products' | 'services'; sort: 'newest' | 'sales' | 'popularity'; limit: number; offset: number; featuredOnly?: boolean;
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

// ---- Whole-store design bundles (B3, 2026-12-20) ---------------------------
//
// §30 shipped single-document export/import. This is the whole DESIGN of a
// storefront — its documents, reusable components and theme — in one bundle,
// so a merchant can back up a store design or carry it between environments.
// Imports re-sanitize every tree through the same path as a normal save: a
// bundle can never smuggle in a widget, style or URL that a live edit would
// reject. Documents and components upsert by slug, so re-importing a bundle
// updates rather than duplicates.

export const DESIGN_SCHEMA = 'windels.builder.design/1';
const MAX_BUNDLE_ITEMS = 200;

export async function exportDesign(actor: BuilderActor, opts: { vendorId?: number | null } = {}) {
  const vendorId = resolveTargetVendor(actor, opts.vendorId);
  assertCan(actor, 'export', { vendorId });
  return withFreshTenantContext(builderPublicContext(), async (dbtx) => {
    const documents = await dbtx.builderDocument.findMany({
      where: { vendor_id: vendorId, status: { not: 'ARCHIVED' } },
      orderBy: { id: 'asc' },
      take: MAX_BUNDLE_ITEMS,
    });
    const components = await dbtx.builderComponent.findMany({
      where: { vendor_id: vendorId },
      orderBy: { id: 'asc' },
      take: MAX_BUNDLE_ITEMS,
    });
    const theme = await dbtx.builderTheme.findFirst({ where: { vendor_id: vendorId } });
    return {
      schema: DESIGN_SCHEMA,
      vendorId,
      exportedAt: new Date().toISOString(),
      theme: theme
        ? {
            name: theme.name,
            colors: theme.colors,
            typography: theme.typography,
            breakpoints: theme.breakpoints,
            customCss: theme.custom_css,
          }
        : null,
      components: components.map((c) => ({
        name: c.name,
        slug: c.slug,
        category: c.category,
        tree: c.tree,
      })),
      documents: documents.map((d) => ({
        kind: d.kind,
        status: d.status,
        slug: d.slug,
        title: d.title,
        // The published tree is the design of record; drafts carry unpublished work.
        tree: d.published_tree ?? d.draft_tree,
        draftTree: d.draft_tree,
        seo: d.seo,
        settings: d.settings,
        conditions: d.conditions,
        isTemplate: d.is_template,
      })),
    };
  });
}

export interface DesignImportSummary {
  themeSaved: boolean;
  componentsSaved: number;
  documentsCreated: number;
  documentsUpdated: number;
  removed: number;
}

/**
 * Import a whole-store design bundle. Every document/component tree is
 * re-sanitized via the normal save path (§30 import-smuggling rule). With
 * `replace: true` the store's documents and components that are NOT in the
 * bundle are removed afterwards, so a bundle becomes the exact design state.
 */
export async function importDesign(
  actor: BuilderActor,
  payload: Record<string, unknown>,
  opts: { vendorId?: number | null; replace?: boolean } = {},
): Promise<DesignImportSummary> {
  if (payload?.schema !== DESIGN_SCHEMA) {
    throw createError(400, 'UNSUPPORTED_IMPORT', `Only ${DESIGN_SCHEMA} bundles can be imported`);
  }
  const vendorId = resolveTargetVendor(actor, opts.vendorId);
  assertCan(actor, 'import', { vendorId });
  const bundleDocs = (Array.isArray(payload.documents) ? payload.documents : []).slice(0, MAX_BUNDLE_ITEMS);
  const bundleComponents = (Array.isArray(payload.components) ? payload.components : []).slice(0, MAX_BUNDLE_ITEMS);
  const summary: DesignImportSummary = {
    themeSaved: false,
    componentsSaved: 0,
    documentsCreated: 0,
    documentsUpdated: 0,
    removed: 0,
  };

  if (payload.theme && typeof payload.theme === 'object') {
    const t = payload.theme as Record<string, unknown>;
    await saveTheme(actor, {
      vendorId,
      name: typeof t.name === 'string' ? t.name : undefined,
      colors: t.colors,
      typography: t.typography,
      breakpoints: t.breakpoints,
      // Custom CSS is developer-only: a bundle may carry it, but saveTheme
      // still gates it through write_custom_css for the importing actor.
      ...(typeof t.customCss === 'string' ? { customCss: t.customCss } : {}),
    });
    summary.themeSaved = true;
  }

  const keptComponentSlugs = new Set<string>();
  for (const raw of bundleComponents) {
    const c = raw as Record<string, unknown>;
    if (!c || typeof c !== 'object') continue;
    const slug = slugify(String(c.slug ?? c.name ?? '')) || `component-${Date.now().toString(36)}`;
    keptComponentSlugs.add(slug);
    const existing = await withFreshTenantContext(builderPublicContext(), (dbtx) =>
      dbtx.builderComponent.findFirst({ where: { vendor_id: vendorId, slug } }),
    );
    await saveComponent(actor, {
      ...(existing ? { id: existing.id } : {}),
      name: String(c.name ?? slug).slice(0, 160),
      slug,
      tree: c.tree,
      category: typeof c.category === 'string' ? c.category : undefined,
      vendorId,
    });
    summary.componentsSaved += 1;
  }

  const keptDocumentKeys = new Set<string>();
  for (const raw of bundleDocs) {
    const d = raw as Record<string, unknown>;
    if (!d || typeof d !== 'object') continue;
    const kind = String(d.kind ?? 'PAGE');
    const slug = slugify(String(d.slug ?? d.title ?? 'imported')) || `imported-${Date.now().toString(36)}`;
    keptDocumentKeys.add(`${kind}:${slug}`);
    const existing = await withFreshTenantContext(builderPublicContext(), (dbtx) =>
      dbtx.builderDocument.findFirst({ where: { vendor_id: vendorId, kind: kind as never, slug } }),
    );
    let docId: number;
    if (existing) {
      docId = existing.id;
      summary.documentsUpdated += 1;
    } else {
      const created = await createDocument(actor, {
        kind: kind as BuilderDocumentKindName,
        title: String(d.title ?? slug).slice(0, 200),
        slug,
        vendorId,
      });
      docId = created.id;
      summary.documentsCreated += 1;
    }
    await saveDraft(actor, docId, {
      tree: d.draftTree ?? d.tree,
      seo: d.seo as Record<string, unknown> | undefined,
      settings: (d.settings ?? {}) as Record<string, unknown>,
      conditions: Array.isArray(d.conditions) ? d.conditions : undefined,
    });
  }

  if (opts.replace) {
    const staleDocs = await withFreshTenantContext(builderPublicContext(), (dbtx) =>
      dbtx.builderDocument.findMany({
        where: { vendor_id: vendorId, is_template: false, status: { not: 'ARCHIVED' } },
        select: { id: true, kind: true, slug: true },
        take: MAX_BUNDLE_ITEMS * 2,
      }),
    );
    for (const stale of staleDocs) {
      if (keptDocumentKeys.has(`${stale.kind}:${stale.slug}`)) continue;
      await deleteDocument(actor, stale.id);
      summary.removed += 1;
    }
    const staleComponents = await withFreshTenantContext(builderPublicContext(), (dbtx) =>
      dbtx.builderComponent.findMany({ where: { vendor_id: vendorId, is_shared: false }, select: { id: true, slug: true } }),
    );
    for (const stale of staleComponents) {
      if (keptComponentSlugs.has(stale.slug)) continue;
      await deleteComponent(actor, stale.id);
      summary.removed += 1;
    }
  }

  await audit(actor, 'builder_design_imported', vendorId ?? 0, {
    ...summary,
    replace: opts.replace === true,
  });
  return summary;
}

// ---- Storefront-wide document search (B3, 2026-12-20) ----------------------
//
// §30-era finding: the builder could list documents but not search across
// them. Search covers title, slug, SEO fields and the visible text of every
// node tree — all document kinds at once (pages, popups, chrome, blog posts),
// which is what "storefront-wide" means here.

/** Flatten a builder node tree to its visible text (props.text etc.). */
function collectTreeText(node: unknown, out: string[] = []): string[] {
  if (node == null) return out;
  if (typeof node === 'string') {
    out.push(node);
    return out;
  }
  if (Array.isArray(node)) {
    for (const item of node) collectTreeText(item, out);
    return out;
  }
  if (typeof node === 'object') {
    const obj = node as Record<string, unknown>;
    for (const key of ['text', 'content', 'label', 'heading', 'title', 'alt']) {
      if (typeof obj[key] === 'string') out.push(obj[key] as string);
    }
    for (const value of Object.values(obj)) {
      if (value && typeof value === 'object') collectTreeText(value, out);
    }
  }
  return out;
}

function documentSearchBlob(row: { title: string; slug: string; seo: unknown; tree: unknown }): string {
  return `${row.title} ${row.slug} ${JSON.stringify(row.seo ?? {})} ${collectTreeText(row.tree).join(' ')}`.toLowerCase();
}

function searchSnippet(text: string, needle: string, radius = 70): string {
  const idx = text.indexOf(needle);
  if (idx < 0) return text.slice(0, radius * 2).trim();
  const start = Math.max(0, idx - radius);
  return text.slice(start, idx + needle.length + radius).trim();
}

export interface DocumentSearchHit {
  id: number;
  kind: string;
  slug: string;
  title: string;
  status: string;
  snippet: string;
}

/**
 * Studio search across ALL of an actor's storefront documents (every kind and
 * status). The same matcher as the public search, scoped by the actor rules.
 */
export async function searchDocuments(
  actor: BuilderActor,
  q: string,
  opts: { vendorId?: number; kind?: string; take?: number } = {},
): Promise<DocumentSearchHit[]> {
  assertCan(actor, 'view', null);
  const needle = q.trim().toLowerCase().slice(0, 120);
  if (!needle) return [];
  return withFreshTenantContext(builderPublicContext(), async (dbtx) => {
    const rows = await dbtx.builderDocument.findMany({
      where: {
        ...(opts.kind ? { kind: opts.kind as never } : {}),
        ...(actor.role === 'ADMIN' || actor.role === 'SUPER_ADMIN' || actor.role === 'DEVELOPER'
          ? opts.vendorId
            ? { vendor_id: opts.vendorId }
            : {}
          : { OR: [{ vendor_id: { in: actor.vendorIds } }, { is_shared: true }] }),
      },
      orderBy: { updated_at: 'desc' },
      take: 300,
    });
    return rows
      .filter((row) => documentSearchBlob({ title: row.title, slug: row.slug, seo: row.seo, tree: row.draft_tree }).includes(needle))
      .slice(0, opts.take ?? 20)
      .map((row) => {
        const blob = documentSearchBlob({ title: row.title, slug: row.slug, seo: row.seo, tree: row.draft_tree });
        return {
          id: row.id,
          kind: row.kind,
          slug: row.slug,
          title: row.title,
          status: row.status,
          snippet: searchSnippet(blob, needle),
        };
      });
  });
}

/**
 * Public storefront-wide search over a store's PUBLISHED documents. Scoped to
 * one storefront (vendor_id) so the cross-store isolation rule holds: a search
 * never returns another store's pages. Marketplace-wide documents (vendor_id
 * NULL) are searched with vendorId omitted.
 */
export async function searchStorefrontDocuments(input: {
  vendorId?: number | null;
  q: string;
  kind?: string;
  take?: number;
}): Promise<{ query: string; hits: DocumentSearchHit[] }> {
  const needle = input.q.trim().toLowerCase().slice(0, 120);
  if (!needle) return { query: input.q.trim(), hits: [] };
  return withFreshTenantContext(builderPublicContext(), async (dbtx) => {
    const rows = await dbtx.builderDocument.findMany({
      where: {
        vendor_id: input.vendorId ?? null,
        status: 'PUBLISHED',
        is_template: false,
        ...(input.kind ? { kind: input.kind as never } : {}),
      },
      orderBy: { published_at: 'desc' },
      take: 300,
    });
    const hits = rows
      .map((row): DocumentSearchHit | null => {
        const blob = documentSearchBlob({
          title: row.title,
          slug: row.slug,
          seo: row.seo,
          tree: row.published_tree ?? row.draft_tree,
        });
        return blob.includes(needle)
          ? {
              id: row.id,
              kind: row.kind,
              slug: row.slug,
              title: row.title,
              status: row.status,
              snippet: searchSnippet(blob, needle),
            }
          : null;
      })
      .filter((hit): hit is DocumentSearchHit => hit !== null)
      .slice(0, input.take ?? 20);
    return { query: input.q.trim(), hits };
  });
}

// ---- Scheduled publishing (B3, 2026-12-20) ---------------------------------
//
// A validated draft can be scheduled to publish at a future instant. The
// schedule is validated eagerly (fail fast at scheduling time) and again at
// publish time by runScheduledPublishSweep — a draft that broke after
// scheduling must never go live. The sweep publishes as the SCHEDULING user,
// so the permission rules are re-checked as the person who asked for it.

export async function runScheduledPublishSweep(): Promise<{ due: number; published: number; cancelled: number }> {
  const now = new Date();
  const due = await withFreshTenantContext(builderPublicContext(), (dbtx) =>
    dbtx.builderDocument.findMany({
      where: { scheduled_at: { not: null, lte: now } },
      orderBy: { scheduled_at: 'asc' },
      take: 25,
    }),
  );
  let published = 0;
  let cancelled = 0;
  for (const row of due) {
    const validation = validateTreeForPublish(row.draft_tree);
    if (!validation.ok) {
      await cancelScheduledPublish(row.id, { reason: 'PUBLISH_VALIDATION_FAILED', issues: validation.issues });
      cancelled += 1;
      continue;
    }
    try {
      const actor = await actorForScheduled(row.scheduled_by, row.vendor_id);
      await publishDocument(actor, row.id, { label: 'Scheduled publish' });
      published += 1;
    } catch (error) {
      const status = (error as { status?: number }).status;
      if (status === 403 || status === 422 || status === 404) {
        // Deterministic refusal (permission revoked, document gone, validation
        // raced): cancel so the schedule does not fail forever. Transient
        // errors fall through and are retried on the next sweep.
        await cancelScheduledPublish(row.id, { reason: String((error as { code?: string }).code ?? status ?? 'SCHEDULE_REFUSED') });
        cancelled += 1;
      }
    }
  }
  return { due: due.length, published, cancelled };
}

async function actorForScheduled(scheduledBy: number | null, vendorId: number | null): Promise<BuilderActor> {
  if (!scheduledBy) {
    throw Object.assign(createError(404, 'SCHEDULER_NOT_FOUND', 'The scheduling account no longer exists'), {});
  }
  const role = await withFreshTenantContext(authIdentityContext(), async (dbtx) => {
    const user = await dbtx.user.findUnique({ where: { id: scheduledBy }, select: { role: { select: { name: true } } } });
    return user ? user.role.name : null;
  });
  if (!role) {
    throw Object.assign(createError(404, 'SCHEDULER_NOT_FOUND', 'The scheduling account no longer exists'), {});
  }
  return resolveActor(scheduledBy, role);
}

async function cancelScheduledPublish(id: number, metadata: Record<string, unknown>): Promise<void> {
  await withFreshTenantContext(builderPublicContext(), async (dbtx) => {
    await dbtx.builderDocument.update({
      where: { id },
      data: { scheduled_at: null, scheduled_by: null },
    });
    await createAuditLog({
      role: 'SYSTEM',
      actionType: 'builder_document_schedule_cancelled',
      entityType: 'builder_document',
      entityId: id,
      metadata,
    }).catch(() => undefined);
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
export async function renderChrome(
  vendorId: number | null,
  context: Partial<VisibilityContext> = {},
  storeSlug?: string,
): Promise<{
  header: RenderedDocument | null; footer: RenderedDocument | null;
}> {
  const effectiveVendorId = await withFreshTenantContext(builderPublicContext(), (dbtx) =>
    resolveStoreVendorProfileId(dbtx, vendorId, storeSlug)
  );
  if (effectiveVendorId === 'NOT_FOUND') {
    return { header: null, footer: null };
  }
  const load = async (kind: 'HEADER' | 'FOOTER') => {
    for (const owner of [effectiveVendorId, null]) {
      if (owner === null && effectiveVendorId === null) continue;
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
  const header = await load('HEADER');
  const footer = await load('FOOTER');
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
export async function listActivePopups(
  vendorId: number | null,
  context: Partial<VisibilityContext> = {},
  storeSlug?: string,
): Promise<ActivePopup[]> {
  const effectiveVendorId = await withFreshTenantContext(builderPublicContext(), (dbtx) =>
    resolveStoreVendorProfileId(dbtx, vendorId, storeSlug)
  );
  if (effectiveVendorId === 'NOT_FOUND') return [];
  const rows = await withFreshTenantContext(builderPublicContext(), async (dbtx) =>
    dbtx.builderDocument.findMany({
      where: { kind: 'POPUP', status: 'PUBLISHED', vendor_id: effectiveVendorId },
      orderBy: { updated_at: 'desc' },
      take: 10,
    })
  );

  const visibility: VisibilityContext = { authenticated: false, device: 'desktop', vendorId: effectiveVendorId, ...context };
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
      data: await resolveTreeData(pruned, { vendorId: effectiveVendorId, vendorUserId: await storeOwnerUserId(effectiveVendorId) }),
    });
  }
  return popups;
}
