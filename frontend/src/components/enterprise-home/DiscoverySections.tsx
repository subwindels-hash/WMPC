'use client';

import { homepageCategoryLabel } from '@/lib/homepageCategoryLabel';

import { useState } from 'react';
import Link from 'next/link';
import { useDispatch, useSelector } from 'react-redux';
import type { RootState } from '@/store';
import api from '@/lib/api';
import MarketplaceIcon from '@/components/marketplace-home/MarketplaceIcon';
import type { HomeCategory, HomeLiveStream } from '@/components/marketplace-home/types';
import { formatNaira } from '@/lib/constants';
import type { EnterpriseStore } from './types';
import type { Product } from '@/types/product.types';
import SmartImage from '@/components/ui/SmartImage';
import { IMAGE_FALLBACKS } from '@/lib/imageUrl';
import { DEFAULT_CATEGORY_ICON } from '@/lib/categoryIcon';

function viewerCount(count: number) { return count >= 1000 ? `${(count / 1000).toFixed(count >= 10000 ? 0 : 1)}K` : String(count || 0); }

export function LiveStreamCard({ stream }: { stream: HomeLiveStream }) {
  return (
    <Link href={stream.id > 0 ? `/stream/${stream.id}` : '/live'} className="group relative min-w-[260px] snap-start overflow-hidden rounded-2xl bg-slate-900 text-white shadow-md transition hover:-translate-y-1 hover:shadow-xl">
      <div className="relative aspect-video overflow-hidden">
        <SmartImage src={stream.thumbnail_url ?? ''} fallbackSrc={IMAGE_FALLBACKS.liveThumbnail} alt="" sizes="(max-width: 640px) 80vw, 260px" className="h-full w-full object-cover transition duration-300 group-hover:scale-105" loading="lazy" />
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-transparent to-slate-950/30" />
        <span className="absolute left-2 top-2 flex items-center gap-1 rounded-md bg-rose-600 px-2 py-0.5 text-[9px] font-black">● LIVE</span>
        <span className="absolute right-2 top-2 rounded-md bg-black/60 px-2 py-0.5 text-[9px] font-bold backdrop-blur">👁 {viewerCount(stream.viewer_count)} watching</span>
      </div>
      <div className="p-3">
        <div className="flex items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center overflow-hidden rounded-full bg-primary-700 text-[9px] font-black">{stream.vendor?.vendor_profile?.business_name?.[0] || 'W'}</span>
          <span className="min-w-0">
            <strong className="block truncate text-[11px]">{stream.vendor?.vendor_profile?.business_name || 'WMPC Vendor'}{stream.id > 0 ? '' : ' ✓'}</strong>
            <span className="block truncate text-[9px] text-slate-300">{stream.title}</span>
          </span>
        </div>
        <span className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-lg bg-white py-2 text-[10px] font-extrabold text-slate-900 transition group-hover:bg-[#E5E7EB]">Join Live<MarketplaceIcon name="play" className="h-3.5 w-3.5" /></span>
      </div>
    </Link>
  );
}

export function LiveShopping({ streams, loading }: { streams: HomeLiveStream[]; loading: boolean }) {
  const live = streams.filter(stream => stream.status === 'LIVE');
  return (
    <section aria-label="Live shopping" className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="relative flex h-9 w-9 items-center justify-center rounded-full bg-rose-50"><span className="absolute h-full w-full animate-ping rounded-full bg-rose-300 opacity-40" /><span className="relative text-rose-600"><MarketplaceIcon name="play" className="h-4 w-4" /></span></span>
          <div>
            <h2 className="flex items-center gap-2 text-sm font-extrabold text-slate-900"><span className="text-rose-600">🔴</span>Live Shopping</h2>
            <p className="text-[10px] text-slate-500">{live.length ? `${live.length} live stream${live.length === 1 ? '' : 's'} from sellers and creators` : 'Watch, ask and buy in real time'}</p>
          </div>
        </div>
        <Link href="/live" className="shrink-0 rounded-full border border-primary-200 px-3 py-1.5 text-[10px] font-bold text-primary-700 transition hover:bg-[#E5E7EB]">See All Live Streams</Link>
      </div>
      {loading ? (
        <div className="flex gap-3 overflow-hidden">{Array.from({ length: 4 }).map((_, index) => <div key={index} className="min-w-[260px]"><div className="aspect-video animate-pulse rounded-2xl bg-slate-100" /><div className="mt-2 h-3 w-2/3 animate-pulse rounded bg-slate-100" /></div>)}</div>
      ) : live.length ? (
        <div className="flex snap-x gap-3 overflow-x-auto pb-1">{live.slice(0, 8).map(stream => <LiveStreamCard key={stream.id} stream={stream} />)}</div>
      ) : (
        <div className="flex min-h-32 flex-col items-center justify-center rounded-xl bg-[#E5E7EB] px-4 text-center">
          <span className="text-2xl">📡</span>
          <p className="mt-2 text-xs font-bold text-slate-800">No one is live right now</p>
          <Link href="/live" className="mt-1.5 text-[10px] font-bold text-primary-700">See upcoming streams</Link>
        </div>
      )}
    </section>
  );
}

export function PopularCategoryGrid({ categories, loading }: { categories: HomeCategory[]; loading: boolean }) {
  return (
    <section aria-label="Popular categories" className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="mb-3 flex items-center justify-between">
        <div>
          <h2 className="text-sm font-extrabold text-slate-900">Popular Categories</h2>
          <p className="mt-0.5 text-[10px] text-slate-500">Explore the marketplace by category.</p>
        </div>
        <Link href="/products" className="rounded-full border border-primary-200 px-3 py-1.5 text-[10px] font-bold text-primary-700 transition hover:bg-[#E5E7EB]">View All</Link>
      </div>
      {loading ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">{Array.from({ length: 8 }).map((_, index) => <div key={index} className="h-24 animate-pulse rounded-xl bg-slate-100" />)}</div>
      ) : categories.length ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {categories.slice(0, 8).map((category, index) => (
            <Link key={category.id} title={category.name} href={category.id > 0 ? `/products?categoryId=${category.id}` : `/search?q=${encodeURIComponent(category.name)}`} className={`group relative overflow-hidden rounded-xl p-4 ring-1 ring-slate-100 transition hover:-translate-y-0.5 hover:shadow-lg ${index % 2 ? 'bg-gradient-to-br from-[#E5E7EB] to-[#C0C0C0]' : 'bg-gradient-to-br from-slate-50 to-[#E5E7EB]'}`}>
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-xl shadow-sm ring-1 ring-slate-100">{category.icon || DEFAULT_CATEGORY_ICON}</span>
              <strong className="mt-3 block text-xs font-extrabold text-slate-900 group-hover:text-primary-700">{homepageCategoryLabel(category.name)}</strong>
              <span className="mt-1 block text-[9px] text-slate-500">Explore {homepageCategoryLabel(category.name).toLowerCase()} from trusted sellers</span>
              <span className="mt-2 inline-flex items-center gap-1 text-[10px] font-bold text-primary-700">Shop Now<MarketplaceIcon name="arrowRight" className="h-3 w-3 transition group-hover:translate-x-0.5" /></span>
            </Link>
          ))}
        </div>
      ) : <div className="rounded-xl bg-slate-50 py-12 text-center text-xs text-slate-500">Categories will appear when the catalog is published.</div>}
    </section>
  );
}

