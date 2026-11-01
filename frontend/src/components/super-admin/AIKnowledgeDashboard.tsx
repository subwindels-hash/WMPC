'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import api from '@/lib/api';

/**
 * Website AI knowledge console (docs/AI_KNOWLEDGE_SYSTEM.md §8).
 *
 * Every number on this page is read from `/admin/knowledge/status`, which counts
 * the real `search_indexes` rows. Every control performs the operation it names
 * and then reports what the backend actually did — indexed / unchanged /
 * deactivated / failed counts returned by that call. There are no placeholder
 * metrics here: if the index is empty or a sync fails, this page says so.
 */

type IndexingFailure = {
  key: string;
  entityType: string;
  entityId: number;
  attempts: number;
  status: string;
  lastError?: string;
  lastFailedAt: string;
  nextRetryAt?: string;
};

type KnowledgeStatus = {
  activeByEntityType: Record<string, number>;
  inactiveCount: number;
  totalActive: number;
  lastFullReindexAt: string | null;
  lastSweepAt: string | null;
  failures: { pendingRetry: number; exhausted: number; resolved: number; items: IndexingFailure[] };
};

type LedgerSummary = {
  totalRecords: number;
  byStatus: Record<string, number>;
  published: number;
  unpublished: number;
  deleted: number;
  failing: number;
  latestVersion: number;
  lastEventAt: string | null;
};

type LedgerRow = {
  id: number;
  entity_type: string;
  entity_id: number;
  source_table: string | null;
  vendor_id: number | null;
  label: string | null;
  canonical_url: string | null;
  version: number;
  sync_status: string;
  attempts: number;
  last_error: string | null;
  is_published: boolean;
  is_deleted: boolean;
  last_indexed_at: string | null;
  updated_at: string;
};

type LedgerEvent = {
  id: number;
  entity_type: string;
  entity_id: number;
  action: string;
  status: string;
  version: number | null;
  error: string | null;
  created_at: string;
};

type SemanticHit = {
  id: number;
  entityType: string;
  entityId: number;
  title: string | null;
  canonicalUrl: string | null;
  excerpt: string;
  score: number;
};

type SemanticBackend = { provider: string; model: string; dimension: number; semantic: boolean };
type VectorEngine = { engine: string; engineNote: string };

type QueryInsight = {
  query: string;
  count: number;
  zeroResultCount: number;
  suggestion?: { title: string; entityType: string; entityId: number; reason: 'prefix' | 'typo' | 'alias' };
};

type LearnedAlias = { id: number; term: string; synonyms: string[]; locale: string; created_at: string };

type KnowledgeRecord = {
  id: number;
  entity_type: string;
  entity_id: number;
  title: string | null;
  is_active: boolean;
  locale: string;
  last_indexed_at: string | null;
};

const ENTITY_LABELS: Record<string, string> = {
  PRODUCT: 'Products',
  PRODUCT_CATEGORY: 'Categories & subcategories',
  VENDOR_STORE: 'Vendor stores',
  EVENT: 'Events',
  ANNOUNCEMENT: 'Announcements',
  PROMOTION: 'Promotions',
  BLOG_POST: 'Blog posts',
  BLOG_CATEGORY: 'Blog categories',
  HELP_ARTICLE: 'Help articles',
  STATIC_HELP_ARTICLE: 'Help centre pages',
  FAQ_ITEM: 'FAQs',
  WEBSITE_PAGE: 'Website pages',
  LANDING_PAGE: 'Landing pages',
  BUILDER_PAGE: 'Builder pages',
  STATIC_PAGE: 'Static pages',
  WEBSITE_LINK: 'Site links',
  KB_ARTICLE: 'Knowledge base',
  LEGAL_DOCUMENT: 'Policies & legal',
  FORUM_CATEGORY: 'Forum categories',
  FORUM_TOPIC: 'Community discussions',
};

/** Entity types the backend can synchronize in a targeted pass. */
const SYNCABLE = ['PRODUCT', 'PRODUCT_CATEGORY', 'VENDOR_STORE', 'BLOG_POST', 'WEBSITE_PAGE', 'EVENT', 'ANNOUNCEMENT', 'PROMOTION', 'HELP_ARTICLE', 'FAQ_ITEM'];

