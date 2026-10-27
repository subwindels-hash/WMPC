import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { configureStore } from '@reduxjs/toolkit';
import { Provider } from 'react-redux';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ProductReactionButtons from '@/components/products/ProductReactionButtons';
import productReactions, { loadProductReactions } from '@/store/productReactionsSlice';
import type { ProductReaction, ProductReactionSummary } from '@/types/product.types';
import { analyze } from '../a11y/harness';

const mocks = vi.hoisted(() => ({ get: vi.fn(), put: vi.fn(), push: vi.fn() }));
vi.mock('@/lib/api', () => ({ default: { get: mocks.get, put: mocks.put } }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: mocks.push }) }));
const response = (data: unknown) => ({ data: { success: true, data } });
const summary = (overrides: Partial<ProductReactionSummary> = {}): ProductReactionSummary => ({
  product_id: 7, like_count: 24, unlike_count: 3, user_reaction: null, viewer_id: 41, ...overrides,
});
const product = (overrides: Partial<ProductReactionSummary> = {}) => ({ id: 7, name: 'Test product', reactions: summary(overrides) });

function testStore(viewerId: number | null = 41) {
  return configureStore({
    reducer: {
      auth: (state = { isAuthenticated: viewerId !== null, user: viewerId === null ? null : { id: viewerId } }, action: { type: string; payload?: number }) => action.type === 'test/account'
        ? { isAuthenticated: Boolean(action.payload), user: action.payload ? { id: action.payload } : null } : state,
      productReactions,
    },
  });
}
function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: Error) => void;
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}
const like = () => screen.getByRole('button', { name: 'Like this product — Test product' });
const unlike = () => screen.getByRole('button', { name: 'Unlike this product — Test product' });

beforeEach(() => {
  mocks.get.mockReset(); mocks.put.mockReset(); mocks.push.mockReset();
  mocks.get.mockResolvedValue(response([]));
});

