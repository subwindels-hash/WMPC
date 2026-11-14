import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import VariationSelector from '@/components/products/VariationSelector';
import type { ProductVariation } from '@/types/product.types';

// A variant chooser: each option shows its own price and stock, out-of-stock
// options cannot be chosen, and the chosen option's SKU is shown.

const variations: ProductVariation[] = [
  { id: 1, sku: 'TEE-RED-M', name: 'Red / M', attributes: {}, stock: 0, price_adjustment: '0', regular_price: null, sale_price: null, image_url: null, is_active: true },
  { id: 2, sku: 'TEE-BLU-L', name: 'Blue / L', attributes: {}, stock: 3, price_adjustment: '0', regular_price: '20000', sale_price: '18000', image_url: '/images/demo-products/sony-wh-1000xm5.jpg', is_active: true },
  { id: 3, sku: null, name: 'Green / S', attributes: {}, stock: 40, price_adjustment: '500', regular_price: null, sale_price: null, image_url: null, is_active: true },
];

describe('VariationSelector', () => {
  it('lists every option with its own price and stock, disabling the out-of-stock one', () => {
    render(<VariationSelector variations={variations} selectedId={null} onSelect={vi.fn()} basePrice={20000} currency="NGN" />);
    const radios = screen.getAllByRole('radio');
    expect(radios).toHaveLength(3);
    expect(radios[0]).toBeDisabled();
    expect(radios[0]).toHaveAccessibleName(/Red \/ M, .*Out of stock/);
    expect(radios[1]).toHaveAccessibleName(/Blue \/ L, .*Only 3 left/);
    expect(radios[2]).toHaveAccessibleName(/Green \/ S, .*In stock/);
    expect(screen.getByText('Choose an option to see its price and availability.')).toBeInTheDocument();
  });

  it('reports the chosen option through its id and shows its SKU and stock', () => {
    const onSelect = vi.fn();
    const { rerender } = render(<VariationSelector variations={variations} selectedId={null} onSelect={onSelect} basePrice={20000} currency="NGN" />);
    fireEvent.click(screen.getByRole('radio', { name: /Blue \/ L/ }));
    expect(onSelect).toHaveBeenCalledWith(2);
    rerender(<VariationSelector variations={variations} selectedId={2} onSelect={onSelect} basePrice={20000} currency="NGN" />);
    expect(screen.getByRole('radio', { name: /Blue \/ L/ })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByTestId('selected-variation-facts')).toHaveTextContent('SKU TEE-BLU-L · 3 available');
  });

  it('says plainly when the chosen option has no SKU', () => {
    render(<VariationSelector variations={variations} selectedId={3} onSelect={vi.fn()} basePrice={20000} currency="NGN" />);
    expect(screen.getByTestId('selected-variation-facts')).toHaveTextContent('No SKU recorded');
  });
});
