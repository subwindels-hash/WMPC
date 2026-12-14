// Called only by the private registry-continuity launcher. Never take paths,
// ports or database control commands from the dashboard or marketplace.
import { chmodSync, cpSync, existsSync, rmSync, writeFileSync, renameSync, appendFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { once } from 'node:events';
import { setTimeout as wait } from 'node:timers/promises';
import pg from 'pg';

export async function continuity({ dir, primary, port, run, stop, replicaPassword, standbyAdmin, phase }) {
  const old = `${dir}/pg`,
    next = `${dir}/target`,
    seed = `${dir}/seed`;
  const primaryPort = Number(new URL(primary).port),
    standbyPort = await port();
  const destination = new URL(primary);
  destination.port = String(standbyPort);
  const standby = destination.href;
  // Pausing replay is a launcher-only fault injection. No administrative
  // connection or password is passed to the registry test process.
  const faultAdmin = {
    host: '127.0.0.1',
    port: standbyPort,
    database: 'postgres',
    user: 'postgres',
    password: standbyAdmin,
    ssl: false,
  };
  const sock = `${dir}/continuity.sock`;
  const start = (path, listen) =>
    run('pg_ctl', [
      '-D',
      path,
      '-l',
      `${path}.log`,
      '-o',
      `-h 127.0.0.1 -k ${dir} -p ${listen} -c wal_keep_size=256MB -c wal_retrieve_retry_interval=100ms`,
      '-w',
      'start',
    ]);
  function follow(path, upstream, listen) {
    chmodSync(path, 0o700);
    writeFileSync(`${path}/standby.signal`, '', { flag: 'wx' });
    appendFileSync(
      `${path}/postgresql.auto.conf`,
      `\nprimary_conninfo = 'host=127.0.0.1 port=${upstream} user=lab_stream application_name=lab_follower passfile=${dir}/stream.pass sslmode=disable'\n`,
    );
    start(path, listen);
  }
  async function query(connectionString, sql, args = []) {
    const db = new pg.Client({
      ...(typeof connectionString === 'string' ? { connectionString } : connectionString),
      connectionTimeoutMillis: 2000,
      query_timeout: 3000,
    });
    await db.connect();
    try {
      return (await db.query(sql, args)).rows[0];
    } finally {
      await db.end();
    }
  }
  async function replay(url, lsn) {
    const deadline = performance.now() + 10000;
    do {
      const row = await query(
        url,
        `SELECT pg_is_in_recovery() AS replica, pg_last_wal_replay_lsn()>=$1::pg_lsn AS caught`,
        [lsn],
      );
      if (!row.replica) throw Error('Not a standby');
      if (row.caught) return;
      await wait(40);
    } while (performance.now() < deadline);
    throw Error('Standby did not reach checkpoint');
  }
  const flushed = async (url) => (await query(url, 'SELECT pg_current_wal_flush_lsn() AS lsn')).lsn;
  async function fenced() {
    if (existsSync(`${old}/postmaster.pid`)) throw Error('Primary still running');
    try {
      await query(primary, 'SELECT 1');
    } catch (e) {
      if (e.code === 'ECONNREFUSED') return;
      throw e;
    }
    throw Error('Old endpoint reachable');
  }
  phase('seed');
  stop(old);
  // Both copies are from a stopped, clean cluster. Keep an untouched seed to
  // rebuild the former writer without ever restarting its divergent files.
  cpSync(old, next, { recursive: true });
  cpSync(old, seed, { recursive: true });
  writeFileSync(`${dir}/stream.pass`, `127.0.0.1:*:replication:lab_stream:${replicaPassword}\n`, {
    mode: 0o600,
    flag: 'wx',
  });
  start(old, primaryPort);
  phase('stream');
  follow(next, primaryPort, standbyPort);
  await replay(standby, await flushed(primary));
  let state = 'streaming',
    watermark,
    started,
    promotedMs,
    rejoinMs;
  async function pause() {
    await query(faultAdmin, 'SELECT pg_wal_replay_pause()');
    const deadline = performance.now() + 5000;
    do {
      if ((await query(faultAdmin, "SELECT pg_get_wal_replay_pause_state()='paused' AS paused")).paused)
        return;
      await wait(40);
    } while (performance.now() < deadline);
    throw Error('Replay did not pause');
  }
  async function advance(command) {
    if (state === 'streaming' && command === 'pause') {
      state = 'pausing';
      phase('lag');
      await replay(standby, await flushed(primary));
      await pause();
      state = 'paused';
      return 'paused';
    }
    if (state === 'lagging' && command === 'resume') {
      state = 'resuming';
      await query(faultAdmin, 'SELECT pg_wal_replay_resume()');
      await replay(standby, await flushed(primary));
      state = 'ready';
      return 'ready';
    }
    if ((state === 'paused' || state === 'ready') && command === 'fail') {
      const paused = state === 'paused';
      state = 'checking';
      watermark = await flushed(primary);
      if (!paused) await replay(standby, watermark);
      const position = await query(
        standby,
        'SELECT pg_is_in_recovery() AS replica, pg_last_wal_replay_lsn()>=$1::pg_lsn AS caught',
        [watermark],
      );
      if (!position.replica) throw Error();
      if (!position.caught) {
        state = 'lagging';
        return 'lagging';
      }
      if (paused) throw Error('Cannot stop while replay is paused');
      state = 'stopping';
      phase('failure');
      started = performance.now();
      run('pg_ctl', ['-D', old, '-m', 'immediate', '-w', 'stop']);
      await fenced();
      state = 'fenced';
      return 'fenced';
    }
    if (state === 'fenced' && command === 'promote') {
      phase('promote');
      state = 'promoting';
      await replay(standby, watermark);
      await fenced();
      run('pg_ctl', ['-D', next, '-w', 'promote']);
      if ((await query(standby, 'SELECT pg_is_in_recovery() AS replica')).replica) throw Error();
      promotedMs = Math.ceil(performance.now() - started);
      state = 'promoted';
      return 'promoted';
    }
    if (state === 'promoted' && command === 'rejoin') {
      phase('rejoin');
      state = 'rebuilding';
      const at = performance.now();
      await fenced();
      rmSync(old, { recursive: true });
      renameSync(seed, old);
      follow(old, standbyPort, primaryPort);
      await replay(primary, await flushed(standby));
      rejoinMs = Math.ceil(performance.now() - at);
      state = 'following';
      return 'following';
    }
    return 'refused';
  }
  const server = createServer((socket) => {
    socket.on('error', () => {});
    socket.setTimeout(20000, () => socket.destroy());
    let command = '';
    socket.on('data', (chunk) => {
      command += chunk;
      if (command.length > 10) return socket.destroy();
      if (!command.endsWith('\n')) return;
      socket.pause();
      advance(command.slice(0, -1)).then(
        (reply) => socket.end(reply),
        () => socket.end('failed'),
      );
    });
  });
  server.listen(sock);
  await once(server, 'listening');
  phase('exercise');
  return {
    standbyPort,
    close: () => server.close(),
    metrics() {
      if (state !== 'following') throw Error();
      return { promotedMs, rejoinMs };
    },
  };
}
