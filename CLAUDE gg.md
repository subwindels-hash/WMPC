# WINDELS MARKETPLACE COMMUNITY (WMPC) — CLAUDE.md UPDATE

> **Note on scope:** I don't have access to your actual repo or the current CLAUDE.md file in this chat, so I can't verify what's already implemented or merge line-by-line against existing sections. What follows is a clean, consolidated addendum covering the four specs you provided (Vendor-Controlled Affiliate Program, Global Branding Footer, External Gift Card Payment Integration, and the 200-Agent AI Customer Care Workforce). Drop this into your real CLAUDE.md and reconcile section numbers against what's already there — or if you paste me the current file, I can do the actual merge and de-duplication pass the specs call for.

---

## 0. Pre-Implementation Rule (applies to every section below)

Before writing any code for the features in this document:

1. Locate and read the existing implementations of: Affiliate & Referral System, Affiliate Dashboard, Vendor Dashboard, Product Management, Commission Engine, Wallet, Payout, Gift Card System, Payment System, Ledger, Settlement, Fraud Detection, Refund/Chargeback, Developer Platform, AI Agent Platform, Product Search / Vector Search, Notification Hub, and the shared design system / branding components.
2. Do **not** create parallel or duplicate versions of any of these systems.
3. Extend and reuse existing components, tables, and services wherever possible.
4. Preserve existing architecture, numbering, and roadmap structure — update only the affected sections and implementation steps.
5. Update this file's section numbering to match the real document once merged.

---

## 1. Vendor-Controlled Affiliate Program

**Integrates into:** Affiliate & Referral System, Affiliate Dashboard, Creator Economy, Vendor Dashboard, Product Management, Commission Engine, Wallet, Payout.

### 1.1 Vendor Affiliate Controls
Each vendor can independently:
- Enable/disable affiliate sales for their store
- Set commission rules (own defaults, per-product, per-affiliate)
- Select/remove which products are affiliate-eligible
- Create campaigns with start/end dates, sales limits, budget limits
- Review affiliate performance
- Approve/reject affiliate applications (where approval mode requires it)

### 1.2 Product-Level Affiliate Settings
On product create/edit:
- Affiliate sales: enable / disable
- Commission type: percentage or fixed amount (₦ or $)
- Commission amount, validated against vendor-configured limits so it can never produce a negative-margin transaction

### 1.3 Affiliate Product Catalog
A marketplace/catalog view (built on the existing affiliate system, not a new one) showing per product: image, name, vendor, commission rate, estimated commission, price, eligibility, campaign details, and a link-generation action. Affiliates can search/filter by category, commission rate, vendor, location; view details; generate/copy/share links; and track clicks, conversions, commissions.

### 1.4 Vendor Affiliate Dashboard
Added to the existing Vendor Dashboard. Metrics: total affiliate sales, total commissions paid, pending/approved/rejected commissions, top affiliates, top products, clicks, conversion rate, affiliate-driven revenue, affiliate ROI. Controls: program settings, commission settings, product eligibility, affiliate approval, campaign creation, performance and commission reports.

### 1.5 Commission Rule Priority
When multiple rules could apply, resolve in this order:
1. Campaign-specific commission
2. Affiliate-specific commission
3. Product-specific commission
4. Vendor default commission
5. Platform default commission

All commission calculations must be transparent and logged with the rule that was applied.

### 1.6 Affiliate Program Modes
- **Open** — any eligible affiliate can promote approved products
- **Approval Required** — affiliate applies, vendor approves
- **Private/Invite Only** — vendor invites specific affiliates

Vendors can approve, reject, suspend, or remove affiliates and view their performance.

### 1.7 Attribution
Track the full journey: link generated → clicked → product viewed → added to cart → purchase completed → order confirmed → return/refund window passes → commission becomes payable.

Requirements: unique affiliate IDs, unique tracking links, cookie/session + account-based attribution, configurable attribution windows, last-click attribution, and fraud/duplicate-attribution prevention.

