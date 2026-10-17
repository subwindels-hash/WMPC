import { render, screen, within } from '@testing-library/react';
import { Provider } from 'react-redux';
import { describe, expect, it, vi } from 'vitest';
import MarketplaceHeader from '@/components/marketplace-home/MarketplaceHeader';
import type { HomeCategory } from '@/components/marketplace-home/types';
import { store } from '@/store';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('next/image', () => ({
  default: ({ src, alt }: { src: string; alt: string }) => <img src={src} alt={alt} />,
}));

const categories: HomeCategory[] = [
  { id: 1, name: 'Electronics', slug: 'electronics', icon: '📱' },
  { id: 2, name: 'Fashion', slug: 'fashion', icon: '👕' },
];

/** True when `first` comes before `second` in document order. */
function isBefore(first: Element, second: Element) {
  return Boolean(first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING);
}

function renderHeader() {
  return render(
    <Provider store={store}>
      <MarketplaceHeader categories={categories} walletBalance={null} />
    </Provider>,
  );
}

describe('marketplace header layout', () => {
  it('places the desktop search bar between "Deliver to" and the wishlist heart', () => {
    renderHeader();
    const desktop = screen.getByTestId('header-desktop');

    const location = within(desktop).getByRole('button', { name: /^Delivery location:/ });
    const search = within(desktop).getByRole('textbox', { name: 'Search marketplace' });
    const wishlist = within(desktop).getByRole('link', { name: 'Wishlist' });

    expect(isBefore(location, search)).toBe(true);
    expect(isBefore(search, wishlist)).toBe(true);
  });

  it('keeps the same location → search → heart order on mobile', () => {
    renderHeader();
    const mobile = screen.getByTestId('header-mobile');

    const location = within(mobile).getByRole('button', { name: /^Delivery location:/ });
    const search = within(mobile).getByRole('textbox', { name: 'Search marketplace' });
    const wishlist = within(mobile).getByRole('link', { name: 'Wishlist' });

    expect(isBefore(location, search)).toBe(true);
    expect(isBefore(search, wishlist)).toBe(true);
    // The heart stays in the same line/group as the field, not in the top bar.
    expect(wishlist.parentElement?.contains(search)).toBe(true);
  });

  it('keeps the brand logo ahead of the location and the search field', () => {
    renderHeader();
    const desktop = screen.getByTestId('header-desktop');

    const brand = within(desktop).getByRole('link', { name: 'Windels Marketplace Community home' });
    const location = within(desktop).getByRole('button', { name: /^Delivery location:/ });

    expect(isBefore(brand, location)).toBe(true);
  });
});
