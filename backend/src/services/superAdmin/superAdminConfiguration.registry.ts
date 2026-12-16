// ============================================================
// Super Admin configuration registry
//
// One declarative description of every external API the platform talks to, so
// the Super Admin dashboard can show and edit them from one place instead of
// nine screens. This module is deliberately PURE: no Prisma, no process.env, no
// imports from the provider modules. It is the single place where "which key
// does Twilio read" is written down, and the service layer wires each entry to
// the module that already owns the validation and the crypto.
//
// Why the descriptors name the secret_entries keys instead of re-deriving them:
// every provider config module keeps its own `*_SECRET_KEYS` map, and a hub that
// guessed at key names would silently write a row nothing reads. `registry.test`
// asserts every `secretKey` here is still one of the module's own keys, so the
// two cannot drift apart.
// ============================================================

/** How the value reaches the code that uses it. */
export type ConfigSource =
  /** `secret_entries`, encrypted at rest — the hub can read status and write it. */
  | 'vault'
  /** `platform_settings` row owned by the module — writable, not encrypted. */
  | 'settings'
  /** Environment only. Status is reportable; changing it is a deploy, not a click. */
  | 'env';

export type ConfigFieldKind = 'text' | 'password' | 'number' | 'url' | 'bool' | 'select';

/** A non-secret setting the hub renders as an input and passes to the module's saver. */
export interface ConfigField {
  /** Property name in the module's own input object. */
  name: string;
  label: string;
  kind: ConfigFieldKind;
  options?: string[];
  help?: string;
  min?: number;
  max?: number;
}

/** One credential the integration needs. */
export interface CredentialField {
  /** Property name in the module's input object (`authToken`, `clientSecret`…). */
  name: string;
  label: string;
  source: ConfigSource;
  /** `secret_entries.key` — only for `source: 'vault'`. */
  secretKey?: string;
  /** Env var that also satisfies it, for `source: 'env'` and for fallbacks. */
  envVar?: string;
  /** Without it the module reports `configured: false`. */
  required: boolean;
}

export type IntegrationGroup =
  | 'payments'
  | 'messaging'
  | 'commerce'
  | 'connectivity'
  | 'social'
  | 'discovery'
  | 'storage'
  | 'ai'
  | 'media'
  | 'security'
  | 'logistics'
  | 'compliance';

export interface ApiIntegrationDescriptor {
  id: string;
  label: string;
  group: IntegrationGroup;
  /** One line for the admin: what breaks if this is off. */
  purpose: string;
  credentials: CredentialField[];
  /** Public (non-secret) fields the module validates. Empty ⇒ nothing to tune here. */
  fields: ConfigField[];
  /**
   * True when a vault credential exists but cannot be decrypted with the current
   * master key — the state a key written before the master-key fix is in.
   * Filled in by the service, not the module.
   */
  advancedHref?: string;
  advancedLabel?: string;
  /** The module cannot accept a partial write (it overwrites the whole row). */
  replaceWholeConfig?: boolean;
}

const TIMEOUT_FIELD: ConfigField = {
  name: 'timeoutMs',
  label: 'Request timeout (ms)',
  kind: 'number',
  min: 1000,
  max: 60000,
  help: 'Per-request upstream timeout. The module clamps to 1s–60s.',
};

const ENABLED_FIELD: ConfigField = {
  name: 'enabled',
  label: 'Enabled',
  kind: 'bool',
  help: 'Turning this off stops outbound calls; historical orders and receipts are untouched.',
};

