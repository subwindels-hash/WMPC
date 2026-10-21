/**
 * WMPC — Security hardening invariants.
 *
 * These tests exist because each one corresponds to a defect that was present
 * in this repository and is easy to reintroduce. They assert BEHAVIOUR where
 * behaviour is observable (proxy trust, token verification, env validation)
 * and fall back to wiring assertions only where the alternative would be to
 * boot the whole application.
 *
 * Deliberately not asserted here: "helmet is configured" in the abstract.
 * A test that only greps for a middleware name proves nothing about what the
 * middleware does, and invites the false confidence this file is meant to
 * remove.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import express from 'express';
import rateLimit from 'express-rate-limit';
import jwt from 'jsonwebtoken';
import { envSchema } from '../src/config/env.js';
import { buildGucBindings, GUC_KEYS, RUNTIME_ROLE_STATEMENT } from '../src/config/database.js';

const backendFile = (relative: string) => readFileSync(path.join(__dirname, '..', relative), 'utf8');
const repoFile = (relative: string) => readFileSync(path.join(__dirname, '..', '..', relative), 'utf8');

/** Issue `count` requests through a simulated proxy, each with a different client IP. */
async function requestsThroughProxy(hops: number, clientIps: string[]): Promise<number[]> {
  const app = express();
  app.set('trust proxy', hops);
  app.use(
    rateLimit({
      windowMs: 60_000,
      max: 3,
      standardHeaders: true,
      legacyHeaders: false,
      keyGenerator: (req) => req.ip || 'unknown',
    }),
  );
  app.get('/', (_req, res) => res.json({ ok: true }));

  const server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  const port = (server.address() as { port: number }).port;

  const codes: number[] = [];
  for (const ip of clientIps) {
    codes.push(
      await new Promise<number>((resolve) => {
        http
          .get({ port, path: '/', headers: { 'x-forwarded-for': ip } }, (res) => {
            res.resume();
            resolve(res.statusCode ?? 0);
          })
          .on('error', () => resolve(0));
      }),
    );
  }
  server.close();
  return codes;
}

async function observedIp(hops: number, forwardedFor: string): Promise<string> {
  const app = express();
  app.set('trust proxy', hops);
  app.get('/', (req, res) => res.json({ ip: req.ip }));
  const server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  const port = (server.address() as { port: number }).port;
  const ip = await new Promise<string>((resolve) => {
    http.get({ port, path: '/', headers: { 'x-forwarded-for': forwardedFor } }, (res) => {
      let body = '';
      res.on('data', (chunk) => (body += chunk));
      res.on('end', () => resolve(JSON.parse(body).ip));
    });
  });
  server.close();
  return ip;
}

describe('proxy trust and per-client rate limiting', () => {
  it('collapses distinct clients into one bucket when the proxy is not trusted', async () => {
    // The pre-fix production behaviour: five different customers behind the
    // ALB share a single limit, so one client can lock out the platform.
    const codes = await requestsThroughProxy(0, ['203.0.113.1', '203.0.113.2', '203.0.113.3', '203.0.113.4', '203.0.113.5']);
    expect(codes).toContain(429);
  });

  it('gives each client its own bucket once the hop count is declared', async () => {
    const codes = await requestsThroughProxy(1, ['203.0.113.1', '203.0.113.2', '203.0.113.3', '203.0.113.4', '203.0.113.5']);
    expect(codes.every((code) => code === 200)).toBe(true);
  });

  it('still throttles a single client hammering through the proxy', async () => {
    const codes = await requestsThroughProxy(1, Array.from({ length: 5 }, () => '203.0.113.9'));
    expect(codes.filter((code) => code === 429).length).toBeGreaterThan(0);
  });

  it('ignores forged X-Forwarded-For entries beyond the declared hop count', async () => {
    // A client prepending addresses must not be able to choose its identity.
    const honest = await observedIp(1, '203.0.113.9');
    const forged = await observedIp(1, '1.2.3.4, 203.0.113.9');
    expect(forged).toBe(honest);
    expect(forged).not.toBe('1.2.3.4');
  });

  it('declares the hop count before any middleware reads req.ip', () => {
    const index = backendFile('src/index.ts');
    const trustAt = index.indexOf("app.set('trust proxy'");
    const limiterAt = index.indexOf('app.use(rateLimiter)');
    expect(trustAt).toBeGreaterThan(-1);
    expect(limiterAt).toBeGreaterThan(-1);
    expect(trustAt).toBeLessThan(limiterAt);
    // A hop count, never `true` — `true` trusts the left-most forged entry.
    expect(index).toContain("app.set('trust proxy', env.TRUST_PROXY_HOPS)");
  });

  it('is configured in every deployment target', () => {
    expect(repoFile('infra/terraform/aws/app.tf')).toContain('TRUST_PROXY_HOPS');
    expect(repoFile('infra/helm/wmpc/values.yaml')).toContain('TRUST_PROXY_HOPS');
    expect(repoFile('backend/.env.example')).toContain('TRUST_PROXY_HOPS');
  });
});

