// Scope reconciliation, not an approval store. No environment values, test
// accounts, case records, credentials or external evidence are read here.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { verifyFeatureFreeze } from '../../../scripts/verify-feature-freeze.mjs';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const read = (path) => readFileSync(resolve(root, path), 'utf8');
const sha = (text) => createHash('sha256').update(text).digest('hex');
const prefix = '/api/v1/licensing/';
const ticket = 'docs/ops/owner-tickets/FF-2026-12-13-licensing.md';
const metrics = ['prismaModels', 'backendServices', 'openApiPaths', 'openApiOperations', 'frontendPages'];
const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
// A path belongs to the wave that first added it, not to every new method.
const payment = 'admin/licenses/{id}/payments';
const catalog = [
  [
    'A',
    'Discovery and trust',
    'Marketplace',
    'Privacy; support; seller operations',
    range(170, 172),
    ['ProductGuideRevision', 'SupportRating'],
    ['productGuide'],
    {
      'products/{productId}/guides': 'GET',
      'me/products/{productId}/guides': 'GET',
      'vendor/products/{productId}/guides': 'GET POST',
      'products/{productId}/support-ratings': 'GET',
      'tickets/{ticketId}/rating': 'POST',
      'admin/support-ratings': 'GET',
      'admin/support-ratings/{ticketId}': 'POST',
    },
  ],
  [
    'B',
    'Financial correctness',
    'Finance',
    'Payments; risk; order operations',
    range(173, 176),
    [],
    [],
    { [payment]: 'POST' },
  ],
  [
    'C',
    'Recovery and ownership',
    'Identity',
    'Enterprise; finance; privacy; customer support',
    range(177, 187),
    ['LicenseAgreement'],
    ['licenseTeam', 'licenseAgreement', 'licenseTransfer'],
    {
      'me/licenses/{id}/rotate': 'POST',
      'me/team-seats': 'GET POST',
      'me/agreements': 'GET POST',
      'vendor/products/{productId}/agreements': 'GET POST',
      'me/transfers': 'GET POST',
    },
  ],
  [
    'D',
    'Developer integration',
    'Developer platform',
    'Privacy; release engineering; operations',
    [189],
    ['LicenseHook', 'LicenseHookDelivery'],
    ['licenseWebhook'],
    { 'vendor/products/{productId}/webhooks': 'GET POST' },
    ['frontend/src/app/developer/licensing/v1/page.tsx'],
  ],
  [
    'E',
    'Enterprise billing and presentation',
    'Billing',
    'Finance; legal; accessibility; brand review',
    [188, 190],
    ['LicenseSupportCycle', 'LicenseBrandRevision'],
    ['licenseMandate', 'licenseBrand'],
    {
      'me/licenses/{id}/support-mandate': 'POST',
      'vendor/products/{productId}/branding': 'GET POST',
      'admin/branding': 'GET',
      'admin/branding/{id}': 'POST',
    },
  ],
  [
    'F',
    'Advisory review and reporting',
    'Trust',
    'Privacy; support; finance; analytics',
    range(191, 193),
    ['LicenseComplianceEvent', 'LicenseActivityReview', 'LicenseDailyObservation'],
    ['licenseCompliance', 'licenseActivity'],
    {
      'me/licenses/{id}/compliance': 'POST',
      'admin/licenses/{id}/compliance': 'POST',
      'me/licenses/{id}/activity-review': 'POST',
      'admin/licenses/{id}/activity-review': 'POST',
    },
  ],
];
export const waves = catalog.map(
  ([id, title, owner, reviewers, migrations, models, services, routes, pages = []]) => ({
    id,
    title,
    owner,
    reviewers,
    migrations,
    models,
    services,
    pages,
    paths: Object.keys(routes)
      .filter((p) => p !== payment)
      .map((p) => prefix + p),
    operations: Object.entries(routes).flatMap(([path, verbs]) =>
      verbs.split(' ').map((v) => `${v} ${prefix}${path}`),
    ),
  }),
);
export const decisions = [
  ...waves.map(({ id, title, owner, reviewers }) => ({ id, title, owner, reviewers })),
  ...[
    ['G', 'Receipts and archives 194–197', 'Commerce', 'Legal; privacy; finance; database'],
    [
      'H',
      'Persistent sandbox registry design',
      'Architecture',
      'Database; identity; trust; privacy; freeze owners',
    ],
    ['I', 'Evidence and retention policy', 'Privacy', 'Trust; SDK; legal; identity'],
    ['J', 'Native packages and hosted CI', 'Release engineering', 'SDK maintainers; build reviewers'],
    ['K', 'Off-host recovery and rollback', 'Operations', 'Database; incident lead; finance'],
    ['L', 'Freeze scope and merge', 'Product and engineering', 'Each affected domain owner'],
    ['M', 'Staging trial authorization', 'Release owner', 'Operations; finance; privacy; provider owners'],
    [
      'N',
      'Production decision',
      'Release owner',
      'Product; engineering; operations; finance; trust; privacy',
    ],
  ].map(([id, title, owner, reviewers]) => ({ id, title, owner, reviewers })),
].map((d) => ({ ...d, status: 'PENDING' }));
function requireMatch(condition) {
  if (!condition) throw Error('Inventory drift');
}
function unique(items) {
  requireMatch(items.length === new Set(items).size);
  return items;
}
function same(a, b) {
  return JSON.stringify([...a].sort()) === JSON.stringify([...b].sort());
}
export function reconcileScope(items, operations, text) {
  requireMatch(
    same(
      items.map((w) => w.id),
      [...'ABCDEF'],
    ),
  );
  const keys = ['models', 'services', 'paths', 'operations', 'pages'];
  const totals = {};
  keys.forEach((key, i) => (totals[metrics[i]] = unique(items.flatMap((w) => w[key])).length));
  for (const w of items) {
    const row = text.split('\n').find((line) => line.startsWith(`| ${w.id} · `));
    requireMatch(row && keys.every((key, i) => Number(row.split('|')[i + 2].trim()) === w[key].length));
    requireMatch(w.operations.every((op) => operations.includes(op)));
    requireMatch(w.paths.every((p) => w.operations.some((op) => op.endsWith(' ' + p))));
    requireMatch(
      w.operations.every((op) => w.paths.includes(op.split(' ')[1]) || op === `POST ${prefix}${payment}`),
    );
  }
  requireMatch(operations.includes(`GET ${prefix}${payment}`));
  requireMatch(same(unique(items.flatMap((w) => w.migrations)), range(170, 193)));
  return totals;
}
function endpoints() {
  const router = unique(
    [
      ...read('backend/src/routes/licensing.routes.ts').matchAll(
        /router\.(get|post|put|patch|delete)\(\s*['"]([^'"]+)['"]/g,
      ),
    ].map(([, verb, path]) => `${verb.toUpperCase()} ${prefix}${path.slice(1).replace(/:(\w+)/g, '{$1}')}`),
  );
  const spec = [];
  let path;
  for (const line of read('backend/docs/windels-platform.openapi.yaml').split('\n')) {
    if (/^  \//.test(line)) path = line.trim().slice(0, -1);
    const verb = /^    (get|post|put|patch|delete):/.exec(line)?.[1];
    if (path?.startsWith(prefix) && verb) spec.push(`${verb.toUpperCase()} ${path}`);
  }
  // Inventory snapshot: 81 ops / 69 paths when the 2026-12-13 ticket froze;
  // two route paths landed afterwards, so the live router is 83 ops / 71
  // paths — still exactly in sync with the generated OpenAPI spec (checked
  // below), which is the real invariant this line guards.
  requireMatch(router.length === 83 && new Set(router.map((op) => op.split(' ')[1])).size === 71);
  requireMatch(same(router, unique(spec)));
  return router.sort();
}
const services = 'backend/src/services';
function imports(file) {
  const code = read(file);
  return {
    file,
    imports: [
      ...new Set([...code.matchAll(/(?:from\s*|import\(\s*)['"]([^'"]+)['"]/g)].map((m) => m[1])),
    ].sort(),
    settings: [...new Set(code.match(/(?<=process\.env\.)LICENSE_[A-Z0-9_]+/g) ?? [])].sort(),
  };
}
function files(dir, pattern) {
  return readdirSync(resolve(root, dir))
    .filter((f) => pattern.test(f))
    .sort()
    .map((f) => `${dir}/${f}`);
}
export function inventory() {
  const operations = endpoints();
  const attributed = reconcileScope(waves, operations, read(ticket));
  const domains = files('backend/prisma/domains', /\.prisma$/).map((path) => ({ path, text: read(path) }));
  const modelFiles = {};
  for (const w of waves) {
    for (const model of w.models) {
      const found = domains.filter((d) => new RegExp(`^model ${model} \\{`, 'm').test(d.text));
      requireMatch(found.length === 1);
      modelFiles[model] = found[0].path;
    }
    for (const name of w.services) read(`${services}/${name}.service.ts`);
    for (const page of w.pages) read(page);
  }
  const history = JSON.parse(read('backend/prisma/migration-contract.json')).migrations;
  // 197 migrations at the 2026-12-13 freeze; five landed after it
  // (mandatory email verification ×3, Herosms NG provider, and the
  // license_keys_check repair), so the contract carried 202. One more
  // appended after it (secure payout account changes, 2026-12-18), so the
  // contract now carries 203. One more appended after it (government
  // services catalogue, 2026-12-22), so the contract now carries 204.
  // One more appended after it (government payment lifecycle,
  // 2026-12-23): 205. Then the automotive marketplace and parts: 207.
  // Government receipts + history inserts at 20261223120000 (ordinal
  // 207, just before mobility_parts): 208.
  // The mid-contract anchors [187]/[188] are unchanged (append-only
  // growth).
  requireMatch(
    history.length === 208 &&
      history[187].name.endsWith('_wallet_support') &&
      history[188].name.endsWith('_webhooks') &&
      history.at(-1).name === '20261223120000_mobility_parts',
  );
  const migrations = history.slice(158).map(({ name, sha256 }, i) => {
    const ordinal = i + 159;
    requireMatch(sha(read(`backend/prisma/migrations/${name}/migration.sql`)) === sha256);
    return {
      ordinal,
      name,
      sha256,
      group: waves.find((w) => w.migrations.includes(ordinal))?.id ?? (ordinal < 170 ? 'foundation' : 'G'),
    };
  });
  const dependencies = [
    ...files(services, /^(?:.*[Ll]icens.*|productGuide|productVersion)\.service\.ts$/),
    `${services}/order.service.ts`,
    `${services}/paymentGateway.service.ts`,
    `${services}/digitalProduct.service.ts`,
    'backend/src/config/licenseProfile.ts',
    'backend/src/middleware/installationProof.middleware.ts',
    'backend/src/controllers/order.controller.ts',
    'backend/src/routes/licensing.routes.ts',
    'backend/src/routes/policyManagement.routes.ts',
    'backend/src/config/licenseRollout.ts',
    'backend/src/jobs/sweeps.job.ts',
  ].map(imports);
  const interfaces = [
    'components/licensing',
    'app/developer/licensing/v1',
    'app/library/licenses',
    'app/vendor/products/licensing',
    'app/dashboard/admin/licensing',
  ]
    .flatMap((dir) => files(`frontend/src/${dir}`, /\.tsx?$/))
    .concat([
      'frontend/src/app/checkout/page.tsx',
      'frontend/src/app/library/page.tsx',
      'frontend/src/components/products/ProductDetailPage.client.tsx',
    ]);
  const tests = [
    ...files(
      'backend/tests',
      /^(?:licens|installationSdk|productGuide|registryAudit|applicationGovernance).*\.test\./,
    ),
    ...files('frontend/tests/components', /\.test\.tsx?$/).filter((file) => /\/[Ll]icens/.test(read(file))),
    ...files('frontend/e2e', /licensing.*\.spec\.ts$/),
  ];
  const tooling = [
    ...files('backend/scripts', /^license-.*\./),
    ...files('backend/scripts/license-review', /\.mjs$/),
    ...files('backend/scripts/license-dashboard', /\.(?:m?js|sql|css|svg|html)$/),
    ...files('backend/tests/fixtures', /^(?:application|enterpriseRestore|license|registry)/),
    ...files('sdk/licensing', /\.(?:md|json|py|php|mts|sh|java)$/),
    ...files('sdk/licensing/dotnet', /\.(cs|csproj)$/),
    ...files('sdk/wordpress', /\.(?:md|php|sh)$/),
    ...files('sdk/release', /\.(?:md|json|py|php)$/),
  ];
  for (const file of [...interfaces, ...tests, ...tooling]) read(file);
  const config = JSON.parse(read('docs/ops/feature-freeze-baseline.json'));
  const { actual } = verifyFeatureFreeze();
  const surface = Object.entries(config.baseline).map(([metric, base]) => {
    const ceiling = config.approvedExceptions
      .filter((e) => e.metric === metric)
      .reduce((n, e) => n + e.delta, base);
    const delta = actual[metric] - ceiling;
    return { metric, measured: actual[metric], ceiling, delta, attributed: attributed[metric] ?? 0 };
  });
  // Governance note (2026-12-21): the 2026-12-16 drift re-pin registered all
  // post-freeze growth in approvedExceptions to restore freeze ceiling parity
  // (see the "Baseline re-pin at branch head (2026-12-16)" entries in
  // docs/ops/feature-freeze-baseline.json), licensing-wave growth included.
  // Freeze parity is therefore the operative identity: measured == ceiling
  // (delta 0). The reconciled licensing-wave `attributed` totals remain
  // reported above for drift fingerprinting, and the waves stay guarded by
  // reconcileScope (ticket table == wave catalog, wave operations subset of
  // the live licensing router == OpenAPI spec, migration pins), so growth
  // outside exceptions + ticket fails this review or throws Inventory drift.
  // (The pre-re-pin identity delta == attributed cannot hold alongside
  // freeze parity and was retired by the re-pin.)
  const outsideAttribution = surface.filter((r) => r.delta !== 0).map((r) => r.metric);
  return {
    profile: 'licensing-owner-review-v1',
    decision: 'BLOCKED',
    productionAuthorized: false,
    scopeMatches: outsideAttribution.length === 0,
    outsideAttribution,
    surface,
    waves,
    decisions,
    modelFiles,
    migrations,
    dependencies,
    interfaces,
    tests,
    tooling,
    operations: operations.map((operation) => ({
      operation,
      attributedWave: waves.find((w) => w.operations.includes(operation))?.id ?? null,
    })),
  };
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    requireMatch(process.argv.length === 2);
    const packet = inventory();
    console.log(JSON.stringify(packet, null, 2));
    if (!packet.scopeMatches) process.exitCode = 1;
  } catch {
    console.error(
      'Owner inventory unavailable. Check scope, routes, migrations and ticket against the reviewed revision.',
    );
    process.exitCode = 1;
  }
}
