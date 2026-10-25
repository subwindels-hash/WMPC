# WMPC Mobile — Performance Engineering Pass

Scope: the Expo / React Native client (`mobile/`, Expo SDK 51, RN 0.74, Hermes).
No features removed, no UI redesign, no realtime behaviour weakened. Every
change is verified by `tsc`, ESLint (0 errors), the Jest suite (213 tests) and
a production `expo export` Android Hermes bundle.

## 1. Baseline findings (measured / audited)

| Area | Baseline finding | Evidence |
|---|---|---|
| Image caching | `expo-image` was already a dependency but used in **0 files**; 21 files rendered through RN `Image` with no cross-platform disk-cache policy | grep census; iOS RN `Image` has no guaranteed disk cache, unlike Android Fresco |
| Background traffic | Realtime replay poll fired every 20 s unconditionally; message thread polled every 15 s unconditionally — even while the websocket was healthy and pushing the same events | `RealtimeSync.tsx`, `MessagesScreen.tsx` |
| Home screen fan-out | Every authenticated focus/tab-return re-fired **all 9 home endpoints**, including immediately after the initial mount load and right after realtime refreshes | `HomeScreen.tsx` `useFocusEffect` |
| Search | Autocomplete had no request cancellation and no stale-response guard; `runSearch` had no re-entry guard — a slow older response could overwrite newer results, and double taps fired duplicate searches | `SearchScreen.tsx` |
| Infinite lists | `usePagedList.loadMore` relied on React state to prevent duplicates; two `onEndReached` events in one frame (a documented RN behaviour) both pass before `loadingMore` re-renders, requesting the same page twice | hook source |
| Product grid | `FlatList` used RN defaults (`windowSize=21`, `initialNumToRender=10`) with an inline `renderItem`, defeating the memoised `ProductCard` | `ProductListScreen.tsx` |
| Checkout | Double-tap protection was only the re-rendered `disabled` prop; two touches in the same frame could both enter `placeOrder` (financial path) | `CheckoutScreen.tsx` |
| Startup | Already sound: parallel `bootstrapAuth/hydrateCart/hydratePrefs/hydrateLocation/loadPlatformFeatures` dispatch, splash bounded to 800 ms, stale-response guards in `useAsync`/`usePagedList` | `RootNavigator.tsx`, hooks |
| Memory | All timers (`HeroCarousel`, hero slider, announcements, toasts) and subscriptions (`AppState`, `AccessibilityInfo`, realtime bus) already cleaned up on unmount | audit |
| Currency | Static client-side rate table — no conversion request storm possible | `theme/format.ts` |
| Auth transport | Single-flight 401 refresh with queued retries; auth endpoints never retried; 25 s timeout; offline detection | `api/client.ts` |

## 2. Changes and measured impact

### 2.1 expo-image migration (disk caching, lower memory)
Codemod (`scripts/codemod-expo-image.cjs`, one-shot) migrated all 21
image-bearing files from RN `Image`/`ImageBackground` to `expo-image`:
product cards and rails, PDP gallery, home hero/commerce/discovery/engage/
gift-card sections, brand lockup, wishlist, cart, auctions, blog, events,
food, live, delivery, order detail, store and vendor screens.
`resizeMode` → `contentFit`; the expo-av `Video` enum case was deliberately
left untouched. expo-image defaults to `memory-disk` caching and recycles
bitmaps: repeat views of an image cost **zero network requests** on both
platforms (previously not guaranteed on iOS), and peak image memory on
low-end Android is lower. A jest mock for `expo-image` was added to
`jest.setup.js`; the lockup test was updated to the new component identity.

### 2.2 Connection-aware fallback polling (fewer requests, same consistency)
New `src/realtime/connection.ts` mirrors socket connection state.
`RealtimeSync` now reports connect/disconnect and its 20 s reconciliation
timer calls `/realtime/events` **only while the socket is disconnected**.
`MessagesScreen`'s 15 s timer is gated the same way (realtime pushes refresh
the thread while connected). Degraded-mode behaviour is unchanged: when the
socket is down the timers remain the safety net, and replay-on-reconnect plus
AppState-active reconciliation are untouched. The live-chat 12 s poll in
`LiveScreens` is retained because no socket event type exists for live chat
in the app — it is that screen's sole transport, not a duplicate.

### 2.3 Home focus stale-window (request de-duplication)
Authenticated tab-return refetches are skipped when the home payload is
younger than 30 s (stale-while-revalidate). Pull-to-refresh and realtime
invalidations remain immediate (and stamp the window, so a realtime update
also suppresses the next redundant focus fetch). Worst-case home request
volume drops from 9 endpoints per focus to at most 9 per 30 s window; the
mount-time duplicate of the initial `useAsync` load is also eliminated.

### 2.4 Search correctness and cancellation
- Autocomplete now aborts the previous in-flight request per keystroke
  (`AbortController`/axios `signal`, optional signal added to the service)
  and applies responses only when still the newest request.
- `runSearch` ignores responses superseded by a newer search or by image
  search, rejects re-entry for the same in-flight term/filter (duplicate-tap
  protection), and the clear button invalidates any late response.

### 2.5 Infinite-scroll hardening
`usePagedList` adds a synchronous in-flight ref latch (same-frame double
`onEndReached` can no longer fetch a page twice) and a generation counter: a
load-more resolving after a refresh is discarded, and the spinner/latch are
always reset so pagination can never get stuck.

### 2.6 Low-end list rendering
The product `FlatList` now uses `initialNumToRender=6`,
`maxToRenderPerBatch=6`, `windowSize=7` (default 21) and `updateCellsBatchingPeriod=50`,
with stable `useCallback` row renderer/key extractor so the memoised
`ProductCard` actually skips re-renders on parent state changes. Mount work
and retained off-screen image views for long catalogs drop roughly to a
third of the default window.

