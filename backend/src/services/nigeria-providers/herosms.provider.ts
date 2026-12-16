import { createError } from '../../middleware/errorHandler.js';
import { getHerosmsFullConfig, type HerosmsFullConfig } from './herosms.config.js';
import type { Provider, ProviderResult, PurchaseInput } from './types.js';

// ============================================================
// HeroSMS (SMS-Activate-compatible activation numbers) adapter.
//
// HeroSMS sells "activations": a rented phone number that receives a one-time
// code from a target service. WMPC uses it for two communications products:
//
//  • VIRTUAL_NUMBER — buy a number; the activation id is the provider ref and
//    the number is released by cancelling the activation.
//  • OTP — buy an activation and confirm the code it receives through
//    `checkHerosmsOtp` (the customer supplies the code they received).
//
// Both documented transports on hero-sms.com are used here:
//  • REST v1 (`https://hero-sms.com/api/v1`, `Authorization: ApiKey <token>`)
//    for activations, offers and OTP retrieval — JSON in and out.
//  • The SMS-Activate-compatible handler (`/stubs/handler_api.php?action=…`)
//    for the account balance and activation status, which only exist there.
//    Its errors are plain-text tokens on HTTP 200, so the body (not the status)
//    decides success.
//
// Doctrine matches the Twilio/Vonage adapters: configuration fails closed
// (503 HEROSMS_NOT_CONFIGURED), definite API rejections are FAILED with the
// payload retained for reconciliation, and a transport failure on the create
// call is never assumed to be a failure — it returns PROCESSING with a
// HEROSMS-UNCERTAIN-<orderId> reference for manual reconciliation.
// ============================================================

export const HEROSMS_LEGACY_URL = 'https://hero-sms.com/stubs/handler_api.php';
export const HEROSMS_V1_BASE = 'https://hero-sms.com/api/v1';

const SUPPORTED = ['VIRTUAL_NUMBER', 'OTP'] as const;
const SERVICE_CODE = /^[A-Za-z]{2,4}$/;
const ACTIVATION_ID = /^\d{1,20}$/;
const RESELLER_REF = /^[a-zA-Z0-9_.@-]{1,36}$/;
const OTP_CODE = /^[A-Za-z0-9]{4,10}$/;
const OPERATOR_LIST = /^([a-zA-Z0-9!_]{2,},)*[_a-zA-Z0-9!]{2,}$/;

type FetchLike = (input: string | URL | Request, init?: RequestInit) => Promise<Response>;

export interface HerosmsProviderDependencies {
  loadConfig?: () => Promise<HerosmsFullConfig>;
  fetchFn?: FetchLike;
  /** Accepted for adapter parity; HeroSMS requests carry no signed timestamp. */
  now?: () => Date;
}

