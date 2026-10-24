'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import GiftCardVisual from './GiftCardVisual';
import { FALLBACK_THEMES, findTheme, formatValue, type StoreTheme } from './storeTheme';

// ============================================================
// My WMPC Gift Cards — balances, secure credential reveal and redemption.
//
// The reveal is a deliberate, authenticated action that hits the audited
// endpoint and is never cached. Codes are shown on demand and can be hidden
// again immediately; nothing sensitive is stored in the component state after
// the user hides it.
// ============================================================

const API = (process.env.NEXT_PUBLIC_API_URL || '/api/v1').replace(/\/$/, '');

type Card = {
  id: number;
  serial: string | null;
  amount: number;
  formatted_value: string;
  balance: number;
  formatted_balance: string;
  currency: string;
  status: string;
  raw_status: string;
  theme_key: string;
  theme: StoreTheme;
  region_code: string | null;
  recipient_name: string | null;
  issued_at: string | null;
  expires_at: string | null;
  order_id: number | null;
  detail_url: string;
  front_url: string;
  back_url: string;
  pin_required: boolean;
};

function token(): string | null {
  try { return localStorage.getItem('wmpc_access_token'); } catch { return null; }
}

async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  const t = token();
  const res = await fetch(`${API}/gift-cards/store${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...(t ? { Authorization: `Bearer ${t}` } : {}), ...(init.headers as Record<string, string> | undefined) },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(body?.error?.message ?? 'Request failed'), { code: body?.error?.code });
  return body.data as T;
}

export default function MyGiftCards({ signedIn, themes = FALLBACK_THEMES, onChanged }: { signedIn: boolean; themes?: StoreTheme[]; onChanged?: () => void }) {
  const [cards, setCards] = useState<Card[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reveal, setReveal] = useState<{ cardId: number; code: string; pin: string | null } | null>(null);
  const [busyCard, setBusyCard] = useState<number | null>(null);
  const [redeemFor, setRedeemFor] = useState<Card | null>(null);
  const [redeemAmount, setRedeemAmount] = useState('');
  const [redeemAll, setRedeemAll] = useState(true);
  const [redeemPin, setRedeemPin] = useState('');
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!token()) return;
    setLoading(true);
    try {
      setCards(await call<Card[]>('/mine'));
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const revealCard = async (card: Card) => {
    setBusyCard(card.id);
    setError(null);
    try {
      const data = await call<{ code: string; pin: string | null }>(`/cards/${card.id}/reveal`, { method: 'POST', body: JSON.stringify({}) });
      setReveal({ cardId: card.id, code: data.code, pin: data.pin });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusyCard(null);
    }
  };

  const copy = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setNotice('Copied — treat it like cash and paste it only at WMPC checkout.');
      setTimeout(() => setNotice(null), 4000);
    } catch {
      setNotice('Copy failed — select the code and copy it manually.');
    }
  };

  const submitRedeem = async () => {
    if (!redeemFor) return;
    setBusyCard(redeemFor.id);
    setError(null);
    try {
      const amount = redeemAll ? undefined : Number(redeemAmount);
      const data = await call<{ reference: string; wallet_amount: number; wallet_currency: string; balance_after: number; converted: boolean }>(
        `/cards/${redeemFor.id}/redeem-to-wallet`,
        {
          method: 'POST',
          headers: { 'Idempotency-Key': `web-redeem-${redeemFor.id}-${Date.now().toString(36)}` },
          body: JSON.stringify({ amount, pin: redeemPin || undefined }),
        },
      );
      setNotice(`Redeemed ${formatValue(data.wallet_amount, data.wallet_currency)} to your wallet (reference ${data.reference}). Remaining card balance ${formatValue(data.balance_after, redeemFor.currency)}.`);
      setRedeemFor(null);
      setRedeemAmount('');
      setRedeemPin('');
      await load();
      onChanged?.();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusyCard(null);
    }
  };

  if (!signedIn) {
    return (
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h3 className="text-sm font-extrabold text-slate-900">My WMPC Gift Cards</h3>
        <p className="mt-1 text-[11px] text-slate-600">Sign in to view your cards, reveal their codes securely and redeem balances.</p>
        <Link href="/login?next=/gift-cards" className="mt-3 inline-flex rounded-lg bg-slate-950 px-4 py-2 text-[11px] font-bold text-white">Sign in</Link>
      </section>
    );
  }

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h3 className="text-sm font-extrabold text-slate-900">My WMPC Gift Cards</h3>
          <p className="mt-1 text-[11px] text-slate-600">Balances are private to your account. Codes are revealed only here.</p>
        </div>
        <button type="button" onClick={() => void load()} className="rounded-lg border border-slate-300 px-3 py-1.5 text-[10px] font-bold text-slate-700 hover:bg-slate-50">
          {loading ? 'Refreshing…' : 'Refresh'}
        </button>
      </div>

      {notice && <p className="mt-3 rounded-lg bg-emerald-50 px-3 py-2 text-[11px] font-semibold text-emerald-800">{notice}</p>}
      {error && <p className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-[11px] font-semibold text-rose-800">{error}</p>}

      {cards.length === 0 && !loading && (
        <p className="mt-4 rounded-xl border border-dashed border-slate-300 p-6 text-center text-[11px] text-slate-500">
          You do not have a WMPC Gift Card yet. Buy one above — it appears here the moment payment is confirmed.
        </p>
      )}

      <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {cards.map((card) => {
          const theme = findTheme(themes, card.theme_key);
          const active = card.raw_status === 'ACTIVE';
          return (
            <article key={card.id} className="rounded-2xl border border-slate-200 p-3">
              <GiftCardVisual theme={theme} amount={card.amount} currency={card.currency} serial={card.serial} recipientName={card.recipient_name} status={card.status} />
              <div className="mt-3 space-y-1 text-[11px]">
                <div className="flex items-center justify-between">
                  <span className="font-extrabold text-slate-900">{card.formatted_balance}</span>
                  <span className={`rounded-full px-2 py-0.5 text-[9px] font-black ${active ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600'}`}>
                    {card.status.replace(/_/g, ' ')}
                  </span>
                </div>
                <p className="text-slate-600">of {card.formatted_value} · {card.currency}{card.region_code ? ` · ${card.region_code}` : ''}</p>
                <p className="text-[10px] text-slate-500">{card.expires_at ? `Expires ${new Date(card.expires_at).toLocaleDateString()}` : 'No expiry'}</p>
              </div>

              {reveal?.cardId === card.id ? (
                <div className="mt-3 rounded-xl bg-slate-950 p-3 text-white">
                  <p className="text-[9px] font-black uppercase tracking-[0.18em] text-slate-400">Gift card code</p>
                  <p className="mt-1 break-all font-mono text-[13px] font-bold tracking-[0.14em]">{reveal.code}</p>
                  <p className="mt-2 text-[9px] font-black uppercase tracking-[0.18em] text-slate-400">PIN</p>
                  <p className="mt-0.5 font-mono text-[13px] font-bold tracking-[0.3em]">{reveal.pin ?? 'Not required'}</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <button type="button" onClick={() => void copy(reveal.code)} className="rounded-lg bg-white px-2.5 py-1 text-[10px] font-bold text-slate-950">Copy code</button>
                    {reveal.pin && <button type="button" onClick={() => void copy(reveal.pin!)} className="rounded-lg bg-white/15 px-2.5 py-1 text-[10px] font-bold text-white">Copy PIN</button>}
                    <button type="button" onClick={() => setReveal(null)} className="rounded-lg bg-white/15 px-2.5 py-1 text-[10px] font-bold text-white">Hide</button>
                  </div>
                </div>
              ) : (
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => void revealCard(card)}
                    disabled={busyCard === card.id || card.raw_status === 'REVOKED' || card.raw_status === 'EXPIRED'}
                    className="rounded-lg bg-slate-950 px-3 py-1.5 text-[10px] font-bold text-white disabled:bg-slate-300 disabled:text-slate-600"
                  >
                    {busyCard === card.id ? 'Revealing…' : 'Reveal code'}
                  </button>
                  {active && (
                    <button type="button" onClick={() => { setRedeemFor(card); setRedeemAll(true); setRedeemAmount(String(card.balance)); }} className="rounded-lg border border-slate-300 px-3 py-1.5 text-[10px] font-bold text-slate-800">
                      Redeem to wallet
                    </button>
                  )}
                  <Link href={card.detail_url} className="rounded-lg border border-slate-300 px-3 py-1.5 text-[10px] font-bold text-slate-800">Details</Link>
                </div>
              )}
            </article>
          );
        })}
      </div>

      {redeemFor && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/80 p-4" role="dialog" aria-modal="true" aria-label="Redeem gift card to wallet">
          <div className="w-full max-w-md rounded-2xl bg-white p-5">
            <h4 className="text-sm font-extrabold text-slate-900">Redeem to your WMPC Wallet</h4>
            <p className="mt-1 text-[11px] text-slate-600">
              {redeemFor.formatted_balance} available on {redeemFor.serial}. Redeeming moves value to your wallet in {redeemFor.currency}; it cannot be undone.
            </p>
            <label className="mt-3 flex items-center gap-2 text-[11px] font-semibold text-slate-700">
              <input type="checkbox" checked={redeemAll} onChange={(e) => setRedeemAll(e.target.checked)} />
              Redeem the full balance
            </label>
            {!redeemAll && (
              <label className="mt-2 block text-[11px] font-bold text-slate-700">
                Amount ({redeemFor.currency})
                <input type="number" min="0" step="0.01" value={redeemAmount} onChange={(e) => setRedeemAmount(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
              </label>
            )}
            {redeemFor.pin_required && (
              <label className="mt-2 block text-[11px] font-bold text-slate-700">
                Card PIN
                <input inputMode="numeric" value={redeemPin} onChange={(e) => setRedeemPin(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs tracking-[0.3em]" />
              </label>
            )}
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" onClick={() => setRedeemFor(null)} className="rounded-lg border border-slate-300 px-3 py-2 text-[11px] font-bold text-slate-700">Cancel</button>
              <button type="button" onClick={() => void submitRedeem()} disabled={busyCard === redeemFor.id} className="rounded-lg bg-slate-950 px-3 py-2 text-[11px] font-bold text-white disabled:bg-slate-300">
                {busyCard === redeemFor.id ? 'Redeeming…' : 'Confirm redemption'}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
