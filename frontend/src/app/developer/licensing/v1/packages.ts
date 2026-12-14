import ref from './reference.json';

const { packages, source, version, wheelVersion } = ref.release;
export type Language = keyof typeof ref.examples;
export const catalogue = {
  TypeScript: {
    setup: 'Use Node 22 or later.',
    id: 'typescript',
    mark: 'TS',
    format: 'npm',
    name: '@windels/wmpc-sdk',
    install: `npm install --offline --ignore-scripts ./${packages.typescript}`,
    note: 'Use the ESM entry point. Type declarations are included.',
  },
  'PHP / WordPress': {
    setup:
      'Link PHP CLI with Sodium and cURL at backend/.local/bin/php. This tests PHP directly, not WordPress core.',
    id: 'php',
    mark: 'php',
    format: 'PSR-4',
    name: 'windels/wmpc-sdk',
    install: `unzip ${packages.php} -d wmpc-sdk\ncomposer dump-autoload --working-dir=wmpc-sdk --no-plugins --no-scripts`,
    note: 'Load wmpc-sdk/vendor/autoload.php. The SDK archive is a PHP library, not a WordPress plugin.',
  },
  Python: {
    setup: 'Create backend/.venv with Python and cryptography 44 or later.',
    id: 'python',
    mark: 'Py',
    format: 'Wheel',
    name: 'wmpc-sdk',
    install: `python3 -m pip install --no-index --no-deps ./${packages.python}`,
    note: `Provision cryptography first. Python normalizes this release to ${wheelVersion}.`,
  },
  Java: {
    setup:
      'Build with sdk/licensing/prepare.sh from the repository root, then link java at backend/.local/bin/java. Keep keytool beside java.',
    id: 'java',
    mark: 'J',
    format: 'JAR',
    name: 'com.windels:wmpc-sdk',
    install: `javac --release 17 -cp "${packages.java}:gson-2.13.2.jar" InstallationExample.java`,
    note: 'Place the example and Gson beside the JAR. This classpath uses the Linux and macOS separator.',
  },
  '.NET': {
    setup:
      'Build with sdk/licensing/prepare.sh from the repository root, then link dotnet at backend/.local/bin/dotnet.',
    id: 'dotnet',
    mark: '.N',
    format: 'NuGet',
    name: 'Windels.Wmpc',
    install: `dotnet add package Windels.Wmpc --version ${version} --source .`,
    note: 'Run in a .NET 8 project with the native package present. The source rehearsal ZIP is not a NuGet package.',
  },
} as const satisfies Record<
  Language,
  {
    id: keyof typeof packages;
    mark: string;
    format: string;
    name: string;
    install: string;
    note: string;
    setup: string;
  }
>;

export class BundleError extends Error {}

async function sha256(bytes: ArrayBuffer) {
  const hash = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, '0')).join('');
}

function sameKeys(value: unknown, expected: string[]): value is Record<string, unknown> {
  return (
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value) &&
    Object.keys(value).length === expected.length &&
    expected.every((key) => Object.hasOwn(value, key))
  );
}

// Only the verified bytes, never filenames or URLs supplied by the manifest, are downloadable.
export async function verifyBundle(files: File[], pin: string) {
  const byName = new Map(files.map((file) => [file.name, file]));
  const manifest = byName.get('manifest.json');
  if (
    !manifest ||
    manifest.size > 16384 ||
    files.length !== 8 ||
    byName.size !== 8 ||
    files.some((file) => !file.size || file.size > 8 * 1024 * 1024)
  ) {
    throw new BundleError(
      'Select all eight extracted files, including manifest.json. Each must be 8 MiB or smaller.',
    );
  }
  const bytes = await manifest.arrayBuffer();
  if (!/^[0-9a-f]{64}$/i.test(pin) || (await sha256(bytes)) !== pin.toLowerCase()) {
    throw new BundleError('Manifest checksum mismatch. Confirm the digest with the build owner.');
  }
  const data: unknown = JSON.parse(new TextDecoder().decode(bytes));
  const invalid = new BundleError(
    'Unexpected manifest. Check the candidate version, file names and test coverage.',
  );
  if (
    !sameKeys(data, [
      'version',
      'profile',
      'publicationAuthorized',
      'mode',
      'packages',
      'protocolPassed',
      'sha256',
    ]) ||
    data.profile !== 'installation-v1' ||
    data.version !== version ||
    data.publicationAuthorized !== false ||
    (data.mode !== 'native' && data.mode !== 'source-rehearsal')
  )
    throw invalid;
  const rehearsal = data.mode === 'source-rehearsal';
  const expected = { ...packages, dotnet: rehearsal ? source : packages.dotnet };
  const ids = Object.keys(expected);
  const passed = ids.filter((id) => !rehearsal || id !== 'dotnet');
  const names = [...Object.values(expected), 'pom.xml', 'CHANGELOG.md'];
  const { packages: listed, sha256: hashes } = data;
  if (
    !sameKeys(listed, ids) ||
    Object.entries(expected).some(([id, name]) => listed[id] !== name) ||
    !sameKeys(hashes, names) ||
    JSON.stringify(passed) !== JSON.stringify(data.protocolPassed)
  )
    throw invalid;
  const verified = new Map<string, Blob>();
  for (const name of names) {
    const file = byName.get(name);
    if (!file) throw invalid;
    const content = await file.arrayBuffer();
    if ((await sha256(content)) !== hashes[name])
      throw new BundleError(`Checksum mismatch: ${name}. Obtain a fresh bundle.`);
    verified.set(name, new Blob([content], { type: 'application/octet-stream' }));
  }
  return { rehearsal, expected, verified };
}
