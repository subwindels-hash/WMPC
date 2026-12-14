// Each child sees only its own disposable application endpoint. Only the configured
// coordinator or launcher can resume PostgreSQL. Never replace an existing election result.
import { writeFileSync } from 'node:fs';
import { checkpoint, guard } from './license-enterprise-restore.mjs';
const dir = process.env.HOME;
if (!process.send || process.env.NODE_ENV !== 'test') process.exit(1);
process.on('disconnect', () => process.exit());
process.once('message', async ({ slot, url, tenants, pin }) => {
  guard(dir, url);
  if (![0, 1].includes(slot)) process.exit(1);
  const current = await checkpoint(url, tenants, false, () => {}, true);
  if (current.pin !== pin) process.exit(1);
  let epoch = 0;
  process.on('message', (round) => {
    if (round !== 1 && round !== 2) process.exit(1);
    const claim = { slot, epoch: round };
    try {
      writeFileSync(`${dir}/owner-${round}`, JSON.stringify(claim), { flag: 'wx', mode: 0o600, flush: true });
      epoch = round;
    } catch (e) {
      if (e.code !== 'EEXIST') throw e;
    }
    process.send({ slot, epoch });
  });
  process.send('verified');
});
