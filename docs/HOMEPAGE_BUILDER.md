# Homepage Builder

Super Admin → Website Management → Homepage Builder (`/dashboard/admin/homepage-builder`).
It edits the existing marketplace homepage; it is not a second homepage.

## How it works

- The layout is one visual-builder document (`builder_documents`, kind `HOME`, slug
  `wmpc-homepage`). Published versions are `builder_document_versions`, saved section
  templates are `builder_components` (category `homepage-section`). No migration is needed.
- The first draft mirrors the current homepage's sections and order. Nothing public
  changes until **Publish**. Publishing activates the Marketplace template.
- **Unpublish** returns to the built-in layout. The old `homepages.config` is never rewritten.
- `GET /api/v1/storefront/homepage` adds `layout` when a layout is published.
  Editor API: `/api/v1/admin/homepage-builder`.
- Publishing clears the server's cached layout. Visitors' browsers and other API
  instances can show the previous page for a short cache period.

## Editing

- Add, remove, duplicate, hide and reorder sections (drag, or the arrow buttons).
- Existing widgets (hero, categories, product rails and so on) can be placed, hidden and
  styled. Their content is still managed where it was before.
- Custom sections: announcement bar, hero slides, banner cards, text, image and text,
  products, vendors, categories, live shopping, events, benefits and footer links.
- Per section: style, colours, background image, spacing, alignment, columns per device,
  hide per device, start and end dates.
- Header, on every public page: logo, desktop menu items and menu bar colour (dark shades
  only, because the menu text is white).
- Header, on the homepage: search (hidden, in the row, above or below it) and the cart,
  account, wishlist and notification icons. A hidden icon is listed in the site menu.
- Footer, on every public page: brand line, contact details, social links and extra links.
  The standard navigation and legal links cannot be removed.
- **Schedule** publishes a saved copy at a set time and can switch back later. The API
  process checks every 30 seconds.

## Real data only

Custom product and vendor sections read live records and exclude rows marked as demo.
A section with no matching records is not shown to visitors. The preview explains why.
The automotive source lists auto parts and bicycles only; vehicles for sale are not included.
The built-in widgets keep their existing behaviour, including demo category padding.

## Permissions

The Super Admin can do everything. An Admin gets access only when the Super Admin turns on
**Admin access** (edit, and separately publish). The grant applies to the Admin role, not to
individual accounts. Vendors and customers have no access. Changes are written to the audit log.

Editors can enter only plain text, checked links, image addresses and hex colours. Uploads go
through the shared image verification and malware scan, so production needs the scanner.

## Tests

- `backend/tests/homepageBuilderDb.test.ts` (needs `WMPC_RUN_DB_TESTS=1`)
- `frontend/tests/components/homepage-builder.test.tsx`
- `frontend/scripts/homepage-builder-live-check.cjs`: browser run of the whole workflow
  against a local or staging site.

## Not covered

- Signed-in dashboards, the profile page and the B2B storefront keep their own headers.
- Menu items apply to the desktop menu. The mobile menu drawer and bottom bar are unchanged.
- No footer layout editor, and no per-device text or images apart from the phone image on slides and banners.
