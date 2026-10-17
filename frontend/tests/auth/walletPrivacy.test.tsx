import { StrictMode, type ReactNode, useEffect } from 'react';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { act, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import authReducer, { fetchProfile, login, logout, sessionCleared } from '@/store/authSlice';
import walletReducer, { fetchTransactions, fetchWallet, verifyTopUp } from '@/store/walletSlice';
import AuthSession from '@/components/auth/AuthSession';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import GlobalFooter from '@/components/layout/GlobalFooter';
import ShowLoveButton from '@/components/showLove/ShowLoveButton';
import WalletPage from '@/app/wallet/page';
import CheckoutPage from '@/app/checkout/page';
import { useWalletBalance } from '@/hooks/useWalletBalance';
import api, { clearTokens, setTokens } from '@/lib/api';
import type { User } from '@/types/auth.types';

const { replace } = vi.hoisted(() => ({ replace: vi.fn() }));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace, push: vi.fn() }),
  useSearchParams: () => new URLSearchParams('reference=payment-return'),
}));

const user: User = {
  id: 41, firstName: 'Ada', lastName: 'Okafor', email: 'ada@example.test',
  roleName: 'CUSTOMER', accountStatus: 'ACTIVE',
};

function createStore() {
  return configureStore({ reducer: { auth: authReducer, wallet: walletReducer } });
}

type TestStore = ReturnType<typeof createStore>;
function signedInStore() {
  const store = createStore();
  store.dispatch(login.fulfilled({ user, redirectTo: '/dashboard' }, 'login-test', { email: user.email, password: 'unused' }));
  return store;
}

function mount(store: TestStore, children: ReactNode) {
  return render(<Provider store={store}>{children}</Provider>);
}

function BalanceProbe() {
  const balance = useWalletBalance();
  return <output aria-label="Available balance">{balance === null ? 'Hidden' : balance}</output>;
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}

describe('wallet visibility and session verification', () => {
  it('renders no wallet links, payment chips or gift controls for a guest', async () => {
    const get = vi.spyOn(api, 'get');
    const store = createStore();
    const { container } = mount(store, <><AuthSession /><GlobalFooter /><ShowLoveButton productId={101} vendorId={701} /><BalanceProbe /></>);

    expect(container.querySelector('a[href="/wallet"]')).toBeNull();
    expect(screen.queryByText(/wallet/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /show love/i })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: /sign in to like/i })).toHaveAttribute('href', '/login?redirect=%2Fproducts%2F101');
    expect(screen.getByLabelText('Available balance')).toHaveTextContent('Hidden');
    await waitFor(() => expect(store.getState().auth.hasInitialized).toBe(true));
    expect(get).not.toHaveBeenCalled();
  });

  it('does not trust a stored token or fetch a wallet before the profile is verified', async () => {
    setTokens('unverified-token', 'refresh-token');
    const profile = deferred<{ data: { data: User } }>();
    const get = vi.spyOn(api, 'get').mockImplementation((url) => {
      if (url === '/users/profile') return profile.promise;
      return Promise.resolve({ data: { data: { balance: '4500' } } });
    });
    const store = createStore();
    const { container } = mount(store, <><AuthSession /><GlobalFooter /><BalanceProbe /></>);

    await waitFor(() => expect(get).toHaveBeenCalledWith('/users/profile'));
    expect(container.querySelector('a[href="/wallet"]')).toBeNull();
    expect(get.mock.calls.map(([url]) => url)).not.toContain('/wallet');

    await act(async () => { profile.resolve({ data: { data: user } }); });
    await waitFor(() => expect(container.querySelector('a[href="/wallet"]')).not.toBeNull());
    await waitFor(() => expect(screen.getByLabelText('Available balance')).toHaveTextContent('4500'));
    expect(get.mock.calls.filter(([url]) => url === '/wallet')).toHaveLength(1);
  });

  it('keeps a revoked session private and does not endlessly retry profile validation', async () => {
    setTokens('revoked-token', 'revoked-refresh');
    const get = vi.spyOn(api, 'get').mockRejectedValue(new Error('Session revoked'));
    const store = createStore();
    const { container } = mount(store, <StrictMode><AuthSession /><GlobalFooter /><BalanceProbe /></StrictMode>);

    await waitFor(() => expect(store.getState().auth.hasInitialized).toBe(true));
    expect(store.getState().auth.isAuthenticated).toBe(false);
    expect(container.querySelector('a[href="/wallet"]')).toBeNull();
    expect(screen.getByLabelText('Available balance')).toHaveTextContent('Hidden');
    expect(get.mock.calls.map(([url]) => url)).toEqual(['/users/profile']);
  });

  it('rejects an empty profile response rather than treating it as a signed-in account', async () => {
    setTokens('unverified-token', 'refresh-token');
    vi.spyOn(api, 'get').mockResolvedValue({ data: { data: [] } });
    const store = createStore();
    mount(store, <><AuthSession /><BalanceProbe /></>);
    await waitFor(() => expect(store.getState().auth.hasInitialized).toBe(true));
    expect(store.getState().auth.isAuthenticated).toBe(false);
    expect(screen.getByLabelText('Available balance')).toHaveTextContent('Hidden');
  });

  it('immediately hides links and removes cached balances when tokens are cleared', async () => {
    setTokens('valid-token', 'refresh-token');
    const store = signedInStore();
    const get = vi.spyOn(api, 'get').mockResolvedValue({ data: { data: { balance: '7500' } } });
    const { container } = mount(store, <><AuthSession /><GlobalFooter /><BalanceProbe /></>);
    await waitFor(() => expect(screen.getByLabelText('Available balance')).toHaveTextContent('7500'));
    expect(container.querySelector('a[href="/wallet"]')).not.toBeNull();

    act(() => { clearTokens(); });
    expect(container.querySelector('a[href="/wallet"]')).toBeNull();
    expect(screen.getByLabelText('Available balance')).toHaveTextContent('Hidden');
    expect(store.getState().wallet.wallet).toBeNull();
    expect(get.mock.calls.filter(([url]) => url === '/wallet')).toHaveLength(1);
  });

  it('synchronizes sign-out from another browser tab', async () => {
    const store = signedInStore();
    const { container } = mount(store, <><AuthSession /><GlobalFooter /></>);
    expect(container.querySelector('a[href="/wallet"]')).not.toBeNull();
    act(() => window.dispatchEvent(new StorageEvent('storage', { key: 'wmpc_access_token', newValue: null })));
    expect(container.querySelector('a[href="/wallet"]')).toBeNull();
    expect(store.getState().auth.user).toBeNull();
  });
});

