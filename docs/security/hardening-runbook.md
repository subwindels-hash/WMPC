# Security hardening runbook

**Scope:** the controls the platform enforces in code, how they are proven, and
what an external reviewer should attack first. The threat model
(`docs/security/threat-model.md`) describes what could go wrong; this document
describes what is mechanically prevented from going wrong, and how you can
check that claim yourself.

Nothing here is asserted without a way to verify it. Every control names the
test or gate that would fail if it regressed.

---

## Verifying the posture

```bash
cd backend
npm run security:check                      # repo-wide static gate
npx vitest run tests/securityHardening.test.ts   # behavioural tests
npx vitest run tests/tenantIsolation.test.ts     # tenant GUC binding contract
```

`security:check` scans every backend source file (not just the ones a test
imports) and fails CI on seven rules. It runs in the `backend-gates` job.

| Rule | Prevents |
| --- | --- |
| No interpolated `SET LOCAL "app.*"` | SQL text built from tenant identity |
| No interpolated raw SQL | Injection via `$queryRawUnsafe` / `$executeRawUnsafe` |
| Every `jwt.verify` pins `algorithms` | Algorithm-confusion attacks |
| Proxy trust is a hop count, declared before the rate limiter | Rate-limit bypass and collapse |
| Deployment targets set `TRUST_PROXY_HOPS` | A validated setting no environment supplies |
| helmet, CORS and the global limiter are applied | Silent removal of baseline middleware |
| Access and refresh secrets validated as distinct | Refresh tokens replayed as access tokens |

---

## Findings fixed on 2026-09-27

These were found by inspecting and *executing* the code, and are recorded here
because each one is easy to reintroduce.

### 1. Tenant GUCs were assembled as SQL text (latent, high impact)

`buildSetLocalStatements` built `SET LOCAL "app.tenant_id" = '<value>'` using a
sanitiser that escaped `'` to `''` **and then truncated to 128 characters**.
A value whose escaped form straddled the boundary was cut between the two
quotes of an escape pair. Proven against PostgreSQL 17 with `127 × 'a'` plus a
single quote:

```
ERROR: unterminated quoted string at or near "'aaa…a''"
```

Every transaction opened with such a context would fail. It was not reachable
in practice — tenant and user ids are numbers and roles come from enums — but
that mitigation is upstream and accidental, not a property of the code that
builds the statement. The GUCs are the input to every RLS policy, so this is
the last place to rely on luck.

**Fix:** values are no longer interpolated. `buildGucBindings` emits
`SELECT set_config($1, $2, $3)` with bind parameters; only the constant
`SET LOCAL ROLE "wmpc_runtime"` is sent as literal SQL. Verified against real
PostgreSQL that hostile values (quote at the truncation boundary,
`'; DROP TABLE users; --`, embedded semicolons and newlines, backslashes)
round-trip as inert data, and that `set_config(..., true)` does not leak past
the transaction — which matters because connections are pooled.

The previous unit test re-implemented the sanitiser inside the test file "for
unit-test parity". That is false assurance: it asserted the behaviour of a
copy, so production could be wrong while the suite stayed green — and it was.
The test now imports the real builder.

#### Correction (2026-09-27): this fix shipped broken, and the tests said fine

The replacement statement was written as `SELECT set_config($1, $2, true)` —
two placeholders — while **three** parameters were bound. PostgreSQL rejected
every tenant-scoped transaction:

```
08P01 — bind message supplies 3 parameters, but prepared statement "" requires 2
```

That is every write and every read in the application. It was caught only when
CI ran the real-PostgreSQL job, where **51 of 256 suites failed in their
setup hooks**.

Two failures let it through, and both are worth naming:

1. **The unit test asserted the SQL string verbatim** —
   `expect(binding.sql).toBe('SELECT set_config($1, $2, true)')`. It was a
   transcription of the code, so it agreed with the bug. Exactly the failure
   mode the paragraph above describes, reintroduced one section later in the
   same change.
