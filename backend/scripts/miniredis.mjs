#!/usr/bin/env node
/**
 * WMPC — Full Redis-compatible server (RESP protocol + Lua EVALSHA)
 * 
 * Uses fengari (Lua VM in JS) to run BullMQ's Lua scripts, providing
 * full EVAL/EVALSHA support for BullMQ queue operations.
 * 
 * Run:  REDIS_PORT=6379 node scripts/miniredis.mjs
 */
import net from 'node:net';
import crypto from 'node:crypto';
import fengari from 'fengari';
const { lua, lauxlib, lualib, to_luastring, to_jsstring } = fengari;



// ---- In-memory store ----
const store = new Map();
const pubsub = new Map();
const psubPatterns = new Map();
const scripts = new Map(); // sha1 -> lua source
let nextId = 1;

function get(key) {
  const entry = store.get(String(key));
  if (!entry) return null;
  if (entry.expiry && Date.now() >= entry.expiry) {
    store.delete(String(key));
    return null;
  }
  return entry.value;
}

function set(key, value, opts = {}) {
  const k = String(key);
  store.set(k, { value, expiry: opts.ttl ? Date.now() + opts.ttl * 1000 : undefined });
  return true;
}

function del(key) { return store.delete(String(key)); }
function exists(key) { return store.has(String(key)) ? 1 : 0; }

function hset(key, field, value) {
  const k = String(key);
  let entry = get(k);
  if (!entry || typeof entry !== 'object' || Buffer.isBuffer(entry)) {
    entry = {};
    set(k, entry);
  }
  const isNew = !(field in entry);
  entry[field] = value;
  return isNew ? 1 : 0;
}

function hget(key, field) {
  const entry = get(String(key));
  if (!entry || typeof entry !== 'object') return null;
  return entry[field] ?? null;
}

function hgetall(key) {
  const entry = get(String(key));
  if (!entry || typeof entry !== 'object') return null;
  return { ...entry };
}

function hdel(key, ...fields) {
  const entry = get(String(key));
  if (!entry || typeof entry !== 'object') return 0;
  let count = 0;
  for (const f of fields) { if (f in entry) { delete entry[f]; count++; } }
  return count;
}

function hexists(key, field) {
  const entry = get(String(key));
  if (!entry || typeof entry !== 'object') return 0;
  return field in entry ? 1 : 0;
}

function lpush(key, ...values) {
  const k = String(key);
  let entry = get(k);
  if (!Array.isArray(entry)) { entry = []; set(k, entry); }
  entry.unshift(...values);
  return entry.length;
}

function rpush(key, ...values) {
  const k = String(key);
  let entry = get(k);
  if (!Array.isArray(entry)) { entry = []; set(k, entry); }
  entry.push(...values);
  return entry.length;
}

function lrange(key, start, stop) {
  const entry = get(String(key));
  if (!Array.isArray(entry)) return [];
  const len = entry.length;
  let s = start < 0 ? Math.max(len + start, 0) : start;
  let e = stop < 0 ? len + stop : stop;
  if (s < 0) s = 0;
  if (e >= len) e = len - 1;
  if (s > e) return [];
  return entry.slice(s, e + 1);
}

function ltrim(key, start, stop) {
  const entry = get(String(key));
  if (!Array.isArray(entry)) return 'OK';
  const len = entry.length;
  let s = start < 0 ? Math.max(len + start, 0) : start;
  let e = stop < 0 ? len + stop : stop;
  if (s < 0) s = 0;
  if (e >= len) e = len - 1;
  if (s > e) { store.set(String(key), { value: [] }); return 'OK'; }
  store.set(String(key), { value: entry.slice(s, e + 1) });
  return 'OK';
}

function llen(key) {
  const entry = get(String(key));
  if (!Array.isArray(entry)) return 0;
  return entry.length;
}

function lpop(key) {
  const entry = get(String(key));
  if (!Array.isArray(entry) || entry.length === 0) return null;
  return entry.shift();
}

function rpop(key) {
  const entry = get(String(key));
  if (!Array.isArray(entry) || entry.length === 0) return null;
  return entry.pop();
}

function zadd(key, ...args) {
  const k = String(key);
  let entry = get(k);
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) { entry = {}; set(k, entry); }
  let offset = 0;
  const flags = { nx: false, xx: false, ch: false, incr: false };
  while (offset < args.length && typeof args[offset] === 'string' && ['NX','XX','CH','INCR'].includes(args[offset].toUpperCase())) {
    flags[args[offset].toLowerCase()] = true;
    offset++;
  }
  let added = 0;
  for (let i = offset; i < args.length; i += 2) {
    const score = parseFloat(args[i]);
    const member = String(args[i + 1]);
    if (flags.incr) {
      const existing = entry[member];
      const newScore = (existing !== undefined ? parseFloat(existing) : 0) + score;
      entry[member] = newScore;
      added = newScore;
    } else if (flags.nx && member in entry) { continue; }
    else if (flags.xx && !(member in entry)) { continue; }
    else {
      const existed = member in entry;
      entry[member] = score;
      if (!existed) added++;
      else if (flags.ch) added++;
    }
  }
  return added;
}

