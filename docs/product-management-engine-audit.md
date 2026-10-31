# WMPC Product Posting & Management Engine — Pre-Implementation Audit (2026-10-30)

## 1. What already exists (reused, NOT duplicated)

| Area | Existing implementation |
|---|---|
| Product record | `products` (Prisma `Product`) — one record powers storefront, cart, orders, search. `vendor_id` → `User`, `category_id` → `ProductCategory`, `status` (`ProductStatus`), `product_type` (14 values), `sale_mode` (BUY_NOW/AUCTION…), `images` JSON `{images,videos}`, `variant_options` JSON, ratings/sales counters. |
| Categories | `product_categories` tree (`parent_id`), seeded by `backend/prisma/marketplace-categories.ts` (31 departments → subcategories; tree supports child levels). Platform-global (`tenant_id NULL`). |
| Base product API | `backend/src/routes/product.routes.ts` (`/products`): public list/detail (ACTIVE only), vendor create/update/delete (`requirePermission('products',…)`), CSV bulk (`/bulk-csv`), single media upload (`/media-upload`), SUPER_ADMIN category CRUD. Service: `product.service.ts` (tenant-scoped, owner checks, FX listing-price audit, realtime events, search/visual indexing). |
| Typed products | `productTypeEngine.service.ts` + `/product-types`: schema-driven create for PHYSICAL/DIGITAL/SUBSCRIPTION/SERVICE/COURSE/BOOKING/BUNDLE/MEMBERSHIP/STREAM/INSTALLMENT/COMMUNITY/ANIMAL/EVENT_TICKET; Super Admin enable/disable (`ProductTypeCapability`). Frontend: `ProductTypeSelector` + `TypedProductBuilder` at `/vendor/products/new`. |
| Variations/attributes | `product_variations` (SKU, attributes JSON, price_adjustment, stock), `product_variation_options`, `product_attributes`, `/unified-products` routes. |
| Inventory | `product_inventory` (quantity/reserved/available/thresholds) + `product_inventory_transactions`; `productInventory.service.ts` (transaction-safe order decrement/restock, adjust, history, low-stock). Exposed via `/catalog/inventory/:productId`. |
| Warehouses | `warehouses`, `warehouse_items`, `warehouse_transfers`, `warehouse.service.ts` (create/list/stock/transfers/pick-lists). **No routes/UI.** |
| Media | `product_media/videos/documents/360/3d/ar/ai_assets`; `productMedia.service.ts`; upload middleware: local disk or private S3, `sharp` verified-image path (`verifiedImageUpload`), 10 MB general limit. Exposed via `/catalog/media/:productId` (URL-based add only). |
| Pricing | `product_pricing_rules` (tier/quantity/wholesale…), `product_discount_rules`, `product_price_history`; `productPricing.service.ts` (`computeFinalPrice`). Via `/catalog/pricing/*`. |
| SEO | `product_seo` + `productSeo.service.ts` (auto-SEO, score). Via `/catalog/seo/:productId`. |
| Approval | `productApproval.service.ts` state machine + `product_status_history` audit; `/catalog/approval/*` (vendor transition, admin approve, pending list). |
| Digital | `digital_products` + `digitalProduct.service.ts` (licenses, download caps, order-granted access). |
| Analytics | `product_analytics` (views/clicks/add_to_cart/purchases/revenue), `product_views`, `incrementProductAnalytics`. |
| Shipping | `product_shipping_profiles/rules` + full Delivery Service engine (2026-10-29) + `shipment.service.ts`. Product-level profile has **no API/UI**. |
| Barcodes | `product_barcodes` + `barcodeDecoder.service.ts` (unified search). |
| AI | `aiInference.service.ts` — configured local Ollama runtime (`WMPC_AI_*` env), `getAiInferenceProvider().generate/health`. No external key. |
| Auth/RBAC | JWT (`req.user.userId`), `authenticate`, `requirePermission`, `requireRoles`; vendor = `User` with vendor role; tenant via `X-Tenant-ID` + `withTenantContext` FORCE-RLS pattern (`productVendorContext`, `withTenantId`). |
| Notifications/audit | `notification.service.ts` (`notify`), `recordAdminAudit`, realtime events. |
| Config | `PlatformSetting` key-value (used for posting limits — no new config table). |
| Frontend vendor | `/vendor/products` (public-list based; drafts/review states explicitly *not shown* — "requires an approved owner-list API"), `/vendor/products/new` (type selector + TypedProductBuilder), `/vendor/products/[id]/edit` (core-fields form + media/inventory/options panels + approval transitions), `/vendor/bulk-upload` (paste-CSV only). Design: Tailwind + `marketplace.module.css`, `ProtectedRoute`, axios `api` client (`/api/v1`, tenant header interceptor). |

## 2. Defects / gaps found (fixed by this implementation)

1. **Broken moderation approve:** `productApproval.service.ts` transitions to `APPROVED`, but `ProductStatus` enum has no `APPROVED` (nor `SCHEDULED`) → vendor transition rejects it and `adminApprove` fails at the database. Fixed by additive enum values + extended transitions (incl. `SUSPENDED`).
2. **No vendor owner-list API** (all statuses, stats, search): dashboard cannot show drafts/pending/rejected/archived/stock states.
3. **Missing product fields** for a professional listing: subtitle, short description, SKU, manufacturer, model, condition, origin, warranty, sale/compare-at/cost/wholesale price, order-qty limits, tax, negotiable, backorder/pre-order, scheduling, quality score. Variations lack own price/barcode/dimensions/image columns.
4. **No autosave drafts, no category attribute definitions, no import jobs/history, no promotion requests** tables.
5. **No warehouse/shipping-profile APIs or UI; no admin product-moderation UI; no vendor analytics/reviews pages; media manager is URL-only with no reorder/crop/alt-text/variants.**
6. **No server-side HTML sanitization** for rich descriptions (no sanitize dependency).
7. Bulk import is paste-CSV only (no file/XLSX/template/history/export).

## 3. Implementation approach

Additive migration `20261031120000_product_management_engine` (new columns/tables only —
all existing products, IDs, vendor links, orders untouched), one orchestration service
(`vendorProduct.service.ts`) + `adminProduct.service.ts` delegating to the services above,
routes `/vendor-products` + `/admin-products`, a 9-step wizard + management dashboard in the
existing `/vendor/products` section (TypedProductBuilder retained for schema-driven service/
booking/course creation), and a Super Admin moderation page. AI features call the configured
`aiInference` provider only and fail honestly when the runtime is unavailable.
