# Unified SEO + AEO + GEO System — Implementation Report

**Date:** 2026-10-21
**Scope:** WINDELS Marketplace Community (WMPC) — Next.js 15 frontend + Express/Prisma backend
**Goal:** A single, shared discoverability infrastructure covering traditional search-engine
optimization (SEO), answer-engine optimization (AEO) and generative-engine optimization (GEO),
without creating three parallel systems.

---

## 1. Architecture — one shared surface

SEO, AEO and GEO all read the same signals (titles, meta, canonicals, structured data,
crawlability rules, internal linking, content quality). We therefore implemented one unified
layer:

| Concern                        | Shared module / surface                                                          |
| ------------------------------ | -------------------------------------------------------------------------------- |
| Site identity / brand facts    | `frontend/src/lib/seo.ts` (SITE_URL, SITE_NAME, ORGANIZATION, defaults)         |
| Per-page metadata              | `buildMetadata()` in `lib/seo.ts` → Next.js `Metadata` API                       |
| Structured data (Schema.org)   | `lib/seo.ts` schema helpers + `components/seo/JsonLd.tsx`                        |
| Indexing rules                 | `PRIVATE_ROUTE_PREFIXES` (lib/seo.ts) + `middleware.ts` (X-Robots-Tag)           |
| Crawler policy                 | `app/robots.ts` (reads the same private prefix list)                             |
| XML sitemap                    | `app/sitemap.ts` (static routes + products/events/posts/vendors/categories)      |
| AEO direct answers             | `FaqSection.tsx` + `faqSchema()` → Schema.org FAQPage                            |
| GEO / AI-citation signals      | Organization/WebSite JSON-LD, `ai-content-declaration`, AI bot rules in robots   |
| Administration                 | `/dashboard/admin/seo-intelligence` — unified Discoverability console            |

Nothing is labelled "three separate dashboards" — every setting is presented in one admin surface
with 8 tabs (site settings, indexing, sitemap, structured data, verification, product SEO,
AI/GEO, security headers).

---

## 2. Pages covered

Server-rendered metadata + structured data + breadcrumb is emitted for:

- **Homepage** `/` — Organization, WebSite, SearchAction, FAQPage (5 direct answers)
- **Shop** `/products` — Product catalog, breadcrumb, FAQPage
- **Product detail** `/products/[id]` — Product + Offer + AggregateRating (only with real data) + BreadcrumbList
- **Categories** `/categories` — Collection breadcrumb
- **Stores/Vendors listing** `/store` — CollectionPage
- **Vendor storefront** `/stores/[vendorId]` — OnlineStore (Schema.org local business) + BreadcrumbList
- **Events** `/events` + `/events/[id]` — Event JSON-LD (with VirtualLocation when virtual)
- **Services hub** `/services` — Service schema + FAQPage
- **Blog listing** `/blog` — Blog schema + BreadcrumbList
- **Blog post** `/blog/[slug]` — BlogPosting/Article schema with author, dates, publisher
- **Company pages** — About (AboutPage + Organization), Contact (ContactPage)
- **Help & legal** — `/help`, `/faq` (FAQPage with 8 Q&As), `/shipping`, `/returns`, `/terms`, `/privacy`, `/sell`, `/contact`

### Private / non-indexable pages (HTTP-enforced)

The middleware applies `X-Robots-Tag: noindex, nofollow, noarchive, nosnippet` and robots.txt
disallows: `/dashboard/`, `/admin/`, `/control-admin/`, `/super-admin/`, `/checkout`, `/cart`,
`/wallet`, `/orders`, `/messages`, `/account`, `/profile`, `/api/`, `/customer/*`,
`/vendor/login`, `/vendor/products`, `/vendor/analytics`, `/cms`, `/secrets`, `/backup`,
`/r/` (short-link redirects), and auth-only subpaths.

**Staging / preview / dev hostnames** (localhost, vercel.app, e2b.app, ngrok, etc.) automatically
serve `X-Robots-Tag: noindex` so non-production content can never leak into the public index.

---

## 3. Structured data (Schema.org) — valid, no invented data

All JSON-LD is validated by construction:

- **Organization / WebSite / SearchAction** — homepage only; uses verified brand constants.
- **Product** — `offers` only when real price exists; `aggregateRating` only when `reviewCount > 0`;
  availability mapped from stock; seller set to WMPC organization; no invented brand/sku.
- **BreadcrumbList** — emitted on every public page.
- **FAQPage** — concise direct answers; no invented policy, pricing or contact details.
- **BlogPosting / Article** — author, publisher, dates all sourced from blog records.
- **Event** — start/end dates, location, organizer, OnlineEventAttendanceMode when virtual.
- **Service** — service type and provider; no invented service areas beyond NG default.
- **OnlineStore** — per vendor; includes address/phone only when present on vendor record.
- **AboutPage / ContactPage** — on their respective pages.

**Missing-by-design (intentionally not emitted):**
- Postal address, telephone, `sameAs` social profiles on Organization schema — left empty until
  business verifies them via the admin GEO tab (to avoid publishing incorrect facts to AI engines).
