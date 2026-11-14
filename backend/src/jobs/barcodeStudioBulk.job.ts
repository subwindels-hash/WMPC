// ============================================================
// WMPC — Barcode & Label Studio bulk-generation worker.
//
// Durable by construction: PostgreSQL is the queue. Jobs ≤ the
// inline limit are already processed inside the request; larger
// CSV jobs stay QUEUED here until this worker claims them with a
// conditional status flip (two replicas can never run the same
// job twice). Redis is not required for correctness.
//
// Enabled unless WMPC_BARCODE_BULK_WORKER_ENABLED=false — bulk
// generation is not money movement, so it runs by default like
// the other non-financial sweeps.
// ============================================================

import { claimQueuedBulkJobs, processBulkJob } from '../services/labelStudio.service.js';

let running = false;
let timer: NodeJS.Timeout | null = null;

export interface BulkWorkerSummary {
  claimed: number;
  completed: number;
  failed: number;
  errors: string[];
}

let lastSummary: BulkWorkerSummary | null = null;

export function lastBarcodeBulkRun(): BulkWorkerSummary | null {
  return lastSummary;
}

export function barcodeBulkWorkerEnabled(): boolean {
  return process.env.WMPC_BARCODE_BULK_WORKER_ENABLED !== 'false';
}

/** One pass. Safe to call concurrently: every claim is conditional. */
export async function runBarcodeBulkJob(): Promise<BulkWorkerSummary> {
  const summary: BulkWorkerSummary = { claimed: 0, completed: 0, failed: 0, errors: [] };
  if (running || !barcodeBulkWorkerEnabled()) return summary;
  running = true;
  try {
    const ids = await claimQueuedBulkJobs(3);
    summary.claimed = ids.length;
    for (const id of ids) {
      try {
        await processBulkJob(id); // no requesterId → worker path, record context
        summary.completed += 1;
      } catch (error) {
        summary.failed += 1;
        summary.errors.push(`job ${id}: ${(error as Error).message}`);
      }
    }
  } catch (error) {
    summary.errors.push(String((error as Error).message));
  } finally {
    running = false;
  }
  lastSummary = summary;
  if (summary.claimed || summary.errors.length) {
    console.log(`[BarcodeBulkJob] claimed=${summary.claimed} completed=${summary.completed} failed=${summary.failed}`);
  }
  return summary;
}

export function startBarcodeBulkWorker(intervalMs?: number): void {
  if (timer || !barcodeBulkWorkerEnabled()) return;
  const configured = Number(process.env.WMPC_BARCODE_BULK_WORKER_INTERVAL_MS ?? 0);
  const period = Math.max(5_000, intervalMs ?? (configured || 15_000));
  timer = setInterval(() => {
    void runBarcodeBulkJob();
  }, period);
  timer.unref?.();
  console.log(`[BarcodeBulkWorker] started (interval ${period}ms)`);
}

export function stopBarcodeBulkWorker(): void {
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
}
