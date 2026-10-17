'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import MarketplaceIcon from '@/components/marketplace-home/MarketplaceIcon';
import type { HomeCategory } from '@/components/marketplace-home/types';

const DEPARTMENTS: Array<{ label: string; icon: string; items: Array<[string, string]> }> = [
  { label: 'Electronics', icon: '📱', items: [['Phones', '/search?q=phones'], ['Tablets', '/search?q=tablets'], ['Computers', '/search?q=computers'], ['Laptops', '/search?q=laptops'], ['TVs', '/search?q=tv'], ['Cameras', '/search?q=camera'], ['Audio', '/search?q=audio'], ['Gaming', '/search?q=gaming'], ['Accessories', '/search?q=accessories']] },
  { label: 'Fashion', icon: '👕', items: [["Men's Fashion", '/search?q=men fashion'], ["Women's Fashion", '/search?q=women fashion'], ['Kids', '/search?q=kids fashion'], ['Shoes', '/search?q=shoes'], ['Bags', '/search?q=bags'], ['Jewelry', '/search?q=jewelry'], ['Watches', '/search?q=watches'], ['Beauty', '/search?q=beauty']] },
  { label: 'Home', icon: '🏠', items: [['Furniture', '/search?q=furniture'], ['Appliances', '/search?q=appliances'], ['Kitchen', '/search?q=kitchen'], ['Home Decor', '/search?q=home decor'], ['Bedding', '/search?q=bedding'], ['Lighting', '/search?q=lighting'], ['Garden', '/search?q=garden']] },
  { label: 'Automotive', icon: '🚙', items: [['Cars', '/search?q=cars'], ['Motorcycles', '/search?q=motorcycles'], ['Auto Parts', '/search?q=auto parts'], ['Accessories', '/search?q=car accessories'], ['Tires', '/search?q=tires'], ['Tools', '/search?q=tools']] },
  { label: 'Agriculture', icon: '🐄', items: [['Farm Equipment', '/search?q=farm equipment'], ['Seeds', '/search?q=seeds'], ['Fertilizer', '/search?q=fertilizer'], ['Livestock', '/animal-livestock'], ['Animal Products', '/search?q=animal products'], ['Agricultural Services', '/search?q=agriculture services']] },
  { label: 'Food & Grocery', icon: '🛒', items: [['Groceries', '/search?q=groceries'], ['Fresh Food', '/search?q=fresh food'], ['Drinks', '/search?q=drinks'], ['Snacks', '/search?q=snacks'], ['Restaurant Food', '/search?q=restaurant food']] },
  { label: 'Health & Personal Care', icon: '💄', items: [['Personal Care', '/search?q=personal care'], ['Beauty', '/search?q=beauty'], ['Wellness', '/search?q=wellness'], ['Hygiene', '/search?q=hygiene']] },
  { label: 'Sports', icon: '⚽', items: [['Fitness', '/search?q=fitness'], ['Sports Equipment', '/search?q=sports equipment'], ['Outdoor', '/search?q=outdoor']] },
  { label: 'Books & Education', icon: '📚', items: [['Books', '/search?q=books'], ['Courses', '/search?q=courses'], ['Educational Materials', '/search?q=education'], ['School Supplies', '/search?q=school supplies']] },
  { label: 'Digital Products', icon: '💿', items: [['Software', '/search?q=software'], ['Templates', '/search?q=templates'], ['Digital Downloads', '/products?productType=DIGITAL'], ['Courses', '/search?q=courses'], ['Subscriptions', '/subscriptions']] },
  { label: 'Services', icon: '🛠️', items: [['Home Services', '/services'], ['Professional Services', '/services'], ['Repairs', '/search?q=repairs'], ['Cleaning', '/search?q=cleaning'], ['Transportation', '/search?q=transportation'], ['Logistics', '/delivery'], ['Events', '/search?q=events']] },
  { label: 'Local Marketplace', icon: '📍', items: [['Nearby Stores', '/store'], ['Nearby Vendors', '/store'], ['Restaurants', '/search?q=restaurant'], ['Local Services', '/services'], ['Local Deals', '/products?deals=1']] },
  { label: 'Animals & Livestock', icon: '🐓', items: [['Poultry', '/animal-livestock'], ['Livestock', '/animal-livestock'], ['Farm Animals', '/animal-livestock'], ['Feed', '/search?q=animal feed'], ['Moderation Rules', '/animal-livestock']] },
];

