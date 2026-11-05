import { describe, expect } from 'vitest';
import { describeDb, itDb, TEST_SUPER_CONTEXT, advanceFixtureSequence } from './dbGate.js';
import { withTenantContext } from '../src/config/database.js';

/**
 * Regression for the 12-file sequence-privilege harness defect. The fixture helper must
 * advance a SERIAL sequence on the owner connection, must never move it backwards, and must
 * refuse unsafe identifiers. It must not depend on the runtime role holding setval.
 */
async function lastValue(table: string): Promise<number> {
  return withTenantContext(TEST_SUPER_CONTEXT, async (tx) => {
    const rows = await (tx as unknown as { $queryRawUnsafe: (sql: string) => Promise<Array<{ v: bigint | number | null }>> })
      .$queryRawUnsafe(`SELECT last_value AS v FROM pg_sequences WHERE schemaname || '.' || sequencename = pg_get_serial_sequence('${table}','id')`);
    return Number(rows[0]?.v ?? 0);
  });
}

describeDb('fixture sequence advance (owner connection, monotonic)', () => {
  itDb('advances the sequence to at least the requested id, and only moves forward', async () => {
    const before = await lastValue('ai_models');
    await advanceFixtureSequence('ai_models', before + 5);
    const advanced = await lastValue('ai_models');
    expect(advanced).toBeGreaterThanOrEqual(before + 5);

    await advanceFixtureSequence('ai_models', 1);
    expect(await lastValue('ai_models')).toBeGreaterThanOrEqual(advanced);
  });

  itDb('refuses a table name that is not a plain identifier', async () => {
    await expect(advanceFixtureSequence("users'); DROP TABLE users; --", 1)).rejects.toThrow('unsafe table name');
  });
});
