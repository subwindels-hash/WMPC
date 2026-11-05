import { describe, it, expect } from 'vitest';
import {
  describeDb,
  itDb,
  beforeAllDb,
  afterAllDb,
  tenantPrisma,
  TEST_TENANT_CONTEXT,
  uniq,
} from './dbGate.js';
import { withTenantContext, runWithTenantContext, type RequestContext } from '../src/config/database.js';
import * as pos from '../src/services/retail/retailPos.service.js';
import * as inventory from '../src/services/retail/retailInventory.service.js';
import * as suppliers from '../src/services/retail/retailSuppliers.service.js';
import * as transfers from '../src/services/retail/retailTransfers.service.js';
import { createOrder, updateOrderStatus } from '../src/services/order.service.js';
import { computePosTotals, cashierCan } from '../src/services/retail/retailTypes.js';
import { ensureCashierRole } from '../src/services/retail/retailStores.service.js';

/**
 * Omnichannel POS — the 12 real integration scenarios, executed against a
 * live PostgreSQL database under FORCE RLS (not mocks, not screenshots).
 *
 *   1  physical sale at the POS deducts branch stock + full ledger
 *   2  online sale reserves, then converts on payment (no oversell)
 *   3  simultaneous last-unit race — exactly one winner
 *   4  multi-branch stock: per-location availability + split reservation
 *   5  purchase-order receiving credits stock through the ledger
 *   6  payment failure / cancel releases the reservation
 *   7  offline queue sync is idempotent (no double deduction, ever)
 *   8  refund restocks only when inspected resalable; damaged ≠ available
 *   9  cashier permissions: scoped voids, elevated caps, vendor bypass
 *  10  realtime events are appended transactionally by each flow
 *  11  movement audit history: before/after chain, actor, reason, audit ref
 *  12  reconciliation detects aggregate drift and expires stale holds
 *
 * Fixtures are created through the REAL services (or direct rows under the
 * tenant context) with a per-run unique tag; afterAll removes them.
 */

const tdb = tenantPrisma(TEST_TENANT_CONTEXT);
const tag = uniq();
const short = tag.slice(-8);

// ---------------------------------------------------------------------------
// Fixtures (created in beforeAllDb)
// ---------------------------------------------------------------------------
let VENDOR_USER = 0;
let CUSTOMER_USER = 0;
let C1_USER = 0; // CASHIER level
let C2_USER = 0; // CASHIER level (second till)
let C1_PROFILE = 0;
let STORE = 0;
let BR_A = 0;
let BR_B = 0;
let TERMINAL = 0;
let P_PHYS = 0; // shelf stock @A: 10
let P_ONLINE = 0; // split stock: 5 @A + 5 @B
let P_LAST = 0; // exactly 1 @A — the race unit
let P_FAIL = 0; // 5 @A — payment-failure scenario
// Every POS txn created in this suite, so cleanup can target cash movements
// (PosCashMovement has no modeled relation to the transaction).
const cleanupTxnIds: number[] = [];

const PRICE = 500;

const CUSTOMER_CTX: RequestContext = {
  ...TEST_TENANT_CONTEXT,
  get userId() {
    return CUSTOMER_USER;
  },
  platformRole: 'CUSTOMER' as const,
  tenantRole: 'CUSTOMER' as const,
  serviceIdentity: 'vitest.retail-omnichannel',
};

const ADDRESS = {
  recipientName: 'Retail Test Customer',
  phone: '+2348000000009',
  line1: '7 Test Avenue',
  city: 'Abuja',
  state: 'FCT',
  country: 'NG',
  postcode: '900001',
};

async function stock(productId: number, branchId: number, qty: number) {
  await withTenantContext(TEST_TENANT_CONTEXT, async (tx) => {
    await inventory.creditBranchStock(tx as never, {
      branchId,
      productId,
      quantity: qty,
      movementType: 'INITIAL_STOCK',
      referenceType: 'fixture',
      reason: `Fixture opening stock ${tag}`,
    });
  });
}

async function balance(branchId: number, productId: number) {
  const row = await tdb.locationInventory.findUnique({
    where: { branch_id_product_id: { branch_id: branchId, product_id: productId } },
  });
  return row;
}

