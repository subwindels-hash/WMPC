import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  ALL_HELP_ARTICLES, HELP_CATEGORIES, categoryForArticle, findHelpArticle,
  popularHelpArticles, searchHelpArticles,
} from '@/lib/helpCenter';

const root = path.resolve(__dirname, '../..');

describe('public help content', () => {
  it('has seven categories, unique safe slugs and substantive articles', () => {
    expect(HELP_CATEGORIES).toHaveLength(7);
    expect(ALL_HELP_ARTICLES).toHaveLength(35);
    expect(new Set(ALL_HELP_ARTICLES.map((a) => a.slug)).size).toBe(35);
    for (const article of ALL_HELP_ARTICLES) {
      expect(article.slug).toMatch(/^[a-z0-9-]+$/);
      expect(article.title.length).toBeGreaterThan(10);
      expect(article.blocks.length).toBeGreaterThan(1);
      expect(article.links.length).toBeGreaterThan(0);
      expect(findHelpArticle(article.slug)).toBe(article);
      expect(categoryForArticle(article.slug)?.articles).toContain(article);
    }
    expect(findHelpArticle('session-tracker')).toBeUndefined();
    expect(findHelpArticle('constructor')).toBeUndefined();
  });

  it('uses real route pages, not merely catalog entries or empty folders', () => {
    for (const article of ALL_HELP_ARTICLES) {
      for (const link of article.links) {
        expect(link.href).toMatch(/^\/(?!\/)/);
        const page = path.join(root, 'src/app', link.href, 'page.tsx');
        expect(fs.existsSync(page), `${article.slug}: ${link.href} must have a page`).toBe(true);
      }
    }
  });

  it('searches article bodies and keywords, ranks titles and narrows multi-word queries', () => {
    expect(searchHelpArticles('refund')[0].slug).toBe('refunds-disputes-and-payment-support');
    expect(searchHelpArticles('PASSWORD')[0].slug).toBe('password-recovery-and-account-security');
    expect(searchHelpArticles('wallet').some((a) => a.slug === 'understanding-your-balance-and-transactions')).toBe(true);
    expect(searchHelpArticles('order track').length).toBeLessThan(searchHelpArticles('order').length);
    expect(searchHelpArticles('  password  ')).toEqual(searchHelpArticles('password'));
    expect(searchHelpArticles('')).toEqual([]);
    expect(searchHelpArticles('  ')).toEqual([]);
    expect(searchHelpArticles('zzzznotanarticle')).toEqual([]);
    expect(searchHelpArticles('SESSION_TRACKER')).toEqual([]);
    expect(popularHelpArticles().length).toBeGreaterThan(0);
  });

  it('does not import, link or embed engineering artifacts', () => {
    const text = JSON.stringify(HELP_CATEGORIES);
    for (const marker of ['SESSION_TRACKER', 'threat-model', 'wmpc-sbom', 'docs/portal', '/api/v1/', '.github/', 'DATABASE_URL']) {
      expect(text).not.toContain(marker);
    }
  });
});
