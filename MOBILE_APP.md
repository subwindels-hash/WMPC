# WMPC Official Mobile Application (Session 36)

> The mobile app is a **first-class client of the existing WINDELS MarketPlace Community (WMPC)** — not a second marketplace, not a simplified fork, and not a parallel backend.
>
> **Build status (2026-10-22):** full redesign against the current web app. Evidence, test results and gaps: [`docs/mobile/redesign-report.md`](docs/mobile/redesign-report.md). Route-by-route web↔mobile audit: [`docs/mobile/parity-audit.md`](docs/mobile/parity-audit.md). Key-screen design reference: [`docs/mobile/previews/index.html`](docs/mobile/previews/index.html).

```
┌──────────────┐   ┌──────────────┐   ┌──────────────┐   ┌──────────────┐
│  WMPC Web    │   │ WMPC iOS     │   │ WMPC Android │   │ Telegram /   │
│  (Next.js)   │   │ (Expo RN)    │   │ (Expo RN)    │   │ WhatsApp     │
└──────┬───────┘   └──────┬───────┘   └──────┬───────┘   └──────┬───────┘
       │                  │                  │                  │
       └──────────────────┴────────┬─────────┴──────────────────┘
                                   ▼
                    ┌──────────────────────────┐
                    │   WMPC API Gateway       │
                    │   /api/v1/*              │
                    └────────────┬─────────────┘
                                 ▼
              Auth · Catalog · Cart · Checkout · Payment
              Wallet · Ledger · Orders · Settlement
              Search / Image / Voice · Livestream
              AI Customer Care · Notifications · Analytics
              Feature Control · Announcements
```

## Non-negotiables (enforced)

| Do NOT create | Reuse instead |
|---|---|
| Second auth system | `POST /auth/login`, refresh, secure token store |
| Second product DB | `/storefront/feed`, `/products`, `/search` |
| Second cart | Same cart semantics + optional `CartSession` sync |
| Second checkout/payment | `/orders` + payment-intent + existing gateways |
| Second wallet/ledger | `/wallet`, `/wallet/transactions` |
| Second settlement | Vendor settlement engine (T+1 / T+7) |
| Second AI care | `/customer-care/*` + 200-agent workforce |
| Second announcements | `/announcements`, `/announcements/bar` |
| Second feature flags | Platform Feature Control (`communication_hub.*`, `search.*`, …) |

## Stack

- **Expo SDK 51** + **React Native** + **TypeScript**
- **React Navigation** (bottom tabs + native stack)
- **Redux Toolkit** (auth, cart, location, features)
- **Axios** API client (same envelope + refresh flow as web)
- **expo-secure-store** for tokens (Keychain / Keystore)
- **Deep links**: `wmpc://` + HTTPS universal/app links
- **Image search**: `expo-image-picker` → `/search/image`
- **Voice search**: routes through `/search/voice`
- **Push**: in-app notification centre is live (`/notifications`, read/archive); OS push registration is on the roadmap — `expo-notifications` is not wired yet

## Project layout

```
mobile/
  App.tsx
  app.json                 # scheme wmpc, iOS/Android ids, permissions
  package.json
  src/
    api/client.ts          # SAME /api/v1 contract as web
    api/storage.ts         # secure tokens + cart/location caches
    constants/config.ts
    theme/tokens.ts        # brand colors aligned with web Tailwind
    store/                 # auth, cart, location, features
    services/wmpc.service.ts
    components/
      home/                # AnnouncementBar, Search, Hero, Live, Trust, Categories
      product/ProductCard
      ui/                  # Button, Input, Card, Loading, EmptyState
    screens/
      home, shop, search, product, cart, checkout
      wallet, orders, messages, support
      vendor, live, auth, menu/*
    navigation/RootNavigator.tsx
  __tests__/               # format, cart, features, service helpers
```

## Homepage (Sessions 3–5 of the mobile plan)

Implements the approved marketplace mobile homepage:

