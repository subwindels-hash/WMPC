import { describe, expect, it } from 'vitest';
import {
  articleSummary,
  firstBodyImage,
  parseArticleBody,
  parseInline,
  safeHref,
  safeImageSrc,
} from '@/lib/blog/articleContent';

// ============================================================
// WMPC Journal — article body contract.
//
// The editor writes Markdown; the public page renders it through this
// allow-listed parser. These tests pin what is supported and — more
// importantly — that unsafe URLs never survive parsing.
// ============================================================

describe('blog article content: blocks', () => {
  it('parses headings, clamping the body to h2–h4 (the page owns h1)', () => {
    const blocks = parseArticleBody('# Title\n\n### Section\n\n#### Detail');
    expect(blocks).toEqual([
      { kind: 'heading', level: 2, text: 'Title' },
      { kind: 'heading', level: 3, text: 'Section' },
      { kind: 'heading', level: 4, text: 'Detail' },
    ]);
  });

  it('parses paragraphs separated by blank lines', () => {
    const blocks = parseArticleBody('First paragraph\nstill first.\n\nSecond paragraph.');
    expect(blocks).toEqual([
      { kind: 'paragraph', text: 'First paragraph still first.' },
      { kind: 'paragraph', text: 'Second paragraph.' },
    ]);
  });

  it('parses ordered and unordered lists', () => {
    const blocks = parseArticleBody('- one\n- two\n\n1. first\n2. second');
    expect(blocks).toEqual([
      { kind: 'list', ordered: false, items: ['one', 'two'] },
      { kind: 'list', ordered: true, items: ['first', 'second'] },
    ]);
  });

  it('parses block quotes', () => {
    expect(parseArticleBody('> quoted line\n> continues here')).toEqual([
      { kind: 'quote', text: 'quoted line continues here' },
    ]);
  });

  it('parses images with alt text', () => {
    expect(parseArticleBody('![A cover caption](/images/blog/x.png)')).toEqual([
      { kind: 'image', src: '/images/blog/x.png', alt: 'A cover caption' },
    ]);
  });

  it('parses fenced code verbatim and horizontal rules', () => {
    const blocks = parseArticleBody('```js\nconst a = 1;\n```\n\n---');
    expect(blocks[0]).toEqual({ kind: 'code', text: 'const a = 1;' });
    expect(blocks[1]).toEqual({ kind: 'divider' });
  });

  it('returns no blocks for empty content', () => {
    expect(parseArticleBody('')).toEqual([]);
    expect(parseArticleBody(null)).toEqual([]);
  });

  it('keeps a bullet list from swallowing the following paragraph', () => {
    const blocks = parseArticleBody('- item\n\nAfter the list');
    expect(blocks).toEqual([
      { kind: 'list', ordered: false, items: ['item'] },
      { kind: 'paragraph', text: 'After the list' },
    ]);
  });
});

describe('blog article content: URL safety', () => {
  it('accepts same-origin paths, anchors and http(s)/mailto/tel', () => {
    expect(safeHref('/products')).toBe('/products');
    expect(safeHref('#section')).toBe('#section');
    expect(safeHref('https://example.com/a')).toBe('https://example.com/a');
    expect(safeHref('mailto:care@example.com')).toBe('mailto:care@example.com');
    expect(safeHref('tel:+2348000000000')).toBe('tel:+2348000000000');
  });

  it('rejects javascript:, data:, protocol-relative and junk URLs', () => {
    expect(safeHref('javascript:alert(1)')).toBeNull();
    expect(safeHref('data:text/html;base64,PHNjcmlwdD4=')).toBeNull();
    expect(safeHref('//evil.example.com')).toBeNull();
    expect(safeHref('ftp://example.com/a')).toBeNull();
    expect(safeHref('')).toBeNull();
    expect(safeHref(null)).toBeNull();
  });

  it('drops unsafe image sources while keeping the rest of the article', () => {
    const blocks = parseArticleBody('![x](javascript:alert(1))\n\nSafe paragraph');
    expect(blocks).toEqual([{ kind: 'paragraph', text: 'Safe paragraph' }]);
    expect(safeImageSrc('javascript:alert(1)')).toBeNull();
  });

  it('drops an unsafe link but keeps its label', () => {
    expect(parseInline('[click me](javascript:alert(1))')).toEqual([{ kind: 'text', text: 'click me' }]);
  });
});

describe('blog article content: inline formatting', () => {
  it('splits bold, italic, code and links', () => {
    const segments = parseInline('Use **bold**, *italic*, `code` and [a link](/blog).');
    expect(segments.map((segment) => segment.kind)).toEqual(['text', 'strong', 'text', 'em', 'text', 'code', 'text', 'link', 'text']);
    expect(segments[1]).toEqual({ kind: 'strong', text: 'bold' });
    expect(segments[7]).toEqual({ kind: 'link', text: 'a link', href: '/blog' });
  });

  it('handles plain text without markers', () => {
    expect(parseInline('just words')).toEqual([{ kind: 'text', text: 'just words' }]);
  });
});

describe('blog article content: helpers', () => {
  it('falls back to the first body image for a hero', () => {
    expect(firstBodyImage('Text\n\n![alt](/images/blog/a.png)\n\n![alt](/images/blog/b.png)')).toBe('/images/blog/a.png');
    expect(firstBodyImage('no images here')).toBeNull();
  });

  it('builds a plain-text summary from the body when an excerpt is missing', () => {
    const summary = articleSummary('## Heading\n\nSome **bold** text with [a link](/x) and an image ![i](/i.png).');
    expect(summary).toBe('Heading Some bold text with a link and an image .');
  });

  it('prefers the excerpt and truncates to the requested length', () => {
    expect(articleSummary('body', 'Short excerpt')).toBe('Short excerpt');
    const long = articleSummary('x'.repeat(400), null, 50);
    expect(long.length).toBeLessThanOrEqual(50);
    expect(long.endsWith('…')).toBe(true);
  });
});
