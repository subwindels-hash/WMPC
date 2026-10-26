/**
 * FX Rate Synchronization (Session 37)
 * ============================================================
 * Provider-backed exchange-rate retrieval for the listing conversion engine.
 *
 * Two adapters, chosen by the Super Admin (`fx.policy.provider`):
 *
 *  • `wmpc-reference` (default) — WMPC's existing reference-rate table
 *    (services/currencyRates.service.ts — the documented single seam). This
 *    is the platform's own rate source, so environments without an external
 *    provider still record REAL, provenanced rates instead of inventing them
 *    inside conversion paths.
 *  • `rest-api` — a configurable open-exchange-rates style JSON endpoint
 *    ({ base, rates: { CODE: number } }), with optional API key stored
 *    WRITE-ONLY in secret_entries (`fx_provider_api_key`), request timeouts,
 *    429 rate-limit handling and bounded retries.
 *
 * Every sync writes an `fx_rate_syncs` audit row (SUCCESS | PARTIAL | FAILED)
 * with per-pair errors; `getFxMonitoring` exposes the last syncs, failures and
 * stale/missing pairs for the Super Admin UI. Conversion NEVER reads live from
 * providers — it only uses `fx_rates` rows recorded here (or manual admin
 * upserts), each stamped with provider + retrieved_at for the freshness policy.
 */

import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantContext, getServiceContext } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';
import { getCurrencyRates } from './currencyRates.service.js';
import { getPricingConfig, normalizeCurrency, DEFAULT_PRICING_CONFIG } from './listingPricing.service.js';
import { decryptSecret, secretsMasterKey, storeSecret } from './secretsKeyManagement.service.js';

const prisma = new PrismaClient(prismaClientOptions());

export const FX_PROVIDER_SECRET_KEY = 'fx_provider_api_key';

export interface ProviderRatePayload {
  base: string;
  rates: Record<string, number>;
  provider: string;
  retrievedAt: Date;
}

export interface FxProviderAdapter {
  code: string;
  label: string;
  fetchRates(base: string, symbols: string[], opts: { apiKey?: string | null; timeoutMs?: number; retries?: number }): Promise<ProviderRatePayload>;
}

export class FxProviderError extends Error {
  constructor(message: string, public readonly kind: 'TIMEOUT' | 'RATE_LIMITED' | 'INVALID_RESPONSE' | 'UNSUPPORTED' | 'NETWORK', public readonly statusCode = 502) {
    super(message);
    this.name = 'FxProviderError';
  }
}

// ---------------------------------------------------------------------------
// Adapters
// ---------------------------------------------------------------------------

/**
 * WMPC's existing reference-rate table (currencyRates.service). The
 * `perNgn` values are NGN-based; we re-base them onto the requested base.
 */
export const wmpcReferenceAdapter: FxProviderAdapter = {
  code: 'wmpc-reference',
  label: 'WMPC reference rates',
  async fetchRates(base, symbols) {
    const { rates, updatedAt } = await getCurrencyRates();
    const baseRow = rates.find((r) => r.code === base);
    if (!baseRow || baseRow.perNgn <= 0) {
      throw new FxProviderError(`Reference table has no rate for base ${base}`, 'UNSUPPORTED');
    }
    const out: Record<string, number> = {};
    for (const symbol of symbols) {
      const row = rates.find((r) => r.code === symbol);
      if (!row || row.perNgn <= 0) {
        throw new FxProviderError(`Reference table has no rate for ${symbol}`, 'UNSUPPORTED');
      }
      out[symbol] = row.perNgn / baseRow.perNgn;
    }
    return { base, rates: out, provider: 'wmpc-reference', retrievedAt: new Date(updatedAt) };
  },
};

