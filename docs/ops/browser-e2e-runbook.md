# Browser E2E runbook

## Evidence levels

WMPC deliberately separates two kinds of browser evidence:

1. **Deterministic browser journeys** run on every CI change. A real Chromium browser exercises the real Next.js UI while Playwright intercepts API calls with explicit contract fixtures. These tests prove browser behavior, routing, accessibility locators, cart persistence, multi-vendor request construction, tenant/auth headers, and vendor product creation. They do **not** prove that a deployed backend, database, payment provider, email service, or shipping provider works.
2. **Deployed staging smoke** is a manually dispatched, credential-gated workflow against a hosted environment. It does not intercept requests. It proves that a seeded customer can authenticate through the deployed stack and load order history without API 5xx responses. It is intentionally a read-only smoke and does not charge cards or create orders.

Never describe the deterministic suite as full-stack or provider certification. Provider evidence is governed separately by the provider certification runbook.

## Local deterministic run

```bash
cd frontend
npm ci
npx playwright install --with-deps chromium
npm run test:e2e
```

The default config starts Next.js on port 3100. Set `CI=1` to use CI retries and one worker. Failure traces, screenshots, and videos are retained under `frontend/test-results`; the HTML report is in `frontend/playwright-report`.

## Protected staging setup

Create a GitHub environment named `browser-staging-smoke`, restrict its allowed branches and reviewers, and configure:

- environment variable `E2E_BASE_URL`: HTTPS origin of the deployed staging frontend, with no path suffix;
- secret `E2E_CUSTOMER_EMAIL`: dedicated seeded customer account;
- secret `E2E_CUSTOMER_PASSWORD`: that account's rotated password.

The account should be non-privileged, contain no personal or production data, and have at least permission to view an empty order history. Do not reuse an administrator, vendor, provider, or production credential.

Dispatch **Browser staging smoke** from GitHub Actions after a staging deployment. Missing configuration fails closed. On failure, download the 14-day `playwright-staging-failure-*` artifact and inspect `trace.zip` with:

```bash
cd frontend
npx playwright show-trace path/to/trace.zip
```

A green staging smoke is evidence only for the routes and assertions executed in that run. Record the workflow URL with release evidence; it is not a substitute for provider certification or production monitoring.

## Extending the suite

- Prefer role, label, and heading locators over CSS or implementation selectors.
- Keep deterministic fixture responses explicit and assert consequential outbound request bodies and headers.
- Add a deployed mutation only with isolated fixtures, an idempotent cleanup plan, and environment approval.
- Never place credentials, tokens, traces, screenshots, or videos in Git.