2. **The offline suite skips every database-backed test**, so "does this
   statement execute" was never asked locally. A statement can only be proven
   by a database.

Now enforced by:

- `tests/tenantGucExecution.test.ts` (DB-gated) — executes the bindings,
  reads the GUCs back, and checks they do not leak past the transaction.
  Confirmed to fail with the original two-placeholder statement.
- The unit tests assert a **property** instead of a literal: the number of
  distinct `$n` placeholders must equal `params.length`. A string comparison
  cannot see a bind-arity error; a count can.

**Rule of thumb this earned:** a test that pins a literal your code also
produces is a copy, not a check. Assert the relationship the value must
satisfy.

### 2. Proxy trust was never declared (live, high impact)

The API runs behind the ALB defined in `infra/terraform/aws/app.tf`, but
Express was never told. `req.ip` was therefore the load balancer for every
request, and all per-IP rate limiting — the global limiter, password reset,
gift-card redemption — degraded into **one shared bucket for the entire
platform**. One client could exhaust the global limit and lock every user out,
while genuine per-client throttling never happened.

Demonstrated with five distinct client addresses through one proxy:

```
trust proxy = 0: 200 200 200 429 429   <- distinct clients throttled as ONE bucket
trust proxy = 1: 200 200 200 200 200   <- each client has its own bucket
```

**Fix:** `TRUST_PROXY_HOPS` (default `0`, `1` behind the ALB) is applied with
`app.set('trust proxy', …)` before any middleware reads `req.ip`, and is
**required to be non-zero in production** — the API refuses to boot otherwise,
so this cannot silently regress in a new environment.

It is a hop count and never `true`. `trust proxy = true` believes the
left-most `X-Forwarded-For` entry, which the client supplies, letting an
attacker mint a fresh rate-limit bucket per request. A count makes Express skip
exactly the proxies that exist; `securityHardening.test.ts` asserts that a
forged leading entry does not change the observed address.

### 3. JWT verification did not pin the algorithm (latent)

`jwt.verify` was called without an `algorithms` allowlist, letting the token
influence how it is checked. Now pinned to `HS256` on both signing and
verification, including the Windels service token.

### 4. Access and refresh tokens shared issuer and audience (latent)

Both are signed with issuer `wmpc` and audience `wmpc-api`, so only the
differing secrets stop a long-lived refresh token from verifying as a
short-lived access token. That separation was never enforced, and a
copy-pasted secret would have collapsed the boundary silently. Startup
validation now rejects `JWT_ACCESS_SECRET === JWT_REFRESH_SECRET`.

Changing the refresh audience would be the stronger fix, but it would
invalidate every live session on deploy; it is left as a deliberate follow-up
rather than performed as a side effect of hardening.

---

## Deployment requirements

| Setting | Value | Consequence if wrong |
| --- | --- | --- |
| `TRUST_PROXY_HOPS` | number of proxies (ALB = `1`) | `0` in production fails startup; too high lets clients forge their address |
| `JWT_ACCESS_SECRET` / `JWT_REFRESH_SECRET` | distinct, ≥ 32 chars | identical values fail startup |
| `RATE_LIMIT_MAX` | default 200 / 15 min | only meaningful once the hop count is correct |

When adding a proxy layer (CloudFront in front of the ALB, a service mesh
sidecar), increase `TRUST_PROXY_HOPS` in the same change. Leaving it behind
means Express treats the new proxy's address as the client and merges buckets
again — the same defect, reintroduced by infrastructure rather than code.

---

## What this does not cover

- **External penetration testing.** These are internal controls with internal
  proofs. Phase 7 remains `EXTERNAL_REVIEW_REQUIRED` in
  `docs/ops/production-status.json` until a third party has attacked it.
- **Dependency and secret scanning** run as separate CI jobs
  (`dependency-audit`, `secret-scan`); they are not duplicated here.
- **Authorization correctness.** RBAC and tenant isolation are proven by the
  RLS evidence job against real PostgreSQL, not by this gate.
