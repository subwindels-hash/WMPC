import cartReducer, {
  addToCart,
  clearCart,
  groupCartByVendor,
  removeFromCart,
  selectCartCount,
  selectCartTotal,
  setQuantity,
} from '../src/store/cartSlice';

describe('cart slice — single WMPC cart semantics', () => {
  const base = {
    productId: 7,
    vendorId: 9,
    vendorName: 'Gadget World',
    name: 'Samsung Galaxy S24 Ultra',
    price: 1250000,
    quantity: 1,
  };

  it('adds items and groups by vendor', () => {
    let state = cartReducer(undefined, { type: '@@init' });
    state = cartReducer(state, addToCart(base));
    state = cartReducer(
      state,
      addToCart({
        productId: 8,
        vendorId: 10,
        vendorName: 'StyleHub Lagos',
        name: 'Leather Bag',
        price: 120000,
        quantity: 2,
      })
    );
    expect(state.items).toHaveLength(2);
    expect(selectCartCount(state.items)).toBe(3);
    expect(selectCartTotal(state.items)).toBe(1250000 + 240000);
    const groups = groupCartByVendor(state.items);
    expect(groups).toHaveLength(2);
  });

  it('increments quantity for the same product', () => {
    let state = cartReducer(undefined, { type: '@@init' });
    state = cartReducer(state, addToCart(base));
    state = cartReducer(state, addToCart({ ...base, quantity: 1 }));
    expect(state.items[0].quantity).toBe(2);
  });

  it('removes and clears', () => {
    let state = cartReducer(undefined, { type: '@@init' });
    state = cartReducer(state, addToCart(base));
    state = cartReducer(state, setQuantity({ productId: 7, quantity: 0 }));
    expect(state.items).toHaveLength(0);
    state = cartReducer(state, addToCart(base));
    state = cartReducer(state, removeFromCart(7));
    expect(state.items).toHaveLength(0);
    state = cartReducer(state, addToCart(base));
    state = cartReducer(state, clearCart());
    expect(state.items).toHaveLength(0);
  });
});
