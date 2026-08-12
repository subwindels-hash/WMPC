import { createError } from '../../middleware/errorHandler.js';
import { getTwilioFullConfig, type TwilioFullConfig } from './twilio.config.js';
import type { Provider, ProviderResult, ProviderStatusContext, PurchaseInput } from './types.js';

const SUPPORTED = ['VIRTUAL_NUMBER', 'VOIP', 'SMS', 'OTP', 'WHATSAPP'] as const;
const E164 = /^\+[1-9]\d{7,14}$/;
const SID = /^(?:SM|MM|CA|VE|PN)[0-9a-fA-F]{32}$/;
const TERMINAL_SUCCESS = new Set(['delivered', 'read', 'sent', 'completed', 'approved', 'in-use', 'active']);
const TERMINAL_FAILURE = new Set(['failed', 'undelivered', 'canceled', 'cancelled', 'busy', 'no-answer', 'max_attempts_reached', 'deleted']);

type FetchLike = (input: string | URL | Request, init?: RequestInit) => Promise<Response>;

export interface TwilioProviderDependencies {
  loadConfig?: () => Promise<TwilioFullConfig>;
  fetchFn?: FetchLike;
}

interface TwilioResponse {
  sid?: string;
  status?: string;
  message?: string;
  code?: number | string;
  phone_number?: string;
  friendly_name?: string;
  incoming_phone_numbers?: unknown[];
  available_phone_numbers?: unknown[];
  [key: string]: unknown;
}

function metadataString(metadata: Record<string, unknown> | undefined, key: string): string | undefined {
  const value = metadata?.[key];
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

function normalizeE164(value: string, field = 'destination'): string {
  const normalized = value.replace(/[\s()-]/g, '');
  if (!E164.test(normalized)) throw createError(400, 'INVALID_E164', `${field} must use E.164 format, for example +2348012345678`);
  return normalized;
}

function messageBody(input: PurchaseInput): string {
  const body = metadataString(input.metadata, 'message');
  if (!body || body.length > 1600) throw createError(400, 'MESSAGE_REQUIRED', 'metadata.message is required and must not exceed 1600 characters');
  return body;
}

function otpChannel(input: PurchaseInput): 'sms' | 'whatsapp' | 'call' {
  const requested = (input.productCode ?? metadataString(input.metadata, 'channel') ?? 'sms').toLowerCase();
  if (!['sms', 'whatsapp', 'call'].includes(requested)) throw createError(400, 'INVALID_OTP_CHANNEL', 'OTP channel must be sms, whatsapp or call');
  return requested as 'sms' | 'whatsapp' | 'call';
}

export function validateTwilioPurchase(input: PurchaseInput): void {
  normalizeE164(input.destination);
  if (input.serviceType === 'SMS' || input.serviceType === 'WHATSAPP') messageBody(input);
  if (input.serviceType === 'OTP') otpChannel(input);
  if (!SUPPORTED.includes(input.serviceType as typeof SUPPORTED[number])) throw createError(400, 'TWILIO_SERVICE_UNSUPPORTED', `Twilio does not support ${input.serviceType}`);
}

function assertCoreConfig(config: TwilioFullConfig): void {
  if (!config.enabled || !config.configured || !config.accountSid || !config.authToken) {
    throw createError(503, 'TWILIO_NOT_CONFIGURED', 'Twilio is disabled or its encrypted credentials are incomplete');
  }
}

function assertServiceConfig(config: TwilioFullConfig, serviceType: string): void {
  assertCoreConfig(config);
  if (serviceType === 'SMS' && !config.senderNumber && !config.messagingServiceSid) throw createError(503, 'TWILIO_SMS_NOT_CONFIGURED', 'Configure a sender number or Messaging Service SID');
  if (serviceType === 'WHATSAPP' && !config.whatsappFrom) throw createError(503, 'TWILIO_WHATSAPP_NOT_CONFIGURED', 'Configure a Twilio WhatsApp sender');
  if (serviceType === 'OTP' && !config.verifyServiceSid) throw createError(503, 'TWILIO_VERIFY_NOT_CONFIGURED', 'Configure a Twilio Verify Service SID');
  if (serviceType === 'VOIP' && (!config.voiceFrom || !config.voiceAnswerUrl)) throw createError(503, 'TWILIO_VOICE_NOT_CONFIGURED', 'Configure voiceFrom and voiceAnswerUrl');
}

class TwilioHttpError extends Error {
  constructor(message: string, readonly status: number, readonly payload: TwilioResponse) { super(message); }
}

class TwilioHttpClient {
  constructor(private readonly config: TwilioFullConfig, private readonly fetchFn: FetchLike) {}

  private authorization(): string {
    return `Basic ${Buffer.from(`${this.config.accountSid}:${this.config.authToken}`).toString('base64')}`;
  }

  async request(url: string, method: 'GET' | 'POST' | 'DELETE', form?: Record<string, string>): Promise<TwilioResponse> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.config.timeoutMs);
    try {
      const response = await this.fetchFn(url, {
        method,
        headers: {
          accept: 'application/json',
          authorization: this.authorization(),
          ...(form ? { 'content-type': 'application/x-www-form-urlencoded' } : {}),
        },
        ...(form ? { body: new URLSearchParams(form).toString() } : {}),
        signal: controller.signal,
      });
      if (response.status === 204) return { status: 'deleted' };
      const text = await response.text();
      let payload: TwilioResponse = {};
      try { payload = text ? JSON.parse(text) as TwilioResponse : {}; } catch { payload = { message: `Twilio HTTP ${response.status} returned an unreadable response` }; }
      if (!response.ok) throw new TwilioHttpError(payload.message ?? `Twilio HTTP ${response.status}`, response.status, payload);
      return payload;
    } finally {
      clearTimeout(timer);
    }
  }
}

