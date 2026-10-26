'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import api, { getAccessToken } from '@/lib/api';
import SmartImage from '@/components/ui/SmartImage';

/**
 * Service listing detail — the booking surface for a professional service.
 *
 * Every value comes from the authoritative backend:
 *  - GET /professional-services/listings/:id              (listing + provider)
 *  - GET /professional-services/listings/:id/availability (real slots)
 *  - POST /professional-services/listings/:id/book        (real appointment)
 *
 * Nothing is mocked: if the API fails the page says so and offers a retry.
 */

interface Listing {
  id: number;
  name: string;
  headline: string;
  description: string | null;
  price: number;
  currency: string;
  pricingUnit: string;
  deliveryMode: string;
  durationMinutes: number;
  category: { catalogName: string | null; serviceCategory: string | null };
  skills: string[];
  languages: string[];
  location: { country: string | null; state: string | null; city: string | null; serviceRadiusKm: number };
  nextAvailable: string | null;
  credentials: Array<{ title: string; issuer?: string | null; year?: number | null; verified?: boolean }>;
  portfolio: Array<{ title?: string; description?: string | null; image?: string | null; url?: string | null }>;
  contactAction: string;
  bookingHorizonDays: number;
  images: string[];
  rating: number;
  ratingCount: number;
  provider: {
    userId: number;
    businessName: string | null;
    displayName: string;
    headline: string | null;
    bio: string | null;
    logoUrl: string | null;
    isVerified: boolean;
    verificationStatus: string;
    rating: number;
    ratingCount: number;
    completedJobs: number;
    responseTimeHours: number;
    storeUrl: string;
  };
}

interface Slot { start: string; end: string; available: boolean; reason?: string }
interface Calendar { timezone: string; durationMinutes: number; days: Array<{ date: string; slots: Slot[] }> }

function money(value: number, currency: string) {
  return `${currency === 'NGN' ? '₦' : `${currency} `}${Number(value).toLocaleString()}`;
}

