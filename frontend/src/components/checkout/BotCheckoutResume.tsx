'use client';

import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import api from '@/lib/api';
import { formatNaira } from '@/lib/constants';

// ---------------------------------------------------------------------------
// Session 36 Module 4 (spec §19) — bot payment landing page.
// The WhatsApp/Telegram bots create the order server-side and hand the
// customer a short-lived link (`/checkout/wa` / `/checkout/tg` with
// amount+currency+channelId+exp). This page completes that checkout through
// the SAME wallet rail the web checkout uses (POST /checkout/resume on each
// channel), so the Module 2 unified entitlement dispatcher fires exactly like
// any other wallet payment. Payment credentials are never collected in chat.
// ---------------------------------------------------------------------------

interface ResumeResult {
  paidOrders: Array<{ order: unknown; order_number: string; total_amount: string }>;
  total: number;
}

export default function BotCheckoutResume({
  channel,
  channelLabel,
}: {
  channel: 'wa' | 'tg';
  channelLabel: string;
}) {
  const params = useSearchParams();
  const channelId = params.get(channel) ?? '';
  const amountRaw = params.get('amount') ?? '';
  const currency = params.get('currency') ?? 'NGN';
  const expRaw = params.get('exp') ?? '';

  const amount = useMemo(() => (Number.isFinite(Number(amountRaw)) ? Number(amountRaw) : 0), [amountRaw]);
  const expired = useMemo(() => {
    const exp = Number(expRaw);
    return Number.isFinite(exp) && exp > 0 && Date.now() > exp;
  }, [expRaw]);

  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ResumeResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (result) setError(null);
  }, [result]);

  const invalid = !channelId || amount <= 0;

  async function payWithWallet() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const endpoint = channel === 'wa' ? '/whatsapp/checkout/resume' : '/telegram/checkout/resume';
      const body = channel === 'wa' ? { waId: channelId } : { telegramUserId: channelId };
      const res = await api.post(endpoint, body);
      setResult(res.data?.data ?? res.data);
    } catch (err: any) {
      const msg = err?.response?.data?.error?.message ?? err?.response?.data?.message;
      setError(
        msg ??
          'Could not complete this payment. Your order may already be paid or the link may have expired — check your orders or start a new checkout in the chat.',
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <ProtectedRoute>
      <DashboardLayout>
        <div className="max-w-xl mx-auto py-10 space-y-6">
          <div className="text-center">
            <div className="text-5xl mb-3">{channel === 'wa' ? '💬' : '✈️'}</div>
            <h1 className="text-2xl font-bold text-gray-900">{channelLabel} checkout</h1>
            <p className="text-sm text-gray-500 mt-1">
              Complete the payment you started in {channelLabel} — securely on WMPC.
            </p>
          </div>

          {invalid ? (
            <Card title="Invalid payment link">
              <p className="text-sm text-gray-600">
                This link is missing required details. Go back to the {channelLabel} chat and request a fresh
                checkout.
              </p>
              <div className="mt-4">
                <Link href="/orders">
                  <Button variant="secondary">View my orders</Button>
                </Link>
              </div>
            </Card>
          ) : expired ? (
            <Card title="Payment link expired">
              <p className="text-sm text-gray-600">
                This payment link expired (links are valid for 15 minutes). Go back to the {channelLabel} chat
                and send <span className="font-mono text-xs bg-gray-100 px-1.5 py-0.5 rounded">checkout</span>{' '}
                to start a new one.
              </p>
              <div className="mt-4">
                <Link href="/orders">
                  <Button variant="secondary">View my orders</Button>
                </Link>
              </div>
            </Card>
          ) : result ? (
            <Card title="Payment complete 🎉">
              <p className="text-sm text-gray-600">
                {result.paidOrders.length} order{result.paidOrders.length === 1 ? '' : 's'} paid —{' '}
                <span className="font-semibold text-gray-900">{formatNaira(result.total)}</span> total.
              </p>
              <ul className="mt-3 text-sm text-gray-700 space-y-1">
                {result.paidOrders.map((o) => (
                  <li key={o.order_number}>
                    <span className="font-mono text-xs">{o.order_number}</span> — {formatNaira(Number(o.total_amount))}
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-xs text-gray-500">
                Entitlements (tickets, course enrollments, subscriptions, …) are granted automatically right after
                payment.
              </p>
              <div className="mt-4">
                <Link href="/orders">
                  <Button>View my orders</Button>
                </Link>
              </div>
            </Card>
          ) : (
            <Card title={`Pay ${formatNaira(amount)}${currency !== 'NGN' ? ` ${currency}` : ''}`} subtitle="Paid to your vendor's escrow — same rails as web checkout">
              <p className="text-sm text-gray-600">
                This payment completes the order(s) created in the {channelLabel} chat. Only the WMPC account
                linked to your {channelLabel} identity can pay it.
              </p>
              {error && (
                <p className="mt-3 text-xs text-red-600 bg-red-50 border border-red-100 rounded-lg px-3 py-2">{error}</p>
              )}
              <div className="mt-5 flex flex-col gap-3">
                <Button size="lg" onClick={payWithWallet} isLoading={busy} disabled={busy}>
                  Pay {formatNaira(amount)} with wallet
                </Button>
                <p className="text-xs text-gray-400">
                  Card payments follow the standard provider flow — your {channelLabel} payment link stays valid for
                  15 minutes.
                </p>
              </div>
            </Card>
          )}
        </div>
      </DashboardLayout>
    </ProtectedRoute>
  );
}