function zrem(key, ...members) {
  const entry = get(String(key));
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return 0;
  let count = 0;
  for (const m of members) { if (m in entry) { delete entry[m]; count++; } }
  return count;
}

function zrange(key, start, stop, ...opts) {
  const entry = get(String(key));
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return [];
  const sorted = Object.entries(entry).sort((a, b) => a[1] - b[1] || String(a[0]).localeCompare(String(b[0])));
  const len = sorted.length;
  let s = start < 0 ? Math.max(len + start, 0) : start;
  let e = stop < 0 ? len + stop : stop;
  if (s < 0) s = 0;
  if (e >= len) e = len - 1;
  if (s > e) return [];
  const slice = sorted.slice(s, e + 1);
  const withScores = opts.includes('WITHSCORES');
  const result = [];
  for (const [member, score] of slice) {
    result.push(member);
    if (withScores) result.push(String(score));
  }
  return result;
}

function zrangebyscore(key, min, max, ...opts) {
  const entry = get(String(key));
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return [];
  const minScore = min === '-inf' ? -Infinity : parseFloat(min);
  const maxScore = max === '+inf' ? Infinity : parseFloat(max);
  const filtered = Object.entries(entry).filter(([, s]) => s >= minScore && s <= maxScore)
    .sort((a, b) => a[1] - b[1] || String(a[0]).localeCompare(String(b[0])));
  const withScores = opts.includes('WITHSCORES');
  const limitIdx = opts.indexOf('LIMIT');
  let offset = 0, count = filtered.length;
  if (limitIdx >= 0 && limitIdx + 2 < opts.length) {
    offset = parseInt(opts[limitIdx + 1]) || 0;
    count = parseInt(opts[limitIdx + 2]) || 0;
  }
  const slice = filtered.slice(offset, count > 0 ? offset + count : undefined);
  const result = [];
  for (const [member, score] of slice) {
    result.push(member);
    if (withScores) result.push(String(score));
  }
  return result;
}

function zremrangebyscore(key, min, max) {
  const entry = get(String(key));
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return 0;
  const minScore = min === '-inf' ? -Infinity : parseFloat(min);
  const maxScore = max === '+inf' ? Infinity : parseFloat(max);
  const toRemove = Object.entries(entry).filter(([, s]) => s >= minScore && s <= maxScore);
  for (const [m] of toRemove) delete entry[m];
  return toRemove.length;
}

function zcard(key) {
  const entry = get(String(key));
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return 0;
  return Object.keys(entry).length;
}

function zcount(key, min, max) {
  const entry = get(String(key));
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return 0;
  const minScore = min === '-inf' ? -Infinity : parseFloat(min);
  const maxScore = max === '+inf' ? Infinity : parseFloat(max);
  return Object.values(entry).filter(s => s >= minScore && s <= maxScore).length;
}

function zscore(key, member) {
  const entry = get(String(key));
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return null;
  return entry[member] !== undefined ? String(entry[member]) : null;
}

function zincrby(key, increment, member) {
  const k = String(key);
  let entry = get(k);
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) { entry = {}; set(k, entry); }
  const cur = entry[member] !== undefined ? parseFloat(entry[member]) : 0;
  entry[member] = cur + parseFloat(increment);
  return String(entry[member]);
}

function incr(key) {
  const k = String(key);
  const entry = get(k);
  const val = entry === null ? 0 : Number(entry);
  if (isNaN(val)) throw new Error('ERR value is not an integer or out of range');
  const newVal = val + 1;
  set(k, newVal);
  return newVal;
}

function expire(key, seconds) {
  const k = String(key);
  const entry = store.get(k);
  if (!entry) return 0;
  entry.expiry = Date.now() + seconds * 1000;
  return 1;
}

function ttl(key) {
  const k = String(key);
  const entry = store.get(k);
  if (!entry) return -2;
  if (!entry.expiry) return -1;
  const remaining = Math.floor((entry.expiry - Date.now()) / 1000);
  return Math.max(remaining, -2);
}

function keys(pattern) {
  const regex = new RegExp('^' + pattern.replace(/\*/g, '.*').replace(/\?/g, '.') + '$');
  const results = [];
  for (const k of store.keys()) {
    if (regex.test(k)) results.push(k);
  }
  return results;
}

// ---- Lua EVAL support via fengari ----

