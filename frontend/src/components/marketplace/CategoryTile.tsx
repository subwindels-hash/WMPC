'use client';

import type { ReactNode } from 'react';
import CategoryIcon from './CategoryIcon';
import { shortCategoryLabel } from '@/lib/categoryLabels';

/**
 * CategoryTile — the one category presentation used across the whole site.
 *
 * Every surface that lists categories (the department bar, Popular Categories,
 * Shop by Category, the All Categories page, the mega-menu, category landing
 * pages, the shop filters and the commerce/enterprise navs) renders this, so a
 * category cannot look different in two places:
 *
 *   ┌ circular navy badge ┐
 *   │   transparent SVG   │   ← CategoryIcon, white stroke, no photo
 *   └─────────────────────┘
 *      One-line label          ← shortened, then ellipsised, never wrapped
 *
 * The badge is the marketplace navy `#232F3E` on light surfaces. On surfaces
 * that are already navy (the department bar, mega-menu, commerce nav) the badge
 * steps up to `#37475A` with a white ring so it stays visible — same family,
 * same size, same white glyph.
 *
 * The component is presentation only: callers wrap it in their own `<Link>` or
 * `<button>`, which keeps links, filters and keyboard behaviour untouched.
 */

export type CategoryTileSize = 'xs' | 'sm' | 'md' | 'lg';
export type CategoryTileTone = 'light' | 'dark';

export const CATEGORY_TILE_SIZES: Record<CategoryTileSize, {
  circle: string; icon: string; label: string; gap: string;
}> = {
  xs: { circle: 'h-7 w-7', icon: 'h-4 w-4', label: 'text-[10px]', gap: 'gap-1.5' },
  sm: { circle: 'h-10 w-10', icon: 'h-5 w-5', label: 'text-[10px]', gap: 'gap-1.5' },
  md: { circle: 'h-12 w-12', icon: 'h-6 w-6', label: 'text-[11px]', gap: 'gap-2' },
  lg: { circle: 'h-14 w-14', icon: 'h-7 w-7', label: 'text-xs', gap: 'gap-2' },
};

/** Tile widths that match each badge size, for rails that must not wrap. */
export const CATEGORY_TILE_WIDTHS: Record<CategoryTileSize, string> = {
  xs: 'w-[56px]',
  sm: 'w-[72px]',
  md: 'w-[88px]',
  lg: 'w-[104px]',
};

const CIRCLE_TONES: Record<CategoryTileTone, string> = {
  light: 'bg-[#232F3E] ring-1 ring-[#232F3E] shadow-sm group-hover:bg-[#37475A] group-hover:ring-[#37475A]',
  dark: 'bg-[#37475A] ring-1 ring-white/25 group-hover:bg-[#485769] group-hover:ring-white/40',
};

const LABEL_TONES: Record<CategoryTileTone, string> = {
  light: 'text-slate-700 group-hover:text-primary-700',
  dark: 'text-[#DDDDDD] group-hover:text-white',
};

export interface CategoryTileProps {
  name: string;
  slug?: string | null;
  /** Parent department slug, so a child category can inherit its glyph. */
  departmentSlug?: string | null;
  size?: CategoryTileSize;
  tone?: CategoryTileTone;
  /** Selected state — used by the shop filters and the active-category chip. */
  active?: boolean;
  /** Swap the glyph for a non-category icon, e.g. the "All Categories" tile. */
  icon?: ReactNode;
  /** Label override; defaults to `shortCategoryLabel(name, slug)`. */
  label?: string;
  className?: string;
}

export default function CategoryTile({
  name,
  slug,
  departmentSlug,
  size = 'md',
  tone = 'light',
  active = false,
  icon,
  label,
  className = '',
}: CategoryTileProps) {
  const sizes = CATEGORY_TILE_SIZES[size];
  return (
    <span className={`flex w-full flex-col items-center text-center ${sizes.gap} ${className}`}>
      <span
        aria-hidden="true"
        className={`flex shrink-0 items-center justify-center rounded-full transition-colors duration-200 ${sizes.circle} ${CIRCLE_TONES[tone]} ${active ? '!ring-2 !ring-primary-500' : ''}`}
      >
        {icon ?? (
          <CategoryIcon
            slug={slug}
            name={name}
            departmentSlug={departmentSlug}
            className={`${sizes.icon} shrink-0 text-white`}
          />
        )}
      </span>
      <span
        className={`block w-full truncate whitespace-nowrap font-semibold leading-tight ${sizes.label} ${
          active ? 'text-primary-700' : LABEL_TONES[tone]
        }`}
      >
        {label ?? shortCategoryLabel(name, slug)}
      </span>
    </span>
  );
}

/**
 * Just the circular badge, for surfaces that put the name beside it rather than
 * underneath (the mega-menu rows, the category lists inside a department card).
 * Same badge, same glyph, same tones as `CategoryTile` — only the label
 * placement differs, so a category still looks identical everywhere.
 */
export function CategoryBadge({
  name,
  slug,
  departmentSlug,
  size = 'sm',
  tone = 'light',
  active = false,
  icon,
  className = '',
}: Omit<CategoryTileProps, 'label'>) {
  const sizes = CATEGORY_TILE_SIZES[size];
  return (
    <span
      aria-hidden="true"
      className={`flex shrink-0 items-center justify-center rounded-full transition-colors duration-200 ${sizes.circle} ${CIRCLE_TONES[tone]} ${active ? '!ring-2 !ring-primary-500' : ''} ${className}`}
    >
      {icon ?? (
        <CategoryIcon
          slug={slug}
          name={name}
          departmentSlug={departmentSlug}
          className={`${sizes.icon} shrink-0 text-white`}
        />
      )}
    </span>
  );
}

/** Badge-shaped placeholder that matches the tile geometry exactly. */
export function CategoryTileSkeleton({
  size = 'md',
  tone = 'light',
}: { size?: CategoryTileSize; tone?: CategoryTileTone }) {
  const sizes = CATEGORY_TILE_SIZES[size];
  const block = tone === 'dark' ? 'bg-[#37475A]' : 'bg-slate-200';
  return (
    <span className={`flex w-full animate-pulse flex-col items-center text-center ${sizes.gap}`} aria-hidden="true">
      <span className={`shrink-0 rounded-full ${sizes.circle} ${block}`} />
      <span className={`h-2 w-full max-w-[56px] rounded ${block}`} />
    </span>
  );
}
