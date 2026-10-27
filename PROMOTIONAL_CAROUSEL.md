# Promotional shopping carousel (web homepage)

A horizontally scrollable rail of promotional campaign cards on the **web
marketplace homepage**, directly below “More products to explore”.

**Scope: web only.** Nothing in this feature is imported, rendered or scheduled
by the native mobile app (`mobile/`). There is a regression test that fails if a
carousel symbol ever appears under `mobile/`.

---

## 1. Where it appears

`frontend/src/components/marketplace-home/MarketplaceHome.tsx` renders the rail
inside the same stack as “More products to explore”:

```
MoreProducts            ← existing section (unchanged)
PromoShoppingCarousel   ← new, immediately after it
GiftCardBrands          ← existing
BrowsingHistoryRecommendations ← existing
```

Because it is a sibling inside that stack, no other section can drift between the
two, and the existing section order is otherwise untouched. The rail is
toggleable in Dashboard → Super Admin → **Storefront homepage → section list** as
`promoCarousel` (“Promotional shopping carousel (web)”).

## 2. Data model — an existing authority, extended

The platform already had a promotional/banner authority (`banner_ads`, the Step
67 monetization service, its admin RBAC, scheduling window and audit rows). The
carousel is a **placement of that authority**, not a second campaign system:

| Concern | Where it lives |
| --- | --- |
| Card rows | `banner_ads` with `placement = 'HOMEPAGE_CAROUSEL'` |
| Scheduling window | existing `start_at` / `end_at` |
| Active switch | existing `is_active` (plus `archived_at` for "removed") |
| Ordering | new `display_order` |
| Copy | new `eyebrow`, `body`, `offer_text`, `image_alt` |
| Treatment | new `background_color`, `ink` (`DARK`/`LIGHT`) |
| Artwork | existing `image_url` (uploaded to `/uploads/…` or a curated `/images/…` path) |
| Destination | existing `target_url` |

Migration: `backend/prisma/migrations/20261027140000_promotional_shopping_carousel/migration.sql`
— additive and idempotent; existing banners are unaffected and `banner_ads` RLS
already covers the new columns.

## 3. API

| Method | Path | Auth | Purpose |
| --- | --- | --- | --- |
| `GET` | `/api/v1/monetization/promotions` | public | Live cards, in display order (max 12) |
| `GET` | `/api/v1/monetization/admin/promotions` | ADMIN / SUPER_ADMIN / CONTROL_ADMIN | All cards, including scheduled and inactive |
| `GET` | `/api/v1/monetization/admin/promotions/preview` | ADMIN / SUPER_ADMIN | Server-evaluated “what would publish right now” |
| `POST` | `/api/v1/monetization/admin/promotions` | ADMIN / SUPER_ADMIN | Create |
| `PUT` | `/api/v1/monetization/admin/promotions/:id` | ADMIN / SUPER_ADMIN | Edit (partial merge) |
| `DELETE` | `/api/v1/monetization/admin/promotions/:id` | ADMIN / SUPER_ADMIN | Remove (archived, audited) |
| `PUT` | `/api/v1/monetization/admin/promotions/order` | ADMIN / SUPER_ADMIN | Persist a new order |
| `POST` | `/api/v1/monetization/admin/promotions/media` | ADMIN / SUPER_ADMIN | Upload artwork (JPEG/PNG/WebP/AVIF, 5 MB) |

Service: `backend/src/services/promoShoppingCarousel.service.ts`.
Controller: `backend/src/controllers/promoShoppingCarousel.controller.ts`.
Routes: `backend/src/routes/monetization.routes.ts`.

### Validation

Nothing admin-supplied reaches a shopper unvalidated:

* **Destination** — an app route (`/…`, never `//host` or `/\host`) or an absolute
  `http(s)` URL without embedded credentials. `javascript:`, `data:`, `vbscript:`
  and whitespace/control-character obfuscation are rejected.
