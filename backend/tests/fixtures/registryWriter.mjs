// Storage-only crash probe for the private resilience scenario. No HTTP surface.
import pg from 'pg';
import { createHash } from 'node:crypto';

if (
  !process.send ||
  process.env.NODE_ENV !== 'test' ||
  process.env.WMPC_REGISTRY_LAB !== 'disposable' ||
  !/^postgresql:\/\/wmpc:[a-f0-9]{64}@127\.0\.0\.1:\d+\/wmpc_license_sandbox$/.test(process.env.DATABASE_URL)
)
  process.exit(1);
process.on('disconnect', () => process.exit(1));
async function consent(db, { tenant, id, seller, token, stop }) {
  await db.query('BEGIN');
  await db.query('SET LOCAL ROLE wmpc_runtime');
  await db.query("SET LOCAL lock_timeout='5s'");
  await db.query("SELECT set_config('app.tenant_id',$1,true)", [tenant]);
  const {
    rows: [head],
  } = await db.query('SELECT seq FROM registry_lab.apps WHERE tenant_id=$1 AND id=$2 FOR UPDATE', [
    tenant,
    id,
  ]);
  const digest = createHash('sha256')
    .update(JSON.stringify([tenant, id, seller, 'CONSENT', 1, null, null]))
    .digest('hex');
  if (head.seq === 1) {
    await db.query(
      `INSERT INTO registry_lab.events(tenant_id,app_id,seq,revision,actor_id,action,state,token,request_digest)
    VALUES ($1,$2,2,1,$3,'CONSENT','CONSENTED',$4,$5)`,
      [tenant, id, seller, token, digest],
    );
    if (stop === 'staged') return process.send('staged');
  } else {
    const receipt = await db.query(
      `SELECT 1 FROM registry_lab.events WHERE tenant_id=$1 AND app_id=$2 AND seq=2 AND actor_id=$3 AND action='CONSENT' AND token=$4 AND request_digest=$5`,
      [tenant, id, seller, token, digest],
    );
    if (head.seq !== 2 || receipt.rowCount !== 1) throw Error('Unexpected receipt');
  }
  await db.query('COMMIT');
  if (stop === 'committed') return process.send('committed');
  return head.seq === 1 ? 'write' : 'replay';
}
const batch = process.env.WMPC_WRITER_BATCH === '1';
const db = new pg.Client({
  connectionString: process.env.DATABASE_URL,
  application_name: batch ? 'registry-disaster-writer' : 'registry-crash-probe',
});
async function start() {
  const connected = db.connect();
  if (batch) {
    await connected;
    process.send('ready');
  }
  let busy = false,
    rounds = 0;
  process.on('message', async (job) => {
    if (busy || ++rounds > (batch ? 240 : 1)) throw Error('Writer limit');
    busy = true;
    await connected;
    const outcome = await consent(db, job);
    if (batch) {
      busy = false;
      if (rounds < 240) {
        process.send(outcome);
        return;
      }
    } else if (job.stop !== 'replayed') return;
    await db.end();
    process.send(batch ? outcome : 'replayed', () => process.exit(0));
  });
}
start().catch(() => process.exit(1));
