# Marketplace Category Catalogue

The 31-department WMPC category tree: what it contains, how it is stored, how every
storefront surface reads it, how a Super Admin changes it, and how the artwork is
built and verified.

```
31 departments → 152 subcategories → 762 child categories = 945 rows
214 artwork files (31 department cards + 31 banners + 152 subcategory cards)
```

---

## 1. Source of truth

`backend/src/data/productCategoryCatalogue.ts` declares the taxonomy once, in the
order the brief lists it (Electronics first, *Additional Marketplace Departments*
last). Everything else — database rows, API payloads, slugs, image paths, SEO copy,
the offline frontend snapshot — is derived from that module. Adding a category
means editing that file and re-running the sync; no hand-written SQL, no second list
to keep in step.

Each node carries:

| Field | Departments | Subcategories | Child categories |
| --- | --- | --- | --- |
| `slug` | unique, ≤60 chars, `[a-z0-9-]` | unique | unique |
| `name`, `description`, `icon` | ✔ | ✔ | ✔ |
| card image (800×600 WebP) | ✔ | ✔ | — (inherits) |
| banner image (1440×540 WebP) | ✔ | — (falls back to card) | — |
| alt text, SEO title/description | ✔ | ✔ | ✔ |
| `level` / `sort_order` / `is_featured` | 1 / 10…310 / curated | 2 / per parent | 3 / per parent |

Child categories deliberately store **no artwork**. They render as text chips in the
mega-menu and category grid, and when a surface does render one as a tile the read
path substitutes the nearest ancestor's photograph (`resolveCategoryImage`), so no
tile is ever an empty frame or an unrelated stock photo.

Deterministic paths — never hand-typed URLs:

```
/images/categories/<department-slug>/department.webp            800×600  card
/images/categories/<department-slug>/banner.webp               1440×540  hero
/images/categories/<department-slug>/<subcategory-slug>.webp    800×600  card
```

---

## 2. Database

`ProductCategory` gained eleven additive columns (description, image_url, image_alt,
banner_url, banner_alt, icon, level, sort_order, is_featured, seo_title,
seo_description) plus indexes on `(level, is_active)` and `sort_order`. Migration
`20261030120000_product_category_catalogue` is additive only — no data rewrite, no
lock beyond adding nullable columns — and the generated baseline was regenerated
afterwards (`npm run db:migrate:baseline`).

Rows are platform-global reference data, so every write runs in the catalogue
platform context; `is_active` and tenant handling are untouched.

### Sync

```bash
npm --prefix backend run db:seed:categories          # standalone, idempotent
npm --prefix backend run db:seed                     # full seed (calls the sync)
```

`syncCategoryCatalogue({ mode })` matches on `slug`, then on the legacy alias map:

- **`fill`** (default) — creates what is missing, fills columns that are `NULL`/empty,
  and leaves anything an operator already set (name, description, artwork, ordering,
  featured flag) exactly as it is.
- **`force`** — re-asserts catalogue-owned copy and placement.
- Legacy demo rows are **adopted, not duplicated**: `food-drinks` becomes the
  `grocery-food` department and `professional-services` becomes `services-professional`,
  keeping their `id` so existing products stay filed correctly. The report lists every
  adoption (`food-drinks → grocery-food (#12)`).
- Neither mode ever deletes a row, never re-points a product, and never re-activates a
  category a Super Admin retired.

Every run ends by invalidating the category cache key, so storefront reads see the
change immediately.

### Verification without a database

```bash
npm --prefix backend run categories:verify          # structure + artwork + snapshot
npm --prefix backend run categories:snapshot:check  # offline fallback is current
npm --prefix backend test -- tests/categoryCatalogue.test.ts
```

`categories:verify` fails if the department count is not 31, a slug is malformed or
duplicated, a parent reference dangles, two siblings share a name, an artwork file is
missing / not WebP / not exactly 800×600 or 1440×540 / under 512 bytes / over 400 KB,
a tier-3 node carries its own artwork, or the committed frontend snapshot has drifted.

`tests/categoryCatalogue.test.ts` runs offline (in-memory fake of the two Prisma calls
the sync makes) and locks: catalogue shape, slug safety, artwork determinism, ancestor
image fallback, tree nesting/pruning/featured filtering, first-run creation of all 945
rows, idempotent re-runs, legacy adoption, operator edits surviving `fill`, retired
categories staying retired, tenant stamping and parent-link repair semantics.

