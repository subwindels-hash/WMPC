'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import CartDrawer from '@/components/cart/CartDrawer';
import B2BLiveSection from './B2BLiveSection';
import B2BEventsSection from './B2BEventsSection';
import AnnouncementBar from '@/components/layout/AnnouncementBar';
import FoodQuickOrder from '@/components/food/FoodQuickOrder';
import ProductGrid from '@/components/products/ProductGrid';
import SupplierCard from '@/components/marketplace/SupplierCard';
import RecentlyViewed from '@/components/marketplace/RecentlyViewed';
import { useMarketplace } from '@/components/marketplace/MarketplaceContext';
import styles from '@/components/marketplace/marketplace.module.css';
import B2BHeader from './B2BHeader';
import B2BNavigation from './B2BNavigation';
import B2BSourcingHub from './B2BSourcingHub';
import B2BProductDiscovery from './B2BProductDiscovery';
import ProductCategoriesShowcase from './ProductCategoriesShowcase';
import { CategoriesForYou, QuickLinks } from './B2BHero';
import MobileB2BNav from './MobileB2BNav';
import { RfqSection, ShopWithPhoto, VoiceShopping } from './B2BSections';
import { useB2BHome } from './useB2BHome';
import type { B2BHomepageConfig } from './types';
import type { Product } from '@/types/product.types';

const SECTION_FALLBACKS: Record<string, number> = { hero: 10, foodVendors: 15, categoryShowcase: 18, quickLinks: 20, trending: 25, flashDeals: 30, liveShopping: 40, categoriesForYou: 50, topDeals: 70, newArrivals: 80, verifiedVendors: 90, manufacturers: 100, wholesale: 110, events: 115, rfq: 120, shopWithPhoto: 130, aiAssistant: 140, voiceShopping: 150, shopNearYou: 160, shopNigeria: 170, bestSellers: 180, inspiration: 190, liveNow: 200, services: 210, recommended: 220, frequentlySearched: 230, trust: 240, appPromo: 250 };

function Collection({ title, products }: { title: string; products: Product[] }) {
  if (!products.length) return null;
  return <section><div className="mb-4 flex items-center justify-between"><h2 className="text-lg font-bold">{title}</h2><Link href="/products" className="text-xs font-semibold text-orange-800">View catalog →</Link></div><ProductGrid products={products.slice(0, 6)} /></section>;
}

