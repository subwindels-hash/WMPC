import crypto from 'node:crypto';
import { createError } from '../../middleware/errorHandler.js';
import { getVonageFullConfig, type VonageFullConfig } from './vonage.config.js';
import type { Provider, ProviderResult, PurchaseInput } from './types.js';

const SUPPORTED = ['VIRTUAL_NUMBER', 'VOIP', 'SMS', 'OTP'] as const;
type FetchLike = (input: string | URL | Request, init?: RequestInit) => Promise<Response>;

export interface VonageProviderDependencies {
  loadConfig?: () => Promise<VonageFullConfig>;
  fetchFn?: FetchLike;
  now?: () => Date;
}

interface VonageResponse {
  request_id?: string;
  uuid?: string;
  status?: string;
  messages?: Array<{ status?: string; 'message-id'?: string; 'error-text'?: string; [key: string]: unknown }>;
  numbers?: unknown[];
  count?: number;
  'error-code'?: string;
  'error-code-label'?: string;
  [key: string]: unknown;
}

function metadataString(metadata: Record<string, unknown> | undefined, key: string): string | undefined {
  const value = metadata?.[key];
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

function digits(value: string, field = 'destination'): string {
  const normalized = value.replace(/[\s()+-]/g, '');
  if (!/^[1-9]\d{7,14}$/.test(normalized)) throw createError(400, 'INVALID_E164', `${field} must use an international E.164 number`);
  return normalized;
}

function message(input: PurchaseInput): string {
  const value = metadataString(input.metadata, 'message');
  if (!value || value.length > 1600) throw createError(400, 'MESSAGE_REQUIRED', 'metadata.message is required and must not exceed 1600 characters');
  return value;
}

function otpChannel(input: PurchaseInput): 'sms' | 'voice' | 'whatsapp' {
  const value = (input.productCode ?? metadataString(input.metadata, 'channel') ?? 'sms').toLowerCase();
  if (!['sms', 'voice', 'whatsapp'].includes(value)) throw createError(400, 'INVALID_OTP_CHANNEL', 'Vonage OTP channel must be sms, voice or whatsapp');
  return value as 'sms' | 'voice' | 'whatsapp';
}

function countryFor(input: PurchaseInput): string {
  const country = (metadataString(input.metadata, 'country') ?? input.productCode ?? '').toUpperCase();
  if (!/^[A-Z]{2}$/.test(country)) throw createError(400, 'COUNTRY_REQUIRED', 'Virtual number purchase requires a two-letter country in productCode or metadata.country');
  return country;
}

export function validateVonagePurchase(input: PurchaseInput): void {
  digits(input.destination);
  if (input.serviceType === 'SMS') message(input);
  if (input.serviceType === 'OTP') otpChannel(input);
  if (input.serviceType === 'VIRTUAL_NUMBER') countryFor(input);
  if (!SUPPORTED.includes(input.serviceType as typeof SUPPORTED[number])) throw createError(400, 'VONAGE_SERVICE_UNSUPPORTED', `Vonage does not support ${input.serviceType}`);
}

function assertConfig(config: VonageFullConfig, serviceType?: string): void {
  if (!config.enabled || !config.configured || !config.apiKey || !config.apiSecret) throw createError(503, 'VONAGE_NOT_CONFIGURED', 'Vonage is disabled or its encrypted API credentials are incomplete');
  if (serviceType === 'VOIP' && !config.voiceConfigured) throw createError(503, 'VONAGE_VOICE_NOT_CONFIGURED', 'Configure Application ID, private key, voice sender and answer URL');
}

export function createVonageJwt(config: VonageFullConfig, now = new Date()): string {
  assertConfig(config, 'VOIP');
  const encoded = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const iat = Math.floor(now.getTime() / 1000);
  const unsigned = `${encoded({ alg: 'RS256', typ: 'JWT' })}.${encoded({ application_id: config.applicationId, iat, exp: iat + 300, jti: crypto.randomUUID() })}`;
  const signature = crypto.sign('RSA-SHA256', Buffer.from(unsigned), config.privateKey!).toString('base64url');
  return `${unsigned}.${signature}`;
}

class VonageHttpError extends Error {
  constructor(message: string, readonly statusCode: number, readonly payload: VonageResponse) { super(message); }
}

class VonageHttpClient {
  constructor(private readonly config: VonageFullConfig, private readonly fetchFn: FetchLike, private readonly now: () => Date) {}

  private basic(): string { return `Basic ${Buffer.from(`${this.config.apiKey}:${this.config.apiSecret}`).toString('base64')}`; }

  async request(url: string, method: 'GET' | 'POST', body?: Record<string, unknown>, encoding: 'json' | 'form' = 'json', jwt = false): Promise<VonageResponse> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.config.timeoutMs);
    try {
      const response = await this.fetchFn(url, {
        method,
        headers: {
          accept: 'application/json',
          authorization: jwt ? `Bearer ${createVonageJwt(this.config, this.now())}` : this.basic(),
          ...(body ? { 'content-type': encoding === 'json' ? 'application/json' : 'application/x-www-form-urlencoded' } : {}),
        },
        ...(body ? { body: encoding === 'json' ? JSON.stringify(body) : new URLSearchParams(Object.entries(body).map(([key, value]): [string, string] => [key, String(value)])).toString() } : {}),
        signal: controller.signal,
      });
      const text = await response.text();
      let payload: VonageResponse = {};
      try { payload = text ? JSON.parse(text) as VonageResponse : {}; } catch { payload = {}; }
      if (!response.ok) throw new VonageHttpError(String(payload.detail ?? payload.title ?? `Vonage HTTP ${response.status}`), response.status, payload);
      return payload;
    } finally { clearTimeout(timer); }
  }
}

