'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import api from '@/lib/api';
import SmartImage from '@/components/ui/SmartImage';

/**
 * Professional service provider profile.
 *
 * Reads GET /professional-services/profiles/:userId — the same authoritative
 * record search ranks and the AI assistant grounds its answers in. Credentials,
 * portfolio, packages and prices are never invented here.
 */

interface ProviderProfile {
  userId: number;
  displayName: string;
  headline: string;
  bio: string | null;
  categories: string[];
  skills: string[];
  languages: string[];
  yearsExperience: number | null;
  hourlyRate: number | null;
  currency: string;
  providerKind: string;
  deliveryModes: string[];
  location: { country: string | null; state: string | null; city: string | null };
  serviceRadiusKm: number | null;
  credentials: Array<{ title: string; issuer?: string | null; year?: number | null; verified?: boolean }>;
  verifiedCredentialCount: number;
  portfolio: Array<{ title?: string; description?: string | null; image?: string | null; url?: string | null }>;
  nextAvailable: string | null;
  responseTimeHours: number;
  isVerified: boolean;
  verificationStatus: string;
  rating: number;
  ratingCount: number;
  completedJobs: number;
  storeUrl: string;
  businessName: string;
  businessVerified: boolean;
  listings: Array<{ id: number; name: string; headline: string; price: number; currency: string; pricingUnit: string; category: string | null; url: string; image: string | null }>;
}

function money(value: number, currency: string) {
  return `${currency === 'NGN' ? '₦' : `${currency} `}${Number(value).toLocaleString()}`;
}