/** Generic open-exchange-rates style REST provider (configurable endpoint). */
export const restApiAdapter: FxProviderAdapter = {
  code: 'rest-api',
  label: 'External FX REST API',
  async fetchRates(base, symbols, opts) {
    const baseUrl = process.env.FX_PROVIDER_BASE_URL ?? '';
    if (!baseUrl) {
      throw new FxProviderError('FX_PROVIDER_BASE_URL is not configured', 'UNSUPPORTED', 503);
    }
    const url = new URL(baseUrl);
    url.searchParams.set('base', base);
    url.searchParams.set('symbols', symbols.join(','));
    if (opts.apiKey) url.searchParams.set('access_key', opts.apiKey);

    const attempts = Math.max(1, opts.retries ?? 3);
    let lastError: FxProviderError = new FxProviderError('FX provider request failed', 'NETWORK');
    for (let attempt = 1; attempt <= attempts; attempt += 1) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), opts.timeoutMs ?? 8000);
      try {
        const response = await fetch(url.toString(), { signal: controller.signal, headers: { accept: 'application/json' } });
        clearTimeout(timer);
        if (response.status === 429) {
          lastError = new FxProviderError('FX provider rate limit reached', 'RATE_LIMITED', 429);
          continue; // bounded retry
        }
        if (!response.ok) {
          lastError = new FxProviderError(`FX provider responded ${response.status}`, 'INVALID_RESPONSE');
          continue;
        }
        const body = (await response.json()) as { base?: string; rates?: Record<string, number>; success?: boolean; error?: unknown };
        if (body.success === false || !body.rates || typeof body.rates !== 'object') {
          throw new FxProviderError('FX provider returned an invalid payload', 'INVALID_RESPONSE');
        }
        const rates: Record<string, number> = {};
        for (const symbol of symbols) {
          const value = Number((body.rates as Record<string, number>)[symbol]);
          if (!Number.isFinite(value) || value <= 0) {
            throw new FxProviderError(`FX provider returned no usable rate for ${symbol}`, 'INVALID_RESPONSE');
          }
          rates[symbol] = value;
        }
        return { base: String(body.base ?? base), rates, provider: 'rest-api', retrievedAt: new Date() };
      } catch (error) {
        clearTimeout(timer);
        if (error instanceof FxProviderError) {
          if (error.kind === 'INVALID_RESPONSE' && error.message.includes('no usable rate')) throw error;
          lastError = error;
          continue;
        }
        lastError = error instanceof Error && error.name === 'AbortError'
          ? new FxProviderError('FX provider request timed out', 'TIMEOUT', 504)
          : new FxProviderError(`FX provider request failed: ${(error as Error)?.message ?? 'unknown'}`, 'NETWORK');
      }
    }
    throw lastError;
  },
};

/**
 * open.er-api.com — a keyless public rate API, wired so a deployment can run on
 * real published rates with no credentials while an approved commercial provider
 * is being provisioned. The provider's own `time_last_update_unix` is used as the
 * retrieval stamp, so the freshness policy judges the AGE OF THE PUBLISHED RATE,
 * not the moment we happened to fetch it.
 *
 * Base URL is overridable (`OPEN_ER_API_BASE_URL`) for a mirror or a recorded
 * fixture in tests.
 */
export const openErApiAdapter: FxProviderAdapter = {
  code: 'open-er-api',
  label: 'Open Exchange Rate API (keyless)',
  async fetchRates(base, symbols, opts) {
    const baseUrl = (process.env.OPEN_ER_API_BASE_URL ?? 'https://open.er-api.com/v6/latest').replace(/\/$/, '');
    const url = `${baseUrl}/${encodeURIComponent(base)}`;
    const attempts = Math.max(1, opts.retries ?? 3);
    let lastError: FxProviderError = new FxProviderError('FX provider request failed', 'NETWORK');

    for (let attempt = 1; attempt <= attempts; attempt += 1) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), opts.timeoutMs ?? 8000);
      try {
        const response = await fetch(url, { signal: controller.signal, headers: { accept: 'application/json' } });
        clearTimeout(timer);
        if (response.status === 429) {
          lastError = new FxProviderError('FX provider rate limit reached', 'RATE_LIMITED', 429);
          continue;
        }
        if (!response.ok) {
          lastError = new FxProviderError(`FX provider responded ${response.status}`, 'INVALID_RESPONSE');
          continue;
        }
        const body = (await response.json()) as {
          result?: string;
          base_code?: string;
          rates?: Record<string, number>;
          time_last_update_unix?: number;
          error_type?: string;
        };
        if (body.result !== 'success' || !body.rates || typeof body.rates !== 'object') {
          throw new FxProviderError(`FX provider returned an invalid payload${body.error_type ? ` (${body.error_type})` : ''}`, 'INVALID_RESPONSE');
        }
        const rates: Record<string, number> = {};
        for (const symbol of symbols) {
          const value = Number(body.rates[symbol]);
          if (!Number.isFinite(value) || value <= 0) {
            throw new FxProviderError(`FX provider returned no usable rate for ${symbol}`, 'INVALID_RESPONSE');
          }
          rates[symbol] = value;
        }
        const stamp = Number(body.time_last_update_unix);
        return {
          base: String(body.base_code ?? base),
          rates,
          provider: 'open-er-api',
          retrievedAt: Number.isFinite(stamp) && stamp > 0 ? new Date(stamp * 1000) : new Date(),
        };
      } catch (error) {
        clearTimeout(timer);
        if (error instanceof FxProviderError) {
          if (error.kind === 'INVALID_RESPONSE' && error.message.includes('no usable rate')) throw error;
          lastError = error;
          continue;
        }
        lastError = error instanceof Error && error.name === 'AbortError'
          ? new FxProviderError('FX provider request timed out', 'TIMEOUT', 504)
          : new FxProviderError(`FX provider request failed: ${(error as Error)?.message ?? 'unknown'}`, 'NETWORK');
      }
    }
    throw lastError;
  },
};

