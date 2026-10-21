/**
 * WMPC Journal — article body parsing.
 *
 * Articles are authored in the admin dashboard as Markdown. The editor's
 * output is rendered with a deliberately small, allow-listed parser instead of
 * `dangerouslySetInnerHTML`: headings, paragraphs, lists, quotes, images,
 * links and emphasis are supported; raw HTML is never executed.
 *
 * Every URL passes through `safeHref`, so a `javascript:` link stored in an
 * article cannot become a click-to-execute link on a public page.
 */

export type ArticleBlock =
  | { kind: 'heading'; level: 2 | 3 | 4; text: string }
  | { kind: 'paragraph'; text: string }
  | { kind: 'list'; ordered: boolean; items: string[] }
  | { kind: 'quote'; text: string }
  | { kind: 'image'; src: string; alt: string }
  | { kind: 'code'; text: string }
  | { kind: 'divider' };

/** Allow only http(s), mailto, tel and same-origin paths. */
export function safeHref(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const href = raw.trim();
  if (!href) return null;
  if (href.startsWith('/') && !href.startsWith('//')) return href;
  if (href.startsWith('#')) return href;
  try {
    const parsed = new URL(href);
    if (['http:', 'https:', 'mailto:', 'tel:'].includes(parsed.protocol)) return href;
  } catch {
    return null;
  }
  return null;
}

/** Same rule as cover images: local upload/public paths or http(s) only. */
export function safeImageSrc(raw: string | null | undefined): string | null {
  return safeHref(raw);
}

