# Production-Readiness Execution Evidence — 2026-08-20

> Session working branch: `arena/01a01e58-shop` (from `main` @ 4438d10).
> Governing directive: FINAL PRODUCTION COMPLETION DIRECTIVE — WINDELS MARKETPLACE COMMUNITY (15 phases).
> Scope of this session: Phase 1 (CI/CD) staging + dependency/security remediation evidence. External-account and infrastructure-dependent phases remain BLOCKED on provisioning (documented in `PRODUCTION_READINESS_STATUS.md`).

## 1. Phase 1 — CI/CD pipeline

### Workflow authored (full required check list)

`docs/ops/ci-workflow.yml` (committed) / `.github/workflows/ci.yml` (working-tree activation copy).

| Job | Required check | Implementation |
|-----|----------------|----------------|
| backend-gates | install, baseline/schema drift, typecheck, lint, OpenAPI validation, GraphQL validation, event catalog, IaC validation, SDK drift, docs-portal drift, SBOM generation+drift, SBOM signature verification (key-gated), observability config validation, offline tests | `npm ci` → `db:generate:offline` (pure-WASM Prisma, no binaries.prisma.sh egress) → drift guards → `vitest run` |
| frontend-gates | install, lint, typecheck, design-token drift, component-catalog drift, production build | `npm ci` (incl. `packages/wmpc-ui`) → `eslint src/` → `tsc --noEmit` → `next build` |
| mobile-gates | install, lint, typecheck, tests | `npm ci` → `eslint` → `tsc --noEmit` → `jest --ci` |
| dependency-audit | dependency/security audit | `scripts/ci/audit-gate.mjs` per workspace (no install; lockfile audit vs committed exceptions registry) |
| secret-scan | secret scanning | gitleaks action, full history |
| rls-evidence | migration validation, RLS validation, tenant isolation, DR drill | real embedded PostgreSQL 17.10: 77/77 migrations, FORCE-RLS cutover, two-tenant + RFQ negative tests, DB-gated suites, 43 read-posture probes, backfill census, DR restore drill |
| release-gate | release gate | `scripts/release-gate.mjs` (13 criteria), `needs` all upstream jobs |

Triggers: push to `main`, `release/**`, `arena/**`; PRs to `main`. No bypass path.

### Push rejection (external blocker, re-verified today)

```
git push origin arena/01a01e58-shop
 ! [remote rejected] arena/01a01e58-shop -> arena/01a01e58-shop
   (refusing to allow a GitHub App to create or update workflow
    `.github/workflows/ci.yml` without `workflows` permission)
```

The GitHub App backing this repository still lacks `workflows: Read and write`. GitHub rejects the **entire push** when the workflow file is present, so the activation copy is held outside pushed history. **Required human action:** reconnect the GitHub App with the `workflows` scope, then run:

```
cp docs/ops/ci-workflow.yml .github/workflows/ci.yml
git add .github/workflows/ci.yml && git commit -m "ci: activate" && git push
```

All non-workflow Phase-1 deliverables were pushed successfully (branch `arena/01a01e58-shop`).

### Audit gate verification (local, 2026-08-20)

| Workspace | Result |
|-----------|--------|
| backend | ✅ PASS — 0 vulnerabilities |
| frontend | ✅ PASS — 0 vulnerabilities |
| mobile | ✅ PASS — 6 registered high (image-size) + 24 moderate warnings |

Negative tests: stale registry entry → FAIL (exit 1) as designed; unregistered high advisory → FAIL as designed.

## 2. Dependency remediation evidence

### Backend — 4 high → 0

- Advisory: `deepmerge-ts <8.0.0` (GHSA-ggr8-5vv4-36mx) via `@prisma/config` → `@prisma/internals`.
- Fix: npm override `deepmerge-ts: ^8.0.0` → installed 8.0.1.
- Verification: `db:generate:offline` ✅ (718 models, 79 enums), `db:migrate:baseline:check` ✅, `typecheck` ✅, `lint` ✅, offline suite ✅ (2309 passed, 1 transient portal-drift failure fixed by regeneration; 2 earlier failures — SBOM + portal drift — were expected consequences of lockfile/doc changes and cleared by regeneration).

### Frontend — 9 high → 0

- `next` 14.2.35 → **15.5.23** (14.2.x no longer receives security fixes), `eslint-config-next` 15.5.23.
- Overrides: `postcss ^8.5.26` (XSS/source-map advisories), `sharp ^0.35.3` (libvips CVEs); `nanoid` fixed via `npm audit fix`.
- Next 15 migrations: `next lint` → `eslint src/`; `docs/[slug]` params → `Promise`; `s/[store]/[[...slug]]` already async-ready.
- **Real defect surfaced and fixed:** `sitemap.ts` backend fetch had no timeout — build hung 3×60s and failed whenever the API was unreachable. Fixed with `AbortSignal.timeout(10_000)` (documented best-effort semantics preserved).
- Verification: lint ✅ 0 errors, `tsc --noEmit` ✅ clean, `tokens:check` ✅, `ui:check` ✅, production build ✅ — **284 static routes** (release-gate floor 150), **First Load JS 102 kB** (budget 250 kB), 1 dynamic route.

### Mobile — 39 (26 high, 1 critical) → 30 (6 high, 0 critical)

- Overrides applied and verified: `postcss ^8.5.26`, `send ^0.19.2`, `turbo-stream ^3.0.0`, `@xmldom/xmldom ^0.9.11`, `tar ^7.5.22`.
- Verification with overrides: lint ✅ (0 errors), `tsc --noEmit` ✅, jest ✅ 12/12, `expo config` ✅.
- Remaining 6 high: `image-size` (GHSA-w3rx-r6r6-pgpr, GHSA-5p2g-fcmc-qvqq) — unmaintained (last publish 2025-04-02), no patched release; Metro build-time dependency, not shipped in app bundle. Registered in `scripts/ci/audit-exceptions.json` (owner: Mobile/Platform, remediation: Expo SDK 51→55+ upgrade, expiry 2026-11-30).

## 3. Derived artifacts regenerated

- SBOM: `docs/sbom/` — 2663 components across 4 workspaces (`sbom:check` ✅).
- Documentation portal: 87 documents · 8 sections · 11 artifacts (`docs-portal:check` ✅, test ✅).
- All drift guards re-run green: openapi, events, graphql, infra, sdk, observability, diagrams, sbom, docs-portal.

## 4. Status documentation

`PRODUCTION_READINESS_STATUS.md` updated: governing directive recorded; item 2 (GitHub CI) re-verified blocked with staged artifacts; new item 13 (dependency vulnerability remediation); changelog entries. Repository status remains **🔴 NOT PRODUCTION CERTIFIED** — no status inflation.
