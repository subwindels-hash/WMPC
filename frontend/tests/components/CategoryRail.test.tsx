import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import CategoryRail from '@/components/marketplace/CategoryRail';
import { MobileCategoryScroller } from '@/components/marketplace-home/MobileMarketplaceNav';
import { PopularCategories } from '@/components/marketplace-home/TrustAndCategories';
import CategoryIcon, { DEPARTMENT_ICONS, resolveCategoryIcon } from '@/components/marketplace/CategoryIcon';
import { categoryHref, shortCategoryLabel } from '@/lib/categoryLabels';
import catalogueSnapshot from '@/data/categoryCatalogueSnapshot.json';
import type { HomeCategory } from '@/components/marketplace-home/types';

/**
 * The category rails: one straight row, one-line labels, per-category SVG icons.
 *
 * Layout is asserted from the CSS contract that produces it — a `flex` track
 * with `flex-wrap: nowrap` and fixed-width `shrink-0` tiles cannot break onto a
 * second line at any viewport width, and `whitespace-nowrap` + `truncate`
 * cannot let a long name grow the row. The fixtures are the real 31 departments
 * from the catalogue snapshot, so a rename or a new department that breaks the
 * icon map fails here.
 */

vi.mock('next/navigation', () => ({
  usePathname: () => '/',
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

const departments: HomeCategory[] = catalogueSnapshot.departments.map((department, index) => ({
  id: 31 + index,
  name: department.name,
  slug: department.slug,
  level: 1,
  image: department.image,
  image_alt: department.image_alt,
  landing_path: department.landing_path,
  is_featured: department.featured,
  sort_order: department.order,
}));

/** Every catalogue node, flattened, with its owning department slug. */
const allNodes = catalogueSnapshot.departments.flatMap(department => [
  { slug: department.slug, name: department.name, departmentSlug: department.slug, level: 1 },
  ...department.subcategories.flatMap(subcategory => [
    { slug: subcategory.slug, name: subcategory.name, departmentSlug: department.slug, level: 2 },
    ...subcategory.children.map(child => ({
      slug: child.slug,
      name: child.name,
      departmentSlug: department.slug,
      level: 3,
    })),
  ]),
]);

const tileClass = (element: Element) => element.getAttribute('class') ?? '';
const labelOf = (tile: HTMLElement) => tile.querySelector('span[class*="truncate"]');
const iconSignature = (container: ParentNode) =>
  [...container.querySelectorAll('svg')].map(svg => svg.innerHTML.replace(/\s+/g, ' ')).join('|');

describe('department bar (MobileCategoryScroller)', () => {
  it('lays every department out on one non-wrapping, scrollable row — on desktop too', () => {
    const { container } = render(<MobileCategoryScroller categories={departments} />);
    const nav = screen.getByRole('navigation', { name: 'Marketplace departments' });

    // It used to be `xl:hidden`, so desktop had no department rail at all.
    expect(nav.className).not.toContain('xl:hidden');

    const track = container.querySelector('.category-rail');
    expect(track).not.toBeNull();
    const trackClass = tileClass(track as Element);
    expect(trackClass).toContain('flex');
    expect(trackClass).toContain('flex-nowrap');
    expect(trackClass).toContain('overflow-x-auto');
    expect(trackClass).toContain('overflow-y-hidden');
    // Smooth, contained touch scrolling is provided by the stylesheet class.
    expect(trackClass).toContain('category-rail');

    // All 31 departments plus the leading "All Categories" tile — no slice(0, 14).
    const tiles = within(track as HTMLElement).getAllByRole('link');
    expect(tiles).toHaveLength(departments.length + 1);
    expect(tiles[0]?.textContent).toContain('All Categories');

    for (const tile of tiles) {
      const className = tileClass(tile);
      // Fixed-width, non-compressing tiles: the reason the row can never wrap.
      expect(className).toContain('shrink-0');
      expect(className).toMatch(/w-\[\d+px\]/);
      expect(className).toContain('snap-start');
    }
    // Identical tile geometry for every category, so spacing stays consistent.
    const widths = new Set(tiles.map(tile => (tileClass(tile).match(/w-\[\d+px\]/) ?? [''])[0]));
    expect(widths.size).toBe(1);
  });

  it('keeps every category name on one line, shortened then ellipsised', () => {
    const { container } = render(<MobileCategoryScroller categories={departments} />);
    const track = container.querySelector('.category-rail') as HTMLElement;
    const tiles = within(track).getAllByRole('link').slice(1);

    for (const [index, tile] of tiles.entries()) {
      const department = departments[index];
      expect(department).toBeDefined();
      const label = labelOf(tile);
      expect(label, `missing label for ${department?.name}`).not.toBeNull();
      const labelClass = tileClass(label as Element);
      expect(labelClass).toContain('whitespace-nowrap');
      expect(labelClass).toContain('truncate');
      // A long name is shortened in copy first, and the full name survives in
      // the tooltip, so nothing is lost when CSS ellipsises the remainder.
      expect(label?.textContent).toBe(shortCategoryLabel(department!.name, department!.slug));
      expect(tile.getAttribute('title')).toBe(department!.name);
      expect(label?.textContent ?? '').not.toContain(',');
      expect((label?.textContent ?? '').length).toBeLessThanOrEqual(16);
    }
  });

  it('shortens the long department names without inventing new ones', () => {
    expect(shortCategoryLabel('Bags, Luggage & Accessories', 'bags-luggage')).toBe('Bags & Luggage');
    expect(shortCategoryLabel('Books, Education & Stationery', 'books-education-stationery')).toBe('Books');
    expect(shortCategoryLabel('Industrial, Commercial & Scientific Equipment', 'industrial-commercial-scientific'))
      .toBe('Industrial');
    expect(shortCategoryLabel('Baby, Kids & Toys', 'baby-kids-toys')).toBe('Baby & Kids');
    // Names that already fit are untouched.
    expect(shortCategoryLabel('Electronics', 'electronics')).toBe('Electronics');
    expect(shortCategoryLabel('Home & Living', 'home-living')).toBe('Home & Living');
    expect(shortCategoryLabel('Kitchen & Dining', 'kitchen-dining')).toBe('Kitchen & Dining');
    // An unmapped long name still collapses on the comma rather than wrapping:
    // first and last parts when they fit, otherwise just the first part.
    expect(shortCategoryLabel('Tools, Equipment & Machinery')).toBe('Tools');
    expect(shortCategoryLabel('Tools, Hardware')).toBe('Tools & Hardware');
    expect(shortCategoryLabel('Something Very Long Indeed Here')).not.toContain(',');
  });

  it('renders one distinct SVG glyph per department, each in an identical navy badge', () => {
    const { container } = render(<MobileCategoryScroller categories={departments} />);
    const track = container.querySelector('.category-rail') as HTMLElement;

    // No photography anywhere in the rail — and no 404 fallback image.
    expect(track.querySelectorAll('img')).toHaveLength(0);

    const tiles = within(track).getAllByRole('link').slice(1);
    expect(tiles).toHaveLength(31);

    const signatures = new Set<string>();
    const badges = new Set<string>();
    for (const tile of tiles) {
      const badge = tile.querySelector('span.rounded-full');
      expect(badge, `tile ${tile.getAttribute('title')} has no circular badge`).not.toBeNull();
      // The department bar sits on navy, so its badge steps up to #37475A with a
      // white ring to stay visible. Light surfaces use #232F3E. Same family,
      // same size, same white glyph everywhere.
      const badgeClass = tileClass(badge as Element);
      expect(badgeClass).toContain('bg-[#37475A]');
      expect(badgeClass).toContain('h-12 w-12');
      expect(badgeClass).toContain('ring-white/25');
      badges.add(badgeClass.replace(/group-hover:\S+/g, '').trim());

      const svg = badge!.querySelector('svg');
      expect(svg, `tile ${tile.getAttribute('title')} has no icon`).not.toBeNull();
      // One consistent icon idiom: same box, same stroke weight, currentColor.
      expect(svg?.getAttribute('viewBox')).toBe('0 0 24 24');
      expect(svg?.getAttribute('fill')).toBe('none');
      expect(svg?.getAttribute('stroke')).toBe('currentColor');
      expect(svg?.getAttribute('stroke-width')).toBe('1.8');
      expect(svg?.getAttribute('aria-hidden')).toBe('true');
      expect(tileClass(svg as Element)).toContain('text-white');
      expect(tileClass(svg as Element)).toContain('h-6 w-6');
      signatures.add(iconSignature(tile));
    }
    // 31 departments → 31 different glyphs, every one in the same badge.
    expect(signatures.size).toBe(31);
    expect(badges.size).toBe(1);
  });

  it('keeps the pre-existing category links', () => {
    const { container } = render(<MobileCategoryScroller categories={departments} />);
    const track = container.querySelector('.category-rail') as HTMLElement;
    const tiles = within(track).getAllByRole('link');

    expect(tiles[0]?.getAttribute('href')).toBe('/categories');
    for (const [index, tile] of tiles.slice(1).entries()) {
      const department = departments[index];
      expect(tile.getAttribute('href')).toBe(categoryHref(department!));
      expect(tile.getAttribute('href')).toBe(department!.landing_path);
    }
    // And the rule still holds without a landing path.
    expect(categoryHref({ id: 7, name: 'Watches' })).toBe('/products?categoryId=7');
    expect(categoryHref({ id: 0, name: 'Watches' })).toBe('/search?q=Watches');
  });
});

describe('Popular Categories', () => {
  it('uses the same single-row rail rather than a wrapping grid', () => {
    const { container } = render(<PopularCategories categories={departments} />);
    const section = container.querySelector('section') as HTMLElement;

    expect(screen.getByRole('heading', { name: 'Popular Categories' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'View All' })).toHaveAttribute('href', '/categories');

    // The grid that wrapped onto two or three rows is gone.
    expect(section.className).not.toContain('grid-cols');
    expect(section.innerHTML).not.toContain('grid-cols-8');

    const track = section.querySelector('.category-rail') as HTMLElement;
    expect(track).not.toBeNull();
    expect(tileClass(track)).toContain('flex-nowrap');
    expect(tileClass(track)).toContain('overflow-x-auto');

    // Every department, on one scrollable row (it used to stop at 12).
    const tiles = within(track).getAllByRole('link');
    expect(tiles).toHaveLength(departments.length);
    expect(track.querySelectorAll('img')).toHaveLength(0);

    const signatures = new Set(tiles.map(iconSignature));
    expect(signatures.size).toBe(departments.length);

    // On a light surface the badge is the marketplace navy, identical for every
    // tile — the same badge the department bar uses, one step lighter.
    const badges = new Set<string>();
    for (const tile of tiles) {
      const badge = tile.querySelector('span.rounded-full');
      expect(badge).not.toBeNull();
      expect(tileClass(badge as Element)).toContain('bg-[#232F3E]');
      expect(tileClass(badge as Element)).toContain('h-12 w-12');
      expect(tileClass(badge!.querySelector('svg') as Element)).toContain('text-white');
      badges.add(tileClass(badge as Element).replace(/group-hover:\S+/g, '').trim());
    }
    expect(badges.size).toBe(1);

    for (const [index, tile] of tiles.entries()) {
      const label = labelOf(tile);
      expect(tileClass(label as Element)).toContain('whitespace-nowrap');
      expect(tileClass(label as Element)).toContain('truncate');
      expect(label?.textContent).toBe(shortCategoryLabel(departments[index]!.name, departments[index]!.slug));
    }
  });

  it('stays consistent with the department bar and tightens only its scale when dense', () => {
    const { container } = render(<PopularCategories categories={departments} />);
    const dense = render(<PopularCategories categories={departments} dense />);

    const fullWidth = (container.querySelector('.category-rail [class*="w-["]') as Element);
    const denseWidth = (dense.container.querySelector('.category-rail [class*="w-["]') as Element);
    expect(tileClass(fullWidth)).toContain('w-[88px]');
    expect(tileClass(denseWidth)).toContain('w-[72px]');

    // Same icon set and same label treatment in both presentations.
    expect(iconSignature(container)).toBe(iconSignature(dense.container));
  });

  it('shows a single-row skeleton while loading and keeps the empty state', () => {
    const loading = render(<PopularCategories categories={[]} loading />);
    const skeleton = loading.container.querySelector('[aria-hidden="true"]') as HTMLElement;
    expect(skeleton).not.toBeNull();
    expect(tileClass(skeleton)).toContain('flex-nowrap');
    expect(tileClass(skeleton)).not.toContain('grid');

    const empty = render(<PopularCategories categories={[]} />);
    expect(empty.getByText('Categories will appear when the catalog is published.')).toBeInTheDocument();
  });
});

describe('category icon coverage', () => {
  it('maps all 31 departments and resolves every catalogue node to a subject icon', () => {
    const slugs = catalogueSnapshot.departments.map(department => department.slug);
    expect(slugs).toHaveLength(31);
    for (const slug of slugs) {
      expect(DEPARTMENT_ICONS[slug], `no department icon for ${slug}`).toBeTruthy();
    }

    // 945 nodes: nothing may fall through to undefined, and the generic
    // storefront glyph must stay rare rather than becoming the new default.
    let resolved = 0;
    let fallback = 0;
    for (const node of allNodes) {
      const icon = resolveCategoryIcon(node);
      expect(icon, `unresolved icon for ${node.name}`).toBeTruthy();
      resolved += 1;
      if (icon === 'storefront') fallback += 1;
    }
    expect(allNodes).toHaveLength(945);
    expect(resolved).toBe(945);
    expect(fallback / allNodes.length).toBeLessThan(0.2);
  });

  it('picks the subject-relevant glyph, not a substring accident', () => {
    // Each of these is a real catalogue entry, and each one is a trap for
    // substring matching: "headphones" contains "phone", "appliances" contains
    // "app", "party" contains "art", "carpet" contains "pet", "steering"
    // contains "ring". Whole-word matching keeps them on the right icon.
    const expects: Array<[string, string, string | undefined, string]> = [
      ['Smart Watches', 'smart-watches', 'electronics', 'watch'],
      ['Smart Home & Wearables', 'smart-home-wearables', 'electronics', 'wifi'],
      ['Headphones & Earbuds', 'headphones-earbuds', 'electronics', 'headphones'],
      ['Large Home Appliances', 'large-home-appliances', 'appliances', 'washer'],
      ['Party Supplies & Décor', 'party-supplies-decor', 'gifts-parties-occasions', 'gift'],
      ['Rugs & Carpets', 'rugs-carpets', 'home-living', 'sofa'],
      ['Suspension & Steering', 'suspension-steering', 'automotive-vehicles', 'car'],
      ['Flats & Ballerinas', 'flats-ballerinas', 'shoes-footwear', 'shoe'],
      ['Apartments & Flats for Sale', 'apartments-flats-for-sale', 'property-real-estate', 'building'],
      ['Prayer Mats & Rugs', 'prayer-mats-rugs', 'religious-spiritual', 'candle'],
      ['Dog Food & Treats', 'dog-food-treats', 'pet-supplies', 'paw'],
      ['Solar Power Systems', 'solar-power-systems', 'energy-solar-electrical', 'sun'],
      ['Gaming & Consoles', 'gaming-consoles', 'electronics', 'gamepad'],
      ['Cameras & Photography', 'cameras-photography', 'electronics', 'camera'],
      ['Beverages & Drinks', 'beverages-drinks', 'grocery-food', 'coffee'],
      ['Water Dispensers', 'water-dispensers', 'appliances', 'washer'],
      ['Wall Art & Frames', 'wall-art-frames', 'home-living', 'palette'],
      ['Over-the-Counter Drugs', 'over-the-counter-drugs', 'health-wellness', 'pulse'],
    ];
    for (const [name, slug, departmentSlug, expected] of expects) {
      expect(resolveCategoryIcon({ name, slug, departmentSlug }), `${name} → ${expected}`).toBe(expected);
    }

    // Unknown subjects inherit their department icon rather than going generic.
    expect(resolveCategoryIcon({ slug: 'zzz-unknown-thing', name: 'Zzz Unknown Thing', departmentSlug: 'pet-supplies' })).toBe('paw');
    expect(resolveCategoryIcon({ slug: 'zzz-unknown-thing', name: 'Zzz Unknown Thing' })).toBe('storefront');
  });

  it('renders standalone with an accessible-hidden glyph', () => {
    render(<CategoryIcon slug="electronics" name="Electronics" data-testid="icon" />);
    const svg = screen.getByTestId('icon');
    expect(svg.tagName.toLowerCase()).toBe('svg');
    expect(svg).toHaveAttribute('aria-hidden', 'true');
    expect(svg.innerHTML.length).toBeGreaterThan(20);
  });
});

describe('shop filters (the rail in button mode)', () => {
  it('renders filter buttons with an active state and keeps the reset a button', () => {
    const onSelect = vi.fn();
    const reset = vi.fn();
    const { container } = render(
      <CategoryRail
        items={departments}
        variant="light"
        size="sm"
        ariaLabel="Product categories"
        leadingItem={{ name: 'All categories', active: true, onClick: reset }}
        onSelect={onSelect}
        selectedId={departments[3]!.id}
      />,
    );
    const track = container.querySelector('.category-rail') as HTMLElement;

    // Filters, not navigation: no links anywhere in the row.
    expect(within(track).queryAllByRole('link')).toHaveLength(0);
    const buttons = within(track).getAllByRole('button');
    expect(buttons).toHaveLength(departments.length + 1);

    // The leading reset tile is a button and reports the active state.
    expect(buttons[0]).toHaveTextContent('All categories');
    expect(buttons[0]).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(buttons[0]!);
    expect(reset).toHaveBeenCalledTimes(1);

    // Selecting a department reports the whole item; the chosen tile is marked.
    const selected = buttons[4]!; // buttons[0] is the leading tile
    expect(selected).toHaveAttribute('aria-pressed', 'true');
    expect(selected).toHaveAttribute('title', departments[3]!.name);
    fireEvent.click(selected);
    expect(onSelect).toHaveBeenCalledWith(
      expect.objectContaining({ id: departments[3]!.id, name: departments[3]!.name }),
    );

    // Same badge and tile geometry as every other surface, at the sm scale.
    for (const button of buttons) {
      const badge = button.querySelector('span.rounded-full');
      expect(badge, `${button.getAttribute('title')} has no badge`).not.toBeNull();
      expect(tileClass(badge as Element)).toContain('h-10 w-10');
      expect(tileClass(badge as Element)).toContain('bg-[#232F3E]');
      expect(tileClass(button)).toContain('w-[72px]');
      const label = button.querySelector('span[class*="truncate"]');
      expect(tileClass(label as Element)).toContain('whitespace-nowrap');
    }
    // And still one non-wrapping row.
    expect(tileClass(track)).toContain('flex-nowrap');
    expect(tileClass(track)).toContain('overflow-x-auto');
  });
});