function failure(error: unknown, fallbackRef: string): ProviderResult | null {
  if (!(error instanceof VonageHttpError)) return null;
  return { status: 'FAILED', externalRef: fallbackRef, message: error.message, raw: error.payload };
}

export function createVonageProvider(dependencies: VonageProviderDependencies = {}): Provider {
  const loadConfig = dependencies.loadConfig ?? getVonageFullConfig;
  const fetchFn = dependencies.fetchFn ?? globalThis.fetch.bind(globalThis);
  const now = dependencies.now ?? (() => new Date());
  return {
    name: 'VONAGE', supportedServices: SUPPORTED,
    async isConfigured() { try { const config = await loadConfig(); return config.enabled && config.configured; } catch { return false; } },
    validatePurchase: validateVonagePurchase,
    async preflightPurchase(input) { assertConfig(await loadConfig(), input.serviceType); },
    async purchase(input) {
      const config = await loadConfig();
      assertConfig(config, input.serviceType);
      validateVonagePurchase(input);
      const client = new VonageHttpClient(config, fetchFn, now);
      try {
        if (input.serviceType === 'SMS') {
          const response = await client.request('https://rest.nexmo.com/sms/json', 'POST', { from: config.senderId, to: digits(input.destination), text: message(input) }, 'form');
          const first = response.messages?.[0];
          if (first?.status === '0') return { status: 'SUCCESS', externalRef: first['message-id'] ?? `VONAGE-${input.requestId}`, message: 'Vonage SMS accepted', raw: response };
          return { status: 'FAILED', externalRef: first?.['message-id'] ?? `VONAGE-${input.requestId}`, message: first?.['error-text'] ?? 'Vonage SMS rejected', raw: response };
        }
        if (input.serviceType === 'OTP') {
          const response = await client.request('https://api.nexmo.com/v2/verify/', 'POST', {
            brand: config.brand, client_ref: input.requestId.slice(0, 40),
            workflow: [{ channel: otpChannel(input), to: digits(input.destination) }],
          });
          if (!response.request_id) return { status: 'FAILED', externalRef: `VONAGE-${input.requestId}`, message: 'Vonage Verify did not return a request id', raw: response };
          return { status: 'PROCESSING', externalRef: response.request_id, message: 'Vonage verification pending', raw: response };
        }
        if (input.serviceType === 'VOIP') {
          const response = await client.request('https://api.nexmo.com/v1/calls', 'POST', {
            to: [{ type: 'phone', number: digits(input.destination) }],
            from: { type: 'phone', number: digits(config.voiceFrom!, 'voiceFrom') },
            answer_url: [config.voiceAnswerUrl],
            ...(config.webhookUrl ? { event_url: [config.webhookUrl] } : {}),
          }, 'json', true);
          if (!response.uuid) return { status: 'FAILED', externalRef: `VONAGE-${input.requestId}`, message: 'Vonage Voice did not return a call UUID', raw: response };
          return { status: 'PROCESSING', externalRef: response.uuid, message: 'Vonage call started', raw: response };
        }
        const country = countryFor(input);
        const msisdn = digits(input.destination);
        const response = await client.request('https://rest.nexmo.com/number/buy', 'POST', { country, msisdn }, 'form');
        if (response['error-code'] !== '200') return { status: 'FAILED', externalRef: `VONAGE-${input.requestId}`, message: response['error-code-label'] ?? 'Vonage number purchase failed', raw: response };
        return {
          status: 'SUCCESS', externalRef: `VONAGE-NUMBER-${country}-${msisdn}`, message: 'Vonage number purchased', raw: response,
          fulfillment: { providerResourceId: `VONAGE-NUMBER-${country}-${msisdn}`, phoneNumber: `+${msisdn}`, country, status: 'active' },
        };
      } catch (error) {
        const failed = failure(error, `VONAGE-${input.requestId}`);
        if (failed) return failed;
        return {
          status: 'PROCESSING', externalRef: `VONAGE-UNCERTAIN-${input.orderId}`,
          message: `Vonage transport outcome uncertain; reconciliation required (${error instanceof Error ? error.message : 'network error'})`,
          raw: { transportUncertain: true, orderId: input.orderId },
        };
      }
    },
    async checkStatus(externalRef, context) {
      if (externalRef.startsWith('VONAGE-UNCERTAIN-')) return { status: 'PROCESSING', externalRef, message: 'Vonage outcome requires manual reconciliation' };
      if (externalRef.startsWith('VONAGE-NUMBER-')) return { status: 'SUCCESS', externalRef, message: 'Vonage number active' };
      if (context?.serviceType === 'SMS') return { status: 'SUCCESS', externalRef, message: 'Vonage SMS accepted' };
      if (context?.serviceType === 'OTP') return { status: 'PROCESSING', externalRef, message: 'Enter the OTP code to complete verification' };
      const config = await loadConfig();
      assertConfig(config, 'VOIP');
      const client = new VonageHttpClient(config, fetchFn, now);
      const response = await client.request(`https://api.nexmo.com/v1/calls/${encodeURIComponent(externalRef)}`, 'GET', undefined, 'json', true);
      const status = String(response.status ?? '').toLowerCase();
      if (status === 'completed') return { status: 'SUCCESS', externalRef, message: 'Vonage call completed', raw: response };
      if (['failed', 'rejected', 'cancelled', 'canceled', 'busy', 'timeout', 'unanswered'].includes(status)) return { status: 'FAILED', externalRef, message: `Vonage call ${status}`, raw: response };
      return { status: 'PROCESSING', externalRef, message: `Vonage call ${status || 'in progress'}`, raw: response };
    },
  };
}

