import dotenv from 'dotenv';
dotenv.config();

import http from 'node:http';
import { env, validateEnv } from './config/env.js';
import './services/financialEventConsumers.js';
import {
  closeQueueConnection,
  getQueueOperationsSnapshot,
  getRedisConnection,
  getWorkerRuntimeStatus,
  startWorkers,
} from './queue/queue.js';
import { initAiInference } from './services/aiInference.service.js';
import { redactError } from './utils/redact.js';

validateEnv();
if (env.PROCESS_ROLE !== 'worker' && env.PROCESS_ROLE !== 'all') {
  throw new Error(`worker entrypoint requires PROCESS_ROLE=worker or all, received ${env.PROCESS_ROLE}`);
}

let shuttingDown = false;
let startupComplete = false;

function deadline<T>(promise: Promise<T>, timeoutMs = 3000): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((_, reject) => setTimeout(() => reject(new Error('health check timeout')), timeoutMs)),
  ]);
}

async function readiness() {
  if (!startupComplete || shuttingDown) {
    return { ok: false, startupComplete, shuttingDown, runtime: getWorkerRuntimeStatus() };
  }
  const startedAt = Date.now();
  try {
    const pong = await deadline(getRedisConnection().ping());
    return { ok: pong === 'PONG', redisLatencyMs: Date.now() - startedAt, runtime: getWorkerRuntimeStatus() };
  } catch (error) {
    return { ok: false, redisLatencyMs: Date.now() - startedAt, error: (error as Error).message, runtime: getWorkerRuntimeStatus() };
  }
}

const healthServer = http.createServer(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.url === '/live') {
    res.writeHead(shuttingDown ? 503 : 200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ ok: !shuttingDown, shuttingDown }));
  }
  if (req.url === '/ready') {
    const status = await readiness();
    res.writeHead(status.ok ? 200 : 503, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify(status));
  }
  if (req.url === '/metrics') {
    try {
      const snapshot = await deadline(getQueueOperationsSnapshot());
      const lines = [
        '# HELP wmpc_worker_up Worker process readiness.',
        '# TYPE wmpc_worker_up gauge',
        `wmpc_worker_up ${startupComplete && !shuttingDown ? 1 : 0}`,
      ];
      for (const [queue, value] of Object.entries(snapshot)) {
        for (const [state, count] of Object.entries(value.counts)) {
          lines.push(`wmpc_queue_jobs{queue="${queue}",state="${state}"} ${count}`);
        }
        lines.push(`wmpc_queue_oldest_waiting_age_ms{queue="${queue}"} ${value.oldestWaitingAgeMs}`);
      }
      res.writeHead(200, { 'Content-Type': 'text/plain; version=0.0.4; charset=utf-8' });
      return res.end(`${lines.join('\n')}\n`);
    } catch (error) {
      res.writeHead(503, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ ok: false, error: (error as Error).message }));
    }
  }
  res.writeHead(404, { 'Content-Type': 'application/json' });
  return res.end(JSON.stringify({ ok: false, error: 'not_found' }));
});

async function shutdown(signal: string): Promise<void> {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`[worker] ${signal} received; draining workers and closing queues`);
  const { stopGoogleAdsWorker } = await import('./services/googleAds/googleAds.worker.js');
  stopGoogleAdsWorker();
  await new Promise<void>((resolve) => healthServer.close(() => resolve()));
  await closeQueueConnection();
  process.exit(0);
}

async function main(): Promise<void> {
  await startWorkers();
  const { startGoogleAdsWorker } = await import('./services/googleAds/googleAds.worker.js');
  startGoogleAdsWorker();
  startupComplete = true;
  initAiInference();
  healthServer.listen(env.WORKER_HEALTH_PORT, '0.0.0.0', () => {
    console.log(`WMPC workers started [${env.NODE_ENV}], health=:${env.WORKER_HEALTH_PORT}`);
  });
}

process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('unhandledRejection', (error) => {
  console.error('[worker] unhandled rejection', redactError(error));
  void shutdown('unhandledRejection');
});

main().catch((error) => {
  console.error('[worker] startup failed', redactError(error));
  process.exit(1);
});
