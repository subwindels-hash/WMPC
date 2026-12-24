import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import pageRoutes from '@/lib/pageRoutes.json';
import { SITE_PAGES } from '@/lib/siteCatalog';
import {
  CATALOGUE_PATTERNS,
  KEPT_QUERY_PARAMETERS,
  UNMATCHED_PATH,
  classifyPath,
  createPageMatcher,
  describeAllPages,
  keptQuery,
  looksLikePersonalData,
  matchPagePattern,
  normalizePathname,
  pageLocation,
  reportableSearchTerm,
  sanitizeReferrer,
} from '@/lib/analytics/routes';

// ---------------------------------------------------------------------------
// Google Analytics — which pages may be measured, and under what address.
//
// The rule under test is default-deny: a page is `standard` (templated
// address, shopping and sign-in events only) unless it is on the explicit
// catalogue list, and nothing is reported from the excluded sections.
// ---------------------------------------------------------------------------

const ORIGIN = 'https://shop.example';
const ALL = describeAllPages();
const patternsIn = (area: string, reason?: string) => ALL
  .filter((page) => page.area === area && (reason === undefined || page.excludedBecause === reason))
  .map((page) => page.pattern)
  .sort();

describe('every page of the site is classified', () => {
  it('covers the generated page list exactly, one answer per page', () => {
    expect(ALL.map((page) => page.pattern)).toEqual(pageRoutes);
    expect(new Set(ALL.map((page) => page.pattern)).size).toBe((pageRoutes as string[]).length);
    for (const page of ALL) expect(['excluded', 'standard', 'catalogue']).toContain(page.area);
  });

  it('pins how many pages fall in each area — a change here is a decision, not a side effect', () => {
    const count = (area: string) => ALL.filter((page) => page.area === area).length;
    // Buyer and vendor licensing use page categories; staff licensing and token links stay private.
    for (const pattern of ['/library/licenses', '/vendor/products/licensing']) {
      expect(ALL.find(page => page.pattern === pattern)?.area).toBe('standard');
    }
    expect(ALL.find(page => page.pattern === '/dashboard/admin/licensing')?.excludedBecause).toBe('staff');
    expect({ total: ALL.length, excluded: count('excluded'), standard: count('standard'), catalogue: count('catalogue') })
      // 2026-12-16: 353 -> 358 pages, standard 150 -> 155 (excluded and
      // catalogue unchanged). The five: /email-verification-required,
      // /developer/licensing/v1, /software-licensing, /license/verify and
      // /software — all default-deny standard pages, none catalogue-worthy.
      // 2026-12-22: 358 -> 360 pages, standard 155 -> 157 (excluded and
      // catalogue unchanged). Government Services & Payments Slice 1
      // (FF-2026-12-22-government-services): /services/government and
      // /services/government/[id] — public standard pages.
      // 2026-12-23: 360 -> 366, automotive marketplace. Five standard pages
      // under /cars and one staff page (/dashboard/admin/automotive).
      // Then 366 -> 369: /cars/parts, /cars/sell/parts and the parts admin page.
      // Then 369 -> 371: the supplier centre and the supplier admin page.
      // 371 -> 373: the Homepage Builder and its preview, both staff pages.
      .toEqual({ total: 373, excluded: 174, standard: 165, catalogue: 34 });
    const reasons: Record<string, number> = {};
    for (const page of ALL) if (page.excludedBecause) reasons[page.excludedBecause] = (reasons[page.excludedBecause] ?? 0) + 1;
    expect(reasons).toEqual({ staff: 83, console: 57, health: 18, credential: 14, identity: 2 });
  });

  it('the eleven pages of Visitor Intelligence (the site\'s own statistics, on main since PR #187) are staff areas: never measured', () => {
    // 328 -> 339 pages, 156 -> 167 excluded, 66 -> 77 staff: these eleven and nothing else.
    const theirs = ALL.filter((page) => /^\/dashboard\/(admin|super-admin)\/(traffic-sources|visitor-analytics|visitor-map|visitor-reports|who-online|analytics-configuration)$/.test(page.pattern));
    expect(theirs.map((page) => page.pattern)).toEqual([
      '/dashboard/admin/traffic-sources', '/dashboard/admin/visitor-analytics', '/dashboard/admin/visitor-map',
      '/dashboard/admin/visitor-reports', '/dashboard/admin/who-online',
      '/dashboard/super-admin/analytics-configuration', '/dashboard/super-admin/traffic-sources',
      '/dashboard/super-admin/visitor-analytics', '/dashboard/super-admin/visitor-map',
      '/dashboard/super-admin/visitor-reports', '/dashboard/super-admin/who-online',
    ]);
    for (const page of theirs) expect([page.area, page.excludedBecause], page.pattern).toEqual(['excluded', 'staff']);
  });

  it('pins the catalogue list: the only pages product, list, search and enquiry events can come from', () => {
    expect(patternsIn('catalogue')).toEqual([
      '/', '/animal-livestock', '/auctions', '/auctions/[id]', '/b2b', '/blog', '/blog/[slug]', '/categories',
      '/courses/[id]', '/deals', '/events', '/events/[id]', '/food', '/food-vendors', '/gift-cards', '/help',
      '/help/[slug]', '/learning', '/live', '/marketplaces', '/pages/[slug]', '/products', '/products/[id]',
      '/products/top-selling', '/professional-services', '/recommendations', '/s/[store]/[[...slug]]', '/search',
      '/services', '/services/[id]', '/services/listings/[id]', '/store', '/stores/[vendorId]', '/stream/[id]',
    ].sort());
  });

  it('every entry of the catalogue table is a page of the site: a renamed or removed page cannot leave a dead entry behind', () => {
    expect(CATALOGUE_PATTERNS.filter((pattern) => !(pageRoutes as string[]).includes(pattern))).toEqual([]);
    expect([...CATALOGUE_PATTERNS].sort()).toEqual(patternsIn('catalogue'));
    expect(new Set(CATALOGUE_PATTERNS).size).toBe(CATALOGUE_PATTERNS.length);
  });

  it('pins the pages that report their real address: public content only', () => {
    expect(ALL.filter((page) => page.realPath).map((page) => page.pattern).sort()).toEqual([
      '/auctions/[id]', '/blog/[slug]', '/courses/[id]', '/events/[id]', '/help/[slug]', '/pages/[slug]',
      '/products/[id]', '/s/[store]/[[...slug]]', '/stores/[vendorId]', '/stream/[id]',
    ]);
  });

  it('an excluded page reports no path, no title, no product and no list', () => {
    for (const page of ALL.filter((entry) => entry.area === 'excluded')) {
      expect(classifyPath(page.pattern)).toEqual({
        pattern: page.pattern, area: 'excluded', excludedBecause: page.excludedBecause, path: '', title: '', productId: null, list: null,
      });
    }
  });

  it('a standard page reports its pattern, never a real address, and has no list', () => {
    for (const page of ALL.filter((entry) => entry.area === 'standard')) {
      const real = page.pattern.replace(/\[\[?\.{0,3}[^\]]+\]?\]/g, '4821');
      const route = classifyPath(real);
      expect(route.pattern).toBe(page.pattern);
      expect(route.path).toBe(page.pattern);
      expect(route.path).not.toContain('4821');
      expect(route.list).toBeNull();
      expect(route.productId).toBeNull();
      expect(route.title).not.toBe('');
    }
  });
});

