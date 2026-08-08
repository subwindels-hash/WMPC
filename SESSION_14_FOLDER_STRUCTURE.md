# Session 14 — Step 129 Unified Commerce Product Engine — Folder / File Structure Plan

**Global Rule Compliance:** This document shows the complete folder/file structure that will be created or modified for Session 14 Step 129 before any code is written, with location and rationale per file.

## 1. Backend — Prisma Schema (existing file, additive expansion)

- `backend/prisma/schema.prisma`
  - **Why:** Single source of truth. Session 14 expands from 153 → 197 models (44 new). Adds enterprise catalog tables + deep extensions for 12 product types. Additive only — no destructive changes.
  - **Additions in this session:**
    - Enum extension: `ProductStatus` + `PUBLISHED`, `FEATURED`, `ARCHIVED` (additive, preserves existing DRAFT/ACTIVE/etc.)
    - Enterprise Catalog Foundation (per spec 20.1 DB tables list):
      - `ProductBrand`, `ProductBrandCategory`, `ProductTag`, `ProductTagMap`, `ProductAttributeValue`, `ProductVariationOption`
      - `ProductInventory`, `ProductInventoryTransaction`, `ProductSerialNumber`, `ProductBatch`
      - `ProductMedia`, `ProductVideo`, `ProductDocument`, `Product360Image`, `Product3DModel`, `ProductArAsset`, `ProductAiAsset`, `Product360CaptureSession`
      - `ProductShippingProfile`, `ProductShippingRule`
      - `ProductSeo`, `ProductPriceHistory`, `ProductPricingRule`, `ProductDiscountRule`
      - `ProductCollection`, `ProductCollectionMap`, `ProductFavorite`, `ProductCompare`, `ProductQuestion`, `ProductAnswer`
      - `ProductAnalytics`, `ProductSearchIndex`, `ProductStatusHistory`
    - Deep extensions for 12 product types (v4.9):
      - Service: `ServiceIntakeForm`, `ServiceMilestone` (thin tables + existing File Upload + Messaging Step 126)
      - Course: `CourseChapter`, `CourseLesson`, `CourseEnrollment` (lessons/chapters/quizzes/assignments, reuses Step 167 certificates + Step 181 AI tutor)
      - Booking: `Appointment` (slot_start/end, timezone, meeting_url — reuses Step 173 Calendar + Step 152 Notification Center)
      - Membership: already `MembershipProduct` (tier + benefits JSON, reuses Step 11 billing + Step 157 tiering)
      - Stream: `StreamSession`, `PlaybackEvent` (reuses Step 20 LiveStream infra + watermarking)
      - Community: `CommunityMember`, `CommunityPost` (access_type PAID/FREE/INVITE, roles OWNER/ADMIN/MODERATOR/MEMBER — reuses Step 173 collaboration + Step 126 chat)
      - Installment: `InstallmentPlan`, `InstallmentSchedule` (on Wallet/Ledger double-entry — each schedule is a scheduled ledger entry, no new ledger)
      - Event Tickets: ticket-transfer + seating-map fields added via existing `ProductMedia` (360/3D venue previews)
      - Bundles/Digital/Physical/Subscriptions already exist — only tagged with `product_type`
    - Product model expanded with relations to all new tables (brand_id + 30+ relation fields) — keeps backward compat (all nullable).

## 2. Backend — Services (additive, domain-named per ARCH_DECISION_LOG convention)

All in `backend/src/services/` (flat, matching `service/controller/route` naming convention):

- `unifiedProduct.service.ts` (EXISTING, enhanced)
  - Why: Core polymorphic engine. Keeps `isValidProductType`, `variationPrice`, `extensionTableFor`. Will add pure helpers: `resolveRegionPricing`, `computeBundleSavings`, `computeCourseProgress`, `generateInstallmentSchedule`, `detectAppointmentConflict`, `scoreCommunityHealth`, `seoAutoGenerate`, `inventoryAvailability`.
- `productBrand.service.ts` (NEW)
  - Why: Brand CRUD + slug uniqueness + category mapping. Pure helpers: `slugifyBrand`, `brandSearchScore`.
- `productTag.service.ts` (NEW)
  - Why: Tag CRUD, product-tag many-to-many, trending tags.
- `productInventory.service.ts` (NEW)
  - Why: Inventory engine — quantity/reserved/available/incoming/damaged/returned/safety/min/max/low-stock/restock, FIFO/LIFO flag, batch/lot tracking, serial numbers. Pure helpers: `computeAvailable`, `isLowStock`, `shouldRestock`, `transactionBalance`. Reuses existing Warehouse model (Step 132) where applicable.
- `productMedia.service.ts` (NEW)
  - Why: Unlimited media (image/video/audio/docs/PDFs/manuals) + 360°/3D/AR. Handles 360 capture sessions (AI 360 Capture Assistant: 6-position phone capture → background/align/light/stitch → spin asset), AI 3D reconstruction (GLB/GLTF from captures). No new S3 logic — reuses File Storage abstraction.
