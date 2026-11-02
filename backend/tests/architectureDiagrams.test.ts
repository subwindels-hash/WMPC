import { readPrismaSchema } from './helpers/prismaSchema.js';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Guards for the generated architecture diagrams (STEP 203/205/225 artifacts).
 *
 * The diagrams are machine-derived from prisma/schema.prisma (ER + bounded
 * contexts), docker-compose.yml + package.json + src/config/env.ts (C4), and
 * the payment/entitlement services (checkout sequence). The failure mode that
 * matters is DRIFT: a model or relation is added, the diagrams are not
 * regenerated, and the architecture documentation silently diverges from the
 * schema. These tests make that drift a hard test failure.
 */
const root = path.resolve(__dirname, '..');
const dir = path.join(root, 'docs', 'diagrams');

describe('platform architecture diagrams (derived)', () => {
  const files = ['er.puml', 'er.mmd', 'domain-map.puml', 'context.puml', 'sequence-checkout.puml'];

  it('commits all five diagram artifacts', () => {
    for (const f of files) {
      const p = path.join(dir, f);
      expect(fs.existsSync(p), `${f} missing`).toBe(true);
      expect(fs.readFileSync(p, 'utf8').length, `${f} empty`).toBeGreaterThan(200);
    }
  });

  it('is regenerable and in sync with the Prisma schema (--check)', () => {
    // --check exits non-zero when any committed file differs from a fresh render.
    expect(() =>
      execFileSync('node', ['scripts/generate-diagrams.mjs', '--check'], {
        cwd: root,
        stdio: 'pipe',
      }),
    ).not.toThrow();
  });

  it('er.puml covers every model in the schema', () => {
    const schema = readPrismaSchema();
    const models = [...schema.matchAll(/^model\s+(\w+)\s*\{/gm)].map((m) => m[1]);
    const er = fs.readFileSync(path.join(dir, 'er.puml'), 'utf8');
    expect(models.length).toBeGreaterThan(600);
    for (const m of models) {
      expect(er, `er.puml missing model ${m}`).toContain(`as ${m} {`);
    }
  });

  it('er.puml and er.mmd agree on the relation count', () => {
    const puml = fs.readFileSync(path.join(dir, 'er.puml'), 'utf8');
    const mmd = fs.readFileSync(path.join(dir, 'er.mmd'), 'utf8');
    const pumlRels = (puml.match(/^\w+ \|\|--/gm) ?? []).length;
    const mmdRels = (mmd.match(/^ {4}\w+ \|\|--/gm) ?? []).length;
    expect(pumlRels).toBeGreaterThan(400);
    expect(mmdRels).toBe(pumlRels);
  });
});
