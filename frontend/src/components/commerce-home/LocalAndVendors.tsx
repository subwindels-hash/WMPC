'use client';

import Link from 'next/link';
import MarketplaceIcon from '@/components/marketplace-home/MarketplaceIcon';
import type { CommerceStore } from './types';
import { PopularStores } from '@/components/enterprise-home/DiscoverySections';
import { FeaturedVendors } from '@/components/enterprise-home/CommunitySections';
import type { EnterpriseBanner, EnterpriseStore } from '@/components/enterprise-home/types';
import SmartImage from '@/components/ui/SmartImage';

export function ShopLocal({ stores, locationLabel, loading }: { stores: CommerceStore[]; locationLabel: string; loading: boolean }) {
  const sorted = [...stores].sort((a, b) => (a.distanceKm ?? Infinity) - (b.distanceKm ?? Infinity));
  return (
    <section aria-label="Shop near you" className="overflow-hidden rounded-2xl bg-gradient-to-br from-emerald-700 via-teal-700 to-emerald-900 p-4 text-white shadow-lg sm:p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/15 backdrop-blur"><MarketplaceIcon name="pin" className="h-5 w-5" /></span>
          <div>
            <h2 className="text-lg font-black tracking-tight">Shop Near You</h2>
            <p className="text-[10px] text-emerald-100">Local vendors around <b>{locationLabel}</b> with live status and delivery estimates.</p>
          </div>
        </div>
        <Link href="/store" className="shrink-0 rounded-xl bg-white px-4 py-2 text-[10px] font-extrabold text-emerald-900 transition hover:bg-emerald-50">All Local Stores</Link>
      </div>
      {loading ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{Array.from({ length: 6 }).map((_, index) => <div key={index} className="h-24 animate-pulse rounded-xl bg-white/10" />)}</div>
      ) : sorted.length ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {sorted.slice(0, 6).map(store => (
            <div key={store.id} className="flex items-center gap-3 rounded-xl bg-white/10 p-3 ring-1 ring-white/15 backdrop-blur transition hover:bg-white/15">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full bg-slate-900 text-[11px] font-black text-white ring-2 ring-white/30">{store.logo ? <SmartImage src={store.logo} alt="" className="h-full w-full object-cover" /> : store.initials}</span>
              <span className="min-w-0 flex-1">
                <strong className="block truncate text-xs text-white">{store.name}{store.verified && <span className="ml-1 text-emerald-300">✓</span>}</strong>
                <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[9px] text-emerald-100">
                  <span>⭐ {store.rating.toFixed(1)}</span>
                  {store.distanceKm != null && <span>· {store.distanceKm.toFixed(1)} km away</span>}
                  {store.eta && <span>· 🚚 {store.eta}</span>}
                </span>
                <span className={`mt-1 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[8px] font-black ${store.openNow ? 'bg-emerald-400/25 text-emerald-100' : 'bg-white/10 text-emerald-200/70'}`}>
                  <span className={`h-1.5 w-1.5 rounded-full ${store.openNow ? 'animate-pulse bg-emerald-300' : 'bg-slate-400'}`} />
                  {store.openNow ? 'Open now' : 'Closed'}
                </span>
              </span>
              <Link href={store.id > 0 ? `/stores/${store.id}` : '/store'} className="shrink-0 rounded-lg bg-white px-3.5 py-2 text-[10px] font-extrabold text-emerald-900 transition hover:bg-emerald-50">Visit Store</Link>
            </div>
          ))}
        </div>
      ) : <div className="rounded-xl bg-white/10 py-12 text-center text-xs text-emerald-100">Set your delivery location to discover nearby vendors.</div>}
    </section>
  );
}

export function VendorSpotlight({ stores, banners, loading }: { stores: EnterpriseStore[]; banners: EnterpriseBanner[]; loading: boolean }) {
  return (
    <div className="grid gap-4">
      <PopularStores stores={stores} loading={loading} />
      <FeaturedVendors banners={banners} loading={loading} />
    </div>
  );
}
