import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ProductTypeSelector from '@/components/products/ProductTypeSelector';

const api = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock('@/lib/api', () => ({ default: api }));

const serverCard = {
  type: 'PHYSICAL',
  name: 'Physical goods',
  icon: '📦',
  description: 'Products shipped to customers.',
  useCases: ['Goods'],
  keyFeatures: ['Inventory'],
  isActive: true,
};

beforeEach(() => api.get.mockReset());

describe('ProductTypeSelector', () => {
  it('loads active product cards through the shared API client and continues with the selected type', async () => {
    api.get.mockResolvedValue({ data: { data: [serverCard] } });
    const onContinue = vi.fn();
    render(<ProductTypeSelector onContinue={onContinue} />);

    expect(await screen.findByText('Physical goods')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Continue with Physical goods' }));
    expect(onContinue).toHaveBeenCalledWith('PHYSICAL');
    expect(api.get).toHaveBeenCalledWith('/product-types');
  });

  it('keeps the built-in fallback visible and exposes retry when the server is unavailable', async () => {
    api.get.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({ data: { data: [serverCard] } });
    render(<ProductTypeSelector />);

    expect(await screen.findByRole('alert')).toHaveTextContent(/availability may be out of date/);
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    await waitFor(() => expect(api.get).toHaveBeenCalledTimes(2));
    expect(await screen.findByText('Physical goods')).toBeInTheDocument();
  });
});
