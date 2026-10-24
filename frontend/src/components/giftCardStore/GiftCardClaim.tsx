'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';

// ============================================================
// Gift recipient claim (/gift-cards/claim?token=…).
//
// The emailed claim link carries a one-time, non-guessable token. Claiming
// moves ownership of the card to the signed-in recipient account; the card
// details (never the credentials) are shown afterwards and the full code is
// available only from the secure card view.
// ============================================================

const API = (process.env.NEXT_PUBLIC_API_URL || '/api/v1').replace(/\/$/, '');

export default function GiftCardClaim() {
  const [token, setToken] = useState('');
  const [signedIn, setSignedIn] = useState(false);
  const [status, setStatus] = useState<'idle' | 'busy' | 'done'>('idle');
  const [error, setError] = useState<string | null>(null);
  const [card, setCard] = useState<{ card_id: number; serial: string | null; value: { formatted: string; currency: string }; theme: { name: string } } | null>(null);

  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      setToken(params.get('token') ?? '');
      setSignedIn(Boolean(localStorage.getItem('wmpc_access_token')));
    } catch { /* storage may be unavailable */ }
  }, []);

  const claim = async () => {
    setStatus('busy');
    setError(null);
    try {
      const access = localStorage.getItem('wmpc_access_token');
      const res = await fetch(`${API}/gift-cards/store/claim`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(access ? { Authorization: `Bearer ${access}` } : {}) },
        body: JSON.stringify({ token }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body?.error?.message ?? 'This claim link could not be used');
      setCard(body.data);
      setStatus('done');
    } catch (e) {
      setError((e as Error).message);
      setStatus('idle');
    }
  };

  return (
    <main className="min-h-[70vh] bg-slate-50">
      <div className="mx-auto max-w-xl px-4 py-14 sm:px-6">
        <p className="text-[10px] font-black uppercase tracking-[0.22em] text-amber-700">WMPC Gift Card</p>
        <h1 className="mt-2 text-2xl font-black text-slate-900 sm:text-3xl">Claim your gift</h1>
        <p className="mt-2 text-xs text-slate-600">
          This one-time link moves the gift card into your WMPC account so you can spend it and reveal its code securely.
        </p>

        <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          {!token && <p className="text-xs text-slate-600">This link is missing its claim token. Open the link from your gift email again, or ask the sender to resend it.</p>}
          {token && !signedIn && (
            <>
              <p className="text-xs text-slate-700">Sign in (or create a free WMPC account) with the email address this gift was sent to, then return to this page.</p>
              <Link href={`/login?next=${encodeURIComponent(`/gift-cards/claim?token=${token}`)}`} className="mt-4 inline-flex rounded-lg bg-slate-950 px-4 py-2 text-[11px] font-bold text-white">
                Sign in to claim
              </Link>
            </>
          )}
          {token && signedIn && status !== 'done' && (
            <>
              <p className="text-xs text-slate-700">Ready to claim. The card will be added to this account immediately.</p>
              {error && <p className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-[11px] font-semibold text-rose-800">{error}</p>}
              <button type="button" onClick={() => void claim()} disabled={status === 'busy'} className="mt-4 rounded-lg bg-slate-950 px-4 py-2 text-[11px] font-bold text-white disabled:bg-slate-300">
                {status === 'busy' ? 'Claiming…' : 'Claim this gift card'}
              </button>
            </>
          )}
          {status === 'done' && card && (
            <>
              <p className="text-sm font-extrabold text-emerald-800">Gift claimed</p>
              <p className="mt-1 text-xs text-slate-700">{card.value.formatted} {card.value.currency} · {card.theme.name} · {card.serial}</p>
              <Link href={`/gift-cards/card/${card.serial}?id=${card.card_id}`} className="mt-4 inline-flex rounded-lg bg-slate-950 px-4 py-2 text-[11px] font-bold text-white">
                Open my gift card
              </Link>
            </>
          )}
        </div>
      </div>
    </main>
  );
}
