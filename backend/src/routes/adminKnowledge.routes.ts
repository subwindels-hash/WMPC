import { Router } from 'express';
import { getQueryInsights, acceptLearnedAlias, listLearnedAliases } from '../services/searchLearning.service.js';
import { z } from 'zod';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';
import { withFreshTenantContext } from '../config/database.js';
import {
  embeddingBackendInfo,
  semanticKnowledgeSearch,
} from '../services/knowledgeEmbedding.service.js';
import {
  getKnowledgeLedgerSummary,
  getKnowledgeSyncHistory,
  listKnowledgeLedger,
  listRecentKnowledgeSyncEvents,
} from '../services/knowledgeLedger.service.js';
import {
  ALL_WEBSITE_INDEX_ENTITY_TYPES,
  getWebsiteIndexingStatus,
  reindexAllWebsiteContent,
  retryFailedWebsiteIndexOps,
  syncWebsiteContentEntity,
  websiteContentIndexPlatformContext,
  type IndexedWebsiteEntityType,
} from '../services/websiteContentIndex.service.js';

/**
 * WMPC — Website AI Knowledge administration (docs/AI_KNOWLEDGE_SYSTEM.md §8)
 *
 * Every endpoint here performs a real operation against the live knowledge
 * index; none of them return canned statistics. The index engine already
 * exposed `getWebsiteIndexingStatus`, `reindexAllWebsiteContent` and
 * `retryFailedWebsiteIndexOps`, but **nothing called them** — there was no
 * route and no page, so the sync system could fail silently and forever. This
 * router is that missing control surface.
 *
 * Read access is ADMIN / SUPER_ADMIN / CONTROL_ADMIN; mutating operations
 * (rebuild, retry, targeted sync) are SUPER_ADMIN only, because a full rebuild
 * rewrites every indexed row.
 */
const router = Router();

router.use(authenticate);

const READ_ROLES = ['ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN'] as const;
const WRITE_ROLES = ['SUPER_ADMIN'] as const;

const entityTypeSchema = z.enum(ALL_WEBSITE_INDEX_ENTITY_TYPES as [IndexedWebsiteEntityType, ...IndexedWebsiteEntityType[]]);

/** Counts, last successful sync, pending/exhausted failures — live. */
router.get('/status', requireRoles(...READ_ROLES), async (_req, res, next) => {
  try {
    successResponse(res, await getWebsiteIndexingStatus());
  } catch (error) {
    next(error);
  }
});

/**
 * The indexed records themselves, newest first. This is what "inspect
 * individual knowledge records" means: the actual row the assistant can see,
 * with its content hash, activation state and last-indexed timestamp.
 */
router.get('/records', requireRoles(...READ_ROLES), async (req, res, next) => {
  try {
    const query = z.object({
      entityType: entityTypeSchema.optional(),
      active: z.enum(['true', 'false', 'all']).default('all'),
      limit: z.coerce.number().int().min(1).max(200).default(50),
      offset: z.coerce.number().int().min(0).default(0),
      q: z.string().trim().max(120).optional(),
    }).parse(req.query);

    const where = {
      entity_type: query.entityType ? query.entityType : { in: [...ALL_WEBSITE_INDEX_ENTITY_TYPES] },
      ...(query.active === 'all' ? {} : { is_active: query.active === 'true' }),
      ...(query.q ? { OR: [{ title: { contains: query.q, mode: 'insensitive' as const } }, { content: { contains: query.q, mode: 'insensitive' as const } }] } : {}),
    };

    const data = await withFreshTenantContext(websiteContentIndexPlatformContext(), async (db) => {
      const [total, rows] = await Promise.all([
        db.searchIndex.count({ where }),
        db.searchIndex.findMany({
          where,
          orderBy: [{ last_indexed_at: 'desc' }, { id: 'desc' }],
          skip: query.offset,
          take: query.limit,
          select: {
            id: true,
            entity_type: true,
            entity_id: true,
            title: true,
            is_active: true,
            locale: true,
            last_indexed_at: true,
            updated_at: true,
          },
        }),
      ]);
      return { total, rows };
    });

    successResponse(res, { ...data, limit: query.limit, offset: query.offset });
  } catch (error) {
    next(error);
  }
});

/** One record's synchronized content, as the assistant would retrieve it. */
router.get('/records/:entityType/:entityId', requireRoles(...READ_ROLES), async (req, res, next) => {
  try {
    const entityType = entityTypeSchema.parse(req.params.entityType);
    const entityId = z.coerce.number().int().min(1).parse(req.params.entityId);
    const row = await withFreshTenantContext(websiteContentIndexPlatformContext(), async (db) => db.searchIndex.findFirst({
      where: { entity_type: entityType, entity_id: entityId },
      orderBy: { id: 'asc' },
    }));
    if (!row) throw createError(404, 'KNOWLEDGE_RECORD_NOT_FOUND', `No indexed ${entityType} record for id ${entityId}`);
    successResponse(res, row);
  } catch (error) {
    next(error);
  }
});

