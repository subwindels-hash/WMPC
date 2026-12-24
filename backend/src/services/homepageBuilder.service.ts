/**
 * Homepage Builder: draft, preview, publish, schedule and restore the public
 * marketplace homepage.
 *
 * It stores its work in the visual builder's existing tables — one HOME
 * `BuilderDocument` for the layout, `BuilderDocumentVersion` for published
 * history and `BuilderComponent` for reusable section templates.
 */
import type { Prisma } from '@prisma/client';
import { withTenantContext } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';
import { activateHomepage, homepagePlatformContext } from './storefront.service.js';
import { resolveSectionData } from './homepageData.service.js';
import { defaultLayout, layoutSchema, sectionSchema, type HomepageLayout } from './homepageLayout.schema.js';

export const HOMEPAGE_DOCUMENT_SLUG = 'wmpc-homepage';
export const HOMEPAGE_TEMPLATE_CATEGORY = 'homepage-section';
export const HOMEPAGE_PERMISSION = 'homepage';
const AUDIT_ENTITY = 'homepage_layout';

export interface HomepageActor { userId: number; role: string }
type Tx = Prisma.TransactionClient;
interface Schedule { publishAt: string; revertAt: string | null; layout: HomepageLayout; by: number }
interface Revert { at: string; versionId: number | null; by: number }
interface State { schedule?: Schedule | null; revert?: Revert | null }

const json = (value: unknown) => value as Prisma.InputJsonValue;
const run = <T>(fn: (tx: Tx) => Promise<T>) => withTenantContext(homepagePlatformContext(), fn);

export function parseLayout(input: unknown): HomepageLayout {
  const parsed = layoutSchema.safeParse(input);
  if (parsed.success) return parsed.data;
  const issue = parsed.error.issues[0];
  throw createError(400, 'INVALID_LAYOUT', `${issue?.path.join('.') || 'layout'}: ${issue?.message}`);
}

const marketplaceRow = (tx: Tx) =>
  tx.homepage.findFirst({ where: { template: 'MARKETPLACE', is_archived: false }, orderBy: [{ is_default: 'desc' }, { id: 'asc' }] });

async function document(tx: Tx, actor?: HomepageActor) {
  const where = { vendor_id: null, kind: 'HOME' as const, slug: HOMEPAGE_DOCUMENT_SLUG };
  const existing = await tx.builderDocument.findFirst({ where });
  if (existing) return existing;
  // The (vendor, kind, slug) index does not cover NULL vendors, so serialise creation.
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('wmpc:homepage-builder'))`;
  const raced = await tx.builderDocument.findFirst({ where });
  if (raced) return raced;
  const row = await marketplaceRow(tx);
  return tx.builderDocument.create({
    data: { ...where, tenant_id: null, title: 'Marketplace homepage', draft_tree: json(defaultLayout(row?.config)), created_by: actor?.userId ?? null },
  });
}

const lock = (tx: Tx) => tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('wmpc:homepage-builder'))`;

function audit(tx: Tx, userId: number, role: string | null, action: string, entityId: number, metadata: Record<string, unknown> = {}) {
  return tx.auditLog.create({ data: { user_id: userId, role, tenant_id: null, action_type: action, entity_type: AUDIT_ENTITY, entity_id: entityId, metadata: json(metadata) } });
}

/** What changed between two layouts, for the audit trail. */
export function describeChanges(before: HomepageLayout | null, after: HomepageLayout) {
  const old = new Map((before?.sections ?? []).map((s) => [s.id, s]));
  const next = new Map(after.sections.map((s) => [s.id, s]));
  const label = (s: HomepageLayout['sections'][number]) => `${s.type}:${s.id}`;
  return {
    added: after.sections.filter((s) => !old.has(s.id)).map(label),
    removed: (before?.sections ?? []).filter((s) => !next.has(s.id)).map(label),
    changed: after.sections.filter((s) => old.has(s.id) && JSON.stringify(old.get(s.id)) !== JSON.stringify(s)).map(label),
    reordered: JSON.stringify([...old.keys()].filter((id) => next.has(id))) !== JSON.stringify([...next.keys()].filter((id) => old.has(id))),
    footerChanged: !!before && JSON.stringify(before.footer) !== JSON.stringify(after.footer),
    headerChanged: !!before && JSON.stringify(before.header) !== JSON.stringify(after.header),
  };
}

