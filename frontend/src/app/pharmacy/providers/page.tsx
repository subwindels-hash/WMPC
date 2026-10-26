'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import PublicFeaturePage from '@/components/layout/PublicFeaturePage';
import api from '@/lib/api';
import { countryName } from '@/lib/countryDetection';
import { providerTypeLabel, verificationLabel } from '@/lib/pharmacy';

interface Provider {
  public_slug: string;
  display_name: string;
  provider_types: string[];
  primary_type: string;
  public_summary?: string | null;
  operating_countries: string[];
  verification_level: string;
  verified_at?: string | null;
  offers_delivery: boolean;
  offers_pickup: boolean;
  accepts_prescriptions: boolean;
}

const TYPES: { value: string; label: string }[] = [
  { value: '', label: 'All provider types' },
  { value: 'PHARMACY', label: providerTypeLabel('PHARMACY') },
  { value: 'CLINIC', label: providerTypeLabel('CLINIC') },
  { value: 'DOCTOR', label: providerTypeLabel('DOCTOR') },
  { value: 'PHARMACIST', label: providerTypeLabel('PHARMACIST') },
  { value: 'DISTRIBUTOR', label: providerTypeLabel('DISTRIBUTOR') },
  { value: 'EQUIPMENT_VENDOR', label: providerTypeLabel('EQUIPMENT_VENDOR') },
];

export default function PharmacyProvidersPage() {
  const search = useSearchParams();
  const [country, setCountry] = useState((search.get('country') ?? 'NG').toUpperCase());
  const [type, setType] = useState('');
  const [q, setQ] = useState('');
  const [providers, setProviders] = useState<Provider[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setCountry((search.get('country') ?? 'NG').toUpperCase());
  }, [search]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    const params: Record<string, string | number> = { country, limit: 40 };
    if (type) params.type = type;
    if (q.trim()) params.q = q.trim();
    api.get('/pharmacy/providers', { params })
      .then((response) => { if (!cancelled) setProviders(response.data?.data ?? []); })
      .catch((err) => {
        if (!cancelled) {
          setProviders([]);
          setError(err?.response?.data?.error?.message ?? 'Provider directory unavailable.');
        }
      })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [country, type, q]);

  return (
    <PublicFeaturePage
      path="/pharmacy"
      eyebrow="Pharmacy & Healthcare · Verified providers"
      title="Pharmacies, clinics and verified medical providers"
      description="Only providers whose licences and permits WMPC has reviewed appear here. Verification is a review state, not a badge anyone can buy."
      actions={<Link href="/pharmacy" className="rounded-lg bg-white px-5 py-2.5 text-xs font-bold text-slate-950 ring-1 ring-slate-300 hover:bg-[#E5E7EB]">Back to pharmacy</Link>}
    >
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-end gap-3">
          <label className="text-[11px] font-bold text-slate-700">
            Country
            <input
              className="mt-1 block rounded-lg border border-slate-300 px-3 py-2 text-xs uppercase"
              maxLength={2}
              value={country}
              onChange={(event) => setCountry(event.target.value.toUpperCase())}
            />
          </label>
          <label className="text-[11px] font-bold text-slate-700">
            Provider type
            <select className="mt-1 block rounded-lg border border-slate-300 px-3 py-2 text-xs" value={type} onChange={(event) => setType(event.target.value)}>
              {TYPES.map((item) => <option key={item.value || 'ALL'} value={item.value}>{item.label}</option>)}
            </select>
          </label>
          <label className="flex-1 text-[11px] font-bold text-slate-700">
            Search
            <input
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              placeholder="Pharmacy, clinic or doctor name"
              value={q}
              onChange={(event) => setQ(event.target.value)}
            />
          </label>
        </div>
        <p className="mt-3 text-[11px] text-slate-600">
          Showing reviewed providers serving {countryName(country)}. Providers whose licences lapse are removed automatically until renewed.
        </p>
      </section>

      {error && (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-900">{error}</div>
      )}

      {loading ? (
        <div className="h-32 animate-pulse rounded-2xl bg-slate-100" />
      ) : providers.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center">
          <p className="text-sm font-extrabold text-slate-900">No verified providers listed for {countryName(country)} yet</p>
          <p className="mx-auto mt-2 max-w-xl text-xs leading-5 text-slate-600">
            WMPC does not invent pharmacies or clinicians. If your business is licensed here, you can apply and complete verification, and your listing will appear once the review is finished.
          </p>
          <Link href="/pharmacy/apply" className="mt-3 inline-block rounded-lg bg-primary-700 px-4 py-2 text-[11px] font-bold text-white">Apply for verification</Link>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {providers.map((provider) => (
            <article key={provider.public_slug} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                  ✅ {verificationLabel(provider.verification_level)}
                </span>
                <span className="text-[10px] text-slate-500">{providerTypeLabel(provider.primary_type)}</span>
              </div>
              <h2 className="mt-2 text-sm font-extrabold text-slate-900">{provider.display_name}</h2>
              {provider.public_summary && <p className="mt-1 text-[11px] leading-5 text-slate-600">{provider.public_summary}</p>}
              <p className="mt-2 text-[11px] text-slate-600">
                Serves {provider.operating_countries.join(', ')}
              </p>
              <div className="mt-2 flex flex-wrap gap-1 text-[10px]">
                {provider.accepts_prescriptions && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-amber-900">Accepts prescriptions</span>}
                {provider.offers_delivery && <span className="rounded-full bg-slate-100 px-2 py-0.5 text-slate-700">Delivery</span>}
                {provider.offers_pickup && <span className="rounded-full bg-slate-100 px-2 py-0.5 text-slate-700">Pickup</span>}
              </div>
              <Link href={`/pharmacy/providers/${provider.public_slug}`} className="mt-3 inline-block text-[11px] font-bold text-primary-700 hover:underline">
                View provider →
              </Link>
            </article>
          ))}
        </div>
      )}

      <p className="text-[10px] leading-5 text-slate-500">
        WMPC is a marketplace. It does not practise medicine, prescribe, or dispense. Clinical services are delivered by the independently licensed provider named on each listing.
      </p>
    </PublicFeaturePage>
  );
}
