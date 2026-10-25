// ============================================================
// WMPC — Paystack payout rail (Session 38)
//
// Uses Paystack's Transfers API:
//   1. POST /transferrecipient  (NUBAN recipient, bank code + account number)
//   2. POST /transfer           (source=balance, amount in kobo, reference =
//                                our idempotency key — Paystack rejects a
//                                duplicate reference, so a retry can never pay
//                                a vendor twice)
//
// Webhook: `x-paystack-signature` = HMAC-SHA512(rawBody, secret key).
// The adapter is only "configured" when PAYSTACK_SECRET_KEY is present; the
// Transfers API also requires the account to be enabled for transfers, which
// is a provider-side setting, not something the code can assert.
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
import { fromMinorUnits, toMinorUnits } from './payoutProvider.types.js';
import { lookupNigerianBankCode } from './bankCodes.js';

const PAYSTACK_BASE = 'https://api.paystack.co';

interface PaystackResponse<T> {
  status: boolean;
  message: string;
  data?: T;
}

function secret(): string | null {
  return env.PAYSTACK_SECRET_KEY && env.PAYSTACK_SECRET_KEY.trim().length > 0 ? env.PAYSTACK_SECRET_KEY.trim() : null;
}

async function paystackFetch<T>(path: string, init: { method: string; body?: unknown }): Promise<PaystackResponse<T>> {
  const key = secret();
  if (!key) throw new Error('PAYSTACK_SECRET_KEY is not configured');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), env.PROVIDER_HTTP_TIMEOUT_MS);
  try {
    const res = await fetch(`${PAYSTACK_BASE}${path}`, {
      method: init.method,
      headers: {
        Authorization: `Bearer ${key}`,
        'Content-Type': 'application/json',
        // Paystack's own idempotency header; harmless when unsupported.
        'X-Idempotency-Key': crypto.randomUUID(),
      },
      body: init.body ? JSON.stringify(init.body) : undefined,
      signal: controller.signal,
    });
    const text = await res.text();
    let json: PaystackResponse<T>;
    try {
      json = JSON.parse(text) as PaystackResponse<T>;
    } catch {
      json = { status: res.ok, message: text.slice(0, 300) };
    }
    if (!res.ok || json.status === false) {
      throw Object.assign(new Error(json.message || `Paystack HTTP ${res.status}`), {
        httpStatus: res.status,
        providerMessage: json.message,
      });
    }
    return json;
  } finally {
    clearTimeout(timer);
  }
}

export function resolvePaystackBankCode(request: PayoutRequest): string | null {
  return request.recipient.bankCode
    ?? lookupNigerianBankCode(request.recipient.bankName)
    ?? (env.PAYOUT_DEFAULT_BANK_CODE ? env.PAYOUT_DEFAULT_BANK_CODE : null);
}

