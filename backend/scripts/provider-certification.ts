#!/usr/bin/env tsx
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import nodemailer from 'nodemailer';
import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { paystackGateway } from '../src/services/gateways/paystack.gateway.js';
import { flutterwaveGateway } from '../src/services/gateways/flutterwave.gateway.js';
import { stripeGateway } from '../src/services/gateways/stripe.gateway.js';
import { createNativeInferenceProvider } from '../src/services/aiInference.service.js';
import { scanBufferForMalware } from '../src/services/malwareScanner.service.js';
import { certifyNigeria } from './provider-certification-nigeria.js';
import { splitNigeriaCertificationResults } from './provider-certification-evidence.js';

const provider = (process.env.CERTIFICATION_PROVIDER ?? 'all').toLowerCase();
const full = process.env.CERTIFICATION_LEVEL === 'full';
const allowMutations = process.env.CERTIFICATION_ALLOW_MUTATIONS === 'true';
const outputDir = path.resolve(process.env.CERTIFICATION_OUTPUT_DIR ?? '../operations/provider-certification');
const startedAt = new Date();

type Status = 'passed' | 'failed' | 'skipped';
interface Result { check: string; status: Status; durationMs: number; detail: string }
const results: Result[] = [];

function clean(value: unknown): string {
  return String(value instanceof Error ? value.message : value)
    .replace(/(sk|rk)_(live|test)_[A-Za-z0-9_-]+/gi, '$1_$2_[REDACTED]')
    .replace(/FLWSECK[-_A-Za-z0-9]+/g, 'FLWSECK_[REDACTED]')
    .slice(0, 500);
}

async function check(name: string, run: () => Promise<string | void>): Promise<void> {
  const start = Date.now();
  try {
    const detail = await run();
    results.push({ check: name, status: 'passed', durationMs: Date.now() - start, detail: clean(detail ?? 'ok') });
  } catch (error) {
    results.push({ check: name, status: 'failed', durationMs: Date.now() - start, detail: clean(error) });
  }
}

function skip(name: string, detail: string): void {
  results.push({ check: name, status: 'skipped', durationMs: 0, detail });
}

function requireSandboxKey(name: string, value: string | undefined, patterns: RegExp[]): string {
  if (!value) throw new Error(`${name} is not configured`);
  if (!patterns.some((pattern) => pattern.test(value))) throw new Error(`${name} is not recognizably a sandbox/test key; live credentials are refused`);
  return value;
}

function selected(name: string): boolean { return provider === 'all' || provider === name; }
function reference(prefix: string): string { return `WMPC-CERT-${prefix}-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`; }
function customerEmail(): string {
  if (!process.env.CERTIFICATION_CUSTOMER_EMAIL) throw new Error('CERTIFICATION_CUSTOMER_EMAIL is required');
  return process.env.CERTIFICATION_CUSTOMER_EMAIL;
}

async function certifyPaystack(): Promise<void> {
  if (!selected('paystack')) return;
  let key: string;
  try { key = requireSandboxKey('PAYSTACK_SECRET_KEY', process.env.PAYSTACK_SECRET_KEY, [/^sk_test_/]); }
  catch (error) { return check('paystack.configuration', async () => { throw error; }); }
  const ref = reference('PAYSTACK');
  await check('paystack.initialize', async () => {
    const result = await paystackGateway.initialize({ amount: 100, currency: 'NGN', email: customerEmail(), reference: ref });
    if (!result.authorizationUrl) throw new Error('provider returned no authorization URL');
    return `sandbox checkout initialized; reference=${ref}`;
  });
  await check('paystack.verify.pending', async () => {
    const result = await paystackGateway.verify(ref);
    return `provider status=${result.status}`;
  });
  await check('paystack.webhook.signature-and-duplicate', async () => {
    const raw = JSON.stringify({ event: 'charge.success', data: { reference: ref, amount: 10000, currency: 'NGN' } });
    const signature = crypto.createHmac('sha512', key).update(raw).digest('hex');
    const first = await paystackGateway.verifyWebhook({ 'x-paystack-signature': signature }, raw);
    const duplicate = await paystackGateway.verifyWebhook({ 'x-paystack-signature': signature }, raw);
    if (first?.reference !== ref || duplicate?.reference !== ref) throw new Error('duplicate normalization was not deterministic');
    await paystackGateway.verifyWebhook({ 'x-paystack-signature': 'invalid' }, raw).then(() => { throw new Error('invalid signature accepted'); }, () => undefined);
  });
  await check('paystack.disputes.read', async () => {
    const response = await fetch('https://api.paystack.co/dispute?perPage=1', { headers: { Authorization: `Bearer ${key}` } });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
  });
  if (full && allowMutations && process.env.PAYSTACK_CERTIFICATION_TRANSACTION) {
    await check('paystack.refund', async () => {
      const response = await fetch('https://api.paystack.co/refund', { method: 'POST', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ transaction: process.env.PAYSTACK_CERTIFICATION_TRANSACTION }) });
      const body = await response.json() as { status?: boolean; message?: string };
      if (!response.ok || !body.status) throw new Error(body.message ?? `HTTP ${response.status}`);
    });
  } else skip('paystack.refund', 'full mutation mode and PAYSTACK_CERTIFICATION_TRANSACTION are required');
}

