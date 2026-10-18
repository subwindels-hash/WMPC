import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import SampleFoodVendorPage from '@/app/food/sample/[vendorId]/page';
import { SAMPLE_FOOD_VENDORS } from '@/components/food/demoFoodVendors';

let vendorId = '-1';
vi.mock('next/navigation', () => ({ useParams: () => ({ vendorId }) }));

describe('sample food kitchen page', () => {
  it('shows the kitchen name, its dishes and a note that ordering is not open yet', () => {
    vendorId = String(SAMPLE_FOOD_VENDORS[0].id);
    render(<SampleFoodVendorPage />);
    expect(screen.getByRole('heading', { level: 1, name: SAMPLE_FOOD_VENDORS[0].name })).toBeTruthy();
    for (const dish of SAMPLE_FOOD_VENDORS[0].dishes) {
      expect(screen.getByText(dish.name)).toBeTruthy();
    }
    expect(screen.getByRole('note').textContent).toContain('Ordering opens when this kitchen goes live');
    expect(screen.getAllByRole('button', { name: 'Ordering opens soon' })[0].hasAttribute('disabled')).toBe(true);
  });

  it('shows a not-found message for an unknown kitchen', () => {
    vendorId = '-999';
    render(<SampleFoodVendorPage />);
    expect(screen.getByText('Kitchen not found')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Browse food vendors' }).getAttribute('href')).toBe('/food');
  });
});
