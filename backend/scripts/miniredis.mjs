#!/usr/bin/env node
/**
 * WMPC — Redis-compatible dev server (RESP2 + Lua scripting)
 *
 * Purpose: run the full WMPC stack (API + BullMQ background workers) in
 * sandboxes/CI where neither a Redis binary nor Docker is available. This is
 * the queue-side sibling of `scripts/pg-evidence/start-embedded-pg.mjs`.
 *
 * It is a DEVELOPMENT/EVIDENCE tool: everything is in-memory, single-process
 * and non-persistent. Production must use a real Redis/Valkey server.
 *
 * What it implements (driven by what BullMQ v6 + ioredis actually send):
 *   • RESP2 protocol, binary-safe end to end (payloads are msgpack, NOT text —
 *     the previous implementation round-tripped every value through
 *     `toString('utf8')`, which silently corrupted every job payload).
 *   • Typed keyspace: string / list / hash / set / zset / stream.
 *   • Lua via fengari with the libraries Redis exposes to scripts:
 *     `redis.call|pcall|error_reply|status_reply|sha1hex|log|breakpoint|setresp`,
 *     `cjson` and `cmsgpack`. BullMQ's scripts call `cmsgpack.unpack(ARGV[1])`
 *     for job options — without it EVERY queue operation fails with
 *     "attempt to index a nil value (global 'cmsgpack')".
 *   • Faithful Lua↔RESP conversion (missing key → `false`, status replies →
 *     `{ok=...}`, errors → `{err=...}`, arrays truncated at the first nil).
 *   • Blocking commands used by workers: BZPOPMIN, BRPOPLPUSH, XREAD BLOCK,
 *     served without blocking the event loop, with per-connection ordering.
 *
 * Run:  REDIS_PORT=6379 node scripts/miniredis.mjs
 */
import net from 'node:net';
import crypto from 'node:crypto';
import fengari from 'fengari';
import { Unpackr } from 'msgpackr';

const { lua, lauxlib, lualib, to_luastring } = fengari;

const unpackr = new Unpackr({ useRecords: false, mapsAsObjects: true, int64AsNumber: true });

// ------------------------------------------------------------------
// Binary-safe helpers.
// Keys/fields/members are held as latin1 strings: latin1 round-trips
// arbitrary bytes 1:1, so binary keys survive Map lookups. Values stay
// Buffers so msgpack payloads are never mangled.
// ------------------------------------------------------------------

const toBuf = (v) => {
  if (Buffer.isBuffer(v)) return v;
  if (v === null || v === undefined) return Buffer.alloc(0);
  if (v instanceof Uint8Array) return Buffer.from(v);
  return Buffer.from(String(v), 'binary');
};
const toKey = (v) => (Buffer.isBuffer(v) ? v.toString('latin1') : String(v));
const keyBuf = (k) => Buffer.from(k, 'latin1');
const num = (v) => Number(Buffer.isBuffer(v) ? v.toString('latin1') : v);
const str = (v) => (Buffer.isBuffer(v) ? v.toString('latin1') : String(v));

// ---- Keyspace ----------------------------------------------------

const store = new Map(); // key -> { type, value, expiry }
const scripts = new Map(); // sha1 -> Buffer(source)
const pubsub = new Map();
const psubPatterns = new Map();

function lookup(key) {
  const k = toKey(key);
  const entry = store.get(k);
  if (!entry) return null;
  if (entry.expiry && Date.now() >= entry.expiry) {
    store.delete(k);
    return null;
  }
  return entry;
}

function typedLookup(key, type) {
  const entry = lookup(key);
  if (!entry) return null;
  if (entry.type !== type) throw new Error('WRONGTYPE Operation against a key holding the wrong kind of value');
  return entry;
}

function ensure(key, type, make) {
  const existing = typedLookup(key, type);
  if (existing) return existing;
  const entry = { type, value: make(), expiry: undefined };
  store.set(toKey(key), entry);
  return entry;
}

function removeKey(key) {
  return store.delete(toKey(key));
}

function dropIfEmpty(key, entry) {
  const v = entry.value;
  const empty =
    (entry.type === 'list' && v.length === 0) ||
    (entry.type === 'hash' && v.size === 0) ||
    (entry.type === 'set' && v.size === 0) ||
    (entry.type === 'zset' && v.size === 0);
  if (empty) removeKey(key);
}

// ---- Blocking-command wakeups -------------------------------------

const waiters = new Map(); // key -> Set<fn>

function notify(key) {
  const k = toKey(key);
  const set = waiters.get(k);
  if (!set) return;
  waiters.delete(k);
  for (const fn of set) fn();
}

function waitForKeys(keys, timeoutMs) {
  return new Promise((resolve) => {
    let done = false;
    const fire = () => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      for (const k of keys) waiters.get(toKey(k))?.delete(fire);
      resolve();
    };
    const timer = setTimeout(fire, timeoutMs);
    if (typeof timer.unref === 'function') timer.unref();
    for (const k of keys) {
      const kk = toKey(k);
      if (!waiters.has(kk)) waiters.set(kk, new Set());
      waiters.get(kk).add(fire);
    }
  });
}

// ---- Sorted-set helpers -------------------------------------------

const parseScoreBound = (raw) => {
  let s = str(raw);
  let exclusive = false;
  if (s.startsWith('(')) {
    exclusive = true;
    s = s.slice(1);
  }
  if (s === '-inf' || s === '-Inf') return { value: -Infinity, exclusive };
  if (s === '+inf' || s === 'inf' || s === '+Inf') return { value: Infinity, exclusive };
  return { value: parseFloat(s), exclusive };
};

const sortedMembers = (map) =>
  [...map.entries()].sort((a, b) => a[1] - b[1] || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));

function zrangeByScoreMembers(entry, minRaw, maxRaw, reverse) {
  const min = parseScoreBound(reverse ? maxRaw : minRaw);
  const max = parseScoreBound(reverse ? minRaw : maxRaw);
  let list = sortedMembers(entry.value).filter(([, s]) => {
    const lo = min.exclusive ? s > min.value : s >= min.value;
    const hi = max.exclusive ? s < max.value : s <= max.value;
    return lo && hi;
  });
  if (reverse) list.reverse();
  return list;
}

function sliceRange(len, startRaw, stopRaw) {
  let start = Math.trunc(num(startRaw));
  let stop = Math.trunc(num(stopRaw));
  if (start < 0) start = Math.max(len + start, 0);
  if (stop < 0) stop = len + stop;
  if (stop >= len) stop = len - 1;
  return [start, stop];
}

// ---- Streams -------------------------------------------------------

function nextStreamId(entry, requested) {
  const now = Date.now();
  const req = str(requested);
  if (req === '*') {
    const [lastMs, lastSeq] = entry.value.lastId;
    if (now > lastMs) return [now, 0];
    return [lastMs, lastSeq + 1];
  }
  const [msPart, seqPart] = req.split('-');
  const ms = Number(msPart);
  if (seqPart === undefined || seqPart === '*') {
    const [lastMs, lastSeq] = entry.value.lastId;
    return ms === lastMs ? [ms, lastSeq + 1] : [ms, 0];
  }
  return [ms, Number(seqPart)];
}

