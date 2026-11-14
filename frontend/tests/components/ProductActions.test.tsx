import { configureStore } from '@reduxjs/toolkit';
import { Provider } from 'react-redux';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import cartReducer, { selectCartCount } from '@/store/cartSlice';
import ProductActions, { toCartPayload, type PurchasableProduct } from '@/components/products/ProductActions';
import ProductCard from '@/components/products/ProductCard';
import type { Product } from '@/types/product.types';
import { formatMoney, primeMoneySnapshot, resetMoneySnapshot } from '@/lib/money';

// The buy actions must land in the SAME Redux cart the cart and checkout
// pages read, and Buy now must hand over to /checkout instead of creating an
// order itself. These tests pin both behaviours at the component level.

const { push } = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }));
vi.mock('react-hot-toast', () => ({ default: { success: vi.fn(), error: vi.fn() } }));

const product: PurchasableProduct = {
  id: 101,
  vendor_id: 701,
  name: 'Handwoven Market Basket',
  slug: 'handwoven-market-basket',
  price: '12500',
  stock: 20,
  images: { images: ['https://cdn.example.test/basket.jpg'] },
  vendor: { vendor_profile: { business_name: 'Abuja Essentials', is_verified: true } },
};

function mount(overrides: Partial<PurchasableProduct> = {}, props: Record<string, unknown> = {}) {
  const store = configureStore({ reducer: { cart: cartReducer } });
  render(
    <Provider store={store}>
      <ProductActions product={{ ...product, ...overrides }} {...props} />
    </Provider>
  );
  return store;
}

beforeEach(() => {
  push.mockReset();
  resetMoneySnapshot();
});

