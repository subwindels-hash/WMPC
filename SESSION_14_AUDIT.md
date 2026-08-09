# SESSION 14 — AUDIT

**Session:** Session 14 — Unified Commerce Product Engine (Step 129, Part IX + v4.9)
**Date:** 2026-08-09
**Method:** (a) diff the spec's table list against the schema; (b) **trace every money/entitlement claim in the tracker to its actual write**; (c) verify the pure helpers and frontends. The tracker's "✅ Complete" row (with its per-row claim text) was treated as a claim.

---

## 1. Specification

From `CLAUDE (1).md` (§Session 14 + §20.1 Part IX + v4.9):

- **Polymorphic product engine:** 12 product types on the single `products` table (Digital/Physical/Event Tickets/Subscriptions/Bundles re-tagged; Professional Services/Hosted Courses/Appointment Bookings/Streaming/Memberships/Communities = 6 new extension tables). "Do not build any of these twelve product types as a standalone/parallel commerce system."
- **Product info/categories/variations/attributes** (unlimited axes, per-variation SKU/barcode/qty/weight/price), **inventory engine** (qty/reserved/available/…/batch/serial/expiry), **pricing engine** (regular/sale/cost/wholesale/…/quantity discounts/scheduled), **media/360°/3D/AR** (+ AI 360 capture assistant + AI 3D reconstruction), **product SEO**, **shipping profiles/rules**, **digital products**, **approval workflow** (Draft→Pending→Approved→Published→Featured→Archived/Rejected), **bulk management**, **enterprise search**, **product analytics**, **collections/favorites/compare/Q&A**, **installments** ("built entirely on existing double-entry ledger — each schedule = scheduled ledger entry"), **brands/tags**, event-ticket media reuse.
- **DB tables:** ~50 named tables.
- **Integrates with** (not duplicates): marketplace, multi-vendor, wallet, escrow, orders, checkout, inventory, shipping, location, AI search/recs, SEO, AI-SOC, notifications, analytics, audit, creator, subscription, events, dashboards.

## 2. Existing Implementation (verified from repo)

| Surface | Claimed | Verified state |
|---------|---------|----------------|
| 12-type polymorphic engine | ✅ | `products.product_type` enum (12 values) + full `ProductStatus` flow; 6 extension tables (ServiceProduct/ServiceIntakeForm/ServiceMilestone, CourseProduct/CourseChapter/CourseLesson/CourseEnrollment, BookingProduct/Appointment, MembershipProduct, StreamProduct/StreamSession/PlaybackEvent, CommunityProduct/CommunityMember/CommunityPost) + InstallmentPlan/InstallmentSchedule + brands/tags/collections/etc. |
| Variations/attributes/inventory/media/360/3D/AR/SEO/shipping/pricing/approval/analytics | ✅ | All 34 models present (`ProductVariation`…`ProductSearchIndex`, `ProductStatusHistory`, `Product360CaptureSession`, `ProductAiAsset`, `ProductArAsset`, `Product3DModel`); pure helpers unit-tested in `enterpriseCatalog.test.ts` (25 tests). |
| 6 new type extensions | ✅ | Ownership-scoped CRUD + routes (`/courses`, `/appointments`, `/communities`, `/stream-products`, `/installments`, `/unified-products`, `/catalog`); appointment conflict check wired at book + reschedule; community `member_count` atomic increment; stream `computeWatchPct`; course progress/certificate URL. |
| Frontends | ✅ | `ProductTypeSelector`, `UnifiedProductForm`, `VariationManager`, `MediaManager` (360 capture assistant 6-position guide + 3D), `InventoryPanel`, `/vendor/products/*` (approval + SEO + variations + media + inventory + extensions), `/courses/[id]`, `/bookings`, `/communities/[id]`, `/stream/[id]`, `/installments`. |
| **Installments** | ✅ *("built entirely on existing double-entry ledger")* | **🔴 FALSE — see §4.** |
| **Course content access** | ✅ *(hosted courses)* | **🔴 FALSE — see §4.** |

## 3. Missing

None blocking after Deep Batch 2. Docketed follow-ups:

