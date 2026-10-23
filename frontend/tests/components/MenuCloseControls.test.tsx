import { useState } from 'react';
import { configureStore } from '@reduxjs/toolkit';
import { Provider } from 'react-redux';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import MenuHeader from '@/components/layout/MenuHeader';
import CartDrawer from '@/components/cart/CartDrawer';
import LocalePreferences from '@/components/i18n/LocalePreferences';
import cartReducer from '@/store/cartSlice';
import { useExclusiveMenu } from '@/lib/useExclusiveMenu';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));

/** Two menus that both register with the shared exclusivity hook. */
function Menu({ id, label }: { id: string; label: string }) {
  const [open, setOpen] = useState(false);
  useExclusiveMenu(id, open, () => setOpen(false));
  return (
    <button type="button" onClick={() => setOpen((value) => !value)}>
      {`${label}:${open ? 'open' : 'closed'}`}
    </button>
  );
}

describe('menu close controls', () => {
  it('renders the same centred mark and a close control on a light panel', async () => {
    const onClose = vi.fn();
    render(<MenuHeader onClose={onClose} closeLabel="Close panel" tone="light" />);

    const brand = screen.getByTestId('menu-header-brand');
    const header = brand.parentElement!;

    // Same three-track grid as the dark menus, so the mark cannot be pushed
    // sideways by a title or the close chip.
    expect(header.className).toContain('grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]');
    expect(Array.from(header.children)[1]).toBe(brand);
    expect(header.className).toContain('bg-white');

    await userEvent.click(screen.getByRole('button', { name: 'Close panel' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('gives the footer language and currency panel its own close button', async () => {
    render(<LocalePreferences />);
    await userEvent.click(screen.getByTestId('locale-preferences-toggle'));

    const panel = screen.getByTestId('locale-preferences-panel');
    expect(within(panel).getByTestId('menu-header-brand')).toBeInTheDocument();

    const close = within(panel).getByRole('button', { name: /^Close/ });
    await userEvent.click(close);

    expect(screen.queryByTestId('locale-preferences-panel')).toBeNull();
  });

  it('centres the cart drawer mark in the header grid and closes from it', async () => {
    const store = configureStore({
      reducer: { cart: cartReducer },
      preloadedState: { cart: { items: [], open: true } },
    });
    render(
      <Provider store={store}>
        <CartDrawer />
      </Provider>,
    );

    const brand = screen.getAllByTestId('menu-header-brand')[0];
    const header = brand.parentElement!;
    expect(header.className).toContain('grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]');
    expect(Array.from(header.children)[1]).toBe(brand);

    await userEvent.click(screen.getByRole('button', { name: 'Close cart', hidden: false }));
    expect(store.getState().cart.open).toBe(false);
  });

  it('opening one menu closes the one that was already open', async () => {
    render(
      <>
        <Menu id="site-menu" label="site menu" />
        <Menu id="notifications" label="notifications" />
      </>,
    );

    await userEvent.click(screen.getByRole('button', { name: 'site menu:closed' }));
    expect(screen.getByRole('button', { name: 'site menu:open' })).toBeInTheDocument();

    // Opening the second menu must not leave the first one open behind it.
    await userEvent.click(screen.getByRole('button', { name: 'notifications:closed' }));
    expect(screen.getByRole('button', { name: 'notifications:open' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'site menu:closed' })).toBeInTheDocument();
  });
});
