// Local change detector, not a signed build or a replacement for freeze:check.
import { createHash } from 'node:crypto';
import { lstatSync, readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { inventory } from './owners.mjs';
const root = fileURLToPath(new URL('../../../', import.meta.url));
const reference = new URL('./scope.json', import.meta.url);
const digest = (bytes) => createHash('sha256').update(bytes).digest('hex');
const hash = (value) => digest(JSON.stringify(value));
function fingerprint(files) {
  const rows = [...new Set(files)].sort().map((path) => {
    const file = resolve(root, path);
    if (!lstatSync(file).isFile()) throw Error('Missing input');
    return [path, digest(readFileSync(file))];
  });
  return hash(rows);
}
function sdkInputs() {
  const inputs = [
    'sdk/java/pom.xml',
    'sdk/python/pyproject.toml',
    'sdk/typescript/package.json',
    'sdk/typescript/tsconfig.json',
    'sdk/typescript/tsconfig.build.json',
    'sdk/php/composer.json',
    'sdk/dotnet/WmpcSdk.csproj',
    'sdk/CHANGELOG.md',
  ];
  for (const dir of [
    'java/src',
    'python/wmpc',
    'typescript/src',
    'php/src',
    'dotnet/src',
    'java/examples',
    'python/examples',
    'php/examples',
    'php/tests',
    'dotnet/examples',
    'typescript/examples',
  ]) {
    const base = `sdk/${dir}`;
    for (const file of readdirSync(resolve(root, base), { recursive: true }))
      if (/\.(cs|java|py|php|ts|mts)$/.test(file)) inputs.push(`${base}/${file}`);
  }
  return inputs;
}
export function measure(packet) {
  const { surface, waves, operations, modelFiles, migrations, decisions } = packet;
  return {
    scope: hash({ surface, waves, operations, modelFiles, migrations, decisions }),
    dependencies: hash(packet.dependencies),
    builds: fingerprint([
      'backend/package.json',
      'frontend/package.json',
      'backend/package-lock.json',
      'frontend/package-lock.json',
      'backend/tsconfig.json',
      'frontend/tsconfig.json',
    ]),
    backend: fingerprint([...packet.dependencies.map((d) => d.file), ...Object.values(modelFiles)]),
    clients: fingerprint(packet.interfaces),
    sdk: fingerprint(sdkInputs()),
    checks: fingerprint([
      ...packet.tooling,
      ...packet.tests,
      'backend/scripts/generate-sdk.mjs',
      'backend/scripts/generate-licensing-guide.mjs',
      'scripts/verify-feature-freeze.mjs',
    ]),
  };
}
export function compare(current, expected) {
  const changed = Object.keys(current).filter((key) => current[key] !== expected[key]);
  if (Object.keys(expected).some((key) => !Object.hasOwn(current, key))) changed.push('reference');
  return changed;
}
export function driftReport(scope = inventory()) {
  const current = measure(scope);
  const changed = compare(current, JSON.parse(readFileSync(reference, 'utf8')));
  return {
    profile: 'licensing-drift-v1',
    matched: !changed.length && scope.scopeMatches,
    groups: Object.keys(current),
    changed,
    outsideAttribution: scope.outsideAttribution,
    productionAuthorized: false,
  };
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    if (process.argv.length === 3 && process.argv[2] === '--candidate')
      console.log(JSON.stringify(measure(inventory()), null, 2));
    else {
      if (process.argv.length !== 2) throw Error();
      const result = driftReport();
      console.log(JSON.stringify(result, null, 2));
      if (!result.matched) process.exitCode = 1;
    }
  } catch {
    console.error('Licensing drift check unavailable. Review inventory, inputs and reference.');
    process.exitCode = 2;
  }
}