describe('excluded sections', () => {
  it.each([
    ['/admin', 'staff'], ['/admin/login', 'staff'], ['/dashboard/admin', 'staff'], ['/dashboard/admin/settings', 'staff'],
    ['/dashboard/admin/google-analytics', 'staff'], ['/dashboard/super-admin', 'staff'], ['/dashboard/control-admin', 'staff'],
    ['/control-admin/login', 'staff'], ['/super-admin/login', 'staff'], ['/pos', 'staff'],
    ['/pharmacy', 'health'], ['/pharmacy/medicines/55', 'health'], ['/pharmacy/prescriptions', 'health'],
    ['/health', 'health'], ['/health/consultations/9', 'health'], ['/dashboard/vendor/pharmacy', 'health'],
    ['/identity-verification', 'identity'], ['/digital-identity', 'identity'],
    ['/invoice/abcDEF123token', 'credential'], ['/wishlist/shared/tok_9f8e', 'credential'],
    ['/gift-cards/claim/CODE-1234', 'credential'], ['/gift-cards/card/SER123', 'credential'], ['/gift-cards/verify/REF9', 'credential'],
    ['/track/TRK123456', 'credential'], ['/r/friendcode', 'credential'], ['/reset-password', 'credential'], ['/verify-email', 'credential'],
    ['/auth/oauth/callback', 'credential'], ['/checkout/tg', 'credential'], ['/checkout/wa', 'credential'],
    ['/account/link-telegram', 'credential'], ['/telegram-mini-app', 'credential'],
  ])('%s is excluded (%s)', (pathname, reason) => {
    const route = classifyPath(pathname);
    expect(route.area).toBe('excluded');
    expect(route.excludedBecause).toBe(reason);
    expect(pageLocation(route, ORIGIN, '?utm_source=x')).toBeNull();
  });

  it('covers pages that do not exist yet, and mistyped or differently-cased addresses, beneath an excluded section', () => {
    for (const pathname of ['/pharmacy/some/new/page', '/Pharmacy/Medicines/55', '/DASHBOARD/ADMIN/anything', '/admin/not-a-page', '/health/x/y/z', '/invoice/a/b', '/auth/anything/new']) {
      expect(classifyPath(pathname).area).toBe('excluded');
    }
  });

  it('a prefix covers the section, not every address that merely starts with the same letters', () => {
    for (const pathname of ['/recommendations', '/register', '/returns', '/tracking-preferences', '/administrator', '/posts']) {
      expect(classifyPath(pathname).excludedBecause).not.toBe('credential');
      expect(classifyPath(pathname).excludedBecause).not.toBe('staff');
    }
    expect(classifyPath('/recommendations').area).toBe('catalogue');
    expect(classifyPath('/register').area).toBe('standard');
  });

  it('excludes every operator workspace of the site catalogue except the vendor back office', () => {
    const consoles = SITE_PAGES.filter((page) => page.group === 'Platform');
    expect(consoles.length).toBeGreaterThan(50);
    for (const page of consoles) {
      const route = classifyPath(page.href);
      if (page.href === '/vendor' || page.href.startsWith('/vendor/')) expect(route.area).toBe('standard');
      else expect(route.area).toBe('excluded');
    }
    expect(patternsIn('excluded', 'console')).toContain('/secrets');
    expect(patternsIn('excluded', 'console')).toContain('/crm');
  });
});

