import { useCallback, useEffect, useRef, useState } from "react";
import { apiErrorMessage, isNetworkError } from "../api/client";

export interface AsyncState<T> {
  data: T | null;
  loading: boolean;
  refreshing: boolean;
  error: string | null;
  offline: boolean;
  reload: () => void;
  refresh: () => Promise<void>;
  setData: (value: T | null) => void;
}

/**
 * Runs an async loader with the four states every WMPC screen must handle:
 * loading, refreshing, error (with retry) and offline. A stale response from a
 * previous focus/params change is ignored.
 */
export function useAsync<T>(
  loader: () => Promise<T>,
  deps: readonly unknown[] = [],
  options: { initial?: T | null; skip?: boolean } = {},
): AsyncState<T> {
  const [data, setData] = useState<T | null>(options.initial ?? null);
  const [loading, setLoading] = useState(!options.skip);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [offline, setOffline] = useState(false);
  const [revision, setRevision] = useState(0);
  const requestId = useRef(0);
  const loaderRef = useRef(loader);
  loaderRef.current = loader;

  const run = useCallback(
    async (mode: "initial" | "refresh") => {
      if (options.skip && mode === "initial") {
        setLoading(false);
        return;
      }
      const id = requestId.current + 1;
      requestId.current = id;
      if (mode === "refresh") setRefreshing(true);
      else setLoading(true);
      setError(null);
      try {
        const result = await loaderRef.current();
        if (requestId.current !== id) return;
        setData(result);
        setOffline(false);
      } catch (err) {
        if (requestId.current !== id) return;
        setOffline(isNetworkError(err));
        setError(apiErrorMessage(err, "Could not load this screen"));
      } finally {
        if (requestId.current === id) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [options.skip],
  );

  useEffect(() => {
    void run("initial");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [revision, options.skip, ...deps]);

  return {
    data,
    loading,
    refreshing,
    error,
    offline,
    reload: () => setRevision((value) => value + 1),
    refresh: async () => {
      await run("refresh");
    },
    setData,
  };
}

/** Simple action-state helper for submits (buttons show a spinner). */
export function useAction() {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const run = useCallback(async (key: string, task: () => Promise<void>) => {
    setBusy(key);
    setError(null);
    try {
      await task();
      return true;
    } catch (err) {
      setError(apiErrorMessage(err));
      return false;
    } finally {
      setBusy(null);
    }
  }, []);
  return { busy, error, setError, run };
}
