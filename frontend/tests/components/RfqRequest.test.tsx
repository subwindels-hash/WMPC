import { configureStore } from '@reduxjs/toolkit';
import { Provider } from 'react-redux';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { store as applicationStore } from '@/store';
import RfqRequest from '@/components/marketplace-home/RfqRequest';

vi.mock('@/lib/api', () => ({ default: { get: vi.fn(), post: vi.fn() } }));

function mount(authenticated: boolean) {
  const initial = applicationStore.getState();
  const state = { ...initial, auth: { ...initial.auth, isAuthenticated: authenticated } };
  const store = configureStore({ reducer: () => state });
  return render(<Provider store={store}><RfqRequest /></Provider>);
}

describe('homepage RFQ dropdown (same form as the B2B theme)', () => {
  beforeEach(() => window.localStorage.clear());

  it('is a collapsible section titled RFQ · Request for Quotation', () => {
    const { container } = mount(false);
    const details = container.querySelector('details');
    expect(details).not.toBeNull();
    expect(details?.open).toBe(false);
    expect(screen.getAllByText('RFQ · Request for Quotation').length).toBeGreaterThan(0);
  });

  it('shows the benefits and the request form', () => {
    mount(false);
    expect(screen.getByText('Need Something Custom?')).toBeTruthy();
    expect(screen.getByText('Matched to eligible published suppliers')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Save request draft' })).toBeTruthy();
  });

  it('saves a guest draft on this device', () => {
    mount(false);
    fireEvent.change(screen.getByLabelText(/Product name/), { target: { value: 'School uniforms' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save request draft' }));
    const drafts = JSON.parse(window.localStorage.getItem('wmpc:rfq-drafts') ?? '[]');
    expect(drafts[0].productName).toBe('School uniforms');
  });
});
