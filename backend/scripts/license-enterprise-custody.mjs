// Private, ephemeral child. Only the launcher IPC can issue a one-use grant.
// Key bytes go directly to the worker, never through the review or launcher.
import { digest, saveRecord, loadRecord, nextState } from './license-enterprise-record.mjs';
import { randomBytes } from 'node:crypto';
import { createServer } from 'node:net';
import { chmodSync } from 'node:fs';
const dir = process.env.HOME;
if (!process.send || process.env.NODE_ENV !== 'test' || !/^\/tmp\/windels-sandbox-[a-zA-Z0-9]{6}$/.test(dir))
  process.exit(1);
const path = `${dir}/custody.sock`;
const record = `${dir}/custody-state/record`;
let material,
  until,
  root,
  revoked,
  spent = null,
  generation = 0;
const audit = [];
let confirmed;
let grant,
  sealed = false;
const server = createServer({ allowHalfOpen: true }, (socket) => {
  socket.on('error', () => socket.destroy());
  socket.setTimeout(3000, () => socket.destroy());
  let input = '';
  socket.setEncoding('utf8');
  socket.on('data', (chunk) => {
    input += chunk;
    if (input.length > 80) socket.destroy();
  });
  socket.on('end', () => {
    const request = digest(input);
    if (root && (request === revoked || request === spent)) {
      audit.push(request === revoked ? 'revoked-denied' : 'spent-denied');
      socket.end();
      return;
    }
    const allowed =
      grant && input === `${grant.role}:${grant.ticket}` && Date.now() < grant.deadline && Date.now() < until;
    if (!allowed) {
      audit.push('denied');
      socket.end();
      return;
    }
    if (root && grant.role === 'open') spent = request;
    audit.push(grant.role);
    grant = null;
    socket.end(material);
  });
});
function listen() {
  server.listen(path, () => {
    chmodSync(path, 0o600);
    if (sealed) audit.push('online');
    process.send('online');
  });
}
function wipe() {
  material?.fill(0);
  root?.fill(0);
  grant = null;
}
process.on('exit', wipe);
process.on('disconnect', () => process.exit());
process.on('message', (command) => {
  if (command === 'prepare' && generation === 1 && confirmed && spent && !grant) {
    process.send({
      parent: confirmed.head,
      state: { generation: 2, revoked, spent, events: [...audit, 'checkpoint'] },
    });
    return;
  }
  if (command?.action === 'update') {
    // The live writer handles the first attempt. Replacements never listen;
    // they must reopen the confirmed generation before retrying the write.
    if (!material) {
      root = command.root;
      const prior = loadRecord(record, root, command.expected);
      if (typeof prior === 'string') process.exit(1);
      material = prior.material;
      revoked = prior.state.revoked;
      generation = prior.state.generation;
      confirmed = command.expected;
    }
    const state = nextState({ generation, revoked }, confirmed, command.intent, command.pin);
    const result = saveRecord(`${record}.next`, root, material, state, (point) => {
      if (command.interrupt === point) process.kill(process.pid, 'SIGKILL');
    });
    wipe();
    process.send(result, () => process.disconnect());
    return;
  }
  if (command?.action === 'recover' && !material) {
    root = command.root;
    const slot =
      command.slot === 'candidate'
        ? `${record}.next`
        : command.slot === 'temporary'
          ? `${record}.next.tmp`
          : record;
    const saved = loadRecord(slot, root, command.expected);
    if (typeof saved === 'string') {
      wipe();
      process.send(saved, () => process.disconnect());
      return;
    }
    confirmed = command.expected;
    material = saved.material;
    until = material.readDoubleBE();
    ({ generation, revoked, spent } = saved.state);
    audit.push(...saved.state.events);
    sealed = true;
    return listen();
  }
  if ((command === 'start' || command?.action === 'initialize') && !server.listening) {
    if (!material) {
      if (command?.action === 'initialize') {
        if (!Buffer.isBuffer(command.root) || command.root.length !== 32) process.exit(1);
        root = command.root;
      }
      material = randomBytes(72);
      until = Date.now() + 600000;
      material.writeDoubleBE(until);
    }
    return listen();
  }
  if (command === 'checkpoint' && root && sealed && server.listening) {
    if (!generation) {
      if (grant?.role !== 'open') process.exit(1);
      revoked = digest(`open:${grant.ticket}`);
      grant = null;
      audit.push('revoked');
    } else if (grant || !spent) process.exit(1);
    audit.push('checkpoint');
    const head = saveRecord(record, root, material, {
      generation: ++generation,
      revoked,
      spent,
      events: audit,
    });
    process.send(head);
    return;
  }
  if (command === 'pause' && server.listening) {
    grant = null;
    audit.push('offline');
    server.close(() => process.send('offline'));
    return;
  }
  if (command === 'finish') {
    wipe();
    server.close(() => process.send(audit, () => process.disconnect()));
    return;
  }
  if (command === 'sealed' && !sealed && audit.join(',') === 'seal') {
    sealed = true;
    process.send('locked');
    return;
  }
  if (!server.listening || grant || Date.now() >= until || command !== (sealed ? 'open' : 'seal'))
    process.exit(1);
  grant = { role: command, ticket: randomBytes(32).toString('hex'), deadline: Date.now() + 15000 };
  process.send(grant.ticket);
});
