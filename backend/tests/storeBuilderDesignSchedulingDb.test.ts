/**
 * Store Builder B3 — whole-store design bundles, storefront-wide document
 * search and scheduled publishing (docs/modules/STORE_BUILDER.md
 * §"Still not built in the builder", built 2026-12-20). DB-gated
 * (WMPC_RUN_DB_TESTS=1) like every RLS-touching suite.
 *
 * The document A/B suite also pins the analytics feed: experiment impressions
 * and conversions now write AnalyticsEventType EXPERIMENT_IMPRESSION /
 * EXPERIMENT_CONVERSION rows in addition to the private builder counters.
 */
import { expect } from 'vitest';
import { afterAllDb, beforeAllDb, describeDb, itDb, tenantPrisma, uniq } from './dbGate.js';
import * as builder from '../src/services/visualBuilder.service.js';
import * as studio from '../src/services/builderStudio.service.js';
import type { BuilderActor } from '../src/services/builder/permissions.js';
import { hashPassword } from '../src/utils/hash.js';

const db = tenantPrisma();
const tag = `bsch-${uniq()}`;

// Real storefronts: analytics_events.vendor_id carries a foreign key to
// vendor_profiles, so the A/B feed requires genuine stores (synthetic ids
// would make the analytics insert fail with a FK violation).
let STORE_A = 0;
let STORE_B = 0;

function adminActor(userId: number, vendorId: number | null): BuilderActor {
  return {
    userId,
    role: 'SUPER_ADMIN',
    vendorIds: vendorId == null ? [] : [vendorId],
    tenantId: 1,
    vendorTenants: vendorId == null ? {} : { [vendorId]: 1 },
  };
}

function contentTree(text: string) {
  return {
    version: 1,
    root: {
      id: 'root',
      type: 'container',
      props: { tag: 'main', maxWidth: '1200px' },
      children: [
        { id: 'h1', type: 'heading', props: { text, level: 1 }, children: [] },
        { id: 'p1', type: 'text', props: { text: `${text} — specials and more` }, children: [] },
      ],
    },
  };
}

const createdDocIds: number[] = [];
const createdComponentIds: number[] = [];
const createdThemeIds: number[] = [];
const createdExperimentIds: number[] = [];
const createdUserIds: number[] = [];

async function makeDoc(actor: BuilderActor, input: { kind?: string; slug: string; title: string; text: string; publish?: boolean }) {
  const created = await builder.createDocument(actor, {
    kind: (input.kind ?? 'PAGE') as never,
    title: input.title,
    slug: input.slug,
    vendorId: actor.vendorIds[0] ?? null,
  });
  createdDocIds.push(created.id);
  await builder.saveDraft(actor, created.id, { tree: contentTree(input.text) });
  if (input.publish) {
    await builder.publishDocument(actor, created.id, {});
  }
  return created;
}

async function makeVendorStore(label: string): Promise<number> {
  await db.tenant.upsert({ where: { id: 1 }, update: {}, create: { id: 1, name: 'Default', slug: 'default' } });
  const role = await db.role.upsert({ where: { name: 'VENDOR' }, update: {}, create: { name: 'VENDOR', description: 'VENDOR' } });
  const user = await db.user.create({
    data: {
      tenant_id: 1,
      email: `${tag}-${label}@example.test`,
      password_hash: await hashPassword('Scheduler@2026'),
      first_name: label,
      last_name: 'Store',
      role_id: role.id,
      account_status: 'ACTIVE',
    },
  });
  createdUserIds.push(user.id);
  const profile = await db.vendorProfile.create({
    data: {
      tenant_id: 1,
      user_id: user.id,
      business_name: `${tag} ${label}`,
      what_are_you_selling: 'test fixtures',
    },
  });
  return profile.id;
}

async function makeSchedulerUser() {
  await db.tenant.upsert({ where: { id: 1 }, update: {}, create: { id: 1, name: 'Default', slug: 'default' } });
  const role = await db.role.upsert({ where: { name: 'SUPER_ADMIN' }, update: {}, create: { name: 'SUPER_ADMIN', description: 'SUPER_ADMIN' } });
  const user = await db.user.create({
    data: {
      tenant_id: 1,
      email: `${tag}-scheduler-${createdUserIds.length}@example.test`,
      password_hash: await hashPassword('Scheduler@2026'),
      first_name: 'Schedule',
      last_name: 'Sweep',
      role_id: role.id,
      account_status: 'ACTIVE',
    },
  });
  createdUserIds.push(user.id);
  return user;
}

