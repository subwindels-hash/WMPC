import { configureStore } from '@reduxjs/toolkit';
import { Provider } from 'react-redux';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import cartReducer from '@/store/cartSlice';
import FoodVendorCard from '@/components/food/FoodVendorCard';
import type { FoodVendor } from '@/components/food/food.types';

vi.mock('next/image', () => ({
  default: ({ src, alt }: { src: string; alt: string }) => <img src={src} alt={alt} />,
}));

const vendor: FoodVendor = {
  id: 12, name: 'Kitchen One', logo: '/kitchen-logo.png', isVerified: true,
  description: null, vendorType: 'FOOD', cuisines: ['Nigerian'], rating: 0,
  reviews: 0, prepTimeMinutes: 15, dishCount: 0, isOpen: true, dishes: [],
};

describe('food vendor cover and logo', () => {
  it.each([vendor, { ...vendor, id: -1, name: 'Sample Kitchen', logo: null, sample: true }])(
    'places the logo or initials in front of the cover for $name', (item) => {
      render(<Provider store={configureStore({ reducer: { cart: cartReducer } })}><FoodVendorCard vendor={item} /></Provider>);
      const card = screen.getByRole('article', { name: `${item.name} food vendor` });
      const logoRow = card.querySelector('.-mt-6');
      expect(logoRow).toHaveClass('relative', 'z-10');
      expect(logoRow?.parentElement?.previousElementSibling).toHaveClass('wmpc-metallic-silver');
      if (item.logo) expect(logoRow?.querySelector('img')).toHaveAttribute('src', item.logo);
      else expect(logoRow).toHaveTextContent('SK');
    },
  );
});
