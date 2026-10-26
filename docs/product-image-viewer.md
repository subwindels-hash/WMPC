# WMPC Product images — hover zoom & the full-size viewer

Status: implemented 2026-10-26 · Owner: storefront experience · Audience: engineering, design, QA

## 1. What the customer gets

Inspecting a product photograph is the difference between buying and abandoning,
so a detail page offers two affordances, both in the idiom shoppers already know
from the reference marketplace:

1. **Hover to zoom (desktop).** Moving the cursor over the product image
   magnifies the area beneath it, *inside the frame the image already occupied*.
   The surrounding page does not move, and nothing is covered: the price, the
   buy box and the delivery estimate stay exactly where they were.
2. **Click or tap for the full-size viewer.** A large, light, centred panel
   over a dimmed-but-visible page, laid out after the reference the storefront
   was designed against: a media tab row (`VIDEOS` where the product has videos,
   always `IMAGES`) over a hairline divider with the close control at the far
   right; the selected image large and contained on the left; the product title
   and a grid of small, consistently sized thumbnails on the right, the chosen
   one ringed in the marketplace teal. On narrow screens the same parts stack in
   reading order — image, title, horizontally scrollable strip — and the panel
   goes full-bleed. Inside it the image keeps its natural aspect ratio,
   magnifies further, pans while magnified, and steps by chevron, thumbnail,
   key or swipe; dismissal is by close button, Escape or backdrop.

One gallery component serves every product detail surface, so the experience is
identical whichever category the shopper arrived from.

## 2. The rule this document exists to protect: never invent detail

Magnification is capped at the point where **one source pixel maps to one device
pixel**:

```
pixelZoom = devicePixelRatio / fitScale
fitScale  = renderedWidth / naturalWidth          (object-contain fit)
maxScale  = clamp(pixelZoom, 1, MAX_ZOOM_CEILING)  (ceiling = 4)
```

Beyond `maxScale` the browser interpolates — it blurs a picture up and calls the
result detail. That is worse than no zoom, because the shopper cannot tell the
difference between a soft product and a soft photograph. So:

| Source | Frame | dpr | `maxScale` | Behaviour |
| --- | --- | --- | --- | --- |
| 1500 × 1500 | 400 × 400 | 1 | 3.75× | full inspection; hover magnifies 2.5× |
| 1500 × 1500 | 600 × 600 | 1 | 2.5× | viewer magnifies to 2.5× and stops |
| 750 × 750 | 400 × 400 | 1 | 1.88× | hover magnifies 1.88×, not 2.5× |
| 750 × 750 | 400 × 400 | 2 | 3.75× | a retina display needs twice the pixels |
| 900 × 1600 (portrait) | 400 × 400 | 1 | 2.66× | aspect ratio preserved, no crop |
| 210 × 179 (a card thumbnail) | 400 × 400 | 1 | 1× | **no zoom offered**; the viewer says *"210 × 179 source — shown at its full available detail"* |

`HOVER_ZOOM_TARGET` is 2.5× and is reduced automatically to `maxScale` when the
source cannot support it. The viewer states the source resolution and the
current magnification in plain numbers on every image, so a shopper is never left
guessing whether a soft patch is the product or the photograph.

## 3. Which asset is served where

| Surface | Element | Source | Why |
| --- | --- | --- | --- |
| Thumbnail rail (48–64 px) | `SmartImage` → image optimizer | `imageSizes` derivative | it really is a thumbnail |
| Fitted main view | `next/image` `fill`, `priority` above the fold | `deviceSizes` derivative (360 … 2560) | sharp on a wide desktop, still small on a phone |
| Hover magnifier | plain `<img loading="lazy">` | **preserved original** | a derivative capped at 2560 px would defeat real magnification |
| Full-size viewer | plain `<img fetchPriority="high">` | **preserved original** | the whole point of opening it |

Originals are preserved verbatim: `backend/src/middleware/upload.middleware.ts`
writes the uploaded bytes to disk (`multer.diskStorage`) or to S3
(`PutObjectCommand`) with no re-encode, no resize and no quality reduction, and
serves them back through the existing `/uploads/:filename` contract. Nothing in
`frontend/src` or `mobile/src` downscales an image before upload either, so what
the vendor uploaded is what the zoom surfaces read.

