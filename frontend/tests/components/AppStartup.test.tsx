import { act, render, screen } from '@testing-library/react';
import { configureStore } from '@reduxjs/toolkit';
import { Provider } from 'react-redux';
import { describe, expect, it, vi } from 'vitest';
import AppStartup from '@/components/layout/AppStartup';

function authReducer(state = { hasInitialized: false }, action: { type: string }) {
  return action.type === 'ready' ? { hasInitialized: true } : state;
}

/**
 * The startup boundary must never substitute the splash for the page.
 *
 * It used to return the loader *instead of* `children`, which meant every
 * server-rendered response was nothing but "Preparing your marketplace…" — the
 * storefront, its category tiles and its products only appeared once the client
 * bundle had executed and Redux had bootstrapped. These tests pin the corrected
 * contract: the page is always in the DOM, and the splash is an overlay that
 * covers it until the bootstrap settles.
 */
describe('application startup loading boundary', () => {
  it('keeps the page in the DOM while the startup splash is showing', () => {
    const store = configureStore({ reducer: { auth: authReducer } });
    render(
      <Provider store={store}>
        <AppStartup><p>Marketplace ready</p></AppStartup>
      </Provider>,
    );

    // Splash is visible…
    expect(screen.getByText('WMPC')).toBeInTheDocument();
    expect(screen.getByRole('status', { name: 'Preparing your marketplace…' })).toBeInTheDocument();
    expect(document.querySelector('.wmpc-loader__spinner')).toBeInTheDocument();

    // …and the real page is already rendered underneath it, which is what makes
    // it present in the server HTML instead of an empty loading screen.
    expect(screen.getByText('Marketplace ready')).toBeInTheDocument();

    act(() => { store.dispatch({ type: 'ready' }); });

    expect(screen.queryByRole('status', { name: 'Preparing your marketplace…' })).not.toBeInTheDocument();
    expect(screen.getByText('Marketplace ready')).toBeInTheDocument();
  });

  it('caps the startup splash at 800 ms while slow bootstrap continues in the background', () => {
    vi.useFakeTimers();
    try {
      const store = configureStore({ reducer: { auth: authReducer } });
      render(
        <Provider store={store}>
          <AppStartup><p>Marketplace ready</p></AppStartup>
        </Provider>,
      );

      // Content is available from the first paint, even before the cap elapses.
      expect(screen.getByText('Marketplace ready')).toBeInTheDocument();
      expect(screen.getByRole('status', { name: 'Preparing your marketplace…' })).toBeInTheDocument();

      act(() => { vi.advanceTimersByTime(800); });

      expect(screen.queryByRole('status', { name: 'Preparing your marketplace…' })).not.toBeInTheDocument();
      expect(screen.getByText('Marketplace ready')).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });
});
