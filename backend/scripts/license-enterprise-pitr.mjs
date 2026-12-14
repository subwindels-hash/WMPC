// Private launcher only: no caller-supplied recovery targets or archive commands.
import { compete } from './license-enterprise-race.mjs';
import { restartVault } from './license-enterprise-restart.mjs';
import { recoveryVault } from './license-enterprise-encryption.mjs';
import { fingerprintTree, mediaStatus, promotionGate } from './license-enterprise-integrity.mjs';
import {
  readFileSync,
  appendFileSync,
  chmodSync,
  cpSync,
  existsSync,
  mkdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { setTimeout as delay } from 'node:timers/promises';
import pg from 'pg';
import { checkpoint, guard, tenantIds } from './license-enterprise-restore.mjs';

function ensure(ok) {
  if (!ok) throw Error('Recovery invariant failed');
}
const elapsed = (start) => Math.ceil(performance.now() - start);
async function until(test) {
  const end = performance.now() + 15000;
  do {
    if (await test()) return;
    await delay(60);
  } while (performance.now() < end);
  throw Error('Recovery deadline exceeded');
}
export async function recoverPoint(options) {
  guard(options.dir, options.primary);
  const vault = options.restart
    ? restartVault(options.dir, options.phase, options.custody, options.crash)
    : options.encrypted
      ? recoveryVault(options.dir)
      : null;
  try {
    return await rehearse(options, vault);
  } finally {
    await vault?.close();
  }
}
async function rehearse(
  {
    dir,
    primary,
    run,
    stop,
    port,
    scenariosOn,
    phase,
    adminPassword,
    restart = false,
    custody = false,
    crash = false,
    race = false,
    coordinator = false,
    rollback = false,
    dual = false,
    anchor = false,
    cold = false,
    integrity = false,
  },
  vault,
) {
  const source = `${dir}/pg`,
    base = `${dir}/base`,
    wal = `${dir}/wal`,
    target = `${dir}/target`;
  const main = { base, wal },
    spare = { base: `${dir}/spare-base`, wal: `${dir}/spare-wal` };
  const original = Number(new URL(primary).port);
  const destination = new URL(primary);
  let listen = await port();
  if (listen === original) listen = await port();
  ensure(listen !== original);
  destination.port = String(listen);
  async function query(endpoint, sql, params = []) {
    const db = new pg.Client({
      host: '127.0.0.1',
      port: endpoint,
      user: 'postgres',
      database: 'wmpc_license_sandbox',
      password: adminPassword,
      connectionTimeoutMillis: 3000,
      query_timeout: 5000,
    });
    await db.connect();
    try {
      return (await db.query(sql, params)).rows[0];
    } finally {
      await db.end();
    }
  }
  const start = (path, n) =>
    run('pg_ctl', ['-D', path, '-l', `${path}.log`, '-o', `-h 127.0.0.1 -k ${dir} -p ${n}`, '-w', 'start']);
  function copy(from, to) {
    cpSync(from, to, { recursive: true, force: false, errorOnExist: true });
    chmodSync(to, 0o700);
  }
  phase('base');
  const began = performance.now();
  stop(source);
  ensure(!existsSync(`${source}/postmaster.pid`));
  if (vault) {
    phase('encrypt-base');
    if (!restart) vault.rotate();
    await vault.encrypt('base', source);
    if (!restart) vault.rotate();
  } else copy(source, base);
  const pin = integrity ? { base: fingerprintTree(source) } : null;
  if (integrity) copy(source, spare.base);
  const backupMs = elapsed(began);
  const archives = integrity ? [wal, spare.wal] : [wal];
  for (const path of archives) mkdirSync(path, { mode: 0o700 });
  const archiveCommand = archives
    .map((path) => `(test ! -f ${path}/%f && cp %p ${path}/%f || cmp -s %p ${path}/%f)`)
    .join(' && ');
  appendFileSync(
    `${source}/postgresql.auto.conf`,
    `\narchive_mode = on\narchive_command = '${archiveCommand}'\n`,
  );
  start(source, original);
  if (integrity) await query(original, "SELECT pg_create_restore_point('enterprise_early')");
  phase('late-writes');
  await scenariosOn(primary, 'source');
  const tenants = tenantIds(dir);
  const before = await checkpoint(primary, tenants, false, phase, true);
  phase('archive');
  const { lsn } = await query(original, "SELECT pg_create_restore_point('enterprise_verified') lsn");
  const { segment } = await query(original, 'SELECT pg_walfile_name($1::pg_lsn) segment', [lsn]);
  ensure(/^[0-9A-F]{24}$/.test(segment));
  // This committed marker is in the archived tail, but MUST NOT appear at the target.
  await query(original, 'CREATE TABLE public.after_target AS SELECT 1 AS sentinel');
  const { file, present } = await query(
    original,
    "SELECT pg_walfile_name(pg_current_wal_flush_lsn()) file, to_regclass('public.after_target') IS NOT NULL AS present",
  );
  ensure(present && /^[0-9A-F]{24}$/.test(file));
  await query(original, 'SELECT pg_switch_wal()');
  await until(
    async () => existsSync(`${source}/pg_wal/archive_status/${file}.done`) && existsSync(`${wal}/${file}`),
  );
  phase('loss');
  const loss = performance.now();
  stop(source);
  ensure(!existsSync(`${source}/postmaster.pid`));
  if (vault) {
    phase('encrypt-wal');
    await vault.encrypt('wal', wal);
    rmSync(wal, { recursive: true });
  }
  rmSync(source, { recursive: true });
  ensure(!existsSync(source));
  let media = integrity ? spare : main;
  if (vault) {
    ensure(!existsSync(base) && !existsSync(wal));
    phase('key-controls');
    if (!restart) vault.verifyFaults(segment);
    phase('decrypt');
    media = await vault.restore();
    await vault.close();
  }
  if (integrity) {
    phase('seal');
    // The archiver has stopped. Include the complete, stable directory.
    pin.wal = fingerprintTree(wal);

    ensure(mediaStatus(main, pin) === 'verified' && mediaStatus(spare, pin) === 'verified');
    phase('missing-segment');
    rmSync(`${wal}/${segment}`);
    ensure(mediaStatus(main, pin) === 'archive-mismatch');
    phase('corrupt-base');
    const control = `${base}/global/pg_control`;
    const bytes = readFileSync(control);
    ensure(bytes.length > 0);
    bytes[0] ^= 1;
    writeFileSync(control, bytes);
    ensure(mediaStatus({ base, wal: spare.wal }, pin) === 'base-mismatch');
    // Discard both faulted inputs before attempting any recovery.
    rmSync(base, { recursive: true });
    rmSync(wal, { recursive: true });
  }
  const primaryTarget = { path: target, port: listen, url: destination.href };
  async function replay(early = false, node = primaryTarget) {
    const { path: target, port: listen } = node;
    if (integrity) ensure(mediaStatus(media, pin) === 'verified');
    copy(media.base, target);
    if (integrity) ensure(fingerprintTree(target) === pin.base);
    writeFileSync(`${target}/recovery.signal`, '', { flag: 'wx' });
    const name = early ? 'enterprise_early' : 'enterprise_verified';
    appendFileSync(
      `${target}/postgresql.auto.conf`,
      `\nrestore_command = 'cp ${media.wal}/%f %p'\nrecovery_target_name = '${name}'\nrecovery_target_action = 'pause'\n`,
    );
    start(target, listen);
    await until(
      async () =>
        (
          await query(
            listen,
            "SELECT pg_is_in_recovery() AND pg_get_wal_replay_pause_state()='paused' AS paused",
          )
        ).paused,
    );
    return inspect(listen);
  }
  function inspect(listen) {
    return query(
      listen,
      `SELECT pg_wal_lsn_diff($1::pg_lsn,pg_last_wal_replay_lsn())::int gap, current_setting('transaction_read_only')='on' AND pg_is_in_recovery() AND pg_get_wal_replay_pause_state()='paused' AS fenced, to_regclass('public.after_target') IS NULL AS excluded`,
      [lsn],
    );
  }
  const readState = () => checkpoint(destination.href, tenants, false, phase, true);
  let promotions = 0;
  const resume = async (node = primaryTarget) => {
    const listen = node.port;
    promotions++;
    await query(listen, 'SELECT pg_wal_replay_resume()');
    await until(async () => (await query(listen, 'SELECT NOT pg_is_in_recovery() AS ready')).ready);
    ensure((await query(listen, "SELECT to_regclass('public.after_target') IS NULL AS excluded")).excluded);
  };
  async function discardPaused() {
    ensure(
      promotions === 0 &&
        (
          await query(
            listen,
            "SELECT pg_is_in_recovery() AND pg_get_wal_replay_pause_state()='paused' AS paused",
          )
        ).paused,
    );
    stop(target);
    ensure(!existsSync(`${target}/postmaster.pid`));
    rmSync(target, { recursive: true });
  }
  if (integrity) {
    phase('early-point');
    const early = await replay(true);
    ensure(early.gap > 0 && (await promotionGate(early, before.pin, readState, resume)) === 'wrong-point');
    await discardPaused();
  }
  phase('first-replay');
  const first = await replay();
  ensure(first.gap === 0 && first.fenced && first.excluded && (await readState()).pin === before.pin);
  if (integrity) {
    phase('wrong-checkpoint');
    const mismatch = (before.pin[0] === '0' ? '1' : '0') + before.pin.slice(1);
    ensure((await promotionGate(first, mismatch, readState, resume)) === 'wrong-state');
  }
  phase('interrupt');
  await discardPaused();
  const retry = performance.now();
  const interruptedMs = Math.floor(retry - loss);
  phase('retry');
  const final = await replay();
  const gapBytes = final.gap;
  let winner = primaryTarget,
    raceMetrics;
  if (race) {
    phase('rival');
    let rivalPort = await port();
    if (rivalPort === original) rivalPort = await port();
    ensure(rivalPort !== original && rivalPort !== listen);
    const url = new URL(primary);
    url.port = String(rivalPort);
    const rival = { path: `${dir}/rival`, port: rivalPort, url: url.href };
    const other = await replay(false, rival);
    ensure([final, other].every((r) => r.gap === 0 && r.excluded && r.fenced));
    const targets = [primaryTarget, rival];
    const verify = async (node) => {
      const row = await inspect(node.port);
      return (
        row.fenced &&
        row.excluded &&
        row.gap === 0 &&
        (await checkpoint(node.url, tenants, false, phase, true)).pin === before.pin
      );
    };
    const fence = async (node) => {
      stop(node.path);
      try {
        await query(node.port, 'SELECT 1');
      } catch (e) {
        if (e.code === 'ECONNREFUSED') return;
        throw e;
      }
      throw Error('Target still reachable');
    };
    if (coordinator)
      for (const node of targets)
        node.started = (await query(node.port, 'SELECT pg_postmaster_start_time()::text AS started')).started;
    const result = await compete({
      inventory: coordinator ? { lsn, adminPassword, rollback, dual, anchor, cold } : null,
      dir,
      targets,
      tenants,
      pin: before.pin,
      phase,
      verify,
      fence,
      resume,
    });
    winner = result.winner;
    raceMetrics = result.metrics;
    if (coordinator) promotions = raceMetrics.resumeStatements;
  } else {
    phase('resume');
    ensure((await promotionGate(final, before.pin, readState, resume)) === 'promoted');
  }
  ensure(promotions === 1);
  const restoreMs = elapsed(retry);
  ensure((await checkpoint(winner.url, tenants, true, phase, true)).pin === before.pin);
  phase('permissions');
  await scenariosOn(winner.url, 'restored', tenants);
  ensure((await checkpoint(winner.url, tenants, false, phase, true)).pin === before.pin);
  const recoveryMs = elapsed(loss);
  phase('objectives');
  ensure(recoveryMs <= 60000);
  return {
    ...(restart ? { ...vault.audit(), promotions } : {}),
    ...(vault && !restart
      ? {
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
          promotions,
        }
      : {}),
    ...raceMetrics,
    profile: cold
      ? 'enterprise-cold-v1'
      : anchor
        ? 'enterprise-anchor-v1'
        : dual
          ? 'enterprise-dual-v1'
          : rollback
            ? 'enterprise-rollback-v1'
            : coordinator
              ? 'enterprise-coordinator-v1'
              : race
                ? 'enterprise-race-v1'
                : crash
                  ? 'enterprise-crash-v1'
                  : custody
                    ? 'enterprise-custody-v1'
                    : restart
                      ? 'enterprise-restart-v1'
                      : vault
                        ? 'enterprise-encrypted-v1'
                        : integrity
                          ? 'enterprise-integrity-v1'
                          : 'enterprise-pitr-v1',
    ...(integrity
      ? {
          missingWalRejected: true,
          corruptBaseRejected: true,
          earlyPointRejected: true,
          wrongCheckpointRejected: true,
          spareVerified: true,
          promotions,
        }
      : {}),
    tenants: 3,
    ...before.totals,
    checkpointMatched: true,
    accessVerified: true,
    missingRejected: true,
    duplicateRejected: true,
    sourceRemoved: true,
    interrupted: true,
    retryMatched: true,
    tailExcluded: true,
    revocationEnforced: true,
    gapBytes,
    recoveryBudgetMs: 60000,
    backupMs,
    interruptedMs,
    restoreMs,
    recoveryMs,
  };
}
