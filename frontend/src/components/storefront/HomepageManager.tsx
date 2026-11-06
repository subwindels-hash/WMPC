'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import api from '@/lib/api';
import toast from 'react-hot-toast';
import type { Homepage, HomepageTemplate } from '@/types/store.types';
import ChristmasCampaignEditor from './ChristmasCampaignEditor';
import PromoCarouselManager from './PromoCarouselManager';
import PromoShoppingCarouselSettings from './PromoShoppingCarouselSettings';

type MarketplaceSection = { key: string; enabled: boolean; order: number };

interface HeroSlide {
  eyebrow: string;
  heading: string;
  description: string;
  ctaText: string;
  ctaUrl: string;
  ctaSecondaryText: string;
  ctaSecondaryUrl: string;
  image: string;
  badge: string;
  countdownTo: string;
  active: boolean;
  startAt: string;
  endAt: string;
}

const MARKETPLACE_SECTION_LABELS: Record<string, string> = {
  hero: 'Hero / Live / Subscriptions', nigeriaServices: 'Other services (local & international)', trust: 'Trust bar', foodVendors: 'Food vendors (quick order)',
  popularCategories: 'Popular categories', topSellingProducts: 'Top selling products', discoverBestSellers: 'Discover best sellers', featuredProducts: 'Featured products',
  productPickForYou: 'Product pick for you', categoryShowcase: 'Product categories showcase', moreProducts: 'More products to explore', promoCarousel: 'Promotions in motion', promoShoppingCarousel: "Today's promotions (web)", giftCards: 'Gift cards (WMPC + external brands)', promotions: 'Promotional cards',
  upcomingEvents: 'Upcoming events & tickets', rfqRequest: 'Request for quotation (RFQ)', professionalServices: 'Professional services',
  topVendors: 'Top vendors', announcements: 'Announcements',
};

const ENTERPRISE_SECTION_LABELS: Record<string, string> = {
  hero: 'Hero promotion', quickCategories: 'Quick categories', flashSale: 'Flash sale', trending: 'Trending now',
  popularCategories: 'Popular categories', recommended: 'Recommended for you', liveShopping: 'Live shopping',
  bestSellers: 'Best sellers', newArrivals: 'New arrivals', popularStores: 'Popular stores', nearby: 'Near you',
  services: 'Services', creators: 'Creators', videoShopping: 'Video shopping', digital: 'Digital marketplace',
  featuredVendors: 'Featured vendors', giftCards: 'Gift cards', trust: 'Trust & safety', reviews: 'Customer reviews', discover: 'Discover',
};

const COMMERCE_SECTION_LABELS: Record<string, string> = {
  hero: 'Hero carousel', quickCards: 'Quick shopping cards', liveNow: 'Live Now (tabs)', flashDeals: 'Flash sale',
  todaysDeals: "Today's deals", shopByCategory: 'Shop by category', bestSellers: 'Best sellers', trending: 'Trending now',
  recommended: 'Recommended for you', continueShopping: 'Continue shopping', buyAgain: 'Buy again',
  featuredVendors: 'Featured vendors', shopLocal: 'Shop near you', stories: 'Vendor stories',
  creatorShopping: 'Creator shopping', aiShopping: 'AI shopping + compare', services: 'Services marketplace',
  digital: 'Digital products', food: 'Food near you', agriculture: 'Agriculture & livestock',
  giftCards: 'Gift cards', trust: 'Trust & safety', delivery: 'Delivery & logistics',
};

const SOURCING_SECTION_LABELS: Record<string, string> = {
  quickServices: 'Quick services', flashSale: 'Flash sale', liveNow: 'Live Now', trending: 'Trending products',
  wholesale: 'Wholesale direct', manufacturers: 'Find a manufacturer', verifiedSellers: 'Verified sellers',
  newArrivals: 'New arrivals', dealsByCategory: 'Deals by category', recommended: 'Recommended for you',
  nearby: 'Shop near you', globalSourcing: 'Global sourcing', creators: 'Creator shopping',
  sellerCta: 'Become a seller', promoBanner: 'Promotional banner',
};

