/** Shared mobile types — mirror web contracts, never invent parallel models. */

export type RoleName = 'SUPER_ADMIN' | 'ADMIN' | 'VENDOR' | 'CUSTOMER' | 'DELIVERY';

export interface User {
  id: number;
  email: string;
  firstName: string;
  lastName: string;
  phone?: string;
  avatarUrl?: string;
  roleName: RoleName;
  accountStatus: string;
  emailVerified?: boolean;
  twoFactorEnabled?: boolean;
  vendorProfile?: {
    id: number;
    vendorType: string;
    businessName: string;
    isVerified: boolean;
    logoUrl?: string;
  } | null;
}

export interface ProductCategory {
  id: number;
  name: string;
  slug: string;
  icon?: string;
  image?: string;
}

export interface Product {
  id: number;
  vendor_id: number;
  category_id?: number | null;
  name: string;
  slug: string;
  description?: string | null;
  price: string | number;
  currency: string;
  status: string;
  stock: number;
  images?: { images?: string[] } | string[] | null;
  tags?: string[];
  average_rating?: string | number;
  rating_count?: number;
  sales_count?: number;
  product_type?: string;
  category?: ProductCategory | null;
  vendor?: {
    id?: number;
    vendor_profile?: { business_name?: string; is_verified?: boolean; logo_url?: string | null };
  };
  display_price?: number | null;
  flash_sale?: { price: number; ends_at: string; stock_remaining: number | null } | null;
  has_360?: boolean;
  has_3d?: boolean;
  media_360?: string[];
  model_3d_url?: string | null;
  created_at?: string;
}

export interface CartItem {
  productId: number;
  vendorId: number;
  vendorName: string;
  name: string;
  slug?: string;
  price: number;
  image?: string;
  quantity: number;
  maxStock?: number;
  variantKey?: string;
}

export interface HomeLiveStream {
  id: number;
  title: string;
  status: string;
  viewer_count: number;
  thumbnail_url?: string | null;
  vendor?: {
    id?: number;
    vendor_profile?: { business_name?: string; logo_url?: string | null; is_verified?: boolean };
  };
}

export interface HomeAnnouncement {
  id: number;
  title: string;
  message: string;
  icon?: string;
  created_at?: string;
  cta_destination?: string;
  internal_url?: string;
}

export interface HomeVendor {
  id: number;
  name: string;
  /** null when the vendor has no reviews yet — never defaulted to a number. */
  rating: number | null;
  reviews: number;
  logo?: string | null;
  initials: string;
  isVerified?: boolean;
}

export interface OrderSummary {
  id: number;
  order_number: string;
  status: string;
  total_amount: string | number;
  currency: string;
  created_at: string;
  vendor?: { vendor_profile?: { business_name?: string } };
  items_count?: number;
}

export interface WalletSummary {
  balance: number | string;
  available_balance?: number | string;
  pending_balance?: number | string;
  currency?: string;
}

export interface WalletTransaction {
  id: number;
  type: string;
  amount: string | number;
  balance_after?: string | number;
  description?: string;
  created_at: string;
}

export interface PlatformFeatures {
  [key: string]: boolean | { enabled?: boolean; status?: string };
}

export type ProductType =
  | 'PHYSICAL'
  | 'DIGITAL'
  | 'SERVICE'
  | 'FOOD'
  | 'TICKET'
  | 'COURSE'
  | 'SUBSCRIPTION'
  | 'BOOKING'
  | 'BUNDLE'
  | 'MEMBERSHIP'
  | 'STREAM'
  | 'COMMUNITY'
  | 'GENERAL';