const HEADING = /^(#{1,6})\s+(.*)$/;
const LIST_ITEM = /^\s*(?:([-*+])|(\d+)\.)\s+(.*)$/;
const QUOTE = /^>\s?(.*)$/;
const FENCE = /^```/;
const DIVIDER = /^\s*(?:---|\*\*\*|___)\s*$/;

// A link/image target may contain one level of balanced parentheses, so
// `javascript:alert(1)` is consumed as ONE token and then rejected by
// `safeHref` — instead of leaving a stray ")" behind in the rendered text.
// Group 1 is the target itself, so callers can read match[2] from patterns
// that already capture a label/alt in group 1.
const URL_TARGET = '\\(((?:[^()\\s]|\\([^()]*\\))+)';
const IMAGE = new RegExp('^!\\[([^\\]]*)\\]' + URL_TARGET + '(?:\\s+"[^"]*")?\\)\\s*$');

export function parseArticleBody(body: string | null | undefined): ArticleBlock[] {
  if (!body) return [];
  const blocks: ArticleBlock[] = [];
  const lines = body.replace(/\r\n/g, '\n').split('\n');
  let index = 0;

  while (index < lines.length) {
    const line = lines[index];

    if (!line.trim()) {
      index += 1;
      continue;
    }

    // Fenced code — copied verbatim.
    if (FENCE.test(line)) {
      const collected: string[] = [];
      index += 1;
      while (index < lines.length && !FENCE.test(lines[index])) {
        collected.push(lines[index]);
        index += 1;
      }
      index += 1; // closing fence (or EOF)
      blocks.push({ kind: 'code', text: collected.join('\n') });
      continue;
    }

    if (DIVIDER.test(line)) {
      blocks.push({ kind: 'divider' });
      index += 1;
      continue;
    }

    const heading = HEADING.exec(line);
    if (heading) {
      // The page renders the article title as <h1>; body headings start at h2.
      const level = Math.min(4, Math.max(2, heading[1].length)) as 2 | 3 | 4;
      blocks.push({ kind: 'heading', level, text: heading[2].trim() });
      index += 1;
      continue;
    }

    const image = IMAGE.exec(line);
    if (image) {
      const src = safeImageSrc(image[2]);
      if (src) blocks.push({ kind: 'image', src, alt: image[1] || '' });
      index += 1;
      continue;
    }

    if (QUOTE.test(line)) {
      const collected: string[] = [];
      while (index < lines.length && QUOTE.test(lines[index])) {
        collected.push(QUOTE.exec(lines[index])![1]);
        index += 1;
      }
      blocks.push({ kind: 'quote', text: collected.join(' ').trim() });
      continue;
    }

    const listMatch = LIST_ITEM.exec(line);
    if (listMatch) {
      const ordered = Boolean(listMatch[2]);
      const items: string[] = [];
      while (index < lines.length) {
        const match = LIST_ITEM.exec(lines[index]);
        if (!match || Boolean(match[2]) !== ordered) break;
        items.push(match[3].trim());
        index += 1;
      }
      blocks.push({ kind: 'list', ordered, items });
      continue;
    }

    // Paragraph: consume until a blank line or the start of another block.
    const paragraph: string[] = [];
    while (index < lines.length) {
      const current = lines[index];
      if (!current.trim()) break;
      if (HEADING.test(current) || LIST_ITEM.test(current) || QUOTE.test(current) || IMAGE.test(current) || FENCE.test(current) || DIVIDER.test(current)) break;
      paragraph.push(current.trim());
      index += 1;
    }
    if (paragraph.length) blocks.push({ kind: 'paragraph', text: paragraph.join(' ') });
  }

  return blocks;
}

/** First image in the body — used as a fallback hero when no cover is set. */
export function firstBodyImage(body: string | null | undefined): string | null {
  if (!body) return null;
  for (const line of body.split('\n')) {
    const match = IMAGE.exec(line.trim());
    if (match) return safeImageSrc(match[2]);
  }
  return null;
}

export interface InlineSegment {
  kind: 'text' | 'strong' | 'em' | 'code' | 'link';
  text: string;
  href?: string;
}

// Inline markers: **bold**, __bold__, *em*, _em_, `code`, [label](target).
const TICK = String.fromCharCode(96);
const INLINE_SOURCE =
  '\\*\\*[^*]+\\*\\*|__[^_]+__|\\*[^*]+\\*|_[^_]+_|' +
  TICK + '[^' + TICK + ']+' + TICK + '|' +
  '\\[[^\\]]+\\]' + URL_TARGET + '\\)';
const LINK_TARGET = new RegExp('^\\[([^\\]]+)\\]' + URL_TARGET + '\\)$');

/**
 * Split a line into inline segments. Nested emphasis is not attempted — the
 * article bodies only need one level, and a simpler parser is easier to trust.
 */
export function parseInline(text: string): InlineSegment[] {
  const segments: InlineSegment[] = [];
  let lastIndex = 0;
  const pattern = new RegExp(INLINE_SOURCE, 'g');
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(text))) {
    if (match.index > lastIndex) segments.push({ kind: 'text', text: text.slice(lastIndex, match.index) });
    const token = match[0];
    if (token.startsWith('**') || token.startsWith('__')) {
      segments.push({ kind: 'strong', text: token.slice(2, -2) });
    } else if (token.startsWith(TICK)) {
      segments.push({ kind: 'code', text: token.slice(1, -1) });
    } else if (token.startsWith('[')) {
      const link = LINK_TARGET.exec(token);
      const href = link ? safeHref(link[2]) : null;
      if (link && href) segments.push({ kind: 'link', text: link[1], href });
      else if (link) segments.push({ kind: 'text', text: link[1] });
      else segments.push({ kind: 'text', text: token });
    } else {
      segments.push({ kind: 'em', text: token.slice(1, -1) });
    }
    lastIndex = match.index + token.length;
  }
  if (lastIndex < text.length) segments.push({ kind: 'text', text: text.slice(lastIndex) });
  return segments;
}

/** Plain-text summary for metadata/JSON-LD when an excerpt is missing. */
export function articleSummary(body: string | null | undefined, excerpt?: string | null, max = 155): string {
  const source = (excerpt?.trim() || body || '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/[*_>`#-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (source.length <= max) return source;
  return `${source.slice(0, max - 1).trimEnd()}…`;
}
