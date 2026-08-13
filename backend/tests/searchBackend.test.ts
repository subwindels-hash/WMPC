import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { createMeilisearchBackend } from '../src/services/searchBackends/meilisearchBackend.js';

const root = path.resolve(__dirname, '..');
const read = (relative: string) => fs.readFileSync(path.join(root, relative), 'utf8');

// ---- Fake Meilisearch client (pure HTTP client — no server needed) ----
const fakeSearch = vi.fn();
const fakeHealth = vi.fn();
const fakeAddDocuments = vi.fn();
const fakeDeleteDocument = vi.fn();
const fakeUpdateSettings = vi.fn();
const fakeIndex = vi.fn(() => ({
  search: fakeSearch,
  addDocuments: fakeAddDocuments,
  deleteDocument: fakeDeleteDocument,
  updateSettings: fakeUpdateSettings,
}));

const createClient = vi.fn(() => ({
  index: fakeIndex,
  health: fakeHealth,
}));

function backend() {
  return createMeilisearchBackend({
    url: 'http://meili.test:7700',
    apiKey: 'master',
    indexName: 'wmpc_products',
    createClient: createClient as never,
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  fakeSearch.mockResolvedValue({ hits: [] });
  fakeHealth.mockResolvedValue({ status: 'available' });
  fakeAddDocuments.mockResolvedValue({});
  fakeDeleteDocument.mockResolvedValue({});
  fakeUpdateSettings.mockResolvedValue({});
});

describe('search backends — meilisearch adapter', () => {
  it('translates a keyword query into a filtered id ranking', async () => {
    fakeSearch.mockResolvedValueOnce({ hits: [{ id: 7 }, { id: 3 }, { id: 9 }] });
    const ids = await backend().rankIds('black sneaker', [7, 3, 9, 11]);
    expect(ids).toEqual([7, 3, 9]);
    expect(fakeIndex).toHaveBeenCalledWith('wmpc_products');
    const call = fakeSearch.mock.calls[0];
    expect(call[0]).toBe('black sneaker');
    expect(call[1].filter).toBe('id IN [7,3,9,11]');
    expect(call[1].attributesToRetrieve).toEqual(['id']);
  });

  it('returns an empty list for empty input', async () => {
    expect(await backend().rankIds('   ', [1])).toEqual([]);
    expect(await backend().rankIds('sneaker', [])).toEqual([]);
  });

  it('degrades to null on client errors (SQL path takes over)', async () => {
    fakeSearch.mockRejectedValueOnce(new Error('connection refused'));
    expect(await backend().rankIds('sneaker', [1, 2])).toBeNull();
  });

  it('caps the id filter at the documented maximum', async () => {
    const many = Array.from({ length: 1500 }, (_, index) => index + 1);
    await backend().rankIds('x', many);
    const filter = fakeSearch.mock.calls[0][1].filter as string;
    expect(filter.split(',').length).toBe(1000);
  });

  it('indexes products with the marketplace schema and settings', async () => {
    const result = await backend().indexProducts([
      { id: 1, vendorId: 9, name: 'Sneaker', description: 'black', price: 45000, categoryId: 2, tags: ['shoe'], status: 'ACTIVE', salesCount: 10, rating: 4.5 },
    ]);
    expect(result).toEqual({ indexed: 1, skipped: 0 });
    expect(fakeUpdateSettings).toHaveBeenCalledWith(expect.objectContaining({ searchableAttributes: ['name', 'description', 'tags'] }));
    expect(fakeAddDocuments).toHaveBeenCalledWith(
      [expect.objectContaining({ id: 1, name: 'Sneaker', salesCount: 10, rating: 4.5 })],
      { primaryKey: 'id' }
    );
  });

  it('reports skipped on index errors (best-effort)', async () => {
    fakeAddDocuments.mockRejectedValueOnce(new Error('down'));
    const result = await backend().indexProducts([{ id: 1, vendorId: 9, name: 'x', description: null, tags: [], price: 1, status: 'ACTIVE', salesCount: 0, rating: 0 }]);
    expect(result).toEqual({ indexed: 0, skipped: 1 });
  });

  it('health reports ok/failed', async () => {
    expect(await backend().health()).toEqual({ provider: 'meilisearch', ok: true });
    fakeHealth.mockRejectedValueOnce(new Error('down'));
    const bad = await backend().health();
    expect(bad.ok).toBe(false);
    expect(bad.provider).toBe('meilisearch');
  });

  it('deleteProduct is best-effort', async () => {
    await backend().deleteProduct(5);
    expect(fakeDeleteDocument).toHaveBeenCalledWith(5);
    fakeDeleteDocument.mockRejectedValueOnce(new Error('down'));
    await expect(backend().deleteProduct(6)).resolves.toBeUndefined();
  });
});

describe('search backends — router + integration seam', () => {
  it('resolves the backend via a documented env contract (postgres default)', async () => {
    // The router is a cached singleton, so assert the documented behavior
    // through the module surface + the env contract.
    const router = await import('../src/services/searchBackends/router.js');
    expect(typeof router.getSearchBackend).toBe('function');
    expect(typeof router.searchBackendHealth).toBe('function');
    delete process.env.SEARCH_BACKEND;
    delete process.env.MEILISEARCH_URL;
    // Default (postgres) → null backend; health reports the SQL provider.
    const backend = router.getSearchBackend();
    expect(backend).toBeNull();
    await expect(router.searchBackendHealth()).resolves.toEqual({ provider: 'postgres', ok: true });
  });

  it('search.service delegates keyword ranking to the backend and keeps the SQL fallback', () => {
    const src = read('src/services/search.service.ts');
    expect(src).toContain("getSearchBackend()");
    expect(src).toContain('ranking: \'meilisearch\'');
    expect(src).toContain('graceful degradation');
    // The authoritative SQL keyword path remains.
    expect(src).toContain("name: { contains: q, mode: 'insensitive' }");
  });

  it('product.service mirrors create/update/delete into the index post-commit', () => {
    const src = read('src/services/product.service.ts');
    expect(src).toContain('scheduleSearchIndex');
    expect(src).toContain('onPostCommit');
    expect(src).toContain('reindexProduct(productIndexDoc(created');
    expect(src).toContain('unindexProduct(productId)');
  });

  it('env contract documents the seam', () => {
    const env = read('.env.example');
    expect(env).toContain('SEARCH_BACKEND=postgres|meilisearch');
    expect(env).toContain('MEILISEARCH_URL');
  });

  it('ships the maintenance reindex script', () => {
    const script = read('scripts/search-backend-reindex.mjs');
    expect(script).toContain('SEARCH_BACKEND=meilisearch is required');
    expect(script).toContain('SELECT id, vendor_id, name, description, price');
  });
});
