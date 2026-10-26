// ============================================================
// Platform Feature Control System — typed feature catalog
// ONE centralized source of truth for every controllable WMPC
// capability. Seeded into PlatformFeature (DB registry). Feature keys
// are dot paths: <module>[.<feature>[.<function>[.<sub-function>]]].
//
// Rules:
//  • Never duplicate keys (validateCatalog enforces uniqueness).
//  • Parent chain is implicit dependency (disabling a parent cascades).
//  • `deps` adds explicit cross-branch dependencies (validated acyclic).
//  • `financial: true` → control plane requires reason + confirmation,
//    every change audited; enforcement never mutates existing records.
// ============================================================

export type FeatureStatus =
  | 'ENABLED'
  | 'DISABLED'
  | 'SUSPENDED'
  | 'SCHEDULED'
  | 'MAINTENANCE'
  | 'BETA'
  | 'COMING_SOON';

export type FeatureLevel = 'MODULE' | 'FEATURE' | 'FUNCTION' | 'SUB_FUNCTION' | 'INTEGRATION';

export interface CatalogEntry {
  key: string;
  name: string;
  description?: string;
  deps?: string[];       // explicit cross-branch dependencies (parent is implicit)
  financial?: boolean;   // financial safeguard tier
  level?: FeatureLevel;  // override depth-derived level (e.g. INTEGRATION)
}

