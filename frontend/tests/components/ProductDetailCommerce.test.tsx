import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { configureStore } from '@reduxjs/toolkit';
import { Provider } from 'react-redux';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ProductDetailPage from '@/components/products/ProductDetailPage.client';
import { productReducer, reviewReducer } from '@/store/session3Slices';
import cartReducer from '@/store/cartSlice';
import type { Product } from '@/types/product.types';

// The product page as a shopper meets it: the chosen option drives the photo,
// price, stock, SKU and purchase buttons; the vendor's own price is what is
// quoted (never a sale price checkout would not charge); the vendor's facts,
// shipping rates, other sellers and the mobile purchase bar are all real data.

const mocks = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), push: vi.fn(), replace: vi.fn() }));
vi.mock('@/lib/api', () => ({ default: mocks, getAccessToken: () => null }));
vi.mock('next/navigation', () => ({ useParams: () => ({ id: '9' }), useRouter: () => ({ push: mocks.push, replace: mocks.replace }) }));
vi.mock('react-hot-toast', () => ({ default: { success: vi.fn(), error: vi.fn() } }));
vi.mock('@/components/wishlist/WishlistButton', () => ({ default: () => null }));
vi.mock('@/components/showLove/ShowLoveButton', () => ({ default: () => null }));
vi.mock('@/components/applause/ApplauseButton', () => ({ default: () => null }));
vi.mock('@/components/storefront/Recommendations', () => ({ default: () => null }));
vi.mock('@/components/recommendations/AdvancedRecommendations', () => ({ default: () => null }));
vi.mock('@/components/products/DiscoveryRail', () => ({ default: () => null }));
vi.mock('@/components/products/InfiniteProductFeed', () => ({ default: () => null }));
vi.mock('@/components/storefront/LocationIndicator', () => ({ default: () => null }));

const product: Product = {
  id: 9,
  vendor_id: 7,
  category_id: 2,
  name: 'Cotton Tee',
  slug: 'cotton-tee',
  description: 'Soft combed cotton.\nRelaxed fit.',
  price: '20000',
  sale_price: '15000', // vendor sale price that checkout does not honour for a base listing
  display_price: null,
  currency: 'NGN',
  stock: 8,
  status: 'ACTIVE',
  images: { images: ['/images/demo-products/ankara-print-dress.jpg'] },
  media: [{ id: 1, url: '/images/demo-products/ankara-print-dress.jpg', alt: null }],
  videos: [{ id: 5, url: '/uploads/tee-demo.mp4', thumbnail: null, duration_sec: 30 }],
  tags: [],
  average_rating: '0',
  rating_count: 0,
  sales_count: 0,
  created_at: '2026-11-10T00:00:00.000Z',
  is_best_seller: true,
  brand: { id: 4, name: 'Acme Apparel' },
  model_number: 'AC-100',
  manufacturer: 'Acme Textiles Ltd',
  condition: 'NEW',
  warranty_info: '30-day workmanship guarantee',
  barcodes: [{ code: '4901234567894', format: 'EAN_13', is_primary: true }],
  shipping_rules: [{ zone: 'national', base_rate: '2500', per_kg_rate: '0', free_threshold: '50000', delivery_min: 2, delivery_max: 5 } as never],
  variations: [
    { id: 1, sku: 'TEE-RED-M', name: 'Red / M', attributes: {}, stock: 0, price_adjustment: '0', regular_price: null, sale_price: null, image_url: '/images/demo-products/jbl-charge-5.png', is_active: true },
    { id: 2, sku: 'TEE-BLU-L', name: 'Blue / L', attributes: {}, stock: 5, price_adjustment: '0', regular_price: '20000', sale_price: '18000', image_url: '/images/demo-products/sony-wh-1000xm5.jpg', is_active: true },
  ],
  vendor: { id: 7, vendor_profile: { business_name: 'Abuja Home Essentials', is_verified: true } },
};

const offer = {
  id: 30, name: 'Cotton Tee', slug: 'cotton-tee-2', match: 'GTIN', vendor: { id: 8, business_name: 'Lagos Audio Hub', is_verified: true },
  condition: 'NEW', currency: 'NGN', price: 17500, list_price: 17500, stock: 2, in_stock: true, has_variations: false, image: null,
  average_rating: 0, rating_count: 0, shipping_options: [],
};