function StoreCard({ store }: { store: EnterpriseStore }) {
  const authenticated = useSelector((state: RootState) => state.auth.isAuthenticated);
  const [following, setFollowing] = useState(false);
  const [busy, setBusy] = useState(false);
  async function follow() {
    if (!authenticated) { window.location.href = '/login?next=/'; return; }
    if (store.id <= 0) { window.location.href = '/store'; return; }
    setBusy(true);
    try {
      if (following) await api.delete(`/show-love/vendors/${store.id}/follow`); else await api.post(`/show-love/vendors/${store.id}/follow`);
      setFollowing(value => !value);
    } finally { setBusy(false); }
  }
  return (
    <div className="group min-w-[220px] snap-start overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition hover:-translate-y-1 hover:shadow-lg">
      <div className="flex h-16 items-center justify-center border-b border-[#9CA3AF] wmpc-metallic-silver">
        <span className="flex h-12 w-12 items-center justify-center overflow-hidden rounded-xl border-2 border-white bg-[#232F3E] text-sm font-black text-white shadow">{store.logo ? <SmartImage src={store.logo} alt="" className="h-full w-full object-cover" /> : store.initials}</span>
      </div>
      <div className="p-3 text-center">
        <h3 className="truncate text-xs font-extrabold text-slate-900">{store.name}{store.verified && <span className="ml-1 text-emerald-600" title="Verified seller">✓</span>}</h3>
        <p className="mt-1 flex items-center justify-center gap-1 text-[10px]"><span className="flex text-amber-400">★★★★★</span><b>{store.rating.toFixed(1)}</b><span className="text-slate-400">({store.reviews >= 1000 ? `${(store.reviews / 1000).toFixed(1)}K` : store.reviews}) · {store.products} products</span></p>
        <p className="mt-0.5 truncate text-[9px] text-slate-400">{store.location || 'Online store'}</p>
        <div className="mt-2.5 flex gap-2">
          <button onClick={follow} disabled={busy} className={`flex-1 rounded-lg border py-1.5 text-[9px] font-extrabold transition ${following ? 'border-primary-700 bg-primary-700 text-white' : 'border-primary-200 text-primary-700 hover:bg-[#E5E7EB]'}`}>{following ? 'Following' : 'Follow'}</button>
          <Link href={store.id > 0 ? `/stores/${store.id}` : '/store'} className="flex-1 rounded-lg bg-primary-700 py-1.5 text-center text-[9px] font-extrabold text-white transition hover:bg-primary-900">Visit Store</Link>
        </div>
      </div>
    </div>
  );
}

