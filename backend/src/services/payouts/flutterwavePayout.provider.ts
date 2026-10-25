// ============================================================
// WMPC — Flutterwave payout rail (Session 38)
//
// POST /v3/transfers with a deterministic `reference` (our idempotency key).
// Webhook verification uses the static `verif-hash` shared secret
// (FLUTTERWAVE_WEBHOOK_SECRET_HASH) exactly as Flutterwave documents; without
// it, callbacks are rejected rather than trusted.
// ============================================================

import crypto from 'crypto';
import { env } from '../../config/env.js';
import type {
  NormalizedPayoutWebhook,
  PayoutInitiateResult,
  PayoutProvider,
  PayoutRequest,
  PayoutStatusOutcome,
  PayoutStatusResult,
} from './payoutProvider.types.js';
import { lookupNigerianBankCode } from './bankCodes.js';

const FLW_BASE = 'https://api.flutterwave.com/v3';

function secret(): string | null {
  return env.FLUTTERWAVE_SECRET_KEY && env.FLUTTERWAVE_SECRET_KEY.trim().length > 0 ? env.FLUTTERWAVE_SECRET_KEY.trim() : null;
}

export function resolveFlutterwaveBankCode(request: PayoutRequest): string | null {
  return request.recipient.bankCode
    ?? lookupNigerianBankCode(request.recipient.bankName)
    ?? (env.PAYOUT_DEFAULT_BANK_CODE ? env.PAYOUT_DEFAULT_BANK_CODE : null);
}

export const flutterwavePayoutProvider: PayoutProvider = {
  key: 'FLUTTERWAVE',
  label: 'Flutterwave Transfers',
  isConfigured: () => secret() !== null,
  supportsCurrency: (currency) => ['NGN', 'GHS', 'KES', 'ZAR', 'UGX', 'TZS', 'RWF', 'XAF', 'XOF'].includes(currency.toUpperCase()),
  isLive: () => true,

  async initiatePayout(request: PayoutRequest): Promise<PayoutInitiateResult> {
    const key = secret();
    if (!key) return { ok: false, retryable: false, error: 'FLUTTERWAVE_SECRET_KEY is not configured' };
    const bankCode = resolveFlutterwaveBankCode(request);
    if (!bankCode) {
      return {
        ok: false,
        retryable: false,
        error: `BANK_CODE_MISSING: no Flutterwave bank code for "${request.recipient.bankName ?? 'unknown bank'}" — set the vendor settlement account provider_connection.bank_code`,
      };
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), env.PROVIDER_HTTP_TIMEOUT_MS);
    try {
      const res = await fetch(`${FLW_BASE}/transfers`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          account_bank: bankCode,
          account_number: request.recipient.accountNumber,
          amount: request.amount,
          narration: request.narrative,
          currency: request.currency,
          reference: request.idempotencyKey,
          beneficiary_name: request.recipient.accountName,
          meta: { settlement_ref: request.settlementRef, transfer_ref: request.transferRef, vendor_id: request.recipient.vendorId },
        }),
        signal: controller.signal,
      });
      const text = await res.text();
      let json: { status?: string; message?: string; data?: { id?: number | string; reference?: string; status?: string } };
      try {
        json = JSON.parse(text) as typeof json;
      } catch {
        json = { status: 'error', message: text.slice(0, 300) };
      }
      if (!res.ok || json.status !== 'success' || !json.data?.id) {
        const duplicate = /duplicate|already/i.test(json.message ?? '');
        return {
          ok: false,
          retryable: !duplicate && (res.status >= 500 || res.status === 429),
          error: json.message ?? `Flutterwave HTTP ${res.status}`,
          raw: json,
        };
      }
      return { ok: true, providerTransferId: String(json.data.id), status: 'ACCEPTED', raw: json };
    } catch (error) {
      return {
        ok: false,
        retryable: true,
        error: error instanceof Error ? error.message : String(error),
        raw: error,
      };
    } finally {
      clearTimeout(timer);
    }
  },

  /** Authoritative transfer status from Flutterwave (used before any retry). */
  async getTransferStatus(request): Promise<PayoutStatusResult> {
    if (!secret()) return { outcome: 'UNKNOWN', providerTransferId: request.providerTransferId, amount: null, currency: null, reason: 'FLUTTERWAVE is not configured' };
    const identifier = request.providerTransferId ?? request.transferRef;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), env.PROVIDER_HTTP_TIMEOUT_MS);
    try {
      const res = await fetch(`${FLW_BASE}/transfers/${encodeURIComponent(identifier)}`, {
        method: 'GET',
        headers: { Authorization: `Bearer ${secret()}`, 'Content-Type': 'application/json' },
        signal: controller.signal,
      });
      const body = (await res.json().catch(() => ({}))) as { data?: { status?: string; amount?: number; currency?: string; reference?: string; id?: number } };
      const status = String(body.data?.status ?? '').toLowerCase();
      const outcome: PayoutStatusOutcome =
        status === 'successful' || status === 'success' ? 'SUCCESS'
          : ['failed', 'cancelled', 'reversed'].includes(status) ? 'FAILED'
            : ['new', 'pending', 'processing', 'queued'].includes(status) ? 'PROCESSING'
              : 'UNKNOWN';
      return {
        outcome,
        providerTransferId: body.data?.id != null ? String(body.data.id) : request.providerTransferId,
        amount: body.data?.amount != null ? Number(body.data.amount) : null,
        currency: body.data?.currency ?? null,
        reason: `flutterwave reports ${status || 'an unknown status'}`,
        raw: body,
      };
    } catch (error) {
      return { outcome: 'UNKNOWN', providerTransferId: request.providerTransferId, amount: null, currency: null, reason: `flutterwave status check failed: ${(error as Error).message}` };
    } finally {
      clearTimeout(timer);
    }
  },

  async verifyWebhook(headers, rawBody): Promise<NormalizedPayoutWebhook | null> {
    const expected = env.FLUTTERWAVE_WEBHOOK_SECRET_HASH;
    const provided = headers['verif-hash'] ?? headers['Verif-Hash'];
    if (!expected) throw Object.assign(new Error('FLUTTERWAVE_WEBHOOK_SECRET_HASH is not configured'), { code: 'PROVIDER_NOT_CONFIGURED' });
    const a = Buffer.from(String(provided ?? ''));
    const b = Buffer.from(expected);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      throw Object.assign(new Error('Invalid Flutterwave webhook hash'), { code: 'INVALID_SIGNATURE' });
    }
    const parsed = JSON.parse(rawBody) as { event?: string; data?: Record<string, unknown> };
    const event = String(parsed.event ?? '');
    if (!event.startsWith('transfer.')) return null;
    const data = parsed.data ?? {};
    const providerStatus = String(data.status ?? '').toLowerCase();
    const eventType = providerStatus === 'successful' || event === 'transfer.completed' ? 'TRANSFER_SUCCESS'
      : providerStatus === 'failed' || event === 'transfer.failed' ? 'TRANSFER_FAILED'
        : event === 'transfer.reversed' ? 'TRANSFER_REVERSED'
          : 'IGNORED';
    return {
      providerEventId: `${event}:${String(data.id ?? data.reference ?? '')}`,
      eventType,
      providerTransferId: data.id ? String(data.id) : null,
      transferRef: data.reference ? String(data.reference) : null,
      amountMinor: data.amount == null ? null : Math.round(Number(data.amount) * 100),
      signatureValid: true,
      raw: parsed,
    };
  },
};
