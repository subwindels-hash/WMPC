/**
 * Local development catalog seed — NOT production data, NOT a migration.
 *
 * A fresh `npm run db:local` database has the full 755-table schema and no
 * rows, so every search mode answers with an honest but empty result set. That
 * is correct behaviour and a useless demo. This script creates one vendor, a
 * small catalog across the product types the unified search covers, and real
 * GTIN/SKU barcodes — all through the SAME services the API uses (`register`,
 * `createCategory`, `createProduct`, `indexProductBarcode`, `indexProductImage`),
 * so what it produces is exactly what a vendor would produce, tenant scoping
 * and row-level security included.
 *
 * Run:  npx tsx --env-file=.env.local scripts/seed-search-demo.ts
 * Idempotent: re-running skips anything that already exists.
 *
 * `indexProductImage` fetches the product cover to compute its visual hash, so
 * the catalog points at locally generated demo artwork served by
 * `scripts/serve-demo-images.mjs` (port 5050). Start that first if you want
 * image search to have something to match; a failed fetch is logged, never
 * fatal — text and barcode search do not depend on the visual index.
 */
import { PrismaClient } from '@prisma/client';
import { register } from '../src/services/auth.service.js';
import { createCategory, createProduct } from '../src/services/product.service.js';
import { indexProductBarcode } from '../src/services/barcodeSearch.service.js';
import { indexProductImage } from '../src/services/imageSearch.service.js';
import { withTenantContext } from '../src/config/database.js';
import { prismaClientOptions } from '../src/config/prismaAdapter.js';

const SUPER = {
  tenantId: null,
  userId: null,
  platformRole: 'SUPER_ADMIN',
  tenantRole: 'SUPER_ADMIN',
  serviceIdentity: 'seed.searchDemo',
  requestId: 'seed-search-demo',
};

const prisma = new PrismaClient(prismaClientOptions());
const log = (...args) => console.log('[seed-search-demo]', ...args);

/**
 * Cover-artwork base URL. Loopback by default so `indexProductImage` can fetch
 * the bytes inside the sandbox; set DEMO_IMAGE_BASE_URL to the browser-facing
 * origin (a hosted preview proxy) when the storefront is viewed from outside —
 * `127.0.0.1` in a stored URL is the sandbox, not the shopper's machine.
 */
const IMAGE_BASE = (process.env.DEMO_IMAGE_BASE_URL || 'http://127.0.0.1:5050/demo').replace(/\/$/, '');

export const DEMO_VENDOR_EMAIL = 'demo.vendor@windels.test';
export const DEMO_VENDOR_PASSWORD = 'DemoVendor!2026';

const CATALOG = [
  {
    name: 'Ankara Two-Piece Set',
    description: 'Hand-tailored ankara two-piece set in premium cotton wax print. Made to order in Abuja.',
    price: 24500, currency: 'NGN', category: 'Fashion', stock: 12, productType: 'PHYSICAL',
    tags: ['ankara', 'african print', 'dress', 'tailored'],
    images: [`${IMAGE_BASE}/ankara.png`],
    barcodes: [{ code: '5901234123457', format: 'EAN_13' }],
  },
  {
    name: 'Adire Indigo Scarf',
    description: 'Locally dyed adire scarf, natural indigo on cotton. Each piece is unique.',
    price: 8500, currency: 'NGN', category: 'Fashion', stock: 30, productType: 'PHYSICAL',
    tags: ['adire', 'scarf', 'indigo', 'handmade'],
    images: [`${IMAGE_BASE}/adire.png`],
    barcodes: [{ code: '96385074', format: 'EAN_8' }],
  },
  {
    name: 'WMPC Steel Water Bottle 750ml',
    description: 'Double-walled stainless steel bottle, keeps drinks cold for 18 hours. Shown as out of stock so availability filters have something to filter.',
    price: 12.99, currency: 'USD', category: 'Home & Kitchen', stock: 0, productType: 'PHYSICAL',
    tags: ['bottle', 'steel', 'kitchen'],
    images: [`${IMAGE_BASE}/bottle.png`],
    barcodes: [{ code: 'WMPC-SKU-0042', format: 'CODE_128' }],
  },
  {
    name: 'Home Deep Cleaning (3-bedroom)',
    description: 'Professional deep cleaning for a 3-bedroom home in Abuja or Lagos. Two cleaners, four hours, products included.',
    price: 45000, currency: 'NGN', category: 'Professional services', stock: 8, productType: 'SERVICE',
    tags: ['cleaning', 'home service', 'abuja', 'lagos'],
    images: [`${IMAGE_BASE}/cleaning.png`],
  },
  {
    name: 'Plumbing Repair Visit',
    description: 'Licensed plumber: call-out plus the first hour of labour. Parts are quoted before any work starts.',
    price: 18000, currency: 'NGN', category: 'Professional services', stock: 15, productType: 'SERVICE',
    tags: ['plumber', 'repair', 'handyman'],
    images: [`${IMAGE_BASE}/plumber.png`],
  },
  {
    name: 'Learn Tailoring: Beginner Course',
    description: 'Six-week online tailoring course with live sessions, patterns and a graded final project.',
    price: 35000, currency: 'NGN', category: 'Learning', stock: 100, productType: 'COURSE',
    tags: ['course', 'tailoring', 'learning', 'online'],
    images: [`${IMAGE_BASE}/course.png`],
  },
  {
    name: 'Detty December Concert — Regular Ticket',
    description: 'One regular entry ticket, 20 December, Eko Convention Centre. E-ticket delivered instantly.',
    price: 15000, currency: 'NGN', category: 'Events', stock: 250, productType: 'EVENT_TICKET',
    tags: ['ticket', 'concert', 'event', 'december'],
    images: [`${IMAGE_BASE}/concert.png`],
  },
  {
    name: 'WMPC Seller Pro Membership (Monthly)',
    description: 'Monthly seller membership: storefront analytics, promoted listings and priority support.',
    price: 9900, currency: 'NGN', category: 'Plans', stock: 999, productType: 'SUBSCRIPTION',
    tags: ['membership', 'subscription', 'seller', 'plan'],
    images: [`${IMAGE_BASE}/membership.png`],
  },
];

