# Production Preview Mode (fast path)

The default `npm run dev` runs Next.js in **development** mode. That mode
compiles each route the first time it is requested, which on a 350-route,
620-client-component app means the first visit to a page costs **2–21 seconds**
and the dev server needs ~430 MB of live webpack state.

`next build` + `next start` removes that entirely. Measured on this repo:

| Route | Dev (first hit) | Dev (warm) | Production | Speed-up |
|---|---|---|---|---|
| `/verify-email` | 21.5 s | 1.4 s | 0.027 s | ~800× first hit |
| `/` | 10.0 s | 0.57 s | 0.045 s | ~220× first hit |
| `/login` | 7.1 s | 0.18 s | 0.019 s | ~370× first hit |
| `/services` | 2.6 s | 0.03 s | 0.028 s | ~90× first hit |
| Server ready | 8.2 s | — | 0.21 s | 39× |

10 concurrent homepage requests complete in ~0.45 s in production mode.

## Use it

```bash
cd frontend
npm run build              # ~8 min cold on 2 vCPU / 4 GB here; snapshot/CI run faster
npm run preview            # builds if needed, then serves standalone on :3000
```

`npm run preview` is `node scripts/preview-prod.mjs`, which:

1. builds when `.next/BUILD_ID` is missing or older than `src/`,
2. copies `public/` and `.next/static` into the generated `.next/standalone` directory (Next does not do
   this automatically for `output: 'standalone'`),
3. starts `node .next/standalone/server.js` bound to `0.0.0.0:3000`.

## Why standalone

`next.config.mjs` sets `output: 'standalone'`. Under that setting `next start`
prints a warning and is not the supported entrypoint; `node .next/standalone/server.js`
is. The script uses the supported path so the preview matches what
`infra/docker/frontend.Dockerfile` actually ships.

## Trade-offs, stated plainly

- **No Fast Refresh.** Edits require a rebuild. Use `npm run dev` while actively
  editing; use preview mode to demonstrate or measure the app.
- The build needs ~3 GB of node old-space. On a 4 GB box it is tight — close
  other processes, or raise swap. It succeeded here with
  `NODE_OPTIONS=--max-old-space-size=3072`.
- The API (`backend`) is unaffected: it is already fast in dev (10–70 ms) and
  this script does not touch it.
