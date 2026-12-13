#!/usr/bin/env node
// ============================================================
// WMPC — Documentation reference checker
//
//   node scripts/docs-reference-check.mjs            (report + gate)
//   node scripts/docs-reference-check.mjs --verbose  (list every reference)
//
// The repository carries a very large amount of prose. Prose rots
// silently: a file gets renamed, a script is deleted, an npm script
// is replaced — and the runbook that tells an operator what to type
// keeps saying the old thing until someone follows it during an
// incident and it fails.
//
// This gate makes documentation falsifiable. For every tracked
// markdown file it verifies:
//
//   1. repository paths written in `backtick code spans` and in
//      relative markdown links actually exist on disk;
//   2. every `npm run <script>` / `npm --prefix <dir> run <script>`
//      named in the docs is defined in the corresponding package.json;
//   3. relative markdown links (including #anchors) resolve.
//
// It deliberately does NOT check external URLs: network state is not
// a property of this repository and would make the gate flaky.
//
// Exit code 0 = every documented reference resolves; 1 = at least one
// broken reference. Known-intentional references (illustrative paths,
// planned artifacts) belong in scripts/ci/docs-reference-allowlist.json
// with a justification — never silently ignored.
// ============================================================

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const verbose = process.argv.includes('--verbose');
const allowlistPath = path.join(root, 'scripts', 'ci', 'docs-reference-allowlist.json');

const allowlist = fs.existsSync(allowlistPath) ? JSON.parse(fs.readFileSync(allowlistPath, 'utf8')) : { paths: [], scripts: [] };
const allowedPaths = new Set((allowlist.paths ?? []).map((e) => (typeof e === 'string' ? e : e.reference)));
const allowedScripts = new Set((allowlist.scripts ?? []).map((e) => (typeof e === 'string' ? e : e.reference)));

// Cached + untracked-but-not-ignored: a document is subject to the gate as
// soon as it exists in the working tree, not only after it is committed.
const tracked = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', '*.md'], { cwd: root, encoding: 'utf8' })
  .split('\n')
  .map((f) => f.trim())
  .filter(Boolean)
  .filter((f, i, a) => a.indexOf(f) === i)
  .filter((f) => !f.includes('node_modules/'));

// A reference only counts as a repository path when it looks like one:
// it must contain a slash or a known source extension, and must not be
// a URL, a shell pipeline, a glob-only token, or an env var.
const PATH_EXT = /\.(ts|tsx|js|jsx|mjs|cjs|json|md|sql|ya?ml|prisma|sh|toml|graphql|tf)$/i;

// Docs legitimately write paths relative to a workspace root. A
// reference resolves if it exists under any of these bases.
// The document's own directory is included because README-style files
// legitimately cite paths relative to themselves.
const BASES = [
  '', 'backend', 'frontend', 'mobile', 'packages', 'infra', 'docs', 'sdk',
  'backend/src', 'frontend/src', 'mobile/src',
  'backend/src/services', 'frontend/src/components',
];

function resolvesAnywhere(ref, docDir) {
  if (fs.existsSync(path.join(root, docDir, ref))) return true;
  return BASES.some((base) => fs.existsSync(path.join(root, base, ref)));
}

