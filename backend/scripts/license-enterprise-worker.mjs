// Each process is either the original writer or one fresh restore attempt.
import { createConnection } from 'node:net';
import { recoveryVault } from './license-enterprise-encryption.mjs';
const dir = process.env.HOME;
if (!process.send || process.env.NODE_ENV !== 'test' || !/^\/tmp\/windels-sandbox-[a-zA-Z0-9]{6}$/.test(dir))
  process.exit(1);
process.on('disconnect', () => process.exit());
async function request(role, ticket) {
  const socket = createConnection(`${dir}/custody.sock`);
  socket.setTimeout(4000, () => socket.destroy(Error('Timeout')));
  socket.end(`${role}:${ticket}`);
  const chunks = [];
  try {
    for await (const chunk of socket) chunks.push(chunk);
  } catch (e) {
    if (e.code === 'ENOENT' || e.code === 'ECONNREFUSED') return 'offline';
    throw e;
  }
  if (!chunks.length) return 'denied';
  const packet = Buffer.concat(chunks);
  for (const chunk of chunks) chunk.fill(0);
  if (packet.length !== 72) throw Error('Invalid response');
  return { until: packet.readDoubleBE(), keys: [null, packet.subarray(8, 40), packet.subarray(40)] };
}
function finish(status) {
  process.send(status, () => process.disconnect());
}
process.once('message', async ({ role, ticket, digests, interrupt }) => {
  const custody = await request(role, ticket);
  if (typeof custody === 'string') return finish(custody);
  if (role === 'seal') {
    const vault = recoveryVault(dir, custody);
    vault.rotate();
    const base = vault.encrypt('base', `${dir}/pg`);
    vault.rotate();
    process.once('message', (command) => {
      if (command !== 'wal') process.exit(1);
      const wal = vault.encrypt('wal', `${dir}/wal`);
      vault.close();
      finish({ wal });
    });
    process.send({ base });
    return;
  }
  if (role !== 'open') process.exit(1);
  const vault = recoveryVault(dir, { ...custody, digests });
  try {
    vault.restore(interrupt ? () => process.kill(process.pid, 'SIGKILL') : undefined);
  } finally {
    vault.close();
  }
  finish('restored');
});