describeDb('store builder design bundles, document search and scheduled publishing', () => {
  beforeAllDb(async () => {
    STORE_A = await makeVendorStore('store-a');
    STORE_B = await makeVendorStore('store-b');
  });

  afterAllDb(async () => {
    await db.analyticsEvent.deleteMany({ where: { entity_type: 'builder_document', entity_id: { in: createdDocIds } } });
    await db.builderExperiment.deleteMany({ where: { id: { in: createdExperimentIds } } });
    await db.builderDocument.deleteMany({ where: { id: { in: createdDocIds } } });
    await db.builderComponent.deleteMany({ where: { id: { in: createdComponentIds } } });
    await db.builderTheme.deleteMany({ where: { id: { in: createdThemeIds } } });
    await db.refreshToken.deleteMany({ where: { user_id: { in: createdUserIds } } });
    await db.vendorProfile.deleteMany({ where: { user_id: { in: createdUserIds } } });
    await db.user.deleteMany({ where: { id: { in: createdUserIds } } });
  });

  itDb('exports the whole storefront design and round-trips it through import', async () => {
    const actorA = adminActor(createdUserIds[0], STORE_A);
    await makeDoc(actorA, { slug: 'home', title: 'Home', text: 'Kolanut Festival Specials', publish: true });
    await makeDoc(actorA, { slug: 'about-us', title: 'About Us', text: 'Our story in Wuse Market' });
    const component = await builder.saveComponent(actorA, {
      name: 'Hero banner',
      slug: 'hero-banner',
      tree: contentTree('Hero component text'),
      vendorId: STORE_A,
    });
    createdComponentIds.push(component.id);
    const theme = await builder.saveTheme(actorA, {
      vendorId: STORE_A,
      name: 'Festival theme',
      colors: { primary: '#ff6600', secondary: '#004400' },
    });
    createdThemeIds.push(theme.id);

    const bundle = await builder.exportDesign(actorA, { vendorId: STORE_A });
    expect(bundle.schema).toBe('windels.builder.design/1');
    expect(bundle.documents).toHaveLength(2);
    expect(bundle.components).toHaveLength(1);
    expect((bundle.theme as { name: string } | null)?.name).toBe('Festival theme');
    expect(JSON.stringify(bundle.documents[0])).toContain('Kolanut Festival Specials');

    // Import the bundle into a different storefront.
    const actorB = adminActor(createdUserIds[0], STORE_B);
    const summary = await builder.importDesign(actorB, bundle as unknown as Record<string, unknown>, { vendorId: STORE_B });
    expect(summary).toMatchObject({ themeSaved: true, componentsSaved: 1, documentsCreated: 2, documentsUpdated: 0, removed: 0 });

    const exportB = await builder.exportDesign(actorB, { vendorId: STORE_B });
    expect(exportB.documents.map((d) => d.slug).sort()).toEqual(['about-us', 'home']);
    expect(JSON.stringify(exportB.documents)).toContain('Kolanut Festival Specials');
    expect((exportB.theme as { name: string } | null)?.name).toBe('Festival theme');
  });

  itDb('import upserts by slug on re-import and replace mode removes what the bundle does not carry', async () => {
    const actorB = adminActor(createdUserIds[0], STORE_B);
    const exportB = await builder.exportDesign(actorB, { vendorId: STORE_B });

    // Re-import (merge): the two documents update in place, none duplicate.
    const merge = await builder.importDesign(actorB, exportB as unknown as Record<string, unknown>, { vendorId: STORE_B });
    expect(merge).toMatchObject({ documentsCreated: 0, documentsUpdated: 2 });

    // A stray document outside the bundle is removed in replace mode.
    await makeDoc(actorB, { slug: 'stray-promo', title: 'Stray', text: 'Temporary page' });
    const replace = await builder.importDesign(actorB, exportB as unknown as Record<string, unknown>, { vendorId: STORE_B, replace: true });
    expect(replace.removed).toBeGreaterThanOrEqual(1);
    const exportAfter = await builder.exportDesign(actorB, { vendorId: STORE_B });
    expect(exportAfter.documents.map((d) => d.slug).sort()).toEqual(['about-us', 'home']);
  });

  itDb('import refuses foreign schemas and never smuggles an unsanitizable tree', async () => {
    const actor = adminActor(createdUserIds[0], STORE_A);
    await expect(
      builder.importDesign(actor, { schema: 'windels.builder.document/1', documents: [] }, { vendorId: STORE_A }),
    ).rejects.toMatchObject({ statusCode: 400 });

    const hostile = {
      schema: 'windels.builder.design/1',
      vendorId: null,
      theme: null,
      components: [],
      documents: [
        {
          kind: 'PAGE',
          slug: 'hostile',
          title: 'Hostile',
          tree: {
            version: 1,
            root: {
              id: 'root',
              type: 'container',
              props: { tag: 'main' },
              children: [
                {
                  id: 'bad',
                  type: 'script',
                  props: { code: 'alert(1)' },
                  children: [],
                },
              ],
            },
          },
        },
      ],
    };
    await expect(
      builder.importDesign(actor, hostile as unknown as Record<string, unknown>, { vendorId: STORE_A }),
    ).rejects.toMatchObject({ statusCode: 400 });

    // The import creates the document row before the tree save rejects it;
    // remove the half-imported stub so it cannot pollute later assertions.
    const stubs = await db.builderDocument.findMany({ where: { vendor_id: STORE_A, slug: 'hostile' }, select: { id: true } });
    await db.builderDocument.deleteMany({ where: { id: { in: stubs.map((s) => s.id) } } });
  });

  itDb('storefront search spans every document kind but only published documents, and never crosses stores', async () => {
    const actorA = adminActor(createdUserIds[0], STORE_A);
    const actorB = adminActor(createdUserIds[0], STORE_B);
    await makeDoc(actorA, { kind: 'POPUP', slug: 'harvest-popup', title: 'Harvest Popup', text: 'Harvest season discount', publish: true });
    await makeDoc(actorA, { slug: 'zobo-draft', title: 'Zobo Draft', text: 'Zobo drink recipes' }); // stays DRAFT
    await makeDoc(actorB, { slug: 'kolanut-b', title: 'Kolanut B', text: 'Kolanut Festival other store', publish: true });

    // Kind-spanning: the popup is found like any page.
    const harvest = await builder.searchStorefrontDocuments({ vendorId: STORE_A, q: 'harvest season' });
    expect(harvest.hits.map((h) => h.slug)).toContain('harvest-popup');

    // Published-only: the Zobo draft is invisible to storefront search.
    const zobo = await builder.searchStorefrontDocuments({ vendorId: STORE_A, q: 'zobo' });
    expect(zobo.hits).toHaveLength(0);

    // Cross-store isolation: the same phrase resolves to different stores' documents.
    const forA = await builder.searchStorefrontDocuments({ vendorId: STORE_A, q: 'kolanut' });
    const forB = await builder.searchStorefrontDocuments({ vendorId: STORE_B, q: 'kolanut' });
    expect(forA.hits.map((h) => h.slug)).toContain('home');
    expect(forA.hits.map((h) => h.slug)).not.toContain('kolanut-b');
    expect(forB.hits.map((h) => h.slug)).toEqual(['kolanut-b']);
    expect(forA.hits[0]?.snippet.length).toBeGreaterThan(0);
  });

  itDb('studio document search filters the editor list across statuses', async () => {
    const actorA = adminActor(createdUserIds[0], STORE_A);
    const hits = await builder.searchDocuments(actorA, 'zobo', { vendorId: STORE_A });
    expect(hits.map((h) => h.slug)).toContain('zobo-draft');
    expect(hits.every((h) => h.status === 'DRAFT' || h.status === 'PUBLISHED')).toBe(true);

    const listed = await builder.listDocuments(actorA, { vendorId: STORE_A, q: 'kolanut' });
    expect(listed.map((d) => d.slug)).toContain('home');
    expect(listed.map((d) => d.slug)).not.toContain('harvest-popup');
  });

  itDb('schedules a validated draft for future publication and publishes it when due', async () => {
    const scheduler = await makeSchedulerUser();
    const actor = adminActor(scheduler.id, STORE_A);
    const doc = await makeDoc(actor, { slug: 'scheduled-page', title: 'Scheduled', text: 'Scheduled content' });

    const future = new Date(Date.now() + 60 * 60 * 1000);
    const scheduled = await builder.publishDocument(actor, doc.id, { scheduledAt: future.toISOString() });
    expect(scheduled.status).toBe('DRAFT');
    expect((scheduled as { scheduledAt: Date | null }).scheduledAt?.getTime()).toBe(future.getTime());

    // Not due yet: the sweep leaves it untouched.
    const early = await builder.runScheduledPublishSweep();
    expect(early.published).toBe(0);
    expect((await builder.getDocument(actor, doc.id)).status).toBe('DRAFT');

    // Backdate to make it due, then sweep: it publishes as the scheduling user.
    await db.builderDocument.update({ where: { id: doc.id }, data: { scheduled_at: new Date(Date.now() - 1000) } });
    const sweep = await builder.runScheduledPublishSweep();
    expect(sweep.published).toBeGreaterThanOrEqual(1);
    const after = await builder.getDocument(actor, doc.id);
    expect(after.status).toBe('PUBLISHED');
    expect((after as { scheduledAt: Date | null }).scheduledAt).toBeNull();
  });

  itDb('refuses to schedule an invalid draft, and cancels a schedule whose draft broke after scheduling', async () => {
    const scheduler = await makeSchedulerUser();
    const actor = adminActor(scheduler.id, STORE_A);

    // A draft that fails publish validation cannot be scheduled (fail fast).
    const broken = await builder.createDocument(actor, {
      kind: 'PAGE' as never,
      title: 'Broken',
      slug: 'broken-page',
      vendorId: STORE_A,
    });
    createdDocIds.push(broken.id);
    await builder.saveDraft(actor, broken.id, {
      tree: {
        version: 1,
        root: {
          id: 'root',
          type: 'container',
          props: { tag: 'main' },
          children: [{ id: 'x', type: 'not_a_real_widget', props: {}, children: [] }],
        },
      },
    }).catch(() => undefined);
    // If saveDraft itself refuses the tree (same rule set), poison the draft
    // directly to model a draft that broke AFTER scheduling.
    await db.builderDocument.update({
      where: { id: broken.id },
      data: {
        draft_tree: {
          version: 1,
          root: { id: 'root', type: 'container', props: { tag: 'main' }, children: [{ id: 'x', type: 'not_a_real_widget', props: {}, children: [] }] },
        } as never,
      },
    });
    await expect(
      builder.publishDocument(actor, broken.id, { scheduledAt: new Date(Date.now() + 3600_000).toISOString() }),
    ).rejects.toMatchObject({ statusCode: 422 });

    // The break-after-schedule path: a good draft is scheduled, then the tree
    // breaks before the due time. The sweep must NOT publish it.
    const doc = await makeDoc(actor, { slug: 'racing-page', title: 'Racing', text: 'Racing content' });
    await builder.publishDocument(actor, doc.id, { scheduledAt: new Date(Date.now() + 3600_000).toISOString() });
    await db.builderDocument.update({
      where: { id: doc.id },
      data: {
        draft_tree: {
          version: 1,
          root: { id: 'root', type: 'container', props: { tag: 'main' }, children: [{ id: 'y', type: 'not_a_real_widget', props: {}, children: [] }] },
        } as never,
        scheduled_at: new Date(Date.now() - 1000),
      },
    });
    const sweep = await builder.runScheduledPublishSweep();
    expect(sweep.cancelled).toBeGreaterThanOrEqual(1);
    const after = await builder.getDocument(actor, doc.id);
    expect(after.status).toBe('DRAFT');
    expect((after as { scheduledAt: Date | null }).scheduledAt).toBeNull();
  });

  itDb('cancelling a schedule clears it and an immediate publish supersedes one', async () => {
    const scheduler = await makeSchedulerUser();
    const actor = adminActor(scheduler.id, STORE_A);
    const doc = await makeDoc(actor, { slug: 'cancel-page', title: 'Cancel', text: 'Cancel content' });

    await builder.publishDocument(actor, doc.id, { scheduledAt: new Date(Date.now() + 3600_000).toISOString() });
    const cancelled = await builder.publishDocument(actor, doc.id, { scheduledAt: null });
    expect(cancelled.status).toBe('DRAFT');
    expect((cancelled as { scheduledAt: Date | null }).scheduledAt).toBeNull();

    await builder.publishDocument(actor, doc.id, { scheduledAt: new Date(Date.now() + 3600_000).toISOString() });
    const publishedNow = await builder.publishDocument(actor, doc.id, { label: 'Publish now' });
    expect(publishedNow.status).toBe('PUBLISHED');
    expect((publishedNow as { scheduledAt: Date | null }).scheduledAt).toBeNull();
  });

  itDb('document A/B impressions and conversions feed the platform analytics module', async () => {
    const scheduler = await makeSchedulerUser();
    const actor = adminActor(scheduler.id, STORE_A);
    const control = await makeDoc(actor, { slug: 'ab-control', title: 'AB Control', text: 'Control design', publish: true });
    const variant = await makeDoc(actor, { slug: 'ab-variant', title: 'AB Variant', text: 'Variant design', publish: true });

    const experiment = await studio.createExperiment(actor, {
      documentId: control.id,
      name: `${tag} experiment`,
      variants: [
        { key: 'A', documentId: control.id, weight: 50 },
        { key: 'B', documentId: variant.id, weight: 50 },
      ],
    });
    createdExperimentIds.push(experiment.id);
    await studio.setExperimentStatus(actor, experiment.id, 'RUNNING');

    await studio.resolveExperimentDocument(control.id, 'visitor-one');
    await studio.resolveExperimentDocument(control.id, 'visitor-two');
    await studio.recordConversion(experiment.id, 'visitor-one');

    // The fire-and-forget analytics writes need a moment to land (the
    // impression feed is deliberately non-blocking for storefront renders,
    // so poll patiently rather than assuming immediate visibility).
    let impressions: Array<{ entity_id: number | null; metadata: unknown }> = [];
    let conversions: Array<{ metadata: unknown }> = [];
    for (let attempt = 0; attempt < 50; attempt += 1) {
      impressions = await db.analyticsEvent.findMany({
        where: { event_type: 'EXPERIMENT_IMPRESSION', entity_type: 'builder_document', entity_id: { in: [control.id, variant.id] } },
        select: { entity_id: true, metadata: true },
      });
      conversions = await db.analyticsEvent.findMany({
        where: { event_type: 'EXPERIMENT_CONVERSION', entity_type: 'builder_document', entity_id: { in: [control.id, variant.id] } },
        select: { metadata: true },
      });
      if (impressions.length >= 2 && conversions.length >= 1) break;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    expect(impressions.length).toBeGreaterThanOrEqual(2);
    expect(conversions.length).toBeGreaterThanOrEqual(1);
    expect(JSON.stringify(impressions[0].metadata)).toContain('experimentId');
    expect(JSON.stringify(conversions[0].metadata)).toContain('variantKey');

    // The private counters remain the experiment's source of truth.
    const view = await studio.listExperiments(actor, control.id);
    const running = view.find((e) => e.id === experiment.id);
    expect(running).toBeDefined();
    const totalImpressions = running!.variants.reduce((sum, v) => sum + v.impressions, 0);
    expect(totalImpressions).toBeGreaterThanOrEqual(2);
  });

  itDb('past or malformed schedule times are refused', async () => {
    const scheduler = await makeSchedulerUser();
    const actor = adminActor(scheduler.id, STORE_A);
    const doc = await makeDoc(actor, { slug: 'bad-schedule', title: 'Bad', text: 'Bad schedule content' });
    await expect(
      builder.publishDocument(actor, doc.id, { scheduledAt: new Date(Date.now() - 1000).toISOString() }),
    ).rejects.toMatchObject({ statusCode: 400 });
    await expect(
      builder.publishDocument(actor, doc.id, { scheduledAt: 'not-a-date' }),
    ).rejects.toMatchObject({ statusCode: 400 });
  });
});
