#!/usr/bin/env node
// Deliberate-break ("mutation") check for the Google Analytics tests.
//
//   node docs/integrations/evidence/google-analytics/scripts/mutate.mjs <package dir> <spec.json>
//
// <package dir> is `backend` or `frontend` (it must contain node_modules).
// The spec is an array of { name, file, find, replace, tests[] }.
//
// For each entry the tool makes ONE change to ONE source file, runs the listed
// test files, and puts the file back exactly as it was. A change is "caught"
// when at least one test fails. A change that survives ("MISSED") means the
// tests would not notice that defect.
//
// Three kinds of entry are never counted as caught:
//   SKIP     the `find` text does not occur exactly once in the file;
//   INVALID  the changed file is no longer valid TypeScript syntax — a file
//            that cannot be parsed fails every test, which proves nothing;
//   BROKEN   the test run produced no report at all (it was killed, timed
//            out or crashed) — nothing can be concluded from it.
//
// The source file is put back after every entry. While a change is applied,
// the original is also kept in `<package dir>/.mutation-restore.json`, so
// that nothing is lost if the tool is stopped: Ctrl-C and `kill` put the file
// back at once, and after a `kill -9` the next start of the tool (with any
// list) does. The exit code is 0 only when every change was caught.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';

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

// The package's own TypeScript, used only to check that a changed file still parses.
const ts = createRequire(path.join(root, 'package.json'))('typescript');
function syntaxErrors(file, source) {
  const result = ts.transpileModule(source, {
    fileName: file,
    reportDiagnostics: true,
    compilerOptions: { target: ts.ScriptTarget.ESNext, module: ts.ModuleKind.ESNext, jsx: ts.JsxEmit.Preserve },
  });
  return (result.diagnostics ?? []).map((diagnostic) => ts.flattenDiagnosticMessageText(diagnostic.messageText, ' '));
}

// While one change is applied, the original lives here as well as in memory.
const backupFile = path.join(root, '.mutation-restore.json');
if (fs.existsSync(backupFile)) {
  // An earlier run was killed outright while a change was applied.
  const left = JSON.parse(fs.readFileSync(backupFile, 'utf8'));
  fs.writeFileSync(left.file, left.original);
  fs.rmSync(backupFile, { force: true });
  console.log(`restored ${path.relative(root, left.file)}, left changed by an interrupted run`);
}

let restore = null;
let child = null;
const putBack = () => {
  if (restore) { fs.writeFileSync(restore.file, restore.original); restore = null; }
  fs.rmSync(backupFile, { force: true });
};
process.on('exit', putBack);
for (const [signal, code] of [['SIGINT', 130], ['SIGTERM', 143], ['SIGHUP', 129]]) {
  process.on(signal, () => {
    if (child) child.kill('SIGKILL');
    putBack();
    process.exit(code);
  });
}

/** Run the listed test files. Asynchronous, so that a signal is acted on while the tests run. */
function runTests(args) {
  return new Promise((resolve) => {
    let timedOut = false;
    child = spawn(vitest, args, { cwd: root, stdio: 'ignore', env: { ...process.env, CI: '1' } });
    const timer = setTimeout(() => { timedOut = true; if (child) child.kill('SIGKILL'); }, 600_000);
    const done = (status, signal) => { clearTimeout(timer); child = null; resolve({ status, signal, timedOut }); };
    child.on('error', () => done(null, null));
    child.on('close', done);
  });
}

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
  const changed = original.replace(entry.find, () => entry.replace);
  const errors = syntaxErrors(file, changed);
  if (errors.length > 0) {
    console.log(`INVALID ${entry.name}: ${errors[0]}`);
    missed += 1;
    continue;
  }
  fs.writeFileSync(backupFile, JSON.stringify({ file, original }));
  restore = { file, original };
  fs.writeFileSync(file, changed);
  const report = path.join(root, `.mutation-report-${process.pid}.json`);
  fs.rmSync(report, { force: true });
  const run = await runTests(['run', ...entry.tests, '--reporter=json', `--outputFile=${report}`]);
  putBack();
  let failing = 0;
  let unloadable = 0;
  let ran = 0;
  let reported = true;
  try {
    const parsed = JSON.parse(fs.readFileSync(report, 'utf8'));
    failing = parsed.numFailedTests;
    // A test file that fails without a failing test in it could not be loaded
    // or failed in a hook: the changed file throws as soon as it is used.
    unloadable = parsed.testResults.filter((suite) => suite.status === 'failed' && suite.assertionResults.every((test) => test.status !== 'failed')).length;
    ran = parsed.numTotalTests;
  } catch {
    // No report at all: the run itself broke.
    reported = false;
  }
  fs.rmSync(report, { force: true });
  if (!reported || run.timedOut || run.signal) {
    const why = run.timedOut ? 'timed out' : run.signal ? `stopped by ${run.signal}` : 'no report';
    console.log(`BROKEN  ${entry.name}  (the test run did not finish: ${why})`);
    missed += 1;
  } else if (failing > 0) console.log(`caught  ${entry.name}  (${failing} failing of ${ran})`);
  else if (unloadable > 0) console.log(`caught  ${entry.name}  (${unloadable} test file${unloadable === 1 ? '' : 's'} could not run)`);
  else { console.log(`MISSED  ${entry.name}`); missed += 1; }
}
console.log(missed === 0 ? `\nall ${spec.length} changes were caught` : `\n${missed} of ${spec.length} changes were NOT caught`);
process.exit(missed === 0 ? 0 : 1);