| Gap | Owner |
|-----|-------|
| Installment "buy now pay later" checkout integration (plan creation from checkout) | docketed (money path now real + correct) |
| Early-payoff/late-payment reminder jobs | docketed (Notification Center) |
| Signed course media URLs | production media layer (same as S9) |
| AI 360 capture/3D reconstruction model-backed pipeline | production wiring (guided upload + asset references live) |
| Bulk CSV/Excel management beyond S6 CSV upload | docketed |

## 4. Broken

Deep Batch 2 was **required** — two 🔴 findings:

1. **🔴 Installment payments were simulated — fabricated records with zero money movement (Step 129).** The tracker claimed installments are "built entirely on existing double-entry ledger (each schedule = scheduled ledger entry)" — but `payInstallment` contained the literal comment *"In production, this would call payFromWallet which creates double-entry ledger entries. Here we simulate by marking paid and generating a wallet_ref."* It marked `is_paid: true` with a fabricated `INST-{plan}-{schedule}-{Date.now()}` reference: **no wallet debit, no ledger row, no money moved**. `earlyPayoff` marked every unpaid schedule paid (and the plan COMPLETED) with zero payment — a customer could "pay off" an entire installment plan for free. *Repaired:* `payInstallment` = ONE transaction — guarded conditional schedule claim (`updateMany` is_paid:false AND wallet_ref:null → true, 409 `INSTALLMENT_STATE_CHANGED`) + guarded customer wallet debit (`debitWalletInTx`) + vendor wallet credit (`creditWalletInTx`) + immutable ledger legs (PURCHASE/SALE, contra installment_payable/receivable) with deterministic `INST-{plan}-{schedule}` reference (P2002 = exact replay, never a double charge) + plan COMPLETED when all paid. `earlyPayoff` = guarded plan claim (ACTIVE→PROCESSING, 409 `PLAN_STATE_CHANGED`) + single batched debit/credit + per-schedule claims + COMPLETED. Insufficient funds / races roll back — nothing is fabricated, the schedule stays unpaid on failure.
2. **🔴 Paid course content leaked (Step 129 hosted courses).** `GET /courses/:productId/chapters` was **unauthenticated** and `listChapters` returned every lesson field including `video_url`, `audio_url`, `body`, `quiz`, `assignment` — paid course media was downloadable by anyone. Separately, `enrollCourse` upserted an enrollment for **any authenticated user** without a purchase — which unlocks locked lessons via `canAccessLesson(enrolled=true, …)`. *Repaired:* `hasCourseAccess(userId, productId)` = digital-access grant OR paid (non-cancelled/refunded) order; `enrollCourse` gates on it (403 `COURSE_NOT_PURCHASED`); `listChapters({ includeContent })` returns full media only to buyers, otherwise a title/position/duration preview; pure `courseContentAllowed(hasAccess)`.

## 5. Mixed Up

- **"Double-entry ledger" claimed vs "simulate by marking paid" implemented** — the tracker's money claim was the exact opposite of the code. Fixed (finding 1).
- **Marketing preview vs paid content in one response** — the public chapters endpoint doubled as the paid-content endpoint. Split (finding 2).

## 6. Duplicate

**None.** Verified against the no-duplicate doctrine: one `products` catalog (no parallel commerce system); installments reuse the S8 wallet primitives (`debitWalletInTx`/`creditWalletInTx` — same ledger, same guards); course access reuses `digital_access` + orders (no parallel entitlement store); event-ticket media reuses the product-media tables; appointment/community/stream engines extend their S15/S20-era predecessors. No new tables, no new dependencies.

## 7. Dependency Problems

None. All repairs depend on certified engines (wallet S2/S8, orders, digital access S9, audit). No new runtime dependencies.

## 8. Integration Problems

Two (findings 1–2) — fixed. Post-repair, installment payments move real money through the certified wallet/ledger, and course content is gated by purchase across the API.

## 9. Security Problems

The course-content leak (finding 2) was a genuine paid-content/entitlement vulnerability — closed. Installment fabrication (finding 1) was a money-integrity defect — closed. No new anonymous surfaces; extension CRUD ownership checks re-verified.

## 10. Data Problems