describe('default-deny', () => {
  it('a page that is on no list is standard: templated address, no product, no list', () => {
    expect(classifyPath('/dashboard/invoices/812345')).toMatchObject({ pattern: '/dashboard/invoices/[id]', area: 'standard', path: '/dashboard/invoices/[id]', productId: null, list: null });
    expect(classifyPath('/orders')).toMatchObject({ area: 'standard', path: '/orders' });
    expect(classifyPath('/communities/44')).toMatchObject({ area: 'standard', path: '/communities/[id]' });
    expect(classifyPath('/forum/9001')).toMatchObject({ area: 'standard', path: '/forum/[topicId]' });
    expect(classifyPath('/services/providers/3141')).toMatchObject({ area: 'standard', path: '/services/providers/[userId]' });
    expect(classifyPath('/checkout')).toMatchObject({ area: 'standard', path: '/checkout' });
    expect(classifyPath('/cart')).toMatchObject({ area: 'standard', path: '/cart' });
  });

  it('an address that is not a page of this site is reported as one fixed placeholder, never as typed', () => {
    for (const pathname of ['/no-such-page', '/ada@example.com', '/orders/812345', '/x/y/z/08031234567']) {
      expect(matchPagePattern(pathname)).toBeNull();
      const route = classifyPath(pathname);
      expect(route).toMatchObject({ pattern: null, area: 'standard', path: UNMATCHED_PATH, title: 'Page not found', productId: null, list: null });
      expect(pageLocation(route, ORIGIN, '')).toBe(`${ORIGIN}${UNMATCHED_PATH}`);
    }
    expect(matchPagePattern('/no-such-page')).toBeNull();
  });

  it('service pages are catalogue pages but keep their pattern: a service can be medical or legal', () => {
    expect(classifyPath('/services/812')).toMatchObject({ area: 'catalogue', path: '/services/[id]' });
    expect(classifyPath('/services/listings/77')).toMatchObject({ area: 'catalogue', path: '/services/listings/[id]' });
  });
});