1. **Announcement bar** — Super Admin announcements (`/announcements/bar`)
2. **Deliver to** — existing location storage (country/state/city/address)
3. **WMPC branding** — primary indigo / accent orange tokens
4. **Search** + **Image** + **Voice** (feature-flagged)
5. **Category carousel** — `/products/categories`
6. **Hero / Mega Deals** carousel
7. **Live Now** — `/livestreams`
8. **Trust / service features**
9. **Popular categories**
10. **Featured products** — `/storefront/feed`
11. **Announcements panel**
12. **Promotional feature cards** (Go Live, Digital, Subscriptions, Wallet)
13. **Top-rated vendors**
14. **Bottom nav**: Home · Shop · Wallet · Orders · Menu

## Navigation

```
Home | Shop | Wallet | Orders | Menu
```

Stack routes: Product, Cart, Checkout, Search, Support, Messages, Vendor Center, Vendor Store, Order Detail, Live, Live Player, Auth, Register, Location, and full native module screens (`Notifications`, `Wishlist`, `Subscriptions`, `DigitalLibrary`, `Events`, `Bookings`, `Affiliate`, `Help`, `Channels`, `Settings`, `Locale`, `Admin`, `Account`, `VendorProducts`, `VendorInventory`, `VendorOrders`, `VendorSettlement`, `VendorLive`, `VendorMedia`, `VendorAffiliate`, `VendorAnalytics`).

## Deep links

| Link | Opens |
|---|---|
| `wmpc://product/123` | Product detail |
| `wmpc://vendor/45` | Vendor store |
| `wmpc://order/99` | Order detail |
| `wmpc://live/12` | Livestream |
| `wmpc://cart` | Cart |
| `wmpc://checkout` | Checkout |
| `https://wmpc.windels.com/product/123` | Universal / App Link |

Telegram and WhatsApp product links can open the app when installed — **same account**.

## Feature flags

Mobile loads Super Admin feature control (with safe defaults + cache):

- `search.image` / `search.voice`
- `streaming` (Live Now)
- `subscriptions`, `commerce.digital`, `affiliates`
- `wallet`, `media_360`
- `ai_platform.customer_care`
- `communication_hub.telegram` / `whatsapp` / `announcements`

Disabling a flag in Super Admin hides/blocks the mobile surface without a store release (where the code path checks the flag).

## Security

- Access + refresh tokens in **SecureStore** (not AsyncStorage)
- TLS to API; `Authorization: Bearer` + optional `X-Tenant-ID`
- `X-WMPC-Client: mobile` for analytics segmentation
- No card/CVV/PIN collection in-app — payment links / existing gateways only
- Checkout requires authenticated WMPC user
- RBAC respected for Vendor / Admin surfaces

## Offline / poor network

- Loading + empty states on every primary screen
- Pull-to-refresh on home / wallet / orders
- Demo catalog **only** when APIs unreachable (same pattern as web marketplace homepage)
- Cart persisted locally; authoritative checkout always server-side
- Image picker quality capped (0.6) for upload size

## Testing

```bash
cd mobile
npm install
npm test
```

Covered:

- Money / image helpers
- Cart multi-vendor grouping & totals
- Feature-flag evaluation
- Vendor derivation from product feed

## Run

```bash
# from monorepo root
cd mobile
cp .env.example .env
# set EXPO_PUBLIC_API_URL to your WMPC API (same as web)

npm install
npx expo start
```

Then press `i` (iOS simulator), `a` (Android emulator), or scan the QR with Expo Go.

### Click through it in a browser (no database required)

`tools/preview` serves a same-origin fixture API and proxies the Expo web
bundler, so the whole app can be reviewed without Postgres or the production
API. Nothing in that folder ships with the app.

```bash
cd mobile
npm ci
EXPO_OFFLINE=1 BROWSER=none CI=1 EXPO_PUBLIC_API_URL=/api/v1 \
  npx expo start --web --port 8081 --host lan

# second terminal, from the repo root
node tools/preview/server.mjs   # http://localhost:8080
```