// HeroSMS addresses countries by numeric id from its own ?action=getCountries
// catalogue, never by ISO code. This table maps ISO 3166-1 alpha-2 (the value
// the WMPC phone-number search endpoint accepts) to that catalogue id.
const HEROSMS_COUNTRY_IDS: Record<string, number> = {
  AE: 95, AF: 74, AG: 169, AI: 181, AL: 155, AM: 148, AO: 76, AR: 39, AT: 50, AU: 175, AW: 179,
  AZ: 35, BA: 108, BB: 118, BD: 60, BE: 82, BF: 152, BG: 83, BH: 145, BI: 119, BJ: 120, BM: 1003,
  BN: 121, BO: 92, BR: 73, BS: 122, BT: 158, BW: 123, BY: 51, BZ: 124, CA: 36, CD: 18, CF: 125,
  CG: 150, CH: 173, CI: 27, CL: 151, CM: 41, CN: 3, CO: 33, CR: 93, CU: 113, CV: 186, CY: 77, CZ: 63,
  DE: 43, DJ: 168, DK: 172, DM: 126, DO: 109, DZ: 58, EC: 105, EE: 34, EG: 21, ER: 176, ES: 56,
  ET: 71, FI: 163, FJ: 189, FR: 78, GA: 154, GB: 16, GD: 127, GE: 128, GF: 162, GH: 38, GI: 201,
  GL: 1008, GM: 28, GN: 68, GP: 160, GQ: 167, GR: 129, GT: 94, GW: 130, GY: 131, HK: 14, HN: 88,
  HR: 45, HT: 26, HU: 84, ID: 6, IE: 23, IL: 13, IN: 22, IQ: 47, IR: 57, IS: 132, IT: 86, JM: 103,
  JO: 116, JP: 1001, KE: 8, KG: 11, KH: 24, KM: 133, KN: 134, KR: 1002, KW: 100, KY: 170, KZ: 2,
  LA: 25, LB: 153, LC: 164, LI: 1005, LK: 64, LR: 135, LS: 136, LT: 44, LU: 165, LV: 49, LY: 102,
  MA: 37, MC: 144, MD: 85, ME: 171, MG: 17, MK: 183, ML: 69, MM: 5, MN: 72, MO: 20, MQ: 1011,
  MR: 114, MS: 180, MT: 199, MU: 157, MV: 159, MW: 137, MX: 54, MY: 7, MZ: 80, NA: 138, NC: 185,
  NE: 139, NG: 19, NI: 90, NL: 48, NO: 174, NP: 81, NU: 204, NZ: 67, OM: 107, PA: 112, PE: 65,
  PG: 79, PH: 4, PK: 66, PL: 15, PR: 97, PS: 188, PT: 117, PY: 87, QA: 111, RE: 146, RO: 32, RS: 29,
  RU: 0, RW: 140, SA: 53, SC: 184, SD: 1010, SE: 46, SG: 196, SI: 59, SK: 141, SL: 115, SN: 61,
  SO: 149, SR: 142, SS: 177, ST: 178, SV: 101, SX: 1006, SY: 1333, SZ: 106, TD: 42, TG: 99, TH: 52,
  TJ: 143, TL: 91, TM: 161, TN: 89, TR: 62, TT: 104, TW: 55, TZ: 9, UA: 1, UG: 75, UK: 16, US: 187,
  UY: 156, UZ: 40, VC: 166, VE: 70, VN: 10, VU: 1007, YD: 30, YE: 30, ZA: 31, ZM: 147, ZW: 96,
};

const LEGACY_ERRORS = new Set([
  'BAD_ACTION', 'BAD_KEY', 'NO_KEY', 'ERROR_SQL', 'BAD_SERVICE', 'BAD_STATUS', 'NO_NUMBERS',
  'NO_ACTIVATION', 'WRONG_ACTIVATION_ID', 'EARLY_CANCEL_DENIED', 'CHANNELS_LIMIT',
  'OPERATORS_NOT_FOUND', 'ORDER_ALREADY_EXISTS', 'NO_ACTIVATIONS', 'NO_BALANCE', 'BANNED',
  'WRONG_MAX_PRICE', 'OTP_RECEIVED', 'ACCOUNT_INACTIVE', 'SERVICE_NOT_AVAILABLE',
  'ACTIVATION_NOT_ACTIVE', 'FINISHED', 'REFUNDED', 'CANCELED', 'FREE_CANCELLATION_EXPIRED',
  'NOT_FOUND', 'SERVER_ERROR', 'SIM_OFFLINE',
]);

const LEGACY_MESSAGES: Record<string, string> = {
  BAD_KEY: 'HeroSMS rejected the API key',
  NO_KEY: 'HeroSMS API key is missing',
  NO_BALANCE: 'HeroSMS account balance is insufficient',
  NO_NUMBERS: 'No HeroSMS numbers are available for this service and country',
  NO_ACTIVATION: 'HeroSMS activation was not found',
  WRONG_ACTIVATION_ID: 'HeroSMS activation reference is invalid',
  EARLY_CANCEL_DENIED: 'HeroSMS refused cancellation during the minimum activation period',
  FREE_CANCELLATION_EXPIRED: 'HeroSMS free-cancellation window has expired',
  OTP_RECEIVED: 'HeroSMS activation already received an OTP and cannot be cancelled',
  BANNED: 'HeroSMS account is banned',
  WRONG_MAX_PRICE: 'HeroSMS maximum price is below the current minimum',
  CHANNELS_LIMIT: 'HeroSMS account reached its concurrent activation limit',
  BAD_SERVICE: 'HeroSMS service code is not offered',
  BAD_STATUS: 'HeroSMS status transition is not allowed',
  ACTIVATION_NOT_ACTIVE: 'HeroSMS activation is no longer active',
  FINISHED: 'HeroSMS activation is already finished',
  REFUNDED: 'HeroSMS activation was already refunded',
  CANCELED: 'HeroSMS activation was already cancelled',
  NOT_FOUND: 'HeroSMS resource was not found',
  SERVICE_NOT_AVAILABLE: 'HeroSMS service is not available for sale',
  ACCOUNT_INACTIVE: 'HeroSMS account is inactive',
  SERVER_ERROR: 'HeroSMS reported an internal error',
};

