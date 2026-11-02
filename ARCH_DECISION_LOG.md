# WMPC — Architecture Decision Log

Durable record of architecture decisions: the context, the decision, and the
consequences we now have to live with. Required by `CLAUDE.md` §7.

Newest entries first. A decision is only recorded here once it is **in the
code** — this log documents what was built, not what was proposed.

---

## Session 41b — WMPC Gift Card → account wallet (2026-10-26)

### ADR-41b.1 — Wallet is the customer surface; gift-card store remains the money path

**Context.** Customers already had owner-id redeem-to-wallet on `/gift-cards`,
but the account wallet page only showed third-party trading status. A holder
with a printed/emailed WMPC Gift Card code had no way to put that value on
the wallet they actually spend from.

**Decision.** Add `POST /api/v1/wallet/redeem-gift-card` as the account-money
entrypoint. It delegates to `giftCardStore.redeemGiftCardCodeToWallet` /
`redeemGiftCardToWalletSecure` — the same conditional-claim, PIN, region, FX
and double-entry path. Unowned bearer cards are claimed onto the redeeming
account (code is the credential, same as checkout); owned-by-other cards stay
rejected. No second wallet, ledger, or cash-out.

**Consequences.** `/wallet` and mobile Wallet become the place customers
redeem WMPC Gift Cards. Third-party trading remains a separate, feature-flagged
module. OpenAPI/GraphQL/SDK pick up the new routes from the Express tree.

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
  pattern is written down in `docs/modules/CHRISTMAS_HOMEPAGE.md` so it stays mechanical.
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

### ADR-38.1 — Gift-card wallet credit requires provider-confirmed, matched cash settlement

**Context.** WMPC already has a first-party WMPC Gift Card platform and a separate external-gift-card sales marketplace. Neither establishes that customer-submitted Apple/Steam/Amazon/etc. cards have been recovered as cash by WMPC. A verified card or accepted buyback request is not cash backing for a wallet liability.

**Decision.** Keep third-party gift-card buyback as a third, separate module. Reuse the existing Wallet/WalletLedger and bank payout systems; do not create a gift-card balance or parallel payout ledger. Credit only when a provider event/poll explicitly confirms final financial settlement with a settlement reference and amount equal to the accepted immutable quote. Verification, acceptance, and pending settlement are non-credit states. Withdrawals reserve funds and debit the wallet only after final provider payout success; failure releases the reservation and reversal uses one compensating ledger entry.

**Consequences.** Providers and catalogue products default disabled. No approved buyback provider, provider credentials, sandbox settlement evidence, or legal/commercial approval is present. Reloadly remains issuance-only. A generic REST adapter is only a disabled integration contract, not a production provider. Production enablement requires the official provider contract/docs, supported card capability matrix, settlement guarantee, sandbox evidence, legal/compliance approval, and reconciliation evidence.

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
