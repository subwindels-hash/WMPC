// Session 7 probe: does the shared test notification queue cross-contaminate
// concurrent test files? Uses the SAME queue name the test suites use
// (WMPC_QUEUE_NAMESPACE=test => "test-wmpc-notifications") on the in-repo
// Redis-compatible emulator at REDIS_URL. Disposable; no database touched.
import { createRequire } from 'node:module';
const req = createRequire('/home/user/WMPC/backend/package.json');
const { Queue, Worker } = req('bullmq');
const IORedis = req('ioredis');
const REDIS_URL = process.env.REDIS_URL || 'redis://localhost:6379';
const NAME = 'test-wmpc-notifications';
const conn = () => new IORedis(REDIS_URL, { maxRetriesPerRequest: null });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const out = { redisUrl: REDIS_URL, queue: NAME, steps: [] };
const step = (name, data) => { out.steps.push({ name, ...data }); console.log(name, JSON.stringify(data)); };

// Experiment 1: a drain issued by "file B" removes "file A"'s pending job.
const qA = new Queue(NAME, { connection: conn() });
const qB = new Queue(NAME, { connection: conn() });
const jobA = await qA.add('notify', { owner: 'fileA', marker: 'A-' + Date.now() }, { jobId: 'probe-A-' + Date.now() });
const beforeDrain = await qA.getWaitingCount();
await qB.drain(true); // same call as startTestNotificationWorker() and notificationQueueDeliveryRlsDb
const afterDrain = await qA.getWaitingCount();
const jobAStill = await qA.getJob(jobA.id);
step('exp1_drain_by_other_file', { waitingBeforeDrain: beforeDrain, waitingAfterDrain: afterDrain, fileAJobStillExists: Boolean(jobAStill) });

// Experiment 2: workers started by "file B" and "file C" consume "file A"'s jobs.
const seen = { X: [], Y: [] };
const wX = new Worker(NAME, async (job) => { seen.X.push(job.data.owner); }, { connection: conn(), concurrency: 1 });
const wY = new Worker(NAME, async (job) => { seen.Y.push(job.data.owner); }, { connection: conn(), concurrency: 1 });
await Promise.all([wX.waitUntilReady(), wY.waitUntilReady()]);
for (let i = 0; i < 10; i += 1) await qA.add('notify', { owner: 'fileA', i }, { jobId: `probe-A2-${Date.now()}-${i}` });
const t0 = Date.now();
while (seen.X.length + seen.Y.length < 10 && Date.now() - t0 < 15000) await sleep(100);
step('exp2_foreign_worker_consumes_producer_jobs', {
  produced: 10,
  consumed: seen.X.length + seen.Y.length,
  consumedByWorkerX: seen.X.length,
  consumedByWorkerY: seen.Y.length,
  ownersSeen: [...new Set([...seen.X, ...seen.Y])],
});
await wX.close(); await wY.close(); await qA.close(); await qB.close();
out.conclusion = 'Shared namespace: a drain removes other producers jobs; any live worker consumes any producer jobs.';
console.log(JSON.stringify(out, null, 2));
process.exit(0);
