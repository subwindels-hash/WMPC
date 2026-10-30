'use client';

import { homepageCategoryLabel } from '@/lib/homepageCategoryLabel';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import MarketplaceIcon from '@/components/marketplace-home/MarketplaceIcon';
import type { HomeCategory } from '@/components/marketplace-home/types';
import { ChristmasLights } from './ChristmasAtmosphere';

/** §13 — Seasonal navigation in WMPC's evergreen-and-gold Christmas palette. */

const NAV_LINKS: Array<{ label: string; href: string; highlight?: boolean; live?: boolean; icon?: string }> = [
  { label: "Today's Deals", href: '/products?deals=1' },
  { label: 'Christmas Store', href: '/search?q=christmas', icon: '🎄', highlight: true },
  { label: 'Gift Cards', href: '/gift-cards', icon: '🎁' },
  { label: 'Live Shopping', href: '/live', live: true },
  { label: 'Vendors', href: '/store' },
  { label: 'Services', href: '/services' },
  { label: 'Sell on WMPC', href: '/sell' },
  { label: 'Community', href: '/community-platform' },
  { label: 'Help', href: '/customer-care' },
  { label: 'All pages', href: '/all-pages' },
];

const FESTIVE_COLUMNS: Array<{ title: string; links: Array<[string, string]> }> = [
  { title: '🎁 Christmas Gifts', links: [['Gifts for Her', '/search?q=gifts for her'], ['Gifts for Him', '/search?q=gifts for him'], ['Gifts for Kids', '/search?q=gifts for kids'], ['Luxury Gifts', '/search?q=luxury gifts'], ['Last-Minute Gifts', '/search?q=gifts']] },
  { title: '🎄 Decorations', links: [['Christmas Trees', '/search?q=christmas tree'], ['Lights', '/search?q=christmas lights'], ['Ornaments', '/search?q=christmas ornaments'], ['Wreaths', '/search?q=wreath'], ['Stockings', '/search?q=christmas stockings']] },
  { title: '🎅 Holiday Fashion', links: [['Christmas Sweaters', '/search?q=christmas sweater'], ['Party Dresses', '/search?q=party dress'], ['Suits', '/search?q=suit'], ['Shoes', '/search?q=shoes'], ['Kids Outfits', '/search?q=kids christmas outfit']] },
  { title: '🍪 Christmas Feast', links: [['Hampers', '/search?q=christmas hamper'], ['Baking Supplies', '/search?q=baking'], ['Drinks', '/search?q=drinks'], ['Snacks', '/search?q=snacks'], ['Gift Baskets', '/search?q=gift basket']] },
];

export default function ChristmasNavigation({ categories }: { categories: HomeCategory[] }) {
  const [megaOpen, setMegaOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!megaOpen) return;
    const onOutside = (event: MouseEvent) => { if (ref.current && !ref.current.contains(event.target as Node)) setMegaOpen(false); };
    const onEscape = (event: KeyboardEvent) => { if (event.key === 'Escape') setMegaOpen(false); };
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('keydown', onEscape);
    return () => { document.removeEventListener('mousedown', onOutside); document.removeEventListener('keydown', onEscape); };
  }, [megaOpen]);

  return (
    <nav className="relative z-[55] hidden border-b border-[#0b3d20] bg-[#14532d] text-white shadow-md lg:block" aria-label="Christmas marketplace navigation">
      <ChristmasLights className="absolute inset-x-0 top-0 h-3 px-6 opacity-80" />
      <div className="mx-auto flex max-w-[1600px] items-center gap-1 px-5 pb-1.5 pt-2.5 lg:px-8" ref={ref}>
        <div className="relative">
          <button
            onClick={() => setMegaOpen(value => !value)}
            aria-expanded={megaOpen}
            aria-haspopup="true"
            className="flex items-center gap-2 rounded-md border border-emerald-200/60 bg-[#0b3d20] px-3 py-1.5 text-xs font-bold text-white transition hover:border-white hover:bg-[#166534]"
          >
            <MarketplaceIcon name="menu" className="h-4 w-4" />All Categories
          </button>
          {megaOpen && (
            <div className="absolute left-0 top-full z-[86] mt-2 grid w-[62rem] max-w-[92vw] grid-cols-5 gap-5 rounded-2xl border border-[#0b3d20] bg-[#14532d] p-5 text-[#DDDDDD] shadow-2xl">
              <div className="border-r border-[#3a4553] pr-4">
                <p className="text-[10px] font-black uppercase tracking-widest text-white">Marketplace</p>
                <ul className="mt-2 space-y-1">
                  {categories.slice(0, 12).map(category => (
                    <li key={category.id}>
                      <Link
                        href={category.id > 0 ? `/products?categoryId=${category.id}` : `/search?q=${encodeURIComponent(category.name)}`}
                        onClick={() => setMegaOpen(false)}
                        className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-[11px] font-semibold text-[#DDDDDD] transition hover:bg-[#0b3d20] hover:text-white"
                      >
                        <span aria-hidden="true">{category.icon || '🎁'}</span><span className="truncate">{homepageCategoryLabel(category.name)}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
              {FESTIVE_COLUMNS.map(column => (
                <div key={column.title}>
                  <p className="text-[10px] font-black uppercase tracking-widest text-white">{column.title}</p>
                  <ul className="mt-2 space-y-1">
                    {column.links.map(([label, href]) => (
                      <li key={label}>
                        <Link href={href} onClick={() => setMegaOpen(false)} className="block truncate rounded-lg px-2 py-1.5 text-[11px] font-semibold text-[#DDDDDD] transition hover:bg-[#0b3d20] hover:text-white">{label}</Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </div>
        {NAV_LINKS.map(link => (
          <Link
            key={link.label}
            href={link.href}
            className={`flex shrink-0 items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-bold transition ${
              link.highlight
                ? 'border border-emerald-200/60 bg-[#0b3d20] text-white shadow-sm hover:bg-[#166534]'
                : 'text-[#DDDDDD] hover:bg-[#0b3d20] hover:text-white'
            }`}
          >
            {link.icon && <span aria-hidden="true">{link.icon}</span>}
            {link.label}
            {link.live && (
              <span className="ml-0.5 flex items-center gap-1 rounded bg-rose-700 px-1.5 py-0.5 text-[8px] font-black text-white">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white motion-reduce:animate-none" />LIVE
              </span>
            )}
          </Link>
        ))}
        <Link href="/search?ai=1" className="ml-auto shrink-0 rounded-md border border-emerald-200/60 bg-[#0b3d20] px-3 py-1.5 text-xs font-bold text-white transition hover:border-white hover:bg-[#166534]">
          ✨ Windels AI Gift Finder
        </Link>
      </div>
    </nav>
  );
}