const B2B_SECTION_LABELS: Record<string, string> = {
  hero: 'Hero carousel', foodVendors: 'Food vendors (quick order)', categoryShowcase: 'Product categories showcase',
  quickLinks: 'Quick marketplace links', flashDeals: 'Flash deals',
  liveShopping: 'Live shopping', categoriesForYou: 'Categories for you', trending: 'Trending products',
  topDeals: 'Top deals', newArrivals: 'New arrivals', verifiedVendors: 'Verified WMPC vendors',
  manufacturers: 'Discover manufacturers', wholesale: 'Wholesale & bulk buying', events: 'Upcoming events & tickets (below bulk buying)', rfq: 'Request for quotation',
  shopWithPhoto: 'Shop with a photo', aiAssistant: 'AI shopping assistant', voiceShopping: 'Voice shopping',
  shopNearYou: 'Shop near you', shopNigeria: 'Shop your region', bestSellers: 'Best sellers',
  inspiration: 'Product inspiration', liveNow: 'Live Now', services: 'Services marketplace',
  recommended: 'Recommended for you', frequentlySearched: 'Frequently searched',
  trust: 'Shop with confidence', appPromo: 'App download promo',
};

const CHRISTMAS_SECTION_LABELS: Record<string, string> = {
  hero: 'Christmas hero carousel + Mega Sale', benefits: 'Christmas benefits bar', countdown: 'Christmas countdown',
  quickCards: 'Christmas quick shopping cards', liveNow: 'Live Now — Christmas shopping', flashDeals: 'Christmas flash deals',
  topCategories: 'Shop top categories', popular: 'Popular this Christmas', giftGuide: 'Christmas gift guide',
  decor: 'Christmas home decor', fashion: 'Holiday fashion', food: 'Christmas food & grocery', toys: 'Toys & games',
  giftCards: 'Christmas gift cards', aiGiftFinder: 'Windels AI gift finder', giftsByBudget: 'Gifts by budget',
  featuredVendors: 'Featured Christmas vendors', shopNearYou: 'Christmas shopping near you',
  creatorPicks: 'Creator Christmas picks', community: 'Christmas community', services: 'Christmas services',
  delivery: 'Christmas delivery & logistics', trust: 'Trust & safety',
};

const TEMPLATE_DESC: Record<HomepageTemplate, string> = {
  CLASSIC: 'Hero banner + category rail + shuffled product grid.',
  MINIMAL: 'Clean single-column grid, typographic.',
  BOLD: 'Large promo tiles + high-contrast deals grid.',
  EDITORIAL: 'Magazine-style sections + curated collections.',
  DEALS: 'Flash-deals-first layout with countdowns.',
  MARKETPLACE: 'Premium WMPC marketplace with responsive hero, live commerce, subscriptions, products, vendors and announcements.',
  ENTERPRISE: 'Enterprise WMPC marketplace: mega menus, flash deals, live commerce, stores/services/creators/digital/AI.',
  COMMERCE: 'Amazon-inspired commerce marketplace: search-first header, mega menu, deals, live shopping, local/services/food/agriculture, AI.',
  SOURCING: '1688-inspired sourcing marketplace: category sidebar + hero + account panel, wholesale, manufacturers, global sourcing, live.',
  B2B: 'Alibaba-inspired B2B/B2C global marketplace: utility bar, multimodal search tabs, RFQ, wholesale, manufacturers, inspiration.',
  CHRISTMAS: 'Seasonal Merry Christmas marketplace: festive announcement bar, hero carousel + mega sale, gift guide, live shopping, scheduled campaign with auto-deactivation.',
};

