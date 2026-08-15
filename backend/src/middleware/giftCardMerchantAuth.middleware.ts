// ============================================================
// WMPC Gift Card Merchant Network — API authentication middleware
//
// External merchants authenticate with:
//   X-WMPC-Client-Id     wmpc_mct_…
//   X-WMPC-Client-Secret wmpc_sec_…  (server-to-server, TLS only)
//   X-WMPC-Environment   sandbox | production
// Optional request signing (recommended):
//   X-WMPC-Timestamp     ISO-8601 (max 5 min skew)
//   X-WMPC-Signature     HMAC-SHA256(client_secret, "{ts}.{METHOD}.{path}")
//
// Enforcement:
//   - status SANDBOX  → sandbox environment only
//   - status PRODUCTION → both environments
//   - per-merchant sliding-window rate limit (onboarding.rate_limit/min)
//   - sandbox requests can never touch production records (environment is
//     threaded through every service call and gates the card mutation path)
// ============================================================

import { Request, Response, NextFunction } from 'express';
import { withTenantContext } from '../config/database.js';
import { signMerchantRequest, giftCardMerchantNetworkContext } from '../services/giftCardMerchantApi.service.js';
import crypto from 'crypto';

export interface GiftCardMerchantPrincipal {
  onboardingId: number;
  businessName: string;
  environment: 'SANDBOX' | 'PRODUCTION';
  clientId: string;
}

const SIGNATURE_SKEW_MS = 5 * 60 * 1000;
const DEFAULT_RATE_LIMIT_PER_MIN = 60;

// Sliding window per client id. In-memory is correct for a single instance;
// a multi-instance deployment should back this with the shared Redis cache.
const windows = new Map<string, number[]>();

function timingSafeEqual(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ba.length !== bb.length) return false;
  return crypto.timingSafeEqual(ba, bb);
}

export async function giftCardMerchantAuthMiddleware(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const clientId = String(req.headers['x-wmpc-client-id'] ?? '').trim();
    const clientSecret = String(req.headers['x-wmpc-client-secret'] ?? '');
    const environmentRaw = String(req.headers['x-wmpc-environment'] ?? 'sandbox').toLowerCase();
    if (!clientId || !clientSecret) {
      res.status(401).json({ success: false, error: { code: 'MERCHANT_AUTH_REQUIRED', message: 'Client credentials are required' } });
      return;
    }

    // FORCE-RLS read posture: the merchant registry is tenant-bound, so the
    // lookup runs under the platform context (a bare base client would see
    // zero rows once RLS is forced).
    const onboarding = await withTenantContext(giftCardMerchantNetworkContext(), async (prisma) =>
      prisma.giftCardMerchantOnboarding.findUnique({ where: { client_id: clientId } })
    );
    if (!onboarding || !onboarding.client_secret || !timingSafeEqual(onboarding.client_secret, clientSecret)) {
      // Generic failure — never disclose whether the merchant exists.
      res.status(401).json({ success: false, error: { code: 'MERCHANT_AUTH_FAILED', message: 'Invalid client credentials' } });
      return;
    }

    if (onboarding.status === 'PENDING_DOCS' || onboarding.status === 'REJECTED') {
      res.status(403).json({ success: false, error: { code: 'MERCHANT_NOT_APPROVED', message: 'Merchant onboarding is not approved' } });
      return;
    }

    const environment = environmentRaw === 'production' ? 'PRODUCTION' : 'SANDBOX';
    if (environment === 'PRODUCTION' && onboarding.status !== 'PRODUCTION') {
      res.status(403).json({ success: false, error: { code: 'MERCHANT_NOT_ALLOWED', message: 'Merchant is not approved for production' } });
      return;
    }

    // Optional request signing — when present it MUST verify (replay/anti-tamper).
    const signature = String(req.headers['x-wmpc-signature'] ?? '');
    if (signature) {
      const timestamp = String(req.headers['x-wmpc-timestamp'] ?? '');
      const ts = Date.parse(timestamp);
      if (!Number.isFinite(ts) || Math.abs(Date.now() - ts) > SIGNATURE_SKEW_MS) {
        res.status(401).json({ success: false, error: { code: 'SIGNATURE_EXPIRED', message: 'Request timestamp is outside the allowed window' } });
        return;
      }
      const expected = signMerchantRequest(onboarding.client_secret, timestamp, req.method, req.originalUrl.split('?')[0]);
      if (!timingSafeEqual(expected, signature.toLowerCase())) {
        res.status(401).json({ success: false, error: { code: 'SIGNATURE_INVALID', message: 'Request signature verification failed' } });
        return;
      }
    }

    // Per-merchant rate limit (sliding window).
    const limit = onboarding.rate_limit > 0 ? onboarding.rate_limit : DEFAULT_RATE_LIMIT_PER_MIN;
    const now = Date.now();
    const windowStart = now - 60_000;
    const recent = (windows.get(clientId) ?? []).filter((t) => t > windowStart);
    if (recent.length >= limit) {
      res.status(429).json({ success: false, error: { code: 'MERCHANT_RATE_LIMIT', message: 'Merchant rate limit exceeded — retry after 60s' } });
      return;
    }
    recent.push(now);
    windows.set(clientId, recent);

    (req as unknown as { giftCardMerchant: GiftCardMerchantPrincipal }).giftCardMerchant = {
      onboardingId: onboarding.id,
      businessName: onboarding.business_name,
      environment,
      clientId,
    };
    next();
  } catch (e) {
    next(e);
  }
}
