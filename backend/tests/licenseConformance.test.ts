import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';

it('rejects production and custom targets before starting conformance', () => {
  for (const [mode, args] of [
    ['production', []],
    ['test', ['--target=private-detail']],
  ] as const) {
    const result = spawnSync(process.execPath, ['scripts/license-conformance.mjs', ...args], {
      env: { NODE_ENV: mode },
      encoding: 'utf8',
    });
    expect(result.status).toBe(1);
    expect(JSON.parse(result.stdout)).toMatchObject({
      localPass: false,
      productionAuthorized: false,
      failedAt: 'preflight',
      matrix: [],
    });
    expect(result.stdout).not.toContain('private-detail');
  }
});

it.skipIf(process.platform !== 'linux' || process.arch !== 'x64' || !process.getuid())(
  'rejects missing vectors, false reset, different scenarios and malformed output without echoing logs',
  () => {
    const root = mkdtempSync(join(tmpdir(), 'license-report-'));
    try {
      mkdirSync(join(root, 'scripts'));
      mkdirSync(join(root, 'node_modules/vitest'), { recursive: true });
      const script = join(root, 'scripts/license-conformance.mjs');
      copyFileSync('scripts/license-conformance.mjs', script);
      writeFileSync(
        join(root, 'node_modules/vitest/vitest.mjs'),
        `
      import { writeFileSync } from 'node:fs';
      const assertionResults = ['python', 'php', 'java', 'dotnet'].map(name => ({
        title: 'verifies shared v1 cases and ' + name + ' installation signatures', status: 'passed'
      }));
      writeFileSync(process.argv.at(-1).split('=')[1], JSON.stringify({testResults:[{assertionResults}]}));
      console.error('private-detail');
    `,
      );
      writeFileSync(
        join(root, 'scripts/license-sandbox.mjs'),
        `
      const name = process.argv[2];
      console.error('private-detail');
      if (name === 'https-java') console.log('private-detail');
      else console.log(JSON.stringify({ environment: 'SANDBOX', productionAuthorized: false,
        passed: [name === 'https-python' ? 'other' : name], reset: name !== 'https-php', debug: 'private-detail' }));
    `,
      );
      const result = spawnSync(process.execPath, [script], { encoding: 'utf8', env: { NODE_ENV: 'test' } });
      expect(result.status).toBe(1);
      expect(result.stdout + result.stderr).not.toContain('private-detail');
      expect(JSON.parse(result.stdout)).toMatchObject({
        localPass: false,
        productionAuthorized: false,
        matrix: [
          { language: 'typescript', protocol: false, diagnostics: ['CHECK_VECTORS_AND_BUILD'] },
          { language: 'python', httpsLifecycle: false },
          { language: 'php', httpsLifecycle: false, reset: false },
          { language: 'java', httpsLifecycle: false },
          { language: 'dotnet', protocol: true, httpsLifecycle: true, reset: true, diagnostics: [] },
        ],
      });
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  },
);
