import { releaseEscrow } from '../services/escrow.service.js';
import { withTenantContext, getServiceContext } from '../config/database.js';

// ------------------------------------------------------------------
// FORCE-RLS phase 5a (2026-08-12): this job is platform-level code with
// NO request ALS context, and it sweeps across ALL tenants.
//  • Discovery reads run under a platform context (platformRole
//    'SUPER_ADMIN' GUC) so they keep working after per-domain FORCE flips
//    (a NULL-tenant GUC would hide every tenant-stamped row).
//  • Per-row writes run under that row's OWN tenant GUC so WITH CHECK
//    passes and created rows (events, audit) are tenant-attributed.
//  • The loop is intentionally NOT one big transaction — each escrow is
//    its own short tx (giant-tx regression is pinned by tests).
// ------------------------------------------------------------------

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

  // Cross-tenant discovery read under the platform context (see header).
  const readyToRelease = await withTenantContext(
    getServiceContext('job.escrowRelease', { platformRole: 'SUPER_ADMIN' }),
    async (dbtx) =>
      dbtx.escrowLedger.findMany({
        where: {
          status: 'HELD',
          auto_release_at: { lte: now },
        },
        include: { order: true },
      }),
  );

  // Session 38 — one payout rail, not two.
  //
  // While the automatic vendor payout engine is enabled it OWNS the money
  // movement for every order that has an engine settlement: it releases the
  // vendor's NET from the escrow hold at payout time (and retains the WMPC
  // commission/tax share), instead of this job releasing the GROSS to the
  // vendor wallet. Skipping those escrows here is what prevents the vendor
  // being paid twice (once into the wallet by this job, once to their bank by
  // the payout engine). Orders without an engine settlement — history, or a
  // disabled engine — keep the original behaviour exactly.
  let engineOwnedOrders = new Set<number>();
  try {
    const { loadVendorPayoutPolicy } = await import('../services/payoutPolicy.service.js');
    const policy = await loadVendorPayoutPolicy();
    if (policy.enabled && policy.mode !== 'OFF' && readyToRelease.length) {
      const settlements = await withTenantContext(
        getServiceContext('job.escrowRelease', { platformRole: 'SUPER_ADMIN' }),
        (dbtx) =>
          dbtx.vendorSettlement.findMany({
            where: { order_id: { in: readyToRelease.map((e) => e.order_id) }, settlement_key: { not: null } },
            select: { order_id: true },
          }),
      );
      engineOwnedOrders = new Set(settlements.map((s) => s.order_id).filter((id): id is number => id != null));
    }
  } catch (err) {
    // Fail conservatively: if we cannot tell, do NOT release — the payout
    // engine (or a later run of this job) will handle it.
    console.error('[EscrowReleaseJob] payout-engine ownership check failed:', (err as Error).message);
  }

  let released = 0;
  let blocked = 0;
  let refundTriggers = 0;
  let deferredToPayoutEngine = 0;

  for (const escrow of readyToRelease) {
    if (engineOwnedOrders.has(escrow.order_id)) {
      deferredToPayoutEngine++;
      continue;
    }
    try {
      if (escrow.order.status === 'DELIVERED' || escrow.order.status === 'COMPLETED') {
        // Release + auto-complete under this escrow's OWN tenant GUC.
        // releaseEscrow's internal withTenantContext reuses this tx and the
        // ALS context, so its withTenantId stamps attribute to this tenant.
        await withTenantContext(
          getServiceContext('job.escrowRelease', { tenantId: escrow.tenant_id ?? null }),
          async (dbtx) => {
            const prisma = dbtx;
            await releaseEscrow(escrow.id, 0, 'Auto-released after delivery confirmation period');
            // Auto-release completes the order lifecycle when still on DELIVERED
            if (escrow.order.status === 'DELIVERED') {
              await prisma.order
                .update({
                  where: { id: escrow.order_id },
                  data: {
                    status: 'COMPLETED',
                    status_history: {
                      create: {
                        status: 'COMPLETED',
                        changed_by: 0,
                        // Nested create must carry the row's tenant for WITH CHECK.
                        tenant_id: escrow.tenant_id ?? null,
                        note: 'Auto-completed on escrow release',
                      },
                    },
                  },
                })
                .catch(() => null); // order may already be COMPLETED concurrently
            }
          },
        );
        released++;
      } else {
        // Failed-delivery refund trigger: freeze + event + audit in ONE
        // short transaction under the escrow's tenant GUC (admin reviews).
        const frozen = await withTenantContext(
          getServiceContext('job.escrowRelease', { tenantId: escrow.tenant_id ?? null }),
          async (dbtx) => {
            const prisma = dbtx;
            const guard = await prisma.escrowLedger.updateMany({
              where: { id: escrow.id, status: 'HELD' },
              data: { status: 'FROZEN', frozen_by: 0, frozen_at: now },
            });
            if (guard.count === 0) return false; // raced by a concurrent handler
            await prisma.escrowEvent.create({
              data: {
                escrow_id: escrow.id,
                event_type: 'refund_trigger',
                performed_by: 0,
                // Created row must satisfy WITH CHECK under FORCE RLS.
                tenant_id: escrow.tenant_id ?? null,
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
            return true;
          },
        );
        if (!frozen) continue;
        refundTriggers++;
      }
    } catch (err) {
      // Stranded-funds visibility (was silent before Deep Batch 2)
      blocked++;
      console.error(`[EscrowReleaseJob] Error processing escrow ${escrow.id}:`, (err as Error).message);
      await withTenantContext(
        getServiceContext('job.escrowRelease', { tenantId: escrow.tenant_id ?? null }),
        async (dbtx) => {
          const prisma = dbtx;
          await prisma.escrowEvent.create({
            data: {
              escrow_id: escrow.id,
              event_type: 'release_blocked',
              performed_by: 0,
              tenant_id: escrow.tenant_id ?? null,
              note: `Auto-release blocked: ${(err as Error).message}`,
            },
          });
        },
      ).catch(() => null);
    }
  }

  console.log(`[EscrowReleaseJob] Done. Released: ${released}, Refund triggers: ${refundTriggers}, Blocked: ${blocked}, Deferred to payout engine: ${deferredToPayoutEngine}, Checked: ${readyToRelease.length}`);
  return { released, refundTriggers, blocked, deferredToPayoutEngine, checked: readyToRelease.length };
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
