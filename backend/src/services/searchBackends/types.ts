/**
 * WMPC Search Backends — pluggable relevance-ranking seam.
 *
 * PostgreSQL stays the AUTHORITATIVE filter layer (category, vendor, price,
 * tags, location, status, pagination). When a relevance backend is enabled,
 * the keyword query is ranked by the backend WITHIN the filtered candidate
 * set; if the backend is unavailable (network/error), the SQL relevance path
 * is used — graceful degradation, never a search outage.
 */

export interface SearchBackendProduct {
  id: number;
  name: string;
  description?: string | null;
  tags: string[];
  categoryId?: number | null;
  vendorId: number;
  price: number;
  status: string;
  salesCount: number;
  rating: number;
}

export interface SearchBackendHealth {
  provider: string;
  ok: boolean;
  detail?: string;
}

export interface SearchBackend {
  /**
   * Rank candidate product ids by relevance for a keyword query.
   * Returns the ids in relevance order, or `null` when the backend is
   * unavailable (the caller falls back to the SQL relevance path).
   */
  rankIds(q: string, candidateIds: number[]): Promise<number[] | null>;

  /** Index (upsert) products into the backend. Best-effort. */
  indexProducts(products: SearchBackendProduct[]): Promise<{ indexed: number; skipped: number }>;

  /** Remove a product from the index. Best-effort. */
  deleteProduct(productId: number): Promise<void>;

  /** Backend health (provider name + ok). */
  health(): Promise<SearchBackendHealth>;
}
