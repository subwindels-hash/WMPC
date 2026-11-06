'use client';

import { useEffect, useState } from 'react';
import api from '@/lib/api';
import toast from 'react-hot-toast';

// ============================================================
// WMPC Gift Card → WMPC Wallet settlement (owner redemption)
// Lists the authenticated user's own gift cards with balances and
// lets the owner convert the FULL available balance into their
// WMPC Wallet — atomic, ledger-based, double-spend-proof.
// WMPC-native: Gift Card → WMPC Wallet. No Apple/Google involved.
// ============================================================

interface MyCard {
  id: number;
  code: string;
  amount: number;
  balance: number;
  currency: string;
  status: string;
  expires_at: string | null;
  redeemed_at: string | null;
  wallet_settlement: { reference: string; amount: number; created_at: string } | null;
}
interface CardInfo {
  card_number: string;
  code?: string;
  amount: number;
  balance: number;
  redeemed_amount: number;
  currency: string;
  status: string;
  raw_status: string;
  issued_at: string;
  expires_at: string | null;
  qr_payload: string;
  policy: {
    issuer_name: string;
    support_url: string;
    support_text: string;
    security_warning: string;
    terms: Record<string, string>;
    redemption_instructions: string[];
    external_merchant_instructions: string;
  };
}
interface CardTransaction {
  id: number;
  amount: number;
  balance_after: number;
  status: string;
  created_at: string;
}
interface LifecycleEvent { id: number; event: string; created_at: string; }
interface CardHistory {
  redemptions: CardTransaction[];
  wallet_settlements: Array<{ id: number; reference: string; amount: number; status: string; created_at: string }>;
  lifecycle_events: LifecycleEvent[];
}

function fmt(n: number) {
  return new Intl.NumberFormat(undefined, { style: 'currency', currency: 'NGN' }).format(n);
}

function cryptoKey(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes).map((b) => b.toString(16).padStart(2, '0')).join('');
}

