import { z, ZodError } from 'zod';

export function isPrivateAiRuntimeUrl(value: string): boolean {
  try {
    const host = new URL(value).hostname.toLowerCase();
    return host === 'localhost' || host === '127.0.0.1' || host === '::1' || host === 'ollama' || host.endsWith('.internal') || host.startsWith('10.') || host.startsWith('192.168.') || /^172\.(1[6-9]|2\d|3[01])\./.test(host);
  } catch { return false; }
}

export const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  // Distinguishes hosted staging from hosted production even when both run
  // with NODE_ENV=production inside containers.
  DEPLOYMENT_ENVIRONMENT: z.enum(['development', 'staging', 'production', 'test']).optional(),
  PROCESS_ROLE: z.enum(['api', 'worker', 'all']).default('all'),
  APP_PORT: z.coerce.number().default(5000),
  // Number of reverse proxies in front of the API, used verbatim as Express's
  // `trust proxy` hop count. 0 = no proxy (direct exposure / local dev).
  // Behind the ALB defined in infra/terraform/aws/app.tf this is 1.
  //
  // It is a COUNT and never `true`, deliberately: `trust proxy = true` makes
  // Express believe the left-most X-Forwarded-For entry, which any client can
  // forge, letting an attacker mint a fresh rate-limit bucket per request.
  // A hop count makes Express skip exactly the proxies that exist and read
  // the address they observed.
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(10).default(0),
  WORKER_HEALTH_PORT: z.coerce.number().int().min(1).max(65535).default(5001),
  FRONTEND_URL: z.string().url().default('http://localhost:3000'),
  DATABASE_URL: z.string().min(1),
  // Shared pg pool tuning. Every PrismaClient in the process resolves to ONE
  // pool per connection string (see prismaAdapter.ts), so these caps bound the
  // whole process instead of being multiplied by the number of clients.
  DATABASE_POOL_MAX: z.coerce.number().int().min(1).max(100).default(10),
  DATABASE_POOL_IDLE_TIMEOUT_MS: z.coerce.number().int().min(1000).max(600_000).default(30_000),
  DATABASE_POOL_CONNECTION_TIMEOUT_MS: z.coerce.number().int().min(500).max(60_000).default(5_000),
  REDIS_URL: z.string().optional(),
  // Queue namespace. Prefixes every BullMQ queue name so environments that share
  // one Redis (dev API server, test runs) never consume each other's jobs.
  // Unset = production/dev names, unchanged (renaming live queues would strand
  // their jobs). 'test' is reserved for the DB test harness and refused in production.
  WMPC_QUEUE_NAMESPACE: z
    .string()
    .regex(/^[a-z][a-z0-9]{1,15}$/, 'WMPC_QUEUE_NAMESPACE: 2-16 lowercase letters/digits, starting with a letter')
    .optional(),
  // Application cache: 'redis' uses the existing Redis when reachable with an
  // automatic in-process LRU fallback, 'memory' forces the LRU only.
  CACHE_DRIVER: z.enum(['redis', 'memory']).default('redis'),
  CACHE_DEFAULT_TTL_SECONDS: z.coerce.number().int().min(1).max(86_400).default(300),
  CACHE_MEMORY_MAX_ENTRIES: z.coerce.number().int().min(50).max(100_000).default(5_000),
  // Optional bearer token protecting the Prometheus scrape endpoint.
  OBSERVABILITY_METRICS_TOKEN: z.string().min(24).optional(),
  // Session 32 — financial event bus: 'true' = dispatch via BullMQ worker, 'false' = inline dispatch (dev/test default)
  FINANCIAL_EVENTS_ASYNC: z.enum(['true', 'false']).default('false'),
  // 2026-10-17 — AI workforce: 'true' = execute tasks on the BullMQ worker,
  // 'false' = inline execution (default, and required for Redis-less deploys).
  AI_WORKFORCE_ASYNC: z.enum(['true', 'false']).default('false'),
  // 2026-11-21 — AI Agent Ecosystem: opt-in recurring autonomous sweep
  // cadence in minutes (1..1440). Unset/0 disables the schedule; the sweep
  // also requires AI_WORKFORCE_ASYNC=true so a worker exists to consume it.
  AI_AUTONOMY_SWEEP_MINUTES: z.preprocess((value) => {
    const minutes = Math.floor(Number(value));
    return Number.isFinite(minutes) && minutes >= 1 && minutes <= 1440 ? minutes : undefined;
  }, z.number().int().min(1).max(1440).optional()),
  // 'true' = triggered findings may auto-raise a playbook goal (the goal's
  // plan approval is still attributed to a human before anything runs).
  AI_AUTONOMY_AUTO_GOALS: z.enum(['true', 'false']).default('false'),
  // AI Agent Ecosystem ledger retention (Phase 11), in days. 0 = keep
  // forever; unset applies the documented defaults (goals 365, messages 180,
  // resolved findings 180). Terminal goals are purged by completed_at, old
  // collaboration messages by created_at, resolved findings by resolved_at.
  AI_GOAL_RETENTION_DAYS: z.coerce.number().int().min(0).max(3650).optional(),
  AI_MESSAGE_RETENTION_DAYS: z.coerce.number().int().min(0).max(3650).optional(),
  AI_FINDING_RETENTION_DAYS: z.coerce.number().int().min(0).max(3650).optional(),
  JWT_ACCESS_SECRET: z.string().min(32),
  JWT_REFRESH_SECRET: z.string().min(32),
  // Gift-card pricing (2026-10-26). GIFT_CARD_QUOTE_SECRET signs the quote token
  // that binds the price shown to a buyer to the price charged; optional, and
  // when unset the platform derives it from JWT_ACCESS_SECRET.
  GIFT_CARD_QUOTE_SECRET: z.string().min(32).optional(),
  // Exchange-rate provider used to derive gift-card denomination ladders. Must
  // be one of the registered FX adapters (`open-er-api`, `rest-api`,
  // `wmpc-reference`); optional — falls back to the platform listing-pricing
  // provider, then to the audited reference table.
  GIFT_CARD_FX_PROVIDER: z.string().trim().min(1).optional(),
  FX_PROVIDER_BASE_URL: z.string().url().optional(),
  OPEN_ER_API_BASE_URL: z.string().url().optional(),
  JWT_ACCESS_EXPIRY: z.string().default('15m'),
  JWT_REFRESH_EXPIRY: z.string().default('7d'),
  // Session 34 — WINDELS service token lifetime (M2M integration gateway)
  WINDELS_SERVICE_TOKEN_EXPIRY: z.string().default('15m'),
  // Session 7 follow-up — search relevance backend (postgres default).
  SEARCH_BACKEND: z.string().default('postgres'),
  MEILISEARCH_URL: z.string().default(''),
  MEILISEARCH_API_KEY: z.string().default(''),
  MEILISEARCH_INDEX: z.string().default('wmpc_products'),
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().optional(),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
  EMAIL_FROM: z.string().email().optional(),

  // WMPC Native AI Agent — private Ollama inference only. There is no
  // external-provider mode or third-party AI credential.
  WMPC_AI_PROVIDER: z.literal('LOCAL').default('LOCAL'),
  WMPC_AI_BASE_URL: z.string().url().refine(isPrivateAiRuntimeUrl, 'WMPC AI runtime must use localhost, Docker service DNS, .internal DNS, or a private network address').default('http://localhost:11434'),
  WMPC_AI_MODEL: z.string().default('qwen2.5:7b-instruct'),
  WMPC_AI_TIMEOUT_MS: z.coerce.number().int().positive().default(30_000),
  WMPC_AI_SHOPPING_INTERPRETER: z.enum(['true', 'false']).default('false'),
  WMPC_AI_MAX_TOKENS: z.coerce.number().int().positive().default(800),

  // Payment/provider transport. POST retries are used only with provider
  // idempotency keys/references.
  PROVIDER_HTTP_TIMEOUT_MS: z.coerce.number().int().min(250).max(120_000).default(15_000),
  PROVIDER_HTTP_MAX_ATTEMPTS: z.coerce.number().int().min(1).max(5).default(3),
  // Third-party gift-card trading is an explicitly approved release, not a
  // provider/product admin toggle. Keep disabled unless both independent
  // authorization and settlement approvals have deployment-controlled refs.
  // 'true' = password sign-ups set `email_verified: false` and are sent a
  // confirmation link. Requires a working transactional provider (SMTP), or
  // every new account would be created unverified with no way to prove the
  // address — which would silently break auction eligibility where
  // `bidder_verification_required` is set. Default 'false' keeps the previous
  // behaviour (registration marks the address verified) but the flow itself is
  // now implemented and wired; see issueEmailVerification / verifyEmail.
  WMPC_EMAIL_VERIFICATION_REQUIRED: z.enum(['true', 'false']).default('false'),
  WMPC_GIFT_CARD_TRADING_ENABLED: z.enum(['true', 'false']).default('false'),
  WMPC_GIFT_CARD_TRADING_AUTHORIZATION_APPROVAL_ID: z.string().trim().min(8).max(120).optional(),
  WMPC_GIFT_CARD_TRADING_SETTLEMENT_APPROVAL_ID: z.string().trim().min(8).max(120).optional(),
  WEBHOOK_TIMESTAMP_TOLERANCE_SECONDS: z.coerce.number().int().min(30).max(3600).default(300),
  PAYSTACK_SECRET_KEY: z.string().optional(),
  FLUTTERWAVE_SECRET_KEY: z.string().optional(),
  FLUTTERWAVE_WEBHOOK_SECRET_HASH: z.string().optional(),
  // Session 38 — automatic vendor payouts.
  // Sandbox payout rail: simulates a bank transfer and signs its own webhook.
  // Refused in production by the adapter regardless of this flag.
  PAYOUT_SANDBOX_ENABLED: z.enum(['true', 'false']).default('false'),
  PAYOUT_SANDBOX_WEBHOOK_SECRET: z.string().min(16).optional(),
  // Staging-only: pin the sandbox status-query answer so the ambiguous-outcome
  // reconciler can be exercised. Unset (the default) means "UNKNOWN", which is
  // the honest answer for a rail with no bank behind it.
  PAYOUT_SANDBOX_STATUS: z.enum(['success', 'failed', 'processing']).optional(),
  // Bank code used when a vendor settlement account does not carry one
  // (Paystack/Flutterwave recipient creation). Unset = the adapter requires
  // the code to be configured per vendor rather than guessing.
  PAYOUT_DEFAULT_BANK_CODE: z.string().optional(),
  STRIPE_SECRET_KEY: z.string().optional(),
  STRIPE_WEBHOOK_SECRET: z.string().optional(),
  PAYPAL_CLIENT_ID: z.string().optional(),
  PAYPAL_CLIENT_SECRET: z.string().optional(),
  PAYPAL_MODE: z.enum(['sandbox', 'live']).default('sandbox'),
  PAYPAL_WEBHOOK_ID: z.string().optional(), // Session 30 DB2 — required to verify PayPal webhook signatures
  BLOCKONOMICS_API_KEY: z.string().optional(),
  BLOCKONOMICS_CALLBACK_SECRET: z.string().min(32).optional(),

  // Session 3 — SMS provider (abstraction; any HTTP provider)
  SMS_API_URL: z.string().optional(),
  SMS_API_KEY: z.string().optional(),
  SMS_SENDER: z.string().default('WMPC'),

  // Local disk in development; private S3/R2 object storage in staging/prod.
  STORAGE_PROVIDER: z.enum(['local', 's3']).default('local'),
  FILE_STORAGE_DIR: z.string().default('./uploads'),
  // Pharmacy & healthcare documents (prescriptions, licences) are encrypted at
  // rest and MUST live outside FILE_STORAGE_DIR, which is served publicly at
  // /uploads. This directory is never statically mounted; files are only read
  // through an authorised, audited healthcare endpoint.
  HEALTHCARE_DOCUMENT_DIR: z.string().default('./healthcare-private'),
  // Optional regulator-verification adapter. Empty means document review only;
  // no provider is ever marked REGULATOR_VERIFIED on an unimplemented check.
  HEALTHCARE_VERIFICATION_PROVIDER: z.string().optional(),
  HEALTHCARE_VERIFICATION_API_URL: z.string().url().optional(),
  HEALTHCARE_VERIFICATION_API_KEY: z.string().min(8).optional(),
  AWS_REGION: z.string().default('eu-west-1'),
  S3_BUCKET: z.string().default(''),
  S3_PREFIX: z.string().default('uploads'),
  S3_ENDPOINT: z.string().url().optional(),
  S3_FORCE_PATH_STYLE: z.enum(['true', 'false']).default('false'),
  S3_SERVER_SIDE_ENCRYPTION: z.enum(['AES256', 'none']).default('AES256'),
  MALWARE_SCAN_HOST: z.string().default(''),
  MALWARE_SCAN_PORT: z.coerce.number().int().min(1).max(65535).default(3310),
  MALWARE_SCAN_TIMEOUT_MS: z.coerce.number().int().min(500).max(120_000).default(15_000),
  PUBLIC_BASE_URL: z.string().default('http://localhost:5000'),

  // Session 3 — Live streaming placeholder (dev); real HLS/RTMP URL in prod
  STREAM_PLACEHOLDER_URL: z.string().optional(),
  // Live-streaming ingest. When STREAM_INGEST_BASE_URL is set the platform
  // mints a per-stream playback URL + stream key; otherwise it falls back to
  // STREAM_PLACEHOLDER_URL (dev) and marks the stream provider as 'placeholder'.
  STREAM_INGEST_BASE_URL: z.string().optional(),
  STREAM_PLAYBACK_BASE_URL: z.string().optional(),
  STREAM_PROVIDER: z.string().optional(),
  // Secret used to derive per-stream RTMP publish keys. The ingest URL is a
  // publish credential: without this, keys are derived from the stream id and
  // are therefore guessable by anyone who can read a public stream page.
  STREAM_INGEST_SECRET: z.string().optional(),

  // Session 3 — AI voice search (server-side STT provider, e.g. Whisper)
  AI_STT_API_URL: z.string().optional(),
  AI_STT_API_KEY: z.string().optional(),

  // Product Management Engine — OPTIONAL external providers. When unset the
  // vendor tools report "not configured" honestly (local catalogue barcode
  // lookup still works; background removal stays unavailable).
  BARCODE_LOOKUP_API_URL: z.string().url().optional(),
  BARCODE_LOOKUP_API_KEY: z.string().optional(),
  BG_REMOVAL_API_URL: z.string().url().optional(),
  BG_REMOVAL_API_KEY: z.string().optional(),

  // ------------------------------------------------------------
  // Unified search (5 modes) — capability configuration.
  // Every value here is REPORTED to clients by GET /api/v1/search/capabilities
  // so the UI can tell the truth about what is actually wired up instead of
  // showing a control that silently fails. No key is ever sent to the browser.
  // ------------------------------------------------------------
  /** Comma-separated BCP-47 tags offered by the voice-search control. */
  SEARCH_VOICE_LANGUAGES: z.string().default('en-NG,en-US,en-GB,fr-FR,ar-SA,pt-BR'),
  /** Upload ceiling for voice audio (bytes). Must stay below the body limit. */
  SEARCH_VOICE_MAX_AUDIO_BYTES: z.coerce.number().int().min(64_000).max(25_000_000).default(8_000_000),
  /** Upload ceiling for image search (bytes) — mirrors the multer limit. */
  SEARCH_IMAGE_MAX_BYTES: z.coerce.number().int().min(64_000).max(25_000_000).default(8_000_000),
  /**
   * Optional OCR provider used to turn text inside an uploaded photo into
   * extra search terms. Off unless BOTH values are set; there is no default
   * third-party provider and nothing is sent anywhere until an operator
   * configures and approves one (see ../../docs/SEARCH_AND_AI.md §cost).
   */
  SEARCH_OCR_API_URL: z.string().url().optional(),
  SEARCH_OCR_API_KEY: z.string().optional(),
  SEARCH_OCR_TIMEOUT_MS: z.coerce.number().int().min(500).max(30_000).default(6_000),
  /** Hosts whose scanned QR links count as internal WMPC links (comma-separated). */
  SEARCH_QR_TRUSTED_HOSTS: z.string().default('windelslife.com,www.windelslife.com,app.windels.com'),

  // Marketplace Applause (Live Clap-to-Engage).
  // Clients submit DELTAS of taps, never totals; these bounds cap how much a
  // single submission and a single viewer can contribute. They are clamped to
  // sane ranges by resolveApplauseLimits(), so a zero/negative value cannot
  // silently switch the abuse control off.
  APPLAUSE_MAX_PER_REQUEST: z.coerce.number().int().min(1).max(200).default(20),
  APPLAUSE_MAX_PER_WINDOW: z.coerce.number().int().min(1).max(100_000).default(120),
  APPLAUSE_WINDOW_MS: z.coerce.number().int().min(1_000).max(3_600_000).default(60_000),
  // Comma-separated ApplauseTargetType list. Empty = applause off everywhere.
  APPLAUSE_ENABLED_TARGETS: z.string().default('LIVE_STREAM,STREAM_SESSION,PRODUCT'),
}).superRefine((value, ctx) => {
  if (value.STORAGE_PROVIDER === 's3' && !value.S3_BUCKET) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['S3_BUCKET'], message: 'S3_BUCKET is required when STORAGE_PROVIDER=s3' });
  }
  if (value.NODE_ENV === 'production' && value.PROCESS_ROLE !== 'worker' && value.STORAGE_PROVIDER === 's3' && !value.MALWARE_SCAN_HOST) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['MALWARE_SCAN_HOST'], message: 'MALWARE_SCAN_HOST is required for production object uploads' });
  }
  if (value.WMPC_GIFT_CARD_TRADING_ENABLED === 'true') {
    if (!value.WMPC_GIFT_CARD_TRADING_AUTHORIZATION_APPROVAL_ID?.trim()) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['WMPC_GIFT_CARD_TRADING_AUTHORIZATION_APPROVAL_ID'], message: 'An approved provider authorization reference is required before enabling third-party gift-card trading' });
    }
    if (!value.WMPC_GIFT_CARD_TRADING_SETTLEMENT_APPROVAL_ID?.trim()) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['WMPC_GIFT_CARD_TRADING_SETTLEMENT_APPROVAL_ID'], message: 'An approved provider settlement reference is required before enabling third-party gift-card trading' });
    }
  }
  // Distinct secrets are what stop a refresh token from being replayed as an
  // access token: both are signed with issuer 'wmpc' and audience 'wmpc-api',
  // so if the secrets ever matched, a long-lived refresh token would verify
  // as a short-lived access token and privilege boundaries would silently
  // collapse. Cheap to misconfigure by copy-paste, so it is enforced here.
  if (value.JWT_ACCESS_SECRET === value.JWT_REFRESH_SECRET) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['JWT_REFRESH_SECRET'],
      message: 'JWT_REFRESH_SECRET must differ from JWT_ACCESS_SECRET (a shared secret lets a refresh token be replayed as an access token)',
    });
  }
  if (value.NODE_ENV === 'production' && value.TRUST_PROXY_HOPS === 0) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['TRUST_PROXY_HOPS'],
      message: 'TRUST_PROXY_HOPS must be set in production (1 behind the ALB): with 0 hops every request appears to come from the load balancer, collapsing all per-IP rate limits into one shared bucket',
    });
  }
  if (value.NODE_ENV === 'production' && value.WMPC_QUEUE_NAMESPACE) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['WMPC_QUEUE_NAMESPACE'], message: 'WMPC_QUEUE_NAMESPACE must not be set in production (production queues use the unprefixed names)' });
  }
  if (value.NODE_ENV === 'production' && !value.REDIS_URL) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['REDIS_URL'], message: 'REDIS_URL is required in production' });
  }
  // Session 3 — Staging financial isolation guard: hosted staging runs with
  // NODE_ENV=production, so DEPLOYMENT_ENVIRONMENT=staging must fail closed
  // if any live payment credential, live gift-card trading flag, or bare
  // production storefront host is accidentally supplied.
  if (value.DEPLOYMENT_ENVIRONMENT === 'staging') {
    if (value.PAYSTACK_SECRET_KEY && /^sk_live_/i.test(value.PAYSTACK_SECRET_KEY.trim())) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['PAYSTACK_SECRET_KEY'],
        message: 'PAYSTACK_SECRET_KEY refuses live keys (sk_live_*) when DEPLOYMENT_ENVIRONMENT=staging; use Paystack test credentials only',
      });
    }
    if (value.STRIPE_SECRET_KEY && /^(?:sk|rk)_live_/i.test(value.STRIPE_SECRET_KEY.trim())) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['STRIPE_SECRET_KEY'],
        message: 'STRIPE_SECRET_KEY refuses live keys (sk_live_*/rk_live_*) when DEPLOYMENT_ENVIRONMENT=staging; use Stripe test credentials only',
      });
    }
    if (
      value.FLUTTERWAVE_SECRET_KEY &&
      /^FLWSECK-/i.test(value.FLUTTERWAVE_SECRET_KEY.trim()) &&
      !/^FLWSECK_TEST-/i.test(value.FLUTTERWAVE_SECRET_KEY.trim())
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['FLUTTERWAVE_SECRET_KEY'],
        message: 'FLUTTERWAVE_SECRET_KEY refuses live keys (FLWSECK-*) when DEPLOYMENT_ENVIRONMENT=staging; use FLWSECK_TEST-* sandbox keys only',
      });
    }
    if (value.PAYPAL_MODE === 'live' && (value.PAYPAL_CLIENT_ID || value.PAYPAL_CLIENT_SECRET)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['PAYPAL_MODE'],
        message: 'PAYPAL_MODE=live is forbidden when DEPLOYMENT_ENVIRONMENT=staging; use PAYPAL_MODE=sandbox',
      });
    }
    if (value.WMPC_GIFT_CARD_TRADING_ENABLED === 'true') {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['WMPC_GIFT_CARD_TRADING_ENABLED'],
        message: 'WMPC_GIFT_CARD_TRADING_ENABLED=true is forbidden when DEPLOYMENT_ENVIRONMENT=staging',
      });
    }
    try {
      const host = new URL(value.FRONTEND_URL).hostname.toLowerCase();
      if (['windels.com', 'www.windels.com', 'app.windels.com', 'windelslife.com', 'www.windelslife.com'].includes(host)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['FRONTEND_URL'],
          message: `FRONTEND_URL (${host}) points to a production domain while DEPLOYMENT_ENVIRONMENT=staging; use an isolated staging hostname`,
        });
      }
    } catch {
      // Malformed URLs are already reported by z.string().url() above.
    }
  }
});

export type EnvConfig = z.infer<typeof envSchema>;

let parsed: EnvConfig;

export function validateEnv(): EnvConfig {
  try {
    parsed = envSchema.parse(process.env);
    return parsed;
  } catch (error) {
    if (error instanceof ZodError) {
      const issues = error.issues.map(
        (i) => `  • ${i.path.join('.')}: ${i.message}`
      );
      console.error('❌ Invalid environment variables:\n' + issues.join('\n'));
      process.exit(1);
    }
    throw error;
  }
}

export const env: EnvConfig = new Proxy({} as EnvConfig, {
  get(_target, prop) {
    if (!parsed) parsed = validateEnv();
    return parsed[prop as keyof EnvConfig];
  },
});
