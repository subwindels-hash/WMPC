import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import api from '@/lib/api';
import PayoutFundingPanel from '@/components/super-admin/PayoutFundingPanel';

// ---------------------------------------------------------------------------
// Super Admin → Configuration → Payout funding.
//
// Regression: the panel read `balances.mode`, but GET /vendor-payouts/funding
// serialises the balances object as `balances.fundingMode`. With an account
// present, the panel crashed the whole Configuration page ("Application error")
// on `undefined.replaceAll`. These fixtures mirror the real API response shapes.
// ---------------------------------------------------------------------------

const buckets = {
  CUSTOMER_ESCROW: 0,
  MARKETPLACE_SETTLEMENT: 0,
  VENDOR_PAYOUT_LIABILITY: 0,
  VENDOR_WALLET: 0,
  CUSTOMER_WALLET_LIABILITY: 0,
  WMPC_REVENUE: 0,
  TAX_WITHHOLDING: 0,
  REFUND_RESERVE: 0,
  PROVIDER_FEES: 0,
  AFFILIATE_PAYABLE: 0,
};

function figure() {
  return { amount: 0, count: 0, providerConfirmed: false };
}

function financeOverview() {
  return {
    generatedAt: '2026-10-28T09:00:00.000Z',
    timezone: 'Africa/Lagos',
    currency: 'NGN',
    mode: 'STAGING',
    funding: {
      accountKey: 'wmpc-marketplace-ngn',
      mode: 'ESCROW_PER_ORDER',
      provider: 'SANDBOX',
      availableForPayouts: 0,
      providerConfirmedBalance: null,
      providerConfirmedAt: null,
      providerBalanceSource: null,
      estimatedAvailable: null,
      buckets,
      ledgerImbalance: 0,
    },
    liabilities: Object.fromEntries(
      ['totalOwed', 'pending', 'awaitingTrigger', 'scheduled', 'dueNow', 'processing', 'completed', 'failed', 'held', 'review', 'disputed', 'refunded', 'cancelled', 'reversed'].map((k) => [k, figure()]),
    ) as Record<string, ReturnType<typeof figure>>,
    revenue: {
      commissionEarned: figure(),
      processingFees: figure(),
      taxWithheld: figure(),
      reserveHeld: figure(),
      affiliatePayable: figure(),
    },
    unreconciled: { anomalies: [], counts: {} },
    ledgerDrift: 0,
  };
}

function fundingAccounts() {
  return {
    accounts: [
      {
        id: 1,
        accountKey: 'wmpc-marketplace-ngn',
        displayName: 'WMPC marketplace settlement (NGN)',
        provider: 'SANDBOX',
        externalReference: null,
        fundingMode: 'ESCROW_PER_ORDER',
        currency: 'NGN',
        status: 'ACTIVE',
        balances: {
          accountKey: 'wmpc-marketplace-ngn',
          currency: 'NGN',
          fundingMode: 'ESCROW_PER_ORDER',
          provider: 'SANDBOX',
          buckets,
          availableForPayouts: 0,
          providerConfirmedBalance: null,
          providerConfirmedAt: null,
          providerBalanceSource: null,
          estimatedAvailable: null,
          ledgerImbalance: 0,
          entryCount: 0,
        },
      },
    ],
    balances: null,
  };
}

describe('PayoutFundingPanel', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders the funding arrangement from the account balances (fundingMode) without crashing', async () => {
    vi.spyOn(api, 'get').mockImplementation(async (url: string) => {
      if (url === '/vendor-payouts/finance') return { data: { data: financeOverview() } } as never;
      if (url === '/vendor-payouts/funding') return { data: { data: fundingAccounts() } } as never;
      throw new Error(`unexpected GET ${url}`);
    });

    render(<PayoutFundingPanel notify={() => {}} />);

    expect(await screen.findByText('escrow per order')).toBeInTheDocument();
    expect(screen.getByText(/SANDBOX · wmpc-marketplace-ngn/)).toBeInTheDocument();
  });

  it('falls back to the overview funding mode when no funding account is returned', async () => {
    vi.spyOn(api, 'get').mockImplementation(async (url: string) => {
      if (url === '/vendor-payouts/finance') return { data: { data: financeOverview() } } as never;
      if (url === '/vendor-payouts/funding') return { data: { data: { accounts: [], balances: null } } } as never;
      throw new Error(`unexpected GET ${url}`);
    });

    render(<PayoutFundingPanel notify={() => {}} />);

    await waitFor(() => expect(screen.getByText('escrow per order')).toBeInTheDocument());
  });
});
