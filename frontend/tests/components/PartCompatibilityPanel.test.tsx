import { render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import Compatibility from '@/components/mobility/Compatibility';

const get = vi.hoisted(() => vi.fn());
vi.mock('@/lib/api', () => ({ default: { get } }));

describe('Compatibility panel', () => {
  beforeEach(() => get.mockReset());

  it.each([[[]], [null], [{}], ['<html>']])('renders nothing for a non-parts response (%j)', async (data) => {
    get.mockResolvedValue({ data: { data } });
    const { container } = render(<Compatibility productId={1} />);
    await waitFor(() => expect(get).toHaveBeenCalled());
    await Promise.resolve();
    expect(container).toBeEmptyDOMElement();
  });

  it('shows fitment and delivery facts for a part', async () => {
    get.mockResolvedValue({ data: { data: { vendorId: 7, universalFit: true, shippingAvailable: true, deliveryLocation: 'Lagos', fitments: [] } } });
    render(<Compatibility productId={1} />);
    expect(await screen.findByText(/universal fit/)).toBeInTheDocument();
  });
});
