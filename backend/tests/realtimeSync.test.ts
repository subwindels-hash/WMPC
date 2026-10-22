import { describe, it, expect } from 'vitest';
import {
  canJoinRoom,
  canReceiveEvent,
  defaultAudience,
  normalizeEventType,
  realtimeEventKey,
  resolveAudience,
  roomsForAudience,
  sanitizeRealtimePayload,
  type Audience,
  type Principal,
} from '../src/realtime/eventCatalog.js';
import { dispatchOnce, filterReplayForPrincipal, type DispatchEvent } from '../src/realtime/dispatcher.js';
import { backoffMs } from '../src/realtime/retryPolicy.js';

/* --------------------------------------------------------------- helpers -- */

const customer: Principal = { userId: 7, role: 'CUSTOMER', tenantId: 1 };
const otherCustomer: Principal = { userId: 8, role: 'CUSTOMER', tenantId: 1 };
const vendor: Principal = { userId: 20, role: 'VENDOR', tenantId: 1, vendorId: 20 };
const otherVendor: Principal = { userId: 21, role: 'VENDOR', tenantId: 1, vendorId: 21 };
const admin: Principal = { userId: 90, role: 'ADMIN', tenantId: 1 };
const superAdmin: Principal = { userId: 91, role: 'SUPER_ADMIN', tenantId: null };
const anonymous: Principal = { userId: null, role: null, tenantId: null, anonymous: true };

function memoryStore(events: DispatchEvent[]) {
  const state = { events, dispatched: [] as string[], failures: [] as Array<{ id: string; attempts: number }> };
  return {
    state,
    store: {
      async claimPending(limit: number) {
        return state.events.filter((event) => !state.dispatched.includes(String(event.id))).slice(0, limit);
      },
      async markDispatched(ids: Array<bigint | number>) {
        state.dispatched.push(...ids.map(String));
      },
      async markFailed(id: bigint | number, attempts: number) {
        state.failures.push({ id: String(id), attempts });
      },
    },
  };
}

function memoryHub(failing = new Set<string>()) {
  const delivered: Array<{ rooms: string[]; id: string }> = [];
  return {
    delivered,
    hub: {
      async broadcast(rooms: string[], envelope: { id: string }) {
        if (failing.has(envelope.id)) throw new Error('socket offline');
        delivered.push({ rooms, id: envelope.id });
      },
    },
  };
}

/* ------------------------------------------------------- catalogue rules -- */

describe('event catalogue', () => {
  it('normalises producer aliases onto canonical event types', () => {
    expect(normalizeEventType('product.price_changed')).toBe('product.updated');
    expect(normalizeEventType('payment.succeeded')).toBe('payment.confirmed');
    expect(normalizeEventType('announcement.created')).toBe('announcement.published');
    expect(normalizeEventType('product.updated')).toBe('product.updated');
    expect(normalizeEventType('something.else')).toBeNull();
  });

  it('builds idempotent event keys', () => {
    expect(realtimeEventKey('product.updated', 'product', 12)).toBe('product.updated:product:12');
    expect(realtimeEventKey('product.updated', 'product', 12, 'v2')).toBe('product.updated:product:12:v2');
    expect(realtimeEventKey('x', null, null)).toBe('x:aggregate:none');
  });

  it('maps catalog/content/platform changes to public topics', () => {
    expect(roomsForAudience(defaultAudience('product.updated'), null)).toEqual(['topic:catalog']);
    expect(roomsForAudience(defaultAudience('announcement.published'), null)).toEqual(['topic:content']);
    expect(roomsForAudience(defaultAudience('feature.updated'), null)).toEqual(['topic:platform']);
  });

  it('routes orders to their owners and to the back office', () => {
    const audience = resolveAudience('order.created', { scope: 'USER', userIds: [7, 20], backOffice: true });
    expect(roomsForAudience(audience, 1).sort()).toEqual(
      ['role:ADMIN', 'role:SUPER_ADMIN', 'user:20', 'user:7'].sort(),
    );
  });

  it('keeps account-private events out of back-office rooms', () => {
    // Wallet/payment payloads are per-account: no `backOffice` flag means the
    // event is never copied to role rooms, even though the family default
    // mentions ADMIN.
    const wallet = resolveAudience('wallet.balance_updated', { scope: 'USER', userIds: [7] });
    expect(roomsForAudience(wallet, 1)).toEqual(['user:7']);
    expect(canReceiveEvent(wallet, 1, admin)).toBe(false);
  });

  it('honours the explicit back-office flag on replay too', () => {
    const order = { scope: 'USER', userIds: [7, 20], backOffice: true } as Audience;
    expect(canReceiveEvent(order, 1, admin)).toBe(true);
    expect(canReceiveEvent(order, 1, superAdmin)).toBe(true);
    expect(canReceiveEvent(order, 1, vendor)).toBe(true);
    expect(canReceiveEvent(order, 1, otherVendor)).toBe(false);
  });
});

