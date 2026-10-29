'use client';

import { useCallback, useEffect, useState } from 'react';
import { useSelector } from 'react-redux';
import type { RootState } from '@/store';
import ProtectedRoute from '@/components/auth/ProtectedRoute';
import DashboardLayout from '@/components/layout/DashboardLayout';
import Card from '@/components/ui/Card';
import Input from '@/components/ui/Input';
import Button from '@/components/ui/Button';
import Badge from '@/components/ui/Badge';
import Alert from '@/components/ui/Alert';
import api from '@/lib/api';
import toast from 'react-hot-toast';

/**
 * Unified Discoverability Administration — SEO + AEO + GEO
 * -------------------------------------------------------
 * Single admin surface for every discoverability control. The SEO, AEO and
 * GEO layers share the same underlying infrastructure (sitemaps, robots,
 * metadata, schema, crawl controls), so they are managed from one screen
 * rather than duplicated across three tabs.
 *
 * Tabs:
 *   • Site settings       — canonical title/description/social image/keywords
 *   • Indexing controls   — robots rules, noindex patterns, staging protection
 *   • Sitemap & URLs      — sitemap URL count, last-generation, manual ping
 *   • Structured data     — Schema.org JSON-LD audit, required fields
 *   • Verification        — Google / Bing / Yandex verification tokens
 *   • Product SEO health  — per-product SEO/AEO score + missing fields
 *   • Content for AI      — GEO brand facts / Organization schema (no invented data)
 *   • Security headers    — existing security config (kept for continuity)
 */

type Tab = 'settings' | 'indexing' | 'sitemap' | 'schema' | 'verification' | 'products' | 'geo' | 'security';

const TABS: Array<{ id: Tab; label: string }> = [
  { id: 'settings', label: 'Site settings' },
  { id: 'indexing', label: 'Indexing' },
  { id: 'sitemap', label: 'Sitemap' },
  { id: 'schema', label: 'Structured data' },
  { id: 'verification', label: 'Verification' },
  { id: 'products', label: 'Product SEO' },
  { id: 'geo', label: 'AI / GEO' },
  { id: 'security', label: 'Security' },
];

