import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import CategorySidebar from '@/components/marketplace-home/CategorySidebar';
import MarketplaceHero from '@/components/marketplace-home/MarketplaceHero';
import type { HomeCategory } from '@/components/marketplace-home/types';
import { analyze } from '../a11y/harness';

const categories: HomeCategory[] = [
  {
    id: 12, name: 'Electronics', slug: 'electronics', icon: '📱',
    children: [
      { id: 120, name: 'Cameras', slug: 'cameras', icon: '📷' },
      { id: 121, name: 'Televisions', slug: 'televisions', icon: '📺' },
    ],
  },
  { id: 13, name: 'Home & Living', slug: 'home-living', icon: '🛋️', children: [] },
];

describe('homepage Shop by Category sidebar', () => {
  it('renders catalog names and icons, with separate category links and subcategory controls', () => {
    render(<CategorySidebar categories={categories} />);
    const nav = screen.getByRole('navigation', { name: 'Shop by category' });
    expect(within(nav).getByRole('heading', { name: 'Shop by Category' })).toBeVisible();
    const category = within(nav).getByRole('link', { name: /Electronics/ });
    expect(category).toHaveAttribute('href', '/products?categoryId=12');
    // Line icon, not an emoji glyph: emoji render inconsistently across fonts.
    const glyph = category.querySelector('svg');
    expect(glyph).not.toBeNull();
    expect(glyph).toHaveAttribute('viewBox', '0 0 24 24');
    expect(glyph).toHaveAttribute('aria-hidden', 'true');
    expect(category.textContent).toBe('Electronics');
    expect(within(nav).getByRole('link', { name: 'View All Categories' })).toHaveAttribute('href', '/categories');
    expect(within(nav).getByRole('link', { name: /Home/ })).toHaveAttribute('href', '/products?categoryId=13');
    expect(within(nav).queryByRole('button', { name: /subcategories for Home/ })).not.toBeInTheDocument();
  });

  it('expands and collapses real children without navigating, one department at a time', () => {
    const other = { id: 14, name: 'Fashion', slug: 'fashion', children: [{ id: 140, name: 'Shirts', slug: 'shirts' }] };
    render(<CategorySidebar categories={[...categories, other]} />);
    const toggle = screen.getByRole('button', { name: 'Show subcategories for Electronics' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    const children = screen.getByRole('list', { name: 'Electronics subcategories' });
    expect(toggle).toHaveAttribute('aria-controls', children.id);
    expect(within(children).getByRole('link', { name: /Cameras/ })).toHaveAttribute('href', '/products?categoryId=120');
    expect(within(children).getByRole('link', { name: 'All Electronics' })).toHaveAttribute('href', '/products?categoryId=12');
    fireEvent.click(screen.getByRole('button', { name: 'Show subcategories for Fashion' }));
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('list', { name: 'Electronics subcategories' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Shirts/ })).toHaveAttribute('href', '/products?categoryId=140');
    fireEvent.click(screen.getByRole('button', { name: 'Hide subcategories for Fashion' }));
    expect(screen.queryByRole('list', { name: 'Fashion subcategories' })).not.toBeInTheDocument();
  });

  it('supports Escape and returns focus to the department chevron', () => {
    render(<CategorySidebar categories={categories} />);
    const toggle = screen.getByRole('button', { name: 'Show subcategories for Electronics' });
    fireEvent.click(toggle);
    screen.getByRole('link', { name: /Cameras/ }).focus();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(toggle).toHaveFocus();
  });

  it('shows loading, empty and retry states without demo departments', () => {
    const onRetry = vi.fn();
    const { rerender } = render(<CategorySidebar categories={[]} loading />);
    expect(screen.getByRole('status', { name: 'Loading categories' })).toBeVisible();
    expect(screen.queryByText('Phones & Tablets')).not.toBeInTheDocument();
    rerender(<CategorySidebar categories={[]} />);
    expect(screen.getByText('No categories have been published yet.')).toBeVisible();
    rerender(<CategorySidebar categories={[]} unavailable onRetry={onRetry} />);
    expect(screen.getByText('Categories are temporarily unavailable.')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(onRetry).toHaveBeenCalledOnce();
    expect(screen.getByRole('link', { name: 'View All Categories' })).toHaveAttribute('href', '/categories');
  });

  it('mounts one sidebar beside the existing slider at every width and retains both sponsored banners', () => {
    render(<MarketplaceHero categories={categories} streams={[]} vendors={[]} />);
    expect(screen.getAllByTestId('homepage-category-sidebar')).toHaveLength(1);
    expect(screen.queryByTestId('homepage-mobile-categories')).not.toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Marketplace promotions' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Previous promotion' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Next promotion' })).toBeVisible();
    expect(screen.getAllByRole('button', { name: /Show promotion/ })).toHaveLength(3);
    const ads = screen.getByRole('complementary', { name: 'Advertisements' });
    expect(within(ads).getAllByRole('link')).toHaveLength(2);
    const row = screen.getByTestId('homepage-hero-row');
    // A two-column row from the smallest width up — never a stacked variant.
    // The track is an INLINE style so a stale cached stylesheet cannot drop
    // the columns and silently stack the catalog above the slider.
    expect(row).toHaveStyle({
      display: 'grid',
      gridTemplateColumns: 'clamp(112px, 23%, 320px) minmax(0, 1fr)',
    });
    expect(row).toHaveClass('items-stretch');
    // No breakpoint may collapse the row back to a single column.
    expect(row.className).not.toMatch(/grid-cols-/);
    const sidebar = screen.getByTestId('homepage-category-sidebar');
    expect(sidebar).toHaveClass('absolute', 'inset-0', 'flex');
    expect(sidebar.className).not.toMatch(/(^|\s)(hidden|md:hidden)(\s|$)/);
    // The sidebar column is a plain, always-rendered grid cell.
    expect(sidebar.parentElement).toHaveClass('relative');
    expect(sidebar.parentElement?.className).not.toMatch(/(^|\s)hidden(\s|$)/);
  });

  it('has no WCAG A/AA violations while expanded', async () => {
    const { container } = render(<CategorySidebar categories={categories} />);
    fireEvent.click(screen.getByRole('button', { name: 'Show subcategories for Electronics' }));
    expect(await analyze(container)).toEqual([]);
  });
});
