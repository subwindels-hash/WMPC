/**
 * Website builder: draft, preview, publish, schedule and restore the public
 * homepage and other public pages.
 *
 * It stores its work in the visual builder's existing tables — one
 * `BuilderDocument` per page (HOME for the homepage, PAGE with a `page:` slug
 * for the rest), `BuilderDocumentVersion` for published history and
 * `BuilderComponent` for reusable section templates. The homepage document also
 * holds the site-wide header and footer.
 */
import type { Prisma } from '@prisma/client';
import { withTenantContext } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';
import { activateHomepage, homepagePlatformContext } from './storefront.service.js';
import { resolveSectionData } from './homepageData.service.js';
import {
  isSliderKey, sliderSchema, placementFor, publicSlider, SLIDER_PREFIX, type Slider, type PublicSlider, canReplaceContent, CUSTOM_SECTIONS, defaultLayout, HOME_PAGE, layoutSchema, sectionSchema, type HomepageLayout } from './homepageLayout.schema.js';

export const HOMEPAGE_DOCUMENT_SLUG = 'wmpc-homepage';
export const PAGE_SLUG_PREFIX = 'page:';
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

/** A page layout, or a saved slider when `page` is a `slider:` key. */
const schemaFor = (page: string) => (isSliderKey(page) ? sliderSchema : layoutSchema) as unknown as typeof layoutSchema;

export function parseLayout(input: unknown, page: string = HOME_PAGE): HomepageLayout {
  const parsed = schemaFor(page).safeParse(input);
  if (parsed.success) {
    if (!isSliderKey(page)) checkForPage(parsed.data, page);
    return parsed.data;
  }
  const issue = parsed.error.issues[0];
  throw createError(400, 'INVALID_LAYOUT', `${issue?.path.join('.') || 'layout'}: ${issue?.message}`);
}

function checkForPage(layout: HomepageLayout, page: string) {
  if (page === HOME_PAGE) return;
  // One title for every product or vendor would replace their own titles.
  if (page.includes('[') && Object.values(layout.page?.seo ?? {}).some(Boolean)) {
    throw createError(400, 'INVALID_LAYOUT', 'This page covers many items, which keep their own search titles.');
  }
  // Built-in widgets read the homepage's own data and only work there.
  const builtin = layout.sections.find((section) => !(CUSTOM_SECTIONS as readonly string[]).includes(section.type));
  if (builtin) throw createError(400, 'INVALID_LAYOUT', `The "${builtin.type}" section is only available on the homepage.`);
  if (layout.page?.mode === 'replace' && !canReplaceContent(page)) {
    throw createError(400, 'INVALID_LAYOUT', 'This page has working features, so its content cannot be replaced. Add sections above or below it.');
  }
}

const documentKey = (page: string) => {
  if (page === HOME_PAGE) return { vendor_id: null, kind: 'HOME' as const, slug: HOMEPAGE_DOCUMENT_SLUG };
  if (isSliderKey(page)) return { vendor_id: null, kind: 'SECTION' as const, slug: page };
  return { vendor_id: null, kind: 'PAGE' as const, slug: `${PAGE_SLUG_PREFIX}${page}` };
};
const pageOf = (slug: string) => {
  if (slug === HOMEPAGE_DOCUMENT_SLUG) return HOME_PAGE;
  return isSliderKey(slug) ? slug : slug.slice(PAGE_SLUG_PREFIX.length);
};
const EVERY_SLIDER = { kind: 'SECTION' as const, slug: { startsWith: SLIDER_PREFIX } };
const emptyLayout = () => layoutSchema.parse({ version: 1, sections: [], page: {} });

const marketplaceRow = (tx: Tx) =>
  tx.homepage.findFirst({ where: { template: 'MARKETPLACE', is_archived: false }, orderBy: [{ is_default: 'desc' }, { id: 'asc' }] });

