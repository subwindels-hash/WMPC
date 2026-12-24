import { z } from 'zod';
import { createError } from '../middleware/errorHandler.js';

/**
 * The shape of a Homepage Builder layout. Everything an editor can type is
 * plain text, a checked link, a checked image address or a hex colour — there
 * is no HTML, CSS or script field, so published content cannot run code.
 */

/** Existing marketplace homepage widgets, rendered by their current components. */
export const BUILTIN_SECTIONS = [
  'hero', 'announcements', 'foodQuickOrder', 'popularCategories', 'promoCarousel', 'topSellingProducts',
  'discoverBestSellers', 'featuredProducts', 'productPickForYou', 'categoryShowcase', 'moreProducts',
  'promoShoppingCarousel', 'giftCards', 'foodDepartment', 'browsingHistory', 'promotions',
  'upcomingEvents', 'rfqRequest', 'professionalServices', 'topVendors', 'trust',
] as const;

export const CUSTOM_SECTIONS = [
  'announcementBar', 'slides', 'banners', 'text', 'imageText', 'productList', 'vendorList',
  'categoryList', 'liveStreams', 'eventList', 'benefits', 'footerLinks', 'slider',
] as const;

export const PRODUCT_SOURCES = [
  'manual', 'featured', 'newest', 'trending', 'bestSelling', 'flash', 'deals',
  'digital', 'automotive', 'services', 'courses', 'communities',
] as const;

