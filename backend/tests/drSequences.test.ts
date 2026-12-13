import { expect, it, vi } from 'vitest';
const sequences = () => import('../scripts/pg-evidence/dr-sequences.mjs');

it('preserves higher reservations, explicit ids, empty tables and exact bigint values', async () => {
  const { nextFloor } = await sequences();
  expect(nextFloor('999', '1', '7', '1000')).toBe(999n);
  expect(nextFloor('1', '999', null, '1000')).toBe(999n);
  expect(nextFloor('1', '1', '9007199254740993', '9223372036854775807')).toBe(9007199254740994n);
  expect(() => nextFloor('1', '1', '100', '100')).toThrow('exhausted');
});
it('refuses to apply sequence changes to any non-drill target', async () => {
  const { restoreDrillSequences } = await sequences();
  const query = vi.fn().mockResolvedValue({ rows: [{ name: 'other' }] });
  await expect(restoreDrillSequences({ query }, [], {})).rejects.toThrow('isolated');
  expect(query).toHaveBeenCalledOnce();
});

it('checks the entire plan for exhaustion before any nontransactional change', async () => {
  const { restoreDrillSequences } = await sequences();
  const entries = ['a', 'b'].map((seq) => ({ seq, relation: seq, col: 'id', supported: true, ceiling: '99' }));
  const query = vi.fn(async (sql: string) => {
    if (sql.includes('current_database')) return { rows: [{ name: 'wmpc_drill' }] };
    if (sql.includes('pg_sequence')) return { rows: entries };
    if (sql.includes('last_value')) return { rows: [{ value: '1', is_called: false }] };
    if (sql.includes('max(')) return { rows: [{ highest: sql.endsWith(' b') ? '99' : '3' }] };
    throw Error('Unexpected write');
  });
  const next = new Map(entries.map(({ seq }) => [seq, 1n]));
  await expect(restoreDrillSequences({ query }, ['a', 'b'], { entries, next })).rejects.toThrow('exhausted');
  expect(query.mock.calls.some(([sql]) => sql.includes('setval'))).toBe(false);
});
