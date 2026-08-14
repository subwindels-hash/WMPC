import { createAsyncThunk, createSlice, PayloadAction } from '@reduxjs/toolkit';
import { clearCartStorage, loadCartJson, saveCartJson } from '../api/storage';
import type { CartItem } from '../types';

interface CartState {
  items: CartItem[];
  hydrated: boolean;
}

const initialState: CartState = {
  items: [],
  hydrated: false,
};

async function persist(items: CartItem[]) {
  await saveCartJson(JSON.stringify(items));
}

export const hydrateCart = createAsyncThunk('cart/hydrate', async () => {
  const raw = await loadCartJson();
  if (!raw) return [] as CartItem[];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as CartItem[]) : [];
  } catch {
    return [] as CartItem[];
  }
});

const cartSlice = createSlice({
  name: 'cart',
  initialState,
  reducers: {
    addToCart(
      state,
      action: PayloadAction<{
        productId: number;
        vendorId: number;
        vendorName: string;
        name: string;
        slug?: string;
        price: number;
        image?: string;
        maxStock?: number;
        quantity?: number;
      }>
    ) {
      const { productId, quantity = 1, maxStock } = action.payload;
      const existing = state.items.find((i) => i.productId === productId);
      if (existing) {
        const next = existing.quantity + quantity;
        existing.quantity = maxStock ? Math.min(maxStock, next) : next;
      } else {
        state.items.push({
          productId: action.payload.productId,
          vendorId: action.payload.vendorId,
          vendorName: action.payload.vendorName,
          name: action.payload.name,
          slug: action.payload.slug,
          price: action.payload.price,
          image: action.payload.image,
          maxStock: action.payload.maxStock,
          quantity,
        });
      }
      void persist(state.items);
    },
    setQuantity(state, action: PayloadAction<{ productId: number; quantity: number }>) {
      const item = state.items.find((i) => i.productId === action.payload.productId);
      if (!item) return;
      if (action.payload.quantity <= 0) {
        state.items = state.items.filter((i) => i.productId !== action.payload.productId);
      } else {
        item.quantity = item.maxStock
          ? Math.min(item.maxStock, action.payload.quantity)
          : action.payload.quantity;
      }
      void persist(state.items);
    },
    removeFromCart(state, action: PayloadAction<number>) {
      state.items = state.items.filter((i) => i.productId !== action.payload);
      void persist(state.items);
    },
    clearCart(state) {
      state.items = [];
      void clearCartStorage();
    },
  },
  extraReducers: (builder) => {
    builder.addCase(hydrateCart.fulfilled, (state, action) => {
      state.items = action.payload;
      state.hydrated = true;
    });
  },
});

export const { addToCart, setQuantity, removeFromCart, clearCart } = cartSlice.actions;

export function selectCartTotal(items: CartItem[]): number {
  return items.reduce((s, i) => s + i.price * i.quantity, 0);
}

export function selectCartCount(items: CartItem[]): number {
  return items.reduce((s, i) => s + i.quantity, 0);
}

export function groupCartByVendor(items: CartItem[]): Array<{ vendorId: number; vendorName: string; items: CartItem[] }> {
  const map = new Map<number, { vendorId: number; vendorName: string; items: CartItem[] }>();
  for (const it of items) {
    const g = map.get(it.vendorId) ?? { vendorId: it.vendorId, vendorName: it.vendorName, items: [] };
    g.items.push(it);
    map.set(it.vendorId, g);
  }
  return Array.from(map.values());
}

export default cartSlice.reducer;
