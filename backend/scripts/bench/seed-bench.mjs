#!/usr/bin/env node
/**
 * Performance benchmark dataset — local embedded Postgres ONLY.
 *
 * Creates a marketplace-sized, realistic catalog (vendors, categories,
 * thousands of ACTIVE products, flash sales) plus extra tenants so the
 * tenant-resolution middleware and public catalog/search paths can be
 * benchmarked under production-like table sizes.
 *
 * Safety: refuses to run against anything other than the isolated local
 * embedded database (127.0.0.1:55433/wmpc_local).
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
  throw new Error('Benchmark seed is restricted to the isolated local embedded database');
}

const prisma = new PrismaClient(prismaClientOptions());

const VENDOR_COUNT = Number(process.env.BENCH_VENDORS || 10);
const PRODUCT_COUNT = Number(process.env.BENCH_PRODUCTS || 3000);
const FLASH_SALE_COUNT = Number(process.env.BENCH_FLASH_SALES || 150);
const EXTRA_TENANTS = Number(process.env.BENCH_TENANTS || 5);

const CATEGORIES = [
  'Electronics', 'Phones & Tablets', 'Fashion', 'Home & Kitchen', 'Groceries',
  'Beauty & Health', 'Computing', 'Gaming', 'Baby Products', 'Sports & Outdoors',
  'Office & Business', 'Automotive',
];

const NOUNS = [
  'Wireless Headphones', 'Smartphone', 'Laptop', 'Power Bank', 'Smart Watch',
  'Bluetooth Speaker', 'LED Television', 'Air Fryer', 'Blender', 'Microwave Oven',
  'Sneakers', 'Denim Jacket', 'Ankara Gown', 'Leather Wallet', 'Running Shoes',
  'Coffee Maker', 'Rice Cooker', 'Standing Fan', 'Hair Dryer', 'Perfume Oil',
  'Face Cleanser', 'Vitamin Supplement', 'Gaming Console', 'Mechanical Keyboard',
  'Office Chair', 'Notebook Set', 'Car Charger', 'Baby Stroller', 'Yoga Mat',
  'Tablet Stand', 'Noise Cancelling Earbuds', '4K Monitor', 'External SSD',
  'Smart Bulb', 'Reusable Water Bottle', 'Knife Set', 'Bedsheet Set', 'Backpack',
];
const BRANDS = ['Apex', 'Lumina', 'Nordic', 'Savanna', 'Zenith', 'Delta', 'Pixel', 'Orbit', 'Heritage', 'Swift'];
const ADJECTIVES = ['Premium', 'Classic', 'Pro', 'Lite', 'Deluxe', 'Eco', 'Ultra', 'Compact', 'Signature', 'Everyday'];
const TAG_POOL = ['bestseller', 'new', 'trending', 'discount', 'imported', 'local', 'warranty', 'gift', 'limited', 'popular'];

function pick(arr, i) { return arr[i % arr.length]; }
function slugify(s) { return s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, ''); }

async function main() {
  console.log(`🌡️  Seeding benchmark dataset: ${VENDOR_COUNT} vendors, ${CATEGORIES.length} categories, ${PRODUCT_COUNT} products`);

  const tenant = await prisma.tenant.findFirst({ where: { slug: 'wmpc' } });
  if (!tenant) throw new Error('Reference seed missing: run db:local:reference first');

  const vendorRole = await prisma.role.findUnique({ where: { name: 'VENDOR' } });
  if (!vendorRole) throw new Error('VENDOR role missing from reference seed');

  // Extra tenants (tenant-middleware cache benchmarking).
  for (let i = 0; i < EXTRA_TENANTS; i += 1) {
    const slug = `bench-tenant-${i + 1}`;
    await prisma.tenant.upsert({
      where: { slug },
      update: { status: 'ACTIVE' },
      create: { name: `Bench Tenant ${i + 1}`, slug, plan: 'BUSINESS', status: 'ACTIVE' },
    });
  }
  const tenants = await prisma.tenant.findMany({ select: { id: true } });

  // Categories (platform-global: tenant_id NULL).
  const categoryRows = [];
  for (const name of CATEGORIES) {
    const row = await prisma.productCategory.upsert({
      where: { slug: slugify(name) },
      update: { is_active: true },
      create: { name, slug: slugify(name), is_active: true, tenant_id: null },
    });
    categoryRows.push(row);
  }

  // Vendors.
  const vendorIds = [];
  for (let i = 0; i < VENDOR_COUNT; i += 1) {
    const email = `bench-vendor-${i + 1}@bench.local`;
    const user = await prisma.user.upsert({
      where: { email },
      update: { account_status: 'ACTIVE' },
      create: {
        email,
        password_hash: 'bench-not-a-real-password',
        first_name: `Vendor${i + 1}`,
        last_name: 'Bench',
        role_id: vendorRole.id,
        account_status: 'ACTIVE',
        email_verified: true,
        tenant_id: tenant.id,
      },
    });
    vendorIds.push(user.id);
    await prisma.vendorProfile.upsert({
      where: { user_id: user.id },
      update: { is_verified: i % 2 === 0, vendor_type: i % 3 === 0 ? 'FOOD' : 'GENERAL' },
      create: {
        user_id: user.id,
        tenant_id: tenant.id,
        business_name: `${pick(BRANDS, i)} Trading Co.`,
        what_are_you_selling: 'Benchmark catalog goods and services',
        business_description: 'Synthetic vendor for performance benchmarking.',
        is_verified: i % 2 === 0,
        vendor_type: i % 3 === 0 ? 'FOOD' : 'GENERAL',
      },
    });
  }

  // Products — wipe prior bench rows first so re-runs stay idempotent.
  await prisma.product.deleteMany({ where: { vendor: { email: { contains: '@bench.local' } } } });
  const productTypes = ['PHYSICAL', 'PHYSICAL', 'PHYSICAL', 'DIGITAL', 'SERVICE'];
  const BATCH = 500;
  const createdIds = [];
  for (let start = 0; start < PRODUCT_COUNT; start += BATCH) {
    const rows = [];
    const end = Math.min(start + BATCH, PRODUCT_COUNT);
    for (let i = start; i < end; i += 1) {
      const noun = pick(NOUNS, i);
      const brand = pick(BRANDS, i * 7 + 3);
      const adj = pick(ADJECTIVES, i * 13 + 5);
      const name = `${brand} ${adj} ${noun} ${100 + i}`;
      const category = pick(categoryRows, i * 3 + 1);
      const price = Math.round((500 + ((i * 1373) % 4_950_000)) * 100) / 100;
      const rating = Math.round(((i % 50) / 10) * 100) / 100; // 0.0 – 4.9
      rows.push({
        tenant_id: pick(tenants, i).id,
        vendor_id: pick(vendorIds, i),
        category_id: category.id,
        name,
        slug: `${slugify(name)}-${i}`,
        description: `${adj} ${noun.toLowerCase()} from ${brand}. Reliable quality, fast delivery across Nigeria and worldwide. Model ${100 + i}.`,
        price,
        currency: 'NGN',
        status: 'ACTIVE',
        stock: 5 + (i % 500),
        images: { images: [`https://cdn.windelslife.com/bench/product-${i % 200}.webp`] },
        tags: [pick(TAG_POOL, i), pick(TAG_POOL, i + 2), pick(TAG_POOL, i + 5)],
        average_rating: rating,
        rating_count: i % 200,
        sales_count: (i * 11) % 5000,
        product_type: pick(productTypes, i),
      });
    }
    const created = await prisma.product.createMany({ data: rows, skipDuplicates: true });
    if (created.count !== rows.length) {
      console.warn(`Batch ${start}: requested ${rows.length}, inserted ${created.count}`);
    }
  }

  // Flash sales on a random subset.
  const saleProducts = await prisma.product.findMany({
    where: { vendor: { email: { contains: '@bench.local' } } },
    select: { id: true, price: true },
    orderBy: { id: 'asc' },
    take: FLASH_SALE_COUNT * 3,
  });
  const now = new Date();
  const saleRows = saleProducts.slice(0, FLASH_SALE_COUNT).map((p, i) => ({
    tenant_id: tenant.id,
    product_id: p.id,
    sale_price: Math.round(Number(p.price) * 0.85 * 100) / 100,
    original_price: Number(p.price),
    starts_at: new Date(now.getTime() - 60 * 60 * 1000),
    ends_at: new Date(now.getTime() + (12 + (i % 36)) * 60 * 60 * 1000),
    is_active: true,
  }));
  await prisma.flashSale.deleteMany({ where: { product_id: { in: saleRows.map((r) => r.product_id) } } });
  if (saleRows.length) await prisma.flashSale.createMany({ data: saleRows, skipDuplicates: true });

  const productTotal = await prisma.product.count({ where: { status: 'ACTIVE' } });
  console.log(`✅ Benchmark dataset ready. ACTIVE products now: ${productTotal}, flash sales: ${saleRows.length}, tenants: ${tenants.length}`);
}

main()
  .catch((err) => { console.error(err); process.exitCode = 1; })
  .finally(() => prisma.$disconnect());
