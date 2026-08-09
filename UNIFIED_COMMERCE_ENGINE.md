# WMPC — Unified Commerce Product Engine (Step 129 / v4.9)

A single extensible commerce architecture: vendors sell virtually any product or service from **one product management system**. All 12 product types live on the **single `Product` table** (ProductType enum) with thin extension tables — each type inherits the shared marketplace foundation and adds only its specialized capability. **No duplicate commerce systems.**

## The 12 product types (all on the shared Product row)

| Type | Extension table (Session 14) | Specialized capabilities |
|---|---|---|
| **PHYSICAL** | (base Product) | Inventory & SKUs, variants, warehouses, shipping + courier integrations, shipment tracking, returns/exchanges, taxes, barcodes, batch management, inventory analytics |
| **DIGITAL** | `DigitalProduct` | Secure file hosting, automatic delivery, download links + limits, license keys, watermarking, multiple files, email delivery, sales analytics |
| **EVENT_TICKET** | `EventTicket` | QR/barcode tickets, seats + VIP, capacity + waitlists, check-in/attendance, reminders, Zoom/Teams/Meet, calendar invites, transfers + validation, 360°/3D venue previews |
| **SUBSCRIPTION** | `SubscriptionPlan` | Recurring invoices, auto-renewal, failed-payment recovery, upgrade/downgrade/pause/cancel, usage tracking, analytics |
| **SERVICE** | `ServiceProduct` + `ServiceIntakeForm`/`ServiceMilestone` | Consultation booking, intake forms/questionnaires, file uploads, messaging, manual fulfillment, milestones, completion confirmation |
| **COURSE** | `CourseProduct` + `CourseChapter`/`CourseLesson`/`CourseEnrollment` | Video/audio lessons, quizzes/assignments, progress tracking, student dashboard, AI tutor, lesson locking, certificates, AI learning recommendations |
| **BOOKING** | `BookingProduct` | Google/Outlook/Apple calendar sync, availability, time slots + buffers, confirmations/reminders, reschedule/cancel, timezone handling |
| **BUNDLE** | `BundleItem` | Bundle builder, package/tiered pricing, cross/up-selling, discount bundles, digital+physical combos, premium/enterprise bundles |
| **MEMBERSHIP** | `MembershipProduct` | Tiers, recurring billing, exclusive content, member-only posts/spaces, live events, roles + moderation, AI moderation + engagement analytics |
| **STREAM** | `StreamProduct` + `StreamSession` | Video/audio/live streaming, replay, DRM where supported, adaptive streaming, playback tracking, device compatibility, watermarking |
| **INSTALLMENT** | `InstallmentPlan` + `InstallmentSchedule` | Custom deposits, schedules, payment reminders, balance tracking, early payoff, late-payment handling, auto-collection, financing analytics |
| **COMMUNITY** | `CommunityProduct` + `CommunityMember`/`Post` | Plans (monthly/annual), private discussions, live chat, events, exclusive content, AI moderation, roles, analytics |

## Shared foundation (17 services — every type inherits)

Vendor Management · Product Catalog · Categories · Orders · Wallet · Double-Entry Ledger · Escrow · Payments · Taxes · Coupons · Affiliate System · AI Search · Analytics · Notifications · Reviews · Permissions · Audit Logs

## AI commerce features (automatic for every type)

AI Product Search · AI Recommendations · AI Pricing Insights · AI Product Descriptions · AI Translation · AI Customer Care Agents (Session 27) · AI Sales/Marketing Agents · AI Fraud Detection · AI Business Intelligence · **Visual Similarity Search** (image upload → "find products similar to this" — Session 27 embeddings reuse)

## Affiliate integration (per vendor per type)

`VendorCommerceConfig` — enable/disable affiliates per product type, commission % or fixed commission; affiliate-eligible for all types except INSTALLMENT and COMMUNITY; consistent across Digital, Physical, Courses, Tickets, Memberships, etc.

## Payment & financial integration

Every type reuses the existing Payments · Wallet · Double-Entry Ledger · Escrow · Settlement Engine · Refund · Chargeback — **no Product Type implements its own financial logic**; all financial operations go through the core financial infrastructure (ledger categories, escrow auto-release, refund reversal semantics).

## Session 28 additions (deep polish)

- `ProductTypeCapability` registry — capability matrix per type (shared/specialized/AI/affiliate eligibility), seeded for all 12.
- `VendorCommerceConfig` — per-vendor per-type enablement + affiliate config.
- `CommerceEngineInsight` — product-type distribution, orders, GMV per period.
- `/commerce-engine` API + UI (12-type capability matrix, shared-foundation strip, AI features, affiliate toggles, distribution/GMV insights).
- Pure helpers (unit-tested): `capabilityMatrix`, `affiliateEligible`, `commerceTypeValid`, `productTypeDistribution`, `sharedFoundationCoverage`, `gmvShare`.