### 1.8 Commission Lifecycle
`Pending → Order Confirmed → Holding Period → Approved → Available for Withdrawal → Paid`

On cancellation, refund, chargeback, or fraud determination, the corresponding commission is reversed, adjusted, or held depending on transaction state.

### 1.9 Financial Integration
Every commission transaction integrates with the existing double-entry ledger, vendor/affiliate wallets, commission engine, escrow, refund, chargeback, and fraud systems, and must record: transaction ID, affiliate ID, vendor ID, product ID, order ID, amount, currency, rule used, attribution data, status, timestamp, correlation ID.

### 1.10 Multi-Vendor Orders
For a single order spanning multiple vendors: calculate and record each vendor's affiliate commission independently, applying each vendor's own rules, with no cross-vendor bleed.

### 1.11 Campaigns
Vendor-defined campaigns with name, product list (each with its own rate or fixed commission, or excluded), start/end dates, eligibility, max sales limit, and budget limit.

### 1.12 Admin/Super Admin
Platform-wide affiliate policy, max commission limits, default rules, fraud monitoring, transaction visibility, dispute resolution, freezing/reversing commissions, full audit trail — vendors keep control of their own programs within these platform-wide limits.

### 1.13 Analytics
Clicks, unique visitors, conversion rate, orders, gross sales, commission earned, refund rate, and earnings broken out by product/vendor/campaign/time — surfaced to affiliates, vendors, admins, and super admins via the existing analytics system.

---

## 2. Global Branding Footer — "WINDELS Marketplace Community"

**Integrates into:** existing branding/footer/layout/design-system/shared-UI components across web, iOS, Android, Windows, macOS. Do not create a parallel branding or footer system.

### 2.1 Required Content (exact wording, do not alter)
- Left: **"Proudly Powered by WIL.®"**
- Right: **"© [CURRENT YEAR] WINDELS GROUP"** — year must be computed dynamically (never hardcoded) and roll over automatically.

### 2.2 Layout Rules
- **Web / Windows / macOS:** two-sided horizontal footer, left/right aligned as above, integrated into the existing bottom app layout, responsive, non-intrusive to nav/content.
- **iOS / Android:** horizontal when there's room; stack vertically (powered-by line, then copyright line, in that order) on narrow screens. Must work across small/large phones, tablets, portrait/landscape, varying densities.

### 2.3 Shared Component
Build/extend a single reusable component (e.g. `GlobalBrandingFooter`, name to match existing conventions) that:
- Renders both lines with a dynamically computed year
- Supports horizontal and stacked layouts
- Supports light/dark/system themes and any existing WMPC theme variants
- Uses existing design tokens/typography/spacing — no new duplicate token set
- Is reused across web/desktop layouts and adapted (not reimplemented) for mobile via the shared component architecture

### 2.4 Validation Checklist
- Web: desktop/tablet/mobile browser, responsive breakpoints, light/dark
- iOS: small/large iPhone, iPad, portrait/landscape
- Android: small/large phone, tablet, portrait/landscape
- Windows: various window sizes, maximized, resizable, light/dark
- macOS: various window sizes, full-screen, resizable, light/dark

---

## 3. External WMPC Gift Card Payment Integration & Settlement

**Integrates into:** Gift Card System, Wallet, Payment System, Payment Processor Integrations, Ledger, Settlement, Merchant System, Developer Platform, API Platform, Fraud Detection, Refund/Chargeback, Compliance. No duplicate payment/wallet/ledger/fraud/settlement systems.

### 3.1 Objective
Let external platforms/merchants accept **WMPC Gift Cards** as a payment method, with WMPC retaining full control of verification, authorization, ledger recording, risk management, refunds, and settlement — external platforms can never bypass these controls or write directly to gift card/wallet/ledger/settlement state.