export const FX_PROVIDERS: Record<string, FxProviderAdapter> = {
  'wmpc-reference': wmpcReferenceAdapter,
  'rest-api': restApiAdapter,
  'open-er-api': openErApiAdapter,
};

export function resolveProviderAdapter(code: string): FxProviderAdapter {
  const adapter = FX_PROVIDERS[code];
  if (!adapter) {
    throw createError(400, 'UNKNOWN_FX_PROVIDER', `Unknown FX provider “${code}”`);
  }
  return adapter;
}

// ---------------------------------------------------------------------------
// Credential handling (write-only vault)
// ---------------------------------------------------------------------------

export async function readProviderApiKey(): Promise<string | null> {
  try {
    const row = await prisma.secretEntry.findUnique({ where: { key: FX_PROVIDER_SECRET_KEY } });
    if (!row || !row.is_active) return null;
    return decryptSecret(row.encrypted_value, secretsMasterKey());
  } catch {
    return null;
  }
}

/** Store the provider API key write-only. Never returned to any API client. */
export async function saveProviderApiKey(apiKey: string): Promise<void> {
  if (!apiKey || apiKey.length < 4) {
    throw createError(400, 'INVALID_API_KEY', 'FX provider API key must be at least 4 characters');
  }
  await storeSecret(FX_PROVIDER_SECRET_KEY, apiKey, secretsMasterKey(), {
    description: 'Exchange-rate provider API key (listing conversion engine)',
    category: 'fx',
    rotationDays: 90,
  });
}

export async function providerCredentialStatus(): Promise<{ configured: boolean; maskedTail: string | null }> {
  const row = await prisma.secretEntry.findUnique({ where: { key: FX_PROVIDER_SECRET_KEY }, select: { encrypted_value: true, is_active: true } });
  if (!row || !row.is_active) return { configured: false, maskedTail: null };
  try {
    const value = decryptSecret(row.encrypted_value, secretsMasterKey());
    return { configured: true, maskedTail: value.slice(-4) };
  } catch {
    return { configured: false, maskedTail: null };
  }
}

// ---------------------------------------------------------------------------
// Sync
// ---------------------------------------------------------------------------

export interface FxSyncResult {
  id: number;
  provider: string;
  status: 'SUCCESS' | 'PARTIAL' | 'FAILED';
  baseCurrency: string;
  ratesUpdated: number;
  errors: string[];
  startedAt: string;
  finishedAt: string;
}

/**
 * Fetch rates for every enabled listing currency against the platform default
 * (and the reverse pair) and upsert them into `fx_rates` with provider +
 * retrieved_at provenance. Always writes an `fx_rate_syncs` audit row.
 */
export async function syncFxRates(input: { triggeredBy?: string; providerCode?: string; testPayload?: ProviderRatePayload } = {}): Promise<FxSyncResult> {
  const config = await getPricingConfig();
  const providerCode = input.providerCode ?? config.provider ?? DEFAULT_PRICING_CONFIG.provider;
  const adapter = resolveProviderAdapter(providerCode);
  const startedAt = new Date();
  const base = config.defaultCurrency;
  const symbols = Array.from(new Set(config.listingCurrencies.filter((c) => c !== base)));

  let payload: ProviderRatePayload;
  const errors: string[] = [];
  try {
    payload = input.testPayload
      ?? await adapter.fetchRates(base, symbols, { apiKey: await readProviderApiKey(), timeoutMs: 8000, retries: 3 });
  } catch (error) {
    const message = error instanceof FxProviderError ? `${error.kind}: ${error.message}` : `FAILED: ${(error as Error)?.message ?? 'unknown'}`;
    const row = await prisma.fxRateSync.create({
      data: {
        provider: providerCode,
        status: 'FAILED',
        base_currency: base,
        rates_updated: 0,
        errors: [message],
        triggered_by: input.triggeredBy ?? 'manual',
        started_at: startedAt,
        finished_at: new Date(),
      },
    });
    return toSyncResult(row, [message]);
  }

  let updated = 0;
  const retrievedAt = payload.retrievedAt;
  for (const symbol of symbols) {
    const rate = Number(payload.rates[symbol]);
    if (!Number.isFinite(rate) || rate <= 0) {
      errors.push(`MISSING_RATE: ${symbol}`);
      continue;
    }
    try {
      // Provider payload semantics: rates[symbol] = symbol units per 1 base.
      // fx_rates semantics: row from→to rate = `to` units per 1 `from`.
      await upsertPair(base, symbol, rate, providerCode, retrievedAt);
      await upsertPair(symbol, base, 1 / rate, providerCode, retrievedAt);
      updated += 2;
    } catch (error) {
      errors.push(`UPSERT_FAILED: ${symbol}: ${(error as Error)?.message ?? 'unknown'}`);
    }
  }

  const status = errors.length === 0 ? 'SUCCESS' : updated > 0 ? 'PARTIAL' : 'FAILED';
  const row = await prisma.fxRateSync.create({
    data: {
      provider: providerCode,
      status,
      base_currency: base,
      rates_updated: updated,
      errors,
      triggered_by: input.triggeredBy ?? 'manual',
      started_at: startedAt,
      finished_at: new Date(),
    },
  });
  return toSyncResult(row, errors);
}

