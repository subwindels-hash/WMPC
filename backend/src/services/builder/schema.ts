import { z } from 'zod';

// ============================================================
// WINDELS Visual Builder — document schema + widget registry
//
// The page is stored as a STRUCTURED NODE TREE, never as raw HTML (spec §35).
// This module is the single source of truth for:
//   • what a node looks like            (nodeSchema)
//   • which widgets exist and what props they accept   (WIDGET_REGISTRY)
//   • how styles/CSS/URLs are sanitized before storage (sanitize*)
//   • whether a document may be published              (validateDocumentTree)
//
// It is PURE — no Prisma, no Express, no React — so both the API and the
// renderer can import it and the rules can be unit-tested directly.
// ============================================================

export const BUILDER_DOCUMENT_KINDS = [
  'PAGE', 'HOME', 'PRODUCT_TEMPLATE', 'CATEGORY_TEMPLATE', 'COLLECTION_TEMPLATE',
  'LANDING', 'HEADER', 'FOOTER', 'POPUP', 'MENU', 'SECTION',
] as const;
export type BuilderDocumentKindName = (typeof BUILDER_DOCUMENT_KINDS)[number];

export const BREAKPOINTS = ['desktop', 'tablet', 'mobile'] as const;
export type Breakpoint = (typeof BREAKPOINTS)[number];

/** Widget groups drive the editor's left-panel sections. */
export const WIDGET_GROUPS = ['layout', 'basic', 'commerce', 'store', 'content', 'form', 'navigation'] as const;
export type WidgetGroup = (typeof WIDGET_GROUPS)[number];

export interface WidgetDefinition {
  type: string;
  label: string;
  group: WidgetGroup;
  icon: string;
  /** Container widgets may hold children; leaf widgets may not. */
  container?: boolean;
  /** Widget reads live marketplace data through the query resolver. */
  dynamic?: boolean;
  /** Widget accepts a `query` block (product grids, loops, …). */
  queryable?: boolean;
  /** Prop names this widget understands. Unknown props are stripped. */
  props: string[];
  /** Props that must be present and non-empty before the page may publish. */
  required?: string[];
}

function widget(
  type: string, label: string, group: WidgetGroup, icon: string,
  props: string[], extra: Partial<WidgetDefinition> = {}
): WidgetDefinition {
  return { type, label, group, icon, props, ...extra };
}

/**
 * The widget catalogue (spec §4). Commerce/store widgets are marked
 * `dynamic` — they never carry product data in the saved tree, only a query
 * or a binding, so a published page always reflects live marketplace data.
 */
