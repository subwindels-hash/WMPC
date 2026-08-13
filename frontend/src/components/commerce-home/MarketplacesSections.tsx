'use client';

import Link from 'next/link';
import { useDispatch } from 'react-redux';
import { addToCart } from '@/store/cartSlice';
import MarketplaceIcon from '@/components/marketplace-home/MarketplaceIcon';
import { formatNaira } from '@/lib/constants';
import type { Product } from '@/types/product.types';
import type { EnterpriseService } from '@/components/enterprise-home/types';
import { productImage, productPrice } from '@/components/enterprise-home/ProductRails';

export function CommerceServices({ services, loading }: { services: EnterpriseService[]; loading: boolean }) {
  return (
    <section aria-label="Services marketplace" className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-2 text-sm font-extrabold text-slate-900">🛠️ Services You Can Book</h2>
          <p className="mt-0.5 text-[10px] text-slate-500">Cleaning, plumbing, repairs, photography and more from trusted providers.</p>
        </div>
        <Link href="/services" className="shrink-0 rounded-full border border-violet-200 px-3 py-1.5 text-[10px] font-bold text-violet-700 transition hover:bg-violet-50">Explore Services</Link>
      </div>
      {loading ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">{Array.from({ length: 6 }).map((_, index) => <div key={index} className="h-32 animate-pulse rounded-xl bg-slate-100" />)}</div>
      ) : services.length ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {services.slice(0, 6).map(service => (
            <Link key={service.id} href={service.id > 0 ? `/products/${service.id}` : '/services'} className="group rounded-xl border border-slate-100 bg-slate-50/60 p-3.5 transition hover:-translate-y-0.5 hover:border-violet-300 hover:bg-violet-50/50">
              <span className="flex h-11 w-11 items-center justify-center rounded-full bg-white text-xl shadow-sm ring-1 ring-slate-100">{service.icon}</span>
              <strong className="mt-2 block truncate text-[11px] text-slate-900">{service.name}</strong>
              <span className="mt-0.5 block truncate text-[9px] text-slate-500">{service.provider}{service.location ? ` · ${service.location}` : ''}</span>
              <span className="mt-1 flex items-center gap-1 text-[9px]"><span className="flex text-amber-400">★★★★★</span><b>{service.rating.toFixed(1)}</b><span className="text-slate-400">({service.reviews})</span></span>
              <span className="mt-2.5 block rounded-lg bg-violet-700 py-1.5 text-center text-[10px] font-extrabold text-white transition group-hover:bg-violet-800">Book Now</span>
            </Link>
          ))}
        </div>
      ) : <div className="rounded-xl bg-slate-50 py-12 text-center text-xs text-slate-500">Service providers will appear as they publish listings.</div>}
    </section>
  );
}

export function CommerceDigital({ loading }: { loading: boolean }) {
  const items: Array<[string, string, string]> = [
    ['💿', 'Software', '/search?q=software'], ['🤖', 'AI Tools', '/ai-agents'], ['📄', 'Templates', '/search?q=templates'],
    ['🎓', 'Courses', '/search?q=courses'], ['📖', 'E-books', '/search?q=ebooks'], ['🎵', 'Music', '/search?q=music'],
    ['🎨', 'Graphics', '/search?q=graphics'], ['⭐', 'Subscriptions', '/subscriptions'],
  ];
  return (
    <section aria-label="Digital products" className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-2 text-sm font-extrabold text-slate-900">💿 Digital Products</h2>
          <p className="mt-0.5 text-[10px] text-slate-500">Software, courses, templates and AI tools — delivered instantly.</p>
        </div>
        <Link href="/products?productType=DIGITAL" className="shrink-0 rounded-full border border-violet-200 px-3 py-1.5 text-[10px] font-bold text-violet-700 transition hover:bg-violet-50">Explore Digital</Link>
      </div>
      {loading ? (
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-8">{Array.from({ length: 8 }).map((_, index) => <div key={index} className="h-20 animate-pulse rounded-xl bg-slate-100" />)}</div>
      ) : (
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-8">
          {items.map(item => (
            <Link key={item[1]} href={item[2]} className="group flex flex-col items-center gap-1.5 rounded-xl bg-slate-50 px-2 py-3 text-center ring-1 ring-slate-100 transition hover:-translate-y-0.5 hover:bg-violet-50 hover:ring-violet-200">
              <span className="text-xl">{item[0]}</span>
              <span className="w-full truncate text-[9px] font-bold text-slate-700 group-hover:text-violet-700">{item[1]}</span>
            </Link>
          ))}
        </div>
      )}
    </section>
  );
}

function FoodCard({ product }: { product: Product }) {
  const dispatch = useDispatch();
  const price = productPrice(product);
  const add = () => dispatch(addToCart({ productId: product.id, vendorId: product.vendor_id, vendorName: product.vendor?.vendor_profile?.business_name || 'WMPC Vendor', name: product.name, slug: product.slug, price, image: productImage(product), maxStock: product.stock }));
  return (
    <div className="group min-w-[210px] snap-start overflow-hidden rounded-xl border border-slate-200 bg-white transition hover:-translate-y-0.5 hover:border-violet-300 hover:shadow-lg">
      <div className="relative h-28 overflow-hidden bg-slate-50">
        {productImage(product) ? <img src={productImage(product)} alt="" loading="lazy" className="h-full w-full object-cover transition group-hover:scale-105" /> : <span className="flex h-full items-center justify-center text-3xl">🍲</span>}
        <span className="absolute left-2 top-2 rounded bg-emerald-600 px-1.5 py-0.5 text-[8px] font-black text-white">25-40 min</span>
      </div>
      <div className="p-3">
        <h3 className="line-clamp-1 text-[11px] font-bold text-slate-900">{product.name}</h3>
        <p className="mt-0.5 flex items-center gap-1 text-[9px]"><span className="flex text-amber-400">★★★★★</span><b>{Number(product.average_rating).toFixed(1)}</b><span className="text-slate-400">({product.rating_count})</span></p>
        <p className="mt-1 text-sm font-extrabold text-violet-700">{formatNaira(price)}</p>
        <button onClick={add} className="mt-2 w-full rounded-lg bg-violet-700 py-2 text-[10px] font-extrabold text-white transition hover:bg-violet-800">Order Now</button>
      </div>
    </div>
  );
}

