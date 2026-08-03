# WMPC — Architecture (Session 7, Steps 81–89)

This document captures the **target architecture & engineering plan** for the WINDELS MarketPlace Community as required by Session 7 Steps 81–89 (real/complete DB schema, microservices split, scaling/performance plan, security & compliance architecture, production deployment architecture, investor-ready system diagram, final platform audit checklist). It is a planning/reference artifact — the running system is a well-structured modular monolith (Express + Next.js); the decomposition below is the path to scale, applied incrementally and additively per CLAUDE.md.

**As of:** end of Session 7 (Steps 1–70 implemented across Sessions 1–7).

---

## 1. System context (C4 L1)

```mermaid
flowchart LR
  subgraph Users
    C[Customer]
    V[Vendor]
    A[Admin / Super Admin]
    D[Delivery Agent]
  end
  WMPC[WMPC Platform<br/>Express API + Next.js Web] --> PG[(PostgreSQL)]
  WMPC --> Redis[(Redis<br/>queue + cache)]
  WMPC --> S3[(S3 / R2<br/>media)]
  WMPC --> GW[Payment Gateways<br/>Paystack/Flutterwave/Stripe/PayPal/Crypto]
  WMPC --> SMTP[SMTP / Email]
  WMPC --> SMS[SMS Provider]
  C --> WMPC
  V --> WMPC
  A --> WMPC
  D --> WMPC
```

---

## 2. Real/complete DB schema (Step 81)

The schema is built **additively** every session and is the single source of truth (`backend/prisma/schema.prisma`). Current state: **77 models / 44 enums**, snake_case columns mapped to camelCase in TypeScript via Prisma.

| Domain | Core models | Owning session |
|---|---|---|
| Identity & RBAC | `User`, `Role`, `Permission`, `RefreshToken`, `PasswordResetToken`, `LoginActivity`, `AuditLog`, `DeviceFingerprint` | 1, 3 |
| Commerce | `Product`, `ProductCategory`, `Order`, `OrderItem`, `OrderStatusHistory`, `ProductVisualIndex`, `Dish`, `FoodMenu`, `MenuCategory`, `KitchenOrder` | 2, 3, 5 |
| Fintech | `Wallet`, `WalletLedger`, `EscrowLedger`, `EscrowEvent`, `CommissionRule`, `CommissionRecord`, `Coupon`, `CouponUsage`, `FlashSale`, `FeaturedPlacement`, `BannerAd`, `LoyaltyAccount`, `LoyaltyTransaction` | 2, 6 |
| Risk | `FraudAlert`, `FraudRule` | 2 |
| Engagement | `Review`, `ReviewHelpful`, `WishlistItem`, `SubscriptionPlan`, `UserSubscription`, `SubscriptionInvoice`, `AffiliateProgram`, `AffiliateLink`, `AffiliateReferral`, `AffiliatePayout`, `Event`, `EventTicket`, `TicketPurchase`, `EventWaitlist`, `ForumCategory`, `ForumTopic`, `ForumPost`, `BlogCategory`, `BlogPost`, `ProductView`, `RecommendationFeedback`, `SearchHistory`, `Notification`, `NotificationPreference` | 3, 5, 7 |
| Comms | `Conversation`, `ConversationParticipant`, `ChatMessage`, `LiveStream`, `LiveStreamProduct`, `AnalyticsEvent`, `PaymentTransaction`, `Shipment`, `ShipmentStatusHistory` | 3 |
| Storefront/Admin | `Homepage`, `VendorStoreSetting`, `VendorProfile`, `FeatureFlag`, `PlatformSetting`, `EmailTemplate`, `LegalDocument`, `LegalAcceptance`, `DataRequest`, `Dispute`, `VendorSla` | 4, 6, 7 |

**Location tables** (`countries`/`states`/`cities`, `product_display_locations`, `product_shipping_locations`, `vendor_default_locations`, `shipping_zone_rates`, `product_region_pricing`) are **Session 10** (the Vendor Location Control Module) — additive and fully decoupled when they arrive.

**Discipline:** all migrations are additive; no FKs from existing tables to new ones where the new feature can stand alone; explicit relation names on multi-FK models; Decimal arithmetic always via `Number()`.

---