async function document(tx: Tx, page: string, actor?: HomepageActor) {
  const where = documentKey(page);
  const existing = await tx.builderDocument.findFirst({ where });
  if (existing?.status === 'ARCHIVED') throw createError(404, 'SLIDER_NOT_FOUND', 'That slider was deleted');
  if (existing) return existing;
  // The (vendor, kind, slug) index does not cover NULL vendors, so serialise creation.
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('wmpc:homepage-builder'))`;
  const raced = await tx.builderDocument.findFirst({ where });
  if (raced) return raced;
  let draft: unknown = emptyLayout();
  if (page === HOME_PAGE) draft = defaultLayout((await marketplaceRow(tx))?.config);
  if (isSliderKey(page)) draft = sliderSchema.parse({ version: 1, name: 'New slider', slides: [] });
  return tx.builderDocument.create({
    data: { ...where, tenant_id: null, title: page === HOME_PAGE ? 'Marketplace homepage' : page, draft_tree: json(draft), created_by: actor?.userId ?? null },
  });
}

/** Reading a page never creates a document for it. */
const find = (tx: Tx, page: string) => tx.builderDocument.findFirst({ where: documentKey(page) });

const lock = (tx: Tx) => tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('wmpc:homepage-builder'))`;

function audit(tx: Tx, userId: number, role: string | null, action: string, entityId: number, metadata: Record<string, unknown> = {}) {
  return tx.auditLog.create({ data: { user_id: userId, role, tenant_id: null, action_type: action, entity_type: AUDIT_ENTITY, entity_id: entityId, metadata: json(metadata) } });
}

/** What changed between two layouts, for the audit trail. */
export function describeChanges(before: HomepageLayout | null, after: HomepageLayout) {
  // A slider's parts are its slides; a page's are its sections.
  const parts = (l: unknown) => ((l as HomepageLayout | null)?.sections ?? (l as Slider | null)?.slides ?? []) as Array<{ id: string; type?: string }>;
  const old = new Map(parts(before).map((s) => [s.id, s]));
  const next = new Map(parts(after).map((s) => [s.id, s]));
  const label = (s: { id: string; type?: string }) => `${s.type ?? 'slide'}:${s.id}`;
  return {
    added: parts(after).filter((s) => !old.has(s.id)).map(label),
    removed: parts(before).filter((s) => !next.has(s.id)).map(label),
    changed: parts(after).filter((s) => old.has(s.id) && JSON.stringify(old.get(s.id)) !== JSON.stringify(s)).map(label),
    reordered: JSON.stringify([...old.keys()].filter((id) => next.has(id))) !== JSON.stringify([...next.keys()].filter((id) => old.has(id))),
    footerChanged: !!before && JSON.stringify(before.footer) !== JSON.stringify(after.footer),
    headerChanged: !!before && JSON.stringify(before.header) !== JSON.stringify(after.header),
  };
}

const read = (tree: unknown, page: string = HOME_PAGE) => { const p = schemaFor(page).safeParse(tree); return p.success ? p.data : null; };

export async function getState(page: string = HOME_PAGE) {
  return run(async (tx) => {
    const doc = page === HOME_PAGE ? await document(tx, page) : await find(tx, page);
    const state = (doc?.settings ?? {}) as State;
    const active = await tx.homepage.findFirst({ where: { is_active: true, is_archived: false }, select: { template: true, name: true } });
    if (isSliderKey(page) && (!doc || doc.status === 'ARCHIVED')) throw createError(404, 'SLIDER_NOT_FOUND', 'That slider does not exist');
    const published = doc?.status === 'PUBLISHED' ? read(doc.published_tree, page) : null;
    const draft = (doc && read(doc.draft_tree, page)) ?? (page === HOME_PAGE ? defaultLayout(null) : emptyLayout());
    return {
      page, canReplace: page !== HOME_PAGE && canReplaceContent(page),
      draft, revision: doc?.draft_revision ?? 0, updatedAt: doc?.updated_at ?? null,
      published: !!published, publishedAt: published ? doc!.published_at : null,
      hasUnpublishedChanges: !published || JSON.stringify(published) !== JSON.stringify(draft),
      schedule: state.schedule ? { publishAt: state.schedule.publishAt, revertAt: state.schedule.revertAt } : null,
      revertAt: state.revert?.at ?? null,
      activeTemplate: active?.template ?? 'MARKETPLACE',
    };
  });
}

