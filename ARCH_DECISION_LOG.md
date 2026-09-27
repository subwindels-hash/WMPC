# WMPC — Architecture Decision Log

Durable record of architecture decisions: the context, the decision, and the
consequences we now have to live with. Required by `CLAUDE.md` §7.

Newest entries first. A decision is only recorded here once it is **in the
code** — this log documents what was built, not what was proposed.

---

## Production hardening — release-pipeline honesty (2026-09-27)

### ADR-PH.1 — Provenance comes from the path that works, not the path that is fashionable

**Context.** `Release artifacts` failed on every push to `main`. Both matrix
legs died at `actions/attest-build-provenance` with *"Failed to persist
attestation: Feature not available for user-owned private repositories"*
(runs 36305685627 and 36322578515). The step sits after the image push, so
the images were correct each time; what the failure destroyed was the SBOM
evidence upload and the release summary — skipped as downstream steps — and
the `Staging deployment` run, which requires a successful release and was
skipped. CI run 36321715468 was green in all seven jobs plus the release
gate; the delivery chain behind it was broken end to end.

**Decision.** Attempt the GitHub attestation only when the repository is
public, and produce SLSA v0.2 provenance unconditionally with cosign, over
the same keyless path that already carries the SPDX SBOM successfully here.

The condition tests visibility alone and therefore under-attests on purpose.
Provenance for a non-public repository is an entitlement rather than a
feature, so an organisation-owned private repository on a plan without it
fails identically; a narrower "private **and** user-owned" test would read as
precision and still break those releases. Skipping an attestation a
repository could have had costs provenance that cosign has already supplied.
Attempting one it cannot have costs the whole release, and only one of those
is recoverable inside the run.

**Consequences.** Provenance is now a predicate this repository generates
(`scripts/ci/build-provenance-predicate.mjs`) rather than a service it asks
for. That means owning its honesty: it declares `reproducible: false` and
incomplete environment/materials, because the build reaches the network and
does not enumerate its inputs. The workflow also runs the operator's own
`cosign verify` / `verify-attestation` against the digest it just published,
so "the image carries attestations" is checked rather than printed into a job
summary — which is what the previous workflow did, during the very runs where
the attestation had just failed. A skipped GitHub attestation emits a
`::notice::`; a green run never implies provenance it does not have.

### ADR-PH.2 — A gate that degrades quietly is not a gate

**Context.** Three places stated that the release gate runs
`verify-inventory.mjs --strict`: the script's own usage text, the
documentation-governance runbook, and a test literally named *"refuses to
call a number verified when nothing measured it"*. Criterion 14 assembled the
evidence flags and never passed the flag. A failed artifact download
therefore degraded in silence to checking the eight derived values and still
printed `inventory N values confirmed`. `actions/download-artifact` does not
fail on a pattern that matches nothing, so nothing would have reported it.

**Decision.** Pass `--strict` unconditionally; fail the `release-gate` CI job
when the evidence files do not arrive; and make the gate self-sufficient
outside CI by reusing the runs it already performs — criterion 4 executes the
backend suite and criterion 5 executes `next build`, so their output becomes
the evidence rather than a reason to skip the check.

**Consequences.** `sh()` now merges stderr on the success path as well as the
failure path. It had to: vitest and Next.js print their summaries there, so a
*passing* criterion 4 could never read its own test count and rendered
`(? tests)` on every green run. The same blindness is why criterion 14 could
not have reused those runs before.

### ADR-PH.3 — Guard the surface a person actually reads

**Context.** The inventory gate guarded `production-status.json` and nothing
else. On 2026-09-27 that file carried the corrected 2,463 / 120 / 311 while
`production-readiness-status-2026-09-27.md`, published the same day and
linked from it, still read 2,369 / 90 / 304 — every value pre-correction.
`TEST_REPORT.md` cited a third set. The runbook documenting the fix recorded
the wrong corrected value (310) for the defect it was written to describe.

**Decision.** `PROSE_CLAIMS` in `verify-inventory.mjs` now matches the
inventory sentences in the living documents and fails when they disagree with
the guarded value. Prose is compared against `verifiedInventory` rather than
against a fresh measurement: that block is already checked against the system,
and the invariant worth enforcing here is that no living document contradicts
it — which holds without run output and so runs on every push.

