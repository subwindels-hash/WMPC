// Session 4 — Storefront, homepage, store settings & cart types.

import { Product } from './product.types';

export type HomepageTemplate = 'CLASSIC' | 'MINIMAL' | 'BOLD' | 'EDITORIAL' | 'DEALS' | 'MARKETPLACE' | 'ENTERPRISE' | 'COMMERCE' | 'SOURCING' | 'B2B' | 'CHRISTMAS';

export interface Homepage {
  id: number;
  name: string;
  template: HomepageTemplate;
  config: Record<string, unknown> | null;
  /** Published Homepage Builder layout (Marketplace template only). */
  layout?: import('@/components/homepage-builder/types').PublishedLayout;
  is_active: boolean;
  is_default: boolean;
  is_archived?: boolean;
  updated_at?: string;
}

export type StoreSettingCategoryKey =
  | 'CUSTOM_DOMAIN'
  | 'GENERAL'
  | 'CHARGES'
  | 'PROFILE'
  | 'EMAIL_PREFERENCES'
  | 'CURRENCY'
  | 'DELIVERY'
  | 'STORE_DESIGN'
  | 'SUPPORT_CHANNELS'
  | 'LEGAL_PAGES'
  | 'PAYOUT'
  | 'PASSWORD';

export interface VendorStoreSettings {
  vendorId: number;
  categories: Record<StoreSettingCategoryKey, Record<string, unknown>>;
  updatedAt: string;
}

export interface StorefrontFeedMeta {
  shuffled?: boolean;
}

export type StorefrontProduct = Product;

// ---- Cart (client-side; server cart_sessions land in Session 8) ----

/** Colour / size / weight the buyer chose for a product. */
export interface SelectedOptions {
  variationId?: number;
  color?: string;
  size?: string;
  weight?: string;
}

export interface CartItem {
  licenseRevisionId?: number;
  productId: number;
  vendorId: number;
  vendorName: string;
  name: string;
  slug?: string;
  price: number; // unit price (includes any weight premium)
  quantity: number;
  image?: string;
  maxStock?: number;
  /** Options chosen on the product page; a product can appear once per option choice. */
  options?: SelectedOptions;
  isDemo?: boolean;
  minOrderQty?: number;
}

export interface CartVendorGroup {
  vendorId: number;
  vendorName: string;
  items: CartItem[];
  subtotal: number;
  discountShare?: number; // Session 6 — proportional coupon discount applied at checkout
}

// Detected/manual customer location (geo-filter seam for Session 10).
export interface CustomerLocation {
  country?: string;
  state?: string;
  city?: string;
  countryId?: number;
  stateId?: number;
  cityId?: number;
  source?: 'geo' | 'manual' | 'profile';
}
