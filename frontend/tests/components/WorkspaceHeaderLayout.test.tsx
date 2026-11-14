import { configureStore } from '@reduxjs/toolkit';
import { Provider } from 'react-redux';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

vi.mock('next/navigation', () => ({ usePathname: () => '/dashboard/vendor', useRouter: () => ({ push: vi.fn() }) }));
vi.mock('@/store/session3Slices', async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  return {
    ...actual,
    fetchNotifications: () => ({ type: 'notifications/fetch' }),
    markNotificationRead: (id: number) => ({ type: 'notifications/read', payload: id }),
  };
});
vi.mock('@/hooks/useSignOut', () => ({ useSignOut: () => vi.fn() }));

import Navbar from '@/components/layout/Navbar';
import authReducer from '@/store/authSlice';
import cartReducer from '@/store/cartSlice';
import { searchReducer, notificationReducer } from '@/store/session3Slices';

/**
 * The workspace header previously stacked its controls: the search field shared
 * one row with the account cluster, so at tablet widths the "Sign out" control
 * wrapped onto its own line and the avatar/name/role collided with it. These
 * tests pin the layout contract instead of pixel values.
 */

const session = {
  isAuthenticated: true,
  user: {
    id: 1,
    email: 'vendor@windels.test',
    firstName: 'Demo',
    lastName: 'Vendor',
    roleName: 'VENDOR',
    avatarUrl: null,
  },
};

function renderNavbar() {
  const store = configureStore({
    reducer: { auth: authReducer, cart: cartReducer, search: searchReducer, notifications: notificationReducer },
    preloadedState: {
      auth: {
        user: session.user,
        isAuthenticated: true,
        isLoading: false,
        error: null,
        redirectTo: null,
        hasInitialized: true,
        profileRequestId: null,
      },
    },
  } as never);
  return render(
    <Provider store={store}>
      <Navbar />
    </Provider>,
  );
}

/** Document-order helper. */
function isBefore(first: Element, second: Element) {
  return Boolean(first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING);
}

describe('workspace header alignment', () => {
  it('keeps one horizontally-centred control row: logo → search → store → locale → cart → profile → sign out', async () => {
    const { container } = renderNavbar();
    const nav = screen.getByRole('navigation');
    const row = nav.querySelector('.flex.min-h-\\[3\\.75rem\\]') as HTMLElement;
    expect(row).not.toBeNull();
    // A single flex row that wraps only for the full-width search line.
    expect(row.className).toContain('flex-wrap');
    expect(row.className).toContain('items-center');

    const logo = within(nav).getByRole('link', { name: 'Windels Marketplace Community home' });
    const search = nav.querySelector('#navbar-search') as HTMLElement;
    const store = within(nav).getByRole('link', { name: 'Store' });
    const language = nav.querySelector('select[aria-label="Display language"]') as HTMLElement;
    // Currency lives in the priced country/currency trigger (the panel owns
    // its own country select) — the header control is the button itself.
    const currency = nav.querySelector('[data-testid="country-currency-trigger"]') as HTMLElement;
    const cart = within(nav).getByRole('button', { name: 'Open cart' });
    const bell = within(nav).getByRole('button', { name: 'Notifications' });
    const profile = nav.querySelector('a[href="/profile"]') as HTMLElement;
    const signOut = within(nav).getByRole('button', { name: 'Sign out' });

    expect(isBefore(logo, search)).toBe(true);
    expect(isBefore(search, store)).toBe(true);
    expect(isBefore(store, language)).toBe(true);
    expect(isBefore(language, currency)).toBe(true);
    expect(isBefore(currency, cart)).toBe(true);
    expect(isBefore(cart, bell)).toBe(true);
    expect(isBefore(bell, profile)).toBe(true);
    expect(isBefore(profile, signOut)).toBe(true);
    expect(container).toBeTruthy();
  });

  it('gives every control the same 36px target height so they share one centre line', () => {
    renderNavbar();
    const nav = screen.getByRole('navigation');
    const controls = [
      within(nav).getByRole('button', { name: 'Open cart' }),
      within(nav).getByRole('button', { name: 'Notifications' }),
      within(nav).getByRole('button', { name: 'Sign out' }),
      within(nav).getByRole('link', { name: 'Store' }),
    ];
    for (const control of controls) {
      expect(control.className).toMatch(/\bh-9\b/);
      expect(control.className).toContain('shrink-0');
      expect(control.className).not.toContain('h-8');
      expect(control.className).not.toContain('p-2 ');
    }
    const selects = nav.querySelectorAll('select');
    // Language is the header's only inline select; country/currency moved
    // into the trigger + dialog selector (asserted below).
    expect(selects).toHaveLength(1);
    for (const select of Array.from(selects)) {
      // The wrapper fixes the 36px height and the icon/chevron are overlaid.
      expect(select.parentElement?.className).toContain('h-9');
      expect(select.className).toContain('appearance-none');
    }
    // The currency trigger shares the same 36px target height.
    const currencyTrigger = nav.querySelector('[data-testid="country-currency-trigger"]') as HTMLElement;
    expect(currencyTrigger.className).toMatch(/\bh-9\b/);
  });

  it('renders the name and role on separate truncating lines beside the avatar', () => {
    renderNavbar();
    const nav = screen.getByRole('navigation');
    const profile = nav.querySelector('a[href="/profile"]') as HTMLElement;
    const name = within(profile).getByText('Demo Vendor');
    const role = within(profile).getByText('Vendor');
    expect(name.className).toContain('truncate');
    expect(name.className).toContain('whitespace-nowrap');
    expect(role.className).toContain('truncate');
    expect(role.className).toContain('whitespace-nowrap');
    // Text block must sit after the avatar inside the same link.
    const avatar = profile.querySelector('span') as HTMLElement;
    expect(isBefore(avatar, name)).toBe(true);
  });

  it('keeps the sign-out control attached to the profile group instead of floating alone', () => {
    renderNavbar();
    const nav = screen.getByRole('navigation');
    const signOut = within(nav).getByRole('button', { name: 'Sign out' });
    const group = signOut.parentElement as HTMLElement;
    expect(group.className).toContain('border-l');
    expect(group.querySelector('a[href="/profile"]')).not.toBeNull();
  });

  it('lets the search take its own full-width row below the desktop breakpoint', () => {
    renderNavbar();
    const nav = screen.getByRole('navigation');
    const searchRow = (nav.querySelector('#navbar-search') as HTMLElement).closest('div.order-last') as HTMLElement;
    expect(searchRow).not.toBeNull();
    expect(searchRow.className).toContain('w-full');
    expect(searchRow.className).toContain('order-last');
    expect(searchRow.className).toContain('xl:order-none');
  });

  it('keeps the language dropdown usable and labelled for assistive tech', async () => {
    renderNavbar();
    const nav = screen.getByRole('navigation');
    const language = nav.querySelector('select[aria-label="Display language"]') as HTMLSelectElement;
    await userEvent.selectOptions(language, 'fr');
    expect(window.localStorage.getItem('wmpc_display_language')).toBe('fr');
    expect(language.value).toBe('fr');
  });
});