const NAV_ITEMS: Array<[string, string]> = [
  ["Today's Deals", '/products?deals=1'],
  ['Best Sellers', '/products?sort=best-selling'],
  ['New Arrivals', '/products?sort=newest'],
  ['Live Shopping', '/live'],
  ['Vendors', '/store'],
  ['Services', '/services'],
  ['Gift Cards', '/gift-cards'],
  ['AI Shopping', '/search?ai=1'],
  ['Sell on WMPC', '/sell'],
  ['Become a Creator', '/creator'],
  ['WMPC Community', '/community-platform'],
  ['Help', '/customer-care'],
  ['All pages', '/all-pages'],
];

export default function CommerceNavigation({ categories }: { categories: HomeCategory[] }) {
  const [open, setOpen] = useState(false);
  const [section, setSection] = useState(0);
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    function onOutside(event: MouseEvent) { if (ref.current && !ref.current.contains(event.target as Node)) setOpen(false); }
    function onEscape(event: KeyboardEvent) { if (event.key === 'Escape') setOpen(false); }
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('keydown', onEscape);
    return () => { document.removeEventListener('mousedown', onOutside); document.removeEventListener('keydown', onEscape); };
  }, []);

  const current = DEPARTMENTS[section];
  return (
    <nav ref={ref} aria-label="Primary marketplace navigation" className="relative hidden bg-slate-900 lg:block">
      <div className="mx-auto flex h-11 max-w-[1600px] items-center gap-1 px-5 xl:px-8">
        <button onClick={() => setOpen(value => !value)} aria-expanded={open} aria-haspopup="true" className={`mr-2 flex h-full items-center gap-2 px-4 text-xs font-bold transition ${open ? 'bg-white/10 text-white' : 'text-slate-200 hover:bg-white/10 hover:text-white'}`}>
          <MarketplaceIcon name="menu" className="h-4 w-4" />All Categories<MarketplaceIcon name="chevronDown" className={`h-3.5 w-3.5 transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>
        <div className="flex h-full min-w-0 flex-1 items-center gap-1 overflow-hidden">
          {NAV_ITEMS.map(([label, href]) => (
            <Link key={label} href={href} className="flex h-full shrink-0 items-center px-3.5 text-xs font-bold text-slate-200 transition hover:bg-white/10 hover:text-white">{label}</Link>
          ))}
        </div>
        <span className="ml-auto flex items-center gap-2 text-[10px] font-bold text-primary-300">
          <span className="relative flex h-2 w-2"><span className="h-2 w-2 animate-ping rounded-full bg-rose-500 opacity-75" /><span className="absolute h-2 w-2 rounded-full bg-rose-500" /></span>
          <Link href="/live" className="hover:text-white">LIVE</Link>
        </span>
      </div>
      {open && (
        <div className="absolute inset-x-0 top-full z-[85] border-t border-white/10 bg-slate-950 text-slate-200 shadow-2xl">
          <div className="mx-auto flex max-w-[1600px]">
            <div className="w-64 shrink-0 border-r border-white/10 py-3" role="tablist" aria-label="Departments">
              {DEPARTMENTS.map((department, index) => (
                <button key={department.label} role="tab" aria-selected={index === section} onMouseEnter={() => setSection(index)} onFocus={() => setSection(index)} className={`flex w-full items-center gap-2.5 px-4 py-2 text-left text-xs font-semibold transition ${index === section ? 'bg-white/10 text-white' : 'text-slate-300 hover:bg-white/5 hover:text-white'}`}>
                  <span>{department.icon}</span>{department.label}<MarketplaceIcon name="chevronRight" className="ml-auto h-3.5 w-3.5 text-slate-500" />
                </button>
              ))}
            </div>
            <div className="flex-1 p-6" role="tabpanel" aria-label={current.label}>
              <p className="text-[10px] font-black uppercase tracking-widest text-primary-300">{current.icon} {current.label}</p>
              <div className="mt-3 grid grid-cols-3 gap-x-8 gap-y-2.5">
                {current.items.map(([label, href]) => (
                  <Link key={label} href={href} onClick={() => setOpen(false)} className="text-xs text-slate-300 transition hover:text-white">{label}</Link>
                ))}
              </div>
              <div className="mt-4 border-t border-white/10 pt-3">
                <p className="text-[10px] font-black uppercase tracking-widest text-slate-500">Live marketplace categories</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {categories.slice(0, 8).map(category => (
                    <Link key={category.id} href={category.id > 0 ? `/products?categoryId=${category.id}` : `/search?q=${encodeURIComponent(category.name)}`} onClick={() => setOpen(false)} className="rounded-full bg-white/8 px-3 py-1.5 text-[10px] font-semibold text-slate-300 ring-1 ring-white/10 transition hover:bg-primary-800 hover:text-white">
                      {category.icon || '◈'} {category.name}
                    </Link>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </nav>
  );
}
