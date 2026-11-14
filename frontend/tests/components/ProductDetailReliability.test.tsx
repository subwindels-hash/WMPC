import { StrictMode } from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { configureStore } from '@reduxjs/toolkit';
import { Provider } from 'react-redux';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ProductDetailPage from '@/components/products/ProductDetailPage.client';
import { productReducer, reviewReducer, fetchProductDetail, fetchProductReviews } from '@/store/session3Slices';
import cartReducer from '@/store/cartSlice';
import type { Product } from '@/types/product.types';
import JsonLd from '@/components/seo/JsonLd';

const mocks = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), id: '9', unstableRouter: false, push: vi.fn(), replace: vi.fn() }));
vi.mock('@/lib/api', () => ({ default: mocks, getAccessToken: () => null }));
const router = { push: mocks.push, replace: mocks.replace };
vi.mock('next/navigation', () => ({ useParams: () => ({ id: mocks.id }), useRouter: () => mocks.unstableRouter ? { push: mocks.push, replace: mocks.replace } : router }));
vi.mock('react-hot-toast', () => ({ default: { success: vi.fn(), error: vi.fn() } }));
vi.mock('@/components/wishlist/WishlistButton', () => ({ default: () => null }));
vi.mock('@/components/showLove/ShowLoveButton', () => ({ default: () => null }));
vi.mock('@/components/applause/ApplauseButton', () => ({ default: () => null }));
vi.mock('@/components/storefront/Recommendations', () => ({ default: () => null }));
vi.mock('@/components/recommendations/AdvancedRecommendations', () => ({ default: () => null }));
vi.mock('@/components/products/DiscoveryRail', () => ({ default: () => null }));
vi.mock('@/components/storefront/LocationIndicator', () => ({ default: () => null }));
const product: Product = { id: 9, vendor_id: 7, name: 'Detail test product', slug: 'detail-test', price: '25', currency: 'NGN', stock: 4, status: 'ACTIVE', tags: [], average_rating: '0', rating_count: 0, sales_count: 0, created_at: '2026-10-17' };
const review = { id: 10, product_id: 9, user_id: 3, rating: 4, body: 'Actual review response', is_verified_purchase: false, status: 'PUBLISHED', helpful_count: 0, created_at: '2026-10-17' };
function store() { return configureStore({ reducer: { products: productReducer, reviews: reviewReducer, cart: cartReducer } }); }
function page(state = store(), strict = false) {
  const content = <Provider store={state}><ProductDetailPage /></Provider>;
  return { ...render(strict ? <StrictMode>{content}</StrictMode> : content), state };
}
beforeEach(() => {
  mocks.id = '9'; mocks.unstableRouter = false; window.history.replaceState(null, '', '/products/9');
  mocks.get.mockReset(); mocks.post.mockReset(); mocks.push.mockReset(); mocks.replace.mockReset();
  mocks.post.mockResolvedValue({ data: {} });
  mocks.get.mockImplementation((url: string) => Promise.resolve({ data: { data: url.startsWith('/reviews/') ? [] : product } }));
});

