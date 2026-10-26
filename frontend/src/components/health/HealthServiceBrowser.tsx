'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { toast } from 'react-hot-toast';
import api from '@/lib/api';
import { useIsAuthenticated } from '@/hooks/useIsAuthenticated';

export interface HealthServiceItem {
  serviceUid: string;
  title: string;
  serviceType: string;
  deliveryMode?: string;
  description?: string | null;
  price?: number | string | null;
  currency: string;
  city?: string | null;
  durationMinutes?: number | null;
  provider: { slug: string; name: string; verificationLevel: string };
}

/** Shared, real booking browser: lists ACTIVE services from verified
 *  providers for a country and books through the gated backend workflow
 *  (consent + region + telehealth checks are enforced server-side). */
export default function HealthServiceBrowser({ endpoint, fixedType, emptyText }: { endpoint: string; fixedType?: string; emptyText: string }) {
  const isAuthenticated = useIsAuthenticated();
  const [country, setCountry] = useState('NG');
  const [items, setItems] = useState<HealthServiceItem[]>([]);
  const [reason, setReason] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [bookingFor, setBookingFor] = useState<HealthServiceItem | null>(null);
  const [slotStart, setSlotStart] = useState(() => new Date(Date.now() + 86_400_000).toISOString().slice(0, 16));
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    const params: Record<string, string | number> = { country, limit: 40 };
    if (fixedType) params.serviceType = fixedType;
    api.get(endpoint, { params })
      .then((r) => { if (!cancelled) { setItems(r.data?.data ?? []); setReason(r.data?.unavailable ? r.data?.reason ?? 'Not available in this country yet.' : null); } })
      .catch((e) => { if (!cancelled) { setItems([]); setReason(e?.response?.data?.error?.message ?? 'This service is unavailable right now.'); } })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [country, endpoint, fixedType]);

  async function book() {
    if (!bookingFor) return;
    if (!isAuthenticated) { toast.error('Sign in to book.'); return; }
    const start = new Date(slotStart);
    if (Number.isNaN(start.getTime())) { toast.error('Choose a valid start time.'); return; }
    const end = new Date(start.getTime() + (bookingFor.durationMinutes ?? 30) * 60_000);
    setSubmitting(true);
    try {
      await api.post(`/pharmacy/services/${bookingFor.serviceUid}/book`, {
        slotStart: start.toISOString(), slotEnd: end.toISOString(),
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone, notes: notes.trim() || undefined,
      });
      toast.success('Booking requested. The provider confirms the appointment; see My appointments.');
      setBookingFor(null); setNotes('');
    } catch (e) {
      const err = e as { response?: { data?: { error?: { message?: string; code?: string } } } };
      toast.error(err?.response?.data?.error?.code === 'CONSENT_REQUIRED'
        ? 'Consent is required first — grant it under My prescriptions / privacy consents, then book again.'
        : err?.response?.data?.error?.message ?? 'Booking could not be created.');
    } finally { setSubmitting(false); }
  }

  return (
    <div className="space-y-4">
      <label className="block max-w-xs text-[11px] font-bold text-slate-700">Country
        <input value={country} onChange={(e) => setCountry(e.target.value.toUpperCase().slice(0, 2))} className="mt-1 block w-24 rounded-lg border border-slate-300 px-3 py-2 text-xs uppercase" maxLength={2} aria-label="Country code" />
      </label>
      {reason && <p className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs leading-5 text-amber-900">{reason} WMPC enables each regulated service country-by-country only after licensing requirements are met — nothing is sold where it is not lawful and operationally ready.</p>}
      {loading ? <p className="text-xs text-slate-500">Loading…</p> : items.length === 0 && !reason ? <p className="rounded-xl border border-slate-200 bg-white p-4 text-xs text-slate-600">{emptyText}</p> : (
        <div className="grid gap-3 md:grid-cols-2">
          {items.map((s) => (
            <article key={s.serviceUid} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <h3 className="text-sm font-bold text-slate-900">{s.title}</h3>
              <p className="mt-1 text-[11px] font-semibold text-slate-500">{s.serviceType.replaceAll('_', ' ')} · {s.deliveryMode ?? 'IN PERSON'}{s.city ? ` · ${s.city}` : ''}</p>
              {s.description && <p className="mt-2 text-xs leading-5 text-slate-600">{s.description}</p>}
              <p className="mt-2 text-xs font-bold text-slate-900">{s.price != null ? `${s.currency} ${s.price}` : 'Price confirmed by provider'}</p>
              <p className="mt-1 text-[11px] text-slate-500">By <Link className="font-semibold text-primary-700 hover:underline" href={`/pharmacy/providers/${s.provider.slug}`}>{s.provider.name}</Link> · verification: {s.provider.verificationLevel.replaceAll('_', ' ')}</p>
              <button type="button" onClick={() => setBookingFor(s)} className="mt-3 rounded-lg bg-primary-700 px-4 py-2 text-[11px] font-bold text-white hover:bg-primary-800">Book appointment</button>
            </article>
          ))}
        </div>
      )}
      {bookingFor && (
        <div className="rounded-2xl border border-slate-300 bg-white p-5 shadow-sm" role="dialog" aria-label={`Book ${bookingFor.title}`}>
          <h3 className="text-sm font-bold">Book: {bookingFor.title}</h3>
          <p className="mt-1 text-[11px] text-slate-500">Delivered by the independently licensed provider named above. WMPC does not provide medical treatment. Virtual visits require telehealth to be enabled in the service country.</p>
          <label className="mt-3 block text-[11px] font-bold text-slate-700">Start time
            <input type="datetime-local" value={slotStart} onChange={(e) => setSlotStart(e.target.value)} className="mt-1 block rounded-lg border border-slate-300 px-3 py-2 text-xs" />
          </label>
          <label className="mt-3 block text-[11px] font-bold text-slate-700">Notes for the provider (optional)
            <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" placeholder="Do not include urgent symptoms — call your local emergency number instead." />
          </label>
          <div className="mt-4 flex gap-2">
            <button type="button" onClick={book} disabled={submitting} className="rounded-lg bg-primary-700 px-4 py-2 text-[11px] font-bold text-white disabled:bg-slate-300">{submitting ? 'Booking…' : 'Confirm booking request'}</button>
            <button type="button" onClick={() => setBookingFor(null)} className="rounded-lg bg-white px-4 py-2 text-[11px] font-bold text-slate-700 ring-1 ring-slate-300">Cancel</button>
            <Link href="/bookings" className="rounded-lg bg-white px-4 py-2 text-[11px] font-bold text-slate-700 ring-1 ring-slate-300">My appointments</Link>
          </div>
        </div>
      )}
    </div>
  );
}
