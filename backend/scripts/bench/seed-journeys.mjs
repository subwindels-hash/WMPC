#!/usr/bin/env node
/**
 * Performance benchmark dataset — authenticated customer / vendor journeys.
 *
 * The public catalog benchmark (seed-bench.mjs) only sizes products. Dashboard,
 * order-history, wallet, notification and vendor-analytics endpoints need
 * realistic per-user volumes to expose their real cost, otherwise every
 * authenticated request measures an empty table.
 *
 * Local embedded Postgres ONLY (same guard as seed-bench.mjs).
 */
import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../../src/config/prismaAdapter.js';

const url = new URL(process.env.DATABASE_URL || '');
if (
  process.env.NODE_ENV !== 'development' ||
  url.hostname !== '127.0.0.1' ||
  url.port !== '55433' ||
  url.pathname !== '/wmpc_local'
) {
  throw new Error('Journey seed is restricted to the isolated local embedded database');
}

const prisma = new PrismaClient(prismaClientOptions());

const ORDERS = Number(process.env.BENCH_ORDERS || 400);
const NOTIFICATIONS = Number(process.env.BENCH_NOTIFICATIONS || 800);
const LEDGER_ROWS = Number(process.env.BENCH_LEDGER || 600);
const WISHLIST = Number(process.env.BENCH_WISHLIST || 60);
const ANALYTICS = Number(process.env.BENCH_ANALYTICS || 4000);

const STATUSES = ['PAID', 'PROCESSING', 'SHIPPED', 'DELIVERED', 'COMPLETED', 'CANCELLED', 'PENDING'];
const PAYMENTS = ['WALLET', 'PAYSTACK', 'FLUTTERWAVE', 'STRIPE'];
const TYPES = ['ORDER', 'WALLET', 'DELIVERY', 'PROMOTION', 'SYSTEM', 'CHAT'];

function daysAgo(days) {
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000);
}

