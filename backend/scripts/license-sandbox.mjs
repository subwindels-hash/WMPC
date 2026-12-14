// A bounded local scenario runner, never a server or a deployment switch.
import { execFileSync, spawn } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { z } from 'zod';
import { disasterMetrics, continuityMetrics, recoveryMetrics } from './license-review/evidence.mjs';
import compiled from './license-sdk-workers.json' with { type: 'json' };

const scenarios = new Map([
  ['installation', 'checks licensing profile isolation and signed lifecycle'],
  ['billing', 'prices amendments from the current plan'],
  ['webhooks', 'delivers scoped licensing webhooks'],
]);
const requested = process.argv.slice(2);
const limit =
  requested.length === 2 && requested[0] === 'console' && /^--seconds=([1-9]\d{0,2})$/.exec(requested[1]);
const seconds = limit ? Number(limit[1]) : 300;
if (limit && seconds <= 300) requested.pop();
const integrity = requested.length === 1 && requested[0] === 'enterprise-integrity';
const crash = requested.length === 1 && requested[0] === 'enterprise-crash';
const custody = crash || (requested.length === 1 && requested[0] === 'enterprise-custody');
const restart = custody || (requested.length === 1 && requested[0] === 'enterprise-restart');
const cold = requested.length === 1 && requested[0] === 'enterprise-cold';
const anchor = cold || (requested.length === 1 && requested[0] === 'enterprise-anchor');
const dual = anchor || (requested.length === 1 && requested[0] === 'enterprise-dual');
const rollback = dual || (requested.length === 1 && requested[0] === 'enterprise-rollback');
const coordinator = rollback || (requested.length === 1 && requested[0] === 'enterprise-coordinator');
const race = coordinator || (requested.length === 1 && requested[0] === 'enterprise-race');
const encrypted = race || restart || (requested.length === 1 && requested[0] === 'enterprise-encrypted');
const pitr = encrypted || integrity || (requested.length === 1 && requested[0] === 'enterprise-pitr');
const enterprise = pitr || (requested.length === 1 && requested[0] === 'enterprise-restore');
const seedTests = [
  'reserves paid enterprise recovery seats',
  'hands organization operation',
  'keeps a partial credit on hold until staff allocate it to exactly one purchased unit (mixed: true)',
];
if (enterprise) scenarios.set(requested[0], 'checks restored enterprise access');
const live = requested.length === 1 && requested[0] === 'registry-continuity';
const disaster = requested.length === 1 && requested[0] === 'registry-disaster';
const resilience = requested.length === 1 && requested[0] === 'registry-resilience';
const registry = requested.length === 1 && requested[0] === 'registry';
const desk = requested.length === 1 && requested[0] === 'registry-console';
const interactive = desk || (requested.length === 1 && requested[0] === 'console');
const selected = requested.length ? requested : [...scenarios.keys()];
// Native clients are explicit, so the default run never silently skips a missing runtime.
scenarios.set('sdk-typescript', 'exercises official typescript installation client');
scenarios.set('sdk-python', 'exercises official python installation client');
scenarios.set('sdk-php', 'exercises official php installation client');
for (const name of ['wordpress', 'multisite', 'recovery', 'java', 'dotnet'])
  scenarios.set('sdk-' + name, `exercises official ${name} installation client`);
for (const name of ['typescript', 'php', 'python', 'java', 'dotnet'])
  scenarios.set('https-' + name, `checks default HTTPS ${name} installation client`);
const needs = (name) => selected.includes(`sdk-${name}`) || selected.includes(`https-${name}`);
if (live) scenarios.set('registry-continuity', 'switches the streaming registry');
if (disaster) scenarios.set('registry-disaster', 'rebuilds the isolated registry');
if (resilience) scenarios.set('registry-resilience', 'recovers the disposable registry');
if (registry) scenarios.set('registry', 'rehearses the isolated application registry');
if (interactive) scenarios.set(requested[0], 'hosts the disposable licensing console');
const root = fileURLToPath(new URL('../', import.meta.url));
process.chdir(root);
let stage = 'preflight';
const report = {
  environment: 'SANDBOX',
  productionAuthorized: false,
  passed: [],
  reset: false,
};
const secret = () => randomBytes(32).toString('hex');
async function port() {
  const socket = createServer();
  socket.listen(0, '127.0.0.1');
  await once(socket, 'listening');
  const { port } = socket.address();
  socket.close();
  await once(socket, 'close');
  return port;
}

