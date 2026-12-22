import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { configureStore } from '@reduxjs/toolkit';
import { Provider } from 'react-redux';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ProductDetailPage from '@/components/products/ProductDetailPage.client';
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
    // user-event (not fireEvent): it awaits React's act flush, so the pressed
    // state is committed before the next line even under full-suite load.
    // fireEvent.click only dispatched the event synchronously, and the state
    // update sometimes had not flushed within the waitFor window on saturated
    // CI runners, flaking this assertion. waitFor stays as a backstop.
    await userEvent.setup().click(screen.getByRole('button', { name: `View image 2 of ${product.name}` }));
    await waitFor(
      () => expect(screen.getByRole('button', { name: `View image 2 of ${product.name}` })).toHaveAttribute('aria-pressed', 'true'),
      { timeout: 4000 },
    );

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
    // No shipping-origin record exists for a product, so the page makes no "Ships from" claim.
    expect(screen.queryByText('Ships from')).not.toBeInTheDocument();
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
    // The viewer uses the shared useEscapeToClose hook, which listens on the
    // document — as a real keypress reaches it before the window.
    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Full-size product image' })).not.toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: 'Click to see full view' }));
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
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
});
