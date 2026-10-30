#!/usr/bin/env node
/**
 * Publish the catalogue snapshot the web app uses as an offline fallback.
 *
 *   npm run categories:snapshot          # write frontend/src/data/categoryCatalogueSnapshot.json
 *   npm run categories:snapshot:check    # verify the committed snapshot matches
 *
 * The storefront is database-driven: every rail, mega-menu panel and filter
 * reads GET /products/categories. The snapshot exists only so that a cold
 * cache, a backend restart or an egress-restricted preview still renders the
 * department grid on /categories instead of an empty error panel — it is a
 * fallback, never the source of truth, and CI fails if it drifts.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CATEGORY_CATALOGUE } from '../src/data/productCategoryCatalogue.js';

const backendRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const repositoryRoot = path.resolve(backendRoot, '..');
const snapshotPath = path.join(repositoryRoot, 'frontend', 'src', 'data', 'categoryCatalogueSnapshot.json');

const snapshot = {
  generated_from: 'backend/src/data/productCategoryCatalogue.ts',
  note: 'Offline fallback for the /categories grid. The API remains the source of truth; regenerate with `npm run categories:snapshot`.',
  counts: CATEGORY_CATALOGUE.counts,
  departments: CATEGORY_CATALOGUE.departments.map(department => ({
    name: department.name,
    slug: department.slug,
    description: department.description,
    icon: department.icon,
    order: department.order,
    featured: department.featured,
    image: department.image,
    image_alt: department.imageAlt,
    banner: department.banner,
    landing_path: department.landingPath,
    seo_title: department.seoTitle,
    seo_description: department.seoDescription,
    subcategories: department.subcategories.map(sub => ({
      name: sub.name,
      slug: sub.slug,
      description: sub.description,
      icon: sub.icon,
      image: sub.image,
      landing_path: `/categories/${sub.slug}`,
      children: sub.children.map(child => ({ name: child.name, slug: child.slug, landing_path: `/categories/${child.slug}` })),
    })),
  })),
};

const serialised = `${JSON.stringify(snapshot, null, 2)}\n`;

if (process.argv.includes('--check')) {
  const existing = fs.existsSync(snapshotPath) ? fs.readFileSync(snapshotPath, 'utf8') : '';
  if (existing !== serialised) {
    console.error('❌ CHECK FAILED — frontend/src/data/categoryCatalogueSnapshot.json is out of date.');
    console.error('   Run `npm --prefix backend run categories:snapshot` and commit the result.');
    process.exit(1);
  }
  console.log('✅ CHECK PASSED — committed category snapshot matches the catalogue.');
  process.exit(0);
}

fs.mkdirSync(path.dirname(snapshotPath), { recursive: true });
fs.writeFileSync(snapshotPath, serialised);
console.log(`✅ Wrote ${path.relative(repositoryRoot, snapshotPath)} (${(serialised.length / 1024).toFixed(1)} KB, ${CATEGORY_CATALOGUE.counts.total} nodes)`);