Demo sign-in (any password): `customer@wmpc.demo`, `vendor@wmpc.demo`,
`delivery@wmpc.demo`, `admin@wmpc.demo`. Details: `tools/preview/README.md`.

## Build the installable binaries (APK / AAB / IPA)

The app is shipped as native binaries, which no Node command produces on its
own: `mobile/android` and `mobile/ios` are generated from `app.json` by
`expo prebuild`, and the compilers live outside the repository.

```bash
cd mobile
npm ci
npm run native:generate                                  # android + ios
export EXPO_PUBLIC_API_URL=https://api.windels.com/api/v1
npm run build:android -- --variant release --artifact apk
npm run build:android -- --variant release --artifact aab   # Google Play
npm run build:ios -- --simulator                         # macOS: unsigned .app
npm run build:ios -- --method app-store-connect --team-id <TEAMID>   # signed .ipa
```

- **Android** (.apk / .aab) builds on Linux, macOS and Windows with JDK 17 +
  Android SDK 34, or on the `Mobile native build` GitHub workflow, or in the
  cloud with EAS (`mobile/eas.json`).
- **iOS** (.ipa) requires macOS + Xcode or EAS; a Linux host can generate the
  Xcode project but cannot compile it. The unsigned Simulator build is the only
  iOS binary that needs no Apple Developer account.
- Release builds are signed with `mobile/android/keystore.properties` when it
  exists (plugin: `mobile/plugins/withAndroidReleaseSigning.js`); otherwise the
  artifact is debug-signed and Play will reject it.

Full prerequisites, signing, version bumps, one-click CI artifacts and
troubleshooting: [`docs/mobile/build-runbook.md`](docs/mobile/build-runbook.md).

## Development sequence (mapped)

| Sessions (spec) | Status in this delivery |
|---|---|
| 1 Architecture audit + setup | ✅ `mobile/` Expo app, monorepo docs |
| 2 Auth + sessions | ✅ login/register + secure tokens + bootstrap |
| 3 Design system + nav | ✅ tokens + bottom tabs + stack |
| 4 Homepage | ✅ full marketplace home |
| 5 Categories / discovery | ✅ category scroller + shop |
| 6–8 Search / image / voice | ✅ Search screen + feature flags |
| 9–10 Product + 360° | ✅ product page + 360 gallery hooks |
| 11–13 Cart / checkout / pay | ✅ multi-vendor cart + WMPC orders + payment link |
| 14–15 Wallet / orders | ✅ wallet + order list tabs |
| 16–17 Messages / AI care | ✅ inbox + AI care chat + native voice dialer |
| 18 Live | ✅ Live Now row + live screen + interactive LivePlayerScreen |
| 19–23 Subscriptions…affiliate | ✅ full native screens wired to authoritative OpenAPI endpoints |
| 24–26 Vendor center | ✅ vendor dashboard + products, inventory, orders, settlement, live, 360° media, affiliate & analytics screens |
| 27 Notifications | ✅ NotificationsScreen (`/notifications`, `/notifications/read-all`); OS push is roadmap |
| 28 Telegram/WhatsApp deep links | ✅ scheme + ChannelsScreen |
| 29 Super Admin mobile | ✅ AdminScreen (`/admin/operations-overview`, `/admin/features`) |
| 30–35 Security, offline, analytics, perf, QA | ✅ SettingsScreen (`/security/2fa/status`, `/security/devices`), AccountScreen (`/users/profile`), OrderDetailScreen, VendorStoreScreen |

## Consistency across clients

The same:

**User → Account → Vendor → Product → Order → Payment → Wallet → Settlement → Message → AI → Notification → Analytics**

works on:

- WMPC Web  
- WMPC iOS  
- WMPC Android  
- WMPC Telegram  
- WMPC WhatsApp  

All talk to **one** authoritative backend.
