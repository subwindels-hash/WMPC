# Email delivery closure — dev SMTP sink + end-to-end verification proof (2026-12-20)

Gap closed: "no SMTP transport (`WMPC_EMAIL_VERIFICATION_REQUIRED` stays `false`, so registration still writes `email_verified: true`)". The gap text was stale on its second half — registration has written `email_verified: false` and issued single-use verification tokens since the Session-40 identity work (`backend/src/services/auth.service.ts` `register()`, `issueEmailVerification()`, `verifyEmail()`), and `auth.middleware.ts` denies verified-only resources with `403 EMAIL_VERIFICATION_REQUIRED`. What was genuinely missing was **delivery**: no SMTP endpoint was reachable, so tokens could never reach a mailbox.

## What was added

1. **`backend/scripts/dev-smtp-sink.mjs`** — a dependency-free, localhost-only SMTP server (RFC 5321 subset: EHLO/MAIL/RCPT/DATA/RSET/NOOP/QUIT) that accepts every message and records `{ts, from, to, subject, text, html, raw}` as JSONL (multipart/alternative, quoted-printable and base64 parts decoded). It is a sink, not a relay: nothing leaves the host. `startSink()` is exported for tests; the CLI entry runs on `SMTP_SINK_HOST/PORT/CAPTURE` (defaults 127.0.0.1:2525 → `backend/.cache/smtp-capture.jsonl`).
2. **`backend/tests/emailDelivery.smtp.test.ts`** — 3 tests through the REAL `sendEmail()`/nodemailer transport path (`env` parses `process.env` lazily, so SMTP_* is stubbed before import): verification-shaped email delivered and the token recovered from both text and html parts; multi-message ordering (resend path); unreachable transport returns `false` without throwing. **3/3 pass.**
3. **Dev wiring** — local (gitignored) `backend/.env` now targets the sink (`SMTP_HOST=127.0.0.1`, `SMTP_PORT=2525`); `npm run dev:smtp-sink` starts it. Production keeps using whatever `SMTP_*` the deployment provides — `backend/.env.example` documents the sink as the sandbox/dev option.

## Live end-to-end proof (dev stack, 2026-12-20)

Against the running API (`tsx watch`, dev mode) with the sink capturing on 2525:

| Step | Result |
|---|---|
| `POST /api/v1/auth/register` (fresh address) | `success: true` → userId 53, account created unverified |
| Sink capture | **"Verify your WMPC email address"** with the single-use token `2c7f1a02…` link, 24 h expiry + 5-day deletion copy; plus the Security-PIN rotation notice |
| `GET /api/v1/account-security/me` (pre-verify session) | **403 `EMAIL_VERIFICATION_REQUIRED`** |
| `POST /api/v1/auth/verify-email` (captured token) | 200 → `verified: true`; pre-verification session revoked (`auth_token_version` increment — deliberate) |
| Re-login + `GET /api/v1/account-security/me` | **200** → `customerId 100001, username e2everify` |

## What remains (ops, not code)

A production SMTP provider (or SES/SendGrid behind the existing swappable transport, spec §16) must be provisioned and pointed at by `SMTP_*`/`EMAIL_FROM` in the production environment. The transport abstraction, template rendering, issuance, redemption, resend, change-email, expiry sweeps and delivery-failure semantics are all implemented, tested and now proven end-to-end. Until a provider exists, production deployments should keep `EMAIL_FROM` unset, which makes `register()` fail closed with `503 EMAIL_VERIFICATION_UNAVAILABLE` rather than creating unverified accounts that can never verify.
