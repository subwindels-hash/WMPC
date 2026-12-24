import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { applySeo, withPageSeo } from '@/lib/pageSeo';
import seoPages from '@/lib/seoPages.json';

const base = {
  title: 'Built-in title', description: 'Built-in description', alternates: { canonical: '/about' },
  robots: { index: true, follow: true }, openGraph: { title: 'Built-in title', images: ['/a.png'] },
};

afterEach(() => vi.unstubAllGlobals());

describe('page SEO from the website builder', () => {
  it('keeps the built-in metadata when nothing is published', () => {
    expect(applySeo(base, null)).toBe(base);
    expect(applySeo(base, { title: '', description: '', image: '', noindex: false })).toEqual(base);
  });

  it('overrides only what the editor filled in, and keeps the canonical address', () => {
    const result = applySeo(base, { title: 'Our story', noindex: true });
    expect(result.title).toEqual({ absolute: 'Our story' });
    expect(result.description).toBe('Built-in description');
    expect(result.openGraph).toMatchObject({ title: 'Our story', images: ['/a.png'] });
    expect(result.alternates).toEqual({ canonical: '/about' });
    expect(result.robots).toEqual({ index: false, follow: false });
  });

  it('asks for the published page, and falls back when the API is away', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce({ ok: true, json: async () => ({ data: { layout: { page: { seo: { description: 'New' } } } } }) })
      .mockRejectedValueOnce(new Error('offline'));
    vi.stubGlobal('fetch', fetchMock);
    expect((await withPageSeo('/about', base)()).description).toBe('New');
    expect(fetchMock.mock.calls[0][0]).toContain('/storefront/homepage?page=%2Fabout');
    expect(await withPageSeo('/about', base)()).toBe(base);
  });

  it('offers SEO fields only for pages that really read them', () => {
    for (const page of seoPages) {
      const file = join(process.cwd(), 'src/app', page, 'page.tsx');
      expect(readFileSync(file, 'utf8'), page).toContain(`withPageSeo('${page}',`);
    }
  });
});
