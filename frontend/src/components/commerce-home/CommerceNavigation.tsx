'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import MarketplaceIcon from '@/components/marketplace-home/MarketplaceIcon';
import CategoryIcon from '@/components/marketplace/CategoryIcon';
import type { HomeCategory } from '@/components/marketplace-home/types';

const DEPARTMENTS: Array<{ label: string; slug: string; items: Array<[string, string]> }> = [
  { label: 'Electronics', slug: 'electronics', items: [['Phones', '/search?q=phones'], ['Tablets', '/search?q=tablets'], ['Computers', '/search?q=computers'], ['Laptops', '/search?q=laptops'], ['TVs', '/search?q=tv'], ['Cameras', '/search?q=camera'], ['Audio', '/search?q=audio'], ['Gaming', '/search?q=gaming'], ['Accessories', '/search?q=accessories']] },
  { label: 'Fashion', slug: 'fashion', items: [["Men's Fashion", '/search?q=men fashion'], ["Women's Fashion", '/search?q=women fashion'], ['Kids', '/search?q=kids fashion'], ['Shoes', '/search?q=shoes'], ['Bags', '/search?q=bags'], ['Jewelry', '/search?q=jewelry'], ['Watches', '/search?q=watches'], ['Beauty', '/search?q=beauty']] },
  { label: 'Home', slug: 'home-living', items: [['Furniture', '/search?q=furniture'], ['Appliances', '/search?q=appliances'], ['Kitchen', '/search?q=kitchen'], ['Home Decor', '/search?q=home decor'], ['Bedding', '/search?q=bedding'], ['Lighting', '/search?q=lighting'], ['Garden', '/search?q=garden']] },
  { label: 'Automotive', slug: 'automotive-vehicles', items: [['Cars', '/search?q=cars'], ['Motorcycles', '/search?q=motorcycles'], ['Auto Parts', '/search?q=auto parts'], ['Accessories', '/search?q=car accessories'], ['Tires', '/search?q=tires'], ['Tools', '/search?q=tools']] },
  { label: 'Agriculture', slug: 'garden-outdoor-agriculture', items: [['Farm Equipment', '/search?q=farm equipment'], ['Seeds', '/search?q=seeds'], ['Fertilizer', '/search?q=fertilizer'], ['Livestock', '/animal-livestock'], ['Animal Products', '/search?q=animal products'], ['Agricultural Services', '/search?q=agriculture services']] },
  { label: 'Food & Grocery', slug: 'grocery-food', items: [['Groceries', '/search?q=groceries'], ['Fresh Food', '/search?q=fresh food'], ['Drinks', '/search?q=drinks'], ['Snacks', '/search?q=snacks'], ['Restaurant Food', '/search?q=restaurant food']] },
  { label: 'Health & Personal Care', slug: 'health-wellness', items: [['Personal Care', '/search?q=personal care'], ['Beauty', '/search?q=beauty'], ['Wellness', '/search?q=wellness'], ['Hygiene', '/search?q=hygiene']] },
  { label: 'Sports', slug: 'sports-outdoors', items: [['Fitness', '/search?q=fitness'], ['Sports Equipment', '/search?q=sports equipment'], ['Outdoor', '/search?q=outdoor']] },
  { label: 'Books & Education', slug: 'books-education-stationery', items: [['Books', '/search?q=books'], ['Courses', '/search?q=courses'], ['Educational Materials', '/search?q=education'], ['School Supplies', '/search?q=school supplies']] },
  { label: 'Digital Products', slug: 'digital-products', items: [['Software', '/search?q=software'], ['Templates', '/search?q=templates'], ['Digital Downloads', '/products?productType=DIGITAL'], ['Courses', '/search?q=courses'], ['Subscriptions', '/subscriptions']] },
  { label: 'Services', slug: 'services-professional', items: [['Home Services', '/services'], ['Professional Services', '/services'], ['Repairs', '/search?q=repairs'], ['Cleaning', '/search?q=cleaning'], ['Transportation', '/search?q=transportation'], ['Logistics', '/delivery'], ['Events', '/search?q=events']] },
  { label: 'Local Marketplace', slug: 'additional-marketplace', items: [['Nearby Stores', '/store'], ['Nearby Vendors', '/store'], ['Restaurants', '/search?q=restaurant'], ['Local Services', '/services'], ['Local Deals', '/products?deals=1']] },
  { label: 'Animals & Livestock', slug: 'pet-supplies', items: [['Poultry', '/animal-livestock'], ['Livestock', '/animal-livestock'], ['Farm Animals', '/animal-livestock'], ['Feed', '/search?q=animal feed'], ['Moderation Rules', '/animal-livestock']] },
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
    <nav ref={ref} aria-label="Primary marketplace navigation" className="relative hidden border-b border-[#3a4553] bg-[#232F3E] text-white lg:block">
      <div className="mx-auto flex h-11 max-w-[1600px] items-center gap-1 px-5 xl:px-8">
        <button onClick={() => setOpen(value => !value)} aria-expanded={open} aria-haspopup="true" className={`mr-2 flex h-8 items-center gap-2 rounded-md border border-[#848688]/60 px-3.5 text-xs font-bold text-white transition ${open ? 'bg-[#485769] border-white' : 'bg-[#37475A] hover:border-white hover:bg-[#485769]'}`}>
          <MarketplaceIcon name="menu" className="h-4 w-4" />All Categories<MarketplaceIcon name="chevronDown" className={`h-3.5 w-3.5 transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>
        <div className="flex h-full min-w-0 flex-1 items-center gap-1 overflow-hidden">
          {NAV_ITEMS.map(([label, href]) => (
            <Link key={label} href={href} className="flex h-full shrink-0 items-center px-3 text-xs font-bold text-[#DDDDDD] transition hover:bg-[#37475A] hover:text-white">{label}</Link>
          ))}
        </div>
        <span className="ml-auto flex items-center gap-2 text-[10px] font-bold text-white">
          <span className="relative flex h-2 w-2"><span className="h-2 w-2 animate-ping rounded-full bg-rose-500 opacity-75" /><span className="absolute h-2 w-2 rounded-full bg-rose-500" /></span>
          <Link href="/live" className="text-[#DDDDDD] hover:text-white">LIVE</Link>
        </span>
      </div>
      {open && (
        <div className="absolute inset-x-0 top-full z-[85] border-t border-[#3a4553] bg-[#232F3E] text-[#DDDDDD] shadow-2xl">
          <div className="mx-auto flex max-w-[1600px]">
            <div className="w-64 shrink-0 border-r border-[#3a4553] bg-[#131A22] py-3" role="tablist" aria-label="Departments">
              {DEPARTMENTS.map((department, index) => (
                <button key={department.label} role="tab" aria-selected={index === section} onMouseEnter={() => setSection(index)} onFocus={() => setSection(index)} className={`flex w-full items-center gap-2.5 px-4 py-2 text-left text-xs font-semibold transition ${index === section ? 'bg-[#37475A] text-white' : 'text-[#DDDDDD] hover:bg-[#232F3E] hover:text-white'}`}>
                  <CategoryIcon slug={department.slug} name={department.label} className="h-4 w-4 shrink-0 text-white" />{department.label}<MarketplaceIcon name="chevronRight" className="ml-auto h-3.5 w-3.5 text-[#CCCCCC]" />
                </button>
              ))}
            </div>
            <div className="flex-1 bg-[#232F3E] p-6" role="tabpanel" aria-label={current.label}>
              <p className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-widest text-white"><CategoryIcon slug={current.slug} name={current.label} className="h-4 w-4 shrink-0" />{current.label}</p>
              <div className="mt-3 grid grid-cols-3 gap-x-8 gap-y-2.5">
                {current.items.map(([label, href]) => (
                  <Link key={label} href={href} onClick={() => setOpen(false)} className="text-xs text-[#DDDDDD] transition hover:text-white hover:underline">{label}</Link>
                ))}
              </div>
              <div className="mt-4 border-t border-[#3a4553] pt-3">
                <p className="text-[10px] font-bold uppercase tracking-widest text-[#CCCCCC]">Live marketplace categories</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {categories.slice(0, 8).map(category => (
                    <Link key={category.id} href={category.id > 0 ? `/products?categoryId=${category.id}` : `/search?q=${encodeURIComponent(category.name)}`} onClick={() => setOpen(false)} className="inline-flex items-center gap-1.5 rounded-full border border-[#848688]/60 bg-[#37475A] px-3 py-1.5 text-[10px] font-semibold text-white transition hover:border-white hover:bg-[#485769]">
                      <CategoryIcon slug={category.slug} name={category.name} className="h-3.5 w-3.5 shrink-0" />{category.name}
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
