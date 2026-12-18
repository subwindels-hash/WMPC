// ============================================================
// fetchAutocomplete — stale-response guard + request cancellation.
//
// Typing "wire" then "wireless" fires two debounced requests. A slow first
// response must never overwrite the fresher query's suggestions, and the
// thunk must pass its AbortSignal through to axios so the browser can cancel
// the superseded request instead of wasting bandwidth.
// ============================================================
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { configureStore } from '@reduxjs/toolkit';
import type { AxiosRequestConfig } from 'axios';
import api from '@/lib/api';
import { fetchAutocomplete, searchReducer } from '@/store/session3Slices';

function testStore() {
  return configureStore({ reducer: { search: searchReducer } });
}

type State = ReturnType<ReturnType<typeof testStore>['getState']>;

beforeEach(() => {
  vi.useRealTimers();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('fetchAutocomplete race handling', () => {
  it('keeps the newest query suggestions when an older request resolves late', async () => {
    const store = testStore();
    let resolveFirst: (v: unknown) => void = () => undefined;
    const firstCall = new Promise((resolve) => { resolveFirst = resolve; });

    const adapter = vi.fn(async (config) => {
      const cfg = config as AxiosRequestConfig & { params?: { q?: string } };
      if (cfg.params?.q === 'wire') {
        await firstCall;
        return {
          data: { data: { suggestions: [{ id: 1, label: 'wire-old' }], tags: [], vendors: [] } },
          status: 200, statusText: 'OK', headers: {}, config,
        };
      }
      return {
        data: { data: { suggestions: [{ id: 2, label: 'wireless-new' }], tags: [], vendors: [] } },
        status: 200, statusText: 'OK', headers: {}, config,
      };
    });
    api.defaults.adapter = adapter as never;

    // First query starts and stays in flight; second query starts and
    // resolves before the first.
    const first = store.dispatch(fetchAutocomplete('wire'));
    const second = store.dispatch(fetchAutocomplete('wireless'));
    await second;
    resolveFirst(undefined);
    await first;

    const state = store.getState() as State;
    expect(state.search.suggestions).toHaveLength(1);
    expect(state.search.suggestions[0]).toMatchObject({ label: 'wireless-new' });
    expect(state.search.query).toBe('wireless');
    expect(state.search.loading).toBe(false);
  });

  it('passes the thunk AbortSignal through to the axios request', async () => {
    const store = testStore();
    const seenSignals: Array<AxiosRequestConfig['signal']> = [];
    api.defaults.adapter = (async (config: AxiosRequestConfig) => {
      seenSignals.push(config.signal);
      return {
        data: { data: { suggestions: [], tags: [], vendors: [] } },
        status: 200, statusText: 'OK', headers: {}, config,
      };
    }) as never;

    await store.dispatch(fetchAutocomplete('phone'));
    expect(seenSignals).toHaveLength(1);
    expect(seenSignals[0]).toBeInstanceOf(AbortSignal);
  });

  it('a rejected (e.g. aborted) latest request clears loading without stale data', async () => {
    const store = testStore();
    const cancelled = new Error('canceled');
    cancelled.name = 'CanceledError';
    api.defaults.adapter = (async () => { throw cancelled; }) as never;

    await store.dispatch(fetchAutocomplete('tablet'));
    const state = store.getState() as State;
    expect(state.search.loading).toBe(false);
    expect(state.search.suggestions).toEqual([]);
  });
});