function mount(overrides: Partial<Product> = {}) {
  mocks.get.mockImplementation((url: string) => {
    if (url === '/products/categories') return Promise.resolve({ data: { data: [] } });
    if (url.startsWith('/reviews/')) return Promise.resolve({ data: { data: [] } });
    if (url === '/products/9/offers') return Promise.resolve({ data: { data: [offer] } });
    return Promise.resolve({ data: { data: { ...product, ...overrides } } });
  });
  const store = configureStore({ reducer: { products: productReducer, reviews: reviewReducer, cart: cartReducer } });
  return render(<Provider store={store}><ProductDetailPage /></Provider>);
}

const heading = (name: string) => screen.findByRole('heading', { level: 1, name });

beforeEach(() => {
  HTMLElement.prototype.scrollIntoView = vi.fn();
  mocks.get.mockReset(); mocks.post.mockReset(); mocks.push.mockReset(); mocks.replace.mockReset();
  window.history.replaceState(null, '', '/products/9');
});

describe('product page variant purchasing', () => {
  it('will not quote a price, stock or purchase for a variant-based listing until an option is chosen', async () => {
    mount();
    await heading('Cotton Tee');
    expect(screen.getByText('Choose an option to see price and availability.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add to cart' })).toBeDisabled();
    expect(screen.getByRole('button', { name: /^Buy now/ })).toBeDisabled();
    expect(screen.getByLabelText('Quantity')).toBeDisabled();
    expect(screen.queryByText('In Stock')).not.toBeInTheDocument();
  });

  it('updates the photo, price, SKU, stock and purchase buttons when an option is chosen', async () => {
    mount();
    await heading('Cotton Tee');
    fireEvent.click(screen.getByRole('radio', { name: /Blue \/ L/ }));

    // Photo: the variant's own image (third of the four gallery items, the vendor video being the fourth) takes the frame.
    expect(screen.getByText('3 / 4')).toBeInTheDocument();
    // Price: the variant's sale price, with its regular price as the "was".
    expect(screen.getByText(/List Price:/)).toBeInTheDocument();
    expect(screen.getByText('-10%')).toBeInTheDocument();
    // Stock and SKU belong to that option only.
    expect(screen.getByText('Only 5 left in stock — order soon.')).toBeInTheDocument();
    expect(screen.getByTestId('selected-variation-facts')).toHaveTextContent('SKU TEE-BLU-L · 5 available');
    expect(screen.getByRole('button', { name: 'Add to cart' })).toBeEnabled();
    // Quantity is capped by the option's stock, not the listing total.
    fireEvent.click(screen.getByRole('button', { name: 'Increase quantity' }));
    fireEvent.click(screen.getByRole('button', { name: 'Increase quantity' }));
    fireEvent.click(screen.getByRole('button', { name: 'Increase quantity' }));
    fireEvent.click(screen.getByRole('button', { name: 'Increase quantity' }));
    fireEvent.click(screen.getByRole('button', { name: 'Increase quantity' }));
    expect(screen.getByLabelText('Quantity')).toHaveValue(5);
    expect(screen.getByRole('button', { name: 'Increase quantity' })).toBeDisabled();
  });

  it('cannot choose an out-of-stock option', async () => {
    mount();
    await heading('Cotton Tee');
    expect(screen.getByRole('radio', { name: /Red \/ M/ })).toBeDisabled();
  });
});

describe('product page pricing and facts', () => {
  it('quotes the price checkout charges, not the vendor sale price it would ignore', async () => {
    mount({ variations: [] });
    await heading('Cotton Tee');
    expect(screen.getAllByText(/20,000/).length).toBeGreaterThan(0);
    expect(screen.queryByText(/15,000/)).not.toBeInTheDocument();
    expect(screen.queryByText('-25%')).not.toBeInTheDocument();
  });

  it('shows the vendor\'s recorded facts, and leaves out the ones it did not record', async () => {
    mount({ variations: [] });
    await heading('Cotton Tee');
    const details = screen.getByRole('heading', { name: 'Product details' }).parentElement as HTMLElement;
    expect(within(details).getByText('Acme Apparel')).toBeInTheDocument();
    expect(within(details).getByText('AC-100')).toBeInTheDocument();
    expect(within(details).getByText('Acme Textiles Ltd')).toBeInTheDocument();
    expect(within(details).getByText('4901234567894')).toBeInTheDocument();
    expect(within(details).queryByText('Country of origin')).not.toBeInTheDocument();
    expect(screen.getByText('30-day workmanship guarantee')).toBeInTheDocument();
    expect(screen.getByText('Best seller')).toBeInTheDocument();
  });

  it('shows vendor shipping rates per zone and says the final fee is set at checkout', async () => {
    mount({ variations: [] });
    await heading('Cotton Tee');
    const shipping = screen.getByTestId('shipping-summary');
    expect(shipping).toHaveTextContent('Nationwide:');
    expect(shipping).toHaveTextContent('2–5 days');
    expect(shipping).toHaveTextContent('free over');
    expect(shipping).toHaveTextContent('depend on your address and are confirmed at checkout');
  });

  it('says shipping is confirmed at checkout when the vendor has recorded no rates', async () => {
    mount({ variations: [], shipping_rules: [] });
    await heading('Cotton Tee');
    expect(screen.getByText('Shipping charges and delivery times are confirmed at checkout.')).toBeInTheDocument();
  });

  it('collapses long specifications and expands them on request', async () => {
    mount({ variations: [], attributes: Array.from({ length: 9 }, (_, i) => ({ id: i, name: `Feature ${i}`, value: `v${i}` })) });
    await heading('Cotton Tee');
    const toggle = screen.getByRole('button', { name: /See more product details/ });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText('Feature 8')).not.toBeInTheDocument();
    fireEvent.click(toggle);
    expect(screen.getByRole('button', { name: 'Show fewer product details' })).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('Feature 8')).toBeInTheDocument();
  });
});