const read = (tree: unknown) => { const p = layoutSchema.safeParse(tree); return p.success ? p.data : null; };

export async function getState() {
  return run(async (tx) => {
    const doc = await document(tx);
    const state = (doc.settings ?? {}) as State;
    const active = await tx.homepage.findFirst({ where: { is_active: true, is_archived: false }, select: { template: true, name: true } });
    const published = doc.status === 'PUBLISHED' ? read(doc.published_tree) : null;
    const draft = read(doc.draft_tree) ?? defaultLayout(null);
    return {
      draft, revision: doc.draft_revision, updatedAt: doc.updated_at,
      published: !!published, publishedAt: published ? doc.published_at : null,
      hasUnpublishedChanges: !published || JSON.stringify(published) !== JSON.stringify(draft),
      schedule: state.schedule ? { publishAt: state.schedule.publishAt, revertAt: state.schedule.revertAt } : null,
      revertAt: state.revert?.at ?? null,
      activeTemplate: active?.template ?? 'MARKETPLACE',
    };
  });
}

export async function saveDraft(actor: HomepageActor, input: unknown, revision: number) {
  const layout = parseLayout(input);
  return run(async (tx) => {
    const doc = await document(tx, actor);
    const saved = await tx.builderDocument.updateMany({
      where: { id: doc.id, draft_revision: revision },
      data: { draft_tree: json(layout), draft_revision: { increment: 1 } },
    });
    if (!saved.count) throw createError(409, 'DRAFT_CHANGED', 'Someone else saved this homepage. Reload before saving again.');
    await audit(tx, actor.userId, actor.role, 'homepage_draft_saved', doc.id, describeChanges(read(doc.draft_tree), layout));
    return { revision: revision + 1, layout };
  });
}

export async function preview(input: unknown) {
  const layout = parseLayout(input);
  return { layout, data: await resolveSectionData(layout) };
}

/** Records a version and makes `layout` live. Call inside the lock. */
async function applyPublish(tx: Tx, docId: number, layout: HomepageLayout, userId: number, label: string | null, restoredFrom: number | null = null) {
  const latest = await tx.builderDocumentVersion.findFirst({ where: { document_id: docId }, orderBy: { version: 'desc' }, select: { version: true } });
  const version = await tx.builderDocumentVersion.create({
    data: { tenant_id: null, document_id: docId, version: (latest?.version ?? 0) + 1, label, tree: json(layout), created_by: userId, restored_from: restoredFrom },
  });
  await tx.builderDocument.update({ where: { id: docId }, data: { published_tree: json(layout), status: 'PUBLISHED', published_by: userId, published_at: new Date() } });
  return version;
}

/** The builder renders on the Marketplace template, so publishing switches to it. */
async function activateMarketplace(userId: number) {
  const row = await run(marketplaceRow);
  if (!row) throw createError(409, 'NO_MARKETPLACE_HOMEPAGE', 'The Marketplace homepage template is missing. Seed or restore it before publishing.');
  if (!row.is_active) await activateHomepage(row.id, userId);
}

export async function publish(actor: HomepageActor, revision: number, label?: string) {
  await activateMarketplace(actor.userId);
  const result = await run(async (tx) => {
    await lock(tx);
    const doc = await document(tx, actor);
    if (doc.draft_revision !== revision) throw createError(409, 'DRAFT_CHANGED', 'The saved draft has changed. Reload before publishing.');
    const layout = parseLayout(doc.draft_tree);
    const version = await applyPublish(tx, doc.id, layout, actor.userId, label?.trim().slice(0, 120) || null);
    // A manual publish overrides a pending "switch back" from an earlier schedule.
    const state = (doc.settings ?? {}) as State;
    await tx.builderDocument.update({ where: { id: doc.id }, data: { settings: json({ ...state, revert: null }) } });
    await audit(tx, actor.userId, actor.role, 'homepage_published', doc.id, { version: version.version, ...describeChanges(read(doc.published_tree), layout) });
    return { version: version.version };
  });
  clearPublicLayoutCache();
  return result;
}