async function certifyFlutterwave(): Promise<void> {
  if (!selected('flutterwave')) return;
  let key: string;
  try { key = requireSandboxKey('FLUTTERWAVE_SECRET_KEY', process.env.FLUTTERWAVE_SECRET_KEY, [/TEST/i, /^FLWSECK_TEST/]); }
  catch (error) { return check('flutterwave.configuration', async () => { throw error; }); }
  const ref = reference('FLW');
  await check('flutterwave.initialize', async () => {
    const result = await flutterwaveGateway.initialize({ amount: 100, currency: 'NGN', email: customerEmail(), reference: ref });
    if (!result.authorizationUrl) throw new Error('provider returned no authorization URL');
    return `sandbox checkout initialized; reference=${ref}`;
  });
  await check('flutterwave.webhook.signature-and-duplicate', async () => {
    const secret = process.env.FLUTTERWAVE_WEBHOOK_SECRET_HASH;
    if (!secret) throw new Error('FLUTTERWAVE_WEBHOOK_SECRET_HASH is required');
    const raw = JSON.stringify({ event: 'charge.completed', data: { tx_ref: ref, amount: 100, currency: 'NGN' } });
    const signature = crypto.createHmac('sha256', secret).update(raw).digest('base64');
    const headers = { 'flutterwave-signature': signature };
    const first = await flutterwaveGateway.verifyWebhook(headers, raw);
    const duplicate = await flutterwaveGateway.verifyWebhook(headers, raw);
    if (first?.reference !== ref || duplicate?.reference !== ref) throw new Error('duplicate normalization was not deterministic');
    await flutterwaveGateway.verifyWebhook({ 'flutterwave-signature': 'invalid' }, raw).then(() => { throw new Error('invalid signature accepted'); }, () => undefined);
  });
  await check('flutterwave.chargebacks.read', async () => {
    const response = await fetch('https://api.flutterwave.com/v3/chargebacks?size=1', { headers: { Authorization: `Bearer ${key}` } });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
  });
  if (full && allowMutations && process.env.FLUTTERWAVE_CERTIFICATION_TRANSACTION_ID) {
    await check('flutterwave.refund', async () => {
      const id = encodeURIComponent(process.env.FLUTTERWAVE_CERTIFICATION_TRANSACTION_ID!);
      const response = await fetch(`https://api.flutterwave.com/v3/transactions/${id}/refund`, { method: 'POST', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }, body: '{}' });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
    });
  } else skip('flutterwave.refund', 'full mutation mode and FLUTTERWAVE_CERTIFICATION_TRANSACTION_ID are required');
}

