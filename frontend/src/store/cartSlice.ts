import { createSlice, createAsyncThunk, PayloadAction } from '@reduxjs/toolkit';
import type { CartItem, CartVendorGroup } from '@/types/store.types';
import { loadCart, saveCart, clearCartStorage } from '@/lib/cartStorage';

// ============================================================
// Session 4 — Cart slice (client-side)
// Multi-vendor aware: items are grouped by vendor for checkout splitting.
// Persisted to localStorage (cart_sessions persistence is Session 8).
// ============================================================

interface CartState {
  items: CartItem[];
  open: boolean; // drawer/sheet visibility (UI affordance)
}

const initialState: CartState = {
  items: loadCart(),
  open: false,
};

function persist(items: CartItem[]) {
  saveCart(items);
}

interface AddItemPayload {
  productId: number;
  vendorId: number;
  vendorName: string;
  name: string;
  slug?: string;
  price: number;
  image?: string;
  maxStock?: number;
  quantity?: number;
}

export const cartSlice = createSlice({
  name: 'cart',
  initialState,
  reducers: {
    hydrateCart(state) {
      state.items = loadCart();
    },
    addToCart(state, action: PayloadAction<AddItemPayload>) {
      const { productId, quantity = 1, maxStock } = action.payload;
      const existing = state.items.find((i) => i.productId === productId);
      if (existing) {
        const next = existing.quantity + quantity;
        existing.quantity = maxStock ? Math.min(maxStock, next) : next;
      } else {
        state.items.push({
          productId,
          vendorId: action.payload.vendorId,
          vendorName: action.payload.vendorName,
          name: action.payload.name,
          slug: action.payload.slug,
          price: action.payload.price,
          image: action.payload.image,
          maxStock,
          quantity: maxStock ? Math.min(maxStock, quantity) : quantity,
        });
      }
      state.open = true;
      persist(state.items);
    },
    setQuantity(state, action: PayloadAction<{ productId: number; quantity: number }>) {
      const item = state.items.find((i) => i.productId === action.payload.productId);
      if (!item) return;
      const qty = Math.max(1, action.payload.quantity);
      item.quantity = item.maxStock ? Math.min(item.maxStock, qty) : qty;
      persist(state.items);
    },
    incrementItem(state, action: PayloadAction<number>) {
      const item = state.items.find((i) => i.productId === action.payload);
      if (!item) return;
      const next = item.quantity + 1;
      item.quantity = item.maxStock ? Math.min(item.maxStock, next) : next;
      persist(state.items);
    },
    decrementItem(state, action: PayloadAction<number>) {
      const item = state.items.find((i) => i.productId === action.payload);
      if (!item) return;
      item.quantity = Math.max(1, item.quantity - 1);
      persist(state.items);
    },
    removeItem(state, action: PayloadAction<number>) {
      state.items = state.items.filter((i) => i.productId !== action.payload);
      persist(state.items);
    },
    clearCart(state) {
      state.items = [];
      clearCartStorage();
    },
    setCartOpen(state, action: PayloadAction<boolean>) {
      state.open = action.payload;
    },
  },
});

export const {
  hydrateCart,
  addToCart,
  setQuantity,
  incrementItem,
  decrementItem,
  removeItem,
  clearCart,
  setCartOpen,
} = cartSlice.actions;

// ---- Selectors (pure helpers, also exported for components/tests) ----

export function selectCartCount(items: CartItem[]): number {
  return items.reduce((sum, i) => sum + i.quantity, 0);
}

export function selectCartTotal(items: CartItem[]): number {
  return items.reduce((sum, i) => sum + i.quantity * i.price, 0);
}

export function groupCartByVendor(items: CartItem[]): CartVendorGroup[] {
  const map = new Map<number, CartVendorGroup>();
  for (const item of items) {
    let group = map.get(item.vendorId);
    if (!group) {
      group = { vendorId: item.vendorId, vendorName: item.vendorName, items: [], subtotal: 0 };
      map.set(item.vendorId, group);
    }
    group.items.push(item);
    group.subtotal += item.quantity * item.price;
  }
  return Array.from(map.values());
}

export default cartSlice.reducer;