export default function B2BHome() {
  const { data, loading, error, liveError, retry } = useB2BHome();
  const { chrome } = useMarketplace();
  const [menuOpen, setMenuOpen] = useState(false);
  const config = (data.homepage?.config ?? {}) as B2BHomepageConfig;
  const sections = useMemo(() => new Map((config.sections ?? []).map(section => [section.key, section])), [config.sections]);
  const enabled = (key: string) => sections.get(key)?.enabled !== false;
  const order = (key: string) => sections.get(key)?.order ?? SECTION_FALLBACKS[key] ?? 1000;
  const supplierMap = new Map(data.products.filter(product => product.vendor?.id).map(product => [product.vendor!.id, product.vendor!]));
  const suppliers = [...supplierMap.values()];
  const verified = suppliers.filter(vendor => vendor.vendor_profile?.is_verified);
  const catalogNotice = error ? <div role="alert" className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">{error}<button onClick={retry} className="ml-3 underline">Retry catalog</button></div> : null;
  const foodSection = enabled('foodVendors') ? <FoodQuickOrder limit={4} /> : null;
  const liveSection = <><B2BLiveSection streams={data.streams} loading={loading} error={liveError} onRetry={retry} />{foodSection}</>;
  const eventsSection = enabled('events') ? <B2BEventsSection /> : null;
  const modules: Record<string, React.ReactNode> = {
    hero: <div className="space-y-5"><B2BSourcingHub categories={data.categories} config={config.hero} loading={loading} />{enabled('liveShopping') && liveSection}</div>,
    foodVendors: !enabled('liveShopping') && !enabled('liveNow') ? foodSection : null,
    categoryShowcase: <ProductCategoriesShowcase categories={data.categories} products={data.products} config={config.categoryShowcase} loading={loading} />,
    quickLinks: <QuickLinks />,
    trending: <B2BProductDiscovery products={data.products} loading={loading} />,
    flashDeals: <Collection title="Current price opportunities" products={data.products.filter(product => Number(product.display_price ?? product.price) < Number(product.price))} />,
    liveShopping: !enabled('hero') ? <div className="space-y-5">{liveSection}</div> : null,
    categoriesForYou: data.categories.length ? <CategoriesForYou categories={data.categories} loading={loading} /> : null,
    topDeals: <div className="space-y-5"><Link href="/deals" className={styles.secondary}>Browse published deals →</Link>{catalogNotice}</div>,
    newArrivals: <Collection title="Newest in this selection" products={[...data.products].sort((a,b) => Date.parse(b.created_at) - Date.parse(a.created_at))} />,
    verifiedVendors: verified.length ? <section><h2 className="mb-4 text-lg font-bold">Verified suppliers in this selection</h2><div className={styles.workspace}>{verified.slice(0, 3).map(vendor => <SupplierCard key={vendor.id} vendor={vendor} products={data.products.filter(product => product.vendor_id === vendor.id)} />)}</div></section> : null,
    manufacturers: suppliers.length ? <section><h2 className="mb-4 text-lg font-bold">Explore supplier catalogs</h2><p className="mb-4 text-xs text-neutral-500">Supplier profiles shown as published. Manufacturer or factory status is not inferred.</p><div className={styles.workspace}>{suppliers.slice(0, 3).map(vendor => <SupplierCard key={vendor.id} vendor={vendor} products={data.products.filter(product => product.vendor_id === vendor.id)} />)}</div></section> : null,
    wholesale: <div className="space-y-5"><section className={styles.panel}><h2 className="text-lg font-bold">Planning a larger purchase?</h2><p className="mt-2 text-xs text-neutral-600">Discuss quantity, packaging and availability with the supplier. Only published prices are shown; checkout confirms the payable amount.</p><Link href="/b2b" className={`${styles.secondary} mt-4`}>Open sourcing workspace →</Link></section>{eventsSection}</div>,
    events: !enabled('wholesale') ? eventsSection : null,
    rfq: !enabled('appPromo') ? <RfqSection locationLabel={data.locationLabel} /> : null,
    shopWithPhoto: <ShopWithPhoto />,
    aiAssistant: <Link href="/search?ai=1" className={styles.secondary}>Open AI product search →</Link>,
    voiceShopping: <VoiceShopping />,
    shopNearYou: <section className={styles.panel}><h2 className="text-sm font-bold">Find supplier stores</h2><p className="my-3 text-xs text-neutral-600">Browse published stores. Distance, delivery availability and local stock must be confirmed with each supplier.</p><Link href="/store" className={styles.secondary}>Explore stores →</Link></section>,
    shopNigeria: <section className={styles.panel}><h2 className="text-sm font-bold">Regional sourcing</h2><p className="my-3 text-xs text-neutral-600">{data.locationLabel ? `Your saved sourcing location: ${data.locationLabel}.` : "Supported regional pricing uses your saved delivery location, when available."}</p><Link href="/products" className={styles.secondary}>Browse the catalog →</Link></section>,
    bestSellers: <Collection title="Most ordered in this selection" products={data.products.filter(product => product.sales_count > 0).sort((a,b) => b.sales_count - a.sales_count)} />,
    inspiration: data.categories.length ? <section className={styles.panel}><h2 className="mb-4 text-sm font-bold">Explore a new department</h2><div className="flex flex-wrap gap-2">{data.categories.slice(0, 8).map(category => <Link key={category.id} href={`/products?categoryId=${category.id}`} className={styles.secondary}>{category.name}</Link>)}</div></section> : null,
    liveNow: !enabled('liveShopping') ? <div className="space-y-5">{liveSection}</div> : null, // avoid duplicating the same live sessions
    services: <section className={styles.panel}><h2 className="text-lg font-bold">Services for your business</h2><div className="mt-4 flex flex-wrap gap-3"><Link className={styles.secondary} href="/services">Find services</Link><Link className={styles.secondary} href="/procurement">Procurement workspace</Link><Link className={styles.secondary} href="/all-pages">All marketplace channels</Link></div></section>,
    recommended: <RecentlyViewed />,
    frequentlySearched: data.trendingSearches.length ? <section className={styles.panel}><h2 className="text-sm font-bold">Popular searches</h2><div className="mt-3 flex flex-wrap gap-2">{data.trendingSearches.map(term => <Link key={term} href={`/search?q=${encodeURIComponent(term)}`} className={styles.secondary}>{term}</Link>)}</div></section> : null,
    trust: <section className={styles.panel}><h2 className="text-sm font-bold">Understand your purchase</h2><div className="mt-4 grid gap-3 sm:grid-cols-4">{[['Buyer support', '/customer-care'], ['Returns & disputes', '/returns'], ['Shipping information', '/shipping'], ['Marketplace terms', '/terms']].map(([label, href]) => <Link key={href} href={href} className="text-xs text-orange-800 hover:underline">{label} →</Link>)}</div></section>,
    appPromo: <div className="space-y-5"><Link href="/app-store" className="text-xs text-neutral-600 hover:underline">Explore WMPC apps and integrations →</Link>{enabled('rfq') && <RfqSection locationLabel={data.locationLabel} />}</div>,
  };
  return <div className={styles.marketplace}>
    {!chrome && <><AnnouncementBar /><B2BHeader onMenuOpen={() => setMenuOpen(true)} /><B2BNavigation categories={data.categories} /></>}
    <main className={`${styles.container} flex flex-col gap-5`}>
      {Object.entries(modules).map(([key, content]) => enabled(key) && content ? <div key={key} style={{ order: order(key) }}>{content}</div> : null)}
      {!enabled('topDeals') && catalogNotice && <div style={{ order: order('topDeals') }}>{catalogNotice}</div>}
    </main>
    {!chrome && <><MobileB2BNav categories={data.categories} menuOpen={menuOpen} onMenuClose={() => setMenuOpen(false)} /><CartDrawer /></>}
  </div>;
}