const idToString = ([ms, seq]) => `${ms}-${seq}`;

function parseStreamId(raw, defaultSeq) {
  const s = str(raw);
  if (s === '-') return [0, 0];
  if (s === '+') return [Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER];
  const [ms, seq] = s.split('-');
  return [Number(ms), seq === undefined ? defaultSeq : Number(seq)];
}

const idGreater = (a, b) => a[0] > b[0] || (a[0] === b[0] && a[1] > b[1]);

function trimStream(entry, args, startIdx) {
  // MAXLEN [~|=] count   — approximate trimming is exact here (small datasets).
  let i = startIdx;
  const strategy = str(args[i++]).toUpperCase();
  if (strategy !== 'MAXLEN') return 0;
  let count = str(args[i]);
  if (count === '~' || count === '=') {
    i++;
    count = str(args[i]);
  }
  const maxLen = Number(count);
  const entries = entry.value.entries;
  if (entries.length <= maxLen) return 0;
  const removed = entries.length - maxLen;
  entry.value.entries = entries.slice(removed);
  return removed;
}

// ------------------------------------------------------------------
// Command execution. Returns JS values in a canonical shape:
//   null | number | Buffer | Array | {status:'OK'} | {error:'msg'}
// Both the RESP layer and the Lua layer convert from this shape, so
// scripts and clients always observe identical semantics.
// ------------------------------------------------------------------

const STATUS_OK = { status: 'OK' };

