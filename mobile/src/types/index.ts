/**
 * Shared WMPC mobile data contracts.
 *
 * These types mirror the authoritative REST payloads served by
 * `backend/src` (see `successResponse(res, data)` shapes) and the web
 * frontend's `src/types`. Mobile never invents a parallel model.
 */

export type RoleName =
  | "SUPER_ADMIN"
  | "ADMIN"
  | "CONTROL_ADMIN"
  | "VENDOR"
  | "CUSTOMER"
  | "DELIVERY";

export interface User {
  id: number;
  email: string;
  firstName: string;
  lastName: string;
  phone?: string | null;
  countryCode?: string | null;
  avatarUrl?: string | null;
  roleName: RoleName;
  accountStatus: string;
  emailVerified?: boolean;
  twoFactorEnabled?: boolean;
  vendorProfile?: {
    id: number;
    vendorType: string;
    businessName: string;
    isVerified: boolean;
    logoUrl?: string | null;
    whatAreYouSelling?: string | null;
  } | null;
}

export interface LoginResult {
  accessToken: string;
  refreshToken: string;
  user?: User;
  twoFactorRequired?: boolean;
  twoFactorUserId?: number;
}

export interface ProductCategory {
  id: number;
  name: string;
  slug: string;
  icon?: string | null;
  image_url?: string | null;
  parent_id?: number | null;
  is_active?: boolean;
  children?: ProductCategory[];
}

export interface ProductVendor {
  id?: number;
  first_name?: string;
  last_name?: string;
  vendor_profile?: {
    business_name?: string | null;
    is_verified?: boolean | null;
    logo_url?: string | null;
  } | null;
}

export interface VariantOptions {
  colors?: string[];
  sizes?: string[];
  weights?: { label: string; kg: number; priceAdjustment: number }[];
}

export interface SelectedOptions {
  variationId?: number;
  color?: string;
  size?: string;
  weight?: string;
}

export interface CatalogVendorMatch {
  id: number;
  label: string;
  name?: string;
  is_verified?: boolean;
  store_url?: string;
  product_count?: number;
  vendor_type?: string;
  what_are_you_selling?: string;
}

