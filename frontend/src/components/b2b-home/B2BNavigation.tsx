'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import MarketplaceIcon from '@/components/marketplace-home/MarketplaceIcon';
import type { HomeCategory } from '@/components/marketplace-home/types';

const NAV_ITEMS: Array<[string, string]> = [
  ['Home', '/'], ['Products', '/products'], ['Vendors', '/store'], ['Manufacturers', '/store'],
  ['Wholesale', '/products?wholesale=1'], ['Flash Deals', '/products?deals=1'], ['New Arrivals', '/products?sort=newest'],
  ['Livestream', '/live'], ['Services', '/services'], ['Local', '/store'], ['RFQ', '/b2b'],
  ['All pages', '/all-pages'],
];

const MEGA_COLUMNS: Array<{ heading: string; icon: string; items: Array<[string, string]> }> = [
  { heading: 'Mobile Devices', icon: '📱', items: [['Smartphones', '/search?q=smartphones'], ['Tablets', '/search?q=tablets'], ['Feature Phones', '/search?q=feature phones'], ['Accessories', '/search?q=phone accessories']] },
  { heading: 'Computers', icon: '💻', items: [['Laptops', '/search?q=laptops'], ['Desktops', '/search?q=desktops'], ['Monitors', '/search?q=monitors'], ['Keyboards', '/search?q=keyboards'], ['Mice', '/search?q=mice']] },
  { heading: 'Accessories', icon: '🔌', items: [['Chargers', '/search?q=chargers'], ['Power Banks', '/search?q=power banks'], ['Cables', '/search?q=cables'], ['Headphones', '/search?q=headphones']] },
  { heading: 'Home & Garden', icon: '🏠', items: [['Furniture', '/search?q=furniture'], ['Appliances', '/search?q=appliances'], ['Kitchen', '/search?q=kitchen'], ['Garden', '/search?q=garden']] },
  { heading: 'Fashion & Beauty', icon: '👗', items: [['Apparel & Accessories', '/search?q=apparel'], ['Shoes', '/search?q=shoes'], ['Bags', '/search?q=bags'], ['Jewelry', '/search?q=jewelry'], ['Watches', '/search?q=watches'], ['Beauty', '/search?q=beauty']] },
  { heading: 'Industrial & Construction', icon: '🏭', items: [['Tools & Hardware', '/search?q=tools'], ['Building Materials', '/search?q=building materials'], ['Industrial Equipment', '/search?q=industrial'], ['Packaging', '/search?q=packaging'], ['Raw Materials', '/search?q=raw materials']] },
  { heading: 'Agriculture & Food', icon: '🐄', items: [['Agriculture', '/animal-livestock'], ['Food & Beverage', '/search?q=food'], ['Solar Products', '/search?q=solar'], ['Renewable Energy', '/search?q=solar panels']] },
  { heading: 'More Departments', icon: '🗂️', items: [['Health & Medical', '/search?q=health'], ['Baby & Kids', '/search?q=baby'], ['Toys', '/search?q=toys'], ['Sports & Outdoor', '/search?q=sports'], ['Pet Supplies', '/search?q=pet supplies'], ['Office & School Supplies', '/search?q=stationery']] },
  { heading: 'Business', icon: '💼', items: [['Services', '/services'], ['Digital Products', '/products?productType=DIGITAL'], ['Logistics', '/delivery'], ['Transportation', '/search?q=transportation'], ['Travel', '/search?q=travel']] },
];

