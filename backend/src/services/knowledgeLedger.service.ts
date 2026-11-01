import { withFreshTenantContext, type RequestContext } from '../config/database.js';

/**
 * Website AI knowledge ledger (docs/AI_KNOWLEDGE_SYSTEM.md §7).
 *
 * `search_indexes` stores the current searchable snapshot of a record. It cannot
 * answer the questions an operator actually asks when something is missing from
 * the assistant:
 *
 *   • which source table did this record come from?
 *   • what revision is live, and when was it last verified?
 *   • is it unpublished, deleted, or failing to synchronize — and why?
 *   • what happened on the previous attempts?
 *
 * This module writes that history at the single choke point every index write
 * already passes through (`syncWebsiteContentEntity`), so no caller has to
 * remember to record anything.
 *
 * IMPORTANT: ledger writes are best-effort. A ledger failure must never fail a
 * synchronization, so every function here swallows its errors and reports them
 * through the return value instead of throwing.
 */

export type KnowledgeSyncStatus = 'INDEXED' | 'UNCHANGED' | 'DEACTIVATED' | 'FAILED';

/** The real Prisma table behind each indexed entity type. */
const SOURCE_TABLES: Partial<Record<string, string>> = {
  PRODUCT: 'products',
  PRODUCT_CATEGORY: 'product_categories',
  VENDOR_STORE: 'vendor_profiles',
  EVENT: 'events',
  ANNOUNCEMENT: 'announcements',
  PROMOTION: 'promotions',
  BLOG_POST: 'blog_posts',
  BLOG_CATEGORY: 'blog_categories',
  HELP_ARTICLE: 'help_articles',
  FAQ_ITEM: 'faq_items',
  WEBSITE_PAGE: 'pages',
  LANDING_PAGE: 'pages',
  BUILDER_PAGE: 'pages',
  FORUM_CATEGORY: 'forum_categories',
  FORUM_TOPIC: 'forum_topics',
  KB_ARTICLE: 'kb_articles',
  LEGAL_DOCUMENT: 'legal_documents',
  STATIC_PAGE: 'frontend:src/app',
  STATIC_HELP_ARTICLE: 'frontend:src/app/help',
  WEBSITE_LINK: 'frontend:navigation',
};

/**
 * Platform read/write context for the ledger.
 *
 * Deliberately duplicated rather than imported from
 * `websiteContentIndex.service.ts`: that module imports this one to record
 * attempts, and a two-way import would make module evaluation order matter.
 */
export function knowledgeLedgerPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'knowledgeLedger.service',
    requestId: undefined,
  };
}

export function sourceTableFor(entityType: string): string | null {
  return SOURCE_TABLES[entityType] ?? null;
}

export interface RecordKnowledgeSyncInput {
  entityType: string;
  entityId: number;
  action: string;
  status: KnowledgeSyncStatus;
  tenantId?: number | null;
  label?: string | null;
  canonicalUrl?: string | null;
  vendorId?: number | null;
  contentHash?: string | null;
  isPublished?: boolean;
  error?: string | null;
  attempts?: number;
}

/**
 * Record one synchronization attempt. Never throws.
 *
 * Version semantics: the version only advances when the stored content hash
 * actually changes (a real content edit), so a no-op sweep does not inflate the
 * revision number — "version 7" means the content changed seven times, not that
 * the sweeper ran seven times.
 */