export interface FlashSaleInfo {
  price: number;
  ends_at: string;
  stock_remaining: number | null;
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
  tags?: string[] | null;
  average_rating?: string | number | null;
  rating_count?: number | null;
  sales_count?: number | null;
  product_type?: string | null;
  service_extension?: {
    country_id?: number | null;
    country_name?: string | null;
    state_name?: string | null;
    city_name?: string | null;
    delivery_mode?: "REMOTE" | "ONSITE" | "HYBRID" | null;
    pricing_unit?: "HOUR" | "DAY" | "WEEK" | "PROJECT" | "SESSION" | null;
  } | null;
  category?: ProductCategory | null;
  vendor?: ProductVendor | null;
  display_price?: number | string | null;
  region_price?: number | string | null;
  flash_sale?: FlashSaleInfo | null;
  variant_options?: VariantOptions | null;
  variantOptions?: VariantOptions | null;
  has_360?: boolean;
  has_3d?: boolean;
  media_360?: string[] | null;
  model_3d_url?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface Pagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface Paginated<T> {
  items: T[];
  pagination: Pagination;
  meta?: Record<string, unknown>;
}

export interface CatalogQuery {
  q?: string;
  categoryId?: number;
  vendorId?: number;
  minPrice?: number;
  maxPrice?: number;
  sort?: "relevance" | "price_asc" | "price_desc" | "rating" | "newest";
  page?: number;
  limit?: number;
  productType?: string;
  country?: string;
  state?: string;
  city?: string;
  minRating?: number;
  vendorType?: string;
  availableOnly?: boolean;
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
  options?: SelectedOptions;
}

export interface HomeAnnouncement {
  id: number;
  title: string;
  message: string;
  icon?: string | null;
  status?: string;
  created_at?: string;
  start_at?: string | null;
  internal_url?: string | null;
  cta_destination?: string | null;
  action_label?: string | null;
  cta_text?: string | null;
  /** CRITICAL_SYSTEM | SECURITY | PROMOTIONAL | … — drives banner styling. */
  priority?: string | null;
  type?: string | null;
  dismissible?: boolean;
  rotation_seconds?: number | null;
}

export interface HomeLiveStream {
  id: number;
  title: string;
  status: string;
  viewer_count: number;
  thumbnail_url?: string | null;
  started_at?: string | null;
  vendor?: {
    id?: number;
    vendor_profile?: {
      business_name?: string;
      logo_url?: string | null;
      is_verified?: boolean;
    } | null;
  } | null;
}

export interface HomeVendor {
  id: number;
  name: string;
  rating: number;
  reviews: number;
  logo?: string | null;
  initials: string;
  isVerified?: boolean;
}

export interface OrderItem {
  id: number;
  product_id: number;
  product_name: string;
  quantity: number;
  unit_price: string | number;
  total_price?: string | number;
  options?: SelectedOptions | null;
  product?: {
    id: number;
    images?: { images?: string[] } | string[] | null;
    slug?: string;
  } | null;
}

export interface Order {
  id: number;
  order_number: string;
  status: string;
  payment_status?: string;
  payment_method?: string;
  total_amount: string | number;
  subtotal?: string | number;
  discount_amount?: string | number;
  shipping_fee?: string | number;
  currency: string;
  created_at: string;
  updated_at?: string;
  shipping_address?: Record<string, string> | string | null;
  tracking_number?: string | null;
  vendor?: {
    id?: number;
    vendor_profile?: { business_name?: string } | null;
  } | null;
  customer?: { first_name?: string; last_name?: string; email?: string } | null;
  items?: OrderItem[];
  items_count?: number;
}

export interface Wallet {
  id?: number;
  user_id?: number;
  balance: string | number;
  available_balance?: string | number;
  pending_balance?: string | number;
  escrow_balance?: string | number;
  frozen_balance?: string | number;
  currency?: string;
  is_frozen?: boolean;
}

export interface WalletTransaction {
  id: number;
  type: string;
  amount: string | number;
  balance_after?: string | number | null;
  description?: string | null;
  reference?: string | null;
  status?: string | null;
  created_at: string;
}

export interface NotificationItem {
  id: number;
  title: string;
  message: string;
  type?: string;
  is_read?: boolean;
  read_at?: string | null;
  created_at: string;
  action_url?: string | null;
  entity_type?: string | null;
  entity_id?: number | null;
}

export interface Review {
  id: number;
  rating: number;
  comment?: string | null;
  images?: string[] | null;
  created_at: string;
  is_verified_purchase?: boolean;
  helpful_count?: number;
  user?: {
    first_name?: string;
    last_name?: string;
    avatar_url?: string | null;
  } | null;
  vendor_reply?: string | null;
}

export interface WishlistItem {
  id: number;
  product_id: number;
  created_at?: string;
  product?: Product | null;
  price_drop?: number | null;
  notify_on_restock?: boolean;
  notify_on_price_drop?: boolean;
  target_price?: string | number | null;
}

export interface ChatConversation {
  id: number;
  type?: string;
  subject?: string | null;
  last_message_at?: string | null;
  unread_count?: number;
  participants?: {
    user_id?: number;
    user?: { first_name?: string; last_name?: string };
  }[];
  vendor?: { vendor_profile?: { business_name?: string } | null } | null;
  last_message?: { content?: string; created_at?: string } | null;
}

export interface ChatMessage {
  id: number;
  conversation_id: number;
  sender_id: number;
  content: string;
  created_at: string;
  is_read?: boolean;
  sender?: {
    first_name?: string;
    last_name?: string;
    role?: { name?: string };
  } | null;
}

export interface SupportTicket {
  id: number;
  subject: string;
  description: string;
  status: string;
  priority?: string;
  created_at: string;
  updated_at?: string;
  category?: string | null;
  replies?: {
    id: number;
    message: string;
    created_at: string;
    author?: string;
  }[];
}

export interface PlatformFeatures {
  [key: string]: boolean | { enabled?: boolean; status?: string };
}

export interface SubscriptionPlan {
  id: number;
  name: string;
  description?: string | null;
  price: string | number;
  currency?: string;
  interval?: string;
  duration_days?: number;
  features?: string[] | null;
  is_active?: boolean;
}

export interface UserSubscription {
  id: number;
  plan_id?: number;
  status: string;
  plan?: SubscriptionPlan | null;
  current_period_end?: string | null;
  next_billing_at?: string | null;
  started_at?: string | null;
  auto_renew?: boolean;
}

export interface EventSummary {
  id: number;
  title: string;
  description?: string | null;
  start_at: string;
  end_at?: string | null;
  location?: string | null;
  venue?: string | null;
  is_virtual?: boolean;
  cover_image_url?: string | null;
  banner_url?: string | null;
  status?: string;
  ticket_types?: {
    id: number;
    name: string;
    price: string | number;
    quantity_available?: number;
  }[];
  vendor?: { vendor_profile?: { business_name?: string } | null } | null;
}

export interface TicketPurchase {
  id: number;
  event_id?: number;
  ticket_code?: string;
  status?: string;
  purchased_at?: string;
  event?: EventSummary | null;
}

export interface Auction {
  id: number;
  product_id: number;
  title?: string;
  status: string;
  starting_price: string | number;
  current_bid?: string | number | null;
  buy_now_price?: string | number | null;
  ends_at: string;
  bid_count?: number;
  product?: Product | null;
  vendor?: { vendor_profile?: { business_name?: string } | null } | null;
}

export interface LiveStream {
  id: number;
  title: string;
  description?: string | null;
  status: string;
  viewer_count: number;
  thumbnail_url?: string | null;
  playback_url?: string | null;
  hls_url?: string | null;
  started_at?: string | null;
  vendor?: {
    id?: number;
    vendor_profile?: {
      business_name?: string;
      logo_url?: string | null;
    } | null;
  } | null;
}

export interface BlogPost {
  id: number;
  title: string;
  slug: string;
  excerpt?: string | null;
  cover_image?: string | null;
  cover_image_url?: string | null;
  published_at?: string | null;
  created_at?: string;
  read_time_minutes?: number | null;
  category?: { name?: string } | string | null;
  author?: { first_name?: string; last_name?: string } | string | null;
  content?: string | null;
}

export interface FoodVendor {
  id: number;
  business_name: string;
  description?: string | null;
  logo_url?: string | null;
  cover_image_url?: string | null;
  rating?: number | null;
  delivery_fee?: string | number | null;
  delivery_time_minutes?: number | null;
  city?: string | null;
  state?: string | null;
  is_open?: boolean;
  menu?: FoodDish[];
}

export interface FoodDish {
  id: number;
  name: string;
  description?: string | null;
  price: string | number;
  image_url?: string | null;
  category?: string | null;
  is_available?: boolean;
}

/** Structured postal address as stored on orders (shipping_address JSON). */
export interface StructuredAddress {
  fullName?: string;
  phone?: string;
  address?: string;
  city?: string;
  state?: string;
  country?: string;
  [key: string]: string | undefined;
}

export interface Shipment {
  id: number;
  tracking_number: string;
  status: string;
  order_id?: number;
  driver_user_id?: number | null;
  pickup_address?: string | StructuredAddress | null;
  delivery_address?: string | StructuredAddress | null;
  created_at?: string;
  updated_at?: string;
  order?: {
    order_number?: string;
    total_amount?: string | number;
    shipping_address?: unknown;
  } | null;
  proof_of_delivery_url?: string | null;
  route?: unknown;
}

export interface AdminStats {
  totalUsers?: number;
  totalCustomers?: number;
  totalVendors?: number;
  totalAdmins?: number;
  activeUsers?: number;
  suspendedUsers?: number;
  [key: string]: number | string | undefined;
}

export type ProductType =
  | "PHYSICAL"
  | "DIGITAL"
  | "EVENT_TICKET"
  | "SUBSCRIPTION"
  | "SERVICE"
  | "COURSE"
  | "BOOKING"
  | "BUNDLE"
  | "MEMBERSHIP"
  | "STREAM"
  | "INSTALLMENT"
  | "COMMUNITY"
  | "ANIMAL";

export interface Coupon {
  id: number;
  code: string;
  type: string;
  value: string | number;
  min_order_amount?: string | number | null;
  usage_limit?: number | null;
  used_count?: number;
  is_active?: boolean;
  expires_at?: string | null;
  starts_at?: string | null;
}

export interface FeaturedFlag {
  id: number;
  key: string;
  name?: string;
  description?: string | null;
  status?: string;
  rollout_percentage?: number;
  is_enabled?: boolean;
  default_status?: string;
}

/* ---- Professional services & mixed discovery (Session 40) -----------------
 * The main search bar returns products plus labelled professional services and
 * providers. These mirror backend `DiscoveryItem` exactly; mobile never derives
 * availability, price or verification locally. */

export interface DiscoveryLocation {
  country?: string | null;
  state?: string | null;
  city?: string | null;
}

export interface DiscoveryItem {
  entityType: "PRODUCT" | "SERVICE" | "PROVIDER";
  id: number;
  title: string;
  subtitle?: string | null;
  description?: string | null;
  category?: string | null;
  categorySlug?: string | null;
  price?: number | null;
  priceUnit?: string | null;
  currency: string;
  rating: number;
  ratingCount: number;
  verified: boolean;
  vendorId?: number | null;
  vendorName?: string | null;
  image?: string | null;
  url: string;
  location?: DiscoveryLocation | null;
  distanceKm?: number | null;
  deliveryModes?: string[];
  providerKind?: "FREELANCER" | "BUSINESS" | "AGENCY" | null;
  skills?: string[];
  languages?: string[];
  credentials?: Array<{ title?: string; issuer?: string | null; year?: number | null; verified?: boolean }>;
  portfolio?: Array<{ title?: string; description?: string | null; image?: string | null; url?: string | null }>;
  nextAvailable?: string | null;
  bookingUrl?: string | null;
  contactAction?: string | null;
}

export interface DiscoveryGroups {
  products: { label: string; total: number; items: DiscoveryItem[] };
  services: { label: string; total: number; items: DiscoveryItem[] };
  providers: { label: string; total: number; items: DiscoveryItem[] };
}

export interface RelatedBooking {
  id: number;
  productId: number;
  serviceTitle: string;
  slotStart: string;
  slotEnd: string;
  status: string;
  timezone: string;
  role: "CUSTOMER" | "VENDOR";
  bookingUrl: string;
}