### 3.2 Standard Flow
```
Customer selects WMPC Gift Card
  → External platform creates payment request
  → WMPC payment session created
  → Gift card details submitted & verified (exists, active, sufficient balance, not expired, not frozen, within limits)
  → Fraud/risk checks
  → Authorization → balance reserved/debited → capture
  → Ledger entry recorded
  → External platform gets confirmation
  → Settlement processed per schedule
```

### 3.3 Merchant/Platform Onboarding
Business registration, merchant account, KYC/KYB where required, settlement account config, API credentials/keys, OAuth where applicable, webhook config, allowed domains/apps, environment management. **Sandbox** and **Production** are separate; production credentials are withheld until onboarding/approval completes.

### 3.4 Payment States
`Created → Pending → Authorized → Captured → Failed / Cancelled / Refunded / Partially Refunded / Disputed → Settled`
Idempotency keys required throughout to prevent duplicate charges.

### 3.5 Balance Protection
Guard against double spending, replay attacks, duplicate requests, concurrent balance abuse, and unauthorized access via atomic balance operations, transaction locks, idempotency keys, unique transaction references, authorization records, and full ledger records.

### 3.6 Settlement
Every successful transaction generates a settlement record with: merchant/platform ID, transaction ID, gift card transaction ID, gross amount, WMPC fee, platform fee, refund/chargeback adjustments, net amount, currency, status, date, reference.

Statuses: `Pending → Processing → Scheduled → Settled`, plus `Failed`, `Reversed`, `On Hold` (fraud suspicion, investigation, pending refund, open chargeback, incomplete compliance).

Schedules: instant (where permitted), daily, weekly, custom — configurable by merchant, country, currency, risk level, business type, transaction type.

### 3.7 Integration Methods
API integration, hosted payment page, SDKs (web/JS/mobile), embeddable checkout component — all routed through WMPC's payment infrastructure regardless of method.

### 3.8 Webhooks
Events: payment created/authorized/captured/failed/refunded/partially refunded, chargeback opened, settlement scheduled/completed/failed. Each webhook carries event ID, type, transaction/merchant reference, timestamp, signature. Implement signature verification and retries.

### 3.9 Refunds
Full/partial refunds integrated with the existing Refund System: gift card balance restoration where applicable, settlement adjustment, ledger reversal entries. Idempotent and auditable.

### 3.10 Fraud & Risk
Monitor repeated failed attempts, unusual volume, rapid repeated transactions, suspicious merchant activity, gift card abuse, account takeover signals, API abuse, replay attempts, geographic anomalies. System can decline, require step-up verification, freeze cards, hold settlement, suspend integrations, or open investigation cases.

### 3.11 Developer Dashboard
Integration management, API key creation/rotation (secrets never re-displayed after creation), transaction/refund/settlement visibility, webhook config, API usage/error visibility, report downloads.

### 3.12 API Security
API key auth, OAuth where applicable, secret rotation, rate limiting, IP/domain restriction, request signing, idempotency keys, webhook signatures, audit logging. Internal WMPC payment credentials are never exposed externally.

### 3.13 Sandbox
Must support successful/failed payments, insufficient balance, expired/frozen cards, refunds, webhooks, settlement events — with zero effect on real funds or production balances.

### 3.14 Ledger & Multi-Currency
All transactions post to the existing double-entry ledger (gift card debit, payment receivable, WMPC fees, merchant payable, refund reversals, settlement). Where multi-currency is supported: validate currency, apply exchange rules, and record original currency, settlement currency, and conversion rate/fee transparently.

### 3.15 Admin/Super Admin
Approve/suspend integrations, configure merchant fees and settlement schedules, set transaction limits, view all transactions, hold/release settlements, investigate fraud, process disputes, manage API access, view integration health.

---

## 4. 200 AI Customer Care Agent Workforce & Visual Product Discovery

**Integrates into:** existing AI Agent Platform/Marketplace, Customer Support system, Product Search, Vector Search, Product Media / 360°/3D Media, Notification & Communication Hub. No duplicate AI agent, support, search, vector DB, recommendation, conversation, or profile systems.