---

## 3. API

Public, cached 5 minutes (`public, max-age=300, stale-while-revalidate=600`):

```
GET /api/v1/products/categories?depth=1|2|3&featured=1
GET /api/v1/products/categories/:slug     → category, breadcrumbs, children,
                                            related siblings (≤12), department
```

Super Admin (`/api/v1/admin/categories`, `SUPER_ADMIN` bypasses RBAC):

```
GET    /                 list (search, level, includeInactive)
GET    /catalogue        catalogue-vs-database diff for the sync panel
POST   /                 create (parent_id, name, slug, copy, SEO, ordering, flags)
POST   /reorder          { orderedIds: number[] } → sort_order (i + 1) * 10
POST   /sync             { mode: 'fill' | 'force' } → report
PUT    /:id              update every editable column
POST   /:id/image?kind=card|banner   multipart upload → optimised WebP
DELETE /:id              retire (optionally reparent children)
```

Slugs are auto-generated from the name when omitted and de-duplicated
(`-2` … `-499`). Local uploads are re-encoded to WebP in place at the target
dimensions with `sharp`; object-storage uploads keep the original and are served
through the CDN.

Vendor listing creation (`POST /product-types/:type/products`) accepts an optional
`categoryId`; the engine validates it in the platform context and files the product
when the category is active, or creates it unfiled rather than failing the listing.

---

## 4. Storefront surfaces

| Surface | File | What changed |
| --- | --- | --- |
| Homepage *Popular Categories* | `components/marketplace-home/TrustAndCategories.tsx` | one non-wrapping `CategoryRail` row (was a 4→8 column grid) with single-row skeleton |
| Department bar (all widths) | `components/marketplace-home/MobileMarketplaceNav.tsx` | `MobileCategoryScroller` renders every department on one `CategoryRail` row; the `xl:hidden` cap and the 14-item slice are gone, so desktop gets the rail too |
| Desktop mega-menu | `components/marketplace/CategorySidebar.tsx` | department panels with subcategory photos and child chips |
| All Categories page | `components/marketplace/pages/CategoriesPage.client.tsx` | visual catalogue, live search across all three tiers, featured rail, offline snapshot fallback |
| Category landing pages | `components/marketplace/pages/CategoryLandingPage.client.tsx`, `app/categories/[slug]/page.tsx` | hero banner, breadcrumbs, child tiles, related categories, server metadata + `BreadcrumbList`/`ItemList` JSON-LD |
| Product listing & filtering | `components/marketplace/ProductCatalog.tsx` | department chip rail (one non-wrapping row, `CategoryIcon` glyphs) + active-category banner, on top of the existing recursive category `<select>` filter |
| Vendor product form | `components/products/CategoryPicker.tsx` in `components/products/TypedProductBuilder.tsx` | cascading department → subcategory → child picker writing `categoryId` |
| Super Admin management | `components/super-admin/CategoryManager.tsx`, `app/dashboard/super-admin/categories/page.tsx` | full CRUD, artwork/banner upload, drag-free ↑↓ reorder, retire/activate, fill/force sync |
| Shared artwork renderer | `components/marketplace/CategoryImage.tsx` | `next/image`, skeleton while loading, `onError` fallback, reset on `src` change |

Images are served through `next/image`, which emits AVIF and WebP at the requested
device sizes (`frontend/next.config.mjs` already enables both formats); the committed
files are WebP so the optimiser never has to transcode a JPEG at request time.
Aspect ratio is fixed per slot (4:3 cards, 8:3 banners) with `object-fit: cover` and
an explicit `objectPosition`, so nothing stretches on desktop, tablet or mobile.

The offline fallback (`frontend/src/data/categoryCatalogueSnapshot.json`) is
generated from the same module and is used only when the API is unreachable; the
page says so and offers a reload. Regenerate with `npm run categories:snapshot`.

### 4.1 Category presentation standard (site-wide)

One visual language for categories everywhere: a **circular navy badge** holding a
transparent SVG glyph, with the **category name on one line directly underneath**.
Every surface renders the same two components, so a category cannot look
different on the home page than it does on the shop page or in the mega-menu.

