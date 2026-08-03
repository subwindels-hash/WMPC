"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  type ReactNode,
} from "react";
import { getProduct } from "./products";

export type CartLine = { slug: string; qty: number };

type CartState = {
  lines: CartLine[];
  drawerOpen: boolean;
};

type Action =
  | { type: "add"; slug: string; qty?: number }
  | { type: "setQty"; slug: string; qty: number }
  | { type: "remove"; slug: string }
  | { type: "clear" }
  | { type: "openDrawer" }
  | { type: "closeDrawer" };

const STORAGE_KEY = "wmpc:cart";

function loadLines(): CartLine[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (l): l is CartLine =>
        !!l &&
        typeof l === "object" &&
        typeof (l as CartLine).slug === "string" &&
        typeof (l as CartLine).qty === "number" &&
        (l as CartLine).qty > 0
    );
  } catch {
    return [];
  }
}

function init(): CartState {
  return { lines: loadLines(), drawerOpen: false };
}

function reducer(state: CartState, action: Action): CartState {
  switch (action.type) {
    case "add": {
      const slug = action.slug;
      const qty = Math.max(1, action.qty ?? 1);
      const existing = state.lines.find((l) => l.slug === slug);
      const lines = existing
        ? state.lines.map((l) =>
            l.slug === slug ? { ...l, qty: l.qty + qty } : l
          )
        : [...state.lines, { slug, qty }];
      return { ...state, lines, drawerOpen: true };
    }
    case "setQty": {
      const qty = Math.max(0, action.qty);
      const lines =
        qty === 0
          ? state.lines.filter((l) => l.slug !== action.slug)
          : state.lines.map((l) =>
              l.slug === action.slug ? { ...l, qty } : l
            );
      return { ...state, lines };
    }
    case "remove":
      return {
        ...state,
        lines: state.lines.filter((l) => l.slug !== action.slug),
      };
    case "clear":
      return { ...state, lines: [] };
    case "openDrawer":
      return { ...state, drawerOpen: true };
    case "closeDrawer":
      return { ...state, drawerOpen: false };
    default:
      return state;
  }
}

export type CartContextValue = {
  lines: CartLine[];
  count: number;
  subtotal: number;
  drawerOpen: boolean;
  add: (slug: string, qty?: number) => void;
  setQty: (slug: string, qty: number) => void;
  remove: (slug: string) => void;
  clear: () => void;
  openDrawer: () => void;
  closeDrawer: () => void;
};

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, undefined, init);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state.lines));
    } catch {
      // storage unavailable — cart still works in memory
    }
  }, [state.lines]);

  const add = useCallback(
    (slug: string, qty?: number) => dispatch({ type: "add", slug, qty }),
    []
  );
  const setQty = useCallback(
    (slug: string, qty: number) => dispatch({ type: "setQty", slug, qty }),
    []
  );
  const remove = useCallback(
    (slug: string) => dispatch({ type: "remove", slug }),
    []
  );
  const clear = useCallback(() => dispatch({ type: "clear" }), []);
  const openDrawer = useCallback(() => dispatch({ type: "openDrawer" }), []);
  const closeDrawer = useCallback(() => dispatch({ type: "closeDrawer" }), []);

  const value = useMemo<CartContextValue>(() => {
    const subtotal = state.lines.reduce((sum, line) => {
      const product = getProduct(line.slug);
      return sum + (product ? product.price * line.qty : 0);
    }, 0);

    return {
      lines: state.lines,
      count: state.lines.reduce((n, l) => n + l.qty, 0),
      subtotal,
      drawerOpen: state.drawerOpen,
      add,
      setQty,
      remove,
      clear,
      openDrawer,
      closeDrawer,
    };
  }, [state, add, setQty, remove, clear, openDrawer, closeDrawer]);

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart must be used inside <CartProvider>");
  return ctx;
}

export const FREE_SHIPPING_THRESHOLD = 75;
export const SHIPPING_FLAT = 6.99;
export const TAX_RATE = 0.075;

export function shippingFor(subtotal: number): number {
  if (subtotal <= 0) return 0;
  return subtotal >= FREE_SHIPPING_THRESHOLD ? 0 : SHIPPING_FLAT;
}

export function totalsFor(subtotal: number) {
  const shipping = shippingFor(subtotal);
  const tax = Math.round(subtotal * TAX_RATE * 100) / 100;
  const total = Math.round((subtotal + shipping + tax) * 100) / 100;
  return { shipping, tax, total };
}
