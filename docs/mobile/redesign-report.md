# WMPC Mobile Redesign — Deliverables Report

Date: 2026-10-22
Branch: `arena/3ab4434a-wmpc`
Scope: Expo/React Native app in `mobile/`, matched against the Next.js app in `frontend/`.

---

## 1. Executive summary

The mobile app was rebuilt around the existing WMPC backend instead of a fresh demo. It now has:

- the web design language (orange `#e67817`, gold accents, silver/chrome surfaces, Inter-derived type scale, 10 px cards, pill badges, brand lockup);
- role-aware navigation: five customer tabs, plus a leading **Workspace** tab for vendors, delivery partners and admins;
- **75 screen components** across 84 source files (~29.5k LOC) and **83 registered routes**;
- **176 unique backend calls**, every one of which resolves to a route that exists in the Express app (script-verified against 1,525 backend routes);
- strict typecheck, lint, unit tests, and Android + iOS production bundles passing;
- four **separate staff sign-in experiences** (customer, vendor, delivery, admin) with post-login role verification, so a customer credential can never land in a vendor/admin console.

What is **not** claimed: this environment has no emulator, simulator or device, so no screen has been visually verified on hardware and there are no device screenshots. Section 10 lists exactly what was and was not executed. Parity is claimed for the journeys in the audit, not for all 240 web routes (see `parity-audit.md`).

---

## 2. Mobile stack discovered (before) and what changed

| Area | Before | After |
| --- | --- | --- |
| Framework | Expo ~51, RN 0.74.5, React 18.2 | unchanged (no framework swap) |
| Entry point | `package.json#main = expo-router/entry` with **no `app/` directory** — the app could not boot | `main = index.js` → `registerRootComponent(App)` |
| Routing | single `RootNavigator` importing legacy combined screens, `AppStackParamList` | typed root stack + tabs + three workspace stacks, deep-link config |
| State | Redux Toolkit with auth/cart/features/location/prefs | reused; added secure cart hydration and session-expiry handler |
| HTTP | axios client with single-flight refresh | reused; corrected several endpoint contracts (section 7) |
| Design | partial brand, mixed legacy components | shared token set + UI kit (Button, Input, Card, Sheet, Empty/Error, Skeleton, Badge, ListRow) |
| Dead deps | `expo-router` (entry pointed at a router with no `app/`), `react-native-webrtc` (pulled a second React Native 0.86 into `node_modules`, breaking Metro) | removed; `postinstall` guard deletes any duplicate nested RN; `expo export` succeeds |

The typed service layer (`src/services/*.service.ts`) was kept and extended — it is the single place where endpoints live, which is what made the API audit in section 7 possible.

---

## 3. Design-system parity

Tokens in `mobile/src/theme/tokens.ts` mirror `frontend/tokens/design-tokens.json` and `tailwind.config.ts`:

- primary orange scale (`#e67817` at 600), gold accent, chrome/silver gradients;
- semantic colours (danger/success/warning/info/live) plus `market` tones for badges;
- 4-point spacing scale, radii (6/8/10/12/16/full), shadow presets;
- typography roles: display, hero, title, subtitle, body, bodyStrong, caption, small, micro, label — used instead of ad-hoc font styles;
- 44 pt `TOUCH_TARGET` and safe-area-aware `Screen`, `AppHeader`, `RefreshScrollView`.

Brand assets were regenerated from the web lockup: `assets/icon.png`, `adaptive-icon.png`, `notification-icon.png`, `splash.png` (orange glyph on white, splash on white).

Cards, section headers, stat tiles, bottom sheets, confirm dialogs, segmented controls, empty/loading/error states and toast feedback are the shared web patterns re-implemented for touch.

---

## 4. Navigation architecture