/* ----------------------------------------------------------- authorization */

describe('subscription authorization', () => {
  it('lets a user join only their own private channel', () => {
    expect(canJoinRoom('user:7', customer)).toBe(true);
    expect(canJoinRoom('user:8', customer)).toBe(false);
    expect(canJoinRoom('user:7', anonymous)).toBe(false);
  });

  it('lets a vendor join their own storefront but not another vendor', () => {
    expect(canJoinRoom('vendor:20', vendor)).toBe(true);
    expect(canJoinRoom('vendor:21', vendor)).toBe(false);
    expect(canJoinRoom('vendor:20', admin)).toBe(true);
  });

  it('keeps admin channels away from customers, including the super-admin channel', () => {
    expect(canJoinRoom('role:ADMIN', customer)).toBe(false);
    expect(canJoinRoom('role:ADMIN', admin)).toBe(true);
    expect(canJoinRoom('role:SUPER_ADMIN', admin)).toBe(false);
    expect(canJoinRoom('role:SUPER_ADMIN', superAdmin)).toBe(true);
  });

  it('scopes tenant rooms to their members and the super admin', () => {
    expect(canJoinRoom('tenant:1', customer)).toBe(true);
    expect(canJoinRoom('tenant:2', customer)).toBe(false);
    expect(canJoinRoom('tenant:2', superAdmin)).toBe(true);
  });

  it('allows anonymous clients the public topics only', () => {
    expect(canJoinRoom('topic:catalog', anonymous)).toBe(true);
    expect(canJoinRoom('topic:content', anonymous)).toBe(true);
    expect(canJoinRoom('user:7', anonymous)).toBe(false);
    expect(canJoinRoom('tenant:1', anonymous)).toBe(false);
  });
});

/* -------------------------------------------------------------- replay ACL */

describe('replay authorization (reconnect catch-up)', () => {
  const walletEvent = {
    id: 10,
    tenant_id: 1,
    audience: { scope: 'USER', userIds: [7] } as Audience,
  };
  const catalogEvent = {
    id: 11,
    tenant_id: null,
    audience: { scope: 'PUBLIC', topics: ['catalog'] } as Audience,
  };
  const adminEvent = { id: 12, tenant_id: 1, audience: { scope: 'ROLE', roles: ['ADMIN'] } as Audience };

  it('returns only events the principal was entitled to receive', () => {
    const rows = [walletEvent, catalogEvent, adminEvent];
    expect(filterReplayForPrincipal(rows, customer, 0).map((e) => e.id)).toEqual([10, 11]);
    expect(filterReplayForPrincipal(rows, otherCustomer, 0).map((e) => e.id)).toEqual([11]);
    expect(filterReplayForPrincipal(rows, admin, 0).map((e) => e.id)).toEqual([11, 12]);
    expect(filterReplayForPrincipal(rows, anonymous, 0).map((e) => e.id)).toEqual([11]);
  });

  it('never replays an event at or before the caller cursor', () => {
    expect(filterReplayForPrincipal([walletEvent, catalogEvent], customer, 10).map((e) => e.id)).toEqual([11]);
  });

  it('keeps cursor order so a client can resume without gaps', () => {
    const rows = [
      { id: 13, tenant_id: null, audience: { scope: 'PUBLIC', topics: ['content'] } as Audience },
      { id: 12, tenant_id: 1, audience: { scope: 'USER', userIds: [7] } as Audience },
      { id: 11, tenant_id: null, audience: { scope: 'PUBLIC', topics: ['catalog'] } as Audience },
    ];
    // Out-of-order storage must still replay ascending, or the client cursor
    // would skip a lower id forever.
    expect(filterReplayForPrincipal(rows, customer, 0).map((e) => Number(e.id))).toEqual([11, 12, 13]);
    expect(filterReplayForPrincipal(rows, superAdmin, 0).map((e) => Number(e.id))).toEqual([11, 13]);
  });
});