export default function ServiceProviderPage() {
  const params = useParams<{ userId: string }>();
  const userId = Number(params?.userId);
  const [profile, setProfile] = useState<ProviderProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    if (!Number.isSafeInteger(userId) || userId <= 0) { setError('This provider link is not valid.'); setLoading(false); return; }
    let cancelled = false;
    setLoading(true); setError(null);
    api.get(`/professional-services/profiles/${userId}`)
      .then((res) => { if (!cancelled) setProfile(res.data?.data ?? null); })
      .catch(() => { if (!cancelled) setError('We could not load this provider right now.'); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [userId, revision]);

  if (loading) return <main className="mx-auto max-w-4xl px-4 py-10"><p role="status" className="text-sm text-neutral-600">Loading provider…</p></main>;
  if (error || !profile) {
    return (
      <main className="mx-auto max-w-4xl px-4 py-10">
        <div role="alert" className="rounded-xl border border-neutral-200 bg-white p-6">
          <p className="text-sm text-neutral-800">{error || 'Provider not found.'}</p>
          <div className="mt-4 flex gap-3">
            <button type="button" onClick={() => setRevision((value) => value + 1)} className="rounded-md bg-orange-600 px-4 py-2 text-sm font-semibold text-white">Retry</button>
            <Link href="/search" className="rounded-md border border-neutral-300 px-4 py-2 text-sm font-semibold">Back to search</Link>
          </div>
        </div>
      </main>
    );
  }

  const place = [profile.location.city, profile.location.state, profile.location.country].filter(Boolean).join(', ');

  return (
    <main className="mx-auto max-w-4xl px-4 py-8">
      <nav aria-label="Breadcrumb" className="mb-4 text-xs text-neutral-500">
        <Link href="/search" className="hover:underline">Search</Link> / <span>Service provider</span>
      </nav>

      <header className="rounded-xl border border-neutral-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-2xl font-extrabold text-slate-900">{profile.businessName || profile.displayName}</h1>
            <p className="mt-1 text-sm text-neutral-700">{profile.headline}</p>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-neutral-600">
              {profile.isVerified && <span className="rounded-full bg-emerald-100 px-2 py-0.5 font-bold text-emerald-800">✓ Verified provider</span>}
              <span className="rounded-full bg-neutral-100 px-2 py-0.5 font-semibold">{profile.providerKind.replace(/_/g, ' ').toLowerCase()}</span>
              {place && <span>{place}</span>}
              {profile.rating > 0 && <span>★ {profile.rating.toFixed(1)} ({profile.ratingCount})</span>}
              {profile.completedJobs > 0 && <span>{profile.completedJobs} completed jobs</span>}
              <span>Responds in ~{profile.responseTimeHours}h</span>
              {profile.nextAvailable && <span className="font-semibold text-emerald-800">Next available {new Date(profile.nextAvailable).toLocaleDateString()}</span>}
            </div>
          </div>
          <div className="flex flex-wrap gap-2 text-xs">
            <Link href={profile.storeUrl} className="rounded-md border border-neutral-300 px-3 py-1.5 font-semibold">Visit store</Link>
          </div>
        </div>
        {profile.bio && <p className="mt-4 whitespace-pre-line text-sm leading-6 text-neutral-700">{profile.bio}</p>}
      </header>

      <section aria-label="Service packages" className="mt-6">
        <h2 className="text-sm font-extrabold uppercase tracking-wider text-slate-700">Services &amp; prices ({profile.listings.length})</h2>
        {profile.listings.length === 0 ? (
          <p className="mt-2 text-sm text-neutral-600">This provider has no published service listings right now.</p>
        ) : (
          <ul className="mt-2 grid gap-3 sm:grid-cols-2">
            {profile.listings.map((listing) => (
              <li key={listing.id} className="flex flex-col justify-between rounded-lg border border-neutral-200 bg-white p-3">
                <div>
                  <p className="text-sm font-bold text-slate-900">{listing.headline}</p>
                  <p className="mt-1 text-xs text-neutral-600">{money(listing.price, listing.currency)} / {listing.pricingUnit.toLowerCase()}{listing.category ? ` · ${listing.category}` : ''}</p>
                </div>
                <Link href={listing.url} className="mt-2 text-xs font-bold text-orange-800 hover:underline">View &amp; book →</Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      {profile.credentials.length > 0 && (
        <section aria-label="Credentials" className="mt-6">
          <h2 className="text-sm font-extrabold uppercase tracking-wider text-slate-700">Credentials ({profile.verifiedCredentialCount} verified)</h2>
          <ul className="mt-2 space-y-1 text-sm text-neutral-700">
            {profile.credentials.map((credential, index) => (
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

      {profile.portfolio.length > 0 && (
        <section aria-label="Portfolio" className="mt-6">
          <h2 className="text-sm font-extrabold uppercase tracking-wider text-slate-700">Portfolio</h2>
          <ul className="mt-2 grid gap-3 sm:grid-cols-3">
            {profile.portfolio.map((item, index) => (
              <li key={`${item.title ?? 'work'}-${index}`} className="rounded-lg border border-neutral-200 bg-white p-3">
                {item.image && <SmartImage src={item.image} alt={item.title ?? 'Portfolio item'} wrapperClassName="relative mb-2 block h-28 w-full overflow-hidden rounded" className="object-cover" />}
                <p className="text-sm font-semibold text-slate-900">{item.title ?? 'Work sample'}</p>
                {item.description && <p className="mt-1 text-xs text-neutral-600">{item.description}</p>}
                {item.url && <a href={item.url} target="_blank" rel="noreferrer noopener" className="mt-1 inline-block text-xs font-bold text-orange-800 hover:underline">View work →</a>}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-label="Skills and coverage" className="mt-6 grid gap-4 sm:grid-cols-2">
        <div>
          <h2 className="text-sm font-extrabold uppercase tracking-wider text-slate-700">Skills</h2>
          <ul className="mt-2 flex flex-wrap gap-2">
            {profile.skills.length === 0 && <li className="text-xs text-neutral-600">No skills listed.</li>}
            {profile.skills.map((skill) => <li key={skill} className="rounded-full bg-neutral-100 px-3 py-1 text-xs text-neutral-700">{skill}</li>)}
          </ul>
        </div>
        <div>
          <h2 className="text-sm font-extrabold uppercase tracking-wider text-slate-700">Coverage</h2>
          <ul className="mt-2 space-y-1 text-xs text-neutral-700">
            {profile.deliveryModes.length > 0 && <li>Delivery: {profile.deliveryModes.map((mode) => mode.toLowerCase()).join(', ')}</li>}
            {profile.serviceRadiusKm != null && <li>Service radius: {profile.serviceRadiusKm} km</li>}
            {profile.languages.length > 0 && <li>Languages: {profile.languages.join(', ')}</li>}
            {profile.yearsExperience != null && <li>{profile.yearsExperience} years of experience</li>}
            {profile.hourlyRate != null && <li>Hourly rate: {money(profile.hourlyRate, profile.currency)}</li>}
          </ul>
        </div>
      </section>
    </main>
  );
}