export default function B2BNavigation({ categories }: { categories: HomeCategory[] }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    function onOutside(event: MouseEvent) { if (ref.current && !ref.current.contains(event.target as Node)) setOpen(false); }
    function onEscape(event: KeyboardEvent) { if (event.key === 'Escape') setOpen(false); }
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('keydown', onEscape);
    return () => { document.removeEventListener('mousedown', onOutside); document.removeEventListener('keydown', onEscape); };
  }, []);

  return (
    <nav ref={ref} aria-label="Primary marketplace navigation" className="relative hidden border-b border-slate-200 bg-white lg:block">
      <div className="mx-auto flex h-11 max-w-[1600px] items-center gap-1 px-5 xl:px-8">
        <button onClick={() => setOpen(value => !value)} aria-expanded={open} aria-haspopup="true" className={`mr-2 flex h-full items-center gap-2 px-4 text-xs font-bold transition ${open ? 'bg-primary-50 text-primary-700' : 'text-slate-700 hover:bg-slate-100 hover:text-primary-700'}`}>
          <MarketplaceIcon name="menu" className="h-4 w-4" />All Categories<MarketplaceIcon name="chevronDown" className={`h-3.5 w-3.5 transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>
        <div className="flex h-full min-w-0 flex-1 items-center gap-1 overflow-x-auto">
          {NAV_ITEMS.map(([label, href], index) => (
            <Link key={label} href={href} className={`flex h-full shrink-0 items-center px-3 text-xs font-bold transition ${index === 0 ? 'text-primary-700' : 'text-slate-700 hover:bg-slate-100 hover:text-primary-700'}`}>{label}</Link>
          ))}
        </div>
        <span className="ml-auto flex shrink-0 items-center gap-2 text-[10px] font-bold text-primary-700">
          <span className="relative flex h-2 w-2"><span className="h-2 w-2 animate-ping rounded-full bg-rose-500 opacity-75" /><span className="absolute h-2 w-2 rounded-full bg-rose-500" /></span>
          <Link href="/live" className="hover:underline">LIVE SHOPPING</Link>
        </span>
      </div>
      {open && (
        <div className="absolute inset-x-0 top-full z-[85] border-t border-slate-100 bg-white shadow-2xl">
          <div className="mx-auto grid max-w-[1600px] grid-cols-3 gap-8 p-6 md:grid-cols-4 xl:grid-cols-6" role="menu" aria-label="All categories">
            {MEGA_COLUMNS.map(column => (
              <div key={column.heading} className="min-w-0">
                <p className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest text-slate-400"><span>{column.icon}</span>{column.heading}</p>
                <ul className="mt-2 space-y-1.5">
                  {column.items.map(([label, href]) => (
                    <li key={label}><Link href={href} onClick={() => setOpen(false)} className="text-[11px] font-medium text-slate-600 transition hover:text-primary-700">{label}</Link></li>
                  ))}
                </ul>
              </div>
            ))}
            <div className="min-w-0">
              <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">Featured</p>
              <ul className="mt-2 space-y-1.5">
                {[['Trending Electronics', '/search?q=electronics'], ['Best Sellers', '/products?sort=best-selling'], ['New Arrivals', '/products?sort=newest'], ['Deals', '/products?deals=1']].map(([label, href]) => (
                  <li key={label}><Link href={href} onClick={() => setOpen(false)} className="text-[11px] font-bold text-primary-700 hover:underline">{label}</Link></li>
                ))}
              </ul>
              <div className="mt-3 rounded-xl bg-gradient-to-br from-primary-700 to-primary-900 p-3 text-center text-white">
                <span className="text-xl">📸</span>
                <p className="mt-1 text-[9px] font-black uppercase tracking-widest">Search by image</p>
                <Link href="/search?image=1" onClick={() => setOpen(false)} className="mt-1.5 inline-block rounded-lg bg-white px-3 py-1 text-[9px] font-bold text-primary-800">Try It</Link>
              </div>
            </div>
          </div>
          <div className="border-t border-slate-100 bg-slate-50 px-6 py-2.5">
            <div className="flex flex-wrap gap-2">
              {categories.slice(0, 12).map(category => (
                <Link key={category.id} href={category.id > 0 ? `/products?categoryId=${category.id}` : `/search?q=${encodeURIComponent(category.name)}`} onClick={() => setOpen(false)} className="rounded-full bg-white px-3 py-1 text-[10px] font-semibold text-slate-600 ring-1 ring-slate-200 transition hover:bg-primary-50 hover:text-primary-700 hover:ring-primary-200">
                  {category.icon || '◈'} {category.name}
                </Link>
              ))}
            </div>
          </div>
        </div>
      )}
    </nav>
  );
}
