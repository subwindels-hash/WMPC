# API fingerprint pins — per-pin review, 2026-11-05

**Status: review for approval. No pin has been changed. `backend/docs/api-reference-review.json` is untouched.**

This document **supplements** the two existing reviews, which remain the per-file narrative records:
- `api-reference-fingerprint-review-2026-11-05.md` (five files, pins 1–5 below)
- `api-reference-fingerprint-auth-service-review-2026-11-05.md` (`auth.service.ts`, pin 6 below)

What this document adds: the trace from each pin to the commit whose bytes match it (§1), a generator run showing the public API reference does not change (§2), and a per-pin decision table (§3).

**One disagreement with the existing five-file review.** It says none of the five changes alters runtime behaviour. Tracing this session found that pin 3 (`event.service.ts`) is runtime-visible: the pinned file uses `entityId` in `updateEvent` with no binding in that file, and HEAD uses `updated.id`. The owner should decide on pin 3 with that in mind.
Each pin change below needs its own explicit approval (the repository's review gate, `publicApiReference.test.ts`, and the `--accept-source-changes` path are not to be used without it).

Source of the check: `backend/docs/api-reference-review.json` has 74 pins. Recomputed this phase: 68 match, **6 mismatch**. Each mismatch below was traced to the historical commit whose file bytes match the pinned digest (`git log` + sha256 of each committed version). So every pin reflects a real, previously reviewed source state.

## 1. Mismatched pins

| # | Pinned file | Pin matches commit | Changed since the pinned commit (`git diff <pin commit> HEAD`) | Classification | Runtime effect |
|---|---|---|---|---|---|
| 1 | `src/config/database.ts` | `e62117ca` | +6 / −1: explicit generic `new PrismaClient<Prisma.PrismaClientOptions>(…)` and a comment | Type-only (the constructor and options are unchanged) | None |
| 2 | `src/middleware/developerApiAuth.middleware.ts` | `b0c046e7` | Moves `DeveloperPrincipal` and the Express `Request.developer` augmentation to `src/types/express.d.ts`; middleware re-exports the type | Type-only move; augmentation still declared globally in `express.d.ts` | None |
| 3 | `src/services/event.service.ts` | `1e96f0d3` | Two changes: (a) `getEventQueue` imported from `queue/queueProducers.js` instead of the `queue/queue.js` barrel; (b) `entityId` (undeclared in `updateEvent`) replaced by `updated.id` in the website-sync call | (a) Same function: `queue.ts` re-exports it from `queueProducers.ts`. (b) Fixes an identifier with no binding in the pinned file | Behaviour: the website content sync now receives the updated event id instead of an unbound identifier. Owner should confirm the intended behaviour; the commit that made this change (`d4ec75f5`, "Harden WMPC staging and certification gates") was not checked for its stated reason |
| 4 | `src/services/order.service.ts` | `6c7345ec` | +1: optional `variationId?: number` on the exported `PricedOrderLine` interface | Type-only; the code already reads `line.variationId` (line ~855) | None at runtime |
| 5 | `src/services/product.service.ts` | `1e96f0d3` | −1: a duplicate `animal_extension: true` key inside the same Prisma `include` object (pinned file has it twice) | Duplicate removal: the object has the same single key with the same value, so the query is identical | None |
| 6 | `src/services/auth.service.ts` | `e62117ca` | The reviewed refresh-token fix `2eb5f44b` (SHA-256 lookup, exact-token identity) | Intended security change, authorized in scope; the pin is out of date by design | Yes, by design (see deployment plan §3) |

Notes:
- Row 3 needs the most attention: it is the only one with a runtime-visible change. The pinned file references `entityId` without a binding in `updateEvent` (checked by grep over the pinned file); HEAD uses `updated.id`. A reviewer should read `git log -p` for `d4ec75f5` before approving.
- Row 6 is in the authorized refresh-token scope, but the pin still requires its own approval.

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