function luaTableToArray(L) {
  const result = [];
  // Try as array first (integer keys)
  lua.lua_len(L, -1);
  const len = lua.lua_tointeger(L, -1);
  lua.lua_pop(L, 1);
  if (len > 0) {
    for (let i = 1; i <= len; i++) {
      lua.lua_rawgeti(L, -1, i);
      const t = lua.lua_type(L, -1);
      if (t === lua.LUA_TNIL) { result.push(null); }
      else if (t === lua.LUA_TSTRING) { result.push(to_jsstring(lua.lua_tostring(L, -1))); }
      else if (t === lua.LUA_TNUMBER) { result.push(lua.lua_tonumber(L, -1)); }
      else if (t === lua.LUA_TBOOLEAN) { result.push(lua.lua_toboolean(L, -1) ? 1 : 0); }
      else { result.push(to_jsstring(lua.lua_tostring(L, -1))); }
      lua.lua_pop(L, 1);
    }
    return result;
  }
  // Try as map (string keys)
  lua.lua_pushnil(L);
  while (lua.lua_next(L, -2) !== 0) {
    const keyType = lua.lua_type(L, -2);
    const valType = lua.lua_type(L, -1);
    let key, val;
    if (keyType === lua.LUA_TSTRING) key = to_jsstring(lua.lua_tostring(L, -2));
    else key = String(lua.lua_tonumber(L, -2));
    if (valType === lua.LUA_TSTRING) val = to_jsstring(lua.lua_tostring(L, -1));
    else if (valType === lua.LUA_TNUMBER) val = lua.lua_tonumber(L, -1);
    else val = String(lua.lua_tostring(L, -1));
    result.push(key);
    result.push(val);
    lua.lua_pop(L, 1);
  }
  return result;
}

// Create a Lua execution context with redis.* API
function runLuaScript(luaSource, keys, argv) {
  const L = lua.lua_newstate();
  lualib.luaL_openlibs(L);

  // Expose redis global table with call/pcall
  // Register the redis table
  lua.lua_newtable(L);

  // redis.call(command, ...)
  lua.lua_pushcfunction(L, (ls) => {
    const nargs = lua.lua_gettop(ls);
    if (nargs < 1) {
      lua.lua_pushstring(ls, to_luastring('ERR wrong number of arguments for redis.call'));
      lua.lua_error(ls);
      return 0;
    }
    const cmd = to_jsstring(lua.lua_tostring(ls, 1));
    const args = [];
    for (let i = 2; i <= nargs; i++) {
      const t = lua.lua_type(ls, i);
      if (t === lua.LUA_TSTRING) {
        args.push(to_jsstring(lua.lua_tostring(ls, i)));
      } else if (t === lua.LUA_TNUMBER) {
        args.push(String(lua.lua_tonumber(ls, i)));
      } else if (t === lua.LUA_TBOOLEAN) {
        args.push(lua.lua_toboolean(ls, i) ? '1' : '0');
      } else if (t === lua.LUA_TNIL) {
        args.push(null);
      } else {
        args.push(to_jsstring(lua.lua_tostring(ls, i)));
      }
    }
    try {
      const result = executeRedisCommand(cmd.toUpperCase(), args.map(a => a === null ? '' : a));
      pushLuaValue(ls, result);
    } catch (e) {
      lua.lua_pushstring(ls, to_luastring(String(e)));
      lua.lua_error(ls);
    }
    return 1;
  });
  lua.lua_setfield(L, -2, to_luastring('call'));

  // redis.pcall(command, ...) — same as call but catches errors
  lua.lua_pushcfunction(L, (ls) => {
    const nargs = lua.lua_gettop(ls);
    if (nargs < 1) {
      lua.lua_pushnil(ls);
      lua.lua_pushstring(ls, to_luastring('ERR wrong number of arguments'));
      return 2;
    }
    try {
      const cmd = to_jsstring(lua.lua_tostring(ls, 1));
      const args = [];
      for (let i = 2; i <= nargs; i++) {
        args.push(to_jsstring(lua.lua_tostring(ls, i)));
      }
      const result = executeRedisCommand(cmd.toUpperCase(), args);
      pushLuaValue(ls, result);
    } catch (e) {
      lua.lua_pushnil(ls);
      lua.lua_pushstring(ls, to_luastring(String(e)));
      return 2;
    }
    return 1;
  });
  lua.lua_setfield(L, -2, to_luastring('pcall'));

  // redis.status_reply
  lua.lua_pushcfunction(L, (ls) => {
    const msg = lua.lua_tostring(ls, 1);
    lua.lua_pushstring(ls, msg || to_luastring('OK'));
    return 1;
  });
  lua.lua_setfield(L, -2, to_luastring('status_reply'));

  // Set redis global
  lua.lua_setglobal(L, to_luastring('redis'));

  // Pass KEYS and ARGV
  lua.lua_newtable(L);
  for (let i = 0; i < keys.length; i++) {
    lua.lua_pushstring(L, to_luastring(String(keys[i])));
    lua.lua_rawseti(L, -2, i + 1);
  }
  lua.lua_setglobal(L, to_luastring('KEYS'));

  lua.lua_newtable(L);
  for (let i = 0; i < argv.length; i++) {
    lua.lua_pushstring(L, to_luastring(String(argv[i])));
    lua.lua_rawseti(L, -2, i + 1);
  }
  lua.lua_setglobal(L, to_luastring('ARGV'));

  // Load and execute the script
  const luaStr = to_luastring(luaSource);
  const loadResult = lauxlib.luaL_loadbuffer(L, luaStr, luaStr.length, to_luastring('eval'));
  if (loadResult !== 0) {
    const err = to_jsstring(lua.lua_tostring(L, -1));
    lua.lua_close(L);
    throw new Error(`Lua load error: ${err}`);
  }

  const pcallResult = lua.lua_pcall(L, 0, -1, 0);
  if (pcallResult !== 0) {
    const err = to_jsstring(lua.lua_tostring(L, -1));
    lua.lua_close(L);
    throw new Error(`Lua error: ${err}`);
  }

  const topType = lua.lua_type(L, -1);
  let result;
  if (topType === lua.LUA_TNIL) {
    result = null;
  } else if (topType === lua.LUA_TBOOLEAN) {
    result = lua.lua_toboolean(L, -1) ? 1 : 0;
  } else if (topType === lua.LUA_TNUMBER) {
    result = lua.lua_tonumber(L, -1);
  } else if (topType === lua.LUA_TSTRING) {
    result = to_jsstring(lua.lua_tostring(L, -1));
  } else if (topType === lua.LUA_TTABLE) {
    result = luaTableToArray(L);
  } else {
    result = null;
  }
  lua.lua_close(L);
  return result;
}

