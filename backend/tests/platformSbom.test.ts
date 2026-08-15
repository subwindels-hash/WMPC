import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Guards for the generated SBOM (STEP 209 / STEP 231 artifact).
 *
 * The SBOM is derived from the three package-lock.json files. The failure
 * mode that matters is DRIFT: a dependency is added/updated, the SBOM is not
 * regenerated, and the published bill of materials silently no longer matches
 * the deployed dependency graph.
 */
const root = path.resolve(__dirname, '..');
const bomPath = path.join(root, 'docs', 'sbom', 'wmpc-sbom.json');

describe('platform SBOM (CycloneDX, derived)', () => {
  it('is committed and valid CycloneDX 1.5', () => {
    expect(fs.existsSync(bomPath)).toBe(true);
    const bom = JSON.parse(fs.readFileSync(bomPath, 'utf8'));
    expect(bom.bomFormat).toBe('CycloneDX');
    expect(bom.specVersion).toBe('1.5');
    expect(Array.isArray(bom.components)).toBe(true);
    expect(bom.components.length).toBeGreaterThan(1000);
  });

  it('every component carries a name, version and npm purl', () => {
    const bom = JSON.parse(fs.readFileSync(bomPath, 'utf8'));
    for (const c of bom.components) {
      expect(c.name, 'name').toBeTruthy();
      expect(c.version, `${c.name} version`).toBeTruthy();
      expect(c.purl, `${c.name} purl`).toMatch(/^pkg:npm\//);
    }
  });

  it('is regenerable and in sync with the lockfiles (--check)', () => {
    expect(() =>
      execFileSync('node', ['scripts/generate-sbom.mjs', '--check'], {
        cwd: root,
        stdio: 'pipe',
      }),
    ).not.toThrow();
  });
});