export const API_INTEGRATIONS: ApiIntegrationDescriptor[] = [
  {
    id: 'googleads',
    label: 'Google Ads',
    group: 'social',
    purpose: 'Consent-gated, server-verified conversion measurement for Google Ads campaigns.',
    credentials: [
      { name: 'clientId', label: 'OAuth client ID', source: 'env', envVar: 'GOOGLE_ADS_CLIENT_ID', required: false },
      { name: 'clientSecret', label: 'OAuth client secret', source: 'env', envVar: 'GOOGLE_ADS_CLIENT_SECRET', required: false },
      { name: 'developerToken', label: 'Developer token', source: 'env', envVar: 'GOOGLE_ADS_DEVELOPER_TOKEN', required: false },
      { name: 'oauthStateSecret', label: 'OAuth state secret', source: 'env', envVar: 'GOOGLE_ADS_OAUTH_STATE_SECRET', required: false },
      { name: 'tokenEncryptionKey', label: 'Token encryption key', source: 'env', envVar: 'GOOGLE_ADS_TOKEN_ENCRYPTION_KEY', required: false },
    ],
    fields: [ENABLED_FIELD, TIMEOUT_FIELD],
  },
  {
    id: 'twilio',
    label: 'Twilio',
    group: 'messaging',
    purpose: 'SMS OTP, transactional WhatsApp sender and voice verification.',
    credentials: [
      { name: 'accountSid', label: 'Account SID', source: 'vault', secretKey: 'nigerian.provider.twilio.account_sid', required: true },
      { name: 'authToken', label: 'Auth token', source: 'vault', secretKey: 'nigerian.provider.twilio.auth_token', required: true },
    ],
    fields: [
      ENABLED_FIELD,
      TIMEOUT_FIELD,
      { name: 'senderNumber', label: 'Sending number', kind: 'text', help: 'E.164, e.g. +2348012345678' },
      { name: 'messagingServiceSid', label: 'Messaging service SID', kind: 'text', help: 'MG… — optional if a sender number is set' },
      { name: 'verifyServiceSid', label: 'Verify service SID', kind: 'text', help: 'VA… — needed for OTP flows' },
      { name: 'whatsappFrom', label: 'WhatsApp sender', kind: 'text', help: 'E.164' },
      { name: 'voiceFrom', label: 'Voice caller ID', kind: 'text', help: 'E.164' },
      { name: 'voiceAnswerUrl', label: 'Voice answer URL', kind: 'url', help: 'Must be public HTTPS' },
      { name: 'webhookUrl', label: 'Status webhook URL', kind: 'url', help: 'Must be public HTTPS' },
    ],
    advancedHref: '/dashboard/admin/settings',
    advancedLabel: 'SMS provider settings',
  },
  {
    id: 'vonage',
    label: 'Vonage (Nexmo)',
    group: 'messaging',
    purpose: 'Alternate SMS/voice route and signature verification.',
    credentials: [
      { name: 'apiKey', label: 'API key', source: 'vault', secretKey: 'nigerian.provider.vonage.api_key', required: true },
      { name: 'apiSecret', label: 'API secret', source: 'vault', secretKey: 'nigerian.provider.vonage.api_secret', required: true },
      { name: 'privateKey', label: 'JWT private key', source: 'vault', secretKey: 'nigerian.provider.vonage.private_key', required: false },
      { name: 'signatureSecret', label: 'Signature secret', source: 'vault', secretKey: 'nigerian.provider.vonage.signature_secret', required: false },
    ],
    fields: [
      ENABLED_FIELD,
      TIMEOUT_FIELD,
      { name: 'senderId', label: 'Sender ID', kind: 'text' },
      { name: 'brand', label: 'Brand (verified sender)', kind: 'text' },
      { name: 'applicationId', label: 'Application ID', kind: 'text', help: 'Required for voice/webhook JWT' },
      { name: 'webhookUrl', label: 'Status webhook URL', kind: 'url' },
    ],
  },
  {
    id: 'vtpass',
    label: 'VTPass (electricity)',
    group: 'commerce',
    purpose: 'Prepaid electricity purchases, meter verification and provider refunds.',
    credentials: [
      { name: 'apiKey', label: 'API key', source: 'vault', secretKey: 'nigerian.provider.vtpass.api_key', required: true },
      { name: 'publicKey', label: 'Public key', source: 'vault', secretKey: 'nigerian.provider.vtpass.public_key', required: true },
      { name: 'secretKey', label: 'Secret key', source: 'vault', secretKey: 'nigerian.provider.vtpass.secret_key', required: true },
    ],
    fields: [
      ENABLED_FIELD,
      TIMEOUT_FIELD,
      { name: 'environment', label: 'Environment', kind: 'select', options: ['sandbox', 'live'] },
    ],
  },
  {
    id: 'reloadly',
    label: 'Reloadly (international airtime)',
    group: 'connectivity',
    purpose: 'International airtime top-ups; the WMPC request id is forwarded for provider-side idempotency.',
    // This module keeps its pair inside its own platform_settings row (not the
    // vault), so the hub writes through the module and labels it honestly.
    credentials: [
      { name: 'clientId', label: 'Client ID', source: 'settings', envVar: 'RELOADLY_CLIENT_ID', required: true },
      { name: 'clientSecret', label: 'Client secret', source: 'settings', envVar: 'RELOADLY_CLIENT_SECRET', required: true },
    ],
    fields: [
      ENABLED_FIELD,
      TIMEOUT_FIELD,
      { name: 'environment', label: 'Environment', kind: 'select', options: ['sandbox', 'live'] },
    ],
  },
  {
    id: 'herosms',
    label: 'HeroSMS (OTP activations)',
    group: 'connectivity',
    purpose: 'OTP receipt activations and virtual numbers; the API key is sealed in the vault and can fall back to HEROSMS_API_KEY.',
    credentials: [
      { name: 'apiKey', label: 'API key', source: 'vault', secretKey: 'nigerian.provider.herosms.api_key', envVar: 'HEROSMS_API_KEY', required: true },
    ],
    fields: [ENABLED_FIELD, TIMEOUT_FIELD],
    advancedHref: '/dashboard/admin/ng-services',
    advancedLabel: 'Nigerian services provider settings',
  },
  {
    id: 'gds',
    label: 'GDS (gift-card marketplace)',
    group: 'commerce',
    purpose: 'Third-party gift-card buy/sell quotes against the external marketplace.',
    credentials: [
      { name: 'clientId', label: 'Client ID', source: 'settings', envVar: 'GDS_CLIENT_ID', required: true },
      { name: 'clientSecret', label: 'Client secret', source: 'settings', envVar: 'GDS_CLIENT_SECRET', required: true },
    ],
    fields: [
      ENABLED_FIELD,
      TIMEOUT_FIELD,
      { name: 'environment', label: 'Environment', kind: 'select', options: ['sandbox', 'live'] },
      { name: 'baseUrl', label: 'Base URL', kind: 'url' },
    ],
  },
  {
    id: 'airalo',
    label: 'Airalo (eSIM)',
    group: 'connectivity',
    purpose: 'eSIM packages, provisioning and usage for the live catalogue.',
    credentials: [
      { name: 'clientId', label: 'Client ID', source: 'vault', secretKey: 'nigerian.provider.airalo.client_id', required: true },
      { name: 'clientSecret', label: 'Client secret', source: 'vault', secretKey: 'nigerian.provider.airalo.client_secret', required: true },
    ],
    fields: [
      ENABLED_FIELD,
      TIMEOUT_FIELD,
      { name: 'environment', label: 'Environment', kind: 'select', options: ['sandbox', 'production'] },
      { name: 'brandSettingsName', label: 'Brand settings name', kind: 'text', help: 'Airalo profile whose top-up URL is used' },
    ],
  },
  {
    id: 'truphone',
    label: 'Truphone (SIM/eSIM)',
    group: 'connectivity',
    purpose: 'SIM lifecycle, activation and status webhooks.',
    credentials: [
      { name: 'clientId', label: 'Client ID', source: 'vault', secretKey: 'nigerian.provider.truphone.client_id', required: true },
      { name: 'clientSecret', label: 'Client secret', source: 'vault', secretKey: 'nigerian.provider.truphone.client_secret', required: true },
      { name: 'webhookUsername', label: 'Webhook basic-auth user', source: 'vault', secretKey: 'nigerian.provider.truphone.webhook_username', required: false },
      { name: 'webhookPassword', label: 'Webhook basic-auth password', source: 'vault', secretKey: 'nigerian.provider.truphone.webhook_password', required: false },
    ],
    fields: [
      ENABLED_FIELD,
      TIMEOUT_FIELD,
      { name: 'activationMode', label: 'Activation mode', kind: 'select', options: ['first_usage', 'immediate'] },
      { name: 'webhookUrl', label: 'Webhook URL (for the provider)', kind: 'url' },
    ],
  },
  {
    id: 'whatsapp',
    label: 'WhatsApp Business (Meta Cloud API)',
    group: 'social',
    purpose: 'Cart, checkout links, order updates and AI shopping over WhatsApp.',
    credentials: [
      { name: 'accessToken', label: 'Access token', source: 'vault', secretKey: 'whatsapp.access_token', required: true },
      { name: 'appSecret', label: 'App secret', source: 'vault', secretKey: 'whatsapp.app_secret', required: true },
      { name: 'verifyToken', label: 'Webhook verify token', source: 'vault', secretKey: 'whatsapp.webhook_verify_token', required: true },
    ],
    fields: [
      ENABLED_FIELD,
      { name: 'environment', label: 'Environment', kind: 'text', help: 'Free-form label stored with the config (e.g. sandbox, live)' },
      { name: 'businessAccountId', label: 'WhatsApp Business account ID', kind: 'text' },
      { name: 'phoneNumberId', label: 'Phone number ID', kind: 'text' },
      { name: 'webhookUrl', label: 'Webhook URL', kind: 'url' },
      { name: 'paymentLinkTtlSeconds', label: 'Payment link TTL (s)', kind: 'number', min: 60, max: 86400 },
    ],
    advancedHref: '/dashboard/admin/settings',
    advancedLabel: 'Commerce bridge settings',
  },
  {
    id: 'telegram',
    label: 'Telegram bot',
    group: 'social',
    purpose: 'Bot checkout, mini-app session, AI customer care and vendor tools.',
    credentials: [
      { name: 'botToken', label: 'Bot token (@BotFather)', source: 'vault', secretKey: 'telegram.bot_token', required: true },
      { name: 'webhookSecret', label: 'Webhook secret token', source: 'vault', secretKey: 'telegram.webhook_secret', required: false },
    ],
    fields: [
      ENABLED_FIELD,
      { name: 'environment', label: 'Environment', kind: 'text' },
      { name: 'botUsername', label: 'Bot username', kind: 'text', help: 'Without the leading @' },
      { name: 'botDisplayName', label: 'Bot display name', kind: 'text' },
      { name: 'webhookUrl', label: 'Webhook URL', kind: 'url' },
      { name: 'miniAppUrl', label: 'Mini-app URL', kind: 'url' },
      { name: 'deepLinkBase', label: 'Deep-link base', kind: 'url' },
      { name: 'paymentLinkTtlSeconds', label: 'Payment link TTL (s)', kind: 'number', min: 60, max: 86400 },
    ],
    advancedHref: '/dashboard/admin/telegram',
    advancedLabel: 'Telegram admin (health, test connection, set webhook)',
  },
  {
    id: 'smm_panels',
    label: 'SMM panel providers',
    group: 'social',
    purpose: 'Outbound fulfilment for the social media services catalogue.',
    // One vault entry per provider code: smm.provider.<CODE>.api_key. The list is
    // dynamic (providers are data, not code), so the service resolves it and the
    // descriptors stay a fixed, testable shape.
    credentials: [],
    fields: [],
    advancedHref: '/dashboard/admin/smm',
    advancedLabel: 'SMM service management (store keys, sync, delete)',
  },
  {
    id: 'paystack',
    label: 'Paystack',
    group: 'payments',
    purpose: 'Card charges, authorisations, refunds and webhook verification (HMAC-SHA512).',
    credentials: [
      { name: 'secretKey', label: 'Secret key', source: 'env', envVar: 'PAYSTACK_SECRET_KEY', required: true },
    ],
    fields: [],
    // The gateway reads a validated env var on every request; there is no DB path
    // to override it, so the hub reports state and says where to change it.
  },
  {
    id: 'flutterwave',
    label: 'Flutterwave',
    group: 'payments',
    purpose: 'Alternate gateway for card charges and webhook verification.',
    credentials: [
      { name: 'secretKey', label: 'Secret key', source: 'env', envVar: 'FLUTTERWAVE_SECRET_KEY', required: true },
      { name: 'webhookHash', label: 'Webhook secret hash', source: 'env', envVar: 'FLUTTERWAVE_WEBHOOK_SECRET_HASH', required: false },
    ],
    fields: [],
  },
  {
    id: 'sandbox_payout',
    label: 'Sandbox payout provider',
    group: 'payments',
    purpose:
      'Signs and verifies vendor-payout transfer callbacks for the built-in sandbox provider; a production process without it cannot verify a callback and fails closed.',
    credentials: [
      {
        name: 'webhookSecret',
        label: 'Webhook signing secret',
        source: 'env',
        envVar: 'PAYOUT_SANDBOX_WEBHOOK_SECRET',
        required: false,
      },
    ],
    fields: [],
    // Optional by design, which is why `required` is false: outside production
    // sandboxPayout.provider.ts derives a stable local secret from
    // JWT_ACCESS_SECRET, and in production it throws rather than accept a
    // callback it cannot verify. Registered here because the config-registry
    // guard requires every credential-shaped env var to be visible to an admin.
  },
  {
    id: 'search',
    label: 'Meilisearch',
    group: 'discovery',
    purpose: 'Indexing and query side of platform search quality.',
    credentials: [
      { name: 'apiKey', label: 'API key', source: 'env', envVar: 'MEILISEARCH_API_KEY', required: false },
      { name: 'url', label: 'Server URL', source: 'env', envVar: 'MEILISEARCH_URL', required: false },
    ],
    fields: [],
  },
  {
    id: 'search_ocr',
    label: 'Search image OCR',
    group: 'discovery',
    purpose: 'Optional text extraction inside photos for unified image search (mode 3). Off by default: without it no uploaded image ever leaves the WMPC API.',
    credentials: [
      { name: 'apiUrl', label: 'OCR endpoint URL', source: 'env', envVar: 'SEARCH_OCR_API_URL', required: false },
      { name: 'apiKey', label: 'OCR API key', source: 'env', envVar: 'SEARCH_OCR_API_KEY', required: false },
    ],
    fields: [],
  },
  {
    id: 'gift_card_store',
    label: 'Gift-card store',
    group: 'commerce',
    purpose: 'First-party gift-card storefront: credential-envelope encryption and HMAC verification of payment/refund webhooks.',
    credentials: [
      // Optional by design: giftCardSecrets.ts derives a domain-separated key
      // from JWT_ACCESS_SECRET when this is unset. Production should set it so
      // rotating the JWT secret cannot orphan stored envelopes.
      { name: 'encryptionKey', label: 'Credential envelope key (32+ chars)', source: 'env', envVar: 'GIFT_CARD_ENCRYPTION_KEY', required: false },
      // Without it the webhook handler answers 503 WEBHOOK_NOT_CONFIGURED
      // rather than accepting an unsigned event.
      { name: 'webhookSecret', label: 'Webhook HMAC secret', source: 'env', envVar: 'GIFT_CARD_WEBHOOK_SECRET', required: false },
    ],
    fields: [],
  },
  {
    id: 'stripe',
    label: 'Stripe',
    group: 'payments',
    purpose: 'Card charges and webhook signature verification for Stripe-backed checkouts.',
    credentials: [
      { name: 'secretKey', label: 'Secret key', source: 'env', envVar: 'STRIPE_SECRET_KEY', required: false },
      { name: 'webhookSecret', label: 'Webhook signing secret', source: 'env', envVar: 'STRIPE_WEBHOOK_SECRET', required: false },
    ],
    fields: [],
  },
  {
    id: 'paypal',
    label: 'PayPal',
    group: 'payments',
    purpose: 'PayPal checkout and webhook verification (sandbox/live selected by deployment).',
    credentials: [
      { name: 'clientId', label: 'Client ID', source: 'env', envVar: 'PAYPAL_CLIENT_ID', required: false },
      { name: 'clientSecret', label: 'Client secret', source: 'env', envVar: 'PAYPAL_CLIENT_SECRET', required: false },
      { name: 'webhookId', label: 'Webhook ID', source: 'env', envVar: 'PAYPAL_WEBHOOK_ID', required: false },
    ],
    fields: [],
  },
  {
    id: 'blockonomics',
    label: 'Blockonomics (Bitcoin)',
    group: 'payments',
    purpose: 'BTC payment intents, payer quotes, and verified intent callbacks. Configure each Blockonomics store callback with the WMPC callback path and BLOCKONOMICS_CALLBACK_SECRET.',
    credentials: [
      { name: 'apiKey', label: 'API key', source: 'env', envVar: 'BLOCKONOMICS_API_KEY', required: false },
      { name: 'callbackSecret', label: 'Callback secret (at least 32 characters)', source: 'env', envVar: 'BLOCKONOMICS_CALLBACK_SECRET', required: false },
    ],
    fields: [],
  },
  {
    id: 'sms_gateway',
    label: 'SMS gateway (generic HTTP)',
    group: 'messaging',
    purpose: 'Fallback SMS route used when the Twilio/Vonage providers are not configured.',
    credentials: [
      { name: 'apiUrl', label: 'API URL', source: 'env', envVar: 'SMS_API_URL', required: false },
      { name: 'apiKey', label: 'API key', source: 'env', envVar: 'SMS_API_KEY', required: false },
    ],
    fields: [],
  },
  {
    id: 'smtp',
    label: 'Transactional email (SMTP)',
    group: 'messaging',
    purpose: 'Order receipts, verification mail and admin notifications.',
    credentials: [
      { name: 'host', label: 'SMTP host', source: 'env', envVar: 'SMTP_HOST', required: true },
      { name: 'user', label: 'SMTP user', source: 'env', envVar: 'SMTP_USER', required: true },
      { name: 'pass', label: 'SMTP password', source: 'env', envVar: 'SMTP_PASS', required: true },
    ],
    fields: [],
  },
  {
    id: 'object_storage',
    label: 'Object storage (S3/R2)',
    group: 'storage',
    purpose: 'Product images, documents and exports when STORAGE_PROVIDER=s3.',
    credentials: [
      { name: 'bucket', label: 'Bucket', source: 'env', envVar: 'S3_BUCKET', required: false },
      { name: 'endpoint', label: 'Endpoint (R2/custom)', source: 'env', envVar: 'S3_ENDPOINT', required: false },
    ],
    fields: [],
  },
  {
    id: 'ai_runtime',
    label: 'WMPC AI runtime',
    group: 'ai',
    purpose: 'Self-hosted model runtime for recommendations, care and workforce agents.',
    credentials: [
      { name: 'baseUrl', label: 'Runtime URL', source: 'env', envVar: 'WMPC_AI_BASE_URL', required: false },
      { name: 'model', label: 'Model', source: 'env', envVar: 'WMPC_AI_MODEL', required: false },
    ],
    fields: [],
  },
  {
    id: 'ai_knowledge_embeddings',
    label: 'AI knowledge embeddings',
    group: 'ai',
    purpose:
      'Embeds the website records the assistant searches (products, categories, pages, posts) and the customer queries it matches them against. Without a key the platform falls back to the local hashed embedding, which needs no credential — so this is optional, and the console says which backend is live.',
    credentials: [
      { name: 'apiKey', label: 'Embedding API key', source: 'env', envVar: 'KNOWLEDGE_EMBEDDING_API_KEY', required: false },
    ],
    fields: [],
  },
  {
    id: 'image_background_removal',
    label: 'Product image background removal',
    group: 'media',
    purpose: 'Strips the background from vendor product photos during media processing; unset means uploads are stored as-is.',
    credentials: [
      { name: 'apiKey', label: 'API key', source: 'env', envVar: 'BG_REMOVAL_API_KEY', required: false },
    ],
    fields: [],
  },
  {
    id: 'barcode_lookup',
    label: 'Barcode lookup provider',
    group: 'commerce',
    purpose: 'Resolves a scanned barcode to a product name and brand when the marketplace catalogue has no record for it.',
    credentials: [
      { name: 'apiKey', label: 'API key', source: 'env', envVar: 'BARCODE_LOOKUP_API_KEY', required: false },
    ],
    fields: [],
  },
  {
    id: 'ai_speech',
    label: 'Speech-to-text provider',
    group: 'ai',
    purpose: 'Voice search transcription.',
    credentials: [
      { name: 'apiUrl', label: 'API URL', source: 'env', envVar: 'AI_STT_API_URL', required: false },
      { name: 'apiKey', label: 'API key', source: 'env', envVar: 'AI_STT_API_KEY', required: false },
    ],
    fields: [],
  },
  {
    id: 'live_streaming',
    label: 'Live-stream ingest',
    group: 'media',
    purpose: 'Per-stream playback URLs and RTMP publish keys for live commerce.',
    credentials: [
      { name: 'ingestBaseUrl', label: 'Ingest base URL', source: 'env', envVar: 'STREAM_INGEST_BASE_URL', required: false },
      { name: 'ingestSecret', label: 'Publish-key secret', source: 'env', envVar: 'STREAM_INGEST_SECRET', required: false },
    ],
    fields: [],
  },
  {
    id: 'delivery_providers',
    label: 'Delivery providers (courier / aggregator)',
    group: 'logistics',
    purpose:
      'Seals each delivery provider\'s API credentials and webhook secret at rest. Per-provider keys are entered on the provider row in the delivery admin console, not here — this variable is the platform key that encrypts them, so rotating it requires re-entering every provider secret.',
    credentials: [
      { name: 'credentialKey', label: 'Credential sealing key (AES-256-GCM)', source: 'env', envVar: 'DELIVERY_CREDENTIALS_KEY', required: false },
    ],
    fields: [],
  },
  {
    id: 'malware_scan',
    label: 'Malware scanning (ClamAV)',
    group: 'security',
    purpose: 'Upload scanning before files are served.',
    credentials: [
      { name: 'host', label: 'Scanner host', source: 'env', envVar: 'MALWARE_SCAN_HOST', required: false },
    ],
    fields: [],
  },
  {
    id: 'healthcare_verification',
    label: 'Healthcare licence verification',
    group: 'compliance',
    purpose:
      'Optional regulator/verification adapter for pharmacy licences and professional registrations. Without a key, verification is performed by human document review and no provider is ever marked regulator-verified automatically.',
    credentials: [
      { name: 'apiKey', label: 'Regulator verification API key', source: 'env', envVar: 'HEALTHCARE_VERIFICATION_API_KEY', required: false },
    ],
    fields: [],
  },
  {
    id: 'product_barcode',
    label: 'Product barcode lookup',
    group: 'discovery',
    purpose: 'Optional external barcode catalog lookup for the product management engine. Env-only; no local fake responses.',
    credentials: [
      { name: 'apiKey', label: 'API key', source: 'env', envVar: 'BARCODE_LOOKUP_API_KEY', required: false },
    ],
    fields: [],
  },
  {
    id: 'product_bg_removal',
    label: 'Product background removal',
    group: 'media',
    purpose: 'Optional external image background-removal provider for product media. Env-only; disabled when unconfigured.',
    credentials: [
      { name: 'apiKey', label: 'API key', source: 'env', envVar: 'BG_REMOVAL_API_KEY', required: true },
    ],
    fields: [],
  },
  {
    id: 'fx_rates',
    label: 'FX rate provider',
    group: 'commerce',
    purpose: 'Exchange rates for multi-currency listing prices. Converted prices are display-only; checkout and payments never read them.',
    credentials: [
      // Only the rest-api provider needs a key; wmpc-reference and manual work
      // without one, so the integration reports configured without it.
      { name: 'apiKey', label: 'FX provider API key', source: 'vault', secretKey: 'fx_provider_api_key', required: false },
    ],
    fields: [
      {
        name: 'provider',
        label: 'Rate provider',
        kind: 'select',
        options: ['manual', 'wmpc-reference', 'rest-api', 'open-er-api'],
        help: 'manual = admin-entered rates only; wmpc-reference = built-in display-only reference rates; rest-api = configured FX API; open-er-api = keyless public market rates (the gift-card default). Missing or stale rates report conversion unavailable — never invented.',
      },
      {
        name: 'refreshMinutes',
        label: 'Rate refresh interval (minutes)',
        kind: 'number',
        min: 1,
        max: 10080,
        help: 'How often the sync job re-pulls rates. The module clamps to 1–10080 minutes.',
      },
      {
        name: 'maxRateAgeMinutes',
        label: 'Maximum rate age (minutes)',
        kind: 'number',
        min: 1,
        max: 43200,
        help: 'Rates older than this count as stale: conversions report temporarily unavailable instead of using them.',
      },
    ],
    advancedHref: '/dashboard/super-admin/configuration',
    advancedLabel: 'Currency & FX configuration (default currency, sync, audit)',
  },
  {
    id: 'web_push',
    label: 'Web Push (VAPID)',
    group: 'messaging',
    purpose: 'RFC 8292 VAPID P-256 signing key pair for browser Web Push notifications. Falls back to an ephemeral runtime P-256 key pair in development when unset.',
    credentials: [
      { name: 'publicKey', label: 'VAPID public key', source: 'env', envVar: 'VAPID_PUBLIC_KEY', required: false },
      { name: 'privateKey', label: 'VAPID private key', source: 'env', envVar: 'VAPID_PRIVATE_KEY', required: false },
    ],
    fields: [],
  },
];

