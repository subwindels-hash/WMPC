# Managed licensing · rollout and recovery runbook

**Decision: no live enablement.** This is an operator procedure, not authorization. The [freeze exception](../ops/owner-tickets/FF-2026-12-13-licensing.md) is for development. Keep the allowlist empty and email disabled. Do not enroll legacy products or migrate existing keys. See [local evidence](progress.md) and [outstanding acceptance criteria](README.md#acceptance-evidence-still-required).

## Controls

`LICENSE_SALES_ALLOWLIST` is a comma-separated list of exact `tenantId:catalogProductId:channel` triples. Use the **Product** ID, not the DigitalProduct or plan ID. No spaces, wildcards or zero IDs. Any malformed entry closes the whole gate. Empty or absent means paused. `WALLET`, `PAYSTACK`, `FLUTTERWAVE`, `STRIPE` and `PAYPAL` each permit only that base payment method; `CHANGE` permits wallet add-ons, not a base purchase. This is a second gate, not an enrollment mechanism or provider certification. Example **only for the disposable browser fixture**, substituting the actual ID returned by setup:

```sh
export LICENSE_SALES_ALLOWLIST="1:${E2E_DIGITAL_PRODUCT_ID}:WALLET,1:${E2E_DIGITAL_PRODUCT_ID}:CHANGE"
```

- The catalog hides base offers with no allowed base channel. All managed lines must match the selected channel at binding, even with stale terms or a mixed cart. A blocked method returns 409 `LICENSE_SALES_PAUSED`; the general payment picker does not filter methods by this list. No fallback to legacy checkout. Changes return no offers and reject prior quotes with 409 `REQUOTE_REQUIRED`.
- Accepted base orders may **still settle**, including pending gateway orders. Existing change receipts replay. Reads, support, delivery, signed checks, moderation, reversals and notice processing are not stopped. A pause does not rescind accepted contracts. Do not clear `managed_licensing` to stop sales.
- Configure all API and worker replicas from the same immutable release. This is **not** a live cluster switch: replace instances after changes. For an emergency pause, route new order creation and change purchases away from old writers first, or briefly hold those writes at ingress until all old replicas drain. Keep payment callbacks and reversals flowing. Verify each serving instance before reopening traffic.

## Preflight from the backend workspace

Use a trusted operations job with Node 22, locked dependencies including `tsx`, source scripts and migration files from the same release. Inject environment variables into the process; the CLI does not source `.env`. Never put database URLs, keys or credentials in command arguments or transcripts. Execute independently in this order:

```sh
npm run -s license:check -- config
npm run -s license:check -- schema
npm run -s license:check -- health "$APPROVED_TENANT_ID"
```

Each prints JSON: exit 0 = this check passed; 1 = invalid input or failing check; 2 = unavailable (including connectivity, SQL, permissions or missing files). Fail closed on missing output, nonzero exit or skipped check. These commands do not apply migrations, grant permissions, send mail or enable sales.

1. **Config:** validates production-shaped settings even while paused. `configuredRules: 0` is correct before rollout. Independently compare the exact approved rules and image digest across replicas; the count is not approval. Production sales fail closed on missing prerequisites. Retain independent 32-byte hex `LICENSE_ENCRYPTION_KEY_V1` and `LICENSE_LOOKUP_KEY` and the base64 PKCS8 Ed25519 `LICENSE_MANIFEST_KEY_V1` in a versioned secret manager with separately protected recovery copies. Do not overwrite V1 or rotate the lookup key in place: recovering issued keys, digests, request replay and verifying old manifests depend on them. Require a reviewed multi-version migration first.
2. **Dependencies:** the config check is static. Verify `LICENSE_PUBLIC_ORIGIN` equals the canonical external HTTPS origin, raw signed requests survive the proxy, clocks are synchronized, production CORS and `TRUST_PROXY_HOPS` are correct and all replicas share a real Redis instance with isolated staging data. Prove nonce replay rejection across processes. Verify `STORAGE_PROVIDER=s3`, `LICENSE_PRIVATE_BUCKET` separate from `S3_BUCKET`, blocked public access, encryption, versioning, restore, least privilege and `MALWARE_SCAN_HOST` clean/reject/outage behavior. Check package and ticket file isolation. No test scan states, development Redis or local storage in staging acceptance. Run a sweeps worker. Enable `LICENSE_EMAIL_ENABLED` only after approved SMTP delivery, preference and retry checks.
3. **Schema:** rehearse on a restored clone first. Record backup and restore point, release SHA, applied history, lock duration, tenant counts and operator. Review all pending migrations, not only licensing. With sales closed use the normal migration job (`npm run db:migrate:deploy`) once, not `db push`, seed or the local evidence runner. Stop on unfinished migrations or lock impact. Apply reviewed runtime grants including required sequences; never grant the runtime access to migration history. Run `schema` with a metadata reader that can read `_prisma_migrations`. It compares the 35 licensing migration checksums, checks unfinished migrations, 22 forced-RLS tables with named policies, 41 enabled triggers, the ownership view and three ownership constraints. This does not prove policy bodies, grants or all constraints. Run restricted-role isolation tests separately.
4. **Health:** use the normal application connection capable of `SET LOCAL ROLE wmpc_runtime`. Repeat for each approved tenant. Checks run in a read-only snapshot with local tenant scope and a 15-second statement budget. Unknown or invisible tenants fail. Compare `units` with an independent settlement ledger; zero rows alone do not prove access. Review query plans and cost before scheduling periodic scans at scale.

## Historical contract inventory

Before enabling new consent or policy writers, run the following from the backend workspace against an approved **isolated clone** after the schema check. Generate the Prisma client for the same revision first. The command uses the existing `DATABASE_URL`, enters the restricted `wmpc_runtime` role in a read-only repeatable-read transaction and scans one tenant in batches of 128 base lines and 64 amendments or cycles. Use schema 197 or later. It does not need customer credentials, current seller settings, production signing keys or active sales.

```sh
npm run -s license:check -- contracts "$APPROVED_TENANT_ID"
```

The output is aggregate JSON. Record the reviewed commit, snapshot time and tenant with it in restricted evidence storage. Do not publish it or use it to authorize customer actions. The inventory covers managed base order lines in **all order states**, including pending and reversed orders, plus issuance, paid amendments and monthly support authorizations. It excludes unassigned legacy keys, transfer assent, external provider confirmation and active holder counts. Run health and financial reconciliation separately. One line can represent multiple units.

| Field | Interpretation |
|---|---|
| `counts.revisionOnly` | A published revision remains linked to the original order and item. No persisted item quote. Retirement does not invalidate the historical terms. |
| `counts.packageMatched` | The stored package quote matches the original plan, product and pinned release disclosure. This is not evidence of an affirmative click. |
| `termsOnly` | Sum of those two counts. Preserve the existing evaluation path; never insert synthetic acceptance receipts. |
| `counts.personalAccepted` | The V1 personal receipt matches its historical scope, timestamp and verified offer. This measures checkout evidence only. |
| `counts.enterpriseAccepted` | An explicitly accepted enterprise offer matches the payer, negotiated price, decision window, product and item quote. The digest is recomputed from the historical parties and offer, not the current organization roster. The separate checkout HMAC is checked for shape only, not re-signed. This is not proof of the exact rendered screen, legal enforceability or continued authority. |
| `unresolved` | Sum of `brokenLink`, `invalidTerms`, `invalidQuote`, `invalidReceipt`, `invalidPolicy` and `invalidAgreement` lines. Each line receives one classification. Investigate through authorized evidence review; do not auto-repair, revoke or contact customers. |
| `orderUnitMismatches` | Orders whose declared managed quantity differs from their summed license lines. Counted separately so a completely missing line cannot disappear from the audit. |

The nested `reconciliation` report adds the following counts. They are not unique customers or orders.

| Field | Investigation |
|---|---|
| `issuance` | For `review`, compare paid date, unit ordinals, original payer, seller, product, ISSUE payment reference, wallet debit or verified gateway transaction, and presence of all three rights. `matched` and `unpaid` count lines, not licenses. Pending or cancelled orders without payment or issuance need no inferred consent. |
| `missingAmendments` | A paid order marked `License amendment` in pending history lacks a paid change. Trace the transaction and escrow before considering any remedy. Missing both the marker and change is outside this check. |
| `amendments` | Inspect `invalidReceipt`, `invalidPlan`, `invalidMandate`, `paymentReview` or `rightsReview` against the stored receipt, published revision, billing history and right windows. A bare refund status is not a confirmed refund. Valid reversals are classified as `refunded` or `cancelled` before comparing present rights; other consistent changes are `archived` or `legacy`. |
| `support` | Compare `invalidConsent`, `brokenChain` and `invalidSettlement` with the original authorization, predecessor, successor and order. `archived` and `legacy` count cycles including terminal ones. `stoppedForReview` overlaps those classifications: review worker reasons separately, since an otherwise intact schedule can stop on repricing. |
| `discrepancies` | Sum of review/error classifications and missing amendments, not including `stoppedForReview` alone. One broken payment can affect multiple records. Base-line errors remain in the top-level counters. |

On a discrepancy retain the restricted snapshot and aggregate result, open a scoped case for licensing operations and the relevant payments or support owner, and compare the existing authorized histories. Do not put agreement text, keys or buyer identifiers in reports. Require independent review of any proposed correction and rerun against a fresh approved snapshot. Never infer consent, retry payment, revoke access or stop a schedule from this result.

Exit 0 means a nonempty, internally consistent inventory, **not consent coverage**. Exit 1 includes invalid arguments, invisible tenant, empty inventory, unresolved lines, order count mismatches or nonzero reconciliation discrepancies. Exit 2 means the check could not complete; never use partial results. An unexpected empty inventory or a discrepancy blocks migration of that scope pending investigation. The scan does not change `license:readiness`, approve new terms, lift the freeze or enable production.

### Receipt cutover

This profile changes the required payload for new managed personal orders. Pause new sales and drain old checkout requests before applying the additive migration. Preserve settlement and refunds for existing orders. Verify schema and the historical inventory before and after the upgrade. Deploy compatible API readers, workers and checkout clients together, including all replicas. Verify older order retries with no V1 field and fresh acceptance for new orders. Require a version transition decision for any external checkout clients before rollout. Never inject consent at a proxy. Monitor the inventory against a pre-cutover baseline: any newly created personal line lacking a verified receipt requires investigation. On regression pause new orders, retain the columns and compatible readers and reconcile pending payments. Do not drop evidence or restore a writer that silently omits it.

## Canary and stop conditions

Deploy compatible readers, worker, callbacks and denial checks before enabling writers. Confirm paused offers, rejected new charges, successful existing-owner reads, private delivery and unchanged legacy checkout. Require release owner, finance, security and operations approval of the provider matrix, recovery objectives, capacity test and rollback window. Record change ticket, image, tenant/product/channel list, initial metrics, owner and expiry of approval.

After approval only, use one internal tenant, one explicitly enrolled product with reviewed terms and a signed, clean stable release, and one payment channel. Exercise quantity, unpaid rejection, payment, replay, issuance, activation, ticket, update and a full reversal. Compare provider capture, escrow, wallet, order, line, rights, history and notices. Test a pause during pending settlement. Add `CHANGE` separately after testing refund versus renewal. Require independent sandbox replay and reversal evidence for **each** gateway before adding it. Expand one cohort at a time after an agreed observation window. Do not infer capacity from the local burst tests.

| Signal | Response |
|---|---|
| Duplicate ordinals, missing/extra rights, over-cap seats, wrong-scope disclosure or duplicate financial effect | Page immediately, close affected writers, preserve evidence, involve security/finance. Wrong scope and financial effects require separate audit and settlement monitoring. |
| `paidOrderGaps` | Block promotion on any gap; page when `oldestGapSeconds` exceeds 300. Compare non-cancelled, non-refunded paid orders, expected managed quantities, bound lines and issued units. Investigate externally captured payments missing from orders independently. |
| `failedNotices` or `oldestDueSeconds > 300` | Check worker, lease age, provider and inbox checkpoint. Resolve failed rows through reviewed recovery, not wholesale requeue. A lost SMTP acknowledgement may duplicate email. Do not count future reminders as backlog. |
| `deadHooks` or `oldestHookSeconds > 300` | Inspect active or pending subscriptions and the receiver before approving any replay. `dueHooks` includes queued attempts and expired sends (`expiredHookLeases`); age starts at the scheduled retry or lease expiry. Disabled subscriptions do not count. |
| `oldestSupportSeconds > 300` | `dueSupportCycles` counts scheduled and retry rows due now, even if collection is paused. Inspect grants, worker and wallet evidence. `supportReviews` is historical review volume, not a retry instruction. Never collect to clear an alarm. |
| `deliveryBusy15m` or `fileUnavailable15m` | Any audited occurrence blocks review. Check slot saturation and private storage integrity. `grantConflicts15m` (used or in progress) and `downloadStarts15m` are context, not failures or completed downloads. Correlate with HTTP metrics: audit counts miss upstream errors, throttling and socket failures. |
| Unavailable checks, sustained 429/503, signature or scanner errors, download failure, latency or lock regression | Halt expansion. Correlate request IDs, queue depth, DB pool/lock waits, verification latency, signing and storage throughput. Never label metrics with keys, tokens, customer IDs or domains. |

A live notice lease is excluded from due work. `expiredNoticeLeases` is a subset of `dueNotices`; age uses the notice due time. The CLI emits snapshots; it does **not** install a scheduler, dashboards or paging. Wire these and verify alert delivery in staging. External capture reconciliation and cross-tenant audit remain independent gates.

### Stateful licensing alerts

Use `license:alerts` to evaluate one tenant once. It runs the same read-only, tenant-scoped database check as `license:check -- health`. It writes only a private local checkpoint. It does not send alerts, change sales, acknowledge incidents, resume workers or replay jobs.

From `backend/`, inject the approved database environment as for preflight. Provision a **persistent local directory per database/environment**, owned by the operations user with mode `0700`, outside the checkout and web root. Reuse that directory across invocations. Do not share checkpoints between staging and production, or between independent pollers.

```sh
npm run -s license:alerts -- "$APPROVED_TENANT_ID" "$LICENSE_ALERT_STATE_DIR"
```

For an approved deployment, schedule a single poller every minute per monitored tenant. Stagger tenants, measure database cost first and check for missing runs independently. Do not restart this job automatically on every nonzero exit. Collect the JSON even on nonzero exit:

| Exit | Meaning | Operator action |
|---|---|---|
| 0 | Valid reading, no open incidents | Process any `resolve` events. This is not release approval. |
| 1 | Open or recovering incidents | Inspect `active` even when `events` is empty. Follow the response table above. |
| 2 or missing output | Monitoring unavailable | Investigate the probe, database scope, clock, state directory and lock. Never infer recovery. |

A new signal produces `open`. Invalid or missing readings produce a critical `probe` incident. Ownership, ordinal, rights and seat violations produce critical `integrity`. `issuance` starts at warning and becomes critical when the oldest paid-order gap exceeds 300 seconds. `refunds`, `notices`, `hooks`, `support` and `delivery` start at warning when their health checks fail. Warnings still failing 15 minutes after opening `escalate` to critical. Severity does not decrease while open. A continuing failure emits `remind` after 30 minutes without an event. Count changes within a signal do not start new incidents.

Each signal resolves independently after at least two valid readings clear of that signal, spaced at least 60 seconds from the first clean reading. A repeat failure, unavailable reading or gap over two minutes breaks that clean streak. A `resolve` means the measured condition cleared, **not** that a financial discrepancy was reconciled or a customer received their delivery. Verify underlying effects before closing the human incident. A 15-minute download counter can clear by aging out alone.

**Routing contract:** timestamps are Unix milliseconds. Use environment, private tenant scope, `signal` and `opened` to correlate an incident. Keep raw output restricted; do not put tenant IDs in public dashboards or metric labels. Route warnings to the responsible operator and criticals to on-call using an approved internal receiver per the [observability runbook](../ops/observability-runbook.md). Checkpoint replacement precedes stdout: `emitted` is not a delivery receipt. Reconcile `active` on every valid poll instead of relying on event delivery alone. Require separate receipts for open, escalation and recovery in staging. Alert independently on silence or repeated unavailable checks.

The checkpoint is a bounded JSON file per tenant, mode `0600`, with a sibling lock directory. On contention, a corrupt checkpoint or a backwards clock the command fails closed. For a stale lock, first confirm the job has stopped, preserve the last checkpoint and investigate the interruption before removing only the abandoned lock. Do not delete active state to silence an incident. A new state directory cannot reconstruct prior incidents.

For the optional [Prometheus, Alertmanager and Grafana integration](../ops/observability-runbook.md#licensing-monitoring-overlay), publish only the aggregate textfile after each poll round. Checkpoints include bounded queue and delivery health counts. Do not share the private state as a monitoring volume.

## Pause, rollback and restore

1. Remove affected triples or set `LICENSE_SALES_ALLOWLIST` empty. Drain old writers as above. Preserve logs, provider event references, deployment version and read-only health output. Recheck stale checkout and renewal requests and an existing owner's access.
2. Keep the expanded schema and the last **compatible** build carrying the pause control. Never revert to pre-managed validation, erase history, restore plaintext or execute destructive down migrations. Reconcile pending payments and refunds through existing idempotent settlement handlers. No blind retries or manual entitlement edits.
3. Before any rollout take an encrypted database backup with point-in-time recovery, private object inventory and version snapshots, and separate protected key versions. Restore to isolated infrastructure with outbound mail, payment writers, schedules and public traffic disabled. Restore roles, grants, sequences and policies. Validate migration history, check constraint integrity, compare checksums and event watermarks, and run `schema` and tenant `health`. Verify authenticated owner reveal, manifest signature, package digest and ticket attachments with restored keys and objects. Keep restored notices quarantined until reconciled. Record measured RPO/RTO; compare with approved targets.
4. Compare post-snapshot external captures, reversals, wallet entries, order lines, keys, amendments and notice checkpoints. Resolve gaps in event order; verify exactly one effect per accepted fact. Obtain fresh approval and repeat the canary before resuming. Do not promote a drill database.

### Local-only rehearsal

The existing `scripts/pg-evidence/dr-restore-drill.mjs --all-tables` **drops and recreates `wmpc_drill`**, writes drill records to its source and exports sensitive CSV files. Only use a separate disposable cluster with the seeded `wmpc_license_e2e` fixture, no live connections, private temporary storage (`TMPDIR`, `DR_EVIDENCE_DIR`) and local `PG_ADMIN_URL`. Never run this helper against a shared or production cluster. Stop all writers: sequence reads are not transaction snapshots. The helper now checks owned public sequences for copied tables, including empty tables. It supports increment 1, cache 1 and no cycling. The next ID must be at least the captured source next ID, the current target next ID and one above the highest copied ID. It plans changes before advancing only the new `wmpc_drill` target and reads back changed values. Sequence writes cannot roll back: discard a failed target. This does not cover unowned sequences or online recovery.

After the drill, run `schema` and `health 1` with `DATABASE_URL` pointing at the loopback drill copy. With the original local test settings and package still present, run `NODE_ENV=test WMPC_TEST_DELIVERY=1 npx tsx scripts/pg-evidence/license-restore-check.ts`. It expects the active, paid browser fixture and checks owner eligibility, the test manifest and local bytes. It neither restores object storage nor reveals keys. Discard isolated evidence according to retention policy.

## Staging evidence review (offline)

Use one restricted artifact directory per tested release and channel. This procedure **does not deploy, send traffic or run a load generator**. Obtain artifacts from trusted jobs only. Verify workflow provenance, approvers, account, image digests, target tenant/product and storage isolation separately. The checker evaluates report consistency, not authenticity. It never changes the allowlist. A synthetic test or a self-authored summary is not certification.

From `backend`, set `SOURCE_SHA` to the deployed lowercase 40-character commit, `STAGING_DOMAIN` to the exact staging DNS name (not a URL), `LICENSE_CHANNEL` to the approved channel and `EVIDENCE_DIR` to the protected directory. Use `WALLET`, `CHANGE`, `PAYSTACK`, `FLUTTERWAVE` or `STRIPE`. PayPal has no matching certification runner and is deliberately blocked. Review `CHANGE` separately from `WALLET`. Both evidence commands now require `LICENSE_EVIDENCE_SHA256` from the independent capture job. Follow the [bundle custody procedure](acceptance.md#bundle-custody); older unpinned runs are blocked.

| File in that directory | Required origin |
|---|---|
| `staging-deployment-evidence.json` | Successful deploy artifact from the existing staging workflow, not a rollback or raw input. Backend and frontend tags must match the release. |
| `storage.json`, `email.json` | Full reports from the provider-certification workflow, including actual scanner clean and rejection checks, SMTP acceptance and bounce evidence. These checks alone do not exercise the licensing bucket, protected download route or inbox recovery. |
| `paystack.json`, `flutterwave.json` or `stripe.json` | Required only for the selected gateway. Obtain a separate, explicitly authorized sandbox run including refund, webhook replay and dispute checks. Connectivity-only, skipped and incomplete reports do not count. Never trigger sandbox mutations as a side effect of evidence review. |
| `config.json`, `schema.json`, `health.json` | Exact stdout of the three silent preflight commands above during the approved staging canary. The staging config must have at least one rule, and the selected tenant must have issued units. Independently verify the actual approved triple, since the snapshot reports a count only. |
| `licensing-run.json` | Redacted, reviewed application lifecycle and monitored workload summary from the same staging target. Generate the required input schema with the first command below. |
| `licensing-rollback.json` | [Independent finance, identity and restore observations](acceptance.md) for a personal base cohort, bound to the exact run file. Use the second schema command below. |

```sh
npm run -s license:evidence -- --schema
npm run -s license:evidence -- --rollback-schema
npm run -s license:evidence -- "$EVIDENCE_DIR"
```

For a combined check, supply positive integer `tenantId` and `productId` in the run summary. Recapture health with the new tenant and queue fields. With the approved environment already loaded, run from `backend`:

```sh
npm run -s license:readiness -- "$APPROVED_TENANT_ID" "$APPROVED_PRODUCT_ID" "$EVIDENCE_DIR"
```

This reads local artifacts and the configured database, not providers. It checks the exact current sales triple, staging origin, schema, tenant health and an issued base unit for the enrolled non-demo product. It also matches the run scope to the request and captured health tenant. It cannot establish which deployment generated a file or prove the unit came from this run. Confirm database identity, artifacts and order lineage independently. Exit 0 means human review only, 1 means blocked or invalid arguments, 2 means the check was unavailable. Never treat missing output as success. Keep the JSON private; it contains scope IDs and artifact hashes.

The health probe and reviewer share `scripts/license-health.ts`. Use a fresh complete snapshot, including ownership, organization, dispute and refund counts. Missing fields, unknown fields and inconsistent metrics block review even when `ok` is true. An empty tenant may pass local preflight but is not evidence of a working staging canary. Do not remove fields or edit the digest to reuse an earlier snapshot.

The two schemas describe the run and rollback files, respectively. The reviewer also checks cross-file and per-unit consistency. Use the exact HTTPS staging origin, UTC timestamps and SHA-256 hex digests of the three unmodified preflight files in `snapshots` (including final newlines). Deployment, application run and provider reports must be within seven days; the application run must follow deployment. Each JSON file is limited to 1 MiB. Keep raw measurements, reconciliations, alert receipts, approvals and external provider details separately under access control. Do not put credentials or personal identifiers in the summary.

Complete each lifecycle assertion only after inspecting the corresponding evidence. Include actual verified payment through reversal, same-event replay, paused writers with accepted-order drainage, restricted-role isolation, private release and support-file access, scanner outage, worker retry, independent restore and alert delivery. Compare database, provider and wallet records. An SDK connection alone is insufficient.

For `workload`, use at least 1M licenses, 1,000 sellers, two replicas, hot products and concurrent reports in both windows. Record **successful completions** and all other attempts as errors, including throttles, timeouts and busy responses. Supply p50/p95/p99 in milliseconds for completed operations. The steady window must average at least 500 checks/s and 50 activations/s over 1,800 seconds or longer, with p95 ≤200/400 ms respectively. Follow with a measured burst at ≥1,000/100 per second for at least 60 seconds. A shorter burst fails `burst_duration` even if its average rate passes. Each operation in each window requires <0.1% errors and zero rights violations. The checker compares averages; reviewers must still inspect raw time series, burst duration, skew, pool saturation, query plans and queue lag. These are proposed gates, **not** observed staging performance.

Exit 1 means `BLOCKED` with fixed blocker names; 2 means incorrect invocation. Exit 0 means `READY_FOR_HUMAN_REVIEW` only. Keep the output hashes with the reviewed artifacts. The command does not print provider details or parse exceptions and always reports `productionAuthorized: false` on review. No production activation follows from a passing result.

### Wave B refund writer — disabled by default

Keep `LICENSE_REFUND_TENANTS` empty. A reviewed comma-separated list of positive numeric tenant IDs enables the local reconciliation worker **and** staff allocation for those tenants only. Malformed entries close the whole list. This is independent of the sales switch. Before any activation, review historical paid cancellations and refunds (the worker can act on old orders), wallet evidence, tenant isolation, administrative grants, operator separation, audit retention and rollback. Rehearse DDL lock times and query plans including the wallet partial index and per-unit refund checks. No production enablement approved.

`license:check -- health <tenant>` now blocks on nonzero `pendingCancellations` or `refundReviewUnits` for assigned base units, including while paused. Also inspect amendment evidence separately. Reconcile uncertain totals with finance, never edit order status to clear the alert. To pause, clear the list on **all** replicas and workers. Retain the compatible reader and schema; a pause is not a reversal of committed changes. Do not restore a key or retry a monetary refund as a substitute for financial reconciliation.

### Wave B dispute decisions — disabled by default

`LICENSE_DISPUTE_TENANTS` is a comma-separated list of positive numeric tenant IDs. Empty or malformed values disable both placement and release. It does not control ordinary dispute filing, sales or refund reconciliation. Keep empty pending approval. Deploy migration and compatible readers everywhere before enabling any new writer. Verify tenant isolation, staff separation, case access and availability of two independent reviewers before enrollment. Pausing writes **does not release holds**. Do not roll back to a reader that ignores them.

`license:check -- health <tenant>` reports `activeDisputeHolds` (outstanding unit/dispute pairs) and `disputeReviewsDue` (those with resolved/closed orders' disputes awaiting independent review). These are operational counts, not automatic failures or authorization to reinstate. Review via the Disputed filter and Payments tab, including units with another restriction. Use the ordinary finance workflow for refunds. Rehearse incomplete decisions, restored history and alert escalation with independent reviewers before rollout.

### Fixed-price packages · not authorized for rollout

Apply migration 175 and regenerate the client before deploying all API replicas. Keep `LICENSE_PACKAGE_ALLOWLIST` empty by default. The value is a comma-separated list of exact `tenantId:productId` pairs; malformed entries disable package mode and fail production configuration validation. The separate sales gate must permit WALLET. Only managed digital NGN listings with no conflicting pricing/options are eligible. Confirm an available listing-price plan, a second higher-priced plan, the checkout total and line-specific refund behavior before any approved pilot. No package gateway or negotiated quote rollout.

To stop new sales, close the sales gate first on every replica. Clearing the package list alone restores normal single-price behavior, not a sales stop. Leave the migration and accepted orders in place. Reconcile pending orders and preserve fulfillment, replay and existing customer rights. Owner review and all production evidence gates still apply.

### Upgrade pilot · not authorized for rollout

Apply migration 176 and regenerate the client before deploying readers. Leave `LICENSE_UPGRADE_ALLOWLIST` empty. Exact comma-separated `tenantId:productId` pairs require matching package scope plus WALLET and CHANGE sales permissions for purchases. Vendor publication additionally requires a compatible source and explicit selection. Close the upgrade gate on every replica to stop new quotes and purchases without disabling paid entitlements, existing receipts or ordinary renewals. Keep the migration and effective-plan readers in place after the first payment. Check order, debit, escrow, changes, rights and occupied installations together before resolving any reversal. No multi-hop upgrades, discounted purchases, gateway amendments or automatic refund unwind in this pilot.

### Owner rotation · off by default

Keep `LICENSE_ROTATION_TENANTS` empty until review. An exact comma-separated list of numeric tenant IDs gates replacement independently of sales. A malformed list permits no tenant. Deploy the updated verification, delivery, reveal and notice readers on every replica before enabling any writer. Check clock synchronization, encryption/lookup configuration, notice delivery, identity controls and recovery staffing. In a disposable tenant verify concurrent replacement, rollback, invalidation of existing authority and a fresh reveal. No new migration is required.

Rollback: clear the tenant gate on all replicas. Keep the updated readers, existing history and notice processing. Never restore an old secret to undo a replacement. Restoring a backup from before a rotation may restore compromised authority: keep access offline until later rotation facts are reconciled and affected units secured. Escalate repeat compromise during cooldown to identity support. This is not a lost-account process or an approved production release.

### Recovery review · off by default

Apply migration 177 and regenerate the Prisma client before deployment. Leave `LICENSE_RECOVERY_TENANTS` empty. The pilot accepts only exact comma-separated numeric tenant IDs. It requires admin reconciliation and `licensing.review_recovery` authority (standard super-admin rules apply); the opener additionally needs the existing identity support verification capability. No permission is seeded. Staff must be independent of buyer and seller. Before any approved trial, validate real email delivery, two-reviewer staffing within the existing five-minute proof lifetime, receipt handling, privacy retention and escalation for loss of the registered channel. To stop writes, clear the allowlist on every replica. Preserve existing decisions, proof records and notices. Never use an attestation or replay as an account restoration token.

### Wave C · Ownership prerequisite

Apply migration 178 (`20261213235955_license_ownership`) before the new readers. Requires PostgreSQL 15+ for caller-scoped views. Rehearse the foreign-key validation and table locks on a restored copy. Regenerate the client. Run `npm run -s license:check -- schema` and `npm run -s license:check -- health <tenant>` for every enrolled tenant. Stop on any `ownershipGaps` or missing guard. Compare affected units to original ISSUE and settlement evidence; never patch the buyer to clear a gap. On application rollback retain the view, checks and columns. No transfer or delegation switch is enabled by this change.

### Wave C · Team status seats

Local fixtures only. Apply `20261213235958_license_team_seats`, regenerate Prisma and verify `license:check -- schema`. Leave `LICENSE_TEAM_POOLS` blank. The service accepts only `development` and `test` environments. To rehearse with disposable data, set a JSON array of `{tenant, org, ownerMember, license, orgLimit, unitLimit, until}`. Use positive numeric IDs, the public license UUID, independent limits from 1 to 100 and a UTC ISO timestamp. Up to eight distinct unit pools per tenant; all must share the same org, ownerMember and orgLimit. Invalid or duplicate unit configurations fail closed. The organization and unit limits both apply. Use at most 100 eligible organization members. The verified purchaser must have the designated OWNER membership. A default seat is read-only. Enrolling a license does not convert it to an enterprise sale.

Keep the agreement identical across processes. Clear the variable everywhere and restart to pause. This does not cancel outstanding seats: restoring identical configuration can resume unexpired grants. Revoke reservations before replacing an agreement; do not alternate configurations. Archive the agreement with fixture evidence because the ledger stores only the digest. On rollback keep the additive columns and trigger. Review directory lifecycle, contract persistence, multi-pool locking and independent billing roles before any expansion.

### Wave C · Technical delegation (development/test only)

Apply migration 180, regenerate Prisma and check `seat_scope_guard` with `license:check -- schema`. Use a disposable team fixture. Keep `LICENSE_TEAM_ADMIN_TENANTS` empty by default. A comma-separated list of positive numeric tenant IDs is an additional gate on `LICENSE_TEAM_POOLS`; invalid entries disable this permission. Only verified current organization ADMIN or DELEGATED_ADMIN memberships qualify, and a fresh explicit scoped invitation and matching acceptance are required. Test with a staging binding and a separate production binding; check that production remains online.

Clear the additional gate on all replicas to pause. Technical seats then show as unavailable to the owner and remain reserved until released or expired. Re-enabling or restoring a qualifying directory role may resume an unexpired grant. Revoke before offboarding, downgrading or rolling back to a reader-only binary. Keep the database guard. A disconnected installation must pair again; rollback does not reopen it. Production use requires independently verified environment classification, a privileged-action policy and approval.

### Wave C · Organization inventory and billing review

Apply migration 181 (`20261213235959_license_team_scope_billing`) after the technical scope migration. Recheck schema and tenant health. This development/test pilot supports one organization per tenant, up to eight licensed units issued to its designated owner. Repeat the pool entry for each distinct unit UUID. Keep the configuration identical on every process; drain all previous writers before changing it. Never split pools across nodes. Adding a unit does not change existing agreement digests. Changing the shared limit changes all digests; release existing reservations before replacing agreements. If restored reservations exceed the cap, delegate access is suspended while the owner can release seats.

`LICENSE_TEAM_BILLING_TENANTS` is an independent, default-empty comma-separated allowlist of numeric tenant IDs. Use disposable fixtures. Confirm that only a verified current ADMIN member can receive the scoped invite. Clearing the billing gate pauses access, not the reservation. Revoke before removing pool configuration or reverting to older binaries that predate this scope. Retain the database guard. Before production, replace process-local agreements with approved durable contracts and test inventory reads and locking at deployment scale.

### Wave C · Private enterprise quotes (development/test only)

Apply `20261213235959_license_team_terms`, regenerate the Prisma client and run `license:check -- schema` and tenant health. Leave `LICENSE_AGREEMENT_CHANNELS` empty outside disposable fixtures. For testing, configure a JSON array of `{tenant, org, ownerMember, owner, seller, product}` using positive integer IDs. Each tenant has at most one approved channel. `owner` is a verified active account with the exact current OWNER membership in that organization. `seller` is a separate active account that owns the managed digital product and has licensing publish permission. Malformed lists and duplicate tenant entries disable this feature. No team pool or previous purchase is required.

Rehearse seller Plans → Send quote and owner My Licenses → Review terms and coverage, plus withdrawal, expiry, role loss and retirement. Clearing the list on every process pauses access without deleting offers or extending deadlines. Retain the table, guard, original revision and audit on rollback. Restoring the same channel can expose still-valid offers again. No payment, sales or production enrollment is authorized. Legal review and separate organization-owned checkout, settlement, expiry and redemption controls are still required.

### Local enterprise settlement

After migration 183 and client generation, use an isolated dev/test tenant with an agreement channel, managed WALLET sales enabled, a stable release and a funded NGN owner wallet. Add the tenant ID to `LICENSE_AGREEMENT_WALLET_TENANTS` (CSV). Leave manual team pools unset. Positive inclusive tax is unsupported. Remove the tenant to stop new payments without erasing ownership. Investigate `organizationAccessHolds` against the current verified operator membership; never reassign by editing payment history.

One organization and owner membership per tenant, eight purchased units lifetime, at most 100 eligible directory members. Seat limits are per unit, summed across current pools. Delegation ends 365 days after issue or earlier if rights fail; this does not extend or shorten the underlying license. Directory growth beyond the pilot limit blocks team access. Production remains disabled.

### Seat steward pilot

Apply migration 184 before adding an isolated development/test tenant to `LICENSE_TEAM_STEWARD_TENANTS` (comma-separated IDs; empty by default). Requires paid organization inventory, an eligible license, the verified current operator and a verified active ADMIN. Manual pools never qualify. Test with at least two seats. Removing the tenant or demoting the administrator pauses stewardship without freeing the reservation. Restoring eligibility can resume it. For permanent removal, the owner must release the seat and separately review any reader invitations. Do not roll back the scope constraint over existing events.

### Single-unit succession

Apply migration 185 (`20261213235959_license_team_wallet_succession`) and run schema and tenant health checks. On **development/test only**, add the isolated tenant ID to both `LICENSE_SUCCESSION_TENANTS` and `LICENSE_ROTATION_TENANTS` (CSV). Use exactly one paid organization license in the tenant, within its delegation window, with no current seat reservations, activation rows (including pairings), download records, technical tickets or recovery reviews. No handover may have completed before. Ensure the intended co-owner is already verified and active; this workflow never promotes members.

Pause new handovers by clearing the succession list on all replicas. Cancel pending nominations before offboarding. A committed handover is not reversed by disabling flags, restoring a former directory role or changing the sales channel. Do not downgrade to a payer-only reader or restore old keys. Reconcile `organizationAccessHolds` with the current operator and the immutable succession record. Review the commercial channel separately before any further purchase: it does not automatically follow the operator. Never change the original agreement or invoice to make the new operator the payer.

### Personal transfer pilot V1

Apply migrations 186 and 187 and regenerate the Prisma client. Run the schema check and tenant health check. Keep production disabled. In isolated development/test only, enable `LICENSE_ROTATION_TENANTS` and set `LICENSE_TRANSFER_V1` to comma-separated `tenantId:revisionId` pairs. The second ID is the integer primary key of the **approved immutable plan revision**, not the product ID, plan UUID or version number. Do not enable terms that prohibit reassignment. Leave empty by default.

The pilot requires a single-site personal unit, one managed unit in a wallet order, at least 30 days since payment, current usage rights, and a non-retired revision. Both parties must be different active, verified, non-demo customers in the same tenant. The seller cannot be the recipient. Exclude organization licenses, manual team pools, prior seat activity, paid amendments, disputes, recovery reviews and technical support cases. No payment is made during transfer. This policy is for isolated purchases without recurring obligations or offline leases. Do not enable other billing or offline flows without separate validation.

Test cancellation versus acceptance, changed download usage, expired invitations, account eligibility, installation retirement and later refund. Remove the allowlist on all replicas to pause new offers and acceptance. This does not restore old holders. Do not downgrade to an ISSUE-only reader, restore an old key or delete transfer events. Investigate any ownership gap before resuming. Paid changes and further transfers are unavailable on reassigned units.

## External webhook pilot v1

**Development/test only.** Disabled without operator configuration. Never copy production customer data into the pilot. Migration 189 and matching API/scheduler builds are required; run `npm run -s license:check -- schema` from `backend`. Use a dedicated random 32-byte secret encoded as 64 lowercase hex digits in `LICENSE_WEBHOOK_ROOT_V1`, provisioned identically on participating processes through the secret manager. Do not reuse other license material. It derives separate Ed25519 signing keys for each subscription and version. Changing the root invalidates the destination fingerprints as well: disable and re-enroll, do not silently swap roots.

`LICENSE_WEBHOOK_GRANTS` is a JSON array of at most 100 exact grants. Each entry has positive integer `tenant`, `seller` (vendor user ID), `product` (catalog product ID), `topics` (see [receiver contract](api.md#receiver-contract)), `url` and `address`. Obtain recorded approval for each receiver and specific event scope. Only one grant per tuple. Use a canonical lowercase HTTPS hostname on 443 and a simple absolute path with ASCII letters, digits, hyphens, underscores or slashes; no query, credentials, fragments or embedded secrets. Independently validate and pin the public IPv4 address. The worker connects only to that address, verifies TLS against the configured hostname and never follows redirects. A move requires disable, new pin, new subscription and verification. Malformed rules close access. Do not expose this environment to the frontend.

Seller: Vendor → Product licensing → Webhooks, for the approved product with publish permission. Choose topics, subscribe, pin the public verification key at the receiver, and refresh after the worker sends a challenge. Use the failure queue for investigation and bounded replay. Coordinate key rotation with the receiver; new attempts use the new pin. A receiver must not fetch pins from an inbound request. A 60-second independent sweep handles up to ten jobs per tenant, five-second HTTPS deadlines, and no response-body retention. Confirm real TLS, pin provisioning, recovery from an interrupted send, lag and audit retention before any rollout. Local test receivers are simulated.

To stop: disable in the dashboard, cut egress for emergency containment, revoke the grant on **every** replica and drain older workers. A worker finding revoked seller, permission, product or receiver scope disables the subscription and cancels outstanding deliveries. Check outstanding jobs explicitly; no jobs means no dispatch-time recheck. Before reverting to an older application, disable active subscriptions to avoid continued outbox writes. Keep the migration installed. Already transmitted requests may arrive; disable processing at the receiver too. Do not treat removing a grant temporarily as permanent subscription retirement.

### Wave E1 · monthly support pilot

Development/test only. Apply the wallet-support migration (188), regenerate Prisma, run `license-check.ts schema` and leave `LICENSE_SUPPORT_MONTHLY_V1` empty by default. For disposable data only, specify comma-separated numeric `tenantId:productId` pairs, with both WALLET and CHANGE sales gates. Invalid lists fail closed. Use an active verified buyer, a wallet purchase with perpetual use and finite support more than ten days from expiry, and publish a one-month RENEW_SUPPORT offer. In My Licenses → Renewals, upgrades & add-ons review the independent monthly option. Check the buyer inbox, original deadline and next payment before funding a test wallet.

The minute sweep checks up to 50 due rows per listed tenant. Remove all grants on every replica and drain workers to pause collection; this is not withdrawal. STOP remains available. Do not resume after restore until outstanding mandates, consent, notices, wallet evidence and cancellations have been reconciled. A still-open cycle may collect after resumption before coverage ends. Investigate repeated rollback logs or overdue cycles rather than manually marking them paid. External billing, regional consent, notice delivery, grace policy and operational acceptance remain blocked.

### Wave E2 · seller resources panel

Keep `LICENSE_ENTERPRISE_BRANDS_V1` unset. Only in test/development, after enterprise eligibility, logo rights and domain control are independently checked, configure a JSON array such as `[ {"tenant":1,"seller":42,"product":85,"host":"docs.example.org"} ]` using disposable IDs. Up to 100 records; no wildcard or duplicate tenant/product pairs. An invalid list closes the pilot. Apply the white-label migration, regenerate Prisma and verify `license-check.ts schema`. Do not grant `licensing:review_brand` automatically to ordinary staff.

1. Owning seller with publish permission: Product licensing → Branding. Submit a complete revision and check its processed preview, links and translations.
2. Independent authorized staff: Admin licensing → select tenant and case → Review seller branding. Check the seller, logo, all localized copy, domain ownership, destination content and redirects separately. Reject impersonation, misleading support or credential prompts. Enter a reason. A new revision is required after rejection.
3. Seller: refresh status and publish. Check My Licenses → Documentation for the eligible buyer. Confirm the original Windels controls and support link remain visible. Roll back to a previously published revision or restore defaults.
4. Emergency removal: remove the grant on **every replica**, drain stale workers and reload the buyer view. No shared cache is used. The stored live revision is not deleted; reintroducing the same grant can make it visible again. Review it before restoring the grant. External destinations can change after approval; continuous review, accessibility and legal sign-off are outstanding.

### Wave F1 · usage review rehearsal

Keep `LICENSE_USAGE_REVIEW_V1` empty. In a disposable test/development environment only, apply the compliance migration and regenerate Prisma. Set explicit numeric `tenantId:productId` pairs separated by commas; a malformed rule disables the list. No new staff permission is assigned by default. Require a second eligible reviewer before beginning. Reviewers must be active and platform-wide or bound to the selected tenant. Never use real personal data in staff reasons.

1. Under My Licenses → Usage review, confirm the original terms and declare counts and environments only. Publish changed seller terms and verify the review still shows the purchase revision.
2. In Admin licensing select tenant and case reason, then Pending usage reviews → license → Usage review. Check the frozen declaration before recording a decision. Compare the activation limit before and after a finding or exception: it must not change.
3. Appeal and verify the original reviewer cannot decide it. Have a second reviewer decide. Submit a correction and check the prior events remain. Check inbox delivery, seller omission, tenant isolation and notification privacy.
4. Remove the grant on every replica to stop reads and writes; preserve the ledger. Resolve pending cases before transfers, disabling the pilot or restoring access. Old declarations are not exposed to new holders. Do not activate enforcement. Legal review, evidence retention, transfer/appeal continuity, independent reconciliation and accessibility acceptance remain open.

### Wave F2 · activity review rehearsal

Leave `LICENSE_ACTIVITY_REVIEW_V1` empty. For a disposable development/test rehearsal only, apply the activity review migration, regenerate Prisma and supply explicit comma-separated `tenantId:productId` pairs. Malformed rules disable all grants. Use an original individual holder, one unit, single-site or multi-site with 1–10 paid slots in good standing. Exclude transferred, agreement, organization and manually pooled deployments. No new staff role is assigned by default. Require two authorized reviewers. The distinct `review_activity` permission does not grant compliance or moderation rights.

1. Admin licensing → inspect a license → Activity review. This computes a preview only. Check migration, reinstall, deployment and reset context first. Dismiss benign activity or request owner clarification. No automatic notification on dismissal.
2. My Licenses → Activity review → appeal. Verify the original reviewer cannot decide it. A different reviewer uses Open activity reviews to decide. Verify access, quota, payment and compliance remain unchanged. Compare against ordinary multi-site deployments and staging traffic.
3. Resolve pending cases before transfer or removing all grants on every replica. Preserve evidence and recheck outstanding appeals before restoring the pilot. No production threshold approval, independent accuracy evaluation, retention approval or broad monitoring authorization is implied.

### Wave F3 · product history rehearsal

After migration 193, on disposable development/test instances only, set `LICENSE_HISTORY_V1` to up to 50 comma-separated `tenantId:productId` pairs on both API and scheduler. Empty, malformed, oversized or production configuration disables the pilot. A sequential sweep every 15 minutes retries missing observations without overlapping within one scheduler. Check the latest observed UTC timestamp for each product and investigate `[sweep] license observation failed` before the next UTC day. Two workers must insert once; missed days remain missing. Removing the grant stops future capture and hides insights without deleting evidence.

Use the vendor and staff reports for one enrolled product. Compare live counts after releasing an installation to the unchanged observation. Verify suppressed groups, cross-seller denial, single-order totals for multiple units, and partial-credit exclusion. Extended queries and capture statements have a five-second database timeout; benchmark representative cardinalities before wider use. Validate retention and restore, independent reconciliation against settlement and reversals, provider chargeback linkage and controlled exports separately. No production grant.

### Wave F4 · controlled exports and settlement rehearsal

1. On a disposable development/test instance with migration 193, enroll one managed product in `LICENSE_HISTORY_V1`. Reconciliation appears in its existing report. Keep `LICENSE_REPORT_EXPORT_V1` empty until export rehearsal. No production grants or new role defaults.
2. For export, list that `tenantId:productId` in `LICENSE_REPORT_EXPORT_V1` on each API replica (comma-separated, maximum 50, malformed lists fail closed). Use an active test role with `licensing:report` and `licensing:export_report`. Test a second seller, revoked permission, missing staff reason, a different tenant and no product. Confirm no unauthorized attachment. Remove the export grant to disable downloads without stopping daily history. Revocation cannot recall copies already saved.
3. Compare the SHA-256 and byte length of the original downloaded file to the committed export audit by ID. Do not upload the export to an external verifier. Use controlled storage and an approved deletion schedule. Retry only as a new generation; the report timestamp changes.
4. In disposable fixtures, compare the per-currency counts against allocated base and amendment orders. Verify missing, held, fully adjusted, duplicate and reversed cases; no match without the seller debit. Confirm full refunds with conflicting payout evidence remain in review. Have Finance independently verify actual settlement and bank outcomes before any broader reporting. Review retention, access, load and restore procedures first.

### Populated expansion restore rehearsal

This is a **separate** disposable rehearsal from the four-unit browser fixture above. It replaces the same `wmpc_drill` target; finish the browser checks first. Do not run on shared or production infrastructure. Use a quiescent loopback regression database populated by the lifecycle and race suites. Have the local fixture operator create a frozen database copy named `wmpc_license_recovery` from `wmpc_license_test` while disconnected. Never use the active test database as the drill source. The regression clone includes intentionally failed transactions and synthetic historical records, not a healthy staging tenant.

1. Keep writers, workers, provider calls and mail disabled. Ensure `wmpc_drill` is disposable and inactive. Run the existing `dr-restore-drill.mjs --all-tables` procedure with the frozen **copy** as source, local administrator settings and restricted temporary directories. This drops and recreates `wmpc_drill` and writes drill metadata to the copy. Check full checksum equality; remove temporary CSVs.
2. Point `DATABASE_URL` at `127.0.0.1` database `wmpc_drill` without query parameters. From `backend`, run `npm run -s license:check -- schema` and `NODE_ENV=test node --import tsx scripts/pg-evidence/license-expansion-restore-check.ts`. The second probe reads both local databases, applying the runtime role and separate tenant scope. Only aggregate counts and invalid categories are printed. A missing category, relationship failure or different tenant-by-tenant digest fails the comparison. Do not start delivery or payment workers to verify restored rows.
3. Keep the full-catalog integrity result separate from the nine relationship checks. Check the drill’s `sequences` result separately. Neither check proves point-in-time recovery, queue replay, secret recovery or protected object restoration. Discard the disposable copies under local fixture retention rules.

### Offline workload rehearsal

From `backend`, `npm run -s license:workload` enumerates the schedule in memory and prints totals and a SHA-256 fingerprint. `npm run -s license:workload -- 1800` prints the first burst second. Only integer second indices 0–1859 are accepted. No host, credential, network transport, database or staging artifact is involved. The digest covers one JSON object per second (`phase`, `second`, `operations`), each followed by LF. The command wrapper and target settings are not part of the digest.

- Use 1,000 synthetic seller ordinals with 1,000 unit positions each. Positions 0–903 per seller are bound check fixtures. Positions 904–999 are reserved for one activation each. Do not create all short-lived pairings when preparing the schedule; any separately approved staging runner must arrange fresh fixtures as needed.
- Seconds 0–1799 plan 500 checks and 50 activations per second; seconds 1800–1859 plan 1,000 and 100. Each second includes a seller report. Forty percent of checks go to the first ten sellers. Check and activation counts are split equally between two replica ordinals. `offsetUs` is relative to the start of each second, not a measured duration.
- These are **planned attempts**, not successful completions. At these exact rates, even one failed operation can leave its window below the required completed volume. Do not convert the plan into `licensing-run.json`. Only a separately authorized hosted run can establish throughput, latency, error rates, rights invariants and actual replica distribution. Record the schedule digest with the independent measurements and follow the evidence procedure above.


## Structured policy pilot

Keep `LICENSE_POLICY_V1` empty outside disposable development or test environments. It accepts explicit `tenantId:catalogProductId` pairs only. It does not enable sales, grant staff authority, enable transfers or authorize production. Apply migration 195, regenerate clients and verify `license:check -- schema` and the tenant contract inventory. `invalidPolicy` counts structured lines missing matching independent approval or the required purchase evidence. Treat discrepancies as review cases, not revocations.

Pause affected sales and changes before enrolling on every replica. Inventory outstanding quotes, negotiated agreements, support schedules, renewals and active packages. Enrollment hides unstructured offers, so approve and publish replacements before reopening. The first structured draft, including a rejected or retired one, prevents fallback to legacy offers if configuration disappears. Before that first draft there is no durable enrollment marker. On regression pause new sales and amendments; retain the migration, readers, review history and existing entitlement checks. Reconcile affected schedules with customers; do not silently substitute a newer contract or retry a charge under changed terms. Re-enable only after restoring consistent enrollment and checking the approved catalog and existing purchase records.

## Archive pilot cutover

Apply migration 196 after the policy pilot migrations. Pause structured checkout and appeal decisions; drain old writers. Deploy matching receipt verifiers, contract inventory, API, checkout and review clients together before resuming local tests. Old clients cannot silently accept an archive. Test a structured quote, order retry, text download and independent appeal against an earlier publication. Validate UTF-8 bytes and both the document and receipt hashes. Do not enable read or write paths on inconsistent replicas. On regression pause affected writes, retain compatible readers, evidence and pending payments. Never regenerate a missing historical document or roll back to a writer omitting the digest.

Keep the original `LICENSE_POLICY_V1` and separate `LICENSE_USAGE_REVIEW_V1` pilot scopes. Turning off new structured sales does not invalidate stored evidence. Approval of retention, privacy handling, restore testing including exact document bytes, localized legal templates and access for former purchasers remains required before rollout. No indefinite retention or production approval is implied.

## Enterprise archive cutover

Development/test only. Keep the existing named agreement channel, sales and wallet gates independent. Pause offers, responses and redemptions; drain writers and inventory open quotes before migration 197. Apply the migration and deploy matching readers, writers and clients together. Check both agreement guards with `license:check -- schema`. Reconcile `enterpriseAccepted` and `invalidAgreement` before and after. No historical digest or decision is rewritten. Reissue pending legacy offers with a new reference and obtain fresh owner confirmation. Do not retroactively attach text to old acceptances. Already accepted V1 offers retain the original eligibility and deadline checks.

Verify a new private quote, download, confirmation, tax review and single debit. Retire the plan and verify the authorized original payment retry returns the same order, not a new debit. On regression pause new writes and preserve compatible readers, receipt keys and agreements. Reconcile ambiguous payments in orders before another attempt. Do not restore a writer that omits archived text. Retention, independent legal review, hosted recovery and access following owner succession remain rollout decisions.

## Amendment archive cutover

Retain existing sales, wallet, upgrade and monthly support gates. No database migration beyond 197. Pause new amendment requests and START writes, drain old quotes and stop all schedule workers before a coordinated reader, writer, checkout and worker upgrade. Keep cancellation available. Older workers cannot interpret V2 mandates. Do not downgrade a live worker, strip archive fields, replay enrollment automatically or inject consent. Test historical idempotent retries, fresh document acceptance, amount changes, cancellation and one debit under contention before resuming. Verify the original text, accepted digest and applied effect in the restored payment and cycle records; a successful base-line inventory alone is insufficient.

If rollout fails, pause collection, preserve compatible readers and STOP, reconcile committed orders and contact affected owners through approved channels. Do not silently replace the authorization, double-charge missed periods or revoke perpetual rights. Privacy and retention approval, external payment-provider testing, hosted recovery and the freeze gates remain outstanding.