/** Back to the built-in Marketplace layout. Draft and history are kept. */
export async function unpublish(actor: HomepageActor) {
  await run(async (tx) => {
    await lock(tx);
    const doc = await document(tx, actor);
    const state = (doc.settings ?? {}) as State;
    await tx.builderDocument.update({ where: { id: doc.id }, data: { status: 'UNPUBLISHED', settings: json({ ...state, revert: null }) } });
    await audit(tx, actor.userId, actor.role, 'homepage_unpublished', doc.id);
  });
  clearPublicLayoutCache();
  return { published: false };
}

export async function listVersions() {
  return run(async (tx) => {
    const doc = await document(tx);
    const rows = await tx.builderDocumentVersion.findMany({ where: { document_id: doc.id }, orderBy: { version: 'desc' }, take: 50, select: { id: true, version: true, label: true, created_at: true, created_by: true, restored_from: true } });
    const names = await userNames(tx, rows.map((r) => r.created_by));
    return rows.map((r) => ({ id: r.id, version: r.version, label: r.label, createdAt: r.created_at, by: names.get(r.created_by ?? 0) ?? null }));
  });
}

async function userNames(tx: Tx, ids: Array<number | null>) {
  const rows = await tx.user.findMany({ where: { id: { in: [...new Set(ids.filter((id): id is number => !!id))] } }, select: { id: true, first_name: true, last_name: true } });
  return new Map(rows.map((u) => [u.id, `${u.first_name} ${u.last_name}`]));
}

/** Loads an earlier version into the draft; `publishNow` also makes it live. */
export async function restoreVersion(actor: HomepageActor, versionId: number, publishNow: boolean) {
  if (publishNow) await activateMarketplace(actor.userId);
  const result = await run(async (tx) => {
    await lock(tx);
    const doc = await document(tx, actor);
    const version = await tx.builderDocumentVersion.findFirst({ where: { id: versionId, document_id: doc.id } });
    if (!version) throw createError(404, 'VERSION_NOT_FOUND', 'That version does not exist');
    const layout = parseLayout(version.tree);
    const state = (doc.settings ?? {}) as State;
    const updated = await tx.builderDocument.update({
      where: { id: doc.id },
      data: { draft_tree: json(layout), draft_revision: { increment: 1 }, ...(publishNow ? { settings: json({ ...state, revert: null }) } : {}) },
    });
    if (publishNow) await applyPublish(tx, doc.id, layout, actor.userId, `Restored version ${version.version}`, version.id);
    await audit(tx, actor.userId, actor.role, publishNow ? 'homepage_version_restored_live' : 'homepage_version_restored_to_draft', doc.id, { version: version.version });
    return { revision: updated.draft_revision, layout };
  });
  clearPublicLayoutCache();
  return result;
}

export async function setSchedule(actor: HomepageActor, input: { publishAt: Date; revertAt: Date | null; revision: number }) {
  const now = Date.now();
  if (input.publishAt.getTime() <= now) throw createError(400, 'INVALID_SCHEDULE', 'Choose a publish time in the future.');
  if (input.revertAt && input.revertAt <= input.publishAt) throw createError(400, 'INVALID_SCHEDULE', 'The end time must be after the publish time.');
  return run(async (tx) => {
    await lock(tx);
    const doc = await document(tx, actor);
    if (doc.draft_revision !== input.revision) throw createError(409, 'DRAFT_CHANGED', 'The saved draft has changed. Reload before scheduling.');
    // The schedule keeps its own copy, so later draft edits do not go live by surprise.
    const schedule: Schedule = { publishAt: input.publishAt.toISOString(), revertAt: input.revertAt?.toISOString() ?? null, layout: parseLayout(doc.draft_tree), by: actor.userId };
    await tx.builderDocument.update({ where: { id: doc.id }, data: { settings: json({ ...(doc.settings as State), schedule }) } });
    await audit(tx, actor.userId, actor.role, 'homepage_scheduled', doc.id, { publishAt: schedule.publishAt, revertAt: schedule.revertAt });
    return { publishAt: schedule.publishAt, revertAt: schedule.revertAt };
  });
}

