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

// Customer Marketplace Experience §36/§42 — the Contact WMPC form is
// unauthenticated and writes rows + fans out admin notifications, so it is
// abusable by definition. Hard cap per IP.
export const contactFormLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      code: 'CONTACT_RATE_LIMIT',
      message: 'Too many contact submissions, please try again later',
    },
  },
  keyGenerator: (req) => req.ip || 'unknown',
});
