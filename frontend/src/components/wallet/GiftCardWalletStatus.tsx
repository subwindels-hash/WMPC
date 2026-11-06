'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import api from '@/lib/api';
import Card from '@/components/ui/Card';
import Badge from '@/components/ui/Badge';

// ============================================================
// Wallet page — gift card redemption & withdrawal status (Session 39)
//
// One honest summary of the money the customer can actually move:
//   • withdrawable now (balance − reserved − holds)
//   • reserved by an in-flight withdrawal
//   • held because the redemption is inside a settlement window, a risk review
//     or a dispute
//   • pending redemptions that have NOT been credited yet
//
// It never shows a redemption as credited before the provider confirms it, and
// it never promises an arrival time. The full flow lives on
// /dashboard/gift-card-trading; this is the wallet-side snapshot + link.
// ============================================================

type Redemption = {
  redemptionId: string;
  status: string;
  requestedCardAmount: string;
  quotedNetPayoutNgn: string;
  confirmedSettlementNgn: string | null;
  createdAt: string;
};

type Withdrawability = {
  ledgerBalanceNgn: string;
  reservedNgn: string;
  holdsNgn: string;
  withdrawableNgn: string;
  holds: Array<{ redemptionUid: string; amountNgn: string; reason: string; explanation: string; releasesAt: string | null }>;
  policy: { paused: boolean; pauseReason: string | null; enabled: boolean; minWithdrawalNgn: string; feeType: string; feePercent: number; feeFlatNgn: string };
};

type Withdrawal = {
  withdrawalId: string;
  reference: string;
  amountNgn: string;
  feeNgn: string;
  status: string;
  reviewStatus: string;
  statusDetail?: { stage: string; message: string; delayed: boolean };
  bankAccount?: { bankName: string; maskedAccountNumber: string };
};

const money = (value?: string | number | null) =>
  value == null ? '—' : new Intl.NumberFormat(undefined, { style: 'currency', currency: 'NGN', maximumFractionDigits: 2 }).format(Number(value));

/** Redemptions that have not produced withdrawable money yet. */
const CREDITED = new Set(['SETTLED']);
const IN_FLIGHT = new Set(['PENDING', 'PROCESSING']);