**Consequences.** The hosted-CI evidence pointer was also frozen by a test
asserting the literal run id `36276839836`, so refreshing it meant editing the
guard. It had stayed on a push run from a feature branch that was since merged
and deleted while two newer green runs on `main` went uncited. The assertion
now checks properties — real id, derived url, `main`, push-triggered — and
that every document citing a run cites the same one.

### ADR-PH.4 — Hardening one copy of a duplicated primitive is not hardening

**Context.** Phase 11 made an unconfigured SMS provider a production failure
and stopped the dev sink printing message bodies, and proved it with a test
that read `notification.worker.ts` as a string. There were two `sendSms`
implementations. `giftCardDelivery.service.ts` still returned `true` with no
provider configured, in every environment; `deliverDistribution` read that as
success, set the distribution to SENT and wrote a lifecycle event. A gift card
is a bearer instrument: the platform recorded a code as delivered to a
recipient who was never sent it, and the evidence trail agreed.

**Decision.** One transport in `src/utils/sms.ts`, shared by both callers. The
guard counts implementations across `src/` instead of naming a file, so a
third copy fails the build; `smsTransport.test.ts` runs the transport rather
than reading it.

**Consequences.** Writing that behavioural test surfaced a second defect in
the phase-11 primitive itself: `redactText` masked identities but not
credentials, and `SECRET_KEYS` only reaches values held under a key in an
object. The string a failed provider call actually produces —
`POST … failed with Bearer eyJ…`, `…?api_key=sk_live_…` — went to the log
intact at every `redactError` call site. `redactText` now strips credentials
before masking identities, in that order, so masking digits cannot leave a
mangled-but-usable fragment that no later pattern matches.

A third defect surfaced while restructuring those fixtures (ADR-PH.5): the
JSON-literal pattern required a closing quote, so `{"access_token":"ya29.…`
truncated mid-value — exactly what a log shipper writing a size-capped line
produces — matched nothing and shipped the token intact. The closing quote is
now optional (`(["']|$)`) and a truncated-value fixture holds the line.

### ADR-PH.5 — A secret scanner firing on a test fixture is fixed in the fixture, not in the scanner

**Context.** `logRedaction.test.ts` has to feed `redactText` credentials that
look real, or it proves nothing about the patterns it claims to test. Two
fixtures were realistic enough to be indistinguishable from live keys —
an `AKIA…` access-key id and an `sk_live_…` Stripe key — and the full-history
gitleaks job failed the PR on both.

**Decision.** The fixtures keep their realism at run time and lose it at rest:
a `cred(prefix, body)` helper joins the halves when the test executes, so
`redactText` still receives a complete, correctly-shaped credential while the
repository stores no live-looking literal. Suppression was rejected in both
available forms — an inline `gitleaks:allow` comment and a `.gitleaksignore`
entry — because each one buys a green scan by teaching the scanner to skip a
line, and the next real credential committed to that line inherits the
exemption. The default ruleset stays unmodified; no config override was added.

**Consequences.** Scanner findings cannot be reproduced locally from this
environment — Actions blob storage and GitHub release assets are both
unreachable, so neither the SARIF artifact nor the gitleaks binary can be
downloaded. Offenders were located instead by grepping the PR diff with
gitleaks' own published rule regexes, which is the reproduction path to use
when a future scan fails: the annotations API gives the verdict, the published
rules give the location.

---

## Session 42 — Parts XVI & XXI proper implementation (2026-08-15)

### ADR-42.1 — Spec steps are implemented by mapping to existing modules and building only the genuine gaps

**Context.** The spec text for Steps 191–200 and 271–280 arrived 2026-08-15.
The previous placeholder attempt was reverted (session 37) because it rebuilt
everything from scratch without migrations (models that never reached the
database, controllers that never existed). Rebuilding 20 steps from zero
would duplicate a dozen existing modules.