function twilioApi(config: TwilioFullConfig, path: string): string {
  return `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(config.accountSid!)}${path}`;
}

function twilioVerify(config: TwilioFullConfig, path: string): string {
  return `https://verify.twilio.com/v2/Services/${encodeURIComponent(config.verifyServiceSid!)}${path}`;
}

export function normalizeTwilioResponse(response: TwilioResponse, fallbackRef: string): ProviderResult {
  const status = String(response.status ?? '').toLowerCase();
  const externalRef = response.sid ?? fallbackRef;
  if (TERMINAL_SUCCESS.has(status)) {
    return {
      status: 'SUCCESS', externalRef, message: `Twilio ${status}`, raw: response,
      ...(response.phone_number ? { fulfillment: { providerResourceId: response.sid, phoneNumber: response.phone_number, status } } : {}),
    };
  }
  if (TERMINAL_FAILURE.has(status)) return { status: 'FAILED', externalRef, message: response.message ?? `Twilio ${status}`, raw: response };
  return { status: 'PROCESSING', externalRef, message: `Twilio ${status || 'accepted'}`, raw: response };
}

function definitiveFailure(error: unknown, fallbackRef: string): ProviderResult | null {
  if (!(error instanceof TwilioHttpError)) return null;
  return { status: 'FAILED', externalRef: fallbackRef, message: error.message, raw: error.payload };
}

export function createTwilioProvider(dependencies: TwilioProviderDependencies = {}): Provider {
  const loadConfig = dependencies.loadConfig ?? getTwilioFullConfig;
  const fetchFn = dependencies.fetchFn ?? globalThis.fetch.bind(globalThis);
  return {
    name: 'TWILIO',
    supportedServices: SUPPORTED,
    async isConfigured() {
      try { const config = await loadConfig(); return config.enabled && config.configured; } catch { return false; }
    },
    validatePurchase: validateTwilioPurchase,
    async preflightPurchase(input) {
      const config = await loadConfig();
      assertServiceConfig(config, input.serviceType);
    },
    async purchase(input) {
      const config = await loadConfig();
      assertServiceConfig(config, input.serviceType);
      validateTwilioPurchase(input);
      const client = new TwilioHttpClient(config, fetchFn);
      try {
        if (input.serviceType === 'SMS' || input.serviceType === 'WHATSAPP') {
          const isWhatsApp = input.serviceType === 'WHATSAPP';
          const form: Record<string, string> = {
            To: isWhatsApp ? `whatsapp:${normalizeE164(input.destination)}` : normalizeE164(input.destination),
            Body: messageBody(input),
          };
          if (isWhatsApp) form.From = `whatsapp:${config.whatsappFrom}`;
          else if (config.messagingServiceSid) form.MessagingServiceSid = config.messagingServiceSid;
          else form.From = config.senderNumber!;
          if (config.webhookUrl) form.StatusCallback = config.webhookUrl;
          const response = await client.request(twilioApi(config, '/Messages.json'), 'POST', form);
          return normalizeTwilioResponse(response, `TWILIO-${input.requestId}`);
        }
        if (input.serviceType === 'OTP') {
          const response = await client.request(twilioVerify(config, '/Verifications'), 'POST', {
            To: normalizeE164(input.destination), Channel: otpChannel(input),
          });
          return normalizeTwilioResponse(response, `TWILIO-${input.requestId}`);
        }
        if (input.serviceType === 'VOIP') {
          const response = await client.request(twilioApi(config, '/Calls.json'), 'POST', {
            To: normalizeE164(input.destination), From: config.voiceFrom!, Url: config.voiceAnswerUrl!,
            ...(config.webhookUrl ? { StatusCallback: config.webhookUrl, StatusCallbackEvent: 'initiated ringing answered completed' } : {}),
          });
          return normalizeTwilioResponse(response, `TWILIO-${input.requestId}`);
        }
        const response = await client.request(twilioApi(config, '/IncomingPhoneNumbers.json'), 'POST', {
          PhoneNumber: normalizeE164(input.destination),
        });
        return normalizeTwilioResponse({ ...response, status: response.status ?? 'in-use' }, `TWILIO-${input.requestId}`);
      } catch (error) {
        const failed = definitiveFailure(error, `TWILIO-${input.requestId}`);
        if (failed) return failed;
        // Twilio create APIs do not expose an idempotency key. A broken socket
        // is financially uncertain, so retain PROCESSING for manual/provider
        // reconciliation and never auto-refund or retry the create operation.
        return {
          status: 'PROCESSING', externalRef: `TWILIO-UNCERTAIN-${input.orderId}`,
          message: `Twilio transport outcome uncertain; reconciliation required (${error instanceof Error ? error.message : 'network error'})`,
          raw: { transportUncertain: true, orderId: input.orderId },
        };
      }
    },
    async checkStatus(externalRef, context) {
      if (externalRef.startsWith('TWILIO-UNCERTAIN-')) return { status: 'PROCESSING', externalRef, message: 'Twilio outcome requires manual reconciliation' };
      if (!SID.test(externalRef)) return { status: 'FAILED', externalRef, message: 'Invalid Twilio resource SID' };
      const config = await loadConfig();
      assertCoreConfig(config);
      const client = new TwilioHttpClient(config, fetchFn);
      let url: string;
      if (externalRef.startsWith('SM') || externalRef.startsWith('MM')) url = twilioApi(config, `/Messages/${externalRef}.json`);
      else if (externalRef.startsWith('CA')) url = twilioApi(config, `/Calls/${externalRef}.json`);
      else if (externalRef.startsWith('VE')) {
        if (!config.verifyServiceSid) throw createError(503, 'TWILIO_VERIFY_NOT_CONFIGURED', 'Configure a Twilio Verify Service SID');
        url = twilioVerify(config, `/Verifications/${externalRef}`);
      } else url = twilioApi(config, `/IncomingPhoneNumbers/${externalRef}.json`);
      const response = await client.request(url, 'GET');
      return normalizeTwilioResponse({ ...response, status: response.status ?? (context?.serviceType === 'VIRTUAL_NUMBER' ? 'in-use' : undefined) }, externalRef);
    },
  };
}

