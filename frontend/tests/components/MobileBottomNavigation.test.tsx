import { configureStore } from '@reduxjs/toolkit';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Provider } from 'react-redux';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import MobileBottomNavigation from '@/components/layout/MobileBottomNavigation';
import { AI_ASSISTANT_EVENT, MOBILE_MENU_OPEN_EVENT } from '@/lib/mobileNavigationEvents';
import authReducer from '@/store/authSlice';
import cartReducer, { addToCart } from '@/store/cartSlice';

const navigationState = vi.hoisted(() => ({ pathname: '/' }));

vi.mock('next/navigation', () => ({
  usePathname: () => navigationState.pathname,
}));

function createStore(authenticated = false) {
  return configureStore({
    reducer: { auth: authReducer, cart: cartReducer },
    preloadedState: {
      auth: {
        user: authenticated ? {
          id: 41,
          email: 'ada@example.test',
          firstName: 'Ada',
          lastName: 'Okafor',
          roleName: 'CUSTOMER' as const,
          accountStatus: 'ACTIVE',
        } : null,
        isAuthenticated: authenticated,
        isLoading: false,
        error: null,
        redirectTo: null,
        hasInitialized: true,
        profileRequestId: null,
      },
    },
  });
}

function renderNavigation(pathname = '/', authenticated = false) {
  navigationState.pathname = pathname;
  const store = createStore(authenticated);
  const view = render(<Provider store={store}><MobileBottomNavigation /></Provider>);
  return { store, ...view };
}

beforeEach(() => {
  navigationState.pathname = '/';
});

