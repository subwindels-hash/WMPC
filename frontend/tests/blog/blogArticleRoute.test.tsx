import { afterEach, describe, expect, it, vi } from 'vitest';
import ArticlePage, { generateMetadata } from '@/app/blog/[slug]/page';

vi.mock('next/navigation', () => ({
  notFound: () => { throw new Error('NEXT_NOT_FOUND'); },
}));

const params = Promise.resolve({ slug: 'a-post' });
afterEach(() => vi.unstubAllGlobals());

describe('article server route', () => {
  it('renders not found only for a genuinely missing article', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ status: 404, ok: false }));
    await expect(ArticlePage({ params })).rejects.toThrow('NEXT_NOT_FOUND');
    const metadata = await generateMetadata({ params });
    expect(metadata.title).toContain('Article not found');
  });

  it('propagates API failures rather than declaring published articles missing', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ status: 503, ok: false }));
    await expect(ArticlePage({ params })).rejects.toThrow('Blog article API failed with status 503');
    await expect(generateMetadata({ params })).rejects.toThrow('Blog article API failed with status 503');
  });

  it('propagates network errors and rejects malformed successful responses', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('API unreachable')));
    await expect(ArticlePage({ params })).rejects.toThrow('API unreachable');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ status: 200, ok: true, json: async () => ({}) }));
    await expect(ArticlePage({ params })).rejects.toThrow('invalid response');
  });
});
