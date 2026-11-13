import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import OtherSellers from '@/components/products/OtherSellers';
import type { ProductOffer } from '@/types/product.types';

// Other sellers is a real comparison of verified matches. It must never show
// an offer the server did not return, and an empty or failed lookup says so.

const mocks = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock('@/lib/api', () => ({ default: mocks }));

const offer = (over: Partial<ProductOffer> = {}): ProductOffer => ({
  id: 30, name: 'Same headphones', slug: 'same', match: 'GTIN',
  vendor: { id: 8, business_name: 'Lagos Audio Hub', is_verified: true },
  condition: 'NEW', currency: 'NGN', price: 95000, list_price: 110000, stock: 2, in_stock: true,
  has_variations: false, image: null, average_rating: 4.5, rating_count: 12,
  shipping_options: [{ zone: 'national', base_rate: 2500, per_kg_rate: 0, free_threshold: 50000, delivery_min: 2, delivery_max: 5 }],
  ...over,
});

beforeEach(() => mocks.get.mockReset());

describe('OtherSellers', () => {
  it('shows each verified match as its own seller row with price, stock and delivery terms', async () => {
    mocks.get.mockResolvedValue({ data: { data: [offer(), offer({ id: 31, vendor: { id: 9, business_name: 'Abuja Sound', is_verified: false }, match: 'BRAND_MODEL', price: 99000, list_price: 99000, stock: 0, in_stock: false, shipping_options: [] })] } });
    render(<OtherSellers productId={9} currentPrice={100000} />);
    const rows = await screen.findAllByTestId('other-seller-row');
    expect(mocks.get).toHaveBeenCalledWith('/products/9/offers');
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveTextContent('Lagos Audio Hub');
    expect(rows[0]).toHaveTextContent('Verified seller');
    expect(rows[0]).toHaveTextContent('Same barcode (GTIN)');
    expect(rows[0]).toHaveTextContent('Lower than this listing');
    expect(rows[0]).toHaveTextContent('Only 2 left');
    expect(rows[1]).toHaveTextContent('Same brand & model number');
    expect(rows[1]).toHaveTextContent('Out of stock');
    expect(rows[1]).toHaveTextContent('Confirmed at checkout');
    expect(screen.getByRole('link', { name: 'View offer from Lagos Audio Hub — Same headphones' })).toHaveAttribute('href', '/products/30');
    expect(screen.getByRole('link', { name: 'Lagos Audio Hub' })).toHaveAttribute('href', '/stores/8');
  });

  it('states honestly when no identical product is offered elsewhere', async () => {
    mocks.get.mockResolvedValue({ data: { data: [] } });
    render(<OtherSellers productId={9} currentPrice={100000} />);
    expect(await screen.findByTestId('no-other-sellers')).toHaveTextContent('No other WMPC seller currently lists an identical product');
    expect(screen.queryAllByTestId('other-seller-row')).toHaveLength(0);
  });

  it('shows a retry, not an empty list, when the lookup fails', async () => {
    mocks.get.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({ data: { data: [offer()] } });
    render(<OtherSellers productId={9} currentPrice={null} />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Other sellers could not be loaded right now.');
    expect(screen.queryByTestId('no-other-sellers')).not.toBeInTheDocument();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Retry other sellers' })); });
    await waitFor(() => expect(screen.getAllByTestId('other-seller-row')).toHaveLength(1));
  });

  it('rejects a malformed response rather than rendering it', async () => {
    mocks.get.mockResolvedValue({ data: { data: { offers: 'nope' } } });
    render(<OtherSellers productId={9} currentPrice={null} />);
    expect(await screen.findByRole('alert')).toBeInTheDocument();
  });
});