describe('private route and wallet request boundaries', () => {
  it('does not mount private content before checking the guest redirect', async () => {
    const store = createStore();
    store.dispatch(sessionCleared());
    const mounted = vi.fn();
    function PrivateContent() {
      useEffect(mounted, []);
      return <div>Private wallet</div>;
    }
    mount(store, <ProtectedRoute redirectTo="/login?redirect=%2Fwallet"><PrivateContent /></ProtectedRoute>);
    expect(mounted).not.toHaveBeenCalled();
    expect(screen.queryByText('Private wallet')).not.toBeInTheDocument();
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/login?redirect=%2Fwallet'));
  });

  it('does not mount content for the wrong account role', async () => {
    const store = signedInStore();
    mount(store, <ProtectedRoute allowedRoles={['SUPER_ADMIN']}><div>Private admin tools</div></ProtectedRoute>);
    expect(screen.queryByText('Private admin tools')).not.toBeInTheDocument();
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/access-denied'));
  });

  it('never verifies a payment-return reference or loads checkout balances for guests', () => {
    const store = createStore();
    store.dispatch(sessionCleared());
    const get = vi.spyOn(api, 'get');
    mount(store, <><WalletPage /><CheckoutPage /></>);
    expect(get).not.toHaveBeenCalled();
  });

  it('refuses wallet, transaction and verification thunks when signed out', async () => {
    const store = createStore();
    const get = vi.spyOn(api, 'get');
    await store.dispatch(fetchWallet());
    await store.dispatch(fetchTransactions());
    await store.dispatch(verifyTopUp('payment-return'));
    expect(get).not.toHaveBeenCalled();
  });

  it('clears wallet data on sign-out even before the logout API responds', async () => {
    const store = signedInStore();
    vi.spyOn(api, 'get').mockResolvedValue({ data: { data: { balance: '12500' } } });
    await store.dispatch(fetchWallet());
    const response = deferred<{ data: unknown }>();
    vi.spyOn(api, 'post').mockReturnValue(response.promise);
    const request = store.dispatch(logout());
    expect(store.getState().wallet.wallet).toBeNull();
    expect(store.getState().auth.isAuthenticated).toBe(false);
    response.resolve({ data: {} });
    await request;
  });

  it('ignores an in-flight wallet response after sign-out', async () => {
    const store = signedInStore();
    const response = deferred<{ data: { data: { balance: string } } }>();
    vi.spyOn(api, 'get').mockReturnValue(response.promise);
    const request = store.dispatch(fetchWallet());
    store.dispatch(sessionCleared());
    response.resolve({ data: { data: { balance: '99999' } } });
    await request;
    expect(store.getState().wallet.wallet).toBeNull();
  });

  it('ignores an in-flight profile response after sign-out', async () => {
    const store = createStore();
    const response = deferred<{ data: { data: User } }>();
    vi.spyOn(api, 'get').mockReturnValue(response.promise);
    const request = store.dispatch(fetchProfile());
    store.dispatch(sessionCleared());
    response.resolve({ data: { data: user } });
    await request;
    expect(store.getState().auth.isAuthenticated).toBe(false);
    expect(store.getState().auth.user).toBeNull();
  });

  it('does not clear a newer account when an older logout finishes', async () => {
    setTokens('old-access', 'old-refresh');
    const store = signedInStore();
    const response = deferred<{ data: unknown }>();
    vi.spyOn(api, 'post').mockReturnValue(response.promise);
    const request = store.dispatch(logout());
    store.dispatch(login.fulfilled({ user: { ...user, id: 42 }, redirectTo: '/dashboard' }, 'new-login', { email: 'new@example.test', password: 'unused' }));
    response.resolve({ data: {} });
    await request;
    expect(store.getState().auth.user?.id).toBe(42);
    expect(store.getState().auth.isAuthenticated).toBe(true);
  });

});
