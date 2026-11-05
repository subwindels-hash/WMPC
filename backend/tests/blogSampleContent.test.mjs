import { describe, expect, it } from 'vitest';
import { BLOG_ARTICLES, BLOG_CATEGORIES, SAMPLE_TAG } from '../prisma/blog-sample-content.mjs';
import { existsSync } from 'node:fs';
import { fileURLToPath, URL } from 'node:url';
import path from 'node:path';

describe('blog sample content', () => {
  it('provides 21 distinct, labeled articles for the public preview', () => {
    const articles = BLOG_ARTICLES.filter((article) => article.status === 'PUBLISHED' && !article.scheduled);
    expect(articles).toHaveLength(21);
    expect(new Set(articles.map((article) => article.slug)).size).toBe(21);
    for (const article of articles) {
      expect(article.tags).toContain(SAMPLE_TAG);
      expect(article.title).toBeTruthy();
      expect(article.body).toBeTruthy();
      expect(BLOG_CATEGORIES.map((name) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, ''))).toContain(article.categorySlug);
    }
    expect(articles.some((article) => article.slug === 'welcome-to-wmpc')).toBe(true);
    const vendorStory = articles.find((article) => article.slug === 'vendor-story-a-thoughtful-start');
    expect(vendorStory?.categorySlug).toBe('vendor-stories');
    expect(vendorStory?.body).toContain('fictional example');
  });

  it('provides a real, local cover image for every published sample', () => {
    const articles = BLOG_ARTICLES.filter((article) => article.status === 'PUBLISHED' && !article.scheduled);
    const publicDir = fileURLToPath(new URL('../../frontend/public/', import.meta.url));
    expect(new Set(articles.map((article) => article.cover)).size).toBe(articles.length);
    for (const article of articles) {
      expect(article.cover).toMatch(/^\/images\/blog\/[a-z0-9-]+\.jpg$/);
      expect(existsSync(path.join(publicDir, article.cover))).toBe(true);
    }
  });
});
