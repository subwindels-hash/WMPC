# Vendor-controlled affiliate commissions

## Commission policy

Affiliate rules are resolved in this order: product override, the vendor program default, then the Super Admin-configured platform default used when a vendor program is first created. The current bootstrap policy is a 0.01–50 rate range, a 5 default, and percentage plus fixed-per-unit methods. Super Admin changes are stored under `platform_settings.affiliate_commission_policy`; the `affiliates.*` platform feature controls remain authoritative and can block new use.

Percentage commissions use the product line amount after order discounts, with order discounts allocated proportionally across the order subtotal. Tax and shipping are excluded. Fixed-per-unit commissions use the configured amount times qualifying quantity; a fully discounted line has no eligible base and does not qualify. Commission amounts are rounded to currency minor units. Product-specific rule, method, eligible base, currency and amount are copied onto the existing `affiliate_referrals` ledger entry.

A vendor rule change is effective for subsequently placed orders. It does not rewrite existing referral records. Product eligibility changes hide the product from the marketplace and prevent new attribution. A created order is pending until it qualifies; Super Admin review can approve only a paid, non-cancelled, non-refunded order. Pending commissions on cancellations/refunds are rejected. Affiliate payouts and credits continue through the existing referral, wallet and wallet-ledger workflow.

Only active products approved for affiliate promotion are published. WMPC Super Admin moderates eligibility and can suspend an affiliate account; suspended accounts cannot create links or earn new attribution. Existing historical affiliate entries remain in place.

## Deployment

Apply the additive migration `20261019000000_vendor_affiliate_controls` with the normal Prisma migration deployment process, then regenerate the Prisma client. It alters existing products, orders, affiliate programs, links, referrals and users; it does not create a parallel commerce or commission ledger.

## Staging acceptance checklist

1. Migrate a staging database containing legacy affiliate programs, links and referrals; verify historical rows still load.
2. As two different vendor accounts, configure defaults, methods, product inclusion, overrides and bulk changes; verify cross-vendor product IDs return an authorization error.
3. Check invalid, out-of-range, unsupported-method and excess-precision rates are rejected; verify audit records identify actor and before/after data.
4. Approve one active product, leave another pending moderation, and verify only the approved eligible item appears in the affiliate marketplace.
5. Generate product-specific links, resolve them, complete paid test orders, and verify product/vendor/affiliate association plus correct method, base, currency and amount snapshots.
6. Replay order/payment events and verify the unique order-line key prevents a second referral/commission entry.
7. Change and remove product rates after a qualifying order; verify historical snapshots do not change and later orders use the new rule or no rule.
8. Test pending commission rejection on order cancellation/refund, approval gating, affiliate suspension and restoration, and the existing wallet/payout process.
9. Toggle `affiliates.program`, `affiliates.vendor_controls`, `affiliates.product_eligibility`, `affiliates.tracking` and `affiliates.commission_calculation` in the platform feature console; verify disabled controls block the matching new activity.
10. Re-login as vendor and affiliate and confirm saved settings, referrals, commissions and moderation states remain persistent.

Staging execution is a release gate; this repository change has not been applied to or exercised against a deployed staging environment.