/** Typed key handles for application code (no scattered string literals). */
export const FEATURE_KEYS = {
  PAYMENTS: 'payments',
  PAYMENTS_ENGINE: 'payments.engine',
  PAYMENTS_CHECKOUT: 'payments.engine.checkout',
  PAYMENTS_REFUND: 'payments.engine.refund',
  PAYMENTS_PROVIDERS: 'payments.providers',
  PAYMENTS_METHODS: 'payments.methods',
  VENDOR_SETTLEMENT: 'vendor_settlement',
  SETTLEMENT_FOOD: 'vendor_settlement.food',
  SETTLEMENT_DIGITAL: 'vendor_settlement.digital',
  SETTLEMENT_PHYSICAL: 'vendor_settlement.physical',
  SETTLEMENT_AUTO_TRANSFER: 'vendor_settlement.automatic_bank_transfer',
  SETTLEMENT_RECONCILIATION: 'vendor_settlement.reconciliation',
  WORKFLOW_AUTO_SETTLEMENT: 'workflow_engine.automatic_settlement',
  COMMERCE_ANIMAL_LIVESTOCK: 'commerce.animal_livestock',
  COMMERCE_ANIMAL_LISTING_APPROVAL: 'commerce.animal_livestock.listing_approval',
  COMMERCE_ANIMAL_SELLER_VERIFICATION: 'commerce.animal_livestock.seller_verification',
  COMMERCE_ANIMAL_DELIVERY: 'commerce.animal_livestock.delivery',
  COMMERCE_ANIMAL_AI_SEARCH: 'commerce.animal_livestock.ai_search',
  COMMERCE_PRIVATE_SECURITY_HIRE: 'commerce.private_security_hire',
  COMMERCE_PRIVATE_SECURITY_VERIFICATION: 'commerce.private_security_hire.verification',
  COMMERCE_PRIVATE_SECURITY_BOOKING: 'commerce.private_security_hire.booking',
  // Pharmacy & Healthcare (2026-10-25). The parent flag gates the vertical; the
  // child flags gate capabilities that carry additional legal obligations.
  // Country-level availability is a separate, data-driven decision
  // (healthcare_region_policies) — a feature flag can never enable a country.
  COMMERCE_PHARMACY: 'commerce.pharmacy_healthcare',
  COMMERCE_PHARMACY_PRESCRIPTIONS: 'commerce.pharmacy_healthcare.prescriptions',
  COMMERCE_PHARMACY_CONTROLLED_MEDICINES: 'commerce.pharmacy_healthcare.controlled_medicines',
  COMMERCE_PHARMACY_PROVIDER_VERIFICATION: 'commerce.pharmacy_healthcare.provider_verification',
  COMMERCE_PHARMACY_SERVICES: 'commerce.pharmacy_healthcare.healthcare_services',
  COMMERCE_PHARMACY_TELEHEALTH: 'commerce.pharmacy_healthcare.telehealth',
  COMMUNICATION_HUB: 'communication_hub',
  COMMUNICATION_HUB_ANNOUNCEMENTS: 'communication_hub.announcements',
  COMMUNICATION_HUB_ANNOUNCEMENT_BAR: 'communication_hub.announcements.bar',
  COMMUNICATION_HUB_PROMOTIONAL: 'communication_hub.announcements.promotional',
  COMMUNICATION_HUB_EMAIL_ANNOUNCEMENTS: 'communication_hub.announcements.email',
  COMMUNICATION_HUB_SMS_ANNOUNCEMENTS: 'communication_hub.announcements.sms',
  COMMUNICATION_HUB_WHATSAPP_ANNOUNCEMENTS: 'communication_hub.announcements.whatsapp',
  COMMUNICATION_HUB_TELEGRAM_ANNOUNCEMENTS: 'communication_hub.announcements.telegram',
  COMMUNICATION_HUB_PUSH_ANNOUNCEMENTS: 'communication_hub.announcements.push',
  COMMUNICATION_HUB_IN_APP_ANNOUNCEMENTS: 'communication_hub.announcements.in_app',
  COMMUNICATION_HUB_VENDOR_ANNOUNCEMENTS: 'communication_hub.announcements.vendor',
  COMMUNICATION_HUB_CUSTOMER_ANNOUNCEMENTS: 'communication_hub.announcements.customer',
  COMMUNICATION_HUB_TELEGRAM: 'communication_hub.telegram',
  COMMUNICATION_HUB_TELEGRAM_SHOPPING: 'communication_hub.telegram.shopping',
  COMMUNICATION_HUB_TELEGRAM_MINI_APP: 'communication_hub.telegram.mini_app',
  COMMUNICATION_HUB_TELEGRAM_IMAGE_SEARCH: 'communication_hub.telegram.image_search',
  COMMUNICATION_HUB_TELEGRAM_VOICE_SEARCH: 'communication_hub.telegram.voice_search',
  COMMUNICATION_HUB_TELEGRAM_INLINE_SEARCH: 'communication_hub.telegram.inline_search',
  COMMUNICATION_HUB_TELEGRAM_CHECKOUT: 'communication_hub.telegram.checkout',
  COMMUNICATION_HUB_TELEGRAM_NOTIFICATIONS: 'communication_hub.telegram.notifications',
  COMMUNICATION_HUB_TELEGRAM_PROMOTIONS: 'communication_hub.telegram.promotions',
  COMMUNICATION_HUB_TELEGRAM_AI_CARE: 'communication_hub.telegram.ai_customer_care',
  COMMUNICATION_HUB_TELEGRAM_VENDOR_TOOLS: 'communication_hub.telegram.vendor_tools',
  // Session 37 — Product Bidding & Highest-Bidder-Win Auctions.
  // Parent chain is implicit: disabling `auctions` cascades to every child.
  AUCTIONS: 'auctions',
  AUCTIONS_BIDDING: 'auctions.bidding',
  AUCTIONS_BUY_NOW: 'auctions.buy_now',
  AUCTIONS_RESERVE_PRICE: 'auctions.reserve_price',
  AUCTIONS_ANTI_SNIPING: 'auctions.anti_sniping',
  AUCTIONS_WATCHERS: 'auctions.watchers',
  AUCTIONS_AUTO_FINALIZATION: 'auctions.auto_finalization',
  AUCTIONS_WINNER_FALLBACK: 'auctions.winner_fallback',
  AUCTIONS_VENDOR_DASHBOARD: 'auctions.vendor_dashboard',
  AUCTIONS_ADMIN_CONTROLS: 'auctions.admin_controls',
  STREAMING: 'streaming',
  STREAMING_APPLAUSE: 'streaming.applause',
  STREAMING_APPLAUSE_REALTIME: 'streaming.applause.realtime',
} as const;

/** Catalog key for a payment provider (BLOCKONOMICS → crypto). Unknown → null. */
export function providerFeatureKey(provider: string): string | null {
  const p = provider.toLowerCase();
  const map: Record<string, string> = {
    paystack: 'payments.providers.paystack',
    flutterwave: 'payments.providers.flutterwave',
    stripe: 'payments.providers.stripe',
    paypal: 'payments.providers.paypal',
    blockonomics: 'payments.providers.crypto',
    crypto: 'payments.providers.crypto',
  };
  return map[p] ?? null;
}

