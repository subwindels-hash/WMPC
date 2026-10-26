'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import PublicFeaturePage from '@/components/layout/PublicFeaturePage';
import api from '@/lib/api';
import { useIsAuthenticated } from '@/hooks/useIsAuthenticated';
import { countryName } from '@/lib/countryDetection';
import { providerTypeLabel, verificationLabel } from '@/lib/pharmacy';
import toast from 'react-hot-toast';

interface ServiceItem {
  serviceUid: string;
  serviceType: string;
  title: string;
  description?: string | null;
  deliveryMode: string;
  countryCode: string;
  city?: string | null;
  price?: number | string | null;
  currency: string;
  durationMinutes?: number | null;
  provider: { slug: string; name: string; verificationLevel: string; providerType: string };
  deliveredBy: string;
}

const SERVICE_TYPES = [
  { value: '', label: 'All services' },
  { value: 'CONSULTATION', label: 'Consultation' },
  { value: 'PHARMACIST_CONSULTATION', label: 'Pharmacist consultation' },
  { value: 'SCREENING', label: 'Screening' },
  { value: 'VACCINATION', label: 'Vaccination' },
  { value: 'TELEHEALTH', label: 'Telehealth' },
  { value: 'DIAGNOSTIC', label: 'Diagnostic' },
  { value: 'HOME_CARE', label: 'Home care' },
];

