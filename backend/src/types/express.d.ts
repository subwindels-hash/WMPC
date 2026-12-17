import type { AccessTokenPayload } from '../utils/token.js';

export interface DeveloperPrincipal {
  apiKeyId: number;
  userId: number;
  name: string;
  scopes: string[];
  environment: 'SANDBOX' | 'PRODUCTION';
  rateLimitPerMin: number | null;
  quotaPerDay: number | null;
}

/**
 * Session 40 — request augmentation for security middleware.
 *
 * These shapes are declared inline (not imported from the services) on
 * purpose: a global `.d.ts` that imports service modules pulls the entire
 * Prisma type graph into every file in the program.
 */
declare global {
  namespace Express {
    interface StepUpClaimsShape {
      licenseId?: string;
      userId: number;
      purpose:
        | 'VIEW_SECURITY_PIN'
        | 'VIEW_SECURITY_PIN_RECOVERY'
        | 'PAYOUT_DESTINATION_CHANGE'
        | 'SUPPORT_SESSION_START'
        | 'SECURITY_HOLD_DECISION'
        | 'WITHDRAWAL_APPROVAL'
        | 'REVEAL_LICENSE_KEY'
        | 'ROTATE_LICENSE_KEY'
        | 'LICENSE_SUCCESSION'
        | 'LICENSE_TRANSFER'
        | 'LICENSE_SUPPORT_MANDATE'
        | 'ADMIN_PIN_VERIFY';
      reauthenticatedAt: string;
    }

    interface SupportSessionShape {
      sessionUid: string;
      adminId: number;
      adminRole: string;
      targetUserId: number;
      caseRef: string;
      scope: string[];
      expiresAt: Date;
    }

    interface Request {
      /** Set by tenant context middleware; auth may backfill it from the verified account. */
      tenantId?: number | null;
      /**
       * Resolved tenant reference set by the tenant context middleware alongside
       * `tenantId` (legacy alias). Structurally identical to `TenantInfo` in
       * `middleware/tenant.middleware.ts`, declared inline here so projects that
       * never import the middleware still see the augmentation.
       */
      tenant?: { id: number | null; slug: string | null; name: string | null } | null;
      developer?: DeveloperPrincipal;
      user?: AccessTokenPayload;
      rawBody?: string;
      /** Set by `requireStepUp` — a purpose-bound re-authentication claim. */
      stepUp?: StepUpClaimsShape;
      /** Set by `guardSupportSession` when an administrative session is used. */
      supportSession?: SupportSessionShape;
      /** Set by `requireCapability` — the DB-authoritative staff actor. */
      staffActor?: { userId: number; role: string; tenantId: number | null };
    }
  }
}
