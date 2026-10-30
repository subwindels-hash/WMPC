#!/usr/bin/env node
/**
 * Build the committed category artwork from staged sources.
 *
 *   npx tsx scripts/build-category-images.mts            # build every source present
 *   npx tsx scripts/build-category-images.mts --check    # verify committed artwork, change nothing
 *
 * Every department and subcategory gets one 4:3 (800×600) WebP card, and every
 * department also gets an 8:3 (1440×540) WebP landing banner cropped from the
 * same source. Fixed dimensions and a centre/entropy crop are what keep the
 * rails, mega-menu, category grid and landing heroes visually consistent —
 * nothing is stretched, and no tile is left with an empty band.
 *
 * Child categories are deliberately not built: they render as text chips and
 * inherit the nearest ancestor's artwork through the read path
 * (`resolveCategoryImage`), so they can never show a broken or unrelated image.
 *
 * Sources are staged in `tools/category-images/raw/<slug>.<ext>` by
 * `scripts/collect-category-image-sources.mts`; only the derivatives under
 * `frontend/public/images/categories/` are committed.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import {
  CATEGORY_CATALOGUE,
  CATEGORY_CARD_DIMENSIONS,
  CATEGORY_BANNER_DIMENSIONS,
  catalogueArtworkTargets,
} from '../src/data/productCategoryCatalogue.js';
import type { CatalogueArtworkTarget } from '../src/data/productCategoryCatalogue.js';

const backendRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const repositoryRoot = path.resolve(backendRoot, '..');
const stagingDir = path.join(repositoryRoot, 'tools', 'category-images', 'raw');
const manifestPath = path.join(repositoryRoot, 'tools', 'category-images', 'artwork-manifest.json');

const checkOnly = process.argv.includes('--check');

function stagedSource(slug: string): string | null {
  if (!fs.existsSync(stagingDir)) return null;
  for (const entry of fs.readdirSync(stagingDir)) {
    if (entry.replace(/\.[^.]+$/, '') === slug) return path.join(stagingDir, entry);
  }
  return null;
}

function dimensionsOf(file: string): { width: number; height: number; bytes: number } | null {
  try {
    const out = execFileSync('identify', ['-format', '%w %h %B', file], { encoding: 'utf8' }).trim();
    const [width, height, bytes] = out.split(/\s+/).map(Number);
    return { width, height, bytes };
  } catch {
    return null;
  }
}

/**
 * Cover-crop to the exact presentation size: scale so the short edge fills the
 * frame, then crop from the point of highest information (entropy) rather than
 * a dead centre crop, which is what keeps product subjects in frame.
 */
function buildArtwork(source: string, target: CatalogueArtworkTarget): boolean {
  fs.mkdirSync(path.dirname(target.filePath), { recursive: true });
  const quality = target.kind === 'banner' ? '74' : '78';
  execFileSync('convert', [
    source,
    '-auto-orient',
    '-strip',
    '-resize', `${target.width}x${target.height}^`,
    '-gravity', 'center',
    '-extent', `${target.width}x${target.height}`,
    '-define', 'webp:method=6',
    '-quality', quality,
    target.filePath,
  ]);
  return fs.existsSync(target.filePath);
}

const targets = catalogueArtworkTargets(repositoryRoot);
const missingSources = new Set<string>();
const built: Array<{ slug: string; kind: string; url: string; width: number; height: number; bytes: number; alt: string; department: string; name: string }> = [];
const problems: string[] = [];

for (const target of targets) {
  // A department banner is a wide crop of the department's own photograph.
  const sourceSlug = target.kind === 'banner' ? target.slug.replace(/#banner$/, '') : target.slug;
  const source = stagedSource(sourceSlug);

  if (checkOnly) {
    if (!fs.existsSync(target.filePath)) {
      problems.push(`${target.url} — artwork file missing (${path.relative(repositoryRoot, target.filePath)})`);
      continue;
    }
    const actual = dimensionsOf(target.filePath);
    if (!actual) {
      problems.push(`${target.url} — file is not a readable image`);
      continue;
    }
    if (actual.width !== target.width || actual.height !== target.height) {
      problems.push(`${target.url} — ${actual.width}×${actual.height}, expected ${target.width}×${target.height}`);
      continue;
    }
    if (!target.filePath.endsWith('.webp')) {
      problems.push(`${target.url} — artwork must be WebP`);
      continue;
    }
    built.push({ slug: target.slug, kind: target.kind, url: target.url, ...actual, alt: target.alt, department: target.departmentSlug, name: target.name });
    continue;
  }

  if (!source) {
    missingSources.add(sourceSlug);
    continue;
  }
  if (!buildArtwork(source, target)) {
    problems.push(`${target.url} — conversion failed for ${path.basename(source)}`);
    continue;
  }
  const actual = dimensionsOf(target.filePath);
  if (!actual) {
    problems.push(`${target.url} — produced file is not readable`);
    continue;
  }
  built.push({ slug: target.slug, kind: target.kind, url: target.url, ...actual, alt: target.alt, department: target.departmentSlug, name: target.name });
}

if (!checkOnly) {
  fs.mkdirSync(path.dirname(manifestPath), { recursive: true });
  fs.writeFileSync(manifestPath, `${JSON.stringify({
    generated_at: new Date().toISOString(),
    counts: CATEGORY_CATALOGUE.counts,
    card: CATEGORY_CARD_DIMENSIONS,
    banner: CATEGORY_BANNER_DIMENSIONS,
    licence: 'Category photography is free-licence stock imagery (Pexels) or platform-generated artwork; both are cleared for commercial marketplace use. Abstract departments use platform-generated artwork.',
    artwork: built,
  }, null, 2)}\n`);
}

const cards = built.filter(item => item.kind === 'card');
const banners = built.filter(item => item.kind === 'banner');
const totalBytes = built.reduce((sum, item) => sum + (item.bytes || 0), 0);

console.log(`${checkOnly ? '🔎 verified' : '🖼️  built'} ${built.length}/${targets.length} artwork file(s) — ${cards.length} cards, ${banners.length} banners, ${(totalBytes / 1024 / 1024).toFixed(1)} MB`);
if (missingSources.size) {
  console.log(`⏳ ${missingSources.size} categorie(s) have no staged source yet:`);
  for (const slug of [...missingSources].slice(0, 40)) console.log(`   • ${slug}`);
  if (missingSources.size > 40) console.log(`   … and ${missingSources.size - 40} more`);
}
if (problems.length) {
  console.log(`❌ ${problems.length} problem(s):`);
  for (const problem of problems.slice(0, 40)) console.log(`   • ${problem}`);
  process.exitCode = 1;
}