describe('global mobile bottom navigation', () => {
  it('renders the seven reference destinations in order without visible labels', () => {
    renderNavigation();
    const nav = screen.getByRole('navigation', { name: 'Mobile primary navigation' });
    const items = nav.querySelectorAll('[data-mobile-nav-item]');

    expect(Array.from(items).map((item) => item.getAttribute('data-mobile-nav-item'))).toEqual([
      'home', 'categories', 'search', 'assistant', 'cart', 'account', 'menu',
    ]);
    expect(items).toHaveLength(7);
    expect(screen.getByRole('link', { name: 'Home' })).toHaveAttribute('href', '/');
    expect(screen.getByRole('link', { name: 'Categories' })).toHaveAttribute('href', '/categories');
    expect(screen.getByRole('link', { name: 'Search' })).toHaveAttribute('href', '/search');
    expect(screen.getByRole('button', { name: 'WMPC AI Assistant' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Shopping Cart' })).toHaveAttribute('href', '/cart');
    expect(screen.getByRole('button', { name: 'Menu' })).toBeInTheDocument();
    expect(nav).toHaveClass('fixed', 'bottom-0', 'bg-white', 'rounded-t-2xl', 'lg:hidden');
    expect(nav.querySelector('.grid-cols-7')).toBeInTheDocument();
  });

  it('updates the active route without remounting the navigation', () => {
    const { rerender, store } = renderNavigation('/');
    expect(screen.getByRole('link', { name: 'Home' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Home' })).toHaveClass('text-primary-500');

    navigationState.pathname = '/products/101';
    rerender(<Provider store={store}><MobileBottomNavigation /></Provider>);
    expect(screen.getByRole('link', { name: 'Categories' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Home' })).not.toHaveAttribute('aria-current');

    navigationState.pathname = '/cart';
    rerender(<Provider store={store}><MobileBottomNavigation /></Provider>);
    expect(screen.getByRole('link', { name: 'Shopping Cart' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getAllByTestId('mobile-bottom-navigation')).toHaveLength(1);
  });

  it('uses the verified session to choose the account destination', async () => {
    const guest = renderNavigation('/', false);
    expect(screen.getByRole('link', { name: 'Account / Profile' })).toHaveAttribute('href', '/login?redirect=%2Fprofile');
    guest.unmount();

    renderNavigation('/profile', true);
    await waitFor(() => expect(screen.getByRole('link', { name: 'Account / Profile' })).toHaveAttribute('href', '/profile'));
    expect(screen.getByRole('link', { name: 'Account / Profile' })).toHaveAttribute('aria-current', 'page');
  });

  it('shows and updates the real Redux cart quantity', async () => {
    const { store } = renderNavigation();
    expect(screen.getByRole('link', { name: 'Shopping Cart' })).toBeInTheDocument();

    act(() => {
      store.dispatch(addToCart({ productId: 101, vendorId: 7, vendorName: 'Abuja Essentials', name: 'Basket', price: 12500, quantity: 2 }));
    });
    expect(await screen.findByRole('link', { name: 'Shopping Cart, 2 items' })).toBeInTheDocument();
    expect(screen.getByText('2', { selector: 'span[aria-hidden="true"]' })).toBeInTheDocument();

    act(() => {
      store.dispatch(addToCart({ productId: 101, vendorId: 7, vendorName: 'Abuja Essentials', name: 'Basket', price: 12500 }));
    });
    expect(await screen.findByRole('link', { name: 'Shopping Cart, 3 items' })).toBeInTheDocument();
  });

  it('opens the shared site-catalog drawer, closes with Escape, and filters guest-only content', () => {
    renderNavigation();
    fireEvent.click(screen.getByRole('button', { name: 'Menu' }));
    const drawer = screen.getByRole('dialog', { name: 'Marketplace menu' });
    expect(drawer).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'All services' })).toHaveAttribute('href', '/services');
    expect(screen.getByRole('link', { name: 'All pages' })).toHaveAttribute('href', '/all-pages');
    expect(screen.queryByRole('link', { name: 'Wallet' })).not.toBeInTheDocument();

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'Marketplace menu' })).not.toBeInTheDocument();
  });

  it('opens the same drawer from an existing theme header event', () => {
    renderNavigation();
    act(() => window.dispatchEvent(new Event(MOBILE_MENU_OPEN_EVENT)));
    expect(screen.getByRole('dialog', { name: 'Marketplace menu' })).toBeInTheDocument();
  });

  it('toggles the existing global AI assistant through its event contract', () => {
    const listener = vi.fn();
    window.addEventListener(AI_ASSISTANT_EVENT, listener);
    renderNavigation();
    fireEvent.click(screen.getByRole('button', { name: 'WMPC AI Assistant' }));

    expect(listener).toHaveBeenCalledTimes(1);
    expect((listener.mock.calls[0][0] as CustomEvent).detail).toEqual({ action: 'toggle' });
    window.removeEventListener(AI_ASSISTANT_EVENT, listener);
  });

  it.each(['/dashboard', '/dashboard/admin', '/admin/login', '/vendor', '/vendor/products', '/delivery', '/portal', '/telegram-mini-app'])(
    'displays the same global navigation in the %s shell',
    (pathname) => {
      renderNavigation(pathname);
      expect(screen.getByTestId('mobile-bottom-navigation')).toBeInTheDocument();
      expect(screen.getAllByRole('link')).toHaveLength(5);
    },
  );
});

describe('desktop visibility contract', () => {
  it('hides the bar on fine-pointer devices at any width and on wide touch screens', () => {
    renderNavigation('/');
    const nav = screen.getByTestId('mobile-bottom-navigation');
    // Wide screens: the original breakpoint rule, unchanged.
    expect(nav.className).toContain('lg:hidden');
    // Desktops and laptops identify as hover+fine pointer; the bar must not
    // appear there even when the window (or an embedded preview frame) is
    // narrower than the lg breakpoint. Touch devices keep the bar below lg.
    expect(nav.className).toContain('[@media(hover:hover)_and_(pointer:fine)]:hidden');
  });

  it('still renders the full seven-item bar for mobile visitors on every route', () => {
    renderNavigation('/products/13');
    const nav = screen.getByTestId('mobile-bottom-navigation');
    // Home, Categories, Search, AI Assistant, Cart, Profile and Menu — the
    // whole bar, in order, for mobile visitors on any route.
    expect([...nav.querySelectorAll('[data-mobile-nav-item]')].map((el) => el.getAttribute('data-mobile-nav-item')))
      .toEqual(['home', 'categories', 'search', 'assistant', 'cart', 'account', 'menu']);
  });
});
