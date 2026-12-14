// Disposable single writer. Acknowledgment follows both the immutable event
// and replacement of the head file. Never guess which half of a torn pair won.
import { createHmac } from 'node:crypto';
import {
  openSync,
  closeSync,
  fsyncSync,
  writeFileSync,
  readFileSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  renameSync,
} from 'node:fs';
import { reference } from './license-enterprise-anchor.mjs';
function check(ok) {
  if (!ok) throw Error('Invalid witness state');
}
function syncDirectory(path) {
  const fd = openSync(path, 'r');
  try {
    fsyncSync(fd);
  } finally {
    closeSync(fd);
  }
}
function read(path) {
  const stat = lstatSync(path);
  check(stat.isFile() && stat.nlink === 1 && (stat.mode & 0o777) === 0o600 && stat.size <= 512);
  return readFileSync(path, 'utf8');
}
const write = (path, bytes) => writeFileSync(path, bytes, { flag: 'wx', mode: 0o600, flush: true });
function decisionStore(dir, key, create, folderName, domain) {
  check(Buffer.isBuffer(key) && key.length === 32);
  const folder = `${dir}/${folderName}`,
    head = `${folder}/head`;
  if (create) {
    mkdirSync(folder, { mode: 0o700 });
    syncDirectory(dir);
  }
  const meta = lstatSync(folder);
  check(meta.isDirectory() && (meta.mode & 0o777) === 0o700);
  let serial = 0,
    previous = null,
    failed = false;
  const apply = reference();
  function entry({ op, parent, next, state }) {
    const event = { op, parent, next, state };
    const mac = createHmac('sha256', key)
      .update(JSON.stringify([domain, serial + 1, previous, event]))
      .digest('hex');
    return { event, mac };
  }
  if (!create) {
    const files = readdirSync(folder);
    check(files.length >= 2 && files.length <= 9);
    for (let n = 1; n < files.length; n++) {
      const raw = read(`${folder}/${n}`),
        item = entry(JSON.parse(raw).event);
      check(raw === JSON.stringify(item) && apply(item.event) === true);
      previous = item.mac;
      serial = n;
    }
    check(read(head) === previous);
  }
  return (message) => {
    check(!failed);
    if (message.op === 'read') return apply(message);
    const item = entry(message);
    if (apply(item.event) !== true) return false;
    failed = true; // Any I/O failure permanently disables this instance.
    write(`${folder}/${serial + 1}`, JSON.stringify(item));
    syncDirectory(folder);
    write(`${folder}/pending`, item.mac);
    renameSync(`${folder}/pending`, head);
    syncDirectory(folder);
    previous = item.mac;
    serial++;
    failed = false;
    return true;
  };
}

// The two roles use distinct directories, keys and MAC domains. The caller must
// preserve the anchor key independently of the witness key and journal key.
export function witnessStore(dir, key, create = false) {
  return decisionStore(dir, key, create, 'witness-state', 'witness-v1');
}
export function coldAnchorStore(dir, key, create = false) {
  return decisionStore(dir, key, create, 'anchor-state', 'anchor-v1');
}
