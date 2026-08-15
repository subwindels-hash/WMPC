# Step 199: External Gift Card & Digital Goods Expansion

## 1. Purpose
**CRITICAL: THIS IS A SEPARATE INTEGRATION AND MUST NOT REPLACE THE EXISTING WMPC GIFT CARD MODULE.**

The existing WMPC Gift Card functionality must remain intact.

Build a separate **External Gift Card Integration Layer** that allows WINDELS Marketplace Community to sell gift cards supplied by approved external gift-card providers.

## 2. Functional Requirements
The system should be capable of supporting brands such as:

* Amazon.
* Apple.
* Google.
* Other supported gift-card brands.

Do not hard-code the system around only these brands.

Build it as a provider-agnostic architecture.

Example architecture:

```text
WMPC
 │
 ├── Native WMPC Gift Cards
 │
 └── External Gift Card Integration Layer
       │
       ├── Provider A
       ├── Provider B
       ├── Provider C
       └── Future Providers
```

The external integration layer must support, where the provider offers them:

* Product catalog synchronization.
* Brand synchronization.
* Denomination synchronization.
* Pricing.
* Availability.
* Purchase.
* Gift-card issuance.
* Delivery.
* Balance inquiry.
* Redemption status.
* Transaction status.
* Refund handling where supported.
* Provider webhooks.
* Provider reconciliation.
* Fraud/risk controls.

## 3. Backend Requirements
- Create an internal provider adapter interface so new gift-card providers can be added without changing the core marketplace.
- Provider agnostic architecture — not hard-coded to specific brands.
- Synchronization service for provider catalogs, brands, and denominations.
- Purchase orchestration service (buy external gift card → order → payment → provider API → delivery).
- Delivery service (email, SMS, downloadable voucher).
- Balance and redemption inquiry service.
- Webhook handler for provider events.
- Reconciliation service for financial matching with providers.

## 4. Frontend Requirements
- External gift card product listing integrated into the marketplace catalog.
- Purchase flow integrated with existing cart and checkout.
- Delivery status display in customer orders.
- Admin provider management interface.

## 5. Database Requirements
- External gift card providers table (name, adapter_class, configuration, status).
- External gift card products table (provider_id, external_id, brand, denomination, price, currency, status).
- External gift card orders table (order_id, provider_product_id, external_reference, status, delivery_method, delivered_at).
- Provider transaction log table (provider_id, type, request, response, status, timestamp).
- Provider reconciliation table.

## 6. API Requirements
- Provider CRUD API (admin).
- External gift card product listing API.
- Purchase external gift card API (integrated with checkout).
- Check balance API.
- Check redemption status API.
- Provider webhook receiver API.

## 7. Security Requirements
- Provider credentials must be securely stored and never exposed to frontend users.
- External gift card purchases must be protected against fraud.
- Provider webhooks must be validated with secure signatures.
- Prevent duplicate processing of external gift card orders.

## 8. Permissions/RBAC
- Administrators: manage providers, view transactions, reconcile.
- Vendors: no direct access to external gift card configuration.
- Customers: view and purchase external gift cards.

## 9. Admin Requirements
- Add, configure, enable/disable external gift card providers.
- View synchronization status and logs.
- Monitor purchase transactions and delivery status.
- Perform reconciliation.
- View fraud/risk alerts.

## 10. Vendor Requirements
- Vendors cannot configure external gift card providers (platform-level feature).
- Vendors may have external gift cards as products in their catalog if configured by admins.

## 11. Customer Requirements
- Customers can view available external gift card products.
- Customers can purchase external gift cards through the standard checkout flow.
- Customers can check balance and redemption status.

## 12. Integration Requirements
- Integrate with existing WMPC Gift Card system (side by side, not replacement).
- Integrate with existing cart, checkout, payment, and order systems.
- Provider adapter interface for connecting new providers.

## 13. Notifications
- Notify customers of gift card delivery.
- Notify administrators of provider synchronization errors or transaction failures.

## 14. Audit Logging
- Log all provider API calls (request and response, with sensitive data masked).
- Log all external gift card purchases and deliveries.
- Log provider webhook events.
- Log reconciliation results.

## 15. Tests
- Unit tests for provider adapter interface.
- Integration tests with mock providers.
- Provider-specific integration tests (where sandbox available).
- Negative tests for provider failures, timeouts, invalid webhooks.
- Idempotency tests for purchase and webhook processing.

## 16. Acceptance Criteria
- External gift card provider architecture is provider-agnostic (not hard-coded to specific brands).
- New providers can be added via adapter interface without changing core marketplace.
- Existing WMPC Gift Card functionality remains intact and untouched.
- External gift card purchase, delivery, balance inquiry, and redemption status work where providers support them.
- Provider webhooks and reconciliation work.

## 17. Production Certification Requirements
- Integration tests pass.
- Existing WMPC Gift Card regression tests pass.
- Provider adapter interface validated.
- Security validation passes (credentials secure, webhooks validated).
- Idempotency validated.
- No critical defects remain.