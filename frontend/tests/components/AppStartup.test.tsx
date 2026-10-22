import { act, render, screen } from '@testing-library/react';
import { configureStore } from '@reduxjs/toolkit';
import { Provider } from 'react-redux';
import { describe, expect, it, vi } from 'vitest';
import AppStartup from '@/components/layout/AppStartup';

function authReducer(state = { hasInitialized: false }, action: { type: string }) {
  return action.type === 'ready' ? { hasInitialized: true } : state;
}

describe('application startup loading boundary', () => {
  it('shows the animated WMPC ring during real initialization and reveals content immediately when ready', () => {
    const store = configureStore({ reducer: { auth: authReducer } });
    render(
      <Provider store={store}>
        <AppStartup><p>Marketplace ready</p></AppStartup>
      </Provider>,
    );

    expect(screen.getByText('WMPC')).toBeInTheDocument();
    expect(screen.getByRole('status', { name: 'Preparing your marketplace…' })).toBeInTheDocument();
    expect(document.querySelector('.wmpc-loader__spinner')).toBeInTheDocument();
    expect(screen.queryByText('Marketplace ready')).not.toBeInTheDocument();

    act(() => { store.dispatch({ type: 'ready' }); });

    expect(screen.getByText('Marketplace ready')).toBeInTheDocument();
    expect(screen.queryByRole('status', { name: 'Preparing your marketplace…' })).not.toBeInTheDocument();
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
      expect(screen.queryByText('Marketplace ready')).not.toBeInTheDocument();

      act(() => { vi.advanceTimersByTime(800); });

      expect(screen.getByText('Marketplace ready')).toBeInTheDocument();
      expect(screen.queryByRole('status', { name: 'Preparing your marketplace…' })).not.toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });
});
