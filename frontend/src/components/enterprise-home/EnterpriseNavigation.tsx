'use client';

import { homepageCategoryLabel } from '@/lib/homepageCategoryLabel';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import MarketplaceIcon from '@/components/marketplace-home/MarketplaceIcon';
import type { HomeCategory } from '@/components/marketplace-home/types';
import { DEFAULT_CATEGORY_ICON } from '@/lib/categoryIcon';

const SHOP_SECTIONS: Array<{ label: string; items: Array<[string, string]> }> = [
  { label: 'Electronics', items: [['Phones', '/search?q=phones'], ['Tablets', '/search?q=tablets'], ['Computers', '/search?q=computers'], ['Laptops', '/search?q=laptops'], ['TVs', '/search?q=tv'], ['Audio', '/search?q=audio'], ['Cameras', '/search?q=camera'], ['Gaming', '/search?q=gaming'], ['Accessories', '/search?q=accessories'], ['Smart Devices', '/search?q=smart devices']] },
  { label: 'Fashion', items: [['Men', '/search?q=men fashion'], ['Women', '/search?q=women fashion'], ['Kids', '/search?q=kids fashion'], ['Shoes', '/search?q=shoes'], ['Bags', '/search?q=bags'], ['Jewelry', '/search?q=jewelry'], ['Watches', '/search?q=watches'], ['Accessories', '/search?q=fashion accessories']] },
  { label: 'Home', items: [['Furniture', '/search?q=furniture'], ['Kitchen', '/search?q=kitchen'], ['Appliances', '/search?q=appliances'], ['Home Decor', '/search?q=home decor'], ['Bedding', '/search?q=bedding'], ['Lighting', '/search?q=lighting'], ['Office', '/search?q=office'], ['Cleaning', '/search?q=cleaning']] },
  { label: 'Beauty', items: [['Skincare', '/search?q=skincare'], ['Haircare', '/search?q=haircare'], ['Makeup', '/search?q=makeup'], ['Fragrance', '/search?q=fragrance'], ['Personal Care', '/search?q=personal care']] },
  { label: 'Automotive', items: [['Cars', '/search?q=cars'], ['Motorcycles', '/search?q=motorcycles'], ['Auto Parts', '/search?q=auto parts'], ['Tires', '/search?q=tires'], ['Accessories', '/search?q=car accessories'], ['Services', '/search?q=car service']] },
  { label: 'Agriculture', items: [['Farm Equipment', '/search?q=farm equipment'], ['Seeds', '/search?q=seeds'], ['Fertilizer', '/search?q=fertilizer'], ['Livestock', '/animal-livestock'], ['Animal Products', '/search?q=animal products'], ['Agricultural Services', '/search?q=agriculture services']] },
  { label: 'Food & Grocery', items: [['Groceries', '/search?q=groceries'], ['Fresh Food', '/search?q=fresh food'], ['Drinks', '/search?q=drinks'], ['Restaurants', '/search?q=restaurant'], ['Bakery', '/search?q=bakery'], ['Household Essentials', '/search?q=household']] },
  { label: 'Construction', items: [['Building Materials', '/search?q=building materials'], ['Tools', '/search?q=tools'], ['Equipment', '/search?q=construction equipment'], ['Plumbing', '/search?q=plumbing'], ['Electrical', '/search?q=electrical'], ['Paint', '/search?q=paint'], ['Hardware', '/search?q=hardware']] },
  { label: 'Business & Office', items: [['Office Equipment', '/search?q=office equipment'], ['Furniture', '/search?q=office furniture'], ['Printing', '/search?q=printing'], ['Business Services', '/search?q=business services'], ['Industrial Equipment', '/search?q=industrial']] },
  { label: 'Digital', items: [['Software', '/search?q=software'], ['Courses', '/search?q=courses'], ['Digital Downloads', '/products?productType=DIGITAL'], ['AI Products', '/ai-agents'], ['Subscriptions', '/subscriptions'], ['Digital Services', '/search?q=digital services']] },
];

interface NavItem {
  key: string;
  label: string;
  href?: string;
  mega?: boolean;
  more?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { key: 'shop', label: 'Shop', mega: true },
  { key: 'deals', label: 'Deals', href: '/products?deals=1' },
  { key: 'categories', label: 'Categories', mega: true },
  { key: 'livestream', label: 'Livestream', href: '/live' },
  { key: 'stores', label: 'Stores', href: '/store' },
  { key: 'services', label: 'Services', href: '/services' },
  { key: 'discover', label: 'Discover', href: '/blog' },
  { key: 'sell', label: 'Sell on WMPC', href: '/sell' },
  { key: 'giftcards', label: 'Gift Cards', href: '/gift-cards' },
  { key: 'more', label: 'More', more: true },
  { key: 'all', label: 'All pages', href: '/all-pages' },
];

const MORE_LINKS: Array<[string, string]> = [
  ['Track Order', '/track-order'], ['Orders', '/orders'], ['Messages', '/messages'], ['New Arrivals', '/products?sort=newest'],
  ['Best Sellers', '/products?sort=best-selling'], ['Digital Products', '/products?productType=DIGITAL'],
  ['Plans & pricing', '/plans'], ['Subscriptions', '/subscriptions'], ['Creators', '/creator'], ['App Store', '/app-store'],
];

