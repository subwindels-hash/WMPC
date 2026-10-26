'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import PublicFeaturePage from '@/components/layout/PublicFeaturePage';
import api from '@/lib/api';
import { providerTypeLabel, verificationLabel } from '@/lib/pharmacy';

interface ProviderDetail {
  slug: string;
  display_name: string;
  provider_types: string[];
  primary_type: string;
  public_summary?: string | null;
  country: string;
  operating_countries: string[];
  offers_delivery: boolean;
  offers_pickup: boolean;
  accepts_prescriptions: boolean;
  verification_level: string;
  verified_at?: string | null;
  capabilities: string[];
  published_medicines: number;
  services: {
    service_uid: string;
    service_type: string;
    title: string;
    description?: string | null;
    delivery_mode: string;
    country_code: string;
    city?: string | null;
    price?: number | string | null;
    currency: string;
    duration_minutes?: number | null;
  }[];
}

export default function PharmacyProviderDetailPage() {
  const params = useParams<{ slug: string }>();
  const [provider, setProvider] = useState<ProviderDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    api.get(`/pharmacy/providers/${params.slug}`)
      .then((response) => { if (!cancelled) setProvider(response.data?.data ?? null); })
      .catch((err) => {
        if (!cancelled) {
          setProvider(null);
          setError(err?.response?.data?.error?.message ?? 'This provider is not published.');
        }
      })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [params.slug]);

  return (
    <PublicFeaturePage
      path="/pharmacy"
      eyebrow="Pharmacy & Healthcare · Verified provider"
      title={provider?.display_name ?? 'Provider'}
      description={provider?.public_summary ?? 'A healthcare provider whose licences WMPC has reviewed.'}
      actions={<Link href="/pharmacy/providers" className="rounded-lg bg-white px-5 py-2.5 text-xs font-bold text-slate-950 ring-1 ring-slate-300 hover:bg-[#E5E7EB]">All providers</Link>}
    >
      {loading && <div className="h-32 animate-pulse rounded-2xl bg-slate-100" />}

      {!loading && error && (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-5 text-sm text-amber-900">
          <p className="font-extrabold">This provider is not published</p>
          <p className="mt-1 text-xs">{error}</p>
          <p className="mt-2 text-xs">A provider page is public only while verification is complete and every mandatory licence is valid.</p>
        </div>
      )}

      {!loading && provider && (
        <div className="space-y-4">
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                  ✅ {verificationLabel(provider.verification_level)}
                </span>
                <p className="mt-2 text-xs text-slate-600">{provider.provider_types.map(providerTypeLabel).join(' · ')}</p>
              </div>
              <div className="text-left text-[11px] text-slate-600 sm:text-right">
                <p>Registered in {provider.country}</p>
                <p>Serves {provider.operating_countries.join(', ')}</p>
                {provider.verified_at && <p>Verified {new Date(provider.verified_at).toLocaleDateString()}</p>}
              </div>
            </div>
            <div className="mt-3 flex flex-wrap gap-1 text-[10px]">
              {provider.accepts_prescriptions && <span className="rounded-full bg-amber-100 px-2 py-0.5 font-bold text-amber-900">Accepts prescriptions</span>}
              {provider.offers_delivery && <span className="rounded-full bg-slate-100 px-2 py-0.5 text-slate-700">Delivery</span>}
              {provider.offers_pickup && <span className="rounded-full bg-slate-100 px-2 py-0.5 text-slate-700">Pickup</span>}
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-slate-700">{provider.published_medicines} published medicines</span>
            </div>
            <p className="mt-3 text-[10px] leading-4 text-slate-500">
              Verification means WMPC reviewed the licences and permits this provider type requires. It is not an endorsement of any clinical outcome.
            </p>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-base font-extrabold text-slate-900">Healthcare services</h2>
            {provider.services.length === 0 ? (
              <p className="mt-2 text-xs text-slate-600">No clinical services are published right now.</p>
            ) : (
              <ul className="mt-3 grid gap-3 sm:grid-cols-2">
                {provider.services.map((service) => (
                  <li key={service.service_uid} className="rounded-xl border border-slate-200 p-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700">{service.service_type.replace(/_/g, ' ')}</span>
                      <span className="text-[10px] text-slate-500">{service.delivery_mode.replace(/_/g, ' ')}</span>
                    </div>
                    <h3 className="mt-2 text-sm font-extrabold text-slate-900">{service.title}</h3>
                    {service.description && <p className="mt-1 text-[11px] leading-5 text-slate-600">{service.description}</p>}
                    <p className="mt-2 text-[11px] text-slate-700">
                      {service.price != null ? `${service.currency} ${Number(service.price).toFixed(2)}` : 'Price on request'}
                      {service.duration_minutes ? ` · ${service.duration_minutes} min` : ''}
                      {service.city ? ` · ${service.city}` : ''}
                    </p>
                    <Link href={`/pharmacy/services?country=${service.country_code}`} className="mt-2 inline-block text-[11px] font-bold text-primary-700 hover:underline">
                      Book →
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-base font-extrabold text-slate-900">Medicines from this provider</h2>
            <p className="mt-1 text-xs text-slate-600">Published medicines only, filtered by country availability.</p>
            <Link
              href={`/pharmacy?country=${provider.operating_countries[0] ?? 'NG'}`}
              className="mt-3 inline-block rounded-lg bg-primary-700 px-4 py-2 text-[11px] font-bold text-white"
            >
              Browse the pharmacy catalogue
            </Link>
          </section>
        </div>
      )}
    </PublicFeaturePage>
  );
}
