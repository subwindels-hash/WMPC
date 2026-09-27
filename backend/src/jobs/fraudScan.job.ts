import * as fraudService from '../services/fraud.service.js';
import { withTenantContext, getServiceContext } from '../config/database.js';
import { redactError } from '../utils/redact.js';

/**
 * Fraud Scan Job
 * Runs periodically to scan for suspicious patterns across the platform.
 *
 * FORCE-RLS phase 5a (2026-08-12): this job is platform-level code with NO
 * request ALS context, and every sweep below enumerates rows across ALL
 * tenants. Discovery reads run under a platform context (platformRole
 * 'SUPER_ADMIN' GUC) so they stay correct after per-domain FORCE flips — a
 * NULL-tenant GUC would hide every tenant-stamped row. The scan performs NO
 * direct writes (alerts are created by the self-wrapped fraud service, which
 * is called OUTSIDE any scan-side transaction — never one giant scan tx).
 */
export async function runFraudScanJob() {
  console.log('[FraudScanJob] Running...');

  let scanned = 0;
  let alertsCreated = 0;

  try {
    // 1. Check for accounts with multiple device fingerprints (potential multi-account)
    const multiDeviceUsers = await withTenantContext(
      getServiceContext('job.fraudScan', { platformRole: 'SUPER_ADMIN' }),
      async (dbtx) =>
        dbtx.deviceFingerprint.groupBy({
          by: ['user_id'],
          having: { user_id: { _count: { gt: 3 } } },
          orderBy: { user_id: 'desc' },
          take: 100,
        }),
    );

    for (const entry of multiDeviceUsers) {
      scanned++;
      const result = await fraudService.evaluateAndAlert({
        userId: entry.user_id,
      });
      if (result.alert) alertsCreated++;
    }

    // 2. Check for recently created accounts with high-value orders
    const recentUsers = await withTenantContext(
      getServiceContext('job.fraudScan', { platformRole: 'SUPER_ADMIN' }),
      async (dbtx) =>
        dbtx.user.findMany({
          where: {
            created_at: { gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) },
            account_status: 'ACTIVE',
          },
          take: 200,
          select: { id: true },
        }),
    );

    for (const user of recentUsers) {
      const recentOrders = await withTenantContext(
        getServiceContext('job.fraudScan', { platformRole: 'SUPER_ADMIN' }),
        async (dbtx) =>
          dbtx.order.findMany({
            where: {
              customer_id: user.id,
              created_at: { gte: new Date(Date.now() - 24 * 60 * 60 * 1000) },
            },
          }),
      );

      if (recentOrders.length > 5) {
        scanned++;
        const result = await fraudService.evaluateAndAlert({
          userId: user.id,
          amount: Number(recentOrders.reduce((sum: number, o: any) => sum + Number(o.total_amount), 0)),
        });
        if (result.alert) alertsCreated++;
      }
    }

    // 3. Check for wallets with rapid balance changes
    const recentTxns = await withTenantContext(
      getServiceContext('job.fraudScan', { platformRole: 'SUPER_ADMIN' }),
      async (dbtx) =>
        dbtx.walletLedger.findMany({
          where: {
            created_at: { gte: new Date(Date.now() - 60 * 60 * 1000) },
            category: 'DEPOSIT',
          },
          take: 500,
        }),
    );

    // Group by wallet
    const walletTxnCounts = new Map<number, number>();
    for (const txn of recentTxns) {
      walletTxnCounts.set(txn.wallet_id, (walletTxnCounts.get(txn.wallet_id) || 0) + 1);
    }

    for (const [walletId, count] of walletTxnCounts) {
      if (count > 5) {
        const wallet = await withTenantContext(
          getServiceContext('job.fraudScan', { platformRole: 'SUPER_ADMIN' }),
          async (dbtx) => dbtx.wallet.findUnique({ where: { id: walletId } }),
        );
        if (wallet) {
          scanned++;
          const result = await fraudService.evaluateAndAlert({ userId: wallet.user_id });
          if (result.alert) alertsCreated++;
        }
      }
    }
  } catch (err) {
    console.error('[FraudScanJob] Error:', redactError(err));
  }

  // 4. Deep Batch 2 — gift-card abuse detection (Step 10)
  let giftCardAlerts = 0;
  try {
    const gift = await fraudService.scanGiftCardAbuse(1);
    giftCardAlerts = gift.alertsCreated;
  } catch (err) {
    console.error('[FraudScanJob] Gift-card abuse scan failed:', (err as Error).message);
  }

  // 5. Deep Batch 2 — fake vendor detection (Step 10)
  let fakeVendorAlerts = 0;
  try {
    const fake = await fraudService.scanFakeVendors(7);
    fakeVendorAlerts = fake.alertsCreated;
  } catch (err) {
    console.error('[FraudScanJob] Fake-vendor scan failed:', (err as Error).message);
  }

  const totalAlerts = alertsCreated + giftCardAlerts + fakeVendorAlerts;
  console.log(`[FraudScanJob] Done. Scanned: ${scanned}, Alerts created: ${totalAlerts} (signals: ${alertsCreated}, gift-cards: ${giftCardAlerts}, vendors: ${fakeVendorAlerts})`);
  return { scanned, alertsCreated: totalAlerts, giftCardAlerts, fakeVendorAlerts };
}

// ---- Scheduler registration (Deep Batch 2 — the job was dead code before) ----

let running = false;
let timer: NodeJS.Timeout | null = null;

export function startFraudScanWorker(intervalMs = 6 * 60 * 60 * 1000): void {
  if (timer) return;
  console.log(`[FraudScanJob] Scheduler started (every ${Math.round(intervalMs / 3600000)}h)`);
  timer = setInterval(async () => {
    if (running) return;
    running = true;
    try {
      await runFraudScanJob();
    } catch (err) {
      console.error('[FraudScanJob] Tick failed:', (err as Error).message);
    } finally {
      running = false;
    }
  }, intervalMs);
  timer.unref();
}