### 4.1 Objective
A coordinated workforce of 200 specialized AI Customer Care Agents (not 200 identical chatbots) covering chat support, order/vendor/payment/gift-card/delivery/refund/dispute help, product recommendations, and image-based visual product discovery, with escalation to humans or specialist agents.

### 4.2 Agent Identity
Each agent has: unique name, profile identity, avatar, personality, communication style, area of expertise, language capabilities, assigned responsibilities, permission boundaries, escalation rules, model configuration, conversation history, performance analytics. Identity (name, personality, avatar, style) stays fixed within and across conversations for a given agent — never changes mid-conversation.

**Transparency requirement:** agents are clearly labeled as AI (e.g. "Maya Johnson — AI Customer Care Specialist"). They must never claim to be a human employee, to be physically present, to have personally packed an order, or to have personally spoken to a vendor.

### 4.3 Departments (indicative distribution — tune to real support volume)
Marketplace Support · Product Specialists (fashion/electronics/beauty/food/home/automotive/digital/services) · Order Support · Payment Support · Vendor Support · Affiliate Support · Event & Ticket Support · Travel & Service Support · Dispute & Escalation Support.

### 4.4 Intelligent Routing
```
Customer message → intent detection → context/conversation analysis → best-fit agent selected → conversation continues
```
Routing is invisible to the customer — one continuous conversation even when the backend hands off between specialist agents.

### 4.5 Cross-Service Access
Agents can draw on authorized data from marketplace, products, vendors, orders, delivery, payments, wallet, gift cards, affiliate system, events, tickets, travel, accounts, refunds, disputes — strictly bounded to what's necessary for the agent's assigned task and existing permission rules.

### 4.6 Image Upload & Visual Product Discovery
```
Customer uploads image → image analysis → visual product search → similar-product matching → lookalike recommendations
```
Analyze category, color, shape, style, pattern, material appearance, and visible design features; run vector similarity search against the existing product embeddings/vector DB (not a new one); apply metadata, location, price, and availability filters. Present results conversationally (not a bare results grid), and support natural-language refinement ("show me this in black", "something cheaper", "only in Lagos", "closest match to the photo").

### 4.7 Memory, Handoff, Escalation
Agents retain relevant conversation context (current thread, stated preferences, products viewed/discussed, current order) within existing privacy, retention, and deletion rules. Handoff between AI agents, and from AI to human, preserves context so the customer never repeats themselves.

Escalate to a human when: the customer asks for one, the AI can't confidently resolve the issue, a financial dispute needs human review, fraud is suspected, a legal/compliance issue arises, a sensitive account action is required, or the customer is clearly dissatisfied. Escalation packages include conversation history, customer info, relevant order/payment references, AI analysis, and a recommended next action.

### 4.8 Supervision & Quality
A supervisory layer monitors the 200 agents for routing quality, incorrect responses, policy violations, hallucinations, and repeated failures; it can reassign conversations and flag agents for improvement, but cannot bypass authorization/permission controls.

### 4.9 Load Balancing
Automatic management of agent workload, conversation volume, specialization match, language, region, and customer priority; overflow routes to another qualified agent while keeping the conversation continuous.

### 4.10 Performance Analytics
Conversations handled, resolution rate, escalation rate, CSAT, response time, recommendation conversion, product CTR/purchase conversion, refund resolution, accuracy, and feedback — broken out per agent to identify which agents perform best for which needs.

---

## 5. Cross-Cutting Notes
- All four features above share infrastructure (wallet/ledger, vendor system, product catalog, permissions/audit) — implement in the order that unblocks the most shared plumbing first (typically: ledger/settlement extensions → affiliate → gift card payments → AI workforce, since the workforce needs the others' data surfaces to be useful).
- Every new capability must produce ledger entries, audit logs, and permission checks consistent with what's already enforced elsewhere in WMPC — no new system in this document gets a private escape hatch around existing fraud, refund, or compliance controls.