describe('environment validation', () => {
  const base = {
    DATABASE_URL: 'postgresql://user:pass@localhost:5432/wmpc',
    JWT_ACCESS_SECRET: 'a'.repeat(32),
    JWT_REFRESH_SECRET: 'b'.repeat(32),
    REDIS_URL: 'redis://localhost:6379',
    TRUST_PROXY_HOPS: '1',
    NODE_ENV: 'production',
  };

  it('accepts a correctly configured production environment', () => {
    expect(envSchema.safeParse(base).success).toBe(true);
  });

  it('refuses to boot production without a declared proxy hop count', () => {
    const result = envSchema.safeParse({ ...base, TRUST_PROXY_HOPS: '0' });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(JSON.stringify(result.error.issues)).toContain('shared bucket');
    }
  });

  it('allows zero hops outside production, where nothing sits in front', () => {
    expect(envSchema.safeParse({ ...base, NODE_ENV: 'development', TRUST_PROXY_HOPS: '0' }).success).toBe(true);
  });

  it('rejects a shared JWT secret, which would let a refresh token act as an access token', () => {
    const shared = 'c'.repeat(32);
    const result = envSchema.safeParse({ ...base, JWT_ACCESS_SECRET: shared, JWT_REFRESH_SECRET: shared });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(JSON.stringify(result.error.issues)).toContain('replayed as an access token');
    }
  });

  it('keeps third-party gift-card trading disabled unless both independent approvals are supplied', () => {
    const defaults = envSchema.safeParse(base);
    expect(defaults.success).toBe(true);
    if (defaults.success) expect(defaults.data.WMPC_GIFT_CARD_TRADING_ENABLED).toBe('false');

    const missingApprovals = envSchema.safeParse({ ...base, WMPC_GIFT_CARD_TRADING_ENABLED: 'true' });
    expect(missingApprovals.success).toBe(false);
    if (!missingApprovals.success) {
      expect(JSON.stringify(missingApprovals.error.issues)).toContain('authorization reference');
      expect(JSON.stringify(missingApprovals.error.issues)).toContain('settlement reference');
    }

    const approved = envSchema.safeParse({
      ...base,
      WMPC_GIFT_CARD_TRADING_ENABLED: 'true',
      WMPC_GIFT_CARD_TRADING_AUTHORIZATION_APPROVAL_ID: 'approval-provider-contract-2026-001',
      WMPC_GIFT_CARD_TRADING_SETTLEMENT_APPROVAL_ID: 'approval-settlement-2026-001',
    });
    expect(approved.success).toBe(true);
  });

  it('keeps rejecting short secrets', () => {
    expect(envSchema.safeParse({ ...base, JWT_ACCESS_SECRET: 'short' }).success).toBe(false);
  });
});

describe('token verification', () => {
  const secret = 'd'.repeat(32);

  it('pins the algorithm on both signing and verification', () => {
    const source = backendFile('src/utils/token.ts');
    expect(source).toContain("const JWT_ALGORITHM = 'HS256'");
    // Two sign sites and two verify sites, all pinned.
    expect(source.match(/algorithm: JWT_ALGORITHM/g)).toHaveLength(2);
    expect(source.match(/algorithms: \[JWT_ALGORITHM\]/g)).toHaveLength(2);
  });

  it('pins the algorithm for service tokens too', () => {
    expect(backendFile('src/services/windels/windels.auth.service.ts')).toContain("algorithms: ['HS256']");
  });

  it('rejects an unsigned token even when the claims are perfect', () => {
    const unsigned = jwt.sign({ userId: 1 }, '', {
      algorithm: 'none',
      issuer: 'wmpc',
      audience: 'wmpc-api',
    });
    expect(() =>
      jwt.verify(unsigned, secret, { algorithms: ['HS256'], issuer: 'wmpc', audience: 'wmpc-api' }),
    ).toThrow();
  });

  it('rejects a token signed with a different algorithm family', () => {
    const token = jwt.sign({ userId: 1 }, secret, { algorithm: 'HS512', issuer: 'wmpc', audience: 'wmpc-api' });
    expect(() =>
      jwt.verify(token, secret, { algorithms: ['HS256'], issuer: 'wmpc', audience: 'wmpc-api' }),
    ).toThrow(/invalid algorithm/i);
  });

  it('accepts a correctly signed token', () => {
    const token = jwt.sign({ userId: 1 }, secret, { algorithm: 'HS256', issuer: 'wmpc', audience: 'wmpc-api' });
    const decoded = jwt.verify(token, secret, { algorithms: ['HS256'], issuer: 'wmpc', audience: 'wmpc-api' });
    expect((decoded as { userId: number }).userId).toBe(1);
  });
});

describe('tenant GUCs are never built from SQL text', () => {
  it('sends every value as a bind parameter', () => {
    for (const binding of buildGucBindings({
      tenantId: 1,
      userId: 2,
      platformRole: 'ADMIN',
      tenantRole: 'OWNER',
      serviceIdentity: 'api',
    })) {
      // Assert the PROPERTY, not the literal. The previous version of this
      // test pinned the exact string — including a placeholder/parameter
      // mismatch that made every tenant-scoped transaction fail against a
      // real database. A transcription of the code cannot detect the code
      // being wrong.
      expect(binding.sql).toMatch(/^SELECT set_config\(/);
      expect(binding.sql).not.toMatch(/SET LOCAL/);
      const placeholders = new Set(binding.sql.match(/\$\d+/g) ?? []);
      expect(
        placeholders.size,
        `${binding.sql} declares ${placeholders.size} placeholders but ${binding.params.length} parameters are bound`,
      ).toBe(binding.params.length);
    }
  });

  it('covers exactly the GUCs the RLS policies read', () => {
    expect([...GUC_KEYS]).toEqual([
      'app.tenant_id',
      'app.user_id',
      'app.platform_role',
      'app.tenant_role',
      'app.service_identity',
    ]);
  });

  it('leaves no string-interpolated SET LOCAL statement in the codebase', () => {
    const source = backendFile('src/config/database.ts');
    expect(source).not.toMatch(/SET LOCAL "app\.[a-z_]+" = '\$\{/);
    expect(RUNTIME_ROLE_STATEMENT).toBe('SET LOCAL ROLE "wmpc_runtime"');
  });
});
