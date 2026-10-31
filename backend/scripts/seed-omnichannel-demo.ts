/**
 * Omnichannel POS demo seed — local development / preview data ONLY.
 *
 * Builds a full demo supermarket through the SAME service the Super Admin
 * API calls (seedDemoSupermarket): a store, two branches with independent
 * stock, two terminals, cashiers, eight barcoded products, a supplier and
 * purchase order, a stock transfer, and one SIMULATED POS sale. Every row
 * is stamped is_demo=true with a demo_batch_id so Super Admin (or this
 * script) can delete the whole dataset without touching genuine records.
 *
 * Payments are simulated — no gateway, no payout, no charge.
 *
 * Usage:
 *   npm run db:seed:omnichannel                      # seeds against vendor@windels.test (or the first VENDOR)
 *   npx tsx --env-file=.env.local scripts/seed-omnichannel-demo.ts --vendor-id 7
 *   npx tsx --env-file=.env.local scripts/seed-omnichannel-demo.ts --force   # seed another batch even if one exists
 *   npx tsx --env-file=.env.local scripts/seed-omnichannel-demo.ts --purge --batch demo-2026-10-31-ab12cd34
 *   npx tsx --env-file=.env.local scripts/seed-omnichannel-demo.ts --purge --all
 *
 * Prerequisites: database migrated (npm run db:local:migrate) and demo
 * accounts seeded (npm run db:seed:demo) if you rely on the default vendor.
 */
import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../src/config/prismaAdapter.js';
import { seedDemoSupermarket, purgeDemoData, listDemoBatches } from '../src/services/retail/retailDemo.service.js';

const prisma = new PrismaClient(prismaClientOptions());

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}
const has = (name: string): boolean => process.argv.includes(`--${name}`);

async function resolveVendorId(): Promise<number> {
  const explicit = arg('vendor-id');
  if (explicit) return Number(explicit);

  const email = arg('vendor-email') ?? 'vendor@windels.test';
  const byEmail = await prisma.user.findFirst({
    where: { email, role: { is: { name: 'VENDOR' } } },
    select: { id: true },
  });
  if (byEmail) return byEmail.id;

  const anyVendor = await prisma.user.findFirst({
    where: { role: { is: { name: 'VENDOR' } } },
    orderBy: { id: 'asc' },
    select: { id: true, email: true },
  });
  if (!anyVendor) {
    throw new Error(
      `No VENDOR account found (looked for ${email}). Seed demo accounts first: npm run db:seed:demo`,
    );
  }
  console.warn(`⚠ ${email} not found — using first vendor: ${anyVendor.email} (#${anyVendor.id})`);
  return anyVendor.id;
}

async function main() {
  if (has('purge')) {
    const batch = arg('batch');
    if (has('all')) {
      const result = await purgeDemoData({ all: true });
      console.log('🗑 Purged ALL demo data:', result);
      return;
    }
    if (!batch) throw new Error('--purge requires --batch <demo_batch_id> or --all');
    const result = await purgeDemoData({ demoBatchId: batch });
    console.log(`🗑 Purged demo batch ${batch}:`, result);
    return;
  }

  const vendorId = await resolveVendorId();

  if (!has('force')) {
    const existing = await prisma.retailStore.findFirst({
      where: { vendor_id: vendorId, is_demo: true },
      select: { id: true, name: true, demo_batch_id: true },
    });
    if (existing) {
      const batches = await listDemoBatches().catch(() => []);
      console.log('Demo supermarket already present — skipping (use --force to seed another batch).');
      console.log(`  store: ${existing.name} (#${existing.id}) batch: ${existing.demo_batch_id}`);
      if (batches.length) console.log('  all demo batches:', batches);
      console.log('  purge: npx tsx --env-file=.env.local scripts/seed-omnichannel-demo.ts --purge --batch <id>');
      return;
    }
  }

  const summary = await seedDemoSupermarket(vendorId);
  console.log('✅ Omnichannel POS demo seeded.');
  console.log(`  demo batch : ${summary.demoBatchId}`);
  console.log(`  store      : ${summary.store.name} (#${summary.store.id})`);
  console.log(`  branches   : ${summary.branches.map((b) => `${b.name} (#${b.id})`).join(', ')}`);
  console.log(`  terminals  : ${summary.terminals.map((t) => `${t.name} [${t.code}]`).join(', ')}`);
  console.log(`  cashiers   : ${summary.cashiers.map((c) => `${c.email} (${c.name})`).join(', ')}`);
  console.log(`  products   : ${summary.products.length} barcoded demo SKUs`);
  console.log(`  supplier   : ${summary.supplier.name} · PO ${summary.purchaseOrder.po_number}`);
  console.log(`  transfer   : ${summary.transfer.transfer_number}`);
  if (summary.simulatedTransaction) {
    console.log(`  POS sale   : ${summary.simulatedTransaction.number} — ₦${summary.simulatedTransaction.total} (SIMULATED payment)`);
  }
  console.log(`  ${summary.note}`);
  console.log(`  purge all  : npx tsx --env-file=.env.local scripts/seed-omnichannel-demo.ts --purge --batch ${summary.demoBatchId}`);
}

main()
  .catch((e) => {
    console.error('❌ seed failed:', e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