describe('product buy actions', () => {
  it('renders both Add to cart and Buy now on every product surface', () => {
    mount();
    expect(screen.getByRole('button', { name: 'Add to cart — Handwoven Market Basket' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Buy now — Handwoven Market Basket' })).toBeEnabled();
  });

  it('adds the product to the shared cart at the flash-sale display price', async () => {
    const store = mount({ price: '12500', display_price: 9500, stock: 3 });
    await userEvent.click(screen.getByRole('button', { name: /^Add to cart/ }));

    const items = store.getState().cart.items;
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      productId: 101,
      vendorId: 701,
      vendorName: 'Abuja Essentials',
      price: 9500,
      maxStock: 3,
      quantity: 1,
      image: 'https://cdn.example.test/basket.jpg',
    });
    expect(push).not.toHaveBeenCalled();
  });

  it('Buy now adds the line and routes into the existing checkout flow', async () => {
    const store = mount();
    await userEvent.click(screen.getByRole('button', { name: /^Buy now/ }));

    expect(selectCartCount(store.getState().cart.items)).toBe(1);
    expect(push).toHaveBeenCalledWith('/checkout');
  });

  it('adds the quantity chosen on the product page', async () => {
    const store = mount({}, { quantity: 4 });
    await userEvent.click(screen.getByRole('button', { name: /^Add to cart/ }));
    expect(store.getState().cart.items[0].quantity).toBe(4);
  });

  it('never carts an out-of-stock product', async () => {
    const store = mount({ stock: 0 });
    const add = screen.getByRole('button', { name: 'Out of stock — Handwoven Market Basket' });
    const buy = screen.getByRole('button', { name: /^Buy now/ });

    expect(add).toBeDisabled();
    expect(buy).toBeDisabled();
    await userEvent.click(add);
    await userEvent.click(buy);
    expect(store.getState().cart.items).toHaveLength(0);
    expect(push).not.toHaveBeenCalled();
  });

  it('keeps a plain label on the product detail buy box', () => {
    mount({}, { layout: 'detail' });
    // The detail page has one buy box; e2e and screen readers see the visible copy.
    expect(screen.getByRole('button', { name: 'Add to cart' })).toBeVisible();
    const localizedPrice = formatMoney(12500, { sourceCurrency: 'NGN' });
    expect(screen.getByRole('button', { name: `Buy now · ${localizedPrice}` })).toBeVisible();
  });

  it('converts the Buy now suffix into the visitor currency without changing the cart amount', () => {
    primeMoneySnapshot({
      from: 'NGN', to: 'GBP', rate: '0.0005', status: 'ESTIMATED', provider: 'test-rate',
      retrievedAt: null, precision: 2, estimated: true, locale: 'en-GB', symbol: '£',
    });
    const store = mount({}, { layout: 'detail' });
    expect(screen.getByRole('button', { name: /^Buy now · £6\.25$/ })).toBeVisible();
    // Conversion is display-only: the shared cart keeps the authoritative NGN amount.
    expect(store.getState().cart.items).toHaveLength(0);
  });

  it('fails closed for a third-currency listing until its server pair conversion is available', () => {
    mount({ currency: 'USD' }, { layout: 'detail' });
    const buy = screen.getByRole('button', { name: /^Buy now/ });
    expect(buy).toHaveTextContent('Price unavailable');
    expect(buy).not.toHaveTextContent('₦');
  });

  it('surfaces both actions on the catalogue product card without nesting buttons in its link', () => {
    const cardProduct: Product = {
      ...product,
      price: '12500',
      currency: 'NGN',
      status: 'PUBLISHED',
      tags: [],
      average_rating: '4.8',
      rating_count: 12,
      sales_count: 3,
      created_at: '2026-09-20T10:00:00.000Z',
    } as Product;
    const store = configureStore({ reducer: { cart: cartReducer } });
    render(
      <Provider store={store}>
        <ProductCard product={cardProduct} />
      </Provider>
    );

    const link = screen.getByRole('link', { name: /Handwoven Market Basket/ });
    expect(link).toHaveAttribute('href', '/products/101');
    const add = screen.getByRole('button', { name: 'Add to cart — Handwoven Market Basket' });
    const buy = screen.getByRole('button', { name: 'Buy now — Handwoven Market Basket' });
    // A button inside an anchor is invalid HTML and breaks keyboard use.
    expect(link.contains(add)).toBe(false);
    expect(link.contains(buy)).toBe(false);
  });

  it('builds the cart payload from either a full product or a slim projection', () => {
    expect(toCartPayload(product, 2)).toMatchObject({ productId: 101, price: 12500, quantity: 2 });
    expect(toCartPayload({ id: 9, name: 'Gift', price: 500 }, 1)).toMatchObject({
      productId: 9,
      vendorId: 0,
      vendorName: 'WMPC Vendor',
      price: 500,
      quantity: 1,
    });
  });
});

// The bulk tier must price exactly as checkout does: only a base listing, and
// only at the minimum order quantity. Variant lines never take the bulk price.
describe('bulk tier pricing matches checkout', () => {
  it('uses the wholesale price for a base listing at the minimum quantity, and the regular price below it', async () => {
    const { lineUnitPrice } = await import('@/components/products/ProductActions');
    const product = { id: 1, vendor_id: 2, name: 'Rice', slug: 'rice', price: '1000', wholesale_price: '800', min_order_qty: 10, currency: 'NGN', stock: 100, status: 'ACTIVE' } as never;
    expect(lineUnitPrice(product, 9)).toBe(1000);
    expect(lineUnitPrice(product, 10)).toBe(800);
    expect(lineUnitPrice(product, 25)).toBe(800);
  });

  it('never applies the bulk price to a chosen variant, and adds the variant price', async () => {
    const { lineUnitPrice, toCartPayload } = await import('@/components/products/ProductActions');
    const product = {
      id: 1, vendor_id: 2, name: 'Rice', slug: 'rice', price: '1000', wholesale_price: '800', min_order_qty: 1, currency: 'NGN', stock: 100, status: 'ACTIVE',
      variations: [{ id: 5, sku: 'R-5', name: '5kg', attributes: {}, stock: 3, price_adjustment: '200', regular_price: '4200', sale_price: null, image_url: null, is_active: true }],
    } as never;
    expect(lineUnitPrice(product, 10, { variationId: 5 } as never)).toBe(4200);
    expect(toCartPayload(product, 10, { variationId: 5 } as never).price).toBe(4200);
    expect(toCartPayload(product, 10).price).toBe(800);
  });
});
