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
 *   - the internal seed falls out of sync with the catalog;
 *   - generated engineering records accidentally reappear on the public site.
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

  it('publishes nothing to the website — no catalog, no routes, no bundle', () => {
    // The portal used to also write frontend/src/lib/docs-catalog.json, which
    // put every internal build record on the public marketplace. The public
    // surface is gone; the internal portal stays complete (see the test above).
    const feCopy = path.join(frontend, 'src', 'lib', 'docs-catalog.json');
    expect(fs.existsSync(feCopy), 'website must not ship a generated doc catalog').toBe(false);
    for (const p of [
      'src/app/docs/page.tsx',
      'src/app/docs/[slug]/page.tsx',
      'src/app/documentation/page.tsx',
      'src/lib/docsTypes.ts',
    ]) {
      expect(fs.existsSync(path.join(frontend, p)), `${p} must not exist on the public site`).toBe(false);
    }

    // The generator must not grow a website artifact back. It may still
    // *mention* the retired path in prose; what matters is that it cannot
    // declare or write one.
    const generator = fs.readFileSync(path.join(backend, 'scripts/generate-docs-portal.mjs'), 'utf8');
    expect(generator).not.toMatch(/const\s+FRONTEND_JSON\s*=/);
    expect(generator).not.toMatch(/writeFileSync\(\s*FRONTEND_JSON/);

    // Retired URLs redirect to the Help Center rather than serving content.
    const nextConfig = fs.readFileSync(path.join(frontend, 'next.config.mjs'), 'utf8');
    expect(nextConfig).toContain("'/docs'");
    expect(nextConfig).toContain("'/documentation'");
    expect(nextConfig).toContain("destination: '/help'");
  });

  it('serves the public Help Center from hand-authored content only', () => {
    const helpPath = path.join(frontend, 'src', 'lib', 'helpCenter.ts');
    expect(fs.existsSync(helpPath), 'help content source').toBe(true);
    for (const p of ['src/app/help/page.tsx', 'src/app/help/[slug]/page.tsx', 'src/components/help/HelpCenter.tsx']) {
      expect(fs.existsSync(path.join(frontend, p)), p).toBe(true);
    }

    // Skip the file header comment — it legitimately explains that internal
    // docs live elsewhere. Only the published data is checked.
    const helpRaw = fs.readFileSync(helpPath, 'utf8');
    const help = helpRaw.slice(helpRaw.indexOf('export type HelpBlock'));
    // No internal engineering document may be referenced by the public help.
    for (const marker of [
      'SESSION_TRACKER',
      'COMPLETED_MODULES',
      'GAP_ANALYSIS',
      'PRODUCTION_READINESS',
      'ARCH_DECISION_LOG',
      'threat-model',
      'wmpc-sbom',
      'docs/portal',
      'specification',
      'runbook',
      '/docs',
    ]) {
      expect(help.includes(marker), `help content must not reference ${marker}`).toBe(false);
    }

    // Navigation no longer advertises build documentation.
    const catalog = fs.readFileSync(path.join(frontend, 'src/lib/siteCatalog.ts'), 'utf8');
    expect(catalog).not.toContain("'/docs'");
    expect(catalog).not.toContain("'/documentation'");
    const footer = fs.readFileSync(path.join(frontend, 'src/lib/siteFooter.ts'), 'utf8');
    expect(footer).not.toContain("'/docs'");
    expect(footer).not.toContain("'/documentation'");
  });

  it('restricts the internal documentation library API to administrators', () => {
    // Seeded from this same portal, so it carries the same internal records.
    // Authentication alone would expose them to any signed-in shopper.
    const routes = fs.readFileSync(path.join(backend, 'src/routes/documentationArchitecture.routes.ts'), 'utf8');
    expect(routes).toContain('authenticate');
    expect(routes).toContain('requireRoles');
    expect(routes).toMatch(/requireRoles\(\s*'ADMIN'/);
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