function executeCommand(command, args) {
  switch (command) {
    // ---- connection / server ----
    case 'PING':
      return args.length ? toBuf(args[0]) : { status: 'PONG' };
    case 'ECHO':
      return toBuf(args[0]);
    case 'AUTH':
    case 'SELECT':
    case 'BGREWRITEAOF':
    case 'BGSAVE':
    case 'SAVE':
    case 'READONLY':
      return STATUS_OK;
    case 'CLIENT': {
      const sub = str(args[0]).toUpperCase();
      if (sub === 'ID') return 1;
      if (sub === 'GETNAME') return null;
      if (sub === 'INFO') return toBuf('id=1 name= addr=127.0.0.1:0');
      return STATUS_OK;
    }
    case 'COMMAND':
      return [];
    case 'CONFIG': {
      const sub = str(args[0]).toUpperCase();
      if (sub === 'GET') {
        const param = str(args[1]).toLowerCase();
        // BullMQ refuses to run against an evicting Redis; report noeviction.
        if (param === 'maxmemory-policy') return [toBuf('maxmemory-policy'), toBuf('noeviction')];
        if (param === 'maxmemory') return [toBuf('maxmemory'), toBuf('0')];
        return [];
      }
      return STATUS_OK;
    }
    case 'INFO':
      return toBuf(
        [
          '# Server',
          'redis_version:7.2.0',
          'redis_mode:standalone',
          'os:linux',
          '',
          '# Clients',
          'connected_clients:1',
          '',
          '# Memory',
          'used_memory:1048576',
          'maxmemory:0',
          'maxmemory_policy:noeviction',
          '',
          '# Keyspace',
          `db0:keys=${store.size},expires=0,avg_ttl=0`,
          '',
        ].join('\r\n'),
      );
    case 'DBSIZE':
      return store.size;
    case 'FLUSHDB':
    case 'FLUSHALL':
      store.clear();
      return STATUS_OK;
    case 'TIME': {
      const now = Date.now();
      return [toBuf(String(Math.floor(now / 1000))), toBuf(String((now % 1000) * 1000))];
    }
    case 'MULTI':
    case 'DISCARD':
    case 'WATCH':
    case 'UNWATCH':
      return STATUS_OK;

    // ---- generic ----
    case 'DEL':
    case 'UNLINK': {
      let n = 0;
      for (const k of args) if (removeKey(k)) n++;
      return n;
    }
    case 'EXISTS': {
      let n = 0;
      for (const k of args) if (lookup(k)) n++;
      return n;
    }
    case 'TYPE': {
      const e = lookup(args[0]);
      return { status: e ? e.type : 'none' };
    }
    case 'KEYS': {
      const re = globToRegExp(str(args[0] || '*'));
      const out = [];
      for (const k of [...store.keys()]) if (lookup(k) && re.test(k)) out.push(keyBuf(k));
      return out;
    }
    case 'SCAN': {
      const re = args.length > 1 && str(args[1]).toUpperCase() === 'MATCH' ? globToRegExp(str(args[2])) : /.*/;
      const out = [];
      for (const k of [...store.keys()]) if (lookup(k) && re.test(k)) out.push(keyBuf(k));
      return [toBuf('0'), out];
    }
    case 'RENAME': {
      const e = lookup(args[0]);
      if (!e) return { error: 'ERR no such key' };
      store.set(toKey(args[1]), e);
      removeKey(args[0]);
      return STATUS_OK;
    }
    case 'EXPIRE':
    case 'PEXPIRE': {
      const e = lookup(args[0]);
      if (!e) return 0;
      const ms = command === 'EXPIRE' ? num(args[1]) * 1000 : num(args[1]);
      e.expiry = Date.now() + ms;
      return 1;
    }
    case 'PEXPIREAT': {
      const e = lookup(args[0]);
      if (!e) return 0;
      e.expiry = num(args[1]);
      return 1;
    }
    case 'PERSIST': {
      const e = lookup(args[0]);
      if (!e || !e.expiry) return 0;
      e.expiry = undefined;
      return 1;
    }
    case 'TTL':
    case 'PTTL': {
      const e = lookup(args[0]);
      if (!e) return -2;
      if (!e.expiry) return -1;
      const remaining = e.expiry - Date.now();
      return command === 'TTL' ? Math.ceil(remaining / 1000) : remaining;
    }

    // ---- strings ----
    case 'SET': {
      const opts = {};
      for (let i = 2; i < args.length; i++) {
        const o = str(args[i]).toUpperCase();
        if (o === 'EX') opts.ttl = num(args[++i]) * 1000;
        else if (o === 'PX') opts.ttl = num(args[++i]);
        else if (o === 'NX') opts.nx = true;
        else if (o === 'XX') opts.xx = true;
        else if (o === 'KEEPTTL') opts.keepttl = true;
      }
      const existing = lookup(args[0]);
      if (opts.nx && existing) return null;
      if (opts.xx && !existing) return null;
      const expiry = opts.ttl ? Date.now() + opts.ttl : opts.keepttl ? existing?.expiry : undefined;
      store.set(toKey(args[0]), { type: 'string', value: toBuf(args[1]), expiry });
      notify(args[0]);
      return STATUS_OK;
    }
    case 'SETNX': {
      if (lookup(args[0])) return 0;
      store.set(toKey(args[0]), { type: 'string', value: toBuf(args[1]) });
      return 1;
    }
    case 'SETEX':
    case 'PSETEX': {
      const ms = command === 'SETEX' ? num(args[1]) * 1000 : num(args[1]);
      store.set(toKey(args[0]), { type: 'string', value: toBuf(args[2]), expiry: Date.now() + ms });
      return STATUS_OK;
    }
    case 'GET': {
      const e = typedLookup(args[0], 'string');
      return e ? e.value : null;
    }
    case 'GETRANGE': {
      const e = typedLookup(args[0], 'string');
      if (!e) return toBuf('');
      const [s, t] = sliceRange(e.value.length, args[1], args[2]);
      return s > t ? toBuf('') : e.value.subarray(s, t + 1);
    }
    case 'STRLEN': {
      const e = typedLookup(args[0], 'string');
      return e ? e.value.length : 0;
    }
    case 'MGET':
      return args.map((k) => {
        const e = lookup(k);
        return e && e.type === 'string' ? e.value : null;
      });
    case 'INCR':
    case 'DECR':
    case 'INCRBY':
    case 'DECRBY': {
      const by =
        command === 'INCR' ? 1 : command === 'DECR' ? -1 : command === 'INCRBY' ? num(args[1]) : -num(args[1]);
      const e = typedLookup(args[0], 'string');
      const cur = e ? Number(e.value.toString('latin1')) : 0;
      if (Number.isNaN(cur)) return { error: 'ERR value is not an integer or out of range' };
      const next = cur + by;
      store.set(toKey(args[0]), { type: 'string', value: toBuf(String(next)), expiry: e?.expiry });
      return next;
    }

    // ---- hashes ----
    case 'HSET':
    case 'HMSET': {
      const e = ensure(args[0], 'hash', () => new Map());
      let added = 0;
      for (let i = 1; i + 1 < args.length; i += 2) {
        const f = toKey(args[i]);
        if (!e.value.has(f)) added++;
        e.value.set(f, toBuf(args[i + 1]));
      }
      return command === 'HMSET' ? STATUS_OK : added;
    }
    case 'HSETNX': {
      const e = ensure(args[0], 'hash', () => new Map());
      const f = toKey(args[1]);
      if (e.value.has(f)) return 0;
      e.value.set(f, toBuf(args[2]));
      return 1;
    }
    case 'HGET': {
      const e = typedLookup(args[0], 'hash');
      return e?.value.get(toKey(args[1])) ?? null;
    }
    case 'HMGET': {
      const e = typedLookup(args[0], 'hash');
      return args.slice(1).map((f) => e?.value.get(toKey(f)) ?? null);
    }
    case 'HGETALL': {
      const e = typedLookup(args[0], 'hash');
      const out = [];
      if (e) for (const [f, v] of e.value) out.push(keyBuf(f), v);
      return out;
    }
    case 'HKEYS': {
      const e = typedLookup(args[0], 'hash');
      return e ? [...e.value.keys()].map(keyBuf) : [];
    }
    case 'HVALS': {
      const e = typedLookup(args[0], 'hash');
      return e ? [...e.value.values()] : [];
    }
    case 'HDEL': {
      const e = typedLookup(args[0], 'hash');
      if (!e) return 0;
      let n = 0;
      for (const f of args.slice(1)) if (e.value.delete(toKey(f))) n++;
      dropIfEmpty(args[0], e);
      return n;
    }
    case 'HEXISTS': {
      const e = typedLookup(args[0], 'hash');
      return e && e.value.has(toKey(args[1])) ? 1 : 0;
    }
    case 'HLEN': {
      const e = typedLookup(args[0], 'hash');
      return e ? e.value.size : 0;
    }
    case 'HINCRBY': {
      const e = ensure(args[0], 'hash', () => new Map());
      const f = toKey(args[1]);
      const cur = e.value.has(f) ? Number(e.value.get(f).toString('latin1')) : 0;
      if (Number.isNaN(cur)) return { error: 'ERR hash value is not an integer' };
      const next = cur + num(args[2]);
      e.value.set(f, toBuf(String(next)));
      return next;
    }
    case 'HINCRBYFLOAT': {
      const e = ensure(args[0], 'hash', () => new Map());
      const f = toKey(args[1]);
      const cur = e.value.has(f) ? parseFloat(e.value.get(f).toString('latin1')) : 0;
      const next = cur + parseFloat(str(args[2]));
      e.value.set(f, toBuf(String(next)));
      return toBuf(String(next));
    }

    // ---- lists ----
    case 'LPUSH':
    case 'RPUSH': {
      const e = ensure(args[0], 'list', () => []);
      const values = args.slice(1).map(toBuf);
      if (command === 'LPUSH') e.value.unshift(...values.reverse());
      else e.value.push(...values);
      notify(args[0]);
      return e.value.length;
    }
    case 'LPOP':
    case 'RPOP': {
      const e = typedLookup(args[0], 'list');
      if (!e || e.value.length === 0) return null;
      const v = command === 'LPOP' ? e.value.shift() : e.value.pop();
      dropIfEmpty(args[0], e);
      return v;
    }
    case 'LLEN': {
      const e = typedLookup(args[0], 'list');
      return e ? e.value.length : 0;
    }
    case 'LRANGE': {
      const e = typedLookup(args[0], 'list');
      if (!e) return [];
      const [s, t] = sliceRange(e.value.length, args[1], args[2]);
      return s > t ? [] : e.value.slice(s, t + 1);
    }
    case 'LTRIM': {
      const e = typedLookup(args[0], 'list');
      if (!e) return STATUS_OK;
      const [s, t] = sliceRange(e.value.length, args[1], args[2]);
      e.value = s > t ? [] : e.value.slice(s, t + 1);
      dropIfEmpty(args[0], e);
      return STATUS_OK;
    }
    case 'LINDEX': {
      const e = typedLookup(args[0], 'list');
      if (!e) return null;
      const i = Math.trunc(num(args[1]));
      const idx = i < 0 ? e.value.length + i : i;
      return e.value[idx] ?? null;
    }
    case 'LSET': {
      const e = typedLookup(args[0], 'list');
      if (!e) return { error: 'ERR no such key' };
      const i = Math.trunc(num(args[1]));
      const idx = i < 0 ? e.value.length + i : i;
      if (idx < 0 || idx >= e.value.length) return { error: 'ERR index out of range' };
      e.value[idx] = toBuf(args[2]);
      return STATUS_OK;
    }
    case 'LREM': {
      const e = typedLookup(args[0], 'list');
      if (!e) return 0;
      const count = Math.trunc(num(args[1]));
      const target = toBuf(args[2]);
      const matches = (b) => b.equals(target);
      let removed = 0;
      if (count >= 0) {
        const limit = count === 0 ? Infinity : count;
        e.value = e.value.filter((b) => (matches(b) && removed < limit ? (removed++, false) : true));
      } else {
        const limit = -count;
        for (let i = e.value.length - 1; i >= 0 && removed < limit; i--) {
          if (matches(e.value[i])) {
            e.value.splice(i, 1);
            removed++;
          }
        }
      }
      dropIfEmpty(args[0], e);
      return removed;
    }
    case 'LPOS': {
      const e = typedLookup(args[0], 'list');
      if (!e) return null;
      const target = toBuf(args[1]);
      for (let i = 0; i < e.value.length; i++) if (e.value[i].equals(target)) return i;
      return null;
    }
    case 'RPOPLPUSH':
    case 'LMOVE': {
      const src = typedLookup(args[0], 'list');
      if (!src || src.value.length === 0) return null;
      const v = src.value.pop();
      dropIfEmpty(args[0], src);
      const dst = ensure(args[1], 'list', () => []);
      dst.value.unshift(v);
      notify(args[1]);
      return v;
    }

    // ---- sets ----
    case 'SADD': {
      const e = ensure(args[0], 'set', () => new Set());
      let n = 0;
      for (const m of args.slice(1)) {
        const k = toKey(m);
        if (!e.value.has(k)) {
          e.value.add(k);
          n++;
        }
      }
      return n;
    }
    case 'SREM': {
      const e = typedLookup(args[0], 'set');
      if (!e) return 0;
      let n = 0;
      for (const m of args.slice(1)) if (e.value.delete(toKey(m))) n++;
      dropIfEmpty(args[0], e);
      return n;
    }
    case 'SMEMBERS': {
      const e = typedLookup(args[0], 'set');
      return e ? [...e.value].map(keyBuf) : [];
    }
    case 'SISMEMBER': {
      const e = typedLookup(args[0], 'set');
      return e && e.value.has(toKey(args[1])) ? 1 : 0;
    }
    case 'SCARD': {
      const e = typedLookup(args[0], 'set');
      return e ? e.value.size : 0;
    }
    case 'SPOP': {
      const e = typedLookup(args[0], 'set');
      if (!e || e.value.size === 0) return null;
      const first = e.value.values().next().value;
      e.value.delete(first);
      dropIfEmpty(args[0], e);
      return keyBuf(first);
    }

    // ---- sorted sets ----
    case 'ZADD': {
      const e = ensure(args[0], 'zset', () => new Map());
      let i = 1;
      const flags = { nx: false, xx: false, ch: false, incr: false, gt: false, lt: false };
      while (i < args.length) {
        const f = str(args[i]).toUpperCase();
        if (['NX', 'XX', 'CH', 'INCR', 'GT', 'LT'].includes(f)) {
          flags[f.toLowerCase()] = true;
          i++;
        } else break;
      }
      let changed = 0;
      let incrResult = null;
      for (; i + 1 < args.length; i += 2) {
        const score = parseFloat(str(args[i]));
        const member = toKey(args[i + 1]);
        const exists = e.value.has(member);
        if (flags.nx && exists) continue;
        if (flags.xx && !exists) continue;
        if (flags.incr) {
          const next = (exists ? e.value.get(member) : 0) + score;
          e.value.set(member, next);
          incrResult = next;
          continue;
        }
        const prev = exists ? e.value.get(member) : undefined;
        if (flags.gt && exists && score <= prev) continue;
        if (flags.lt && exists && score >= prev) continue;
        e.value.set(member, score);
        if (!exists) changed++;
        else if (flags.ch && prev !== score) changed++;
      }
      notify(args[0]);
      if (flags.incr) return incrResult === null ? null : toBuf(String(incrResult));
      return changed;
    }
    case 'ZREM': {
      const e = typedLookup(args[0], 'zset');
      if (!e) return 0;
      let n = 0;
      for (const m of args.slice(1)) if (e.value.delete(toKey(m))) n++;
      dropIfEmpty(args[0], e);
      return n;
    }
    case 'ZSCORE': {
      const e = typedLookup(args[0], 'zset');
      if (!e || !e.value.has(toKey(args[1]))) return null;
      return toBuf(String(e.value.get(toKey(args[1]))));
    }
    case 'ZCARD': {
      const e = typedLookup(args[0], 'zset');
      return e ? e.value.size : 0;
    }
    case 'ZCOUNT': {
      const e = typedLookup(args[0], 'zset');
      return e ? zrangeByScoreMembers(e, args[1], args[2], false).length : 0;
    }
    case 'ZINCRBY': {
      const e = ensure(args[0], 'zset', () => new Map());
      const m = toKey(args[2]);
      const next = (e.value.get(m) ?? 0) + parseFloat(str(args[1]));
      e.value.set(m, next);
      notify(args[0]);
      return toBuf(String(next));
    }
    case 'ZRANK':
    case 'ZREVRANK': {
      const e = typedLookup(args[0], 'zset');
      if (!e) return null;
      let list = sortedMembers(e.value);
      if (command === 'ZREVRANK') list.reverse();
      const idx = list.findIndex(([m]) => m === toKey(args[1]));
      return idx === -1 ? null : idx;
    }
    case 'ZRANGE':
    case 'ZREVRANGE': {
      const e = typedLookup(args[0], 'zset');
      if (!e) return [];
      let list = sortedMembers(e.value);
      if (command === 'ZREVRANGE') list.reverse();
      const [s, t] = sliceRange(list.length, args[1], args[2]);
      const slice = s > t ? [] : list.slice(s, t + 1);
      const withScores = args.slice(3).some((a) => str(a).toUpperCase() === 'WITHSCORES');
      const out = [];
      for (const [m, sc] of slice) {
        out.push(keyBuf(m));
        if (withScores) out.push(toBuf(String(sc)));
      }
      return out;
    }
    case 'ZRANGEBYSCORE':
    case 'ZREVRANGEBYSCORE': {
      const e = typedLookup(args[0], 'zset');
      if (!e) return [];
      const reverse = command === 'ZREVRANGEBYSCORE';
      let list = zrangeByScoreMembers(e, args[1], args[2], reverse);
      const rest = args.slice(3).map((a) => str(a).toUpperCase());
      const limitIdx = rest.indexOf('LIMIT');
      if (limitIdx !== -1) {
        const offset = Number(rest[limitIdx + 1]);
        const count = Number(rest[limitIdx + 2]);
        list = list.slice(offset, count < 0 ? undefined : offset + count);
      }
      const withScores = rest.includes('WITHSCORES');
      const out = [];
      for (const [m, sc] of list) {
        out.push(keyBuf(m));
        if (withScores) out.push(toBuf(String(sc)));
      }
      return out;
    }
    case 'ZPOPMIN':
    case 'ZPOPMAX': {
      const e = typedLookup(args[0], 'zset');
      if (!e || e.value.size === 0) return [];
      const count = args.length > 1 ? num(args[1]) : 1;
      let list = sortedMembers(e.value);
      if (command === 'ZPOPMAX') list.reverse();
      const out = [];
      for (const [m, sc] of list.slice(0, count)) {
        e.value.delete(m);
        out.push(keyBuf(m), toBuf(String(sc)));
      }
      dropIfEmpty(args[0], e);
      return out;
    }
    case 'ZREMRANGEBYSCORE': {
      const e = typedLookup(args[0], 'zset');
      if (!e) return 0;
      const doomed = zrangeByScoreMembers(e, args[1], args[2], false);
      for (const [m] of doomed) e.value.delete(m);
      dropIfEmpty(args[0], e);
      return doomed.length;
    }
    case 'ZREMRANGEBYRANK': {
      const e = typedLookup(args[0], 'zset');
      if (!e) return 0;
      const list = sortedMembers(e.value);
      const [s, t] = sliceRange(list.length, args[1], args[2]);
      if (s > t) return 0;
      const doomed = list.slice(s, t + 1);
      for (const [m] of doomed) e.value.delete(m);
      dropIfEmpty(args[0], e);
      return doomed.length;
    }

    // ---- streams ----
    case 'XADD': {
      const e = ensure(args[0], 'stream', () => ({ entries: [], lastId: [0, 0] }));
      let i = 1;
      let trimArgs = null;
      if (str(args[i]).toUpperCase() === 'MAXLEN') {
        trimArgs = i;
        i++;
        if (['~', '='].includes(str(args[i]))) i++;
        i++; // count
      }
      const id = nextStreamId(e, args[i++]);
      const fields = [];
      for (; i + 1 < args.length; i += 2) fields.push(toBuf(args[i]), toBuf(args[i + 1]));
      e.value.entries.push([idToString(id), fields]);
      e.value.lastId = id;
      if (trimArgs !== null) trimStream(e, args, trimArgs);
      notify(args[0]);
      return toBuf(idToString(id));
    }
    case 'XLEN': {
      const e = typedLookup(args[0], 'stream');
      return e ? e.value.entries.length : 0;
    }
    case 'XTRIM': {
      const e = typedLookup(args[0], 'stream');
      return e ? trimStream(e, args, 1) : 0;
    }
    case 'XRANGE':
    case 'XREVRANGE': {
      const e = typedLookup(args[0], 'stream');
      if (!e) return [];
      const from = parseStreamId(args[1], 0);
      const to = parseStreamId(args[2], Number.MAX_SAFE_INTEGER);
      let rows = e.value.entries.filter(([id]) => {
        const parsed = parseStreamId(id, 0);
        return !idGreater(from, parsed) && !idGreater(parsed, to);
      });
      if (command === 'XREVRANGE') rows.reverse();
      return rows.map(([id, fields]) => [toBuf(id), fields]);
    }
    case 'XINFO':
      return [];
    case 'XDEL': {
      const e = typedLookup(args[0], 'stream');
      if (!e) return 0;
      const before = e.value.entries.length;
      const ids = new Set(args.slice(1).map(str));
      e.value.entries = e.value.entries.filter(([id]) => !ids.has(id));
      return before - e.value.entries.length;
    }

    // ---- pubsub (publish only; subscribe handled per-connection) ----
    case 'PUBLISH': {
      const channel = toKey(args[0]);
      const payload = toBuf(args[1]);
      let n = 0;
      for (const sock of pubsub.get(channel) ?? []) {
        sock.write(encodeRESP([toBuf('message'), keyBuf(channel), payload]));
        n++;
      }
      for (const [pattern, socks] of psubPatterns) {
        if (!globToRegExp(pattern).test(channel)) continue;
        for (const sock of socks) {
          sock.write(encodeRESP([toBuf('pmessage'), toBuf(pattern), keyBuf(channel), payload]));
          n++;
        }
      }
      return n;
    }

    default:
      throw new Error(`ERR unknown command '${command}'`);
  }
}

