'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import GiftCardVisual from './GiftCardVisual';
import { FALLBACK_THEMES, findTheme, formatValue, type StoreTheme } from './storeTheme';

// ============================================================
// Secure card view (/gift-cards/card/[serial]) — the authenticated home of one
// purchased card: artwork, balance, serial, order reference, QR, instructions,
// region restrictions and the ONLY credential reveal surface.
//
// The full code/PIN is fetched on demand (POST …/reveal), never prefetched,
// never cached by the browser and never put in the URL.
// ============================================================

const API = (process.env.NEXT_PUBLIC_API_URL || '/api/v1').replace(/\/$/, '');

type Package = {
  card_id: number;
  serial: string | null;
  status: string;
  raw_status: string;
  product_name: string;
  issuer: string;
  theme: { key: string; name: string; description: string };
  value: { amount: number; currency: string; formatted: string };
  balance: { amount: number; formatted: string };
  issued_at: string | null;
  expires_at: string | null;
  expiry_label: string;
  region: { code: string; name: string; restriction_note: string | null };
  order: { id: number | null; order_number: string | null; paid_at: string | null };
  front_image_url: string;
  back_image_url: string;
  qr: { payload: string | null; image_url: string };
  barcode: { payload: string; image_url: string };
  redemption_instructions: string[];
  support_url: string;
  credentials: { reveal_required: boolean; endpoint: string; pin_required: boolean };
  gift: { recipient_name: string | null; recipient_email: string | null; sender_name: string | null; message: string | null };
  claimable: boolean;
};

function authHeaders(): Record<string, string> {
  try {
    const t = localStorage.getItem('wmpc_access_token');
    return t ? { Authorization: `Bearer ${t}` } : {};
  } catch { return {}; }
}

function AuthedImage({ src, alt, className }: { src: string; alt: string; className?: string }) {
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let objectUrl: string | null = null;
    let active = true;
    (async () => {
      try {
        const res = await fetch(`${API}${src.replace(/^\/api\/v1/, '')}`, { headers: authHeaders() });
        if (!res.ok) throw new Error('image');
        objectUrl = URL.createObjectURL(await res.blob());
        if (active) setUrl(objectUrl);
      } catch { if (active) setFailed(true); }
    })();
    return () => { active = false; if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [src]);
  if (failed) return <div className={`grid place-items-center rounded-xl border border-dashed border-slate-300 bg-slate-50 text-[11px] text-slate-500 ${className ?? ''}`}>Artwork unavailable</div>;
  if (!url) return <div className={`animate-pulse rounded-xl bg-slate-200/70 ${className ?? ''}`} />;
  // Fetched blob artwork with caller-provided intrinsic sizing: raw img.
  // eslint-disable-next-line @next/next/no-img-element -- blob-backed intrinsic artwork
  return <img src={url} alt={alt} className={className} />;
}

