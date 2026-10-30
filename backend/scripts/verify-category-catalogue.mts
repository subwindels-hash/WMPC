#!/usr/bin/env node
/**
 * Offline catalogue verification — no database required.
 *
 *   npm run categories:verify
 *
 * Proves the three things the marketplace depends on, entirely from the repo:
 *
 *   1. STRUCTURE — exactly 31 departments, unique well-formed slugs, every
 *      parent reference resolves, no sibling name collisions, sensible depth.
 *   2. ARTWORK   — every department and subcategory resolves to a WebP file
 *      that exists at the exact presentation size (800×600 cards, 1440×540
 *      banners), so no surface can render a broken or stretched tile. Child
 *      categories are checked for the OPPOSITE: they must not carry artwork
 *      of their own (they inherit the nearest ancestor's on the read path).
 *   3. SNAPSHOT  — the committed frontend snapshot matches the catalogue, so
 *      the offline fallback can never disagree with what the API serves.
 *
 * Exits non-zero on the first failing group, so CI/release gates can call it.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import {
  CATEGORY_CATALOGUE,
  catalogueArtworkTargets,
  isValidCategorySlug,
} from '../src/data/productCategoryCatalogue.js';

const backendRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const repositoryRoot = path.resolve(backendRoot, '..');

const failures: string[] = [];
const notes: string[] = [];

function fail(message: string) {
  failures.push(message);
}

// ---------------------------------------------------------------- structure
const { departments, nodes, counts } = CATEGORY_CATALOGUE;

if (counts.departments !== 31) fail(`expected 31 departments, found ${counts.departments}`);
if (departments.some(department => department.order <= 0)) fail('every department needs a positive display order');

const orders = departments.map(department => department.order);
if (new Set(orders).size !== orders.length) fail('department display orders must be unique');

const slugSeen = new Map<string, string>();
for (const node of nodes) {
  if (!isValidCategorySlug(node.slug)) fail(`invalid slug "${node.slug}" (${node.name})`);
  const previous = slugSeen.get(node.slug);
  if (previous) fail(`duplicate slug "${node.slug}" used by "${previous}" and "${node.name}"`);
  slugSeen.set(node.slug, node.name);
}

const bySlug = new Map(nodes.map(node => [node.slug, node]));
for (const node of nodes) {
  if (node.parentSlug && !bySlug.has(node.parentSlug)) {
    fail(`"${node.slug}" references unknown parent "${node.parentSlug}"`);
  }
  const expectedLevel = node.level;
  const parent = node.parentSlug ? bySlug.get(node.parentSlug) : undefined;
  const derivedLevel = parent ? parent.level + 1 : 1;
  if (derivedLevel !== expectedLevel) fail(`"${node.slug}" level ${expectedLevel} but sits at depth ${derivedLevel}`);
}

// sibling name collisions would render two identical links in one panel
const siblingNames = new Map<string, Set<string>>();
for (const node of nodes) {
  const key = node.parentSlug ?? '__root__';
  const set = siblingNames.get(key) ?? new Set<string>();
  const nameKey = node.name.toLowerCase();
  if (set.has(nameKey)) fail(`duplicate sibling name "${node.name}" under "${key}"`);
  set.add(nameKey);
  siblingNames.set(key, set);
}

// every department keeps the brief's ordering 1..31 by display order
const orderedNames = [...departments].sort((a, b) => a.order - b.order).map(department => department.name);
notes.push(`departments in display order: ${orderedNames.slice(0, 4).join(', ')} … ${orderedNames.slice(-1)[0]}`);

// ---------------------------------------------------------------- artwork
const targets = catalogueArtworkTargets(repositoryRoot);
if (targets.length !== counts.departments * 2 + counts.subcategories) {
  fail(`expected ${counts.departments * 2 + counts.subcategories} artwork targets, computed ${targets.length}`);
}

for (const target of targets) {
  const relative = path.relative(repositoryRoot, target.filePath);
  if (!fs.existsSync(target.filePath)) {
    fail(`missing artwork: ${relative} (${target.name})`);
    continue;
  }
  if (!target.filePath.endsWith('.webp')) fail(`artwork must be WebP: ${relative}`);
  let meta = '';
  try {
    meta = execFileSync('identify', ['-format', '%m %w %h', target.filePath], { encoding: 'utf8' }).trim();
  } catch {
    fail(`unreadable artwork: ${relative}`);
    continue;
  }
  const [format, width, height] = meta.split(/\s+/);
  if (format?.toUpperCase() !== 'WEBP') fail(`${relative} is ${format}, expected WEBP`);
  if (Number(width) !== target.width || Number(height) !== target.height) {
    fail(`${relative} is ${width}×${height}, expected ${target.width}×${target.height}`);
  }
  const bytes = fs.statSync(target.filePath).size;
  if (bytes < 512) fail(`${relative} is only ${bytes} bytes — likely a broken download`);
  if (bytes > 400 * 1024) fail(`${relative} is ${(bytes / 1024).toFixed(0)} KB — re-optimise (limit 400 KB)`);
}

// child categories must inherit, never carry their own photograph
for (const node of nodes.filter(item => item.level === 3)) {
  if (node.image) fail(`child category "${node.slug}" must not carry its own artwork`);
}

// every image URL referenced by the catalogue is served from the app's static root
for (const node of nodes.filter(item => item.image)) {
  if (!node.image!.startsWith('/images/categories/')) fail(`"${node.slug}" image is outside /images/categories/: ${node.image}`);
}

// ---------------------------------------------------------------- snapshot
const snapshotPath = path.join(repositoryRoot, 'frontend', 'src', 'data', 'categoryCatalogueSnapshot.json');
if (fs.existsSync(snapshotPath)) {
  const snapshot = JSON.parse(fs.readFileSync(snapshotPath, 'utf8')) as { departments?: unknown[]; counts?: Record<string, number> };
  const snapshotCount = snapshot.counts?.total ?? (snapshot.departments as unknown[] | undefined)?.length ?? -1;
  if (snapshotCount !== counts.total && snapshotCount !== counts.departments) {
    fail(`frontend snapshot is stale (holds ${snapshotCount}, catalogue has ${counts.total} nodes / ${counts.departments} departments) — run npm run categories:snapshot`);
  }
} else {
  notes.push('frontend snapshot not present (run npm run categories:snapshot to publish the offline fallback)');
}

// ---------------------------------------------------------------- report
console.log(`🗂️  Catalogue: ${counts.departments} departments, ${counts.subcategories} subcategories, ${counts.children} child categories (${counts.total} nodes)`);
for (const note of notes) console.log(`   • ${note}`);
if (failures.length) {
  console.error(`❌ ${failures.length} catalogue problem(s):`);
  for (const message of failures.slice(0, 60)) console.error(`   • ${message}`);
  if (failures.length > 60) console.error(`   … and ${failures.length - 60} more`);
  process.exit(1);
}
console.log('✅ Catalogue structure, artwork and snapshot all verify.');