export default function GiftCardWalletRedemptionPanel() {
  const [cards, setCards] = useState<MyCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [confirming, setConfirming] = useState<MyCard | null>(null);
  const [processing, setProcessing] = useState(false);
  const [result, setResult] = useState<{ reference: string; amount: number } | null>(null);
  const [detail, setDetail] = useState<{ info: CardInfo; history: CardHistory } | null>(null);
  const [qrOpen, setQrOpen] = useState<MyCard | null>(null);
  const [barcodeOpen, setBarcodeOpen] = useState<MyCard | null>(null);
  const [revealedCode, setRevealedCode] = useState<string | null>(null);
  const [pinCard, setPinCard] = useState<MyCard | null>(null);
  const [pinForm, setPinForm] = useState<{ oldPin: string; newPin: string; mode: 'set' | 'change' }>({ oldPin: '', newPin: '', mode: 'set' });
  const [reloadCard, setReloadCard] = useState<MyCard | null>(null);
  const [reloadAmount, setReloadAmount] = useState('');
  const [reloading, setReloading] = useState(false);
  const [confirmPin, setConfirmPin] = useState('');

  async function load() {
    setLoading(true);
    try {
      const res = await api.get('/gift-cards/mine');
      setCards(res.data?.data ?? []);
    } catch {
      setCards([]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, []);

  async function openDetail(c: MyCard) {
    try {
      const [infoRes, txRes] = await Promise.all([
        api.get(`/gift-cards/cards/${c.id}/info`),
        api.get(`/gift-cards/cards/${c.id}/transactions`),
      ]);
      setDetail({ info: infoRes.data?.data, history: txRes.data?.data });
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || 'Failed to load card details');
    }
  }

  async function revealCode(c: MyCard) {
    try {
      const res = await api.get(`/gift-cards/cards/${c.id}/info`);
      setRevealedCode(res.data?.data?.code ?? null);
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || 'Failed to reveal code');
    }
  }

  async function savePin() {
    if (!pinCard) return;
    if (!/^\d{4,6}$/.test(pinForm.newPin)) { toast.error('PIN must be 4–6 digits'); return; }
    try {
      if (pinForm.mode === 'set') {
        await api.post(`/gift-cards/cards/${pinCard.id}/pin`, { pin: pinForm.newPin });
      } else {
        await api.post(`/gift-cards/cards/${pinCard.id}/pin/change`, { old_pin: pinForm.oldPin, new_pin: pinForm.newPin });
      }
      toast.success(pinForm.mode === 'set' ? 'PIN set' : 'PIN changed');
      setPinCard(null);
      setPinForm({ oldPin: '', newPin: '', mode: 'set' });
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || 'PIN operation failed');
    }
  }

  async function confirmReload() {
    if (!reloadCard) return;
    const amount = Number(reloadAmount);
    if (!Number.isFinite(amount) || amount <= 0) { toast.error('Enter a valid reload amount'); return; }
    setReloading(true);
    try {
      await api.post(`/gift-cards/cards/${reloadCard.id}/reload`, {
        amount, funding_source: 'USER_WALLET', idempotency_key: cryptoKey(),
      });
      toast.success('Gift card reloaded from your WMPC Wallet');
      setReloadCard(null);
      setReloadAmount('');
      load();
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || 'Reload failed');
    } finally {
      setReloading(false);
    }
  }

  async function confirmRedeem() {
    if (!confirming) return;
    setProcessing(true);
    try {
      const res = await api.post(`/gift-cards/cards/${confirming.id}/redeem-to-wallet`, { idempotency_key: cryptoKey(), pin: confirmPin || undefined });
      const data = res.data?.data;
      setResult({ reference: data?.reference, amount: Number(data?.amount) });
      setConfirming(null);
      setConfirmPin('');
      toast.success('Gift card redeemed to your WMPC Wallet');
      load();
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || err?.response?.data?.message || 'Redemption failed');
    } finally {
      setProcessing(false);
    }
  }

  const redeemable = cards.filter((c) => c.status === 'ACTIVE' && c.balance > 0 && !c.wallet_settlement);

  return (
    <div className="border rounded-lg p-5 space-y-4 bg-white dark:bg-gray-900">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold">My WMPC Gift Cards</h2>
          <p className="text-xs text-gray-500">Redeem a card&apos;s full available balance into your WMPC Wallet — atomic, ledger-based, spendable later.</p>
        </div>
        <button onClick={load} className="rounded border border-gray-200 px-3 py-1 text-xs hover:bg-gray-50">Refresh</button>
      </div>

      {loading ? (
        <p className="text-sm text-gray-400">Loading your gift cards…</p>
      ) : cards.length === 0 ? (
        <p className="text-sm text-gray-400">You don&apos;t own any WMPC Gift Cards yet.</p>
      ) : (
        <div className="space-y-2">
          {cards.slice(0, 25).map((c) => (
            <div key={c.id} className="flex items-center justify-between rounded border border-gray-100 px-3 py-2">
              <div>
                <p className="font-mono text-xs">
                  {c.code}
                  <span className="ml-2 rounded bg-gray-100 px-1 py-0.5 text-[10px] text-gray-500">Issued: {c.expires_at ? 'yes' : '—'}</span>
                </p>
                <p className="text-xs text-gray-500">
                  Balance <b>{fmt(c.balance)}</b> of {fmt(c.amount)} · {c.currency}
                  {c.expires_at ? ` · Expires ${new Date(c.expires_at).toLocaleDateString()}` : ' · No expiration (special policy)'}
                </p>
                {c.wallet_settlement && (
                  <p className="text-xs text-green-700">Redeemed to WMPC Wallet — {fmt(Number(c.wallet_settlement.amount))} · {c.wallet_settlement.reference}</p>
                )}
              </div>
              <div className="flex items-center gap-2">
                <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${c.status === 'REDEEMED' ? 'bg-blue-100 text-blue-800' : c.status === 'ACTIVE' ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-700'}`}>
                  {c.status === 'REDEEMED' ? 'Redeemed' : c.status}
                </span>
                <button onClick={() => openDetail(c)} className="rounded border border-gray-200 px-2 py-1 text-xs hover:bg-gray-50">Details</button>
                <button onClick={() => setQrOpen(c)} className="rounded border border-gray-200 px-2 py-1 text-xs hover:bg-gray-50">QR</button>
                <button onClick={() => setBarcodeOpen(c)} className="rounded border border-gray-200 px-2 py-1 text-xs hover:bg-gray-50">Barcode</button>
                <button onClick={() => { setPinCard(c); setPinForm({ oldPin: '', newPin: '', mode: 'set' }); }} className="rounded border border-gray-200 px-2 py-1 text-xs hover:bg-gray-50">PIN</button>
                {c.status === 'ACTIVE' && (
                  <button onClick={() => { setReloadCard(c); setReloadAmount(''); }} className="rounded border border-gray-200 px-2 py-1 text-xs hover:bg-gray-50">Reload</button>
                )}
                <button onClick={() => revealCode(c)} className="rounded border border-gray-200 px-2 py-1 text-xs hover:bg-gray-50">Code</button>
                {c.status === 'ACTIVE' && c.balance > 0 && (
                  <button
                    onClick={() => { setConfirming(c); setConfirmPin(''); }}
                    className="rounded bg-black px-3 py-1.5 text-xs text-white hover:bg-gray-800"
                  >
                    Redeem to WMPC Wallet
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {redeemable.length === 0 && cards.length > 0 && (
        <p className="text-xs text-gray-400">No cards with an available balance to redeem right now.</p>
      )}

      {/* Confirmation modal (§15) */}
      {confirming && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-lg bg-white p-6 shadow-xl dark:bg-gray-900">
            <h3 className="text-lg font-semibold">Redeem WMPC Gift Card</h3>
            <div className="mt-4 space-y-2 text-sm">
              <div className="flex justify-between"><span>Gift Card Balance</span><b>{fmt(confirming.balance)}</b></div>
              <div className="flex justify-between"><span>Amount to Wallet</span><b>{fmt(confirming.balance)}</b></div>
              <div className="flex justify-between"><span>Destination</span><b>My WMPC Wallet</b></div>
            </div>
            <p className="mt-3 text-xs text-gray-500">After redemption the gift card is marked Redeemed and can no longer be used. The wallet funds remain available for future eligible payments.</p>
            <label className="mt-3 block text-xs font-medium text-gray-600" htmlFor="wallet-redeem-pin">PIN (if required)</label>
            <input id="wallet-redeem-pin" type="password" inputMode="numeric" autoComplete="off" value={confirmPin} onChange={(e) => setConfirmPin(e.target.value)} className="mt-1 w-full rounded border border-gray-200 px-2 py-1.5 text-sm" />
            <div className="mt-5 flex justify-end gap-2">
              <button onClick={() => { setConfirming(null); setConfirmPin(''); }} disabled={processing} className="rounded border border-gray-200 px-4 py-2 text-sm">Cancel</button>
              <button onClick={confirmRedeem} disabled={processing} className="rounded bg-black px-4 py-2 text-sm text-white hover:bg-gray-800 disabled:opacity-50">
                {processing ? 'Processing…' : 'Confirm Redemption'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Card details modal (§25 digital card) */}
      {detail && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-lg rounded-lg bg-white p-6 shadow-xl dark:bg-gray-900">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-lg font-semibold">WMPC Gift Card</h3>
                <p className="font-mono text-xs text-gray-500">Card ID: {detail.info.card_number}</p>
              </div>
              <button onClick={() => setDetail(null)} className="rounded border border-gray-200 px-2 py-1 text-xs">Close</button>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
              <div><p className="text-xs text-gray-500">Value</p><b>{fmt(detail.info.amount)}</b></div>
              <div><p className="text-xs text-gray-500">Remaining Balance</p><b>{fmt(detail.info.balance)}</b></div>
              <div><p className="text-xs text-gray-500">Amount Redeemed</p><b>{fmt(detail.info.redeemed_amount)}</b></div>
              <div><p className="text-xs text-gray-500">Status</p><b>{detail.info.status}</b></div>
              <div><p className="text-xs text-gray-500">Issued</p><b>{new Date(detail.info.issued_at).toLocaleDateString()}</b></div>
              <div><p className="text-xs text-gray-500">Expires</p><b>{detail.info.expires_at ? new Date(detail.info.expires_at).toLocaleDateString() : 'No expiration (special policy)'}</b></div>
            </div>
            {revealedCode && (
              <div className="mt-4 rounded border border-amber-200 bg-amber-50 p-3">
                <p className="text-xs font-semibold text-amber-800">Redemption Code (keep private)</p>
                <p className="font-mono text-sm">{revealedCode}</p>
              </div>
            )}
            <div className="mt-4 max-h-40 overflow-auto rounded border border-gray-100 p-2">
              <p className="text-xs font-semibold">Transaction History</p>
              {detail.history.redemptions.length === 0 && detail.history.wallet_settlements.length === 0 && detail.history.lifecycle_events.length === 0 && (
                <p className="text-xs text-gray-400">No transactions yet</p>
              )}
              {detail.history.wallet_settlements.map((w) => (
                <p key={`w-${w.id}`} className="text-xs">↪ Wallet settlement {w.reference} · +{fmt(Number(w.amount))} · {w.status}</p>
              ))}
              {detail.history.redemptions.map((r) => (
                <p key={`r-${r.id}`} className="text-xs">Redemption −{fmt(Number(r.amount))} → balance {fmt(Number(r.balance_after))} · {r.status}</p>
              ))}
              {detail.history.lifecycle_events.slice(0, 8).map((e) => (
                <p key={`e-${e.id}`} className="text-xs text-gray-500">{e.event} · {new Date(e.created_at).toLocaleString()}</p>
              ))}
            </div>
            <div className="mt-4 rounded border border-gray-100 p-3 text-[11px] text-gray-500">
              <p>{detail.info.policy.security_warning}</p>
              <p className="mt-2">{detail.info.policy.terms.eligible_purchases}</p>
              <p>{detail.info.policy.terms.cannot_redeem_for_cash}</p>
              <p className="mt-2">{detail.info.policy.support_text} · {detail.info.policy.support_url}</p>
            </div>
          </div>
        </div>
      )}

      {/* Barcode modal */}
      {barcodeOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-sm rounded-lg bg-white p-6 text-center shadow-xl dark:bg-gray-900">
            <h3 className="text-lg font-semibold">Scan at checkout (Code128)</h3>
            {/* The barcode encodes the public serial — never the secret. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {/* Intrinsic-size barcode from a dynamic PNG endpoint: raw img
                (next/image fill needs a sized parent; QR/barcode must keep
                exact rendered dimensions for scanner reliability). */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`${(process.env.NEXT_PUBLIC_API_URL ?? '').replace(/\/api\/v1$/, '')}/api/v1/gift-cards/cards/${barcodeOpen.id}/barcode.png`} alt="WMPC Gift Card barcode" className="mx-auto mt-3 h-20" />
            <p className="mt-2 font-mono text-xs text-gray-400">{barcodeOpen.code}</p>
            <button onClick={() => setBarcodeOpen(null)} className="mt-4 rounded bg-black px-4 py-2 text-sm text-white">Close</button>
          </div>
        </div>
      )}

      {/* PIN modal */}
      {pinCard && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-sm rounded-lg bg-white p-6 shadow-xl dark:bg-gray-900">
            <h3 className="text-lg font-semibold">{pinForm.mode === 'set' ? 'Set card PIN' : 'Change card PIN'}</h3>
            <p className="mt-1 text-xs text-gray-500">A 4–6 digit activation PIN is required at redemption once set. It is stored only as a hash.</p>
            <div className="mt-4 space-y-2">
              <div className="flex items-center gap-2">
                <label htmlFor="mode" className="text-xs text-gray-500">Mode</label>
                <select id="mode" value={pinForm.mode} onChange={(e) => setPinForm({ ...pinForm, mode: e.target.value as 'set' | 'change' })} className="rounded border border-gray-200 px-2 py-1 text-sm">
                  <option value="set">Set new PIN</option>
                  <option value="change">Change PIN (verify current)</option>
                </select>
              </div>
              {pinForm.mode === 'change' && (
                <input type="password" placeholder="Current PIN" value={pinForm.oldPin} onChange={(e) => setPinForm({ ...pinForm, oldPin: e.target.value })} className="w-full rounded border border-gray-200 px-2 py-1.5 text-sm" />
              )}
              <input type="password" placeholder={pinForm.mode === 'set' ? 'New PIN (4–6 digits)' : 'New PIN'} value={pinForm.newPin} onChange={(e) => setPinForm({ ...pinForm, newPin: e.target.value })} className="w-full rounded border border-gray-200 px-2 py-1.5 text-sm" />
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button onClick={() => setPinCard(null)} className="rounded border border-gray-200 px-4 py-2 text-sm">Cancel</button>
              <button onClick={savePin} className="rounded bg-black px-4 py-2 text-sm text-white">{pinForm.mode === 'set' ? 'Set PIN' : 'Change PIN'}</button>
            </div>
          </div>
        </div>
      )}

      {/* Reload modal */}
      {reloadCard && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-sm rounded-lg bg-white p-6 shadow-xl dark:bg-gray-900">
            <h3 className="text-lg font-semibold">Reload gift card</h3>
            <p className="mt-1 text-xs text-gray-500">Funded from your WMPC Wallet — the balance is immediately usable and the reload is recorded on both ledgers.</p>
            <input type="number" placeholder="Amount (NGN)" value={reloadAmount} onChange={(e) => setReloadAmount(e.target.value)} className="mt-4 w-full rounded border border-gray-200 px-2 py-1.5 text-sm" />
            <div className="mt-5 flex justify-end gap-2">
              <button onClick={() => setReloadCard(null)} disabled={reloading} className="rounded border border-gray-200 px-4 py-2 text-sm">Cancel</button>
              <button onClick={confirmReload} disabled={reloading} className="rounded bg-black px-4 py-2 text-sm text-white disabled:opacity-50">{reloading ? 'Reloading…' : 'Reload'}</button>
            </div>
          </div>
        </div>
      )}

      {/* QR modal */}
      {qrOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-sm rounded-lg bg-white p-6 text-center shadow-xl dark:bg-gray-900">
            <h3 className="text-lg font-semibold">Scan with the WMPC app</h3>
            {/* The QR encodes a secure reference, never the redemption secret. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`${(process.env.NEXT_PUBLIC_API_URL ?? '').replace(/\/api\/v1$/, '')}/api/v1/gift-cards/cards/${qrOpen.id}/qr.png`} alt="WMPC Gift Card QR" className="mx-auto mt-3 h-56 w-56" />
            <p className="mt-2 font-mono text-xs text-gray-400">{qrOpen.code}</p>
            <button onClick={() => setQrOpen(null)} className="mt-4 rounded bg-black px-4 py-2 text-sm text-white">Close</button>
          </div>
        </div>
      )}

      {/* Success state */}
      {result && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-lg bg-white p-6 text-center shadow-xl dark:bg-gray-900">
            <p className="text-2xl">✅</p>
            <h3 className="mt-2 text-lg font-semibold">Gift Card Redeemed Successfully</h3>
            <p className="mt-2 text-sm text-gray-600 dark:text-gray-300">{fmt(result.amount)} has been added to your WMPC Wallet.</p>
            <p className="mt-1 font-mono text-xs text-gray-400">{result.reference}</p>
            <button onClick={() => setResult(null)} className="mt-4 rounded bg-black px-4 py-2 text-sm text-white">Done</button>
          </div>
        </div>
      )}
    </div>
  );
}
