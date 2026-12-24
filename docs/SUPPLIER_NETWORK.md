# Supplier network (Phase 1)

Manufacturers, wholesalers, distributors, dropshippers, importers/exporters,
brand owners and retail vendors register as suppliers, are verified by
marketplace staff, and sell through the existing marketplace.

## Model

A supplier is an existing **vendor account** with a `SupplierProfile`. There is
no second login, catalogue, wallet or checkout. Vendors without a profile are
unaffected.

| Table | Holds |
|---|---|
| `SupplierProfile` | Type, business details, verification status |
| `SupplierDocument` | Private verification files and their review state |
| `SupplierListing` | Trade terms for a `Product`: lead and dispatch times, ship-to countries, returns, certifications |

The older `Supplier` and `SupplierRegistration` tables belong to procurement and
are not linked to vendor accounts; this feature does not use them.

## Verification

```
PENDING_VERIFICATION -> UNDER_REVIEW -> VERIFIED <-> RESTRICTED
                                          |             |
                                          +-> SUSPENDED <-+
```

Staff can also reject an application, or send a verified supplier back to
review. Each supplier type has required fields and documents (`TYPE_RULES` in
`backend/src/services/supplier.service.ts`); verification needs every required
document approved. Restriction, suspension and rejection need a reason.

## Selling rules

* A new listing needs a verified supplier **and** an approved listing.
* A vendor applying for the first time keeps the listings already on sale.
* Restricted suppliers keep live listings but cannot publish new ones.
* Suspension, or rejection after an earlier verification, takes listings off sale.
* Checkout refuses blocked suppliers and countries a listing does not ship to.
* Wholesale price and minimum order quantity use the existing `Product` fields.

Every vendor path that can put a product on sale must call
`supplierNeedsReview` (directly or through `needsReview` in
`mobility.service.ts`). Add the call to any new publish path. Admin approval
actions are the review itself; checkout still blocks suspended suppliers.

## Screens and API

| Who | Screen | API (`/api/v1`) |
|---|---|---|
| Vendor | `/supplier` | `/suppliers/me...` |
| Admin, super admin | `/dashboard/admin/suppliers` | `/admin/suppliers...` |

Admins see their own marketplace tenant; super admins see all.

## Deployment

1. Apply migration `20261223130000_supplier_network`.
2. Configure the malware scanner (`MALWARE_SCAN_HOST`, ClamAV). Document
   uploads are refused without it outside tests.
3. Configure private S3 storage for production.

## Not in Phase 1

Multi-tier pricing; reseller import and margin tools for dropshipping; automatic
forwarding of orders to suppliers; supplier acceptance, production and customs
order states; supplier API keys and external store connectors; bulk import; and
any new commission, settlement, logistics or subscription rules for suppliers.
