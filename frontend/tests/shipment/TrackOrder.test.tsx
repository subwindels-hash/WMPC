import { configureStore } from '@reduxjs/toolkit';
import { Provider } from 'react-redux';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import TrackOrder from '@/components/shipment/TrackOrder';
import api from '@/lib/api';

function mount(roleName = 'CUSTOMER') {
  const store = configureStore({ reducer: {
    orders: () => ({ orders: [{ id: 1 }] }),
    auth: () => ({ user: { id: 41, roleName } }),
  } });
  return render(<Provider store={store}><TrackOrder /></Provider>);
}

const shipment = { id: 10, order_id: 1, status: 'PENDING', tracking_number: 'WMPC-TRACK-1', created_at: '2026-10-17T10:00:00Z' };

describe('customer shipment tracking', () => {
  it.each([null, []])('treats missing or invalid shipment data as unavailable, not a renderable shipment (%j)', async data => {
    vi.spyOn(api, 'get').mockResolvedValue({ data: { data } });
    mount();
    expect(await screen.findByText('No shipments to track yet.')).toBeVisible();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('renders a real shipment read-only for a customer', async () => {
    vi.spyOn(api, 'get').mockResolvedValue({ data: { data: shipment } });
    mount();
    expect(await screen.findByRole('heading', { name: /WMPC-TRACK-1/ })).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Accept job' })).not.toBeInTheDocument();
  });

  it('keeps delivery workflow controls available to delivery staff', async () => {
    vi.spyOn(api, 'get').mockResolvedValue({ data: { data: shipment } });
    mount('DELIVERY');
    expect(await screen.findByRole('button', { name: 'Accept job' })).toBeVisible();
  });
});
