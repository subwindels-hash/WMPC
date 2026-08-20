# WINDELS Site, SEO, Native Agent and Media Installation

**Production domain:** https://www.windelslife.com  
**Date:** 2026-08-19

## Native WMPC AI Agent

- The only inference transport is private Ollama `/api/chat`.
- `WMPC_AI_PROVIDER` accepts only `LOCAL`.
- `WMPC_AI_BASE_URL` rejects public internet hosts. Allowed targets are localhost, the `ollama` Docker service, `.internal` DNS, and RFC1918 private addresses.
- No OpenAI-compatible transport, external AI-provider key, or external fallback exists.
- Authenticated visitors use tenant/RBAC-scoped Agent sessions.
- Guests use `POST /api/v1/ai-agent/public/messages`, a read-only concierge with no tools, database, session, or private data access.
- `GlobalAiAgentChat` is mounted once in the root provider and therefore appears throughout the website.

## SEO

- Production metadata base, Open Graph URLs, Twitter cards, organization/website JSON-LD, sitemap and robots all use `https://www.windelslife.com`.
- Root metadata supplies a default title/description/image to every route.
- The sitemap includes the indexable public route catalog plus live products and events; dashboards, account pages and checkout are excluded by robots.
- Admin SEO settings are available at `/dashboard/admin/seo-intelligence` and persisted/audited through `/api/v1/seo-intelligence/settings`.
- Google and Bing verification environment variables are supported.
- Browser icons, Apple icon and PWA icons are installed.

## Generated media

| Asset | Use |
|---|---|
| `/brand/windels-logo.png` | Website brand mark and source for icons |
| `/brand/wmpc-ai-agent.png` | Website-wide Agent profile image |
| `/brand/windels-social-card.png` | Open Graph and Twitter social image |
| `/images/review-community.png` | Review empty-state/community artwork |
| `/images/marketplace-fallback.png` | Missing product/live marketplace image fallback |
| `/icon.png`, `/apple-icon.png`, `/icon-192.png`, `/icon-512.png` | favicon, Apple and PWA icons |

All generated source media is stored under `frontend/public/brand` or `frontend/public/images`; route-owned metadata icons remain in `frontend/src/app`, as required by Next.js.

## File cleanup

The per-homepage `AIShoppingAssistant` was removed. One global Agent now serves Marketplace, Enterprise, Commerce, Sourcing, B2B, Christmas, account and operational pages without duplicate widgets or duplicate session behavior. Browser API defaults are same-origin `/api/v1`; production browser code does not call localhost.

## Verification

- Optimized Next.js production build: **passed**, 285 generated routes.
- Static HTTP route traversal: **190/190 pages returned HTTP 200**, with no 404 or 5xx response.
- Domain metadata check: homepage output contains `https://www.windelslife.com` and the production social-card URL.
- Media check: robots, sitemap, manifest, favicon, Apple icon, logo, Agent avatar, social card, review image and marketplace fallback all returned HTTP 200.
- Backend regression suite: **190 files / 2,310 tests passed, 0 failed**.
- Backend and frontend TypeScript plus targeted ESLint: **passed**.