describe('addresses', () => {
  it('normalises a path: no query, no fragment, no repeated or trailing slashes', () => {
    expect(normalizePathname('/products/12/?a=1#top')).toBe('/products/12');
    expect(normalizePathname('//products///12//')).toBe('/products/12');
    expect(normalizePathname('')).toBe('/');
    expect(normalizePathname('/')).toBe('/');
    expect(normalizePathname('products')).toBe('/products');
  });

  it('matches the way the router does: a fixed page beats a dynamic one, a dynamic one beats a catch-all', () => {
    expect(matchPagePattern('/products/top-selling')).toBe('/products/top-selling');
    expect(matchPagePattern('/products/123')).toBe('/products/[id]');
    expect(matchPagePattern('/s/acme')).toBe('/s/[store]/[[...slug]]');
    expect(matchPagePattern('/s/acme/shoes/red')).toBe('/s/[store]/[[...slug]]');
    expect(matchPagePattern('/services/listings/9')).toBe('/services/listings/[id]');
  });

  it('an address deeper or shallower than any page is no page — it is never filed under a page it merely starts like', () => {
    for (const pathname of ['/products/123/reviews', '/blog/a/b', '/stores/44/staff', '/services/listings/9/book', '/events/5/attendees/ada', '/courses']) {
      expect(matchPagePattern(pathname)).toBeNull();
      expect(classifyPath(pathname)).toMatchObject({ pattern: null, path: UNMATCHED_PATH, productId: null, list: null });
    }
  });

  describe('the matching rule, on a list of its own', () => {
    const match = createPageMatcher([
      '/a/b', '/a/[id]', '/a/[...rest]', '/[x]/b', '/c/[y]/d', '/c/[...z]', '/e/[id]', '/e/[id]/[[...more]]', '/f/[[...all]]', '/g/[one]/[two]',
    ]);

    it('a fixed page beats everything', () => {
      expect(match('/a/b')).toBe('/a/b');
    });

    it('a dynamic page beats a catch-all, whatever order they were listed in', () => {
      expect(match('/a/5')).toBe('/a/[id]');
      expect(match('/c/1/d')).toBe('/c/[y]/d');
      expect(createPageMatcher(['/a/[...rest]', '/a/[id]'])('/a/5')).toBe('/a/[id]');
      expect(createPageMatcher(['/a/[[...rest]]', '/a/[...other]', '/a/[id]'])('/a/5')).toBe('/a/[id]');
    });

    it('a fixed first segment beats a dynamic first segment', () => {
      expect(match('/a/q')).toBe('/a/[id]');
      expect(match('/q/b')).toBe('/[x]/b');
      expect(createPageMatcher(['/[x]/b', '/a/[y]'])('/a/b')).toBe('/a/[y]');
      expect(createPageMatcher(['/a/[y]', '/[x]/b'])('/a/b')).toBe('/a/[y]');
    });

    it('a catch-all takes what is left; an optional one also matches its own folder', () => {
      expect(match('/a/5/6')).toBe('/a/[...rest]');
      expect(match('/a/b/c')).toBe('/a/[...rest]');
      expect(match('/c/1/e')).toBe('/c/[...z]');
      expect(match('/c')).toBeNull();
      expect(match('/f')).toBe('/f/[[...all]]');
      expect(match('/f/1/2/3')).toBe('/f/[[...all]]');
      expect(createPageMatcher(['/a/[...rest]', '/a/[[...maybe]]'])('/a/1')).toBe('/a/[...rest]');
      expect(createPageMatcher(['/a/[[...maybe]]', '/a/[...rest]'])('/a')).toBe('/a/[[...maybe]]');
    });

    it('a page comes before the optional catch-all beneath it', () => {
      expect(match('/e/5')).toBe('/e/[id]');
      expect(match('/e/5/6')).toBe('/e/[id]/[[...more]]');
      expect(createPageMatcher(['/e/[id]/[[...more]]', '/e/[id]'])('/e/5')).toBe('/e/[id]');
    });

    it('one dynamic segment is one segment: it never reaches across a slash', () => {
      expect(match('/g/1/2')).toBe('/g/[one]/[two]');
      expect(match('/g/1')).toBeNull();
      expect(match('/g/1/2/3')).toBeNull();
      expect(match('/e')).toBeNull();
    });

    it('characters that mean something in a pattern are matched literally', () => {
      const literal = createPageMatcher(['/a.b/[id]', '/c+d/[id]', '/(group)/[id]']);
      expect(literal('/a.b/1')).toBe('/a.b/[id]');
      expect(literal('/axb/1')).toBeNull();
      expect(literal('/c+d/1')).toBe('/c+d/[id]');
      expect(literal('/ccd/1')).toBeNull();
      expect(literal('/(group)/1')).toBe('/(group)/[id]');
    });

    it('nothing matches an empty list, and the path is normalised first', () => {
      expect(createPageMatcher([])('/')).toBeNull();
      expect(match('//a//5/?x=1#y')).toBe('/a/[id]');
    });
  });

  it('a product page reports its real address only for a well-formed product id, and is marked for screening', () => {
    expect(classifyPath('/products/123')).toMatchObject({ area: 'catalogue', path: '/products/123', productId: 123, title: 'Product' });
    for (const pathname of ['/products/abc', '/products/0', '/products/12a', '/products/1234567890123', '/products/ada@example.com']) {
      expect(classifyPath(pathname)).toMatchObject({ pattern: '/products/[id]', path: '/products/[id]', productId: null });
    }
  });

  it('other real addresses are reported only when nothing in them looks personal', () => {
    expect(classifyPath('/blog/how-to-sell').path).toBe('/blog/how-to-sell');
    expect(classifyPath('/stores/44').path).toBe('/stores/44');
    expect(classifyPath('/blog/ada@example.com').path).toBe('/blog/[slug]');
    expect(classifyPath('/blog/ada%40example.com').path).toBe('/blog/[slug]');
    expect(classifyPath('/blog/two%20words').path).toBe('/blog/[slug]');
    expect(classifyPath('/blog/%E0%A4%A').path).toBe('/blog/[slug]');
    expect(classifyPath(`/blog/${'a'.repeat(220)}`).path).toBe('/blog/[slug]');
  });

  it('lists are reportable from the catalogue, search and store pages only', () => {
    expect(ALL.filter((page) => classifyPath(page.pattern).list !== null).map((page) => page.pattern).sort())
      .toEqual(['/products', '/search', '/stores/[vendorId]']);
    expect(classifyPath('/search').list).toEqual({ id: 'search_results', name: 'Search results' });
  });

  it('keeps campaign and ad-click parameters and drops everything else from a query string', () => {
    expect(KEPT_QUERY_PARAMETERS).toEqual([
      'utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'utm_id',
      'utm_source_platform', 'utm_creative_format', 'utm_marketing_tactic',
      'gclid', 'dclid', 'gbraid', 'wbraid', 'gad_source', 'srsltid',
    ]);
    expect(keptQuery('?q=malaria+tablets&utm_source=news&token=abc&email=ada%40example.com&gclid=Cj0K')).toBe('?utm_source=news&gclid=Cj0K');
    expect(keptQuery('q=shoes&page=2&orderId=991')).toBe('');
    expect(keptQuery('')).toBe('');
    // A fixed order, whatever order they arrived in.
    expect(keptQuery('?gclid=1a&utm_medium=cpc&utm_source=g')).toBe('?utm_source=g&utm_medium=cpc&gclid=1a');
  });

  it('drops a kept parameter whose value is personal-looking or very long', () => {
    expect(keptQuery('?utm_source=ada%40example.com&utm_medium=email')).toBe('?utm_medium=email');
    expect(keptQuery('?utm_content=0803-123-4567&utm_campaign=promo')).toBe('?utm_campaign=promo');
    expect(keptQuery(`?utm_term=${'x'.repeat(201)}&utm_id=7`)).toBe('?utm_id=7');
  });

  it('builds the reported address from this origin, the reported path and the kept parameters — never the browser address', () => {
    expect(pageLocation(classifyPath('/dashboard/invoices/812345'), ORIGIN, '?ref=PAY-123&utm_source=mail')).toBe(`${ORIGIN}/dashboard/invoices/[id]?utm_source=mail`);
    expect(pageLocation(classifyPath('/search'), ORIGIN, '?q=insulin')).toBe(`${ORIGIN}/search`);
    expect(pageLocation(classifyPath('/products/123'), ORIGIN, '')).toBe(`${ORIGIN}/products/123`);
  });
});

