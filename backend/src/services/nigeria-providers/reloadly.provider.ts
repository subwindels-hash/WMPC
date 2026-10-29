import { createError } from '../../middleware/errorHandler.js';
import { legacyServiceTestMode } from './launchGate.js';
import { loadConfig, reloadlyEndpoints } from './reloadly.config.js';
import type { Provider, ProviderResult, PurchaseInput, ProviderQuoteInput, ProviderQuote } from './types.js';

// ============================================================
// Reloadly-style international airtime adapter (170+ countries).
//
// Sandbox mode (no credentials) is deterministic: the same WMPC
// request id always produces the same provider reference, and any
// destination in a recognized country code range succeeds. Live mode
// speaks the Reloadly REST contract (OAuth token → POST /topups with
// customIdentifier = WMPC request id) and treats transport failures
// as PROCESSING/uncertain for the reconciliation sweep — the same
// doctrine as the Twilio/Vonage/Airalo adapters.
// ============================================================

const E164 = /^\+[1-9]\d{7,14}$/;
const SUPPORTED = ['INTERNATIONAL_AIRTIME'] as const;

type FetchLike = (input: string | URL, init?: RequestInit) => Promise<Response>;

const fetchFn: FetchLike = (input, init) => fetch(input, init);

interface TokenResponse { access_token?: string; token_type?: string; expires_in?: number }

export interface ReloadlyProviderDeps {
  fetch?: FetchLike;
  now?: () => Date;
  /** Overrides the config source (unit tests inject live-shaped configs). */
  loadConfig?: () => Promise<import('./reloadly.config.js').ReloadlyConfig>;
}

export function createReloadlyProvider(deps: ReloadlyProviderDeps = {}): Provider {
  const http = deps.fetch ?? fetchFn;
  const resolveConfig = deps.loadConfig ?? loadConfig;

  async function authToken(config: Awaited<ReturnType<typeof loadConfig>>): Promise<string> {
    const res = await http(reloadlyEndpoints(config.environment).auth, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ client_id: config.clientId, client_secret: config.clientSecret, grant_type: 'client_credentials' }),
    });
    if (!res.ok) throw createError(502, 'RELOADLY_AUTH_FAILED', `Reloadly auth failed (HTTP ${res.status})`);
    const payload = (await res.json()) as TokenResponse;
    if (!payload.access_token) throw createError(502, 'RELOADLY_AUTH_FAILED', 'Reloadly auth response missing access token');
    return payload.access_token;
  }

  return {
    name: 'RELOADLY',
    supportedServices: SUPPORTED,
    async isConfigured() {
      try { const config = await resolveConfig(); return config.enabled; } catch { return false; }
    },

    validatePurchase(input: PurchaseInput) {
      if (!SUPPORTED.includes(input.serviceType as (typeof SUPPORTED)[number])) {
        throw createError(400, 'RELOADLY_SERVICE_UNSUPPORTED', `Reloadly does not support ${input.serviceType}`);
      }
      if (!E164.test(String(input.destination).trim())) {
        throw createError(400, 'RELOADLY_E164_REQUIRED', 'International airtime requires an E.164 recipient number (+234…, +44…)');
      }
      const amount = Number(input.amount);
      if (!Number.isFinite(amount) || amount <= 0) throw createError(400, 'INVALID_AMOUNT', 'Airtime amount must be positive');
    },

    async quotePurchase(input: ProviderQuoteInput): Promise<ProviderQuote> {
      const config = await resolveConfig();
      const amount = Number(input.amount ?? 0);
      if (!Number.isFinite(amount) || amount <= 0) throw createError(400, 'INVALID_AMOUNT', 'A positive amount is required');
      return {
        faceValue: amount,
        currency: 'USD',
        productCode: input.productCode ?? 'INTERNATIONAL',
        label: `International airtime (${config.environment})`,
      };
    },

    async preflightPurchase(input: PurchaseInput) {
      const config = await resolveConfig();
      if (config.environment === 'live' && !config.configured) {
        throw createError(503, 'RELOADLY_NOT_CONFIGURED', 'Live Reloadly requires client credentials');
      }
      if (input.currency !== 'USD' && input.currency !== 'NGN') {
        throw createError(400, 'RELOADLY_CURRENCY_UNSUPPORTED', 'Reloadly top-ups are billed in USD or NGN');
      }
    },

    async purchase(input: PurchaseInput): Promise<ProviderResult> {
      const config = await resolveConfig();
      // Sandbox: deterministic success — no external call.
      if (config.environment === 'sandbox' || !config.configured) {
        return {
          status: 'SUCCESS',
          externalRef: `RLX-SBX-${input.requestId}`,
          message: 'Reloadly sandbox: international airtime fulfilled',
          raw: { simulated: true, requestId: input.requestId, destination: input.destination, amount: input.amount },
        };
      }
      try {
        const token = await authToken(config);
        const body = {
          recipientPhone: { countryCode: String(input.metadata?.countryCode ?? '').toUpperCase(), number: String(input.destination).replace(/^\+/, '') },
          senderPhone: { countryCode: 'NG', number: '0000000000' },
          amount: Number(input.amount),
          customIdentifier: input.requestId,
          operatorId: input.productCode && input.productCode !== 'INTERNATIONAL' ? Number(input.productCode) : undefined,
        };
        const res = await http(reloadlyEndpoints(config.environment).topups, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify(body),
        });
        const payload = (await res.json().catch(() => ({}))) as Record<string, unknown>;
        if (!res.ok) {
          const status = String(payload?.status ?? '');
          if (res.status >= 500 || res.status === 429) {
            return { status: 'PROCESSING', externalRef: `RLX-UNCERTAIN-${input.orderId}`, message: `Reloadly ${res.status}: outcome uncertain; reconciliation required`, raw: { transportUncertain: true, httpStatus: res.status } };
          }
          return { status: 'FAILED', externalRef: `RLX-${input.requestId}`, message: `Reloadly declined (${status || res.status})`, raw: payload };
        }
        const externalRef = String(payload?.transactionId ?? `RLX-${input.requestId}`);
        return {
          status: payload?.status === 'SUCCESSFUL' || payload?.status === 'DELIVERED' ? 'SUCCESS' : 'PROCESSING',
          externalRef,
          message: `Reloadly top-up ${payload?.status ?? 'accepted'}`,
          raw: payload,
        };
      } catch (error) {
        return {
          status: 'PROCESSING',
          externalRef: `RLX-UNCERTAIN-${input.orderId}`,
          message: `Reloadly outcome uncertain; reconciliation required (${error instanceof Error ? error.message : 'network error'})`,
          raw: { transportUncertain: true },
        };
      }
    },

    async checkStatus(externalRef: string): Promise<ProviderResult> {
      if (externalRef.startsWith('RLX-SBX-')) return legacyServiceTestMode()
        ? { status: 'SUCCESS', externalRef, message: 'Reloadly sandbox: fulfilled', raw: { simulated: true } }
        : { status: 'PROCESSING', externalRef, message: 'Sandbox result requires manual reconciliation', raw: { simulated: true, transportUncertain: true } };
      if (externalRef.startsWith('RLX-UNCERTAIN-')) return { status: 'PROCESSING', externalRef, message: 'Reloadly outcome requires manual reconciliation' };
      // No authoritative status lookup is implemented yet. An HTTP request
      // acceptance or a non-sandbox reference is not evidence of delivery.
      return { status: 'PROCESSING', externalRef, message: 'Reloadly status requires manual reconciliation', raw: { transportUncertain: true } };
    },
  };
}

export const reloadlyProvider = createReloadlyProvider();