/** Every page the builder holds work for, for the dashboard list. */
export async function listPages() {
  return run(async (tx) => {
    const rows = await tx.builderDocument.findMany({
      where: { vendor_id: null, OR: [{ kind: 'HOME', slug: HOMEPAGE_DOCUMENT_SLUG }, { kind: 'PAGE', slug: { startsWith: PAGE_SLUG_PREFIX } }] },
      select: { slug: true, status: true, updated_at: true, published_at: true, settings: true },
      orderBy: { slug: 'asc' },
      take: 1000,
    });
    return rows.map((row) => ({
      page: pageOf(row.slug), published: row.status === 'PUBLISHED', updatedAt: row.updated_at,
      publishedAt: row.status === 'PUBLISHED' ? row.published_at : null,
      scheduledAt: ((row.settings ?? {}) as State).schedule?.publishAt ?? null,
    }));
  });
}

/** The saved sliders, newest work first. */
export async function listSliders() {
  return run(async (tx) => {
    const rows = await tx.builderDocument.findMany({
      where: { vendor_id: null, ...EVERY_SLIDER, status: { not: 'ARCHIVED' } },
      orderBy: { updated_at: 'desc' },
      take: 1000,
    });
    return rows.map((row) => {
      const draft = read(row.draft_tree, row.slug) as unknown as Slider | null;
      const published = row.status === 'PUBLISHED';
      return {
        key: row.slug, name: draft?.name ?? row.title, slides: draft?.slides.length ?? 0, placements: draft?.placements ?? [],
        published, hasUnpublishedChanges: !published || JSON.stringify(read(row.published_tree, row.slug)) !== JSON.stringify(draft),
        scheduled: !!(row.settings as State | null)?.schedule, updatedAt: row.updated_at,
      };
    });
  });
}

/** Deleting keeps the history for the audit trail but takes the slider off the site. */
export async function removeSlider(actor: HomepageActor, key: string) {
  if (!isSliderKey(key)) throw createError(400, 'INVALID_SLIDER', 'Only sliders can be deleted');
  await run(async (tx) => {
    await lock(tx);
    const doc = await document(tx, key, actor);
    await tx.builderDocument.update({ where: { id: doc.id }, data: { status: 'ARCHIVED', settings: json({}) } });
    await audit(tx, actor.userId, actor.role, 'homepage_slider_deleted', doc.id, { page: key });
  });
  clearPublicLayoutCache();
  return { deleted: true };
}

export async function saveDraft(actor: HomepageActor, input: unknown, revision: number, page: string = HOME_PAGE) {
  const layout = parseLayout(input, page);
  return run(async (tx) => {
    const doc = await document(tx, page, actor);
    const saved = await tx.builderDocument.updateMany({
      where: { id: doc.id, draft_revision: revision },
      data: { draft_tree: json(layout), draft_revision: { increment: 1 }, ...(isSliderKey(page) ? { title: (layout as unknown as Slider).name } : {}) },
    });
    if (!saved.count) throw createError(409, 'DRAFT_CHANGED', 'Someone else saved this page. Reload before saving again.');
    await audit(tx, actor.userId, actor.role, 'homepage_draft_saved', doc.id, { page, ...describeChanges(read(doc.draft_tree, page), layout) });
    return { revision: revision + 1, layout };
  });
}