describe('product card reactions', () => {
  it('renders authoritative zeros and nonzero counts without another per-card GET', () => {
    const store = testStore();
    render(<Provider store={store}><ProductReactionButtons product={product({ like_count: 0 })} /></Provider>);
    expect(like()).toHaveTextContent('👍0');
    expect(unlike()).toHaveTextContent('👎3');
    expect(like()).toHaveAttribute('aria-pressed', 'false');
    expect(mocks.get).not.toHaveBeenCalled();
  });

  it.each<{
    from: ProductReaction | null; click: ProductReaction; to: ProductReaction | null; likes: number; unlikes: number;
  }>([
    { from: null, click: 'LIKE', to: 'LIKE', likes: 25, unlikes: 3 },
    { from: null, click: 'UNLIKE', to: 'UNLIKE', likes: 24, unlikes: 4 },
    { from: 'LIKE', click: 'LIKE', to: null, likes: 23, unlikes: 3 },
    { from: 'UNLIKE', click: 'UNLIKE', to: null, likes: 24, unlikes: 2 },
    { from: 'LIKE', click: 'UNLIKE', to: 'UNLIKE', likes: 23, unlikes: 4 },
    { from: 'UNLIKE', click: 'LIKE', to: 'LIKE', likes: 25, unlikes: 2 },
  ])('optimistically transitions $from → $to, then reconciles the server totals', async ({ from, click, to, likes, unlikes }) => {
    const pending = deferred<ReturnType<typeof response>>();
    mocks.put.mockReturnValue(pending.promise);
    const store = testStore();
    render(<Provider store={store}><ProductReactionButtons product={product({ user_reaction: from })} /></Provider>);
    fireEvent.click(click === 'LIKE' ? like() : unlike());
    // These assertions run before the network promise resolves.
    expect(like()).toHaveTextContent(String(likes));
    expect(unlike()).toHaveTextContent(String(unlikes));
    expect(like()).toHaveAttribute('aria-pressed', String(to === 'LIKE'));
    expect(unlike()).toHaveAttribute('aria-pressed', String(to === 'UNLIKE'));
    expect(like()).toBeDisabled(); expect(unlike()).toBeDisabled();
    expect(mocks.put).toHaveBeenCalledExactlyOnceWith('/products/7/reaction', { reaction: to });
    // Another customer also reacted in flight: the authoritative total wins.
    await act(async () => pending.resolve(response(summary({ like_count: likes + 1, unlike_count: unlikes, user_reaction: to }))));
    expect(like()).toHaveTextContent(String(likes + 1));
    expect(like()).not.toBeDisabled();
  });

  it('deduplicates rapid clicks and syncs repeated cards without affecting other products', async () => {
    const pending = deferred<ReturnType<typeof response>>();
    mocks.put.mockReturnValue(pending.promise);
    const store = testStore();
    render(<Provider store={store}>
      <ProductReactionButtons product={product()} /><ProductReactionButtons product={product()} />
      <ProductReactionButtons product={{ id: 8, name: 'Other product', reactions: summary({ product_id: 8 }) }} />
    </Provider>);
    const likes = screen.getAllByRole('button', { name: 'Like this product — Test product' });
    fireEvent.click(likes[0]); fireEvent.click(likes[0]); fireEvent.click(likes[1]);
    expect(mocks.put).toHaveBeenCalledTimes(1);
    for (const button of likes) expect(button).toHaveTextContent('25');
    expect(screen.getByRole('button', { name: 'Like this product — Other product' })).toHaveTextContent('24');
    await act(async () => pending.resolve(response(summary({ like_count: 25, user_reaction: 'LIKE' }))));
    for (const button of likes) expect(button).toHaveAttribute('aria-pressed', 'true');
  });

  it('rolls back a failed save and exposes a real retry that reloads database state', async () => {
    mocks.put.mockRejectedValue(new Error('offline'));
    const store = testStore();
    render(<Provider store={store}><ProductReactionButtons product={product({ user_reaction: 'LIKE' })} /></Provider>);
    fireEvent.click(unlike());
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not confirm your reaction');
    expect(like()).toHaveTextContent('24'); expect(unlike()).toHaveTextContent('3');
    expect(like()).toHaveAttribute('aria-pressed', 'true');
    // Simulate a lost mutation response: the server DID apply the request.
    mocks.get.mockResolvedValue(response([summary({ like_count: 23, unlike_count: 4, user_reaction: 'UNLIKE' })]));
    fireEvent.click(screen.getByRole('button', { name: 'Retry reactions for Test product' }));
    await waitFor(() => expect(unlike()).toHaveAttribute('aria-pressed', 'true'));
    expect(like()).toHaveTextContent('23');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('coalesces missing summaries for many cards into one bounded listing request', async () => {
    mocks.get.mockImplementation(() => Promise.resolve(response(Array.from({ length: 12 }, (_, index) => summary({ product_id: index + 1 })))));
    const store = testStore();
    render(<Provider store={store}>{Array.from({ length: 12 }, (_, index) => <ProductReactionButtons key={index} product={{ id: index + 1, name: `Product ${index + 1}` }} />)}</Provider>);
    expect(screen.getByRole('button', { name: 'Like this product — Product 1' })).toHaveTextContent('—');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Like this product — Product 12' })).toHaveTextContent('24'));
    expect(mocks.get).toHaveBeenCalledExactlyOnceWith('/products/reactions', { params: { ids: '1,2,3,4,5,6,7,8,9,10,11,12' } });
  });

  it('shows an unavailable state, not invented zero counts, when initial loading fails', async () => {
    mocks.get.mockRejectedValue(new Error('offline'));
    const store = testStore();
    render(<Provider store={store}><ProductReactionButtons product={{ id: 7, name: 'Test product' }} /></Provider>);
    expect(await screen.findByRole('alert')).toHaveTextContent('Reaction counts are unavailable');
    expect(like()).toHaveTextContent('—'); expect(like()).toBeDisabled();
    mocks.get.mockResolvedValue(response([summary({ like_count: 0, unlike_count: 0 })]));
    fireEvent.click(screen.getByRole('button', { name: 'Retry reactions for Test product' }));
    await waitFor(() => expect(like()).toHaveTextContent('0'));
    expect(like()).not.toBeDisabled();
  });

  it('shows public totals to guests but sends them to the existing sign-in flow without a write', () => {
    window.history.replaceState({}, '', '/products?categoryId=4');
    render(<Provider store={testStore(null)}><ProductReactionButtons product={product({ viewer_id: null })} /></Provider>);
    fireEvent.click(like());
    expect(mocks.push).toHaveBeenCalledWith('/login?redirect=%2Fproducts%3FcategoryId%3D4');
    expect(mocks.put).not.toHaveBeenCalled();
  });

  it('restores the persisted selection from a fresh session and ignores stale listing props', async () => {
    mocks.put.mockResolvedValue(response(summary({ like_count: 25, user_reaction: 'LIKE' })));
    const store = testStore();
    const mounted = render(<Provider store={store}><ProductReactionButtons product={product()} /></Provider>);
    fireEvent.click(like());
    await waitFor(() => expect(like()).not.toBeDisabled());
    mounted.rerender(<Provider store={store}><ProductReactionButtons product={product()} /></Provider>);
    expect(like()).toHaveAttribute('aria-pressed', 'true');
    mounted.unmount();
    mocks.get.mockResolvedValue(response([summary({ like_count: 25, user_reaction: 'LIKE' })]));
    render(<Provider store={testStore()}><ProductReactionButtons product={{ id: 7, name: 'Test product' }} /></Provider>);
    await waitFor(() => expect(like()).toHaveAttribute('aria-pressed', 'true'));
    expect(like()).toHaveTextContent('25');
  });

  it('does not leak an old account selection or let its late save overwrite a new account', async () => {
    const pending = deferred<ReturnType<typeof response>>();
    mocks.put.mockReturnValue(pending.promise);
    const store = testStore();
    render(<Provider store={store}><ProductReactionButtons product={product()} /></Provider>);
    fireEvent.click(like());
    mocks.get.mockResolvedValue(response([summary({ viewer_id: 42, user_reaction: 'UNLIKE' })]));
    act(() => { store.dispatch({ type: 'test/account', payload: 42 }); });
    await waitFor(() => expect(unlike()).toHaveAttribute('aria-pressed', 'true'));
    await act(async () => pending.resolve(response(summary({ like_count: 25, user_reaction: 'LIKE' }))));
    expect(unlike()).toHaveAttribute('aria-pressed', 'true');
    expect(like()).toHaveAttribute('aria-pressed', 'false');
    expect(store.getState().productReactions.viewerId).toBe(42);
  });

  it('ignores stale reads issued while an optimistic save is pending', async () => {
    const pending = deferred<ReturnType<typeof response>>();
    mocks.put.mockReturnValue(pending.promise);
    const store = testStore();
    render(<Provider store={store}><ProductReactionButtons product={product()} /></Provider>);
    fireEvent.click(like());
    mocks.get.mockResolvedValue(response([summary()]));
    await act(async () => { await store.dispatch(loadProductReactions({ ids: [7], viewerId: 41 })); });
    expect(like()).toHaveTextContent('25'); expect(like()).toHaveAttribute('aria-pressed', 'true');
    await act(async () => pending.resolve(response(summary({ like_count: 25, user_reaction: 'LIKE' }))));
  });

  it('revalidates on focus so returning to a tab sees other devices’ reactions', async () => {
    const store = testStore();
    render(<Provider store={store}><ProductReactionButtons product={product()} /></Provider>);
    mocks.get.mockResolvedValue(response([summary({ like_count: 32, unlike_count: 5 })]));
    fireEvent.focus(window);
    await waitFor(() => expect(like()).toHaveTextContent('32'));
    expect(unlike()).toHaveTextContent('5');
  });

  it('provides pressed states, exact accessible counts and valid WCAG A/AA markup', async () => {
    const { container } = render(<Provider store={testStore()}><ProductReactionButtons product={product({ like_count: 123456, user_reaction: 'LIKE' })} /></Provider>);
    expect(like()).toHaveTextContent('123K');
    expect(screen.getByRole('status')).toHaveTextContent('123,456 likes, 3 unlikes. You selected Like.');
    expect(like()).toHaveAttribute('aria-describedby', screen.getByRole('status').id);
    expect(like()).not.toHaveAttribute('tabindex', '-1');
    expect(within(screen.getByRole('group')).getAllByRole('button')).toHaveLength(2);
    expect(await analyze(container)).toEqual([]);
  });
});
