/**
 * The pages the website builder can edit, taken from the generated route list
 * so it always matches the real site.
 */
import routes from './pageRoutes.json';
/** Pages whose metadata reads the builder, through `withPageSeo`. */
import seoPages from './seoPages.json';

/** Signed-in workspaces keep their own layouts. */
const PRIVATE = ['/dashboard', '/admin', '/super-admin', '/control-admin', '/vendor', '/api'];
/** Text-only pages. Mirrors the server, which enforces it. */
const REPLACEABLE = new Set(['/about', '/contact', '/faq', '/terms', '/shipping']);
/** Shown through other routes and not useful to edit on their own. */
const NOT_A_PAGE = new Set(['/pages/[slug]', '/s/[store]/[[...slug]]', '/auth/oauth/callback']);

const isPrivate = (path: string) => PRIVATE.some((prefix) => path === prefix || path.startsWith(`${prefix}/`));
export const isLandingPage = (page: string) => /^\/pages\/[a-z0-9-]+$/.test(page);
export const canReplaceContent = (page: string) => REPLACEABLE.has(page) || isLandingPage(page);
export const supportsSeo = (page: string) => (seoPages as string[]).includes(page) || isLandingPage(page);
export const isTemplatePage = (page: string) => page.includes('[');

export const WEBSITE_PAGES: string[] = (routes as string[]).filter((route) => !isPrivate(route) && !NOT_A_PAGE.has(route));

const literal = new Set(WEBSITE_PAGES.filter((route) => !isTemplatePage(route)));
const templates = WEBSITE_PAGES.filter(isTemplatePage).map((route) => ({
  route,
  match: new RegExp(`^${route.replace(/\[[^\]]+\]/g, '[^/]+')}$`),
}));

/** The builder page that controls an address, or null. The homepage is handled separately. */
export function websitePageFor(pathname: string | null): string | null {
  if (!pathname || pathname === '/' || isPrivate(pathname)) return null;
  if (literal.has(pathname) || isLandingPage(pathname)) return pathname;
  return templates.find((t) => t.match.test(pathname))?.route ?? null;
}

export function pageName(page: string): string {
  if (page === '/') return 'Homepage';
  const words = page.split('/').filter(Boolean).map((part) => (part.startsWith('[') ? 'detail' : part.replace(/-/g, ' ')));
  const name = words.join(' · ');
  return name.charAt(0).toUpperCase() + name.slice(1);
}
