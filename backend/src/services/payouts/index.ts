// ============================================================
// WMPC — payout provider registry + deterministic routing (Session 38)
//
// Routing is policy-driven and fail-closed:
//   • STAGING mode  → SANDBOX when available, else the manual BANK_TRANSFER
//                     destination. A live rail is NEVER used in staging.
//   • LIVE mode     → first configured live provider in the policy's
//                     `allowed_providers` order that supports the currency.
//                     SANDBOX is never eligible in LIVE mode.
//   • No provider   → the payout waits (settlement stays APPROVED) and the
//                     vendor is told the payout is delayed — no money moves.
// ============================================================

import type { PayoutProvider } from './payoutProvider.types.js';
import { sandboxPayoutProvider, sandboxPayoutEnabled, buildSandboxPayoutEvent, sandboxSignature } from './sandboxPayout.provider.js';
import { paystackPayoutProvider } from './paystackPayout.provider.js';
import { flutterwavePayoutProvider } from './flutterwavePayout.provider.js';
import { bankTransferPayoutProvider } from './bankTransferPayout.provider.js';
import type { VendorPayoutPolicy } from '../payoutPolicy.service.js';

export * from './payoutProvider.types.js';
export { buildSandboxPayoutEvent, sandboxSignature, sandboxPayoutEnabled };

export const PAYOUT_PROVIDERS: Record<string, PayoutProvider> = {
  SANDBOX: sandboxPayoutProvider,
  PAYSTACK: paystackPayoutProvider,
  FLUTTERWAVE: flutterwavePayoutProvider,
  BANK_TRANSFER: bankTransferPayoutProvider,
};

export function getPayoutProvider(key: string): PayoutProvider | null {
  return PAYOUT_PROVIDERS[String(key).toUpperCase()] ?? null;
}

export interface PayoutRoute {
  provider: PayoutProvider | null;
  reason: string;
  /** true = the selected rail moves money at a real bank. */
  live: boolean;
  /** true = the payout must wait (no usable rail right now). */
  blocked: boolean;
}

/**
 * Choose the provider for one settlement.
 *
 * `policyMode` is passed explicitly (rather than read from env) so a single
 * worker run evaluates a single, consistent policy snapshot.
 */
export function routePayout(input: {
  policy: Pick<VendorPayoutPolicy, 'mode' | 'allowed_providers'>;
  currency: string;
  bankAccountVerified: boolean;
  requireVerifiedBankAccount: boolean;
}): PayoutRoute {
  const currency = (input.currency || 'NGN').toUpperCase();
  const allowed = input.policy.allowed_providers.map((p) => p.toUpperCase());

  if (input.requireVerifiedBankAccount && !input.bankAccountVerified) {
    return { provider: null, reason: 'vendor settlement account is not verified', live: false, blocked: true };
  }

  const consider = (key: string): { provider: PayoutProvider | null; reason: string; live: boolean; blocked: boolean } => {
    const provider = getPayoutProvider(key);
    if (!provider) return { provider: null, reason: `unknown payout provider ${key}`, live: false, blocked: true };
    if (!provider.isConfigured()) return { provider: null, reason: `${key} is not configured`, live: false, blocked: true };
    if (!provider.supportsCurrency(currency)) return { provider: null, reason: `${key} does not support ${currency}`, live: false, blocked: true };
    return { provider, reason: `routed to ${key}`, live: provider.isLive(), blocked: false };
  };

  if (input.policy.mode === 'STAGING' || input.policy.mode === 'OFF') {
    // Staging must never hit a live bank rail.
    if (allowed.includes('SANDBOX') && sandboxPayoutEnabled()) return consider('SANDBOX');
    if (allowed.includes('BANK_TRANSFER')) return consider('BANK_TRANSFER');
    return { provider: null, reason: 'staging mode requires SANDBOX (or BANK_TRANSFER) to be allowed', live: false, blocked: true };
  }

  // LIVE
  const liveKeys = allowed.filter((key) => key !== 'SANDBOX');
  for (const key of liveKeys) {
    if (key === 'BANK_TRANSFER') continue; // never "automatic"
    const routed = consider(key);
    if (routed.provider) return routed;
  }
  const failures = liveKeys.filter((k) => k !== 'BANK_TRANSFER').map((key) => consider(key).reason);
  return {
    provider: null,
    reason: failures.length ? `no live payout provider available (${failures.join('; ')})` : 'no live payout provider is permitted by policy',
    live: false,
    blocked: true,
  };
}

/** Names of providers that are configured and live (for the admin screen). */
export function payoutProviderStatus() {
  return Object.values(PAYOUT_PROVIDERS).map((provider) => ({
    key: provider.key,
    label: provider.label,
    configured: provider.isConfigured(),
    live: provider.isLive(),
  }));
}