function sectionLabels(template: HomepageTemplate): Record<string, string> {
  if (template === 'ENTERPRISE') return ENTERPRISE_SECTION_LABELS;
  if (template === 'COMMERCE') return COMMERCE_SECTION_LABELS;
  if (template === 'SOURCING') return SOURCING_SECTION_LABELS;
  if (template === 'B2B') return B2B_SECTION_LABELS;
  if (template === 'CHRISTMAS') return CHRISTMAS_SECTION_LABELS;
  return MARKETPLACE_SECTION_LABELS;
}

function defaultSlides(template: HomepageTemplate): HeroSlide[] {
  const image = template === 'CHRISTMAS' ? '/images/christmas-hero-tree.jpg' : template === 'ENTERPRISE' ? '/images/enterprise-hero-tech.jpg' : '/images/marketplace-hero-purple.jpg';
  const heading = template === 'CHRISTMAS' ? 'Merry Christmas' : template === 'ENTERPRISE' ? 'Big Deals. Great Products. One Marketplace.' : 'Big Deals. Bigger Savings.';
  return [{
    eyebrow: template === 'ENTERPRISE' ? 'WMPC ENTERPRISE MARKETPLACE' : 'MEGA DEALS', heading,
    description: 'Shop top products from trusted vendors and save more today.',
    ctaText: 'Shop Now', ctaUrl: '/products', ctaSecondaryText: 'Explore Deals', ctaSecondaryUrl: '/products?deals=1',
    image, badge: '', countdownTo: '', active: true, startAt: '', endAt: '',
  }];
}

function normalizeSlides(config: Record<string, unknown> | null, template: HomepageTemplate): HeroSlide[] {
  const hero = ((config ?? {}).hero ?? {}) as Record<string, any>;
  const defaultImage = template === 'CHRISTMAS' ? '/images/christmas-hero-tree.jpg' : template === 'ENTERPRISE' ? '/images/enterprise-hero-tech.jpg' : '/images/marketplace-hero-purple.jpg';
  if (Array.isArray(hero?.slides) && hero.slides.length) {
    return hero.slides.map((slide: any) => ({
      eyebrow: String(slide.eyebrow ?? ''), heading: String(slide.heading ?? ''),
      description: String(slide.description ?? ''), ctaText: String(slide.ctaText ?? ''),
      ctaUrl: String(slide.ctaUrl ?? '/products'), ctaSecondaryText: String(slide.ctaSecondaryText ?? ''),
      ctaSecondaryUrl: String(slide.ctaSecondaryUrl ?? ''), image: String(slide.image ?? defaultImage),
      badge: String(slide.badge ?? ''), countdownTo: String(slide.countdownTo ?? ''),
      active: slide.active !== false, startAt: String(slide.startAt ?? ''), endAt: String(slide.endAt ?? ''),
    }));
  }
  if (hero?.heading) {
    return [{
      eyebrow: String(hero.eyebrow ?? ''), heading: String(hero.heading),
      description: String(hero.description ?? ''), ctaText: String(hero.ctaText ?? ''),
      ctaUrl: String(hero.ctaUrl ?? '/products'), ctaSecondaryText: String(hero.ctaSecondaryText ?? ''),
      ctaSecondaryUrl: String(hero.ctaSecondaryUrl ?? ''), image: String(hero.image ?? defaultImage),
      badge: String(hero.badge ?? ''), countdownTo: String(hero.countdownTo ?? ''),
      active: true, startAt: '', endAt: '',
    }];
  }
  return defaultSlides(template);
}

