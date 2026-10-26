'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import PublicFeaturePage from '@/components/layout/PublicFeaturePage';
import api from '@/lib/api';
import useDetectedCountry from '@/hooks/useDetectedCountry';
import { REGISTRATION_COUNTRIES } from '@/lib/countries';
import { countryName, flagEmoji } from '@/lib/countryDetection';
import { availabilityBanner, medicineTypeLabel, providerTypeLabel, verificationLabel, type AvailabilityDecision } from '@/lib/pharmacy';

interface Category {
  slug: string;
  label: string;
  icon: string;
  description: string;
}

interface Medicine {
  productId: number;
  name: string;
  price: number | string;
  currency: string;
  inStock: boolean;
  medicineType: string;
  genericName?: string | null;
  strength?: string | null;
  dosageForm?: string | null;
  packageSize?: string | null;
  prescriptionRequired: boolean;
  controlled: boolean;
  nearestExpiry?: string | null;
  provider: { slug: string; name: string; verificationLevel: string };
}

interface Provider {
  public_slug: string;
  display_name: string;
  provider_types: string[];
  primary_type: string;
  public_summary?: string | null;
  operating_countries: string[];
  verification_level: string;
  offers_delivery: boolean;
  offers_pickup: boolean;
  accepts_prescriptions: boolean;
}

interface Service {
  serviceUid: string;
  title: string;
  serviceType: string;
  description?: string | null;
  price?: number | string | null;
  currency: string;
  city?: string | null;
  provider: { slug: string; name: string; verificationLevel: string };
}

const MEDICINE_FILTERS = ['', 'PRESCRIPTION', 'OTC', 'VITAMIN', 'MEDICAL_DEVICE', 'FIRST_AID', 'MEDICAL_SUPPLY'];

function money(value: number | string | null | undefined, currency = 'NGN') {
  if (value == null) return 'Price on request';
  const amount = Number(value);
  if (!Number.isFinite(amount)) return 'Price on request';
  try {
    return new Intl.NumberFormat(undefined, { style: 'currency', currency, maximumFractionDigits: 2 }).format(amount);
  } catch {
    return `${currency} ${amount.toFixed(2)}`;
  }
}

