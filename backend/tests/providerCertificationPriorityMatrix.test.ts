import crypto from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { flutterwaveGateway } from '../src/services/gateways/flutterwave.gateway.js';
import { paystackGateway } from '../src/services/gateways/paystack.gateway.js';
import { verifyProviderResult } from '../src/services/payments/paymentVerification.js';
import { createVtpassProvider, vtpassRequestId } from '../src/services/nigeria-providers/vtpass.provider.js';
import { expectedTwilioSignature, verifyTwilioSignature, verifyVonageWebhookJwt, verifyBasicWebhook } from '../src/services/nigerianServiceWebhook.service.js';
import { createAiraloProvider } from '../src/services/nigeria-providers/airalo.provider.js';
import { createTruphoneProvider, oneGlobalCorrelationId } from '../src/services/nigeria-providers/truphone.provider.js';
import { scanBufferForMalware } from '../src/services/malwareScanner.service.js';
import { validateEnv } from '../src/config/env.js';

const backendRoot = path.resolve(__dirname, '..');

describe('Session 4 — Priority 1–8 External Provider Contract, Signature, Idempotency & Chaos Matrix', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('Priority 1 & 2 (Flutterwave & Paystack): sends idempotency keys on initiation, verifies HMAC signatures, reconciles mismatches, and handles downtime/failures', async () => {
    const origFlwKey = process.env.FLUTTERWAVE_SECRET_KEY;
    const origFlwHash = process.env.FLUTTERWAVE_WEBHOOK_SECRET_HASH;
    const origPsKey = process.env.PAYSTACK_SECRET_KEY;
    const origDb = process.env.DATABASE_URL;
    const origJwtA = process.env.JWT_ACCESS_SECRET;
    const origJwtR = process.env.JWT_REFRESH_SECRET;
    try {
      process.env.DATABASE_URL = process.env.DATABASE_URL || 'postgresql://wmpc:wmpc_dev@127.0.0.1:5432/wmpc';
      process.env.JWT_ACCESS_SECRET = process.env.JWT_ACCESS_SECRET || 'a'.repeat(40);
      process.env.JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || 'b'.repeat(40);
      process.env.FLUTTERWAVE_SECRET_KEY = 'FLWSECK_TEST-sandbox-key';
      process.env.FLUTTERWAVE_WEBHOOK_SECRET_HASH = 'flw-webhook-secret-hash-test';
      process.env.PAYSTACK_SECRET_KEY = 'sk_test_sandbox_key';
      validateEnv();

      const capturedHeaders: Array<{ url: string; headers: Record<string, string> }> = [];
      vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
        const url = String(input);
        const headers = Object.fromEntries(new Headers(init?.headers).entries());
        capturedHeaders.push({ url, headers });
        if (url.includes('api.flutterwave.com/v3/payments')) {
          return new Response(JSON.stringify({ status: 'success', data: { link: 'https://checkout.flutterwave.test/pay/1', tx_ref: 'WMPC-FLW-1' } }), { status: 200 });
        }
        if (url.includes('api.paystack.co/transaction/initialize')) {
          return new Response(JSON.stringify({ status: true, data: { authorization_url: 'https://checkout.paystack.test/1', id: 901 } }), { status: 200 });
        }
        return new Response('Service Unavailable', { status: 503 });
      });

      const flwInit = await flutterwaveGateway.initialize({
        email: 'buyer@windels.test',
        amount: 15000,
        currency: 'NGN',
        reference: 'WMPC-FLW-1',
      });
      expect(flwInit.reference).toBe('WMPC-FLW-1');
      expect(capturedHeaders[0].headers['x-idempotency-key']).toBe('WMPC-FLW-1');

      const psInit = await paystackGateway.initialize({
        email: 'buyer@windels.test',
        amount: 15000,
        currency: 'NGN',
        reference: 'WMPC-PS-1',
      });
      expect(psInit.reference).toBe('WMPC-PS-1');
      expect(capturedHeaders[1].headers['idempotency-key']).toBe('WMPC-PS-1');

      // Webhook signature verification (reject tampered, accept authentic HMAC)
      const flwBody = JSON.stringify({ event: 'charge.completed', data: { tx_ref: 'WMPC-FLW-1', id: 77, status: 'successful', amount: 15000, currency: 'NGN' } });
      await expect(flutterwaveGateway.verifyWebhook({ 'flutterwave-signature': 'tampered' }, flwBody)).rejects.toMatchObject({ statusCode: 401 });
      const validFlwHmac = crypto.createHmac('sha256', 'flw-webhook-secret-hash-test').update(flwBody).digest('base64');
      const flwVerified = await flutterwaveGateway.verifyWebhook({ 'flutterwave-signature': validFlwHmac }, flwBody);
      expect(flwVerified?.status).toBe('SUCCESS');

      const psBody = JSON.stringify({ event: 'charge.success', data: { reference: 'WMPC-PS-1', id: 88, amount: 1500000, currency: 'NGN' } });
      await expect(paystackGateway.verifyWebhook({ 'x-paystack-signature': 'tampered' }, psBody)).rejects.toMatchObject({ statusCode: 401 });
      const validPsHmac = crypto.createHmac('sha512', 'sk_test_sandbox_key').update(psBody).digest('hex');
      const psVerified = await paystackGateway.verifyWebhook({ 'x-paystack-signature': validPsHmac }, psBody);
      expect(psVerified?.status).toBe('SUCCESS');

      // Reconciliation & failed transaction verification: underpayment / failed status refused fail-closed
      const underpaid = verifyProviderResult({
        expected: { reference: 'WMPC-PS-1', amount: 15000, currency: 'NGN' },
        provider: { status: 'SUCCESS', reference: 'WMPC-PS-1', amount: 12000, currency: 'NGN', raw: {} },
      });
      expect(underpaid.ok).toBe(false);
      expect(underpaid.settled).toBe(false);
      expect(underpaid.code).toBe('AMOUNT_MISMATCH');

      const failedTx = verifyProviderResult({
        expected: { reference: 'WMPC-FLW-1', amount: 15000, currency: 'NGN' },
        provider: { status: 'FAILED', reference: 'WMPC-FLW-1', amount: 15000, currency: 'NGN', raw: {} },
      });
      expect(failedTx.settled).toBe(false);
      expect(failedTx.status).toBe('FAILED');
    } finally {
      if (origFlwKey === undefined) delete process.env.FLUTTERWAVE_SECRET_KEY; else process.env.FLUTTERWAVE_SECRET_KEY = origFlwKey;
      if (origFlwHash === undefined) delete process.env.FLUTTERWAVE_WEBHOOK_SECRET_HASH; else process.env.FLUTTERWAVE_WEBHOOK_SECRET_HASH = origFlwHash;
      if (origPsKey === undefined) delete process.env.PAYSTACK_SECRET_KEY; else process.env.PAYSTACK_SECRET_KEY = origPsKey;
      if (origDb === undefined) delete process.env.DATABASE_URL; else process.env.DATABASE_URL = origDb;
      if (origJwtA === undefined) delete process.env.JWT_ACCESS_SECRET; else process.env.JWT_ACCESS_SECRET = origJwtA;
      if (origJwtR === undefined) delete process.env.JWT_REFRESH_SECRET; else process.env.JWT_REFRESH_SECRET = origJwtR;
    }
  });

  it('Priority 3 (VTPass): enforces stable idempotent request_id, preserves PROCESSING on provider downtime for reconciliation, and maps failed codes', async () => {
    const ts = new Date('2026-11-02T12:00:00.000Z');
    expect(vtpassRequestId('ORD-9001', ts)).toBe(vtpassRequestId('ORD-9001', ts));
    expect(vtpassRequestId('ORD-9001', ts)).not.toBe(vtpassRequestId('ORD-9002', ts));

    const loadConfig = async () => ({
      enabled: true,
      environment: 'sandbox' as const,
      timeoutMs: 2000,
      baseUrl: 'https://sandbox.vtpass.com/api',
      configured: true,
      hasApiKey: true,
      hasPublicKey: true,
      hasSecretKey: true,
      apiKey: 'sbx-api',
      publicKey: 'sbx-pub',
      secretKey: 'sbx-sec',
    });

    // Provider downtime / network reset -> PROCESSING (never prematurely refunded without requery reconciliation)
    const downProvider = createVtpassProvider({
      loadConfig,
      fetchFn: async () => {
        throw new Error('ECONNRESET');
      },
    });
    const downOutcome = await downProvider.purchase({
      orderId: 41,
      requestId: 'ORD-9001',
      requestedAt: ts,
      serviceType: 'AIRTIME',
      destination: '08011111111',
      productCode: 'MTN',
      amount: 100,
      currency: 'NGN',
    });
    expect(downOutcome.status).toBe('PROCESSING');

    // Explicit provider failure code 016 -> FAILED
    const failedProvider = createVtpassProvider({
      loadConfig,
      fetchFn: async () => new Response(JSON.stringify({ code: '016', response_description: 'TRANSACTION FAILED' }), { status: 200 }),
    });
    const failOutcome = await failedProvider.purchase({
      orderId: 42,
      requestId: 'ORD-9002',
      requestedAt: ts,
      serviceType: 'AIRTIME',
      destination: '08011111111',
      productCode: 'MTN',
      amount: 100,
      currency: 'NGN',
    });
    expect(failOutcome.status).toBe('FAILED');
  });

  it('Priority 4 & 5 (Twilio & Vonage): validates cryptographic webhook signatures, payload tamper hashes, and replay windows', () => {
    const webhookUrl = 'https://staging.windels.com/api/v1/nigerian-services/webhooks/twilio';
    const params = { MessageSid: 'SM123456', MessageStatus: 'delivered', To: '+2348011111111' };
    const sig = expectedTwilioSignature('twilio-sandbox-token', webhookUrl, params);
    expect(verifyTwilioSignature({ authToken: 'twilio-sandbox-token', webhookUrl, params, signature: sig })).toBe(true);
    expect(verifyTwilioSignature({ authToken: 'twilio-sandbox-token', webhookUrl, params: { ...params, MessageStatus: 'failed' }, signature: sig })).toBe(false);

    const rawVonage = JSON.stringify({ uuid: 'vng-001', status: 'completed' });
    const now = new Date('2026-11-02T14:00:00.000Z');
    const nowSec = Math.floor(now.getTime() / 1000);
    const makeJwt = (claims: Record<string, unknown>, secret = 'vonage-sig-secret') => {
      const h = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
      const p = Buffer.from(JSON.stringify(claims)).toString('base64url');
      const s = crypto.createHmac('sha256', secret).update(`${h}.${p}`).digest('base64url');
      return `${h}.${p}.${s}`;
    };

    const validHash = crypto.createHash('sha256').update(rawVonage).digest('hex');
    const validToken = makeJwt({ api_key: 'vng-key', iat: nowSec, exp: nowSec + 300, jti: 'evt-1', payload_hash: validHash });
    expect(verifyVonageWebhookJwt(validToken, 'vonage-sig-secret', rawVonage, 'vng-key', now).claims.jti).toBe('evt-1');

    // Tampered body hash rejected
    expect(() => verifyVonageWebhookJwt(validToken, 'vonage-sig-secret', '{"uuid":"vng-001","status":"failed"}', 'vng-key', now)).toThrow();
    // Stale replay rejected
    const staleToken = makeJwt({ api_key: 'vng-key', iat: nowSec - 3600, exp: nowSec - 3000, jti: 'evt-stale', payload_hash: validHash });
    expect(() => verifyVonageWebhookJwt(staleToken, 'vonage-sig-secret', rawVonage, 'vng-key', now)).toThrow();
  });

  it('Priority 6 & 7 (Airalo & 1GLOBAL/Truphone): honors custom sandbox apiBase, deterministic Correlation-Id idempotency, Basic webhook auth, downtime PROCESSING, and failed orders', async () => {
    // Airalo network downtime -> PROCESSING with AIRALO-UNCERTAIN ref
    const airalo = createAiraloProvider({
      loadConfig: async () => ({
        enabled: true,
        environment: 'sandbox',
        timeoutMs: 2000,
        configured: true,
        hasClientId: true,
        hasClientSecret: true,
        baseUrl: 'https://sandbox-partners-api.airalo.com',
        clientId: 'airalo-id',
        clientSecret: 'airalo-secret',
      }),
      fetchFn: async (input) => {
        if (String(input).includes('/v2/token')) {
          return new Response(JSON.stringify({ data: { access_token: 'airalo-tok', expires_in: 3600 } }), { status: 200 });
        }
        throw new Error('upstream timeout');
      },
    });
    const airaloUncertain = await airalo.purchase({
      orderId: 501,
      requestId: 'AIR-REQ-1',
      requestedAt: new Date(),
      serviceType: 'ESIM',
      destination: 'customer@windels.test',
      productCode: 'ng-1gb-7days',
      amount: 4500,
      currency: 'NGN',
    });
    expect(airaloUncertain.status).toBe('PROCESSING');
    expect(airaloUncertain.externalRef).toBe('AIRALO-UNCERTAIN-501');

    // 1GLOBAL custom sandbox apiBase + Correlation-Id idempotency + failed order handling
    const seenRequests: Array<{ url: string; correlationId: string | null }> = [];
    const oneGlobal = createTruphoneProvider({
      loadConfig: async () => ({
        enabled: true,
        timeoutMs: 2000,
        configured: true,
        hasClientId: true,
        hasClientSecret: true,
        activationMode: 'first_usage',
        apiBase: 'https://sandbox.api.1global.test/connect/',
        hasWebhookUsername: true,
        hasWebhookPassword: true,
        clientId: '1g-id',
        clientSecret: '1g-secret',
      }),
      fetchFn: async (input, init) => {
        const url = String(input);
        const headers = new Headers(init?.headers);
        seenRequests.push({ url, correlationId: headers.get('correlation-id') });
        if (url.includes('/openid-connect/token')) {
          return new Response(JSON.stringify({ access_token: '1g-tok', expires_in: 300 }), { status: 200 });
        }
        return new Response(JSON.stringify({ id: 'ord_failed_1', status: 'failed' }), { status: 200 });
      },
    });

    const ogFailed = await oneGlobal.purchase({
      orderId: 601,
      requestId: 'OG-REQ-1',
      requestedAt: new Date(),
      serviceType: 'ESIM',
      destination: 'customer@windels.test',
      productCode: 'prdoff_nigeria_esim_01',
      amount: 6000,
      currency: 'NGN',
      metadata: {
        firstName: 'Ada',
        lastName: 'Obi',
        countryOfResidence: 'NG',
        purchaseLocation: 'NG',
      },
    });
    expect(ogFailed.status).toBe('FAILED');
    expect(seenRequests[1].url).toBe('https://sandbox.api.1global.test/connect/orders');
    expect(seenRequests[1].correlationId).toBe(oneGlobalCorrelationId('OG-REQ-1'));

    const validBasic = `Basic ${Buffer.from('wh_user:wh_pass').toString('base64')}`;
    expect(verifyBasicWebhook(validBasic, 'wh_user', 'wh_pass')).toBe(true);
    expect(verifyBasicWebhook('Basic d3Jvbmc6Y3JlZA==', 'wh_user', 'wh_pass')).toBe(false);
  });

  it('Priority 8 (S3 & ClamAV Malware Scanning) + Certification Harness: rejects EICAR, fails closed on scanner downtime, and never claims production certification without full sandbox evidence', async () => {
    // Spin up ephemeral local TCP clamd protocol server
    const server = net.createServer((socket) => {
      const chunks: Buffer[] = [];
      socket.on('data', (d) => {
        chunks.push(d);
        const buf = Buffer.concat(chunks);
        // INSTREAM ends with 4 zero bytes
        if (buf.length >= 14 && buf.subarray(buf.length - 4).equals(Buffer.alloc(4))) {
          const text = buf.toString('latin1');
          if (text.includes('EICAR-STANDARD-ANTIVIRUS-TEST-FILE')) {
            socket.end('stream: Win.Test.EICAR_HDB-1 FOUND\0');
          } else {
            socket.end('stream: OK\0');
          }
        }
      });
    });

    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
    const port = (server.address() as net.AddressInfo).port;
    try {
      const cleanRes = await scanBufferForMalware(Buffer.from('clean invoice pdf'), {
        host: '127.0.0.1',
        port,
        timeoutMs: 2000,
        required: true,
      });
      expect(cleanRes.clean).toBe(true);

      const eicar = Buffer.from('X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*');
      await expect(
        scanBufferForMalware(eicar, { host: '127.0.0.1', port, timeoutMs: 2000, required: true }),
      ).rejects.toMatchObject({ statusCode: 422, code: 'MALWARE_DETECTED' });
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }

    // Scanner downtime when required=true fails closed with 503
    await expect(
      scanBufferForMalware(Buffer.from('upload'), { host: '127.0.0.1', port, timeoutMs: 500, required: true }),
    ).rejects.toMatchObject({ statusCode: 503, code: 'MALWARE_SCANNER_UNAVAILABLE' });

    // Uncredentialed provider-certification harness fails closed and sets productionCertified=false
    const outDir = fs.mkdtempSync(path.join(os.tmpdir(), 'wmpc-prov-cert-'));
    try {
      const run = spawnSync(process.execPath, [
        path.join(backendRoot, 'node_modules', 'tsx', 'dist', 'cli.mjs'),
        'scripts/provider-certification.ts',
      ], {
        cwd: backendRoot,
        env: {
          PATH: process.env.PATH ?? '',
          HOME: process.env.HOME ?? '',
          NODE_ENV: 'test',
          CERTIFICATION_PROVIDER: 'paystack',
          CERTIFICATION_LEVEL: 'connectivity',
          CERTIFICATION_OUTPUT_DIR: outDir,
          DATABASE_URL: 'postgresql://wmpc:wmpc_dev@127.0.0.1:5432/wmpc',
          JWT_ACCESS_SECRET: 'a'.repeat(40),
          JWT_REFRESH_SECRET: 'b'.repeat(40),
        },
        encoding: 'utf8',
      });
      expect(run.status).toBe(1);
      const report = JSON.parse(fs.readFileSync(path.join(outDir, 'paystack.json'), 'utf8'));
      expect(report.certificationVerdict).toBe('CERTIFICATION_BLOCKED_OR_FAILED');
      expect(report.productionCertified).toBe(false);
    } finally {
      fs.rmSync(outDir, { recursive: true, force: true });
    }
  });
});
