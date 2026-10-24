# Configurable authentication providers

Google and Apple sign-in, Google reCAPTCHA and Cloudflare Turnstile are
administered from **Super Admin → Configuration**, in the *Social Login* and
*Bot Protection* sections. Everything starts **disabled**: a fresh installation
has no provider rows at all, renders no social button, mounts no widget, and the
existing email/password, customer, vendor and admin flows behave exactly as
before.

## Where the pieces live

| Concern | Location |
| --- | --- |
| Provider descriptors, structural validation, per-form policy | `backend/src/services/authProviders/authProvider.registry.ts` |
| PKCE, nonce, Apple client-secret signing, ID-token verification | `backend/src/services/authProviders/authProvider.crypto.ts` |
| Configuration, activation, masking, audit | `backend/src/services/authProviders/authProviderConfig.service.ts` |
| Authorization-code flow (start → callback → one-time code → session) | `backend/src/services/authProviders/oauthFlow.service.ts` |
| Server-side reCAPTCHA / Turnstile verification and replay memory | `backend/src/services/authProviders/botVerification.ts`, `botProtection.service.ts` |
| Public and admin HTTP surface | `backend/src/controllers/authProvider.controller.ts` |
| Admin panel | `frontend/src/components/super-admin/AuthProviderSettings.tsx` |
| Public buttons and widget | `frontend/src/components/auth/SocialLoginButtons.tsx`, `BotProtection.tsx` |
| OAuth return page | `frontend/src/app/auth/oauth/callback/page.tsx` |

Provider configuration rows are platform-global (`auth_provider_configs`);
credentials are written to the existing encrypted vault (`secret_entries`) under
`auth.*` keys and are write-only. Identity links live in `oauth_identities`
(tenant-bound, RLS enforced). Short-lived OAuth state and one-time login codes
live in `oauth_authorization_requests` and `oauth_login_codes`, and spent bot
tokens in `bot_challenge_uses`.

## States

Each provider is reported as one of:

| State | Meaning |
| --- | --- |
| `disabled` | Off. Nothing renders, nothing is enforced. The default. |
| `incomplete` | A required setting or credential is missing. |
| `configured` | Complete and structurally valid; `enabled` says whether it is live. |
| `error` | Enabled but unusable, or the last validation failed. |

Saving credentials **never** enables a provider. Enabling always re-validates the
saved configuration first, and editing an enabled provider switches it off
(`REVALIDATION_REQUIRED`) so a half-finished edit can never keep serving traffic.
Enabling requires all credentials present, a successful validation, and callback
URLs / allowed hostnames configured.

If an enabled provider stops being valid, it fails closed: the browser is not
offered it (`GET /api/v1/auth/providers` omits it), `/auth/oauth/:provider/start`
redirects to `/login?oauth_error=provider_disabled`, and bot-protected endpoints
return `503 BOT_PROTECTION_MISCONFIGURED` rather than pretending to be
unprotected. The one exception is deliberate and narrow — see *Break-glass*
below.

## Credentials and secrets

* Secret fields are write-only. The API returns presence, whether the stored
  value can be decrypted, and a four-character masked tail. There is no endpoint
  that returns a value, and no "reveal" control in the browser.
* Stored values are encrypted with the platform vault key (`SECRETS_MASTER_KEY`,
  falling back to the JWT access secret). If no key is configured the panel says
  so and refuses to store anything.
* Audit entries record field and credential **names**, never values, and state
  `secretValuesRecorded: false`.
* No secret is written to source, Git, `localStorage`, logs, error messages or a
  redirect URL. Provider error bodies are not reflected to the user — only safe
  error codes are.

## Provider selection policy

At most one bot-protection provider is active per form. The backend decides and
the browser only renders the decision it is given:

1. Google reCAPTCHA, if it is enabled and configured for that form.
2. Cloudflare Turnstile, otherwise.

The policy and the resulting site key per form are shown read-only in the panel,
so what an administrator sees is what the browser receives.

Protected forms: `login`, `register`, `password_reset`. Each provider can be
switched off per form. The reCAPTCHA v3 action is derived per form
(`<expectedAction>_<form>`, default `wmpc_auth_login`), so a token minted for one
form cannot be replayed against another. Tokens are single-use: a spent token is
recorded in `bot_challenge_uses` for 15 minutes and a replay is refused.

## What an administrator has to do outside WMPC

Nothing below can be created by the platform; each needs an account with the
provider. None of it is needed while the providers stay disabled.

### Google OAuth

1. In Google Cloud Console create (or reuse) a project and an **OAuth client ID**
   of type *Web application*.
2. Add an *Authorized redirect URI* that matches exactly what you will enter in
   the panel: `<your-origin>/api/v1/auth/oauth/google/callback`.
3. Paste the **Client ID** into the panel; paste the **Client secret** into the
   write-only credential field.
4. Set the redirect URL in the panel, **Validate**, then **Enable**.

The Client ID must end in `.apps.googleusercontent.com`; the redirect URL must
be `https` (plain `http` is accepted only for `localhost`), on the platform's
configured frontend origin, and use WMPC's exact `/api/v1/auth/oauth/google/callback`
path without a query string. Validate checks Google's OIDC discovery document,
then submits a deliberately invalid authorization code to the token endpoint:
`invalid_grant` confirms Google recognized the client ID/secret while issuing no
token, and `invalid_client` blocks activation. The dummy code is never a real
user authorization.

