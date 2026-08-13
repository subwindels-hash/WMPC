# WMPC — Engineering Standards

The rules this codebase is actually held to. Every standard below is enforced by
something automated (a test, a lint rule, a gate criterion) or it is not a
standard — it is a preference, and preferences do not belong here.

Steps 201–220 (Part XVII, Enterprise Engineering Blueprint & Delivery Standards).

---

## 1. Definition of done

A change is done when **all** of the following hold. Partial completion is
reported as partial, never rounded up.

| # | Requirement | Enforced by |
|---|---|---|
| 1 | Built end-to-end (backend **and** frontend) — no orphaned half | `CLAUDE.md` §2 vertical-step rule |
| 2 | `npx tsc --noEmit` clean, backend and frontend | release gate #5 |
| 3 | ESLint 0 errors | release gate #3 |
| 4 | Backend suite green, 0 failures | release gate #4 |
| 5 | New behaviour covered by a test that would fail without it | review |
| 6 | Schema changes have a migration **and** a rollback script | census tests |
| 7 | `db:migrate:baseline:check` passes | release gate #2 |
| 8 | Docs updated when behaviour or contracts change | release gate #9 |
| 9 | Product-owner confirmation | human |

**A feature is never dropped because it needs backend work.** Build the
frontend integration point and document the API requirement, then close the
seam. Four such seams were carried and closed in Session 32.

---

## 2. Testing standards

### 2.1 Test the behaviour, not the source text

Contract tests that assert a file *contains a string* prove only that someone
typed the string. Where the logic is real, test the logic:

- Pure functions → call them with real inputs and assert real outputs.
- Ranking/probability → assert **statistically** over many runs, not once.
- Distance/currency/date maths → assert against independently known values.

> Session 32 example: `?template=CHRISTMAS` had been "wired" for a whole release
> — the parameter was passed and a string-match test was green — but it only
> ever reached a cache key. A behavioural test caught what a text match could
> not.

### 2.2 Invariant censuses are pinned deliberately

Several tests pin exact global counts (tenant-context wrappers, RLS-covered
tables, FORCE candidates). When your change legitimately moves a count:

1. Update the number.
2. **Append the reason to the inline arithmetic comment.**
3. Never delete, loosen, or `.skip` the assertion.

Adding one tenant-bound table trips **five** invariants, one of which is a
generated SQL artifact — re-run `node backend/scripts/force-rls-cutover.mjs`
(bare, no flag); do not hand-edit its output.

### 2.3 Environment-gated suites

31 suites (522 tests) need a real PostgreSQL engine and skip offline. Skipped is
not passed. They must run on staging before release, and the count of skipped
files is reported alongside every green run.

---

## 3. Data & migrations

- **Additive and idempotent.** `IF NOT EXISTS` / `DO $$` guards throughout, so a
  partially-applied migration can be re-run safely.
- **Every migration ships a rollback script** in `backend/scripts/`. If the
  rollback needs a precondition (e.g. deleting rows before restoring `NOT NULL`),
  the script performs it and says so in a comment.
- **Regenerate the baseline** and run `db:migrate:baseline:check` — the
  checked-in baseline must match the schema exactly.
- **New tenant-bound tables** follow the RFQ template byte-for-byte: role guard,
  GRANTs to `wmpc_runtime`, `ENABLE ROW LEVEL SECURITY`, and an **unquoted**
  `CREATE POLICY tenant_isolation … FOR ALL TO wmpc_runtime`. A *quoted* policy
  name parses as uncovered by the invariant tests.

---

## 4. Multi-tenancy & security

- All writes stamp `tenant_id` via `withTenantId`.
- All writers run inside `withTenantContext` GUC-scoped transactions; the base
  `prisma.$transaction(` census is **0**.
- Cross-tenant reads are explicit and named (`catalogPlatformContext()` for the
  public mall, `authIdentityContext()` for identity resolution) — never ambient.
- Secrets never enter the repo; the gate runs a tracked-file secret scan.
- Auth/RBAC changes require a test proving privilege cannot be escalated —
  self-registration can never mint `ADMIN`/`SUPER_ADMIN`.

---

## 5. Money paths

Non-negotiable, each established by a defect found in audit:

- Server-side pricing only. Never trust a client-quoted price, discount or total.
- Idempotency keys propagate through every payment and settlement call.
- All balance movement is ledgered (`WalletLedger`, `EscrowLedger`) — no
  direct balance mutation.
- Concurrency-safe: guard against TOCTOU on stock, wallet and escrow state.

---

## 6. API design

- Literal Express routes are registered **before** param routes. `/:id/click`
  registered first will silently swallow `/click`. Assert the ordering in a test.
- Validate input at the boundary with Zod, including coercion and range limits.
- Public endpoints are deliberate and documented as such; a share token is a
  credential, so a private resource returns 404 (not 403) to avoid confirming
  existence.
- Degrade rather than fail: a best-effort enrichment (geo-filter, region pricing)
  is wrapped so it can never break the primary response.

---

## 7. Frontend standards

- Server data via typed clients; demo/fallback content renders **only** when an
  API is unreachable — a valid empty response renders the designed empty state.
- Responsive verification at 1920/1440/1280, 1024×1366/768×1024, and
  430/390/375/320 with **0 px** horizontal overflow.
- Accessibility is a build requirement, not a phase: keyboard operability, ARIA,
  visible focus, and `prefers-reduced-motion` honoured by all motion.
- Performance budget: shared First Load JS ≤ **250 kB** (currently 87.3 kB);
  lazy-load below-the-fold media; AVIF/WebP via `next/image`.
- Tailwind has no fractional spacing scale — `h-4.5` silently yields a zero-size
  element. Use bracket notation (`h-[18px]`).

---

## 8. Documentation

- A behaviour change updates its doc **in the same commit**.
- Docs state what is true *now*. A shipped feature is not described as pending,
  and a pending feature is not described as shipped.
- **Verify doc claims against source before relying on them.** Several docs in
  this repo have described seams as open that were already closed, and vice
  versa. The code is the source of truth.
- Human sign-offs (WCAG audit, DR drill, executive review) are recorded only
  when performed, with a date. Absent sign-offs are recorded as PENDING.

---

## 9. Commit & branch hygiene

- Conventional commits (`feat:`, `fix:`, `docs:`, `chore:`) with a body
  explaining **why**, plus any census deltas the change forced.
- One logical change per commit; migrations ship with the code that needs them.
- Never commit generated artifacts or large datasets outside the repo's
  ignore/external-storage conventions.
