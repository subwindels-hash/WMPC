#!/usr/bin/env node
/** Real integration evidence against an explicitly disposable migrated PG17 + Redis. */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import pg from 'pg';
import Redis from 'ioredis';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
if (process.argv.includes('--help')) {
  console.log('Set DATABASE_URL, REDIS_URL and WMPC_AI_EVIDENCE_DISPOSABLE=true, then run npm run ai:verify:integration. Uses migrated PostgreSQL 17+ and disposable Redis; creates fixture tenants and retains audit events. Never run against production.');
  process.exit(0);
}
if (process.env.WMPC_AI_EVIDENCE_DISPOSABLE !== 'true' || !process.env.DATABASE_URL || !process.env.REDIS_URL) {
  console.error('Refusing integration writes: explicit DATABASE_URL, REDIS_URL and WMPC_AI_EVIDENCE_DISPOSABLE=true are required. Never use production services.');
  process.exit(1);
}
if (process.env.DEPLOYMENT_ENVIRONMENT === 'production' || process.env.NODE_ENV === 'production') {
  console.error('Refusing integration writes in a production environment.');
  process.exit(1);
}
const output = path.resolve(root, '../operations/evidence/ai-ecosystem');
fs.mkdirSync(output, { recursive: true });
const sourceSha256 = Object.fromEntries([
  'src/services/aiAgentAutonomy.service.ts', 'src/services/aiWorkforce.service.ts',
  'src/queue/aiWorkforce.worker.ts', 'src/queue/queue.ts', 'src/config/env.ts',
  'src/jobs/aiAgentAutonomy.job.ts', 'scripts/verify-ai-ecosystem.mjs',
  'prisma/migrations/20261121000000_ai_agent_ecosystem/migration.sql',
  'tests/aiAgentEcosystem.db.test.ts', 'tests/aiAgentScheduler.redis.test.ts',
].map(file => [file, createHash('sha256').update(fs.readFileSync(path.join(root, file))).digest('hex')]));
const report = {
  scope: 'disposable integration environment, not hosted staging certification', revision: '',
  workingTreeDirty: Boolean(spawnSync('git', ['status', '--porcelain'], { cwd: root, encoding: 'utf8' }).stdout?.trim()),
  sourceSha256, postgres: '', redis: '', checks: [], passed: false,
};
report.revision = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).stdout?.trim() ?? '';
const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
const redis = new Redis(process.env.REDIS_URL, { lazyConnect: true, retryStrategy: () => null, maxRetriesPerRequest: 1 });
redis.on('error', () => {});
try {
  await client.connect();
  const { rows } = await client.query('SHOW server_version');
  report.postgres = rows[0].server_version;
  if (Number.parseInt(report.postgres, 10) < 17) throw new Error('PostgreSQL 17+ is required');
  await redis.connect();
  report.redis = (await redis.info('server')).match(/redis_version:([^\r\n]+)/)?.[1] ?? 'unknown';
  const baseEnv = {
    ...process.env, NODE_ENV: 'test', WMPC_RUN_AI_EVIDENCE: '1', WMPC_QUEUE_NAMESPACE: 'test',
    AI_AUTONOMY_AUTO_GOALS: 'false', AI_AUTONOMY_SWEEP_MINUTES: '0', AI_WORKFORCE_EMERGENCY_HALT: 'false',
    AI_GOAL_RETENTION_DAYS: '365', AI_MESSAGE_RETENTION_DAYS: '180', AI_FINDING_RETENTION_DAYS: '180',
  };
  for (const check of [
    { name: 'postgres-goal-rls-retention', async: 'false', files: ['tests/aiAgentEcosystem.db.test.ts'] },
    { name: 'redis-scheduler-worker-isolation', async: 'true', files: ['tests/aiAgentScheduler.redis.test.ts', 'tests/queueIsolation.test.ts'] },
  ]) {
    const result = spawnSync(process.execPath, ['node_modules/vitest/vitest.mjs', 'run', ...check.files], {
      cwd: root, env: { ...baseEnv, AI_WORKFORCE_ASYNC: check.async }, encoding: 'utf8', timeout: 120000,
    });
    const log = `${result.stdout ?? ''}\n${result.stderr ?? ''}`;
    fs.writeFileSync(path.join(output, `${check.name}.log`), log);
    const passed = result.status === 0 && !result.error;
    report.checks.push({ name: check.name, passed, exitCode: result.status, signal: result.signal });
    console.log(`${passed ? 'PASS' : 'FAIL'} ${check.name}`);
    if (!passed) throw new Error(`${check.name} failed; inspect the evidence log`);
  }
  report.passed = true;
} catch (error) {
  // Avoid logging connection-string-bearing driver errors or environment secrets.
  console.error('Integration verification failed; inspect the disposable services and evidence logs.');
  process.exitCode = 1;
} finally {
  await client.end().catch(() => {});
  await redis.quit().catch(() => redis.disconnect());
  fs.writeFileSync(path.join(output, 'summary.json'), `${JSON.stringify(report, null, 2)}\n`);
  console.log(`Evidence: ${path.relative(root, output)}/summary.json`);
}