export const WIDGET_REGISTRY: Record<string, WidgetDefinition> = Object.fromEntries([
  // ---- Layout (§5) ----
  widget('container', 'Container', 'layout', '▭', ['tag', 'maxWidth'], { container: true }),
  widget('row', 'Row', 'layout', '▤', ['reverse'], { container: true }),
  widget('column', 'Column', 'layout', '▥', ['span'], { container: true }),
  widget('grid', 'Grid', 'layout', '▦', ['columns', 'gap'], { container: true }),
  widget('section', 'Section', 'layout', '▢', ['anchor'], { container: true }),
  widget('spacer', 'Spacer', 'layout', '␣', ['height']),
  widget('divider', 'Divider', 'layout', '—', ['thickness', 'color', 'style']),

  // ---- Basic (§4) ----
  widget('heading', 'Heading', 'basic', 'H', ['text', 'level'], { required: ['text'] }),
  widget('text', 'Text', 'basic', '¶', ['text'], { required: ['text'] }),
  widget('richtext', 'Rich text', 'basic', '📝', ['html']),
  widget('image', 'Image', 'basic', '🖼️', ['src', 'alt', 'width', 'height', 'href', 'loading', 'objectFit', 'borderRadius'], { required: ['src'] }),
  widget('video', 'Video', 'basic', '🎬', ['src', 'poster', 'autoplay', 'loop', 'muted', 'controls', 'captions', 'captionsLang', 'captionsLabel']),
  widget('button', 'Button', 'basic', '🔘', ['label', 'href', 'action', 'variant', 'size', 'fullWidth'], { required: ['label'] }),
  widget('icon', 'Icon', 'basic', '★', ['name', 'size', 'color']),
  widget('link', 'Link', 'basic', '🔗', ['label', 'href'], { required: ['label'] }),
  widget('social_links', 'Social links', 'basic', '🌐', ['links', 'size', 'align']),
  widget('embed', 'Embed', 'basic', '⧉', ['provider', 'url']),

  // ---- Commerce (§3, §4) ----
  widget('product', 'Product', 'commerce', '📦', ['productId', 'layout'], { dynamic: true }),
  widget('product_grid', 'Product grid', 'commerce', '▦', ['columns', 'showPrice', 'showRating', 'showAddToCart', 'cardTemplate'], { dynamic: true, queryable: true }),
  widget('product_carousel', 'Product carousel', 'commerce', '🎠', ['slidesPerView', 'autoplay', 'showArrows'], { dynamic: true, queryable: true }),
  widget('product_list', 'Product list', 'commerce', '☰', ['showPrice', 'showRating', 'showAddToCart'], { dynamic: true, queryable: true }),
  widget('product_categories', 'Product categories', 'commerce', '🗂️', ['columns', 'limit', 'showCount'], { dynamic: true, queryable: true }),
  widget('collection', 'Collection', 'commerce', '🧺', ['collectionId', 'columns', 'showPrice', 'showRating', 'showAddToCart'], { dynamic: true, queryable: true }),
  widget('featured_collections', 'Featured collections', 'commerce', '🗂️', ['columns', 'limit', 'showDescription', 'showCount'], { dynamic: true, queryable: true }),
  widget('service_list', 'Service listings', 'commerce', '🧰', ['columns', 'limit', 'showPrice', 'showDuration', 'showDeliveryMode', 'buttonLabel'], { dynamic: true, queryable: true }),
  widget('product_search', 'Product search', 'commerce', '🔍', ['placeholder', 'scope']),
  widget('product_filters', 'Product filters', 'commerce', '⚙️', ['facets', 'collapsible']),
  widget('product_sort', 'Product sort', 'commerce', '↕️', ['options']),
  widget('pagination', 'Pagination', 'commerce', '⋯', ['mode', 'pageSize']),
  widget('product_title', 'Product title', 'commerce', 'T', ['level'], { dynamic: true }),
  widget('product_price', 'Price', 'commerce', '💲', ['showCompareAt', 'showDiscount'], { dynamic: true }),
  widget('product_images', 'Product images', 'commerce', '🖼️', ['aspect'], { dynamic: true }),
  widget('product_gallery', 'Product gallery', 'commerce', '🖼️', ['thumbnails', 'zoom'], { dynamic: true }),
  widget('product_description', 'Product description', 'commerce', '📄', ['collapsed'], { dynamic: true }),
  widget('product_specifications', 'Specifications', 'commerce', '📋', ['columns'], { dynamic: true }),
  widget('product_variants', 'Variants', 'commerce', '🎚️', ['style'], { dynamic: true }),
  widget('product_sku', 'SKU', 'commerce', '#', ['prefix'], { dynamic: true }),
  widget('product_stock', 'Stock status', 'commerce', '📊', ['showQuantity', 'lowStockThreshold'], { dynamic: true }),
  widget('product_rating', 'Rating', 'commerce', '⭐', ['showCount'], { dynamic: true }),
  widget('product_reviews', 'Reviews', 'commerce', '💬', ['limit', 'showForm'], { dynamic: true }),
  widget('quantity_selector', 'Quantity selector', 'commerce', '±', ['min', 'max']),
  widget('add_to_cart', 'Add to cart', 'commerce', '🛒', ['label', 'variant', 'fullWidth'], { dynamic: true }),
  widget('buy_now', 'Buy now', 'commerce', '⚡', ['label', 'variant'], { dynamic: true }),
  widget('wishlist_button', 'Wishlist', 'commerce', '❤️', ['label', 'iconOnly'], { dynamic: true }),
  widget('compare_button', 'Compare', 'commerce', '⇄', ['label'], { dynamic: true }),
  widget('cart', 'Cart', 'commerce', '🛍️', ['showSummary'], { dynamic: true }),
  widget('mini_cart', 'Mini cart', 'commerce', '🛒', ['showCount'], { dynamic: true }),
  widget('coupon', 'Coupon', 'commerce', '🎟️', ['code', 'label', 'description']),
  widget('flash_sale', 'Flash sale', 'commerce', '⚡', ['title', 'endsAt', 'columns'], { dynamic: true, queryable: true }),
  widget('countdown', 'Countdown', 'commerce', '⏱️', ['endsAt', 'label', 'expiredText'], { required: ['endsAt'] }),
  widget('related_products', 'Related products', 'commerce', '🔁', ['limit', 'columns'], { dynamic: true }),
  widget('recommended_products', 'Recommended', 'commerce', '✨', ['limit', 'columns'], { dynamic: true }),
  widget('recently_viewed', 'Recently viewed', 'commerce', '🕘', ['limit', 'columns'], { dynamic: true }),
  widget('best_sellers', 'Best sellers', 'commerce', '🏆', ['limit', 'columns'], { dynamic: true, queryable: true }),
  widget('new_arrivals', 'New arrivals', 'commerce', '🆕', ['limit', 'columns'], { dynamic: true, queryable: true }),
  widget('featured_products', 'Featured products', 'commerce', '📌', ['limit', 'columns'], { dynamic: true, queryable: true }),
  widget('shipping_info', 'Shipping information', 'commerce', '🚚', ['text']),

  // ---- Store (§4) ----
  widget('store_header', 'Store header', 'store', '🏬', ['showBanner', 'showLogo', 'showDescription', 'showRating', 'showVerified', 'showContact'], { dynamic: true }),
  widget('store_logo', 'Store logo', 'store', '🏪', ['height', 'href'], { dynamic: true }),
  widget('store_name', 'Store name', 'store', '🏷️', ['level'], { dynamic: true }),
  widget('store_description', 'Store description', 'store', '📄', ['truncate'], { dynamic: true }),
  widget('store_rating', 'Store rating', 'store', '⭐', ['showCount'], { dynamic: true }),
  widget('store_products', 'Store products', 'store', '📦', ['limit', 'columns'], { dynamic: true, queryable: true }),
  widget('store_categories', 'Store categories', 'store', '🗂️', ['limit', 'columns', 'showCount'], { dynamic: true }),
  widget('store_contact', 'Store contact', 'store', '☎️', ['heading', 'showEmail', 'showPhone', 'showChat', 'showLocation', 'socials'], { dynamic: true }),
  widget('store_policies', 'Store policies', 'store', '📜', ['sections'], { dynamic: true }),
  widget('store_reviews', 'Store reviews', 'store', '💬', ['limit'], { dynamic: true }),
  widget('seller_card', 'Seller card', 'store', '🪪', ['showRating', 'showFollow', 'showDescription', 'showProductsLink'], { dynamic: true }),

  // ---- Content (§4) ----
  widget('gallery', 'Gallery', 'content', '🖼️', ['images', 'columns', 'gap']),
  widget('slider', 'Slider', 'content', '🎞️', ['slides', 'autoplay', 'interval']),
  widget('carousel', 'Carousel', 'content', '🎠', ['items', 'perView'], { container: true }),
  widget('testimonials', 'Testimonials', 'content', '💬', ['items', 'columns']),
  widget('faq', 'FAQ', 'content', '❓', ['items'], { required: ['items'] }),
  widget('accordion', 'Accordion', 'content', '⌄', ['items', 'multiple']),
  widget('tabs', 'Tabs', 'content', '🗂️', ['items']),
  widget('pricing_table', 'Pricing table', 'content', '💳', ['plans', 'highlight']),
  widget('cta', 'Call to action', 'content', '📣', ['heading', 'body', 'buttonLabel', 'buttonHref', 'align']),
  widget('hero', 'Hero', 'content', '🌄', ['heading', 'subheading', 'buttonLabel', 'buttonHref', 'secondaryButtonLabel', 'secondaryButtonHref', 'image', 'overlay', 'align', 'minHeight']),
  widget('newsletter', 'Newsletter', 'content', '📧', ['heading', 'body', 'buttonLabel', 'placeholder', 'formId']),
  widget('map', 'Map', 'content', '🗺️', ['address', 'zoom', 'height']),
  widget('blog_posts', 'Blog posts', 'content', '📰', ['limit', 'columns'], { dynamic: true, queryable: true }),
  widget('social_share', 'Social share', 'content', '📤', ['networks']),
  widget('banner', 'Banner', 'content', '🏳️', ['image', 'href', 'heading', 'body', 'buttonLabel', 'align']),

  // ---- Forms (§12) ----
  widget('form', 'Form', 'form', '🧾', ['formId', 'submitLabel', 'successMessage', 'redirectUrl'], { required: ['formId'] }),

  // ---- Navigation (§21, §22) ----
  widget('navigation', 'Navigation', 'navigation', '☰', ['menuId', 'orientation', 'showIcons'], { dynamic: true }),
  widget('mega_menu', 'Mega menu', 'navigation', '🗄️', ['menuId', 'columns'], { dynamic: true, container: true }),
  widget('breadcrumbs', 'Breadcrumbs', 'navigation', '›', ['separator'], { dynamic: true }),
  widget('menu_item', 'Menu item', 'navigation', '•', ['label', 'href', 'icon', 'badge'], { container: true }),
  widget('search_bar', 'Search bar', 'navigation', '🔍', ['placeholder']),
  widget('account_menu', 'Account menu', 'navigation', '👤', ['showName']),
  widget('currency_selector', 'Currency selector', 'navigation', '💱', ['currencies']),
  widget('language_selector', 'Language selector', 'navigation', '🌍', ['languages']),
  widget('announcement_bar', 'Announcement bar', 'navigation', '📢', ['text', 'href', 'dismissible']),

  // ---- Composition ----
  widget('component_ref', 'Reusable component', 'layout', '♻️', ['componentId']),
  widget('loop', 'Loop', 'layout', '🔁', ['source', 'limit'], { container: true, dynamic: true, queryable: true }),
].map((definition) => [definition.type, definition]));