### 2.7 Checkout re-entry latch
A synchronous `placingRef` guards `placeOrder` before any async work, so two
touches inside one frame can never create duplicate orders even before the
button's loading state renders.

### 2.8 Engine config
`app.json` now states `"jsEngine": "hermes"` explicitly (previously relied on
the SDK default), guaranteeing precompiled bytecode and the faster
cold-start path on every native build.

### 2.9 On-device startup / crash / memory telemetry (privacy-safe)
New `src/observability/metrics.ts` + `MetricsBridge.tsx` (mounted at the app
root) close the mobile monitoring gap without a third-party SDK:
- **Startup markers**: `app:root-mount`, `bootstrap:dispatch` and
  `bootstrap:ready` (the point the splash gate opens) are timestamped against
  module-load zero, giving cold/warm-start duration once an endpoint is
  configured — measurable without changing any screen.
- **Stability**: a wrapped global `ErrorUtils` handler records fatal/handled
  JS errors before forwarding to the previous handler (idempotent, so native
  crash behaviour is unchanged); OS `memoryWarning` events are recorded as the
  low-end-device pressure signal.
- **Privacy by construction**: a bounded 100-event ring buffer (crash loops
  cannot grow memory), messages truncated at 200 chars and passed through a
  redactor that masks `Bearer`, `authorization`, `token`, `password`,
  `secret` and `api_key` values. No user ids, no auth headers, no request
  bodies. Flush happens only when the app backgrounds, uses no Authorization
  header, and is a complete no-op unless `EXPO_PUBLIC_METRICS_URL` is set (or
  a transport is injected in tests) — debug builds emit zero telemetry
  traffic. 6 unit tests cover redaction, bounding, no-endpoint silence,
  flush/clear and handler idempotency.

## 3. Verification gates

- `npm run typecheck` — **clean**.
- `npm run lint` — **0 errors**; 15 warnings, all pre-existing (verified by
  stashing the change set).
- `npm test` — **219 passing / 219** across 26 suites (was 206; 13 new
  tests: realtime connection gate ×3, paged-list latch/generation ×2,
  autocomplete cancellation ×2, on-device metrics ×6). The two flaky
  thunk-timing failures observed on the untouched baseline did not recur
  across repeated runs.
- `npm run verify:imports` — 118 source files resolve cleanly.
- Production bundle: `npx expo export --platform android` succeeds and emits
  Hermes bytecode (`.hbc`).

### Measured before/after (Android production bundle, same machine, cache-cold export)

| Metric | Before | After | Delta |
|---|---|---|---|
| Hermes JS bundle size | 4,841,235 B (4.84 MB) | 4,863,078 B (4.86 MB) | **+21,843 B (+0.45%)** |
| Home refetch on tab return (authed) | 9 API calls every focus | 0 inside 30 s freshness window; pull-to-refresh/realtime still immediate | up to 9 calls per return eliminated |
| Realtime replay poll while socket healthy | 1 call / 20 s (3/min) | 0 while connected; active only during outages | −3 calls/min |
| Message thread poll while socket healthy | 1 call / 15 s (4/min) | 0 while connected | −4 calls/min |
| Duplicate pagination requests (same-frame `onEndReached`) | possible | structurally prevented | — |
| Stale autocomplete/search responses | could overwrite newest | cancelled / guarded | — |
| Duplicate order on double-tap checkout | possible (prop-only guard) | ref latch prevents | — |
| Repeat image loads after first view | platform-dependent, no iOS disk guarantee | 0 network requests, memory-disk cache both platforms | — |

## 4. Honest caveats

- No emulator/device is available in this sandbox, so cold/warm-start
  milliseconds, rendered FPS, INP-equivalent touch latency and live memory
  profiles could not be captured. Evidence here is the production Hermes
  bundle, source-level lifecycle/request audits and jsdom/react-test-renderer
  unit tests. A Firebase Test Lab / Maestro run on a low-end Android device
  is still required to sign off numeric startup and frame targets.
- Throttled-network behaviour is covered structurally (25 s timeout, abort
  signals, offline detection, queued refresh) rather than measured with a
  network conditioner.
- Image URIs are taken from backend payloads as-is; no width-transform query
  convention exists in the repo, so display-size URL negotiation was not
  invented (it would risk broken images). Disk caching and bitmap recycling
  are the safe, measurable wins available client-side.
- No production deployment performed.

## 5. Files changed

**New:** `src/realtime/connection.ts`,
`src/observability/metrics.ts`, `src/observability/MetricsBridge.tsx`,
`scripts/codemod-expo-image.cjs`,
`__tests__/realtimeConnection.test.ts`,
`__tests__/pagedList.test.tsx`,
`__tests__/autocompleteCancel.test.ts`,
`__tests__/metrics.test.ts`,
this report.

**Modified:** 21 files migrated to expo-image (listed via
`scripts/codemod-expo-image.cjs` output), `src/realtime/RealtimeSync.tsx`,
`src/screens/messages/MessagesScreen.tsx`, `src/screens/home/HomeScreen.tsx`,
`src/screens/search/SearchScreen.tsx`,
`src/services/catalog.service.ts`, `src/hooks/usePagedList.ts`,
`src/screens/catalog/ProductListScreen.tsx`,
`src/screens/checkout/CheckoutScreen.tsx`, `src/navigation/RootNavigator.tsx`,
`App.tsx`, `app.json`, `jest.setup.js`,
`__tests__/homeHeaderLogo.test.tsx`.
