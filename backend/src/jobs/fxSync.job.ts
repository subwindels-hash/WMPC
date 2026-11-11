/**
 * Scheduled exchange-rate refresh
 * ============================================================
 * Keeps `fx_rates` populated from a real provider so visitor-currency display
 * conversion never runs on a bundled table when the network is healthy.
 *
 * Behaviour
 * ---------
 * • Runs once shortly after boot, then on a cadence (`FX_SYNC_INTERVAL_MINUTES`,
 *   default 240 minutes). A failure never throws out of the scheduler.
 * • Provider order: `WMPC_FX_DISPLAY_PROVIDER` (default `open-er-api`), then
 *   `rest-api` when it is configured (base URL + key present). Each attempt
 *   writes its own `fx_rate_syncs` audit row, so a failed primary followed by a
 *   successful secondary is fully recorded.
 * • The bundled reference table is deliberately NOT a sync provider: writing
 *   hardcoded values into `fx_rates` would stamp them with a retrieval time and
 *   make an expired rate look live. It is used only as the explicitly-labelled
 *   display fallback in `displayCurrency.service.ts`.
 * • Disabled with `WMPC_FX_SYNC_ENABLED=false` (e.g. an air-gapped deployment
 *   that upserts rates manually through the Super Admin surface).
 */

import { syncFxRates, type FxSyncResult } from '../services/fxRateSync.service.js';
import { defaultCurrency, resetDisplayRateCache } from '../localization/displayCurrency.service.js';
import { getPricingConfig } from '../services/listingPricing.service.js';
import { redactError } from '../utils/redact.js';

const DEFAULT_PROVIDER = 'open-er-api';

export function fxSyncEnabled(): boolean {
  return (process.env.WMPC_FX_SYNC_ENABLED ?? 'true').toLowerCase() !== 'false';
}

export function fxSyncIntervalMs(): number {
  const minutes = Number(process.env.FX_SYNC_INTERVAL_MINUTES);
  const safe = Number.isFinite(minutes) && minutes >= 5 ? minutes : 240;
  return safe * 60 * 1000;
}

/** Ordered providers for one refresh cycle. */
export function providerOrder(): string[] {
  const configured = (process.env.WMPC_FX_DISPLAY_PROVIDER ?? DEFAULT_PROVIDER).trim() || DEFAULT_PROVIDER;
  const order = [configured];
  if (process.env.FX_PROVIDER_BASE_URL && configured !== 'rest-api') order.push('rest-api');
  return [...new Set(order)].filter((code) => code !== 'wmpc-reference' && code !== 'manual');
}

export interface RefreshSummary {
  attempted: string[];
  succeeded: string | null;
  results: FxSyncResult[];
}

/**
 * One refresh cycle: try each provider in order until one reports rates were
 * actually written. Returns a summary for logging/tests — never throws.
 */
export async function refreshFxRates(triggeredBy = 'scheduled'): Promise<RefreshSummary> {
  const summary: RefreshSummary = { attempted: [], succeeded: null, results: [] };
  for (const providerCode of providerOrder()) {
    summary.attempted.push(providerCode);
    try {
      const result = await syncFxRates({ triggeredBy, providerCode });
      summary.results.push(result);
      if (result.status !== 'FAILED' && result.ratesUpdated > 0) {
        summary.succeeded = providerCode;
        break;
      }
      console.warn(`[fx-sync] provider ${providerCode} returned ${result.status} (${result.errors.slice(0, 2).join('; ') || 'no detail'})`);
    } catch (error) {
      // redactError: error messages can embed URLs/addresses from provider SDKs
      // — the log-redaction contract forbids raw `.message` interpolation.
      console.warn(`[fx-sync] provider ${providerCode} threw: ${redactError(error)}`);
    }
  }
  // New rows may have landed — drop the display cache so the next page uses them.
  resetDisplayRateCache();
  if (summary.succeeded) {
    console.log(`[fx-sync] rates refreshed from ${summary.succeeded} (base ${defaultCurrency()})`);
  } else {
    console.warn('[fx-sync] no provider produced rates — display prices fall back to the labelled bundled estimate');
  }
  return summary;
}

/** Start the scheduled refresh loop; returns a stop handle for tests/shutdown. */
export function startFxSyncScheduler(): () => void {
  if (!fxSyncEnabled()) {
    console.log('[fx-sync] scheduled refresh disabled (WMPC_FX_SYNC_ENABLED=false)');
    return () => undefined;
  }
  let stopped = false;
  let inFlight = false;

  const tick = () => {
    if (stopped || inFlight) return;
    inFlight = true;
    void (async () => {
      try {
        const config = await getPricingConfig();
        if (config.provider === 'manual') {
          // Operator chose manual-only rates: never overwrite their entries.
          return;
        }
        await refreshFxRates('scheduled');
      } catch (error) {
        console.warn('[fx-sync] cycle failed:', (error as Error)?.message ?? 'unknown');
      } finally {
        inFlight = false;
      }
    })();
  };

  const firstRun = setTimeout(tick, 25_000);
  const interval = setInterval(tick, fxSyncIntervalMs());
  firstRun.unref();
  interval.unref();

  return () => {
    stopped = true;
    clearTimeout(firstRun);
    clearInterval(interval);
  };
}