export const WIDGET_TYPES = Object.keys(WIDGET_REGISTRY);

export function isContainerWidget(type: string): boolean {
  return WIDGET_REGISTRY[type]?.container === true;
}

// ---- Style + CSS sanitization (§19, §20, §40) ----------------------------

/**
 * Style properties a merchant may set per breakpoint. Anything else is
 * dropped — the allow-list is what keeps a storefront design from escaping
 * its own node (position: fixed overlays over checkout, negative z-index
 * tricks, `behavior: url(...)`, etc).
 */
export const ALLOWED_STYLE_PROPS = [
  'display', 'flexDirection', 'flexWrap', 'justifyContent', 'alignItems', 'alignSelf', 'gap', 'order', 'flexGrow', 'flexShrink', 'flexBasis',
  'gridTemplateColumns', 'gridTemplateRows', 'gridColumn', 'gridRow',
  'width', 'minWidth', 'maxWidth', 'height', 'minHeight', 'maxHeight',
  'margin', 'marginTop', 'marginRight', 'marginBottom', 'marginLeft',
  'padding', 'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft',
  'color', 'backgroundColor', 'backgroundImage', 'backgroundSize', 'backgroundPosition', 'backgroundRepeat',
  'borderWidth', 'borderStyle', 'borderColor', 'borderRadius',
  'boxShadow', 'opacity', 'overflow', 'textAlign', 'verticalAlign',
  'fontFamily', 'fontSize', 'fontWeight', 'fontStyle', 'lineHeight', 'letterSpacing', 'textTransform', 'textDecoration',
  'position', 'top', 'right', 'bottom', 'left', 'zIndex', 'aspectRatio', 'objectFit',
] as const;