function globToRegExp(pattern) {
  const escaped = pattern.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.');
  return new RegExp(`^${escaped}$`);
}

// ------------------------------------------------------------------
// Lua scripting (fengari) — redis.*, cjson, cmsgpack
// ------------------------------------------------------------------

const luaStr = (L, idx) => {
  const s = lua.lua_tolstring(L, idx);
  return s === null ? Buffer.alloc(0) : Buffer.from(s);
};

/** JS command result → Lua value, using real Redis conversion rules. */
function pushCommandResult(L, value) {
  if (value === null || value === undefined) {
    lua.lua_pushboolean(L, false); // nil bulk reply becomes `false` in Lua
  } else if (typeof value === 'number') {
    lua.lua_pushinteger(L, Math.trunc(value));
  } else if (Buffer.isBuffer(value)) {
    lua.lua_pushlstring(L, value, value.length);
  } else if (Array.isArray(value)) {
    lua.lua_createtable(L, value.length, 0);
    value.forEach((item, i) => {
      pushCommandResult(L, item);
      lua.lua_rawseti(L, -2, i + 1);
    });
  } else if (value && value.status !== undefined) {
    lua.lua_createtable(L, 0, 1);
    lua.lua_pushlstring(L, toBuf(value.status), toBuf(value.status).length);
    lua.lua_setfield(L, -2, to_luastring('ok'));
  } else if (value && value.error !== undefined) {
    lua.lua_createtable(L, 0, 1);
    lua.lua_pushlstring(L, toBuf(value.error), toBuf(value.error).length);
    lua.lua_setfield(L, -2, to_luastring('err'));
  } else {
    lua.lua_pushboolean(L, false);
  }
}