function MarketplaceHeroEditor({ homepage, onSave }: { homepage: Homepage; onSave: (config: Record<string, unknown>) => Promise<void> }) {
  const [slides, setSlides] = useState<HeroSlide[]>(() => normalizeSlides(homepage.config, homepage.template));
  const [saving, setSaving] = useState(false);

  const update = (index: number, patch: Partial<HeroSlide>) => setSlides(prev => prev.map((slide, i) => (i === index ? { ...slide, ...patch } : slide)));
  const remove = (index: number) => setSlides(prev => prev.filter((_, i) => i !== index));
  const add = () => setSlides(prev => [...prev, { ...(prev[0] ?? defaultSlides(homepage.template)[0]), eyebrow: 'NEW CAMPAIGN', heading: 'New Campaign', active: true, startAt: '', endAt: '' }]);

  async function save() {
    setSaving(true);
    try {
      const hero = { ...((homepage.config?.hero as Record<string, unknown>) ?? {}), slides };
      await onSave({ ...(homepage.config ?? {}), hero });
      toast.success('Hero campaigns saved');
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || 'Failed to save hero campaigns');
    } finally {
      setSaving(false);
    }
  }

  const inputClass = 'w-full rounded border border-gray-200 px-2 py-1 text-[10px]';
  return (
    <details className="border-t pt-2">
      <summary className="cursor-pointer text-[10px] font-semibold">Hero campaigns · {slides.length} slide{slides.length === 1 ? '' : 's'}</summary>
      <div className="mt-2 space-y-3">
        {slides.map((slide, index) => (
          <div key={index} className="space-y-1 rounded-lg border border-gray-100 bg-white p-2">
            <div className="flex items-center justify-between gap-2">
              <strong className="text-[10px] text-gray-700">Slide {index + 1}</strong>
              <div className="flex items-center gap-2">
                <label className="flex items-center gap-1 text-[9px] text-gray-500">
                  <input type="checkbox" checked={slide.active} onChange={event => update(index, { active: event.target.checked })} />
                  Active
                </label>
                {slides.length > 1 && (
                  <button type="button" onClick={() => remove(index)} className="rounded border border-rose-200 px-1.5 py-0.5 text-[9px] font-semibold text-rose-600" aria-label={`Remove slide ${index + 1}`}>Remove</button>
                )}
              </div>
            </div>
            <input value={slide.eyebrow} onChange={event => update(index, { eyebrow: event.target.value })} placeholder="Eyebrow (e.g. MEGA DEALS)" className={inputClass} />
            <input value={slide.heading} onChange={event => update(index, { heading: event.target.value })} placeholder="Heading (use . for line break)" className={inputClass} />
            <textarea value={slide.description} onChange={event => update(index, { description: event.target.value })} placeholder="Description" rows={2} className={inputClass} />
            <div className="grid grid-cols-2 gap-1">
              <input value={slide.ctaText} onChange={event => update(index, { ctaText: event.target.value })} placeholder="Button text" className={inputClass} />
              <input value={slide.ctaUrl} onChange={event => update(index, { ctaUrl: event.target.value })} placeholder="Button URL" className={inputClass} />
              <input value={slide.ctaSecondaryText} onChange={event => update(index, { ctaSecondaryText: event.target.value })} placeholder="Secondary button text" className={inputClass} />
              <input value={slide.ctaSecondaryUrl} onChange={event => update(index, { ctaSecondaryUrl: event.target.value })} placeholder="Secondary button URL" className={inputClass} />
              <input value={slide.image} onChange={event => update(index, { image: event.target.value })} placeholder="Image path" className={inputClass} />
              <input value={slide.badge} onChange={event => update(index, { badge: event.target.value })} placeholder="Promo badge (optional)" className={inputClass} />
              <input type="datetime-local" value={slide.countdownTo ? slide.countdownTo.slice(0, 16) : ''} onChange={event => update(index, { countdownTo: event.target.value })} aria-label={`Slide ${index + 1} countdown ends`} className={inputClass} />
              <input type="datetime-local" value={slide.startAt ? slide.startAt.slice(0, 16) : ''} onChange={event => update(index, { startAt: event.target.value })} aria-label={`Slide ${index + 1} starts at`} className={inputClass} />
              <input type="datetime-local" value={slide.endAt ? slide.endAt.slice(0, 16) : ''} onChange={event => update(index, { endAt: event.target.value })} aria-label={`Slide ${index + 1} ends at`} className={inputClass} />
            </div>
          </div>
        ))}
        <div className="flex gap-2">
          <button type="button" onClick={add} className="rounded border border-gray-200 px-2 py-1 text-[10px] font-semibold text-gray-600">+ Add campaign</button>
          <button type="button" onClick={save} disabled={saving} className="rounded bg-primary-600 px-2 py-1 text-[10px] font-semibold text-white disabled:opacity-60">{saving ? 'Saving…' : 'Save campaigns'}</button>
        </div>
      </div>
    </details>
  );
}

