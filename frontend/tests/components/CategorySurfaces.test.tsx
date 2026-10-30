import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import CategorySidebar from '@/components/marketplace/CategorySidebar';
import { CommerceCategoryGrid } from '@/components/commerce-home/CommerceHero';
import catalogueSnapshot from '@/data/categoryCatalogueSnapshot.json';
import type { HomeCategory } from '@/components/marketplace-home/types';

/**
 * Site-wide consistency for the category surfaces that are not the home rails:
 * the commerce "Shop by Category" panel and the desktop mega-menu. Both must
 * render the same circular navy badge + SVG glyph + one-line name as everywhere
 * else, with no photography, no emoji and no second icon style.
 */

vi.mock('next/navigation', () => ({
  usePathname: () => '/',
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

const mocks = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock('@/lib/api', () => ({ default: mocks }));

const departments: HomeCategory[] = catalogueSnapshot.departments.map((department, index) => ({
  id: 31 + index,
  name: department.name,
  slug: department.slug,
  level: 1,
  image: department.image,
  image_alt: department.image_alt,
  landing_path: department.landing_path,
}));

const tileClass = (element: Element | null) => element?.getAttribute('class') ?? '';
const EMOJI = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{25C8}]/u;

beforeEach(() => {
  mocks.get.mockReset();
  mocks.get.mockResolvedValue({ data: { data: [] } });
});

describe('commerce "Shop by Category" panel', () => {
  it('is one non-wrapping rail of navy badges instead of an emoji grid', () => {
    const { container } = render(<CommerceCategoryGrid categories={departments} loading={false} />);
    const section = screen.getByRole('region', { name: 'Shop by category' });

    expect(screen.getByRole('heading', { name: 'Shop by Category' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'View All' })).toHaveAttribute('href', '/products');

    // The 3 → 6 column grid (and its invented "Top deals" sub-labels) is gone.
    expect(section.innerHTML).not.toContain('grid-cols-6');
    expect(section.innerHTML).not.toContain('Top deals');
    expect(section.innerHTML).not.toMatch(EMOJI);

    const track = section.querySelector('.category-rail') as HTMLElement;
    expect(track).not.toBeNull();
    expect(tileClass(track)).toContain('flex-nowrap');
    expect(tileClass(track)).toContain('overflow-x-auto');

    const tiles = within(track).getAllByRole('link');
    expect(tiles).toHaveLength(departments.length);
    expect(track.querySelectorAll('img')).toHaveLength(0);

    const badges = new Set<string>();
    for (const tile of tiles) {
      const badge = tile.querySelector('span.rounded-full');
      expect(badge).not.toBeNull();
      expect(tileClass(badge)).toContain('bg-[#232F3E]');
      expect(tileClass(badge)).toContain('h-12 w-12');
      expect(badge!.querySelector('svg')).not.toBeNull();
      expect(tileClass(badge!.querySelector('svg'))).toContain('text-white');
      badges.add(tileClass(badge).replace(/group-hover:\S+/g, '').trim());

      const label = tile.querySelector('span[class*="truncate"]');
      expect(tileClass(label)).toContain('whitespace-nowrap');
      expect(tileClass(label)).toContain('truncate');
    }
    // Identical badge on every tile, and distinct glyphs.
    expect(badges.size).toBe(1);
    expect(new Set(tiles.map(tile => tile.querySelector('svg')?.innerHTML)).size).toBe(departments.length);
    expect(container.querySelectorAll('[class*="w-[88px]"]').length).toBe(departments.length);
  });

  it('shows a single-row skeleton while loading', () => {
    render(<CommerceCategoryGrid categories={[]} loading />);
    const skeleton = document.querySelector('[aria-hidden="true"]') as HTMLElement;
    expect(skeleton).not.toBeNull();
    expect(tileClass(skeleton)).toContain('flex-nowrap');
    expect(tileClass(skeleton)).not.toContain('grid');
    expect(skeleton.querySelectorAll('.rounded-full').length).toBeGreaterThan(0);
  });
});

describe('desktop mega-menu', () => {
  it('lists departments with the dark-tone badge and no photographs', () => {
    const { container } = render(<CategorySidebar categories={departments} />);
    const nav = screen.getByRole('navigation', { name: 'Sourcing categories' });

    const rows = within(nav).getAllByRole('link');
    expect(rows.length).toBeGreaterThan(0);
    expect(nav.querySelectorAll('img')).toHaveLength(0);
    expect(nav.innerHTML).not.toMatch(EMOJI);

    const badges = new Set<string>();
    for (const row of rows) {
      const badge = row.querySelector('span.rounded-full');
      expect(badge, `${row.textContent} has no badge`).not.toBeNull();
      // Dark surface: the badge steps up to #37475A with a white ring.
      expect(tileClass(badge)).toContain('bg-[#37475A]');
      expect(tileClass(badge)).toContain('h-7 w-7');
      expect(tileClass(badge)).toContain('ring-white/25');
      expect(badge!.querySelector('svg')).not.toBeNull();
      badges.add(tileClass(badge).replace(/group-hover:\S+/g, '').trim());
    }
    expect(badges.size).toBe(1);
    expect(container.querySelector('.category-rail')).toBeNull();
  });

  it('opens the fly-out with subcategory badges in the same style', async () => {
    const withChildren = departments.map((department, index) => ({
      ...department,
      children: index === 0
        ? catalogueSnapshot.departments[0]!.subcategories.slice(0, 3).map((sub, subIndex) => ({
          id: 1000 + subIndex,
          name: sub.name,
          slug: sub.slug,
          level: 2,
          parent_id: department.id,
          image: sub.image,
          landing_path: sub.landing_path,
        }))
        : [],
    }));

    render(<CategorySidebar categories={withChildren} />);
    const nav = screen.getByRole('navigation', { name: 'Sourcing categories' });
    fireEvent.mouseEnter(within(nav).getAllByRole('link')[0]!);

    const panel = await screen.findByRole('region', { name: /sourcing options/ });
    // The panel also carries child chips and a "Browse all …" footer link, so
    // scope to the subcategory grid itself.
    const grid = panel.querySelector('.grid') as HTMLElement;
    expect(grid).not.toBeNull();
    const subLinks = within(grid).getAllByRole('link');
    expect(subLinks.length).toBe(3);
    for (const link of subLinks) {
      const badge = link.querySelector('span.rounded-full');
      expect(badge).not.toBeNull();
      expect(tileClass(badge)).toContain('bg-[#37475A]');
      expect(tileClass(badge)).toContain('h-10 w-10');
      expect(badge!.querySelector('svg')).not.toBeNull();
      const label = link.querySelector('span[class*="truncate"]');
      // Tailwind's `truncate` is overflow-hidden + ellipsis + nowrap in one.
      expect(tileClass(label)).toContain('truncate');
    }
    // Subcategory rows no longer render rectangular thumbnails.
    expect(grid.querySelectorAll('img')).toHaveLength(0);
    await waitFor(() => expect(mocks.get).toHaveBeenCalled());
  });
});
