/**
 * WMPC WhatsApp Commerce Channel — constants.
 *
 * WhatsApp is a *channel*, not a separate marketplace. These constants define
 * only the WhatsApp integration surface. Commerce facts (catalog, pricing,
 * cart, checkout, orders, payments, wallet, settlement) always come from the
 * authoritative WMPC services.
 */

export const WHATSAPP_CHANNEL_NAME = 'whatsapp';

/** Providers / entities under which WhatsApp events are logged in WMPC. */
export const WHATSAPP_WEBHOOK_PROVIDER = 'whatsapp';
export const WHATSAPP_IDENTITY_PROVIDER = 'whatsapp';

/** Config keys inside OmnichannelChannel.config (non-secret). */
export const WHATSAPP_CONFIG_KEYS = {
  /** WhatsApp Business Account ID */
  businessAccountId: 'business_account_id',
  /** Phone Number ID (Cloud API) */
  phoneNumberId: 'phone_number_id',
  /** Environment: sandbox | production */
  environment: 'environment',
  /** Webhook URL configured with Meta */
  webhookUrl: 'webhook_url',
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
  /** AI shopping / image search / voice shopping toggles */
  aiShoppingEnabled: 'ai_shopping_enabled',
  imageSearchEnabled: 'image_search_enabled',
  voiceShoppingEnabled: 'voice_shopping_enabled',
  /** Payment-links short-lived TTL (seconds) */
  paymentLinkTtlSeconds: 'payment_link_ttl_seconds',
} as const;

/**
 * Secret keys stored in the existing WMPC SecretEntry table (encrypted via the
 * existing secrets-management architecture). Never returned to clients/vendors
 * and never echoed into WhatsApp messages.
 */
export const WHATSAPP_SECRET_KEYS = {
  /** Meta Cloud API access token */
  accessToken: 'whatsapp.access_token',
  /** Meta App Secret (webhook signature verification) */
  appSecret: 'whatsapp.app_secret',
  /** Webhook verify token (GET hub.challenge) */
  verifyToken: 'whatsapp.webhook_verify_token',
} as const;

/** Idempotency namespaces used to derive keys across the WMPC pipeline. */
export const WHATSAPP_IDEMPOTENCY_PREFIX = 'wmpc_wa';

/** Intents the AI WhatsApp assistant understands (mapped to WMPC actions). */
export const WHATSAPP_INTENTS = [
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
] as const;
export type WhatsAppIntent = (typeof WHATSAPP_INTENTS)[number];

/** WhatsApp media types supported by the Meta Cloud API. */
export const WHATSAPP_MEDIA_TYPES = ['image', 'audio', 'video', 'document', 'sticker'] as const;
export type WhatsAppMediaType = (typeof WHATSAPP_MEDIA_TYPES)[number];

/** Event types the WhatsApp webhook engine handles. */
export const WHATSAPP_WEBHOOK_EVENT_TYPES = [
  'MESSAGE_TEXT',
  'MESSAGE_IMAGE',
  'MESSAGE_AUDIO',
  'MESSAGE_VIDEO',
  'MESSAGE_INTERACTIVE',
  'MESSAGE_TEMPLATE',
  'MESSAGE_DOCUMENT',
  'MESSAGE_STICKER',
  'STATUS',
  'ERROR',
] as const;
export type WhatsAppWebhookEventType = (typeof WHATSAPP_WEBHOOK_EVENT_TYPES)[number];

/** WhatsApp commerce analytics event tags (recorded via WMPC AnalyticsEvent). */
export const WHATSAPP_ANALYTICS = {
  conversation: 'wa_conversation',
  productSearch: 'wa_product_search',
  imageSearch: 'wa_image_search',
  voiceSearch: 'wa_voice_search',
  assistantSearch: 'wa_ai_assistant_search',
  productView: 'wa_product_view',
  addToCart: 'wa_add_to_cart',
  viewCart: 'wa_view_cart',
  checkoutStart: 'wa_checkout_start',
  paymentAttempt: 'wa_payment_attempt',
  paymentSuccess: 'wa_payment_success',
  paymentFailed: 'wa_payment_failed',
  orderCreated: 'wa_order_created',
  orderTracked: 'wa_order_tracked',
  support: 'wa_customer_support',
  escalation: 'wa_human_escalation',
  aiResolution: 'wa_ai_resolution',
  cartAbandoned: 'wa_cart_abandoned',
} as const;
