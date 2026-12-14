// Development-only UI. No connection to the deployed storefront or its credentials.
import { buildSync } from 'esbuild';
import { driftReport } from '../license-review/drift.mjs';
import express from 'express';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { z } from 'zod';
import { room, registration, invitation } from './registry-room.mjs';
import { executive, releaseReview } from '../license-review/report.mjs';
import { registry } from './applications.mjs';

const here = fileURLToPath(new URL('.', import.meta.url));
const sessions = new Map();
const allowed =
  /^(?:guide (?:typescript|python|php|java|dotnet)|step (?:activate|expire|renew|coverage|updates|download|release|recover)|new [1-5] [1-9]\d{0,2}|verify|(?:activate|check|release) [1-6]|advance [1-9]\d{0,3}|renew (?:use|support|update)|revoke|hooks (?:ok|fail|retry)|reset)$/;
const fail = (res, status, error) => res.status(status).json({ environment: 'SANDBOX', error });
const data = z.strictObject({ command: z.string().max(72), revision: z.string().uuid().nullable() });

// Only the existing console owns licensing state. Retain a small projection for reloads.
function open(handle, linked, shared) {
  const mode = shared ? 'registry-console' : 'console';
  const child = spawn(process.execPath, [resolve(here, '../license-sandbox.mjs'), mode], {
    cwd: resolve(here, '../..'),
    stdio: ['pipe', 'pipe', 'ignore'],
    env: { NODE_ENV: 'test' },
  });
  const state = {
    revision: randomUUID(),
    expires: 0,
    application: linked?.name,
    remaining: 60,
    workspaces: 3,
    guide: null,
    plan: null,
    snapshot: null,
    history: [],
    events: [],
  };
  let pending,
    stopped = false,
    ended = false,
    reset = false;
  // Closing stdin requests a normal console exit. Only acknowledge physical
  // teardown after the launcher confirms removal and exits successfully.
  const closed = new Promise((resolve) =>
    child.once('close', (code) => {
      stop();
      linked?.finish(state.guide, code === 0 && reset, ended);
      sessions.delete(handle);
      resolve(code === 0 && reset);
    }),
  );
  function stop() {
    if (stopped) return;
    stopped = true;
    pending?.reject(Error());
    child.stdin.end();
    // Keep counting this process until the launcher has torn down its cluster.
    const kill = setTimeout(() => child.kill('SIGTERM'), 15000);
    kill.unref();
  }
  function read(ms) {
    return new Promise((accept, deny) => {
      if (stopped) return deny(Error());
      const timeout = setTimeout(stop, ms);
      const finish = (fn) => (value) => {
        clearTimeout(timeout);
        pending = null;
        fn(value);
      };
      pending = { resolve: finish(accept), reject: finish(deny) };
    });
  }
  const ready = read(45000);
  const lines = createInterface({ input: child.stdout });
  lines.on('line', (line) => {
    try {
      const message = JSON.parse(line);
      if (message.environment !== 'SANDBOX') return stop();
      if (
        message.productionAuthorized === false &&
        message.reset === true &&
        message.passed?.includes(mode)
      ) {
        reset = true;
        return;
      }
      if (message.closed || !pending) return stop();
      pending.resolve(message);
    } catch {
      stop();
    }
  });
  child.stdin.on('error', stop);
  child.on('error', stop);

  async function send(command) {
    const response = read(command === 'ledger test' ? 45000 : 20000);
    child.stdin.write(command + '\n');
    const row = await response;
    if (command === 'reset' ? !row.reset : row.command !== command) throw Error();
    state.remaining--;
    return row.result;
  }
  async function run(command) {
    if (!state.expires) {
      const header = await ready;
      if (header.maxCommands !== 60 || header.seconds !== 300) throw Error();
      state.expires = Date.now() + header.seconds * 1000;
    }
    const result = await send(command);
    if (shared) {
      if (!result.ledger?.reconciled) throw Error();
      if (command !== 'ledger read') state.revision = randomUUID();
      state.ledger = result.ledger;
      state.workspaces = 0;
      return { error: result.error, rolledBack: result.rolledBack };
    }
    state.revision = randomUUID();
    if (command === 'reset') {
      Object.assign(state, { guide: null, plan: null, snapshot: null, history: [], events: [] });
      return;
    }
    if (result.guide) {
      if (!state.guide) state.workspaces--;
      state.guide = result.guide;
    }
    if (result.issued) {
      state.plan = { slots: result.slots, days: result.days };
      state.workspaces--;
    }
    const time = Date.now();
    state.history = [{ command, result, time }, ...state.history].slice(0, 12);
    state.events = [...(result.deliveries ?? []).map((item) => ({ ...item, time })), ...state.events].slice(
      0,
      12,
    );
    if (!result.error && !result.guide && !command.startsWith('hooks ')) {
      const snapshot = await send('inspect');
      if (!snapshot.decision) throw Error();
      state.snapshot = snapshot;
    }
  }
  return {
    state,
    shared,
    run,
    stop,
    end() {
      ended = true;
      stop();
    },
    closed,
    busy: false,
    get stopped() {
      return stopped;
    },
  };
}