async function run() {
  if (
    process.platform !== 'linux' ||
    process.arch !== 'x64' ||
    !process.getuid() ||
    [process.env.NODE_ENV, process.env.DEPLOYMENT_ENVIRONMENT].some(
      (v) => v && !['test', 'development'].includes(v),
    ) ||
    selected.some((v) => !scenarios.has(v)) ||
    new Set(selected).size !== selected.length ||
    ['.env', '.env.local', '.env.test', '.env.test.local'].some(existsSync)
  )
    throw Error();
  // Probe the built runner, not just the executable: this also exercises
  // Gson or libsodium loading and an independent ephemeral signing key.
  for (const [name, args] of Object.entries(compiled)) {
    if (!needs(name)) continue;
    stage = name;
    const probe = {
      origin: 'https://sandbox.windels.invalid',
      tenantId: 1,
      productId: 1,
      installationId: '33000000-3333-4333-8333-333333333333',
      environment: 'STAGING',
    };
    const output = execFileSync(resolve('.local/bin', name), args, {
      env: {},
      stdio: ['pipe', 'pipe', 'ignore'],
      timeout: 10000,
      maxBuffer: 4096,
      input: JSON.stringify(probe) + '\n',
      encoding: 'utf8',
    });
    const { result } = JSON.parse(output);
    if (result.installationId !== probe.installationId || !/^[a-zA-Z0-9_-]{43}$/.test(result.publicKey))
      throw Error();
  }
  const wordpress = selected.some((v) => ['sdk-wordpress', 'sdk-multisite', 'sdk-recovery'].includes(v));
  if (wordpress || needs('php')) {
    stage = 'php';
    execFileSync(
      resolve('.local/bin/php'),
      ['-r', 'exit(PHP_VERSION_ID >= 80100 && extension_loaded("sodium") ? 0 : 1);'],
      { env: {}, stdio: 'ignore', timeout: 10000 },
    );
  }
  if (wordpress) {
    stage = 'wordpress';
    if (
      !existsSync('.local/wordpress/wp-settings.php') ||
      !existsSync('.local/sqlite-database-integration/db.copy')
    )
      throw Error();
    execFileSync(
      resolve('.local/bin/php'),
      ['-r', 'exit(extension_loaded("pdo_sqlite") && extension_loaded("zip") ? 0 : 1);'],
      { env: {}, stdio: 'ignore', timeout: 10000 },
    );
  }
  if (needs('python')) {
    stage = 'python';
    execFileSync(
      resolve('.venv/bin/python'),
      [
        '-I',
        '-B',
        '-c',
        'from cryptography import __version__; import sys; sys.exit(int(__version__.split(".")[0]) < 44)',
      ],
      { env: {}, stdio: 'ignore', timeout: 10000 },
    );
  }
  const native = resolve('node_modules/@embedded-postgres/linux-x64/native');
  const dir = mkdtempSync('/tmp/windels-sandbox-');
  const data = `${dir}/pg`;
  // Allowlist child configuration. Do not forward developer URLs, provider
  // settings, signing keys, dotenv files, Node options or payment credentials.
  const env = {
    PATH: '/usr/bin:/bin',
    HOME: dir,
    TMPDIR: dir,
    LANG: 'C',
    LD_LIBRARY_PATH: `${native}/lib`,
  };
  const nativeRun = (name, args) =>
    execFileSync(`${native}/bin/${name}`, args, {
      env,
      stdio: 'ignore',
      timeout: 60000,
    });
  const replicaPassword = live ? secret() : null;
  let control, standbyAdmin;
  let bridge, channel;
  let queue,
    active,
    cancelled = false;
  function interrupt() {
    cancelled = true;
    active?.kill('SIGTERM');
    queue?.kill('SIGTERM');
  }
  process.on('SIGINT', interrupt);
  process.on('SIGTERM', interrupt);
  async function worker(args, extra) {
    if (cancelled) throw Error();
    active = spawn(process.execPath, args, {
      env: { ...env, ...extra },
      stdio: 'ignore',
      timeout: extra.WMPC_SANDBOX_SOCKET ? 330000 : 120000,
    });
    const [code] = await once(active, 'close');
    active = undefined;
    if (code !== 0 || cancelled) throw Error();
  }
  const systems = new Set();
  const target = `${dir}/target`;
  function stopCluster(path) {
    if (existsSync(`${path}/postmaster.pid`)) nativeRun('pg_ctl', ['-D', path, '-m', 'fast', '-w', 'stop']);
  }
  // Independent from the fixture's logical archive: compare every current head
  // through separate runtime-role connections before loss and after recovery.
  async function headCheckpoint(connectionString, tenants) {
    const db = new pg.Client({ connectionString });
    await db.connect();
    try {
      await db.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
      await db.query('SET LOCAL ROLE wmpc_runtime');
      const heads = [];
      for (const tenant of tenants) {
        await db.query("SELECT set_config('app.tenant_id',$1,true)", [tenant]);
        const { rows } =
          await db.query(`SELECT a.tenant_id,a.id,a.seq,e.action,e.state,e.revision,r.digest,e.request_digest
          FROM registry_lab.apps a JOIN registry_lab.events e ON (a.tenant_id,a.id,a.seq)=(e.tenant_id,e.app_id,e.seq)
          JOIN registry_lab.revisions r ON (r.tenant_id,r.app_id,r.revision)=(e.tenant_id,e.app_id,e.revision)
          ORDER BY a.id`);
        if (
          rows.some((h) => h.tenant_id !== tenant) ||
          rows.filter((h) => h.state === 'REVOKED').length !== 1
        )
          throw Error();
        heads.push(...rows);
      }
      await db.query('COMMIT');
      if (heads.length !== 25 || heads.reduce((n, h) => n + h.seq, 0) !== 55) throw Error();
      return createHash('sha256').update(JSON.stringify(heads)).digest('hex');
    } finally {
      await db.end();
    }
  }
  async function provision(data) {
    stage = data === target ? 'target:postgres' : 'postgres';
    const dbPort = await port();
    const password = secret();
    if (live || pitr) standbyAdmin = password;
    writeFileSync(`${dir}/pw`, password, { mode: 0o600 });
    nativeRun('initdb', [
      '-D',
      data,
      '-U',
      'postgres',
      '--auth=scram-sha-256',
      `--pwfile=${dir}/pw`,
      '-E',
      'UTF8',
      '--no-locale',
    ]);
    rmSync(`${dir}/pw`);
    nativeRun('pg_ctl', [
      '-D',
      data,
      '-l',
      `${dir}/postgres.log`,
      '-o',
      `-h 127.0.0.1 -k ${dir} -p ${dbPort}`,
      '-w',
      'start',
    ]);
    const admin = new pg.Client({
      host: '127.0.0.1',
      port: dbPort,
      user: 'postgres',
      password,
      database: 'postgres',
      ssl: false,
    });
    const appPassword = secret();
    try {
      await admin.connect();
      if (live) await admin.query(`CREATE ROLE lab_stream LOGIN REPLICATION PASSWORD '${replicaPassword}'`);
      if (disaster) {
        const {
          rows: [row],
        } = await admin.query('SELECT system_identifier FROM pg_control_system()');
        if (!row.system_identifier || systems.has(row.system_identifier)) throw Error();
        systems.add(row.system_identifier);
      }
      await admin.query(`CREATE ROLE wmpc LOGIN CREATEROLE PASSWORD '${appPassword}'`);
      await admin.query('CREATE ROLE wmpc_runtime NOLOGIN');
      await admin.query('GRANT wmpc_runtime TO wmpc WITH INHERIT TRUE, SET TRUE');
      await admin.query('CREATE DATABASE wmpc_license_sandbox OWNER wmpc');
    } finally {
      await admin.end();
    }
    const DATABASE_URL = `postgresql://wmpc:${appPassword}@127.0.0.1:${dbPort}/wmpc_license_sandbox`;
    stage = data === target ? 'target:migrations' : 'migrations';
    await worker(['scripts/pg-evidence/apply-migrations.mjs'], {
      DATABASE_URL,
    });
    return DATABASE_URL;
  }
  try {
    const DATABASE_URL = await provision(data);
    stage = 'queue';
    const redisPort = await port();
    queue = spawn(process.execPath, ['scripts/miniredis.mjs'], {
      env: { ...env, REDIS_HOST: '127.0.0.1', REDIS_PORT: String(redisPort) },
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    await new Promise((resolve, reject) => {
      const timeout = setTimeout(reject, 10000);
      queue.once('error', reject);
      queue.once('exit', () => {
        clearTimeout(timeout);
        reject();
      });
      queue.stdout.on('data', (chunk) => {
        if (chunk.toString().includes(`listening on 127.0.0.1:${redisPort}`)) {
          clearTimeout(timeout);
          resolve();
        }
      });
    });
    if (live) {
      const { continuity } = await import('./license-continuity.mjs');
      control = await continuity({
        dir,
        primary: DATABASE_URL,
        port,
        run: nativeRun,
        stop: stopCluster,
        replicaPassword,
        standbyAdmin,
        phase: (name) => (stage = `continuity:${name}`),
      });
    }
    if (interactive) {
      stage = 'console';
      bridge = createServer({ allowHalfOpen: true }, (socket) => {
        if (channel) return socket.destroy();
        channel = socket;
        socket.on('error', interrupt);
        socket.pipe(process.stdout, { end: false });
        process.stdin.pipe(socket);
        socket.on('end', () => {
          process.stdin.unpipe(socket);
          process.stdin.pause();
          socket.end();
        });
      });
      bridge.listen(`${dir}/console.sock`);
      await once(bridge, 'listening');
    } else if (!live) stage = 'scenarios';
    async function scenariosOn(DATABASE_URL, phase, checkpoint) {
      const results = `${dir}/${phase ?? 'report'}.json`;
      await worker(
        [
          'node_modules/vitest/vitest.mjs',
          'run',
          'tests/licenseActivation.test.ts',
          '--maxWorkers=1',
          '-t',
          enterprise && phase === 'source'
            ? seedTests.map((title) => title.replaceAll('(', '\\(').replaceAll(')', '\\)')).join('|')
            : selected.map((v) => scenarios.get(v)).join('|'),
          '--reporter=json',
          `--outputFile=${results}`,
        ],
        {
          NODE_ENV: 'test',
          DEPLOYMENT_ENVIRONMENT: 'test',
          DATABASE_URL,
          REDIS_URL: `redis://127.0.0.1:${redisPort}`,
          JWT_ACCESS_SECRET: secret(),
          JWT_REFRESH_SECRET: secret(),
          ...(interactive
            ? {
                WMPC_SANDBOX_SOCKET: `${dir}/console.sock`,
                WMPC_SANDBOX_SECONDS: String(seconds),
              }
            : {}),
          ...(resilience ? { WMPC_RECOVERY_STAGE: `${dir}/recovery-stage` } : {}),
          ...(enterprise
            ? {
                WMPC_ENTERPRISE_PHASE: phase,
                ...(pitr ? { WMPC_ENTERPRISE_PITR: '1' } : {}),
                ...(checkpoint ? { WMPC_ENTERPRISE_TENANTS: JSON.stringify(checkpoint) } : {}),
              }
            : {}),
          ...(phase && !enterprise
            ? {
                WMPC_DISASTER_PHASE: phase,
                ...(checkpoint ? { WMPC_DISASTER_PINS: JSON.stringify(checkpoint) } : {}),
              }
            : {}),
          ...(live ? { WMPC_FOLLOWER_PORT: String(control.standbyPort) } : {}),
          ...(registry || desk || resilience || disaster || live ? { WMPC_REGISTRY_LAB: 'disposable' } : {}),
          WMPC_ACTIVATION_DB_TESTS: '1',
          WMPC_LICENSE_SANDBOX: 'local-v1',
          LICENSE_PUBLIC_ORIGIN: 'https://sandbox.windels.invalid',
        },
      );
      const assertions = JSON.parse(readFileSync(results, 'utf8')).testResults.flatMap(
        (s) => s.assertionResults,
      );
      if (enterprise) {
        const expected = phase === 'source' ? seedTests : [scenarios.get(requested[0])];
        const passed = assertions.filter((a) => a.status === 'passed');
        if (
          passed.length !== expected.length ||
          !expected.every((t) => passed.some((a) => a.title.startsWith(t)))
        )
          throw Error();
        return;
      }
      for (const name of selected) {
        if (!assertions.some((a) => a.title.startsWith(scenarios.get(name)) && a.status === 'passed'))
          throw Error();
        if (phase !== 'source') report.passed.push(name);
      }
    }
    if (enterprise) {
      stage = 'enterprise:seed';
      const { restoreEnterprise } = await import('./license-enterprise-restore.mjs');
      const restore = pitr ? (await import('./license-enterprise-pitr.mjs')).recoverPoint : restoreEnterprise;
      if (!pitr) await scenariosOn(DATABASE_URL, 'source');
      // The exclusive enterprise scenario has already passed the allowlist.
      const gate = pitr ? requested[0].slice('enterprise-'.length) : 'enterprise';
      report[gate] = await restore({
        integrity,
        encrypted,
        restart,
        custody,
        crash,
        race,
        coordinator,
        rollback,
        dual,
        anchor,
        cold,
        adminPassword: standbyAdmin,
        dir,
        primary: DATABASE_URL,
        run: nativeRun,
        stop: stopCluster,
        port,
        scenariosOn,
        phase: (name) => {
          stage = `enterprise:${name}`;
        },
      });
      report.passed.push(requested[0]);
      stage = 'enterprise:cleanup';
    } else if (disaster) {
      stage = 'source:exercise';
      await scenariosOn(DATABASE_URL, 'source');
      stage = 'source:checkpoint';
      const pin = z.string().regex(/^[0-9a-f]{64}$/);
      const checkpoint = z
        .strictObject({
          base: pin,
          latest: pin,
          delta: pin,
          tenants: z.array(z.number().int().positive()).length(2),
        })
        .parse(JSON.parse(readFileSync(`${dir}/checkpoint`, 'utf8')));
      if (new Set(checkpoint.tenants).size !== 2) throw Error();
      const witnessed = await headCheckpoint(DATABASE_URL, checkpoint.tenants);
      rmSync(`${dir}/checkpoint`);
      stage = 'source:offline';
      const start = performance.now();
      stopCluster(data);
      rmSync(data, { recursive: true });
      const destination = await provision(target);
      stage = 'target:restore';
      await scenariosOn(destination, 'target', checkpoint);
      stage = 'target:checkpoint';
      if ((await headCheckpoint(destination, checkpoint.tenants)) !== witnessed) throw Error();
      stage = 'target:report';
      const metrics = disasterMetrics.parse(JSON.parse(readFileSync(`${dir}/metrics`, 'utf8')));
      report.disaster = {
        profile: 'registry-disaster-v1',
        clusters: systems.size,
        checkpointMatched: true,
        ...metrics,
        recoveryMs: Math.ceil(performance.now() - start),
      };
      stage = 'target:cleanup';
    } else await scenariosOn(DATABASE_URL);
    if (queue.exitCode !== null || queue.signalCode || cancelled) throw Error();
    if (live) {
      const times = control.metrics();
      stage = 'continuity:report';
      const summary = continuityMetrics.parse(JSON.parse(readFileSync(`${dir}/continuity.json`, 'utf8')));
      report.continuity = { profile: 'registry-continuity-v1', ...summary, ...times };
      stage = 'continuity:cleanup';
    }
    if (resilience) {
      stage = 'registry:report';
      const metrics = recoveryMetrics.parse(JSON.parse(readFileSync(`${dir}/recovery-stage`, 'utf8')));
      report.recovery = { profile: 'registry-recovery-v1', snapshot: 'logical', ...metrics };
      stage = 'registry:cleanup';
    }
  } catch (error) {
    if (resilience && stage === 'scenarios' && existsSync(`${dir}/recovery-stage`)) {
      const phase = readFileSync(`${dir}/recovery-stage`, 'utf8');
      if (
        ['setup', 'worker', 'capacity', 'evidence', 'snapshot', 'restore', 'reconcile', 'authority'].includes(
          phase,
        )
      )
        stage = `registry:${phase}`;
    }
    throw error;
  } finally {
    if (channel) {
      process.stdin.unpipe(channel);
      process.stdin.pause();
      channel.destroy();
    }
    control?.close();
    bridge?.close();
    if (queue && queue.exitCode === null && !queue.signalCode) {
      const stopped = once(queue, 'close');
      queue.kill('SIGTERM');
      await stopped;
    }
    // Attempt every shutdown even if a sibling fails. Never remove a live data directory.
    const clusters = [data, target];
    if (race) clusters.push(`${dir}/rival`);
    const stops = await Promise.allSettled(clusters.map(async (path) => stopCluster(path)));
    if (stops.some((result) => result.status === 'rejected')) throw Error('Cluster cleanup failed');
    rmSync(dir, { recursive: true, force: true });
    report.reset = true;
  }
}
try {
  await run();
} catch {
  report.failedAt = stage;
  process.exitCode = 1;
}
console.log(JSON.stringify(report));