export async function recordKnowledgeSync(input: RecordKnowledgeSyncInput): Promise<void> {
  try {
    if (!Number.isInteger(input.entityId) || !input.entityType) return;
    await withFreshTenantContext(knowledgeLedgerPlatformContext(), async (db) => {
      const ledger = (db as unknown as { knowledgeSyncRecord?: Record<string, unknown> }).knowledgeSyncRecord;
      const events = (db as unknown as { knowledgeSyncEvent?: Record<string, unknown> }).knowledgeSyncEvent;
      if (!ledger || !events) return;

      const db2 = db as unknown as {
        knowledgeSyncRecord: {
          findFirst: (args: unknown) => Promise<{
            id: number; version: number; content_hash: string | null; attempts: number;
          } | null>;
          create: (args: unknown) => Promise<{ id: number; version: number }>;
          update: (args: unknown) => Promise<unknown>;
        };
        knowledgeSyncEvent: { create: (args: unknown) => Promise<unknown> };
      };

      const existing = await db2.knowledgeSyncRecord.findFirst({
        where: { entity_type: input.entityType, entity_id: input.entityId },
        select: { id: true, version: true, content_hash: true, attempts: true },
      });

      const now = new Date();
      const hashChanged = Boolean(input.contentHash) && input.contentHash !== existing?.content_hash;
      const advancedVersion = hashChanged ? (existing?.version ?? 0) + 1 : existing?.version ?? 0;
      const succeeded = input.status === 'INDEXED' || input.status === 'UNCHANGED';
      const published = typeof input.isPublished === 'boolean' ? input.isPublished : input.status === 'INDEXED' || input.status === 'UNCHANGED';
      const deleted = input.action === 'DELETE';
      const failures = input.status === 'FAILED' ? (input.attempts ?? (existing?.attempts ?? 0) + 1) : 0;

      const data = {
        tenant_id: input.tenantId ?? null,
        entity_type: input.entityType,
        entity_id: input.entityId,
        source_table: sourceTableFor(input.entityType),
        vendor_id: input.vendorId ?? null,
        label: input.label ?? null,
        canonical_url: input.canonicalUrl ?? null,
        version: advancedVersion,
        content_hash: input.contentHash ?? existing?.content_hash ?? null,
        sync_status: input.status,
        attempts: failures,
        last_error: input.status === 'FAILED' ? (input.error ?? 'Unknown synchronization error').slice(0, 2000) : null,
        is_published: published,
        is_deleted: deleted,
        last_indexed_at: succeeded ? now : undefined,
      };

      let version = advancedVersion;
      if (existing) {
        await db2.knowledgeSyncRecord.update({ where: { id: existing.id }, data });
      } else {
        const created = await db2.knowledgeSyncRecord.create({ data });
        version = created.version;
      }

      await db2.knowledgeSyncEvent.create({
        data: {
          tenant_id: input.tenantId ?? null,
          entity_type: input.entityType,
          entity_id: input.entityId,
          action: input.action,
          status: input.status,
          version,
          content_hash: input.contentHash ?? null,
          detail: input.label ? `${input.label}`.slice(0, 500) : null,
          error: input.status === 'FAILED' ? (input.error ?? 'Unknown synchronization error').slice(0, 2000) : null,
        },
      });
    });
  } catch {
    // Deliberately ignored: the ledger is an observability aid, not a
    // prerequisite for serving a correct answer.
  }
}

export interface KnowledgeLedgerSummary {
  totalRecords: number;
  byStatus: Record<string, number>;
  published: number;
  unpublished: number;
  deleted: number;
  failing: number;
  latestVersion: number;
  lastEventAt: string | null;
}

/** Real counts from the ledger tables — this is what the console renders. */
export async function getKnowledgeLedgerSummary(): Promise<KnowledgeLedgerSummary> {
  return withFreshTenantContext(knowledgeLedgerPlatformContext(), async (db) => {
    const typed = db as unknown as {
      knowledgeSyncRecord: {
        count: (args?: unknown) => Promise<number>;
        groupBy: (args: unknown) => Promise<Array<{ sync_status: string; _count: { _all: number } }>>;
        findFirst: (args: unknown) => Promise<{ version: number } | null>;
      };
      knowledgeSyncEvent: { findFirst: (args: unknown) => Promise<{ created_at: Date } | null> };
    };
    if (!typed.knowledgeSyncRecord) {
      return { totalRecords: 0, byStatus: {}, published: 0, unpublished: 0, deleted: 0, failing: 0, latestVersion: 0, lastEventAt: null };
    }

    const [totalRecords, grouped, published, unpublished, deleted, failing, newest, lastEvent] = await Promise.all([
      typed.knowledgeSyncRecord.count(),
      typed.knowledgeSyncRecord.groupBy({ by: ['sync_status'], _count: { _all: true } }),
      typed.knowledgeSyncRecord.count({ where: { is_published: true, is_deleted: false } }),
      typed.knowledgeSyncRecord.count({ where: { is_published: false, is_deleted: false } }),
      typed.knowledgeSyncRecord.count({ where: { is_deleted: true } }),
      typed.knowledgeSyncRecord.count({ where: { sync_status: 'FAILED' } }),
      typed.knowledgeSyncRecord.findFirst({ orderBy: { version: 'desc' }, select: { version: true } }),
      typed.knowledgeSyncEvent?.findFirst ? typed.knowledgeSyncEvent.findFirst({ orderBy: { created_at: 'desc' }, select: { created_at: true } }) : Promise.resolve(null),
    ]);

    const byStatus: Record<string, number> = {};
    for (const row of grouped) byStatus[row.sync_status] = row._count?._all ?? 0;

    return {
      totalRecords,
      byStatus,
      published,
      unpublished,
      deleted,
      failing,
      latestVersion: newest?.version ?? 0,
      lastEventAt: lastEvent?.created_at?.toISOString?.() ?? null,
    };
  });
}

export interface KnowledgeLedgerFilters {
  entityType?: string;
  status?: string;
  published?: boolean;
  limit?: number;
  offset?: number;
}

