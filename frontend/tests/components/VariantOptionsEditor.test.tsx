import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import VariantOptionsPicker from '@/components/products/VariantOptionsPicker';
import VariantOptionsEditor, { draftToOptions, emptyVariantDraft } from '@/components/products/VariantOptionsEditor';

const DEF = {
  colors: ['Red', 'Blue'],
  sizes: ['M'],
  weights: [{ label: '5 kg', kg: 5, priceAdjustment: 2500 }],
};

describe('VariantOptionsPicker', () => {
  it('lets the buyer pick each option group and shows the weight charge', () => {
    const onChange = vi.fn();
    render(<VariantOptionsPicker definition={DEF} value={{}} onChange={onChange} currency="NGN" />);
    expect(screen.getByRole('radio', { name: /Red/ })).toBeTruthy();
    expect(screen.getByRole('radio', { name: /5 kg/ }).textContent).toContain('5 kg');
    fireEvent.click(screen.getByRole('radio', { name: 'Blue' }));
    expect(onChange).toHaveBeenCalledWith({ color: 'Blue' });
  });

  it('renders nothing for a product without options', () => {
    const { container } = render(<VariantOptionsPicker definition={null} value={{}} onChange={() => {}} />);
    expect(container.textContent).toBe('');
  });
});

describe('draftToOptions', () => {
  it('turns comma lists and weight rows into the stored shape', () => {
    const { options, error } = draftToOptions({
      colors: 'Red, Blue, Red',
      sizes: 'S, M',
      weights: [{ label: '5 kg', kg: '5', extra: '2500' }, { label: '', kg: '', extra: '' }],
    });
    expect(error).toBeUndefined();
    expect(options).toEqual({
      colors: ['Red', 'Blue'],
      sizes: ['S', 'M'],
      weights: [{ label: '5 kg', kg: 5, priceAdjustment: 2500 }],
    });
  });

  it('returns null when nothing is offered', () => {
    expect(draftToOptions(emptyVariantDraft)).toEqual({ options: null });
  });

  it('rejects a weight without a valid kg value', () => {
    expect(draftToOptions({ colors: '', sizes: '', weights: [{ label: '5 kg', kg: '', extra: '' }] }).error).toMatch(/kg/);
  });

  it('rejects a negative extra price', () => {
    expect(draftToOptions({ colors: 'Red', sizes: '', weights: [{ label: '1 kg', kg: '1', extra: '-5' }] }).error).toMatch(/Extra/);
  });
});

describe('VariantOptionsEditor', () => {
  it('shows the weight extra price field for each weight row', () => {
    render(
      <VariantOptionsEditor
        value={{ colors: '', sizes: '', weights: [{ label: '5 kg', kg: '5', extra: '' }] }}
        onChange={() => {}}
      />,
    );
    expect(screen.getByLabelText('Weight 1 extra price')).toBeTruthy();
  });
});
