# Step 195: Affiliate & Referral Commerce

## 1. Purpose
Build an affiliate and referral platform into WMPC.

## 2. Functional Requirements
Support:

* Affiliate registration.
* Affiliate approval.
* Affiliate profiles.
* Tracking links.
* Referral codes.
* Conversion tracking.
* Commission rules.
* Commission calculations.
* Commission approval.
* Affiliate payouts.
* Affiliate dashboards.
* Vendor-specific affiliate programs.
* Marketplace-wide affiliate programs.
* Fraud detection.

Track the full referral lifecycle:

```text
Affiliate
→ Referral
→ Product View
→ Cart
→ Purchase
→ Verified Conversion
→ Commission
→ Approval
→ Payout
```

Do not release commissions until the configured validation period and fraud checks are satisfied.

## 3. Backend Requirements
- Affiliate registration and approval workflow.
- Tracking link generation with unique identifiers.
- Cookie-based and link-based referral tracking.
- Conversion verification service (matches referral to purchase).
- Commission calculation engine (percentage, fixed, tiered).
- Commission approval workflow with configurable validation period.
- Payout engine (manual, automatic, threshold-based).
- Fraud detection service for suspicious referral patterns.

## 4. Frontend Requirements
- Affiliate registration form.
- Affiliate dashboard (links, earnings, payouts, performance).
- Vendor affiliate program management interface.
- Admin affiliate overview and management.

## 5. Database Requirements
- Affiliates table (user_id, status, payment_details, referral_code).
- Tracking links table (affiliate_id, target_url, code, campaign).
- Referrals table (affiliate_id, referred_user_id, status, timestamp).
- Conversions table (referral_id, order_id, commission_amount, status).
- Commissions table (conversion_id, amount, status, approval_date, payout_date).
- Payouts table (affiliate_id, amount, status, method, date).

## 6. API Requirements
- Affiliate registration and profile management API.
- Tracking link generation API.
- Conversion tracking API (internal, integrated with order system).
- Commission reporting API.
- Payout management API.

## 7. Security Requirements
- Prevent fraudulent referral signups and self-referrals.
- Commission must not be released until validation period and fraud checks pass.
- Affiliate data must be isolated per affiliate account.
- Payout details must be securely stored.

## 8. Permissions/RBAC
- Affiliates: manage profile, view links, track earnings, request payouts.
- Vendors: create vendor-specific affiliate programs.
- Administrators: manage affiliates, approve commissions, process payouts, configure rules.

## 9. Admin Requirements
- Approve/reject affiliate registrations.
- View all affiliates, referrals, conversions, and commissions.
- Configure commission rules and validation periods.
- Process payouts (manual or automatic).
- Review fraud alerts.

## 10. Vendor Requirements
- Vendors can create affiliate programs for their own products.
- Vendors can set commission rates for their products.
- Vendors can view affiliate performance for their programs.

## 11. Customer Requirements
- Customers can become affiliates through registration.
- Customers can share referral links and earn commissions.

## 12. Integration Requirements
- Integrate with existing user/customer system for affiliate accounts.
- Integrate with existing order system for conversion tracking.
- Integrate with existing payment system for payouts.

## 13. Notifications
- Notify affiliates of conversions, commissions approved, and payouts.
- Notify vendors of affiliate activity for their programs.
- Notify administrators of pending approvals and fraud alerts.

## 14. Audit Logging
- Log all affiliate registrations, approvals, and rejections.
- Log all conversion tracking events.
- Log all commission calculations and approvals.
- Log all payouts.

## 15. Tests
- Unit tests for commission calculation and fraud detection.
- Integration tests for full referral-to-payout lifecycle.
- Negative tests for self-referrals, fraudulent conversions, invalid tracking links.
- Permission tests for affiliate/vendor/admin isolation.

## 16. Acceptance Criteria
- Affiliate registration, approval, and profiles work.
- Tracking links and referral codes generate conversions.
- Commission rules calculate correctly.
- Commissions are not released until validation period and fraud checks pass.
- Affiliates can view earnings and request payouts.
- Fraud detection catches suspicious patterns.

## 17. Production Certification Requirements
- Integration tests pass.
- Security validation passes.
- Fraud detection validated.
- No critical defects remain.