'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';

// ============================================================
// Public gift card verification (/gift-cards/verify/[reference]).
//
// The QR on every card opens this page. It is intentionally public so a
// merchant can confirm a card is genuine — and intentionally minimal: status,
// face value, currency and region only. No balance, no code, no PIN, no owner.
// ============================================================

const API = (process.env.NEXT_PUBLIC_API_URL || '/api/v1').replace(/\/$/, '');

type Verification = {
  serial: string | null;
  masked_serial: string | null;
  status: string;
  raw_status: string;
  redeemable: boolean;
  currency: string;
  face_value: number;
  formatted_value: string;
  region_code: string;
  region_name: string;
  restriction_note: string;
  issued_at: string | null;
  expires_at: string | null;
  issuer: string;
};

export default function GiftCardVerify({ reference }: { reference: string }) {
  const [result, setResult] = useState<Verification | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch(`${API}/gift-cards/store/verify/${encodeURIComponent(reference)}`);
        const body = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(body?.error?.message ?? 'This gift card could not be verified');
        setResult(body.data as Verification);
      } catch (e) {
        setError((e as Error).message);
      } finally {
        setLoading(false);
      }
    })();
  }, [reference]);

  return (
    <main className="min-h-[70vh] bg-slate-50">
      <div className="mx-auto max-w-2xl px-4 py-12 sm:px-6">
        <p className="text-[10px] font-black uppercase tracking-[0.22em] text-amber-700">WMPC Gift Card verification</p>
        <h1 className="mt-2 text-2xl font-black text-slate-900 sm:text-3xl">Is this card genuine?</h1>
        <p className="mt-2 text-xs text-slate-600">
          This page confirms the status of a WMPC Gift Card from the serial or the QR reference printed on it. It never shows
          the card code, the PIN or the remaining balance — those belong to the card holder.
        </p>

        <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          {loading && <p className="animate-pulse text-xs text-slate-500">Checking the card…</p>}
          {error && (
            <div className="rounded-xl bg-rose-50 p-4">
              <p className="text-sm font-extrabold text-rose-950">Not verified</p>
              <p className="mt-1 text-[11px] text-rose-800">{error}</p>
              <p className="mt-2 text-[10px] text-rose-700">If you were handed this card, do not accept it until it verifies here.</p>
            </div>
          )}
          {result && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-500">Serial</p>
                  <p className="font-mono text-sm font-bold text-slate-900">{result.serial ?? result.masked_serial}</p>
                </div>
                <span className={`rounded-full px-3 py-1.5 text-[10px] font-black ${result.redeemable ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-700'}`}>
                  {result.status.replace(/_/g, ' ')}
                </span>
              </div>
              <dl className="mt-4 grid gap-2 text-[11px] sm:grid-cols-2">
                {[
                  ['Face value', `${result.formatted_value} ${result.currency}`],
                  ['Issuer', result.issuer],
                  ['Region', `${result.region_name} (${result.region_code})`],
                  ['Expiry', result.expires_at ? new Date(result.expires_at).toLocaleDateString() : 'No expiry'],
                ].map(([k, v]) => (
                  <div key={k} className="rounded-xl bg-slate-50 p-3">
                    <dt className="font-semibold text-slate-500">{k}</dt>
                    <dd className="mt-0.5 font-bold text-slate-900">{v}</dd>
                  </div>
                ))}
              </dl>
              <p className="mt-4 rounded-xl bg-slate-50 p-3 text-[10px] leading-4 text-slate-600">{result.restriction_note}</p>
              <div className="mt-4 flex flex-wrap gap-2">
                <Link href="/gift-cards" className="rounded-lg bg-slate-950 px-4 py-2 text-[11px] font-bold text-white">WMPC Gift Cards</Link>
                <Link href="/login?next=/gift-cards" className="rounded-lg border border-slate-300 px-4 py-2 text-[11px] font-bold text-slate-800">Sign in to see my card</Link>
              </div>
            </>
          )}
        </div>
      </div>
    </main>
  );
}
