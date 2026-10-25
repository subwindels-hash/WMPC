import { useCallback, useEffect, useRef, useState } from "react";
import { apiErrorMessage, isNetworkError } from "../api/client";

export interface PagedResult<T> {
  items: T[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

/**
 * Infinite-scroll loader used by catalog, orders, notifications and admin
 * lists. Keeps first-page errors separate from load-more failures so a failed
 * "load more" never blanks the list the user is already reading.
 */
export function usePagedList<T>(
  fetchPage: (page: number) => Promise<PagedResult<T>>,
  deps: readonly unknown[] = [],
  options: { enabled?: boolean } = {},
) {
  const enabled = options.enabled !== false;
  const [items, setItems] = useState<T[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(enabled);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loadMoreError, setLoadMoreError] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);
  const fetchRef = useRef(fetchPage);
  fetchRef.current = fetchPage;
  const requestRef = useRef(0);
  // Synchronous in-flight latch: onEndReached can fire twice within one frame
  // (before the loadingMore state re-renders), and a state-only guard lets the
  // same page be requested twice, duplicating rows.
  const loadMoreInFlight = useRef(false);

  // Bumped on every first-page (re)load; a load-more that resolves after a
  // refresh belongs to a stale list and must not append its rows.
  const generationRef = useRef(0);

  const loadFirst = useCallback(async (mode: "initial" | "refresh") => {
    const id = requestRef.current + 1;
    requestRef.current = id;
    generationRef.current += 1;
    loadMoreInFlight.current = false;
    // A superseded in-flight load-more must not leave the list permanently
    // unable to fetch further pages.
    setLoadingMore(false);
    setLoadMoreError(null);
    if (mode === "refresh") setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const result = await fetchRef.current(1);
      if (requestRef.current !== id) return;
      setItems(result.items);
      setPage(1);
      setTotalPages(result.pagination?.totalPages ?? 1);
      setTotal(result.pagination?.total ?? result.items.length);
    } catch (err) {
      if (requestRef.current !== id) return;
      setError(
        isNetworkError(err)
          ? "You appear to be offline. Check your connection and try again."
          : apiErrorMessage(err),
      );
    } finally {
      if (requestRef.current === id) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, []);

  useEffect(() => {
    if (!enabled) {
      setLoading(false);
      return;
    }
    void loadFirst("initial");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [revision, enabled, ...deps]);

  const loadMore = useCallback(async () => {
    if (!enabled || loading || loadingMore || refreshing) return;
    if (page >= totalPages) return;
    if (loadMoreInFlight.current) return;
    loadMoreInFlight.current = true;
    const generation = generationRef.current;
    setLoadingMore(true);
    setLoadMoreError(null);
    try {
      const next = page + 1;
      const result = await fetchRef.current(next);
      // A refresh/first-page reload happened while this page was in flight:
      // discard it so stale rows cannot land in the refreshed list.
      if (generation !== generationRef.current) return;
      setItems((current) => [...current, ...result.items]);
      setPage(next);
      setTotalPages(result.pagination?.totalPages ?? next);
      setTotal(result.pagination?.total ?? currentTotal(result.items));
    } catch (err) {
      if (generation === generationRef.current) {
        setLoadMoreError(apiErrorMessage(err, "Could not load more"));
      }
    } finally {
      if (generation === generationRef.current) {
        loadMoreInFlight.current = false;
        setLoadingMore(false);
      }
    }
  }, [enabled, loading, loadingMore, refreshing, page, totalPages]);

  return {
    items,
    setItems,
    page,
    totalPages,
    total,
    hasMore: page < totalPages,
    loading,
    loadingMore,
    refreshing,
    error,
    loadMoreError,
    reload: () => setRevision((value) => value + 1),
    refresh: () => loadFirst("refresh"),
    loadMore,
  };
}

function currentTotal(items: unknown[]): number {
  return items.length;
}