**Decision.** AUDIT → MAP → REUSE → EXTEND. Every step was audited against
the platform; 18 of 20 map to existing modules (mapping + evidence recorded
in `docs/part-xvi-xxi-coverage.md`). The two genuine gaps were implemented
end-to-end with the full discipline (additive migration + baseline regen +
RLS policies + rollback + backfill audit + FORCE cutover + census re-pins +
tests): **Step 191 AI Commerce Assistant** (a GROUNDED assistant — replies
composed only from verified platform data via an injected provider; never
invents prices/availability/order status) and **Step 192 Advanced Product
Discovery** (similar + frequently-purchased pairs rebuilt from real order
history). New assistant/discovery tables are tenant-bound with the standard
`tenant_isolation` policy.

**Consequences.** The spec-gap registry rows for Parts XVI/XXI flip from
⬛ N/A to ✅ without inventing requirements (the owner supplied the text).
The grounded-reply doctrine is test-pinned (unknown data → explicit
not-found, no fabricated status). The 4 new tables join the FORCE-RLS
census (685 tenant tables), keeping the isolation guarantees uniform.

## Session 41 — Component-library package (2026-08-15)

### ADR-41.1 — The component library is token-only, zero-dependency, and its token usage is drift-locked

**Context.** STEP 211/227 requires a design-system package; tokens were
derived but pages stayed styled ad hoc. A Tailwind-coupled component package
would silently diverge from the token system (or drag Tailwind into every
consumer); a dependency-heavy UI kit contradicts the platform's
zero-vulnerability posture.

**Decision.** `packages/wmpc-ui` (`@wmpc/ui`) ships 13 React primitives
styled **exclusively from `var(--wmpc-*)` CSS custom properties** via inline
styles — no Tailwind at runtime, no dependencies beyond React. The token set
was extended honestly at the sources (status palettes in `tailwind.config.ts`
+ semantic status vars in `globals.css`) so the generator keeps deriving
everything (`tokens:check`). A derived component catalog (`ui:check`) and a
test-pinned **token drift lock** (every token the package references must
exist in the derived stylesheet) make divergence impossible to ship.

**Consequences.** The package works in any React app that loads the token
stylesheet; new tokens must be added through the derived pipeline (sources →
generator → stylesheet) or the guard fails; the `/design-system` page is the
living proof of the system (built, 252 static pages). Publishing to a
registry remains operational (no credentials in the sandbox).

## Session 40 — Documentation portal (2026-08-15)

### ADR-40.1 — The documentation portal is generated from committed markdown into a self-contained artifact

**Context.** STEP 212/233 requires a documentation portal; the audit row read
"🟡 25 root `.md` files + `documentation_volumes`/`documentation_pages`
tables, but no built portal." A hand-curated portal would drift from the docs
within days; a CMS-backed portal would duplicate content into a database
without a synchronization path.

**Decision.** `scripts/generate-docs-portal.mjs` derives the portal from the
repository's committed markdown: a **self-contained single-file HTML portal**
(embedded rendered content, searchable sidebar, artifact catalogue — zero
network, zero runtime dependencies), a machine-readable `index.json`
catalogue, and a frontend `/docs` + `/docs/[slug]` section (SSG). The
existing 16-volume `documentation_volumes`/`documentation_pages` API is
seeded from the same catalogue by a DB-gated script. Output is deterministic
and byte-stable, guarded by `docs-portal:check` + tests + CI + the release
gate.

**Consequences.** Any doc edit without a rebuild fails CI (the guard makes
drift impossible to ignore). The portal works everywhere — file://, any
static host, or the app's `/docs` routes. The catalogue is the single source
for three consumers (static portal, frontend pages, DB seed). Residual
honesty: the DB seed is database-gated (staging), and the portal HTML is
structurally verified by tests rather than eyeballed in a browser.

## Session 39 — SDKs (2026-08-15)

### ADR-39.1 — SDKs are generated from the OpenAPI contract, zero-dependency, with per-language honest typing

**Context.** STEP 217/222 mandates SDKs for JS/TS/PHP/Python/Java/.NET; the
audit row read "🔴 No `sdk/` directory." A hand-maintained SDK per language
would drift within days; a dependency-heavy generated client (openapi-generator
style) would contradict the platform's zero-vulnerability posture and could
not be built here anyway (no Java/PHP/.NET toolchains, no registry egress).

