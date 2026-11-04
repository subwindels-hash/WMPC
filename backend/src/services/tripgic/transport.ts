import crypto from 'node:crypto';
import type { Prisma } from '@prisma/client';
import { createError } from '../../middleware/errorHandler.js';
import { providerFetch } from '../gateways/providerHttp.js';
import type { SupplierContext } from '../flights/types.js';
import { EXECUTABLE_OPERATIONS, type TripGicOperation } from './registry.js';
import { isTripGicServiceEnabled, tripgicPlatformContext, tripgicPrisma, withTenantContext, withTenantId, validateBaseUrl } from './store.js';

const MAX_RESPONSE_BYTES = 2 * 1024 * 1024;
const hash = (value: string) => crypto.createHash('sha256').update(value).digest('hex');
const object = (value: unknown): Record<string, unknown> => value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};

/** Structural metadata only. Neither request values nor supplier reason text are logged. */
export function redactedRequestSummary(body: unknown) {
  const record = object(body);
  return { fields: Object.keys(record).sort(), segmentCount: Array.isArray(record.segment) ? record.segment.length : 0 };
}
export function redactedResponseSummary(payload: unknown) {
  const root = object(payload);
  const data = object(root.data);
  return {
    envelopeStatus: root.status === 'success' ? 'success' : root.status === 'failed' ? 'failed' : 'unknown',
    dataFields: Object.keys(data).sort(),
    valuePresent: root.value !== undefined,
    trackingIdPresent: typeof data.tracking_id === 'string' && data.tracking_id.length > 0,
  };
}

async function boundedText(response: Response, timeoutMs: number): Promise<string> {
  if (!response.body) return '';
  const reader = response.body.getReader();
  const chunks: Buffer[] = [];
  let size = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      (async () => {
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          size += value.byteLength;
          if (size > MAX_RESPONSE_BYTES) {
            await reader.cancel().catch(() => undefined);
            throw createError(502, 'SUPPLIER_RESPONSE_TOO_LARGE', 'TripGic returned an oversized response');
          }
          // Copy into a Node Buffer: cross-realm Response streams (tests,
          // undici, proxies) can yield Uint8Array views Buffer.concat rejects.
          chunks.push(Buffer.from(value.buffer, value.byteOffset, value.byteLength));
        }
        return Buffer.concat(chunks).toString('utf8');
      })(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          void reader.cancel().catch(() => undefined);
          reject(createError(504, 'SUPPLIER_TIMEOUT', 'TripGic response timed out'));
        }, timeoutMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
    reader.releaseLock();
  }
}

export interface TripGicRequestOptions {
  operation: TripGicOperation;
  body: Record<string, unknown>;
  actorId?: number | null;
  retryOf?: number;
  fetchImpl?: typeof fetch;
}

/**
 * The only outbound TripGic transport. No arbitrary path/body proxy exists.
 * Every TripGic POST is non-idempotent until the supplier documents otherwise;
 * consequently there are NO automatic network retries, including search POSTs.
 * A logged-out/disabled service is checked again immediately before the request.
 */