export async function cancelSchedule(actor: HomepageActor) {
  return run(async (tx) => {
    await lock(tx);
    const doc = await document(tx, actor);
    await tx.builderDocument.update({ where: { id: doc.id }, data: { settings: json({}) } });
    await audit(tx, actor.userId, actor.role, 'homepage_schedule_cancelled', doc.id);
    return { cancelled: true };
  });
}

/** Publishes or ends due schedules. Safe to run from several processes at once. */
export async function runHomepageSchedule(now = new Date()) {
  const due = (value?: string | null) => !!value && Date.parse(value) <= now.getTime();
  const peek = await run(async (tx) => {
    const doc = await tx.builderDocument.findFirst({ where: { vendor_id: null, kind: 'HOME', slug: HOMEPAGE_DOCUMENT_SLUG }, select: { settings: true } });
    return (doc?.settings ?? {}) as State;
  });
  if (!due(peek.schedule?.publishAt) && !due(peek.revert?.at)) return { published: false, reverted: false };
  if (due(peek.schedule?.publishAt)) await activateMarketplace(peek.schedule!.by);

  const result = await run(async (tx) => {
    await lock(tx);
    const doc = await document(tx);
    const state = { ...((doc.settings ?? {}) as State) };
    const out = { published: false, reverted: false };
    if (state.schedule && due(state.schedule.publishAt)) {
      const previous = doc.status === 'PUBLISHED'
        ? await tx.builderDocumentVersion.findFirst({ where: { document_id: doc.id }, orderBy: { version: 'desc' }, select: { id: true } })
        : null;
      const { layout, revertAt, by } = state.schedule;
      const version = await applyPublish(tx, doc.id, parseLayout(layout), by, 'Scheduled publication');
      state.schedule = null;
      state.revert = revertAt ? { at: revertAt, versionId: previous?.id ?? null, by } : null;
      await audit(tx, by, null, 'homepage_scheduled_publish', doc.id, { version: version.version });
      out.published = true;
    }
    if (state.revert && due(state.revert.at)) {
      const { versionId, by } = state.revert;
      const version = versionId ? await tx.builderDocumentVersion.findFirst({ where: { id: versionId, document_id: doc.id } }) : null;
      if (version) await applyPublish(tx, doc.id, parseLayout(version.tree), by, `Schedule ended, back to version ${version.version}`, version.id);
      else await tx.builderDocument.update({ where: { id: doc.id }, data: { status: 'UNPUBLISHED' } });
      state.revert = null;
      await audit(tx, by, null, 'homepage_scheduled_end', doc.id, { version: version?.version ?? null });
      out.reverted = true;
    }
    await tx.builderDocument.update({ where: { id: doc.id }, data: { settings: json(state) } });
    return out;
  });
  clearPublicLayoutCache();
  return result;
}

// ---- Public read -----------------------------------------------------------

const PUBLIC_TTL_MS = 30_000;
let publicCache: { at: number; value: PublicLayout | null } | null = null;
export interface PublicLayout { header: HomepageLayout['header']; footer: HomepageLayout['footer']; sections: HomepageLayout['sections']; data: Record<string, unknown[]> }

export function clearPublicLayoutCache() { publicCache = null; }

/** Sections visitors may see now: hidden and out-of-window ones never leave the server. */
export function visibleSections(layout: HomepageLayout, now = new Date()) {
  const t = now.getTime();
  return layout.sections.filter((s) => !s.hidden && (!s.startsAt || Date.parse(s.startsAt) <= t) && (!s.endsAt || Date.parse(s.endsAt) > t));
}

export async function publicLayout(): Promise<PublicLayout | null> {
  if (publicCache && Date.now() - publicCache.at < PUBLIC_TTL_MS) return publicCache.value;
  const layout = await run(async (tx) => {
    const doc = await tx.builderDocument.findFirst({ where: { vendor_id: null, kind: 'HOME', slug: HOMEPAGE_DOCUMENT_SLUG, status: 'PUBLISHED' }, select: { published_tree: true } });
    return doc ? read(doc.published_tree) : null;
  });
  let value: PublicLayout | null = null;
  if (layout) {
    const sections = visibleSections(layout);
    value = { header: layout.header, footer: layout.footer, sections, data: await resolveSectionData({ ...layout, sections }) };
  }
  publicCache = { at: Date.now(), value };
  return value;
}

