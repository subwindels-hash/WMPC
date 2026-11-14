# WMPC Domain-Organized Prisma Schema

WMPC uses Prisma 6 multi-file schema loading (`"prisma": { "schema": "prisma" }` in `backend/package.json`):

- `backend/prisma/schema.prisma` contains **only** the `generator client` and `datasource db` blocks (keeping `backend/prisma/migrations` anchored at `backend/prisma/`).
- `backend/prisma/domains/01_*.prisma` through `18_*.prisma` organize all **879 models** and **115 enums** by bounded context without altering table names, column types, indexes, relations, foreign keys, or migration history.

## Domain Map

| File | Bounded Contexts Covered |
|---|---|
| `backend/prisma/domains/01_identity_orders_escrow_wallet.prisma` | Identity, RBAC, Users, Vendors, Sessions, Audit, Orders, Escrow, Wallet & Fraud Detection |
| `backend/prisma/domains/02_core_commerce_engagement_logistics.prisma` | Products, Subscriptions, Reviews, Wishlist, Affiliate, Events, Notifications, Chat, Live Stream, Applause, Logistics & Commissions |
| `backend/prisma/domains/03_storefront_food_marketing_governance.prisma` | Storefront Templates, Food Operations, Recommendations, Forum, Feature Control, Promotions, Monetization, Loyalty, Legal & Blog |
| `backend/prisma/domains/04_nigerian_services_store_builder_creator.prisma` | Show Love, Product Bundles, Visual Store & Page Builder, Nigerian Services, SMM Panel, Creator Economy & Location Control |
| `backend/prisma/domains/05_enterprise_ai_security_communications.prisma` | Enterprise AI Governance, Security Controls & Multi-Channel Communications |
| `backend/prisma/domains/06_unified_product_catalog_merchandising.prisma` | Unified Commerce Product Engine, Livestock Commerce, Enterprise Catalog & Vendor Product Management |
| `backend/prisma/domains/07_commerce_intelligence_pricing.prisma` | Enterprise Commerce Intelligence, Promotion Rules, Customer Care & Multi-Currency Listing Pricing |
| `backend/prisma/domains/08_enterprise_platform_services.prisma` | Enterprise Platform Services: Tax, AML, Treasury, Subscriptions, Workflows & Search |
| `backend/prisma/domains/09_platform_ecosystem_extensibility.prisma` | Developer Platform, App Store, Webhooks, Integrations & Data Mesh |
| `backend/prisma/domains/10_enterprise_operations_global_commerce.prisma` | Enterprise Operations, Global Supply Chain, B2B Trade & Business Continuity |
| `backend/prisma/domains/11_platform_intelligence_commerce_os.prisma` | Platform Intelligence, Experience Orchestration & Commerce OS |
| `backend/prisma/domains/12_standards_delivery_framework_gift_store.prisma` | Enterprise Standards, Delivery Framework, Global Readiness & WMPC Gift Card Store |
| `backend/prisma/domains/13_ai_workforce_payments_vendor_settlements.prisma` | AI Workforce, Revenue Guardian, Payment Intent Engine, Geo-Billing, Vendor Settlements & RFQ Sourcing |
| `backend/prisma/domains/14_gift_card_network_travel_auctions_trading.prisma` | Gift Card Merchant Network, Flight Booking, External Gift Card Marketplace, Auctions & Gift Card Trading |
| `backend/prisma/domains/15_security_healthcare_regulated_invoicing.prisma` | Auth Providers, Identity & Payout Protection, Private Security Hire, Pharmacy/Healthcare & Vendor Invoicing |
| `backend/prisma/domains/16_delivery_dispatch_omnichannel_pos.prisma` | Delivery Dispatch Service & Omnichannel POS / Retail Management |
| `backend/prisma/domains/17_visitor_intelligence.prisma` | Visitor Intelligence: live map, Who's Online, analytics, traffic sources, reports & Super Admin tracking configuration |
| `backend/prisma/domains/18_barcode_label_studio.prisma` | Barcode & Label Studio: barcode/QR generation, label templates, bulk jobs & metadata history |

## Validation & Tooling

- Validate structure & DMMF integrity: `npm --prefix backend run db:schema:check`
- Generate Prisma Client (offline WASM): `npm --prefix backend run db:generate:offline`
- Verify zero baseline DDL drift: `npm --prefix backend run db:migrate:baseline:check`
