# Step 198: Subscription & Recurring Commerce

## 1. Purpose
Build recurring commerce functionality.

## 2. Functional Requirements
Support:

* Subscription products.
* Memberships.
* Recurring billing.
* Subscription plans.
* Trial periods.
* Renewals.
* Upgrades.
* Downgrades.
* Cancellation.
* Pause/resume.
* Failed-payment recovery.
* Subscription invoices.
* Subscription history.

Integrate with the existing payment architecture and support the configured payment providers.

The system must correctly handle:

* Failed payments.
* Duplicate webhook events.
* Payment retries.
* Cancellations.
* Expired payment methods.
* Refunds.
* Proration where applicable.

## 3. Backend Requirements
- Subscription plan management service (create, update, archive plans).
- Subscription lifecycle service (create, activate, renew, cancel, pause, resume).
- Billing scheduler for recurring invoice generation.
- Failed-payment recovery with configurable retry schedule and dunning emails.
- Webhook handler for payment provider events (payment success, failure, refund).
- Proration calculator for upgrades, downgrades, and mid-cycle changes.

## 4. Frontend Requirements
- Customer subscription management dashboard (view plans, manage active subscriptions, view invoices).
- Checkout integration for subscription product selection.
- Admin subscription management interface.
- Vendor subscription product management.

## 5. Database Requirements
- Subscription plans table (name, description, price, interval, trial_days, status).
- Subscriptions table (customer_id, plan_id, status, current_period_start, current_period_end, trial_end).
- Subscription invoices table (subscription_id, amount, status, due_date, paid_date, period_start, period_end).
- Failed payment attempts table (subscription_id, attempt_number, error, next_attempt_at).
- Subscription history table (subscription_id, event_type, old_status, new_status, data).

## 6. API Requirements
- Subscription plan CRUD API.
- Subscribe API (create subscription, select plan, payment method).
- Manage subscription API (cancel, pause, resume, upgrade, downgrade).
- Subscription invoice list API.
- Payment method management API for subscriptions.

## 7. Security Requirements
- Prevent unauthorized subscription creation or modification.
- Handle failed payments securely without exposing card details.
- Duplicate webhook events must not create duplicate charges.
- Proration calculations must be accurate and auditable.

## 8. Permissions/RBAC
- Customers: subscribe to plans, manage their own subscriptions.
- Vendors: create subscription products within their catalog.
- Administrators: manage all subscriptions, configure plans, handle exceptions.

## 9. Admin Requirements
- Create, edit, and archive subscription plans.
- View all subscriptions and their statuses.
- Manually trigger renewals, cancellations, or refunds.
- Configure failed-payment recovery rules.
- View subscription revenue analytics.

## 10. Vendor Requirements
- Vendors can create subscription products and set pricing.
- Vendors can view subscription metrics for their products.

## 11. Customer Requirements
- Customers can view available subscription plans and subscribe.
- Customers can manage their subscriptions (cancel, pause, resume, upgrade, downgrade).
- Customers can view subscription invoices and payment history.

## 12. Integration Requirements
- Integrate with existing payment architecture and configured payment providers.
- Integrate with existing order and invoice systems.
- Integrate with existing customer and product systems.

## 13. Notifications
- Notify customers of upcoming renewals, successful payments, failed payments, and subscription changes.
- Notify vendors of subscription activity for their products.

## 14. Audit Logging
- Log all subscription lifecycle events (create, activate, cancel, pause, resume, upgrade, downgrade).
- Log all billing events (invoice generation, payment attempts, successes, failures, refunds).
- Webhook event processing log.

## 15. Tests
- Unit tests for proration calculations, billing scheduler, payment recovery.
- Integration tests with payment providers and order system.
- Negative tests for failed payments, expired cards, duplicate webhooks.
- Webhook idempotency tests.

## 16. Acceptance Criteria
- Subscription products, memberships, and recurring billing work.
- Trial periods, renewals, upgrades, downgrades, cancellation, and pause/resume work.
- Failed-payment recovery works.
- System correctly handles failed payments, duplicate webhook events, payment retries, cancellations, expired payment methods, refunds, and proration.
- Integration with existing payment architecture works.

## 17. Production Certification Requirements
- Integration tests pass.
- Payment provider integration validated.
- Webhook idempotency validated.
- Security validation passes.
- No critical defects remain.