function toLocalInput(date: Date) {
  const offset = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

export default function PharmacyServicesPage() {
  const search = useSearchParams();
  const isAuthenticated = useIsAuthenticated();
  const [country, setCountry] = useState((search.get('country') ?? 'NG').toUpperCase());
  const [serviceType, setServiceType] = useState('');
  const [items, setItems] = useState<ServiceItem[]>([]);
  const [unavailableReason, setUnavailableReason] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [bookingFor, setBookingFor] = useState<ServiceItem | null>(null);
  const [slotStart, setSlotStart] = useState(toLocalInput(new Date(Date.now() + 86_400_000)));
  const [duration, setDuration] = useState(30);
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setCountry((search.get('country') ?? 'NG').toUpperCase());
  }, [search]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    const params: Record<string, string | number> = { country, limit: 40 };
    if (serviceType) params.serviceType = serviceType;
    api.get('/pharmacy/services', { params })
      .then((response) => {
        if (cancelled) return;
        setItems(response.data?.data ?? []);
        setUnavailableReason(response.data?.unavailable ? response.data?.reason ?? 'Not available in this country.' : null);
      })
      .catch((err) => {
        if (!cancelled) {
          setItems([]);
          setUnavailableReason(err?.response?.data?.error?.message ?? 'Healthcare services are unavailable.');
        }
      })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [country, serviceType]);

  const activeBooking = useMemo(() => bookingFor, [bookingFor]);

  async function book() {
    if (!activeBooking) return;
    if (!isAuthenticated) {
      toast.error('Sign in to book a healthcare service.');
      return;
    }
    const start = new Date(slotStart);
    if (Number.isNaN(start.getTime())) {
      toast.error('Choose a valid start time.');
      return;
    }
    const end = new Date(start.getTime() + Math.max(5, duration) * 60_000);
    setSubmitting(true);
    try {
      await api.post(`/pharmacy/services/${activeBooking.serviceUid}/book`, {
        slotStart: start.toISOString(),
        slotEnd: end.toISOString(),
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        notes: notes.trim() || undefined,
      });
      toast.success('Booking requested. The provider will confirm the appointment.');
      setBookingFor(null);
      setNotes('');
    } catch (err) {
      const message = (err as { response?: { data?: { error?: { message?: string } } } })?.response?.data?.error?.message;
      toast.error(message ?? 'Booking could not be created.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <PublicFeaturePage
      path="/pharmacy/services"
      eyebrow="Pharmacy & Healthcare · Clinical services"
      title="Healthcare services from verified providers"
      description="Consultations, screenings and clinic appointments delivered by independently licensed professionals. WMPC does not practise medicine."
      actions={<Link href="/bookings" className="rounded-lg bg-white px-5 py-2.5 text-xs font-bold text-slate-950 ring-1 ring-slate-300 hover:bg-[#E5E7EB]">My appointments</Link>}
    >
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-end gap-3">
          <label className="text-[11px] font-bold text-slate-700">
            Country
            <input
              className="mt-1 block w-24 rounded-lg border border-slate-300 px-3 py-2 text-xs uppercase"
              maxLength={2}
              value={country}
              onChange={(event) => setCountry(event.target.value.toUpperCase())}
            />
          </label>
          <label className="text-[11px] font-bold text-slate-700">
            Service type
            <select className="mt-1 block rounded-lg border border-slate-300 px-3 py-2 text-xs" value={serviceType} onChange={(event) => setServiceType(event.target.value)}>
              {SERVICE_TYPES.map((option) => <option key={option.value || 'ALL'} value={option.value}>{option.label}</option>)}
            </select>
          </label>
          <p className="text-[11px] text-slate-600">
            Availability in {countryName(country)} is decided by the country’s healthcare policy, not by the vendor.
          </p>
        </div>
      </section>

      {unavailableReason && (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-900">
          <p className="font-extrabold">Healthcare services are not available here yet</p>
          <p className="mt-1">{unavailableReason}</p>
        </div>
      )}

      {loading ? (
        <div className="h-32 animate-pulse rounded-2xl bg-slate-100" />
      ) : items.length === 0 ? (
        !unavailableReason && (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-600">
            No clinical service is published for {countryName(country)} yet. Wellness products are never presented as medical treatment.
          </div>
        )
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {items.map((item) => (
            <article key={item.serviceUid} className="flex flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700">{item.serviceType.replace(/_/g, ' ')}</span>
                <span className="text-[10px] text-slate-500">{item.deliveryMode.replace(/_/g, ' ')}</span>
              </div>
              <h2 className="mt-2 text-sm font-extrabold text-slate-900">{item.title}</h2>
              {item.description && <p className="mt-1 text-[11px] leading-5 text-slate-600">{item.description}</p>}
              <p className="mt-2 text-[11px] text-slate-700">
                {item.price != null ? `${item.currency} ${Number(item.price).toFixed(2)}` : 'Price on request'}
                {item.durationMinutes ? ` · ${item.durationMinutes} min` : ''}
                {item.city ? ` · ${item.city}` : ''}
              </p>
              <p className="mt-1 text-[11px] text-slate-600">
                <Link href={`/pharmacy/providers/${item.provider.slug}`} className="font-bold text-primary-700 hover:underline">{item.provider.name}</Link>
                {' · '}{verificationLabel(item.provider.verificationLevel)} · {providerTypeLabel(item.provider.providerType)}
              </p>
              <button
                type="button"
                onClick={() => {
                  setBookingFor(item);
                  setDuration(item.durationMinutes ?? 30);
                }}
                className="mt-3 rounded-lg bg-primary-700 px-3 py-2 text-[11px] font-bold text-white"
              >
                Request appointment
              </button>
            </article>
          ))}
        </div>
      )}

      {activeBooking && (
        <section className="rounded-2xl border border-slate-300 bg-white p-5 shadow-sm">
          <h2 className="text-sm font-extrabold text-slate-900">Request: {activeBooking.title}</h2>
          <p className="mt-1 text-[11px] text-slate-600">
            Your request is sent to {activeBooking.provider.name}. Clinical notes you add are shared only with that provider.
          </p>
          <div className="mt-3 grid gap-3 sm:grid-cols-3">
            <label className="text-[11px] font-bold text-slate-700">
              Start
              <input type="datetime-local" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" value={slotStart} onChange={(event) => setSlotStart(event.target.value)} />
            </label>
            <label className="text-[11px] font-bold text-slate-700">
              Duration (minutes)
              <input type="number" min={5} max={480} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" value={duration} onChange={(event) => setDuration(Number(event.target.value) || 30)} />
            </label>
            <label className="text-[11px] font-bold text-slate-700">
              Timezone
              <input readOnly className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs" value={Intl.DateTimeFormat().resolvedOptions().timeZone} />
            </label>
          </div>
          <label className="mt-3 block text-[11px] font-bold text-slate-700">
            Reason for visit (optional, clinical — kept private)
            <textarea className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" rows={3} value={notes} onChange={(event) => setNotes(event.target.value)} />
          </label>
          <div className="mt-3 flex gap-2">
            <button type="button" onClick={book} disabled={submitting} className="rounded-lg bg-primary-700 px-4 py-2 text-[11px] font-bold text-white disabled:bg-slate-300">
              {submitting ? 'Sending…' : 'Request appointment'}
            </button>
            <button type="button" onClick={() => setBookingFor(null)} className="rounded-lg border border-slate-300 px-4 py-2 text-[11px] font-bold text-slate-700">
              Cancel
            </button>
          </div>
        </section>
      )}
    </PublicFeaturePage>
  );
}