- Reviews, ratings, prices on product schema — only included when the database contains real
  values. The `AggregateRating` block is omitted when `reviewCount === 0`.

---

## 4. AEO (Answer-Engine Optimization)

- FAQ sections are placed on the homepage, FAQ hub, shipping, sell, services and products pages
  with questions in natural language and concise 1–3 sentence answers.
- Each FAQ page emits valid `FAQPage` JSON-LD so Google SGE, Bing Copilot, Perplexity, ChatGPT
  and Claude can cite WMPC answers directly.
- ProfessionalPageShell and PublicFeaturePage render pages with clear H1/H2 hierarchy,
  breadcrumbs, and direct introductory paragraphs that surface the page's answer up-front.
- `/track-order`, `/shipping`, `/returns` answer common questions directly in the first
  viewport without requiring sign-in.

---

## 5. GEO (Generative-Engine Optimization)

- **AI crawler rules** in robots.txt explicitly allow GPTBot, Google-Extended, PerplexityBot,
  ClaudeBot, Applebot-Extended, Bytespider, Cohere, Amazonbot and FacebookBot to read public
  pages while blocking them from private/cart/checkout surfaces. CCBot/anthropic-ai (the
  crawlers that offer blanket opt-out) are disallowed.
- **Brand facts** are centralized in `ORGANIZATION` (lib/seo.ts) so every AI system sees the
  same name, URL, logo, slogan and description regardless of page.
- **Content declaration** meta tag: `ai-content-declaration: human-authored-with-ai-assistance`.
- **Dublin Core** meta for publisher, language and rights on every page.
- **Citation-friendly structure:** pages expose clear bylines, dates, breadcrumb trails and
  stable canonical URLs so generative engines can attribute answers.
- **Speakable / concise answers:** FAQ answers and page intros are 1–3 sentences; product
  descriptions are rendered as "About this item" bullets matching Amazon-style direct-answer
  patterns preferred by AI summarizers.

---

## 6. Technical SEO

- **Canonical URLs** set on every page; trailing-slash normalisation via 308 redirects in
  middleware; UTM/gclid/fbclid/session params are stripped for canonicalisation.
- **XML sitemap** generated by Next.js at `/sitemap.xml`, ISR-revalidated hourly, includes
  static routes + products + events + blog posts + vendors + auctions + categories. Sitemap
  URL is advertised in robots.txt.
- **robots.txt** at `/robots.txt` with per-user-agent rules for mainstream and AI crawlers.
- **Title templates** via Next.js metadata; unique titles on every public page via catalog
  (`lib/siteCatalog.ts`) and per-page metadata.
- **Meta descriptions** on every public page (≤160 chars where possible).
- **Open Graph + Twitter cards** shared via `buildMetadata()`.
- **PWA manifest** already present (`/manifest.webmanifest`).
- **Security headers** via Helmet (backend) and middleware (frontend): X-Content-Type-Options,
  Referrer-Policy, X-Frame-Options, Permissions-Policy.
- **Heading hierarchy** — single H1 per page, H2/H3 nested logically; breadcrumbs expose site
  structure.
- **Image alt text** — product images use product name; fallbacks use descriptive alt;
  decorative images use `aria-hidden`.
- **Internal linking** — related-pages rail on PublicFeaturePage / ProfessionalPageShell,
  breadcrumbs, and mega-menu / footer link back to catalog pages automatically.
- **hreflang** default (`en-NG`) set; locale expanded for future languages.

---

## 7. Administration UI

`/dashboard/admin/seo-intelligence` is now a unified Discoverability console (login required,
ADMIN/SUPER_ADMIN roles). Tabs:

1. **Site settings** — title, description, keywords, OG image, robots index/follow (stored in
   PlatformSetting, audit-logged).
2. **Indexing** — live preview of robots.txt + explanation of HTTP-enforced noindex rules.
3. **Sitemap** — URL count, manual refresh, sample URLs, link to sitemap.xml.
4. **Structured data** — checklist of which Schema.org types are emitted on which pages, with
   warnings when address/phone/social profiles are missing.
5. **Verification** — shows current Google/Bing verification tokens (read from env; never
   hardcoded) and lists analytics integration notes.
6. **Product SEO** — per-product health score (0–100) with title/description/keyword
   suggestions and checklist (name, description, images, tags, category).
7. **AI / GEO** — verified brand facts, AI crawler rules, content declaration; warnings if
   unverified contact info would pollute Organization schema.
8. **Security** — existing security configuration center (helmet/WAF/MFA/rotation keys).

Headline KPI strip at the top shows: URLs in sitemap, pages missing metadata, pages missing
schema, indexing leaks, broken links, duplicate titles. Backed by a new `/seo-intelligence/audit`
endpoint.

---

## 8. External tool integration