/** Platform settings the hub edits. The value is always a JSON object. */
export interface PlatformSettingDescriptor {
  key: string;
  label: string;
  category: string;
  help: string;
}

export const EDITABLE_PLATFORM_SETTINGS: PlatformSettingDescriptor[] = [
  {
    key: 'commission_default_rate',
    label: 'Default commission rate',
    category: 'commerce',
    help: 'Percent. Applied where a vendor has no negotiated rate — `{ "rate": 5.0 }`.',
  },
  {
    key: 'maintenance_mode',
    label: 'Maintenance mode',
    category: 'operations',
    help: 'Blocks the storefront with a message — `{ "enabled": false, "message": "" }`.',
  },
  {
    key: 'tax_inclusive_pricing',
    label: 'Tax-inclusive pricing',
    category: 'finance',
    help: 'Show prices as tax-inclusive — `{ "enabled": false }`.',
  },
  {
    key: 'max_coupon_value',
    label: 'Maximum coupon value',
    category: 'commerce',
    help: 'Cap per coupon in kobo-free Naira units the platform accepts — `{ "amount": 50000, "currency": "NGN" }`.',
  },
  {
    key: 'featured_placement_daily_rate',
    label: 'Featured placement daily rate',
    category: 'commerce',
    help: 'Server-side rate card monetization.service charges for featured placement — `{ "rate": 1000, "currency": "NGN" }`.',
  },
  {
    key: 'subscription_pricing',
    label: 'Subscription pricing',
    category: 'commerce',
    help: 'Plan catalogue for subscriptions — `{ "currency": "NGN", "plans": [] }`.',
  },
];

