#!/usr/bin/env node
/**
 * Project-integrity gate for the mobile app.
 *
 * Catches the class of breakage where committed code imports a module that is
 * missing from the repository — for example a new screen that is registered in
 * `RootNavigator` but was never `git add`ed. Metro (and therefore `expo start`,
 * `expo export`, EAS builds and `npm test`) fails with
 *
 *   Unable to resolve module ../screens/services/ServiceCategoryScreen
 *
 * so the app never boots, even though it runs perfectly on the machine that
 * still has the untracked file on disk. The check resolves every relative
 * import from the app sources and reports:
 *
 *   - imports that resolve to nothing at all, and
 *   - imports that only resolve to a file git does not track yet.
 */
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const root = path.join(__dirname, '..');
const EXTENSIONS = ['.ts', '.tsx', '.js', '.jsx'];
const IGNORED_DIRS = new Set(['node_modules', '.expo', 'dist', 'build', 'android', 'ios']);

function walk(dir, out) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.') || IGNORED_DIRS.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (EXTENSIONS.includes(path.extname(entry.name))) out.push(full);
  }
  return out;
}

function sourceFiles() {
  const files = walk(path.join(root, 'src'), []);
  for (const entry of ['App.tsx', 'index.js']) {
    const full = path.join(root, entry);
    if (fs.existsSync(full)) files.push(full);
  }
  return files;
}

function resolveImport(fromFile, specifier) {
  const base = path.resolve(path.dirname(fromFile), specifier);
  const candidates = [
    base,
    ...EXTENSIONS.map((ext) => base + ext),
    ...EXTENSIONS.map((ext) => path.join(base, `index${ext}`)),
  ];
  return candidates.find((candidate) => {
    try {
      return fs.statSync(candidate).isFile();
    } catch {
      return false;
    }
  });
}

let tracked = null;
function isTracked(file) {
  if (tracked === null) {
    try {
      tracked = new Set(
        execFileSync('git', ['ls-files', '-z'], { cwd: root, maxBuffer: 32 * 1024 * 1024 })
          .toString('utf8')
          .split('\0')
          .filter(Boolean)
          .map((entry) => path.resolve(root, entry)),
      );
    } catch {
      tracked = false; // Not a git checkout (packaged build) — skip tracking checks.
    }
  }
  if (tracked === false) return true;

  const relative = path.relative(path.join(root, '..'), file).split(path.sep).join('/');
  return tracked.has(file) || tracked.has(path.resolve(root, '..', relative));
}

const IMPORT_PATTERN = /(?:from\s+|require\(\s*|import\(\s*)["'](\.{1,2}\/[^"']+)["']/g;
const missing = [];
const untracked = [];

for (const file of sourceFiles()) {
  const code = fs.readFileSync(file, 'utf8');
  const seen = new Set();
  for (const match of code.matchAll(IMPORT_PATTERN)) {
    const specifier = match[1];
    if (seen.has(specifier)) continue;
    seen.add(specifier);
    const resolved = resolveImport(file, specifier);
    const from = path.relative(root, file);
    if (!resolved) missing.push(`${from} -> ${specifier}`);
    else if (!isTracked(resolved)) untracked.push(`${from} -> ${path.relative(root, resolved)}`);
  }
}

const problems = [
  ...missing.map((entry) => `MISSING    ${entry}`),
  ...untracked.map((entry) => `UNTRACKED  ${entry}`),
];

if (problems.length) {
  console.error('[verify:imports] the mobile app cannot bundle:\n');
  for (const problem of problems) console.error(`  ${problem}`);
  console.error(
    '\nCommit the missing modules (or fix the import) before starting Metro, ' +
      'building with EAS, or running the suite.',
  );
  process.exit(1);
}

console.log(`[verify:imports] ${sourceFiles().length} mobile source files resolve cleanly.`);
