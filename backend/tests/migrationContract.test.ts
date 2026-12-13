import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  compareCatalog,
  compareHistory,
  contract,
  verifyContract,
  type Contract,
} from '../scripts/migration-contract.js';

const root = resolve(__dirname, '..');
const saved: Contract = JSON.parse(readFileSync(resolve(root, 'prisma/migration-contract.json'), 'utf8'));
const migration = { name: 'future', sha256: 'a'.repeat(64) };

describe('immutable history and current projection', () => {
  it('matches every SQL file including directories with the same timestamp', () => {
    const current = contract(root, 'schema', 'projection');
    expect(current.migrations).toEqual(saved.migrations);
    expect(current.migrations.length).toBeGreaterThanOrEqual(193);
    expect(current.migrations.filter((m) => m.name.startsWith('20261213235959_')).length).toBeGreaterThan(1);
  });
  it('rejects an edit, removal, insertion or reordering even in append mode', () => {
    for (const change of ['edit', 'remove', 'insert', 'reorder']) {
      const next = structuredClone(saved);
      if (change === 'edit') next.migrations[1].sha256 = '0'.repeat(64);
      if (change === 'remove') next.migrations.splice(1, 1);
      if (change === 'insert') next.migrations.splice(1, 0, migration);
      if (change === 'reorder') next.migrations.reverse();
      next.migrations.push(migration);
      for (const append of [true, false])
        expect(() => verifyContract(saved, next, append)).toThrow('Historical migration');
    }
  });
  it('never refreshes a projection without a new migration', () => {
    for (const key of ['schema', 'projection', 'providerLock'] as const) {
      const next = { ...saved, [key]: 'changed' };
      expect(() => verifyContract(saved, next)).toThrow();
      expect(() => verifyContract(saved, next, true)).toThrow();
    }
    const next = { ...saved, migrations: [...saved.migrations, migration] };
    expect(() => verifyContract(saved, next)).toThrow('unrecorded');
    expect(() => verifyContract(saved, next, true)).not.toThrow();
  });
  it('requires a one-to-one checksum match regardless of database row order', () => {
    const pair = saved.migrations.slice(0, 2);
    expect(() => compareHistory(pair, [pair[1], pair[0]])).not.toThrow();
    for (const invalid of [
      [pair[0]],
      [pair[0], pair[0]],
      [...pair, migration],
      [pair[0], { ...pair[1], sha256: 'bad' }],
    ]) {
      expect(() => compareHistory(pair, invalid)).toThrow('history mismatch');
    }
  });
  it('rejects catalog drift even if the migration history was recorded', () => {
    const expected = { name: 'example.amount', type: 'numeric(12,2)', required: true };
    expect(() => compareCatalog([expected], [{ ...expected }])).not.toThrow();
    for (const invalid of [
      [],
      [expected, expected],
      [expected, { ...expected, name: 'example.extra' }],
      [{ ...expected, type: 'numeric(9,2)' }],
      [{ ...expected, required: false }],
    ]) {
      expect(() => compareCatalog([expected], invalid)).toThrow();
    }
  });
});