`frontend/next.config.mjs` gained two optimizer steps (1920, 2560) so a gallery
rendered at full width on a large desktop receives a genuinely sharper
derivative instead of the 1536 px file scaled up. The optimizer stays out of the
zoom path entirely — its `remotePatterns` and cache TTL are unchanged.

Loading order is deliberate: the fitted main image keeps `priority`, and the
full-resolution original is `loading="lazy"` `decoding="async"`, so inspecting a
product never delays the first paint of it. The viewer preloads the previous and
next originals on open, so stepping through a set is instant.

## 4. Components

| Path | Role |
| --- | --- |
| `frontend/src/lib/productImageZoom.ts` | Pure geometry and the media normaliser. No React, no DOM, no network. |
| `frontend/src/components/products/ProductImageGallery.tsx` | Rail + fitted image + hover magnifier + click/tap to open. |
| `frontend/src/components/products/ProductImageLightbox.tsx` | The full-size modal viewer: reference layout, tabs, magnification, transitions. Semi-controlled — the parent owns the selection, the viewer moves immediately and reports upwards. |
| `frontend/src/components/products/ProductMediaVideo.tsx` | The single renderer for a vendor product video, shared by the gallery frame and the viewer so its controls, its accessible name and its one accepted accessibility exception exist exactly once. |

`productImageZoom.ts` is where the contract lives, and each export guarantees one
piece of it:

| Export | Guarantee |
| --- | --- |
| `toProductMedia(images)` | Normalises a bare URL, an array, the `{ images, videos }` envelope, or objects carrying `url` / `secure_url` / `src` / `image_url` into one ordered list (photos first), trimmed and de-duplicated. Every surface uses this one extractor. |
| `containedSize(natural, box)` | The `object-contain` box: natural aspect ratio, no crop, no stretch, for portrait, landscape and square alike. |
| `resolveZoomLimits({ natural, box, devicePixelRatio })` | `maxScale`, `canZoom`, `limitedBySource`, `pixelZoom` — §2 in code. Unmeasured inputs yield no zoom rather than a guess. |
| `hoverScale(limits)` | 2.5×, or less when the source says so, or 1× when there is nothing to reveal. |
| `maxOffset` / `clampOffset` | A drag can never pull the image out of its frame; at fit scale there is no pan at all. |
| `zoomStep(current, direction, limits)` | Multiplicative ×1.5, capped at `maxScale`, and always landing back on exactly 1 — "fit to screen" is never an approximation. |
| `offsetAtPoint` | The image point under the cursor stays under the cursor while the scale changes, in and out. |
| `centreRelative` / `hoverTransformOrigin` | Cursor tracking for the hover magnifier, clamped to the frame. |
| `swipeDirection` | Navigation only at fit scale, only when the horizontal travel clearly dominates. |
| `pinchDistance` / `pinchScale` | Two-finger magnification, clamped to the same honest limits. |
| `describeZoom` | The plain-language statement of source size and magnification, including the honest low-resolution wording. |

Surfaces wired to the shared gallery:

- `frontend/src/components/products/ProductDetailPage.client.tsx` — the single
  detail route for **every** marketplace category (electronics, fashion,
  jewellery, medical equipment and the rest all render through
  `frontend/src/app/products/[id]/page.tsx`), so one wiring covers all of them.
- `frontend/src/app/services/[id]/ServiceDetailPage.client.tsx` — professional
  services, which previously showed only `images[0]` in a raw `<img>` and no
  viewer at all.
- `frontend/src/app/auctions/[id]/page.tsx` — auctions, where bidders inspect
  what they are bidding on.
- `frontend/src/components/giftCardStore/GiftCardStore.tsx` — the printed-card
  artwork inspector. It previously opened an ad-hoc `z-50` overlay with a single
  image; it now hands the shared viewer the real front and back artwork PNGs
  from the public preview endpoint, so a customer comparing finishes gets the
  same panel, thumbnails and keyboard behaviour as everywhere else.

Deliberately not wired:

