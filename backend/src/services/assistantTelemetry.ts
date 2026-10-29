/**
 * Structured, privacy-safe telemetry for the assistant (§10 of the AI 2.0 brief).
 *
 * What is recorded: the routed intent, whether retrieval ran and what it
 * returned, latency, fallback/repetition, grounding source, tool outcomes and
 * errors.
 *
 * What is NEVER recorded: the message text, names, emails, phone numbers,
 * order references, wallet figures or any tool payload. To detect repeated
 * fallbacks without storing conversation content, messages are reduced to a
 * salted SHA-256 that is compared within a single snapshot window and never
 * written anywhere.
 *
 * The store is a bounded in-process ring buffer: it answers "what is the
 * assistant doing right now" for health/monitoring without becoming a second
 * database or a place where personal data accumulates. Anything needing
 * durable history belongs in `audit_log`, which the agent runtime already
 * writes for governed actions.
 */
import { createHash } from 'node:crypto';

export interface AssistantTurnSample {
  /** Routed intent name (not user text). */
  intent: string;
  /** Final grounding source, e.g. `discovery.public`, `policy`, `cart.service`. */
  source: string;
  latencyMs: number;
  /** True when the answer was produced without any catalogue/content retrieval. */
  fallback: boolean;
  /** True when the no-repeat guard fired. */
  repeated: boolean;
  /** Number of grounded rows the answer was built from. */
  groundedRows: number;
  /** Canonical tools that ran during the turn. */
  toolCalls: string[];
  /** Coarse error class only — never a message or stack. */
  error?: string;
}

export interface AssistantTelemetrySnapshot {
  windowSize: number;
  turns: number;
  meanLatencyMs: number;
  p95LatencyMs: number;
  /** Share of turns answered without retrieval. */
  fallbackRate: number;
  /** Share of turns that hit the no-repeat guard. */
  repeatRate: number;
  /** Share of turns that produced at least one grounded row. */
  groundingRate: number;
  errorRate: number;
  /** Turns whose message hash matched an earlier turn in this window. */
  duplicateMessageRate: number;
  byIntent: Record<string, number>;
  bySource: Record<string, number>;
  toolCalls: Record<string, number>;
  errors: Record<string, number>;
}

const WINDOW = 500;
const samples: Array<AssistantTurnSample & { messageDigest?: string }> = [];
const toolErrors: Array<{ tool: string; code: string; at: number }> = [];

/** Salt keeps the digest from being a plain dictionary lookup of the message. */
const DIGEST_SALT = 'wmpc-assistant-telemetry-v1';

export function messageDigest(message: string): string {
  return createHash('sha256').update(`${DIGEST_SALT}:${String(message ?? '').trim().toLowerCase()}`).digest('hex').slice(0, 16);
}

/** Record one completed assistant turn. Never pass raw message text as intent/source. */
export function recordAssistantTurn(sample: AssistantTurnSample, message?: string): void {
  if (!sample || typeof sample.intent !== 'string' || typeof sample.source !== 'string') return;
  samples.push({
    intent: sample.intent.slice(0, 64),
    source: sample.source.slice(0, 64),
    latencyMs: Number.isFinite(sample.latencyMs) ? Math.max(0, Math.round(sample.latencyMs * 100) / 100) : 0,
    fallback: Boolean(sample.fallback),
    repeated: Boolean(sample.repeated),
    groundedRows: Number.isFinite(sample.groundedRows) ? Math.max(0, sample.groundedRows) : 0,
    toolCalls: (sample.toolCalls ?? []).filter(call => typeof call === 'string').slice(0, 8),
    ...(sample.error ? { error: String(sample.error).slice(0, 48) } : {}),
    ...(message ? { messageDigest: messageDigest(message) } : {}),
  });
  if (samples.length > WINDOW) samples.splice(0, samples.length - WINDOW);
}

/** Record a tool failure. Only the tool name and a coarse error code are kept. */
export function recordToolError(tool: string, error: unknown): void {
  const code = typeof (error as { code?: unknown })?.code === 'string'
    ? (error as { code: string }).code
    : (error as { name?: string })?.name ?? 'TOOL_ERROR';
  toolErrors.push({ tool: String(tool).slice(0, 48), code: String(code).slice(0, 48), at: Date.now() });
  if (toolErrors.length > WINDOW) toolErrors.splice(0, toolErrors.length - WINDOW);
}

function percentile(values: number[], p: number): number {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return Math.round(sorted[index] * 100) / 100;
}

function share(count: number, total: number): number {
  return total ? Math.round((count / total) * 1000) / 1000 : 0;
}

export function assistantTelemetrySnapshot(): AssistantTelemetrySnapshot {
  const total = samples.length;
  const latencies = samples.map(sample => sample.latencyMs);
  const count = <T extends string>(key: (sample: AssistantTurnSample) => T) => samples.reduce<Record<string, number>>((acc, sample) => {
    const value = key(sample);
    acc[value] = (acc[value] ?? 0) + 1;
    return acc;
  }, {});
  const digests = samples.map(sample => sample.messageDigest).filter((digest): digest is string => Boolean(digest));
  const duplicates = digests.length - new Set(digests).size;
  return {
    windowSize: WINDOW,
    turns: total,
    meanLatencyMs: total ? Math.round((latencies.reduce((sum, value) => sum + value, 0) / total) * 100) / 100 : 0,
    p95LatencyMs: percentile(latencies, 95),
    fallbackRate: share(samples.filter(sample => sample.fallback).length, total),
    repeatRate: share(samples.filter(sample => sample.repeated).length, total),
    groundingRate: share(samples.filter(sample => sample.groundedRows > 0).length, total),
    errorRate: share(samples.filter(sample => sample.error).length, total),
    duplicateMessageRate: share(duplicates, total),
    byIntent: count(sample => sample.intent),
    bySource: count(sample => sample.source),
    toolCalls: samples.reduce<Record<string, number>>((acc, sample) => {
      for (const call of sample.toolCalls) acc[call] = (acc[call] ?? 0) + 1;
      return acc;
    }, {}),
    errors: toolErrors.reduce<Record<string, number>>((acc, entry) => {
      const key = `${entry.tool}:${entry.code}`;
      acc[key] = (acc[key] ?? 0) + 1;
      return acc;
    }, {}),
  };
}

/** Test/maintenance hook. Not exposed over HTTP. */
export function resetAssistantTelemetry(): void {
  samples.length = 0;
  toolErrors.length = 0;
}