async function ensureVendor() {
  const existing = await withTenantContext(SUPER, (tx) =>
    tx.user.findUnique({ where: { email: DEMO_VENDOR_EMAIL } }));
  if (existing) {
    log(`vendor already seeded (id ${existing.id})`);
    return existing;
  }
  await register({
    email: DEMO_VENDOR_EMAIL,
    password: DEMO_VENDOR_PASSWORD,
    firstName: 'Demo',
    lastName: 'Vendor',
    roleName: 'VENDOR',
    businessName: 'Windels Demo Store',
    whatAreYouSelling: 'Ankara fashion, home goods, cleaning and plumbing services, courses and event tickets',
    vendorType: 'GENERAL',
    countryCode: 'NG',
  });
  const created = await withTenantContext(SUPER, (tx) =>
    tx.user.findUnique({ where: { email: DEMO_VENDOR_EMAIL } }));
  log(`created vendor ${created.email} (id ${created.id})`);
  return created;
}

const categoryCache = new Map();
async function ensureCategory(name) {
  if (categoryCache.has(name)) return categoryCache.get(name);
  const found = await withTenantContext(SUPER, (tx) => tx.productCategory.findFirst({ where: { name } }));
  if (found) { categoryCache.set(name, found.id); return found.id; }
  const created = await createCategory(name);
  categoryCache.set(name, created.id);
  log(`created category "${name}" (id ${created.id})`);
  return created.id;
}

/**
 * Re-point existing demo listings at a new artwork origin WITHOUT recreating
 * them (`--update-images`). The visual index keeps the hash it already computed
 * from the bytes — only the stored URL changes, so a hosted browser can render
 * the covers while image search still matches.
 */
async function updateImageUrls() {
  let touched = 0;
  for (const item of CATALOG) {
    const slug = item.images[0].split('/').pop();
    const url = `${IMAGE_BASE}/${slug}`;
    // Read-then-write rather than a JSON path filter: the stored shape is
    // `{ images: string[], videos?: string[] }` and preserving `videos` matters.
    const product = await withTenantContext(SUPER, (tx) =>
      tx.product.findFirst({ where: { name: item.name }, select: { id: true, images: true } }));
    if (!product) continue;
    const current = product.images as { images?: string[]; videos?: string[] } | null;
    if ((current?.images ?? [])[0] === url) continue;
    await withTenantContext(SUPER, (tx) =>
      tx.product.update({
        where: { id: product.id },
        data: { images: { images: [url], videos: current?.videos ?? [] } },
      }));
    touched += 1;
  }
  log(`--update-images: repointed ${touched} listing(s) at ${IMAGE_BASE}`);
}

async function main() {
  if (process.argv.includes('--update-images')) {
    await updateImageUrls();
    await prisma.$disconnect();
    return;
  }
  const vendor = await ensureVendor();
  let createdCount = 0;

  for (const item of CATALOG) {
    const duplicate = await withTenantContext(SUPER, (tx) =>
      tx.product.findFirst({ where: { name: item.name, vendor_id: vendor.id } }));
    if (duplicate) { log(`skip existing product "${item.name}"`); continue; }

    const categoryId = await ensureCategory(item.category);
    const product = await createProduct({
      vendorId: vendor.id,
      name: item.name,
      description: item.description,
      price: item.price,
      currency: item.currency,
      categoryId,
      stock: item.stock,
      images: item.images,
      tags: item.tags,
      status: 'ACTIVE',
      productType: item.productType,
    });
    createdCount += 1;
    log(`created #${product.id} "${product.name}" (${product.product_type}, ${product.currency} ${product.price})`);

    for (const barcode of item.barcodes ?? []) {
      await indexProductBarcode(product.id, barcode.code, barcode.format);
      log(`  barcode ${barcode.format} ${barcode.code}`);
    }
    for (const image of item.images ?? []) {
      await indexProductImage(product.id, image).catch((error) => {
        log(`  visual index skipped for #${product.id}: ${error.message}`);
      });
    }
  }

  const totals = await withTenantContext(SUPER, async (tx) => ({
    products: await tx.product.count(),
    active: await tx.product.count({ where: { status: 'ACTIVE' } }),
    barcodes: await tx.productBarcode.count(),
    indexedImages: await tx.productVisualIndex.count(),
  }));
  log(`done — created ${createdCount} new products. Catalog now: ${JSON.stringify(totals)}`);
  log(`sign in as ${DEMO_VENDOR_EMAIL} / ${DEMO_VENDOR_PASSWORD} to manage these listings.`);
  await prisma.$disconnect();
}

main().catch(async (error) => {
  console.error('[seed-search-demo] failed:', error?.message ?? error);
  await prisma.$disconnect();
  process.exit(1);
});
