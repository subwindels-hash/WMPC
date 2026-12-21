import { measure, compare } from '../scripts/license-review/drift.mjs';
import { expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { inventory, reconcileScope, waves } from '../scripts/license-review/owners.mjs';
const ticket = readFileSync(
  new URL('../../docs/ops/owner-tickets/FF-2026-12-13-licensing.md', import.meta.url),
  'utf8',
);
const packet = inventory();
const operations = packet.operations.map((row) => row.operation);
it('reconciles the ticket without granting release or converting six waves into release gates', () => {
  expect(packet).toMatchObject({ productionAuthorized: false, decision: 'BLOCKED' });
  expect(packet.decisions.map((d) => d.id)).toEqual([...'ABCDEFGHIJKLMN']);
  expect(packet.decisions.every((d) => d.status === 'PENDING')).toBe(true);
  expect(reconcileScope(waves, operations, ticket)).toEqual({
    prismaModels: 10,
    backendServices: 9,
    openApiPaths: 21,
    openApiOperations: 29,
    frontendPages: 1,
  });
  expect(packet.operations.filter((row) => row.attributedWave === 'B')).toEqual([
    { operation: 'POST /api/v1/licensing/admin/licenses/{id}/payments', attributedWave: 'B' },
  ]);
  // 188–197 were the ticket's E/F/G groups; 198–202 are the five
  // post-freeze migrations, and 203–206 four more (secure payout account
  // changes, refresh-token families, runtime-role ledger revoke, store
  // builder design/scheduling) — all fall to the unattributed G bucket.
  expect(packet.migrations.filter((m) => m.ordinal >= 188).map((m) => m.group)).toEqual([...'EDEFFFGGGGGGGGGGGGG']);
});
it('rejects double counting, missing operations, dropped migrations and changed ticket counts', () => {
  const copy = structuredClone(waves);
  copy[1].operations[0] = copy[0].operations[0];
  expect(() => reconcileScope(copy, operations, ticket)).toThrow();
  expect(() =>
    reconcileScope(
      waves,
      operations.filter((op) => op !== waves[0].operations[0]),
      ticket,
    ),
  ).toThrow();
  const missing = structuredClone(waves);
  missing[0].migrations.pop();
  expect(() => reconcileScope(missing, operations, ticket)).toThrow();
  expect(() => reconcileScope(waves, operations, ticket.replace('| 7 | 8 |', '| 7 | 9 |'))).toThrow();
});

it('identifies equal-count operation substitutions and dependency changes independently', () => {
  const baseline = measure(packet);
  const copy = structuredClone(packet);
  copy.operations[0].operation = copy.operations[0].operation.replace('GET ', 'POST ');
  expect(compare(measure(copy), baseline)).toEqual(['scope']);
  copy.dependencies[0].imports[0] = 'new-import';
  expect(compare(measure(copy), baseline)).toEqual(['scope', 'dependencies']);
  expect(compare(baseline, { ...baseline, unexpected: '' })).toEqual(['reference']);
  expect(compare(baseline, baseline)).toEqual([]);
});