export function PopularStores({ stores, loading }: { stores: EnterpriseStore[]; loading: boolean }) {
  return (
    <section aria-label="Popular stores" className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="mb-3 flex items-center justify-between">
        <div>
          <h2 className="text-sm font-extrabold text-slate-900">Popular Stores</h2>
          <p className="mt-0.5 text-[10px] text-slate-500">Trusted sellers with the happiest customers.</p>
        </div>
        <Link href="/store" className="rounded-full border border-primary-200 px-3 py-1.5 text-[10px] font-bold text-primary-700 transition hover:bg-[#E5E7EB]">View All Stores</Link>
      </div>
      {loading ? (
        <div className="flex gap-3 overflow-hidden">{Array.from({ length: 5 }).map((_, index) => <div key={index} className="h-44 min-w-[220px] animate-pulse rounded-2xl bg-slate-100" />)}</div>
      ) : stores.length ? (
        <div className="flex snap-x gap-3 overflow-x-auto pb-1">{stores.map(store => <StoreCard key={store.id} store={store} />)}</div>
      ) : <div className="rounded-xl bg-slate-50 py-12 text-center text-xs text-slate-500">Popular stores will appear after sellers receive ratings.</div>}
    </section>
  );
}

export function NearbyMarketplace({ stores, locationLabel, loading }: { stores: EnterpriseStore[]; locationLabel: string; loading: boolean }) {
  const sorted = [...stores].sort((a, b) => (a.distanceKm ?? Infinity) - (b.distanceKm ?? Infinity));
  return (
    <section aria-label="Near you" className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#E5E7EB] text-slate-700 ring-1 ring-slate-300"><MarketplaceIcon name="pin" className="h-4 w-4" /></span>
          <div>
            <h2 className="text-sm font-extrabold text-slate-900">Near You</h2>
            <p className="text-[10px] text-slate-500">Stores and services around <b>{locationLabel}</b></p>
          </div>
        </div>
        <Link href="/services" className="shrink-0 rounded-full border border-primary-200 px-3 py-1.5 text-[10px] font-bold text-primary-700 transition hover:bg-[#E5E7EB]">Explore Services</Link>
      </div>
      {loading ? (
        <div className="flex gap-3 overflow-hidden">{Array.from({ length: 4 }).map((_, index) => <div key={index} className="h-20 min-w-[240px] animate-pulse rounded-xl bg-slate-100" />)}</div>
      ) : sorted.length ? (
        <div className="flex snap-x gap-3 overflow-x-auto pb-1">
          {sorted.slice(0, 6).map(store => (
            <Link key={store.id} href={store.id > 0 ? `/stores/${store.id}` : '/store'} className="flex min-w-[240px] snap-start items-center gap-3 rounded-xl border border-slate-100 bg-slate-50/50 p-3 transition hover:border-primary-300 hover:bg-[#E5E7EB]/50">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-slate-900 to-primary-800 text-[10px] font-black text-white">{store.logo ? <SmartImage src={store.logo} alt="" className="h-full w-full object-cover" /> : store.initials}</span>
              <span className="min-w-0 flex-1">
                <strong className="block truncate text-[11px] text-slate-900">{store.name}{store.verified && <span className="ml-1 text-emerald-600">✓</span>}</strong>
                <span className="block truncate text-[9px] text-slate-500">⭐ {store.rating.toFixed(1)} · {store.products} products</span>
              </span>
              <span className="shrink-0 rounded-full bg-[#E5E7EB] px-2 py-1 text-[9px] font-bold text-slate-700 ring-1 ring-slate-300">{store.distanceKm != null ? `${store.distanceKm.toFixed(1)} km away` : 'Near you'}</span>
            </Link>
          ))}
        </div>
      ) : <div className="rounded-xl bg-slate-50 py-12 text-center text-xs text-slate-500">Set your location to discover nearby stores and services.</div>}
    </section>
  );
}

