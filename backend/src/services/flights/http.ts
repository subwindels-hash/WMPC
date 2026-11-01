// ============================================================
// WMPC Flight Platform — bounded supplier HTTP transport
//
// One wrapper every adapter uses so timeout, retry semantics,
// error normalisation and latency measurement are consistent.
// POSTs are never retried unless the caller proves the provider
// accepts an idempotency key (`retryable: true` + key header).
// ============================================================

import { providerFetch } from '../gateways/providerHttp.js';
import { createError } from '../../middleware/errorHandler.js';
import type { SupplierContext } from './types.js';

export interface SupplierRequest {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH';
  body?: unknown;
  headers?: Record<string, string>;
  /** Absolute URL override; otherwise joined onto the supplier base URL. */
  url?: string;
  path?: string;
  query?: Record<string, string | number | boolean | undefined>;
  timeoutMs?: number;
  retryable?: boolean;
  operation?: string;
}

export interface SupplierResponse<T> {
  data: T;
  status: number;
  latencyMs: number;
  rawText: string;
}

export function supplierUrl(ctx: SupplierContext, pathOrUrl: string): string {
  if (/^https?:\/\//i.test(pathOrUrl)) return pathOrUrl;
  const base = String(ctx.supplier.baseUrl ?? ctx.credentials.baseUrl ?? '').replace(/\/+$/, '');
  if (!base) {
    throw createError(
      503,
      'SUPPLIER_BASE_URL_MISSING',
      `${ctx.supplier.name} has no base URL configured. Add it in Admin → Flights → Suppliers.`,
    );
  }
  return `${base}/${pathOrUrl.replace(/^\/+/, '')}`;
}

export async function supplierRequest<T = unknown>(
  ctx: SupplierContext,
  request: SupplierRequest,
): Promise<SupplierResponse<T>> {
  const base = request.url ?? supplierUrl(ctx, request.path ?? '');
  const qs = request.query
    ? Object.entries(request.query)
        .filter(([, v]) => v !== undefined && v !== null && v !== '')
        .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
        .join('&')
    : '';
  const url = qs ? `${base}${base.includes('?') ? '&' : '?'}${qs}` : base;
  const started = Date.now();
  const operation = request.operation ?? request.path ?? url;

  const headers: Record<string, string> = {
    Accept: 'application/json',
    ...(request.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    ...(request.headers ?? {}),
  };

  let response: Response;
  try {
    response = await providerFetch(
      url,
      {
        method: request.method ?? 'GET',
        headers,
        body: request.body === undefined ? undefined : JSON.stringify(request.body),
      },
      {
        provider: ctx.supplier.name,
        operation,
        retryable: Boolean(request.retryable),
        timeoutMs: request.timeoutMs ?? ctx.supplier.timeoutMs,
        fetchImpl: ctx.fetchImpl,
        maxAttempts: request.retryable ? 2 : 1,
      },
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : 'supplier request failed';
    throw createError(504, 'SUPPLIER_TIMEOUT', `${ctx.supplier.name} ${operation} failed: ${message}`);
  }

  const latencyMs = Date.now() - started;
  const rawText = await response.text();
  let parsed: unknown = undefined;
  if (rawText) {
    try {
      parsed = JSON.parse(rawText);
    } catch {
      parsed = rawText;
    }
  }

  if (!response.ok) {
    const detail = extractProviderError(parsed) ?? truncate(rawText, 400) ?? response.statusText;
    throw createError(
      response.status === 401 || response.status === 403 ? 502 : 502,
      response.status === 401 || response.status === 403 ? 'SUPPLIER_AUTH_FAILED' : 'SUPPLIER_ERROR',
      `${ctx.supplier.name} ${operation} returned HTTP ${response.status}: ${detail}`,
      { status: response.status, body: truncate(rawText, 1000) },
    );
  }

  return { data: parsed as T, status: response.status, latencyMs, rawText };
}

function truncate(value: string | undefined | null, max: number): string | undefined {
  if (!value) return undefined;
  return value.length > max ? `${value.slice(0, max)}…` : value;
}

/** Best-effort extraction of a human-readable provider error from any envelope shape. */
export function extractProviderError(payload: unknown): string | undefined {
  if (!payload || typeof payload !== 'object') {
    return typeof payload === 'string' ? truncate(payload, 300) : undefined;
  }
  const obj = payload as Record<string, unknown>;
  const direct = ['message', 'error_description', 'reason', 'detail', 'errorMessage', 'Message', 'title'];
  for (const key of direct) {
    const value = obj[key];
    if (typeof value === 'string' && value.trim()) return truncate(value, 300);
  }
  if (Array.isArray(obj.errors)) {
    const first = obj.errors[0];
    if (typeof first === 'string') return truncate(first, 300);
    if (first && typeof first === 'object') {
      const message = (first as Record<string, unknown>).message
        ?? (first as Record<string, unknown>).title
        ?? (first as Record<string, unknown>).detail;
      if (typeof message === 'string') return truncate(message, 300);
    }
  }
  const nested = obj.error;
  if (typeof nested === 'string') return truncate(nested, 300);
  if (nested && typeof nested === 'object') return extractProviderError(nested);
  return undefined;
}

/** Parse ISO-8601-ish supplier timestamps into ISO (UTC) without throwing. */
export function isoOrUndefined(value: unknown): string | undefined {
  if (typeof value !== 'string' || !value.trim()) return undefined;
  const withZone = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(value.trim()) ? value.trim() : `${value.trim()}Z`;
  const date = new Date(withZone);
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
}

/** Minutes between two timestamps; falls back to a provided duration string ("1h:20m"). */
export function durationMinutes(departAt: string | undefined, arriveAt: string | undefined, durationText?: unknown): number {
  if (departAt && arriveAt) {
    const diff = (new Date(arriveAt).getTime() - new Date(departAt).getTime()) / 60000;
    if (Number.isFinite(diff) && diff > 0) return Math.round(diff);
  }
  if (typeof durationText === 'string') {
    const hours = /(\d+)\s*h/i.exec(durationText);
    const minutes = /(\d+)\s*m/i.exec(durationText);
    if (hours || minutes) return Number(hours?.[1] ?? 0) * 60 + Number(minutes?.[1] ?? 0);
  }
  return 0;
}

export function roundMoney(value: number): number {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}
