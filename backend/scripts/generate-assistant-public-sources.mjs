#!/usr/bin/env node
// Compile the authoritative public & role-scoped UI help, page catalog,
// navigation menus, service categories, and internal link graph directly from
// frontend source files — never internal engineering docs or guessed URLs.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const frontendLib = path.join(root, 'frontend/src/lib');
const frontendApp = path.join(root, 'frontend/src/app');
const pageRoutes = JSON.parse(fs.readFileSync(path.join(frontendLib, 'pageRoutes.json'), 'utf8'));
const validRouteSet = new Set(pageRoutes);

const moduleCache = new Map();

function loadFrontendLib(relPath) {
  const normalized = relPath.endsWith('.ts') || relPath.endsWith('.json') ? relPath : `${relPath}.ts`;
  const fullPath = path.resolve(frontendLib, normalized);
  if (!fullPath.startsWith(frontendLib)) {
    throw new Error(`Refusing dependency outside frontend/src/lib: ${relPath}`);
  }
  if (moduleCache.has(fullPath)) return moduleCache.get(fullPath);
  if (fullPath.endsWith('.json')) {
    const parsed = JSON.parse(fs.readFileSync(fullPath, 'utf8'));
    moduleCache.set(fullPath, parsed);
    return parsed;
  }
  const raw = fs.readFileSync(fullPath, 'utf8');
  const code = ts.transpileModule(raw, {
    compilerOptions: {
      esModuleInterop: true,
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText;
  const mod = { exports: {} };
  moduleCache.set(fullPath, mod.exports);
  vm.runInNewContext(
    code,
    {
      module: mod,
      exports: mod.exports,
      require: (specifier) => {
        if (specifier.startsWith('./') || specifier.startsWith('../')) {
          return loadFrontendLib(path.relative(frontendLib, path.resolve(path.dirname(fullPath), specifier)));
        }
        if (specifier.startsWith('@/lib/')) {
          return loadFrontendLib(specifier.slice('@/lib/'.length));
        }
        throw new Error(`Unexpected public source dependency: ${specifier} in ${relPath}`);
      },
    },
    { filename: fullPath },
  );
  moduleCache.set(fullPath, mod.exports);
  return mod.exports;
}

const helpModule = loadFrontendLib('helpCenter.ts');
const pageDiscoveryModule = loadFrontendLib('pageDiscovery.ts');
const siteCatalogModule = loadFrontendLib('siteCatalog.ts');
const navigationModule = loadFrontendLib('navigation.ts');
const siteFooterModule = loadFrontendLib('siteFooter.ts');
const siteAnswersModule = loadFrontendLib('siteAnswers.ts');
const serviceCategoriesModule = loadFrontendLib('serviceCategories.ts');

function matchesDynamicRoute(pathname) {
  const clean = pathname.split('?')[0].split('#')[0].replace(/\/+$/, '') || '/';
  if (validRouteSet.has(clean)) return true;
  for (const route of pageRoutes) {
    if (!route.includes('[')) continue;
    const pattern = route
      .split('/')
      .map((seg) => {
        if (/^\[\[\.\.\.\w+\]\]$/.test(seg)) return '(?:.*)?';
        if (/^\[\.\.\.\w+\]$/.test(seg)) return '.+';
        if (/^\[\w+\]$/.test(seg)) return '[^/]+';
        return seg.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      })
      .join('/');
    const re = new RegExp(`^${pattern}$`);
    if (re.test(clean)) return true;
  }
  return false;
}

function classifyAccess(href, sitePage, discoveryRow) {
  const clean = href.split('?')[0].split('#')[0].replace(/\/+$/, '') || '/';
  if (clean === '/super-admin/login' || clean === '/dashboard/super-admin' || clean.startsWith('/dashboard/super-admin/')) {
    return {
      visibility: 'ROLE_RESTRICTED',
      allowedRoles: ['SUPER_ADMIN'],
      authOnly: true,
    };
  }
  if (clean === '/control-admin/login' || clean === '/dashboard/control-admin' || clean.startsWith('/dashboard/control-admin/')) {
    return {
      visibility: 'ROLE_RESTRICTED',
      allowedRoles: ['CONTROL_ADMIN', 'SUPER_ADMIN'],
      authOnly: true,
    };
  }
  if (
    clean === '/admin' ||
    clean.startsWith('/admin/') ||
    clean === '/dashboard/admin' ||
    clean.startsWith('/dashboard/admin/')
  ) {
    return {
      visibility: 'ROLE_RESTRICTED',
      allowedRoles: ['ADMIN', 'CONTROL_ADMIN', 'SUPER_ADMIN'],
      authOnly: true,
    };
  }
  const publicVendorRoutes = new Set(['/sell', '/vendor', '/vendor/register', '/vendor/login', '/vendor/success']);
  if (
    !publicVendorRoutes.has(clean) &&
    (clean === '/dashboard/vendor' ||
      clean.startsWith('/dashboard/vendor/') ||
      clean === '/dashboard/store-builder' ||
      clean.startsWith('/dashboard/store-builder/') ||
      clean.startsWith('/vendor/') ||
      clean === '/vendor-settlements')
  ) {
    return {
      visibility: 'ROLE_RESTRICTED',
      allowedRoles: ['VENDOR', 'ADMIN', 'CONTROL_ADMIN', 'SUPER_ADMIN'],
      authOnly: true,
    };
  }
  if (clean === '/dashboard/delivery' || clean.startsWith('/dashboard/delivery/')) {
    return {
      visibility: 'ROLE_RESTRICTED',
      allowedRoles: ['DELIVERY', 'ADMIN', 'CONTROL_ADMIN', 'SUPER_ADMIN'],
      authOnly: true,
    };
  }
  const authOnlyPrefixes = [
    '/wallet',
    '/orders',
    '/profile',
    '/bookings',
    '/messages',
    '/notification-center',
    '/wishlist',
    '/checkout',
    '/dashboard',
    '/account/',
    '/services/private-security/my',
  ];
  const isAuthOnly =
    Boolean(sitePage?.authOnly) ||
    Boolean(siteCatalogModule.isAuthOnlyHref?.(clean)) ||
    (discoveryRow && !discoveryRow.audience.includes('public')) ||
    authOnlyPrefixes.some((p) => clean === p || clean.startsWith(p.endsWith('/') ? p : `${p}/`));
  if (isAuthOnly) {
    return {
      visibility: 'AUTHENTICATED',
      allowedRoles: ['CUSTOMER', 'VENDOR', 'DELIVERY', 'ADMIN', 'CONTROL_ADMIN', 'SUPER_ADMIN'],
      authOnly: true,
    };
  }
  return {
    visibility: 'PUBLIC',
    allowedRoles: ['PUBLIC', 'CUSTOMER', 'VENDOR', 'DELIVERY', 'ADMIN', 'CONTROL_ADMIN', 'SUPER_ADMIN'],
    authOnly: false,
  };
}

function classifyPageType(href, group) {
  const clean = href.split('?')[0];
  if (clean === '/') return 'home';
  if (clean === '/about' || clean === '/trust-reputation' || clean === '/certifications' || clean === '/global-readiness') return 'about';
  if (clean === '/contact' || clean === '/customer-care' || clean === '/support') return 'contact';
  if (clean === '/help' || clean.startsWith('/help/')) return 'help';
  if (clean === '/faq' || clean.endsWith('/faq')) return 'faq';
  if (clean === '/terms' || clean === '/privacy' || clean === '/accessibility' || clean === '/governance-charter') return 'legal';
  if (clean === '/policies' || clean === '/returns' || clean === '/shipping' || clean === '/consent-center') return 'policy';
  if (clean === '/categories') return 'category';
  if (clean === '/blog' || clean.startsWith('/blog/')) return 'blog';
  if (clean === '/forum' || clean.startsWith('/forum/') || clean === '/community-platform') return 'community';
  if (clean === '/sell' || clean === '/vendor' || clean.startsWith('/vendor/') || clean.startsWith('/dashboard/vendor') || clean.startsWith('/dashboard/store-builder')) return 'vendor';
  if (clean.startsWith('/admin') || clean.startsWith('/dashboard/admin') || clean.startsWith('/dashboard/super-admin') || clean.startsWith('/dashboard/control-admin')) return 'admin';
  if (clean === '/delivery' || clean.startsWith('/dashboard/delivery')) return 'delivery';
  if (clean === '/services' || clean.startsWith('/services/')) return 'service';
  if (clean === '/wallet' || clean === '/orders' || clean === '/profile' || clean.startsWith('/dashboard') || clean.startsWith('/account/')) return 'account';
  if (group === 'Shop' || clean === '/products' || clean === '/deals' || clean === '/gift-cards' || clean.startsWith('/gift-cards/') || clean === '/store' || clean === '/auctions' || clean === '/food' || clean === '/pharmacy') return 'marketplace';
  return 'landing';
}

function cleanJsxText(raw) {
  return raw
    .replace(/\{['"`]([^'"`]+)['"`]\}/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&rarr;|→/g, '→')
    .replace(/&middot;/g, '·')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractAppPageDetails(routeHref, bodyCap = 2400, snippetCap = 18) {
  const relDir = routeHref === '/' ? '' : routeHref.slice(1);
  const pageFile = path.join(frontendApp, relDir, 'page.tsx');
  if (!fs.existsSync(pageFile)) return { title: null, description: null, body: '', links: [], truncated: false };
  const src = fs.readFileSync(pageFile, 'utf8');

  const titleMatch =
    src.match(/buildMetadata\(\s*\{[\s\S]*?title:\s*['"`]([^'"`]+)['"`]/) ||
    src.match(/title:\s*['"`]([^'"`]+)['"`]/);
  const descMatch =
    src.match(/buildMetadata\(\s*\{[\s\S]*?description:\s*\n?\s*['"`]([^'"`]+)['"`]/) ||
    src.match(/intro=['"`]([^'"`]+)['"`]/);

  const snippets = [];
  for (const m of src.matchAll(/(?:intro|heading|question|answer)\s*[:=]\s*\n?\s*['"`]([^'"`]{8,500})['"`]/g)) {
    snippets.push(cleanJsxText(m[1]));
  }
  for (const m of src.matchAll(/<(?:p|li|h2|h3)[^>]*>([\s\S]*?)<\/(?:p|li|h2|h3)>/g)) {
    const inner = cleanJsxText(m[1].replace(/\{[^}]{0,120}\}/g, ' '));
    if (inner.length >= 15 && !inner.includes('className=') && !inner.includes('return (')) {
      snippets.push(inner);
    }
  }
  // Tuple arrays such as STEPS / OCCASIONS: ['1', 'Choose a card', 'Pick a WMPC gift card...']
  for (const m of src.matchAll(/\[\s*['"`][^'"`]{1,6}['"`]\s*,\s*['"`]([^'"`]{3,80})['"`]\s*,\s*['"`]([^'"`]{12,240})['"`]\s*\]/g)) {
    snippets.push(`${cleanJsxText(m[1])}: ${cleanJsxText(m[2])}`);
  }

  const links = [];
  for (const m of src.matchAll(/<(?:Link|a)\b[^>]*\bhref=['"`](\/[^'"`#?\s]*(?:\?[^'"`#\s]*)?)['"`][^>]*>([\s\S]*?)<\/(?:Link|a)>/g)) {
    const url = m[1].trim();
    const label = cleanJsxText(m[2].replace(/\{[^}]*\}/g, ' '));
    if (url.startsWith('/') && !url.startsWith('/api/') && label && label.length <= 90) {
      links.push({ label, url });
    }
  }

  const allSnippets = [...new Set(snippets)];
  const dedupedSnippets = allSnippets.slice(0, snippetCap);
  const fullBody = dedupedSnippets.join(' ');
  return {
    title: titleMatch ? cleanJsxText(titleMatch[1]) : null,
    description: descMatch ? cleanJsxText(descMatch[1]) : null,
    // Legal pages carry mandated wording; truncating it makes the assistant
    // misstate the policy, so they get more room than ordinary pages.
    body: fullBody.slice(0, bodyCap),
    links,
    // Text is lost in two ways: more passages than `snippetCap`, or more
    // characters than `bodyCap`. Callers that must not lose any check this.
    truncated: allSnippets.length > snippetCap || fullBody.length > bodyCap,
    passages: allSnippets.length,
    characters: fullBody.length,
  };
}

// 1. Help Center articles (keep exact 35 count & shape + category + internal links)
const helpCategoryBySlug = new Map();
for (const cat of helpModule.HELP_CATEGORIES ?? []) {
  for (const art of cat.articles ?? []) {
    helpCategoryBySlug.set(art.slug, { id: cat.id, title: cat.title, blurb: cat.blurb });
  }
}

const help = helpModule.ALL_HELP_ARTICLES.map((row) => {
  const cat = helpCategoryBySlug.get(row.slug);
  return {
    type: 'website-help',
    slug: row.slug,
    title: row.title,
    excerpt: row.excerpt,
    category: cat?.title ?? 'Help Center',
    categoryId: cat?.id ?? 'general',
    body: row.blocks.flatMap((block) => block.text ?? block.items ?? []).join(' '),
    url: `/help/${row.slug}`,
    keywords: row.keywords,
    links: (row.links ?? [])
      .filter((l) => typeof l?.href === 'string' && matchesDynamicRoute(l.href))
      .map((l) => ({ label: l.label, href: l.href })),
  };
});

// 2. Legacy `navigation` export preserved for backward compatibility
const navigation = pageDiscoveryModule.pageRegistry.filter(
  (row) => row.status === 'implemented' && !row.audience.some((role) => ['admin', 'super-admin', 'delivery'].includes(role)),
);

// 3. Navigation menu locations map
const navLocationsByHref = new Map();
function addNavLocation(href, locationPath) {
  const clean = href.split('?')[0].replace(/\/+$/, '') || '/';
  const list = navLocationsByHref.get(clean) ?? [];
  if (!list.includes(locationPath)) list.push(locationPath);
  navLocationsByHref.set(clean, list);
}

const mainMenuSections = (navigationModule.MAIN_MENU ?? []).map((section) => {
  for (const link of section.links ?? []) {
    addNavLocation(link.href, `Main Menu → ${section.title} → ${link.label}`);
  }
  return {
    title: section.title,
    links: (section.links ?? [])
      .filter((link) => matchesDynamicRoute(link.href))
      .map((link) => ({
        label: link.label,
        href: link.href,
        authOnly: Boolean(link.authOnly),
      })),
  };
});

const footerColumns = (siteFooterModule.buildPrimaryFooterColumns?.(true) ?? []).map((col) => {
  for (const link of col.links ?? []) {
    addNavLocation(link.href, `Global Footer → ${col.title} → ${link.label}`);
  }
  return {
    title: col.title,
    links: (col.links ?? [])
      .filter((link) => matchesDynamicRoute(link.href))
      .map((link) => ({
        label: link.label,
        href: link.href,
        authOnly: Boolean(link.authOnly),
      })),
  };
});

const allPagesSections = (navigationModule.ALL_PAGES ?? []).map((section) => {
  for (const link of section.links ?? []) {
    addNavLocation(link.href, `All Pages Directory → ${section.title} → ${link.label}`);
  }
  return {
    title: section.title,
    links: (section.links ?? [])
      .filter((link) => matchesDynamicRoute(link.href))
      .map((link) => ({
        label: link.label,
        href: link.href,
        authOnly: Boolean(link.authOnly),
      })),
  };
});

// 4. Sitewide FAQ answers mapped by related route
const siteAnswers = siteAnswersModule.WMPC_ANSWERS ?? [];
const answerTextByHref = new Map();
for (const entry of siteAnswers) {
  for (const link of entry.links ?? []) {
    const clean = link.href.split('?')[0].replace(/\/+$/, '') || '/';
    const existing = answerTextByHref.get(clean) ?? [];
    existing.push(`${entry.question} ${entry.answer}`);
    answerTextByHref.set(clean, existing);
  }
}

// 5. Compile complete authoritative Pages registry
const sitePageByHref = new Map((siteCatalogModule.SITE_PAGES ?? []).map((p) => [p.href, p]));
const discoveryByRoute = new Map((pageDiscoveryModule.pageRegistry ?? []).map((p) => [p.route, p]));

const staticRoutes = pageRoutes.filter((r) => !r.includes('[') && r !== '/access-denied' && r !== '/offline' && !r.endsWith('/callback'));
const allKnownHrefs = [...new Set([...sitePageByHref.keys(), ...staticRoutes])].filter((href) => matchesDynamicRoute(href));

function humanizeHref(href) {
  if (href === '/') return 'WMPC Home';
  return href
    .split('/')
    .filter(Boolean)
    .map((part) =>
      part
        .replace(/-/g, ' ')
        .replace(/\b(wmpc|ai|b2b|rfq|smm|sms|api|bi|soc|seo|ng|iam|erp|crm|esg|clm|kb)\b/gi, (m) => m.toUpperCase())
        .replace(/\b\w/g, (c) => c.toUpperCase()),
    )
    .join(' — ');
}

function inferParentHref(href) {
  if (href === '/') return null;
  const specialParents = {
    '/privacy': '/policies',
    '/terms': '/policies',
    '/returns': '/policies',
    '/shipping': '/policies',
    '/accessibility': '/policies',
    '/consent-center': '/policies',
    '/faq': '/help',
    '/customer-care': '/help',
    '/support': '/help',
    '/sell': '/vendor',
    '/categories': '/products',
    '/deals': '/products',
    '/auctions': '/products',
    '/track-order': '/orders',
  };
  if (specialParents[href] && allKnownHrefs.includes(specialParents[href])) {
    return specialParents[href];
  }
  const segments = href.split('/').filter(Boolean);
  for (let i = segments.length - 1; i >= 1; i -= 1) {
    const candidate = `/${segments.slice(0, i).join('/')}`;
    if (allKnownHrefs.includes(candidate)) return candidate;
  }
  return '/';
}

// Legal pages are kept whole. The limits only exist to notice a runaway
// extraction; a page that reaches either one stops the generator (below).
// 2026-11-11: the Privacy Policy grew past the previous 18 passages / 5,000
// characters when its "Analytics" section was added, which silently dropped
// the paragraphs saying what is not measured and how to withdraw.
//
// The two environment variables let a test lower a limit to prove that the
// generator stops. They are read only together with --check, which never
// writes the file, so they cannot produce a shortened snapshot.
function legalPageLimit(variable, fallback) {
  const raw = process.argv.includes('--check') ? process.env[variable] : undefined;
  const value = raw === undefined ? Number.NaN : Number(raw);
  return Number.isInteger(value) && value > 0 ? value : fallback;
}
const LEGAL_PAGE_SNIPPET_CAP = legalPageLimit('WMPC_LEGAL_PAGE_SNIPPET_CAP', 60);
const LEGAL_PAGE_BODY_CAP = legalPageLimit('WMPC_LEGAL_PAGE_BODY_CAP', 12000);

const rawPages = allKnownHrefs.map((href) => {
  const sitePage = sitePageByHref.get(href);
  const discoveryRow = discoveryByRoute.get(href);
  const cleanHref = href.split('?')[0].split('#')[0].replace(/\/+$/, '') || '/';
  const isLegalPage = ['/terms', '/privacy', '/accessibility', '/governance-charter'].includes(cleanHref);
  const extracted = extractAppPageDetails(href, isLegalPage ? LEGAL_PAGE_BODY_CAP : 2400, isLegalPage ? LEGAL_PAGE_SNIPPET_CAP : 18);
  if (isLegalPage && extracted.truncated) {
    // A cut-off policy is worse than none: the assistant would describe what a
    // notice allows and leave out what it promises. Refuse to write the file.
    console.error(
      `generate-assistant-public-sources: the text of ${cleanHref} no longer fits `
      + `(${extracted.passages} passages, ${extracted.characters} characters; `
      + `limits ${LEGAL_PAGE_SNIPPET_CAP} and ${LEGAL_PAGE_BODY_CAP}). `
      + 'Raise LEGAL_PAGE_SNIPPET_CAP / LEGAL_PAGE_BODY_CAP in this script so the whole page is kept.',
    );
    process.exit(1);
  }
  const access = classifyAccess(href, sitePage, discoveryRow);
  const title = sitePage?.label ?? discoveryRow?.name ?? extracted.title ?? humanizeHref(href);
  const description =
    sitePage?.description ??
    discoveryRow?.description ??
    extracted.description ??
    `${title} workspace and resources on Windels Marketplace Community.`;
  const faqSupplement = (answerTextByHref.get(href) ?? []).slice(0, 3).join(' ');
  const content = [description, extracted.body, faqSupplement].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
  const group = sitePage?.group ?? (access.allowedRoles.includes('PUBLIC') ? 'Marketplace' : 'Workspace');
  const pageType = classifyPageType(href, group);
  const parentHref = inferParentHref(href);
  const keywords = [
    ...new Set([
      ...(discoveryRow?.keywords ?? []),
      ...title.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length >= 2),
      ...href.split('/').filter(Boolean).flatMap((s) => s.split('-')).filter((w) => w.length >= 2),
    ]),
  ];
  return {
    href,
    title,
    pageTitle: extracted.title && extracted.title !== title ? extracted.title : title,
    description,
    content,
    pageType,
    group,
    badge: sitePage?.badge ?? null,
    parentHref,
    childHrefs: [],
    navigationLocations: navLocationsByHref.get(href) ?? [],
    visibility: access.visibility,
    allowedRoles: access.allowedRoles,
    authOnly: access.authOnly,
    keywords,
    extractedLinks: extracted.links,
  };
});

const pageMap = new Map(rawPages.map((p) => [p.href, p]));
for (const page of rawPages) {
  if (page.parentHref && pageMap.has(page.parentHref) && page.parentHref !== '/') {
    pageMap.get(page.parentHref).childHrefs.push(page.href);
  }
}

const pages = rawPages.map(({ extractedLinks: _extractedLinks, ...rest }) => ({
  ...rest,
  childHrefs: rest.childHrefs.sort(),
}));

// 6. Authoritative Internal Website Link Graph (validated against real routes)
const linkMap = new Map();
function registerLink({ title, url, sourcePage, linkType }) {
  if (!url || typeof url !== 'string' || !url.startsWith('/') || url.startsWith('//') || url.startsWith('/api/')) {
    return;
  }
  const cleanPath = url.split('?')[0].split('#')[0].replace(/\/+$/, '') || '/';
  if (!matchesDynamicRoute(cleanPath)) {
    return; // Never register broken or non-existent routes
  }
  const destPage = pageMap.get(cleanPath);
  const access = destPage
    ? { visibility: destPage.visibility, allowedRoles: destPage.allowedRoles, authOnly: destPage.authOnly }
    : classifyAccess(cleanPath, null, null);
  const key = `${url}::${title.toLowerCase().trim()}::${linkType}`;
  if (linkMap.has(key)) {
    const existing = linkMap.get(key);
    if (sourcePage && !existing.sourcePages.includes(sourcePage)) {
      existing.sourcePages.push(sourcePage);
    }
    return;
  }
  linkMap.set(key, {
    title: title.trim(),
    url,
    destinationPath: cleanPath,
    destinationTitle: destPage?.title ?? humanizeHref(cleanPath),
    sourcePage,
    sourcePages: sourcePage ? [sourcePage] : [],
    linkType,
    navigationPath: (navLocationsByHref.get(cleanPath) ?? [])[0] ?? null,
    visibility: access.visibility,
    allowedRoles: access.allowedRoles,
    authOnly: access.authOnly,
  });
}

for (const section of mainMenuSections) {
  for (const link of section.links) {
    registerLink({ title: link.label, url: link.href, sourcePage: `Main Menu (${section.title})`, linkType: 'navigation' });
  }
}
for (const col of footerColumns) {
  for (const link of col.links) {
    registerLink({ title: link.label, url: link.href, sourcePage: `Global Footer (${col.title})`, linkType: 'footer' });
  }
}
for (const page of rawPages) {
  registerLink({
    title: page.title,
    url: page.href,
    sourcePage: page.navigationLocations[0] ?? `Site Directory (${page.group})`,
    linkType: page.authOnly ? 'account' : page.pageType === 'policy' || page.pageType === 'legal' ? 'policy' : 'directory',
  });
  for (const l of page.extractedLinks) {
    registerLink({ title: l.label, url: l.url, sourcePage: page.href, linkType: 'contextual' });
  }
}
for (const article of help) {
  registerLink({ title: article.title, url: article.url, sourcePage: '/help', linkType: 'help' });
  for (const l of article.links) {
    registerLink({ title: l.label, url: l.href, sourcePage: article.url, linkType: 'contextual' });
  }
}

const links = [...linkMap.values()];

// 7. Service Categories & Subcategories from serviceCategories.ts
const serviceCategories = (serviceCategoriesModule.SERVICE_CATEGORIES ?? []).map((cat) => {
  const summary = cat.description ?? cat.summary ?? '';
  const subcategories =
    cat.subs ??
    summary
      .replace(/\s+work$/i, '')
      .split(/,\s*|\s+and\s+/i)
      .map((s) => s.trim())
      .filter((s) => s.length >= 3)
      .map((s) => s.charAt(0).toUpperCase() + s.slice(1));
  return {
    slug: cat.slug,
    name: cat.label ?? cat.name ?? cat.slug,
    summary,
    subcategories,
    url: `/services?category=${encodeURIComponent(cat.slug)}`,
    listingsUrl: `/services/listings?serviceCategory=${encodeURIComponent(cat.slug)}`,
  };
});

// 8. Help Categories hierarchy
const helpCategories = (helpModule.HELP_CATEGORIES ?? []).map((cat) => ({
  id: cat.id,
  title: cat.title,
  description: cat.blurb,
  url: `/help#${cat.id}`,
  articleSlugs: (cat.articles ?? []).map((a) => a.slug),
}));

const snapshot = {
  help,
  helpCategories,
  navigation,
  pages,
  menus: {
    mainMenu: mainMenuSections,
    footerColumns,
    allPages: allPagesSections,
  },
  links,
  serviceCategories,
  validRoutes: pageRoutes,
};

const output = path.join(root, 'backend/src/data/assistantPublicSources.json');
const content = `${JSON.stringify(snapshot, null, 2)}\n`;

if (process.argv.includes('--check')) {
  if (!fs.existsSync(output) || fs.readFileSync(output, 'utf8') !== content) {
    console.error('Assistant public source snapshot is stale. Run npm run assistant:sources:generate.');
    process.exit(1);
  }
  console.log(
    `Assistant public sources synchronized: ${help.length} help articles, ${navigation.length} navigation entries, ${pages.length} pages, ${links.length} internal links`,
  );
} else {
  fs.mkdirSync(path.dirname(output), { recursive: true });
  fs.writeFileSync(output, content);
  console.log(
    `Generated ${output} (${help.length} help articles, ${pages.length} pages, ${links.length} internal links, ${serviceCategories.length} service categories)`,
  );
}
