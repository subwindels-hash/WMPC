import { expect } from 'vitest';
import { describeDb, itDb, beforeAllDb, afterAllDb } from './dbGate.js';
import { resolveName } from '../src/services/nameResolution.service.js';
import { pageIntentAliases, pageIntentPreference } from '../src/services/searchAlias.service.js';
import { prisma } from '../src/config/database.js';

/**
 * §19 DB proof — the website-wide understanding layer, measured against the real
 * index rather than a fixture.
 *
 * Runtime harness:  WMPC_RUN_DB_TESTS=1 DATABASE_URL=… npx vitest run tests/pageIntentDb.test.ts
 *
 * Offline these SKIP (never pass falsely). What is proven:
 *
 *  1. THE MATRIX — one page reached seven different ways: official name, first
 *     word, abbreviation, synonym, partial name, misspelling and a sentence of
 *     context. This is the whole request in one table.
 *  2. NO INVENTED URL — every url the resolver answers with exists as an active
 *     indexed page. The assistant can therefore never send a customer to a path
 *     that isn't on the site.
 *  3. NO LEAK — an anonymous customer's resolution never returns an admin-only or
 *     vendor-private page.
 *  4. VOCABULARY IS DERIVED, NOT TYPED — each indexed page carries the intent
 *     phrases its real url maps to, so a rename keeps them and a new page
 *     inherits them.
 */

const resolve = async (message: string) =>
  resolveName(message, { preferHrefPatterns: pageIntentPreference(message), limit: 20 });

const MATRIX: Array<{ how: string; message: string; url: string }> = [
  { how: 'official name', message: 'Shopping cart', url: '/cart' },
  { how: 'first word', message: 'Wishlist', url: '/wishlist' },
  { how: 'abbreviation', message: 'T&C', url: '/terms' },
  { how: 'synonym', message: 'basket', url: '/cart' },
  { how: 'partial name', message: 'priv', url: '/privacy' },
  { how: 'misspelling', message: 'Pirvacy', url: '/privacy' },
  { how: 'misspelling', message: 'Trms', url: '/terms' },
  { how: 'context sentence', message: 'I want to start selling', url: '/sell' },
  { how: 'context sentence', message: 'how do I save products', url: '/wishlist' },
  { how: 'single word intent', message: 'my orders', url: '/orders' },
  { how: 'single word intent', message: 'I need to pay', url: '/checkout' },
];

describeDb('§19 website-wide page understanding (DB)', () => {
  // The gate seeds FK fixtures and establishes tenant context; the suite itself
  // only reads the live index, so the bodies stay empty.
  beforeAllDb(async () => {});
  afterAllDb(async () => {});

  itDb('reaches every page the seven ways customers ask for it', async () => {
    const failures: string[] = [];
    for (const probe of MATRIX) {
      const result = await resolve(probe.message);
      const urls = result.matches.map((match) => match.canonicalUrl);
      if (!urls.includes(probe.url)) {
        failures.push(`${probe.how} "${probe.message}" → ${result.status} [${urls.join(', ')}] want ${probe.url}`);
      }
    }
    expect(failures, failures.join('\n')).toEqual([]);
  });

  itDb('never answers with a url that is not an active page', async () => {
    const live = new Set(
      (await prisma.$queryRaw<Array<{ url: string }>>`
        select distinct embedding->>'canonicalUrl' as url
        from search_indexes
        where is_active = true and embedding->>'canonicalUrl' is not null
      `).map((row) => row.url),
    );
    const invented: string[] = [];
    for (const probe of MATRIX) {
      for (const match of (await resolve(probe.message)).matches) {
        if (match.canonicalUrl && !live.has(match.canonicalUrl)) invented.push(`${probe.message} → ${match.canonicalUrl}`);
      }
    }
    expect(invented, invented.join('\n')).toEqual([]);
  });

  itDb('does not hand an anonymous customer a restricted page', async () => {
    const leaks: string[] = [];
    for (const message of ['admin dashboard', 'vendor dashboard', 'my dashboard', 'payouts', 'approve vendor', 'moderation queue']) {
      for (const match of (await resolve(message)).matches) {
        // AUTHENTICATED pages are legitimately offered — the assistant says so and
        // offers the sign-in link. What must never surface anonymously is a page
        // that is not for customers at all.
        if (match.visibility === 'ROLE_RESTRICTED') leaks.push(`${message} → ${match.canonicalUrl} (${match.visibility})`);
      }
    }
    expect(leaks, leaks.join('\n')).toEqual([]);
  });

  itDb('stores each page’s intent vocabulary against its own url', async () => {
    const rows = await prisma.$queryRaw<Array<{ url: string; title: string; aliases: string[] }>>`
      select distinct on (embedding->>'canonicalUrl')
        embedding->>'canonicalUrl' as url,
        title,
        aliases
      from search_indexes
      where is_active = true
        and entity_type = 'STATIC_PAGE'
        and embedding->>'canonicalUrl' in ('/cart', '/wishlist', '/orders', '/privacy', '/terms', '/checkout', '/sell')
    `;
    expect(rows.length).toBeGreaterThanOrEqual(6);
    const missing: string[] = [];
    for (const row of rows) {
      for (const alias of pageIntentAliases(row.url, row.title)) {
        if (!(row.aliases ?? []).includes(alias)) missing.push(`${row.url} lacks "${alias}"`);
      }
    }
    expect(missing, missing.join('\n')).toEqual([]);
  });
});