export async function preview(input: unknown, page: string = HOME_PAGE) {
  const layout = parseLayout(input, page);
  if (isSliderKey(page)) return { layout, data: {} };
  return { layout, data: await sectionData(layout) };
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

export async function publish(actor: HomepageActor, revision: number, label?: string, page: string = HOME_PAGE) {
  if (page === HOME_PAGE) await activateMarketplace(actor.userId);
  const result = await run(async (tx) => {
    await lock(tx);
    const doc = await document(tx, page, actor);
    if (doc.draft_revision !== revision) throw createError(409, 'DRAFT_CHANGED', 'The saved draft has changed. Reload before publishing.');
    const layout = parseLayout(doc.draft_tree, page);
    const version = await applyPublish(tx, doc.id, layout, actor.userId, label?.trim().slice(0, 120) || null);
    // A manual publish overrides a pending "switch back" from an earlier schedule.
    const state = (doc.settings ?? {}) as State;
    await tx.builderDocument.update({ where: { id: doc.id }, data: { settings: json({ ...state, revert: null }) } });
    await audit(tx, actor.userId, actor.role, 'homepage_published', doc.id, { page, version: version.version, ...describeChanges(read(doc.published_tree, page), layout) });
    return { version: version.version };
  });
  clearPublicLayoutCache();
  return result;
}

/** Back to the built-in Marketplace layout. Draft and history are kept. */
export async function unpublish(actor: HomepageActor, page: string = HOME_PAGE) {
  await run(async (tx) => {
    await lock(tx);
    const doc = await document(tx, page, actor);
    const state = (doc.settings ?? {}) as State;
    await tx.builderDocument.update({ where: { id: doc.id }, data: { status: 'UNPUBLISHED', settings: json({ ...state, revert: null }) } });
    await audit(tx, actor.userId, actor.role, 'homepage_unpublished', doc.id, { page });
  });
  clearPublicLayoutCache();
  return { published: false };
}

export async function listVersions(page: string = HOME_PAGE) {
  return run(async (tx) => {
    const doc = await find(tx, page);
    if (!doc) return [];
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
export async function restoreVersion(actor: HomepageActor, versionId: number, publishNow: boolean, page: string = HOME_PAGE) {
  if (publishNow && page === HOME_PAGE) await activateMarketplace(actor.userId);
  const result = await run(async (tx) => {
    await lock(tx);
    const doc = await document(tx, page, actor);
    const version = await tx.builderDocumentVersion.findFirst({ where: { id: versionId, document_id: doc.id } });
    if (!version) throw createError(404, 'VERSION_NOT_FOUND', 'That version does not exist');
    const layout = parseLayout(version.tree, page);
    const state = (doc.settings ?? {}) as State;
    const updated = await tx.builderDocument.update({
      where: { id: doc.id },
      data: { draft_tree: json(layout), draft_revision: { increment: 1 }, ...(publishNow ? { settings: json({ ...state, revert: null }) } : {}) },
    });
    if (publishNow) await applyPublish(tx, doc.id, layout, actor.userId, `Restored version ${version.version}`, version.id);
    await audit(tx, actor.userId, actor.role, publishNow ? 'homepage_version_restored_live' : 'homepage_version_restored_to_draft', doc.id, { page, version: version.version });
    return { revision: updated.draft_revision, layout };
  });
  clearPublicLayoutCache();
  return result;
}

export async function setSchedule(actor: HomepageActor, input: { publishAt: Date; revertAt: Date | null; revision: number }, page: string = HOME_PAGE) {
  const now = Date.now();
  if (input.publishAt.getTime() <= now) throw createError(400, 'INVALID_SCHEDULE', 'Choose a publish time in the future.');
  if (input.revertAt && input.revertAt <= input.publishAt) throw createError(400, 'INVALID_SCHEDULE', 'The end time must be after the publish time.');
  return run(async (tx) => {
    await lock(tx);
    const doc = await document(tx, page, actor);
    if (doc.draft_revision !== input.revision) throw createError(409, 'DRAFT_CHANGED', 'The saved draft has changed. Reload before scheduling.');
    // The schedule keeps its own copy, so later draft edits do not go live by surprise.
    const schedule: Schedule = { publishAt: input.publishAt.toISOString(), revertAt: input.revertAt?.toISOString() ?? null, layout: parseLayout(doc.draft_tree, page), by: actor.userId };
    await tx.builderDocument.update({ where: { id: doc.id }, data: { settings: json({ ...(doc.settings as State), schedule }) } });
    await audit(tx, actor.userId, actor.role, 'homepage_scheduled', doc.id, { page, publishAt: schedule.publishAt, revertAt: schedule.revertAt });
    return { publishAt: schedule.publishAt, revertAt: schedule.revertAt };
  });
}

export async function cancelSchedule(actor: HomepageActor, page: string = HOME_PAGE) {
  return run(async (tx) => {
    await lock(tx);
    const doc = await document(tx, page, actor);
    await tx.builderDocument.update({ where: { id: doc.id }, data: { settings: json({}) } });
    await audit(tx, actor.userId, actor.role, 'homepage_schedule_cancelled', doc.id, { page });
    return { cancelled: true };
  });
}

/** Publishes or ends due schedules. Safe to run from several processes at once. */
export async function runHomepageSchedule(now = new Date()) {
  const due = (value?: string | null) => !!value && Date.parse(value) <= now.getTime();
  const rows = await run((tx) => tx.builderDocument.findMany({
    where: { vendor_id: null, OR: [{ kind: 'HOME', slug: HOMEPAGE_DOCUMENT_SLUG }, { kind: 'PAGE', slug: { startsWith: PAGE_SLUG_PREFIX } }, EVERY_SLIDER] },
    select: { slug: true, settings: true },
  }));
  const total = { published: false, reverted: false };
  for (const row of rows) {
    const state = (row.settings ?? {}) as State;
    if (!due(state.schedule?.publishAt) && !due(state.revert?.at)) continue;
    // One page that cannot publish must not hold back the others.
    try {
      const out = await runPageSchedule(pageOf(row.slug), state, due);
      total.published ||= out.published;
      total.reverted ||= out.reverted;
    } catch (error) {
      console.error(`[website-builder] schedule for ${pageOf(row.slug)} failed:`, (error as Error).message);
    }
  }
  return total;
}

async function runPageSchedule(page: string, peek: State, due: (value?: string | null) => boolean) {
  if (page === HOME_PAGE && due(peek.schedule?.publishAt)) await activateMarketplace(peek.schedule!.by);

  const result = await run(async (tx) => {
    await lock(tx);
    const doc = await document(tx, page);
    const state = { ...((doc.settings ?? {}) as State) };
    const out = { published: false, reverted: false };
    if (state.schedule && due(state.schedule.publishAt)) {
      const previous = doc.status === 'PUBLISHED'
        ? await tx.builderDocumentVersion.findFirst({ where: { document_id: doc.id }, orderBy: { version: 'desc' }, select: { id: true } })
        : null;
      const { layout, revertAt, by } = state.schedule;
      const version = await applyPublish(tx, doc.id, parseLayout(layout, page), by, 'Scheduled publication');
      state.schedule = null;
      state.revert = revertAt ? { at: revertAt, versionId: previous?.id ?? null, by } : null;
      await audit(tx, by, null, 'homepage_scheduled_publish', doc.id, { page, version: version.version });
      out.published = true;
    }
    if (state.revert && due(state.revert.at)) {
      const { versionId, by } = state.revert;
      const version = versionId ? await tx.builderDocumentVersion.findFirst({ where: { id: versionId, document_id: doc.id } }) : null;
      if (version) await applyPublish(tx, doc.id, parseLayout(version.tree, page), by, `Schedule ended, back to version ${version.version}`, version.id);
      else await tx.builderDocument.update({ where: { id: doc.id }, data: { status: 'UNPUBLISHED' } });
      state.revert = null;
      await audit(tx, by, null, 'homepage_scheduled_end', doc.id, { page, version: version?.version ?? null });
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
const publicCache = new Map<string, { at: number; value: PublicLayout | null }>();
export interface PublicLayout { header: HomepageLayout['header']; footer: HomepageLayout['footer']; theme?: HomepageLayout['theme']; page?: HomepageLayout['page']; sections: HomepageLayout['sections']; data: Record<string, unknown[]> }

let sliderCache: { at: number; value: Array<{ key: string; slider: Slider }> } | null = null;

export function clearPublicLayoutCache() { publicCache.clear(); sliderCache = null; }

async function publishedSliders() {
  if (sliderCache && Date.now() - sliderCache.at < PUBLIC_TTL_MS) return sliderCache.value;
  const rows = await run((tx) => tx.builderDocument.findMany({
    where: { vendor_id: null, ...EVERY_SLIDER, status: 'PUBLISHED' }, select: { slug: true, published_tree: true }, orderBy: { id: 'asc' }, take: 1000,
  }));
  const value = rows.flatMap((row) => {
    const slider = read(row.published_tree, row.slug) as unknown as Slider | null;
    return slider ? [{ key: row.slug, slider }] : [];
  });
  sliderCache = { at: Date.now(), value };
  return value;
}

/** Sliders assigned to an address. */
export async function publicSliders(address: string, now = new Date()): Promise<PublicSlider[]> {
  return (await publishedSliders()).flatMap(({ key, slider }) => {
    const place = placementFor(slider, address);
    const shown = place && publicSlider(key, slider, place.position, now);
    return shown ? [shown] : [];
  });
}

/** Marketplace records for data sections, plus the saved sliders sections point at. */
async function sectionData(layout: HomepageLayout): Promise<Record<string, unknown[]>> {
  const data: Record<string, unknown[]> = await resolveSectionData(layout);
  const placed = layout.sections.filter((s) => s.type === 'slider' && s.settings.sliderKey);
  if (placed.length) {
    const sliders = await publishedSliders();
    for (const section of placed) {
      const found = sliders.find((s) => s.key === section.settings.sliderKey);
      const shown = found && publicSlider(found.key, found.slider);
      data[section.id] = shown ? [shown] : [];
    }
  }
  return data;
}

/** Sections visitors may see now: hidden and out-of-window ones never leave the server. */
export function visibleSections(layout: HomepageLayout, now = new Date()) {
  const t = now.getTime();
  return layout.sections.filter((s) => !s.hidden && (!s.startsAt || Date.parse(s.startsAt) <= t) && (!s.endsAt || Date.parse(s.endsAt) > t));
}

export async function publicLayout(page: string = HOME_PAGE): Promise<PublicLayout | null> {
  const cached = publicCache.get(page);
  if (cached && Date.now() - cached.at < PUBLIC_TTL_MS) return cached.value;
  const layout = await run(async (tx) => {
    const doc = await tx.builderDocument.findFirst({ where: { ...documentKey(page), status: 'PUBLISHED' }, select: { published_tree: true } });
    return doc ? read(doc.published_tree) : null;
  });
  let value: PublicLayout | null = null;
  if (layout) {
    const sections = visibleSections(layout);
    value = { header: layout.header, footer: layout.footer, theme: layout.theme, page: layout.page, sections, data: await sectionData({ ...layout, sections }) };
  }
  // Only pages with a layout are kept, so made-up addresses cannot fill the cache.
  if (value || page === HOME_PAGE) publicCache.set(page, { at: Date.now(), value });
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

export async function auditTrail(page: string = HOME_PAGE) {
  return run(async (tx) => {
    const doc = await find(tx, page);
    if (!doc) return [];
    // Template entries carry a component id, which can equal a document id.
    const rows = await tx.auditLog.findMany({ where: { entity_type: AUDIT_ENTITY, entity_id: doc.id, action_type: { not: { startsWith: 'homepage_template_' } } }, orderBy: { id: 'desc' }, take: 100, select: { id: true, user_id: true, action_type: true, metadata: true, created_at: true } });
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
    const doc = await document(tx, HOME_PAGE, actor);
    await audit(tx, actor.userId, actor.role, 'homepage_admin_access_changed', doc.id, wanted);
    return wanted;
  });
}
