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
    for (const call of findManys) {
      expect(call).toMatch(/take:\s*MAX_TOKEN_CANDIDATES/);
      expect(call).toMatch(/purpose:\s*TOKEN_PURPOSE\./);
    }
  });
});

describe('email verification: registration cannot strand an account', () => {
  it('only writes email_verified=false when a transport is actually configured', () => {
    // The guard must require BOTH the opt-in flag and a real EMAIL_FROM;
    // otherwise a flag flip with no provider leaves every new account
    // permanently unverified.
    expect(source).toMatch(/verificationPossible\s*=\s*env\.WMPC_EMAIL_VERIFICATION_REQUIRED === 'true' && Boolean\(env\.EMAIL_FROM\)/);
    expect(source).toMatch(/email_verified:\s*!verificationPossible/);
  });

  it('a failed verification issue never rolls back a completed registration', () => {
    expect(source).toMatch(/issueEmailVerification\(user\.id\)\.catch\(/);
  });
});
