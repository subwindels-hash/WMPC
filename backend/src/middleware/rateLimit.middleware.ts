import rateLimit from 'express-rate-limit';

/**
 * Assistant endpoints are conversation turns, not page traffic.
 *
 * The blanket limiter below budgets 200 requests / 15 min per IP for the WHOLE
 * API. A single session of ordinary browsing (catalogue, cart, search
 * autocomplete, notifications) spends that budget, and the very next thing the
 * shopper does — ask the assistant a question — receives 429. The widget used
 * to render that as "search or support is temporarily unavailable", so a
 * browsing quota looked like the assistant being broken.
 *
 * Assistant turns therefore carry their own, deliberately much tighter budget
 * (they are the most expensive endpoints per call) and are excluded from the
 * page-traffic bucket. Protection is not weakened: the dedicated limiter is
 * cheaper per window than the blanket one and every other endpoint is
 * unchanged.
 */
const ASSISTANT_TURN_PATHS = /^\/api\/v1\/ai\/assistant\/(?:public\/)?turn\/?$/;

export const assistantTurnLimiter = rateLimit({
  windowMs: 5 * 60 * 1000,
  max: Number(process.env.ASSISTANT_RATE_LIMIT_MAX) || 40, // turns per 5 min
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      code: 'ASSISTANT_RATE_LIMIT_EXCEEDED',
      message: 'Too many assistant messages. Wait a moment and send it again — nothing was changed.',
    },
  },
  keyGenerator: (req) => req.ip || 'unknown',
});

/**
 * ── Public catalog reads ─────────────────────────────────────────────────
 * The category tree, the product catalogue, the storefront feed and the
 * promotion carousel are the storefront's page furniture: ONE navigation asks
 * for several of them (the mega menu, the catalog filter and the categories
 * page all read `/products/categories`), and each is already answered from the
 * 5-minute Redis cache with an ETag and `Cache-Control: public` (see
 * `httpCache.middleware.ts` / `PUBLIC_CACHE_POLICIES`).
 *
 * Counting them against the 200-request blanket page-traffic budget is what
 * made "Categories are unavailable" and "Category options could not be loaded"
 * a permanent state instead of a transient blip: by the time the category
 * request went out, the bucket was already spent by the rest of the page, so
 * the storefront looked broken while the API was healthy and the data was
 * cached. They get their own, much larger budget and are excluded from the
 * page-traffic bucket — the same carve-out assistant turns already have.
 *
 * Protection is not weakened:
 *   • the carve-out is limited to GETs of these public read paths. Every
 *     mutation, every auth endpoint, cart/checkout, wallet, and the whole
 *     admin/vendor surface (`/products/categories/manage`, `/admin/*`,
 *     `/vendor/*`, …) keeps the original 200/window budget — those paths are
 *     matched by neither alternative below;
 *   • it applies equally to signed-in and anonymous shoppers (a logged-in
 *     customer browses the same cached catalogue, and keying on the absence
 *     of an Authorization header would leave them with the same starvation);
 *   • the dedicated bucket is still finite per IP per window, so a scraper
 *     cannot pull the catalogue without limit.
 */
const PUBLIC_CATALOG_READ_PATHS =
  /^\/api\/v1\/(?:products(?:\/categories|\/\d+)?|storefront(?:\/.*)?|monetization\/promotions)\/?$/;

/**
 * True for a read of a public, cache-backed catalog model.
 */
export function isPublicCatalogRead(req: { method: string; path: string }): boolean {
  if (req.method !== 'GET') return false;
  return PUBLIC_CATALOG_READ_PATHS.test(req.path);
}

// Budget for the cache-backed public catalog reads above. Far above the
// page-traffic cap because these are cheap cache hits, but still bounded so a
// scraper cannot pull the catalogue without limit.
export const publicCatalogLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: Number(process.env.PUBLIC_CATALOG_RATE_LIMIT_MAX) || 1200,
  standardHeaders: true,
  legacyHeaders: false,
  skip: (req) => !isPublicCatalogRead(req),
  message: {
    success: false,
    error: {
      code: 'PUBLIC_CATALOG_RATE_LIMIT_EXCEEDED',
      message: 'Too many catalog requests, please try again shortly',
    },
  },
  keyGenerator: (req) => req.ip || 'unknown',
});

// Visitor Intelligence tracking — TRANSPORT-layer cap for the public
// session register/heartbeat endpoint.
//
// Distinct budget on purpose: heartbeats are deliberately frequent (the
// client fires one every configured interval, default 30s, per open tab),
// so counting them against the 200/15-min page-traffic bucket would let a
// handful of open tabs exhaust the whole API budget for that visitor —
// the exact failure mode the assistant-turn carve-out exists to prevent.
// This bucket is still finite per IP, so a script cannot flood the track
// endpoint either; `rateLimiter` skips this path (see its `skip` below).
export const visitorTrackLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: Number(process.env.VISITOR_TRACK_RATE_LIMIT_MAX) || 60, // 60 tracking writes/min/IP
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      code: 'VISITOR_TRACK_RATE_LIMIT',
      message: 'Too many visitor tracking requests. Please slow down.',
    },
  },
  keyGenerator: (req) => req.ip || 'unknown',
});

/** Visitor Intelligence tracking paths (public write surface). */
export const VISITOR_TRACK_PATHS = /^\/api\/v1\/visitor-intelligence\/(?:track|session\/end)\/?$/;

