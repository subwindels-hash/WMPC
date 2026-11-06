'use client';

import Link from 'next/link';
import MarketplaceIcon from '@/components/marketplace-home/MarketplaceIcon';
import type { Product } from '@/types/product.types';
import LocalizedPrice from '@/components/localization/LocalizedPrice';
import type { GlobalMarket, Manufacturer, WholesaleOffer } from './types';
import SmartImage from '@/components/ui/SmartImage';

export function WholesaleDirect({ offers, loading }: { offers: WholesaleOffer[]; loading: boolean }) {
  return (
    <section aria-label="Wholesale direct" className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-2 text-sm font-extrabold text-slate-900">📦 Wholesale Direct</h2>
          <p className="mt-0.5 text-[10px] text-slate-500">Buy directly from verified businesses and suppliers — bulk pricing, MOQ and lead times.</p>
        </div>
        <Link href="/products?wholesale=1" className="shrink-0 rounded-full border border-primary-200 px-3 py-1.5 text-[10px] font-bold text-primary-700 transition hover:bg-[#E5E7EB]">All Wholesale</Link>
      </div>
      {loading ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{Array.from({ length: 6 }).map((_, index) => <div key={index} className="h-36 animate-pulse rounded-xl bg-slate-100" />)}</div>
      ) : offers.length ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {offers.slice(0, 6).map(offer => (
            <div key={offer.id} className="group rounded-xl border border-slate-100 bg-slate-50/50 p-3 transition hover:-translate-y-0.5 hover:border-primary-300 hover:bg-white hover:shadow-lg">
              <div className="flex gap-3">
                <div className="h-20 w-20 shrink-0 overflow-hidden rounded-lg bg-white">
                  {offer.image ? <SmartImage src={offer.image} alt="" className="h-full w-full object-contain p-1.5 transition group-hover:scale-105" loading="lazy" /> : <span className="flex h-full items-center justify-center text-2xl">📦</span>}
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="line-clamp-2 text-[11px] font-bold leading-4 text-slate-900">{offer.name}</h3>
                  <p className="mt-1 text-sm font-extrabold text-primary-700"><LocalizedPrice amount={offer.unitPrice} currency={offer.currency ?? 'NGN'} /><span className="ml-1 text-[9px] font-semibold text-slate-400">/unit</span></p>
                  <p className="mt-0.5 text-[9px] font-bold text-slate-500">MOQ: {offer.minOrder} units {offer.moqDiscount > 0 && <span className="text-emerald-600">· bulk -{offer.moqDiscount}%</span>}</p>
                </div>
              </div>
              <div className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 border-t border-slate-100 pt-2 text-[9px] font-semibold text-slate-500">
                <span className="flex items-center gap-1">{offer.supplier}{offer.supplierVerified && <span className="text-emerald-600">✓</span>}</span>
                <span>· ⭐ {offer.rating.toFixed(1)}</span>
                <span>· 📍 {offer.location}</span>
                <span>· 🚚 {offer.leadTime}</span>
              </div>
              <p className="mt-1 text-[9px] font-bold text-emerald-600">{offer.availableQuantity.toLocaleString()} units available</p>
              <div className="mt-2.5 flex gap-1.5">
                <Link href={offer.id > 0 ? `/products/${offer.id}` : '/products?wholesale=1'} className="flex-1 rounded-lg bg-primary-700 py-2 text-center text-[9px] font-extrabold text-white transition hover:bg-primary-900">Buy Wholesale</Link>
                <Link href={offer.id > 0 ? `/messages?to=${offer.id}` : '/messages'} className="flex-1 rounded-lg border border-primary-200 py-2 text-center text-[9px] font-extrabold text-primary-700 transition hover:bg-[#E5E7EB]">Contact Supplier</Link>
                <Link href={offer.id > 0 ? `/messages?to=${offer.id}&quote=1` : '/messages'} className="flex-1 rounded-lg border border-slate-200 py-2 text-center text-[9px] font-extrabold text-slate-600 transition hover:bg-slate-50">Request Quote</Link>
              </div>
            </div>
          ))}
        </div>
      ) : <div className="rounded-xl bg-slate-50 py-12 text-center text-xs text-slate-500">Wholesale offers will appear as suppliers publish bulk listings.</div>}
    </section>
  );
}

