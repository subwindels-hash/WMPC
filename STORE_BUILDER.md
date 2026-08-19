# WINDELS Visual Store & Page Builder

## Status

Phase 1 shipped 2026-08-19 — native **Next.js / React / TypeScript / Node /
Express / Prisma / PostgreSQL**. No WordPress, PHP, Elementor or WooCommerce
anywhere in it; the Elementor/Webflow feature set was used as functional
inspiration only. It is **not** an AI website generator: the primary
interaction is human → visual editor → storefront.

## What already existed (and why this is not a duplicate)

The Step 93 `pages` / `page_blocks` pair was a stub: 8 block types
(`HERO, PRODUCT_GRID, CTA, TEXT, IMAGE, VIDEO, TESTIMONIAL, FAQ`), admin-only,
one flat list of blocks, no versions, no store ownership, no responsive
styling, no commerce data. It is left untouched (existing pages keep working)
and the builder ships alongside it as `builder_*`.

## Architecture

```
Next.js editor (/dashboard/store-builder)        Next.js storefront (/s/…)
        │  client components, DnD                       │  server component
        ▼                                               ▼
   /api/v1/builder  ──────────────────────────────  /api/v1/builder/render
        │
   visualBuilder.controller  (zod parse, actor resolution)
        │
   builder/permissions.ts  ← pure: who may do what, to which store
        │
   visualBuilder.service.ts
        ├── builder/schema.ts  ← pure: widget registry, sanitize, validate
        ├── builder/query.ts   ← pure: query plan, conditions, bindings
        ▼
   Prisma / PostgreSQL  +  existing WMPC product / category / review /
                            vendor / wallet / checkout services
```

The three pure modules hold every rule that matters (what a widget may
contain, what a style may say, who may publish, what a query may select), so
the security and correctness posture is unit-testable without a database.

## Data model — 4 tables (migration `20260819140000_visual_store_builder`)

| Table | Purpose |
|---|---|
| `builder_documents` | One row per page/template/header/footer/popup/menu/section. Carries **both** `draft_tree` and `published_tree`, SEO, settings, conditions, ownership (`vendor_id`). |
| `builder_document_versions` | Immutable snapshots (`PUBLISH`, `RESTORE`), capped at 50 per document. |
| `builder_components` | Reusable component subtrees (§15), per store or marketplace-shared. |
| `builder_themes` | Global design tokens: colours, typography, breakpoints, scoped custom CSS (§14). |

A single `kind` discriminator (`PAGE, HOME, PRODUCT_TEMPLATE,
CATEGORY_TEMPLATE, COLLECTION_TEMPLATE, LANDING, HEADER, FOOTER, POPUP, MENU,
SECTION`) covers every document type — they differ in *where* they render, not
in how they are edited. All four tables are RLS `tenant_isolation` protected;
rollback in `scripts/visual-store-builder-rollback.sql`.

## Page representation (§35)

Pages are a **structured node tree**, never raw HTML:

```
{ version: 1, root: {
    id, type: 'container',
    props:   { … }            // only props the widget declares
    styles:  { desktop|tablet|mobile: { …allow-listed CSS } }
    query:   { source, categorySlug, sort, limit … }   // data, resolved server-side
    conditions: [ { type: 'authenticated' } ]           // evaluated server-side
    animation:  { effect, duration, hover }
    children: [ … ]
} }
```

## Widget catalogue — 88 widgets

`layout` (7) · `basic` (10) · `commerce` (37) · `store` (10) · `content` (15) ·
`form` (1) · `navigation` (9), plus `component_ref` and `loop`.

Commerce and store widgets are marked `dynamic`: the saved tree contains a
**query, never data**, so a published page always reflects the live catalog.
`tests/visualBuilderRenderer.test.ts` fails the build if the backend registry
and the frontend renderer map ever drift, so no widget can be offered in the
editor and then render as nothing.

## Security posture (§19, §20, §32, §40)

| Threat | Control |
|---|---|
| XSS via props | Unknown props dropped; URL props pass `isSafeUrl` (https / root-relative / mailto / tel only — `javascript:`, `data:`, `//host` rejected) |
| XSS via rich text | Restricted tag allow-list; `script/style/iframe/object/form/link/meta` and every attribute except a re-validated `href` removed |
| CSS escapes | Style property allow-list; `expression()`, `@import`, `behavior:`, foreign `url()` stripped; `position` limited to static/relative/absolute/sticky; `z-index` clamped 0–100 so a design cannot float over marketplace chrome |
| Arbitrary JS | **Not supported at all.** No script widget, no event-handler props |
| Custom CSS | Developer/super-admin only, scoped to the document root (`:root`/`html`/`body` rewritten to the scope), stripped from a merchant's save rather than rejecting the document |
| Cross-store data | The query planner applies the owning `vendor_id` to the `where` clause itself — a widget cannot query another store |
| Private data | Fixed `PRODUCT_CARD_SELECT` projection + a binding allow-list (`BINDABLE_FIELDS`); `customer.email`, `order.*`, `tenant_id` are unbindable |
| Draft/published status | Only `status: PUBLISHED` products are ever queryable |
| Import smuggling | Imports run through the same sanitizer as a normal save |
| Authorization | Decided server-side from the resolved actor; the frontend's role list is convenience only |
| Audit | Every create/save/publish/unpublish/restore/archive/theme change writes an `AuditLog` row with user, role, entity and metadata |

