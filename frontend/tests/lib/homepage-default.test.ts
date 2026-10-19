import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (file: string) => fs.readFileSync(path.resolve('..', file), 'utf8');

describe('Classic Storefront default activation', () => {
  it('seeds Classic Storefront, not B2B or Premium, as the active default', () => {
    const seed = read('backend/prisma/seed.ts');
    expect(seed).toMatch(/name: 'Classic Storefront',\s*template: 'CLASSIC',\s*is_default: true,\s*is_active: true/);
    expect(seed).not.toMatch(/name: 'WMPC Global B2B Marketplace',\s+template: 'B2B',\s+is_(?:default|active): true/);
    expect(seed).not.toMatch(/name: 'WMPC Premium Marketplace',\s+template: 'MARKETPLACE',\s+is_(?:default|active): true/);
    expect(seed).toContain('// Keep the default/active flags stable on re-seed');
  });

  it('uses the Classic offline fallback and admin-controlled renderer', () => {
    const renderer = read('frontend/src/components/homepage-renderer/HomepageRenderer.tsx');
    expect(renderer).toContain("const FALLBACK_TEMPLATE: HomepageTemplate = 'CLASSIC'");
    expect(renderer).toContain(".get('/storefront/homepage')");
    expect(renderer).toContain('<ClassicHomepage homepage={homepage} />');
  });

  it('uses the global (non-B2B) chrome when the homepage API is unavailable', () => {
    const chrome = read('frontend/src/components/layout/SiteChrome.tsx');
    expect(chrome).toContain('const [active, setActive] = useState(false)');
    expect(chrome).toContain("res.data?.data?.template || 'CLASSIC') === 'B2B'");
  });
});