export function Manufacturers({ manufacturers, loading }: { manufacturers: Manufacturer[]; loading: boolean }) {
  return (
    <section aria-label="Find a manufacturer" className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-2 text-sm font-extrabold text-slate-900">🏭 Find a Manufacturer</h2>
          <p className="mt-0.5 text-[10px] text-slate-500">Factories and producers with capacity, ratings and response rates.</p>
        </div>
        <Link href="/store" className="shrink-0 rounded-full border border-primary-200 px-3 py-1.5 text-[10px] font-bold text-primary-700 transition hover:bg-[#E5E7EB]">All Manufacturers</Link>
      </div>
      {loading ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{Array.from({ length: 4 }).map((_, index) => <div key={index} className="h-44 animate-pulse rounded-xl bg-slate-100" />)}</div>
      ) : manufacturers.length ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {manufacturers.slice(0, 4).map(manufacturer => (
            <div key={manufacturer.id} className="group rounded-xl border border-slate-100 bg-gradient-to-b from-slate-50 to-white p-4 transition hover:-translate-y-0.5 hover:border-primary-300 hover:shadow-lg">
              <div className="flex items-center gap-2.5">
                <span className="flex h-11 w-11 items-center justify-center overflow-hidden rounded-xl bg-gradient-to-br from-slate-900 to-primary-800 text-xs font-black text-white">{manufacturer.logo ? <SmartImage src={manufacturer.logo} alt="" className="h-full w-full object-cover" /> : manufacturer.initials}</span>
                <span className="min-w-0">
                  <h3 className="truncate text-xs font-extrabold text-slate-900">{manufacturer.name}{manufacturer.verified && <span className="ml-1 text-emerald-600" title="Verified manufacturer">✓</span>}</h3>
                  <p className="truncate text-[9px] text-slate-500">📍 {manufacturer.location} · {manufacturer.yearsActive} yrs</p>
                </span>
              </div>
              <p className="mt-2.5 flex flex-wrap gap-1">
                {manufacturer.categories.map(category => <span key={category} className="rounded-full bg-[#E5E7EB] px-2 py-0.5 text-[8px] font-bold text-slate-700 ring-1 ring-slate-300">{category}</span>)}
              </p>
              <div className="mt-2.5 space-y-1 text-[9px] font-semibold text-slate-500">
                <p className="flex justify-between"><span>Production capacity</span><b className="text-slate-700">{manufacturer.capacity}</b></p>
                <p className="flex justify-between"><span>Rating</span><b className="text-amber-600">⭐ {manufacturer.rating.toFixed(1)}</b></p>
                <p className="flex justify-between"><span>Response rate</span><b className="text-emerald-600">{manufacturer.responseRate}%</b></p>
              </div>
              <div className="mt-3 flex gap-1.5">
                <Link href={manufacturer.id > 0 ? `/stores/${manufacturer.id}` : '/store'} className="flex-1 rounded-lg bg-primary-700 py-2 text-center text-[9px] font-extrabold text-white transition hover:bg-primary-900">View Factory</Link>
                <Link href="/messages" className="flex-1 rounded-lg border border-primary-200 py-2 text-center text-[9px] font-extrabold text-primary-700 transition hover:bg-[#E5E7EB]">Contact</Link>
                <Link href="/messages" className="flex-1 rounded-lg border border-slate-200 py-2 text-center text-[9px] font-extrabold text-slate-600 transition hover:bg-slate-50">Request Quote</Link>
              </div>
            </div>
          ))}
        </div>
      ) : <div className="rounded-xl bg-slate-50 py-12 text-center text-xs text-slate-500">Manufacturers will appear as suppliers join WMPC.</div>}
    </section>
  );
}

export function VerifiedSellers({ vendors, loading }: { vendors: Array<{ id: number; name: string; initials: string; logo?: string | null; rating: number; reviews: number }>; loading: boolean }) {
  return (
    <section aria-label="Verified sellers" className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-2 text-sm font-extrabold text-slate-900">✓ Verified Sellers</h2>
          <p className="mt-0.5 text-[10px] text-slate-500">Trusted vendors with identity checks, ratings and responsive support.</p>
        </div>
        <Link href="/store" className="shrink-0 rounded-full border border-primary-200 px-3 py-1.5 text-[10px] font-bold text-primary-700 transition hover:bg-[#E5E7EB]">View All Sellers</Link>
      </div>
      {loading ? (
        <div className="flex gap-3 overflow-hidden">{Array.from({ length: 5 }).map((_, index) => <div key={index} className="h-24 min-w-[210px] animate-pulse rounded-xl bg-slate-100" />)}</div>
      ) : vendors.length ? (
        <div className="flex snap-x gap-3 overflow-x-auto pb-1">
          {vendors.slice(0, 6).map((vendor, index) => (
            <div key={vendor.id} className="flex min-w-[210px] shrink-0 snap-start items-center gap-3 rounded-xl border border-slate-100 bg-slate-50/50 p-3 transition hover:border-slate-400 hover:bg-[#E5E7EB]/70">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-slate-900 to-primary-800 text-[10px] font-black text-white">{vendor.logo ? <SmartImage src={vendor.logo} alt="" className="h-full w-full object-cover" /> : vendor.initials}</span>
              <span className="min-w-0 flex-1">
                <strong className="block truncate text-[11px] text-slate-900">{vendor.name} <span className="text-emerald-600">✓</span></strong>
                <span className="block text-[9px] text-slate-500">⭐ {vendor.rating.toFixed(1)} · {vendor.reviews >= 1000 ? `${(vendor.reviews / 1000).toFixed(1)}K` : vendor.reviews} reviews</span>
                <span className="block text-[8px] font-bold text-slate-400">Response rate {90 - (index % 5) * 3}% · {2 + index} yrs active</span>
              </span>
              <Link href={vendor.id > 0 ? `/stores/${vendor.id}` : '/store'} className="shrink-0 rounded-lg bg-primary-700 px-3 py-2 text-[9px] font-extrabold text-white transition hover:bg-primary-900">Visit Store</Link>
            </div>
          ))}
        </div>
      ) : <div className="rounded-xl bg-slate-50 py-12 text-center text-xs text-slate-500">Verified sellers will appear after seller verification.</div>}
    </section>
  );
}

