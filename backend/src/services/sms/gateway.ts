import net from 'node:net';
import { createError } from '../../middleware/errorHandler.js';
import type { SmsMessageType, SmsOutcome } from './smsRules.js';

export interface SmsGatewayConfig { baseUrl: string; apiKey: string; timeoutMs: number }
export interface SmsGatewayRequest {
  reference: string; sender: string; recipient: string; body: string;
  messageType: SmsMessageType; unicode: boolean;
}
export interface SmsSubmitResult {
  outcome: 'ACCEPTED' | 'REJECTED' | 'UNKNOWN';
  requestId?: string;
  /** Curated code only; never a raw provider response or error message. */
  reason?: string;
}
export interface SmsGateway {
  submit(input: SmsGatewayRequest): Promise<SmsSubmitResult>;
  status(requestId: string, recipient: string): Promise<SmsOutcome | null>;
}

/** The host must be explicitly allowlisted by deployment operators, not supplied by customers. */
export function validateSmsProviderUrl(input: string, allowedHosts = process.env.SMS_EUDOR_ALLOWED_HOSTS ?? ''): string {
  let url: URL;
  try { url = new URL(input); } catch { throw createError(400, 'SMS_PROVIDER_URL_INVALID', 'Provider URL must be an allowlisted HTTPS origin'); }
  const allowed = allowedHosts.split(',').map((host) => host.trim().toLowerCase()).filter(Boolean);
  const host = url.hostname.toLowerCase();
  if (url.protocol !== 'https:' || url.username || url.password || (url.port && url.port !== '443') ||
      (url.pathname !== '/' && url.pathname !== '') || url.search || url.hash ||
      net.isIP(host) !== 0 || !host.includes('.') || host.endsWith('.local') ||
      !allowed.includes(host)) {
    throw createError(400, 'SMS_PROVIDER_URL_INVALID', 'Provider URL must be an allowlisted HTTPS origin');
  }
  return url.origin;
}

function object(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

/**
 * Eudor API v1.1: https://eudorng.com/developers. The base host and key are
 * issued at onboarding. A submit with an ambiguous response is NEVER retried.
 * Eudor does not publish a webhook signing contract; status uses authenticated
 * polling until one is verified. No simulated deliveries exist in this adapter.
 */
export class EudorSmsGateway implements SmsGateway {
  private readonly baseUrl: string;
  constructor(private readonly config: SmsGatewayConfig, private readonly fetcher: typeof fetch = fetch) {
    this.baseUrl = validateSmsProviderUrl(config.baseUrl);
    if (!config.apiKey || config.timeoutMs < 1000 || config.timeoutMs > 60000) {
      throw createError(503, 'SMS_PROVIDER_NOT_CONFIGURED', 'SMS provider credentials or timeout are not configured');
    }
  }

  async submit(input: SmsGatewayRequest): Promise<SmsSubmitResult> {
    const isPromotional = input.messageType === 'PROMOTIONAL';
    const path = isPromotional ? '/v1/sms/promotional' : '/v1/sms/send';
    const payload = {
      ref_id: input.reference,
      sender_id: input.sender,
      ...(isPromotional ? { recipients: [input.recipient] } : { recipient: input.recipient }),
      message: input.body,
      unicode: input.unicode,
      delivery_report: true,
    };
    try {
      const response = await this.fetcher(`${this.baseUrl}${path}`, {
        method: 'POST', headers: { 'Authorization': `Bearer ${this.config.apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(payload), signal: AbortSignal.timeout(this.config.timeoutMs), redirect: 'error',
      });
      let data: Record<string, unknown> = {};
      try { data = object(await response.json()); } catch { /* unknown response; do not retry */ }
      // Eudor's published example identifies invalid_recipient as a 400 error.
      // Other 4xx/5xx/409/429 results are conservatively UNKNOWN until their
      // contractual non-acceptance/billing semantics have been verified.
      if (response.status === 400 && data.error === 'invalid_recipient') {
        return { outcome: 'REJECTED', reason: 'invalid_recipient' };
      }
      if (response.ok && data.status === 'success' && data.ref_id === input.reference && typeof data.request_id === 'string' &&
          /^[A-Za-z0-9_-]{1,128}$/.test(data.request_id)) {
        return { outcome: 'ACCEPTED', requestId: data.request_id };
      }
      return { outcome: 'UNKNOWN', reason: 'unconfirmed_provider_response' };
    } catch {
      // A timeout or connection reset may happen AFTER acceptance and billing.
      return { outcome: 'UNKNOWN', reason: 'transport_outcome_unknown' };
    }
  }

  async status(requestId: string, recipient: string): Promise<SmsOutcome | null> {
    if (!/^[A-Za-z0-9_-]{1,128}$/.test(requestId)) return null;
    try {
      const response = await this.fetcher(`${this.baseUrl}/v1/sms/status/${encodeURIComponent(requestId)}/${encodeURIComponent(recipient)}`, {
        method: 'GET', headers: { 'Authorization': `Bearer ${this.config.apiKey}`, 'Accept': 'application/json' },
        signal: AbortSignal.timeout(this.config.timeoutMs), redirect: 'error',
      });
      if (!response.ok) return null;
      const data = object(await response.json());
      const nested = object(data.data);
      const reportedRequestId = nested.request_id ?? data.request_id;
      const reportedRecipient = nested.recipient ?? data.recipient;
      if (reportedRequestId !== undefined && reportedRequestId !== requestId) return null;
      // Provider docs allow the international number with or without a plus sign.
      if (reportedRecipient !== undefined && (typeof reportedRecipient !== 'string' ||
          reportedRecipient.replace(/^\+/, '') !== recipient.replace(/^\+/, ''))) return null;
      const status = String(nested.status ?? data.status ?? '').toLowerCase();
      if (status === 'queued' || status === 'accepted') return 'ACCEPTED';
      if (status === 'sent') return 'SENT';
      if (status === 'delivered') return 'DELIVERED';
      if (status === 'failed' || status === 'expired' || status === 'undelivered') return 'FAILED';
      return null;
    } catch { return null; }
  }
}
