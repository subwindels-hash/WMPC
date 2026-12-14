import { consult, match, compareAnchor } from './license-enterprise-anchor.mjs';
// Test-only child: on restart the harness supplies the fixed lab inventory,
// never an owner, decision, resume count or expected journal position.
import { existsSync, readFileSync } from 'node:fs';
import { setTimeout as delay } from 'node:timers/promises';
import pg from 'pg';
import { journal, decision, bindingFor } from './license-enterprise-journal.mjs';
import { checkpoint, guard } from './license-enterprise-restore.mjs';
const dir = process.env.HOME;
if (!process.send || process.env.NODE_ENV !== 'test') process.exit(1);
process.on('disconnect', () => process.exit());
function check(ok) {
  if (!ok) throw Error('Unverified recovery state');
}
function live(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    if (e.code === 'ESRCH') return false;
    throw e;
  }
}
process.once(
  'message',
  async ({
    targets,
    tenants,
    pin,
    lsn,
    pids,
    key,
    adminPassword,
    recover,
    coldStart = false,
    anchor = false,
    rollback = false,
  }) => {
    for (const [i, t] of targets.entries()) {
      guard(dir, t.url);
      check(t.path === `${dir}/${i ? 'rival' : 'target'}` && Number(new URL(t.url).port) === t.port);
    }
    check(targets.length === 2 && pids.length === 2 && pids.every((n) => Number.isInteger(n) && n > 1));
    const log = journal(dir, key, bindingFor({ pin, lsn, pids, targets }));
    async function inspect() {
      let head;
      try {
        head = log.load();
      } catch {
        return { status: 'invalid' };
      }
      if (!rollback) return { status: 'matched', head };
      const ref = await consult(dir, { op: 'read' });
      if (!anchor) return { status: match(head, ref), head, ref };
      const external = await consult(dir, { op: 'read' }, true);
      return { head, ref, external, status: compareAnchor(head, ref, external) };
    }
    async function persist(first, state) {
      if (!rollback) return log.save(first, state);
      const { line, parent } = log.plan(first, state);
      const update = { state, parent, next: line.tag };
      if (anchor) check((await consult(dir, { op: 'prepare', ...update }, true)) === true);
      check((await consult(dir, { op: 'prepare', ...update })) === true);
      log.save(first, state, line.tag);
      // Simulate a lost writer between durable append and independent confirmation.
      if (state === 'successor' || state === 'confirmed') process.kill(process.pid, 'SIGKILL');
      check((await consult(dir, { op: 'confirm', ...update })) === true);
      if (anchor) check((await consult(dir, { op: 'confirm', ...update }, true)) === true);
      check((await inspect()).status === 'matched');
    }
    function connect(slot) {
      return new pg.Client({
        host: '127.0.0.1',
        port: targets[slot].port,
        user: 'postgres',
        database: 'wmpc_license_sandbox',
        password: adminPassword,
        connectionTimeoutMillis: 3000,
        query_timeout: 5000,
      });
    }
    async function fenced(slot) {
      if (live(pids[slot]) || existsSync(`${targets[slot].path}/postmaster.pid`)) return false;
      const db = connect(slot);
      try {
        await db.connect();
        return false;
      } catch (e) {
        if (e.code === 'ECONNREFUSED') return true;
        throw e;
      } finally {
        await db.end();
      }
    }
    async function observe(db, slot) {
      const t = targets[slot];
      const {
        rows: [r],
      } = await db.query(
        `SELECT current_setting('data_directory') AS path,pg_postmaster_start_time()::text AS started,
    to_regclass('public.after_target') IS NULL AS excluded,
    CASE WHEN pg_is_in_recovery() THEN CASE WHEN pg_get_wal_replay_pause_state()='paused' AND pg_last_wal_replay_lsn()=$1::pg_lsn AND current_setting('transaction_read_only')='on' THEN 'paused' END
    WHEN current_setting('transaction_read_only')='off' THEN 'writable' END AS status`,
        [lsn],
      );
      check(r.path === t.path && r.started === t.started && r.excluded && r.status);
      check((await checkpoint(t.url, tenants, false, () => {}, true)).pin === pin);
      return r.status;
    }
    function elected(claim) {
      return (
        readFileSync(`${dir}/owner-${claim.epoch}`, 'utf8') ===
        JSON.stringify({ slot: claim.slot, epoch: claim.epoch })
      );
    }
    let coldVerified = !coldStart;
    async function handle({ action, claim }) {
      if (action === 'init') {
        check(!recover);
        check(claim.epoch === 1 && elected(claim) && live(pids[claim.slot]));
        await persist(claim.slot, 'elected');
        return 'elected';
      }
      const { head, status, ref, external } = await inspect();
      const pending = status === 'pending' || status === 'anchor-pending';
      if (status !== 'matched' && !(pending && action === 'verify')) return 'blocked';
      if (action === 'cold-verify') {
        if (!coldStart || coldVerified || status !== 'matched') return 'blocked';
        if (head.slot !== claim.slot || head.epoch !== claim.epoch) return 'stale';
        if (head.epoch !== 2 || !elected(head) || !live(pids[head.slot]) || !(await fenced(1 - head.slot)))
          return 'blocked';
        const db = connect(head.slot);
        await db.connect();
        try {
          const observed = await observe(db, head.slot);
          if (
            !(
              (head.state === 'successor' && observed === 'paused') ||
              (head.state === 'confirmed' && observed === 'writable')
            )
          )
            return 'blocked';
          const latest = await inspect();
          if (
            latest.status !== 'matched' ||
            latest.head.tag !== head.tag ||
            !live(pids[head.slot]) ||
            !(await fenced(1 - head.slot))
          )
            return 'blocked';
          coldVerified = true;
          return 'cold-verified';
        } finally {
          await db.end();
        }
      }
      // Pending confirmation is itself a narrowly scoped verification; it
      // never unlocks ordinary requests until cold-verify subsequently succeeds.
      if (!coldVerified && !(pending && action === 'verify')) return 'blocked';
      if (action === 'takeover') {
        if (
          head.state !== 'elected' ||
          claim.epoch !== 2 ||
          claim.slot !== 1 - head.slot ||
          !(await fenced(head.slot))
        )
          return 'blocked';
        check(live(pids[claim.slot]) && elected(claim));
        await persist(head.slot, 'successor');
        process.kill(process.pid, 'SIGKILL');
        return;
      }
      check(action === 'request' || action === 'verify');
      if (head.slot !== claim.slot || head.epoch !== claim.epoch) return 'stale';
      const slot = head.slot;
      check(head.epoch === 2 && elected(head) && live(pids[slot]) && (await fenced(1 - slot)));
      const db = connect(slot);
      await db.connect();
      try {
        const observed = await observe(db, slot);
        if (action === 'verify') {
          // Only the exact pre-registered transition can complete. In particular,
          // an unconfirmed intent cannot become permission to issue resume SQL.
          if (
            !pending ||
            !(
              (head.state === 'successor' && observed === 'paused') ||
              (head.state === 'confirmed' && observed === 'writable')
            )
          )
            return 'blocked';
          check(log.load().tag === head.tag && live(pids[slot]) && (await fenced(1 - slot)));
          if (status === 'pending') {
            check(
              (await consult(dir, { op: 'confirm', state: head.state, parent: ref.tag, next: head.tag })) ===
                true,
            );
            // The disk histories now agree but the independent update was interrupted.
            if (anchor) process.kill(process.pid, 'SIGKILL');
          } else {
            check(anchor && (await inspect()).status === 'anchor-pending');
            check(
              (await consult(
                dir,
                { op: 'confirm', state: head.state, parent: external.tag, next: head.tag },
                true,
              )) === true,
            );
          }
          check((await inspect()).status === 'matched');
          return 'verified';
        }
        const result = decision(head, claim, observed);
        if (result === 'promote') {
          // Only this branch can issue SQL. A restart with an intent never enters it.
          await persist(1 - slot, 'intent');
          check(live(pids[slot]) && (await fenced(1 - slot)));
          if (rollback) {
            const latest = await inspect();
            check(latest.status === 'matched' && latest.head.state === 'intent' && latest.head.slot === slot);
          }
          await db.query("SET log_statement='all'");
          await db.query('SELECT pg_wal_replay_resume()');
          while ((await db.query('SELECT pg_is_in_recovery() AS recovering')).rows[0].recovering)
            await delay(40);
          process.kill(process.pid, 'SIGKILL');
          return;
        }
        if (result === 'reconcile') await persist(1 - slot, 'confirmed');
        return result;
      } finally {
        await db.end();
      }
    }
    // Serialize requests, including duplicate deliveries during verification.
    let queue = Promise.resolve();
    process.on('message', (msg) => {
      queue = queue
        .then(() => handle(msg))
        .then((result) => process.send(result))
        .catch(() => process.exit(1));
    });
    if (!recover) return process.send('online');
    const { status, head } = await inspect();
    process.send(status === 'matched' ? head.state : status);
  },
);
