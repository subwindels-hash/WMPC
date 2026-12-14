import { createConnection } from 'node:net';
// Independent process memory only: no journal path, coordinator key or database access.
const order = ['elected', 'successor', 'intent', 'confirmed'];
export function reference() {
  const used = new Set();
  let generation = 0,
    tag = null,
    pending = null;
  return ({ op, parent, next, state }) => {
    if (op === 'read') return { generation, tag, pending };
    if (
      generation >= order.length ||
      parent !== tag ||
      state !== order[generation] ||
      typeof next !== 'string' ||
      !/^[a-f0-9]{64}$/.test(next) ||
      used.has(next)
    )
      return false;
    if (op === 'prepare' && pending === null) {
      pending = next;
      return true;
    }
    if (op !== 'confirm' || pending !== next) return false;
    used.add(next);
    generation++;
    tag = next;
    pending = null;
    return true;
  };
}
export function match(head, ref) {
  if (!ref) return 'offline';
  if (!Number.isInteger(ref.generation) || ref.generation < 0 || ref.generation > order.length)
    return 'mismatch';
  if (ref.pending !== null)
    return ref.pending === head.tag && order[ref.generation] === head.state ? 'pending' : 'mismatch';
  return ref.tag === head.tag && order[ref.generation - 1] === head.state ? 'matched' : 'mismatch';
}
// A pending anchor can only be completed by explicit live verification.
// A pending witness cannot roll an already confirmed anchor backward.
export function compareAnchor(head, witness, anchor) {
  const local = match(head, witness);
  if (local !== 'pending' && local !== 'matched') return local;
  if (!anchor) return 'anchor-offline';
  const external = match(head, anchor);
  if (local === 'matched' && external === 'matched') return 'matched';
  if (external === 'pending') {
    if (local === 'matched') return 'anchor-pending';
    if (witness.tag === anchor.tag) return 'pending';
  }
  return 'obsolete';
}
export async function consult(dir, message, independent = false) {
  const client = createConnection(`${dir}/${independent ? 'anchor' : 'witness'}.sock`);
  client.setTimeout(3000, () => client.destroy(Error('Witness timeout')));
  client.end(JSON.stringify(message));
  try {
    let text = '';
    for await (const chunk of client) text += chunk;
    return JSON.parse(text);
  } catch {
    return null;
  }
}
