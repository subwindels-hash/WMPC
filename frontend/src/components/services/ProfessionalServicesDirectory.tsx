'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import api from '@/lib/api';
import Loading from '@/components/ui/Loading';
import type { Product } from '@/types/product.types';
import { SERVICE_CATEGORIES, serviceCategoryForTags } from '@/lib/serviceCategories';
import { formatNaira } from '@/lib/constants';
import SmartImage from '@/components/ui/SmartImage';

function productImage(product: Product) {
  return product.images?.images?.[0];
}

export default function ProfessionalServicesDirectory() {
  const [services, setServices] = useState<Product[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all(['SERVICE', 'BOOKING'].map((productType) =>
      api.get('/products', { params: { productType, limit: 100 } }).then((response) => response.data?.data ?? []),
    )).then((results) => {
      if (!active) return;
      const merged = results.flat() as Product[];
      setServices(merged.filter((product) => ['SERVICE', 'BOOKING'].includes(String(product.product_type).toUpperCase())));
      setLoadError(false);
    }).catch(() => {
      if (active) setLoadError(true);
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [revision]);

  const filteredServices = useMemo(() => selectedCategory === 'all'
    ? services
    : services.filter((service) => serviceCategoryForTags(service.tags).slug === selectedCategory), [selectedCategory, services]);

  return (
    <section aria-labelledby="professional-services-heading" className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-primary-700">Professional services marketplace</p>
          <h2 id="professional-services-heading" className="mt-1 text-2xl font-black text-slate-900">Find or post a service</h2>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">Browse by the kind of work you need. Service providers can publish in the category that best matches what they offer.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/vendor/register?vendorType=SERVICE" className="inline-flex min-h-10 items-center rounded-lg bg-primary-700 px-4 py-2 text-sm font-bold text-white hover:bg-primary-900">Post your service</Link>
          <Link href="/vendor/products/new?type=SERVICE" className="inline-flex min-h-10 items-center rounded-lg border border-slate-300 px-4 py-2 text-sm font-bold text-slate-700 hover:bg-slate-50">Already a provider? List a service</Link>
        </div>
      </div>

      <div aria-label="Filter professional services by category" className="flex gap-2 overflow-x-auto pb-1">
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
          <h3 className="text-lg font-extrabold text-slate-900">{selectedCategory === 'all' ? 'Published services' : SERVICE_CATEGORIES.find((category) => category.slug === selectedCategory)?.label}</h3>
          {!loading && <span className="text-xs text-slate-500">{filteredServices.length} listings</span>}
        </div>
        {selectedCategory === 'private-security-hire' && (
          <div className="mb-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
            <strong>Private Security Hire is a regulated category.</strong> Only providers with a verified operating
            licence can trade, bookings are made by quotation, and payment is held in escrow until you confirm completion.{' '}
            <Link href="/services/private-security" className="font-bold underline">Open Private Security Hire →</Link>
          </div>
        )}
        {loading ? <div className="flex justify-center rounded-xl bg-slate-50 p-6"><Loading text="Loading professional services…" /></div>
          : loadError ? <div role="alert" className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900"><p>Service listings are temporarily unavailable.</p><button type="button" className="mt-2 font-bold underline" onClick={() => setRevision((value) => value + 1)}>Retry</button></div>
            : filteredServices.length ? (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {filteredServices.map((service) => {
                  const category = serviceCategoryForTags(service.tags);
                  const image = productImage(service);
                  return (
                    <Link key={service.id} href={`/services/${service.id}`} className="group overflow-hidden rounded-xl border border-slate-200 transition hover:-translate-y-0.5 hover:border-primary-300 hover:shadow-md">
                      {image ? <SmartImage src={image} alt="" wrapperClassName="relative block h-36 w-full overflow-hidden bg-slate-100" className="object-cover" loading="lazy" /> : <div className="flex h-24 items-center justify-center bg-slate-50 text-3xl" aria-hidden="true">{category.icon}</div>}
                      <div className="p-4">
                        <span className="text-[10px] font-bold uppercase tracking-wide text-primary-700">{category.label}</span>
                        <h4 className="mt-1 truncate text-base font-extrabold text-slate-900 group-hover:text-primary-700">{service.name}</h4>
                        <p className="mt-1 line-clamp-2 min-h-10 text-xs leading-5 text-slate-600">{service.description || 'Contact this provider for service details.'}</p>
                        <div className="mt-3 flex items-center justify-between gap-2"><span className="truncate text-xs text-slate-500">{service.vendor?.vendor_profile?.business_name || 'WMPC service provider'}</span><strong className="shrink-0 text-sm text-slate-900">{formatNaira(Number(service.price))}</strong></div>
                        <span className="mt-3 inline-flex text-xs font-bold text-primary-700">View service →</span>
                      </div>
                    </Link>
                  );
                })}
              </div>
            ) : <p className="rounded-xl bg-slate-50 p-6 text-center text-sm text-slate-600">No services are listed in this category yet. Providers can be the first to post one.</p>}
      </div>
    </section>
  );
}
