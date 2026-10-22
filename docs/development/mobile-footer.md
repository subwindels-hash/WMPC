# WMPC mobile footer — Amazon-inspired redesign

_Last verified: 2026-10-22 · branch `arena/f15fdbde-wmpc`_

The mobile app's footer was rebuilt around the structure and ergonomics of the
Amazon mobile footer: one full-width **Back to top** strip, stacked link groups
with large touch targets, a language/currency band, legal links and a
brand/copyright block. It keeps WMPC's identity, palette, routes and data — no
Amazon logo, trademark or wording is used anywhere.

Only the **mobile** footer changed. `frontend/src/components/layout/GlobalFooter.tsx`,
`frontend/src/components/marketplace/MarketplaceFooter.tsx` and every other web
footer are untouched.

## 1. Structure

| Band | Content | Notes |
| --- | --- | --- |
| A · Back to top | Full-width bar (`#37475A`), 48 pt tall, chevron + label | Scrolls the hosting screen to the top; falls back to the homepage when the screen cannot scroll |
| B · Sign-in | Full-width primary button + "Create account" | Guests only — disappears the moment a session exists |
| C · Link groups | `Let Us Help You`, `Shop`, `Services & Experiences`, `Make Money with Us`, `Get to Know Us` | Stacked on phones (one column), two columns from 720 pt |
| D · Language & currency | Language, currency and delivery-country rows with the current value | Opens sheets that write the existing `prefs` slice |
| E · Trust | Secure payments, payment marks, verified-vendor / delivery / returns badges | Kept from the previous footer — it is WMPC trust content |
| F · Legal | Terms, privacy, payment information, shipping, returns, policies, accessibility | Wrapped rows, 40 pt targets |
| G · Branding | Lockup → home, `Proudly Powered by WIL.®`, `© {current year} WINDELS GROUP`, `WINDELS GROUP & COMPANY` | Year is computed with `new Date().getFullYear()` — never hardcoded |

Palette uses the existing marketplace chrome tokens (`colors.chrome[800]`
`#37475A`, `chrome[900]` `#232F3E`, `chrome[950]` `#131A22`, `chrome.border`
`#3a4553`), i.e. the same values the web footer already uses.

## 2. Every row is a real destination

`__tests__/mobileFooter.test.tsx` walks the exported `FOOTER_GROUPS` and
`FOOTER_LEGAL_LINKS`, pushes every path through the real `openPath` router and
fails if a path lands on the router's unknown-path catch-all or on `AccessDenied`.

| Group | Rows → destination |
| --- | --- |
| Let Us Help You | My Account → `Account` · My orders → `Orders` · Wishlist → `Wishlist` · Shopping cart → `Cart` · Track order → `TrackOrder` · Messages → `Messages` · My wallet → `Wallet` · Appointments & bookings → `Bookings` · Help Center → `Help` · FAQs → `FAQ` · Customer care → `Info(customer-care)` · Returns & refunds → `Info(returns)` |
| Shop | All Categories → `Categories` · Shop all products → `ProductList` · Deals → `ProductList(deals)` · Live shopping → `Live` · Food vendors → `Food` · Events & tickets → `Events` · Live auctions → `Auctions` · Buy a Gift Card → `GiftCards` |
| Services & Experiences | Professional services → `ServiceCategory` · Vendor Stores → `StoreList` · All services → `Services` · Register as a service provider → `PostService` |
| Make Money with Us | Sell on WMPC → `Register` · Become a Seller → `Register(VENDOR)` · Dashboard → `VendorWorkspace` (**vendor role only**) · Plans & pricing → `Subscriptions` · Subscriptions → `Subscriptions` · Affiliate programme → `Affiliate` |
| Get to Know Us | About WMPC · Contact us · Blog & stories · Trust & safety · Security |
| Legal | Terms of service · Privacy policy · Payment information · Shipping & delivery · Returns & refunds · Marketplace policies · Accessibility |
| Locale | Language (sheet) · Currency (sheet) · Deliver to → `Location` |

Two router gaps were closed while building this, because the previous footer
already tapped them and they fell through to the "about" page:

* `/location` → `Location`
* `/settings` → `Settings`

