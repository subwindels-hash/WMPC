import { AccessTokenPayload } from '../utils/token.js';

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
      userId: number;
      purpose:
        | 'VIEW_SECURITY_PIN'
        | 'VIEW_SECURITY_PIN_RECOVERY'
        | 'PAYOUT_DESTINATION_CHANGE'
        | 'SUPPORT_SESSION_START'
        | 'SECURITY_HOLD_DECISION'
        | 'WITHDRAWAL_APPROVAL'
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
