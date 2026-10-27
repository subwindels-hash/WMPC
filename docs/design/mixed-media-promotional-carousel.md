# Mixed image and video promotional carousel

The web marketplace homepage includes an Amazon-inspired promotional rail immediately above **Discover your next best seller**. It uses WMPC-owned copy, imagery, generated video clips and interaction patterns — no Amazon branding or proprietary assets.

## Scope

- Web application only. The component is imported by `frontend/src/components/marketplace-home/MarketplaceHome.tsx` and is not part of the native mobile app.
- The carousel is grouped directly above **Discover your next best seller**; More products to explore, gift cards and browsing history keep their existing relative order further down the page.
- On wide desktop, roughly five 272–280px cards are visible with a partial neighbor indicating more content.

## Card formats

| Format | Behavior |
| --- | --- |
| `image` | Poster-style image, intro, bold headline, optional offer, campaign background and destination link. |
| `video` | Poster-first lazy video, visible play button, play/pause, mute, volume, optional captions and fullscreen. No automatic playback. |
| `muted_autoplay` | Starts silently only when the card and section are visible, no other carousel video is playing, and reduced motion is off. Loops when configured. Always retains accessible controls. |

Every card's meaning is available as readable text, so sound is never required. A failed video leaves the poster image visible with a clear fallback status.

## Data and administration

Cards are stored in the existing platform-administered `homepages` row in `config.promotionalCarousel`. This reuses the current homepage manager, admin RBAC, public cache, audit logging and configuration validation instead of creating a second campaign database.

- `GET /api/v1/storefront/homepage` keeps returning the active homepage, but its carousel config is sanitized to currently active, in-window cards and public fields only.
- `GET /api/v1/storefront/homepages` and `PUT /api/v1/storefront/homepages/:id/config` remain the admin read/write surfaces.
- Administrators open **Dashboard → Campaigns → Promotional carousel** (also linked from the super-admin Homepage Manager) to create, edit, reorder, activate/deactivate, schedule and preview cards.
- The same card renderer powers the admin's unpublished preview.
- Active/inactive state and inclusive campaign start/end windows are enforced server-side before public exposure.

### Validation

`backend/src/services/promotionalCarousel.schema.ts` is the single server-side definition. It validates card types, field lengths, hex background colors, card IDs, campaign dates, media URLs and destinations. Internal destinations must be root-relative; external destinations must be HTTPS without embedded credentials. Video cards require both a poster and a video. Muted-autoplay cards are always muted and always keep controls.

## Media uploads and storage

The admin UI uploads through the existing `POST /api/v1/builder/media` endpoint. Uploads assigned to the `promotional-carousel` folder receive an additional exact allow-list from `backend/src/utils/promotionalMedia.ts`:

- JPEG, PNG or WebP posters/images;
- MP4/H.264-preferred or WebM video;
- WebVTT caption files;
- maximum 10 MB, matching the existing multer limit;
- MIME and filename extension must agree, which rejects disguised executables.

Generated storage filenames and the existing private S3/local storage path are reused; no storage credentials or direct bucket URLs are exposed. The private S3 `/uploads/:filename` stream now forwards valid HTTP byte ranges, so browsers can seek video without downloading the whole object. Static development files use Express's built-in range support.

The bundled starter clips are four-second, 640×360, fast-start MP4/H.264 Main-profile files with AAC silence and WebVTT captions for the manual video cards. They are each under 25 KB and were generated from existing WMPC project imagery.

## Playback lifecycle

- A poster image is present before any video source is attached.
- Manual videos use `preload="none"` and have no `src` until a visitor presses play.
- Only visible cards attach video sources; an `IntersectionObserver` rooted at the rail pauses/releases sources as cards leave.
- A second section-level observer and `visibilitychange` pause videos when the section or tab is hidden.
- A section-level playback owner ensures no two promotional videos play simultaneously.
- On unmount or source detach, the video is paused and its source removed.
- `prefers-reduced-motion: reduce` disables autoplay and uses immediate (non-smooth) carousel scrolling.

## Accessibility and interaction

- The rail is a labelled region. Its left/right buttons are keyboard focusable and handle Arrow keys, Home/End and PageUp/PageDown; trackpads, touch, wheel scrolling and button clicks navigate the same rail.
- Buttons have explicit names; mute/captions expose `aria-pressed`; fullscreen is keyboard reachable.
- Captions use native `<track kind="captions">` and a user-controlled toggle.
- Headline text color is computed from configured background luminance for contrast.
- Images and fallback posters carry meaningful alternative text.
- Fixed card and section heights avoid layout shifts while homepage configuration loads.

## Tests

- Backend: schema validation, public filtering, upload validation, byte-range parsing and wiring tests.
- Frontend unit: mixed media, placement, controls, fallback, reduced motion, off-screen pausing, single-owner playback and admin CRUD/preview/upload.
- Browser: `frontend/e2e/promotional-carousel.spec.ts` verifies homepage placement, links, scrolling, lazy video controls, muted autoplay and reduced-motion behavior.
