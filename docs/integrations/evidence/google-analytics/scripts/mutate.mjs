#!/usr/bin/env node
// Deliberate-break ("mutation") check for the Google Analytics tests.
//
//   node docs/integrations/evidence/google-analytics/scripts/mutate.mjs <package dir> <spec.json>
//
// <package dir> is `backend` or `frontend` (it must contain node_modules).
// The spec is an array of { name, file, find, replace, tests[] }.
//
// For each entry the tool makes ONE change to ONE source file (the `find`
// text must occur exactly once, otherwise the entry is reported as SKIP and
// counted as not caught), runs the listed test files, and puts the file back
// exactly as it was. A change is "caught" when at least one test fails. A
// change that survives means the tests would not notice that defect.
//
// The source tree is restored after every entry, and again on exit.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const [packageDir, specFile] = process.argv.slice(2);
if (!packageDir || !specFile) {
  console.error('usage: mutate.mjs <package dir> <spec.json>');
  process.exit(2);
}
const root = path.resolve(packageDir);
const spec = JSON.parse(fs.readFileSync(path.resolve(specFile), 'utf8'));
const vitest = path.join(root, 'node_modules', '.bin', 'vitest');
if (!fs.existsSync(vitest)) {
  console.error(`no vitest in ${root}/node_modules — run npm ci there first`);
  process.exit(2);
}

let restore = null;
const putBack = () => { if (restore) { fs.writeFileSync(restore.file, restore.original); restore = null; } };
process.on('exit', putBack);
process.on('SIGINT', () => { putBack(); process.exit(130); });
process.on('SIGTERM', () => { putBack(); process.exit(143); });

let missed = 0;
for (const entry of spec) {
  const file = path.join(root, entry.file);
  const original = fs.readFileSync(file, 'utf8');
  const occurrences = original.split(entry.find).length - 1;
  if (occurrences !== 1) {
    console.log(`SKIP    ${entry.name}: pattern found ${occurrences} times`);
    missed += 1;
    continue;
  }
  restore = { file, original };
  fs.writeFileSync(file, original.replace(entry.find, () => entry.replace));
  const report = path.join(root, `.mutation-report-${process.pid}.json`);
  const run = spawnSync(vitest, ['run', ...entry.tests, '--reporter=json', `--outputFile=${report}`], {
    cwd: root, encoding: 'utf8', timeout: 600_000, env: { ...process.env, CI: '1' },
  });
  putBack();
  let failing = 0;
  let ran = 0;
  try {
    const parsed = JSON.parse(fs.readFileSync(report, 'utf8'));
    failing = parsed.numFailedTests + parsed.testResults.filter((suite) => suite.status === 'failed' && suite.assertionResults.every((test) => test.status !== 'failed')).length;
    ran = parsed.numTotalTests;
  } catch {
    // No report at all: the change stopped the tests from even starting (for
    // example it no longer compiles). That is a detected break.
    failing = run.status === 0 ? 0 : 1;
  }
  fs.rmSync(report, { force: true });
  if (failing > 0) console.log(`caught  ${entry.name}  (${failing} failing${ran ? ` of ${ran}` : ''})`);
  else { console.log(`MISSED  ${entry.name}`); missed += 1; }
}
console.log(missed === 0 ? `\nall ${spec.length} changes were caught` : `\n${missed} of ${spec.length} changes were NOT caught`);
process.exit(missed === 0 ? 0 : 1);