- `frontend/src/app/pharmacy/medicines/[productId]/page.tsx` renders no gallery
  (it is a prescription-information page that references at most one image in
  page metadata), so there is nothing to improve there.
- The Expo app is covered in §8.

## 5. Desktop interaction contract

- The magnifier is `pointer-events-none`, `aria-hidden`, and `absolute inset-0`
  **inside** the existing `aspect-square` frame, layered over the fitted image
  with identical padding and contain geometry. It cannot swallow a click, cannot
  shift the layout, and cannot cover a neighbouring column.
- Z-order inside the frame: fitted image → magnifier → transparent click-catcher
  (`z-20`) → floated overlay (`z-30`). The Marketplace Applause button therefore
  keeps its own clicks while the rest of the image opens the viewer.
- The wheel magnifies at the cursor. The listener is registered natively with
  `passive: false` so it can call `preventDefault` and the page behind does not
  scroll mid-inspection.
- Hover applies only to a fine pointer (`(hover: hover) and (pointer: fine)`) and
  only to `pointerType === 'mouse'` events; on a touch device the magnifier is
  not mounted at all, and a tap opens the viewer instead.
- Keys in the viewer: `←` / `→` navigate (or move between tabs when focus is on
  a tab, as the tab pattern expects), `+` / `−` magnify, `0` fits, `Esc` closes,
  `Tab` is trapped inside the dialog.
- The close control is icon-only with a 44 px target and its accessible name is
  `Close`; the media tabs are a real `tablist` with `aria-selected` and a single
  `tabpanel`.

## 6. Stacking and motion

The viewer mounts at `z-[300]`, above every fixed layer the site owns: cart
drawer `z-[200]`, AI assistant `z-[100]`, seasonal and B2B headers `z-[80]`–
`z-[95]`, mobile navs `z-[84]`–`z-[110]`, announcement bars `z-[70]`. Nothing a
customer can leave open is able to cover the image under inspection, and
`tests/components/ProductImageLightbox.test.tsx` reads those components' stack
values and fails if any of them reaches the viewer's layer.

Two page-level rules keep the panel unobstructed. Product detail routes
(`/products/<id>`, `/services/<id>`, `/auctions/<id>`, `/pharmacy/medicines/<id>`)
do not render the marketing announcement bar at all — `showAnnouncementBar()`
in `frontend/src/lib/navigation.ts` is the single gate, asserted through
SiteChrome in `tests/components/ProductPageChromeVisibility.test.tsx` — so
nothing sits above the gallery or the viewer there, while listing pages and
every other route keep the bar exactly as before. And the mobile bottom
navigation hides on fine-pointer devices at any width
(`[@media(hover:hover)_and_(pointer:fine)]:hidden`, on top of its existing
`lg:hidden`), so a desktop or laptop browser never shows the phone bar over a
product page however narrow its window, while touch devices keep it below lg.

Opening and closing ease over 190 ms (backdrop opacity, panel scale and
opacity). Closing resolves only after the exit transition, except for customers
with `prefers-reduced-motion: reduce`, for whom an animation they cannot
perceive would be pure delay — they get an immediate close. `motion-reduce:`
variants switch the transitions off entirely.

## 7. Touch interaction contract

- Tap the image → the viewer opens.
- Two fingers → pinch magnification, clamped to §2.
- One finger while magnified → pan, clamped so the frame stays full of image.
- One finger at fit scale → swipe navigates (48 px threshold, horizontal travel
  must dominate by 1.5×, so a scroll or a diagonal drag is not misread).
- Tap while at fit scale magnifies about the touched point; tap again fits.
- `touch-action: none` on the stage keeps the browser from claiming the gesture.
- The chrome rows sit above and below the stage, outside the gesture surface: the
  close button is always visible and reachable, and the image can never overlap
  it. One pair of arrow buttons renders at every breakpoint (a duplicated compact
  pair was removed — two controls must not share one accessible name).
- Background scroll is locked for as long as the viewer is open, with the
  scrollbar width reserved so the page behind does not jump.

## 8. Accessibility

- The viewer is `role="dialog"` `aria-modal="true"` with a stable accessible name,
  takes focus on open, restores it to the element that opened it on close, and
  traps `Tab`. Escape dismissal comes from the shared
  `frontend/src/hooks/useEscapeToClose.ts`.
