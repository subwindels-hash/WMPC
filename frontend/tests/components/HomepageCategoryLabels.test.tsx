import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { MobileCategoryScroller } from '@/components/marketplace-home/MobileMarketplaceNav';
import { PopularCategories } from '@/components/marketplace-home/TrustAndCategories';
import { CategorySidebar } from '@/components/marketplace-home/MarketplaceHero';
import SharedCategorySidebar from '@/components/marketplace/CategorySidebar';
import { CategoryShowcaseTile } from '@/components/marketplace-home/ProductCategoriesShowcase';

const categories = [
  { id: 7, name: 'Watches & Jewellery', slug: 'watches-jewellery', icon: '⌚' },
  { id: -1, name: 'Beauty & Personal Care', slug: 'beauty', icon: '💄' },
];

describe('homepage category presentation', () => {
  it('shortens mobile and desktop labels while preserving full names, icons and destinations', () => {
    render(<><MobileCategoryScroller categories={categories} /><PopularCategories categories={categories} /><CategorySidebar categories={categories} /></>);
    const mobile = screen.getByRole('navigation', { name: 'Mobile categories' });
    const watch = within(mobile).getByRole('link', { name: /Watches/ });
    expect(watch).toHaveAttribute('href', '/products?categoryId=7');
    expect(watch).toHaveAttribute('title', 'Watches & Jewellery');
    expect(within(watch).getByText('⌚')).toBeInTheDocument();
    expect(within(mobile).getByRole('link', { name: /Beauty/ })).toHaveAttribute('href', '/search?q=Beauty%20%26%20Personal%20Care');
    // The scroller, the popular-category tiles and the sidebar's phone label
    // all shorten. The sidebar additionally carries the full name for md+ in a
    // `hidden md:inline` span, so both exist in the DOM but only one is
    // displayed at a time.
    expect(screen.getAllByText('Watches')).toHaveLength(3);
    const sidebar = screen.getByRole('navigation', { name: 'Shop by category' });
    const short = within(sidebar).getByText('Watches');
    const full = within(sidebar).getByText('Watches & Jewellery');
    expect(short).toHaveClass('md:hidden');
    expect(full).toHaveClass('hidden', 'md:inline');
    // The pointer tooltip always carries the full catalog name.
    expect(within(sidebar).getByRole('link', { name: /Watches/ })).toHaveAttribute('title', 'Watches & Jewellery');
    expect(categories[0].name).toBe('Watches & Jewellery');
  });

  it('keeps shared category navigation full outside the homepage', () => {
    const { rerender } = render(<SharedCategorySidebar categories={categories} />);
    expect(screen.getByText('Watches & Jewellery')).toBeInTheDocument();
    rerender(<SharedCategorySidebar categories={categories} shortLabels />);
    expect(screen.getByText('Watches')).toBeInTheDocument();
  });

  it('shortens known image-card labels without changing the image alt or target', () => {
    render(<CategoryShowcaseTile tile={{ id: 'kitchen', title: 'Kitchen & Dining', image: '/test.png', href: '/search?q=kitchen' }} groupHeading="Home" />);
    const link = screen.getByTestId('category-showcase-tile-kitchen');
    expect(link).toHaveAttribute('href', '/search?q=kitchen');
    expect(within(link).getByText('Kitchen')).toBeInTheDocument();
    expect(within(link).getByAltText('Kitchen & Dining in Home')).toBeInTheDocument();
  });
});
