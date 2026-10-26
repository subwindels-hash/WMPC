'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import ProductActions from '@/components/products/ProductActions';
import api from '@/lib/api';
import { formatNaira } from '@/lib/constants';
import type { Product } from '@/types/product.types';
import { serviceCategoryForTags } from '@/lib/serviceCategories';
import SmartImage from '@/components/ui/SmartImage';
import ProductImageGallery from '@/components/products/ProductImageGallery';

export default function ServiceDetailPageClient() {
  const params = useParams<{ id: string }>();
  const id = Number(params.id);
  const [service, setService] = useState<Product | null>(null);
  const [loading, setLoading] = useState(true);
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    let active = true;
    if (!Number.isSafeInteger(id) || id < 1) {
      setUnavailable(true);
      setLoading(false);
      return;
    }
    api.get(`/products/${id}`).then((response) => {
      if (!active) return;
      const result = response.data?.data as Product | undefined;
      if (!result || !['SERVICE', 'BOOKING'].includes(String(result.product_type).toUpperCase())) {
        setUnavailable(true);
      } else {
        setService(result);
      }
    }).catch(() => {
      if (active) setUnavailable(true);
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [id]);

  if (loading) return <main className="mx-auto max-w-5xl px-4 py-12"><p role="status" className="text-sm text-slate-500">Loading service…</p></main>;
  if (unavailable || !service) return (
    <main className="mx-auto max-w-5xl px-4 py-12">
      <Link href="/services" className="text-sm font-bold text-primary-700 hover:underline">← Back to services</Link>
      <h1 className="mt-5 text-2xl font-black text-slate-900">Service unavailable</h1>
      <p className="mt-2 text-sm text-slate-600">This service could not be found or is no longer published.</p>
    </main>
  );

  const category = serviceCategoryForTags(service.tags);
  const provider = service.vendor?.vendor_profile?.business_name || 'WMPC service provider';
  const images = service.images?.images ?? [];

  return (
    <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <nav aria-label="Breadcrumb" className="mb-6 text-xs text-slate-500"><Link href="/services" className="font-semibold text-primary-700 hover:underline">Services</Link><span aria-hidden="true"> / </span>{category.label}</nav>
      <article className="grid gap-8 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm md:grid-cols-[1fr_320px] md:p-8">
        <div>
          <span className="inline-flex items-center gap-1 rounded-full bg-primary-50 px-3 py-1 text-xs font-bold text-primary-700"><span aria-hidden="true">{category.icon}</span>{category.label}</span>
          <h1 className="mt-4 text-3xl font-black tracking-tight text-slate-900">{service.name}</h1>
          <p className="mt-2 text-sm text-slate-600">Provided by <strong className="text-slate-900">{provider}</strong></p>
          {/* The same gallery every product detail surface uses: all of the
              provider's photos (not just the first), hover to zoom inside the
              frame, and click/tap for the full-size viewer. */}
          {images.length > 0 && (
            <ProductImageGallery
              images={service.images}
              alt={`${service.name} service`}
              className="mt-6"
              sizes="(max-width: 1024px) 100vw, 640px"
            />
          )}
          <section className="mt-6">
            <h2 className="text-lg font-extrabold text-slate-900">About this service</h2>
            <p className="mt-2 whitespace-pre-line text-sm leading-7 text-slate-700">{service.description || 'Contact the provider for more information about this service.'}</p>
          </section>
          {service.product_type === 'BOOKING' && <p className="mt-4 rounded-lg bg-blue-50 p-3 text-xs leading-5 text-blue-900">This service is offered as an appointment. Add it to checkout to request a booking from the provider.</p>}
        </div>
        <aside className="h-fit rounded-xl border border-slate-200 bg-slate-50 p-5">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Service price</p>
          <p className="mt-1 text-2xl font-black text-slate-900">{formatNaira(Number(service.price))}</p>
          <p className="mt-2 text-xs leading-5 text-slate-500">The provider will confirm any scope or requirements after you place your request.</p>
          <ProductActions product={service} layout="detail" showAddToCart={false} buyNowLabel="Book service" className="mt-5" />
          <Link href="/services" className="mt-4 block text-center text-xs font-semibold text-primary-700 hover:underline">Browse more services</Link>
        </aside>
      </article>
    </main>
  );
}