- The close button's accessible name is its visible text (`✕ Close`) — no
  `aria-label` overriding what a voice-control user can see.
- Thumbnail labels in the rail keep the wording the detail page has always used
  (`View image 2 of {product}` / `Play video 1 of {product}`); the viewer's strip
  uses a distinct label (`View image 2 of 3 in full size`) so no two controls on
  the page share a name.
- The magnifier is decorative (`aria-hidden`): the same information is available
  through the viewer, which is fully keyboard-operable.
- Vendor videos still have no caption track. That is a real gap rather than a
  false positive, it is stated once in `ProductMediaVideo` instead of once per
  surface, and it is recorded in the accepted-exceptions table of
  `docs/ops/accessibility-runbook.md`. Consolidating the renderer is also why
  the accessibility tripwire in `tests/a11y/enforcement.test.ts` still counts
  eight inline disables after this feature landed.

## 9. Mobile application (Expo)

`mobile/src/screens/product/ProductScreen.tsx` keeps its existing `expo-image`
carousel. Bringing this interaction to the native app is a follow-up rather than
part of this change: it needs `react-native-gesture-handler` and `reanimated`
wiring in the Expo tree, and the acceptance criteria for this work — hover with a
mouse, a viewport-sized modal, breakpoint behaviour — are properties of the
responsive website, which phone and tablet shoppers already use. The native app's
carousel is unaffected and unchanged.

## 10. Verification

Automated:

```bash
npm --prefix frontend run test -- tests/lib/productImageZoom.test.ts
npm --prefix frontend run test -- tests/components/ProductImageGallery.test.tsx
npm --prefix frontend run test -- tests/components/ProductImageLightbox.test.tsx
npm --prefix frontend run test -- tests/components/ProductDetailLayout.test.tsx
npm --prefix frontend run typecheck
npm --prefix frontend run lint
```

| Suite | Tests | Pins |
| --- | --- | --- |
| `tests/lib/productImageZoom.test.ts` | 45 | media normalisation, contain geometry for portrait/landscape/square, the §2 ceiling, cursor-fixed zoom, frame-clamped pan, swipe and pinch rules, honest wording |
| `tests/components/ProductImageLightbox.test.tsx` | 44 | reference layout (image left, title + thumbnails right, mobile reading order), stacking above page chrome, tabs, thumbnail ring and in-place swap, open/close transitions and reduced motion, original-not-thumbnail source, aspect ratio, every close path, scroll lock and focus, magnification and its limits, pan and pinch, navigation, video, low-resolution honesty |
| `tests/components/ProductImageGallery.test.tsx` | 27 | unchanged rail labels and optimizer usage, viewer entry points, overlay clicks, magnifier geometry and containment, pointer capability, low-resolution refusal, lazy loading, load-failure fallback |
| `tests/components/ProductDetailLayout.test.tsx` | 5 | the pre-existing detail-layout contract, including Escape dismissal |

Manual matrix — every cell should be checked on a real device or a resized
browser:

| Axis | Values |
| --- | --- |
| Orientation | portrait, landscape, square |
| Resolution | 1500 px+ original, ~750 px, a small vendor thumbnail |
| Count | one image, several images, images plus a video, no image |
| Input | mouse hover, mouse click, wheel, keyboard only, touch tap, pinch, swipe |
| Viewport | 360 px, 768 px, 1024 px, 1440 px, 2560 px |

For each cell confirm: correct scale (no crop, no stretch), sharp magnification
where the source permits it and an honest message where it does not, working
previous/next at both ends of the set, the buy box and price visible while
hovering, the close control reachable, and no background scroll while the viewer
is open.

## 11. Follow-ups

- Native-app pinch/swipe inspection in `mobile/src/screens/product/ProductScreen.tsx`.
- Optional server-side generation of an explicit "zoom" derivative for very large
  uploads (8000 px+), where streaming the original on a slow connection is
  wasteful; the geometry in `frontend/src/lib/productImageZoom.ts` would read that
  derivative's dimensions exactly as it reads the original's today.
