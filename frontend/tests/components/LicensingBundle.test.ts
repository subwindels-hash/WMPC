import { Blob as NodeBlob, File as NodeFile } from 'node:buffer';
import { createHash, webcrypto } from 'node:crypto';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import ref from '@/app/developer/licensing/v1/reference.json';
import { verifyBundle } from '@/app/developer/licensing/v1/packages';

// jsdom lacks the native File.arrayBuffer and WebCrypto implementations.
beforeAll(() => {
  vi.stubGlobal('File', NodeFile);
  vi.stubGlobal('Blob', NodeBlob);
  vi.stubGlobal('crypto', webcrypto);
});
afterAll(() => vi.unstubAllGlobals());

const hash = (text: string) => createHash('sha256').update(text).digest('hex');
function fixture(rehearsal: boolean, override: Record<string, unknown> = {}) {
  const { version, source } = ref.release;
  const packages = { ...ref.release.packages };
  if (rehearsal) packages.dotnet = source;
  const names = [...Object.values(packages), 'pom.xml', 'CHANGELOG.md'];
  const manifest = JSON.stringify({
    version,
    profile: 'installation-v1',
    publicationAuthorized: false,
    mode: rehearsal ? 'source-rehearsal' : 'native',
    packages,
    protocolPassed: Object.keys(packages).filter((id) => !rehearsal || id !== 'dotnet'),
    sha256: Object.fromEntries(names.map((name) => [name, hash(name)])),
    ...override,
  });
  return {
    pin: hash(manifest),
    files: [new File([manifest], 'manifest.json'), ...names.map((name) => new File([name], name))],
  };
}

it.each([true, false])(
  'checks every file locally and keeps exact verified bytes (rehearsal=%s)',
  async (rehearsal) => {
    const { files, pin } = fixture(rehearsal);
    const bundle = await verifyBundle(files.reverse(), pin.toUpperCase());
    expect(bundle.rehearsal).toBe(rehearsal);
    expect(bundle.expected.dotnet).toBe(rehearsal ? ref.release.source : ref.release.packages.dotnet);
    for (const [name, blob] of bundle.verified) expect(await blob.text()).toBe(name);
  },
);

it('rejects a wrong manifest digest, substituted files, duplicates and extra files', async () => {
  const { files, pin } = fixture(true);
  await expect(verifyBundle(files, '0'.repeat(64))).rejects.toThrow('Manifest checksum mismatch');
  await expect(verifyBundle([...files, files[0]], pin)).rejects.toThrow('eight');
  await expect(verifyBundle([files[1], ...files.slice(1)], pin)).rejects.toThrow('eight');
  files[1] = new File(['changed'], files[1].name);
  await expect(verifyBundle(files, pin)).rejects.toThrow('Checksum mismatch');
});

it('rejects incompatible or incomplete manifests even when their pin matches', async () => {
  for (const change of [
    { version: '4.6.0' },
    { mode: 'other' },
    { profile: 'v2' },
    { publicationAuthorized: true },
    { packages: ref.release.packages },
    { protocolPassed: [] },
    { sha256: {} },
    { url: 'unexpected' },
  ]) {
    const { files, pin } = fixture(true, change);
    await expect(verifyBundle(files, pin)).rejects.toThrow('Unexpected manifest');
  }
});
