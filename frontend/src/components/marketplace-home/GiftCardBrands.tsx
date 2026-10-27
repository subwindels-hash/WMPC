'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import api from '@/lib/api';

// ---------------------------------------------------------------------------
// Gift-card line for the marketplace homepage — one straight rail below
// "More products to explore". The mixed-media promotional carousel now sits
// above "Discover your next best seller" elsewhere on the homepage.
//
// The rail always opens with the WMPC native gift card, then shows one tile
// per connected external gift card brand. Brands are never invented here: the
// tiles come from the live `/external-gift-cards/brands` catalogue, and the
// count in the header follows those external brands (the WMPC native card is
// deliberately not counted).
// ---------------------------------------------------------------------------

export interface HomeGiftCardBrand {
  id: number;
  name: string;
  logo_url: string | null;
  category: string | null;
}

/** Header count: external gift card brands only — the WMPC native card is not a brand. */
export function externalBrandCount(brands: HomeGiftCardBrand[]): number {
  return brands.length;
}

/** Deterministic avatar hue per brand name — fallback when a provider has no logo. */
export function brandAvatarHue(name: string): number {
  let hash = 0;
  for (let index = 0; index < name.length; index += 1) {
    hash = (hash * 31 + name.charCodeAt(index)) % 360;
  }
  return hash;
}

function WmpcGiftCardTile() {
  return (
    <Link
      href="/gift-cards"
      className="group flex h-[132px] flex-col justify-between rounded-xl border border-[#b8860b]/50 p-3 text-[#2b1f06] shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
      style={{ background: 'linear-gradient(135deg,#8c6908 0%,#b8860b 14%,#d4af37 32%,#f7e084 52%,#d4af37 74%,#b8860b 88%,#7a5a06 100%)' }}
    >
      <div className="flex items-center justify-between">
        <span className="text-xl" aria-hidden="true">🎁</span>
        <span className="rounded-full bg-[#2b1f06]/80 px-1.5 py-0.5 text-[8px] font-black uppercase tracking-widest text-[#f7e084]">WMPC</span>
      </div>
      <div>
        <p className="text-xs font-black leading-tight">WMPC Gift Card</p>
        <p className="mt-1 text-[9px] font-semibold text-[#3b2a05]">Buy a Gift Card</p>
      </div>
    </Link>
  );
}

function GiftCardBrandTile({ brand }: { brand: HomeGiftCardBrand }) {
  const initials = brand.name.trim().slice(0, 2).toUpperCase() || '🎁';
  return (
    <Link
      href="/gift-cards/external"
      className="group flex h-[132px] flex-col justify-between rounded-xl border border-slate-200 bg-white p-3 shadow-sm transition hover:-translate-y-0.5 hover:border-primary-300 hover:shadow-md"
    >
      <div className="flex h-11 items-center">
        {brand.logo_url ? (
          // Intrinsic max-height logo inside a fixed h-11 flex row.
          // eslint-disable-next-line @next/next/no-img-element -- intrinsic brand logo sizing
          <img src={brand.logo_url} alt="" className="max-h-11 max-w-full object-contain" loading="lazy" />
        ) : (
          <span
            aria-hidden="true"
            className="flex h-10 w-10 items-center justify-center rounded-full text-xs font-black text-white"
            style={{ backgroundColor: `hsl(${brandAvatarHue(brand.name)} 55% 42%)` }}
          >
            {initials}
          </span>
        )}
      </div>
      <div>
        <p className="line-clamp-2 text-[11px] font-extrabold leading-tight text-slate-900">{brand.name}</p>
        <p className="mt-1 text-[9px] font-semibold uppercase tracking-wide text-slate-500">{brand.category ?? 'Gift card'}</p>
      </div>
    </Link>
  );
}

function GiftCardTileSkeleton() {
  return <div className="h-[132px] w-full animate-pulse rounded-xl border border-slate-200 bg-slate-100" />;
}

export default function GiftCardBrands() {
  const [brands, setBrands] = useState<HomeGiftCardBrand[]>([]);
  const [loading, setLoading] = useState(true);
  const railRef = useRef<HTMLDivElement>(null);
  const scroll = (direction: -1 | 1) => railRef.current?.scrollBy({ left: direction * 320, behavior: 'smooth' });

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const response = await api.get('/external-gift-cards/brands', { params: { limit: 24 } });
        const items = Array.isArray(response.data?.data) ? (response.data.data as HomeGiftCardBrand[]) : [];
        if (!cancelled) setBrands(items);
      } catch {
        // The WMPC native card still renders; external brands simply stay empty.
        if (!cancelled) setBrands([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  const count = externalBrandCount(brands);

  return (
    <section aria-labelledby="gift-card-brands-heading" className="mt-3 min-w-0 rounded-xl border border-slate-200 bg-white p-3 shadow-sm sm:p-4">
      <div className="mb-3 flex items-center justify-between">
        <div>
          <h2 id="gift-card-brands-heading" className="text-sm font-extrabold text-slate-900">Gift cards</h2>
          <p className="mt-0.5 text-[10px] text-slate-500">WMPC gift cards and cards from connected global brands.</p>
        </div>
        <div className="flex items-center gap-2">
          {loading ? (
            <span className="h-4 w-14 animate-pulse rounded-full bg-slate-100" aria-hidden="true" />
          ) : (
            <span data-testid="gift-card-brand-count" className="rounded-full bg-primary-50 px-2 py-0.5 text-[10px] font-bold text-primary-700">
              {count} <span>brands</span>
            </span>
          )}
          <Link href="/gift-cards/external" className="text-[10px] font-bold text-primary-700">View all →</Link>
        </div>
      </div>

      <div className="flex items-center gap-1">
        <button type="button" aria-label="Scroll gift cards left" onClick={() => scroll(-1)} className="hidden h-6 w-6 shrink-0 items-center justify-center rounded-full border border-slate-200 text-xs text-slate-600 hover:border-primary-300 sm:flex">‹</button>
        <div
          ref={railRef}
          role="region"
          aria-label="Gift cards in one straight line. Scroll horizontally for more."
          className="flex min-w-0 flex-1 flex-nowrap snap-x gap-2 overflow-x-auto pb-2"
        >
          <div className="w-[158px] shrink-0 snap-start">
            <WmpcGiftCardTile />
          </div>
          {loading ? (
            Array.from({ length: 3 }).map((_, index) => (
              <div key={index} className="w-[158px] shrink-0 snap-start">
                <GiftCardTileSkeleton />
              </div>
            ))
          ) : (
            brands.map((brand) => (
              <div key={brand.id} className="w-[158px] shrink-0 snap-start">
                <GiftCardBrandTile brand={brand} />
              </div>
            ))
          )}
        </div>
        <button type="button" aria-label="Scroll gift cards right" onClick={() => scroll(1)} className="hidden h-6 w-6 shrink-0 items-center justify-center rounded-full border border-slate-200 text-xs text-slate-600 hover:border-primary-300 sm:flex">›</button>
      </div>
    </section>
  );
}