/** Lua value at `idx` → JS command result (for the script's return value). */
function luaToResult(L, idx) {
  const type = lua.lua_type(L, idx);
  switch (type) {
    case lua.LUA_TNIL:
    case lua.LUA_TNONE:
      return null;
    case lua.LUA_TBOOLEAN:
      return lua.lua_toboolean(L, idx) ? 1 : null; // false → nil bulk reply
    case lua.LUA_TNUMBER:
      return Math.trunc(lua.lua_tonumber(L, idx));
    case lua.LUA_TSTRING:
      return luaStr(L, idx);
    case lua.LUA_TTABLE: {
      const abs = lua.lua_absindex(L, idx);
      lua.lua_getfield(L, abs, to_luastring('err'));
      if (lua.lua_type(L, -1) === lua.LUA_TSTRING) {
        const err = luaStr(L, -1).toString('latin1');
        lua.lua_pop(L, 1);
        return { error: err };
      }
      lua.lua_pop(L, 1);
      lua.lua_getfield(L, abs, to_luastring('ok'));
      if (lua.lua_type(L, -1) === lua.LUA_TSTRING) {
        const ok = luaStr(L, -1).toString('latin1');
        lua.lua_pop(L, 1);
        return { status: ok };
      }
      lua.lua_pop(L, 1);
      const out = [];
      for (let i = 1; ; i++) {
        lua.lua_rawgeti(L, abs, i);
        if (lua.lua_type(L, -1) === lua.LUA_TNIL) {
          lua.lua_pop(L, 1);
          break; // arrays terminate at the first nil, as in Redis
        }
        out.push(luaToResult(L, -1));
        lua.lua_pop(L, 1);
      }
      return out;
    }
    default:
      return null;
  }
}

/** Lua value → plain JS (for cjson.encode). */
function luaToPlain(L, idx) {
  const type = lua.lua_type(L, idx);
  switch (type) {
    case lua.LUA_TNIL:
    case lua.LUA_TNONE:
      return null;
    case lua.LUA_TBOOLEAN:
      return lua.lua_toboolean(L, idx);
    case lua.LUA_TNUMBER:
      return lua.lua_tonumber(L, idx);
    case lua.LUA_TSTRING:
      return luaStr(L, idx).toString('utf8');
    case lua.LUA_TTABLE: {
      const abs = lua.lua_absindex(L, idx);
      const arr = [];
      let n = 0;
      for (let i = 1; ; i++) {
        lua.lua_rawgeti(L, abs, i);
        if (lua.lua_type(L, -1) === lua.LUA_TNIL) {
          lua.lua_pop(L, 1);
          break;
        }
        arr.push(luaToPlain(L, -1));
        lua.lua_pop(L, 1);
        n++;
      }
      let total = 0;
      lua.lua_pushnil(L);
      while (lua.lua_next(L, abs) !== 0) {
        total++;
        lua.lua_pop(L, 1);
      }
      if (total === n) return arr;
      const obj = {};
      lua.lua_pushnil(L);
      while (lua.lua_next(L, abs) !== 0) {
        const key = luaToPlain(L, -2);
        obj[String(key)] = luaToPlain(L, -1);
        lua.lua_pop(L, 1);
      }
      return obj;
    }
    default:
      return null;
  }
}

