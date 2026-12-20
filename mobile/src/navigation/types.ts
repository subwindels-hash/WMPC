import type { NavigatorScreenParams } from "@react-navigation/native";

/** Public marketplace + customer account stack. */
export type RootStackParamList = {
  Tabs: NavigatorScreenParams<MainTabParamList> | undefined;
  Auth: { redirectTo?: keyof RootStackParamList } | undefined;
  Register: { role?: "CUSTOMER" | "VENDOR" | "DELIVERY" } | undefined;
  VendorLogin: undefined;
  DeliveryLogin: undefined;
  AdminLogin: undefined;
  ForgotPassword: undefined;
  ResetPassword: { token?: string } | undefined;

  Product: { id: number };
  ProductList: {
    title?: string;
    q?: string;
    categoryId?: number;
    categoryName?: string;
    productType?: string;
    vendorId?: number;
    vendorName?: string;
    deals?: boolean;
    sort?: "relevance" | "price_asc" | "price_desc" | "rating" | "newest";
  };
  /** `mode` opens a unified-search mode directly: image picker or barcode scanner. */
  Search: { mode?: "image" | "barcode"; initialQuery?: string } | undefined;
  /** The single platform assistant (same backend contract as web). */
  Assistant: { initialQuery?: string; screen?: string; entityId?: number } | undefined;
  /** Professional service listing with real availability + booking. */
  ServiceListing: { id: number };
  Categories: undefined;
  StoreList: undefined;
  VendorStore: { id: number; name?: string };

  Cart: undefined;
  Location: undefined;
  Checkout: undefined;
  Orders: undefined;
  OrderDetail: { id: number };
  TrackOrder: { number?: string } | undefined;
  Wallet: undefined;
  Wishlist: undefined;
  Notifications: undefined;
  Messages: undefined;
  Chat: { conversationId: number; title?: string };
  SupportTickets: undefined;
  Account: undefined;
  ProfileEdit: undefined;
  Security: undefined;
  AccountSecurity: undefined;
  Settings: undefined;
  Subscriptions: undefined;
  Library: undefined;
  Bookings: undefined;
  Events: undefined;
  EventDetail: { id: number };
  Auctions: undefined;
  AuctionDetail: { id: number };
  Live: undefined;
  LivePlayer: { id: number };
  Food: undefined;
  FoodVendor: { id: number; name?: string };
  GiftCards: undefined;
  GiftCardDetail: { id: number };
  Blog: undefined;
  BlogPost: { slug: string; title?: string };
  Help: undefined;
  HelpArticle: { slug: string; title?: string };
  FAQ: undefined;
  Info: { page: InfoPageKey };
  Services: { type?: string } | undefined;
  /** Service category page — every service link lands here, never a shop page. */
  ServiceCategory: { slug?: string; fromIndex?: boolean } | undefined;
  /** Post a service into the category that fits it (any signed-in user). */
  PostService: { slug?: string; title?: string } | undefined;
  Affiliate: undefined;
  CoursePlayer: { id: number; title?: string };
  Flights: undefined;
  Installments: undefined;
  Forum: undefined;
  ForumTopic: { topicId: number; title?: string };
  /** Service marketplace checkout (/services parity). */
  ServiceMarketplace: undefined;
  /** Voice concierge WebRTC dialer (/services/voice parity). */
  VoiceConcierge: undefined;
  /** Telegram/WhatsApp bot checkout resume (/checkout/tg, /checkout/wa parity). */
  BotCheckout: {
    channel: "tg" | "wa";
    channelId: string;
    amount: number | string;
    currency: string;
    exp: number | string;
  };
  /** Community detail (/communities/:id parity). */
  Community: { id: number };
  RecentlyViewed: undefined;
  Recommendations: undefined;

  VendorWorkspace: NavigatorScreenParams<VendorStackParamList> | undefined;
  DeliveryWorkspace: NavigatorScreenParams<DeliveryStackParamList> | undefined;
  AdminWorkspace: NavigatorScreenParams<AdminStackParamList> | undefined;
  AccessDenied: undefined;
};

export type InfoPageKey =
  | "about"
  | "terms"
  | "privacy"
  | "policies"
  | "payments"
  | "shipping"
  | "returns"
  | "security"
  | "accessibility"
  | "contact"
  | "delivery"
  | "customer-care"
  | "trust-reputation"
  | "pharmacy";

export type MainTabParamList = {
  WorkspaceTab: undefined;
  Home: undefined;
  Categories: undefined;
  SearchTab: undefined;
  /** WMPC AI Assistant — same screen/contract as the `Assistant` stack route. */
  AssistantTab: undefined;
  CartTab: undefined;
  AccountTab: undefined;
  /** Opens the menu sheet; the tab never becomes the active route. */
  MenuTab: undefined;
};

/** Vendor workspace. */
export type VendorStackParamList = {
  VendorHome: undefined;
  VendorProducts: { type?: string } | undefined;
  VendorProductForm: { id?: number; type?: string } | undefined;
  VendorOrders: undefined;
  VendorAnalytics: undefined;
  VendorSettlements: undefined;
  VendorCoupons: undefined;
  VendorStoreSettings: undefined;
  VendorOnboarding: undefined;
  VendorKitchen: undefined;
};

/** Delivery workspace. */
export type DeliveryStackParamList = {
  DeliveryHome: undefined;
  DeliveryJob: { id: number };
};

/** Admin / Super Admin workspace. */
export type AdminStackParamList = {
  AdminHome: undefined;
  AdminUsers: undefined;
  AdminUserDetail: { id: number };
  AdminRefunds: undefined;
  AdminSupport: undefined;
  AdminFeatureFlags: undefined;
  AdminAnnouncements: undefined;
  AdminReports: undefined;
  AdminConfiguration: undefined;
};

/** Tabs available to each workspace. */
export type WorkspaceKind = "vendor" | "delivery" | "admin";