and a real **Payment information** page was added to `InfoScreen`
(`InfoPageKey: "payments"`), mapped from `/payment-information` and `/payments`.
It documents the payment methods that exist in the app (cards, bank transfer,
wallet, gift cards via Paystack/Flutterwave), server-side verification, the
ledger and card-data handling — it does not promise anything the platform does
not do.

## 3. Account state and roles

* Guests see the sign-in band; tapping an account row sends them to `Auth`
  instead of an empty screen.
* Cart, tracking, help, shop and company rows work without an account.
* The vendor **Dashboard** row is rendered only for `roleName === "VENDOR"`.
  Permissions themselves are still enforced by the backend — the footer only
  avoids offering a door the shopper cannot open.

## 4. Language and currency

* Both controls read and write the existing `prefs` slice
  (`prefsSlice.setLocale` / `setCurrency`), which already persists through
  `api/storage` — no new storage, and an existing preference is never reset.
* **Translation is real, not decorative.** `scripts/generate-footer-copy.cjs`
  copies the strings this footer renders out of the shared web catalogue
  (`frontend/src/lib/uiCopy/*.ts`) into `src/lib/footerCopy.generated.ts`.
  All 61 strings are translated in all 11 non-English storefront languages
  (fr, es, pt, de, ar, zh, ha, yo, ig, pcm, sw) — the generator prints the
  coverage table and CI fails if the generated file drifts (`check:footer-copy`).
* Arabic renders right-to-left (text aligned right, rows reversed).
* Currency uses the app's existing `DISPLAY_CURRENCIES` list, so the displayed
  prices match what the rest of the app formats.

## 5. Where it appears

`HomeFooter` (home) now delegates to the shared `MobileFooter`; every other
screen uses `<ScreenFooter />`, which wires the footer to the screen's own
`navigation` through `openPath`.

| Screen | Container wired for Back to top |
| --- | --- |
| Home | existing `RefreshScrollView` ref |
| Product | `ScrollView` ref |
| Product list / category results | `FlatList` `scrollToOffset` |
| Categories | `RefreshScrollView` ref |
| Service category | `ScrollView` ref |
| Service listing | `ScrollView` ref |
| Vendor storefront (and store directory) | `ScrollView` / `FlatList` refs |
| Cart | `ScrollView` ref |
| Checkout | `ScrollView` ref |
| Account | `ScrollView` ref |

## 6. Responsive behaviour

* Phone: single column, 44 pt minimum row height, 16 pt gutters, no horizontal
  scrolling anywhere (`numberOfLines={2}` on rows, wrapping legal/trust rows).
* Tablet/desktop (≥ 720 pt): the same groups in two columns; everything else
  unchanged.
* `useSafeAreaInsets().bottom` is added inside the footer so the last line never
  sits under the home indicator.
* No animation beyond the existing bottom-sheet slide, so reduced-motion users
  see no extra movement.

## 7. Verification (2026-10-22)

| Check | Result |
| --- | --- |
| `npx jest --ci` (mobile) | **158 / 158** tests, 15 suites (was 137/137) |
| Footer suite | **19** tests — structure, back-to-top, every path resolvable, guest/member/vendor, language, currency, RTL, overflow |
| Copy-drift suite | **2** tests — generated file matches the web catalogue; every translation has a real English source |
| `npm run typecheck` | clean |
| `npm run lint` | 0 errors (pre-existing warnings only) |
| `npm run verify:imports` | ✅ 118 source files resolve cleanly |
| `npm run check:footer-copy` | ✅ up to date |
| `npx expo export --platform android` | ✅ exit 0, production Hermes bundle |
| `npm test` (web-adjacent) | untouched — no frontend file changed |

## 8. Known limitations

* Translation covers the **footer** (this task) plus the `WMPC mobile` shell
  strings it owns. Other screens are still English-only; their copy has not yet
  been moved onto the shared catalogue, so a language change does not translate
  them yet. The picker lists only the 12 languages that have a completed web
  catalogue — the remaining web locales (family fallbacks such as `it`, `nl`,
  `ru`) are not offered rather than being shown untranslated.
* The currency picker offers the 9 display currencies the mobile app can format
  (the web list is longer and will follow when the FX engine is shared).
* Push/deep-link behaviour is unchanged; the footer only routes through the
  existing `openPath` table.
* This sandbox has no headless browser, so the visual proof is the mounted React
  tree in `mobileFooter.test.tsx` plus the Expo bundle; no screenshot is
  claimed.