| File | Role |
| --- | --- |
| `components/marketplace/CategoryTile.tsx` | the tile: circular badge + glyph + one-line label (`CategoryTile`), badge only for list rows (`CategoryBadge`), `CategoryTileSkeleton`, and the shared size/tone tables |
| `components/marketplace/CategoryRail.tsx` | the row: non-wrapping track, fixed-width tiles, edge fades, chevron buttons, keyboard/wheel/touch scrolling, link **or** button tiles (`onSelect`/`selectedId`), `CategoryRailSkeleton` |
| `components/marketplace/CategoryIcon.tsx` | 80 inline SVG glyphs on a 24×24 grid, `DEPARTMENT_ICONS` (all 31 slugs), ~70 whole-word subject rules, `resolveCategoryIcon()` |
| `lib/categoryLabels.ts` | `shortCategoryLabel()` (abbreviation, never a comma, never a wrap) and `categoryHref()` (the pre-existing landing-path → `?categoryId=` → search rule) |
| `app/globals.css` | `.category-rail` / `.category-rail-dark` — thin scrollbar, `scroll-behavior: smooth`, `touch-action: pan-x`, `overscroll-behavior-x: contain`, reduced-motion fallback |

**Badge.** Marketplace navy `#232F3E` on light surfaces. On surfaces that are
already navy (department bar, mega-menu, commerce/enterprise navigation) the badge
steps up to `#37475A` with a `ring-white/25` so it stays visible — same family,
same diameter, same white glyph. Sizes are `xs` 28 px, `sm` 40 px, `md` 48 px,
`lg` 56 px, with the glyph scaled to match (16/20/24/28 px) and tile widths of
56/72/88/104 px so rails never wrap.

**Glyph.** Transparent inline SVG coloured by `currentColor` (white inside the
badge), drawn in the same idiom as `MarketplaceIcon`: `fill="none"`,
`stroke-width="1.8"`, round caps and joins. No photography. Resolution order is
slug → subject keyword → parent department → `storefront`; keywords match whole
words, so "headphones" is not a phone, "appliances" is not an app, "party" is not
art and "carpet" is not a pet. Across the live catalogue that yields 68 distinct
glyphs over 945 categories, with 11 (1.2 %) inheriting the generic fallback.

Where it is applied:

| Surface | File | Presentation |
| --- | --- | --- |
| Department bar (all widths) | `marketplace-home/MobileMarketplaceNav.tsx` | `CategoryRail`, dark tone, `md` |
| Home *Popular Categories* | `marketplace-home/TrustAndCategories.tsx` | `CategoryRail`, light tone, `md` (`sm` when `dense`), *View All* top-right |
| Home category showcase cards | `marketplace-home/ProductCategoriesShowcase.tsx` | `CategoryBadge` `lg` + one-line title (was a 1.15:1 photo card) |
| Home hero *Shop by Category* aside | `marketplace-home/MarketplaceHero.tsx` | `CategoryBadge` `xs`, dark tone (was an emoji) |
| Shop page filters | `marketplace/ProductCatalog.tsx` | `CategoryRail` as **buttons** (`aria-pressed`, active ring), light tone, `sm` |
| All Categories / Shop by Category page | `marketplace/pages/CategoriesPage.client.tsx` | *Popular Categories* → one `CategoryRail` row (`lg`); subcategory rows → `CategoryBadge` `sm` |
| Category landing pages | `marketplace/pages/CategoryLandingPage.client.tsx` | child + related categories → `CategoryTile` `sm` grids |
| Mega-menu | `marketplace/CategorySidebar.tsx` | `CategoryBadge` `xs` for departments, `sm` for subcategories, dark tone |
| Commerce home *Shop by Category* | `commerce-home/CommerceHero.tsx` | `CategoryRail`, light tone, `md` (was a 3→6 column emoji grid) |
| Commerce navigation | `commerce-home/CommerceNavigation.tsx` | 13 hardcoded emoji departments now carry catalogue slugs → `CategoryIcon`; live category pills use the glyph |
| Enterprise navigation | `enterprise-home/EnterpriseNavigation.tsx` | `CategoryIcon` (was `category.icon ?? '◈'`) |
| Classic homepage rail | `homepage-renderer/ClassicHomepage.tsx` | `CategoryRail`, light tone, `sm`, with its offline-demo `hrefFor` rule preserved |

Layout contract for every rail, identical at 375 px, 768 px and 1440 px:

- **One row, always.** The track is `flex flex-nowrap overflow-x-auto`; every tile
  is a fixed width with `shrink-0`. A long name cannot push a category onto a
  second line or change the row height — 32 `md` tiles ≈ 2 900 px of content
  scrolls inside any viewport instead of wrapping.