/**
 * Per-record ledger: source table, revision, sync status, attempts, last error,
 * publication and deletion state (§7). This is the data the console renders as
 * "version / status / history", and it is read from `knowledge_sync_records`,
 * not recomputed from the index.
 */
router.get('/ledger', requireRoles(...READ_ROLES), async (req, res, next) => {
  try {
    const query = z.object({
      entityType: entityTypeSchema.optional(),
      status: z.enum(['INDEXED', 'UNCHANGED', 'DEACTIVATED', 'FAILED', 'PENDING']).optional(),
      published: z.enum(['true', 'false']).optional(),
      limit: z.coerce.number().int().min(1).max(200).default(50),
      offset: z.coerce.number().int().min(0).default(0),
    }).parse(req.query);

    const [summary, page] = await Promise.all([
      getKnowledgeLedgerSummary(),
      listKnowledgeLedger({
        entityType: query.entityType,
        status: query.status,
        published: query.published === undefined ? undefined : query.published === 'true',
        limit: query.limit,
        offset: query.offset,
      }),
    ]);
    successResponse(res, { summary, ...page, limit: query.limit, offset: query.offset });
  } catch (error) {
    next(error);
  }
});

/** Append-only synchronization history for one record. */
router.get('/ledger/:entityType/:entityId/history', requireRoles(...READ_ROLES), async (req, res, next) => {
  try {
    const entityType = entityTypeSchema.parse(req.params.entityType);
    const entityId = z.coerce.number().int().min(1).parse(req.params.entityId);
    const limit = z.coerce.number().int().min(1).max(100).default(25).parse(req.query.limit ?? 25);
    successResponse(res, await getKnowledgeSyncHistory(entityType, entityId, limit));
  } catch (error) {
    next(error);
  }
});

/** Recent synchronization activity across the whole site. */
router.get('/history', requireRoles(...READ_ROLES), async (req, res, next) => {
  try {
    const query = z.object({
      limit: z.coerce.number().int().min(1).max(200).default(40),
      status: z.enum(['INDEXED', 'UNCHANGED', 'DEACTIVATED', 'FAILED', 'PENDING']).optional(),
    }).parse(req.query);
    const events = await listRecentKnowledgeSyncEvents(query.limit, query.status);
    successResponse(res, { events });
  } catch (error) {
    next(error);
  }
});

/**
 * Semantic (vector) search over the knowledge index.
 *
 * Returns the ranked records AND which embedding backend produced the vectors,
 * so an operator can see whether they are looking at a real embedding model or
 * the local lexical vectoriser (this deployment has no pgvector).
 */
router.get('/semantic-search', requireRoles(...READ_ROLES), async (req, res, next) => {
  try {
    const query = z.object({
      q: z.string().trim().min(2).max(300),
      limit: z.coerce.number().int().min(1).max(20).default(5),
      entityType: entityTypeSchema.optional(),
    }).parse(req.query);
    const hits = await semanticKnowledgeSearch(query.q, {
      limit: query.limit,
      ...(query.entityType ? { entityTypes: [query.entityType] } : {}),
    });
    successResponse(res, { query: query.q, backend: embeddingBackendInfo(), hits });
  } catch (error) {
    next(error);
  }
});

/**
 * What customers type that the site could not answer (§11/§17).
 *
 * Aggregates only — no user id, no session id, no message text beyond the search
 * term itself. Each zero-result query is paired with a real indexed record it may
 * have meant, when one is close enough, so an operator can promote a correction
 * instead of guessing what people wanted.
 */
router.get('/query-insights', requireRoles(...READ_ROLES), async (req, res, next) => {
  try {
    const query = z.object({
      limit: z.coerce.number().int().min(1).max(40).default(20),
      sinceDays: z.coerce.number().int().min(1).max(365).default(30),
    }).parse(req.query);
    successResponse(res, { insights: await getQueryInsights(query), learned: await listLearnedAliases(20) });
  } catch (error) {
    next(error);
  }
});

/** Accept a learned alias. A human decision, recorded with the actor. */
router.post('/query-insights/synonym', requireRoles(...WRITE_ROLES), async (req, res, next) => {
  try {
    if (!req.user) throw new Error('Authentication required');
    const body = z.object({
      term: z.string().trim().min(2).max(120),
      synonyms: z.array(z.string().trim().min(2).max(120)).min(1).max(10),
      reason: z.string().trim().max(300).optional(),
    }).parse(req.body ?? {});
    successResponse(res, await acceptLearnedAlias({ ...body, actorId: req.user.userId }), 201);
  } catch (error) {
    next(error);
  }
});

