# Step 200: Omnichannel Commerce

## 1. Purpose
Create a unified commerce layer that allows customers to interact with WMPC through multiple channels.

## 2. Functional Requirements
Supported channels should include:

* WMPC web application.
* WMPC mobile application.
* Public API.
* WhatsApp commerce.
* Future approved channels.

All channels should use the same underlying:

* Customer identity.
* Product catalog.
* Pricing.
* Cart.
* Orders.
* Payments.
* Gift cards.
* Promotions.
* Loyalty.
* Vendor data.

Do not create separate commerce logic for each channel.

Use a centralized commerce backend so that a transaction started on one channel can continue on another channel.

## 3. Backend Requirements
- Unified commerce API layer that all channels consume.
- Centralized cart service accessible from any channel.
- Sessio management allowing cross-channel cart continuation.
- Customer identity unified across all channels.
- Channel adapter abstraction for adding new channels without changing core commerce logic.

## 4. Frontend Requirements
- Web application (existing WMPC UI).
- Mobile application (responsive web or native).
- WhatsApp commerce interface (via WhatsApp Business API integration).
- Consistent UX vole all channels with channel-appropriate adaptations.

## 5. Database Requirements
- Channel-agnostic order, cart, and customer data model.
- Session-to-channel mapping table for cross-channel continuation.
- Channel-specific configuration table.

## 6. API Requirements
- Unified commerce API consumed by all channels.
- Channel-specific endpoints only where necessary (e.g., WhatsApp webhook receiver).
- Cross-channel session restoration API.

## 7. Security Requirements
- Customer identity must be consistently authenticated across channels.
- Cross-channel sessions must be securely restored only for the authenticated user.
- WhatsApp interactions must be encrypted end-to-end where the platform allows.

## 8. Permissions/RBAC
- Customers: access their unified commerce data from any channel.
- Vendors: manage products/orders from any available channel.
- Administrators: configure channels and monitor cross-channel activity.

## 9. Admin Requirements
- Enable/disable channels.
- Configure channel-specific settings.
- Monitor cross-channel commerce activity.
- View channel analytics (orders per channel, revenue per channel).

## 10. Vendor Requirements
- Vendors can manage their products and orders from available channels.
- Vendors receive notifications ccording to their configured preferences per channel.

## 11. Customer Requirements
- Customers can start a transaction on one channel and continue on another.
- Customers have a unified view of their orders, carts, and history across all channels.

## 12. Integration Requirements
- Integrate with WhatsApp Business API for WhatsApp commerce.
- Integrate with existing WMPC web, cart, order, payment, gift card, promotion, loyalty, and vendor systems.
- Channel adapter abstraction for adding future channels.

## 13. Notifications
- Cross-channel notification delivery (e.g., order confirmation via WhatsApp, email, or web).

## 14. Audit Logging
- Log channel-specific activity with channel identifier.
- Log cross-channel session transfers.
- Log channel configuration changes.

## 15. Tests
- Unit tests for unified commerce API.
- Integration tests for each channel adapter.
- Cross-channel continuation tests (start on web → continue on mobile).
- Negative tests for channel failures and authentication mismatches.

## 16. Acceptance Criteria
- Web, mobile, WhatsApp, and API channels work with the same commerce backend.
- Customer identity is unified across all channels.
- Cart and orders are accessible and consistent across channels.
- A transaction started on one channel can continue on another.
- New channels can be added without creating separate commerce logic.

## 17. Production Certification Requirements
- Integration tests pass for all channels.
- Cross-channel continuation validated.
- Security validation passes.
- Observability implemented.
- No critical defects remain.