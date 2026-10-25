import {
  clearMetrics,
  flushMetrics,
  getMetricsSnapshot,
  installGlobalErrorHandler,
  markStartupStage,
  recordError,
  recordMemoryWarning,
  redact,
  type MetricEvent,
} from "../src/observability/metrics";

describe("on-device metrics", () => {
  beforeEach(() => {
    clearMetrics();
    delete process.env.EXPO_PUBLIC_METRICS_URL;
  });

  it("records startup, error and memory events with elapsed timings", () => {
    markStartupStage("bootstrap:dispatch");
    recordError("checkout", "payment verification failed");
    recordMemoryWarning();

    const snapshot = getMetricsSnapshot();
    expect(snapshot.map((event) => event.kind)).toEqual([
      "startup",
      "error",
      "memory",
    ]);
    expect(snapshot[0].name).toBe("bootstrap:dispatch");
    expect(snapshot[0].elapsedMs).toBeGreaterThanOrEqual(0);
    expect(snapshot[1].message).toBe("payment verification failed");
    expect(snapshot[2].name).toBe("memory-warning");
    // Snapshot is a copy: mutating it must not touch the internal buffer.
    snapshot.length = 0;
    expect(getMetricsSnapshot()).toHaveLength(3);
  });

  it("bounds the ring buffer and never grows past MAX_EVENTS", () => {
    for (let i = 0; i < 140; i += 1) markStartupStage(`stage-${i}`);
    const snapshot = getMetricsSnapshot();
    expect(snapshot).toHaveLength(100);
    expect(snapshot[0].name).toBe("stage-40");
    expect(snapshot[99].name).toBe("stage-139");
  });

  it("redacts credentials and truncates long messages", () => {
    const cleaned = redact(
      "Authorization: Bearer abc123.def456 token=secret-value password=hunter2",
    );
    expect(cleaned).not.toContain("abc123");
    expect(cleaned).not.toContain("secret-value");
    expect(cleaned).not.toContain("hunter2");
    expect(cleaned).toContain("[REDACTED]");

    recordError("leaky", `Bearer x${"y".repeat(500)}`);
    const event = getMetricsSnapshot()[0];
    expect(event.message?.length ?? 0).toBeLessThanOrEqual(200);
    expect(event.message).toContain("[REDACTED]");
  });

  it("does not transmit anything without an endpoint or injected transport", async () => {
    markStartupStage("app:root-mount");
    await expect(flushMetrics()).resolves.toBeUndefined();
    // Events retained for a later configured flush.
    expect(getMetricsSnapshot()).toHaveLength(1);
  });

  it("flushes through an injected transport with only the fixed event shape, then clears", async () => {
    markStartupStage("bootstrap:ready");
    recordMemoryWarning();
    const transport = jest.fn(async (_events: MetricEvent[]) => undefined);

    await flushMetrics(transport);

    expect(transport).toHaveBeenCalledTimes(1);
    const events = transport.mock.calls[0][0];
    expect(events).toHaveLength(2);
    const allowedKeys = new Set(["at", "elapsedMs", "kind", "message", "name"]);
    for (const event of events) {
      // Fixed whitelist shape — no headers, user ids or free-form context.
      expect(Object.keys(event).every((key) => allowedKeys.has(key))).toBe(true);
    }
    expect(getMetricsSnapshot()).toHaveLength(0);
  });

  it("global error handler records redacted fatals and forwards to the previous handler", () => {
    const previousMock = jest.fn();
    const previous: (error: unknown, fatal?: boolean) => void = previousMock;
    const g = globalThis as unknown as {
      ErrorUtils: {
        getGlobalHandler: () => (error: unknown, fatal?: boolean) => void;
        setGlobalHandler: (handler: (error: unknown, fatal?: boolean) => void) => void;
      };
      __wmpcMetricsHandlerInstalled?: boolean;
    };
    g.__wmpcMetricsHandlerInstalled = false;
    g.ErrorUtils = {
      getGlobalHandler: () => previous,
      setGlobalHandler: (handler) => {
        g.ErrorUtils.getGlobalHandler = () => handler;
      },
    };

    installGlobalErrorHandler();
    const current = g.ErrorUtils.getGlobalHandler();
    current(new Error("Bearer leaked-token-123"), true);

    expect(previousMock).toHaveBeenCalledTimes(1);
    expect(previousMock.mock.calls[0][1]).toBe(true);
    const recorded = getMetricsSnapshot()[0];
    expect(recorded.name).toBe("fatal-js-error");
    expect(recorded.message).not.toContain("leaked-token-123");

    // Idempotent: installing again must not wrap the handler a second time.
    installGlobalErrorHandler();
    g.ErrorUtils.getGlobalHandler()(new Error("second"), false);
    expect(previousMock).toHaveBeenCalledTimes(2);
  });
});