async function upsertPair(from: string, to: string, rate: number, provider: string, retrievedAt: Date) {
  await withTenantContext(getServiceContext('listingPricing.service'), async (tx) =>
    tx.fxRate.upsert({
      where: { from_currency_to_currency: { from_currency: from as never, to_currency: to as never } },
      create: { from_currency: from as never, to_currency: to as never, rate: rate.toFixed(8) as never, source: 'api', provider, retrieved_at: retrievedAt },
      update: { rate: rate.toFixed(8) as never, source: 'api', provider, retrieved_at: retrievedAt },
    }),
  );
}

function toSyncResult(row: { id: number; provider: string; status: string; base_currency: string; rates_updated: number; errors: unknown; started_at: Date; finished_at: Date }, errors: string[]): FxSyncResult {
  return {
    id: row.id,
    provider: row.provider,
    status: row.status as FxSyncResult['status'],
    baseCurrency: row.base_currency,
    ratesUpdated: row.rates_updated,
    errors,
    startedAt: row.started_at.toISOString(),
    finishedAt: row.finished_at.toISOString(),
  };
}

// ---------------------------------------------------------------------------
// Monitoring
// ---------------------------------------------------------------------------

export interface FxMonitoring {
  provider: string;
  lastSync: FxSyncResult | null;
  recentFailures: FxSyncResult[];
  maxRateAgeMinutes: number;
  staleOrMissingPairs: Array<{ from: string; to: string; reason: 'MISSING' | 'STALE'; retrievedAt: string | null }>;
}

export async function getFxMonitoring(): Promise<FxMonitoring> {
  const config = await getPricingConfig();
  const [lastRow, failureRows] = await Promise.all([
    prisma.fxRateSync.findFirst({ orderBy: { id: 'desc' } }),
    prisma.fxRateSync.findMany({ where: { status: { in: ['FAILED', 'PARTIAL'] } }, orderBy: { id: 'desc' }, take: 10 }),
  ]);
  const base = config.defaultCurrency;
  const cutoff = Date.now() - config.maxRateAgeMinutes * 60_000;
  const staleOrMissingPairs: FxMonitoring['staleOrMissingPairs'] = [];
  for (const symbol of config.listingCurrencies.filter((c) => c !== base)) {
    const row = await prisma.fxRate.findUnique({ where: { from_currency_to_currency: { from_currency: symbol as never, to_currency: base as never } } });
    if (!row) {
      staleOrMissingPairs.push({ from: symbol, to: base, reason: 'MISSING', retrievedAt: null });
      continue;
    }
    const stamp = row.retrieved_at ?? row.updated_at;
    if (stamp.getTime() < cutoff) {
      staleOrMissingPairs.push({ from: symbol, to: base, reason: 'STALE', retrievedAt: stamp.toISOString() });
    }
  }
  return {
    provider: config.provider,
    lastSync: lastRow ? toSyncResult(lastRow, (lastRow.errors as string[]) ?? []) : null,
    recentFailures: failureRows.map((row) => toSyncResult(row, (row.errors as string[]) ?? [])),
    maxRateAgeMinutes: config.maxRateAgeMinutes,
    staleOrMissingPairs,
  };
}

/** Manual admin rate entry (also refreshes provenance/freshness). */
export async function upsertManualRate(from: string, to: string, rate: number, actorId?: number | null) {
  const fromCode = normalizeCurrency(from);
  const toCode = normalizeCurrency(to);
  if (!Number.isFinite(rate) || rate <= 0) {
    throw createError(400, 'INVALID_RATE', 'Rate must be a positive number');
  }
  return withTenantContext(getServiceContext('listingPricing.service'), async (tx) =>
    tx.fxRate.upsert({
      where: { from_currency_to_currency: { from_currency: fromCode as never, to_currency: toCode as never } },
      create: { from_currency: fromCode as never, to_currency: toCode as never, rate: rate.toFixed(8) as never, source: 'manual', provider: `manual-admin:${actorId ?? 'system'}`, retrieved_at: new Date() },
      update: { rate: rate.toFixed(8) as never, source: 'manual', provider: `manual-admin:${actorId ?? 'system'}`, retrieved_at: new Date() },
    }),
  );
}
