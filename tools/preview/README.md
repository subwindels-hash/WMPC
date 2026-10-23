# WMPC mobile design preview

A **local-only** harness for clicking through the Expo app in a browser when the
real backend (Postgres + Prisma) is not running. Nothing in this folder is
bundled into the mobile app: the app always talks to the WMPC API configured in
`mobile/src/constants/config.ts`.

## What it does

- Serves a same-origin API under `/api/v1/*` from `fixtures.mjs`, with the same
  `{ success, data, meta }` envelopes as the real backend and mutable state so
  writes (cart orders, refunds, flag toggles) persist for the session.
- Mirrors production auth: endpoints that return per-person data (profile,
  orders, wallet, admin, vendor, delivery) answer **401** until you sign in, so
  the app's own role gates are what you see.
- Proxies every other request to the Expo web bundler on port 8081 and injects
  a dismissible “Design preview · sample data” badge into the HTML.
- Serves placeholder product images from `public/` under `/preview-assets/`.

## Run it

```bash
# 1. Expo web bundler (relative API base so the preview proxy can serve it)
cd mobile
npm ci
EXPO_OFFLINE=1 BROWSER=none CI=1 EXPO_PUBLIC_API_URL=/api/v1 \
  npx expo start --web --port 8081 --host lan

# 2. The preview proxy, in another terminal
cd ..
node tools/preview/server.mjs        # http://0.0.0.0:8080
```

Open port **8080**. Ports can be overridden with `PREVIEW_PORT` and `METRO_PORT`.

`CI=1` disables Metro's file watcher, so restart the bundler after code edits.

## Sign-in

The fixture server offers a single sample **customer** persona
(`customer@wmpc.demo`) and has **no** vendor, delivery, admin or super-admin
sign-in: it never issues a staff-role session, and any other email is rejected
with `401 INVALID_CREDENTIALS`. Sign-ups made through the harness are always
sample customer sessions. To review staff portals, run the real backend and
sign in with real accounts (the first Super Admin is created through the
one-time bootstrap flow on `/super-admin/login`).

## When a screen shows an error

The server logs every request it cannot answer:

```
[preview] no fixture for GET /some/endpoint
```

Add a matching `route(...)` handler to `server.mjs` and restart the process.
The real contract lives in `backend/src/routes` and
`mobile/src/services/*.service.ts`; keep fixture shapes identical to it.