describe('fresh product detail and purchase-intent boundaries', () => {
  it('recovers from a failed product load using the actual retry control', async () => {
    let offline = true;
    mocks.get.mockImplementation((url: string) => url === '/products/9' && offline ? Promise.reject(new Error('offline')) : Promise.resolve({ data: { data: url.startsWith('/reviews/') ? [] : product } }));
    page(); await screen.findByRole('heading', { name: 'Product unavailable' });
    offline = false; fireEvent.click(screen.getByRole('button', { name: 'Retry product' }));
    expect(await screen.findByRole('heading', { name: product.name })).toBeInTheDocument();
  });
  it.each(['invalid', '9007199254740992'])('rejects an invalid product reference without API calls: %s', async id => {
    mocks.id = id; page();
    await screen.findByRole('heading', { name: 'Product unavailable' });
    expect(mocks.get).not.toHaveBeenCalled(); expect(mocks.post).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: 'Retry product' })).not.toBeInTheDocument();
  });
  it('rejects a mismatched product response rather than leaving an endless skeleton', async () => {
    mocks.get.mockResolvedValue({ data: { data: { ...product, id: 99 } } }); page();
    await screen.findByRole('heading', { name: 'Product unavailable' });
    expect(screen.queryByRole('heading', { name: product.name })).not.toBeInTheDocument();
  });
  it('waits for fresh matching data before consuming a cached-product buy intent', async () => {
    const state = store(); await state.dispatch(fetchProductDetail(9));
    let finish!: (value: unknown) => void;
    mocks.get.mockImplementation((url: string) => url === '/products/9' ? new Promise(resolve => { finish = resolve; }) : Promise.resolve({ data: { data: [] } }));
    window.history.replaceState(null, '', '/products/9?buy=1'); page(state);
    expect(state.getState().cart.items).toHaveLength(0);
    expect(mocks.replace).toHaveBeenCalledWith('/products/9', { scroll: false });
    await act(async () => { finish({ data: { data: { ...product, price: '80' } } }); });
    await waitFor(() => expect(state.getState().cart.items).toHaveLength(1));
    expect(state.getState().cart.items[0]).toMatchObject({ productId: 9, price: 80, quantity: 1 });
    expect(mocks.push).toHaveBeenCalledExactlyOnceWith('/checkout');
  });
  it('never buys stale cached data when its refresh fails', async () => {
    const state = store(); await state.dispatch(fetchProductDetail(9));
    mocks.get.mockRejectedValue(new Error('offline'));
    window.history.replaceState(null, '', '/products/9?buy=1'); page(state);
    await screen.findByRole('heading', { name: 'Product unavailable' });
    expect(state.getState().cart.items).toHaveLength(0); expect(mocks.push).not.toHaveBeenCalled();
  });
  it('does not carry an unresolved purchase intent into a different product', async () => {
    mocks.get.mockImplementation((url: string) => url === '/products/9' ? new Promise(() => undefined) : Promise.resolve({ data: { data: url.startsWith('/reviews/') ? [] : { ...product, id: 10, name: 'Next product' } } }));
    window.history.replaceState(null, '', '/products/9?buy=1'); const view = page();
    mocks.id = '10'; window.history.replaceState(null, '', '/products/10');
    view.rerender(<Provider store={view.state}><ProductDetailPage /></Provider>);
    await screen.findByRole('heading', { name: 'Next product' });
    expect(view.state.getState().cart.items).toHaveLength(0); expect(mocks.push).not.toHaveBeenCalled();
  });
  it('consumes a deep-link add exactly once under Strict Mode', async () => {
    window.history.replaceState(null, '', '/products/9?add=1'); const { state } = page(store(), true);
    await screen.findByRole('heading', { name: product.name });
    await waitFor(() => expect(state.getState().cart.items).toHaveLength(1));
    expect(state.getState().cart.items[0].quantity).toBe(1); expect(mocks.push).not.toHaveBeenCalled();
  });
  it('does not recapture a consumed intent while router replacement is still pending', async () => {
    mocks.unstableRouter = true;
    window.history.replaceState(null, '', '/products/9?add=1'); const { state } = page();
    await screen.findByRole('heading', { name: product.name });
    await waitFor(() => expect(state.getState().cart.items).toHaveLength(1));
    expect(state.getState().cart.items[0].quantity).toBe(1);
    expect(mocks.replace).toHaveBeenCalledTimes(1);
  });
  it('does not consume an out-of-stock purchase intent', async () => {
    mocks.get.mockImplementation((url: string) => Promise.resolve({ data: { data: url.startsWith('/reviews/') ? [] : { ...product, stock: 0 } } }));
    window.history.replaceState(null, '', '/products/9?buy=1'); const { state } = page();
    await screen.findByRole('heading', { name: product.name });
    expect(state.getState().cart.items).toHaveLength(0);
    expect(screen.getByRole('button', { name: 'Increase quantity' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Out of stock' })).toBeDisabled();
  });
  it('aborts product and review reads when the route unmounts', () => {
    mocks.get.mockImplementation(() => new Promise(() => undefined)); const view = page();
    const requests = mocks.get.mock.calls.filter(call => ['/products/9', '/reviews/product/9'].includes(call[0]));
    view.unmount(); expect(requests).toHaveLength(2);
    expect(requests.every(call => call[1].signal.aborted)).toBe(true);
  });
  it('distinguishes failed reviews from no reviews and offers retry', async () => {
    let offline = true;
    mocks.get.mockImplementation((url: string) => url.startsWith('/reviews/') && offline ? Promise.reject(new Error('offline')) : Promise.resolve({ data: { data: url.startsWith('/reviews/') ? [review] : product } }));
    page(); await screen.findByRole('button', { name: 'Retry reviews' });
    expect(screen.queryByText(/No reviews yet —/)).not.toBeInTheDocument();
    offline = false; fireEvent.click(screen.getByRole('button', { name: 'Retry reviews' }));
    expect(await screen.findByText(review.body)).toBeInTheDocument();
  });
  it('shows the effective display price consistently without inventing SKU, brand or protection claims', async () => {
    mocks.get.mockImplementation((url: string) => Promise.resolve({ data: { data: url.startsWith('/reviews/') ? [] : { ...product, display_price: 20 } } }));
    const { container } = page(); await screen.findByRole('heading', { name: product.name });
    const data = JSON.parse(container.querySelector('script[type="application/ld+json"]')!.textContent!);
    expect(data.offers.price).toBe(20); expect(data).not.toHaveProperty('sku'); expect(data).not.toHaveProperty('brand');
    expect(screen.queryByText(/Buyer protection on eligible orders/)).not.toBeInTheDocument();
    // The buy suffix and the page-wide prices render the visitor's display
    // money in the platform default locale (en-NG → ₦…), the money-locale
    // default this branch fixed (d082dad); main's tree still formatted under
    // en-US ("NGN 20") because it predates that fix.
    expect(screen.getByRole('button', { name: /Buy now/ })).toHaveTextContent(/₦\s?20\b/);
    expect(screen.getAllByText(/₦\s?20\b/).length).toBeGreaterThanOrEqual(3);
  });
});

describe('product and review response ordering', () => {
  it('does not let an older product completion or rejection overwrite the current request', () => {
    let state = productReducer(undefined, fetchProductDetail.pending('old', 9));
    state = productReducer(state, fetchProductDetail.pending('new', 10));
    state = productReducer(state, fetchProductDetail.fulfilled(product, 'old', 9));
    expect(state.detail).toBeNull(); expect(state.detailRequestId).toBe('new');
    state = productReducer(state, fetchProductDetail.fulfilled({ ...product, id: 10 }, 'new', 10));
    state = productReducer(state, fetchProductDetail.rejected(new Error('late'), 'old', 9));
    expect(state.detail?.id).toBe(10);
  });
  it('clears prior reviews and ignores stale success and error actions', () => {
    let state = reviewReducer(undefined, fetchProductReviews.pending('old', 9));
    state = reviewReducer(state, fetchProductReviews.fulfilled({ reviews: [review], distribution: [] }, 'old', 9));
    state = reviewReducer(state, fetchProductReviews.pending('new', 10));
    expect(state.reviews).toEqual([]);
    state = reviewReducer(state, fetchProductReviews.fulfilled({ reviews: [review], distribution: [] }, 'old', 9));
    state = reviewReducer(state, fetchProductReviews.rejected(new Error('late'), 'old', 9));
    expect(state).toMatchObject({ productId: 10, requestId: 'new', loading: true, error: null, reviews: [] });
  });
  it('rejects a review list belonging to a different product', async () => {
    mocks.get.mockResolvedValue({ data: { data: [{ ...review, product_id: 10 }] } }); const state = store();
    await state.dispatch(fetchProductReviews(9));
    expect(state.getState().reviews.error).toContain('could not be loaded');
    expect(state.getState().reviews.reviews).toEqual([]);
  });
  it('escapes supplier-controlled tag openings in SEO JSON without changing its parsed values', () => {
    const title = '</script><script>alert(1)</script>';
    const { container } = render(<JsonLd data={{ name: title }} />);
    const text = container.querySelector('script')!.textContent!;
    expect(text).not.toContain('</script>'); expect(JSON.parse(text).name).toBe(title);
  });
});
