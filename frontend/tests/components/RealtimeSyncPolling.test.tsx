import { configureStore } from '@reduxjs/toolkit';
import { act, render } from '@testing-library/react';
import { Provider } from 'react-redux';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import api from '@/lib/api';
import RealtimeSync from '@/components/realtime/RealtimeSync';

/**
 * Polling contract: the socket is the primary realtime channel and every
 * (re)connect reconciles from the cursor, so interval polling is only a
 * brisk fallback while the socket is DOWN and a slow safety net while it
 * is connected — and it never runs from a hidden tab.
 */
const fake = vi.hoisted(() => {
  const handlers = new Map<string, Array<(...args: unknown[]) => void>>();
  return {
    handlers,
    socket: {
      connected: true,
      on(event: string, fn: (...args: unknown[]) => void) {
        handlers.set(event, [...(handlers.get(event) ?? []), fn]);
      },
      off(event: string, fn: (...args: unknown[]) => void) {
        handlers.set(event, (handlers.get(event) ?? []).filter((h) => h !== fn));
      },
    },
    fire(event: string, ...args: unknown[]) {
      for (const fn of handlers.get(event) ?? []) fn(...args);
    },
    reset() {
      handlers.clear();
      this.socket.connected = true;
    },
  };
});

vi.mock('@/lib/socket', () => ({
  getSocket: () => fake.socket,
  getViewerSocket: () => fake.socket,
}));
vi.mock('@/lib/api', () => ({
  default: {
    get: vi.fn(async () => ({ data: { data: [], meta: { nextCursor: '0', hasMore: false } } })),
  },
}));
vi.mock('@/store', () => ({ store: { dispatch: vi.fn() } }));
vi.mock('@/store/authSlice', () => ({ fetchProfile: vi.fn(() => ({ type: 'noop/profile' })) }));
vi.mock('@/store/orderSlice', () => ({ fetchOrders: vi.fn(() => ({ type: 'noop/orders' })) }));
vi.mock('@/store/walletSlice', () => ({
  fetchWallet: vi.fn(() => ({ type: 'noop/wallet' })),
  fetchTransactions: vi.fn(() => ({ type: 'noop/tx' })),
}));
vi.mock('@/store/session3Slices', () => ({
  fetchProducts: vi.fn(() => ({ type: 'noop/products' })),
  fetchNotifications: vi.fn(() => ({ type: 'noop/notifications' })),
}));

function realtimeCalls(): number {
  return vi.mocked(api.get).mock.calls.filter(([url]) => url === '/realtime/events').length;
}

function renderSync() {
  const store = configureStore({
    reducer: { auth: (state = { isAuthenticated: true, user: { id: 42 } }) => state },
  });
  return render(
    <Provider store={store}>
      <RealtimeSync />
    </Provider>,
  );
}

describe('RealtimeSync polling cadence', () => {
  beforeEach(() => {
    fake.reset();
    vi.clearAllMocks();
    vi.useFakeTimers();
    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('reconciles once on connect, then only on the slow safety-net cadence while connected', async () => {
    renderSync();
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });
    const afterConnect = realtimeCalls();
    expect(afterConnect).toBeGreaterThanOrEqual(1);

    await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });
    expect(realtimeCalls()).toBe(afterConnect); // no 20s polling while connected

    await act(async () => { await vi.advanceTimersByTimeAsync(61_000); });
    expect(realtimeCalls()).toBe(afterConnect + 1); // 120s safety net fired
  });

  it('polls briskly while the socket is disconnected', async () => {
    renderSync();
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });
    const before = realtimeCalls();

    fake.socket.connected = false;
    await act(async () => { fake.fire('disconnect'); });

    await act(async () => { await vi.advanceTimersByTimeAsync(20_000); });
    expect(realtimeCalls()).toBe(before + 1);
    await act(async () => { await vi.advanceTimersByTimeAsync(20_000); });
    expect(realtimeCalls()).toBe(before + 2);
  });

  it('never polls from a hidden tab', async () => {
    renderSync();
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });
    const before = realtimeCalls();

    fake.socket.connected = false;
    await act(async () => { fake.fire('disconnect'); });
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });

    await act(async () => { await vi.advanceTimersByTimeAsync(45_000); });
    expect(realtimeCalls()).toBe(before);
  });
});
