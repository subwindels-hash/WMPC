// ============================================================
// WMPC demo supermarket seed + purge. Everything created here is
// stamped is_demo=true with a demo_batch_id so Super Admin can
// delete the entire demo dataset without touching real records.
// Payments are SIMULATED only — no gateway, no payout, no charge.
// ============================================================

import { randomBytes } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext } from '../../config/database.js';
import { createError } from '../../middleware/errorHandler.js';
import { hashPassword } from '../../utils/hash.js';
import { creditBranchStock } from './retailInventory.service.js';
import { retailServiceContext } from './retailInventory.service.js';
import { resolveRetailUserTenant, ensureCashierRole } from './retailStores.service.js';

const prisma = new PrismaClient(prismaClientOptions());

export function newDemoBatchId(): string {
  return `demo-${new Date().toISOString().slice(0, 10)}-${randomBytes(4).toString('hex')}`;
}

const DEMO_PRODUCTS = [
  { name: 'Coca-Cola 50cl (Pack of 12)', sku: 'WMPC-SKU-COKE-50', barcode: '5449000000996', price: 4500, cost: 3600, stock: 100 },
  { name: 'Indomie Instant Noodles Chicken', sku: 'WMPC-SKU-INDOMIE-CH', barcode: '0611120001057', price: 150, cost: 110, stock: 240 },
  { name: 'Peak Milk Sachet 500g', sku: 'WMPC-SKU-PEAK-500', barcode: '6034000100012', price: 850, cost: 690, stock: 80 },
  { name: 'Golden Penny Semovita 1kg', sku: 'WMPC-SKU-GP-SEMO-1K', barcode: '6034005010016', price: 1200, cost: 980, stock: 60 },
  { name: 'Milo Refill 900g', sku: 'WMPC-SKU-MILO-900', barcode: '7613030190521', price: 4200, cost: 3500, stock: 40 },
  { name: 'Kings Vegetable Oil 1L', sku: 'WMPC-SKU-KINGS-OIL-1L', barcode: '6033000100011', price: 2100, cost: 1750, stock: 50 },
  { name: 'Dettol Antiseptic 750ml', sku: 'WMPC-SKU-DETROL-750', barcode: '6001106110016', price: 3100, cost: 2550, stock: 35 },
  { name: 'Bigi Tamarind Juice 33cl', sku: 'WMPC-SKU-BIGI-TAM', barcode: '6034005010115', price: 250, cost: 180, stock: 120 },
];