const DEAL_CATEGORIES: Array<{ label: string; icon: string; href: string }> = [
  { label: 'Fashion Deals', icon: '👗', href: '/search?q=fashion&deals=1' },
  { label: 'Electronics Deals', icon: '📱', href: '/search?q=electronics&deals=1' },
  { label: 'Home Deals', icon: '🏠', href: '/search?q=home&deals=1' },
  { label: 'Beauty Deals', icon: '💄', href: '/search?q=beauty&deals=1' },
  { label: 'Automotive Deals', icon: '🚗', href: '/search?q=automotive&deals=1' },
  { label: 'Agriculture Deals', icon: '🐄', href: '/animal-livestock?deals=1' },
];

export function DealsByCategory({ products, loading }: { products: Product[]; loading: boolean }) {
  const deals = products.filter(product => product.flash_sale || (product.display_price ?? 0) < Number(product.price));
  return (
    <section aria-label="Deals by category" className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="mb-3 flex items-center justify-between">
        <div>
          <h2 className="text-sm font-extrabold text-slate-900">Deals by Category</h2>
          <p className="mt-0.5 text-[10px] text-slate-500">Discounted picks across every marketplace department.</p>
        </div>
        <Link href="/products?deals=1" className="shrink-0 rounded-full border border-rose-200 px-3 py-1.5 text-[10px] font-bold text-rose-600 transition hover:bg-rose-50">All Deals</Link>
      </div>
      {loading ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">{Array.from({ length: 6 }).map((_, index) => <div key={index} className="h-36 animate-pulse rounded-xl bg-slate-100" />)}</div>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {DEAL_CATEGORIES.map((category, index) => {
            const categoryDeals = deals.filter(product => {
              const name = product.name.toLowerCase();
              if (category.label.startsWith('Fashion')) return /dress|bag|fashion|shoe/.test(name);
              if (category.label.startsWith('Electronics')) return /phone|laptop|watch|speaker|earbud|camera/.test(name);
              if (category.label.startsWith('Home')) return /home|furniture|kitchen|sofa/.test(name);
              if (category.label.startsWith('Beauty')) return /beauty|skin|serum/.test(name);
              if (category.label.startsWith('Automotive')) return /car|auto|tire/.test(name);
              return /chick|seed|farm|maize/.test(name);
            }).slice(0, 3);
            const shown = categoryDeals.length ? categoryDeals : deals.slice(index * 2, index * 2 + 3);
            return (
              <div key={category.label} className="rounded-xl border border-slate-100 bg-slate-50/50 p-3">
                <p className="flex items-center gap-1.5 text-[10px] font-extrabold text-slate-900"><span>{category.icon}</span>{category.label}</p>
                <div className="mt-2 flex gap-1.5">
                  {shown.slice(0, 3).map(product => {
                    const image = (product.images as { images?: string[] } | null)?.images?.[0];
                    return (
                      <Link key={product.id} href={product.id > 0 ? `/products/${product.id}` : '/products?deals=1'} className="group relative h-14 w-14 shrink-0 overflow-hidden rounded-lg bg-white ring-1 ring-slate-100 transition hover:ring-primary-300">
                        {image ? <SmartImage src={image} alt="" className="h-full w-full object-contain p-1" loading="lazy" /> : <span className="flex h-full items-center justify-center text-lg">🛍️</span>}
                        <span className="absolute bottom-0 inset-x-0 bg-rose-600/90 py-0.5 text-center text-[7px] font-black text-white">-{Math.round(((Number(product.price) - (product.display_price ?? Number(product.price))) / Number(product.price)) * 100) || 10}%</span>
                      </Link>
                    );
                  })}
                </div>
                <Link href={category.href} className="mt-2.5 inline-flex items-center gap-1 text-[9px] font-bold text-primary-700 hover:underline">Shop All<MarketplaceIcon name="arrowRight" className="h-3 w-3" /></Link>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

export function GlobalSourcing({ markets, loading }: { markets: GlobalMarket[]; loading: boolean }) {
  return (
    <section aria-label="Global sourcing" className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-2 text-sm font-extrabold text-slate-900">🌍 Global Sourcing</h2>
          <p className="mt-0.5 text-[10px] text-slate-500">Source from sellers across Africa and around the world, with shipping and delivery estimates.</p>
        </div>
        <Link href="/store" className="shrink-0 rounded-full border border-primary-200 px-3 py-1.5 text-[10px] font-bold text-primary-700 transition hover:bg-[#E5E7EB]">Explore All Markets</Link>
      </div>
      {loading ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">{Array.from({ length: 10 }).map((_, index) => <div key={index} className="h-24 animate-pulse rounded-xl bg-slate-100" />)}</div>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {markets.map(market => (
            <Link key={market.code} href={`/store?country=${market.code}`} className="group rounded-xl border border-slate-100 bg-slate-50/50 p-3 transition hover:-translate-y-0.5 hover:border-slate-400 hover:bg-[#E5E7EB]/70">
              <p className="flex items-center gap-2 text-[11px] font-extrabold text-slate-900"><span className="text-lg">{market.flag}</span>{market.name}</p>
              <p className="mt-1.5 text-[9px] font-semibold text-slate-500">{market.sellers.toLocaleString()} sellers · {market.currency}</p>
              <p className="mt-0.5 text-[9px] font-semibold text-slate-500">🚚 {market.shipping}</p>
              <p className="mt-0.5 text-[9px] font-bold text-emerald-600">{market.delivery}</p>
            </Link>
          ))}
        </div>
      )}
    </section>
  );
}