/**
 * Session 4 — Multi-homepage template manager (Step 27).
 * Admin-controlled switching among the 6 templates (incl. the premium
 * MARKETPLACE variant). Activates exactly one (the backend enforces
 * single-active in a transaction) and edits template-specific config.
 */
export default function HomepageManager() {
  const [homepages, setHomepages] = useState<Homepage[]>([]);
  const [loading, setLoading] = useState(true);
  const [activating, setActivating] = useState<number | null>(null);

  async function load() {
    setLoading(true);
    try {
      const res = await api.get('/storefront/homepages');
      setHomepages(res.data?.data ?? []);
    } catch {
      setHomepages([]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function saveMarketplaceSections(homepage: Homepage, sections: Array<{ key: string; enabled: boolean; order: number }>) {
    setActivating(homepage.id);
    try {
      const nextConfig = { ...(homepage.config ?? {}), sections };
      await api.put(`/storefront/homepages/${homepage.id}/config`, { config: nextConfig });
      setHomepages(items => items.map(item => item.id === homepage.id ? { ...item, config: nextConfig } : item));
      toast.success('Marketplace sections updated');
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || 'Failed to update homepage sections');
    } finally { setActivating(null); }
  }

  async function saveMarketplaceConfig(homepage: Homepage, config: Record<string, unknown>) {
    setActivating(homepage.id);
    try {
      await api.put(`/storefront/homepages/${homepage.id}/config`, { config });
      setHomepages(items => items.map(item => item.id === homepage.id ? { ...item, config } : item));
    } finally { setActivating(null); }
  }

  async function activate(id: number, template: HomepageTemplate) {
    setActivating(id);
    try {
      await api.put(`/storefront/homepages/${id}/activate`);
      toast.success(`${template} storefront activated`);
      await load();
    } catch (err: any) {
      toast.error(err?.response?.data?.error?.message || 'Failed to switch template');
    } finally {
      setActivating(null);
    }
  }

  return (
    <Card title="Storefront homepage" subtitle="Multi-homepage system · admin-controlled switching">
      {loading ? (
        <div className="h-24 rounded-lg bg-gray-100 animate-pulse" />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {homepages.map((hp) => (
            <div
              key={hp.id}
              className={`rounded-lg border p-4 ${
                hp.is_active ? 'border-slate-500 bg-[#E5E7EB]' : 'border-gray-200'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <p className="font-semibold text-gray-900">{hp.name}</p>
                <div className="flex items-center gap-1">
                  {hp.is_default && (
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-gray-200 text-gray-700 font-medium">Default</span>
                  )}
                  {hp.is_active && (
                    <span className="text-xs px-2 py-0.5 rounded-full bg-primary-600 text-white">Active</span>
                  )}
                </div>
              </div>
              <p className="mt-1 text-xs text-gray-500">{TEMPLATE_DESC[hp.template]}</p>
              <p className="mt-1 text-[10px] uppercase tracking-wide text-gray-400">{hp.template}</p>
              {(hp.template === 'MARKETPLACE' || hp.template === 'ENTERPRISE' || hp.template === 'COMMERCE' || hp.template === 'SOURCING' || hp.template === 'B2B' || hp.template === 'CHRISTMAS') && (() => {
                const labels = sectionLabels(hp.template);
                const fallback: MarketplaceSection[] = Object.keys(labels).map((key, order) => ({ key, enabled: true, order: (order + 1) * 10 }));
                const rawSections: unknown[] = Array.isArray((hp.config as any)?.sections) ? (hp.config as any).sections : fallback;
                const configured: MarketplaceSection[] = rawSections
                  .map((section: any) => ({ key: String(section.key), enabled: section.enabled !== false, order: Number(section.order ?? 0) }))
                  .filter((section: MarketplaceSection) => Boolean(section.key))
                  .sort((a: MarketplaceSection, b: MarketplaceSection) => a.order - b.order);
                // Sections added after a homepage was saved (e.g. the food
                // vendor rail) still need a visibility toggle for admins.
                const configuredKeys = new Set(configured.map((section: MarketplaceSection) => section.key));
                const sections: MarketplaceSection[] = [
                  ...configured,
                  ...fallback
                    .filter((section: MarketplaceSection) => !configuredKeys.has(section.key))
                    .map((section: MarketplaceSection, index: number) => ({ ...section, order: (configured.length + index + 1) * 10 })),
                ];
                const update = (next: MarketplaceSection[]) => saveMarketplaceSections(hp, next.map((section: MarketplaceSection, index: number) => ({ ...section, order: (index + 1) * 10 })));
                return <div className="mt-3 space-y-2 rounded-lg bg-white/70 p-2"><div className="space-y-1">{sections.map((section, index) => <div key={section.key} className="flex items-center gap-1 text-[10px]"><input type="checkbox" checked={section.enabled} onChange={() => update(sections.map(item => item.key === section.key ? { ...item, enabled: !item.enabled } : item))}/><span className="min-w-0 flex-1 truncate">{labels[section.key] ?? section.key}</span><button disabled={index === 0} onClick={() => { const next = [...sections]; [next[index - 1], next[index]] = [next[index], next[index - 1]]; update(next); }} className="rounded border px-1 disabled:opacity-30" aria-label={`Move ${section.key} up`}>↑</button><button disabled={index === sections.length - 1} onClick={() => { const next = [...sections]; [next[index], next[index + 1]] = [next[index + 1], next[index]]; update(next); }} className="rounded border px-1 disabled:opacity-30" aria-label={`Move ${section.key} down`}>↓</button></div>)}</div><MarketplaceHeroEditor homepage={hp} onSave={config => saveMarketplaceConfig(hp, config)}/>{hp.template === 'MARKETPLACE' && <><PromoShoppingCarouselSettings homepage={hp} onSave={config => saveMarketplaceConfig(hp, config)}/><Link href="/dashboard/admin/campaigns?tab=promotional" className="inline-flex items-center rounded-md bg-white px-2 py-1 text-[10px] font-bold text-primary-700 ring-1 ring-primary-200 hover:bg-primary-50">Edit Promotions in motion cards and section copy →</Link></>}{hp.template === 'CHRISTMAS' && <ChristmasCampaignEditor homepage={hp} onSave={config => saveMarketplaceConfig(hp, config)}/>}</div>;
              })()}
              <div className="mt-3">
                <Button
                  size="sm"
                  variant={hp.is_active ? 'secondary' : 'primary'}
                  disabled={hp.is_active}
                  isLoading={activating === hp.id}
                  onClick={() => activate(hp.id, hp.template)}
                >
                  {hp.is_active ? 'Active' : 'Activate'}
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Promotional shopping carousel — the web marketplace homepage rail that
          sits directly below “More products to explore”. Managed here beside the
          homepage templates because it IS homepage content; the cards themselves
          live in the shared promotional inventory. */}
      {homepages.some((hp) => hp.template === 'MARKETPLACE') && <PromoCarouselManager />}
    </Card>
  );
}
