'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useSelector } from 'react-redux';
import type { RootState } from '@/store';
import api from '@/lib/api';
import VehicleCard from '@/components/cars/VehicleCard';
import { rememberVehicle } from '@/components/cars/recent';
import { countryNote, errorText, gold, input, km, label, money, panel, silver, type Vehicle } from '@/components/cars/lib';

interface Detail extends Vehicle {
  description: string; vin: string | null; isOwner: boolean; similar: Vehicle[];
  questions: Array<{ id: number; message: string; response: string }>;
  reviews: Array<{ id: number; rating: number; comment: string | null }>;
  myOrder: { id: number; status: string } | null;
  features: { inspections: boolean; financing: boolean };
  terms: { depositBps: number; reservationHours: number };
}
type Form = 'QUESTION' | 'MESSAGE' | 'INSPECTION' | 'REPORT' | null;

/** Drag or use the slider to step through the seller's 360° frames. */
function Spin({ frames, title }: { frames: string[]; title: string }) {
  const [frame, setFrame] = useState(0);
  return (
    <div className={`${panel} mt-4`}>
      <h2 className="font-bold">360° view</h2>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={frames[frame]} alt={`${title}, angle ${frame + 1} of ${frames.length}`} className="mt-2 aspect-[4/3] w-full object-contain" />
      <input type="range" aria-label="Rotate vehicle" min={0} max={frames.length - 1} value={frame} onChange={(e) => setFrame(Number(e.target.value))} className="w-full accent-[#c9a227]" />
    </div>
  );
}

