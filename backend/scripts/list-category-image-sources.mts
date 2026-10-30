#!/usr/bin/env node
/**
 * Produce the artwork request list for the 31-department catalogue.
 *
 *   npm run categories:images:needed
 *
 * Writes `tools/category-images/SOURCES_NEEDED.md` (grouped by department, with
 * the subject each file must show and the derivatives built from it) and
 * `tools/category-images/sources-needed.csv` (spreadsheet-friendly), then prints
 * how many of the 183 sources are already staged.
 *
 * The build step is `npm run categories:images`, which centre-crops every staged
 * source to WebP at the exact presentation size; `npm run categories:verify`
 * then gates structure, artwork and snapshot together.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  CATEGORY_BANNER_DIMENSIONS,
  CATEGORY_CARD_DIMENSIONS,
  CATEGORY_CATALOGUE,
} from '../src/data/productCategoryCatalogue.js';

const backendRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const repositoryRoot = path.resolve(backendRoot, '..');
const stagingDir = path.join(repositoryRoot, 'tools', 'category-images', 'raw');
const outDir = path.join(repositoryRoot, 'tools', 'category-images');

const IMAGE_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp'];

function stagedFilename(slug: string): string | null {
  if (!fs.existsSync(stagingDir)) return null;
  for (const entry of fs.readdirSync(stagingDir)) {
    if (IMAGE_EXTENSIONS.includes(path.extname(entry).toLowerCase()) && entry.replace(/\.[^.]+$/, '') === slug) return entry;
  }
  return null;
}

interface SourceRequest {
  slug: string;
  name: string;
  department: string;
  level: 1 | 2;
  subject: string;
  derivatives: string;
  staged: string | null;
}

const requests: SourceRequest[] = [];
for (const department of CATEGORY_CATALOGUE.departments) {
  requests.push({
    slug: department.slug,
    name: department.name,
    department: department.name,
    level: 1,
    subject: department.description ?? department.name,
    derivatives: `${department.slug}/department.webp (${CATEGORY_CARD_DIMENSIONS.width}×${CATEGORY_CARD_DIMENSIONS.height}) + ${department.slug}/banner.webp (${CATEGORY_BANNER_DIMENSIONS.width}×${CATEGORY_BANNER_DIMENSIONS.height})`,
    staged: stagedFilename(department.slug),
  });
  for (const sub of department.subcategories) {
    requests.push({
      slug: sub.slug,
      name: sub.name,
      department: department.name,
      level: 2,
      subject: sub.description ?? `${sub.name} — ${department.name}`,
      derivatives: `${department.slug}/${sub.slug}.webp (${CATEGORY_CARD_DIMENSIONS.width}×${CATEGORY_CARD_DIMENSIONS.height})`,
      staged: stagedFilename(sub.slug),
    });
  }
}

const missing = requests.filter(request => !request.staged);
const stagedCount = requests.length - missing.length;

// ------------------------------------------------------------------ markdown
const card = `${CATEGORY_CARD_DIMENSIONS.width}×${CATEGORY_CARD_DIMENSIONS.height}`;
const banner = `${CATEGORY_BANNER_DIMENSIONS.width}×${CATEGORY_BANNER_DIMENSIONS.height}`;

const markdown = `# Category artwork — sources needed

${requests.length} source images produce the ${CATEGORY_CATALOGUE.counts.departments * 2 + CATEGORY_CATALOGUE.counts.subcategories} committed artwork files
(${CATEGORY_CATALOGUE.counts.departments} department cards + ${CATEGORY_CATALOGUE.counts.departments} landing banners + ${CATEGORY_CATALOGUE.counts.subcategories} subcategory cards).

**Staged now:** ${stagedCount} · **Still needed:** ${missing.length}

## How to supply them

1. Put one image per row below in \`tools/category-images/raw/\` (git-ignored), named exactly
   \`<slug>.jpg\`, \`<slug>.png\` or \`<slug>.webp\` — the slug in the first column.
2. Run \`npm --prefix backend run categories:images\` — each source is cover-cropped (never
   stretched) to WebP at the presentation size and recorded in
   \`tools/category-images/artwork-manifest.json\` with its source, licence and hash.
3. Run \`npm --prefix backend run categories:verify\` — fails until every target exists, is WebP,
   is exactly ${card} (cards) or ${banner} (banners) and is between 512 B and 400 KB.

## Source requirements

- Cards: at least ${card}, ideally 1600×1200 or larger. Subject centred, no text baked in,
  no watermark, no border.
- Banners: built from the department's own source, so a department image with headroom at the
  top and bottom crops best at ${banner}.
- Licence: anything you hold rights to. Record the licence per file in the manifest if it is
  not your own photography (the build script keeps a \`licence\` field for this).
- One subject per category — a generic "shopping" photo reused across departments is exactly
  what this catalogue avoids.

Child categories (tier 3, ${CATEGORY_CATALOGUE.counts.children} of them) need **no** artwork: they render as text chips and inherit the
nearest ancestor's photograph through \`resolveCategoryImage()\`.

## Requests by department

`;

let currentDepartment = '';
let tableOpen = false;
const lines: string[] = [];
for (const request of requests) {
  if (request.department !== currentDepartment) {
    if (tableOpen) lines.push('');
    currentDepartment = request.department;
    lines.push(`### ${currentDepartment}`, '');
    lines.push('| Staged | Slug (filename) | Category | Tier | Subject to show | Builds |');
    lines.push('| --- | --- | --- | --- | --- | --- |');
    tableOpen = true;
  }
  lines.push(`| ${request.staged ? `✅ \`${request.staged}\`` : '❌'} | \`${request.slug}\` | ${request.name} | ${request.level === 1 ? 'Department' : 'Subcategory'} | ${request.subject.replace(/\|/g, '\\|')} | \`${request.derivatives}\` |`);
}
lines.push('');

fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'SOURCES_NEEDED.md'), markdown + lines.join('\n'));

// ----------------------------------------------------------------------- csv
const csv = [
  'slug,filename,name,department,tier,subject,derivative_files,staged',
  ...requests.map(request => [
    request.slug,
    `${request.slug}.jpg`,
    request.name,
    request.department,
    request.level === 1 ? 'department' : 'subcategory',
    `"${request.subject.replace(/"/g, '""')}"`,
    request.derivatives,
    request.staged ?? '',
  ].join(',')),
].join('\n');
fs.writeFileSync(path.join(outDir, 'sources-needed.csv'), `${csv}\n`);

console.log(`📋 ${requests.length} source images needed (${stagedCount} staged, ${missing.length} outstanding)`);
console.log(`   wrote ${path.relative(repositoryRoot, path.join(outDir, 'SOURCES_NEEDED.md'))}`);
console.log(`   wrote ${path.relative(repositoryRoot, path.join(outDir, 'sources-needed.csv'))}`);
if (missing.length) {
  const byDepartment = new Map<string, number>();
  for (const request of missing) byDepartment.set(request.department, (byDepartment.get(request.department) ?? 0) + 1);
  console.log('   outstanding by department:');
  for (const [department, count] of byDepartment) console.log(`     • ${department}: ${count}`);
}
