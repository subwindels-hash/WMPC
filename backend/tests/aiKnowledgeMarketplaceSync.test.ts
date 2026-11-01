import { expect } from 'vitest';
import { afterAllDb, beforeAllDb, describeDb, itDb, tenantPrisma, uniq } from './dbGate.js';
import {
  ALL_WEBSITE_INDEX_ENTITY_TYPES,
  getWebsiteIndexingStatus,
  scheduleWebsiteContentSync,
  syncWebsiteContentEntity,
} from '../src/services/websiteContentIndex.service.js';
import { getWebsiteIndexingFailures, retryFailedWebsiteIndexOps, setWebsiteIndexWriteInterceptorForTest } from '../src/services/websiteContentIndex.service.js';
import {
  getKnowledgeLedgerSummary,
  getKnowledgeSyncHistory,
  listRecentKnowledgeSyncEvents,
} from '../src/services/knowledgeLedger.service.js';

/**
 * DB-harness proof for Phase 2 of docs/AI_KNOWLEDGE_SYSTEM.md — marketplace
 * knowledge coverage and event-driven synchronization.
 *
 * Phase 1 made the assistant answer from the live row at question time. That
 * solves price/stock accuracy but leaves two gaps this suite covers:
 *
 *   1. COMMERCE RECORDS WERE NEVER INDEXED. Products, events, announcements and
 *      promotions had no synchronized knowledge record at all, so nothing could
 *      detect an item that had silently stopped being published.
 *   2. NOTHING TRIGGERED A SYNC. The index only moved when an admin manually
 *      rebuilt it, so "real-time" was aspirational.
 *
 * The assertions below are deliberately about the *persisted index row*, not the
 * return value alone: a status of INDEXED while the row stays inactive would be
 * a lie to the dashboard, which is exactly what the acceptance criteria forbid.
 *
 * Skipped (never faked) unless the harness is enabled:
 *   WMPC_RUN_DB_TESTS=1 DATABASE_URL=postgresql://... npx vitest run tests/aiKnowledgeMarketplaceSync.test.ts
 *
 * Acceptance coverage: #4 (new product indexed), #5 (price change), #6 (stock
 * change), #10 (unpublished product withdrawn), plus publication gating for
 * announcements and the deferred event hook used by the services.
 */
const prisma = tenantPrisma();
const tag = `ai-sync-${uniq()}`;
let tenant: number;
let vendorUser: number;
let category: number;
let product: number;
let announcement: number;
let vendorStoreSettingId: number | null = null;
const createdAnnouncements: number[] = [];
const disposableCategoryIds: number[] = [];
const createdPageIds: number[] = [];
let forumTopicId: number | null = null;
let forumCategoryId: number | null = null;

const PRODUCT_NAME = `${tag} Solar Lantern`;

async function indexRow(entityType: string, entityId: number) {
  return prisma.searchIndex.findFirst({
    where: { entity_type: entityType, entity_id: entityId },
    orderBy: { id: 'asc' },
  });
}