export async function seedDemoSupermarket(vendorId: number) {
  // Background/CLI runs have no ambient request context, so resolve the
  // vendor's tenant up front and pin the seed to it: rows are stamped with
  // that tenant_id (withTenantId) and read back under it in FORCE-RLS.
  // In a request path the ambient context still wins (overrides only apply
  // when no ambient context exists), so the Super Admin API path is unchanged.
  const vendorTenantId = await resolveRetailUserTenant(vendorId);
  // NOTE: keep the ambient wrapper call on one line — the tenant adoption
  // census (tests/tenantIsolationTenantContextAdoption.test.ts) counts that
  // single-line form and treats multi-line wraps as a missing wrapper.
  return withTenantContext(getServiceContext('retail.demo', { tenantId: vendorTenantId, platformRole: 'SUPER_ADMIN' }),
    async (dbtxRaw) => {
    const dbtx = dbtxRaw as unknown as PrismaClient;
    const vendor = await dbtx.user.findUnique({ where: { id: vendorId }, include: { role: true } });
    if (!vendor) throw createError(404, 'VENDOR_NOT_FOUND', 'Vendor user not found');
    if (vendor.role.name !== 'VENDOR') throw createError(403, 'NOT_VENDOR', 'Demo seed runs against a VENDOR account');

    const batch = newDemoBatchId();
    const suffix = randomBytes(3).toString('hex').toUpperCase();

    // Store + two branches (independent stock) + one stockroom.
    const store = await dbtx.retailStore.create({
      data: withTenantId({
        vendor_id: vendorId,
        name: 'WMPC Demo Supermarket',
        code: `DEMO-${suffix}`,
        country: 'NG',
        state: 'FCT',
        city: 'Abuja',
        address: '1 Demo Plaza, Central Business District',
        contact_email: vendor.email,
        status: 'ACTIVE',
        is_demo: true,
        demo_batch_id: batch,
        operating_hours: { mon_sat: '08:00-20:00', sun: '12:00-18:00' } as never,
        created_by: vendorId,
      }),
    });
    const abuja = await dbtx.retailBranch.create({
      data: withTenantId({
        store_id: store.id,
        name: 'Abuja Branch',
        code: `ABV-${suffix}`,
        state: 'FCT',
        city: 'Abuja',
        address: '1 Demo Plaza, CBD',
        online_fulfilment: true,
        is_demo: true,
        demo_batch_id: batch,
        created_by: vendorId,
      }),
    });
    const lagos = await dbtx.retailBranch.create({
      data: withTenantId({
        store_id: store.id,
        name: 'Lagos Branch',
        code: `LOS-${suffix}`,
        state: 'Lagos',
        city: 'Lagos',
        address: '22 Demo Street, Ikeja',
        online_fulfilment: true,
        is_demo: true,
        demo_batch_id: batch,
        created_by: vendorId,
      }),
    });

    // Products (reuse the CENTRAL catalogue — no per-channel copies).
    const products = [];
    for (const [productIndex, p] of DEMO_PRODUCTS.entries()) {
      const uniqueBarcode = `${p.barcode.slice(0, -1)}${(Number(p.barcode.slice(-1)) + productIndex) % 10}`;
      const slug = `demo-${p.sku.toLowerCase()}-${suffix.toLowerCase()}`;
      const product = await dbtx.product.create({
        data: withTenantId({
          vendor_id: vendorId,
          name: p.name,
          slug,
          description: `Demo product — ${p.name}. Simulated commerce only.`,
          price: p.price,
          cost_price: p.cost,
          sku: `${p.sku}-${suffix}`,
          status: 'ACTIVE',
          product_type: 'PHYSICAL',
          stock: 0,
          images: [] as never,
          tax_class: 'STANDARD',
        }),
      });
      await dbtx.productBarcode.create({
        data: withTenantId({ product_id: product.id, code: uniqueBarcode, format: 'EAN_13', is_primary: true, label: 'Demo retail EAN' }),
      });
      // Split stock across branches so branch independence is visible.
      const abujaQty = Math.ceil(p.stock * 0.6);
      const lagosQty = p.stock - abujaQty;
      await creditBranchStock(dbtx, {
        branchId: abuja.id,
        productId: product.id,
        quantity: abujaQty,
        movementType: 'INITIAL_STOCK',
        referenceType: 'demo_seed',
        actorUserId: vendorId,
        reason: `Demo seed batch ${batch}`,
        syncAggregate: false,
        isDemo: true,
        demoBatchId: batch,
      });
      await creditBranchStock(dbtx, {
        branchId: lagos.id,
        productId: product.id,
        quantity: lagosQty,
        movementType: 'INITIAL_STOCK',
        referenceType: 'demo_seed',
        actorUserId: vendorId,
        reason: `Demo seed batch ${batch}`,
        syncAggregate: false,
        isDemo: true,
        demoBatchId: batch,
      });
      await dbtx.locationInventory.updateMany({
        where: { product_id: product.id },
        data: { cost_price: p.cost },
      });
      products.push({ ...product, demoBarcode: uniqueBarcode });
    }
    // Aggregate products.stock = Σ available after seeding.
    const { syncAggregateStock } = await import('./retailInventory.service.js');
    await syncAggregateStock(dbtx, products.map((p) => p.id));

    // Terminals.
    const t1 = await dbtx.posTerminal.create({
      data: withTenantId({
        store_id: store.id,
        branch_id: abuja.id,
        name: 'Checkout Lane 1',
        code: `POS-${suffix}-A1`,
        status: 'ACTIVE',
        enable_offline: true,
        is_demo: true,
        demo_batch_id: batch,
        registered_by: vendorId,
      }),
    });
    const t2 = await dbtx.posTerminal.create({
      data: withTenantId({
        store_id: store.id,
        branch_id: lagos.id,
        name: 'Checkout Lane 2',
        code: `POS-${suffix}-L1`,
        status: 'ACTIVE',
        enable_offline: true,
        is_demo: true,
        demo_batch_id: batch,
        registered_by: vendorId,
      }),
    });

    // Cashiers (platform CASHIER accounts). The CASHIER role row is created
    // on demand (same helper the vendor create-cashier path uses) — a fresh
    // reference database has only the five classic roles.
    const cashierRoleId = await ensureCashierRole(dbtx);
    const cashiers = [];
    {
      for (const c of [
        { first: 'Ada', last: 'Obi', email: `ada.cashier.${suffix.toLowerCase()}@demo.wmpc.test`, branch: abuja.id, level: 'CASHIER' as const },
        { first: 'Musa', last: 'Bello', email: `musa.cashier.${suffix.toLowerCase()}@demo.wmpc.test`, branch: lagos.id, level: 'SUPERVISOR' as const },
      ]) {
        const user = await dbtx.user.create({
          data: withTenantId({
            email: c.email,
            password_hash: await hashPassword('DemoPos!2026'),
            first_name: c.first,
            last_name: c.last,
            role_id: cashierRoleId,
            account_status: 'ACTIVE',
            email_verified: true,
            is_demo: true,
            tenant_id: vendor.tenant_id ?? vendorId,
          }),
        });
        const profile = await dbtx.cashierProfile.create({
          data: withTenantId({
            user_id: user.id,
            store_id: store.id,
            branch_id: c.branch,
            terminal_id: c.branch === abuja.id ? t1.id : t2.id,
            name: `${c.first} ${c.last}`,
            code: `CSH-${suffix}-${c.first.slice(0, 2).toUpperCase()}`,
            permission_level: c.level,
            status: 'ACTIVE',
            created_by: vendorId,
          }),
        });
        cashiers.push({ user, profile });
      }
    }

    // Supplier + an APPROVED demo PO (not received — receiving is a live action).
    const supplier = await dbtx.retailSupplier.create({
      data: withTenantId({
        vendor_id: vendorId,
        name: 'Demo FMCG Distributor Ltd',
        code: `DSUP-${suffix}`,
        contact_name: 'Sales Desk',
        contact_email: 'sales@demo-supplier.test',
        contact_phone: '+234-800-000-0000',
        status: 'ACTIVE',
        is_demo: true,
        demo_batch_id: batch,
        created_by: vendorId,
      }),
    });
    const demoProduct = products[0];
    const po = await dbtx.retailPurchaseOrder.create({
      data: withTenantId({
        po_number: `PO-DEMO-${suffix}`,
        vendor_id: vendorId,
        supplier_id: supplier.id,
        branch_id: abuja.id,
        status: 'APPROVED',
        subtotal: demoProduct ? Number(demoProduct.cost_price ?? 0) * 24 : 0,
        total: demoProduct ? Number(demoProduct.cost_price ?? 0) * 24 : 0,
        notes: 'Demo restock PO — receive to credit branch stock',
        is_demo: true,
        demo_batch_id: batch,
        created_by: vendorId,
        items: {
          create: demoProduct
            ? [
                withTenantId({
                  product_id: demoProduct.id,
                  product_name: demoProduct.name,
                  quantity_ordered: 24,
                  unit_cost: Number(demoProduct.cost_price ?? 0),
                  total: Number(demoProduct.cost_price ?? 0) * 24,
                }),
              ]
            : [],
        },
      }),
      include: { items: true },
    });

    // A demo stock transfer PENDING between branches.
    const transfer = await dbtx.stockTransfer.create({
      data: withTenantId({
        transfer_number: `TRF-DEMO-${suffix}`,
        vendor_id: vendorId,
        from_branch_id: abuja.id,
        to_branch_id: lagos.id,
        status: 'PENDING',
        initiated_by: vendorId,
        notes: 'Demo inter-branch transfer',
        is_demo: true,
        demo_batch_id: batch,
        items: {
          create: products.slice(1, 3).map((p) =>
            withTenantId({ product_id: p.id, product_name: p.name, quantity: 5 }),
          ),
        },
      }),
      include: { items: true },
    });

    // One demo POS sale (simulated payments only — compute totals first).
    let transaction = null;
    if (cashiers.length > 0 && products.length >= 2) {
      const cashier = cashiers[0];
      const { posCheckout } = await import('./retailPos.service.js');
      const { computePosTotals } = await import('./retailTypes.js');
      const t = computePosTotals([
        { unitPrice: Number(products[0].sale_price ?? products[0].price), quantity: 2, taxRatePct: 7.5 },
        { unitPrice: Number(products[1].sale_price ?? products[1].price), quantity: 5, taxRatePct: 7.5 },
      ]);
      const result = await posCheckout({
        cashierUserId: cashier.user.id,
        terminalId: t1.id,
        clientTxnId: `demo-${batch}-sale-1`,
        lines: [
          { barcode: products[0].demoBarcode, quantity: 2 },
          { productId: products[1].id, quantity: 5 },
        ],
        payments: [{ method: 'CASH', amount: Math.ceil(t.total) }],
      });
      transaction = result.transaction;
      await dbtx.posTransaction.update({
        where: { id: transaction.id },
        data: { is_demo: true, demo_batch_id: batch },
      });
    }

    return {
      demoBatchId: batch,
      store,
      branches: [abuja, lagos],
      terminals: [t1, t2],
      products: products.map((p) => ({ id: p.id, name: p.name, sku: p.sku, barcode: p.demoBarcode })),
      supplier,
      purchaseOrder: po,
      transfer,
      cashiers: cashiers.map((c) => ({ userId: c.user.id, email: c.user.email, name: c.profile.name })),
      simulatedTransaction: transaction ? { id: transaction.id, number: transaction.transaction_number, total: transaction.total } : null,
      note: 'All demo rows are stamped is_demo=true. Payments are simulated — no gateway was called.',
    };
  });
}