export async function tripgicRequest(ctx: SupplierContext, options: TripGicRequestOptions): Promise<Record<string, unknown>> {
  const executable = EXECUTABLE_OPERATIONS[options.operation];
  if (!executable) throw createError(403, 'TRIPGIC_CONTRACT_BLOCKED', 'This TripGic operation has no certified contract');
  if (ctx.supplier.code !== 'TRIPGIC') throw createError(400, 'INVALID_SUPPLIER', 'TripGic transport requires the TripGic supplier');
  if (!await isTripGicServiceEnabled(executable.service)) throw createError(409, 'TRIPGIC_SERVICE_DISABLED', 'This TripGic service is disabled');
  const { apikey, secretecode, partnerId } = ctx.credentials;
  if (!apikey || !secretecode || !partnerId) throw createError(503, 'SUPPLIER_NOT_CONFIGURED', 'TripGic credentials are incomplete');
  const base = validateBaseUrl(ctx.supplier.baseUrl ?? ctx.credentials.baseUrl ?? '');
  const url = base + executable.path.split('/').map(encodeURIComponent).join('/');
  const timeoutMs = Math.min(Math.max(ctx.supplier.timeoutMs, 1000), 120000);
  const started = Date.now();
  const bodyText = JSON.stringify(options.body);
  // If durable evidence cannot be written, do not send an unaudited supplier call.
  const log = await withFreshLog(() => tripgicPrisma.tripGicApiLog.create({ data: withTenantId({
    service_key: executable.service, environment: ctx.supplier.environment,
    operation: options.operation, endpoint: executable.path, method: 'POST', status: 'PENDING',
    request_hash: hash(bodyText), request_summary: redactedRequestSummary(options.body),
    actor_id: options.actorId ?? ctx.audit?.actorId ?? null, retry_of: options.retryOf ?? ctx.audit?.retryOf ?? null, retryable: false,
  }) }));
  let httpStatus: number | undefined;
  let responseHash: string | undefined;
  let responseSummary: Prisma.InputJsonValue = {};
  try {
    const response = await providerFetch(url, {
      method: 'POST', redirect: 'error',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json', apikey, secretecode },
      body: bodyText,
    }, { provider: 'TripGic', operation: options.operation, retryable: false, maxAttempts: 1, timeoutMs, fetchImpl: options.fetchImpl ?? ctx.fetchImpl });
    httpStatus = response.status;
    const text = await boundedText(response, Math.max(1000, timeoutMs - (Date.now() - started)));
    responseHash = hash(text);
    if (!response.ok) throw createError(502, response.status === 401 || response.status === 403 ? 'SUPPLIER_AUTH_FAILED' : 'SUPPLIER_HTTP_ERROR', `TripGic returned HTTP ${response.status}`);
    let payload: unknown;
    try { payload = JSON.parse(text); } catch { throw createError(502, 'SUPPLIER_INVALID_RESPONSE', 'TripGic returned invalid JSON'); }
    responseSummary = redactedResponseSummary(payload);
    const root = object(payload);
    if (root.status !== 'success') throw createError(502, 'SUPPLIER_REJECTED', 'TripGic rejected the request or returned no successful result');
    await finishLog(log.id, 'SUCCESS', started, httpStatus, responseHash, responseSummary, null, false);
    return root;
  } catch (error) {
    const code = (error as { code?: string }).code ?? 'SUPPLIER_UNAVAILABLE';
    await finishLog(log.id, 'FAILED', started, httpStatus, responseHash, responseSummary, code, options.operation === 'CONNECTION_TEST');
    // Never propagate fetch's cause/URL, response body or supplier reason: they
    // can contain credentials or traveller data. The durable log has safe hashes.
    throw createError((error as { statusCode?: number }).statusCode ?? 502, code,
      code === 'SUPPLIER_AUTH_FAILED' ? 'TripGic authentication failed; check the selected environment credentials' : 'TripGic request failed; see the redacted API log');
  }
}

async function withFreshLog<T>(fn: () => Promise<T>): Promise<T> {
  const { withFreshTenantContext } = await import('../../config/database.js');
  return withFreshTenantContext(tripgicPlatformContext(), fn);
}
async function finishLog(id: number, status: string, started: number, httpStatus: number | undefined, responseHash: string | undefined, summary: Prisma.InputJsonValue, errorCode: string | null, retryable: boolean) {
  await withFreshLog(() => tripgicPrisma.tripGicApiLog.update({ where: { id }, data: {
    status, http_status: httpStatus ?? null, latency_ms: Date.now() - started,
    response_hash: responseHash ?? null, response_summary: summary,
    error_code: errorCode, retryable, completed_at: new Date(),
  } }));
}

/** Strict shared-envelope check. HTTP 200 alone is never success. */
export function requireTrackingId(payload: Record<string, unknown>): string {
  const data = object(payload.data);
  if (payload.status !== 'success' || typeof data.tracking_id !== 'string' || !data.tracking_id.trim()) {
    throw createError(502, 'SUPPLIER_INVALID_RESPONSE', 'TripGic returned no successful tracking ID');
  }
  return data.tracking_id;
}