export const SETTINGS_KEYS = EDITABLE_PLATFORM_SETTINGS.map((s) => s.key);

export function findIntegration(id: string): ApiIntegrationDescriptor | undefined {
  return API_INTEGRATIONS.find((i) => i.id === id);
}

/** Every `secret_entries` key the hub can manage for one integration. */
export function vaultKeysFor(descriptor: ApiIntegrationDescriptor): string[] {
  return descriptor.credentials
    .map((c) => c.secretKey)
    .filter((k): k is string => Boolean(k));
}

/** All vault keys across the registry — used to prove the two sides cannot drift. */
export function allVaultKeys(): string[] {
  const keys = new Set<string>();
  for (const integration of API_INTEGRATIONS) for (const key of vaultKeysFor(integration)) keys.add(key);
  return [...keys].sort();
}

export type IntegrationState =
  /** Credentials present, module reports configured, and it is switched on. */
  | 'ready'
  /** Configured but disabled by an admin. */
  | 'disabled'
  /** At least one required credential is absent. */
  | 'incomplete'
  /**
   * A credential row exists but does not decrypt under the current master key —
   * the signature of a value written while two different master-key env vars
   * were in play. Re-saving fixes it; the old row is never silently trusted.
   */
  | 'stored_unusable'
  /** Nothing to store: the integration is configured by the deployment. */
  | 'environment_only';

