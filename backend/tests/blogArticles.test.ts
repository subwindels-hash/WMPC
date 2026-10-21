import { describe, it, expect } from 'vitest';
import {
  decorateFullPost,
  decoratePost,
  isPubliclyVisible,
  mapPostUpdate,
  normalizeSlug,
  readingMinutes,
  resolvePublication,
  safeCoverImageUrl,
  statusFilter,
  stripMarkdown,
  visibilityFilter,
} from '../src/services/blog.service.js';

// ============================================================
// Blog / Journal articles — publication workflow contract.
//
// These are the rules that keep drafts and scheduled articles private. They
// are pure functions so the visibility contract is testable without a
// database; the same predicates are used by every public query in the
// service (list, detail, related, category counts, sitemap).
// ============================================================

const NOW = new Date('2026-10-21T12:00:00.000Z');
const PAST = new Date('2026-10-01T09:00:00.000Z');
const FUTURE = new Date('2026-11-01T09:00:00.000Z');

describe('blog articles: public visibility', () => {
  it('never exposes drafts, archived or unknown statuses', () => {
    expect(isPubliclyVisible({ status: 'DRAFT', published_at: PAST }, NOW)).toBe(false);
    expect(isPubliclyVisible({ status: 'ARCHIVED', published_at: PAST }, NOW)).toBe(false);
    expect(isPubliclyVisible({ status: 'REVIEW', published_at: PAST }, NOW)).toBe(false);
  });

  it('publishes immediately when no timestamp is stored (legacy rows)', () => {
    expect(isPubliclyVisible({ status: 'PUBLISHED', published_at: null }, NOW)).toBe(true);
  });

  it('publishes past-dated articles and hides future-dated (scheduled) ones', () => {
    expect(isPubliclyVisible({ status: 'PUBLISHED', published_at: PAST }, NOW)).toBe(true);
    expect(isPubliclyVisible({ status: 'PUBLISHED', published_at: '2026-10-01T09:00:00.000Z' }, NOW)).toBe(true);
    expect(isPubliclyVisible({ status: 'PUBLISHED', published_at: FUTURE }, NOW)).toBe(false);
  });

  it('treats the exact publication instant as public', () => {
    expect(isPubliclyVisible({ status: 'PUBLISHED', published_at: NOW }, NOW)).toBe(true);
    expect(isPubliclyVisible({ status: 'PUBLISHED', published_at: new Date(NOW.getTime() + 1) }, NOW)).toBe(false);
  });

  it('builds a filter that requires PUBLISHED and a reached timestamp', () => {
    expect(visibilityFilter(NOW)).toEqual({
      status: 'PUBLISHED',
      OR: [{ published_at: null }, { published_at: { lte: NOW } }],
    });
  });

  it('derives the admin SCHEDULED filter without storing a new enum value', () => {
    expect(statusFilter('SCHEDULED', NOW)).toEqual({ status: 'PUBLISHED', published_at: { gt: NOW } });
    expect(statusFilter('DRAFT', NOW)).toEqual({ status: 'DRAFT' });
    expect(statusFilter('PUBLISHED', NOW)).toEqual(visibilityFilter(NOW));
    expect(statusFilter(undefined, NOW)).toEqual({});
  });
});

describe('blog articles: publication state', () => {
  it('keeps new articles as drafts unless publishing is requested', () => {
    expect(resolvePublication(null, { status: 'DRAFT' }, NOW)).toEqual({ status: 'DRAFT', published_at: null });
    expect(resolvePublication(null, {}, NOW)).toEqual({ status: 'DRAFT', published_at: null });
  });

  it('stamps now when an article is published without a date', () => {
    expect(resolvePublication(null, { status: 'PUBLISHED' }, NOW)).toEqual({ status: 'PUBLISHED', published_at: NOW });
  });

  it('supports scheduling by publishing with a future date', () => {
    expect(resolvePublication({ status: 'DRAFT', published_at: null }, { status: 'PUBLISHED', publishedAt: FUTURE.toISOString() }, NOW))
      .toEqual({ status: 'PUBLISHED', published_at: FUTURE });
  });

  it('keeps the original publication date on later edits', () => {
    expect(resolvePublication({ status: 'PUBLISHED', published_at: PAST }, { status: 'PUBLISHED' }, NOW))
      .toEqual({ status: 'PUBLISHED', published_at: PAST });
    expect(resolvePublication({ status: 'PUBLISHED', published_at: PAST }, {}, NOW))
      .toEqual({ status: 'PUBLISHED', published_at: PAST });
  });

  it('keeps publication history when an article is unpublished', () => {
    expect(resolvePublication({ status: 'PUBLISHED', published_at: PAST }, { status: 'DRAFT' }, NOW))
      .toEqual({ status: 'DRAFT', published_at: PAST });
  });

  it('allows an editor to move a publication date', () => {
    expect(resolvePublication({ status: 'PUBLISHED', published_at: PAST }, { status: 'PUBLISHED', publishedAt: FUTURE }, NOW))
      .toEqual({ status: 'PUBLISHED', published_at: FUTURE });
  });

  it('rejects an invalid date instead of storing an Invalid Date', () => {
    expect(() => resolvePublication(null, { status: 'PUBLISHED', publishedAt: 'not-a-date' }, NOW)).toThrow(/not a valid date/i);
  });
});

