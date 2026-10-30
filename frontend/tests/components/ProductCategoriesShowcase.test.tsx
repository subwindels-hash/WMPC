import fs from 'node:fs';
import path from 'node:path';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import ProductCategoriesShowcase, {
  CategoryShowcaseCard,
  CategoryShowcaseTile,
  DEFAULT_SHOWCASE_GROUPS,
  buildShowcaseDestinationUrl,
  buildShowcaseGroups,
  type CategoryShowcaseGroup,
} from '@/components/marketplace-home/ProductCategoriesShowcase';
import type { HomeCategory } from '@/components/marketplace-home/types';
import type { Product } from '@/types/product.types';
import { expectNoAxeViolations } from '../a11y/harness';

function tokens(className: string): string[] {
  return className.split(/\s+/).filter(Boolean);
}

describe('ProductCategoriesShowcase — layout, styling, and structure', () => {
  it('renders four showcase cards in a responsive 1 -> 2 -> 4 column row with 4 tiles (2x2) per card', () => {
    render(<ProductCategoriesShowcase />);

    const region = screen.getByRole('region', { name: 'Product Categories Showcase' });
    expect(region).toBeInTheDocument();

    const grid = screen.getByTestId('category-showcase-grid');
    const gridTokens = tokens(grid.className);
    expect(gridTokens).toContain('grid');
    expect(gridTokens).toContain('grid-cols-1');
    expect(gridTokens).toContain('min-[520px]:grid-cols-2');
    expect(gridTokens).toContain('xl:grid-cols-4');
    expect(gridTokens).toContain('gap-3');

    const cards = within(grid).getAllByRole('article');
    expect(cards).toHaveLength(4);

    for (const group of DEFAULT_SHOWCASE_GROUPS) {
      const card = screen.getByTestId(`category-showcase-card-${group.id}`);
      const cardTokens = tokens(card.className);
      expect(cardTokens).toContain('bg-[#FFFFFF]');
      expect(cardTokens).toContain('border');
      expect(cardTokens).toContain('border-[#D9DEDF]');
      expect(cardTokens).toContain('rounded-[24px]');
      expect(cardTokens).toContain('p-[18px]');
      expect(cardTokens).toContain('h-full');

      const heading = within(card).getByRole('heading', { level: 3, name: group.heading });
      expect(heading).toBeInTheDocument();

      const arrowLink = within(card).getByRole('link', { name: `Explore ${group.heading}` });
      expect(arrowLink).toHaveAttribute('href', group.href);

      const tileGrid = screen.getByTestId(`category-showcase-tiles-${group.id}`);
      const tileGridTokens = tokens(tileGrid.className);
      expect(tileGridTokens).toContain('grid');
      expect(tileGridTokens).toContain('grid-cols-2');
      expect(tileGridTokens).toContain('gap-[11px]');

      const tileLinks = within(tileGrid).getAllByRole('link');
      expect(tileLinks).toHaveLength(4);
    }
  });

  it('renders loading skeleton without layout shift when loading is true and no custom groups are passed', () => {
    render(<ProductCategoriesShowcase loading />);
    expect(screen.getByRole('status', { name: 'Loading product categories showcase' })).toBeInTheDocument();
    expect(screen.getByTestId('product-categories-showcase-skeleton')).toBeInTheDocument();
  });

  it('verifies every default showcase product image exists in frontend/public and is non-empty', () => {
    const publicDir = path.resolve(__dirname, '../../public');
    for (const group of DEFAULT_SHOWCASE_GROUPS) {
      expect(group.tiles).toHaveLength(4);
      for (const tile of group.tiles) {
        const filePath = path.join(publicDir, tile.image.replace(/^\//, ''));
        expect(fs.existsSync(filePath), `Missing image asset: ${tile.image}`).toBe(true);
        expect(fs.statSync(filePath).size).toBeGreaterThan(1000);
      }
    }
  });

  it('renders the shared circular badge glyph instead of a photo, so there is no broken-image state', () => {
    render(
      <CategoryShowcaseTile
        groupHeading="Fashion & Apparel"
        tile={{
          id: 'broken-tile',
          title: 'Evening Wear',
          // A path that does not exist: the tile must not care, because it no
          // longer renders photography at all.
          image: '/images/demo-products/non-existent-image.jpg',
          href: '/search?q=evening+wear',
          description: 'Evening wear collection',
        }}
      />,
    );

    const tile = screen.getByTestId('category-showcase-tile-broken-tile');
    expect(tile.querySelector('img')).toBeNull();

    // Same badge every other category surface uses: navy circle, white glyph.
    const badge = tile.querySelector('span.rounded-full');
    expect(badge).not.toBeNull();
    expect(tokens(badge!.getAttribute('class') ?? '')).toEqual(
      expect.arrayContaining(['bg-[#232F3E]', 'h-14', 'w-14']),
    );

    const svg = badge!.querySelector('svg');
    expect(svg).not.toBeNull();
    expect(svg).toHaveAttribute('viewBox', '0 0 24 24');
    expect(svg).toHaveAttribute('fill', 'none');
    expect(svg).toHaveAttribute('stroke', 'currentColor');
    expect(svg).toHaveAttribute('stroke-width', '1.8');
    expect(tokens(svg!.getAttribute('class') ?? '')).toEqual(
      expect.arrayContaining(['text-white', 'h-7', 'w-7']),
    );

    // Navigation and the accessible tooltip survive the presentation change.
    expect(tile).toHaveAttribute('href', '/search?q=evening+wear');
    expect(tile).toHaveAttribute('title', 'Evening Wear in Fashion & Apparel');
    expect(within(tile).getByText('Evening Wear')).toHaveClass('truncate', 'whitespace-nowrap');
  });
});

describe('ProductCategoriesShowcase — navigation, URL construction, and dynamic catalog integration', () => {
  it('preserves category identifiers and search filters while blocking non-existent routes', () => {
    expect(
      buildShowcaseDestinationUrl({
        href: '/search?q=running+shoes&sort=price_asc',
        categoryId: 7,
      }),
    ).toBe('/products?q=running+shoes&sort=price_asc&categoryId=7');

    expect(
      buildShowcaseDestinationUrl({
        href: '/products?maxPrice=50000',
        categoryId: 3,
        query: 'sneakers',
      }),
    ).toBe('/products?maxPrice=50000&categoryId=3&q=sneakers');

    expect(
      buildShowcaseDestinationUrl({
        href: '/non-existent-route?foo=bar',
        categoryId: 4,
      }),
    ).toBe('/products?categoryId=4');
  });

  it('enriches showcase groups with live WMPC category IDs and active product images', () => {
    const liveCategories: HomeCategory[] = [
      { id: 12, name: 'Fashion', slug: 'fashion' },
      { id: 19, name: 'Electronics', slug: 'electronics' },
    ];
    const liveProducts: Product[] = [
      {
        id: 501,
        vendor_id: 10,
        category_id: 12,
        name: 'Royal Aso Oke Gown',
        slug: 'royal-aso-oke-gown',
        price: '35000',
        currency: 'NGN',
        status: 'ACTIVE',
        stock: 15,
        images: { images: ['/images/demo-products/holiday-party-dress.jpg'] },
        tags: [],
        average_rating: '4.9',
        rating_count: 18,
        sales_count: 40,
        created_at: '2026-10-01T00:00:00Z',
      },
      {
        id: 502,
        vendor_id: 10,
        category_id: 12,
        name: 'Out of stock item',
        slug: 'out-of-stock-item',
        price: '15000',
        currency: 'NGN',
        status: 'ACTIVE',
        stock: 0,
        images: { images: ['/images/demo-products/should-not-use.jpg'] },
        tags: [],
        average_rating: '4.0',
        rating_count: 1,
        sales_count: 0,
        created_at: '2026-10-01T00:00:00Z',
      },
    ];

    const resolved = buildShowcaseGroups({
      categories: liveCategories,
      products: liveProducts,
    });

    const fashionGroup = resolved.find(g => g.id === 'fashion-apparel')!;
    expect(fashionGroup.categoryId).toBe(12);
    expect(fashionGroup.href).toBe('/products?q=fashion&categoryId=12');
    expect(fashionGroup.tiles[0].image).toBe('/images/demo-products/holiday-party-dress.jpg');
    expect(fashionGroup.tiles[0].href).toBe('/products?q=ankara+dress&categoryId=12');
    // Out-of-stock product image must not be used
    expect(fashionGroup.tiles.some(t => t.image.includes('should-not-use'))).toBe(false);

    const techGroup = resolved.find(g => g.id === 'tech-electronics')!;
    expect(techGroup.categoryId).toBe(19);
    expect(techGroup.href).toBe('/products?q=electronics&categoryId=19');
  });

  it('supports admin-configured headings, group/tile ordering, and active/inactive visibility', () => {
    const customGroups: CategoryShowcaseGroup[] = [
      {
        id: 'inactive-group',
        heading: 'Hidden Group',
        active: false,
        order: 1,
        tiles: [],
      },
      {
        id: 'second-group',
        heading: 'Shoes Under $50',
        href: '/products?maxPrice=50000',
        order: 20,
        active: true,
        tiles: [
          { id: 't2', title: "Men's", image: '/images/demo-products/mens-christmas-suit.jpg', href: '/search?q=mens+shoes', order: 2 },
          { id: 't1', title: "Women's", image: '/images/demo-products/ankara-print-dress.jpg', href: '/search?q=womens+shoes', order: 1 },
          { id: 't3', title: "Girl's", image: '/images/demo-products/holiday-party-dress.jpg', href: '/search?q=girls+shoes', order: 3 },
          { id: 't4', title: "Boy's", image: '/images/demo-products/wooden-toy-set.jpg', href: '/search?q=boys+shoes', order: 4 },
          { id: 't-hidden', title: 'Hidden Tile', image: '/images/demo-products/wooden-toy-set.jpg', href: '/search?q=hidden', active: false, order: 0 },
        ],
      },
      {
        id: 'first-group',
        heading: 'Fashion trends in Shoes',
        href: '/search?q=shoes',
        order: 10,
        active: true,
        tiles: [
          { id: 's1', title: "Women's", image: '/images/demo-products/ankara-print-dress.jpg', href: '/search?q=womens+shoes', order: 1 },
          { id: 's2', title: "Men's", image: '/images/demo-products/mens-christmas-suit.jpg', href: '/search?q=mens+shoes', order: 2 },
          { id: 's3', title: "Kids'", image: '/images/demo-products/wooden-toy-set.jpg', href: '/search?q=kids+shoes', order: 3 },
          { id: 's4', title: 'All Shoes', image: '/images/demo-products/premium-leather-bag.jpg', href: '/search?q=shoes', order: 4 },
        ],
      },
    ];

    render(<ProductCategoriesShowcase groups={customGroups} />);

    expect(screen.queryByText('Hidden Group')).not.toBeInTheDocument();
    expect(screen.queryByText('Hidden Tile')).not.toBeInTheDocument();

    const headings = screen.getAllByRole('heading', { level: 3 }).map(h => h.textContent);
    expect(headings).toEqual(['Fashion trends in Shoes', 'Shoes Under $50']);

    const secondCard = screen.getByTestId('category-showcase-card-second-group');
    const tileTitles = within(secondCard)
      .getAllByRole('link')
      .slice(2) // skip heading link and arrow link
      .map(link => link.textContent);
    expect(tileTitles).toEqual(["Women's", "Men's", "Girl's", "Boy's"]);
  });
});

describe('ProductCategoriesShowcase — homepage placement and accessibility', () => {
  it('places ProductCategoriesShowcase directly below Product pick for you on MarketplaceHome', () => {
    const marketplaceHome = fs.readFileSync(
      path.resolve(__dirname, '../../src/components/marketplace-home/MarketplaceHome.tsx'),
      'utf8',
    );
    const pickIdx = marketplaceHome.indexOf('<ProductPickForYou');
    const showcaseIdx = marketplaceHome.indexOf('<ProductCategoriesShowcase');
    const moreIdx = marketplaceHome.indexOf('<MoreProducts');
    expect(pickIdx).toBeGreaterThan(-1);
    expect(showcaseIdx).toBeGreaterThan(pickIdx);
    expect(moreIdx).toBeGreaterThan(showcaseIdx);

    const b2bHome = fs.readFileSync(
      path.resolve(__dirname, '../../src/components/b2b-home/B2BHome.tsx'),
      'utf8',
    );
    expect(b2bHome).toContain('<ProductCategoriesShowcase');

    const homepageManager = fs.readFileSync(
      path.resolve(__dirname, '../../src/components/storefront/HomepageManager.tsx'),
      'utf8',
    );
    expect(homepageManager).toContain("categoryShowcase: 'Product categories showcase'");
  });

  it('supports keyboard focus navigation across card headings, arrows, and category tiles', async () => {
    const user = userEvent.setup();
    render(<CategoryShowcaseCard group={DEFAULT_SHOWCASE_GROUPS[0]} />);

    const headingLink = screen.getByRole('link', { name: DEFAULT_SHOWCASE_GROUPS[0].heading });
    const arrowLink = screen.getByRole('link', { name: `Explore ${DEFAULT_SHOWCASE_GROUPS[0].heading}` });

    await user.tab();
    expect(document.activeElement).toBe(headingLink);

    await user.tab();
    expect(document.activeElement).toBe(arrowLink);

    await user.tab();
    const firstTileLink = screen.getByTestId(`category-showcase-tile-${DEFAULT_SHOWCASE_GROUPS[0].tiles[0].id}`);
    expect(document.activeElement).toBe(firstTileLink);
  });

  it('has zero WCAG 2.1 A/AA axe violations', async () => {
    await expectNoAxeViolations(<ProductCategoriesShowcase />);
  });
});
