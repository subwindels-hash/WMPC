import { describe, it, expect } from 'vitest';

describe('batch remaining module', () => {
  it('rollback script covers 624 tables', () => {
    const fs = require('fs');
    const rollback = fs.readFileSync('backend/scripts/rollback-batch-remaining-rls.sql', 'utf8');
    expect(rollback.split('ALTER TABLE').length - 1).toBe(624);
  });
});