/** Plain JS → Lua value (for cjson.decode / cmsgpack.unpack). */
function pushPlain(L, value) {
  if (value === null || value === undefined) {
    lua.lua_pushnil(L);
  } else if (typeof value === 'boolean') {
    lua.lua_pushboolean(L, value);
  } else if (typeof value === 'number') {
    lua.lua_pushnumber(L, value);
  } else if (typeof value === 'string') {
    const b = Buffer.from(value, 'utf8');
    lua.lua_pushlstring(L, b, b.length);
  } else if (Buffer.isBuffer(value) || value instanceof Uint8Array) {
    const b = toBuf(value);
    lua.lua_pushlstring(L, b, b.length);
  } else if (Array.isArray(value)) {
    lua.lua_createtable(L, value.length, 0);
    value.forEach((item, i) => {
      pushPlain(L, item);
      lua.lua_rawseti(L, -2, i + 1);
    });
  } else if (value instanceof Map) {
    lua.lua_createtable(L, 0, value.size);
    for (const [k, v] of value) {
      pushPlain(L, v);
      lua.lua_setfield(L, -2, to_luastring(String(k)));
    }
  } else if (typeof value === 'object') {
    const keys = Object.keys(value);
    lua.lua_createtable(L, 0, keys.length);
    for (const k of keys) {
      pushPlain(L, value[k]);
      lua.lua_setfield(L, -2, to_luastring(k));
    }
  } else {
    lua.lua_pushnil(L);
  }
}

function collectCallArgs(L, from) {
  const top = lua.lua_gettop(L);
  const out = [];
  for (let i = from; i <= top; i++) {
    const t = lua.lua_type(L, i);
    if (t === lua.LUA_TNUMBER) out.push(toBuf(String(lua.lua_tonumber(L, i))));
    else out.push(luaStr(L, i));
  }
  return out;
}

function registerRedisTable(L) {
  lua.lua_createtable(L, 0, 8);

  lua.lua_pushcfunction(L, (ls) => {
    const argv = collectCallArgs(ls, 1);
    if (argv.length === 0) return lauxlib.luaL_error(ls, to_luastring('wrong number of args'));
    const cmd = argv[0].toString('latin1').toUpperCase();
    let result;
    try {
      result = executeCommand(cmd, argv.slice(1));
    } catch (e) {
      return lauxlib.luaL_error(ls, to_luastring(String(e.message ?? e)));
    }
    if (result && result.error !== undefined) {
      return lauxlib.luaL_error(ls, to_luastring(result.error));
    }
    pushCommandResult(ls, result);
    return 1;
  });
  lua.lua_setfield(L, -2, to_luastring('call'));

  lua.lua_pushcfunction(L, (ls) => {
    const argv = collectCallArgs(ls, 1);
    const cmd = argv[0]?.toString('latin1').toUpperCase();
    try {
      pushCommandResult(ls, executeCommand(cmd, argv.slice(1)));
    } catch (e) {
      lua.lua_createtable(ls, 0, 1);
      const msg = toBuf(String(e.message ?? e));
      lua.lua_pushlstring(ls, msg, msg.length);
      lua.lua_setfield(ls, -2, to_luastring('err'));
    }
    return 1;
  });
  lua.lua_setfield(L, -2, to_luastring('pcall'));

  const replyBuilder = (field) => (ls) => {
    const msg = luaStr(ls, 1);
    lua.lua_createtable(ls, 0, 1);
    lua.lua_pushlstring(ls, msg, msg.length);
    lua.lua_setfield(ls, -2, to_luastring(field));
    return 1;
  };
  lua.lua_pushcfunction(L, replyBuilder('ok'));
  lua.lua_setfield(L, -2, to_luastring('status_reply'));
  lua.lua_pushcfunction(L, replyBuilder('err'));
  lua.lua_setfield(L, -2, to_luastring('error_reply'));

  lua.lua_pushcfunction(L, (ls) => {
    const hex = crypto.createHash('sha1').update(luaStr(ls, 1)).digest('hex');
    lua.lua_pushstring(ls, to_luastring(hex));
    return 1;
  });
  lua.lua_setfield(L, -2, to_luastring('sha1hex'));

  for (const noop of ['log', 'breakpoint', 'debug', 'replicate_commands', 'setresp']) {
    lua.lua_pushcfunction(L, () => 0);
    lua.lua_setfield(L, -2, to_luastring(noop));
  }

  lua.lua_setglobal(L, to_luastring('redis'));
}

function registerCjson(L) {
  lua.lua_createtable(L, 0, 2);
  lua.lua_pushcfunction(L, (ls) => {
    const json = JSON.stringify(luaToPlain(ls, 1));
    const b = Buffer.from(json ?? 'null', 'utf8');
    lua.lua_pushlstring(ls, b, b.length);
    return 1;
  });
  lua.lua_setfield(L, -2, to_luastring('encode'));
  lua.lua_pushcfunction(L, (ls) => {
    try {
      pushPlain(ls, JSON.parse(luaStr(ls, 1).toString('utf8')));
    } catch {
      return lauxlib.luaL_error(ls, to_luastring('Expected value but found invalid token'));
    }
    return 1;
  });
  lua.lua_setfield(L, -2, to_luastring('decode'));
  lua.lua_setglobal(L, to_luastring('cjson'));
}

function registerCmsgpack(L) {
  lua.lua_createtable(L, 0, 2);
  // BullMQ packs job options/args with msgpackr and unpacks them in Lua.
  lua.lua_pushcfunction(L, (ls) => {
    const payload = luaStr(ls, 1);
    let decoded;
    try {
      decoded = unpackr.unpackMultiple(payload);
    } catch (e) {
      return lauxlib.luaL_error(ls, to_luastring(`cmsgpack.unpack: ${String(e.message ?? e)}`));
    }
    for (const value of decoded) pushPlain(ls, value);
    return decoded.length;
  });
  lua.lua_setfield(L, -2, to_luastring('unpack'));
  lua.lua_pushcfunction(L, (ls) => {
    const top = lua.lua_gettop(ls);
    const parts = [];
    for (let i = 1; i <= top; i++) parts.push(unpackr.pack ? unpackr.pack(luaToPlain(ls, i)) : null);
    const buf = Buffer.concat(parts.filter(Boolean));
    lua.lua_pushlstring(ls, buf, buf.length);
    return 1;
  });
  lua.lua_setfield(L, -2, to_luastring('pack'));
  lua.lua_setglobal(L, to_luastring('cmsgpack'));
}

