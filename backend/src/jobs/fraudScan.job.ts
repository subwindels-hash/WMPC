import { PrismaClient } from '@prisma/client';
import * as fraudService from '../services/fraud.service.js';

const prisma = new PrismaClient();

/**
 * Fraud Scan Job
 * Runs periodically to scan for suspicious patterns across the platform.
 */
export async function runFraudScanJob() {
  console.log('[FraudScanJob] Running...');

  let scanned = 0;
  let alertsCreated = 0;

  try {
    // 1. Check for accounts with multiple device fingerprints (potential multi-account)
    const multiDeviceUsers = await prisma.deviceFingerprint.groupBy({
      by: ['user_id'],
      having: { user_id: { _count: { gt: 3 } } },
      orderBy: { user_id: 'desc' },
      take: 100,
    });

    for (const entry of multiDeviceUsers) {
      scanned++;
      const result = await fraudService.evaluateAndAlert({
        userId: entry.user_id,
      });
      if (result.alert) alertsCreated++;
    }

    // 2. Check for recently created accounts with high-value orders
    const recentUsers = await prisma.user.findMany({
      where: {
        created_at: { gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) },
        account_status: 'ACTIVE',
      },
      take: 200,
      select: { id: true },
    });

    for (const user of recentUsers) {
      const recentOrders = await prisma.order.findMany({
        where: {
          customer_id: user.id,
          created_at: { gte: new Date(Date.now() - 24 * 60 * 60 * 1000) },
        },
      });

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
    const recentTxns = await prisma.walletLedger.findMany({
      where: {
        created_at: { gte: new Date(Date.now() - 60 * 60 * 1000) },
        category: 'DEPOSIT',
      },
      take: 500,
    });

    // Group by wallet
    const walletTxnCounts = new Map<number, number>();
    for (const txn of recentTxns) {
      walletTxnCounts.set(txn.wallet_id, (walletTxnCounts.get(txn.wallet_id) || 0) + 1);
    }

    for (const [walletId, count] of walletTxnCounts) {
      if (count > 5) {
        const wallet = await prisma.wallet.findUnique({ where: { id: walletId } });
        if (wallet) {
          scanned++;
          const result = await fraudService.evaluateAndAlert({ userId: wallet.user_id });
          if (result.alert) alertsCreated++;
        }
      }
    }
  } catch (err) {
    console.error('[FraudScanJob] Error:', err);
  }

  console.log(`[FraudScanJob] Done. Scanned: ${scanned}, Alerts created: ${alertsCreated}`);
  return { scanned, alertsCreated };
}
