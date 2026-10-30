#!/usr/bin/env node
/**
 * Collect category artwork sources into the staging directory.
 *
 * Artwork is acquired with the agent image-search tool (and the image
 * generator for abstract departments), which writes into `image-search/` at
 * the repository root using a slug derived from the search query. Every query
 * is prefixed with the category slug, so this script can match each downloaded
 * file back to the catalogue node it belongs to and keep the single best
 * candidate for it (largest pixel area — thumbnails and broken downloads are
 * discarded automatically).
 *
 *   npx tsx scripts/collect-category-image-sources.mts            # collect, keep sources
 *   npx tsx scripts/collect-category-image-sources.mts --clean    # also empty image-search/
 *
 * Staged sources land in `tools/category-images/raw/<slug>.<ext>`;
 * `scripts/build-category-images.mts` turns them into the committed WebP
 * artwork. Sources are NOT committed — only the optimised derivatives are.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { CATEGORY_CATALOGUE } from '../src/data/productCategoryCatalogue.js';

const backendRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const repositoryRoot = path.resolve(backendRoot, '..');
const searchDir = path.join(repositoryRoot, 'image-search');
const stagingDir = path.join(repositoryRoot, 'tools', 'category-images', 'raw');

/** Slugs that need a source photograph: every department and every subcategory. */
const wanted = new Map<string, string>();
for (const department of CATEGORY_CATALOGUE.departments) {
  wanted.set(department.slug, department.name);
  for (const sub of department.subcategories) wanted.set(sub.slug, sub.name);
}

function pixelArea(file: string): number {
  try {
    const out = execFileSync('identify', ['-format', '%w %h', file], { encoding: 'utf8' }).trim();
    const [width, height] = out.split(/\s+/).map(Number);
    if (!Number.isFinite(width) || !Number.isFinite(height)) return 0;
    return width * height;
  } catch {
    return 0; // undecodable download — never selected
  }
}

/** Longest catalogue slug that the download filename starts with. */
function matchSlug(filename: string): string | null {
  const lower = filename.toLowerCase();
  let best: string | null = null;
  for (const slug of wanted.keys()) {
    if (lower.startsWith(slug) && (!best || slug.length > best.length)) best = slug;
  }
  return best;
}

if (!fs.existsSync(searchDir)) {
  console.log(`No ${path.relative(repositoryRoot, searchDir)} directory — nothing to collect.`);
  process.exit(0);
}
fs.mkdirSync(stagingDir, { recursive: true });

const chosen = new Map<string, { file: string; area: number }>();
const unmatched: string[] = [];

for (const entry of fs.readdirSync(searchDir)) {
  const full = path.join(searchDir, entry);
  if (!fs.statSync(full).isFile()) continue;
  const slug = matchSlug(entry);
  if (!slug) {
    unmatched.push(entry);
    continue;
  }
  const area = pixelArea(full);
  if (area === 0) continue;
  const current = chosen.get(slug);
  if (!current || area > current.area) chosen.set(slug, { file: full, area });
}

let staged = 0;
for (const [slug, candidate] of chosen) {
  const ext = path.extname(candidate.file).toLowerCase() || '.jpg';
  const destination = path.join(stagingDir, `${slug}${ext}`);
  // Keep the largest candidate for this slug even across repeated runs, and
  // drop any older staging file for the same slug with a different extension.
  for (const existing of fs.readdirSync(stagingDir)) {
    if (existing.startsWith(`${slug}.`) && path.join(stagingDir, existing) !== destination) {
      const existingArea = pixelArea(path.join(stagingDir, existing));
      if (existingArea > candidate.area) {
        fs.rmSync(destination, { force: true });
        continue;
      }
      fs.rmSync(path.join(stagingDir, existing), { force: true });
    }
  }
  if (!fs.existsSync(destination)) {
    fs.copyFileSync(candidate.file, destination);
    staged += 1;
  }
}

if (process.argv.includes('--clean')) {
  fs.rmSync(searchDir, { recursive: true, force: true });
}

const have = new Set(
  fs.readdirSync(stagingDir).map(file => file.replace(/\.[^.]+$/, '')),
);
const missing = [...wanted.keys()].filter(slug => !have.has(slug));

console.log(`✅ staged ${staged} new source image(s) into tools/category-images/raw/`);
console.log(`   sources present: ${have.size}/${wanted.size}`);
if (unmatched.length) console.log(`   ⚠ ${unmatched.length} download(s) matched no catalogue slug: ${unmatched.slice(0, 5).join(', ')}${unmatched.length > 5 ? '…' : ''}`);
if (missing.length) {
  console.log(`   ⏳ still missing ${missing.length}:`);
  for (const slug of missing) console.log(`      • ${slug} — ${wanted.get(slug)}`);
}