```
Root stack
├─ Tabs (bottom navigation)
│  ├─ Workspace  ← only for VENDOR / DELIVERY / ADMIN·SUPER_ADMIN·CONTROL_ADMIN
│  ├─ Home
│  ├─ Shop (categories)
│  ├─ Search      (hidden for staff — search is in the header)
│  ├─ Cart        (badge = total quantity)
│  └─ Account
├─ Customer routes: Product, ProductList, StoreList, VendorStore, Cart, Checkout,
│  Orders, OrderDetail, TrackOrder, Wallet, Wishlist, Notifications, Messages,
│  Chat, SupportTickets, ProfileEdit, Security, Settings, Subscriptions, Library,
│  Bookings, Events/EventDetail, Auctions/AuctionDetail, Live/LivePlayer,
│  Food/FoodVendor, GiftCards/GiftCardDetail, Blog/BlogPost, Help/HelpArticle,
│  FAQ, Info, Affiliate, RecentlyViewed, Recommendations, Location
├─ VendorLogin / DeliveryLogin / AdminLogin / Auth / Register / Forgot / Reset
├─ VendorWorkspace → 10 screens
├─ DeliveryWorkspace → 2 screens
├─ AdminWorkspace → 8 screens
└─ AccessDenied
```

- **Role gating is re-checked inside each workspace navigator** (`role !== 'VENDOR' → AccessDenied`), not only by hiding the tab. The API remains the final authority (permissions are enforced server-side).
- Deep links: `wmpc://`, `https://wmpc.windels.com`, universal links for `/products/:id`, `/orders/:id`, `/blog/:slug`, `/events/:id`, `/auctions/:id`, `/live/:id`, `/food/:id`, `/stores/:id`, staff logins, and an Info fallback for legal/marketing paths. Numeric params are parsed to numbers.
- Back behaviour: root screens call `goBack()` only when `canGoBack()`; tab roots and cold-start deep links land on a valid parent.
- Desktop sidebars became a `WorkspaceHeader` + `SectionSwitcher` sheet; the web's nested dashboard routes map to stack pushes, not a second tab bar.

---

## 5. Screens redesigned / built

**Customer (38):** Home, Categories, Search, ProductList, Product, Cart, Checkout, Orders, OrderDetail, TrackOrder, Wallet, Wishlist, Notifications, Messages, Chat, SupportTickets, Account, ProfileEdit, Security, Settings, Subscriptions, Library, Bookings, Events, EventDetail, Auctions, AuctionDetail, Live, LivePlayer, Food, FoodVendor, GiftCards, GiftCardDetail, Blog, BlogPost, Help, HelpArticle, FAQ, Info, Affiliate, RecentlyViewed, Recommendations, StoreList, VendorStore, Location, AccessDenied.

**Auth (7 routes):** Customer, Vendor, Delivery and Admin sign-in (one shared `SignInScreen` with separate copy, gating and deep links), Register, Forgot password, Reset password.

**Vendor (10):** Home dashboard, Products, Product form (typed schema + media upload), Orders/fulfilment, Analytics, Settlements, Coupons/flash sales, Store settings/live, Onboarding, Kitchen queue.

**Delivery (2):** Jobs board by status, Job detail with status flow and camera proof-of-delivery.

**Admin (9):** Home/operations, Users + User detail (role change SUPER_ADMIN-only), Refunds, Support queue, Feature flags, Announcements, Reports (revenue/payout/tax/audit log), API/platform configuration (Super Admin typed edits; secret values never returned).

**Removed:** legacy `shop`, `menu`, `live`, `vendor/VendorModulesScreens`, `vendor/VendorScreen`, `vendor/VendorStoreScreen`, `messages/SupportScreen`, voice-dialer screens, `services/wmpc.service.ts` and its test — all superseded and unreachable.

---

## 6. Functional parity highlights

