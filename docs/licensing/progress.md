# Managed licensing · implementation checkpoints

## D7.31 · Cold-start recovery

[D7.31 Cold-start recovery](acceptance.md#d731--cold-start-recovery) · Stop the coordinator, witness and independent anchor, then reconstruct and verify their records before continuing. The nineteenth local check includes both pending and confirmed records, incompatible states, explicit recovery verification and the original financial and access checkpoints.

## D7.30 · Coordinated rollback protection

[D7.30 Coordinated rollback protection](acceptance.md#d730--coordinated-rollback-protection) · Restore matching but outdated copies of both recovery histories and check them against an independent process. The eighteenth local check rejects three obsolete pairs and interrupts two anchor confirmations. The independent process must retain its reference throughout the exercise.

## D7.29 · Durable witness recovery

[D7.29 Durable witness recovery](acceptance.md#d729--durable-witness-recovery) · Stop both the coordinator and witness at three decision points. Check their separate records before allowing recovery to continue. The seventeenth local check rejects eight witness faults, repeats the journal rollback checks and reconciles the promoted database. Both child processes can exit; the harness, temporary keys and local storage must survive.

## D7.28 · Journal rollback protection

[D7.28 Journal rollback protection](acceptance.md#d728--journal-rollback-protection) · Compare the journal with a separate witness so a valid but outdated decision cannot authorize promotion. The sixteenth local check interrupts two confirmations, rejects eight unsafe cases and verifies the financial checkpoint and billing revocation. The witness process must survive.

## D7.27 · Recovery coordinator loss

[D7.27 Recovery coordinator loss](acceptance.md#d727--recovery-coordinator-loss) · Restart the coordinator during takeover and after promotion, then verify that PostgreSQL resumed replay only once. The fifteenth local check verifies recorded ownership and resolves a lost acknowledgment against the live database. The test harness and local storage must survive.

## D7.26 · Concurrent recovery

[D7.26 Concurrent recovery](acceptance.md#d726--concurrent-recovery) · Race two recovery supervisors, terminate the first owner and verify that only the successor can promote its database. The fourteenth local check compares billing revocation and wallet history on both paused targets and checks effective access after takeover. The launcher must survive.

## D7.25 · Checkpoint crash recovery

[D7.25 Checkpoint crash recovery](acceptance.md#d725--checkpoint-crash-recovery) · Interrupt four stages of a custody update and verify that only a confirmed retry can reopen the service. The thirteenth local check verifies a single committed audit transition and reconciles the database after retries. The supervisor remains alive.

## D7.24 · Key-service recovery

[D7.24 Key-service recovery](acceptance.md#d724--key-service-recovery) · Restart the temporary key service twice, reject unsafe records and check revocations and audit continuity. The twelfth local check survives key-service loss at two completed checkpoints. The supervisor and its in-memory wrapping key must survive.

## D7.23 · Recovery after worker loss

[D7.23 Recovery after worker loss](acceptance.md#d723--recovery-after-worker-loss) · Restore encrypted PostgreSQL media after the backup process exits, interrupt a restore worker and retry with a fresh grant. The eleventh local check exercises a separate, temporary key service. The supervisor and key service must survive; no off-host recovery or production key custody is implied.

## D7.22 · Encrypted recovery

[D7.22 Encrypted recovery](acceptance.md#d722--encrypted-recovery) · Rehearse a PostgreSQL restore across two temporary key versions and verify that invalid keys and modified backups are rejected. This tenth local check uses an in-memory keyring. It does not prove recovery after a process restart or establish production key custody.

## D7.21 · Backup integrity

[D7.21 Backup integrity](acceptance.md#d721--backup-integrity) · Test missing WAL, a corrupted backup, an early restore point and a mismatched checkpoint before promoting a verified spare. This ninth local check uses two separate copies on one host. It does not establish independent off-site recovery.

## D7.20 · Point-in-time recovery

[D7.20 Point-in-time recovery](acceptance.md#d720--point-in-time-recovery) · Restore post-backup transactions from archived PostgreSQL WAL, interrupt the first attempt and verify the retry. The eighth local check compares the exact target, rejects a later marker, and checks the handover, partial refund and revoked billing role. The local time budget is not an operational commitment.

## D7.19 · Enterprise database restore

[D7.19 Enterprise database restore](acceptance.md#d719--enterprise-database-restore) · Run a disposable PostgreSQL cold restore and download the checked results from Release readiness. The drill verifies three tenants, a change of operator, delegated seats and a partial refund. The seventh local check does not clear the freeze or the five pending decisions.

## D7.18 · Enterprise recovery simulations

[D7.18 Enterprise recovery](acceptance.md#d718--enterprise-recovery) · Rehearse six controls in the Acceptance desk or run the offline fault matrix. Synthetic checks are separate from staging evidence.

## D7.17 · Independent review dashboard

[D7.17 Acceptance desk](acceptance.md#d717--acceptance-desk) · Use `/#acceptance` for candidate drift, local evidence and SDK bundle checks, and redacted reviewer downloads. No file upload or production authorization.

## D7.16 · Release hardening

[D7.16 independent acceptance](acceptance.md) · Candidate drift checks, pinned rollback evidence and native package requirements. No staging or production authorization.

## D7.15 · Owner review preparation

The [review packet](owner-review.md) and `license:owner-review` reconcile six pending waves with the freeze ticket, 69 licensing paths, 81 operations and migrations 159–197. Corrected the documentation for wallet support (188) and webhooks (189). The offline evidence checker now requires the full 60-second burst. No migration, scope exception, owner decision or rollout was made.

**Development only.** See [design](README.md), [proposed API](api.md) and [limited scope exception](../ops/owner-tickets/FF-2026-12-13-licensing.md). No product has been migrated or enrolled. The existing `license_enabled` switch is not an enrollment switch. Keep `managed_licensing` false outside test fixtures: customer delivery, recovery and reversal handling are not ready.

## Implemented

- Two additive migrations (`20261213120000_managed_licensing`, `20261213123000_license_integrity`). Four new tables, forced tenant policies, immutable revision and change records, payment evidence and deferred unit integrity checks. The Prisma client was generated locally. No new checkout or authentication system.
- A managed, direct paid line must supply `licenseRevisionId` and `acceptedTermsDigest`. The server checks the revision, digital product, seller, tenant, amount and currency against existing pricing. The immutable revision is the contract snapshot. This is the internal base purchase path, **not** the future quote API. One selection per product, ≤50 managed units, no split tender, free, auction, recurring or change orders.
- Winning wallet and gateway transactions issue a distinct 160-bit key per unit, storing a keyed digest, suffix and versioned AES-GCM envelope, not plaintext. Every unit has USE, SUPPORT and UPDATE rows plus an ISSUE change referencing the wallet debit or payment transaction. Direct legacy grant and batch mint skip or reject managed products.
- Two independent 32-byte keys must be injected as hex through `LICENSE_LOOKUP_KEY` and `LICENSE_ENCRYPTION_KEY_V1`. No default keys. Missing material blocks managed checkout and issuance. Preserve V1 for decryption. Provision and rehearse recovery before any enrollment.

## Local evidence (2026-12-13)

After applying the migrations to seeded local PostgreSQL, run from `backend/` with `DATABASE_URL` pointing to a disposable seeded database (tenant 1 with digital products and a buyer without a wallet):

```sh
WMPC_LICENSE_DB_TESTS=1 npx vitest run --maxWorkers=2 tests/licensing.test.ts tests/creator.test.ts tests/orderIdempotencyScoping.test.ts tests/orderReadScoping.test.ts
```

28 tests passed across four files, including three licensing unit tests and two PostgreSQL integrations. The integrations create order fixtures, bind plans, retire the accepted revision, settle via `payOrderWithWallet` or `settleGatewayPaymentSuccess` and force deferred constraints before rollback. They verify two distinct paid units, owner/product/seller, digest and envelope round trip, separate terms, replay, invalid evidence and no managed key/right/change visibility under a different or absent tenant GUC. They use the application's runtime-role transaction wrapper. The gateway test supplies a verification fixture, **not** a signed webhook or live provider. Neither test executes the full HTTP order controller, commits a payment, runs post-commit workers or proves simultaneous request behavior.

Scoped licensing service typecheck and changed-file ESLint passed. Production rollout still requires signed-provider and full checkout tests, concurrent settlement and activation, complete isolation and performance evidence, preflight lock/index budgets, hosted role grants, and the remaining [release criteria](README.md). Roll back this development slice before enrollment by reverting application traffic to the prior build while leaving additive schema in place. Never route issued managed purchases through legacy fulfillment.

## Activation and verification checkpoint

`20261213140000_license_activations` adds two forced-RLS tables and a suspension marker. Pending pairings and registered installations share a row. Only opened, unclosed rows consume seats. Owner, seller, staff and installation checks all re-read the original payment, order, immutable terms, three rights and standing. A refunded or cancelled order blocks new decisions; this is **not** a substitute for automatic dispute ingestion, partial refunds or reversal accounting.

### Implemented API under `/api/v1/licensing`

| Operation | Current contract |
|---|---|
| `GET /me/licenses` | Owner JWT. Masked index, 25 rows, `cursor` is the previous `nextCursor`. This index is not a grant. |
| `POST /me/licenses/{id}/reveal` | Owner JWT and `X-Step-Up-Token` from existing `POST /api/v1/account-security/step-up` for `REVEAL_LICENSE_KEY`. Only the owner can retrieve the plaintext, with audit and no-store. |
| `POST /verify` | Owner JWT, `{productId,key}`. Returns independent decisions, capacity, status and current revision. Managed `WIND-` requests on the old creator verify endpoint use the same decision. |
| `POST /me/licenses/{id}/pairings` | Owner JWT plus verification fields, installation UUID, Ed25519 public key (32 bytes as unpadded base64url), environment, optional host and installed version. Returns approved target and five-minute challenge. Host mandatory for SINGLE_SITE and MULTI_SITE. Environment allowlist defaults to PRODUCTION. Host normalization is not proof of DNS ownership. |
| `POST /activations` | Signed installation request with `{pairingId,challenge,installationId,productId}`. Returns `activationId` and decision. Retry a lost response with the same idempotency key but a fresh signature. |
| `POST /installations/check` | Signed installation request with `{activationId,productId,installedVersion?}`. Requires open binding. `activation.bindingValid` is the use decision for that installation. |
| `POST /activations/{activationId}/deactivate` | Owner JWT or signature of the same open installation and `{reason}`. Releases one slot, preserves closed rows and invalidates outstanding pairings on that license. |
| `GET /me/licenses/{id}/activations`, `GET /vendor/licenses/{id}/activations`, `GET /admin/licenses/{id}/activations` | Decision and paginated registration history. Vendor must own the product and original sale. Vendor/staff require `licensing:read`; admin reads require `X-Case-Reason`. |
| `POST /vendor/licenses/{id}/actions`, `POST /admin/licenses/{id}/actions` | Authenticated role and action-specific permission `licensing:suspend`, `licensing:reinstate` or `licensing:revoke`; normal super-admin convention applies. Require quoted `If-Match` revision, `{action,reason}`. Revocation is terminal. No automatic permission grants to existing sellers. |

All pairing, activation, check, release and moderation requests require a UUID `Idempotency-Key`. Require numeric `X-Tenant-ID` for installation calls. Configure `LICENSE_PUBLIC_ORIGIN` with the canonical HTTPS origin (no trailing slash). The signed components and parameter order below are exact, using RFC 9421 and RFC 9530. `keyid` is the pairing UUID for redemption or activation UUID thereafter. Use a fresh 16-byte or longer random nonce, base64url encoded; `created` and `expires` are Unix seconds, at most 60 seconds apart. Never send installation private keys to Windels.

```text
Content-Digest: sha-256=:<base64 SHA-256 of exact JSON bytes>:
Signature-Input: sig1=("@method" "@target-uri" "content-digest" "x-tenant-id" "idempotency-key");created=<seconds>;expires=<seconds>;nonce="<nonce>";keyid="<uuid>";alg="ed25519"
Signature: sig1=:<base64 Ed25519 signature>:
```

Redis-compatible storage enforces nonce uniqueness and rate budgets; temporary unavailability denies checks. Idempotency receipts in PostgreSQL store a keyed request digest and a resource reference, not secrets. Audit records for authorized decisions and denied attempts contain no supplied key or signature. Activation lifecycle changes are appended to the existing immutable license history. Expired pending rows are pruned on the next pairing for that license. Schedule separate retention cleanup for dormant pairings and old receipts before broad rollout.

### Local integration and concurrency evidence

`backend/tests/licenseActivation.test.ts` runs only with `WMPC_ACTIVATION_DB_TESTS=1` for its HTTP suites. Use an isolated PostgreSQL database named `wmpc_license_test` with the role grants from the repository bootstrap, all migrations, and a dedicated Redis-compatible test service. **It commits fixtures**, creates test roles/permissions and never targets the main storefront database. With `DATABASE_URL` and `REDIS_URL` set, from `backend/`:

```sh
node scripts/pg-evidence/apply-migrations.mjs
WMPC_ACTIVATION_DB_TESTS=1 npx vitest run tests/licenseActivation.test.ts
```

Local run: 161 migrations applied on an empty database. Three tests passed (canonicalization and two HTTP scenarios). The scenarios use Express, existing tenant, JWT and role middleware, real PostgreSQL transactions, repository development Redis-compatible service, generated Ed25519 installation keys and a committed wallet evidence fixture. Step-up grants are signed test fixtures; password/TOTP entry is not exercised here.

| Concurrent requests against one license | Seat limit | Successful | Capacity denials |
|---:|---:|---:|---:|
| 7 | 1 | 1 | 6 |
| 7 | 5 | 5 | 2 |

Also checked: invalid proof, replay, missing auth, cross-customer and cross-seller access, tenant visibility, masked index, owner-only reveal, activation retry, owner and signed deactivation, replacement, independent support during use expiry, refund blocking, moderation, history, denial audit and HTTP throttling. One local process, not a multi-replica load test. The previous 28 issuance and regression tests were rerun separately. Storefront enrollment, user interfaces, durable notification fan-out, full financial lifecycle, DNS verification, signed distribution, and production-scale evidence remain outstanding.

## Support, version management and plan controls

Applied `20261213160000_license_support_versions`, `20261213163000_license_plan_publication` and `20261213164500_ticket_attachments` locally and on the disposable test DB (164 migrations total). These add three models and extend existing license lines and CRM cases. The generated API inventory now includes 35 licensing operations. Existing CRM creation is extended in place. Apply in order before deploying readers; preserve previously published terms, keep enrollment **off**, and retain private files and manifest verification keys on rollback.

### Current API surface and differences from the target

All paths below are relative to `/api/v1/licensing` unless absolute. Use the existing user JWT, tenant and UUID `Idempotency-Key` on writes. Private package PUT is content-addressed, and attachment access and signed update checks are reads using POST. No seller role receives automatic permission grants.

- `GET|POST /vendor/products/{productId}/plans` lists seller revisions (`licensing:read`, optional numeric `before`) or creates a draft (`licensing:manage`). `POST /vendor/plans/{planId}/revisions` creates the next draft; `POST /vendor/plans/{planId}/revisions/{revision}/state` takes `{state,reason}` with PUBLISHED or RETIRED (`licensing:publish`). Both require quoted `If-Match` revision. Only one draft and one published revision per plan; replacing the published revision never changes old license lines. Use the [base plan example](api.md): current scope is activation-required, paid, non-recurring BASE plans at catalog price and currency. SUPPORT and UPDATE each take NONE, FINITE (positive DAY or MONTH count) or PERPETUAL. Response policy is snapshotted. Publication does not opt a product into managed sales. NONE means no included term; separately paid offers are not implemented yet.
- Existing `POST /api/v1/crm/support-tickets` takes `{category:"PRODUCT_TECHNICAL",licenseId,subject,description,priority?}` for new licensed cases. Ordinary marketplace cases keep their original flow. The server derives the buyer, license, SUPPORT right and opening revision. Seller, product and purchase reference resolve through that immutable unit. Use `GET /tickets`, `GET /tickets/{ticketId}` and `POST /tickets/{ticketId}/replies` with `{message,attachmentIds?}`. Seller equivalents use the `/vendor` prefix and `licensing:support`. Filter by `status`, `licenseId` and numeric `before`; reply pages use `cursor`. Seller `PATCH /vendor/tickets/{ticketId}` accepts `{status,reason}` and follows CRM transitions. Staff-assigned cases remain staff-managed. Natural expiry permits accepted conversations to continue, but opening or reopening requires current coverage. Platform help never requires support.
- `POST /tickets/{ticketId}/attachments` accepts raw JPEG/PNG/WebP/AVIF bytes (correct `Content-Type`, max 5 MiB). Use the returned UUID in the author's next reply within 24 hours, max five per reply. `POST /tickets/{ticketId}/attachments/{attachmentId}/access` streams the linked file after participant and integrity checks. Seller equivalents use `/vendor`. No public file URLs. Pending or unlinked files cannot be read; schedule storage retention cleanup for orphan objects before rollout.
- `POST /vendor/licenses/{id}/extensions` or `/admin/licenses/{id}/extensions` with `licensing:extend_support`, quoted `If-Match` license revision and `{term,reason}` gives an audited **complimentary** grant. Finite support starts from the later of the current deadline and now. Earlier use/update periods and installation counts are untouched. Paid renewal will use checkout, not this route.
- `POST /vendor/products/{productId}/versions` with `licensing:release` accepts `{version,channel?,minimumVersion?,kind,changelog,sha256,size,contentType}`. Numeric X.Y.Z versions; stable (default) or beta; FEATURE, BUGFIX or SECURITY. `PUT` exact `application/octet-stream` bytes with `Content-Length` to the returned `uploadPath` (max 16 MiB). `POST /vendor/versions/{versionId}/publish` accepts `{releaseAt?}` UTC; `POST /vendor/versions/{versionId}/withdraw` takes `{reason}`. Release numbers and sequences increase per channel. Withdrawn rows preserve history. Never trust seller-supplied URLs or scan flags.
- `GET /me/licenses/{id}/versions` accepts `channel` and `before` sequence. Checkout records the current stable release ID when available. `POST /updates/check` uses the installation signature profile above and `{activationId,productId,installedVersion,channel?}`. Only an open binding with current UPDATE coverage receives the exact Ed25519-signed manifest string and base64 signature for a newer compatible version. Verify against a trusted Windels public key and match tenant, product, channel, sequence, size and digest. This check is not a download grant.

### Deployment and evidence limits

Configure `LICENSE_MANIFEST_KEY_V1` (secret-managed base64 PKCS8 DER Ed25519), provision the corresponding trusted verifier and retain previous keys. Outside tests uploads require the existing clamd configuration. Production additionally requires S3 and `LICENSE_PRIVATE_BUCKET`, a dedicated access-restricted bucket distinct from public uploads. Local files use `backend/uploads-private/`. No production malware scanner, cloud bucket, external provider or real customer data was exercised. Test-only uploads are flagged TEST_ONLY and excluded from non-test publication and update selection.

The disposable HTTP suite now runs six tests. New scenarios exercised draft creation and replacement, seller isolation, existing rights preservation, independent ticket eligibility, owner/vendor replies, private image round-trip and denial paths, extension replay and stale revisions, digest enforcement, immutable releases, withdrawal, compatibility, independent expiry and signature verification. The same test command and database isolation requirements above apply. The other five files (previous four plus `tests/supportIncidentWorkflow.test.ts`) ran 32 passing tests. This evidence does not cover UI, paid renewals, package download delivery, production scanning or scale.

## Phase 6 — seller licensing workspace

Products → Licensing (`/vendor/products/licensing?productId=…`) reuses the vendor products layout, session, tenant client and permission middleware. Open it from the sidebar, product manager, a digital product row or saved product editor. The four sections cover paid base plans and revisions, issued customer units and installation/activity history, technical conversations with private images and case status, and immutable package uploads, scheduling and withdrawal. Purchases retain their original plan. Reasoned lifecycle changes and complimentary support extensions use current server revisions. See [seller read contracts](api.md).

**Access and rollout.** No default production role grants or changes to existing product enrollment. Provision `licensing:read` for access and only the required `manage`, `publish`, `release`, `support`, `extend_support`, `suspend`, `reinstate`, `revoke` actions under the same resource. WMPC roles are global, not per store; scope still derives from ownership. The local development VENDOR role was given read/manage/publish/support/release for browser testing only. Two distinct local encryption/lookup secrets were generated in ignored development configuration. A missing key prevents saving receipts, not just issuance. No private key belongs in Next. Publication is not enrollment; the legacy product key checkbox is not a managed sales switch.

Migration `20261213173000_seller_licensing_indexes` adds inventory, license audit and release page indexes (165 migrations applied in both local databases). Review index build locks on existing tables before deployment. Rolling back this milestone can remove the page/reads first; dropping only those three indexes does not change entitlement data. Product counters are exact database aggregates, not a tested million-license reporting solution. Benchmark skewed products and substring searches before rollout.

**Evidence.** The PostgreSQL/Redis HTTP suite passed all six tests with new assertions for ownership and role denials, search, pagination, redaction, activity denials, per-product tickets/counts and release history. The real Playwright test passed on local Chromium with Next, Express and PostgreSQL: vendor login, draft, publication, reload with lifetime usage / six months support / twelve months updates, retirement and mobile empty states for licenses, tickets and versions. Populated cases, releases, uploads and lifecycle actions were exercised via HTTP, not through the browser. Scoped frontend and backend strict TypeScript, licensing lint, route inventory and generated OpenAPI checks passed.

To repeat the opt-in browser test use only a disposable local setup with a saved digital product, positive catalog price, managed sales off, the five local permissions above and configured development key material. Set `E2E_VENDOR_EMAIL`, `E2E_VENDOR_PASSWORD` and `E2E_DIGITAL_PRODUCT_ID` in the test process. From frontend, with both servers running: `WMPC_LICENSING_BROWSER=1 E2E_MODE=staging E2E_BASE_URL=http://127.0.0.1:3000 PLAYWRIGHT_SKIP_VIDEO=1 npx playwright test vendor-licensing.spec.ts --trace off`. This mode uses an existing server, not mocked routes. The test refuses non-local hosts and deliberately leaves retired revision history.

Paid changes, recurring/custom pricing, free enrollment, private download grants, reporting and production enablement remain pending. Next is the customer library and storefront disclosure/selection flow.

## Phase 7 — owner library, storefront and checkout

`/library/licenses` is linked from the digital library, account navigation, checkout confirmation and managed order details. Customers can search purchases, inspect the original revision and current independent entitlement decisions, reveal/copy a masked key after account step-up, authorize a software pairing, release installations, compare installed versions with release history and work with licensed technical tickets. Windels platform support stays independently accessible. The shared ticket component supports participant-scoped replies and private images, with seller-only status controls.

The product buy box and checkout share the same published terms, policy and environment disclosures. Only a revision preference (not acceptance or any secret) is stored in session storage. Checkout discovers managed items again; changing a plan clears acceptance. Entirely managed digital vendor groups need no shipping address or quote. Groups with physical goods keep normal delivery validation. The wallet flow is active in this UI; no new external payment method was enabled. Old product-detail cache entries are bypassed by a namespace version change. Purge downstream catalog caches before rollout. See [contracts](api.md).

### Local evidence

- A newly migrated **separate** PostgreSQL database `wmpc_license_e2e` (165 migrations), seeded users, isolated development Redis-compatible instance, actual API, Next and Chromium exercised customer login → active product → Agency plan → Buy now → acceptance invalidated on plan change → wallet payment → confirmation → owner details → actual password step-up → reveal → close → technical ticket. The first run caught an open cart overlay intercepting the checkbox. Checkout now closes it on entry. The subsequent run passed. The key matched the expected format and was absent from browser local/session storage. A database read confirmed a paid NGN 4,900 order, zero shipping, one purchase debit, one managed key, three rights and one linked ticket. No live funds or production products were involved.
- Reproduction: migrate and seed a fresh local `wmpc_license_e2e` database. With its `DATABASE_URL` explicitly exported and isolated Redis, run `WMPC_LICENSING_BROWSER=1 npx tsx scripts/pg-evidence/license-browser-fixture.ts` in backend. This opt-in fixture creates a test wallet, ledger credit, product and two published revisions; it is not a rollout script. Run the API against **that same test database** with isolated local signing/encryption configuration and Next on port 3000. Set `E2E_DIGITAL_PRODUCT_ID` from the fixture, `E2E_CUSTOMER_EMAIL` and `E2E_CUSTOMER_PASSWORD` to the disposable seed account. From frontend: `WMPC_CUSTOMER_LICENSE_E2E=wmpc_license_e2e E2E_MODE=staging E2E_BASE_URL=http://127.0.0.1:3000 PLAYWRIGHT_SKIP_VIDEO=1 npx playwright test customer-licensing.spec.ts --trace off --timeout=90000`. Do not record keys or use a remote target. Discard the test DB and cache after testing.
- Six isolated HTTP tests now cover anonymous published terms, explicit wrong tenant denial, order/customer search and cursors, owner-only purchased snapshots, redaction and retirement. The wider backend regression run passed 53 tests (12 DB-gated tests skipped), including replay acceptance checks for retired versus changed terms. 54 frontend cart/checkout regressions passed. Browser pairing, TOTP, clipboard OS permissions, mixed physical checkout, external gateway settlement, production scanners, scale and recovery remain unverified. Activation proof, concurrency and support image round trips were tested at HTTP level, not via a live software client.

Managed enrollment remains off by default. Do not enable it before private delivery, pricing/renewal and operational gates. To back out the UI, disable managed sales first, retain prior orders, receipts, keys and ownership APIs, and restore the prior UI without redirecting managed customers to public legacy downloads. Next: Phase 8 private delivery and download history.

## Phase 8 · Secure digital delivery and download management

Migration `20261213190000_license_delivery` adds forced-tenant delivery history. My Licenses → Downloads & updates shows channel, purchased release, compatibility, quota, deadline and history. Managed products cannot be retrieved through legacy library delivery. See [delivery contract](api.md).

Windels authenticates the signed manifest and checks authorization before storage I/O. It stages at most four 16 MiB packages per process, verifies bytes, then rechecks in a fresh tenant transaction under the license lock and a shared release lock. A conditional update and audit commit before sending bytes. Storage failures before claim do not spend quota. Interruptions after claim count; no automatic restoration. Disable new grants and exchanges to pause delivery; retain history, private objects, signing material and the owner library. Do not fall back to public storage.

- Local PostgreSQL + Redis-compatible HTTP suite: 9 passed, including one start from three competing consumes for one remaining slot, expired grants and delivery, retry, replay, damaged storage, withdrawal, refund, deactivation, principal binding, immutable history and isolation. Seven related regression suites: 67 passed.
- Chromium customer checkout on disposable `wmpc_license_e2e` (166 migrations) downloaded the exact expected bytes and showed Started after reload. Database check: paid order, pinned release, one consumed record, TEST_ONLY. For reproduction follow Phase 7 with `NODE_ENV=test`, local storage, no scanner, an isolated Ed25519 `LICENSE_MANIFEST_KEY_V1` shared by fixture and test API, and `WMPC_TEST_DELIVERY=1` for fixture and Playwright. Run `npx tsx scripts/pg-evidence/license-delivery-fixture.ts` after the product fixture, before purchase.
- Not verified: production bucket policy, live clamd, reverse-proxy buffering, interrupted transfer recovery or sustained load. Keep enrollment off. Next: Phase 9 paid renewals and add-ons.

## Phase 9 · One-time paid renewals and seat add-ons

Sellers can publish and retire optional usage, support, software update and slot prices alongside base terms. Customers can review the effect, tax, terms and one-time wallet total under My Licenses → Renewals & add-ons. A successful purchase updates the same key, leaves other rights and registrations intact and links to its order in payment history. Finite terms extend from the later of settlement and the prior end. Buying support, updates or slots never revives expired use or resets download quota. See the [contract](api.md) and [transaction model](database.md).

- Migrated local development and both disposable databases (167 migrations). The initial wallet integration could not see the uncommitted order. Fixed transaction propagation and exercised a forced rollback after the paid change, then retried with the same request ID. The isolated HTTP suite passed 10 tests including concurrent receipt replay, stale terms, duplicate offer rejection, insufficient funds, renewal before and after expiry, first update term, seat increase, publication retirement, payment reversal hold and both inventory projections. Nine additional backend suites passed 87 tests.
- Chromium seller test: saved, published, reloaded and retired a plan with support and slot prices on a local product with sales off. Customer test: on the disposable database, bought Agency, verified the release download, accepted an extra two slots and confirmed 0/7 after reload, then opened a technical case. PostgreSQL confirmed a NGN 500 paid order, valid debit proof, 5 → 7 on the same unit and zero newly issued units. For reproduction use the Phase 7 fixture with `WMPC_TEST_RENEWALS=1` on the Playwright command; Phase 8 delivery is independently opt-in.
- No live funds, recurring consent, automatic subscription billing, plan-to-plan upgrades, external gateway changes, partial-refund allocation or production enrollment. A reversed amendment holds the unit pending reconciliation. Before rollout test tax jurisdictions, reconciliation, payout, reversal races and capacity under load. To pause sales retire offers or stop new paid changes, retaining owner reads, payment checks and all receipts. Next: Phase 10 administration and moderation.

## Phase 10 · Administration and moderation

`/dashboard/admin/licensing` is accessible through the ADMIN and SUPER_ADMIN sidebar. Staff provide an explicit numeric tenant and case reason. The selected scope stays local to the console and takes precedence over the default tenant in storage. Changing tenant or case clears results. Permission checks run on each API request. No additional runtime permissions granted by the migration or seed. See [staff contract](api.md).

- `20261213210000_license_admin_index` adds a partial index on `(tenant_id, id DESC)` for managed inventory. Applied to all three local databases (168 migrations). Use the normal staging lock-budget review before deploying to a populated table.
- 11 licensing tests passed on isolated PostgreSQL and a Redis-compatible test service. Staff assertions include a read-only reviewer, missing tenant or case reason, cross-tenant access, refund visibility and blocked reinstatement, amendment search, targeted reset with stale/replayed receipts, continued access for the other installation, complimentary support and sanitized audit metadata. Nine other backend suites passed 87 tests.
- Real Chromium against the Phase 9 local fixture: searched Studio Tools as a seeded SUPER_ADMIN, inspected verified payments, suspended then reinstated the license, verified both notes in audit history and checked the queue at 390 px. Database confirmed two consecutive changes and no remaining suspension. After a disposable customer purchase, run `WMPC_ADMIN_LICENSE_E2E=wmpc_license_e2e E2E_MODE=staging E2E_BASE_URL=http://127.0.0.1:3000 PLAYWRIGHT_SKIP_VIDEO=1 npx playwright test admin-licensing.spec.ts --trace off --timeout=90000` from frontend with `E2E_SUPER_EMAIL` and `E2E_SUPER_PASSWORD` supplied only for that local fixture. Never point it at live accounts.
- No automatic refunds, payment edits, cross-tenant totals, support thread access or separate escalation/approval queue. Finance retains reconciliation ownership. Staff access review, log retention, real dispute handling, production capacity and deployment remain gated. Next: Phase 11 notifications and analytics.

## Phase 11 · Notifications and analytics

The worker checks due outbox jobs every minute (up to 40 claims per active tenant per sweep). Buyer messages cover issuance, registration changes, paid amendments, support extensions, suspension, reinstatement, revocation, stable releases and each finite right at 30/7/1 days and expiry. Stale deadlines, elapsed reminder windows, invalid coverage and withdrawn releases are skipped. Sellers receive activation, paid change, technical ticket and burst alerts (at least five recorded activation denials for the same license in a fixed ten-minute window). The customer notification center and bell use the existing account inbox. See [worker semantics](database.md) and [report definitions](api.md).

The seller Analytics tab scopes results to the selected product. Admin → License management → View analytics scopes results to the selected tenant, independently of the inventory query. Both require the report permission. No global role grants added. The migration was applied to all three local databases (169 migrations).

- 12 isolated licensing tests passed, including simultaneous outbox workers, simulated SMTP failure/retry with one inbox entry, opted-out seller, changed deadline suppression, actual expiry, duplicate release suppression, withdrawal, refunded amendment exclusion and report isolation. 101 tests passed across 12 other backend suites, including worker scheduling and notification regressions.
- Chromium checked admin analytics on the disposable paid fixture, then suspension and reinstatement. Running `sweepLicenseNotices()` in that isolated API environment with SMTP disabled produced two inbox rows. The customer opened the reinstatement notice and navigated to My Licenses. To repeat, run the Phase 10 browser flow, dispatch due notices in that same disposable backend, then run the customer spec with `WMPC_TEST_LICENSE_INBOX=wmpc_license_e2e` and `-g 'dispatched license notice'` using the Phase 7 local browser settings. Seller analytics was checked separately on the local sales-off product with a temporary `licensing:report` permission, removed after testing (`WMPC_TEST_REPORTS=1` on the seller spec).
- Not verified: live SMTP, production throughput, large audience recovery or database query plans at scale. No locale-specific copy, historical daily rollups or exports yet. Keep SMTP and managed sales disabled until operational approval. Next: Phase 12 comprehensive testing.

## Phase 12 · Local regression and contention testing

**Decision: keep managed sales off.** The implemented lifecycle passed the targeted local checks below. This is not a production capacity result or a sign-off on the entire [release matrix](README.md).

### Reproduced defects and regression checks

- A renewal priced against a valid unit could wait on the wallet, then charge after an escrow refund committed. The test holds a real approved amendment refund open, verifies a competing transaction is waiting via `pg_blocking_pids`, then commits. Before the fix the renewal returned `PAID`. Purchase now locks the owner wallet **before** reading unit/payment evidence in a separate READ COMMITTED statement. The waiter returns `REQUOTE_REQUIRED`, duplicate approval fails, balance goes from 30 to 55 with exactly one refund credit, four paid change records remain and the unit is held. This covers the wallet-credit path, not every gateway dispute ordering.
- A competing consumer could read an unused grant before waiting on the unit, then hit quota validation instead of replay (422). Consumption now rechecks `consumed_at` under the lock; the guarded write remains in place. A losing replay reaching validation returns 409, not a second package.
- Separate tests cover concurrent matching targets, revocation, six simultaneous settlement attempts per payment method (wallet and fixture Paystack), two units/six rights and no double financial effect. A forked worker exits after inbox commit but before mail; after simulated lease expiry two dispatchers recover one inbox entry and one mock send. This does not guarantee exactly-once email after SMTP acceptance.

### Repeat locally

Use Node 22, the generated Prisma client, **disposable** loopback PostgreSQL with all migrations (170 after compatibility) and runtime role, a dedicated real Redis instance (tested 6.2.14) and test-only private files. From `backend`, set `DATABASE_URL` to the disposable database at `127.0.0.1` named `wmpc_license_test`, not the marketplace. Never point these tests at shared infrastructure.

```sh
NODE_ENV=test REDIS_URL=redis://127.0.0.1:6381 WMPC_ACTIVATION_DB_TESTS=1 WMPC_LICENSE_RACES=1 \
  npx vitest run tests/licenseActivation.test.ts
```

2026-12-13 08:50:33 UTC, working tree based on `1934643`, 18/18 passed. Two loopback Express processes share PostgreSQL, Redis and storage. Each seat scenario uses one license, ten pairing candidates and a final single-use download. Each row is a barrier of 100 HTTP requests. `LICENSE_RACE` logs include **all** responses, including throttles; times are client milliseconds.

| Burst | Success | 409 | 429 | 503 DELIVERY_BUSY | p50 / p95 / p99 |
|---|---:|---:|---:|---:|---|
| Activate, 1 seat | 1 | 29 | 70 | 0 | 269 / 1106 / 1121 |
| Consume, 1 seat | 1 | 3 | 90 | 6 | 263 / 571 / 642 |
| Activate, 5 seats | 5 | 25 | 70 | 0 | 271 / 1125 / 1134 |
| Consume, 5 seats | 1 | 5 | 90 | 4 | 271 / 596 / 665 |

Both runs ended with exactly the allowed seats and one download start per unit. The high rejection rate and activation p95 above 400 ms preclude a throughput claim. These are hot-unit bursts, not the proposed staging workload.

### Other checks and gaps

- 101/101 in 12 backend regression suites (`WMPC_LICENSE_DB_TESTS=1` on the separate seeded development fixture), 19/19 in payment verification/webhook/settlement and notification queue/discard suites (`WMPC_RUN_DB_TESTS=1`, `--maxWorkers=1`, separate migrated `wmpc_suite`, real Redis), 64/64 in seven frontend checkout, cart and notification suites. Scoped backend TypeScript and ESLint, OpenAPI, routes, capability matrix, freeze and diff checks passed.
- Four Chromium flows passed using the earlier phase instructions: seller terms on the sales-off fixture; customer checkout with delivery and renewal flags, case creation, private inbox navigation and staff moderation on the isolated paid fixture. Staff navigation timed out once on the memory-constrained dev server; unchanged rerun passed after restarting Next. Review the API listener-count warning and pg concurrent-query deprecation before staging.
- Still required: real provider sandbox callbacks and dispute ordering, direct restricted-role coverage review, production-like scanner/private bucket and SMTP, worker failure after mail acceptance, larger recovery and the 1M-unit staging workload with raw latency, pool, queue and query-plan evidence. Split tender, free/bundle/auction issuance, recurring billing, upgrades, external amendments and automatic partial reversals are not certified managed flows. Phase 13 should start with deployment preparation, not live enablement.

## Phase 13 · Deployment preparation

**Local preparation only; no staging or production authorization.** See the [deployment runbook](deployment.md). New managed checkout and wallet changes require an explicit tenant/product/channel allowlist. The development preview remains closed. For the Phase 7–12 browser purchase flows, now set the fixture API allowlist as described in the runbook; the seller-only flow needs no rule. No schema change or legacy conversion in this phase.

- 2026-12-13: 10 rollout/config tests, 5 licensing tests (including seeded wallet and fixture Paystack settlement after pause), and 18 isolated licensing tests passed. The paused catalog still identified managed products, new quotes disappeared, a previously valid quote failed and a completed amendment replayed. The extra amendment checks use the same validated service input in a scoped transaction to stay within the existing ten-write HTTP budget. No rate limits relaxed.
- Local PostgreSQL 17 all-table drill from the quiescent browser fixture to `wmpc_drill`: **894/894** application tables matched counts and checksums. Both copies passed the 11-migration schema check. Runtime-role health reported 4 units, no paid order gaps, duplicate ordinals, invalid rights or excess seats. Both copies correctly flagged six notices overdue by more than five minutes. Running the existing dispatcher with mail disabled on the isolated source cleared the backlog; the restored copy was not dispatched. Unknown tenant returned nonzero.
- The restored fixture passed owner eligibility checks for four units and verified the signed manifest and bytes of one existing local TEST_ONLY package. Removing the signing key made the check fail. This did not restore private objects or keys from a backup, verify sequence recovery, or measure production RPO/RTO. An unconfigured production preflight failed closed as intended.
- Next gate: approved isolated staging environment, external dependency and provider tests, independent recovery drill, monitored load test and owner sign-off. No live sales, SMTP, backfill or deployment enabled.

## Staging validation preparation · dependency contracts and evidence review

**Status: blocked for hosted validation.** No approved staging target or external provider reports were available here. No remote deployment, hosted load, live storage, payment or mail operation was run. The [offline review procedure](deployment.md#staging-evidence-review-offline) describes the required artifacts and measurements.

- 2026-12-13: local protocol tests used the actual S3 SDK, clamd INSTREAM client and Nodemailer with in-memory HTTP/TCP peers bound to loopback. Verified multi-chunk release and support bytes, checksum and encryption request headers, private caching, digest and length mismatch denial, bucket separation, SMTP temporary rejection then one acceptance. These peers are not S3, ClamAV or a production SMTP service.
- Before the fix two malformed scanner replies were accepted as clean. The shared client now accepts only one exact clean verdict, bounds reply length and returns generic scanner errors. Rejected and ambiguous samples produced no storage writes. The provider harness no longer accepts a disabled development scanner as a clean scan or substitutes a scanner failure for a positive detection. Two child-process checks exercised that harness with loopback services.
- 68 tests passed across eight dependency, evidence, provider, upload, template and rollout suites. The separate 18-test PostgreSQL/Redis licensing suite passed. Scoped TypeScript and lint checks passed. The offline review command returned `BLOCKED` without a real staging bundle. The positive review test uses synthetic temporary reports only and cannot authorize a release.

## Expanded scope · Wave A, first delivery

The [expanded specification](expansion.md) covers eight coordinated engines, 15 additional systems and five marketplace capabilities. This first delivery covered the initial Update Center slice. Existing managed contracts, price matching, sales pause and legacy library behavior remain in force. No new page route, API operation or schema migration.

The Digital Library and My Licenses now link to `/library/licenses?view=updates`. An optional projection on the existing scoped inventory returns a stable release summary in one list query. It does not lock every license or grant access. The owner opens the existing Downloads & updates controls for the selected unit. Coverage dates describe the contract, not download eligibility. Temporarily paused sales do not hide purchased releases.

Local verification: 19/19 disposable PostgreSQL and Redis licensing tests, including the new Update Center test (owner and tenant scope, cursor, search, stable vs beta, scheduled releases, withdrawal fallback, refund hold and denied update without coverage). Chromium at 390px verified navigation, filtering and return from release history with zero download POSTs on the isolated paid fixture. To repeat the browser check use Phase 8's existing paid fixture and customer login settings, `WMPC_UPDATE_CENTER_E2E=wmpc_license_e2e` and `-g 'Update Center opens'` on the customer licensing spec; no purchase or sales rule is needed. Hosted validation remains blocked as documented above.

## Expanded scope · Wave A, product compatibility

Implemented seller requirements on managed software releases, pre-purchase disclosure on the product and checkout, Update Center and per-version history, plus an opt-in local comparison tool. The latest visible stable release provides the editor defaults. Declarations are seller-reported, not independently verified or a new grant condition. The product's minimum installed version remains separate. See the [API contract](api.md#product-compatibility) and [migration notes](database.md#release-compatibility-snapshots).

Local checks on 2026-12-13: migration 170 applied to the development and two isolated licensing databases. 20 PostgreSQL/Redis licensing tests, 44 backend regression/validation tests, 64 frontend tests and one Chromium walkthrough passed. The walkthrough created a test release, checked template reuse and storefront comparison, then withdrew the release. The first attempt encountered the expected missing seller read permission; the isolated role temporarily received read and release for the test, both removed afterward. No production changes or grants. To repeat use the Phase 8 disposable browser API with its test signer, local test storage, the fixture-only wallet allowlist, seller credentials, `licensing:read` and `licensing:release`, and the existing browser settings. Run `WMPC_COMPATIBILITY_E2E=wmpc_license_e2e npx playwright test compatibility-licensing.spec.ts --trace off --timeout=95000` in frontend. Do not use the development storefront or a hosted target.

Next: product installation documentation, then technical support ratings. Hosted certification and live sales remain blocked.

### 2026-12-13 · Wave A product installation documentation (local only)

All five article types in Vendor → Products → Licensing → Documentation. Public product pages and legacy library cards request guides on demand. Managed buyers use My Licenses → Documentation. See [scope and remaining gates](expansion.md) and [API](api.md).

- Local migration through 171 on dev, activation, disposable browser and suite databases; schema checker clean on dev and browser. No hosted migration or restore rehearsal for this table.
- 22 activation/commerce HTTP tests including competing revisions, replay, immutable content, audience/tenant/owner boundaries, expired support, refund, numeric upper bound, archived legacy access and revocation; 113 backend regressions including guide validation; 19 separate database tests passed. Scoped TypeScript and source lint clean.
- Full frontend run: 3,233 passed, four failed on inventory, footer copy and the email verification route. Classified the token link as excluded, pinned licensing page categories and registered translated footer copy. All five affected suites passed on rerun (179 tests); not a second full run. Chromium passed draft/preview/publish, escaped HTML-like text, keyboard reading and retirement on the isolated fixture. An initial ambiguous selector and a cold compile timeout were resolved; both test publications retired and temporary seller grants removed.
- OpenAPI, route inventory and capability checks current. Feature freeze **blocked** pending [owner review](../ops/owner-tickets/FF-2026-12-13-licensing.md). No production or staging authorization. Next planned slice: verified technical support ratings.

### 2026-12-13 · Wave A technical support ratings (local only)

My Licenses → Support → resolved ticket: four separate 1–5 scores and an optional private note. Product page and seller Support tickets show aggregate scores and measured reply time only above privacy thresholds. Staff review private notes in the tenant-scoped licensing console; one appeal goes to another reviewer. See [API and data policy](api.md) and [expansion limits](expansion.md).

- Local migration 172 on dev, activation, suite and disposable browser databases. Prisma client generation valid (896 models); dev and browser schema checks passed. No hosted migration or restore proof.
- 25 isolated licensing tests passed, including the three new rating scenarios: simultaneous create with replay, wrong actor, reopening, confirmed resolution vs direct closure, four vs five buyers, measured response, separate review and appeal, audit privacy, fixed edit deadline and refund denial. 113 focused backend regressions, 19 separate DB tests, 153 frontend tests and one Chromium journey passed. The browser used a 390px buyer and separate seller, resolving a new synthetic case, rating, editing and verifying private note isolation. Removed both temporary seller grants. No live purchases or provider calls required.
- Scoped TypeScript, ESLint, OpenAPI generation, route inventory, capability matrix and whitespace checks passed. [Feature freeze remains blocked](../ops/owner-tickets/FF-2026-12-13-licensing.md). No independent privacy sign-off or staging/production authorization. Next: Wave B line-level financial reconciliation before independent package changes.

### 2026-12-13 · Wave B refund and cancellation reconciliation (local first slice)

- Added [payment review and unit allocation](api.md), [database checks](database.md) and [default-off writer controls](deployment.md). Reuses the existing refund and escrow records. No provider calls, new money transfers, production grants or automatic package changes.
- Migration 173 applied locally on dev, activation, disposable browser and suite databases. Schema check passed on dev and browser. Health passed on dev (zero units); the four-unit disposable browser fixture initially blocked on two overdue notifications, then passed after local dispatch with email disabled. Both had zero pending cancellations and review units.
- 29 isolated licensing tests passed, including a two-worker full escrow refund (one customer credit, two revoked units and four notices), a two-unit race for one synthetic partial credit (one winner, one still usable), ambiguous terminal partial evidence, and paid cancellation with an independent staff hold. 155 backend regressions, 19 further database checks and 175 frontend tests passed. These include component tests of the confirmation and disabled paths; no new live browser refund or provider exercise. Scoped TypeScript, ESLint, OpenAPI, route inventory and whitespace checks passed.
- Feature freeze still blocked pending [owner review](../ops/owner-tickets/FF-2026-12-13-licensing.md). The existing refund service still processes whole orders; the partial path reconciles pre-existing evidence, not a new partial payout API. No guessed allocations for mixed taxes, discounts, terminal partial escrow, multiple full-credit fragments or external provider events. Next: separate dispute holds with guarded release, followed by package pricing and upgrade quotes.

### 2026-12-13 · Wave B dispute-related entitlement holds (local first slice)

- Reused the existing order dispute, license history, admin action and payment routes, notice outbox and staff console. Added independent release and a Disputed inventory filter. No new pages, routers, models, operations or role grants. See [contract](api.md), [storage](database.md) and [deployment](deployment.md). This is not the planned dedicated access dispute and appeal portal.
- Applied migration 174 locally on dev, activation, disposable browser and suite databases. Schema and health checks clean on dev and browser after local notification dispatch, no outstanding dispute holds. No hosted migrations or external approvals.
- 32 isolated licensing tests passed, including competing hold requests, pause/replay, reviewer separation, sibling isolation, pre-hold grant invalidation, signed checks, base and amendment holds on one unit, concurrent restrictions and release after a real local escrow refund. 155 backend regressions, 19 additional DB checks and 178 frontend tests passed. One isolated Chromium regression passed for the staff filter, reporting, payment view and suspension/reinstatement. The two-person hold workflow was tested over HTTP and in components, not using two browser logins. Scoped TypeScript, lint, OpenAPI, route inventory and whitespace checks passed.
- The writer remains off. Existing [feature-freeze review](../ops/owner-tickets/FF-2026-12-13-licensing.md), staging and independent policy/security acceptance remain outstanding. Next: independently priced packages and checkout line identity, then upgrade quotes.

### 2026-12-13 · Wave B fixed-price package pilot (local, off)

- Seller package pricing, comparison, selected subtotal, revision-specific cart operations, checkout acceptance, server repricing and immutable order-item binding. NGN wallet only. No new route, service, model or page. Migration 175 applied locally to development and three disposable databases.
- 511 distinct targeted checks passed: 33 PostgreSQL/Redis licensing scenarios, 191 backend checks (including both seeded legacy settlement cases rerun against the correct development DB), 19 database regressions and 268 frontend tests. Scoped TypeScript, frontend lint, schema guards, development tenant health and diff whitespace passed. No live payment or package browser certification.
- Verified ₦49 × 1 + ₦79.50 × 2 = ₦208, three units, wrong-package credit rejection, exact second-unit allocation, stale listing and retired revision rejection, and replay after retirement and gate removal. Full parallel publication stress, non-NGN and external providers, negotiated quotes, upgrades and complex refund allocations remain outstanding. Feature freeze and sales hold remain in effect.

### 2026-12-13 · Wave B one-step upgrades (local, off)

- Added opt-in source revision selection, price-difference quotes and explicit review under My Licenses → Renewals, upgrades & add-ons. The upgrade uses the existing paid amendment, report, notice and entitlement paths. Migration 176 applied on all four local databases. No new model, service, page or route.
- Observed a ₦49 → ₦79.50 offer, rejected stale acceptance after seller repricing and prior paid changes, then accepted the ₦80 target for ₦31 before applicable tax. Two competing requests produced one upgrade and one debit. Replay succeeded with the gate closed. The original installation, two extra slots and longer renewed support survived; the resulting cap was seven. Retirement preserved rights; a simulated reversed order stopped use pending review.
- 515 targeted tests passed: 34 isolated licensing scenarios, 192 backend regressions, 19 database checks and 270 frontend tests. Scoped TypeScript, frontend lint, development schema/health and whitespace checks passed. No browser upgrade certification or live transactions. Feature freeze, independent review, staging, provider and financial reversal gates remain outstanding.

### 2026-12-13 · Wave C owner key replacement (local, off)

- Added signed-in, email-verified owner replacement in My Licenses. Separate license-bound step-up, explicit disconnect consent, 24-hour cooldown, one transaction, buyer notice and audit. New `POST /me/licenses/{id}/rotate` under the licensing prefix. No migration. Lost-account proof review and ownership changes remain separate work.
- 527 targeted tests passed: 35 isolated licensing scenarios, 193 backend regressions, 27 database/identity tests and 272 frontend tests. Covered rollback, competing requests, replay after pause, old reveal approval, old key, activation, pending pairing, unconsumed download and quota preservation. Component checks covered verification failure, double-click prevention and no automatic reveal. Scoped TypeScript, frontend lint, OpenAPI consistency, development schema and health checks passed. No hosted browser, SMTP or production certification.
- Feature freeze remains blocked pending [owner review](../ops/owner-tickets/FF-2026-12-13-licensing.md); no rollout or sales authorization.

### 2026-12-13 · Wave C proof-of-purchase review (local, off)

- Added a support handoff from password help and two-person review under the existing staff Payments and Actions endpoints. Migration 177 applied to four local databases. No new page, service, model or path. Lost-channel exceptions, identity restoration, ownership ledger and transfers remain separate work.
- 532 targeted tests passed: 38 isolated licensing scenarios, 193 backend, 27 database/identity and 274 frontend. Cases include mismatched proof and receipt, expired evidence, refund after opening, competing decisions, reviewer separation, replay after pause and unchanged owner access. Verification records were fixtures, not live email delivery. Scoped TypeScript, frontend lint, OpenAPI consistency, schema guards, development tenant health and diff checks passed. No production approval; feature freeze still pending owner review.

### 2026-12-13 · Wave C original ownership (local)

- Migration 178 applied on four local databases. Added read-only ISSUE history, ownership checks, epoch pins and customer/staff panels. No additional route or mutable owner store. Only the original purchaser can hold a unit. Enterprise seats, delegation and transfers are not enabled.
- 535 targeted tests passed: 39 licensing scenarios including concurrent requests, 193 backend regressions, 27 database/identity and 276 frontend tests. Verified multi-unit wallet and gateway issuance, tenant isolation, immutable history, invalid epochs, role-specific responses and retention of history under payment hold. Scoped TypeScript, frontend lint, schema, OpenAPI and diff checks passed. Fixture tenant: four units, zero ownership gaps. No new restore drill or production approval. Feature freeze remains blocked.

### 2026-12-13 · Wave C team status seats (local, off)

- Migration 179 applied to four local databases. A verified original buyer who is the configured organization owner can reserve, release and reassign read-only status seats. Existing members accept or decline in My Licenses. No new account enrollment, email delivery, organization-owned checkout, transfer, installation delegation or billing access.
- 540 targeted tests passed: 40 licensing scenarios, 193 backend regressions, 27 database/identity tests and 280 frontend tests. The team case also passed on rerun with expired history and active revocation. Tested last-seat contention, retry, hold, directory removal and read-only projections. Scoped TypeScript, frontend lint, schema, fixture health, OpenAPI consistency and diff checks passed. Feature freeze still blocked; no production approval.

### 2026-12-13 · Wave C technical administrator (local, off)

- Migration 180 applied on four local databases. Added separate opt-in, explicit scoped acceptance and confirmed disconnect for staging and localhost only. No change to production bindings, billing, ownership or organization checkout. Scope is based on the recorded environment, not an independent deployment check.
- 544 targeted tests passed: 41 licensing scenarios, 193 backend regressions, 27 database/identity and 283 frontend tests. Verified permission withdrawal, consent, retry, production pairing preservation and disconnect. Re-ran the technical case with a paused gate and database scope mismatch. Scoped TypeScript, frontend lint, OpenAPI, capability matrix, local schema and fixture health passed. Feature freeze remains blocked pending owner review.

### 2026-12-13 · Wave C organization inventory and billing review (local, off)

- Migration 181 applied to four local databases. Up to eight configured units share one organization reservation limit. A separately accepted billing reviewer can read unit price and aggregate paid changes, not pay or administer installations. Original payer and holder are unchanged. Organization-owned checkout, durable negotiated agreements and transfers remain future work.
- 548 targeted tests passed: 42 licensing scenarios, 193 backend regressions, 27 database/identity and 286 frontend tests. Verified the cross-unit last-seat race, reassignment, configuration mismatch, actual paid add-on totals, role separation and privacy. Scoped TypeScript, frontend lint, schema, fixture health, OpenAPI and capability matrix checks passed. Production and merge still blocked by feature freeze.

### 2026-12-13 · Wave C private enterprise quotes (local, off)

- Migration 182 applied to four local databases. Added seller offers and withdrawal, owner review and acceptance/decline, private negotiated prices, team limits, expiry and persistent decisions. No checkout, debit, organization-owned issuance or transfer.
- 552 targeted tests passed: 43 licensing scenarios, 193 backend regressions, 27 database/identity and 289 frontend. Verified concurrent withdrawal vs acceptance, retry, deadline, retired revision, directory role loss, tenant scoping, immutable terms and no extra order or key. Scoped TypeScript, frontend lint, schema, fixture health, OpenAPI, capability matrix and diff checks passed. Freeze remains blocked; no production authorization.

### Wave C — organization checkout (local only)

Migration 183 and explicit wallet approval delivered. 44 activation/API, 27 database, 193 commerce and 291 frontend tests passed (555 total). A gallery assertion failed in parallel and passed in the full serial rerun. Focused checkout rerun passed after adding release/revision locks and directory checks. Schema, tenant health, OpenAPI and capability checks passed. Freeze remains blocked.

### Wave C — reversible seat stewardship (local only)

Migration 184 applied to four local databases. 44 activation/API and 20 related UI tests passed, including explicit consent, restricted directory and revocation. Scoped type checks, UI lint, schema, tenant health, OpenAPI and capability checks passed. Production freeze remains blocked. No reassignment of ownership or replacement of the original operator.

### Wave C — organization operator succession (local only)

Migration 185 applied on four local databases. Verified nomination, cancellation, license-specific reauthentication, refund hold, concurrent acceptance, replay, key replacement, payer isolation and successor support and download access. 45 licensing API, 28 database, 193 commerce and 296 frontend tests passed (562 total). Scoped TypeScript, frontend lint, schema, health, OpenAPI and capability checks passed. Freeze remains blocked. One eligible organization unit only; no change of holder.

### Wave C — personal license transfers V1 (local only)

Migrations 186–187 applied to four local databases. Verified recipient matching, license-specific step-up, 30-day eligibility, withdrawal vs acceptance, duplicate acceptance and replay, stale usage rejection, previous holder and installation denial, new key activation, remaining download quota, coverage deadlines, invoice privacy and later refund suspension. 48 licensing API, 29 identity/database, 193 commerce and 300 frontend tests passed (570 total). Scoped TypeScript, frontend lint, schema, health, OpenAPI and capability checks passed. Feature freeze remains blocked. No production activation.

### Wave D — licensing developer portal (development preview)

The developer portal, general API reference and site catalogue link to `/developer/licensing/v1`. The page documents identities, activation and release, request signing, renewals, update checks, downloads, recovery and unsupported functionality. No entered credentials, executable network console or seller content. The local simulator uses `installationUse` from `sdk/typescript/src/licensing.ts` with synthetic response excerpts. It interprets fresh installation responses only; it is neither proof verification nor offline authorization.

From `backend`, run `npm run licensing-guide:generate` after reviewing changes to the explicit list or helper. `npm run licensing-guide:check` verifies operation IDs, paths, verbs, auth alternatives, success statuses, deprecation and byte parity, compiles the TypeScript SDK and tests the POST examples against the server validators. Review narrative, response excerpts and signing templates manually when the protocol changes. For a deprecation, remove the affected example and add a warning, migration steps and changelog entry before republishing. Never copy the internal portal or full OpenAPI inventory into the frontend. The general 29-operation API download remains separate.

The five generic generated clients now describe installation-only versus dual authentication and handle query arguments. Their generic transport does not implement the licensing signing profile. For the dedicated licensing clients see the next checkpoint. External webhook delivery and offline validation are not shipped here. No new database change, API operation, enrollment or production approval.

### Wave D — online installation clients (development preview)

`InstallationClient` is hand-written for TypeScript, PHP/WordPress, Python, Java and .NET. The [integration notes](../../sdk/licensing/README.md) cover platform key storage, owner approval, independent rights, retry limits, package verification and compatibility. Examples are projected into `/developer/licensing/v1#sdk`. The clients use the existing installation endpoints and fixed download paths. They do not add an owner-login flow, store a private key, execute a package or issue offline rights.

After `bash sdk/licensing/prepare.sh`, `npm run licensing-sdk:check` in `backend` runs five clients against the same cases (40 initially, 46 with linked recovery), including mismatched identities, identical activation retries with fresh signatures, denial versus outage, scope mismatches, untrusted manifests, and damaged packages. The verifier and Zod schemas are real; the HTTP exchanges and nonce store are simulated. Local interoperability used Node 22, PHP 8.3 WebAssembly with sodium_compat, Python 3.11 with cryptography, Java 17 with Eclipse compiler and Gson, and Roslyn on CoreCLR 10 with libsodium. CI targets native PHP and .NET 8; the local check does not certify those environments. Compilation exposed a pre-existing C# keyword collision for `{ref}` parameters, now escaped as `@ref` by the generator. Native cURL, a real WordPress host and live TLS are separate acceptance checks. No migration, API inventory or rollout change.

### Wave D — external webhook pilot (development/test only)

One approved and verified HTTPS receiver per seller and managed product, six explicit change kinds, independently derived Ed25519 keys, rotation, disable, paged history, exhausted jobs and bounded audited replay. No buyer notifications or gift-card endpoints repurposed. See [API](api.md#external-licensing-webhooks-v1-developmenttest) and [runbook](deployment.md#external-webhook-pilot-v1). The developer guide includes the compiled TypeScript verifier. PostgreSQL/Redis fixtures exercise the trigger, concurrent workers, challenge rejection, signed responses, stale and tampered messages, duplicate IDs, out-of-order sequence, scope withdrawal, tenant isolation, retry exhaustion and late acknowledgements. The transport is simulated, not a live endpoint certification. Offline leases and production rollout remain blocked.

### Wave E1 — opt-in monthly wallet support

Local individual NGN pilot only. Separate authorization and cancellation in My Licenses, immutable consent, inbox scheduling, bounded retries and verified settlement through existing wallet amendments. Disposable PostgreSQL tests cover scope, replay, cancellation racing payment, two workers, refunds, price changes, insufficient funds, expiry, tenant isolation and settlement guards. Due scenarios seed previously notified cycles; no real-time month-long or provider run. See [API](api.md) and [controls](deployment.md). White-label presentation remains separate; no production or offline licensing approval.

### Wave E2 — enterprise branding pilot

Development/test-only seller resources on managed buyer documentation. Seller revisions, normalized PNGs, contrast and host validation, localized labels, staff review, separate publication, rollback and default restoration. Tested with disposable PostgreSQL and Redis, including competing reviews, tenant boundaries, grant withdrawal, stale reset, immutable content and unchanged rights. See [API](api.md) and [operator controls](deployment.md). This is not a storefront rebrand, public catalog change or production approval.

### Wave F1 — advisory compliance review

Implemented personal usage declarations, purchase-pinned comparisons, scoped staff queue, findings, remediation, temporary exceptions and independent appeals. Disposable PostgreSQL tests cover concurrent decisions, replay, publication of replacement terms, permission isolation, immutable evidence and unchanged rights. Deadline behavior is also tested with a fixed clock. See [API](api.md) and [rehearsal](deployment.md). No automated enforcement, risk scoring, new production grants or approval for broader reporting.

### Wave F2 — advisory activity indicators

Staff-initiated aggregate review, separate scoped queue, internal dismissal, owner notification and independent appeal. No automated enforcement or population scan. One of five deliberately constructed legitimate scenarios (a rapid migration) prompted review; this is a regression fixture, **not** a real-world false-positive estimate. Database tests cover reset provenance, staging exclusion, stale decisions, competing appeal outcomes, isolation, immutable records and unchanged license rights. See [API](api.md) and [rehearsal](deployment.md).

### Wave F3 — historical product reporting

Added development/test daily observations to the existing audited reports, with production-installation adoption, notified monthly support outcomes, reply performance and single-line wallet sales. The [contract](api.md) distinguishes observed, live and restated data. See [capture rehearsal](deployment.md). Full customer churn, provider chargebacks, independent settlement reconciliation, production-scale performance evidence and controlled exports remain open.

### Wave F4 — controlled exports and settlement reconciliation

Existing seller/staff reports now compare allocated wallet purchases with internal settlement, transfer and seller debit evidence. An independently gated JSON download records the exact file digest before release. No new endpoint, page, database object, production grant or financial write. See [contract](api.md), [evidence](database.md) and [rehearsal](deployment.md). Independent finance acceptance, provider chargebacks, broader allocation coverage and production-scale measurements remain outstanding.

### Cross-wave readiness · 13 December 2026

[Local readiness report](readiness.md): 376 selected tests passed; 904 application tables matched in the disposable restore. The shared health contract now accepts current probe fields and rejects stale or inconsistent evidence. No production approval. The feature freeze and staging gates remain blocked.

### Resilience follow-up · 13 December 2026

[Duplicate-grant admission and populated restore results](readiness.md#download-resilience-follow-up): same-grant contention no longer takes multiple package slots in one process. Both local 100-request download bursts returned one success, nine conflicts, 90 throttles and no 503s. The second drill matched 904 tables and checked nine populated categories. A deterministic [offline workload plan](deployment.md#offline-workload-rehearsal) is available. Hosted measurements, external recovery and production approval remain outstanding.

### Operational checks · 13 December 2026

[Queue health and sequence recovery](readiness.md#queue-health-and-sequence-recovery): 217 selected backend tests passed. The combined read-only command checks tenant and product scope, current preflight and captured evidence. The disposable restore drill now checks owned sequences and advanced 49 lagging sequences in its fresh target. Production remains blocked; no migration, worker enablement or limit increase.

### Incident automation · 13 December 2026

[Stateful licensing alerts](deployment.md#stateful-licensing-alerts) now emit per-tenant incident transitions and active state from the read-only health probe. Duplicate checks do not repeatedly open incidents. Persistent warnings escalate and recovery requires a clean observation window. The command does not install a scheduler, send notifications or change licensing records. See [verification and outstanding staging checks](readiness.md#alert-automation).

### Monitoring integration · 13 December 2026

[Aggregate monitoring](../ops/observability-runbook.md#licensing-monitoring-overlay) connects the existing licensing checkpoints to Node Exporter, Prometheus, Grafana and Alertmanager without adding API routes. The synthetic loopback drill requires a firing and resolved webhook receipt. [Local validation](readiness.md#monitoring-integration) passed for the exporter and configuration; the native drill remains unverified. No scheduler, hosted receiver or deployment was enabled.

### Monitoring CI · 13 December 2026

The independent `license-monitoring` job now gates release on configuration checks, dashboard and Prometheus rule tests, and loopback firing and recovery receipts. [Local validation](readiness.md#ci-monitoring-gate) covered the clean install, workflow and receipt filter. Native evaluation and hosted delivery evidence remain outstanding.

### Historical migrations and owner review · 13 December 2026

The [migration contract](release-candidate.md#migration-verification) separates applied SQL from the current projection. Both checks passed on local artifacts and the existing disposable database. No SQL was applied or rewritten. The [owner ticket](../ops/owner-tickets/FF-2026-12-13-licensing.md) now itemizes six pending decisions. Freeze limits, rollout authority and production status remain unchanged.

### Global foundation · historical terms inventory · 13 December 2026

The [architecture addendum](global-architecture.md) now has a [read-only contract inventory](deployment.md#historical-contract-inventory). Fresh loopback PostgreSQL 17.10 replayed the full 193-migration chain. The independent contract check matched 10,441 physical columns and the licensing schema preflight passed. No new SQL, policy writers or consent backfill. This is an empty-database rehearsal, **not** an upgrade of customer data.

Local selection: **16 files, 209 tests passed, none skipped** with disposable database fixtures, the development Redis-compatible process and two-process contention enabled. Coverage included the actual enterprise acceptance and wallet redemption routes, a two-unit package, seller revision retirement, original buyer history through the API, denied third-party history, empty and invisible tenants, and detection of an incomplete order. Invalid prices/links and digests require investigation, not automatic enforcement. These fixtures are synthetic, not a census of real customers.

The inventory separates an accepted enterprise offer from a matching package quote and a revision-only record. None supplies a new rendered agreement receipt. Still open: scoped freeze decisions, hosted CI, upgrade rehearsal on an approved clone, policy review and explicit purchase-time acceptance evidence. Production remains blocked.

### Personal checkout receipts · 13 December 2026

[Personal acceptance V1](api.md#personal-checkout-acceptance--local-implementation) is implemented locally for managed personal and fixed-package checkout. It adds no model, service, route or page. The original payer can view a separate purchase record in My Licenses while authorized, including after an upgrade. Organization approval remains on its existing agreement path. No changes to transfer policy, commercial-use or resale rules are implied.

- Fresh PostgreSQL 17 replay applied **194 migrations**; a separate populated local fixture upgraded from 193 by applying only `20261214000000_license_acceptance`. The contract matched **10,443 physical columns** in both. All 93 pre-existing synthetic lines retained identical original column content (ordered aggregate checksum) and both new columns stayed null. The historical inventory continued to distinguish a personal revision, a package quote and a negotiated approval without retroactive consent.
- **217 backend tests across 17 files** (210 in the activation, contract, migration and monitoring selection plus 7 in the issuance suite), **12 frontend tests across 3 files**; none skipped in those runs. They include missing assent and changed retries, immutability, retired revisions, paid upgrades, transfer privacy, package and enterprise separation, quantity changes and receipt display. Local fixtures, not native provider or hosted browser certification.
- Changed application source files passed targeted TypeScript diagnostics and lint. The broader dependency typecheck exceeded local memory; the separate activation test file retains existing diagnostics outside the backend application tsconfig. No full-project typecheck result is claimed.

Before rollout resolve the [compatibility and cutover requirements](deployment.md#receipt-cutover), freeze decisions and hosted gates. Follow with structured seller policies, independent approvals, historical presentation archives and review of the legal evidence for each market. This is not approval for production or a replacement for legal review.

### Structured seller policies and version management · 13 December 2026

**Development pilot, not division sign-off.** [Review API](api.md#structured-policy-review) · [database safeguards](database.md#structured-review-evidence-migration-195) · [enrollment and rollback](deployment.md#structured-policy-pilot). Uses the existing plan, governance, order, wallet, Library and audit services. No new service, model, route or page.

| Acceptance criterion | Local evidence |
|---|---|
| Only enrolled products can draft structured permissions. Malformed scopes or contradictory fields must not authorize a sale. | Rollout tests and HTTP draft validation cover invalid scope, missing policy, resale, embedded distribution, organization scope and cure periods. |
| Only independent staff can approve the inspected terms. Approval must not publish. | Real HTTP and PostgreSQL test rejects seller, read-only staff and cross-tenant inspection. Checks digest mismatch, exact replay, two simultaneous rejection requests with one winner, immutable decision, audited approvals and separate publication. |
| A new publication must replace the quote without rewriting a paid contract. | Wallet purchase on revision 1, publication of revision 2, rejection of stale checkout and rejection of revision 3. The buyer retains revision 1 permissions, matching receipt and use. The catalog and package list do not revert to a pre-existing legacy offer after enrollment loss. |
| Staff and sellers can see review status without exposing private case notes to buyers. | Component tests exercise the staff decision payload and seller publish gate. The HTTP test checks the public offer omits the decision. The contract inventory rejects missing independent evidence. |

PostgreSQL 17 clean replay and populated upgrade matched **195 migrations, 10,448 physical columns**. The schema check reported no missing licensing guards. **220 backend tests in 17 files** including the disposable database/queue integration and contention tests, and **45 frontend tests in 11 files**, passed locally. These regression counts include earlier milestones. Targeted application TypeScript and lint checks passed; not a full build. OpenAPI, GraphQL, generated five-language operation inventories and public API reference checks passed.

Still required: market-specific legal review, archival of the exact presented text and locale, separate structured-policy purchase tests for negotiated agreements and paid changes, a dispute workflow and notice enforcement. Review numbers are handed off manually. No hosted CI, production authorization, automated termination or guarantee of legal enforceability. The existing freeze overages remain unresolved.

### Agreement archive and evidence-backed usage appeals · 13 December 2026

[API and access rules](api.md#agreement-archive-and-usage-appeals) · [storage](database.md#original-text-archive-migration-196) · [cutover](deployment.md#archive-pilot-cutover). Development scope only: structured personal and fixed-package offers, English template, existing eligible usage appeals.

| Acceptance criterion | Local verification |
|---|---|
| Preserve the exact checkout text without inventing old documents. | Clean PostgreSQL 17 replay and populated upgrade matched 196 migrations and 10,449 physical columns. All 373 pre-existing synthetic lines, including 273 with receipts, had null archives after upgrade. A direct modification of a new archive was rejected. |
| Bind the order to the displayed agreement and preserve idempotency. | Missing or incorrect document hashes rejected, including a stale hash on package checkout. Paid personal purchase, package order creation, exact retry after revision change and conflicting retry tested against the real commerce service. |
| Recover original terms, not the new publication. | HTTP history returned the original text and hash after republication and rollout withdrawal. Another buyer was denied. Component tests compare UTF-8 download contents and render seller markup as literal text. The inventory detects altered or removed archive bytes. |
| Use verified evidence for a disputed finding without changing rights. | Real HTTP declaration, finding, purchase-record appeal and overturn. Ordinary readers and the first reviewer did not receive the appeal document. The second reviewer needed the original hash; after resolution the staff projection closed. The buyer retained the same receipt, license revision and use, without internal reasons. |

Local regression: **221 backend tests across 17 files**, including PostgreSQL, the local queue and contention checks; **47 frontend tests across 11 files**. Targeted application diagnostics and lint passed. These overlap earlier counts, not additional independent suites or a full repository build. No production deployment. General disputes outside usage findings, translated agreements, enterprise and amendment archives, retention approvals and hosted restoration remain open.

### Negotiated enterprise agreement preservation · 13 December 2026

[Private offer API](api.md#negotiated-offer-archive) · [database evidence](database.md#enterprise-offer-evidence-migration-197) · [cutover](deployment.md#enterprise-archive-cutover). This increment covers the existing development/test enterprise channel, not personal amendments or recurring charges.

| Acceptance criterion | Local evidence |
|---|---|
| Preserve historical evidence without inventing text. | Fresh replay and populated upgrade matched **197 migrations and 10,450 physical columns**. All 33 earlier synthetic agreements retained the same ordered digest checksum, 28 decisions and zero archives. V1 validation and missing or altered V2 bytes were tested separately. |
| Capture the actual negotiated offer before purchase. | Real HTTP and PostgreSQL test used an independently approved enterprise plan. The archived offer showed NGN 37.50 before tax instead of the public NGN 49.00, 12 seats separately from eight activation slots, and the original UTF-8 terms. Wrong or absent document hashes were rejected. |
| Keep evidence private and unchanged across publication and directory changes. | Another customer was denied. After payment, replacement publication and organization rename, the authorized owner retrieved the same document. A direct database edit failed. UI tests cover confirmation, download and withholding acceptance on missing archives. |
| Preserve payment idempotency. | A retry after replacement returned the existing order with exactly one wallet debit. New payment, changed retry and fresh preview were rejected. The paid line reconciled as an enterprise acceptance, not a personal receipt. |

Regression selection: **223 backend tests in 17 files** including contention and **49 frontend tests in 11 files**. These totals include earlier milestones. Targeted application diagnostics and lint passed; the out-of-project integration file retains its earlier diagnostics. No hosted deployment, full build, legal certification or division sign-off. Renewal, subscription and upgrade archives remain separate acceptance gates.

### One-time amendments and monthly support archives · 13 December 2026

[API and customer history](api.md#amendment-and-monthly-authorization-archives) · [database evidence](database.md#paid-amendments-and-recurring-authorization-evidence) · [cutover](deployment.md#amendment-archive-cutover). Existing order, payment, license change and support-cycle records only. No additional migration, model, service, route or page.

| Acceptance criterion | Local verification |
|---|---|
| Require separate consent for one-time and recurring payments. | Missing and mismatched hashes rejected. Owner checkout tests cover unchecked confirmation, separate step-up for enrollment, and no fresh payment controls when documents are missing. |
| Preserve initial purchase and subsequent entitlements. | Real wallet transactions covered support, software updates, expired use and activation slots. Four separate receipt hashes and applied effects were checked. A direct history replacement was rejected. A package upgrade preserved earlier coverage, installed unit and original receipt; the archived credit and slot comparison remained after retirement. |
| Avoid duplicate or unauthorized debits. | Concurrent payment retries, rollback, competing workers, cancellation races, changed prices and insufficient balances exercised on disposable PostgreSQL and a local queue. Damaged recurring text resulted in review without a debit. Existing V1 schedules remained payable under original consent without synthetic documents. |
| Retain a readable history after cancellation or price changes. | HTTP tests checked the original authorization on the paid cycle and successor, the cancellation audit timestamp and the old price after repricing. Components checked download contents and access to the closed mandate separately from new proposals. |

**225 backend tests across 17 files** and **52 frontend tests across 11 files** passed locally, including overlapping regression coverage. The ten focused amendment, billing and monthly cases were rerun after adding the direct immutability check. Targeted production TypeScript and lint passed, not a full repository build. Settlement tests used due-cycle fixtures with the actual worker and wallet transactions, not a real month of operation. General subscription billing, external providers, all-channel evidence reconciliation and production rollout remain open.

### Central agreement reconciliation · local operator check

Acceptance criteria for the [read-only inventory](deployment.md#historical-contract-inventory), using `licenseActivation.test.ts` on disposable PostgreSQL and the local queue, plus `licenseContracts.test.ts` for classifier edge cases:

| Criterion | Evidence |
|---|---|
| Preserve scope, privacy and historical meaning. | Multi-unit personal and negotiated enterprise issuance, unchanged results after retirement, invisible and empty tenants, aggregate-only findings and a separate historical monthly classification. |
| Detect missing evidence from either side. | Missing base line, marked paid order without a change, incomplete hash pair, missing authorization link, broken chain and invalid settlement. |
| Separate payment disputes from valid changes. | Real wallet renewals, package upgrade and extra slots; a status-only refund requires review while a completed refund is classified separately. |
| Never repair or punish. | A shortened paid support grant triggers review without cancelling its schedule. Damaged authorization stays in review; later grants and valid month-end recovery are accepted. The operator check runs in a read-only database transaction. |

Local regression: **228 backend tests in 17 files passed**, including the concurrency fixtures. No new migration or customer API. Operator investigation remains manual. This does not certify all payment channels, external settlement, historical consent coverage or production readiness.

### D7.1 · disposable local developer scenarios

[Design, commands and acceptance criteria](developer-sandbox.md). The bounded CLI uses the actual marketplace migration runner, PostgreSQL, Redis-compatible test queue, Express licensing routes and SDK verifier. No persistent workspace, shared deployment, new production route or schema change.

- **Isolation:** ordinary and sandbox fixtures each rejected the other key format and a proof signed for the other origin. A caller-supplied environment header did not switch modes. Preflight denied production and unrecognized inputs. The end-to-end child ran with invalid parent connection URLs.
- **Lifecycle:** synthetic purchase, activation, installation verification and release, lapsed use, restoration, support and update extensions, slots, refund and agreement reconciliation passed. The signed event test exercised challenge, retry, key rotation and scope checks with in-process receivers only.
- **Reset:** all three named scenarios passed in a new cluster with `reset:true`. A separate SIGTERM during migration exited nonzero, reported reset and left no new workspace directory. Abrupt host loss and hard kills are not certified.
- **Regression:** 233 backend tests in 18 files passed locally including the opt-in sandbox runner and concurrency coverage. Nested scenarios are not counted again. Targeted TypeScript diagnostics and lint passed. No hosted deployment or full build is claimed.

Still open: hosted account separation, developer-supplied integrations, interactive business clock and receiver, persistent redacted history, quota and TTL enforcement, isolated egress tests, and cross-deployment evidence. Do not enable developer enrollment from this local result.

### D7.1 · interactive console (local Phase 2)

The [console](developer-sandbox.md#interactive-quick-start) extends the disposable scenario runner without a new production route, database migration or web service. Acceptance evidence from `licenseSandbox.test.ts`, `licenseActivation.test.ts` and the interactive fixture:

| Criterion | Local result |
|---|---|
| Configurable purchase and activation | A one-slot, ten-day synthetic purchase rejected the second installation. After reset a two-slot plan had zero active devices and no old handle. |
| Entitlement timing separate from identity | Aging finite windows by eleven days returned EXPIRED on a signed check and blocked new pairing. Paid use renewal restored ACTIVE on the same device; support and update purchases passed. Release and seller revocation succeeded. |
| Delivery inspection | Signed subscription challenge, simulated 503 and successful retry verified with the SDK. No outbound receiver. |
| Input, privacy and resource controls | Invalid input not echoed; history capped at twelve entries and cleared on reset. Workspace, day, line and command limits exercised. A live input pipe remained open while a three-second session expired and its temporary cluster was removed. |

**236 backend tests across 18 files passed** locally, including seven sandbox tests and concurrent licensing regression cases. A separate terminal-driven run alternated commands with responses through activation, expiry, renewal, release, delivery and quit. Targeted TypeScript diagnostics for the new console fixture and sandbox test passed; the existing activation test file still has 43 standalone diagnostics outside the backend build. Targeted lint passed. This is not a full build, a hosted developer portal, a ledger clock, or approval to process live transactions.

### D7.1 · browser sandbox (local Phase 3)

[Dashboard instructions and boundaries](developer-sandbox.md#dashboard-quick-start). The development adapter uses the existing console, generated client, migrations, local queue, SDK verifier and HTTP licensing routes. It adds no marketplace endpoint, schema migration or production page.

- **Two Chromium Playwright tests passed** against the real adapter. Separate browser contexts created one-slot and three-slot licenses in separate disposable clusters; a third request hit the worker limit. Cross-origin requests, invalid commands and a stale renewal were rejected. A workspace survived reload and provided redacted activity details.
- Activation limit, signed 503 and 200 attempts, expiry, paid restoration on the same installation, balance, release, revocation, logical reset, keyboard menu operation at 375 pixels and confirmed physical teardown passed. An initial cleanup race was fixed by requiring successful launcher exit and the final reset report before acknowledging **End session**.
- **Seven console tests passed** independently. No production connections, public dashboard enrollment, full repository build or cross-deployment certification claimed. Authenticated hosting and custom developer product integration remain separate gates.

### D7.2 · TypeScript and Python SDKs against disposable v1 APIs

[Design and reproduction](developer-sandbox.md#run-the-sdk-checks). These are **local interoperability results**, not SDK distribution or Windels Verified Licensing approval. The source clients use an injected loopback transport, real Ed25519 signatures, Express routes, migrated PostgreSQL, the sandbox queue and private test storage. No new public operation, migration or production configuration.

| Acceptance criterion | Evidence for each client |
|---|---|
| Bind only an approved installation | A tenant mismatch failed before transport. Two identical activation attempts resulted in the same binding, one activation change and one verified activation event. |
| Distinguish denial from outage | An injected transport interruption yielded `unavailable` without rights flags. The next signed check succeeded. An elapsed use window returned `deny` with support still active, and a paid renewal restored `allow` on the same binding. |
| Protect signed delivery | Missing update coverage returned no package. The wrong release pin failed before any download record. Correct coverage and pin yielded the exact inert 1.1.0 bytes and one consumed record. |
| Close the installation | Release freed the slot, emitted a verified deactivation event and stopped checks and new downloads. The two paid extensions left 40 test NGN. The TypeScript webhook verifier checked both languages' events. |
| Independent runs and teardown | Each language passed from a separate new cluster with a redacted report and `reset:true`. A combined rehearsal also passed. Node 22 and Python 3.11 with cryptography 51.0.1 were used. |

Focused regression: **29 tests passed across four files, three skipped** (PHP, Java and .NET protocol runners not selected). This includes nine sandbox tests plus the two selected shared SDK suites, webhook and guide checks. SDK compilation, targeted cross-workspace TypeScript diagnostics and lint passed, not a full backend build. No tests of default HTTPS transports, published packages, older API deployments, native PHP, Java, .NET or a WordPress installation in this milestone.

### D7.2 · native PHP and WordPress development adapter — local evidence

Native PHP 8.5.12 with Sodium passed the shared 40-case suite and the [private lifecycle](developer-sandbox.md#run-php-and-wordpress). WordPress 6.9.1 with SQLite Database Integration 2.2.13 ran the [packaged adapter](../../sdk/wordpress/README.md) through real single-site and network activation in separate workspaces. The primary installation confirmed one activation despite a lost response, fresh allowed/expired/renewed decisions, entitlement denial before coverage, alternate signer rejection with no grant record, exact inert 1.1.0 bytes with one consumption, outage-safe Settings and failed release recovery, release to zero used slots, and a new descriptor after moving. Both event topics verified. Subscriber and invalid nonce submissions failed. A second subdirectory site had a separate identity and no inherited rights. Changed HTTPS home blocked use before transport.

Focused regression: **33 passed across four files, two not selected** (Java and .NET vectors), including all 12 sandbox cases. Native PHP, TypeScript and Python protocol tests are separate from the real local application tests. WordPress core ran in CLI with a test-only HTTP filter, not a browser, MySQL or live TLS. The ZIP is an unsigned development build. The adapter gates its own verified byte retrieval; it does not manage WordPress plugin or theme update feeds, auto-install, execute packages, authorize offline use or certify production. Pending: controlled transport and host matrix, installation/rollback and concurrency review, release provenance, migration recovery after losing the original site, Java/.NET and older API compatibility. No migration, deployment, freeze or enrollment change.

### D7.2 · opt-in WordPress core updater — local evidence

The 0.2.0 development [bridge](../../sdk/wordpress/README.md#opt-in-core-updates) adds core update discovery and delivery for one explicitly mapped extension. The PHP SDK now previews a signed release without charging a download, then revalidates the selected release on retrieval. The [core rehearsal](developer-sandbox.md#core-updater-rehearsal) supersedes the inert download-only test for WordPress. Single-site inactive plugin and network inactive classic theme both passed on WordPress 6.9.1 / PHP 8.5.12 / SQLite. Cached offers could not authorize delivery offline, after expiry or with use renewed but no update coverage. Both forced post-install errors queued native rollback; invoking core restoration recovered the original files. The automatic updater declined without opt-in, then installed 1.1.0 with opt-in. Two separate downloads per scenario, no stale offer, zero used slots at teardown.

Focused rerun: **33 passed, two unselected** across four files including all 12 sandbox tests; Java and .NET not selected. PHP syntax, targeted TypeScript diagnostics and fixture lint passed. WordPress.org catalog and transport are intercepted locally. This is a direct core automatic-updater call, not cron or an active-code rollout. Pending: live transport, scheduled updates, active-code failures, concurrency, external backups, lost-site recovery, signed distribution and wider host coverage. No change to API inventory, migrations, enrollment or production status.

### D2 / D7.2 · linked installation recovery — local pilot

Reuse remote owner deactivation and the existing v1 pairing and proof routes. The [optional extension](api.md#linked-installation-recovery--developmenttest-pilot) binds a released activation and destination environment to a fresh descriptor, records one successor per source, and exposes that link in owner history only. The [WordPress 0.3.0 adapter](../../sdk/wordpress/README.md#recover-a-lost-or-moved-installation) retains the previous local option until a verified replacement succeeds. No change to license ownership, price, slot limits, rights, API operation count or schema.

`npm run -s license:sandbox -- sdk-recovery` passed with reset. The [two-site rehearsal](developer-sandbox.md#run-the-recovery-scenario) used synthetic staging and production labels, not production servers. It verified a copied option on a different host with a new root, unauthorized release denial, cancelled pending approval, rejection of reused identity, offline source recovery, dropped response retry, a competing approval, one linked audit record and final release. Separate simultaneous redemption with spare capacity yielded one 201 and one 409. Ordinary activations and releases remain available independently of the pilot.

Local regression: **248 passed across 20 backend files, two unselected** (Java and .NET vectors); **57 passed across 12 frontend files**. Includes PostgreSQL and loopback queue races, all 13 sandbox tests, PHP, Python and TypeScript vectors, WordPress core updater and multisite. Targeted checks are not a full production build. No deployment, external service or production enrollment. Outstanding: receipt retention review, independent host verification, recovery if both the acknowledgement and approval are gone, live transport and a real browser-to-host rehearsal. An identical copy with all signing material is indistinguishable from its original until revocation.

### D7.2 · Java and .NET installation integration (local pilot)

[Compiled Java and .NET workers](developer-sandbox.md#run-java-and-net) now exercise the disposable service alongside TypeScript, Python and PHP. Each independently signs installation requests, distinguishes expired use from an outage, renews rights, rejects a wrong release pin, verifies a binary download, deactivates and replaces the installation. Dropping the first successful replacement reply and retrying leaves one successor and the expected owner history. The final release frees the slot.

Local regression: **38 passed across four files, none skipped**, including 15 sandbox tests, five shared SDK suites, 17 webhook tests and the guide contract. The 46 cases per SDK pin ordinary request bodies for six v1 paths against the pre-extension contract (`b56fe322`), reject malformed links and simulate an older server refusing the extension without an unlinked retry. This is not a run against an older deployed API. Missing compiled runners were separately checked for redacted preflight failure.

Java ran on Java 17 with Eclipse compiler and Gson 2.13.2; C# ran with Roslyn, CoreCLR 10 and native libsodium. The workflow now requests independent sandbox runs after the JDK 17 and .NET 8 builds. Local execution does not certify Maven/javac, the .NET 8 build, hosted CI, live HTTPS or production. No new routes, migrations, offline rights or rollout permissions.

### D7.3 · Installation SDK conformance (local only)

The [readiness report and diagnostics](sdk-conformance.md) cover five default HTTPS transports. `npm run -s license:conformance` in `backend/` returned `localPass:true`, `productionAuthorized:false` and five rows with protocol, HTTPS lifecycle and reset confirmed. Each SDK rejected untrusted TLS and refused a redirect before exercising the disposable service. Only the client-to-relay hop uses TLS. No deployed service, public trust chain or product badge was tested.

Separate regression: **40 passed across five files, no skips**, including the original injected transports, WordPress, linked recovery, reporting failure cases, guide and webhook checks. CI is configured for the supported builds and a redacted seven-day report, not verified here. The feature freeze still exceeds all five existing ceilings; this slice adds no model, service, operation, path or page.

### D7.4 · Local SDK packaging and release management

[Build and verify the candidate](../../sdk/release/README.md) · [generated changes](../../sdk/CHANGELOG.md). Version `4.7.0-rc.1` (`4.7.0rc1` for Python) is an internal, unpublished preview. No change to the installation protocol or WordPress plugin version. The builder checks identity and version alignment, verifies generated operations, runs isolated consumer tests, validates exact coverage and checksums and refuses an existing destination. CI requests the full five-package build; it has not been verified here.

Local rehearsal: npm ESM and declarations, Python wheel, extracted PHP PSR-4 ZIP and Java 17 JAR passed 46 cases each. The PHP consumer uncovered a missing PHP opening tag in generated operations and a conflicting exception property; both are fixed. Java used ECJ with Gson. The .NET source ZIP was separately compiled with Roslyn on CoreCLR 10 and passed the same suite; the manifest still records only four package passes. No .NET 8 SDK or native NuGet result, Composer install, Maven package install, registry publication, signed publisher attestation or release approval. The five source HTTPS scenarios also passed with reset confirmed. Six release unit tests and 15 focused backend tests passed.

### D7.5 · Developer integration portal

The existing `/developer/licensing/v1#sdk` guide now includes the five-client catalogue, shareable SDK selection, local install and sandbox instructions, downloadable reviewed examples, request/response simulator, diagnostics and reviewed release history. The generator checks the version against the candidate catalogue without exporting the private notes. A release test compares projected artifact names against the builder for both modes. No new endpoints, pages, models, services or publication permissions.

[Local bundle verification](../../sdk/release/README.md#inspect-a-bundle-in-the-developer-portal) requires all eight extracted files and a separately trusted manifest SHA-256. The browser checks the manifest, expected version and coverage, and all file hashes before offering copies of the selected local package. It does not host SDK binaries, send files to an API or treat source rehearsal as a NuGet build. Source examples and the simulator need no bundle.

Local checks: 19 frontend tests across three files, seven release tests, the guide contract and TypeScript examples passed. Targeted diagnostics and lint passed. The Chromium portal scenario passed three repeated runs across desktop and mobile widths. A separate browser check verified a real D7.4 rehearsal bundle, compared .NET source download bytes, checked reset and found no horizontal page overflow at 390px. Hosted publication and native NuGet verification remain pending.

### D7.6 · Developer integration testing workspace

[Integration checks](developer-sandbox.md#guided-sdk-workspace) pause the source SDK HTTPS scenario at nine checkpoints. The console owns progress and refuses skipped steps or manual mutations. The dashboard offers setup, simulated renewal confirmations, reload and partial or complete JSON diagnostics. All five prepared clients completed the guided path locally; the Chromium scenario exercised TypeScript. The same D7.3 runtime limitations apply. No new marketplace surface, customer data, package execution, publication or production authorization.

### D7.7 · Developer application management

[Application management](developer-sandbox.md#application-management) links a temporary application version, test product and use window to the selected SDK worker. Readiness requires nine matching checks and verified teardown. A separate browser context can inspect and decide a sandbox submission. Version changes invalidate approval. The in-memory register is not an identity provider, a durable approval system or a production gate. Existing developer accounts, gift-card permissions and licensing enrollment are unchanged.

### D7.8 · Persistent application governance review

[Decision record and migration preflight](application-governance.md) compare typed organization ownership, seller consent and independent review with the current schema. Read-only metadata agreed on clean and populated local databases at migration 197. A test-only transition model exercises sandbox decisions; it is not runtime authorization. No new migrations, persistent accounts, policy grants, production promotion or freeze exceptions. Persistence requires owner review first.

### D7.9 · Registry storage rehearsal

The [standalone registry exercise](application-governance.md#d79--disposable-registry-rehearsal) commits test decisions across independent PostgreSQL connections in an isolated cluster after the existing migration replay. It exercises tenant-qualified references, forced row policies, pending and rejected writes, concurrent retries, independent review outcomes, suspension and membership replacement. The personal branch runs the TypeScript source SDK over local HTTPS; additional race cases use modeled results. The scenario passed locally with `reset:true`. No migration, live permission, persistent dashboard, production enrollment or change to the freeze baseline.

### D7.10 · Registry integration and recovery

The [Registry lab](developer-sandbox.md#registry-lab) connects the dashboard to disposable PostgreSQL. Independent roles exercise consent, HTTPS evidence, submission, review and suspension. Reload reconstructs committed history, including after a lost reply. A pre-commit interruption can be retried. The redacted report combines readiness and governance. [Recovery limits](application-governance.md#d710--registry-recovery) exclude host restart and durable storage. The marketplace and migration baseline remain unchanged.

### D7.11 · Registry resilience and operational readiness

The [isolated recovery drill](developer-sandbox.md#registry-resilience-drill) restarted a consent writer twice, tested concurrent writers and lock recovery, and restored eight applications with 21 events across two tenants. A second-tenant interruption rolled back the full restore. Expired evidence and lost reviewer eligibility denied access. [Readiness assessment](application-governance.md#d711--operational-readiness-assessment): ready for owner review, not deployment. No permanent storage, dashboard restart support or production backup service.

### D7.12 · Disaster recovery and multi-instance validation

The [two-cluster drill](developer-sandbox.md#two-cluster-recovery-drill) removed the source before provisioning a distinct destination. Four writer processes completed 960 consent attempts. The destination restored 25 application histories across two tenants, including both post-snapshot revocations, with all 55 events accounted for. The launcher independently compared the latest heads. [Timing and scope](application-governance.md#d712--two-cluster-disaster-recovery) describe one local exercise, not off-host recovery, a production availability guarantee or deployment approval.

### D7.13 · Streaming failover and continuity

The [standalone streaming drill](developer-sandbox.md#streaming-continuity-drill) refused a lagging standby, detected a primary disconnect and required local fencing and WAL catch-up before promotion. The registry client rechecked revocation and reviewer eligibility before resuming management. The former endpoint rejoined read-only and received a later revision. Both tenant ledgers reconciled with ten committed events. [Observed timings and limits](application-governance.md#d713--streaming-failover-and-continuity) apply only to the isolated same-host rehearsal. There is no production failover switch, migration or change to the freeze baseline.

### D7.14 · Consolidated release readiness

[Release readiness](readiness.md#d714--release-readiness-dashboard) combines six local checks, the current feature freeze and five pending owner decisions. An explicit CLI collection runs the local evidence producers. The dashboard filters the assessment and exports an executive brief and technical JSON with deployment and rollback checklists. Local success does not clear the freeze or grant production authorization.
