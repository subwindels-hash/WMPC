import { runSmsWorkerPass } from '../services/sms/smsWorker.service.js';

let timer: NodeJS.Timeout | null = null;
let initialTimer: NodeJS.Timeout | null = null;
let running = false;

/** Opt-in. PostgreSQL, rather than an ephemeral job, owns each message state. */
export function startSmsDispatchWorker(): void {
  if (timer || process.env.WMPC_SMS_WORKER_ENABLED !== 'true') return;
  const tick = async () => {
    if (running) return;
    running = true;
    try {
      const summary = await runSmsWorkerPass();
      if (summary.submitted || summary.unknown || summary.stale) {
        console.info(`[sms-worker] submitted=${summary.submitted} polled=${summary.polled} unknown=${summary.unknown} stale=${summary.stale}`);
      }
    } catch {
      // Never log provider response bodies, message content, phone numbers or secrets.
      console.error('[sms-worker] pass failed; inspect SMS operational alerts');
    } finally { running = false; }
  };
  const configured = Number(process.env.WMPC_SMS_WORKER_INTERVAL_MS ?? 30000);
  const period = Number.isFinite(configured) ? Math.max(30000, configured) : 30000;
  timer = setInterval(() => void tick(), period);
  timer.unref();
  initialTimer = setTimeout(() => { initialTimer = null; void tick(); }, 10000);
  initialTimer.unref();
}

export function stopSmsDispatchWorker(): void {
  if (timer) clearInterval(timer);
  if (initialTimer) clearTimeout(initialTimer);
  timer = null;
  initialTimer = null;
}
