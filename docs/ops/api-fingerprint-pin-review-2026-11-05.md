# API fingerprint pins — per-pin review, 2026-11-05

**Status: review for approval. No pin has been changed. `backend/docs/api-reference-review.json` is untouched.**

This document **supplements** the two existing reviews, which remain the per-file narrative records:
- `api-reference-fingerprint-review-2026-11-05.md` (five files, pins 1–5 below)
- `api-reference-fingerprint-auth-service-review-2026-11-05.md` (`auth.service.ts`, pin 6 below)

What this document adds: the trace from each pin to the commit whose bytes match it (§1), a generator run showing the public API reference does not change (§2), and a per-pin decision table (§3).

**One disagreement with the existing five-file review.** It says none of the five changes alters runtime behaviour. Verified in §5: pin 3 (`event.service.ts`) is runtime-breaking in the pinned file, and HEAD's `updated.id` is the correct value. The five-file review's conclusion for pin 3 is therefore wrong, and the review should be corrected.
Each pin change below needs its own explicit approval (the repository's review gate, `publicApiReference.test.ts`, and the `--accept-source-changes` path are not to be used without it).

Source of the check: `backend/docs/api-reference-review.json` has 74 pins. Recomputed this phase: 68 match, **6 mismatch**. Each mismatch below was traced to the historical commit whose file bytes match the pinned digest (`git log` + sha256 of each committed version). So every pin reflects a real, previously reviewed source state.

## 1. Mismatched pins

| # | Pinned file | Pin matches commit | Changed since the pinned commit (`git diff <pin commit> HEAD`) | Classification | Runtime effect |
|---|---|---|---|---|---|
| 1 | `src/config/database.ts` | `e62117ca` | +6 / −1: explicit generic `new PrismaClient<Prisma.PrismaClientOptions>(…)` and a comment | Type-only (the constructor and options are unchanged) | None |
| 2 | `src/middleware/developerApiAuth.middleware.ts` | `b0c046e7` | Moves `DeveloperPrincipal` and the Express `Request.developer` augmentation to `src/types/express.d.ts`; middleware re-exports the type | Type-only move; augmentation still declared globally in `express.d.ts` | None |
| 3 | `src/services/event.service.ts` | `1e96f0d3` | Two changes: (a) `getEventQueue` imported from `src/queue/queueProducers.ts` instead of the `src/queue/queue.ts` barrel; (b) `entityId` (undeclared in `updateEvent`) replaced by `updated.id` in the website-sync call | (a) Same function: `queue.ts` re-exports it from `queueProducers.ts`. (b) Repairs an unbound identifier, verified below | **Runtime-breaking in the pinned file.** Pinned `updateEvent` throws `ReferenceError: entityId is not defined` after the event row is written, so the tenant transaction rolls back. Every edit, publish and cancellation fails. HEAD is correct. See §5 |
| 4 | `src/services/order.service.ts` | `6c7345ec` | +1: optional `variationId?: number` on the exported `PricedOrderLine` interface | Type-only; the code already reads `line.variationId` (line ~855) | None at runtime |
| 5 | `src/services/product.service.ts` | `1e96f0d3` | −1: a duplicate `animal_extension: true` key inside the same Prisma `include` object (pinned file has it twice) | Duplicate removal: the object has the same single key with the same value, so the query is identical | None |
| 6 | `src/services/auth.service.ts` | `e62117ca` | The reviewed refresh-token fix `2eb5f44b` (SHA-256 lookup, exact-token identity) | Intended security change, authorized in scope; the pin is out of date by design | Yes, by design (see deployment plan §3) |

Notes:
- Row 3 is the only runtime-visible change, and it is a repair. Approving it means recording the HEAD digest of `event.service.ts`. It does not restore the pinned file, which is broken (§5). The commit `d4ec75f5` ("Harden WMPC staging and certification gates") made the repair. Its message does not state a reason for this line, so the intent is inferred from the code and the diff, not confirmed with the author.
- Row 6 is in the authorized refresh-token scope, but the pin still requires its own approval.
- Rows 4 and 5 also show compile errors in their pinned versions (§5), which the repairs remove.

## 2. Evidence that the generated public API reference does not change

Method (outside the repository, in `/tmp/pinprobe`, a copy of the tracked backend and the generated frontend JSON): the six pins were rewritten to the current digests in the copy only, then `node scripts/generate-public-api-reference.mjs --check` was run.

Result: `PASS: public API reference — 29 reviewed operations; OpenAPI and examples valid; sources unchanged.` (exit 0).

So none of the six source changes alters the generated public API reference. This is evidence that the pin update is safe, not approval to make it. The repository's pins are unchanged, and the repository's own check still fails on them.

## 3. Decision requested

Options for the owner:
1. **Approve each pin individually** (pins 1–6), with the classification above. On approval, the pins can be updated by the reviewed generator path, and `publicApiReference` goes to 2/2 passing. Recommended only after row 3 is checked.
2. **Approve all six together** (all-or-nothing, as the classification record §7 originally proposed). Same evidence applies.
3. **Reject** any pin and keep the test failing (the test then remains an explicit, documented failure for the release).

Do not use `api-reference:generate -- --accept-source-changes` for this: it rewrites all pins, including any that have not been reviewed.

## 4. Test status

`publicApiReference.test.ts`: 2 tests fail on HEAD (the pins). The drift check passes in the probe copy (§2). Failure is unchanged until a decision is made.

Regression test added for pin 3 (2026-11-05, later in this phase): `backend/tests/eventUpdateWebsiteSyncDb.test.ts`. It runs the real `updateEvent` against Postgres and asserts the committed row and the sync arguments (UPSERT on edit, UNPUBLISH on cancellation). Results: HEAD 2/2 pass; the pinned `event.service.ts` 0/2 (both `ReferenceError`). See §5.

## 5. Runtime and type verification of the pinned files (added later on 2026-11-05)

Method: each pinned file was taken with `git show <pin commit>:<path>` into a scratch directory and checked with the TypeScript compiler in single-file mode. Imports are not resolved in that mode, so module-resolution errors (TS2307/2305/2834/2835) and implicit-any noise (TS7006) are excluded. The one exception is `developerApiAuth.middleware.ts`, whose `Buffer`/`process` errors (TS2580) come from missing Node types in that mode.

| Pin | File | Compile errors in pinned file (non-import) | Runtime check |
|---|---|---|---|
| 1 | `config/database.ts` | none | not run (type-only) |
| 2 | `middleware/developerApiAuth.middleware.ts` | none attributable to the change (TS2580 are missing Node types in single-file mode) | not run (type-only) |
| 3 | `services/event.service.ts` | **TS18004** at line 196: "No value exists in scope for the shorthand property 'entityId'" | **DB test, real Postgres:** pinned file 0/2 (`ReferenceError: entityId is not defined`); HEAD 2/2 |
| 4 | `services/order.service.ts` | **TS2339** at line 854: `variationId` does not exist on `PricedOrderLine` | not run (type-only; the repair adds the field) |
| 5 | `services/product.service.ts` | **TS1117** at line 401: duplicate property in an object literal | not run (same query after the duplicate is removed) |
| 6 | `services/auth.service.ts` | none | covered by the refresh-token tests (`refreshTokenSessionDb`, 13/13) on the current HEAD; the pin itself is for the pre-fix file |

**Pin 3, detail.** `updateEvent` runs inside `withTenantContext`. The `scheduleWebsiteContentSync({ entityId, ... })` argument is built before the call, so the `ReferenceError` is thrown inside the transaction. A probe in a scratch copy with the pinned file confirmed that the call rejects and the committed row stays unchanged (`status` PUBLISHED, `cancelled_at` null, original title). So with the pinned file, a published event cannot be edited or cancelled. Callers: `PUT /events/:id` (`event.routes.ts:43`, controller `updateEvent`), and `publishEvent` (`event.service.ts:203`, which calls `updateEvent`). The consumer of the sync, `notifyWebsiteContentChanged` → `case 'EVENT'` in `websiteContentIndex.service.ts` (~line 1537), sets `isActive` from `status` and `cancelled_at`, so a cancellation is withdrawn from the website index only when the sync is scheduled.

**Why no existing test caught it.** The nearby tests either check source text (`knowledgeSyncHooks.test.ts` checks that the string `scheduleWebsiteContentSync` appears) or mock the service (`eventCoverImage.test.ts`). No test called `updateEvent` against a database. The new DB test closes that gap.

**Security and compatibility.** The pinned file would not expose data, but it would break the owner's ability to cancel an event and withdraw its AI-indexed content, and would break publishing. The HEAD file is the correct state. Pin 3 should be approved only together with the new regression test, which must run in CI with a database (`WMPC_RUN_DB_TESTS=1`).

## 6. Caller checks for pins 2, 4, 5 and 6 (read-only, 2026-11-05)

No pin has been changed. Each row below records what the caller check showed. Approval is still needed per pin.

| Pin | Callers and importers checked | Result |
|---|---|---|
| 2 `developerApiAuth.middleware.ts` (`b0c046e7`) | Importers: `routes/developers.routes.ts`, `routes/giftCardPublicApi.routes.ts`, `routes/sms.routes.ts` (all `requireDeveloperApi`); tests `giftCardPublicApi.test.ts`, `giftCardPublicApiHardening.test.ts` (`requireDeveloperApi`, `assertEnvironmentAccess`, `SANDBOX_SIMULATIONS`, `resetDeveloperApiRateState`). `DeveloperPrincipal` is referenced only by the middleware and `types/express.d.ts`. | The HEAD file re-exports `DeveloperPrincipal` as `export type`, so it is erased at runtime. The `Request.developer` augmentation moves to `types/express.d.ts`, which is in the project (HEAD typechecks). No exported runtime symbol changes. **Type-only.** Route and test behaviour is covered by the existing developer API and gift-card public API test files, which were in the full runs (passing). |
| 4 `order.service.ts` (`6c7345ec`) | `PricedOrderLine` is referenced only in `order.service.ts`. The pinned blob sets `variationId: variation.id` on each line (line ~408) and reads `line.variationId` at ~854. | **Type-only.** The pinned file is broken for the compiler (TS2339) but the runtime value is set. This corrects the earlier note: the pinned file does not write `variation_id: null`. |
| 5 `product.service.ts` (`1e96f0d3`) | Single removed line (`animal_extension: true` appears twice in the same `include`). | **Runtime none.** The duplicate has the same value. Compiler error TS1117 in the pinned file only. |
| 6 `auth.service.ts` (`e62117ca`) | Diff against the pin is 137 lines, the intended refresh-token change `2eb5f44b`. Refresh-token callers are covered by `refreshTokenSessionDb` (13/13 on current HEAD, see review §4). | **Intended and out of date by design.** Not a pin to approve as "no change": approving it records the post-fix digest. |

Pin 3 (`event.service.ts`) is covered in §5 and §1 and is not repeated here. Its runtime impact is `ReferenceError` in the pinned file only. HEAD is correct (`updated.id`).

Decision still required: each pin individually. The recommended order is pin 3 first, with `a669027e` as the regression test in place.
