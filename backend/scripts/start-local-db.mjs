#!/usr/bin/env node
// Local-only PostgreSQL. Never seeds products, identities, ratings or menus.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes } from 'node:crypto';
import dotenv from 'dotenv';
import embeddedModule from 'embedded-postgres';
import pg from 'pg';

if (process.env.NODE_ENV === 'production') throw new Error('Local database bootstrap is development-only');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const cache = path.join(root, '.cache');
const environment = path.join(root, '.env.local');
await fs.mkdir(cache, { recursive: true, mode: 0o700 });
const token = () => randomBytes(32).toString('hex');
try {
  await fs.writeFile(environment, [
    'NODE_ENV=development', 'PROCESS_ROLE=api', 'APP_PORT=5000',
    'FRONTEND_URL=http://localhost:3000',
    `DATABASE_URL=postgresql://wmpc:${token()}@127.0.0.1:55433/wmpc_local`,
    `JWT_ACCESS_SECRET=${token()}`, `JWT_REFRESH_SECRET=${token()}`,
    'STORAGE_PROVIDER=local', 'FINANCIAL_EVENTS_ASYNC=false',
    'RATE_LIMIT_MAX=5000', // Development preview shares one reverse-proxy IP; auth limits stay unchanged.
    `OBSERVABILITY_METRICS_TOKEN=${token()}`, // 24+ chars: required by env validation; generated once per dev DB
  ].join('\n') + '\n', { flag: 'wx', mode: 0o600 });
} catch (error) { if (error.code !== 'EEXIST') throw error; }
const config = dotenv.parse(await fs.readFile(environment));
const url = new URL(config.DATABASE_URL);
if (url.hostname !== '127.0.0.1' || url.port !== '55433' || url.pathname !== '/wmpc_local' || url.username !== 'wmpc') throw new Error('Refusing to bootstrap a non-local database');
const passwordFile = path.join(cache, 'local-db-admin-password');
try { await fs.writeFile(passwordFile, token(), { flag: 'wx', mode: 0o600 }); } catch (error) { if (error.code !== 'EEXIST') throw error; }
const adminPassword = await fs.readFile(passwordFile, 'utf8');
const EmbeddedPostgres = embeddedModule.default ?? embeddedModule;
const server = new EmbeddedPostgres({ databaseDir: path.join(cache, 'local-postgres'), user: 'postgres', password: adminPassword, port: 55433, persistent: true, authMethod: 'scram-sha-256', initdbFlags: ['--encoding=UTF8'], postgresFlags: ['-c', 'listen_addresses=127.0.0.1'] });
try { await fs.access(path.join(cache, 'local-postgres/PG_VERSION')); } catch { await server.initialise(); }
await server.start();
const admin = new pg.Client({ host: '127.0.0.1', port: 55433, user: 'postgres', password: adminPassword, database: 'postgres' });
try {
  await admin.connect();
  await admin.query("DO $$ BEGIN IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname='wmpc_runtime') THEN CREATE ROLE wmpc_runtime NOLOGIN; END IF; END $$");
  const role = await admin.query("SELECT 1 FROM pg_roles WHERE rolname='wmpc'");
  // The password is read from the generated local-only config and escaped as a literal.
  const literal = "'" + decodeURIComponent(url.password).replaceAll("'", "''") + "'";
  if (!role.rowCount) await admin.query(`CREATE ROLE wmpc LOGIN CREATEROLE PASSWORD ${literal}`);
  await admin.query('GRANT wmpc_runtime TO wmpc WITH INHERIT TRUE, SET TRUE');
  const database = await admin.query("SELECT 1 FROM pg_database WHERE datname='wmpc_local'");
  if (!database.rowCount) await admin.query('CREATE DATABASE wmpc_local OWNER wmpc');
} finally { await admin.end(); }
console.log('Local PostgreSQL ready on loopback port 55433. Config: backend/.env.local (gitignored). No catalog seeded.');
const shutdown = async () => { await server.stop(); process.exit(0); };
process.on('SIGINT', shutdown); process.on('SIGTERM', shutdown);
setInterval(() => {}, 60_000);