## Permission model (§31)

| Role | Capability |
|---|---|
| Customer | No builder access at all |
| Vendor / Store manager | Full control of **their own** storefront documents; marketplace templates are read-only (clone, don't edit) |
| Marketplace admin | Owns marketplace-wide documents + shared templates; may act on any store for support |
| Super admin / Developer | Everything, including custom CSS |

## Publish pipeline (§27, §29)

```
edit → save draft → validate → publish
                       │
                       ├─ blockers: unknown widget, missing required prop,
                       │            duplicate node id, unsafe URL, missing alt
                       │            text, children on a leaf, query on a
                       │            non-queryable widget, >500 nodes, >12 deep
                       └─ warnings: skipped heading levels, empty page
```

Draft and published trees are separate columns, so **editing can never damage
the live storefront**. Publishing snapshots a version first; restoring loads a
version **into the draft** (never straight to live) and snapshots the current
draft first, so a restore is itself undoable.

## Storefront rendering (§36, §39, §42)

`/s/[store]/[[...slug]]` is a React **server component** with `revalidate = 60`
(ISR). It fetches the published document — queries already resolved — renders
HTML plus one scoped `<style>` block, and emits Next.js metadata from the SEO
block. Measured from the production build:

```
ƒ /s/[store]/[[...slug]]           191 B      ← customer-facing storefront
ƒ /dashboard/store-builder/[id]   17.9 kB     ← the editor
```

The editor never reaches the customer bundle. Animations are emitted inside
`@media (prefers-reduced-motion: no-preference)` (§18), and responsive styles
become real `max-width` media queries at the theme's breakpoints (§17).

## Editor (§2)

Three panels — widget library + layer tree · live canvas · inspector — with
HTML5 drag-and-drop from the library or between nodes, click-to-select, undo/
redo (50 steps, ⌘Z / ⇧⌘Z), duplicate (⌘D), delete, device preview
(desktop/tablet/mobile), and inspector tabs for content, layout, typography,
background, spacing, animation, visibility and advanced. Tree edits are pure
transforms in `frontend/src/lib/builder/types.ts` (unit-tested), including the
guard that refuses to drag a container into its own subtree.

## Commerce integration (§3, §46)

Add-to-cart and Buy-now link into the **existing** WMPC product and checkout
routes — the builder does not reimplement cart, checkout or payment, and the
renderer test asserts no payment fields appear in builder output. Product
grids/carousels/best-sellers/new-arrivals/related read live `Product` rows
through the existing catalog tables.

## API (`/api/v1/builder`)

`GET /render` (public, published only) · `GET /widgets` · CRUD on
`/documents` · `/documents/:id/validate|publish|unpublish|preview` ·
`/documents/:id/versions` + `/versions/:versionId/restore` ·
`/documents/:id/export` · `/documents/import` · `/components` · `/theme`.

## Verification performed

* **`tests/visualBuilder.test.ts` — 40 tests**: widget-registry coherence,
  prop/URL/HTML/CSS sanitization, publish blockers and warnings, structural
  limits, query planning (including the cross-store escape attempt), binding
  allow-list, server-side condition pruning, the full permission matrix, theme
  and SEO sanitization.
* **`tests/visualBuilderRenderer.test.ts` — 14 tests**: backend↔frontend
  registry parity both ways, exactly one sanitized `dangerouslySetInnerHTML`,
  sandboxed embeds, checkout links present / payment fields absent, storefront
  is a server component with ISR and no editor import, and the editor tree
  operations.
* **Full backend suite: 187 files · 2,253 tests · 0 failures.** Typecheck,
  eslint, Prisma baseline check, OpenAPI, GraphQL, SDKs, diagrams and docs
  portal all regenerated and green.
* **`npm run build` (frontend) passes** — every route compiles, including the
  new storefront and editor pages, with the bundle sizes quoted above.
* One real bug was found by these tests during development and fixed in the
  code (numeric `zIndex` bypassed the clamp because the numeric branch
  returned before the check).

### Not verified in this environment — be aware

There is **no PostgreSQL in this sandbox**, so the database round-trips
(create → save draft → publish → restore → render) were exercised only through
their pure logic and type contracts, not against a live database. The repo has
no DB-backed integration harness (all 2,253 tests are unit-level), so this
matches existing practice, but before production the following need a real
run: migration apply on a live database, an end-to-end publish, and an
authenticated permission probe per role.

## Deliberately not built in this phase

Media library UI (uploads still go through the existing media/product-media
service), the popup **trigger runtime** (documents and conditions exist; the
client-side exit-intent/scroll trigger script does not), mega-menu attachment
to the global site header, loop-over-arbitrary-datasets beyond products/
categories/reviews, A/B testing of documents, and the visual form-field
designer (the `form` widget references an existing `DynamicForm`). Each is an
extension of these tables rather than a rework.