## 3. Microservices decomposition (Step 82) — target

The spec lists a service split: Auth, User, Product (catalog+inventory+location), Order & Escrow, Wallet, Subscription, Notification, Location, plus an API Gateway and per-service DBs. The current modular monolith already separates these as **domain modules** (`services/` + `controllers/` + `routes/`), so the split is an extraction, not a rewrite.

| Service | Owns | Suggested DB | Extract priority |
|---|---|---|---|
| **Auth Service** | `User`, `Role`, `Permission`, `RefreshToken`, `PasswordResetToken`, `LoginActivity`, `DeviceFingerprint`, 2FA | `auth` | High (stateless, security boundary) |
| **User Service** | `User` profile, `VendorProfile`, `LoyaltyAccount`, `LegalAcceptance`, `DataRequest` | `users` | Medium |
| **Product Service** | `Product`, `ProductCategory`, `Dish`, `FoodMenu`, `MenuCategory`, `ProductVisualIndex`, location tables (S10) | `catalog` | Medium |
| **Order & Escrow Service** | `Order`, `OrderItem`, `EscrowLedger`, `EscrowEvent`, `Shipment`, `Dispute`, `KitchenOrder` | `commerce` | High (transactional core) |
| **Wallet Service** | `Wallet`, `WalletLedger`, `CommissionRecord`, `Coupon`/`CouponUsage` | `fintech` | High (double-entry ledger) |
| **Subscription Service** | `SubscriptionPlan`, `UserSubscription`, `SubscriptionInvoice` | `billing` | Low |
| **Notification Service** | `Notification`, `NotificationPreference`, `EmailTemplate` + BullMQ queues | `notifications` | Medium |
| **Location Service** (S10) | `countries`/`states`/`cities`, display/shipping locations, shipping zones, region pricing | `geo` | Deferred to Session 10 |

**Extraction pattern (additive, no rewrite):** (1) keep the shared Prisma client behind a thin repository interface per domain today; (2) introduce an internal event bus (Redis Streams / BullMQ events) for cross-module writes; (3) extract one service at a time behind the API Gateway, keeping the `/api/v1` contract stable; (4) split the shared DB per service only when an extraction is proven. **Saga pattern** for distributed transactions (order → wallet debit → escrow hold already runs as a sequenced flow in `order.controller`). The API Gateway stays a single Next.js-internal proxy until the first extraction.

---

## 4. Scaling & performance plan (Step 83)

- **DB:** read replicas for read-heavy paths (storefront feed, search, analytics); connection pooling (PgBouncer); indexes already present on every hot FK/status/created_at column; partition `audit_logs`, `wallet_ledger`, `analytics_events`, `product_views` by month once volume warrants.
- **Caching (Redis):** active-countries/storefront-feed caches with explicit invalidation (the weighted-shuffle feed already uses a short-TTL in-memory cache); per-route cache headers; CDN for media + static JSON (location data).
- **Async:** BullMQ queues (notification, subscription renewal, event reminders, abandoned-cart in S8) with exponential backoff + dead-letter retention; idempotent producers.
- **Search:** the search service is an abstraction over PostgreSQL today, ES/Meilisearch-ready — swap internals only when volume demands.
- **Compute:** stateless API → horizontal autoscale; sticky sessions avoided (JWT + refresh-token rotation); graceful shutdown + health checks (`/admin/system-health`).
- **Frontend:** App Router SSR/ISR for SEO pages, code-split routes, `next/image`, skeleton loaders, client-side caching of cart/location.

---

## 5. Security & compliance architecture (Step 84)

- **AuthN/AuthZ:** JWT access (15m) + refresh (7d, rotated, hashed), RBAC enforced on every route via `requireRoles`/`requirePermission`; ownership middleware (`verifyVendorProductOwnership` pattern). 2FA (TOTP, Session 3). Per-account login rate limiting + lockout.
- **Data protection:** bcrypt password hashing; secrets in env (validated at boot via Zod); PII minimisation (location stored as IDs client-side, no IP in views); GDPR data requests + export (Session 7).
- **Web hardening:** Helmet, CORS allowlist, `express.json` size cap, file-upload mimetype allowlist + size cap, raw-body webhook signature verification (Session 3 gateways).
- **Audit:** unified `audit_logs` written by every privileged action + admin overrides (Sessions 1–7); CSV export for compliance.
- **Fraud:** real-time scoring engine + admin review queue (Session 2/3); the Session 13 AI-SOC superset consumes the same signals.
- **Compliance posture:** PCI DSS / SOC 2 / ISO 27001 surfaced as configuration toggles + reporting (not certification claims) in later sessions; legal acceptance tracking (Session 7).

