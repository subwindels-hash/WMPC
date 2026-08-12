import { PrismaClient } from '@prisma/client';
import { withTenantId } from '../config/database.js';

const prisma = new PrismaClient();

// Session 8 — Auto-delete out-of-stock products (Step 91). Super-admin
// controlled duration: read from platform_settings; sweep deactivates
// OUT_OF_STOCK products older than the threshold.

const SETTING_KEY = 'auto_delete_out_of_stock_days';

/**
 * Cutoff instant for the out-of-stock sweep: products not updated within the
 * last `days` days are deactivated. Pure (unit-tested).
 */
export function sweepCutoff(now: Date, days: number): Date {
  const safe = Number.isFinite(days) && days > 0 ? days : 0;
  return new Date(now.getTime() - safe * 24 * 60 * 60 * 1000);
}

export async function getSweepDays(): Promise<number> {
  const setting = await prisma.platformSetting.findUnique({ where: { key: SETTING_KEY } });
  const days = Number((setting?.value as { days?: number } | undefined)?.days);
  return Number.isFinite(days) && days > 0 ? days : 0; // 0 = disabled
}

export async function setSweepDays(adminId: number, days: number) {
  return prisma.platformSetting.upsert({
    where: { key: SETTING_KEY },
    update: { value: { days }, category: 'operations', updated_by: adminId },
    create: { key: SETTING_KEY, value: { days }, category: 'operations', updated_by: adminId },
  });
}

/** Sweep: mark (deactivate) out-of-stock products whose updated_at is older than the threshold. Returns count. */
export async function sweepOutOfStock(now = new Date()) {
  const days = await getSweepDays();
  if (days <= 0) return { enabled: false, deactivated: 0 };
  const cutoff = sweepCutoff(now, days);
  const result = await prisma.product.updateMany({
    where: { status: 'OUT_OF_STOCK', updated_at: { lt: cutoff } },
    data: { status: 'INACTIVE' },
  });
  return { enabled: true, deactivated: result.count };
}