/** Ledger rows, most recently synchronized first. */
export async function listKnowledgeLedger(filters: KnowledgeLedgerFilters = {}) {
  const limit = Math.min(Math.max(filters.limit ?? 50, 1), 200);
  const offset = Math.max(filters.offset ?? 0, 0);
  return withFreshTenantContext(knowledgeLedgerPlatformContext(), async (db) => {
    const typed = db as unknown as {
      knowledgeSyncRecord: {
        count: (args?: unknown) => Promise<number>;
        findMany: (args: unknown) => Promise<Array<Record<string, unknown>>>;
      };
    };
    if (!typed.knowledgeSyncRecord) return { total: 0, rows: [] as Array<Record<string, unknown>> };

    const where = {
      ...(filters.entityType ? { entity_type: filters.entityType } : {}),
      ...(filters.status ? { sync_status: filters.status } : {}),
      ...(typeof filters.published === 'boolean' ? { is_published: filters.published } : {}),
    };

    const [total, rows] = await Promise.all([
      typed.knowledgeSyncRecord.count({ where }),
      typed.knowledgeSyncRecord.findMany({
        where,
        orderBy: [{ updated_at: 'desc' }, { id: 'desc' }],
        skip: offset,
        take: limit,
      }),
    ]);
    return { total, rows };
  });
}

/**
 * Append-only history for one record ("view history" / "inspect record").
 * Ordered newest first; `limit` is capped so a chatty record cannot flood the
 * console.
 */
export async function getKnowledgeSyncHistory(entityType: string, entityId: number, limit = 25) {
  const take = Math.min(Math.max(limit, 1), 100);
  return withFreshTenantContext(knowledgeLedgerPlatformContext(), async (db) => {
    const typed = db as unknown as {
      knowledgeSyncEvent: { findMany: (args: unknown) => Promise<Array<Record<string, unknown>>> };
      knowledgeSyncRecord: { findFirst: (args: unknown) => Promise<Record<string, unknown> | null> };
    };
    if (!typed.knowledgeSyncEvent) return { record: null, events: [] as Array<Record<string, unknown>> };
    const [record, events] = await Promise.all([
      typed.knowledgeSyncRecord?.findFirst
        ? typed.knowledgeSyncRecord.findFirst({ where: { entity_type: entityType, entity_id: entityId } })
        : Promise.resolve(null),
      typed.knowledgeSyncEvent.findMany({
        where: { entity_type: entityType, entity_id: entityId },
        orderBy: [{ created_at: 'desc' }, { id: 'desc' }],
        take,
      }),
    ]);
    return { record, events };
  });
}

/** Global recent activity — "has anything synchronized in the last hour?" */
export async function listRecentKnowledgeSyncEvents(limit = 40, status?: string) {
  const take = Math.min(Math.max(limit, 1), 200);
  return withFreshTenantContext(knowledgeLedgerPlatformContext(), async (db) => {
    const typed = db as unknown as { knowledgeSyncEvent?: { findMany: (args: unknown) => Promise<Array<Record<string, unknown>>> } };
    if (!typed.knowledgeSyncEvent) return [] as Array<Record<string, unknown>>;
    return typed.knowledgeSyncEvent.findMany({
      where: status ? { status } : {},
      orderBy: [{ created_at: 'desc' }, { id: 'desc' }],
      take,
    });
  });
}

/**
 * Seed ledger rows for records that are already in the index but have no ledger
 * entry — which is the normal state after a full rebuild, because rebuilding
 * writes `search_indexes` directly.
 *
 * Without this, the console would report "0 tracked records" immediately after
 * an operator rebuilds, which would be worse than useless: it would look like the
 * synchronization system had lost everything. Rows are created in batches and
 * only for keys that are genuinely missing, so this is safe to run repeatedly.
 */