/* ------------------------------------------------------------- payload PII */

describe('payload sanitisation', () => {
  it('strips credentials and personal identifiers at any depth', () => {
    const clean = sanitizeRealtimePayload({
      id: 9,
      price: '2500.00',
      password: 'hunter2',
      refreshToken: 'abc',
      card: { number: '4111111111111111', cvv: '123' },
      kyc: { bvn: '12345678901' },
      nested: [{ apiKey: 'sk_live_x', name: 'Rice' }],
      authorization: 'Bearer xyz',
      token_count: 12,
    }) as Record<string, unknown>;

    expect(clean).toMatchObject({ id: 9, price: '2500.00', token_count: 12 });
    for (const key of ['password', 'refreshToken', 'card', 'kyc', 'authorization']) {
      expect(clean).not.toHaveProperty(key);
    }
    expect(JSON.stringify(clean)).not.toContain('4111');
    expect(JSON.stringify(clean)).not.toContain('sk_live');
  });
});

/* -------------------------------------------------------------- dispatcher */

describe('outbox dispatcher', () => {
  const events: DispatchEvent[] = [
    { id: 1, type: 'product.created', tenant_id: null, audience: { scope: 'PUBLIC', topics: ['catalog'] }, payload: { id: 1, name: 'Samsung' }, attempts: 0 },
    { id: 2, type: 'wallet.balance_updated', tenant_id: 1, audience: { scope: 'USER', userIds: [7] }, payload: { balance: 500 }, attempts: 0 },
    { id: 3, type: 'order.created', tenant_id: 1, audience: { scope: 'USER', userIds: [7, 20] }, payload: { id: 3 }, attempts: 0 },
  ];

  it('delivers every queued event once, in id order, to its authorized rooms', async () => {
    const { store, state } = memoryStore([...events]);
    const { hub, delivered } = memoryHub();
    const result = await dispatchOnce({ store, hub });

    expect(result.delivered).toBe(3);
    expect(delivered.map((entry) => entry.id)).toEqual(['1', '2', '3']);
    expect(delivered[0].rooms).toEqual(['topic:catalog']);
    expect(delivered[1].rooms).toEqual(['user:7']);
    expect(state.dispatched.sort()).toEqual(['1', '2', '3']);
  });

  it('marks a failed delivery for retry instead of losing the event', async () => {
    const { store, state } = memoryStore([...events]);
    const { hub, delivered } = memoryHub(new Set(['2']));
    const result = await dispatchOnce({ store, hub });

    expect(result.delivered).toBe(2);
    expect(result.failed).toBe(1);
    expect(delivered.map((entry) => entry.id)).toEqual(['1', '3']);
    expect(state.failures).toEqual([{ id: '2', attempts: 0 }]);
    expect(state.dispatched).not.toContain('2');
  });

  it('dead-letters after the attempt ceiling is reached', async () => {
    const { store } = memoryStore([{ ...events[0], attempts: 7 }]);
    const { hub } = memoryHub(new Set(['1']));
    const result = await dispatchOnce({ store, hub, maxAttempts: 8 });
    expect(result.deadLettered).toBe(1);
  });

  it('applies exponential backoff with a 5 minute ceiling', () => {
    expect(backoffMs(1)).toBe(2_000);
    expect(backoffMs(2)).toBe(4_000);
    expect(backoffMs(3)).toBe(8_000);
    expect(backoffMs(20)).toBe(300_000);
  });
});

