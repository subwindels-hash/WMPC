import { configureStore } from '@reduxjs/toolkit';
import { Provider } from 'react-redux';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import cartReducer from '@/store/cartSlice';
import api from '@/lib/api';
import FoodQuickOrder from '@/components/food/FoodQuickOrder';
import type { FoodVendor } from '@/components/food/food.types';

vi.mock('next/image', () => ({
  default: ({ src, alt }: { src: string; alt: string }) => <img src={src} alt={alt} />,
}));

const liveVendor: FoodVendor = {
  id: 77,
  name: 'Abuja Grill House',
  logo: null,
  isVerified: true,
  description: 'Charcoal grills and peppered chicken.',
  vendorType: 'FOOD',
  cuisines: ['Grills', 'Nigerian'],
  rating: 4.9,
  reviews: 32,
  prepTimeMinutes: 15,
  dishCount: 2,
  isOpen: true,
  dishes: [
    { productId: 901, name: 'Peppered chicken', price: 4500, image: null, stock: 5, prepTimeMinutes: 15, spicyLevel: 2 },
    { productId: 902, name: 'Beef skewers', price: 3000, image: null, stock: 0, prepTimeMinutes: 18, spicyLevel: 1 },
  ],
};

function mount(ui: React.ReactNode) {
  const store = configureStore({ reducer: { cart: cartReducer } });
  render(<Provider store={store}>{ui}</Provider>);
  return store;
}

describe('homepage food vendors — quick order', () => {
  it('lists live kitchens and adds an available dish to the shared cart', async () => {
    vi.spyOn(api, 'get').mockResolvedValue({ data: { data: { vendors: [liveVendor] } } } as never);
    const store = mount(<FoodQuickOrder limit={4} />);

    expect(await screen.findByRole('heading', { name: 'Food vendors near you' })).toBeVisible();
    expect(screen.getByRole('heading', { name: /Abuja Grill House/ })).toBeVisible();
    expect(screen.getByText('Grills · Nigerian')).toBeVisible();
    expect(screen.getByText('⏱ 25 min')).toBeVisible(); // 15 min prep + 10 min delivery
    expect(screen.getByRole('link', { name: /Abuja Grill House/ })).toHaveAttribute('href', '/stores/77');
    // Compact Live-Now-style rail: no dish rows on the homepage.
    expect(screen.queryByText('Peppered chicken')).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Add Peppered chicken to cart' }));

    const items = store.getState().cart.items;
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ productId: 901, vendorId: 77, vendorName: 'Abuja Grill House', price: 4500, quantity: 1 });

    // Sold-out dishes never offer a quick-add control.
    expect(screen.queryByRole('button', { name: 'Add Beef skewers to cart' })).not.toBeInTheDocument();
  });

  it('falls back to sample kitchens, clearly labelled and not orderable, when no live vendors exist', async () => {
    vi.spyOn(api, 'get').mockResolvedValue({ data: { data: { vendors: [] } } } as never);
    mount(<FoodQuickOrder limit={4} />);

    expect(await screen.findByText('Mama Nkechi Kitchen')).toBeVisible();
    expect(screen.getByText('Suya Republic')).toBeVisible();
    expect(screen.queryByRole('button', { name: /^Add .* to cart$/ })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'View all food vendors' })).toHaveAttribute('href', '/food');
    expect(screen.getByRole('link', { name: /Mama Nkechi Kitchen/ })).toHaveAttribute('href', '/food');
    expect(screen.getByText(/These are sample kitchens/)).toBeVisible();
    // The strip shows all four sample kitchens without any dish list.
    expect(screen.queryByText('Jollof rice & grilled chicken')).not.toBeInTheDocument();
  });

  it('keeps the sample kitchens when the food API is unreachable', async () => {
    vi.spyOn(api, 'get').mockRejectedValue(new Error('network down'));
    mount(<FoodQuickOrder limit={2} />);

    expect(await screen.findByText('Mama Nkechi Kitchen')).toBeVisible();
    expect(screen.queryByText('Green Bowl Abuja')).not.toBeInTheDocument(); // limit respected
  });
});
