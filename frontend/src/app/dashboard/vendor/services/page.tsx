'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import api from '@/lib/api';
import { SERVICE_CATEGORY_OPTIONS } from '@/components/marketplace/catalogQuery';

/**
 * Vendor → professional services.
 *
 * Providers publish their profile and service listings here. Everything is
 * written through the same /professional-services API that powers search, so a
 * listing appears in the main search bar (and on mobile) as soon as it is ACTIVE.
 * Prices, categories and availability are validated by the server — this form
 * never computes or "estimates" them.
 */

interface Listing {
  id: number;
  name: string;
  headline: string;
  price: number;
  currency: string;
  pricingUnit: string;
  serviceCategory: string | null;
  status: string;
  url: string;
}

/** Raw provider profile row returned by GET /professional-services/profile. */
interface MyProfile {
  display_name: string;
  headline: string;
  bio: string | null;
  skills: string[];
  languages: string[];
  categories: string[];
  yearly_rate?: never;
  hourly_rate: string | number | null;
  currency: string;
  provider_kind: string;
  delivery_modes: string[];
  city_name: string | null;
  state_name: string | null;
  country_name: string | null;
  service_radius_km: number | null;
  response_time_hours: number;
  years_experience: number | null;
  status: string;
}

const PROVIDER_KINDS = ['FREELANCER', 'BUSINESS', 'AGENCY'] as const;
const PRICING_UNITS = ['HOUR', 'DAY', 'WEEK', 'PROJECT', 'SESSION'] as const;
const DELIVERY_MODES = ['REMOTE', 'ONSITE', 'HYBRID'] as const;

function splitList(value: string) {
  return value.split(',').map((part) => part.trim()).filter(Boolean);
}

