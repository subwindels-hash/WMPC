import {
  isRealtimeConnected,
  setRealtimeConnected,
  subscribeRealtimeConnection,
} from "../src/realtime/connection";

describe("realtime connection status", () => {
  beforeEach(() => {
    // Reset to the disconnected default between cases.
    setRealtimeConnected(false);
  });

  it("defaults to disconnected and mirrors socket state changes", () => {
    expect(isRealtimeConnected()).toBe(false);
    setRealtimeConnected(true);
    expect(isRealtimeConnected()).toBe(true);
    setRealtimeConnected(false);
    expect(isRealtimeConnected()).toBe(false);
  });

  it("notifies subscribers only on actual transitions", () => {
    const listener = jest.fn();
    const unsubscribe = subscribeRealtimeConnection(listener);

    setRealtimeConnected(true);
    setRealtimeConnected(true); // no transition -> no extra call
    setRealtimeConnected(false);

    expect(listener).toHaveBeenCalledTimes(2);
    expect(listener).toHaveBeenNthCalledWith(1, true);
    expect(listener).toHaveBeenNthCalledWith(2, false);

    unsubscribe();
    setRealtimeConnected(true);
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it("isolates a throwing listener from the rest", () => {
    const bad = jest.fn(() => {
      throw new Error("listener failure");
    });
    const good = jest.fn();
    subscribeRealtimeConnection(bad);
    subscribeRealtimeConnection(good);

    expect(() => setRealtimeConnected(true)).not.toThrow();
    expect(good).toHaveBeenCalledWith(true);
  });
});
