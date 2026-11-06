import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { CategorySidebar } from '@/components/marketplace-home/MarketplaceHero';

const categories = [
  {
    id: 7,
    name: 'Electronics',
    slug: 'electronics',
    icon: '📱',
    children: [
      { id: 71, name: 'Phones & Tablets', slug: 'phones-tablets' },
      { id: 72, name: 'Audio', slug: 'audio' },
    ],
  },
  { id: 8, name: 'Fashion', slug: 'fashion', icon: '👕', children: [] },
  // Demo placeholder (negative id) must never reach the live sidebar.
  { id: -1, name: 'Automotive', slug: 'automotive', icon: '🚙' },
];

describe('Shop by Category sidebar', () => {
  it('renders a labelled panel with the heading, real categories and a View All link', () => {
    render(<CategorySidebar categories={categories} />);
    const panel = screen.getByRole('complementary', { name: 'Shop by category' });
    expect(within(panel).getByRole('heading', { name: 'Shop by Category' })).toBeInTheDocument();
    expect(within(panel).getByRole('link', { name: /Electronics/ })).toHaveAttribute('href', '/products?categoryId=7');
    expect(within(panel).getByText('📱')).toBeInTheDocument();
    expect(within(panel).getByRole('link', { name: /Fashion/ })).toHaveAttribute('href', '/products?categoryId=8');
    expect(within(panel).getByRole('link', { name: 'View All Categories' })).toHaveAttribute('href', '/categories');
  });

  it('never shows demo placeholder categories', () => {
    render(<CategorySidebar categories={categories} />);
    expect(screen.queryByText('Automotive')).not.toBeInTheDocument();
  });

  it('reveals subcategories from the chevron without navigating away', async () => {
    const user = userEvent.setup();
    render(<CategorySidebar categories={categories} />);
    const chevron = screen.getByRole('button', { name: 'Show subcategories of Electronics' });
    expect(chevron).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('link', { name: 'Audio' })).not.toBeInTheDocument();

    await user.click(chevron);
    expect(chevron).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('link', { name: 'Audio' })).toHaveAttribute('href', '/products?categoryId=72');
    expect(screen.getByRole('link', { name: 'Phones & Tablets' })).toHaveAttribute('href', '/products?categoryId=71');
    expect(screen.getByRole('link', { name: 'All Electronics' })).toHaveAttribute('href', '/products?categoryId=7');

    fireEvent.click(screen.getByRole('button', { name: 'Hide subcategories of Electronics' }));
    expect(screen.queryByRole('link', { name: 'Audio' })).not.toBeInTheDocument();
  });

  it('offers a browse link for a category without subcategories', async () => {
    const user = userEvent.setup();
    render(<CategorySidebar categories={categories} />);
    await user.click(screen.getByRole('button', { name: 'Show subcategories of Fashion' }));
    expect(screen.getByRole('link', { name: 'Browse Fashion' })).toHaveAttribute('href', '/products?categoryId=8');
  });

  it('shows a loading status instead of an empty list while categories load', () => {
    render(<CategorySidebar categories={[]} loading />);
    expect(screen.getByRole('status')).toHaveTextContent('Loading categories');
    expect(screen.getByRole('link', { name: 'View All Categories' })).toBeInTheDocument();
  });
});
