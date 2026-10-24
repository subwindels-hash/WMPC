'use client';

// ============================================================
// Lazy B2B chrome boundary.
//
// B2BHeader + B2BNavigation only render when the admin-selected homepage
// theme is B2B (the default MARKETPLACE theme never shows them), yet their
// static imports in SiteChrome previously shipped ~350 lines of B2B code in
// the global chrome chunk on every public page. Loading them on demand keeps
// the default marketplace experience lean while preserving identical props
// and markup once the chunk arrives. CLS-safe placeholders reserve the
// header/nav bands while the small chunk loads.
// ============================================================

import dynamic from 'next/dynamic';
import type { HomeCategory } from '@/components/marketplace-home/types';

const B2BHeader = dynamic(() => import('./B2BHeader'), {
  ssr: false,
  // Matches the white B2B header band (py-5 + h-10 content ≈ 80px) so the
  // swap-in does not move content below the fold.
  loading: () => (
    <div className="h-20 w-full animate-pulse border-b border-slate-200 bg-white" aria-hidden="true" />
  ),
});

const B2BNavigation = dynamic(() => import('./B2BNavigation'), {
  ssr: false,
  loading: () => (
    <div className="hidden h-11 w-full animate-pulse bg-[#232F3E] lg:block" aria-hidden="true" />
  ),
});

export default function B2BChrome({
  onMenuOpen,
  categories,
}: {
  onMenuOpen: () => void;
  categories: HomeCategory[];
}) {
  return (
    <>
      <B2BHeader onMenuOpen={onMenuOpen} />
      <B2BNavigation categories={categories} />
    </>
  );
}