describe('referrer', () => {
  it('another site is reported as its origin only', () => {
    expect(sanitizeReferrer('https://www.google.com/search?q=cheap+insulin', ORIGIN)).toBe('https://www.google.com/');
    expect(sanitizeReferrer('https://checkout.paystack.com/0peioxfhpn', ORIGIN)).toBe('https://checkout.paystack.com/');
    expect(sanitizeReferrer('https://accounts.google.com/o/oauth2/v2/auth?state=secret#frag', ORIGIN)).toBe('https://accounts.google.com/');
  });

  it('this site is reported the way that page itself would be', () => {
    expect(sanitizeReferrer(`${ORIGIN}/dashboard/invoices/812345?ref=PAY-1`, ORIGIN)).toBe(`${ORIGIN}/dashboard/invoices/[id]`);
    expect(sanitizeReferrer(`${ORIGIN}/orders/812345`, ORIGIN)).toBe(`${ORIGIN}/(not-found)`);
    expect(sanitizeReferrer(`${ORIGIN}/blog/how-to-sell`, ORIGIN)).toBe(`${ORIGIN}/blog/how-to-sell`);
    expect(sanitizeReferrer(`${ORIGIN}/pharmacy/medicines/55`, ORIGIN)).toBe(`${ORIGIN}/`);
    expect(sanitizeReferrer(`${ORIGIN}/dashboard/admin/users`, ORIGIN)).toBe(`${ORIGIN}/`);
  });

  it('a product page of this site is given as its pattern: it could be a pharmacy product and cannot be checked here', () => {
    expect(sanitizeReferrer(`${ORIGIN}/products/777`, ORIGIN)).toBe(`${ORIGIN}/products/[id]`);
  });

  it('is empty when there is none or it cannot be read', () => {
    expect(sanitizeReferrer('', ORIGIN)).toBe('');
    expect(sanitizeReferrer('not a url', ORIGIN)).toBe('');
    expect(sanitizeReferrer('android-app://com.google.android.gm/', ORIGIN)).toBe('');
  });
});