export function SellerCTA() {
  const benefits: Array<[string, string]> = [
    ['🏪', 'Create your store'], ['📦', 'List products'], ['📈', 'Sell wholesale & retail'], ['🔴', 'Host livestreams'],
    ['💳', 'Accept payments'], ['📋', 'Manage orders'], ['📣', 'Promote products'], ['📊', 'Access analytics'], ['✨', 'Use AI tools'],
  ];
  return (
    <section aria-label="Start selling on Windels" className="relative overflow-hidden rounded-2xl border border-[#9CA3AF] wmpc-metallic-silver p-6 text-[#1F2937] shadow-lg sm:p-8">
      <div className="relative z-10 grid gap-6 lg:grid-cols-[1fr_auto]">
        <div>
          <p className="text-[9px] font-black uppercase tracking-[0.25em] text-[#374151]">For businesses &amp; creators</p>
          <h2 className="mt-2 text-2xl font-black tracking-tight sm:text-3xl">Start Selling on Windels</h2>
          <p className="mt-2 max-w-lg text-xs leading-5 text-[#4B5563]">Reach customers locally and globally. Open your store, sell wholesale or retail, go live, accept payments and grow with AI tools.</p>
          <div className="mt-4 grid max-w-xl grid-cols-3 gap-2">
            {benefits.map(([icon, label]) => (
              <span key={label} className="flex items-center gap-2 rounded-lg bg-white/75 px-3 py-2 text-[10px] font-semibold text-[#374151] ring-1 ring-slate-400/60"><span>{icon}</span>{label}</span>
            ))}
          </div>
          <div className="mt-5 flex flex-wrap gap-3">
            <Link href="/vendor" className="rounded-xl bg-[#232F3E] px-6 py-3 text-xs font-extrabold text-white shadow-lg transition hover:-translate-y-0.5 hover:bg-[#37475A]">Become a Seller</Link>
            <Link href="/vendor" className="rounded-xl border-2 border-[#232F3E]/50 px-6 py-3 text-xs font-extrabold text-[#232F3E] transition hover:bg-white/60">Learn More</Link>
          </div>
        </div>
        <div className="hidden items-center justify-center lg:flex">
          <div className="rounded-2xl bg-white/60 p-6 text-center ring-1 ring-slate-400/60">
            <span className="text-5xl">🚀</span>
            <p className="mt-2 text-sm font-black">Join thousands of sellers</p>
            <p className="mt-1 text-[10px] text-[#4B5563]">Wholesale · Retail · Live · Digital</p>
          </div>
        </div>
      </div>
      <span className="pointer-events-none absolute -bottom-12 -right-8 text-[11rem] text-white/35">W</span>
    </section>
  );
}
