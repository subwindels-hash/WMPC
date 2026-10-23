import fs from 'node:fs';
import path from 'node:path';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { configureStore } from '@reduxjs/toolkit';
import { Provider } from 'react-redux';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ProductDetailPage from '@/components/products/ProductDetailPage.client';
import AnnouncementBar from '@/components/layout/AnnouncementBar';
import { productReducer, reviewReducer } from '@/store/session3Slices';
import cartReducer from '@/store/cartSlice';
import type { Product } from '@/types/product.types';

// The product page follows the familiar marketplace detail layout: a gallery
// rail, the listing detail column (title, ratings, price, "About this item",
// product details) and a buy box. These tests pin that structure and the
// affordances the reference layout adds (thumbnail rail, full-size view).

const mocks = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), push: vi.fn(), replace: vi.fn() }));
vi.mock('@/lib/api', () => ({ default: mocks, getAccessToken: () => null }));
vi.mock('next/navigation', () => ({ useParams: () => ({ id: '9' }), useRouter: () => ({ push: mocks.push, replace: mocks.replace }) }));
vi.mock('react-hot-toast', () => ({ default: { success: vi.fn(), error: vi.fn() } }));
vi.mock('@/components/wishlist/WishlistButton', () => ({ default: () => <button type="button">🤍 Add to wishlist</button> }));
vi.mock('@/components/showLove/ShowLoveButton', () => ({ default: () => null }));
vi.mock('@/components/applause/ApplauseButton', () => ({ default: () => null }));
vi.mock('@/components/storefront/Recommendations', () => ({ default: () => null }));
vi.mock('@/components/recommendations/AdvancedRecommendations', () => ({ default: () => null }));
vi.mock('@/components/products/DiscoveryRail', () => ({ default: () => null }));
vi.mock('@/components/storefront/LocationIndicator', () => ({ default: () => null }));

const product: Product = {
  id: 9,
  vendor_id: 7,
  category_id: 2,
  name: 'Organic Cotton Percale Sheet Set',
  slug: 'organic-cotton-percale-sheet-set',
  description: 'Crisp percale weave that stays cool all night.\nDeep 40cm pockets fit thick mattresses.\nOEKO-TEX Standard 100 tested.',
  price: '48000',
  display_price: 38400,
  currency: 'NGN',
  stock: 3,
  status: 'ACTIVE',
  images: { images: ['/images/demo-products/ankara-print-dress.jpg', '/images/demo-products/fresh-vegetable-basket.png', '/images/demo-products/jbl-charge-5.png'] },
  tags: ['bedding', 'organic'],
  average_rating: '4.6',
  rating_count: 214,
  sales_count: 1820,
  variant_options: { colors: ['Sage', 'Ivory'], sizes: ['Queen'], weights: [] },
  product_type: 'HOME_TEXTILE',
  category: { id: 2, name: 'Home & Kitchen', slug: 'home-kitchen' },
  vendor: { id: 7, vendor_profile: { business_name: 'Abuja Home Essentials', is_verified: true } },
  created_at: '2026-09-01T00:00:00.000Z',
};

function mount(overrides: Partial<Product> = {}) {
  mocks.get.mockImplementation((url: string) => Promise.resolve({
    data: {
      data: url === '/products/categories'
        ? [{ id: 2, name: 'Home & Kitchen', slug: 'home-kitchen', children: [] }]
        : url.startsWith('/reviews/') ? [] : { ...product, ...overrides },
    },
  }));
  const store = configureStore({ reducer: { products: productReducer, reviews: reviewReducer, cart: cartReducer } });
  const view = render(<Provider store={store}><ProductDetailPage /></Provider>);
  return { ...view, store };
}

beforeEach(() => {
  mocks.get.mockReset();
  mocks.post.mockReset();
  mocks.push.mockReset();
  mocks.replace.mockReset();
  mocks.post.mockResolvedValue({ data: {} });
  window.history.replaceState(null, '', '/products/9');
});