export const twilioProvider = createTwilioProvider();

export async function testTwilioConnection(dependencies: TwilioProviderDependencies = {}): Promise<{ connected: true; accountSid: string; status?: string }> {
  const config = await (dependencies.loadConfig ?? getTwilioFullConfig)();
  assertCoreConfig(config);
  const client = new TwilioHttpClient(config, dependencies.fetchFn ?? globalThis.fetch.bind(globalThis));
  const response = await client.request(twilioApi(config, '.json'), 'GET');
  return { connected: true, accountSid: config.accountSid!, status: typeof response.status === 'string' ? response.status : undefined };
}

export async function checkTwilioOtp(to: string, code: string, dependencies: TwilioProviderDependencies = {}): Promise<{ approved: boolean; response: TwilioResponse }> {
  if (!/^\d{4,10}$/.test(code)) throw createError(400, 'INVALID_OTP_CODE', 'OTP code must contain 4–10 digits');
  const config = await (dependencies.loadConfig ?? getTwilioFullConfig)();
  assertServiceConfig(config, 'OTP');
  const client = new TwilioHttpClient(config, dependencies.fetchFn ?? globalThis.fetch.bind(globalThis));
  const response = await client.request(twilioVerify(config, '/VerificationCheck'), 'POST', { To: normalizeE164(to), Code: code });
  return { approved: String(response.status).toLowerCase() === 'approved', response };
}

export async function searchTwilioNumbers(input: { country: string; type?: 'Local' | 'Mobile' | 'TollFree'; contains?: string; limit?: number }, dependencies: TwilioProviderDependencies = {}): Promise<unknown[]> {
  const country = input.country.trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(country)) throw createError(400, 'INVALID_COUNTRY', 'Country must be a two-letter ISO code');
  const type = input.type ?? 'Local';
  const config = await (dependencies.loadConfig ?? getTwilioFullConfig)();
  assertServiceConfig(config, 'VIRTUAL_NUMBER');
  const client = new TwilioHttpClient(config, dependencies.fetchFn ?? globalThis.fetch.bind(globalThis));
  const query = new URLSearchParams({ PageSize: String(Math.max(1, Math.min(50, input.limit ?? 20))) });
  if (input.contains?.trim()) query.set('Contains', input.contains.trim());
  const response = await client.request(twilioApi(config, `/AvailablePhoneNumbers/${country}/${type}.json?${query}`), 'GET');
  return Array.isArray(response.available_phone_numbers) ? response.available_phone_numbers : [];
}

export async function releaseTwilioNumber(resourceSid: string, dependencies: TwilioProviderDependencies = {}): Promise<void> {
  if (!/^PN[0-9a-fA-F]{32}$/.test(resourceSid)) throw createError(400, 'INVALID_TWILIO_NUMBER_SID', 'Invalid Twilio phone-number SID');
  const config = await (dependencies.loadConfig ?? getTwilioFullConfig)();
  assertServiceConfig(config, 'VIRTUAL_NUMBER');
  const client = new TwilioHttpClient(config, dependencies.fetchFn ?? globalThis.fetch.bind(globalThis));
  await client.request(twilioApi(config, `/IncomingPhoneNumbers/${resourceSid}.json`), 'DELETE');
}
