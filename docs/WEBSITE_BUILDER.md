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
| `/dashboard/admin/page-builder` | Also lists every page and hosts the slider manager. No new frontend routes. |
| `/pages/[slug]` | Address of new landing pages. |
| Visual builder (`/builder`), Theme Studio, `/pages` block pages | Unchanged. Site style can copy a Theme Studio colour. |

In the dashboard sidebar, Homepage Builder, Page Builder and Slider & Carousel Manager sit together under
**Website Management**.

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

## Sliders and carousels

**Dashboard → Website Management → Slider & Carousel Manager**
(`/dashboard/admin/page-builder?view=sliders`). The two older promotion managers are tabs on the
same screen and work as before.

A saved slider is a builder document (kind `SECTION`, slug `slider:<id>`), so drafts, publishing,
schedules, version restore, audit and permissions are the builder's own. No migration, new route
or new page.

| Area | What can be set |
| ---- | --------------- |
| Slide content | Desktop and phone images, video (uploaded MP4 or WebM, up to 10 MB), small heading, heading, description, button label and link, campaign tracking (`utm_source`, `utm_medium`, `utm_campaign`) |
| Slide design | Font, text colours and alignment, text width, position of text and button (drag or sliders, per screen size), solid or gradient overlay, image focus and fit, background and button colours |
| Slide state | Draft or published, active or inactive, start and end, priority; order by drag or arrows |
| Display | Autoplay, seconds, speed, slide or fade, arrows, dots, pause on hover, swipe, loop, height and slides side by side per screen size, hide per screen size, maximum width, gap, corners, spacing, text animation |
| Pages | All public pages, homepage, `/products`, one product category, search results, vendor storefronts, deals, landing pages, any listed page or exact address; top or bottom |

- A slider can also be placed inside a homepage or page layout with the "Saved slider or
  carousel" section.
- Editing a slider changes it everywhere it is used and never edits a page layout.
- The preview shows the draft at desktop, tablet and phone widths. Publishing is what makes
  changes public.
- Drafts, inactive, not-yet-started and ended slides are filtered out by the server. A browser
  that already has the page can show an ended slide for up to about a minute.
- "All public pages" skips sign-in, registration, password and checkout screens unless they are
  named. Sliders never appear in dashboards or vendor workspaces.
- Permissions are checked by the server: Super Admin; Admins only when granted Homepage Builder
  access (one grant covers pages and sliders); vendors and customers never.
- Limits: 100 slides and 100 page assignments per slider.
- Autoplay stops for visitors who ask for reduced motion, and has a pause button.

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
| 8 | Slider & Carousel Manager. Added under an active feature freeze; **owner sign-off pending** (no counted metric grew) | Done |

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
- `frontend/tests/components/slider-manager.test.tsx`
- `frontend/scripts/website-builder-live-check.cjs`