Required scopes: `openid email profile`. PKCE (S256), `state` and `nonce` are
used on every request; the ID token's signature (RS256 JWKS), issuer, audience,
`azp`, expiry, age and nonce hash are all checked server-side.

### Apple sign-in

1. In the Apple Developer portal create an **App ID** and a **Services ID**
   (for example `com.example.wmpc.web`) with *Sign in with Apple* enabled.
2. Register the return URL: `<your-origin>/api/v1/auth/oauth/apple/callback`
   (Apple uses `response_mode=form_post`, so this receives a POST).
3. Create a **Key** with *Sign in with Apple* enabled; download the `.p8` file
   once. Note the **Team ID** and the **Key ID**.
4. Enter Services ID, Team ID, Key ID and redirect URL in the panel; paste the
   `.p8` contents into the write-only private-key field; **Validate**, then
   **Enable**.

The private key is checked to be a P-256 PKCS#8 EC key, and Apple's client secret
is minted from it on demand as a short-lived ES256 JWT. Apple's email may be a
private relay address; it is stored and shown as such, and the name Apple sends
only on first authorization is captured then, never overwritten afterwards.

### Google reCAPTCHA

1. Register a site in the reCAPTCHA admin console. Choose **v3** (score based) or
   **v2 "I'm not a robot"**.
2. Add every hostname the platform is served from.
3. Enter the **site key** in the panel and the **secret key** in the write-only
   field; list the allowed hostnames; set the minimum score (v3) and the action
   prefix.
4. **Validate**, then **Enable**.

Verification posts to Google's `siteverify` endpoint with the secret in the body
(never in a URL) and checks success, score, action, hostname and challenge age.
Invalid, expired, wrong-action, wrong-host and low-score tokens are rejected.

### Cloudflare Turnstile

1. Create a Turnstile widget in the Cloudflare dashboard and note its site key and
   secret key.
2. Add the platform hostnames to the widget.
3. Enter the site key and allowed hostnames in the panel; paste the secret key
   into the write-only field; **Validate**, then **Enable**.

Verification posts to `https://challenges.cloudflare.com/turnstile/v0/siteverify`
and checks success and hostname; expired, invalid and reused tokens are refused.

## Break-glass: a broken challenge must not lock staff out

If a bot-protection provider is enabled but misconfigured:

* registration and password recovery return `503 BOT_PROTECTION_MISCONFIGURED`
  (they are never allowed through unverified);
* sign-in continues to the credential check, but only `SUPER_ADMIN`, `ADMIN` and
  `CONTROL_ADMIN` accounts can obtain a session. A correct password on any other
  account returns the same `503`, and no 2FA challenge is issued, so
  `/auth/2fa/verify` cannot be used to finish a refused login;
* a wrong password still returns the ordinary `401 INVALID_CREDENTIALS` for
  everyone, so the break-glass path cannot be used to discover which addresses
  belong to staff.

The panel surfaces the misconfiguration as an admin error with the failing check
names, and the first-run Super Admin bootstrap is exempt from bot protection so a
fresh install always has a way in.

## Social sign-in and account linking

* Buttons appear on the customer/vendor sign-in and registration pages only, and
  only for enabled providers. They are hidden entirely on staff portals.
* The callback never puts a token in a URL. It redirects to
  `/auth/oauth/callback?code=…` with a single-use, two-minute, hashed code; the
  page exchanges it over `POST /api/v1/auth/oauth/exchange` for the same session
  shape password sign-in returns.
* A verified provider email is **never** auto-linked to an existing account; the
  visitor is told to sign in with their password and link the provider from
  account settings (`POST /api/v1/auth/oauth/:provider/link/start`, which requires
  an authenticated session).
* A social-only account gets a bcrypt hash of a discarded random secret, so
  password sign-in for it is impossible until the person sets a password.

## Verifying a deployment

```bash
cd backend
npm run db:migrate:baseline:check          # schema and baseline agree
npm run typecheck
npx vitest run tests/authProviders.test.ts tests/authProviderRoutes.test.ts
WMPC_RUN_DB_TESTS=1 npx vitest run tests/authProvidersDb.test.ts
```

The SQL migration `prisma/migrations/20261023120000_auth_providers` is additive
and idempotent, carries a rollback recipe in its header, enables and forces RLS
on `oauth_identities`, and grants the runtime role access. Provider rows are not
seeded: absence means "disabled".

## Limits worth knowing

* **No provider was contacted while building this.** No credential exists in the
  repository and none was invented. Google/Apple show as *disabled* until an
  administrator supplies real credentials and passes validation. Turnstile and
  reCAPTCHA validate their secret against the provider's own endpoint, so a
  successful validation is real evidence; Google's client secret can only be
  proven by a completed sign-in.
* Apple's private key is validated structurally (curve, format); Apple exposes no
  endpoint that confirms a key without a full authorization.
* Bot-protection verification requires outbound HTTPS to Google or Cloudflare.
  A network failure fails closed (`verification-unavailable`) rather than
  accepting the token.
