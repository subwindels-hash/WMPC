import { describe, it, expect } from 'vitest';
import { mapPostUpdate } from '../src/services/blog.service.js';

// ============================================================
// Session 7 — Deep Audit repair tests (Step 80 blog edit seam)
// Pure helpers only, no DB. Covers the blog update whitelist +
// camelCase→column mapper that the PUT /blog/posts/:slug route
// relies on for safe partial edits (unknown keys are never
// forwarded to the DB).
// ============================================================

describe('blog: mapPostUpdate whitelist + column mapping', () => {
  it('maps camelCase API input to snake_case DB columns', () => {
    const patch = mapPostUpdate({
      title: 'New title',
      isFeatured: true,
      coverImageUrl: 'https://cdn.example/cover.jpg',
      seoDescription: 'SEO copy',
      categoryId: 3,
    });
    expect(patch).toEqual({
      title: 'New title',
      is_featured: true,
      cover_image_url: 'https://cdn.example/cover.jpg',
      seo_description: 'SEO copy',
      category_id: 3,
    });
  });

  it('drops unknown keys so they can never reach the DB update', () => {
    const patch = mapPostUpdate({ title: 'Safe', roleName: 'ADMIN', id: 99, $where: 'dangerous', body: 'B' });
    expect(patch).toEqual({ title: 'Safe', body: 'B' });
  });

  it('skips undefined values (optional spread input)', () => {
    const patch = mapPostUpdate({ title: 'T', excerpt: undefined, status: 'PUBLISHED' });
    expect(patch).toEqual({ title: 'T', status: 'PUBLISHED' });
  });

  it('returns an empty patch when nothing editable is provided', () => {
    expect(mapPostUpdate({})).toEqual({});
    expect(mapPostUpdate({ unknown: 'x' })).toEqual({});
    expect(mapPostUpdate({ title: undefined })).toEqual({});
  });

  it('keeps falsy-but-valid values (empty string, false, 0 tags)', () => {
    const patch = mapPostUpdate({ excerpt: '', isFeatured: false, tags: [] });
    expect(patch).toEqual({ excerpt: '', is_featured: false, tags: [] });
  });

  it('passes through every documented editable field', () => {
    const patch = mapPostUpdate({
      title: 'T',
      body: 'B',
      excerpt: 'E',
      categoryId: 1,
      tags: ['a'],
      coverImageUrl: 'u',
      status: 'DRAFT',
      isFeatured: false,
      seoTitle: 'ST',
      seoDescription: 'SD',
    });
    expect(Object.keys(patch).sort()).toEqual([
      'body',
      'category_id',
      'cover_image_url',
      'excerpt',
      'is_featured',
      'seo_description',
      'seo_title',
      'status',
      'tags',
      'title',
    ]);
  });
});