* **Artwork** — a `/uploads/…` or `/images/…` path, or an absolute `http(s)` URL.
  Uploads are re-checked against a narrow image MIME allow-list after multer has
  written them, and the served URL is built from the generated filename, never
  the client's.
* **Colour** — `#rgb` / `#rrggbb` only, normalized to lower-case `#rrggbb`.
* **Contrast** — `ink` is resolved from the background by WCAG relative
  luminance; an explicit override that would fall below 3:1 is refused, and the
  rail recomputes the treatment from the colour it actually paints.
* **Copy** — length caps per field, whitespace collapsed, control/bidi characters
  stripped so a headline cannot spoof the rendered card.
* **Schedule** — optional start (defaults to now) and optional end (stored as a
  sentinel and serialized back to `null`); an inverted window is rejected.

## 4. Frontend

* `frontend/src/components/marketplace-home/PromoShoppingCarousel.tsx` — the rail
  and `PromoCardTile` (the reusable card component).
* `frontend/src/components/marketplace-home/promoCarousel.ts` — the card
  contract plus pure ordering / ink / fallback helpers.
* `frontend/src/components/storefront/PromoCarouselManager.tsx` — the admin
  console (create, edit, reorder, publish/unpublish, schedule, upload, remove,
  local preview and a server “preview live” of the published rail). It is mounted
  in `HomepageManager` beside the homepage templates.

Each card is a real `<article>` containing one `<Link>`; the rail is never a
flattened image. Five full cards plus a partial sixth are visible on a wide
desktop (`~5.4` cards per view), reducing to 3.4 / 2.6 / 2.4 / 1.25 at smaller web
widths.

### Interaction and accessibility

* Left/right buttons with `aria-label`s, disabled at the ends, `aria-controls` on
  the rail; keyboard users activate them with Enter/Space.
* Trackpad, wheel, touch and native arrow-key scrolling inside the rail; scroll
  snapping lands cards flush.
* Visible focus rings on the rail buttons and on each card link.
* No autoplay. Five cards are visible at once, so rotating them under a shopper
  would be disorienting, and the existing marketplace rails are user-driven —
  autoplay is therefore not appropriate here and no pause control is needed.
* `prefers-reduced-motion` downgrades scrolling to instant and disables the
  hover image scale.

### Performance

* `next/image` with explicit `sizes`, `loading="lazy"` (only the first card is
  eager) and AVIF/WebP negotiation from `next.config.mjs`.
* Fixed card height plus a `flex-1` image box means the space is reserved before
  the image arrives — no layout shift.
* The read goes through the shared public-data cache (single-flight + 15 s TTL),
  so the section never adds a request storm on the homepage.
* The rail is a client component but renders nothing until its cards resolve;
  an empty campaign list means the section is omitted rather than shown empty.
  Curated fallback cards appear only when the read *fails*, never when an
  administrator has deliberately published nothing.

## 5. Seeding and administration

`backend/prisma/seed.ts` seeds six original campaigns (seasonal, fashion,
electronics, home, deals, beauty) with artwork in
`frontend/public/images/promotions/`. Re-seeding is keyed on the headline: it
never duplicates a card and never overwrites an administrator's edits.

## 6. Tests

* `frontend/tests/components/PromoShoppingCarousel.test.tsx` — ordering, schedule
  filtering, contrast, one-link-per-card rendering, arrow scrolling, empty and
  failure states, axe WCAG A/AA, homepage placement, and “not imported by the
  native app”.
* `backend/tests/promoShoppingCarousel.test.ts` — destination/artwork/colour
  validation, contrast, schedule derivation, ordering, serialization, and the
  schema/migration/routing contract (including “no parallel promo table”).
* `backend/tests/promoShoppingCarouselController.test.ts` — payload validation
  before persistence, auth on writes, upload MIME checks, limit clamping.

```bash
npm --prefix frontend test -- tests/components/PromoShoppingCarousel.test.tsx
npm --prefix backend test -- tests/promoShoppingCarousel.test.ts tests/promoShoppingCarouselController.test.ts
```
