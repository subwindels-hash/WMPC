import { readPrismaSchema } from './helpers/prismaSchema.js';
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(__dirname, '..');
const read = (p: string) => readFileSync(resolve(root, p), 'utf8');

describe('omnichannel POS wiring (source contracts)', () => {
  it('online payment settlement commits branch inventory (decrementOrderStock hook)', () => {
    const src = read('src/services/productInventory.service.ts');
    expect(src).toContain('commitForPaidOrder');
    expect(src).toContain('retail/retailInventory.service.js');
  });

  it('cancel/refund restocks branch inventory symmetrically (restockOrder hook)', () => {
    const src = read('src/services/productInventory.service.ts');
    expect(src).toContain('restockForOrder');
  });

  it('order creation reserves branch stock and never deducts at cart time', () => {
    const src = read('src/services/order.service.ts');
    expect(src).toContain('reserveForOnlineOrder');
    // PENDING cancel releases the reservation without inflating stock.
    expect(src).toContain('releaseForCancelledOrder');
  });

  it('wallet + gateway payment paths both funnel through decrementOrderStock', () => {
    const order = read('src/services/order.service.ts');
    const gateway = read('src/services/paymentGateway.service.ts');
    expect(order).toContain('decrementOrderStock(');
    expect(gateway).toContain('decrementOrderStock(');
  });

  it('the new API surfaces are mounted on the v1 router', () => {
    const index = read('src/routes/index.ts');
    expect(index).toContain("router.use('/retail'");
    expect(index).toContain("router.use('/pos'");
    expect(index).toContain("router.use('/admin/retail'");
  });

  it('CASHIER is a first-class platform role in RBAC', () => {
    const rbac = read('src/middleware/rbac.middleware.ts');
    expect(rbac).toContain("'CASHIER'");
    const schema = readPrismaSchema();
    expect(schema).toMatch(/enum RoleName \{[^}]*CASHIER/s);
  });

  it('the migration adds every Phase-18 logical table (adapted names)', () => {
    const sql = read('prisma/migrations/20261031150000_omnichannel_pos_retail/migration.sql');
    for (const table of [
      'retail_stores', 'retail_branches', 'pos_terminals', 'cashier_profiles',
      'warehouse_locations', 'location_inventory', 'location_inventory_movements',
      'stock_reservations', 'pos_transactions', 'pos_transaction_items',
      'pos_shifts', 'pos_cash_movements', 'retail_suppliers',
      'retail_purchase_orders', 'retail_purchase_order_items',
      'stock_transfers', 'stock_transfer_items', 'retail_returns',
      'retail_refunds', 'hardware_integrations',
    ]) {
      if (table === 'warehouse_locations') continue; // covered by existing warehouses module
      expect(sql).toContain(`"${table}"`);
    }
    // Idempotent DDL — safe to re-run.
    expect((sql.match(/IF NOT EXISTS/g) ?? []).length).toBeGreaterThan(30);
  });

  it('realtime events emitted by the retail engine match the Phase-11 contract', () => {
    const inv = read('src/services/retail/retailInventory.service.ts');
    for (const evt of [
      'inventory.stock_changed', 'inventory.stock_reserved',
      'inventory.stock_released', 'inventory.stock_received',
      'order.payment_confirmed',
    ]) {
      expect(inv).toContain(evt);
    }
    const pos = read('src/services/retail/retailPos.service.ts');
    expect(pos).toContain('pos.transaction_completed');
    const stores = read('src/services/retail/retailStores.service.ts');
    expect(stores).toContain('store.status_changed');
  });

  it('demo data is explicitly flagged and purgeable only as demo', () => {
    const demo = read('src/services/retail/retailDemo.service.ts');
    expect(demo).toContain('is_demo: true');
    expect(demo).toContain('demo_batch_id');
    expect(demo).toContain('deleteMany({ where: demoOnly })');
    // Simulated payments only.
    expect(demo).toContain('Simulated');
  });

  it('offline sync never fakes a card confirmation', () => {
    const pos = read('src/services/retail/retailPos.service.ts');
    expect(pos).toContain('OFFLINE_CASH_ONLY');
    expect(pos).toContain("'PENDING'");
    expect(pos).toContain('OFFLINE_LIMIT_REACHED');
  });
});
