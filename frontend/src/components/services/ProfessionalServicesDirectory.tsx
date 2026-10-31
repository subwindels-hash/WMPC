'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import api from '@/lib/api';
import Loading from '@/components/ui/Loading';
import type { Product, ProductCategory } from '@/types/product.types';
import { SERVICE_CATEGORIES, serviceCategoryForTags } from '@/lib/serviceCategories';
import { formatNaira } from '@/lib/constants';
import SmartImage from '@/components/ui/SmartImage';

function productImage(product: Product) {
  return product.images?.images?.[0];
}

type ProviderVendor = { id: number; name: string; vendor_type?: string; is_verified?: boolean; logo_url?: string | null; what_are_you_selling?: string; store_url?: string };

export default function ProfessionalServicesDirectory() {
  const [services, setServices] = useState<Product[]>([]);
  const [providers, setProviders] = useState<ProviderVendor[]>([]);
  const [categoryTree, setCategoryTree] = useState<ProductCategory[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    // Department separation (2026-10-31): the dedicated Professional Services
    // page lists ONLY the services department — department=services selects
    // SERVICE/BOOKING listings, SERVICE vendors and the services category
    // tree at the API level (the general catalog excludes them).
    Promise.all([
      api.get('/products', { params: { department: 'services', limit: 100 } }).then((response) => (response.data?.data ?? []) as Product[]),
      api.get('/search/unified', { params: { entityType: 'vendor', vendorType: 'SERVICE', limit: 8 } })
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
            <h3 className="text-sm font-extrabold text-slate-900">Verified service providers</h3>
            <Link href="/search?entityType=vendor&vendorType=SERVICE" className="text-[11px] font-bold text-primary-700 hover:underline">All providers →</Link>
          </div>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {providers.map((provider) => (
              <Link key={provider.id} href={provider.store_url || `/stores/${provider.id}`} className="flex items-center gap-3 rounded-lg border border-slate-200 bg-white p-3 hover:border-primary-300 hover:shadow-sm">
                {provider.logo_url ? <img src={provider.logo_url} alt="" className="h-9 w-9 rounded-full object-cover" /> : <span className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-100" aria-hidden="true">🛠️</span>}
                <span className="min-w-0">
                  <strong className="block truncate text-xs font-bold text-slate-900">{provider.name}</strong>
                  <span className="mt-0.5 block truncate text-[10px] text-slate-500">{provider.is_verified ? '✓ Verified provider' : 'Service provider'}</span>
                </span>
              </Link>
            ))}
          </div>
        </section>
      )}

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
