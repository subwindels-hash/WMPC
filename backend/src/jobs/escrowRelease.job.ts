import { PrismaClient } from '@prisma/client';
import { releaseEscrow } from '../services/escrow.service.js';
import { recordAdminAudit } from '../services/adminAudit.service.js';

const prisma = new PrismaClient();

/**
 * Escrow Lifecycle Job (Session 2, Steps 6–7 — Deep Batch 2)
 * Runs every `intervalMs` (default 10 min):
 *  • ESCROW RELEASE SCHEDULER — delivered/completed orders past
 *    auto_release_at are released via the hardened, atomic
 *    `releaseEscrow` service (single source of truth for releases).
 *  • FAILED-DELIVERY REFUND TRIGGER — escrows past auto_release_at whose
 *    orders were never delivered are frozen for admin refund review
 *    (conservative: no auto-refund of gateway payments; the Session 8
 *    refund surface executes after human review).
 */
export async function runEscrowReleaseJob() {
  console.log('[EscrowReleaseJob] Running...');

  const now = new Date();

  const readyToRelease = await prisma.escrowLedger.findMany({
    where: {
      status: 'HELD',
      auto_release_at: { lte: now },
    },
    include: { order: true },
  });

  let released = 0;
  let blocked = 0;
  let refundTriggers = 0;

  for (const escrow of readyToRelease) {
    try {
      if (escrow.order.status === 'DELIVERED' || escrow.order.status === 'COMPLETED') {
        await releaseEscrow(escrow.id, 0, 'Auto-released after delivery confirmation period');
        // Auto-release completes the order lifecycle when still on DELIVERED
        if (escrow.order.status === 'DELIVERED') {
          await prisma.order.update({
            where: { id: escrow.order_id },
            data: {
              status: 'COMPLETED',
              status_history: {
                create: { status: 'COMPLETED', changed_by: 0, note: 'Auto-completed on escrow release' },
              },
            },
          }).catch(() => null); // order may already be COMPLETED concurrently
        }
        released++;
      } else {
        // Failed-delivery refund trigger: freeze + event + audit (admin reviews)
        const guard = await prisma.escrowLedger.updateMany({
          where: { id: escrow.id, status: 'HELD' },
          data: { status: 'FROZEN', frozen_by: 0, frozen_at: now },
        });
        if (guard.count === 0) continue; // raced by a concurrent handler
        await prisma.escrowEvent.create({
          data: {
            escrow_id: escrow.id,
            event_type: 'refund_trigger',
            performed_by: 0,
            note: `Failed-delivery refund trigger: order #${escrow.order.order_number} is ${escrow.order.status} past auto-release — frozen for admin refund review`,
          },
        });
        await prisma.auditLog.create({
          data: {
            // Explicit tenant stamp: cron jobs have no request ALS context,
            // so attribute from the escrow ledger row itself.
            tenant_id: escrow.tenant_id ?? null,
            user_id: 0,
            action_type: 'escrow_failed_delivery_trigger',
            entity_type: 'escrow',
            entity_id: escrow.id,
            metadata: { orderId: escrow.order_id, orderStatus: escrow.order.status, orderNumber: escrow.order.order_number },
          },
        });
        refundTriggers++;
      }
    } catch (err) {
      // Stranded-funds visibility (was silent before Deep Batch 2)
      blocked++;
      console.error(`[EscrowReleaseJob] Error processing escrow ${escrow.id}:`, (err as Error).message);
      await prisma.escrowEvent
        .create({
          data: {
            escrow_id: escrow.id,
            event_type: 'release_blocked',
            performed_by: 0,
            note: `Auto-release blocked: ${(err as Error).message}`,
          },
        })
        .catch(() => null);
    }
  }

  console.log(`[EscrowReleaseJob] Done. Released: ${released}, Refund triggers: ${refundTriggers}, Blocked: ${blocked}, Checked: ${readyToRelease.length}`);
  return { released, refundTriggers, blocked, checked: readyToRelease.length };
}

// ---- Scheduler registration (Deep Batch 2 — the job was dead code before) ----

let running = false;
let timer: NodeJS.Timeout | null = null;

export function startEscrowReleaseWorker(intervalMs = 10 * 60 * 1000): void {
  if (timer) return; // already scheduled
  console.log(`[EscrowReleaseJob] Scheduler started (every ${Math.round(intervalMs / 60000)} min)`);
  timer = setInterval(async () => {
    if (running) return; // overlap guard
    running = true;
    try {
      await runEscrowReleaseJob();
    } catch (err) {
      console.error('[EscrowReleaseJob] Tick failed:', (err as Error).message);
    } finally {
      running = false;
    }
  }, intervalMs);
  timer.unref();
}