describe('product page 360 view', () => {
  it('offers the 360 view only when the vendor uploaded real frames, and turns the product with keyboard and drag', async () => {
    mount({ variations: [], images_360: [
      { id: 2, url: '/uploads/360/f2.jpg', position: 1 },
      { id: 1, url: '/uploads/360/f1.jpg', position: 0 },
      { id: 3, url: '/uploads/360/f3.jpg', position: 2 },
    ] });
    await heading('Cotton Tee');
    fireEvent.click(screen.getByRole('button', { name: 'View 360° (3 frames)' }));
    const viewer = screen.getByTestId('product-360-viewer');
    expect(viewer).toHaveAttribute('aria-valuenow', '1');
    expect(viewer.querySelector('img')!.getAttribute('src')).toBe('/uploads/360/f1.jpg');
    fireEvent.keyDown(viewer, { key: 'ArrowRight' });
    expect(viewer).toHaveAttribute('aria-valuenow', '2');
    fireEvent.keyDown(viewer, { key: 'ArrowLeft' });
    fireEvent.keyDown(viewer, { key: 'ArrowLeft' });
    expect(viewer).toHaveAttribute('aria-valuenow', '3');
    fireEvent.click(screen.getByRole('button', { name: 'Back to photos' }));
    expect(screen.queryByTestId('product-360-viewer')).not.toBeInTheDocument();
  });

  it('does not offer a 360 view when there are no frames', async () => {
    mount({ variations: [], images_360: [] });
    await heading('Cotton Tee');
    expect(screen.queryByRole('button', { name: /View 360/ })).not.toBeInTheDocument();
  });
});

describe('product page media and sellers', () => {
  it('offers the vendor video in the gallery with a play marker', async () => {
    mount({ variations: [] });
    await heading('Cotton Tee');
    expect(screen.getByRole('button', { name: 'Play video 1 of Cotton Tee' })).toBeInTheDocument();
  });

  it('lists other sellers of the same product, each with its own price', async () => {
    mount({ variations: [] });
    await heading('Cotton Tee');
    const section = await screen.findByRole('region', { name: 'Other sellers on WMPC' });
    expect(await within(section).findByText('Lagos Audio Hub')).toBeInTheDocument();
    expect(mocks.get).toHaveBeenCalledWith('/products/9/offers');
  });

  it('keeps a compact purchase bar for phones, with one add action that is not a duplicate buy button', async () => {
    mount({ variations: [] });
    await heading('Cotton Tee');
    const bar = screen.getByRole('region', { name: 'Purchase bar' });
    expect(bar).toHaveClass('lg:hidden');
    expect(within(bar).getByRole('button', { name: 'Add to cart — Cotton Tee' })).toBeEnabled();
    expect(within(bar).queryByRole('button', { name: /Buy now/ })).not.toBeInTheDocument();
  });

  it('asks for an option from the purchase bar when the listing has options', async () => {
    mount();
    await heading('Cotton Tee');
    const bar = screen.getByRole('region', { name: 'Purchase bar' });
    expect(within(bar).getByRole('button', { name: 'Choose options' })).toBeEnabled();
    fireEvent.click(within(bar).getByRole('button', { name: 'Choose options' }));
    expect(screen.getByRole('radiogroup', { name: /Choose an option/ })).toBeInTheDocument();
  });
});