export default function GiftCardWalletStatus() {
  const [availability, setAvailability] = useState<Withdrawability | null>(null);
  const [redemptions, setRedemptions] = useState<Redemption[]>([]);
  const [withdrawals, setWithdrawals] = useState<Withdrawal[]>([]);
  const [unavailable, setUnavailable] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const [availabilityRes, redemptionsRes, withdrawalsRes] = await Promise.all([
        api.get('/gift-card-trading/payouts/withdrawability'),
        api.get('/gift-card-trading/redemptions').catch(() => ({ data: { data: [] } })),
        api.get('/gift-card-trading/payouts/withdrawals').catch(() => ({ data: { data: [] } })),
      ]);
      setAvailability(availabilityRes.data?.data ?? null);
      setRedemptions(redemptionsRes.data?.data ?? []);
      setWithdrawals(withdrawalsRes.data?.data ?? []);
      setUnavailable(null);
    } catch (error) {
      const e = error as { response?: { data?: { error?: { code?: string } } } };
      // Gift-card trading is feature-flagged per environment. A customer without
      // it simply does not see this card; the wallet itself keeps working.
      setUnavailable(e?.response?.data?.error?.code ?? 'UNAVAILABLE');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) return null;
  // `availability` comes from `res.data?.data ?? null`, so an empty-success
  // payload (`{ data: {} }`) is truthy while carrying none of the fields below.
  // Reading `availability.policy.paused` on it threw during render, and because
  // the throw happens while mounting, it took the whole
  // /dashboard/gift-card-trading page down — not just this card. The card
  // already renders nothing when withdrawability is unavailable; a payload
  // without the shape it needs is the same case, and rendering "NaN" balances or
  // crashing the page would both be worse than rendering nothing.
  if (unavailable || !availability?.policy || !Array.isArray(availability.holds)) return null;

  const pendingRedemptions = redemptions.filter((r) => IN_FLIGHT.has(r.status) || !CREDITED.has(r.status));
  const activeWithdrawals = withdrawals.filter((w) => ['PENDING', 'PROCESSING'].includes(w.status)).slice(0, 3);
  const feeDescription =
    availability.policy.feeType === 'NONE'
      ? 'no withdrawal fee'
      : availability.policy.feeType === 'FLAT'
        ? `${money(availability.policy.feeFlatNgn)} per withdrawal`
        : `${availability.policy.feePercent}% per withdrawal`;

  return (
    <Card
      title="Gift card redemption & withdrawals"
      subtitle="Only provider-confirmed settlement proceeds become withdrawable. Held funds stay in your wallet."
    >
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-lg bg-gray-50 p-3">
          <p className="text-xs uppercase tracking-wide text-gray-500">Wallet balance</p>
          <p className="mt-1 text-lg font-semibold">{money(availability.ledgerBalanceNgn)}</p>
        </div>
        <div className="rounded-lg bg-gray-50 p-3">
          <p className="text-xs uppercase tracking-wide text-gray-500">Reserved</p>
          <p className="mt-1 text-lg font-semibold">{money(availability.reservedNgn)}</p>
        </div>
        <div className="rounded-lg bg-gray-50 p-3">
          <p className="text-xs uppercase tracking-wide text-gray-500">Held</p>
          <p className="mt-1 text-lg font-semibold">{money(availability.holdsNgn)}</p>
        </div>
        <div className="rounded-lg bg-green-50 p-3">
          <p className="text-xs uppercase tracking-wide text-green-700">Withdrawable now</p>
          <p className="mt-1 text-lg font-semibold text-green-900">{money(availability.withdrawableNgn)}</p>
        </div>
      </div>

      {availability.policy.paused && (
        <p className="mt-3 rounded border border-yellow-200 bg-yellow-50 p-2 text-xs text-yellow-900">
          Withdrawals are temporarily paused{availability.policy.pauseReason ? `: ${availability.policy.pauseReason}` : ''}. Your funds stay in your wallet.
        </p>
      )}

      {availability.holds.length > 0 && (
        <ul className="mt-3 space-y-1 text-xs text-gray-600">
          {availability.holds.map((hold) => (
            <li key={hold.redemptionUid}>
              <span className="font-medium">{money(hold.amountNgn)}</span> held · {hold.reason.replaceAll('_', ' ')} — {hold.explanation}
            </li>
          ))}
        </ul>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-gray-600">
        <Badge variant="info">min {money(availability.policy.minWithdrawalNgn)}</Badge>
        <Badge variant="default">{feeDescription}</Badge>
        {availability.policy.enabled ? <Badge variant="success">instant withdrawals on</Badge> : <Badge variant="warning">instant withdrawals off</Badge>}
      </div>

      {pendingRedemptions.length > 0 && (
        <div className="mt-4">
          <h4 className="text-sm font-semibold text-gray-800">Pending redemptions (not credited yet)</h4>
          <ul className="mt-1 space-y-1 text-xs text-gray-600">
            {pendingRedemptions.slice(0, 5).map((r) => (
              <li key={r.redemptionId}>
                {r.redemptionId} · {r.status.replaceAll('_', ' ')} · expected {money(r.quotedNetPayoutNgn)}
                {r.confirmedSettlementNgn ? ` · provider confirmed ${money(r.confirmedSettlementNgn)}` : ''} · {new Date(r.createdAt).toLocaleDateString()}
              </li>
            ))}
          </ul>
        </div>
      )}

      {activeWithdrawals.length > 0 && (
        <div className="mt-4">
          <h4 className="text-sm font-semibold text-gray-800">Withdrawals in progress</h4>
          <ul className="mt-1 space-y-1 text-xs text-gray-600">
            {activeWithdrawals.map((w) => (
              <li key={w.withdrawalId}>
                {money(w.amountNgn)}
                {Number(w.feeNgn) > 0 ? ` + ${money(w.feeNgn)} fee` : ''} → {w.bankAccount?.bankName} {w.bankAccount?.maskedAccountNumber} ·{' '}
                {w.reference} · <span className="font-medium">{w.status}</span>
                {w.reviewStatus === 'PENDING' ? ' · risk review' : ''}
                {w.statusDetail ? ` — ${w.statusDetail.message}` : ''}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="mt-4">
        <Link href="/dashboard/gift-card-trading" className="text-sm font-semibold text-green-700 hover:underline">
          Trade a third-party gift card or request a withdrawal →
        </Link>
      </div>
    </Card>
  );
}
