'use client';

import Link from 'next/link';

const NAV_ITEMS: Array<[string, string]> = [
  ['Home', '/'],
  ['Products', '/products'],
  ['Categories', '/products'],
  ['Wholesale', '/products?wholesale=1'],
  ['Retail', '/products'],
  ['Vendors', '/store'],
  ['Manufacturers', '/store'],
  ['Deals', '/products?deals=1'],
  ['Flash Sale', '/products?deals=1'],
  ['New Arrivals', '/products?sort=newest'],
  ['Livestream', '/live'],
  ['Creators', '/creator'],
  ['Services', '/services'],
  ['Nearby', '/store'],
  ['All pages', '/all-pages'],
];

export default function SourcingNavigation() {
  return (
    <nav aria-label="Primary marketplace navigation" className="hidden border-b border-slate-200 bg-white lg:block">
      <div className="mx-auto flex h-11 max-w-[1600px] items-center gap-1 overflow-x-auto px-5 xl:px-8">
        {NAV_ITEMS.map(([label, href], index) => (
          <Link key={label} href={href} className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-bold transition ${index === 0 ? 'bg-primary-50 text-primary-700' : 'text-slate-700 hover:bg-slate-100 hover:text-primary-700'}`}>
            {label}
          </Link>
        ))}
        <span className="ml-auto flex shrink-0 items-center gap-2 text-[10px] font-bold text-primary-700">
          <span className="relative flex h-2 w-2"><span className="h-2 w-2 animate-ping rounded-full bg-rose-500 opacity-75" /><span className="absolute h-2 w-2 rounded-full bg-rose-500" /></span>
          <Link href="/live" className="hover:underline">LIVE NOW</Link>
        </span>
      </div>
    </nav>
  );
}