function contrastWithWhite(color: string) {
  const channel = (from: number) => {
    const v = parseInt(color.slice(from, from + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  return 1.05 / (0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5) + 0.05);
}

const plain = (max: number) => z.string().trim().max(max);

/** A site path or an https address. Blocks javascript:, data: and //host. */
export const isSafeLink = (value: string) =>
  /^\/(?![/\\])[^\s\\]*$/.test(value) || /^https:\/\/[^\s\\]+$/i.test(value) || /^(mailto|tel):[^\s<>"]+$/i.test(value);
const isSafeImage = (value: string) => /^\/(?![/\\])[^\s\\"'()]*$/.test(value) || /^https:\/\/[^\s\\"'()]+$/i.test(value);

const link = z.string().trim().max(600).refine((v) => v === '' || isSafeLink(v), 'Use a site path such as /products, or an https:// address');
const image = z.string().trim().max(600).refine((v) => v === '' || isSafeImage(v), 'Upload an image, or use an https:// address');
const hex = z.string().trim().regex(/^(#[0-9a-fA-F]{6})?$/, 'Use a colour such as #d4af37');
const when = z.union([z.literal(''), z.iso.datetime()]);

const item = z.object({
  title: plain(120).optional(),
  text: plain(500).optional(),
  imageUrl: image.optional(),
  mobileImageUrl: image.optional(),
  alt: plain(200).optional(),
  url: link.optional(),
  buttonLabel: plain(40).optional(),
  icon: plain(8).optional(),
});

export const settingsSchema = z.object({
  eyebrow: plain(80).optional(),
  title: plain(160).optional(),
  subtitle: plain(300).optional(),
  body: plain(3000).optional(),
  buttonLabel: plain(40).optional(),
  buttonUrl: link.optional(),
  imageUrl: image.optional(),
  alt: plain(200).optional(),
  imagePosition: z.enum(['left', 'right']).optional(),
  layout: z.enum(['grid', 'carousel']).optional(),
  source: z.enum(PRODUCT_SOURCES).optional(),
  ids: z.array(z.number().int().positive()).max(24).optional(),
  limit: z.number().int().min(1).max(24).optional(),
  autoplaySeconds: z.number().int().min(0).max(30).optional(),
  // A saved slider from the Slider & Carousel Manager, shown where this section sits.
  sliderKey: z.string().regex(/^(slider:[a-z0-9-]{1,60})?$/).optional(),
  items: z.array(item).max(12).optional(),
  links: z.array(z.object({ label: plain(60).min(1), url: link })).max(30).optional(),
});

export const styleSchema = z.object({
  theme: z.enum(['default', 'white', 'silver', 'gold', 'dark']).default('default'),
  background: hex.default(''),
  backgroundImage: image.default(''),
  padding: z.enum(['none', 'sm', 'md', 'lg']).default('none'),
  align: z.enum(['left', 'center']).default('left'),
  border: z.boolean().default(false),
  animate: z.boolean().default(false),
});

const perDevice = (max: number, fallback: number) => z.number().int().min(1).max(max).default(fallback);

export const sectionSchema = z.object({
  id: z.string().regex(/^[A-Za-z0-9_-]{1,60}$/),
  type: z.enum([...BUILTIN_SECTIONS, ...CUSTOM_SECTIONS]),
  name: plain(80).optional(),
  hidden: z.boolean().default(false),
  hideOn: z.object({ desktop: z.boolean().default(false), tablet: z.boolean().default(false), mobile: z.boolean().default(false) }).prefault({}),
  columns: z.object({ desktop: perDevice(6, 4), tablet: perDevice(4, 3), mobile: perDevice(2, 2) }).prefault({}),
  startsAt: when.default(''),
  endsAt: when.default(''),
  style: styleSchema.prefault({}),
  // Where a section sits on a page other than the homepage.
  placement: z.enum(['before', 'after']).optional(),
  settings: settingsSchema.default({}),
}).refine((s) => !s.startsAt || !s.endsAt || Date.parse(s.startsAt) < Date.parse(s.endsAt), { message: 'A section must end after it starts', path: ['endsAt'] });

const footerLink = z.object({ label: plain(40).min(1), url: link.refine(Boolean, 'Every footer link needs an address') });

export const layoutSchema = z.object({
  version: z.literal(1),
  header: z.object({
    navLinks: z.array(z.object({ label: plain(40).min(1), url: link.refine(Boolean, 'Every menu item needs a link') })).max(14).default([]),
    logoUrl: image.default(''),
    showSearch: z.boolean().default(true),
    // Menu text is white, so the bar colour must keep it readable.
    navBackground: hex.refine((v) => v === '' || contrastWithWhite(v) >= 4.5, 'Choose a darker colour so the white menu text stays readable').default(''),
    searchPosition: z.enum(['inline', 'above', 'below']).default('inline'),
    showCart: z.boolean().default(true),
    showAccount: z.boolean().default(true),
    showWishlist: z.boolean().default(true),
    showNotifications: z.boolean().default(true),
  }).prefault({}),
  // Adds to the site footer on the homepage; the standard legal links always stay.
  footer: z.object({
    tagline: plain(300).default(''),
    contactEmail: z.union([z.literal(''), z.email().max(200)]).default(''),
    contactPhone: plain(40).default(''),
    contactAddress: plain(200).default(''),
    socialLinks: z.array(footerLink).max(10).default([]),
    links: z.array(footerLink).max(12).default([]),
  }).prefault({}),
  // Site-wide look, kept with the homepage like the header and footer.
  theme: z.object({
    font: z.enum(['', 'system', 'serif', 'mono']).default(''),
    textSize: z.enum(['', 'small', 'large']).default(''),
    // Button text is white, so the brand colour must keep it readable.
    brandColor: hex.refine((v) => v === '' || contrastWithWhite(v) >= 4.5, 'Choose a darker colour so white button text stays readable').default(''),
    corners: z.enum(['', 'square', 'rounded', 'pill']).default(''),
  }).prefault({}),
  // Settings for pages other than the homepage.
  page: z.object({
    mode: z.enum(['around', 'replace']).default('around'),
    background: hex.default(''),
    hideHeader: z.boolean().default(false),
    hideFooter: z.boolean().default(false),
    // What search engines and link previews show. Empty keeps the built-in text.
    seo: z.object({
      title: plain(70).default(''),
      description: plain(200).default(''),
      image: image.default(''),
      noindex: z.boolean().default(false),
    }).optional(),
  }).optional(),
  sections: z.array(sectionSchema).max(60),
}).superRefine((layout, ctx) => {
  const seen = new Set<string>();
  layout.sections.forEach((section, index) => {
    if (seen.has(section.id)) ctx.addIssue({ code: 'custom', message: 'Two sections share an id', path: ['sections', index, 'id'] });
    seen.add(section.id);
  });
});

export type HomepageSection = z.infer<typeof sectionSchema>;
export type HomepageLayout = z.infer<typeof layoutSchema>;

/** The live homepage's section order, used for a first draft so nothing is lost. */
const DEFAULT_ORDER: Array<[(typeof BUILTIN_SECTIONS)[number], number]> = [
  ['hero', 10], ['announcements', 11], ['foodQuickOrder', 30], ['popularCategories', 30.1], ['promoCarousel', 30.2],
  ['topSellingProducts', 32], ['discoverBestSellers', 35], ['featuredProducts', 40], ['productPickForYou', 44],
  ['categoryShowcase', 44.1], ['moreProducts', 45], ['promoShoppingCarousel', 45.1], ['giftCards', 45.2],
  ['foodDepartment', 45.3], ['browsingHistory', 45.4], ['promotions', 50], ['upcomingEvents', 65], ['rfqRequest', 66],
  ['professionalServices', 67], ['topVendors', 1000], ['trust', 1100],
];
/** `homepages.config.sections` keys whose name differs from the builder's. */
const LEGACY_KEYS: Record<string, string> = { foodQuickOrder: 'foodVendors', foodDepartment: 'foodVendors' };

export function defaultLayout(config: unknown): HomepageLayout {
  const rows = (config as { sections?: Array<{ key?: string; enabled?: boolean; order?: number }> } | null)?.sections ?? [];
  const legacy = new Map(rows.map((row) => [row.key, row]));
  const sections = DEFAULT_ORDER.map(([type, fallback]) => {
    const row = legacy.get(LEGACY_KEYS[type] ?? type);
    return { type, order: row?.order ?? fallback, hidden: row?.enabled === false };
  })
    .sort((a, b) => a.order - b.order)
    .map(({ type, hidden }) => ({ id: type, type, hidden }));
  return layoutSchema.parse({ version: 1, sections });
}

/**
 * Which pages the website builder may edit. A page is named by its route
 * pattern (`/about`, `/products/[id]`) or, for a landing page, by its address
 * (`/pages/summer-sale`). `/` is the homepage.
 */
export const HOME_PAGE = '/';
const PATH = /^(\/([a-z0-9-]+|\[\[?(\.\.\.)?[A-Za-z]+\]?\]))+$/;
/** Signed-in workspaces keep their own layouts. */
const PRIVATE = ['/dashboard', '/admin', '/super-admin', '/control-admin', '/vendor', '/api'];
/** Text-only pages whose built-in content may be swapped out without losing a feature. */
const REPLACEABLE = new Set(['/about', '/contact', '/faq', '/terms', '/shipping']);

export const isLandingPage = (page: string) => /^\/pages\/[a-z0-9-]+$/.test(page);
export const canReplaceContent = (page: string) => REPLACEABLE.has(page) || isLandingPage(page);

export function parsePage(input: unknown): string {
  if (input === undefined || input === '' || input === HOME_PAGE) return HOME_PAGE;
  if (typeof input !== 'string' || input.length > 120 || !PATH.test(input)
    || PRIVATE.some((prefix) => input === prefix || input.startsWith(`${prefix}/`))) {
    throw createError(400, 'INVALID_PAGE', 'That page cannot be edited with the website builder.');
  }
  return input;
}

// ---- Sliders and carousels ---------------------------------------------------
// Each saved slider is its own builder document (`slider:<id>`), so publishing,
// scheduling and restoring one never touches a page's layout.

export const SLIDER_PREFIX = 'slider:';
export const isSliderKey = (key: string) => /^slider:[a-z0-9-]{1,60}$/.test(key);

/** What the admin API may name: a website page, or a saved slider. */
export const parseBuilderKey = (input: unknown): string =>
  typeof input === 'string' && isSliderKey(input) ? input : parsePage(input);

const range = (min: number, max: number, fallback: number) => z.number().int().min(min).max(max).default(fallback);
const byDevice = (min: number, max: number, desktop: number, tablet: number, mobile: number) =>
  z.object({ desktop: range(min, max, desktop), tablet: range(min, max, tablet), mobile: range(min, max, mobile) }).prefault({});
/** Where a block sits in a slide, as a percentage of the free space. */
const point = z.object({ x: range(0, 100, 0), y: range(0, 100, 50) });
const places = (x: number, y: number) => {
  const at = point.prefault({ x, y });
  return z.object({ desktop: at, tablet: at, mobile: at }).prefault({});
};
const video = z.string().trim().max(600).refine((v) => v === '' || isSafeImage(v), 'Upload a video, or use an https:// address');

export const slideSchema = z.object({
  id: z.string().regex(/^[A-Za-z0-9_-]{1,60}$/),
  status: z.enum(['draft', 'published']).default('published'),
  active: z.boolean().default(true),
  startsAt: when.default(''),
  endsAt: when.default(''),
  // Higher priority is shown first; equal priorities keep the editor's order.
  priority: range(0, 100, 0),
  eyebrow: plain(80).default(''),
  heading: plain(160).default(''),
  description: plain(500).default(''),
  buttonLabel: plain(40).default(''),
  url: link.default(''),
  campaign: z.object({ source: plain(60).default(''), medium: plain(60).default(''), name: plain(80).default('') }).prefault({}),
  imageUrl: image.default(''),
  mobileImageUrl: image.default(''),
  videoUrl: video.default(''),
  alt: plain(200).default(''),
  focus: z.object({ desktop: point.prefault({ x: 50, y: 50 }), tablet: point.prefault({ x: 50, y: 50 }), mobile: point.prefault({ x: 50, y: 50 }) }).prefault({}),
  fit: z.enum(['cover', 'contain']).default('cover'),
  background: hex.default(''),
  overlay: z.object({ type: z.enum(['none', 'solid', 'gradient']).default('gradient'), color: hex.default('#000000'), opacity: range(0, 100, 55), angle: range(0, 360, 90) }).prefault({}),
  font: z.enum(['', 'system', 'serif', 'mono']).default(''),
  headingColor: hex.default('#ffffff'),
  textColor: hex.default('#ffffff'),
  align: z.enum(['left', 'center', 'right']).default('left'),
  textWidth: byDevice(20, 100, 50, 65, 90),
  textPosition: places(0, 50),
  // Null keeps the button under the text; otherwise it is placed on its own.
  buttonPosition: z.object({ desktop: point, tablet: point, mobile: point }).nullable().default(null),
  buttonColor: hex.default('#8c6908'),
  buttonTextColor: hex.default('#ffffff'),
}).refine((s) => !s.startsAt || !s.endsAt || Date.parse(s.startsAt) < Date.parse(s.endsAt), { message: 'A slide must end after it starts', path: ['endsAt'] });

/**
 * Where a slider appears on its own: every public page (`*`), the homepage, one
 * address such as `/stores/12` or `/products?category=fashion`, or every page of
 * one kind such as `/products/[id]`.
 */
const placementPage = z.string().trim().max(160).refine((value) => {
  if (value === '*' || value === HOME_PAGE) return true;
  const [path = '', query, extra] = value.split('?');
  if (extra !== undefined || (query !== undefined && !/^[A-Za-z0-9_-]+=[A-Za-z0-9_%.-]*(&[A-Za-z0-9_-]+=[A-Za-z0-9_%.-]*)*$/.test(query))) return false;
  if (path === HOME_PAGE) return true;
  return PATH.test(path) && !PRIVATE.some((prefix) => path === prefix || path.startsWith(`${prefix}/`));
}, 'Choose a public page, such as /products');

export const sliderSchema = z.object({
  version: z.literal(1),
  name: plain(80).min(1, 'Name the slider'),
  slides: z.array(slideSchema).max(100),
  placements: z.array(z.object({ page: placementPage, position: z.enum(['top', 'bottom']).default('top') })).max(100).default([]),
  display: z.object({
    autoplay: z.boolean().default(true),
    seconds: range(2, 60, 6),
    speed: range(0, 3000, 500),
    transition: z.enum(['slide', 'fade']).default('slide'),
    arrows: z.boolean().default(true),
    dots: z.boolean().default(true),
    pauseOnHover: z.boolean().default(true),
    swipe: z.boolean().default(true),
    loop: z.boolean().default(true),
    height: byDevice(100, 900, 420, 340, 280),
    perView: byDevice(1, 6, 1, 1, 1),
    gap: range(0, 48, 12),
    // 0 means as wide as the page.
    maxWidth: range(0, 2400, 1540),
    radius: range(0, 60, 12),
    spacing: range(0, 80, 12),
    animation: z.enum(['none', 'fade', 'rise', 'zoom']).default('rise'),
    hideOn: z.object({ desktop: z.boolean().default(false), tablet: z.boolean().default(false), mobile: z.boolean().default(false) }).prefault({}),
  }).prefault({}),
}).superRefine((slider, ctx) => {
  const seen = new Set<string>();
  slider.slides.forEach((slide, index) => {
    if (seen.has(slide.id)) ctx.addIssue({ code: 'custom', message: 'Two slides share an id', path: ['slides', index, 'id'] });
    seen.add(slide.id);
  });
});

export type Slide = z.infer<typeof slideSchema>;
export type Slider = z.infer<typeof sliderSchema>;
export interface PublicSlider { key: string; position: 'top' | 'bottom'; display: Slider['display']; slides: Array<Omit<Slide, 'status' | 'active' | 'priority' | 'campaign'>>; name: string }

function tracked(url: string, campaign: Slide['campaign']) {
  const params = Object.entries({ utm_source: campaign.source, utm_medium: campaign.medium, utm_campaign: campaign.name }).filter(([, v]) => v);
  if (!url || !params.length || !/^(\/|https:)/i.test(url)) return url;
  const [base = '', ...hash] = url.split('#');
  const query = params.map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&');
  return `${base}${base.includes('?') ? '&' : '?'}${query}${hash.length ? `#${hash.join('#')}` : ''}`;
}

/** The slides visitors may see now. Drafts, paused and out-of-date slides never leave the server. */
export function publicSlider(key: string, slider: Slider, position: 'top' | 'bottom' = 'top', now = new Date()): PublicSlider | null {
  const t = now.getTime();
  const slides = slider.slides
    .filter((s) => s.status === 'published' && s.active && (!s.startsAt || Date.parse(s.startsAt) <= t) && (!s.endsAt || Date.parse(s.endsAt) > t))
    .sort((a, b) => b.priority - a.priority)
    .map(({ status: _status, active: _active, priority: _priority, campaign, ...slide }) => ({ ...slide, url: tracked(slide.url, campaign) }));
  return slides.length ? { key, name: slider.name, position, display: slider.display, slides } : null;
}

/** Sign-in and payment screens only show a slider that names them. */
const QUIET = ['/login', '/register', '/checkout', '/forgot-password', '/reset-password'];

export function placementFor(slider: Slider, address: string): Slider['placements'][number] | undefined {
  const [path = '/', query = ''] = address.split('?');
  if (PRIVATE.some((prefix) => path === prefix || path.startsWith(`${prefix}/`))) return undefined;
  const asked = new URLSearchParams(query);
  const matches = (page: string) => {
    if (page === '*') return !QUIET.some((quiet) => path === quiet || path.startsWith(`${quiet}/`));
    const [route = '', wanted = ''] = page.split('?');
    for (const [name, value] of new URLSearchParams(wanted)) if (asked.get(name) !== value) return false;
    if (!route.includes('[')) return route === path;
    const pattern = route.replace(/\/\[\[\.\.\.[A-Za-z]+\]\]/g, '(?:/.*)?').replace(/\[[^\]]+\]/g, '[^/]+');
    return new RegExp(`^${pattern}$`).test(path);
  };
  // A rule that names the page wins over "every page".
  return slider.placements.find((p) => p.page !== '*' && matches(p.page)) ?? slider.placements.find((p) => p.page === '*' && matches('*'));
}