// General API rate limiter
// RATE_LIMIT_MAX allows environments (CI, sandboxes, load tests) to raise the
// per-window cap without code changes; defaults to 200 req / 15 min.
/**
 * Requests that originate inside this deployment (the Next.js server rendering a
 * page, or another local worker) arrive from loopback. They are exempt from the
 * generic per-IP budget: every server-rendered page makes one localization call,
 * so counting them would throttle the whole storefront under its own traffic.
 * External clients cannot present as loopback — the socket address is the
 * kernel's, not a header.
 */
function isInternalRequest(req: { ip?: string; socket?: { remoteAddress?: string } }): boolean {
  const address = req.ip || req.socket?.remoteAddress || '';
  return (
    address === '127.0.0.1' ||
    address === '::1' ||
    address === '::ffff:127.0.0.1' ||
    address.startsWith('::ffff:127.')
  );
}

export const rateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: Number(process.env.RATE_LIMIT_MAX) || 200, // 200 requests per window
  standardHeaders: true,
  legacyHeaders: false,
  // Assistant turns and public catalog reads have their own budgets above;
  // counting them twice starves them as soon as the page-traffic bucket is
  // spent (which is exactly what broke the category tree). Visitor tracking
  // heartbeats carry the same property: frequent by design, budgeted above.
  skip: (req) =>
    ASSISTANT_TURN_PATHS.test(req.path) ||
    isPublicCatalogRead(req) ||
    VISITOR_TRACK_PATHS.test(req.path) ||
    isInternalRequest(req),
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

// WINDELS Barcode & Label Studio — generation/render limiter. Barcodes and
// QR codes are cheap; label PDFs and CSV bulk previews are not. 60/min per IP
// keeps a single client from turning the studio into a CPU furnace while
// staying invisible to a human clicking through templates.
export const barcodeStudioLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      code: 'BARCODE_STUDIO_RATE_LIMIT',
      message: 'Too many generation requests, please try again in a minute',
    },
  },
  keyGenerator: (req) => req.ip || 'unknown',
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

// Display-localization limiter — TRANSPORT-layer cap for the batched price
// conversion endpoint. Every storefront page calls it once per render batch
// (cards, cart, checkout summary), so the budget is generous for real
// browsing; what it stops is a script using the endpoint as an oracle to
// enumerate conversions or to amplify DB reads on the FX table.
export const localizationPriceLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: Number(process.env.LOCALIZATION_PRICE_RATE_MAX) || 120,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      code: 'LOCALIZATION_RATE_LIMIT',
      message: 'Too many price-conversion requests. Prices still show in their listed currency until this clears.',
    },
  },
  skip: (req) => isInternalRequest(req),
  keyGenerator: (req) => `localization:${req.ip || 'unknown'}`,
});

// Government payment initiation — TRANSPORT-layer cap (issue #225, Slice 3).
// Initiation can mint provider references, so it is bounded per payer +
// IP; human checkout attempts are nowhere near this budget. Keyed by
// authenticated user (authenticate runs first on these routes).
export const governmentInitiateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: Number(process.env.GOVERNMENT_PAYMENT_INITIATE_RATE_LIMIT_MAX) || 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      code: 'GOVERNMENT_PAYMENT_RATE_LIMITED',
      message: 'Too many payment attempts. Please wait a few minutes and try again',
    },
  },
  keyGenerator: (req) => {
    const user = (req as unknown as { user?: { userId?: number } }).user;
    return `gov-initiate:${user?.userId ?? 'anon'}:${req.ip || 'unknown'}`;
  },
});

// Government payment recheck (server-side status polling). Polling is
// legitimate client behaviour after a browser return, so the budget is
// higher than initiation but still finite per payer + IP.
export const governmentVerifyLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: Number(process.env.GOVERNMENT_PAYMENT_VERIFY_RATE_LIMIT_MAX) || 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      code: 'GOVERNMENT_PAYMENT_RATE_LIMITED',
      message: 'Too many status checks. Please wait a few minutes and try again',
    },
  },
  keyGenerator: (req) => {
    const user = (req as unknown as { user?: { userId?: number } }).user;
    return `gov-verify:${user?.userId ?? 'anon'}:${req.ip || 'unknown'}`;
  },
});

// Government provider notifications — public webhook surface. The
// signature check is the real gate; this IP budget only stops bodily
// floods (provider retry bursts stay far below it).
export const governmentWebhookLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: Number(process.env.GOVERNMENT_WEBHOOK_RATE_LIMIT_MAX) || 600,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      code: 'GOVERNMENT_WEBHOOK_RATE_LIMITED',
      message: 'Too many notification deliveries',
    },
  },
  keyGenerator: (req) => `gov-webhook:${req.ip || 'unknown'}`,
});

// Government receipt resend (Slice 4) — each call queues a fresh
// email delivery, so it is bounded per payer + IP well below any
// plausible human need. Keyed by authenticated user.
export const governmentReceiptResendLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: Number(process.env.GOVERNMENT_PAYMENT_RECEIPT_RESEND_RATE_LIMIT_MAX) || 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      code: 'GOVERNMENT_PAYMENT_RATE_LIMITED',
      message: 'Too many receipt resends. Please wait a few minutes and try again',
    },
  },
  keyGenerator: (req) => {
    const user = (req as unknown as { user?: { userId?: number } }).user;
    return `gov-receipt-resend:${user?.userId ?? 'anon'}:${req.ip || 'unknown'}`;
  },
});
