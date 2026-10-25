// ============================================================
// WMPC — SANDBOX payout rail (staging / dev / tests)
//
// This adapter does NOT move money. It exists so the entire automatic payout
// pipeline — trigger → due time → eligibility → transfer instruction →
// submission → provider webhook → ledger → notification — can be exercised
// end-to-end in staging with a signed provider callback, before any live rail
// is enabled. In LIVE mode the settlement engine refuses to route here.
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

const SANDBOX_EVENT_SUCCESS = 'transfer.success';
const SANDBOX_EVENT_FAILED = 'transfer.failed';
const SANDBOX_EVENT_REVERSED = 'transfer.reversed';

function sandboxSecret(): string {
  if (env.PAYOUT_SANDBOX_WEBHOOK_SECRET) return env.PAYOUT_SANDBOX_WEBHOOK_SECRET;
  // Development/test only: derive a stable local secret. A production process
  // without an explicit secret cannot verify sandbox callbacks (fail-closed).
  if (env.NODE_ENV === 'production') {
    throw new Error('PAYOUT_SANDBOX_WEBHOOK_SECRET is required to verify sandbox payout callbacks in production');
  }
  return crypto.createHash('sha256').update(`wmpc-sandbox-payout:${env.JWT_ACCESS_SECRET}`).digest('hex');
}

/** HMAC-SHA256 signature the sandbox expects in `x-wmpc-payout-signature`. */
export function sandboxSignature(rawBody: string): string {
  return crypto.createHmac('sha256', sandboxSecret()).update(rawBody).digest('hex');
}

/**
 * Build a signed sandbox callback body. Exposed so staging tools and tests can
 * simulate the bank's confirmation without inventing a bypass in the handler.
 */
export function buildSandboxPayoutEvent(input: {
  event: 'success' | 'failed' | 'reversed';
  transferRef: string;
  providerTransferId: string;
  amountMinor: number;
  eventId?: string;
  reason?: string;
}): { body: string; headers: Record<string, string>; eventId: string } {
  const eventId = input.eventId ?? `sbx-${crypto.randomUUID()}`;
  const eventType = input.event === 'success' ? SANDBOX_EVENT_SUCCESS : input.event === 'failed' ? SANDBOX_EVENT_FAILED : SANDBOX_EVENT_REVERSED;
  const body = JSON.stringify({
    event: eventType,
    event_id: eventId,
    data: {
      reference: input.transferRef,
      transfer_code: input.providerTransferId,
      amount: input.amountMinor,
      status: input.event === 'success' ? 'success' : input.event === 'failed' ? 'failed' : 'reversed',
      reason: input.reason ?? null,
      occurred_at: new Date().toISOString(),
    },
  });
  return { body, headers: { 'x-wmpc-payout-signature': sandboxSignature(body) }, eventId };
}

export function sandboxPayoutEnabled(): boolean {
  if (env.NODE_ENV === 'production') return env.PAYOUT_SANDBOX_ENABLED === 'true';
  return true;
}

export const sandboxPayoutProvider: PayoutProvider = {
  key: 'SANDBOX',
  label: 'Sandbox bank rail (no money moves)',
  isConfigured: () => sandboxPayoutEnabled(),
  supportsCurrency: () => true,
  isLive: () => false,

  async initiatePayout(request: PayoutRequest): Promise<PayoutInitiateResult> {
    if (!sandboxPayoutEnabled()) {
      return { ok: false, retryable: false, error: 'SANDBOX payout rail is disabled' };
    }
    // Deterministic on the idempotency key: replaying the same submission
    // yields the same provider transfer id (a real rail behaves this way).
    const digest = crypto.createHash('sha256').update(request.idempotencyKey).digest('hex').slice(0, 16);
    return {
      ok: true,
      providerTransferId: `SBX-${digest.toUpperCase()}`,
      status: 'ACCEPTED',
      raw: { sandbox: true, reference: request.transferRef, amountMinor: Math.round(request.amount * 100), currency: request.currency },
    };
  },

  /**
   * The sandbox has no bank to ask. It reports UNKNOWN by default — which is
   * the honest answer and exercises the "wait, never retry" path — unless a
   * test/staging operator pins a deterministic outcome through
   * `PAYOUT_SANDBOX_STATUS` (success|failed|processing).
   */
  async getTransferStatus(request): Promise<PayoutStatusResult> {
    const pinned = (env.PAYOUT_SANDBOX_STATUS ?? '').trim().toLowerCase();
    const outcome: PayoutStatusOutcome =
      pinned === 'success' ? 'SUCCESS' : pinned === 'failed' ? 'FAILED' : pinned === 'processing' ? 'PROCESSING' : 'UNKNOWN';
    return {
      outcome,
      providerTransferId: request.providerTransferId,
      amount: null,
      currency: null,
      reason: pinned ? `sandbox outcome pinned to ${outcome}` : 'sandbox cannot confirm a transfer without a signed callback',
    };
  },

  async verifyWebhook(headers, rawBody): Promise<NormalizedPayoutWebhook | null> {
    const provided = headers['x-wmpc-payout-signature'] ?? headers['X-WMPC-Payout-Signature'];
    const expected = sandboxSignature(rawBody);
    const a = Buffer.from(String(provided ?? ''));
    const b = Buffer.from(expected);
    const signatureValid = a.length === b.length && crypto.timingSafeEqual(a, b);

    let parsed: { event?: string; event_id?: string; data?: Record<string, unknown> };
    try {
      parsed = JSON.parse(rawBody) as typeof parsed;
    } catch {
      return null;
    }
    if (!parsed?.event || !String(parsed.event).startsWith('transfer.')) return null;
    if (!signatureValid) {
      throw Object.assign(new Error('Invalid sandbox payout signature'), { code: 'INVALID_SIGNATURE' });
    }
    const data = parsed.data ?? {};
    const event = String(parsed.event);
    const eventType = event === SANDBOX_EVENT_SUCCESS ? 'TRANSFER_SUCCESS'
      : event === SANDBOX_EVENT_FAILED ? 'TRANSFER_FAILED'
        : event === SANDBOX_EVENT_REVERSED ? 'TRANSFER_REVERSED'
          : 'IGNORED';
    return {
      providerEventId: String(parsed.event_id ?? `${event}:${String(data.reference ?? '')}`),
      eventType,
      providerTransferId: data.transfer_code ? String(data.transfer_code) : null,
      transferRef: data.reference ? String(data.reference) : null,
      amountMinor: data.amount == null ? null : Number(data.amount),
      signatureValid: true,
      raw: parsed,
    };
  },
};
