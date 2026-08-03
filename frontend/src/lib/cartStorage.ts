// Session 4 — client-side cart persistence + detected-location storage.
//
// Cart persistence is intentionally client-side for Session 4 (the marketplace
// frontend). The server-side cart_sessions table + abandoned-cart recovery
// jobs are Session 8 (Steps 90–95) and will reuse this same shape — we do not
// stand up a parallel cart service now.
//
// The customer location is stored client-side only (localStorage), never the
// IP address — GDPR-by-design per the Location Control Module spec (Session 10).
// The server only ever sees the resolved location IDs the user chose.

import type { CartItem, CustomerLocation } from '@/types/store.types';

const CART_KEY = 'wmpc_cart_v1';
const LOCATION_KEY = 'wmpc_customer_location_v1';

export function loadCart(): CartItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(CART_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as CartItem[]) : [];
  } catch {
    return [];
  }
}

export function saveCart(items: CartItem[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(CART_KEY, JSON.stringify(items));
  } catch {
    // Quota / privacy mode — silently degrade to in-memory only.
  }
}

export function clearCartStorage(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(CART_KEY);
  } catch {
    // ignore
  }
}

export function loadCustomerLocation(): CustomerLocation | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(LOCATION_KEY);
    return raw ? (JSON.parse(raw) as CustomerLocation) : null;
  } catch {
    return null;
  }
}

export function saveCustomerLocation(loc: CustomerLocation): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LOCATION_KEY, JSON.stringify(loc));
  } catch {
    // ignore
  }
}
