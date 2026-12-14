# Developer sandbox · D7.1 design and acceptance gates

[D7.31 Cold-start recovery](acceptance.md#d731--cold-start-recovery) · Stop the coordinator, witness and independent anchor, then reconstruct and verify their records before continuing.

[D7.30 Coordinated rollback protection](acceptance.md#d730--coordinated-rollback-protection) · Restore matching but outdated copies of both recovery histories and check them against an independent process.

[D7.29 Durable witness recovery](acceptance.md#d729--durable-witness-recovery) · Stop both the coordinator and witness at three decision points. Check their separate records before allowing recovery to continue.

[D7.28 Journal rollback protection](acceptance.md#d728--journal-rollback-protection) · Compare the journal with a separate witness so a valid but outdated decision cannot authorize promotion.

[D7.27 Recovery coordinator loss](acceptance.md#d727--recovery-coordinator-loss) · Restart the coordinator during takeover and after promotion, then verify that PostgreSQL resumed replay only once.

[D7.26 Concurrent recovery](acceptance.md#d726--concurrent-recovery) · Race two recovery supervisors, terminate the first owner and verify that only the successor can promote its database.

[D7.25 Checkpoint crash recovery](acceptance.md#d725--checkpoint-crash-recovery) · Interrupt four stages of a custody update and verify that only a confirmed retry can reopen the service.

[D7.24 Key-service recovery](acceptance.md#d724--key-service-recovery) · Restart the temporary key service twice, reject unsafe records and check revocations and audit continuity.

[D7.23 Recovery after worker loss](acceptance.md#d723--recovery-after-worker-loss) · Restore encrypted PostgreSQL media after the backup process exits, interrupt a restore worker and retry with a fresh grant.

[D7.22 Encrypted recovery](acceptance.md#d722--encrypted-recovery) · Rehearse a PostgreSQL restore across two temporary key versions and verify that invalid keys and modified backups are rejected.

[D7.21 Backup integrity](acceptance.md#d721--backup-integrity) · Test missing WAL, a corrupted backup, an early restore point and a mismatched checkpoint before promoting a verified spare.

[D7.20 Point-in-time recovery](acceptance.md#d720--point-in-time-recovery) · Restore post-backup transactions from archived PostgreSQL WAL, interrupt the first attempt and verify the retry.

[D7.19 Enterprise database restore](acceptance.md#d719--enterprise-database-restore) · Run a disposable PostgreSQL cold restore and download the checked results from Release readiness.

[D7.18 Enterprise recovery](acceptance.md#d718--enterprise-recovery) · Rehearse six controls in the Acceptance desk or run the offline fault matrix. Synthetic checks are separate from staging evidence.

[D7.17 Acceptance desk](acceptance.md#d717--acceptance-desk) · Use `/#acceptance` for candidate drift, local evidence and SDK bundle checks, and redacted reviewer downloads. No file upload or production authorization.

This is the local, single-developer slice of the [global architecture](global-architecture.md). Not a hosted tenant, public mint endpoint, new commerce engine or alternate definition of license validity.

## Communication and dependencies

```text
Developer CLI → private temporary workspace → fresh PostgreSQL + migration runner
                                        → in-memory loopback queue
                                        → isolated scenario worker, fresh identity and signing keys
Synthetic buyer + seller → test wallet order → normal line acceptance + paid issuance
Buyer → loopback Express licensing API → tenant context → verification + pairing
Installation → signed activate/check/release → normal rights and change journal
Seller plan → owner renewal quote → test wallet settlement → existing right windows
License events → normal signed delivery worker → in-process receiver → SDK verification
Scenario results → redacted SANDBOX report → stop processes + discard workspace
```

- D1 and D2 supply issuance and signed installation calls. D3 supplies owner/seller scopes. D4 and D5 supply dated rights and paid amendments. D7 supplies the local runner and receiver. D9/D10 supply scoped data access, diagnostics and isolation gates. No standalone sandbox policy engine.
- Only synthetic examples and bounded console commands. No accepted database URL, seller account, operator token, live checkout, outbound mail, payment provider, storage adapter, receiver URL or arbitrary user code. Separate disposable keys and issuer, visibly distinct test license format, watermarked HTTP and signed event output. Never infer sandbox from a client header, installation label or tenant ID. The normal build must reject test keys and the sandbox must reject live-format keys before lookup.

## Database and lifecycle

New cluster per invocation, empty database with the full marketplace migration chain; no copies from other environments. Normal tenant policies and runtime role. Synthetic tenant → users, product, digital product and plan revision → orders/items, license lines, wallet ledger → keys, rights, changes, pairings, activations and hook deliveries. Test credits have no external value. No new production columns, tables or shared queue. Each scenario owns a fresh tenant. Starting again resets all state, not only customer rights. Never export database contents, keys or request bodies. Keep secrets and detailed test results in the temporary workspace only. Local trusted host required; this is not a container for untrusted plugins.

## Independent roadmap and acceptance

1. **Local shell:** start from empty storage, migrate, run only named scenarios, stop and discard on success or failure. Reject production mode, unrecognized inputs and imported configuration. Report incomplete runs as failure, not success. Test both directions of credential format isolation and signed request origin separation.
2. **Local lifecycle:** issue a synthetic purchase, verify via HTTP, activate/check/deactivate, exercise expired use and renewal, support/update windows, replay and refund. Use fixture business dates, not an advanced security clock. Show signed webhook challenge, retry, scope checks and SDK verification without network delivery. Require real database effects and negative cases, not a mocked success response.
3. **Hosted gate (not local):** separate account/domain, deployment, identity audience, signing roots, SDK profile, private storage, network egress policy, telemetry and payment adapter. Add authenticated workspaces, quota/TTL, a business-time control, watermarked UI and exports, developer product integration, isolated interactive receiver and scenario history. Require two independent deployments to demonstrate bidirectional rejection of all artifacts, teardown after interruption and no live side effects before opening enrollment. Promote reviewed code only.

## Local quick start

Use a trusted, disposable **Linux x64** development host, non-root account, Node 22, installed backend development dependencies (including hydrated embedded PostgreSQL 17 binaries), generated Prisma client and writable `/tmp`. Use a clean backend checkout without `.env`, `.env.local`, `.env.test` or `.env.test.local`. Do not remove a working deployment's configuration to run this tool. No Docker, external database or provider account required.

From `backend/`:

```sh
npm run -s license:sandbox
npm run -s license:sandbox -- installation
npm run -s license:sandbox -- billing webhooks
```

No arguments selects all three; each name is allowed once. Each invocation builds a fresh cluster, replays the marketplace migrations and starts the local Redis-compatible helper. It invokes selected integration scenarios via Vitest, not a mock response server. The fixed scenarios emit aggregate JSON. The [interactive console](#interactive-quick-start) additionally emits per-command JSON. Use that JSON as a run record; never store keys or detailed test traces. The host does not remain online between runs.

| Scenario | What happens |
|---|---|
| `installation` | A synthetic wallet debit and paid order drive the normal generator. Verify and pair a staging installation, reject the other key format and origin, sign activation and check, release, reject a subsequent check and reconcile the paid unit. |
| `billing` | Publish add-ons, reject stale acceptance and insufficient funds, replay a support purchase, extend updates, simulate a lapsed use window in the fixture, buy slots, renew use, verify restored access, exercise refund contention and reconcile. No external funds. |
| `webhooks` | Exercise seller scope, subscription challenge, transient failure, explicit retry, signed activation/deactivation, SDK scope/freshness checks, rotation and grant loss. Delivery uses injected in-memory callbacks; the default network sender is rejected. |

A successful complete run looks like:

```json
{"environment":"SANDBOX","productionAuthorized":false,"passed":["installation","billing","webhooks"],"reset":true}
```

Require exit 0, every requested scenario and `reset:true`. Exit 1 with `failedAt` means check `preflight` (host, arguments or environment), `postgres` (native binaries, loopback and disk), `migrations` (migration replay), `queue` (local helper) or `scenarios` or `console` (scenario, interactive worker or teardown failure). A failed worker need not report partial progress. Missing or skipped tests do not count as passes. On interruption check `reset`; a hard kill or machine failure can bypass cleanup. Discard the private development environment if cleanup is uncertain.

### How to distinguish artifacts

The normal key has `WIND-` followed by eight groups. The sandbox uses `WIND-TEST-` followed by **eight additional** groups. Never classify by `startsWith` alone: `TEST` is a valid first normal group. The sandbox uses the reserved signing origin `https://sandbox.windels.invalid`, generated per-run identity secrets, per-fixture license material and a separate webhook root. Loopback HTTP responses carry `X-Windels-Environment: SANDBOX`; synthetic purchase terms and amendment documents are marked, and signed event JSON includes `sandbox: true`. Clients cannot set the server profile. These conventions are private to the runner, not new public API parameters. Production SDK pins, public contracts and real account sessions do not belong in this environment.

The optional end-to-end runner test is `WMPC_SANDBOX_TESTS=1 node_modules/.bin/vitest run tests/licenseSandbox.test.ts --maxWorkers=1` from `backend/`. It supplies unusable parent connection URLs to verify the child provisions its own dependencies. The ordinary-profile HTTP counterpart runs in the existing opt-in activation suite against its own disposable database. This is evidence for local fixtures, **not** independent hosted environments, a public developer console, native SDK certification, provider callbacks or network isolation of arbitrary code.

## Phase 2 design · interactive local console

**Boundary:** `license:sandbox console` is a separate exclusive mode, not a public endpoint. The same launcher owns the disposable cluster and queue. A private Unix socket under its temporary directory connects terminal input to one test worker. Only a fixed command vocabulary is supported, not pasted credentials, arbitrary requests, URLs or code. One active synthetic tenant and plan per console. A reset closes its HTTP listener, clears handles, receiver and history and creates a new tenant; inaccessible prior rows disappear with cluster teardown. This is logical reset, not immediate physical deletion.

**Data flow:** console → existing scoped setup and synthetic wallet → actual Express routes for owner verification, device pairing, signed installation calls, paid amendment and seller moderation. The existing webhook worker delivers only to an in-memory receiver verified by the TypeScript SDK. CLI displays allowlisted fields, not raw payloads, targets or credentials. No schema changes. One plan revision per workspace configures use duration, support, updates, slot limit and fixed synthetic renewal prices. Immutable orders, accepted purchases and journal remain in the ephemeral marketplace schema. Console history is process-local, bounded and nonpersistent.

**Time:** simulate elapsed whole days by aging only the synthetic unit's finite right windows together in a tenant transaction. This is an entitlement-window simulation, not time travel of the ledger, payment dates, notice delivery, JWTs, request signatures or rate limits. After aging, historical reconciliation may flag a deliberately shortened grant; never export this fixture as evidence of real payment coverage. A separate explicit retry control may make queued test deliveries due. No change to the production time source.

**Gates:** exercise interactive and piped input, invalid commands, activation capacity, expiry with a working signed device, paid restoration, support/update extensions, revocation, signed receiver failure and retry, redaction, history, reset, bounded inputs, quotas, deadline and exit cleanup. Reject combinations with fixed scenarios. Existing local and ordinary-profile tests must stay green. Hosted accounts, user code, external delivery, persistent storage and production enrollment remain excluded.

### Interactive quick start

From `backend/`, with the same clean host requirements as the fixed scenarios, run:

```sh
npm run -s license:sandbox -- console
```

Wait for the `SANDBOX` command list after migration replay. Type one lowercase command per line. The console also reads pipes. Example:

```text
new 1 10
activate 1
activate 2
hooks fail
hooks retry
advance 11
check 1
renew use
renew support
renew update
check 1
release 1
revoke
verify
history
reset
quit
```

`new 1 10` issues one synthetic license with one slot, ten days of use, twelve months of support, no initial update access and a 50 NGN **test-only** renewal balance. The second installation should report `ACTIVATION_LIMIT`. `advance 11` makes the first signed device report `EXPIRED`; `renew use` restores its access without pairing again. `hooks fail` and `hooks retry` should show a verified activation delivery returning 503 and then 200. No receiver URL or credentials are accepted.

| Command | Effect |
|---|---|
| `new S D` | Creates a new synthetic tenant, product, plan and paid unit. Choose 1–5 slots and 1–365 use days. The receiver verifies a signed subscription challenge. Reset before starting another workspace. |
| `verify` | Shows the owner's status, revision, slots and remaining days by right. |
| `activate N`, `check N`, `release N` | Pair and activate, send a signed installation check, or deactivate a numbered synthetic installation (1–6). |
| `advance D` | Age finite rights by D positive days, up to 3,650 days total per workspace. Does not move security clocks. |
| `renew use`, `renew support`, `renew update` | Authorizes one synthetic purchase for 5 test NGN using a fresh sandbox quote and both accepted digests. Each adds 30 days from the later of previous end and payment. Repeating the command requests another purchase. |
| `hooks ok`, `hooks fail`, `hooks retry` | Deliver up to ten due events to a successful or unavailable in-memory receiver, or make queued deliveries eligible immediately and retry successfully. Shows event topic, SDK signature verification result and simulated response code. |
| `revoke` | Seller revocation of the current synthetic license, using the current revision. Not reversible; reset for a new license. |
| `history`, `help` | Last 12 recognized workspace operations including denials, or command reference. No raw input on invalid commands. |
| `reset`, `quit` | Forget the current workspace or close the console and tear down storage. End of input also closes it. |

The launcher limits each session to three workspaces, 60 input commands and five minutes after console startup. `npm run -s license:sandbox -- console --seconds=60` shortens the deadline (1–300 seconds). Reset does not reset those quotas. The 61st line, a line over 80 bytes, or expiry ends the session. Normal API rate limits also apply. Input and output are local terminal data; never paste real keys or personal information. `passed:["console"]` means the session handler exited cleanly, **not** that every request succeeded. Inspect individual errors and `closed` reasons. Only the final launcher report with `reset:true` confirms physical workspace teardown.

## Phase 3 design · browser dashboard (local only)

The dashboard is a companion to the disposable developer console, **not** a marketplace page, public API or hosted tenant. An operator starts it explicitly on a trusted development host. No automatic database creation on page load. Do not expose this unauthenticated local tool to customers or an untrusted network.

```text
Browser tab → same-origin development adapter → one child console per session
   overview / test product → new or reset → migrated cluster + queue
   license / installation / time / playground → allowlisted console command
   receiver inspector → in-memory signed delivery, never a callback URL
   diagnostics ← redacted console results and owner decision ← existing engines
```

**Storage and authority.** No new database entities. One opaque random browser handle in session storage, never in URLs, binds a tab to a process-local console. No marketplace cookies, user-supplied URLs, general HTTP proxy, raw keys or production identity. A session holds the current synthetic plan settings, device handles by number, last observed decision, bounded redacted events and delivery attempts. Check origin, request size and command grammar before forwarding. Serialize updates, reject stale views and never automatically retry a debit. Restrict simultaneous workers, keep the console's time and resource limits, discard history on reset and drop the session on child termination. Starting the developer utility is not a production rollout. Hosted access requires separate infrastructure, authentication, audited enrollment and approval.

**Acceptance gates.** Exercise the browser adapter against a real console, not static responses: configure capacity and duration, verify activation and limits, advance past expiry and renew, inspect a signed failure and retry, check diagnostics and revoke/reset. Test independent session scope, invalid inputs, stale commands, no production data, no automatic provisioning, and teardown. Check narrow-screen navigation and keyboard-accessible controls. Fixed product type, preset operations and one synthetic license per active workspace are deliberate; arbitrary product uploads and general API traffic remain out of scope.

### Dashboard quick start

Use the same clean Linux x64 host and generated client as the console, with the frontend font assets available. From `backend/`, run:

```sh
npm run -s license:dashboard
```

Open the private port **4173** preview or `http://localhost:4173` on the development host. The listener binds all interfaces for preview compatibility; limit network access to trusted developers. Never mount it in the marketplace, use real customer accounts or expose it as a public service. No hosted login or developer authorization is provided here. Stop the process when done.

1. **Overview / Test products:** choose 1–5 activation slots and 1–365 days of use, then choose **Create workspace**. The first purchase waits for fresh migrations. Only an explicit creation request provisions a process. The fixed synthetic plan includes twelve months of support, optional updates and a 50 test NGN renewal balance.
2. **Installations / API playground:** activate one numbered device and attempt another above the limit. The playground supplies the credentials and signatures for preset verify, activate, check and release calls. It displays a redacted result, not a raw HTTP trace or arbitrary API client.
3. **Webhook inspector:** simulate an unavailable receiver after activation, then retry and compare signature results and HTTP statuses. Only the in-memory receiver is used.
4. **Time simulator / Licenses:** advance beyond the purchase window, confirm expiry, authorize a 30-day use extension with test funds, then recheck the original installation. Support and updates are independent. Revocation is irreversible for this unit.
5. **Activity log:** view the latest twelve operations, including denials. At most twelve delivery attempts are kept separately. Use **Reset** for a fresh workspace in the same session. **End session** waits for verified console teardown; closing a tab instead leaves cleanup to the five-minute timeout. Discard the host if cleanup cannot be verified.

`inspect` in the console reads the owner activation decision, synthetic wallet balance, elapsed days and numbered device handles. Most dashboard actions use one command plus an `inspect` refresh. At fewer than two remaining commands, end the session. The dashboard allows two simultaneous consoles. Its local `/lab` adapter requires a same-origin JSON request, opaque session handle and current revision for writes. A busy or stale view must be reloaded; check the activity log before retrying an uncertain payment. Same-tab refresh resumes via session storage if supported. Browsers may copy session storage into duplicate tabs; use separate browser contexts for independent sessions. Without storage, reloading loses access to that session until expiry.

### Guided SDK workspace

D7.6 adds **Integration checks** to the same private dashboard. Follow the selected SDK's local sandbox instructions at `/developer/licensing/v1#sdk` and the [worker prerequisites](sdk-conformance.md) first. A prepared runtime and OpenSSL are required. From the dashboard, choose **Run guided SDK checks** or open `/?sdk=java#integration` on port 4173. Select TypeScript, Python, PHP, Java or .NET. The PHP worker tests the standalone client, not WordPress core. This tests local source clients, not an uploaded integration or a published package.

1. **Start guided run** provisions one slot, ten use days, support and 50 test NGN. The SDK must refuse an untrusted certificate and a redirect over loopback HTTPS. A missing runtime is not a pass. Check the worker build and OpenSSL if setup fails.
2. Select **Run check** for each prompted action. The server pauses the same test scenario used by `https-<language>` after each group of assertions. Activate, replay, verify a webhook and simulate an outage. Age the rights by eleven days; use must stop independently of support. Confirm a 5 test NGN renewal for 30 days of use.
3. Publish inert 1.1.0 bytes only in the disposable workspace. Deny delivery before coverage. Confirm a separate 5 test NGN update renewal. An incorrect signer must fail without a grant. The correct pin must allow exactly one verified download matching the fixture. Nothing is installed.
4. Release the device, verify the event, reject the old binding and rehearse linked recovery with a lost reply. The replacement is also released. A failed assertion stops the run; save diagnostics, correct the setup and reset. Use a separate manual workspace for custom time jumps, plan changes or arbitrary ordering.
5. **Download report** at any stage, before resetting or ending. `installation-v1/guided-https-1` is unsigned local evidence: SDK slug, nine check statuses and a fixed diagnostic on failure. `localPass` requires all nine checks. No raw errors, requests, grants, package data, session IDs or credentials. This does **not** establish teardown, protocol-vector coverage, build provenance or production approval. **End session** for verified teardown. Run [full conformance](sdk-conformance.md) separately; do not substitute this download for the five-runtime matrix.

The same terminal console accepts `guide typescript` (or another supported slug) instead of `new`. Follow `result.guide.next` using `step activate`, `step expire`, `step renew`, `step coverage`, `step updates`, `step download`, `step release`, `step recover` in order. The two renewal steps authorize the simulated purchases. Check `failed` as well as `next`: both failure and completion stop progression. No manual commands can change a guided plan. Starting another run requires `reset`; the original session quotas and clock still apply.

### Application management

D7.7 is a **local rehearsal**, not a developer identity or production approval service. With the [dashboard](#dashboard-quick-start) running, choose **Applications** on port 4173, or open `/?sdk=typescript#applications`. Do not enter customer names, keys, real product IDs or endpoints.

1. **Register.** Choose a synthetic slug, a prepared source SDK, a product alias (Atlas, Ledger or Studio) and 7, 10 or 30 days of use. Registration alone starts no worker. The aliases label separate copies of the same synthetic licensed software, not actual plugins, themes or desktop binaries. Each run gets a fresh product, tenant and purchase. No marketplace catalogue or developer account is queried or updated.
2. **Run SDK checks.** A new private console uses that SDK and plan. Advance one day beyond the chosen use window, then complete both renewals, download verification and linked recovery. The same [nine checkpoints](#guided-sdk-workspace) apply. Download optional local diagnostics before ending. **End session** is mandatory: only a full, ordered pass matching the SDK, product and duration plus successful worker teardown makes this version **Ready**. An abandoned, failed or incomplete run cannot inherit a previous pass. A report upload cannot mark an app ready.
3. **Submit for review.** Give the temporary review code privately to the test reviewer. In a separate browser context (for example, a private window), open **Applications**, enter the code in **Review another application** and inspect the configuration and readiness before approving sandbox use or requesting changes. The applicant's current session cannot decide. The most recent inspecting context can decide once. Withdrawal invalidates that code. The applicant chooses **Refresh list** to see the decision.
4. **Manage.** A change request or revocation requires a new passing run before resubmission. Editing increments the configuration version and invalidates prior readiness and approval. Withdraw a pending submission before editing. Revoke approval before archiving. An archived application is read-only and still counts toward the local cap.

**Limits and trust.** This is an in-memory register: up to 32 portfolios on the development process, five apps per tab handle, latest 20 events per app. The original 30-minute lifetime is not extended by edits. End session tears down the five-minute console, not the portfolio. No new run starts in the final six minutes. Losing tab storage loses the handle; expiry or stopping the dashboard discards the records. The display shows a local time, not a durable audit log. Review codes are temporary, not account authentication. A separate context simulates a reviewer; it cannot establish independent human identity. Never use this as an authorization boundary. No production promotion command exists. No production key, grant, enrollment, gift-card approval or publication is issued or changed, even after sandbox approval.

Run `node_modules/.bin/vitest run tests/licenseApplications.test.mjs` from `backend/` for state transition and expiry tests. The browser suite below covers registration through teardown, two-context approval, revocation and editing with a real TypeScript worker.

### Registry storage exercise

The [D7.9 disposable PostgreSQL rehearsal](application-governance.md#d79--disposable-registry-rehearsal) runs separately from the browser. From `backend/`, with OpenSSL available, use `npm run -s license:sandbox -- registry` alone. It checks tenant isolation, lifetime of committed decisions across connections, rollback, a TypeScript HTTPS lifecycle and competing decisions before discarding the cluster. It does not persist browser applications.

### Registry lab

D7.10 runs **one new synthetic application** in PostgreSQL. It does not import the 30-minute Applications portfolio. Start the [local dashboard](#dashboard-quick-start) and open **Applications → Try a separate PostgreSQL registry** or `/#registry` on port 4173. Allow five minutes and 60 commands shared across all roles, including refreshes. Prepare the SDK dependencies first. For the tested browser path, use TypeScript and OpenSSL.

1. **Developer:** Choose a synthetic slug, personal or organization holder and SDK. Create the registry. Copy each one-time code privately to a separate participant tab (or browser profile). Never use real account information. A copied tab may share your handle; use **Open participant tab** instead.
2. **Seller:** Enter the seller code and consent to the product. The reviewer and operator can join with their own codes now. Only the host sees unclaimed codes. Leaving a role replaces its code; refresh the host to see it.
3. **Developer:** Refresh the registry and run the nine HTTPS checks. The two renewals spend simulated funds only. At Ready, **Simulate interruption** rolls back the submission. Reload: history should end at Attest, event 3. **Submit for review** should append event 4 exactly once. If a reply is lost, refresh and check history before retrying. An in-flight command or stale view requires another refresh, not a forced write.
4. **Reviewer:** Refresh and approve or request changes. The developer can also withdraw a submission. After approval, refresh and **Download governance report** to save `registry-governance.json` with the current readiness checks and committed history. This unsigned snapshot is not proof of cleanup or authorization.
5. **Operator:** Refresh, suspend and reopen, or revoke. Reopening, returning or withdrawing creates a draft with no current evidence. Only one SDK attempt is available per database: start a fresh registry for another test. Revocation is final.
6. **Developer:** Refresh and **End session** to verify disposal. Other roles can leave but cannot end the session. Browser refresh retains committed decisions while the worker is alive; expiry or worker loss is not a recovery mechanism. Do not rely on this lab for retention or backup.

See [reconciliation and recovery limits](application-governance.md#d710--registry-recovery). Browser roles are simulated. Possessing a role code does not verify a person's identity or grant marketplace permissions.

### Registry resilience drill

Run this standalone exercise from `backend/` on the same clean Linux x64 test host as the other registry scenario. It requires OpenSSL and the TypeScript SDK. It does not attach to an open dashboard or accept a database, backup path or external input.

```sh
npm run -s license:sandbox -- registry-resilience
```

Require exit zero, `passed: ["registry-resilience"]`, `productionAuthorized: false`, `reset: true` and a `registry-recovery-v1` recovery summary. The JSON contains aggregate counts and outcomes only. Save stdout if you need the report. The logical snapshot stays in memory and cannot be downloaded or imported. The existing opt-in `WMPC_SANDBOX_TESTS=1` suite also checks the exact report shape.

| Diagnostic | What to check before retrying in a fresh lab |
| --- | --- |
| `registry:setup` or `registry:worker` | Check the fixture schema, local process spawning, writer exit and receipt replay. Do not assume a lost reply means rollback. |
| `registry:capacity` or `registry:evidence` | Check available connections, lock release, local HTTPS dependencies and evidence age. Do not replace missing checks with simulated passes. |
| `registry:snapshot`, `registry:restore` or `registry:reconcile` | Check snapshot ordering, the latest pin, tenant scope when deferred constraints fire, reconstructed heads and revision bindings. Do not bypass a mismatch. |
| `registry:authority` | Check current reviewer eligibility and suspension; historical approval is insufficient. |
| `registry:report`, `registry:cleanup` or missing `reset: true` | Treat the run as incomplete. Verify the launcher stopped and discard the disposable host if cleanup cannot be established. |

Earlier startup failures use the launcher's ordinary phase names. See the [operational readiness assessment](application-governance.md#d711--operational-readiness-assessment) for tested limits and pending decisions.

### Two-cluster recovery drill

On the same clean Linux x64 host as the [registry resilience drill](#registry-resilience-drill), run this command alone from `backend/`:

```sh
npm run -s license:sandbox -- registry-disaster
```

The launcher owns both clusters and all temporary files. It accepts no external database or archive input. The second cluster is created only after the first is removed. The drill runs four local writer processes, a real TypeScript HTTPS lifecycle, a logical restore, two negative checks and a final independent comparison. It does not use the dashboard or recover any existing portfolio.

A pass requires exit zero, `passed: ["registry-disaster"]`, `reset: true`, `productionAuthorized: false`, `disaster.profile: "registry-disaster-v1"`, `checkpointMatched: true`, `parentsMatched: true` and `missingEvents: 0`. Save stdout for the aggregate report, not for recovery. Only the test process can access the temporary snapshot and revocation data.

- `source:exercise` or `source:checkpoint`: check worker availability, consent replay, HTTPS dependencies and both revocations. Never treat the base snapshot as the latest authority.
- `source:offline`, `target:postgres` or `target:migrations`: verify local disk, process cleanup and clean migration replay before a new run.
- `target:restore`, `target:checkpoint` or `target:report`: treat the result as incomplete. Check the parent projection, late revocations, committed history and independent comparison. Do not bypass a mismatch.
- `target:cleanup` or a missing reset confirmation: verify the disposable processes stopped and discard the test host if necessary.

See [measurements and limits](application-governance.md#d712--two-cluster-disaster-recovery). The existing opt-in sandbox regression checks aggregate output and rejects production or mixed-mode invocation.

### Streaming continuity drill

From `backend/` on a clean Linux x64 sandbox host, with OpenSSL, TypeScript dependencies and enough temporary disk space for three copies of the migrated test cluster, run:

```sh
npm run -s license:sandbox -- registry-continuity
```

This exclusive scenario starts a local PostgreSQL primary and physical standby. It deliberately pauses replay, checks that a stale cutover is refused, resumes replay and interrupts the primary with a transaction open. The same test process reconnects after controlled promotion. The old endpoint returns as a read-only follower, not a second writer. The launcher owns the test databases, private control socket, temporary replication role and offline seed. Do not supply database paths, ports or real credentials. The exercise is separate from the browser lab.

A successful run exits zero with `passed: ["registry-continuity"]`, `productionAuthorized: false`, `reset: true`, `continuity.profile: "registry-continuity-v1"`, `lostEvents: 0` and all continuity checks true. The JSON contains only aggregate results. The existing opt-in `WMPC_SANDBOX_TESTS=1` regression checks the output and rejects mixed or production invocations.

| Diagnostic | Response |
| --- | --- |
| `continuity:seed` or `continuity:stream` | Check local disk capacity, private directory permissions and embedded PostgreSQL availability. Use a fresh disposable run. |
| `continuity:exercise` or `continuity:lag` | Check the SDK dependencies, tenant histories and WAL catch-up. Never treat a stale read as current authorization. |
| `continuity:failure` or `continuity:promote` | Treat the writer as unavailable. A disconnect alone is not proof of fencing. Do not force a promotion. |
| `continuity:rejoin` | Check that the old endpoint remained stopped until rebuilt, the new timeline streamed and the follower rejected writes. Never start the old data directory as a writer. |
| `continuity:report`, `continuity:cleanup` or missing reset confirmation | Treat the run as incomplete. Verify both disposable processes stopped and discard the test host if necessary. |

See the [continuity measurements and limitations](application-governance.md#d713--streaming-failover-and-continuity). For a separate cold recovery with a new database identity, use the [two-cluster drill](#two-cluster-recovery-drill).

### Release readiness

Use `/#readiness` on the development dashboard to inspect the latest local SDK, governance and recovery evidence alongside the live freeze check. The dashboard never launches a collection or accepts approvals. See [collection, exports and exit codes](readiness.md#d714--release-readiness-dashboard).

### Browser acceptance test

Install OpenSSL for the guided TypeScript run. Stop the preview first so port 4173 is free. From `frontend/`, with Playwright Chromium installed or `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` configured, run:

```sh
node_modules/.bin/playwright test --config playwright.sandbox.config.ts
```

This suite starts the local dashboard, provisions real disposable consoles and exercises the browser flows without mocked endpoints. It is separate from hosted or storefront tests. The console integration command above remains independently runnable.

## D7.2 · SDK integration design and gates

**Independent slices.** First exercise the official TypeScript and Python source clients individually on the local v1 installation surface. Then run PHP, Java and .NET under their native toolchains, and separately exercise the WordPress adapter inside WordPress, including multisite. A language not executed is not passed. Live local HTTP evidence supplements, never replaces, the shared malformed-response and signature vectors. Published builds, default HTTPS transports, prior API versions, hosted environments and marketplace badge approval have separate gates.

**Communication:** fixed CLI scenario → disposable console fixture → synthetic owner purchase. Official client generates a descriptor with an ephemeral installation signer. Only the fixture owner submits a key and approves pairing. The client signs the sandbox origin and its real request bodies. A test-only transport delivers those signed requests by loopback to the existing Express application. PostgreSQL and the queue enforce ownership, binding, quota and idempotency. The seller publishes inert bytes; the host supplies an independent Ed25519 release pin. The existing console handles expiry, paid renewals and signed webhook inspection. Python runs as a separate bounded process with private pipes, not a browser plugin. No external provider, production credential, arbitrary endpoint, package execution or persistent signing key.

**Storage and acceptance:** no new schema. Each native run has a separate tenant, existing orders, rights, activation journal, versions, grant consumption and delivery history. Keep private release files inside temporary storage, removed on teardown. Require rejection of mismatched pairing, one activation on identical retry, allow → expired deny → paid restoration on the same binding, distinguish transient unavailability, independent support/update flags, no download without coverage, wrong-pin rejection before grant, exact signed bytes with one consumed record, signed release and no further valid checks. Verify activation/deactivation webhook signatures with the TypeScript receiver, including when Python drives the installation. Show only scenario names and aggregate status. A missing runtime, skipped requested case or failed cleanup is not a pass.

### Run the SDK checks

Use the same trusted Linux x64 host and clean backend working directory as the console. The two SDK scenarios are opt-in; the no-argument command still runs just installation, billing and webhooks. Run **from `backend/`**:

```sh
npm run -s license:sandbox -- sdk-typescript
```

For Python, first provision a dedicated virtual environment with the licensing extra's dependency. The runner imports the checked-out SDK source; do not put secrets in this environment. It never downloads packages during a scenario.

```sh
python3 -m venv .venv
.venv/bin/python -m pip install 'cryptography>=44'
npm run -s license:sandbox -- sdk-python
```

Each invocation starts from an empty cluster. For a faster combined rehearsal use `npm run -s license:sandbox -- sdk-typescript sdk-python`; this shares cluster startup but not tenant, product, signing material, subscription or installation. Do not combine either with `console`. The Python interpreter is fixed to `.venv/bin/python`; a missing dependency fails at `python` preflight. No fallback to TypeScript or a recorded response. Require exit zero, both requested names in `passed`, and `reset:true`. Like other fixed scenarios the report never contains the binding, key, pairing response, grant, signature, package bytes or buyer record.

The driver uses local application HTTP, not the network transport bundled with each SDK. It maps only the approved sandbox installation POST paths onto the worker's own Express socket, preserves signed JSON bytes and headers, rejects redirects and requires the sandbox response marker. The Python worker uses an isolated interpreter and pipes for requests and responses. The host injects one transport outage. The package is inert test data using the development scanner profile, not a malware scanning or installer test. The fork resolves private files inside the temporary directory; teardown removes the database, queue and packages. Do not run this fixture in an application process.

To check independent fresh-cluster runs and the existing negative protocol vectors from `backend/`:

```sh
PATH="$PWD/.venv/bin:$PATH" WMPC_SANDBOX_SDK_TESTS=1 WMPC_SDK_LANGUAGES=python node_modules/.bin/vitest run tests/licenseSandbox.test.ts tests/installationSdk.test.ts --maxWorkers=1
```

The shared TypeScript vector test is always selected. Add `WMPC_SANDBOX_TESTS=1` for the other local console scenarios. PHP, Java and .NET vectors require their own toolchains and selection. WordPress host certification is separate.

## D7.2 · native PHP and WordPress adapter design

**Two separate gates.** Run the existing PHP 8.1+ Sodium installation client on the same lifecycle as TypeScript and Python first. Then load a packaged WordPress development plugin into clean WordPress core with its own disposable site database. Neither test is evidence of public TLS transport, release approval, or a general plugin/theme installer. No new marketplace tables, routes, SDK fork, server-side minting or independent licensing policy.

**Dependencies and communication.** Synthetic owner → normal signed pairing approval → administrator in Settings → per-site adapter → bundled official PHP SDK → WordPress HTTP API → loopback sandbox via a test-only in-process HTTP filter. The host supplies fixed product, tenant, API origin, installed version, release pin and a separate random signing root outside site storage. Only the synthetic runner intercepts traffic. Keep the same signed endpoint, headers and bytes. No browser callback target or source URL. Use the existing release grant and byte verifier; never unpack, execute or automatically install a downloaded package in this slice.

**Data model.** Per-site, non-autoloaded options for one installation descriptor identity, original scope, current binding and retry references. Derive an individual Ed25519 signer from the host root and installation scope. Never save the pairing challenge, license key, buyer session, plaintext signing key, download grant or cached authorization. Every check is fresh. Reject mismatched host, tenant, product or site identity. Release before domain migration; if already moved reconcile the old installation via My Licenses, never silently rebind a clone. Reset only after confirmed release. Site management and plugin removal remain available during outages.

**Acceptance.** Independently repeat the two prior client gates, including active/expired/renewed use, outage distinction, signed update eligibility, wrong pin rejection, byte parity, exactly-once consumption, release and webhook evidence. Verify real WordPress activation, administrator controls, scoped nonce, denied low-privilege changes, no credentials persisted, domain mismatch, isolated site options and cleanup. Site switching alone is not proof of full network deployment. Keep production blocked until live transport, multisite, independent update installation review and recovery gates are exercised.

## Run PHP and WordPress

Use the same disposable Linux environment as above. From `backend/`, provide a trusted native PHP CLI at `.local/bin/php` (a symlink to the system CLI works). It must run with an empty environment, PHP ≥8.1 and native Sodium. For WordPress also provide Bash, Info-ZIP, PHP ZIP, PDO SQLite and normal core PHP extensions. Use **clean, trusted source trees**, never a configured site, at `.local/wordpress/` (WordPress/WordPress tag `6.9.1`) and `.local/sqlite-database-integration/` (WordPress/sqlite-database-integration tag `v2.2.13`, containing `db.copy`). Runtime files are ignored; the runner never installs dependencies or reads a host wp-config. Do not point either directory at customer data.

```sh
npm run -s license:sandbox -- sdk-php
npm run -s license:sandbox -- sdk-wordpress
npm run -s license:sandbox -- sdk-multisite
# Independent clean clusters plus native PHP shared vectors:
PATH="$PWD/.local/bin:$PATH" WMPC_SANDBOX_PHP_TESTS=1 WMPC_SANDBOX_WORDPRESS_TESTS=1 WMPC_SDK_LANGUAGES=php node_modules/.bin/vitest run tests/licenseSandbox.test.ts tests/installationSdk.test.ts --maxWorkers=1
```

Check the requested name, exit zero, `productionAuthorized:false` and `reset:true`. Missing dependencies fail preflight or the scenario, not a simulated fallback. The two WordPress cases build the [adapter ZIP](../../sdk/wordpress/README.md), extract it under disposable content, install real WordPress using SQLite, bootstrap again, then call core plugin activation. The network case converts the site, network-activates the plugin and creates a second subdirectory site. The primary site exercises the complete lifecycle. The second verifies independent descriptors and no inherited authorization, **not** a second paid installation. The site form, nonces and capability callbacks run inside WordPress CLI processes, not a browser. Test mail is suppressed. A test-only `pre_http_request` filter takes the SDK's WordPress HTTP arguments through the sandbox pipe; transport faults include a lost activation response and an unexpected release signer. No live TLS or native cURL connection, hosted service, MySQL certification, unrestricted network deployment, production installation or signed distribution is implied. See the opt-in updater gate below for controlled installation evidence.

## D7.2 · opt-in WordPress updater design

A fixed host mapping selects **one** separate plugin entry file or theme directory, never the bridge itself. Read the installed header from disk. During WordPress update refresh, verify fresh use and update rights and the SDK's signed stable manifest, without requesting a grant. Publish only a non-routable package reference bound to this target and release. Never supply a bearer URL. On upgrade, reject foreign packages for the mapped target and re-check the current site, rights, signed release and reference before obtaining a one-use grant. Reject unsupported archives before core extraction. WordPress owns scheduling, user permissions, deployment, backup and restoration. No automatic opt-in or new marketplace endpoints. Multisite requires explicit network configuration, network activation and main-site authority for shared files; subsite licenses are not pooled. Test with inactive synthetic code only in temporary storage, including a forced post-install failure and observation of core restoration. This does not grant deployment approval or replace an operator backup.

### Core updater rehearsal

Use the same `sdk-wordpress` (single-site plugin) and `sdk-multisite` (network classic theme) commands above. These now publish a synthetic ZIP instead of inert text for WordPress only. The fixtures use isolated content and a disposable core root for maintenance state. WordPress.org catalog replies are empty local fixtures; `wp_update_plugins()` and `wp_update_themes()` perform real discovery. The host checks the version core found, the offer shape, preservation of unrelated entries, and no grant after mismatched release signing or a stale reference. Standalone, non-installing archive checks cover a different root, a version mismatch, incompatible minimum PHP/core and a plugin dependency.

Keep the cached offer while disconnecting transport and aging rights another 31 days. No download is authorized by that offer or by paid use alone. Renew update coverage as well. First run the relevant core upgrader with an intentional post-install error. Assert the 1.1.0 files were written and core queued restoration, invoke that same core restore callback synchronously, then compare the original 1.0.0 files. On an independent second attempt, directly invoke `WP_Automatic_Updater::update()` for the fixture only: no opt-in must skip, explicit opt-in must install 1.1.0, leave no maintenance file and show no newer release. Each transfer counts once, including the unsuccessful installation: two consumed records, four synthetic renewals, 30 test NGN left and zero occupied slots after release. The standalone SDK cases still consume one download and retain 40 test NGN.

The fixture enables the core automatic updater only around the direct test call. No cron tick, external WordPress.org requests, active theme switch, activation of downloaded PHP, full shutdown timing, production scanner, failure during filesystem restore, concurrent upgrades or database rollback are tested. See [operator requirements](../../sdk/wordpress/README.md#opt-in-core-updates).

## D7.2 · installation recovery design

Use the existing owner deactivation operation even when the source site is unavailable. Release is a separate, explicit action: it closes only the selected installation and cancels that unit's pending pairings. It is never triggered by a domain change, an outage or a WordPress administrator. A replacement is a new owner-approved pairing, not a license transfer, new purchase, automatic upgrade of rights, or a second kind of slot.

Pilot only: exact test/development tenant and product. Bind the old closed activation and intended environment to the challenge and signed redemption. Require the same unit and current ownership epoch, fresh installation identity and public key, current rights and normal capacity. Serialize competing replacements under the existing unit lock; use an epoch-scoped request receipt for the old-to-new link and normal change journal, audit and webhook records. Preserve ordinary pairing bytes and semantics. No new database, endpoint or credential type.

The WordPress adapter must offer a fresh public descriptor on a restored site even if the origin, environment or signing root changed. Do not discard the original option on a failed or lost response. Owner credentials and the license key stay in My Licenses. Unchanged clones with the full original signing material cannot be distinguished locally: release remotely before approving another installation. Exercise the old and replacement sites independently in disposable storage, including a denied unrelated account, old proof invalidation, cancelled approvals, lost responses and stable retry.

### Run the recovery scenario

With the [WordPress prerequisites](#run-php-and-wordpress) installed, run `npm run -s license:sandbox -- sdk-recovery` from `backend/`. Require only `sdk-recovery` in `passed`, `productionAuthorized:false` and `reset:true`. The WordPress Vitest selection also runs it on a fresh cluster.

The lab launches two isolated WordPress installations plus a competing PHP client. Only the old non-autoloaded site option is restored, not a signing root. Move a synthetic STAGING site to a different host, root and PRODUCTION **environment label** inside the sandbox. No production origin, key, customer or external delivery is used. Confirm the destination is unavailable before approval, reject a disabled pilot and an open source, deny an unrelated owner, release remotely twice with one receipt, reject old proof and pending pairings, and refuse reuse of the source ID or public key. A dropped successful response leaves the old option intact. The competing approval fails even with a spare slot; an identical retry restores the same successor. Verify one linked audit entry, history and independent decisions, then release to zero. A separate PostgreSQL race exercises simultaneous signed redemptions and a gate change mid-pairing.

## D7.2 · Java and .NET integration design

Run each compiled client in its own opt-in scenario. Preflight the exact runner with an empty environment before starting storage. Keep client signing and release verification in its runtime; relay only approved sandbox HTTP requests and response bytes over the existing private pipes. Do not load owner credentials, database URLs or marketplace keys in the client. Exercise non-ASCII and binary data, actual signed owner-approved activation, retries, outages, independent entitlements, signed delivery, release, and a fresh linked replacement. The older v1 contract remains the default: omit the replacement field for ordinary pairings; never retry a refused replacement as an ordinary pairing. Distinguish compatibility with recorded schemas from testing an older deployed service. No production changes, route additions or migrations.

### Run Java and .NET

Use the Linux x64 non-root sandbox prerequisites above and the [five-runtime build dependencies](../../sdk/licensing/README.md). Install JDK 17, Maven, .NET 8 SDK and system libsodium including the development symlink. From the repository root:

```sh
bash sdk/licensing/prepare.sh
cd backend
mkdir -p .local/bin
ln -s "$(command -v java)" .local/bin/java
ln -s "$(command -v dotnet)" .local/bin/dotnet
npm run -s licensing-sdk:check
npm run -s license:sandbox -- sdk-java
npm run -s license:sandbox -- sdk-dotnet
```

Create the links only once. The runtimes must load dependencies without shell configuration. Missing runners fail before database creation with `failedAt` set to the runtime name. Rebuild before retesting modified sources. Each successful command for a single scenario reports just that scenario in `passed`, `productionAuthorized:false` and `reset:true`. CI selects both independent cluster tests with `WMPC_SANDBOX_JAVA_TESTS=1 WMPC_SANDBOX_DOTNET_TESTS=1`.

The service verifies installation signatures and returns online decisions. Those responses are not signed offline leases. Separately, each client checks the release signature against a pinned key and verifies package size and digest. The lab compares the exact bytes, including NUL and non-UTF-8 octets, without running downloaded code. The linked successor must retain its license, use a new activation, survive a lost reply and release its single slot. The Java transport and .NET HTTP handler are injected for this lab; the [D7.3 local HTTPS matrix](sdk-conformance.md) exercises the default transports separately.