None. No schema change this session (audit + code-only repairs). Baseline drift-check green: 652 tables · 68 enums · 5,423 columns · 328 uniques · 644 indexes · 266 FKs.

## 11. API Problems

None. Additive behavior: `GET /courses/:id/chapters` is preview-only for non-buyers (buyers unchanged); new coded errors `INSTALLMENT_STATE_CHANGED` (409), `PLAN_STATE_CHANGED` (409), `COURSE_NOT_PURCHASED` (403); envelope unchanged.

## 12. Frontend Problems

None found. All claimed S14 pages verified functional and wired to real endpoints; no FE changes required by the repairs (the installments page calls the same `/installments` API which now moves real money).

## 13. Testing Problems

None. Baseline covered the S14 pure surfaces (25 tests in `enterpriseCatalog.test.ts`). Deep Batch 2 added `session14.test.ts` (7 pure tests): installment deterministic references, schedule math re-verified, course content-access gate + lesson-access matrix. **876 passing / 75 files** (+7/+1). All tests pure-helper, DB-free.

## 14. Deep Batch 2 Decision

**YES — Deep Batch 2 required.** Argued from findings:

1. **The tracker's own money claim was false.** "Built entirely on existing double-entry ledger" vs "Here we simulate by marking paid" — installment payments (and early payoff) moved zero money with fabricated references. This is the program's canonical fabrication defect (S5 `/wallet/fund`, S6 featured-purchase, S8 refund-vendor-branch) in a new seam.
2. **Paid course content was publicly exposed** — unauthenticated lesson media + free enrollment. An entitlement leak, not a cosmetic issue.
3. Everything else (55 models, 12 types, extensions, frontends, 25 tests) was verified real — the repairs are scoped to the two seams and reuse certified engines.

**Deep Batch 2 scope (session-owned):**
- `installment.service.ts`: real `payInstallment` + `earlyPayoff` (guarded claims + wallet debit/credit + ledger legs + deterministic refs) + pure `installmentReference`/`payoffReference`.
- `courseLesson.service.ts`: `hasCourseAccess` + `listChapters({ includeContent })` preview gating + pure `courseContentAllowed`; `enrollCourse` purchase-gated.
- `course.controller.ts`: access-aware `listChapters`.
- Tests: `session14.test.ts` (7) + lineage.

## 15. CERTIFICATION — SESSION 14 STATUS: 🟢 COMPLETE (2026-08-09)

Deep Batch 2 was **required and executed**. Every audit finding in §4 was repaired session-owned (see `SESSION_TRACKER.md` Session-14 certification entry for the repaired-findings narrative + known-limitations ledger).

**Repairs delivered:**
- **Installments move real money:** guarded schedule claim + wallet debit + vendor credit + ledger legs in ONE transaction with deterministic idempotency references; early payoff is a real batched payment; fabricated `wallet_ref`s eliminated.
- **Course content gated by purchase:** `hasCourseAccess` (digital access OR paid order) gates enrollment + lesson content; non-buyers get a preview; media/quiz never leak.
- **Tests:** 7 new pure tests (`session14.test.ts`).

**Validation (all PIPESTATUS-verified):** backend `tsc` 0 errors · backend ESLint 0 errors · frontend `tsc` 0 errors · frontend ESLint 0 errors (1 pre-existing non-blocking font warning) · backend build ✅ · frontend build ✅ · **876/876 tests in 75 files (+7)** · baseline migration drift-check ✅ (652 tables · 68 enums · 5,423 columns · 328 uniques · 266 FKs — unchanged) · **release gate 12/12 PASS**.

**Certification formula (§23):** Specification ✅ · Implementation ✅ · Database ✅ (additive, baseline green — no change) · Backend ✅ · Frontend ✅ · Integration ✅ (installments→wallet/ledger, courses→entitlement; single engines extended) · Security ✅ (paid-content leak + installment fabrication closed; no new surfaces) · Tests ✅ · Deployment ✅ · Documentation ✅ (tracker + CLAUDE addendum + ADL + TEST_REPORT lineage) · Auditability ✅ (deterministic refs, guarded claims, honest preview boundary) · Deep Batch 2 ✅ complete — **SESSION 14: CERTIFIED 🟢**
