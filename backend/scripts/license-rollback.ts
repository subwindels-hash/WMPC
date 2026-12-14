import { z } from 'zod';

// Narrow staging cohort: personal base units with full or no reversal. These
// are opaque, run-local aliases, never license, payment or customer IDs.
const alias = z.string().regex(/^[a-f0-9]{32}$/);
const allocation = z.strictObject({
  unit: alias,
  payer: alias,
  currency: z.string().regex(/^[A-Z]{3}$/),
  chargedMinor: z.int().positive(),
  refundedMinor: z.int().nonnegative(),
  debitCount: z.literal(1),
  refundCount: z.union([z.literal(0), z.literal(1)]),
});
const ownership = z.strictObject({
  unit: alias,
  holder: alias,
  epoch: z.union([z.literal(1), z.literal(2)]),
});
const observed = allocation.extend({
  ...ownership.shape,
  currentHolders: z.literal(1),
  formerAccess: z.literal(false),
  useAllowed: z.boolean(),
});
const rows = <T extends z.ZodType>(schema: T) => z.array(schema).min(2).max(500);
const checkpoint = z.strictObject({ at: z.iso.datetime(), units: rows(observed) });
export const rollback = z.strictObject({
  profile: z.literal('personal-base-rollback-v1'),
  runSha256: z.string().regex(/^[0-9a-f]{64}$/),
  finance: rows(allocation),
  identity: rows(ownership),
  paused: checkpoint,
  restored: checkpoint,
  oldWriterFenced: z.literal(true),
  newChargesWhilePaused: z.literal(0),
  pendingSettlements: z.literal(0),
});

export function discrepancies(data: z.infer<typeof rollback>, start: string, end: string) {
  const issues: string[] = [];
  const { finance, identity, paused, restored } = data;
  if (
    !(
      Date.parse(start) <= Date.parse(paused.at) &&
      Date.parse(paused.at) < Date.parse(restored.at) &&
      Date.parse(restored.at) <= Date.parse(end)
    )
  )
    issues.push('checkpoint_order');
  const byUnit = <T extends { unit: string }>(values: T[]) => new Map(values.map((row) => [row.unit, row]));
  const owners = byUnit(identity),
    before = byUnit(paused.units),
    after = byUnit(restored.units);
  if (
    [finance, identity, paused.units, restored.units].some(
      (list) => list.length !== finance.length || new Set(list.map((r) => r.unit)).size !== finance.length,
    )
  )
    return [...issues, 'cohort'];
  if (!finance.some((r) => r.refundCount === 1) || !finance.some((r) => r.refundCount === 0))
    issues.push('coverage');
  const failures = new Set(issues);
  for (const payment of finance) {
    const owner = owners.get(payment.unit);
    if (payment.refundedMinor !== payment.chargedMinor * payment.refundCount) failures.add('reversal');
    if (!owner) {
      failures.add('cohort');
      continue;
    }
    if ((owner.epoch === 1) !== (owner.holder === payment.payer)) failures.add('ownership');
    for (const snapshot of [before, after]) {
      const row = snapshot.get(payment.unit);
      if (!row) {
        failures.add('cohort');
        continue;
      }
      if (
        row.payer !== payment.payer ||
        row.currency !== payment.currency ||
        row.chargedMinor !== payment.chargedMinor ||
        row.refundedMinor !== payment.refundedMinor ||
        row.refundCount !== payment.refundCount
      )
        failures.add('settlement');
      if (row.epoch !== owner.epoch || row.holder !== owner.holder) failures.add('ownership');
      if (row.useAllowed !== (payment.refundCount === 0)) failures.add('access');
    }
  }
  return [...failures];
}
