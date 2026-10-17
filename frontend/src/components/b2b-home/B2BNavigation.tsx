'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import type { HomeCategory } from '@/components/marketplace-home/types';
import CategorySidebar from '@/components/marketplace/CategorySidebar';

const NAV_ITEMS = [['Products', '/products'], ['Supplier stores', '/store'], ['New arrivals', '/products?sort=newest'], ['Top rated', '/products?sort=rating'], ['Deals', '/deals'], ['Sourcing workspace', '/b2b'], ['Live shopping', '/live'], ['Services', '/services'], ['All channels', '/all-pages']];

export default function B2BNavigation({ categories }: { categories: HomeCategory[] }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const outside = (event: MouseEvent) => { if (!ref.current?.contains(event.target as Node)) setOpen(false); };
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') { setOpen(false); trigger.current?.focus(); } };
    document.addEventListener('mousedown', outside); document.addEventListener('keydown', escape);
    return () => { document.removeEventListener('mousedown', outside); document.removeEventListener('keydown', escape); };
  }, []);
  return <nav ref={ref} aria-label="Primary marketplace navigation" className="relative hidden border-y border-neutral-200 bg-white lg:block">
    <div className="mx-auto flex h-11 max-w-[1360px] gap-5 px-6">
      <div className="relative flex w-[200px] shrink-0"><button ref={trigger} aria-expanded={open} aria-controls="marketplace-category-menu" onClick={() => setOpen(value => !value)} className="flex w-full items-center gap-3 text-xs font-bold text-neutral-800"><span aria-hidden="true">☰</span>All Categories<span aria-hidden="true" className="ml-auto">⌄</span></button>
        {open && <div id="marketplace-category-menu" className="absolute inset-x-0 top-full z-[90] rounded-b-lg border border-neutral-200 bg-white p-2 shadow-lg"><CategorySidebar categories={categories} onNavigate={() => setOpen(false)} /></div>}
      </div>
      <div className="flex min-w-0 flex-1 items-center gap-6 overflow-x-auto">{NAV_ITEMS.map(([label, href]) => <Link key={href} href={href} className="shrink-0 text-xs font-semibold text-neutral-700 hover:text-orange-800">{label}</Link>)}</div>
    </div>
  </nav>;
}