export const vonageProvider = createVonageProvider();

export async function checkVonageOtp(requestId: string, code: string, dependencies: VonageProviderDependencies = {}): Promise<{ approved: boolean; response: VonageResponse }> {
  if (!/^[A-Za-z0-9]{4,10}$/.test(code)) throw createError(400, 'INVALID_OTP_CODE', 'OTP code must contain 4–10 letters or digits');
  const config = await (dependencies.loadConfig ?? getVonageFullConfig)();
  assertConfig(config, 'OTP');
  const client = new VonageHttpClient(config, dependencies.fetchFn ?? globalThis.fetch.bind(globalThis), dependencies.now ?? (() => new Date()));
  const response = await client.request(`https://api.nexmo.com/v2/verify/${encodeURIComponent(requestId)}`, 'POST', { code });
  return { approved: String(response.status).toLowerCase() === 'completed', response };
}

export async function searchVonageNumbers(input: { country: string; type?: 'landline' | 'mobile-lvn' | 'landline-toll-free'; features?: string; pattern?: string; limit?: number }, dependencies: VonageProviderDependencies = {}): Promise<unknown[]> {
  const country = input.country.toUpperCase();
  if (!/^[A-Z]{2}$/.test(country)) throw createError(400, 'INVALID_COUNTRY', 'Country must be a two-letter ISO code');
  const config = await (dependencies.loadConfig ?? getVonageFullConfig)();
  assertConfig(config, 'VIRTUAL_NUMBER');
  const client = new VonageHttpClient(config, dependencies.fetchFn ?? globalThis.fetch.bind(globalThis), dependencies.now ?? (() => new Date()));
  const query = new URLSearchParams({ country, size: String(Math.max(1, Math.min(50, input.limit ?? 20))) });
  if (input.type) query.set('type', input.type);
  if (input.features) query.set('features', input.features);
  if (input.pattern) { query.set('pattern', input.pattern); query.set('search_pattern', '1'); }
  const response = await client.request(`https://rest.nexmo.com/number/search?${query}`, 'GET');
  return Array.isArray(response.numbers) ? response.numbers : [];
}

export async function releaseVonageNumber(externalRef: string, dependencies: VonageProviderDependencies = {}): Promise<void> {
  const match = /^VONAGE-NUMBER-([A-Z]{2})-(\d{8,15})$/.exec(externalRef);
  if (!match) throw createError(400, 'INVALID_VONAGE_NUMBER_REF', 'Invalid Vonage number reference');
  const config = await (dependencies.loadConfig ?? getVonageFullConfig)();
  assertConfig(config, 'VIRTUAL_NUMBER');
  const client = new VonageHttpClient(config, dependencies.fetchFn ?? globalThis.fetch.bind(globalThis), dependencies.now ?? (() => new Date()));
  const response = await client.request('https://rest.nexmo.com/number/cancel', 'POST', { country: match[1], msisdn: match[2] }, 'form');
  if (response['error-code'] !== '200') throw createError(502, 'VONAGE_NUMBER_RELEASE_FAILED', response['error-code-label'] ?? 'Vonage number release failed');
}

export async function testVonageConnection(dependencies: VonageProviderDependencies = {}): Promise<{ connected: true; count: number }> {
  const config = await (dependencies.loadConfig ?? getVonageFullConfig)();
  assertConfig(config);
  const client = new VonageHttpClient(config, dependencies.fetchFn ?? globalThis.fetch.bind(globalThis), dependencies.now ?? (() => new Date()));
  const response = await client.request('https://rest.nexmo.com/account/numbers?size=1', 'GET');
  return { connected: true, count: Number(response.count ?? 0) };
}