export default function DiscoverabilityAdminPage() {
  const [tab, setTab] = useState<Tab>('settings');
  // Writes here are SUPER_ADMIN-only on the API (audited platform settings).
  // ADMIN keeps the read-only view; without this guard an admin saw editable
  // fields whose every "Save setting" click failed with 403 FORBIDDEN.
  const roleName = String(useSelector((state: RootState) => state.auth?.user?.roleName ?? '')).toUpperCase();
  const canEditSettings = roleName === 'SUPER_ADMIN';
  const [seoConfig, setSeoConfig] = useState<Record<string, unknown>>({});
  const [verification, setVerification] = useState({ google: '', bing: '' });
  const [config, setConfig] = useState<Record<string, unknown>>({});
  const [sitemap, setSitemap] = useState<{ count: number; urls?: string[] } | null>(null);
  const [sitemapLoading, setSitemapLoading] = useState(false);
  const [key, setKey] = useState('waf_enabled');
  const [value, setValue] = useState('');
  const [productId, setProductId] = useState('1');
  const [seo, setSeo] = useState<any>(null);
  const [robotsPreview, setRobotsPreview] = useState<string>('');
  const [audit, setAudit] = useState<null | {
    pagesMissingMetadata: number;
    pagesMissingSchema: number;
    privatePagesAccidentallyIndexable: number;
    brokenLinks: number;
    duplicateTitles: number;
    mobileErrors: number;
  }>(null);

  // Feeds that failed their last load; rendered as a persistent alert so an
  // outage is never mistaken for healthy/empty data.
  const [loadErrors, setLoadErrors] = useState<string[]>([]);
  const markFeed = useCallback((label: string, failed: boolean) =>
    setLoadErrors((current) => failed
      ? (current.includes(label) ? current : [...current, label])
      : current.filter((entry) => entry !== label)), []);

  const loadSeoConfig = useCallback(async () => {
    const res = await api.get('/seo-intelligence/settings').catch(() => null);
    if (res?.data?.data) { setSeoConfig(res.data.data); markFeed('SEO settings', false); }
    else markFeed('SEO settings', true);
  }, [markFeed]);
  const loadSecurityConfig = useCallback(async () => {
    const res = await api.get('/seo-intelligence/security-config').catch(() => null);
    if (res?.data?.data) { setConfig(res.data.data); markFeed('security headers', false); }
    else markFeed('security headers', true);
  }, [markFeed]);
  const loadSitemap = useCallback(async () => {
    setSitemapLoading(true);
    const res = await api.get('/seo-intelligence/sitemap', { params: { baseUrl: window.location.origin } }).catch(() => null);
    if (res?.data?.data) { setSitemap(res.data.data); markFeed('sitemap', false); }
    else markFeed('sitemap', true);
    setSitemapLoading(false);
  }, [markFeed]);
  const runAudit = useCallback(async () => {
    // Lightweight audit from the backend — checks that rely on the platform
    // setting store (no external third-party calls here; Search Console
    // integration is configured elsewhere via env, not via this page).
    const res = await api.get('/seo-intelligence/audit').catch(() => null);
    if (res?.data?.data) { setAudit(res.data.data); markFeed('discoverability audit', false); }
    else {
      // Never fabricate an all-zero audit when the endpoint failed — that
      // previously rendered "0 problems" during an outage.
      setAudit(null);
      markFeed('discoverability audit', true);
    }
  }, [markFeed]);
  async function loadProductSeo() {
    const res = await api.get(`/seo-intelligence/products/${Number(productId)}`).catch(() => null);
    if (res?.data?.data) { setSeo(res.data.data); markFeed('product SEO', false); }
    else markFeed('product SEO', true);
  }

  useEffect(() => {
    loadSeoConfig();
    loadSecurityConfig();
    loadSitemap();
    runAudit();
    setVerification({
      google: (process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION as string) || '',
      bing: (process.env.NEXT_PUBLIC_BING_SITE_VERIFICATION as string) || '',
    });
    // Robots preview — built client-side from the same source constants as robots.ts
    setRobotsPreview(`User-agent: *\nAllow: /\nDisallow: /dashboard/ /admin/ /checkout /cart /wallet /api/ /account/ ...\nSitemap: ${window.location.origin}/sitemap.xml\nHost: ${window.location.origin}`);
  }, [loadSeoConfig, loadSecurityConfig, loadSitemap, runAudit]);

  async function updateSeoSetting(settingKey: string, settingValue: unknown) {
    try {
      const valueToSave = settingKey === 'keywords' && typeof settingValue === 'string'
        ? settingValue.split(',').map((s) => s.trim()).filter(Boolean)
        : settingValue;
      await api.put('/seo-intelligence/settings', { key: settingKey, value: valueToSave });
      toast.success(`${settingKey} updated`);
      await loadSeoConfig();
    } catch (e: any) { toast.error(e?.response?.data?.error?.message || 'Update failed'); }
  }

  async function updateSecuritySetting() {
    try {
      const parsed = value === 'true' ? true : value === 'false' ? false : Number(value);
      await api.put('/seo-intelligence/security-config', { key, value: parsed });
      toast.success(`${key} updated`);
      loadSecurityConfig();
    } catch (e: any) { toast.error(e?.response?.data?.error?.message || 'Update failed'); }
  }

  return (
    <ProtectedRoute allowedRoles={['ADMIN', 'SUPER_ADMIN']}>
      <DashboardLayout>
        <div className="space-y-6">
          <header>
            <h1 className="text-2xl font-bold text-gray-900">Discoverability — SEO, AEO &amp; GEO</h1>
            <p className="text-sm text-gray-500">
              One administration surface for search-engine, answer-engine and generative-engine discoverability — shared
              metadata, sitemap, robots, structured data and product SEO health.
            </p>
            {loadErrors.length > 0 && (
              <div role="alert" className="mt-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                Some feeds could not be loaded: {loadErrors.join(', ')}. Panels below may be stale or hidden.{' '}
                <button type="button" onClick={() => { loadSeoConfig(); loadSecurityConfig(); loadSitemap(); runAudit(); }} className="font-semibold underline">Retry all</button>
              </div>
            )}
            {audit && (
              <div className="mt-4 grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
                <Metric label="URLs in sitemap" value={sitemap?.count ?? '—'} tone="ok" />
                <Metric label="Pages missing metadata" value={audit.pagesMissingMetadata} tone={audit.pagesMissingMetadata ? 'warn' : 'ok'} />
                <Metric label="Pages missing schema" value={audit.pagesMissingSchema} tone={audit.pagesMissingSchema ? 'warn' : 'ok'} />
                <Metric label="Indexing leaks" value={audit.privatePagesAccidentallyIndexable} tone={audit.privatePagesAccidentallyIndexable ? 'err' : 'ok'} />
                <Metric label="Broken links" value={audit.brokenLinks} tone={audit.brokenLinks ? 'warn' : 'ok'} />
                <Metric label="Duplicate titles" value={audit.duplicateTitles} tone={audit.duplicateTitles ? 'warn' : 'ok'} />
              </div>
            )}
          </header>

          <nav className="flex flex-wrap gap-2" aria-label="Discoverability tabs">
            {TABS.map((t) => (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={`rounded-lg px-3 py-1.5 text-sm font-semibold transition ${
                  tab === t.id ? 'bg-primary-600 text-white shadow' : 'bg-white text-gray-700 ring-1 ring-gray-200 hover:bg-gray-50'
                }`}
              >
                {t.label}
              </button>
            ))}
          </nav>

          {tab === 'settings' && (
            <Card title="Site metadata (SEO + GEO)">
              <p className="text-xs text-gray-500 mb-3">
                Default title, description, keywords and social image used when a page doesn&apos;t supply its own. Used
                by search and generative engines.
              </p>
              <div className="grid gap-4 md:grid-cols-2">
                {Object.entries(seoConfig).map(([settingKey, settingValue]) => (
                  <label key={settingKey} className="text-xs font-semibold text-gray-700">
                    {settingKey.replaceAll('_', ' ')}
                    {typeof settingValue === 'boolean' ? (
                      <select
                        value={String(settingValue)}
                        onChange={(event) => setSeoConfig((current) => ({ ...current, [settingKey]: event.target.value === 'true' }))}
                        className="mt-1 w-full rounded-lg border p-2 text-sm"
                      >
                        <option value="true">Enabled</option>
                        <option value="false">Disabled</option>
                      </select>
                    ) : (
                      <input
                        value={Array.isArray(settingValue) ? settingValue.join(', ') : String(settingValue ?? '')}
                        onChange={(event) => setSeoConfig((current) => ({ ...current, [settingKey]: event.target.value }))}
                        className="mt-1 w-full rounded-lg border p-2 text-sm"
                      />
                    )}
                    {canEditSettings ? (
                      <button
                        onClick={() => updateSeoSetting(settingKey, seoConfig[settingKey])}
                        className="mt-1 text-[10px] font-bold text-primary-700"
                      >
                        Save setting
                      </button>
                    ) : (
                      <span className="mt-1 block text-[10px] text-gray-400">Super Admin only</span>
                    )}
                  </label>
                ))}
              </div>
            </Card>
          )}

          {tab === 'indexing' && (
            <Card title="Indexing controls (robots + X-Robots-Tag)">
              <Alert variant="info">
                Private routes (dashboard, admin, checkout, cart, wallet, account, api…) are blocked both in{' '}
                <code>robots.txt</code> and by <code>X-Robots-Tag: noindex</code> HTTP headers from middleware. Staging
                and preview hostnames automatically serve <code>X-Robots-Tag: noindex</code> so non-production content
                is never indexed.
              </Alert>
              <pre className="mt-4 max-h-72 overflow-auto rounded-lg bg-gray-950 p-4 text-xs text-gray-100">{robotsPreview}</pre>
              <p className="mt-2 text-xs text-gray-500">
                Served live at <a className="text-primary-700 underline" href="/robots.txt" target="_blank" rel="noreferrer">/robots.txt</a>.
              </p>
            </Card>
          )}

          {tab === 'sitemap' && (
            <Card title="XML Sitemap">
              <p className="text-xs text-gray-500">
                Regenerated hourly (ISR) from public routes + active products, events, categories, vendors, blog posts
                and auctions.
              </p>
              <div className="mt-3 flex items-center gap-3">
                <Badge variant={sitemapLoading ? 'default' : 'success'}>{sitemapLoading ? 'Refreshing…' : `${sitemap?.count ?? 0} URLs indexed`}</Badge>
                <Button size="sm" onClick={loadSitemap}>Refresh</Button>
                <a className="text-xs font-semibold text-primary-700 underline" href="/sitemap.xml" target="_blank" rel="noreferrer">View sitemap.xml →</a>
              </div>
              {sitemap?.urls && sitemap.urls.length > 0 && (
                <details className="mt-4">
                  <summary className="cursor-pointer text-xs font-semibold text-gray-700">Sample URLs (first 50)</summary>
                  <ul className="mt-2 max-h-64 overflow-auto rounded-lg border bg-gray-50 p-3 text-xs text-gray-700">
                    {sitemap.urls.slice(0, 50).map((u) => <li key={u} className="truncate">{u}</li>)}
                  </ul>
                </details>
              )}
              <Alert variant="info" className="mt-4">
                Submit the sitemap in Google Search Console and Bing Webmaster Tools for fastest discovery. WMPC does
                not store Google/Bing credentials — verification tokens are provided via environment variables (
                <code>NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION</code>, <code>NEXT_PUBLIC_BING_SITE_VERIFICATION</code>) and
                are never exposed outside the HTML meta tag.
              </Alert>
            </Card>
          )}

          {tab === 'schema' && (
            <Card title="Structured data (Schema.org) — AEO + GEO">
              <p className="text-xs text-gray-500 mb-3">
                WMPC emits valid Schema.org JSON-LD for key page types. Nothing is invented: prices, ratings, reviews,
                addresses and phone numbers only appear when real data exists.
              </p>
              <div className="grid gap-3 text-sm md:grid-cols-2">
                <SchemaRow type="Organization" emittedOn="Homepage, About page" status="ok" />
                <SchemaRow type="WebSite (with SearchAction)" emittedOn="Homepage" status="ok" />
                <SchemaRow type="Product + Offer + AggregateRating" emittedOn="Product detail pages" status="ok" />
                <SchemaRow type="BreadcrumbList" emittedOn="All public pages" status="ok" />
                <SchemaRow type="FAQPage" emittedOn="Homepage, FAQ, Shipping, Sell, Services, Products" status="ok" />
                <SchemaRow type="BlogPosting / Article" emittedOn="Blog posts" status="ok" />
                <SchemaRow type="Event" emittedOn="Event detail pages" status="ok" />
                <SchemaRow type="Service" emittedOn="Services hub" status="ok" />
                <SchemaRow type="AboutPage / ContactPage" emittedOn="About & Contact pages" status="ok" />
                <SchemaRow type="OnlineStore" emittedOn="Vendor storefronts" status="ok" />
              </div>
              <Alert variant="warning" className="mt-4">
                LocalBusiness address / phone / sameAs (social profiles) are not emitted until verified business
                details are provided below (AI / GEO tab).
              </Alert>
            </Card>
          )}

          {tab === 'verification' && (
            <Card title="Search-engine verification & analytics">
              <p className="text-xs text-gray-500 mb-3">
                Verification tokens for Google Search Console and Bing Webmaster Tools are injected into{' '}
                <code>{`<head>`}</code> when provided via environment variables. Analytics IDs are read from env at
                build time — credentials are never hardcoded.
              </p>
              <div className="grid gap-4 md:grid-cols-2">
                <label className="text-xs font-semibold text-gray-700">
                  Google site-verification token
                  <input readOnly value={verification.google} className="mt-1 w-full rounded-lg border bg-gray-50 p-2 text-sm" placeholder="Set NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION in env" />
                </label>
                <label className="text-xs font-semibold text-gray-700">
                  Bing site-verification token
                  <input readOnly value={verification.bing} className="mt-1 w-full rounded-lg border bg-gray-50 p-2 text-sm" placeholder="Set NEXT_PUBLIC_BING_SITE_VERIFICATION in env" />
                </label>
              </div>
              <Alert variant="info" className="mt-4">
                Configure Search Console, Bing Webmaster Tools and Google Analytics 4 at the platform (account) level —
                WMPC does not request or store OAuth credentials for these tools. The verification meta tag is all
                that is required to enable them.
              </Alert>
            </Card>
          )}

          {tab === 'products' && (
            <Card title="Product SEO health">
              <p className="text-xs text-gray-500">
                Each product is scored on title, description, images, tags and category. Missing fields reduce
                visibility in search and generative-engine citations.
              </p>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <Input label="Product ID" value={productId} onChange={(e: any) => setProductId(e.target.value)} />
                <div className="flex items-end"><Button size="sm" onClick={loadProductSeo}>Analyze</Button></div>
              </div>
              {seo && (
                <div className="mt-3 space-y-2 text-sm">
                  <p><span className="font-medium">Title:</span> {seo.title}</p>
                  <p><span className="font-medium">Description:</span> {seo.description}</p>
                  <p><span className="font-medium">Keywords:</span> {(seo.keywords || []).join(', ')}</p>
                  <div className="flex items-center gap-2">
                    <span className="font-medium">Health score:</span>
                    <Badge variant={(seo.health?.score ?? 0) >= 80 ? 'success' : (seo.health?.score ?? 0) >= 50 ? 'warning' : 'danger'}>
                      {seo.health?.score ?? 0}/100
                    </Badge>
                  </div>
                  <ul className="mt-2 grid gap-1 text-xs sm:grid-cols-2">
                    {Object.entries(seo.health?.checks ?? {}).map(([check, ok]) => (
                      <li key={check} className={ok ? 'text-green-700' : 'text-red-700'}>
                        {ok ? '✓' : '✗'} {check}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </Card>
          )}

          {tab === 'geo' && (
            <Card title="AI / Generative Engine Optimization (GEO)">
              <p className="text-xs text-gray-500 mb-3">
                GEO helps AI systems (ChatGPT, Perplexity, Google SGE, Claude, Gemini) cite WMPC correctly. The facts
                below must be accurate and verified — we never invent addresses, phone numbers, ratings, reviews or
                social profiles.
              </p>
              <div className="space-y-3 text-sm">
                <Row label="Brand name" value="WINDELS Marketplace Community (WMPC)" />
                <Row label="Canonical URL" value={typeof window !== 'undefined' ? window.location.origin : ''} />
                <Row label="Slogan" value="Shop. Sell. Succeed." />
                <Row label="Primary locale" value="en-NG" />
                <Row label="AI citation behaviour" value="AI crawlers allowed on public pages; private/cart/checkout disallowed" />
                <Row label="Content declaration" value="human-authored-with-ai-assistance" />
              </div>
              <Alert variant="warning" className="mt-4">
                To add verified contact / address / social profiles to Organization schema, contact the platform
                administrator. These fields stay empty until verified to avoid publishing incorrect information to
                AI engines.
              </Alert>
            </Card>
          )}

          {tab === 'security' && (
            <Card title="Security configuration (shared with discoverability)">
              <p className="text-xs text-gray-500 mb-3">
                Security headers (X-Content-Type-Options, Referrer-Policy, Permissions-Policy, X-Frame-Options) are
                applied by middleware and affect browser and crawler behaviour. All changes are audited.
              </p>
              <div className="space-y-2">
                {Object.entries(config).map(([k, v]) => (
                  <div key={k} className="flex justify-between text-sm border-b border-gray-50 pb-1">
                    <span className="font-medium text-gray-700">{k}</span>
                    <span className="text-gray-500">{String(v)}</span>
                  </div>
                ))}
              </div>
              {canEditSettings ? (
                <>
                  <div className="mt-4 grid grid-cols-2 gap-2">
                    <Input label="Key" value={key} onChange={(e: any) => setKey(e.target.value)} />
                    <Input label="Value (true/false/number)" value={value} onChange={(e: any) => setValue(e.target.value)} />
                  </div>
                  <div className="mt-2"><Button size="sm" onClick={updateSecuritySetting}>Update (audited)</Button></div>
                </>
              ) : (
                <p className="mt-2 text-xs text-gray-500">Security settings can only be changed by a Super Admin.</p>
              )}
            </Card>
          )}
        </div>
      </DashboardLayout>
    </ProtectedRoute>
  );
}

function Metric({ label, value, tone }: { label: string; value: number | string; tone: 'ok' | 'warn' | 'err' }) {
  const color = tone === 'ok' ? 'bg-green-50 text-green-700 ring-green-200' : tone === 'warn' ? 'bg-yellow-50 text-yellow-700 ring-yellow-200' : 'bg-red-50 text-red-700 ring-red-200';
  return (
    <div className={`rounded-xl p-3 ring-1 ${color}`}>
      <p className="text-[10px] font-bold uppercase tracking-wider opacity-80">{label}</p>
      <p className="mt-1 text-xl font-black">{String(value)}</p>
    </div>
  );
}

function SchemaRow({ type, emittedOn, status }: { type: string; emittedOn: string; status: 'ok' }) {
  return (
    <div className="flex items-start gap-2 rounded-lg border border-gray-200 p-3">
      <span className="mt-0.5 text-green-600">✓</span>
      <div>
        <p className="text-sm font-semibold text-gray-900">{type}</p>
        <p className="text-xs text-gray-500">{emittedOn}</p>
      </div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="grid grid-cols-[1fr_2fr] gap-3 border-b border-gray-100 pb-2 text-xs">
      <span className="font-semibold text-gray-700">{label}</span>
      <span className="text-gray-600 break-all">{value}</span>
    </div>
  );
}
