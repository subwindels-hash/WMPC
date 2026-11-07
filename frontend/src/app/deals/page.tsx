'use client';

import { useEffect, useMemo, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import api from '@/lib/api';
import { formatNaira } from '@/lib/constants';
import LocalizedPrice from '@/components/localization/LocalizedPrice';
import ProductReactionButtons from '@/components/products/ProductReactionButtons';

type DealApiItem = {
  [key: string]: unknown;
  id?: number;
  product_id?: number;
  name?: string;
  title?: string;
  price?: number | string;
  discount_price?: number | string;
  sale_price?: number | string;
  original_price?: number | string;
  display_price?: number | string;
  image?: string;
  image_url?: string;
  images?: { images?: string[] } | string[];
  category?: { name?: string };
  product?: DealApiItem;
  stock_remaining?: number | null;
  ends_at?: string;
  average_rating?: number | string;
  rating_count?: number;
  vendor?: { vendor_profile?: { business_name?: string } };
};

type DealCard = {
  id: number;
  title: string;
  image: string;
  price: number;
  originalPrice: number;
  discount: number;
  rating: number;
  reviews: number;
  claimed: number;
  category: string;
  vendor: string;
  delivery: string;
  href: string;
  preview?: boolean;
};

/** Budget filter, recorded in the platform currency like every other price. */
const DEAL_BUDGET_NGN = 50000;

const DEAL_TABS = [
  'All Deals',
  'Lightning Deals',
  'Deal of the Day',
  'Electronics',
  'Fashion',
  'Home & Kitchen',
  'under-budget',
] as const;

/** Tab label; the budget tab is priced in the visitor's currency. */
function tabLabel(tab: (typeof DEAL_TABS)[number]): string {
  return tab === 'under-budget' ? `Under ${formatNaira(DEAL_BUDGET_NGN)}` : tab;
}

const PREVIEW_DEALS: DealCard[] = [
  {
    id: -101,
    title: 'Sony WH-1000XM5 Wireless Noise-Cancelling Headphones',
    image: '/images/demo-products/sony-wh-1000xm5.jpg',
    price: 289000,
    originalPrice: 359000,
    discount: 19,
    rating: 4.8,
    reviews: 324,
    claimed: 67,
    category: 'Electronics',
    vendor: 'Windels Audio Hub',
    delivery: 'FREE delivery tomorrow',
    href: '/products',
    preview: true,
  },
  {
    id: -102,
    title: 'Samsung Galaxy S24 Ultra 5G Smartphone',
    image: '/images/demo-products/samsung-galaxy-s24-ultra.jpg',
    price: 1149000,
    originalPrice: 1399000,
    discount: 18,
    rating: 4.7,
    reviews: 218,
    claimed: 43,
    category: 'Electronics',
    vendor: 'Marketplace Mobile Store',
    delivery: 'FREE delivery in 2 days',
    href: '/products',
    preview: true,
  },
  {
    id: -103,
    title: 'Premium Genuine Leather Work and Travel Bag',
    image: '/images/demo-products/premium-leather-bag.jpg',
    price: 68000,
    originalPrice: 95000,
    discount: 28,
    rating: 4.6,
    reviews: 97,
    claimed: 54,
    category: 'Fashion',
    vendor: 'Heritage Leather House',
    delivery: 'FREE delivery on eligible orders',
    href: '/products',
    preview: true,
  },
  {
    id: -104,
    title: 'JBL Charge 5 Portable Bluetooth Speaker',
    image: '/images/demo-products/jbl-charge-5.png',
    price: 96000,
    originalPrice: 128000,
    discount: 25,
    rating: 4.8,
    reviews: 186,
    claimed: 72,
    category: 'Electronics',
    vendor: 'Sound District',
    delivery: 'FREE delivery tomorrow',
    href: '/products',
    preview: true,
  },
  {
    id: -105,
    title: 'Ankara Print Midi Dress with Matching Headwrap',
    image: '/images/demo-products/ankara-print-dress.jpg',
    price: 24500,
    originalPrice: 38000,
    discount: 36,
    rating: 4.5,
    reviews: 73,
    claimed: 38,
    category: 'Fashion',
    vendor: 'Kora Style Studio',
    delivery: 'FREE delivery on eligible orders',
    href: '/products',
    preview: true,
  },
  {
    id: -106,
    title: 'Apple Watch Series 9 GPS Smartwatch',
    image: '/images/demo-products/apple-watch-series-9.webp',
    price: 475000,
    originalPrice: 560000,
    discount: 15,
    rating: 4.7,
    reviews: 142,
    claimed: 61,
    category: 'Electronics',
    vendor: 'TechPoint WMPC',
    delivery: 'FREE delivery in 2 days',
    href: '/products',
    preview: true,
  },
  {
    id: -107,
    title: 'Fresh Farm Vegetable Basket for the Family',
    image: '/images/demo-products/fresh-vegetable-basket.png',
    price: 18500,
    originalPrice: 24000,
    discount: 23,
    rating: 4.6,
    reviews: 51,
    claimed: 29,
    category: 'Home & Kitchen',
    vendor: 'Green Basket Market',
    delivery: 'Local delivery options at checkout',
    href: '/products',
    preview: true,
  },
  {
    id: -108,
    title: 'Premium Home Cleaning Service — 3 Hour Visit',
    image: '/images/demo-products/premium-home-cleaning.jpg',
    price: 30000,
    originalPrice: 45000,
    discount: 33,
    rating: 4.9,
    reviews: 88,
    claimed: 47,
    category: 'Home & Kitchen',
    vendor: 'NeatNest Services',
    delivery: 'Book a time that works for you',
    href: '/products',
    preview: true,
  },
];

function numberValue(value: unknown, fallback = 0) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function stringValue(value: unknown, fallback: string) {
  return typeof value === 'string' && value.trim() ? value : fallback;
}

function firstImage(item: DealApiItem) {
  const product = item.product ?? item;
  const direct = product.image ?? product.image_url;
  if (typeof direct === 'string' && direct) return direct;
  const images = product.images;
  if (Array.isArray(images) && typeof images[0] === 'string') return images[0];
  if (images && !Array.isArray(images) && typeof images === 'object') {
    const nestedImages = images.images;
    if (Array.isArray(nestedImages) && typeof nestedImages[0] === 'string') return nestedImages[0];
  }
  return '/images/marketplace-fallback.png';
}

function normalizeDeal(item: DealApiItem, index: number): DealCard {
  const product = item.product ?? item;
  const salePrice = numberValue(item.discount_price ?? item.sale_price ?? item.display_price ?? product.display_price ?? item.price ?? product.price, 0);
  const originalPrice = numberValue(item.original_price ?? item.price ?? product.price, salePrice);
  const discount = originalPrice > salePrice ? Math.round(((originalPrice - salePrice) / originalPrice) * 100) : 10;
  const id = numberValue(item.product_id ?? product.id, index + 1);
  const vendor = item.vendor?.vendor_profile?.business_name || product.vendor?.vendor_profile?.business_name || 'Verified WMPC seller';
  return {
    id,
    title: stringValue(product.name ?? product.title, 'WMPC marketplace deal'),
    image: firstImage(item),
    price: salePrice,
    originalPrice,
    discount,
    rating: numberValue(product.average_rating, 4.5),
    reviews: numberValue(product.rating_count, 0),
    claimed: Math.min(92, Math.max(12, 28 + index * 9)),
    category: stringValue(product.category?.name, 'Marketplace'),
    vendor,
    delivery: 'Delivery options shown at checkout',
    href: id > 0 ? `/products/${id}` : '/products',
  };
}

function DealProductCard({ deal, priority = false }: { deal: DealCard; priority?: boolean }) {
  const [saved, setSaved] = useState(false);
  return (
    <article className="group flex min-w-0 flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm transition duration-200 hover:-translate-y-0.5 hover:border-slate-400 hover:shadow-lg">
      <div className="relative aspect-square overflow-hidden bg-slate-50">
        <span className="absolute left-2 top-2 z-10 rounded-sm bg-rose-600 px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wide text-white">{deal.discount}% off</span>
        {deal.preview && <span className="absolute right-2 top-2 z-10 rounded-sm bg-white/90 px-1.5 py-0.5 text-[8px] font-bold text-slate-700 ring-1 ring-slate-200">Preview</span>}
        <button type="button" aria-label={saved ? `Remove ${deal.title} from saved deals` : `Save ${deal.title}`} onClick={() => setSaved(value => !value)} className={`absolute bottom-2 right-2 z-10 flex h-7 w-7 items-center justify-center rounded-full bg-white/95 text-sm shadow-sm transition hover:scale-105 ${saved ? 'text-rose-600' : 'text-slate-500'}`}>
          {saved ? '♥' : '♡'}
        </button>
        <Link href={deal.href} aria-label={`View ${deal.title}`} className="block h-full">
          <Image src={deal.image} alt="" fill priority={priority} sizes="(max-width: 640px) 46vw, (max-width: 1024px) 24vw, 200px" className="object-contain p-3 transition duration-300 group-hover:scale-105" />
        </Link>
      </div>
      <div className="flex flex-1 flex-col p-2.5">
        <p className="text-[9px] font-black uppercase tracking-wide text-rose-600">Limited time deal</p>
        <Link href={deal.href} className="mt-1 block">
          <h2 className="line-clamp-2 min-h-8 text-xs font-semibold leading-4 text-slate-900 group-hover:text-primary-700">{deal.title}</h2>
        </Link>
        <p className="mt-1 truncate text-[9px] text-slate-500">{deal.vendor}</p>
        <div className="mt-1 flex items-center gap-1.5 text-[10px]">
          <span className="tracking-tight text-amber-500" aria-label={`${deal.rating} out of 5 stars`}>★★★★★</span>
          <span className="font-semibold text-slate-700">{deal.rating.toFixed(1)}</span>
          <span className="text-slate-400">({deal.reviews})</span>
        </div>
        <div className="mt-1.5 flex items-baseline gap-1.5">
          <span className="text-base font-black tracking-tight text-slate-950"><LocalizedPrice amount={deal.price} /></span>
          <span className="text-[10px] text-slate-400 line-through"><LocalizedPrice amount={deal.originalPrice} /></span>
        </div>
        <p className="mt-1 text-[9px] font-semibold text-rose-600">{deal.claimed}% claimed</p>
        <div className="mt-1 h-1 overflow-hidden rounded-full bg-slate-200" aria-label={`${deal.claimed}% claimed`} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={deal.claimed}>
          <div className="h-full rounded-full bg-rose-600 transition-all" style={{ width: `${deal.claimed}%` }} />
        </div>
        <p className="mt-1.5 text-[9px] leading-3.5 text-slate-600">{deal.delivery}</p>
        {!deal.preview && <ProductReactionButtons product={{ id: deal.id, name: deal.title }} className="mt-1.5" />}
        <Link href={deal.href} className="mt-2 inline-flex min-h-8 items-center justify-center rounded-lg bg-[#232F3E] px-2.5 py-1.5 text-[10px] font-extrabold text-white transition hover:bg-[#37475A]">View deal</Link>
      </div>
    </article>
  );
}

function DealFilters() {
  return (
    <aside className="hidden rounded-xl border border-slate-200 bg-white p-4 shadow-sm lg:block">
      <div className="flex items-center justify-between border-b border-slate-200 pb-3">
        <h2 className="text-sm font-extrabold text-slate-900">Deals</h2>
        <span className="text-[10px] font-semibold text-slate-400">Filter</span>
      </div>
      <div className="space-y-5 pt-4 text-xs">
        <fieldset>
          <legend className="font-extrabold text-slate-900">Deal type</legend>
          <label className="mt-3 flex items-center gap-2 text-slate-600"><input type="checkbox" defaultChecked className="accent-rose-600" /> All deals</label>
          <label className="mt-2 flex items-center gap-2 text-slate-600"><input type="checkbox" className="accent-rose-600" /> Lightning deals</label>
          <label className="mt-2 flex items-center gap-2 text-slate-600"><input type="checkbox" className="accent-rose-600" /> Deal of the day</label>
        </fieldset>
        <fieldset className="border-t border-slate-100 pt-4">
          <legend className="font-extrabold text-slate-900">Department</legend>
          {['Electronics', 'Fashion', 'Home & Kitchen', 'Food & grocery'].map(item => <label key={item} className="mt-3 flex items-center gap-2 text-slate-600"><input type="checkbox" className="accent-rose-600" /> {item}</label>)}
        </fieldset>
        <fieldset className="border-t border-slate-100 pt-4">
          <legend className="font-extrabold text-slate-900">Discount</legend>
          {['10% off or more', '25% off or more', '50% off or more'].map(item => <label key={item} className="mt-3 flex items-center gap-2 text-slate-600"><input type="checkbox" className="accent-rose-600" /> {item}</label>)}
        </fieldset>
        <fieldset className="border-t border-slate-100 pt-4">
          <legend className="font-extrabold text-slate-900">Customer rating</legend>
          <button type="button" className="mt-3 block text-amber-600 hover:underline">★★★★☆ &amp; up</button>
          <button type="button" className="mt-2 block text-amber-600 hover:underline">★★★☆☆ &amp; up</button>
        </fieldset>
      </div>
    </aside>
  );
}

export default function DealsPage() {
  const [liveDeals, setLiveDeals] = useState<DealApiItem[]>([]);
  const [activeTab, setActiveTab] = useState<(typeof DEAL_TABS)[number]>('All Deals');
  const [sort, setSort] = useState('featured');
  const [syncing, setSyncing] = useState(true);

  useEffect(() => {
    let active = true;
    api.get('/flash-sales').then(response => {
      const data = response.data?.data;
      if (active && Array.isArray(data)) setLiveDeals(data as DealApiItem[]);
    }).catch(() => undefined).finally(() => { if (active) setSyncing(false); });
    return () => { active = false; };
  }, []);

  const deals = useMemo(() => {
    const live = liveDeals.map(normalizeDeal);
    return live.length ? [...live, ...PREVIEW_DEALS.slice(0, Math.max(0, 8 - live.length))] : PREVIEW_DEALS;
  }, [liveDeals]);

  const filteredDeals = useMemo(() => {
    let result = deals;
    if (activeTab === 'Electronics' || activeTab === 'Fashion' || activeTab === 'Home & Kitchen') result = result.filter(deal => deal.category === activeTab);
    if (activeTab === 'under-budget') result = result.filter((deal) => deal.price < DEAL_BUDGET_NGN);
    if (sort === 'price-low') result = [...result].sort((a, b) => a.price - b.price);
    if (sort === 'price-high') result = [...result].sort((a, b) => b.price - a.price);
    if (sort === 'discount') result = [...result].sort((a, b) => b.discount - a.discount);
    return result;
  }, [activeTab, deals, sort]);

  return (
    <main className="min-h-screen bg-[#eaeded] text-slate-900">
      <section className="border-b border-[#37475A] bg-[#131A22] text-white">
        <div className="mx-auto max-w-[1440px] px-4 py-7 sm:px-6 lg:px-8">
          <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-300"><Link href="/" className="hover:text-white hover:underline">Home</Link><span>/</span><span className="text-white">Deals</span></nav>
          <div className="mt-5 flex flex-wrap items-end justify-between gap-5">
            <div>
              <p className="text-[10px] font-black uppercase tracking-[0.24em] text-[#C0C0C0]">WMPC deal store</p>
              <h1 className="mt-2 text-3xl font-black tracking-tight sm:text-4xl">Today&apos;s Deals</h1>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-300">Discover limited-time savings from verified sellers, with clear pricing, ratings and delivery information before you shop.</p>
            </div>
            <div className="rounded-xl border border-white/15 bg-[#232F3E] px-4 py-3 text-left sm:min-w-56">
              <p className="text-[10px] font-black uppercase tracking-[0.18em] text-slate-300">Deal drop</p>
              <p className="mt-1 text-lg font-black">New savings every day</p>
              <p className="mt-1 text-[10px] text-slate-300">Save your favourites before stock runs out.</p>
            </div>
          </div>
        </div>
      </section>

      <div className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-[1440px] gap-2 overflow-x-auto px-4 py-3 sm:px-6 lg:px-8">
          {DEAL_TABS.map(tab => <button key={tab} type="button" onClick={() => setActiveTab(tab)} className={`shrink-0 rounded-full px-4 py-2 text-xs font-bold transition ${activeTab === tab ? 'bg-[#232F3E] text-white shadow-sm' : 'border border-slate-200 bg-white text-slate-600 hover:border-slate-400 hover:bg-[#E5E7EB]'}`}>{tabLabel(tab)}</button>)}
        </div>
      </div>

      <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
          <div>
            <h2 className="text-sm font-extrabold text-slate-900">{tabLabel(activeTab)}</h2>
            <p className="mt-0.5 text-[11px] text-slate-500">{syncing ? 'Checking the live deal feed · preview products are ready to browse' : liveDeals.length ? 'Live flash-sale inventory plus WMPC previews' : 'Preview products shown while the live deal feed is unavailable'}</p>
          </div>
          <label className="flex items-center gap-2 text-xs font-semibold text-slate-600">Sort by <select value={sort} onChange={event => setSort(event.target.value)} className="min-h-9 rounded-lg border border-slate-300 bg-white px-3 text-xs"><option value="featured">Featured</option><option value="discount">Biggest discount</option><option value="price-low">Price: low to high</option><option value="price-high">Price: high to low</option></select></label>
        </div>

        <div className="grid gap-5 lg:grid-cols-[220px_minmax(0,1fr)]">
          <DealFilters />
          <section aria-label="Deal products">
            {filteredDeals.length ? <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6">{filteredDeals.map((deal, index) => <DealProductCard key={`${deal.id}-${deal.title}`} deal={deal} priority={index < 4} />)}</div> : <div className="rounded-xl border border-slate-200 bg-white p-10 text-center"><p className="text-3xl">🛍️</p><h2 className="mt-3 text-base font-extrabold">No deals in this department yet</h2><p className="mt-1 text-sm text-slate-500">Try another tab to keep exploring WMPC savings.</p><button type="button" onClick={() => setActiveTab('All Deals')} className="mt-4 rounded-lg bg-[#232F3E] px-4 py-2 text-xs font-bold text-white">Show all deals</button></div>}
          </section>
        </div>
      </div>
    </main>
  );
}