**Decision.** `scripts/generate-sdk.mjs` derives one operations file per
language from the OpenAPI document (itself router-derived), with
hand-written, zero-dependency runtimes (fetch / stdlib urllib / stream
contexts / JDK `HttpURLConnection` / `HttpClient`+`System.Text.Json`).
Typing is honest: path params become typed arguments; untyped
`x-schema-derived: false` shapes stay untyped (`Record<string, unknown>` /
`object` / `mixed` / `Object` / `object?`) — the gap is preserved, never
papered over. Auth is bearer + `X-Tenant-ID`; tenant isolation stays
server-side RLS.

**Consequences.** The SDKs cannot drift from the API surface (`sdk:check`
byte-stable, per-language parity pinned by 6 guard tests, TS typechecked and
Python AST-verified in CI). As REST schemas are hand-authored in OpenAPI,
SDKs gain typed bodies/responses automatically on regeneration. The honest
residual: Java/PHP/.NET compile + live end-to-end integration are
operational evidence, recorded as such.

## Session 38 — Infrastructure as Code (2026-08-15)

### ADR-38.1 — IaC ships as three layers (Dockerfiles / Terraform / Helm) with a structural guard, because the sandbox cannot execute them

**Context.** STEP 206/226 requires Dockerfiles, Terraform, Kubernetes
manifests. The sandbox has no `terraform`/`helm`/`docker` binaries and no
egress to HashiCorp/Helm registries, so "verify it like the other artifacts"
(execute the tool) is impossible here.

**Decision.** Author the full three-layer IaC (Dockerfiles with offline WASM
Prisma client generation so images build in egress-restricted CI; a single
AWS Terraform root — VPC, RDS PostgreSQL 16, ElastiCache Redis 7, ECS Fargate
behind an ALB, SSM secrets, autoscaling; a Helm chart with a
`prisma migrate deploy` pre-install/pre-upgrade hook) and enforce a
**structural** drift guard (`infra:check` + tests + CI + release-gate #13):
file presence, YAML parse, Helm template strip-and-parse, Dockerfile hygiene,
Terraform brace/block checks. Execution (`terraform validate`, `helm
template`, `docker build`) is recorded as operational evidence, never claimed
as done.

**Consequences.** The IaC cannot silently rot: any edit that breaks YAML
structure, removes the non-root user, unbalances a template or drops a core
resource fails CI. The remaining gap is honest and visible: real-tool
validation on a provisioned runner before first deploy. The frontend image
now requires `output: 'standalone'` (added to `next.config.mjs`), which has
no dev-mode impact and is the Next.js-blessed production path.

## Session 37 — GraphQL schema artifact + main-branch corruption repair (2026-08-15)

### ADR-37.1 — The GraphQL contract is derived from Prisma schema + OpenAPI, never hand-written

**Context.** STEP 201/222 requires a GraphQL schema; the audit row read
"🔴 No `.graphql` file anywhere. REST-only." A hand-written SDL over a
684+-model platform would drift within days and could invent surface that
does not exist.

**Decision.** `scripts/generate-graphql.mjs` derives the SDL from the two
existing drift-guarded sources: the Prisma schema (type system, via the same
offline WASM `getDMMF` the baseline generator uses) and the OpenAPI document
(operations, itself router-derived). Every REST operation becomes exactly one
Query/Mutation field; untyped `x-schema-derived: false` responses return the
`JSON` scalar with an explicit docstring marker. Byte-stable `--check` output,
pinned by `graphql:check`, a 5-test guard file, a CI step, and release-gate
criterion #13.

**Consequences.** The SDL cannot drift from the implementation (regenerating
after any route/schema change keeps it exact). The `JSON` escape hatch means
untyped REST shapes stay visibly untyped in GraphQL instead of being masked —
as OpenAPI schemas get hand-authored, the SDL gains typed payloads
automatically. A runtime GraphQL endpoint is now a wiring task against a
stable contract, not a design task.

### ADR-37.2 — main was shipping a corrupted Prisma schema; the placeholder batch was reverted, the spec docs kept

**Context.** Commit `3c91558` ("Steps 271–280 placeholders") overwrote the
15,141-line `prisma/schema.prisma` with a 24-line routes file
(`@@ -1,15141 +1,24 @@`), and its 77-file batch broke the build (157
typecheck errors: 19 routes importing a non-existent `rbac` export, 4
controllers referenced but never created, services using Prisma models that
were never migrated and never existed in the baseline). The batch also added
21 step-spec docs defining Parts XVI (191–200) and XXI (271–280) — the two
ranges the tracker records as ⬛ N/A (never supplied in spec material).

**Decision.** (1) Restore `schema.prisma` from `2f82bf6` (the last
baseline-consistent version — `baseline:check` regenerates byte-identical:
700 models / 73 enums / 700 tables / 6,773 columns) and regenerate the Prisma
client. (2) Revert the 80 broken backend/frontend files of the placeholder
batch — restoring a green tree (typecheck 0, lint 0, 2,079 offline tests
passing) beats shipping a phantom "Part XXI complete". (3) Keep the 21 spec
docs: they are the product owner's written intent and the correct basis for a
future proper implementation (models + migrations + RLS + tests), which
remains on the honest-remaining list.

**Consequences.** The tracker's spec-gap registry (191–200 / 271–280 = ⬛ N/A
until owner-defined) stays consistent: the steps now have spec *text* but no
implementation. Any future session can implement them against the kept docs
without re-deriving requirements. The corruption class (schema file replaced
by a copy of a routes file during a large batch) is now visible in history and
guarded by `baseline:check` in CI + release gate.