- **Names stay on one line.** Labels are `whitespace-nowrap truncate`, and long
  names are abbreviated first (`Bags, Luggage & Accessories` → `Bags & Luggage`,
  `Industrial, Commercial & Scientific Equipment` → `Industrial`); the full name
  is kept in `title`.
- **Scrolling works every way a user tries it**: touch swipe, wheel, trackpad,
  thin scrollbar, Arrow/Home/End keys, and chevron buttons that appear only under
  `@media (hover: hover) and (pointer: fine)`, with edge fades marking more content.

Category surfaces no longer request artwork at all. The §5 pipeline still owns
photography for department **banners** (the All Categories page headers and
landing-page heroes), which are hero art rather than category icons.

`tests/components/CategoryRail.test.tsx` asserts the contract against the real 31
departments: single row, identical tile widths, nowrap/ellipsis labels, zero
`<img>`, 31 distinct glyphs with matching stroke geometry, one identical badge per
rail (`bg-[#232F3E]` on light surfaces, `bg-[#37475A]` + white ring on navy ones),
preserved hrefs, and icon resolution for all 945 catalogue nodes.
`tests/components/ProductCategoriesShowcase.test.tsx` asserts the showcase tile
renders the same badge instead of a photo.

---

## 5. Artwork pipeline

```bash
# 1. print the request list: 183 sources, slug by slug, with the subject each must show
npm --prefix backend run categories:images:needed
#    → tools/category-images/SOURCES_NEEDED.md + sources-needed.csv

# 2. stage one image per slug in tools/category-images/raw/<slug>.(jpg|png|webp)

# 3. resize/centre-crop to WebP at the exact presentation size, write the manifest
npm --prefix backend run categories:images
npm --prefix backend run categories:images -- --check   # CI: no drift

# 4. gate everything together
npm --prefix backend run categories:verify
```

`backend/scripts/build-category-images.mts` centre-crops every source to the target
aspect ratio (never stretches), encodes WebP at quality 82, and writes
`tools/category-images/artwork-manifest.json` recording source, licence, dimensions
and output hash for each file. `tools/category-images/raw/` is git-ignored; the
optimised WebP files under `frontend/public/images/categories/` and the manifest are
committed.

Artwork status as of 2026-10-30: **the 214 files are not yet committed.** The image
generation service available in this workspace returns `403 PERMISSION_DENIED`
(account flagged), and web image search returns mostly sub-600px thumbnails from
copyright-restricted hosts (Getty, Dreamstime, Vista, Amazon, retail blogs), which
cannot be shipped as licensed marketplace artwork or upscaled to 800×600 without
visible degradation. Until sources are supplied the read path still works: every
surface falls back to `/images/marketplace-fallback.png` and `npm run
categories:verify` lists exactly which files are missing.

To finish the artwork, run `categories:images:needed` for the request list
(`tools/category-images/SOURCES_NEEDED.md`), drop one image per slug into
`tools/category-images/raw/<slug>.(jpg|png|webp)` — ≥ 800×600 for cards; department
sources also produce the 1440×540 banner, so headroom top and bottom crops best —
then run `categories:images` and `categories:verify`.

---

## 6. Final verification checklist

| # | Check | How | Status |
| --- | --- | --- | --- |
| 1 | All 31 departments exist | `categories:verify` + `tests/categoryCatalogue.test.ts` | ✅ |
| 2 | All subcategories and child categories added | same (152 + 762, 945 rows) | ✅ |
| 3 | Every category has a correct, relevant image | deterministic paths wired end-to-end | ⚠️ files pending (see §5) |
| 4 | No broken image URLs | `CategoryImage` fallback + `categories:verify` byte/size/format checks | ✅ code, ⚠️ pending files |
| 5 | Desktop, tablet and mobile render correctly | single-row `CategoryRail` at every breakpoint (§4.1) + fixed aspect ratios and `next/image` sizes for artwork surfaces; `tests/components/CategoryRail.test.tsx` | ✅ |
| 6 | Vendor listing form uses the new structure | `CategoryPicker` → `categoryId` → `product.category_id` | ✅ |
| 7 | Filtering and navigation work | chip rail, category `<select>`, mega-menu, landing pages, `/categories/:slug` | ✅ |
| 8 | Super Admin can manage everything | `app/dashboard/super-admin/categories` (CRUD, upload, reorder, retire, sync) | ✅ |
