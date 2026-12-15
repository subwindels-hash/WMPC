import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';

/**
 * Email verification — token contract tests.
 *
 * The two service entry points (`issueEmailVerification`, `verifyEmail`) are
 * DB-backed, so the DB-gated behaviour lives in the RLS/vitest DB suites. What
 * is testable without a database — and what silently broke before — is the
 * CONTRACT: which purposes exist, that the two flows cannot cross-redeem, and
 * that the anonymous token-resolution query stays bounded.
 *
 * These assertions read the source deliberately: a future refactor that drops
 * the `purpose` filter or the `take` cap would still typecheck and still pass
 * any pure-helper test, but it re-opens either cross-flow token redemption or
 * the unauthenticated bcrypt scan.
 */

const SERVICE = path.resolve(__dirname, '../src/services/auth.service.ts');
const source = readFileSync(SERVICE, 'utf8');

describe('email verification: token purposes', () => {
  it('declares both purposes on the shared token table', () => {
    expect(source).toContain("PASSWORD_RESET: 'PASSWORD_RESET'");
    expect(source).toContain("EMAIL_VERIFICATION: 'EMAIL_VERIFICATION'");
  });

  it('never cross-redeems: reset resolves only PASSWORD_RESET, verify only EMAIL_VERIFICATION', () => {
    // Each resolver must filter by its own purpose.
    expect(source).toMatch(/purpose:\s*TOKEN_PURPOSE\.PASSWORD_RESET/);
    expect(source).toMatch(/purpose:\s*TOKEN_PURPOSE\.EMAIL_VERIFICATION/);
  });

  it('scopes the "one live token per account" revoke to its own purpose', () => {
    // A bare `updateMany({ where: { user_id, is_used: false } })` would retire
    // an outstanding verification link whenever a password reset is requested.
    // Single-row claims by `id` are exempt: that row was already resolved
    // through a purpose-filtered read.
    const allBlocks = source.match(/passwordResetToken\.updateMany\(\{[\s\S]*?\}\)/g) ?? [];
    const revokeAll = allBlocks.filter((block) => block.includes('user_id'));
    expect(revokeAll.length).toBeGreaterThanOrEqual(2);
    for (const block of revokeAll) {
      expect(block).toMatch(/purpose:\s*TOKEN_PURPOSE\./);
    }
  });
});

describe('email verification: unauthenticated token scan is bounded', () => {
  it('defines a candidate cap', () => {
    expect(source).toMatch(/MAX_TOKEN_CANDIDATES\s*=\s*\d+/);
  });

  it('every passwordResetToken.findMany in the service passes take + purpose', () => {
    const findManys = source.match(/passwordResetToken\.findMany\(\{[\s\S]*?\}\)/g) ?? [];
    // resetPassword + verifyEmail
    expect(findManys.length).toBeGreaterThanOrEqual(2);
    expect(source).toMatch(/const common = \{[\s\S]*?purpose:\s*TOKEN_PURPOSE\.EMAIL_VERIFICATION/);
    for (const call of findManys) {
      expect(call).toMatch(/take:\s*MAX_TOKEN_CANDIDATES/);
      expect(call).toMatch(/purpose:\s*TOKEN_PURPOSE\.|\.\.\.common/);
    }
  });
});

describe('email verification: registration cannot strand an account', () => {
  it('starts every password registration unverified and schedules the five-day deadline', () => {
    expect(source).toMatch(/account_status:\s*'ACTIVE',\s*email_verified:\s*false/);
    expect(source).toContain('account_deletion_scheduled_at=');
  });

  it('a failed verification issue never rolls back a completed registration', () => {
    expect(source).toMatch(/issueEmailVerification\(user\.id\)\.catch\(/);
  });

  it('soft-deletes only after five full UTC days, honors legal holds and audits retries once', () => {
    expect(source).toContain('now.getTime() - 5 * 24 * 60 * 60 * 1000');
    expect(source).toContain('email_verification_legal_hold=FALSE');
    expect(source).toContain("action_type: 'UNVERIFIED_ACCOUNT_SOFT_DELETED'");
    expect(source).toContain('RETURNING id');
    expect(source).toContain('account_status=\'DEACTIVATED\'');
  });
});

describe('verification email content', () => {
  const template = readFileSync(path.resolve(__dirname, '../src/services/emailTemplate.service.ts'), 'utf8');
  it('explains dashboard access, the five-day deletion deadline and independent 24-hour link expiry', () => {
    expect(template).toContain('unlock your WMPC dashboard');
    expect(template).toContain('five days after registration');
    expect(template).toContain('expires in 24 hours');
  });
});

describe('mandatory verification access boundary', () => {
  const middleware = readFileSync(path.resolve(__dirname, '../src/middleware/auth.middleware.ts'), 'utf8');
  it('checks authoritative database email_verified state for every authenticated request', () => {
    expect(middleware).toContain('email_verified: true');
    expect(middleware).toContain("'EMAIL_VERIFICATION_REQUIRED'");
  });
  it('only permits resend and logout exceptions while unverified', () => {
    expect(middleware).toContain("req.baseUrl.endsWith('/auth')");
    expect(middleware).toContain("req.path === '/verify-email/resend'");
    expect(middleware).toContain("req.path === '/verify-email/change-email'");
    expect(middleware).toContain("req.path === '/logout'");
  });
});