---

## Session 32 — Release gate, seasonal homepage & the four Christmas seams (2026-08-13)

### ADR-32.1 — Seasonal homepages are a template variant, never a replacement

**Context.** HOMEPAGE 6 (Christmas) had to ship without disturbing the five
existing homepage designs or any marketplace subsystem.

**Decision.** Model every homepage as a `HomepageTemplate` enum member with its
own component directory and its own config row. `HomepageRenderer` selects a
branch; `MARKETPLACE` remains the default. The Christmas branch is additionally
gated by `campaignIsLive` with a `fallbackTemplate`, so the seasonal design
self-retires when the campaign window closes instead of needing a deploy.

**Consequences.**
- Adding a variant touches 10 defined places (enum → migration → seed → types →
  renderer → components → admin labels → artwork → contract test → doc). The
  pattern is written down in `CHRISTMAS_HOMEPAGE.md` so it stays mechanical.
- `Record<HomepageTemplate, string>` maps in the admin/store pages force every
  new member to be handled — a deliberate compile-time completeness check.
- Cost: six parallel component trees. Accepted, because the alternative
  (one configurable mega-homepage) couples unrelated seasonal redesigns.

### ADR-32.2 — Config-driven announcement bars need campaign attribution, not fake rows

**Context.** Seasonal announcement bars live in the homepage `config.announcement`
JSON, so they have **no** `Announcement` table row. The frontend was already
posting clicks, but there was no id to attribute them to and the route rejected
them.

**Options.** (a) Insert a synthetic `Announcement` row per campaign. (b) Make
attribution independent of the table.

**Decision.** (b). `announcement_clicks.announcement_id` became nullable and
gained a `campaign` key plus a `(campaign, created_at)` index. Config-driven
bars write a campaign-attributed row; DB-backed announcements are unchanged.

**Consequences.**
- Rejected (a) because synthetic rows would pollute the announcements admin
  surface and every query that lists real announcements.
- The nullable FK is the price of admission; the rollback script deletes
  campaign-only rows before restoring `NOT NULL`, so it is genuinely reversible.
- `POST /announcements/click` is registered **before** `/:id/click` — an Express
  param route silently swallows a literal sibling registered after it. Pinned by
  an ordering assertion in the contract test.

### ADR-32.3 — Seasonal merchandising re-ranks, it never filters

**Context.** `GET /storefront/feed?template=CHRISTMAS` accepted the parameter but
it reached only the cache key, so it looked wired while changing nothing.

**Decision.** `weightedShuffle` takes an optional per-product multiplier. The
feed applies a bounded `SEASONAL_BOOST` to products matching the season by name,
tags or category — **multiplying** the existing quality weight rather than
filtering the candidate pool.

**Consequences.**
- Nothing is hidden. Ranking still respects rating and sales, and every product
  keeps a non-zero selection probability, so non-seasonal vendors are never
  excluded from the storefront during a campaign.
- Verified statistically (2,000 shuffles) rather than by string-matching the
  source, because "the parameter is passed" was exactly the bug being fixed.
