// Local evidence only. Do not persist test logs, HTTP data or subprocess output.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

process.chdir(fileURLToPath(new URL('../', import.meta.url)));
const languages = ['typescript', 'python', 'php', 'java', 'dotnet'];
const report = {
  profile: 'installation-v1/local-https-1',
  startedAt: new Date().toISOString(),
  environment: 'SANDBOX',
  productionAuthorized: false,
  localPass: false,
  matrix: [],
};
const invalid =
  process.argv.length !== 2 ||
  process.platform !== 'linux' ||
  process.arch !== 'x64' ||
  !process.getuid() ||
  [process.env.NODE_ENV, process.env.DEPLOYMENT_ENVIRONMENT].some(
    (v) => v && !['test', 'development'].includes(v),
  ) ||
  ['.env', '.env.local', '.env.test', '.env.test.local'].some(existsSync);

function execute(args, extra = {}, output) {
  const child = spawnSync(process.execPath, args, {
    encoding: 'utf8',
    timeout: 180000,
    env: {
      NODE_ENV: 'test',
      PATH: `${resolve('.local/bin')}:${resolve('.venv/bin')}:/usr/bin:/bin`,
      ...extra,
    },
  });
  try {
    return { ok: child.status === 0, data: JSON.parse(output ? readFileSync(output, 'utf8') : child.stdout) };
  } catch {
    return { ok: false };
  }
}

if (invalid) report.failedAt = 'preflight';
else {
  const dir = mkdtempSync('/tmp/windels-vectors-');
  const output = `${dir}/results.json`;
  let vectors;
  try {
    vectors = execute(
      [
        'node_modules/vitest/vitest.mjs',
        'run',
        'tests/installationSdk.test.ts',
        '--reporter=json',
        `--outputFile=${output}`,
      ],
      { WMPC_SDK_LANGUAGES: languages.slice(1).join(',') },
      output,
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  const cases = vectors.data?.testResults?.[0]?.assertionResults;
  for (const language of languages) {
    const title =
      language === 'typescript'
        ? 'runs the TypeScript v1 suite through the actual proof verifier and input schemas'
        : `verifies shared v1 cases and ${language} installation signatures`;
    const protocol = Array.isArray(cases) && cases.some((a) => a.title === title && a.status === 'passed');
    const scenario = `https-${language}`;
    const { ok, data } = execute(['scripts/license-sandbox.mjs', scenario]);
    const reset = data?.reset === true;
    const httpsLifecycle =
      ok &&
      reset &&
      data?.environment === 'SANDBOX' &&
      data.productionAuthorized === false &&
      Array.isArray(data.passed) &&
      data.passed.length === 1 &&
      data.passed[0] === scenario &&
      !data.failedAt;
    const diagnostics = [];
    if (!protocol) diagnostics.push('CHECK_VECTORS_AND_BUILD');
    if (!httpsLifecycle) {
      if (data?.failedAt === language) diagnostics.push('CHECK_RUNTIME_AND_WORKER');
      else if (['postgres', 'queue', 'migrations'].includes(data?.failedAt))
        diagnostics.push('CHECK_LOCAL_STORAGE');
      else diagnostics.push('CHECK_HTTPS_AND_LIFECYCLE');
      if (!reset) diagnostics.push('RESET_NOT_CONFIRMED');
    }
    report.matrix.push({ language, protocol, httpsLifecycle, reset, diagnostics });
  }
  report.localPass =
    vectors.ok &&
    cases?.length === languages.length &&
    report.matrix.every((r) => r.protocol && r.httpsLifecycle);
  if (!report.localPass) report.failedAt = vectors.ok ? 'matrix' : 'protocol';
}
console.log(JSON.stringify(report, null, 2));
if (!report.localPass) process.exitCode = 1;
