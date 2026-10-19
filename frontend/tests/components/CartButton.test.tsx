import { configureStore } from '@reduxjs/toolkit';
import { Provider } from 'react-redux';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import CartButton from '@/components/cart/CartButton';
import cartReducer from '@/store/cartSlice';

describe('navbar cart button', () => {
  it('uses valid button markup and opens the shared cart drawer', async () => {
    const store = configureStore({ reducer: { cart: cartReducer } });
    render(<Provider store={store}><CartButton /></Provider>);

    const button = screen.getByRole('button', { name: 'Open cart' });
    expect(button.querySelector('button')).toBeNull();
    expect(store.getState().cart.open).toBe(false);

    await userEvent.click(button);

    expect(store.getState().cart.open).toBe(true);
  });
});
