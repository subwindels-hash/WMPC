import { z, ZodError } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  APP_PORT: z.coerce.number().default(5000),
  FRONTEND_URL: z.string().url().default('http://localhost:3000'),
  DATABASE_URL: z.string().min(1),
  REDIS_URL: z.string().optional(),
  // Session 32 — financial event bus: 'true' = dispatch via BullMQ worker, 'false' = inline dispatch (dev/test default)
  FINANCIAL_EVENTS_ASYNC: z.enum(['true', 'false']).default('false'),
  JWT_ACCESS_SECRET: z.string().min(32),
  JWT_REFRESH_SECRET: z.string().min(32),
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

  // AI Commerce Copilot (Step 137/149) — LLM provider seam.
  // OPENAI-compatible chat-completions endpoint. All optional: when
  // COPILOT_LLM_API_KEY is unset the copilot serves its deterministic,
  // clearly-labelled rule-based reply instead of pretending to be a model.
  COPILOT_LLM_API_KEY: z.string().optional(),
  COPILOT_LLM_BASE_URL: z.string().default('https://api.openai.com/v1'),
  COPILOT_LLM_MODEL: z.string().default('gpt-4o-mini'),
  COPILOT_LLM_TIMEOUT_MS: z.coerce.number().default(12_000),
  COPILOT_LLM_MAX_TOKENS: z.coerce.number().default(400),

  // Session 3 — Payment gateways (all optional; sandbox keys in dev)
  PAYSTACK_SECRET_KEY: z.string().optional(),
  FLUTTERWAVE_SECRET_KEY: z.string().optional(),
  STRIPE_SECRET_KEY: z.string().optional(),
  STRIPE_WEBHOOK_SECRET: z.string().optional(),
  PAYPAL_CLIENT_ID: z.string().optional(),
  PAYPAL_CLIENT_SECRET: z.string().optional(),
  PAYPAL_MODE: z.enum(['sandbox', 'live']).default('sandbox'),
  PAYPAL_WEBHOOK_ID: z.string().optional(), // Session 30 DB2 — required to verify PayPal webhook signatures
  BLOCKONOMICS_API_KEY: z.string().optional(),
  BLOCKONOMICS_XPUB: z.string().optional(),

  // Session 3 — SMS provider (abstraction; any HTTP provider)
  SMS_API_URL: z.string().optional(),
  SMS_API_KEY: z.string().optional(),
  SMS_SENDER: z.string().default('WMPC'),

  // Session 3 — Local file uploads (dev storage; S3/R2 adapter in prod)
  FILE_STORAGE_DIR: z.string().default('./uploads'),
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