export default function ServiceListingPage() {
  const params = useParams<{ id: string }>();
  const id = Number(params?.id);
  const [listing, setListing] = useState<Listing | null>(null);
  const [calendar, setCalendar] = useState<Calendar | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [notes, setNotes] = useState('');
  const [booking, setBooking] = useState<{ id: number; status: string; slotStart: string; timezone: string } | null>(null);
  const [bookingError, setBookingError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const signedIn = useMemo(() => typeof window !== 'undefined' && Boolean(getAccessToken()), []);

  // Availability changes made by the provider (or by another customer) refresh
  // this page through the platform's real-time signal — same server data, re-read.
  useEffect(() => {
    function onRealtime(event: Event) {
      const type = String((event as CustomEvent<{ type?: string }>).detail?.type ?? '');
      if (type.startsWith('service.') || type.startsWith('booking.') || type.startsWith('product.')) {
        setRevision((value) => value + 1);
      }
    }
    window.addEventListener('wmpc:realtime', onRealtime);
    return () => window.removeEventListener('wmpc:realtime', onRealtime);
  }, []);

  useEffect(() => {
    if (!Number.isSafeInteger(id) || id <= 0) { setError('This service link is not valid.'); setLoading(false); return; }
    let cancelled = false;
    setLoading(true); setError(null);
    Promise.all([
      api.get(`/professional-services/listings/${id}`),
      api.get(`/professional-services/listings/${id}/availability`, { params: { days: 14 } }).catch(() => null),
    ]).then(([detail, availability]) => {
      if (cancelled) return;
      setListing(detail.data?.data ?? null);
      setCalendar(availability?.data?.data ?? null);
    }).catch(() => { if (!cancelled) setError('We could not load this service right now.'); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [id, revision]);

  const book = useCallback(async () => {
    if (!selected || submitting) return;
    setSubmitting(true); setBookingError(null);
    try {
      const res = await api.post(`/professional-services/listings/${id}/book`, { slotStart: selected, notes: notes.trim() || undefined });
      const data = res.data?.data;
      setBooking(data ?? null);
      setSelected(null);
      setRevision((value) => value + 1); // re-read availability from the server
    } catch (err) {
      const detail = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      setBookingError(detail || 'That slot could not be booked. Choose another time and try again.');
    } finally {
      setSubmitting(false);
    }
  }, [id, selected, notes, submitting]);

  if (loading) {
    return <main className="mx-auto max-w-5xl px-4 py-10"><p role="status" className="text-sm text-neutral-600">Loading service…</p></main>;
  }
  if (error || !listing) {
    return (
      <main className="mx-auto max-w-5xl px-4 py-10">
        <div role="alert" className="rounded-xl border border-neutral-200 bg-white p-6">
          <p className="text-sm text-neutral-800">{error || 'Service not found.'}</p>
          <div className="mt-4 flex gap-3">
            <button type="button" onClick={() => setRevision((value) => value + 1)} className="rounded-md bg-orange-600 px-4 py-2 text-sm font-semibold text-white">Retry</button>
            <Link href="/search" className="rounded-md border border-neutral-300 px-4 py-2 text-sm font-semibold">Back to search</Link>
          </div>
        </div>
      </main>
    );
  }

  const openDays = calendar?.days.filter((day) => day.slots.some((slot) => slot.available)) ?? [];

  return (
    <main className="mx-auto max-w-5xl px-4 py-8">
      <nav aria-label="Breadcrumb" className="mb-4 text-xs text-neutral-500">
        <Link href="/search" className="hover:underline">Search</Link>
        {listing.category.serviceCategory && <> / <Link href={`/search?serviceCategory=${encodeURIComponent(listing.category.serviceCategory)}`} className="hover:underline">{listing.category.serviceCategory.replace(/-/g, ' ')}</Link></>}
      </nav>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <article className="min-w-0">
          <h1 className="text-2xl font-extrabold text-slate-900">{listing.headline || listing.name}</h1>
          <p className="mt-1 text-sm text-neutral-600">{listing.name}</p>

          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-neutral-600">
            <span className="font-semibold text-slate-900">{money(listing.price, listing.currency)} <span className="font-normal text-neutral-500">/ {listing.pricingUnit.toLowerCase()}</span></span>
            <span>{listing.durationMinutes} min</span>
            <span>{listing.deliveryMode.toLowerCase()}</span>
            {[listing.location.city, listing.location.state, listing.location.country].filter(Boolean).length > 0 && (
              <span>{[listing.location.city, listing.location.state, listing.location.country].filter(Boolean).join(', ')}</span>
            )}
            {listing.rating > 0 && <span>★ {listing.rating.toFixed(1)} ({listing.ratingCount})</span>}
          </div>

          {listing.description && <p className="mt-5 whitespace-pre-line text-sm leading-6 text-neutral-700">{listing.description}</p>}

          {listing.credentials.length > 0 && (
            <section aria-label="Credentials" className="mt-6">
              <h2 className="text-sm font-extrabold uppercase tracking-wider text-slate-700">Credentials</h2>
              <ul className="mt-2 space-y-1 text-sm text-neutral-700">
                {listing.credentials.map((credential, index) => (
                  <li key={`${credential.title}-${index}`} className="flex flex-wrap items-center gap-2">
                    <span>{credential.title}{credential.issuer ? ` · ${credential.issuer}` : ''}{credential.year ? ` (${credential.year})` : ''}</span>
                    {credential.verified
                      ? <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">✓ Verified</span>
                      : <span className="rounded-full bg-neutral-100 px-2 py-0.5 text-[10px] font-bold text-neutral-600">Unverified</span>}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {listing.portfolio.length > 0 && (
            <section aria-label="Portfolio" className="mt-6">
              <h2 className="text-sm font-extrabold uppercase tracking-wider text-slate-700">Portfolio</h2>
              <ul className="mt-2 grid gap-3 sm:grid-cols-2">
                {listing.portfolio.map((item, index) => (
                  <li key={`${item.title ?? 'item'}-${index}`} className="rounded-lg border border-neutral-200 bg-white p-3">
                    {item.image && <SmartImage src={item.image} alt={item.title ?? 'Portfolio item'} wrapperClassName="relative mb-2 block h-32 w-full overflow-hidden rounded" className="object-cover" />}
                    <p className="text-sm font-semibold text-slate-900">{item.title ?? 'Work sample'}</p>
                    {item.description && <p className="mt-1 text-xs text-neutral-600">{item.description}</p>}
                    {item.url && <a href={item.url} target="_blank" rel="noreferrer noopener" className="mt-1 inline-block text-xs font-bold text-orange-800 hover:underline">View work →</a>}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {listing.skills.length > 0 && (
            <section aria-label="Skills" className="mt-6">
              <h2 className="text-sm font-extrabold uppercase tracking-wider text-slate-700">Skills</h2>
              <ul className="mt-2 flex flex-wrap gap-2">
                {listing.skills.map((skill) => <li key={skill} className="rounded-full bg-neutral-100 px-3 py-1 text-xs text-neutral-700">{skill}</li>)}
              </ul>
            </section>
          )}
        </article>

        <aside className="space-y-4">
          <section aria-label="Provider" className="rounded-xl border border-neutral-200 bg-white p-4 shadow-sm">
            <div className="flex items-start gap-3">
              {listing.provider.logoUrl
                ? <SmartImage src={listing.provider.logoUrl} alt="" wrapperClassName="relative block h-12 w-12 overflow-hidden rounded-full" className="object-cover" />
                : <div aria-hidden="true" className="flex h-12 w-12 items-center justify-center rounded-full bg-neutral-100 text-lg">🛠</div>}
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-slate-900">{listing.provider.businessName || listing.provider.displayName}</p>
                {listing.provider.headline && <p className="line-clamp-2 text-xs text-neutral-600">{listing.provider.headline}</p>}
                <div className="mt-1 flex flex-wrap gap-2 text-[11px] text-neutral-600">
                  {listing.provider.isVerified && <span className="rounded-full bg-emerald-100 px-2 py-0.5 font-bold text-emerald-800">✓ Verified provider</span>}
                  <span>Responds in ~{listing.provider.responseTimeHours}h</span>
                  {listing.provider.completedJobs > 0 && <span>{listing.provider.completedJobs} completed jobs</span>}
                </div>
              </div>
            </div>
            <div className="mt-3 flex flex-wrap gap-2 text-xs">
              <Link href={`/services/providers/${listing.provider.userId}`} className="rounded-md border border-neutral-300 px-3 py-1.5 font-semibold">View profile</Link>
              <Link href={listing.provider.storeUrl} className="rounded-md border border-neutral-300 px-3 py-1.5 font-semibold">Visit store</Link>
            </div>
          </section>

          {listing.category.serviceCategory === 'private-security-hire' && (
            <section aria-label="Request a security quote" className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 shadow-sm">
              <h2 className="text-sm font-extrabold text-emerald-900">🛡️ Verified Private Security Hire</h2>
              <p className="mt-1 text-xs leading-5 text-emerald-900">
                Security assignments are booked by quotation so personnel, dates, terms and price are agreed in
                writing, and payment stays in escrow until you confirm completion.
              </p>
              <Link href={`/services/private-security/request?vendorId=${listing.provider.userId}&productId=${listing.id}`} className="mt-3 block rounded-md bg-emerald-700 px-4 py-2 text-center text-sm font-bold text-white">
                Request a quote from this provider
              </Link>
              <Link href="/services/private-security" className="mt-2 block text-center text-xs font-bold text-emerald-800 underline">
                How Private Security Hire works
              </Link>
            </section>
          )}

          <section aria-label="Book this service" className="rounded-xl border border-neutral-200 bg-white p-4 shadow-sm">
            <h2 className="text-sm font-extrabold text-slate-900">Book a slot</h2>
            {booking ? (
              <div role="status" className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
                <p className="font-bold">Booking confirmed (#{booking.id})</p>
                <p className="mt-1">{new Date(booking.slotStart).toLocaleString()} · {booking.timezone}</p>
                <p className="mt-1">Status: {booking.status}</p>
                <Link href="/bookings" className="mt-2 inline-block font-bold underline">Manage my bookings →</Link>
              </div>
            ) : null}

            {!openDays.length ? (
              <p className="mt-3 text-xs text-neutral-600">No open slots in the next {listing.bookingHorizonDays} days. Contact the provider from their profile.</p>
            ) : (
              <>
                <fieldset className="mt-3">
                  <legend className="text-xs font-semibold text-neutral-700">Available times ({calendar?.timezone ?? 'provider timezone'})</legend>
                  <div className="mt-2 max-h-72 space-y-3 overflow-y-auto pr-1">
                    {openDays.map((day) => (
                      <div key={day.date}>
                        <p className="text-[11px] font-bold uppercase tracking-wide text-neutral-500">{new Date(`${day.date}T12:00:00Z`).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })}</p>
                        <div className="mt-1 flex flex-wrap gap-1.5">
                          {day.slots.filter((slot) => slot.available).map((slot) => (
                            <button
                              key={slot.start}
                              type="button"
                              aria-pressed={selected === slot.start}
                              onClick={() => setSelected(slot.start)}
                              className={`rounded-md border px-2 py-1 text-xs font-semibold ${selected === slot.start ? 'border-orange-600 bg-orange-600 text-white' : 'border-neutral-300 bg-white text-slate-800'}`}
                            >
                              {new Date(slot.start).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            </button>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </fieldset>

                <label htmlFor="booking-notes" className="mt-3 block text-xs font-semibold text-neutral-700">Notes for the provider (optional)</label>
                <textarea id="booking-notes" value={notes} onChange={(event) => setNotes(event.target.value)} maxLength={1000} rows={2} className="mt-1 w-full rounded-md border border-neutral-300 p-2 text-xs" />

                {signedIn ? (
                  <button
                    type="button"
                    onClick={book}
                    disabled={!selected || submitting}
                    className="mt-3 w-full rounded-md bg-orange-600 px-4 py-2 text-sm font-bold text-white disabled:opacity-50"
                  >
                    {submitting ? 'Booking…' : selected ? `Confirm booking for ${new Date(selected).toLocaleString()}` : 'Choose a time'}
                  </button>
                ) : (
                  <Link href={`/login?next=${encodeURIComponent(`/services/listings/${id}`)}`} className="mt-3 block rounded-md bg-orange-600 px-4 py-2 text-center text-sm font-bold text-white">
                    Sign in to book
                  </Link>
                )}
                {bookingError && <p role="alert" className="mt-2 text-xs text-red-800">{bookingError}</p>}
                <p className="mt-2 text-[11px] leading-5 text-neutral-500">Your booking is created on the server and appears in your bookings immediately. Slots are re-checked at confirmation time.</p>
              </>
            )}
          </section>
        </aside>
      </div>
    </main>
  );
}
