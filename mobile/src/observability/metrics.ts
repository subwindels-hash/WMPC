/**
 * Lightweight on-device performance and stability telemetry.
 *
 * Design constraints (see platform performance requirements):
 *  - No third-party SDK, no token/Authorization headers, no user identifiers:
 *    the buffer stores timings, stage names, redacted error messages and
 *    memory warnings only.
 *  - Bounded ring buffer so a crash loop cannot grow memory without limit.
 *  - Transport is opt-in via EXPO_PUBLIC_METRICS_URL; with no endpoint
 *    configured everything stays on device (snapshot is still available for
 *    debug builds and tests).
 */

export type MetricKind = "startup" | "error" | "memory";

export interface MetricEvent {
  kind: MetricKind;
  name: string;
  elapsedMs: number;
  message?: string;
  at: string;
}

const MAX_EVENTS = 100;
const MAX_MESSAGE_LENGTH = 200;
const MODULE_START = Date.now();

const buffer: MetricEvent[] = [];

/** Mask bearer tokens and anything that looks like a credential assignment. */
export function redact(input: string): string {
  return input
    .replace(/Bearer\s+[A-Za-z0-9._~+/-]+=*/gi, "Bearer [REDACTED]")
    .replace(/(authorization\s*[:=]\s*)\S+/gi, "$1[REDACTED]")
    .replace(/(token|password|secret|api[_-]?key)\s*[:=]\s*\S+/gi, "$1=[REDACTED]")
    .slice(0, MAX_MESSAGE_LENGTH);
}

function push(event: MetricEvent): void {
  buffer.push(event);
  if (buffer.length > MAX_EVENTS) buffer.shift();
}

/** Record a cold/warm-start milestone (module load is the zero point). */
export function markStartupStage(name: string): void {
  push({
    kind: "startup",
    name,
    elapsedMs: Date.now() - MODULE_START,
    at: new Date().toISOString(),
  });
}

/** Record a handled or fatal JS error with a redacted message. */
export function recordError(name: string, message: string): void {
  push({
    kind: "error",
    name,
    message: redact(String(message ?? "")),
    elapsedMs: Date.now() - MODULE_START,
    at: new Date().toISOString(),
  });
}

/** Record an OS memory-pressure warning (low-end device signal). */
export function recordMemoryWarning(level = "warning"): void {
  push({
    kind: "memory",
    name: "memory-warning",
    message: String(level).slice(0, 40),
    elapsedMs: Date.now() - MODULE_START,
    at: new Date().toISOString(),
  });
}

export function getMetricsSnapshot(): MetricEvent[] {
  return buffer.map((event) => ({ ...event }));
}

export function clearMetrics(): void {
  buffer.length = 0;
}

export type MetricsTransport = (events: MetricEvent[]) => Promise<void>;

/**
 * Send the buffered events. Without an injected transport or configured
 * endpoint this is a no-op, so debug/test builds never leak traffic. The
 * fetch deliberately carries no Authorization header and only the fixed
 * event shape is serialized.
 */
export async function flushMetrics(transport?: MetricsTransport): Promise<void> {
  const events = getMetricsSnapshot();
  if (!events.length) return;

  if (transport) {
    await transport(events);
    buffer.length = 0;
    return;
  }

  const endpoint = process.env.EXPO_PUBLIC_METRICS_URL;
  if (!endpoint) return;

  try {
    await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ source: "wmpc-mobile", events }),
      keepalive: true,
    });
    buffer.length = 0;
  } catch {
    // Telemetry failures must never surface to the shopper; the buffer is
    // retained and retried on the next background flush.
  }
}

type GlobalErrorHandler = (error: unknown, isFatal?: boolean) => void;

/**
 * Wrap the RN global handler so fatal JS errors are recorded before the
 * platform default behavior runs. Idempotent across remounts.
 */
export function installGlobalErrorHandler(): void {
  const g = globalThis as unknown as {
    ErrorUtils?: {
      getGlobalHandler: () => GlobalErrorHandler;
      setGlobalHandler: (handler: GlobalErrorHandler) => void;
    };
    __wmpcMetricsHandlerInstalled?: boolean;
  };
  if (!g.ErrorUtils || g.__wmpcMetricsHandlerInstalled) return;
  const previous = g.ErrorUtils.getGlobalHandler();
  g.ErrorUtils.setGlobalHandler((error, isFatal) => {
    try {
      recordError(isFatal ? "fatal-js-error" : "js-error", error instanceof Error ? error.message : String(error));
    } catch {
      /* never let telemetry break error handling */
    }
    previous(error, isFatal);
  });
  g.__wmpcMetricsHandlerInstalled = true;
}
