import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Guards for the documentation portal (STEP 212 / STEP 233 artifact).
 *
 * The portal is generated from the repository's committed markdown +
 * artifact metadata. The failure modes that matter are DRIFT:
 *   - a documentation file is added/removed and the portal is not rebuilt;
 *   - the portal HTML becomes unparseable (broken embed);
 *   - the frontend `/docs` pages and the seed script fall out of sync with
 *     the catalog.
 */
const root = path.resolve(__dirname, '..', '..');
const portalDir = path.join(root, 'docs', 'portal');
const backend = path.join(root, 'backend');
const frontend = path.join(root, 'frontend');

function loadCatalog() {
  const p = path.join(portalDir, 'index.json');
  expect(fs.existsSync(p), 'docs/portal/index.json').toBe(true);
  return JSON.parse(fs.readFileSync(p, 'utf8'));
}

describe('documentation portal (STEP 212/233, derived)', () => {
  it('is committed and self-contained (single-file HTML with embedded catalog)', () => {
    const htmlPath = path.join(portalDir, 'index.html');
    expect(fs.existsSync(htmlPath)).toBe(true);
    const html = fs.readFileSync(htmlPath, 'utf8');
    expect(html).toContain('window.WMPC_DOCS = {');
    expect(html).toContain('<aside>');
    // exactly one script block: the embedded catalog (no runtime deps)
    expect((html.match(/<script/g) ?? []).length).toBe(1);
    expect((html.match(/<\/script>/g) ?? []).length).toBe(1);
  });

  it('covers every root documentation file and reports honest stats', () => {
    const catalog = loadCatalog();
    const rootMds = fs.readdirSync(root).filter((f) => f.endsWith('.md'));
    const sources = new Set(catalog.sections.flatMap((s: any) => s.entries.map((e: any) => e.source)));
    for (const f of rootMds) {
      expect(sources.has(f), `root doc ${f} present in portal`).toBe(true);
    }
    expect(catalog.stats.files).toBe(catalog.sections.reduce((a: number, s: any) => a + s.entries.length, 0));
    expect(catalog.stats.files).toBeGreaterThanOrEqual(rootMds.length);
    expect(catalog.stats.artifacts).toBeGreaterThanOrEqual(10);
    expect(catalog.sourceHash).toMatch(/^[0-9a-f]{16}$/);
  });

  it('entries are complete (slug/title/source/excerpt/rendered html)', () => {
    const catalog = loadCatalog();
    const entries = catalog.sections.flatMap((s: any) => s.entries);
    const slugs = new Set<string>();
    for (const e of entries) {
      expect(e.slug).toMatch(/^[a-z0-9-]+$/);
      expect(e.title).toBeTruthy();
      expect(e.source).toBeTruthy();
      expect(e.excerpt.length).toBeGreaterThan(20);
      expect(e.html).toMatch(/^<h[1-6]/); // rendered from markdown
      expect(slugs.has(e.slug)).toBe(false);
      slugs.add(e.slug);
    }
    expect(entries.length).toBeGreaterThan(50);
  });

  it('the frontend catalog copy matches and the /docs pages exist', () => {
    const feCopy = path.join(frontend, 'src', 'lib', 'docs-catalog.json');
    expect(fs.existsSync(feCopy)).toBe(true);
    expect(fs.readFileSync(feCopy, 'utf8')).toBe(fs.readFileSync(path.join(portalDir, 'index.json'), 'utf8'));
    for (const f of [
      'src/app/docs/page.tsx',
      'src/app/docs/[slug]/page.tsx',
      'src/lib/docsTypes.ts',
    ]) {
      expect(fs.existsSync(path.join(frontend, f)), f).toBe(true);
    }
  });

  it('the DB seed script maps catalog entries into the 16-volume library', () => {
    const seed = fs.readFileSync(path.join(backend, 'scripts', 'seed-documentation-portal.ts'), 'utf8');
    expect(seed).toContain('volumeForEntry');
    expect(seed).toContain('SECTION_VOLUME');
    expect(seed).toContain('addDocPage');
  });

  it('is regenerable and in sync (--check)', () => {
    expect(() =>
      execFileSync('node', ['scripts/generate-docs-portal.mjs', '--check'], {
        cwd: backend,
        stdio: 'pipe',
      }),
    ).not.toThrow();
  });
});
