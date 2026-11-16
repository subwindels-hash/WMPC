// ---- Vitest global setup ----
// Provides a valid environment for modules that read env config at import
// time (config/env.ts validates on first access). No real DB/Redis needed
// for the unit tests in this suite.

import crypto from 'node:crypto';
import path from 'node:path';

let setupCounter = 0;

function resolveVitestFilepath(): string | undefined {
  const worker = (globalThis as { __vitest_worker__?: { filepath?: string } }).__vitest_worker__;
  if (worker?.filepath) return worker.filepath;
  return undefined;
}

function buildIsolatedTestQueueNamespace(filepath: string | undefined): string {
  setupCounter += 1;
  const seed = `${filepath ?? 'vitest'}:${process.pid}:${setupCounter}`;
  const hash = crypto.createHash('sha256').update(seed).digest('hex').slice(0, 8);
  const pidPart = process.pid.toString(36).replace(/[^a-z0-9]/g, '').slice(-4);
  return `test${hash}${pidPart}`.slice(0, 16);
}

const currentFilepath = resolveVitestFilepath();
const isQueueIsolationContractTest =
  typeof currentFilepath === 'string' && path.basename(currentFilepath) === 'queueIsolation.test.ts';

const isolatedNs = buildIsolatedTestQueueNamespace(currentFilepath);

if (isQueueIsolationContractTest) {
  process.env.WMPC_QUEUE_NAMESPACE = 'test';
} else if (!process.env.WMPC_QUEUE_NAMESPACE || process.env.WMPC_QUEUE_NAMESPACE === 'test') {
  // Give each test file its own BullMQ queue namespace (`test<hash><pid>`) so
  // concurrent DB suites using startTestNotificationWorker() or drain(true)
  // never steal or purge each other's notification jobs in Redis.
  process.env.WMPC_QUEUE_NAMESPACE = isolatedNs;
}

if (!process.env.WMPC_PAYOUT_POLICY_SETTING_NAME) {
  process.env.WMPC_PAYOUT_POLICY_SETTING_NAME = `vendor_payout_policy_${isolatedNs}`;
}

process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = process.env.DATABASE_URL || 'postgresql://wmpc:wmpc_dev@localhost:5432/wmpc_test';
process.env.REDIS_URL = process.env.REDIS_URL || 'redis://localhost:6379';
process.env.JWT_ACCESS_SECRET = process.env.JWT_ACCESS_SECRET || 'test-access-secret-0123456789abcdef';
process.env.JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || 'test-refresh-secret-0123456789abcdef';
process.env.JWT_ACCESS_EXPIRY = '15m';
process.env.JWT_REFRESH_EXPIRY = '7d';
process.env.FRONTEND_URL = 'http://localhost:3000';
process.env.APP_PORT = '5000';
process.env.SMTP_HOST = 'localhost';
process.env.SMTP_PORT = '1025';
process.env.EMAIL_FROM = 'noreply@windels.com';
process.env.FILE_STORAGE_DIR = './uploads-test';