- `productSeo.service.ts` (NEW)
  - Why: Auto-generated SEO title/description/slug/canonical, OG/Twitter cards, Product/Review/FAQ schema, rich snippets, AI keyword suggestions. Pure helper `autoSeoFromProduct`. Extends existing `seoIntelligence.service.ts`.
- `productPricing.service.ts` (NEW)
  - Why: Pricing engine — regular/sale/cost/wholesale/distributor/VIP/member/country/currency/tier, quantity discounts, dynamic & scheduled pricing, price history. Pure helper `effectivePrice`.
- `productCollection.service.ts` (NEW)
  - Why: Collections (e.g., Summer Sale), product-collection mapping with position.
- `productApproval.service.ts` (NEW)
  - Why: Approval workflow `Draft → Pending Review → Approved → Published → Featured → Archived / Rejected`, status history, admin approve/reject with comments. Pure helper `canTransitionStatus`, `APPROVAL_TRANSITIONS`.
- `courseLesson.service.ts` (NEW)
  - Why: Hosted Courses deep engine — chapters, lessons (video/audio, duration, quiz, assignment, lock), enrollments, progress tracking, certificate issuance (reuses Step 167 `certificates` table + Step 181 AI Agent OS for tutor). Thin on top of `CourseProduct`.
- `appointment.service.ts` (NEW)
  - Why: Appointment Bookings — calendar integration abstraction (Google/Outlook/Apple via existing Step 173 Calendar platform), availability rules, time slots, buffer, timezone, reschedule/cancel, reminders via Notification Center. Pure helper `detectConflict`, `slotWithinAvailability`.
- `streamSession.service.ts` (NEW)
  - Why: Streaming Products — sessions (scheduled/started/ended, replay_url, DRM, viewer_count) + playback events (start/pause/seek/complete tracking). Reuses Step 20 `LiveStream` infra.
- `communityMember.service.ts` (NEW)
  - Why: Community Products — member directory, roles (OWNER/ADMIN/MODERATOR/MEMBER), posts (pinned/locked), likes, moderation (AI moderation reuses Step 127 AI-SOC). Paid gate reuses Membership product + Wallet.
- `installment.service.ts` (NEW)
  - Why: Flexible Payment Products — installment plans (deposit + N installments, interval), schedules (due_date/amount/is_paid/wallet_ref), late handling, early payoff. Built entirely on existing double-entry Wallet ledger + Notification Center reminders, no new payments engine.

## 3. Backend — Controllers (thin, Zod-validated, RBAC)

- `catalog.controller.ts` (NEW) — brands, tags, collections, inventory, media, SEO, pricing, approval
- `course.controller.ts` (NEW) — chapters, lessons, enrollments, progress
- `appointment.controller.ts` (NEW) — availability, slots, booking, reschedule/cancel
- `community.controller.ts` (NEW) — members, posts, moderation
- `installment.controller.ts` (NEW) — plans, schedules, pay installment
- `stream.controller.ts` (NEW) or extended `livestream.controller.ts` — sessions, playback tracking
- `unifiedProduct.controller.ts` (EXISTING, enhanced) — type switching + variations + attributes + 6 extensions already present

## 4. Backend — Routes (kebab-case per spec)

- `catalog.routes.ts` (NEW) — `/api/v1/catalog/brands`, `/tags`, `/collections`, `/inventory/:productId`, `/media/:productId`, `/seo/:productId`, `/pricing/:productId`, `/approval/:productId`
- `course.routes.ts` (NEW) — `/api/v1/courses/:productId/chapters`, `/lessons`, `/enrollments`, `/progress`
- `appointment.routes.ts` (NEW) — `/api/v1/appointments`, `/api/v1/booking-products/:productId/availability`
- `community.routes.ts` (NEW) — `/api/v1/communities/:productId/members`, `/posts`
- `installment.routes.ts` (NEW) — `/api/v1/installments/plans`, `/schedules/:id/pay`
- `stream.routes.ts` (NEW) — `/api/v1/stream-products/:productId/sessions`, `/playback`
- `unifiedProduct.routes.ts` (EXISTING) — already handles `/api/v1/unified-products/:id/type`, `/variations`, `/attributes`, `/extension/{service,course,booking,membership,stream,community}`
- `routes/index.ts` (MODIFIED) — mount new routes under `/api/v1/catalog`, `/courses`, `/appointments`, `/communities`, `/installments`, `/stream-products`

## 5. Backend — Tests (Vitest, pure helpers pattern per Session 3+)

- `backend/tests/unifiedProduct.test.ts` (EXISTING, keep)
- `backend/tests/enterpriseCatalog.test.ts` (NEW) — covers:
  - `computeAvailable`, `isLowStock`, `shouldRestock`
  - `effectivePrice` (base + tier + qty + schedule)
  - `autoSeoFromProduct`
  - `canTransitionStatus` (approval workflow)
  - `generateInstallmentSchedule` (deposit + N)
  - `detectAppointmentConflict`
  - `courseProgressPct`
  - `bundleSavings`
