import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import realtimeReducer, {
  domainsForEvent,
  eventReceived,
  realtimeReset,
  snapshotReceived,
  type RealtimeDomain,
} from '@/store/realtimeSlice';
import { roomsForPrincipal } from '@/lib/realtime';
import { realtimeMiddleware } from '@/store/realtimeMiddleware';

/**
 * Web-side real-time contract.
 *
 * These tests pin the behaviour the backend relies on clients to implement:
 * de-duplication, cursor handling, domain invalidation and — most importantly —
 * that an event only ever triggers a re-read of the authoritative API.
 */

const envelope = (overrides: Partial<{ id: string; type: string; payload: Record<string, unknown> }> = {}) => ({
  id: '10',
  type: 'product.updated',
  at: '2026-10-22T10:00:00.000Z',
  aggregateType: 'product',
  aggregateId: '5',
  payload: { id: 5, price: '3100.00' },
  ...overrides,
});

describe('event → domain mapping', () => {
  it('maps catalogue events to the catalogue surface', () => {
    expect(domainsForEvent('product.created')).toEqual(['catalog']);
    expect(domainsForEvent('inventory.updated')).toEqual(['catalog', 'vendors']);
  });

  it('maps money events to both the order and wallet surfaces', () => {
    expect(domainsForEvent('payment.confirmed')).toEqual(['orders', 'wallet']);
    expect(domainsForEvent('wallet.balance_updated')).toEqual(['wallet']);
  });

  it('treats an unrecognised event as harmless', () => {
    expect(domainsForEvent('something.else')).toEqual([]);
  });

  it('treats a full-resync signal as touching every domain', () => {
    const domains = domainsForEvent('sync.required');
    expect(domains).toContain<RealtimeDomain>('catalog');
    expect(domains).toContain<RealtimeDomain>('wallet');
    expect(domains.length).toBeGreaterThan(10);
  });
});

describe('realtime slice', () => {
  it('bumps only the revisions of the affected domains', () => {
    let state = realtimeReducer(undefined, snapshotReceived({ status: 'live', transport: 'socket', cursor: '9', rooms: [], reconnects: 0, lastEventAt: null, error: null }));
    state = realtimeReducer(state, eventReceived({ envelope: envelope(), replay: false }));
    expect(state.revisions.catalog).toBe(1);
    expect(state.revisions.wallet).toBe(0);
    expect(state.cursor).toBe('10');
    expect(state.recent[0].type).toBe('product.updated');
  });

  it('ignores a duplicated envelope so effects do not run twice', () => {
    let state = realtimeReducer(undefined, eventReceived({ envelope: envelope(), replay: false }));
    const before = state.revisions.catalog;
    state = realtimeReducer(state, eventReceived({ envelope: envelope(), replay: true }));
    expect(state.revisions.catalog).toBe(before);
    expect(state.recent).toHaveLength(1);
  });

  it('keeps the connection state from the transport snapshot', () => {
    const state = realtimeReducer(
      undefined,
      snapshotReceived({ status: 'reconnecting', transport: 'sse', cursor: '42', rooms: ['topic:catalog'], reconnects: 2, lastEventAt: null, error: 'stream closed' }),
    );
    expect(state.status).toBe('reconnecting');
    expect(state.transport).toBe('sse');
    expect(state.cursor).toBe('42');
    expect(state.lastError).toBe('stream closed');
  });

  it('resets cleanly on sign-out', () => {
    let state = realtimeReducer(undefined, eventReceived({ envelope: envelope(), replay: false }));
    state = realtimeReducer(state, realtimeReset());
    expect(state.revisions.catalog).toBe(0);
    expect(state.recent).toEqual([]);
    expect(state.cursor).toBe('0');
  });
});

describe('rooms', () => {
  it('subscribes anonymous shoppers to public topics only', () => {
    expect(roomsForPrincipal(null)).toEqual(['topic:catalog', 'topic:content', 'topic:platform']);
  });

  it('scopes a signed-in account to its own channels', () => {
    const rooms = roomsForPrincipal({ userId: 7, role: 'CUSTOMER', tenantId: 1 });
    expect(rooms).toContain('user:7');
    expect(rooms).toContain('role:CUSTOMER');
    expect(rooms).toContain('tenant:1');
    expect(rooms).not.toContain('role:ADMIN');
  });

  it('gives a vendor its storefront channel', () => {
    const rooms = roomsForPrincipal({ userId: 20, role: 'VENDOR', tenantId: 1 });
    expect(rooms).toContain('vendor:20');
  });
});

describe('middleware', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('coalesces a burst of events into one catalogue refresh', async () => {
    const dispatched: unknown[] = [];
    const api = {
      getState: () => ({ auth: { isAuthenticated: false } }),
      dispatch: (action: unknown) => {
        dispatched.push(action);
        return action;
      },
    };
    const run = realtimeMiddleware(api as never)((action: unknown) => action);

    for (let i = 0; i < 5; i += 1) {
      run(eventReceived({ envelope: envelope({ id: String(30 + i) }), replay: false }));
    }
    // The API re-read is deferred and coalesced: five events, one refresh.
    expect(dispatched).toHaveLength(0);

    await vi.advanceTimersByTimeAsync(2500);
    expect(dispatched).toHaveLength(1);
    expect(typeof dispatched[0]).toBe('function'); // a thunk, not a business write
  });

  it('announces the event for page-level listeners without touching the design', () => {
    const dispatch = vi.fn();
    const api = { getState: () => ({ auth: { isAuthenticated: false } }), dispatch };
    const run = realtimeMiddleware(api as never)((action: unknown) => action);
    const listener = vi.fn();
    window.addEventListener('wmpc:realtime', listener);

    run(eventReceived({ envelope: envelope({ type: 'catalog.imported' }), replay: false }));

    expect(listener).toHaveBeenCalledTimes(1);
    window.removeEventListener('wmpc:realtime', listener);
  });
});
