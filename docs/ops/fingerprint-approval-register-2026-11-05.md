# API fingerprint approval register — 2026-11-05

**Status:** NO PIN CHANGED. Every row below is a recommendation for an individual owner decision. `backend/docs/api-reference-review.json` is unchanged in this commit.
**Source of pins:** `backend/docs/api-reference-review.json`. Each pin is the SHA-256 of one file's content.
**Reproduce the mapping:** `bash docs/ops/evidence/pin-blob-map.sh` (read-only). Single-file type-check method and results: §4.

## 1. Register

| # | File | Pin (sha256, first 16) | Pinned commit / blob | HEAD blob | Runtime impact | TypeScript impact (single file, non-resolution) | Callers (importers in `src` + `tests`) | Regression evidence (fresh this session) | Recommended decision |
|---|---|---|---|---|---|---|---|---|---|
| 1 | `src/config/database.ts` | `01cb21e0c0c16a2d` | `e62117ca` / `8268edca` | `5ae7bb68` | None. Explicit `PrismaClient<Prisma.PrismaClientOptions>` generic; constructor and options unchanged. | Same diagnostics in pinned and HEAD (TS2584 ×1). None introduced. | 521 | Used by the whole backend; full runs 3 and 4 pass for every file except those listed in `docs/ops/backend-test-results-2026-11-05.md`. | **Approve individually (type-only).** |
| 2 | `src/middleware/developerApiAuth.middleware.ts` | `c8756b14…` | `b0c046e7` / `f1351984` | `4de64050` | None. `DeveloperPrincipal` and the Express augmentation move to `src/types/express.d.ts`; the middleware re-exports the type with `export type`, which is erased. | Same non-resolution diagnostics (TS2591 ×3, TS7006 ×2). None introduced. | 7 (3 routes, 4 test files) | **Pinned blob, run now:** `giftCardPublicApi` 29 + `giftCardPublicApiHardening` 23 = **52/52 pass**. | **Approve individually (type-only).** |
| 3 | `src/services/event.service.ts` | `5948b05d…` | `1e96f0d3` / `cc48bf02` | `eccc367a` | **Breaking in the pinned file.** `updateEvent` uses `entityId`, which is not in scope (`ReferenceError`). This aborts `PUT /events/:id`, `publishEvent`, edits, publishing and cancellation inside the transaction. HEAD uses `updated.id`. | Pinned adds **TS18004** at line 196. HEAD has none. | 7 | **Pinned blob, run now:** `eventUpdateWebsiteSyncDb` **0/2** (`ReferenceError: entityId is not defined`). **HEAD: 2/2 pass** (same session). | **Approve only as a repair, with the regression test in the same approval.** Approving records the HEAD digest, not the broken pinned file. The commit that replaced `entityId` (`d4ec75f5`) does not state its reason; the intent is inferred from the diff. |
| 4 | `src/services/order.service.ts` | `9614dba0…` | `6c7345ec` / `8f742bad` | `7f98ca28` | None at runtime. The pinned file sets `variationId: variation.id` on each line (line ~408) and reads it at ~854. The field is missing only from the exported type. | Pinned adds **TS2339** (`variationId` not on `PricedOrderLine`, line ~854). HEAD declares it. | 24 | Order paths covered by the full runs. Type-only; no pinned-file runtime run needed to show the type change. | **Approve individually (type-only repair).** |
| 5 | `src/services/product.service.ts` | `c259b050…` | `1e96f0d3` / `dd4381b0` | `85330d79` | None. A duplicate `animal_extension: true` key with the same value is removed from one `include`. The query is unchanged. | Pinned adds **TS1117** (duplicate object-literal key, line ~401). HEAD has none. | 10 | Covered by product and order tests in the full runs. | **Approve individually.** |
| 6 | `src/services/auth.service.ts` | `7f64a228…` | `e62117ca` / `96c3a494` | `4ff2f885` | **Intended security change.** The pin predates the refresh-token fix `2eb5f44b` (SHA-256 exact-token lookup, compare-and-set rotation). | Same non-resolution diagnostics (TS2584 ×3, TS7006 ×15). None introduced. | 18 | **HEAD, run now:** `refreshTokenSessionDb` **13/13**, `refreshTokenFamilyPolicyDb` 4 active pass, 5 pending. The pin is out of date by design. | **Approve only with security sign-off on `2eb5f44b`.** Approval records the post-fix digest. It is not a "no change" approval. |

Column notes:
- *Pinned commit / blob* is the commit whose blob hashes to the pin. Found by walking `git log` for the path and comparing SHA-256 (`docs/ops/evidence/pin-blob-map.sh`).
- *TypeScript impact* is the number of non-resolution diagnostics per file (TS2307 "cannot find module" is excluded), with imports not resolved. See §4 for the method.

## 2. Process constraint: approvals are not independent

`backend/tests/publicApiReference.test.ts` checks all six pins together. Approving one pin at a time leaves that test failing until the sixth approval lands.

Verified in a scratch copy (`/tmp/pinprobe`, not committed): all six pins set to the HEAD digests, `generate-public-api-reference.mjs --check` → **PASS, 29 reviewed operations; sources unchanged.** The other 68 pins were not touched.

The owner should therefore decide:
- either approve the six rows as one reviewed change set (each row still justified individually above), or
- accept that `publicApiReference` stays red until all six are approved.

Do not use `--accept-source-changes`. Pins are changed by editing the JSON after approval, then running the check.

## 3. Pin 3 detail (event.service.ts)

- Pinned blob, `updateEvent` (line ~196): `scheduleWebsiteContentSync({ entityId, ... })` refers to a variable that is not declared in that scope.
- Effect: the error is thrown inside `withTenantContext`, so the transaction rolls back. The event is not updated, not published, not cancelled.
- Website index impact if the bug were present and the event were cancelled: the index consumer (`websiteContentIndex.service.ts:1537`) would not withdraw the event, because the update never commits. HEAD is correct.
- HEAD passes `eventUpdateWebsiteSyncDb` 2/2 on a real PostgreSQL 17 database.

## 4. Single-file type-check method (and its limits)

- Full-project `tsc` on this sandbox runs out of heap (default limit: `heap out of memory`; at 3 GB: killed by the OS). Full-project results for the pinned variants were therefore not obtained here.
- Method used: one file at a time, `noResolve: true`, `skipLibCheck: true`, `types: []`, same compiler options otherwise. Module-resolution errors (TS2307, TS2792, TS2688) are excluded from the counts. Diagnostics from unresolved Node and Express types (TS2591, TS2584, TS7006) appear identically in HEAD and pinned variants, so they do not change the comparison.
- Script: `docs/ops/evidence/pin-tsc-single-file.sh` (expects a scratch copy of `backend/` at `/tmp/pinTS/backend`, built with `git archive HEAD backend`). Output: `docs/ops/evidence/pin-tsc-summary-2026-11-05.txt`. The pin-to-blob mapping output: `docs/ops/evidence/pin-blob-map-2026-11-05.txt`.

Limitation: this is a comparison of diagnostics, not a proof of full compilation. The full-project type-check must be run in CI before any approval.

## 5. Decisions required (none granted)

For each row: approve, reject, or defer. Approval must name the row number and the pinned digest it approves.

1. Row 1 `database.ts`
2. Row 2 `developerApiAuth.middleware.ts`
3. Row 3 `event.service.ts` (approve as HEAD repair; regression test required)
4. Row 4 `order.service.ts`
5. Row 5 `product.service.ts`
6. Row 6 `auth.service.ts` (security sign-off required)
7. Whether the six rows are approved as one set (§2).