export function dashboard() {
  if (
    [process.env.NODE_ENV, process.env.DEPLOYMENT_ENVIRONMENT].some(
      (v) => v && !['test', 'development'].includes(v),
    )
  )
    throw Error('Development only');
  const books = registry();
  const app = express();
  app.disable('x-powered-by');
  app.use((req, res, next) => {
    res.set({
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      'Content-Security-Policy': "default-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'",
    });
    const host = req.get('host') ?? '';
    if (!/^(?:localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\]|[a-z0-9-]+\.e2b\.app)(?::\d+)?$/i.test(host))
      return fail(res, 403, 'HOST');
    if (
      req.method === 'POST' &&
      (req.get('origin') !== `${host.includes('.e2b.app') ? 'https' : 'http'}://${host}` ||
        !req.is('application/json'))
    )
      return fail(res, 403, 'ORIGIN');
    next();
  });
  for (const file of ['index.html', 'app.js', 'dashboard.css', 'stack.svg'])
    app.get(file === 'index.html' ? '/' : '/' + file, (_req, res) => res.sendFile(resolve(here, file)));
  for (const weight of [400, 600])
    app.get(`/inter-${weight}.woff2`, (_req, res) =>
      res.sendFile(resolve(here, `../../../frontend/src/app/fonts/inter-latin-${weight}.woff2`)),
    );
  const client = buildSync({
    entryPoints: [resolve(here, 'acceptance.js')],
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'browser',
    minify: true,
  }).outputFiles[0].text;
  app.get('/acceptance.js', (_req, res) => res.type('js').send(client));
  app.get('/acceptance-drift', (_req, res) => {
    try {
      res.json({ ...driftReport(), checkedAt: new Date().toISOString() });
    } catch {
      fail(res, 503, 'DRIFT_UNAVAILABLE');
    }
  });
  // Read-only: browser requests never invoke a CLI, run a drill or grant access.
  app.get('/release-review', (_req, res) => {
    const review = releaseReview();
    res.json({ review, brief: executive(review) });
  });
  app.post('/lab', express.json({ limit: 256 }), async (req, res) => {
    const handle = req.get('x-lab-session');
    const body = data.safeParse(req.body);
    if (!z.string().uuid().safeParse(handle).success || !body.success) return fail(res, 400, 'INVALID_INPUT');
    let { command, revision } = body.data;
    if (/[\r\n]/.test(command)) return fail(res, 400, 'INVALID_COMMAND');
    const join = invitation.exec(command);
    let session = sessions.get(handle) ?? Array.from(sessions.values()).find((s) => s.shared?.has(handle));
    if (join) {
      if (session || revision !== null) return fail(res, 409, 'END_FIRST');
      session = Array.from(sessions.values()).find((s) => s.shared?.accepts(join[1]));
      if (!session) return fail(res, 409, 'INVITE_UNAVAILABLE');
    }
    if (session?.stopped) return fail(res, 410, 'ENDED');
    if (session?.busy) return fail(res, 409, 'BUSY');
    const view = (extra = {}) =>
      res.json({
        environment: 'SANDBOX',
        productionAuthorized: false,
        now: Date.now(),
        workspace: session?.shared
          ? { ...session.state, ...session.shared.project(handle) }
          : (session?.state ?? null),
        portfolio: books.get(handle) ?? null,
        ...extra,
      });
    if (join) {
      if (!session.shared.join(handle, join[1])) return fail(res, 409, 'INVITE_UNAVAILABLE');
      return view();
    }
    if (command === 'state' && (!session?.shared || !session.state.remaining)) return view();
    if (command === 'ledger leave') {
      if (!session?.shared?.leave(handle)) return fail(res, 403, 'ROLE_REQUIRED');
      session = undefined;
      return view();
    }
    if (command === 'end') {
      if (!session) return fail(res, 410, 'ENDED');
      if (revision !== session.state.revision) return fail(res, 409, 'STALE');
      if (session.shared && !session.shared.owns(handle)) return fail(res, 403, 'ROLE_REQUIRED');
      session.end();
      if (!(await session.closed)) return fail(res, 503, 'CLEANUP_FAILED');
      session = undefined;
      return view({ reset: true });
    }
    if (session?.shared) {
      if (command === 'state') command = 'ledger read';
      else {
        if (!session.shared.permits(handle, command)) return fail(res, 403, 'ROLE_REQUIRED');
        if (session.state.revision !== revision) return fail(res, 409, 'STALE');
      }
    } else if (registration.test(command)) {
      if (session || revision !== null) return fail(res, 409, 'END_FIRST');
      if (sessions.size >= 2) return fail(res, 429, 'CAPACITY');
      session = open(handle, null, room(handle));
      sessions.set(handle, session);
    } else if (command.startsWith('app ')) {
      if (session) return fail(res, 409, 'END_FIRST');
      const result = books.execute(handle, revision, command.slice(4), sessions.size < 2);
      if (result.error) return fail(res, result.error === 'INVALID_COMMAND' ? 400 : 409, result.error);
      if (!result.run) return view(result);
      session = open(handle, result.run);
      sessions.set(handle, session);
      command = result.run.command;
    } else {
      if (session?.state.application && !command.startsWith('step ')) return fail(res, 409, 'END_FIRST');
      if (
        !allowed.test(command) ||
        command.includes('\n') ||
        command.includes('\r') ||
        (command.startsWith('new ') && +command.split(' ')[2] > 365) ||
        (command.startsWith('advance ') && +command.split(' ')[1] > 3650)
      )
        return fail(res, 400, 'INVALID_COMMAND');
      if (!session) {
        if (!/^(new|guide) /.test(command) || revision !== null) return fail(res, 410, 'ENDED');
        if (sessions.size >= 2) return fail(res, 429, 'CAPACITY');
        session = open(handle);
        sessions.set(handle, session);
      } else if (revision !== session.state.revision) return fail(res, 409, 'STALE');
    }
    if (session.state.remaining < (session.shared ? 1 : 2)) return fail(res, 409, 'LIMIT');
    session.busy = true;
    try {
      const result = await session.run(command);
      return view(result);
    } catch {
      session.stop();
      return fail(res, 503, 'WORKER_STOPPED');
    } finally {
      session.busy = false;
    }
  });
  app.use((_err, _req, res, _next) => fail(res, 400, 'INVALID_INPUT'));
  return app;
}
export function shutdown() {
  for (const session of sessions.values()) session.stop();
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const server = dashboard().listen(4173, '0.0.0.0', () =>
    console.log('Windels licensing sandbox · port 4173'),
  );
  for (const signal of ['SIGINT', 'SIGTERM'])
    process.once(signal, () => {
      server.close();
      shutdown();
    });
}