/** Catalog key for a payment method. Unknown methods → null (not gated). */
export function methodFeatureKey(method: string): string | null {
  const m = method.toLowerCase();
  const known = ['card', 'bank_transfer', 'ussd', 'wallet', 'gift_card'];
  return known.includes(m) ? `payments.methods.${m}` : null;
}

/** Catalog key for a vendor settlement category schedule (FOOD/DIGITAL/PHYSICAL). */
export function settlementCategoryKey(vendorCategory: string): string | null {
  const c = vendorCategory.toUpperCase();
  if (c === 'FOOD') return FEATURE_KEYS.SETTLEMENT_FOOD;
  if (c === 'DIGITAL') return FEATURE_KEYS.SETTLEMENT_DIGITAL;
  if (c === 'PHYSICAL') return FEATURE_KEYS.SETTLEMENT_PHYSICAL;
  return null; // SERVICE/GENERAL follow the module-level control
}

/**
 * The platform feature catalog. Order defines UI sort order.
 * Comments mark the spec sections of the Super Admin Feature Control directive.
 */
export const FEATURE_CATALOG: CatalogEntry[] = [
  // ---- §3 Core commerce modules ----
  { key: 'marketplace', name: 'Marketplace', description: 'Storefront, product discovery and buyer experience', deps: ['products'] },
  { key: 'search', name: 'Search', description: 'Search system: keyword, category, autocomplete, geo-filtering' },
  { key: 'search.autocomplete', name: 'Autocomplete' },
  { key: 'search.voice', name: 'AI Voice Search', description: 'Speech-to-text search (Web Speech API / STT provider)', deps: ['ai_platform'] },
  { key: 'search.image', name: 'AI Image Search', description: 'Search by photo (perceptual-hash similarity)', deps: ['ai_platform'] },

  { key: 'vendors', name: 'Vendor Management' },
  { key: 'vendors.kyc', name: 'Vendor KYC' },
  { key: 'vendors.auto_approval', name: 'Vendor Auto-Approval', deps: ['vendors.kyc'] },
  { key: 'vendors.store_creation', name: 'Vendor Store Creation' },
  { key: 'vendors.verification', name: 'Vendor Verification' },

  { key: 'customers', name: 'Customers' },

  { key: 'products', name: 'Products', description: 'Unified product catalog (14 product types)', deps: ['search'] },
  { key: 'products.create', name: 'Create Product' },
  { key: 'products.edit', name: 'Edit Product' },
  { key: 'products.delete', name: 'Delete Product' },
  { key: 'products.reviews', name: 'Product Reviews' },
  { key: 'products.comparison', name: 'Product Comparison' },
  { key: 'products.viewer_360', name: '360° Viewer (Product)', deps: ['media_360.viewer_360_product'] },
  { key: 'products.viewer_3d', name: '3D Viewer (Product)', deps: ['media_360.viewer_3d_product'] },
  { key: 'products.ai_recommendations', name: 'AI Recommendations (Product)', deps: ['ai_platform.recommendations'] },

  { key: 'orders', name: 'Orders', deps: ['payments'] },

  // ---- §6 Payments (financial tier) ----
  { key: 'payments', name: 'Payments', financial: true },
  { key: 'payments.engine', name: 'Payment Engine', financial: true, deps: ['payments'] },
  { key: 'payments.engine.checkout', name: 'Checkout', financial: true },
  { key: 'payments.engine.authorization', name: 'Authorization', financial: true },
  { key: 'payments.engine.capture', name: 'Capture', financial: true },
  { key: 'payments.engine.refund', name: 'Refunds', financial: true },
  { key: 'payments.engine.partial_refund', name: 'Partial Refund', financial: true, deps: ['payments.engine.refund'] },
  { key: 'payments.engine.chargebacks', name: 'Chargeback Handling', financial: true },
  { key: 'payments.engine.verification', name: 'Payment Verification', financial: true },
  { key: 'payments.engine.webhooks', name: 'Payment Webhooks', financial: true },
  { key: 'payments.providers', name: 'Payment Providers', financial: true, deps: ['payments.engine'] },
  { key: 'payments.providers.paystack', name: 'Paystack', level: 'INTEGRATION', financial: true },
  { key: 'payments.providers.flutterwave', name: 'Flutterwave', level: 'INTEGRATION', financial: true },
  { key: 'payments.providers.stripe', name: 'Stripe', level: 'INTEGRATION', financial: true },
  { key: 'payments.providers.paypal', name: 'PayPal', level: 'INTEGRATION', financial: true },
  { key: 'payments.providers.crypto', name: 'Crypto (Blockonomics)', level: 'INTEGRATION', financial: true },
  { key: 'payments.methods', name: 'Payment Methods', financial: true, deps: ['payments.engine'] },
  { key: 'payments.methods.card', name: 'Card', financial: true },
  { key: 'payments.methods.bank_transfer', name: 'Bank Transfer', financial: true },
  { key: 'payments.methods.ussd', name: 'USSD', financial: true },
  { key: 'payments.methods.wallet', name: 'Wallet Payment', financial: true, deps: ['wallet'] },
  { key: 'payments.methods.gift_card', name: 'Gift Card Payment', financial: true, deps: ['gift_cards'] },

  // ---- Financial core ----
  { key: 'wallet', name: 'Digital Wallet', financial: true },
  { key: 'ledger', name: 'Double-Entry Ledger', financial: true, deps: ['wallet'] },
  { key: 'escrow', name: 'Escrow', financial: true, deps: ['wallet', 'payments'] },

  // ---- §7 Vendor settlement (financial tier) ----
  { key: 'vendor_settlement', name: 'Vendor Settlement', financial: true, deps: ['ledger', 'escrow'] },
  { key: 'vendor_settlement.food', name: 'Food Vendor Settlement', description: 'Schedule: T+1', financial: true },
  { key: 'vendor_settlement.digital', name: 'Digital Vendor Settlement', description: 'Schedule: T+1', financial: true },
  { key: 'vendor_settlement.physical', name: 'Physical Vendor Settlement', description: 'Schedule: T+7', financial: true },
  { key: 'vendor_settlement.automatic_bank_transfer', name: 'Automatic Bank Transfer', financial: true },
  { key: 'vendor_settlement.reconciliation', name: 'Settlement Reconciliation', financial: true },

  // ---- §13 Affiliates ----
  { key: 'affiliates', name: 'Affiliate System' },
  { key: 'affiliates.program', name: 'Affiliate Program' },
  { key: 'affiliates.vendor_controls', name: 'Vendor Affiliate Controls' },
  { key: 'affiliates.product_eligibility', name: 'Product Affiliate Eligibility' },
  { key: 'affiliates.commission_calculation', name: 'Commission Calculation', financial: true },
  { key: 'affiliates.tracking', name: 'Affiliate Tracking' },
  { key: 'affiliates.reporting', name: 'Affiliate Reporting' },
  { key: 'affiliates.payout', name: 'Affiliate Commission Payout', financial: true, deps: ['affiliates.commission_calculation', 'vendor_settlement'] },

  // ---- §14 Gift cards ----
  { key: 'gift_cards', name: 'Gift Card System', financial: true },
  { key: 'gift_cards.creation', name: 'Gift Card Creation' },
  { key: 'gift_cards.redemption', name: 'Gift Card Redemption' },
  { key: 'gift_cards.payment', name: 'Gift Card Payment', financial: true, deps: ['payments'] },
  { key: 'gift_cards.external_api', name: 'External Gift Card API' },
  { key: 'gift_cards.marketplace', name: 'Gift Card Marketplace' },
  { key: 'gift_cards.settlement', name: 'Gift Card Settlement', financial: true, deps: ['vendor_settlement'] },

  // ---- §11 Product & commerce type controls ----
  { key: 'commerce', name: 'Commerce Types', description: 'Platform-wide availability of sellable product types' },
  { key: 'commerce.physical', name: 'Physical Products' },
  { key: 'commerce.food', name: 'Food Commerce' },
  { key: 'commerce.digital', name: 'Digital Products' },
  { key: 'commerce.services', name: 'Services' },
  { key: 'commerce.bundles', name: 'Bundles' },
  { key: 'commerce.memberships', name: 'Memberships' },
  { key: 'commerce.masterclasses', name: 'Masterclasses' },
  { key: 'commerce.flexible_subscriptions', name: 'Flexible Subscriptions', deps: ['subscriptions'] },
  // ---- Session 37 — Auctions ----
  // Financial tier on the two nodes that move real money (the winner's
  // order/payment hand-off and the automated finalization sweep), because
  // toggling those must require a reason + explicit confirmation and is
  // audited like every other financial control.
  { key: 'auctions', name: 'Product Auctions', description: 'Highest-bidder-wins auctions integrated into the existing marketplace (bids only, or bids + Buy Now). Child features cascade from this switch.' },
  { key: 'auctions.bidding', name: 'Bid Placement', deps: ['products'] },
  { key: 'auctions.buy_now', name: 'Auction Buy Now', deps: ['auctions.bidding', 'payments.engine.checkout'] },
  { key: 'auctions.reserve_price', name: 'Reserve Price', deps: ['auctions.bidding'] },
  { key: 'auctions.anti_sniping', name: 'Anti-Sniping Extensions', deps: ['auctions.bidding'] },
  { key: 'auctions.watchers', name: 'Auction Watchlist', deps: ['notifications'] },
  { key: 'auctions.auto_finalization', name: 'Automatic Auction Finalization', financial: true, deps: ['auctions.bidding', 'payments.engine.checkout'] },
  { key: 'auctions.winner_fallback', name: 'Next-Bidder Fallback Offer', financial: true, deps: ['auctions.auto_finalization'] },
  { key: 'auctions.vendor_dashboard', name: 'Vendor Auction Dashboard', deps: ['vendors'] },
  { key: 'auctions.admin_controls', name: 'Admin Auction Controls', deps: ['auctions'] },
  { key: 'commerce.animal_livestock', name: 'Animal & Livestock Commerce' },
  { key: 'commerce.animal_livestock.livestock', name: 'Livestock Sales' },
  { key: 'commerce.animal_livestock.poultry', name: 'Poultry Sales' },
  { key: 'commerce.animal_livestock.fish_aquaculture', name: 'Fish & Aquaculture Sales' },
  { key: 'commerce.animal_livestock.seller_verification', name: 'Animal Seller Verification' },
  { key: 'commerce.animal_livestock.listing_approval', name: 'Animal Listing Approval' },
  { key: 'commerce.animal_livestock.documentation', name: 'Animal Documentation Requirements' },
  { key: 'commerce.animal_livestock.pickup', name: 'Animal Pickup / Farm Collection' },
  { key: 'commerce.animal_livestock.delivery', name: 'Approved Animal Transport / Delivery' },
  { key: 'commerce.animal_livestock.ai_search', name: 'AI Animal Search & Recommendations', deps: ['ai_platform.recommendations'] },
  { key: 'commerce.private_security_hire', name: 'Private Security Hire' },
  { key: 'commerce.private_security_hire.verification', name: 'Security Provider Verification' },
  { key: 'commerce.private_security_hire.booking', name: 'Security Hire Requests & Booking', financial: true, deps: ['payments.engine.checkout'] },
  { key: 'subscriptions', name: 'Subscriptions', deps: ['payments'] },
  { key: 'bookings', name: 'Bookings', deps: ['payments'] },
  { key: 'tickets', name: 'Ticket Commerce', deps: ['orders'] },
  { key: 'courses', name: 'Courses' },
  { key: 'community', name: 'Community' },
  { key: 'streaming', name: 'Streaming Commerce' },
  // Marketplace Applause (Live Clap-to-Engage). Not financial: applause never
  // touches a wallet, ledger or payout, so it deliberately carries no
  // `financial: true` tier and its control-plane actions need no reason gate.
  { key: 'streaming.applause', name: 'Marketplace Applause (Live Clap-to-Engage)' },
  { key: 'streaming.applause.realtime', name: 'Real-time Applause Broadcast' },

  // ---- Pharmacy & Healthcare (2026-10-25) ----
  // Enabling these flags does NOT enable a country: pharmacy sales additionally
  // require an ACTIVE healthcare_region_policies row reviewed by legal, and
  // every prescription-only order passes the checkout gate.
  { key: 'commerce.pharmacy_healthcare', name: 'Pharmacy & Healthcare', deps: ['products'], financial: true },
  { key: 'commerce.pharmacy_healthcare.prescriptions', name: 'Prescription Handling & Pharmacist Review', deps: ['commerce.pharmacy_healthcare'], financial: true },
  { key: 'commerce.pharmacy_healthcare.controlled_medicines', name: 'Controlled Medicines', deps: ['commerce.pharmacy_healthcare.prescriptions'], financial: true },
  { key: 'commerce.pharmacy_healthcare.provider_verification', name: 'Healthcare Provider Verification', deps: ['commerce.pharmacy_healthcare'] },
  { key: 'commerce.pharmacy_healthcare.healthcare_services', name: 'Healthcare Services & Appointments', deps: ['commerce.pharmacy_healthcare', 'bookings'] },
  { key: 'commerce.pharmacy_healthcare.telehealth', name: 'Telehealth Consultations', deps: ['commerce.pharmacy_healthcare.healthcare_services'] },

  // ---- §8 AI platform ----
  { key: 'ai_platform', name: 'AI Platform', deps: ['products'] },
  { key: 'ai_platform.customer_care', name: 'AI Customer Care' },
  { key: 'ai_platform.customer_care.agents_200', name: '200 AI Customer Care Agents', level: 'SUB_FUNCTION' },
  { key: 'ai_platform.recommendations', name: 'AI Product Recommendations', deps: ['ai_platform', 'products', 'search'] },
  { key: 'ai_platform.image_matching', name: 'AI Image Product Matching', deps: ['media_360.visual_matching'] },
  { key: 'ai_platform.revenue_guardian', name: 'AI Revenue Guardian' },
  { key: 'ai_platform.fraud_detection', name: 'AI Fraud Detection', deps: ['fraud_risk'] },
  { key: 'ai_platform.sales_agent', name: 'AI Sales Agent' },
  { key: 'ai_platform.marketing_agent', name: 'AI Marketing Agent' },

  // ---- §9 Workflow engine ----
  { key: 'workflow_engine', name: 'Enterprise Workflow Engine' },
  { key: 'workflow_engine.vendor_onboarding', name: 'Vendor Onboarding Workflow', deps: ['vendors'] },
  { key: 'workflow_engine.kyc', name: 'KYC Workflow', deps: ['vendors.kyc'] },
  { key: 'workflow_engine.fraud', name: 'Fraud Workflow', deps: ['fraud_risk'] },
  { key: 'workflow_engine.revenue_recovery', name: 'Revenue Recovery Workflow', deps: ['ai_platform.revenue_guardian'] },
  { key: 'workflow_engine.automatic_settlement', name: 'Automatic Settlement Workflow', financial: true, deps: ['vendor_settlement.automatic_bank_transfer'] },
  { key: 'workflow_engine.customer_notification', name: 'Customer Notification Workflow', deps: ['notifications'] },

  // ---- §15 Developer platform ----
  { key: 'developer_platform', name: 'Developer Platform' },
  { key: 'developer_platform.rest_api', name: 'REST API', level: 'INTEGRATION' },
  { key: 'developer_platform.graphql', name: 'GraphQL', level: 'INTEGRATION' },
  { key: 'developer_platform.webhooks', name: 'Webhooks' },
  { key: 'developer_platform.oauth', name: 'OAuth', level: 'INTEGRATION' },
  { key: 'developer_platform.api_keys', name: 'API Keys' },
  { key: 'developer_platform.sdks', name: 'SDKs' },
  { key: 'developer_platform.sandbox', name: 'Sandbox' },
  { key: 'developer_platform.external_integrations', name: 'External Platform Integrations', level: 'INTEGRATION' },
  { key: 'developer_platform.api_analytics', name: 'API Analytics' },
  { key: 'developer_platform.developer_marketplace', name: 'Developer Marketplace' },

  // ---- Analytics & intelligence ----
  { key: 'analytics', name: 'Analytics' },
  { key: 'business_intelligence', name: 'Business Intelligence', deps: ['analytics'] },

  // ---- §10 Communication controls ----
  { key: 'communication_hub', name: 'Communication Hub' },
  { key: 'communication_hub.email', name: 'Email' },
  { key: 'communication_hub.sms', name: 'SMS' },
  { key: 'communication_hub.whatsapp', name: 'WhatsApp', level: 'INTEGRATION' },
  { key: 'communication_hub.telegram', name: 'Telegram Integration', level: 'INTEGRATION', description: 'Official WMPC Telegram Bot channel into the existing marketplace (not a second marketplace)' },
  { key: 'communication_hub.telegram.shopping', name: 'Telegram Shopping', level: 'INTEGRATION', deps: ['communication_hub.telegram', 'products', 'search'] },
  { key: 'communication_hub.telegram.mini_app', name: 'Telegram Mini App', level: 'INTEGRATION', deps: ['communication_hub.telegram'] },
  { key: 'communication_hub.telegram.image_search', name: 'Telegram Image Search', level: 'INTEGRATION', deps: ['communication_hub.telegram', 'search.image'] },
  { key: 'communication_hub.telegram.voice_search', name: 'Telegram Voice Search', level: 'INTEGRATION', deps: ['communication_hub.telegram', 'search.voice'] },
  { key: 'communication_hub.telegram.inline_search', name: 'Telegram Inline Search', level: 'INTEGRATION', deps: ['communication_hub.telegram.shopping'] },
  { key: 'communication_hub.telegram.checkout', name: 'Telegram Checkout', level: 'INTEGRATION', financial: true, deps: ['communication_hub.telegram', 'payments.engine.checkout'] },
  { key: 'communication_hub.telegram.notifications', name: 'Telegram Notifications', level: 'INTEGRATION', deps: ['communication_hub.telegram', 'notifications'] },
  { key: 'communication_hub.telegram.promotions', name: 'Telegram Promotions', level: 'INTEGRATION', deps: ['communication_hub.telegram', 'communication_hub.announcements'] },
  { key: 'communication_hub.telegram.ai_customer_care', name: 'Telegram AI Customer Care', level: 'INTEGRATION', deps: ['communication_hub.telegram', 'ai_platform.customer_care'] },
  { key: 'communication_hub.telegram.vendor_tools', name: 'Telegram Vendor Tools', level: 'INTEGRATION', deps: ['communication_hub.telegram', 'vendors'] },
  { key: 'communication_hub.voice', name: 'Voice Calls' },
  { key: 'communication_hub.push', name: 'Push Notifications', deps: ['notifications'] },
  { key: 'communication_hub.in_app_chat', name: 'In-App Chat' },
  { key: 'communication_hub.customer_messaging', name: 'Customer Messaging' },
  { key: 'communication_hub.ai_conversations', name: 'AI Customer Conversations', deps: ['ai_platform.customer_care'] },
  { key: 'communication_hub.announcements', name: 'Announcements & Promotional Notifications', description: 'Centralized announcement bar, notification center, campaign/promotion delivery, scheduling, frequency controls and analytics' },
  { key: 'communication_hub.announcements.bar', name: 'Announcement Bar' },
  { key: 'communication_hub.announcements.promotional', name: 'Promotional Notifications' },
  { key: 'communication_hub.announcements.email', name: 'Email Announcements' },
  { key: 'communication_hub.announcements.sms', name: 'SMS Announcements' },
  { key: 'communication_hub.announcements.whatsapp', name: 'WhatsApp Announcements', level: 'INTEGRATION' },
  { key: 'communication_hub.announcements.telegram', name: 'Telegram Announcements', level: 'INTEGRATION', deps: ['communication_hub.telegram.promotions'] },
  { key: 'communication_hub.announcements.push', name: 'Push Notifications' },
  { key: 'communication_hub.announcements.in_app', name: 'In-App Announcements' },
  { key: 'communication_hub.announcements.vendor', name: 'Vendor Announcements' },
  { key: 'communication_hub.announcements.customer', name: 'Customer Announcements' },
  { key: 'notifications', name: 'Notifications', description: 'Notification center & orchestration' },

  // ---- Governance ----
  { key: 'fraud_risk', name: 'Fraud & Risk', deps: ['payments'] },
  { key: 'audit_compliance', name: 'Audit & Compliance' },

  // ---- §12 360° / 3D commerce ----
  { key: 'media_360', name: '360° / 3D Commerce' },
  { key: 'media_360.viewer_360_product', name: '360° Product Viewer' },
  { key: 'media_360.viewer_360_event', name: '360° Event Viewer' },
  { key: 'media_360.viewer_3d_product', name: '3D Product Viewer' },
  { key: 'media_360.content_3d_event', name: '3D Event Content' },
  { key: 'media_360.multi_angle_capture', name: 'Multi-Angle Capture' },
  { key: 'media_360.camera_capture', name: 'Camera-Assisted Capture', deps: ['media_360.multi_angle_capture'] },
  { key: 'media_360.ai_image_processing', name: 'AI Image Processing', deps: ['ai_platform'] },
  { key: 'media_360.visual_matching', name: 'Visual Product Matching', deps: ['ai_platform'] },

  // ---- Ecosystem ----
  { key: 'app_marketplace', name: 'App Marketplace' },
  { key: 'ai_agent_marketplace', name: 'AI Agent Marketplace', deps: ['ai_platform'] },
  { key: 'white_label', name: 'White Label' },
];
