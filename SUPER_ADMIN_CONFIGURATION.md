# Super Admin Configuration

**Surface:** `/dashboard/super-admin/configuration` (Super Admin sidebar → Configuration, and a live summary card on the Super Admin dashboard).
**API:** `/api/v1/super-admin/configuration*` — `SUPER_ADMIN` only.
**Added:** 2026-10-19.

The Super Admin dashboard used to end with a placeholder card that promised "commission rates, feature flags, location management, and payment gateway configuration will be configured here". Admin already had a real settings screen at `/dashboard/admin/settings`, but Super Admin had no single place to see — let alone change — the credentials behind every third-party API. This is that place.

## What it covers

One row per external API, grouped by function:

| Group | Integrations |
| --- | --- |
| Payments | Paystack, Flutterwave, Stripe, PayPal, Blockonomics (Bitcoin) |
| Messaging | Twilio, Vonage (SMS, WhatsApp sender, voice), generic SMS gateway, transactional email (SMTP) |
| Commerce & fulfilment | VTPass (electricity), GDS gift-card marketplace |
| Connectivity | Airalo (eSIM), Truphone (SIM/eSIM), Reloadly (international airtime) |
| Social & conversational | WhatsApp Cloud API, Telegram bot, one entry per SMM panel |
| Search & discovery | Meilisearch |
| Storage | Object storage (S3/R2) |
| AI & speech | WMPC AI runtime, speech-to-text provider |
| Live media | Live-stream ingest |
| Security services | Malware scanning (ClamAV) |

That is 23 integration entries plus one per SMM panel — and coverage is enforced, not claimed: `superAdminConfiguration.registry.test.ts` derives the credential-bearing variables from `backend/src/config/env.ts` **and** from every `process.env` read under `backend/src/`, and fails if any of them is absent from the registry (platform-internal secrets such as the JWT and vault master keys are the only exclusions, and the list is explicit in the test). It also runs in the other direction: a registry entry naming a variable the code never reads fails too.

SMM panel entries are built from the `smm_providers` rows at read time, one per panel, using the panel module's own `smmSecretKey(code)` helper (`smm.provider.<CODE>.api_key`). That is deliberate: a key name spelled out a second time in the configuration registry is a key name that can drift and silently orphan a stored credential. `tests/superAdminConfiguration.registry.test.ts` pins the whole registry to the provider modules' own `*_SECRET_KEYS` maps in both directions — nothing missing, nothing invented.

## The five states

| State | Meaning | What an operator does |
| --- | --- | --- |
| `ready` | Required credentials present, readable, and the integration is switched on. | nothing |
| `disabled` | Configured, but an admin turned it off. | re-enable |
| `incomplete` | A required credential is absent, or the module reports itself unconfigured. | supply it |
| `stored_unusable` | A credential row exists but **does not decrypt** under the current master key. | re-save it |
| `environment_only` | The integration is configured by a deployment variable, not by this screen. | change the environment |

Precedence is most-actionable-first: `stored_unusable` outranks everything, because a credential that cannot be decrypted means the route is dead even if the module cheerfully reports `configured: true`.

`environment_only` is not a failure. Paystack, Flutterwave and Meilisearch read a validated environment variable on every request (`backend/src/config/env.ts`); there is no database override, so a form here would be theatre. The row reports presence and the variable's name and says where to change it.

## Credentials are write-only

The API never returns a secret. A credential is reported as:

- presence (`present`) and activation (`active`);
- whether the stored ciphertext decrypts (`readable`);
- a four-character tail (`••••1a2b`) — enough to tell two keys apart, never enough to use one;
- rotation state (`rotationDays`, `lastRotated`, `rotationDue`).

"Reveal" is deliberately absent. This matches the contract the SMM panel already uses for provider keys. It also means a leaked read token cannot become a leaked payment credential.

Two integrations needed an adapter because their loader returns the pair in plaintext: `reloadly.config.ts` and `gds.config.ts` return `clientId`/`clientSecret` from their own `platform_settings` row. The configuration service reduces them to `hasClientId`/`hasClientSecret`/`configured` before anything else sees the object (`maskPair`, exported and unit-tested). The admin GET endpoints for those two already did this; the configuration path now cannot forget to.