// ---- Reusable section templates -------------------------------------------

export async function listTemplates() {
  return run(async (tx) => {
    const rows = await tx.builderComponent.findMany({ where: { vendor_id: null, category: HOMEPAGE_TEMPLATE_CATEGORY }, orderBy: { name: 'asc' }, take: 200 });
    return rows.flatMap((row) => {
      const parsed = sectionSchema.safeParse(row.tree);
      return parsed.success ? [{ id: row.id, name: row.name, section: parsed.data }] : [];
    });
  });
}

export async function saveTemplate(actor: HomepageActor, name: string, input: unknown) {
  const parsed = sectionSchema.safeParse(input);
  if (!parsed.success) throw createError(400, 'INVALID_LAYOUT', parsed.error.issues[0]?.message ?? 'Invalid section');
  const section = { ...parsed.data, startsAt: '', endsAt: '', hidden: false };
  return run(async (tx) => {
    await lock(tx);
    const slug = `homepage-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'section'}`;
    if (await tx.builderComponent.findFirst({ where: { vendor_id: null, slug } })) throw createError(409, 'TEMPLATE_EXISTS', 'A template with that name already exists');
    const row = await tx.builderComponent.create({ data: { tenant_id: null, vendor_id: null, name, slug, category: HOMEPAGE_TEMPLATE_CATEGORY, tree: json(section), created_by: actor.userId } });
    await audit(tx, actor.userId, actor.role, 'homepage_template_saved', row.id, { name });
    return { id: row.id, name, section };
  });
}

export async function deleteTemplate(actor: HomepageActor, id: number) {
  return run(async (tx) => {
    const removed = await tx.builderComponent.deleteMany({ where: { id, vendor_id: null, category: HOMEPAGE_TEMPLATE_CATEGORY } });
    if (!removed.count) throw createError(404, 'TEMPLATE_NOT_FOUND', 'Template not found');
    await audit(tx, actor.userId, actor.role, 'homepage_template_deleted', id);
    return { deleted: true };
  });
}

// ---- Audit trail and Admin access -----------------------------------------

export async function auditTrail() {
  return run(async (tx) => {
    const rows = await tx.auditLog.findMany({ where: { entity_type: AUDIT_ENTITY }, orderBy: { id: 'desc' }, take: 100, select: { id: true, user_id: true, action_type: true, metadata: true, created_at: true } });
    const names = await userNames(tx, rows.map((r) => r.user_id));
    return rows.map((r) => ({ id: r.id, action: r.action_type, by: names.get(r.user_id ?? 0) ?? null, at: r.created_at, changes: r.metadata }));
  });
}

export async function adminAccess() {
  return run(async (tx) => {
    const rows = await tx.permission.findMany({ where: { resource: HOMEPAGE_PERMISSION, role: { name: 'ADMIN' } }, select: { action: true } });
    return { edit: rows.some((r) => r.action === 'edit'), publish: rows.some((r) => r.action === 'publish') };
  });
}

/** Super Admin grants or withdraws the Admin role's homepage permissions. */
export async function setAdminAccess(actor: HomepageActor, access: { edit: boolean; publish: boolean }) {
  return run(async (tx) => {
    await lock(tx);
    const role = await tx.role.findUniqueOrThrow({ where: { name: 'ADMIN' }, select: { id: true } });
    // Publishing without editing would let an Admin ship drafts they cannot correct.
    const wanted = { edit: access.edit || access.publish, publish: access.publish };
    await tx.permission.deleteMany({ where: { role_id: role.id, resource: HOMEPAGE_PERMISSION } });
    const actions = (['edit', 'publish'] as const).filter((action) => wanted[action]);
    if (actions.length) await tx.permission.createMany({ data: actions.map((action) => ({ role_id: role.id, resource: HOMEPAGE_PERMISSION, action })) });
    const doc = await document(tx, actor);
    await audit(tx, actor.userId, actor.role, 'homepage_admin_access_changed', doc.id, wanted);
    return wanted;
  });
}