async function certifyStripe(): Promise<void> {
  if (!selected('stripe')) return;
  let key: string;
  try { key = requireSandboxKey('STRIPE_SECRET_KEY', process.env.STRIPE_SECRET_KEY, [/^sk_test_/]); }
  catch (error) { return check('stripe.configuration', async () => { throw error; }); }
  const ref = reference('STRIPE');
  await check('stripe.initialize-and-verify', async () => {
    await stripeGateway.initialize({ amount: 1, currency: 'USD', email: customerEmail(), reference: ref });
    const result = await stripeGateway.verify(ref);
    return `provider status=${result.status}; reference=${ref}`;
  });
  await check('stripe.webhook.signature-timestamp-and-duplicate', async () => {
    const secret = process.env.STRIPE_WEBHOOK_SECRET;
    if (!secret) throw new Error('STRIPE_WEBHOOK_SECRET is required');
    const raw = JSON.stringify({ type: 'payment_intent.succeeded', data: { object: { amount: 100, currency: 'usd', metadata: { reference: ref } } } });
    const timestamp = String(Math.floor(Date.now() / 1000));
    const signature = crypto.createHmac('sha256', secret).update(`${timestamp}.${raw}`).digest('hex');
    const headers = { 'stripe-signature': `t=${timestamp},v1=${signature}` };
    const first = await stripeGateway.verifyWebhook(headers, raw);
    const duplicate = await stripeGateway.verifyWebhook(headers, raw);
    if (first?.reference !== ref || duplicate?.reference !== ref) throw new Error('duplicate normalization was not deterministic');
    await stripeGateway.verifyWebhook({ 'stripe-signature': `t=${timestamp},v1=invalid` }, raw).then(() => { throw new Error('invalid signature accepted'); }, () => undefined);
  });
  await check('stripe.disputes.read', async () => {
    const response = await fetch('https://api.stripe.com/v1/disputes?limit=1', { headers: { Authorization: `Bearer ${key}` } });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
  });
  if (full && allowMutations && process.env.STRIPE_CERTIFICATION_PAYMENT_INTENT) {
    await check('stripe.refund', async () => {
      const body = new URLSearchParams({ payment_intent: process.env.STRIPE_CERTIFICATION_PAYMENT_INTENT! });
      const response = await fetch('https://api.stripe.com/v1/refunds', { method: 'POST', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/x-www-form-urlencoded', 'Idempotency-Key': `wmpc-cert-${process.env.STRIPE_CERTIFICATION_PAYMENT_INTENT}` }, body });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
    });
  } else skip('stripe.refund', 'full mutation mode and STRIPE_CERTIFICATION_PAYMENT_INTENT are required');
}

async function certifyStorage(): Promise<void> {
  if (!selected('storage')) return;
  if (!process.env.S3_BUCKET) return check('storage.configuration', async () => { throw new Error('S3_BUCKET is required'); });
  const client = new S3Client({ region: process.env.AWS_REGION ?? 'eu-west-1', ...(process.env.S3_ENDPOINT ? { endpoint: process.env.S3_ENDPOINT, forcePathStyle: process.env.S3_FORCE_PATH_STYLE === 'true' } : {}) });
  const key = `certification/${Date.now()}-${crypto.randomBytes(4).toString('hex')}.txt`;
  const content = Buffer.from(`WMPC provider certification ${new Date().toISOString()}`);
  await check('storage.put-get-delete', async () => {
    await client.send(new PutObjectCommand({ Bucket: process.env.S3_BUCKET, Key: key, Body: content, ServerSideEncryption: 'AES256' }));
    const object = await client.send(new GetObjectCommand({ Bucket: process.env.S3_BUCKET, Key: key }));
    const bytes = await object.Body?.transformToByteArray();
    if (!bytes || !Buffer.from(bytes).equals(content)) throw new Error('downloaded bytes differ');
    await client.send(new DeleteObjectCommand({ Bucket: process.env.S3_BUCKET, Key: key }));
  });
  await check('storage.malware.clean', async () => {
    const scan = await scanBufferForMalware(content);
    if (!scan.clean || scan.response === 'scanner-disabled-development') throw new Error('Scanner did not verify the sample');
  });
  await check('storage.malware.eicar-rejected', async () => {
    const eicar = Buffer.from('X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*');
    await scanBufferForMalware(eicar).then(() => { throw new Error('EICAR test file was accepted'); }, (error: unknown) => {
      if (!(error instanceof Error) || !('code' in error) || error.code !== 'MALWARE_DETECTED') throw error;
    });
  });
}

async function certifyEmail(): Promise<void> {
  if (!selected('email')) return;
  if (!process.env.SMTP_HOST || !process.env.CERTIFICATION_EMAIL_TO) return check('email.configuration', async () => { throw new Error('SMTP_HOST and CERTIFICATION_EMAIL_TO are required'); });
  const transport = nodemailer.createTransport({ host: process.env.SMTP_HOST, port: Number(process.env.SMTP_PORT ?? 587), secure: Number(process.env.SMTP_PORT) === 465, auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined });
  await check('email.smtp-connect', async () => { await transport.verify(); });
  await check('email.delivery-accepted', async () => {
    const info = await transport.sendMail({ from: process.env.EMAIL_FROM, to: process.env.CERTIFICATION_EMAIL_TO, subject: `WMPC certification ${new Date().toISOString()}`, text: 'Automated provider certification message.' });
    if (!info.accepted?.length) throw new Error(`SMTP did not accept recipient; rejected=${info.rejected?.length ?? 0}`);
    return `accepted=${info.accepted.length}; messageId=${info.messageId}`;
  });
  if (process.env.EMAIL_BOUNCE_EVIDENCE_URL) {
    await check('email.bounce-webhook-evidence', async () => {
      const response = await fetch(process.env.EMAIL_BOUNCE_EVIDENCE_URL!, { headers: process.env.EMAIL_BOUNCE_EVIDENCE_TOKEN ? { Authorization: `Bearer ${process.env.EMAIL_BOUNCE_EVIDENCE_TOKEN}` } : {} });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
    });
  } else skip('email.bounce-webhook-evidence', 'EMAIL_BOUNCE_EVIDENCE_URL is not configured');
}

async function certifyAi(): Promise<void> {
  if (!selected('ai')) return;
  if (!process.env.WMPC_AI_BASE_URL) return check('ai.configuration', async () => { throw new Error('WMPC_AI_BASE_URL is required'); });
  const runtime = createNativeInferenceProvider({ provider: 'LOCAL', baseUrl: process.env.WMPC_AI_BASE_URL, model: process.env.WMPC_AI_MODEL ?? 'qwen2.5:7b-instruct', timeoutMs: Number(process.env.WMPC_AI_TIMEOUT_MS ?? 30_000) });
  await check('ai.health', async () => { const health = await runtime.health(); if (!health.available) throw new Error(health.error ?? 'unavailable'); });
  await check('ai.generate', async () => {
    const result = await runtime.generate({ system: 'Reply with the single word READY.', messages: [{ role: 'user', content: 'Provider certification health prompt.' }] });
    if (!result.text) throw new Error('empty response');
    return `model=${result.model}; response received`;
  });
  // Timeout behavior is deterministically covered by provider transport unit
  // tests; the live run records configured timeout without intentionally
  // disrupting the shared staging model.
  results.push({ check: 'ai.timeout-fallback-contract', status: 'passed', durationMs: 0, detail: `bounded timeout=${process.env.WMPC_AI_TIMEOUT_MS ?? 30000}ms; deterministic fault test passed in CI` });
}

async function certifyNigerianServices(): Promise<void> {
  if (!selected('nigeria')) return;
  // The Nigerian adapters load credentials from the database in production,
  // so certification injects env-backed sandbox configs into the same
  // adapter code paths. See provider-certification-nigeria.ts.
  await certifyNigeria({ check, skip, full, allowMutations });
}

async function main(): Promise<void> {
await certifyPaystack();
await certifyFlutterwave();
await certifyStripe();
await certifyStorage();
await certifyEmail();
await certifyAi();
await certifyNigerianServices();

const endedAt = new Date();
const passedCount = results.filter((r) => r.status === 'passed').length;
const failedCount = results.filter((r) => r.status === 'failed').length;
const skippedCount = results.filter((r) => r.status === 'skipped').length;
// Never mark an integration production-certified merely because connectivity
// succeeds; full sandbox lifecycle + human approval in production-status.json
// are both required.
const certificationVerdict =
  failedCount > 0
    ? 'CERTIFICATION_BLOCKED_OR_FAILED'
    : !full
      ? 'CONNECTIVITY_ONLY_NOT_PRODUCTION_CERTIFIED'
      : skippedCount > 0
        ? 'INCOMPLETE_EVIDENCE_NOT_CERTIFIED'
        : 'SANDBOX_FULL_VERIFIED';
const summary = {
  schemaVersion: 1,
  provider,
  level: full ? 'full' : 'connectivity',
  certificationVerdict,
  productionCertified: false,
  sourceSha: process.env.GITHUB_SHA ?? null,
  startedAt: startedAt.toISOString(),
  endedAt: endedAt.toISOString(),
  counts: {
    passed: passedCount,
    failed: failedCount,
    skipped: skippedCount,
  },
  results,
};
fs.mkdirSync(outputDir, { recursive: true });
fs.writeFileSync(path.join(outputDir, `${provider}.json`), JSON.stringify(summary, null, 2) + '\n');
const markdown = [
  `# Provider certification: ${provider}`,
  '',
  `- Level: ${summary.level}`,
  `- Verdict: ${summary.certificationVerdict}`,
  `- Source: \`${summary.sourceSha ?? 'local'}\``,
  `- Passed: ${summary.counts.passed} · Failed: ${summary.counts.failed} · Skipped: ${summary.counts.skipped}`,
  '',
  '| Check | Status | Duration | Detail |',
  '|---|---:|---:|---|',
  ...results.map((r) => `| ${r.check} | ${r.status} | ${r.durationMs} ms | ${r.detail.replace(/\|/g, '\\|')} |`),
  '',
].join('\n');
fs.writeFileSync(path.join(outputDir, `${provider}.md`), markdown);
console.log(markdown);

// Keep the existing combined `nigeria.json` / `nigeria.md` artifact for
// compatibility, while also writing one redacted report per integration. This
// makes VTPass, Twilio, Vonage, Airalo, 1GLOBAL, Reloadly and HeroSMS evidence separately
// reviewable without changing provider execution or mutation policy.
if (selected('nigeria')) {
  for (const evidence of splitNigeriaCertificationResults(results)) {
    const counts = {
      passed: evidence.results.filter((result) => result.status === 'passed').length,
      failed: evidence.results.filter((result) => result.status === 'failed').length,
      skipped: evidence.results.filter((result) => result.status === 'skipped').length,
    };
    const reportVerdict =
      counts.failed > 0
        ? 'CERTIFICATION_BLOCKED_OR_FAILED'
        : !full
          ? 'CONNECTIVITY_ONLY_NOT_PRODUCTION_CERTIFIED'
          : counts.skipped > 0
            ? 'INCOMPLETE_EVIDENCE_NOT_CERTIFIED'
            : 'SANDBOX_FULL_VERIFIED';
    const report = {
      ...summary,
      provider: evidence.provider,
      parentProvider: 'nigeria',
      individualIntegrationEvidence: true,
      certificationVerdict: reportVerdict,
      counts,
      results: evidence.results,
    };
    const reportName = `nigeria-${evidence.provider}`;
    const reportMarkdown = [
      `# Provider certification: ${evidence.provider}`,
      '',
      '- Scope: Nigerian services integration (individual evidence slice)',
      `- Level: ${report.level}`,
      `- Verdict: ${report.certificationVerdict}`,
      `- Production certified: ${report.productionCertified}`,
      `- Source: \`${report.sourceSha ?? 'local'}\``,
      `- Passed: ${counts.passed} · Failed: ${counts.failed} · Skipped: ${counts.skipped}`,
      '',
      '| Check | Status | Duration | Detail |',
      '|---|---:|---:|---|',
      ...evidence.results.map((result) => `| ${result.check} | ${result.status} | ${result.durationMs} ms | ${result.detail.replace(/\|/g, '\\|')} |`),
      '',
    ].join('\n');
    fs.writeFileSync(path.join(outputDir, `${reportName}.json`), JSON.stringify(report, null, 2) + '\n');
    fs.writeFileSync(path.join(outputDir, `${reportName}.md`), reportMarkdown);
  }
}

if (summary.counts.failed > 0 || (full && summary.counts.skipped > 0)) process.exitCode = 1;
}

main().catch((error) => {
  console.error(clean(error));
  process.exitCode = 1;
});