export async function backfillKnowledgeLedgerFromIndex(batchSize = 500): Promise<{ created: number; examined: number }> {
  try {
    return await withFreshTenantContext(knowledgeLedgerPlatformContext(), async (db) => {
      const typed = db as unknown as {
        searchIndex: {
          findMany: (args: unknown) => Promise<Array<{
            entity_type: string; entity_id: number; title: string | null; tenant_id: number | null;
            is_active: boolean; last_indexed_at: Date | null; embedding: unknown;
          }>>;
        };
        knowledgeSyncRecord: {
          findMany: (args: unknown) => Promise<Array<{ entity_type: string; entity_id: number }>>;
          createMany: (args: unknown) => Promise<{ count: number }>;
        };
      };
      if (!typed.knowledgeSyncRecord?.createMany) return { created: 0, examined: 0 };

      const rows: Array<{
        entity_type: string; entity_id: number; title: string | null; tenant_id: number | null;
        is_active: boolean; last_indexed_at: Date | null; embedding: unknown;
      }> = [];
      const pageSize = 1000;
      for (let skip = 0; skip < 20_000; skip += pageSize) {
        const page = await typed.searchIndex.findMany({
          where: { entity_type: { in: Object.keys(SOURCE_TABLES) }, entity_id: { gt: 0 } },
          orderBy: { id: 'asc' },
          skip,
          take: pageSize,
          select: { entity_type: true, entity_id: true, title: true, tenant_id: true, is_active: true, last_indexed_at: true, embedding: true },
        });
        rows.push(...page);
        if (page.length < pageSize) break;
      }
      if (rows.length === 0) return { created: 0, examined: 0 };

      const existing = await typed.knowledgeSyncRecord.findMany({
        select: { entity_type: true, entity_id: true },
      });
      const known = new Set(existing.map((row) => `${row.entity_type}:${row.entity_id}`));

      const payload: Array<Record<string, unknown>> = [];
      for (const row of rows) {
        const key = `${row.entity_type}:${row.entity_id}`;
        if (known.has(key)) continue;
        known.add(key);
        const meta = (row.embedding ?? {}) as { contentHash?: string; canonicalUrl?: string; vendorId?: number | null };
        payload.push({
          tenant_id: row.tenant_id ?? null,
          entity_type: row.entity_type,
          entity_id: row.entity_id,
          source_table: sourceTableFor(row.entity_type),
          vendor_id: meta.vendorId ?? null,
          label: row.title ?? null,
          canonical_url: meta.canonicalUrl ?? null,
          version: 1,
          content_hash: meta.contentHash ?? null,
          sync_status: row.is_active ? 'UNCHANGED' : 'DEACTIVATED',
          attempts: 0,
          is_published: row.is_active,
          is_deleted: false,
          last_indexed_at: row.last_indexed_at ?? null,
        });
      }

      let created = 0;
      for (let index = 0; index < payload.length; index += batchSize) {
        const chunk = payload.slice(index, index + batchSize);
        const result = await typed.knowledgeSyncRecord.createMany({ data: chunk, skipDuplicates: true });
        created += result?.count ?? 0;
      }
      return { created, examined: rows.length };
    });
  } catch {
    return { created: 0, examined: 0 };
  }
}

/**
 * Alert when a record has exhausted its retries (requirement §9).
 *
 * Two real channels, both optional and neither fabricated:
 *   • a structured error log line operators can route from the log pipeline;
 *   • an HTTP POST to `KNOWLEDGE_ALERT_WEBHOOK_URL` when that env var is set
 *     (Slack/Discord/PagerDuty compatible payload).
 *
 * Alerts are de-duplicated per record so a permanently broken record does not
 * flood the channel on every sweep, and the de-dupe entry is cleared when the
 * record synchronizes again.
 */
const alertedFailureKeys = new Set<string>();

export async function raiseKnowledgeSyncAlerts(
  failures: Array<{ key: string; entityType: string; entityId: number; attempts: number; lastError: string; status: string }>,
): Promise<{ alerted: number; suppressed: number; webhook: 'sent' | 'not_configured' | 'failed' }> {
  const exhausted = failures.filter((entry) => entry.status === 'EXHAUSTED');
  // A record that recovered may alert again if it breaks later.
  for (const key of [...alertedFailureKeys]) {
    if (!exhausted.some((entry) => entry.key === key)) alertedFailureKeys.delete(key);
  }

  const fresh = exhausted.filter((entry) => !alertedFailureKeys.has(entry.key));
  const suppressed = exhausted.length - fresh.length;
  if (fresh.length === 0) {
    return { alerted: 0, suppressed, webhook: process.env.KNOWLEDGE_ALERT_WEBHOOK_URL ? 'not_configured' : 'not_configured' };
  }

  for (const entry of fresh) {
    alertedFailureKeys.add(entry.key);
    // Structured, greppable, one line per record.
    console.error(
      `[knowledge-sync-alert] indexing exhausted for ${entry.entityType}#${entry.entityId} after ${entry.attempts} attempt(s): ${entry.lastError}`,
    );
  }

  const url = process.env.KNOWLEDGE_ALERT_WEBHOOK_URL?.trim();
  if (!url) return { alerted: fresh.length, suppressed, webhook: 'not_configured' };

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: `WMPC AI knowledge: ${fresh.length} record(s) failed to synchronize and exhausted retries.`,
        failures: fresh.map((entry) => ({
          record: `${entry.entityType}#${entry.entityId}`,
          attempts: entry.attempts,
          error: entry.lastError,
        })),
        console: '/dashboard/super-admin/ai-knowledge',
      }),
    });
    return { alerted: fresh.length, suppressed, webhook: response.ok ? 'sent' : 'failed' };
  } catch {
    return { alerted: fresh.length, suppressed, webhook: 'failed' };
  }
}