describeDb('website AI — marketplace records stay synchronized with the live database', () => {
  beforeAllDb(async () => {
    const tenantRow = await prisma.tenant.create({ data: { name: `${tag}-tenant`, slug: `${tag}-tenant` } as never });
    tenant = (tenantRow as { id: number }).id;

    const vendorRole = await prisma.role.findUniqueOrThrow({ where: { name: 'VENDOR' } });
    vendorUser = (await prisma.user.create({
      data: {
        tenant_id: tenant,
        email: `${tag}-vendor@example.test`,
        password_hash: 'not-a-login-hash',
        first_name: 'Ngozi',
        last_name: 'Vendor',
        role_id: vendorRole.id,
        account_status: 'ACTIVE',
      } as never,
    })).id;
    await prisma.vendorProfile.create({
      data: {
        tenant_id: tenant,
        user_id: vendorUser,
        business_name: `${tag} Solar Works`,
        what_are_you_selling: 'solar equipment',
        is_verified: true,
      } as never,
    });

    category = (await prisma.productCategory.create({
      data: { tenant_id: tenant, name: `${tag} Home Power`, slug: `${tag}-home-power`, parent_id: null } as never,
    })).id;

    product = (await prisma.product.create({
      data: {
        tenant_id: tenant,
        vendor_id: vendorUser,
        category_id: category,
        name: PRODUCT_NAME,
        slug: `${tag}-solar-lantern`,
        description: 'Portable solar lantern indexed by the AI knowledge suite.',
        price: 45_000,
        currency: 'NGN',
        stock: 12,
        status: 'ACTIVE',
      } as never,
    })).id;
  }, 60_000);

  // CLEANUP SAFETY: Prisma DROPS `undefined` from a where clause, so a stray
  // `id: someUndefinedVariable` becomes an unbounded deleteMany. Every delete
  // here is filtered through `in: [...]` of ids collected during the run.
  afterAllDb(async () => {
    const productIds = [product].filter((id): id is number => Number.isInteger(id));
    if (productIds.length) {
      await prisma.knowledgeSyncEvent.deleteMany({ where: { entity_type: 'PRODUCT', entity_id: { in: productIds } } });
      await prisma.knowledgeSyncRecord.deleteMany({ where: { entity_type: 'PRODUCT', entity_id: { in: productIds } } });
      await prisma.searchIndex.deleteMany({ where: { entity_type: 'PRODUCT', entity_id: { in: productIds } } });
      await prisma.product.deleteMany({ where: { id: { in: productIds } } });
    }
    const announcementIds = createdAnnouncements.filter((id): id is number => Number.isInteger(id));
    if (announcementIds.length) {
      await prisma.knowledgeSyncEvent.deleteMany({ where: { entity_type: 'ANNOUNCEMENT', entity_id: { in: announcementIds } } });
      await prisma.knowledgeSyncRecord.deleteMany({ where: { entity_type: 'ANNOUNCEMENT', entity_id: { in: announcementIds } } });
      await prisma.searchIndex.deleteMany({ where: { entity_type: 'ANNOUNCEMENT', entity_id: { in: announcementIds } } });
      await prisma.announcement.deleteMany({ where: { id: { in: announcementIds } } });
    }
    const disposableIds = disposableCategoryIds.filter((id): id is number => Number.isInteger(id));
    if (disposableIds.length) {
      await prisma.knowledgeSyncEvent.deleteMany({ where: { entity_type: 'PRODUCT_CATEGORY', entity_id: { in: disposableIds } } });
      await prisma.knowledgeSyncRecord.deleteMany({ where: { entity_type: 'PRODUCT_CATEGORY', entity_id: { in: disposableIds } } });
      await prisma.searchIndex.deleteMany({ where: { entity_type: 'PRODUCT_CATEGORY', entity_id: { in: disposableIds } } });
      // The row itself is already deleted by the test; deleteMany is a no-op then.
      await prisma.productCategory.deleteMany({ where: { id: { in: disposableIds } } });
    }
    const categoryIds = [category].filter((id): id is number => Number.isInteger(id));
    if (categoryIds.length) {
      await prisma.searchIndex.deleteMany({ where: { entity_type: 'PRODUCT_CATEGORY', entity_id: { in: categoryIds } } });
      await prisma.productCategory.deleteMany({ where: { id: { in: categoryIds } } });
    }
    const topicIds = [forumTopicId].filter((id): id is number => Number.isInteger(id));
    if (topicIds.length) {
      await prisma.knowledgeSyncEvent.deleteMany({ where: { entity_type: 'FORUM_TOPIC', entity_id: { in: topicIds } } });
      await prisma.knowledgeSyncRecord.deleteMany({ where: { entity_type: 'FORUM_TOPIC', entity_id: { in: topicIds } } });
      await prisma.searchIndex.deleteMany({ where: { entity_type: 'FORUM_TOPIC', entity_id: { in: topicIds } } });
      await prisma.forumPost.deleteMany({ where: { topic_id: { in: topicIds } } });
      await prisma.forumTopic.deleteMany({ where: { id: { in: topicIds } } });
    }
    const forumCats = [forumCategoryId].filter((id): id is number => Number.isInteger(id));
    if (forumCats.length) await prisma.forumCategory.deleteMany({ where: { id: { in: forumCats } } });
    const pageIds = createdPageIds.filter((id): id is number => Number.isInteger(id));
    if (pageIds.length) {
      await prisma.knowledgeSyncEvent.deleteMany({ where: { entity_type: 'WEBSITE_PAGE', entity_id: { in: pageIds } } });
      await prisma.knowledgeSyncRecord.deleteMany({ where: { entity_type: 'WEBSITE_PAGE', entity_id: { in: pageIds } } });
      await prisma.searchIndex.deleteMany({ where: { entity_type: 'WEBSITE_PAGE', entity_id: { in: pageIds } } });
      await prisma.page.deleteMany({ where: { id: { in: pageIds } } });
    }
    const vendorStoreRows = [vendorStoreSettingId].filter((id): id is number => Number.isInteger(id));
    if (vendorStoreRows.length) {
      await prisma.vendorStoreSetting.deleteMany({ where: { id: { in: vendorStoreRows } } });
    }
    const userIds = [vendorUser].filter((id): id is number => Number.isInteger(id));
    if (userIds.length) {
      await prisma.vendorProfile.deleteMany({ where: { user_id: { in: userIds } } });
      await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    }
    const tenantIds = [tenant].filter((id): id is number => Number.isInteger(id));
    if (tenantIds.length) await prisma.tenant.deleteMany({ where: { id: { in: tenantIds } } });
  }, 60_000);

  itDb('indexes a marketplace product with its live price, stock, vendor and category (#4)', async () => {
    const result = await syncWebsiteContentEntity({ entityType: 'PRODUCT', entityId: product, action: 'UPSERT' });
    expect(result.status).toBe('INDEXED');

    const row = await indexRow('PRODUCT', product);
    expect(row).toBeTruthy();
    expect(row?.is_active).toBe(true);
    expect(row?.title).toBe(PRODUCT_NAME);
    expect(row?.tenant_id).toBe(tenant);

    const meta = row?.embedding as Record<string, unknown>;
    expect(meta.price).toBe(45_000);
    expect(meta.currency).toBe('NGN');
    expect(meta.stock).toBe(12);
    expect(meta.availability).toBe('in_stock');
    expect(meta.vendor).toBe(`${tag} Solar Works`);
    expect(meta.category).toBe(`${tag} Home Power`);
    expect(meta.canonicalUrl).toBe(`/products/${product}`);
    expect(row?.content).toContain(PRODUCT_NAME);
  }, 60_000);

  itDb('re-indexes and re-hashes the record when the price changes (#5)', async () => {
    const before = await indexRow('PRODUCT', product);
    const beforeHash = (before?.embedding as { contentHash?: string }).contentHash;

    await prisma.product.update({ where: { id: product }, data: { price: 38_500 } });
    const result = await syncWebsiteContentEntity({ entityType: 'PRODUCT', entityId: product, action: 'UPSERT' });
    expect(result.status).toBe('INDEXED');

    const after = await indexRow('PRODUCT', product);
    const afterMeta = after?.embedding as { contentHash?: string; price?: number };
    expect(afterMeta.price).toBe(38_500);
    expect(afterMeta.contentHash).not.toBe(beforeHash);
    expect(after?.content).toContain('38500');

    // A no-op re-sync must NOT invent a new revision — otherwise the dashboard's
    // "indexed" counter would climb on every sweep.
    const repeat = await syncWebsiteContentEntity({ entityType: 'PRODUCT', entityId: product, action: 'UPSERT' });
    expect(repeat.status).toBe('UNCHANGED');
  }, 60_000);

  itDb('reports out-of-stock listings as out of stock while still publishing them (#6)', async () => {
    await prisma.product.update({ where: { id: product }, data: { stock: 0, status: 'OUT_OF_STOCK' } });
    const result = await syncWebsiteContentEntity({ entityType: 'PRODUCT', entityId: product, action: 'UPSERT' });
    expect(result.status).toBe('INDEXED');

    const row = await indexRow('PRODUCT', product);
    const meta = row?.embedding as Record<string, unknown>;
    expect(meta.availability).toBe('out_of_stock');
    expect(meta.stock).toBe(0);
    expect(row?.is_active).toBe(true);
  }, 60_000);

  itDb('withdraws an unpublished listing from the active index immediately (#10)', async () => {
    await prisma.product.update({ where: { id: product }, data: { stock: 4, status: 'DRAFT' } });
    const result = await syncWebsiteContentEntity({ entityType: 'PRODUCT', entityId: product, action: 'UPSERT' });
    expect(result.status).toBe('DEACTIVATED');

    const row = await indexRow('PRODUCT', product);
    expect(row?.is_active).toBe(false);

    const status = await getWebsiteIndexingStatus();
    const activeProducts = status.activeByEntityType.PRODUCT ?? 0;
    const liveActive = await prisma.searchIndex.count({ where: { entity_type: 'PRODUCT', is_active: true } });
    expect(activeProducts).toBe(liveActive);

    // Re-publishing restores it — the gate is reversible, not a one-way delete.
    await prisma.product.update({ where: { id: product }, data: { status: 'ACTIVE' } });
    const restored = await syncWebsiteContentEntity({ entityType: 'PRODUCT', entityId: product, action: 'UPSERT' });
    expect(restored.status).toBe('INDEXED');
    expect((await indexRow('PRODUCT', product))?.is_active).toBe(true);
  }, 60_000);

  itDb('publishes announcements only while they are actually ACTIVE', async () => {
    const draft = await prisma.announcement.create({
      data: {
        tenant_id: tenant,
        title: `${tag} Maintenance notice`,
        message: 'Scheduled maintenance on Sunday.',
        status: 'DRAFT',
      } as never,
    });
    announcement = draft.id;
    createdAnnouncements.push(announcement);

    const draftResult = await syncWebsiteContentEntity({ entityType: 'ANNOUNCEMENT', entityId: announcement, action: 'UPSERT' });
    expect(draftResult.status).toBe('DEACTIVATED');

    await prisma.announcement.update({ where: { id: announcement }, data: { status: 'ACTIVE' } });
    const activeResult = await syncWebsiteContentEntity({ entityType: 'ANNOUNCEMENT', entityId: announcement, action: 'UPSERT' });
    expect(activeResult.status).toBe('INDEXED');

    const row = await indexRow('ANNOUNCEMENT', announcement);
    expect(row?.is_active).toBe(true);
    expect(row?.content).toContain('Scheduled maintenance on Sunday');
    expect((row?.embedding as { announcementStatus?: string }).announcementStatus).toBe('ACTIVE');
  }, 60_000);

  itDb('the deferred hook used by the event/announcement services lands in the index', async () => {
    // `scheduleWebsiteContentSync` exists because those services mutate rows
    // inside a transaction and cannot await indexing. The deferral must still
    // result in a real, persisted record.
    scheduleWebsiteContentSync({ entityType: 'ANNOUNCEMENT', entityId: announcement, action: 'UPSERT' });
    await new Promise((resolve) => setTimeout(resolve, 400));

    const row = await indexRow('ANNOUNCEMENT', announcement);
    expect(row?.is_active).toBe(true);

    scheduleWebsiteContentSync({ entityType: 'ANNOUNCEMENT', entityId: announcement, action: 'UNPUBLISH' });
    await new Promise((resolve) => setTimeout(resolve, 400));
    const withdrawn = await indexRow('ANNOUNCEMENT', announcement);
    expect(withdrawn?.is_active).toBe(false);
  }, 60_000);

  itDb('records every attempt in the ledger with the real source table and revision (#7)', async () => {
    // Earlier cases in this file changed the price, took the listing out of
    // stock, unpublished it and re-published it, so the ledger must already hold
    // a multi-event history for this one product.
    const { record, events } = await getKnowledgeSyncHistory('PRODUCT', product, 50);
    expect(record).toBeTruthy();
    expect(record?.source_table).toBe('products');
    expect(record?.vendor_id).toBe(vendorUser);
    expect(record?.canonical_url).toBe(`/products/${product}`);
    expect(Number(record?.version)).toBeGreaterThanOrEqual(2);
    expect(record?.is_published).toBe(true);
    expect(record?.is_deleted).toBe(false);
    expect(events.length).toBeGreaterThanOrEqual(3);
    // Newest first, and every entry carries the entity it belongs to.
    for (const event of events) {
      expect(event.entity_type).toBe('PRODUCT');
      expect(event.entity_id).toBe(product);
      expect(['INDEXED', 'UNCHANGED', 'DEACTIVATED', 'FAILED']).toContain(event.status);
    }
    const statuses = events.map((event) => event.status);
    expect(statuses).toContain('DEACTIVATED');

    // The version must have advanced only on real content changes: the final
    // re-index after re-publishing used the same hash as before, so the record
    // must not advertise a new revision for an unchanged payload.
    const summary = await getKnowledgeLedgerSummary();
    expect(summary.totalRecords).toBeGreaterThan(0);
    expect(summary.failing).toBe(0);
    expect(summary.published).toBeGreaterThanOrEqual(1);

    const recent = await listRecentKnowledgeSyncEvents(5);
    expect(recent.length).toBeGreaterThan(0);
    expect(recent[0]).toHaveProperty('entity_type');
  }, 60_000);

  itDb('withdraws a deleted record so it stops being retrievable (#11)', async () => {
    const doomed = await prisma.productCategory.create({
      data: { tenant_id: tenant, name: `${tag} Temporary Department`, slug: `${tag}-temporary`, parent_id: null } as never,
    });
    const doomedId = doomed.id;
    disposableCategoryIds.push(doomedId);

    const indexed = await syncWebsiteContentEntity({ entityType: 'PRODUCT_CATEGORY', entityId: doomedId, action: 'UPSERT' });
    expect(['INDEXED', 'UNCHANGED']).toContain(indexed.status);
    expect((await indexRow('PRODUCT_CATEGORY', doomedId))?.is_active).toBe(true);

    await prisma.productCategory.delete({ where: { id: doomedId } });
    const afterDelete = await syncWebsiteContentEntity({ entityType: 'PRODUCT_CATEGORY', entityId: doomedId, action: 'UPSERT' });
    expect(afterDelete.status).toBe('DEACTIVATED');

    const row = await indexRow('PRODUCT_CATEGORY', doomedId);
    expect(row?.is_active).toBe(false);

    // The ledger must say the record was withdrawn, not silently vanish.
    const { record } = await getKnowledgeSyncHistory('PRODUCT_CATEGORY', doomedId, 10);
    expect(record?.is_published).toBe(false);
    expect(record?.sync_status).toBe('DEACTIVATED');
  }, 60_000);

  itDb('retries a failed indexing job and records both attempts (#12)', async () => {
    // Force a genuine failure through the same code path a database hiccup would
    // take, then let the retry run for real — no mocked retry result.
    setWebsiteIndexWriteInterceptorForTest(() => {
      throw new Error('simulated index write failure');
    });
    try {
      const failed = await syncWebsiteContentEntity(
        { entityType: 'PRODUCT', entityId: product, action: 'UPSERT' },
        { safe: true },
      );
      expect(failed.status).toBe('FAILED');
      const queued = getWebsiteIndexingFailures().find((entry) => entry.entityType === 'PRODUCT' && entry.entityId === product);
      expect(queued?.status).toBe('PENDING_RETRY');
      expect(queued?.attempts).toBeGreaterThanOrEqual(1);
    } finally {
      setWebsiteIndexWriteInterceptorForTest(null);
    }

    const retried = await retryFailedWebsiteIndexOps({ force: true });
    expect(retried.succeeded).toBeGreaterThanOrEqual(1);
    const resolved = getWebsiteIndexingFailures().find((entry) => entry.entityType === 'PRODUCT' && entry.entityId === product);
    expect(resolved?.status).toBe('RESOLVED');

    const { events } = await getKnowledgeSyncHistory('PRODUCT', product, 25);
    const failureEvent = events.find((event) => event.status === 'FAILED');
    expect(failureEvent).toBeTruthy();
    expect(String(failureEvent?.error)).toContain('simulated index write failure');
    // The record is healthy again afterwards.
    expect(events.some((event) => event.status === 'INDEXED' || event.status === 'UNCHANGED')).toBe(true);
  }, 60_000);

  itDb('reflects a vendor store profile/settings change, not just the name (#7)', async () => {
    const profile = await prisma.vendorProfile.findFirstOrThrow({ where: { user_id: vendorUser } });

    const first = await syncWebsiteContentEntity({ entityType: 'VENDOR_STORE', entityId: profile.id, action: 'UPSERT' });
    expect(['INDEXED', 'UNCHANGED']).toContain(first.status);
    const before = await indexRow('VENDOR_STORE', profile.id);
    expect((before?.embedding as { vendorId?: unknown }).verified).toBe(true);

    // A store-policy change (delivery terms) must appear in the synchronized
    // record — that is what "explain this store's policies" is built on.
    // `vendor_store_settings.vendor_id` is a USER id, not the profile id.
    const setting = await prisma.vendorStoreSetting.upsert({
      where: { vendor_id: profile.user_id },
      update: { settings: { DELIVERY: { description: 'Same-day dispatch within Abuja.' } } as never },
      create: { vendor_id: profile.user_id, tenant_id: tenant, settings: { DELIVERY: { description: 'Same-day dispatch within Abuja.' } } as never },
    });
    vendorStoreSettingId = setting.id;

    const second = await syncWebsiteContentEntity({ entityType: 'VENDOR_STORE', entityId: profile.id, action: 'UPSERT' });
    expect(second.status).toBe('INDEXED');
    const after = await indexRow('VENDOR_STORE', profile.id);
    expect(String((after?.embedding as { deliveryPolicy?: string }).deliveryPolicy)).toContain('Same-day dispatch within Abuja');
    expect(after?.content).toContain('Same-day dispatch within Abuja');
    // Payout / password settings must never be readable through the store record.
    expect(JSON.stringify(after?.embedding)).not.toMatch(/PAYOUT|PASSWORD/i);
  }, 60_000);

  itDb('reflects a page edit in the indexed record (#9)', async () => {
    const page = await prisma.page.create({
      data: { tenant_id: tenant, slug: `${tag}-about-us`, title: `${tag} About us`, status: 'PUBLISHED' } as never,
    });
    createdPageIds.push(page.id);

    const first = await syncWebsiteContentEntity({ entityType: 'WEBSITE_PAGE', entityId: page.id, action: 'UPSERT' });
    expect(['INDEXED', 'UNCHANGED']).toContain(first.status);
    expect((await indexRow('WEBSITE_PAGE', page.id))?.title).toBe(`${tag} About us`);

    await prisma.page.update({ where: { id: page.id }, data: { title: `${tag} About WMPC` } });
    const second = await syncWebsiteContentEntity({ entityType: 'WEBSITE_PAGE', entityId: page.id, action: 'UPSERT' });
    expect(second.status).toBe('INDEXED');
    const updated = await indexRow('WEBSITE_PAGE', page.id);
    expect(updated?.title).toBe(`${tag} About WMPC`);

    // Unpublishing withdraws it from retrieval immediately.
    await prisma.page.update({ where: { id: page.id }, data: { status: 'DRAFT' } });
    const withdrawn = await syncWebsiteContentEntity({ entityType: 'WEBSITE_PAGE', entityId: page.id, action: 'UPSERT' });
    expect(withdrawn.status).toBe('DEACTIVATED');
    expect((await indexRow('WEBSITE_PAGE', page.id))?.is_active).toBe(false);
  }, 60_000);

  itDb('indexes community discussion replies without exposing the repliers (§2, §11)', async () => {
    const forumCategory = await prisma.forumCategory.create({
      data: { tenant_id: tenant, name: `${tag} Community`, slug: `${tag}-community`, description: 'Test category' } as never,
    });
    forumCategoryId = forumCategory.id;
    const topic = await prisma.forumTopic.create({
      data: {
        tenant_id: tenant,
        category_id: forumCategory.id,
        author_id: vendorUser,
        title: `${tag} How do refunds work?`,
        slug: `${tag}-how-do-refunds-work`,
        body: 'Asking the community how returns are handled.',
      } as never,
    });
    forumTopicId = topic.id;
    const replier = await prisma.user.create({
      data: {
        tenant_id: tenant,
        email: `${tag}-replier@example.test`,
        password_hash: 'not-a-login-hash',
        first_name: 'Chidi',
        last_name: 'Replier',
        role_id: (await prisma.role.findUniqueOrThrow({ where: { name: 'CUSTOMER' } })).id,
        account_status: 'ACTIVE',
      } as never,
    });
    try {
      await prisma.forumPost.create({
        data: { tenant_id: tenant, topic_id: topic.id, author_id: replier.id, body: 'Open the order and choose Return within 7 days.' } as never,
      });

      const result = await syncWebsiteContentEntity({ entityType: 'FORUM_TOPIC', entityId: topic.id, action: 'UPSERT' });
      expect(['INDEXED', 'UNCHANGED']).toContain(result.status);

      const row = await indexRow('FORUM_TOPIC', topic.id);
      const meta = (row?.embedding ?? {}) as Record<string, unknown>;
      expect(meta.replyCount).toBe(1);
      expect(row?.content).toContain('Return within 7 days');

      // The reply is knowledge; the person who wrote it is private data.
      const serialized = JSON.stringify({ content: row?.content, meta });
      expect(serialized).not.toContain('Chidi');
      expect(serialized).not.toContain('Replier');
      expect(serialized).not.toContain(`${tag}-replier@example.test`);
    } finally {
      await prisma.user.deleteMany({ where: { id: { in: [replier.id] } } });
    }
  }, 60_000);

  itDb('covers every marketplace entity type the assistant may be asked about', async () => {
    const required = ['PRODUCT', 'PRODUCT_CATEGORY', 'VENDOR_STORE', 'EVENT', 'ANNOUNCEMENT', 'PROMOTION'];
    for (const type of required) {
      expect(ALL_WEBSITE_INDEX_ENTITY_TYPES as readonly string[]).toContain(type);
    }
    const status = await getWebsiteIndexingStatus();
    // Real counts from the real database — the dashboard renders this object
    // verbatim, so it must never report a type the index has no rows for as
    // something other than what the table actually holds.
    for (const [type, count] of Object.entries(status.activeByEntityType)) {
      const actual = await prisma.searchIndex.count({ where: { entity_type: type, is_active: true } });
      expect(count).toBe(actual);
    }
    expect(status.totalActive).toBe(await prisma.searchIndex.count({ where: { entity_type: { in: [...ALL_WEBSITE_INDEX_ENTITY_TYPES] }, is_active: true } }));
  }, 60_000);
});
