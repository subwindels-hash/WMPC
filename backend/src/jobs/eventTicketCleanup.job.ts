import { runEventTicketCleanupJob } from '../services/eventTicketCleanup.service.js';
import { redactError } from '../utils/redact.js';

const DEFAULT_INTERVAL_MS = 15 * 60 * 1000;
let timer: NodeJS.Timeout | null = null;
let running = false;

async function tick(): Promise<void> {
  if (running) return;
  running = true;
  try {
    const summary = await runEventTicketCleanupJob();
    const activity = summary.schedulesCreated + summary.schedulesUpdated + summary.claimed
      + summary.schedulingErrors + summary.failed;
    if (activity > 0) {
      console.log(
        `[EventTicketCleanup] schedules=${summary.schedulesCreated}/${summary.schedulesUpdated} `
        + `claimed=${summary.claimed} completed=${summary.completed} deferred=${summary.deferred} `
        + `rescheduled=${summary.rescheduled} failed=${summary.failed} scheduleErrors=${summary.schedulingErrors}`,
      );
    }
  } catch (error) {
    // The next interval retries. Individual jobs also carry persistent error,
    // attempt and next_retry_at fields for administrator visibility.
    console.error(`[EventTicketCleanup] sweep failed: ${redactError(error)}`);
  } finally {
    running = false;
  }
}

/** Starts immediately, then sweeps continuously; no administrator trigger. */
export function startEventTicketCleanupWorker(intervalMs = DEFAULT_INTERVAL_MS): void {
  if (timer) return;
  void tick();
  timer = setInterval(() => void tick(), intervalMs);
  timer.unref();
  console.log(`[EventTicketCleanup] durable scheduler started (every ${Math.round(intervalMs / 1000)}s)`);
}

export function stopEventTicketCleanupWorker(): void {
  if (timer) clearInterval(timer);
  timer = null;
}