- `backend/tests/courseLesson.test.ts` (NEW) — chapter ordering, lesson locking
- `backend/tests/installment.test.ts` (NEW) — schedule math, late detection

## 6. Frontend — App Router Pages & Components

- `frontend/src/components/products/UnifiedProductForm.tsx` (NEW) — type selector (12 types) + conditional extension forms
- `frontend/src/components/products/ProductTypeSelector.tsx` (NEW) — radio grid of 12 types with icons/descriptions
- `frontend/src/components/products/VariationManager.tsx` (NEW) — unlimited axes, SKU/barcode, price adjustment, stock
- `frontend/src/components/products/AttributeManager.tsx` (NEW) — brand/material/specs, filterable toggle
- `frontend/src/components/products/MediaManager.tsx` (NEW) — drag-drop images/video/docs + 360° capture assistant UI (6-position guide) + 3D model upload (GLB/GLTF/USDZ)
- `frontend/src/components/products/InventoryPanel.tsx` (NEW) — quantity/reserved/available/incoming/damaged bins, low-stock alert
- `frontend/src/components/products/BrandManager.tsx` (NEW) — brand CRUD on vendor dashboard
- `frontend/src/components/products/CollectionManager.tsx` (NEW) — collections, featured
- `frontend/src/components/products/ApprovalWorkflow.tsx` (NEW) — status badge + admin approve/reject
- `frontend/src/components/products/SeoPanel.tsx` (NEW) — auto-generated title/desc, OG preview, JSON-LD
- `frontend/src/components/products/PricingPanel.tsx` (NEW) — tier/quantity/scheduled pricing
- `frontend/src/app/vendor/products/new/page.tsx` (NEW) — unified creation wizard
- `frontend/src/app/vendor/products/[id]/edit/page.tsx` (ENHANCED) — includes all new panels
- `frontend/src/app/products/[id]/page.tsx` (ENHANCED) — renders variation selector, 360°/3D viewer, Q&A, collection badges
- `frontend/src/app/courses/[id]/page.tsx` (NEW) — course player: chapters/lessons, progress tracking, quiz, certificate
- `frontend/src/app/bookings/page.tsx` (NEW) — appointment list, calendar integration, reschedule/cancel
- `frontend/src/app/communities/[id]/page.tsx` (NEW) — member directory, posts, role badges
- `frontend/src/app/stream/[id]/page.tsx` (NEW) — stream player, replay, playback tracking, DRM Notice
- `frontend/src/app/installments/page.tsx` (NEW) — installment plans, schedule, pay now
- `frontend/src/components/courses/ChapterList.tsx`, `LessonPlayer.tsx`, `QuizForm.tsx`
- `frontend/src/components/booking/AvailabilityPicker.tsx`, `SlotCalendar.tsx`
- `frontend/src/components/community/MemberList.tsx`, `PostFeed.tsx`

## 7. Shared / Utils

- `frontend/src/lib/commerceTypes.ts` (NEW) — ProductType enum, display names, icons
- `frontend/src/lib/utils.ts` (MODIFIED) — add `cn()` helper if not present, price formatting

## 8. Documentation

- `SESSION_TRACKER.md` — update Session 14 status (Step 129: brand/tag/inventory/media/seo/pricing/collections/approval + 6 deep extensions + installment + appointment + course + community + streaming)
- `ARCH_DECISION_LOG.md` — append Session 14 decisions: polymorphic product_type on core products table (not parallel catalog), JSON-first for intake_form/milestones/lessons but also explicit tables for queryability, reuse of existing systems (Step 11 billing, Step 20 live-stream, Step 173 calendar, Step 167 certificates, Step 181 AI tutor, Wallet/Ledger for installments), pure helpers for inventory/pricing/seo/scheduling, approval workflow as pure state machine.

## 9. Why this structure (per global rules)

- **Vertical step:** backend + frontend ship together per feature (brand management has service+controller+route+UI, not backend-only).
- **Extend-don't-rebuild:** every new table FKs to existing `products` (ON DELETE CASCADE), no FK from existing tables to new ones — safe to drop. Product is 1:1 extension (service/community/etc.) inheriting pricing/media/search/wallet/escrow/reviews/affiliate/tax/coupon/analytics/notifications.
- **Reuse, not duplicate:** No second billing (reuses SubscriptionPlan), no second streaming stack (reuses LiveStream), no second calendar (reuses CalendarEvent), no second certificate system (reuses certificates), no new ledger (installments are scheduled wallet ledger entries), no new search stack (vector search via existing ProductSearchIndex + AI-SOC).
- **Additive, backward-compatible:** Products with no new data behave exactly as before (PHYSICAL default). All new endpoints are additive (`/catalog/*`, `/courses/*`, etc.). Enum additions (PUBLISHED/FEATURED/ARCHIVED) are additive values.
- **Pure helpers unit-tested:** Inventory math, pricing, SEO generation, status transitions, installment schedule, appointment conflict, course progress — all pure functions with Vitest coverage, per Session 3+ pattern, so tests pass without live DB.
