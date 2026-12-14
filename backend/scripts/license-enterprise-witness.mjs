import { witnessStore, coldAnchorStore } from './license-enterprise-witness-store.mjs';
import { createServer } from 'node:net';
import { chmodSync } from 'node:fs';
import { reference } from './license-enterprise-anchor.mjs';
const dir = process.env.HOME;
if (!process.send || process.env.NODE_ENV !== 'test' || !/^\/tmp\/windels-sandbox-[a-zA-Z0-9]{6}$/.test(dir))
  process.exit(1);
process.on('disconnect', () => process.exit());
let path = `${dir}/witness.sock`;
let apply;
const server = createServer({ allowHalfOpen: true }, (socket) => {
  let text = '';
  socket.setTimeout(3000, () => socket.destroy());
  socket.on('error', () => socket.destroy());
  socket.on('data', (chunk) => {
    text += chunk;
    if (text.length > 512) socket.destroy();
  });
  socket.on('end', () => {
    try {
      socket.end(JSON.stringify(apply(JSON.parse(text))));
    } catch {
      socket.destroy();
    }
  });
});
process.on('message', (op) => {
  if (op === 'anchor' && !apply) {
    path = `${dir}/anchor.sock`;
    op = 'start';
  }
  if (['create', 'recover', 'anchor-create', 'anchor-recover'].includes(op?.mode)) {
    if (apply) process.exit(1);
    try {
      const anchor = op.mode.startsWith('anchor-');
      if (anchor) path = `${dir}/anchor.sock`;
      apply = anchor
        ? coldAnchorStore(dir, op.key, op.mode === 'anchor-create')
        : witnessStore(dir, op.key, op.mode === 'create');
    } catch {
      process.send('invalid', () => process.exit(1));
      return;
    }
    op = 'start';
  }
  if (op === 'start' && !apply) apply = reference();
  if (op === 'start')
    server.listen(path, () => {
      chmodSync(path, 0o600);
      process.send('online');
    });
  else if (op === 'pause') server.close(() => process.send('offline'));
  else if (op === 'read') process.send(apply({ op }));
  else process.exit(1);
});
