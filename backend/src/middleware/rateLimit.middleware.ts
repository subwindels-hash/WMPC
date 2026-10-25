import rateLimit from 'express-rate-limit';

// General API rate limiter
// RATE_LIMIT_MAX allows environments (CI, sandboxes, load tests) to raise the
// per-window cap without code changes; defaults to 200 req / 15 min.
export const rateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: Number(process.env.RATE_LIMIT_MAX) || 200, // 200 requests per window
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      code: 'RATE_LIMIT_EXCEEDED',
      message: 'Too many requests, please try again later',
    },
  },
  keyGenerator: (req) => {
    return req.ip || 'unknown';
  },
});

// Stricter rate limiter for auth endpoints.
// Step 24 hardening: keyed by email+IP so a single account can't be
// brute-forced from one source (lockout after 20 attempts / 15 min).
export const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20, // 20 auth attempts per 15 min
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      code: 'AUTH_RATE_LIMIT',
      message: 'Too many authentication attempts, please try again later',
    },
  },
  keyGenerator: (req) => {
    const body = (req.body ?? {}) as { email?: string };
    const email = body.email ? String(body.email).toLowerCase().trim() : '';
    return `${req.ip || 'unknown'}|${email}`;
  },
});

// Password reset rate limiter
export const passwordResetRateLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 5, // 5 password reset attempts per hour
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      code: 'PASSWORD_RESET_RATE_LIMIT',
      message: 'Too many password reset attempts, please try again later',
    },
  },
});

// WMPC gift card redemption limiter — attempt monitoring is a first-party
// security control: hard cap on redemption/transfer attempts per IP/minute so
// the velocity guard (5 failed attempts / 10 min) cannot be brute-forced.
export const giftCardRedemptionLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 30, // 30 redemption-related requests per minute
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      code: 'GIFT_CARD_RATE_LIMIT',
      message: 'Too many gift card attempts, please try again later',
    },
  },
  keyGenerator: (req) => {
    return req.ip || 'unknown';
  },
});

// Marketplace Applause limiter — TRANSPORT-layer cap, deliberately distinct
// from the per-(content, user) clap budget enforced in applause.service.ts.
//
// Two layers, two jobs. This one counts HTTP REQUESTS per authenticated
// viewer (falling back to IP for guests) so a script hammering the endpoint is
// throttled before it reaches the database at all. The service budget counts
// CLAPS per viewer per piece of content and survives restarts, because it is
// persisted on the row rather than in process memory.
//
// Keyed by user id when present: an applause page is a public surface, so an
// IP-only key would let one NAT'd office of viewers share a single bucket —
// or, worse, let one attacker rotate source addresses to multiply theirs.
export const applauseLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 60, // 60 applause submissions per minute (clients batch taps)
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      code: 'APPLAUSE_RATE_LIMIT',
      message: 'Too many applause requests, please slow down',
    },
  },
  keyGenerator: (req) => {
    const user = (req as unknown as { user?: { userId?: number } }).user;
    return `applause:${user?.userId ?? 'anon'}:${req.ip || 'unknown'}`;
  },
});

// AI workforce limiter — TRANSPORT-layer cap for task submission and
// execution. Distinct from the agent-level policy gate: this only bounds
// request volume so one operator (or a runaway integration) cannot saturate
// the tool registry. Counted per authenticated user, per tenant.
export const aiWorkforceLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: Number(process.env.AI_WORKFORCE_RATE_MAX) || 30, // 30 writes/min by default
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      code: 'AI_WORKFORCE_RATE_LIMIT',
      message: 'Too many AI workforce requests, please slow down',
    },
  },
  keyGenerator: (req) => {
    const user = (req as unknown as { user?: { userId?: number } }).user;
    const tenant = req.headers['x-tenant-id'] ?? 'platform';
    return `ai-workforce:${tenant}:${user?.userId ?? req.ip ?? 'unknown'}`;
  },
});

// Unified search limiter — TRANSPORT-layer cap for the EXPENSIVE search modes
// (image upload + perceptual hashing, voice audio transcription, barcode/QR
// image decoding). Text search stays on the global limiter: it is a cheap
// indexed read and throttling it would break normal browsing.
//
// Keyed by user id when present (falling back to IP) so one NAT'd office of
// shoppers does not share a single bucket, while a script rotating addresses
// still hits a per-account ceiling.
export const searchUploadLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: Number(process.env.SEARCH_UPLOAD_RATE_MAX) || 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      code: 'SEARCH_UPLOAD_RATE_LIMIT',
      message: 'Too many voice, image or barcode searches. Please wait a minute and try again.',
    },
  },
  keyGenerator: (req) => {
    const user = (req as unknown as { user?: { userId?: number } }).user;
    return `search-upload:${user?.userId ?? 'anon'}:${req.ip || 'unknown'}`;
  },
});
