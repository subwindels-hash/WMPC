import { env } from '../../config/env.js';
import { createError } from '../../middleware/errorHandler.js';

export interface ProviderFetchOptions {
  provider: string;
  operation: string;
  retryable?: boolean;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  maxAttempts?: number;
}

function retryAfterMs(response: Response, attempt: number): number {
  const header = response.headers.get('retry-after');
  if (header) {
    const seconds = Number(header);
    if (Number.isFinite(seconds)) return Math.min(seconds * 1000, 10_000);
    const date = Date.parse(header);
    if (Number.isFinite(date)) return Math.min(Math.max(0, date - Date.now()), 10_000);
  }
  return Math.min(250 * (2 ** attempt), 4_000);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Bounded provider transport. Retries are opt-in because POST requests are
 * safe only when the caller supplied a provider idempotency reference/key.
 */
export async function providerFetch(url: string, init: RequestInit, options: ProviderFetchOptions): Promise<Response> {
  const fetchImpl = options.fetchImpl ?? fetch;
  const attempts = options.retryable ? (options.maxAttempts ?? env.PROVIDER_HTTP_MAX_ATTEMPTS) : 1;
  const timeoutMs = options.timeoutMs ?? env.PROVIDER_HTTP_TIMEOUT_MS;
  let lastError: unknown;

  for (let attempt = 0; attempt < attempts; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetchImpl(url, { ...init, signal: controller.signal });
      if ((response.status === 429 || response.status >= 500) && attempt + 1 < attempts) {
        await sleep(retryAfterMs(response, attempt));
        continue;
      }
      return response;
    } catch (error) {
      lastError = error;
      if (attempt + 1 < attempts) {
        await sleep(Math.min(250 * (2 ** attempt), 4_000));
        continue;
      }
    } finally {
      clearTimeout(timer);
    }
  }

  const reason = lastError instanceof Error ? lastError.message : 'request failed';
  throw createError(504, 'PROVIDER_TIMEOUT', `${options.provider} ${options.operation} failed after ${attempts} attempt(s): ${reason}`);
}

export function timingSafeStringEqual(actual: string | undefined, expected: string): boolean {
  if (!actual) return false;
  const left = Buffer.from(actual);
  const right = Buffer.from(expected);
  return left.length === right.length && cryptoSafeEqual(left, right);
}

function cryptoSafeEqual(left: Buffer, right: Buffer): boolean {
  // Dynamic import is unnecessary here; node:crypto is available in every
  // supported backend runtime, but keeping the helper isolated aids tests.
  return requireTimingSafeEqual(left, right);
}

import { timingSafeEqual as requireTimingSafeEqual } from 'node:crypto';
