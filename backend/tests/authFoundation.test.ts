import { describe, it, expect } from 'vitest';
import jwt from 'jsonwebtoken';
import { signAccessToken, verifyAccessToken, signRefreshToken, verifyRefreshToken } from '../src/utils/token.js';
import { hashPassword, verifyPassword } from '../src/utils/hash.js';
import { registerSchema, loginSchema, resetPasswordSchema, bootstrapSuperAdminSchema } from '../src/controllers/auth.controller.js';
import { validateBody, validateQuery, validateParams } from '../src/middleware/validate.middleware.js';

// Session 1 Deep Batch 2 — Steps 1.4/1.5/1.6 auth-foundation coverage
// (pure helpers + validation contracts, no DB — house test pattern).

describe('JWT access/refresh tokens (Step 1.4)', () => {
  it('access token round-trips its payload', () => {
    const payload = { userId: 42, email: 'a@b.c', roleId: 2, roleName: 'CUSTOMER' as const };
    const token = signAccessToken(payload);
    expect(typeof token).toBe('string');
    const decoded = verifyAccessToken(token);
    expect(decoded.userId).toBe(42);
    expect(decoded.email).toBe('a@b.c');
    expect(decoded.roleName).toBe('CUSTOMER');
  });

  it('refresh token round-trips userId + tokenId (rotation handle)', () => {
    const token = signRefreshToken({ userId: 7, tokenId: 'tok-123' });
    const decoded = verifyRefreshToken(token);
    expect(decoded.userId).toBe(7);
    expect(decoded.tokenId).toBe('tok-123');
  });

  it('rejects tampered/cross-secret and malformed tokens', () => {
    const token = signAccessToken({ tokenVersion: 0, userId: 1, email: 'x@y.z', roleId: 1, roleName: 'ADMIN' as const });
    const otherSecret = jwt.sign({ userId: 1 }, 'definitely-not-the-server-secret-000000');
    expect(() => verifyAccessToken(otherSecret)).toThrow();
    expect(() => verifyAccessToken(`${token.slice(0, -5)}abcde`)).toThrow();
    expect(() => verifyAccessToken('not-a-jwt')).toThrow();
    expect(() => verifyRefreshToken(token)).toThrow(); // access ≠ refresh secrets
  });
});

describe('password hashing (Step 1.4)', () => {
  it('hashPassword + verifyPassword round-trip; wrong password fails', async () => {
    const hash = await hashPassword('Str0ng!Pass');
    expect(hash).not.toContain('Str0ng!Pass');
    await expect(verifyPassword('Str0ng!Pass', hash)).resolves.toBe(true);
    await expect(verifyPassword('WrongPass1', hash)).resolves.toBe(false);
  });

  it('same password hashes differently (per-hash salt)', async () => {
    const a = await hashPassword('same-password-1');
    const b = await hashPassword('same-password-1');
    expect(a).not.toBe(b);
  });
});

describe('register schema role guard (Steps 1.4/1.6 — RBAC boundary)', () => {
  const base = { email: 'u@wmpc.ng', password: 'password123', firstName: 'Ada', lastName: 'Lovelace' };

  it('self-registration can NEVER mint ADMIN or SUPER_ADMIN accounts, while bootstrapSuperAdminSchema requires literal bootstrapFirstSuperAdmin: true', () => {
    expect(registerSchema.safeParse({ ...base, roleName: 'ADMIN' }).success).toBe(false);
    expect(registerSchema.safeParse({ ...base, roleName: 'SUPER_ADMIN' }).success).toBe(false);
    expect(bootstrapSuperAdminSchema.safeParse(base).success).toBe(false);
    expect(bootstrapSuperAdminSchema.safeParse({ ...base, bootstrapFirstSuperAdmin: true }).success).toBe(true);
  });

  it('accepts CUSTOMER (default) and DELIVERY; defaults role to CUSTOMER', () => {
    expect(registerSchema.safeParse(base).success).toBe(true);
    expect(registerSchema.parse(base).roleName).toBe('CUSTOMER');
    expect(registerSchema.safeParse({ ...base, roleName: 'DELIVERY' }).success).toBe(true);
  });

  it('VENDOR requires business fields (vendor onboarding step)', () => {
    expect(registerSchema.safeParse({ ...base, roleName: 'VENDOR' }).success).toBe(false);
    expect(
      registerSchema.safeParse({ ...base, roleName: 'VENDOR', businessName: 'Ada Foods', whatAreYouSelling: 'Jollof rice' }).success
    ).toBe(true);
  });

  it('enforces email format + password floor (8 chars) on register and reset', () => {
    expect(registerSchema.safeParse({ ...base, email: 'not-an-email' }).success).toBe(false);
    expect(registerSchema.safeParse({ ...base, password: 'short' }).success).toBe(false);
    expect(loginSchema.safeParse({ email: 'bad', password: 'x' }).success).toBe(false);
    expect(resetPasswordSchema.safeParse({ token: 't', newPassword: 'short' }).success).toBe(false);
    expect(resetPasswordSchema.safeParse({ token: 't', newPassword: 'long-enough-9' }).success).toBe(true);
    let nextErr: unknown = null;
    validateBody(loginSchema)({ body: { email: 'u@wmpc.ng', password: 'password123' } } as any, {} as any, (err?: unknown) => { nextErr = err; });
    expect(nextErr).toBeUndefined();
    validateQuery(loginSchema)({ query: { email: 'bad', password: 'x' } } as any, {} as any, (err?: unknown) => { nextErr = err; });
    expect(nextErr).toBeTruthy();
    validateParams(resetPasswordSchema)({ params: { token: 't', newPassword: 'long-enough-9' } } as any, {} as any, (err?: unknown) => { nextErr = err; });
    expect(nextErr).toBeUndefined();
  });
});
