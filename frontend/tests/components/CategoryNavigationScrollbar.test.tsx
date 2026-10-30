import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { MobileCategoryScroller } from '@/components/marketplace-home/MobileMarketplaceNav';

describe('homepage category navigation', () => {
  it('keeps category links and icons in a scrollable rail without visible scrollbar controls', () => {
    render(<MobileCategoryScroller categories={[
      { id: 1, name: 'Electronics', slug: 'electronics', icon: '📱' },
      { id: 2, name: 'Fashion', slug: 'fashion', icon: '👕' },
    ]} />);
    const navigation = screen.getByRole('navigation', { name: 'Mobile categories' });
    const rail = navigation.firstElementChild as HTMLElement;
    expect(rail).toHaveClass('category-navigation-rail', 'overflow-x-auto', 'snap-x');
    expect(within(navigation).getByRole('link', { name: /Electronics/ })).toHaveAttribute('href', '/products?categoryId=1');
    expect(within(navigation).getByText('📱')).toBeInTheDocument();
    expect(within(navigation).getByRole('link', { name: /Fashion/ })).toBeInTheDocument();
    expect(within(navigation).queryByRole('button')).not.toBeInTheDocument();
  });
});