- **Catalogue**: categories tree, search with autocomplete/trending/history, image search, filters and sort, product detail with variants, reviews, wishlist, related rail, stock.
- **Cart**: one line per product+option, stock clamping, secure persistence, vendor grouping; the cart tab badge is live.
- **Checkout**: address book, delivery notes, coupon validation, gift-card payment, wallet with shortfall warning and top-up, gateway redirect with automatic verification on app resume, one order per vendor with idempotency keys.
- **Orders**: history, detail, status timeline, shipment tracking, refund request.
- **Wallet**: balance, ledger, top-up, withdrawal (frozen-wallet 423 surfaced), display-currency conversion.
- **Account**: profile edit, password, sessions/devices, 2FA status, addresses, preferences, subscriptions, digital library, bookings, affiliate links, gift cards, support tickets, notifications, messages.
- **Content**: blog, Help Center + CMS FAQ, legal/info pages, events + tickets, auctions + bidding, live streams + chat, food menus + kitchen requests.
- **Vendor**: dashboard analytics, product CRUD via `/product-types/:type/products`, image upload to `/products/media-upload`, status/delete, order fulfilment, commissions, settlements + bank accounts, coupons, flash sales, store settings, kitchen queue, onboarding.
- **Delivery**: job list by status, status transitions, camera proof-of-delivery upload.
- **Admin**: stats/operations, users, roles, refunds, support queue, feature flags, announcements, reports, audit log.

Every mutation calls the shared backend; there is no mobile-only ledger, order store, price or product list. Financial operations are server-verified and idempotent (checkout keys, `POST /payments/verify`, wallet ledger).

---

## 7. Backend/API corrections (no backend changes required)

The mobile client had several calls that did not match the backend contract. All were fixed client-side; the backend was not modified.

| # | Call | Problem | Fix |
| --- | --- | --- | --- |
| 1 | `GET /payments/verify` | API requires `gateway` + `reference`; app sent only `reference` → 400 on every wallet top-up and gateway return | `verifyPayment(reference, gateway)`; call sites pass the chosen gateway |
| 2 | `POST /chat/conversations/:id/messages` | API expects `{ body }`; app sent `{ content }` → messages never sent | send `{ body, type:'TEXT' }`; map `body → content` on read |
| 3 | `POST /livestreams/:id/chat` | Route does not exist → live chat broken | resolve/join the stream conversation, then post to `/chat/conversations/:id/messages` |
| 4 | `GET /commissions/vendor` | 404 | `/commissions/vendor/summary` |
| 5 | `GET /admin/vendors` | 404 | `/users?roleName=VENDOR` mapped to the vendor list |
| 6 | `GET /storefront/vendors/:id` | 404 → empty vendor storefront | `/food/vendors/:id/profile` with catalogue fallback |
| 7 | `POST /chat/conversations/direct` & `/support` | API expects `{ userId }` / `{ title }`; app sent `{ vendorId }` / `{ subject }` | corrected payloads |
| 8 | `PATCH /users/profile` | Route only supports `PUT` | switched to PUT |
| 9 | Entry point | `expo-router/entry` with no `app/` routes | `main = index.js`; dead deps removed |
| 10 | Checkout notes | Delivery notes were collected but dropped | forwarded as part of the order notes |
| 11 | Vendor store setting | Value was double-wrapped | passes the raw value |
| 12 | Tests | pointed at deleted modules | rewritten for the current cart/format APIs |

Script check: 176 unique mobile endpoints vs 1,525 backend routes → **0 unmatched**.

---

## 8. Security, accessibility, performance

- Tokens, tenant, cart, location and preferences live in `expo-secure-store`; no secrets in source. The API base URL comes from Expo config, not hardcoded credentials.
- Session expiry is handled centrally (`setSessionExpiredHandler`) and clears auth state; refresh is single-flight.
- Role checks are layered: tab visibility → navigator guard → screen-level `useAuthGuard` → backend permission middleware. Role mutation UI is only rendered for SUPER_ADMIN, matching `PUT /users/:id/role`.
- Admin/role-specific data is never fetched for unauthorised users; failed calls surface as error states, not invented data.
- Accessibility: 44 pt touch targets, `accessibilityRole`/`accessibilityLabel` on icon-only buttons, safe-area padding, keyboard-avoiding forms, screen-reader labels on cart/wishlist controls, colour contrast on tokens.
- Performance: FlatList/`usePagedList` pagination, image sizing via `productImage`, skeleton loaders, refresh controls, abort-safe `useAsync`, no blocking work on the JS thread; Hermes bytecode bundle 4.34 MB (Android) / 4.33 MB (iOS).