export function VideoShopping({ streams, products, loading }: { streams: HomeLiveStream[]; products: Product[]; loading: boolean }) {
  const videos = streams.filter(stream => stream.thumbnail_url).slice(0, 4);
  const item = products[0];
  return (
    <section aria-label="Shop through video" className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="mb-3 flex items-center justify-between">
        <div>
          <h2 className="flex items-center gap-2 text-sm font-extrabold text-slate-900"><span aria-hidden="true">🎬</span>Shop Through Video</h2>
          <p className="mt-0.5 text-[10px] text-slate-500">Product demos and seller stories — watch without leaving the marketplace.</p>
        </div>
        <Link href="/live" className="rounded-full border border-primary-200 px-3 py-1.5 text-[10px] font-bold text-primary-700 transition hover:bg-[#E5E7EB]">See All Videos</Link>
      </div>
      {loading ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{Array.from({ length: 4 }).map((_, index) => <div key={index} className="aspect-video animate-pulse rounded-xl bg-slate-100" />)}</div>
      ) : videos.length ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {videos.map((stream, index) => (
            <Link key={stream.id} href={stream.id > 0 ? `/stream/${stream.id}` : '/live'} className="group overflow-hidden rounded-xl border border-slate-200 transition hover:-translate-y-0.5 hover:shadow-lg">
              <div className="relative aspect-video overflow-hidden bg-slate-900">
                <SmartImage src={stream.thumbnail_url ?? ''} fallbackSrc={IMAGE_FALLBACKS.liveThumbnail} alt="" sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw" className="h-full w-full object-cover opacity-90 transition group-hover:scale-105 group-hover:opacity-100" loading="lazy" />
                <span className="absolute inset-0 flex items-center justify-center"><span className="flex h-11 w-11 items-center justify-center rounded-full bg-white/90 text-slate-900 shadow-lg transition group-hover:scale-110"><MarketplaceIcon name="play" className="h-5 w-5" /></span></span>
              </div>
              <div className="p-3">
                <p className="truncate text-[10px] font-bold text-slate-800">{stream.title}</p>
                <p className="mt-0.5 truncate text-[9px] text-slate-500">By {stream.vendor?.vendor_profile?.business_name || 'WMPC Vendor'}</p>
                {index === 0 && item && <p className="mt-1.5 text-[10px] font-extrabold text-primary-700">{item.name} · {formatNaira(Number(item.price))}</p>}
                <span className="mt-1.5 inline-flex items-center gap-1 rounded-lg bg-primary-700 px-2.5 py-1 text-[9px] font-bold text-white">Shop</span>
              </div>
            </Link>
          ))}
        </div>
      ) : <div className="rounded-xl bg-slate-50 py-12 text-center text-xs text-slate-500">Videos will appear when sellers publish stream recordings.</div>}
    </section>
  );
}
