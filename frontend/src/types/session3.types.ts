import type { Product } from './product.types';

export interface Review {
  id: number;
  product_id: number;
  user_id: number;
  rating: number;
  title?: string | null;
  body?: string | null;
  images?: string[];
  is_verified_purchase: boolean;
  is_demo?: boolean;
  vendor_reply?: string | null;
  vendor_replied_at?: string | null;
  status: string;
  helpful_count: number;
  user?: { id: number; first_name: string; last_name: string; avatar_url?: string | null };
  created_at: string;
}

export interface SubscriptionPlan {
  id: number;
  name: string;
  slug: string;
  description?: string | null;
  price: string;
  billing_cycle: 'MONTHLY' | 'QUARTERLY' | 'ANNUAL';
  features?: { features?: string[] } | null;
  is_active: boolean;
  trial_days: number;
}

export interface UserSubscription {
  id: number;
  user_id: number;
  plan_id: number;
  status: string;
  current_period_start: string;
  current_period_end: string;
  auto_renew: boolean;
  cancel_at_period_end: boolean;
  plan?: SubscriptionPlan;
  invoices?: SubscriptionInvoice[];
}

export interface SubscriptionInvoice {
  id: number;
  amount: string;
  status: string;
  period_start: string;
  period_end: string;
  paid_at?: string | null;
  created_at: string;
}

export interface AffiliateProgram {
  id: number;
  vendor_id: number;
  commission_rate: string;
  min_payout: string;
  is_active: boolean;
  description?: string | null;
  vendor?: { id: number; vendor_profile?: { business_name?: string; logo_url?: string | null } };
}

export interface AffiliateLink {
  id: number;
  program_id: number;
  affiliate_id: number;
  code: string;
  url_path?: string | null;
  click_count: number;
  program?: AffiliateProgram;
  referrals?: AffiliateReferral[];
}

export interface AffiliateReferral {
  id: number;
  link_id: number;
  order_id?: number | null;
  commission_rate: string;
  commission_amount: string;
  status: string;
  created_at: string;
  link?: AffiliateLink;
}

export interface EventTicket {
  id: number;
  event_id: number;
  name: string;
  description?: string | null;
  price: string;
  quantity_total: number;
  quantity_sold: number;
}

export interface EventItem {
  id: number;
  title: string;
  slug: string;
  description?: string | null;
  location_name?: string | null;
  venue_address?: string | null;
  city?: string | null;
  start_time: string;
  end_time: string;
  capacity?: number | null;
  status: string;
  is_virtual: boolean;
  is_featured: boolean;
  cover_image_url?: string | null;
  vendor?: { id: number; vendor_profile?: { business_name?: string; logo_url?: string | null } };
  tickets?: EventTicket[];
}

export interface TicketPurchase {
  id: number;
  event_id: number;
  ticket_id: number;
  quantity: number;
  unit_price: string;
  total_amount: string;
  status: string;
  ticket_code: string;
  qr_code?: string | null;
  checked_in_at?: string | null;
  event?: EventItem;
  ticket?: { id: number; name: string };
  created_at: string;
}

export interface NotificationItem {
  id: number;
  type: string;
  channel: string;
  title: string;
  body?: string | null;
  data?: Record<string, unknown> | null;
  read_at?: string | null;
  created_at: string;
}

export interface ChatMessage {
  id: number;
  conversation_id: number;
  sender_id: number;
  type: 'TEXT' | 'IMAGE' | 'FILE' | 'SYSTEM';
  body?: string | null;
  attachment_url?: string | null;
  attachment_name?: string | null;
  attachment_size?: number | null;
  moderation_status: string;
  is_deleted: boolean;
  created_at: string;
  sender?: { id: number; first_name: string; last_name: string; avatar_url?: string | null };
}

export interface Conversation {
  id: number;
  type: string;
  title?: string | null;
  created_at: string;
  updated_at: string;
  participants: Array<{ id: number; user_id: number; unread_count: number; user?: { id: number; first_name: string; last_name: string; avatar_url?: string | null; vendor_profile?: { business_name?: string } } }>;
  messages?: ChatMessage[];
}

export interface LiveStream {
  id: number;
  vendor_id: number;
  title: string;
  description?: string | null;
  status: 'SCHEDULED' | 'LIVE' | 'ENDED' | 'CANCELLED';
  scheduled_at?: string | null;
  started_at?: string | null;
  ended_at?: string | null;
  stream_url?: string | null;
  is_featured: boolean;
  is_recorded: boolean;
  recording_url?: string | null;
  viewer_count: number;
  vendor?: { id: number; vendor_profile?: { business_name?: string; logo_url?: string | null; is_verified?: boolean } };
  products?: Array<{ id: number; position: number; product?: Product }>;
}

export interface Shipment {
  id: number;
  order_id: number;
  delivery_user_id?: number | null;
  status: string;
  tracking_number: string;
  route?: unknown;
  proof_image_url?: string | null;
  proof_signature_url?: string | null;
  delivered_at?: string | null;
  order?: { id: number; order_number: string; total_amount: string; shipping_fee: string; customer?: { first_name: string; last_name: string } };
  status_history?: Array<{ id: number; status: string; note?: string | null; created_at: string }>;
  created_at: string;
}

export interface CommissionRecord {
  id: number;
  order_id: number;
  order_amount: string;
  commission_rate: string;
  commission_amount: string;
  status: string;
  paid_at?: string | null;
  order?: { order_number: string };
  created_at: string;
}

export interface SearchSuggestion {
  type: 'product' | 'service' | 'tag' | 'vendor';
  id?: number;
  label: string;
  slug?: string;
  price?: string;
  image?: string;
  product_type?: string;
  vendor_type?: string;
  store_url?: string;
  is_verified?: boolean;
}
