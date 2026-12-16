import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { describe, expect, it } from 'vitest';

// ---------------------------------------------------------------------------
// Google Analytics — what the source may and may not contain.
//
// These read the frontend source rather than run it. They hold the lines a
// later change must not cross without somebody deciding to: one file speaks
// to Google, business pages contain no measurement calls, nobody's identity
// is named to Google, and the Meta Pixel and TikTok Pixel integrations are
// each used only for their two public questions ("is its prompt showing?").
// ---------------------------------------------------------------------------

const SRC = resolve(__dirname, '../../src');
const LIB = 'lib/analytics';

function walk(directory: string, out: string[] = []): string[] {
  for (const name of readdirSync(directory)) {
    const path = join(directory, name);
    if (statSync(path).isDirectory()) walk(path, out);
    else if (/\.(ts|tsx|js|jsx|mjs)$/.test(name)) out.push(path);
  }
  return out;
}

const files = walk(SRC).map((path) => ({ path: relative(SRC, path).split(sep).join('/'), source: readFileSync(path, 'utf8') }));
const libFiles = files.filter((file) => file.path.startsWith(`${LIB}/`));
const matching = (pattern: RegExp, among = files) => among.filter((file) => pattern.test(file.source)).map((file) => file.path).sort();

/** Source with comments removed, so a rule about code is not tripped by its own explanation. */
function code(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1');
}