// Redis runs scripts on Lua 5.1; fengari implements 5.3. BullMQ's scripts use
// the 5.1 globals (`unpack` above all — it appears 55 times), which 5.3 moved
// onto `table`. This prelude restores the 5.1 surface they rely on.
const LUA_51_COMPAT = `
unpack = unpack or table.unpack
loadstring = loadstring or load
table.getn = table.getn or function(t) return #t end
math.mod = math.mod or math.fmod
string.gfind = string.gfind or string.gmatch
`;

function runLuaScript(source, keys, argv) {
  const L = lua.lua_newstate();
  lualib.luaL_openlibs(L);
  registerRedisTable(L);
  registerCjson(L);
  registerCmsgpack(L);

  const prelude = Buffer.from(LUA_51_COMPAT, 'utf8');
  if (
    lauxlib.luaL_loadbuffer(L, prelude, prelude.length, to_luastring('compat')) !== lua.LUA_OK ||
    lua.lua_pcall(L, 0, 0, 0) !== lua.LUA_OK
  ) {
    const err = luaStr(L, -1).toString('latin1');
    lua.lua_close(L);
    throw new Error(`ERR Lua 5.1 compat prelude failed: ${err}`);
  }

  const pushArray = (values, name) => {
    lua.lua_createtable(L, values.length, 0);
    values.forEach((v, i) => {
      const b = toBuf(v);
      lua.lua_pushlstring(L, b, b.length);
      lua.lua_rawseti(L, -2, i + 1);
    });
    lua.lua_setglobal(L, to_luastring(name));
  };
  pushArray(keys, 'KEYS');
  pushArray(argv, 'ARGV');

  const src = toBuf(source);
  if (lauxlib.luaL_loadbuffer(L, src, src.length, to_luastring('eval')) !== lua.LUA_OK) {
    const err = luaStr(L, -1).toString('latin1');
    lua.lua_close(L);
    throw new Error(`ERR Error compiling script: ${err}`);
  }
  if (lua.lua_pcall(L, 0, 1, 0) !== lua.LUA_OK) {
    const err = luaStr(L, -1).toString('latin1');
    lua.lua_close(L);
    throw new Error(`ERR Error running script: ${err}`);
  }
  const result = luaToResult(L, -1);
  lua.lua_close(L);
  return result;
}

// ------------------------------------------------------------------
// RESP2 encoding / decoding (binary-safe: everything is Buffers)
// ------------------------------------------------------------------

const CRLF = Buffer.from('\r\n');

function encodeRESP(value) {
  if (value === null || value === undefined) return Buffer.from('$-1\r\n');
  if (typeof value === 'number') return Buffer.from(`:${Math.trunc(value)}\r\n`);
  if (typeof value === 'boolean') return value ? Buffer.from(':1\r\n') : Buffer.from('$-1\r\n');
  if (Buffer.isBuffer(value)) return Buffer.concat([Buffer.from(`$${value.length}\r\n`), value, CRLF]);
  if (Array.isArray(value)) {
    return Buffer.concat([Buffer.from(`*${value.length}\r\n`), ...value.map(encodeRESP)]);
  }
  if (value.status !== undefined) return Buffer.from(`+${value.status}\r\n`);
  if (value.error !== undefined) return Buffer.from(`-${value.error}\r\n`);
  const b = toBuf(value);
  return Buffer.concat([Buffer.from(`$${b.length}\r\n`), b, CRLF]);
}

/** Parse one RESP frame. Returns {value, rest} or null when incomplete. */
function parseRESP(data) {
  if (data.length === 0) return null;
  const idx = data.indexOf('\r\n');
  if (idx === -1) return null;
  const type = data[0];
  const header = data.toString('latin1', 1, idx);
  switch (type) {
    case 0x2b: // +
      return { value: header, rest: data.subarray(idx + 2) };
    case 0x2d: // -
      return { value: header, rest: data.subarray(idx + 2) };
    case 0x3a: // :
      return { value: parseInt(header, 10), rest: data.subarray(idx + 2) };
    case 0x24: {
      // $ bulk string
      const len = parseInt(header, 10);
      if (len === -1) return { value: null, rest: data.subarray(idx + 2) };
      const start = idx + 2;
      if (data.length < start + len + 2) return null;
      return { value: data.subarray(start, start + len), rest: data.subarray(start + len + 2) };
    }
    case 0x2a: {
      // * array
      const count = parseInt(header, 10);
      let rest = data.subarray(idx + 2);
      const items = [];
      for (let i = 0; i < count; i++) {
        const parsed = parseRESP(rest);
        if (!parsed) return null;
        items.push(parsed.value);
        rest = parsed.rest;
      }
      return { value: items, rest };
    }
    default: {
      // Inline command (redis-cli style), e.g. "PING\r\n"
      const parts = header.split(/\s+/).filter(Boolean).map((p) => Buffer.from(p, 'latin1'));
      return { value: parts, rest: data.subarray(idx + 2) };
    }
  }
}

// ------------------------------------------------------------------
// Command dispatch (incl. scripting, pubsub and blocking commands)
// ------------------------------------------------------------------