describe('search terms', () => {
  it('reports a normal term, trimmed and lower-cased so the same search counts once', () => {
    expect(reportableSearchTerm('  Red   Shoes ')).toBe('red shoes');
  });

  it.each([
    ['', 'empty'], ['a', 'one character'], ['x'.repeat(101), 'very long'],
    ['ada@example.com', 'an email address'], ['order for ada%40example.com', 'an encoded email address'],
    ['0803 123 4567', 'a phone number'], ['+234 (803) 123-4567', 'a phone number with separators'],
    ['WMPC-20261110-0042', 'an order number'], ['4111111111111111', 'a card-like number'],
  ])('drops %j (%s)', (term) => {
    expect(reportableSearchTerm(term)).toBeNull();
  });

  it('drops anything that is not text', () => {
    for (const value of [null, undefined, 42, ['shoes'], { q: 'shoes' }]) expect(reportableSearchTerm(value)).toBeNull();
  });

  it('recognises personal-looking text', () => {
    expect(looksLikePersonalData('size 42 shoes')).toBe(false);
    expect(looksLikePersonalData('iphone 15 pro 256gb')).toBe(false);
    expect(looksLikePersonalData('call 08031234567')).toBe(true);
    expect(looksLikePersonalData('a@b')).toBe(true);
  });
});

describe('the page title is never the browser title', () => {
  it('comes from the tables: the catalogue title, else the site catalogue label, else the pattern', () => {
    document.title = 'Invoice 812345 — Ada Obi';
    expect(classifyPath('/dashboard/invoices/812345').title).not.toContain('Ada');
    expect(classifyPath('/dashboard/invoices/812345').title).not.toContain('812345');
    expect(classifyPath('/').title).toBe('Home');
    expect(classifyPath('/products/5').title).toBe('Product');
    const labelled = SITE_PAGES.find((page) => classifyPath(page.href).area === 'standard');
    expect(labelled).toBeDefined();
    expect(classifyPath(labelled!.href).title).toBe(labelled!.label);
    document.title = '';
  });

  it('no file of the analytics library reads the document title', () => {
    const dir = path.resolve(__dirname, '../../src/lib/analytics');
    for (const file of fs.readdirSync(dir)) {
      expect(fs.readFileSync(path.join(dir, file), 'utf8'), file).not.toMatch(/document\s*\.\s*title|\.title\s*=\s*document/);
    }
  });
});
