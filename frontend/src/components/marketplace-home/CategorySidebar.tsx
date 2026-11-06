'use client';

import { useEffect, useId, useRef, useState } from 'react';
import Link from 'next/link';
import { homepageCategoryLabel } from '@/lib/homepageCategoryLabel';
import { categoryLineIcon, DEFAULT_CATEGORY_LINE_ICON } from '@/lib/categoryLineIcon';
import CategoryLineIcon from './CategoryLineIcon';
import MarketplaceIcon from './MarketplaceIcon';
import type { HomeCategory } from './types';

interface CategorySidebarProps {
  categories: HomeCategory[];
  loading?: boolean;
  unavailable?: boolean;
  onRetry?: () => void;
}

function categoryHref(category: HomeCategory) {
  return category.id > 0
    ? `/products?categoryId=${category.id}`
    : `/search?q=${encodeURIComponent(category.name)}`;
}

/**
 * Catalog navigation beside the marketplace hero at EVERY width. The slider
 * owns the shared row height and this column fills it, so a long catalog only
 * scrolls its own list — it never stretches the slider or hides the footer.
 * Phones get the same column with tighter rows and smaller type rather than a
 * stacked or hidden variant, so categories always sit next to the slider.
 */
export default function CategorySidebar({ categories, loading = false, unavailable = false, onRetry }: CategorySidebarProps) {
  const id = useId();
  const root = useRef<HTMLElement>(null);
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const expanded = categories.find(category => category.id === expandedId);

  useEffect(() => {
    if (!expanded) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Escape' || !root.current?.contains(document.activeElement)) return;
      event.preventDefault();
      root.current?.querySelector<HTMLButtonElement>(`[data-category-toggle="${expandedId}"]`)?.focus();
      setExpandedId(null);
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [expanded, expandedId]);

  // Bring an expanded department to the top of the scroll area so its first
  // subcategories are visible without moving or resizing the hero.
  useEffect(() => {
    if (!expanded) return;
    const list = root.current?.querySelector<HTMLElement>('[data-category-list]');
    const row = root.current?.querySelector<HTMLElement>(`[data-category-row="${expandedId}"]`);
    if (!list || !row || typeof list.scrollTo !== 'function') return;
    const top = row.getBoundingClientRect().top - list.getBoundingClientRect().top + list.scrollTop;
    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    list.scrollTo({ top: Math.max(0, Math.min(top, list.scrollHeight - list.clientHeight)), behavior: reduceMotion ? 'auto' : 'smooth' });
  }, [expanded, expandedId]);

  return (
    <nav
      ref={root}
      aria-label="Shop by category"
      data-testid="homepage-category-sidebar"
      className="absolute inset-0 flex min-h-0 flex-col overflow-hidden rounded-xl border border-slate-200 bg-white text-slate-900 shadow-sm"
    >
      <h2 className="shrink-0 border-b border-slate-200 px-2 py-1.5 text-[11px] font-extrabold leading-tight tracking-tight sm:px-2.5 sm:text-xs md:px-3 md:py-2 md:text-sm xl:text-[15px]">
        Shop by Category
      </h2>
      <div className="flex min-h-0 flex-1 flex-col">
        {loading ? (
          <div role="status" aria-label="Loading categories" className="space-y-1.5 p-2 md:space-y-2 md:p-3">
            {Array.from({ length: 6 }, (_, index) => (
              <div key={index} className="flex h-7 animate-pulse items-center gap-1.5 motion-reduce:animate-none md:gap-2">
                <span className="h-3.5 w-3.5 shrink-0 rounded bg-slate-100 md:h-4 md:w-4" />
                <span className="h-2.5 flex-1 rounded bg-slate-100" />
              </div>
            ))}
          </div>
        ) : categories.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-1.5 px-2 py-4 text-center md:px-3">
            <p className="text-[10px] leading-4 text-slate-600 md:text-xs">
              {unavailable ? 'Categories are temporarily unavailable.' : 'No categories have been published yet.'}
            </p>
            {unavailable && onRetry && (
              <button type="button" onClick={onRetry} className="rounded-md px-2 py-1.5 text-[10px] font-bold text-indigo-800 underline underline-offset-2 hover:bg-indigo-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 md:px-3 md:text-xs">
                Retry
              </button>
            )}
          </div>
        ) : (
          <ul
            data-category-list=""
            aria-label="Product categories"
            className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-1 py-1 [scrollbar-color:theme(colors.slate.300)_transparent] [scrollbar-width:thin] md:px-1.5"
          >
            {categories.map(category => {
              const children = category.children ?? [];
              const open = expanded?.id === category.id && children.length > 0;
              const childrenId = `${id}-category-${category.id}`;
              return (
                <li key={category.id} data-category-row={category.id}>
                  <div className={`flex min-w-0 items-center rounded-md transition-colors hover:bg-slate-50 ${open ? 'bg-indigo-50/60' : ''}`}>
                    <Link
                      href={categoryHref(category)}
                      title={category.name}
                      className="flex min-h-[26px] min-w-0 flex-1 items-center gap-0.5 rounded-md px-0.5 py-0.5 text-[10px] font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-600 md:min-h-7 md:gap-2 md:px-2 md:py-1 md:text-xs"
                    >
                      <CategoryLineIcon
                        name={categoryLineIcon(category.slug, category.name)}
                        className="h-3.5 w-3.5 shrink-0 text-slate-700 md:h-4 md:w-4"
                      />
                      {homepageCategoryLabel(category.name) === category.name ? (
                        <span className="min-w-0 flex-1 truncate leading-tight">{category.name}</span>
                      ) : (
                        /* Phones get the curated short label so it fits the 112px
                           column; tablet and up show the full catalog name. The
                           hidden half is display:none, so only one is exposed to
                           assistive tech at a time. `title` always carries the
                           full name for pointer users. */
                        <span className="min-w-0 flex-1 truncate leading-tight">
                          <span className="md:hidden">{homepageCategoryLabel(category.name)}</span>
                          <span className="hidden md:inline">{category.name}</span>
                        </span>
                      )}
                      {!children.length && <MarketplaceIcon name="chevronRight" className="hidden h-3 w-3 shrink-0 text-slate-500 md:block" />}
                    </Link>
                    {children.length > 0 && (
                      <button
                        type="button"
                        data-category-toggle={category.id}
                        aria-label={`${open ? 'Hide' : 'Show'} subcategories for ${category.name}`}
                        aria-expanded={open}
                        aria-controls={open ? childrenId : undefined}
                        onClick={() => setExpandedId(open ? null : category.id)}
                        className="flex h-[26px] w-5 shrink-0 items-center justify-center rounded-md text-slate-500 hover:bg-white hover:text-indigo-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 md:mr-0.5 md:h-7 md:w-7"
                      >
                        <MarketplaceIcon name="chevronRight" className={`h-3 w-3 transition-transform motion-reduce:transition-none md:h-3.5 md:w-3.5 ${open ? 'rotate-90' : ''}`} />
                      </button>
                    )}
                  </div>
                  {open && (
                    <ul id={childrenId} aria-label={`${category.name} subcategories`} className="mb-1 ml-2 border-l border-indigo-100 pl-1 md:ml-4 md:pl-1.5">
                      <li>
                        <Link href={categoryHref(category)} className="block rounded-md px-1 py-1 text-[10px] font-bold text-indigo-800 hover:bg-indigo-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 md:px-2 md:text-[11px]">
                          All {category.name}
                        </Link>
                      </li>
                      {children.map(child => (
                        <li key={child.id}>
                          <Link href={categoryHref(child)} title={child.name} className="flex min-h-[22px] items-center gap-1 rounded-md px-1 py-0.5 text-[10px] text-slate-600 hover:bg-slate-50 hover:text-slate-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 md:min-h-6 md:gap-1.5 md:px-2 md:text-[11px]">
                            <CategoryLineIcon
                              name={categoryLineIcon(child.slug, child.name) ?? DEFAULT_CATEGORY_LINE_ICON}
                              className="h-3 w-3 shrink-0 text-slate-500 md:h-3.5 md:w-3.5"
                            />
                            <span className="min-w-0 flex-1 truncate">{child.name}</span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        <Link
          href="/categories"
          className="flex min-h-7 shrink-0 items-center gap-1 border-t border-slate-200 px-2 py-1 text-[10px] font-extrabold leading-tight text-indigo-800 transition-colors hover:bg-indigo-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-600 md:min-h-8 md:gap-2 md:px-3 md:py-1.5 md:text-xs"
        >
          <MarketplaceIcon name="menu" className="hidden h-3.5 w-3.5 shrink-0 md:block" />
          View All Categories
        </Link>
      </div>
    </nav>
  );
}