export default function PharmacyPage() {
  const detected = useDetectedCountry();
  const [country, setCountry] = useState('NG');
  const [decision, setDecision] = useState<AvailabilityDecision | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [disclosures, setDisclosures] = useState<Record<string, string>>({});
  const [medicines, setMedicines] = useState<Medicine[]>([]);
  const [providers, setProviders] = useState<Provider[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [q, setQ] = useState('');
  const [medicineType, setMedicineType] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (detected) setCountry(detected.toUpperCase());
  }, [detected]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    api.get('/pharmacy/availability', { params: { country } })
      .then((response) => {
        if (cancelled) return;
        const data = response.data?.data;
        setDecision({
          allowed: Boolean(data?.capabilities?.pharmacy?.allowed),
          code: data?.capabilities?.pharmacy?.code ?? 'UNKNOWN',
          reason: data?.capabilities?.pharmacy?.reason ?? 'Availability could not be confirmed.',
          regionConfigured: Boolean(data?.configured),
        });
      })
      .catch(() => {
        if (!cancelled) {
          setDecision({
            allowed: false,
            code: 'UNAVAILABLE',
            reason: 'We could not confirm healthcare availability for this country.',
            regionConfigured: false,
          });
        }
      })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [country]);

  useEffect(() => {
    let cancelled = false;
    api.get('/pharmacy', { params: { country } })
      .then((response) => {
        if (cancelled) return;
        setCategories(response.data?.data?.categories ?? []);
        setDisclosures(response.data?.data?.disclosures ?? {});
      })
      .catch(() => { if (!cancelled) setCategories([]); });
    return () => { cancelled = true; };
  }, [country]);

  useEffect(() => {
    if (!decision?.allowed) {
      setMedicines([]);
      setProviders([]);
      setServices([]);
      return;
    }
    let cancelled = false;
    const params: Record<string, string | number> = { country, limit: 12 };
    if (q.trim()) params.q = q.trim();
    if (medicineType) params.medicineType = medicineType;
    Promise.allSettled([
      api.get('/pharmacy/medicines', { params }),
      api.get('/pharmacy/providers', { params: { country, limit: 6 } }),
      api.get('/pharmacy/services', { params: { country, limit: 6 } }),
    ]).then(([medicinesResult, providersResult, servicesResult]) => {
      if (cancelled) return;
      if (medicinesResult.status === 'fulfilled') setMedicines(medicinesResult.value.data?.data ?? []);
      if (providersResult.status === 'fulfilled') setProviders(providersResult.value.data?.data ?? []);
      if (servicesResult.status === 'fulfilled') setServices(servicesResult.value.data?.data ?? []);
    });
    return () => { cancelled = true; };
  }, [decision?.allowed, country, q, medicineType]);

  const banner = useMemo(() => availabilityBanner(decision), [decision]);

  return (
    <PublicFeaturePage
      path="/pharmacy"
      eyebrow="Pharmacy & Healthcare · Regulated marketplace"
      actions={
        <>
          <Link href="/pharmacy/prescriptions" className="rounded-lg bg-white px-5 py-2.5 text-xs font-bold text-slate-950 transition hover:bg-[#E5E7EB]">
            My prescriptions
          </Link>
          <Link href="/pharmacy/apply" className="rounded-lg bg-[#232F3E] px-5 py-2.5 text-xs font-bold text-white transition hover:bg-[#37475A]">
            Are you a pharmacy or clinic?
          </Link>
        </>
      }
    >
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-extrabold text-slate-900">Availability in your country</h2>
            <p className="mt-1 text-xs text-slate-600">
              WMPC enables pharmacy sales country by country only after the licensing, prescription and data-protection rules have been reviewed.
            </p>
          </div>
          <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
            Country
            <select
              aria-label="Healthcare country"
              className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
              value={country}
              onChange={(event) => setCountry(event.target.value)}
            >
              {REGISTRATION_COUNTRIES.map((item) => (
                <option key={item.code} value={item.code}>{item.name}</option>
              ))}
            </select>
          </label>
        </div>
        <div
          className={`mt-4 rounded-xl border p-4 text-sm ${
            banner.tone === 'available'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : banner.tone === 'unavailable'
                ? 'border-amber-300 bg-amber-50 text-amber-900'
                : 'border-slate-200 bg-slate-50 text-slate-700'
          }`}
          role="status"
        >
          <p className="font-extrabold">
            {flagEmoji(country)} {countryName(country)} · {banner.title}
          </p>
          <p className="mt-1 text-xs leading-5">{banner.detail}</p>
          {decision?.code && <p className="mt-2 text-[10px] font-mono text-slate-500">Reference: {decision.code}</p>}
        </div>
      </section>

      <section aria-labelledby="pharmacy-categories" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 id="pharmacy-categories" className="text-base font-extrabold text-slate-900">Shop by healthcare category</h2>
        <p className="mt-1 text-xs text-slate-600">
          Every category shows only products and services that are lawful and verified in the selected country.
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {(categories.length ? categories : []).map((category) => (
            <article key={category.slug} className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
              <span className="text-xl" aria-hidden="true">{category.icon}</span>
              <h3 className="mt-2 text-sm font-extrabold text-slate-900">{category.label}</h3>
              <p className="mt-1 text-[11px] leading-5 text-slate-600">{category.description}</p>
              {category.slug === 'verified-providers' && (
                <Link href={`/pharmacy/providers?country=${country}`} className="mt-2 inline-block text-[11px] font-bold text-primary-700 hover:underline">
                  Browse verified providers →
                </Link>
              )}
              {category.slug === 'healthcare-services' && (
                <Link href={`/pharmacy/services?country=${country}`} className="mt-2 inline-block text-[11px] font-bold text-primary-700 hover:underline">
                  See healthcare services →
                </Link>
              )}
            </article>
          ))}
          {categories.length === 0 && (
            <p className="text-xs text-slate-500">Categories load with the availability check.</p>
          )}
        </div>
      </section>

      {decision?.allowed && (
        <>
          <section aria-labelledby="pharmacy-medicines" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 id="pharmacy-medicines" className="text-base font-extrabold text-slate-900">Medicines and health products</h2>
                <p className="mt-1 text-xs text-slate-600">Published listings from verified providers only. Prescription items require an approved prescription at checkout.</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <input
                  aria-label="Search medicines"
                  className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  placeholder="Search medicine, brand or ingredient"
                  value={q}
                  onChange={(event) => setQ(event.target.value)}
                />
                <select
                  aria-label="Medicine type"
                  className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  value={medicineType}
                  onChange={(event) => setMedicineType(event.target.value)}
                >
                  {MEDICINE_FILTERS.map((type) => (
                    <option key={type || 'ALL'} value={type}>{type ? medicineTypeLabel(type) : 'All types'}</option>
                  ))}
                </select>
              </div>
            </div>

            {loading ? (
              <div className="mt-4 h-24 animate-pulse rounded-xl bg-slate-100" />
            ) : medicines.length === 0 ? (
              <p className="mt-4 rounded-xl bg-slate-50 p-4 text-sm text-slate-600">
                No published healthcare listings match your search in {countryName(country)} yet. Verified providers publish here after review.
              </p>
            ) : (
              <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {medicines.map((medicine) => (
                  <article key={medicine.productId} className="flex flex-col rounded-xl border border-slate-200 p-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700">
                        {medicineTypeLabel(medicine.medicineType)}
                      </span>
                      <span className={`text-[10px] font-bold ${medicine.inStock ? 'text-emerald-700' : 'text-amber-700'}`}>
                        {medicine.inStock ? 'In stock' : 'Unavailable'}
                      </span>
                    </div>
                    <h3 className="mt-2 text-sm font-extrabold text-slate-900">{medicine.name}</h3>
                    <p className="text-[11px] text-slate-600">
                      {[medicine.genericName, medicine.strength, medicine.dosageForm, medicine.packageSize].filter(Boolean).join(' · ') || 'Product information on the product page'}
                    </p>
                    <p className="mt-2 text-sm font-extrabold text-slate-900">{money(medicine.price, medicine.currency)}</p>
                    <p className="mt-1 text-[11px] text-slate-500">
                      {medicine.provider.name} · {verificationLabel(medicine.provider.verificationLevel)}
                    </p>
                    {medicine.prescriptionRequired && (
                      <p className="mt-2 rounded-lg bg-amber-50 px-2 py-1 text-[10px] font-semibold text-amber-900">
                        Prescription required — pharmacist review before dispatch
                      </p>
                    )}
                    <Link
                      href={`/pharmacy/medicines/${medicine.productId}?country=${country}`}
                      className="mt-3 rounded-lg bg-primary-700 px-3 py-2 text-center text-[11px] font-bold text-white hover:bg-primary-700"
                    >
                      View product
                    </Link>
                  </article>
                ))}
              </div>
            )}
          </section>

          <section className="grid gap-4 lg:grid-cols-2">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-extrabold text-slate-900">Verified pharmacies & providers</h2>
                <Link href={`/pharmacy/providers?country=${country}`} className="text-[11px] font-bold text-primary-700 hover:underline">See all →</Link>
              </div>
              {providers.length === 0 ? (
                <p className="mt-3 rounded-xl bg-slate-50 p-3 text-xs text-slate-600">No verified providers are published for {countryName(country)} yet.</p>
              ) : (
                <ul className="mt-3 space-y-2">
                  {providers.map((provider) => (
                    <li key={provider.public_slug}>
                      <Link href={`/pharmacy/providers/${provider.public_slug}`} className="block rounded-xl border border-slate-200 p-3 hover:border-slate-400">
                        <p className="text-sm font-extrabold text-slate-900">{provider.display_name}</p>
                        <p className="text-[11px] text-slate-600">
                          {providerTypeLabel(provider.primary_type)} · {verificationLabel(provider.verification_level)}
                          {provider.offers_delivery ? ' · Delivery' : ''}{provider.offers_pickup ? ' · Pickup' : ''}
                        </p>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-extrabold text-slate-900">Healthcare services</h2>
                <Link href={`/pharmacy/services?country=${country}`} className="text-[11px] font-bold text-primary-700 hover:underline">See all →</Link>
              </div>
              {services.length === 0 ? (
                <p className="mt-3 rounded-xl bg-slate-50 p-3 text-xs text-slate-600">
                  No clinical services are published for {countryName(country)} yet. Wellness sellers are never presented as licensed clinicians.
                </p>
              ) : (
                <ul className="mt-3 space-y-2">
                  {services.map((service) => (
                    <li key={service.serviceUid} className="rounded-xl border border-slate-200 p-3">
                      <p className="text-sm font-extrabold text-slate-900">{service.title}</p>
                      <p className="text-[11px] text-slate-600">
                        {service.provider.name} · {service.serviceType.replace(/_/g, ' ').toLowerCase()} · {money(service.price, service.currency)}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>
        </>
      )}

      <section className="rounded-2xl border border-slate-200 bg-[#E5E7EB] p-5">
        <h2 className="text-sm font-extrabold text-slate-900">How WMPC keeps this lawful and safe</h2>
        <ul className="mt-3 grid gap-2 text-xs leading-5 text-slate-700 sm:grid-cols-2">
          <li>✅ Providers become visible only after WMPC reviews the licences and permits required for their type.</li>
          <li>📋 Prescription-only medicines require a valid prescription and a licensed pharmacist’s review — checkout cannot skip it.</li>
          <li>🔒 Prescriptions and health documents are encrypted and readable only by you and authorised clinical staff.</li>
          <li>🌍 A country is enabled only after its rules are reviewed; unavailable countries are stated plainly, not faked.</li>
        </ul>
        {disclosures.marketplaceRole && (
          <p className="mt-3 text-[11px] leading-5 text-slate-600">
            {disclosures.marketplaceRole} {disclosures.prescriptionPolicy}
          </p>
        )}
        <div className="mt-3 flex flex-wrap gap-3 text-[11px] font-bold">
          <Link href="/pharmacy/prescriptions" className="text-primary-700 hover:underline">Upload a prescription</Link>
          <Link href="/pharmacy/support" className="text-primary-700 hover:underline">Report a safety concern</Link>
          <Link href="/pharmacy/apply" className="text-primary-700 hover:underline">Apply as a healthcare provider</Link>
        </div>
      </section>
    </PublicFeaturePage>
  );
}