export default function VehiclePage() {
  const { slug } = useParams<{ slug: string }>();
  const router = useRouter();
  const user = useSelector((s: RootState) => s.auth.user);
  const [v, setV] = useState<Detail | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [photo, setPhoto] = useState(0);
  const [form, setForm] = useState<Form>(null);
  const [message, setMessage] = useState('');
  const [when, setWhen] = useState('');
  const [busy, setBusy] = useState(false);
  // One key per intended purchase, so a double click or retry cannot pay twice.
  const keys = useRef<Record<string, string>>({});

  const load = useCallback(() => api.get(`/automotive/vehicles/${encodeURIComponent(slug)}`)
    .then((r) => { setV(r.data.data); rememberVehicle(r.data.data.id); })
    .catch((e) => setError(errorText(e))), [slug]);
  useEffect(() => { void load(); }, [load, user?.id]);

  if (!v) return <main className="mx-auto max-w-4xl px-4 py-16 text-center">{error ? <><p role="alert">{error}</p><Link href="/cars/search" className={`${gold} mt-4`}>Browse vehicles</Link></> : 'Loading vehicle…'}</main>;

  const signIn = () => { if (user) return false; router.push(`/login?redirect=${encodeURIComponent(`/cars/${slug}`)}`); return true; };
  const open = (next: Form) => { if (signIn()) return; setForm(next); setMessage(''); setError(''); setNotice(''); };
  const deposit = Math.round(v.price * v.terms.depositBps) / 10_000;

  async function purchase(mode: 'reserve' | 'buy') {
    if (signIn() || !v) return;
    const amount = mode === 'buy' ? v.price : deposit;
    if (!window.confirm(`${mode === 'buy' ? 'Pay' : 'Reserve with a deposit of'} ${v.currency} ${amount.toLocaleString()} from your WMPC wallet? Funds are held by WMPC, not sent to the seller.`)) return;
    setBusy(true); setError(''); setNotice('');
    keys.current[mode] ??= crypto.randomUUID();
    try {
      await api.post(`/automotive/vehicles/${v.id}/orders`, { mode, expectedPrice: v.price }, { headers: { 'Idempotency-Key': keys.current[mode] } });
      router.push('/cars/my');
    } catch (e) {
      // A definite refusal means this attempt is finished; a new one gets a new key.
      if ((e as { response?: { status: number } }).response?.status) delete keys.current[mode];
      setError(errorText(e)); await load();
    } finally { setBusy(false); }
  }

  async function send() {
    if (!v || !form) return;
    setBusy(true); setError('');
    try {
      if (form === 'REPORT') await api.post(`/automotive/vehicles/${v.id}/report`, { reason: message });
      else await api.post(`/automotive/vehicles/${v.id}/inquiries`, { type: form, message, ...(form === 'INSPECTION' && when ? { preferredAt: new Date(when).toISOString() } : {}) });
      setNotice(form === 'REPORT' ? 'Report received. Our team will review it.' : 'Sent. The reply will appear in “My vehicle orders”.');
      setForm(null);
    } catch (e) { setError(errorText(e)); } finally { setBusy(false); }
  }

  const gallery = v.images.filter((i) => i.kind !== 'SPIN');
  const spin = v.images.filter((i) => i.kind === 'SPIN').map((i) => i.url);
  const main = gallery[photo] ?? gallery[0] ?? v.images[0];
  const specs: Array<[string, unknown]> = [
    ['Make', v.make], ['Model', v.model], ['Year', v.year], ['Condition', label(v.condition)], ['Body type', label(v.body_type)],
    ['Transmission', label(v.transmission)], ['Fuel', label(v.fuel_type)], ['Mileage', km(v.mileage_km)], ['Colour', v.color], ['Interior colour', v.interior_color],
    ['Engine', v.engine_size], ['Doors', v.doors], ['Seats', v.seats], ['Drivetrain', v.drivetrain],
    ['VIN', v.vin ?? v.vinMasked], ['Customs', v.customs_status && label(v.customs_status)], ['Registration', v.registration_status && label(v.registration_status)],
  ];
  const texts: Array<[string, unknown]> = [
    ['Description', v.description], ['Accident history', v.accident_history], ['Service history', v.service_history], ['Warranty', v.warranty],
    ['Financing (seller information, not an offer of credit)', v.financing_info], ['Delivery options', v.delivery_options],
    ['Shipping and import', [v.international_shipping ? 'The seller offers international shipping.' : 'Local handover only.', v.import_notes].filter(Boolean).join(' ')],
    [`Buying in ${v.country}`, countryNote(v.country)],
  ];
  const canBuy = v.availability === 'AVAILABLE' && !v.isOwner;

  return (
    <main className="mx-auto max-w-7xl px-4 py-6">
      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <div className="min-w-0">
          <div className="overflow-hidden rounded-xl border border-silver-300 bg-slate-950">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {main && <a href={main.url} target="_blank" rel="noreferrer" title="Open full resolution"><img src={main.url} alt={`${v.title} ${main.kind.toLowerCase()}`} className="aspect-[4/3] w-full object-contain" /></a>}
          </div>
          <div className="mt-2 flex gap-2 overflow-x-auto">
            {gallery.map((img, i) => (
              <button key={img.url + i} onClick={() => setPhoto(i)} aria-label={`Show ${img.kind.toLowerCase()} photo ${i + 1}`} aria-pressed={i === photo}
                className={`shrink-0 overflow-hidden rounded-md border-2 ${i === photo ? 'border-[#c9a227]' : 'border-transparent'}`}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={img.url} alt="" className="h-16 w-24 object-cover" />
              </button>
            ))}
          </div>
          {spin.length > 3 && <Spin frames={spin} title={v.title} />}
          <section className={`${panel} mt-4`}>
            <h2 className="font-bold">Specifications</h2>
            <dl className="mt-2 grid gap-x-6 sm:grid-cols-2">
              {specs.filter(([, value]) => value !== null && value !== undefined && value !== '').map(([k, value]) => (
                <div key={k} className="flex justify-between gap-4 border-b border-silver-200 py-1.5 text-sm"><dt className="text-slate-500">{k}</dt><dd className="break-all text-right font-medium">{String(value)}</dd></div>
              ))}
            </dl>
          </section>
          {texts.filter(([, value]) => value).map(([k, value]) => (
            <section key={k} className={`${panel} mt-4`}><h2 className="font-bold">{k}</h2><p className="mt-1 whitespace-pre-line text-sm text-slate-700">{String(value)}</p></section>
          ))}
          <section className={`${panel} mt-4`}>
            <div className="flex items-center justify-between"><h2 className="font-bold">Customer questions</h2>{!v.isOwner && <button className={silver} onClick={() => open('QUESTION')}>Ask a question</button>}</div>
            {v.questions.length ? v.questions.map((q) => <div key={q.id} className="mt-3 text-sm"><p className="font-semibold">Q: {q.message}</p><p className="text-slate-700">A: {q.response}</p></div>) : <p className="mt-2 text-sm text-slate-500">No answered questions yet.</p>}
          </section>
          {v.reviews.length > 0 && (
            <section className={`${panel} mt-4`}><h2 className="font-bold">Reviews from completed sales by this seller</h2>
              {v.reviews.map((r) => <p key={r.id} className="mt-2 text-sm">{'★'.repeat(r.rating)}{'☆'.repeat(5 - r.rating)} {r.comment}</p>)}
            </section>
          )}
        </div>

        <aside>
          <div className="space-y-4 lg:sticky lg:top-20">
            <div className={`${panel} border-t-4 !border-t-[#c9a227]`}>
              <h1 className="text-xl font-bold text-slate-900">{v.title}</h1>
              <p className="mt-1 text-3xl font-bold">{money(v.price, v.currency)}</p>
              <p className="text-xs text-slate-500">Seller’s price: {v.currency} {v.price.toLocaleString()}</p>
              <p className="mt-1 text-sm text-slate-600">{v.city}{v.state ? `, ${v.state}` : ''}, {v.country} · <strong>{label(v.availability)}</strong></p>
              {v.is_demo && <p className="mt-2 rounded bg-silver-100 p-2 text-xs">Demonstration listing. Not a real vehicle.</p>}
              {notice && <p role="status" className="mt-2 rounded bg-emerald-50 p-2 text-sm text-emerald-900">{notice}</p>}
              {error && <p role="alert" className="mt-2 rounded bg-red-50 p-2 text-sm text-red-800">{error}</p>}
              <div className="mt-3 grid gap-2">
                {v.myOrder && !['CANCELLED', 'EXPIRED', 'REFUNDED'].includes(v.myOrder.status) && <Link href="/cars/my" className={gold}>Your order: {label(v.myOrder.status)}</Link>}
                {v.isOwner && <Link href="/cars/sell" className={gold}>Manage your listing</Link>}
                {canBuy && v.currency === 'NGN' && <><button className={gold} disabled={busy} onClick={() => purchase('buy')}>Buy now</button>
                  <button className={silver} disabled={busy} onClick={() => purchase('reserve')}>Reserve for {money(deposit, v.currency)}</button>
                  <p className="text-xs text-slate-500">Reservations last {v.terms.reservationHours} hours. Paid from your <Link href="/wallet" className="underline">WMPC wallet</Link> and held until handover is confirmed and reviewed.</p></>}
                {canBuy && v.currency !== 'NGN' && <p className="text-xs text-slate-600">Online payment is currently available for NGN listings only. Contact the seller.</p>}
                {!v.isOwner && <button className={silver} onClick={() => open('MESSAGE')}>Contact seller</button>}
                {!v.isOwner && v.features.inspections && v.availability !== 'SOLD' && <button className={silver} onClick={() => open('INSPECTION')}>Book inspection</button>}
              </div>
              {form && (
                <form className="mt-3 space-y-2" onSubmit={(e) => { e.preventDefault(); void send(); }}>
                  {form === 'INSPECTION' && <label className="block text-xs font-semibold">Preferred date and time<input type="datetime-local" required className={input} value={when} onChange={(e) => setWhen(e.target.value)} /></label>}
                  <label className="block text-xs font-semibold">{form === 'REPORT' ? 'What is wrong with this listing?' : 'Your message'}
                    <textarea required minLength={form === 'REPORT' ? 5 : 3} maxLength={form === 'REPORT' ? 1000 : 2000} rows={3} className={input} value={message} onChange={(e) => setMessage(e.target.value)} />
                  </label>
                  <div className="flex gap-2"><button className={gold} disabled={busy}>Send</button><button type="button" className={silver} onClick={() => setForm(null)}>Close</button></div>
                </form>
              )}
              {!v.isOwner && <button className="mt-3 text-xs text-slate-500 underline" onClick={() => open('REPORT')}>Report this listing</button>}
            </div>
            <div className={panel}>
              <p className="text-xs uppercase text-slate-500">{v.seller.sellerType === 'DEALERSHIP' ? 'Dealership' : 'Individual seller'}</p>
              <p className="font-bold">{v.seller.displayName}</p>
              {v.seller.verified && <p className="text-sm font-semibold text-[#8a6d12]">✔ Verified by WMPC</p>}
              <p className="text-sm text-slate-600">{v.seller.city}, {v.seller.country} · since {new Date(v.seller.memberSince).getFullYear()}</p>
              {v.seller.about && <p className="mt-1 text-sm text-slate-700">{v.seller.about}</p>}
              <Link href={`/cars/search?sellerId=${v.seller.id}`} className="text-sm underline">More from this seller</Link>
            </div>
          </div>
        </aside>
      </div>
      {v.similar.length > 0 && (
        <section className="mt-10"><h2 className="mb-3 text-xl font-bold">Similar vehicles</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{v.similar.map((s) => <VehicleCard key={s.id} vehicle={s} />)}</div>
        </section>
      )}
    </main>
  );
}