describe('marketplace-style product detail layout', () => {
  it('renders the gallery rail, the detail column and a buy box around one product', async () => {
    const { container } = mount();
    expect(await screen.findByRole('heading', { level: 1, name: product.name })).toBeInTheDocument();

    // Gallery: one thumbnail per photo, pressable and labelled.
    expect(screen.getByRole('button', { name: `View image 2 of ${product.name}` })).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(screen.getByRole('button', { name: `View image 2 of ${product.name}` }));
    expect(screen.getByRole('button', { name: `View image 2 of ${product.name}` })).toHaveAttribute('aria-pressed', 'true');

    // Detail column: vendor store link, ratings, price with the list price, bullets and details.
    expect(screen.getByRole('link', { name: `Visit the Abuja Home Essentials store` })).toHaveAttribute('href', '/stores/7');
    expect(screen.getByRole('link', { name: '4.6 out of 5' })).toHaveAttribute('href', '#reviews');
    expect(screen.getByRole('link', { name: '(214 ratings)' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'About this item' })).toBeInTheDocument();
    expect(screen.getByText('Deep 40cm pockets fit thick mattresses.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Product details' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Product description' })).toBeInTheDocument();

    // Buy box: quantity + the purchase pair, shipping facts and the sold-by link.
    expect(screen.getByLabelText('Quantity')).toHaveValue(1);
    expect(screen.getByRole('button', { name: 'Add to cart' })).toBeEnabled();
    expect(screen.getByRole('button', { name: /^Buy now · / })).toBeEnabled();
    expect(screen.getByText('Ships from')).toBeInTheDocument();
    expect(screen.getByText('Sold by')).toBeInTheDocument();
    expect(screen.getByText('Verified supplier')).toBeInTheDocument();

    // The page keeps a single h1 and no duplicated product price blocks.
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(container.querySelectorAll('aside')).toHaveLength(1);
  });

  it('shows the discount against the list price and flags low stock', async () => {
    mount();
    await screen.findByRole('heading', { level: 1, name: product.name });
    expect(screen.getByText('-20%')).toBeInTheDocument();
    expect(screen.getByText(/List Price:/)).toBeInTheDocument();
    expect(screen.getByText('Only 3 left in stock — order soon.')).toBeInTheDocument();
    expect(screen.getByText('Only 3 left in stock')).toBeInTheDocument();
    expect(screen.getByText(/You save/)).toBeInTheDocument();
  });

  it('opens the full-size view and dismisses it with Escape', async () => {
    mount();
    await screen.findByRole('heading', { level: 1, name: product.name });
    fireEvent.click(screen.getByRole('button', { name: 'Click to see full view' }));
    expect(screen.getByRole('dialog', { name: 'Full-size product image' })).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Full-size product image' })).not.toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: 'Click to see full view' }));
    fireEvent.click(screen.getByRole('button', { name: '✕ Close' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Full-size product image' })).not.toBeInTheDocument());
  });

  it('does not invent an "About this item" list when the vendor wrote no description', async () => {
    mount({ description: null });
    await screen.findByRole('heading', { level: 1, name: product.name });
    expect(screen.queryByRole('heading', { name: 'About this item' })).not.toBeInTheDocument();
    expect(screen.getByText('Contact the seller for more information about this product.')).toBeInTheDocument();
  });

  it('keeps the buy box out of stock, not purchasable, when stock is zero', async () => {
    mount({ stock: 0 });
    await screen.findByRole('heading', { level: 1, name: product.name });
    expect(screen.getByRole('button', { name: 'Out of stock' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Increase quantity' })).toBeDisabled();
    expect(screen.getByText('Currently unavailable')).toBeInTheDocument();
  });

  it.each([
    [1440, 900],
    [1024, 768],
    [768, 1024],
    [390, 844],
    [375, 667],
  ])('renders a viewport-fitted lightbox above the announcement bar with an accessible close button at %ix%i', async (width, height) => {
    const rawCss = fs.readFileSync(path.resolve(__dirname, '../../src/app/globals.css'), 'utf8');
    const lightboxCss = rawCss.slice(rawCss.indexOf('.product-image-lightbox {'));
    const styleEl = document.createElement('style');
    styleEl.textContent = lightboxCss;
    document.head.appendChild(styleEl);

    Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: width });
    Object.defineProperty(window, 'innerHeight', { configurable: true, writable: true, value: height });
    window.dispatchEvent(new Event('resize'));

    mocks.get.mockImplementation((url: string) => Promise.resolve({
      data: {
        data: url === '/products/categories'
          ? [{ id: 2, name: 'Home & Kitchen', slug: 'home-kitchen', children: [] }]
          : url.startsWith('/reviews/') ? [] : { ...product },
      },
    }));
    const store = configureStore({ reducer: { products: productReducer, reviews: reviewReducer, cart: cartReducer } });
    const { unmount } = render(
      <Provider store={store}>
        <AnnouncementBar />
        <ProductDetailPage />
      </Provider>,
    );

    try {
      await screen.findByRole('heading', { level: 1, name: product.name });

      // Announcement bar remains present and interactive before, during, and after opening the lightbox.
      const announcement = screen.getByRole('region', { name: 'Site announcements' });
      expect(announcement).toBeInTheDocument();
      expect(announcement.className).toContain('z-[100]');

      fireEvent.click(screen.getByRole('button', { name: 'Click to see full view' }));

      const dialog = screen.getByRole('dialog', { name: 'Full-size product image' });
      expect(dialog).toHaveClass('product-image-lightbox');
      // Portaled to document.body so it escapes the lg:sticky gallery stacking context.
      expect(dialog.parentElement).toBe(document.body);
      expect(dialog.closest('.lg\\:sticky')).toBeNull();
      expect(document.body.style.overflow).toBe('hidden');

      const dialogStyles = window.getComputedStyle(dialog);
      expect(dialogStyles.position).toBe('fixed');
      expect(Number(dialogStyles.zIndex)).toBe(10000);
      expect(Number(dialogStyles.zIndex)).toBeGreaterThan(100);
      expect(dialogStyles.boxSizing).toBe('border-box');
      expect(dialogStyles.overflow).toBe('hidden');

      // Close button is positioned independently of the image element and stacks above modal + announcement bar.
      const closeBtn = within(dialog).getByRole('button', { name: '✕ Close' });
      const img = within(dialog).getByRole('img', { name: product.name });
      expect(closeBtn).toHaveClass('product-image-lightbox__close');
      expect(closeBtn.contains(img)).toBe(false);
      expect(img.parentElement).toBe(dialog);

      const closeStyles = window.getComputedStyle(closeBtn);
      expect(closeStyles.position).toBe('fixed');
      expect(Number(closeStyles.zIndex)).toBe(10001);
      expect(Number(closeStyles.zIndex)).toBeGreaterThan(Number(dialogStyles.zIndex));
      expect(closeStyles.width).toBe('44px');
      expect(closeStyles.height).toBe('44px');
      expect(closeStyles.borderRadius).toBe('50%');

      // Image uses responsive natural sizing with object-fit: contain (never inline fill 100%/100%).
      const imgStyles = window.getComputedStyle(img);
      expect(img.getAttribute('style')).toBeNull();
      expect(imgStyles.width).toBe('auto');
      expect(imgStyles.height).toBe('auto');
      expect(imgStyles.objectFit).toBe('contain');
      expect(lightboxCss).toContain('max-width: min(90vw, calc(100vw - 48px), 1000px)');
      expect(lightboxCss).toContain('max-height: calc(100dvh - 120px');

      // Close via close button restores scroll; Escape and backdrop also dismiss cleanly.
      fireEvent.click(closeBtn);
      await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Full-size product image' })).not.toBeInTheDocument());
      expect(document.body.style.overflow).toBe('');

      fireEvent.click(screen.getByRole('button', { name: 'Click to see full view' }));
      fireEvent.click(screen.getByRole('button', { name: 'Dismiss full-size product image' }));
      await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Full-size product image' })).not.toBeInTheDocument());
      expect(document.body.style.overflow).toBe('');

      // Underlying product details and announcement bar controls remain untouched.
      expect(screen.getByRole('heading', { level: 1, name: product.name })).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Pause announcements' }));
      expect(screen.getByRole('button', { name: 'Resume announcements' })).toBeInTheDocument();
    } finally {
      unmount();
      styleEl.remove();
    }
  });
});