- A hard filter was rejected: it would have made a marketing campaign silently
  de-list most of the catalogue.

### ADR-32.4 — Reverse geocoding uses our own city table, not a third-party provider

**Context.** The location selector's "Use current location" needed
coordinates → city. Provider credentials are an open blocker
(`PRODUCTION_READINESS.md` §4).

**Decision.** Resolve to the nearest active city in the existing WMPC `cities`
table by haversine great-circle distance, with a bounding-box prefilter
(±`maxKm` converted to degrees) so the query never scans the whole table.
Outside range returns `matched: false` rather than an error.

**Consequences.**
- No new credential, no new vendor dependency, no new failure mode — and it
  reuses the same rows that already drive delivery, vendors and region pricing,
  so a resolved location is guaranteed to be one the marketplace can serve.
- Accuracy is bounded by city coverage, not by street-level precision. That is
  the correct resolution for a *delivery destination*; a provider adapter can
  refine it later behind the same endpoint.
- Distance maths verified numerically against known real-world distances
  (Abuja→Lagos 525.9 km, London→Paris 343.6 km), not asserted by string match.

### ADR-32.5 — Census invariants are updated with an arithmetic trail, never re-baselined

**Context.** Tenant-isolation tests pin exact global counts (e.g. 869
`withTenantContext(getServiceContext)` wrappers). Adding any tenant-bound
service function or table trips several at once.

**Decision.** When a count legitimately changes, increment it **and** append the
reason to the inline arithmetic comment. Never delete or loosen the assertion.

**Consequences.**
- Adding a tenant-bound table trips **five** invariants, including a *generated*
  SQL artifact (`scripts/force-rls-cutover.mjs` must be re-run, not hand-edited).
- The comment trail is the audit record of why the number is what it is, which
  is what makes the assertion meaningful rather than a rubber stamp.

### ADR-32.6 — The release gate reports red rather than lowering its own bar

**Context.** `node scripts/release-gate.mjs` failed 5 of 12 criteria, all of
them documentation attestations. The quickest "fix" was to weaken the checks.

**Decision.** Write the missing documents truthfully and leave the checks alone.
Where a criterion needs a **human** sign-off that has not occurred (WCAG audit,
executive review, product-owner confirmation), record it explicitly as PENDING.

**Consequences.**
- The gate's own header promises it "never fabricates a human sign-off". Docs
  written to satisfy it must honour that, or the gate becomes theatre.
- Consequence accepted: the platform is *documented as not yet released*. The
  gate can pass its file-presence checks while the readiness docs still say, in
  plain text, which sign-offs are outstanding.

---

## Earlier decisions (carried forward)

### Multi-tenancy: `withTenantId` on writes, `withTenantContext` on transactions
All writers run inside GUC-scoped transactions; identity-resolution reads use an
explicit `authIdentityContext()` and the public catalogue uses
`catalogPlatformContext()` because the marketplace is deliberately a
cross-tenant mall. Recorded in full in `GAP_ANALYSIS.md` §6 and
`docs/ops/force-rls-cutover-plan.md`.

### RLS rollout: ENABLE first, FORCE per-domain behind staging evidence
`ENABLE ROW LEVEL SECURITY` + `tenant_isolation` policies are live across the
tenant-bound tables; `FORCE` is being flipped per domain only with staging
PostgreSQL evidence, because a premature FORCE flip locks out the very
migration/backfill jobs needed to finish the rollout.

### Money paths: server-side pricing, idempotency, escrow ledger
Checkout never trusts client-quoted prices or discounts; settlement, escrow and
wallet movements are ledgered and idempotent. Established during the Session 2
and Session 4 audits after both were found concurrency-unsafe.

### Platform Feature Control System
**167** capabilities across 33 modules behind a feature registry so subsystems
can be toggled without deploys. Evidence + seam map: `FEATURE_CONTROL_SYSTEM.md`
(committed 2026-08-14, session 33).

> **Count corrected 2026-08-14.** This entry previously read "132 capabilities".
> Re-counting `platformFeatureControl.catalog.ts` gives **167** — the catalog had
> grown by 35 without the docs following. The module count (33) was correct. The
> catalog shape is now pinned by a census in
> `backend/tests/platformFeatureControl.test.ts`, so the two can no longer drift
> apart silently.