async function main() {
  const customer = await prisma.user.findUnique({ where: { email: 'customer@windels.test' } });
  const vendor = await prisma.user.findUnique({ where: { email: 'vendor@windels.test' } });
  if (!customer || !vendor) throw new Error('Demo accounts missing: run db:seed:demo first');

  const products = await prisma.product.findMany({
    where: { status: 'ACTIVE' },
    select: { id: true, name: true, price: true, vendor_id: true },
    take: 400,
    orderBy: { id: 'asc' },
  });
  if (!products.length) throw new Error('Benchmark catalog missing: run bench seed first');

  console.log(`🧾 Seeding journeys: ${ORDERS} orders, ${NOTIFICATIONS} notifications, ${LEDGER_ROWS} ledger rows`);

  // ---- Orders (+ items) for the demo customer ----
  const orderRows = [];
  for (let i = 0; i < ORDERS; i += 1) {
    const created = daysAgo(Math.floor(i * 0.9));
    const status = STATUSES[i % STATUSES.length];
    const product = products[i % products.length];
    const qty = (i % 3) + 1;
    const unit = Number(product.price);
    const subtotal = unit * qty;
    orderRows.push({
      tenant_id: 1,
      order_number: `BENCH-${String(i + 1).padStart(6, '0')}`,
      customer_id: customer.id,
      vendor_id: product.vendor_id ?? vendor.id,
      status,
      subtotal,
      total_amount: subtotal,
      shipping_fee: 0,
      tax_amount: 0,
      currency: 'NGN',
      payment_method: PAYMENTS[i % PAYMENTS.length],
      shipping_address: { city: 'Abuja', country: 'NG' },
      created_at: created,
      updated_at: created,
      paid_at: status === 'PENDING' ? null : created,
      _pid: product.id,
      _pname: product.name,
      _qty: qty,
      _unit: unit,
    });
  }

  await prisma.order.createMany({
    data: orderRows.map(({ _pid, _pname, _qty, _unit, ...row }) => row),
    skipDuplicates: true,
  });
  const savedOrders = await prisma.order.findMany({
    where: { order_number: { startsWith: 'BENCH-' } },
    select: { id: true, order_number: true, created_at: true },
  });
  const byNumber = new Map(savedOrders.map((o) => [o.order_number, o]));
  const itemRows = [];
  orderRows.forEach((row, i) => {
    const saved = byNumber.get(row.order_number);
    if (!saved) return;
    itemRows.push({
      tenant_id: 1,
      order_id: saved.id,
      product_id: row._pid,
      product_name: row._pname,
      quantity: row._qty,
      unit_price: row._unit,
      total_price: row._qty * row._unit,
      created_at: row.created_at,
      tenant_created: undefined,
    });
    if (i % 3 === 0) {
      const p2 = products[(i + 7) % products.length];
      itemRows.push({
        tenant_id: 1,
        order_id: saved.id,
        product_id: p2.id,
        product_name: p2.name,
        quantity: 1,
        unit_price: Number(p2.price),
        total_price: Number(p2.price),
        created_at: row.created_at,
      });
    }
  });
  // createMany on order_items has no unique key; clear previous bench lines first.
  const benchOrderIds = savedOrders.map((o) => o.id);
  if (benchOrderIds.length) {
    await prisma.orderItem.deleteMany({ where: { order_id: { in: benchOrderIds } } });
  }
  await prisma.orderItem.createMany({ data: itemRows.map(({ tenant_created, ...r }) => r) });

  // ---- Wallet + ledger ----
  const wallet = await prisma.wallet.upsert({
    where: { user_id: customer.id },
    update: {},
    create: { tenant_id: 1, user_id: customer.id, balance: 250000, currency: 'NGN' },
  });
  await prisma.walletLedger.deleteMany({ where: { wallet_id: wallet.id, reference: { startsWith: 'BENCH-LEDGER-' } } });
  const ledgerRows = [];
  let balance = 0;
  for (let i = 0; i < LEDGER_ROWS; i += 1) {
    const credit = i % 2 === 0;
    const amount = (i % 40) * 125 + 500;
    const before = balance;
    balance = credit ? balance + amount : Math.max(0, balance - amount);
    ledgerRows.push({
      tenant_id: 1,
      wallet_id: wallet.id,
      type: credit ? 'CREDIT' : 'DEBIT',
      category: credit ? 'DEPOSIT' : 'PURCHASE',
      amount,
      balance_before: before,
      balance_after: balance,
      status: 'COMPLETED',
      reference: `BENCH-LEDGER-${i + 1}`,
      description: 'Benchmark ledger entry',
      created_at: daysAgo(i * 0.5),
    });
  }
  await prisma.walletLedger.createMany({ data: ledgerRows });
  await prisma.wallet.update({ where: { id: wallet.id }, data: { balance } });

  // ---- Notifications ----
  await prisma.notification.deleteMany({ where: { user_id: customer.id, title: { startsWith: 'Bench ' } } });
  const notificationRows = [];
  for (let i = 0; i < NOTIFICATIONS; i += 1) {
    notificationRows.push({
      tenant_id: 1,
      user_id: customer.id,
      type: TYPES[i % TYPES.length],
      channel: 'IN_APP',
      title: `Bench notification ${i + 1}`,
      body: 'Benchmark notification body used to measure inbox serialization cost.',
      data: { orderId: (i % ORDERS) + 1 },
      read_at: i % 4 === 0 ? daysAgo(i) : null,
      created_at: daysAgo(i * 0.2),
    });
  }
  await prisma.notification.createMany({ data: notificationRows });

  // ---- Wishlist ----
  await prisma.wishlistItem.deleteMany({ where: { user_id: customer.id } });
  await prisma.wishlistItem.createMany({
    data: products.slice(0, WISHLIST).map((p) => ({
      tenant_id: 1,
      user_id: customer.id,
      product_id: p.id,
      saved_price: p.price,
      created_at: daysAgo(3),
    })),
    skipDuplicates: true,
  });

  // ---- Vendor analytics events ----
  await prisma.analyticsEvent.deleteMany({ where: { vendor_id: vendor.id } });
  const analyticsRows = [];
  for (let i = 0; i < ANALYTICS; i += 1) {
    analyticsRows.push({
      tenant_id: 1,
      user_id: customer.id,
      vendor_id: vendor.id,
      event_type: i % 5 === 0 ? 'PURCHASE' : i % 3 === 0 ? 'ADD_TO_CART' : 'VIEW',
      entity_type: 'product',
      entity_id: products[i % products.length].id,
      created_at: daysAgo(i * 0.1),
    });
  }
  await prisma.analyticsEvent.createMany({ data: analyticsRows });

  const counts = await Promise.all([
    prisma.order.count({ where: { customer_id: customer.id } }),
    prisma.notification.count({ where: { user_id: customer.id } }),
    prisma.walletLedger.count({ where: { wallet_id: wallet.id } }),
  ]);
  console.log(`✅ Journeys ready. orders=${counts[0]} notifications=${counts[1]} ledger=${counts[2]}`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
