import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

vi.mock('next/navigation', () => ({ usePathname: () => '/' }));
vi.mock('@/hooks/useIsAuthenticated', () => ({ useIsAuthenticated: () => false }));
vi.mock('@/components/brand/BrandLogo', () => ({ BrandLockup: () => <span>logo</span> }));
vi.mock('@/lib/api', () => ({
  default: {
    get: vi.fn((url: string) =>
      url === '/products/categories' ? Promise.resolve({ data: { data: [] }, status: 200 }) : Promise.resolve({
        data: {
          data: [
            { id: 11, name: 'Ankara Bag', price: '5000', currency: 'NGN', product_type: 'PHYSICAL', tags: [], flash_sale: null, display_price: null },
            { id: 12, name: 'Gift Card 5K', price: '5000', currency: 'NGN', product_type: 'GIFT', tags: [], flash_sale: null, display_price: null },
          ],
        },
      }),
    ),
  },
}));

import GlobalMenu, { pickPreviewProducts } from '@/components/layout/GlobalMenu';
import type { Product } from '@/types/product.types';

describe('GlobalMenu three-line mega menu', () => {
  it('places the menu button before the logo and opens the mega menu', () => {
    render(<GlobalMenu />);
    const button = screen.getByRole('button', { name: 'Open menu' });
    const logo = screen.getByRole('link', { name: 'Windels Marketplace Community home' });
    expect(button.compareDocumentPosition(logo) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(button.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(button);
    expect(screen.getByRole('button', { name: 'Close menu' }).getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByRole('navigation', { name: 'All marketplace pages' })).toBeTruthy();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('navigation', { name: 'All marketplace pages' })).toBeNull();
  });

  it('pins the mega-menu panel to the hamburger trigger at every breakpoint', async () => {
    render(<GlobalMenu />);
    const button = screen.getByRole('button', { name: 'Open menu' });
    fireEvent.click(button);

    const panel = screen.getByRole('navigation', { name: 'All marketplace pages' });
    expect(button.parentElement).toContainElement(panel);
    expect(panel).toHaveClass('absolute', 'left-0', 'top-full');
    expect(panel).not.toHaveClass('fixed');

    // Let the lazy catalog request settle so React's async update stays inside
    // Testing Library's act boundary.
    fireEvent.click(screen.getByRole('button', { name: 'Show products for Shop all products' }));
    expect(await screen.findByRole('link', { name: 'Ankara Bag' })).toBeTruthy();
  });

  it('no longer renders an "All pages" button beside Join free', () => {
    render(<GlobalMenu />);
    expect(screen.queryByRole('button', { name: /All pages/ })).toBeNull();
    expect(screen.getByRole('link', { name: 'Join free' })).toBeTruthy();
  });

  it('closes the panel from the ✕ button', () => {
    render(<GlobalMenu />);
    fireEvent.click(screen.getByRole('button', { name: 'Open menu' }));
    fireEvent.click(screen.getByRole('button', { name: 'Close menu panel' }));
    expect(screen.queryByRole('navigation', { name: 'All marketplace pages' })).toBeNull();
  });

  it('shows real catalog products under a ▾ dropdown on a menu entry', async () => {
    render(<GlobalMenu />);
    fireEvent.click(screen.getByRole('button', { name: 'Open menu' }));
    fireEvent.click(screen.getByRole('button', { name: 'Show products for Shop all products' }));
    expect(await screen.findByRole('link', { name: 'Ankara Bag' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Ankara Bag' }).getAttribute('href')).toBe('/products/11');
  });

  it('places the Currency and Language dropdowns in the top menu before Help and updates the full site when selected', () => {
    render(
      <div>
        <GlobalMenu />
        <p data-testid="sample-heading">Product pick for you</p>
        <p data-testid="sample-count">Showing 18 of 42 products</p>
        <p data-testid="sample-price">₦15,500</p>
      </div>
    );
    const currencySelect = screen.getByRole('combobox', { name: 'Currency' });
    const languageSelect = screen.getByRole('combobox', { name: 'Language' });
    const helpLink = screen.getByRole('link', { name: 'Help' });
    expect(currencySelect.compareDocumentPosition(helpLink) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(languageSelect.compareDocumentPosition(helpLink) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const ngnOption = Array.from((currencySelect as HTMLSelectElement).options).find((opt) => opt.value === 'NGN');
    expect(ngnOption?.textContent).toBe('₦ NGN');
    fireEvent.change(currencySelect, { target: { value: 'USD' } });
    expect((currencySelect as HTMLSelectElement).value).toBe('USD');
    expect(screen.getByTestId('sample-price').textContent).toBe('$10');
    fireEvent.change(languageSelect, { target: { value: 'fr' } });
    expect((languageSelect as HTMLSelectElement).value).toBe('fr');
    expect(window.localStorage.getItem('wmpc:lang')).toBe('fr');
    expect(window.localStorage.getItem('wmpc_display_language')).toBe('fr');
    expect(document.documentElement.lang).toBe('fr');
    expect(helpLink.textContent).toBe('Aide');
    expect(screen.getByTestId('sample-heading').textContent).toBe('Sélection de produits pour vous');
    expect(screen.getByTestId('sample-count').textContent).toBe('Affichage de 18 sur 42 produits');
    fireEvent.change(languageSelect, { target: { value: 'ha' } });
    expect(helpLink.textContent).toBe('Taimako');
    expect(screen.getByTestId('sample-heading').textContent).toBe('Zaɓaɓɓun kayayyaki don ku');
    expect(screen.getByTestId('sample-count').textContent).toBe('Ana nuna 18 daga 42 kayayyaki');
    fireEvent.change(languageSelect, { target: { value: 'en' } });
    expect(helpLink.textContent).toBe('Help');
    expect(screen.getByTestId('sample-heading').textContent).toBe('Product pick for you');
    expect(screen.getByTestId('sample-count').textContent).toBe('Showing 18 of 42 products');
  });
});

describe('pickPreviewProducts', () => {
  const base = { price: '1000', currency: 'NGN', tags: [] as string[], flash_sale: null, display_price: null } as Partial<Product>;
  const products = [
    { ...base, id: 1, name: 'Plain', product_type: 'PHYSICAL' },
    { ...base, id: 2, name: 'Sale', product_type: 'PHYSICAL', display_price: 500 },
    { ...base, id: 3, name: 'Gift Voucher', product_type: 'GIFT' },
  ] as Product[];

  it('narrows deals to discounted products and gift cards to gift items', () => {
    expect(pickPreviewProducts('/deals', products).map(p => p.id)).toEqual([2]);
    expect(pickPreviewProducts('/gift-cards', products).map(p => p.id)).toEqual([3]);
  });

  it('falls back to the general catalog for other entries', () => {
    expect(pickPreviewProducts('/products', products)).toHaveLength(3);
  });
});