/** Every module specifier a file imports from, statically or dynamically. */
function importsOf(source: string): string[] {
  const found: string[] = [];
  const stripped = code(source);
  for (const match of stripped.matchAll(/\b(?:import|export)\s[^'"`;]*?\bfrom\s*['"]([^'"]+)['"]/g)) found.push(match[1]);
  for (const match of stripped.matchAll(/\bimport\s*['"]([^'"]+)['"]/g)) found.push(match[1]);
  for (const match of stripped.matchAll(/\b(?:import|require)\s*\(\s*['"]([^'"]+)['"]\s*\)/g)) found.push(match[1]);
  return found;
}

/** Resolve a specifier to a path under `src`, or null for a package. */
function resolved(from: string, specifier: string): string | null {
  if (specifier.startsWith('@/')) return specifier.slice(2);
  if (!specifier.startsWith('.')) return null;
  const parts = from.split('/').slice(0, -1);
  for (const part of specifier.split('/')) {
    if (part === '.' || part === '') continue;
    if (part === '..') parts.pop();
    else parts.push(part);
  }
  return parts.join('/');
}

const importersOf = (prefix: string) =>
  files
    .filter((file) => !file.path.startsWith(prefix))
    .filter((file) => importsOf(file.source).some((specifier) => (resolved(file.path, specifier) ?? '').startsWith(prefix)))
    .map((file) => file.path)
    .sort();

describe('the source walker itself', () => {
  it('sees the frontend source, including this integration', () => {
    expect(files.length).toBeGreaterThan(500);
    expect(libFiles.map((file) => file.path).sort()).toEqual([
      'lib/analytics/cartObserver.ts', 'lib/analytics/config.ts', 'lib/analytics/consent.ts', 'lib/analytics/events.ts', 'lib/analytics/gtag.ts',
      'lib/analytics/noticeVersion.ts', 'lib/analytics/observers.ts', 'lib/analytics/routes.ts', 'lib/analytics/screen.ts', 'lib/analytics/sync.ts',
      'lib/analytics/tracker.ts',
    ]);
  });

  it('reads imports in every form, and ignores comments', () => {
    const sample = [
      "import a from './a';", "import type { B } from '../b';", "export { c } from '@/lib/c';", "import './d';", "const e = await import('@/lib/e');",
      "const f = require('./f');", "// import g from './g';", "/* import h from './h'; */", "import {\n  i,\n  j,\n} from './ij';",
    ].join('\n');
    expect(importsOf(sample).sort()).toEqual(['../b', './a', './d', './f', './ij', '@/lib/c', '@/lib/e']);
    expect(resolved('lib/analytics/tracker.ts', './gtag')).toBe('lib/analytics/gtag');
    expect(resolved('lib/analytics/routes.ts', '../pageRoutes.json')).toBe('lib/pageRoutes.json');
    expect(resolved('components/analytics/GoogleAnalytics.tsx', '@/lib/analytics/sync')).toBe('lib/analytics/sync');
    expect(resolved('lib/analytics/sync.ts', 'react')).toBeNull();
  });
});

describe('one file speaks to Google', () => {
  // Google's tag is one shared thing on a page: one queue (`dataLayer`), one
  // `gtag`, one consent state. Since the Google Ads integration arrived on
  // main it is used by two files — this integration's and theirs — and what
  // each may do to it is pinned in googleAnalyticsBesideGoogleAds.test.tsx.
  // A third user cannot appear without these lists changing.
  const ADS_TAG = 'lib/googleAds/tag.ts';

  it('only lib/analytics/gtag.ts — and, for advertising, the Google Ads tag — names Google\'s tag host, its queue, or its switches', () => {
    expect(matching(/googletagmanager\.com/)).toEqual(['lib/analytics/gtag.ts', ADS_TAG]);
    expect(matching(/\bdataLayer\b/)).toEqual(['lib/analytics/gtag.ts', ADS_TAG]);
    expect(matching(/\bgtag\s*\(|window\.gtag\b|\['gtag'\]/)).toEqual(['lib/analytics/gtag.ts', ADS_TAG]);
    // Google Analytics' off switch is this integration's alone.
    expect(matching(/ga-disable-/)).toEqual(['lib/analytics/gtag.ts']);
    // Consent Mode's four types: the two tags, and the Google Ads settings page that labels them.
    expect(matching(/analytics_storage|ad_storage|ad_user_data|ad_personalization/))
      .toEqual(['app/dashboard/admin/marketing/google-ads/page.tsx', 'lib/analytics/gtag.ts', ADS_TAG]);
    // Within this integration it is still one file.
    expect(matching(/googletagmanager\.com|\bdataLayer\b|\bgtag\s*\(|window\.gtag\b|ga-disable-|analytics_storage/, libFiles)).toEqual(['lib/analytics/gtag.ts']);
  });

  it('nothing in the frontend names Google\'s collection endpoints: the browser tag is the only route to Google', () => {
    expect(matching(/google-analytics\.com|\/g\/collect|\/mp\/collect|measurement_protocol|doubleclick\.net|stats\.g\./i)).toEqual([]);
  });

  it('the package @next/third-parties is not used: its component loads Google before any choice is made', () => {
    expect(matching(/@next\/third-parties/)).toEqual([]);
    const manifest = JSON.parse(readFileSync(resolve(__dirname, '../../package.json'), 'utf8')) as Record<string, Record<string, string> | undefined>;
    expect(Object.keys({ ...manifest.dependencies, ...manifest.devDependencies })).not.toContain('@next/third-parties');
  });

  it('Google\'s script is added as a script element with an address — never as inline or evaluated code', () => {
    const gtag = code(libFiles.find((file) => file.path === 'lib/analytics/gtag.ts')!.source);
    expect(gtag).toMatch(/document\.createElement\('script'\)/);
    for (const file of libFiles) {
      expect(code(file.source), file.path).not.toMatch(/innerHTML|outerHTML|insertAdjacentHTML|document\.write|\beval\s*\(|new Function\b|dangerouslySetInnerHTML|\.textContent\s*=|\.text\s*=/);
    }
    expect(matching(/createElement\('script'\)/, libFiles)).toEqual(['lib/analytics/gtag.ts']);
  });

  it('the tag is configured to send nothing by itself and to keep advertising features off', () => {
    const gtag = code(libFiles.find((file) => file.path === 'lib/analytics/gtag.ts')!.source);
    expect(gtag).toMatch(/send_page_view:\s*false/);
    expect(gtag).toMatch(/allow_google_signals:\s*false/);
    expect(gtag).toMatch(/allow_ad_personalization_signals:\s*false/);
    expect(gtag).not.toMatch(/send_page_view:\s*true|allow_google_signals:\s*true|allow_ad_personalization_signals:\s*true/);
    expect(gtag).not.toMatch(/(ad_storage|ad_user_data|ad_personalization)['"]?\s*:\s*['"]granted/);
  });
});

describe('nobody is named to Google', () => {
  it('no user id, user properties or user data are ever set', () => {
    for (const file of libFiles) {
      const source = code(file.source);
      expect(source, file.path).not.toMatch(/\buser_id\b|\buser_properties\b|['"]user_data['"]|\bclient_id\b|\bsha256_|\bemail_address\b|\bphone_number\b/);
    }
  });

  it('the account id appears only in the consent record and in what our own server is shown', () => {
    expect(matching(/\buserId\b/, libFiles)).toEqual(['lib/analytics/consent.ts', 'lib/analytics/sync.ts']);
  });

  it('the page title is never read from the browser, and neither is anything typed into it', () => {
    for (const file of libFiles) {
      const source = code(file.source);
      // The one lookup allowed is for its own script element.
      expect(source, file.path).not.toMatch(/document\.title|FormData|querySelector(All)?\s*\(|getElementById\((?!GOOGLE_TAG_SCRIPT_ID\))|getElementsBy|\.elements\b|HTMLInputElement|navigator\.(userAgent|geolocation|language)/);
    }
  });

  it('cookies are touched in one place only: where Google\'s own are removed', () => {
    expect(matching(/document\.cookie/, libFiles)).toEqual(['lib/analytics/gtag.ts']);
  });
});

describe('it stays separate', () => {
  it('uses its own requests, without the site\'s API client or its cookies', () => {
    for (const file of libFiles) {
      const targets = importsOf(file.source).map((specifier) => resolved(file.path, specifier));
      expect(targets, file.path).not.toContain('lib/api');
      expect(importsOf(file.source), file.path).not.toContain('axios');
    }
    const fetching = libFiles.filter((file) => /\bfetch\s*\(/.test(code(file.source)));
    expect(fetching.map((file) => file.path).sort()).toEqual(['lib/analytics/screen.ts', 'lib/analytics/sync.ts']);
    for (const file of fetching) {
      const source = code(file.source);
      expect((source.match(/\bfetch\s*\(/g) ?? []).length, file.path).toBe((source.match(/credentials:\s*'omit'/g) ?? []).length);
    }
  });

  it('talks only to its own endpoints and the Consent Center', () => {
    const paths = new Set<string>();
    for (const file of libFiles.filter((candidate) => /\bfetch\s*\(/.test(code(candidate.source)))) {
      for (const match of code(file.source).matchAll(/['"`](\/[a-z][^'"`?$\s]*)['"`]/g)) paths.add(match[1]);
    }
    expect([...paths].sort()).toEqual([
      '/analytics/google-analytics/config',
      '/analytics/google-analytics/events/claim',
      '/analytics/google-analytics/products/screen',
      '/api/v1', // the default API base, as everywhere else in the frontend
      '/consent-center/consents',
    ]);
  });

  it('writes nothing to the site\'s own behaviour log', () => {
    expect(matching(/\/analytics\/track\b/, libFiles)).toEqual([]);
  });

  it('imports nothing from outside itself except the page list and the site catalogue', () => {
    const outside = new Set<string>();
    for (const file of libFiles) {
      for (const specifier of importsOf(file.source)) {
        const target = resolved(file.path, specifier);
        if (target === null) outside.add(`package:${specifier}`);
        else if (!target.startsWith(`${LIB}/`)) outside.add(target);
      }
    }
    expect([...outside].sort()).toEqual(['lib/pageRoutes.json', 'lib/siteCatalog']);
  });

  it('the part the store loads imports nothing at all', () => {
    const observer = libFiles.find((file) => file.path === 'lib/analytics/cartObserver.ts')!;
    expect(importsOf(observer.source)).toEqual([]);
  });

  it('keeps its own storage, apart from the Meta Pixel\'s and the TikTok Pixel\'s', () => {
    const keys = (among: typeof files) => {
      const found = new Set<string>();
      for (const file of among) for (const match of code(file.source).matchAll(/['"`](wmpc:[^'"`]+)['"`]/g)) found.add(match[1]);
      return [...found].sort();
    };
    const mine = keys(libFiles);
    const theirs = keys(files.filter((file) => file.path.startsWith('lib/metaPixel/')));
    const tiktoks = keys(files.filter((file) => file.path.startsWith('lib/tiktokPixel/')));
    expect(mine).toEqual([
      'wmpc:analytics-measurement-consent-changed',
      'wmpc:analytics-measurement-consent:v1',
      'wmpc:google-analytics:debug',
      'wmpc:google-analytics:product-currency:v1',
    ]);
    expect(theirs.length).toBeGreaterThan(0);
    expect(tiktoks.length).toBeGreaterThan(0);
    expect(mine.filter((key) => theirs.includes(key) || tiktoks.includes(key))).toEqual([]);
    for (const key of mine) expect(key).not.toMatch(/marketing|meta|pixel|tiktok/i);
  });

  it('the consent purpose is named in one library file', () => {
    expect(matching(/['"]google_analytics_measurement['"]/, libFiles)).toEqual(['lib/analytics/sync.ts']);
    expect(matching(/advertising_measurement/, libFiles)).toEqual([]);
  });
});

describe('who may use it', () => {
  const ALLOWED_IMPORTERS = [
    'app/dashboard/admin/google-analytics/page.tsx',
    'components/admin/GoogleAnalyticsSettingsCard.tsx',
    'components/analytics/AnalyticsPreference.tsx',
    'components/analytics/GoogleAnalytics.tsx',
    'store/index.ts',
  ];

  it('only the integration\'s own components — no page or business component measures anything itself', () => {
    const importers = importersOf(`${LIB}/`);
    expect(importers.filter((path) => !ALLOWED_IMPORTERS.includes(path))).toEqual([]);
  });

  it('the store takes the cart observer and nothing else', () => {
    const store = files.find((file) => file.path === 'store/index.ts')!;
    const taken = importsOf(store.source).map((specifier) => resolved(store.path, specifier)).filter((target) => (target ?? '').startsWith(`${LIB}/`));
    expect(taken).toEqual(['lib/analytics/cartObserver']);
  });

  it('the admin screens use its validators, its DebugView switch and its page table only — they never load or drive the tag', () => {
    const ADMIN_SCREENS: Record<string, string[]> = {
      // The settings form validates what is typed with the same rules as the browser code.
      'components/admin/GoogleAnalyticsSettingsCard.tsx': ['lib/analytics/config'],
      // The dashboard shows which pages are measured, and holds the DebugView switch for this browser.
      'app/dashboard/admin/google-analytics/page.tsx': ['lib/analytics/gtag', 'lib/analytics/routes'],
    };
    for (const [path, allowed] of Object.entries(ADMIN_SCREENS)) {
      const file = files.find((candidate) => candidate.path === path);
      expect(file, path).toBeDefined();
      if (!file) continue;
      const taken = importsOf(file.source).map((specifier) => resolved(file.path, specifier)).filter((target) => (target ?? '').startsWith(`${LIB}/`));
      expect([...taken].sort(), path).toEqual(allowed);
      const source = code(file.source);
      expect(source, path).not.toMatch(/\b(ensureGoogleTagLoaded|sendGoogleTagEvent|setGoogleTagPage|resumeGoogleTag|enterPage|setAnalyticsState|setAnalyticsConsent|track[A-Z]\w*)\s*\(/);
      // From the tag's file the dashboard takes the DebugView switch and nothing else.
      const fromTag = [...source.matchAll(/import\s*\{([^}]*)\}\s*from\s*['"]@\/lib\/analytics\/gtag['"]/g)].flatMap((match) => match[1].split(',').map((name) => name.trim()).filter(Boolean));
      if (allowed.includes('lib/analytics/gtag')) expect(fromTag.sort(), path).toEqual(['isGoogleAnalyticsDebugEnabled', 'setGoogleAnalyticsDebugEnabled']);
      else expect(fromTag, path).toEqual([]);
    }
  });

  it('the tracker is driven from one component', () => {
    expect(importersOf(`${LIB}/tracker`).filter((path) => !path.startsWith(`${LIB}/`))).toEqual(
      files.some((file) => file.path === 'components/analytics/GoogleAnalytics.tsx') ? ['components/analytics/GoogleAnalytics.tsx'] : [],
    );
  });

  const mineAll = files.filter((file) => file.path.startsWith(`${LIB}/`) || file.path.startsWith('components/analytics/') || file.path.includes('google-analytics') || file.path.includes('GoogleAnalytics'));
  /**
   * Under `app/`, only the segment's own entry files (page/layout/template)
   * count as "that surface's code" — a `loading.tsx` streaming skeleton that
   * merely lives in the route directory is shared UI, not this or that
   * integration's code, and must not move these pins when it appears.
   */
  const isAppEntry = (path: string) => path.startsWith('app/') && /\/(page|layout|template)\.tsx?$/.test(path);

  /** Google Ads (from main): its library, its component and its settings page. */
  const isGoogleAds = (path: string) =>
    path.startsWith('lib/googleAds/') || path === 'components/marketing/GoogleAds.tsx'
    || (path.startsWith('app/dashboard/admin/marketing/google-ads/') && isAppEntry(path));
  const isTheirs = (path: string) =>
    path.startsWith('lib/metaPixel/') || path.startsWith('lib/tiktokPixel/') || path.startsWith('components/marketing/')
    || path.startsWith('components/admin/MetaPixelSettingsCard') || path.startsWith('components/admin/TikTokPixelAdminPanel')
    || isGoogleAds(path);

  it('the Meta Pixel and TikTok Pixel integrations are each asked two questions and otherwise left alone', () => {
    expect(mineAll.length).toBeGreaterThanOrEqual(15);
    const taken = new Set<string>();
    for (const file of mineAll) {
      for (const specifier of importsOf(file.source)) {
        const target = resolved(file.path, specifier) ?? '';
        if (isTheirs(target)) taken.add(`${file.path} -> ${target}`);
      }
    }
    // One component, and from each of them the same two modules — nothing else.
    expect([...taken].sort()).toEqual(
      files.some((file) => file.path === 'components/analytics/GoogleAnalytics.tsx')
        ? [
          'components/analytics/GoogleAnalytics.tsx -> lib/metaPixel/consent',
          'components/analytics/GoogleAnalytics.tsx -> lib/metaPixel/sync',
          'components/analytics/GoogleAnalytics.tsx -> lib/tiktokPixel/consent',
          'components/analytics/GoogleAnalytics.tsx -> lib/tiktokPixel/sync',
        ]
        : [],
    );
  });

  it('…and by name: whether it is switched on, what the person chose, and when that changes', () => {
    // Nothing that records, withdraws or loads anything for another
    // integration, and nothing that reads its stored record, can be imported
    // without this list changing.
    const component = files.find((file) => file.path === 'components/analytics/GoogleAnalytics.tsx');
    if (!component) return;
    const names: Record<string, string[]> = {};
    for (const match of code(component.source).matchAll(/\bimport\s*\{([^}]*)\}\s*from\s*['"]@\/(lib\/(?:metaPixel|tiktokPixel)\/[a-zA-Z]+)['"]/g)) {
      names[match[2]] = match[1].split(',').map((name) => name.trim()).filter(Boolean).sort();
    }
    expect(names).toEqual({
      'lib/metaPixel/consent': ['MARKETING_CONSENT_CHANGED_EVENT', 'getMarketingConsent'],
      'lib/metaPixel/sync': ['loadMetaPixelConfig'],
      'lib/tiktokPixel/consent': ['TIKTOK_MEASUREMENT_CONSENT_CHANGED_EVENT', 'getTikTokMeasurementConsent'],
      'lib/tiktokPixel/sync': ['loadTikTokPixelConfig'],
    });
    // No other way in: no namespace import, no default import, no dynamic import of theirs.
    const stripped = code(component.source);
    expect(stripped).not.toMatch(/import\s+\*\s+as\s+\w+\s+from\s*['"]@\/lib\/(metaPixel|tiktokPixel)/);
    expect(stripped).not.toMatch(/import\s+\w+\s+from\s*['"]@\/lib\/(metaPixel|tiktokPixel)/);
    expect(stripped).not.toMatch(/import\s*\(\s*['"]@\/lib\/(metaPixel|tiktokPixel)/);
    // Each of their names is used for one thing: listed once in the table of other prompts.
    for (const name of ['getMarketingConsent', 'getTikTokMeasurementConsent', 'loadMetaPixelConfig', 'loadTikTokPixelConfig', 'MARKETING_CONSENT_CHANGED_EVENT', 'TIKTOK_MEASUREMENT_CONSENT_CHANGED_EVENT']) {
      expect(stripped.split(name).length - 1, name).toBe(2); // the import and the one use
    }
  });

  it('nothing of the Meta Pixel\'s, the TikTok Pixel\'s or Google Ads\' knows this integration exists', () => {
    const theirs = files.filter((file) => isTheirs(file.path));
    // Pixels: 5 + 5 library files, 4 components, 2 admin cards. Google Ads: 5 library files, 1 component, 1 page.
    expect(theirs.map((file) => file.path).sort()).toEqual([
      'app/dashboard/admin/marketing/google-ads/page.tsx',
      'components/admin/MetaPixelSettingsCard.tsx',
      'components/admin/TikTokPixelAdminPanel.tsx',
      'components/marketing/GoogleAds.tsx',
      'components/marketing/MarketingMeasurementPreference.tsx',
      'components/marketing/MetaPixel.tsx',
      'components/marketing/TikTokMeasurementPreference.tsx',
      'components/marketing/TikTokPixel.tsx',
      'lib/googleAds/events.ts', 'lib/googleAds/middleware.ts', 'lib/googleAds/reporting.ts', 'lib/googleAds/sync.ts', 'lib/googleAds/tag.ts',
      'lib/metaPixel/consent.ts', 'lib/metaPixel/events.ts', 'lib/metaPixel/noticeVersion.ts', 'lib/metaPixel/pixel.ts', 'lib/metaPixel/sync.ts',
      'lib/tiktokPixel/consent.ts', 'lib/tiktokPixel/events.ts', 'lib/tiktokPixel/noticeVersion.ts', 'lib/tiktokPixel/pixel.ts', 'lib/tiktokPixel/sync.ts',
    ]);
    for (const file of theirs) {
      const targets = importsOf(file.source).map((specifier) => resolved(file.path, specifier) ?? '');
      expect(targets.filter((target) => target.startsWith(`${LIB}/`) || target.startsWith('components/analytics/')), file.path).toEqual([]);
      // Google Ads uses Google's tag itself, so its files may name the tag's host; nothing of theirs names this integration.
      expect(file.source, file.path).not.toMatch(isGoogleAds(file.path)
        ? /google[-_ ]?analytics|google_analytics_measurement|lib\/analytics\b/i
        : /google[-_ ]?analytics|googletagmanager|google_analytics_measurement/i);
    }
  });

  /** Visitor Intelligence (from main): the site's own visitor statistics — its tracker, its components, its pages. */
  const isVisitorIntelligence = (path: string) =>
    path === 'lib/visitorTracker.ts' || path.startsWith('components/visitorIntelligence/')
    || (/^app\/dashboard\/(admin|super-admin)\/(traffic-sources|visitor-analytics|visitor-map|visitor-reports|who-online|analytics-configuration)\//.test(path)
      && isAppEntry(path));

  it('Visitor Intelligence is asked one thing — is its question on the screen — by one component', () => {
    const taken: string[] = [];
    for (const file of mineAll) {
      for (const specifier of importsOf(file.source)) {
        const target = resolved(file.path, specifier) ?? '';
        if (isVisitorIntelligence(`${target}.ts`) || isVisitorIntelligence(`${target}.tsx`) || isVisitorIntelligence(target)) taken.push(`${file.path} -> ${target}`);
      }
    }
    expect(taken.sort()).toEqual(
      files.some((file) => file.path === 'components/analytics/GoogleAnalytics.tsx')
        ? ['components/analytics/GoogleAnalytics.tsx -> lib/visitorTracker']
        : [],
    );
    const component = files.find((file) => file.path === 'components/analytics/GoogleAnalytics.tsx');
    if (!component) return;
    const stripped = code(component.source);
    // Two readers. Nothing that starts or stops its tracker, records its consent or answers its bar.
    const names = [...stripped.matchAll(/\bimport\s*\{([^}]*)\}\s*from\s*['"]@\/lib\/visitorTracker['"]/g)].flatMap((match) => match[1].split(',').map((name) => name.trim()).filter(Boolean)).sort();
    expect(names).toEqual(['getTrackerStopReason', 'hasDismissedConsentNotice']);
    expect(stripped).not.toMatch(/import\s+\*\s+as\s+\w+\s+from\s*['"]@\/lib\/visitorTracker/);
    expect(stripped).not.toMatch(/import\s+\w+\s+from\s*['"]@\/lib\/visitorTracker/);
    expect(stripped).not.toMatch(/import\s*\(\s*['"]@\/lib\/visitorTracker/);
    for (const name of names) expect(stripped.split(name).length - 1, name).toBe(2); // the import and the one use
  });

  it('nothing here reads or writes Visitor Intelligence\'s storage, or sends anything to its server', () => {
    for (const file of mineAll) {
      expect(code(file.source), file.path).not.toMatch(/wmpc_vi_|visitor-intelligence|visitorIntelligence\b/);
    }
    // And the other way round for storage: its keys and this integration's do not meet.
    const theirKeys = [...new Set(files.filter((file) => isVisitorIntelligence(file.path)).flatMap((file) => [...code(file.source).matchAll(/['"`](wmpc[_:][^'"`]+)['"`]/g)].map((match) => match[1])))].sort();
    expect(theirKeys.length).toBeGreaterThan(0);
    for (const key of theirKeys) expect(key).not.toMatch(/google|analytics-measurement|wmpc:/i);
  });

  it('nothing of Visitor Intelligence\'s knows this integration exists', () => {
    const theirs = files.filter((file) => isVisitorIntelligence(file.path));
    // Its tracker, thirteen component files and eleven pages.
    expect(theirs.length).toBe(25);
    for (const file of theirs) {
      const targets = importsOf(file.source).map((specifier) => resolved(file.path, specifier) ?? '');
      expect(targets.filter((target) => target.startsWith(`${LIB}/`) || target.startsWith('components/analytics/')), file.path).toEqual([]);
      expect(code(file.source), file.path).not.toMatch(/google[-_ ]?analytics|googletagmanager|\bgtag\b|\bdataLayer\b|google_analytics_measurement|analytics-measurement-consent|lib\/analytics\b/i);
    }
  });

  it('their own pins still hold: one file speaks to Meta, one to TikTok, and none of this integration\'s does', () => {
    expect(matching(/fbq\('track'|fbevents\.js/)).toEqual(['lib/metaPixel/pixel.ts']);
    expect(matching(/analytics\.tiktok\.com|\bttq\b/)).toEqual(['lib/tiktokPixel/pixel.ts']);
    for (const file of mineAll) {
      expect(code(file.source), file.path).not.toMatch(/\bfbq\b|fbevents|connect\.facebook\.net|\bttq\b|analytics\.tiktok\.com|['"]advertising_measurement['"]|['"]tiktok_measurement['"]/);
    }
  });
});