describeDb('omnichannel POS — 12 real integration scenarios (FORCE RLS)', () => {
  beforeAllDb(async () => {
    const vendorRole = await tdb.role.findUniqueOrThrow({ where: { name: 'VENDOR' } });
    const customerRole = await tdb.role.findUniqueOrThrow({ where: { name: 'CUSTOMER' } });
    const cashierRoleId = await ensureCashierRole(tdb as never);

    const vendor = await tdb.user.create({
      data: {
        email: `retail-vendor-${tag}@test.local`,
        password_hash: 'x',
        first_name: 'Retail',
        last_name: 'Vendor',
        role_id: vendorRole.id,
        account_status: 'ACTIVE',
        email_verified: true,
        tenant_id: 1,
      },
    });
    VENDOR_USER = vendor.id;

    const customer = await tdb.user.create({
      data: {
        email: `retail-customer-${tag}@test.local`,
        password_hash: 'x',
        first_name: 'Retail',
        last_name: 'Customer',
        role_id: customerRole.id,
        account_status: 'ACTIVE',
        email_verified: true,
        tenant_id: 1,
      },
    });
    CUSTOMER_USER = customer.id;
    await tdb.wallet.create({
      data: { user_id: CUSTOMER_USER, balance: 1_000_000, tenant_id: 1 },
    });

    const c1 = await tdb.user.create({
      data: {
        email: `retail-c1-${tag}@test.local`,
        password_hash: 'x',
        first_name: 'Cashier',
        last_name: 'One',
        role_id: cashierRoleId,
        account_status: 'ACTIVE',
        email_verified: true,
        tenant_id: 1,
      },
    });
    C1_USER = c1.id;
    const c2 = await tdb.user.create({
      data: {
        email: `retail-c2-${tag}@test.local`,
        password_hash: 'x',
        first_name: 'Cashier',
        last_name: 'Two',
        role_id: cashierRoleId,
        account_status: 'ACTIVE',
        email_verified: true,
        tenant_id: 1,
      },
    });
    C2_USER = c2.id;

    const store = await tdb.retailStore.create({
      data: {
        vendor_id: VENDOR_USER,
        name: `Omni Test Store ${short}`,
        code: `OST-${short}`,
        country: 'NG',
        state: 'FCT',
        city: 'Abuja',
        address: '7 Test Avenue',
        status: 'ACTIVE',
        pos_enabled: true,
        tenant_id: 1,
        created_by: VENDOR_USER,
      },
    });
    STORE = store.id;

    const brA = await tdb.retailBranch.create({
      data: {
        store_id: STORE,
        name: 'Branch A',
        code: `OBA-${short}`,
        state: 'FCT',
        city: 'Abuja',
        address: '7 Test Avenue',
        status: 'ACTIVE',
        online_fulfilment: true,
        tenant_id: 1,
        created_by: VENDOR_USER,
      },
    });
    BR_A = brA.id;
    const brB = await tdb.retailBranch.create({
      data: {
        store_id: STORE,
        name: 'Branch B',
        code: `OBB-${short}`,
        state: 'LAG',
        city: 'Lagos',
        address: '9 Test Close',
        status: 'ACTIVE',
        online_fulfilment: true,
        tenant_id: 1,
        created_by: VENDOR_USER,
      },
    });
    BR_B = brB.id;

    const terminal = await tdb.posTerminal.create({
      data: {
        store_id: STORE,
        branch_id: BR_A,
        name: 'Till 1',
        code: `OTL-${short}`,
        status: 'ACTIVE',
        enable_offline: true,
        offline_credit_limit: 50,
        registered_by: VENDOR_USER,
        tenant_id: 1,
      },
    });
    TERMINAL = terminal.id;

    const c1p = await tdb.cashierProfile.create({
      data: {
        user_id: C1_USER,
        store_id: STORE,
        branch_id: BR_A,
        terminal_id: TERMINAL,
        name: 'Cashier One',
        code: `OC1-${short}`,
        permission_level: 'CASHIER',
        status: 'ACTIVE',
        created_by: VENDOR_USER,
        tenant_id: 1,
      },
    });
    C1_PROFILE = c1p.id;
    await tdb.cashierProfile.create({
      data: {
        user_id: C2_USER,
        store_id: STORE,
        branch_id: BR_A,
        terminal_id: TERMINAL,
        name: 'Cashier Two',
        code: `OC2-${short}`,
        permission_level: 'CASHIER',
        status: 'ACTIVE',
        created_by: VENDOR_USER,
        tenant_id: 1,
      },
    });

    const mkProduct = async (name: string) =>
      tdb.product.create({
        data: {
          vendor_id: VENDOR_USER,
          name: `${name} ${short}`,
          slug: `omni-${name.toLowerCase()}-${short}`,
          description: 'Omnichannel integration fixture',
          price: PRICE,
          cost_price: 300,
          sku: `OMNI-${name}-${short}`,
          status: 'ACTIVE',
          product_type: 'PHYSICAL',
          stock: 0,
          images: [] as never,
          tax_class: 'STANDARD',
          tenant_id: 1,
        },
      });

    P_PHYS = (await mkProduct('PHYS')).id;
    P_ONLINE = (await mkProduct('ONLINE')).id;
    P_LAST = (await mkProduct('LAST')).id;
    P_FAIL = (await mkProduct('FAIL')).id;

    await stock(P_PHYS, BR_A, 10);
    await stock(P_ONLINE, BR_A, 5);
    await stock(P_ONLINE, BR_B, 5);
    await stock(P_LAST, BR_A, 1);
    await stock(P_FAIL, BR_A, 5);
  }, 120_000);

  afterAllDb(async () => {
    // Children first; best-effort per table so one FK quirk cannot mask the rest.
    const tryDelete = async (label: string, fn: () => Promise<unknown>) => {
      try {
        await fn();
      } catch (e) {
        console.warn(`[retail-db cleanup] ${label}:`, (e as Error).message);
      }
    };

    await tryDelete('realtime (orders)', () =>
      tdb.realtimeEvent.deleteMany({
        where: { entity_type: 'order', entity_id: { not: null } },
      }),
    );
    await tryDelete('wallet ledger', () =>
      tdb.walletLedger.deleteMany({ where: { wallet: { user_id: CUSTOMER_USER } } }),
    );
    await tryDelete('order status history', () =>
      tdb.orderStatusHistory.deleteMany({ where: { order: { customer_id: CUSTOMER_USER } } }),
    );
    await tryDelete('order items', () =>
      tdb.orderItem.deleteMany({ where: { order: { customer_id: CUSTOMER_USER } } }),
    );
    await tryDelete('shipments', () =>
      tdb.shipment.deleteMany({ where: { order: { customer_id: CUSTOMER_USER } } }),
    );
    // RESTRICT FKs that would otherwise block the orders delete.
    await tryDelete('commission records', () =>
      tdb.commissionRecord.deleteMany({ where: { order: { customer_id: CUSTOMER_USER } } }),
    );
    await tryDelete('escrow ledger', () =>
      tdb.escrowLedger.deleteMany({ where: { order: { customer_id: CUSTOMER_USER } } }),
    );
    await tryDelete('fulfilment groups', () =>
      tdb.fulfilmentGroup.deleteMany({ where: { order: { customer_id: CUSTOMER_USER } } }),
    );
    await tryDelete('refunds (orders)', () =>
      tdb.refund.deleteMany({ where: { order: { customer_id: CUSTOMER_USER } } }),
    );
    await tryDelete('orders', () =>
      tdb.order.deleteMany({ where: { customer_id: CUSTOMER_USER } }),
    );
    await tryDelete('product analytics', () =>
      tdb.productAnalytics.deleteMany({
        where: { product_id: { in: [P_PHYS, P_ONLINE, P_LAST, P_FAIL] } },
      }),
    );
    await tryDelete('stock reservations', () =>
      tdb.stockReservation.deleteMany({
        where: { product_id: { in: [P_PHYS, P_ONLINE, P_LAST, P_FAIL] } },
      }),
    );
    await tryDelete('cash movements', () =>
      tdb.posCashMovement.deleteMany({
        where: { transaction_id: { in: cleanupTxnIds } },
      }),
    );
    await tryDelete('pos payments', () =>
      tdb.posPayment.deleteMany({ where: { transaction: { terminal_id: TERMINAL } } }),
    );
    await tryDelete('pos transaction items', () =>
      tdb.posTransactionItem.deleteMany({ where: { transaction: { terminal_id: TERMINAL } } }),
    );
    await tryDelete('pos transactions', () =>
      tdb.posTransaction.deleteMany({ where: { terminal_id: TERMINAL } }),
    );
    await tryDelete('pos shifts', () => tdb.posShift.deleteMany({ where: { branch_id: BR_A } }));
    await tryDelete('retail refunds', () =>
      tdb.retailRefund.deleteMany({ where: { vendor_id: VENDOR_USER } }),
    );
    await tryDelete('retail return items', () =>
      tdb.retailReturnItem.deleteMany({ where: { return_request: { vendor_id: VENDOR_USER } } }),
    );
    await tryDelete('retail returns', () =>
      tdb.retailReturn.deleteMany({ where: { vendor_id: VENDOR_USER } }),
    );
    await tryDelete('stock transfer items', () =>
      tdb.stockTransferItem.deleteMany({ where: { transfer: { vendor_id: VENDOR_USER } } }),
    );
    await tryDelete('stock transfers', () =>
      tdb.stockTransfer.deleteMany({ where: { vendor_id: VENDOR_USER } }),
    );
    await tryDelete('purchase order items', () =>
      tdb.retailPurchaseOrderItem.deleteMany({ where: { purchase_order: { vendor_id: VENDOR_USER } } }),
    );
    await tryDelete('purchase orders', () =>
      tdb.retailPurchaseOrder.deleteMany({ where: { vendor_id: VENDOR_USER } }),
    );
    await tryDelete('suppliers', () =>
      tdb.retailSupplier.deleteMany({ where: { vendor_id: VENDOR_USER } }),
    );
    await tryDelete('movements', () =>
      tdb.locationInventoryMovement.deleteMany({
        where: { product_id: { in: [P_PHYS, P_ONLINE, P_LAST, P_FAIL] } },
      }),
    );
    await tryDelete('location inventory', () =>
      tdb.locationInventory.deleteMany({
        where: { product_id: { in: [P_PHYS, P_ONLINE, P_LAST, P_FAIL] } },
      }),
    );
    await tryDelete('cashier profiles', () =>
      tdb.cashierProfile.deleteMany({ where: { store_id: STORE } }),
    );
    await tryDelete('hardware integrations', () =>
      tdb.hardwareIntegration.deleteMany({ where: { terminal_id: TERMINAL } }),
    );
    await tryDelete('terminals', () => tdb.posTerminal.deleteMany({ where: { store_id: STORE } }));
    await tryDelete('branches', () => tdb.retailBranch.deleteMany({ where: { store_id: STORE } }));
    await tryDelete('stores', () => tdb.retailStore.deleteMany({ where: { id: STORE } }));
    await tryDelete('barcodes', () =>
      tdb.productBarcode.deleteMany({
        where: { product_id: { in: [P_PHYS, P_ONLINE, P_LAST, P_FAIL] } },
      }),
    );
    await tryDelete('products', () =>
      tdb.product.deleteMany({
        where: { id: { in: [P_PHYS, P_ONLINE, P_LAST, P_FAIL] } },
      }),
    );
    await tryDelete('wallet', () => tdb.wallet.deleteMany({ where: { user_id: CUSTOMER_USER } }));
    await tryDelete('cashier users', () =>
      tdb.user.deleteMany({ where: { id: { in: [C1_USER, C2_USER] } } }),
    );
    await tryDelete('customer user', () => tdb.user.deleteMany({ where: { id: CUSTOMER_USER } }));
    await tryDelete('vendor user', () => tdb.user.deleteMany({ where: { id: VENDOR_USER } }));
  }, 120_000);

  // -------------------------------------------------------------------------
  itDb('test 1 — physical sale: POS checkout deducts branch stock with a full audit ledger', async () => {
    const before = await balance(BR_A, P_PHYS);
    expect(before).not.toBeNull();
    const beforeOnHand = before!.on_hand;
    expect(beforeOnHand).toBe(10);

    const totals = computePosTotals([{ unitPrice: PRICE, quantity: 2, taxRatePct: 7.5 }]);
    const result = await pos.posCheckout({
      cashierUserId: C1_USER,
      terminalId: TERMINAL,
      clientTxnId: `t1-sale-${tag}`,
      lines: [{ productId: P_PHYS, quantity: 2 }],
      payments: [{ method: 'CASH', amount: Math.ceil(totals.total) }],
    });
    cleanupTxnIds.push(result.transaction.id);

    expect(result.transaction.status).toBe('COMPLETED');
    expect(result.transaction.offline).toBe(false);
    expect(Number(result.transaction.total)).toBe(Number(totals.total));

    const after = await balance(BR_A, P_PHYS);
    expect(after!.on_hand).toBe(beforeOnHand - 2);

    // Ledger: exact before/after, actor, reason, audit ref — never a silent overwrite.
    const moves = await tdb.locationInventoryMovement.findMany({
      where: { branch_id: BR_A, product_id: P_PHYS, reference_type: 'pos_transaction', reference_id: result.transaction.id },
      orderBy: { id: 'asc' },
    });
    expect(moves.length).toBeGreaterThanOrEqual(1);
    const sale = moves.find((m) => m.movement_type === 'POS_SALE')!;
    expect(sale).toBeDefined();
    expect(sale.quantity_before).toBe(beforeOnHand);
    expect(sale.quantity_after).toBe(beforeOnHand - 2);
    expect(sale.actor_user_id).toBe(C1_USER);
    expect(sale.reason).toBeTruthy();
    // audit_ref is minted for CORRECTION/ADJUSTMENT rows (see test 11); sales
    // carry actor + reason + reference instead.

    // Aggregate invariant: products.stock equals Σ available across branches.
    const product = await tdb.product.findUniqueOrThrow({ where: { id: P_PHYS } });
    const rows = await tdb.locationInventory.findMany({ where: { product_id: P_PHYS } });
    const sum = rows.reduce((acc, r) => acc + Math.max(0, r.on_hand - r.reserved - r.damaged), 0);
    expect(Number(product.stock)).toBe(sum);
  }, 60_000);

  // -------------------------------------------------------------------------
  itDb('test 2 — online sale: createOrder reserves branch stock, payment converts it', async () => {
    const beforeA = await balance(BR_A, P_ONLINE);
    const beforeB = await balance(BR_B, P_ONLINE);
    expect(beforeA!.on_hand - beforeA!.reserved).toBe(5);
    expect(beforeB!.on_hand - beforeB!.reserved).toBe(5);

    const order = await runWithTenantContext(CUSTOMER_CTX, () =>
      createOrder({
        customerId: CUSTOMER_USER,
        vendorId: VENDOR_USER,
        items: [{ productId: P_ONLINE, productName: 'Online Fixture', quantity: 3, unitPrice: PRICE }],
        paymentMethod: 'WALLET',
        shippingAddress: { ...ADDRESS, serviceLevel: 'STANDARD' },
        idempotencyKey: `omni-order-t2-${tag}`,
      }),
    );

    // Reserved, NOT deducted: cart/checkout must never oversell.
    const reservations = await tdb.stockReservation.findMany({ where: { order_id: order.id } });
    expect(reservations.length).toBeGreaterThanOrEqual(1);
    expect(reservations.every((r) => r.status === 'RESERVED')).toBe(true);
    expect(reservations.reduce((a, r) => a + r.quantity, 0)).toBe(3);

    const midA = await balance(BR_A, P_ONLINE);
    const midB = await balance(BR_B, P_ONLINE);
    expect(midA!.on_hand).toBe(beforeA!.on_hand); // physical stock untouched
    expect(midA!.reserved).toBeGreaterThan(beforeA!.reserved);

    // Payment confirmed → the SAME hook the payment engine calls.
    await withTenantContext(TEST_TENANT_CONTEXT, async (tx) => {
      await inventory.commitForPaidOrder(tx as never, order.id);
    });

    const afterA = await balance(BR_A, P_ONLINE);
    const afterB = await balance(BR_B, P_ONLINE);
    const totalBefore = beforeA!.on_hand + beforeB!.on_hand;
    const totalAfter = afterA!.on_hand + afterB!.on_hand;
    expect(totalAfter).toBe(totalBefore - 3);
    expect(afterA!.reserved).toBe(0);
    expect(afterB!.reserved).toBe(0);

    const committed = await tdb.stockReservation.findMany({ where: { order_id: order.id } });
    expect(committed.every((r) => r.status === 'COMMITTED')).toBe(true);

    const saleMove = await tdb.locationInventoryMovement.findFirst({
      where: { product_id: P_ONLINE, movement_type: 'ONLINE_SALE', reference_type: 'order', reference_id: order.id },
    });
    expect(saleMove).not.toBeNull();
    expect(saleMove!.audit_ref).toBeTruthy();
  }, 60_000);

  // -------------------------------------------------------------------------
  itDb('test 3 — simultaneous last-unit: two competing online checkouts, exactly one wins', async () => {
    const avail = await balance(BR_A, P_LAST);
    expect(avail!.on_hand - avail!.reserved).toBe(1);

    const attempt = (n: number) =>
      runWithTenantContext(CUSTOMER_CTX, () =>
        createOrder({
          customerId: CUSTOMER_USER,
          vendorId: VENDOR_USER,
          items: [{ productId: P_LAST, productName: 'Last Unit', quantity: 1, unitPrice: PRICE }],
          paymentMethod: 'WALLET',
          shippingAddress: { ...ADDRESS, serviceLevel: 'STANDARD' },
          idempotencyKey: `omni-race-${n}-${tag}`,
        }),
      );

    const results = await Promise.allSettled([attempt(1), attempt(2)]);
    const winners = results.filter((r) => r.status === 'fulfilled');
    const losers = results.filter((r) => r.status === 'rejected');

    expect(winners.length).toBe(1);
    expect(losers.length).toBe(1);
    // The loser is an oversell rejection, not a random crash.
    const err = (losers[0] as PromiseRejectedResult).reason as { code?: string; message?: string };
    expect(String(err?.code ?? err?.message)).toMatch(/INSUFFICIENT_LOCATION_STOCK|STOCK_CHANGED|INSUFFICIENT/);

    // Exactly one reservation exists and it covers exactly the one unit.
    const reservations = await tdb.stockReservation.findMany({ where: { product_id: P_LAST } });
    expect(reservations.length).toBe(1);
    expect(reservations[0].status).toBe('RESERVED');
    expect(reservations[0].quantity).toBe(1);

    const after = await balance(BR_A, P_LAST);
    expect(after!.on_hand).toBe(1); // never oversold
    expect(after!.reserved).toBe(1); // exactly one hold

    // The loser's order must not exist.
    const orders = await tdb.order.findMany({
      where: { idempotency_key: { in: [`omni-race-1-${tag}`, `omni-race-2-${tag}`] } },
    });
    expect(orders.length).toBe(1);

    // Release the hold so later scenarios see clean stock.
    const winnerId = reservations[0].order_id!;
    await updateOrderStatus(winnerId, 'CANCELLED', CUSTOMER_USER, 'release race hold');
    const released = await balance(BR_A, P_LAST);
    expect(released!.reserved).toBe(0);
    expect(released!.on_hand).toBe(1);
  }, 60_000);

  // -------------------------------------------------------------------------
  itDb('test 4 — multi-branch: per-location availability and a split reservation across branches', async () => {
    const rows = await inventory.readAvailabilityForVendor(VENDOR_USER, { productIds: [P_ONLINE] });
    const byBranch = new Map(rows.map((r) => [r.branch_id, r]));
    expect(byBranch.get(BR_A)).toBeDefined();
    expect(byBranch.get(BR_B)).toBeDefined();

    // Online channel sees the SUM across fulfilment branches.
    const online = await withTenantContext(TEST_TENANT_CONTEXT, (tx) =>
      inventory.onlineAvailableForProducts(tx as never, VENDOR_USER, [P_ONLINE]),
    );
    const totalOnline = online.get(P_ONLINE)!;
    const sumRows = rows.reduce((a, r) => a + r.available, 0);
    expect(totalOnline).toBe(sumRows);

    // Order a quantity that cannot fit in one branch → allocation must split.
    const availA = byBranch.get(BR_A)!.available;
    const availB = byBranch.get(BR_B)!.available;
    const quantity = availA >= 1 && availB >= 1 && totalOnline > availA ? availA + 1 : Math.min(2, totalOnline);
    expect(totalOnline).toBeGreaterThan(availA); // precondition for a split

    const order = await runWithTenantContext(CUSTOMER_CTX, () =>
      createOrder({
        customerId: CUSTOMER_USER,
        vendorId: VENDOR_USER,
        items: [{ productId: P_ONLINE, productName: 'Split Shipment', quantity, unitPrice: PRICE }],
        paymentMethod: 'WALLET',
        shippingAddress: { ...ADDRESS, serviceLevel: 'STANDARD' },
        idempotencyKey: `omni-split-${tag}`,
      }),
    );

    const reservations = await tdb.stockReservation.findMany({
      where: { order_id: order.id },
      orderBy: { branch_id: 'asc' },
    });
    expect(reservations.length).toBe(2); // one per branch
    expect(reservations.reduce((a, r) => a + r.quantity, 0)).toBe(quantity);
    expect(reservations.map((r) => r.branch_id).sort()).toEqual([BR_A, BR_B].sort());

    // Cancel to release the holds — keeps later scenarios' maths honest.
    await updateOrderStatus(order.id, 'CANCELLED', CUSTOMER_USER, 'split test cleanup');
    const relA = await balance(BR_A, P_ONLINE);
    const relB = await balance(BR_B, P_ONLINE);
    expect(relA!.reserved).toBe(0);
    expect(relB!.reserved).toBe(0);
  }, 60_000);

  // -------------------------------------------------------------------------
  itDb('test 5 — receiving: supplier → PO → approve → goods receipt credits stock through the ledger', async () => {
    const supplier = await suppliers.createSupplier(VENDOR_USER, {
      name: `Omni Supplier ${short}`,
      code: `OSUP-${short}`,
    });
    const po = await suppliers.createPurchaseOrder(VENDOR_USER, {
      supplierId: supplier.id,
      branchId: BR_A,
      items: [{ productId: P_PHYS, quantity: 10, unitCost: 320 }],
    });
    expect(po.status).toBe('DRAFT');

    await suppliers.advancePurchaseOrder(VENDOR_USER, po.id, 'SUBMIT');
    const approved = await suppliers.advancePurchaseOrder(VENDOR_USER, po.id, 'APPROVE');
    expect(approved.status).toBe('APPROVED');

    const before = await balance(BR_A, P_PHYS);
    const partial = await suppliers.receivePurchaseOrder(VENDOR_USER, po.id, {
      actorUserId: VENDOR_USER,
      receipts: [{ productId: P_PHYS, quantity: 6, unitCost: 320 }],
    });
    expect(partial.po.status).toBe('PARTIALLY_RECEIVED');
    const mid = await balance(BR_A, P_PHYS);
    expect(mid!.on_hand).toBe(before!.on_hand + 6);

    const receipts = await suppliers.listGoodsReceipts(VENDOR_USER, po.id);
    expect(receipts.length).toBe(1);

    const done = await suppliers.receivePurchaseOrder(VENDOR_USER, po.id, {
      actorUserId: VENDOR_USER,
      receipts: [{ productId: P_PHYS, quantity: 4 }],
    });
    expect(done.po.status).toBe('RECEIVED');
    const final = await balance(BR_A, P_PHYS);
    expect(final!.on_hand).toBe(before!.on_hand + 10);

    const move = await tdb.locationInventoryMovement.findFirst({
      where: { product_id: P_PHYS, movement_type: 'PURCHASE_RECEIVED', reference_type: 'purchase_order', reference_id: po.id },
      orderBy: { id: 'desc' },
    });
    expect(move).not.toBeNull();
    expect(move!.quantity_before).toBe(before!.on_hand + 6);
    expect(move!.quantity_after).toBe(before!.on_hand + 10);
    expect(move!.actor_user_id).toBe(VENDOR_USER);
    expect(move!.audit_ref).toBeTruthy();
  }, 60_000);

  // -------------------------------------------------------------------------
  itDb('test 6 — payment failure: cancelling a never-paid order releases the reservation', async () => {
    const before = await balance(BR_A, P_FAIL);
    const beforeAvail = before!.on_hand - before!.reserved;

    const order = await runWithTenantContext(CUSTOMER_CTX, () =>
      createOrder({
        customerId: CUSTOMER_USER,
        vendorId: VENDOR_USER,
        items: [{ productId: P_FAIL, productName: 'Payment Failure Fixture', quantity: 2, unitPrice: PRICE }],
        paymentMethod: 'WALLET',
        shippingAddress: { ...ADDRESS, serviceLevel: 'STANDARD' },
        idempotencyKey: `omni-fail-${tag}`,
      }),
    );

    const held = await balance(BR_A, P_FAIL);
    expect(held!.reserved).toBe(2);
    expect(held!.on_hand).toBe(before!.on_hand); // held, not deducted

    // Payment never confirms → customer/system cancels → hook releases the hold.
    await updateOrderStatus(order.id, 'CANCELLED', CUSTOMER_USER, 'payment failed');

    const released = await balance(BR_A, P_FAIL);
    expect(released!.reserved).toBe(0);
    expect(released!.on_hand).toBe(before!.on_hand); // never deducted, never inflated
    expect(released!.on_hand - released!.reserved).toBe(beforeAvail);

    const res = await tdb.stockReservation.findMany({ where: { order_id: order.id } });
    expect(res.length).toBe(1);
    expect(res[0].status).toBe('RELEASED');

    const releaseMove = await tdb.locationInventoryMovement.findFirst({
      where: { product_id: P_FAIL, movement_type: 'RESERVATION_RELEASE', reference_type: 'order', reference_id: order.id },
    });
    expect(releaseMove).not.toBeNull();
  }, 60_000);

  // -------------------------------------------------------------------------
  itDb('test 7 — offline queue: sale, sync, replay — exactly one deduction, ever', async () => {
    const before = await balance(BR_A, P_PHYS);
    const beforeOnHand = before!.on_hand;

    const totals = computePosTotals([{ unitPrice: PRICE, quantity: 1, taxRatePct: 7.5 }]);
    const offlineSale = await pos.posCheckout({
      cashierUserId: C1_USER,
      terminalId: TERMINAL,
      clientTxnId: `t7-offline-${tag}`,
      offline: true,
      lines: [{ productId: P_PHYS, quantity: 1 }],
      payments: [{ method: 'CASH', amount: Math.ceil(totals.total) }],
    });
    cleanupTxnIds.push(offlineSale.transaction.id);
    expect(offlineSale.transaction.status).toBe('OFFLINE_PENDING');
    expect(offlineSale.transaction.offline).toBe(true);

    // Stock physically leaves the shelf immediately.
    const afterSale = await balance(BR_A, P_PHYS);
    expect(afterSale!.on_hand).toBe(beforeOnHand - 1);

    // Payments must not fake confirmation while offline.
    const offlinePayments = await tdb.posPayment.findMany({
      where: { transaction_id: offlineSale.transaction.id },
    });
    expect(offlinePayments.length).toBeGreaterThan(0);
    expect(offlinePayments.every((p) => p.status === 'PENDING')).toBe(true);

    // Sync once → SYNCED, cash confirmed.
    const firstSync = await pos.syncOfflineTransactions({ terminalId: TERMINAL });
    expect(firstSync.synced).toContain(offlineSale.transaction.id);
    const synced = await tdb.posTransaction.findUniqueOrThrow({
      where: { id: offlineSale.transaction.id },
    });
    expect(synced.status).toBe('SYNCED');
    const syncedPayments = await tdb.posPayment.findMany({ where: { transaction_id: synced.id } });
    expect(syncedPayments.filter((p) => p.method === 'CASH').every((p) => p.status === 'CONFIRMED')).toBe(true);

    // Sync again → nothing pending, nothing changes.
    const secondSync = await pos.syncOfflineTransactions({ terminalId: TERMINAL });
    expect(secondSync.synced).not.toContain(offlineSale.transaction.id);
    expect(secondSync.needsReview).not.toContain(offlineSale.transaction.id);

    // Replay the SAME clientTxnId → original transaction, no new one, no re-deduction.
    const replay = await pos.posCheckout({
      cashierUserId: C1_USER,
      terminalId: TERMINAL,
      clientTxnId: `t7-offline-${tag}`,
      offline: true,
      lines: [{ productId: P_PHYS, quantity: 1 }],
      payments: [{ method: 'CASH', amount: Math.ceil(totals.total) }],
    });
    expect(replay.transaction.id).toBe(offlineSale.transaction.id);

    const afterReplay = await balance(BR_A, P_PHYS);
    expect(afterReplay!.on_hand).toBe(beforeOnHand - 1); // still exactly one deduction

    const saleMoves = await tdb.locationInventoryMovement.findMany({
      where: { branch_id: BR_A, product_id: P_PHYS, movement_type: 'POS_SALE', reference_type: 'pos_transaction', reference_id: offlineSale.transaction.id },
    });
    expect(saleMoves.length).toBe(1);
  }, 60_000);

  // -------------------------------------------------------------------------
  itDb('test 8 — refund restock policy: resalable returns restock, damaged returns never do', async () => {
    const totals = computePosTotals([{ unitPrice: PRICE, quantity: 2, taxRatePct: 7.5 }]);
    const sale = await pos.posCheckout({
      cashierUserId: C1_USER,
      terminalId: TERMINAL,
      clientTxnId: `t8-sale-${tag}`,
      lines: [{ productId: P_PHYS, quantity: 2 }],
      payments: [{ method: 'CASH', amount: Math.ceil(totals.total) }],
    });
    cleanupTxnIds.push(sale.transaction.id);
    expect(sale.transaction.status).toBe('COMPLETED');
    const txn = await tdb.posTransaction.findUniqueOrThrow({
      where: { id: sale.transaction.id },
      include: { items: true },
    });
    const item = txn.items[0];

    // --- Scenario A: inspected RESALABLE → back on the shelf.
    const beforeA = await balance(BR_A, P_PHYS);
    const retA = await pos.createPosReturn({
      actorUserId: VENDOR_USER,
      posTransactionId: txn.id,
      branchId: BR_A,
      reason: `Customer changed mind ${tag}`,
      items: [{ product_id: P_PHYS, quantity: 2, posTransactionItemId: item.id }],
    });
    await pos.approvePosReturn({ actorUserId: VENDOR_USER, returnId: retA.id, approve: true });
    const inspectedA = await pos.inspectAndRestockReturn({
      actorUserId: VENDOR_USER,
      returnId: retA.id,
      resalable: true,
    });
    expect(inspectedA.status).toBe('RESTOCKED');
    const afterA = await balance(BR_A, P_PHYS);
    expect(afterA!.on_hand).toBe(beforeA!.on_hand + 2);
    expect(afterA!.damaged).toBe(beforeA!.damaged);

    // --- Scenario B: inspected NOT resalable → damaged, never available.
    const saleB = await pos.posCheckout({
      cashierUserId: C1_USER,
      terminalId: TERMINAL,
      clientTxnId: `t8-sale-b-${tag}`,
      lines: [{ productId: P_PHYS, quantity: 2 }],
      payments: [{ method: 'CASH', amount: Math.ceil(totals.total) }],
    });
    cleanupTxnIds.push(saleB.transaction.id);
    const txnB = await tdb.posTransaction.findUniqueOrThrow({
      where: { id: saleB.transaction.id },
      include: { items: true },
    });
    const beforeB = await balance(BR_A, P_PHYS);
    const retB = await pos.createPosReturn({
      actorUserId: VENDOR_USER,
      posTransactionId: txnB.id,
      branchId: BR_A,
      reason: `Damaged packaging ${tag}`,
      items: [{ product_id: P_PHYS, quantity: 2, posTransactionItemId: txnB.items[0].id }],
    });
    await pos.approvePosReturn({ actorUserId: VENDOR_USER, returnId: retB.id, approve: true });
    const inspectedB = await pos.inspectAndRestockReturn({
      actorUserId: VENDOR_USER,
      returnId: retB.id,
      resalable: false,
      inspectionNotes: 'Torn wrappers',
    });
    expect(inspectedB.status).toBe('INSPECTED');
    const afterB = await balance(BR_A, P_PHYS);
    expect(afterB!.on_hand).toBe(beforeB!.on_hand); // NOT restocked
    expect(afterB!.damaged).toBe(beforeB!.damaged + 2); // quarantined as damaged

    // Only the resalable return produced a CUSTOMER_RETURN credit.
    const restockMoves = await tdb.locationInventoryMovement.findMany({
      where: { product_id: P_PHYS, movement_type: 'CUSTOMER_RETURN', reference_type: 'retail_return', reference_id: retA.id },
    });
    expect(restockMoves.length).toBe(1);
    const damagedMoves = await tdb.locationInventoryMovement.findMany({
      where: { product_id: P_PHYS, reference_type: 'retail_return', reference_id: retB.id },
    });
    expect(damagedMoves.length, 'damaged return wrote no movement').toBeGreaterThanOrEqual(1);
    expect(damagedMoves.every((m) => m.movement_type === 'DAMAGED')).toBe(true);

  }, 60_000);

  // -------------------------------------------------------------------------
  itDb('test 9 — cashier permissions: scoped voids, capability gates, vendor bypass', async () => {
    // Capability matrix: CASHIERs sell only; elevated actions need the rank.
    expect(cashierCan('CASHIER', 'sell')).toBe(true);
    expect(cashierCan('CASHIER', 'void_transaction')).toBe(false);
    expect(cashierCan('CASHIER', 'process_return')).toBe(false);
    expect(cashierCan('CASHIER', 'approve_refund')).toBe(false);
    expect(cashierCan('SUPERVISOR', 'void_transaction')).toBe(true);
    expect(cashierCan('SUPERVISOR', 'approve_refund')).toBe(false);
    expect(cashierCan('MANAGER', 'approve_refund')).toBe(true);

    // A fresh offline sale by cashier 1.
    const totals = computePosTotals([{ unitPrice: PRICE, quantity: 1, taxRatePct: 7.5 }]);
    const sale = await pos.posCheckout({
      cashierUserId: C1_USER,
      terminalId: TERMINAL,
      clientTxnId: `t9-offline-${tag}`,
      offline: true,
      lines: [{ productId: P_PHYS, quantity: 1 }],
      payments: [{ method: 'CASH', amount: Math.ceil(totals.total) }],
    });
    cleanupTxnIds.push(sale.transaction.id);
    expect(sale.transaction.status).toBe('OFFLINE_PENDING');
    const beforeVoid = await balance(BR_A, P_PHYS);

    // Another cashier (own profile, same till) cannot touch someone else's sale.
    await expect(
      pos.cancelPosTransaction({ cashierUserId: C2_USER, transactionId: sale.transaction.id, reason: 'not mine' }),
    ).rejects.toMatchObject({ statusCode: 404 });

    // The transaction is untouched.
    const still = await tdb.posTransaction.findUniqueOrThrow({ where: { id: sale.transaction.id } });
    expect(still.status).toBe('OFFLINE_PENDING');

    // The owning cashier can void their own offline-pending sale — stock returns.
    const voided = await pos.cancelPosTransaction({
      cashierUserId: C1_USER,
      transactionId: sale.transaction.id,
      reason: `Wrong item ${tag}`,
    });
    expect(voided.status).toBe('CANCELLED');
    const afterVoid = await balance(BR_A, P_PHYS);
    // Voiding a pending offline sale returns its units to the shelf.
    expect(afterVoid!.on_hand).toBe(beforeVoid!.on_hand + 1);

    // Only offline-pending sales are voidable at the terminal: a completed
    // sale cannot be un-done by any cashier.
    const completed = await pos.posCheckout({
      cashierUserId: C1_USER,
      terminalId: TERMINAL,
      clientTxnId: `t9-done-${tag}`,
      lines: [{ productId: P_PHYS, quantity: 1 }],
      payments: [{ method: 'CASH', amount: Math.ceil(totals.total) }],
    });
    cleanupTxnIds.push(completed.transaction.id);
    await expect(
      pos.cancelPosTransaction({ cashierUserId: C1_USER, transactionId: completed.transaction.id }),
    ).rejects.toMatchObject({ statusCode: 409 });

    // Refund processing requires elevated permission or vendor status. This test
    // builds its own restocked return, so it does not depend on test 8 having run.
    const returnSale = await pos.posCheckout({
      cashierUserId: C1_USER,
      terminalId: TERMINAL,
      clientTxnId: `t9-return-sale-${tag}`,
      lines: [{ productId: P_PHYS, quantity: 1 }],
      payments: [{ method: 'CASH', amount: Math.ceil(totals.total) }],
    });
    cleanupTxnIds.push(returnSale.transaction.id);
    const returnTxn = await tdb.posTransaction.findUniqueOrThrow({
      where: { id: returnSale.transaction.id },
      include: { items: true },
    });
    const ownReturn = await pos.createPosReturn({
      actorUserId: VENDOR_USER,
      posTransactionId: returnTxn.id,
      branchId: BR_A,
      reason: `Permission fixture ${tag}`,
      items: [{ product_id: P_PHYS, quantity: 1, posTransactionItemId: returnTxn.items[0].id }],
    });
    await pos.approvePosReturn({ actorUserId: VENDOR_USER, returnId: ownReturn.id, approve: true });
    await pos.inspectAndRestockReturn({ actorUserId: VENDOR_USER, returnId: ownReturn.id, resalable: true });
    const returnId = ownReturn.id;
    expect(returnId).toBeGreaterThan(0);
    await expect(
      pos.processPosRefund({
        actorUserId: C1_USER,
        returnId,
        method: 'CASH',
      }),
    ).rejects.toMatchObject({ statusCode: 403 });

    // The vendor (owner of the store) passes the gate.
    const refund = await pos.processPosRefund({
      actorUserId: VENDOR_USER,
      returnId,
      method: 'CASH',
    });
    expect(refund.status).toBe('CONFIRMED');
  }, 60_000);

  // -------------------------------------------------------------------------
  itDb('test 10 — realtime: a completed sale appends its event for the right audience', async () => {
    // The sale this test makes produces the POS event it asserts on, so the POS
    // assertions do not depend on earlier tests. The order, receipt and reservation
    // checks below DO depend on tests 2, 5 and 6 having run first in this file (as on
    // main). They fail, rather than pass vacuously, if those events are absent.
    const totals = computePosTotals([{ unitPrice: PRICE, quantity: 1, taxRatePct: 7.5 }]);
    const sale = await pos.posCheckout({
      cashierUserId: C1_USER,
      terminalId: TERMINAL,
      clientTxnId: `t10-sale-${tag}`,
      lines: [{ productId: P_PHYS, quantity: 1 }],
      payments: [{ method: 'CASH', amount: Math.ceil(totals.total) }],
    });
    cleanupTxnIds.push(sale.transaction.id);

    const own = await tdb.realtimeEvent.findFirst({
      where: {
        event_type: 'pos.transaction_completed',
        entity_type: 'pos_transaction',
        entity_id: sale.transaction.id,
      },
    });
    expect(own, 'completed sale appended no pos.transaction_completed event').toBeTruthy();
    expect(own!.target_tenant).toBe(true);
    expect(own!.target_roles).toEqual(expect.arrayContaining(['VENDOR']));
    expect(own!.tenant_id).not.toBeNull();

    // Every such event that exists, from any flow, is attributed the same way.
    const posEvents = await tdb.realtimeEvent.findMany({
      where: { event_type: 'pos.transaction_completed', target_tenant: true },
    });
    expect(posEvents.length).toBeGreaterThanOrEqual(1);
    expect(posEvents.every((e) => e.target_roles.includes('VENDOR'))).toBe(true);
    expect(posEvents.every((e) => e.tenant_id === 1)).toBe(true);

    // order.created (tests 2/3/4/6)
    const orderEvents = await tdb.realtimeEvent.findMany({
      where: { event_type: 'order.created', entity_type: 'order' },
    });
    expect(orderEvents.length).toBeGreaterThanOrEqual(1);
    expect(orderEvents.every((e) => e.tenant_id !== null)).toBe(true);

    // inventory.stock_received (test 5 goods receipt)
    const receiptEvents = await tdb.realtimeEvent.findMany({
      where: { event_type: 'inventory.stock_received', entity_type: 'purchase_order' },
    });
    expect(receiptEvents.length).toBeGreaterThanOrEqual(1);
    expect(receiptEvents.every((e) => e.tenant_id !== null)).toBe(true);

    // Reservation lifecycle events (reserve → release across tests 2/6)
    const reserved = await tdb.realtimeEvent.count({ where: { event_type: 'inventory.stock_reserved' } });
    const released = await tdb.realtimeEvent.count({ where: { event_type: 'inventory.stock_released' } });
    expect(reserved).toBeGreaterThanOrEqual(1);
    expect(released).toBeGreaterThanOrEqual(1);
  }, 60_000);

  // -------------------------------------------------------------------------
  itDb('test 11 — audit history: every ledger row chains before/after with actor, reason and audit ref', async () => {
    // An audited manual correction (the vendor dashboard's set-stock path).
    const before = await balance(BR_A, P_PHYS);
    // Four offsetting adjustments first (net zero, so `before` still holds). With the
    // correction below this test writes five on_hand rows itself, so the chain threshold
    // (>= 5, as on main) holds even when this test runs alone.
    for (const [delta, label] of [[1, 'Chain up 1'], [-1, 'Chain down 1'], [1, 'Chain up 2'], [-1, 'Chain down 2']] as const) {
      await withTenantContext(TEST_TENANT_CONTEXT, async (tx) => {
        await inventory.applyLocationMovement(tx as never, {
          branchId: BR_A,
          productId: P_PHYS,
          movementType: 'ADJUSTMENT',
          field: 'on_hand',
          delta,
          referenceType: 'manual_adjustment',
          actorUserId: C1_USER,
          reason: `${label} ${tag}`,
        });
      });
    }
    await withTenantContext(TEST_TENANT_CONTEXT, async (tx) => {
      await inventory.applyLocationMovement(tx as never, {
        branchId: BR_A,
        productId: P_PHYS,
        movementType: 'ADJUSTMENT',
        field: 'on_hand',
        delta: 3,
        referenceType: 'manual_adjustment',
        actorUserId: C1_USER,
        reason: `Cycle count correction ${tag}`,
      });
    });
    const after = await balance(BR_A, P_PHYS);
    expect(after!.on_hand).toBe(before!.on_hand + 3);

    const moves = await tdb.locationInventoryMovement.findMany({
      // Chain the on_hand field only: damaged/restored rows carry their own
      // damaged-field before/after values and sit between on_hand rows.
      where: { branch_id: BR_A, product_id: P_PHYS, field: 'on_hand' },
      orderBy: { id: 'asc' },
    });
    expect(moves.length).toBeGreaterThanOrEqual(5); // the four offsetting adjustments above, plus the correction

    // Chain integrity: each row's before equals the previous row's after.
    for (let i = 1; i < moves.length; i += 1) {
      expect(moves[i].quantity_before, `chain at move ${moves[i].id}`).toBe(moves[i - 1].quantity_after);
    }
    // Final row agrees with the live balance.
    expect(moves[moves.length - 1].quantity_after).toBe(after!.on_hand);

    // Every row carries its audit metadata.
    for (const m of moves) {
      expect(m.audit_ref, `audit_ref on movement ${m.id}`).toBeTruthy();
      expect(m.created_at).toBeInstanceOf(Date);
    }

    // The manual correction names its actor and reason.
    const correction = moves[moves.length - 1];
    expect(correction.movement_type).toBe('ADJUSTMENT');
    expect(correction.actor_user_id).toBe(C1_USER);
    expect(correction.reason).toContain(tag);
    expect(correction.quantity_before).toBe(before!.on_hand);
    expect(correction.quantity_after).toBe(before!.on_hand + 3);
  }, 60_000);

  // -------------------------------------------------------------------------
  itDb('test 12 — reconciliation: detects aggregate drift and expires stale reservations', async () => {
    // (a) Corrupt the aggregate (simulating a legacy write that bypassed the ledger).
    await tdb.product.update({ where: { id: P_ONLINE }, data: { stock: 999999 } });

    const result = await inventory.reconcileRetailInventory();
    expect(result.driftFound).toBeGreaterThanOrEqual(1);

    // After reconciliation the aggregate matches the authoritative ledger again.
    const product = await tdb.product.findUniqueOrThrow({ where: { id: P_ONLINE } });
    const rows = await tdb.locationInventory.findMany({ where: { product_id: P_ONLINE } });
    const sum = rows.reduce((acc, r) => acc + Math.max(0, r.on_hand - r.reserved - r.damaged), 0);
    expect(Number(product.stock)).toBe(sum);

    // (b) A stale hold: reserve, age it out, reconcile releases it.
    const order = await runWithTenantContext(CUSTOMER_CTX, () =>
      createOrder({
        customerId: CUSTOMER_USER,
        vendorId: VENDOR_USER,
        items: [{ productId: P_FAIL, productName: 'Stale Hold', quantity: 1, unitPrice: PRICE }],
        paymentMethod: 'WALLET',
        shippingAddress: { ...ADDRESS, serviceLevel: 'STANDARD' },
        idempotencyKey: `omni-stale-${tag}`,
      }),
    );
    const held = await tdb.stockReservation.findFirstOrThrow({ where: { order_id: order.id } });
    expect(held.status).toBe('RESERVED');
    await tdb.stockReservation.update({
      where: { id: held.id },
      data: { expires_at: new Date(Date.now() - 60_000) },
    });

    const second = await inventory.reconcileRetailInventory();
    expect(second.reservationsExpired).toBeGreaterThanOrEqual(1);

    const expired = await tdb.stockReservation.findUniqueOrThrow({ where: { id: held.id } });
    expect(expired.status).toBe('EXPIRED');

    const failBal = await balance(BR_A, P_FAIL);
    expect(failBal!.reserved).toBe(0); // hold released back to the floor

    const releaseMove = await tdb.locationInventoryMovement.findFirst({
      where: { product_id: P_FAIL, movement_type: 'RESERVATION_RELEASE', reference_type: 'order', reference_id: order.id },
    });
    expect(releaseMove).not.toBeNull();
    expect(releaseMove!.field).toBe('reserved');
    expect(releaseMove!.audit_ref).toBeTruthy();
  }, 60_000);
});
