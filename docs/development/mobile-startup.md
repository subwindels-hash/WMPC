# Mobile app startup — causes, fix and verification

_Last verified: 2026-10-22 · commit `7b0e942`_

This note records why the Expo/React Native client stopped starting, what was
changed, and how to verify the fix. It is the companion to
[mobile/parity-audit.md](../mobile/parity-audit.md) (feature parity) and
`backend/docs/realtime-sync-operations.md` (live sync, maintained on `main`).

## Symptom

`npm start` / `expo start` never reached a usable dev server, and a production
bundle could not be produced at all.

## Root causes

### 1. Committed code imported modules that were never committed

`mobile/src/navigation/RootNavigator.tsx` registered two screens:

```ts
import { ServiceCategoryScreen } from "../screens/services/ServiceCategoryScreen";
import { PostServiceScreen } from "../screens/services/PostServiceScreen";
```

Those two files (plus `src/constants/serviceCategories.ts` and
`src/services/serviceListing.service.ts`, which they import) only existed in the
working tree. They had never been `git add`ed, so **the branch as committed did
not build**:

```text
Error: Unable to resolve module ../screens/services/ServiceCategoryScreen
       from /…/mobile/src/navigation/RootNavigator.tsx
```

Metro is the first thing `expo start` runs, so the dev server died before it
could serve anything; `expo export` failed the same way. The app worked only on a
machine that still had the untracked files on disk — which is exactly why the
failure looked like "it can't start" rather than a code error.

**Fix:** the missing screens, the service-listing client, the service-category
constants and the branding work they depend on are now committed, together with
their tests.

### 2. `expo start` aborted when `api.expo.dev` was unreachable

`expo start` performs an optional dependency/metadata check against
`https://api.expo.dev` before Metro boots. In an air-gapped CI runner, a
sandboxed preview or behind a restricted proxy that request fails and the CLI
exits:

```text
FetchError: request to https://api.expo.dev/v2/sdks/51.0.0/native-modules failed
```

**Fix:** `npm start`, `npm run android|ios|web` now go through
`mobile/scripts/start-expo.cjs`. It probes `api.expo.dev` once (2 s timeout):

- reachable → starts Expo normally;
- unreachable → starts Expo with `EXPO_OFFLINE=1` (Metro, bundling, Fast
  Refresh and the dev server all keep working; only remote metadata is skipped).

An explicit `EXPO_OFFLINE` / `EXPO_NO_PROBE` in the environment still wins, so
nothing is taken away from developers who want the normal path.

### 3. Realtime socket outlived the app tree

`useRealtimeSync()` deliberately kept the Socket.IO connection alive across
navigations, but it never closed it when `<RealtimeBridge />` unmounted (sign-out
or app teardown). The socket retried forever and the RTK middleware's throttled
refreshers fired after the tree was gone, which in tests produced a hard crash
(`useWindowDimensions is not a function` / `Element type is invalid … SafeAreaProviderCompat`)
and a Jest process that never exited.

**Fix:** the hook cleanup calls `realtimeClient.stop()` and dispatches
`realtimeReset()`, which closes the socket, clears the catch-up timers and drops
pending throttled refreshes. Sign-in/sign-out still re-scopes and reconnects.

### 4. Stale app-shell smoke assertion

`__tests__/app.smoke.test.tsx` asserted that a backend outage shows an
"offline/Try again" screen. Every home section has resolved its own request with
an honest empty state for a long time, so the shell correctly stays up and the
assertion was stale — and because it threw before `unmount()`, the hero
autoplay interval kept rendering into a torn-down module registry, which is what
turned one failing assertion into a crashed suite.

**Fix:** the test now asserts the shell renders its empty states, and unmounts in
a `finally` block.

## Regression guards

| Guard | Command | What it catches |
| --- | --- | --- |
| Project integrity | `npm run verify:imports` (in `mobile/`) | A relative import that resolves to nothing, **or only to a file git does not track** — the exact bug above. |
| Metro bundle smoke | `npx expo export --platform android` | Anything that breaks the real app graph (entry, navigator, screens) even when Jest's resolver still copes. |
| Shell render | `npx jest __tests__/app.smoke.test.tsx` | Mounts the whole tree (Provider → SafeArea → Navigation → tabs → Home). |

The first two are wired into the `mobile-gates` job in `.github/workflows/ci.yml`,
so a Mobile PR can no longer go green with an unbundlable app.

## Verification (this round)

| Check | Result |
| --- | --- |
| `node mobile/scripts/check-imports.cjs` on `afafced` (clean checkout) | ❌ 2 missing modules (`ServiceCategoryScreen`, `PostServiceScreen`) |
| `expo export --platform android` on `afafced` (clean checkout) | ❌ exit 1, `Unable to resolve module ../screens/services/ServiceCategoryScreen` |
| `npm run verify:imports` on `7b0e942` | ✅ 109 source files resolve cleanly |
| `npx expo export --platform android` on `7b0e942` (clean checkout) | ✅ exit 0, `index-5e380c52….hbc` 4,740,384 B |
| `npm start -- --port 8082` (no env vars, network blocked) | ✅ auto-detected offline, `Waiting on http://localhost:8082` |
| `GET /index.bundle?platform=android&dev=true&minify=false` | ✅ 200, 12,245,129 B dev bundle |
| `GET /` (Expo dev server) | ✅ 200, web HTML (`react-native-web`, title `WMPC`) |
| `GET /index.bundle?platform=web` | ✅ 200, 8,303,843 B (`Web Bundled 19415ms index.js (1135 modules)`) |
| Metro log during the run | ✅ `Android Bundled 1913ms index.js (1433 modules)` — no warnings or resolution errors |
| `npx jest --ci` (mobile) | ✅ 13 suites, 137/137 tests, clean exit (no forced exit, no open handles) |
| `npm run typecheck` / `npm run lint` (mobile) | ✅ clean / 0 errors |

## Running the app

```bash
cd mobile
npm ci                      # postinstall removes a duplicate nested react-native
npm start                   # works online and offline (auto EXPO_OFFLINE=1)
npm start -- --port 8082    # any Expo flag still works
npm run android             # or: ios, web
npm run verify:imports      # before pushing: are all imports committed?
npm test -- --ci            # 137 tests incl. the full app-shell render
npx expo export --platform android --output-dir /tmp/expo-export   # production bundle
```

If you deliberately want Expo's online metadata path, `EXPO_NO_PROBE=1 npm start`
probes nothing and passes your environment straight through.

## Known limitations

- Push notifications still require a physical device / EAS credentials; the dev
  server in this environment uses Expo Go only.
- `api.expo.dev` being unreachable only disables remote SDK metadata, deprecation
  notices and `expo-doctor`-style checks — bundling and the dev server are
  unaffected.
- The sandbox has no headless browser, so the runtime render proof for this round
  is the Jest app-shell mount (`app.smoke.test.tsx`) plus the Metro bundle, not a
  device screenshot.