export function CommerceFood({ products, loading }: { products: Product[]; loading: boolean }) {
  const food = products.filter(product => String(product.product_type || '').toUpperCase() === 'FOOD' || /jollof|meal|basket|chops|food|rice/i.test(product.name)).slice(0, 8);
  return (
    <section aria-label="Food near you" className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-2 text-sm font-extrabold text-slate-900">🍲 Food Near You</h2>
          <p className="mt-0.5 text-[10px] text-slate-500">Restaurants and food vendors with delivery estimates and live ratings.</p>
        </div>
        <Link href="/search?q=food" className="shrink-0 rounded-full border border-violet-200 px-3 py-1.5 text-[10px] font-bold text-violet-700 transition hover:bg-violet-50">See All Food</Link>
      </div>
      {loading ? <div className="flex gap-3 overflow-hidden">{Array.from({ length: 4 }).map((_, index) => <div key={index} className="h-44 min-w-[210px] animate-pulse rounded-xl bg-slate-100" />)}</div> : food.length ? (
        <div className="flex snap-x gap-3 overflow-x-auto pb-1">{food.map(product => <FoodCard key={product.id} product={product} />)}</div>
      ) : <div className="rounded-xl bg-slate-50 py-12 text-center text-xs text-slate-500">Food vendors will appear as they publish menus.</div>}
    </section>
  );
}

const AGRICULTURE: Array<{ icon: string; label: string; href: string; note: string }> = [
  { icon: '🐄', label: 'Livestock', href: '/animal-livestock', note: 'Moderated & compliant' },
  { icon: '🐓', label: 'Poultry', href: '/animal-livestock', note: 'Day-old chicks & broilers' },
  { icon: '🐟', label: 'Fish', href: '/animal-livestock', note: 'Fingerlings & feed' },
  { icon: '🌱', label: 'Seeds', href: '/search?q=seeds', note: 'Certified varieties' },
  { icon: '🚜', label: 'Farm Equipment', href: '/search?q=farm equipment', note: 'Tools & machinery' },
  { icon: '🌾', label: 'Feed', href: '/search?q=animal feed', note: 'Livestock nutrition' },
  { icon: '🧺', label: 'Agricultural Supplies', href: '/search?q=agriculture', note: 'Fertilizer & more' },
];

export function CommerceAgriculture({ products, loading }: { products: Product[]; loading: boolean }) {
  const agri = products.filter(product => /chick|seed|farm|maize|livestock/i.test(product.name)).slice(0, 4);
  return (
    <section aria-label="Agriculture and livestock marketplace" className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-2 text-sm font-extrabold text-slate-900">🐄 Agriculture &amp; Livestock</h2>
          <p className="mt-0.5 text-[10px] text-slate-500">Farm products from verified sellers, with moderation and compliance checks.</p>
        </div>
        <Link href="/animal-livestock" className="shrink-0 rounded-full border border-violet-200 px-3 py-1.5 text-[10px] font-bold text-violet-700 transition hover:bg-violet-50">Visit Marketplace</Link>
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
        {AGRICULTURE.map(item => (
          <Link key={item.label} href={item.href} className="group rounded-xl border border-slate-100 bg-gradient-to-b from-emerald-50/70 to-slate-50 p-3 text-center transition hover:-translate-y-0.5 hover:border-emerald-300 hover:shadow-md">
            <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-white text-2xl shadow-sm ring-1 ring-emerald-100 transition group-hover:scale-110">{item.icon}</span>
            <strong className="mt-2 block truncate text-[10px] text-slate-900">{item.label}</strong>
            <span className="mt-0.5 block truncate text-[8px] text-slate-500">{item.note}</span>
          </Link>
        ))}
      </div>
      {agri.length > 0 && (
        <div className="mt-3 flex snap-x gap-3 overflow-x-auto border-t border-slate-100 pt-3">
          {agri.map(product => (
            <Link key={product.id} href={product.id > 0 ? `/products/${product.id}` : '/animal-livestock'} className="flex min-w-[240px] shrink-0 items-center gap-3 rounded-xl bg-emerald-50/50 p-2.5 transition hover:bg-emerald-50">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-white">{productImage(product) ? <img src={productImage(product)} alt="" loading="lazy" className="h-full w-full object-cover" /> : '🌾'}</span>
              <span className="min-w-0 flex-1">
                <strong className="block truncate text-[10px] text-slate-900">{product.name}</strong>
                <span className="text-[10px] font-extrabold text-emerald-700">{formatNaira(productPrice(product))}</span>
              </span>
              <MarketplaceIcon name="arrowRight" className="h-4 w-4 shrink-0 text-emerald-600" />
            </Link>
          ))}
        </div>
      )}
      <p className="mt-2.5 flex items-center gap-1.5 border-t border-slate-100 pt-2 text-[8px] text-slate-400"><MarketplaceIcon name="shield" className="h-3 w-3 text-emerald-600" />Animal listings go through WMPC moderation, legal and compliance checks before going live.</p>
    </section>
  );
}