export default function GiftCardDetail({ cardId }: { cardId: number }) {
  const [pkg, setPkg] = useState<Package | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [cred, setCred] = useState<{ code: string; pin: string | null } | null>(null);
  const [revealing, setRevealing] = useState(false);
  const [themes, setThemes] = useState<StoreTheme[]>(FALLBACK_THEMES);

  const load = useCallback(async () => {
    if (!Number.isFinite(cardId) || cardId <= 0) { setError('This gift card link is not valid.'); setLoading(false); return; }
    try {
      const [pkgRes, catRes] = await Promise.all([
        fetch(`${API}/gift-cards/store/cards/${cardId}`, { headers: authHeaders() }),
        fetch(`${API}/gift-cards/store/themes`),
      ]);
      const pkgBody = await pkgRes.json().catch(() => ({}));
      if (!pkgRes.ok) throw Object.assign(new Error(pkgBody?.error?.message ?? 'Gift card not found'), { code: pkgBody?.error?.code });
      setPkg(pkgBody.data as Package);
      const catBody = await catRes.json().catch(() => ({}));
      if (catBody?.data?.themes) setThemes(catBody.data.themes);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [cardId]);

  useEffect(() => { void load(); }, [load]);

  const reveal = async () => {
    setRevealing(true);
    setError(null);
    try {
      const res = await fetch(`${API}/gift-cards/store/cards/${cardId}/reveal`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...authHeaders() }, body: JSON.stringify({}) });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body?.error?.message ?? 'Could not reveal the credentials');
      setCred({ code: body.data.code, pin: body.data.pin });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setRevealing(false);
    }
  };

  if (loading) {
    return <div className="mx-auto max-w-5xl animate-pulse space-y-4 p-6"><div className="h-8 w-56 rounded bg-slate-200" /><div className="h-64 rounded-2xl bg-slate-200" /></div>;
  }

  if (error && !pkg) {
    return (
      <div className="mx-auto max-w-2xl p-6">
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6">
          <h1 className="text-base font-extrabold text-rose-950">Gift card unavailable</h1>
          <p className="mt-1 text-xs text-rose-800">{error}</p>
          <div className="mt-4 flex gap-2">
            <Link href="/gift-cards" className="rounded-lg bg-rose-900 px-4 py-2 text-[11px] font-bold text-white">Gift card store</Link>
            <Link href="/login?next=/gift-cards" className="rounded-lg border border-rose-300 px-4 py-2 text-[11px] font-bold text-rose-900">Sign in</Link>
          </div>
        </div>
      </div>
    );
  }

  if (!pkg) return null;
  const theme = findTheme(themes, pkg.theme.key);
  const redeeming = pkg.raw_status === 'ACTIVE';

  return (
    <main className="bg-slate-50">
      <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8">
        <nav className="mb-4 flex flex-wrap items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500" aria-label="Breadcrumb">
          <Link href="/gift-cards" className="hover:underline">Gift cards</Link>
          <span aria-hidden="true">/</span>
          <span className="text-slate-900">{pkg.serial ?? 'Card'}</span>
        </nav>

        <header className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-[10px] font-black uppercase tracking-[0.22em] text-amber-700">{pkg.theme.name}</p>
            <h1 className="mt-1 text-2xl font-black text-slate-900 sm:text-3xl">{pkg.value.formatted} WMPC Gift Card</h1>
            <p className="mt-1 text-xs text-slate-600">
              {pkg.value.currency} · {pkg.region.name} · {pkg.expiry_label}
            </p>
          </div>
          <span className={`rounded-full px-3 py-1.5 text-[10px] font-black ${redeeming ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-700'}`}>
            {pkg.status.replace(/_/g, ' ')}
          </span>
        </header>

        {error && <p className="mt-4 rounded-lg bg-rose-50 px-3 py-2 text-[11px] font-semibold text-rose-800">{error}</p>}

        <div className="mt-5 grid gap-5 lg:grid-cols-[1.15fr_1fr]">
          <section className="space-y-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <GiftCardVisual theme={theme} amount={pkg.value.amount} currency={pkg.value.currency} serial={pkg.serial} recipientName={pkg.gift.recipient_name} message={pkg.gift.message} status={pkg.status} />
              <p className="mt-2 text-[10px] text-slate-500">Rendered face — codes are never printed here.</p>
            </div>
            <div className="grid gap-3">
              <figure className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
                <AuthedImage src={pkg.front_image_url} alt="Gift card front" className="w-full rounded-xl" />
                <figcaption className="mt-2 flex items-center justify-between text-[10px] font-semibold text-slate-500">
                  <span>Front artwork</span>
                  <a href={pkg.front_image_url} download={`${pkg.serial}-front.png`} onClick={(e) => { e.preventDefault(); void save(pkg.front_image_url, `${pkg.serial}-front.png`); }} className="font-bold text-slate-800 hover:underline">Download</a>
                </figcaption>
              </figure>
              <figure className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
                <AuthedImage src={pkg.back_image_url} alt="Gift card back" className="w-full rounded-xl" />
                <figcaption className="mt-2 flex items-center justify-between text-[10px] font-semibold text-slate-500">
                  <span>Back artwork · masked code and PIN</span>
                  <a href={pkg.back_image_url} download={`${pkg.serial}-back.png`} onClick={(e) => { e.preventDefault(); void save(pkg.back_image_url, `${pkg.serial}-back.png`); }} className="font-bold text-slate-800 hover:underline">Download</a>
                </figcaption>
              </figure>
            </div>
          </section>

          <section className="space-y-4">
            <div className="rounded-2xl border border-slate-900 bg-slate-950 p-5 text-white">
              <p className="text-[9px] font-black uppercase tracking-[0.2em] text-amber-300">Available balance</p>
              <p className="mt-1 text-3xl font-black">{pkg.balance.formatted}</p>
              <p className="mt-1 text-[10px] text-slate-400">of {pkg.value.formatted} · {pkg.value.currency}</p>

              {cred ? (
                <div className="mt-4 rounded-xl bg-white/10 p-3">
                  <p className="text-[9px] font-black uppercase tracking-[0.18em] text-slate-300">Gift card code</p>
                  <p className="mt-1 break-all font-mono text-sm font-bold tracking-[0.14em]">{cred.code}</p>
                  <p className="mt-2 text-[9px] font-black uppercase tracking-[0.18em] text-slate-300">PIN</p>
                  <p className="mt-0.5 font-mono text-sm font-bold tracking-[0.3em]">{cred.pin ?? 'Not required'}</p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button type="button" onClick={() => void navigator.clipboard?.writeText(cred.code)} className="rounded-lg bg-white px-3 py-1.5 text-[10px] font-bold text-slate-950">Copy code</button>
                    <button type="button" onClick={() => setCred(null)} className="rounded-lg bg-white/15 px-3 py-1.5 text-[10px] font-bold">Hide</button>
                  </div>
                  <p className="mt-2 text-[9px] leading-4 text-slate-300">Treat this code like cash. WMPC never asks for it in an unsolicited message.</p>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => void reveal()}
                  disabled={revealing || pkg.raw_status === 'REVOKED' || pkg.raw_status === 'EXPIRED'}
                  className="mt-4 w-full rounded-xl bg-white px-4 py-2.5 text-[11px] font-black uppercase tracking-[0.14em] text-slate-950 disabled:bg-slate-600 disabled:text-slate-300"
                >
                  {revealing ? 'Verifying…' : 'Reveal code & PIN'}
                </button>
              )}
              <p className="mt-2 text-[9px] text-slate-400">
                Revealing is authenticated and recorded in the card’s audit trail.
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="text-sm font-extrabold text-slate-900">Card information</h2>
              <dl className="mt-3 space-y-2 text-[11px]">
                {[
                  ['Gift card name', `${pkg.product_name} · ${pkg.theme.name}`],
                  ['Serial number', pkg.serial ?? '—'],
                  ['Value', `${pkg.value.formatted} ${pkg.value.currency}`],
                  ['Currency', pkg.value.currency],
                  ['Issuer', pkg.issuer],
                  ['Expiry', pkg.expiry_label],
                  ['Order / receipt', pkg.order.order_number ?? '—'],
                  ['Region', `${pkg.region.name} (${pkg.region.code})`],
                  ['Issued', pkg.issued_at ? new Date(pkg.issued_at).toLocaleString() : '—'],
                ].map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-3 border-b border-slate-100 pb-1.5 last:border-0">
                    <dt className="font-semibold text-slate-500">{k}</dt>
                    <dd className="text-right font-bold text-slate-900">{v}</dd>
                  </div>
                ))}
              </dl>
              {pkg.region.restriction_note && <p className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-[10px] leading-4 text-slate-600">{pkg.region.restriction_note}</p>}
              {pkg.order.id && (
                <p className="mt-3 text-[10px] leading-4 text-slate-600">
                  Receipt: <span className="font-bold text-slate-900">WMPC-GC-RCPT-{pkg.order.id}</span> · order {pkg.order.order_number}
                  {pkg.order.paid_at ? ` · paid ${new Date(pkg.order.paid_at).toLocaleDateString()}` : ''}
                </p>
              )}
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="text-sm font-extrabold text-slate-900">Verify &amp; redeem</h2>
              <div className="mt-3 flex items-center gap-3">
                <AuthedImage src={pkg.qr.image_url} alt="Gift card QR code" className="h-24 w-24 rounded-lg ring-1 ring-slate-200" />
                <div className="text-[10px] leading-4 text-slate-600">
                  <p className="font-bold text-slate-900">Scan to verify</p>
                  <p className="mt-1">Opens the official WMPC verification page. Contains no card code or PIN.</p>
                  {pkg.qr.payload && <p className="mt-1 break-all text-slate-500">{pkg.qr.payload}</p>}
                </div>
              </div>
              <h3 className="mt-4 text-[11px] font-extrabold text-slate-900">Redemption instructions</h3>
              <ol className="mt-1 list-decimal space-y-1 pl-4 text-[10px] leading-4 text-slate-600">
                {pkg.redemption_instructions.map((line) => <li key={line}>{line}</li>)}
              </ol>
              <p className="mt-3 text-[10px] text-slate-500">Need help? <a href={pkg.support_url} className="font-bold text-slate-800 hover:underline">WMPC Support</a></p>
            </div>

            {pkg.gift.message && (
              <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5">
                <h2 className="text-sm font-extrabold text-amber-950">Gift message</h2>
                {pkg.gift.recipient_name && <p className="mt-1 text-[11px] font-bold text-amber-900">For {pkg.gift.recipient_name}</p>}
                <p className="mt-1 text-[11px] italic text-amber-900">“{pkg.gift.message}”</p>
                {pkg.gift.sender_name && <p className="mt-1 text-[10px] text-amber-800">— {pkg.gift.sender_name}</p>}
              </div>
            )}
          </section>
        </div>

        <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 text-[10px] leading-5 text-slate-600 shadow-sm">
          <p className="font-bold text-slate-900">Security</p>
          <p className="mt-1">
            This page requires your WMPC session. Card codes are never included in the artwork, an email, a QR code, a URL or a
            shared link. If you believe your code has been exposed, contact WMPC Support immediately so the card can be suspended.
          </p>
        </div>
      </div>
    </main>
  );
}

async function save(path: string, filename: string) {
  const res = await fetch(`${API}${path.replace(/^\/api\/v1/, '')}`, { headers: authHeaders() });
  if (!res.ok) return;
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export { formatValue };
