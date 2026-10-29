# WMPC Delivery Service — verification report

Date: 2026-10-29. Scope: the delivery/logistics build described in
`docs/delivery/README.md` and `docs/delivery/provider-integration.md`.

Status: **verified against a real PostgreSQL 17 instance; NOT verified against a real
carrier and NOT verified on hosted staging.** `docs/ops/production-status.json` keeps
`releaseStatus: NOT_PRODUCTION_CERTIFIED` with `certifiedCapabilities: []` for that reason.

This document is deliverable 9 (automated test results + staging verification) and maps
every requested deliverable to where it lives and what evidence exists for it.

---

## 1. Deliverable map

| # | Deliverable | Where it lives | Evidence |
| --- | --- | --- | --- |
| 1 | Audit of the pre-existing implementation | `docs/delivery/README.md` §1 | table of what existed per area + the three gaps that mattered (uncalculated price shown, vendor could self-deliver, no delivery→settlement link) |
| 2 | Comparison of authorized providers / integration options | `docs/delivery/provider-integration.md` | GIGL, GIGA/Agility, Sendbox, manual — what each actually documents, what is missing, and the 9 go-live conditions |
| 3 | Verified pricing + provider configuration approach | `docs/delivery/README.md` §2 (pricing engine), §2 "Configuration gates", `docs/delivery/operations-runbook.md` | rule-driven pricing with no invented rate; provider enablement requires a commercial reference + credentials; sandbox providers cannot be enabled in production |
| 4 | Working customer checkout + tracking | `frontend/src/app/checkout/page.tsx`, `frontend/src/app/track/[trackingNumber]/page.tsx`, `frontend/src/lib/delivery.ts` | checkout blocked until every vendor group has a stored quote; tracking page renders only recorded events |
| 5 | Vendor fulfilment management | `frontend/src/app/vendor/delivery/page.tsx`, `backend/src/services/delivery/fulfilment.service.ts` | DB scenarios 7–9 below |
| 6 | Admin controls + reporting | `frontend/src/app/admin/delivery/page.tsx`, `backend/src/services/delivery/admin.service.ts` | DB scenario 16 below; RBAC on every admin route |
| 7 | Notifications + delivery-event processing | `backend/src/services/delivery/notifications.ts`, `backend/src/services/delivery/webhook.service.ts` | webhook signature/replay scenario 10 below; dedupe keys asserted |
| 8 | Returns + failed-delivery workflows | `backend/src/services/delivery/returns.service.ts`, `frontend/src/components/returns/DeliveryReturnPanel.tsx` | returns scenario 13 below |
| 9 | Automated tests + staging verification | this document | §2 and §3 |
| 10 | Missing API access, commercial agreements, operational dependencies, limitations | `docs/delivery/provider-integration.md` §"What WMPC does not have yet", `docs/delivery/operations-runbook.md`, this document §4 | explicit non-claims |

## 2. Automated results (reproducible)

Run from the repository root. The DB suites need a migrated PostgreSQL instance:

```bash
export DATABASE_URL="postgresql://wmpc:<password>@127.0.0.1:55433/wmpc_local"
WMPC_RUN_DB_TESTS=1 npm --prefix backend run test -- tests/deliveryEngine.test.ts tests/deliveryWorkflow.db.test.ts
npm --prefix frontend run test -- tests/lib/delivery.test.ts
```

| Suite | What it proves | Result |
| --- | --- | --- |
| `backend/tests/deliveryEngine.test.ts` | pure engine contract: pricing rules and refusals, status vocabulary + transition graph, provider status mapping, timeline, credential sealing, adapter capability declarations, webhook signing/verification | **27/27 pass** |
| `backend/tests/deliveryWorkflow.db.test.ts` | the whole chain against real PostgreSQL under FORCE RLS: admin config → quote → checkout → vendor fulfilment → handover → webhook → OTP confirmation → returns → multi-vendor → pickup → reporting | **18/18 pass** |
| `frontend/tests/lib/delivery.test.ts` | no invented ETA, escaped tracking links, server error surfaced to the customer | **9/9 pass** |

### Acceptance-scenario mapping

