import { readPrismaSchema } from './helpers/prismaSchema.js';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  expectedTwilioSignature,
  verifyBasicWebhook,
  verifyTwilioSignature,
  verifyVonageWebhookJwt,
} from '../src/services/nigerianServiceWebhook.service.js';
import { serviceReconciliationBackoff } from '../src/services/nigerianService.service.js';

function vonageJwt(secret: string, rawBody: string, now: Date, overrides: Record<string, unknown> = {}) {
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const iat = Math.floor(now.getTime() / 1000);
  const header = encode({ alg: 'HS256', typ: 'JWT' });
  const claims = encode({ iat, exp: iat + 300, jti: 'evt-1', api_key: 'api-key', payload_hash: crypto.createHash('sha256').update(rawBody).digest('hex'), ...overrides });
  const signature = crypto.createHmac('sha256', secret).update(`${header}.${claims}`).digest('base64url');
  return `${header}.${claims}.${signature}`;
}

describe('provider webhook authentication', () => {
  it('computes Twilio HMAC-SHA1 over exact URL plus sorted form fields', () => {
    const params = { MessageStatus: 'delivered', MessageSid: 'SM123', To: '+234801' };
    const expected = crypto.createHmac('sha1', 'auth-token').update('https://shop.example/api/v1/ng/webhooks/twilioMessageSidSM123MessageStatusdeliveredTo+234801').digest('base64');
    expect(expectedTwilioSignature('auth-token', 'https://shop.example/api/v1/ng/webhooks/twilio', params)).toBe(expected);
    expect(verifyTwilioSignature({ authToken: 'auth-token', webhookUrl: 'https://shop.example/api/v1/ng/webhooks/twilio', params, signature: expected })).toBe(true);
    expect(verifyTwilioSignature({ authToken: 'auth-token', webhookUrl: 'https://shop.example/api/v1/ng/webhooks/twilio', params, signature: 'bad' })).toBe(false);
  });

  it('verifies Vonage HS256 JWT, API key, freshness and payload hash', () => {
    const now = new Date('2026-08-11T10:00:00Z'); const raw = '{"uuid":"call-1","status":"completed"}';
    const token = vonageJwt('signature-secret', raw, now);
    expect(verifyVonageWebhookJwt(token, 'signature-secret', raw, 'api-key', now).claims.jti).toBe('evt-1');
    expect(() => verifyVonageWebhookJwt(token, 'wrong', raw, 'api-key', now)).toThrow(/signature/i);
    expect(() => verifyVonageWebhookJwt(token, 'signature-secret', `${raw} `, 'api-key', now)).toThrow(/modified/i);
    expect(() => verifyVonageWebhookJwt(token, 'signature-secret', raw, 'other-key', now)).toThrow(/key mismatch/i);
  });

  it('rejects stale Vonage callbacks', () => {
    const issued = new Date('2026-08-11T10:00:00Z'); const raw = '{}'; const token = vonageJwt('secret', raw, issued);
    expect(() => verifyVonageWebhookJwt(token, 'secret', raw, 'api-key', new Date('2026-08-11T11:00:00Z'))).toThrow(/expired|stale/i);
  });

  it('verifies 1GLOBAL onboarding Basic credentials in constant-time shape', () => {
    const header = `Basic ${Buffer.from('webhook-user:webhook-password').toString('base64')}`;
    expect(verifyBasicWebhook(header, 'webhook-user', 'webhook-password')).toBe(true);
    expect(verifyBasicWebhook(header, 'webhook-user', 'wrong')).toBe(false);
    expect(verifyBasicWebhook(undefined, 'webhook-user', 'webhook-password')).toBe(false);
  });
});

describe('pending-order reconciliation', () => {
  it('uses bounded persisted exponential backoff', () => {
    expect(serviceReconciliationBackoff(0)).toBe(60_000);
    expect(serviceReconciliationBackoff(1)).toBe(5 * 60_000);
    expect(serviceReconciliationBackoff(2)).toBe(15 * 60_000);
    expect(serviceReconciliationBackoff(3)).toBe(60 * 60_000);
    expect(serviceReconciliationBackoff(100)).toBe(24 * 60 * 60_000);
  });

  it('ships schema/migration fields and a five-minute scheduler', () => {
    const schema = readPrismaSchema();
    const migration = fs.readFileSync(path.resolve('prisma/migrations/20260811040000_nigerian_service_reconciliation/migration.sql'), 'utf8');
    const sweeps = fs.readFileSync(path.resolve('src/jobs/sweeps.job.ts'), 'utf8');
    for (const field of ['reconciliation_attempts', 'next_reconciliation_at', 'last_reconciled_at', 'reconciliation_error']) {
      expect(schema).toContain(field); expect(migration).toContain(`"${field}"`);
    }
    expect(sweeps).toContain('runServiceReconciliationSweep');
    expect(sweeps).toContain('5 * 60 * 1000');
  });

  it('uses existing idempotent webhook ingestion and never enables unverifiable Airalo/VTPass callbacks', () => {
    const service = fs.readFileSync(path.resolve('src/services/nigerianServiceWebhook.service.ts'), 'utf8');
    const routes = fs.readFileSync(path.resolve('src/routes/nigerianService.routes.ts'), 'utf8');
    const rawBody = fs.readFileSync(path.resolve('src/middleware/rawBody.middleware.ts'), 'utf8');
    expect(service).toContain('ingestWebhook');
    expect(service).toContain('DUPLICATE_WEBHOOK');
    expect(service).toContain('markWebhookProcessed');
    expect(routes).toContain('Airalo/VTPass remain polling-only');
    expect(routes).not.toMatch(/webhooks\/(?:airalo|vtpass)/i);
    expect(rawBody).toContain('Buffer.isBuffer(req.body)');
  });
});
