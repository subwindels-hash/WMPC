#!/usr/bin/env node
/**
 * Load (or repair) the 31-department marketplace catalogue on its own.
 *
 *   npm run db:seed:categories            # fill: create what is missing, complete empty columns
 *   npm run db:seed:categories -- --force # rewrite catalogue-owned columns on every row
 *
 * Idempotent and slug-keyed, so it is safe on a live database: nothing is
 * deleted, no product's `category_id` is touched, a category an operator
 * deactivated stays deactivated, and legacy rows are adopted rather than
 * duplicated (`food-drinks` → `grocery-food`). Run
 * `npm run categories:verify` afterwards to prove every category resolves to
 * artwork that exists on disk.
 */
import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../src/config/prismaAdapter.js';
import { syncCategoryCatalogue } from '../src/services/categoryCatalogue.service.js';
import { CATEGORY_CATALOGUE } from '../src/data/productCategoryCatalogue.js';

const prisma = new PrismaClient(prismaClientOptions());
const mode = process.argv.includes('--force') ? 'force' as const : 'fill' as const;

console.log(`🗂️  Syncing the WMPC category catalogue (${mode} mode)…`);
console.log(`   declared: ${CATEGORY_CATALOGUE.counts.departments} departments, ${CATEGORY_CATALOGUE.counts.subcategories} subcategories, ${CATEGORY_CATALOGUE.counts.children} child categories`);

const report = await syncCategoryCatalogue({ client: prisma, mode });

console.log(`   created ${report.created}, updated ${report.updated}, unchanged ${report.unchanged}`);
if (report.adopted.length) {
  console.log(`   adopted legacy rows:`);
  for (const adoption of report.adopted) console.log(`     • ${adoption}`);
}
console.log(`✅ product_categories now holds the ${report.total}-node catalogue.`);

await prisma.$disconnect();