---

## 6. Production deployment architecture (Step 85)

- **Containers:** `docker-compose` for local Postgres + Redis (present); production via Docker images (backend `dist/`, frontend `.next`) on a container orchestrator.
- **CI/CD:** install → lint → typecheck → test → build (the root `package.json` orchestrator gates every push); additive Prisma migrations run before app deploy; blue-green/rolling deploys.
- **Infra target:** load balancer → stateless API replicas (autoscaled) → Postgres (primary + read replicas) + Redis (HA) + S3/R2 + CDN; queue workers as a separate deploy unit; observability (Prometheus/Grafana per spec Part IV) + structured logging.
- **Zero-downtime:** migrations additive + backward-compatible; feature flags (`feature_flags`) gate rollout; maintenance-mode toggle in platform settings.
- **DR:** automated backups + PITR (Postgres), cross-region replication for the ledger/wallet, recovery testing + runbooks (DR prep checklist landed in Session 6 `/admin/launch-readiness`).

---

## 7. Investor-ready system diagram (C4 L2 container)

```mermaid
flowchart TB
  subgraph Client
    Web[Next.js Web App<br/>App Router + Redux]
  end
  subgraph Edge
    CDN[CDN / media + static]
  end
  subgraph Platform
    API[Express API<br/>modular monolith]
    GW[Payment Gateway Adapters]
    Q[BullMQ Workers<br/>notifications/renewals/reminders]
    SO[Socket.io<br/>real-time chat/live]
  end
  subgraph Data
    PG[(PostgreSQL<br/>77 models)]
    RD[(Redis<br/>queue+cache)]
    ST[S3/R2<br/>media]
  end
  Web --> API
  Web --> CDN
  API --> PG
  API --> RD
  API --> ST
  API --> GW
  API --> Q
  API --> SO
  Q --> RD
  Q --> PG
  SO --> RD
```

---

## 8. Final platform audit checklist (Steps 86–89 / Session 11/12 precursor)

Cross-referenced to CLAUDE.md §13 (final completion checklist) and §11 (Mega Prompt). Items not yet built are tagged with their owning session.

| Area | Status |
|---|---|
| DB migrations additive + working | ✅ (Sessions 1–7) |
| Auth (register/login/logout/reset/2FA) + RBAC | ✅ |
| Escrow + Wallet (double-entry) + Fraud | ✅ |
| Products + reviews + wishlist + affiliate + events + chat + live + logistics + commission + search + AI search | ✅ (S3) |
| Marketplace storefront + cart + checkout + vendor dashboard + admin widgets | ✅ (S4) |
| Food system + recs + forum + i18n + SEO + PWA | ✅ (S5) |
| Admin/vendor tools (flags, settings, coupons, flash sales, reporting, audit, moderation, monetization, loyalty, bulk CSV, DR audit) | ✅ (S6) |
| Governance/content/scaling (legal/compliance, blog, disputes, vendor SLA, content moderation) | ✅ (S7) |
| Nigerian services module | ⬜ Session 8 |
| Creator economy (digital products) | ⬜ Session 9 |
| Vendor Location Control Module (location tables, Geo-IP, filtering, shipping zones, region pricing) | ⬜ Session 10 |
| Platform-wide integration + completion testing | ⬜ Session 11 |
| Production readiness (location completion, monitoring, DR, staging) | ⬜ Session 12 |
| Enterprise AI/Security/Communication (Steps 126–128) | ⬜ Session 13 |
| Parts IX–XXII (Steps 129–290, excl. Part XVI 191–200 & Part XXI 271–280 gaps) | ⬜ Sessions 14–25 |

**Open spec gaps (do not implement):** Part XVI (Steps 191–200), Part XXI (Steps 271–280) — undefined in the supplied spec; flagged to the product owner.
