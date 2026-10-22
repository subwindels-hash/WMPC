/**
 * Mobile real-time contract.
 *
 * The phone must behave exactly like the browser: de-duplicate by envelope id,
 * advance a monotonic cursor, invalidate only the affected domains and refetch
 * the authoritative API instead of trusting payload values.
 */
import { roomsForPrincipal, type RealtimeEnvelope } from "../src/services/realtime.service";
import realtimeReducer, {
  domainsForEvent,
  eventReceived,
  realtimeReset,
  snapshotReceived,
  type RealtimeDomain,
} from "../src/store/realtimeSlice";

const envelope = (
  overrides: Partial<RealtimeEnvelope> = {},
): RealtimeEnvelope => ({
  id: "10",
  type: "product.updated",
  at: "2026-10-22T10:00:00.000Z",
  aggregateType: "product",
  aggregateId: "5",
  payload: { id: 5, price: "3100.00" },
  ...overrides,
});

describe("rooms", () => {
  test("anonymous devices only listen to public topics", () => {
    expect(roomsForPrincipal(null)).toEqual([
      "topic:catalog",
      "topic:content",
      "topic:platform",
    ]);
  });

  test("a signed-in shopper listens to their own channel only", () => {
    const rooms = roomsForPrincipal({ userId: 7, role: "CUSTOMER", tenantId: 1 });
    expect(rooms).toContain("user:7");
    expect(rooms).toContain("role:CUSTOMER");
    expect(rooms).not.toContain("role:ADMIN");
    expect(rooms).not.toContain("user:8");
  });

  test("a vendor device listens to its storefront", () => {
    expect(roomsForPrincipal({ userId: 20, role: "VENDOR", tenantId: 1 })).toContain(
      "vendor:20",
    );
  });
});

describe("event routing", () => {
  test("catalogue signals invalidate the catalogue", () => {
    expect(domainsForEvent("product.created")).toEqual(["catalog"]);
    expect(domainsForEvent("inventory.updated")).toEqual(["catalog", "vendors"]);
  });

  test("payment signals invalidate orders and wallet", () => {
    expect(domainsForEvent("payment.confirmed")).toEqual(["orders", "wallet"]);
  });

  test("an unknown event is ignored rather than guessed", () => {
    expect(domainsForEvent("totally.unknown")).toEqual([]);
  });

  test("a full-resync signal invalidates everything", () => {
    const domains = domainsForEvent("sync.required");
    expect(domains).toContain<RealtimeDomain>("catalog");
    expect(domains).toContain<RealtimeDomain>("wallet");
  });
});

describe("realtime reducer", () => {
  test("bumps only the affected revisions and advances the cursor", () => {
    let state = realtimeReducer(
      undefined,
      eventReceived({ envelope: envelope(), replay: true }),
    );
    expect(state.revisions.catalog).toBe(1);
    expect(state.revisions.wallet).toBe(0);
    expect(state.cursor).toBe("10");
    expect(state.recent).toHaveLength(1);
  });

  test("drops a replayed duplicate", () => {
    let state = realtimeReducer(
      undefined,
      eventReceived({ envelope: envelope(), replay: false }),
    );
    state = realtimeReducer(state, eventReceived({ envelope: envelope(), replay: true }));
    expect(state.revisions.catalog).toBe(1);
    expect(state.recent).toHaveLength(1);
  });

  test("never moves the cursor backwards on an out-of-order envelope", () => {
    let state = realtimeReducer(
      undefined,
      eventReceived({ envelope: envelope({ id: "40" }), replay: false }),
    );
    state = realtimeReducer(state, eventReceived({ envelope: envelope({ id: "12", type: "order.created" }), replay: true }));
    expect(state.cursor).toBe("40");
  });

  test("reflects the transport snapshot (offline / polling fallback)", () => {
    const state = realtimeReducer(
      undefined,
      snapshotReceived({
        status: "reconnecting",
        transport: "polling",
        cursor: "88",
        rooms: ["topic:catalog"],
        reconnects: 3,
        lastEventAt: null,
        error: "socket error",
      }),
    );
    expect(state.status).toBe("reconnecting");
    expect(state.transport).toBe("polling");
    expect(state.reconnects).toBe(3);
    expect(state.lastError).toBe("socket error");
  });

  test("sign-out clears private state", () => {
    let state = realtimeReducer(
      undefined,
      eventReceived({ envelope: envelope(), replay: false }),
    );
    state = realtimeReducer(state, realtimeReset());
    expect(state.cursor).toBe("0");
    expect(state.recent).toEqual([]);
    expect(state.revisions.catalog).toBe(0);
  });
});
