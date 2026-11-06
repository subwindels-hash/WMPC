'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useDispatch } from 'react-redux';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';
import api from '@/lib/api';
import toast from 'react-hot-toast';
import { fetchTransactions, fetchWallet } from '@/store/walletSlice';

// ============================================================
// Wallet — redeem a WMPC Gift Card into this account's wallet.
//
// Two ways in:
//   1. Enter the redemption code (and PIN when the card has one). An unowned
//      bearer card is claimed onto this account, then the balance is credited.
//   2. Redeem an already-owned card from the list below.
//
// Money moves through the existing gift-card ledger DEBIT and wallet ledger
// CREDIT. This is WMPC-native — not third-party gift-card trading.
// ============================================================

type OwnedCard = {
  id: number;
  serial: string | null;
  amount: number;
  formatted_value?: string;
  balance: number;
  formatted_balance?: string;
  currency: string;
  status: string;
  raw_status: string;
  pin_required?: boolean;
};

function formatMoney(amount: number, currency = 'NGN') {
  try {
    return new Intl.NumberFormat(undefined, { style: 'currency', currency, maximumFractionDigits: 2 }).format(amount);
  } catch {
    return `${currency} ${amount.toFixed(2)}`;
  }
}

function cryptoKey(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export default function RedeemGiftCardToWallet() {
  const dispatch = useDispatch();
  const [code, setCode] = useState('');
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [cards, setCards] = useState<OwnedCard[]>([]);
  const [loadingCards, setLoadingCards] = useState(true);
  const [confirming, setConfirming] = useState<OwnedCard | null>(null);
  const [confirmPin, setConfirmPin] = useState('');
  const [result, setResult] = useState<{ amount: number; currency: string; reference: string } | null>(null);

  const loadCards = useCallback(async () => {
    setLoadingCards(true);
    try {
      const res = await api.get('/gift-cards/store/mine');
      const rows = res.data?.data;
      setCards(Array.isArray(rows) ? rows : []);
    } catch {
      setCards([]);
    } finally {
      setLoadingCards(false);
    }
  }, []);

  useEffect(() => {
    void loadCards();
  }, [loadCards]);

  function credited(data: { wallet_amount?: number; amount?: number; wallet_currency?: string; currency?: string; reference?: string } | undefined) {
    const amount = Number(data?.wallet_amount ?? data?.amount ?? 0);
    const currency = String(data?.wallet_currency ?? data?.currency ?? 'NGN');
    const reference = String(data?.reference ?? '');
    setResult({ amount, currency, reference });
    toast.success(`${formatMoney(amount, currency)} added to your WMPC Wallet`);
    void dispatch(fetchWallet() as any);
    void dispatch(fetchTransactions() as any);
    void loadCards();
  }

  async function redeemByCode(e: FormEvent) {
    e.preventDefault();
    const presented = code.trim();
    if (!presented) {
      toast.error('Enter your WMPC Gift Card code');
      return;
    }
    setBusy(true);
    try {
      const key = cryptoKey();
      const res = await api.post(
        '/wallet/redeem-gift-card',
        { code: presented, pin: pin.trim() || undefined, idempotency_key: key },
        { headers: { 'Idempotency-Key': key } },
      );
      credited(res.data?.data);
      setCode('');
      setPin('');
    } catch (err: unknown) {
      const message = (err as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message;
      toast.error(message || 'Could not redeem this gift card');
    } finally {
      setBusy(false);
    }
  }

  async function redeemOwned() {
    if (!confirming) return;
    setBusy(true);
    try {
      const key = cryptoKey();
      const res = await api.post(
        '/wallet/redeem-gift-card',
        { card_id: confirming.id, pin: confirmPin.trim() || undefined, idempotency_key: key },
        { headers: { 'Idempotency-Key': key } },
      );
      credited(res.data?.data);
      setConfirming(null);
      setConfirmPin('');
    } catch (err: unknown) {
      const message = (err as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message;
      toast.error(message || 'Could not redeem this gift card');
    } finally {
      setBusy(false);
    }
  }

  const redeemable = cards.filter((card) => card.raw_status === 'ACTIVE' && Number(card.balance) > 0);

  return (
    <Card
      title="Redeem WMPC Gift Card"
      subtitle="Add a WMPC Gift Card balance to this account wallet. The card cannot be spent again after it is fully redeemed."
    >
      <form onSubmit={redeemByCode} className="space-y-3">
        <Input
          id="wmpc-gift-card-code"
          label="Gift card code"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder="WMPC-XXXX-XXXX-XXXX"
          autoComplete="off"
          spellCheck={false}
        />
        <Input
          id="wmpc-gift-card-pin"
          label="PIN (if your card has one)"
          value={pin}
          onChange={(e) => setPin(e.target.value)}
          inputMode="numeric"
          autoComplete="off"
          type="password"
        />
        <div className="flex flex-wrap items-center gap-2">
          <Button type="submit" isLoading={busy} disabled={busy}>
            Redeem to wallet
          </Button>
          <Link href="/gift-cards" className="text-xs font-semibold text-primary-700 hover:underline">
            Buy a WMPC Gift Card
          </Link>
        </div>
      </form>

      <div className="mt-5 border-t border-neutral-200 pt-4">
        <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">Your WMPC Gift Cards</p>
        {loadingCards ? (
          <p className="mt-2 text-xs text-gray-400">Loading your cards…</p>
        ) : cards.length === 0 ? (
          <p className="mt-2 text-xs text-gray-500">
            No WMPC Gift Cards on this account yet. Enter a code above, or buy one from the gift card store.
          </p>
        ) : (
          <ul className="mt-2 space-y-2">
            {cards.slice(0, 8).map((card) => {
              const active = card.raw_status === 'ACTIVE' && Number(card.balance) > 0;
              return (
                <li key={card.id} className="flex items-center justify-between gap-2 rounded-lg border border-neutral-200 px-3 py-2">
                  <div className="min-w-0">
                    <p className="truncate font-mono text-xs text-gray-800">{card.serial ?? `Card ${card.id}`}</p>
                    <p className="text-[11px] text-gray-500">
                      {card.formatted_balance ?? formatMoney(Number(card.balance), card.currency)} available
                      {card.raw_status !== 'ACTIVE' ? ` · ${card.status}` : ''}
                    </p>
                  </div>
                  {active ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={() => { setConfirming(card); setConfirmPin(''); }}
                    >
                      Redeem
                    </Button>
                  ) : (
                    <span className="text-[10px] font-semibold uppercase tracking-wide text-gray-400">{card.status}</span>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        {cards.length > 0 && redeemable.length === 0 && (
          <p className="mt-2 text-[11px] text-gray-400">None of your cards currently have a redeemable balance.</p>
        )}
      </div>

      {confirming && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true" aria-labelledby="redeem-owned-title">
          <div className="w-full max-w-md rounded-lg bg-white p-6 shadow-xl">
            <h3 id="redeem-owned-title" className="text-lg font-semibold text-gray-900">Redeem to your WMPC Wallet</h3>
            <p className="mt-2 text-sm text-gray-600">
              {confirming.formatted_balance ?? formatMoney(Number(confirming.balance), confirming.currency)} will be added to this account wallet. The gift card cannot be used for checkout after a full redemption.
            </p>
            {confirming.pin_required && (
              <div className="mt-3">
                <Input
                  id="owned-card-pin"
                  label="Card PIN"
                  type="password"
                  inputMode="numeric"
                  value={confirmPin}
                  onChange={(e) => setConfirmPin(e.target.value)}
                  autoComplete="off"
                />
              </div>
            )}
            <div className="mt-5 flex justify-end gap-2">
              <Button type="button" variant="secondary" onClick={() => setConfirming(null)} disabled={busy}>Cancel</Button>
              <Button type="button" onClick={() => void redeemOwned()} isLoading={busy} disabled={busy}>
                Confirm redemption
              </Button>
            </div>
          </div>
        </div>
      )}

      {result && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true" aria-labelledby="redeem-success-title">
          <div className="w-full max-w-md rounded-lg bg-white p-6 text-center shadow-xl">
            <h3 id="redeem-success-title" className="text-lg font-semibold text-gray-900">Gift card redeemed</h3>
            <p className="mt-2 text-sm text-gray-600">
              {formatMoney(result.amount, result.currency)} has been added to your WMPC Wallet.
            </p>
            {result.reference && <p className="mt-1 font-mono text-xs text-gray-400">{result.reference}</p>}
            <Button type="button" className="mt-4" onClick={() => setResult(null)}>Done</Button>
          </div>
        </div>
      )}
    </Card>
  );
}