const label = (type: string) => ENTITY_LABELS[type] ?? type.replace(/_/g, ' ').toLowerCase();

function when(value: string | null): string {
  if (!value) return 'Never';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Unknown';
  return date.toLocaleString();
}

export default function AIKnowledgeDashboard() {
  const [status, setStatus] = useState<KnowledgeStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [records, setRecords] = useState<KnowledgeRecord[]>([]);
  const [recordTotal, setRecordTotal] = useState(0);
  const [typeFilter, setTypeFilter] = useState('');
  const [query, setQuery] = useState('');
  const [inspecting, setInspecting] = useState<Record<string, unknown> | null>(null);
  const [ledger, setLedger] = useState<{ summary: LedgerSummary; rows: LedgerRow[]; total: number } | null>(null);
  const [history, setHistory] = useState<{ record: LedgerRow | null; events: LedgerEvent[] } | null>(null);
  const [recent, setRecent] = useState<LedgerEvent[]>([]);
  const [semanticQuery, setSemanticQuery] = useState('');
  const [semantic, setSemantic] = useState<{ backend: SemanticBackend; hits: SemanticHit[] } | null>(null);
  const [vectorEngine, setVectorEngine] = useState<VectorEngine | null>(null);
  const [insights, setInsights] = useState<QueryInsight[]>([]);
  const [learned, setLearned] = useState<LearnedAlias[]>([]);
  const [aliasDraft, setAliasDraft] = useState<Record<string, string>>({});

  const loadInsights = useCallback(async () => {
    const { data } = await api.get('/admin/knowledge/query-insights', { params: { limit: 20 } });
    const payload = data.data as { insights: QueryInsight[]; learned: LearnedAlias[] };
    setInsights(payload.insights);
    setLearned(payload.learned);
  }, []);

  const loadStatus = useCallback(async () => {
    const response = await api.get('/admin/knowledge/status');
    setStatus(response.data.data as KnowledgeStatus);
  }, []);

  const loadRecords = useCallback(async () => {
    const params: Record<string, string | number> = { limit: 25 };
    if (typeFilter) params.entityType = typeFilter;
    if (query.trim()) params.q = query.trim();
    const response = await api.get('/admin/knowledge/records', { params });
    const data = response.data.data as { rows: KnowledgeRecord[]; total: number };
    setRecords(data.rows);
    setRecordTotal(data.total);
  }, [typeFilter, query]);

  const loadLedger = useCallback(async () => {
    const [ledgerResponse, historyResponse] = await Promise.all([
      api.get('/admin/knowledge/ledger', { params: { limit: 50 } }),
      api.get('/admin/knowledge/history', { params: { limit: 12 } }),
    ]);
    setLedger(ledgerResponse.data.data as { summary: LedgerSummary; rows: LedgerRow[]; total: number });
    setRecent((historyResponse.data.data as { events: LedgerEvent[] }).events);
  }, []);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    loadStatus()
      .catch((err) => { if (alive) setError(err?.response?.data?.error?.message || 'Could not load the knowledge index status.'); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [loadStatus]);

  useEffect(() => {
    let alive = true;
    loadInsights().catch((err) => { if (alive) setError(err?.response?.data?.error?.message || 'Could not load the search learning insights.'); });
    return () => { alive = false; };
  }, [loadInsights]);

  useEffect(() => {
    let alive = true;
    loadLedger().catch((err) => { if (alive) setError(err?.response?.data?.error?.message || 'Could not load the synchronization ledger.'); });
    return () => { alive = false; };
  }, [loadLedger]);

  useEffect(() => {
    let alive = true;
    loadRecords().catch((err) => { if (alive) setError(err?.response?.data?.error?.message || 'Could not load indexed records.'); });
    return () => { alive = false; };
  }, [loadRecords]);

  const rows = useMemo(() => Object.entries(status?.activeByEntityType ?? {}).sort((a, b) => b[1] - a[1]), [status]);

  async function run(key: string, action: () => Promise<string>) {
    if (busy) return;
    setBusy(key); setError(''); setMessage('');
    try {
      const text = await action();
      if (text) setMessage(text);
      await Promise.all([loadStatus(), loadRecords(), loadLedger(), loadInsights()]);
    } catch (err: any) {
      setError(err?.response?.data?.error?.message || 'The operation failed. Nothing was changed.');
    } finally {
      setBusy('');
    }
  }

  const rebuild = () => run('rebuild', async () => {
    const { data } = await api.post('/admin/knowledge/rebuild', {});
    const result = data.data as { indexed: number; unchanged: number; deactivated: number };
    return `Full rebuild finished: ${result.indexed} indexed, ${result.unchanged} unchanged, ${result.deactivated} deactivated.`;
  });

  const retryFailed = () => run('retry', async () => {
    const { data } = await api.post('/admin/knowledge/retry-failed', {});
    const result = data.data as { attempted: number; succeeded: number; stillFailing: number };
    return result.attempted === 0
      ? 'No indexing operation is waiting for a retry.'
      : `Retried ${result.attempted} failed operation(s): ${result.succeeded} recovered, ${result.stillFailing} still failing.`;
  });

  const syncType = (entityType: string) => run(`type:${entityType}`, async () => {
    const { data } = await api.post('/admin/knowledge/sync/type', { entityType });
    const result = data.data as { examined: number; INDEXED: number; UNCHANGED: number; DEACTIVATED: number; FAILED: number };
    return `${label(entityType)}: examined ${result.examined} — ${result.INDEXED} indexed, ${result.UNCHANGED} unchanged, ${result.DEACTIVATED} deactivated, ${result.FAILED} failed.`;
  });

  const syncRecord = (record: KnowledgeRecord) => run(`record:${record.entity_type}:${record.entity_id}`, async () => {
    const { data } = await api.post('/admin/knowledge/sync/entity', { entityType: record.entity_type, entityId: record.entity_id });
    return `Re-synchronized “${record.title ?? record.entity_type}” — result: ${(data.data as { status: string }).status}.`;
  });

  useEffect(() => {
    const vectors = (status as { vectors?: VectorEngine } | null)?.vectors;
    if (vectors?.engine) setVectorEngine(vectors);
  }, [status]);

  // Records an operator decision from a real customer query. The synonyms are
  // whatever the operator typed (prefilled with the suggested record), so a wrong
  // suggestion is corrected rather than accepted blindly.
  const acceptAlias = (insight: QueryInsight) => run(`alias:${insight.query}`, async () => {
    const draft = (aliasDraft[insight.query] ?? insight.suggestion?.title ?? '').trim();
    const synonyms = draft.split(',').map((value) => value.trim()).filter(Boolean);
    if (!synonyms.length) return 'Type the name customers should be understood to mean.';
    const { data } = await api.post('/admin/knowledge/query-insights/synonym', {
      term: insight.query,
      synonyms,
      reason: insight.suggestion
        ? `accepted from query insights (${insight.suggestion.reason} match on ${insight.suggestion.entityType})`
        : 'accepted from query insights',
    });
    const result = data.data as { term: string; synonyms: string[]; created: boolean };
    return `${result.created ? 'Added' : 'Merged'} alias: “${result.term}” → ${result.synonyms.join(', ')}. New searches use it within a minute.`;
  });

  const searchSemantically = () => run('semantic', async () => {
    if (semanticQuery.trim().length < 2) return 'Type at least two characters to search.';
    const { data } = await api.get('/admin/knowledge/semantic-search', { params: { q: semanticQuery.trim(), limit: 6 } });
    const payload = data.data as { backend: SemanticBackend; hits: SemanticHit[] };
    setSemantic(payload);
    return payload.hits.length
      ? `Vector search returned ${payload.hits.length} record(s) using ${payload.backend.model}.`
      : 'Vector search found no record above the similarity threshold.';
  });

  const inspect = (record: KnowledgeRecord) => run(`inspect:${record.id}`, async () => {
    const [recordResponse, historyResponse] = await Promise.all([
      api.get(`/admin/knowledge/records/${record.entity_type}/${record.entity_id}`),
      api.get(`/admin/knowledge/ledger/${record.entity_type}/${record.entity_id}/history`),
    ]);
    setInspecting(recordResponse.data.data as Record<string, unknown>);
    setHistory(historyResponse.data.data as { record: LedgerRow | null; events: LedgerEvent[] });
    return '';
  });

  const card = 'rounded-lg border bg-white p-4';
  const stat = (name: string, value: string | number) => (
    <div className={card} key={name}>
      <p className="text-sm text-gray-500">{name}</p>
      <strong className="text-xl text-gray-900">{value}</strong>
    </div>
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">AI knowledge &amp; live synchronization</h1>
        <p className="mt-1 max-w-3xl text-sm text-gray-600">
          What the website assistant can currently see, how recently each source was synchronized, and the
          operations that rebuild, re-synchronize or repair the index. Counts are read from the live knowledge
          index, so a source that stops syncing shows up here instead of failing silently.
        </p>
      </div>

      {error && <div role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</div>}
      {message && <p role="status" className="rounded-lg bg-green-50 p-3 text-sm text-green-800">{message}</p>}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {stat('Indexed & active records', loading ? '…' : status?.totalActive ?? 0)}
        {stat('Withdrawn records', loading ? '…' : status?.inactiveCount ?? 0)}
        {stat('Failed jobs awaiting retry', loading ? '…' : status?.failures.pendingRetry ?? 0)}
        {stat('Failed jobs exhausted', loading ? '…' : status?.failures.exhausted ?? 0)}
        {stat('Last full rebuild', loading ? '…' : when(status?.lastFullReindexAt ?? null))}
        {stat('Last reconciliation sweep', loading ? '…' : when(status?.lastSweepAt ?? null))}
        {stat('Failures resolved', loading ? '…' : status?.failures.resolved ?? 0)}
        {stat('Source types covered', loading ? '…' : rows.length)}
        {stat('Tracked records (ledger)', loading ? '…' : ledger?.summary.totalRecords ?? 0)}
        {stat('Published in ledger', loading ? '…' : ledger?.summary.published ?? 0)}
        {stat('Withdrawn / deleted', loading ? '…' : (ledger?.summary.unpublished ?? 0) + (ledger?.summary.deleted ?? 0))}
        {stat('Last recorded attempt', loading ? '…' : when(ledger?.summary.lastEventAt ?? null))}
      </div>

      <section className="rounded-lg border bg-white p-5" aria-labelledby="knowledge-actions">
        <h2 id="knowledge-actions" className="text-lg font-bold text-gray-900">Index operations</h2>
        <p className="mt-1 text-sm text-gray-500">
          A full rebuild re-reads every source table. Targeted syncs only re-read one entity type and are safe to
          run while the storefront is live.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <button type="button" onClick={rebuild} disabled={!!busy} className="rounded-lg bg-orange-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
            {busy === 'rebuild' ? 'Rebuilding…' : 'Rebuild entire index'}
          </button>
          <button type="button" onClick={retryFailed} disabled={!!busy} className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-semibold text-gray-800 disabled:opacity-50">
            {busy === 'retry' ? 'Retrying…' : 'Retry failed jobs'}
          </button>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          {SYNCABLE.map((type) => (
            <button key={type} type="button" onClick={() => syncType(type)} disabled={!!busy} className="rounded-full border border-gray-300 px-3 py-1.5 text-xs font-semibold text-gray-700 disabled:opacity-50">
              {busy === `type:${type}` ? 'Syncing…' : `Sync ${label(type).toLowerCase()}`}
            </button>
          ))}
        </div>
      </section>

      <section className="rounded-lg border bg-white p-5" aria-labelledby="knowledge-coverage">
        <h2 id="knowledge-coverage" className="text-lg font-bold text-gray-900">Coverage by source type</h2>
        {rows.length === 0 && !loading ? (
          <p className="mt-2 text-sm text-gray-600">The index is empty. Run a full rebuild to index the website.</p>
        ) : (
          <table className="mt-3 w-full text-left text-sm">
            <thead><tr className="border-b text-xs uppercase tracking-wide text-gray-500"><th className="py-2">Source</th><th className="py-2">Active records</th><th className="py-2 text-right">Action</th></tr></thead>
            <tbody>
              {rows.map(([type, count]) => (
                <tr key={type} className="border-b last:border-0">
                  <td className="py-2 text-gray-800">{label(type)} <span className="text-xs text-gray-400">{type}</span></td>
                  <td className="py-2 font-semibold text-gray-900">{count}</td>
                  <td className="py-2 text-right">
                    <button type="button" onClick={() => setTypeFilter(type)} className="text-xs font-semibold text-orange-700 hover:underline">Inspect records</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className="rounded-lg border bg-white p-5" aria-labelledby="knowledge-records">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 id="knowledge-records" className="text-lg font-bold text-gray-900">Indexed records</h2>
            <p className="text-sm text-gray-500">{recordTotal} record(s) match. Inspect what the assistant can read.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <select aria-label="Filter by source type" value={typeFilter} onChange={(event) => setTypeFilter(event.target.value)} className="rounded-lg border border-gray-300 px-3 py-2 text-sm">
              <option value="">All source types</option>
              {Object.keys(ENTITY_LABELS).map((type) => <option key={type} value={type}>{label(type)}</option>)}
            </select>
            <input aria-label="Search indexed content" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search titles and content" className="rounded-lg border border-gray-300 px-3 py-2 text-sm" />
          </div>
        </div>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead><tr className="border-b text-xs uppercase tracking-wide text-gray-500"><th className="py-2">Title</th><th className="py-2">Source</th><th className="py-2">Status</th><th className="py-2">Last indexed</th><th className="py-2 text-right">Actions</th></tr></thead>
            <tbody>
              {records.map((record) => (
                <tr key={record.id} className="border-b last:border-0">
                  <td className="py-2 text-gray-800">{record.title ?? `#${record.entity_id}`}</td>
                  <td className="py-2 text-xs text-gray-500">{record.entity_type} #{record.entity_id}</td>
                  <td className="py-2">{record.is_active ? <span className="rounded-full bg-green-100 px-2 py-0.5 text-xs font-semibold text-green-800">Active</span> : <span className="rounded-full bg-gray-200 px-2 py-0.5 text-xs font-semibold text-gray-700">Withdrawn</span>}</td>
                  <td className="py-2 text-xs text-gray-500">{when(record.last_indexed_at)}</td>
                  <td className="py-2 text-right">
                    <button type="button" onClick={() => inspect(record)} disabled={!!busy} className="mr-3 text-xs font-semibold text-orange-700 hover:underline disabled:opacity-50">Inspect</button>
                    <button type="button" onClick={() => syncRecord(record)} disabled={!!busy} className="text-xs font-semibold text-gray-700 hover:underline disabled:opacity-50">Re-sync</button>
                  </td>
                </tr>
              ))}
              {records.length === 0 && (
                <tr><td colSpan={5} className="py-4 text-center text-sm text-gray-500">No indexed record matches this filter.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="rounded-lg border bg-white p-5" aria-labelledby="knowledge-learning">
        <h2 id="knowledge-learning" className="text-lg font-bold text-gray-900">What customers search for</h2>
        <p className="mt-1 text-sm text-gray-500">
          Anonymised search terms the site could not answer — no customer identity, no message content, and terms
          containing numbers are never recorded. Where a real indexed record is close, it is suggested beside the term.
          Accepting one teaches the assistant a new name; it applies to new searches within a minute.
        </p>

        {insights.length === 0 ? (
          <p className="mt-3 rounded-lg bg-gray-50 px-3 py-3 text-sm text-gray-600">
            No unresolved searches recorded yet. This fills up as customers search for things the site cannot find — it is
            not a sample, and nothing appears here until a real search fails.
          </p>
        ) : (
          <table className="mt-3 w-full text-left text-sm">
            <thead>
              <tr className="border-b text-xs uppercase tracking-wide text-gray-500">
                <th className="py-2">Search term</th>
                <th className="py-2">Searches</th>
                <th className="py-2">No results</th>
                <th className="py-2">Closest record</th>
                <th className="py-2">Teach the alias</th>
              </tr>
            </thead>
            <tbody>
              {insights.map((insight) => (
                <tr key={insight.query} className="border-b last:border-0 align-top">
                  <td className="py-2 font-medium text-gray-800">{insight.query}</td>
                  <td className="py-2 text-gray-600">{insight.count}</td>
                  <td className="py-2 text-gray-600">{insight.zeroResultCount}</td>
                  <td className="py-2 text-xs text-gray-600">
                    {insight.suggestion
                      ? <>{insight.suggestion.title}<span className="block text-gray-400">{insight.suggestion.reason} match · {insight.suggestion.entityType}</span></>
                      : <span className="text-gray-400">none</span>}
                  </td>
                  <td className="py-2">
                    <div className="flex gap-2">
                      <input
                        aria-label={`Alias for ${insight.query}`}
                        value={aliasDraft[insight.query] ?? insight.suggestion?.title ?? ''}
                        onChange={(event) => setAliasDraft((current) => ({ ...current, [insight.query]: event.target.value }))}
                        placeholder="official name"
                        className="w-40 rounded border border-gray-300 px-2 py-1 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => acceptAlias(insight)}
                        disabled={!!busy}
                        className="rounded bg-orange-700 px-3 py-1 text-xs font-semibold text-white disabled:opacity-50"
                      >
                        {busy === `alias:${insight.query}` ? 'Saving…' : 'Accept'}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        <h3 className="mt-4 text-sm font-semibold text-gray-800">Accepted aliases ({learned.length})</h3>
        {learned.length === 0 ? (
          <p className="mt-1 text-xs text-gray-500">None yet. Every accepted alias is written to the database with who accepted it and why.</p>
        ) : (
          <ul className="mt-1 space-y-1 text-xs text-gray-700">
            {learned.map((alias) => (
              <li key={alias.id}>
                <span className="font-medium">“{alias.term}”</span> → {alias.synonyms.join(', ')}
                <span className="text-gray-400"> · added {new Date(alias.created_at).toLocaleDateString()}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="rounded-lg border bg-white p-5" aria-labelledby="knowledge-semantic">
        <h2 id="knowledge-semantic" className="text-lg font-bold text-gray-900">Semantic search (vector layer)</h2>
        <p className="mt-1 text-sm text-gray-500">
          Ranks indexed records by cosine similarity against your question. The badge below shows which embedding
          backend produced the stored vectors — an external embedding provider gives genuine semantic recall; the
          local vectoriser is lexical and is never used to answer public questions.
        </p>
        {semantic && (
          <p className={`mt-2 inline-block rounded-full px-2 py-0.5 text-xs font-semibold ${semantic.backend.semantic ? 'bg-green-100 text-green-800' : 'bg-amber-100 text-amber-900'}`}>
            {semantic.backend.semantic ? 'Semantic provider' : 'Local lexical vectors (not semantic)'} · {semantic.backend.model}
            {semantic.backend.dimension ? ` · ${semantic.backend.dimension}d` : ''}
          </p>
        )}
        {vectorEngine && (
          <p className="mt-2 text-xs text-gray-500" data-vector-engine={vectorEngine.engine}>
            Index engine: <span className="font-semibold">{vectorEngine.engine === 'pgvector' ? 'pgvector (ANN index)' : 'application-side cosine (no ANN index)'}</span>
            {' — '}{vectorEngine.engineNote}
          </p>
        )}
        <div className="mt-3 flex flex-wrap gap-2">
          <input
            aria-label="Semantic search query"
            value={semanticQuery}
            onChange={(event) => setSemanticQuery(event.target.value)}
            onKeyDown={(event) => { if (event.key === 'Enter') searchSemantically(); }}
            placeholder="e.g. cheap laptop for students"
            className="w-full max-w-md rounded-lg border border-gray-300 px-3 py-2 text-sm"
          />
          <button type="button" onClick={searchSemantically} disabled={!!busy} className="rounded-lg bg-orange-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
            {busy === 'semantic' ? 'Searching…' : 'Search vectors'}
          </button>
        </div>
        {semantic && semantic.hits.length > 0 && (
          <table className="mt-3 w-full text-left text-sm">
            <thead><tr className="border-b text-xs uppercase tracking-wide text-gray-500"><th className="py-2">Record</th><th className="py-2">Similarity</th><th className="py-2">Link</th></tr></thead>
            <tbody>
              {semantic.hits.map((hit) => (
                <tr key={`${hit.entityType}:${hit.entityId}`} className="border-b last:border-0">
                  <td className="py-2 text-gray-800">{hit.title ?? `${hit.entityType} #${hit.entityId}`}<span className="block text-xs text-gray-400">{hit.entityType}</span></td>
                  <td className="py-2 font-semibold text-gray-900">{hit.score.toFixed(3)}</td>
                  <td className="py-2 text-xs text-gray-500">{hit.canonicalUrl ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className="rounded-lg border bg-white p-5" aria-labelledby="knowledge-activity">
        <h2 id="knowledge-activity" className="text-lg font-bold text-gray-900">Recent synchronization activity</h2>
        <p className="mt-1 text-sm text-gray-500">
          Every attempt the synchronizer made, newest first — this is the evidence that edits reach the assistant
          without a manual step.
        </p>
        <table className="mt-3 w-full text-left text-sm">
          <thead><tr className="border-b text-xs uppercase tracking-wide text-gray-500"><th className="py-2">When</th><th className="py-2">Record</th><th className="py-2">Action</th><th className="py-2">Result</th><th className="py-2">Version</th></tr></thead>
          <tbody>
            {recent.map((event) => (
              <tr key={event.id} className="border-b last:border-0">
                <td className="py-2 text-xs text-gray-500">{when(event.created_at)}</td>
                <td className="py-2 text-gray-800">{event.entity_type} #{event.entity_id}</td>
                <td className="py-2 text-xs text-gray-600">{event.action}</td>
                <td className={`py-2 text-xs font-semibold ${event.status === 'FAILED' ? 'text-red-700' : event.status === 'DEACTIVATED' ? 'text-amber-700' : 'text-green-700'}`}>{event.status}</td>
                <td className="py-2 text-xs text-gray-600">{event.version == null ? '—' : `v${event.version}`}</td>
              </tr>
            ))}
            {recent.length === 0 && <tr><td colSpan={5} className="py-3 text-center text-sm text-gray-500">No synchronization attempt has been recorded yet.</td></tr>}
          </tbody>
        </table>
      </section>

      {inspecting && (
        <section className="rounded-lg border bg-white p-5" aria-labelledby="knowledge-inspect">
          <div className="flex items-start justify-between gap-3">
            <h2 id="knowledge-inspect" className="text-lg font-bold text-gray-900">Record detail</h2>
            <button type="button" onClick={() => setInspecting(null)} className="text-sm font-semibold text-gray-600 underline">Close</button>
          </div>
          <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
            <div><dt className="text-gray-500">Title</dt><dd className="font-medium text-gray-900">{String(inspecting.title ?? '—')}</dd></div>
            <div><dt className="text-gray-500">Source</dt><dd className="font-medium text-gray-900">{String(inspecting.entity_type)} #{String(inspecting.entity_id)}</dd></div>
            <div><dt className="text-gray-500">Tenant</dt><dd className="font-medium text-gray-900">{inspecting.tenant_id == null ? 'Platform-wide' : String(inspecting.tenant_id)}</dd></div>
            <div><dt className="text-gray-500">Active</dt><dd className="font-medium text-gray-900">{inspecting.is_active ? 'Yes' : 'No'}</dd></div>
            <div><dt className="text-gray-500">Last indexed</dt><dd className="font-medium text-gray-900">{when((inspecting.last_indexed_at as string) ?? null)}</dd></div>
            <div><dt className="text-gray-500">Locale</dt><dd className="font-medium text-gray-900">{String(inspecting.locale ?? 'en')}</dd></div>
          </dl>
          <div className="mt-4">
            <h3 className="text-sm font-semibold text-gray-700">Synchronized content</h3>
            <p className="mt-1 whitespace-pre-wrap rounded-lg bg-gray-50 p-3 text-sm text-gray-800">{String(inspecting.content ?? '')}</p>
          </div>
          {history?.record && (
            <div className="mt-4 rounded-lg border border-gray-200 p-3">
              <h3 className="text-sm font-semibold text-gray-700">Change tracking</h3>
              <dl className="mt-2 grid gap-2 text-sm sm:grid-cols-3">
                <div><dt className="text-gray-500">Source table</dt><dd className="font-medium text-gray-900">{history.record.source_table ?? '—'}</dd></div>
                <div><dt className="text-gray-500">Version</dt><dd className="font-medium text-gray-900">v{history.record.version}</dd></div>
                <div><dt className="text-gray-500">Sync status</dt><dd className="font-medium text-gray-900">{history.record.sync_status}</dd></div>
                <div><dt className="text-gray-500">Published</dt><dd className="font-medium text-gray-900">{history.record.is_published ? 'Yes' : 'No'}</dd></div>
                <div><dt className="text-gray-500">Deleted</dt><dd className="font-medium text-gray-900">{history.record.is_deleted ? 'Yes' : 'No'}</dd></div>
                <div><dt className="text-gray-500">Vendor</dt><dd className="font-medium text-gray-900">{history.record.vendor_id ?? '—'}</dd></div>
              </dl>
              {history.record.last_error && <p className="mt-2 rounded bg-red-50 p-2 text-xs text-red-800">Last error: {history.record.last_error}</p>}
              <table className="mt-3 w-full text-left text-xs">
                <thead><tr className="border-b uppercase tracking-wide text-gray-500"><th className="py-1">When</th><th className="py-1">Action</th><th className="py-1">Result</th><th className="py-1">Version</th></tr></thead>
                <tbody>
                  {history.events.map((event) => (
                    <tr key={event.id} className="border-b last:border-0">
                      <td className="py-1 text-gray-600">{when(event.created_at)}</td>
                      <td className="py-1">{event.action}</td>
                      <td className={`py-1 font-semibold ${event.status === 'FAILED' ? 'text-red-700' : event.status === 'DEACTIVATED' ? 'text-amber-700' : 'text-green-700'}`}>{event.status}</td>
                      <td className="py-1">{event.version == null ? '—' : `v${event.version}`}</td>
                    </tr>
                  ))}
                  {history.events.length === 0 && <tr><td colSpan={4} className="py-2 text-center text-gray-500">No synchronization has been recorded for this record yet.</td></tr>}
                </tbody>
              </table>
            </div>
          )}
          <div className="mt-4">
            <h3 className="text-sm font-semibold text-gray-700">Metadata used for grounded answers</h3>
            <pre className="mt-1 max-h-72 overflow-auto rounded-lg bg-gray-900 p-3 text-xs text-gray-100">{JSON.stringify(inspecting.embedding ?? {}, null, 2)}</pre>
          </div>
        </section>
      )}

      {status && status.failures.items.length > 0 && (
        <section className="rounded-lg border bg-white p-5" aria-labelledby="knowledge-failures">
          <h2 id="knowledge-failures" className="text-lg font-bold text-gray-900">Synchronization failures</h2>
          <p className="mt-1 text-sm text-gray-500">Every failed indexing attempt with the error the worker recorded.</p>
          <table className="mt-3 w-full text-left text-sm">
            <thead><tr className="border-b text-xs uppercase tracking-wide text-gray-500"><th className="py-2">Record</th><th className="py-2">Attempts</th><th className="py-2">State</th><th className="py-2">Last error</th></tr></thead>
            <tbody>
              {status.failures.items.map((failure) => (
                <tr key={failure.key} className="border-b last:border-0">
                  <td className="py-2 text-gray-800">{failure.entityType} #{failure.entityId}</td>
                  <td className="py-2">{failure.attempts}</td>
                  <td className="py-2 text-xs font-semibold text-gray-700">{failure.status}</td>
                  <td className="py-2 text-xs text-red-700">{failure.lastError ?? 'Unknown error'}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <button type="button" onClick={retryFailed} disabled={!!busy} className="mt-3 rounded-lg border border-gray-300 px-4 py-2 text-sm font-semibold text-gray-800 disabled:opacity-50">Retry these jobs</button>
        </section>
      )}
    </div>
  );
}