export default function VendorServicesPage() {
  const [profile, setProfile] = useState<MyProfile | null>(null);
  const [listings, setListings] = useState<Listing[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingListing, setSavingListing] = useState(false);
  const [revision, setRevision] = useState(0);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const me = await api.get('/professional-services/profile').catch(() => null);
      const data = me?.data?.data ?? null;
      setProfile(data);
      // Own listings, including paused/draft rows (public search only shows ACTIVE).
      const own = await api.get('/professional-services/my-listings').catch(() => null);
      const rows: Listing[] = Array.isArray(own?.data?.data) ? own.data.data : [];
      setListings(rows);
    } catch {
      setError('We could not load your services right now.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load, revision]);

  async function saveProfile(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (savingProfile) return;
    const values = new FormData(event.currentTarget);
    setSavingProfile(true); setNotice(null); setError(null);
    try {
      await api.put('/professional-services/profile', {
        displayName: String(values.get('displayName') || '').trim(),
        headline: String(values.get('headline') || '').trim(),
        bio: String(values.get('bio') || '').trim() || null,
        providerKind: String(values.get('providerKind') || 'FREELANCER'),
        skills: splitList(String(values.get('skills') || '')),
        languages: splitList(String(values.get('languages') || '')),
        categories: splitList(String(values.get('serviceCategories') || '')),
        yearsExperience: Number(values.get('yearsExperience') || 0) || undefined,
        hourlyRate: values.get('hourlyRate') ? Number(values.get('hourlyRate')) : null,
        currency: String(values.get('currency') || 'NGN'),
        cityName: String(values.get('cityName') || '').trim() || null,
        stateName: String(values.get('stateName') || '').trim() || null,
        countryName: String(values.get('countryName') || '').trim() || null,
        serviceRadiusKm: values.get('serviceRadiusKm') ? Number(values.get('serviceRadiusKm')) : undefined,
        deliveryModes: values.getAll('deliveryModes').map(String),
        responseTimeHours: Number(values.get('responseTimeHours') || 24),
      });
      setNotice('Provider profile saved. Search picks up changes immediately.');
      setRevision((value) => value + 1);
    } catch (err) {
      setError((err as { response?: { data?: { message?: string } } })?.response?.data?.message || 'The profile could not be saved.');
    } finally {
      setSavingProfile(false);
    }
  }

  async function createListing(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (savingListing) return;
    const form = event.currentTarget;
    const values = new FormData(form);
    const serviceCategory = String(values.get('serviceCategory') || '');
    if (!serviceCategory) { setError('Choose a service category.'); return; }
    setSavingListing(true); setNotice(null); setError(null);
    try {
      await api.post('/professional-services/listings', {
        name: String(values.get('name') || '').trim(),
        headline: String(values.get('headline') || '').trim() || null,
        description: String(values.get('description') || '').trim() || null,
        price: Number(values.get('price') || 0),
        pricingUnit: String(values.get('pricingUnit') || 'PROJECT'),
        deliveryMode: String(values.get('deliveryMode') || 'REMOTE'),
        durationMinutes: Number(values.get('durationMinutes') || 60),
        serviceCategory,
        skills: splitList(String(values.get('skills') || '')),
        status: 'ACTIVE',
      });
      form.reset();
      setNotice('Listing published. It is now searchable on web and mobile.');
      setRevision((value) => value + 1);
    } catch (err) {
      setError((err as { response?: { data?: { message?: string } } })?.response?.data?.message || 'The listing could not be published.');
    } finally {
      setSavingListing(false);
    }
  }

  async function setStatus(listing: Listing, status: 'ACTIVE' | 'INACTIVE') {
    setError(null);
    try {
      await api.patch(`/professional-services/listings/${listing.id}`, { status });
      setNotice(status === 'ACTIVE' ? 'Listing is live again.' : 'Listing paused — it no longer appears in search.');
      setRevision((value) => value + 1);
    } catch {
      setError('That change could not be saved.');
    }
  }

  return (
    <ProtectedRoute allowedRoles={['VENDOR']}>
      <DashboardLayout>
        <div className="mx-auto max-w-4xl space-y-6 p-4">
          <header>
            <h1 className="text-xl font-extrabold text-slate-900">Professional services</h1>
            <p className="mt-1 text-sm text-neutral-600">
              Your profile and listings power the main search bar, the service pages and the assistant. Nothing here is estimated — buyers see exactly what you publish.
            </p>
          </header>

          {notice && <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900">{notice}</p>}
          {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">{error}</p>}

          {loading ? (
            <p role="status" className="text-sm text-neutral-600">Loading your services…</p>
          ) : (
            <>
              <section className="rounded-xl border border-neutral-200 bg-white p-4">
                <h2 className="mb-3 text-sm font-extrabold uppercase tracking-wider text-slate-700">Provider profile</h2>
                <form onSubmit={saveProfile} className="grid gap-3 sm:grid-cols-2">
                  <label className="text-xs font-semibold text-slate-700">Display name
                    <input name="displayName" required defaultValue={profile?.display_name ?? ''} className="mt-1 w-full rounded-md border border-neutral-300 p-2 text-sm" />
                  </label>
                  <label className="text-xs font-semibold text-slate-700">Headline
                    <input name="headline" required defaultValue={profile?.headline ?? ''} className="mt-1 w-full rounded-md border border-neutral-300 p-2 text-sm" />
                  </label>
                  <label className="text-xs font-semibold text-slate-700 sm:col-span-2">About you
                    <textarea name="bio" rows={3} defaultValue={profile?.bio ?? ''} className="mt-1 w-full rounded-md border border-neutral-300 p-2 text-sm" />
                  </label>
                  <label className="text-xs font-semibold text-slate-700">Provider type
                    <select name="providerKind" defaultValue={profile?.provider_kind ?? 'FREELANCER'} className="mt-1 w-full rounded-md border border-neutral-300 p-2 text-sm">
                      {PROVIDER_KINDS.map((kind) => <option key={kind} value={kind}>{kind.replace(/_/g, ' ').toLowerCase()}</option>)}
                    </select>
                  </label>
                  <label className="text-xs font-semibold text-slate-700">Skills (comma separated)
                    <input name="skills" defaultValue={profile?.skills?.join(', ') ?? ''} className="mt-1 w-full rounded-md border border-neutral-300 p-2 text-sm" />
                  </label>
                  <label className="text-xs font-semibold text-slate-700">Languages
                    <input name="languages" defaultValue={profile?.languages?.join(', ') ?? ''} className="mt-1 w-full rounded-md border border-neutral-300 p-2 text-sm" />
                  </label>
                  <label className="text-xs font-semibold text-slate-700">Service categories (slugs)
                    <input name="serviceCategories" defaultValue={profile?.categories?.join(', ') ?? ''} placeholder="e.g. tech-digital, repairs" className="mt-1 w-full rounded-md border border-neutral-300 p-2 text-sm" />
                  </label>
                  <label className="text-xs font-semibold text-slate-700">City
                    <input name="cityName" defaultValue={profile?.city_name ?? ''} className="mt-1 w-full rounded-md border border-neutral-300 p-2 text-sm" />
                  </label>
                  <label className="text-xs font-semibold text-slate-700">State / region
                    <input name="stateName" defaultValue={profile?.state_name ?? ''} className="mt-1 w-full rounded-md border border-neutral-300 p-2 text-sm" />
                  </label>
                  <label className="text-xs font-semibold text-slate-700">Country
                    <input name="countryName" defaultValue={profile?.country_name ?? ''} className="mt-1 w-full rounded-md border border-neutral-300 p-2 text-sm" />
                  </label>
                  <label className="text-xs font-semibold text-slate-700">Service radius (km)
                    <input name="serviceRadiusKm" type="number" min={0} defaultValue={profile?.service_radius_km ?? 0} className="mt-1 w-full rounded-md border border-neutral-300 p-2 text-sm" />
                  </label>
                  <label className="text-xs font-semibold text-slate-700">Hourly rate
                    <input name="hourlyRate" type="number" min={0} step="0.01" defaultValue={profile?.hourly_rate ?? ''} className="mt-1 w-full rounded-md border border-neutral-300 p-2 text-sm" />
                  </label>
                  <label className="text-xs font-semibold text-slate-700">Years of experience
                    <input name="yearsExperience" type="number" min={0} max={70} defaultValue={profile?.years_experience ?? ''} className="mt-1 w-full rounded-md border border-neutral-300 p-2 text-sm" />
                  </label>
                  <label className="text-xs font-semibold text-slate-700">Response time (hours)
                    <input name="responseTimeHours" type="number" min={1} max={168} defaultValue={profile?.response_time_hours ?? 24} className="mt-1 w-full rounded-md border border-neutral-300 p-2 text-sm" />
                  </label>
                  <fieldset className="sm:col-span-2">
                    <legend className="text-xs font-semibold text-slate-700">Delivery</legend>
                    <div className="mt-1 flex flex-wrap gap-3 text-xs">
                      {DELIVERY_MODES.map((mode) => (
                        <label key={mode} className="flex items-center gap-1">
                          <input type="checkbox" name="deliveryModes" value={mode} defaultChecked={(profile?.delivery_modes ?? ['REMOTE']).includes(mode)} /> {mode.toLowerCase()}
                        </label>
                      ))}
                    </div>
                  </fieldset>
                  <div className="sm:col-span-2">
                    <button type="submit" disabled={savingProfile} className="rounded-md bg-orange-600 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">
                      {savingProfile ? 'Saving…' : profile ? 'Save profile' : 'Create provider profile'}
                    </button>
                  </div>
                </form>
              </section>

              <section className="rounded-xl border border-neutral-200 bg-white p-4">
                <h2 className="mb-3 text-sm font-extrabold uppercase tracking-wider text-slate-700">Your listings ({listings.length})</h2>
                {listings.length === 0 ? (
                  <p className="text-sm text-neutral-600">No service listings yet. Publish one below.</p>
                ) : (
                  <ul className="divide-y divide-neutral-200">
                    {listings.map((listing) => (
                      <li key={listing.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                        <div className="min-w-0">
                          <Link href={listing.url} className="font-semibold text-slate-900 hover:underline">{listing.headline || listing.name}</Link>
                          <p className="text-xs text-neutral-600">
                            {listing.currency === 'NGN' ? '₦' : `${listing.currency} `}{Number(listing.price).toLocaleString()} / {listing.pricingUnit.toLowerCase()}
                            {listing.serviceCategory ? ` · ${listing.serviceCategory}` : ''} · {listing.status}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => void setStatus(listing, listing.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE')}
                          className="rounded-md border border-neutral-300 px-3 py-1.5 text-xs font-semibold"
                        >
                          {listing.status === 'ACTIVE' ? 'Pause' : 'Publish'}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <section className="rounded-xl border border-neutral-200 bg-white p-4">
                <h2 className="mb-3 text-sm font-extrabold uppercase tracking-wider text-slate-700">Publish a service listing</h2>
                <p className="mb-3 text-xs text-neutral-600">Requires a provider profile. The listing is a real catalogue product, so checkout, orders and bookings work exactly as they do for other products.</p>
                <p className="mb-3 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">
                  🛡️ <strong>Private Security Hire</strong> is regulated: you need an approved security verification
                  before a security listing can go live, plus its security details.{' '}
                  <Link href="/dashboard/vendor/security" className="font-bold underline">Manage security verification →</Link>
                </p>
                <form onSubmit={createListing} className="grid gap-3 sm:grid-cols-2">
                  <label className="text-xs font-semibold text-slate-700">Title
                    <input name="name" required className="mt-1 w-full rounded-md border border-neutral-300 p-2 text-sm" />
                  </label>
                  <label className="text-xs font-semibold text-slate-700">Headline
                    <input name="headline" className="mt-1 w-full rounded-md border border-neutral-300 p-2 text-sm" />
                  </label>
                  <label className="text-xs font-semibold text-slate-700 sm:col-span-2">Description
                    <textarea name="description" rows={3} className="mt-1 w-full rounded-md border border-neutral-300 p-2 text-sm" />
                  </label>
                  <label className="text-xs font-semibold text-slate-700">Price
                    <input name="price" type="number" min={0} step="0.01" required className="mt-1 w-full rounded-md border border-neutral-300 p-2 text-sm" />
                  </label>
                  <label className="text-xs font-semibold text-slate-700">Pricing unit
                    <select name="pricingUnit" className="mt-1 w-full rounded-md border border-neutral-300 p-2 text-sm">
                      {PRICING_UNITS.map((unit) => <option key={unit} value={unit}>{unit.toLowerCase()}</option>)}
                    </select>
                  </label>
                  <label className="text-xs font-semibold text-slate-700">Service category
                    <select name="serviceCategory" required className="mt-1 w-full rounded-md border border-neutral-300 p-2 text-sm">
                      <option value="">Choose…</option>
                      {SERVICE_CATEGORY_OPTIONS.map((option) => <option key={option.slug} value={option.slug}>{option.label}</option>)}
                    </select>
                  </label>
                  <label className="text-xs font-semibold text-slate-700">Delivery mode
                    <select name="deliveryMode" className="mt-1 w-full rounded-md border border-neutral-300 p-2 text-sm">
                      {DELIVERY_MODES.map((mode) => <option key={mode} value={mode}>{mode.toLowerCase()}</option>)}
                    </select>
                  </label>
                  <label className="text-xs font-semibold text-slate-700">Duration (minutes)
                    <input name="durationMinutes" type="number" min={15} max={480} defaultValue={60} className="mt-1 w-full rounded-md border border-neutral-300 p-2 text-sm" />
                  </label>
                  <label className="text-xs font-semibold text-slate-700">Skills (comma separated)
                    <input name="skills" className="mt-1 w-full rounded-md border border-neutral-300 p-2 text-sm" />
                  </label>
                  <div className="sm:col-span-2">
                    <button type="submit" disabled={savingListing} className="rounded-md bg-orange-600 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">
                      {savingListing ? 'Publishing…' : 'Publish listing'}
                    </button>
                  </div>
                </form>
              </section>
            </>
          )}
        </div>
      </DashboardLayout>
    </ProtectedRoute>
  );
}