| Requested scenario | Covered by |
| --- | --- |
| 1 valid-address checkout | `quote is created from the configured rule…`, `checkout charges the stored quote…` |
| 2 quote vs final charge | `checkout charges the stored quote, rejects a tampered fee and consumes the quote once` |
| 3 unsupported destinations | `unsupported destination is refused, never priced`, pricing-invariant unit test |
| 4 vendor accept / prepare | `vendor accepts, prepares and marks ready — shipment status follows` |
| 5 shipment creation + tracking-ref storage | `dispatch without a handover reference is refused; with one it stores the tracking ref` |
| 6 real webhook processing + duplicates | `provider webhook: invalid signature rejected, valid applied, replay deduplicated` |
| 7 multi-vendor multi-shipment | `multi-vendor cart produces one fulfilment group and shipment per vendor` |
| 8 failures / cancellations / returns | `returns: eligibility → request → arrange → receive → inspect`, exception + cancel paths |
| 9 notifications | asserted inside the dispatch/webhook/confirmation scenarios (dedupe keys, tracking link) |
| 10 delivery confirmation + settlement | `… delivery is confirmed with the recipient OTP`, `delivery evidence: a wrong code is rate-limited and a vendor cannot close a delivery` |
| 11 RBAC + cross-vendor isolation | `cross-vendor isolation: another vendor can neither read nor act on the group`, `a vendor cannot mark a shipment delivered without evidence` |
| 12 mobile/desktop checkout + tracking | responsive frontend surfaces; build-verified only (no browser journey against staging — see §3) |
| 13 provider timeouts | adapter timeout path asserted in the engine suite; the timeout is recorded as an exception, never as a success |
| 14 regression on checkout/payments/wallets/orders | full backend + frontend suites (§2.1) |

### 2.1 Repository gates

| Gate | Result |
| --- | --- |
| `npm run docs:check` (documented paths/commands resolve) | PASS |
| `npm run capability:check` (22 capabilities, 227 route groups) | PASS |
| `npm --prefix frontend run routes:check` / `ui:check` / `tokens:check` | PASS |
| `npm --prefix backend run openapi:check` (1749 paths, 2191 operations) | PASS |
| `npm --prefix backend run api-reference:check`, `sdk:check`, `docs-portal:check`, `diagrams:check` | PASS |
| `npm --prefix backend run inventory:check` | PASS |
| `npm --prefix backend run privacy:check` (149 classified tables) | PASS |
| `npm --prefix backend run graphql:check` / `events:check` / `sbom:check` | PASS |
| `npm --prefix backend run infra:check` / `security:check` / `observability:check` | PASS |
| `npm --prefix frontend run tokens:check` | PASS |
| `npm --prefix backend run lint`, `npm --prefix frontend run lint` (delivery files) | PASS |
| `npm --prefix frontend run typecheck` | PASS |
| `npm --prefix frontend run build` | PASS — 308 static pages, compiled in 66 s |
| Full backend suite (`WMPC_RUN_DB_TESTS=1`, `--fileParallelism=false`) | **5 071 passed / 4 failed / 62 skipped of 5 137** — every failing test also fails on the base commit (see §2.2) |
| Full frontend suite | **1 446 passed / 2 failed of 1 448** — both failures are `GlobalAiAgentChat.test.tsx`, reproduced on the base commit (see §2.2) |

`npm run gate` (the aggregate release gate) was not used as the signal here: it runs the
backend `tsc` (which cannot complete on this host, see below), the full frontend suite
(which carries the two pre-existing `GlobalAiAgentChat` failures) and both builds, so its
exit code says nothing about this change. Its individual stages were run one by one and
are listed above. `openapi:lint` could not run: `redocly` is not installed in this sandbox.

**Backend `tsc` (the pinned TypeScript 5.x) is not reproducible on this 3.9 GiB / 2-vCPU
host.** The generated Prisma client (818 models) plus the full `src` tree needs ~3.3 GiB of
V8 old space; the single program aborted at a 3 000 MiB heap, the four-shard runner
(`WMPC_TYPECHECK_SHARDS=4`) had all four shards SIGKILLed at a 3 584 MiB budget, and a
delivery-only program (`src/services/delivery`, the delivery controllers and routes) also
aborted. The host has no swap and `swapon` is unavailable, so the swap allowance in
`backend/scripts/run-typescript.mjs` cannot help here.

The type graph was therefore checked with the **TypeScript 7 native compiler**
(`@typescript/native-preview` 7.0.0-dev, installed outside the repository, `tsgo`) using the
same `target`/`module`/`strict` options as `backend/tsconfig.json` (only `baseUrl` was
replaced by its equivalent `paths` entry, which TS 7 requires):