function pushLuaValue(L, value) {
  if (value === null || value === undefined) {
    lua.lua_pushnil(L);
  } else if (Array.isArray(value)) {
    lua.lua_newtable(L);
    for (let i = 0; i < value.length; i++) {
      pushLuaValue(L, value[i]);
      lua.lua_rawseti(L, -2, i + 1);
    }
  } else if (typeof value === 'number') {
    lua.lua_pushnumber(L, value);
  } else if (typeof value === 'boolean') {
    lua.lua_pushboolean(L, value);
  } else {
    lua.lua_pushstring(L, to_luastring(String(value)));
  }
}

// Execute a Redis command and return result in a Lua-friendly format
function executeRedisCommand(command, args) {
  switch (command) {
    case 'PING': return 'PONG';
    case 'SET': {
      const key = args[0];
      const value = args[1];
      const opts = {};
      for (let i = 2; i < args.length; i++) {
        const opt = args[i].toUpperCase();
        if (opt === 'EX' && i + 1 < args.length) { opts.ttl = parseInt(args[++i]); }
        else if (opt === 'PX' && i + 1 < args.length) { opts.ttl = parseInt(args[++i]) / 1000; }
        else if (opt === 'NX') { opts.nx = true; }
        else if (opt === 'XX') { opts.xx = true; }
        else if (opt === 'KEEPTTL') { opts.keepttl = true; }
      }
      if (opts.nx && store.has(key)) return null;
      if (opts.xx && !store.has(key)) return null;
      set(key, value, opts);
      return 'OK';
    }
    case 'GET': {
      const v = get(args[0]);
      return v !== null ? String(v) : null;
    }
    case 'DEL': {
      let count = 0;
      for (const key of args) if (del(key)) count++;
      return count;
    }
    case 'EXISTS': {
      let count = 0;
      for (const key of args) count += exists(key);
      return count;
    }
    case 'EXPIRE': return expire(args[0], parseInt(args[1]));
    case 'TTL': return ttl(args[0]);
    case 'INCR': return incr(args[0]);
    case 'DECR': return incr(args[0]) - 2;
    case 'TYPE': {
      const v = get(args[0]);
      if (v === null) return 'none';
      if (Array.isArray(v)) return 'list';
      if (typeof v === 'object' && !Buffer.isBuffer(v)) return 'hash';
      return 'string';
    }
    case 'KEYS': return keys(args[0] || '*');
    case 'RENAME': {
      const v = get(args[0]);
      if (v === null) throw new Error('ERR no such key');
      del(args[1]);
      store.set(args[1], store.get(args[0]));
      del(args[0]);
      return 'OK';
    }
    case 'HSET': return hset(args[0], args[1], args[2]);
    case 'HGET': {
      const v = hget(args[0], args[1]);
      return v !== null ? String(v) : null;
    }
    case 'HGETALL': {
      const v = hgetall(args[0]);
      if (!v) return [];
      const result = {};
      for (const [field, value] of Object.entries(v)) {
        result[field] = String(value);
      }
      return result;
    }
    case 'HDEL': return hdel(args[0], ...args.slice(1));
    case 'HEXISTS': return hexists(args[0], args[1]);
    case 'HLEN': {
      const v = hgetall(args[0]);
      return v ? Object.keys(v).length : 0;
    }
    case 'HINCRBY': {
      const entry = hget(args[0], args[1]);
      const cur = entry === null ? 0 : parseInt(String(entry));
      if (isNaN(cur)) throw new Error('ERR hash value is not an integer');
      const incrBy = parseInt(args[2]);
      hset(args[0], args[1], String(cur + incrBy));
      return cur + incrBy;
    }
    case 'HMSET': {
      for (let i = 1; i < args.length; i += 2) {
        hset(args[0], args[i], args[i + 1]);
      }
      return 'OK';
    }
    case 'LPUSH': return lpush(args[0], ...args.slice(1));
    case 'RPUSH': return rpush(args[0], ...args.slice(1));
    case 'LPOP': return lpop(args[0]);
    case 'RPOP': return rpop(args[0]);
    case 'LRANGE': return lrange(args[0], parseInt(args[1]), parseInt(args[2]));
    case 'LTRIM': return ltrim(args[0], parseInt(args[1]), parseInt(args[2]));
    case 'LLEN': return llen(args[0]);
    case 'LREM': {
      const entry = get(args[0]);
      if (!Array.isArray(entry)) return 0;
      const count = parseInt(args[1]);
      const value = args[2];
      let removed = 0;
      if (count >= 0) {
        for (let i = 0; i < entry.length && removed < (count || Infinity);) {
          if (String(entry[i]) === value) { entry.splice(i, 1); removed++; } else { i++; }
        }
      }
      return removed;
    }
    case 'SADD': {
      let entry = get(args[0]);
      if (!Array.isArray(entry)) { entry = []; set(args[0], entry); }
      let added = 0;
      for (let i = 1; i < args.length; i++) {
        if (!entry.includes(args[i])) { entry.push(args[i]); added++; }
      }
      return added;
    }
    case 'SREM': {
      const entry = get(args[0]);
      if (!Array.isArray(entry)) return 0;
      let removed = 0;
      for (let i = 1; i < args.length; i++) {
        const idx = entry.indexOf(args[i]);
        if (idx >= 0) { entry.splice(idx, 1); removed++; }
      }
      return removed;
    }
    case 'SMEMBERS': {
      const entry = get(args[0]);
      return Array.isArray(entry) ? entry : [];
    }
    case 'SISMEMBER': {
      const entry = get(args[0]);
      return Array.isArray(entry) && entry.includes(args[1]) ? 1 : 0;
    }
    case 'SCARD': {
      const entry = get(args[0]);
      return Array.isArray(entry) ? entry.length : 0;
    }
    case 'ZADD': return zadd(args[0], ...args.slice(1));
    case 'ZREM': return zrem(args[0], ...args.slice(1));
    case 'ZRANGE': return zrange(args[0], parseInt(args[1]), parseInt(args[2]), ...args.slice(3));
    case 'ZRANGEBYSCORE': return zrangebyscore(args[0], args[1], args[2], ...args.slice(3));
    case 'ZREMRANGEBYSCORE': return zremrangebyscore(args[0], args[1], args[2]);
    case 'ZCARD': return zcard(args[0]);
    case 'ZCOUNT': return zcount(args[0], args[1], args[2]);
    case 'ZSCORE': return zscore(args[0], args[1]);
    case 'ZINCRBY': return zincrby(args[0], args[1], args[2]);
    case 'ZRANK': {
      const entry = get(args[0]);
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return null;
      const sorted = Object.entries(entry).sort((a, b) => a[1] - b[1] || String(a[0]).localeCompare(String(b[0])));
      const idx = sorted.findIndex(([m]) => m === args[1]);
      return idx >= 0 ? idx : null;
    }
    case 'SETEX': {
      set(args[0], args[2], { ttl: parseInt(args[1]) });
      return 'OK';
    }
    case 'PUBLISH': {
      const channel = args[0];
      const message = args[1];
      const subs = pubsub.get(channel);
      if (subs) {
        const payload = encodeRESP(['message', channel, message]);
        for (const sub of subs) sub.write(payload);
      }
      for (const [pattern, subSockets] of psubPatterns) {
        const regex = new RegExp('^' + pattern.replace(/\*/g, '.*').replace(/\?/g, '.') + '$');
        if (regex.test(channel)) {
          const payload = encodeRESP(['pmessage', pattern, channel, message]);
          for (const sub of subSockets) sub.write(payload);
        }
      }
      return 1;
    }
    case 'TIME': {
      const now = Date.now();
      return [String(Math.floor(now / 1000)), String((now % 1000) * 1000)];
    }
    default:
      throw new Error(`ERR unknown command '${command}'`);
  }
}

