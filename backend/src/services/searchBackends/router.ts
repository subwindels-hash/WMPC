/**
 * WMPC Search Backends — router.
 *
 * Resolves the active relevance backend from environment:
 *   SEARCH_BACKEND=postgres (default) → null (authoritative SQL path only)
 *   SEARCH_BACKEND=meilisearch      → Meilisearch adapter
 * A misconfigured/unreachable backend never breaks search — rankIds degrades
 * to null and the SQL relevance path serves results.
 */
import type { SearchBackend } from './types.js';

let cached: { key: string; backend: SearchBackend | null } | null = null;

export function getSearchBackend(): SearchBackend | null {
  const provider = (process.env.SEARCH_BACKEND ?? 'postgres').toLowerCase();
  if (provider === 'postgres' || provider === 'none' || provider === '') return null;

  const url = process.env.MEILISEARCH_URL ?? '';
  const apiKey = process.env.MEILISEARCH_API_KEY ?? '';
  const indexName = process.env.MEILISEARCH_INDEX ?? 'wmpc_products';
  const key = `${provider}:${url}:${indexName}`;
  if (cached && cached.key === key) return cached.backend;
  if (provider !== 'meilisearch') {
    cached = { key, backend: null }; // unknown provider → SQL path
    return null;
  }
  if (!url) {
    cached = { key, backend: null };
    return null;
  }

  // Lazy-load the adapter (keeps the meilisearch client out of the default
  // import graph when the SQL path is active).
  let backend: SearchBackend | null = null;
  const load = async () => {
    const { createMeilisearchBackend } = await import('./meilisearchBackend.js');
    backend = createMeilisearchBackend({ url, apiKey, indexName });
  };
  // The import is dynamic; for the synchronous router we preload eagerly on
  // first call via a promise-safe pattern (see getSearchBackendAsync).
  void load();

  // Since dynamic import cannot complete synchronously, expose the instance
  // through the async getter used by callers.
  const proxy: SearchBackend = {
    async rankIds(q, ids) {
      if (!backend) {
        try { await load(); } catch { return null; }
      }
      return backend ? backend.rankIds(q, ids) : null;
    },
    async indexProducts(products) {
      if (!backend) {
        try { await load(); } catch { return { indexed: 0, skipped: products.length }; }
      }
      return backend ? backend.indexProducts(products) : { indexed: 0, skipped: products.length };
    },
    async deleteProduct(id) {
      if (!backend) {
        try { await load(); } catch { return; }
      }
      if (backend) await backend.deleteProduct(id);
    },
    async health() {
      if (!backend) {
        try { await load(); } catch { return { provider: 'meilisearch', ok: false, detail: 'adapter failed to load' }; }
      }
      return backend ? backend.health() : { provider: 'meilisearch', ok: false, detail: 'not configured' };
    },
  };
  cached = { key, backend: proxy };
  return proxy;
}

/** Health snapshot for the admin system-health console (never throws). */
export async function searchBackendHealth(): Promise<{ provider: string; ok: boolean; detail?: string }> {
  const backend = getSearchBackend();
  if (!backend) return { provider: 'postgres', ok: true };
  return backend.health();
}
