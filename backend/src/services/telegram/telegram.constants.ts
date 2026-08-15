/**
 * WMPC Telegram Commerce Channel — constants.
 *
 * Telegram is a *channel*, not a separate marketplace. These constants define
 * only the Telegram integration surface. Commerce facts (catalog, pricing,
 * cart, checkout, orders, payments, wallet, settlement) always come from the
 * authoritative WMPC services.
 */

export const TELEGRAM_CHANNEL_NAME = 'telegram';

/** Providers / entities under which Telegram events are logged in WMPC. */
export const TELEGRAM_WEBHOOK_PROVIDER = 'telegram';
export const TELEGRAM_IDENTITY_PROVIDER = 'telegram';

/** Config keys inside OmnichannelChannel.config (non-secret). */
export const TELEGRAM_CONFIG_KEYS = {
  /** Telegram bot username (e.g. WMPCBot) */
  botUsername: 'bot_username',
  /** Bot display name / branding */
  botDisplayName: 'bot_display_name',
  /** Environment: sandbox | production */
  environment: 'environment',
  /** Public webhook URL configured with Telegram */
  webhookUrl: 'webhook_url',
  /** Mini App URL (Telegram WebApp) */
  miniAppUrl: 'mini_app_url',
  /** Feature toggles */
  features: 'features',
  /** Message templates (non-secret static templates) */
  templates: 'templates',
  /** Supported payment providers */
  paymentProviders: 'payment_providers',
  /** Supported countries */
  supportedCountries: 'supported_countries',
  /** Supported currencies */
  supportedCurrencies: 'supported_currencies',
  /** AI shopping / image search / voice shopping / mini app / inline toggles */
  aiShoppingEnabled: 'ai_shopping_enabled',
  imageSearchEnabled: 'image_search_enabled',
  voiceShoppingEnabled: 'voice_shopping_enabled',
  miniAppEnabled: 'mini_app_enabled',
  inlineSearchEnabled: 'inline_search_enabled',
  checkoutEnabled: 'checkout_enabled',
  notificationsEnabled: 'notifications_enabled',
  promotionsEnabled: 'promotions_enabled',
  vendorToolsEnabled: 'vendor_tools_enabled',
  /** Payment-links short-lived TTL (seconds) */
  paymentLinkTtlSeconds: 'payment_link_ttl_seconds',
  /** Deep-link base (t.me/<bot>?start=…) */
  deepLinkBase: 'deep_link_base',
} as const;

/**
 * Secret keys stored in the existing WMPC SecretEntry table (encrypted via the
 * existing secrets-management architecture). Never returned to clients/vendors
 * and never echoed into Telegram messages.
 */
export const TELEGRAM_SECRET_KEYS = {
  /** Telegram Bot API token from @BotFather */
  botToken: 'telegram.bot_token',
  /** Optional webhook secret_token (X-Telegram-Bot-Api-Secret-Token) */
  webhookSecret: 'telegram.webhook_secret',
} as const;

/** Idempotency namespaces used to derive keys across the WMPC pipeline. */
export const TELEGRAM_IDEMPOTENCY_PREFIX = 'wmpc_tg';

/** Intents the AI Telegram assistant understands (mapped to WMPC actions). */
export const TELEGRAM_INTENTS = [
  'SEARCH',
  'IMAGE_SEARCH',
  'VOICE_SEARCH',
  'AI_ASSISTANT',
  'PRODUCT_DETAILS',
  'ADD_TO_CART',
  'VIEW_CART',
  'CHECKOUT',
  'PAY',
  'TRACK_ORDER',
  'CUSTOMER_SUPPORT',
  'HUMAN',
  'MENU',
  'HELLO',
  'WISHLIST',
  'DEALS',
  'ACCOUNT',
  'WALLET',
  'LINK_ACCOUNT',
  'UNLINK_ACCOUNT',
  'NOTIFICATIONS',
] as const;
export type TelegramIntent = (typeof TELEGRAM_INTENTS)[number];

/** Telegram update types handled by the webhook engine. */
export const TELEGRAM_WEBHOOK_EVENT_TYPES = [
  'MESSAGE_TEXT',
  'MESSAGE_PHOTO',
  'MESSAGE_VOICE',
  'MESSAGE_AUDIO',
  'MESSAGE_VIDEO',
  'MESSAGE_DOCUMENT',
  'MESSAGE_STICKER',
  'CALLBACK_QUERY',
  'INLINE_QUERY',
  'CHOSEN_INLINE_RESULT',
  'PRE_CHECKOUT_QUERY',
  'SUCCESSFUL_PAYMENT',
  'WEB_APP_DATA',
  'MY_CHAT_MEMBER',
  'STATUS',
  'ERROR',
] as const;
export type TelegramWebhookEventType = (typeof TELEGRAM_WEBHOOK_EVENT_TYPES)[number];

/** Telegram commerce analytics event tags (recorded via WMPC AnalyticsEvent). */
export const TELEGRAM_ANALYTICS = {
  conversation: 'tg_conversation',
  productSearch: 'tg_product_search',
  imageSearch: 'tg_image_search',
  voiceSearch: 'tg_voice_search',
  assistantSearch: 'tg_ai_assistant_search',
  inlineSearch: 'tg_inline_search',
  productView: 'tg_product_view',
  addToCart: 'tg_add_to_cart',
  viewCart: 'tg_view_cart',
  checkoutStart: 'tg_checkout_start',
  paymentAttempt: 'tg_payment_attempt',
  paymentSuccess: 'tg_payment_success',
  paymentFailed: 'tg_payment_failed',
  orderCreated: 'tg_order_created',
  orderTracked: 'tg_order_tracked',
  support: 'tg_customer_support',
  escalation: 'tg_human_escalation',
  aiResolution: 'tg_ai_resolution',
  cartAbandoned: 'tg_cart_abandoned',
  accountLinked: 'tg_account_linked',
  accountUnlinked: 'tg_account_unlinked',
  miniAppOpen: 'tg_mini_app_open',
  deepLink: 'tg_deep_link',
  notificationSent: 'tg_notification_sent',
  promotionSent: 'tg_promotion_sent',
} as const;

/** Platform Feature Control keys for independent Telegram feature toggles. */
export const TELEGRAM_FEATURE_KEYS = {
  integration: 'communication_hub.telegram',
  shopping: 'communication_hub.telegram.shopping',
  miniApp: 'communication_hub.telegram.mini_app',
  imageSearch: 'communication_hub.telegram.image_search',
  voiceSearch: 'communication_hub.telegram.voice_search',
  inlineSearch: 'communication_hub.telegram.inline_search',
  checkout: 'communication_hub.telegram.checkout',
  notifications: 'communication_hub.telegram.notifications',
  promotions: 'communication_hub.telegram.promotions',
  aiCare: 'communication_hub.telegram.ai_customer_care',
  vendorTools: 'communication_hub.telegram.vendor_tools',
  announcements: 'communication_hub.announcements.telegram',
} as const;