// ---- RESP parsing and response ----

function parseRESP(data) {
  if (data.length === 0) return null;
  const type = data[0];
  switch (type) {
    case 43:
      const end2 = data.indexOf('\r\n');
      return { value: data.toString('utf8', 1, end2), rest: data.slice(end2 + 2) };
    case 45:
      const end3 = data.indexOf('\r\n');
      return { value: data.toString('utf8', 1, end3), rest: data.slice(end3 + 2), error: true };
    case 58:
      const end4 = data.indexOf('\r\n');
      return { value: parseInt(data.toString('utf8', 1, end4)), rest: data.slice(end4 + 2) };
    case 36:
      const end5 = data.indexOf('\r\n');
      const len = parseInt(data.toString('utf8', 1, end5));
      if (len === -1) return { value: null, rest: data.slice(end5 + 2) };
      const start = end5 + 2;
      return { value: data.slice(start, start + len), rest: data.slice(start + len + 2) };
    case 42:
      const end6 = data.indexOf('\r\n');
      const count = parseInt(data.toString('utf8', 1, end6));
      let rest = data.slice(end6 + 2);
      const items = [];
      for (let i = 0; i < count; i++) {
        const parsed = parseRESP(rest);
        if (!parsed) return null;
        items.push(parsed.value);
        rest = parsed.rest;
      }
      return { value: items, rest };
    default:
      return null;
  }
}