function object(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function str(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

function num(value: unknown): number | undefined {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function parseJson(text: string): unknown {
  try { return text ? JSON.parse(text) : undefined; } catch { return undefined; }
}

function metadataString(metadata: Record<string, unknown> | undefined, key: string): string | undefined {
  const value = metadata?.[key];
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

function legacyMessage(code: string): string {
  return LEGACY_MESSAGES[code] ?? `HeroSMS rejected the request (${code})`;
}

/** A definite HeroSMS rejection (HTTP error, JSON error body, or legacy text token). */
class HerosmsApiError extends Error {
  constructor(
    message: string,
    readonly statusCode: number,
    readonly apiCode: string,
    readonly payload: Record<string, unknown>,
  ) {
    super(message);
    this.name = 'HerosmsApiError';
  }
}

function herosmsHttpError(error: HerosmsApiError, fallbackCode: string) {
  const auth = error.apiCode === 'BAD_KEY' || error.apiCode === 'NO_KEY' || error.statusCode === 401 || error.statusCode === 403;
  return createError(502, auth ? 'HEROSMS_AUTH_FAILED' : fallbackCode, error.message);
}

function assertConfig(config: HerosmsFullConfig): void {
  if (!config.enabled || !config.configured || !config.apiKey) {
    throw createError(503, 'HEROSMS_NOT_CONFIGURED', 'HeroSMS is disabled or its API key is not configured');
  }
}

/** Legacy responses are text on HTTP 200; the first token names the failure. */
function legacyRejection(text: string, action: string): HerosmsApiError | undefined {
  const body = text.trim();
  if (!body) return undefined;
  const token = body.split(/[:\s]/, 1)[0];
  if (LEGACY_ERRORS.has(token)) {
    return new HerosmsApiError(legacyMessage(token), 200, token, {
      protocol: 'legacy', action, title: token, details: body.slice(0, 500),
    });
  }
  const parsed = parseJson(body);
  if (parsed !== undefined) {
    const row = object(parsed);
    if (String(row.status ?? '').toLowerCase() === 'false' || (typeof row.title === 'string' && typeof row.details === 'string')) {
      const title = str(row.title) ?? 'REQUEST_REJECTED';
      const message = str(row.details) ?? str(row.msg) ?? legacyMessage(title);
      return new HerosmsApiError(message, 200, title, { protocol: 'legacy', action, ...row });
    }
  }
  return undefined;
}

class HerosmsClient {
  constructor(private readonly config: HerosmsFullConfig, private readonly fetchFn: FetchLike) {}

  private abortControl(): { signal: AbortSignal; clear: () => void } {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.config.timeoutMs);
    return { signal: controller.signal, clear: () => clearTimeout(timer) };
  }

  async legacy(action: string, params: Record<string, string | number | undefined> = {}): Promise<string> {
    const url = new URL(HEROSMS_LEGACY_URL);
    url.searchParams.set('api_key', this.config.apiKey!);
    url.searchParams.set('action', action);
    for (const [key, value] of Object.entries(params)) if (value !== undefined) url.searchParams.set(key, String(value));
    const { signal, clear } = this.abortControl();
    try {
      const response = await this.fetchFn(url.toString(), { method: 'GET', headers: { accept: 'application/json, text/plain, */*' }, signal });
      const text = (await response.text()).trim();
      if (!response.ok) {
        const apiCode = response.status === 401 || response.status === 403 ? 'BAD_KEY' : response.status === 402 ? 'NO_BALANCE' : `HTTP_${response.status}`;
        throw new HerosmsApiError(LEGACY_MESSAGES[apiCode] ?? `HeroSMS HTTP ${response.status}`, response.status, apiCode, {
          protocol: 'legacy', action, httpStatus: response.status, title: apiCode, details: text.slice(0, 500),
        });
      }
      const rejection = legacyRejection(text, action);
      if (rejection) throw rejection;
      return text;
    } finally {
      clear();
    }
  }

  async v1(path: string, method: 'GET' | 'POST' | 'DELETE', body?: Record<string, unknown>): Promise<Record<string, unknown>> {
    const { signal, clear } = this.abortControl();
    try {
      const response = await this.fetchFn(`${HEROSMS_V1_BASE}${path}`, {
        method,
        headers: {
          accept: 'application/json',
          authorization: `ApiKey ${this.config.apiKey!}`,
          ...(body ? { 'content-type': 'application/json' } : {}),
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
        signal,
      });
      if (response.status === 204) return {};
      const text = await response.text();
      const parsed = parseJson(text);
      const payload = object(parsed);
      if (!response.ok) {
        const title = str(payload.title) ?? (response.status === 401 || response.status === 403 ? 'BAD_KEY' : response.status === 402 ? 'NO_BALANCE' : `HTTP_${response.status}`);
        // A recognised HeroSMS error code gets WMPC's curated explanation; an
        // unknown one surfaces the provider's own details verbatim.
        const message = LEGACY_MESSAGES[title] ?? str(payload.details) ?? `HeroSMS HTTP ${response.status}`;
        throw new HerosmsApiError(message, response.status, title, {
          protocol: 'v1', path, httpStatus: response.status,
          ...(Object.keys(payload).length > 0 ? payload : { title, details: text.slice(0, 500) }),
        });
      }
      if (parsed === undefined && text.trim()) {
        throw new HerosmsApiError('HeroSMS returned an unreadable response', response.status, 'UNREADABLE_RESPONSE', {
          protocol: 'v1', path, httpStatus: response.status, title: 'UNREADABLE_RESPONSE', details: text.slice(0, 500),
        });
      }
      return payload;
    } finally {
      clear();
    }
  }

  async getBalance(): Promise<number> {
    const text = await this.legacy('getBalance');
    const match = /^ACCESS_BALANCE:([0-9]+(?:\.[0-9]+)?)$/.exec(text);
    const balance = match ? Number(match[1]) : NaN;
    if (!Number.isFinite(balance)) {
      throw new HerosmsApiError('HeroSMS returned an unreadable balance response', 200, 'UNREADABLE_RESPONSE', {
        protocol: 'legacy', action: 'getBalance', title: 'UNREADABLE_RESPONSE', details: text.slice(0, 200),
      });
    }
    return balance;
  }

  async getStatus(activationId: string): Promise<string> {
    return this.legacy('getStatus', { id: activationId });
  }
}

function resolveCountryId(value: unknown): number | undefined {
  if (typeof value === 'number') return Number.isInteger(value) && value >= 0 && value <= 999 ? value : undefined;
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  if (/^\d{1,3}$/.test(trimmed)) {
    const numeric = Number(trimmed);
    return numeric >= 0 && numeric <= 999 ? numeric : undefined;
  }
  if (!/^[A-Za-z]{2}$/.test(trimmed)) return undefined;
  return HEROSMS_COUNTRY_IDS[trimmed.toUpperCase()];
}

function serviceCodeFor(input: { productCode?: string; metadata?: Record<string, unknown> }): string {
  const code = (input.productCode ?? metadataString(input.metadata, 'service') ?? metadataString(input.metadata, 'serviceCode') ?? '').trim();
  if (!SERVICE_CODE.test(code)) {
    throw createError(400, 'HEROSMS_SERVICE_REQUIRED', 'HeroSMS requires a two-to-four letter service code in productCode or metadata.service (for example tg or wa)');
  }
  return code.toLowerCase();
}

function countryIdFor(input: { metadata?: Record<string, unknown> }): number {
  const raw = input.metadata?.countryId ?? input.metadata?.country;
  const countryId = resolveCountryId(raw);
  if (countryId === undefined) {
    throw createError(400, 'HEROSMS_COUNTRY_REQUIRED', 'HeroSMS requires metadata.country as an ISO alpha-2 code (NG) or a numeric HeroSMS country id');
  }
  return countryId;
}

function verificationTypeFor(input: { metadata?: Record<string, unknown> }): 'sms' | 'call' {
  const requested = (metadataString(input.metadata, 'verificationType') ?? metadataString(input.metadata, 'channel') ?? 'sms').toLowerCase();
  if (requested !== 'sms' && requested !== 'call') {
    throw createError(400, 'INVALID_OTP_CHANNEL', 'HeroSMS OTP channel (verificationType) must be sms or call');
  }
  return requested;
}

function maxPriceFor(metadata: Record<string, unknown> | undefined): number | undefined {
  const raw = metadata?.maxPrice;
  if (raw === undefined || raw === null || raw === '') return undefined;
  const maxPrice = Number(raw);
  if (!Number.isFinite(maxPrice) || maxPrice <= 0) {
    throw createError(400, 'INVALID_MAX_PRICE', 'metadata.maxPrice must be a positive number');
  }
  return maxPrice;
}

function operatorFor(metadata: Record<string, unknown> | undefined): string | undefined {
  const operator = metadataString(metadata, 'operator');
  if (!operator) return undefined;
  if (!OPERATOR_LIST.test(operator)) {
    throw createError(400, 'INVALID_OPERATOR', 'metadata.operator must be a comma-separated list of HeroSMS operator codes');
  }
  return operator;
}

export function validateHerosmsPurchase(input: PurchaseInput): void {
  if (!SUPPORTED.includes(input.serviceType as (typeof SUPPORTED)[number])) {
    throw createError(400, 'HEROSMS_SERVICE_UNSUPPORTED', `HeroSMS does not support ${input.serviceType}`);
  }
  serviceCodeFor(input);
  countryIdFor(input);
  verificationTypeFor(input);
  maxPriceFor(input.metadata);
  operatorFor(input.metadata);
}

export type HerosmsStatusKind = 'PENDING' | 'CODE_RECEIVED' | 'COMPLETED' | 'CANCELLED' | 'REFUNDED' | 'UNKNOWN';

export interface HerosmsNormalizedStatus {
  status: 'SUCCESS' | 'PROCESSING' | 'FAILED';
  kind: HerosmsStatusKind;
  /** Legacy status token (`STATUS_OK`, `STATUS_WAIT_CODE`, …) or numeric code as text. */
  token: string;
  otpCode?: string;
  message: string;
}

/**
 * Normalise both HeroSMS status encodings: the numeric ActivationStatusTypes
 * returned by the v1 JSON API (4 and 6 mean the code arrived / the activation
 * completed, 8 and 10 mean cancelled / refunded) and the legacy text statuses
 * from `?action=getStatus`. Anything not documented as terminal is pending —
 * an unrecognised status must never settle an order.
 */
export function normalizeHerosmsStatus(value: unknown): HerosmsNormalizedStatus {
  if (typeof value === 'number' || (typeof value === 'string' && /^\d+$/.test(value.trim()))) {
    const code = Number(value);
    if (code === 4) return { status: 'SUCCESS', kind: 'CODE_RECEIVED', token: '4', message: 'HeroSMS code received' };
    if (code === 6) return { status: 'SUCCESS', kind: 'COMPLETED', token: '6', message: 'HeroSMS activation completed' };
    if (code === 8) return { status: 'FAILED', kind: 'CANCELLED', token: '8', message: 'HeroSMS activation cancelled' };
    if (code === 10) return { status: 'FAILED', kind: 'REFUNDED', token: '10', message: 'HeroSMS activation refunded' };
    if ([1, 2, 3, 7].includes(code)) {
      return { status: 'PROCESSING', kind: 'PENDING', token: String(code), message: `HeroSMS activation in progress (status ${code})` };
    }
    return { status: 'PROCESSING', kind: 'UNKNOWN', token: String(code), message: `HeroSMS activation has an unrecognised status (${code})` };
  }
  const text = typeof value === 'string' ? value.trim() : '';
  if (text.startsWith('STATUS_OK')) {
    const otpCode = text.includes(':') ? text.slice(text.indexOf(':') + 1).trim() || undefined : undefined;
    return { status: 'SUCCESS', kind: 'CODE_RECEIVED', token: 'STATUS_OK', ...(otpCode ? { otpCode } : {}), message: 'HeroSMS code received' };
  }
  if (text === 'STATUS_CANCEL') return { status: 'FAILED', kind: 'CANCELLED', token: 'STATUS_CANCEL', message: 'HeroSMS activation cancelled' };
  if (text === 'STATUS_WAIT_CODE') return { status: 'PROCESSING', kind: 'PENDING', token: 'STATUS_WAIT_CODE', message: 'HeroSMS number active; waiting for the code' };
  if (text.startsWith('STATUS_WAIT_RETRY')) return { status: 'PROCESSING', kind: 'PENDING', token: 'STATUS_WAIT_RETRY', message: 'HeroSMS waiting for code clarification' };
  if (text === 'STATUS_WAIT_RESEND') return { status: 'PROCESSING', kind: 'PENDING', token: 'STATUS_WAIT_RESEND', message: 'HeroSMS waiting for the SMS resend' };
  return { status: 'PROCESSING', kind: 'UNKNOWN', token: text || 'UNKNOWN', message: 'HeroSMS activation status is not recognised' };
}

function resellerRefFor(requestId: string): string | undefined {
  if (RESELLER_REF.test(requestId)) return requestId;
  const cleaned = requestId.replace(/[^a-zA-Z0-9_.@-]/g, '').slice(0, 36);
  return cleaned || undefined;
}

export function createHerosmsProvider(dependencies: HerosmsProviderDependencies = {}): Provider {
  const loadConfig = dependencies.loadConfig ?? getHerosmsFullConfig;
  const fetchFn = dependencies.fetchFn ?? globalThis.fetch.bind(globalThis);
  return {
    name: 'HEROSMS',
    supportedServices: SUPPORTED,
    async isConfigured() {
      try { const config = await loadConfig(); return config.enabled && config.configured && Boolean(config.apiKey); } catch { return false; }
    },
    validatePurchase: validateHerosmsPurchase,
    async preflightPurchase(input) {
      assertConfig(await loadConfig());
      validateHerosmsPurchase(input);
    },
    async purchase(input) {
      const config = await loadConfig();
      assertConfig(config);
      validateHerosmsPurchase(input);
      const service = serviceCodeFor(input);
      const country = countryIdFor(input);
      const verificationType = verificationTypeFor(input);
      const maxPrice = maxPriceFor(input.metadata);
      const operator = operatorFor(input.metadata);
      const reseller = resellerRefFor(input.requestId);
      const client = new HerosmsClient(config, fetchFn);
      try {
        const response = await client.v1('/activations', 'POST', {
          service,
          country,
          amount: 1,
          verificationType,
          ...(reseller ? { resellerUserId: reseller } : {}),
          ...(operator ? { operator } : {}),
          ...(maxPrice !== undefined ? { maxPrice } : {}),
        });
        const rows = Array.isArray(response.data) ? response.data : [];
        const activation = object(rows[0]);
        const activationId = activation.id !== undefined && activation.id !== null ? String(activation.id) : '';
        if (!ACTIVATION_ID.test(activationId)) {
          return { status: 'FAILED', externalRef: `HEROSMS-${input.requestId}`, message: 'HeroSMS did not return an activation id', raw: response };
        }
        const phoneNumber = activation.phone !== undefined && activation.phone !== null
          ? `+${String(activation.phone).replace(/^\+/, '')}`
          : undefined;
        const normalized = normalizeHerosmsStatus(activation.status);
        if (normalized.status === 'FAILED') {
          return { status: 'FAILED', externalRef: activationId, message: normalized.message, raw: response };
        }
        if (input.serviceType === 'VIRTUAL_NUMBER') {
          return {
            status: 'SUCCESS', externalRef: activationId, message: 'HeroSMS number activated', raw: response,
            fulfillment: {
              provider: 'HEROSMS', providerResourceId: activationId, phoneNumber, service, country, status: 'active',
            },
          };
        }
        // OTP: the activation is live and awaiting the target service's code;
        // the customer completes the order by confirming the received code.
        return { status: 'PROCESSING', externalRef: activationId, message: 'HeroSMS activation created; awaiting OTP', raw: response };
      } catch (error) {
        if (error instanceof HerosmsApiError) {
          return { status: 'FAILED', externalRef: `HEROSMS-${input.requestId}`, message: error.message, raw: error.payload };
        }
        // v1 create is a non-idempotent purchase: a broken socket is financially
        // uncertain, so keep PROCESSING for manual reconciliation and never
        // auto-refund or retry.
        return {
          status: 'PROCESSING', externalRef: `HEROSMS-UNCERTAIN-${input.orderId}`,
          message: `HeroSMS transport outcome uncertain; reconciliation required (${error instanceof Error ? error.message : 'network error'})`,
          raw: { transportUncertain: true, orderId: input.orderId },
        };
      }
    },
    async checkStatus(externalRef, context) {
      if (externalRef.startsWith('HEROSMS-UNCERTAIN-')) {
        return { status: 'PROCESSING', externalRef, message: 'HeroSMS outcome requires manual reconciliation' };
      }
      if (!ACTIVATION_ID.test(externalRef)) {
        return { status: 'FAILED', externalRef, message: 'Invalid HeroSMS activation reference' };
      }
      const config = await loadConfig();
      assertConfig(config);
      const client = new HerosmsClient(config, fetchFn);
      try {
        const text = await client.getStatus(externalRef);
        const normalized = normalizeHerosmsStatus(text);
        const raw = { protocol: 'legacy', status: normalized.token };
        if (normalized.status === 'FAILED') {
          return { status: 'FAILED', externalRef, message: normalized.message, raw };
        }
        if (context?.serviceType === 'OTP') {
          // Receiving the code is the provider's part; the order settles only
          // when the customer confirms that code through verifyServiceOtp.
          return {
            status: 'PROCESSING', externalRef, raw,
            message: normalized.kind === 'CODE_RECEIVED'
              ? 'HeroSMS OTP code received; awaiting customer verification'
              : normalized.message,
          };
        }
        // VIRTUAL_NUMBER: a live activation is the number WMPC sold; only a
        // cancelled/refunded activation is a failure.
        if (normalized.kind === 'CODE_RECEIVED' || normalized.kind === 'COMPLETED' || normalized.kind === 'PENDING') {
          return { status: 'SUCCESS', externalRef, message: 'HeroSMS number active', raw };
        }
        return { status: 'PROCESSING', externalRef, message: normalized.message, raw };
      } catch (error) {
        if (error instanceof HerosmsApiError) {
          if (['NO_ACTIVATION', 'WRONG_ACTIVATION_ID', 'NOT_FOUND'].includes(error.apiCode)) {
            return { status: 'FAILED', externalRef, message: error.message, raw: error.payload };
          }
          throw herosmsHttpError(error, 'HEROSMS_STATUS_FAILED');
        }
        throw error;
      }
    },
  };
}

export const herosmsProvider = createHerosmsProvider();

export async function testHerosmsConnection(dependencies: HerosmsProviderDependencies = {}): Promise<{ connected: true; balance: number }> {
  const config = await (dependencies.loadConfig ?? getHerosmsFullConfig)();
  assertConfig(config);
  const client = new HerosmsClient(config, dependencies.fetchFn ?? globalThis.fetch.bind(globalThis));
  try {
    const balance = await client.getBalance();
    return { connected: true, balance };
  } catch (error) {
    if (error instanceof HerosmsApiError) throw herosmsHttpError(error, 'HEROSMS_CONNECTION_FAILED');
    throw error;
  }
}

export async function checkHerosmsOtp(
  activationId: string,
  code: string,
  dependencies: HerosmsProviderDependencies = {},
): Promise<{ approved: boolean; response: Record<string, unknown> }> {
  if (!OTP_CODE.test(code)) throw createError(400, 'INVALID_OTP_CODE', 'OTP code must contain 4–10 letters or digits');
  if (!ACTIVATION_ID.test(activationId)) throw createError(400, 'INVALID_HEROSMS_ACTIVATION_ID', 'Invalid HeroSMS activation reference');
  const config = await (dependencies.loadConfig ?? getHerosmsFullConfig)();
  assertConfig(config);
  const client = new HerosmsClient(config, dependencies.fetchFn ?? globalThis.fetch.bind(globalThis));
  const unavailable = (status: string) => ({ approved: false, response: { smsCode: null, status, receivedAt: null } });
  try {
    const response = await client.v1(`/activations/${activationId}/otp/last`, 'GET');
    const otp = object(response.data);
    const smsCode = str(otp.smsCode) ?? null;
    const receivedAt = str(otp.receivedAt) ?? null;
    if (!smsCode) return { approved: false, response: { smsCode: null, status: 'WAITING_FOR_CODE', receivedAt } };
    const approved = smsCode.toLowerCase() === code.trim().toLowerCase();
    return { approved, response: { smsCode, status: approved ? 'CODE_MATCHED' : 'CODE_MISMATCH', receivedAt } };
  } catch (error) {
    if (error instanceof HerosmsApiError) {
      // No code yet (404) or an activation that can no longer deliver one is a
      // definite "not approved", not an infrastructure error: the customer can
      // retry while the order stays PROCESSING.
      if (error.statusCode === 404 || ['NOT_FOUND', 'ACTIVATION_NOT_ACTIVE', 'FINISHED', 'CANCELED', 'REFUNDED'].includes(error.apiCode)) {
        return unavailable(error.apiCode === 'NOT_FOUND' ? 'WAITING_FOR_CODE' : error.apiCode);
      }
      throw herosmsHttpError(error, 'HEROSMS_OTP_LOOKUP_FAILED');
    }
    throw error;
  }
}

export async function searchHerosmsNumbers(
  input: { country: string; verificationType?: string; services?: string; limit?: number },
  dependencies: HerosmsProviderDependencies = {},
): Promise<Array<Record<string, unknown>>> {
  const country = String(input.country ?? '').trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(country)) throw createError(400, 'INVALID_COUNTRY', 'Country must be a two-letter ISO code');
  const countryId = HEROSMS_COUNTRY_IDS[country];
  if (countryId === undefined) throw createError(400, 'HEROSMS_COUNTRY_UNSUPPORTED', `HeroSMS does not catalogue ${country}`);
  const verificationType = (input.verificationType ?? 'sms').trim().toLowerCase();
  if (verificationType !== 'sms' && verificationType !== 'call') {
    throw createError(400, 'HEROSMS_VERIFICATION_TYPE_INVALID', 'HeroSMS number search type must be sms or call');
  }
  const requestedServices = (input.services ?? '').split(',').map((entry) => entry.trim().toLowerCase()).filter(Boolean);
  if (requestedServices.some((entry) => !/^[a-z]{2,4}$/.test(entry))) {
    throw createError(400, 'HEROSMS_SERVICE_FILTER_INVALID', 'HeroSMS number search services must be two-to-four letter service codes');
  }
  const limit = Math.max(1, Math.min(50, input.limit ?? 20));
  const config = await (dependencies.loadConfig ?? getHerosmsFullConfig)();
  assertConfig(config);
  const client = new HerosmsClient(config, dependencies.fetchFn ?? globalThis.fetch.bind(globalThis));
  const query = new URLSearchParams({ countries: String(countryId) });
  if (requestedServices.length > 0) query.set('services', requestedServices.join(','));
  try {
    const response = await client.v1(`/activations/offers/${verificationType}?${query.toString()}`, 'GET');
    const offers = object(response.data);
    const rows: Array<Record<string, unknown>> = [];
    for (const [service, byCountry] of Object.entries(offers)) {
      const row = object(object(byCountry)[String(countryId)]);
      const prices = object(row.prices);
      const counts = object(row.counts);
      rows.push({
        provider: 'HEROSMS',
        service_code: service,
        country,
        country_id: countryId,
        verification_type: verificationType,
        price: num(prices.default) ?? null,
        retail_price: num(prices.retail) ?? null,
        count: num(counts.total) ?? 0,
        physical_count: num(counts.physical) ?? 0,
      });
    }
    rows.sort((a, b) => Number(b.count) - Number(a.count) || String(a.service_code).localeCompare(String(b.service_code)));
    return rows.slice(0, limit);
  } catch (error) {
    if (error instanceof HerosmsApiError) throw herosmsHttpError(error, 'HEROSMS_SEARCH_FAILED');
    throw error;
  }
}

export async function releaseHerosmsNumber(
  externalRef: string,
  dependencies: HerosmsProviderDependencies = {},
): Promise<void> {
  if (!ACTIVATION_ID.test(externalRef)) throw createError(400, 'INVALID_HEROSMS_ACTIVATION_ID', 'Invalid HeroSMS activation reference');
  const config = await (dependencies.loadConfig ?? getHerosmsFullConfig)();
  assertConfig(config);
  const client = new HerosmsClient(config, dependencies.fetchFn ?? globalThis.fetch.bind(globalThis));
  try {
    // DELETE /activations/{id} cancels the activation and refunds the rental.
    // If HeroSMS refuses (OTP already received, cancellation window closed) the
    // release fails closed rather than finishing the activation at a cost.
    await client.v1(`/activations/${encodeURIComponent(externalRef)}`, 'DELETE');
  } catch (error) {
    if (error instanceof HerosmsApiError) throw herosmsHttpError(error, 'HEROSMS_NUMBER_RELEASE_FAILED');
    throw error;
  }
}
