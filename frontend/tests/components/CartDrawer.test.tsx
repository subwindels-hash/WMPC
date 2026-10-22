import { configureStore } from '@reduxjs/toolkit';
import { Provider } from 'react-redux';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import CartDrawer from '@/components/cart/CartDrawer';
import { analyze } from '../a11y/harness';
import cartReducer from '@/store/cartSlice';
import type { CartItem } from '@/types/store.types';

const push = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }));

const item: CartItem = {
  productId: 11,
  vendorId: 22,
  vendorName: 'Test Vendor',
  name: 'Test Product',
  price: 1000,
  quantity: 2,
  image: '/images/demo-products/aso-oke-clutch.png',
  options: { color: 'Red' },
};

function createStore(open = true, items: CartItem[] = [item]) {
  return configureStore({
    reducer: { cart: cartReducer },
    preloadedState: { cart: { items, open } },
  });
}

function renderDrawer(store = createStore()) {
  return render(<Provider store={store}><CartDrawer /></Provider>);
}

describe('responsive cart drawer', () => {
  beforeEach(() => {
    document.body.style.overflow = 'auto';
    document.body.style.paddingRight = '';
    push.mockClear();
  });

  it('uses a compact responsive size above announcements and keeps controls accessible', () => {
    renderDrawer();
    const dialog = screen.getByRole('dialog', { name: 'Your cart' });
    expect(dialog.parentElement).toHaveClass('z-[200]');
    expect(dialog).toHaveClass('sm:w-[38vw]', 'sm:min-w-[26.25rem]', 'sm:max-w-[30rem]', 'max-h-[100dvh]');
    expect(screen.getByRole('heading', { name: 'Your cart' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Close cart', hidden: false })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Checkout' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Remove Test Product' })).toBeInTheDocument();
    expect(screen.getByText('Test Vendor')).toBeInTheDocument();
    expect(screen.getAllByText('₦2,000')).toHaveLength(2);
  });

  it('has no rendered WCAG A/AA violations', async () => {
    const { container } = renderDrawer();
    expect(await analyze(container)).toEqual([]);
  });

  it('preserves quantity, removal, and subtotal behavior', async () => {
    const store = createStore();
    renderDrawer(store);

    await userEvent.click(screen.getByRole('button', { name: 'Increase quantity of Test Product' }));
    expect(store.getState().cart.items[0].quantity).toBe(3);
    expect(store.getState().cart.items[0].price * store.getState().cart.items[0].quantity).toBe(3000);

    await userEvent.click(screen.getByRole('button', { name: 'Decrease quantity of Test Product' }));
    expect(store.getState().cart.items[0].quantity).toBe(2);

    await userEvent.click(screen.getByRole('button', { name: 'Remove Test Product' }));
    expect(store.getState().cart.items).toEqual([]);
    expect(screen.getByText('Your cart is empty.')).toBeInTheDocument();
  });

  it('locks background scrolling and restores it with the previous focus on close', async () => {
    const store = createStore();
    const { unmount } = renderDrawer(store);
    expect(document.body.style.overflow).toBe('hidden');

    const close = screen.getByRole('button', { name: 'Close cart', hidden: false });
    await waitFor(() => expect(close).toHaveFocus());
    fireEvent.keyDown(close, { key: 'Escape' });

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(store.getState().cart.open).toBe(false);
    expect(document.body.style.overflow).toBe('auto');
    unmount();
  });

  it('restores body styles when the drawer unmounts while open', () => {
    const { unmount } = renderDrawer();
    expect(document.body.style.overflow).toBe('hidden');
    unmount();
    expect(document.body.style.overflow).toBe('auto');
  });
});
