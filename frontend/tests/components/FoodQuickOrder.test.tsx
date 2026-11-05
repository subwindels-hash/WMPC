import { configureStore } from '@reduxjs/toolkit';
import { Provider } from 'react-redux';
import { render, screen, waitFor } from '@testing-library/react';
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

    expect(await screen.findByRole('heading', { name: 'Food vendors · Quick food order' })).toBeVisible();
    expect(screen.getByRole('heading', { name: /Abuja Grill House/ })).toBeVisible();
    expect(screen.getByText('Grills · Nigerian')).toBeVisible();
    expect(screen.getByText('15 min prep')).toBeVisible(); // Only the published prep time, not an invented delivery ETA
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

  it('shows an honest empty state without sample kitchens or quick-add actions', async () => {
    vi.spyOn(api, 'get').mockResolvedValue({ data: { data: { vendors: [] } } } as never);
    mount(<FoodQuickOrder limit={4} />);
    expect(await screen.findByText(/No published food menus/)).toBeVisible();
    expect(screen.queryByText('Mama Nkechi Kitchen')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Add .* to cart$/ })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'View all food vendors' })).toHaveAttribute('href', '/food-vendors');
  });

  it('shows a retryable API error and recovers with real vendors', async () => {
    const get = vi.spyOn(api, 'get').mockRejectedValueOnce(new Error('network down')).mockResolvedValueOnce({ data: { data: [liveVendor] } } as never);
    mount(<FoodQuickOrder limit={2} />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Food vendors are temporarily unavailable');
    expect(screen.queryByText('Mama Nkechi Kitchen')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Retry food vendors' }));
    expect(await screen.findByRole('heading', { name: /Abuja Grill House/ })).toBeVisible();
    expect(get).toHaveBeenLastCalledWith('/food/vendors', expect.objectContaining({ params: { limit: 2 }, signal: expect.any(AbortSignal) }));
  });

  it('does not offer quick-add for closed kitchens or invalid/sold-out dishes', async () => {
    const get = vi.spyOn(api, 'get').mockResolvedValue({ data: { data: [ { ...liveVendor, isOpen: false } ] } } as never);
    const store = mount(<FoodQuickOrder />);
    await screen.findByRole('heading', { name: /Abuja Grill House/ });
    expect(screen.queryByRole('button', { name: /^Add / })).not.toBeInTheDocument();
    expect(store.getState().cart.items).toHaveLength(0);
    expect(get).toHaveBeenCalled();
  });

  it('filters sample/invalid vendors and rejects invalid dish prices or IDs', async () => {
    vi.spyOn(api, 'get').mockResolvedValue({ data: { data: [
      { ...liveVendor, id: -1, sample: true },
      { ...liveVendor, dishes: [ { ...liveVendor.dishes[0], productId: -1 }, { ...liveVendor.dishes[0], price: NaN }, { ...liveVendor.dishes[1] } ] },
    ] } } as never);
    mount(<FoodQuickOrder />);
    // Owner decision: demo kitchens stay visible on the homepage rail, labelled DEMO.
    // The demo vendor (id -1) is never quick-addable, and the live vendor has no valid quick dish.
    await waitFor(() => expect(screen.getAllByRole('heading', { name: /Abuja Grill House/ })).toHaveLength(2));
    expect(screen.getAllByRole('heading', { name: /DEMO/ })).toHaveLength(1);
    expect(screen.queryByRole('button', { name: /^Add / })).not.toBeInTheDocument();
  });
});
