# Global Website Builder

One builder for the homepage and the other public pages, extending the
[Homepage Builder](HOMEPAGE_BUILDER.md). Open **Dashboard → Page Builder**.

## Audit

| Existing piece | Use here |
| -------------- | -------- |
| `builder_documents`, versions and components | One document per page. No migration. |
| Homepage Builder service and routes | Take a `?page=` parameter. No new API routes. |
| `SiteChrome` (frame around public pages) | Shows each page's published sections. No page was edited. |
| `lib/pageRoutes.json` (generated route list) | The page inventory: 373 routes, about 220 outside signed-in workspaces. |
| `/dashboard/admin/page-builder` | Now also lists every page. No new frontend routes. |
| `/pages/[slug]` | Address of new landing pages. |
| Visual builder (`/builder`), Theme Studio, `/pages` block pages | Unchanged. Site style can copy a Theme Studio colour. |

In the dashboard sidebar, Homepage Builder and Page Builder sit together under **Website Management**.

Page content is written in React, not stored as data. The builder adds sections around a page;
on text-only pages it can also copy the wording into sections and show those instead.

## What each page supports

| Pages | Sections above and below | Background, hide header or footer | Replace content |
| ----- | ------------------------ | --------------------------------- | --------------- |
| About, Contact, FAQ, Terms, Shipping, landing pages | Yes | Yes | Yes |
| Other public pages, including cart and checkout | Yes | Yes | No |
| Homepage | Full section control (see Homepage Builder) | No | Not needed |
| Dashboards and vendor workspaces | No | No | No |

- A template such as `/products/[id]` applies to every page of that kind. One product, vendor or
  article cannot be customised on its own.
- Each page has its own draft, versions, schedule and history. Publishing one changes no other.
- The header, menu and footer are shared and edited in the Homepage Builder.
- Permissions are those of the Homepage Builder: Super Admin, or Admins when granted. The grant
  covers all pages together.

## Search and sharing (SEO)

Each supported page has a search title, search description, sharing image and a "do not list"
setting, written into the HTML by the server. Empty fields keep the built-in text, which also
applies when the API is unreachable. Set the homepage's in the builder's "Search and sharing
(SEO)" tab.

- Supported: the pages listed in `frontend/src/lib/seoPages.json` and custom landing pages.
- Not supported: product, vendor, article and other item templates, which keep their own
  titles, and pages that never declared metadata (cart and checkout among them).
- Changes, including unpublishing, can take about a minute.
- "Do not list" sets the page's robots tag. It does not remove the page from the sitemap.

To support another page, export `generateMetadata = withPageSeo('/path', metadata)` and add the
path to `seoPages.json`. A test checks that every listed page does so.

## Editing built-in text

On About, Contact, FAQ, Terms and Shipping, "Edit the built-in text" (under "Page settings") reads
the headings, paragraphs, lists, links and images shown in the preview and turns them into
sections. The page is then set to show those sections instead of its own content.

- The copy is plain text in a simpler layout. Links are listed under their section rather than
  sitting inside the sentence, and decorations such as badges are left out.
- It copies what the preview shows, including any automatic translation in your browser.
- It is a snapshot. Later code changes to the page's wording do not reach a replaced page.
- Unpublish to return to the built-in page.
- Search engines receive the edited text: published sections are in the server HTML.

## Site style

"Site style" in the Homepage Builder sets the font, text size, brand colour and button corners for
public pages. It is saved, published, scheduled and restored with the homepage, like the header and
footer. Page layouts are stored separately, so changing it does not alter them.

- Values come from fixed lists, plus one colour that must keep white text readable.
- The brand colour changes the shared buttons and brand-coloured elements. Most other colours are
  written into individual components and stay as they are.
- Theme Studio themes can be picked to copy their colour.
- Dashboards and vendor storefronts are not affected.
- Menus are edited under "Header and navigation". The announcement bar keeps its existing manager
  at `/dashboard/admin/announcements`.

## Sessions

| Session | Scope | State |
| ------- | ----- | ----- |
| 1 | Per-page drafts, publishing, schedules, versions and public read | Done, `726f0e8` |
| 2 | Page list, editor, preview on the real page, sections on public pages | Done |
| 3 | SEO title, description, sharing image and listing setting per page | Done |
| 4 | Site-wide font, text size, brand colour and button corners; links to menus and announcements | Done |
| 5 | Per-page header overrides; editing one product, vendor or article | Not started |
| 6 | Editing built-in text and images on content pages, by copying them into sections | Done |
| 7 | Staging, ClamAV, real listings, Safari, Firefox and phones | Needs the owner |

## Known limits

- Published sections are rendered on the server. If the API does not answer within 1.5 seconds,
  that request is served without them and the browser loads them afterwards.
- Public changes can take about a minute to reach visitors because of caching.

## Tests

- `backend/tests/homepageBuilderDb.test.ts` (needs `WMPC_RUN_DB_TESTS=1`)
- `frontend/tests/components/website-builder.test.tsx`
- `frontend/tests/lib/pageSeo.test.ts`
- `frontend/tests/components/site-style.test.tsx`
- `frontend/tests/components/copy-content.test.tsx`
- `frontend/scripts/website-builder-live-check.cjs`
