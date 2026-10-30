import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { describe, expect, it } from 'vitest';
import ts from 'typescript';
import { SITE_PAGES } from '../src/services/siteKnowledge.service.js';

/**
 * The assistant's site index is a generated snapshot of the website's own page
 * catalogue (`frontend/src/lib/siteCatalog.ts`, produced by
 * `npm run site-catalog:generate`). These tests fail when the two drift apart,
 * so a page published on the website can never be invisible to the assistant —
 * or answered from a page that no longer exists.
 */
const catalogueUrl = new URL('../../frontend/src/lib/siteCatalog.ts', import.meta.url);

function loadLiveCatalogue(): Array<Record<string, unknown>> {
  const code = ts.transpileModule(readFileSync(catalogueUrl, 'utf8'), {
    compilerOptions: { esModuleInterop: true, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const exports: Record<string, unknown> = {};
  vm.runInNewContext(code, { exports, require: (specifier: string) => { throw new Error(`Unexpected dependency ${specifier}`); } }, { filename: catalogueUrl.pathname });
  return exports.SITE_PAGES as Array<Record<string, unknown>>;
}

const live = loadLiveCatalogue();

describe('site catalogue snapshot', () => {
  it('contains every page the website publishes', () => {
    expect(live.length).toBeGreaterThan(100);
    expect(SITE_PAGES.map(page => page.href).sort()).toEqual(live.map(page => String(page.href)).sort());
  });

  it('matches the committed snapshot exactly (run `npm run site-catalog:generate`)', () => {
    expect(SITE_PAGES.map(page => page.href)).toEqual(live.map(page => String(page.href)));
    for (const page of live) {
      const mirrored = SITE_PAGES.find(candidate => candidate.href === String(page.href));
      expect(mirrored, String(page.href)).toBeDefined();
      expect(mirrored?.label).toBe(page.label);
      expect(mirrored?.group).toBe(page.group);
      expect(mirrored?.description).toBe(page.description);
    }
  });

  it('indexes the pages the assistant has to explain', () => {
    const hrefs = SITE_PAGES.map(page => page.href);
    expect(hrefs).toContain('/creator');
    expect(hrefs).toContain('/health');
    expect(hrefs).toContain('/health/benefits');
    expect(hrefs).toContain('/gift-cards');
    expect(hrefs).toContain('/categories');
  });

  it('gives every page the three things an answer needs', () => {
    for (const page of SITE_PAGES) {
      expect(page.href.startsWith('/')).toBe(true);
      expect(page.label.trim().length).toBeGreaterThan(2);
      expect(page.description.trim().length).toBeGreaterThan(10);
      expect(page.group.trim().length).toBeGreaterThan(2);
    }
  });

  it('keeps the flags the menus and the assistant rely on', () => {
    const creator = SITE_PAGES.find(page => page.href === '/creator');
    expect(creator?.group).toBe('Sell & Grow');
    expect(creator?.menu).toBe(true);
    expect(SITE_PAGES.some(page => page.authOnly)).toBe(true);
  });
});