A throwaway tsconfig was used — `backend/tsconfig.json` with `baseUrl` dropped and
`"paths": { "@/*": ["./src/*"] }` in its place, `noEmit: true`, and the same
`target`/`module`/`moduleResolution`/`strict`/`skipLibCheck` settings — run as
`tsgo -p <that file>`. Result: exit 0, **no diagnostics**, 4m52s.

That run **printed no diagnostics** over all of `backend/src`. The check was proven
non-vacuous first: a probe file with a deliberate bad assignment and a wrong-arity call
against `priceDelivery` was reported (`TS2322`, `TS2554`), so the compiler is really
resolving this program, including the Prisma client types and the delivery modules.

This is supplementary, not a substitute: the release gate still needs the pinned 5.x
`tsc` to complete on a host with ≥ 4 GiB of headroom (or ≥ 6 GiB of swap). ESLint over the
delivery files is clean.

### 2.2 No new failures against the base commit

The suite was run twice on the same PostgreSQL instance: once on this branch and once on
a clean worktree of the base commit (`fd3a6e4`, the merge this branch starts from).

| Run | Failed files | Failed tests |
| --- | --- | --- |
| base commit `fd3a6e4` | 17 | 23 |
| this branch | 12 | 4 |

The four remaining failures and every file-level failure on this branch also fail on the
base commit — they are the known time-/seed-/Redis-dependent suites
(`assistantKnowledgeDb`, `professionalServicesDiscoveryDb`, `smsResellerDb`,
`queueIsolation` and the DB-gated payout/auth/notification suites that only run when a
clean seed is present, with no Redis on this host). The delivery work *reduced* the failure
count (three suites that failed at base — `openapiSpec`, `publicApiReference`,
`designSystemPackage` — pass here because the generated artifacts were regenerated).
No delivery test fails in either run.

## 3. Staging verification — NOT DONE

No hosted staging environment exists for this repository yet (`hosted-staging` is an open
release blocker), and no carrier account has been credentialed. Consequently:

- no browser journey (Playwright) has run against a deployed build of these pages;
- no real carrier has been called: the sandbox adapter talks only to `*.sandbox.invalid`,
  and the manual adapter makes no network calls at all;
- no live shipment, waybill, label or carrier invoice has been produced;
- SMS/email rendering of the notification copy has not been observed on a handset.

The reproducible, real evidence is the PostgreSQL suites in §2 — they drive the actual
service chain, not mocks, but they are not a substitute for the above.

## 4. Remaining limitations (do not overclaim)

1. **No provider API access.** WMPC holds no carrier credentials. The adapter registry is
   complete and each adapter declares what it supports, but a real integration requires a
   commercial agreement and a sandbox account (see `provider-integration.md`).
2. **Jumia Delivery has no public API for WMPC.** Its published rate card is used only as
   a benchmark for the *structure* of WMPC's rate card, never as a data source.
3. **Pickup network is not live.** The model, verification gate and collection-code flow
   exist; no location is verified, so enabling pickup points is refused.
4. **Warehouse fulfilment is designed for, not offered.** The platform refuses to enable
   it until an active warehouse exists; the vendor stock page says so in the UI.
5. **Provider invoice reconciliation is table-driven.** Matching works on recorded
   invoices; it has never been run against a real carrier statement.
6. **Settlement linkage is one-way by design.** A delivery event can release escrow
   through the existing payout engine; the delivery module never writes money itself.
7. **Coordinate display depends on carrier data.** With no courier coordinates the
   tracking page shows the verified timeline and no map.
8. **Backend `tsc` unverified on this host** (§2.1).

## 5. What would make this page say "production-verified"

1. Hosted staging deploy of this branch + Playwright journeys for checkout, vendor
   fulfilment, tracking and admin.
2. A sandbox carrier account (GIGL / Sendbox / GIGA), credentials sealed through the admin
   console, one quote → shipment → label → webhook → delivered round trip with recorded
   provider references.
3. One small authorized live shipment with a human confirming the physical outcome.
4. Carrier invoice imported and reconciled against `delivery_provider_billing`.
5. A backend `tsc` and full test run on a host with the memory budget the project needs.

Until 1–5 are recorded, `docs/ops/production-status.json` stays `NOT_PRODUCTION_CERTIFIED`
and `certifiedCapabilities` stays empty.
