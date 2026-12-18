'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import api from '@/lib/api';
import Loading from '@/components/ui/Loading';
import type { Product, ProductCategory } from '@/types/product.types';
import { SERVICE_CATEGORIES, serviceCategoryForTags } from '@/lib/serviceCategories';
import LocalizedPrice from '@/components/localization/LocalizedPrice';
import SmartImage from '@/components/ui/SmartImage';
import useDetectedCountry from '@/hooks/useDetectedCountry';
import { countryName } from '@/lib/countryDetection';
import { safeStorePath } from '@/lib/safeInternalPath';

function productImage(product: Product) {
  return product.images?.images?.[0];
}

type ProviderVendor = { id: number; name: string; vendor_type?: string; is_verified?: boolean; logo_url?: string | null; what_are_you_selling?: string; store_url?: string };
type ServiceCountry = { id: number; iso2: string; name: string };

const DELIVERY_LABELS = { REMOTE: 'Remote', ONSITE: 'Onsite', HYBRID: 'Remote or onsite' } as const;

export default function ProfessionalServicesDirectory() {
  const detectedCountry = useDetectedCountry();
  const [services, setServices] = useState<Product[]>([]);
  const [providers, setProviders] = useState<ProviderVendor[]>([]);
  const [categoryTree, setCategoryTree] = useState<ProductCategory[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [revision, setRevision] = useState(0);
  const [countries, setCountries] = useState<ServiceCountry[]>([]);
  const [marketScope, setMarketScope] = useState<'local' | 'international'>('local');
  const [countryOverride, setCountryOverride] = useState<string | null>(null);
  const selectedCountry = countryOverride ?? detectedCountry;
  const selectedCountryName = countries.find((country) => country.iso2 === selectedCountry)?.name ?? countryName(selectedCountry);
  const internationalMarket = marketScope === 'international' || !selectedCountry;

  useEffect(() => {
    let active = true;
    api.get('/locations/countries')
      .then((response) => {
        if (!active) return;
        const rows = (response.data?.data ?? []) as ServiceCountry[];
        setCountries(rows.filter((country) => /^[A-Z]{2}$/.test(country.iso2)));
      })
      .catch(() => undefined);
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    const market = marketScope === 'local' && selectedCountry ? { country: selectedCountry } : {};
    // Other Services uses the same Product/service-extension records as the
    // existing catalogue. Local mode resolves ISO2 upstream and applies display
    // rules plus onsite-country matching; International deliberately omits it.
    Promise.all([
      api.get('/search/unified', { params: { entityType: 'service', department: 'services', limit: 100, ...market } })
        .then((response) => (response.data?.data?.services ?? []) as Product[]),
      api.get('/search/unified', { params: { entityType: 'vendor', vendorType: 'SERVICE', limit: 8, ...market } })
        .then((response) => (response.data?.data?.vendors ?? []) as ProviderVendor[])
        .catch(() => [] as ProviderVendor[]),
      api.get('/products/categories', { params: { department: 'services' } }).then((response) => (response.data?.data ?? []) as ProductCategory[]).catch(() => [] as ProductCategory[]),
    ]).then(([listings, vendorList, categories]) => {
      if (!active) return;
      setServices(listings);
      setProviders(vendorList);
      setCategoryTree(categories);
      setLoadError(false);
    }).catch(() => {
      if (active) setLoadError(true);
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [revision, marketScope, selectedCountry]);

  const filteredServices = useMemo(() => selectedCategory === 'all'
    ? services
    : services.filter((service) => serviceCategoryForTags(service.tags).slug === selectedCategory), [selectedCategory, services]);
  const countryOptions = useMemo(() => {
    const options = [...countries];
    if (selectedCountry && !options.some((country) => country.iso2 === selectedCountry)) {
      options.unshift({ id: 0, iso2: selectedCountry, name: countryName(selectedCountry) });
    }
    return options;
  }, [countries, selectedCountry]);

  return (
    <section aria-labelledby="professional-services-heading" className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-primary-700">Other Services · global marketplace</p>
          <h2 id="professional-services-heading" className="mt-1 text-2xl font-black text-slate-900">Find or post a service</h2>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">Discover digital, professional, business, home, technical, consulting, educational, local, personal and specialised services from providers in supported countries worldwide.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/vendor/register?vendorType=SERVICE" className="inline-flex min-h-10 items-center rounded-lg bg-primary-700 px-4 py-2 text-sm font-bold text-white hover:bg-primary-900">Post your service</Link>
          <Link href="/vendor/products/new?type=SERVICE" className="inline-flex min-h-10 items-center rounded-lg border border-slate-300 px-4 py-2 text-sm font-bold text-slate-700 hover:bg-slate-50">Already a provider? List a service</Link>
        </div>
      </div>

      <section aria-label="Service discovery market" className="flex flex-wrap items-end justify-between gap-3 rounded-xl border border-primary-100 bg-primary-50/60 p-4">
        <div className="min-w-0 max-w-2xl">
          <h3 className="text-sm font-extrabold text-slate-900">{internationalMarket ? 'International services' : `Services for ${selectedCountryName}`}</h3>
          <p className="mt-1 text-xs leading-5 text-slate-600">
            {internationalMarket
              ? 'Browsing every service market without an onsite-country filter. Select a country for local discovery.'
              : 'Onsite services match this country. Remote, hybrid and location-unspecified services remain included.'}
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <label className="text-xs font-bold text-slate-700">
            <span className="mb-1 block">Service market</span>
            <select
              aria-label="Service market"
              className="min-h-10 max-w-[16rem] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-800"
              value={internationalMarket ? 'ALL' : selectedCountry}
              onChange={(event) => {
                if (event.target.value === 'ALL') {
                  setMarketScope('international');
                } else {
                  setCountryOverride(event.target.value);
                  setMarketScope('local');
                }
              }}
            >
              <option value="ALL">International — all countries</option>
              {countryOptions.map((country) => <option key={country.iso2} value={country.iso2}>{country.name} ({country.iso2})</option>)}
            </select>
          </label>
          {countryOverride && countryOverride !== detectedCountry && (
            <button type="button" className="min-h-10 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-primary-700 hover:bg-primary-50" onClick={() => { setCountryOverride(null); setMarketScope('local'); }}>
              Use detected country
            </button>
          )}
        </div>
      </section>

      {categoryTree.length > 0 && (
        <div aria-label="Service department categories" className="flex flex-wrap gap-1.5">
          {categoryTree.flatMap((root) => [root, ...((root.children ?? []) as ProductCategory[])]).slice(0, 18).map((category) => (
            <Link
              key={category.id}
              href={`/products?categoryId=${category.id}`}
              className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-[10px] font-bold text-slate-700 transition hover:border-primary-300 hover:text-primary-700"
            >
              {category.name}
            </Link>
          ))}
        </div>
      )}

      {providers.length > 0 && (
        <section aria-label="Service providers" className="rounded-xl border border-slate-200 bg-slate-50 p-4">
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="text-sm font-extrabold text-slate-900">Service providers{internationalMarket ? ' · International' : ` · ${selectedCountryName}`}</h3>
            <Link href="/search?entityType=vendor&vendorType=SERVICE" className="text-[11px] font-bold text-primary-700 hover:underline">All providers →</Link>
          </div>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {providers.map((provider) => {
              const href = safeStorePath(provider.store_url, provider.id);
              const card = <>{provider.logo_url ? <img src={provider.logo_url} alt="" className="h-9 w-9 rounded-full object-cover" /> : <span className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-100" aria-hidden="true">🛠️</span>}<span className="min-w-0"><strong className="block truncate text-xs font-bold text-slate-900">{provider.name}</strong><span className="mt-0.5 block truncate text-[10px] text-slate-500">{provider.is_verified ? '✓ Verified provider' : 'Service provider'}</span></span></>;
              const className = 'flex items-center gap-3 rounded-lg border border-slate-200 bg-white p-3 hover:border-primary-300 hover:shadow-sm';
              return href
                ? <Link key={provider.id} href={href} className={className}>{card}</Link>
                : <article key={provider.id} className={className}>{card}</article>;
            })}
          </div>
        </section>
      )}

      <div aria-label="Filter Other Services by category" className="flex gap-2 overflow-x-auto pb-1">
        <button type="button" aria-pressed={selectedCategory === 'all'} onClick={() => setSelectedCategory('all')} className={`shrink-0 rounded-full border px-4 py-2 text-xs font-bold ${selectedCategory === 'all' ? 'border-primary-700 bg-primary-700 text-white' : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'}`}>All services</button>
        {SERVICE_CATEGORIES.map((category) => (
          <button key={category.slug} type="button" aria-pressed={selectedCategory === category.slug} onClick={() => setSelectedCategory(category.slug)} className={`shrink-0 rounded-full border px-4 py-2 text-xs font-bold ${selectedCategory === category.slug ? 'border-primary-700 bg-primary-700 text-white' : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'}`}>
            <span aria-hidden="true" className="mr-1">{category.icon}</span>{category.label}
          </button>
        ))}
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {SERVICE_CATEGORIES.map((category) => (
          <button key={category.slug} type="button" onClick={() => setSelectedCategory(category.slug)} aria-pressed={selectedCategory === category.slug} className={`flex items-center gap-3 rounded-xl border p-3 text-left transition hover:border-primary-300 hover:bg-slate-50 ${selectedCategory === category.slug ? 'border-primary-500 bg-primary-50/50' : 'border-slate-200'}`}>
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xl" aria-hidden="true">{category.icon}</span>
            <span className="min-w-0"><strong className="block text-sm text-slate-900">{category.label}</strong><span className="mt-0.5 block text-xs leading-5 text-slate-500">{category.description}</span></span>
          </button>
        ))}
      </div>

      <div>
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="text-lg font-extrabold text-slate-900">{selectedCategory === 'all' ? 'Available Other Services' : SERVICE_CATEGORIES.find((category) => category.slug === selectedCategory)?.label}</h3>
          {!loading && <span className="text-xs text-slate-500">{filteredServices.length} listings</span>}
        </div>
        {selectedCategory === 'private-security-hire' && (
          <div className="mb-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
            <strong>Private Security Hire is a regulated category.</strong> Only providers with a verified operating
            licence can trade, bookings are made by quotation, and payment is held in escrow until you confirm completion.{' '}
            <Link href="/services/private-security" className="font-bold underline">Open Private Security Hire →</Link>
          </div>
        )}
        {loading ? <div className="flex justify-center rounded-xl bg-slate-50 p-6"><Loading text="Loading Other Services…" /></div>
          : loadError ? <div role="alert" className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900"><p>Service listings are temporarily unavailable.</p><button type="button" className="mt-2 font-bold underline" onClick={() => setRevision((value) => value + 1)}>Retry</button></div>
            : filteredServices.length ? (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {filteredServices.map((service) => {
                  const category = serviceCategoryForTags(service.tags);
                  const image = productImage(service);
                  const extension = service.service_extension;
                  const delivery = extension?.delivery_mode ? DELIVERY_LABELS[extension.delivery_mode] : null;
                  const location = [extension?.city_name, extension?.state_name, extension?.country_name].filter(Boolean).join(', ');
                  return (
                    <Link key={service.id} href={`/services/${service.id}`} className="group overflow-hidden rounded-xl border border-slate-200 transition hover:-translate-y-0.5 hover:border-primary-300 hover:shadow-md">
                      {image ? <SmartImage src={image} alt="" wrapperClassName="relative block h-36 w-full overflow-hidden bg-slate-100" className="object-cover" loading="lazy" /> : <div className="flex h-24 items-center justify-center bg-slate-50 text-3xl" aria-hidden="true">{category.icon}</div>}
                      <div className="p-4">
                        <span className="text-[10px] font-bold uppercase tracking-wide text-primary-700">{category.label}</span>
                        <h4 className="mt-1 truncate text-base font-extrabold text-slate-900 group-hover:text-primary-700">{service.name}</h4>
                        <p className="mt-1 line-clamp-2 min-h-10 text-xs leading-5 text-slate-600">{service.description || 'Contact this provider for service details.'}</p>
                        {(delivery || location) && <p className="mt-2 truncate text-[11px] font-semibold text-slate-500" title={[delivery, location].filter(Boolean).join(' · ')}>{[delivery, location].filter(Boolean).join(' · ')}</p>}
                        <div className="mt-3 flex items-center justify-between gap-2"><span className="truncate text-xs text-slate-500">{service.vendor?.vendor_profile?.business_name || 'WMPC service provider'}</span><LocalizedPrice amount={service.display_price ?? service.price} currency={service.currency || 'NGN'} className="shrink-0 text-sm font-bold text-slate-900" /></div>
                        <span className="mt-3 inline-flex text-xs font-bold text-primary-700">View service →</span>
                      </div>
                    </Link>
                  );
                })}
              </div>
            ) : <p className="rounded-xl bg-slate-50 p-6 text-center text-sm text-slate-600">No services match this category{marketScope === 'local' ? ` and ${selectedCountryName}` : ''} yet. Try another category{marketScope === 'local' ? ', choose International — all countries,' : ''} or be the first provider to post one.</p>}
      </div>
    </section>
  );
}
