import { afterEach, describe, expect, it } from 'vitest';
import net from 'node:net';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { providerFetch, timingSafeStringEqual } from '../src/services/gateways/providerHttp.js';
import { scanBufferForMalware } from '../src/services/malwareScanner.service.js';
import { paystackGateway } from '../src/services/gateways/paystack.gateway.js';
import { flutterwaveGateway } from '../src/services/gateways/flutterwave.gateway.js';
import { stripeGateway } from '../src/services/gateways/stripe.gateway.js';

process.env.PAYSTACK_SECRET_KEY = 'unit-paystack-key';
process.env.FLUTTERWAVE_SECRET_KEY = 'unit-flutterwave-key';
process.env.FLUTTERWAVE_WEBHOOK_SECRET_HASH = 'unit-flutterwave-webhook-hash';
process.env.STRIPE_SECRET_KEY = 'unit-stripe-key';
process.env.STRIPE_WEBHOOK_SECRET = 'unit-stripe-webhook-secret';

const root = path.resolve(__dirname, '../..');
const servers: net.Server[] = [];
afterEach(async () => {
  await Promise.all(servers.splice(0).map((server) => new Promise<void>((resolve) => server.close(() => resolve()))));
});

function response(status: number): Response {
  return new Response('{}', { status, headers: { 'content-type': 'application/json' } });
}

describe('credential-gated provider certification workflow', () => {
  it('covers each required provider category and refuses secret literals in evidence wiring', () => {
    const workflow = fs.readFileSync(path.join(root, '.github/workflows/provider-certification.yml'), 'utf8');
    const runner = fs.readFileSync(path.join(root, 'backend/scripts/provider-certification.ts'), 'utf8');
    for (const provider of ['paystack', 'flutterwave', 'stripe', 'storage', 'email', 'ai']) {
      expect(workflow).toContain(provider);
    }
    expect(workflow).toContain('environment: provider-certification');
    expect(workflow).toContain('CERTIFICATION_ALLOW_MUTATIONS');
    expect(runner).toContain('live credentials are refused');
    expect(runner).toContain('eicar-rejected');
  });

  it('uses a separate prefix-scoped AWS role for storage certification, not the staging deploy role', () => {
    const workflow = fs.readFileSync(path.join(root, '.github/workflows/provider-certification.yml'), 'utf8');
    const bootstrap = fs.readFileSync(path.join(root, 'infra/bootstrap/aws-staging-state.yaml'), 'utf8');
    expect(workflow).toContain('role-to-assume: ${{ vars.CERTIFICATION_AWS_ROLE_ARN }}');
    expect(workflow).not.toContain('role-to-assume: ${{ vars.STAGING_AWS_ROLE_ARN }}');
    expect(bootstrap).toContain('ProviderCertificationRole:');
    expect(bootstrap).toContain('CertificationBucketName');
    expect(bootstrap).toContain('s3:PutObject');
    expect(bootstrap).toContain('s3:GetObject');
    expect(bootstrap).toContain('s3:DeleteObject');
    expect(bootstrap).toContain('/certification/*');
    expect(bootstrap).toContain('environment:provider-certification');
    const deploymentRole = bootstrap.split('DeploymentRole:')[1]?.split('ProviderCertificationRole:')[0] ?? '';
    const certificationRole = bootstrap.split('ProviderCertificationRole:')[1] ?? '';
    expect(deploymentRole).not.toContain('environment:provider-certification');
    expect(deploymentRole).not.toContain('AdministratorAccess');
    expect(deploymentRole).toContain('wmpc-staging-scoped-deployment');
    expect(deploymentRole).toContain('iam:PassRole');
    expect(deploymentRole).toContain('role/wmpc-staging-*');
    expect(deploymentRole).toContain('StateBucketName}/wmpc/staging/terraform.tfstate');
    expect(certificationRole).not.toContain('AdministratorAccess');
    expect(certificationRole).not.toContain('iam:');
    expect(bootstrap).toContain('StateAccessLogBucketName');
    expect(bootstrap).toContain('PointInTimeRecoveryEnabled: true');
    expect(bootstrap).toContain('SSEType: KMS');
  });
});