async function dispatch(command, args, socket) {
  switch (command) {
    case 'SUBSCRIBE':
    case 'UNSUBSCRIBE':
    case 'PSUBSCRIBE':
    case 'PUNSUBSCRIBE':
      return handlePubSub(command, args, socket);

    case 'PING':
      if (socket.subscriptions && socket.subscriptions.size > 0) {
        return encodeRESP([toBuf('pong'), args.length ? toBuf(args[0]) : toBuf('')]);
      }
      return encodeRESP(executeCommand(command, args));

    case 'HELLO': {
      const requestedProto = args.length ? num(args[0]) : 2;
      if (requestedProto > 2) {
        // Standard Redis RESP2 rejection so ioredis / node-redis cleanly
        // downgrade to RESP2 instead of misparsing RESP2 replies as RESP3.
        return encodeRESP({ error: 'NOPROTO unsupported protocol version' });
      }
      return encodeRESP([
        toBuf('server'), toBuf('redis'),
        toBuf('version'), toBuf('7.2.0'),
        toBuf('proto'), 2,
        toBuf('id'), 1,
        toBuf('mode'), toBuf('standalone'),
        toBuf('role'), toBuf('master'),
        toBuf('modules'), [],
      ]);
    }

    case 'QUIT':
      socket.write(Buffer.from('+OK\r\n'));
      socket.end();
      return null;

    case 'EVAL':
    case 'EVALSHA': {
      const numKeys = num(args[1]);
      const keys = args.slice(2, 2 + numKeys);
      const argv = args.slice(2 + numKeys);
      let source;
      if (command === 'EVAL') {
        source = toBuf(args[0]);
        scripts.set(crypto.createHash('sha1').update(source).digest('hex'), source);
      } else {
        source = scripts.get(str(args[0]).toLowerCase());
        if (!source) return encodeRESP({ error: 'NOSCRIPT No matching script. Please use EVAL.' });
      }
      try {
        return encodeRESP(runLuaScript(source, keys, argv));
      } catch (e) {
        return encodeRESP({ error: String(e.message ?? e) });
      }
    }

    case 'SCRIPT': {
      const sub = str(args[0]).toUpperCase();
      if (sub === 'LOAD') {
        const source = toBuf(args[1]);
        const sha = crypto.createHash('sha1').update(source).digest('hex');
        scripts.set(sha, source);
        return encodeRESP(toBuf(sha));
      }
      if (sub === 'EXISTS') return encodeRESP(args.slice(1).map((s) => (scripts.has(str(s).toLowerCase()) ? 1 : 0)));
      if (sub === 'FLUSH') {
        scripts.clear();
        return encodeRESP(STATUS_OK);
      }
      return encodeRESP(STATUS_OK);
    }

    case 'EXEC':
      return encodeRESP([]);

    // ---- blocking commands (workers park here waiting for jobs) ----
    case 'BZPOPMIN':
    case 'BZPOPMAX': {
      const timeoutSec = parseFloat(str(args[args.length - 1]));
      const keys = args.slice(0, -1);
      const deadline = timeoutSec > 0 ? Date.now() + timeoutSec * 1000 : Infinity;
      const popCmd = command === 'BZPOPMIN' ? 'ZPOPMIN' : 'ZPOPMAX';
      for (;;) {
        for (const key of keys) {
          const popped = executeCommand(popCmd, [key]);
          if (Array.isArray(popped) && popped.length) {
            return encodeRESP([toBuf(toKey(key)), popped[0], popped[1]]);
          }
        }
        const remaining = deadline - Date.now();
        if (remaining <= 0) return encodeRESP(null);
        await waitForKeys(keys, Math.min(remaining, 1000));
      }
    }

    case 'BRPOPLPUSH':
    case 'BLMOVE': {
      const timeoutSec = parseFloat(str(args[args.length - 1]));
      const deadline = timeoutSec > 0 ? Date.now() + timeoutSec * 1000 : Infinity;
      for (;;) {
        const moved = executeCommand('RPOPLPUSH', [args[0], args[1]]);
        if (moved !== null) return encodeRESP(moved);
        const remaining = deadline - Date.now();
        if (remaining <= 0) return encodeRESP(null);
        await waitForKeys([args[0]], Math.min(remaining, 1000));
      }
    }

    case 'BRPOP':
    case 'BLPOP': {
      const timeoutSec = parseFloat(str(args[args.length - 1]));
      const keys = args.slice(0, -1);
      const deadline = timeoutSec > 0 ? Date.now() + timeoutSec * 1000 : Infinity;
      const popCmd = command === 'BRPOP' ? 'RPOP' : 'LPOP';
      for (;;) {
        for (const key of keys) {
          const popped = executeCommand(popCmd, [key]);
          if (popped !== null) return encodeRESP([toBuf(toKey(key)), popped]);
        }
        const remaining = deadline - Date.now();
        if (remaining <= 0) return encodeRESP(null);
        await waitForKeys(keys, Math.min(remaining, 1000));
      }
    }

    case 'XREAD': {
      const upper = args.map((a) => str(a).toUpperCase());
      const blockIdx = upper.indexOf('BLOCK');
      const streamsIdx = upper.indexOf('STREAMS');
      const blockMs = blockIdx === -1 ? 0 : num(args[blockIdx + 1]);
      const rest = args.slice(streamsIdx + 1);
      const half = rest.length / 2;
      const keys = rest.slice(0, half);
      const ids = rest.slice(half).map((id, i) => {
        if (str(id) === '$') {
          const e = typedLookup(keys[i], 'stream');
          return e ? e.value.lastId : [0, 0];
        }
        return parseStreamId(id, 0);
      });
      const deadline = blockIdx === -1 ? 0 : blockMs === 0 ? Infinity : Date.now() + blockMs;
      for (;;) {
        const out = [];
        keys.forEach((key, i) => {
          const e = typedLookup(key, 'stream');
          if (!e) return;
          const rows = e.value.entries.filter(([id]) => idGreater(parseStreamId(id, 0), ids[i]));
          if (rows.length) out.push([toBuf(toKey(key)), rows.map(([id, fields]) => [toBuf(id), fields])]);
        });
        if (out.length) return encodeRESP(out);
        const remaining = deadline - Date.now();
        if (remaining <= 0) return encodeRESP(null);
        await waitForKeys(keys, Math.min(remaining, 1000));
      }
    }

    default: {
      try {
        return encodeRESP(executeCommand(command, args));
      } catch (e) {
        return encodeRESP({ error: String(e.message ?? e) });
      }
    }
  }
}

function handlePubSub(command, args, socket) {
  const responses = [];
  const registry = command.startsWith('P') ? psubPatterns : pubsub;
  const kind = command.toLowerCase();
  if (command === 'SUBSCRIBE' || command === 'PSUBSCRIBE') {
    for (const raw of args) {
      const name = toKey(raw);
      if (!registry.has(name)) registry.set(name, new Set());
      registry.get(name).add(socket);
      socket.subscriptions.add(name);
      responses.push(encodeRESP([toBuf(kind), keyBuf(name), socket.subscriptions.size]));
    }
  } else {
    const names = args.length ? args.map(toKey) : [...socket.subscriptions];
    for (const name of names) {
      registry.get(name)?.delete(socket);
      socket.subscriptions.delete(name);
      responses.push(encodeRESP([toBuf(kind), keyBuf(name), socket.subscriptions.size]));
    }
    if (!responses.length) responses.push(encodeRESP([toBuf(kind), null, 0]));
  }
  return Buffer.concat(responses);
}

// ------------------------------------------------------------------
// Server
// ------------------------------------------------------------------

const PORT = parseInt(process.env.REDIS_PORT || process.env.PORT || '6379', 10);
const HOST = process.env.REDIS_HOST || '0.0.0.0';

const server = net.createServer((socket) => {
  socket.subscriptions = new Set();
  socket.setNoDelay(true);
  let buffer = Buffer.alloc(0);
  // Commands are processed strictly in order: a blocking command holds the
  // connection (as real Redis does) instead of letting later replies overtake it.
  let chain = Promise.resolve();

  socket.on('data', (chunk) => {
    buffer = Buffer.concat([buffer, chunk]);
    for (;;) {
      const parsed = parseRESP(buffer);
      if (!parsed) break;
      buffer = parsed.rest;
      const frame = parsed.value;
      if (!Array.isArray(frame) || frame.length === 0) continue;
      const command = str(frame[0]).toUpperCase();
      const args = frame.slice(1);
      chain = chain
        .then(() => dispatch(command, args, socket))
        .then((reply) => {
          if (reply && !socket.destroyed) socket.write(reply);
        })
        .catch((err) => {
          if (!socket.destroyed) socket.write(encodeRESP({ error: `ERR ${err.message ?? err}` }));
        });
    }
  });

  socket.on('close', () => {
    for (const registry of [pubsub, psubPatterns]) {
      for (const [name, socks] of registry) {
        socks.delete(socket);
        if (socks.size === 0) registry.delete(name);
      }
    }
  });
  socket.on('error', () => {});
});

process.on('SIGINT', () => {
  console.log('\n[miniredis] shutting down');
  process.exit(0);
});
process.on('SIGTERM', () => {
  console.log('[miniredis] shutting down');
  process.exit(0);
});

server.listen(PORT, HOST, () => {
  console.log(`[miniredis] Redis-compatible dev server (RESP2 + Lua/cjson/cmsgpack) listening on ${HOST}:${PORT}`);
});
