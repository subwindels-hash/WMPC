'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { HomeCategory } from '@/components/marketplace-home/types';
import CategorySidebar from '@/components/marketplace/CategorySidebar';

const NAV_ITEMS = [['Products', '/products'], ['Supplier stores', '/store'], ['New arrivals', '/products?sort=newest'], ['Top rated', '/products?sort=rating'], ['Deals', '/deals'], ['Sourcing workspace', '/b2b'], ['Live shopping', '/live'], ['Services', '/services'], ['All channels', '/all-pages']];

export default function B2BNavigation({ categories }: { categories: HomeCategory[] }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const outside = (event: MouseEvent) => { if (!ref.current?.contains(event.target as Node)) setOpen(false); };
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') { setOpen(false); trigger.current?.focus(); } };
    document.addEventListener('mousedown', outside); document.addEventListener('keydown', escape);
    return () => { document.removeEventListener('mousedown', outside); document.removeEventListener('keydown', escape); };
  }, []);
  return <nav ref={ref} aria-label="Primary marketplace navigation" className="relative hidden border-y border-[#3a4553] bg-[#232F3E] text-white lg:block">
    <div className="mx-auto flex h-11 max-w-[1360px] items-center gap-5 px-6">
      <div className="relative flex h-full w-[212px] shrink-0 items-center">
        <button ref={trigger} aria-expanded={open} aria-controls="marketplace-category-menu" onClick={() => setOpen(value => !value)} className="flex h-8 w-full items-center gap-2.5 rounded-md border border-[#848688]/60 bg-[#37475A] px-3 text-xs font-bold text-white transition-colors hover:border-white hover:bg-[#485769]"><span aria-hidden="true">☰</span>All Categories<span aria-hidden="true" className="ml-auto">⌄</span></button>
        {open && <div id="marketplace-category-menu" className="absolute inset-x-0 top-full z-[90] rounded-b-lg border border-[#3a4553] bg-[#232F3E] p-2 text-[#DDDDDD] shadow-2xl"><CategorySidebar shortLabels={pathname === '/'} categories={categories} onNavigate={() => setOpen(false)} /></div>}
      </div>
      <div className="flex h-full min-w-0 flex-1 items-center gap-2 overflow-x-auto">{NAV_ITEMS.map(([label, href]) => <Link key={href} href={href} className="shrink-0 rounded-md px-2.5 py-1.5 text-xs font-semibold text-[#DDDDDD] transition-colors hover:bg-[#37475A] hover:text-white">{label}</Link>)}</div>
    </div>
  </nav>;
}
