'use client';

import { useEffect, useState } from 'react';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import api from '@/lib/api';
import toast from 'react-hot-toast';
import type { Homepage, HomepageTemplate } from '@/types/store.types';

type MarketplaceSection = { key: string; enabled: boolean; order: number };

const MARKETPLACE_SECTION_LABELS: Record<string, string> = {
  hero: 'Hero / Live / Subscriptions', trust: 'Trust bar', popularCategories: 'Popular categories',
  featuredProducts: 'Featured products', promotions: 'Promotional cards', topVendors: 'Top vendors', announcements: 'Announcements',
};

const TEMPLATE_DESC: Record<HomepageTemplate, string> = {
  CLASSIC: 'Hero banner + category rail + shuffled product grid.',
  MINIMAL: 'Clean single-column grid, typographic.',
  BOLD: 'Large promo tiles + high-contrast deals grid.',
  EDITORIAL: 'Magazine-style sections + curated collections.',
  DEALS: 'Flash-deals-first layout with countdowns.',
  MARKETPLACE: 'Premium WMPC marketplace with responsive hero, live commerce, subscriptions, products, vendors and announcements.',
};

/**
 * Session 4 — Multi-homepage template manager (Step 27).
 * Admin-controlled switching among the 5 seeded templates. Activates exactly
 * one (the backend enforces single-active in a transaction).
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

  async function saveMarketplaceHero(homepage: Homepage, form: HTMLFormElement) {
    const values = new FormData(form);
    const hero = {
      eyebrow: String(values.get('eyebrow') ?? ''), heading: String(values.get('heading') ?? ''),
      description: String(values.get('description') ?? ''), ctaText: String(values.get('ctaText') ?? ''),
      ctaUrl: String(values.get('ctaUrl') ?? ''), image: String(values.get('image') ?? ''),
    };
    setActivating(homepage.id);
    try {
      const nextConfig = { ...(homepage.config ?? {}), hero };
      await api.put(`/storefront/homepages/${homepage.id}/config`, { config: nextConfig });
      setHomepages(items => items.map(item => item.id === homepage.id ? { ...item, config: nextConfig } : item));
      toast.success('Marketplace hero updated');
    } catch (err: any) { toast.error(err?.response?.data?.error?.message || 'Failed to update hero'); }
    finally { setActivating(null); }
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
                hp.is_active ? 'border-primary-500 bg-primary-50' : 'border-gray-200'
              }`}
            >
              <div className="flex items-center justify-between">
                <p className="font-semibold text-gray-900">{hp.name}</p>
                {hp.is_active && (
                  <span className="text-xs px-2 py-0.5 rounded-full bg-primary-600 text-white">Active</span>
                )}
              </div>
              <p className="mt-1 text-xs text-gray-500">{TEMPLATE_DESC[hp.template]}</p>
              <p className="mt-1 text-[10px] uppercase tracking-wide text-gray-400">{hp.template}</p>
              {hp.template === 'MARKETPLACE' && (() => {
                const fallback: MarketplaceSection[] = Object.keys(MARKETPLACE_SECTION_LABELS).map((key, order) => ({ key, enabled: true, order: (order + 1) * 10 }));
                const rawSections: unknown[] = Array.isArray((hp.config as any)?.sections) ? (hp.config as any).sections : fallback;
                const sections: MarketplaceSection[] = rawSections
                  .map((section: any) => ({ key: String(section.key), enabled: section.enabled !== false, order: Number(section.order ?? 0) }))
                  .sort((a: MarketplaceSection, b: MarketplaceSection) => a.order - b.order);
                const update = (next: MarketplaceSection[]) => saveMarketplaceSections(hp, next.map((section: MarketplaceSection, index: number) => ({ ...section, order: (index + 1) * 10 })));
                const hero = ((hp.config as any)?.hero ?? {}) as Record<string, string>;
                return <div className="mt-3 space-y-2 rounded-lg bg-white/70 p-2"><div className="space-y-1">{sections.map((section, index) => <div key={section.key} className="flex items-center gap-1 text-[10px]"><input type="checkbox" checked={section.enabled} onChange={() => update(sections.map(item => item.key === section.key ? { ...item, enabled: !item.enabled } : item))}/><span className="min-w-0 flex-1 truncate">{MARKETPLACE_SECTION_LABELS[section.key] ?? section.key}</span><button disabled={index === 0} onClick={() => { const next = [...sections]; [next[index - 1], next[index]] = [next[index], next[index - 1]]; update(next); }} className="rounded border px-1 disabled:opacity-30" aria-label={`Move ${section.key} up`}>↑</button><button disabled={index === sections.length - 1} onClick={() => { const next = [...sections]; [next[index], next[index + 1]] = [next[index + 1], next[index]]; update(next); }} className="rounded border px-1 disabled:opacity-30" aria-label={`Move ${section.key} down`}>↓</button></div>)}</div><details className="border-t pt-2"><summary className="cursor-pointer text-[10px] font-semibold">Hero campaign settings</summary><form className="mt-2 grid gap-1" onSubmit={event => { event.preventDefault(); saveMarketplaceHero(hp, event.currentTarget); }}><input name="eyebrow" defaultValue={hero.eyebrow} placeholder="Eyebrow" className="rounded border px-2 py-1 text-[10px]"/><input name="heading" defaultValue={hero.heading} placeholder="Heading" className="rounded border px-2 py-1 text-[10px]"/><textarea name="description" defaultValue={hero.description} placeholder="Description" className="rounded border px-2 py-1 text-[10px]"/><input name="ctaText" defaultValue={hero.ctaText} placeholder="Button text" className="rounded border px-2 py-1 text-[10px]"/><input name="ctaUrl" defaultValue={hero.ctaUrl} placeholder="Button URL" className="rounded border px-2 py-1 text-[10px]"/><input name="image" defaultValue={hero.image} placeholder="Hero image path" className="rounded border px-2 py-1 text-[10px]"/><button type="submit" className="rounded bg-primary-600 px-2 py-1 text-[10px] font-semibold text-white">Save hero</button></form></details></div>;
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
    </Card>
  );
}
