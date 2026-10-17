import { configureStore } from '@reduxjs/toolkit';
import { Provider } from 'react-redux';
import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { store as applicationStore } from '@/store';
import B2BHeader from '@/components/b2b-home/B2BHeader';

const mocks = vi.hoisted(() => ({ notificationMounted: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('@/components/notifications/NotificationBell', () => ({ default: () => { mocks.notificationMounted(); return <button type="button">Notifications</button>; } }));
vi.mock('@/lib/api', () => ({ default: { get: vi.fn().mockRejectedValue(new Error('No private calls in this test')), post: vi.fn() } }));
vi.mock('next/image', () => ({ default: ({ src, alt }: { src: string; alt: string }) => <img src={src} alt={alt} /> }));

function mount(authenticated: boolean) {
  const initial = applicationStore.getState();
  const state = { ...initial, auth: { ...initial.auth, isAuthenticated: authenticated } };
  const store = configureStore({ reducer: () => state });
  return render(<Provider store={store}><B2BHeader /></Provider>);
}
beforeEach(() => mocks.notificationMounted.mockClear());
describe('public homepage notifications', () => {
  it('does not mount the private notification poller for guests', () => {
    mount(false);
    expect(mocks.notificationMounted).not.toHaveBeenCalled();
    expect(screen.getByRole('link', { name: 'Sign in for notifications' })).toHaveAttribute('href', '/login?redirect=%2Fnotification-center');
  });
  it('keeps the existing notification component for signed-in buyers', () => {
    mount(true);
    expect(mocks.notificationMounted).toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Notifications' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Sign in for notifications' })).not.toBeInTheDocument();
  });
});
