import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { parse as parseYaml } from 'yaml';
import { describe, expect, it } from 'vitest';

/**
 * Guards for the SDKs (STEP 217 / STEP 222 artifact).
 *
 * The SDKs are derived from the OpenAPI document (which is itself derived
 * from the Express router tree). The failure modes that matter are DRIFT:
 *   - a REST operation is added/removed and the SDKs no longer mirror it;
 *   - the generated files are edited by hand or fall out of sync;
 *   - a language SDK becomes syntactically invalid.
 */
const root = path.resolve(__dirname, '..', '..');
const sdk = path.join(root, 'sdk');
const backend = path.join(root, 'backend');
const openapiPath = path.join(backend, 'docs', 'windels-platform.openapi.yaml');

function operationCount() {
  const doc = parseYaml(fs.readFileSync(openapiPath, 'utf8'));
  let n = 0;
  for (const item of Object.values(doc.paths ?? {})) {
    for (const m of ['get', 'post', 'put', 'patch', 'delete']) {
      if (item?.[m]) n += 1;
    }
  }
  return n;
}

function countMatches(file: string, re: RegExp): number {
  const src = fs.readFileSync(file, 'utf8');
  return [...src.matchAll(re)].length;
}

describe('platform SDKs (STEP 217/222, derived)', () => {
  const expected = operationCount();
  expect(expected).toBeGreaterThan(1000); // sanity: the surface is large

  it('ships all five language SDKs with manifests and generated files', () => {
    const checks: Array<[string, string]> = [
      ['typescript', 'package.json'],
      ['typescript', 'tsconfig.json'],
      ['python', 'pyproject.toml'],
      ['php', 'composer.json'],
      ['java', 'pom.xml'],
      ['dotnet', 'WmpcSdk.csproj'],
    ];
    for (const [lang, manifest] of checks) {
      expect(fs.existsSync(path.join(sdk, lang, manifest)), `${lang}/${manifest}`).toBe(true);
      expect(fs.existsSync(path.join(sdk, lang, 'README.md')), `${lang}/README.md`).toBe(true);
      expect(fs.existsSync(path.join(sdk, lang, 'GENERATED.md')), `${lang}/GENERATED.md`).toBe(true);
    }
    for (const f of [
      'typescript/src/operations.ts',
      'python/wmpc/operations.py',
      'php/src/WmpcOperations.php',
      'java/src/main/java/com/windels/wmpc/sdk/WmpcOperations.java',
      'dotnet/src/WmpcOperations.cs',
    ]) {
      expect(fs.existsSync(path.join(sdk, f)), f).toBe(true);
    }
  });

  it('mirrors the REST surface — every operation is exactly one method per language', () => {
    const checks: Array<[string, RegExp]> = [
      ['typescript/src/operations.ts', /^ {2}async ([A-Za-z_][A-Za-z0-9_]*)\(/gm],
      ['python/wmpc/operations.py', /^ {4}def ([A-Za-z_][A-Za-z0-9_]*)\(self[^)]*\) -> object:/gm],
      ['php/src/WmpcOperations.php', /public function (?!__construct)([A-Za-z_][A-Za-z0-9_]*)\(/g],
      ['java/src/main/java/com/windels/wmpc/sdk/WmpcOperations.java', /public Object ([A-Za-z_][A-Za-z0-9_]*)\(/g],
      ['dotnet/src/WmpcOperations.cs', /public Task<object\?> ([A-Za-z_][A-Za-z0-9_]*)\(/g],
    ];
    for (const [rel, re] of checks) {
      expect(countMatches(path.join(sdk, rel), re), rel).toBe(expected);
    }
  });

  it('types path parameters as arguments and request bodies as body arguments', () => {
    const ts = fs.readFileSync(path.join(sdk, 'typescript/src/operations.ts'), 'utf8');
    expect(ts).toMatch(/async abTest_get_id\(id: string\): Promise<unknown>/);
    expect(ts).toMatch(/async abTest_post_\(body: Record<string, unknown>\): Promise<unknown>/);
    const py = fs.readFileSync(path.join(sdk, 'python/wmpc/operations.py'), 'utf8');
    expect(py).toMatch(/def abTest_get_id\(self, id: str\) -> object:/);
    expect(py).toMatch(/path_params=\{"id": id\}/);
  });

  it('TypeScript SDK typechecks clean (tsc --noEmit)', () => {
    expect(() =>
      execFileSync(
        process.execPath,
        [path.join(backend, 'node_modules', 'typescript', 'bin', 'tsc'), '--noEmit', '-p', path.join(sdk, 'typescript')],
        { stdio: 'pipe' },
      ),
    ).not.toThrow();
  });

  it('Python SDK parses (ast) when a Python runtime is available', ({ skip }) => {
    const pyFiles = [
      'python/wmpc/operations.py',
      'python/wmpc/_runtime.py',
      'python/wmpc/__init__.py',
    ].map((f) => path.join(sdk, f));
    const snippet = 'import ast, sys\nfor f in sys.argv[1:]:\n    ast.parse(open(f, encoding="utf-8").read(), f)';
    const candidates: Array<[string, string[]]> = process.platform === 'win32'
      ? [['py', ['-3']], ['python', []], ['python3', []]]
      : [['python3', []], ['python', []]];
    let parsed = false;
    for (const [command, prefix] of candidates) {
      try {
        execFileSync(command, [...prefix, '-c', snippet, ...pyFiles], { stdio: 'pipe' });
        parsed = true;
        break;
      } catch (error) {
        const code = (error as NodeJS.ErrnoException).code;
        if (code !== 'ENOENT' && code !== 'EACCES' && code !== 'EPERM') throw error;
      }
    }
    if (!parsed) skip('Python SDK syntax check needs a Python 3 runtime, which is not available here.');
  });

  it('PHP, Java and .NET SDKs are structurally sane', () => {
    // brace/namespace sanity for the toolchain-less languages
    const php = fs.readFileSync(path.join(sdk, 'php/src/WmpcOperations.php'), 'utf8');
    expect((php.match(/\{/g) ?? []).length).toBe((php.match(/\}/g) ?? []).length);
    expect(php).toContain('namespace Windels\\Wmpc;');
    const java = fs.readFileSync(path.join(sdk, 'java/src/main/java/com/windels/wmpc/sdk/WmpcOperations.java'), 'utf8');
    expect((java.match(/\{/g) ?? []).length).toBe((java.match(/\}/g) ?? []).length);
    expect(java).toContain('package com.windels.wmpc.sdk;');
    const cs = fs.readFileSync(path.join(sdk, 'dotnet/src/WmpcOperations.cs'), 'utf8');
    expect((cs.match(/\{/g) ?? []).length).toBe((cs.match(/\}/g) ?? []).length);
    expect(cs).toContain('namespace Windels.Wmpc;');
  });

  it('is regenerable and in sync with the OpenAPI document (--check)', () => {
    expect(() =>
      execFileSync('node', ['scripts/generate-sdk.mjs', '--check'], {
        cwd: backend,
        stdio: 'pipe',
      }),
    ).not.toThrow();
  });
});
