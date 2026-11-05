import pg from '/home/user/WMPC/backend/node_modules/pg/lib/index.js';
const [, , src, dst] = process.argv;
const c = new pg.Client({ connectionString: 'postgresql://postgres@127.0.0.1:5433/postgres' }); await c.connect();
await c.query(`DROP DATABASE IF EXISTS ${dst}`);
await c.query(`CREATE DATABASE ${dst} TEMPLATE ${src} OWNER wmpc`);
console.log('cloned', src, '->', dst); await c.end();