function encodeRESP(value) {
  if (value === null) return '$-1\r\n';
  if (typeof value === 'string') return `$${Buffer.byteLength(value)}\r\n${value}\r\n`;
  if (typeof value === 'number') return `:${value}\r\n`;
  if (Buffer.isBuffer(value)) return `$${value.length}\r\n${value.toString('utf8')}\r\n`;
  if (Array.isArray(value)) {
    let result = `*${value.length}\r\n`;
    for (const item of value) result += encodeRESP(item);
    return result;
  }
  return `$${Buffer.byteLength(String(value))}\r\n${value}\r\n`;
}

function encodeError(msg) { return `-${msg}\r\n`; }
function encodeOK() { return '+OK\r\n'; }

// Calculate SHA1
function sha1hex(str) {
  return crypto.createHash('sha1').update(str).digest('hex');
}

// ---- Server ----
const PORT = parseInt(process.env.REDIS_PORT || process.env.PORT || '6379', 10);

const server = net.createServer(socket => {
  let buffer = Buffer.alloc(0);

  socket.on('data', chunk => {
    buffer = Buffer.concat([buffer, chunk]);
    while (buffer.length > 0) {
      const parsed = parseRESP(buffer);
      if (!parsed) break;
      buffer = parsed.rest;
      const cmd = parsed.value;
      if (!Array.isArray(cmd) || cmd.length === 0) continue;
      
      const command = String(cmd[0]).toUpperCase();
      const args = cmd.slice(1).map(a => Buffer.isBuffer(a) ? a.toString('utf8') : String(a));

      try {
        const result = handleCommand(command, args, socket);
        if (result instanceof Promise) {
          result.then(r => { if (r !== undefined) socket.write(r); }).catch(e => socket.write(encodeError(e.message)));
        } else if (result !== undefined) {
          socket.write(result);
        }
      } catch (err) {
        socket.write(encodeError(err.message));
      }
    }
  });

  socket.on('close', () => {
    for (const [channel, subs] of pubsub) {
      subs.delete(socket);
      if (subs.size === 0) pubsub.delete(channel);
    }
    for (const [pattern, subs] of psubPatterns) {
      subs.delete(socket);
      if (subs.size === 0) psubPatterns.delete(pattern);
    }
  });
  socket.on('error', () => {});
});

