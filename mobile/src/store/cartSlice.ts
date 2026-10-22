import { createAsyncThunk, createSlice, PayloadAction } from "@reduxjs/toolkit";
import { clearCartStorage, loadCartJson, saveCartJson } from "../api/storage";
import type { CartItem, SelectedOptions } from "../types";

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

function optionsKey(options?: SelectedOptions): string {
  if (!options) return "";
  return [options.color ?? "", options.size ?? "", options.weight ?? ""].join(
    "|",
  );
}

export const hydrateCart = createAsyncThunk("cart/hydrate", async () => {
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
  name: "cart",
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
        options?: SelectedOptions;
      }>,
    ) {
      const { productId, quantity = 1, maxStock, options } = action.payload;
      const existing = state.items.find(
        (item) =>
          item.productId === productId &&
          optionsKey(item.options) === optionsKey(options),
      );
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
          maxStock,
          quantity: maxStock ? Math.min(maxStock, quantity) : quantity,
          ...(options && Object.values(options).some(Boolean)
            ? { options }
            : {}),
        });
      }
      void persist(state.items);
    },
    setQuantity(
      state,
      action: PayloadAction<{
        productId: number;
        options?: SelectedOptions;
        quantity: number;
      }>,
    ) {
      const item = state.items.find(
        (line) =>
          line.productId === action.payload.productId &&
          optionsKey(line.options) === optionsKey(action.payload.options),
      );
      if (!item) return;
      if (action.payload.quantity <= 0) {
        state.items = state.items.filter((line) => line !== item);
      } else {
        item.quantity = item.maxStock
          ? Math.min(item.maxStock, action.payload.quantity)
          : action.payload.quantity;
      }
      void persist(state.items);
    },
    removeFromCart(
      state,
      action: PayloadAction<
        number | { productId: number; options?: SelectedOptions }
      >,
    ) {
      const payload = action.payload;
      if (typeof payload === "number") {
        state.items = state.items.filter((item) => item.productId !== payload);
      } else {
        state.items = state.items.filter(
          (item) =>
            !(
              item.productId === payload.productId &&
              optionsKey(item.options) === optionsKey(payload.options)
            ),
        );
      }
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
    builder.addCase(hydrateCart.rejected, (state) => {
      state.hydrated = true;
    });
  },
});

export const { addToCart, setQuantity, removeFromCart, clearCart } =
  cartSlice.actions;

export function selectCartTotal(items: CartItem[]): number {
  return items.reduce((sum, item) => sum + item.price * item.quantity, 0);
}

export function selectCartCount(items: CartItem[]): number {
  return items.reduce((sum, item) => sum + item.quantity, 0);
}

export default cartSlice.reducer;
