import sanitizeHtml from 'sanitize-html';

/**
 * Server-side sanitization for vendor rich-text product descriptions.
 * The allow-list is deliberately narrow (headings, lists, tables, links,
 * images, YouTube/Vimeo embeds, collapsible sections) so stored XSS through
 * product copy is impossible even if a client posts raw HTML.
 */
const OPTIONS: sanitizeHtml.IOptions = {
  allowedTags: [
    'p', 'br', 'strong', 'b', 'em', 'i', 'u', 's',
    'h2', 'h3', 'h4', 'ul', 'ol', 'li', 'blockquote',
    'table', 'thead', 'tbody', 'tr', 'th', 'td',
    'a', 'img', 'iframe', 'details', 'summary', 'hr', 'span',
  ],
  allowedAttributes: {
    a: ['href', 'title', 'target', 'rel'],
    img: ['src', 'alt', 'title', 'width', 'height', 'loading'],
    iframe: ['src', 'title', 'width', 'height', 'allowfullscreen', 'loading'],
    '*': [],
  },
  allowedSchemes: ['http', 'https'],
  allowedIframeHostnames: ['www.youtube.com', 'youtube.com', 'player.vimeo.com'],
  transformTags: {
    a: (_tag, attribs) => ({
      tagName: 'a',
      attribs: { ...attribs, rel: 'noopener noreferrer nofollow', target: '_blank' },
    }),
    img: (_tag, attribs) => ({
      tagName: 'img',
      attribs: { ...attribs, loading: attribs.loading ?? 'lazy' },
    }),
  },
  disallowedTagsMode: 'discard',
};

export function sanitizeProductHtml(html: string | null | undefined): string {
  if (!html) return '';
  return sanitizeHtml(html.slice(0, 200_000), OPTIONS).trim();
}

/** Plain-text rendering used for search/SEO derivations (never stored as HTML). */
export function htmlToText(html: string | null | undefined): string {
  if (!html) return '';
  return sanitizeHtml(html, { allowedTags: [], allowedAttributes: {} })
    .replace(/\s+/g, ' ')
    .trim();
}
