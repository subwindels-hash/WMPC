import { configureStore } from '@reduxjs/toolkit';
import { Provider } from 'react-redux';
import { render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import NotificationBell from '@/components/notifications/NotificationBell';

const mocks = vi.hoisted(() => ({ get: vi.fn().mockResolvedValue({ data: { data: [], meta: { unread: 0 } } }) }));
vi.mock('@/lib/api', () => ({ default: { get: mocks.get, put: vi.fn() } }));

function mount(authenticated: boolean) {
  const state = {
    auth: { isAuthenticated: authenticated, user: authenticated ? { id: 1, firstName: 'Test' } : null },
    notifications: { items: [], unread: 0 },
  };
  const store = configureStore({ reducer: () => state });
  return render(<Provider store={store}><NotificationBell /></Provider>);
}

describe('notification header for guests', () => {
  it('does not request private notifications or redirect on mount', () => {
    mocks.get.mockClear();
    mount(false);
    expect(screen.getByRole('link', { name: 'Sign in for notifications' })).toHaveAttribute('href', '/login?redirect=%2Fnotification-center');
    expect(mocks.get).not.toHaveBeenCalled();
  });

  it('continues to load notifications for a verified user', async () => {
    mocks.get.mockClear();
    mount(true);
    await waitFor(() => expect(mocks.get).toHaveBeenCalledWith('/notifications'));
    expect(screen.getByRole('button', { name: 'Notifications' })).toBeInTheDocument();
  });
});
