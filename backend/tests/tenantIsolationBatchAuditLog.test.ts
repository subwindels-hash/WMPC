import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

// Repaired 2026-08-12: STAMPS_BATCH.md lives at the REPO ROOT — the
// original read it from the backend cwd and could never pass.

const repoRoot = path.resolve(__dirname, '../..');

describe('batch auditLog stamps', () => {
  it('STAMPS_BATCH.md updated with auditLog migration count', () => {
    const doc = fs.readFileSync(path.join(repoRoot, 'STAMPS_BATCH.md'), 'utf8');
    expect(doc).toContain('AuditLog migration');
  });
});