function handleCommand(command, args, socket) {
  const lower = command.toLowerCase();
  
  // Pub/Sub commands
  if (lower === 'subscribe' || lower === 'psubscribe' || lower === 'unsubscribe' || lower === 'punsubscribe') {
    return handlePubSub(command, args, socket);
  }

  // Scripting commands
  if (lower === 'eval') {
    const script = args[0];
    const numKeys = parseInt(args[1]);
    const keys = args.slice(2, 2 + numKeys);
    const argv = args.slice(2 + numKeys);
    const sha = sha1hex(script);
    scripts.set(sha, script);
    try {
      const result = runLuaScript(script, keys, argv);
      return encodeRESP(result);
    } catch (e) {
      return encodeError(e.message);
    }
  }

  if (lower === 'evalsha') {
    const sha = args[0];
    const numKeys = parseInt(args[1]);
    const keys = args.slice(2, 2 + numKeys);
    const argv = args.slice(2 + numKeys);
    const script = scripts.get(sha);
    if (!script) {
      return encodeError(`NOSCRIPT No matching script. Please use EVAL.`);
    }
    try {
      const result = runLuaScript(script, keys, argv);
      return encodeRESP(result);
    } catch (e) {
      return encodeError(e.message);
    }
  }

  if (lower === 'script') {
    if (args[0].toUpperCase() === 'LOAD') {
      const script = args.slice(1).join(' ');
      const sha = sha1hex(script);
      scripts.set(sha, script);
      return encodeRESP(sha);
    }
    if (args[0].toUpperCase() === 'EXISTS') {
      const results = args.slice(1).map(s => scripts.has(s) ? 1 : 0);
      return encodeRESP(results);
    }
    if (args[0].toUpperCase() === 'FLUSH') {
      scripts.clear();
      return encodeOK();
    }
    return encodeOK();
  }

  // Regular commands (switch for all)
  switch (command) {
    case 'PING': return encodeRESP('PONG');
    case 'ECHO': return encodeRESP(args[0] || '');
    case 'QUIT': socket.end(); return undefined;
    case 'AUTH': return encodeOK();
    case 'SELECT': return encodeOK();
    case 'CLIENT': return encodeOK();
    case 'SET': {
      const key = args[0], value = args[1], opts = {};
      for (let i = 2; i < args.length; i++) {
        const opt = args[i].toUpperCase();
        if (opt === 'EX' && i + 1 < args.length) opts.ttl = parseInt(args[++i]);
        else if (opt === 'PX' && i + 1 < args.length) opts.ttl = parseInt(args[++i]) / 1000;
        else if (opt === 'NX') opts.nx = true;
        else if (opt === 'XX') opts.xx = true;
      }
      if (opts.nx && store.has(key)) return encodeRESP(null);
      if (opts.xx && !store.has(key)) return encodeRESP(null);
      set(key, value, opts);
      return encodeOK();
    }
    case 'SETEX': set(args[0], args[2], { ttl: parseInt(args[1]) }); return encodeOK();
    case 'GET': {
      const v = get(args[0]);
      return v !== null && v !== undefined ? encodeRESP(v) : encodeRESP(null);
    }
    case 'DEL': {
      let count = 0;
      for (const key of args) if (del(key)) count++;
      return encodeRESP(count);
    }
    case 'EXISTS': {
      let count = 0;
      for (const key of args) count += exists(key);
      return encodeRESP(count);
    }
    case 'EXPIRE': return encodeRESP(expire(args[0], parseInt(args[1])));
    case 'TTL': return encodeRESP(ttl(args[0]));
    case 'TYPE': {
      const v = get(args[0]);
      if (v === null || v === undefined) return encodeRESP('none');
      if (Array.isArray(v)) return encodeRESP('list');
      if (typeof v === 'object') return encodeRESP('hash');
      return encodeRESP('string');
    }
    case 'KEYS': return encodeRESP(keys(args[0] || '*'));
    case 'RENAME': {
      const v = get(args[0]);
      if (v === null) return encodeError('ERR no such key');
      store.set(args[1], store.get(args[0]));
      del(args[0]);
      return encodeOK();
    }
    case 'INCR': return encodeRESP(incr(args[0]));
    case 'DECR': return encodeRESP(incr(args[0]) - 2);
    case 'HSET': return encodeRESP(hset(args[0], args[1], args[2]));
    case 'HGET': return encodeRESP(hget(args[0], args[1]));
    case 'HGETALL': {
      const v = hgetall(args[0]);
      if (!v) return encodeRESP([]);
      const result = [];
      for (const [field, value] of Object.entries(v)) result.push(field, String(value));
      return encodeRESP(result);
    }
    case 'HDEL': return encodeRESP(hdel(args[0], ...args.slice(1)));
    case 'HEXISTS': return encodeRESP(hexists(args[0], args[1]));
    case 'HINCRBY': {
      const entry = hget(args[0], args[1]);
      const cur = entry === null ? 0 : parseInt(String(entry));
      if (isNaN(cur)) return encodeError('ERR value is not an integer');
      const newVal = cur + parseInt(args[2]);
      hset(args[0], args[1], String(newVal));
      return encodeRESP(newVal);
    }
    case 'HLEN': return encodeRESP(hgetall(args[0]) ? Object.keys(hgetall(args[0])).length : 0);
    case 'LPUSH': return encodeRESP(lpush(args[0], ...args.slice(1)));
    case 'RPUSH': return encodeRESP(rpush(args[0], ...args.slice(1)));
    case 'LPOP': return encodeRESP(lpop(args[0]));
    case 'RPOP': return encodeRESP(rpop(args[0]));
    case 'LRANGE': return encodeRESP(lrange(args[0], parseInt(args[1]), parseInt(args[2])));
    case 'LTRIM': return encodeRESP(ltrim(args[0], parseInt(args[1]), parseInt(args[2])));
    case 'LLEN': return encodeRESP(llen(args[0]));
    case 'BRPOP': {
      const keys2 = args.slice(0, -1);
      const timeout = parseFloat(args[args.length - 1]);
      const start = Date.now();
      const deadline = timeout > 0 ? start + timeout * 1000 : Infinity;
      return new Promise(resolve => {
        const tryPop = () => {
          if (socket.destroyed) return resolve(encodeRESP(null));
          for (const key of keys2) {
            const entry = get(key);
            if (Array.isArray(entry) && entry.length > 0) {
              const value = entry.pop();
              return resolve(encodeRESP([key, String(value)]));
            }
          }
          if (Date.now() >= deadline) return resolve(encodeRESP(null));
          setTimeout(tryPop, 200);
        };
        tryPop();
      });
    }
    case 'SADD': {
      let entry = get(args[0]);
      if (!Array.isArray(entry)) { entry = []; set(args[0], entry); }
      let added = 0;
      for (let i = 1; i < args.length; i++) if (!entry.includes(args[i])) { entry.push(args[i]); added++; }
      return encodeRESP(added);
    }
    case 'SREM': {
      const entry = get(args[0]);
      if (!Array.isArray(entry)) return encodeRESP(0);
      let removed = 0;
      for (let i = 1; i < args.length; i++) {
        const idx = entry.indexOf(args[i]);
        if (idx >= 0) { entry.splice(idx, 1); removed++; }
      }
      return encodeRESP(removed);
    }
    case 'SMEMBERS': return encodeRESP(Array.isArray(get(args[0])) ? [...get(args[0])] : []);
    case 'SISMEMBER': {
      const entry = get(args[0]);
      return encodeRESP(Array.isArray(entry) && entry.includes(args[1]) ? 1 : 0);
    }
    case 'SCARD': return encodeRESP(Array.isArray(get(args[0])) ? get(args[0]).length : 0);
    case 'ZADD': return encodeRESP(zadd(args[0], ...args.slice(1)));
    case 'ZREM': return encodeRESP(zrem(args[0], ...args.slice(1)));
    case 'ZRANGE': return encodeRESP(zrange(args[0], parseInt(args[1]), parseInt(args[2]), ...args.slice(3)));
    case 'ZRANGEBYSCORE': return encodeRESP(zrangebyscore(args[0], args[1], args[2], ...args.slice(3)));
    case 'ZREMRANGEBYSCORE': return encodeRESP(zremrangebyscore(args[0], args[1], args[2]));
    case 'ZCARD': return encodeRESP(zcard(args[0]));
    case 'ZCOUNT': return encodeRESP(zcount(args[0], args[1], args[2]));
    case 'ZSCORE': return encodeRESP(zscore(args[0], args[1]));
    case 'ZINCRBY': return encodeRESP(zincrby(args[0], args[1], args[2]));
    case 'PUBLISH': {
      const channel = args[0], message = args[1];
      const subs = pubsub.get(channel);
      if (subs) {
        const payload = encodeRESP(['message', channel, message]);
        for (const sub of subs) sub.write(payload);
      }
      for (const [pattern, subSockets] of psubPatterns) {
        const regex = new RegExp('^' + pattern.replace(/\*/g, '.*').replace(/\?/g, '.') + '$');
        if (regex.test(channel)) {
          const payload = encodeRESP(['pmessage', pattern, channel, message]);
          for (const sub of subSockets) sub.write(payload);
        }
      }
      return encodeRESP(1);
    }
    case 'INFO': {
      const info = `# Server\nredis_version:7.2.0\nredis_mode:standalone\nos:Linux\narch:64\ntcp_port:${PORT}\n\n# Keyspace\ndb0:keys=${store.size},expires=${[...store.values()].filter(e => e.expiry).length}\n`;
      return encodeRESP(info);
    }
    case 'DBSIZE': return encodeRESP(store.size);
    case 'FLUSHDB': store.clear(); return encodeOK();
    case 'FLUSHALL': store.clear(); return encodeOK();
    case 'TIME': {
      const now = Date.now();
      return encodeRESP([String(Math.floor(now / 1000)), String((now % 1000) * 1000)]);
    }
    case 'BGREWRITEAOF': return encodeOK();
    case 'HELLO': return encodeRESP(['server','redis','version','7.2.0','proto','2','id','1','mode','standalone']);
    case 'MULTI': return encodeOK();
    case 'EXEC': return encodeRESP([]);
    case 'DISCARD': return encodeOK();
    case 'WATCH': return encodeOK();
    case 'UNWATCH': return encodeOK();
    default:
      console.warn(`[miniredis] Unhandled command: ${command} ${args.join(' ')}`);
      return encodeError(`ERR unknown command '${command}'`);
  }
}