---

## 9. Test results

| Check | Command | Result |
| --- | --- | --- |
| Typecheck | `npx tsc --noEmit` (strict) | **0 errors** (app + tests) |
| Lint | `npm run lint` (src, App, tests) | **0 errors, 0 warnings** |
| Unit tests | `npx jest` | **5 suites / 79 tests passed** |
| App shell render | `__tests__/app.smoke.test.tsx` | mounts the real App (Provider → SafeArea → Navigation → tabs → Home) and asserts the five customer tabs and the offline/retry state |
| Screen render matrix | `__tests__/screens.render.test.tsx` | **61 screens render without crashing** under a navigator (customer, vendor, delivery, admin, auth) |
| Android bundle | `npx expo export --platform android` | succeeded, Hermes bundle **4.36 MB** |
| iOS bundle | `npx expo export --platform ios` | succeeded, Hermes bundle **4.35 MB** |
| API contract | script: mobile endpoints vs backend routes | **176/176 matched** |
| Route registration | script: params vs `RootNavigator` | **83/83 declared routes registered**, 0 unknown `navigate()` targets |

The render tests exercise mounting, navigation wiring and failure states; they are **not** visual or interaction tests. Interactions (typing, checkout submission, camera, payments) are not covered by automated tests.

Not executed (no device/host capability in this environment): emulator/simulator runs, Detox/Maestro E2E, real payment gateway round-trip, push notifications, camera proof capture, tablet layout capture, store signing/build (`eas build`).

---

## 10. Known gaps

| Gap | Why | Where it shows |
| --- | --- | --- |
| No device screenshots | no emulator/device in sandbox | `docs/mobile/previews/index.html` is a **design mockup**, not a capture |
| Course player `/courses/[id]` | web-only video course experience | Library downloads only |
| Forums / communities | web community platform | not in app |
| Voice concierge, flights, service marketplace | web-only channels | not in app |
| Telegram/WhatsApp checkout | channel-specific flows | not in app |
| External gift-card network | partner flow | app lists internal gift cards only |
| Bulk CSV upload, store builder, vendor auctions/affiliate consoles | desktop consoles | vendor app covers core operations |
| Advanced admin consoles (CMS, BI, SEO, SMM, page builder, deep settings) | desktop consoles | mobile admin covers operations/refunds/support/flags/announcements/reports/API configuration |
| Shared wishlist viewer `/wishlist/shared/[token]` | web share page | wishlist is personal on mobile |
| Referral attribution `/r/[code]` | code is stored by web | opens register without attribution |
| Voice search | needs `AI_STT_API_URL/KEY`; Web Speech unavailable in RN | search falls back to text/image |
| Custom store domains `/s/[store]` | domain routing is web | opens browser |

---

## 11. Build and release status

- **JS bundles**: production exports succeed for Android and iOS (Hermes).
- **Native binaries**: not produced here (no Android SDK/Xcode, no signing credentials). `app.json` is release-configured: version 2.0.0, iOS `com.windels.wmpc` with universal links and camera/photo/mic/location usage strings, Android `com.windels.wmpc` with intent filters for `wmpc.windels.com` and the `wmpc` scheme.
- **Next step to ship**: `eas build --platform all --profile production` with store credentials, then a QA pass on small phone (≤5.4"), large phone (≥6.7") and tablet (iOS `supportsTablet: true`) for the journeys in section 6.
- **Web impact**: none — no frontend or backend files were changed; the mobile app consumes the existing API.

---

## 12. Reproducing the checks

```bash
cd mobile
npm ci
npx tsc --noEmit
npm run lint
npx jest
npx expo export --platform android --output-dir /tmp/wmpc-android
npx expo export --platform ios --output-dir /tmp/wmpc-ios
```

Route-by-route evidence lives in [`parity-audit.md`](./parity-audit.md); static design previews in [`previews/index.html`](./previews/index.html).
