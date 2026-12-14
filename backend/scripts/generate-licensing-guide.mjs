// Public projection: never serialize the internal document, descriptions,
// private schemas or any operation outside this explicit integration list.
import { readFileSync, writeFileSync } from 'node:fs';
import { parse } from 'yaml';
import assert from 'node:assert/strict';
const file = (name) => new URL(name, import.meta.url);
const read = (name) => readFileSync(file(name), 'utf8').replace(/\r\n?/g, '\n');
const spec = parse(read('../docs/windels-platform.openapi.yaml'));
const base = '/api/v1/licensing';
const productId = 42;
const licenseId = '11000000-1111-4111-8111-111111111111';
const activationId = '22000000-2222-4222-8222-222222222222';
const installationId = '33000000-3333-4333-8333-333333333333';
const versionId = '44000000-4444-4444-8444-444444444444';
const installedVersion = '1.2.0';
const key = '<owner-entered license key>';
const check = { activationId, productId, installedVersion };
const security = {
  Public: [],
  Owner: [{ bearerAuth: [] }],
  Installation: [{ installationSignature: [] }],
  'Owner or installation': [{ bearerAuth: [] }, { installationSignature: [] }],
};
const allow = [
  [
    'plans',
    'List plans',
    '/products/{productId}/plans',
    'Public',
    200,
    null,
    'Read published offers for an active digital product. An empty list is not a grant. Use nextBefore as before for the next page.',
  ],
  [
    'verify',
    'Verify a license',
    '/verify',
    'Owner',
    200,
    { productId, key },
    'Check ownership and read the current decision. No seat is reserved. Never send a customer token to installed software.',
  ],
  [
    'pair',
    'Create a pairing',
    '/me/licenses/{id}/pairings',
    'Owner',
    201,
    {
      productId,
      key,
      installationId,
      publicKey: '<43-character public key>',
      host: 'studio.example',
      environment: 'PRODUCTION',
      installedVersion,
    },
    'Use the public license UUID for id. The owner approves the descriptor. Hand the pairing ID and five-minute challenge back to the same installation.',
  ],
  [
    'activate',
    'Activate an installation',
    '/activations',
    'Installation',
    201,
    { pairingId: activationId, installationId, productId, challenge: '<pairing challenge>' },
    'Redeem the pairing using its ID as keyid. Keep the returned activationId for further calls. Only an open installation consumes a seat.',
  ],
  [
    'check',
    'Check an installation',
    '/installations/check',
    'Installation',
    200,
    check,
    'Read the decision directly from data. installedVersion is optional. A successful response can still deny use.',
  ],
  [
    'release',
    'Release a seat',
    '/activations/{activationId}/deactivate',
    'Owner or installation',
    200,
    { reason: 'Moving to a new host' },
    'Close the binding with a reason of 3–500 characters. The response contains closedAt, used and limit. A new target must pair again.',
  ],
  [
    'update',
    'Check for updates',
    '/updates/check',
    'Installation',
    200,
    { ...check, channel: 'stable' },
    'Use a three-part numeric installedVersion. Check eligible and compatible, not just available. A release announcement alone does not authorize a download.',
  ],
  [
    'grant',
    'Request a download',
    '/downloads',
    'Owner or installation',
    200,
    { licenseId, versionId, activationId },
    'Signed installations include activationId; owners omit it. The response includes a short-lived grant, expiresAt, size and SHA-256 digest. Keep the grant in memory.',
  ],
  [
    'consume',
    'Download a release',
    '/downloads/consume',
    'Owner or installation',
    200,
    { grant: '<single-use grant>', activationId },
    'Use the same identity as the grant request. Owners omit activationId. Expect binary bytes. Validate the size and digest before installing. Never put the grant in a URL. On a conflict or interrupted delivery, check download history instead of automatically retrying.',
  ],
  [
    'renew',
    'Review renewals',
    '/me/licenses/{id}/renewals',
    'Owner',
    200,
    null,
    'Use the public license UUID for id. Read available offers and paid changes. Direct the owner to My Licenses for payment and recheck each right afterward.',
  ],
];
const operations = allow.map(([id, title, path, auth, status, body, notes]) => {
  const verb = body ? 'post' : 'get';
  const operation = spec.paths[base + path]?.[verb];
  assert(
    operation?.operationId && operation.responses?.[status],
    `Missing ${verb} ${path} or status ${status}`,
  );
  assert.equal(operation.operationId, `licensing_${verb}${path.replaceAll('/', '_').replace(/[{}]/g, '')}`);
  assert.deepEqual(operation.security ?? spec.security, security[auth], `Authentication drift: ${path}`);
  assert(
    !operation.deprecated,
    `Deprecated operation: ${path}. Remove the example and publish migration guidance.`,
  );
  return { id, title, path, auth, status, body, notes, method: verb.toUpperCase() };
});
const receiver = read('../../sdk/typescript/src/webhook.ts');
const helper = read('../../sdk/typescript/src/licensing.ts');
// Only these hand-written examples are public. Do not project SDK internals.
function example(path, runtime, download = 'downloadUpdate') {
  return { path: `sdk/${path}`, runtime, download, code: read(`../../sdk/${path}`) };
}
const examples = {
  TypeScript: example('typescript/examples/installation.ts', 'Node.js 22+ with WebCrypto.'),
  'PHP / WordPress': example(
    'php/examples/wordpress.php',
    'PHP 8.1+ with Sodium and either WordPress HTTP or cURL.',
  ),
  Python: example(
    'python/examples/installation.py',
    'Python 3.9+ with the licensing extra (cryptography 44+).',
    'download_update',
  ),
  Java: example(
    'java/examples/InstallationExample.java',
    'JDK 17 with Gson 2.13.2. Supply stable or beta as the fourth download argument.',
  ),
  '.NET': example(
    'dotnet/examples/InstallationExample.cs',
    '.NET 8 with native libsodium for release verification. Use the async methods.',
    'DownloadUpdateAsync',
  ),
};
// Only project reviewed candidate versions, never build manifests or local archives.
const { candidates } = JSON.parse(read('../../sdk/release/catalog.json'));
const versions = candidates.map(({ version }) => {
  assert.match(version, /^\d+\.\d+\.\d+-rc\.[1-9]\d*$/);
  return version;
});
// Candidate notes may include private operational details. Review the public wording separately.
const history = [
  {
    version: '4.7.0-rc.1',
    summary:
      'Unpublished. Local package checks covered npm, Python wheels, PHP ZIPs and Java JARs. The .NET source rehearsal did not verify a NuGet build. These are not production certifications.',
    upgrade:
      'Upgrading from 4.6.0? Keep existing bindings, key handles and release pins. Use public ESM imports and read PHP API errors through $apiCode. Linked recovery requires an opted-in development server. Never drop a refused replacement link to force a normal activation.',
  },
];
assert.deepEqual(
  history.map((entry) => entry.version),
  versions,
  'Review the public SDK release history',
);
const version = versions.at(-1);
assert.equal(version, JSON.parse(read('../../sdk/typescript/package.json')).version);
const wheelVersion = version.replace('-rc.', 'rc');
const packages = {
  typescript: `windels-wmpc-sdk-${version}.tgz`,
  python: `wmpc_sdk-${wheelVersion}-py3-none-any.whl`,
  php: `windels-wmpc-sdk-${version}.zip`,
  java: `wmpc-sdk-${version}.jar`,
  dotnet: `Windels.Wmpc.${version}.nupkg`,
};
const release = {
  version,
  wheelVersion,
  history: history.reverse(),
  packages,
  source: `Windels.Wmpc.${version}.source.zip`,
};
// The distributed ESM package does not expose the repository's relative src path.
examples.TypeScript.code = examples.TypeScript.code.replace("'../src/installation'", "'@windels/wmpc-sdk'");
assert(examples.TypeScript.code.includes("from '@windels/wmpc-sdk'"));
const output = file('../../frontend/src/app/developer/licensing/v1/reference.json');
const content =
  JSON.stringify({ base, operations, helper, receiver, examples, release, licenseId, productId }, null, 2) +
  '\n';
if (process.argv.includes('--check'))
  assert.equal(
    readFileSync(output, 'utf8').replace(/\r\n?/g, '\n') === content,
    true,
    'Regenerate with npm run licensing-guide:generate',
  );
else writeFileSync(output, content);
console.log(`Licensing v1: ${operations.length} allowlisted operations and decision reader verified.`);
