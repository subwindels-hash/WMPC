# Step 271: WMPC Public API Platform

## 1. Purpose
Build the complete public API platform for external developers and businesses.

## 2. Functional Requirements
Support:

* API authentication.
* API keys.
* OAuth where required.
* Permission scopes.
* Rate limiting.
* API versioning.
* Usage tracking.
* API quotas.
* Error standards.
* Request logging.
* API audit logs.
* Developer application management.

The API must expose approved WMPC functionality without exposing internal/private services.

Design the API so external applications can integrate with:

* Products.
* Vendors.
* Customers.
* Orders.
* Payments.
* Gift cards.
* Promotions.
* Subscriptions.
* Loyalty.
* Commerce events.

## 3. Backend Requirements
- API gateway/service for external-facing endpoints.
- Authentication middleware supporting API keys and OAuth 2.0.
- Scope-based permission enforcement on every endpoint.
- Rate limiting middleware with configurable limits per key/scope.
- API versioning strategy (URL or header-based).
- Usage tracking and quota enforcement service.
- Standardized error response format across all endpoints.
- Request logging for audit and debugging.

## 4. Frontend Requirements
- API reference documentation (hosted or generated from spec).
- Developer dashboard for managing API keys and viewing usage.
- Interactive API explorer / playground.

## 5. Database Requirements
- API applications table (developer_id, name, redirect_uris, scopes, status).
- API keys table (application_id, key_hash, prefix, scopes, rate_limit, expires_at, status).
- API usage logs table (api_key_id, endpoint, method, status_code, ip_address, timestamp, duration).
- OAuth tokens table (application_id, user_id, scopes, token_hash, expires_at, revoked_at).

## 6. API Requirements
- Authentication endpoints (API key validation, OAuth token endpoints).
- Versioned RESTful (or GraphQL) API for each public domain.
- Standardized error responses.
- Pagination, filtering, and sorting standards.
- Webhook subscription management API (for Step 273).

## 7. Security Requirements
- API keys must be hashed at rest.
- OAuth tokens must be securely generated, stored, and validated.
- Rate limiting must prevent abuse.
- Scopes must narrowly grant only required permissions.
- Internal/private services must not be exposed through the public API.
- Request logging must not log sensitive data (passwords, tokens, payment details).

## 8. Permissions/RBAC
- Developers: manage their own applications and keys.
- Administrators: manage all applications, keys, rate limits, and quotas.
- End users: authorize OAuth applications to act on their behalf within granted scopes.

## 9. Admin Requirements
- View all registered applications and their status.
- Manage rate limits and quotas per application.
- Revoke or suspend API keys and applications.
- View API usage analytics (top endpoints, usage trends, error rates).

## 10. Vendor Requirements
- Vendors can use the public API to integrate their external systems with their WMPC vendor account.
- Vendors manage their own API credentials.

## 11. Customer Requirements
- Customers can authorize third-party applications via OAuth to access their data within granted scopes.

## 12. Integration Requirements
- Integrate with existing WMPC authentication, customer, vendor, product, order, payment, gift card, promotion, subscription, and loyalty systems.
- Integrate with the Developer Portal (Step 272) for application management.

## 13. Notifications
- Notify developers of key expirations, rate limit warnings, and suspicious activity.

## 14. Audit Logging
- Log all API requests (method, endpoint, api_key_id, ip, status, duration).
- Log all OAuth authorization grants and revocations.
- Log API key creation, rotation, and revocation.

## 15. Tests
- Unit tests for authentication and authorization middleware.
- Integration tests for every public endpoint.
- Rate limiting tests.
- Scope enforcement tests.
- Negative tests for invalid keys, expired tokens, unauthorized access.

## 16. Acceptance Criteria
- API authentication, API keys, and OAuth work.
- Permission scopes are enforced on every endpoint.
- Rate limiting and quotas work.
- API versioning works.
- Usage tracking and request logging work.
- Public API exposes approved functionality without exposing internal/private services.

## 17. Production Certification Requirements
- Integration tests pass.
- Security validation passes (no internal service exposure).
- Rate limiting tested and validated.
- Observability implemented.
- No critical defects remain.