describe('payment webhook verification', () => {
  const reference = 'WMPC-CERT-123';

  it('accepts Paystack HMAC once or repeatedly and rejects a bad signature', async () => {
    const raw = JSON.stringify({ event: 'charge.success', data: { reference, amount: 10000, currency: 'NGN' } });
    const signature = crypto.createHmac('sha512', process.env.PAYSTACK_SECRET_KEY!).update(raw).digest('hex');
    await expect(paystackGateway.verifyWebhook({ 'x-paystack-signature': signature }, raw)).resolves.toMatchObject({ reference });
    await expect(paystackGateway.verifyWebhook({ 'x-paystack-signature': signature }, raw)).resolves.toMatchObject({ reference });
    await expect(paystackGateway.verifyWebhook({ 'x-paystack-signature': 'bad' }, raw)).rejects.toMatchObject({ code: 'INVALID_SIGNATURE' });
  });

  it('uses Flutterwave dedicated webhook HMAC rather than the API key', async () => {
    const raw = JSON.stringify({ event: 'charge.completed', data: { tx_ref: reference, amount: 100, currency: 'NGN' } });
    const signature = crypto.createHmac('sha256', process.env.FLUTTERWAVE_WEBHOOK_SECRET_HASH!).update(raw).digest('base64');
    await expect(flutterwaveGateway.verifyWebhook({ 'flutterwave-signature': signature }, raw)).resolves.toMatchObject({ reference });
    await expect(flutterwaveGateway.verifyWebhook({ 'verif-hash': process.env.FLUTTERWAVE_SECRET_KEY }, raw)).rejects.toMatchObject({ code: 'INVALID_SIGNATURE' });
  });

  it('enforces Stripe HMAC and timestamp tolerance', async () => {
    const raw = JSON.stringify({ type: 'payment_intent.succeeded', data: { object: { amount: 100, currency: 'usd', metadata: { reference } } } });
    const timestamp = String(Math.floor(Date.now() / 1000));
    const signature = crypto.createHmac('sha256', process.env.STRIPE_WEBHOOK_SECRET!).update(`${timestamp}.${raw}`).digest('hex');
    await expect(stripeGateway.verifyWebhook({ 'stripe-signature': `t=${timestamp},v1=${signature}` }, raw)).resolves.toMatchObject({ reference });
    const stale = String(Math.floor(Date.now() / 1000) - 3600);
    const staleSignature = crypto.createHmac('sha256', process.env.STRIPE_WEBHOOK_SECRET!).update(`${stale}.${raw}`).digest('hex');
    await expect(stripeGateway.verifyWebhook({ 'stripe-signature': `t=${stale},v1=${staleSignature}` }, raw)).rejects.toMatchObject({ code: 'STALE_SIGNATURE' });
  });
});

describe('bounded provider HTTP transport', () => {
  it('retries transient responses only when the caller marks the operation retryable', async () => {
    let calls = 0;
    const fetchImpl = async () => response(++calls === 1 ? 503 : 200);
    const result = await providerFetch('https://provider.invalid', {}, {
      provider: 'test', operation: 'verify', retryable: true, maxAttempts: 2, timeoutMs: 100, fetchImpl: fetchImpl as typeof fetch,
    });
    expect(result.status).toBe(200);
    expect(calls).toBe(2);
  });

  it('does not replay a non-retryable operation', async () => {
    let calls = 0;
    const result = await providerFetch('https://provider.invalid', {}, {
      provider: 'test', operation: 'unsafe', retryable: false, maxAttempts: 3, timeoutMs: 100,
      fetchImpl: (async () => { calls += 1; return response(503); }) as typeof fetch,
    });
    expect(result.status).toBe(503);
    expect(calls).toBe(1);
  });

  it('aborts a stalled provider and returns a bounded timeout error', async () => {
    const stalled = ((_url: string | URL | Request, init?: RequestInit) => new Promise<Response>((_resolve, reject) => {
      init?.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
    })) as typeof fetch;
    await expect(providerFetch('https://provider.invalid', {}, {
      provider: 'test', operation: 'timeout', retryable: true, maxAttempts: 2, timeoutMs: 20, fetchImpl: stalled,
    })).rejects.toMatchObject({ code: 'PROVIDER_TIMEOUT', statusCode: 504 });
  });

  it('compares webhook signatures without accepting length mismatches', () => {
    expect(timingSafeStringEqual('abc', 'abc')).toBe(true);
    expect(timingSafeStringEqual('abc', 'abd')).toBe(false);
    expect(timingSafeStringEqual('abc', 'abcd')).toBe(false);
    expect(timingSafeStringEqual(undefined, 'abc')).toBe(false);
  });
});

describe('ClamAV INSTREAM adapter', () => {
  async function scanner(responseText: string): Promise<{ port: number; received: () => Buffer }> {
    const received: Buffer[] = [];
    const server = net.createServer((socket) => {
      socket.on('data', (chunk) => received.push(chunk));
      setTimeout(() => socket.end(`${responseText}\0`), 10);
    });
    servers.push(server);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    return { port: (server.address() as net.AddressInfo).port, received: () => Buffer.concat(received) };
  }

  it('streams length-prefixed bytes and accepts a clean response', async () => {
    const fake = await scanner('stream: OK');
    const result = await scanBufferForMalware(Buffer.from('clean file'), { host: '127.0.0.1', port: fake.port, timeoutMs: 500, required: true });
    expect(result.clean).toBe(true);
    expect(fake.received().subarray(0, 10).toString()).toContain('INSTREAM');
  });

  it('rejects the EICAR/malware FOUND response', async () => {
    const fake = await scanner('stream: Eicar-Signature FOUND');
    await expect(scanBufferForMalware(Buffer.from('eicar'), { host: '127.0.0.1', port: fake.port, timeoutMs: 500, required: true }))
      .rejects.toMatchObject({ code: 'MALWARE_DETECTED', statusCode: 422 });
  });

  it('fails closed when a required scanner is not configured', async () => {
    await expect(scanBufferForMalware(Buffer.from('x'), { host: '', port: 3310, timeoutMs: 50, required: true }))
      .rejects.toMatchObject({ code: 'MALWARE_SCANNER_UNAVAILABLE', statusCode: 503 });
  });
});