## Routes

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/super-admin/configuration` | Overview: vault key state, every integration + credentials, editable platform settings, unmanaged vault rows, summary counts. |
| `PATCH` | `/super-admin/configuration/integrations/:id` | Save an integration's declared config fields and/or credentials. |
| `PUT` | `/super-admin/configuration/secrets/:key` | Store or replace one vault entry. |
| `PATCH` | `/super-admin/configuration/secrets/:key` | `{ "active": true \| false }` — deactivate/re-activate without destroying the value. |
| `DELETE` | `/super-admin/configuration/secrets/:key[?hard=true]` | Retire: soft (deactivate) by default, hard removes the row. |
| `PUT` | `/super-admin/configuration/settings/:key` | Write one platform setting (value must be a JSON object). |

Every write records an admin audit row (`super_admin_integration_config_update`, `super_admin_secret_store`, `super_admin_secret_activate`, `super_admin_secret_deactivate`, `super_admin_secret_delete`, `super_admin_platform_setting_update`) carrying the **field names** that changed and never a value, not even masked — the audit log is read by more people than this screen is.

`entity_id` is an `Int` column in `audit_logs`, so these rows pass `null` for it and carry the string key in metadata rather than coercing a key into a numeric slot.

## The master-key defect this exposed

`POST /secrets` (the pre-existing vault write endpoint) and the identical handler on `/intelligence` encrypted with:

```ts
process.env.SECRET_MASTER_KEY || 'default-dev-key-CHANGE-IN-PROD'
```

No `S`. Every consumer of the vault — the Nigerian provider configs, WhatsApp, Telegram, the SMM panel, the gift-card marketplace — decrypts with `SECRETS_MASTER_KEY ?? JWT_ACCESS_SECRET`. Two consequences:

1. A credential saved through that endpoint was encrypted under a different key and could never be read back by the code that needed it. Nothing errored; the route simply stayed unconfigured.
2. When the variable was unset, the fallback was a constant published in this repository. A misconfigured deployment would encrypt real credentials with a known value.

Both write paths now call one resolver, `secretsMasterKey()` in `secretsKeyManagement.service.ts`, which prefers `SECRETS_MASTER_KEY`, falls back to `JWT_ACCESS_SECRET` for installs already relying on it, and **fails closed** with `SECRETS_KEY_MISSING` when neither is set. A vault that is misconfigured now fails loudly instead of quietly "working". This also finishes the deduplication the repo started when `/intelligence` was pointed at the canonical crypto engine — one implementation, and now one key.

Existing rows written under the old variable are not corrupted; they are reported as `readable: false` / `stored_unusable` and the screen says "re-save to repair". The test suite proves this path with a row encrypted under a throwaway key.

## What is deliberately *not* editable here

- **Provider-specific settings rows** (`nigerian_provider_twilio`, `ng_providers:reloadly`, …). They are owned by their modules, which enforce E.164 phone numbers, MG/VA Twilio SIDs, public-HTTPS webhook URLs, sandbox/live branches and "credentials required before enabling". `PUT /configuration/settings/:key` refuses any key not on the editable list with `SETTING_NOT_EDITABLE`, so this endpoint cannot be used as a back door around that validation.
- **Feature flags, platform controls, developer API keys.** They already have screens (`/dashboard/admin/feature-flags`, `/dashboard/admin/platform-features`, `/api-keys`) and their own contracts; this screen links to the modules' dedicated screens rather than duplicating them.

Config fields sent to `PATCH /integrations/:id` are filtered against the registry's declared fields (`UNKNOWN_CONFIG_FIELD`), coerced by kind (bool/number/select/url/text), range-checked, and blanks are dropped — because the provider savers treat `undefined` as "keep the previous value" while an empty string can be a real value. Credential fields are filtered the same way (`UNKNOWN_CREDENTIAL`).

## Reading a screen that cannot lie

Every integration read goes through the owning module's own public-config getter, so the status is the state the code that makes the calls would see — not a second interpretation of the same table. If a module throws, the row is reported with `summaryUntracked` and a note instead of being presented as healthy, and it is listed under "could not read" in the health strip. One broken provider must not blank the whole screen, and it must not look green either.

## Verification (2026-10-19)

- `backend/tests/superAdminConfiguration.registry.test.ts` — 31 tests: registry ↔ provider key maps both directions, **coverage of every credential-bearing env var and `process.env` read**, settings list ⊆ seeded defaults, status precedence, write-side filtering (unknown field/credential, number range, URL scheme, select options), key-shape rules, `maskPair`, master-key resolution incl. fail-closed.
- `backend/tests/superAdminConfigurationDb.test.ts` — 15 tests on real PostgreSQL under FORCE RLS: ciphertext at rest + round-trip, empty value refused without blanking, unreadable row surfaced as `stored_unusable` and repaired by re-saving, soft retire reversible, hard delete 404 on repeat, non-dotted key refused, settings write/restore, module-owned setting refused, non-object refused, 404/405 dispatch, unknown field refused, overview leaks nothing, per-SMM-panel descriptor derivation.
- `frontend/tests/components/SuperAdminConfiguration.test.tsx` — 11 tests: unreadable credential shown as a problem, no credential value rendered/pre-filled, env-only API has no edit control, missing-master-key warning, unmanaged secrets listed, credential-only PATCH body, module validation message verbatim with the form still open, deactivate via the vault endpoint, settings saved as parsed JSON, invalid JSON/non-object refused client-side, group filter.
