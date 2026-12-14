import { createHash } from 'node:crypto';
import { lstatSync, readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
export const backend = fileURLToPath(new URL('../../', import.meta.url));
export const snapshot = resolve(backend, '../operations/evidence/sdk/licensing-review-inputs.json');
// Detect changes to the tested inputs even in an uncommitted working tree.
// Not a build attestation: installed runtimes and artifacts are deliberately excluded.
export function fingerprint() {
  const hash = createHash('sha256');
  const visit = (path) => {
    const file = resolve(backend, path),
      stat = lstatSync(file);
    if (stat.isDirectory()) {
      for (const name of readdirSync(file).sort())
        if (!['node_modules', 'bin', 'obj', 'target', '__pycache__'].includes(name)) visit(`${path}/${name}`);
    } else if (stat.isFile() && !path.endsWith('.md')) {
      hash.update(JSON.stringify([path, stat.size])).update(readFileSync(file));
    }
  };
  for (const path of [
    'src',
    'prisma',
    'tests/fixtures',
    'tests/installationSdk.test.ts',
    'tests/licenseActivation.test.ts',
    'tests/licenseColdAnchor.test.mjs',
    'scripts/license-sandbox.mjs',
    'scripts/license-continuity.mjs',
    'scripts/license-enterprise-restore.mjs',
    'scripts/license-enterprise-pitr.mjs',
    'scripts/license-enterprise-integrity.mjs',
    'scripts/license-enterprise-encryption.mjs',
    'scripts/license-enterprise-restart.mjs',
    'scripts/license-enterprise-race.mjs',
    'scripts/license-enterprise-journal.mjs',
    'scripts/license-enterprise-anchor.mjs',
    'scripts/license-enterprise-pair.mjs',
    'scripts/license-enterprise-witness.mjs',
    'scripts/license-enterprise-witness-store.mjs',
    'scripts/license-enterprise-dual.mjs',
    'scripts/license-enterprise-rollback.mjs',

    'scripts/license-enterprise-coordinator.mjs',
    'scripts/license-enterprise-takeover.mjs',

    'scripts/license-enterprise-supervisor.mjs',
    'scripts/license-enterprise-custody.mjs',
    'scripts/license-enterprise-record.mjs',
    'scripts/license-enterprise-worker.mjs',
    'scripts/license-sdk-workers.json',
    'scripts/license-conformance.mjs',
    'scripts/license-review/evidence.mjs',
    'scripts/generate-baseline-migration.ts',
    'scripts/migration-contract.ts',
    'scripts/pg-evidence/apply-migrations.mjs',
    '../sdk/licensing',
    '../sdk/typescript/src',
    '../sdk/php/src',
    '../sdk/java/src',
    '../sdk/dotnet/src',
    '../sdk/python/wmpc',
  ])
    visit(path);
  return hash.digest('hex');
}
export function readSnapshot() {
  try {
    const stat = lstatSync(snapshot);
    if (!stat.isFile() || stat.size > 32768) return null;
    return JSON.parse(readFileSync(snapshot, 'utf8'));
  } catch (error) {
    return error.code === 'ENOENT' ? undefined : null;
  }
}
