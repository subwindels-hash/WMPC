import { once } from 'node:events';
import { spawn, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { expect, it } from 'vitest';
import { localSandbox, licensePattern } from '../src/config/licenseProfile.js';

const isolated = {
  WMPC_LICENSE_SANDBOX: 'local-v1',
  NODE_ENV: 'test',
  DEPLOYMENT_ENVIRONMENT: 'test',
  VITEST: 'true',
  LICENSE_PUBLIC_ORIGIN: 'https://sandbox.windels.invalid',
  DATABASE_URL: `postgresql://wmpc:${randomBytes(32).toString('hex')}@127.0.0.1:55001/wmpc_license_sandbox`,
  REDIS_URL: 'redis://127.0.0.1:55002',
};

it('only selects a sandbox profile in a dedicated local test process', () => {
  expect(localSandbox({})).toBe(false);
  expect(localSandbox(isolated)).toBe(true);
  for (const override of [
    { NODE_ENV: 'production' },
    { DEPLOYMENT_ENVIRONMENT: 'production' },
    { VITEST: undefined },
    { DATABASE_URL: isolated.DATABASE_URL.replace('_sandbox', '_test') },
    { REDIS_URL: 'redis://queue.example.test:6379' },
    { LICENSE_PUBLIC_ORIGIN: 'https://licensing.example.org' },
    { WMPC_LICENSE_SANDBOX: 'true' },
  ])
    expect(() => localSandbox({ ...isolated, ...override })).toThrow(
      'Invalid local licensing sandbox profile',
    );
});

it('does not reserve TEST as the first group of an existing eight-group license', () => {
  expect(licensePattern.test(`WIND-TEST${'-AAAA'.repeat(7)}`)).toBe(true);
  expect(licensePattern.test(`WIND-TEST${'-AAAA'.repeat(8)}`)).toBe(false);
});

function launch(args: string[], mode = 'test', input = '') {
  return spawnSync(process.execPath, ['scripts/license-sandbox.mjs', ...args], {
    encoding: 'utf8',
    input,
    timeout: 160000,
    env: {
      NODE_ENV: mode,
      DATABASE_URL: 'not-a-database',
      REDIS_URL: 'not-a-queue',
    },
  });
}

it('rejects arbitrary inputs and production mode before provisioning', () => {
  for (const result of [
    launch(['enterprise-cold'], 'production'),
    launch(['enterprise-cold', 'enterprise-anchor']),
    launch(['enterprise-cold', '--key=custom']),
    launch(['enterprise-anchor'], 'production'),
    launch(['enterprise-anchor', 'enterprise-dual']),
    launch(['enterprise-anchor', '--anchor=custom']),
    launch(['enterprise-dual'], 'production'),
    launch(['enterprise-dual', 'enterprise-rollback']),
    launch(['enterprise-dual', '--witness-key=custom']),
    launch(['enterprise-rollback'], 'production'),
    launch(['enterprise-rollback', 'enterprise-coordinator']),
    launch(['enterprise-rollback', '--witness=custom']),
    launch(['enterprise-coordinator'], 'production'),
    launch(['enterprise-coordinator', 'enterprise-race']),
    launch(['enterprise-coordinator', '--journal=custom']),
    launch(['enterprise-race'], 'production'),
    launch(['enterprise-race', 'enterprise-crash']),
    launch(['enterprise-race', '--epoch=2']),
    launch(['enterprise-crash'], 'production'),
    launch(['enterprise-crash', 'enterprise-custody']),
    launch(['enterprise-crash', '--stage=custom']),
    launch(['enterprise-custody'], 'production'),
    launch(['enterprise-custody', 'enterprise-restart']),
    launch(['enterprise-custody', '--root=custom']),
    launch(['enterprise-restart'], 'production'),
    launch(['enterprise-restart', 'enterprise-encrypted']),
    launch(['enterprise-restart', '--custody=custom']),
    launch(['enterprise-encrypted'], 'production'),
    launch(['enterprise-encrypted', 'enterprise-integrity']),
    launch(['enterprise-encrypted', '--key=custom']),
    launch(['enterprise-integrity'], 'production'),
    launch(['enterprise-integrity', 'enterprise-pitr']),
    launch(['enterprise-integrity', '--backup=custom']),
    launch(['enterprise-pitr'], 'production'),
    launch(['enterprise-pitr', 'enterprise-restore']),
    launch(['enterprise-pitr', '--target=custom']),
    launch(['enterprise-restore'], 'production'),
    launch(['enterprise-restore', 'billing']),
    launch(['enterprise-restore', '--backup=external']),
    launch(['registry-continuity'], 'production'),
    launch(['registry-continuity', 'registry-disaster']),
    launch(['registry-continuity', '--port=1234']),
    launch(['registry-disaster'], 'production'),
    launch(['registry-disaster', 'registry']),
    launch(['registry-disaster', '--target=external']),
    launch(['registry-resilience'], 'production'),
    launch(['registry-resilience', 'registry']),
    launch(['registry-resilience', '--restore=external']),
    launch(['registry'], 'production'),
    launch(['registry', 'billing']),
    launch(['registry-console', 'registry']),
    launch(['registry-console'], 'production'),
    launch(['installation'], 'production'),
    launch(['https-java'], 'production'),
    launch(['https-python', 'https-python']),
    launch(['https-typescript', '--origin=custom']),
    launch(['https-wordpress']),
    launch(['sdk-python'], 'production'),
    launch(['sdk-java'], 'production'),
    launch(['sdk-dotnet'], 'production'),
    launch(['sdk-java', 'sdk-java']),
    launch(['sdk-dotnet', '--runtime=custom']),
    launch(['sdk-wordpress'], 'production'),
    launch(['sdk-multisite', 'sdk-multisite']),
    launch(['sdk-recovery'], 'production'),
    launch(['console', 'sdk-typescript']),
    launch(['sdk-python', 'sdk-python']),
    launch(['--database']),
    launch(['billing', 'billing']),
    launch(['console', 'installation']),
    launch(['console', '--seconds=301']),
    launch(['console', '--seconds=0']),
  ]) {
    expect(result.status).toBe(1);
    expect(JSON.parse(result.stdout)).toEqual({
      environment: 'SANDBOX',
      productionAuthorized: false,
      passed: [],
      reset: false,
      failedAt: 'preflight',
    });
  }
});

it.skipIf(process.env.WMPC_SANDBOX_TESTS !== '1')(
  'runs all scenarios in fresh storage and disposes them',
  () => {
    const result = launch([]);
    expect(JSON.parse(result.stdout)).toEqual({
      environment: 'SANDBOX',
      productionAuthorized: false,
      passed: ['installation', 'billing', 'webhooks'],
      reset: true,
    });
    expect(result.status).toBe(0);
    expect(result.stderr).toBe('');
  },
  170000,
);

it.skipIf(process.env.WMPC_SANDBOX_TESTS !== '1')(
  'exercises interactive entitlements, verified retries, redaction and reset',
  () => {
    const commands = [
      'not-a-command-private',
      'verify',
      'new 1 366',
      'new 1 10',
      'new 1 5',
      'activate 1',
      'activate 2',
      'hooks fail',
      'hooks retry',
      'advance 11',
      'check 1',
      'activate 2',
      'renew use',
      'renew update',
      'renew support',
      'check 1',
      'history',
      'release 1',
      'revoke',
      'verify',
      'reset',
      'history',
      'new 2 5',
      'check 1',
      'verify',
      'advance 3651',
      'reset',
      'new 3 1',
      'reset',
      'new 1 1',
      ...Array<string>(32).fill('help'),
    ];
    const result = launch(['console'], 'test', commands.join('\n') + '\n');
    expect(result.status).toBe(0);
    expect(result.stderr).toBe('');
    expect(result.stdout).not.toMatch(
      /private|WIND-|[a-f0-9]{32}|signature|challenge|Bearer|@example|https?:/i,
    );
    const rows = result.stdout
      .trim()
      .split('\n')
      .map((line) => JSON.parse(line));
    expect(rows.every((row) => row.environment === 'SANDBOX')).toBe(true);
    const responses = (cmd: string) => rows.filter((row) => row.command === cmd).map((row) => row.result);
    expect(rows[1].error).toBe('INVALID_COMMAND');
    expect(responses('verify')).toMatchObject([
      { error: 'NO_WORKSPACE' },
      { status: 'REVOKED' },
      { status: 'PENDING_ACTIVATION', activation: { limit: 2, used: 0 } },
    ]);
    expect(responses('new 1 366')).toEqual([{ error: 'DAY_LIMIT' }]);
    expect(responses('new 1 5')).toEqual([{ error: 'RESET_REQUIRED' }]);
    expect(responses('activate 2')).toMatchObject([
      { error: 'ACTIVATION_LIMIT' },
      { error: 'LICENSE_BLOCKED' },
    ]);
    expect(responses('hooks fail')).toMatchObject([
      { deliveries: [{ verified: true, status: 503, topic: 'ACTIVATE' }] },
    ]);
    expect(responses('hooks retry')).toMatchObject([
      { deliveries: [{ verified: true, status: 200, topic: 'ACTIVATE' }] },
    ]);
    expect(responses('check 1')).toMatchObject([
      { status: 'EXPIRED', activation: { bindingValid: false } },
      {
        status: 'ACTIVE',
        activation: { bindingValid: true },
        use: { daysRemaining: 30 },
        updates: { daysRemaining: 30 },
        support: { allowed: true },
      },
      { error: 'UNKNOWN_DEVICE' },
    ]);
    expect(responses('renew support')).toEqual([{ extended: 'support', days: 30, testNGN: 5 }]);
    expect(responses('release 1')).toEqual([{ device: 1, active: false }]);
    const histories = rows.filter((row) => row.history);
    expect(histories[0].history).toHaveLength(12);
    expect(histories[1].history).toEqual([]);
    expect(responses('advance 3651')).toEqual([{ error: 'DAY_LIMIT' }]);
    expect(responses('new 1 1')).toEqual([{ error: 'WORKSPACE_LIMIT' }]);
    expect(rows.at(-2).closed).toBe('COMMAND_LIMIT');
    expect(rows.at(-1)).toMatchObject({
      passed: ['console'],
      reset: true,
      productionAuthorized: false,
    });
  },
  170000,
);

it.skipIf(process.env.WMPC_SANDBOX_TESTS !== '1')(
  'expires a live terminal without waiting for end of input',
  async () => {
    const child = spawn(process.execPath, ['scripts/license-sandbox.mjs', 'console', '--seconds=3'], {
      env: { NODE_ENV: 'test' },
      timeout: 150000,
    });
    let output = '';
    child.stdout.on('data', (bytes) => {
      output += bytes.toString();
    });
    child.stdin.write('new 1 7\n');
    const [code] = await once(child, 'close');
    expect(code).toBe(0);
    const rows = output
      .trim()
      .split('\n')
      .map((line) => JSON.parse(line));
    expect(rows).toMatchObject([
      { seconds: 3 },
      { result: { issued: true } },
      { closed: 'TIME_LIMIT' },
      { passed: ['console'], reset: true },
    ]);
  },
  170000,
);

it.skipIf(process.env.WMPC_SANDBOX_TESTS !== '1')(
  'closes an overlong line before executing the next command',
  () => {
    const result = launch(['console'], 'test', 'x'.repeat(81) + '\nnew 1 7\n');
    expect(result.status).toBe(0);
    expect(
      result.stdout
        .trim()
        .split('\n')
        .map((line) => JSON.parse(line)),
    ).toMatchObject([{ seconds: 300 }, { closed: 'LINE_LIMIT' }, { reset: true }]);
  },
  170000,
);

// Each language must succeed on a clean cluster, not inherit another client's
// binding, grant, update package or webhook subscription.
for (const scenario of [
  'sdk-typescript',
  'sdk-python',
  'sdk-php',
  'sdk-java',
  'sdk-dotnet',
  'sdk-wordpress',
  'sdk-multisite',
  'sdk-recovery',
]) {
  const flag = ['sdk-wordpress', 'sdk-multisite', 'sdk-recovery'].includes(scenario)
    ? 'WMPC_SANDBOX_WORDPRESS_TESTS'
    : ['sdk-java', 'sdk-dotnet', 'sdk-php'].includes(scenario)
      ? `WMPC_SANDBOX_${scenario.slice(4).toUpperCase()}_TESTS`
      : 'WMPC_SANDBOX_SDK_TESTS';
  it.skipIf(process.env[flag] !== '1')(
    `runs ${scenario} against the private server and returns only redacted evidence`,
    () => {
      const result = launch([scenario]);
      expect(JSON.parse(result.stdout)).toEqual({
        environment: 'SANDBOX',
        productionAuthorized: false,
        passed: [scenario],
        reset: true,
      });
      expect(result.status).toBe(0);
      expect(result.stderr).toBe('');
    },
    170000,
  );
}

it.skipIf(process.env.WMPC_SANDBOX_TESTS !== '1')(
  'discards a paused HTTPS worker before a fresh manual workspace',
  () => {
    const commands = [
      'guide typescript',
      'step activate',
      'step expire',
      'step renew',
      'step coverage',
      'reset',
      'new 1 7',
      'activate 1',
      'check 1',
      'quit',
    ];
    const result = launch(['console'], 'test', commands.join('\n') + '\n');
    expect(result.status).toBe(0);
    expect(result.stdout).not.toMatch(/WIND-|[a-f0-9]{32}|signature|challenge|Bearer|@example|https?:/i);
    const rows = result.stdout
      .trim()
      .split('\n')
      .map((line) => JSON.parse(line));
    expect(rows[5].result.guide).toEqual({
      language: 'typescript',
      passed: ['setup', 'activate', 'expire', 'renew', 'coverage'],
      next: 'updates',
      failed: null,
    });
    expect(rows[6]).toMatchObject({ reset: true, remaining: 2 });
    expect(rows[9].result).toMatchObject({
      status: 'ACTIVE',
      use: { daysRemaining: 7 },
      updates: { allowed: false },
    });
    expect(rows.at(-1)).toMatchObject({ reset: true, passed: ['console'], productionAuthorized: false });
  },
  170000,
);

it.skipIf(process.env.WMPC_SANDBOX_TESTS !== '1')(
  'validates the disposable application registry and confirms physical cleanup',
  () => {
    const result = launch(['registry']);
    expect(JSON.parse(result.stdout)).toEqual({
      environment: 'SANDBOX',
      productionAuthorized: false,
      passed: ['registry'],
      reset: true,
    });
    expect(result.status).toBe(0);
    expect(result.stderr).toBe('');
  },
  170000,
);

it.skipIf(process.env.WMPC_SANDBOX_TESTS !== '1')(
  'recovers two tenant ledgers after writer loss and returns only aggregate diagnostics',
  () => {
    const result = launch(['registry-resilience']);
    expect(JSON.parse(result.stdout)).toEqual({
      environment: 'SANDBOX',
      productionAuthorized: false,
      passed: ['registry-resilience'],
      reset: true,
      recovery: {
        profile: 'registry-recovery-v1',
        snapshot: 'logical',
        tenants: 2,
        applications: 8,
        events: 21,
        concurrentWriters: 8,
        staleWriters: 4,
        workerRestarts: 2,
        restored: true,
        reconciled: true,
        expiredDenied: true,
        authorityLossDenied: true,
        lockTimeoutRecovered: true,
      },
    });
    expect(result.status).toBe(0);
    expect(result.stderr).toBe('');
  },
  170000,
);

it.skipIf(process.env.WMPC_SANDBOX_TESTS !== '1')(
  'rebuilds a second cluster and verifies the latest independent checkpoint and worker counts',
  () => {
    const result = launch(['registry-disaster']);
    const report = JSON.parse(result.stdout);
    expect(report).toEqual({
      environment: 'SANDBOX',
      productionAuthorized: false,
      passed: ['registry-disaster'],
      reset: true,
      disaster: {
        profile: 'registry-disaster-v1',
        clusters: 2,
        checkpointMatched: true,
        workers: 4,
        sessions: 4,
        rounds: 240,
        attempts: 960,
        writes: 24,
        replays: 936,
        p95Ms: expect.any(Number),
        loadMs: expect.any(Number),
        tenants: 2,
        applications: 25,
        snapshotEvents: 53,
        revocationsReplayed: 2,
        recoveredEvents: 55,
        missingEvents: 0,
        parentsMatched: true,
        restoreMs: expect.any(Number),
        recoveryMs: expect.any(Number),
      },
    });
    expect(report.disaster.recoveryMs).toBeGreaterThanOrEqual(report.disaster.restoreMs);
    expect(report.disaster.loadMs).toBeGreaterThan(0);
    expect(result.status).toBe(0);
    expect(result.stderr).toBe('');
  },
  170000,
);

it.skipIf(process.env.WMPC_SANDBOX_TESTS !== '1')(
  'fences the failed primary, verifies standby replay and rejoins read-only',
  () => {
    const result = launch(['registry-continuity']);
    const report = JSON.parse(result.stdout);
    expect(report).toEqual({
      environment: 'SANDBOX',
      productionAuthorized: false,
      passed: ['registry-continuity'],
      reset: true,
      continuity: {
        profile: 'registry-continuity-v1',
        tenants: 2,
        committedEvents: 10,
        lostEvents: 0,
        detectedMs: expect.any(Number),
        promotedMs: expect.any(Number),
        interruptionMs: expect.any(Number),
        rejoinMs: expect.any(Number),
        lagRefused: true,
        fenced: true,
        revocationPreserved: true,
        authorityRechecked: true,
        formerPrimaryReadOnly: true,
        reconciled: true,
      },
    });
    const { detectedMs, promotedMs, interruptionMs, rejoinMs } = report.continuity;
    expect(interruptionMs).toBeGreaterThanOrEqual(Math.max(detectedMs, promotedMs));
    expect(rejoinMs).toBeGreaterThan(0);
    expect(result.status).toBe(0);
    expect(result.stderr).toBe('');
  },
  170000,
);

it.skipIf(process.env.WMPC_SANDBOX_TESTS !== '1')(
  'restores a disposable enterprise database and verifies effective access',
  () => {
    const result = launch(['enterprise-restore']);
    expect(result.status).toBe(0);
    expect(result.stderr).toBe('');
    const report = JSON.parse(result.stdout);
    expect(report).toMatchObject({
      environment: 'SANDBOX',
      productionAuthorized: false,
      reset: true,
      passed: ['enterprise-restore'],
      enterprise: {
        profile: 'enterprise-cold-v1',
        agreements: 2,
        reservations: 3,
        orders: 5,
        handovers: 1,
        allocations: 1,
        checkpointMatched: true,
        accessVerified: true,
        missingRejected: true,
        duplicateRejected: true,
        sourceRemoved: true,
      },
    });
    expect(report.enterprise.restoreMs).toBeGreaterThan(0);
    expect(report.enterprise.recoveryMs).toBeGreaterThanOrEqual(report.enterprise.restoreMs);
  },
  170000,
);

it.skipIf(process.env.WMPC_SANDBOX_TESTS !== '1')(
  'retries interrupted enterprise WAL replay at the exact named point',
  () => {
    const result = launch(['enterprise-pitr']);
    expect(result.status).toBe(0);
    expect(result.stderr).toBe('');
    const report = JSON.parse(result.stdout);
    expect(report).toMatchObject({
      environment: 'SANDBOX',
      productionAuthorized: false,
      reset: true,
      passed: ['enterprise-pitr'],
      pitr: {
        profile: 'enterprise-pitr-v1',
        debits: 5,
        orders: 5,
        credits: 1,
        allocations: 1,
        handovers: 1,
        reservations: 2,
        revocations: 1,
        gapBytes: 0,
        interrupted: true,
        retryMatched: true,
        tailExcluded: true,
        revocationEnforced: true,
        checkpointMatched: true,
        sourceRemoved: true,
      },
    });
    expect(report.pitr.recoveryMs).toBeLessThanOrEqual(60000);
    expect(report.pitr.recoveryMs).toBeGreaterThanOrEqual(report.pitr.restoreMs + report.pitr.interruptedMs);
    expect(result.stdout).not.toMatch(/postgresql:|windels-sandbox|@example|WIND-/);
  },
  170000,
);

it.skipIf(process.env.WMPC_SANDBOX_TESTS !== '1')(
  'rejects damaged recovery media and promotes only a verified spare',
  () => {
    const result = launch(['enterprise-integrity']);
    expect(result.status).toBe(0);
    expect(result.stderr).toBe('');
    const report = JSON.parse(result.stdout);
    expect(report).toMatchObject({
      environment: 'SANDBOX',
      productionAuthorized: false,
      reset: true,
      passed: ['enterprise-integrity'],
      integrity: {
        profile: 'enterprise-integrity-v1',
        missingWalRejected: true,
        corruptBaseRejected: true,
        earlyPointRejected: true,
        wrongCheckpointRejected: true,
        spareVerified: true,
        promotions: 1,
        orders: 5,
        debits: 5,
        credits: 1,
        gapBytes: 0,
        tailExcluded: true,
        accessVerified: true,
        checkpointMatched: true,
        sourceRemoved: true,
      },
    });
    expect(report.integrity.recoveryMs).toBeLessThanOrEqual(60000);
    expect(result.stdout).not.toMatch(/postgresql:|windels-sandbox|@example|WIND-|pg_control|[a-f0-9]{64}/);
  },
  170000,
);

it.skipIf(process.env.WMPC_SANDBOX_TESTS !== '1')(
  'restores encrypted enterprise media after rotating disposable keys',
  () => {
    const result = launch(['enterprise-encrypted']);
    expect(result.status).toBe(0);
    expect(result.stderr).toBe('');
    const report = JSON.parse(result.stdout);
    expect(report).toMatchObject({
      environment: 'SANDBOX',
      productionAuthorized: false,
      reset: true,
      passed: ['enterprise-encrypted'],
      encrypted: {
        profile: 'enterprise-encrypted-v1',
        cipher: 'AES-256-GCM',
        versions: 2,
        baseAuthenticated: true,
        walAuthenticated: true,
        missingKeyRejected: true,
        wrongKeyRejected: true,
        expiredKeyRejected: true,
        retiredWriteRejected: true,
        baseTamperRejected: true,
        walTamperRejected: true,
        pathSwapRejected: true,
        previousKeyRecovered: true,
        promotions: 1,
        orders: 5,
        debits: 5,
        credits: 1,
        gapBytes: 0,
        tailExcluded: true,
        accessVerified: true,
        checkpointMatched: true,
        sourceRemoved: true,
      },
    });
    expect(report.encrypted.recoveryMs).toBeLessThanOrEqual(60000);
    expect(result.stdout).not.toMatch(
      /postgresql:|windels-sandbox|@example|WIND-|pg_control|[a-f0-9]{64}|[A-Za-z0-9+/]{43}=/,
    );
  },
  170000,
);

it.skipIf(process.env.WMPC_SANDBOX_TESTS !== '1')(
  'restores encrypted backups after writer exit and worker loss',
  () => {
    const result = launch(['enterprise-restart']);
    expect(result.status).toBe(0);
    expect(result.stderr).toBe('');
    const report = JSON.parse(result.stdout);
    expect(report).toMatchObject({
      environment: 'SANDBOX',
      productionAuthorized: false,
      reset: true,
      passed: ['enterprise-restart'],
      restart: {
        profile: 'enterprise-restart-v1',
        cipher: 'AES-256-GCM',
        versions: 2,
        writerExited: true,
        custodyOfflineRejected: true,
        workerInterrupted: true,
        partialRemoved: true,
        revokedGrantRejected: true,
        spentGrantRejected: true,
        unauthorizedRejected: true,
        custodyStopped: true,
        events: ['seal', 'denied', 'offline', 'online', 'denied', 'open', 'denied', 'open'],
        promotions: 1,
        orders: 5,
        debits: 5,
        credits: 1,
        gapBytes: 0,
        tailExcluded: true,
        accessVerified: true,
        checkpointMatched: true,
        sourceRemoved: true,
      },
    });
    expect(report.restart.recoveryMs).toBeLessThanOrEqual(60000);
    expect(result.stdout).not.toMatch(
      /postgresql:|windels-sandbox|@example|WIND-|custody.sock|ticket|[a-f0-9]{64}|[A-Za-z0-9+/]{43}=/,
    );
  },
  170000,
);

it.skipIf(process.env.WMPC_SANDBOX_TESTS !== '1')(
  'restores key custody and audit history after two service losses',
  () => {
    const result = launch(['enterprise-custody']);
    expect(result.status).toBe(0);
    expect(result.stderr).toBe('');
    const report = JSON.parse(result.stdout);
    expect(report).toMatchObject({
      environment: 'SANDBOX',
      productionAuthorized: false,
      reset: true,
      passed: ['enterprise-custody'],
      custody: {
        profile: 'enterprise-custody-v1',
        cipher: 'AES-256-GCM',
        versions: 2,
        writerExited: true,
        custodyOfflineRejected: true,
        workerInterrupted: true,
        partialRemoved: true,
        revokedGrantRejected: true,
        spentGrantRejected: true,
        unauthorizedRejected: true,
        custodyStopped: true,
        serviceRestarts: 2,
        missingRecordRejected: true,
        partialRecordRejected: true,
        corruptRecordRejected: true,
        wrongRootRejected: true,
        missingRootRejected: true,
        staleRecordRejected: true,
        auditMatched: true,
        recordRemoved: true,
        events: [
          'seal',
          'denied',
          'revoked',
          'checkpoint',
          'online',
          'revoked-denied',
          'open',
          'checkpoint',
          'online',
          'spent-denied',
          'open',
        ],
        promotions: 1,
        orders: 5,
        debits: 5,
        credits: 1,
        gapBytes: 0,
        tailExcluded: true,
        accessVerified: true,
        checkpointMatched: true,
        sourceRemoved: true,
      },
    });
    expect(report.custody.recoveryMs).toBeLessThanOrEqual(60000);
    expect(result.stdout).not.toMatch(
      /postgresql:|windels-sandbox|@example|WIND-|custody.sock|ticket|[a-f0-9]{64}|[A-Za-z0-9+/]{43}=/,
    );
  },
  170000,
);

it.skipIf(process.env.WMPC_SANDBOX_TESTS !== '1')(
  'preserves the confirmed checkpoint across four interrupted writes',
  () => {
    const result = launch(['enterprise-crash']);
    expect(result.status).toBe(0);
    expect(result.stderr).toBe('');
    const report = JSON.parse(result.stdout);
    expect(report).toMatchObject({
      environment: 'SANDBOX',
      productionAuthorized: false,
      reset: true,
      passed: ['enterprise-crash'],
      crash: {
        profile: 'enterprise-crash-v1',
        cipher: 'AES-256-GCM',
        versions: 2,
        writerExited: true,
        custodyOfflineRejected: true,
        workerInterrupted: true,
        partialRemoved: true,
        revokedGrantRejected: true,
        spentGrantRejected: true,
        unauthorizedRejected: true,
        custodyStopped: true,
        serviceRestarts: 2,
        missingRecordRejected: true,
        partialRecordRejected: true,
        corruptRecordRejected: true,
        wrongRootRejected: true,
        missingRootRejected: true,
        staleRecordRejected: true,
        auditMatched: true,
        recordRemoved: true,
        interruptions: ['partial', 'flushed', 'renamed', 'synced'],
        confirmedPreserved: true,
        unconfirmedRejected: true,
        retryCommitted: true,
        revocationRechecked: true,
        orphanCleanup: true,
        events: [
          'seal',
          'denied',
          'revoked',
          'checkpoint',
          'online',
          'revoked-denied',
          'open',
          'checkpoint',
          'online',
          'revoked-denied',
          'spent-denied',
          'open',
        ],
        promotions: 1,
        orders: 5,
        debits: 5,
        credits: 1,
        gapBytes: 0,
        tailExcluded: true,
        accessVerified: true,
        checkpointMatched: true,
        sourceRemoved: true,
      },
    });
    expect(report.crash.recoveryMs).toBeLessThanOrEqual(60000);
    expect(result.stdout).not.toMatch(
      /postgresql:|windels-sandbox|@example|WIND-|custody.sock|ticket|[a-f0-9]{64}|[A-Za-z0-9+/]{43}=/,
    );
  },
  170000,
);

it.skipIf(process.env.WMPC_SANDBOX_TESTS !== '1')(
  'fences the first supervisor before concurrent recovery takeover',
  () => {
    const result = launch(['enterprise-race']);
    expect(result.status).toBe(0);
    expect(result.stderr).toBe('');
    const report = JSON.parse(result.stdout);
    expect(report).toMatchObject({
      environment: 'SANDBOX',
      productionAuthorized: false,
      reset: true,
      passed: ['enterprise-race'],
      race: {
        profile: 'enterprise-race-v1',
        cipher: 'AES-256-GCM',
        versions: 2,
        baseAuthenticated: true,
        walAuthenticated: true,
        missingKeyRejected: true,
        wrongKeyRejected: true,
        expiredKeyRejected: true,
        retiredWriteRejected: true,
        baseTamperRejected: true,
        walTamperRejected: true,
        pathSwapRejected: true,
        previousKeyRecovered: true,
        liveTakeoverRejected: true,
        ownerTerminated: true,
        losingTargetStopped: true,
        staleRejected: true,
        duplicateRejectedAtGate: true,
        revocationsChecked: true,
        supervisors: 2,
        pausedTargets: 2,
        firstOwners: 1,
        finalEpoch: 2,
        promotions: 1,
        orders: 5,
        debits: 5,
        credits: 1,
        gapBytes: 0,
        tailExcluded: true,
        accessVerified: true,
        checkpointMatched: true,
        sourceRemoved: true,
      },
    });
    expect(report.race.recoveryMs).toBeLessThanOrEqual(60000);
    expect(result.stdout).not.toMatch(
      /postgresql:|windels-sandbox|@example|WIND-|pg_control|[a-f0-9]{64}|[A-Za-z0-9+/]{43}=/,
    );
  },
  170000,
);

it.skipIf(process.env.WMPC_SANDBOX_TESTS !== '1')(
  'reconciles coordinator loss after takeover and promotion',
  () => {
    const result = launch(['enterprise-coordinator']);
    expect(result.status).toBe(0);
    expect(result.stderr).toBe('');
    const report = JSON.parse(result.stdout);
    expect(report).toMatchObject({
      environment: 'SANDBOX',
      productionAuthorized: false,
      reset: true,
      passed: ['enterprise-coordinator'],
      coordinator: {
        profile: 'enterprise-coordinator-v1',
        cipher: 'AES-256-GCM',
        versions: 2,
        baseAuthenticated: true,
        walAuthenticated: true,
        missingKeyRejected: true,
        wrongKeyRejected: true,
        expiredKeyRejected: true,
        retiredWriteRejected: true,
        baseTamperRejected: true,
        walTamperRejected: true,
        pathSwapRejected: true,
        previousKeyRecovered: true,
        liveTakeoverRejected: true,
        ownerTerminated: true,
        losingTargetStopped: true,
        staleRejected: true,
        duplicateRejectedAtGate: true,
        revocationsChecked: true,
        supervisors: 2,
        pausedTargets: 2,
        firstOwners: 1,
        finalEpoch: 2,
        coordinatorLosses: 2,
        ownershipRecovered: true,
        staleAfterRestartRejected: true,
        ackReconciled: true,
        decisionPersisted: true,
        resumeStatements: 1,
        promotions: 1,
        orders: 5,
        debits: 5,
        credits: 1,
        gapBytes: 0,
        tailExcluded: true,
        accessVerified: true,
        checkpointMatched: true,
        sourceRemoved: true,
      },
    });
    expect(report.coordinator.recoveryMs).toBeLessThanOrEqual(60000);
    expect(result.stdout).not.toMatch(
      /postgresql:|windels-sandbox|@example|WIND-|pg_control|[a-f0-9]{64}|[A-Za-z0-9+/]{43}=/,
    );
  },
  170000,
);

it.skipIf(process.env.WMPC_SANDBOX_TESTS !== '1')(
  'rejects rolled-back journals and verifies two interrupted witness confirmations',
  () => {
    const result = launch(['enterprise-rollback']);
    expect(result.status).toBe(0);
    expect(result.stderr).toBe('');
    const report = JSON.parse(result.stdout);
    expect(report).toMatchObject({
      environment: 'SANDBOX',
      productionAuthorized: false,
      reset: true,
      passed: ['enterprise-rollback'],
      rollback: {
        profile: 'enterprise-rollback-v1',
        cipher: 'AES-256-GCM',
        versions: 2,
        baseAuthenticated: true,
        walAuthenticated: true,
        missingKeyRejected: true,
        wrongKeyRejected: true,
        expiredKeyRejected: true,
        retiredWriteRejected: true,
        baseTamperRejected: true,
        walTamperRejected: true,
        pathSwapRejected: true,
        previousKeyRecovered: true,
        liveTakeoverRejected: true,
        ownerTerminated: true,
        losingTargetStopped: true,
        staleRejected: true,
        duplicateRejectedAtGate: true,
        revocationsChecked: true,
        supervisors: 2,
        pausedTargets: 2,
        firstOwners: 1,
        finalEpoch: 2,
        witnessGeneration: 4,
        independentMatch: true,
        unconfirmedBlocked: true,
        refused: [
          'old-successor',
          'missing',
          'truncated',
          'reordered',
          'substituted',
          'offline',
          'old-confirmed',
          'old-promotable',
        ],
        interruptions: ['successor', 'confirmed'],
        coordinatorLosses: 3,
        ownershipRecovered: true,
        staleAfterRestartRejected: true,
        ackReconciled: true,
        decisionPersisted: true,
        resumeStatements: 1,
        promotions: 1,
        orders: 5,
        debits: 5,
        credits: 1,
        gapBytes: 0,
        tailExcluded: true,
        accessVerified: true,
        checkpointMatched: true,
        sourceRemoved: true,
      },
    });
    expect(report.rollback.recoveryMs).toBeLessThanOrEqual(60000);
    expect(result.stdout).not.toMatch(
      /postgresql:|windels-sandbox|@example|WIND-|pg_control|[a-f0-9]{64}|[A-Za-z0-9+/]{43}=/,
    );
  },
  170000,
);

it.skipIf(process.env.WMPC_SANDBOX_TESTS !== '1')(
  'recovers both the witness and coordinator at three decision boundaries',
  () => {
    const result = launch(['enterprise-dual']);
    expect(result.status).toBe(0);
    expect(result.stderr).toBe('');
    const report = JSON.parse(result.stdout);
    expect(report).toMatchObject({
      environment: 'SANDBOX',
      productionAuthorized: false,
      reset: true,
      passed: ['enterprise-dual'],
      dual: {
        profile: 'enterprise-dual-v1',
        cipher: 'AES-256-GCM',
        versions: 2,
        baseAuthenticated: true,
        walAuthenticated: true,
        missingKeyRejected: true,
        wrongKeyRejected: true,
        expiredKeyRejected: true,
        retiredWriteRejected: true,
        baseTamperRejected: true,
        walTamperRejected: true,
        pathSwapRejected: true,
        previousKeyRecovered: true,
        liveTakeoverRejected: true,
        ownerTerminated: true,
        losingTargetStopped: true,
        staleRejected: true,
        duplicateRejectedAtGate: true,
        revocationsChecked: true,
        supervisors: 2,
        pausedTargets: 2,
        firstOwners: 1,
        finalEpoch: 2,
        witnessAuthenticated: true,
        disagreementBlocked: true,
        durableMatch: true,
        witnessRefusals: [
          'wrong-key',
          'missing',
          'partial',
          'corrupt',
          'old-head',
          'stale',
          'conflict',
          'pre-promotion',
        ],
        dualRestarts: ['successor', 'intent', 'confirmed'],
        witnessGeneration: 4,
        independentMatch: true,
        unconfirmedBlocked: true,
        refused: [
          'old-successor',
          'missing',
          'truncated',
          'reordered',
          'substituted',
          'offline',
          'old-confirmed',
          'old-promotable',
        ],
        interruptions: ['successor', 'confirmed'],
        coordinatorLosses: 3,
        ownershipRecovered: true,
        staleAfterRestartRejected: true,
        ackReconciled: true,
        decisionPersisted: true,
        resumeStatements: 1,
        promotions: 1,
        orders: 5,
        debits: 5,
        credits: 1,
        gapBytes: 0,
        tailExcluded: true,
        accessVerified: true,
        checkpointMatched: true,
        sourceRemoved: true,
      },
    });
    expect(report.dual.recoveryMs).toBeLessThanOrEqual(60000);
    expect(result.stdout).not.toMatch(
      /postgresql:|windels-sandbox|@example|WIND-|pg_control|[a-f0-9]{64}|[A-Za-z0-9+/]{43}=/,
    );
  },
  170000,
);

it.skipIf(process.env.WMPC_SANDBOX_TESTS !== '1')(
  'rejects coordinated rollback even when both local histories agree',
  () => {
    const result = launch(['enterprise-anchor']);
    expect(result.status).toBe(0);
    expect(result.stderr).toBe('');
    const report = JSON.parse(result.stdout);
    expect(report).toMatchObject({
      environment: 'SANDBOX',
      productionAuthorized: false,
      reset: true,
      passed: ['enterprise-anchor'],
      anchor: {
        profile: 'enterprise-anchor-v1',
        anchorGeneration: 4,
        anchorOfflineBlocked: true,
        localAgreementVerified: true,
        anchorMatched: true,
        coordinatorLosses: 5,
        pairedRejected: ['elected', 'successor', 'intent'],
        anchorInterruptions: ['successor', 'confirmed'],
        witnessGeneration: 4,
        dualRestarts: ['successor', 'intent', 'confirmed'],
        durableMatch: true,
        ackReconciled: true,
        revocationEnforced: true,
        accessVerified: true,
        checkpointMatched: true,
        tailExcluded: true,
        gapBytes: 0,
        promotions: 1,
        resumeStatements: 1,
        orders: 5,
        debits: 5,
        credits: 1,
        allocations: 1,
      },
    });
    expect(report.anchor.recoveryMs).toBeLessThanOrEqual(60000);
    expect(result.stdout).not.toMatch(
      /postgresql:|windels-sandbox|@example|WIND-|pg_control|[a-f0-9]{64}|[A-Za-z0-9+/]{43}=/,
    );
  },
  170000,
);

it.skipIf(process.env.WMPC_SANDBOX_TESTS !== '1')(
  'cold starts all recovery processes and requires explicit verified recovery',
  () => {
    const result = launch(['enterprise-cold']);
    expect(result.status).toBe(0);
    expect(result.stderr).toBe('');
    const report = JSON.parse(result.stdout);
    expect(report).toMatchObject({
      environment: 'SANDBOX',
      productionAuthorized: false,
      reset: true,
      passed: ['enterprise-cold'],
      cold: {
        profile: 'enterprise-cold-v1',
        coldRestarts: ['successor', 'confirmed'],
        coldPendingRestarts: ['successor', 'confirmed'],
        coldFaults: ['wrong-key', 'missing', 'partial', 'head', 'stale-successor', 'stale-confirmed'],
        coldVerified: true,
        coldRequestBlocked: true,
        anchorGeneration: 4,
        witnessGeneration: 4,
        durableMatch: true,
        anchorMatched: true,
        ackReconciled: true,
        revocationEnforced: true,
        accessVerified: true,
        checkpointMatched: true,
        tailExcluded: true,
        gapBytes: 0,
        promotions: 1,
        resumeStatements: 1,
        orders: 5,
        debits: 5,
        credits: 1,
        allocations: 1,
      },
    });
    expect(report.cold.recoveryMs).toBeLessThanOrEqual(60000);
    expect(result.stdout).not.toMatch(
      /postgresql:|windels-sandbox|@example|WIND-|pg_control|[a-f0-9]{64}|[A-Za-z0-9+/]{43}=/,
    );
  },
  170000,
);