const ALLOWED_STYLE_SET = new Set<string>(ALLOWED_STYLE_PROPS);
const ALLOWED_POSITIONS = new Set(['static', 'relative', 'absolute', 'sticky']);
/** `url(...)`, `expression(...)`, `@import`, `javascript:` are never allowed in a value. */
const DANGEROUS_VALUE = /(expression\s*\(|javascript:|data:text\/html|@import|<\/?script|behavior\s*:|binding\s*:)/i;

export function sanitizeStyleValue(prop: string, raw: unknown): string | number | undefined {
  // z-index is clamped for BOTH numeric and string input — a numeric 9999
  // would otherwise slip past the string branch below and let a storefront
  // design float over the marketplace chrome.
  if (prop === 'zIndex') {
    const z = Number(raw);
    return Number.isFinite(z) && z >= 0 && z <= 100 ? Math.trunc(z) : undefined;
  }
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : undefined;
  if (typeof raw !== 'string') return undefined;
  const value = raw.trim().slice(0, 240);
  if (!value || DANGEROUS_VALUE.test(value)) return undefined;
  // url() is allowed ONLY for background images and only over https / same-origin media.
  if (/url\(/i.test(value)) {
    if (prop !== 'backgroundImage') return undefined;
    const match = value.match(/^url\((['"]?)([^'")()]+)\1\)$/i);
    const url = match?.[2];
    if (!url || !isSafeUrl(url)) return undefined;
    return `url(${url})`;
  }
  // A merchant may not pin content over the marketplace chrome.
  if (prop === 'position' && !ALLOWED_POSITIONS.has(value)) return undefined;
  return value;
}

export function sanitizeStyleObject(input: unknown): Record<string, string | number> {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return {};
  const out: Record<string, string | number> = {};
  for (const [prop, raw] of Object.entries(input as Record<string, unknown>)) {
    if (!ALLOWED_STYLE_SET.has(prop)) continue;
    const value = sanitizeStyleValue(prop, raw);
    if (value !== undefined) out[prop] = value;
  }
  return out;
}

function hasAsciiControl(str: string): boolean {
  for (let i = 0; i < str.length; i++) {
    const code = str.charCodeAt(i);
    if (code <= 0x1F || code === 0x7F) return true;
  }
  return false;
}

/** Only https, root-relative and safe mailto/tel links may be stored. */
export function isSafeUrl(raw: unknown): boolean {
  const url = String(raw ?? '').trim();
  if (!url || url.length > 2048) return false;
  // Reject control characters, whitespace, quotes, angle brackets and backslashes
  // so a stored URL can never break out of an HTML attribute or CSS url(...) context.
  if (hasAsciiControl(url) || /[\s"'`<>\\]/.test(url)) return false;
  if (/^(javascript|data|vbscript|file):/i.test(url)) return false;
  if (url.startsWith('/') && !url.startsWith('//')) return true;
  if (url.startsWith('#')) return true;
  return /^(https:\/\/|mailto:|tel:)/i.test(url);
}

export function sanitizeUrl(raw: unknown): string | undefined {
  return isSafeUrl(raw) ? String(raw).trim() : undefined;
}

const ALLOWED_HTML_TAGS = new Set([
  'p', 'br', 'strong', 'b', 'em', 'i', 'u', 's', 'ul', 'ol', 'li',
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'blockquote', 'span', 'a', 'small', 'code', 'hr',
]);
const VOID_HTML_TAGS = new Set(['br', 'hr']);

/**
 * Rich text is stored as a restricted HTML subset — no script/style/iframe/
 * event handlers, and links are re-checked against {@link isSafeUrl}. This is
 * the only place raw-ish markup may enter the tree, and it is never trusted
 * on the way out either (the renderer re-sanitizes).
 */
export function sanitizeRichText(raw: unknown): string {
  let html = String(raw ?? '');
  if (html.length > 20_000) html = html.slice(0, 20_000);
  html = html
    .replace(/<\s*(script|style|iframe|object|embed|form|link|meta|base)\b[\s\S]*?(<\/\s*\1\s*>|$)/gi, '')
    .replace(/<!--[\s\S]*?(-->|$)/g, '');
  // Match EVERY `<...>` or truncated `<...` token — including malformed tags
  // with unclosed quotes (`<img alt="unclosed onload=alert(1)>`) or `/`-joined
  // attributes (`<svg/onload=alert(1)>`) so nothing slips past into innerHTML.
  return html.replace(/<[^>]*>?/g, (token) => {
    const parsed = /^<\s*(\/?)\s*([a-zA-Z0-9]+)([\s\S]*?)>?$/.exec(token);
    if (!parsed) {
      return token.startsWith('<') && !/^<\s*[!?a-zA-Z/]/.test(token)
        ? token.replace(/</g, '&lt;')
        : '';
    }
    const [, slash, rawTag, rest] = parsed;
    if (rest && !/^[\s/]/.test(rest)) return '';
    const tag = rawTag.toLowerCase();
    if (!ALLOWED_HTML_TAGS.has(tag)) return '';
    if (slash) return VOID_HTML_TAGS.has(tag) ? '' : `</${tag}>`;
    if (VOID_HTML_TAGS.has(tag)) return `<${tag}>`;
    if (tag !== 'a') return `<${tag}>`;
    const hrefMatch = /\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>"']+))/i.exec(rest);
    const url = sanitizeUrl(hrefMatch?.[1] ?? hrefMatch?.[2] ?? hrefMatch?.[3]);
    return url ? `<a href="${url.replace(/&/g, '&amp;')}" rel="nofollow noopener">` : '<a>';
  });
}

/**
 * Custom CSS is scoped to the document root at render time, but the source is
 * still filtered here: no @import, no url() to foreign origins, no escaping
 * the scope with `:root`/`html`/`body` selectors, and a hard size cap.
 */
export function sanitizeCustomCss(raw: unknown): string {
  let css = String(raw ?? '');
  if (css.length > 40_000) css = css.slice(0, 40_000);
  css = css
    .replace(/@import[^;]*;?/gi, '')
    .replace(/expression\s*\([^)]*\)/gi, '')
    .replace(/javascript\s*:/gi, '')
    .replace(/<\/?\s*(script|style)[^>]*>/gi, '')
    .replace(/\burl\(\s*(['"]?)(?!https:\/\/|\/)[^)]*\1\s*\)/gi, 'none')
    .replace(/(^|[},])\s*(:root|html|body)\b/gi, '$1 .wb-scope');
  return css.trim();
}

// ---- Node tree ------------------------------------------------------------

const styleSchema = z.record(z.string(), z.union([z.string(), z.number()]));

export const responsiveStyleSchema = z.object({
  desktop: styleSchema.optional(),
  tablet: styleSchema.optional(),
  mobile: styleSchema.optional(),
}).partial();

export const querySchema = z.object({
  source: z.enum(['products', 'services', 'categories', 'collections', 'stores', 'reviews', 'blog']).default('products'),
  categoryId: z.number().int().positive().optional(),
  categorySlug: z.string().max(120).optional(),
  vendorId: z.number().int().positive().optional(),
  collectionId: z.number().int().positive().optional(),
  productIds: z.array(z.number().int().positive()).max(48).optional(),
  brand: z.string().max(120).optional(),
  tags: z.array(z.string().max(60)).max(20).optional(),
  search: z.string().max(200).optional(),
  minPrice: z.number().nonnegative().optional(),
  maxPrice: z.number().nonnegative().optional(),
  minRating: z.number().min(0).max(5).optional(),
  inStockOnly: z.boolean().optional(),
  featuredOnly: z.boolean().optional(),
  sort: z.enum(['newest', 'oldest', 'price_asc', 'price_desc', 'rating', 'popularity', 'sales', 'name']).default('newest'),
  limit: z.number().int().min(1).max(48).default(12),
  offset: z.number().int().min(0).max(1000).default(0),
}).strict();

export type BuilderQuery = z.infer<typeof querySchema>;

export const visibilityConditionSchema = z.object({
  type: z.enum([
    'authenticated', 'guest', 'role', 'device', 'country', 'vendor',
    'category', 'product', 'customer_segment', 'campaign', 'sale_active', 'first_time_visitor',
  ]),
  operator: z.enum(['is', 'is_not', 'in', 'not_in']).default('is'),
  value: z.union([z.string().max(120), z.number(), z.boolean(), z.array(z.union([z.string().max(120), z.number()])).max(50)]).optional(),
}).strict();

export type VisibilityCondition = z.infer<typeof visibilityConditionSchema>;

export const animationSchema = z.object({
  effect: z.enum(['none', 'fade', 'slide-up', 'slide-down', 'slide-left', 'slide-right', 'zoom', 'bounce', 'rotate']).default('none'),
  duration: z.number().int().min(50).max(3000).default(400),
  delay: z.number().int().min(0).max(5000).default(0),
  hover: z.enum(['none', 'lift', 'scale', 'glow']).default('none'),
}).partial().strict();

/** Dynamic binding: `{ prop: 'text', source: 'product', field: 'title' }` (§8). */
export const bindingSchema = z.object({
  source: z.enum(['product', 'category', 'collection', 'store', 'review', 'loop', 'page']),
  field: z.string().min(1).max(60).regex(/^[a-zA-Z0-9_.]+$/),
  fallback: z.string().max(500).optional(),
}).strict();

export interface BuilderNode {
  id: string;
  type: string;
  props?: Record<string, unknown>;
  styles?: Partial<Record<Breakpoint, Record<string, string | number>>>;
  bindings?: Record<string, z.infer<typeof bindingSchema>>;
  /** Input side of {@link querySchema} — `sort`/`limit`/`source` are defaulted on parse. */
  query?: Partial<BuilderQuery> & Pick<Partial<BuilderQuery>, 'source'>;
  conditions?: VisibilityCondition[];
  animation?: z.infer<typeof animationSchema>;
  customCss?: string;
  className?: string;
  children?: BuilderNode[];
}

export const NODE_ID_PATTERN = /^[a-zA-Z0-9_-]{1,64}$/;
export const MAX_TREE_NODES = 500;
export const MAX_TREE_DEPTH = 12;

export const nodeSchema: z.ZodType<BuilderNode> = z.lazy(() => z.object({
  id: z.string().regex(NODE_ID_PATTERN),
  type: z.string().min(1).max(60),
  props: z.record(z.string(), z.unknown()).optional(),
  styles: responsiveStyleSchema.optional(),
  bindings: z.record(z.string(), bindingSchema).optional(),
  query: querySchema.optional(),
  conditions: z.array(visibilityConditionSchema).max(10).optional(),
  animation: animationSchema.optional(),
  customCss: z.string().max(10_000).optional(),
  className: z.string().max(200).optional(),
  children: z.array(nodeSchema).optional(),
}).strict());

export const documentTreeSchema = z.object({
  version: z.literal(1).default(1),
  root: nodeSchema,
}).strict();

export type BuilderTree = z.infer<typeof documentTreeSchema>;

export function emptyTree(kind: BuilderDocumentKindName = 'PAGE'): BuilderTree {
  return {
    version: 1,
    root: {
      id: 'root',
      type: 'container',
      props: { tag: 'main', maxWidth: kind === 'HEADER' || kind === 'FOOTER' ? 'full' : '1200px' },
      styles: { desktop: { display: 'flex', flexDirection: 'column', gap: '24px', padding: '24px' } },
      children: [],
    },
  };
}

// ---- Tree walking + sanitization -----------------------------------------

export function walkTree(node: BuilderNode, visit: (node: BuilderNode, depth: number) => void, depth = 0): void {
  visit(node, depth);
  for (const child of node.children ?? []) walkTree(child, visit, depth + 1);
}

export function countNodes(node: BuilderNode): number {
  let count = 0;
  walkTree(node, () => { count += 1; });
  return count;
}

export function treeDepth(node: BuilderNode): number {
  let max = 0;
  walkTree(node, (_n, depth) => { max = Math.max(max, depth); });
  return max;
}

const HTML_PROPS = new Set(['html']);
const URL_PROPS = new Set(['src', 'href', 'buttonHref', 'secondaryButtonHref', 'poster', 'image', 'redirectUrl', 'url', 'logo', 'captions']);

/**
 * Strip everything the widget does not declare, sanitize every value by kind,
 * and drop children from leaf widgets. Applied on EVERY write — the database
 * never holds an unsanitized tree, so the renderer cannot be the only defence.
 */
export function sanitizeNode(raw: BuilderNode): BuilderNode {
  const definition = WIDGET_REGISTRY[raw.type];
  if (!definition) {
    throw Object.assign(new Error(`Unknown widget type: ${raw.type}`), { code: 'UNKNOWN_WIDGET' });
  }
  const props: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(raw.props ?? {})) {
    if (!definition.props.includes(key)) continue; // unknown prop → dropped
    if (HTML_PROPS.has(key)) { props[key] = sanitizeRichText(value); continue; }
    if (URL_PROPS.has(key)) {
      const url = sanitizeUrl(value);
      if (url) props[key] = url;
      continue;
    }
    if (typeof value === 'string') { props[key] = value.slice(0, 5_000); continue; }
    if (typeof value === 'number' || typeof value === 'boolean' || value === null) { props[key] = value; continue; }
    if (Array.isArray(value) || (value && typeof value === 'object')) {
      // Nested config (gallery images, FAQ items, menu links…) is JSON-cloned
      // through the URL/HTML sanitizers so nothing hides one level down.
      props[key] = sanitizeNestedValue(value);
    }
  }

  const styles: Partial<Record<Breakpoint, Record<string, string | number>>> = {};
  for (const breakpoint of BREAKPOINTS) {
    const sanitized = sanitizeStyleObject(raw.styles?.[breakpoint]);
    if (Object.keys(sanitized).length > 0) styles[breakpoint] = sanitized;
  }

  const node: BuilderNode = {
    id: raw.id,
    type: raw.type,
    ...(Object.keys(props).length ? { props } : {}),
    ...(Object.keys(styles).length ? { styles } : {}),
    ...(raw.bindings && Object.keys(raw.bindings).length ? { bindings: raw.bindings } : {}),
    ...(raw.query ? { query: querySchema.parse(raw.query) } : {}),
    ...(raw.conditions?.length ? { conditions: raw.conditions } : {}),
    ...(raw.animation ? { animation: raw.animation } : {}),
    ...(raw.customCss ? { customCss: sanitizeCustomCss(raw.customCss) } : {}),
    ...(raw.className ? { className: String(raw.className).replace(/[^a-zA-Z0-9 _-]/g, '').slice(0, 200) } : {}),
  };

  if (definition.container) {
    const children = (raw.children ?? []).map(sanitizeNode);
    if (children.length) node.children = children;
  }
  return node;
}

function sanitizeNestedValue(value: unknown, depth = 0): unknown {
  if (depth > 4) return null;
  if (Array.isArray(value)) return value.slice(0, 60).map((entry) => sanitizeNestedValue(entry, depth + 1));
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).slice(0, 40).map(([key, entry]) => {
        if (URL_PROPS.has(key)) return [key, sanitizeUrl(entry) ?? ''];
        if (HTML_PROPS.has(key)) return [key, sanitizeRichText(entry)];
        return [key, sanitizeNestedValue(entry, depth + 1)];
      })
    );
  }
  if (typeof value === 'string') return value.slice(0, 5_000);
  if (typeof value === 'number' || typeof value === 'boolean' || value === null) return value;
  return null;
}

export interface TreeValidationIssue {
  nodeId: string;
  code: string;
  message: string;
}

/**
 * Publish-time validation (spec §29). Structural limits, unknown widgets,
 * missing required props, duplicate ids, unsafe links and leaf nodes carrying
 * children are all publish blockers — a broken storefront must never go live.
 */
export function validateDocumentTree(tree: unknown): { ok: boolean; issues: TreeValidationIssue[]; tree?: BuilderTree } {
  const parsed = documentTreeSchema.safeParse(tree);
  if (!parsed.success) {
    return {
      ok: false,
      issues: parsed.error.issues.slice(0, 20).map((issue) => ({
        nodeId: issue.path.join('.') || 'root',
        code: 'SCHEMA',
        message: issue.message,
      })),
    };
  }
  const issues: TreeValidationIssue[] = [];
  const seen = new Set<string>();
  const nodeCount = countNodes(parsed.data.root);
  if (nodeCount > MAX_TREE_NODES) {
    issues.push({ nodeId: 'root', code: 'TREE_TOO_LARGE', message: `A document may contain at most ${MAX_TREE_NODES} nodes (found ${nodeCount})` });
  }
  if (treeDepth(parsed.data.root) > MAX_TREE_DEPTH) {
    issues.push({ nodeId: 'root', code: 'TREE_TOO_DEEP', message: `Nesting may not exceed ${MAX_TREE_DEPTH} levels` });
  }

  walkTree(parsed.data.root, (node) => {
    if (seen.has(node.id)) {
      issues.push({ nodeId: node.id, code: 'DUPLICATE_NODE_ID', message: `Duplicate node id ${node.id}` });
    }
    seen.add(node.id);

    const definition = WIDGET_REGISTRY[node.type];
    if (!definition) {
      issues.push({ nodeId: node.id, code: 'UNKNOWN_WIDGET', message: `Unsupported widget "${node.type}"` });
      return;
    }
    if (!definition.container && (node.children?.length ?? 0) > 0) {
      issues.push({ nodeId: node.id, code: 'NOT_A_CONTAINER', message: `"${definition.label}" cannot contain other elements` });
    }
    if (node.query && !definition.queryable) {
      issues.push({ nodeId: node.id, code: 'QUERY_NOT_SUPPORTED', message: `"${definition.label}" does not accept a data query` });
    }
    for (const required of definition.required ?? []) {
      const value = node.props?.[required];
      const empty = value === undefined || value === null || value === '' || (Array.isArray(value) && value.length === 0);
      if (empty) {
        issues.push({ nodeId: node.id, code: 'MISSING_REQUIRED_PROP', message: `"${definition.label}" requires ${required}` });
      }
    }
    for (const prop of URL_PROPS) {
      const value = node.props?.[prop];
      if (value !== undefined && value !== '' && !isSafeUrl(value)) {
        issues.push({ nodeId: node.id, code: 'UNSAFE_URL', message: `"${definition.label}" has an unsafe ${prop}` });
      }
    }
    if (node.type === 'image' && !node.props?.alt) {
      // Accessibility + SEO (§37): images must be labelled.
      issues.push({ nodeId: node.id, code: 'MISSING_ALT_TEXT', message: 'Images need alt text' });
    }
  });

  return { ok: issues.length === 0, issues, tree: parsed.data };
}

/** Sanitize an entire incoming tree (used by every write path). */
export function sanitizeTree(raw: unknown): BuilderTree {
  const parsed = documentTreeSchema.parse(raw);
  return { version: 1, root: sanitizeNode(parsed.root) };
}

// ---- SEO ------------------------------------------------------------------

export const seoSchema = z.object({
  seoTitle: z.string().max(180).optional(),
  metaDescription: z.string().max(400).optional(),
  canonicalUrl: z.string().max(2048).optional(),
  ogImage: z.string().max(2048).optional(),
  noindex: z.boolean().optional(),
  structuredData: z.record(z.string(), z.unknown()).optional(),
}).strict();

export function sanitizeSeo(raw: unknown): z.infer<typeof seoSchema> {
  const parsed = seoSchema.partial().safeParse(raw ?? {});
  if (!parsed.success) return {};
  const seo = parsed.data;
  return {
    ...seo,
    canonicalUrl: sanitizeUrl(seo.canonicalUrl),
    ogImage: sanitizeUrl(seo.ogImage),
  };
}

/** Heading hierarchy check surfaced as a publish warning (§37). */
export function headingOutline(root: BuilderNode): { levels: number[]; skips: number[] } {
  const levels: number[] = [];
  walkTree(root, (node) => {
    if (node.type === 'heading') levels.push(Number(node.props?.level ?? 2));
  });
  const skips: number[] = [];
  for (let i = 1; i < levels.length; i += 1) {
    if (levels[i] - levels[i - 1] > 1) skips.push(levels[i]);
  }
  return { levels, skips };
}

export function slugify(raw: string): string {
  return String(raw ?? '')
    .toLowerCase().trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
    .slice(0, 120);
}