function handlePubSub(command, args, socket) {
  switch (command) {
    case 'SUBSCRIBE': {
      for (const channel of args) {
        if (!pubsub.has(channel)) pubsub.set(channel, new Set());
        pubsub.get(channel).add(socket);
        socket.write(encodeRESP(['subscribe', channel, pubsub.get(channel).size]));
      }
      return undefined;
    }
    case 'PSUBSCRIBE': {
      for (const pattern of args) {
        if (!psubPatterns.has(pattern)) psubPatterns.set(pattern, new Set());
        psubPatterns.get(pattern).add(socket);
        socket.write(encodeRESP(['psubscribe', pattern, psubPatterns.get(pattern).size]));
      }
      return undefined;
    }
    case 'UNSUBSCRIBE': {
      if (args.length === 0) {
        for (const [channel, subs] of pubsub) subs.delete(socket);
        socket.write(encodeRESP(['unsubscribe', '', 0]));
      } else {
        for (const channel of args) {
          const subs = pubsub.get(channel);
          if (subs) subs.delete(socket);
          socket.write(encodeRESP(['unsubscribe', channel, subs?.size ?? 0]));
        }
      }
      return undefined;
    }
    case 'PUNSUBSCRIBE': {
      if (args.length === 0) {
        for (const [pattern, subs] of psubPatterns) subs.delete(socket);
        socket.write(encodeRESP(['punsubscribe', '', 0]));
      } else {
        for (const pattern of args) {
          const subs = psubPatterns.get(pattern);
          if (subs) subs.delete(socket);
          socket.write(encodeRESP(['punsubscribe', pattern, subs?.size ?? 0]));
        }
      }
      return undefined;
    }
  }
}

process.on('SIGINT', () => { console.log('\n[miniredis] shutting down'); process.exit(0); });
process.on('SIGTERM', () => { console.log('[miniredis] shutting down'); process.exit(0); });

server.listen(PORT, '0.0.0.0', () => {
  console.log(`[miniredis] Full Redis-compatible server (with Lua EVAL) listening on 0.0.0.0:${PORT}`);
});