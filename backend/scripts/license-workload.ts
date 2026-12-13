/** Deterministic synthetic fixture schedule only. No endpoints, signing,
 * database writes, network traffic or observed measurements. */
import { createHash } from 'node:crypto';

export const targets = {
  licenses: 1_000_000,
  sellers: 1_000,
  replicas: 2,
  steady: { seconds: 1800, checks: 500, activations: 50 },
  burst: { seconds: 60, checks: 1000, activations: 100 },
} as const;
const unitsPerSeller = targets.licenses / targets.sellers;
const hotSellers = 10;
const reserved =
  (targets.steady.seconds * targets.steady.activations + targets.burst.seconds * targets.burst.activations) /
  targets.sellers;
const bound = unitsPerSeller - reserved;

// Slots are fixture ordinals, not real database IDs. The first 904 units of
// each seller are already paired; each of the last 96 can activate once.
export function schedule(second: number) {
  const { steady, burst, sellers, replicas } = targets;
  if (!Number.isInteger(second) || second < 0 || second >= steady.seconds + burst.seconds)
    throw RangeError('Outside rehearsal');
  const phase = second < steady.seconds ? 'steady' : 'burst';
  const rate = targets[phase];
  const prior = (op: 'checks' | 'activations') =>
    Math.min(second, steady.seconds) * steady[op] + Math.max(0, second - steady.seconds) * burst[op];
  const operations: {
    type: 'check' | 'activate' | 'report';
    offsetUs: number;
    seller: number;
    unit: number | null;
    replica: number;
  }[] = [];
  for (let i = 0; i < rate.checks; i++) {
    const index = prior('checks') + i;
    // Two hot checks followed by three from the wider catalog.
    const lane = index % 5;
    const hot = lane < 2;
    const ordinal = Math.floor(index / 5) * (hot ? 2 : 3) + (hot ? lane : lane - 2);
    const width = hot ? hotSellers : sellers - hotSellers;
    const seller = (hot ? 0 : hotSellers) + (ordinal % width);
    const unit = seller * unitsPerSeller + (Math.floor(ordinal / width) % bound);
    operations.push({
      type: 'check',
      offsetUs: Math.floor((i * 1e6) / rate.checks),
      seller,
      unit,
      replica: (i + second) % replicas,
    });
  }
  for (let i = 0; i < rate.activations; i++) {
    const index = prior('activations') + i;
    const seller = index % sellers;
    const unit = seller * unitsPerSeller + bound + Math.floor(index / sellers);
    operations.push({
      type: 'activate',
      offsetUs: Math.floor(((i + 0.25) * 1e6) / rate.activations),
      seller,
      unit,
      replica: (i + second) % replicas,
    });
  }
  operations.push({
    type: 'report',
    offsetUs: 500000,
    seller: second % sellers,
    unit: null,
    replica: second % replicas,
  });
  operations.sort((a, b) => a.offsetUs - b.offsetUs);
  return { phase, second, operations };
}

export function rehearse() {
  const hash = createHash('sha256');
  const counts = { check: 0, activate: 0, report: 0 };
  const seen = new Uint8Array(targets.licenses);
  for (let second = 0; second < targets.steady.seconds + targets.burst.seconds; second++) {
    const tick = schedule(second);
    hash.update(JSON.stringify(tick) + '\n');
    for (const { type, unit, seller } of tick.operations) {
      counts[type]++;
      if (unit === null) continue;
      if (!Number.isInteger(unit) || unit < 0 || unit >= seen.length || Math.floor(unit / unitsPerSeller) !== seller)
        throw Error('Fixture scope mismatch');
      if (type === 'activate' && seen[unit]) throw Error('Activation fixture reused');
      if (type === 'check' && seen[unit] === 2) throw Error('Activation fixture used for checks');
      seen[unit] = type === 'activate' ? 2 : 1;
    }
  }
  return { planned: counts, scheduleSha256: hash.digest('hex') };
}

if (require.main === module) {
  const args = process.argv.slice(2);
  const seconds = targets.steady.seconds + targets.burst.seconds;
  if (args.length > 1 || (args.length === 1 && (!/^(0|[1-9]\d*)$/.test(args[0]) || Number(args[0]) >= seconds))) {
    console.error(`Expected no argument or one second index (0–${seconds - 1})`);
    process.exitCode = 2;
  } else {
    console.log(
      JSON.stringify({ mode: 'OFFLINE_PLAN_ONLY', targets, ...(args.length ? schedule(Number(args[0])) : rehearse()) }),
    );
  }
}