export interface IntegrationStatus {
  id: string;
  label: string;
  group: IntegrationGroup;
  purpose: string;
  state: IntegrationState;
  enabled: boolean | null;
  /** Whatever the module itself says about being usable. */
  configured: boolean | null;
  environment: string | null;
  credentials: Array<{
    label: string;
    name: string;
    source: ConfigSource;
    required: boolean;
    envVar?: string;
    secretKey?: string;
    present: boolean;
    active: boolean;
    readable: boolean;
    masked: string | null;
    rotationDue: boolean;
    lastRotated: string | null;
  }>;
  /** Field definitions, for the client form. */
  fields: ConfigField[];
  advancedHref?: string;
  advancedLabel?: string;
  notes: string[];
  updatedAt: string | null;
  /** Set when the owning module could not be read, so the row is not counted as healthy. */
  summaryUntracked?: boolean;
}

/**
 * Fold a module's public config and the vault rows behind it into one honest
 * status. Precedence matters: `stored_unusable` beats `incomplete` beats
 * `disabled` beats `ready`, because the most actionable problem wins.
 */
export function summariseIntegration(
  descriptor: ApiIntegrationDescriptor,
  input: {
    publicConfig?: Record<string, unknown> | null;
    secrets?: Map<string, { isActive: boolean; readable: boolean; masked: string | null; rotationDue: boolean; lastRotated: Date | null; updatedAt: Date }>;
    env?: Record<string, string | undefined>;
  }
): IntegrationStatus {
  const config = input.publicConfig ?? null;
  const secrets = input.secrets;
  const notes: string[] = [];

  const credentials: IntegrationStatus['credentials'] = descriptor.credentials.map((field) => {
    const row = field.secretKey && secrets ? secrets.get(field.secretKey) : undefined;
    const envValue = field.envVar ? input.env?.[field.envVar] : undefined;
    const fromModule = config ? Boolean((config as Record<string, unknown>)[`has${capitalize(field.name)}`]) : false;
    const present = Boolean(row) || fromModule || Boolean(envValue);
    const readable = row ? row.readable : present;
    if (field.source === 'env') notes.push(`${field.label} is supplied by ${field.envVar} at deploy time.`);
    return {
      label: field.label,
      name: field.name,
      source: field.source,
      required: field.required,
      envVar: field.envVar,
      secretKey: field.secretKey,
      present,
      active: row ? row.isActive : present,
      readable,
      masked: row?.masked ?? (envValue ? maskedTailFromEnv(envValue) : null),
      rotationDue: row?.rotationDue ?? false,
      lastRotated: row?.lastRotated ? row.lastRotated.toISOString() : null,
    };
  });

  const enabledValue = config ? config.enabled : undefined;
  const enabled = typeof enabledValue === 'boolean' ? enabledValue : null;
  const configuredValue = config ? config.configured : undefined;
  const configured = typeof configuredValue === 'boolean' ? configuredValue : null;
  const environmentValue = config ? config.environment : undefined;
  const environment = typeof environmentValue === 'string' ? environmentValue : null;

  const missingRequired = credentials.some((c) => c.required && !c.present);
  const unreadable = credentials.some((c) => c.present && c.source === 'vault' && !c.readable);
  const inactive = credentials.some((c) => c.present && !c.active);
  if (unreadable) {
    notes.push('A stored credential does not decrypt under the current SECRETS_MASTER_KEY. Re-save it to restore the route.');
  }
  if (inactive) notes.push('A stored credential is deactivated, so providers ignore it until it is re-enabled.');
  if (descriptor.id === 'smm_panels') {
    notes.push('Each panel stores its key as smm.provider.<CODE>.api_key; provider rows are managed in SMM service management.');
  }

  let state: IntegrationState;
  if (credentials.length > 0 && credentials.every((c) => c.source === 'env')) {
    state = 'environment_only';
    if (missingRequired) notes.push('Not configured: the deployment does not provide the required variable.');
  } else if (unreadable) {
    state = 'stored_unusable';
  } else if (missingRequired || configured === false) {
    state = 'incomplete';
  } else if (enabled === false) {
    state = 'disabled';
  } else {
    state = 'ready';
  }

  const updatedValues = credentials
    .filter((c) => c.lastRotated)
    .map((c) => Date.parse(c.lastRotated as string));
  const updatedAt = updatedValues.length ? new Date(Math.max(...updatedValues)).toISOString() : null;

  return {
    id: descriptor.id,
    label: descriptor.label,
    group: descriptor.group,
    purpose: descriptor.purpose,
    state,
    enabled,
    configured,
    environment,
    credentials,
    fields: descriptor.fields,
    advancedHref: descriptor.advancedHref,
    advancedLabel: descriptor.advancedLabel,
    notes,
    updatedAt,
  };
}

function capitalize(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

/** An env-supplied secret is never echoed; only its last four characters are. */
function maskedTailFromEnv(value: string): string {
  const tail = value.trim().slice(-4);
  return tail ? `••••${tail}` : '••••';
}