/** Full authoritative rebuild of every website + marketplace knowledge source. */
router.post('/rebuild', requireRoles(...WRITE_ROLES), async (_req, res, next) => {
  try {
    const result = await reindexAllWebsiteContent();
    successResponse(res, { ...result, status: await getWebsiteIndexingStatus() });
  } catch (error) {
    next(error);
  }
});

/** Re-attempt every failed indexing operation that is still retryable. */
router.post('/retry-failed', requireRoles(...WRITE_ROLES), async (req, res, next) => {
  try {
    const body = z.object({ force: z.boolean().optional() }).parse(req.body ?? {});
    const result = await retryFailedWebsiteIndexOps({ force: Boolean(body.force) });
    successResponse(res, { ...result, status: await getWebsiteIndexingStatus() });
  } catch (error) {
    next(error);
  }
});

/**
 * Synchronize one record — "synchronize a specific category / vendor / product".
 * Runs the same code path the event hooks use, so an operator sees exactly what
 * an automatic update would have done.
 */
router.post('/sync/entity', requireRoles(...WRITE_ROLES), async (req, res, next) => {
  try {
    const body = z.object({
      entityType: entityTypeSchema,
      entityId: z.coerce.number().int().min(1),
    }).parse(req.body ?? {});
    const result = await syncWebsiteContentEntity({ entityType: body.entityType, entityId: body.entityId, action: 'UPSERT' });
    if (result.status === 'FAILED') {
      throw createError(500, 'KNOWLEDGE_SYNC_FAILED', result.failure?.lastError ?? 'Synchronization failed');
    }
    successResponse(res, { entityType: body.entityType, entityId: body.entityId, ...result });
  } catch (error) {
    next(error);
  }
});

/**
 * Synchronize a whole entity type ("synchronize products", "synchronize pages
 * and blogs"). Bounded per call and reported honestly: the response says how
 * many were indexed, unchanged, deactivated and failed.
 */
router.post('/sync/type', requireRoles(...WRITE_ROLES), async (req, res, next) => {
  try {
    const body = z.object({
      entityType: entityTypeSchema,
      limit: z.coerce.number().int().min(1).max(2000).default(500),
    }).parse(req.body ?? {});

    const ids = await withFreshTenantContext(websiteContentIndexPlatformContext(), async (db) => {
      switch (body.entityType) {
        case 'PRODUCT': return (await db.product.findMany({ select: { id: true }, take: body.limit, orderBy: { id: 'asc' } })).map((r) => r.id);
        case 'PRODUCT_CATEGORY': return (await db.productCategory.findMany({ select: { id: true }, take: body.limit, orderBy: { id: 'asc' } })).map((r) => r.id);
        case 'VENDOR_STORE': return (await db.vendorProfile.findMany({ select: { id: true }, take: body.limit, orderBy: { id: 'asc' } })).map((r) => r.id);
        case 'BLOG_POST': return (await db.blogPost.findMany({ select: { id: true }, take: body.limit, orderBy: { id: 'asc' } })).map((r) => r.id);
        case 'WEBSITE_PAGE': return (await db.page.findMany({ select: { id: true }, take: body.limit, orderBy: { id: 'asc' } })).map((r) => r.id);
        case 'EVENT': return (await db.event.findMany({ select: { id: true }, take: body.limit, orderBy: { id: 'asc' } })).map((r) => r.id);
        case 'ANNOUNCEMENT': return (await db.announcement.findMany({ select: { id: true }, take: body.limit, orderBy: { id: 'asc' } })).map((r) => r.id);
        case 'PROMOTION': return (await db.promotion.findMany({ select: { id: true }, take: body.limit, orderBy: { id: 'asc' } })).map((r) => r.id);
        case 'HELP_ARTICLE': return (await db.helpArticle.findMany({ select: { id: true }, take: body.limit, orderBy: { id: 'asc' } })).map((r) => r.id);
        case 'FAQ_ITEM': return (await db.faqItem.findMany({ select: { id: true }, take: body.limit, orderBy: { id: 'asc' } })).map((r) => r.id);
        default: return [] as number[];
      }
    });

    if (!ids.length) {
      throw createError(400, 'KNOWLEDGE_SYNC_UNSUPPORTED_TYPE', `Targeted synchronization is not available for ${body.entityType}; use a full rebuild`);
    }

    const tally = { INDEXED: 0, UNCHANGED: 0, DEACTIVATED: 0, FAILED: 0 };
    for (const entityId of ids) {
      const result = await syncWebsiteContentEntity({ entityType: body.entityType, entityId, action: 'UPSERT' });
      tally[result.status] += 1;
    }
    successResponse(res, { entityType: body.entityType, examined: ids.length, ...tally, status: await getWebsiteIndexingStatus() });
  } catch (error) {
    next(error);
  }
});

export { router as adminKnowledgeRoutes };