describe('blog articles: reading time', () => {
  it('counts a short article as one minute', () => {
    expect(readingMinutes('A short note.')).toBe(1);
    expect(readingMinutes('')).toBe(1);
  });

  it('estimates at 200 words per minute', () => {
    expect(readingMinutes(Array.from({ length: 400 }, () => 'word').join(' '))).toBe(2);
    expect(readingMinutes(Array.from({ length: 201 }, () => 'word').join(' '))).toBe(2);
    expect(readingMinutes(Array.from({ length: 600 }, () => 'word').join(' '))).toBe(3);
  });

  it('does not count markdown syntax, image alt text or link targets', () => {
    // 1 heading word + 2 link words + 198 body words = 201 → 2 minutes.
    // Image alt text and the URL itself must not inflate the estimate.
    const markdown = `# Heading\n\n![alt text](/images/cover.png)\n\n[Read this](/some/very/long/link) ${Array.from({ length: 198 }, () => 'word').join(' ')}`;
    expect(readingMinutes(markdown)).toBe(2);
  });
});

describe('blog articles: markdown stripping', () => {
  it('keeps link text but removes syntax', () => {
    expect(stripMarkdown('Read [the guide](/blog/guide) now')).toBe('Read the guide now');
  });
  it('removes fenced code, images and emphasis markers', () => {
    expect(stripMarkdown('Hello **world**\n\n```js\nconst x = 1;\n```\n![img](/a.png)')).toContain('Hello world');
  });
});

describe('blog articles: slug contract', () => {
  it('normalizes human-entered slugs', () => {
    expect(normalizeSlug('How to Sell on WMPC!')).toBe('how-to-sell-on-wmpc');
    expect(normalizeSlug('  Top  5  Markets  ')).toBe('top-5-markets');
  });
  it('rejects input with no usable characters', () => {
    expect(() => normalizeSlug('!!!')).toThrow(/at least one letter or number/i);
  });
});

describe('blog articles: cover image safety', () => {
  it('accepts uploaded paths and http(s) URLs', () => {
    expect(safeCoverImageUrl('/uploads/cover.png')).toBe('/uploads/cover.png');
    expect(safeCoverImageUrl('https://cdn.example.com/a.jpg')).toBe('https://cdn.example.com/a.jpg');
    expect(safeCoverImageUrl('http://localhost:5000/uploads/a.jpg')).toBe('http://localhost:5000/uploads/a.jpg');
  });
  it('normalizes empty values to null', () => {
    expect(safeCoverImageUrl('')).toBeNull();
    expect(safeCoverImageUrl(null)).toBeNull();
    expect(safeCoverImageUrl(undefined)).toBeNull();
  });
  it('rejects script and data URLs', () => {
    expect(() => safeCoverImageUrl('javascript:alert(1)')).toThrow(/http\(s\) URL/i);
    expect(() => safeCoverImageUrl('data:image/svg+xml;base64,PHN2Zz4=')).toThrow(/http\(s\) URL/i);
    expect(() => safeCoverImageUrl('ftp://example.com/a.png')).toThrow(/http\(s\) URL/i);
  });
});

describe('blog articles: update whitelist', () => {
  it('maps the new editor fields and drops everything else', () => {
    const patch = mapPostUpdate({
      slug: 'custom-slug',
      authorId: 7,
      publishedAt: '2026-11-01T09:00:00.000Z',
      status: 'PUBLISHED',
      title: 'Title',
      tenant_id: 999,
      views: 10_000,
      unknown: 'no',
    });
    expect(patch).toEqual({
      slug: 'custom-slug',
      author_id: 7,
      published_at: '2026-11-01T09:00:00.000Z',
      status: 'PUBLISHED',
      title: 'Title',
    });
  });
  it('skips undefined values', () => {
    expect(mapPostUpdate({ title: 'A', excerpt: undefined })).toEqual({ title: 'A' });
  });
});

describe('blog articles: response decoration', () => {
  const base = {
    id: 1,
    title: 'Guide',
    slug: 'guide',
    body: 'word '.repeat(400),
    status: 'PUBLISHED',
    published_at: PAST,
    created_at: new Date('2026-09-01T00:00:00.000Z'),
    author: { id: 1, first_name: 'Super', last_name: 'Admin', avatar_url: null },
    category: { id: 2, name: 'Buying Guides', slug: 'buying-guides' },
  };

  it('adds publication date, reading time and a display author name', () => {
    const post = decorateFullPost(base, NOW) as Record<string, any>;
    expect(post.publication_date).toEqual(PAST);
    expect(post.reading_minutes).toBe(2);
    expect(post.author.name).toBe('Super Admin');
    expect(post.is_scheduled).toBe(false);
    expect(post.body).toContain('word');
  });

  it('marks future-dated published articles as scheduled', () => {
    const post = decoratePost({ ...base, published_at: FUTURE }, NOW) as Record<string, any>;
    expect(post.is_scheduled).toBe(true);
    expect(post.publication_date).toEqual(FUTURE);
  });

  it('drops the body from list cards but keeps reading time', () => {
    const post = decoratePost(base, NOW) as Record<string, any>;
    expect(post.body).toBeUndefined();
    expect(post.reading_minutes).toBe(2);
  });

  it('falls back to created_at when no publication date exists', () => {
    const post = decoratePost({ ...base, published_at: null }, NOW) as Record<string, any>;
    expect(post.publication_date).toEqual(base.created_at);
  });
});