function MegaPanel({ categories, onNavigate }: { categories: HomeCategory[]; onNavigate: () => void }) {
  const [section, setSection] = useState(0);
  const current = SHOP_SECTIONS[section];
  return (
    <div className="absolute inset-x-0 top-full z-[85] hidden border-t border-[#3a4553] bg-[#232F3E] text-[#DDDDDD] shadow-2xl lg:block">
      <div className="mx-auto flex max-w-[1600px]">
        <nav className="w-56 shrink-0 border-r border-[#3a4553] bg-[#131A22] py-3" aria-label="Shop sections">
          {SHOP_SECTIONS.map((item, index) => (
            <button key={item.label} type="button" onMouseEnter={() => setSection(index)} onFocus={() => setSection(index)} onClick={() => setSection(index)} className={`flex w-full items-center justify-between px-4 py-2 text-left text-xs font-semibold transition ${index === section ? 'bg-[#37475A] text-white' : 'text-[#DDDDDD] hover:bg-[#232F3E] hover:text-white'}`}>
              {item.label}<MarketplaceIcon name="chevronRight" className="h-3.5 w-3.5 text-[#CCCCCC]" />
            </button>
          ))}
        </nav>
        <div className="grid flex-1 grid-cols-3 gap-x-8 gap-y-3 bg-[#232F3E] p-6">
          {current.items.map(([label, href]) => (
            <Link key={label} href={href} onClick={onNavigate} className="text-xs font-medium text-[#DDDDDD] transition hover:text-white hover:underline">{label}</Link>
          ))}
          {categories.slice(0, 3).map(category => (
            <Link key={`cat-${category.id}`} title={category.name} href={category.id > 0 ? `/products?categoryId=${category.id}` : `/search?q=${encodeURIComponent(category.name)}`} onClick={onNavigate} className="flex items-center gap-2 text-xs font-semibold text-white hover:underline">
              <span>{category.icon || DEFAULT_CATEGORY_ICON}</span>{homepageCategoryLabel(category.name)}
            </Link>
          ))}
        </div>
        <div className="hidden w-64 shrink-0 items-center justify-center border-l border-[#3a4553] bg-[#131A22] p-6 text-white xl:flex">
          <div className="text-center">
            <span className="text-3xl">🛍️</span>
            <p className="mt-3 text-sm font-black leading-snug text-white">Everything you need.</p>
            <p className="mt-1 text-[11px] text-[#CCCCCC]">From people and businesses you can trust.</p>
            <Link href="/products" onClick={onNavigate} className="mt-4 inline-block rounded-lg border border-[#848688] bg-[#37475A] px-4 py-2 text-[10px] font-bold text-white transition-colors hover:bg-[#485769]">Shop All</Link>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function EnterpriseNavigation({ categories }: { categories: HomeCategory[] }) {
  const [open, setOpen] = useState<string | null>(null);
  const ref = useRef<HTMLElement>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    function onOutside(event: MouseEvent) { if (ref.current && !ref.current.contains(event.target as Node)) setOpen(null); }
    function onEscape(event: KeyboardEvent) { if (event.key === 'Escape') setOpen(null); }
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('keydown', onEscape);
    return () => { document.removeEventListener('mousedown', onOutside); document.removeEventListener('keydown', onEscape); };
  }, []);

  const scheduleClose = () => { if (closeTimer.current) clearTimeout(closeTimer.current); closeTimer.current = setTimeout(() => setOpen(null), 160); };
  const cancelClose = () => { if (closeTimer.current) clearTimeout(closeTimer.current); };

  return (
    <nav ref={ref} aria-label="Primary marketplace navigation" className="relative hidden border-b border-[#3a4553] bg-[#232F3E] text-white lg:block" onMouseLeave={scheduleClose} onMouseEnter={cancelClose}>
      <div className="mx-auto flex h-11 max-w-[1600px] items-center gap-1 px-5 xl:px-8">
        {NAV_ITEMS.map(item => {
          const isOpen = open === item.key;
          return (
            <span key={item.key} className="relative h-full">
              {item.href ? (
                <Link href={item.href} className="flex h-full items-center px-4 text-xs font-bold text-[#DDDDDD] transition hover:bg-[#37475A] hover:text-white">
                  {item.label}
                </Link>
              ) : (
                <button onClick={() => setOpen(isOpen ? null : item.key)} aria-expanded={isOpen} aria-haspopup="true" className={`flex h-full items-center gap-1 px-4 text-xs font-bold transition hover:bg-[#37475A] ${isOpen ? 'bg-[#37475A] text-white' : 'text-[#DDDDDD] hover:text-white'}`}>
                  {item.label}<MarketplaceIcon name="chevronDown" className={`h-3.5 w-3.5 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                </button>
              )}
              {item.more && isOpen && (
                <div onMouseEnter={cancelClose} className="absolute right-0 top-full z-[85] w-52 rounded-b-xl border border-t-0 border-[#3a4553] bg-[#232F3E] p-2 text-[#DDDDDD] shadow-2xl">
                  {MORE_LINKS.map(([label, href]) => <Link key={label} href={href} onClick={() => setOpen(null)} className="block rounded-lg px-3 py-2 text-xs font-medium text-[#DDDDDD] transition hover:bg-[#37475A] hover:text-white">{label}</Link>)}
                </div>
              )}
            </span>
          );
        })}
        <span className="ml-auto flex items-center gap-2 text-[10px] font-bold text-white">
          <span className="flex h-2 w-2"><span className="h-2 w-2 animate-ping rounded-full bg-rose-500 opacity-75" /><span className="absolute h-2 w-2 rounded-full bg-rose-500" /></span>
          <Link href="/live" className="text-[#DDDDDD] hover:text-white">LIVE SHOPPING</Link>
        </span>
      </div>
      {/* Anchor the wide mega panel to the navigation bar, not to the narrow
          trigger. Otherwise inset-x-0 collapses it to the trigger's width. */}
      {(open === 'shop' || open === 'categories') && (
        <MegaPanel categories={categories} onNavigate={() => setOpen(null)} />
      )}
    </nav>
  );
}
