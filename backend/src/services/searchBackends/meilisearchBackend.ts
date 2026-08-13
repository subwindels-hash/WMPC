/**
 * WMPC Search Backends — Meilisearch adapter.
 *
 * Relevance-ranking provider for the search seam. Requires a Meilisearch
 * server (MEILISEARCH_URL + MEILISEARCH_API_KEY); the client is pure HTTP
 * (no binary download). All operations degrade gracefully — `rankIds`
 * returns `null` on any client/network error so the authoritative SQL path
 * takes over, and index mutations are best-effort.
 *
 * Index settings: searchableAttributes [name, description, tags];
 * filterableAttributes [status]; ranking matches the marketplace feel
 * (words → typo → proximity → attribute → salesCount desc).
 */
import type { SearchBackend, SearchBackendHealth, SearchBackendProduct } from './types.js';

/** Minimal search-param shape (the SDK's ESM types are not importable from CJS). */
interface RankSearchParams {
  limit: number;
  attributesToRetrieve: string[];
  filter: string;
}

export interface MeilisearchBackendOptions {
  url: string;
  apiKey: string;
  indexName: string;
  /** Client factory — injectable for tests (default: dynamic ESM import). */
  createClient?: () => Promise<{
    index: (name: string) => {
      search: (q: string, params: RankSearchParams) => Promise<{ hits: Array<{ id: number }> }>;
      addDocuments: (docs: unknown[], opts: { primaryKey: string }) => Promise<unknown>;
      deleteDocument: (id: number) => Promise<unknown>;
      updateSettings: (settings: unknown) => Promise<unknown>;
    };
    health: () => Promise<unknown>;
  }>;
}

const MAX_FILTER_IDS = 1000;

export function createMeilisearchBackend(options: MeilisearchBackendOptions): SearchBackend {
  let clientPromise: ReturnType<NonNullable<MeilisearchBackendOptions['createClient']>> | null = null;

  function getClient(): ReturnType<NonNullable<MeilisearchBackendOptions['createClient']>> {
    if (!clientPromise) {
      clientPromise = options.createClient
        ? Promise.resolve(options.createClient())
        : (async () => {
            // The meilisearch SDK is ESM-only; load it lazily so the default
            // SQL search path never pulls it in.
            const { Meilisearch } = await import('meilisearch');
            const client = new Meilisearch({ host: options.url, apiKey: options.apiKey });
            return {
              index: (name: string) => client.index(name),
              health: () => client.health(),
            } as Awaited<ReturnType<NonNullable<MeilisearchBackendOptions['createClient']>>>;
          })();
    }
    return clientPromise;
  }

  async function ensureSettings(index: Awaited<ReturnType<Awaited<ReturnType<NonNullable<MeilisearchBackendOptions['createClient']>>>['index']>>): Promise<void> {
    await index.updateSettings({
      searchableAttributes: ['name', 'description', 'tags'],
      filterableAttributes: ['status'],
      rankingRules: ['words', 'typo', 'proximity', 'attribute', 'salesCount:desc'],
    });
  }

  return {
    async rankIds(q: string, candidateIds: number[]): Promise<number[] | null> {
      if (!q.trim() || !candidateIds.length) return [];
      try {
        const index = (await getClient()).index(options.indexName);
        const params: RankSearchParams = {
          limit: Math.min(candidateIds.length, MAX_FILTER_IDS),
          attributesToRetrieve: ['id'],
          filter: `id IN [${candidateIds.slice(0, MAX_FILTER_IDS).join(',')}]`,
        };
        const result = await index.search(q, params);
        return result.hits.map((hit: unknown) => Number((hit as { id: number }).id)).filter(Number.isFinite);
      } catch {
        return null; // graceful degradation → SQL relevance path
      }
    },

    async indexProducts(products: SearchBackendProduct[]): Promise<{ indexed: number; skipped: number }> {
      if (!products.length) return { indexed: 0, skipped: 0 };
      try {
        const index = (await getClient()).index(options.indexName);
        await ensureSettings(index);
        const documents = products.map((product) => ({
          id: product.id,
          name: product.name,
          description: product.description ?? '',
          tags: product.tags ?? [],
          categoryId: product.categoryId ?? 0,
          vendorId: product.vendorId,
          price: product.price,
          status: product.status,
          salesCount: product.salesCount ?? 0,
          rating: Number(product.rating ?? 0),
        }));
        await index.addDocuments(documents, { primaryKey: 'id' });
        return { indexed: documents.length, skipped: 0 };
      } catch {
        return { indexed: 0, skipped: products.length };
      }
    },

    async deleteProduct(productId: number): Promise<void> {
      try {
        await (await getClient()).index(options.indexName).deleteDocument(productId);
      } catch {
        /* best-effort */
      }
    },

    async health(): Promise<SearchBackendHealth> {
      try {
        await (await getClient()).health();
        return { provider: 'meilisearch', ok: true };
      } catch (error) {
        return { provider: 'meilisearch', ok: false, detail: (error as Error).message };
      }
    },
  };
}