export const paystackPayoutProvider: PayoutProvider = {
  key: 'PAYSTACK',
  label: 'Paystack Transfers',
  isConfigured: () => secret() !== null,
  supportsCurrency: (currency) => ['NGN', 'GHS', 'ZAR', 'KES'].includes(currency.toUpperCase()),
  isLive: () => true,

  async initiatePayout(request: PayoutRequest): Promise<PayoutInitiateResult> {
    const bankCode = resolvePaystackBankCode(request);
    if (!bankCode) {
      // Guessing a bank code can send a vendor's money to the wrong bank.
      return {
        ok: false,
        retryable: false,
        error: `BANK_CODE_MISSING: no Paystack bank code for "${request.recipient.bankName ?? 'unknown bank'}" — set the vendor settlement account provider_connection.bank_code`,
      };
    }
    try {
      const recipient = await paystackFetch<{ recipient_code: string }>('/transferrecipient', {
        method: 'POST',
        body: {
          type: 'nuban',
          name: request.recipient.accountName,
          account_number: request.recipient.accountNumber,
          bank_code: bankCode,
          currency: request.currency,
          description: `WMPC vendor ${request.recipient.vendorId}`,
          metadata: { vendor_id: request.recipient.vendorId, wmpc_settlement: request.settlementRef },
        },
      });
      const recipientCode = recipient.data?.recipient_code;
      if (!recipientCode) {
        return { ok: false, retryable: true, error: 'Paystack did not return a recipient code', raw: recipient };
      }
      const transfer = await paystackFetch<{ transfer_code: string; status: string; reference: string }>('/transfer', {
        method: 'POST',
        body: {
          source: 'balance',
          amount: toMinorUnits(request.amount, request.currency),
          currency: request.currency,
          recipient: recipientCode,
          reason: request.narrative,
          // Deterministic: identical to our transfer instruction idempotency
          // key, so Paystack itself refuses a duplicate payout reference.
          reference: request.idempotencyKey,
          metadata: { settlement_ref: request.settlementRef, transfer_ref: request.transferRef },
        },
      });
      const providerTransferId = transfer.data?.transfer_code;
      if (!providerTransferId) {
        return { ok: false, retryable: true, error: 'Paystack did not return a transfer code', raw: transfer };
      }
      return { ok: true, providerTransferId, status: 'ACCEPTED', raw: transfer };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const status = (error as { httpStatus?: number }).httpStatus;
      const duplicate = /duplicate|already exists|reference has already been used/i.test(message);
      return {
        ok: false,
        retryable: !duplicate && (status === undefined || status >= 500 || status === 429),
        error: duplicate ? `${message} (a transfer with this reference already exists — not retried)` : message,
        raw: error,
      };
    }
  },

  /**
   * Authoritative transfer status from Paystack. Used when a submission timed
   * out: the engine asks before it ever considers a retry.
   */
  async getTransferStatus(request): Promise<PayoutStatusResult> {
    if (!secret()) return { outcome: 'UNKNOWN', providerTransferId: request.providerTransferId, amount: null, currency: null, reason: 'PAYSTACK is not configured' };
    const identifier = request.providerTransferId ?? request.transferRef;
    try {
      const body = await paystackFetch<{ status?: string; amount?: number; currency?: string; transfer_code?: string }>(
        `/transfer/verify/${encodeURIComponent(identifier)}`,
        { method: 'GET' },
      );
      const status = String(body.data?.status ?? '').toLowerCase();
      const outcome: PayoutStatusOutcome =
        status === 'success' ? 'SUCCESS'
          : ['failed', 'reversed', 'cancelled'].includes(status) ? 'FAILED'
            : ['pending', 'otp', 'processing', 'queued', 'received'].includes(status) ? 'PROCESSING'
              : 'UNKNOWN';
      return {
        outcome,
        providerTransferId: body.data?.transfer_code ?? request.providerTransferId,
        amount: body.data?.amount != null ? fromMinorUnits(Number(body.data.amount), body.data.currency ?? 'NGN') : null,
        currency: body.data?.currency ?? null,
        reason: `paystack reports ${status || 'an unknown status'}`,
        raw: body,
      };
    } catch (error) {
      // A network error is UNKNOWN — never read a failed HTTP call as a failed transfer.
      return { outcome: 'UNKNOWN', providerTransferId: request.providerTransferId, amount: null, currency: null, reason: `paystack status check failed: ${(error as Error).message}` };
    }
  },

  async verifyWebhook(headers, rawBody): Promise<NormalizedPayoutWebhook | null> {
    const key = secret();
    if (!key) throw Object.assign(new Error('PAYSTACK_SECRET_KEY is not configured'), { code: 'PROVIDER_NOT_CONFIGURED' });
    const provided = headers['x-paystack-signature'] ?? headers['X-Paystack-Signature'];
    const expected = crypto.createHmac('sha512', key).update(rawBody).digest('hex');
    const a = Buffer.from(String(provided ?? ''));
    const b = Buffer.from(expected);
    const signatureValid = a.length === b.length && crypto.timingSafeEqual(a, b);
    if (!signatureValid) throw Object.assign(new Error('Invalid Paystack webhook signature'), { code: 'INVALID_SIGNATURE' });

    const parsed = JSON.parse(rawBody) as { event?: string; data?: Record<string, unknown> };
    const event = String(parsed.event ?? '');
    if (!event.startsWith('transfer.')) return null;
    const data = parsed.data ?? {};
    const eventType = event === 'transfer.success' ? 'TRANSFER_SUCCESS'
      : event === 'transfer.failed' ? 'TRANSFER_FAILED'
        : event === 'transfer.reversed' ? 'TRANSFER_REVERSED'
          : 'IGNORED';
    return {
      providerEventId: `${event}:${String(data.transfer_code ?? data.reference ?? data.id ?? '')}`,
      eventType,
      providerTransferId: data.transfer_code ? String(data.transfer_code) : null,
      transferRef: data.reference ? String(data.reference) : null,
      amountMinor: data.amount == null ? null : Number(data.amount),
      signatureValid: true,
      raw: parsed,
    };
  },
};