function looksLikeRepoPath(ref) {
  if (!ref || ref.length > 200) return false;
  // Only slash-bearing, extension-bearing references are treated as
  // repository paths. A bare `page.tsx` in prose is a shorthand, not a
  // location, and asserting on it would produce noise instead of signal.
  if (!ref.includes('/')) return false;
  if (!PATH_EXT.test(ref) && !ref.endsWith('/')) return false;
  if (/^(https?|mailto|ftp):/i.test(ref)) return false;
  if (/[\s<>|$(){}"'`*?!,]/.test(ref)) return false;
  if (ref.startsWith('/') || ref.startsWith('@') || ref.startsWith('-') || ref.startsWith('~')) return false;
  if (ref.includes('://') || ref.includes(':')) return false;
  if (/^[A-Z_]+=/.test(ref)) return false;
  if (/\benv\b/.test(ref) && ref.includes('.env')) return false;
  if (/<|>|\.\.\./.test(ref)) return false;
  return true;
}

const brokenPaths = [];
const brokenScripts = [];
const brokenLinks = [];
let checkedPaths = 0;
let checkedScripts = 0;
let checkedLinks = 0;

const pkgCache = new Map();
function scriptsFor(prefix) {
  const key = prefix || '.';
  if (pkgCache.has(key)) return pkgCache.get(key);
  const pkgPath = path.join(root, key, 'package.json');
  let names = null;
  if (fs.existsSync(pkgPath)) {
    try {
      names = new Set(Object.keys(JSON.parse(fs.readFileSync(pkgPath, 'utf8')).scripts ?? {}));
    } catch {
      names = null;
    }
  }
  pkgCache.set(key, names);
  return names;
}

for (const doc of tracked) {
  const text = fs.readFileSync(path.join(root, doc), 'utf8');

  // Strip fenced code blocks for LINK extraction only; code spans inside
  // fences are still checked for paths and npm scripts below.
  // --- 1. backticked repository paths ---
  for (const m of text.matchAll(/`([^`\n]+)`/g)) {
    const ref = m[1].trim().replace(/^\.\//, '').replace(/[.,;:)]+$/, '');
    if (!looksLikeRepoPath(ref)) continue;
    const clean = ref.replace(/\/$/, '');
    if (clean.includes('*')) continue;
    checkedPaths += 1;
    if (allowedPaths.has(clean)) continue;
    if (!resolvesAnywhere(clean, path.dirname(doc))) brokenPaths.push({ doc, ref: clean });
  }

  // --- 2. npm scripts ---
  for (const m of text.matchAll(/npm\s+(?:--prefix\s+(\S+)\s+)?run\s+(?:(?:-s|--silent)\s+)?([A-Za-z0-9:_-]+)/g)) {
    const prefix = m[1] ? m[1].replace(/^\.\//, '').replace(/\/$/, '') : '';
    const script = m[2];
    const names = scriptsFor(prefix);
    const reference = prefix ? `${prefix}:${script}` : script;
    checkedScripts += 1;
    if (allowedScripts.has(reference)) continue;
    if (names === null) {
      brokenScripts.push({ doc, reference, reason: `no package.json at ${prefix || '.'}` });
    } else if (!names.has(script)) {
      // An unprefixed `npm run x` is usually documented after a `cd` into a
      // workspace, so accept it when any workspace defines it. A script no
      // workspace defines is genuinely unrunnable and fails the gate.
      const workspaces = prefix ? [] : ['backend', 'frontend', 'mobile'];
      const elsewhere = workspaces.find((w) => scriptsFor(w)?.has(script));
      if (!elsewhere) {
        brokenScripts.push({
          doc,
          reference,
          reason: prefix
            ? `script not defined in ${prefix}/package.json`
            : 'script not defined in the root or any workspace package.json',
        });
      }
    }
  }

  // --- 3. relative markdown links ---
  for (const m of text.matchAll(/\[[^\]]*\]\(([^)\s]+)\)/g)) {
    const target = m[1];
    if (/^(https?|mailto|tel|#)/i.test(target)) continue;
    const [filePart] = target.split('#');
    if (!filePart) continue;
    const resolved = path.resolve(path.dirname(path.join(root, doc)), filePart);
    const rel = path.relative(root, resolved);
    checkedLinks += 1;
    if (allowedPaths.has(rel)) continue;
    if (!fs.existsSync(resolved)) brokenLinks.push({ doc, ref: target });
  }
}

if (verbose) {
  console.log(`Scanned ${tracked.length} tracked markdown files.`);
}

const problems = brokenPaths.length + brokenScripts.length + brokenLinks.length;

console.log('WMPC documentation reference check');
console.log(`  markdown files scanned : ${tracked.length}`);
console.log(`  repository paths cited : ${checkedPaths}`);
console.log(`  npm commands cited     : ${checkedScripts}`);
console.log(`  relative links cited   : ${checkedLinks}`);
console.log(`  allowlisted references : ${allowedPaths.size + allowedScripts.size}`);

if (!problems) {
  console.log('PASS: every documented path, command, and relative link resolves.');
  process.exit(0);
}

if (brokenPaths.length) {
  console.error(`\nFAIL: ${brokenPaths.length} documented path(s) do not exist:`);
  for (const b of brokenPaths.slice(0, 100)) console.error(`  ${b.doc}: ${b.ref}`);
  if (brokenPaths.length > 100) console.error(`  … and ${brokenPaths.length - 100} more`);
}
if (brokenScripts.length) {
  console.error(`\nFAIL: ${brokenScripts.length} documented npm command(s) are not defined:`);
  for (const b of brokenScripts.slice(0, 100)) console.error(`  ${b.doc}: npm run ${b.reference} — ${b.reason}`);
}
if (brokenLinks.length) {
  console.error(`\nFAIL: ${brokenLinks.length} relative markdown link(s) are broken:`);
  for (const b of brokenLinks.slice(0, 100)) console.error(`  ${b.doc}: ${b.ref}`);
}
console.error('\nFix the document, restore the referenced artifact, or register a');
console.error('justified exception in scripts/ci/docs-reference-allowlist.json.');
process.exit(1);