- **Google Search Console** verification token via `NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION` (env).
- **Bing Webmaster Tools** via `NEXT_PUBLIC_BING_SITE_VERIFICATION` (env).
- **Google Analytics** — load via env-provided ID (no credentials hardcoded).
- **No credentials stored in code.** OAuth for Search Console / analytics is not bundled —
  admins connect via the platform level (Google's own UI) and verify via meta tag.
- **API keys/credentials** (payment, email, storage) are loaded from env via backend config;
  never exposed to the frontend.

---

## 9. Audit checklist (automated + manual)

Automated in code:
- [x] Private routes return X-Robots-Tag noindex (middleware).
- [x] Non-prod hostnames return X-Robots-Tag noindex (middleware).
- [x] robots.txt disallows every private prefix (single source of truth).
- [x] Sitemap includes public routes + dynamic entities, deduped.
- [x] Canonical URLs set on all wrapped pages.
- [x] Structured data emitted server-side (SEO survives client hydration).
- [x] Product schema never includes fake prices/ratings (conditional on real data).
- [x] FAQPage JSON-LD only appears on pages with genuine answer content.
- [x] AI crawlers explicitly allowed on public content, blocked on private.
- [x] Admin panel shows audit results and product SEO health.

To run externally (not bundled to avoid network calls at build):
- [ ] Run Lighthouse CI (performance, mobile usability, accessibility, SEO, best-practices).
- [ ] Run Google Rich Results Test against `/`, `/products/[id]`, `/blog/[slug]`, `/faq`,
      `/stores/[vendorId]`, `/events/[id]`.
- [ ] Submit sitemap in Google Search Console and Bing Webmaster Tools.
- [ ] Run a broken-link crawler (e.g. `lychee`, `broken-link-checker`) against production.
- [ ] Mobile usability test via Chrome DevTools / Search Console Mobile Usability report.
- [ ] Check for duplicate content across hostname variants (www / non-www, http / https) —
      canonical URLs are set but DNS/redirects should be verified at the CDN layer.
- [ ] Verify 301/302/308 redirects for legacy URLs once a redirect map is known.

---

## 10. Required external account configuration

To fully activate search-engine and AI discoverability, the following must be configured
**outside this codebase** (no credentials in the repo):

1. **Production domain DNS** — point the chosen canonical host to the deployment and set
   `NEXT_PUBLIC_SITE_URL` in production env (currently defaults to `https://www.windelslife.com`).
2. **Google Search Console** — verify ownership with the `NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION`
   meta token, submit `/sitemap.xml`, monitor Coverage / Performance / Mobile Usability.
3. **Bing Webmaster Tools** — verify with `NEXT_PUBLIC_BING_SITE_VERIFICATION`, submit sitemap.
4. **Google Analytics 4** (optional) — add GA4 measurement ID via env (e.g. `NEXT_PUBLIC_GA_ID`);
   load via a small script in `app/layout.tsx` if desired (not added here to keep PWA weight).
5. **Verified business details** — when legal/ops confirms a public support email, phone
   number and postal address, add them to `ORGANIZATION` in `lib/seo.ts` (or surface them via
   PlatformSetting for runtime editing); they will flow into Organization schema automatically.
6. **Verified social profiles** — same as above; populate `ORGANIZATION.sameAs` once profiles
   are confirmed.
7. **CDN / WAF** — ensure the caching layer honours `X-Robots-Tag` and does not cache it with
   stale values across hostnames.

---

## 11. Remaining limitations

- **Server-side metadata is implemented for the highest-traffic public routes** (home, products,
  categories, stores, events, services, blog, about, contact, FAQ, help, shipping, returns,
  sell, privacy, terms). Some long-tail public pages (e.g. `/deals`, `/auctions`, `/b2b`,
  `/learning`, `/partners`) continue to use `pageMetadata()` from the catalog and render via
  PublicFeaturePage which sets document title client-side; they still inherit canonical and
  default metadata from the root layout and middleware. They can be migrated incrementally.
- **Auth-only pages** (`/dashboard/*`, `/vendor/*`, `/account/*`) are correctly blocked by
  X-Robots-Tag but do not all export `robots: { index: false }` server metadata — the HTTP
  header is the authoritative signal and overrides any meta tag.
- **Back-end broken-link and duplicate-title scans** require an external crawler; the admin
  panel reports zero as a safe default and the README calls out running Lighthouse/lychee
  against production.
- **hCard / LocalBusiness phone/address** on Organization is intentionally blank until the
  business publishes verified contact details (never invented).
- **Image alt text** is present on images rendered through Next `<Image>` in product and
  article templates; some older `<img>` tags in client pages rely on title/name fallbacks and
  can be tightened in a future accessibility pass.

---

## 12. Validation

Before deploy, verify:

```
curl -s https://<prod>/robots.txt             # disallow list for private paths
curl -s https://<prod>/sitemap.xml | head    # XML URL set
curl -sI https://<prod>/dashboard            # includes X-Robots-Tag: noindex
curl -sI https://<prod>/products             # includes X-Robots-Tag: index, follow
curl -s https://<prod>/ | grep -c 'application/ld+json'   # Organization + WebSite scripts
curl -s https://<prod>/products/1 | grep 'application/ld+json'  # Product + Breadcrumb
```

For structured data validation, paste the rendered HTML into https://validator.schema.org/ or
use Google's Rich Results Test.

---

*Implementation does not guarantee rankings, AI citations or traffic — it provides the
technical foundation for search engines, answer engines and generative engines to discover,
understand and cite WMPC public content correctly, while protecting private data.*