/**
 * Delete an entire demo batch (or ALL demo data) without touching genuine
 * marketplace records. Order matters for FK constraints.
 */
export async function purgeDemoData(input: { demoBatchId?: string; all?: boolean }) {
  return withTenantContext(retailServiceContext(), async (dbtxRaw) => {
    const dbtx = dbtxRaw as unknown as PrismaClient;
    if (!input.demoBatchId && !input.all) {
      throw createError(400, 'BATCH_REQUIRED', 'Provide demoBatchId or all=true');
    }
    const batchFilter = input.all ? {} : { demo_batch_id: input.demoBatchId! };
    const demoOnly = { is_demo: true, ...batchFilter };

    // Derive the batch's demo product candidates BEFORE any deletions: the
    // product purge is scoped by this batch's inventory movements, so
    // querying after the movement deleteMany would find nothing (and leave
    // demo products behind forever).
    const batchMovements = await dbtx.locationInventoryMovement.findMany({
      where: { is_demo: true, ...(input.all ? {} : { demo_batch_id: input.demoBatchId! }) },
      select: { product_id: true },
      distinct: ['product_id'],
    });
    const candidateIds = [...new Set(batchMovements.map((m) => m.product_id))];

    const counts = {
      posTransactions: await dbtx.posTransaction.deleteMany({ where: demoOnly }),
      retailRefunds: await dbtx.retailRefund.deleteMany({ where: demoOnly }),
      retailReturns: await dbtx.retailReturn.deleteMany({ where: demoOnly }),
      transfers: await dbtx.stockTransfer.deleteMany({ where: demoOnly }),
      purchaseOrders: await dbtx.retailPurchaseOrder.deleteMany({ where: demoOnly }),
      suppliers: await dbtx.retailSupplier.deleteMany({ where: demoOnly }),
      movements: await dbtx.locationInventoryMovement.deleteMany({ where: demoOnly }),
      inventory: await dbtx.locationInventory.deleteMany({ where: { branch: { is_demo: true, ...(input.all ? {} : { demo_batch_id: input.demoBatchId! }) } } }),
      terminals: await dbtx.posTerminal.deleteMany({ where: demoOnly }),
      cashiers: await dbtx.cashierProfile.deleteMany({ where: { store: { is_demo: true, ...(input.all ? {} : { demo_batch_id: input.demoBatchId! }) } } }),
      shifts: await dbtx.posShift.deleteMany({ where: { branch: { is_demo: true, ...(input.all ? {} : { demo_batch_id: input.demoBatchId! }) } } }),
      branches: await dbtx.retailBranch.deleteMany({ where: demoOnly }),
      stores: await dbtx.retailStore.deleteMany({ where: demoOnly }),
    };
    // Demo products: scoped by the batch's inventory movements (products
    // carry a demo slug prefix; candidateIds were captured before deletion).
    const products = candidateIds.length
      ? await dbtx.product.findMany({
          where: { id: { in: candidateIds }, slug: { startsWith: 'demo-' } },
          select: { id: true },
        })
      : [];
    let deletedProducts = 0;
    for (const p of products) {
      const movementsLeft = await dbtx.locationInventoryMovement.count({ where: { product_id: p.id } });
      const posItemsLeft = await dbtx.posTransactionItem.count({ where: { product_id: p.id } });
      const orderItemsLeft = await dbtx.orderItem.count({ where: { product_id: p.id } });
      if (movementsLeft + posItemsLeft + orderItemsLeft > 0) continue; // referenced by non-demo data
      await dbtx.productBarcode.deleteMany({ where: { product_id: p.id } }).catch(() => undefined);
      await dbtx.product.delete({ where: { id: p.id } }).catch(() => undefined);
      deletedProducts += 1;
    }
    return {
      deleted: {
        posTransactions: counts.posTransactions.count,
        returns: counts.retailReturns.count,
        refunds: counts.retailRefunds.count,
        transfers: counts.transfers.count,
        purchaseOrders: counts.purchaseOrders.count,
        suppliers: counts.suppliers.count,
        movements: counts.movements.count,
        inventoryBalances: counts.inventory.count,
        terminals: counts.terminals.count,
        cashiers: counts.cashiers.count,
        shifts: counts.shifts.count,
        branches: counts.branches.count,
        stores: counts.stores.count,
        products: deletedProducts,
      },
    };
  });
}

export async function listDemoBatches() {
  return withTenantContext(retailServiceContext(), async (dbtxRaw) => {
    const dbtx = dbtxRaw as unknown as PrismaClient;
    const stores = await dbtx.retailStore.groupBy({ by: ['demo_batch_id'], where: { is_demo: true, demo_batch_id: { not: null } }, _count: true });
    return stores.map((s) => ({ demoBatchId: s.demo_batch_id, stores: s._count }));
  });
}