/* --------------------------------------------------------- two-client sync */

describe('web ⇄ mobile synchronization', () => {
  /** Minimal socket server model: rooms with subscribed clients. */
  function miniServer() {
    const rooms = new Map<string, Set<string>>();
    const inbox = new Map<string, Array<{ id: string; type: string }>>();
    return {
      join(client: string, room: string) {
        if (!rooms.has(room)) rooms.set(room, new Set());
        rooms.get(room)!.add(client);
        if (!inbox.has(client)) inbox.set(client, []);
      },
      broadcast(roomList: string[], envelope: { id: string; type: string }) {
        for (const room of roomList) {
          for (const client of rooms.get(room) ?? []) {
            const list = inbox.get(client) ?? [];
            // At-least-once delivery can duplicate; clients de-duplicate by id.
            if (!list.some((entry) => entry.id === envelope.id)) {
              list.push({ id: envelope.id, type: envelope.type });
            }
            inbox.set(client, list);
          }
        }
      },
      messages(client: string) {
        return inbox.get(client) ?? [];
      },
    };
  }

  it('an admin product edit reaches the mobile client and not an unrelated user', async () => {
    const server = miniServer();
    // Anonymous/storefront clients join the public catalogue topic; a private
    // wallet event is only reachable by its owner's user room.
    server.join('mobile-app', 'topic:catalog');
    server.join('web-storefront', 'topic:catalog');
    server.join('wallet-owner', 'user:7');
    server.join('stranger', 'topic:content');

    const { store } = memoryStore([
      { id: 100, type: 'product.updated', tenant_id: null, audience: { scope: 'PUBLIC', topics: ['catalog'] }, payload: { id: 5, price: '9000.00' }, attempts: 0 },
      { id: 101, type: 'wallet.balance_updated', tenant_id: 1, audience: { scope: 'USER', userIds: [7] }, payload: { balance: 1500 }, attempts: 0 },
    ]);
    const hub = { broadcast: (rooms: string[], envelope: { id: string; type: string }) => server.broadcast(rooms, envelope) };

    await dispatchOnce({ store, hub });

    expect(server.messages('mobile-app')).toEqual([{ id: '100', type: 'product.updated' }]);
    expect(server.messages('web-storefront')).toEqual([{ id: '100', type: 'product.updated' }]);
    expect(server.messages('wallet-owner')).toEqual([{ id: '101', type: 'wallet.balance_updated' }]);
    expect(server.messages('stranger')).toEqual([]);
  });

  it('a reconnect replays exactly the missed events, without duplicates', async () => {
    const rows = [
      { id: 200, tenant_id: null, audience: { scope: 'PUBLIC', topics: ['catalog'] } as Audience },
      { id: 201, tenant_id: 1, audience: { scope: 'USER', userIds: [7] } as Audience },
      { id: 202, tenant_id: null, audience: { scope: 'PUBLIC', topics: ['content'] } as Audience },
    ];
    // Client saw 200 before dropping offline; the other two arrived meanwhile.
    const missed = filterReplayForPrincipal(rows, customer, 200);
    expect(missed.map((event) => event.id)).toEqual([201, 202]);

    // Replaying twice must not duplicate the effects: the cursor moves forward.
    const afterReplay = filterReplayForPrincipal(rows, customer, 202);
    expect(afterReplay).toEqual([]);
  });
});
