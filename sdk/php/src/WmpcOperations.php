<?php

// GENERATED FILE — DO NOT EDIT BY HAND.
// Regenerate with:   npm --prefix backend run sdk:generate
// Verify in CI with: npm --prefix backend run sdk:check
// 
// Derived from backend/docs/windels-platform.openapi.yaml (itself derived
// from the Express router tree). One method per REST operation, named from
// its operationId. Operations whose OpenAPI shapes are untyped
// (x-schema-derived: false) accept/return untyped values.

namespace Windels\Wmpc;

final class WmpcOperations
{
    public function __construct(private WmpcClient $client) {}

    /** GET /api/v1/ab-tests · operationId: abTest_get_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public function abTest_get_(): mixed
    {
        return $this->client->request('GET', '/api/v1/ab-tests');
    }

    /** POST /api/v1/ab-tests · operationId: abTest_post_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public function abTest_post_(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/ab-tests', body: $body);
    }

    /** GET /api/v1/ab-tests/{id} · operationId: abTest_get_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public function abTest_get_id(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/ab-tests/{id}', ['id' => $id]);
    }

    /** PATCH /api/v1/ab-tests/{id} · operationId: abTest_patch_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public function abTest_patch_id(string $id, array $body): mixed
    {
        return $this->client->request('PATCH', '/api/v1/ab-tests/{id}', ['id' => $id], body: $body);
    }

    /** DELETE /api/v1/ab-tests/{id} · operationId: abTest_delete_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public function abTest_delete_id(string $id): mixed
    {
        return $this->client->request('DELETE', '/api/v1/ab-tests/{id}', ['id' => $id]);
    }

    /** GET /api/v1/accessibility-compliance · operationId: accessibilityCompliance_get_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public function accessibilityCompliance_get_(): mixed
    {
        return $this->client->request('GET', '/api/v1/accessibility-compliance');
    }

    /** POST /api/v1/accessibility-compliance · operationId: accessibilityCompliance_post_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public function accessibilityCompliance_post_(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/accessibility-compliance', body: $body);
    }

    /** GET /api/v1/accessibility-compliance/{id} · operationId: accessibilityCompliance_get_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public function accessibilityCompliance_get_id(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/accessibility-compliance/{id}', ['id' => $id]);
    }

    /** PATCH /api/v1/accessibility-compliance/{id} · operationId: accessibilityCompliance_patch_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public function accessibilityCompliance_patch_id(string $id, array $body): mixed
    {
        return $this->client->request('PATCH', '/api/v1/accessibility-compliance/{id}', ['id' => $id], body: $body);
    }

    /** DELETE /api/v1/accessibility-compliance/{id} · operationId: accessibilityCompliance_delete_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public function accessibilityCompliance_delete_id(string $id): mixed
    {
        return $this->client->request('DELETE', '/api/v1/accessibility-compliance/{id}', ['id' => $id]);
    }

    /** GET /api/v1/accessibility/audits · operationId: accessibilityFramework_listAudits · requires bearer JWT (tenant scoping server-side via RLS) */
    public function accessibilityFramework_listAudits(): mixed
    {
        return $this->client->request('GET', '/api/v1/accessibility/audits');
    }

    /** POST /api/v1/accessibility/audits · operationId: accessibilityFramework_createAudit · requires bearer JWT (tenant scoping server-side via RLS) */
    public function accessibilityFramework_createAudit(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/accessibility/audits', body: $body);
    }

    /** GET /api/v1/account-security/me · operationId: accountSecurity_myIdentity · requires bearer JWT (tenant scoping server-side via RLS) */
    public function accountSecurity_myIdentity(): mixed
    {
        return $this->client->request('GET', '/api/v1/account-security/me');
    }

    /** GET /api/v1/account-security/payout-destinations · operationId: accountSecurity_myDestinationChanges · requires bearer JWT (tenant scoping server-side via RLS) */
    public function accountSecurity_myDestinationChanges(): mixed
    {
        return $this->client->request('GET', '/api/v1/account-security/payout-destinations');
    }

    /** GET /api/v1/account-security/payout-destinations/{changeUid} · operationId: accountSecurity_myDestinationChange · requires bearer JWT (tenant scoping server-side via RLS) */
    public function accountSecurity_myDestinationChange(string $changeUid): mixed
    {
        return $this->client->request('GET', '/api/v1/account-security/payout-destinations/{changeUid}', ['changeUid' => $changeUid]);
    }

    /** POST /api/v1/account-security/payout-destinations/{changeUid}/verify-identity · operationId: accountSecurity_verifyDestinationIdentity · requires bearer JWT (tenant scoping server-side via RLS) */
    public function accountSecurity_verifyDestinationIdentity(string $changeUid, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/account-security/payout-destinations/{changeUid}/verify-identity', ['changeUid' => $changeUid], body: $body);
    }

    /** POST /api/v1/account-security/payout-destinations/{changeUid}/verify-ownership · operationId: accountSecurity_verifyDestinationOwnership · requires bearer JWT (tenant scoping server-side via RLS) */
    public function accountSecurity_verifyDestinationOwnership(string $changeUid, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/account-security/payout-destinations/{changeUid}/verify-ownership', ['changeUid' => $changeUid], body: $body);
    }

    /** GET /api/v1/account-security/pin · operationId: accountSecurity_myPinStatus · requires bearer JWT (tenant scoping server-side via RLS) */
    public function accountSecurity_myPinStatus(): mixed
    {
        return $this->client->request('GET', '/api/v1/account-security/pin');
    }

    /** POST /api/v1/account-security/pin/reveal · operationId: accountSecurity_revealMyPin · requires bearer JWT (tenant scoping server-side via RLS) */
    public function accountSecurity_revealMyPin(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/account-security/pin/reveal', body: $body);
    }

    /** POST /api/v1/account-security/pin/verify · operationId: accountSecurity_verifyMyPin · requires bearer JWT (tenant scoping server-side via RLS) */
    public function accountSecurity_verifyMyPin(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/account-security/pin/verify', body: $body);
    }

    /** GET /api/v1/account-security/previous-payout-account · operationId: accountSecurity_myPreviousPayoutAccount · requires bearer JWT (tenant scoping server-side via RLS) */
    public function accountSecurity_myPreviousPayoutAccount(): mixed
    {
        return $this->client->request('GET', '/api/v1/account-security/previous-payout-account');
    }

    /** POST /api/v1/account-security/previous-payout-account/verify · operationId: accountSecurity_verifyMyPreviousPayoutAccount · requires bearer JWT (tenant scoping server-side via RLS) */
    public function accountSecurity_verifyMyPreviousPayoutAccount(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/account-security/previous-payout-account/verify', body: $body);
    }

    /** GET /api/v1/account-security/status · operationId: accountSecurity_mySecurityStatus · requires bearer JWT (tenant scoping server-side via RLS) */
    public function accountSecurity_mySecurityStatus(): mixed
    {
        return $this->client->request('GET', '/api/v1/account-security/status');
    }

    /** POST /api/v1/account-security/step-up · operationId: accountSecurity_issueStepUp · requires bearer JWT (tenant scoping server-side via RLS) */
    public function accountSecurity_issueStepUp(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/account-security/step-up', body: $body);
    }

    /** POST /api/v1/account-security/username · operationId: accountSecurity_changeMyUsername · requires bearer JWT (tenant scoping server-side via RLS) */
    public function accountSecurity_changeMyUsername(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/account-security/username', body: $body);
    }

    /** GET /api/v1/admin-products · operationId: adminProduct_list · requires bearer JWT (tenant scoping server-side via RLS) */
    public function adminProduct_list(): mixed
    {
        return $this->client->request('GET', '/api/v1/admin-products');
    }

    /** GET /api/v1/admin-products/{id} · operationId: adminProduct_detail · requires bearer JWT (tenant scoping server-side via RLS) */
    public function adminProduct_detail(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/admin-products/{id}', ['id' => $id]);
    }

    /** PUT /api/v1/admin-products/{id} · operationId: adminProduct_saveProduct · requires bearer JWT (tenant scoping server-side via RLS) */
    public function adminProduct_saveProduct(string $id, array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/admin-products/{id}', ['id' => $id], body: $body);
    }

    /** POST /api/v1/admin-products/{id}/moderate · operationId: adminProduct_moderate · requires bearer JWT (tenant scoping server-side via RLS) */
    public function adminProduct_moderate(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/admin-products/{id}/moderate', ['id' => $id], body: $body);
    }

    /** POST /api/v1/admin-products/{id}/replace-demo-vendor · operationId: adminProduct_replaceDemoVendor · requires bearer JWT (tenant scoping server-side via RLS) */
    public function adminProduct_replaceDemoVendor(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/admin-products/{id}/replace-demo-vendor', ['id' => $id], body: $body);
    }

    /** GET /api/v1/admin-products/categories/{categoryId}/attributes · operationId: adminProduct_listAttributes · requires bearer JWT (tenant scoping server-side via RLS) */
    public function adminProduct_listAttributes(string $categoryId): mixed
    {
        return $this->client->request('GET', '/api/v1/admin-products/categories/{categoryId}/attributes', ['categoryId' => $categoryId]);
    }

    /** POST /api/v1/admin-products/categories/attributes · operationId: adminProduct_upsertAttribute · requires bearer JWT (tenant scoping server-side via RLS) */
    public function adminProduct_upsertAttribute(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/admin-products/categories/attributes', body: $body);
    }

    /** DELETE /api/v1/admin-products/categories/attributes/{id} · operationId: adminProduct_deleteAttribute · requires bearer JWT (tenant scoping server-side via RLS) */
    public function adminProduct_deleteAttribute(string $id): mixed
    {
        return $this->client->request('DELETE', '/api/v1/admin-products/categories/attributes/{id}', ['id' => $id]);
    }

    /** GET /api/v1/admin-products/limits · operationId: adminProduct_getLimits · requires bearer JWT (tenant scoping server-side via RLS) */
    public function adminProduct_getLimits(): mixed
    {
        return $this->client->request('GET', '/api/v1/admin-products/limits');
    }

    /** PUT /api/v1/admin-products/limits · operationId: adminProduct_updateLimits · requires bearer JWT (tenant scoping server-side via RLS) */
    public function adminProduct_updateLimits(array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/admin-products/limits', body: $body);
    }

    /** GET /api/v1/admin-products/promotions · operationId: adminProduct_listPromotions · requires bearer JWT (tenant scoping server-side via RLS) */
    public function adminProduct_listPromotions(): mixed
    {
        return $this->client->request('GET', '/api/v1/admin-products/promotions');
    }

    /** POST /api/v1/admin-products/promotions/{requestId}/decide · operationId: adminProduct_decidePromotion · requires bearer JWT (tenant scoping server-side via RLS) */
    public function adminProduct_decidePromotion(string $requestId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/admin-products/promotions/{requestId}/decide', ['requestId' => $requestId], body: $body);
    }

    /** GET /api/v1/admin-products/stats · operationId: adminProduct_stats · requires bearer JWT (tenant scoping server-side via RLS) */
    public function adminProduct_stats(): mixed
    {
        return $this->client->request('GET', '/api/v1/admin-products/stats');
    }

    /** GET /api/v1/admin-products/vendors/{vendorId}/history · operationId: adminProduct_vendorHistory · requires bearer JWT (tenant scoping server-side via RLS) */
    public function adminProduct_vendorHistory(string $vendorId): mixed
    {
        return $this->client->request('GET', '/api/v1/admin-products/vendors/{vendorId}/history', ['vendorId' => $vendorId]);
    }

    /** GET /api/v1/admin/accounts · operationId: admin_listAdmins · requires bearer JWT (tenant scoping server-side via RLS) */
    public function admin_listAdmins(): mixed
    {
        return $this->client->request('GET', '/api/v1/admin/accounts');
    }

    /** POST /api/v1/admin/accounts · operationId: admin_createAdmin · requires bearer JWT (tenant scoping server-side via RLS) */
    public function admin_createAdmin(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/admin/accounts', body: $body);
    }

    /** GET /api/v1/admin/api-usage · operationId: admin_getApiUsage · requires bearer JWT (tenant scoping server-side via RLS) */
    public function admin_getApiUsage(): mixed
    {
        return $this->client->request('GET', '/api/v1/admin/api-usage');
    }

    /** GET /api/v1/admin/auctions · operationId: auctionAdmin_adminListAuctions · requires bearer JWT (tenant scoping server-side via RLS) */
    public function auctionAdmin_adminListAuctions(): mixed
    {
        return $this->client->request('GET', '/api/v1/admin/auctions');
    }

    /** POST /api/v1/admin/auctions/{id}/cancel · operationId: auctionAdmin_adminCancelAuction · requires bearer JWT (tenant scoping server-side via RLS) */
    public function auctionAdmin_adminCancelAuction(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/admin/auctions/{id}/cancel', ['id' => $id], body: $body);
    }

    /** POST /api/v1/admin/auctions/{id}/dispute · operationId: auctionAdmin_adminFlagDispute · requires bearer JWT (tenant scoping server-side via RLS) */
    public function auctionAdmin_adminFlagDispute(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/admin/auctions/{id}/dispute', ['id' => $id], body: $body);
    }

    /** POST /api/v1/admin/auctions/{id}/resolve · operationId: auctionAdmin_adminResolveDispute · requires bearer JWT (tenant scoping server-side via RLS) */
    public function auctionAdmin_adminResolveDispute(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/admin/auctions/{id}/resolve', ['id' => $id], body: $body);
    }

    /** GET /api/v1/admin/auctions/config · operationId: auctionAdmin_adminGetConfig · requires bearer JWT (tenant scoping server-side via RLS) */
    public function auctionAdmin_adminGetConfig(): mixed
    {
        return $this->client->request('GET', '/api/v1/admin/auctions/config');
    }

    /** PATCH /api/v1/admin/auctions/config · operationId: auctionAdmin_adminUpdateConfig · requires bearer JWT (tenant scoping server-side via RLS) */
    public function auctionAdmin_adminUpdateConfig(array $body): mixed
    {
        return $this->client->request('PATCH', '/api/v1/admin/auctions/config', body: $body);
    }

    /** POST /api/v1/admin/auctions/lifecycle/run · operationId: auctionAdmin_adminRunLifecycle · requires bearer JWT (tenant scoping server-side via RLS) */
    public function auctionAdmin_adminRunLifecycle(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/admin/auctions/lifecycle/run', body: $body);
    }

    /** GET /api/v1/admin/audit-log · operationId: admin_getAuditLog · requires bearer JWT (tenant scoping server-side via RLS) */
    public function admin_getAuditLog(): mixed
    {
        return $this->client->request('GET', '/api/v1/admin/audit-log');
    }

    /** GET /api/v1/admin/audit-log/export.csv · operationId: admin_exportAuditLogCsv · requires bearer JWT (tenant scoping server-side via RLS) */
    public function admin_exportAuditLogCsv(): mixed
    {
        return $this->client->request('GET', '/api/v1/admin/audit-log/export.csv');
    }

    /** GET /api/v1/admin/auto-delete · operationId: admin_getAutoDeleteSetting · requires bearer JWT (tenant scoping server-side via RLS) */
    public function admin_getAutoDeleteSetting(): mixed
    {
        return $this->client->request('GET', '/api/v1/admin/auto-delete');
    }

    /** PUT /api/v1/admin/auto-delete · operationId: admin_setAutoDeleteSetting · requires bearer JWT (tenant scoping server-side via RLS) */
    public function admin_setAutoDeleteSetting(array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/admin/auto-delete', body: $body);
    }

    /** GET /api/v1/admin/automotive/config · operationId: automotiveAdmin_get_config · requires bearer JWT (tenant scoping server-side via RLS) */
    public function automotiveAdmin_get_config(): mixed
    {
        return $this->client->request('GET', '/api/v1/admin/automotive/config');
    }

    /** PATCH /api/v1/admin/automotive/config · operationId: automotiveAdmin_patch_config · requires bearer JWT (tenant scoping server-side via RLS) */
    public function automotiveAdmin_patch_config(array $body): mixed
    {
        return $this->client->request('PATCH', '/api/v1/admin/automotive/config', body: $body);
    }

    /** POST /api/v1/admin/automotive/documents/{id}/review · operationId: automotiveAdmin_post_documents_id_review · requires bearer JWT (tenant scoping server-side via RLS) */
    public function automotiveAdmin_post_documents_id_review(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/admin/automotive/documents/{id}/review', ['id' => $id], body: $body);
    }

    /** GET /api/v1/admin/automotive/orders · operationId: automotiveAdmin_get_orders · requires bearer JWT (tenant scoping server-side via RLS) */
    public function automotiveAdmin_get_orders(): mixed
    {
        return $this->client->request('GET', '/api/v1/admin/automotive/orders');
    }

    /** POST /api/v1/admin/automotive/orders/{id}/resolve · operationId: automotiveAdmin_post_orders_id_resolve · requires bearer JWT (tenant scoping server-side via RLS) */
    public function automotiveAdmin_post_orders_id_resolve(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/admin/automotive/orders/{id}/resolve', ['id' => $id], body: $body);
    }

    /** GET /api/v1/admin/automotive/overview · operationId: automotiveAdmin_get_overview · requires bearer JWT (tenant scoping server-side via RLS) */
    public function automotiveAdmin_get_overview(): mixed
    {
        return $this->client->request('GET', '/api/v1/admin/automotive/overview');
    }

    /** POST /api/v1/admin/automotive/reports/{id}/resolve · operationId: automotiveAdmin_post_reports_id_resolve · requires bearer JWT (tenant scoping server-side via RLS) */
    public function automotiveAdmin_post_reports_id_resolve(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/admin/automotive/reports/{id}/resolve', ['id' => $id], body: $body);
    }

    /** POST /api/v1/admin/automotive/reviews/{id}/moderate · operationId: automotiveAdmin_post_reviews_id_moderate · requires bearer JWT (tenant scoping server-side via RLS) */
    public function automotiveAdmin_post_reviews_id_moderate(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/admin/automotive/reviews/{id}/moderate', ['id' => $id], body: $body);
    }

    /** POST /api/v1/admin/automotive/sellers/{id}/review · operationId: automotiveAdmin_post_sellers_id_review · requires bearer JWT (tenant scoping server-side via RLS) */
    public function automotiveAdmin_post_sellers_id_review(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/admin/automotive/sellers/{id}/review', ['id' => $id], body: $body);
    }

    /** POST /api/v1/admin/automotive/vehicles/{id}/moderate · operationId: automotiveAdmin_post_vehicles_id_moderate · requires bearer JWT (tenant scoping server-side via RLS) */
    public function automotiveAdmin_post_vehicles_id_moderate(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/admin/automotive/vehicles/{id}/moderate', ['id' => $id], body: $body);
    }

    /** GET /api/v1/admin/delivery/audit · operationId: adminDelivery_auditTrail · requires bearer JWT (tenant scoping server-side via RLS) */
    public function adminDelivery_auditTrail(): mixed
    {
        return $this->client->request('GET', '/api/v1/admin/delivery/audit');
    }

    /** GET /api/v1/admin/delivery/billing · operationId: adminDelivery_listBilling · requires bearer JWT (tenant scoping server-side via RLS) */
    public function adminDelivery_listBilling(): mixed
    {
        return $this->client->request('GET', '/api/v1/admin/delivery/billing');
    }

    /** POST /api/v1/admin/delivery/billing/{billingId}/reconcile · operationId: adminDelivery_reconcileBilling · requires bearer JWT (tenant scoping server-side via RLS) */
    public function adminDelivery_reconcileBilling(string $billingId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/admin/delivery/billing/{billingId}/reconcile', ['billingId' => $billingId], body: $body);
    }

    /** POST /api/v1/admin/delivery/billing/invoices · operationId: adminDelivery_recordInvoice · requires bearer JWT (tenant scoping server-side via RLS) */
    public function adminDelivery_recordInvoice(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/admin/delivery/billing/invoices', body: $body);
    }

    /** GET /api/v1/admin/delivery/dashboard · operationId: adminDelivery_dashboard · requires bearer JWT (tenant scoping server-side via RLS) */
    public function adminDelivery_dashboard(): mixed
    {
        return $this->client->request('GET', '/api/v1/admin/delivery/dashboard');
    }

    /** GET /api/v1/admin/delivery/exceptions · operationId: adminDelivery_listShipments_2 · requires bearer JWT (tenant scoping server-side via RLS) */
    public function adminDelivery_listShipments_2(): mixed
    {
        return $this->client->request('GET', '/api/v1/admin/delivery/exceptions');
    }

    /** POST /api/v1/admin/delivery/exceptions/{exceptionId}/resolve · operationId: adminDelivery_resolveException · requires bearer JWT (tenant scoping server-side via RLS) */
    public function adminDelivery_resolveException(string $exceptionId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/admin/delivery/exceptions/{exceptionId}/resolve', ['exceptionId' => $exceptionId], body: $body);
    }

    /** GET /api/v1/admin/delivery/pickup-locations · operationId: adminDelivery_listPickupLocations · requires bearer JWT (tenant scoping server-side via RLS) */
    public function adminDelivery_listPickupLocations(): mixed
    {
        return $this->client->request('GET', '/api/v1/admin/delivery/pickup-locations');
    }

    /** POST /api/v1/admin/delivery/pickup-locations · operationId: adminDelivery_createPickupLocation · requires bearer JWT (tenant scoping server-side via RLS) */
    public function adminDelivery_createPickupLocation(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/admin/delivery/pickup-locations', body: $body);
    }

    /** POST /api/v1/admin/delivery/pickup-locations/{locationId}/suspend · operationId: adminDelivery_suspendPickupLocation · requires bearer JWT (tenant scoping server-side via RLS) */
    public function adminDelivery_suspendPickupLocation(string $locationId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/admin/delivery/pickup-locations/{locationId}/suspend', ['locationId' => $locationId], body: $body);
    }

    /** POST /api/v1/admin/delivery/pickup-locations/{locationId}/verify · operationId: adminDelivery_verifyPickupLocation · requires bearer JWT (tenant scoping server-side via RLS) */
    public function adminDelivery_verifyPickupLocation(string $locationId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/admin/delivery/pickup-locations/{locationId}/verify', ['locationId' => $locationId], body: $body);
    }

    /** GET /api/v1/admin/delivery/policy · operationId: adminDelivery_getPolicy · requires bearer JWT (tenant scoping server-side via RLS) */
    public function adminDelivery_getPolicy(): mixed
    {
        return $this->client->request('GET', '/api/v1/admin/delivery/policy');
    }

    /** PATCH /api/v1/admin/delivery/policy · operationId: adminDelivery_updatePolicy · requires bearer JWT (tenant scoping server-side via RLS) */
    public function adminDelivery_updatePolicy(array $body): mixed
    {
        return $this->client->request('PATCH', '/api/v1/admin/delivery/policy', body: $body);
    }

    /** GET /api/v1/admin/delivery/pricing-rules · operationId: adminDelivery_listRules · requires bearer JWT (tenant scoping server-side via RLS) */
    public function adminDelivery_listRules(): mixed
    {
        return $this->client->request('GET', '/api/v1/admin/delivery/pricing-rules');
    }

    /** POST /api/v1/admin/delivery/pricing-rules · operationId: adminDelivery_upsertRule · requires bearer JWT (tenant scoping server-side via RLS) */
    public function adminDelivery_upsertRule(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/admin/delivery/pricing-rules', body: $body);
    }

    /** GET /api/v1/admin/delivery/providers · operationId: adminDelivery_listProviders · requires bearer JWT (tenant scoping server-side via RLS) */
    public function adminDelivery_listProviders(): mixed
    {
        return $this->client->request('GET', '/api/v1/admin/delivery/providers');
    }

    /** POST /api/v1/admin/delivery/providers · operationId: adminDelivery_createProvider · requires bearer JWT (tenant scoping server-side via RLS) */
    public function adminDelivery_createProvider(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/admin/delivery/providers', body: $body);
    }

    /** PATCH /api/v1/admin/delivery/providers/{providerId} · operationId: adminDelivery_updateProvider · requires bearer JWT (tenant scoping server-side via RLS) */
    public function adminDelivery_updateProvider(string $providerId, array $body): mixed
    {
        return $this->client->request('PATCH', '/api/v1/admin/delivery/providers/{providerId}', ['providerId' => $providerId], body: $body);
    }

    /** GET /api/v1/admin/delivery/providers/{providerId}/readiness · operationId: adminDelivery_providerReadiness · requires bearer JWT (tenant scoping server-side via RLS) */
    public function adminDelivery_providerReadiness(string $providerId): mixed
    {
        return $this->client->request('GET', '/api/v1/admin/delivery/providers/{providerId}/readiness', ['providerId' => $providerId]);
    }

    /** GET /api/v1/admin/delivery/returns · operationId: adminDelivery_listReturns · requires bearer JWT (tenant scoping server-side via RLS) */
    public function adminDelivery_listReturns(): mixed
    {
        return $this->client->request('GET', '/api/v1/admin/delivery/returns');
    }

    /** GET /api/v1/admin/delivery/shipments · operationId: adminDelivery_listShipments · requires bearer JWT (tenant scoping server-side via RLS) */
    public function adminDelivery_listShipments(): mixed
    {
        return $this->client->request('GET', '/api/v1/admin/delivery/shipments');
    }

    /** POST /api/v1/admin/delivery/shipments/{shipmentId}/cancel · operationId: adminDelivery_cancelShipment · requires bearer JWT (tenant scoping server-side via RLS) */
    public function adminDelivery_cancelShipment(string $shipmentId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/admin/delivery/shipments/{shipmentId}/cancel', ['shipmentId' => $shipmentId], body: $body);
    }

    /** POST /api/v1/admin/delivery/shipments/{shipmentId}/ready-for-pickup · operationId: adminDelivery_markReadyForPickup · requires bearer JWT (tenant scoping server-side via RLS) */
    public function adminDelivery_markReadyForPickup(string $shipmentId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/admin/delivery/shipments/{shipmentId}/ready-for-pickup', ['shipmentId' => $shipmentId], body: $body);
    }

    /** POST /api/v1/admin/delivery/shipments/{shipmentId}/sync · operationId: adminDelivery_syncShipment · requires bearer JWT (tenant scoping server-side via RLS) */
    public function adminDelivery_syncShipment(string $shipmentId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/admin/delivery/shipments/{shipmentId}/sync', ['shipmentId' => $shipmentId], body: $body);
    }

    /** POST /api/v1/admin/delivery/sweeps/deadlines · operationId: adminDelivery_sweepDeadlines · requires bearer JWT (tenant scoping server-side via RLS) */
    public function adminDelivery_sweepDeadlines(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/admin/delivery/sweeps/deadlines', body: $body);
    }

    /** POST /api/v1/admin/delivery/sweeps/uncollected · operationId: adminDelivery_sweepUncollected · requires bearer JWT (tenant scoping server-side via RLS) */
    public function adminDelivery_sweepUncollected(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/admin/delivery/sweeps/uncollected', body: $body);
    }

    /** GET /api/v1/admin/delivery/webhooks/health · operationId: adminDelivery_webhookHealth · requires bearer JWT (tenant scoping server-side via RLS) */
    public function adminDelivery_webhookHealth(): mixed
    {
        return $this->client->request('GET', '/api/v1/admin/delivery/webhooks/health');
    }

    /** GET /api/v1/admin/delivery/zones · operationId: adminDelivery_listZones · requires bearer JWT (tenant scoping server-side via RLS) */
    public function adminDelivery_listZones(): mixed
    {
        return $this->client->request('GET', '/api/v1/admin/delivery/zones');
    }

    /** POST /api/v1/admin/delivery/zones · operationId: adminDelivery_upsertZone · requires bearer JWT (tenant scoping server-side via RLS) */
    public function adminDelivery_upsertZone(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/admin/delivery/zones', body: $body);
    }

    /** GET /api/v1/admin/email-templates · operationId: admin_getEmailTemplates · requires bearer JWT (tenant scoping server-side via RLS) */
    public function admin_getEmailTemplates(): mixed
    {
        return $this->client->request('GET', '/api/v1/admin/email-templates');
    }

    /** PUT /api/v1/admin/email-templates/{name} · operationId: admin_upsertEmailTemplate · requires bearer JWT (tenant scoping server-side via RLS) */
    public function admin_upsertEmailTemplate(string $name, array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/admin/email-templates/{name}', ['name' => $name], body: $body);
    }

    /** GET /api/v1/admin/features · operationId: platformFeatureControl_listFeatures · requires bearer JWT (tenant scoping server-side via RLS) */
    public function platformFeatureControl_listFeatures(): mixed
    {
        return $this->client->request('GET', '/api/v1/admin/features');
    }

    /** GET /api/v1/admin/features/{key} · operationId: platformFeatureControl_getFeature · requires bearer JWT (tenant scoping server-side via RLS) */
    public function platformFeatureControl_getFeature(string $key): mixed
    {
        return $this->client->request('GET', '/api/v1/admin/features/{key}', ['key' => $key]);
    }

    /** GET /api/v1/admin/features/{key}/audit · operationId: platformFeatureControl_featureAudit · requires bearer JWT (tenant scoping server-side via RLS) */
    public function platformFeatureControl_featureAudit(string $key): mixed
    {
        return $this->client->request('GET', '/api/v1/admin/features/{key}/audit', ['key' => $key]);
    }

    /** POST /api/v1/admin/features/{key}/beta · operationId: platformFeatureControl_betaFeature · requires bearer JWT (tenant scoping server-side via RLS) */
    public function platformFeatureControl_betaFeature(string $key, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/admin/features/{key}/beta', ['key' => $key], body: $body);
    }

    /** POST /api/v1/admin/features/{key}/disable · operationId: platformFeatureControl_disableFeature · requires bearer JWT (tenant scoping server-side via RLS) */
    public function platformFeatureControl_disableFeature(string $key, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/admin/features/{key}/disable', ['key' => $key], body: $body);
    }

    /** POST /api/v1/admin/features/{key}/enable · operationId: platformFeatureControl_enableFeature · requires bearer JWT (tenant scoping server-side via RLS) */
    public function platformFeatureControl_enableFeature(string $key, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/admin/features/{key}/enable', ['key' => $key], body: $body);
    }

    /** POST /api/v1/admin/features/{key}/maintenance · operationId: platformFeatureControl_maintenanceFeature · requires bearer JWT (tenant scoping server-side via RLS) */
    public function platformFeatureControl_maintenanceFeature(string $key, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/admin/features/{key}/maintenance', ['key' => $key], body: $body);
    }

    /** POST /api/v1/admin/features/{key}/restore · operationId: platformFeatureControl_restoreFeature · requires bearer JWT (tenant scoping server-side via RLS) */
    public function platformFeatureControl_restoreFeature(string $key, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/admin/features/{key}/restore', ['key' => $key], body: $body);
    }

    /** POST /api/v1/admin/features/{key}/schedule · operationId: platformFeatureControl_scheduleFeature · requires bearer JWT (tenant scoping server-side via RLS) */
    public function platformFeatureControl_scheduleFeature(string $key, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/admin/features/{key}/schedule', ['key' => $key], body: $body);
    }

    /** POST /api/v1/admin/features/{key}/suspend · operationId: platformFeatureControl_suspendFeature · requires bearer JWT (tenant scoping server-side via RLS) */
    public function platformFeatureControl_suspendFeature(string $key, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/admin/features/{key}/suspend', ['key' => $key], body: $body);
    }

    /** GET /api/v1/admin/features/audit · operationId: platformFeatureControl_globalAudit · requires bearer JWT (tenant scoping server-side via RLS) */
    public function platformFeatureControl_globalAudit(): mixed
    {
        return $this->client->request('GET', '/api/v1/admin/features/audit');
    }

    /** POST /api/v1/admin/features/ops/registry/sync · operationId: platformFeatureControl_syncRegistry · requires bearer JWT (tenant scoping server-side via RLS) */
    public function platformFeatureControl_syncRegistry(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/admin/features/ops/registry/sync', body: $body);
    }

    /** POST /api/v1/admin/features/ops/scheduler/run · operationId: platformFeatureControl_runScheduler · requires bearer JWT (tenant scoping server-side via RLS) */
    public function platformFeatureControl_runScheduler(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/admin/features/ops/scheduler/run', body: $body);
    }

    /** GET /api/v1/admin/financial-overview · operationId: admin_getFinancialOverview · requires bearer JWT (tenant scoping server-side via RLS) */
    public function admin_getFinancialOverview(): mixed
    {
        return $this->client->request('GET', '/api/v1/admin/financial-overview');
    }

    /** GET /api/v1/admin/flights/adapters · operationId: adminFlight_supplierAdapterCatalogue · requires bearer JWT (tenant scoping server-side via RLS) */
    public function adminFlight_supplierAdapterCatalogue(): mixed
    {
        return $this->client->request('GET', '/api/v1/admin/flights/adapters');
    }

    /** GET /api/v1/admin/flights/bookings · operationId: adminFlight_listBookings · requires bearer JWT (tenant scoping server-side via RLS) */
    public function adminFlight_listBookings(): mixed
    {
        return $this->client->request('GET', '/api/v1/admin/flights/bookings');
    }

    /** GET /api/v1/admin/flights/bookings/{bookingRef} · operationId: adminFlight_getBooking · requires bearer JWT (tenant scoping server-side via RLS) */
    public function adminFlight_getBooking(string $bookingRef): mixed
    {
        return $this->client->request('GET', '/api/v1/admin/flights/bookings/{bookingRef}', ['bookingRef' => $bookingRef]);
    }

    /** POST /api/v1/admin/flights/bookings/{bookingRef}/retry · operationId: adminFlight_retryFulfilment · requires bearer JWT (tenant scoping server-side via RLS) */
    public function adminFlight_retryFulfilment(string $bookingRef, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/admin/flights/bookings/{bookingRef}/retry', ['bookingRef' => $bookingRef], body: $body);
    }

    /** POST /api/v1/admin/flights/bookings/{bookingRef}/tickets · operationId: adminFlight_recordTickets · requires bearer JWT (tenant scoping server-side via RLS) */
    public function adminFlight_recordTickets(string $bookingRef, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/admin/flights/bookings/{bookingRef}/tickets', ['bookingRef' => $bookingRef], body: $body);
    }

    /** GET /api/v1/admin/flights/dashboard · operationId: adminFlight_dashboard · requires bearer JWT (tenant scoping server-side via RLS) */
    public function adminFlight_dashboard(): mixed
    {
        return $this->client->request('GET', '/api/v1/admin/flights/dashboard');
    }

    /** GET /api/v1/admin/flights/markup-rules · operationId: adminFlight_listMarkupRules · requires bearer JWT (tenant scoping server-side via RLS) */
    public function adminFlight_listMarkupRules(): mixed
    {
        return $this->client->request('GET', '/api/v1/admin/flights/markup-rules');
    }

    /** POST /api/v1/admin/flights/markup-rules · operationId: adminFlight_createMarkupRule · requires bearer JWT (tenant scoping server-side via RLS) */
    public function adminFlight_createMarkupRule(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/admin/flights/markup-rules', body: $body);
    }

    /** PATCH /api/v1/admin/flights/markup-rules/{ruleId} · operationId: adminFlight_updateMarkupRule · requires bearer JWT (tenant scoping server-side via RLS) */
    public function adminFlight_updateMarkupRule(string $ruleId, array $body): mixed
    {
        return $this->client->request('PATCH', '/api/v1/admin/flights/markup-rules/{ruleId}', ['ruleId' => $ruleId], body: $body);
    }

    /** DELETE /api/v1/admin/flights/markup-rules/{ruleId} · operationId: adminFlight_deleteMarkupRule · requires bearer JWT (tenant scoping server-side via RLS) */
    public function adminFlight_deleteMarkupRule(string $ruleId): mixed
    {
        return $this->client->request('DELETE', '/api/v1/admin/flights/markup-rules/{ruleId}', ['ruleId' => $ruleId]);
    }

    /** POST /api/v1/admin/flights/payments/reconcile · operationId: adminFlight_reconcilePendingPayments · requires bearer JWT (tenant scoping server-side via RLS) */
    public function adminFlight_reconcilePendingPayments(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/admin/flights/payments/reconcile', body: $body);
    }

    /** GET /api/v1/admin/flights/reports/failures · operationId: adminFlight_failureReport · requires bearer JWT (tenant scoping server-side via RLS) */
    public function adminFlight_failureReport(): mixed
    {
        return $this->client->request('GET', '/api/v1/admin/flights/reports/failures');
    }

    /** GET /api/v1/admin/flights/reports/revenue · operationId: adminFlight_revenueReport · requires bearer JWT (tenant scoping server-side via RLS) */
    public function adminFlight_revenueReport(): mixed
    {
        return $this->client->request('GET', '/api/v1/admin/flights/reports/revenue');
    }

    /** GET /api/v1/admin/flights/requests · operationId: adminFlight_listRefundRequests · requires bearer JWT (tenant scoping server-side via RLS) */
    public function adminFlight_listRefundRequests(): mixed
    {
        return $this->client->request('GET', '/api/v1/admin/flights/requests');
    }

    /** POST /api/v1/admin/flights/requests/{requestId}/complete-refund · operationId: adminFlight_completeRefund · requires bearer JWT (tenant scoping server-side via RLS) */
    public function adminFlight_completeRefund(string $requestId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/admin/flights/requests/{requestId}/complete-refund', ['requestId' => $requestId], body: $body);
    }

    /** POST /api/v1/admin/flights/requests/{requestId}/decision · operationId: adminFlight_decideRefund · requires bearer JWT (tenant scoping server-side via RLS) */
    public function adminFlight_decideRefund(string $requestId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/admin/flights/requests/{requestId}/decision', ['requestId' => $requestId], body: $body);
    }

    /** GET /api/v1/admin/flights/suppliers · operationId: adminFlight_listSuppliers · requires bearer JWT (tenant scoping server-side via RLS) */
    public function adminFlight_listSuppliers(): mixed
    {
        return $this->client->request('GET', '/api/v1/admin/flights/suppliers');
    }

    /** PATCH /api/v1/admin/flights/suppliers/{code} · operationId: adminFlight_updateSupplier · requires bearer JWT (tenant scoping server-side via RLS) */
    public function adminFlight_updateSupplier(string $code, array $body): mixed
    {
        return $this->client->request('PATCH', '/api/v1/admin/flights/suppliers/{code}', ['code' => $code], body: $body);
    }

    /** PUT /api/v1/admin/flights/suppliers/{code}/credentials · operationId: adminFlight_saveCredentials · requires bearer JWT (tenant scoping server-side via RLS) */
    public function adminFlight_saveCredentials(string $code, array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/admin/flights/suppliers/{code}/credentials', ['code' => $code], body: $body);
    }

    /** POST /api/v1/admin/flights/suppliers/{code}/test · operationId: adminFlight_testConnection · requires bearer JWT (tenant scoping server-side via RLS) */
    public function adminFlight_testConnection(string $code, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/admin/flights/suppliers/{code}/test', ['code' => $code], body: $body);
    }

    /** POST /api/v1/admin/flights/suppliers/{code}/verify · operationId: adminFlight_probeCoverage · requires bearer JWT (tenant scoping server-side via RLS) */
    public function adminFlight_probeCoverage(string $code, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/admin/flights/suppliers/{code}/verify', ['code' => $code], body: $body);
    }

    /** GET /api/v1/admin/flights/transactions · operationId: adminFlight_listSupplierTransactions · requires bearer JWT (tenant scoping server-side via RLS) */
    public function adminFlight_listSupplierTransactions(): mixed
    {
        return $this->client->request('GET', '/api/v1/admin/flights/transactions');
    }

    /** POST /api/v1/admin/flights/transactions/{transactionId}/reconcile · operationId: adminFlight_reconcileTransaction · requires bearer JWT (tenant scoping server-side via RLS) */
    public function adminFlight_reconcileTransaction(string $transactionId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/admin/flights/transactions/{transactionId}/reconcile', ['transactionId' => $transactionId], body: $body);
    }

    /** GET /api/v1/admin/global-logistics/{country}/agents · operationId: globalLogistics_get_country_agents · requires bearer JWT (tenant scoping server-side via RLS) */
    public function globalLogistics_get_country_agents(string $country): mixed
    {
        return $this->client->request('GET', '/api/v1/admin/global-logistics/{country}/agents', ['country' => $country]);
    }

    /** POST /api/v1/admin/global-logistics/{country}/agents · operationId: globalLogistics_post_country_agents · requires bearer JWT (tenant scoping server-side via RLS) */
    public function globalLogistics_post_country_agents(string $country, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/admin/global-logistics/{country}/agents', ['country' => $country], body: $body);
    }

    /** GET /api/v1/admin/global-logistics/{country}/grants · operationId: globalLogistics_get_country_grants · requires bearer JWT (tenant scoping server-side via RLS) */
    public function globalLogistics_get_country_grants(string $country): mixed
    {
        return $this->client->request('GET', '/api/v1/admin/global-logistics/{country}/grants', ['country' => $country]);
    }

    /** PUT /api/v1/admin/global-logistics/{country}/grants · operationId: globalLogistics_put_country_grants · requires bearer JWT (tenant scoping server-side via RLS) */
    public function globalLogistics_put_country_grants(string $country, array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/admin/global-logistics/{country}/grants', ['country' => $country], body: $body);
    }

    /** GET /api/v1/admin/global-logistics/{country}/rates · operationId: globalLogistics_get_country_rates · requires bearer JWT (tenant scoping server-side via RLS) */
    public function globalLogistics_get_country_rates(string $country): mixed
    {
        return $this->client->request('GET', '/api/v1/admin/global-logistics/{country}/rates', ['country' => $country]);
    }

    /** POST /api/v1/admin/global-logistics/{country}/rates · operationId: globalLogistics_post_country_rates · requires bearer JWT (tenant scoping server-side via RLS) */
    public function globalLogistics_post_country_rates(string $country, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/admin/global-logistics/{country}/rates', ['country' => $country], body: $body);
    }

    /** POST /api/v1/admin/global-logistics/{country}/rates/{id}/deactivate · operationId: globalLogistics_post_country_rates_id_deactivate · requires bearer JWT (tenant scoping server-side via RLS) */
    public function globalLogistics_post_country_rates_id_deactivate(string $country, string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/admin/global-logistics/{country}/rates/{id}/deactivate', ['country' => $country, 'id' => $id], body: $body);
    }

    /** GET /api/v1/admin/google-ads · operationId: admin_getGoogleAdsSettings · requires bearer JWT (tenant scoping server-side via RLS) */
    public function admin_getGoogleAdsSettings(): mixed
    {
        return $this->client->request('GET', '/api/v1/admin/google-ads');
    }

    /** PUT /api/v1/admin/google-ads · operationId: admin_updateGoogleAdsSettings · requires bearer JWT (tenant scoping server-side via RLS) */
    public function admin_updateGoogleAdsSettings(array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/admin/google-ads', body: $body);
    }

    /** GET /api/v1/admin/google-ads/events · operationId: admin_googleAdsEventBreakdown · requires bearer JWT (tenant scoping server-side via RLS) */
    public function admin_googleAdsEventBreakdown(): mixed
    {
        return $this->client->request('GET', '/api/v1/admin/google-ads/events');
    }

    /** DELETE /api/v1/admin/google-ads/oauth · operationId: admin_disconnectGoogleAds · requires bearer JWT (tenant scoping server-side via RLS) */
    public function admin_disconnectGoogleAds(): mixed
    {
        return $this->client->request('DELETE', '/api/v1/admin/google-ads/oauth');
    }

    /** GET /api/v1/admin/google-ads/oauth/callback · operationId: admin_googleAdsOAuthCallback · requires bearer JWT (tenant scoping server-side via RLS) */
    public function admin_googleAdsOAuthCallback(): mixed
    {
        return $this->client->request('GET', '/api/v1/admin/google-ads/oauth/callback');
    }

    /** POST /api/v1/admin/google-ads/oauth/start · operationId: admin_startGoogleAdsOAuth · requires bearer JWT (tenant scoping server-side via RLS) */
    public function admin_startGoogleAdsOAuth(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/admin/google-ads/oauth/start', body: $body);
    }

    /** GET /api/v1/admin/google-ads/report · operationId: admin_googleAdsReport · requires bearer JWT (tenant scoping server-side via RLS) */
    public function admin_googleAdsReport(): mixed
    {
        return $this->client->request('GET', '/api/v1/admin/google-ads/report');
    }

    /** POST /api/v1/admin/google-ads/verify · operationId: admin_verifyGoogleAds · requires bearer JWT (tenant scoping server-side via RLS) */
    public function admin_verifyGoogleAds(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/admin/google-ads/verify', body: $body);
    }

    /** GET /api/v1/admin/google-analytics · operationId: admin_getGoogleAnalyticsSettings · requires bearer JWT (tenant scoping server-side via RLS) */
    public function admin_getGoogleAnalyticsSettings(): mixed
    {
        return $this->client->request('GET', '/api/v1/admin/google-analytics');
    }

    /** PUT /api/v1/admin/google-analytics · operationId: admin_updateGoogleAnalyticsSettings · requires bearer JWT (tenant scoping server-side via RLS) */
    public function admin_updateGoogleAnalyticsSettings(array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/admin/google-analytics', body: $body);
    }

    /** PUT /api/v1/admin/google-analytics/credentials · operationId: admin_saveGoogleAnalyticsCredentials · requires bearer JWT (tenant scoping server-side via RLS) */
    public function admin_saveGoogleAnalyticsCredentials(array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/admin/google-analytics/credentials', body: $body);
    }

    /** DELETE /api/v1/admin/google-analytics/credentials · operationId: admin_removeGoogleAnalyticsCredentials · requires bearer JWT (tenant scoping server-side via RLS) */
    public function admin_removeGoogleAnalyticsCredentials(): mixed
    {
        return $this->client->request('DELETE', '/api/v1/admin/google-analytics/credentials');
    }

    /** GET /api/v1/admin/google-analytics/report · operationId: admin_getGoogleAnalyticsReport · requires bearer JWT (tenant scoping server-side via RLS) */
    public function admin_getGoogleAnalyticsReport(): mixed
    {
        return $this->client->request('GET', '/api/v1/admin/google-analytics/report');
    }

    /** POST /api/v1/admin/google-analytics/test · operationId: admin_testGoogleAnalyticsConnection · requires bearer JWT (tenant scoping server-side via RLS) */
    public function admin_testGoogleAnalyticsConnection(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/admin/google-analytics/test', body: $body);
    }

    /** GET /api/v1/admin/homepage-builder · operationId: homepageBuilder_get_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public function homepageBuilder_get_(): mixed
    {
        return $this->client->request('GET', '/api/v1/admin/homepage-builder');
    }

    /** PUT /api/v1/admin/homepage-builder/admin-access · operationId: homepageBuilder_put_admin_access · requires bearer JWT (tenant scoping server-side via RLS) */
    public function homepageBuilder_put_admin_access(array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/admin/homepage-builder/admin-access', body: $body);
    }

    /** GET /api/v1/admin/homepage-builder/audit · operationId: homepageBuilder_get_audit · requires bearer JWT (tenant scoping server-side via RLS) */
    public function homepageBuilder_get_audit(): mixed
    {
        return $this->client->request('GET', '/api/v1/admin/homepage-builder/audit');
    }

    /** PUT /api/v1/admin/homepage-builder/draft · operationId: homepageBuilder_put_draft · requires bearer JWT (tenant scoping server-side via RLS) */
    public function homepageBuilder_put_draft(array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/admin/homepage-builder/draft', body: $body);
    }

    /** POST /api/v1/admin/homepage-builder/media · operationId: homepageBuilder_post_media · requires bearer JWT (tenant scoping server-side via RLS) */
    public function homepageBuilder_post_media(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/admin/homepage-builder/media', body: $body);
    }

    /** GET /api/v1/admin/homepage-builder/options · operationId: homepageBuilder_get_options · requires bearer JWT (tenant scoping server-side via RLS) */
    public function homepageBuilder_get_options(): mixed
    {
        return $this->client->request('GET', '/api/v1/admin/homepage-builder/options');
    }

    /** POST /api/v1/admin/homepage-builder/preview · operationId: homepageBuilder_post_preview · requires bearer JWT (tenant scoping server-side via RLS) */
    public function homepageBuilder_post_preview(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/admin/homepage-builder/preview', body: $body);
    }

    /** POST /api/v1/admin/homepage-builder/publish · operationId: homepageBuilder_post_publish · requires bearer JWT (tenant scoping server-side via RLS) */
    public function homepageBuilder_post_publish(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/admin/homepage-builder/publish', body: $body);
    }

    /** POST /api/v1/admin/homepage-builder/schedule · operationId: homepageBuilder_post_schedule · requires bearer JWT (tenant scoping server-side via RLS) */
    public function homepageBuilder_post_schedule(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/admin/homepage-builder/schedule', body: $body);
    }

    /** DELETE /api/v1/admin/homepage-builder/schedule · operationId: homepageBuilder_delete_schedule · requires bearer JWT (tenant scoping server-side via RLS) */
    public function homepageBuilder_delete_schedule(): mixed
    {
        return $this->client->request('DELETE', '/api/v1/admin/homepage-builder/schedule');
    }

    /** GET /api/v1/admin/homepage-builder/templates · operationId: homepageBuilder_get_templates · requires bearer JWT (tenant scoping server-side via RLS) */
    public function homepageBuilder_get_templates(): mixed
    {
        return $this->client->request('GET', '/api/v1/admin/homepage-builder/templates');
    }

    /** POST /api/v1/admin/homepage-builder/templates · operationId: homepageBuilder_post_templates · requires bearer JWT (tenant scoping server-side via RLS) */
    public function homepageBuilder_post_templates(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/admin/homepage-builder/templates', body: $body);
    }

    /** DELETE /api/v1/admin/homepage-builder/templates/{id} · operationId: homepageBuilder_delete_templates_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public function homepageBuilder_delete_templates_id(string $id): mixed
    {
        return $this->client->request('DELETE', '/api/v1/admin/homepage-builder/templates/{id}', ['id' => $id]);
    }

    /** POST /api/v1/admin/homepage-builder/unpublish · operationId: homepageBuilder_post_unpublish · requires bearer JWT (tenant scoping server-side via RLS) */
    public function homepageBuilder_post_unpublish(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/admin/homepage-builder/unpublish', body: $body);
    }

    /** GET /api/v1/admin/homepage-builder/versions · operationId: homepageBuilder_get_versions · requires bearer JWT (tenant scoping server-side via RLS) */
    public function homepageBuilder_get_versions(): mixed
    {
        return $this->client->request('GET', '/api/v1/admin/homepage-builder/versions');
    }

    /** POST /api/v1/admin/homepage-builder/versions/{id}/restore · operationId: homepageBuilder_post_versions_id_restore · requires bearer JWT (tenant scoping server-side via RLS) */
    public function homepageBuilder_post_versions_id_restore(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/admin/homepage-builder/versions/{id}/restore', ['id' => $id], body: $body);
    }

    /** GET /api/v1/admin/knowledge/history · operationId: adminKnowledge_get_history · requires bearer JWT (tenant scoping server-side via RLS) */
    public function adminKnowledge_get_history(): mixed
    {
        return $this->client->request('GET', '/api/v1/admin/knowledge/history');
    }

    /** GET /api/v1/admin/knowledge/ledger · operationId: adminKnowledge_get_ledger · requires bearer JWT (tenant scoping server-side via RLS) */
    public function adminKnowledge_get_ledger(): mixed
    {
        return $this->client->request('GET', '/api/v1/admin/knowledge/ledger');
    }

    /** GET /api/v1/admin/knowledge/ledger/{entityType}/{entityId}/history · operationId: adminKnowledge_get_ledger_entityType_entityId_history · requires bearer JWT (tenant scoping server-side via RLS) */
    public function adminKnowledge_get_ledger_entityType_entityId_history(string $entityType, string $entityId): mixed
    {
        return $this->client->request('GET', '/api/v1/admin/knowledge/ledger/{entityType}/{entityId}/history', ['entityType' => $entityType, 'entityId' => $entityId]);
    }

    /** GET /api/v1/admin/knowledge/query-insights · operationId: adminKnowledge_get_query_insights · requires bearer JWT (tenant scoping server-side via RLS) */
    public function adminKnowledge_get_query_insights(): mixed
    {
        return $this->client->request('GET', '/api/v1/admin/knowledge/query-insights');
    }

    /** POST /api/v1/admin/knowledge/query-insights/synonym · operationId: adminKnowledge_post_query_insights_synonym · requires bearer JWT (tenant scoping server-side via RLS) */
    public function adminKnowledge_post_query_insights_synonym(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/admin/knowledge/query-insights/synonym', body: $body);
    }

    /** POST /api/v1/admin/knowledge/rebuild · operationId: adminKnowledge_post_rebuild · requires bearer JWT (tenant scoping server-side via RLS) */
    public function adminKnowledge_post_rebuild(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/admin/knowledge/rebuild', body: $body);
    }

    /** GET /api/v1/admin/knowledge/records · operationId: adminKnowledge_get_records · requires bearer JWT (tenant scoping server-side via RLS) */
    public function adminKnowledge_get_records(): mixed
    {
        return $this->client->request('GET', '/api/v1/admin/knowledge/records');
    }

    /** GET /api/v1/admin/knowledge/records/{entityType}/{entityId} · operationId: adminKnowledge_get_records_entityType_entityId · requires bearer JWT (tenant scoping server-side via RLS) */
    public function adminKnowledge_get_records_entityType_entityId(string $entityType, string $entityId): mixed
    {
        return $this->client->request('GET', '/api/v1/admin/knowledge/records/{entityType}/{entityId}', ['entityType' => $entityType, 'entityId' => $entityId]);
    }

    /** POST /api/v1/admin/knowledge/retry-failed · operationId: adminKnowledge_post_retry_failed · requires bearer JWT (tenant scoping server-side via RLS) */
    public function adminKnowledge_post_retry_failed(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/admin/knowledge/retry-failed', body: $body);
    }

    /** GET /api/v1/admin/knowledge/semantic-search · operationId: adminKnowledge_get_semantic_search · requires bearer JWT (tenant scoping server-side via RLS) */
    public function adminKnowledge_get_semantic_search(): mixed
    {
        return $this->client->request('GET', '/api/v1/admin/knowledge/semantic-search');
    }

    /** GET /api/v1/admin/knowledge/status · operationId: adminKnowledge_get_status · requires bearer JWT (tenant scoping server-side via RLS) */
    public function adminKnowledge_get_status(): mixed
    {
        return $this->client->request('GET', '/api/v1/admin/knowledge/status');
    }

    /** POST /api/v1/admin/knowledge/sync/entity · operationId: adminKnowledge_post_sync_entity · requires bearer JWT (tenant scoping server-side via RLS) */
    public function adminKnowledge_post_sync_entity(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/admin/knowledge/sync/entity', body: $body);
    }

    /** POST /api/v1/admin/knowledge/sync/type · operationId: adminKnowledge_post_sync_type · requires bearer JWT (tenant scoping server-side via RLS) */
    public function adminKnowledge_post_sync_type(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/admin/knowledge/sync/type', body: $body);
    }

    /** GET /api/v1/admin/launch-readiness · operationId: admin_getLaunchReadiness · requires bearer JWT (tenant scoping server-side via RLS) */
    public function admin_getLaunchReadiness(): mixed
    {
        return $this->client->request('GET', '/api/v1/admin/launch-readiness');
    }

    /** GET /api/v1/admin/meta-pixel · operationId: admin_getMetaPixelSettings · requires bearer JWT (tenant scoping server-side via RLS) */
    public function admin_getMetaPixelSettings(): mixed
    {
        return $this->client->request('GET', '/api/v1/admin/meta-pixel');
    }

    /** PUT /api/v1/admin/meta-pixel · operationId: admin_updateMetaPixelSettings · requires bearer JWT (tenant scoping server-side via RLS) */
    public function admin_updateMetaPixelSettings(array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/admin/meta-pixel', body: $body);
    }

    /** GET /api/v1/admin/mobility/catalog · operationId: mobilityAdmin_get_catalog · requires bearer JWT (tenant scoping server-side via RLS) */
    public function mobilityAdmin_get_catalog(): mixed
    {
        return $this->client->request('GET', '/api/v1/admin/mobility/catalog');
    }

    /** POST /api/v1/admin/mobility/catalog · operationId: mobilityAdmin_post_catalog · requires bearer JWT (tenant scoping server-side via RLS) */
    public function mobilityAdmin_post_catalog(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/admin/mobility/catalog', body: $body);
    }

    /** PATCH /api/v1/admin/mobility/catalog/{id} · operationId: mobilityAdmin_patch_catalog_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public function mobilityAdmin_patch_catalog_id(string $id, array $body): mixed
    {
        return $this->client->request('PATCH', '/api/v1/admin/mobility/catalog/{id}', ['id' => $id], body: $body);
    }

    /** GET /api/v1/admin/mobility/commissions · operationId: mobilityAdmin_get_commissions · requires bearer JWT (tenant scoping server-side via RLS) */
    public function mobilityAdmin_get_commissions(): mixed
    {
        return $this->client->request('GET', '/api/v1/admin/mobility/commissions');
    }

    /** POST /api/v1/admin/mobility/commissions · operationId: mobilityAdmin_post_commissions · requires bearer JWT (tenant scoping server-side via RLS) */
    public function mobilityAdmin_post_commissions(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/admin/mobility/commissions', body: $body);
    }

    /** GET /api/v1/admin/mobility/listings · operationId: mobilityAdmin_get_listings · requires bearer JWT (tenant scoping server-side via RLS) */
    public function mobilityAdmin_get_listings(): mixed
    {
        return $this->client->request('GET', '/api/v1/admin/mobility/listings');
    }

    /** POST /api/v1/admin/mobility/listings/{id}/feature · operationId: mobilityAdmin_post_listings_id_feature · requires bearer JWT (tenant scoping server-side via RLS) */
    public function mobilityAdmin_post_listings_id_feature(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/admin/mobility/listings/{id}/feature', ['id' => $id], body: $body);
    }

    /** POST /api/v1/admin/mobility/listings/{id}/review · operationId: mobilityAdmin_post_listings_id_review · requires bearer JWT (tenant scoping server-side via RLS) */
    public function mobilityAdmin_post_listings_id_review(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/admin/mobility/listings/{id}/review', ['id' => $id], body: $body);
    }

    /** GET /api/v1/admin/moderation · operationId: admin_moderationQueueHandler · requires bearer JWT (tenant scoping server-side via RLS) */
    public function admin_moderationQueueHandler(): mixed
    {
        return $this->client->request('GET', '/api/v1/admin/moderation');
    }

    /** PUT /api/v1/admin/moderation/messages/{messageId} · operationId: admin_adminModerateMessage · requires bearer JWT (tenant scoping server-side via RLS) */
    public function admin_adminModerateMessage(string $messageId, array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/admin/moderation/messages/{messageId}', ['messageId' => $messageId], body: $body);
    }

    /** PUT /api/v1/admin/moderation/reviews/{reviewId} · operationId: admin_adminModerateReview · requires bearer JWT (tenant scoping server-side via RLS) */
    public function admin_adminModerateReview(string $reviewId, array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/admin/moderation/reviews/{reviewId}', ['reviewId' => $reviewId], body: $body);
    }

    /** GET /api/v1/admin/operations-overview · operationId: admin_getOperationsOverview · requires bearer JWT (tenant scoping server-side via RLS) */
    public function admin_getOperationsOverview(): mixed
    {
        return $this->client->request('GET', '/api/v1/admin/operations-overview');
    }

    /** GET /api/v1/admin/permissions · operationId: admin_getPermissionMatrix · requires bearer JWT (tenant scoping server-side via RLS) */
    public function admin_getPermissionMatrix(): mixed
    {
        return $this->client->request('GET', '/api/v1/admin/permissions');
    }

    /** GET /api/v1/admin/queue-status · operationId: admin_getQueueStatus · requires bearer JWT (tenant scoping server-side via RLS) */
    public function admin_getQueueStatus(): mixed
    {
        return $this->client->request('GET', '/api/v1/admin/queue-status');
    }

    /** GET /api/v1/admin/queues/{queue}/dead-letter · operationId: admin_getDeadLetterJobs · requires bearer JWT (tenant scoping server-side via RLS) */
    public function admin_getDeadLetterJobs(string $queue): mixed
    {
        return $this->client->request('GET', '/api/v1/admin/queues/{queue}/dead-letter', ['queue' => $queue]);
    }

    /** POST /api/v1/admin/queues/{queue}/dead-letter/{jobId}/replay · operationId: admin_replayDeadLetterJob · requires bearer JWT (tenant scoping server-side via RLS) */
    public function admin_replayDeadLetterJob(string $queue, string $jobId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/admin/queues/{queue}/dead-letter/{jobId}/replay', ['queue' => $queue, 'jobId' => $jobId], body: $body);
    }

    /** GET /api/v1/admin/reports/financial-summary.csv · operationId: admin_exportFinancialSummaryCsv · requires bearer JWT (tenant scoping server-side via RLS) */
    public function admin_exportFinancialSummaryCsv(): mixed
    {
        return $this->client->request('GET', '/api/v1/admin/reports/financial-summary.csv');
    }

    /** GET /api/v1/admin/reports/payouts · operationId: admin_getPayoutSummary · requires bearer JWT (tenant scoping server-side via RLS) */
    public function admin_getPayoutSummary(): mixed
    {
        return $this->client->request('GET', '/api/v1/admin/reports/payouts');
    }

    /** GET /api/v1/admin/reports/retention · operationId: admin_getRetentionCohorts · requires bearer JWT (tenant scoping server-side via RLS) */
    public function admin_getRetentionCohorts(): mixed
    {
        return $this->client->request('GET', '/api/v1/admin/reports/retention');
    }

    /** GET /api/v1/admin/reports/revenue · operationId: admin_getRevenueSeries · requires bearer JWT (tenant scoping server-side via RLS) */
    public function admin_getRevenueSeries(): mixed
    {
        return $this->client->request('GET', '/api/v1/admin/reports/revenue');
    }

    /** GET /api/v1/admin/reports/tax · operationId: admin_getTaxSummary · requires bearer JWT (tenant scoping server-side via RLS) */
    public function admin_getTaxSummary(): mixed
    {
        return $this->client->request('GET', '/api/v1/admin/reports/tax');
    }

    /** GET /api/v1/admin/retail/audit-movements · operationId: adminRetail_platformAuditMovements · requires bearer JWT (tenant scoping server-side via RLS) */
    public function adminRetail_platformAuditMovements(): mixed
    {
        return $this->client->request('GET', '/api/v1/admin/retail/audit-movements');
    }

    /** GET /api/v1/admin/retail/demo-batches · operationId: adminRetail_listDemos · requires bearer JWT (tenant scoping server-side via RLS) */
    public function adminRetail_listDemos(): mixed
    {
        return $this->client->request('GET', '/api/v1/admin/retail/demo-batches');
    }

    /** POST /api/v1/admin/retail/demo/purge · operationId: adminRetail_purgeDemo · requires bearer JWT (tenant scoping server-side via RLS) */
    public function adminRetail_purgeDemo(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/admin/retail/demo/purge', body: $body);
    }

    /** GET /api/v1/admin/retail/overview · operationId: adminRetail_platformOverview · requires bearer JWT (tenant scoping server-side via RLS) */
    public function adminRetail_platformOverview(): mixed
    {
        return $this->client->request('GET', '/api/v1/admin/retail/overview');
    }

    /** POST /api/v1/admin/retail/reconcile · operationId: adminRetail_runReconciliation · requires bearer JWT (tenant scoping server-side via RLS) */
    public function adminRetail_runReconciliation(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/admin/retail/reconcile', body: $body);
    }

    /** GET /api/v1/admin/retail/refunds · operationId: adminRetail_platformRefunds · requires bearer JWT (tenant scoping server-side via RLS) */
    public function adminRetail_platformRefunds(): mixed
    {
        return $this->client->request('GET', '/api/v1/admin/retail/refunds');
    }

    /** GET /api/v1/admin/retail/terminals · operationId: adminRetail_platformTerminals · requires bearer JWT (tenant scoping server-side via RLS) */
    public function adminRetail_platformTerminals(): mixed
    {
        return $this->client->request('GET', '/api/v1/admin/retail/terminals');
    }

    /** POST /api/v1/admin/retail/terminals/{id}/status · operationId: adminRetail_suspendTerminal · requires bearer JWT (tenant scoping server-side via RLS) */
    public function adminRetail_suspendTerminal(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/admin/retail/terminals/{id}/status', ['id' => $id], body: $body);
    }

    /** GET /api/v1/admin/retail/transactions · operationId: adminRetail_platformTransactions · requires bearer JWT (tenant scoping server-side via RLS) */
    public function adminRetail_platformTransactions(): mixed
    {
        return $this->client->request('GET', '/api/v1/admin/retail/transactions');
    }

    /** GET /api/v1/admin/settings · operationId: admin_getSettings · requires bearer JWT (tenant scoping server-side via RLS) */
    public function admin_getSettings(): mixed
    {
        return $this->client->request('GET', '/api/v1/admin/settings');
    }

    /** PUT /api/v1/admin/settings/{key} · operationId: admin_upsertSetting · requires bearer JWT (tenant scoping server-side via RLS) */
    public function admin_upsertSetting(string $key, array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/admin/settings/{key}', ['key' => $key], body: $body);
    }

    /** GET /api/v1/admin/stats · operationId: admin_getPlatformStats · requires bearer JWT (tenant scoping server-side via RLS) */
    public function admin_getPlatformStats(): mixed
    {
        return $this->client->request('GET', '/api/v1/admin/stats');
    }

    /** GET /api/v1/admin/suppliers · operationId: supplierAdmin_get_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public function supplierAdmin_get_(): mixed
    {
        return $this->client->request('GET', '/api/v1/admin/suppliers');
    }

    /** GET /api/v1/admin/suppliers/{id} · operationId: supplierAdmin_get_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public function supplierAdmin_get_id(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/admin/suppliers/{id}', ['id' => $id]);
    }

    /** POST /api/v1/admin/suppliers/{id}/status · operationId: supplierAdmin_post_id_status · requires bearer JWT (tenant scoping server-side via RLS) */
    public function supplierAdmin_post_id_status(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/admin/suppliers/{id}/status', ['id' => $id], body: $body);
    }

    /** GET /api/v1/admin/suppliers/documents/{documentId}/download · operationId: supplierAdmin_get_documents_documentId_download · requires bearer JWT (tenant scoping server-side via RLS) */
    public function supplierAdmin_get_documents_documentId_download(string $documentId): mixed
    {
        return $this->client->request('GET', '/api/v1/admin/suppliers/documents/{documentId}/download', ['documentId' => $documentId]);
    }

    /** POST /api/v1/admin/suppliers/documents/{documentId}/review · operationId: supplierAdmin_post_documents_documentId_review · requires bearer JWT (tenant scoping server-side via RLS) */
    public function supplierAdmin_post_documents_documentId_review(string $documentId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/admin/suppliers/documents/{documentId}/review', ['documentId' => $documentId], body: $body);
    }

    /** POST /api/v1/admin/suppliers/listings/{id}/review · operationId: supplierAdmin_post_listings_id_review · requires bearer JWT (tenant scoping server-side via RLS) */
    public function supplierAdmin_post_listings_id_review(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/admin/suppliers/listings/{id}/review', ['id' => $id], body: $body);
    }

    /** GET /api/v1/admin/suppliers/listings/pending · operationId: supplierAdmin_get_listings_pending · requires bearer JWT (tenant scoping server-side via RLS) */
    public function supplierAdmin_get_listings_pending(): mixed
    {
        return $this->client->request('GET', '/api/v1/admin/suppliers/listings/pending');
    }

    /** POST /api/v1/admin/sweep/abandoned-carts · operationId: admin_sweepAbandonedCarts · requires bearer JWT (tenant scoping server-side via RLS) */
    public function admin_sweepAbandonedCarts(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/admin/sweep/abandoned-carts', body: $body);
    }

    /** POST /api/v1/admin/sweep/out-of-stock · operationId: admin_sweepOutOfStock · requires bearer JWT (tenant scoping server-side via RLS) */
    public function admin_sweepOutOfStock(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/admin/sweep/out-of-stock', body: $body);
    }

    /** GET /api/v1/admin/system-health · operationId: admin_getSystemHealth · requires bearer JWT (tenant scoping server-side via RLS) */
    public function admin_getSystemHealth(): mixed
    {
        return $this->client->request('GET', '/api/v1/admin/system-health');
    }

    /** GET /api/v1/admin/tiktok-pixel · operationId: admin_getTikTokPixelSettings · requires bearer JWT (tenant scoping server-side via RLS) */
    public function admin_getTikTokPixelSettings(): mixed
    {
        return $this->client->request('GET', '/api/v1/admin/tiktok-pixel');
    }

    /** PUT /api/v1/admin/tiktok-pixel · operationId: admin_updateTikTokPixelSettings · requires bearer JWT (tenant scoping server-side via RLS) */
    public function admin_updateTikTokPixelSettings(array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/admin/tiktok-pixel', body: $body);
    }

    /** GET /api/v1/admin/tiktok-pixel/diagnostics · operationId: admin_getTikTokPixelDiagnostics · requires bearer JWT (tenant scoping server-side via RLS) */
    public function admin_getTikTokPixelDiagnostics(): mixed
    {
        return $this->client->request('GET', '/api/v1/admin/tiktok-pixel/diagnostics');
    }

    /** GET /api/v1/adrs · operationId: adr_get_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public function adr_get_(): mixed
    {
        return $this->client->request('GET', '/api/v1/adrs');
    }

    /** POST /api/v1/adrs · operationId: adr_post_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public function adr_post_(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/adrs', body: $body);
    }

    /** GET /api/v1/adrs/{id} · operationId: adr_get_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public function adr_get_id(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/adrs/{id}', ['id' => $id]);
    }

    /** PATCH /api/v1/adrs/{id} · operationId: adr_patch_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public function adr_patch_id(string $id, array $body): mixed
    {
        return $this->client->request('PATCH', '/api/v1/adrs/{id}', ['id' => $id], body: $body);
    }

    /** DELETE /api/v1/adrs/{id} · operationId: adr_delete_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public function adr_delete_id(string $id): mixed
    {
        return $this->client->request('DELETE', '/api/v1/adrs/{id}', ['id' => $id]);
    }

    /** GET /api/v1/adrs/search · operationId: adr_get_search · requires bearer JWT (tenant scoping server-side via RLS) */
    public function adr_get_search(): mixed
    {
        return $this->client->request('GET', '/api/v1/adrs/search');
    }

    /** PUT /api/v1/affiliate/admin/accounts/{affiliateId}/status · operationId: affiliate_updateAffiliateAccountStatus · requires bearer JWT (tenant scoping server-side via RLS) */
    public function affiliate_updateAffiliateAccountStatus(string $affiliateId, array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/affiliate/admin/accounts/{affiliateId}/status', ['affiliateId' => $affiliateId], body: $body);
    }

    /** PUT /api/v1/affiliate/admin/policy · operationId: affiliate_updateAffiliatePolicy · requires bearer JWT (tenant scoping server-side via RLS) */
    public function affiliate_updateAffiliatePolicy(array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/affiliate/admin/policy', body: $body);
    }

    /** PUT /api/v1/affiliate/admin/products/{productId}/review · operationId: affiliate_reviewAffiliateProduct · requires bearer JWT (tenant scoping server-side via RLS) */
    public function affiliate_reviewAffiliateProduct(string $productId, array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/affiliate/admin/products/{productId}/review', ['productId' => $productId], body: $body);
    }

    /** GET /api/v1/affiliate/admin/referrals · operationId: affiliate_adminListReferrals · requires bearer JWT (tenant scoping server-side via RLS) */
    public function affiliate_adminListReferrals(): mixed
    {
        return $this->client->request('GET', '/api/v1/affiliate/admin/referrals');
    }

    /** POST /api/v1/affiliate/admin/referrals/{id}/approve · operationId: affiliate_adminApproveReferral · requires bearer JWT (tenant scoping server-side via RLS) */
    public function affiliate_adminApproveReferral(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/affiliate/admin/referrals/{id}/approve', ['id' => $id], body: $body);
    }

    /** POST /api/v1/affiliate/admin/referrals/{id}/reject · operationId: affiliate_adminRejectReferral · requires bearer JWT (tenant scoping server-side via RLS) */
    public function affiliate_adminRejectReferral(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/affiliate/admin/referrals/{id}/reject', ['id' => $id], body: $body);
    }

    /** GET /api/v1/affiliate/admin/settings · operationId: affiliate_getAffiliateAdminSettings · requires bearer JWT (tenant scoping server-side via RLS) */
    public function affiliate_getAffiliateAdminSettings(): mixed
    {
        return $this->client->request('GET', '/api/v1/affiliate/admin/settings');
    }

    /** GET /api/v1/affiliate/eligible-products · operationId: affiliate_eligibleProducts · public endpoint (no bearer token required) */
    public function affiliate_eligibleProducts(): mixed
    {
        return $this->client->request('GET', '/api/v1/affiliate/eligible-products');
    }

    /** POST /api/v1/affiliate/links · operationId: affiliate_generateLink · requires bearer JWT (tenant scoping server-side via RLS) */
    public function affiliate_generateLink(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/affiliate/links', body: $body);
    }

    /** GET /api/v1/affiliate/my-links · operationId: affiliate_myLinks · requires bearer JWT (tenant scoping server-side via RLS) */
    public function affiliate_myLinks(): mixed
    {
        return $this->client->request('GET', '/api/v1/affiliate/my-links');
    }

    /** GET /api/v1/affiliate/my-payouts · operationId: affiliate_myPayouts · requires bearer JWT (tenant scoping server-side via RLS) */
    public function affiliate_myPayouts(): mixed
    {
        return $this->client->request('GET', '/api/v1/affiliate/my-payouts');
    }

    /** GET /api/v1/affiliate/my-program · operationId: affiliate_getMyProgram · requires bearer JWT (tenant scoping server-side via RLS) */
    public function affiliate_getMyProgram(): mixed
    {
        return $this->client->request('GET', '/api/v1/affiliate/my-program');
    }

    /** GET /api/v1/affiliate/my-referrals · operationId: affiliate_myReferrals · requires bearer JWT (tenant scoping server-side via RLS) */
    public function affiliate_myReferrals(): mixed
    {
        return $this->client->request('GET', '/api/v1/affiliate/my-referrals');
    }

    /** POST /api/v1/affiliate/payouts · operationId: affiliate_requestPayout · requires bearer JWT (tenant scoping server-side via RLS) */
    public function affiliate_requestPayout(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/affiliate/payouts', body: $body);
    }

    /** GET /api/v1/affiliate/programs · operationId: affiliate_listPrograms · public endpoint (no bearer token required) */
    public function affiliate_listPrograms(): mixed
    {
        return $this->client->request('GET', '/api/v1/affiliate/programs');
    }

    /** POST /api/v1/affiliate/programs · operationId: affiliate_createOrUpdateProgram · requires bearer JWT (tenant scoping server-side via RLS) */
    public function affiliate_createOrUpdateProgram(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/affiliate/programs', body: $body);
    }

    /** GET /api/v1/affiliate/programs/{id} · operationId: affiliate_getProgram · public endpoint (no bearer token required) */
    public function affiliate_getProgram(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/affiliate/programs/{id}', ['id' => $id]);
    }

    /** GET /api/v1/affiliate/r/{code} · operationId: affiliate_resolveLink · public endpoint (no bearer token required) */
    public function affiliate_resolveLink(string $code): mixed
    {
        return $this->client->request('GET', '/api/v1/affiliate/r/{code}', ['code' => $code]);
    }

    /** GET /api/v1/affiliate/vendor-settings · operationId: affiliate_getVendorSettings · requires bearer JWT (tenant scoping server-side via RLS) */
    public function affiliate_getVendorSettings(): mixed
    {
        return $this->client->request('GET', '/api/v1/affiliate/vendor-settings');
    }

    /** PUT /api/v1/affiliate/vendor-settings · operationId: affiliate_updateVendorSettings · requires bearer JWT (tenant scoping server-side via RLS) */
    public function affiliate_updateVendorSettings(array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/affiliate/vendor-settings', body: $body);
    }

    /** GET /api/v1/agent-marketplace/installations · operationId: aiAgentMarketplace_listInstallations · requires bearer JWT (tenant scoping server-side via RLS) */
    public function aiAgentMarketplace_listInstallations(): mixed
    {
        return $this->client->request('GET', '/api/v1/agent-marketplace/installations');
    }

    /** POST /api/v1/agent-marketplace/installations · operationId: aiAgentMarketplace_installListing · requires bearer JWT (tenant scoping server-side via RLS) */
    public function aiAgentMarketplace_installListing(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/agent-marketplace/installations', body: $body);
    }

    /** GET /api/v1/agent-marketplace/listings · operationId: aiAgentMarketplace_listListings · requires bearer JWT (tenant scoping server-side via RLS) */
    public function aiAgentMarketplace_listListings(): mixed
    {
        return $this->client->request('GET', '/api/v1/agent-marketplace/listings');
    }

    /** POST /api/v1/agent-marketplace/listings · operationId: aiAgentMarketplace_createListing · requires bearer JWT (tenant scoping server-side via RLS) */
    public function aiAgentMarketplace_createListing(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/agent-marketplace/listings', body: $body);
    }

    /** POST /api/v1/agent-marketplace/listings/{id}/approve · operationId: aiAgentMarketplace_approveListing · requires bearer JWT (tenant scoping server-side via RLS) */
    public function aiAgentMarketplace_approveListing(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/agent-marketplace/listings/{id}/approve', ['id' => $id], body: $body);
    }

    /** POST /api/v1/ai-agent/public/messages · operationId: aiAgent_publicMessage · public endpoint (no bearer token required) */
    public function aiAgent_publicMessage(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/ai-agent/public/messages', body: $body);
    }

    /** GET /api/v1/ai-agent/runtime/health · operationId: aiAgent_health · requires bearer JWT (tenant scoping server-side via RLS) */
    public function aiAgent_health(): mixed
    {
        return $this->client->request('GET', '/api/v1/ai-agent/runtime/health');
    }

    /** GET /api/v1/ai-agent/sessions · operationId: aiAgent_listSessions · requires bearer JWT (tenant scoping server-side via RLS) */
    public function aiAgent_listSessions(): mixed
    {
        return $this->client->request('GET', '/api/v1/ai-agent/sessions');
    }

    /** POST /api/v1/ai-agent/sessions · operationId: aiAgent_createSession · requires bearer JWT (tenant scoping server-side via RLS) */
    public function aiAgent_createSession(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/ai-agent/sessions', body: $body);
    }

    /** GET /api/v1/ai-agent/sessions/{sessionId}/messages · operationId: aiAgent_history · requires bearer JWT (tenant scoping server-side via RLS) */
    public function aiAgent_history(string $sessionId): mixed
    {
        return $this->client->request('GET', '/api/v1/ai-agent/sessions/{sessionId}/messages', ['sessionId' => $sessionId]);
    }

    /** POST /api/v1/ai-agent/sessions/{sessionId}/messages · operationId: aiAgent_sendMessage · requires bearer JWT (tenant scoping server-side via RLS) */
    public function aiAgent_sendMessage(string $sessionId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/ai-agent/sessions/{sessionId}/messages', ['sessionId' => $sessionId], body: $body);
    }

    /** POST /api/v1/ai-agent/sessions/{sessionId}/messages/{messageId}/approve · operationId: aiAgent_approve · requires bearer JWT (tenant scoping server-side via RLS) */
    public function aiAgent_approve(string $sessionId, string $messageId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/ai-agent/sessions/{sessionId}/messages/{messageId}/approve', ['sessionId' => $sessionId, 'messageId' => $messageId], body: $body);
    }

    /** POST /api/v1/ai-agent/sessions/{sessionId}/messages/{messageId}/confirm · operationId: aiAgent_approve_2 · requires bearer JWT (tenant scoping server-side via RLS) */
    public function aiAgent_approve_2(string $sessionId, string $messageId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/ai-agent/sessions/{sessionId}/messages/{messageId}/confirm', ['sessionId' => $sessionId, 'messageId' => $messageId], body: $body);
    }

    /** GET /api/v1/ai-agent/tools · operationId: aiAgent_tools · requires bearer JWT (tenant scoping server-side via RLS) */
    public function aiAgent_tools(): mixed
    {
        return $this->client->request('GET', '/api/v1/ai-agent/tools');
    }

    /** GET /api/v1/ai-agents/agents/{agentId}/memories · operationId: aiAgentOs_listMemories · requires bearer JWT (tenant scoping server-side via RLS) */
    public function aiAgentOs_listMemories(string $agentId): mixed
    {
        return $this->client->request('GET', '/api/v1/ai-agents/agents/{agentId}/memories', ['agentId' => $agentId]);
    }

    /** POST /api/v1/ai-agents/customer-care-workforce · operationId: aiAgentOs_registerWorkforce · requires bearer JWT (tenant scoping server-side via RLS) */
    public function aiAgentOs_registerWorkforce(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/ai-agents/customer-care-workforce', body: $body);
    }

    /** GET /api/v1/ai-agents/departments · operationId: aiAgentOs_listDepartments · requires bearer JWT (tenant scoping server-side via RLS) */
    public function aiAgentOs_listDepartments(): mixed
    {
        return $this->client->request('GET', '/api/v1/ai-agents/departments');
    }

    /** POST /api/v1/ai-agents/departments · operationId: aiAgentOs_createDepartment · requires bearer JWT (tenant scoping server-side via RLS) */
    public function aiAgentOs_createDepartment(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/ai-agents/departments', body: $body);
    }

    /** POST /api/v1/ai-agents/memories · operationId: aiAgentOs_addMemory · requires bearer JWT (tenant scoping server-side via RLS) */
    public function aiAgentOs_addMemory(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/ai-agents/memories', body: $body);
    }

    /** POST /api/v1/ai-agents/metrics · operationId: aiAgentOs_recordMetric · requires bearer JWT (tenant scoping server-side via RLS) */
    public function aiAgentOs_recordMetric(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/ai-agents/metrics', body: $body);
    }

    /** POST /api/v1/ai-agents/permissions · operationId: aiAgentOs_grantPermission · requires bearer JWT (tenant scoping server-side via RLS) */
    public function aiAgentOs_grantPermission(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/ai-agents/permissions', body: $body);
    }

    /** POST /api/v1/ai-agents/prompt-versions · operationId: aiAgentOs_addPromptVersion · requires bearer JWT (tenant scoping server-side via RLS) */
    public function aiAgentOs_addPromptVersion(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/ai-agents/prompt-versions', body: $body);
    }

    /** POST /api/v1/ai-agents/sessions · operationId: aiAgentOs_openSession · requires bearer JWT (tenant scoping server-side via RLS) */
    public function aiAgentOs_openSession(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/ai-agents/sessions', body: $body);
    }

    /** POST /api/v1/ai-agents/sessions/{id}/handoff · operationId: aiAgentOs_handoff · requires bearer JWT (tenant scoping server-side via RLS) */
    public function aiAgentOs_handoff(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/ai-agents/sessions/{id}/handoff', ['id' => $id], body: $body);
    }

    /** POST /api/v1/ai-agents/tools · operationId: aiAgentOs_addTool · requires bearer JWT (tenant scoping server-side via RLS) */
    public function aiAgentOs_addTool(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/ai-agents/tools', body: $body);
    }

    /** POST /api/v1/ai-agents/visual-discovery · operationId: aiAgentOs_visualDiscovery · requires bearer JWT (tenant scoping server-side via RLS) */
    public function aiAgentOs_visualDiscovery(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/ai-agents/visual-discovery', body: $body);
    }

    /** GET /api/v1/ai-audit-logs · operationId: aiAuditLog_get_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public function aiAuditLog_get_(): mixed
    {
        return $this->client->request('GET', '/api/v1/ai-audit-logs');
    }

    /** POST /api/v1/ai-audit-logs · operationId: aiAuditLog_post_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public function aiAuditLog_post_(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/ai-audit-logs', body: $body);
    }

    /** GET /api/v1/ai-audit-logs/{id} · operationId: aiAuditLog_get_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public function aiAuditLog_get_id(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/ai-audit-logs/{id}', ['id' => $id]);
    }

    /** DELETE /api/v1/ai-audit-logs/{id} · operationId: aiAuditLog_delete_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public function aiAuditLog_delete_id(string $id): mixed
    {
        return $this->client->request('DELETE', '/api/v1/ai-audit-logs/{id}', ['id' => $id]);
    }

    /** GET /api/v1/ai-audit-logs/by-date · operationId: aiAuditLog_get_by_date · requires bearer JWT (tenant scoping server-side via RLS) */
    public function aiAuditLog_get_by_date(): mixed
    {
        return $this->client->request('GET', '/api/v1/ai-audit-logs/by-date');
    }

    /** GET /api/v1/ai-audit-logs/high-risk · operationId: aiAuditLog_get_high_risk · requires bearer JWT (tenant scoping server-side via RLS) */
    public function aiAuditLog_get_high_risk(): mixed
    {
        return $this->client->request('GET', '/api/v1/ai-audit-logs/high-risk');
    }

    /** POST /api/v1/ai-commerce-assistant/messages/{messageId}/feedback · operationId: commerceAssistant_feedbackHandler · requires bearer JWT (tenant scoping server-side via RLS) */
    public function commerceAssistant_feedbackHandler(string $messageId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/ai-commerce-assistant/messages/{messageId}/feedback', ['messageId' => $messageId], body: $body);
    }

    /** GET /api/v1/ai-commerce-assistant/sessions · operationId: commerceAssistant_listSessionsHandler · requires bearer JWT (tenant scoping server-side via RLS) */
    public function commerceAssistant_listSessionsHandler(): mixed
    {
        return $this->client->request('GET', '/api/v1/ai-commerce-assistant/sessions');
    }

    /** POST /api/v1/ai-commerce-assistant/sessions · operationId: commerceAssistant_createSessionHandler · requires bearer JWT (tenant scoping server-side via RLS) */
    public function commerceAssistant_createSessionHandler(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/ai-commerce-assistant/sessions', body: $body);
    }

    /** GET /api/v1/ai-commerce-assistant/sessions/{sessionKey} · operationId: commerceAssistant_getSessionHandler · requires bearer JWT (tenant scoping server-side via RLS) */
    public function commerceAssistant_getSessionHandler(string $sessionKey): mixed
    {
        return $this->client->request('GET', '/api/v1/ai-commerce-assistant/sessions/{sessionKey}', ['sessionKey' => $sessionKey]);
    }

    /** POST /api/v1/ai-commerce-assistant/sessions/{sessionKey}/escalate · operationId: commerceAssistant_escalateHandler · requires bearer JWT (tenant scoping server-side via RLS) */
    public function commerceAssistant_escalateHandler(string $sessionKey, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/ai-commerce-assistant/sessions/{sessionKey}/escalate', ['sessionKey' => $sessionKey], body: $body);
    }

    /** POST /api/v1/ai-commerce-assistant/sessions/{sessionKey}/messages · operationId: commerceAssistant_sendMessageHandler · requires bearer JWT (tenant scoping server-side via RLS) */
    public function commerceAssistant_sendMessageHandler(string $sessionKey, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/ai-commerce-assistant/sessions/{sessionKey}/messages', ['sessionKey' => $sessionKey], body: $body);
    }

    /** GET /api/v1/ai-community-assistants · operationId: aiCommunityAssistant_get_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public function aiCommunityAssistant_get_(): mixed
    {
        return $this->client->request('GET', '/api/v1/ai-community-assistants');
    }

    /** POST /api/v1/ai-community-assistants · operationId: aiCommunityAssistant_post_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public function aiCommunityAssistant_post_(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/ai-community-assistants', body: $body);
    }

    /** GET /api/v1/ai-community-assistants/{id} · operationId: aiCommunityAssistant_get_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public function aiCommunityAssistant_get_id(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/ai-community-assistants/{id}', ['id' => $id]);
    }

    /** PATCH /api/v1/ai-community-assistants/{id} · operationId: aiCommunityAssistant_patch_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public function aiCommunityAssistant_patch_id(string $id, array $body): mixed
    {
        return $this->client->request('PATCH', '/api/v1/ai-community-assistants/{id}', ['id' => $id], body: $body);
    }

    /** DELETE /api/v1/ai-community-assistants/{id} · operationId: aiCommunityAssistant_delete_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public function aiCommunityAssistant_delete_id(string $id): mixed
    {
        return $this->client->request('DELETE', '/api/v1/ai-community-assistants/{id}', ['id' => $id]);
    }

    /** PATCH /api/v1/ai-community-assistants/{id}/toggle · operationId: aiCommunityAssistant_patch_id_toggle · requires bearer JWT (tenant scoping server-side via RLS) */
    public function aiCommunityAssistant_patch_id_toggle(string $id, array $body): mixed
    {
        return $this->client->request('PATCH', '/api/v1/ai-community-assistants/{id}/toggle', ['id' => $id], body: $body);
    }

    /** GET /api/v1/ai-learning-assistants · operationId: aiLearningAssistant_get_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public function aiLearningAssistant_get_(): mixed
    {
        return $this->client->request('GET', '/api/v1/ai-learning-assistants');
    }

    /** POST /api/v1/ai-learning-assistants · operationId: aiLearningAssistant_post_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public function aiLearningAssistant_post_(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/ai-learning-assistants', body: $body);
    }

    /** GET /api/v1/ai-learning-assistants/{id} · operationId: aiLearningAssistant_get_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public function aiLearningAssistant_get_id(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/ai-learning-assistants/{id}', ['id' => $id]);
    }

    /** PATCH /api/v1/ai-learning-assistants/{id} · operationId: aiLearningAssistant_patch_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public function aiLearningAssistant_patch_id(string $id, array $body): mixed
    {
        return $this->client->request('PATCH', '/api/v1/ai-learning-assistants/{id}', ['id' => $id], body: $body);
    }

    /** DELETE /api/v1/ai-learning-assistants/{id} · operationId: aiLearningAssistant_delete_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public function aiLearningAssistant_delete_id(string $id): mixed
    {
        return $this->client->request('DELETE', '/api/v1/ai-learning-assistants/{id}', ['id' => $id]);
    }

    /** GET /api/v1/ai-model-versions · operationId: aiModelVersion_get_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public function aiModelVersion_get_(): mixed
    {
        return $this->client->request('GET', '/api/v1/ai-model-versions');
    }

    /** POST /api/v1/ai-model-versions · operationId: aiModelVersion_post_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public function aiModelVersion_post_(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/ai-model-versions', body: $body);
    }

    /** GET /api/v1/ai-model-versions/{id} · operationId: aiModelVersion_get_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public function aiModelVersion_get_id(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/ai-model-versions/{id}', ['id' => $id]);
    }

    /** PATCH /api/v1/ai-model-versions/{id} · operationId: aiModelVersion_patch_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public function aiModelVersion_patch_id(string $id, array $body): mixed
    {
        return $this->client->request('PATCH', '/api/v1/ai-model-versions/{id}', ['id' => $id], body: $body);
    }

    /** DELETE /api/v1/ai-model-versions/{id} · operationId: aiModelVersion_delete_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public function aiModelVersion_delete_id(string $id): mixed
    {
        return $this->client->request('DELETE', '/api/v1/ai-model-versions/{id}', ['id' => $id]);
    }

    /** GET /api/v1/ai-model-versions/latest/{modelId} · operationId: aiModelVersion_get_latest_modelId · requires bearer JWT (tenant scoping server-side via RLS) */
    public function aiModelVersion_get_latest_modelId(string $modelId): mixed
    {
        return $this->client->request('GET', '/api/v1/ai-model-versions/latest/{modelId}', ['modelId' => $modelId]);
    }

    /** GET /api/v1/ai-soc/agents · operationId: aiSOC_listAgents · requires bearer JWT (tenant scoping server-side via RLS) */
    public function aiSOC_listAgents(): mixed
    {
        return $this->client->request('GET', '/api/v1/ai-soc/agents');
    }

    /** POST /api/v1/ai-soc/agents · operationId: aiSOC_spawnAgent · requires bearer JWT (tenant scoping server-side via RLS) */
    public function aiSOC_spawnAgent(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/ai-soc/agents', body: $body);
    }

    /** POST /api/v1/ai-soc/agents/{id}/heartbeat · operationId: aiSOC_heartbeatAgent · requires bearer JWT (tenant scoping server-side via RLS) */
    public function aiSOC_heartbeatAgent(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/ai-soc/agents/{id}/heartbeat', ['id' => $id], body: $body);
    }

    /** POST /api/v1/ai-soc/agents/{id}/retire · operationId: aiSOC_retireAgent · requires bearer JWT (tenant scoping server-side via RLS) */
    public function aiSOC_retireAgent(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/ai-soc/agents/{id}/retire', ['id' => $id], body: $body);
    }

    /** POST /api/v1/ai-soc/behavior-profiles · operationId: aiSOC_upsertBehavior · requires bearer JWT (tenant scoping server-side via RLS) */
    public function aiSOC_upsertBehavior(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/ai-soc/behavior-profiles', body: $body);
    }

    /** GET /api/v1/ai-soc/dashboard · operationId: aiSOC_dashboard · requires bearer JWT (tenant scoping server-side via RLS) */
    public function aiSOC_dashboard(): mixed
    {
        return $this->client->request('GET', '/api/v1/ai-soc/dashboard');
    }

    /** POST /api/v1/ai-soc/device-profiles · operationId: aiSOC_upsertDevice · requires bearer JWT (tenant scoping server-side via RLS) */
    public function aiSOC_upsertDevice(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/ai-soc/device-profiles', body: $body);
    }

    /** GET /api/v1/ai-soc/events · operationId: aiSOC_listEvents · requires bearer JWT (tenant scoping server-side via RLS) */
    public function aiSOC_listEvents(): mixed
    {
        return $this->client->request('GET', '/api/v1/ai-soc/events');
    }

    /** POST /api/v1/ai-soc/events · operationId: aiSOC_createEvent · requires bearer JWT (tenant scoping server-side via RLS) */
    public function aiSOC_createEvent(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/ai-soc/events', body: $body);
    }

    /** GET /api/v1/ai-soc/feeds · operationId: aiSOC_listFeeds · requires bearer JWT (tenant scoping server-side via RLS) */
    public function aiSOC_listFeeds(): mixed
    {
        return $this->client->request('GET', '/api/v1/ai-soc/feeds');
    }

    /** POST /api/v1/ai-soc/feeds · operationId: aiSOC_registerFeed · requires bearer JWT (tenant scoping server-side via RLS) */
    public function aiSOC_registerFeed(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/ai-soc/feeds', body: $body);
    }

    /** PUT /api/v1/ai-soc/feeds/{id}/update · operationId: aiSOC_updateFeed · requires bearer JWT (tenant scoping server-side via RLS) */
    public function aiSOC_updateFeed(string $id, array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/ai-soc/feeds/{id}/update', ['id' => $id], body: $body);
    }

    /** POST /api/v1/ai-soc/incidents · operationId: aiSOC_createIncident · requires bearer JWT (tenant scoping server-side via RLS) */
    public function aiSOC_createIncident(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/ai-soc/incidents', body: $body);
    }

    /** PUT /api/v1/ai-soc/incidents/{id}/resolve · operationId: aiSOC_resolveIncident · requires bearer JWT (tenant scoping server-side via RLS) */
    public function aiSOC_resolveIncident(string $id, array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/ai-soc/incidents/{id}/resolve', ['id' => $id], body: $body);
    }

    /** GET /api/v1/ai-soc/predictions · operationId: aiSOC_listPredictions · requires bearer JWT (tenant scoping server-side via RLS) */
    public function aiSOC_listPredictions(): mixed
    {
        return $this->client->request('GET', '/api/v1/ai-soc/predictions');
    }

    /** POST /api/v1/ai-soc/predictions · operationId: aiSOC_createPrediction · requires bearer JWT (tenant scoping server-side via RLS) */
    public function aiSOC_createPrediction(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/ai-soc/predictions', body: $body);
    }

    /** GET /api/v1/ai-soc/reports · operationId: aiSOC_listReports · requires bearer JWT (tenant scoping server-side via RLS) */
    public function aiSOC_listReports(): mixed
    {
        return $this->client->request('GET', '/api/v1/ai-soc/reports');
    }

    /** POST /api/v1/ai-soc/reports · operationId: aiSOC_generateReport · requires bearer JWT (tenant scoping server-side via RLS) */
    public function aiSOC_generateReport(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/ai-soc/reports', body: $body);
    }

    /** POST /api/v1/ai-soc/responses · operationId: aiSOC_executeResponse · requires bearer JWT (tenant scoping server-side via RLS) */
    public function aiSOC_executeResponse(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/ai-soc/responses', body: $body);
    }

    /** GET /api/v1/ai-soc/risk/users/{userId} · operationId: aiSOC_userRisk · requires bearer JWT (tenant scoping server-side via RLS) */
    public function aiSOC_userRisk(string $userId): mixed
    {
        return $this->client->request('GET', '/api/v1/ai-soc/risk/users/{userId}', ['userId' => $userId]);
    }

    /** GET /api/v1/ai-training-datasets · operationId: aiTrainingDataset_get_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public function aiTrainingDataset_get_(): mixed
    {
        return $this->client->request('GET', '/api/v1/ai-training-datasets');
    }

    /** POST /api/v1/ai-training-datasets · operationId: aiTrainingDataset_post_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public function aiTrainingDataset_post_(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/ai-training-datasets', body: $body);
    }

    /** GET /api/v1/ai-training-datasets/{id} · operationId: aiTrainingDataset_get_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public function aiTrainingDataset_get_id(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/ai-training-datasets/{id}', ['id' => $id]);
    }

    /** PATCH /api/v1/ai-training-datasets/{id} · operationId: aiTrainingDataset_patch_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public function aiTrainingDataset_patch_id(string $id, array $body): mixed
    {
        return $this->client->request('PATCH', '/api/v1/ai-training-datasets/{id}', ['id' => $id], body: $body);
    }

    /** DELETE /api/v1/ai-training-datasets/{id} · operationId: aiTrainingDataset_delete_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public function aiTrainingDataset_delete_id(string $id): mixed
    {
        return $this->client->request('DELETE', '/api/v1/ai-training-datasets/{id}', ['id' => $id]);
    }

    /** GET /api/v1/ai-training-datasets/by-size · operationId: aiTrainingDataset_get_by_size · requires bearer JWT (tenant scoping server-side via RLS) */
    public function aiTrainingDataset_get_by_size(): mixed
    {
        return $this->client->request('GET', '/api/v1/ai-training-datasets/by-size');
    }

    /** GET /api/v1/ai-training-datasets/statistics · operationId: aiTrainingDataset_get_statistics · requires bearer JWT (tenant scoping server-side via RLS) */
    public function aiTrainingDataset_get_statistics(): mixed
    {
        return $this->client->request('GET', '/api/v1/ai-training-datasets/statistics');
    }

    /** PATCH /api/v1/ai-workforce/agents/{agentType} · operationId: aiWorkforce_setAgentStatus · requires bearer JWT (tenant scoping server-side via RLS) */
    public function aiWorkforce_setAgentStatus(string $agentType, array $body): mixed
    {
        return $this->client->request('PATCH', '/api/v1/ai-workforce/agents/{agentType}', ['agentType' => $agentType], body: $body);
    }

    /** PUT /api/v1/ai-workforce/agents/{agentType}/tools · operationId: aiWorkforce_setAgentTool · requires bearer JWT (tenant scoping server-side via RLS) */
    public function aiWorkforce_setAgentTool(string $agentType, array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/ai-workforce/agents/{agentType}/tools', ['agentType' => $agentType], body: $body);
    }

    /** GET /api/v1/ai-workforce/audit · operationId: aiWorkforce_auditTrail · requires bearer JWT (tenant scoping server-side via RLS) */
    public function aiWorkforce_auditTrail(): mixed
    {
        return $this->client->request('GET', '/api/v1/ai-workforce/audit');
    }

    /** GET /api/v1/ai-workforce/autonomy · operationId: aiWorkforce_autonomyOverview · requires bearer JWT (tenant scoping server-side via RLS) */
    public function aiWorkforce_autonomyOverview(): mixed
    {
        return $this->client->request('GET', '/api/v1/ai-workforce/autonomy');
    }

    /** GET /api/v1/ai-workforce/findings · operationId: aiWorkforce_listFindings · requires bearer JWT (tenant scoping server-side via RLS) */
    public function aiWorkforce_listFindings(): mixed
    {
        return $this->client->request('GET', '/api/v1/ai-workforce/findings');
    }

    /** POST /api/v1/ai-workforce/findings/{id}/resolve · operationId: aiWorkforce_resolveFinding · requires bearer JWT (tenant scoping server-side via RLS) */
    public function aiWorkforce_resolveFinding(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/ai-workforce/findings/{id}/resolve', ['id' => $id], body: $body);
    }

    /** GET /api/v1/ai-workforce/goals · operationId: aiWorkforce_listGoals · requires bearer JWT (tenant scoping server-side via RLS) */
    public function aiWorkforce_listGoals(): mixed
    {
        return $this->client->request('GET', '/api/v1/ai-workforce/goals');
    }

    /** POST /api/v1/ai-workforce/goals · operationId: aiWorkforce_createGoal · requires bearer JWT (tenant scoping server-side via RLS) */
    public function aiWorkforce_createGoal(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/ai-workforce/goals', body: $body);
    }

    /** GET /api/v1/ai-workforce/goals/{id} · operationId: aiWorkforce_getGoal · requires bearer JWT (tenant scoping server-side via RLS) */
    public function aiWorkforce_getGoal(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/ai-workforce/goals/{id}', ['id' => $id]);
    }

    /** POST /api/v1/ai-workforce/goals/{id}/approve · operationId: aiWorkforce_approveGoalPlan · requires bearer JWT (tenant scoping server-side via RLS) */
    public function aiWorkforce_approveGoalPlan(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/ai-workforce/goals/{id}/approve', ['id' => $id], body: $body);
    }

    /** POST /api/v1/ai-workforce/goals/{id}/cancel · operationId: aiWorkforce_cancelGoal · requires bearer JWT (tenant scoping server-side via RLS) */
    public function aiWorkforce_cancelGoal(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/ai-workforce/goals/{id}/cancel', ['id' => $id], body: $body);
    }

    /** POST /api/v1/ai-workforce/goals/{id}/reject · operationId: aiWorkforce_rejectGoalPlan · requires bearer JWT (tenant scoping server-side via RLS) */
    public function aiWorkforce_rejectGoalPlan(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/ai-workforce/goals/{id}/reject', ['id' => $id], body: $body);
    }

    /** POST /api/v1/ai-workforce/goals/{id}/run · operationId: aiWorkforce_runGoal · requires bearer JWT (tenant scoping server-side via RLS) */
    public function aiWorkforce_runGoal(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/ai-workforce/goals/{id}/run', ['id' => $id], body: $body);
    }

    /** GET /api/v1/ai-workforce/halt · operationId: aiWorkforce_getHalt · requires bearer JWT (tenant scoping server-side via RLS) */
    public function aiWorkforce_getHalt(): mixed
    {
        return $this->client->request('GET', '/api/v1/ai-workforce/halt');
    }

    /** POST /api/v1/ai-workforce/halt · operationId: aiWorkforce_setHalt · requires bearer JWT (tenant scoping server-side via RLS) */
    public function aiWorkforce_setHalt(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/ai-workforce/halt', body: $body);
    }

    /** GET /api/v1/ai-workforce/insights · operationId: aiWorkforce_learningInsights · requires bearer JWT (tenant scoping server-side via RLS) */
    public function aiWorkforce_learningInsights(): mixed
    {
        return $this->client->request('GET', '/api/v1/ai-workforce/insights');
    }

    /** GET /api/v1/ai-workforce/messages · operationId: aiWorkforce_listAgentMessages · requires bearer JWT (tenant scoping server-side via RLS) */
    public function aiWorkforce_listAgentMessages(): mixed
    {
        return $this->client->request('GET', '/api/v1/ai-workforce/messages');
    }

    /** GET /api/v1/ai-workforce/overview · operationId: aiWorkforce_overview · requires bearer JWT (tenant scoping server-side via RLS) */
    public function aiWorkforce_overview(): mixed
    {
        return $this->client->request('GET', '/api/v1/ai-workforce/overview');
    }

    /** GET /api/v1/ai-workforce/runtime · operationId: aiWorkforce_runtimeStatus · requires bearer JWT (tenant scoping server-side via RLS) */
    public function aiWorkforce_runtimeStatus(): mixed
    {
        return $this->client->request('GET', '/api/v1/ai-workforce/runtime');
    }

    /** POST /api/v1/ai-workforce/sessions/{sessionKey}/resume · operationId: aiWorkforce_resumeSession · requires bearer JWT (tenant scoping server-side via RLS) */
    public function aiWorkforce_resumeSession(string $sessionKey, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/ai-workforce/sessions/{sessionKey}/resume', ['sessionKey' => $sessionKey], body: $body);
    }

    /** POST /api/v1/ai-workforce/sweep · operationId: aiWorkforce_runSweep · requires bearer JWT (tenant scoping server-side via RLS) */
    public function aiWorkforce_runSweep(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/ai-workforce/sweep', body: $body);
    }

    /** GET /api/v1/ai-workforce/tasks · operationId: aiWorkforce_listTasks · requires bearer JWT (tenant scoping server-side via RLS) */
    public function aiWorkforce_listTasks(): mixed
    {
        return $this->client->request('GET', '/api/v1/ai-workforce/tasks');
    }

    /** POST /api/v1/ai-workforce/tasks · operationId: aiWorkforce_submitTask · requires bearer JWT (tenant scoping server-side via RLS) */
    public function aiWorkforce_submitTask(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/ai-workforce/tasks', body: $body);
    }

    /** GET /api/v1/ai-workforce/tasks/{id} · operationId: aiWorkforce_getTask · requires bearer JWT (tenant scoping server-side via RLS) */
    public function aiWorkforce_getTask(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/ai-workforce/tasks/{id}', ['id' => $id]);
    }

    /** POST /api/v1/ai-workforce/tasks/{id}/approve · operationId: aiWorkforce_approveTask · requires bearer JWT (tenant scoping server-side via RLS) */
    public function aiWorkforce_approveTask(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/ai-workforce/tasks/{id}/approve', ['id' => $id], body: $body);
    }

    /** POST /api/v1/ai-workforce/tasks/{id}/cancel · operationId: aiWorkforce_cancelTask · requires bearer JWT (tenant scoping server-side via RLS) */
    public function aiWorkforce_cancelTask(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/ai-workforce/tasks/{id}/cancel', ['id' => $id], body: $body);
    }

    /** POST /api/v1/ai-workforce/tasks/{id}/handoff · operationId: aiWorkforce_handoffTask · requires bearer JWT (tenant scoping server-side via RLS) */
    public function aiWorkforce_handoffTask(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/ai-workforce/tasks/{id}/handoff', ['id' => $id], body: $body);
    }

    /** POST /api/v1/ai-workforce/tasks/{id}/reject · operationId: aiWorkforce_rejectTask · requires bearer JWT (tenant scoping server-side via RLS) */
    public function aiWorkforce_rejectTask(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/ai-workforce/tasks/{id}/reject', ['id' => $id], body: $body);
    }

    /** POST /api/v1/ai-workforce/tasks/{id}/run · operationId: aiWorkforce_runTask · requires bearer JWT (tenant scoping server-side via RLS) */
    public function aiWorkforce_runTask(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/ai-workforce/tasks/{id}/run', ['id' => $id], body: $body);
    }

    /** POST /api/v1/ai-workforce/tasks/{id}/summarize · operationId: aiWorkforce_summarizeTask · requires bearer JWT (tenant scoping server-side via RLS) */
    public function aiWorkforce_summarizeTask(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/ai-workforce/tasks/{id}/summarize', ['id' => $id], body: $body);
    }

    /** GET /api/v1/ai/assistant/capabilities · operationId: aiAssistant_capabilities · public endpoint (no bearer token required) */
    public function aiAssistant_capabilities(): mixed
    {
        return $this->client->request('GET', '/api/v1/ai/assistant/capabilities');
    }

    /** GET /api/v1/ai/assistant/health · operationId: aiAssistant_health · public endpoint (no bearer token required) */
    public function aiAssistant_health(): mixed
    {
        return $this->client->request('GET', '/api/v1/ai/assistant/health');
    }

    /** DELETE /api/v1/ai/assistant/history · operationId: aiAssistant_clearHistory · requires bearer JWT (tenant scoping server-side via RLS) */
    public function aiAssistant_clearHistory(): mixed
    {
        return $this->client->request('DELETE', '/api/v1/ai/assistant/history');
    }

    /** GET /api/v1/ai/assistant/preferences · operationId: aiAssistant_preferences · requires bearer JWT (tenant scoping server-side via RLS) */
    public function aiAssistant_preferences(): mixed
    {
        return $this->client->request('GET', '/api/v1/ai/assistant/preferences');
    }

    /** POST /api/v1/ai/assistant/preferences · operationId: aiAssistant_setPreferences · requires bearer JWT (tenant scoping server-side via RLS) */
    public function aiAssistant_setPreferences(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/ai/assistant/preferences', body: $body);
    }

    /** POST /api/v1/ai/assistant/public/multimodal/turn · operationId: aiAssistant_multimodalTurn · public endpoint (no bearer token required) */
    public function aiAssistant_multimodalTurn(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/ai/assistant/public/multimodal/turn', body: $body);
    }

    /** POST /api/v1/ai/assistant/public/turn · operationId: aiAssistant_publicTurn · public endpoint (no bearer token required) */
    public function aiAssistant_publicTurn(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/ai/assistant/public/turn', body: $body);
    }

    /** POST /api/v1/ai/assistant/retention/purge · operationId: aiAssistant_retentionPurge · requires bearer JWT (tenant scoping server-side via RLS) */
    public function aiAssistant_retentionPurge(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/ai/assistant/retention/purge', body: $body);
    }

    /** GET /api/v1/ai/assistant/sessions · operationId: aiAssistant_sessions · requires bearer JWT (tenant scoping server-side via RLS) */
    public function aiAssistant_sessions(): mixed
    {
        return $this->client->request('GET', '/api/v1/ai/assistant/sessions');
    }

    /** GET /api/v1/ai/assistant/sessions/{id} · operationId: aiAssistant_sessionHistory · requires bearer JWT (tenant scoping server-side via RLS) */
    public function aiAssistant_sessionHistory(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/ai/assistant/sessions/{id}', ['id' => $id]);
    }

    /** POST /api/v1/ai/assistant/sessions/{id}/messages/{messageId}/confirm · operationId: aiAssistant_confirm · requires bearer JWT (tenant scoping server-side via RLS) */
    public function aiAssistant_confirm(string $id, string $messageId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/ai/assistant/sessions/{id}/messages/{messageId}/confirm', ['id' => $id, 'messageId' => $messageId], body: $body);
    }

    /** POST /api/v1/ai/assistant/turn · operationId: aiAssistant_turn · requires bearer JWT (tenant scoping server-side via RLS) */
    public function aiAssistant_turn(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/ai/assistant/turn', body: $body);
    }

    /** GET /api/v1/aml-monitoring · operationId: amlTransactionMonitoring_get_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public function amlTransactionMonitoring_get_(): mixed
    {
        return $this->client->request('GET', '/api/v1/aml-monitoring');
    }

    /** POST /api/v1/aml-monitoring · operationId: amlTransactionMonitoring_post_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public function amlTransactionMonitoring_post_(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/aml-monitoring', body: $body);
    }

    /** GET /api/v1/aml-monitoring/{id} · operationId: amlTransactionMonitoring_get_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public function amlTransactionMonitoring_get_id(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/aml-monitoring/{id}', ['id' => $id]);
    }

    /** PATCH /api/v1/aml-monitoring/{id} · operationId: amlTransactionMonitoring_patch_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public function amlTransactionMonitoring_patch_id(string $id, array $body): mixed
    {
        return $this->client->request('PATCH', '/api/v1/aml-monitoring/{id}', ['id' => $id], body: $body);
    }

    /** DELETE /api/v1/aml-monitoring/{id} · operationId: amlTransactionMonitoring_delete_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public function amlTransactionMonitoring_delete_id(string $id): mixed
    {
        return $this->client->request('DELETE', '/api/v1/aml-monitoring/{id}', ['id' => $id]);
    }

    /** GET /api/v1/aml-monitoring/high-risk · operationId: amlTransactionMonitoring_get_high_risk · requires bearer JWT (tenant scoping server-side via RLS) */
    public function amlTransactionMonitoring_get_high_risk(): mixed
    {
        return $this->client->request('GET', '/api/v1/aml-monitoring/high-risk');
    }

    /** GET /api/v1/aml-monitoring/statistics · operationId: amlTransactionMonitoring_get_statistics · requires bearer JWT (tenant scoping server-side via RLS) */
    public function amlTransactionMonitoring_get_statistics(): mixed
    {
        return $this->client->request('GET', '/api/v1/aml-monitoring/statistics');
    }

    /** GET /api/v1/analytics/admin/events · operationId: analytics_listEvents · requires bearer JWT (tenant scoping server-side via RLS) */
    public function analytics_listEvents(): mixed
    {
        return $this->client->request('GET', '/api/v1/analytics/admin/events');
    }

    /** GET /api/v1/analytics/admin/stats · operationId: analytics_adminPlatformStats · requires bearer JWT (tenant scoping server-side via RLS) */
    public function analytics_adminPlatformStats(): mixed
    {
        return $this->client->request('GET', '/api/v1/analytics/admin/stats');
    }

    /** GET /api/v1/analytics/google-ads/config · operationId: analytics_googleAdsConfig · public endpoint (no bearer token required) */
    public function analytics_googleAdsConfig(): mixed
    {
        return $this->client->request('GET', '/api/v1/analytics/google-ads/config');
    }

    /** POST /api/v1/analytics/google-ads/conversions/claim · operationId: analytics_claimGoogleAdsConversions · requires bearer JWT (tenant scoping server-side via RLS) */
    public function analytics_claimGoogleAdsConversions(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/analytics/google-ads/conversions/claim', body: $body);
    }

    /** GET /api/v1/analytics/google-analytics/config · operationId: analytics_googleAnalyticsConfig · public endpoint (no bearer token required) */
    public function analytics_googleAnalyticsConfig(): mixed
    {
        return $this->client->request('GET', '/api/v1/analytics/google-analytics/config');
    }

    /** POST /api/v1/analytics/google-analytics/events/claim · operationId: analytics_claimGoogleAnalyticsEvents · requires bearer JWT (tenant scoping server-side via RLS) */
    public function analytics_claimGoogleAnalyticsEvents(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/analytics/google-analytics/events/claim', body: $body);
    }

    /** GET /api/v1/analytics/google-analytics/products/screen · operationId: analytics_screenGoogleAnalyticsProducts · public endpoint (no bearer token required) */
    public function analytics_screenGoogleAnalyticsProducts(): mixed
    {
        return $this->client->request('GET', '/api/v1/analytics/google-analytics/products/screen');
    }

    /** GET /api/v1/analytics/meta-pixel/config · operationId: analytics_metaPixelConfig · public endpoint (no bearer token required) */
    public function analytics_metaPixelConfig(): mixed
    {
        return $this->client->request('GET', '/api/v1/analytics/meta-pixel/config');
    }

    /** POST /api/v1/analytics/meta-pixel/conversions/claim · operationId: analytics_claimMetaPixelConversions · requires bearer JWT (tenant scoping server-side via RLS) */
    public function analytics_claimMetaPixelConversions(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/analytics/meta-pixel/conversions/claim', body: $body);
    }

    /** GET /api/v1/analytics/tiktok-pixel/config · operationId: analytics_tiktokPixelConfig · public endpoint (no bearer token required) */
    public function analytics_tiktokPixelConfig(): mixed
    {
        return $this->client->request('GET', '/api/v1/analytics/tiktok-pixel/config');
    }

    /** POST /api/v1/analytics/tiktok-pixel/conversions/claim · operationId: analytics_claimTikTokPixelConversions · requires bearer JWT (tenant scoping server-side via RLS) */
    public function analytics_claimTikTokPixelConversions(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/analytics/tiktok-pixel/conversions/claim', body: $body);
    }

    /** POST /api/v1/analytics/tiktok-pixel/diagnostics · operationId: analytics_reportTikTokPixelDiagnostics · public endpoint (no bearer token required) */
    public function analytics_reportTikTokPixelDiagnostics(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/analytics/tiktok-pixel/diagnostics', body: $body);
    }

    /** POST /api/v1/analytics/track · operationId: analytics_trackEvent · public endpoint (no bearer token required) */
    public function analytics_trackEvent(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/analytics/track', body: $body);
    }

    /** GET /api/v1/analytics/vendor/dashboard · operationId: analytics_vendorDashboard · requires bearer JWT (tenant scoping server-side via RLS) */
    public function analytics_vendorDashboard(): mixed
    {
        return $this->client->request('GET', '/api/v1/analytics/vendor/dashboard');
    }

    /** GET /api/v1/analytics/vendor/products/{productId} · operationId: analytics_productPerformance · requires bearer JWT (tenant scoping server-side via RLS) */
    public function analytics_productPerformance(string $productId): mixed
    {
        return $this->client->request('GET', '/api/v1/analytics/vendor/products/{productId}', ['productId' => $productId]);
    }

    /** GET /api/v1/animal-marketplace/analytics · operationId: animalMarketplace_getAnalytics · requires bearer JWT (tenant scoping server-side via RLS) */
    public function animalMarketplace_getAnalytics(): mixed
    {
        return $this->client->request('GET', '/api/v1/animal-marketplace/analytics');
    }

    /** POST /api/v1/animal-marketplace/assistant/search · operationId: animalMarketplace_searchAssistant · requires bearer JWT (tenant scoping server-side via RLS) */
    public function animalMarketplace_searchAssistant(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/animal-marketplace/assistant/search', body: $body);
    }

    /** GET /api/v1/animal-marketplace/listings · operationId: animalMarketplace_listAnimalListings · requires bearer JWT (tenant scoping server-side via RLS) */
    public function animalMarketplace_listAnimalListings(): mixed
    {
        return $this->client->request('GET', '/api/v1/animal-marketplace/listings');
    }

    /** GET /api/v1/animal-marketplace/listings/{productId} · operationId: animalMarketplace_getAnimalListing · requires bearer JWT (tenant scoping server-side via RLS) */
    public function animalMarketplace_getAnimalListing(string $productId): mixed
    {
        return $this->client->request('GET', '/api/v1/animal-marketplace/listings/{productId}', ['productId' => $productId]);
    }

    /** POST /api/v1/animal-marketplace/listings/{productId}/review · operationId: animalMarketplace_reviewListing · requires bearer JWT (tenant scoping server-side via RLS) */
    public function animalMarketplace_reviewListing(string $productId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/animal-marketplace/listings/{productId}/review', ['productId' => $productId], body: $body);
    }

    /** POST /api/v1/animal-marketplace/orders/{orderId}/fulfillment · operationId: animalMarketplace_updateFulfillment · requires bearer JWT (tenant scoping server-side via RLS) */
    public function animalMarketplace_updateFulfillment(string $orderId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/animal-marketplace/orders/{orderId}/fulfillment', ['orderId' => $orderId], body: $body);
    }

    /** GET /api/v1/animal-marketplace/policy · operationId: animalMarketplace_getPolicy · requires bearer JWT (tenant scoping server-side via RLS) */
    public function animalMarketplace_getPolicy(): mixed
    {
        return $this->client->request('GET', '/api/v1/animal-marketplace/policy');
    }

    /** PUT /api/v1/animal-marketplace/policy · operationId: animalMarketplace_upsertPolicy · requires bearer JWT (tenant scoping server-side via RLS) */
    public function animalMarketplace_upsertPolicy(array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/animal-marketplace/policy', body: $body);
    }

    /** POST /api/v1/animal-marketplace/products/{productId}/listing · operationId: animalMarketplace_createAnimalListing · requires bearer JWT (tenant scoping server-side via RLS) */
    public function animalMarketplace_createAnimalListing(string $productId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/animal-marketplace/products/{productId}/listing', ['productId' => $productId], body: $body);
    }

    /** POST /api/v1/animal-marketplace/sellers/{vendorId}/review · operationId: animalMarketplace_reviewSeller · requires bearer JWT (tenant scoping server-side via RLS) */
    public function animalMarketplace_reviewSeller(string $vendorId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/animal-marketplace/sellers/{vendorId}/review', ['vendorId' => $vendorId], body: $body);
    }

    /** POST /api/v1/animal-marketplace/sellers/apply · operationId: animalMarketplace_applySeller · requires bearer JWT (tenant scoping server-side via RLS) */
    public function animalMarketplace_applySeller(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/animal-marketplace/sellers/apply', body: $body);
    }

    /** GET /api/v1/animal-marketplace/sellers/me · operationId: animalMarketplace_getMyEligibility · requires bearer JWT (tenant scoping server-side via RLS) */
    public function animalMarketplace_getMyEligibility(): mixed
    {
        return $this->client->request('GET', '/api/v1/animal-marketplace/sellers/me');
    }

    /** GET /api/v1/announcements · operationId: announcement_list · requires bearer JWT (tenant scoping server-side via RLS) */
    public function announcement_list(): mixed
    {
        return $this->client->request('GET', '/api/v1/announcements');
    }

    /** POST /api/v1/announcements · operationId: announcement_create_2 · requires bearer JWT (tenant scoping server-side via RLS) */
    public function announcement_create_2(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/announcements', body: $body);
    }

    /** PUT /api/v1/announcements/{id} · operationId: announcement_update · requires bearer JWT (tenant scoping server-side via RLS) */
    public function announcement_update(string $id, array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/announcements/{id}', ['id' => $id], body: $body);
    }

    /** GET /api/v1/announcements/{id}/analytics · operationId: announcement_analytics · requires bearer JWT (tenant scoping server-side via RLS) */
    public function announcement_analytics(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/announcements/{id}/analytics', ['id' => $id]);
    }

    /** POST /api/v1/announcements/{id}/click · operationId: announcement_click · requires bearer JWT (tenant scoping server-side via RLS) */
    public function announcement_click(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/announcements/{id}/click', ['id' => $id], body: $body);
    }

    /** POST /api/v1/announcements/{id}/dismiss · operationId: announcement_dismiss · requires bearer JWT (tenant scoping server-side via RLS) */
    public function announcement_dismiss(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/announcements/{id}/dismiss', ['id' => $id], body: $body);
    }

    /** POST /api/v1/announcements/{id}/dispatch · operationId: announcement_dispatch · requires bearer JWT (tenant scoping server-side via RLS) */
    public function announcement_dispatch(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/announcements/{id}/dispatch', ['id' => $id], body: $body);
    }

    /** POST /api/v1/announcements/{id}/impression · operationId: announcement_impression · requires bearer JWT (tenant scoping server-side via RLS) */
    public function announcement_impression(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/announcements/{id}/impression', ['id' => $id], body: $body);
    }

    /** GET /api/v1/announcements/{id}/preview · operationId: announcement_preview · requires bearer JWT (tenant scoping server-side via RLS) */
    public function announcement_preview(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/announcements/{id}/preview', ['id' => $id]);
    }

    /** POST /api/v1/announcements/{id}/status · operationId: announcement_setStatus · requires bearer JWT (tenant scoping server-side via RLS) */
    public function announcement_setStatus(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/announcements/{id}/status', ['id' => $id], body: $body);
    }

    /** GET /api/v1/announcements/bar · operationId: announcement_bar · requires bearer JWT (tenant scoping server-side via RLS) */
    public function announcement_bar(): mixed
    {
        return $this->client->request('GET', '/api/v1/announcements/bar');
    }

    /** GET /api/v1/announcements/campaigns/{campaign}/analytics · operationId: announcement_campaignAnalytics · requires bearer JWT (tenant scoping server-side via RLS) */
    public function announcement_campaignAnalytics(string $campaign): mixed
    {
        return $this->client->request('GET', '/api/v1/announcements/campaigns/{campaign}/analytics', ['campaign' => $campaign]);
    }

    /** POST /api/v1/announcements/click · operationId: announcement_campaignClick · requires bearer JWT (tenant scoping server-side via RLS) */
    public function announcement_campaignClick(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/announcements/click', body: $body);
    }

    /** POST /api/v1/announcements/vendors/me · operationId: announcement_create · requires bearer JWT (tenant scoping server-side via RLS) */
    public function announcement_create(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/announcements/vendors/me', body: $body);
    }

    /** GET /api/v1/anomaly-detection · operationId: anomalyDetection_get_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public function anomalyDetection_get_(): mixed
    {
        return $this->client->request('GET', '/api/v1/anomaly-detection');
    }

    /** POST /api/v1/anomaly-detection · operationId: anomalyDetection_post_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public function anomalyDetection_post_(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/anomaly-detection', body: $body);
    }

    /** GET /api/v1/anomaly-detection/{id} · operationId: anomalyDetection_get_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public function anomalyDetection_get_id(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/anomaly-detection/{id}', ['id' => $id]);
    }

    /** PATCH /api/v1/anomaly-detection/{id} · operationId: anomalyDetection_patch_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public function anomalyDetection_patch_id(string $id, array $body): mixed
    {
        return $this->client->request('PATCH', '/api/v1/anomaly-detection/{id}', ['id' => $id], body: $body);
    }

    /** DELETE /api/v1/anomaly-detection/{id} · operationId: anomalyDetection_delete_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public function anomalyDetection_delete_id(string $id): mixed
    {
        return $this->client->request('DELETE', '/api/v1/anomaly-detection/{id}', ['id' => $id]);
    }

    /** POST /api/v1/anomaly-detection/{id}/false-positive · operationId: anomalyDetection_post_id_false_positive · requires bearer JWT (tenant scoping server-side via RLS) */
    public function anomalyDetection_post_id_false_positive(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/anomaly-detection/{id}/false-positive', ['id' => $id], body: $body);
    }

    /** POST /api/v1/anomaly-detection/{id}/resolve · operationId: anomalyDetection_post_id_resolve · requires bearer JWT (tenant scoping server-side via RLS) */
    public function anomalyDetection_post_id_resolve(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/anomaly-detection/{id}/resolve', ['id' => $id], body: $body);
    }

    /** GET /api/v1/anomaly-detection/high-severity · operationId: anomalyDetection_get_high_severity · requires bearer JWT (tenant scoping server-side via RLS) */
    public function anomalyDetection_get_high_severity(): mixed
    {
        return $this->client->request('GET', '/api/v1/anomaly-detection/high-severity');
    }

    /** GET /api/v1/anomaly-detection/statistics · operationId: anomalyDetection_get_statistics · requires bearer JWT (tenant scoping server-side via RLS) */
    public function anomalyDetection_get_statistics(): mixed
    {
        return $this->client->request('GET', '/api/v1/anomaly-detection/statistics');
    }

    /** GET /api/v1/api-gateways · operationId: apiGateway_get_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public function apiGateway_get_(): mixed
    {
        return $this->client->request('GET', '/api/v1/api-gateways');
    }

    /** POST /api/v1/api-gateways · operationId: apiGateway_post_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public function apiGateway_post_(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/api-gateways', body: $body);
    }

    /** GET /api/v1/api-gateways/{id} · operationId: apiGateway_get_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public function apiGateway_get_id(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/api-gateways/{id}', ['id' => $id]);
    }

    /** PATCH /api/v1/api-gateways/{id} · operationId: apiGateway_patch_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public function apiGateway_patch_id(string $id, array $body): mixed
    {
        return $this->client->request('PATCH', '/api/v1/api-gateways/{id}', ['id' => $id], body: $body);
    }

    /** DELETE /api/v1/api-gateways/{id} · operationId: apiGateway_delete_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public function apiGateway_delete_id(string $id): mixed
    {
        return $this->client->request('DELETE', '/api/v1/api-gateways/{id}', ['id' => $id]);
    }

    /** GET /api/v1/api-keys · operationId: apiKey_get_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public function apiKey_get_(): mixed
    {
        return $this->client->request('GET', '/api/v1/api-keys');
    }

    /** POST /api/v1/api-keys · operationId: apiKey_post_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public function apiKey_post_(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/api-keys', body: $body);
    }

    /** GET /api/v1/api-keys/{id} · operationId: apiKey_get_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public function apiKey_get_id(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/api-keys/{id}', ['id' => $id]);
    }

    /** PATCH /api/v1/api-keys/{id} · operationId: apiKey_patch_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public function apiKey_patch_id(string $id, array $body): mixed
    {
        return $this->client->request('PATCH', '/api/v1/api-keys/{id}', ['id' => $id], body: $body);
    }

    /** DELETE /api/v1/api-keys/{id} · operationId: apiKey_delete_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public function apiKey_delete_id(string $id): mixed
    {
        return $this->client->request('DELETE', '/api/v1/api-keys/{id}', ['id' => $id]);
    }

    /** GET /api/v1/api-keys/prefix/{keyPrefix} · operationId: apiKey_get_prefix_keyPrefix · requires bearer JWT (tenant scoping server-side via RLS) */
    public function apiKey_get_prefix_keyPrefix(string $keyPrefix): mixed
    {
        return $this->client->request('GET', '/api/v1/api-keys/prefix/{keyPrefix}', ['keyPrefix' => $keyPrefix]);
    }

    /** GET /api/v1/api-lifecycles · operationId: apiLifecycle_get_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public function apiLifecycle_get_(): mixed
    {
        return $this->client->request('GET', '/api/v1/api-lifecycles');
    }

    /** POST /api/v1/api-lifecycles · operationId: apiLifecycle_post_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public function apiLifecycle_post_(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/api-lifecycles', body: $body);
    }

    /** GET /api/v1/api-lifecycles/{id} · operationId: apiLifecycle_get_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public function apiLifecycle_get_id(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/api-lifecycles/{id}', ['id' => $id]);
    }

    /** PATCH /api/v1/api-lifecycles/{id} · operationId: apiLifecycle_patch_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public function apiLifecycle_patch_id(string $id, array $body): mixed
    {
        return $this->client->request('PATCH', '/api/v1/api-lifecycles/{id}', ['id' => $id], body: $body);
    }

    /** DELETE /api/v1/api-lifecycles/{id} · operationId: apiLifecycle_delete_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public function apiLifecycle_delete_id(string $id): mixed
    {
        return $this->client->request('DELETE', '/api/v1/api-lifecycles/{id}', ['id' => $id]);
    }

    /** GET /api/v1/api-lifecycles/api/{apiId}/version/{version} · operationId: apiLifecycle_get_api_apiId_version_version · requires bearer JWT (tenant scoping server-side via RLS) */
    public function apiLifecycle_get_api_apiId_version_version(string $apiId, string $version): mixed
    {
        return $this->client->request('GET', '/api/v1/api-lifecycles/api/{apiId}/version/{version}', ['apiId' => $apiId, 'version' => $version]);
    }

    /** GET /api/v1/api-marketplaces · operationId: apiMarketplace_get_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public function apiMarketplace_get_(): mixed
    {
        return $this->client->request('GET', '/api/v1/api-marketplaces');
    }

    /** POST /api/v1/api-marketplaces · operationId: apiMarketplace_post_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public function apiMarketplace_post_(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/api-marketplaces', body: $body);
    }

    /** GET /api/v1/api-marketplaces/{id} · operationId: apiMarketplace_get_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public function apiMarketplace_get_id(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/api-marketplaces/{id}', ['id' => $id]);
    }

    /** PATCH /api/v1/api-marketplaces/{id} · operationId: apiMarketplace_patch_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public function apiMarketplace_patch_id(string $id, array $body): mixed
    {
        return $this->client->request('PATCH', '/api/v1/api-marketplaces/{id}', ['id' => $id], body: $body);
    }

    /** DELETE /api/v1/api-marketplaces/{id} · operationId: apiMarketplace_delete_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public function apiMarketplace_delete_id(string $id): mixed
    {
        return $this->client->request('DELETE', '/api/v1/api-marketplaces/{id}', ['id' => $id]);
    }

    /** GET /api/v1/api-marketplaces/api/{apiId} · operationId: apiMarketplace_get_api_apiId · requires bearer JWT (tenant scoping server-side via RLS) */
    public function apiMarketplace_get_api_apiId(string $apiId): mixed
    {
        return $this->client->request('GET', '/api/v1/api-marketplaces/api/{apiId}', ['apiId' => $apiId]);
    }

    /** GET /api/v1/api-monetization · operationId: apiMonetization_get_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public function apiMonetization_get_(): mixed
    {
        return $this->client->request('GET', '/api/v1/api-monetization');
    }

    /** POST /api/v1/api-monetization · operationId: apiMonetization_post_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public function apiMonetization_post_(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/api-monetization', body: $body);
    }

    /** GET /api/v1/api-monetization/{id} · operationId: apiMonetization_get_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public function apiMonetization_get_id(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/api-monetization/{id}', ['id' => $id]);
    }

    /** PATCH /api/v1/api-monetization/{id} · operationId: apiMonetization_patch_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public function apiMonetization_patch_id(string $id, array $body): mixed
    {
        return $this->client->request('PATCH', '/api/v1/api-monetization/{id}', ['id' => $id], body: $body);
    }

    /** DELETE /api/v1/api-monetization/{id} · operationId: apiMonetization_delete_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public function apiMonetization_delete_id(string $id): mixed
    {
        return $this->client->request('DELETE', '/api/v1/api-monetization/{id}', ['id' => $id]);
    }

    /** GET /api/v1/api-monetization/api/{apiId} · operationId: apiMonetization_get_api_apiId · requires bearer JWT (tenant scoping server-side via RLS) */
    public function apiMonetization_get_api_apiId(string $apiId): mixed
    {
        return $this->client->request('GET', '/api/v1/api-monetization/api/{apiId}', ['apiId' => $apiId]);
    }

    /** GET /api/v1/app-permissions · operationId: appPermission_get_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public function appPermission_get_(): mixed
    {
        return $this->client->request('GET', '/api/v1/app-permissions');
    }

    /** POST /api/v1/app-permissions · operationId: appPermission_post_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public function appPermission_post_(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/app-permissions', body: $body);
    }

    /** GET /api/v1/app-permissions/{id} · operationId: appPermission_get_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public function appPermission_get_id(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/app-permissions/{id}', ['id' => $id]);
    }

    /** PATCH /api/v1/app-permissions/{id} · operationId: appPermission_patch_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public function appPermission_patch_id(string $id, array $body): mixed
    {
        return $this->client->request('PATCH', '/api/v1/app-permissions/{id}', ['id' => $id], body: $body);
    }

    /** DELETE /api/v1/app-permissions/{id} · operationId: appPermission_delete_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public function appPermission_delete_id(string $id): mixed
    {
        return $this->client->request('DELETE', '/api/v1/app-permissions/{id}', ['id' => $id]);
    }

    /** GET /api/v1/app-permissions/app/{appId}/permission/{permission} · operationId: appPermission_get_app_appId_permission_permission · requires bearer JWT (tenant scoping server-side via RLS) */
    public function appPermission_get_app_appId_permission_permission(string $appId, string $permission): mixed
    {
        return $this->client->request('GET', '/api/v1/app-permissions/app/{appId}/permission/{permission}', ['appId' => $appId, 'permission' => $permission]);
    }

    /** GET /api/v1/app-reviews · operationId: appReview_get_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public function appReview_get_(): mixed
    {
        return $this->client->request('GET', '/api/v1/app-reviews');
    }

    /** POST /api/v1/app-reviews · operationId: appReview_post_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public function appReview_post_(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/app-reviews', body: $body);
    }

    /** GET /api/v1/app-reviews/{id} · operationId: appReview_get_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public function appReview_get_id(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/app-reviews/{id}', ['id' => $id]);
    }

    /** PATCH /api/v1/app-reviews/{id} · operationId: appReview_patch_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public function appReview_patch_id(string $id, array $body): mixed
    {
        return $this->client->request('PATCH', '/api/v1/app-reviews/{id}', ['id' => $id], body: $body);
    }

    /** DELETE /api/v1/app-reviews/{id} · operationId: appReview_delete_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public function appReview_delete_id(string $id): mixed
    {
        return $this->client->request('DELETE', '/api/v1/app-reviews/{id}', ['id' => $id]);
    }

    /** GET /api/v1/app-reviews/app/{appId}/average-rating · operationId: appReview_get_app_appId_average_rating · requires bearer JWT (tenant scoping server-side via RLS) */
    public function appReview_get_app_appId_average_rating(string $appId): mixed
    {
        return $this->client->request('GET', '/api/v1/app-reviews/app/{appId}/average-rating', ['appId' => $appId]);
    }

    /** GET /api/v1/app-reviews/app/{appId}/user/{userId} · operationId: appReview_get_app_appId_user_userId · requires bearer JWT (tenant scoping server-side via RLS) */
    public function appReview_get_app_appId_user_userId(string $appId, string $userId): mixed
    {
        return $this->client->request('GET', '/api/v1/app-reviews/app/{appId}/user/{userId}', ['appId' => $appId, 'userId' => $userId]);
    }

    /** GET /api/v1/app-store-apps · operationId: appStoreApp_get_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public function appStoreApp_get_(): mixed
    {
        return $this->client->request('GET', '/api/v1/app-store-apps');
    }

    /** POST /api/v1/app-store-apps · operationId: appStoreApp_post_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public function appStoreApp_post_(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/app-store-apps', body: $body);
    }

    /** GET /api/v1/app-store-apps/{id} · operationId: appStoreApp_get_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public function appStoreApp_get_id(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/app-store-apps/{id}', ['id' => $id]);
    }

    /** PATCH /api/v1/app-store-apps/{id} · operationId: appStoreApp_patch_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public function appStoreApp_patch_id(string $id, array $body): mixed
    {
        return $this->client->request('PATCH', '/api/v1/app-store-apps/{id}', ['id' => $id], body: $body);
    }

    /** DELETE /api/v1/app-store-apps/{id} · operationId: appStoreApp_delete_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public function appStoreApp_delete_id(string $id): mixed
    {
        return $this->client->request('DELETE', '/api/v1/app-store-apps/{id}', ['id' => $id]);
    }

    /** POST /api/v1/app-store-apps/{id}/increment-installs · operationId: appStoreApp_post_id_increment_installs · requires bearer JWT (tenant scoping server-side via RLS) */
    public function appStoreApp_post_id_increment_installs(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/app-store-apps/{id}/increment-installs', ['id' => $id], body: $body);
    }

    /** GET /api/v1/app-store-apps/slug/{slug} · operationId: appStoreApp_get_slug_slug · requires bearer JWT (tenant scoping server-side via RLS) */
    public function appStoreApp_get_slug_slug(string $slug): mixed
    {
        return $this->client->request('GET', '/api/v1/app-store-apps/slug/{slug}', ['slug' => $slug]);
    }

    /** GET /api/v1/app-store-versions · operationId: appStoreVersion_get_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public function appStoreVersion_get_(): mixed
    {
        return $this->client->request('GET', '/api/v1/app-store-versions');
    }

    /** POST /api/v1/app-store-versions · operationId: appStoreVersion_post_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public function appStoreVersion_post_(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/app-store-versions', body: $body);
    }

    /** GET /api/v1/app-store-versions/{id} · operationId: appStoreVersion_get_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public function appStoreVersion_get_id(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/app-store-versions/{id}', ['id' => $id]);
    }

    /** PATCH /api/v1/app-store-versions/{id} · operationId: appStoreVersion_patch_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public function appStoreVersion_patch_id(string $id, array $body): mixed
    {
        return $this->client->request('PATCH', '/api/v1/app-store-versions/{id}', ['id' => $id], body: $body);
    }

    /** DELETE /api/v1/app-store-versions/{id} · operationId: appStoreVersion_delete_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public function appStoreVersion_delete_id(string $id): mixed
    {
        return $this->client->request('DELETE', '/api/v1/app-store-versions/{id}', ['id' => $id]);
    }

    /** GET /api/v1/app-store-versions/app/{appId}/latest · operationId: appStoreVersion_get_app_appId_latest · requires bearer JWT (tenant scoping server-side via RLS) */
    public function appStoreVersion_get_app_appId_latest(string $appId): mixed
    {
        return $this->client->request('GET', '/api/v1/app-store-versions/app/{appId}/latest', ['appId' => $appId]);
    }

    /** GET /api/v1/app-store-versions/app/{appId}/version/{version} · operationId: appStoreVersion_get_app_appId_version_version · requires bearer JWT (tenant scoping server-side via RLS) */
    public function appStoreVersion_get_app_appId_version_version(string $appId, string $version): mixed
    {
        return $this->client->request('GET', '/api/v1/app-store-versions/app/{appId}/version/{version}', ['appId' => $appId, 'version' => $version]);
    }

    /** GET /api/v1/app-store/apps · operationId: appStore_listApps · requires bearer JWT (tenant scoping server-side via RLS) */
    public function appStore_listApps(): mixed
    {
        return $this->client->request('GET', '/api/v1/app-store/apps');
    }

    /** POST /api/v1/app-store/apps · operationId: appStore_createApp · requires bearer JWT (tenant scoping server-side via RLS) */
    public function appStore_createApp(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/app-store/apps', body: $body);
    }

    /** POST /api/v1/app-store/apps/{id}/install · operationId: appStore_installApp · requires bearer JWT (tenant scoping server-side via RLS) */
    public function appStore_installApp(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/app-store/apps/{id}/install', ['id' => $id], body: $body);
    }

    /** POST /api/v1/app-store/apps/{id}/reviews · operationId: appStore_addReview · requires bearer JWT (tenant scoping server-side via RLS) */
    public function appStore_addReview(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/app-store/apps/{id}/reviews', ['id' => $id], body: $body);
    }

    /** POST /api/v1/app-store/apps/{id}/versions · operationId: appStore_createVersion · requires bearer JWT (tenant scoping server-side via RLS) */
    public function appStore_createVersion(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/app-store/apps/{id}/versions', ['id' => $id], body: $body);
    }

    /** GET /api/v1/applause/{targetType}/{targetId} · operationId: applause_getApplauseState · public endpoint (no bearer token required) */
    public function applause_getApplauseState(string $targetType, string $targetId): mixed
    {
        return $this->client->request('GET', '/api/v1/applause/{targetType}/{targetId}', ['targetType' => $targetType, 'targetId' => $targetId]);
    }

    /** POST /api/v1/applause/{targetType}/{targetId} · operationId: applause_applyApplause · requires bearer JWT (tenant scoping server-side via RLS) */
    public function applause_applyApplause(string $targetType, string $targetId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/applause/{targetType}/{targetId}', ['targetType' => $targetType, 'targetId' => $targetId], body: $body);
    }

    /** PUT /api/v1/applause/{targetType}/{targetId}/enabled · operationId: applause_put_targetType_targetId_enabled · requires bearer JWT (tenant scoping server-side via RLS) */
    public function applause_put_targetType_targetId_enabled(string $targetType, string $targetId, array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/applause/{targetType}/{targetId}/enabled', ['targetType' => $targetType, 'targetId' => $targetId], body: $body);
    }

    /** GET /api/v1/applause/admin/suspicious · operationId: applause_get_admin_suspicious · requires bearer JWT (tenant scoping server-side via RLS) */
    public function applause_get_admin_suspicious(): mixed
    {
        return $this->client->request('GET', '/api/v1/applause/admin/suspicious');
    }

    /** GET /api/v1/applause/vendor/stats · operationId: applause_vendorApplauseStats · requires bearer JWT (tenant scoping server-side via RLS) */
    public function applause_vendorApplauseStats(): mixed
    {
        return $this->client->request('GET', '/api/v1/applause/vendor/stats');
    }

    /** POST /api/v1/appointments/{id}/cancel · operationId: appointment_cancel · requires bearer JWT (tenant scoping server-side via RLS) */
    public function appointment_cancel(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/appointments/{id}/cancel', ['id' => $id], body: $body);
    }

    /** POST /api/v1/appointments/{id}/reschedule · operationId: appointment_reschedule · requires bearer JWT (tenant scoping server-side via RLS) */
    public function appointment_reschedule(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/appointments/{id}/reschedule', ['id' => $id], body: $body);
    }

    /** POST /api/v1/appointments/{productId}/book · operationId: appointment_book · requires bearer JWT (tenant scoping server-side via RLS) */
    public function appointment_book(string $productId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/appointments/{productId}/book', ['productId' => $productId], body: $body);
    }

    /** GET /api/v1/appointments/my/upcoming · operationId: appointment_upcoming · requires bearer JWT (tenant scoping server-side via RLS) */
    public function appointment_upcoming(): mixed
    {
        return $this->client->request('GET', '/api/v1/appointments/my/upcoming');
    }

    /** GET /api/v1/appointments/vendor · operationId: appointment_listVendor · requires bearer JWT (tenant scoping server-side via RLS) */
    public function appointment_listVendor(): mixed
    {
        return $this->client->request('GET', '/api/v1/appointments/vendor');
    }

    /** GET /api/v1/appointments/vendor/{productId} · operationId: appointment_listVendor_2 · requires bearer JWT (tenant scoping server-side via RLS) */
    public function appointment_listVendor_2(string $productId): mixed
    {
        return $this->client->request('GET', '/api/v1/appointments/vendor/{productId}', ['productId' => $productId]);
    }

    /** GET /api/v1/architecture-decisions · operationId: architectureDecision_get_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public function architectureDecision_get_(): mixed
    {
        return $this->client->request('GET', '/api/v1/architecture-decisions');
    }

    /** POST /api/v1/architecture-decisions · operationId: architectureDecision_post_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public function architectureDecision_post_(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/architecture-decisions', body: $body);
    }

    /** GET /api/v1/architecture-decisions/{id} · operationId: architectureDecision_get_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public function architectureDecision_get_id(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/architecture-decisions/{id}', ['id' => $id]);
    }

    /** PATCH /api/v1/architecture-decisions/{id} · operationId: architectureDecision_patch_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public function architectureDecision_patch_id(string $id, array $body): mixed
    {
        return $this->client->request('PATCH', '/api/v1/architecture-decisions/{id}', ['id' => $id], body: $body);
    }

    /** DELETE /api/v1/architecture-decisions/{id} · operationId: architectureDecision_delete_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public function architectureDecision_delete_id(string $id): mixed
    {
        return $this->client->request('DELETE', '/api/v1/architecture-decisions/{id}', ['id' => $id]);
    }

    /** GET /api/v1/assessment-results · operationId: assessmentResult_get_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public function assessmentResult_get_(): mixed
    {
        return $this->client->request('GET', '/api/v1/assessment-results');
    }

    /** POST /api/v1/assessment-results · operationId: assessmentResult_post_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public function assessmentResult_post_(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/assessment-results', body: $body);
    }

    /** GET /api/v1/assessment-results/{id} · operationId: assessmentResult_get_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public function assessmentResult_get_id(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/assessment-results/{id}', ['id' => $id]);
    }

    /** PATCH /api/v1/assessment-results/{id} · operationId: assessmentResult_patch_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public function assessmentResult_patch_id(string $id, array $body): mixed
    {
        return $this->client->request('PATCH', '/api/v1/assessment-results/{id}', ['id' => $id], body: $body);
    }

    /** DELETE /api/v1/assessment-results/{id} · operationId: assessmentResult_delete_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public function assessmentResult_delete_id(string $id): mixed
    {
        return $this->client->request('DELETE', '/api/v1/assessment-results/{id}', ['id' => $id]);
    }

    /** GET /api/v1/assessment-results/assessment/{assessmentId}/user/{userId} · operationId: assessmentResult_get_assessment_assessmentId_user_userId · requires bearer JWT (tenant scoping server-side via RLS) */
    public function assessmentResult_get_assessment_assessmentId_user_userId(string $assessmentId, string $userId): mixed
    {
        return $this->client->request('GET', '/api/v1/assessment-results/assessment/{assessmentId}/user/{userId}', ['assessmentId' => $assessmentId, 'userId' => $userId]);
    }

    /** GET /api/v1/assessments · operationId: assessment_get_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public function assessment_get_(): mixed
    {
        return $this->client->request('GET', '/api/v1/assessments');
    }

    /** POST /api/v1/assessments · operationId: assessment_post_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public function assessment_post_(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/assessments', body: $body);
    }

    /** GET /api/v1/assessments/{id} · operationId: assessment_get_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public function assessment_get_id(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/assessments/{id}', ['id' => $id]);
    }

    /** PATCH /api/v1/assessments/{id} · operationId: assessment_patch_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public function assessment_patch_id(string $id, array $body): mixed
    {
        return $this->client->request('PATCH', '/api/v1/assessments/{id}', ['id' => $id], body: $body);
    }

    /** DELETE /api/v1/assessments/{id} · operationId: assessment_delete_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public function assessment_delete_id(string $id): mixed
    {
        return $this->client->request('DELETE', '/api/v1/assessments/{id}', ['id' => $id]);
    }

    /** GET /api/v1/asset-assignments · operationId: assetAssignment_get_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public function assetAssignment_get_(): mixed
    {
        return $this->client->request('GET', '/api/v1/asset-assignments');
    }

    /** POST /api/v1/asset-assignments · operationId: assetAssignment_post_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public function assetAssignment_post_(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/asset-assignments', body: $body);
    }

    /** GET /api/v1/asset-assignments/{id} · operationId: assetAssignment_get_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public function assetAssignment_get_id(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/asset-assignments/{id}', ['id' => $id]);
    }

    /** PATCH /api/v1/asset-assignments/{id} · operationId: assetAssignment_patch_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public function assetAssignment_patch_id(string $id, array $body): mixed
    {
        return $this->client->request('PATCH', '/api/v1/asset-assignments/{id}', ['id' => $id], body: $body);
    }

    /** DELETE /api/v1/asset-assignments/{id} · operationId: assetAssignment_delete_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public function assetAssignment_delete_id(string $id): mixed
    {
        return $this->client->request('DELETE', '/api/v1/asset-assignments/{id}', ['id' => $id]);
    }

    /** POST /api/v1/asset-assignments/{id}/return · operationId: assetAssignment_post_id_return · requires bearer JWT (tenant scoping server-side via RLS) */
    public function assetAssignment_post_id_return(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/asset-assignments/{id}/return', ['id' => $id], body: $body);
    }

    /** GET /api/v1/asset-assignments/asset/{assetId}/current · operationId: assetAssignment_get_asset_assetId_current · requires bearer JWT (tenant scoping server-side via RLS) */
    public function assetAssignment_get_asset_assetId_current(string $assetId): mixed
    {
        return $this->client->request('GET', '/api/v1/asset-assignments/asset/{assetId}/current', ['assetId' => $assetId]);
    }

    /** GET /api/v1/asset-audits · operationId: assetAudit_get_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public function assetAudit_get_(): mixed
    {
        return $this->client->request('GET', '/api/v1/asset-audits');
    }

    /** POST /api/v1/asset-audits · operationId: assetAudit_post_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public function assetAudit_post_(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/asset-audits', body: $body);
    }

    /** GET /api/v1/asset-audits/{id} · operationId: assetAudit_get_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public function assetAudit_get_id(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/asset-audits/{id}', ['id' => $id]);
    }

    /** PATCH /api/v1/asset-audits/{id} · operationId: assetAudit_patch_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public function assetAudit_patch_id(string $id, array $body): mixed
    {
        return $this->client->request('PATCH', '/api/v1/asset-audits/{id}', ['id' => $id], body: $body);
    }

    /** DELETE /api/v1/asset-audits/{id} · operationId: assetAudit_delete_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public function assetAudit_delete_id(string $id): mixed
    {
        return $this->client->request('DELETE', '/api/v1/asset-audits/{id}', ['id' => $id]);
    }

    /** POST /api/v1/asset-audits/{id}/close · operationId: assetAudit_post_id_close · requires bearer JWT (tenant scoping server-side via RLS) */
    public function assetAudit_post_id_close(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/asset-audits/{id}/close', ['id' => $id], body: $body);
    }

    /** GET /api/v1/asset-audits/asset/{assetId}/latest · operationId: assetAudit_get_asset_assetId_latest · requires bearer JWT (tenant scoping server-side via RLS) */
    public function assetAudit_get_asset_assetId_latest(string $assetId): mixed
    {
        return $this->client->request('GET', '/api/v1/asset-audits/asset/{assetId}/latest', ['assetId' => $assetId]);
    }

    /** GET /api/v1/asset-depreciation · operationId: assetDepreciation_get_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public function assetDepreciation_get_(): mixed
    {
        return $this->client->request('GET', '/api/v1/asset-depreciation');
    }

    /** POST /api/v1/asset-depreciation · operationId: assetDepreciation_post_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public function assetDepreciation_post_(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/asset-depreciation', body: $body);
    }

    /** GET /api/v1/asset-depreciation/{id} · operationId: assetDepreciation_get_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public function assetDepreciation_get_id(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/asset-depreciation/{id}', ['id' => $id]);
    }

    /** PATCH /api/v1/asset-depreciation/{id} · operationId: assetDepreciation_patch_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public function assetDepreciation_patch_id(string $id, array $body): mixed
    {
        return $this->client->request('PATCH', '/api/v1/asset-depreciation/{id}', ['id' => $id], body: $body);
    }

    /** DELETE /api/v1/asset-depreciation/{id} · operationId: assetDepreciation_delete_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public function assetDepreciation_delete_id(string $id): mixed
    {
        return $this->client->request('DELETE', '/api/v1/asset-depreciation/{id}', ['id' => $id]);
    }

    /** GET /api/v1/asset-depreciation/asset/{assetId}/history · operationId: assetDepreciation_get_asset_assetId_history · requires bearer JWT (tenant scoping server-side via RLS) */
    public function assetDepreciation_get_asset_assetId_history(string $assetId): mixed
    {
        return $this->client->request('GET', '/api/v1/asset-depreciation/asset/{assetId}/history', ['assetId' => $assetId]);
    }

    /** GET /api/v1/asset-depreciation/asset/{assetId}/period/{period} · operationId: assetDepreciation_get_asset_assetId_period_period · requires bearer JWT (tenant scoping server-side via RLS) */
    public function assetDepreciation_get_asset_assetId_period_period(string $assetId, string $period): mixed
    {
        return $this->client->request('GET', '/api/v1/asset-depreciation/asset/{assetId}/period/{period}', ['assetId' => $assetId, 'period' => $period]);
    }

    /** GET /api/v1/asset-depreciation/asset/{assetId}/total · operationId: assetDepreciation_get_asset_assetId_total · requires bearer JWT (tenant scoping server-side via RLS) */
    public function assetDepreciation_get_asset_assetId_total(string $assetId): mixed
    {
        return $this->client->request('GET', '/api/v1/asset-depreciation/asset/{assetId}/total', ['assetId' => $assetId]);
    }

    /** GET /api/v1/asset-maintenance · operationId: assetMaintenance_get_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public function assetMaintenance_get_(): mixed
    {
        return $this->client->request('GET', '/api/v1/asset-maintenance');
    }

    /** POST /api/v1/asset-maintenance · operationId: assetMaintenance_post_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public function assetMaintenance_post_(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/asset-maintenance', body: $body);
    }

    /** GET /api/v1/asset-maintenance/{id} · operationId: assetMaintenance_get_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public function assetMaintenance_get_id(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/asset-maintenance/{id}', ['id' => $id]);
    }

    /** PATCH /api/v1/asset-maintenance/{id} · operationId: assetMaintenance_patch_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public function assetMaintenance_patch_id(string $id, array $body): mixed
    {
        return $this->client->request('PATCH', '/api/v1/asset-maintenance/{id}', ['id' => $id], body: $body);
    }

    /** DELETE /api/v1/asset-maintenance/{id} · operationId: assetMaintenance_delete_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public function assetMaintenance_delete_id(string $id): mixed
    {
        return $this->client->request('DELETE', '/api/v1/asset-maintenance/{id}', ['id' => $id]);
    }

    /** POST /api/v1/asset-maintenance/{id}/complete · operationId: assetMaintenance_post_id_complete · requires bearer JWT (tenant scoping server-side via RLS) */
    public function assetMaintenance_post_id_complete(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/asset-maintenance/{id}/complete', ['id' => $id], body: $body);
    }

    /** POST /api/v1/asset-maintenance/{id}/start · operationId: assetMaintenance_post_id_start · requires bearer JWT (tenant scoping server-side via RLS) */
    public function assetMaintenance_post_id_start(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/asset-maintenance/{id}/start', ['id' => $id], body: $body);
    }

    /** GET /api/v1/asset-maintenance/overdue · operationId: assetMaintenance_get_overdue · requires bearer JWT (tenant scoping server-side via RLS) */
    public function assetMaintenance_get_overdue(): mixed
    {
        return $this->client->request('GET', '/api/v1/asset-maintenance/overdue');
    }

    /** GET /api/v1/asset-maintenance/upcoming · operationId: assetMaintenance_get_upcoming · requires bearer JWT (tenant scoping server-side via RLS) */
    public function assetMaintenance_get_upcoming(): mixed
    {
        return $this->client->request('GET', '/api/v1/asset-maintenance/upcoming');
    }

    /** GET /api/v1/assets · operationId: asset_get_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public function asset_get_(): mixed
    {
        return $this->client->request('GET', '/api/v1/assets');
    }

    /** POST /api/v1/assets · operationId: asset_post_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public function asset_post_(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/assets', body: $body);
    }

    /** GET /api/v1/assets/{id} · operationId: asset_get_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public function asset_get_id(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/assets/{id}', ['id' => $id]);
    }

    /** PATCH /api/v1/assets/{id} · operationId: asset_patch_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public function asset_patch_id(string $id, array $body): mixed
    {
        return $this->client->request('PATCH', '/api/v1/assets/{id}', ['id' => $id], body: $body);
    }

    /** DELETE /api/v1/assets/{id} · operationId: asset_delete_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public function asset_delete_id(string $id): mixed
    {
        return $this->client->request('DELETE', '/api/v1/assets/{id}', ['id' => $id]);
    }

    /** GET /api/v1/attack-predictions · operationId: attackPrediction_get_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public function attackPrediction_get_(): mixed
    {
        return $this->client->request('GET', '/api/v1/attack-predictions');
    }

    /** POST /api/v1/attack-predictions · operationId: attackPrediction_post_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public function attackPrediction_post_(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/attack-predictions', body: $body);
    }

    /** GET /api/v1/attack-predictions/{id} · operationId: attackPrediction_get_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public function attackPrediction_get_id(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/attack-predictions/{id}', ['id' => $id]);
    }

    /** PATCH /api/v1/attack-predictions/{id} · operationId: attackPrediction_patch_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public function attackPrediction_patch_id(string $id, array $body): mixed
    {
        return $this->client->request('PATCH', '/api/v1/attack-predictions/{id}', ['id' => $id], body: $body);
    }

    /** DELETE /api/v1/attack-predictions/{id} · operationId: attackPrediction_delete_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public function attackPrediction_delete_id(string $id): mixed
    {
        return $this->client->request('DELETE', '/api/v1/attack-predictions/{id}', ['id' => $id]);
    }

    /** POST /api/v1/attack-predictions/{id}/dismiss · operationId: attackPrediction_post_id_dismiss · requires bearer JWT (tenant scoping server-side via RLS) */
    public function attackPrediction_post_id_dismiss(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/attack-predictions/{id}/dismiss', ['id' => $id], body: $body);
    }

    /** POST /api/v1/attack-predictions/{id}/mitigate · operationId: attackPrediction_post_id_mitigate · requires bearer JWT (tenant scoping server-side via RLS) */
    public function attackPrediction_post_id_mitigate(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/attack-predictions/{id}/mitigate', ['id' => $id], body: $body);
    }

    /** GET /api/v1/attack-predictions/high-risk · operationId: attackPrediction_get_high_risk · requires bearer JWT (tenant scoping server-side via RLS) */
    public function attackPrediction_get_high_risk(): mixed
    {
        return $this->client->request('GET', '/api/v1/attack-predictions/high-risk');
    }

    /** GET /api/v1/attack-predictions/target/{targetEntityType}/{targetEntityId} · operationId: attackPrediction_get_target_targetEntityType_targetEntityId · requires bearer JWT (tenant scoping server-side via RLS) */
    public function attackPrediction_get_target_targetEntityType_targetEntityId(string $targetEntityType, string $targetEntityId): mixed
    {
        return $this->client->request('GET', '/api/v1/attack-predictions/target/{targetEntityType}/{targetEntityId}', ['targetEntityType' => $targetEntityType, 'targetEntityId' => $targetEntityId]);
    }

    /** GET /api/v1/auctions · operationId: auction_listAuctions · public endpoint (no bearer token required) */
    public function auction_listAuctions(): mixed
    {
        return $this->client->request('GET', '/api/v1/auctions');
    }

    /** POST /api/v1/auctions · operationId: auction_createAuction · requires bearer JWT (tenant scoping server-side via RLS) */
    public function auction_createAuction(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/auctions', body: $body);
    }

    /** GET /api/v1/auctions/{id} · operationId: auction_getAuction · public endpoint (no bearer token required) */
    public function auction_getAuction(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/auctions/{id}', ['id' => $id]);
    }

    /** PATCH /api/v1/auctions/{id} · operationId: auction_updateAuction · requires bearer JWT (tenant scoping server-side via RLS) */
    public function auction_updateAuction(string $id, array $body): mixed
    {
        return $this->client->request('PATCH', '/api/v1/auctions/{id}', ['id' => $id], body: $body);
    }

    /** POST /api/v1/auctions/{id}/accept-fallback · operationId: auction_acceptFallbackOffer · requires bearer JWT (tenant scoping server-side via RLS) */
    public function auction_acceptFallbackOffer(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/auctions/{id}/accept-fallback', ['id' => $id], body: $body);
    }

    /** GET /api/v1/auctions/{id}/bids · operationId: auction_listAuctionBids · public endpoint (no bearer token required) */
    public function auction_listAuctionBids(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/auctions/{id}/bids', ['id' => $id]);
    }

    /** POST /api/v1/auctions/{id}/bids · operationId: auction_placeBid · requires bearer JWT (tenant scoping server-side via RLS) */
    public function auction_placeBid(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/auctions/{id}/bids', ['id' => $id], body: $body);
    }

    /** POST /api/v1/auctions/{id}/buy-now · operationId: auction_buyNow · requires bearer JWT (tenant scoping server-side via RLS) */
    public function auction_buyNow(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/auctions/{id}/buy-now', ['id' => $id], body: $body);
    }

    /** POST /api/v1/auctions/{id}/cancel · operationId: auction_cancelAuction · requires bearer JWT (tenant scoping server-side via RLS) */
    public function auction_cancelAuction(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/auctions/{id}/cancel', ['id' => $id], body: $body);
    }

    /** POST /api/v1/auctions/{id}/pay · operationId: auction_finalizeWinnerPurchase · requires bearer JWT (tenant scoping server-side via RLS) */
    public function auction_finalizeWinnerPurchase(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/auctions/{id}/pay', ['id' => $id], body: $body);
    }

    /** POST /api/v1/auctions/{id}/publish · operationId: auction_publishAuction · requires bearer JWT (tenant scoping server-side via RLS) */
    public function auction_publishAuction(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/auctions/{id}/publish', ['id' => $id], body: $body);
    }

    /** GET /api/v1/auctions/{id}/vendor-bids · operationId: auction_vendorBidHistory · requires bearer JWT (tenant scoping server-side via RLS) */
    public function auction_vendorBidHistory(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/auctions/{id}/vendor-bids', ['id' => $id]);
    }

    /** POST /api/v1/auctions/{id}/watch · operationId: auction_watchAuction · requires bearer JWT (tenant scoping server-side via RLS) */
    public function auction_watchAuction(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/auctions/{id}/watch', ['id' => $id], body: $body);
    }

    /** DELETE /api/v1/auctions/{id}/watch · operationId: auction_unwatchAuction · requires bearer JWT (tenant scoping server-side via RLS) */
    public function auction_unwatchAuction(string $id): mixed
    {
        return $this->client->request('DELETE', '/api/v1/auctions/{id}/watch', ['id' => $id]);
    }

    /** GET /api/v1/auctions/me/auctions · operationId: auction_listMyAuctions · requires bearer JWT (tenant scoping server-side via RLS) */
    public function auction_listMyAuctions(): mixed
    {
        return $this->client->request('GET', '/api/v1/auctions/me/auctions');
    }

    /** GET /api/v1/auctions/me/bids · operationId: auction_listMyBids · requires bearer JWT (tenant scoping server-side via RLS) */
    public function auction_listMyBids(): mixed
    {
        return $this->client->request('GET', '/api/v1/auctions/me/bids');
    }

    /** GET /api/v1/auctions/product/{productId} · operationId: auction_getAuctionForProduct · public endpoint (no bearer token required) */
    public function auction_getAuctionForProduct(string $productId): mixed
    {
        return $this->client->request('GET', '/api/v1/auctions/product/{productId}', ['productId' => $productId]);
    }

    /** GET /api/v1/audit-logs · operationId: auditLog_get_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public function auditLog_get_(): mixed
    {
        return $this->client->request('GET', '/api/v1/audit-logs');
    }

    /** POST /api/v1/audit-logs · operationId: auditLog_post_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public function auditLog_post_(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/audit-logs', body: $body);
    }

    /** GET /api/v1/audit-logs/{id} · operationId: auditLog_get_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public function auditLog_get_id(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/audit-logs/{id}', ['id' => $id]);
    }

    /** GET /api/v1/audit-logs/entity/{entityType}/{entityId} · operationId: auditLog_get_entity_entityType_entityId · requires bearer JWT (tenant scoping server-side via RLS) */
    public function auditLog_get_entity_entityType_entityId(string $entityType, string $entityId): mixed
    {
        return $this->client->request('GET', '/api/v1/audit-logs/entity/{entityType}/{entityId}', ['entityType' => $entityType, 'entityId' => $entityId]);
    }

    /** GET /api/v1/audit-logs/recent · operationId: auditLog_get_recent · requires bearer JWT (tenant scoping server-side via RLS) */
    public function auditLog_get_recent(): mixed
    {
        return $this->client->request('GET', '/api/v1/audit-logs/recent');
    }

    /** GET /api/v1/audit-logs/summary/action · operationId: auditLog_get_summary_action · requires bearer JWT (tenant scoping server-side via RLS) */
    public function auditLog_get_summary_action(): mixed
    {
        return $this->client->request('GET', '/api/v1/audit-logs/summary/action');
    }

    /** GET /api/v1/audit-logs/summary/entity · operationId: auditLog_get_summary_entity · requires bearer JWT (tenant scoping server-side via RLS) */
    public function auditLog_get_summary_entity(): mixed
    {
        return $this->client->request('GET', '/api/v1/audit-logs/summary/entity');
    }

    /** GET /api/v1/audit-logs/user/{userId} · operationId: auditLog_get_user_userId · requires bearer JWT (tenant scoping server-side via RLS) */
    public function auditLog_get_user_userId(string $userId): mixed
    {
        return $this->client->request('GET', '/api/v1/audit-logs/user/{userId}', ['userId' => $userId]);
    }

    /** POST /api/v1/auth/2fa/verify · operationId: auth_loginWithTwoFactor · public endpoint (no bearer token required) */
    public function auth_loginWithTwoFactor(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/auth/2fa/verify', body: $body);
    }

    /** POST /api/v1/auth/forgot-password · operationId: auth_requestPasswordReset · public endpoint (no bearer token required) */
    public function auth_requestPasswordReset(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/auth/forgot-password', body: $body);
    }

    /** POST /api/v1/auth/login · operationId: auth_login · public endpoint (no bearer token required) */
    public function auth_login(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/auth/login', body: $body);
    }

    /** POST /api/v1/auth/logout · operationId: auth_logout · requires bearer JWT (tenant scoping server-side via RLS) */
    public function auth_logout(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/auth/logout', body: $body);
    }

    /** GET /api/v1/auth/oauth/{provider}/callback · operationId: auth_oauthCallback · public endpoint (no bearer token required) */
    public function auth_oauthCallback(string $provider): mixed
    {
        return $this->client->request('GET', '/api/v1/auth/oauth/{provider}/callback', ['provider' => $provider]);
    }

    /** POST /api/v1/auth/oauth/{provider}/callback · operationId: auth_oauthCallback_2 · public endpoint (no bearer token required) */
    public function auth_oauthCallback_2(string $provider, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/auth/oauth/{provider}/callback', ['provider' => $provider], body: $body);
    }

    /** POST /api/v1/auth/oauth/{provider}/link/start · operationId: auth_startOauthLink · requires bearer JWT (tenant scoping server-side via RLS) */
    public function auth_startOauthLink(string $provider, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/auth/oauth/{provider}/link/start', ['provider' => $provider], body: $body);
    }

    /** GET /api/v1/auth/oauth/{provider}/start · operationId: auth_startOauth · public endpoint (no bearer token required) */
    public function auth_startOauth(string $provider): mixed
    {
        return $this->client->request('GET', '/api/v1/auth/oauth/{provider}/start', ['provider' => $provider]);
    }

    /** POST /api/v1/auth/oauth/exchange · operationId: auth_exchangeOauthCode · public endpoint (no bearer token required) */
    public function auth_exchangeOauthCode(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/auth/oauth/exchange', body: $body);
    }

    /** GET /api/v1/auth/providers · operationId: auth_publicProviderConfig · public endpoint (no bearer token required) */
    public function auth_publicProviderConfig(): mixed
    {
        return $this->client->request('GET', '/api/v1/auth/providers');
    }

    /** POST /api/v1/auth/refresh-token · operationId: auth_refreshToken · public endpoint (no bearer token required) */
    public function auth_refreshToken(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/auth/refresh-token', body: $body);
    }

    /** POST /api/v1/auth/register · operationId: auth_register · public endpoint (no bearer token required) */
    public function auth_register(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/auth/register', body: $body);
    }

    /** POST /api/v1/auth/reset-password · operationId: auth_resetPassword · public endpoint (no bearer token required) */
    public function auth_resetPassword(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/auth/reset-password', body: $body);
    }

    /** POST /api/v1/auth/verify-email · operationId: auth_verifyEmail · public endpoint (no bearer token required) */
    public function auth_verifyEmail(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/auth/verify-email', body: $body);
    }

    /** POST /api/v1/auth/verify-email/change-email · operationId: auth_changeVerificationEmail · requires bearer JWT (tenant scoping server-side via RLS) */
    public function auth_changeVerificationEmail(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/auth/verify-email/change-email', body: $body);
    }

    /** POST /api/v1/auth/verify-email/resend · operationId: auth_resendVerification · requires bearer JWT (tenant scoping server-side via RLS) */
    public function auth_resendVerification(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/auth/verify-email/resend', body: $body);
    }

    /** GET /api/v1/automotive/documents · operationId: automotive_get_documents · requires bearer JWT (tenant scoping server-side via RLS) */
    public function automotive_get_documents(): mixed
    {
        return $this->client->request('GET', '/api/v1/automotive/documents');
    }

    /** POST /api/v1/automotive/documents · operationId: automotive_post_documents · public endpoint (no bearer token required) */
    public function automotive_post_documents(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/automotive/documents', body: $body);
    }

    /** GET /api/v1/automotive/documents/{id}/download · operationId: automotive_get_documents_id_download · requires bearer JWT (tenant scoping server-side via RLS) */
    public function automotive_get_documents_id_download(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/automotive/documents/{id}/download', ['id' => $id]);
    }

    /** GET /api/v1/automotive/home · operationId: automotive_get_home · public endpoint (no bearer token required) */
    public function automotive_get_home(): mixed
    {
        return $this->client->request('GET', '/api/v1/automotive/home');
    }

    /** PATCH /api/v1/automotive/inquiries/{id} · operationId: automotive_patch_inquiries_id · public endpoint (no bearer token required) */
    public function automotive_patch_inquiries_id(string $id, array $body): mixed
    {
        return $this->client->request('PATCH', '/api/v1/automotive/inquiries/{id}', ['id' => $id], body: $body);
    }

    /** GET /api/v1/automotive/me/inquiries · operationId: automotive_get_me_inquiries · requires bearer JWT (tenant scoping server-side via RLS) */
    public function automotive_get_me_inquiries(): mixed
    {
        return $this->client->request('GET', '/api/v1/automotive/me/inquiries');
    }

    /** GET /api/v1/automotive/me/orders · operationId: automotive_get_me_orders · requires bearer JWT (tenant scoping server-side via RLS) */
    public function automotive_get_me_orders(): mixed
    {
        return $this->client->request('GET', '/api/v1/automotive/me/orders');
    }

    /** POST /api/v1/automotive/orders/{id}/{action} · operationId: automotive_post_orders_id_action · public endpoint (no bearer token required) */
    public function automotive_post_orders_id_action(string $id, string $action, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/automotive/orders/{id}/{action}', ['id' => $id, 'action' => $action], body: $body);
    }

    /** POST /api/v1/automotive/orders/{id}/review · operationId: automotive_post_orders_id_review · public endpoint (no bearer token required) */
    public function automotive_post_orders_id_review(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/automotive/orders/{id}/review', ['id' => $id], body: $body);
    }

    /** GET /api/v1/automotive/seller · operationId: automotive_get_seller · requires bearer JWT (tenant scoping server-side via RLS) */
    public function automotive_get_seller(): mixed
    {
        return $this->client->request('GET', '/api/v1/automotive/seller');
    }

    /** PUT /api/v1/automotive/seller · operationId: automotive_put_seller · public endpoint (no bearer token required) */
    public function automotive_put_seller(array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/automotive/seller', body: $body);
    }

    /** GET /api/v1/automotive/seller/inquiries · operationId: automotive_get_seller_inquiries · requires bearer JWT (tenant scoping server-side via RLS) */
    public function automotive_get_seller_inquiries(): mixed
    {
        return $this->client->request('GET', '/api/v1/automotive/seller/inquiries');
    }

    /** GET /api/v1/automotive/seller/orders · operationId: automotive_get_seller_orders · requires bearer JWT (tenant scoping server-side via RLS) */
    public function automotive_get_seller_orders(): mixed
    {
        return $this->client->request('GET', '/api/v1/automotive/seller/orders');
    }

    /** POST /api/v1/automotive/seller/photos · operationId: automotive_post_seller_photos · public endpoint (no bearer token required) */
    public function automotive_post_seller_photos(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/automotive/seller/photos', body: $body);
    }

    /** GET /api/v1/automotive/seller/vehicles · operationId: automotive_get_seller_vehicles · requires bearer JWT (tenant scoping server-side via RLS) */
    public function automotive_get_seller_vehicles(): mixed
    {
        return $this->client->request('GET', '/api/v1/automotive/seller/vehicles');
    }

    /** POST /api/v1/automotive/seller/vehicles · operationId: automotive_post_seller_vehicles · public endpoint (no bearer token required) */
    public function automotive_post_seller_vehicles(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/automotive/seller/vehicles', body: $body);
    }

    /** PUT /api/v1/automotive/seller/vehicles/{id} · operationId: automotive_put_seller_vehicles_id · public endpoint (no bearer token required) */
    public function automotive_put_seller_vehicles_id(string $id, array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/automotive/seller/vehicles/{id}', ['id' => $id], body: $body);
    }

    /** POST /api/v1/automotive/seller/vehicles/{id}/{action} · operationId: automotive_post_seller_vehicles_id_action · public endpoint (no bearer token required) */
    public function automotive_post_seller_vehicles_id_action(string $id, string $action, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/automotive/seller/vehicles/{id}/{action}', ['id' => $id, 'action' => $action], body: $body);
    }

    /** GET /api/v1/automotive/vehicles · operationId: automotive_get_vehicles · public endpoint (no bearer token required) */
    public function automotive_get_vehicles(): mixed
    {
        return $this->client->request('GET', '/api/v1/automotive/vehicles');
    }

    /** POST /api/v1/automotive/vehicles/{id}/inquiries · operationId: automotive_post_vehicles_id_inquiries · public endpoint (no bearer token required) */
    public function automotive_post_vehicles_id_inquiries(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/automotive/vehicles/{id}/inquiries', ['id' => $id], body: $body);
    }

    /** POST /api/v1/automotive/vehicles/{id}/orders · operationId: automotive_post_vehicles_id_orders · public endpoint (no bearer token required) */
    public function automotive_post_vehicles_id_orders(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/automotive/vehicles/{id}/orders', ['id' => $id], body: $body);
    }

    /** POST /api/v1/automotive/vehicles/{id}/report · operationId: automotive_post_vehicles_id_report · public endpoint (no bearer token required) */
    public function automotive_post_vehicles_id_report(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/automotive/vehicles/{id}/report', ['id' => $id], body: $body);
    }

    /** GET /api/v1/automotive/vehicles/{slug} · operationId: automotive_get_vehicles_slug · public endpoint (no bearer token required) */
    public function automotive_get_vehicles_slug(string $slug): mixed
    {
        return $this->client->request('GET', '/api/v1/automotive/vehicles/{slug}', ['slug' => $slug]);
    }

    /** GET /api/v1/b2b-accounts · operationId: b2bAccount_get_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public function b2bAccount_get_(): mixed
    {
        return $this->client->request('GET', '/api/v1/b2b-accounts');
    }

    /** POST /api/v1/b2b-accounts · operationId: b2bAccount_post_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public function b2bAccount_post_(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/b2b-accounts', body: $body);
    }

    /** GET /api/v1/b2b-accounts/{id} · operationId: b2bAccount_get_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public function b2bAccount_get_id(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/b2b-accounts/{id}', ['id' => $id]);
    }

    /** PATCH /api/v1/b2b-accounts/{id} · operationId: b2bAccount_patch_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public function b2bAccount_patch_id(string $id, array $body): mixed
    {
        return $this->client->request('PATCH', '/api/v1/b2b-accounts/{id}', ['id' => $id], body: $body);
    }

    /** DELETE /api/v1/b2b-accounts/{id} · operationId: b2bAccount_delete_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public function b2bAccount_delete_id(string $id): mixed
    {
        return $this->client->request('DELETE', '/api/v1/b2b-accounts/{id}', ['id' => $id]);
    }

    /** POST /api/v1/b2b-accounts/{id}/approve · operationId: b2bAccount_post_id_approve · requires bearer JWT (tenant scoping server-side via RLS) */
    public function b2bAccount_post_id_approve(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/b2b-accounts/{id}/approve', ['id' => $id], body: $body);
    }

    /** PATCH /api/v1/b2b-accounts/{id}/credit-limit · operationId: b2bAccount_patch_id_credit_limit · requires bearer JWT (tenant scoping server-side via RLS) */
    public function b2bAccount_patch_id_credit_limit(string $id, array $body): mixed
    {
        return $this->client->request('PATCH', '/api/v1/b2b-accounts/{id}/credit-limit', ['id' => $id], body: $body);
    }

    /** POST /api/v1/b2b-accounts/{id}/suspend · operationId: b2bAccount_post_id_suspend · requires bearer JWT (tenant scoping server-side via RLS) */
    public function b2bAccount_post_id_suspend(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/b2b-accounts/{id}/suspend', ['id' => $id], body: $body);
    }

    /** GET /api/v1/b2b-accounts/owner/{ownerId} · operationId: b2bAccount_get_owner_ownerId · requires bearer JWT (tenant scoping server-side via RLS) */
    public function b2bAccount_get_owner_ownerId(string $ownerId): mixed
    {
        return $this->client->request('GET', '/api/v1/b2b-accounts/owner/{ownerId}', ['ownerId' => $ownerId]);
    }

    /** GET /api/v1/b2b-accounts/reg-number/{regNumber} · operationId: b2bAccount_get_reg_number_regNumber · requires bearer JWT (tenant scoping server-side via RLS) */
    public function b2bAccount_get_reg_number_regNumber(string $regNumber): mixed
    {
        return $this->client->request('GET', '/api/v1/b2b-accounts/reg-number/{regNumber}', ['regNumber' => $regNumber]);
    }

    /** GET /api/v1/b2b-quotes · operationId: b2bQuote_get_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public function b2bQuote_get_(): mixed
    {
        return $this->client->request('GET', '/api/v1/b2b-quotes');
    }

    /** POST /api/v1/b2b-quotes · operationId: b2bQuote_post_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public function b2bQuote_post_(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/b2b-quotes', body: $body);
    }

    /** GET /api/v1/b2b-quotes/{id} · operationId: b2bQuote_get_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public function b2bQuote_get_id(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/b2b-quotes/{id}', ['id' => $id]);
    }

    /** PATCH /api/v1/b2b-quotes/{id} · operationId: b2bQuote_patch_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public function b2bQuote_patch_id(string $id, array $body): mixed
    {
        return $this->client->request('PATCH', '/api/v1/b2b-quotes/{id}', ['id' => $id], body: $body);
    }

    /** DELETE /api/v1/b2b-quotes/{id} · operationId: b2bQuote_delete_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public function b2bQuote_delete_id(string $id): mixed
    {
        return $this->client->request('DELETE', '/api/v1/b2b-quotes/{id}', ['id' => $id]);
    }

    /** POST /api/v1/b2b-quotes/{id}/accept · operationId: b2bQuote_post_id_accept · requires bearer JWT (tenant scoping server-side via RLS) */
    public function b2bQuote_post_id_accept(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/b2b-quotes/{id}/accept', ['id' => $id], body: $body);
    }

    /** POST /api/v1/b2b-quotes/{id}/reject · operationId: b2bQuote_post_id_reject · requires bearer JWT (tenant scoping server-side via RLS) */
    public function b2bQuote_post_id_reject(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/b2b-quotes/{id}/reject', ['id' => $id], body: $body);
    }

    /** POST /api/v1/b2b-quotes/{id}/send · operationId: b2bQuote_post_id_send · requires bearer JWT (tenant scoping server-side via RLS) */
    public function b2bQuote_post_id_send(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/b2b-quotes/{id}/send', ['id' => $id], body: $body);
    }

    /** GET /api/v1/b2b-quotes/account/{accountId} · operationId: b2bQuote_get_account_accountId · requires bearer JWT (tenant scoping server-side via RLS) */
    public function b2bQuote_get_account_accountId(string $accountId): mixed
    {
        return $this->client->request('GET', '/api/v1/b2b-quotes/account/{accountId}', ['accountId' => $accountId]);
    }

    /** GET /api/v1/b2b-quotes/expired · operationId: b2bQuote_get_expired · requires bearer JWT (tenant scoping server-side via RLS) */
    public function b2bQuote_get_expired(): mixed
    {
        return $this->client->request('GET', '/api/v1/b2b-quotes/expired');
    }

    /** GET /api/v1/b2b-quotes/needing-follow-up · operationId: b2bQuote_get_needing_follow_up · requires bearer JWT (tenant scoping server-side via RLS) */
    public function b2bQuote_get_needing_follow_up(): mixed
    {
        return $this->client->request('GET', '/api/v1/b2b-quotes/needing-follow-up');
    }

    /** GET /api/v1/b2b-quotes/number/{quoteNumber} · operationId: b2bQuote_get_number_quoteNumber · requires bearer JWT (tenant scoping server-side via RLS) */
    public function b2bQuote_get_number_quoteNumber(string $quoteNumber): mixed
    {
        return $this->client->request('GET', '/api/v1/b2b-quotes/number/{quoteNumber}', ['quoteNumber' => $quoteNumber]);
    }

    /** GET /api/v1/b2b-quotes/vendor/{vendorId} · operationId: b2bQuote_get_vendor_vendorId · requires bearer JWT (tenant scoping server-side via RLS) */
    public function b2bQuote_get_vendor_vendorId(string $vendorId): mixed
    {
        return $this->client->request('GET', '/api/v1/b2b-quotes/vendor/{vendorId}', ['vendorId' => $vendorId]);
    }

    /** GET /api/v1/b2b/accounts · operationId: b2b_listAccts · requires bearer JWT (tenant scoping server-side via RLS) */
    public function b2b_listAccts(): mixed
    {
        return $this->client->request('GET', '/api/v1/b2b/accounts');
    }

    /** POST /api/v1/b2b/accounts · operationId: b2b_createAcct · requires bearer JWT (tenant scoping server-side via RLS) */
    public function b2b_createAcct(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/b2b/accounts', body: $body);
    }

    /** POST /api/v1/b2b/accounts/{accountId}/purchase-orders · operationId: b2b_createPO · requires bearer JWT (tenant scoping server-side via RLS) */
    public function b2b_createPO(string $accountId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/b2b/accounts/{accountId}/purchase-orders', ['accountId' => $accountId], body: $body);
    }

    /** PUT /api/v1/b2b/accounts/{id}/approve · operationId: b2b_approveAcct · requires bearer JWT (tenant scoping server-side via RLS) */
    public function b2b_approveAcct(string $id, array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/b2b/accounts/{id}/approve', ['id' => $id], body: $body);
    }

    /** GET /api/v1/b2b/purchase-orders · operationId: b2b_listPOs · requires bearer JWT (tenant scoping server-side via RLS) */
    public function b2b_listPOs(): mixed
    {
        return $this->client->request('GET', '/api/v1/b2b/purchase-orders');
    }

    /** PUT /api/v1/b2b/purchase-orders/{id} · operationId: b2b_updatePO · requires bearer JWT (tenant scoping server-side via RLS) */
    public function b2b_updatePO(string $id, array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/b2b/purchase-orders/{id}', ['id' => $id], body: $body);
    }

    /** GET /api/v1/b2b/teams · operationId: b2b_listTeams · requires bearer JWT (tenant scoping server-side via RLS) */
    public function b2b_listTeams(): mixed
    {
        return $this->client->request('GET', '/api/v1/b2b/teams');
    }

    /** POST /api/v1/b2b/teams · operationId: b2b_createTeam · requires bearer JWT (tenant scoping server-side via RLS) */
    public function b2b_createTeam(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/b2b/teams', body: $body);
    }

    /** POST /api/v1/backup/dr-plans · operationId: backupRecovery_createDrPlan · requires bearer JWT (tenant scoping server-side via RLS) */
    public function backupRecovery_createDrPlan(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/backup/dr-plans', body: $body);
    }

    /** POST /api/v1/backup/failover · operationId: backupRecovery_failover · requires bearer JWT (tenant scoping server-side via RLS) */
    public function backupRecovery_failover(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/backup/failover', body: $body);
    }

    /** GET /api/v1/backup/ha-status · operationId: backupRecovery_listHa · requires bearer JWT (tenant scoping server-side via RLS) */
    public function backupRecovery_listHa(): mixed
    {
        return $this->client->request('GET', '/api/v1/backup/ha-status');
    }

    /** GET /api/v1/backup/records · operationId: backupRecovery_listBackups · requires bearer JWT (tenant scoping server-side via RLS) */
    public function backupRecovery_listBackups(): mixed
    {
        return $this->client->request('GET', '/api/v1/backup/records');
    }

    /** POST /api/v1/backup/records · operationId: backupRecovery_createBackup · requires bearer JWT (tenant scoping server-side via RLS) */
    public function backupRecovery_createBackup(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/backup/records', body: $body);
    }

    /** POST /api/v1/backup/records/{id}/test-restore · operationId: backupRecovery_testRestore · requires bearer JWT (tenant scoping server-side via RLS) */
    public function backupRecovery_testRestore(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/backup/records/{id}/test-restore', ['id' => $id], body: $body);
    }

    /** GET /api/v1/barcode-studio/admin/policy · operationId: barcodeStudio_getPolicy · public endpoint (no bearer token required) */
    public function barcodeStudio_getPolicy(): mixed
    {
        return $this->client->request('GET', '/api/v1/barcode-studio/admin/policy');
    }

    /** PUT /api/v1/barcode-studio/admin/policy · operationId: barcodeStudio_putPolicy · public endpoint (no bearer token required) */
    public function barcodeStudio_putPolicy(array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/barcode-studio/admin/policy', body: $body);
    }

    /** POST /api/v1/barcode-studio/barcodes/generate · operationId: barcodeStudio_generateBarcodeHandler · requires bearer JWT (tenant scoping server-side via RLS) */
    public function barcodeStudio_generateBarcodeHandler(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/barcode-studio/barcodes/generate', body: $body);
    }

    /** POST /api/v1/barcode-studio/barcodes/validate · operationId: barcodeStudio_validateBarcode · requires bearer JWT (tenant scoping server-side via RLS) */
    public function barcodeStudio_validateBarcode(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/barcode-studio/barcodes/validate', body: $body);
    }

    /** GET /api/v1/barcode-studio/bulk/jobs · operationId: barcodeStudio_listBulkJobsHandler · requires bearer JWT (tenant scoping server-side via RLS) */
    public function barcodeStudio_listBulkJobsHandler(): mixed
    {
        return $this->client->request('GET', '/api/v1/barcode-studio/bulk/jobs');
    }

    /** POST /api/v1/barcode-studio/bulk/jobs · operationId: barcodeStudio_createBulkJob · requires bearer JWT (tenant scoping server-side via RLS) */
    public function barcodeStudio_createBulkJob(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/barcode-studio/bulk/jobs', body: $body);
    }

    /** GET /api/v1/barcode-studio/bulk/jobs/{id} · operationId: barcodeStudio_getBulkJobHandler · requires bearer JWT (tenant scoping server-side via RLS) */
    public function barcodeStudio_getBulkJobHandler(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/barcode-studio/bulk/jobs/{id}', ['id' => $id]);
    }

    /** POST /api/v1/barcode-studio/bulk/jobs/{id}/process · operationId: barcodeStudio_processBulkJobHandler · requires bearer JWT (tenant scoping server-side via RLS) */
    public function barcodeStudio_processBulkJobHandler(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/barcode-studio/bulk/jobs/{id}/process', ['id' => $id], body: $body);
    }

    /** POST /api/v1/barcode-studio/bulk/preview · operationId: barcodeStudio_bulkPreview · requires bearer JWT (tenant scoping server-side via RLS) */
    public function barcodeStudio_bulkPreview(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/barcode-studio/bulk/preview', body: $body);
    }

    /** POST /api/v1/barcode-studio/business-cards/render · operationId: barcodeStudio_renderBusinessCard · requires bearer JWT (tenant scoping server-side via RLS) */
    public function barcodeStudio_renderBusinessCard(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/barcode-studio/business-cards/render', body: $body);
    }

    /** GET /api/v1/barcode-studio/history · operationId: barcodeStudio_history · requires bearer JWT (tenant scoping server-side via RLS) */
    public function barcodeStudio_history(): mixed
    {
        return $this->client->request('GET', '/api/v1/barcode-studio/history');
    }

    /** POST /api/v1/barcode-studio/labels/render · operationId: barcodeStudio_renderLabel · requires bearer JWT (tenant scoping server-side via RLS) */
    public function barcodeStudio_renderLabel(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/barcode-studio/labels/render', body: $body);
    }

    /** GET /api/v1/barcode-studio/profile · operationId: barcodeStudio_studioProfile · requires bearer JWT (tenant scoping server-side via RLS) */
    public function barcodeStudio_studioProfile(): mixed
    {
        return $this->client->request('GET', '/api/v1/barcode-studio/profile');
    }

    /** POST /api/v1/barcode-studio/qr/generate · operationId: barcodeStudio_generateQrHandler · requires bearer JWT (tenant scoping server-side via RLS) */
    public function barcodeStudio_generateQrHandler(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/barcode-studio/qr/generate', body: $body);
    }

    /** POST /api/v1/barcode-studio/shipping/label · operationId: barcodeStudio_createShippingLabel · requires bearer JWT (tenant scoping server-side via RLS) */
    public function barcodeStudio_createShippingLabel(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/barcode-studio/shipping/label', body: $body);
    }

    /** GET /api/v1/barcode-studio/shipping/orders · operationId: barcodeStudio_shippingOrders · requires bearer JWT (tenant scoping server-side via RLS) */
    public function barcodeStudio_shippingOrders(): mixed
    {
        return $this->client->request('GET', '/api/v1/barcode-studio/shipping/orders');
    }

    /** GET /api/v1/barcode-studio/symbologies · operationId: barcodeStudio_symbologies · requires bearer JWT (tenant scoping server-side via RLS) */
    public function barcodeStudio_symbologies(): mixed
    {
        return $this->client->request('GET', '/api/v1/barcode-studio/symbologies');
    }

    /** GET /api/v1/barcode-studio/templates · operationId: barcodeStudio_templates · requires bearer JWT (tenant scoping server-side via RLS) */
    public function barcodeStudio_templates(): mixed
    {
        return $this->client->request('GET', '/api/v1/barcode-studio/templates');
    }

    /** POST /api/v1/barcode-studio/templates · operationId: barcodeStudio_createTemplate · requires bearer JWT (tenant scoping server-side via RLS) */
    public function barcodeStudio_createTemplate(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/barcode-studio/templates', body: $body);
    }

    /** DELETE /api/v1/barcode-studio/templates/{id} · operationId: barcodeStudio_deleteTemplateHandler · requires bearer JWT (tenant scoping server-side via RLS) */
    public function barcodeStudio_deleteTemplateHandler(string $id): mixed
    {
        return $this->client->request('DELETE', '/api/v1/barcode-studio/templates/{id}', ['id' => $id]);
    }

    /** GET /api/v1/bi/executive-summary · operationId: biReporting_executiveSummary · requires bearer JWT (tenant scoping server-side via RLS) */
    public function biReporting_executiveSummary(): mixed
    {
        return $this->client->request('GET', '/api/v1/bi/executive-summary');
    }

    /** POST /api/v1/bi/marketplace-health · operationId: biReporting_marketplaceHealth · requires bearer JWT (tenant scoping server-side via RLS) */
    public function biReporting_marketplaceHealth(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/bi/marketplace-health', body: $body);
    }

    /** GET /api/v1/bi/reports · operationId: biReporting_listReports · requires bearer JWT (tenant scoping server-side via RLS) */
    public function biReporting_listReports(): mixed
    {
        return $this->client->request('GET', '/api/v1/bi/reports');
    }

    /** POST /api/v1/bi/reports · operationId: biReporting_createReport · requires bearer JWT (tenant scoping server-side via RLS) */
    public function biReporting_createReport(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/bi/reports', body: $body);
    }

    /** GET /api/v1/bi/revenue-forecast · operationId: biReporting_revenueForecast · requires bearer JWT (tenant scoping server-side via RLS) */
    public function biReporting_revenueForecast(): mixed
    {
        return $this->client->request('GET', '/api/v1/bi/revenue-forecast');
    }

    /** GET /api/v1/bi/scheduled · operationId: biReporting_scheduledReports · requires bearer JWT (tenant scoping server-side via RLS) */
    public function biReporting_scheduledReports(): mixed
    {
        return $this->client->request('GET', '/api/v1/bi/scheduled');
    }

    /** POST /api/v1/bi/scheduled · operationId: biReporting_createScheduled · requires bearer JWT (tenant scoping server-side via RLS) */
    public function biReporting_createScheduled(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/bi/scheduled', body: $body);
    }

    /** POST /api/v1/blog/admin/media · operationId: blog_uploadCoverImage · requires bearer JWT (tenant scoping server-side via RLS) */
    public function blog_uploadCoverImage(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/blog/admin/media', body: $body);
    }

    /** GET /api/v1/blog/admin/posts · operationId: blog_adminListPosts · requires bearer JWT (tenant scoping server-side via RLS) */
    public function blog_adminListPosts(): mixed
    {
        return $this->client->request('GET', '/api/v1/blog/admin/posts');
    }

    /** GET /api/v1/blog/admin/posts/{slug} · operationId: blog_adminGetPost · requires bearer JWT (tenant scoping server-side via RLS) */
    public function blog_adminGetPost(string $slug): mixed
    {
        return $this->client->request('GET', '/api/v1/blog/admin/posts/{slug}', ['slug' => $slug]);
    }

    /** GET /api/v1/blog/categories · operationId: blog_listCategories · public endpoint (no bearer token required) */
    public function blog_listCategories(): mixed
    {
        return $this->client->request('GET', '/api/v1/blog/categories');
    }

    /** POST /api/v1/blog/categories · operationId: blog_createCategory · requires bearer JWT (tenant scoping server-side via RLS) */
    public function blog_createCategory(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/blog/categories', body: $body);
    }

    /** GET /api/v1/blog/posts · operationId: blog_listPosts · public endpoint (no bearer token required) */
    public function blog_listPosts(): mixed
    {
        return $this->client->request('GET', '/api/v1/blog/posts');
    }

    /** POST /api/v1/blog/posts · operationId: blog_createPost · requires bearer JWT (tenant scoping server-side via RLS) */
    public function blog_createPost(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/blog/posts', body: $body);
    }

    /** GET /api/v1/blog/posts/{slug} · operationId: blog_getPost · public endpoint (no bearer token required) */
    public function blog_getPost(string $slug): mixed
    {
        return $this->client->request('GET', '/api/v1/blog/posts/{slug}', ['slug' => $slug]);
    }

    /** PUT /api/v1/blog/posts/{slug} · operationId: blog_updatePost · requires bearer JWT (tenant scoping server-side via RLS) */
    public function blog_updatePost(string $slug, array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/blog/posts/{slug}', ['slug' => $slug], body: $body);
    }

    /** GET /api/v1/builder/catalog · operationId: visualBuilder_vendorCatalog · requires bearer JWT (tenant scoping server-side via RLS) */
    public function visualBuilder_vendorCatalog(): mixed
    {
        return $this->client->request('GET', '/api/v1/builder/catalog');
    }

    /** GET /api/v1/builder/chrome · operationId: visualBuilder_renderChrome · requires bearer JWT (tenant scoping server-side via RLS) */
    public function visualBuilder_renderChrome(): mixed
    {
        return $this->client->request('GET', '/api/v1/builder/chrome');
    }

    /** GET /api/v1/builder/components · operationId: visualBuilder_listComponents · requires bearer JWT (tenant scoping server-side via RLS) */
    public function visualBuilder_listComponents(): mixed
    {
        return $this->client->request('GET', '/api/v1/builder/components');
    }

    /** PUT /api/v1/builder/components · operationId: visualBuilder_saveComponent · requires bearer JWT (tenant scoping server-side via RLS) */
    public function visualBuilder_saveComponent(array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/builder/components', body: $body);
    }

    /** DELETE /api/v1/builder/components/{id} · operationId: visualBuilder_deleteComponent · requires bearer JWT (tenant scoping server-side via RLS) */
    public function visualBuilder_deleteComponent(string $id): mixed
    {
        return $this->client->request('DELETE', '/api/v1/builder/components/{id}', ['id' => $id]);
    }

    /** GET /api/v1/builder/documents · operationId: visualBuilder_listDocuments · requires bearer JWT (tenant scoping server-side via RLS) */
    public function visualBuilder_listDocuments(): mixed
    {
        return $this->client->request('GET', '/api/v1/builder/documents');
    }

    /** POST /api/v1/builder/documents · operationId: visualBuilder_createDocument · requires bearer JWT (tenant scoping server-side via RLS) */
    public function visualBuilder_createDocument(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/builder/documents', body: $body);
    }

    /** GET /api/v1/builder/documents/{id} · operationId: visualBuilder_getDocument · requires bearer JWT (tenant scoping server-side via RLS) */
    public function visualBuilder_getDocument(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/builder/documents/{id}', ['id' => $id]);
    }

    /** PUT /api/v1/builder/documents/{id} · operationId: visualBuilder_saveDraft · requires bearer JWT (tenant scoping server-side via RLS) */
    public function visualBuilder_saveDraft(string $id, array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/builder/documents/{id}', ['id' => $id], body: $body);
    }

    /** DELETE /api/v1/builder/documents/{id} · operationId: visualBuilder_deleteDocument · requires bearer JWT (tenant scoping server-side via RLS) */
    public function visualBuilder_deleteDocument(string $id): mixed
    {
        return $this->client->request('DELETE', '/api/v1/builder/documents/{id}', ['id' => $id]);
    }

    /** GET /api/v1/builder/documents/{id}/export · operationId: visualBuilder_exportDocument · requires bearer JWT (tenant scoping server-side via RLS) */
    public function visualBuilder_exportDocument(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/builder/documents/{id}/export', ['id' => $id]);
    }

    /** GET /api/v1/builder/documents/{id}/preview · operationId: visualBuilder_previewDocument · requires bearer JWT (tenant scoping server-side via RLS) */
    public function visualBuilder_previewDocument(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/builder/documents/{id}/preview', ['id' => $id]);
    }

    /** POST /api/v1/builder/documents/{id}/publish · operationId: visualBuilder_publishDocument · requires bearer JWT (tenant scoping server-side via RLS) */
    public function visualBuilder_publishDocument(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/builder/documents/{id}/publish', ['id' => $id], body: $body);
    }

    /** POST /api/v1/builder/documents/{id}/unpublish · operationId: visualBuilder_unpublishDocument · requires bearer JWT (tenant scoping server-side via RLS) */
    public function visualBuilder_unpublishDocument(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/builder/documents/{id}/unpublish', ['id' => $id], body: $body);
    }

    /** POST /api/v1/builder/documents/{id}/validate · operationId: visualBuilder_validateDraft · requires bearer JWT (tenant scoping server-side via RLS) */
    public function visualBuilder_validateDraft(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/builder/documents/{id}/validate', ['id' => $id], body: $body);
    }

    /** GET /api/v1/builder/documents/{id}/versions · operationId: visualBuilder_listVersions · requires bearer JWT (tenant scoping server-side via RLS) */
    public function visualBuilder_listVersions(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/builder/documents/{id}/versions', ['id' => $id]);
    }

    /** POST /api/v1/builder/documents/{id}/versions/{versionId}/restore · operationId: visualBuilder_restoreVersion · requires bearer JWT (tenant scoping server-side via RLS) */
    public function visualBuilder_restoreVersion(string $id, string $versionId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/builder/documents/{id}/versions/{versionId}/restore', ['id' => $id, 'versionId' => $versionId], body: $body);
    }

    /** POST /api/v1/builder/documents/import · operationId: visualBuilder_importDocument · requires bearer JWT (tenant scoping server-side via RLS) */
    public function visualBuilder_importDocument(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/builder/documents/import', body: $body);
    }

    /** GET /api/v1/builder/experiments · operationId: visualBuilder_listExperiments · requires bearer JWT (tenant scoping server-side via RLS) */
    public function visualBuilder_listExperiments(): mixed
    {
        return $this->client->request('GET', '/api/v1/builder/experiments');
    }

    /** POST /api/v1/builder/experiments · operationId: visualBuilder_createExperiment · requires bearer JWT (tenant scoping server-side via RLS) */
    public function visualBuilder_createExperiment(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/builder/experiments', body: $body);
    }

    /** PATCH /api/v1/builder/experiments/{id} · operationId: visualBuilder_setExperimentStatus · requires bearer JWT (tenant scoping server-side via RLS) */
    public function visualBuilder_setExperimentStatus(string $id, array $body): mixed
    {
        return $this->client->request('PATCH', '/api/v1/builder/experiments/{id}', ['id' => $id], body: $body);
    }

    /** POST /api/v1/builder/experiments/{id}/convert · operationId: visualBuilder_recordConversion · requires bearer JWT (tenant scoping server-side via RLS) */
    public function visualBuilder_recordConversion(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/builder/experiments/{id}/convert', ['id' => $id], body: $body);
    }

    /** GET /api/v1/builder/forms · operationId: visualBuilder_listForms · requires bearer JWT (tenant scoping server-side via RLS) */
    public function visualBuilder_listForms(): mixed
    {
        return $this->client->request('GET', '/api/v1/builder/forms');
    }

    /** PUT /api/v1/builder/forms · operationId: visualBuilder_saveForm · requires bearer JWT (tenant scoping server-side via RLS) */
    public function visualBuilder_saveForm(array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/builder/forms', body: $body);
    }

    /** GET /api/v1/builder/forms/{id}/submissions · operationId: visualBuilder_formSubmissions · requires bearer JWT (tenant scoping server-side via RLS) */
    public function visualBuilder_formSubmissions(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/builder/forms/{id}/submissions', ['id' => $id]);
    }

    /** POST /api/v1/builder/forms/{id}/submit · operationId: visualBuilder_submitPublicForm · requires bearer JWT (tenant scoping server-side via RLS) */
    public function visualBuilder_submitPublicForm(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/builder/forms/{id}/submit', ['id' => $id], body: $body);
    }

    /** GET /api/v1/builder/media · operationId: visualBuilder_listMedia · requires bearer JWT (tenant scoping server-side via RLS) */
    public function visualBuilder_listMedia(): mixed
    {
        return $this->client->request('GET', '/api/v1/builder/media');
    }

    /** POST /api/v1/builder/media · operationId: visualBuilder_uploadMedia · requires bearer JWT (tenant scoping server-side via RLS) */
    public function visualBuilder_uploadMedia(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/builder/media', body: $body);
    }

    /** PATCH /api/v1/builder/media/{id} · operationId: visualBuilder_updateMedia · requires bearer JWT (tenant scoping server-side via RLS) */
    public function visualBuilder_updateMedia(string $id, array $body): mixed
    {
        return $this->client->request('PATCH', '/api/v1/builder/media/{id}', ['id' => $id], body: $body);
    }

    /** DELETE /api/v1/builder/media/{id} · operationId: visualBuilder_deleteMedia · requires bearer JWT (tenant scoping server-side via RLS) */
    public function visualBuilder_deleteMedia(string $id): mixed
    {
        return $this->client->request('DELETE', '/api/v1/builder/media/{id}', ['id' => $id]);
    }

    /** GET /api/v1/builder/media/folders · operationId: visualBuilder_listMediaFolders · requires bearer JWT (tenant scoping server-side via RLS) */
    public function visualBuilder_listMediaFolders(): mixed
    {
        return $this->client->request('GET', '/api/v1/builder/media/folders');
    }

    /** POST /api/v1/builder/newsletter/subscribe · operationId: visualBuilder_subscribeNewsletter · requires bearer JWT (tenant scoping server-side via RLS) */
    public function visualBuilder_subscribeNewsletter(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/builder/newsletter/subscribe', body: $body);
    }

    /** GET /api/v1/builder/popups · operationId: visualBuilder_listPopups · requires bearer JWT (tenant scoping server-side via RLS) */
    public function visualBuilder_listPopups(): mixed
    {
        return $this->client->request('GET', '/api/v1/builder/popups');
    }

    /** GET /api/v1/builder/render · operationId: visualBuilder_renderPublished · requires bearer JWT (tenant scoping server-side via RLS) */
    public function visualBuilder_renderPublished(): mixed
    {
        return $this->client->request('GET', '/api/v1/builder/render');
    }

    /** GET /api/v1/builder/theme · operationId: visualBuilder_getTheme · requires bearer JWT (tenant scoping server-side via RLS) */
    public function visualBuilder_getTheme(): mixed
    {
        return $this->client->request('GET', '/api/v1/builder/theme');
    }

    /** PUT /api/v1/builder/theme · operationId: visualBuilder_saveTheme · requires bearer JWT (tenant scoping server-side via RLS) */
    public function visualBuilder_saveTheme(array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/builder/theme', body: $body);
    }

    /** GET /api/v1/builder/widgets · operationId: visualBuilder_widgetCatalog · requires bearer JWT (tenant scoping server-side via RLS) */
    public function visualBuilder_widgetCatalog(): mixed
    {
        return $this->client->request('GET', '/api/v1/builder/widgets');
    }

    /** GET /api/v1/bundles · operationId: bundle_listBundles · public endpoint (no bearer token required) */
    public function bundle_listBundles(): mixed
    {
        return $this->client->request('GET', '/api/v1/bundles');
    }

    /** POST /api/v1/bundles · operationId: bundle_createBundle · requires bearer JWT (tenant scoping server-side via RLS) */
    public function bundle_createBundle(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/bundles', body: $body);
    }

    /** GET /api/v1/business-rules/rules · operationId: businessRule_listRules · requires bearer JWT (tenant scoping server-side via RLS) */
    public function businessRule_listRules(): mixed
    {
        return $this->client->request('GET', '/api/v1/business-rules/rules');
    }

    /** POST /api/v1/business-rules/rules · operationId: businessRule_createRule · requires bearer JWT (tenant scoping server-side via RLS) */
    public function businessRule_createRule(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/business-rules/rules', body: $body);
    }

    /** POST /api/v1/business-rules/rules/{id}/execute · operationId: businessRule_executeRule · requires bearer JWT (tenant scoping server-side via RLS) */
    public function businessRule_executeRule(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/business-rules/rules/{id}/execute', ['id' => $id], body: $body);
    }

    /** GET /api/v1/calendar/availability · operationId: schedulingCalendar_listAvailability · requires bearer JWT (tenant scoping server-side via RLS) */
    public function schedulingCalendar_listAvailability(): mixed
    {
        return $this->client->request('GET', '/api/v1/calendar/availability');
    }

    /** POST /api/v1/calendar/availability · operationId: schedulingCalendar_createAvailability · requires bearer JWT (tenant scoping server-side via RLS) */
    public function schedulingCalendar_createAvailability(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/calendar/availability', body: $body);
    }

    /** POST /api/v1/calendar/recurring · operationId: schedulingCalendar_addRecurring · requires bearer JWT (tenant scoping server-side via RLS) */
    public function schedulingCalendar_addRecurring(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/calendar/recurring', body: $body);
    }

    /** GET /api/v1/calendar/resources · operationId: schedulingCalendar_listResources · requires bearer JWT (tenant scoping server-side via RLS) */
    public function schedulingCalendar_listResources(): mixed
    {
        return $this->client->request('GET', '/api/v1/calendar/resources');
    }

    /** POST /api/v1/calendar/resources · operationId: schedulingCalendar_createResource · requires bearer JWT (tenant scoping server-side via RLS) */
    public function schedulingCalendar_createResource(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/calendar/resources', body: $body);
    }

    /** GET /api/v1/calendar/syncs · operationId: schedulingCalendar_listSyncs · requires bearer JWT (tenant scoping server-side via RLS) */
    public function schedulingCalendar_listSyncs(): mixed
    {
        return $this->client->request('GET', '/api/v1/calendar/syncs');
    }

    /** POST /api/v1/calendar/syncs · operationId: schedulingCalendar_createSync · requires bearer JWT (tenant scoping server-side via RLS) */
    public function schedulingCalendar_createSync(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/calendar/syncs', body: $body);
    }

    /** GET /api/v1/campaigns · operationId: campaign_listCampaigns · requires bearer JWT (tenant scoping server-side via RLS) */
    public function campaign_listCampaigns(): mixed
    {
        return $this->client->request('GET', '/api/v1/campaigns');
    }

    /** POST /api/v1/campaigns · operationId: campaign_createCampaign · requires bearer JWT (tenant scoping server-side via RLS) */
    public function campaign_createCampaign(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/campaigns', body: $body);
    }

    /** GET /api/v1/campaigns/{id}/analytics · operationId: campaign_analytics · requires bearer JWT (tenant scoping server-side via RLS) */
    public function campaign_analytics(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/campaigns/{id}/analytics', ['id' => $id]);
    }

    /** POST /api/v1/campaigns/{id}/send · operationId: campaign_sendCampaign · requires bearer JWT (tenant scoping server-side via RLS) */
    public function campaign_sendCampaign(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/campaigns/{id}/send', ['id' => $id], body: $body);
    }

    /** POST /api/v1/catalog/approval/{productId}/admin · operationId: catalog_adminApprove · requires bearer JWT (tenant scoping server-side via RLS) */
    public function catalog_adminApprove(string $productId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/catalog/approval/{productId}/admin', ['productId' => $productId], body: $body);
    }

    /** GET /api/v1/catalog/approval/{productId}/history · operationId: catalog_statusHistory · requires bearer JWT (tenant scoping server-side via RLS) */
    public function catalog_statusHistory(string $productId): mixed
    {
        return $this->client->request('GET', '/api/v1/catalog/approval/{productId}/history', ['productId' => $productId]);
    }

    /** POST /api/v1/catalog/approval/{productId}/transition · operationId: catalog_transitionStatus · requires bearer JWT (tenant scoping server-side via RLS) */
    public function catalog_transitionStatus(string $productId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/catalog/approval/{productId}/transition', ['productId' => $productId], body: $body);
    }

    /** GET /api/v1/catalog/approval/pending · operationId: catalog_pendingReview · requires bearer JWT (tenant scoping server-side via RLS) */
    public function catalog_pendingReview(): mixed
    {
        return $this->client->request('GET', '/api/v1/catalog/approval/pending');
    }

    /** GET /api/v1/catalog/brands · operationId: catalog_listBrands · requires bearer JWT (tenant scoping server-side via RLS) */
    public function catalog_listBrands(): mixed
    {
        return $this->client->request('GET', '/api/v1/catalog/brands');
    }

    /** POST /api/v1/catalog/brands · operationId: catalog_createBrand · requires bearer JWT (tenant scoping server-side via RLS) */
    public function catalog_createBrand(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/catalog/brands', body: $body);
    }

    /** GET /api/v1/catalog/brands/{id} · operationId: catalog_getBrand · requires bearer JWT (tenant scoping server-side via RLS) */
    public function catalog_getBrand(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/catalog/brands/{id}', ['id' => $id]);
    }

    /** PUT /api/v1/catalog/brands/{id} · operationId: catalog_updateBrand · requires bearer JWT (tenant scoping server-side via RLS) */
    public function catalog_updateBrand(string $id, array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/catalog/brands/{id}', ['id' => $id], body: $body);
    }

    /** DELETE /api/v1/catalog/brands/{id} · operationId: catalog_deleteBrand · requires bearer JWT (tenant scoping server-side via RLS) */
    public function catalog_deleteBrand(string $id): mixed
    {
        return $this->client->request('DELETE', '/api/v1/catalog/brands/{id}', ['id' => $id]);
    }

    /** GET /api/v1/catalog/collections · operationId: catalog_listCollections · requires bearer JWT (tenant scoping server-side via RLS) */
    public function catalog_listCollections(): mixed
    {
        return $this->client->request('GET', '/api/v1/catalog/collections');
    }

    /** POST /api/v1/catalog/collections · operationId: catalog_createCollection · requires bearer JWT (tenant scoping server-side via RLS) */
    public function catalog_createCollection(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/catalog/collections', body: $body);
    }

    /** GET /api/v1/catalog/inventory/{productId} · operationId: catalog_getInventory · requires bearer JWT (tenant scoping server-side via RLS) */
    public function catalog_getInventory(string $productId): mixed
    {
        return $this->client->request('GET', '/api/v1/catalog/inventory/{productId}', ['productId' => $productId]);
    }

    /** POST /api/v1/catalog/inventory/{productId}/adjust · operationId: catalog_adjustInventory · requires bearer JWT (tenant scoping server-side via RLS) */
    public function catalog_adjustInventory(string $productId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/catalog/inventory/{productId}/adjust', ['productId' => $productId], body: $body);
    }

    /** GET /api/v1/catalog/media/{productId} · operationId: catalog_listMedia · requires bearer JWT (tenant scoping server-side via RLS) */
    public function catalog_listMedia(string $productId): mixed
    {
        return $this->client->request('GET', '/api/v1/catalog/media/{productId}', ['productId' => $productId]);
    }

    /** POST /api/v1/catalog/media/{productId} · operationId: catalog_addMedia · requires bearer JWT (tenant scoping server-side via RLS) */
    public function catalog_addMedia(string $productId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/catalog/media/{productId}', ['productId' => $productId], body: $body);
    }

    /** GET /api/v1/catalog/pricing/{productId} · operationId: catalog_listPricingRules · requires bearer JWT (tenant scoping server-side via RLS) */
    public function catalog_listPricingRules(string $productId): mixed
    {
        return $this->client->request('GET', '/api/v1/catalog/pricing/{productId}', ['productId' => $productId]);
    }

    /** GET /api/v1/catalog/pricing/{productId}/final · operationId: catalog_finalPrice · requires bearer JWT (tenant scoping server-side via RLS) */
    public function catalog_finalPrice(string $productId): mixed
    {
        return $this->client->request('GET', '/api/v1/catalog/pricing/{productId}/final', ['productId' => $productId]);
    }

    /** POST /api/v1/catalog/pricing/{productId}/rules · operationId: catalog_createPricingRule · requires bearer JWT (tenant scoping server-side via RLS) */
    public function catalog_createPricingRule(string $productId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/catalog/pricing/{productId}/rules', ['productId' => $productId], body: $body);
    }

    /** GET /api/v1/catalog/seo/{productId} · operationId: catalog_getSeo · requires bearer JWT (tenant scoping server-side via RLS) */
    public function catalog_getSeo(string $productId): mixed
    {
        return $this->client->request('GET', '/api/v1/catalog/seo/{productId}', ['productId' => $productId]);
    }

    /** PUT /api/v1/catalog/seo/{productId} · operationId: catalog_updateSeo · requires bearer JWT (tenant scoping server-side via RLS) */
    public function catalog_updateSeo(string $productId, array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/catalog/seo/{productId}', ['productId' => $productId], body: $body);
    }

    /** GET /api/v1/catalog/tags · operationId: catalog_listTags · requires bearer JWT (tenant scoping server-side via RLS) */
    public function catalog_listTags(): mixed
    {
        return $this->client->request('GET', '/api/v1/catalog/tags');
    }

    /** POST /api/v1/catalog/tags · operationId: catalog_createTag · requires bearer JWT (tenant scoping server-side via RLS) */
    public function catalog_createTag(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/catalog/tags', body: $body);
    }

    /** GET /api/v1/catalog/tags/trending · operationId: catalog_trendingTags · requires bearer JWT (tenant scoping server-side via RLS) */
    public function catalog_trendingTags(): mixed
    {
        return $this->client->request('GET', '/api/v1/catalog/tags/trending');
    }

    /** GET /api/v1/certifications/certifications · operationId: certificationFramework_listCertifications · requires bearer JWT (tenant scoping server-side via RLS) */
    public function certificationFramework_listCertifications(): mixed
    {
        return $this->client->request('GET', '/api/v1/certifications/certifications');
    }

    /** POST /api/v1/certifications/certifications · operationId: certificationFramework_createCertification · requires bearer JWT (tenant scoping server-side via RLS) */
    public function certificationFramework_createCertification(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/certifications/certifications', body: $body);
    }

    /** POST /api/v1/certifications/certifications/{id}/certify · operationId: certificationFramework_certify · requires bearer JWT (tenant scoping server-side via RLS) */
    public function certificationFramework_certify(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/certifications/certifications/{id}/certify', ['id' => $id], body: $body);
    }

    /** GET /api/v1/certifications/certifications/{id}/checklist · operationId: certificationFramework_listChecklist · requires bearer JWT (tenant scoping server-side via RLS) */
    public function certificationFramework_listChecklist(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/certifications/certifications/{id}/checklist', ['id' => $id]);
    }

    /** POST /api/v1/certifications/checklist-items · operationId: certificationFramework_addChecklistItem · requires bearer JWT (tenant scoping server-side via RLS) */
    public function certificationFramework_addChecklistItem(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/certifications/checklist-items', body: $body);
    }

    /** GET /api/v1/chat/admin/flagged · operationId: chat_adminListFlagged · requires bearer JWT (tenant scoping server-side via RLS) */
    public function chat_adminListFlagged(): mixed
    {
        return $this->client->request('GET', '/api/v1/chat/admin/flagged');
    }

    /** POST /api/v1/chat/admin/messages/{id}/hide · operationId: chat_adminHideMessage · requires bearer JWT (tenant scoping server-side via RLS) */
    public function chat_adminHideMessage(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/chat/admin/messages/{id}/hide', ['id' => $id], body: $body);
    }

    /** GET /api/v1/chat/conversations · operationId: chat_listMyConversations · requires bearer JWT (tenant scoping server-side via RLS) */
    public function chat_listMyConversations(): mixed
    {
        return $this->client->request('GET', '/api/v1/chat/conversations');
    }

    /** GET /api/v1/chat/conversations/{id} · operationId: chat_getConversation · requires bearer JWT (tenant scoping server-side via RLS) */
    public function chat_getConversation(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/chat/conversations/{id}', ['id' => $id]);
    }

    /** GET /api/v1/chat/conversations/{id}/messages · operationId: chat_listMessages · requires bearer JWT (tenant scoping server-side via RLS) */
    public function chat_listMessages(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/chat/conversations/{id}/messages', ['id' => $id]);
    }

    /** POST /api/v1/chat/conversations/{id}/messages · operationId: chat_sendMessage · requires bearer JWT (tenant scoping server-side via RLS) */
    public function chat_sendMessage(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/chat/conversations/{id}/messages', ['id' => $id], body: $body);
    }

    /** POST /api/v1/chat/conversations/{id}/read · operationId: chat_markRead · requires bearer JWT (tenant scoping server-side via RLS) */
    public function chat_markRead(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/chat/conversations/{id}/read', ['id' => $id], body: $body);
    }

    /** POST /api/v1/chat/conversations/direct · operationId: chat_createDirectConversation · requires bearer JWT (tenant scoping server-side via RLS) */
    public function chat_createDirectConversation(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/chat/conversations/direct', body: $body);
    }

    /** POST /api/v1/chat/conversations/support · operationId: chat_createSupportConversation · requires bearer JWT (tenant scoping server-side via RLS) */
    public function chat_createSupportConversation(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/chat/conversations/support', body: $body);
    }

    /** POST /api/v1/chat/messages/{id}/flag · operationId: chat_flagMessage · requires bearer JWT (tenant scoping server-side via RLS) */
    public function chat_flagMessage(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/chat/messages/{id}/flag', ['id' => $id], body: $body);
    }

    /** POST /api/v1/chat/upload · operationId: chat_uploadAttachment · requires bearer JWT (tenant scoping server-side via RLS) */
    public function chat_uploadAttachment(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/chat/upload', body: $body);
    }

    /** POST /api/v1/cms/ab-tests · operationId: cms_createAbTest · requires bearer JWT (tenant scoping server-side via RLS) */
    public function cms_createAbTest(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/cms/ab-tests', body: $body);
    }

    /** GET /api/v1/cms/faq · operationId: cms_listFaq · requires bearer JWT (tenant scoping server-side via RLS) */
    public function cms_listFaq(): mixed
    {
        return $this->client->request('GET', '/api/v1/cms/faq');
    }

    /** POST /api/v1/cms/faq · operationId: cms_createFaq · requires bearer JWT (tenant scoping server-side via RLS) */
    public function cms_createFaq(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/cms/faq', body: $body);
    }

    /** GET /api/v1/cms/landing-pages · operationId: cms_listLanding · requires bearer JWT (tenant scoping server-side via RLS) */
    public function cms_listLanding(): mixed
    {
        return $this->client->request('GET', '/api/v1/cms/landing-pages');
    }

    /** POST /api/v1/cms/landing-pages · operationId: cms_createLanding · requires bearer JWT (tenant scoping server-side via RLS) */
    public function cms_createLanding(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/cms/landing-pages', body: $body);
    }

    /** POST /api/v1/cms/landing-pages/{id}/publish · operationId: cms_publishLanding · requires bearer JWT (tenant scoping server-side via RLS) */
    public function cms_publishLanding(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/cms/landing-pages/{id}/publish', ['id' => $id], body: $body);
    }

    /** POST /api/v1/collaboration/members · operationId: collaboration_addMember · requires bearer JWT (tenant scoping server-side via RLS) */
    public function collaboration_addMember(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/collaboration/members', body: $body);
    }

    /** POST /api/v1/collaboration/messages · operationId: collaboration_sendMessage · requires bearer JWT (tenant scoping server-side via RLS) */
    public function collaboration_sendMessage(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/collaboration/messages', body: $body);
    }

    /** POST /api/v1/collaboration/notes · operationId: collaboration_addNote · requires bearer JWT (tenant scoping server-side via RLS) */
    public function collaboration_addNote(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/collaboration/notes', body: $body);
    }

    /** POST /api/v1/collaboration/sessions · operationId: collaboration_openSession · requires bearer JWT (tenant scoping server-side via RLS) */
    public function collaboration_openSession(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/collaboration/sessions', body: $body);
    }

    /** GET /api/v1/collaboration/sessions/{sessionId}/messages · operationId: collaboration_listMessages · requires bearer JWT (tenant scoping server-side via RLS) */
    public function collaboration_listMessages(string $sessionId): mixed
    {
        return $this->client->request('GET', '/api/v1/collaboration/sessions/{sessionId}/messages', ['sessionId' => $sessionId]);
    }

    /** POST /api/v1/collaboration/whiteboards · operationId: collaboration_createWhiteboard · requires bearer JWT (tenant scoping server-side via RLS) */
    public function collaboration_createWhiteboard(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/collaboration/whiteboards', body: $body);
    }

    /** GET /api/v1/collaboration/workspaces · operationId: collaboration_listWorkspaces · requires bearer JWT (tenant scoping server-side via RLS) */
    public function collaboration_listWorkspaces(): mixed
    {
        return $this->client->request('GET', '/api/v1/collaboration/workspaces');
    }

    /** POST /api/v1/collaboration/workspaces · operationId: collaboration_createWorkspace · requires bearer JWT (tenant scoping server-side via RLS) */
    public function collaboration_createWorkspace(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/collaboration/workspaces', body: $body);
    }

    /** GET /api/v1/collaboration/workspaces/{workspaceId}/members · operationId: collaboration_listMembers · requires bearer JWT (tenant scoping server-side via RLS) */
    public function collaboration_listMembers(string $workspaceId): mixed
    {
        return $this->client->request('GET', '/api/v1/collaboration/workspaces/{workspaceId}/members', ['workspaceId' => $workspaceId]);
    }

    /** GET /api/v1/command-center/commands · operationId: commandCenter_listExecutions · requires bearer JWT (tenant scoping server-side via RLS) */
    public function commandCenter_listExecutions(): mixed
    {
        return $this->client->request('GET', '/api/v1/command-center/commands');
    }

    /** POST /api/v1/command-center/commands · operationId: commandCenter_executeCommand · requires bearer JWT (tenant scoping server-side via RLS) */
    public function commandCenter_executeCommand(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/command-center/commands', body: $body);
    }

    /** GET /api/v1/command-center/dashboards/{dashboardId}/widgets · operationId: commandCenter_listWidgets · requires bearer JWT (tenant scoping server-side via RLS) */
    public function commandCenter_listWidgets(string $dashboardId): mixed
    {
        return $this->client->request('GET', '/api/v1/command-center/dashboards/{dashboardId}/widgets', ['dashboardId' => $dashboardId]);
    }

    /** POST /api/v1/command-center/widgets · operationId: commandCenter_addWidget · requires bearer JWT (tenant scoping server-side via RLS) */
    public function commandCenter_addWidget(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/command-center/widgets', body: $body);
    }

    /** GET /api/v1/commerce-engine/capabilities · operationId: unifiedCommerceEngine_listCapabilities · requires bearer JWT (tenant scoping server-side via RLS) */
    public function unifiedCommerceEngine_listCapabilities(): mixed
    {
        return $this->client->request('GET', '/api/v1/commerce-engine/capabilities');
    }

    /** GET /api/v1/commerce-engine/capabilities/{type} · operationId: unifiedCommerceEngine_capabilityForType · requires bearer JWT (tenant scoping server-side via RLS) */
    public function unifiedCommerceEngine_capabilityForType(string $type): mixed
    {
        return $this->client->request('GET', '/api/v1/commerce-engine/capabilities/{type}', ['type' => $type]);
    }

    /** POST /api/v1/commerce-engine/capabilities/seed · operationId: unifiedCommerceEngine_seedCapabilities · requires bearer JWT (tenant scoping server-side via RLS) */
    public function unifiedCommerceEngine_seedCapabilities(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/commerce-engine/capabilities/seed', body: $body);
    }

    /** GET /api/v1/commerce-engine/insights · operationId: unifiedCommerceEngine_listInsights · requires bearer JWT (tenant scoping server-side via RLS) */
    public function unifiedCommerceEngine_listInsights(): mixed
    {
        return $this->client->request('GET', '/api/v1/commerce-engine/insights');
    }

    /** POST /api/v1/commerce-engine/insights · operationId: unifiedCommerceEngine_recordInsight · requires bearer JWT (tenant scoping server-side via RLS) */
    public function unifiedCommerceEngine_recordInsight(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/commerce-engine/insights', body: $body);
    }

    /** GET /api/v1/commerce-engine/vendor-configs · operationId: unifiedCommerceEngine_listVendorConfigs · requires bearer JWT (tenant scoping server-side via RLS) */
    public function unifiedCommerceEngine_listVendorConfigs(): mixed
    {
        return $this->client->request('GET', '/api/v1/commerce-engine/vendor-configs');
    }

    /** POST /api/v1/commerce-engine/vendor-configs · operationId: unifiedCommerceEngine_upsertVendorConfig · requires bearer JWT (tenant scoping server-side via RLS) */
    public function unifiedCommerceEngine_upsertVendorConfig(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/commerce-engine/vendor-configs', body: $body);
    }

    /** GET /api/v1/commerce-os/agents · operationId: commerceOS_listAgents · requires bearer JWT (tenant scoping server-side via RLS) */
    public function commerceOS_listAgents(): mixed
    {
        return $this->client->request('GET', '/api/v1/commerce-os/agents');
    }

    /** POST /api/v1/commerce-os/agents · operationId: commerceOS_registerAgent · requires bearer JWT (tenant scoping server-side via RLS) */
    public function commerceOS_registerAgent(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/commerce-os/agents', body: $body);
    }

    /** PUT /api/v1/commerce-os/agents/{id}/activate · operationId: commerceOS_activateAgent · requires bearer JWT (tenant scoping server-side via RLS) */
    public function commerceOS_activateAgent(string $id, array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/commerce-os/agents/{id}/activate', ['id' => $id], body: $body);
    }

    /** GET /api/v1/commerce-os/agents/tasks · operationId: commerceOS_listTasks · requires bearer JWT (tenant scoping server-side via RLS) */
    public function commerceOS_listTasks(): mixed
    {
        return $this->client->request('GET', '/api/v1/commerce-os/agents/tasks');
    }

    /** POST /api/v1/commerce-os/agents/tasks · operationId: commerceOS_dispatchTask · requires bearer JWT (tenant scoping server-side via RLS) */
    public function commerceOS_dispatchTask(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/commerce-os/agents/tasks', body: $body);
    }

    /** PUT /api/v1/commerce-os/agents/tasks/{id}/complete · operationId: commerceOS_completeTask · requires bearer JWT (tenant scoping server-side via RLS) */
    public function commerceOS_completeTask(string $id, array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/commerce-os/agents/tasks/{id}/complete', ['id' => $id], body: $body);
    }

    /** GET /api/v1/commerce-os/alerts · operationId: commerceOS_listAlerts · requires bearer JWT (tenant scoping server-side via RLS) */
    public function commerceOS_listAlerts(): mixed
    {
        return $this->client->request('GET', '/api/v1/commerce-os/alerts');
    }

    /** POST /api/v1/commerce-os/alerts · operationId: commerceOS_createAlert · requires bearer JWT (tenant scoping server-side via RLS) */
    public function commerceOS_createAlert(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/commerce-os/alerts', body: $body);
    }

    /** PUT /api/v1/commerce-os/alerts/{id}/acknowledge · operationId: commerceOS_acknowledgeAlert · requires bearer JWT (tenant scoping server-side via RLS) */
    public function commerceOS_acknowledgeAlert(string $id, array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/commerce-os/alerts/{id}/acknowledge', ['id' => $id], body: $body);
    }

    /** PUT /api/v1/commerce-os/alerts/{id}/resolve · operationId: commerceOS_resolveAlert · requires bearer JWT (tenant scoping server-side via RLS) */
    public function commerceOS_resolveAlert(string $id, array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/commerce-os/alerts/{id}/resolve', ['id' => $id], body: $body);
    }

    /** GET /api/v1/commerce-os/contracts · operationId: commerceOS_listContracts · requires bearer JWT (tenant scoping server-side via RLS) */
    public function commerceOS_listContracts(): mixed
    {
        return $this->client->request('GET', '/api/v1/commerce-os/contracts');
    }

    /** POST /api/v1/commerce-os/contracts · operationId: commerceOS_createContract · requires bearer JWT (tenant scoping server-side via RLS) */
    public function commerceOS_createContract(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/commerce-os/contracts', body: $body);
    }

    /** PUT /api/v1/commerce-os/contracts/{id}/execute · operationId: commerceOS_executeContract · requires bearer JWT (tenant scoping server-side via RLS) */
    public function commerceOS_executeContract(string $id, array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/commerce-os/contracts/{id}/execute', ['id' => $id], body: $body);
    }

    /** GET /api/v1/commerce-os/dashboards · operationId: commerceOS_listDashboards · requires bearer JWT (tenant scoping server-side via RLS) */
    public function commerceOS_listDashboards(): mixed
    {
        return $this->client->request('GET', '/api/v1/commerce-os/dashboards');
    }

    /** POST /api/v1/commerce-os/dashboards · operationId: commerceOS_createDashboard · requires bearer JWT (tenant scoping server-side via RLS) */
    public function commerceOS_createDashboard(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/commerce-os/dashboards', body: $body);
    }

    /** GET /api/v1/commerce-os/identities · operationId: commerceOS_listIdentities · requires bearer JWT (tenant scoping server-side via RLS) */
    public function commerceOS_listIdentities(): mixed
    {
        return $this->client->request('GET', '/api/v1/commerce-os/identities');
    }

    /** POST /api/v1/commerce-os/identities · operationId: commerceOS_createIdentity · requires bearer JWT (tenant scoping server-side via RLS) */
    public function commerceOS_createIdentity(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/commerce-os/identities', body: $body);
    }

    /** POST /api/v1/commerce-os/identities/{id}/credentials · operationId: commerceOS_addCredential · requires bearer JWT (tenant scoping server-side via RLS) */
    public function commerceOS_addCredential(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/commerce-os/identities/{id}/credentials', ['id' => $id], body: $body);
    }

    /** GET /api/v1/commissions/admin/records · operationId: commission_adminList · requires bearer JWT (tenant scoping server-side via RLS) */
    public function commission_adminList(): mixed
    {
        return $this->client->request('GET', '/api/v1/commissions/admin/records');
    }

    /** POST /api/v1/commissions/resolve · operationId: commission_resolveRate · requires bearer JWT (tenant scoping server-side via RLS) */
    public function commission_resolveRate(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/commissions/resolve', body: $body);
    }

    /** GET /api/v1/commissions/rules · operationId: commission_listRules · requires bearer JWT (tenant scoping server-side via RLS) */
    public function commission_listRules(): mixed
    {
        return $this->client->request('GET', '/api/v1/commissions/rules');
    }

    /** POST /api/v1/commissions/rules · operationId: commission_createRule · requires bearer JWT (tenant scoping server-side via RLS) */
    public function commission_createRule(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/commissions/rules', body: $body);
    }

    /** PUT /api/v1/commissions/rules/{id} · operationId: commission_updateRule · requires bearer JWT (tenant scoping server-side via RLS) */
    public function commission_updateRule(string $id, array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/commissions/rules/{id}', ['id' => $id], body: $body);
    }

    /** GET /api/v1/commissions/vendor/summary · operationId: commission_vendorSummary · requires bearer JWT (tenant scoping server-side via RLS) */
    public function commission_vendorSummary(): mixed
    {
        return $this->client->request('GET', '/api/v1/commissions/vendor/summary');
    }

    /** POST /api/v1/communities/{productId}/join · operationId: community_join · requires bearer JWT (tenant scoping server-side via RLS) */
    public function community_join(string $productId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/communities/{productId}/join', ['productId' => $productId], body: $body);
    }

    /** GET /api/v1/communities/{productId}/members · operationId: community_listMembers · requires bearer JWT (tenant scoping server-side via RLS) */
    public function community_listMembers(string $productId): mixed
    {
        return $this->client->request('GET', '/api/v1/communities/{productId}/members', ['productId' => $productId]);
    }

    /** POST /api/v1/communities/{productId}/moderate · operationId: community_moderate · requires bearer JWT (tenant scoping server-side via RLS) */
    public function community_moderate(string $productId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/communities/{productId}/moderate', ['productId' => $productId], body: $body);
    }

    /** GET /api/v1/communities/{productId}/posts · operationId: community_listPosts · requires bearer JWT (tenant scoping server-side via RLS) */
    public function community_listPosts(string $productId): mixed
    {
        return $this->client->request('GET', '/api/v1/communities/{productId}/posts', ['productId' => $productId]);
    }

    /** POST /api/v1/communities/{productId}/posts · operationId: community_createPost · requires bearer JWT (tenant scoping server-side via RLS) */
    public function community_createPost(string $productId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/communities/{productId}/posts', ['productId' => $productId], body: $body);
    }

    /** POST /api/v1/community-platform/events · operationId: communityPlatform_createEvent · requires bearer JWT (tenant scoping server-side via RLS) */
    public function communityPlatform_createEvent(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/community-platform/events', body: $body);
    }

    /** POST /api/v1/community-platform/groups · operationId: communityPlatform_createGroup · requires bearer JWT (tenant scoping server-side via RLS) */
    public function communityPlatform_createGroup(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/community-platform/groups', body: $body);
    }

    /** POST /api/v1/consent-center/consent-versions · operationId: consentPrivacy_createVersion · requires bearer JWT (tenant scoping server-side via RLS) */
    public function consentPrivacy_createVersion(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/consent-center/consent-versions', body: $body);
    }

    /** GET /api/v1/consent-center/consents · operationId: consentPrivacy_listConsents · requires bearer JWT (tenant scoping server-side via RLS) */
    public function consentPrivacy_listConsents(): mixed
    {
        return $this->client->request('GET', '/api/v1/consent-center/consents');
    }

    /** POST /api/v1/consent-center/consents · operationId: consentPrivacy_setConsent · requires bearer JWT (tenant scoping server-side via RLS) */
    public function consentPrivacy_setConsent(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/consent-center/consents', body: $body);
    }

    /** GET /api/v1/consent-center/privacy-requests · operationId: consentPrivacy_listRequests · requires bearer JWT (tenant scoping server-side via RLS) */
    public function consentPrivacy_listRequests(): mixed
    {
        return $this->client->request('GET', '/api/v1/consent-center/privacy-requests');
    }

    /** POST /api/v1/consent-center/privacy-requests · operationId: consentPrivacy_createRequest · requires bearer JWT (tenant scoping server-side via RLS) */
    public function consentPrivacy_createRequest(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/consent-center/privacy-requests', body: $body);
    }

    /** GET /api/v1/content-intelligence/assets · operationId: contentIntelligence_listAssets · requires bearer JWT (tenant scoping server-side via RLS) */
    public function contentIntelligence_listAssets(): mixed
    {
        return $this->client->request('GET', '/api/v1/content-intelligence/assets');
    }

    /** POST /api/v1/content-intelligence/assets · operationId: contentIntelligence_registerAsset · requires bearer JWT (tenant scoping server-side via RLS) */
    public function contentIntelligence_registerAsset(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/content-intelligence/assets', body: $body);
    }

    /** GET /api/v1/content-intelligence/assets/{assetId}/tags · operationId: contentIntelligence_listTags · requires bearer JWT (tenant scoping server-side via RLS) */
    public function contentIntelligence_listTags(string $assetId): mixed
    {
        return $this->client->request('GET', '/api/v1/content-intelligence/assets/{assetId}/tags', ['assetId' => $assetId]);
    }

    /** POST /api/v1/content-intelligence/classifications · operationId: contentIntelligence_classifyAsset · requires bearer JWT (tenant scoping server-side via RLS) */
    public function contentIntelligence_classifyAsset(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/content-intelligence/classifications', body: $body);
    }

    /** POST /api/v1/content-intelligence/tags · operationId: contentIntelligence_tagAsset · requires bearer JWT (tenant scoping server-side via RLS) */
    public function contentIntelligence_tagAsset(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/content-intelligence/tags', body: $body);
    }

    /** GET /api/v1/content-intelligence/transcode-jobs · operationId: contentIntelligence_listTranscodes · requires bearer JWT (tenant scoping server-side via RLS) */
    public function contentIntelligence_listTranscodes(): mixed
    {
        return $this->client->request('GET', '/api/v1/content-intelligence/transcode-jobs');
    }

    /** POST /api/v1/content-intelligence/transcode-jobs · operationId: contentIntelligence_createTranscode · requires bearer JWT (tenant scoping server-side via RLS) */
    public function contentIntelligence_createTranscode(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/content-intelligence/transcode-jobs', body: $body);
    }

    /** POST /api/v1/contracts-clm/approvals · operationId: contractLifecycle_addApproval · requires bearer JWT (tenant scoping server-side via RLS) */
    public function contractLifecycle_addApproval(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/contracts-clm/approvals', body: $body);
    }

    /** POST /api/v1/contracts-clm/clauses · operationId: contractLifecycle_addClause · requires bearer JWT (tenant scoping server-side via RLS) */
    public function contractLifecycle_addClause(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/contracts-clm/clauses', body: $body);
    }

    /** GET /api/v1/contracts-clm/contracts/{contractId}/approvals · operationId: contractLifecycle_listApprovals · requires bearer JWT (tenant scoping server-side via RLS) */
    public function contractLifecycle_listApprovals(string $contractId): mixed
    {
        return $this->client->request('GET', '/api/v1/contracts-clm/contracts/{contractId}/approvals', ['contractId' => $contractId]);
    }

    /** GET /api/v1/contracts-clm/contracts/{contractId}/clauses · operationId: contractLifecycle_listClauses · requires bearer JWT (tenant scoping server-side via RLS) */
    public function contractLifecycle_listClauses(string $contractId): mixed
    {
        return $this->client->request('GET', '/api/v1/contracts-clm/contracts/{contractId}/clauses', ['contractId' => $contractId]);
    }

    /** GET /api/v1/contracts-clm/contracts/{contractId}/obligations · operationId: contractLifecycle_listObligations · requires bearer JWT (tenant scoping server-side via RLS) */
    public function contractLifecycle_listObligations(string $contractId): mixed
    {
        return $this->client->request('GET', '/api/v1/contracts-clm/contracts/{contractId}/obligations', ['contractId' => $contractId]);
    }

    /** POST /api/v1/contracts-clm/obligations · operationId: contractLifecycle_addObligation · requires bearer JWT (tenant scoping server-side via RLS) */
    public function contractLifecycle_addObligation(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/contracts-clm/obligations', body: $body);
    }

    /** GET /api/v1/contracts-clm/renewals · operationId: contractLifecycle_listRenewals · requires bearer JWT (tenant scoping server-side via RLS) */
    public function contractLifecycle_listRenewals(): mixed
    {
        return $this->client->request('GET', '/api/v1/contracts-clm/renewals');
    }

    /** POST /api/v1/contracts-clm/renewals · operationId: contractLifecycle_scheduleRenewal · requires bearer JWT (tenant scoping server-side via RLS) */
    public function contractLifecycle_scheduleRenewal(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/contracts-clm/renewals', body: $body);
    }

    /** POST /api/v1/contracts-clm/versions · operationId: contractLifecycle_versionContract · requires bearer JWT (tenant scoping server-side via RLS) */
    public function contractLifecycle_versionContract(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/contracts-clm/versions', body: $body);
    }

    /** GET /api/v1/coupons · operationId: coupon_listCoupons · requires bearer JWT (tenant scoping server-side via RLS) */
    public function coupon_listCoupons(): mixed
    {
        return $this->client->request('GET', '/api/v1/coupons');
    }

    /** POST /api/v1/coupons · operationId: coupon_createCoupon · requires bearer JWT (tenant scoping server-side via RLS) */
    public function coupon_createCoupon(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/coupons', body: $body);
    }

    /** POST /api/v1/coupons/validate · operationId: coupon_validateCoupon · requires bearer JWT (tenant scoping server-side via RLS) */
    public function coupon_validateCoupon(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/coupons/validate', body: $body);
    }

    /** GET /api/v1/courses/{productId}/chapters · operationId: course_listChapters · requires bearer JWT (tenant scoping server-side via RLS) */
    public function course_listChapters(string $productId): mixed
    {
        return $this->client->request('GET', '/api/v1/courses/{productId}/chapters', ['productId' => $productId]);
    }

    /** POST /api/v1/courses/{productId}/chapters · operationId: course_createChapter · requires bearer JWT (tenant scoping server-side via RLS) */
    public function course_createChapter(string $productId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/courses/{productId}/chapters', ['productId' => $productId], body: $body);
    }

    /** POST /api/v1/courses/{productId}/enroll · operationId: course_enroll · requires bearer JWT (tenant scoping server-side via RLS) */
    public function course_enroll(string $productId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/courses/{productId}/enroll', ['productId' => $productId], body: $body);
    }

    /** GET /api/v1/courses/{productId}/enrollment · operationId: course_getEnrollment · requires bearer JWT (tenant scoping server-side via RLS) */
    public function course_getEnrollment(string $productId): mixed
    {
        return $this->client->request('GET', '/api/v1/courses/{productId}/enrollment', ['productId' => $productId]);
    }

    /** POST /api/v1/courses/{productId}/lessons · operationId: course_createLesson · requires bearer JWT (tenant scoping server-side via RLS) */
    public function course_createLesson(string $productId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/courses/{productId}/lessons', ['productId' => $productId], body: $body);
    }

    /** POST /api/v1/courses/{productId}/progress · operationId: course_updateProgress · requires bearer JWT (tenant scoping server-side via RLS) */
    public function course_updateProgress(string $productId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/courses/{productId}/progress', ['productId' => $productId], body: $body);
    }

    /** GET /api/v1/creator/digital · operationId: creator_listMyDigital · requires bearer JWT (tenant scoping server-side via RLS) */
    public function creator_listMyDigital(): mixed
    {
        return $this->client->request('GET', '/api/v1/creator/digital');
    }

    /** POST /api/v1/creator/digital · operationId: creator_createDigital · requires bearer JWT (tenant scoping server-side via RLS) */
    public function creator_createDigital(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/creator/digital', body: $body);
    }

    /** POST /api/v1/creator/digital/{productId}/private-artifact · operationId: creator_uploadDigitalArtifact · requires bearer JWT (tenant scoping server-side via RLS) */
    public function creator_uploadDigitalArtifact(string $productId): mixed
    {
        return $this->client->request('POST', '/api/v1/creator/digital/{productId}/private-artifact', ['productId' => $productId]);
    }

    /** POST /api/v1/creator/digital/mint-licenses · operationId: creator_mintLicenses · requires bearer JWT (tenant scoping server-side via RLS) */
    public function creator_mintLicenses(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/creator/digital/mint-licenses', body: $body);
    }

    /** POST /api/v1/creator/digital/private · operationId: creator_createPrivateDigital · requires bearer JWT (tenant scoping server-side via RLS) */
    public function creator_createPrivateDigital(): mixed
    {
        return $this->client->request('POST', '/api/v1/creator/digital/private');
    }

    /** GET /api/v1/creator/leaderboard · operationId: creator_leaderboard · requires bearer JWT (tenant scoping server-side via RLS) */
    public function creator_leaderboard(): mixed
    {
        return $this->client->request('GET', '/api/v1/creator/leaderboard');
    }

    /** GET /api/v1/creator/library · operationId: creator_myLibrary · requires bearer JWT (tenant scoping server-side via RLS) */
    public function creator_myLibrary(): mixed
    {
        return $this->client->request('GET', '/api/v1/creator/library');
    }

    /** GET /api/v1/creator/library/{digitalProductId}/content · operationId: creator_downloadPrivateContent · requires bearer JWT (tenant scoping server-side via RLS) */
    public function creator_downloadPrivateContent(string $digitalProductId): mixed
    {
        return $this->client->request('GET', '/api/v1/creator/library/{digitalProductId}/content', ['digitalProductId' => $digitalProductId]);
    }

    /** POST /api/v1/creator/library/{digitalProductId}/download · operationId: creator_download · requires bearer JWT (tenant scoping server-side via RLS) */
    public function creator_download(string $digitalProductId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/creator/library/{digitalProductId}/download', ['digitalProductId' => $digitalProductId], body: $body);
    }

    /** POST /api/v1/creator/licenses/verify · operationId: creator_verifyLicense · requires bearer JWT (tenant scoping server-side via RLS) */
    public function creator_verifyLicense(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/creator/licenses/verify', body: $body);
    }

    /** GET /api/v1/creator/onboarding · operationId: creator_getOnboarding · requires bearer JWT (tenant scoping server-side via RLS) */
    public function creator_getOnboarding(): mixed
    {
        return $this->client->request('GET', '/api/v1/creator/onboarding');
    }

    /** POST /api/v1/creator/onboarding/complete · operationId: creator_completeStep · requires bearer JWT (tenant scoping server-side via RLS) */
    public function creator_completeStep(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/creator/onboarding/complete', body: $body);
    }

    /** PUT /api/v1/creator/onboarding/payment · operationId: creator_saveOnboardingPayment · requires bearer JWT (tenant scoping server-side via RLS) */
    public function creator_saveOnboardingPayment(array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/creator/onboarding/payment', body: $body);
    }

    /** POST /api/v1/creator/progress · operationId: creator_upsertProgress · requires bearer JWT (tenant scoping server-side via RLS) */
    public function creator_upsertProgress(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/creator/progress', body: $body);
    }

    /** GET /api/v1/creator/progress/{digitalProductId} · operationId: creator_getProgress · requires bearer JWT (tenant scoping server-side via RLS) */
    public function creator_getProgress(string $digitalProductId): mixed
    {
        return $this->client->request('GET', '/api/v1/creator/progress/{digitalProductId}', ['digitalProductId' => $digitalProductId]);
    }

    /** GET /api/v1/creator/stats · operationId: creator_myCreatorStats · requires bearer JWT (tenant scoping server-side via RLS) */
    public function creator_myCreatorStats(): mixed
    {
        return $this->client->request('GET', '/api/v1/creator/stats');
    }

    /** POST /api/v1/crm/churn/{userId} · operationId: customer360_churn · requires bearer JWT (tenant scoping server-side via RLS) */
    public function customer360_churn(string $userId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/crm/churn/{userId}', ['userId' => $userId], body: $body);
    }

    /** GET /api/v1/crm/profiles/{userId} · operationId: customer360_getProfile · requires bearer JWT (tenant scoping server-side via RLS) */
    public function customer360_getProfile(string $userId): mixed
    {
        return $this->client->request('GET', '/api/v1/crm/profiles/{userId}', ['userId' => $userId]);
    }

    /** GET /api/v1/crm/profiles/{userId}/timeline · operationId: customer360_timeline · requires bearer JWT (tenant scoping server-side via RLS) */
    public function customer360_timeline(string $userId): mixed
    {
        return $this->client->request('GET', '/api/v1/crm/profiles/{userId}/timeline', ['userId' => $userId]);
    }

    /** POST /api/v1/crm/support-tickets · operationId: customer360_createTicket · requires bearer JWT (tenant scoping server-side via RLS) */
    public function customer360_createTicket(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/crm/support-tickets', body: $body);
    }

    /** PATCH /api/v1/crm/support-tickets/{id} · operationId: customer360_updateTicket · requires bearer JWT (tenant scoping server-side via RLS) */
    public function customer360_updateTicket(string $id, array $body): mixed
    {
        return $this->client->request('PATCH', '/api/v1/crm/support-tickets/{id}', ['id' => $id], body: $body);
    }

    /** POST /api/v1/crm/support-tickets/{id}/escalate · operationId: customer360_escalateTicket · requires bearer JWT (tenant scoping server-side via RLS) */
    public function customer360_escalateTicket(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/crm/support-tickets/{id}/escalate', ['id' => $id], body: $body);
    }

    /** GET /api/v1/crm/support-tickets/mine · operationId: customer360_myTickets · requires bearer JWT (tenant scoping server-side via RLS) */
    public function customer360_myTickets(): mixed
    {
        return $this->client->request('GET', '/api/v1/crm/support-tickets/mine');
    }

    /** GET /api/v1/crm/support-tickets/queue · operationId: customer360_supportQueue · requires bearer JWT (tenant scoping server-side via RLS) */
    public function customer360_supportQueue(): mixed
    {
        return $this->client->request('GET', '/api/v1/crm/support-tickets/queue');
    }

    /** GET /api/v1/currency/audit · operationId: currency_auditLog · public endpoint (no bearer token required) */
    public function currency_auditLog(): mixed
    {
        return $this->client->request('GET', '/api/v1/currency/audit');
    }

    /** GET /api/v1/currency/config · operationId: currency_getConfig · public endpoint (no bearer token required) */
    public function currency_getConfig(): mixed
    {
        return $this->client->request('GET', '/api/v1/currency/config');
    }

    /** PUT /api/v1/currency/config · operationId: currency_putConfig · public endpoint (no bearer token required) */
    public function currency_putConfig(array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/currency/config', body: $body);
    }

    /** POST /api/v1/currency/config/default-currency/confirm · operationId: currency_defaultCurrencyConfirm · public endpoint (no bearer token required) */
    public function currency_defaultCurrencyConfirm(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/currency/config/default-currency/confirm', body: $body);
    }

    /** POST /api/v1/currency/config/default-currency/preview · operationId: currency_defaultCurrencyPreview · public endpoint (no bearer token required) */
    public function currency_defaultCurrencyPreview(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/currency/config/default-currency/preview', body: $body);
    }

    /** GET /api/v1/currency/convert · operationId: currency_convert · public endpoint (no bearer token required) */
    public function currency_convert(): mixed
    {
        return $this->client->request('GET', '/api/v1/currency/convert');
    }

    /** GET /api/v1/currency/listing-currencies · operationId: currency_listingCurrencies · public endpoint (no bearer token required) */
    public function currency_listingCurrencies(): mixed
    {
        return $this->client->request('GET', '/api/v1/currency/listing-currencies');
    }

    /** GET /api/v1/currency/listing-price/{entityType}/{entityId} · operationId: currency_listingPrice · requires bearer JWT (tenant scoping server-side via RLS) */
    public function currency_listingPrice(string $entityType, string $entityId): mixed
    {
        return $this->client->request('GET', '/api/v1/currency/listing-price/{entityType}/{entityId}', ['entityType' => $entityType, 'entityId' => $entityId]);
    }

    /** POST /api/v1/currency/listing-prices · operationId: currency_listingPricesBatch · requires bearer JWT (tenant scoping server-side via RLS) */
    public function currency_listingPricesBatch(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/currency/listing-prices', body: $body);
    }

    /** GET /api/v1/currency/provider-credential · operationId: currency_getProviderCredential · public endpoint (no bearer token required) */
    public function currency_getProviderCredential(): mixed
    {
        return $this->client->request('GET', '/api/v1/currency/provider-credential');
    }

    /** PUT /api/v1/currency/provider-credential · operationId: currency_putProviderCredential · public endpoint (no bearer token required) */
    public function currency_putProviderCredential(array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/currency/provider-credential', body: $body);
    }

    /** POST /api/v1/currency/quote · operationId: currency_quote · requires bearer JWT (tenant scoping server-side via RLS) */
    public function currency_quote(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/currency/quote', body: $body);
    }

    /** GET /api/v1/currency/rates · operationId: currency_rates · public endpoint (no bearer token required) */
    public function currency_rates(): mixed
    {
        return $this->client->request('GET', '/api/v1/currency/rates');
    }

    /** PUT /api/v1/currency/rates/manual · operationId: currency_putManualRate · public endpoint (no bearer token required) */
    public function currency_putManualRate(array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/currency/rates/manual', body: $body);
    }

    /** GET /api/v1/currency/sync · operationId: currency_getSyncStatus · public endpoint (no bearer token required) */
    public function currency_getSyncStatus(): mixed
    {
        return $this->client->request('GET', '/api/v1/currency/sync');
    }

    /** POST /api/v1/currency/sync · operationId: currency_triggerSync · public endpoint (no bearer token required) */
    public function currency_triggerSync(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/currency/sync', body: $body);
    }

    /** POST /api/v1/currency/test-conversion · operationId: currency_adminTestConversion · public endpoint (no bearer token required) */
    public function currency_adminTestConversion(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/currency/test-conversion', body: $body);
    }

    /** GET /api/v1/customer-care/agents · operationId: customerCareWorkforce_listProfiles · requires bearer JWT (tenant scoping server-side via RLS) */
    public function customerCareWorkforce_listProfiles(): mixed
    {
        return $this->client->request('GET', '/api/v1/customer-care/agents');
    }

    /** GET /api/v1/customer-care/analytics · operationId: customerCareWorkforce_listAnalytics · requires bearer JWT (tenant scoping server-side via RLS) */
    public function customerCareWorkforce_listAnalytics(): mixed
    {
        return $this->client->request('GET', '/api/v1/customer-care/analytics');
    }

    /** POST /api/v1/customer-care/analytics · operationId: customerCareWorkforce_upsertAnalytics · requires bearer JWT (tenant scoping server-side via RLS) */
    public function customerCareWorkforce_upsertAnalytics(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/customer-care/analytics', body: $body);
    }

    /** GET /api/v1/customer-care/conversations · operationId: customerCareWorkforce_listConversations · requires bearer JWT (tenant scoping server-side via RLS) */
    public function customerCareWorkforce_listConversations(): mixed
    {
        return $this->client->request('GET', '/api/v1/customer-care/conversations');
    }

    /** POST /api/v1/customer-care/conversations · operationId: customerCareWorkforce_createConversation · requires bearer JWT (tenant scoping server-side via RLS) */
    public function customerCareWorkforce_createConversation(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/customer-care/conversations', body: $body);
    }

    /** PATCH /api/v1/customer-care/conversations/{id} · operationId: customerCareWorkforce_updateConversation · requires bearer JWT (tenant scoping server-side via RLS) */
    public function customerCareWorkforce_updateConversation(string $id, array $body): mixed
    {
        return $this->client->request('PATCH', '/api/v1/customer-care/conversations/{id}', ['id' => $id], body: $body);
    }

    /** POST /api/v1/customer-care/conversations/{id}/messages · operationId: customerCareWorkforce_appendMessage · requires bearer JWT (tenant scoping server-side via RLS) */
    public function customerCareWorkforce_appendMessage(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/customer-care/conversations/{id}/messages', ['id' => $id], body: $body);
    }

    /** GET /api/v1/customer-care/escalations · operationId: customerCareWorkforce_listEscalations · requires bearer JWT (tenant scoping server-side via RLS) */
    public function customerCareWorkforce_listEscalations(): mixed
    {
        return $this->client->request('GET', '/api/v1/customer-care/escalations');
    }

    /** POST /api/v1/customer-care/escalations · operationId: customerCareWorkforce_createEscalation · requires bearer JWT (tenant scoping server-side via RLS) */
    public function customerCareWorkforce_createEscalation(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/customer-care/escalations', body: $body);
    }

    /** POST /api/v1/customer-care/escalations/{id}/resolve · operationId: customerCareWorkforce_resolveEscalation · requires bearer JWT (tenant scoping server-side via RLS) */
    public function customerCareWorkforce_resolveEscalation(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/customer-care/escalations/{id}/resolve', ['id' => $id], body: $body);
    }

    /** POST /api/v1/customer-care/identities · operationId: customerCareWorkforce_assignIdentities · requires bearer JWT (tenant scoping server-side via RLS) */
    public function customerCareWorkforce_assignIdentities(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/customer-care/identities', body: $body);
    }

    /** GET /api/v1/customer-care/supervision · operationId: customerCareWorkforce_listSupervisionEvents · requires bearer JWT (tenant scoping server-side via RLS) */
    public function customerCareWorkforce_listSupervisionEvents(): mixed
    {
        return $this->client->request('GET', '/api/v1/customer-care/supervision');
    }

    /** POST /api/v1/customer-care/supervision · operationId: customerCareWorkforce_createSupervisionEvent · requires bearer JWT (tenant scoping server-side via RLS) */
    public function customerCareWorkforce_createSupervisionEvent(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/customer-care/supervision', body: $body);
    }

    /** POST /api/v1/customer-care/visual-discovery · operationId: customerCareWorkforce_visualDiscoveryConversational · requires bearer JWT (tenant scoping server-side via RLS) */
    public function customerCareWorkforce_visualDiscoveryConversational(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/customer-care/visual-discovery', body: $body);
    }

    /** GET /api/v1/customer/invoices · operationId: invoice_listCustomerInvoices · requires bearer JWT (tenant scoping server-side via RLS) */
    public function invoice_listCustomerInvoices(): mixed
    {
        return $this->client->request('GET', '/api/v1/customer/invoices');
    }

    /** GET /api/v1/customer/invoices/{id} · operationId: invoice_getCustomerInvoice · requires bearer JWT (tenant scoping server-side via RLS) */
    public function invoice_getCustomerInvoice(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/customer/invoices/{id}', ['id' => $id]);
    }

    /** POST /api/v1/customer/invoices/{id}/pay · operationId: invoice_initiatePayment · requires bearer JWT (tenant scoping server-side via RLS) */
    public function invoice_initiatePayment(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/customer/invoices/{id}/pay', ['id' => $id], body: $body);
    }

    /** GET /api/v1/customer/invoices/{id}/pdf · operationId: invoice_downloadCustomerInvoicePdf · requires bearer JWT (tenant scoping server-side via RLS) */
    public function invoice_downloadCustomerInvoicePdf(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/customer/invoices/{id}/pdf', ['id' => $id]);
    }

    /** GET /api/v1/data-governance/catalog · operationId: dataGovernance_listCatalog · requires bearer JWT (tenant scoping server-side via RLS) */
    public function dataGovernance_listCatalog(): mixed
    {
        return $this->client->request('GET', '/api/v1/data-governance/catalog');
    }

    /** POST /api/v1/data-governance/catalog · operationId: dataGovernance_createCatalog · requires bearer JWT (tenant scoping server-side via RLS) */
    public function dataGovernance_createCatalog(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/data-governance/catalog', body: $body);
    }

    /** GET /api/v1/data-governance/compliance-reports · operationId: dataGovernance_complianceReports · requires bearer JWT (tenant scoping server-side via RLS) */
    public function dataGovernance_complianceReports(): mixed
    {
        return $this->client->request('GET', '/api/v1/data-governance/compliance-reports');
    }

    /** GET /api/v1/data-governance/quality-reports · operationId: dataGovernance_qualityReports · requires bearer JWT (tenant scoping server-side via RLS) */
    public function dataGovernance_qualityReports(): mixed
    {
        return $this->client->request('GET', '/api/v1/data-governance/quality-reports');
    }

    /** GET /api/v1/data-mesh/contracts · operationId: dataMesh_listContracts · requires bearer JWT (tenant scoping server-side via RLS) */
    public function dataMesh_listContracts(): mixed
    {
        return $this->client->request('GET', '/api/v1/data-mesh/contracts');
    }

    /** POST /api/v1/data-mesh/contracts · operationId: dataMesh_createContract · requires bearer JWT (tenant scoping server-side via RLS) */
    public function dataMesh_createContract(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/data-mesh/contracts', body: $body);
    }

    /** GET /api/v1/data-mesh/products · operationId: dataMesh_listProducts · requires bearer JWT (tenant scoping server-side via RLS) */
    public function dataMesh_listProducts(): mixed
    {
        return $this->client->request('GET', '/api/v1/data-mesh/products');
    }

    /** POST /api/v1/data-mesh/products · operationId: dataMesh_createProduct · requires bearer JWT (tenant scoping server-side via RLS) */
    public function dataMesh_createProduct(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/data-mesh/products', body: $body);
    }

    /** POST /api/v1/data-platform/etl-jobs · operationId: dataPlatform_createEtl · requires bearer JWT (tenant scoping server-side via RLS) */
    public function dataPlatform_createEtl(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/data-platform/etl-jobs', body: $body);
    }

    /** POST /api/v1/data-platform/lakes · operationId: dataPlatform_createLake · requires bearer JWT (tenant scoping server-side via RLS) */
    public function dataPlatform_createLake(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/data-platform/lakes', body: $body);
    }

    /** GET /api/v1/decision-management/tables · operationId: decisionManagement_listTables · requires bearer JWT (tenant scoping server-side via RLS) */
    public function decisionManagement_listTables(): mixed
    {
        return $this->client->request('GET', '/api/v1/decision-management/tables');
    }

    /** POST /api/v1/decision-management/tables · operationId: decisionManagement_createTable · requires bearer JWT (tenant scoping server-side via RLS) */
    public function decisionManagement_createTable(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/decision-management/tables', body: $body);
    }

    /** GET /api/v1/decision-management/trees · operationId: decisionManagement_listTrees · requires bearer JWT (tenant scoping server-side via RLS) */
    public function decisionManagement_listTrees(): mixed
    {
        return $this->client->request('GET', '/api/v1/decision-management/trees');
    }

    /** POST /api/v1/decision-management/trees · operationId: decisionManagement_createTree · requires bearer JWT (tenant scoping server-side via RLS) */
    public function decisionManagement_createTree(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/decision-management/trees', body: $body);
    }

    /** GET /api/v1/delivery-framework/evolution-reviews · operationId: deliveryFramework_listEvolutionReviews · requires bearer JWT (tenant scoping server-side via RLS) */
    public function deliveryFramework_listEvolutionReviews(): mixed
    {
        return $this->client->request('GET', '/api/v1/delivery-framework/evolution-reviews');
    }

    /** POST /api/v1/delivery-framework/evolution-reviews · operationId: deliveryFramework_createEvolutionReview · requires bearer JWT (tenant scoping server-side via RLS) */
    public function deliveryFramework_createEvolutionReview(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/delivery-framework/evolution-reviews', body: $body);
    }

    /** POST /api/v1/delivery-framework/evolution-reviews/{id}/complete · operationId: deliveryFramework_completeEvolutionReview · requires bearer JWT (tenant scoping server-side via RLS) */
    public function deliveryFramework_completeEvolutionReview(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/delivery-framework/evolution-reviews/{id}/complete', ['id' => $id], body: $body);
    }

    /** GET /api/v1/delivery-framework/pipelines · operationId: deliveryFramework_listPipelines · requires bearer JWT (tenant scoping server-side via RLS) */
    public function deliveryFramework_listPipelines(): mixed
    {
        return $this->client->request('GET', '/api/v1/delivery-framework/pipelines');
    }

    /** POST /api/v1/delivery-framework/pipelines · operationId: deliveryFramework_createPipelineStage · requires bearer JWT (tenant scoping server-side via RLS) */
    public function deliveryFramework_createPipelineStage(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/delivery-framework/pipelines', body: $body);
    }

    /** POST /api/v1/delivery-framework/pipelines/{id}/gate · operationId: deliveryFramework_setGatePassed · requires bearer JWT (tenant scoping server-side via RLS) */
    public function deliveryFramework_setGatePassed(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/delivery-framework/pipelines/{id}/gate', ['id' => $id], body: $body);
    }

    /** GET /api/v1/delivery-framework/reference-implementations · operationId: deliveryFramework_listRefImpls · requires bearer JWT (tenant scoping server-side via RLS) */
    public function deliveryFramework_listRefImpls(): mixed
    {
        return $this->client->request('GET', '/api/v1/delivery-framework/reference-implementations');
    }

    /** POST /api/v1/delivery-framework/reference-implementations · operationId: deliveryFramework_addRefImpl · requires bearer JWT (tenant scoping server-side via RLS) */
    public function deliveryFramework_addRefImpl(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/delivery-framework/reference-implementations', body: $body);
    }

    /** GET /api/v1/delivery-framework/repositories · operationId: deliveryFramework_listRepositories · requires bearer JWT (tenant scoping server-side via RLS) */
    public function deliveryFramework_listRepositories(): mixed
    {
        return $this->client->request('GET', '/api/v1/delivery-framework/repositories');
    }

    /** POST /api/v1/delivery-framework/repositories · operationId: deliveryFramework_createRepository · requires bearer JWT (tenant scoping server-side via RLS) */
    public function deliveryFramework_createRepository(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/delivery-framework/repositories', body: $body);
    }

    /** POST /api/v1/delivery-framework/repositories/{id}/populate · operationId: deliveryFramework_markPopulated · requires bearer JWT (tenant scoping server-side via RLS) */
    public function deliveryFramework_markPopulated(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/delivery-framework/repositories/{id}/populate', ['id' => $id], body: $body);
    }

    /** GET /api/v1/delivery/addresses · operationId: delivery_listAddresses · requires bearer JWT (tenant scoping server-side via RLS) */
    public function delivery_listAddresses(): mixed
    {
        return $this->client->request('GET', '/api/v1/delivery/addresses');
    }

    /** POST /api/v1/delivery/addresses · operationId: delivery_createAddress · requires bearer JWT (tenant scoping server-side via RLS) */
    public function delivery_createAddress(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/delivery/addresses', body: $body);
    }

    /** PATCH /api/v1/delivery/addresses/{id} · operationId: delivery_updateAddress · requires bearer JWT (tenant scoping server-side via RLS) */
    public function delivery_updateAddress(string $id, array $body): mixed
    {
        return $this->client->request('PATCH', '/api/v1/delivery/addresses/{id}', ['id' => $id], body: $body);
    }

    /** DELETE /api/v1/delivery/addresses/{id} · operationId: delivery_deleteAddress · requires bearer JWT (tenant scoping server-side via RLS) */
    public function delivery_deleteAddress(string $id): mixed
    {
        return $this->client->request('DELETE', '/api/v1/delivery/addresses/{id}', ['id' => $id]);
    }

    /** POST /api/v1/delivery/options · operationId: delivery_listOptions · requires bearer JWT (tenant scoping server-side via RLS) */
    public function delivery_listOptions(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/delivery/options', body: $body);
    }

    /** GET /api/v1/delivery/orders/{orderId}/shipments · operationId: delivery_orderShipments · requires bearer JWT (tenant scoping server-side via RLS) */
    public function delivery_orderShipments(string $orderId): mixed
    {
        return $this->client->request('GET', '/api/v1/delivery/orders/{orderId}/shipments', ['orderId' => $orderId]);
    }

    /** GET /api/v1/delivery/orders/{orderId}/tracking · operationId: delivery_trackOrder · requires bearer JWT (tenant scoping server-side via RLS) */
    public function delivery_trackOrder(string $orderId): mixed
    {
        return $this->client->request('GET', '/api/v1/delivery/orders/{orderId}/tracking', ['orderId' => $orderId]);
    }

    /** GET /api/v1/delivery/pickup-parcels · operationId: delivery_myPickupParcels · requires bearer JWT (tenant scoping server-side via RLS) */
    public function delivery_myPickupParcels(): mixed
    {
        return $this->client->request('GET', '/api/v1/delivery/pickup-parcels');
    }

    /** GET /api/v1/delivery/pickup-points · operationId: delivery_pickupPoints · requires bearer JWT (tenant scoping server-side via RLS) */
    public function delivery_pickupPoints(): mixed
    {
        return $this->client->request('GET', '/api/v1/delivery/pickup-points');
    }

    /** POST /api/v1/delivery/quotes · operationId: delivery_createQuote · requires bearer JWT (tenant scoping server-side via RLS) */
    public function delivery_createQuote(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/delivery/quotes', body: $body);
    }

    /** GET /api/v1/delivery/quotes/{quoteRef} · operationId: delivery_getQuote · requires bearer JWT (tenant scoping server-side via RLS) */
    public function delivery_getQuote(string $quoteRef): mixed
    {
        return $this->client->request('GET', '/api/v1/delivery/quotes/{quoteRef}', ['quoteRef' => $quoteRef]);
    }

    /** GET /api/v1/delivery/returns · operationId: delivery_listReturns · requires bearer JWT (tenant scoping server-side via RLS) */
    public function delivery_listReturns(): mixed
    {
        return $this->client->request('GET', '/api/v1/delivery/returns');
    }

    /** POST /api/v1/delivery/returns · operationId: delivery_requestReturn · requires bearer JWT (tenant scoping server-side via RLS) */
    public function delivery_requestReturn(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/delivery/returns', body: $body);
    }

    /** GET /api/v1/delivery/returns/{id} · operationId: delivery_getReturn · requires bearer JWT (tenant scoping server-side via RLS) */
    public function delivery_getReturn(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/delivery/returns/{id}', ['id' => $id]);
    }

    /** GET /api/v1/delivery/returns/eligibility/{orderId} · operationId: delivery_returnEligibility · requires bearer JWT (tenant scoping server-side via RLS) */
    public function delivery_returnEligibility(string $orderId): mixed
    {
        return $this->client->request('GET', '/api/v1/delivery/returns/eligibility/{orderId}', ['orderId' => $orderId]);
    }

    /** POST /api/v1/delivery/shipments/{shipmentId}/confirm-delivery · operationId: delivery_confirmDelivery · requires bearer JWT (tenant scoping server-side via RLS) */
    public function delivery_confirmDelivery(string $shipmentId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/delivery/shipments/{shipmentId}/confirm-delivery', ['shipmentId' => $shipmentId], body: $body);
    }

    /** POST /api/v1/delivery/shipments/{shipmentId}/confirm-evidence · operationId: delivery_confirmDeliveryWithEvidence · requires bearer JWT (tenant scoping server-side via RLS) */
    public function delivery_confirmDeliveryWithEvidence(string $shipmentId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/delivery/shipments/{shipmentId}/confirm-evidence', ['shipmentId' => $shipmentId], body: $body);
    }

    /** POST /api/v1/delivery/shipments/{shipmentId}/delivery-code · operationId: delivery_requestDeliveryCode · requires bearer JWT (tenant scoping server-side via RLS) */
    public function delivery_requestDeliveryCode(string $shipmentId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/delivery/shipments/{shipmentId}/delivery-code', ['shipmentId' => $shipmentId], body: $body);
    }

    /** GET /api/v1/delivery/track/{trackingNumber} · operationId: delivery_trackShipment · requires bearer JWT (tenant scoping server-side via RLS) */
    public function delivery_trackShipment(string $trackingNumber): mixed
    {
        return $this->client->request('GET', '/api/v1/delivery/track/{trackingNumber}', ['trackingNumber' => $trackingNumber]);
    }

    /** GET /api/v1/developer/admin/apps · operationId: giftCardApiAdmin_listApps · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardApiAdmin_listApps(): mixed
    {
        return $this->client->request('GET', '/api/v1/developer/admin/apps');
    }

    /** PATCH /api/v1/developer/admin/apps/{userId} · operationId: giftCardApiAdmin_configureApp · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardApiAdmin_configureApp(string $userId, array $body): mixed
    {
        return $this->client->request('PATCH', '/api/v1/developer/admin/apps/{userId}', ['userId' => $userId], body: $body);
    }

    /** POST /api/v1/developer/admin/apps/{userId}/approval · operationId: giftCardApiAdmin_approveApp · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardApiAdmin_approveApp(string $userId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/developer/admin/apps/{userId}/approval', ['userId' => $userId], body: $body);
    }

    /** GET /api/v1/developer/admin/audit · operationId: giftCardApiAdmin_auditLog · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardApiAdmin_auditLog(): mixed
    {
        return $this->client->request('GET', '/api/v1/developer/admin/audit');
    }

    /** PATCH /api/v1/developer/admin/keys/{keyId} · operationId: giftCardApiAdmin_configureKey · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardApiAdmin_configureKey(string $keyId, array $body): mixed
    {
        return $this->client->request('PATCH', '/api/v1/developer/admin/keys/{keyId}', ['keyId' => $keyId], body: $body);
    }

    /** POST /api/v1/developer/admin/keys/{keyId}/revoke · operationId: giftCardApiAdmin_revokeKey · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardApiAdmin_revokeKey(string $keyId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/developer/admin/keys/{keyId}/revoke', ['keyId' => $keyId], body: $body);
    }

    /** GET /api/v1/developer/admin/usage · operationId: giftCardApiAdmin_usageStats · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardApiAdmin_usageStats(): mixed
    {
        return $this->client->request('GET', '/api/v1/developer/admin/usage');
    }

    /** GET /api/v1/developer/api-keys · operationId: developerPlatform_listKeys · requires bearer JWT (tenant scoping server-side via RLS) */
    public function developerPlatform_listKeys(): mixed
    {
        return $this->client->request('GET', '/api/v1/developer/api-keys');
    }

    /** POST /api/v1/developer/api-keys · operationId: developerPlatform_createKey · requires bearer JWT (tenant scoping server-side via RLS) */
    public function developerPlatform_createKey(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/developer/api-keys', body: $body);
    }

    /** DELETE /api/v1/developer/api-keys/{id} · operationId: developerPlatform_revokeKey · requires bearer JWT (tenant scoping server-side via RLS) */
    public function developerPlatform_revokeKey(string $id): mixed
    {
        return $this->client->request('DELETE', '/api/v1/developer/api-keys/{id}', ['id' => $id]);
    }

    /** POST /api/v1/developer/api-keys/{id}/rotate · operationId: developerPlatform_rotateKey · requires bearer JWT (tenant scoping server-side via RLS) */
    public function developerPlatform_rotateKey(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/developer/api-keys/{id}/rotate', ['id' => $id], body: $body);
    }

    /** POST /api/v1/developer/production-access · operationId: developerPlatform_productionAccessRequest · requires bearer JWT (tenant scoping server-side via RLS) */
    public function developerPlatform_productionAccessRequest(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/developer/production-access', body: $body);
    }

    /** GET /api/v1/developer/usage · operationId: developerPlatform_usage · requires bearer JWT (tenant scoping server-side via RLS) */
    public function developerPlatform_usage(): mixed
    {
        return $this->client->request('GET', '/api/v1/developer/usage');
    }

    /** GET /api/v1/developer/webhooks · operationId: developerPlatform_listHooks · requires bearer JWT (tenant scoping server-side via RLS) */
    public function developerPlatform_listHooks(): mixed
    {
        return $this->client->request('GET', '/api/v1/developer/webhooks');
    }

    /** POST /api/v1/developer/webhooks · operationId: developerPlatform_createHook · requires bearer JWT (tenant scoping server-side via RLS) */
    public function developerPlatform_createHook(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/developer/webhooks', body: $body);
    }

    /** DELETE /api/v1/developer/webhooks/{id} · operationId: developerPlatform_deleteHook · requires bearer JWT (tenant scoping server-side via RLS) */
    public function developerPlatform_deleteHook(string $id): mixed
    {
        return $this->client->request('DELETE', '/api/v1/developer/webhooks/{id}', ['id' => $id]);
    }

    /** POST /api/v1/developer/webhooks/{id}/rotate-secret · operationId: developerPlatform_rotateHookSecret · requires bearer JWT (tenant scoping server-side via RLS) */
    public function developerPlatform_rotateHookSecret(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/developer/webhooks/{id}/rotate-secret', ['id' => $id], body: $body);
    }

    /** POST /api/v1/developers/api-keys · operationId: developers_createKey · requires bearer JWT (tenant scoping server-side via RLS) */
    public function developers_createKey(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/developers/api-keys', body: $body);
    }

    /** POST /api/v1/developers/api-keys/{id}/rotate · operationId: developers_rotateKey · requires bearer JWT (tenant scoping server-side via RLS) */
    public function developers_rotateKey(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/developers/api-keys/{id}/rotate', ['id' => $id], body: $body);
    }

    /** GET /api/v1/developers/me · operationId: developers_me · public endpoint (no bearer token required) */
    public function developers_me(): mixed
    {
        return $this->client->request('GET', '/api/v1/developers/me');
    }

    /** GET /api/v1/developers/me/session · operationId: developers_meSession · requires bearer JWT (tenant scoping server-side via RLS) */
    public function developers_meSession(): mixed
    {
        return $this->client->request('GET', '/api/v1/developers/me/session');
    }

    /** POST /api/v1/digital-identity/credentials · operationId: digitalIdentity_createCredential · requires bearer JWT (tenant scoping server-side via RLS) */
    public function digitalIdentity_createCredential(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/digital-identity/credentials', body: $body);
    }

    /** GET /api/v1/digital-identity/identities/{identityId}/credentials · operationId: digitalIdentity_listCredentials · requires bearer JWT (tenant scoping server-side via RLS) */
    public function digitalIdentity_listCredentials(string $identityId): mixed
    {
        return $this->client->request('GET', '/api/v1/digital-identity/identities/{identityId}/credentials', ['identityId' => $identityId]);
    }

    /** POST /api/v1/digital-identity/trust-chains · operationId: digitalIdentity_addTrustChain · requires bearer JWT (tenant scoping server-side via RLS) */
    public function digitalIdentity_addTrustChain(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/digital-identity/trust-chains', body: $body);
    }

    /** GET /api/v1/digital-identity/users/{userId}/verifiable-credentials · operationId: digitalIdentity_listVcs · requires bearer JWT (tenant scoping server-side via RLS) */
    public function digitalIdentity_listVcs(string $userId): mixed
    {
        return $this->client->request('GET', '/api/v1/digital-identity/users/{userId}/verifiable-credentials', ['userId' => $userId]);
    }

    /** POST /api/v1/digital-identity/verifiable-credentials · operationId: digitalIdentity_issueVc · requires bearer JWT (tenant scoping server-side via RLS) */
    public function digitalIdentity_issueVc(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/digital-identity/verifiable-credentials', body: $body);
    }

    /** POST /api/v1/digital-identity/verifiable-credentials/{id}/revoke · operationId: digitalIdentity_revokeVc · requires bearer JWT (tenant scoping server-side via RLS) */
    public function digitalIdentity_revokeVc(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/digital-identity/verifiable-credentials/{id}/revoke', ['id' => $id], body: $body);
    }

    /** POST /api/v1/digital-identity/wallets · operationId: digitalIdentity_upsertWallet · requires bearer JWT (tenant scoping server-side via RLS) */
    public function digitalIdentity_upsertWallet(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/digital-identity/wallets', body: $body);
    }

    /** GET /api/v1/digital-twin-platform/networks · operationId: digitalTwinPlatform_listNetworks · requires bearer JWT (tenant scoping server-side via RLS) */
    public function digitalTwinPlatform_listNetworks(): mixed
    {
        return $this->client->request('GET', '/api/v1/digital-twin-platform/networks');
    }

    /** POST /api/v1/digital-twin-platform/networks · operationId: digitalTwinPlatform_createNetwork · requires bearer JWT (tenant scoping server-side via RLS) */
    public function digitalTwinPlatform_createNetwork(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/digital-twin-platform/networks', body: $body);
    }

    /** POST /api/v1/digital-twin-platform/networks/{id}/health · operationId: digitalTwinPlatform_updateHealth · requires bearer JWT (tenant scoping server-side via RLS) */
    public function digitalTwinPlatform_updateHealth(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/digital-twin-platform/networks/{id}/health', ['id' => $id], body: $body);
    }

    /** GET /api/v1/digital-twin-platform/replays · operationId: digitalTwinPlatform_listReplays · requires bearer JWT (tenant scoping server-side via RLS) */
    public function digitalTwinPlatform_listReplays(): mixed
    {
        return $this->client->request('GET', '/api/v1/digital-twin-platform/replays');
    }

    /** POST /api/v1/digital-twin-platform/replays · operationId: digitalTwinPlatform_createReplay · requires bearer JWT (tenant scoping server-side via RLS) */
    public function digitalTwinPlatform_createReplay(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/digital-twin-platform/replays', body: $body);
    }

    /** GET /api/v1/digital-twin/assets · operationId: digitalTwin_listAssets · requires bearer JWT (tenant scoping server-side via RLS) */
    public function digitalTwin_listAssets(): mixed
    {
        return $this->client->request('GET', '/api/v1/digital-twin/assets');
    }

    /** POST /api/v1/digital-twin/assets · operationId: digitalTwin_createAsset · requires bearer JWT (tenant scoping server-side via RLS) */
    public function digitalTwin_createAsset(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/digital-twin/assets', body: $body);
    }

    /** POST /api/v1/digital-twin/assets/{id}/events · operationId: digitalTwin_recordEvent · requires bearer JWT (tenant scoping server-side via RLS) */
    public function digitalTwin_recordEvent(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/digital-twin/assets/{id}/events', ['id' => $id], body: $body);
    }

    /** POST /api/v1/digital-twin/assets/{id}/metrics · operationId: digitalTwin_recordMetric · requires bearer JWT (tenant scoping server-side via RLS) */
    public function digitalTwin_recordMetric(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/digital-twin/assets/{id}/metrics', ['id' => $id], body: $body);
    }

    /** POST /api/v1/digital-twin/assets/{id}/simulate · operationId: digitalTwin_simulate · requires bearer JWT (tenant scoping server-side via RLS) */
    public function digitalTwin_simulate(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/digital-twin/assets/{id}/simulate', ['id' => $id], body: $body);
    }

    /** POST /api/v1/discovery/recompute · operationId: discoveryAdmin_recomputeHandler · requires bearer JWT (tenant scoping server-side via RLS) */
    public function discoveryAdmin_recomputeHandler(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/discovery/recompute', body: $body);
    }

    /** GET /api/v1/disputes · operationId: dispute_listDisputes · requires bearer JWT (tenant scoping server-side via RLS) */
    public function dispute_listDisputes(): mixed
    {
        return $this->client->request('GET', '/api/v1/disputes');
    }

    /** POST /api/v1/disputes · operationId: dispute_openDispute · requires bearer JWT (tenant scoping server-side via RLS) */
    public function dispute_openDispute(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/disputes', body: $body);
    }

    /** PUT /api/v1/disputes/{id}/resolve · operationId: dispute_resolveDispute · requires bearer JWT (tenant scoping server-side via RLS) */
    public function dispute_resolveDispute(string $id, array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/disputes/{id}/resolve', ['id' => $id], body: $body);
    }

    /** POST /api/v1/documentation/pages · operationId: documentationArchitecture_addPage · requires bearer JWT (tenant scoping server-side via RLS) */
    public function documentationArchitecture_addPage(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/documentation/pages', body: $body);
    }

    /** GET /api/v1/documentation/volumes · operationId: documentationArchitecture_listVolumes · requires bearer JWT (tenant scoping server-side via RLS) */
    public function documentationArchitecture_listVolumes(): mixed
    {
        return $this->client->request('GET', '/api/v1/documentation/volumes');
    }

    /** POST /api/v1/documentation/volumes · operationId: documentationArchitecture_createVolume · requires bearer JWT (tenant scoping server-side via RLS) */
    public function documentationArchitecture_createVolume(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/documentation/volumes', body: $body);
    }

    /** GET /api/v1/documentation/volumes/{volumeId}/pages · operationId: documentationArchitecture_listPages · requires bearer JWT (tenant scoping server-side via RLS) */
    public function documentationArchitecture_listPages(string $volumeId): mixed
    {
        return $this->client->request('GET', '/api/v1/documentation/volumes/{volumeId}/pages', ['volumeId' => $volumeId]);
    }

    /** GET /api/v1/ecosystem/apps · operationId: ecosystem_listApps · requires bearer JWT (tenant scoping server-side via RLS) */
    public function ecosystem_listApps(): mixed
    {
        return $this->client->request('GET', '/api/v1/ecosystem/apps');
    }

    /** POST /api/v1/ecosystem/apps · operationId: ecosystem_createApp · requires bearer JWT (tenant scoping server-side via RLS) */
    public function ecosystem_createApp(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/ecosystem/apps', body: $body);
    }

    /** POST /api/v1/ecosystem/apps/{id}/install · operationId: ecosystem_installApp · requires bearer JWT (tenant scoping server-side via RLS) */
    public function ecosystem_installApp(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/ecosystem/apps/{id}/install', ['id' => $id], body: $body);
    }

    /** GET /api/v1/ecosystem/rules · operationId: ecosystem_listRules · requires bearer JWT (tenant scoping server-side via RLS) */
    public function ecosystem_listRules(): mixed
    {
        return $this->client->request('GET', '/api/v1/ecosystem/rules');
    }

    /** POST /api/v1/ecosystem/rules · operationId: ecosystem_createRule · requires bearer JWT (tenant scoping server-side via RLS) */
    public function ecosystem_createRule(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/ecosystem/rules', body: $body);
    }

    /** GET /api/v1/ecosystem/tenants · operationId: ecosystem_listTenants · requires bearer JWT (tenant scoping server-side via RLS) */
    public function ecosystem_listTenants(): mixed
    {
        return $this->client->request('GET', '/api/v1/ecosystem/tenants');
    }

    /** POST /api/v1/ecosystem/tenants · operationId: ecosystem_createTenant · requires bearer JWT (tenant scoping server-side via RLS) */
    public function ecosystem_createTenant(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/ecosystem/tenants', body: $body);
    }

    /** PUT /api/v1/ecosystem/tenants/{id}/plan · operationId: ecosystem_updateTenantPlan · requires bearer JWT (tenant scoping server-side via RLS) */
    public function ecosystem_updateTenantPlan(string $id, array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/ecosystem/tenants/{id}/plan', ['id' => $id], body: $body);
    }

    /** GET /api/v1/ecosystem/themes · operationId: ecosystem_listThemes · requires bearer JWT (tenant scoping server-side via RLS) */
    public function ecosystem_listThemes(): mixed
    {
        return $this->client->request('GET', '/api/v1/ecosystem/themes');
    }

    /** POST /api/v1/ecosystem/themes · operationId: ecosystem_createTheme · requires bearer JWT (tenant scoping server-side via RLS) */
    public function ecosystem_createTheme(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/ecosystem/themes', body: $body);
    }

    /** PUT /api/v1/ecosystem/themes/{id}/activate · operationId: ecosystem_activateTheme · requires bearer JWT (tenant scoping server-side via RLS) */
    public function ecosystem_activateTheme(string $id, array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/ecosystem/themes/{id}/activate', ['id' => $id], body: $body);
    }

    /** POST /api/v1/edge/cache · operationId: edgeOffline_upsertCache · requires bearer JWT (tenant scoping server-side via RLS) */
    public function edgeOffline_upsertCache(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/edge/cache', body: $body);
    }

    /** POST /api/v1/edge/conflicts · operationId: edgeOffline_openConflict · requires bearer JWT (tenant scoping server-side via RLS) */
    public function edgeOffline_openConflict(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/edge/conflicts', body: $body);
    }

    /** POST /api/v1/edge/conflicts/{id}/resolve · operationId: edgeOffline_resolveConflict · requires bearer JWT (tenant scoping server-side via RLS) */
    public function edgeOffline_resolveConflict(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/edge/conflicts/{id}/resolve', ['id' => $id], body: $body);
    }

    /** GET /api/v1/edge/devices · operationId: edgeOffline_listDevices · requires bearer JWT (tenant scoping server-side via RLS) */
    public function edgeOffline_listDevices(): mixed
    {
        return $this->client->request('GET', '/api/v1/edge/devices');
    }

    /** POST /api/v1/edge/devices · operationId: edgeOffline_registerDevice · requires bearer JWT (tenant scoping server-side via RLS) */
    public function edgeOffline_registerDevice(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/edge/devices', body: $body);
    }

    /** GET /api/v1/edge/queue · operationId: edgeOffline_listQueue · requires bearer JWT (tenant scoping server-side via RLS) */
    public function edgeOffline_listQueue(): mixed
    {
        return $this->client->request('GET', '/api/v1/edge/queue');
    }

    /** POST /api/v1/edge/queue · operationId: edgeOffline_enqueue · requires bearer JWT (tenant scoping server-side via RLS) */
    public function edgeOffline_enqueue(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/edge/queue', body: $body);
    }

    /** POST /api/v1/edge/queue/{id}/synced · operationId: edgeOffline_markSynced · requires bearer JWT (tenant scoping server-side via RLS) */
    public function edgeOffline_markSynced(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/edge/queue/{id}/synced', ['id' => $id], body: $body);
    }

    /** GET /api/v1/engineering-blueprint/standards · operationId: engineeringBlueprint_listStandards · requires bearer JWT (tenant scoping server-side via RLS) */
    public function engineeringBlueprint_listStandards(): mixed
    {
        return $this->client->request('GET', '/api/v1/engineering-blueprint/standards');
    }

    /** POST /api/v1/engineering-blueprint/standards · operationId: engineeringBlueprint_createStandard · requires bearer JWT (tenant scoping server-side via RLS) */
    public function engineeringBlueprint_createStandard(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/engineering-blueprint/standards', body: $body);
    }

    /** GET /api/v1/enterprise-assets/assets · operationId: enterpriseAsset_listAssets · requires bearer JWT (tenant scoping server-side via RLS) */
    public function enterpriseAsset_listAssets(): mixed
    {
        return $this->client->request('GET', '/api/v1/enterprise-assets/assets');
    }

    /** POST /api/v1/enterprise-assets/assets · operationId: enterpriseAsset_createAsset · requires bearer JWT (tenant scoping server-side via RLS) */
    public function enterpriseAsset_createAsset(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/enterprise-assets/assets', body: $body);
    }

    /** POST /api/v1/enterprise-assets/assets/{id}/assign · operationId: enterpriseAsset_assignAsset · requires bearer JWT (tenant scoping server-side via RLS) */
    public function enterpriseAsset_assignAsset(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/enterprise-assets/assets/{id}/assign', ['id' => $id], body: $body);
    }

    /** POST /api/v1/enterprise-assets/audits · operationId: enterpriseAsset_conductAudit · requires bearer JWT (tenant scoping server-side via RLS) */
    public function enterpriseAsset_conductAudit(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/enterprise-assets/audits', body: $body);
    }

    /** POST /api/v1/enterprise-assets/depreciation · operationId: enterpriseAsset_recordDepreciation · requires bearer JWT (tenant scoping server-side via RLS) */
    public function enterpriseAsset_recordDepreciation(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/enterprise-assets/depreciation', body: $body);
    }

    /** GET /api/v1/enterprise-assets/maintenance · operationId: enterpriseAsset_listMaintenance · requires bearer JWT (tenant scoping server-side via RLS) */
    public function enterpriseAsset_listMaintenance(): mixed
    {
        return $this->client->request('GET', '/api/v1/enterprise-assets/maintenance');
    }

    /** POST /api/v1/enterprise-assets/maintenance · operationId: enterpriseAsset_scheduleMaintenance · requires bearer JWT (tenant scoping server-side via RLS) */
    public function enterpriseAsset_scheduleMaintenance(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/enterprise-assets/maintenance', body: $body);
    }

    /** GET /api/v1/enterprise/ai-models · operationId: enterprisePlatform_listModels · requires bearer JWT (tenant scoping server-side via RLS) */
    public function enterprisePlatform_listModels(): mixed
    {
        return $this->client->request('GET', '/api/v1/enterprise/ai-models');
    }

    /** POST /api/v1/enterprise/ai-models · operationId: enterprisePlatform_createModel · requires bearer JWT (tenant scoping server-side via RLS) */
    public function enterprisePlatform_createModel(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/enterprise/ai-models', body: $body);
    }

    /** PUT /api/v1/enterprise/ai-models/{id}/deploy · operationId: enterprisePlatform_deployModel · requires bearer JWT (tenant scoping server-side via RLS) */
    public function enterprisePlatform_deployModel(string $id, array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/enterprise/ai-models/{id}/deploy', ['id' => $id], body: $body);
    }

    /** PUT /api/v1/enterprise/ai-models/{id}/retire · operationId: enterprisePlatform_retireModel · requires bearer JWT (tenant scoping server-side via RLS) */
    public function enterprisePlatform_retireModel(string $id, array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/enterprise/ai-models/{id}/retire', ['id' => $id], body: $body);
    }

    /** GET /api/v1/enterprise/ai-models/{modelId}/prompts · operationId: enterprisePlatform_listPrompts · requires bearer JWT (tenant scoping server-side via RLS) */
    public function enterprisePlatform_listPrompts(string $modelId): mixed
    {
        return $this->client->request('GET', '/api/v1/enterprise/ai-models/{modelId}/prompts', ['modelId' => $modelId]);
    }

    /** POST /api/v1/enterprise/ai-models/{modelId}/prompts · operationId: enterprisePlatform_createPrompt · requires bearer JWT (tenant scoping server-side via RLS) */
    public function enterprisePlatform_createPrompt(string $modelId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/enterprise/ai-models/{modelId}/prompts', ['modelId' => $modelId], body: $body);
    }

    /** GET /api/v1/enterprise/crm/customer-360 · operationId: enterprisePlatform_customer360 · requires bearer JWT (tenant scoping server-side via RLS) */
    public function enterprisePlatform_customer360(): mixed
    {
        return $this->client->request('GET', '/api/v1/enterprise/crm/customer-360');
    }

    /** GET /api/v1/enterprise/crm/customer-360/{userId} · operationId: enterprisePlatform_customer360_2 · requires bearer JWT (tenant scoping server-side via RLS) */
    public function enterprisePlatform_customer360_2(string $userId): mixed
    {
        return $this->client->request('GET', '/api/v1/enterprise/crm/customer-360/{userId}', ['userId' => $userId]);
    }

    /** GET /api/v1/enterprise/crm/segments · operationId: enterprisePlatform_listSegments · requires bearer JWT (tenant scoping server-side via RLS) */
    public function enterprisePlatform_listSegments(): mixed
    {
        return $this->client->request('GET', '/api/v1/enterprise/crm/segments');
    }

    /** POST /api/v1/enterprise/crm/segments · operationId: enterprisePlatform_createSegment · requires bearer JWT (tenant scoping server-side via RLS) */
    public function enterprisePlatform_createSegment(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/enterprise/crm/segments', body: $body);
    }

    /** GET /api/v1/enterprise/documents · operationId: enterprisePlatform_listDocs · requires bearer JWT (tenant scoping server-side via RLS) */
    public function enterprisePlatform_listDocs(): mixed
    {
        return $this->client->request('GET', '/api/v1/enterprise/documents');
    }

    /** POST /api/v1/enterprise/documents · operationId: enterprisePlatform_uploadDoc · requires bearer JWT (tenant scoping server-side via RLS) */
    public function enterprisePlatform_uploadDoc(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/enterprise/documents', body: $body);
    }

    /** GET /api/v1/enterprise/documents/{id} · operationId: enterprisePlatform_getDoc · requires bearer JWT (tenant scoping server-side via RLS) */
    public function enterprisePlatform_getDoc(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/enterprise/documents/{id}', ['id' => $id]);
    }

    /** GET /api/v1/enterprise/elevations · operationId: enterprisePlatform_listElevations · requires bearer JWT (tenant scoping server-side via RLS) */
    public function enterprisePlatform_listElevations(): mixed
    {
        return $this->client->request('GET', '/api/v1/enterprise/elevations');
    }

    /** POST /api/v1/enterprise/elevations · operationId: enterprisePlatform_requestElevation · requires bearer JWT (tenant scoping server-side via RLS) */
    public function enterprisePlatform_requestElevation(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/enterprise/elevations', body: $body);
    }

    /** PUT /api/v1/enterprise/elevations/{id}/decide · operationId: enterprisePlatform_decideElevation · requires bearer JWT (tenant scoping server-side via RLS) */
    public function enterprisePlatform_decideElevation(string $id, array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/enterprise/elevations/{id}/decide', ['id' => $id], body: $body);
    }

    /** GET /api/v1/enterprise/iam/abac-policies · operationId: enterprisePlatform_listAbacPolicies · requires bearer JWT (tenant scoping server-side via RLS) */
    public function enterprisePlatform_listAbacPolicies(): mixed
    {
        return $this->client->request('GET', '/api/v1/enterprise/iam/abac-policies');
    }

    /** GET /api/v1/enterprise/sso · operationId: enterprisePlatform_listSso · requires bearer JWT (tenant scoping server-side via RLS) */
    public function enterprisePlatform_listSso(): mixed
    {
        return $this->client->request('GET', '/api/v1/enterprise/sso');
    }

    /** POST /api/v1/enterprise/sso · operationId: enterprisePlatform_upsertSso · requires bearer JWT (tenant scoping server-side via RLS) */
    public function enterprisePlatform_upsertSso(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/enterprise/sso', body: $body);
    }

    /** PUT /api/v1/enterprise/sso/{provider} · operationId: enterprisePlatform_toggleSso · requires bearer JWT (tenant scoping server-side via RLS) */
    public function enterprisePlatform_toggleSso(string $provider, array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/enterprise/sso/{provider}', ['provider' => $provider], body: $body);
    }

    /** POST /api/v1/erp/conflicts/{conflictId}/resolve · operationId: erpIntegration_resolveConflict · requires bearer JWT (tenant scoping server-side via RLS) */
    public function erpIntegration_resolveConflict(string $conflictId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/erp/conflicts/{conflictId}/resolve', ['conflictId' => $conflictId], body: $body);
    }

    /** GET /api/v1/erp/integrations · operationId: erpIntegration_listIntegrations · requires bearer JWT (tenant scoping server-side via RLS) */
    public function erpIntegration_listIntegrations(): mixed
    {
        return $this->client->request('GET', '/api/v1/erp/integrations');
    }

    /** POST /api/v1/erp/integrations · operationId: erpIntegration_createIntegration · requires bearer JWT (tenant scoping server-side via RLS) */
    public function erpIntegration_createIntegration(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/erp/integrations', body: $body);
    }

    /** GET /api/v1/erp/integrations/{id}/conflicts · operationId: erpIntegration_listConflicts · requires bearer JWT (tenant scoping server-side via RLS) */
    public function erpIntegration_listConflicts(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/erp/integrations/{id}/conflicts', ['id' => $id]);
    }

    /** POST /api/v1/erp/integrations/{id}/mapping-rules · operationId: erpIntegration_createMapping · requires bearer JWT (tenant scoping server-side via RLS) */
    public function erpIntegration_createMapping(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/erp/integrations/{id}/mapping-rules', ['id' => $id], body: $body);
    }

    /** GET /api/v1/erp/integrations/{id}/sync-logs · operationId: erpIntegration_listSyncLogs · requires bearer JWT (tenant scoping server-side via RLS) */
    public function erpIntegration_listSyncLogs(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/erp/integrations/{id}/sync-logs', ['id' => $id]);
    }

    /** GET /api/v1/escrow · operationId: escrow_listEscrow · requires bearer JWT (tenant scoping server-side via RLS) */
    public function escrow_listEscrow(): mixed
    {
        return $this->client->request('GET', '/api/v1/escrow');
    }

    /** POST /api/v1/escrow/{id}/freeze · operationId: escrow_freezeEscrow · requires bearer JWT (tenant scoping server-side via RLS) */
    public function escrow_freezeEscrow(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/escrow/{id}/freeze', ['id' => $id], body: $body);
    }

    /** POST /api/v1/escrow/{id}/refund · operationId: escrow_refundEscrow · requires bearer JWT (tenant scoping server-side via RLS) */
    public function escrow_refundEscrow(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/escrow/{id}/refund', ['id' => $id], body: $body);
    }

    /** POST /api/v1/escrow/{id}/release · operationId: escrow_releaseEscrow · requires bearer JWT (tenant scoping server-side via RLS) */
    public function escrow_releaseEscrow(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/escrow/{id}/release', ['id' => $id], body: $body);
    }

    /** POST /api/v1/escrow/{id}/unfreeze · operationId: escrow_unfreezeEscrow · requires bearer JWT (tenant scoping server-side via RLS) */
    public function escrow_unfreezeEscrow(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/escrow/{id}/unfreeze', ['id' => $id], body: $body);
    }

    /** GET /api/v1/escrow/stats · operationId: escrow_getEscrowStats · requires bearer JWT (tenant scoping server-side via RLS) */
    public function escrow_getEscrowStats(): mixed
    {
        return $this->client->request('GET', '/api/v1/escrow/stats');
    }

    /** GET /api/v1/esg/carbon · operationId: esgIntelligence_listCarbon · requires bearer JWT (tenant scoping server-side via RLS) */
    public function esgIntelligence_listCarbon(): mixed
    {
        return $this->client->request('GET', '/api/v1/esg/carbon');
    }

    /** POST /api/v1/esg/carbon · operationId: esgIntelligence_recordCarbon · requires bearer JWT (tenant scoping server-side via RLS) */
    public function esgIntelligence_recordCarbon(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/esg/carbon', body: $body);
    }

    /** POST /api/v1/esg/carbon-goals · operationId: esgIntelligence_createGoal · requires bearer JWT (tenant scoping server-side via RLS) */
    public function esgIntelligence_createGoal(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/esg/carbon-goals', body: $body);
    }

    /** POST /api/v1/esg/metrics · operationId: esgIntelligence_recordMetric · requires bearer JWT (tenant scoping server-side via RLS) */
    public function esgIntelligence_recordMetric(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/esg/metrics', body: $body);
    }

    /** GET /api/v1/esg/reports · operationId: esgIntelligence_listReports · requires bearer JWT (tenant scoping server-side via RLS) */
    public function esgIntelligence_listReports(): mixed
    {
        return $this->client->request('GET', '/api/v1/esg/reports');
    }

    /** POST /api/v1/esg/reports · operationId: esgIntelligence_upsertReport · requires bearer JWT (tenant scoping server-side via RLS) */
    public function esgIntelligence_upsertReport(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/esg/reports', body: $body);
    }

    /** GET /api/v1/events · operationId: event_listEvents · public endpoint (no bearer token required) */
    public function event_listEvents(): mixed
    {
        return $this->client->request('GET', '/api/v1/events');
    }

    /** POST /api/v1/events · operationId: event_createEvent · requires bearer JWT (tenant scoping server-side via RLS) */
    public function event_createEvent(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/events', body: $body);
    }

    /** GET /api/v1/events/{id} · operationId: event_getEvent · public endpoint (no bearer token required) */
    public function event_getEvent(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/events/{id}', ['id' => $id]);
    }

    /** PUT /api/v1/events/{id} · operationId: event_updateEvent · requires bearer JWT (tenant scoping server-side via RLS) */
    public function event_updateEvent(string $id, array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/events/{id}', ['id' => $id], body: $body);
    }

    /** POST /api/v1/events/{id}/publish · operationId: event_publishEvent · requires bearer JWT (tenant scoping server-side via RLS) */
    public function event_publishEvent(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/events/{id}/publish', ['id' => $id], body: $body);
    }

    /** POST /api/v1/events/{id}/purchase · operationId: event_purchaseTickets · requires bearer JWT (tenant scoping server-side via RLS) */
    public function event_purchaseTickets(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/events/{id}/purchase', ['id' => $id], body: $body);
    }

    /** POST /api/v1/events/{id}/tickets · operationId: event_createTicketType · requires bearer JWT (tenant scoping server-side via RLS) */
    public function event_createTicketType(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/events/{id}/tickets', ['id' => $id], body: $body);
    }

    /** POST /api/v1/events/{id}/waitlist · operationId: event_joinWaitlist · requires bearer JWT (tenant scoping server-side via RLS) */
    public function event_joinWaitlist(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/events/{id}/waitlist', ['id' => $id], body: $body);
    }

    /** DELETE /api/v1/events/{id}/waitlist · operationId: event_leaveWaitlist · requires bearer JWT (tenant scoping server-side via RLS) */
    public function event_leaveWaitlist(string $id): mixed
    {
        return $this->client->request('DELETE', '/api/v1/events/{id}/waitlist', ['id' => $id]);
    }

    /** GET /api/v1/events/admin/all · operationId: event_adminListEvents · requires bearer JWT (tenant scoping server-side via RLS) */
    public function event_adminListEvents(): mixed
    {
        return $this->client->request('GET', '/api/v1/events/admin/all');
    }

    /** GET /api/v1/events/admin/ticket-cleanup · operationId: event_get_admin_ticket_cleanup · requires bearer JWT (tenant scoping server-side via RLS) */
    public function event_get_admin_ticket_cleanup(): mixed
    {
        return $this->client->request('GET', '/api/v1/events/admin/ticket-cleanup');
    }

    /** POST /api/v1/events/admin/ticket-cleanup/{id}/override · operationId: event_post_admin_ticket_cleanup_id_override · requires bearer JWT (tenant scoping server-side via RLS) */
    public function event_post_admin_ticket_cleanup_id_override(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/events/admin/ticket-cleanup/{id}/override', ['id' => $id], body: $body);
    }

    /** GET /api/v1/events/admin/ticket-cleanup/summary · operationId: event_get_admin_ticket_cleanup_summary · requires bearer JWT (tenant scoping server-side via RLS) */
    public function event_get_admin_ticket_cleanup_summary(): mixed
    {
        return $this->client->request('GET', '/api/v1/events/admin/ticket-cleanup/summary');
    }

    /** POST /api/v1/events/check-in/scan · operationId: event_checkIn · requires bearer JWT (tenant scoping server-side via RLS) */
    public function event_checkIn(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/events/check-in/scan', body: $body);
    }

    /** POST /api/v1/events/media · operationId: event_uploadEventCoverImage · requires bearer JWT (tenant scoping server-side via RLS) */
    public function event_uploadEventCoverImage(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/events/media', body: $body);
    }

    /** GET /api/v1/events/my/tickets · operationId: event_myTickets · requires bearer JWT (tenant scoping server-side via RLS) */
    public function event_myTickets(): mixed
    {
        return $this->client->request('GET', '/api/v1/events/my/tickets');
    }

    /** PUT /api/v1/events/tickets/{id} · operationId: event_updateTicketType · requires bearer JWT (tenant scoping server-side via RLS) */
    public function event_updateTicketType(string $id, array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/events/tickets/{id}', ['id' => $id], body: $body);
    }

    /** GET /api/v1/events/vendor/my · operationId: event_vendorEvents · requires bearer JWT (tenant scoping server-side via RLS) */
    public function event_vendorEvents(): mixed
    {
        return $this->client->request('GET', '/api/v1/events/vendor/my');
    }

    /** GET /api/v1/experiments/experiments · operationId: experimentation_listExperiments · requires bearer JWT (tenant scoping server-side via RLS) */
    public function experimentation_listExperiments(): mixed
    {
        return $this->client->request('GET', '/api/v1/experiments/experiments');
    }

    /** POST /api/v1/experiments/experiments · operationId: experimentation_createExperiment · requires bearer JWT (tenant scoping server-side via RLS) */
    public function experimentation_createExperiment(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/experiments/experiments', body: $body);
    }

    /** PATCH /api/v1/experiments/experiments/{id}/status · operationId: experimentation_updateStatus · requires bearer JWT (tenant scoping server-side via RLS) */
    public function experimentation_updateStatus(string $id, array $body): mixed
    {
        return $this->client->request('PATCH', '/api/v1/experiments/experiments/{id}/status', ['id' => $id], body: $body);
    }

    /** POST /api/v1/experiments/metrics · operationId: experimentation_recordMetric · requires bearer JWT (tenant scoping server-side via RLS) */
    public function experimentation_recordMetric(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/experiments/metrics', body: $body);
    }

    /** POST /api/v1/experiments/variants · operationId: experimentation_addVariant · requires bearer JWT (tenant scoping server-side via RLS) */
    public function experimentation_addVariant(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/experiments/variants', body: $body);
    }

    /** GET /api/v1/external-gift-card-payments/attempts · operationId: externalGiftCardPayment_listAttempts · requires bearer JWT (tenant scoping server-side via RLS) */
    public function externalGiftCardPayment_listAttempts(): mixed
    {
        return $this->client->request('GET', '/api/v1/external-gift-card-payments/attempts');
    }

    /** GET /api/v1/external-gift-card-payments/chargebacks · operationId: externalGiftCardPayment_listChargebacks · requires bearer JWT (tenant scoping server-side via RLS) */
    public function externalGiftCardPayment_listChargebacks(): mixed
    {
        return $this->client->request('GET', '/api/v1/external-gift-card-payments/chargebacks');
    }

    /** POST /api/v1/external-gift-card-payments/chargebacks · operationId: externalGiftCardPayment_openChargeback · requires bearer JWT (tenant scoping server-side via RLS) */
    public function externalGiftCardPayment_openChargeback(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/external-gift-card-payments/chargebacks', body: $body);
    }

    /** POST /api/v1/external-gift-card-payments/chargebacks/{id}/resolve · operationId: externalGiftCardPayment_resolveChargeback · requires bearer JWT (tenant scoping server-side via RLS) */
    public function externalGiftCardPayment_resolveChargeback(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/external-gift-card-payments/chargebacks/{id}/resolve', ['id' => $id], body: $body);
    }

    /** PATCH /api/v1/external-gift-card-payments/onboarding · operationId: externalGiftCardPayment_updateOnboarding · requires bearer JWT (tenant scoping server-side via RLS) */
    public function externalGiftCardPayment_updateOnboarding(array $body): mixed
    {
        return $this->client->request('PATCH', '/api/v1/external-gift-card-payments/onboarding', body: $body);
    }

    /** GET /api/v1/external-gift-card-payments/payments · operationId: externalGiftCardPayment_listPayments · requires bearer JWT (tenant scoping server-side via RLS) */
    public function externalGiftCardPayment_listPayments(): mixed
    {
        return $this->client->request('GET', '/api/v1/external-gift-card-payments/payments');
    }

    /** POST /api/v1/external-gift-card-payments/payments · operationId: externalGiftCardPayment_createPayment · requires bearer JWT (tenant scoping server-side via RLS) */
    public function externalGiftCardPayment_createPayment(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/external-gift-card-payments/payments', body: $body);
    }

    /** GET /api/v1/external-gift-card-payments/payments/{id} · operationId: externalGiftCardPayment_getPayment · requires bearer JWT (tenant scoping server-side via RLS) */
    public function externalGiftCardPayment_getPayment(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/external-gift-card-payments/payments/{id}', ['id' => $id]);
    }

    /** POST /api/v1/external-gift-card-payments/payments/{id}/authorize · operationId: externalGiftCardPayment_authorizePayment · requires bearer JWT (tenant scoping server-side via RLS) */
    public function externalGiftCardPayment_authorizePayment(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/external-gift-card-payments/payments/{id}/authorize', ['id' => $id], body: $body);
    }

    /** POST /api/v1/external-gift-card-payments/payments/{id}/cancel · operationId: externalGiftCardPayment_cancelPayment · requires bearer JWT (tenant scoping server-side via RLS) */
    public function externalGiftCardPayment_cancelPayment(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/external-gift-card-payments/payments/{id}/cancel', ['id' => $id], body: $body);
    }

    /** POST /api/v1/external-gift-card-payments/payments/{id}/capture · operationId: externalGiftCardPayment_capturePayment · requires bearer JWT (tenant scoping server-side via RLS) */
    public function externalGiftCardPayment_capturePayment(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/external-gift-card-payments/payments/{id}/capture', ['id' => $id], body: $body);
    }

    /** POST /api/v1/external-gift-card-payments/payments/{id}/refunds · operationId: externalGiftCardPayment_refundPayment · requires bearer JWT (tenant scoping server-side via RLS) */
    public function externalGiftCardPayment_refundPayment(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/external-gift-card-payments/payments/{id}/refunds', ['id' => $id], body: $body);
    }

    /** POST /api/v1/external-gift-card-payments/payments/{id}/verify · operationId: externalGiftCardPayment_verifyCard · requires bearer JWT (tenant scoping server-side via RLS) */
    public function externalGiftCardPayment_verifyCard(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/external-gift-card-payments/payments/{id}/verify', ['id' => $id], body: $body);
    }

    /** GET /api/v1/external-gift-card-payments/settlement-schedules · operationId: externalGiftCardPayment_listSchedules · requires bearer JWT (tenant scoping server-side via RLS) */
    public function externalGiftCardPayment_listSchedules(): mixed
    {
        return $this->client->request('GET', '/api/v1/external-gift-card-payments/settlement-schedules');
    }

    /** POST /api/v1/external-gift-card-payments/settlement-schedules · operationId: externalGiftCardPayment_upsertSchedule · requires bearer JWT (tenant scoping server-side via RLS) */
    public function externalGiftCardPayment_upsertSchedule(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/external-gift-card-payments/settlement-schedules', body: $body);
    }

    /** GET /api/v1/external-gift-card-payments/settlements · operationId: externalGiftCardPayment_listSettlements · requires bearer JWT (tenant scoping server-side via RLS) */
    public function externalGiftCardPayment_listSettlements(): mixed
    {
        return $this->client->request('GET', '/api/v1/external-gift-card-payments/settlements');
    }

    /** POST /api/v1/external-gift-card-payments/settlements · operationId: externalGiftCardPayment_createSettlement · requires bearer JWT (tenant scoping server-side via RLS) */
    public function externalGiftCardPayment_createSettlement(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/external-gift-card-payments/settlements', body: $body);
    }

    /** POST /api/v1/external-gift-card-payments/settlements/{id}/hold · operationId: externalGiftCardPayment_holdSettlement · requires bearer JWT (tenant scoping server-side via RLS) */
    public function externalGiftCardPayment_holdSettlement(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/external-gift-card-payments/settlements/{id}/hold', ['id' => $id], body: $body);
    }

    /** POST /api/v1/external-gift-card-payments/settlements/{id}/release · operationId: externalGiftCardPayment_releaseSettlement · requires bearer JWT (tenant scoping server-side via RLS) */
    public function externalGiftCardPayment_releaseSettlement(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/external-gift-card-payments/settlements/{id}/release', ['id' => $id], body: $body);
    }

    /** POST /api/v1/external-gift-card-payments/settlements/{id}/settle · operationId: externalGiftCardPayment_settleSettlement · requires bearer JWT (tenant scoping server-side via RLS) */
    public function externalGiftCardPayment_settleSettlement(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/external-gift-card-payments/settlements/{id}/settle', ['id' => $id], body: $body);
    }

    /** GET /api/v1/external-gift-cards/admin/monitoring · operationId: externalGiftCardMarketplace_adminMonitoring · requires bearer JWT (tenant scoping server-side via RLS) */
    public function externalGiftCardMarketplace_adminMonitoring(): mixed
    {
        return $this->client->request('GET', '/api/v1/external-gift-cards/admin/monitoring');
    }

    /** GET /api/v1/external-gift-cards/admin/orders · operationId: externalGiftCardMarketplace_adminOrders · requires bearer JWT (tenant scoping server-side via RLS) */
    public function externalGiftCardMarketplace_adminOrders(): mixed
    {
        return $this->client->request('GET', '/api/v1/external-gift-cards/admin/orders');
    }

    /** GET /api/v1/external-gift-cards/admin/pricing · operationId: externalGiftCardMarketplace_adminPricing · requires bearer JWT (tenant scoping server-side via RLS) */
    public function externalGiftCardMarketplace_adminPricing(): mixed
    {
        return $this->client->request('GET', '/api/v1/external-gift-cards/admin/pricing');
    }

    /** POST /api/v1/external-gift-cards/admin/pricing · operationId: externalGiftCardMarketplace_adminUpsertPricing · requires bearer JWT (tenant scoping server-side via RLS) */
    public function externalGiftCardMarketplace_adminUpsertPricing(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/external-gift-cards/admin/pricing', body: $body);
    }

    /** GET /api/v1/external-gift-cards/admin/providers · operationId: externalGiftCardMarketplace_adminProviders · requires bearer JWT (tenant scoping server-side via RLS) */
    public function externalGiftCardMarketplace_adminProviders(): mixed
    {
        return $this->client->request('GET', '/api/v1/external-gift-cards/admin/providers');
    }

    /** POST /api/v1/external-gift-cards/admin/providers · operationId: externalGiftCardMarketplace_adminUpsertProvider · requires bearer JWT (tenant scoping server-side via RLS) */
    public function externalGiftCardMarketplace_adminUpsertProvider(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/external-gift-cards/admin/providers', body: $body);
    }

    /** PUT /api/v1/external-gift-cards/admin/providers/{id}/commercial-approval · operationId: externalGiftCardMarketplace_adminProviderCommercialApproval · requires bearer JWT (tenant scoping server-side via RLS) */
    public function externalGiftCardMarketplace_adminProviderCommercialApproval(string $id, array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/external-gift-cards/admin/providers/{id}/commercial-approval', ['id' => $id], body: $body);
    }

    /** POST /api/v1/external-gift-cards/admin/providers/{id}/credentials · operationId: externalGiftCardMarketplace_adminProviderCredentials · requires bearer JWT (tenant scoping server-side via RLS) */
    public function externalGiftCardMarketplace_adminProviderCredentials(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/external-gift-cards/admin/providers/{id}/credentials', ['id' => $id], body: $body);
    }

    /** POST /api/v1/external-gift-cards/admin/providers/{id}/sync · operationId: externalGiftCardMarketplace_adminSyncCatalog · requires bearer JWT (tenant scoping server-side via RLS) */
    public function externalGiftCardMarketplace_adminSyncCatalog(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/external-gift-cards/admin/providers/{id}/sync', ['id' => $id], body: $body);
    }

    /** POST /api/v1/external-gift-cards/admin/providers/{id}/test-connection · operationId: externalGiftCardMarketplace_adminTestConnection · requires bearer JWT (tenant scoping server-side via RLS) */
    public function externalGiftCardMarketplace_adminTestConnection(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/external-gift-cards/admin/providers/{id}/test-connection', ['id' => $id], body: $body);
    }

    /** GET /api/v1/external-gift-cards/admin/syncs · operationId: externalGiftCardMarketplace_adminSyncs · requires bearer JWT (tenant scoping server-side via RLS) */
    public function externalGiftCardMarketplace_adminSyncs(): mixed
    {
        return $this->client->request('GET', '/api/v1/external-gift-cards/admin/syncs');
    }

    /** GET /api/v1/external-gift-cards/brands · operationId: externalGiftCardMarketplace_listBrands · public endpoint (no bearer token required) */
    public function externalGiftCardMarketplace_listBrands(): mixed
    {
        return $this->client->request('GET', '/api/v1/external-gift-cards/brands');
    }

    /** GET /api/v1/external-gift-cards/catalog · operationId: externalGiftCardMarketplace_listCatalog · public endpoint (no bearer token required) */
    public function externalGiftCardMarketplace_listCatalog(): mixed
    {
        return $this->client->request('GET', '/api/v1/external-gift-cards/catalog');
    }

    /** GET /api/v1/external-gift-cards/facets · operationId: externalGiftCardMarketplace_facets · public endpoint (no bearer token required) */
    public function externalGiftCardMarketplace_facets(): mixed
    {
        return $this->client->request('GET', '/api/v1/external-gift-cards/facets');
    }

    /** GET /api/v1/external-gift-cards/my-gift-cards · operationId: externalGiftCardMarketplace_myGiftCards · requires bearer JWT (tenant scoping server-side via RLS) */
    public function externalGiftCardMarketplace_myGiftCards(): mixed
    {
        return $this->client->request('GET', '/api/v1/external-gift-cards/my-gift-cards');
    }

    /** POST /api/v1/external-gift-cards/orders · operationId: externalGiftCardMarketplace_createOrder · requires bearer JWT (tenant scoping server-side via RLS) */
    public function externalGiftCardMarketplace_createOrder(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/external-gift-cards/orders', body: $body);
    }

    /** GET /api/v1/external-gift-cards/orders/{orderRef} · operationId: externalGiftCardMarketplace_getOrder · requires bearer JWT (tenant scoping server-side via RLS) */
    public function externalGiftCardMarketplace_getOrder(string $orderRef): mixed
    {
        return $this->client->request('GET', '/api/v1/external-gift-cards/orders/{orderRef}', ['orderRef' => $orderRef]);
    }

    /** GET /api/v1/external-gift-cards/products/{id} · operationId: externalGiftCardMarketplace_getProduct · public endpoint (no bearer token required) */
    public function externalGiftCardMarketplace_getProduct(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/external-gift-cards/products/{id}', ['id' => $id]);
    }

    /** GET /api/v1/external-gift-cards/products/{id}/quote · operationId: externalGiftCardMarketplace_quote · public endpoint (no bearer token required) */
    public function externalGiftCardMarketplace_quote(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/external-gift-cards/products/{id}/quote', ['id' => $id]);
    }

    /** POST /api/v1/external-gift-cards/webhooks/{provider} · operationId: externalGiftCardMarketplace_webhook · public endpoint (no bearer token required) */
    public function externalGiftCardMarketplace_webhook(string $provider, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/external-gift-cards/webhooks/{provider}', ['provider' => $provider], body: $body);
    }

    /** GET /api/v1/feature-flags · operationId: featureFlag_resolveFlags · public endpoint (no bearer token required) */
    public function featureFlag_resolveFlags(): mixed
    {
        return $this->client->request('GET', '/api/v1/feature-flags');
    }

    /** GET /api/v1/feature-flags/admin · operationId: featureFlag_listFlags · requires bearer JWT (tenant scoping server-side via RLS) */
    public function featureFlag_listFlags(): mixed
    {
        return $this->client->request('GET', '/api/v1/feature-flags/admin');
    }

    /** POST /api/v1/feature-flags/admin · operationId: featureFlag_upsertFlag · requires bearer JWT (tenant scoping server-side via RLS) */
    public function featureFlag_upsertFlag(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/feature-flags/admin', body: $body);
    }

    /** DELETE /api/v1/feature-flags/admin/{key} · operationId: featureFlag_deleteFlag · requires bearer JWT (tenant scoping server-side via RLS) */
    public function featureFlag_deleteFlag(string $key): mixed
    {
        return $this->client->request('DELETE', '/api/v1/feature-flags/admin/{key}', ['key' => $key]);
    }

    /** POST /api/v1/feature-management/accessibility-audits · operationId: featureManagement_createAccessibilityAudit · requires bearer JWT (tenant scoping server-side via RLS) */
    public function featureManagement_createAccessibilityAudit(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/feature-management/accessibility-audits', body: $body);
    }

    /** GET /api/v1/feature-management/kill-switches · operationId: featureManagement_listKillSwitches · requires bearer JWT (tenant scoping server-side via RLS) */
    public function featureManagement_listKillSwitches(): mixed
    {
        return $this->client->request('GET', '/api/v1/feature-management/kill-switches');
    }

    /** POST /api/v1/feature-management/kill-switches · operationId: featureManagement_killSwitch · requires bearer JWT (tenant scoping server-side via RLS) */
    public function featureManagement_killSwitch(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/feature-management/kill-switches', body: $body);
    }

    /** POST /api/v1/feature-management/rollouts · operationId: featureManagement_createRollout · requires bearer JWT (tenant scoping server-side via RLS) */
    public function featureManagement_createRollout(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/feature-management/rollouts', body: $body);
    }

    /** POST /api/v1/feature-management/rollouts/{id}/complete · operationId: featureManagement_completeRollout · requires bearer JWT (tenant scoping server-side via RLS) */
    public function featureManagement_completeRollout(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/feature-management/rollouts/{id}/complete', ['id' => $id], body: $body);
    }

    /** POST /api/v1/feature-management/rollouts/{id}/start · operationId: featureManagement_startRollout · requires bearer JWT (tenant scoping server-side via RLS) */
    public function featureManagement_startRollout(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/feature-management/rollouts/{id}/start', ['id' => $id], body: $body);
    }

    /** POST /api/v1/feature-management/sustainability/carbon-footprint · operationId: featureManagement_carbonFootprint · requires bearer JWT (tenant scoping server-side via RLS) */
    public function featureManagement_carbonFootprint(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/feature-management/sustainability/carbon-footprint', body: $body);
    }

    /** GET /api/v1/feature-management/sustainability/metrics · operationId: featureManagement_sustainabilityMetrics · requires bearer JWT (tenant scoping server-side via RLS) */
    public function featureManagement_sustainabilityMetrics(): mixed
    {
        return $this->client->request('GET', '/api/v1/feature-management/sustainability/metrics');
    }

    /** POST /api/v1/financial-crime/aml-monitoring · operationId: financialCrime_monitor · requires bearer JWT (tenant scoping server-side via RLS) */
    public function financialCrime_monitor(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/financial-crime/aml-monitoring', body: $body);
    }

    /** GET /api/v1/financial-crime/checks · operationId: financialCrime_listChecks · requires bearer JWT (tenant scoping server-side via RLS) */
    public function financialCrime_listChecks(): mixed
    {
        return $this->client->request('GET', '/api/v1/financial-crime/checks');
    }

    /** POST /api/v1/financial-crime/checks · operationId: financialCrime_createCheck · requires bearer JWT (tenant scoping server-side via RLS) */
    public function financialCrime_createCheck(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/financial-crime/checks', body: $body);
    }

    /** GET /api/v1/financial-events · operationId: financialEvents_listEvents · requires bearer JWT (tenant scoping server-side via RLS) */
    public function financialEvents_listEvents(): mixed
    {
        return $this->client->request('GET', '/api/v1/financial-events');
    }

    /** GET /api/v1/financial-events/{id} · operationId: financialEvents_getEvent · requires bearer JWT (tenant scoping server-side via RLS) */
    public function financialEvents_getEvent(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/financial-events/{id}', ['id' => $id]);
    }

    /** POST /api/v1/financial-events/{id}/replay · operationId: financialEvents_replay · requires bearer JWT (tenant scoping server-side via RLS) */
    public function financialEvents_replay(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/financial-events/{id}/replay', ['id' => $id], body: $body);
    }

    /** GET /api/v1/financial-events/consumers · operationId: financialEvents_consumers · requires bearer JWT (tenant scoping server-side via RLS) */
    public function financialEvents_consumers(): mixed
    {
        return $this->client->request('GET', '/api/v1/financial-events/consumers');
    }

    /** GET /api/v1/financial-events/dashboard · operationId: financialEvents_dashboard · requires bearer JWT (tenant scoping server-side via RLS) */
    public function financialEvents_dashboard(): mixed
    {
        return $this->client->request('GET', '/api/v1/financial-events/dashboard');
    }

    /** POST /api/v1/finops/budget-alerts · operationId: finOps_upsertAlert · requires bearer JWT (tenant scoping server-side via RLS) */
    public function finOps_upsertAlert(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/finops/budget-alerts', body: $body);
    }

    /** GET /api/v1/finops/costs · operationId: finOps_listCosts · requires bearer JWT (tenant scoping server-side via RLS) */
    public function finOps_listCosts(): mixed
    {
        return $this->client->request('GET', '/api/v1/finops/costs');
    }

    /** POST /api/v1/finops/costs · operationId: finOps_recordCost · requires bearer JWT (tenant scoping server-side via RLS) */
    public function finOps_recordCost(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/finops/costs', body: $body);
    }

    /** POST /api/v1/finops/forecasts · operationId: finOps_upsertForecast · requires bearer JWT (tenant scoping server-side via RLS) */
    public function finOps_upsertForecast(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/finops/forecasts', body: $body);
    }

    /** GET /api/v1/flash-sales · operationId: flashSale_listFlashSales · public endpoint (no bearer token required) */
    public function flashSale_listFlashSales(): mixed
    {
        return $this->client->request('GET', '/api/v1/flash-sales');
    }

    /** POST /api/v1/flash-sales · operationId: flashSale_createFlashSale · requires bearer JWT (tenant scoping server-side via RLS) */
    public function flashSale_createFlashSale(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/flash-sales', body: $body);
    }

    /** DELETE /api/v1/flash-sales/{productId} · operationId: flashSale_stopFlashSale · requires bearer JWT (tenant scoping server-side via RLS) */
    public function flashSale_stopFlashSale(string $productId): mixed
    {
        return $this->client->request('DELETE', '/api/v1/flash-sales/{productId}', ['productId' => $productId]);
    }

    /** GET /api/v1/flights/airlines · operationId: flight_listAirlines · requires bearer JWT (tenant scoping server-side via RLS) */
    public function flight_listAirlines(): mixed
    {
        return $this->client->request('GET', '/api/v1/flights/airlines');
    }

    /** GET /api/v1/flights/airlines/{airlineCode}/coverage · operationId: flight_airlineCoverage · requires bearer JWT (tenant scoping server-side via RLS) */
    public function flight_airlineCoverage(string $airlineCode): mixed
    {
        return $this->client->request('GET', '/api/v1/flights/airlines/{airlineCode}/coverage', ['airlineCode' => $airlineCode]);
    }

    /** GET /api/v1/flights/airports · operationId: flight_listAirports · requires bearer JWT (tenant scoping server-side via RLS) */
    public function flight_listAirports(): mixed
    {
        return $this->client->request('GET', '/api/v1/flights/airports');
    }

    /** GET /api/v1/flights/bookings · operationId: flight_listBookings · requires bearer JWT (tenant scoping server-side via RLS) */
    public function flight_listBookings(): mixed
    {
        return $this->client->request('GET', '/api/v1/flights/bookings');
    }

    /** POST /api/v1/flights/bookings · operationId: flight_createBooking · requires bearer JWT (tenant scoping server-side via RLS) */
    public function flight_createBooking(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/flights/bookings', body: $body);
    }

    /** GET /api/v1/flights/bookings/{bookingRef} · operationId: flight_getBooking · requires bearer JWT (tenant scoping server-side via RLS) */
    public function flight_getBooking(string $bookingRef): mixed
    {
        return $this->client->request('GET', '/api/v1/flights/bookings/{bookingRef}', ['bookingRef' => $bookingRef]);
    }

    /** POST /api/v1/flights/bookings/{bookingRef}/cancel · operationId: flight_cancelBooking · requires bearer JWT (tenant scoping server-side via RLS) */
    public function flight_cancelBooking(string $bookingRef, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/flights/bookings/{bookingRef}/cancel', ['bookingRef' => $bookingRef], body: $body);
    }

    /** POST /api/v1/flights/bookings/{bookingRef}/confirm-payment · operationId: flight_confirmPayment · requires bearer JWT (tenant scoping server-side via RLS) */
    public function flight_confirmPayment(string $bookingRef, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/flights/bookings/{bookingRef}/confirm-payment', ['bookingRef' => $bookingRef], body: $body);
    }

    /** POST /api/v1/flights/bookings/{bookingRef}/pay · operationId: flight_initiatePayment · requires bearer JWT (tenant scoping server-side via RLS) */
    public function flight_initiatePayment(string $bookingRef, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/flights/bookings/{bookingRef}/pay', ['bookingRef' => $bookingRef], body: $body);
    }

    /** POST /api/v1/flights/bookings/{bookingRef}/requests · operationId: flight_createRequest · requires bearer JWT (tenant scoping server-side via RLS) */
    public function flight_createRequest(string $bookingRef, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/flights/bookings/{bookingRef}/requests', ['bookingRef' => $bookingRef], body: $body);
    }

    /** GET /api/v1/flights/bookings/{bookingRef}/ticket.pdf · operationId: flight_downloadTicket · requires bearer JWT (tenant scoping server-side via RLS) */
    public function flight_downloadTicket(string $bookingRef): mixed
    {
        return $this->client->request('GET', '/api/v1/flights/bookings/{bookingRef}/ticket.pdf', ['bookingRef' => $bookingRef]);
    }

    /** GET /api/v1/flights/offers/{offerRef} · operationId: flight_getOffer · requires bearer JWT (tenant scoping server-side via RLS) */
    public function flight_getOffer(string $offerRef): mixed
    {
        return $this->client->request('GET', '/api/v1/flights/offers/{offerRef}', ['offerRef' => $offerRef]);
    }

    /** GET /api/v1/flights/requests · operationId: flight_listRequests · requires bearer JWT (tenant scoping server-side via RLS) */
    public function flight_listRequests(): mixed
    {
        return $this->client->request('GET', '/api/v1/flights/requests');
    }

    /** POST /api/v1/flights/search · operationId: flight_search · requires bearer JWT (tenant scoping server-side via RLS) */
    public function flight_search(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/flights/search', body: $body);
    }

    /** POST /api/v1/food/dishes · operationId: food_createDish · requires bearer JWT (tenant scoping server-side via RLS) */
    public function food_createDish(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/food/dishes', body: $body);
    }

    /** GET /api/v1/food/kitchen · operationId: food_listKitchenQueue · requires bearer JWT (tenant scoping server-side via RLS) */
    public function food_listKitchenQueue(): mixed
    {
        return $this->client->request('GET', '/api/v1/food/kitchen');
    }

    /** PUT /api/v1/food/kitchen/{orderId}/advance · operationId: food_advanceKitchenOrder · requires bearer JWT (tenant scoping server-side via RLS) */
    public function food_advanceKitchenOrder(string $orderId, array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/food/kitchen/{orderId}/advance', ['orderId' => $orderId], body: $body);
    }

    /** POST /api/v1/food/menu-categories · operationId: food_createMenuCategory · requires bearer JWT (tenant scoping server-side via RLS) */
    public function food_createMenuCategory(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/food/menu-categories', body: $body);
    }

    /** GET /api/v1/food/menus · operationId: food_listMyMenus · requires bearer JWT (tenant scoping server-side via RLS) */
    public function food_listMyMenus(): mixed
    {
        return $this->client->request('GET', '/api/v1/food/menus');
    }

    /** POST /api/v1/food/menus · operationId: food_createMenu · requires bearer JWT (tenant scoping server-side via RLS) */
    public function food_createMenu(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/food/menus', body: $body);
    }

    /** GET /api/v1/food/vendors · operationId: food_listFoodVendors · requires bearer JWT (tenant scoping server-side via RLS) */
    public function food_listFoodVendors(): mixed
    {
        return $this->client->request('GET', '/api/v1/food/vendors');
    }

    /** GET /api/v1/food/vendors/{vendorId}/menu · operationId: food_getVendorMenu · requires bearer JWT (tenant scoping server-side via RLS) */
    public function food_getVendorMenu(string $vendorId): mixed
    {
        return $this->client->request('GET', '/api/v1/food/vendors/{vendorId}/menu', ['vendorId' => $vendorId]);
    }

    /** GET /api/v1/food/vendors/{vendorId}/profile · operationId: food_getFoodVendorProfile · requires bearer JWT (tenant scoping server-side via RLS) */
    public function food_getFoodVendorProfile(string $vendorId): mixed
    {
        return $this->client->request('GET', '/api/v1/food/vendors/{vendorId}/profile', ['vendorId' => $vendorId]);
    }

    /** POST /api/v1/food/vendors/{vendorId}/requests · operationId: food_createFoodRequest · requires bearer JWT (tenant scoping server-side via RLS) */
    public function food_createFoodRequest(string $vendorId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/food/vendors/{vendorId}/requests', ['vendorId' => $vendorId], body: $body);
    }

    /** POST /api/v1/forms-builder/forms/from-template · operationId: formsBuilder_createFromTemplate · requires bearer JWT (tenant scoping server-side via RLS) */
    public function formsBuilder_createFromTemplate(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/forms-builder/forms/from-template', body: $body);
    }

    /** GET /api/v1/forms-builder/templates · operationId: formsBuilder_listTemplates · requires bearer JWT (tenant scoping server-side via RLS) */
    public function formsBuilder_listTemplates(): mixed
    {
        return $this->client->request('GET', '/api/v1/forms-builder/templates');
    }

    /** POST /api/v1/forms-builder/templates · operationId: formsBuilder_createTemplate · requires bearer JWT (tenant scoping server-side via RLS) */
    public function formsBuilder_createTemplate(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/forms-builder/templates', body: $body);
    }

    /** GET /api/v1/forum/categories · operationId: forum_listCategories · public endpoint (no bearer token required) */
    public function forum_listCategories(): mixed
    {
        return $this->client->request('GET', '/api/v1/forum/categories');
    }

    /** POST /api/v1/forum/categories · operationId: forum_createCategory · requires bearer JWT (tenant scoping server-side via RLS) */
    public function forum_createCategory(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/forum/categories', body: $body);
    }

    /** GET /api/v1/forum/topics · operationId: forum_listTopics · public endpoint (no bearer token required) */
    public function forum_listTopics(): mixed
    {
        return $this->client->request('GET', '/api/v1/forum/topics');
    }

    /** POST /api/v1/forum/topics · operationId: forum_createTopic · requires bearer JWT (tenant scoping server-side via RLS) */
    public function forum_createTopic(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/forum/topics', body: $body);
    }

    /** GET /api/v1/forum/topics/{id} · operationId: forum_getTopic · public endpoint (no bearer token required) */
    public function forum_getTopic(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/forum/topics/{id}', ['id' => $id]);
    }

    /** GET /api/v1/forum/topics/{topicId}/posts · operationId: forum_listPosts · public endpoint (no bearer token required) */
    public function forum_listPosts(string $topicId): mixed
    {
        return $this->client->request('GET', '/api/v1/forum/topics/{topicId}/posts', ['topicId' => $topicId]);
    }

    /** POST /api/v1/forum/topics/{topicId}/posts · operationId: forum_createPost · requires bearer JWT (tenant scoping server-side via RLS) */
    public function forum_createPost(string $topicId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/forum/topics/{topicId}/posts', ['topicId' => $topicId], body: $body);
    }

    /** GET /api/v1/fraud · operationId: fraud_listFraudAlerts · requires bearer JWT (tenant scoping server-side via RLS) */
    public function fraud_listFraudAlerts(): mixed
    {
        return $this->client->request('GET', '/api/v1/fraud');
    }

    /** POST /api/v1/fraud/{id}/resolve · operationId: fraud_resolveFraudAlert · requires bearer JWT (tenant scoping server-side via RLS) */
    public function fraud_resolveFraudAlert(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/fraud/{id}/resolve', ['id' => $id], body: $body);
    }

    /** GET /api/v1/fraud/dashboard/at-risk · operationId: fraud_getAtRiskUsers · requires bearer JWT (tenant scoping server-side via RLS) */
    public function fraud_getAtRiskUsers(): mixed
    {
        return $this->client->request('GET', '/api/v1/fraud/dashboard/at-risk');
    }

    /** GET /api/v1/fraud/dashboard/breakdown · operationId: fraud_getFraudBreakdown · requires bearer JWT (tenant scoping server-side via RLS) */
    public function fraud_getFraudBreakdown(): mixed
    {
        return $this->client->request('GET', '/api/v1/fraud/dashboard/breakdown');
    }

    /** GET /api/v1/fraud/dashboard/trend · operationId: fraud_getFraudTrend · requires bearer JWT (tenant scoping server-side via RLS) */
    public function fraud_getFraudTrend(): mixed
    {
        return $this->client->request('GET', '/api/v1/fraud/dashboard/trend');
    }

    /** PUT /api/v1/fraud/rules/{id} · operationId: fraud_updateFraudRule · requires bearer JWT (tenant scoping server-side via RLS) */
    public function fraud_updateFraudRule(string $id, array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/fraud/rules/{id}', ['id' => $id], body: $body);
    }

    /** POST /api/v1/fraud/score · operationId: fraud_scoreFraud · requires bearer JWT (tenant scoping server-side via RLS) */
    public function fraud_scoreFraud(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/fraud/score', body: $body);
    }

    /** GET /api/v1/fraud/stats · operationId: fraud_getFraudStats · requires bearer JWT (tenant scoping server-side via RLS) */
    public function fraud_getFraudStats(): mixed
    {
        return $this->client->request('GET', '/api/v1/fraud/stats');
    }

    /** GET /api/v1/fulfillment/pick-lists · operationId: warehouse_listPicks · requires bearer JWT (tenant scoping server-side via RLS) */
    public function warehouse_listPicks(): mixed
    {
        return $this->client->request('GET', '/api/v1/fulfillment/pick-lists');
    }

    /** POST /api/v1/fulfillment/pick-lists · operationId: warehouse_createPick · requires bearer JWT (tenant scoping server-side via RLS) */
    public function warehouse_createPick(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/fulfillment/pick-lists', body: $body);
    }

    /** PUT /api/v1/fulfillment/pick-lists/{id} · operationId: warehouse_advancePick · requires bearer JWT (tenant scoping server-side via RLS) */
    public function warehouse_advancePick(string $id, array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/fulfillment/pick-lists/{id}', ['id' => $id], body: $body);
    }

    /** GET /api/v1/fulfillment/stock · operationId: warehouse_listStock · requires bearer JWT (tenant scoping server-side via RLS) */
    public function warehouse_listStock(): mixed
    {
        return $this->client->request('GET', '/api/v1/fulfillment/stock');
    }

    /** PUT /api/v1/fulfillment/stock · operationId: warehouse_upsertStock · requires bearer JWT (tenant scoping server-side via RLS) */
    public function warehouse_upsertStock(array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/fulfillment/stock', body: $body);
    }

    /** GET /api/v1/fulfillment/warehouses · operationId: warehouse_listWH · requires bearer JWT (tenant scoping server-side via RLS) */
    public function warehouse_listWH(): mixed
    {
        return $this->client->request('GET', '/api/v1/fulfillment/warehouses');
    }

    /** POST /api/v1/fulfillment/warehouses · operationId: warehouse_createWH · requires bearer JWT (tenant scoping server-side via RLS) */
    public function warehouse_createWH(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/fulfillment/warehouses', body: $body);
    }

    /** POST /api/v1/gift-card-trading/admin/payouts/reconciliation/run · operationId: giftCardTrading_adminReconcileWithdrawals · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardTrading_adminReconcileWithdrawals(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/gift-card-trading/admin/payouts/reconciliation/run', body: $body);
    }

    /** GET /api/v1/gift-card-trading/admin/payouts/withdrawals · operationId: giftCardTrading_adminWithdrawals · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardTrading_adminWithdrawals(): mixed
    {
        return $this->client->request('GET', '/api/v1/gift-card-trading/admin/payouts/withdrawals');
    }

    /** GET /api/v1/gift-card-trading/admin/products · operationId: giftCardTrading_adminProducts · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardTrading_adminProducts(): mixed
    {
        return $this->client->request('GET', '/api/v1/gift-card-trading/admin/products');
    }

    /** POST /api/v1/gift-card-trading/admin/products · operationId: giftCardTrading_adminUpsertProduct · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardTrading_adminUpsertProduct(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/gift-card-trading/admin/products', body: $body);
    }

    /** PATCH /api/v1/gift-card-trading/admin/products/{id} · operationId: giftCardTrading_adminUpsertProduct_2 · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardTrading_adminUpsertProduct_2(string $id, array $body): mixed
    {
        return $this->client->request('PATCH', '/api/v1/gift-card-trading/admin/products/{id}', ['id' => $id], body: $body);
    }

    /** GET /api/v1/gift-card-trading/admin/providers · operationId: giftCardTrading_adminProviders · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardTrading_adminProviders(): mixed
    {
        return $this->client->request('GET', '/api/v1/gift-card-trading/admin/providers');
    }

    /** POST /api/v1/gift-card-trading/admin/providers · operationId: giftCardTrading_adminSaveProvider · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardTrading_adminSaveProvider(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/gift-card-trading/admin/providers', body: $body);
    }

    /** PATCH /api/v1/gift-card-trading/admin/providers/{id} · operationId: giftCardTrading_adminSaveProvider_2 · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardTrading_adminSaveProvider_2(string $id, array $body): mixed
    {
        return $this->client->request('PATCH', '/api/v1/gift-card-trading/admin/providers/{id}', ['id' => $id], body: $body);
    }

    /** PUT /api/v1/gift-card-trading/admin/providers/{id}/secrets · operationId: giftCardTrading_adminProviderSecrets · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardTrading_adminProviderSecrets(string $id, array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/gift-card-trading/admin/providers/{id}/secrets', ['id' => $id], body: $body);
    }

    /** POST /api/v1/gift-card-trading/admin/providers/{id}/sync · operationId: giftCardTrading_adminSyncProvider · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardTrading_adminSyncProvider(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/gift-card-trading/admin/providers/{id}/sync', ['id' => $id], body: $body);
    }

    /** POST /api/v1/gift-card-trading/admin/providers/{id}/test · operationId: giftCardTrading_adminTestProvider · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardTrading_adminTestProvider(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/gift-card-trading/admin/providers/{id}/test', ['id' => $id], body: $body);
    }

    /** GET /api/v1/gift-card-trading/admin/reconciliation · operationId: giftCardTrading_adminReconciliation · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardTrading_adminReconciliation(): mixed
    {
        return $this->client->request('GET', '/api/v1/gift-card-trading/admin/reconciliation');
    }

    /** POST /api/v1/gift-card-trading/admin/reconciliation/run · operationId: giftCardTrading_adminReconciliation_2 · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardTrading_adminReconciliation_2(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/gift-card-trading/admin/reconciliation/run', body: $body);
    }

    /** GET /api/v1/gift-card-trading/admin/redemptions · operationId: giftCardTrading_adminRedemptions · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardTrading_adminRedemptions(): mixed
    {
        return $this->client->request('GET', '/api/v1/gift-card-trading/admin/redemptions');
    }

    /** POST /api/v1/gift-card-trading/admin/redemptions/{id}/transition · operationId: giftCardTrading_adminTransition · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardTrading_adminTransition(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/gift-card-trading/admin/redemptions/{id}/transition', ['id' => $id], body: $body);
    }

    /** GET /api/v1/gift-card-trading/admin/withdrawal-policy · operationId: giftCardTrading_adminWithdrawalPolicy · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardTrading_adminWithdrawalPolicy(): mixed
    {
        return $this->client->request('GET', '/api/v1/gift-card-trading/admin/withdrawal-policy');
    }

    /** PUT /api/v1/gift-card-trading/admin/withdrawal-policy · operationId: giftCardTrading_adminSaveWithdrawalPolicy · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardTrading_adminSaveWithdrawalPolicy(array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/gift-card-trading/admin/withdrawal-policy', body: $body);
    }

    /** POST /api/v1/gift-card-trading/admin/withdrawals/{id}/retry · operationId: giftCardTrading_adminRetryWithdrawal · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardTrading_adminRetryWithdrawal(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/gift-card-trading/admin/withdrawals/{id}/retry', ['id' => $id], body: $body);
    }

    /** POST /api/v1/gift-card-trading/admin/withdrawals/{id}/review · operationId: giftCardTrading_adminReviewWithdrawal · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardTrading_adminReviewWithdrawal(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/gift-card-trading/admin/withdrawals/{id}/review', ['id' => $id], body: $body);
    }

    /** POST /api/v1/gift-card-trading/admin/withdrawals/pause · operationId: giftCardTrading_adminWithdrawalPause · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardTrading_adminWithdrawalPause(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/gift-card-trading/admin/withdrawals/pause', body: $body);
    }

    /** POST /api/v1/gift-card-trading/admin/withdrawals/process-now · operationId: giftCardTrading_adminProcessWithdrawals · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardTrading_adminProcessWithdrawals(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/gift-card-trading/admin/withdrawals/process-now', body: $body);
    }

    /** GET /api/v1/gift-card-trading/admin/withdrawals/queue · operationId: giftCardTrading_adminWithdrawalQueue · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardTrading_adminWithdrawalQueue(): mixed
    {
        return $this->client->request('GET', '/api/v1/gift-card-trading/admin/withdrawals/queue');
    }

    /** GET /api/v1/gift-card-trading/admin/withdrawals/summary · operationId: giftCardTrading_adminWithdrawalSummary · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardTrading_adminWithdrawalSummary(): mixed
    {
        return $this->client->request('GET', '/api/v1/gift-card-trading/admin/withdrawals/summary');
    }

    /** GET /api/v1/gift-card-trading/payouts/bank-accounts · operationId: giftCardTrading_myBankAccounts · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardTrading_myBankAccounts(): mixed
    {
        return $this->client->request('GET', '/api/v1/gift-card-trading/payouts/bank-accounts');
    }

    /** POST /api/v1/gift-card-trading/payouts/bank-accounts · operationId: giftCardTrading_post_payouts_bank_accounts · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardTrading_post_payouts_bank_accounts(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/gift-card-trading/payouts/bank-accounts', body: $body);
    }

    /** GET /api/v1/gift-card-trading/payouts/banks · operationId: giftCardTrading_banks · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardTrading_banks(): mixed
    {
        return $this->client->request('GET', '/api/v1/gift-card-trading/payouts/banks');
    }

    /** GET /api/v1/gift-card-trading/payouts/withdrawability · operationId: giftCardTrading_myWithdrawability · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardTrading_myWithdrawability(): mixed
    {
        return $this->client->request('GET', '/api/v1/gift-card-trading/payouts/withdrawability');
    }

    /** GET /api/v1/gift-card-trading/payouts/withdrawals · operationId: giftCardTrading_myWithdrawals · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardTrading_myWithdrawals(): mixed
    {
        return $this->client->request('GET', '/api/v1/gift-card-trading/payouts/withdrawals');
    }

    /** POST /api/v1/gift-card-trading/payouts/withdrawals · operationId: giftCardTrading_post_payouts_withdrawals · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardTrading_post_payouts_withdrawals(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/gift-card-trading/payouts/withdrawals', body: $body);
    }

    /** POST /api/v1/gift-card-trading/payouts/withdrawals/{id}/verify · operationId: giftCardTrading_verifyWithdrawal · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardTrading_verifyWithdrawal(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/gift-card-trading/payouts/withdrawals/{id}/verify', ['id' => $id], body: $body);
    }

    /** GET /api/v1/gift-card-trading/products · operationId: giftCardTrading_products · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardTrading_products(): mixed
    {
        return $this->client->request('GET', '/api/v1/gift-card-trading/products');
    }

    /** POST /api/v1/gift-card-trading/quotes · operationId: giftCardTrading_createQuote · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardTrading_createQuote(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/gift-card-trading/quotes', body: $body);
    }

    /** GET /api/v1/gift-card-trading/redemptions · operationId: giftCardTrading_myRedemptions · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardTrading_myRedemptions(): mixed
    {
        return $this->client->request('GET', '/api/v1/gift-card-trading/redemptions');
    }

    /** POST /api/v1/gift-card-trading/redemptions · operationId: giftCardTrading_submitRedemption · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardTrading_submitRedemption(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/gift-card-trading/redemptions', body: $body);
    }

    /** GET /api/v1/gift-card-trading/redemptions/{id} · operationId: giftCardTrading_myRedemption · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardTrading_myRedemption(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/gift-card-trading/redemptions/{id}', ['id' => $id]);
    }

    /** POST /api/v1/gift-card-trading/webhooks/payouts/{gateway} · operationId: giftCardTrading_payoutWebhook · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardTrading_payoutWebhook(string $gateway, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/gift-card-trading/webhooks/payouts/{gateway}', ['gateway' => $gateway], body: $body);
    }

    /** POST /api/v1/gift-card-trading/webhooks/providers/{provider} · operationId: giftCardTrading_providerWebhook · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardTrading_providerWebhook(string $provider, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/gift-card-trading/webhooks/providers/{provider}', ['provider' => $provider], body: $body);
    }

    /** POST /api/v1/gift-cards · operationId: giftCardPublicApi_issue · public endpoint (no bearer token required) */
    public function giftCardPublicApi_issue(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/gift-cards', body: $body);
    }

    /** GET /api/v1/gift-cards/{id} · operationId: giftCardPublicApi_getCard · public endpoint (no bearer token required) */
    public function giftCardPublicApi_getCard(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/gift-cards/{id}', ['id' => $id]);
    }

    /** GET /api/v1/gift-cards/{id}/balance · operationId: giftCardPublicApi_balance · public endpoint (no bearer token required) */
    public function giftCardPublicApi_balance(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/gift-cards/{id}/balance', ['id' => $id]);
    }

    /** POST /api/v1/gift-cards/{id}/cancel · operationId: giftCardPublicApi_cancel · public endpoint (no bearer token required) */
    public function giftCardPublicApi_cancel(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/gift-cards/{id}/cancel', ['id' => $id], body: $body);
    }

    /** GET /api/v1/gift-cards/admin/attempts · operationId: giftCardAdmin_listAttemptsAdmin · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardAdmin_listAttemptsAdmin(): mixed
    {
        return $this->client->request('GET', '/api/v1/gift-cards/admin/attempts');
    }

    /** GET /api/v1/gift-cards/admin/batches · operationId: giftCardAdmin_listBatches · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardAdmin_listBatches(): mixed
    {
        return $this->client->request('GET', '/api/v1/gift-cards/admin/batches');
    }

    /** POST /api/v1/gift-cards/admin/batches · operationId: giftCardAdmin_createBatch · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardAdmin_createBatch(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/gift-cards/admin/batches', body: $body);
    }

    /** POST /api/v1/gift-cards/admin/breakage/forecast · operationId: giftCardAdmin_forecastBreakage · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardAdmin_forecastBreakage(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/gift-cards/admin/breakage/forecast', body: $body);
    }

    /** GET /api/v1/gift-cards/admin/breakage/forecasts · operationId: giftCardAdmin_listBreakageForecasts · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardAdmin_listBreakageForecasts(): mixed
    {
        return $this->client->request('GET', '/api/v1/gift-cards/admin/breakage/forecasts');
    }

    /** GET /api/v1/gift-cards/admin/cards · operationId: giftCardAdmin_listCards · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardAdmin_listCards(): mixed
    {
        return $this->client->request('GET', '/api/v1/gift-cards/admin/cards');
    }

    /** POST /api/v1/gift-cards/admin/cards/{id}/cancel · operationId: giftCardAdmin_cancelCard · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardAdmin_cancelCard(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/gift-cards/admin/cards/{id}/cancel', ['id' => $id], body: $body);
    }

    /** POST /api/v1/gift-cards/admin/cards/{id}/lock · operationId: giftCardAdmin_lockCard · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardAdmin_lockCard(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/gift-cards/admin/cards/{id}/lock', ['id' => $id], body: $body);
    }

    /** POST /api/v1/gift-cards/admin/cards/{id}/pin/reset · operationId: giftCardAdmin_resetCardPinAdmin · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardAdmin_resetCardPinAdmin(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/gift-cards/admin/cards/{id}/pin/reset', ['id' => $id], body: $body);
    }

    /** POST /api/v1/gift-cards/admin/cards/{id}/pin/unlock · operationId: giftCardAdmin_unlockCardPinAdmin · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardAdmin_unlockCardPinAdmin(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/gift-cards/admin/cards/{id}/pin/unlock', ['id' => $id], body: $body);
    }

    /** POST /api/v1/gift-cards/admin/cards/{id}/unlock · operationId: giftCardAdmin_unlockCard · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardAdmin_unlockCard(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/gift-cards/admin/cards/{id}/unlock', ['id' => $id], body: $body);
    }

    /** GET /api/v1/gift-cards/admin/corporate-issuances · operationId: giftCardAdmin_listCorporateIssuances · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardAdmin_listCorporateIssuances(): mixed
    {
        return $this->client->request('GET', '/api/v1/gift-cards/admin/corporate-issuances');
    }

    /** POST /api/v1/gift-cards/admin/corporate-issuances · operationId: giftCardAdmin_requestCorporateIssuance · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardAdmin_requestCorporateIssuance(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/gift-cards/admin/corporate-issuances', body: $body);
    }

    /** POST /api/v1/gift-cards/admin/corporate-issuances/{id}/approve · operationId: giftCardAdmin_approveCorporateIssuance · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardAdmin_approveCorporateIssuance(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/gift-cards/admin/corporate-issuances/{id}/approve', ['id' => $id], body: $body);
    }

    /** POST /api/v1/gift-cards/admin/corporate-issuances/{id}/reject · operationId: giftCardAdmin_rejectCorporateIssuance · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardAdmin_rejectCorporateIssuance(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/gift-cards/admin/corporate-issuances/{id}/reject', ['id' => $id], body: $body);
    }

    /** POST /api/v1/gift-cards/admin/corporate-programs/{id}/kyc · operationId: giftCardAdmin_setProgramKyc · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardAdmin_setProgramKyc(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/gift-cards/admin/corporate-programs/{id}/kyc', ['id' => $id], body: $body);
    }

    /** GET /api/v1/gift-cards/admin/distributions · operationId: giftCardAdmin_listDistributions · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardAdmin_listDistributions(): mixed
    {
        return $this->client->request('GET', '/api/v1/gift-cards/admin/distributions');
    }

    /** POST /api/v1/gift-cards/admin/distributions/process · operationId: giftCardAdmin_processQueuedDistributions · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardAdmin_processQueuedDistributions(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/gift-cards/admin/distributions/process', body: $body);
    }

    /** POST /api/v1/gift-cards/admin/merchant-network/credentials/{onboardingId} · operationId: giftCardMerchantNetworkAdmin_issueCredentials · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardMerchantNetworkAdmin_issueCredentials(string $onboardingId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/gift-cards/admin/merchant-network/credentials/{onboardingId}', ['onboardingId' => $onboardingId], body: $body);
    }

    /** GET /api/v1/gift-cards/admin/merchant-network/intents · operationId: giftCardMerchantNetworkAdmin_adminListIntents · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardMerchantNetworkAdmin_adminListIntents(): mixed
    {
        return $this->client->request('GET', '/api/v1/gift-cards/admin/merchant-network/intents');
    }

    /** GET /api/v1/gift-cards/admin/merchant-network/ledger · operationId: giftCardMerchantNetworkAdmin_adminListLedger · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardMerchantNetworkAdmin_adminListLedger(): mixed
    {
        return $this->client->request('GET', '/api/v1/gift-cards/admin/merchant-network/ledger');
    }

    /** GET /api/v1/gift-cards/admin/merchant-network/payments · operationId: giftCardMerchantNetworkAdmin_adminListPayments · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardMerchantNetworkAdmin_adminListPayments(): mixed
    {
        return $this->client->request('GET', '/api/v1/gift-cards/admin/merchant-network/payments');
    }

    /** GET /api/v1/gift-cards/admin/merchant-network/reconcile · operationId: giftCardMerchantNetworkAdmin_reconcile · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardMerchantNetworkAdmin_reconcile(): mixed
    {
        return $this->client->request('GET', '/api/v1/gift-cards/admin/merchant-network/reconcile');
    }

    /** GET /api/v1/gift-cards/admin/merchant-network/refunds · operationId: giftCardMerchantNetworkAdmin_adminListRefunds · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardMerchantNetworkAdmin_adminListRefunds(): mixed
    {
        return $this->client->request('GET', '/api/v1/gift-cards/admin/merchant-network/refunds');
    }

    /** GET /api/v1/gift-cards/admin/merchant-network/settlements · operationId: giftCardMerchantNetworkAdmin_adminListSettlements · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardMerchantNetworkAdmin_adminListSettlements(): mixed
    {
        return $this->client->request('GET', '/api/v1/gift-cards/admin/merchant-network/settlements');
    }

    /** POST /api/v1/gift-cards/admin/merchant-network/settlements/{settlementId}/settle · operationId: giftCardMerchantNetworkAdmin_settleMerchantSettlement · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardMerchantNetworkAdmin_settleMerchantSettlement(string $settlementId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/gift-cards/admin/merchant-network/settlements/{settlementId}/settle', ['settlementId' => $settlementId], body: $body);
    }

    /** GET /api/v1/gift-cards/admin/merchant-network/webhook-events · operationId: giftCardMerchantNetworkAdmin_adminListWebhookEvents · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardMerchantNetworkAdmin_adminListWebhookEvents(): mixed
    {
        return $this->client->request('GET', '/api/v1/gift-cards/admin/merchant-network/webhook-events');
    }

    /** POST /api/v1/gift-cards/admin/merchant-network/webhooks/process · operationId: giftCardMerchantNetworkAdmin_processWebhookQueue · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardMerchantNetworkAdmin_processWebhookQueue(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/gift-cards/admin/merchant-network/webhooks/process', body: $body);
    }

    /** GET /api/v1/gift-cards/admin/policy · operationId: giftCardAdmin_getGiftCardPolicy · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardAdmin_getGiftCardPolicy(): mixed
    {
        return $this->client->request('GET', '/api/v1/gift-cards/admin/policy');
    }

    /** POST /api/v1/gift-cards/admin/policy · operationId: giftCardAdmin_updateGiftCardPolicy · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardAdmin_updateGiftCardPolicy(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/gift-cards/admin/policy', body: $body);
    }

    /** GET /api/v1/gift-cards/admin/redemptions · operationId: giftCardAdmin_listRedemptions · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardAdmin_listRedemptions(): mixed
    {
        return $this->client->request('GET', '/api/v1/gift-cards/admin/redemptions');
    }

    /** GET /api/v1/gift-cards/admin/security-checks · operationId: giftCardAdmin_listSecurityChecks · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardAdmin_listSecurityChecks(): mixed
    {
        return $this->client->request('GET', '/api/v1/gift-cards/admin/security-checks');
    }

    /** GET /api/v1/gift-cards/admin/summary · operationId: giftCardAdmin_adminSummary · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardAdmin_adminSummary(): mixed
    {
        return $this->client->request('GET', '/api/v1/gift-cards/admin/summary');
    }

    /** GET /api/v1/gift-cards/admin/templates · operationId: giftCardAdmin_listTemplates · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardAdmin_listTemplates(): mixed
    {
        return $this->client->request('GET', '/api/v1/gift-cards/admin/templates');
    }

    /** POST /api/v1/gift-cards/admin/templates · operationId: giftCardAdmin_createTemplate · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardAdmin_createTemplate(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/gift-cards/admin/templates', body: $body);
    }

    /** GET /api/v1/gift-cards/admin/transfers · operationId: giftCardAdmin_listTransfersAdmin · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardAdmin_listTransfersAdmin(): mixed
    {
        return $this->client->request('GET', '/api/v1/gift-cards/admin/transfers');
    }

    /** GET /api/v1/gift-cards/admin/wallet-redemptions · operationId: giftCardAdmin_listWalletRedemptionsAdmin · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardAdmin_listWalletRedemptionsAdmin(): mixed
    {
        return $this->client->request('GET', '/api/v1/gift-cards/admin/wallet-redemptions');
    }

    /** POST /api/v1/gift-cards/admin/wallet-redemptions/{id}/reverse · operationId: giftCardAdmin_reverseWalletRedemptionAdmin · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardAdmin_reverseWalletRedemptionAdmin(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/gift-cards/admin/wallet-redemptions/{id}/reverse', ['id' => $id], body: $body);
    }

    /** GET /api/v1/gift-cards/admin/wallet-redemptions/reconcile · operationId: giftCardAdmin_reconcileWalletRedemptionsAdmin · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardAdmin_reconcileWalletRedemptionsAdmin(): mixed
    {
        return $this->client->request('GET', '/api/v1/gift-cards/admin/wallet-redemptions/reconcile');
    }

    /** POST /api/v1/gift-cards/ai-recommendations · operationId: giftCardPlatform_createAiRecommendation · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardPlatform_createAiRecommendation(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/gift-cards/ai-recommendations', body: $body);
    }

    /** GET /api/v1/gift-cards/analytics · operationId: giftCardPlatform_listAnalytics · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardPlatform_listAnalytics(): mixed
    {
        return $this->client->request('GET', '/api/v1/gift-cards/analytics');
    }

    /** POST /api/v1/gift-cards/analytics · operationId: giftCardPlatform_upsertAnalytics · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardPlatform_upsertAnalytics(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/gift-cards/analytics', body: $body);
    }

    /** GET /api/v1/gift-cards/batches · operationId: giftCardPlatform_listBatches · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardPlatform_listBatches(): mixed
    {
        return $this->client->request('GET', '/api/v1/gift-cards/batches');
    }

    /** POST /api/v1/gift-cards/batches · operationId: giftCardPlatform_createBatch · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardPlatform_createBatch(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/gift-cards/batches', body: $body);
    }

    /** GET /api/v1/gift-cards/cards · operationId: giftCardPlatform_listCards · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardPlatform_listCards(): mixed
    {
        return $this->client->request('GET', '/api/v1/gift-cards/cards');
    }

    /** POST /api/v1/gift-cards/cards/{id}/activate · operationId: giftCardPlatform_activateCard · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardPlatform_activateCard(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/gift-cards/cards/{id}/activate', ['id' => $id], body: $body);
    }

    /** GET /api/v1/gift-cards/cards/{id}/balance · operationId: giftCardPlatform_getCardBalance · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardPlatform_getCardBalance(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/gift-cards/cards/{id}/balance', ['id' => $id]);
    }

    /** GET /api/v1/gift-cards/cards/{id}/barcode.png · operationId: giftCardPlatform_getCardBarcodePng · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardPlatform_getCardBarcodePng(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/gift-cards/cards/{id}/barcode.png', ['id' => $id]);
    }

    /** POST /api/v1/gift-cards/cards/{id}/events · operationId: giftCardPlatform_addLifecycleEvent · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardPlatform_addLifecycleEvent(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/gift-cards/cards/{id}/events', ['id' => $id], body: $body);
    }

    /** GET /api/v1/gift-cards/cards/{id}/info · operationId: giftCardPlatform_getCardInfo · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardPlatform_getCardInfo(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/gift-cards/cards/{id}/info', ['id' => $id]);
    }

    /** POST /api/v1/gift-cards/cards/{id}/issue · operationId: giftCardPlatform_issueAndDeliver · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardPlatform_issueAndDeliver(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/gift-cards/cards/{id}/issue', ['id' => $id], body: $body);
    }

    /** POST /api/v1/gift-cards/cards/{id}/pin · operationId: giftCardPlatform_setCardPin · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardPlatform_setCardPin(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/gift-cards/cards/{id}/pin', ['id' => $id], body: $body);
    }

    /** POST /api/v1/gift-cards/cards/{id}/pin/change · operationId: giftCardPlatform_changeCardPin · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardPlatform_changeCardPin(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/gift-cards/cards/{id}/pin/change', ['id' => $id], body: $body);
    }

    /** GET /api/v1/gift-cards/cards/{id}/qr.png · operationId: giftCardPlatform_getCardQrPng · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardPlatform_getCardQrPng(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/gift-cards/cards/{id}/qr.png', ['id' => $id]);
    }

    /** POST /api/v1/gift-cards/cards/{id}/redeem-to-wallet · operationId: giftCardPlatform_redeemToWallet · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardPlatform_redeemToWallet(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/gift-cards/cards/{id}/redeem-to-wallet', ['id' => $id], body: $body);
    }

    /** POST /api/v1/gift-cards/cards/{id}/reload · operationId: giftCardPlatform_reloadCard · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardPlatform_reloadCard(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/gift-cards/cards/{id}/reload', ['id' => $id], body: $body);
    }

    /** GET /api/v1/gift-cards/cards/{id}/reloads · operationId: giftCardPlatform_listReloads · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardPlatform_listReloads(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/gift-cards/cards/{id}/reloads', ['id' => $id]);
    }

    /** GET /api/v1/gift-cards/cards/{id}/transactions · operationId: giftCardPlatform_getCardTransactions · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardPlatform_getCardTransactions(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/gift-cards/cards/{id}/transactions', ['id' => $id]);
    }

    /** POST /api/v1/gift-cards/cards/{id}/transfer · operationId: giftCardPlatform_transferGiftCard · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardPlatform_transferGiftCard(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/gift-cards/cards/{id}/transfer', ['id' => $id], body: $body);
    }

    /** POST /api/v1/gift-cards/cards/scan · operationId: giftCardPlatform_resolveScannedCard · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardPlatform_resolveScannedCard(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/gift-cards/cards/scan', body: $body);
    }

    /** GET /api/v1/gift-cards/corporate-programs · operationId: giftCardPlatform_listCorporatePrograms · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardPlatform_listCorporatePrograms(): mixed
    {
        return $this->client->request('GET', '/api/v1/gift-cards/corporate-programs');
    }

    /** POST /api/v1/gift-cards/corporate-programs · operationId: giftCardPlatform_createCorporateProgram · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardPlatform_createCorporateProgram(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/gift-cards/corporate-programs', body: $body);
    }

    /** POST /api/v1/gift-cards/distributions · operationId: giftCardPlatform_createDistribution · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardPlatform_createDistribution(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/gift-cards/distributions', body: $body);
    }

    /** POST /api/v1/gift-cards/distributions/{id}/deliver · operationId: giftCardPlatform_deliverDistribution · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardPlatform_deliverDistribution(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/gift-cards/distributions/{id}/deliver', ['id' => $id], body: $body);
    }

    /** POST /api/v1/gift-cards/distributions/process · operationId: giftCardPlatform_processQueuedDistributions · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardPlatform_processQueuedDistributions(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/gift-cards/distributions/process', body: $body);
    }

    /** GET /api/v1/gift-cards/external-orders · operationId: giftCardPlatform_listExternalOrders · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardPlatform_listExternalOrders(): mixed
    {
        return $this->client->request('GET', '/api/v1/gift-cards/external-orders');
    }

    /** POST /api/v1/gift-cards/external-orders · operationId: giftCardPlatform_createExternalOrder · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardPlatform_createExternalOrder(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/gift-cards/external-orders', body: $body);
    }

    /** POST /api/v1/gift-cards/external-orders/{id}/settle · operationId: giftCardPlatform_settleExternalOrder · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardPlatform_settleExternalOrder(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/gift-cards/external-orders/{id}/settle', ['id' => $id], body: $body);
    }

    /** GET /api/v1/gift-cards/listings · operationId: giftCardPlatform_listListings · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardPlatform_listListings(): mixed
    {
        return $this->client->request('GET', '/api/v1/gift-cards/listings');
    }

    /** POST /api/v1/gift-cards/listings · operationId: giftCardPlatform_createListing · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardPlatform_createListing(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/gift-cards/listings', body: $body);
    }

    /** GET /api/v1/gift-cards/mine · operationId: giftCardPlatform_listMyCards · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardPlatform_listMyCards(): mixed
    {
        return $this->client->request('GET', '/api/v1/gift-cards/mine');
    }

    /** GET /api/v1/gift-cards/onboardings · operationId: giftCardPlatform_listOnboardings · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardPlatform_listOnboardings(): mixed
    {
        return $this->client->request('GET', '/api/v1/gift-cards/onboardings');
    }

    /** POST /api/v1/gift-cards/onboardings · operationId: giftCardPlatform_createOnboarding · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardPlatform_createOnboarding(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/gift-cards/onboardings', body: $body);
    }

    /** PATCH /api/v1/gift-cards/onboardings/{id}/status · operationId: giftCardPlatform_updateOnboarding · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardPlatform_updateOnboarding(string $id, array $body): mixed
    {
        return $this->client->request('PATCH', '/api/v1/gift-cards/onboardings/{id}/status', ['id' => $id], body: $body);
    }

    /** GET /api/v1/gift-cards/payments/{intentId} · operationId: giftCardMerchantPayments_getPaymentStatus · public endpoint (no bearer token required) */
    public function giftCardMerchantPayments_getPaymentStatus(string $intentId): mixed
    {
        return $this->client->request('GET', '/api/v1/gift-cards/payments/{intentId}', ['intentId' => $intentId]);
    }

    /** POST /api/v1/gift-cards/payments/{intentId}/capture · operationId: giftCardMerchantPayments_capturePayment · public endpoint (no bearer token required) */
    public function giftCardMerchantPayments_capturePayment(string $intentId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/gift-cards/payments/{intentId}/capture', ['intentId' => $intentId], body: $body);
    }

    /** POST /api/v1/gift-cards/payments/{intentId}/void · operationId: giftCardMerchantPayments_voidAuthorization · public endpoint (no bearer token required) */
    public function giftCardMerchantPayments_voidAuthorization(string $intentId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/gift-cards/payments/{intentId}/void', ['intentId' => $intentId], body: $body);
    }

    /** POST /api/v1/gift-cards/payments/authorize · operationId: giftCardMerchantPayments_authorizePayment · public endpoint (no bearer token required) */
    public function giftCardMerchantPayments_authorizePayment(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/gift-cards/payments/authorize', body: $body);
    }

    /** GET /api/v1/gift-cards/payments/intents · operationId: giftCardMerchantPayments_listMyIntents · public endpoint (no bearer token required) */
    public function giftCardMerchantPayments_listMyIntents(): mixed
    {
        return $this->client->request('GET', '/api/v1/gift-cards/payments/intents');
    }

    /** POST /api/v1/gift-cards/payments/intents · operationId: giftCardMerchantPayments_createIntent · public endpoint (no bearer token required) */
    public function giftCardMerchantPayments_createIntent(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/gift-cards/payments/intents', body: $body);
    }

    /** GET /api/v1/gift-cards/payments/payments · operationId: giftCardMerchantPayments_listMyPayments · public endpoint (no bearer token required) */
    public function giftCardMerchantPayments_listMyPayments(): mixed
    {
        return $this->client->request('GET', '/api/v1/gift-cards/payments/payments');
    }

    /** POST /api/v1/gift-cards/payments/payments/{paymentId}/refund · operationId: giftCardMerchantPayments_refundPayment · public endpoint (no bearer token required) */
    public function giftCardMerchantPayments_refundPayment(string $paymentId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/gift-cards/payments/payments/{paymentId}/refund', ['paymentId' => $paymentId], body: $body);
    }

    /** GET /api/v1/gift-cards/payments/webhook-events · operationId: giftCardMerchantPayments_listMyWebhookEvents · public endpoint (no bearer token required) */
    public function giftCardMerchantPayments_listMyWebhookEvents(): mixed
    {
        return $this->client->request('GET', '/api/v1/gift-cards/payments/webhook-events');
    }

    /** GET /api/v1/gift-cards/policy · operationId: giftCardPlatform_getGiftCardPolicy · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardPlatform_getGiftCardPolicy(): mixed
    {
        return $this->client->request('GET', '/api/v1/gift-cards/policy');
    }

    /** GET /api/v1/gift-cards/providers · operationId: giftCardPlatform_listProviders · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardPlatform_listProviders(): mixed
    {
        return $this->client->request('GET', '/api/v1/gift-cards/providers');
    }

    /** POST /api/v1/gift-cards/providers · operationId: giftCardPlatform_registerProvider · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardPlatform_registerProvider(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/gift-cards/providers', body: $body);
    }

    /** POST /api/v1/gift-cards/redeem · operationId: giftCardPublicApi_redeem · public endpoint (no bearer token required) */
    public function giftCardPublicApi_redeem(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/gift-cards/redeem', body: $body);
    }

    /** POST /api/v1/gift-cards/redemptions · operationId: giftCardPlatform_redeem · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardPlatform_redeem(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/gift-cards/redemptions', body: $body);
    }

    /** POST /api/v1/gift-cards/redemptions/{reference}/reverse · operationId: giftCardPublicApi_reverse · public endpoint (no bearer token required) */
    public function giftCardPublicApi_reverse(string $reference, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/gift-cards/redemptions/{reference}/reverse', ['reference' => $reference], body: $body);
    }

    /** POST /api/v1/gift-cards/sandbox/test-cards · operationId: giftCardPublicApi_sandboxTestCards · public endpoint (no bearer token required) */
    public function giftCardPublicApi_sandboxTestCards(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/gift-cards/sandbox/test-cards', body: $body);
    }

    /** POST /api/v1/gift-cards/security-checks · operationId: giftCardPlatform_runSecurityCheck · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardPlatform_runSecurityCheck(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/gift-cards/security-checks', body: $body);
    }

    /** GET /api/v1/gift-cards/store/admin/cards · operationId: giftCardStore_adminCards · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardStore_adminCards(): mixed
    {
        return $this->client->request('GET', '/api/v1/gift-cards/store/admin/cards');
    }

    /** GET /api/v1/gift-cards/store/admin/cards/{id} · operationId: giftCardStore_adminCardDetail · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardStore_adminCardDetail(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/gift-cards/store/admin/cards/{id}', ['id' => $id]);
    }

    /** POST /api/v1/gift-cards/store/admin/cards/{id}/cancel · operationId: giftCardStore_adminCancel · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardStore_adminCancel(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/gift-cards/store/admin/cards/{id}/cancel', ['id' => $id], body: $body);
    }

    /** POST /api/v1/gift-cards/store/admin/cards/{id}/reveal · operationId: giftCardStore_adminReveal · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardStore_adminReveal(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/gift-cards/store/admin/cards/{id}/reveal', ['id' => $id], body: $body);
    }

    /** POST /api/v1/gift-cards/store/admin/cards/{id}/suspend · operationId: giftCardStore_adminSuspend · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardStore_adminSuspend(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/gift-cards/store/admin/cards/{id}/suspend', ['id' => $id], body: $body);
    }

    /** POST /api/v1/gift-cards/store/admin/cards/{id}/unsuspend · operationId: giftCardStore_adminUnsuspend · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardStore_adminUnsuspend(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/gift-cards/store/admin/cards/{id}/unsuspend', ['id' => $id], body: $body);
    }

    /** GET /api/v1/gift-cards/store/admin/catalogue · operationId: giftCardStore_adminCatalogue · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardStore_adminCatalogue(): mixed
    {
        return $this->client->request('GET', '/api/v1/gift-cards/store/admin/catalogue');
    }

    /** POST /api/v1/gift-cards/store/admin/catalogue/seed · operationId: giftCardStore_adminSeedCatalogue · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardStore_adminSeedCatalogue(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/gift-cards/store/admin/catalogue/seed', body: $body);
    }

    /** POST /api/v1/gift-cards/store/admin/denominations · operationId: giftCardStore_adminCreateDenomination · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardStore_adminCreateDenomination(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/gift-cards/store/admin/denominations', body: $body);
    }

    /** PATCH /api/v1/gift-cards/store/admin/denominations/{id} · operationId: giftCardStore_adminUpdateDenomination · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardStore_adminUpdateDenomination(string $id, array $body): mixed
    {
        return $this->client->request('PATCH', '/api/v1/gift-cards/store/admin/denominations/{id}', ['id' => $id], body: $body);
    }

    /** POST /api/v1/gift-cards/store/admin/denominations/refresh · operationId: giftCardStore_adminRefreshDenominationLadders · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardStore_adminRefreshDenominationLadders(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/gift-cards/store/admin/denominations/refresh', body: $body);
    }

    /** GET /api/v1/gift-cards/store/admin/design · operationId: giftCardStore_adminGetDesign · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardStore_adminGetDesign(): mixed
    {
        return $this->client->request('GET', '/api/v1/gift-cards/store/admin/design');
    }

    /** PUT /api/v1/gift-cards/store/admin/design · operationId: giftCardStore_adminUpdateDesign · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardStore_adminUpdateDesign(array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/gift-cards/store/admin/design', body: $body);
    }

    /** GET /api/v1/gift-cards/store/admin/fx · operationId: giftCardStore_adminFxStatus · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardStore_adminFxStatus(): mixed
    {
        return $this->client->request('GET', '/api/v1/gift-cards/store/admin/fx');
    }

    /** PUT /api/v1/gift-cards/store/admin/fx · operationId: giftCardStore_adminUpdateFxConfig · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardStore_adminUpdateFxConfig(array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/gift-cards/store/admin/fx', body: $body);
    }

    /** POST /api/v1/gift-cards/store/admin/fx-policies · operationId: giftCardStore_adminUpsertFxPolicy · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardStore_adminUpsertFxPolicy(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/gift-cards/store/admin/fx-policies', body: $body);
    }

    /** POST /api/v1/gift-cards/store/admin/fx/refresh · operationId: giftCardStore_adminRefreshFxRates · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardStore_adminRefreshFxRates(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/gift-cards/store/admin/fx/refresh', body: $body);
    }

    /** GET /api/v1/gift-cards/store/admin/orders · operationId: giftCardStore_adminOrders · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardStore_adminOrders(): mixed
    {
        return $this->client->request('GET', '/api/v1/gift-cards/store/admin/orders');
    }

    /** POST /api/v1/gift-cards/store/admin/regions · operationId: giftCardStore_adminUpsertRegion · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardStore_adminUpsertRegion(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/gift-cards/store/admin/regions', body: $body);
    }

    /** GET /api/v1/gift-cards/store/cards/{id} · operationId: giftCardStore_cardPackage · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardStore_cardPackage(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/gift-cards/store/cards/{id}', ['id' => $id]);
    }

    /** GET /api/v1/gift-cards/store/cards/{id}/back.png · operationId: giftCardStore_cardBackPng · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardStore_cardBackPng(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/gift-cards/store/cards/{id}/back.png', ['id' => $id]);
    }

    /** GET /api/v1/gift-cards/store/cards/{id}/barcode.png · operationId: giftCardStore_cardBarcodePng · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardStore_cardBarcodePng(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/gift-cards/store/cards/{id}/barcode.png', ['id' => $id]);
    }

    /** GET /api/v1/gift-cards/store/cards/{id}/front.png · operationId: giftCardStore_cardFrontPng · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardStore_cardFrontPng(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/gift-cards/store/cards/{id}/front.png', ['id' => $id]);
    }

    /** GET /api/v1/gift-cards/store/cards/{id}/qr.png · operationId: giftCardStore_cardQrPng · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardStore_cardQrPng(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/gift-cards/store/cards/{id}/qr.png', ['id' => $id]);
    }

    /** POST /api/v1/gift-cards/store/cards/{id}/redeem-to-wallet · operationId: giftCardStore_redeemToWallet · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardStore_redeemToWallet(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/gift-cards/store/cards/{id}/redeem-to-wallet', ['id' => $id], body: $body);
    }

    /** POST /api/v1/gift-cards/store/cards/{id}/reveal · operationId: giftCardStore_revealCardCredentials · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardStore_revealCardCredentials(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/gift-cards/store/cards/{id}/reveal', ['id' => $id], body: $body);
    }

    /** GET /api/v1/gift-cards/store/catalogue · operationId: giftCardStore_getCatalogue · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardStore_getCatalogue(): mixed
    {
        return $this->client->request('GET', '/api/v1/gift-cards/store/catalogue');
    }

    /** POST /api/v1/gift-cards/store/claim · operationId: giftCardStore_claim · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardStore_claim(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/gift-cards/store/claim', body: $body);
    }

    /** GET /api/v1/gift-cards/store/designs/{id}/back.png · operationId: giftCardStore_getDesignPreviewBack · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardStore_getDesignPreviewBack(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/gift-cards/store/designs/{id}/back.png', ['id' => $id]);
    }

    /** GET /api/v1/gift-cards/store/designs/{id}/front.png · operationId: giftCardStore_getDesignPreviewFront · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardStore_getDesignPreviewFront(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/gift-cards/store/designs/{id}/front.png', ['id' => $id]);
    }

    /** GET /api/v1/gift-cards/store/mine · operationId: giftCardStore_myCards · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardStore_myCards(): mixed
    {
        return $this->client->request('GET', '/api/v1/gift-cards/store/mine');
    }

    /** GET /api/v1/gift-cards/store/orders/{orderId} · operationId: giftCardStore_purchaseByOrder · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardStore_purchaseByOrder(string $orderId): mixed
    {
        return $this->client->request('GET', '/api/v1/gift-cards/store/orders/{orderId}', ['orderId' => $orderId]);
    }

    /** GET /api/v1/gift-cards/store/orders/{orderId}/receipt · operationId: giftCardStore_orderReceipt · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardStore_orderReceipt(string $orderId): mixed
    {
        return $this->client->request('GET', '/api/v1/gift-cards/store/orders/{orderId}/receipt', ['orderId' => $orderId]);
    }

    /** POST /api/v1/gift-cards/store/purchase · operationId: giftCardStore_purchase · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardStore_purchase(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/gift-cards/store/purchase', body: $body);
    }

    /** POST /api/v1/gift-cards/store/quote · operationId: giftCardStore_quote · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardStore_quote(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/gift-cards/store/quote', body: $body);
    }

    /** POST /api/v1/gift-cards/store/redeem-code-to-wallet · operationId: giftCardStore_redeemCodeToWallet · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardStore_redeemCodeToWallet(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/gift-cards/store/redeem-code-to-wallet', body: $body);
    }

    /** GET /api/v1/gift-cards/store/themes · operationId: giftCardStore_getThemeLibrary · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardStore_getThemeLibrary(): mixed
    {
        return $this->client->request('GET', '/api/v1/gift-cards/store/themes');
    }

    /** POST /api/v1/gift-cards/store/verify · operationId: giftCardStore_verifyCardByReferencePost · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardStore_verifyCardByReferencePost(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/gift-cards/store/verify', body: $body);
    }

    /** GET /api/v1/gift-cards/store/verify/{reference} · operationId: giftCardStore_verifyCard · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardStore_verifyCard(string $reference): mixed
    {
        return $this->client->request('GET', '/api/v1/gift-cards/store/verify/{reference}', ['reference' => $reference]);
    }

    /** POST /api/v1/gift-cards/store/webhooks/payment · operationId: giftCardStore_webhook · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardStore_webhook(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/gift-cards/store/webhooks/payment', body: $body);
    }

    /** GET /api/v1/gift-cards/templates · operationId: giftCardPlatform_listTemplates · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardPlatform_listTemplates(): mixed
    {
        return $this->client->request('GET', '/api/v1/gift-cards/templates');
    }

    /** POST /api/v1/gift-cards/templates · operationId: giftCardPlatform_createTemplate · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardPlatform_createTemplate(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/gift-cards/templates', body: $body);
    }

    /** GET /api/v1/gift-cards/transactions · operationId: giftCardPublicApi_transactions · public endpoint (no bearer token required) */
    public function giftCardPublicApi_transactions(): mixed
    {
        return $this->client->request('GET', '/api/v1/gift-cards/transactions');
    }

    /** POST /api/v1/gift-cards/transfers/{id}/accept · operationId: giftCardPlatform_acceptTransfer · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardPlatform_acceptTransfer(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/gift-cards/transfers/{id}/accept', ['id' => $id], body: $body);
    }

    /** POST /api/v1/gift-cards/transfers/{id}/decline · operationId: giftCardPlatform_declineTransfer · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardPlatform_declineTransfer(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/gift-cards/transfers/{id}/decline', ['id' => $id], body: $body);
    }

    /** GET /api/v1/gift-cards/transfers/mine · operationId: giftCardPlatform_listMyTransfers · requires bearer JWT (tenant scoping server-side via RLS) */
    public function giftCardPlatform_listMyTransfers(): mixed
    {
        return $this->client->request('GET', '/api/v1/gift-cards/transfers/mine');
    }

    /** POST /api/v1/gift-cards/validate · operationId: giftCardPublicApi_validateCard · public endpoint (no bearer token required) */
    public function giftCardPublicApi_validateCard(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/gift-cards/validate', body: $body);
    }

    /** GET /api/v1/global-readiness/scores · operationId: globalReadiness_listScores · requires bearer JWT (tenant scoping server-side via RLS) */
    public function globalReadiness_listScores(): mixed
    {
        return $this->client->request('GET', '/api/v1/global-readiness/scores');
    }

    /** POST /api/v1/global-readiness/scores · operationId: globalReadiness_upsertScore · requires bearer JWT (tenant scoping server-side via RLS) */
    public function globalReadiness_upsertScore(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/global-readiness/scores', body: $body);
    }

    /** GET /api/v1/governance-charter/bodies · operationId: governanceCharter_listBodies · requires bearer JWT (tenant scoping server-side via RLS) */
    public function governanceCharter_listBodies(): mixed
    {
        return $this->client->request('GET', '/api/v1/governance-charter/bodies');
    }

    /** POST /api/v1/governance-charter/bodies · operationId: governanceCharter_createBody · requires bearer JWT (tenant scoping server-side via RLS) */
    public function governanceCharter_createBody(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/governance-charter/bodies', body: $body);
    }

    /** GET /api/v1/governance-charter/bodies/{bodyId}/members · operationId: governanceCharter_listMembers · requires bearer JWT (tenant scoping server-side via RLS) */
    public function governanceCharter_listMembers(string $bodyId): mixed
    {
        return $this->client->request('GET', '/api/v1/governance-charter/bodies/{bodyId}/members', ['bodyId' => $bodyId]);
    }

    /** POST /api/v1/governance-charter/members · operationId: governanceCharter_addMember · requires bearer JWT (tenant scoping server-side via RLS) */
    public function governanceCharter_addMember(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/governance-charter/members', body: $body);
    }

    /** GET /api/v1/governance-repository/checklists · operationId: governanceRepository_listChecklists · requires bearer JWT (tenant scoping server-side via RLS) */
    public function governanceRepository_listChecklists(): mixed
    {
        return $this->client->request('GET', '/api/v1/governance-repository/checklists');
    }

    /** POST /api/v1/governance-repository/checklists · operationId: governanceRepository_createChecklist · requires bearer JWT (tenant scoping server-side via RLS) */
    public function governanceRepository_createChecklist(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/governance-repository/checklists', body: $body);
    }

    /** GET /api/v1/governance-repository/metadata-schemas · operationId: governanceRepository_listSchemas · requires bearer JWT (tenant scoping server-side via RLS) */
    public function governanceRepository_listSchemas(): mixed
    {
        return $this->client->request('GET', '/api/v1/governance-repository/metadata-schemas');
    }

    /** POST /api/v1/governance-repository/metadata-schemas · operationId: governanceRepository_createSchema · requires bearer JWT (tenant scoping server-side via RLS) */
    public function governanceRepository_createSchema(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/governance-repository/metadata-schemas', body: $body);
    }

    /** GET /api/v1/governance-repository/policies · operationId: governanceRepository_listPolicies · requires bearer JWT (tenant scoping server-side via RLS) */
    public function governanceRepository_listPolicies(): mixed
    {
        return $this->client->request('GET', '/api/v1/governance-repository/policies');
    }

    /** POST /api/v1/governance-repository/policies · operationId: governanceRepository_createPolicy · requires bearer JWT (tenant scoping server-side via RLS) */
    public function governanceRepository_createPolicy(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/governance-repository/policies', body: $body);
    }

    /** GET /api/v1/governance-repository/risks · operationId: governanceRepository_listRisks · requires bearer JWT (tenant scoping server-side via RLS) */
    public function governanceRepository_listRisks(): mixed
    {
        return $this->client->request('GET', '/api/v1/governance-repository/risks');
    }

    /** POST /api/v1/governance-repository/risks · operationId: governanceRepository_createRisk · requires bearer JWT (tenant scoping server-side via RLS) */
    public function governanceRepository_createRisk(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/governance-repository/risks', body: $body);
    }

    /** GET /api/v1/governance-repository/sops · operationId: governanceRepository_listSops · requires bearer JWT (tenant scoping server-side via RLS) */
    public function governanceRepository_listSops(): mixed
    {
        return $this->client->request('GET', '/api/v1/governance-repository/sops');
    }

    /** POST /api/v1/governance-repository/sops · operationId: governanceRepository_createSop · requires bearer JWT (tenant scoping server-side via RLS) */
    public function governanceRepository_createSop(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/governance-repository/sops', body: $body);
    }

    /** GET /api/v1/governance-repository/technology-radar · operationId: governanceRepository_listRadar · requires bearer JWT (tenant scoping server-side via RLS) */
    public function governanceRepository_listRadar(): mixed
    {
        return $this->client->request('GET', '/api/v1/governance-repository/technology-radar');
    }

    /** POST /api/v1/governance-repository/technology-radar · operationId: governanceRepository_addRadar · requires bearer JWT (tenant scoping server-side via RLS) */
    public function governanceRepository_addRadar(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/governance-repository/technology-radar', body: $body);
    }

    /** GET /api/v1/government-services/agencies · operationId: governmentCatalogue_get_agencies · public endpoint (no bearer token required) */
    public function governmentCatalogue_get_agencies(): mixed
    {
        return $this->client->request('GET', '/api/v1/government-services/agencies');
    }

    /** GET /api/v1/government-services/categories · operationId: governmentCatalogue_get_categories · public endpoint (no bearer token required) */
    public function governmentCatalogue_get_categories(): mixed
    {
        return $this->client->request('GET', '/api/v1/government-services/categories');
    }

    /** POST /api/v1/government-services/notifications/{provider} · operationId: governmentCatalogue_post_notifications_provider · public endpoint (no bearer token required) */
    public function governmentCatalogue_post_notifications_provider(string $provider, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/government-services/notifications/{provider}', ['provider' => $provider], body: $body);
    }

    /** GET /api/v1/government-services/payments · operationId: governmentCatalogue_get_payments · requires bearer JWT (tenant scoping server-side via RLS) */
    public function governmentCatalogue_get_payments(): mixed
    {
        return $this->client->request('GET', '/api/v1/government-services/payments');
    }

    /** GET /api/v1/government-services/payments/{id} · operationId: governmentCatalogue_get_payments_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public function governmentCatalogue_get_payments_id(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/government-services/payments/{id}', ['id' => $id]);
    }

    /** GET /api/v1/government-services/payments/{id}/verifications · operationId: governmentCatalogue_get_payments_id_verifications · requires bearer JWT (tenant scoping server-side via RLS) */
    public function governmentCatalogue_get_payments_id_verifications(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/government-services/payments/{id}/verifications', ['id' => $id]);
    }

    /** POST /api/v1/government-services/payments/{id}/verify · operationId: governmentCatalogue_post_payments_id_verify · requires bearer JWT (tenant scoping server-side via RLS) */
    public function governmentCatalogue_post_payments_id_verify(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/government-services/payments/{id}/verify', ['id' => $id], body: $body);
    }

    /** POST /api/v1/government-services/payments/initiate · operationId: governmentCatalogue_post_payments_initiate · requires bearer JWT (tenant scoping server-side via RLS) */
    public function governmentCatalogue_post_payments_initiate(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/government-services/payments/initiate', body: $body);
    }

    /** GET /api/v1/government-services/provider/readiness · operationId: governmentProvider_get_readiness · requires bearer JWT (tenant scoping server-side via RLS) */
    public function governmentProvider_get_readiness(): mixed
    {
        return $this->client->request('GET', '/api/v1/government-services/provider/readiness');
    }

    /** POST /api/v1/government-services/provider/sync · operationId: governmentProvider_post_sync · requires bearer JWT (tenant scoping server-side via RLS) */
    public function governmentProvider_post_sync(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/government-services/provider/sync', body: $body);
    }

    /** GET /api/v1/government-services/services · operationId: governmentCatalogue_get_services · public endpoint (no bearer token required) */
    public function governmentCatalogue_get_services(): mixed
    {
        return $this->client->request('GET', '/api/v1/government-services/services');
    }

    /** GET /api/v1/government-services/services/{id} · operationId: governmentCatalogue_get_services_id · public endpoint (no bearer token required) */
    public function governmentCatalogue_get_services_id(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/government-services/services/{id}', ['id' => $id]);
    }

    /** POST /api/v1/government/procurement · operationId: governmentEdition_createProcurement · requires bearer JWT (tenant scoping server-side via RLS) */
    public function governmentEdition_createProcurement(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/government/procurement', body: $body);
    }

    /** POST /api/v1/government/public-tenders · operationId: governmentEdition_createPublicTender · requires bearer JWT (tenant scoping server-side via RLS) */
    public function governmentEdition_createPublicTender(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/government/public-tenders', body: $body);
    }

    /** GET /api/v1/i18n/translation-jobs · operationId: i18nPlatform_listJobs · requires bearer JWT (tenant scoping server-side via RLS) */
    public function i18nPlatform_listJobs(): mixed
    {
        return $this->client->request('GET', '/api/v1/i18n/translation-jobs');
    }

    /** POST /api/v1/i18n/translation-jobs · operationId: i18nPlatform_createJob · requires bearer JWT (tenant scoping server-side via RLS) */
    public function i18nPlatform_createJob(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/i18n/translation-jobs', body: $body);
    }

    /** GET /api/v1/i18n/translation-memories · operationId: i18nPlatform_listMemories · requires bearer JWT (tenant scoping server-side via RLS) */
    public function i18nPlatform_listMemories(): mixed
    {
        return $this->client->request('GET', '/api/v1/i18n/translation-memories');
    }

    /** POST /api/v1/i18n/translation-memories · operationId: i18nPlatform_storeMemory · requires bearer JWT (tenant scoping server-side via RLS) */
    public function i18nPlatform_storeMemory(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/i18n/translation-memories', body: $body);
    }

    /** GET /api/v1/identity-verification/attempts · operationId: identityVerification_listAttempts · requires bearer JWT (tenant scoping server-side via RLS) */
    public function identityVerification_listAttempts(): mixed
    {
        return $this->client->request('GET', '/api/v1/identity-verification/attempts');
    }

    /** POST /api/v1/identity-verification/attempts · operationId: identityVerification_createAttempt · requires bearer JWT (tenant scoping server-side via RLS) */
    public function identityVerification_createAttempt(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/identity-verification/attempts', body: $body);
    }

    /** POST /api/v1/identity-verification/documents · operationId: identityVerification_attachDocument · requires bearer JWT (tenant scoping server-side via RLS) */
    public function identityVerification_attachDocument(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/identity-verification/documents', body: $body);
    }

    /** GET /api/v1/identity-verification/providers · operationId: identityVerification_listProviders · requires bearer JWT (tenant scoping server-side via RLS) */
    public function identityVerification_listProviders(): mixed
    {
        return $this->client->request('GET', '/api/v1/identity-verification/providers');
    }

    /** POST /api/v1/identity-verification/providers · operationId: identityVerification_registerProvider · requires bearer JWT (tenant scoping server-side via RLS) */
    public function identityVerification_registerProvider(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/identity-verification/providers', body: $body);
    }

    /** POST /api/v1/innovation-lab/betas · operationId: innovationLab_createBeta · requires bearer JWT (tenant scoping server-side via RLS) */
    public function innovationLab_createBeta(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/innovation-lab/betas', body: $body);
    }

    /** POST /api/v1/innovation-lab/betas/{id}/join · operationId: innovationLab_joinBeta · requires bearer JWT (tenant scoping server-side via RLS) */
    public function innovationLab_joinBeta(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/innovation-lab/betas/{id}/join', ['id' => $id], body: $body);
    }

    /** GET /api/v1/innovation-lab/projects · operationId: innovationLab_listProjects · requires bearer JWT (tenant scoping server-side via RLS) */
    public function innovationLab_listProjects(): mixed
    {
        return $this->client->request('GET', '/api/v1/innovation-lab/projects');
    }

    /** POST /api/v1/innovation-lab/projects · operationId: innovationLab_createProject · requires bearer JWT (tenant scoping server-side via RLS) */
    public function innovationLab_createProject(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/innovation-lab/projects', body: $body);
    }

    /** POST /api/v1/innovation-lab/projects/{id}/stage · operationId: innovationLab_advanceStage · requires bearer JWT (tenant scoping server-side via RLS) */
    public function innovationLab_advanceStage(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/innovation-lab/projects/{id}/stage', ['id' => $id], body: $body);
    }

    /** POST /api/v1/installments/{productId}/plans · operationId: installment_createPlan · requires bearer JWT (tenant scoping server-side via RLS) */
    public function installment_createPlan(string $productId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/installments/{productId}/plans', ['productId' => $productId], body: $body);
    }

    /** GET /api/v1/installments/my/plans · operationId: installment_listPlans · requires bearer JWT (tenant scoping server-side via RLS) */
    public function installment_listPlans(): mixed
    {
        return $this->client->request('GET', '/api/v1/installments/my/plans');
    }

    /** POST /api/v1/installments/plans/{planId}/payoff · operationId: installment_payoff · requires bearer JWT (tenant scoping server-side via RLS) */
    public function installment_payoff(string $planId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/installments/plans/{planId}/payoff', ['planId' => $planId], body: $body);
    }

    /** POST /api/v1/installments/schedules/{scheduleId}/pay · operationId: installment_pay · requires bearer JWT (tenant scoping server-side via RLS) */
    public function installment_pay(string $scheduleId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/installments/schedules/{scheduleId}/pay', ['scheduleId' => $scheduleId], body: $body);
    }

    /** POST /api/v1/integration-gateway/adrs · operationId: integrationGateway_createAdr · requires bearer JWT (tenant scoping server-side via RLS) */
    public function integrationGateway_createAdr(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/integration-gateway/adrs', body: $body);
    }

    /** POST /api/v1/integration-gateway/gateways · operationId: integrationGateway_createGateway · requires bearer JWT (tenant scoping server-side via RLS) */
    public function integrationGateway_createGateway(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/integration-gateway/gateways', body: $body);
    }

    /** GET /api/v1/integration-marketplace/connectors · operationId: integrationMarketplace_listConnectors · requires bearer JWT (tenant scoping server-side via RLS) */
    public function integrationMarketplace_listConnectors(): mixed
    {
        return $this->client->request('GET', '/api/v1/integration-marketplace/connectors');
    }

    /** POST /api/v1/integration-marketplace/connectors · operationId: integrationMarketplace_registerConnector · requires bearer JWT (tenant scoping server-side via RLS) */
    public function integrationMarketplace_registerConnector(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/integration-marketplace/connectors', body: $body);
    }

    /** GET /api/v1/integration-marketplace/installations · operationId: integrationMarketplace_listInstallations · requires bearer JWT (tenant scoping server-side via RLS) */
    public function integrationMarketplace_listInstallations(): mixed
    {
        return $this->client->request('GET', '/api/v1/integration-marketplace/installations');
    }

    /** POST /api/v1/integration-marketplace/installations · operationId: integrationMarketplace_installConnector · requires bearer JWT (tenant scoping server-side via RLS) */
    public function integrationMarketplace_installConnector(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/integration-marketplace/installations', body: $body);
    }

    /** POST /api/v1/integrations/telegram/account/link · operationId: telegram_completeAccountLink · requires bearer JWT (tenant scoping server-side via RLS) */
    public function telegram_completeAccountLink(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/integrations/telegram/account/link', body: $body);
    }

    /** GET /api/v1/integrations/telegram/admin/analytics · operationId: telegram_analytics · requires bearer JWT (tenant scoping server-side via RLS) */
    public function telegram_analytics(): mixed
    {
        return $this->client->request('GET', '/api/v1/integrations/telegram/admin/analytics');
    }

    /** GET /api/v1/integrations/telegram/admin/config · operationId: telegram_getConfig · requires bearer JWT (tenant scoping server-side via RLS) */
    public function telegram_getConfig(): mixed
    {
        return $this->client->request('GET', '/api/v1/integrations/telegram/admin/config');
    }

    /** POST /api/v1/integrations/telegram/admin/config · operationId: telegram_updateConfig · requires bearer JWT (tenant scoping server-side via RLS) */
    public function telegram_updateConfig(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/integrations/telegram/admin/config', body: $body);
    }

    /** POST /api/v1/integrations/telegram/admin/disconnect · operationId: telegram_disconnect · requires bearer JWT (tenant scoping server-side via RLS) */
    public function telegram_disconnect(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/integrations/telegram/admin/disconnect', body: $body);
    }

    /** GET /api/v1/integrations/telegram/admin/health · operationId: telegram_health · requires bearer JWT (tenant scoping server-side via RLS) */
    public function telegram_health(): mixed
    {
        return $this->client->request('GET', '/api/v1/integrations/telegram/admin/health');
    }

    /** POST /api/v1/integrations/telegram/admin/set-webhook · operationId: telegram_setWebhook · requires bearer JWT (tenant scoping server-side via RLS) */
    public function telegram_setWebhook(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/integrations/telegram/admin/set-webhook', body: $body);
    }

    /** POST /api/v1/integrations/telegram/admin/test-connection · operationId: telegram_testConnection · requires bearer JWT (tenant scoping server-side via RLS) */
    public function telegram_testConnection(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/integrations/telegram/admin/test-connection', body: $body);
    }

    /** GET /api/v1/integrations/telegram/admin/usage · operationId: telegram_usage · requires bearer JWT (tenant scoping server-side via RLS) */
    public function telegram_usage(): mixed
    {
        return $this->client->request('GET', '/api/v1/integrations/telegram/admin/usage');
    }

    /** POST /api/v1/integrations/telegram/checkout/resume · operationId: telegram_resumeCheckout · requires bearer JWT (tenant scoping server-side via RLS) */
    public function telegram_resumeCheckout(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/integrations/telegram/checkout/resume', body: $body);
    }

    /** POST /api/v1/integrations/telegram/mini-app/session · operationId: telegram_miniAppSession · requires bearer JWT (tenant scoping server-side via RLS) */
    public function telegram_miniAppSession(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/integrations/telegram/mini-app/session', body: $body);
    }

    /** GET /api/v1/integrations/telegram/vendor/config · operationId: telegram_vendorTelegramConfig · requires bearer JWT (tenant scoping server-side via RLS) */
    public function telegram_vendorTelegramConfig(): mixed
    {
        return $this->client->request('GET', '/api/v1/integrations/telegram/vendor/config');
    }

    /** POST /api/v1/integrations/telegram/webhook · operationId: telegram_webhookEvent · requires bearer JWT (tenant scoping server-side via RLS) */
    public function telegram_webhookEvent(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/integrations/telegram/webhook', body: $body);
    }

    /** GET /api/v1/integrations/windels/admin/health · operationId: windels_health · requires bearer JWT (tenant scoping server-side via RLS) */
    public function windels_health(): mixed
    {
        return $this->client->request('GET', '/api/v1/integrations/windels/admin/health');
    }

    /** GET /api/v1/integrations/windels/admin/profile · operationId: windels_profile · requires bearer JWT (tenant scoping server-side via RLS) */
    public function windels_profile(): mixed
    {
        return $this->client->request('GET', '/api/v1/integrations/windels/admin/profile');
    }

    /** POST /api/v1/integrations/windels/admin/register · operationId: windels_registerService · requires bearer JWT (tenant scoping server-side via RLS) */
    public function windels_registerService(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/integrations/windels/admin/register', body: $body);
    }

    /** POST /api/v1/integrations/windels/admin/replay · operationId: windels_replayEvents · requires bearer JWT (tenant scoping server-side via RLS) */
    public function windels_replayEvents(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/integrations/windels/admin/replay', body: $body);
    }

    /** POST /api/v1/integrations/windels/admin/webhook · operationId: windels_configureWebhook · requires bearer JWT (tenant scoping server-side via RLS) */
    public function windels_configureWebhook(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/integrations/windels/admin/webhook', body: $body);
    }

    /** POST /api/v1/integrations/windels/auth/token · operationId: windels_serviceToken · public endpoint (no bearer token required) */
    public function windels_serviceToken(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/integrations/windels/auth/token', body: $body);
    }

    /** GET /api/v1/integrations/windels/cart · operationId: windels_cart · public endpoint (no bearer token required) */
    public function windels_cart(): mixed
    {
        return $this->client->request('GET', '/api/v1/integrations/windels/cart');
    }

    /** DELETE /api/v1/integrations/windels/cart · operationId: windels_cartClear · public endpoint (no bearer token required) */
    public function windels_cartClear(): mixed
    {
        return $this->client->request('DELETE', '/api/v1/integrations/windels/cart');
    }

    /** POST /api/v1/integrations/windels/cart/items · operationId: windels_cartAdd · public endpoint (no bearer token required) */
    public function windels_cartAdd(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/integrations/windels/cart/items', body: $body);
    }

    /** PATCH /api/v1/integrations/windels/cart/items/{productId} · operationId: windels_cartUpdate · public endpoint (no bearer token required) */
    public function windels_cartUpdate(string $productId, array $body): mixed
    {
        return $this->client->request('PATCH', '/api/v1/integrations/windels/cart/items/{productId}', ['productId' => $productId], body: $body);
    }

    /** DELETE /api/v1/integrations/windels/cart/items/{productId} · operationId: windels_cartRemove · public endpoint (no bearer token required) */
    public function windels_cartRemove(string $productId): mixed
    {
        return $this->client->request('DELETE', '/api/v1/integrations/windels/cart/items/{productId}', ['productId' => $productId]);
    }

    /** GET /api/v1/integrations/windels/catalog/products/{id} · operationId: windels_productDetail · public endpoint (no bearer token required) */
    public function windels_productDetail(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/integrations/windels/catalog/products/{id}', ['id' => $id]);
    }

    /** GET /api/v1/integrations/windels/catalog/products/{id}/inventory · operationId: windels_inventory · public endpoint (no bearer token required) */
    public function windels_inventory(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/integrations/windels/catalog/products/{id}/inventory', ['id' => $id]);
    }

    /** GET /api/v1/integrations/windels/catalog/search · operationId: windels_search · public endpoint (no bearer token required) */
    public function windels_search(): mixed
    {
        return $this->client->request('GET', '/api/v1/integrations/windels/catalog/search');
    }

    /** POST /api/v1/integrations/windels/checkout · operationId: windels_checkoutCreate · public endpoint (no bearer token required) */
    public function windels_checkoutCreate(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/integrations/windels/checkout', body: $body);
    }

    /** GET /api/v1/integrations/windels/checkout/{orderId} · operationId: windels_checkoutGet · public endpoint (no bearer token required) */
    public function windels_checkoutGet(string $orderId): mixed
    {
        return $this->client->request('GET', '/api/v1/integrations/windels/checkout/{orderId}', ['orderId' => $orderId]);
    }

    /** POST /api/v1/integrations/windels/checkout/{orderId}/refresh · operationId: windels_checkoutRefresh · public endpoint (no bearer token required) */
    public function windels_checkoutRefresh(string $orderId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/integrations/windels/checkout/{orderId}/refresh', ['orderId' => $orderId], body: $body);
    }

    /** GET /api/v1/integrations/windels/customer/context · operationId: windels_customerContext · public endpoint (no bearer token required) */
    public function windels_customerContext(): mixed
    {
        return $this->client->request('GET', '/api/v1/integrations/windels/customer/context');
    }

    /** POST /api/v1/integrations/windels/gift-cards/apply · operationId: windels_giftApply · public endpoint (no bearer token required) */
    public function windels_giftApply(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/integrations/windels/gift-cards/apply', body: $body);
    }

    /** GET /api/v1/integrations/windels/gift-cards/transactions · operationId: windels_giftTransactions · public endpoint (no bearer token required) */
    public function windels_giftTransactions(): mixed
    {
        return $this->client->request('GET', '/api/v1/integrations/windels/gift-cards/transactions');
    }

    /** GET /api/v1/integrations/windels/gift-cards/validate · operationId: windels_giftValidate · public endpoint (no bearer token required) */
    public function windels_giftValidate(): mixed
    {
        return $this->client->request('GET', '/api/v1/integrations/windels/gift-cards/validate');
    }

    /** GET /api/v1/integrations/windels/orders · operationId: windels_orders · public endpoint (no bearer token required) */
    public function windels_orders(): mixed
    {
        return $this->client->request('GET', '/api/v1/integrations/windels/orders');
    }

    /** GET /api/v1/integrations/windels/orders/{orderId} · operationId: windels_orderDetail · public endpoint (no bearer token required) */
    public function windels_orderDetail(string $orderId): mixed
    {
        return $this->client->request('GET', '/api/v1/integrations/windels/orders/{orderId}', ['orderId' => $orderId]);
    }

    /** POST /api/v1/integrations/windels/orders/{orderId}/cancel · operationId: windels_orderCancel · public endpoint (no bearer token required) */
    public function windels_orderCancel(string $orderId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/integrations/windels/orders/{orderId}/cancel', ['orderId' => $orderId], body: $body);
    }

    /** GET /api/v1/integrations/windels/orders/{orderId}/items · operationId: windels_orderItems · public endpoint (no bearer token required) */
    public function windels_orderItems(string $orderId): mixed
    {
        return $this->client->request('GET', '/api/v1/integrations/windels/orders/{orderId}/items', ['orderId' => $orderId]);
    }

    /** GET /api/v1/integrations/windels/orders/{orderId}/status · operationId: windels_orderStatus · public endpoint (no bearer token required) */
    public function windels_orderStatus(string $orderId): mixed
    {
        return $this->client->request('GET', '/api/v1/integrations/windels/orders/{orderId}/status', ['orderId' => $orderId]);
    }

    /** GET /api/v1/integrations/windels/orders/{orderId}/tracking · operationId: windels_tracking · public endpoint (no bearer token required) */
    public function windels_tracking(string $orderId): mixed
    {
        return $this->client->request('GET', '/api/v1/integrations/windels/orders/{orderId}/tracking', ['orderId' => $orderId]);
    }

    /** POST /api/v1/integrations/windels/payment/initiate · operationId: windels_paymentInitiate · public endpoint (no bearer token required) */
    public function windels_paymentInitiate(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/integrations/windels/payment/initiate', body: $body);
    }

    /** GET /api/v1/integrations/windels/payment/methods · operationId: windels_paymentMethods · public endpoint (no bearer token required) */
    public function windels_paymentMethods(): mixed
    {
        return $this->client->request('GET', '/api/v1/integrations/windels/payment/methods');
    }

    /** GET /api/v1/integrations/windels/payment/status · operationId: windels_paymentStatus · public endpoint (no bearer token required) */
    public function windels_paymentStatus(): mixed
    {
        return $this->client->request('GET', '/api/v1/integrations/windels/payment/status');
    }

    /** POST /api/v1/integrations/windels/refunds · operationId: windels_refundRequest · public endpoint (no bearer token required) */
    public function windels_refundRequest(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/integrations/windels/refunds', body: $body);
    }

    /** GET /api/v1/integrations/windels/refunds/{orderId} · operationId: windels_refundStatus · public endpoint (no bearer token required) */
    public function windels_refundStatus(string $orderId): mixed
    {
        return $this->client->request('GET', '/api/v1/integrations/windels/refunds/{orderId}', ['orderId' => $orderId]);
    }

    /** GET /api/v1/intelligence/adr · operationId: intelligence_listAdrs · requires bearer JWT (tenant scoping server-side via RLS) */
    public function intelligence_listAdrs(): mixed
    {
        return $this->client->request('GET', '/api/v1/intelligence/adr');
    }

    /** POST /api/v1/intelligence/adr · operationId: intelligence_createAdr · requires bearer JWT (tenant scoping server-side via RLS) */
    public function intelligence_createAdr(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/intelligence/adr', body: $body);
    }

    /** GET /api/v1/intelligence/calendar/events · operationId: intelligence_listEvents · requires bearer JWT (tenant scoping server-side via RLS) */
    public function intelligence_listEvents(): mixed
    {
        return $this->client->request('GET', '/api/v1/intelligence/calendar/events');
    }

    /** POST /api/v1/intelligence/calendar/events · operationId: intelligence_createEvent · requires bearer JWT (tenant scoping server-side via RLS) */
    public function intelligence_createEvent(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/intelligence/calendar/events', body: $body);
    }

    /** GET /api/v1/intelligence/forms · operationId: intelligence_listForms · requires bearer JWT (tenant scoping server-side via RLS) */
    public function intelligence_listForms(): mixed
    {
        return $this->client->request('GET', '/api/v1/intelligence/forms');
    }

    /** POST /api/v1/intelligence/forms · operationId: intelligence_createForm · requires bearer JWT (tenant scoping server-side via RLS) */
    public function intelligence_createForm(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/intelligence/forms', body: $body);
    }

    /** POST /api/v1/intelligence/forms/{formId}/submit · operationId: intelligence_submitForm · requires bearer JWT (tenant scoping server-side via RLS) */
    public function intelligence_submitForm(string $formId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/intelligence/forms/{formId}/submit', ['formId' => $formId], body: $body);
    }

    /** GET /api/v1/intelligence/secrets · operationId: intelligence_listSecrets · requires bearer JWT (tenant scoping server-side via RLS) */
    public function intelligence_listSecrets(): mixed
    {
        return $this->client->request('GET', '/api/v1/intelligence/secrets');
    }

    /** POST /api/v1/intelligence/secrets · operationId: intelligence_storeSecret · requires bearer JWT (tenant scoping server-side via RLS) */
    public function intelligence_storeSecret(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/intelligence/secrets', body: $body);
    }

    /** GET /api/v1/invoices · operationId: invoice_listInvoices · requires bearer JWT (tenant scoping server-side via RLS) */
    public function invoice_listInvoices(): mixed
    {
        return $this->client->request('GET', '/api/v1/invoices');
    }

    /** POST /api/v1/invoices · operationId: invoice_createInvoice · requires bearer JWT (tenant scoping server-side via RLS) */
    public function invoice_createInvoice(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/invoices', body: $body);
    }

    /** GET /api/v1/invoices/{id} · operationId: invoice_getInvoice · requires bearer JWT (tenant scoping server-side via RLS) */
    public function invoice_getInvoice(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/invoices/{id}', ['id' => $id]);
    }

    /** PUT /api/v1/invoices/{id} · operationId: invoice_updateInvoice · requires bearer JWT (tenant scoping server-side via RLS) */
    public function invoice_updateInvoice(string $id, array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/invoices/{id}', ['id' => $id], body: $body);
    }

    /** POST /api/v1/invoices/{id}/cancel · operationId: invoice_cancelInvoice · requires bearer JWT (tenant scoping server-side via RLS) */
    public function invoice_cancelInvoice(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/invoices/{id}/cancel', ['id' => $id], body: $body);
    }

    /** POST /api/v1/invoices/{id}/issue · operationId: invoice_issueInvoice · requires bearer JWT (tenant scoping server-side via RLS) */
    public function invoice_issueInvoice(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/invoices/{id}/issue', ['id' => $id], body: $body);
    }

    /** GET /api/v1/invoices/{id}/pdf · operationId: invoice_downloadInvoicePdf · requires bearer JWT (tenant scoping server-side via RLS) */
    public function invoice_downloadInvoicePdf(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/invoices/{id}/pdf', ['id' => $id]);
    }

    /** GET /api/v1/invoices/{id}/receipt · operationId: invoice_getInvoiceReceipt · requires bearer JWT (tenant scoping server-side via RLS) */
    public function invoice_getInvoiceReceipt(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/invoices/{id}/receipt', ['id' => $id]);
    }

    /** POST /api/v1/invoices/{id}/refund · operationId: invoice_refundInvoice · requires bearer JWT (tenant scoping server-side via RLS) */
    public function invoice_refundInvoice(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/invoices/{id}/refund', ['id' => $id], body: $body);
    }

    /** POST /api/v1/invoices/{id}/send · operationId: invoice_sendInvoice · requires bearer JWT (tenant scoping server-side via RLS) */
    public function invoice_sendInvoice(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/invoices/{id}/send', ['id' => $id], body: $body);
    }

    /** POST /api/v1/knowledge-graph/edges · operationId: knowledgeGraph_createEdge · requires bearer JWT (tenant scoping server-side via RLS) */
    public function knowledgeGraph_createEdge(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/knowledge-graph/edges', body: $body);
    }

    /** GET /api/v1/knowledge-graph/nodes · operationId: knowledgeGraph_listNodes · requires bearer JWT (tenant scoping server-side via RLS) */
    public function knowledgeGraph_listNodes(): mixed
    {
        return $this->client->request('GET', '/api/v1/knowledge-graph/nodes');
    }

    /** POST /api/v1/knowledge-graph/nodes · operationId: knowledgeGraph_createNode · requires bearer JWT (tenant scoping server-side via RLS) */
    public function knowledgeGraph_createNode(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/knowledge-graph/nodes', body: $body);
    }

    /** GET /api/v1/knowledge-graph/search · operationId: knowledgeGraph_search · requires bearer JWT (tenant scoping server-side via RLS) */
    public function knowledgeGraph_search(): mixed
    {
        return $this->client->request('GET', '/api/v1/knowledge-graph/search');
    }

    /** GET /api/v1/learning-kb/assessments · operationId: knowledgeLearning_listAssessments · requires bearer JWT (tenant scoping server-side via RLS) */
    public function knowledgeLearning_listAssessments(): mixed
    {
        return $this->client->request('GET', '/api/v1/learning-kb/assessments');
    }

    /** POST /api/v1/learning-kb/assessments · operationId: knowledgeLearning_createAssessment · requires bearer JWT (tenant scoping server-side via RLS) */
    public function knowledgeLearning_createAssessment(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/learning-kb/assessments', body: $body);
    }

    /** POST /api/v1/learning-kb/assessments/{id}/attempt · operationId: knowledgeLearning_recordAttempt · requires bearer JWT (tenant scoping server-side via RLS) */
    public function knowledgeLearning_recordAttempt(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/learning-kb/assessments/{id}/attempt', ['id' => $id], body: $body);
    }

    /** GET /api/v1/learning-kb/tutorials · operationId: knowledgeLearning_listTutorials · requires bearer JWT (tenant scoping server-side via RLS) */
    public function knowledgeLearning_listTutorials(): mixed
    {
        return $this->client->request('GET', '/api/v1/learning-kb/tutorials');
    }

    /** POST /api/v1/learning-kb/tutorials · operationId: knowledgeLearning_createTutorial · requires bearer JWT (tenant scoping server-side via RLS) */
    public function knowledgeLearning_createTutorial(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/learning-kb/tutorials', body: $body);
    }

    /** POST /api/v1/learning/assessments · operationId: learningPlatform_createAssessment · requires bearer JWT (tenant scoping server-side via RLS) */
    public function learningPlatform_createAssessment(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/learning/assessments', body: $body);
    }

    /** POST /api/v1/learning/paths · operationId: learningPlatform_createPath · requires bearer JWT (tenant scoping server-side via RLS) */
    public function learningPlatform_createPath(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/learning/paths', body: $body);
    }

    /** POST /api/v1/legal/accept/{documentId} · operationId: legal_acceptDocument · requires bearer JWT (tenant scoping server-side via RLS) */
    public function legal_acceptDocument(string $documentId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/legal/accept/{documentId}', ['documentId' => $documentId], body: $body);
    }

    /** GET /api/v1/legal/acceptance · operationId: legal_getAcceptanceStatus · requires bearer JWT (tenant scoping server-side via RLS) */
    public function legal_getAcceptanceStatus(): mixed
    {
        return $this->client->request('GET', '/api/v1/legal/acceptance');
    }

    /** GET /api/v1/legal/admin/data-requests · operationId: legal_listAllDataRequests · requires bearer JWT (tenant scoping server-side via RLS) */
    public function legal_listAllDataRequests(): mixed
    {
        return $this->client->request('GET', '/api/v1/legal/admin/data-requests');
    }

    /** PUT /api/v1/legal/admin/data-requests/{id}/fulfill · operationId: legal_fulfillDataRequest · requires bearer JWT (tenant scoping server-side via RLS) */
    public function legal_fulfillDataRequest(string $id, array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/legal/admin/data-requests/{id}/fulfill', ['id' => $id], body: $body);
    }

    /** GET /api/v1/legal/admin/documents · operationId: legal_listAllDocuments · requires bearer JWT (tenant scoping server-side via RLS) */
    public function legal_listAllDocuments(): mixed
    {
        return $this->client->request('GET', '/api/v1/legal/admin/documents');
    }

    /** POST /api/v1/legal/admin/documents · operationId: legal_publishDocument · requires bearer JWT (tenant scoping server-side via RLS) */
    public function legal_publishDocument(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/legal/admin/documents', body: $body);
    }

    /** GET /api/v1/legal/data-requests · operationId: legal_listMyDataRequests · requires bearer JWT (tenant scoping server-side via RLS) */
    public function legal_listMyDataRequests(): mixed
    {
        return $this->client->request('GET', '/api/v1/legal/data-requests');
    }

    /** POST /api/v1/legal/data-requests · operationId: legal_createDataRequest · requires bearer JWT (tenant scoping server-side via RLS) */
    public function legal_createDataRequest(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/legal/data-requests', body: $body);
    }

    /** GET /api/v1/legal/documents · operationId: legal_listPublicDocuments · requires bearer JWT (tenant scoping server-side via RLS) */
    public function legal_listPublicDocuments(): mixed
    {
        return $this->client->request('GET', '/api/v1/legal/documents');
    }

    /** GET /api/v1/legal/documents/{type} · operationId: legal_getActiveDocument · requires bearer JWT (tenant scoping server-side via RLS) */
    public function legal_getActiveDocument(string $type): mixed
    {
        return $this->client->request('GET', '/api/v1/legal/documents/{type}', ['type' => $type]);
    }

    /** GET /api/v1/legal/export-my-data · operationId: legal_exportMyData · requires bearer JWT (tenant scoping server-side via RLS) */
    public function legal_exportMyData(): mixed
    {
        return $this->client->request('GET', '/api/v1/legal/export-my-data');
    }

    /** POST /api/v1/licensing/activations · operationId: licensing_post_activations · signed installation request only (installation signing not included in the generic client) */
    public function licensing_post_activations(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/licensing/activations', body: $body);
    }

    /** POST /api/v1/licensing/activations/{activationId}/deactivate · operationId: licensing_post_activations_activationId_deactivate · owner JWT or signed installation request (installation signing not included in the generic client) */
    public function licensing_post_activations_activationId_deactivate(string $activationId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/licensing/activations/{activationId}/deactivate', ['activationId' => $activationId], body: $body);
    }

    /** GET /api/v1/licensing/admin/branding · operationId: licensing_get_admin_branding · requires bearer JWT (tenant scoping server-side via RLS) */
    public function licensing_get_admin_branding(array $query = []): mixed
    {
        return $this->client->request('GET', '/api/v1/licensing/admin/branding', query: $query);
    }

    /** POST /api/v1/licensing/admin/branding/{id} · operationId: licensing_post_admin_branding_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public function licensing_post_admin_branding_id(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/licensing/admin/branding/{id}', ['id' => $id], body: $body);
    }

    /** GET /api/v1/licensing/admin/licenses · operationId: licensing_get_admin_licenses · requires bearer JWT (tenant scoping server-side via RLS) */
    public function licensing_get_admin_licenses(array $query = []): mixed
    {
        return $this->client->request('GET', '/api/v1/licensing/admin/licenses', query: $query);
    }

    /** POST /api/v1/licensing/admin/licenses/{id}/actions · operationId: licensing_post_admin_licenses_id_actions · requires bearer JWT (tenant scoping server-side via RLS) */
    public function licensing_post_admin_licenses_id_actions(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/licensing/admin/licenses/{id}/actions', ['id' => $id], body: $body);
    }

    /** GET /api/v1/licensing/admin/licenses/{id}/activations · operationId: licensing_get_admin_licenses_id_activations · requires bearer JWT (tenant scoping server-side via RLS) */
    public function licensing_get_admin_licenses_id_activations(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/licensing/admin/licenses/{id}/activations', ['id' => $id]);
    }

    /** POST /api/v1/licensing/admin/licenses/{id}/activations/{activationId}/reset · operationId: licensing_post_admin_licenses_id_activations_activationId_reset · requires bearer JWT (tenant scoping server-side via RLS) */
    public function licensing_post_admin_licenses_id_activations_activationId_reset(string $id, string $activationId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/licensing/admin/licenses/{id}/activations/{activationId}/reset', ['id' => $id, 'activationId' => $activationId], body: $body);
    }

    /** POST /api/v1/licensing/admin/licenses/{id}/activity-review · operationId: licensing_post_admin_licenses_id_activity_review · requires bearer JWT (tenant scoping server-side via RLS) */
    public function licensing_post_admin_licenses_id_activity_review(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/licensing/admin/licenses/{id}/activity-review', ['id' => $id], body: $body);
    }

    /** POST /api/v1/licensing/admin/licenses/{id}/compliance · operationId: licensing_post_admin_licenses_id_compliance · requires bearer JWT (tenant scoping server-side via RLS) */
    public function licensing_post_admin_licenses_id_compliance(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/licensing/admin/licenses/{id}/compliance', ['id' => $id], body: $body);
    }

    /** GET /api/v1/licensing/admin/licenses/{id}/events · operationId: licensing_get_admin_licenses_id_events · requires bearer JWT (tenant scoping server-side via RLS) */
    public function licensing_get_admin_licenses_id_events(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/licensing/admin/licenses/{id}/events', ['id' => $id]);
    }

    /** POST /api/v1/licensing/admin/licenses/{id}/extensions · operationId: licensing_post_admin_licenses_id_extensions · requires bearer JWT (tenant scoping server-side via RLS) */
    public function licensing_post_admin_licenses_id_extensions(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/licensing/admin/licenses/{id}/extensions', ['id' => $id], body: $body);
    }

    /** GET /api/v1/licensing/admin/licenses/{id}/payments · operationId: licensing_get_admin_licenses_id_payments · requires bearer JWT (tenant scoping server-side via RLS) */
    public function licensing_get_admin_licenses_id_payments(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/licensing/admin/licenses/{id}/payments', ['id' => $id]);
    }

    /** POST /api/v1/licensing/admin/licenses/{id}/payments · operationId: licensing_post_admin_licenses_id_payments · requires bearer JWT (tenant scoping server-side via RLS) */
    public function licensing_post_admin_licenses_id_payments(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/licensing/admin/licenses/{id}/payments', ['id' => $id], body: $body);
    }

    /** GET /api/v1/licensing/admin/reports · operationId: licensing_get_admin_reports · requires bearer JWT (tenant scoping server-side via RLS) */
    public function licensing_get_admin_reports(array $query = []): mixed
    {
        return $this->client->request('GET', '/api/v1/licensing/admin/reports', query: $query);
    }

    /** GET /api/v1/licensing/admin/support-ratings · operationId: licensing_get_admin_support_ratings · requires bearer JWT (tenant scoping server-side via RLS) */
    public function licensing_get_admin_support_ratings(array $query = []): mixed
    {
        return $this->client->request('GET', '/api/v1/licensing/admin/support-ratings', query: $query);
    }

    /** POST /api/v1/licensing/admin/support-ratings/{ticketId} · operationId: licensing_post_admin_support_ratings_ticketId · requires bearer JWT (tenant scoping server-side via RLS) */
    public function licensing_post_admin_support_ratings_ticketId(string $ticketId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/licensing/admin/support-ratings/{ticketId}', ['ticketId' => $ticketId], body: $body);
    }

    /** POST /api/v1/licensing/downloads · operationId: licensing_post_downloads · owner JWT or signed installation request (installation signing not included in the generic client) */
    public function licensing_post_downloads(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/licensing/downloads', body: $body);
    }

    /** POST /api/v1/licensing/downloads/consume · operationId: licensing_post_downloads_consume · owner JWT or signed installation request (installation signing not included in the generic client) */
    public function licensing_post_downloads_consume(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/licensing/downloads/consume', body: $body);
    }

    /** POST /api/v1/licensing/installations/check · operationId: licensing_post_installations_check · signed installation request only (installation signing not included in the generic client) */
    public function licensing_post_installations_check(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/licensing/installations/check', body: $body);
    }

    /** GET /api/v1/licensing/me/agreements · operationId: licensing_get_me_agreements · requires bearer JWT (tenant scoping server-side via RLS) */
    public function licensing_get_me_agreements(array $query = []): mixed
    {
        return $this->client->request('GET', '/api/v1/licensing/me/agreements', query: $query);
    }

    /** POST /api/v1/licensing/me/agreements · operationId: licensing_post_me_agreements · requires bearer JWT (tenant scoping server-side via RLS) */
    public function licensing_post_me_agreements(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/licensing/me/agreements', body: $body);
    }

    /** GET /api/v1/licensing/me/licenses · operationId: licensing_get_me_licenses · requires bearer JWT (tenant scoping server-side via RLS) */
    public function licensing_get_me_licenses(array $query = []): mixed
    {
        return $this->client->request('GET', '/api/v1/licensing/me/licenses', query: $query);
    }

    /** GET /api/v1/licensing/me/licenses/{id}/activations · operationId: licensing_get_me_licenses_id_activations · requires bearer JWT (tenant scoping server-side via RLS) */
    public function licensing_get_me_licenses_id_activations(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/licensing/me/licenses/{id}/activations', ['id' => $id]);
    }

    /** POST /api/v1/licensing/me/licenses/{id}/activity-review · operationId: licensing_post_me_licenses_id_activity_review · requires bearer JWT (tenant scoping server-side via RLS) */
    public function licensing_post_me_licenses_id_activity_review(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/licensing/me/licenses/{id}/activity-review', ['id' => $id], body: $body);
    }

    /** POST /api/v1/licensing/me/licenses/{id}/compliance · operationId: licensing_post_me_licenses_id_compliance · requires bearer JWT (tenant scoping server-side via RLS) */
    public function licensing_post_me_licenses_id_compliance(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/licensing/me/licenses/{id}/compliance', ['id' => $id], body: $body);
    }

    /** GET /api/v1/licensing/me/licenses/{id}/downloads · operationId: licensing_get_me_licenses_id_downloads · requires bearer JWT (tenant scoping server-side via RLS) */
    public function licensing_get_me_licenses_id_downloads(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/licensing/me/licenses/{id}/downloads', ['id' => $id]);
    }

    /** POST /api/v1/licensing/me/licenses/{id}/pairings · operationId: licensing_post_me_licenses_id_pairings · requires bearer JWT (tenant scoping server-side via RLS) */
    public function licensing_post_me_licenses_id_pairings(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/licensing/me/licenses/{id}/pairings', ['id' => $id], body: $body);
    }

    /** GET /api/v1/licensing/me/licenses/{id}/renewals · operationId: licensing_get_me_licenses_id_renewals · requires bearer JWT (tenant scoping server-side via RLS) */
    public function licensing_get_me_licenses_id_renewals(string $id, array $query = []): mixed
    {
        return $this->client->request('GET', '/api/v1/licensing/me/licenses/{id}/renewals', ['id' => $id], query: $query);
    }

    /** POST /api/v1/licensing/me/licenses/{id}/renewals · operationId: licensing_post_me_licenses_id_renewals · requires bearer JWT (tenant scoping server-side via RLS) */
    public function licensing_post_me_licenses_id_renewals(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/licensing/me/licenses/{id}/renewals', ['id' => $id], body: $body);
    }

    /** POST /api/v1/licensing/me/licenses/{id}/reveal · operationId: licensing_post_me_licenses_id_reveal · requires bearer JWT (tenant scoping server-side via RLS) */
    public function licensing_post_me_licenses_id_reveal(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/licensing/me/licenses/{id}/reveal', ['id' => $id], body: $body);
    }

    /** POST /api/v1/licensing/me/licenses/{id}/rotate · operationId: licensing_post_me_licenses_id_rotate · requires bearer JWT (tenant scoping server-side via RLS) */
    public function licensing_post_me_licenses_id_rotate(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/licensing/me/licenses/{id}/rotate', ['id' => $id], body: $body);
    }

    /** POST /api/v1/licensing/me/licenses/{id}/support-mandate · operationId: licensing_post_me_licenses_id_support_mandate · requires bearer JWT (tenant scoping server-side via RLS) */
    public function licensing_post_me_licenses_id_support_mandate(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/licensing/me/licenses/{id}/support-mandate', ['id' => $id], body: $body);
    }

    /** GET /api/v1/licensing/me/licenses/{id}/versions · operationId: licensing_get_me_licenses_id_versions · requires bearer JWT (tenant scoping server-side via RLS) */
    public function licensing_get_me_licenses_id_versions(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/licensing/me/licenses/{id}/versions', ['id' => $id]);
    }

    /** GET /api/v1/licensing/me/managed-products · operationId: licensing_get_me_managed_products · requires bearer JWT (tenant scoping server-side via RLS) */
    public function licensing_get_me_managed_products(): mixed
    {
        return $this->client->request('GET', '/api/v1/licensing/me/managed-products');
    }

    /** GET /api/v1/licensing/me/products/{productId}/guides · operationId: licensing_get_me_products_productId_guides · requires bearer JWT (tenant scoping server-side via RLS) */
    public function licensing_get_me_products_productId_guides(string $productId, array $query = []): mixed
    {
        return $this->client->request('GET', '/api/v1/licensing/me/products/{productId}/guides', ['productId' => $productId], query: $query);
    }

    /** GET /api/v1/licensing/me/team-seats · operationId: licensing_get_me_team_seats · requires bearer JWT (tenant scoping server-side via RLS) */
    public function licensing_get_me_team_seats(): mixed
    {
        return $this->client->request('GET', '/api/v1/licensing/me/team-seats');
    }

    /** POST /api/v1/licensing/me/team-seats · operationId: licensing_post_me_team_seats · requires bearer JWT (tenant scoping server-side via RLS) */
    public function licensing_post_me_team_seats(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/licensing/me/team-seats', body: $body);
    }

    /** GET /api/v1/licensing/me/transfers · operationId: licensing_get_me_transfers · requires bearer JWT (tenant scoping server-side via RLS) */
    public function licensing_get_me_transfers(): mixed
    {
        return $this->client->request('GET', '/api/v1/licensing/me/transfers');
    }

    /** POST /api/v1/licensing/me/transfers · operationId: licensing_post_me_transfers · requires bearer JWT (tenant scoping server-side via RLS) */
    public function licensing_post_me_transfers(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/licensing/me/transfers', body: $body);
    }

    /** GET /api/v1/licensing/products/{productId}/guides · operationId: licensing_get_products_productId_guides · public endpoint (no bearer token required) */
    public function licensing_get_products_productId_guides(string $productId, array $query = []): mixed
    {
        return $this->client->request('GET', '/api/v1/licensing/products/{productId}/guides', ['productId' => $productId], query: $query);
    }

    /** GET /api/v1/licensing/products/{productId}/plans · operationId: licensing_get_products_productId_plans · public endpoint (no bearer token required) */
    public function licensing_get_products_productId_plans(string $productId): mixed
    {
        return $this->client->request('GET', '/api/v1/licensing/products/{productId}/plans', ['productId' => $productId]);
    }

    /** GET /api/v1/licensing/products/{productId}/support-ratings · operationId: licensing_get_products_productId_support_ratings · public endpoint (no bearer token required) */
    public function licensing_get_products_productId_support_ratings(string $productId): mixed
    {
        return $this->client->request('GET', '/api/v1/licensing/products/{productId}/support-ratings', ['productId' => $productId]);
    }

    /** POST /api/v1/licensing/public/verify · operationId: licensing_post_public_verify · public endpoint (no bearer token required) */
    public function licensing_post_public_verify(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/licensing/public/verify', body: $body);
    }

    /** GET /api/v1/licensing/tickets · operationId: licensing_get_tickets · requires bearer JWT (tenant scoping server-side via RLS) */
    public function licensing_get_tickets(): mixed
    {
        return $this->client->request('GET', '/api/v1/licensing/tickets');
    }

    /** GET /api/v1/licensing/tickets/{ticketId} · operationId: licensing_get_tickets_ticketId · requires bearer JWT (tenant scoping server-side via RLS) */
    public function licensing_get_tickets_ticketId(string $ticketId): mixed
    {
        return $this->client->request('GET', '/api/v1/licensing/tickets/{ticketId}', ['ticketId' => $ticketId]);
    }

    /** POST /api/v1/licensing/tickets/{ticketId}/attachments · operationId: licensing_post_tickets_ticketId_attachments · requires bearer JWT (tenant scoping server-side via RLS) */
    public function licensing_post_tickets_ticketId_attachments(string $ticketId): mixed
    {
        return $this->client->request('POST', '/api/v1/licensing/tickets/{ticketId}/attachments', ['ticketId' => $ticketId]);
    }

    /** POST /api/v1/licensing/tickets/{ticketId}/attachments/{attachmentId}/access · operationId: licensing_post_tickets_ticketId_attachments_attachmentId_access · requires bearer JWT (tenant scoping server-side via RLS) */
    public function licensing_post_tickets_ticketId_attachments_attachmentId_access(string $ticketId, string $attachmentId): mixed
    {
        return $this->client->request('POST', '/api/v1/licensing/tickets/{ticketId}/attachments/{attachmentId}/access', ['ticketId' => $ticketId, 'attachmentId' => $attachmentId]);
    }

    /** POST /api/v1/licensing/tickets/{ticketId}/rating · operationId: licensing_post_tickets_ticketId_rating · requires bearer JWT (tenant scoping server-side via RLS) */
    public function licensing_post_tickets_ticketId_rating(string $ticketId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/licensing/tickets/{ticketId}/rating', ['ticketId' => $ticketId], body: $body);
    }

    /** POST /api/v1/licensing/tickets/{ticketId}/replies · operationId: licensing_post_tickets_ticketId_replies · requires bearer JWT (tenant scoping server-side via RLS) */
    public function licensing_post_tickets_ticketId_replies(string $ticketId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/licensing/tickets/{ticketId}/replies', ['ticketId' => $ticketId], body: $body);
    }

    /** POST /api/v1/licensing/updates/check · operationId: licensing_post_updates_check · signed installation request only (installation signing not included in the generic client) */
    public function licensing_post_updates_check(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/licensing/updates/check', body: $body);
    }

    /** GET /api/v1/licensing/vendor/licenses · operationId: licensing_get_vendor_licenses · requires bearer JWT (tenant scoping server-side via RLS) */
    public function licensing_get_vendor_licenses(): mixed
    {
        return $this->client->request('GET', '/api/v1/licensing/vendor/licenses');
    }

    /** POST /api/v1/licensing/vendor/licenses/{id}/actions · operationId: licensing_post_vendor_licenses_id_actions · requires bearer JWT (tenant scoping server-side via RLS) */
    public function licensing_post_vendor_licenses_id_actions(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/licensing/vendor/licenses/{id}/actions', ['id' => $id], body: $body);
    }

    /** GET /api/v1/licensing/vendor/licenses/{id}/activations · operationId: licensing_get_vendor_licenses_id_activations · requires bearer JWT (tenant scoping server-side via RLS) */
    public function licensing_get_vendor_licenses_id_activations(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/licensing/vendor/licenses/{id}/activations', ['id' => $id]);
    }

    /** GET /api/v1/licensing/vendor/licenses/{id}/events · operationId: licensing_get_vendor_licenses_id_events · requires bearer JWT (tenant scoping server-side via RLS) */
    public function licensing_get_vendor_licenses_id_events(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/licensing/vendor/licenses/{id}/events', ['id' => $id]);
    }

    /** POST /api/v1/licensing/vendor/licenses/{id}/extensions · operationId: licensing_post_vendor_licenses_id_extensions · requires bearer JWT (tenant scoping server-side via RLS) */
    public function licensing_post_vendor_licenses_id_extensions(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/licensing/vendor/licenses/{id}/extensions', ['id' => $id], body: $body);
    }

    /** POST /api/v1/licensing/vendor/plans/{planId}/revisions · operationId: licensing_post_vendor_plans_planId_revisions · requires bearer JWT (tenant scoping server-side via RLS) */
    public function licensing_post_vendor_plans_planId_revisions(string $planId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/licensing/vendor/plans/{planId}/revisions', ['planId' => $planId], body: $body);
    }

    /** POST /api/v1/licensing/vendor/plans/{planId}/revisions/{revision}/state · operationId: licensing_post_vendor_plans_planId_revisions_revision_state · requires bearer JWT (tenant scoping server-side via RLS) */
    public function licensing_post_vendor_plans_planId_revisions_revision_state(string $planId, string $revision, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/licensing/vendor/plans/{planId}/revisions/{revision}/state', ['planId' => $planId, 'revision' => $revision], body: $body);
    }

    /** GET /api/v1/licensing/vendor/products · operationId: licensing_get_vendor_products · requires bearer JWT (tenant scoping server-side via RLS) */
    public function licensing_get_vendor_products(): mixed
    {
        return $this->client->request('GET', '/api/v1/licensing/vendor/products');
    }

    /** GET /api/v1/licensing/vendor/products/{productId}/agreements · operationId: licensing_get_vendor_products_productId_agreements · requires bearer JWT (tenant scoping server-side via RLS) */
    public function licensing_get_vendor_products_productId_agreements(string $productId, array $query = []): mixed
    {
        return $this->client->request('GET', '/api/v1/licensing/vendor/products/{productId}/agreements', ['productId' => $productId], query: $query);
    }

    /** POST /api/v1/licensing/vendor/products/{productId}/agreements · operationId: licensing_post_vendor_products_productId_agreements · requires bearer JWT (tenant scoping server-side via RLS) */
    public function licensing_post_vendor_products_productId_agreements(string $productId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/licensing/vendor/products/{productId}/agreements', ['productId' => $productId], body: $body);
    }

    /** GET /api/v1/licensing/vendor/products/{productId}/branding · operationId: licensing_get_vendor_products_productId_branding · requires bearer JWT (tenant scoping server-side via RLS) */
    public function licensing_get_vendor_products_productId_branding(string $productId, array $query = []): mixed
    {
        return $this->client->request('GET', '/api/v1/licensing/vendor/products/{productId}/branding', ['productId' => $productId], query: $query);
    }

    /** POST /api/v1/licensing/vendor/products/{productId}/branding · operationId: licensing_post_vendor_products_productId_branding · requires bearer JWT (tenant scoping server-side via RLS) */
    public function licensing_post_vendor_products_productId_branding(string $productId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/licensing/vendor/products/{productId}/branding', ['productId' => $productId], body: $body);
    }

    /** GET /api/v1/licensing/vendor/products/{productId}/guides · operationId: licensing_get_vendor_products_productId_guides · requires bearer JWT (tenant scoping server-side via RLS) */
    public function licensing_get_vendor_products_productId_guides(string $productId, array $query = []): mixed
    {
        return $this->client->request('GET', '/api/v1/licensing/vendor/products/{productId}/guides', ['productId' => $productId], query: $query);
    }

    /** POST /api/v1/licensing/vendor/products/{productId}/guides · operationId: licensing_post_vendor_products_productId_guides · requires bearer JWT (tenant scoping server-side via RLS) */
    public function licensing_post_vendor_products_productId_guides(string $productId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/licensing/vendor/products/{productId}/guides', ['productId' => $productId], body: $body);
    }

    /** GET /api/v1/licensing/vendor/products/{productId}/plans · operationId: licensing_get_vendor_products_productId_plans · requires bearer JWT (tenant scoping server-side via RLS) */
    public function licensing_get_vendor_products_productId_plans(string $productId): mixed
    {
        return $this->client->request('GET', '/api/v1/licensing/vendor/products/{productId}/plans', ['productId' => $productId]);
    }

    /** POST /api/v1/licensing/vendor/products/{productId}/plans · operationId: licensing_post_vendor_products_productId_plans · requires bearer JWT (tenant scoping server-side via RLS) */
    public function licensing_post_vendor_products_productId_plans(string $productId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/licensing/vendor/products/{productId}/plans', ['productId' => $productId], body: $body);
    }

    /** GET /api/v1/licensing/vendor/products/{productId}/versions · operationId: licensing_get_vendor_products_productId_versions · requires bearer JWT (tenant scoping server-side via RLS) */
    public function licensing_get_vendor_products_productId_versions(string $productId): mixed
    {
        return $this->client->request('GET', '/api/v1/licensing/vendor/products/{productId}/versions', ['productId' => $productId]);
    }

    /** POST /api/v1/licensing/vendor/products/{productId}/versions · operationId: licensing_post_vendor_products_productId_versions · requires bearer JWT (tenant scoping server-side via RLS) */
    public function licensing_post_vendor_products_productId_versions(string $productId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/licensing/vendor/products/{productId}/versions', ['productId' => $productId], body: $body);
    }

    /** GET /api/v1/licensing/vendor/products/{productId}/webhooks · operationId: licensing_get_vendor_products_productId_webhooks · requires bearer JWT (tenant scoping server-side via RLS) */
    public function licensing_get_vendor_products_productId_webhooks(string $productId, array $query = []): mixed
    {
        return $this->client->request('GET', '/api/v1/licensing/vendor/products/{productId}/webhooks', ['productId' => $productId], query: $query);
    }

    /** POST /api/v1/licensing/vendor/products/{productId}/webhooks · operationId: licensing_post_vendor_products_productId_webhooks · requires bearer JWT (tenant scoping server-side via RLS) */
    public function licensing_post_vendor_products_productId_webhooks(string $productId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/licensing/vendor/products/{productId}/webhooks', ['productId' => $productId], body: $body);
    }

    /** GET /api/v1/licensing/vendor/reports · operationId: licensing_get_vendor_reports · requires bearer JWT (tenant scoping server-side via RLS) */
    public function licensing_get_vendor_reports(array $query = []): mixed
    {
        return $this->client->request('GET', '/api/v1/licensing/vendor/reports', query: $query);
    }

    /** GET /api/v1/licensing/vendor/tickets · operationId: licensing_get_vendor_tickets · requires bearer JWT (tenant scoping server-side via RLS) */
    public function licensing_get_vendor_tickets(): mixed
    {
        return $this->client->request('GET', '/api/v1/licensing/vendor/tickets');
    }

    /** GET /api/v1/licensing/vendor/tickets/{ticketId} · operationId: licensing_get_vendor_tickets_ticketId · requires bearer JWT (tenant scoping server-side via RLS) */
    public function licensing_get_vendor_tickets_ticketId(string $ticketId): mixed
    {
        return $this->client->request('GET', '/api/v1/licensing/vendor/tickets/{ticketId}', ['ticketId' => $ticketId]);
    }

    /** PATCH /api/v1/licensing/vendor/tickets/{ticketId} · operationId: licensing_patch_vendor_tickets_ticketId · requires bearer JWT (tenant scoping server-side via RLS) */
    public function licensing_patch_vendor_tickets_ticketId(string $ticketId, array $body): mixed
    {
        return $this->client->request('PATCH', '/api/v1/licensing/vendor/tickets/{ticketId}', ['ticketId' => $ticketId], body: $body);
    }

    /** POST /api/v1/licensing/vendor/tickets/{ticketId}/attachments · operationId: licensing_post_vendor_tickets_ticketId_attachments · requires bearer JWT (tenant scoping server-side via RLS) */
    public function licensing_post_vendor_tickets_ticketId_attachments(string $ticketId): mixed
    {
        return $this->client->request('POST', '/api/v1/licensing/vendor/tickets/{ticketId}/attachments', ['ticketId' => $ticketId]);
    }

    /** POST /api/v1/licensing/vendor/tickets/{ticketId}/attachments/{attachmentId}/access · operationId: licensing_post_vendor_tickets_ticketId_attachments_attachmentId_access · requires bearer JWT (tenant scoping server-side via RLS) */
    public function licensing_post_vendor_tickets_ticketId_attachments_attachmentId_access(string $ticketId, string $attachmentId): mixed
    {
        return $this->client->request('POST', '/api/v1/licensing/vendor/tickets/{ticketId}/attachments/{attachmentId}/access', ['ticketId' => $ticketId, 'attachmentId' => $attachmentId]);
    }

    /** POST /api/v1/licensing/vendor/tickets/{ticketId}/replies · operationId: licensing_post_vendor_tickets_ticketId_replies · requires bearer JWT (tenant scoping server-side via RLS) */
    public function licensing_post_vendor_tickets_ticketId_replies(string $ticketId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/licensing/vendor/tickets/{ticketId}/replies', ['ticketId' => $ticketId], body: $body);
    }

    /** PUT /api/v1/licensing/vendor/versions/{versionId}/package · operationId: licensing_put_vendor_versions_versionId_package · requires bearer JWT (tenant scoping server-side via RLS) */
    public function licensing_put_vendor_versions_versionId_package(string $versionId): mixed
    {
        return $this->client->request('PUT', '/api/v1/licensing/vendor/versions/{versionId}/package', ['versionId' => $versionId]);
    }

    /** POST /api/v1/licensing/vendor/versions/{versionId}/publish · operationId: licensing_post_vendor_versions_versionId_publish · requires bearer JWT (tenant scoping server-side via RLS) */
    public function licensing_post_vendor_versions_versionId_publish(string $versionId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/licensing/vendor/versions/{versionId}/publish', ['versionId' => $versionId], body: $body);
    }

    /** POST /api/v1/licensing/vendor/versions/{versionId}/restore · operationId: licensing_post_vendor_versions_versionId_restore · requires bearer JWT (tenant scoping server-side via RLS) */
    public function licensing_post_vendor_versions_versionId_restore(string $versionId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/licensing/vendor/versions/{versionId}/restore', ['versionId' => $versionId], body: $body);
    }

    /** POST /api/v1/licensing/vendor/versions/{versionId}/withdraw · operationId: licensing_post_vendor_versions_versionId_withdraw · requires bearer JWT (tenant scoping server-side via RLS) */
    public function licensing_post_vendor_versions_versionId_withdraw(string $versionId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/licensing/vendor/versions/{versionId}/withdraw', ['versionId' => $versionId], body: $body);
    }

    /** POST /api/v1/licensing/verify · operationId: licensing_post_verify · requires bearer JWT (tenant scoping server-side via RLS) */
    public function licensing_post_verify(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/licensing/verify', body: $body);
    }

    /** GET /api/v1/livestreams · operationId: livestream_listStreams · public endpoint (no bearer token required) */
    public function livestream_listStreams(): mixed
    {
        return $this->client->request('GET', '/api/v1/livestreams');
    }

    /** POST /api/v1/livestreams · operationId: livestream_createStream · requires bearer JWT (tenant scoping server-side via RLS) */
    public function livestream_createStream(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/livestreams', body: $body);
    }

    /** GET /api/v1/livestreams/{id} · operationId: livestream_getStream · public endpoint (no bearer token required) */
    public function livestream_getStream(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/livestreams/{id}', ['id' => $id]);
    }

    /** PUT /api/v1/livestreams/{id} · operationId: livestream_updateStream · requires bearer JWT (tenant scoping server-side via RLS) */
    public function livestream_updateStream(string $id, array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/livestreams/{id}', ['id' => $id], body: $body);
    }

    /** GET /api/v1/livestreams/{id}/chat · operationId: livestream_getStreamChat · requires bearer JWT (tenant scoping server-side via RLS) */
    public function livestream_getStreamChat(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/livestreams/{id}/chat', ['id' => $id]);
    }

    /** POST /api/v1/livestreams/{id}/chat/join · operationId: livestream_joinStreamChat · requires bearer JWT (tenant scoping server-side via RLS) */
    public function livestream_joinStreamChat(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/livestreams/{id}/chat/join', ['id' => $id], body: $body);
    }

    /** POST /api/v1/livestreams/{id}/end · operationId: livestream_endStream · requires bearer JWT (tenant scoping server-side via RLS) */
    public function livestream_endStream(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/livestreams/{id}/end', ['id' => $id], body: $body);
    }

    /** GET /api/v1/livestreams/{id}/ingest · operationId: livestream_getStreamIngest · requires bearer JWT (tenant scoping server-side via RLS) */
    public function livestream_getStreamIngest(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/livestreams/{id}/ingest', ['id' => $id]);
    }

    /** POST /api/v1/livestreams/{id}/start · operationId: livestream_startStream · requires bearer JWT (tenant scoping server-side via RLS) */
    public function livestream_startStream(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/livestreams/{id}/start', ['id' => $id], body: $body);
    }

    /** POST /api/v1/livestreams/{id}/view · operationId: livestream_recordStreamView · public endpoint (no bearer token required) */
    public function livestream_recordStreamView(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/livestreams/{id}/view', ['id' => $id], body: $body);
    }

    /** GET /api/v1/livestreams/vendor/my · operationId: livestream_vendorStreams · requires bearer JWT (tenant scoping server-side via RLS) */
    public function livestream_vendorStreams(): mixed
    {
        return $this->client->request('GET', '/api/v1/livestreams/vendor/my');
    }

    /** GET /api/v1/localization/context · operationId: localization_context · requires bearer JWT (tenant scoping server-side via RLS) */
    public function localization_context(): mixed
    {
        return $this->client->request('GET', '/api/v1/localization/context');
    }

    /** GET /api/v1/localization/countries · operationId: localization_countries · requires bearer JWT (tenant scoping server-side via RLS) */
    public function localization_countries(): mixed
    {
        return $this->client->request('GET', '/api/v1/localization/countries');
    }

    /** GET /api/v1/localization/currencies · operationId: localization_listCurrencies · requires bearer JWT (tenant scoping server-side via RLS) */
    public function localization_listCurrencies(): mixed
    {
        return $this->client->request('GET', '/api/v1/localization/currencies');
    }

    /** GET /api/v1/localization/display-currencies · operationId: localization_displayCurrencies · requires bearer JWT (tenant scoping server-side via RLS) */
    public function localization_displayCurrencies(): mixed
    {
        return $this->client->request('GET', '/api/v1/localization/display-currencies');
    }

    /** POST /api/v1/localization/fx · operationId: localization_upsertFx · requires bearer JWT (tenant scoping server-side via RLS) */
    public function localization_upsertFx(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/localization/fx', body: $body);
    }

    /** GET /api/v1/localization/fx/convert · operationId: localization_convert · requires bearer JWT (tenant scoping server-side via RLS) */
    public function localization_convert(): mixed
    {
        return $this->client->request('GET', '/api/v1/localization/fx/convert');
    }

    /** GET /api/v1/localization/holidays · operationId: localization_holidays · requires bearer JWT (tenant scoping server-side via RLS) */
    public function localization_holidays(): mixed
    {
        return $this->client->request('GET', '/api/v1/localization/holidays');
    }

    /** GET /api/v1/localization/languages · operationId: localization_listLanguages · requires bearer JWT (tenant scoping server-side via RLS) */
    public function localization_listLanguages(): mixed
    {
        return $this->client->request('GET', '/api/v1/localization/languages');
    }

    /** POST /api/v1/localization/languages · operationId: localization_createLanguage · requires bearer JWT (tenant scoping server-side via RLS) */
    public function localization_createLanguage(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/localization/languages', body: $body);
    }

    /** POST /api/v1/localization/prices · operationId: localization_prices · requires bearer JWT (tenant scoping server-side via RLS) */
    public function localization_prices(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/localization/prices', body: $body);
    }

    /** GET /api/v1/localization/rates/health · operationId: localization_ratesHealth · requires bearer JWT (tenant scoping server-side via RLS) */
    public function localization_ratesHealth(): mixed
    {
        return $this->client->request('GET', '/api/v1/localization/rates/health');
    }

    /** GET /api/v1/localization/restrictions/{country}/{type} · operationId: localization_checkRestriction · requires bearer JWT (tenant scoping server-side via RLS) */
    public function localization_checkRestriction(string $country, string $type): mixed
    {
        return $this->client->request('GET', '/api/v1/localization/restrictions/{country}/{type}', ['country' => $country, 'type' => $type]);
    }

    /** GET /api/v1/locations/admin/analytics · operationId: location_analytics · requires bearer JWT (tenant scoping server-side via RLS) */
    public function location_analytics(): mixed
    {
        return $this->client->request('GET', '/api/v1/locations/admin/analytics');
    }

    /** POST /api/v1/locations/admin/countries · operationId: location_adminUpsertCountry · requires bearer JWT (tenant scoping server-side via RLS) */
    public function location_adminUpsertCountry(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/locations/admin/countries', body: $body);
    }

    /** PUT /api/v1/locations/admin/countries/{iso2}/{field} · operationId: location_adminToggleCountry · requires bearer JWT (tenant scoping server-side via RLS) */
    public function location_adminToggleCountry(string $iso2, string $field, array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/locations/admin/countries/{iso2}/{field}', ['iso2' => $iso2, 'field' => $field], body: $body);
    }

    /** GET /api/v1/locations/countries · operationId: location_listCountries · requires bearer JWT (tenant scoping server-side via RLS) */
    public function location_listCountries(): mixed
    {
        return $this->client->request('GET', '/api/v1/locations/countries');
    }

    /** GET /api/v1/locations/countries/{countryId}/states · operationId: location_listStates · requires bearer JWT (tenant scoping server-side via RLS) */
    public function location_listStates(string $countryId): mixed
    {
        return $this->client->request('GET', '/api/v1/locations/countries/{countryId}/states', ['countryId' => $countryId]);
    }

    /** GET /api/v1/locations/defaults · operationId: location_getMyDefaults · requires bearer JWT (tenant scoping server-side via RLS) */
    public function location_getMyDefaults(): mixed
    {
        return $this->client->request('GET', '/api/v1/locations/defaults');
    }

    /** PUT /api/v1/locations/defaults · operationId: location_updateMyDefaults · requires bearer JWT (tenant scoping server-side via RLS) */
    public function location_updateMyDefaults(array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/locations/defaults', body: $body);
    }

    /** GET /api/v1/locations/detect · operationId: location_detect · requires bearer JWT (tenant scoping server-side via RLS) */
    public function location_detect(): mixed
    {
        return $this->client->request('GET', '/api/v1/locations/detect');
    }

    /** GET /api/v1/locations/geo/status · operationId: location_geoStatus · requires bearer JWT (tenant scoping server-side via RLS) */
    public function location_geoStatus(): mixed
    {
        return $this->client->request('GET', '/api/v1/locations/geo/status');
    }

    /** GET /api/v1/locations/products/{productId}/display · operationId: location_getDisplayLocations · requires bearer JWT (tenant scoping server-side via RLS) */
    public function location_getDisplayLocations(string $productId): mixed
    {
        return $this->client->request('GET', '/api/v1/locations/products/{productId}/display', ['productId' => $productId]);
    }

    /** PUT /api/v1/locations/products/{productId}/display · operationId: location_setDisplayLocations · requires bearer JWT (tenant scoping server-side via RLS) */
    public function location_setDisplayLocations(string $productId, array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/locations/products/{productId}/display', ['productId' => $productId], body: $body);
    }

    /** GET /api/v1/locations/products/{productId}/region-pricing · operationId: location_getRegionPricing · requires bearer JWT (tenant scoping server-side via RLS) */
    public function location_getRegionPricing(string $productId): mixed
    {
        return $this->client->request('GET', '/api/v1/locations/products/{productId}/region-pricing', ['productId' => $productId]);
    }

    /** PUT /api/v1/locations/products/{productId}/shipping · operationId: location_setShippingLocations · requires bearer JWT (tenant scoping server-side via RLS) */
    public function location_setShippingLocations(string $productId, array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/locations/products/{productId}/shipping', ['productId' => $productId], body: $body);
    }

    /** POST /api/v1/locations/region-pricing · operationId: location_setRegionPricing · requires bearer JWT (tenant scoping server-side via RLS) */
    public function location_setRegionPricing(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/locations/region-pricing', body: $body);
    }

    /** GET /api/v1/locations/resolve · operationId: location_resolve · requires bearer JWT (tenant scoping server-side via RLS) */
    public function location_resolve(): mixed
    {
        return $this->client->request('GET', '/api/v1/locations/resolve');
    }

    /** GET /api/v1/locations/reverse · operationId: location_reverse · requires bearer JWT (tenant scoping server-side via RLS) */
    public function location_reverse(): mixed
    {
        return $this->client->request('GET', '/api/v1/locations/reverse');
    }

    /** GET /api/v1/locations/search · operationId: location_search · requires bearer JWT (tenant scoping server-side via RLS) */
    public function location_search(): mixed
    {
        return $this->client->request('GET', '/api/v1/locations/search');
    }

    /** GET /api/v1/locations/states/{stateId}/cities · operationId: location_listCities · requires bearer JWT (tenant scoping server-side via RLS) */
    public function location_listCities(string $stateId): mixed
    {
        return $this->client->request('GET', '/api/v1/locations/states/{stateId}/cities', ['stateId' => $stateId]);
    }

    /** GET /api/v1/logistics/couriers · operationId: logisticsNetwork_listCouriers · requires bearer JWT (tenant scoping server-side via RLS) */
    public function logisticsNetwork_listCouriers(): mixed
    {
        return $this->client->request('GET', '/api/v1/logistics/couriers');
    }

    /** POST /api/v1/logistics/couriers · operationId: logisticsNetwork_createCourier · requires bearer JWT (tenant scoping server-side via RLS) */
    public function logisticsNetwork_createCourier(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/logistics/couriers', body: $body);
    }

    /** POST /api/v1/logistics/routes · operationId: logisticsNetwork_createRoute · requires bearer JWT (tenant scoping server-side via RLS) */
    public function logisticsNetwork_createRoute(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/logistics/routes', body: $body);
    }

    /** GET /api/v1/low-code/apps · operationId: lowCode_listApps · requires bearer JWT (tenant scoping server-side via RLS) */
    public function lowCode_listApps(): mixed
    {
        return $this->client->request('GET', '/api/v1/low-code/apps');
    }

    /** POST /api/v1/low-code/apps · operationId: lowCode_createApp · requires bearer JWT (tenant scoping server-side via RLS) */
    public function lowCode_createApp(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/low-code/apps', body: $body);
    }

    /** POST /api/v1/low-code/endpoints · operationId: lowCode_addEndpoint · requires bearer JWT (tenant scoping server-side via RLS) */
    public function lowCode_addEndpoint(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/low-code/endpoints', body: $body);
    }

    /** POST /api/v1/low-code/objects · operationId: lowCode_addObject · requires bearer JWT (tenant scoping server-side via RLS) */
    public function lowCode_addObject(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/low-code/objects', body: $body);
    }

    /** POST /api/v1/low-code/pages · operationId: lowCode_addPage · requires bearer JWT (tenant scoping server-side via RLS) */
    public function lowCode_addPage(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/low-code/pages', body: $body);
    }

    /** GET /api/v1/loyalty/account · operationId: loyalty_getAccount · requires bearer JWT (tenant scoping server-side via RLS) */
    public function loyalty_getAccount(): mixed
    {
        return $this->client->request('GET', '/api/v1/loyalty/account');
    }

    /** POST /api/v1/loyalty/redeem · operationId: loyalty_redeem · requires bearer JWT (tenant scoping server-side via RLS) */
    public function loyalty_redeem(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/loyalty/redeem', body: $body);
    }

    /** GET /api/v1/loyalty/transactions · operationId: loyalty_listTransactions · requires bearer JWT (tenant scoping server-side via RLS) */
    public function loyalty_listTransactions(): mixed
    {
        return $this->client->request('GET', '/api/v1/loyalty/transactions');
    }

    /** GET /api/v1/marketplace-governance/review-cases · operationId: marketplaceGovernance_listReviewCases · requires bearer JWT (tenant scoping server-side via RLS) */
    public function marketplaceGovernance_listReviewCases(): mixed
    {
        return $this->client->request('GET', '/api/v1/marketplace-governance/review-cases');
    }

    /** POST /api/v1/marketplace-governance/review-cases · operationId: marketplaceGovernance_createReviewCase · requires bearer JWT (tenant scoping server-side via RLS) */
    public function marketplaceGovernance_createReviewCase(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/marketplace-governance/review-cases', body: $body);
    }

    /** POST /api/v1/marketplace-governance/review-cases/{id}/resolve · operationId: marketplaceGovernance_resolveReviewCase · requires bearer JWT (tenant scoping server-side via RLS) */
    public function marketplaceGovernance_resolveReviewCase(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/marketplace-governance/review-cases/{id}/resolve', ['id' => $id], body: $body);
    }

    /** GET /api/v1/marketplace/rfq · operationId: marketplaceRfq_adminListRfqs · requires bearer JWT (tenant scoping server-side via RLS) */
    public function marketplaceRfq_adminListRfqs(): mixed
    {
        return $this->client->request('GET', '/api/v1/marketplace/rfq');
    }

    /** POST /api/v1/marketplace/rfq · operationId: marketplaceRfq_createRfq · requires bearer JWT (tenant scoping server-side via RLS) */
    public function marketplaceRfq_createRfq(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/marketplace/rfq', body: $body);
    }

    /** GET /api/v1/marketplace/rfq/{id} · operationId: marketplaceRfq_getRfq · requires bearer JWT (tenant scoping server-side via RLS) */
    public function marketplaceRfq_getRfq(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/marketplace/rfq/{id}', ['id' => $id]);
    }

    /** POST /api/v1/marketplace/rfq/{id}/close · operationId: marketplaceRfq_closeRfq · requires bearer JWT (tenant scoping server-side via RLS) */
    public function marketplaceRfq_closeRfq(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/marketplace/rfq/{id}/close', ['id' => $id], body: $body);
    }

    /** POST /api/v1/marketplace/rfq/{id}/quotes · operationId: marketplaceRfq_submitQuote · requires bearer JWT (tenant scoping server-side via RLS) */
    public function marketplaceRfq_submitQuote(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/marketplace/rfq/{id}/quotes', ['id' => $id], body: $body);
    }

    /** GET /api/v1/marketplace/rfq/mine · operationId: marketplaceRfq_myRfqs · requires bearer JWT (tenant scoping server-side via RLS) */
    public function marketplaceRfq_myRfqs(): mixed
    {
        return $this->client->request('GET', '/api/v1/marketplace/rfq/mine');
    }

    /** POST /api/v1/marketplace/rfq/quotes/{quoteId}/accept · operationId: marketplaceRfq_acceptQuote · requires bearer JWT (tenant scoping server-side via RLS) */
    public function marketplaceRfq_acceptQuote(string $quoteId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/marketplace/rfq/quotes/{quoteId}/accept', ['quoteId' => $quoteId], body: $body);
    }

    /** GET /api/v1/marketplace/rfq/quotes/mine · operationId: marketplaceRfq_myQuotes · requires bearer JWT (tenant scoping server-side via RLS) */
    public function marketplaceRfq_myQuotes(): mixed
    {
        return $this->client->request('GET', '/api/v1/marketplace/rfq/quotes/mine');
    }

    /** GET /api/v1/marketplaces/marketplaces · operationId: marketplaceFederation_listMarketplaces · requires bearer JWT (tenant scoping server-side via RLS) */
    public function marketplaceFederation_listMarketplaces(): mixed
    {
        return $this->client->request('GET', '/api/v1/marketplaces/marketplaces');
    }

    /** POST /api/v1/marketplaces/marketplaces · operationId: marketplaceFederation_createMarketplace · requires bearer JWT (tenant scoping server-side via RLS) */
    public function marketplaceFederation_createMarketplace(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/marketplaces/marketplaces', body: $body);
    }

    /** POST /api/v1/marketplaces/marketplaces/{id}/regions · operationId: marketplaceFederation_addRegion · requires bearer JWT (tenant scoping server-side via RLS) */
    public function marketplaceFederation_addRegion(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/marketplaces/marketplaces/{id}/regions', ['id' => $id], body: $body);
    }

    /** GET /api/v1/master-data/duplicates · operationId: masterData_listDuplicates · requires bearer JWT (tenant scoping server-side via RLS) */
    public function masterData_listDuplicates(): mixed
    {
        return $this->client->request('GET', '/api/v1/master-data/duplicates');
    }

    /** POST /api/v1/master-data/duplicates · operationId: masterData_recordDuplicate · requires bearer JWT (tenant scoping server-side via RLS) */
    public function masterData_recordDuplicate(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/master-data/duplicates', body: $body);
    }

    /** POST /api/v1/master-data/merge-requests · operationId: masterData_createMerge · requires bearer JWT (tenant scoping server-side via RLS) */
    public function masterData_createMerge(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/master-data/merge-requests', body: $body);
    }

    /** POST /api/v1/master-data/merge-requests/{id}/approve · operationId: masterData_approveMerge · requires bearer JWT (tenant scoping server-side via RLS) */
    public function masterData_approveMerge(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/master-data/merge-requests/{id}/approve', ['id' => $id], body: $body);
    }

    /** POST /api/v1/master-data/quality · operationId: masterData_updateQuality · requires bearer JWT (tenant scoping server-side via RLS) */
    public function masterData_updateQuality(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/master-data/quality', body: $body);
    }

    /** GET /api/v1/master-data/records · operationId: masterData_listRecords · requires bearer JWT (tenant scoping server-side via RLS) */
    public function masterData_listRecords(): mixed
    {
        return $this->client->request('GET', '/api/v1/master-data/records');
    }

    /** POST /api/v1/master-data/records · operationId: masterData_createRecord · requires bearer JWT (tenant scoping server-side via RLS) */
    public function masterData_createRecord(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/master-data/records', body: $body);
    }

    /** GET /api/v1/maturity/assessments · operationId: maturityModel_listAssessments · requires bearer JWT (tenant scoping server-side via RLS) */
    public function maturityModel_listAssessments(): mixed
    {
        return $this->client->request('GET', '/api/v1/maturity/assessments');
    }

    /** POST /api/v1/maturity/assessments · operationId: maturityModel_createAssessment · requires bearer JWT (tenant scoping server-side via RLS) */
    public function maturityModel_createAssessment(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/maturity/assessments', body: $body);
    }

    /** GET /api/v1/maturity/dimensions · operationId: maturityModel_listDimensions · requires bearer JWT (tenant scoping server-side via RLS) */
    public function maturityModel_listDimensions(): mixed
    {
        return $this->client->request('GET', '/api/v1/maturity/dimensions');
    }

    /** POST /api/v1/maturity/dimensions · operationId: maturityModel_upsertDimension · requires bearer JWT (tenant scoping server-side via RLS) */
    public function maturityModel_upsertDimension(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/maturity/dimensions', body: $body);
    }

    /** GET /api/v1/mobility/catalog · operationId: mobility_get_catalog · public endpoint (no bearer token required) */
    public function mobility_get_catalog(): mixed
    {
        return $this->client->request('GET', '/api/v1/mobility/catalog');
    }

    /** GET /api/v1/mobility/categories · operationId: mobility_get_categories · public endpoint (no bearer token required) */
    public function mobility_get_categories(): mixed
    {
        return $this->client->request('GET', '/api/v1/mobility/categories');
    }

    /** GET /api/v1/mobility/listings · operationId: mobility_get_listings · requires bearer JWT (tenant scoping server-side via RLS) */
    public function mobility_get_listings(): mixed
    {
        return $this->client->request('GET', '/api/v1/mobility/listings');
    }

    /** POST /api/v1/mobility/listings · operationId: mobility_post_listings · requires bearer JWT (tenant scoping server-side via RLS) */
    public function mobility_post_listings(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/mobility/listings', body: $body);
    }

    /** GET /api/v1/mobility/products/{id} · operationId: mobility_get_products_id · public endpoint (no bearer token required) */
    public function mobility_get_products_id(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/mobility/products/{id}', ['id' => $id]);
    }

    /** GET /api/v1/mobility/search · operationId: mobility_get_search · public endpoint (no bearer token required) */
    public function mobility_get_search(): mixed
    {
        return $this->client->request('GET', '/api/v1/mobility/search');
    }

    /** GET /api/v1/monetization/admin/banners · operationId: monetization_adminListBanners · requires bearer JWT (tenant scoping server-side via RLS) */
    public function monetization_adminListBanners(): mixed
    {
        return $this->client->request('GET', '/api/v1/monetization/admin/banners');
    }

    /** POST /api/v1/monetization/admin/banners · operationId: monetization_createBanner · requires bearer JWT (tenant scoping server-side via RLS) */
    public function monetization_createBanner(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/monetization/admin/banners', body: $body);
    }

    /** DELETE /api/v1/monetization/admin/banners/{id} · operationId: monetization_deleteBanner · requires bearer JWT (tenant scoping server-side via RLS) */
    public function monetization_deleteBanner(string $id): mixed
    {
        return $this->client->request('DELETE', '/api/v1/monetization/admin/banners/{id}', ['id' => $id]);
    }

    /** GET /api/v1/monetization/admin/promotions · operationId: monetization_adminListCards · requires bearer JWT (tenant scoping server-side via RLS) */
    public function monetization_adminListCards(): mixed
    {
        return $this->client->request('GET', '/api/v1/monetization/admin/promotions');
    }

    /** POST /api/v1/monetization/admin/promotions · operationId: monetization_createCard · requires bearer JWT (tenant scoping server-side via RLS) */
    public function monetization_createCard(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/monetization/admin/promotions', body: $body);
    }

    /** PUT /api/v1/monetization/admin/promotions/{id} · operationId: monetization_updateCard · requires bearer JWT (tenant scoping server-side via RLS) */
    public function monetization_updateCard(string $id, array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/monetization/admin/promotions/{id}', ['id' => $id], body: $body);
    }

    /** DELETE /api/v1/monetization/admin/promotions/{id} · operationId: monetization_removeCard · requires bearer JWT (tenant scoping server-side via RLS) */
    public function monetization_removeCard(string $id): mixed
    {
        return $this->client->request('DELETE', '/api/v1/monetization/admin/promotions/{id}', ['id' => $id]);
    }

    /** POST /api/v1/monetization/admin/promotions/media · operationId: monetization_uploadCardImage · requires bearer JWT (tenant scoping server-side via RLS) */
    public function monetization_uploadCardImage(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/monetization/admin/promotions/media', body: $body);
    }

    /** PUT /api/v1/monetization/admin/promotions/order · operationId: monetization_reorderCards · requires bearer JWT (tenant scoping server-side via RLS) */
    public function monetization_reorderCards(array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/monetization/admin/promotions/order', body: $body);
    }

    /** GET /api/v1/monetization/admin/promotions/preview · operationId: monetization_previewCards · requires bearer JWT (tenant scoping server-side via RLS) */
    public function monetization_previewCards(): mixed
    {
        return $this->client->request('GET', '/api/v1/monetization/admin/promotions/preview');
    }

    /** GET /api/v1/monetization/banners · operationId: monetization_listBanners · public endpoint (no bearer token required) */
    public function monetization_listBanners(): mixed
    {
        return $this->client->request('GET', '/api/v1/monetization/banners');
    }

    /** GET /api/v1/monetization/featured · operationId: monetization_listFeatured · public endpoint (no bearer token required) */
    public function monetization_listFeatured(): mixed
    {
        return $this->client->request('GET', '/api/v1/monetization/featured');
    }

    /** POST /api/v1/monetization/featured · operationId: monetization_createFeatured · requires bearer JWT (tenant scoping server-side via RLS) */
    public function monetization_createFeatured(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/monetization/featured', body: $body);
    }

    /** POST /api/v1/monetization/featured/quote · operationId: monetization_quoteFeatured · requires bearer JWT (tenant scoping server-side via RLS) */
    public function monetization_quoteFeatured(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/monetization/featured/quote', body: $body);
    }

    /** GET /api/v1/monetization/promotions · operationId: monetization_listCards · public endpoint (no bearer token required) */
    public function monetization_listCards(): mixed
    {
        return $this->client->request('GET', '/api/v1/monetization/promotions');
    }

    /** POST /api/v1/newsletters/campaigns · operationId: newsletter_createCampaign · requires bearer JWT (tenant scoping server-side via RLS) */
    public function newsletter_createCampaign(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/newsletters/campaigns', body: $body);
    }

    /** POST /api/v1/newsletters/campaigns/{id}/send · operationId: newsletter_sendCampaign · requires bearer JWT (tenant scoping server-side via RLS) */
    public function newsletter_sendCampaign(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/newsletters/campaigns/{id}/send', ['id' => $id], body: $body);
    }

    /** POST /api/v1/newsletters/preview · operationId: newsletter_preview · requires bearer JWT (tenant scoping server-side via RLS) */
    public function newsletter_preview(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/newsletters/preview', body: $body);
    }

    /** GET /api/v1/newsletters/subscribers · operationId: newsletter_subscribers · requires bearer JWT (tenant scoping server-side via RLS) */
    public function newsletter_subscribers(): mixed
    {
        return $this->client->request('GET', '/api/v1/newsletters/subscribers');
    }

    /** GET /api/v1/newsletters/subscription · operationId: newsletter_getSubscription · requires bearer JWT (tenant scoping server-side via RLS) */
    public function newsletter_getSubscription(): mixed
    {
        return $this->client->request('GET', '/api/v1/newsletters/subscription');
    }

    /** PUT /api/v1/newsletters/subscription · operationId: newsletter_setSubscription · requires bearer JWT (tenant scoping server-side via RLS) */
    public function newsletter_setSubscription(array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/newsletters/subscription', body: $body);
    }

    /** GET /api/v1/newsletters/templates · operationId: newsletter_listTemplates · requires bearer JWT (tenant scoping server-side via RLS) */
    public function newsletter_listTemplates(): mixed
    {
        return $this->client->request('GET', '/api/v1/newsletters/templates');
    }

    /** POST /api/v1/newsletters/templates · operationId: newsletter_saveTemplate · requires bearer JWT (tenant scoping server-side via RLS) */
    public function newsletter_saveTemplate(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/newsletters/templates', body: $body);
    }

    /** PUT /api/v1/newsletters/templates/{name} · operationId: newsletter_saveTemplate_2 · requires bearer JWT (tenant scoping server-side via RLS) */
    public function newsletter_saveTemplate_2(string $name, array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/newsletters/templates/{name}', ['name' => $name], body: $body);
    }

    /** DELETE /api/v1/newsletters/templates/{name} · operationId: newsletter_deleteTemplate · requires bearer JWT (tenant scoping server-side via RLS) */
    public function newsletter_deleteTemplate(string $name): mixed
    {
        return $this->client->request('DELETE', '/api/v1/newsletters/templates/{name}', ['name' => $name]);
    }

    /** GET /api/v1/ng/admin/certification · operationId: nigerianService_adminCertificationReport · requires bearer JWT (tenant scoping server-side via RLS) */
    public function nigerianService_adminCertificationReport(): mixed
    {
        return $this->client->request('GET', '/api/v1/ng/admin/certification');
    }

    /** POST /api/v1/ng/admin/orders/{id}/provider-refund · operationId: nigerianService_adminProviderRefund · requires bearer JWT (tenant scoping server-side via RLS) */
    public function nigerianService_adminProviderRefund(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/ng/admin/orders/{id}/provider-refund', ['id' => $id], body: $body);
    }

    /** GET /api/v1/ng/admin/provider-health · operationId: nigerianService_adminProviderHealth · requires bearer JWT (tenant scoping server-side via RLS) */
    public function nigerianService_adminProviderHealth(): mixed
    {
        return $this->client->request('GET', '/api/v1/ng/admin/provider-health');
    }

    /** POST /api/v1/ng/admin/provider-health/rollup · operationId: nigerianService_adminRunHealthRollup · requires bearer JWT (tenant scoping server-side via RLS) */
    public function nigerianService_adminRunHealthRollup(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/ng/admin/provider-health/rollup', body: $body);
    }

    /** GET /api/v1/ng/admin/providers/airalo · operationId: nigerianService_adminGetAiraloConfig · requires bearer JWT (tenant scoping server-side via RLS) */
    public function nigerianService_adminGetAiraloConfig(): mixed
    {
        return $this->client->request('GET', '/api/v1/ng/admin/providers/airalo');
    }

    /** PUT /api/v1/ng/admin/providers/airalo · operationId: nigerianService_adminSaveAiraloConfig · requires bearer JWT (tenant scoping server-side via RLS) */
    public function nigerianService_adminSaveAiraloConfig(array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/ng/admin/providers/airalo', body: $body);
    }

    /** POST /api/v1/ng/admin/providers/airalo/test · operationId: nigerianService_adminTestAiralo · requires bearer JWT (tenant scoping server-side via RLS) */
    public function nigerianService_adminTestAiralo(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/ng/admin/providers/airalo/test', body: $body);
    }

    /** GET /api/v1/ng/admin/providers/gds · operationId: nigerianService_adminGetGdsConfig · requires bearer JWT (tenant scoping server-side via RLS) */
    public function nigerianService_adminGetGdsConfig(): mixed
    {
        return $this->client->request('GET', '/api/v1/ng/admin/providers/gds');
    }

    /** PUT /api/v1/ng/admin/providers/gds · operationId: nigerianService_adminSaveGdsConfig · requires bearer JWT (tenant scoping server-side via RLS) */
    public function nigerianService_adminSaveGdsConfig(array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/ng/admin/providers/gds', body: $body);
    }

    /** POST /api/v1/ng/admin/providers/gds/test · operationId: nigerianService_adminTestGds · requires bearer JWT (tenant scoping server-side via RLS) */
    public function nigerianService_adminTestGds(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/ng/admin/providers/gds/test', body: $body);
    }

    /** GET /api/v1/ng/admin/providers/herosms · operationId: nigerianService_adminGetHerosmsConfig · requires bearer JWT (tenant scoping server-side via RLS) */
    public function nigerianService_adminGetHerosmsConfig(): mixed
    {
        return $this->client->request('GET', '/api/v1/ng/admin/providers/herosms');
    }

    /** PUT /api/v1/ng/admin/providers/herosms · operationId: nigerianService_adminSaveHerosmsConfig · requires bearer JWT (tenant scoping server-side via RLS) */
    public function nigerianService_adminSaveHerosmsConfig(array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/ng/admin/providers/herosms', body: $body);
    }

    /** POST /api/v1/ng/admin/providers/herosms/test · operationId: nigerianService_adminTestHerosms · requires bearer JWT (tenant scoping server-side via RLS) */
    public function nigerianService_adminTestHerosms(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/ng/admin/providers/herosms/test', body: $body);
    }

    /** GET /api/v1/ng/admin/providers/reloadly · operationId: nigerianService_adminGetReloadlyConfig · requires bearer JWT (tenant scoping server-side via RLS) */
    public function nigerianService_adminGetReloadlyConfig(): mixed
    {
        return $this->client->request('GET', '/api/v1/ng/admin/providers/reloadly');
    }

    /** PUT /api/v1/ng/admin/providers/reloadly · operationId: nigerianService_adminSaveReloadlyConfig · requires bearer JWT (tenant scoping server-side via RLS) */
    public function nigerianService_adminSaveReloadlyConfig(array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/ng/admin/providers/reloadly', body: $body);
    }

    /** POST /api/v1/ng/admin/providers/reloadly/test · operationId: nigerianService_adminTestReloadly · requires bearer JWT (tenant scoping server-side via RLS) */
    public function nigerianService_adminTestReloadly(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/ng/admin/providers/reloadly/test', body: $body);
    }

    /** GET /api/v1/ng/admin/providers/truphone · operationId: nigerianService_adminGetTruphoneConfig · requires bearer JWT (tenant scoping server-side via RLS) */
    public function nigerianService_adminGetTruphoneConfig(): mixed
    {
        return $this->client->request('GET', '/api/v1/ng/admin/providers/truphone');
    }

    /** PUT /api/v1/ng/admin/providers/truphone · operationId: nigerianService_adminSaveTruphoneConfig · requires bearer JWT (tenant scoping server-side via RLS) */
    public function nigerianService_adminSaveTruphoneConfig(array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/ng/admin/providers/truphone', body: $body);
    }

    /** POST /api/v1/ng/admin/providers/truphone/test · operationId: nigerianService_adminTestTruphone · requires bearer JWT (tenant scoping server-side via RLS) */
    public function nigerianService_adminTestTruphone(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/ng/admin/providers/truphone/test', body: $body);
    }

    /** GET /api/v1/ng/admin/providers/twilio · operationId: nigerianService_adminGetTwilioConfig · requires bearer JWT (tenant scoping server-side via RLS) */
    public function nigerianService_adminGetTwilioConfig(): mixed
    {
        return $this->client->request('GET', '/api/v1/ng/admin/providers/twilio');
    }

    /** PUT /api/v1/ng/admin/providers/twilio · operationId: nigerianService_adminSaveTwilioConfig · requires bearer JWT (tenant scoping server-side via RLS) */
    public function nigerianService_adminSaveTwilioConfig(array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/ng/admin/providers/twilio', body: $body);
    }

    /** POST /api/v1/ng/admin/providers/twilio/test · operationId: nigerianService_adminTestTwilio · requires bearer JWT (tenant scoping server-side via RLS) */
    public function nigerianService_adminTestTwilio(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/ng/admin/providers/twilio/test', body: $body);
    }

    /** GET /api/v1/ng/admin/providers/vonage · operationId: nigerianService_adminGetVonageConfig · requires bearer JWT (tenant scoping server-side via RLS) */
    public function nigerianService_adminGetVonageConfig(): mixed
    {
        return $this->client->request('GET', '/api/v1/ng/admin/providers/vonage');
    }

    /** PUT /api/v1/ng/admin/providers/vonage · operationId: nigerianService_adminSaveVonageConfig · requires bearer JWT (tenant scoping server-side via RLS) */
    public function nigerianService_adminSaveVonageConfig(array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/ng/admin/providers/vonage', body: $body);
    }

    /** POST /api/v1/ng/admin/providers/vonage/test · operationId: nigerianService_adminTestVonage · requires bearer JWT (tenant scoping server-side via RLS) */
    public function nigerianService_adminTestVonage(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/ng/admin/providers/vonage/test', body: $body);
    }

    /** GET /api/v1/ng/admin/providers/vtpass · operationId: nigerianService_adminGetVtpassConfig · requires bearer JWT (tenant scoping server-side via RLS) */
    public function nigerianService_adminGetVtpassConfig(): mixed
    {
        return $this->client->request('GET', '/api/v1/ng/admin/providers/vtpass');
    }

    /** PUT /api/v1/ng/admin/providers/vtpass · operationId: nigerianService_adminSaveVtpassConfig · requires bearer JWT (tenant scoping server-side via RLS) */
    public function nigerianService_adminSaveVtpassConfig(array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/ng/admin/providers/vtpass', body: $body);
    }

    /** POST /api/v1/ng/admin/providers/vtpass/test · operationId: nigerianService_adminTestVtpass · requires bearer JWT (tenant scoping server-side via RLS) */
    public function nigerianService_adminTestVtpass(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/ng/admin/providers/vtpass/test', body: $body);
    }

    /** GET /api/v1/ng/admin/providers/vtpass/variations · operationId: nigerianService_adminVtpassVariations · requires bearer JWT (tenant scoping server-side via RLS) */
    public function nigerianService_adminVtpassVariations(): mixed
    {
        return $this->client->request('GET', '/api/v1/ng/admin/providers/vtpass/variations');
    }

    /** GET /api/v1/ng/admin/reconciliation · operationId: nigerianService_adminReconciliationDashboard · requires bearer JWT (tenant scoping server-side via RLS) */
    public function nigerianService_adminReconciliationDashboard(): mixed
    {
        return $this->client->request('GET', '/api/v1/ng/admin/reconciliation');
    }

    /** POST /api/v1/ng/admin/reconciliation/run · operationId: nigerianService_adminRunReconciliation · requires bearer JWT (tenant scoping server-side via RLS) */
    public function nigerianService_adminRunReconciliation(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/ng/admin/reconciliation/run', body: $body);
    }

    /** GET /api/v1/ng/admin/services · operationId: nigerianService_adminListCatalog · requires bearer JWT (tenant scoping server-side via RLS) */
    public function nigerianService_adminListCatalog(): mixed
    {
        return $this->client->request('GET', '/api/v1/ng/admin/services');
    }

    /** PUT /api/v1/ng/admin/services · operationId: nigerianService_adminUpsertCatalog · requires bearer JWT (tenant scoping server-side via RLS) */
    public function nigerianService_adminUpsertCatalog(array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/ng/admin/services', body: $body);
    }

    /** GET /api/v1/ng/admin/usage · operationId: nigerianService_adminUsage · requires bearer JWT (tenant scoping server-side via RLS) */
    public function nigerianService_adminUsage(): mixed
    {
        return $this->client->request('GET', '/api/v1/ng/admin/usage');
    }

    /** GET /api/v1/ng/flights/admin/bookings · operationId: flightBooking_adminListBookings · requires bearer JWT (tenant scoping server-side via RLS) */
    public function flightBooking_adminListBookings(): mixed
    {
        return $this->client->request('GET', '/api/v1/ng/flights/admin/bookings');
    }

    /** GET /api/v1/ng/flights/airlines · operationId: flightBooking_listAirlines · requires bearer JWT (tenant scoping server-side via RLS) */
    public function flightBooking_listAirlines(): mixed
    {
        return $this->client->request('GET', '/api/v1/ng/flights/airlines');
    }

    /** GET /api/v1/ng/flights/bookings · operationId: flightBooking_listMyBookings · requires bearer JWT (tenant scoping server-side via RLS) */
    public function flightBooking_listMyBookings(): mixed
    {
        return $this->client->request('GET', '/api/v1/ng/flights/bookings');
    }

    /** POST /api/v1/ng/flights/bookings · operationId: flightBooking_createBooking · requires bearer JWT (tenant scoping server-side via RLS) */
    public function flightBooking_createBooking(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/ng/flights/bookings', body: $body);
    }

    /** GET /api/v1/ng/flights/bookings/{id} · operationId: flightBooking_getBooking · requires bearer JWT (tenant scoping server-side via RLS) */
    public function flightBooking_getBooking(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/ng/flights/bookings/{id}', ['id' => $id]);
    }

    /** POST /api/v1/ng/flights/bookings/{id}/cancel · operationId: flightBooking_cancelBooking · requires bearer JWT (tenant scoping server-side via RLS) */
    public function flightBooking_cancelBooking(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/ng/flights/bookings/{id}/cancel', ['id' => $id], body: $body);
    }

    /** POST /api/v1/ng/flights/bookings/{id}/confirm · operationId: flightBooking_confirmBooking · requires bearer JWT (tenant scoping server-side via RLS) */
    public function flightBooking_confirmBooking(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/ng/flights/bookings/{id}/confirm', ['id' => $id], body: $body);
    }

    /** POST /api/v1/ng/flights/bookings/{id}/pay · operationId: flightBooking_payBooking · requires bearer JWT (tenant scoping server-side via RLS) */
    public function flightBooking_payBooking(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/ng/flights/bookings/{id}/pay', ['id' => $id], body: $body);
    }

    /** GET /api/v1/ng/flights/search · operationId: flightBooking_searchFlights · requires bearer JWT (tenant scoping server-side via RLS) */
    public function flightBooking_searchFlights(): mixed
    {
        return $this->client->request('GET', '/api/v1/ng/flights/search');
    }

    /** GET /api/v1/ng/orders · operationId: nigerianService_listMyOrders · requires bearer JWT (tenant scoping server-side via RLS) */
    public function nigerianService_listMyOrders(): mixed
    {
        return $this->client->request('GET', '/api/v1/ng/orders');
    }

    /** POST /api/v1/ng/orders/{id}/assign-number · operationId: nigerianService_assignNumber · requires bearer JWT (tenant scoping server-side via RLS) */
    public function nigerianService_assignNumber(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/ng/orders/{id}/assign-number', ['id' => $id], body: $body);
    }

    /** GET /api/v1/ng/orders/{id}/esim/instructions · operationId: nigerianService_esimInstructions · requires bearer JWT (tenant scoping server-side via RLS) */
    public function nigerianService_esimInstructions(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/ng/orders/{id}/esim/instructions', ['id' => $id]);
    }

    /** GET /api/v1/ng/orders/{id}/esim/usage · operationId: nigerianService_esimUsage · requires bearer JWT (tenant scoping server-side via RLS) */
    public function nigerianService_esimUsage(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/ng/orders/{id}/esim/usage', ['id' => $id]);
    }

    /** GET /api/v1/ng/orders/{id}/logs · operationId: nigerianService_orderLogs · requires bearer JWT (tenant scoping server-side via RLS) */
    public function nigerianService_orderLogs(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/ng/orders/{id}/logs', ['id' => $id]);
    }

    /** POST /api/v1/ng/orders/{id}/payment/confirm · operationId: nigerianService_confirmGatewayPayment · requires bearer JWT (tenant scoping server-side via RLS) */
    public function nigerianService_confirmGatewayPayment(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/ng/orders/{id}/payment/confirm', ['id' => $id], body: $body);
    }

    /** POST /api/v1/ng/orders/{id}/payment/resume · operationId: nigerianService_resumeGatewayService · requires bearer JWT (tenant scoping server-side via RLS) */
    public function nigerianService_resumeGatewayService(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/ng/orders/{id}/payment/resume', ['id' => $id], body: $body);
    }

    /** POST /api/v1/ng/orders/{id}/poll · operationId: nigerianService_pollStatus · requires bearer JWT (tenant scoping server-side via RLS) */
    public function nigerianService_pollStatus(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/ng/orders/{id}/poll', ['id' => $id], body: $body);
    }

    /** POST /api/v1/ng/orders/{id}/release-number · operationId: nigerianService_releaseNumber · requires bearer JWT (tenant scoping server-side via RLS) */
    public function nigerianService_releaseNumber(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/ng/orders/{id}/release-number', ['id' => $id], body: $body);
    }

    /** POST /api/v1/ng/orders/{id}/renew-number · operationId: nigerianService_renewNumber · requires bearer JWT (tenant scoping server-side via RLS) */
    public function nigerianService_renewNumber(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/ng/orders/{id}/renew-number', ['id' => $id], body: $body);
    }

    /** POST /api/v1/ng/orders/{id}/resume-number · operationId: nigerianService_resumeNumber · requires bearer JWT (tenant scoping server-side via RLS) */
    public function nigerianService_resumeNumber(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/ng/orders/{id}/resume-number', ['id' => $id], body: $body);
    }

    /** POST /api/v1/ng/orders/{id}/suspend-number · operationId: nigerianService_suspendNumber · requires bearer JWT (tenant scoping server-side via RLS) */
    public function nigerianService_suspendNumber(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/ng/orders/{id}/suspend-number', ['id' => $id], body: $body);
    }

    /** POST /api/v1/ng/orders/{id}/top-up · operationId: nigerianService_topUpResource · requires bearer JWT (tenant scoping server-side via RLS) */
    public function nigerianService_topUpResource(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/ng/orders/{id}/top-up', ['id' => $id], body: $body);
    }

    /** POST /api/v1/ng/orders/{id}/verify-otp · operationId: nigerianService_verifyOtp · requires bearer JWT (tenant scoping server-side via RLS) */
    public function nigerianService_verifyOtp(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/ng/orders/{id}/verify-otp', ['id' => $id], body: $body);
    }

    /** GET /api/v1/ng/services · operationId: nigerianService_listCatalog · requires bearer JWT (tenant scoping server-side via RLS) */
    public function nigerianService_listCatalog(): mixed
    {
        return $this->client->request('GET', '/api/v1/ng/services');
    }

    /** GET /api/v1/ng/services/esim/packages · operationId: nigerianService_listEsimPackages · requires bearer JWT (tenant scoping server-side via RLS) */
    public function nigerianService_listEsimPackages(): mixed
    {
        return $this->client->request('GET', '/api/v1/ng/services/esim/packages');
    }

    /** POST /api/v1/ng/services/gateway-checkout · operationId: nigerianService_gatewayCheckout · requires bearer JWT (tenant scoping server-side via RLS) */
    public function nigerianService_gatewayCheckout(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/ng/services/gateway-checkout', body: $body);
    }

    /** GET /api/v1/ng/services/phone-numbers/search · operationId: nigerianService_searchPhoneNumbers · requires bearer JWT (tenant scoping server-side via RLS) */
    public function nigerianService_searchPhoneNumbers(): mixed
    {
        return $this->client->request('GET', '/api/v1/ng/services/phone-numbers/search');
    }

    /** POST /api/v1/ng/services/purchase · operationId: nigerianService_purchase · requires bearer JWT (tenant scoping server-side via RLS) */
    public function nigerianService_purchase(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/ng/services/purchase', body: $body);
    }

    /** POST /api/v1/ng/services/quote · operationId: nigerianService_quote · requires bearer JWT (tenant scoping server-side via RLS) */
    public function nigerianService_quote(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/ng/services/quote', body: $body);
    }

    /** POST /api/v1/ng/services/vtpass/verify · operationId: nigerianService_verifyVtpassDestination · requires bearer JWT (tenant scoping server-side via RLS) */
    public function nigerianService_verifyVtpassDestination(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/ng/services/vtpass/verify', body: $body);
    }

    /** POST /api/v1/ng/webhooks/{provider} · operationId: nigerianService_providerWebhook · requires bearer JWT (tenant scoping server-side via RLS) */
    public function nigerianService_providerWebhook(string $provider, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/ng/webhooks/{provider}', ['provider' => $provider], body: $body);
    }

    /** GET /api/v1/notification-center/inbox · operationId: notificationCenter_inbox · requires bearer JWT (tenant scoping server-side via RLS) */
    public function notificationCenter_inbox(): mixed
    {
        return $this->client->request('GET', '/api/v1/notification-center/inbox');
    }

    /** POST /api/v1/notification-center/inbox/{notificationId}/read · operationId: notificationCenter_markRead · requires bearer JWT (tenant scoping server-side via RLS) */
    public function notificationCenter_markRead(string $notificationId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/notification-center/inbox/{notificationId}/read', ['notificationId' => $notificationId], body: $body);
    }

    /** GET /api/v1/notification-center/templates · operationId: notificationCenter_listTemplates · requires bearer JWT (tenant scoping server-side via RLS) */
    public function notificationCenter_listTemplates(): mixed
    {
        return $this->client->request('GET', '/api/v1/notification-center/templates');
    }

    /** POST /api/v1/notification-center/templates · operationId: notificationCenter_createTemplate · requires bearer JWT (tenant scoping server-side via RLS) */
    public function notificationCenter_createTemplate(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/notification-center/templates', body: $body);
    }

    /** GET /api/v1/notification-center/timeline/{entityType}/{entityId} · operationId: notificationCenter_timeline · requires bearer JWT (tenant scoping server-side via RLS) */
    public function notificationCenter_timeline(string $entityType, string $entityId): mixed
    {
        return $this->client->request('GET', '/api/v1/notification-center/timeline/{entityType}/{entityId}', ['entityType' => $entityType, 'entityId' => $entityId]);
    }

    /** POST /api/v1/notification-center/timeline/{entityType}/{entityId} · operationId: notificationCenter_appendTimeline · requires bearer JWT (tenant scoping server-side via RLS) */
    public function notificationCenter_appendTimeline(string $entityType, string $entityId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/notification-center/timeline/{entityType}/{entityId}', ['entityType' => $entityType, 'entityId' => $entityId], body: $body);
    }

    /** GET /api/v1/notifications · operationId: notification_getMyNotifications · requires bearer JWT (tenant scoping server-side via RLS) */
    public function notification_getMyNotifications(): mixed
    {
        return $this->client->request('GET', '/api/v1/notifications');
    }

    /** DELETE /api/v1/notifications/{id} · operationId: notification_deleteNotification · requires bearer JWT (tenant scoping server-side via RLS) */
    public function notification_deleteNotification(string $id): mixed
    {
        return $this->client->request('DELETE', '/api/v1/notifications/{id}', ['id' => $id]);
    }

    /** POST /api/v1/notifications/{id}/archive · operationId: notification_archive · requires bearer JWT (tenant scoping server-side via RLS) */
    public function notification_archive(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/notifications/{id}/archive', ['id' => $id], body: $body);
    }

    /** POST /api/v1/notifications/{id}/read · operationId: notification_markRead_2 · requires bearer JWT (tenant scoping server-side via RLS) */
    public function notification_markRead_2(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/notifications/{id}/read', ['id' => $id], body: $body);
    }

    /** PUT /api/v1/notifications/{id}/read · operationId: notification_markRead · requires bearer JWT (tenant scoping server-side via RLS) */
    public function notification_markRead(string $id, array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/notifications/{id}/read', ['id' => $id], body: $body);
    }

    /** POST /api/v1/notifications/{id}/unarchive · operationId: notification_unarchive · requires bearer JWT (tenant scoping server-side via RLS) */
    public function notification_unarchive(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/notifications/{id}/unarchive', ['id' => $id], body: $body);
    }

    /** POST /api/v1/notifications/archive-all · operationId: notification_archiveAll · requires bearer JWT (tenant scoping server-side via RLS) */
    public function notification_archiveAll(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/notifications/archive-all', body: $body);
    }

    /** GET /api/v1/notifications/history · operationId: notification_history · requires bearer JWT (tenant scoping server-side via RLS) */
    public function notification_history(): mixed
    {
        return $this->client->request('GET', '/api/v1/notifications/history');
    }

    /** GET /api/v1/notifications/preferences · operationId: notification_getPreferences · requires bearer JWT (tenant scoping server-side via RLS) */
    public function notification_getPreferences(): mixed
    {
        return $this->client->request('GET', '/api/v1/notifications/preferences');
    }

    /** PUT /api/v1/notifications/preferences · operationId: notification_updatePreference · requires bearer JWT (tenant scoping server-side via RLS) */
    public function notification_updatePreference(array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/notifications/preferences', body: $body);
    }

    /** GET /api/v1/notifications/push/public-key · operationId: notification_getPushPublicKey · requires bearer JWT (tenant scoping server-side via RLS) */
    public function notification_getPushPublicKey(): mixed
    {
        return $this->client->request('GET', '/api/v1/notifications/push/public-key');
    }

    /** POST /api/v1/notifications/push/subscribe · operationId: notification_registerPushSubscription · requires bearer JWT (tenant scoping server-side via RLS) */
    public function notification_registerPushSubscription(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/notifications/push/subscribe', body: $body);
    }

    /** GET /api/v1/notifications/push/subscriptions · operationId: notification_listPushSubscriptions · requires bearer JWT (tenant scoping server-side via RLS) */
    public function notification_listPushSubscriptions(): mixed
    {
        return $this->client->request('GET', '/api/v1/notifications/push/subscriptions');
    }

    /** DELETE /api/v1/notifications/push/subscriptions/{id} · operationId: notification_removePushSubscription · requires bearer JWT (tenant scoping server-side via RLS) */
    public function notification_removePushSubscription(string $id): mixed
    {
        return $this->client->request('DELETE', '/api/v1/notifications/push/subscriptions/{id}', ['id' => $id]);
    }

    /** POST /api/v1/notifications/push/test · operationId: notification_sendTestPush · requires bearer JWT (tenant scoping server-side via RLS) */
    public function notification_sendTestPush(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/notifications/push/test', body: $body);
    }

    /** POST /api/v1/notifications/read-all · operationId: notification_markAllRead · requires bearer JWT (tenant scoping server-side via RLS) */
    public function notification_markAllRead(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/notifications/read-all', body: $body);
    }

    /** GET /api/v1/observability/anomalies · operationId: observability_anomalies · requires bearer JWT (tenant scoping server-side via RLS) */
    public function observability_anomalies(): mixed
    {
        return $this->client->request('GET', '/api/v1/observability/anomalies');
    }

    /** POST /api/v1/observability/health · operationId: observability_health · requires bearer JWT (tenant scoping server-side via RLS) */
    public function observability_health(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/observability/health', body: $body);
    }

    /** POST /api/v1/observability/logs · operationId: observability_createLog · requires bearer JWT (tenant scoping server-side via RLS) */
    public function observability_createLog(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/observability/logs', body: $body);
    }

    /** GET /api/v1/observability/metrics · operationId: observability_get_metrics · requires bearer JWT (tenant scoping server-side via RLS) */
    public function observability_get_metrics(): mixed
    {
        return $this->client->request('GET', '/api/v1/observability/metrics');
    }

    /** POST /api/v1/observability/metrics · operationId: observability_createMetric · requires bearer JWT (tenant scoping server-side via RLS) */
    public function observability_createMetric(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/observability/metrics', body: $body);
    }

    /** GET /api/v1/observability/summary · operationId: observability_summary · requires bearer JWT (tenant scoping server-side via RLS) */
    public function observability_summary(): mixed
    {
        return $this->client->request('GET', '/api/v1/observability/summary');
    }

    /** GET /api/v1/omnichannel/channels · operationId: omnichannel_listChannels · requires bearer JWT (tenant scoping server-side via RLS) */
    public function omnichannel_listChannels(): mixed
    {
        return $this->client->request('GET', '/api/v1/omnichannel/channels');
    }

    /** POST /api/v1/omnichannel/channels · operationId: omnichannel_createChannel · requires bearer JWT (tenant scoping server-side via RLS) */
    public function omnichannel_createChannel(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/omnichannel/channels', body: $body);
    }

    /** POST /api/v1/omnichannel/channels/{channelId}/inventory-sync · operationId: omnichannel_syncInventory · requires bearer JWT (tenant scoping server-side via RLS) */
    public function omnichannel_syncInventory(string $channelId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/omnichannel/channels/{channelId}/inventory-sync', ['channelId' => $channelId], body: $body);
    }

    /** GET /api/v1/omnichannel/channels/{channelId}/orders · operationId: omnichannel_channelOrders_2 · requires bearer JWT (tenant scoping server-side via RLS) */
    public function omnichannel_channelOrders_2(string $channelId): mixed
    {
        return $this->client->request('GET', '/api/v1/omnichannel/channels/{channelId}/orders', ['channelId' => $channelId]);
    }

    /** GET /api/v1/omnichannel/orders · operationId: omnichannel_channelOrders · requires bearer JWT (tenant scoping server-side via RLS) */
    public function omnichannel_channelOrders(): mixed
    {
        return $this->client->request('GET', '/api/v1/omnichannel/orders');
    }

    /** POST /api/v1/operations/certification/issue · operationId: operations_issueCert · requires bearer JWT (tenant scoping server-side via RLS) */
    public function operations_issueCert(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/operations/certification/issue', body: $body);
    }

    /** GET /api/v1/operations/certification/mine · operationId: operations_myCerts · requires bearer JWT (tenant scoping server-side via RLS) */
    public function operations_myCerts(): mixed
    {
        return $this->client->request('GET', '/api/v1/operations/certification/mine');
    }

    /** GET /api/v1/operations/certification/programs · operationId: operations_listPrograms · requires bearer JWT (tenant scoping server-side via RLS) */
    public function operations_listPrograms(): mixed
    {
        return $this->client->request('GET', '/api/v1/operations/certification/programs');
    }

    /** POST /api/v1/operations/certification/programs · operationId: operations_createProgram · requires bearer JWT (tenant scoping server-side via RLS) */
    public function operations_createProgram(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/operations/certification/programs', body: $body);
    }

    /** GET /api/v1/operations/compliance/checks · operationId: operations_listChecks · requires bearer JWT (tenant scoping server-side via RLS) */
    public function operations_listChecks(): mixed
    {
        return $this->client->request('GET', '/api/v1/operations/compliance/checks');
    }

    /** POST /api/v1/operations/compliance/checks · operationId: operations_createCheck · requires bearer JWT (tenant scoping server-side via RLS) */
    public function operations_createCheck(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/operations/compliance/checks', body: $body);
    }

    /** PUT /api/v1/operations/compliance/checks/{id}/resolve · operationId: operations_resolveCheck · requires bearer JWT (tenant scoping server-side via RLS) */
    public function operations_resolveCheck(string $id, array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/operations/compliance/checks/{id}/resolve', ['id' => $id], body: $body);
    }

    /** GET /api/v1/operations/procurement · operationId: operations_listProcurement · requires bearer JWT (tenant scoping server-side via RLS) */
    public function operations_listProcurement(): mixed
    {
        return $this->client->request('GET', '/api/v1/operations/procurement');
    }

    /** POST /api/v1/operations/procurement · operationId: operations_createProcurement · requires bearer JWT (tenant scoping server-side via RLS) */
    public function operations_createProcurement(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/operations/procurement', body: $body);
    }

    /** GET /api/v1/operations/suppliers · operationId: operations_listSuppliers · requires bearer JWT (tenant scoping server-side via RLS) */
    public function operations_listSuppliers(): mixed
    {
        return $this->client->request('GET', '/api/v1/operations/suppliers');
    }

    /** POST /api/v1/operations/suppliers · operationId: operations_createSupplier · requires bearer JWT (tenant scoping server-side via RLS) */
    public function operations_createSupplier(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/operations/suppliers', body: $body);
    }

    /** GET /api/v1/operations/tax/rules · operationId: operations_listTax · requires bearer JWT (tenant scoping server-side via RLS) */
    public function operations_listTax(): mixed
    {
        return $this->client->request('GET', '/api/v1/operations/tax/rules');
    }

    /** POST /api/v1/operations/tax/rules · operationId: operations_upsertTax · requires bearer JWT (tenant scoping server-side via RLS) */
    public function operations_upsertTax(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/operations/tax/rules', body: $body);
    }

    /** GET /api/v1/orders · operationId: order_listOrders · requires bearer JWT (tenant scoping server-side via RLS) */
    public function order_listOrders(): mixed
    {
        return $this->client->request('GET', '/api/v1/orders');
    }

    /** POST /api/v1/orders · operationId: order_createOrder · requires bearer JWT (tenant scoping server-side via RLS) */
    public function order_createOrder(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/orders', body: $body);
    }

    /** GET /api/v1/orders/{id} · operationId: order_getOrder · requires bearer JWT (tenant scoping server-side via RLS) */
    public function order_getOrder(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/orders/{id}', ['id' => $id]);
    }

    /** POST /api/v1/orders/{id}/cancel · operationId: order_cancelOrder · requires bearer JWT (tenant scoping server-side via RLS) */
    public function order_cancelOrder(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/orders/{id}/cancel', ['id' => $id], body: $body);
    }

    /** POST /api/v1/orders/{id}/confirm-delivery · operationId: order_confirmOrderDelivery · requires bearer JWT (tenant scoping server-side via RLS) */
    public function order_confirmOrderDelivery(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/orders/{id}/confirm-delivery', ['id' => $id], body: $body);
    }

    /** GET /api/v1/orders/{id}/receipt · operationId: order_getOrderReceipt · requires bearer JWT (tenant scoping server-side via RLS) */
    public function order_getOrderReceipt(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/orders/{id}/receipt', ['id' => $id]);
    }

    /** PUT /api/v1/orders/{id}/status · operationId: order_updateOrderStatus · requires bearer JWT (tenant scoping server-side via RLS) */
    public function order_updateOrderStatus(string $id, array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/orders/{id}/status', ['id' => $id], body: $body);
    }

    /** POST /api/v1/organizations/members · operationId: organizationBuilder_addMember · requires bearer JWT (tenant scoping server-side via RLS) */
    public function organizationBuilder_addMember(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/organizations/members', body: $body);
    }

    /** GET /api/v1/organizations/organizations · operationId: organizationBuilder_listOrgs · requires bearer JWT (tenant scoping server-side via RLS) */
    public function organizationBuilder_listOrgs(): mixed
    {
        return $this->client->request('GET', '/api/v1/organizations/organizations');
    }

    /** POST /api/v1/organizations/organizations · operationId: organizationBuilder_createOrg · requires bearer JWT (tenant scoping server-side via RLS) */
    public function organizationBuilder_createOrg(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/organizations/organizations', body: $body);
    }

    /** GET /api/v1/organizations/organizations/{orgId}/members · operationId: organizationBuilder_listMembers · requires bearer JWT (tenant scoping server-side via RLS) */
    public function organizationBuilder_listMembers(string $orgId): mixed
    {
        return $this->client->request('GET', '/api/v1/organizations/organizations/{orgId}/members', ['orgId' => $orgId]);
    }

    /** POST /api/v1/organizations/units · operationId: organizationBuilder_addUnit · requires bearer JWT (tenant scoping server-side via RLS) */
    public function organizationBuilder_addUnit(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/organizations/units', body: $body);
    }

    /** GET /api/v1/pages · operationId: pageBuilder_listPages · public endpoint (no bearer token required) */
    public function pageBuilder_listPages(): mixed
    {
        return $this->client->request('GET', '/api/v1/pages');
    }

    /** POST /api/v1/pages · operationId: pageBuilder_createPage · requires bearer JWT (tenant scoping server-side via RLS) */
    public function pageBuilder_createPage(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/pages', body: $body);
    }

    /** PUT /api/v1/pages/{id}/blocks · operationId: pageBuilder_setBlocks · requires bearer JWT (tenant scoping server-side via RLS) */
    public function pageBuilder_setBlocks(string $id, array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/pages/{id}/blocks', ['id' => $id], body: $body);
    }

    /** PUT /api/v1/pages/{id}/publish · operationId: pageBuilder_publishPage · requires bearer JWT (tenant scoping server-side via RLS) */
    public function pageBuilder_publishPage(string $id, array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/pages/{id}/publish', ['id' => $id], body: $body);
    }

    /** GET /api/v1/pages/{slug} · operationId: pageBuilder_getPage · public endpoint (no bearer token required) */
    public function pageBuilder_getPage(string $slug): mixed
    {
        return $this->client->request('GET', '/api/v1/pages/{slug}', ['slug' => $slug]);
    }

    /** GET /api/v1/partners/certifications · operationId: partnerEcosystem_listCertifications · requires bearer JWT (tenant scoping server-side via RLS) */
    public function partnerEcosystem_listCertifications(): mixed
    {
        return $this->client->request('GET', '/api/v1/partners/certifications');
    }

    /** POST /api/v1/partners/certifications · operationId: partnerEcosystem_certifyPartner · requires bearer JWT (tenant scoping server-side via RLS) */
    public function partnerEcosystem_certifyPartner(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/partners/certifications', body: $body);
    }

    /** GET /api/v1/partners/partners · operationId: partnerEcosystem_listPartners · requires bearer JWT (tenant scoping server-side via RLS) */
    public function partnerEcosystem_listPartners(): mixed
    {
        return $this->client->request('GET', '/api/v1/partners/partners');
    }

    /** POST /api/v1/partners/partners · operationId: partnerEcosystem_createPartner · requires bearer JWT (tenant scoping server-side via RLS) */
    public function partnerEcosystem_createPartner(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/partners/partners', body: $body);
    }

    /** GET /api/v1/payment-intent-engine/attempts · operationId: paymentIntentEngine_listAttempts · requires bearer JWT (tenant scoping server-side via RLS) */
    public function paymentIntentEngine_listAttempts(): mixed
    {
        return $this->client->request('GET', '/api/v1/payment-intent-engine/attempts');
    }

    /** POST /api/v1/payment-intent-engine/attempts · operationId: paymentIntentEngine_recordAttempt · requires bearer JWT (tenant scoping server-side via RLS) */
    public function paymentIntentEngine_recordAttempt(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/payment-intent-engine/attempts', body: $body);
    }

    /** GET /api/v1/payment-intent-engine/currencies · operationId: paymentIntentEngine_listCurrencies · requires bearer JWT (tenant scoping server-side via RLS) */
    public function paymentIntentEngine_listCurrencies(): mixed
    {
        return $this->client->request('GET', '/api/v1/payment-intent-engine/currencies');
    }

    /** POST /api/v1/payment-intent-engine/currencies · operationId: paymentIntentEngine_upsertCurrency · requires bearer JWT (tenant scoping server-side via RLS) */
    public function paymentIntentEngine_upsertCurrency(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/payment-intent-engine/currencies', body: $body);
    }

    /** GET /api/v1/payment-intent-engine/disputes · operationId: paymentIntentEngine_listDisputes · requires bearer JWT (tenant scoping server-side via RLS) */
    public function paymentIntentEngine_listDisputes(): mixed
    {
        return $this->client->request('GET', '/api/v1/payment-intent-engine/disputes');
    }

    /** POST /api/v1/payment-intent-engine/disputes · operationId: paymentIntentEngine_createDispute · requires bearer JWT (tenant scoping server-side via RLS) */
    public function paymentIntentEngine_createDispute(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/payment-intent-engine/disputes', body: $body);
    }

    /** POST /api/v1/payment-intent-engine/disputes/{id}/resolve · operationId: paymentIntentEngine_resolveDispute · requires bearer JWT (tenant scoping server-side via RLS) */
    public function paymentIntentEngine_resolveDispute(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/payment-intent-engine/disputes/{id}/resolve', ['id' => $id], body: $body);
    }

    /** GET /api/v1/payment-intent-engine/geo-rules · operationId: paymentIntentEngine_listGeoRules · requires bearer JWT (tenant scoping server-side via RLS) */
    public function paymentIntentEngine_listGeoRules(): mixed
    {
        return $this->client->request('GET', '/api/v1/payment-intent-engine/geo-rules');
    }

    /** POST /api/v1/payment-intent-engine/geo-rules · operationId: paymentIntentEngine_createGeoRule · requires bearer JWT (tenant scoping server-side via RLS) */
    public function paymentIntentEngine_createGeoRule(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/payment-intent-engine/geo-rules', body: $body);
    }

    /** GET /api/v1/payment-intent-engine/health · operationId: paymentIntentEngine_listHealth · requires bearer JWT (tenant scoping server-side via RLS) */
    public function paymentIntentEngine_listHealth(): mixed
    {
        return $this->client->request('GET', '/api/v1/payment-intent-engine/health');
    }

    /** POST /api/v1/payment-intent-engine/health · operationId: paymentIntentEngine_recordHealth · requires bearer JWT (tenant scoping server-side via RLS) */
    public function paymentIntentEngine_recordHealth(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/payment-intent-engine/health', body: $body);
    }

    /** GET /api/v1/payment-intent-engine/intents · operationId: paymentIntentEngine_listIntents · requires bearer JWT (tenant scoping server-side via RLS) */
    public function paymentIntentEngine_listIntents(): mixed
    {
        return $this->client->request('GET', '/api/v1/payment-intent-engine/intents');
    }

    /** POST /api/v1/payment-intent-engine/intents · operationId: paymentIntentEngine_createIntent · requires bearer JWT (tenant scoping server-side via RLS) */
    public function paymentIntentEngine_createIntent(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/payment-intent-engine/intents', body: $body);
    }

    /** POST /api/v1/payment-intent-engine/intents/{id}/confirm · operationId: paymentExecution_confirmIntent · requires bearer JWT (tenant scoping server-side via RLS) */
    public function paymentExecution_confirmIntent(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/payment-intent-engine/intents/{id}/confirm', ['id' => $id], body: $body);
    }

    /** POST /api/v1/payment-intent-engine/intents/{id}/execute · operationId: paymentExecution_executeIntent · requires bearer JWT (tenant scoping server-side via RLS) */
    public function paymentExecution_executeIntent(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/payment-intent-engine/intents/{id}/execute', ['id' => $id], body: $body);
    }

    /** POST /api/v1/payment-intent-engine/intents/{id}/provider · operationId: paymentIntentEngine_selectProvider · requires bearer JWT (tenant scoping server-side via RLS) */
    public function paymentIntentEngine_selectProvider(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/payment-intent-engine/intents/{id}/provider', ['id' => $id], body: $body);
    }

    /** PATCH /api/v1/payment-intent-engine/intents/{id}/status · operationId: paymentIntentEngine_updateStatus · requires bearer JWT (tenant scoping server-side via RLS) */
    public function paymentIntentEngine_updateStatus(string $id, array $body): mixed
    {
        return $this->client->request('PATCH', '/api/v1/payment-intent-engine/intents/{id}/status', ['id' => $id], body: $body);
    }

    /** GET /api/v1/payment-intent-engine/providers · operationId: paymentIntentEngine_listProviders · requires bearer JWT (tenant scoping server-side via RLS) */
    public function paymentIntentEngine_listProviders(): mixed
    {
        return $this->client->request('GET', '/api/v1/payment-intent-engine/providers');
    }

    /** POST /api/v1/payment-intent-engine/providers · operationId: paymentIntentEngine_upsertProvider · requires bearer JWT (tenant scoping server-side via RLS) */
    public function paymentIntentEngine_upsertProvider(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/payment-intent-engine/providers', body: $body);
    }

    /** GET /api/v1/payment-intent-engine/providers/execution · operationId: paymentExecution_executionModes · requires bearer JWT (tenant scoping server-side via RLS) */
    public function paymentExecution_executionModes(): mixed
    {
        return $this->client->request('GET', '/api/v1/payment-intent-engine/providers/execution');
    }

    /** POST /api/v1/payment-intent-engine/providers/sync · operationId: paymentExecution_syncProviders · requires bearer JWT (tenant scoping server-side via RLS) */
    public function paymentExecution_syncProviders(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/payment-intent-engine/providers/sync', body: $body);
    }

    /** GET /api/v1/payment-intent-engine/reconciliation · operationId: paymentIntentEngine_listReconciliations · requires bearer JWT (tenant scoping server-side via RLS) */
    public function paymentIntentEngine_listReconciliations(): mixed
    {
        return $this->client->request('GET', '/api/v1/payment-intent-engine/reconciliation');
    }

    /** POST /api/v1/payment-intent-engine/reconciliation · operationId: paymentIntentEngine_createReconciliation · requires bearer JWT (tenant scoping server-side via RLS) */
    public function paymentIntentEngine_createReconciliation(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/payment-intent-engine/reconciliation', body: $body);
    }

    /** GET /api/v1/payment-intent-engine/reconciliation-cases · operationId: paymentIntentEngine_listReconCases · requires bearer JWT (tenant scoping server-side via RLS) */
    public function paymentIntentEngine_listReconCases(): mixed
    {
        return $this->client->request('GET', '/api/v1/payment-intent-engine/reconciliation-cases');
    }

    /** POST /api/v1/payment-intent-engine/reconciliation-cases · operationId: paymentIntentEngine_createReconCase · requires bearer JWT (tenant scoping server-side via RLS) */
    public function paymentIntentEngine_createReconCase(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/payment-intent-engine/reconciliation-cases', body: $body);
    }

    /** POST /api/v1/payment-intent-engine/reconciliation-cases/{id}/resolve · operationId: paymentIntentEngine_resolveReconCase · requires bearer JWT (tenant scoping server-side via RLS) */
    public function paymentIntentEngine_resolveReconCase(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/payment-intent-engine/reconciliation-cases/{id}/resolve', ['id' => $id], body: $body);
    }

    /** GET /api/v1/payment-intent-engine/webhooks · operationId: paymentIntentEngine_listWebhooks · requires bearer JWT (tenant scoping server-side via RLS) */
    public function paymentIntentEngine_listWebhooks(): mixed
    {
        return $this->client->request('GET', '/api/v1/payment-intent-engine/webhooks');
    }

    /** POST /api/v1/payment-intent-engine/webhooks · operationId: paymentIntentEngine_ingestWebhook · requires bearer JWT (tenant scoping server-side via RLS) */
    public function paymentIntentEngine_ingestWebhook(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/payment-intent-engine/webhooks', body: $body);
    }

    /** POST /api/v1/payment-intent-engine/webhooks/{id}/processed · operationId: paymentIntentEngine_markWebhookProcessed · requires bearer JWT (tenant scoping server-side via RLS) */
    public function paymentIntentEngine_markWebhookProcessed(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/payment-intent-engine/webhooks/{id}/processed', ['id' => $id], body: $body);
    }

    /** GET /api/v1/payment-intent-engine/webhooks/{provider} · operationId: paymentExecution_engineWebhook_2 · requires bearer JWT (tenant scoping server-side via RLS) */
    public function paymentExecution_engineWebhook_2(string $provider): mixed
    {
        return $this->client->request('GET', '/api/v1/payment-intent-engine/webhooks/{provider}', ['provider' => $provider]);
    }

    /** POST /api/v1/payment-intent-engine/webhooks/{provider} · operationId: paymentExecution_engineWebhook · requires bearer JWT (tenant scoping server-side via RLS) */
    public function paymentExecution_engineWebhook(string $provider, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/payment-intent-engine/webhooks/{provider}', ['provider' => $provider], body: $body);
    }

    /** GET /api/v1/payments/gateways · operationId: payment_listConfiguredGateways · public endpoint (no bearer token required) */
    public function payment_listConfiguredGateways(): mixed
    {
        return $this->client->request('GET', '/api/v1/payments/gateways');
    }

    /** POST /api/v1/payments/initialize · operationId: payment_initializePayment · requires bearer JWT (tenant scoping server-side via RLS) */
    public function payment_initializePayment(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/payments/initialize', body: $body);
    }

    /** GET /api/v1/payments/transactions · operationId: payment_myTransactions · requires bearer JWT (tenant scoping server-side via RLS) */
    public function payment_myTransactions(): mixed
    {
        return $this->client->request('GET', '/api/v1/payments/transactions');
    }

    /** GET /api/v1/payments/verify · operationId: payment_verifyPayment · requires bearer JWT (tenant scoping server-side via RLS) */
    public function payment_verifyPayment(): mixed
    {
        return $this->client->request('GET', '/api/v1/payments/verify');
    }

    /** GET /api/v1/payments/webhook/{gateway} · operationId: payment_webhook_2 · public endpoint (no bearer token required) */
    public function payment_webhook_2(string $gateway): mixed
    {
        return $this->client->request('GET', '/api/v1/payments/webhook/{gateway}', ['gateway' => $gateway]);
    }

    /** POST /api/v1/payments/webhook/{gateway} · operationId: payment_webhook · public endpoint (no bearer token required) */
    public function payment_webhook(string $gateway, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/payments/webhook/{gateway}', ['gateway' => $gateway], body: $body);
    }

    /** GET /api/v1/pharmacy · operationId: pharmacy_getHealthcareOverview · public endpoint (no bearer token required) */
    public function pharmacy_getHealthcareOverview(): mixed
    {
        return $this->client->request('GET', '/api/v1/pharmacy');
    }

    /** GET /api/v1/pharmacy/admin/audit/access · operationId: pharmacy_adminAccessLogs · requires bearer JWT (tenant scoping server-side via RLS) */
    public function pharmacy_adminAccessLogs(): mixed
    {
        return $this->client->request('GET', '/api/v1/pharmacy/admin/audit/access');
    }

    /** GET /api/v1/pharmacy/admin/audit/decisions · operationId: pharmacy_adminReviewDecisions · requires bearer JWT (tenant scoping server-side via RLS) */
    public function pharmacy_adminReviewDecisions(): mixed
    {
        return $this->client->request('GET', '/api/v1/pharmacy/admin/audit/decisions');
    }

    /** GET /api/v1/pharmacy/admin/audit/verify · operationId: pharmacy_adminVerifyAuditChain · requires bearer JWT (tenant scoping server-side via RLS) */
    public function pharmacy_adminVerifyAuditChain(): mixed
    {
        return $this->client->request('GET', '/api/v1/pharmacy/admin/audit/verify');
    }

    /** POST /api/v1/pharmacy/admin/credentials/{credentialId}/review · operationId: pharmacy_adminReviewCredential · requires bearer JWT (tenant scoping server-side via RLS) */
    public function pharmacy_adminReviewCredential(string $credentialId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/pharmacy/admin/credentials/{credentialId}/review', ['credentialId' => $credentialId], body: $body);
    }

    /** GET /api/v1/pharmacy/admin/expiring-credentials · operationId: pharmacy_adminExpiringCredentials · requires bearer JWT (tenant scoping server-side via RLS) */
    public function pharmacy_adminExpiringCredentials(): mixed
    {
        return $this->client->request('GET', '/api/v1/pharmacy/admin/expiring-credentials');
    }

    /** GET /api/v1/pharmacy/admin/incidents · operationId: pharmacy_adminListIncidents · requires bearer JWT (tenant scoping server-side via RLS) */
    public function pharmacy_adminListIncidents(): mixed
    {
        return $this->client->request('GET', '/api/v1/pharmacy/admin/incidents');
    }

    /** GET /api/v1/pharmacy/admin/incidents/{ref} · operationId: pharmacy_adminGetIncident · requires bearer JWT (tenant scoping server-side via RLS) */
    public function pharmacy_adminGetIncident(string $ref): mixed
    {
        return $this->client->request('GET', '/api/v1/pharmacy/admin/incidents/{ref}', ['ref' => $ref]);
    }

    /** POST /api/v1/pharmacy/admin/incidents/{ref}/action · operationId: pharmacy_adminActOnIncident · requires bearer JWT (tenant scoping server-side via RLS) */
    public function pharmacy_adminActOnIncident(string $ref, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/pharmacy/admin/incidents/{ref}/action', ['ref' => $ref], body: $body);
    }

    /** GET /api/v1/pharmacy/admin/incidents/stats · operationId: pharmacy_adminIncidentStats · requires bearer JWT (tenant scoping server-side via RLS) */
    public function pharmacy_adminIncidentStats(): mixed
    {
        return $this->client->request('GET', '/api/v1/pharmacy/admin/incidents/stats');
    }

    /** GET /api/v1/pharmacy/admin/medicines · operationId: pharmacy_adminListMedicines · requires bearer JWT (tenant scoping server-side via RLS) */
    public function pharmacy_adminListMedicines(): mixed
    {
        return $this->client->request('GET', '/api/v1/pharmacy/admin/medicines');
    }

    /** POST /api/v1/pharmacy/admin/medicines/{medicineId}/review · operationId: pharmacy_adminReviewMedicine · requires bearer JWT (tenant scoping server-side via RLS) */
    public function pharmacy_adminReviewMedicine(string $medicineId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/pharmacy/admin/medicines/{medicineId}/review', ['medicineId' => $medicineId], body: $body);
    }

    /** GET /api/v1/pharmacy/admin/providers · operationId: pharmacy_adminListProviders · requires bearer JWT (tenant scoping server-side via RLS) */
    public function pharmacy_adminListProviders(): mixed
    {
        return $this->client->request('GET', '/api/v1/pharmacy/admin/providers');
    }

    /** POST /api/v1/pharmacy/admin/providers/{providerId}/review · operationId: pharmacy_adminReviewProvider · requires bearer JWT (tenant scoping server-side via RLS) */
    public function pharmacy_adminReviewProvider(string $providerId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/pharmacy/admin/providers/{providerId}/review', ['providerId' => $providerId], body: $body);
    }

    /** GET /api/v1/pharmacy/admin/regions · operationId: pharmacy_adminListRegions · requires bearer JWT (tenant scoping server-side via RLS) */
    public function pharmacy_adminListRegions(): mixed
    {
        return $this->client->request('GET', '/api/v1/pharmacy/admin/regions');
    }

    /** PUT /api/v1/pharmacy/admin/regions · operationId: pharmacy_adminUpsertRegion · requires bearer JWT (tenant scoping server-side via RLS) */
    public function pharmacy_adminUpsertRegion(array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/pharmacy/admin/regions', body: $body);
    }

    /** POST /api/v1/pharmacy/admin/regions/{countryCode}/suspend · operationId: pharmacy_adminSuspendRegion · requires bearer JWT (tenant scoping server-side via RLS) */
    public function pharmacy_adminSuspendRegion(string $countryCode, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/pharmacy/admin/regions/{countryCode}/suspend', ['countryCode' => $countryCode], body: $body);
    }

    /** GET /api/v1/pharmacy/admin/services · operationId: pharmacy_adminListServices · requires bearer JWT (tenant scoping server-side via RLS) */
    public function pharmacy_adminListServices(): mixed
    {
        return $this->client->request('GET', '/api/v1/pharmacy/admin/services');
    }

    /** POST /api/v1/pharmacy/admin/services/{serviceUid}/review · operationId: pharmacy_adminReviewService · requires bearer JWT (tenant scoping server-side via RLS) */
    public function pharmacy_adminReviewService(string $serviceUid, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/pharmacy/admin/services/{serviceUid}/review', ['serviceUid' => $serviceUid], body: $body);
    }

    /** GET /api/v1/pharmacy/admin/stats · operationId: pharmacy_adminHealthcareStats · requires bearer JWT (tenant scoping server-side via RLS) */
    public function pharmacy_adminHealthcareStats(): mixed
    {
        return $this->client->request('GET', '/api/v1/pharmacy/admin/stats');
    }

    /** POST /api/v1/pharmacy/admin/sweep · operationId: pharmacy_adminRunHealthcareSweep · requires bearer JWT (tenant scoping server-side via RLS) */
    public function pharmacy_adminRunHealthcareSweep(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/pharmacy/admin/sweep', body: $body);
    }

    /** GET /api/v1/pharmacy/assistant · operationId: pharmacy_healthAssistantCapabilities · public endpoint (no bearer token required) */
    public function pharmacy_healthAssistantCapabilities(): mixed
    {
        return $this->client->request('GET', '/api/v1/pharmacy/assistant');
    }

    /** POST /api/v1/pharmacy/assistant · operationId: pharmacy_askHealthAssistant · requires bearer JWT (tenant scoping server-side via RLS) */
    public function pharmacy_askHealthAssistant(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/pharmacy/assistant', body: $body);
    }

    /** GET /api/v1/pharmacy/availability · operationId: pharmacy_getHealthcareAvailability · public endpoint (no bearer token required) */
    public function pharmacy_getHealthcareAvailability(): mixed
    {
        return $this->client->request('GET', '/api/v1/pharmacy/availability');
    }

    /** GET /api/v1/pharmacy/benefits · operationId: pharmacy_getBenefits · public endpoint (no bearer token required) */
    public function pharmacy_getBenefits(): mixed
    {
        return $this->client->request('GET', '/api/v1/pharmacy/benefits');
    }

    /** POST /api/v1/pharmacy/benefits/check · operationId: pharmacy_checkBenefits · requires bearer JWT (tenant scoping server-side via RLS) */
    public function pharmacy_checkBenefits(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/pharmacy/benefits/check', body: $body);
    }

    /** GET /api/v1/pharmacy/consents · operationId: pharmacy_getMyHealthcareConsents · requires bearer JWT (tenant scoping server-side via RLS) */
    public function pharmacy_getMyHealthcareConsents(): mixed
    {
        return $this->client->request('GET', '/api/v1/pharmacy/consents');
    }

    /** POST /api/v1/pharmacy/consents · operationId: pharmacy_setMyHealthcareConsent · requires bearer JWT (tenant scoping server-side via RLS) */
    public function pharmacy_setMyHealthcareConsent(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/pharmacy/consents', body: $body);
    }

    /** POST /api/v1/pharmacy/documents · operationId: pharmacy_uploadHealthcareDocument · requires bearer JWT (tenant scoping server-side via RLS) */
    public function pharmacy_uploadHealthcareDocument(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/pharmacy/documents', body: $body);
    }

    /** GET /api/v1/pharmacy/education · operationId: pharmacy_listEducation · public endpoint (no bearer token required) */
    public function pharmacy_listEducation(): mixed
    {
        return $this->client->request('GET', '/api/v1/pharmacy/education');
    }

    /** GET /api/v1/pharmacy/education/{slug} · operationId: pharmacy_getEducationArticle · public endpoint (no bearer token required) */
    public function pharmacy_getEducationArticle(string $slug): mixed
    {
        return $this->client->request('GET', '/api/v1/pharmacy/education/{slug}', ['slug' => $slug]);
    }

    /** POST /api/v1/pharmacy/incidents · operationId: pharmacy_reportIncident · public endpoint (no bearer token required) */
    public function pharmacy_reportIncident(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/pharmacy/incidents', body: $body);
    }

    /** GET /api/v1/pharmacy/incidents/mine · operationId: pharmacy_listMyIncidents · requires bearer JWT (tenant scoping server-side via RLS) */
    public function pharmacy_listMyIncidents(): mixed
    {
        return $this->client->request('GET', '/api/v1/pharmacy/incidents/mine');
    }

    /** GET /api/v1/pharmacy/medicines · operationId: pharmacy_listHealthcareMedicines · public endpoint (no bearer token required) */
    public function pharmacy_listHealthcareMedicines(): mixed
    {
        return $this->client->request('GET', '/api/v1/pharmacy/medicines');
    }

    /** GET /api/v1/pharmacy/medicines/{productId} · operationId: pharmacy_getHealthcareMedicine · public endpoint (no bearer token required) */
    public function pharmacy_getHealthcareMedicine(string $productId): mixed
    {
        return $this->client->request('GET', '/api/v1/pharmacy/medicines/{productId}', ['productId' => $productId]);
    }

    /** GET /api/v1/pharmacy/orders · operationId: pharmacy_listMyPharmacyOrders · requires bearer JWT (tenant scoping server-side via RLS) */
    public function pharmacy_listMyPharmacyOrders(): mixed
    {
        return $this->client->request('GET', '/api/v1/pharmacy/orders');
    }

    /** POST /api/v1/pharmacy/orders/{orderId}/cancel · operationId: pharmacy_cancelPharmacyOrder · requires bearer JWT (tenant scoping server-side via RLS) */
    public function pharmacy_cancelPharmacyOrder(string $orderId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/pharmacy/orders/{orderId}/cancel', ['orderId' => $orderId], body: $body);
    }

    /** GET /api/v1/pharmacy/orders/{orderId}/manifest · operationId: pharmacy_getPharmacyOrderManifest · requires bearer JWT (tenant scoping server-side via RLS) */
    public function pharmacy_getPharmacyOrderManifest(string $orderId): mixed
    {
        return $this->client->request('GET', '/api/v1/pharmacy/orders/{orderId}/manifest', ['orderId' => $orderId]);
    }

    /** POST /api/v1/pharmacy/orders/{orderId}/review · operationId: pharmacy_reviewPharmacyOrder · requires bearer JWT (tenant scoping server-side via RLS) */
    public function pharmacy_reviewPharmacyOrder(string $orderId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/pharmacy/orders/{orderId}/review', ['orderId' => $orderId], body: $body);
    }

    /** GET /api/v1/pharmacy/orders/queue · operationId: pharmacy_listProviderPharmacyOrders · requires bearer JWT (tenant scoping server-side via RLS) */
    public function pharmacy_listProviderPharmacyOrders(): mixed
    {
        return $this->client->request('GET', '/api/v1/pharmacy/orders/queue');
    }

    /** GET /api/v1/pharmacy/pharmacy-product-flags · operationId: pharmacy_getMyPrescriptionFlags · requires bearer JWT (tenant scoping server-side via RLS) */
    public function pharmacy_getMyPrescriptionFlags(): mixed
    {
        return $this->client->request('GET', '/api/v1/pharmacy/pharmacy-product-flags');
    }

    /** GET /api/v1/pharmacy/prescription-requirements · operationId: pharmacy_getPrescriptionRequirements · public endpoint (no bearer token required) */
    public function pharmacy_getPrescriptionRequirements(): mixed
    {
        return $this->client->request('GET', '/api/v1/pharmacy/prescription-requirements');
    }

    /** GET /api/v1/pharmacy/prescriptions · operationId: pharmacy_listMyPrescriptions · requires bearer JWT (tenant scoping server-side via RLS) */
    public function pharmacy_listMyPrescriptions(): mixed
    {
        return $this->client->request('GET', '/api/v1/pharmacy/prescriptions');
    }

    /** POST /api/v1/pharmacy/prescriptions · operationId: pharmacy_submitPrescription · requires bearer JWT (tenant scoping server-side via RLS) */
    public function pharmacy_submitPrescription(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/pharmacy/prescriptions', body: $body);
    }

    /** GET /api/v1/pharmacy/prescriptions/{ref} · operationId: pharmacy_getMyPrescription · requires bearer JWT (tenant scoping server-side via RLS) */
    public function pharmacy_getMyPrescription(string $ref): mixed
    {
        return $this->client->request('GET', '/api/v1/pharmacy/prescriptions/{ref}', ['ref' => $ref]);
    }

    /** DELETE /api/v1/pharmacy/prescriptions/{ref} · operationId: pharmacy_deleteMyPrescription · requires bearer JWT (tenant scoping server-side via RLS) */
    public function pharmacy_deleteMyPrescription(string $ref): mixed
    {
        return $this->client->request('DELETE', '/api/v1/pharmacy/prescriptions/{ref}', ['ref' => $ref]);
    }

    /** GET /api/v1/pharmacy/prescriptions/{ref}/access-log · operationId: pharmacy_getMyPrescriptionAccess · requires bearer JWT (tenant scoping server-side via RLS) */
    public function pharmacy_getMyPrescriptionAccess(string $ref): mixed
    {
        return $this->client->request('GET', '/api/v1/pharmacy/prescriptions/{ref}/access-log', ['ref' => $ref]);
    }

    /** POST /api/v1/pharmacy/prescriptions/{ref}/cancel · operationId: pharmacy_cancelMyPrescription · requires bearer JWT (tenant scoping server-side via RLS) */
    public function pharmacy_cancelMyPrescription(string $ref, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/pharmacy/prescriptions/{ref}/cancel', ['ref' => $ref], body: $body);
    }

    /** POST /api/v1/pharmacy/prescriptions/{ref}/review · operationId: pharmacy_reviewPrescription · requires bearer JWT (tenant scoping server-side via RLS) */
    public function pharmacy_reviewPrescription(string $ref, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/pharmacy/prescriptions/{ref}/review', ['ref' => $ref], body: $body);
    }

    /** GET /api/v1/pharmacy/prescriptions/queue · operationId: pharmacy_listPharmacyPrescriptionQueue · requires bearer JWT (tenant scoping server-side via RLS) */
    public function pharmacy_listPharmacyPrescriptionQueue(): mixed
    {
        return $this->client->request('GET', '/api/v1/pharmacy/prescriptions/queue');
    }

    /** POST /api/v1/pharmacy/provider/apply · operationId: pharmacy_applyAsHealthcareProvider · requires bearer JWT (tenant scoping server-side via RLS) */
    public function pharmacy_applyAsHealthcareProvider(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/pharmacy/provider/apply', body: $body);
    }

    /** POST /api/v1/pharmacy/provider/credentials · operationId: pharmacy_addHealthcareCredential · requires bearer JWT (tenant scoping server-side via RLS) */
    public function pharmacy_addHealthcareCredential(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/pharmacy/provider/credentials', body: $body);
    }

    /** GET /api/v1/pharmacy/provider/me · operationId: pharmacy_getMyHealthcareProvider · requires bearer JWT (tenant scoping server-side via RLS) */
    public function pharmacy_getMyHealthcareProvider(): mixed
    {
        return $this->client->request('GET', '/api/v1/pharmacy/provider/me');
    }

    /** GET /api/v1/pharmacy/provider/medicines · operationId: pharmacy_listMyMedicines · requires bearer JWT (tenant scoping server-side via RLS) */
    public function pharmacy_listMyMedicines(): mixed
    {
        return $this->client->request('GET', '/api/v1/pharmacy/provider/medicines');
    }

    /** POST /api/v1/pharmacy/provider/medicines · operationId: pharmacy_upsertMyMedicine · requires bearer JWT (tenant scoping server-side via RLS) */
    public function pharmacy_upsertMyMedicine(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/pharmacy/provider/medicines', body: $body);
    }

    /** GET /api/v1/pharmacy/provider/medicines/{productId}/batches · operationId: pharmacy_listMedicineBatches · requires bearer JWT (tenant scoping server-side via RLS) */
    public function pharmacy_listMedicineBatches(string $productId): mixed
    {
        return $this->client->request('GET', '/api/v1/pharmacy/provider/medicines/{productId}/batches', ['productId' => $productId]);
    }

    /** POST /api/v1/pharmacy/provider/medicines/{productId}/batches · operationId: pharmacy_addMedicineBatch · requires bearer JWT (tenant scoping server-side via RLS) */
    public function pharmacy_addMedicineBatch(string $productId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/pharmacy/provider/medicines/{productId}/batches', ['productId' => $productId], body: $body);
    }

    /** POST /api/v1/pharmacy/provider/medicines/{productId}/submit · operationId: pharmacy_submitMyMedicine · requires bearer JWT (tenant scoping server-side via RLS) */
    public function pharmacy_submitMyMedicine(string $productId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/pharmacy/provider/medicines/{productId}/submit', ['productId' => $productId], body: $body);
    }

    /** GET /api/v1/pharmacy/provider/services · operationId: pharmacy_listMyHealthcareServices · requires bearer JWT (tenant scoping server-side via RLS) */
    public function pharmacy_listMyHealthcareServices(): mixed
    {
        return $this->client->request('GET', '/api/v1/pharmacy/provider/services');
    }

    /** POST /api/v1/pharmacy/provider/services · operationId: pharmacy_upsertMyHealthcareService · requires bearer JWT (tenant scoping server-side via RLS) */
    public function pharmacy_upsertMyHealthcareService(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/pharmacy/provider/services', body: $body);
    }

    /** GET /api/v1/pharmacy/provider/staff · operationId: pharmacy_listHealthcareStaff · requires bearer JWT (tenant scoping server-side via RLS) */
    public function pharmacy_listHealthcareStaff(): mixed
    {
        return $this->client->request('GET', '/api/v1/pharmacy/provider/staff');
    }

    /** POST /api/v1/pharmacy/provider/staff · operationId: pharmacy_addHealthcareStaff · requires bearer JWT (tenant scoping server-side via RLS) */
    public function pharmacy_addHealthcareStaff(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/pharmacy/provider/staff', body: $body);
    }

    /** POST /api/v1/pharmacy/provider/submit-verification · operationId: pharmacy_submitHealthcareVerification · requires bearer JWT (tenant scoping server-side via RLS) */
    public function pharmacy_submitHealthcareVerification(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/pharmacy/provider/submit-verification', body: $body);
    }

    /** GET /api/v1/pharmacy/providers · operationId: pharmacy_listHealthcareProviders · public endpoint (no bearer token required) */
    public function pharmacy_listHealthcareProviders(): mixed
    {
        return $this->client->request('GET', '/api/v1/pharmacy/providers');
    }

    /** GET /api/v1/pharmacy/providers/{slug} · operationId: pharmacy_getHealthcareProvider · public endpoint (no bearer token required) */
    public function pharmacy_getHealthcareProvider(string $slug): mixed
    {
        return $this->client->request('GET', '/api/v1/pharmacy/providers/{slug}', ['slug' => $slug]);
    }

    /** GET /api/v1/pharmacy/services · operationId: pharmacy_listHealthcareServices · public endpoint (no bearer token required) */
    public function pharmacy_listHealthcareServices(): mixed
    {
        return $this->client->request('GET', '/api/v1/pharmacy/services');
    }

    /** POST /api/v1/pharmacy/services/{serviceUid}/book · operationId: pharmacy_bookHealthcareService · requires bearer JWT (tenant scoping server-side via RLS) */
    public function pharmacy_bookHealthcareService(string $serviceUid, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/pharmacy/services/{serviceUid}/book', ['serviceUid' => $serviceUid], body: $body);
    }

    /** GET /api/v1/pharmacy/wellness · operationId: pharmacy_listWellnessProgrammes · public endpoint (no bearer token required) */
    public function pharmacy_listWellnessProgrammes(): mixed
    {
        return $this->client->request('GET', '/api/v1/pharmacy/wellness');
    }

    /** POST /api/v1/policies/approvals · operationId: policyManagement_addApproval · requires bearer JWT (tenant scoping server-side via RLS) */
    public function policyManagement_addApproval(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/policies/approvals', body: $body);
    }

    /** POST /api/v1/policies/compliance-dashboard · operationId: policyManagement_upsertDashboard · requires bearer JWT (tenant scoping server-side via RLS) */
    public function policyManagement_upsertDashboard(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/policies/compliance-dashboard', body: $body);
    }

    /** GET /api/v1/policies/enforcements · operationId: policyManagement_listEnforcements · requires bearer JWT (tenant scoping server-side via RLS) */
    public function policyManagement_listEnforcements(): mixed
    {
        return $this->client->request('GET', '/api/v1/policies/enforcements');
    }

    /** POST /api/v1/policies/enforcements · operationId: policyManagement_recordEnforcement · requires bearer JWT (tenant scoping server-side via RLS) */
    public function policyManagement_recordEnforcement(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/policies/enforcements', body: $body);
    }

    /** POST /api/v1/policies/evidence · operationId: policyManagement_attachEvidence · requires bearer JWT (tenant scoping server-side via RLS) */
    public function policyManagement_attachEvidence(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/policies/evidence', body: $body);
    }

    /** GET /api/v1/policies/policies/{policyId}/approvals · operationId: policyManagement_listApprovals · requires bearer JWT (tenant scoping server-side via RLS) */
    public function policyManagement_listApprovals(string $policyId): mixed
    {
        return $this->client->request('GET', '/api/v1/policies/policies/{policyId}/approvals', ['policyId' => $policyId]);
    }

    /** GET /api/v1/policies/policies/{policyId}/evidence · operationId: policyManagement_listEvidence · requires bearer JWT (tenant scoping server-side via RLS) */
    public function policyManagement_listEvidence(string $policyId): mixed
    {
        return $this->client->request('GET', '/api/v1/policies/policies/{policyId}/evidence', ['policyId' => $policyId]);
    }

    /** GET /api/v1/policies/policies/{policyId}/versions · operationId: policyManagement_listVersions · requires bearer JWT (tenant scoping server-side via RLS) */
    public function policyManagement_listVersions(string $policyId, array $query = []): mixed
    {
        return $this->client->request('GET', '/api/v1/policies/policies/{policyId}/versions', ['policyId' => $policyId], query: $query);
    }

    /** POST /api/v1/policies/versions · operationId: policyManagement_createVersion · requires bearer JWT (tenant scoping server-side via RLS) */
    public function policyManagement_createVersion(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/policies/versions', body: $body);
    }

    /** GET /api/v1/pos/availability · operationId: pos_branchAvailability · requires bearer JWT (tenant scoping server-side via RLS) */
    public function pos_branchAvailability(): mixed
    {
        return $this->client->request('GET', '/api/v1/pos/availability');
    }

    /** POST /api/v1/pos/cash-movements · operationId: pos_cashMovement · requires bearer JWT (tenant scoping server-side via RLS) */
    public function pos_cashMovement(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/pos/cash-movements', body: $body);
    }

    /** POST /api/v1/pos/checkout · operationId: pos_checkout · requires bearer JWT (tenant scoping server-side via RLS) */
    public function pos_checkout(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/pos/checkout', body: $body);
    }

    /** GET /api/v1/pos/hardware · operationId: pos_hardwareList · requires bearer JWT (tenant scoping server-side via RLS) */
    public function pos_hardwareList(): mixed
    {
        return $this->client->request('GET', '/api/v1/pos/hardware');
    }

    /** GET /api/v1/pos/hardware/{kind}/guidance · operationId: pos_hardwareGuidance · requires bearer JWT (tenant scoping server-side via RLS) */
    public function pos_hardwareGuidance(string $kind): mixed
    {
        return $this->client->request('GET', '/api/v1/pos/hardware/{kind}/guidance', ['kind' => $kind]);
    }

    /** GET /api/v1/pos/hardware/kinds · operationId: pos_get_hardware_kinds · requires bearer JWT (tenant scoping server-side via RLS) */
    public function pos_get_hardware_kinds(): mixed
    {
        return $this->client->request('GET', '/api/v1/pos/hardware/kinds');
    }

    /** POST /api/v1/pos/hardware/test · operationId: pos_hardwareTest · requires bearer JWT (tenant scoping server-side via RLS) */
    public function pos_hardwareTest(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/pos/hardware/test', body: $body);
    }

    /** POST /api/v1/pos/heartbeat · operationId: pos_post_heartbeat · requires bearer JWT (tenant scoping server-side via RLS) */
    public function pos_post_heartbeat(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/pos/heartbeat', body: $body);
    }

    /** GET /api/v1/pos/lookup · operationId: pos_lookup · requires bearer JWT (tenant scoping server-side via RLS) */
    public function pos_lookup(): mixed
    {
        return $this->client->request('GET', '/api/v1/pos/lookup');
    }

    /** GET /api/v1/pos/me · operationId: pos_myCashier · requires bearer JWT (tenant scoping server-side via RLS) */
    public function pos_myCashier(): mixed
    {
        return $this->client->request('GET', '/api/v1/pos/me');
    }

    /** GET /api/v1/pos/ping · operationId: pos_ping · requires bearer JWT (tenant scoping server-side via RLS) */
    public function pos_ping(): mixed
    {
        return $this->client->request('GET', '/api/v1/pos/ping');
    }

    /** GET /api/v1/pos/receipts · operationId: pos_get_receipts · requires bearer JWT (tenant scoping server-side via RLS) */
    public function pos_get_receipts(): mixed
    {
        return $this->client->request('GET', '/api/v1/pos/receipts');
    }

    /** POST /api/v1/pos/returns · operationId: pos_post_returns · requires bearer JWT (tenant scoping server-side via RLS) */
    public function pos_post_returns(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/pos/returns', body: $body);
    }

    /** POST /api/v1/pos/returns/{id}/approve · operationId: pos_post_returns_id_approve · requires bearer JWT (tenant scoping server-side via RLS) */
    public function pos_post_returns_id_approve(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/pos/returns/{id}/approve', ['id' => $id], body: $body);
    }

    /** POST /api/v1/pos/returns/{id}/inspect · operationId: pos_post_returns_id_inspect · requires bearer JWT (tenant scoping server-side via RLS) */
    public function pos_post_returns_id_inspect(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/pos/returns/{id}/inspect', ['id' => $id], body: $body);
    }

    /** POST /api/v1/pos/returns/{id}/refund · operationId: pos_post_returns_id_refund · requires bearer JWT (tenant scoping server-side via RLS) */
    public function pos_post_returns_id_refund(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/pos/returns/{id}/refund', ['id' => $id], body: $body);
    }

    /** GET /api/v1/pos/shifts · operationId: pos_myShifts · requires bearer JWT (tenant scoping server-side via RLS) */
    public function pos_myShifts(): mixed
    {
        return $this->client->request('GET', '/api/v1/pos/shifts');
    }

    /** POST /api/v1/pos/shifts/close · operationId: pos_closeShift · requires bearer JWT (tenant scoping server-side via RLS) */
    public function pos_closeShift(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/pos/shifts/close', body: $body);
    }

    /** POST /api/v1/pos/shifts/open · operationId: pos_openShift · requires bearer JWT (tenant scoping server-side via RLS) */
    public function pos_openShift(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/pos/shifts/open', body: $body);
    }

    /** POST /api/v1/pos/sync · operationId: pos_syncOffline · requires bearer JWT (tenant scoping server-side via RLS) */
    public function pos_syncOffline(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/pos/sync', body: $body);
    }

    /** GET /api/v1/pos/transactions · operationId: pos_myTransactions · requires bearer JWT (tenant scoping server-side via RLS) */
    public function pos_myTransactions(): mixed
    {
        return $this->client->request('GET', '/api/v1/pos/transactions');
    }

    /** POST /api/v1/pos/transactions/{id}/cancel · operationId: pos_cancelTransaction · requires bearer JWT (tenant scoping server-side via RLS) */
    public function pos_cancelTransaction(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/pos/transactions/{id}/cancel', ['id' => $id], body: $body);
    }

    /** GET /api/v1/private-security/admin/analytics · operationId: privateSecurity_adminAnalytics · requires bearer JWT (tenant scoping server-side via RLS) */
    public function privateSecurity_adminAnalytics(): mixed
    {
        return $this->client->request('GET', '/api/v1/private-security/admin/analytics');
    }

    /** GET /api/v1/private-security/admin/assignments · operationId: privateSecurity_adminAssignments · requires bearer JWT (tenant scoping server-side via RLS) */
    public function privateSecurity_adminAssignments(): mixed
    {
        return $this->client->request('GET', '/api/v1/private-security/admin/assignments');
    }

    /** POST /api/v1/private-security/admin/documents/{documentId}/review · operationId: privateSecurity_adminReviewDocument · requires bearer JWT (tenant scoping server-side via RLS) */
    public function privateSecurity_adminReviewDocument(string $documentId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/private-security/admin/documents/{documentId}/review', ['documentId' => $documentId], body: $body);
    }

    /** POST /api/v1/private-security/admin/expire-sweep · operationId: privateSecurity_adminExpireSweep · requires bearer JWT (tenant scoping server-side via RLS) */
    public function privateSecurity_adminExpireSweep(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/private-security/admin/expire-sweep', body: $body);
    }

    /** GET /api/v1/private-security/admin/policies · operationId: privateSecurity_adminPolicies · requires bearer JWT (tenant scoping server-side via RLS) */
    public function privateSecurity_adminPolicies(): mixed
    {
        return $this->client->request('GET', '/api/v1/private-security/admin/policies');
    }

    /** PUT /api/v1/private-security/admin/policies · operationId: privateSecurity_adminUpsertPolicy · requires bearer JWT (tenant scoping server-side via RLS) */
    public function privateSecurity_adminUpsertPolicy(array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/private-security/admin/policies', body: $body);
    }

    /** GET /api/v1/private-security/admin/reports · operationId: privateSecurity_adminReports · requires bearer JWT (tenant scoping server-side via RLS) */
    public function privateSecurity_adminReports(): mixed
    {
        return $this->client->request('GET', '/api/v1/private-security/admin/reports');
    }

    /** POST /api/v1/private-security/admin/reports/{reportId}/resolve · operationId: privateSecurity_adminResolveReport · requires bearer JWT (tenant scoping server-side via RLS) */
    public function privateSecurity_adminResolveReport(string $reportId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/private-security/admin/reports/{reportId}/resolve', ['reportId' => $reportId], body: $body);
    }

    /** GET /api/v1/private-security/admin/requests · operationId: privateSecurity_adminRequests · requires bearer JWT (tenant scoping server-side via RLS) */
    public function privateSecurity_adminRequests(): mixed
    {
        return $this->client->request('GET', '/api/v1/private-security/admin/requests');
    }

    /** GET /api/v1/private-security/admin/verifications · operationId: privateSecurity_adminVerifications · requires bearer JWT (tenant scoping server-side via RLS) */
    public function privateSecurity_adminVerifications(): mixed
    {
        return $this->client->request('GET', '/api/v1/private-security/admin/verifications');
    }

    /** GET /api/v1/private-security/admin/verifications/{vendorId} · operationId: privateSecurity_adminVerification · requires bearer JWT (tenant scoping server-side via RLS) */
    public function privateSecurity_adminVerification(string $vendorId): mixed
    {
        return $this->client->request('GET', '/api/v1/private-security/admin/verifications/{vendorId}', ['vendorId' => $vendorId]);
    }

    /** POST /api/v1/private-security/admin/verifications/{vendorId}/review · operationId: privateSecurity_adminReviewVerification · requires bearer JWT (tenant scoping server-side via RLS) */
    public function privateSecurity_adminReviewVerification(string $vendorId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/private-security/admin/verifications/{vendorId}/review', ['vendorId' => $vendorId], body: $body);
    }

    /** POST /api/v1/private-security/assignments/{assignmentId}/cancel · operationId: privateSecurity_cancelAssignment · requires bearer JWT (tenant scoping server-side via RLS) */
    public function privateSecurity_cancelAssignment(string $assignmentId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/private-security/assignments/{assignmentId}/cancel', ['assignmentId' => $assignmentId], body: $body);
    }

    /** POST /api/v1/private-security/assignments/{assignmentId}/claim-completion · operationId: privateSecurity_claimCompletion · requires bearer JWT (tenant scoping server-side via RLS) */
    public function privateSecurity_claimCompletion(string $assignmentId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/private-security/assignments/{assignmentId}/claim-completion', ['assignmentId' => $assignmentId], body: $body);
    }

    /** POST /api/v1/private-security/assignments/{assignmentId}/confirm-completion · operationId: privateSecurity_confirmCompletion · requires bearer JWT (tenant scoping server-side via RLS) */
    public function privateSecurity_confirmCompletion(string $assignmentId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/private-security/assignments/{assignmentId}/confirm-completion', ['assignmentId' => $assignmentId], body: $body);
    }

    /** POST /api/v1/private-security/assignments/{assignmentId}/dispute · operationId: privateSecurity_disputeAssignment · requires bearer JWT (tenant scoping server-side via RLS) */
    public function privateSecurity_disputeAssignment(string $assignmentId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/private-security/assignments/{assignmentId}/dispute', ['assignmentId' => $assignmentId], body: $body);
    }

    /** POST /api/v1/private-security/assignments/{assignmentId}/reject-claim · operationId: privateSecurity_rejectClaim · requires bearer JWT (tenant scoping server-side via RLS) */
    public function privateSecurity_rejectClaim(string $assignmentId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/private-security/assignments/{assignmentId}/reject-claim', ['assignmentId' => $assignmentId], body: $body);
    }

    /** POST /api/v1/private-security/assignments/{assignmentId}/start · operationId: privateSecurity_startAssignment · requires bearer JWT (tenant scoping server-side via RLS) */
    public function privateSecurity_startAssignment(string $assignmentId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/private-security/assignments/{assignmentId}/start', ['assignmentId' => $assignmentId], body: $body);
    }

    /** GET /api/v1/private-security/assignments/mine · operationId: privateSecurity_myAssignments · requires bearer JWT (tenant scoping server-side via RLS) */
    public function privateSecurity_myAssignments(): mixed
    {
        return $this->client->request('GET', '/api/v1/private-security/assignments/mine');
    }

    /** GET /api/v1/private-security/catalog · operationId: privateSecurity_catalog · requires bearer JWT (tenant scoping server-side via RLS) */
    public function privateSecurity_catalog(): mixed
    {
        return $this->client->request('GET', '/api/v1/private-security/catalog');
    }

    /** GET /api/v1/private-security/listings · operationId: privateSecurity_listings · requires bearer JWT (tenant scoping server-side via RLS) */
    public function privateSecurity_listings(): mixed
    {
        return $this->client->request('GET', '/api/v1/private-security/listings');
    }

    /** PUT /api/v1/private-security/listings/{productId}/detail · operationId: privateSecurity_upsertListingDetail · requires bearer JWT (tenant scoping server-side via RLS) */
    public function privateSecurity_upsertListingDetail(string $productId, array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/private-security/listings/{productId}/detail', ['productId' => $productId], body: $body);
    }

    /** GET /api/v1/private-security/providers · operationId: privateSecurity_providers · requires bearer JWT (tenant scoping server-side via RLS) */
    public function privateSecurity_providers(): mixed
    {
        return $this->client->request('GET', '/api/v1/private-security/providers');
    }

    /** GET /api/v1/private-security/providers/{vendorId} · operationId: privateSecurity_provider · requires bearer JWT (tenant scoping server-side via RLS) */
    public function privateSecurity_provider(string $vendorId): mixed
    {
        return $this->client->request('GET', '/api/v1/private-security/providers/{vendorId}', ['vendorId' => $vendorId]);
    }

    /** POST /api/v1/private-security/quotes/{quoteId}/accept · operationId: privateSecurity_acceptQuote · requires bearer JWT (tenant scoping server-side via RLS) */
    public function privateSecurity_acceptQuote(string $quoteId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/private-security/quotes/{quoteId}/accept', ['quoteId' => $quoteId], body: $body);
    }

    /** POST /api/v1/private-security/quotes/{quoteId}/reject · operationId: privateSecurity_rejectQuote · requires bearer JWT (tenant scoping server-side via RLS) */
    public function privateSecurity_rejectQuote(string $quoteId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/private-security/quotes/{quoteId}/reject', ['quoteId' => $quoteId], body: $body);
    }

    /** POST /api/v1/private-security/quotes/{quoteId}/withdraw · operationId: privateSecurity_withdrawQuote · requires bearer JWT (tenant scoping server-side via RLS) */
    public function privateSecurity_withdrawQuote(string $quoteId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/private-security/quotes/{quoteId}/withdraw', ['quoteId' => $quoteId], body: $body);
    }

    /** POST /api/v1/private-security/reports · operationId: privateSecurity_reportProvider · requires bearer JWT (tenant scoping server-side via RLS) */
    public function privateSecurity_reportProvider(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/private-security/reports', body: $body);
    }

    /** POST /api/v1/private-security/requests · operationId: privateSecurity_createRequest · requires bearer JWT (tenant scoping server-side via RLS) */
    public function privateSecurity_createRequest(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/private-security/requests', body: $body);
    }

    /** GET /api/v1/private-security/requests/{requestId} · operationId: privateSecurity_getRequest · requires bearer JWT (tenant scoping server-side via RLS) */
    public function privateSecurity_getRequest(string $requestId): mixed
    {
        return $this->client->request('GET', '/api/v1/private-security/requests/{requestId}', ['requestId' => $requestId]);
    }

    /** POST /api/v1/private-security/requests/{requestId}/cancel · operationId: privateSecurity_cancelRequest · requires bearer JWT (tenant scoping server-side via RLS) */
    public function privateSecurity_cancelRequest(string $requestId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/private-security/requests/{requestId}/cancel', ['requestId' => $requestId], body: $body);
    }

    /** POST /api/v1/private-security/requests/{requestId}/quotes · operationId: privateSecurity_submitQuote · requires bearer JWT (tenant scoping server-side via RLS) */
    public function privateSecurity_submitQuote(string $requestId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/private-security/requests/{requestId}/quotes', ['requestId' => $requestId], body: $body);
    }

    /** GET /api/v1/private-security/requests/mine · operationId: privateSecurity_myRequests · requires bearer JWT (tenant scoping server-side via RLS) */
    public function privateSecurity_myRequests(): mixed
    {
        return $this->client->request('GET', '/api/v1/private-security/requests/mine');
    }

    /** GET /api/v1/private-security/vendor/open-requests · operationId: privateSecurity_openRequests · requires bearer JWT (tenant scoping server-side via RLS) */
    public function privateSecurity_openRequests(): mixed
    {
        return $this->client->request('GET', '/api/v1/private-security/vendor/open-requests');
    }

    /** GET /api/v1/private-security/vendor/quotes · operationId: privateSecurity_myQuotes · requires bearer JWT (tenant scoping server-side via RLS) */
    public function privateSecurity_myQuotes(): mixed
    {
        return $this->client->request('GET', '/api/v1/private-security/vendor/quotes');
    }

    /** POST /api/v1/private-security/verification/apply · operationId: privateSecurity_apply · requires bearer JWT (tenant scoping server-side via RLS) */
    public function privateSecurity_apply(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/private-security/verification/apply', body: $body);
    }

    /** POST /api/v1/private-security/verification/documents · operationId: privateSecurity_addDocument · requires bearer JWT (tenant scoping server-side via RLS) */
    public function privateSecurity_addDocument(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/private-security/verification/documents', body: $body);
    }

    /** DELETE /api/v1/private-security/verification/documents/{documentId} · operationId: privateSecurity_removeDocument · requires bearer JWT (tenant scoping server-side via RLS) */
    public function privateSecurity_removeDocument(string $documentId): mixed
    {
        return $this->client->request('DELETE', '/api/v1/private-security/verification/documents/{documentId}', ['documentId' => $documentId]);
    }

    /** GET /api/v1/private-security/verification/me · operationId: privateSecurity_myVerification · requires bearer JWT (tenant scoping server-side via RLS) */
    public function privateSecurity_myVerification(): mixed
    {
        return $this->client->request('GET', '/api/v1/private-security/verification/me');
    }

    /** POST /api/v1/procurement/approvals · operationId: procurement_approvePurchase · requires bearer JWT (tenant scoping server-side via RLS) */
    public function procurement_approvePurchase(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/procurement/approvals', body: $body);
    }

    /** POST /api/v1/procurement/bid-evaluations · operationId: procurement_evaluateBid · requires bearer JWT (tenant scoping server-side via RLS) */
    public function procurement_evaluateBid(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/procurement/bid-evaluations', body: $body);
    }

    /** GET /api/v1/procurement/bids · operationId: procurement_listBids · requires bearer JWT (tenant scoping server-side via RLS) */
    public function procurement_listBids(): mixed
    {
        return $this->client->request('GET', '/api/v1/procurement/bids');
    }

    /** POST /api/v1/procurement/bids · operationId: procurement_submitBid · requires bearer JWT (tenant scoping server-side via RLS) */
    public function procurement_submitBid(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/procurement/bids', body: $body);
    }

    /** GET /api/v1/procurement/contracts · operationId: procurement_listContracts · requires bearer JWT (tenant scoping server-side via RLS) */
    public function procurement_listContracts(): mixed
    {
        return $this->client->request('GET', '/api/v1/procurement/contracts');
    }

    /** POST /api/v1/procurement/contracts · operationId: procurement_createContract · requires bearer JWT (tenant scoping server-side via RLS) */
    public function procurement_createContract(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/procurement/contracts', body: $body);
    }

    /** POST /api/v1/procurement/dashboard · operationId: procurement_dashboard · requires bearer JWT (tenant scoping server-side via RLS) */
    public function procurement_dashboard(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/procurement/dashboard', body: $body);
    }

    /** POST /api/v1/procurement/supplier-performance · operationId: procurement_recordSupplierPerformance · requires bearer JWT (tenant scoping server-side via RLS) */
    public function procurement_recordSupplierPerformance(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/procurement/supplier-performance', body: $body);
    }

    /** GET /api/v1/procurement/suppliers · operationId: procurement_listSuppliers · requires bearer JWT (tenant scoping server-side via RLS) */
    public function procurement_listSuppliers(): mixed
    {
        return $this->client->request('GET', '/api/v1/procurement/suppliers');
    }

    /** POST /api/v1/procurement/suppliers · operationId: procurement_registerSupplier · requires bearer JWT (tenant scoping server-side via RLS) */
    public function procurement_registerSupplier(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/procurement/suppliers', body: $body);
    }

    /** GET /api/v1/procurement/tenders · operationId: procurement_listTenders · requires bearer JWT (tenant scoping server-side via RLS) */
    public function procurement_listTenders(): mixed
    {
        return $this->client->request('GET', '/api/v1/procurement/tenders');
    }

    /** POST /api/v1/procurement/tenders · operationId: procurement_createTender · requires bearer JWT (tenant scoping server-side via RLS) */
    public function procurement_createTender(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/procurement/tenders', body: $body);
    }

    /** GET /api/v1/product-types · operationId: productTypeEngine_listTypes · requires bearer JWT (tenant scoping server-side via RLS) */
    public function productTypeEngine_listTypes(): mixed
    {
        return $this->client->request('GET', '/api/v1/product-types');
    }

    /** GET /api/v1/product-types/{type} · operationId: productTypeEngine_typeSchema · requires bearer JWT (tenant scoping server-side via RLS) */
    public function productTypeEngine_typeSchema(string $type): mixed
    {
        return $this->client->request('GET', '/api/v1/product-types/{type}', ['type' => $type]);
    }

    /** PATCH /api/v1/product-types/{type}/availability · operationId: productTypeEngine_setAvailability · requires bearer JWT (tenant scoping server-side via RLS) */
    public function productTypeEngine_setAvailability(string $type, array $body): mixed
    {
        return $this->client->request('PATCH', '/api/v1/product-types/{type}/availability', ['type' => $type], body: $body);
    }

    /** POST /api/v1/product-types/{type}/products · operationId: productTypeEngine_createTypedProduct · requires bearer JWT (tenant scoping server-side via RLS) */
    public function productTypeEngine_createTypedProduct(string $type, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/product-types/{type}/products', ['type' => $type], body: $body);
    }

    /** POST /api/v1/product-types/{type}/validate · operationId: productTypeEngine_validateType · requires bearer JWT (tenant scoping server-side via RLS) */
    public function productTypeEngine_validateType(string $type, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/product-types/{type}/validate', ['type' => $type], body: $body);
    }

    /** GET /api/v1/product-types/products/{productId} · operationId: productTypeEngine_getTypedProduct · requires bearer JWT (tenant scoping server-side via RLS) */
    public function productTypeEngine_getTypedProduct(string $productId): mixed
    {
        return $this->client->request('GET', '/api/v1/product-types/products/{productId}', ['productId' => $productId]);
    }

    /** GET /api/v1/products · operationId: product_listProducts · public endpoint (no bearer token required) */
    public function product_listProducts(): mixed
    {
        return $this->client->request('GET', '/api/v1/products');
    }

    /** POST /api/v1/products · operationId: product_createProduct · requires bearer JWT (tenant scoping server-side via RLS) */
    public function product_createProduct(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/products', body: $body);
    }

    /** GET /api/v1/products/{id} · operationId: product_getProduct · public endpoint (no bearer token required) */
    public function product_getProduct(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/products/{id}', ['id' => $id]);
    }

    /** PUT /api/v1/products/{id} · operationId: product_updateProduct · requires bearer JWT (tenant scoping server-side via RLS) */
    public function product_updateProduct(string $id, array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/products/{id}', ['id' => $id], body: $body);
    }

    /** DELETE /api/v1/products/{id} · operationId: product_deleteProduct · requires bearer JWT (tenant scoping server-side via RLS) */
    public function product_deleteProduct(string $id): mixed
    {
        return $this->client->request('DELETE', '/api/v1/products/{id}', ['id' => $id]);
    }

    /** GET /api/v1/products/{id}/frequently-bought-with · operationId: productDiscovery_frequentlyPurchasedHandler · public endpoint (no bearer token required) */
    public function productDiscovery_frequentlyPurchasedHandler(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/products/{id}/frequently-bought-with', ['id' => $id]);
    }

    /** GET /api/v1/products/{id}/offers · operationId: product_getProductOffers · public endpoint (no bearer token required) */
    public function product_getProductOffers(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/products/{id}/offers', ['id' => $id]);
    }

    /** GET /api/v1/products/{id}/questions · operationId: product_listProductQuestions · public endpoint (no bearer token required) */
    public function product_listProductQuestions(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/products/{id}/questions', ['id' => $id]);
    }

    /** POST /api/v1/products/{id}/questions · operationId: product_askProductQuestion · requires bearer JWT (tenant scoping server-side via RLS) */
    public function product_askProductQuestion(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/products/{id}/questions', ['id' => $id], body: $body);
    }

    /** POST /api/v1/products/{id}/questions/{questionId}/answers · operationId: product_answerProductQuestion · requires bearer JWT (tenant scoping server-side via RLS) */
    public function product_answerProductQuestion(string $id, string $questionId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/products/{id}/questions/{questionId}/answers', ['id' => $id, 'questionId' => $questionId], body: $body);
    }

    /** PUT /api/v1/products/{id}/reaction · operationId: product_setReaction · requires bearer JWT (tenant scoping server-side via RLS) */
    public function product_setReaction(string $id, array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/products/{id}/reaction', ['id' => $id], body: $body);
    }

    /** GET /api/v1/products/{id}/reactions · operationId: product_getReactions · public endpoint (no bearer token required) */
    public function product_getReactions(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/products/{id}/reactions', ['id' => $id]);
    }

    /** GET /api/v1/products/{id}/similar · operationId: productDiscovery_similarHandler · public endpoint (no bearer token required) */
    public function productDiscovery_similarHandler(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/products/{id}/similar', ['id' => $id]);
    }

    /** POST /api/v1/products/bulk-csv · operationId: product_bulkUploadCsv · requires bearer JWT (tenant scoping server-side via RLS) */
    public function product_bulkUploadCsv(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/products/bulk-csv', body: $body);
    }

    /** GET /api/v1/products/categories · operationId: product_listCategories · public endpoint (no bearer token required) */
    public function product_listCategories(): mixed
    {
        return $this->client->request('GET', '/api/v1/products/categories');
    }

    /** POST /api/v1/products/categories · operationId: product_createCategory · requires bearer JWT (tenant scoping server-side via RLS) */
    public function product_createCategory(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/products/categories', body: $body);
    }

    /** PATCH /api/v1/products/categories/{id} · operationId: product_updateCategory · requires bearer JWT (tenant scoping server-side via RLS) */
    public function product_updateCategory(string $id, array $body): mixed
    {
        return $this->client->request('PATCH', '/api/v1/products/categories/{id}', ['id' => $id], body: $body);
    }

    /** GET /api/v1/products/categories/manage · operationId: product_listManagedCategories · requires bearer JWT (tenant scoping server-side via RLS) */
    public function product_listManagedCategories(): mixed
    {
        return $this->client->request('GET', '/api/v1/products/categories/manage');
    }

    /** GET /api/v1/products/compare · operationId: product_compareProducts · public endpoint (no bearer token required) */
    public function product_compareProducts(): mixed
    {
        return $this->client->request('GET', '/api/v1/products/compare');
    }

    /** GET /api/v1/products/compare/saved · operationId: product_getSavedComparison · requires bearer JWT (tenant scoping server-side via RLS) */
    public function product_getSavedComparison(): mixed
    {
        return $this->client->request('GET', '/api/v1/products/compare/saved');
    }

    /** POST /api/v1/products/compare/saved · operationId: product_addSavedComparison · requires bearer JWT (tenant scoping server-side via RLS) */
    public function product_addSavedComparison(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/products/compare/saved', body: $body);
    }

    /** DELETE /api/v1/products/compare/saved/{productId} · operationId: product_removeSavedComparison · requires bearer JWT (tenant scoping server-side via RLS) */
    public function product_removeSavedComparison(string $productId): mixed
    {
        return $this->client->request('DELETE', '/api/v1/products/compare/saved/{productId}', ['productId' => $productId]);
    }

    /** POST /api/v1/products/media-upload · operationId: product_uploadProductMedia · requires bearer JWT (tenant scoping server-side via RLS) */
    public function product_uploadProductMedia(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/products/media-upload', body: $body);
    }

    /** GET /api/v1/products/reactions · operationId: product_listReactions · public endpoint (no bearer token required) */
    public function product_listReactions(): mixed
    {
        return $this->client->request('GET', '/api/v1/products/reactions');
    }

    /** GET /api/v1/professional-services/bookings · operationId: professionalService_bookings · requires bearer JWT (tenant scoping server-side via RLS) */
    public function professionalService_bookings(): mixed
    {
        return $this->client->request('GET', '/api/v1/professional-services/bookings');
    }

    /** POST /api/v1/professional-services/listings · operationId: professionalService_createListing · requires bearer JWT (tenant scoping server-side via RLS) */
    public function professionalService_createListing(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/professional-services/listings', body: $body);
    }

    /** GET /api/v1/professional-services/listings/{id} · operationId: professionalService_getListing · public endpoint (no bearer token required) */
    public function professionalService_getListing(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/professional-services/listings/{id}', ['id' => $id]);
    }

    /** PATCH /api/v1/professional-services/listings/{id} · operationId: professionalService_updateListing · requires bearer JWT (tenant scoping server-side via RLS) */
    public function professionalService_updateListing(string $id, array $body): mixed
    {
        return $this->client->request('PATCH', '/api/v1/professional-services/listings/{id}', ['id' => $id], body: $body);
    }

    /** GET /api/v1/professional-services/listings/{id}/availability · operationId: professionalService_availability · public endpoint (no bearer token required) */
    public function professionalService_availability(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/professional-services/listings/{id}/availability', ['id' => $id]);
    }

    /** POST /api/v1/professional-services/listings/{id}/book · operationId: professionalService_book · requires bearer JWT (tenant scoping server-side via RLS) */
    public function professionalService_book(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/professional-services/listings/{id}/book', ['id' => $id], body: $body);
    }

    /** GET /api/v1/professional-services/my-listings · operationId: professionalService_myListings · requires bearer JWT (tenant scoping server-side via RLS) */
    public function professionalService_myListings(): mixed
    {
        return $this->client->request('GET', '/api/v1/professional-services/my-listings');
    }

    /** GET /api/v1/professional-services/profile · operationId: professionalService_getMyProfile · requires bearer JWT (tenant scoping server-side via RLS) */
    public function professionalService_getMyProfile(): mixed
    {
        return $this->client->request('GET', '/api/v1/professional-services/profile');
    }

    /** PUT /api/v1/professional-services/profile · operationId: professionalService_upsertProfile · requires bearer JWT (tenant scoping server-side via RLS) */
    public function professionalService_upsertProfile(array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/professional-services/profile', body: $body);
    }

    /** GET /api/v1/professional-services/profiles/{userId} · operationId: professionalService_getProfile · public endpoint (no bearer token required) */
    public function professionalService_getProfile(string $userId): mixed
    {
        return $this->client->request('GET', '/api/v1/professional-services/profiles/{userId}', ['userId' => $userId]);
    }

    /** POST /api/v1/professional-services/reindex · operationId: professionalService_reindex · requires bearer JWT (tenant scoping server-side via RLS) */
    public function professionalService_reindex(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/professional-services/reindex', body: $body);
    }

    /** GET /api/v1/promotions · operationId: promotion_listPromotions · requires bearer JWT (tenant scoping server-side via RLS) */
    public function promotion_listPromotions(): mixed
    {
        return $this->client->request('GET', '/api/v1/promotions');
    }

    /** POST /api/v1/promotions · operationId: promotion_createPromotion · requires bearer JWT (tenant scoping server-side via RLS) */
    public function promotion_createPromotion(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/promotions', body: $body);
    }

    /** POST /api/v1/promotions/{id}/apply · operationId: promotion_validateAndApply_2 · requires bearer JWT (tenant scoping server-side via RLS) */
    public function promotion_validateAndApply_2(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/promotions/{id}/apply', ['id' => $id], body: $body);
    }

    /** GET /api/v1/promotions/{id}/validate · operationId: promotion_validateAndApply · requires bearer JWT (tenant scoping server-side via RLS) */
    public function promotion_validateAndApply(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/promotions/{id}/validate', ['id' => $id]);
    }

    /** GET /api/v1/promotions/mine · operationId: promotion_listMyPromotions · requires bearer JWT (tenant scoping server-side via RLS) */
    public function promotion_listMyPromotions(): mixed
    {
        return $this->client->request('GET', '/api/v1/promotions/mine');
    }

    /** GET /api/v1/public/invoices/{token} · operationId: invoice_viewInvoiceByToken · public endpoint (no bearer token required) */
    public function invoice_viewInvoiceByToken(string $token): mixed
    {
        return $this->client->request('GET', '/api/v1/public/invoices/{token}', ['token' => $token]);
    }

    /** GET /api/v1/public/invoices/{token}/pdf · operationId: invoice_downloadInvoicePdfByToken · public endpoint (no bearer token required) */
    public function invoice_downloadInvoicePdfByToken(string $token): mixed
    {
        return $this->client->request('GET', '/api/v1/public/invoices/{token}/pdf', ['token' => $token]);
    }

    /** GET /api/v1/realtime/events · operationId: realtime_listEvents · requires bearer JWT (tenant scoping server-side via RLS) */
    public function realtime_listEvents(): mixed
    {
        return $this->client->request('GET', '/api/v1/realtime/events');
    }

    /** POST /api/v1/recommendations/assistant · operationId: aiRecommendation_assistant · public endpoint (no bearer token required) */
    public function aiRecommendation_assistant(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/recommendations/assistant', body: $body);
    }

    /** GET /api/v1/recommendations/for-you/{userId} · operationId: aiRecommendation_forYou · requires bearer JWT (tenant scoping server-side via RLS) */
    public function aiRecommendation_forYou(string $userId): mixed
    {
        return $this->client->request('GET', '/api/v1/recommendations/for-you/{userId}', ['userId' => $userId]);
    }

    /** GET /api/v1/recommendations/frequently-bought/{productId} · operationId: aiRecommendation_frequentlyBought · public endpoint (no bearer token required) */
    public function aiRecommendation_frequentlyBought(string $productId): mixed
    {
        return $this->client->request('GET', '/api/v1/recommendations/frequently-bought/{productId}', ['productId' => $productId]);
    }

    /** GET /api/v1/recommendations/similar/{productId} · operationId: aiRecommendation_similar · public endpoint (no bearer token required) */
    public function aiRecommendation_similar(string $productId): mixed
    {
        return $this->client->request('GET', '/api/v1/recommendations/similar/{productId}', ['productId' => $productId]);
    }

    /** GET /api/v1/refunds · operationId: refund_listRefunds · requires bearer JWT (tenant scoping server-side via RLS) */
    public function refund_listRefunds(): mixed
    {
        return $this->client->request('GET', '/api/v1/refunds');
    }

    /** POST /api/v1/refunds · operationId: refund_requestRefund · requires bearer JWT (tenant scoping server-side via RLS) */
    public function refund_requestRefund(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/refunds', body: $body);
    }

    /** PUT /api/v1/refunds/{id}/approve · operationId: refund_approveRefund · requires bearer JWT (tenant scoping server-side via RLS) */
    public function refund_approveRefund(string $id, array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/refunds/{id}/approve', ['id' => $id], body: $body);
    }

    /** PUT /api/v1/refunds/{id}/reject · operationId: refund_rejectRefund · requires bearer JWT (tenant scoping server-side via RLS) */
    public function refund_rejectRefund(string $id, array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/refunds/{id}/reject', ['id' => $id], body: $body);
    }

    /** GET /api/v1/reliability/error-budgets · operationId: reliabilityPlatform_listBudgets · requires bearer JWT (tenant scoping server-side via RLS) */
    public function reliabilityPlatform_listBudgets(): mixed
    {
        return $this->client->request('GET', '/api/v1/reliability/error-budgets');
    }

    /** POST /api/v1/reliability/error-budgets · operationId: reliabilityPlatform_upsertBudget · requires bearer JWT (tenant scoping server-side via RLS) */
    public function reliabilityPlatform_upsertBudget(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/reliability/error-budgets', body: $body);
    }

    /** GET /api/v1/reliability/rcas · operationId: reliabilityPlatform_listRcas · requires bearer JWT (tenant scoping server-side via RLS) */
    public function reliabilityPlatform_listRcas(): mixed
    {
        return $this->client->request('GET', '/api/v1/reliability/rcas');
    }

    /** POST /api/v1/reliability/rcas · operationId: reliabilityPlatform_createRca · requires bearer JWT (tenant scoping server-side via RLS) */
    public function reliabilityPlatform_createRca(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/reliability/rcas', body: $body);
    }

    /** GET /api/v1/reserved-standards · operationId: futureReadyStandards_listStandards · requires bearer JWT (tenant scoping server-side via RLS) */
    public function futureReadyStandards_listStandards(): mixed
    {
        return $this->client->request('GET', '/api/v1/reserved-standards');
    }

    /** PATCH /api/v1/reserved-standards/{id}/notes · operationId: futureReadyStandards_updateNotes · requires bearer JWT (tenant scoping server-side via RLS) */
    public function futureReadyStandards_updateNotes(string $id, array $body): mixed
    {
        return $this->client->request('PATCH', '/api/v1/reserved-standards/{id}/notes', ['id' => $id], body: $body);
    }

    /** PATCH /api/v1/reserved-standards/{id}/status · operationId: futureReadyStandards_updateStatus · requires bearer JWT (tenant scoping server-side via RLS) */
    public function futureReadyStandards_updateStatus(string $id, array $body): mixed
    {
        return $this->client->request('PATCH', '/api/v1/reserved-standards/{id}/status', ['id' => $id], body: $body);
    }

    /** POST /api/v1/reserved-standards/seed · operationId: futureReadyStandards_seedStandards · requires bearer JWT (tenant scoping server-side via RLS) */
    public function futureReadyStandards_seedStandards(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/reserved-standards/seed', body: $body);
    }

    /** GET /api/v1/retail/branches · operationId: retail_listBranches · requires bearer JWT (tenant scoping server-side via RLS) */
    public function retail_listBranches(): mixed
    {
        return $this->client->request('GET', '/api/v1/retail/branches');
    }

    /** POST /api/v1/retail/branches · operationId: retail_createBranch · requires bearer JWT (tenant scoping server-side via RLS) */
    public function retail_createBranch(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/retail/branches', body: $body);
    }

    /** PUT /api/v1/retail/branches/{id} · operationId: retail_updateBranch · requires bearer JWT (tenant scoping server-side via RLS) */
    public function retail_updateBranch(string $id, array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/retail/branches/{id}', ['id' => $id], body: $body);
    }

    /** GET /api/v1/retail/cashiers · operationId: retail_listCashiers · requires bearer JWT (tenant scoping server-side via RLS) */
    public function retail_listCashiers(): mixed
    {
        return $this->client->request('GET', '/api/v1/retail/cashiers');
    }

    /** POST /api/v1/retail/cashiers · operationId: retail_createCashier · requires bearer JWT (tenant scoping server-side via RLS) */
    public function retail_createCashier(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/retail/cashiers', body: $body);
    }

    /** PATCH /api/v1/retail/cashiers/{id}/status · operationId: retail_setCashierStatus · requires bearer JWT (tenant scoping server-side via RLS) */
    public function retail_setCashierStatus(string $id, array $body): mixed
    {
        return $this->client->request('PATCH', '/api/v1/retail/cashiers/{id}/status', ['id' => $id], body: $body);
    }

    /** POST /api/v1/retail/demo/seed · operationId: retail_seedDemo · requires bearer JWT (tenant scoping server-side via RLS) */
    public function retail_seedDemo(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/retail/demo/seed', body: $body);
    }

    /** GET /api/v1/retail/goods-receipts · operationId: retail_listReceipts · requires bearer JWT (tenant scoping server-side via RLS) */
    public function retail_listReceipts(): mixed
    {
        return $this->client->request('GET', '/api/v1/retail/goods-receipts');
    }

    /** GET /api/v1/retail/inventory · operationId: retail_listInventory · requires bearer JWT (tenant scoping server-side via RLS) */
    public function retail_listInventory(): mixed
    {
        return $this->client->request('GET', '/api/v1/retail/inventory');
    }

    /** GET /api/v1/retail/inventory/availability · operationId: retail_availability · requires bearer JWT (tenant scoping server-side via RLS) */
    public function retail_availability(): mixed
    {
        return $this->client->request('GET', '/api/v1/retail/inventory/availability');
    }

    /** GET /api/v1/retail/inventory/movements · operationId: retail_listMovements · requires bearer JWT (tenant scoping server-side via RLS) */
    public function retail_listMovements(): mixed
    {
        return $this->client->request('GET', '/api/v1/retail/inventory/movements');
    }

    /** PUT /api/v1/retail/inventory/stock · operationId: retail_setStock · requires bearer JWT (tenant scoping server-side via RLS) */
    public function retail_setStock(array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/retail/inventory/stock', body: $body);
    }

    /** GET /api/v1/retail/pos-session · operationId: retail_myCashier · requires bearer JWT (tenant scoping server-side via RLS) */
    public function retail_myCashier(): mixed
    {
        return $this->client->request('GET', '/api/v1/retail/pos-session');
    }

    /** GET /api/v1/retail/purchase-orders · operationId: retail_listPos · requires bearer JWT (tenant scoping server-side via RLS) */
    public function retail_listPos(): mixed
    {
        return $this->client->request('GET', '/api/v1/retail/purchase-orders');
    }

    /** POST /api/v1/retail/purchase-orders · operationId: retail_createPo · requires bearer JWT (tenant scoping server-side via RLS) */
    public function retail_createPo(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/retail/purchase-orders', body: $body);
    }

    /** POST /api/v1/retail/purchase-orders/{id}/advance · operationId: retail_advancePo · requires bearer JWT (tenant scoping server-side via RLS) */
    public function retail_advancePo(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/retail/purchase-orders/{id}/advance', ['id' => $id], body: $body);
    }

    /** POST /api/v1/retail/purchase-orders/{id}/receive · operationId: retail_receivePo · requires bearer JWT (tenant scoping server-side via RLS) */
    public function retail_receivePo(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/retail/purchase-orders/{id}/receive', ['id' => $id], body: $body);
    }

    /** GET /api/v1/retail/reports/discrepancies · operationId: retail_discrepancies · requires bearer JWT (tenant scoping server-side via RLS) */
    public function retail_discrepancies(): mixed
    {
        return $this->client->request('GET', '/api/v1/retail/reports/discrepancies');
    }

    /** GET /api/v1/retail/reports/products · operationId: retail_productPerformance · requires bearer JWT (tenant scoping server-side via RLS) */
    public function retail_productPerformance(): mixed
    {
        return $this->client->request('GET', '/api/v1/retail/reports/products');
    }

    /** GET /api/v1/retail/reports/sales · operationId: retail_salesOverview · requires bearer JWT (tenant scoping server-side via RLS) */
    public function retail_salesOverview(): mixed
    {
        return $this->client->request('GET', '/api/v1/retail/reports/sales');
    }

    /** GET /api/v1/retail/reports/valuation · operationId: retail_inventoryValuation · requires bearer JWT (tenant scoping server-side via RLS) */
    public function retail_inventoryValuation(): mixed
    {
        return $this->client->request('GET', '/api/v1/retail/reports/valuation');
    }

    /** GET /api/v1/retail/returns · operationId: retail_listReturns · requires bearer JWT (tenant scoping server-side via RLS) */
    public function retail_listReturns(): mixed
    {
        return $this->client->request('GET', '/api/v1/retail/returns');
    }

    /** GET /api/v1/retail/shifts · operationId: retail_get_shifts · requires bearer JWT (tenant scoping server-side via RLS) */
    public function retail_get_shifts(): mixed
    {
        return $this->client->request('GET', '/api/v1/retail/shifts');
    }

    /** GET /api/v1/retail/stores · operationId: retail_listStores · requires bearer JWT (tenant scoping server-side via RLS) */
    public function retail_listStores(): mixed
    {
        return $this->client->request('GET', '/api/v1/retail/stores');
    }

    /** POST /api/v1/retail/stores · operationId: retail_createStore · requires bearer JWT (tenant scoping server-side via RLS) */
    public function retail_createStore(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/retail/stores', body: $body);
    }

    /** PUT /api/v1/retail/stores/{id} · operationId: retail_updateStore · requires bearer JWT (tenant scoping server-side via RLS) */
    public function retail_updateStore(string $id, array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/retail/stores/{id}', ['id' => $id], body: $body);
    }

    /** POST /api/v1/retail/supplier-returns · operationId: retail_supplierReturn · requires bearer JWT (tenant scoping server-side via RLS) */
    public function retail_supplierReturn(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/retail/supplier-returns', body: $body);
    }

    /** GET /api/v1/retail/suppliers · operationId: retail_listSuppliers · requires bearer JWT (tenant scoping server-side via RLS) */
    public function retail_listSuppliers(): mixed
    {
        return $this->client->request('GET', '/api/v1/retail/suppliers');
    }

    /** POST /api/v1/retail/suppliers · operationId: retail_createSupplier · requires bearer JWT (tenant scoping server-side via RLS) */
    public function retail_createSupplier(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/retail/suppliers', body: $body);
    }

    /** PUT /api/v1/retail/suppliers/{id} · operationId: retail_updateSupplier · requires bearer JWT (tenant scoping server-side via RLS) */
    public function retail_updateSupplier(string $id, array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/retail/suppliers/{id}', ['id' => $id], body: $body);
    }

    /** GET /api/v1/retail/terminals · operationId: retail_listTerminals · requires bearer JWT (tenant scoping server-side via RLS) */
    public function retail_listTerminals(): mixed
    {
        return $this->client->request('GET', '/api/v1/retail/terminals');
    }

    /** POST /api/v1/retail/terminals · operationId: retail_registerTerminal · requires bearer JWT (tenant scoping server-side via RLS) */
    public function retail_registerTerminal(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/retail/terminals', body: $body);
    }

    /** PATCH /api/v1/retail/terminals/{id}/status · operationId: retail_setTerminalStatus · requires bearer JWT (tenant scoping server-side via RLS) */
    public function retail_setTerminalStatus(string $id, array $body): mixed
    {
        return $this->client->request('PATCH', '/api/v1/retail/terminals/{id}/status', ['id' => $id], body: $body);
    }

    /** GET /api/v1/retail/transactions · operationId: retail_listTransactions · requires bearer JWT (tenant scoping server-side via RLS) */
    public function retail_listTransactions(): mixed
    {
        return $this->client->request('GET', '/api/v1/retail/transactions');
    }

    /** GET /api/v1/retail/transfers · operationId: retail_listTransfers · requires bearer JWT (tenant scoping server-side via RLS) */
    public function retail_listTransfers(): mixed
    {
        return $this->client->request('GET', '/api/v1/retail/transfers');
    }

    /** POST /api/v1/retail/transfers · operationId: retail_createTransfer · requires bearer JWT (tenant scoping server-side via RLS) */
    public function retail_createTransfer(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/retail/transfers', body: $body);
    }

    /** POST /api/v1/retail/transfers/{id}/advance · operationId: retail_advanceTransfer · requires bearer JWT (tenant scoping server-side via RLS) */
    public function retail_advanceTransfer(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/retail/transfers/{id}/advance', ['id' => $id], body: $body);
    }

    /** GET /api/v1/returns · operationId: returnRequest_listReturns · requires bearer JWT (tenant scoping server-side via RLS) */
    public function returnRequest_listReturns(): mixed
    {
        return $this->client->request('GET', '/api/v1/returns');
    }

    /** POST /api/v1/returns · operationId: returnRequest_createReturn · requires bearer JWT (tenant scoping server-side via RLS) */
    public function returnRequest_createReturn(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/returns', body: $body);
    }

    /** POST /api/v1/returns/{id}/inspect · operationId: returnRequest_inspect · requires bearer JWT (tenant scoping server-side via RLS) */
    public function returnRequest_inspect(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/returns/{id}/inspect', ['id' => $id], body: $body);
    }

    /** POST /api/v1/returns/{id}/label · operationId: returnRequest_label · requires bearer JWT (tenant scoping server-side via RLS) */
    public function returnRequest_label(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/returns/{id}/label', ['id' => $id], body: $body);
    }

    /** POST /api/v1/returns/{id}/transition · operationId: returnRequest_transition · requires bearer JWT (tenant scoping server-side via RLS) */
    public function returnRequest_transition(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/returns/{id}/transition', ['id' => $id], body: $body);
    }

    /** GET /api/v1/revenue-guardian/activities · operationId: revenueGuardian_listActivities · requires bearer JWT (tenant scoping server-side via RLS) */
    public function revenueGuardian_listActivities(): mixed
    {
        return $this->client->request('GET', '/api/v1/revenue-guardian/activities');
    }

    /** POST /api/v1/revenue-guardian/activities · operationId: revenueGuardian_recordActivity · requires bearer JWT (tenant scoping server-side via RLS) */
    public function revenueGuardian_recordActivity(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/revenue-guardian/activities', body: $body);
    }

    /** GET /api/v1/revenue-guardian/aging · operationId: revenueGuardian_listAging · requires bearer JWT (tenant scoping server-side via RLS) */
    public function revenueGuardian_listAging(): mixed
    {
        return $this->client->request('GET', '/api/v1/revenue-guardian/aging');
    }

    /** POST /api/v1/revenue-guardian/aging · operationId: revenueGuardian_recordAging · requires bearer JWT (tenant scoping server-side via RLS) */
    public function revenueGuardian_recordAging(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/revenue-guardian/aging', body: $body);
    }

    /** GET /api/v1/revenue-guardian/cases · operationId: revenueGuardian_listCases · requires bearer JWT (tenant scoping server-side via RLS) */
    public function revenueGuardian_listCases(): mixed
    {
        return $this->client->request('GET', '/api/v1/revenue-guardian/cases');
    }

    /** POST /api/v1/revenue-guardian/cases · operationId: revenueGuardian_createCase · requires bearer JWT (tenant scoping server-side via RLS) */
    public function revenueGuardian_createCase(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/revenue-guardian/cases', body: $body);
    }

    /** PATCH /api/v1/revenue-guardian/cases/{id} · operationId: revenueGuardian_updateCase · requires bearer JWT (tenant scoping server-side via RLS) */
    public function revenueGuardian_updateCase(string $id, array $body): mixed
    {
        return $this->client->request('PATCH', '/api/v1/revenue-guardian/cases/{id}', ['id' => $id], body: $body);
    }

    /** GET /api/v1/revenue-guardian/config · operationId: revenueGuardian_getConfig · requires bearer JWT (tenant scoping server-side via RLS) */
    public function revenueGuardian_getConfig(): mixed
    {
        return $this->client->request('GET', '/api/v1/revenue-guardian/config');
    }

    /** POST /api/v1/revenue-guardian/config · operationId: revenueGuardian_upsertConfig · requires bearer JWT (tenant scoping server-side via RLS) */
    public function revenueGuardian_upsertConfig(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/revenue-guardian/config', body: $body);
    }

    /** GET /api/v1/revenue-guardian/dashboard · operationId: revenueGuardian_dashboard · requires bearer JWT (tenant scoping server-side via RLS) */
    public function revenueGuardian_dashboard(): mixed
    {
        return $this->client->request('GET', '/api/v1/revenue-guardian/dashboard');
    }

    /** GET /api/v1/revenue-guardian/executive-summaries · operationId: revenueGuardian_listSummaries · requires bearer JWT (tenant scoping server-side via RLS) */
    public function revenueGuardian_listSummaries(): mixed
    {
        return $this->client->request('GET', '/api/v1/revenue-guardian/executive-summaries');
    }

    /** POST /api/v1/revenue-guardian/executive-summaries · operationId: revenueGuardian_createSummary · requires bearer JWT (tenant scoping server-side via RLS) */
    public function revenueGuardian_createSummary(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/revenue-guardian/executive-summaries', body: $body);
    }

    /** GET /api/v1/revenue-guardian/forecasts · operationId: revenueGuardian_listForecasts · requires bearer JWT (tenant scoping server-side via RLS) */
    public function revenueGuardian_listForecasts(): mixed
    {
        return $this->client->request('GET', '/api/v1/revenue-guardian/forecasts');
    }

    /** POST /api/v1/revenue-guardian/forecasts · operationId: revenueGuardian_upsertForecast · requires bearer JWT (tenant scoping server-side via RLS) */
    public function revenueGuardian_upsertForecast(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/revenue-guardian/forecasts', body: $body);
    }

    /** GET /api/v1/revenue-guardian/leakage · operationId: revenueGuardian_listLeakage · requires bearer JWT (tenant scoping server-side via RLS) */
    public function revenueGuardian_listLeakage(): mixed
    {
        return $this->client->request('GET', '/api/v1/revenue-guardian/leakage');
    }

    /** POST /api/v1/revenue-guardian/leakage · operationId: revenueGuardian_createLeakage · requires bearer JWT (tenant scoping server-side via RLS) */
    public function revenueGuardian_createLeakage(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/revenue-guardian/leakage', body: $body);
    }

    /** POST /api/v1/revenue-guardian/leakage/{id}/resolve · operationId: revenueGuardian_resolveLeakage · requires bearer JWT (tenant scoping server-side via RLS) */
    public function revenueGuardian_resolveLeakage(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/revenue-guardian/leakage/{id}/resolve', ['id' => $id], body: $body);
    }

    /** GET /api/v1/revenue-guardian/profiles · operationId: revenueGuardian_listProfiles · requires bearer JWT (tenant scoping server-side via RLS) */
    public function revenueGuardian_listProfiles(): mixed
    {
        return $this->client->request('GET', '/api/v1/revenue-guardian/profiles');
    }

    /** POST /api/v1/revenue-guardian/profiles · operationId: revenueGuardian_upsertProfile · requires bearer JWT (tenant scoping server-side via RLS) */
    public function revenueGuardian_upsertProfile(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/revenue-guardian/profiles', body: $body);
    }

    /** POST /api/v1/revenue-guardian/profiles/{customerId}/risk · operationId: revenueGuardian_updateRisk · requires bearer JWT (tenant scoping server-side via RLS) */
    public function revenueGuardian_updateRisk(string $customerId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/revenue-guardian/profiles/{customerId}/risk', ['customerId' => $customerId], body: $body);
    }

    /** GET /api/v1/revenue-guardian/promises · operationId: revenueGuardian_listPromises · requires bearer JWT (tenant scoping server-side via RLS) */
    public function revenueGuardian_listPromises(): mixed
    {
        return $this->client->request('GET', '/api/v1/revenue-guardian/promises');
    }

    /** POST /api/v1/revenue-guardian/promises · operationId: revenueGuardian_createPromise · requires bearer JWT (tenant scoping server-side via RLS) */
    public function revenueGuardian_createPromise(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/revenue-guardian/promises', body: $body);
    }

    /** POST /api/v1/revenue-guardian/promises/monitor · operationId: revenueGuardian_monitorPromises · requires bearer JWT (tenant scoping server-side via RLS) */
    public function revenueGuardian_monitorPromises(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/revenue-guardian/promises/monitor', body: $body);
    }

    /** GET /api/v1/revenue-guardian/recommendations · operationId: revenueGuardian_listRecommendations · requires bearer JWT (tenant scoping server-side via RLS) */
    public function revenueGuardian_listRecommendations(): mixed
    {
        return $this->client->request('GET', '/api/v1/revenue-guardian/recommendations');
    }

    /** POST /api/v1/revenue-guardian/recommendations · operationId: revenueGuardian_createRecommendation · requires bearer JWT (tenant scoping server-side via RLS) */
    public function revenueGuardian_createRecommendation(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/revenue-guardian/recommendations', body: $body);
    }

    /** GET /api/v1/revenue-guardian/workforce · operationId: revenueGuardian_listWorkforce · requires bearer JWT (tenant scoping server-side via RLS) */
    public function revenueGuardian_listWorkforce(): mixed
    {
        return $this->client->request('GET', '/api/v1/revenue-guardian/workforce');
    }

    /** POST /api/v1/revenue-guardian/workforce · operationId: revenueGuardian_registerWorkforce · requires bearer JWT (tenant scoping server-side via RLS) */
    public function revenueGuardian_registerWorkforce(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/revenue-guardian/workforce', body: $body);
    }

    /** POST /api/v1/reviews · operationId: review_createReview · requires bearer JWT (tenant scoping server-side via RLS) */
    public function review_createReview(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/reviews', body: $body);
    }

    /** PUT /api/v1/reviews/{id} · operationId: review_updateReview · requires bearer JWT (tenant scoping server-side via RLS) */
    public function review_updateReview(string $id, array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/reviews/{id}', ['id' => $id], body: $body);
    }

    /** DELETE /api/v1/reviews/{id} · operationId: review_deleteReview · requires bearer JWT (tenant scoping server-side via RLS) */
    public function review_deleteReview(string $id): mixed
    {
        return $this->client->request('DELETE', '/api/v1/reviews/{id}', ['id' => $id]);
    }

    /** POST /api/v1/reviews/{id}/helpful · operationId: review_toggleHelpful · requires bearer JWT (tenant scoping server-side via RLS) */
    public function review_toggleHelpful(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/reviews/{id}/helpful', ['id' => $id], body: $body);
    }

    /** POST /api/v1/reviews/{id}/reply · operationId: review_replyToReview · requires bearer JWT (tenant scoping server-side via RLS) */
    public function review_replyToReview(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/reviews/{id}/reply', ['id' => $id], body: $body);
    }

    /** PUT /api/v1/reviews/admin/{id}/status · operationId: review_adminSetReviewStatus · requires bearer JWT (tenant scoping server-side via RLS) */
    public function review_adminSetReviewStatus(string $id, array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/reviews/admin/{id}/status', ['id' => $id], body: $body);
    }

    /** GET /api/v1/reviews/admin/all · operationId: review_adminListReviews · requires bearer JWT (tenant scoping server-side via RLS) */
    public function review_adminListReviews(): mixed
    {
        return $this->client->request('GET', '/api/v1/reviews/admin/all');
    }

    /** GET /api/v1/reviews/me · operationId: review_listMyReviews · requires bearer JWT (tenant scoping server-side via RLS) */
    public function review_listMyReviews(): mixed
    {
        return $this->client->request('GET', '/api/v1/reviews/me');
    }

    /** GET /api/v1/reviews/product/{productId} · operationId: review_listProductReviews · public endpoint (no bearer token required) */
    public function review_listProductReviews(string $productId): mixed
    {
        return $this->client->request('GET', '/api/v1/reviews/product/{productId}', ['productId' => $productId]);
    }

    /** POST /api/v1/reviews/upload-photo · operationId: review_uploadReviewPhoto · requires bearer JWT (tenant scoping server-side via RLS) */
    public function review_uploadReviewPhoto(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/reviews/upload-photo', body: $body);
    }

    /** GET /api/v1/search · operationId: search_search · public endpoint (no bearer token required) */
    public function search_search(): mixed
    {
        return $this->client->request('GET', '/api/v1/search');
    }

    /** POST /api/v1/search-intelligence/analytics · operationId: searchIntelligence_recordAnalytics · requires bearer JWT (tenant scoping server-side via RLS) */
    public function searchIntelligence_recordAnalytics(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/search-intelligence/analytics', body: $body);
    }

    /** GET /api/v1/search-intelligence/index · operationId: searchIntelligence_listIndexes · requires bearer JWT (tenant scoping server-side via RLS) */
    public function searchIntelligence_listIndexes(): mixed
    {
        return $this->client->request('GET', '/api/v1/search-intelligence/index');
    }

    /** POST /api/v1/search-intelligence/index · operationId: searchIntelligence_createIndex · requires bearer JWT (tenant scoping server-side via RLS) */
    public function searchIntelligence_createIndex(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/search-intelligence/index', body: $body);
    }

    /** POST /api/v1/search-intelligence/saved · operationId: searchIntelligence_saveSearch · requires bearer JWT (tenant scoping server-side via RLS) */
    public function searchIntelligence_saveSearch(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/search-intelligence/saved', body: $body);
    }

    /** POST /api/v1/search-intelligence/suggestions · operationId: searchIntelligence_createSuggestion · requires bearer JWT (tenant scoping server-side via RLS) */
    public function searchIntelligence_createSuggestion(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/search-intelligence/suggestions', body: $body);
    }

    /** POST /api/v1/search-intelligence/synonyms · operationId: searchIntelligence_createSynonym · requires bearer JWT (tenant scoping server-side via RLS) */
    public function searchIntelligence_createSynonym(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/search-intelligence/synonyms', body: $body);
    }

    /** GET /api/v1/search/autocomplete · operationId: search_autocomplete · public endpoint (no bearer token required) */
    public function search_autocomplete(): mixed
    {
        return $this->client->request('GET', '/api/v1/search/autocomplete');
    }

    /** POST /api/v1/search/barcode · operationId: search_barcodeSearch · public endpoint (no bearer token required) */
    public function search_barcodeSearch(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/search/barcode', body: $body);
    }

    /** POST /api/v1/search/barcode/decode · operationId: search_barcodeDecode · public endpoint (no bearer token required) */
    public function search_barcodeDecode(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/search/barcode/decode', body: $body);
    }

    /** GET /api/v1/search/barcode/validate · operationId: search_barcodeValidate · public endpoint (no bearer token required) */
    public function search_barcodeValidate(): mixed
    {
        return $this->client->request('GET', '/api/v1/search/barcode/validate');
    }

    /** GET /api/v1/search/barcodes · operationId: search_listProductBarcodes · requires bearer JWT (tenant scoping server-side via RLS) */
    public function search_listProductBarcodes(): mixed
    {
        return $this->client->request('GET', '/api/v1/search/barcodes');
    }

    /** PUT /api/v1/search/barcodes · operationId: search_setProductBarcodes · requires bearer JWT (tenant scoping server-side via RLS) */
    public function search_setProductBarcodes(array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/search/barcodes', body: $body);
    }

    /** GET /api/v1/search/barcodes/availability · operationId: search_checkBarcodeAvailability · requires bearer JWT (tenant scoping server-side via RLS) */
    public function search_checkBarcodeAvailability(): mixed
    {
        return $this->client->request('GET', '/api/v1/search/barcodes/availability');
    }

    /** GET /api/v1/search/capabilities · operationId: search_capabilities · public endpoint (no bearer token required) */
    public function search_capabilities(): mixed
    {
        return $this->client->request('GET', '/api/v1/search/capabilities');
    }

    /** POST /api/v1/search/click · operationId: search_recordClick · public endpoint (no bearer token required) */
    public function search_recordClick(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/search/click', body: $body);
    }

    /** GET /api/v1/search/history · operationId: search_recentSearches · requires bearer JWT (tenant scoping server-side via RLS) */
    public function search_recentSearches(): mixed
    {
        return $this->client->request('GET', '/api/v1/search/history');
    }

    /** DELETE /api/v1/search/history · operationId: search_clearSearchHistory · requires bearer JWT (tenant scoping server-side via RLS) */
    public function search_clearSearchHistory(): mixed
    {
        return $this->client->request('DELETE', '/api/v1/search/history');
    }

    /** POST /api/v1/search/image · operationId: search_imageSearch · public endpoint (no bearer token required) */
    public function search_imageSearch(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/search/image', body: $body);
    }

    /** POST /api/v1/search/image/index · operationId: search_indexProductImage · requires bearer JWT (tenant scoping server-side via RLS) */
    public function search_indexProductImage(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/search/image/index', body: $body);
    }

    /** POST /api/v1/search/image/reindex · operationId: search_reindexAllImages · requires bearer JWT (tenant scoping server-side via RLS) */
    public function search_reindexAllImages(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/search/image/reindex', body: $body);
    }

    /** GET /api/v1/search/measurement · operationId: search_measurementSummary · requires bearer JWT (tenant scoping server-side via RLS) */
    public function search_measurementSummary(): mixed
    {
        return $this->client->request('GET', '/api/v1/search/measurement');
    }

    /** GET /api/v1/search/trending · operationId: search_trending · public endpoint (no bearer token required) */
    public function search_trending(): mixed
    {
        return $this->client->request('GET', '/api/v1/search/trending');
    }

    /** GET /api/v1/search/unified · operationId: search_unifiedSearch · public endpoint (no bearer token required) */
    public function search_unifiedSearch(): mixed
    {
        return $this->client->request('GET', '/api/v1/search/unified');
    }

    /** POST /api/v1/search/voice · operationId: search_voiceSearch · public endpoint (no bearer token required) */
    public function search_voiceSearch(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/search/voice', body: $body);
    }

    /** GET /api/v1/secrets/certificates · operationId: secretsKeyManagement_listCertificates · requires bearer JWT (tenant scoping server-side via RLS) */
    public function secretsKeyManagement_listCertificates(): mixed
    {
        return $this->client->request('GET', '/api/v1/secrets/certificates');
    }

    /** POST /api/v1/secrets/certificates · operationId: secretsKeyManagement_createCertificate · requires bearer JWT (tenant scoping server-side via RLS) */
    public function secretsKeyManagement_createCertificate(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/secrets/certificates', body: $body);
    }

    /** GET /api/v1/secrets/keys · operationId: secretsKeyManagement_listKeys · requires bearer JWT (tenant scoping server-side via RLS) */
    public function secretsKeyManagement_listKeys(): mixed
    {
        return $this->client->request('GET', '/api/v1/secrets/keys');
    }

    /** POST /api/v1/secrets/keys · operationId: secretsKeyManagement_createKey · requires bearer JWT (tenant scoping server-side via RLS) */
    public function secretsKeyManagement_createKey(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/secrets/keys', body: $body);
    }

    /** GET /api/v1/secrets/rotation-policies · operationId: secretsKeyManagement_listRotationPolicies · requires bearer JWT (tenant scoping server-side via RLS) */
    public function secretsKeyManagement_listRotationPolicies(): mixed
    {
        return $this->client->request('GET', '/api/v1/secrets/rotation-policies');
    }

    /** POST /api/v1/secrets/rotation-policies · operationId: secretsKeyManagement_createRotationPolicy · requires bearer JWT (tenant scoping server-side via RLS) */
    public function secretsKeyManagement_createRotationPolicy(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/secrets/rotation-policies', body: $body);
    }

    /** GET /api/v1/secrets/secrets · operationId: secretsKeyManagement_listSecrets · requires bearer JWT (tenant scoping server-side via RLS) */
    public function secretsKeyManagement_listSecrets(): mixed
    {
        return $this->client->request('GET', '/api/v1/secrets/secrets');
    }

    /** POST /api/v1/secrets/secrets · operationId: secretsKeyManagement_storeSecret · requires bearer JWT (tenant scoping server-side via RLS) */
    public function secretsKeyManagement_storeSecret(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/secrets/secrets', body: $body);
    }

    /** POST /api/v1/security-comm/actions · operationId: securityComm_moderatorAction · requires bearer JWT (tenant scoping server-side via RLS) */
    public function securityComm_moderatorAction(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/security-comm/actions', body: $body);
    }

    /** POST /api/v1/security-comm/attachments · operationId: securityComm_addAttachment · requires bearer JWT (tenant scoping server-side via RLS) */
    public function securityComm_addAttachment(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/security-comm/attachments', body: $body);
    }

    /** POST /api/v1/security-comm/calls/{id}/recordings · operationId: securityComm_addRecording · requires bearer JWT (tenant scoping server-side via RLS) */
    public function securityComm_addRecording(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/security-comm/calls/{id}/recordings', ['id' => $id], body: $body);
    }

    /** POST /api/v1/security-comm/calls/video · operationId: securityComm_startVideo · requires bearer JWT (tenant scoping server-side via RLS) */
    public function securityComm_startVideo(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/security-comm/calls/video', body: $body);
    }

    /** PUT /api/v1/security-comm/calls/video/{id}/end · operationId: securityComm_endVideo · requires bearer JWT (tenant scoping server-side via RLS) */
    public function securityComm_endVideo(string $id, array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/security-comm/calls/video/{id}/end', ['id' => $id], body: $body);
    }

    /** POST /api/v1/security-comm/calls/voice · operationId: securityComm_startVoice · requires bearer JWT (tenant scoping server-side via RLS) */
    public function securityComm_startVoice(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/security-comm/calls/voice', body: $body);
    }

    /** PUT /api/v1/security-comm/calls/voice/{id}/end · operationId: securityComm_endVoice · requires bearer JWT (tenant scoping server-side via RLS) */
    public function securityComm_endVoice(string $id, array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/security-comm/calls/voice/{id}/end', ['id' => $id], body: $body);
    }

    /** POST /api/v1/security-comm/investigations · operationId: securityComm_createInvestigation · requires bearer JWT (tenant scoping server-side via RLS) */
    public function securityComm_createInvestigation(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/security-comm/investigations', body: $body);
    }

    /** GET /api/v1/security-comm/reports · operationId: securityComm_listReports · requires bearer JWT (tenant scoping server-side via RLS) */
    public function securityComm_listReports(): mixed
    {
        return $this->client->request('GET', '/api/v1/security-comm/reports');
    }

    /** POST /api/v1/security-comm/reports · operationId: securityComm_report · requires bearer JWT (tenant scoping server-side via RLS) */
    public function securityComm_report(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/security-comm/reports', body: $body);
    }

    /** PUT /api/v1/security-comm/reports/{id}/resolve · operationId: securityComm_resolveReport · requires bearer JWT (tenant scoping server-side via RLS) */
    public function securityComm_resolveReport(string $id, array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/security-comm/reports/{id}/resolve', ['id' => $id], body: $body);
    }

    /** POST /api/v1/security-comm/scan · operationId: securityComm_scanContent · requires bearer JWT (tenant scoping server-side via RLS) */
    public function securityComm_scanContent(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/security-comm/scan', body: $body);
    }

    /** GET /api/v1/security-review · operationId: securityReview_getReviewCenter · requires bearer JWT (tenant scoping server-side via RLS) */
    public function securityReview_getReviewCenter(): mixed
    {
        return $this->client->request('GET', '/api/v1/security-review');
    }

    /** GET /api/v1/security-review/audit · operationId: securityReview_listAuditTrail · requires bearer JWT (tenant scoping server-side via RLS) */
    public function securityReview_listAuditTrail(): mixed
    {
        return $this->client->request('GET', '/api/v1/security-review/audit');
    }

    /** POST /api/v1/security-review/audit/verify · operationId: securityReview_verifyAuditTrail · requires bearer JWT (tenant scoping server-side via RLS) */
    public function securityReview_verifyAuditTrail(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/security-review/audit/verify', body: $body);
    }

    /** POST /api/v1/security-review/destinations/{changeUid}/decision · operationId: securityReview_decideDestination · requires bearer JWT (tenant scoping server-side via RLS) */
    public function securityReview_decideDestination(string $changeUid, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/security-review/destinations/{changeUid}/decision', ['changeUid' => $changeUid], body: $body);
    }

    /** GET /api/v1/security-review/holds · operationId: securityReview_listPaymentHolds · requires bearer JWT (tenant scoping server-side via RLS) */
    public function securityReview_listPaymentHolds(): mixed
    {
        return $this->client->request('GET', '/api/v1/security-review/holds');
    }

    /** POST /api/v1/security-review/holds/{holdUid}/decision · operationId: securityReview_decideHold · requires bearer JWT (tenant scoping server-side via RLS) */
    public function securityReview_decideHold(string $holdUid, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/security-review/holds/{holdUid}/decision', ['holdUid' => $holdUid], body: $body);
    }

    /** POST /api/v1/security-review/pin/challenge · operationId: securityReview_createPinChallenge · requires bearer JWT (tenant scoping server-side via RLS) */
    public function securityReview_createPinChallenge(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/security-review/pin/challenge', body: $body);
    }

    /** POST /api/v1/security-review/pin/challenge/{challengeUid}/verify · operationId: securityReview_verifyPinChallenge · requires bearer JWT (tenant scoping server-side via RLS) */
    public function securityReview_verifyPinChallenge(string $challengeUid, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/security-review/pin/challenge/{challengeUid}/verify', ['challengeUid' => $challengeUid], body: $body);
    }

    /** POST /api/v1/security-review/pin/status · operationId: securityReview_getPinStatus · requires bearer JWT (tenant scoping server-side via RLS) */
    public function securityReview_getPinStatus(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/security-review/pin/status', body: $body);
    }

    /** POST /api/v1/security-review/pin/verify · operationId: securityReview_verifyPin · requires bearer JWT (tenant scoping server-side via RLS) */
    public function securityReview_verifyPin(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/security-review/pin/verify', body: $body);
    }

    /** POST /api/v1/security-review/protection/trigger · operationId: securityReview_triggerProtection · requires bearer JWT (tenant scoping server-side via RLS) */
    public function securityReview_triggerProtection(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/security-review/protection/trigger', body: $body);
    }

    /** POST /api/v1/security-review/staff/role · operationId: securityReview_assignStaffRole · requires bearer JWT (tenant scoping server-side via RLS) */
    public function securityReview_assignStaffRole(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/security-review/staff/role', body: $body);
    }

    /** POST /api/v1/security-review/support/challenges · operationId: securityReview_createChallenge · requires bearer JWT (tenant scoping server-side via RLS) */
    public function securityReview_createChallenge(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/security-review/support/challenges', body: $body);
    }

    /** POST /api/v1/security-review/support/challenges/{challengeUid}/verify · operationId: securityReview_submitChallenge · requires bearer JWT (tenant scoping server-side via RLS) */
    public function securityReview_submitChallenge(string $challengeUid, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/security-review/support/challenges/{challengeUid}/verify', ['challengeUid' => $challengeUid], body: $body);
    }

    /** POST /api/v1/security-review/support/locate · operationId: securityReview_locateForSupport · requires bearer JWT (tenant scoping server-side via RLS) */
    public function securityReview_locateForSupport(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/security-review/support/locate', body: $body);
    }

    /** GET /api/v1/security-review/support/sessions · operationId: securityReview_listSessions · requires bearer JWT (tenant scoping server-side via RLS) */
    public function securityReview_listSessions(): mixed
    {
        return $this->client->request('GET', '/api/v1/security-review/support/sessions');
    }

    /** POST /api/v1/security-review/support/sessions · operationId: securityReview_post_support_sessions · requires bearer JWT (tenant scoping server-side via RLS) */
    public function securityReview_post_support_sessions(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/security-review/support/sessions', body: $body);
    }

    /** POST /api/v1/security-review/support/sessions/{sessionUid}/end · operationId: securityReview_endSession · requires bearer JWT (tenant scoping server-side via RLS) */
    public function securityReview_endSession(string $sessionUid, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/security-review/support/sessions/{sessionUid}/end', ['sessionUid' => $sessionUid], body: $body);
    }

    /** GET /api/v1/security-review/support/sessions/account/{area} · operationId: securityReview_get_support_sessions_account_area · requires bearer JWT (tenant scoping server-side via RLS) */
    public function securityReview_get_support_sessions_account_area(string $area): mixed
    {
        return $this->client->request('GET', '/api/v1/security-review/support/sessions/account/{area}', ['area' => $area]);
    }

    /** POST /api/v1/security/2fa/confirm · operationId: security_confirmTwoFactorSetup · requires bearer JWT (tenant scoping server-side via RLS) */
    public function security_confirmTwoFactorSetup(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/security/2fa/confirm', body: $body);
    }

    /** POST /api/v1/security/2fa/disable · operationId: security_disableTwoFactor · requires bearer JWT (tenant scoping server-side via RLS) */
    public function security_disableTwoFactor(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/security/2fa/disable', body: $body);
    }

    /** POST /api/v1/security/2fa/setup · operationId: security_startTwoFactorSetup · requires bearer JWT (tenant scoping server-side via RLS) */
    public function security_startTwoFactorSetup(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/security/2fa/setup', body: $body);
    }

    /** GET /api/v1/security/2fa/status · operationId: security_getTwoFactorStatus · requires bearer JWT (tenant scoping server-side via RLS) */
    public function security_getTwoFactorStatus(): mixed
    {
        return $this->client->request('GET', '/api/v1/security/2fa/status');
    }

    /** GET /api/v1/security/admin/ip-overview · operationId: security_adminIpOverview · requires bearer JWT (tenant scoping server-side via RLS) */
    public function security_adminIpOverview(): mixed
    {
        return $this->client->request('GET', '/api/v1/security/admin/ip-overview');
    }

    /** GET /api/v1/security/devices · operationId: security_getDevices · requires bearer JWT (tenant scoping server-side via RLS) */
    public function security_getDevices(): mixed
    {
        return $this->client->request('GET', '/api/v1/security/devices');
    }

    /** DELETE /api/v1/security/devices/{id} · operationId: security_revokeDevice · requires bearer JWT (tenant scoping server-side via RLS) */
    public function security_revokeDevice(string $id): mixed
    {
        return $this->client->request('DELETE', '/api/v1/security/devices/{id}', ['id' => $id]);
    }

    /** GET /api/v1/security/login-activity · operationId: security_getLoginActivity · requires bearer JWT (tenant scoping server-side via RLS) */
    public function security_getLoginActivity(): mixed
    {
        return $this->client->request('GET', '/api/v1/security/login-activity');
    }

    /** GET /api/v1/seo-intelligence/audit · operationId: seoIntelligence_audit · requires bearer JWT (tenant scoping server-side via RLS) */
    public function seoIntelligence_audit(): mixed
    {
        return $this->client->request('GET', '/api/v1/seo-intelligence/audit');
    }

    /** GET /api/v1/seo-intelligence/products/{productId} · operationId: seoIntelligence_getProductSeo · public endpoint (no bearer token required) */
    public function seoIntelligence_getProductSeo(string $productId): mixed
    {
        return $this->client->request('GET', '/api/v1/seo-intelligence/products/{productId}', ['productId' => $productId]);
    }

    /** GET /api/v1/seo-intelligence/security-config · operationId: seoIntelligence_getSecurityConfig · requires bearer JWT (tenant scoping server-side via RLS) */
    public function seoIntelligence_getSecurityConfig(): mixed
    {
        return $this->client->request('GET', '/api/v1/seo-intelligence/security-config');
    }

    /** PUT /api/v1/seo-intelligence/security-config · operationId: seoIntelligence_updateSecurityConfig · requires bearer JWT (tenant scoping server-side via RLS) */
    public function seoIntelligence_updateSecurityConfig(array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/seo-intelligence/security-config', body: $body);
    }

    /** GET /api/v1/seo-intelligence/settings · operationId: seoIntelligence_getSeoSettings · requires bearer JWT (tenant scoping server-side via RLS) */
    public function seoIntelligence_getSeoSettings(): mixed
    {
        return $this->client->request('GET', '/api/v1/seo-intelligence/settings');
    }

    /** PUT /api/v1/seo-intelligence/settings · operationId: seoIntelligence_updateSeoSetting · requires bearer JWT (tenant scoping server-side via RLS) */
    public function seoIntelligence_updateSeoSetting(array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/seo-intelligence/settings', body: $body);
    }

    /** GET /api/v1/seo-intelligence/sitemap · operationId: seoIntelligence_sitemap · public endpoint (no bearer token required) */
    public function seoIntelligence_sitemap(): mixed
    {
        return $this->client->request('GET', '/api/v1/seo-intelligence/sitemap');
    }

    /** POST /api/v1/shipments · operationId: shipment_createShipment · requires bearer JWT (tenant scoping server-side via RLS) */
    public function shipment_createShipment(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/shipments', body: $body);
    }

    /** GET /api/v1/shipments/{id} · operationId: shipment_getShipment · requires bearer JWT (tenant scoping server-side via RLS) */
    public function shipment_getShipment(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/shipments/{id}', ['id' => $id]);
    }

    /** POST /api/v1/shipments/{id}/assign · operationId: shipment_assignDriver · requires bearer JWT (tenant scoping server-side via RLS) */
    public function shipment_assignDriver(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/shipments/{id}/assign', ['id' => $id], body: $body);
    }

    /** POST /api/v1/shipments/{id}/proof · operationId: shipment_uploadProof · requires bearer JWT (tenant scoping server-side via RLS) */
    public function shipment_uploadProof(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/shipments/{id}/proof', ['id' => $id], body: $body);
    }

    /** PUT /api/v1/shipments/{id}/status · operationId: shipment_updateStatus · requires bearer JWT (tenant scoping server-side via RLS) */
    public function shipment_updateStatus(string $id, array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/shipments/{id}/status', ['id' => $id], body: $body);
    }

    /** GET /api/v1/shipments/driver/jobs · operationId: shipment_deliveryJobs · requires bearer JWT (tenant scoping server-side via RLS) */
    public function shipment_deliveryJobs(): mixed
    {
        return $this->client->request('GET', '/api/v1/shipments/driver/jobs');
    }

    /** GET /api/v1/shipments/order/{orderId} · operationId: shipment_getByOrder · requires bearer JWT (tenant scoping server-side via RLS) */
    public function shipment_getByOrder(string $orderId): mixed
    {
        return $this->client->request('GET', '/api/v1/shipments/order/{orderId}', ['orderId' => $orderId]);
    }

    /** GET /api/v1/shipments/track/{trackingNumber} · operationId: shipment_track · public endpoint (no bearer token required) */
    public function shipment_track(string $trackingNumber): mixed
    {
        return $this->client->request('GET', '/api/v1/shipments/track/{trackingNumber}', ['trackingNumber' => $trackingNumber]);
    }

    /** GET /api/v1/shipments/vendor/all · operationId: shipment_vendorShipments · requires bearer JWT (tenant scoping server-side via RLS) */
    public function shipment_vendorShipments(): mixed
    {
        return $this->client->request('GET', '/api/v1/shipments/vendor/all');
    }

    /** POST /api/v1/show-love/gift · operationId: showLove_sendLove · requires bearer JWT (tenant scoping server-side via RLS) */
    public function showLove_sendLove(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/show-love/gift', body: $body);
    }

    /** POST /api/v1/show-love/products/{productId}/like · operationId: showLove_likeProduct · requires bearer JWT (tenant scoping server-side via RLS) */
    public function showLove_likeProduct(string $productId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/show-love/products/{productId}/like', ['productId' => $productId], body: $body);
    }

    /** DELETE /api/v1/show-love/products/{productId}/like · operationId: showLove_unlikeProduct · requires bearer JWT (tenant scoping server-side via RLS) */
    public function showLove_unlikeProduct(string $productId): mixed
    {
        return $this->client->request('DELETE', '/api/v1/show-love/products/{productId}/like', ['productId' => $productId]);
    }

    /** GET /api/v1/show-love/received · operationId: showLove_loveReceived · requires bearer JWT (tenant scoping server-side via RLS) */
    public function showLove_loveReceived(): mixed
    {
        return $this->client->request('GET', '/api/v1/show-love/received');
    }

    /** POST /api/v1/show-love/vendors/{vendorId}/follow · operationId: showLove_followVendor · requires bearer JWT (tenant scoping server-side via RLS) */
    public function showLove_followVendor(string $vendorId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/show-love/vendors/{vendorId}/follow', ['vendorId' => $vendorId], body: $body);
    }

    /** DELETE /api/v1/show-love/vendors/{vendorId}/follow · operationId: showLove_unfollowVendor · requires bearer JWT (tenant scoping server-side via RLS) */
    public function showLove_unfollowVendor(string $vendorId): mixed
    {
        return $this->client->request('DELETE', '/api/v1/show-love/vendors/{vendorId}/follow', ['vendorId' => $vendorId]);
    }

    /** POST /api/v1/simulation/runs · operationId: businessSimulation_runScenario · requires bearer JWT (tenant scoping server-side via RLS) */
    public function businessSimulation_runScenario(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/simulation/runs', body: $body);
    }

    /** GET /api/v1/simulation/scenarios · operationId: businessSimulation_listScenarios · requires bearer JWT (tenant scoping server-side via RLS) */
    public function businessSimulation_listScenarios(): mixed
    {
        return $this->client->request('GET', '/api/v1/simulation/scenarios');
    }

    /** POST /api/v1/simulation/scenarios · operationId: businessSimulation_createScenario · requires bearer JWT (tenant scoping server-side via RLS) */
    public function businessSimulation_createScenario(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/simulation/scenarios', body: $body);
    }

    /** GET /api/v1/simulation/scenarios/{scenarioId}/runs · operationId: businessSimulation_listRuns · requires bearer JWT (tenant scoping server-side via RLS) */
    public function businessSimulation_listRuns(string $scenarioId): mixed
    {
        return $this->client->request('GET', '/api/v1/simulation/scenarios/{scenarioId}/runs', ['scenarioId' => $scenarioId]);
    }

    /** GET /api/v1/smm/admin/orders · operationId: smmPanel_adminListOrders · requires bearer JWT (tenant scoping server-side via RLS) */
    public function smmPanel_adminListOrders(): mixed
    {
        return $this->client->request('GET', '/api/v1/smm/admin/orders');
    }

    /** GET /api/v1/smm/admin/providers · operationId: smmPanel_adminListProviders · requires bearer JWT (tenant scoping server-side via RLS) */
    public function smmPanel_adminListProviders(): mixed
    {
        return $this->client->request('GET', '/api/v1/smm/admin/providers');
    }

    /** PUT /api/v1/smm/admin/providers · operationId: smmPanel_adminUpsertProvider · requires bearer JWT (tenant scoping server-side via RLS) */
    public function smmPanel_adminUpsertProvider(array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/smm/admin/providers', body: $body);
    }

    /** DELETE /api/v1/smm/admin/providers/{id} · operationId: smmPanel_adminDeleteProvider · requires bearer JWT (tenant scoping server-side via RLS) */
    public function smmPanel_adminDeleteProvider(string $id): mixed
    {
        return $this->client->request('DELETE', '/api/v1/smm/admin/providers/{id}', ['id' => $id]);
    }

    /** GET /api/v1/smm/admin/providers/{id}/impact · operationId: smmPanel_adminProviderDeletionImpact · requires bearer JWT (tenant scoping server-side via RLS) */
    public function smmPanel_adminProviderDeletionImpact(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/smm/admin/providers/{id}/impact', ['id' => $id]);
    }

    /** POST /api/v1/smm/admin/providers/{id}/sync-balance · operationId: smmPanel_adminSyncProviderBalance · requires bearer JWT (tenant scoping server-side via RLS) */
    public function smmPanel_adminSyncProviderBalance(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/smm/admin/providers/{id}/sync-balance', ['id' => $id], body: $body);
    }

    /** POST /api/v1/smm/admin/providers/{id}/sync-services · operationId: smmPanel_adminSyncProviderServices · requires bearer JWT (tenant scoping server-side via RLS) */
    public function smmPanel_adminSyncProviderServices(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/smm/admin/providers/{id}/sync-services', ['id' => $id], body: $body);
    }

    /** GET /api/v1/smm/admin/services · operationId: smmPanel_adminListServices · requires bearer JWT (tenant scoping server-side via RLS) */
    public function smmPanel_adminListServices(): mixed
    {
        return $this->client->request('GET', '/api/v1/smm/admin/services');
    }

    /** DELETE /api/v1/smm/admin/services · operationId: smmPanel_adminDeleteAllServices · requires bearer JWT (tenant scoping server-side via RLS) */
    public function smmPanel_adminDeleteAllServices(): mixed
    {
        return $this->client->request('DELETE', '/api/v1/smm/admin/services');
    }

    /** PATCH /api/v1/smm/admin/services/{id} · operationId: smmPanel_adminUpdateService · requires bearer JWT (tenant scoping server-side via RLS) */
    public function smmPanel_adminUpdateService(string $id, array $body): mixed
    {
        return $this->client->request('PATCH', '/api/v1/smm/admin/services/{id}', ['id' => $id], body: $body);
    }

    /** GET /api/v1/smm/admin/services/impact · operationId: smmPanel_adminCatalogDeletionImpact · requires bearer JWT (tenant scoping server-side via RLS) */
    public function smmPanel_adminCatalogDeletionImpact(): mixed
    {
        return $this->client->request('GET', '/api/v1/smm/admin/services/impact');
    }

    /** GET /api/v1/smm/admin/stats · operationId: smmPanel_adminStats · requires bearer JWT (tenant scoping server-side via RLS) */
    public function smmPanel_adminStats(): mixed
    {
        return $this->client->request('GET', '/api/v1/smm/admin/stats');
    }

    /** POST /api/v1/smm/admin/sweep · operationId: smmPanel_adminRunSweep · requires bearer JWT (tenant scoping server-side via RLS) */
    public function smmPanel_adminRunSweep(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/smm/admin/sweep', body: $body);
    }

    /** POST /api/v1/smm/admin/sweep/avg-time · operationId: smmPanel_adminRunAvgTimeSweep · requires bearer JWT (tenant scoping server-side via RLS) */
    public function smmPanel_adminRunAvgTimeSweep(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/smm/admin/sweep/avg-time', body: $body);
    }

    /** POST /api/v1/smm/admin/sweep/subscriptions · operationId: smmPanel_adminRunSubscriptionSweep · requires bearer JWT (tenant scoping server-side via RLS) */
    public function smmPanel_adminRunSubscriptionSweep(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/smm/admin/sweep/subscriptions', body: $body);
    }

    /** GET /api/v1/smm/admin/users/{userId}/prices · operationId: smmPanel_adminListUserPrices · requires bearer JWT (tenant scoping server-side via RLS) */
    public function smmPanel_adminListUserPrices(string $userId): mixed
    {
        return $this->client->request('GET', '/api/v1/smm/admin/users/{userId}/prices', ['userId' => $userId]);
    }

    /** PUT /api/v1/smm/admin/users/prices · operationId: smmPanel_adminSetUserPrice · requires bearer JWT (tenant scoping server-side via RLS) */
    public function smmPanel_adminSetUserPrice(array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/smm/admin/users/prices', body: $body);
    }

    /** GET /api/v1/smm/favorites · operationId: smmPanel_listFavorites · requires bearer JWT (tenant scoping server-side via RLS) */
    public function smmPanel_listFavorites(): mixed
    {
        return $this->client->request('GET', '/api/v1/smm/favorites');
    }

    /** POST /api/v1/smm/favorites/{id} · operationId: smmPanel_toggleFavorite · requires bearer JWT (tenant scoping server-side via RLS) */
    public function smmPanel_toggleFavorite(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/smm/favorites/{id}', ['id' => $id], body: $body);
    }

    /** GET /api/v1/smm/orders · operationId: smmPanel_listMyOrders · requires bearer JWT (tenant scoping server-side via RLS) */
    public function smmPanel_listMyOrders(): mixed
    {
        return $this->client->request('GET', '/api/v1/smm/orders');
    }

    /** POST /api/v1/smm/orders · operationId: smmPanel_placeOrder · requires bearer JWT (tenant scoping server-side via RLS) */
    public function smmPanel_placeOrder(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/smm/orders', body: $body);
    }

    /** POST /api/v1/smm/orders/{id}/cancel · operationId: smmPanel_cancelOrder · requires bearer JWT (tenant scoping server-side via RLS) */
    public function smmPanel_cancelOrder(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/smm/orders/{id}/cancel', ['id' => $id], body: $body);
    }

    /** POST /api/v1/smm/orders/{id}/refill · operationId: smmPanel_refillOrder · requires bearer JWT (tenant scoping server-side via RLS) */
    public function smmPanel_refillOrder(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/smm/orders/{id}/refill', ['id' => $id], body: $body);
    }

    /** POST /api/v1/smm/orders/{id}/sync · operationId: smmPanel_syncMyOrder · requires bearer JWT (tenant scoping server-side via RLS) */
    public function smmPanel_syncMyOrder(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/smm/orders/{id}/sync', ['id' => $id], body: $body);
    }

    /** POST /api/v1/smm/orders/mass · operationId: smmPanel_massOrder · requires bearer JWT (tenant scoping server-side via RLS) */
    public function smmPanel_massOrder(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/smm/orders/mass', body: $body);
    }

    /** POST /api/v1/smm/reseller/keys · operationId: smmPanel_issueResellerKey · requires bearer JWT (tenant scoping server-side via RLS) */
    public function smmPanel_issueResellerKey(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/smm/reseller/keys', body: $body);
    }

    /** GET /api/v1/smm/services · operationId: smmPanel_listServices · requires bearer JWT (tenant scoping server-side via RLS) */
    public function smmPanel_listServices(): mixed
    {
        return $this->client->request('GET', '/api/v1/smm/services');
    }

    /** POST /api/v1/smm/services/quote · operationId: smmPanel_quote · requires bearer JWT (tenant scoping server-side via RLS) */
    public function smmPanel_quote(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/smm/services/quote', body: $body);
    }

    /** GET /api/v1/smm/subscriptions · operationId: smmPanel_listSubscriptions · requires bearer JWT (tenant scoping server-side via RLS) */
    public function smmPanel_listSubscriptions(): mixed
    {
        return $this->client->request('GET', '/api/v1/smm/subscriptions');
    }

    /** POST /api/v1/smm/subscriptions · operationId: smmPanel_createSubscription · requires bearer JWT (tenant scoping server-side via RLS) */
    public function smmPanel_createSubscription(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/smm/subscriptions', body: $body);
    }

    /** PATCH /api/v1/smm/subscriptions/{id} · operationId: smmPanel_updateSubscription · requires bearer JWT (tenant scoping server-side via RLS) */
    public function smmPanel_updateSubscription(string $id, array $body): mixed
    {
        return $this->client->request('PATCH', '/api/v1/smm/subscriptions/{id}', ['id' => $id], body: $body);
    }

    /** GET /api/v1/sms-api/account · operationId: sms_account_2 · public endpoint (no bearer token required) */
    public function sms_account_2(): mixed
    {
        return $this->client->request('GET', '/api/v1/sms-api/account');
    }

    /** POST /api/v1/sms-api/account · operationId: sms_requestAccount_2 · public endpoint (no bearer token required) */
    public function sms_requestAccount_2(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/sms-api/account', body: $body);
    }

    /** GET /api/v1/sms-api/balance · operationId: sms_balance_2 · public endpoint (no bearer token required) */
    public function sms_balance_2(): mixed
    {
        return $this->client->request('GET', '/api/v1/sms-api/balance');
    }

    /** GET /api/v1/sms-api/campaigns · operationId: sms_campaigns_2 · public endpoint (no bearer token required) */
    public function sms_campaigns_2(): mixed
    {
        return $this->client->request('GET', '/api/v1/sms-api/campaigns');
    }

    /** GET /api/v1/sms-api/campaigns/{id} · operationId: sms_campaign_2 · public endpoint (no bearer token required) */
    public function sms_campaign_2(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/sms-api/campaigns/{id}', ['id' => $id]);
    }

    /** POST /api/v1/sms-api/campaigns/{id}/cancel · operationId: sms_cancel_2 · public endpoint (no bearer token required) */
    public function sms_cancel_2(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/sms-api/campaigns/{id}/cancel', ['id' => $id], body: $body);
    }

    /** GET /api/v1/sms-api/campaigns/lookup · operationId: sms_lookupCampaign_2 · public endpoint (no bearer token required) */
    public function sms_lookupCampaign_2(): mixed
    {
        return $this->client->request('GET', '/api/v1/sms-api/campaigns/lookup');
    }

    /** GET /api/v1/sms-api/contacts · operationId: sms_contacts_2 · public endpoint (no bearer token required) */
    public function sms_contacts_2(): mixed
    {
        return $this->client->request('GET', '/api/v1/sms-api/contacts');
    }

    /** POST /api/v1/sms-api/contacts · operationId: sms_saveContacts_2 · public endpoint (no bearer token required) */
    public function sms_saveContacts_2(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/sms-api/contacts', body: $body);
    }

    /** POST /api/v1/sms-api/contacts/opt-out · operationId: sms_optOut_2 · public endpoint (no bearer token required) */
    public function sms_optOut_2(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/sms-api/contacts/opt-out', body: $body);
    }

    /** POST /api/v1/sms-api/messages · operationId: sms_submit_2 · public endpoint (no bearer token required) */
    public function sms_submit_2(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/sms-api/messages', body: $body);
    }

    /** GET /api/v1/sms-api/messages/{id} · operationId: sms_message_2 · public endpoint (no bearer token required) */
    public function sms_message_2(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/sms-api/messages/{id}', ['id' => $id]);
    }

    /** POST /api/v1/sms-api/quote · operationId: sms_quote_2 · public endpoint (no bearer token required) */
    public function sms_quote_2(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/sms-api/quote', body: $body);
    }

    /** POST /api/v1/sms-api/sandbox/validate · operationId: sms_sandboxValidate · public endpoint (no bearer token required) */
    public function sms_sandboxValidate(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/sms-api/sandbox/validate', body: $body);
    }

    /** GET /api/v1/sms-api/sender-ids · operationId: sms_senders_2 · public endpoint (no bearer token required) */
    public function sms_senders_2(): mixed
    {
        return $this->client->request('GET', '/api/v1/sms-api/sender-ids');
    }

    /** POST /api/v1/sms-api/sender-ids · operationId: sms_requestSender_2 · public endpoint (no bearer token required) */
    public function sms_requestSender_2(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/sms-api/sender-ids', body: $body);
    }

    /** GET /api/v1/sms-api/transactions · operationId: sms_transactions_2 · public endpoint (no bearer token required) */
    public function sms_transactions_2(): mixed
    {
        return $this->client->request('GET', '/api/v1/sms-api/transactions');
    }

    /** GET /api/v1/sms/account · operationId: sms_account · requires bearer JWT (tenant scoping server-side via RLS) */
    public function sms_account(): mixed
    {
        return $this->client->request('GET', '/api/v1/sms/account');
    }

    /** POST /api/v1/sms/account · operationId: sms_requestAccount · requires bearer JWT (tenant scoping server-side via RLS) */
    public function sms_requestAccount(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/sms/account', body: $body);
    }

    /** GET /api/v1/sms/admin/accounts · operationId: sms_accountReviews · requires bearer JWT (tenant scoping server-side via RLS) */
    public function sms_accountReviews(): mixed
    {
        return $this->client->request('GET', '/api/v1/sms/admin/accounts');
    }

    /** POST /api/v1/sms/admin/accounts/{id}/review · operationId: sms_reviewAccount · requires bearer JWT (tenant scoping server-side via RLS) */
    public function sms_reviewAccount(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/sms/admin/accounts/{id}/review', ['id' => $id], body: $body);
    }

    /** GET /api/v1/sms/admin/finance-estimate · operationId: sms_financeEstimate · requires bearer JWT (tenant scoping server-side via RLS) */
    public function sms_financeEstimate(): mixed
    {
        return $this->client->request('GET', '/api/v1/sms/admin/finance-estimate');
    }

    /** GET /api/v1/sms/admin/issues · operationId: sms_issues · requires bearer JWT (tenant scoping server-side via RLS) */
    public function sms_issues(): mixed
    {
        return $this->client->request('GET', '/api/v1/sms/admin/issues');
    }

    /** POST /api/v1/sms/admin/messages/{id}/refund · operationId: sms_refund · requires bearer JWT (tenant scoping server-side via RLS) */
    public function sms_refund(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/sms/admin/messages/{id}/refund', ['id' => $id], body: $body);
    }

    /** GET /api/v1/sms/admin/operations · operationId: sms_operations · requires bearer JWT (tenant scoping server-side via RLS) */
    public function sms_operations(): mixed
    {
        return $this->client->request('GET', '/api/v1/sms/admin/operations');
    }

    /** GET /api/v1/sms/admin/prices · operationId: sms_prices · requires bearer JWT (tenant scoping server-side via RLS) */
    public function sms_prices(): mixed
    {
        return $this->client->request('GET', '/api/v1/sms/admin/prices');
    }

    /** POST /api/v1/sms/admin/prices · operationId: sms_createPrice · requires bearer JWT (tenant scoping server-side via RLS) */
    public function sms_createPrice(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/sms/admin/prices', body: $body);
    }

    /** POST /api/v1/sms/admin/prices/{id}/deactivate · operationId: sms_deactivatePrice · requires bearer JWT (tenant scoping server-side via RLS) */
    public function sms_deactivatePrice(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/sms/admin/prices/{id}/deactivate', ['id' => $id], body: $body);
    }

    /** GET /api/v1/sms/admin/provider · operationId: sms_providerConfig · requires bearer JWT (tenant scoping server-side via RLS) */
    public function sms_providerConfig(): mixed
    {
        return $this->client->request('GET', '/api/v1/sms/admin/provider');
    }

    /** PUT /api/v1/sms/admin/provider · operationId: sms_saveProvider · requires bearer JWT (tenant scoping server-side via RLS) */
    public function sms_saveProvider(array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/sms/admin/provider', body: $body);
    }

    /** GET /api/v1/sms/admin/sender-ids · operationId: sms_approvals · requires bearer JWT (tenant scoping server-side via RLS) */
    public function sms_approvals(): mixed
    {
        return $this->client->request('GET', '/api/v1/sms/admin/sender-ids');
    }

    /** POST /api/v1/sms/admin/sender-ids/{id}/review · operationId: sms_reviewSender · requires bearer JWT (tenant scoping server-side via RLS) */
    public function sms_reviewSender(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/sms/admin/sender-ids/{id}/review', ['id' => $id], body: $body);
    }

    /** GET /api/v1/sms/balance · operationId: sms_balance · requires bearer JWT (tenant scoping server-side via RLS) */
    public function sms_balance(): mixed
    {
        return $this->client->request('GET', '/api/v1/sms/balance');
    }

    /** GET /api/v1/sms/campaigns · operationId: sms_campaigns · requires bearer JWT (tenant scoping server-side via RLS) */
    public function sms_campaigns(): mixed
    {
        return $this->client->request('GET', '/api/v1/sms/campaigns');
    }

    /** POST /api/v1/sms/campaigns · operationId: sms_submit · requires bearer JWT (tenant scoping server-side via RLS) */
    public function sms_submit(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/sms/campaigns', body: $body);
    }

    /** GET /api/v1/sms/campaigns/{id} · operationId: sms_campaign · requires bearer JWT (tenant scoping server-side via RLS) */
    public function sms_campaign(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/sms/campaigns/{id}', ['id' => $id]);
    }

    /** POST /api/v1/sms/campaigns/{id}/cancel · operationId: sms_cancel · requires bearer JWT (tenant scoping server-side via RLS) */
    public function sms_cancel(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/sms/campaigns/{id}/cancel', ['id' => $id], body: $body);
    }

    /** GET /api/v1/sms/campaigns/lookup · operationId: sms_lookupCampaign · requires bearer JWT (tenant scoping server-side via RLS) */
    public function sms_lookupCampaign(): mixed
    {
        return $this->client->request('GET', '/api/v1/sms/campaigns/lookup');
    }

    /** GET /api/v1/sms/contacts · operationId: sms_contacts · requires bearer JWT (tenant scoping server-side via RLS) */
    public function sms_contacts(): mixed
    {
        return $this->client->request('GET', '/api/v1/sms/contacts');
    }

    /** POST /api/v1/sms/contacts · operationId: sms_saveContacts · requires bearer JWT (tenant scoping server-side via RLS) */
    public function sms_saveContacts(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/sms/contacts', body: $body);
    }

    /** POST /api/v1/sms/contacts/opt-out · operationId: sms_optOut · requires bearer JWT (tenant scoping server-side via RLS) */
    public function sms_optOut(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/sms/contacts/opt-out', body: $body);
    }

    /** GET /api/v1/sms/messages/{id} · operationId: sms_message · requires bearer JWT (tenant scoping server-side via RLS) */
    public function sms_message(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/sms/messages/{id}', ['id' => $id]);
    }

    /** POST /api/v1/sms/quote · operationId: sms_quote · requires bearer JWT (tenant scoping server-side via RLS) */
    public function sms_quote(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/sms/quote', body: $body);
    }

    /** GET /api/v1/sms/sender-ids · operationId: sms_senders · requires bearer JWT (tenant scoping server-side via RLS) */
    public function sms_senders(): mixed
    {
        return $this->client->request('GET', '/api/v1/sms/sender-ids');
    }

    /** POST /api/v1/sms/sender-ids · operationId: sms_requestSender · requires bearer JWT (tenant scoping server-side via RLS) */
    public function sms_requestSender(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/sms/sender-ids', body: $body);
    }

    /** GET /api/v1/sms/transactions · operationId: sms_transactions · requires bearer JWT (tenant scoping server-side via RLS) */
    public function sms_transactions(): mixed
    {
        return $this->client->request('GET', '/api/v1/sms/transactions');
    }

    /** GET /api/v1/store/settings · operationId: store_getStoreSettings · requires bearer JWT (tenant scoping server-side via RLS) */
    public function store_getStoreSettings(): mixed
    {
        return $this->client->request('GET', '/api/v1/store/settings');
    }

    /** PUT /api/v1/store/settings · operationId: store_updateStoreSettings · requires bearer JWT (tenant scoping server-side via RLS) */
    public function store_updateStoreSettings(array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/store/settings', body: $body);
    }

    /** GET /api/v1/store/settings/{category} · operationId: store_getStoreSettingsCategory · requires bearer JWT (tenant scoping server-side via RLS) */
    public function store_getStoreSettingsCategory(string $category): mixed
    {
        return $this->client->request('GET', '/api/v1/store/settings/{category}', ['category' => $category]);
    }

    /** PUT /api/v1/store/settings/{category} · operationId: store_updateStoreSettingsCategory · requires bearer JWT (tenant scoping server-side via RLS) */
    public function store_updateStoreSettingsCategory(string $category, array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/store/settings/{category}', ['category' => $category], body: $body);
    }

    /** DELETE /api/v1/storefront/browsing-history · operationId: storefront_clearBrowsingHistory · requires bearer JWT (tenant scoping server-side via RLS) */
    public function storefront_clearBrowsingHistory(): mixed
    {
        return $this->client->request('DELETE', '/api/v1/storefront/browsing-history');
    }

    /** GET /api/v1/storefront/feed · operationId: storefront_getStorefrontFeed · public endpoint (no bearer token required) */
    public function storefront_getStorefrontFeed(): mixed
    {
        return $this->client->request('GET', '/api/v1/storefront/feed');
    }

    /** GET /api/v1/storefront/homepage · operationId: storefront_getActiveHomepage · public endpoint (no bearer token required) */
    public function storefront_getActiveHomepage(): mixed
    {
        return $this->client->request('GET', '/api/v1/storefront/homepage');
    }

    /** GET /api/v1/storefront/homepages · operationId: storefront_listHomepages · public endpoint (no bearer token required) */
    public function storefront_listHomepages(): mixed
    {
        return $this->client->request('GET', '/api/v1/storefront/homepages');
    }

    /** PUT /api/v1/storefront/homepages/{id}/activate · operationId: storefront_activateHomepage · requires bearer JWT (tenant scoping server-side via RLS) */
    public function storefront_activateHomepage(string $id, array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/storefront/homepages/{id}/activate', ['id' => $id], body: $body);
    }

    /** PUT /api/v1/storefront/homepages/{id}/config · operationId: storefront_updateHomepageConfig · requires bearer JWT (tenant scoping server-side via RLS) */
    public function storefront_updateHomepageConfig(string $id, array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/storefront/homepages/{id}/config', ['id' => $id], body: $body);
    }

    /** GET /api/v1/storefront/products/{id}/also-viewed · operationId: storefront_getAlsoViewed · public endpoint (no bearer token required) */
    public function storefront_getAlsoViewed(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/storefront/products/{id}/also-viewed', ['id' => $id]);
    }

    /** GET /api/v1/storefront/products/{id}/frequently-bought · operationId: storefront_getFrequentlyBought · public endpoint (no bearer token required) */
    public function storefront_getFrequentlyBought(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/storefront/products/{id}/frequently-bought', ['id' => $id]);
    }

    /** GET /api/v1/storefront/products/{id}/recommendations · operationId: storefront_getRecommendations · public endpoint (no bearer token required) */
    public function storefront_getRecommendations(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/storefront/products/{id}/recommendations', ['id' => $id]);
    }

    /** POST /api/v1/storefront/products/{id}/view · operationId: storefront_recordView · public endpoint (no bearer token required) */
    public function storefront_recordView(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/storefront/products/{id}/view', ['id' => $id], body: $body);
    }

    /** GET /api/v1/storefront/recently-viewed · operationId: storefront_getRecentlyViewed · requires bearer JWT (tenant scoping server-side via RLS) */
    public function storefront_getRecentlyViewed(): mixed
    {
        return $this->client->request('GET', '/api/v1/storefront/recently-viewed');
    }

    /** POST /api/v1/storefront/recommendations/browsing-history · operationId: storefront_getBrowsingHistoryRail · public endpoint (no bearer token required) */
    public function storefront_getBrowsingHistoryRail(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/storefront/recommendations/browsing-history', body: $body);
    }

    /** POST /api/v1/storefront/recommendations/feedback · operationId: storefront_recordFeedback · requires bearer JWT (tenant scoping server-side via RLS) */
    public function storefront_recordFeedback(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/storefront/recommendations/feedback', body: $body);
    }

    /** GET /api/v1/storefront/recommendations/personalized · operationId: storefront_getPersonalized · requires bearer JWT (tenant scoping server-side via RLS) */
    public function storefront_getPersonalized(): mixed
    {
        return $this->client->request('GET', '/api/v1/storefront/recommendations/personalized');
    }

    /** GET /api/v1/storefront/top-selling · operationId: storefront_getTopSellingProducts · public endpoint (no bearer token required) */
    public function storefront_getTopSellingProducts(): mixed
    {
        return $this->client->request('GET', '/api/v1/storefront/top-selling');
    }

    /** POST /api/v1/stream-products/{productId}/playback · operationId: stream_track · requires bearer JWT (tenant scoping server-side via RLS) */
    public function stream_track(string $productId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/stream-products/{productId}/playback', ['productId' => $productId], body: $body);
    }

    /** GET /api/v1/stream-products/{productId}/playback/summary · operationId: stream_summary · requires bearer JWT (tenant scoping server-side via RLS) */
    public function stream_summary(string $productId): mixed
    {
        return $this->client->request('GET', '/api/v1/stream-products/{productId}/playback/summary', ['productId' => $productId]);
    }

    /** GET /api/v1/stream-products/{productId}/sessions · operationId: stream_listSessions · requires bearer JWT (tenant scoping server-side via RLS) */
    public function stream_listSessions(string $productId): mixed
    {
        return $this->client->request('GET', '/api/v1/stream-products/{productId}/sessions', ['productId' => $productId]);
    }

    /** POST /api/v1/stream-products/{productId}/sessions · operationId: stream_createSession · requires bearer JWT (tenant scoping server-side via RLS) */
    public function stream_createSession(string $productId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/stream-products/{productId}/sessions', ['productId' => $productId], body: $body);
    }

    /** GET /api/v1/subscription-commerce/boxes · operationId: subscriptionCommerce_get_boxes · requires bearer JWT (tenant scoping server-side via RLS) */
    public function subscriptionCommerce_get_boxes(): mixed
    {
        return $this->client->request('GET', '/api/v1/subscription-commerce/boxes');
    }

    /** POST /api/v1/subscription-commerce/boxes · operationId: subscriptionCommerce_post_boxes · requires bearer JWT (tenant scoping server-side via RLS) */
    public function subscriptionCommerce_post_boxes(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/subscription-commerce/boxes', body: $body);
    }

    /** POST /api/v1/subscription-commerce/usage · operationId: subscriptionCommerce_post_usage · requires bearer JWT (tenant scoping server-side via RLS) */
    public function subscriptionCommerce_post_usage(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/subscription-commerce/usage', body: $body);
    }

    /** GET /api/v1/subscription-commerce/usage/{subscriptionId} · operationId: subscriptionCommerce_get_usage_subscriptionId · requires bearer JWT (tenant scoping server-side via RLS) */
    public function subscriptionCommerce_get_usage_subscriptionId(string $subscriptionId): mixed
    {
        return $this->client->request('GET', '/api/v1/subscription-commerce/usage/{subscriptionId}', ['subscriptionId' => $subscriptionId]);
    }

    /** GET /api/v1/subscriptions/admin/all · operationId: subscription_adminListSubscriptions · requires bearer JWT (tenant scoping server-side via RLS) */
    public function subscription_adminListSubscriptions(): mixed
    {
        return $this->client->request('GET', '/api/v1/subscriptions/admin/all');
    }

    /** GET /api/v1/subscriptions/admin/plans · operationId: subscription_adminListPlans · requires bearer JWT (tenant scoping server-side via RLS) */
    public function subscription_adminListPlans(): mixed
    {
        return $this->client->request('GET', '/api/v1/subscriptions/admin/plans');
    }

    /** GET /api/v1/subscriptions/admin/stats · operationId: subscription_adminSubscriptionStats · requires bearer JWT (tenant scoping server-side via RLS) */
    public function subscription_adminSubscriptionStats(): mixed
    {
        return $this->client->request('GET', '/api/v1/subscriptions/admin/stats');
    }

    /** POST /api/v1/subscriptions/cancel · operationId: subscription_cancelSubscription · requires bearer JWT (tenant scoping server-side via RLS) */
    public function subscription_cancelSubscription(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/subscriptions/cancel', body: $body);
    }

    /** POST /api/v1/subscriptions/change-plan · operationId: subscription_upgradeDowngrade · requires bearer JWT (tenant scoping server-side via RLS) */
    public function subscription_upgradeDowngrade(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/subscriptions/change-plan', body: $body);
    }

    /** GET /api/v1/subscriptions/me · operationId: subscription_getMySubscription · requires bearer JWT (tenant scoping server-side via RLS) */
    public function subscription_getMySubscription(): mixed
    {
        return $this->client->request('GET', '/api/v1/subscriptions/me');
    }

    /** GET /api/v1/subscriptions/me/invoices · operationId: subscription_myInvoices · requires bearer JWT (tenant scoping server-side via RLS) */
    public function subscription_myInvoices(): mixed
    {
        return $this->client->request('GET', '/api/v1/subscriptions/me/invoices');
    }

    /** POST /api/v1/subscriptions/pause · operationId: subscription_pauseSubscription · requires bearer JWT (tenant scoping server-side via RLS) */
    public function subscription_pauseSubscription(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/subscriptions/pause', body: $body);
    }

    /** GET /api/v1/subscriptions/plans · operationId: subscription_listPlans · public endpoint (no bearer token required) */
    public function subscription_listPlans(): mixed
    {
        return $this->client->request('GET', '/api/v1/subscriptions/plans');
    }

    /** POST /api/v1/subscriptions/plans · operationId: subscription_createPlan · requires bearer JWT (tenant scoping server-side via RLS) */
    public function subscription_createPlan(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/subscriptions/plans', body: $body);
    }

    /** PUT /api/v1/subscriptions/plans/{id} · operationId: subscription_updatePlan · requires bearer JWT (tenant scoping server-side via RLS) */
    public function subscription_updatePlan(string $id, array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/subscriptions/plans/{id}', ['id' => $id], body: $body);
    }

    /** POST /api/v1/subscriptions/resume · operationId: subscription_resumeSubscription · requires bearer JWT (tenant scoping server-side via RLS) */
    public function subscription_resumeSubscription(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/subscriptions/resume', body: $body);
    }

    /** POST /api/v1/subscriptions/subscribe · operationId: subscription_subscribe · requires bearer JWT (tenant scoping server-side via RLS) */
    public function subscription_subscribe(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/subscriptions/subscribe', body: $body);
    }

    /** GET /api/v1/super-admin/configuration · operationId: superAdminConfiguration_configurationOverview · requires bearer JWT (tenant scoping server-side via RLS) */
    public function superAdminConfiguration_configurationOverview(): mixed
    {
        return $this->client->request('GET', '/api/v1/super-admin/configuration');
    }

    /** GET /api/v1/super-admin/configuration/auth-providers · operationId: superAdminConfiguration_providerOverview · requires bearer JWT (tenant scoping server-side via RLS) */
    public function superAdminConfiguration_providerOverview(): mixed
    {
        return $this->client->request('GET', '/api/v1/super-admin/configuration/auth-providers');
    }

    /** PATCH /api/v1/super-admin/configuration/auth-providers/{provider} · operationId: superAdminConfiguration_saveProvider · requires bearer JWT (tenant scoping server-side via RLS) */
    public function superAdminConfiguration_saveProvider(string $provider, array $body): mixed
    {
        return $this->client->request('PATCH', '/api/v1/super-admin/configuration/auth-providers/{provider}', ['provider' => $provider], body: $body);
    }

    /** PATCH /api/v1/super-admin/configuration/auth-providers/{provider}/state · operationId: superAdminConfiguration_setProviderState · requires bearer JWT (tenant scoping server-side via RLS) */
    public function superAdminConfiguration_setProviderState(string $provider, array $body): mixed
    {
        return $this->client->request('PATCH', '/api/v1/super-admin/configuration/auth-providers/{provider}/state', ['provider' => $provider], body: $body);
    }

    /** POST /api/v1/super-admin/configuration/auth-providers/{provider}/validate · operationId: superAdminConfiguration_validateProvider · requires bearer JWT (tenant scoping server-side via RLS) */
    public function superAdminConfiguration_validateProvider(string $provider, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/super-admin/configuration/auth-providers/{provider}/validate', ['provider' => $provider], body: $body);
    }

    /** PATCH /api/v1/super-admin/configuration/integrations/{id} · operationId: superAdminConfiguration_updateIntegrationConfig · requires bearer JWT (tenant scoping server-side via RLS) */
    public function superAdminConfiguration_updateIntegrationConfig(string $id, array $body): mixed
    {
        return $this->client->request('PATCH', '/api/v1/super-admin/configuration/integrations/{id}', ['id' => $id], body: $body);
    }

    /** PUT /api/v1/super-admin/configuration/secrets/{key} · operationId: superAdminConfiguration_storeSecret · requires bearer JWT (tenant scoping server-side via RLS) */
    public function superAdminConfiguration_storeSecret(string $key, array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/super-admin/configuration/secrets/{key}', ['key' => $key], body: $body);
    }

    /** PATCH /api/v1/super-admin/configuration/secrets/{key} · operationId: superAdminConfiguration_updateSecretState · requires bearer JWT (tenant scoping server-side via RLS) */
    public function superAdminConfiguration_updateSecretState(string $key, array $body): mixed
    {
        return $this->client->request('PATCH', '/api/v1/super-admin/configuration/secrets/{key}', ['key' => $key], body: $body);
    }

    /** DELETE /api/v1/super-admin/configuration/secrets/{key} · operationId: superAdminConfiguration_retireSecret · requires bearer JWT (tenant scoping server-side via RLS) */
    public function superAdminConfiguration_retireSecret(string $key): mixed
    {
        return $this->client->request('DELETE', '/api/v1/super-admin/configuration/secrets/{key}', ['key' => $key]);
    }

    /** PUT /api/v1/super-admin/configuration/settings/{key} · operationId: superAdminConfiguration_updatePlatformSetting · requires bearer JWT (tenant scoping server-side via RLS) */
    public function superAdminConfiguration_updatePlatformSetting(string $key, array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/super-admin/configuration/settings/{key}', ['key' => $key], body: $body);
    }

    /** GET /api/v1/super-admin/payout-policy · operationId: superAdminConfiguration_getPolicy · requires bearer JWT (tenant scoping server-side via RLS) */
    public function superAdminConfiguration_getPolicy(): mixed
    {
        return $this->client->request('GET', '/api/v1/super-admin/payout-policy');
    }

    /** PUT /api/v1/super-admin/payout-policy · operationId: superAdminConfiguration_updatePolicy · requires bearer JWT (tenant scoping server-side via RLS) */
    public function superAdminConfiguration_updatePolicy(array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/super-admin/payout-policy', body: $body);
    }

    /** POST /api/v1/super-admin/payout-policy/sweep · operationId: superAdminConfiguration_runSweep · requires bearer JWT (tenant scoping server-side via RLS) */
    public function superAdminConfiguration_runSweep(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/super-admin/payout-policy/sweep', body: $body);
    }

    /** GET /api/v1/super-admin/tripgic · operationId: superAdminConfiguration_overview · requires bearer JWT (tenant scoping server-side via RLS) */
    public function superAdminConfiguration_overview(): mixed
    {
        return $this->client->request('GET', '/api/v1/super-admin/tripgic');
    }

    /** PUT /api/v1/super-admin/tripgic/credentials/{environment} · operationId: superAdminConfiguration_saveCredentials · requires bearer JWT (tenant scoping server-side via RLS) */
    public function superAdminConfiguration_saveCredentials(string $environment, array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/super-admin/tripgic/credentials/{environment}', ['environment' => $environment], body: $body);
    }

    /** PATCH /api/v1/super-admin/tripgic/environment · operationId: superAdminConfiguration_selectEnvironment · requires bearer JWT (tenant scoping server-side via RLS) */
    public function superAdminConfiguration_selectEnvironment(array $body): mixed
    {
        return $this->client->request('PATCH', '/api/v1/super-admin/tripgic/environment', body: $body);
    }

    /** GET /api/v1/super-admin/tripgic/logs · operationId: superAdminConfiguration_logs · requires bearer JWT (tenant scoping server-side via RLS) */
    public function superAdminConfiguration_logs(): mixed
    {
        return $this->client->request('GET', '/api/v1/super-admin/tripgic/logs');
    }

    /** POST /api/v1/super-admin/tripgic/logs/{logId}/retry · operationId: superAdminConfiguration_retry · requires bearer JWT (tenant scoping server-side via RLS) */
    public function superAdminConfiguration_retry(string $logId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/super-admin/tripgic/logs/{logId}/retry', ['logId' => $logId], body: $body);
    }

    /** GET /api/v1/super-admin/tripgic/monitoring · operationId: superAdminConfiguration_monitoring · requires bearer JWT (tenant scoping server-side via RLS) */
    public function superAdminConfiguration_monitoring(): mixed
    {
        return $this->client->request('GET', '/api/v1/super-admin/tripgic/monitoring');
    }

    /** PATCH /api/v1/super-admin/tripgic/services/{service} · operationId: superAdminConfiguration_changeService · requires bearer JWT (tenant scoping server-side via RLS) */
    public function superAdminConfiguration_changeService(string $service, array $body): mixed
    {
        return $this->client->request('PATCH', '/api/v1/super-admin/tripgic/services/{service}', ['service' => $service], body: $body);
    }

    /** POST /api/v1/super-admin/tripgic/services/{service}/test · operationId: superAdminConfiguration_testConnection · requires bearer JWT (tenant scoping server-side via RLS) */
    public function superAdminConfiguration_testConnection(string $service, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/super-admin/tripgic/services/{service}/test', ['service' => $service], body: $body);
    }

    /** GET /api/v1/suppliers/me · operationId: supplier_get_me · requires bearer JWT (tenant scoping server-side via RLS) */
    public function supplier_get_me(): mixed
    {
        return $this->client->request('GET', '/api/v1/suppliers/me');
    }

    /** PUT /api/v1/suppliers/me · operationId: supplier_put_me · requires bearer JWT (tenant scoping server-side via RLS) */
    public function supplier_put_me(array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/suppliers/me', body: $body);
    }

    /** POST /api/v1/suppliers/me/documents · operationId: supplier_post_me_documents · requires bearer JWT (tenant scoping server-side via RLS) */
    public function supplier_post_me_documents(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/suppliers/me/documents', body: $body);
    }

    /** GET /api/v1/suppliers/me/documents/{documentId}/download · operationId: supplier_get_me_documents_documentId_download · requires bearer JWT (tenant scoping server-side via RLS) */
    public function supplier_get_me_documents_documentId_download(string $documentId): mixed
    {
        return $this->client->request('GET', '/api/v1/suppliers/me/documents/{documentId}/download', ['documentId' => $documentId]);
    }

    /** GET /api/v1/suppliers/me/listings · operationId: supplier_get_me_listings · requires bearer JWT (tenant scoping server-side via RLS) */
    public function supplier_get_me_listings(): mixed
    {
        return $this->client->request('GET', '/api/v1/suppliers/me/listings');
    }

    /** PUT /api/v1/suppliers/me/listings/{id} · operationId: supplier_put_me_listings_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public function supplier_put_me_listings_id(string $id, array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/suppliers/me/listings/{id}', ['id' => $id], body: $body);
    }

    /** POST /api/v1/suppliers/me/submit · operationId: supplier_post_me_submit · requires bearer JWT (tenant scoping server-side via RLS) */
    public function supplier_post_me_submit(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/suppliers/me/submit', body: $body);
    }

    /** POST /api/v1/supply-chain/forecasts · operationId: supplyChain_forecast · requires bearer JWT (tenant scoping server-side via RLS) */
    public function supplyChain_forecast(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/supply-chain/forecasts', body: $body);
    }

    /** POST /api/v1/supply-chain/optimization · operationId: supplyChain_optimization · requires bearer JWT (tenant scoping server-side via RLS) */
    public function supplyChain_optimization(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/supply-chain/optimization', body: $body);
    }

    /** POST /api/v1/tax/invoices · operationId: taxIntelligence_createInvoice · requires bearer JWT (tenant scoping server-side via RLS) */
    public function taxIntelligence_createInvoice(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/tax/invoices', body: $body);
    }

    /** GET /api/v1/tax/rules · operationId: taxIntelligence_listRules · requires bearer JWT (tenant scoping server-side via RLS) */
    public function taxIntelligence_listRules(): mixed
    {
        return $this->client->request('GET', '/api/v1/tax/rules');
    }

    /** POST /api/v1/tax/rules · operationId: taxIntelligence_createRule · requires bearer JWT (tenant scoping server-side via RLS) */
    public function taxIntelligence_createRule(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/tax/rules', body: $body);
    }

    /** POST /api/v1/telegram/account/link · operationId: telegram_completeAccountLink_2 · requires bearer JWT (tenant scoping server-side via RLS) */
    public function telegram_completeAccountLink_2(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/telegram/account/link', body: $body);
    }

    /** GET /api/v1/telegram/admin/analytics · operationId: telegram_analytics_2 · requires bearer JWT (tenant scoping server-side via RLS) */
    public function telegram_analytics_2(): mixed
    {
        return $this->client->request('GET', '/api/v1/telegram/admin/analytics');
    }

    /** GET /api/v1/telegram/admin/config · operationId: telegram_getConfig_2 · requires bearer JWT (tenant scoping server-side via RLS) */
    public function telegram_getConfig_2(): mixed
    {
        return $this->client->request('GET', '/api/v1/telegram/admin/config');
    }

    /** POST /api/v1/telegram/admin/config · operationId: telegram_updateConfig_2 · requires bearer JWT (tenant scoping server-side via RLS) */
    public function telegram_updateConfig_2(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/telegram/admin/config', body: $body);
    }

    /** POST /api/v1/telegram/admin/disconnect · operationId: telegram_disconnect_2 · requires bearer JWT (tenant scoping server-side via RLS) */
    public function telegram_disconnect_2(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/telegram/admin/disconnect', body: $body);
    }

    /** GET /api/v1/telegram/admin/health · operationId: telegram_health_2 · requires bearer JWT (tenant scoping server-side via RLS) */
    public function telegram_health_2(): mixed
    {
        return $this->client->request('GET', '/api/v1/telegram/admin/health');
    }

    /** POST /api/v1/telegram/admin/set-webhook · operationId: telegram_setWebhook_2 · requires bearer JWT (tenant scoping server-side via RLS) */
    public function telegram_setWebhook_2(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/telegram/admin/set-webhook', body: $body);
    }

    /** POST /api/v1/telegram/admin/test-connection · operationId: telegram_testConnection_2 · requires bearer JWT (tenant scoping server-side via RLS) */
    public function telegram_testConnection_2(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/telegram/admin/test-connection', body: $body);
    }

    /** GET /api/v1/telegram/admin/usage · operationId: telegram_usage_2 · requires bearer JWT (tenant scoping server-side via RLS) */
    public function telegram_usage_2(): mixed
    {
        return $this->client->request('GET', '/api/v1/telegram/admin/usage');
    }

    /** POST /api/v1/telegram/checkout/resume · operationId: telegram_resumeCheckout_2 · requires bearer JWT (tenant scoping server-side via RLS) */
    public function telegram_resumeCheckout_2(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/telegram/checkout/resume', body: $body);
    }

    /** POST /api/v1/telegram/mini-app/session · operationId: telegram_miniAppSession_2 · requires bearer JWT (tenant scoping server-side via RLS) */
    public function telegram_miniAppSession_2(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/telegram/mini-app/session', body: $body);
    }

    /** GET /api/v1/telegram/vendor/config · operationId: telegram_vendorTelegramConfig_2 · requires bearer JWT (tenant scoping server-side via RLS) */
    public function telegram_vendorTelegramConfig_2(): mixed
    {
        return $this->client->request('GET', '/api/v1/telegram/vendor/config');
    }

    /** POST /api/v1/telegram/webhook · operationId: telegram_webhookEvent_2 · requires bearer JWT (tenant scoping server-side via RLS) */
    public function telegram_webhookEvent_2(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/telegram/webhook', body: $body);
    }

    /** GET /api/v1/tenants/tenants · operationId: saasTenant_listTenants · requires bearer JWT (tenant scoping server-side via RLS) */
    public function saasTenant_listTenants(): mixed
    {
        return $this->client->request('GET', '/api/v1/tenants/tenants');
    }

    /** POST /api/v1/tenants/tenants · operationId: saasTenant_createTenant · requires bearer JWT (tenant scoping server-side via RLS) */
    public function saasTenant_createTenant(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/tenants/tenants', body: $body);
    }

    /** POST /api/v1/tenants/tenants/{id}/subscriptions · operationId: saasTenant_createSubscription · requires bearer JWT (tenant scoping server-side via RLS) */
    public function saasTenant_createSubscription(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/tenants/tenants/{id}/subscriptions', ['id' => $id], body: $body);
    }

    /** POST /api/v1/tenants/tenants/{id}/usage · operationId: saasTenant_recordUsage · requires bearer JWT (tenant scoping server-side via RLS) */
    public function saasTenant_recordUsage(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/tenants/tenants/{id}/usage', ['id' => $id], body: $body);
    }

    /** GET /api/v1/themes/branding-footer · operationId: themeStudio_brandingFooter · requires bearer JWT (tenant scoping server-side via RLS) */
    public function themeStudio_brandingFooter(): mixed
    {
        return $this->client->request('GET', '/api/v1/themes/branding-footer');
    }

    /** POST /api/v1/themes/branding-footer · operationId: themeStudio_upsertBrandingFooter · requires bearer JWT (tenant scoping server-side via RLS) */
    public function themeStudio_upsertBrandingFooter(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/themes/branding-footer', body: $body);
    }

    /** GET /api/v1/themes/packages · operationId: themeStudio_listPackages · requires bearer JWT (tenant scoping server-side via RLS) */
    public function themeStudio_listPackages(): mixed
    {
        return $this->client->request('GET', '/api/v1/themes/packages');
    }

    /** POST /api/v1/themes/packages · operationId: themeStudio_createPackage · requires bearer JWT (tenant scoping server-side via RLS) */
    public function themeStudio_createPackage(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/themes/packages', body: $body);
    }

    /** GET /api/v1/tripgic/services · operationId: tripgic_get_services · public endpoint (no bearer token required) */
    public function tripgic_get_services(): mixed
    {
        return $this->client->request('GET', '/api/v1/tripgic/services');
    }

    /** POST /api/v1/trust-reputation/adjustments · operationId: trustReputation_recordAdjustment · requires bearer JWT (tenant scoping server-side via RLS) */
    public function trustReputation_recordAdjustment(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/trust-reputation/adjustments', body: $body);
    }

    /** POST /api/v1/trust-reputation/audit · operationId: trustReputation_logAudit · requires bearer JWT (tenant scoping server-side via RLS) */
    public function trustReputation_logAudit(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/trust-reputation/audit', body: $body);
    }

    /** POST /api/v1/trust-reputation/factors · operationId: trustReputation_addFactor · requires bearer JWT (tenant scoping server-side via RLS) */
    public function trustReputation_addFactor(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/trust-reputation/factors', body: $body);
    }

    /** GET /api/v1/trust-reputation/scores · operationId: trustReputation_listScores · requires bearer JWT (tenant scoping server-side via RLS) */
    public function trustReputation_listScores(): mixed
    {
        return $this->client->request('GET', '/api/v1/trust-reputation/scores');
    }

    /** POST /api/v1/trust-reputation/scores · operationId: trustReputation_upsertScore · requires bearer JWT (tenant scoping server-side via RLS) */
    public function trustReputation_upsertScore(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/trust-reputation/scores', body: $body);
    }

    /** GET /api/v1/unified-products/{id} · operationId: unifiedProduct_getProduct · requires bearer JWT (tenant scoping server-side via RLS) */
    public function unifiedProduct_getProduct(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/unified-products/{id}', ['id' => $id]);
    }

    /** POST /api/v1/unified-products/{id}/attributes · operationId: unifiedProduct_createAttribute · requires bearer JWT (tenant scoping server-side via RLS) */
    public function unifiedProduct_createAttribute(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/unified-products/{id}/attributes', ['id' => $id], body: $body);
    }

    /** POST /api/v1/unified-products/{id}/extension/animal · operationId: unifiedProduct_createAnimalExt · requires bearer JWT (tenant scoping server-side via RLS) */
    public function unifiedProduct_createAnimalExt(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/unified-products/{id}/extension/animal', ['id' => $id], body: $body);
    }

    /** POST /api/v1/unified-products/{id}/extension/booking · operationId: unifiedProduct_createBookingExt · requires bearer JWT (tenant scoping server-side via RLS) */
    public function unifiedProduct_createBookingExt(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/unified-products/{id}/extension/booking', ['id' => $id], body: $body);
    }

    /** POST /api/v1/unified-products/{id}/extension/community · operationId: unifiedProduct_createCommunityExt · requires bearer JWT (tenant scoping server-side via RLS) */
    public function unifiedProduct_createCommunityExt(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/unified-products/{id}/extension/community', ['id' => $id], body: $body);
    }

    /** POST /api/v1/unified-products/{id}/extension/course · operationId: unifiedProduct_createCourseExt · requires bearer JWT (tenant scoping server-side via RLS) */
    public function unifiedProduct_createCourseExt(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/unified-products/{id}/extension/course', ['id' => $id], body: $body);
    }

    /** POST /api/v1/unified-products/{id}/extension/membership · operationId: unifiedProduct_createMembershipExt · requires bearer JWT (tenant scoping server-side via RLS) */
    public function unifiedProduct_createMembershipExt(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/unified-products/{id}/extension/membership', ['id' => $id], body: $body);
    }

    /** POST /api/v1/unified-products/{id}/extension/service · operationId: unifiedProduct_createServiceExt · requires bearer JWT (tenant scoping server-side via RLS) */
    public function unifiedProduct_createServiceExt(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/unified-products/{id}/extension/service', ['id' => $id], body: $body);
    }

    /** POST /api/v1/unified-products/{id}/extension/stream · operationId: unifiedProduct_createStreamExt · requires bearer JWT (tenant scoping server-side via RLS) */
    public function unifiedProduct_createStreamExt(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/unified-products/{id}/extension/stream', ['id' => $id], body: $body);
    }

    /** PUT /api/v1/unified-products/{id}/type · operationId: unifiedProduct_setType · requires bearer JWT (tenant scoping server-side via RLS) */
    public function unifiedProduct_setType(string $id, array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/unified-products/{id}/type', ['id' => $id], body: $body);
    }

    /** POST /api/v1/unified-products/{id}/variations · operationId: unifiedProduct_createVariation · requires bearer JWT (tenant scoping server-side via RLS) */
    public function unifiedProduct_createVariation(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/unified-products/{id}/variations', ['id' => $id], body: $body);
    }

    /** GET /api/v1/users · operationId: user_listUsers · requires bearer JWT (tenant scoping server-side via RLS) */
    public function user_listUsers(): mixed
    {
        return $this->client->request('GET', '/api/v1/users');
    }

    /** GET /api/v1/users/{id} · operationId: user_getUserById · requires bearer JWT (tenant scoping server-side via RLS) */
    public function user_getUserById(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/users/{id}', ['id' => $id]);
    }

    /** PUT /api/v1/users/{id}/role · operationId: user_updateUserRole · requires bearer JWT (tenant scoping server-side via RLS) */
    public function user_updateUserRole(string $id, array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/users/{id}/role', ['id' => $id], body: $body);
    }

    /** PUT /api/v1/users/{id}/status · operationId: user_updateUserStatus · requires bearer JWT (tenant scoping server-side via RLS) */
    public function user_updateUserStatus(string $id, array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/users/{id}/status', ['id' => $id], body: $body);
    }

    /** PUT /api/v1/users/change-password · operationId: user_changePassword · requires bearer JWT (tenant scoping server-side via RLS) */
    public function user_changePassword(array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/users/change-password', body: $body);
    }

    /** GET /api/v1/users/profile · operationId: user_getProfile · requires bearer JWT (tenant scoping server-side via RLS) */
    public function user_getProfile(): mixed
    {
        return $this->client->request('GET', '/api/v1/users/profile');
    }

    /** PUT /api/v1/users/profile · operationId: user_updateProfile · requires bearer JWT (tenant scoping server-side via RLS) */
    public function user_updateProfile(array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/users/profile', body: $body);
    }

    /** GET /api/v1/vendor-payouts/dashboard · operationId: vendorPayout_dashboard · requires bearer JWT (tenant scoping server-side via RLS) */
    public function vendorPayout_dashboard(): mixed
    {
        return $this->client->request('GET', '/api/v1/vendor-payouts/dashboard');
    }

    /** GET /api/v1/vendor-payouts/earnings · operationId: vendorPayout_earnings · requires bearer JWT (tenant scoping server-side via RLS) */
    public function vendorPayout_earnings(): mixed
    {
        return $this->client->request('GET', '/api/v1/vendor-payouts/earnings');
    }

    /** GET /api/v1/vendor-payouts/finance · operationId: vendorPayout_financeDashboard · requires bearer JWT (tenant scoping server-side via RLS) */
    public function vendorPayout_financeDashboard(): mixed
    {
        return $this->client->request('GET', '/api/v1/vendor-payouts/finance');
    }

    /** GET /api/v1/vendor-payouts/funding · operationId: vendorPayout_fundingAccounts · requires bearer JWT (tenant scoping server-side via RLS) */
    public function vendorPayout_fundingAccounts(): mixed
    {
        return $this->client->request('GET', '/api/v1/vendor-payouts/funding');
    }

    /** PUT /api/v1/vendor-payouts/funding/balance · operationId: vendorPayout_setProviderBalance · requires bearer JWT (tenant scoping server-side via RLS) */
    public function vendorPayout_setProviderBalance(array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/vendor-payouts/funding/balance', body: $body);
    }

    /** POST /api/v1/vendor-payouts/orders/{orderId}/confirm-completion · operationId: vendorPayout_completionConfirmation · requires bearer JWT (tenant scoping server-side via RLS) */
    public function vendorPayout_completionConfirmation(string $orderId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/vendor-payouts/orders/{orderId}/confirm-completion', ['orderId' => $orderId], body: $body);
    }

    /** POST /api/v1/vendor-payouts/orders/{orderId}/confirm-delivery · operationId: vendorPayout_deliveryConfirmation · requires bearer JWT (tenant scoping server-side via RLS) */
    public function vendorPayout_deliveryConfirmation(string $orderId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/vendor-payouts/orders/{orderId}/confirm-delivery', ['orderId' => $orderId], body: $body);
    }

    /** GET /api/v1/vendor-payouts/policy · operationId: vendorPayout_getPolicy · requires bearer JWT (tenant scoping server-side via RLS) */
    public function vendorPayout_getPolicy(): mixed
    {
        return $this->client->request('GET', '/api/v1/vendor-payouts/policy');
    }

    /** PUT /api/v1/vendor-payouts/policy · operationId: vendorPayout_updatePolicy · requires bearer JWT (tenant scoping server-side via RLS) */
    public function vendorPayout_updatePolicy(array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/vendor-payouts/policy', body: $body);
    }

    /** POST /api/v1/vendor-payouts/reconcile · operationId: vendorPayout_reconcile · requires bearer JWT (tenant scoping server-side via RLS) */
    public function vendorPayout_reconcile(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/vendor-payouts/reconcile', body: $body);
    }

    /** POST /api/v1/vendor-payouts/run-sweep · operationId: vendorPayout_runSweep · requires bearer JWT (tenant scoping server-side via RLS) */
    public function vendorPayout_runSweep(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/vendor-payouts/run-sweep', body: $body);
    }

    /** GET /api/v1/vendor-payouts/settlements · operationId: vendorPayout_listSettlements · requires bearer JWT (tenant scoping server-side via RLS) */
    public function vendorPayout_listSettlements(): mixed
    {
        return $this->client->request('GET', '/api/v1/vendor-payouts/settlements');
    }

    /** GET /api/v1/vendor-payouts/settlements/{id} · operationId: vendorPayout_settlementDetail · requires bearer JWT (tenant scoping server-side via RLS) */
    public function vendorPayout_settlementDetail(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/vendor-payouts/settlements/{id}', ['id' => $id]);
    }

    /** POST /api/v1/vendor-payouts/settlements/{id}/approve · operationId: vendorPayout_approve · requires bearer JWT (tenant scoping server-side via RLS) */
    public function vendorPayout_approve(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/vendor-payouts/settlements/{id}/approve', ['id' => $id], body: $body);
    }

    /** POST /api/v1/vendor-payouts/settlements/{id}/cancel · operationId: vendorPayout_cancel · requires bearer JWT (tenant scoping server-side via RLS) */
    public function vendorPayout_cancel(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/vendor-payouts/settlements/{id}/cancel', ['id' => $id], body: $body);
    }

    /** POST /api/v1/vendor-payouts/settlements/{id}/hold · operationId: vendorPayout_hold · requires bearer JWT (tenant scoping server-side via RLS) */
    public function vendorPayout_hold(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/vendor-payouts/settlements/{id}/hold', ['id' => $id], body: $body);
    }

    /** GET /api/v1/vendor-payouts/settlements/{id}/ledger · operationId: vendorPayout_settlementLedger · requires bearer JWT (tenant scoping server-side via RLS) */
    public function vendorPayout_settlementLedger(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/vendor-payouts/settlements/{id}/ledger', ['id' => $id]);
    }

    /** POST /api/v1/vendor-payouts/settlements/{id}/release · operationId: vendorPayout_release · requires bearer JWT (tenant scoping server-side via RLS) */
    public function vendorPayout_release(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/vendor-payouts/settlements/{id}/release', ['id' => $id], body: $body);
    }

    /** POST /api/v1/vendor-payouts/settlements/{id}/retry · operationId: vendorPayout_retry · requires bearer JWT (tenant scoping server-side via RLS) */
    public function vendorPayout_retry(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/vendor-payouts/settlements/{id}/retry', ['id' => $id], body: $body);
    }

    /** POST /api/v1/vendor-payouts/settlements/{id}/sync-funding · operationId: vendorPayout_syncFunding · requires bearer JWT (tenant scoping server-side via RLS) */
    public function vendorPayout_syncFunding(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/vendor-payouts/settlements/{id}/sync-funding', ['id' => $id], body: $body);
    }

    /** POST /api/v1/vendor-payouts/webhooks/{provider} · operationId: vendorPayout_payoutWebhook · requires bearer JWT (tenant scoping server-side via RLS) */
    public function vendorPayout_payoutWebhook(string $provider, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/vendor-payouts/webhooks/{provider}', ['provider' => $provider], body: $body);
    }

    /** GET /api/v1/vendor-products · operationId: vendorProduct_list · requires bearer JWT (tenant scoping server-side via RLS) */
    public function vendorProduct_list(): mixed
    {
        return $this->client->request('GET', '/api/v1/vendor-products');
    }

    /** POST /api/v1/vendor-products · operationId: vendorProduct_save · requires bearer JWT (tenant scoping server-side via RLS) */
    public function vendorProduct_save(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/vendor-products', body: $body);
    }

    /** GET /api/v1/vendor-products/{id} · operationId: vendorProduct_detail · requires bearer JWT (tenant scoping server-side via RLS) */
    public function vendorProduct_detail(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/vendor-products/{id}', ['id' => $id]);
    }

    /** POST /api/v1/vendor-products/{id}/duplicate · operationId: vendorProduct_duplicate · requires bearer JWT (tenant scoping server-side via RLS) */
    public function vendorProduct_duplicate(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/vendor-products/{id}/duplicate', ['id' => $id], body: $body);
    }

    /** POST /api/v1/vendor-products/{id}/inventory/adjust · operationId: vendorProduct_adjustInventory · requires bearer JWT (tenant scoping server-side via RLS) */
    public function vendorProduct_adjustInventory(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/vendor-products/{id}/inventory/adjust', ['id' => $id], body: $body);
    }

    /** GET /api/v1/vendor-products/{id}/inventory/history · operationId: vendorProduct_inventoryHistoryHandler · requires bearer JWT (tenant scoping server-side via RLS) */
    public function vendorProduct_inventoryHistoryHandler(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/vendor-products/{id}/inventory/history', ['id' => $id]);
    }

    /** POST /api/v1/vendor-products/{id}/media/reorder · operationId: vendorProduct_reorderMedia · requires bearer JWT (tenant scoping server-side via RLS) */
    public function vendorProduct_reorderMedia(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/vendor-products/{id}/media/reorder', ['id' => $id], body: $body);
    }

    /** POST /api/v1/vendor-products/{id}/publish · operationId: vendorProduct_publish · requires bearer JWT (tenant scoping server-side via RLS) */
    public function vendorProduct_publish(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/vendor-products/{id}/publish', ['id' => $id], body: $body);
    }

    /** GET /api/v1/vendor-products/{id}/publish-check · operationId: vendorProduct_publishCheck · requires bearer JWT (tenant scoping server-side via RLS) */
    public function vendorProduct_publishCheck(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/vendor-products/{id}/publish-check', ['id' => $id]);
    }

    /** POST /api/v1/vendor-products/ai/assist · operationId: vendorProduct_aiAssist · requires bearer JWT (tenant scoping server-side via RLS) */
    public function vendorProduct_aiAssist(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/vendor-products/ai/assist', body: $body);
    }

    /** GET /api/v1/vendor-products/analytics/overview · operationId: vendorProduct_analytics · requires bearer JWT (tenant scoping server-side via RLS) */
    public function vendorProduct_analytics(): mixed
    {
        return $this->client->request('GET', '/api/v1/vendor-products/analytics/overview');
    }

    /** GET /api/v1/vendor-products/barcode/{code} · operationId: vendorProduct_barcodeLookup · requires bearer JWT (tenant scoping server-side via RLS) */
    public function vendorProduct_barcodeLookup(string $code): mixed
    {
        return $this->client->request('GET', '/api/v1/vendor-products/barcode/{code}', ['code' => $code]);
    }

    /** POST /api/v1/vendor-products/bulk · operationId: vendorProduct_bulk · requires bearer JWT (tenant scoping server-side via RLS) */
    public function vendorProduct_bulk(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/vendor-products/bulk', body: $body);
    }

    /** GET /api/v1/vendor-products/capabilities · operationId: vendorProduct_mediaCapabilities · requires bearer JWT (tenant scoping server-side via RLS) */
    public function vendorProduct_mediaCapabilities(): mixed
    {
        return $this->client->request('GET', '/api/v1/vendor-products/capabilities');
    }

    /** GET /api/v1/vendor-products/categories/{categoryId}/attributes · operationId: vendorProduct_categoryAttributes · requires bearer JWT (tenant scoping server-side via RLS) */
    public function vendorProduct_categoryAttributes(string $categoryId): mixed
    {
        return $this->client->request('GET', '/api/v1/vendor-products/categories/{categoryId}/attributes', ['categoryId' => $categoryId]);
    }

    /** GET /api/v1/vendor-products/categories/tree · operationId: vendorProduct_categories · requires bearer JWT (tenant scoping server-side via RLS) */
    public function vendorProduct_categories(): mixed
    {
        return $this->client->request('GET', '/api/v1/vendor-products/categories/tree');
    }

    /** GET /api/v1/vendor-products/drafts · operationId: vendorProduct_listDrafts · requires bearer JWT (tenant scoping server-side via RLS) */
    public function vendorProduct_listDrafts(): mixed
    {
        return $this->client->request('GET', '/api/v1/vendor-products/drafts');
    }

    /** POST /api/v1/vendor-products/drafts · operationId: vendorProduct_saveDraft · requires bearer JWT (tenant scoping server-side via RLS) */
    public function vendorProduct_saveDraft(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/vendor-products/drafts', body: $body);
    }

    /** GET /api/v1/vendor-products/drafts/{id} · operationId: vendorProduct_getDraft · requires bearer JWT (tenant scoping server-side via RLS) */
    public function vendorProduct_getDraft(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/vendor-products/drafts/{id}', ['id' => $id]);
    }

    /** DELETE /api/v1/vendor-products/drafts/{id} · operationId: vendorProduct_deleteDraft · requires bearer JWT (tenant scoping server-side via RLS) */
    public function vendorProduct_deleteDraft(string $id): mixed
    {
        return $this->client->request('DELETE', '/api/v1/vendor-products/drafts/{id}', ['id' => $id]);
    }

    /** POST /api/v1/vendor-products/export · operationId: vendorProduct_exportProducts · requires bearer JWT (tenant scoping server-side via RLS) */
    public function vendorProduct_exportProducts(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/vendor-products/export', body: $body);
    }

    /** POST /api/v1/vendor-products/import · operationId: vendorProduct_startImport · requires bearer JWT (tenant scoping server-side via RLS) */
    public function vendorProduct_startImport(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/vendor-products/import', body: $body);
    }

    /** GET /api/v1/vendor-products/import/jobs · operationId: vendorProduct_listJobs · requires bearer JWT (tenant scoping server-side via RLS) */
    public function vendorProduct_listJobs(): mixed
    {
        return $this->client->request('GET', '/api/v1/vendor-products/import/jobs');
    }

    /** GET /api/v1/vendor-products/import/jobs/{jobId} · operationId: vendorProduct_getJob · requires bearer JWT (tenant scoping server-side via RLS) */
    public function vendorProduct_getJob(string $jobId): mixed
    {
        return $this->client->request('GET', '/api/v1/vendor-products/import/jobs/{jobId}', ['jobId' => $jobId]);
    }

    /** POST /api/v1/vendor-products/import/jobs/{jobId}/confirm · operationId: vendorProduct_confirmImport · requires bearer JWT (tenant scoping server-side via RLS) */
    public function vendorProduct_confirmImport(string $jobId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/vendor-products/import/jobs/{jobId}/confirm', ['jobId' => $jobId], body: $body);
    }

    /** GET /api/v1/vendor-products/import/template · operationId: vendorProduct_importTemplate · requires bearer JWT (tenant scoping server-side via RLS) */
    public function vendorProduct_importTemplate(): mixed
    {
        return $this->client->request('GET', '/api/v1/vendor-products/import/template');
    }

    /** GET /api/v1/vendor-products/limits · operationId: vendorProduct_limits · requires bearer JWT (tenant scoping server-side via RLS) */
    public function vendorProduct_limits(): mixed
    {
        return $this->client->request('GET', '/api/v1/vendor-products/limits');
    }

    /** GET /api/v1/vendor-products/media · operationId: vendorProduct_mediaLibrary · requires bearer JWT (tenant scoping server-side via RLS) */
    public function vendorProduct_mediaLibrary(): mixed
    {
        return $this->client->request('GET', '/api/v1/vendor-products/media');
    }

    /** PATCH /api/v1/vendor-products/media/{mediaId} · operationId: vendorProduct_updateMedia · requires bearer JWT (tenant scoping server-side via RLS) */
    public function vendorProduct_updateMedia(string $mediaId, array $body): mixed
    {
        return $this->client->request('PATCH', '/api/v1/vendor-products/media/{mediaId}', ['mediaId' => $mediaId], body: $body);
    }

    /** DELETE /api/v1/vendor-products/media/{mediaId} · operationId: vendorProduct_deleteMedia · requires bearer JWT (tenant scoping server-side via RLS) */
    public function vendorProduct_deleteMedia(string $mediaId): mixed
    {
        return $this->client->request('DELETE', '/api/v1/vendor-products/media/{mediaId}', ['mediaId' => $mediaId]);
    }

    /** POST /api/v1/vendor-products/media/crop-image · operationId: vendorProduct_cropImage · requires bearer JWT (tenant scoping server-side via RLS) */
    public function vendorProduct_cropImage(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/vendor-products/media/crop-image', body: $body);
    }

    /** POST /api/v1/vendor-products/media/remove-background · operationId: vendorProduct_removeBg · requires bearer JWT (tenant scoping server-side via RLS) */
    public function vendorProduct_removeBg(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/vendor-products/media/remove-background', body: $body);
    }

    /** POST /api/v1/vendor-products/media/upload-file · operationId: vendorProduct_uploadFile · requires bearer JWT (tenant scoping server-side via RLS) */
    public function vendorProduct_uploadFile(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/vendor-products/media/upload-file', body: $body);
    }

    /** POST /api/v1/vendor-products/media/upload-image · operationId: vendorProduct_uploadImage · requires bearer JWT (tenant scoping server-side via RLS) */
    public function vendorProduct_uploadImage(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/vendor-products/media/upload-image', body: $body);
    }

    /** GET /api/v1/vendor-products/promotions · operationId: vendorProduct_listPromotions · requires bearer JWT (tenant scoping server-side via RLS) */
    public function vendorProduct_listPromotions(): mixed
    {
        return $this->client->request('GET', '/api/v1/vendor-products/promotions');
    }

    /** POST /api/v1/vendor-products/promotions · operationId: vendorProduct_createPromotion · requires bearer JWT (tenant scoping server-side via RLS) */
    public function vendorProduct_createPromotion(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/vendor-products/promotions', body: $body);
    }

    /** GET /api/v1/vendor-products/reviews · operationId: vendorProduct_reviews · requires bearer JWT (tenant scoping server-side via RLS) */
    public function vendorProduct_reviews(): mixed
    {
        return $this->client->request('GET', '/api/v1/vendor-products/reviews');
    }

    /** POST /api/v1/vendor-products/reviews/{reviewId}/reply · operationId: vendorProduct_replyReview · requires bearer JWT (tenant scoping server-side via RLS) */
    public function vendorProduct_replyReview(string $reviewId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/vendor-products/reviews/{reviewId}/reply', ['reviewId' => $reviewId], body: $body);
    }

    /** POST /api/v1/vendor-products/seo/suggest · operationId: vendorProduct_seoSuggest · requires bearer JWT (tenant scoping server-side via RLS) */
    public function vendorProduct_seoSuggest(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/vendor-products/seo/suggest', body: $body);
    }

    /** GET /api/v1/vendor-products/stats · operationId: vendorProduct_stats · requires bearer JWT (tenant scoping server-side via RLS) */
    public function vendorProduct_stats(): mixed
    {
        return $this->client->request('GET', '/api/v1/vendor-products/stats');
    }

    /** POST /api/v1/vendor-products/sync · operationId: vendorProduct_startSync · requires bearer JWT (tenant scoping server-side via RLS) */
    public function vendorProduct_startSync(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/vendor-products/sync', body: $body);
    }

    /** POST /api/v1/vendor-products/variations/combinations · operationId: vendorProduct_variationCombinations · requires bearer JWT (tenant scoping server-side via RLS) */
    public function vendorProduct_variationCombinations(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/vendor-products/variations/combinations', body: $body);
    }

    /** GET /api/v1/vendor-products/warehouses · operationId: vendorProduct_listWarehouses · requires bearer JWT (tenant scoping server-side via RLS) */
    public function vendorProduct_listWarehouses(): mixed
    {
        return $this->client->request('GET', '/api/v1/vendor-products/warehouses');
    }

    /** POST /api/v1/vendor-products/warehouses · operationId: vendorProduct_createWarehouse · requires bearer JWT (tenant scoping server-side via RLS) */
    public function vendorProduct_createWarehouse(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/vendor-products/warehouses', body: $body);
    }

    /** GET /api/v1/vendor-products/warehouses/stock · operationId: vendorProduct_warehouseStock · requires bearer JWT (tenant scoping server-side via RLS) */
    public function vendorProduct_warehouseStock(): mixed
    {
        return $this->client->request('GET', '/api/v1/vendor-products/warehouses/stock');
    }

    /** POST /api/v1/vendor-products/warehouses/stock · operationId: vendorProduct_upsertWarehouseStock · requires bearer JWT (tenant scoping server-side via RLS) */
    public function vendorProduct_upsertWarehouseStock(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/vendor-products/warehouses/stock', body: $body);
    }

    /** GET /api/v1/vendor-products/warehouses/transfers · operationId: vendorProduct_listTransfers · requires bearer JWT (tenant scoping server-side via RLS) */
    public function vendorProduct_listTransfers(): mixed
    {
        return $this->client->request('GET', '/api/v1/vendor-products/warehouses/transfers');
    }

    /** POST /api/v1/vendor-products/warehouses/transfers · operationId: vendorProduct_createTransfer · requires bearer JWT (tenant scoping server-side via RLS) */
    public function vendorProduct_createTransfer(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/vendor-products/warehouses/transfers', body: $body);
    }

    /** POST /api/v1/vendor-products/warehouses/transfers/{transferId}/complete · operationId: vendorProduct_completeTransfer · requires bearer JWT (tenant scoping server-side via RLS) */
    public function vendorProduct_completeTransfer(string $transferId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/vendor-products/warehouses/transfers/{transferId}/complete', ['transferId' => $transferId], body: $body);
    }

    /** GET /api/v1/vendor-settlements/accounts · operationId: vendorSettlement_listAccounts · requires bearer JWT (tenant scoping server-side via RLS) */
    public function vendorSettlement_listAccounts(): mixed
    {
        return $this->client->request('GET', '/api/v1/vendor-settlements/accounts');
    }

    /** POST /api/v1/vendor-settlements/accounts · operationId: vendorSettlement_upsertAccount · requires bearer JWT (tenant scoping server-side via RLS) */
    public function vendorSettlement_upsertAccount(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/vendor-settlements/accounts', body: $body);
    }

    /** GET /api/v1/vendor-settlements/accounts/pending · operationId: vendorSettlement_listPendingAccounts · requires bearer JWT (tenant scoping server-side via RLS) */
    public function vendorSettlement_listPendingAccounts(): mixed
    {
        return $this->client->request('GET', '/api/v1/vendor-settlements/accounts/pending');
    }

    /** GET /api/v1/vendor-settlements/audit · operationId: vendorSettlement_listAudit · requires bearer JWT (tenant scoping server-side via RLS) */
    public function vendorSettlement_listAudit(): mixed
    {
        return $this->client->request('GET', '/api/v1/vendor-settlements/audit');
    }

    /** GET /api/v1/vendor-settlements/batches · operationId: vendorSettlement_listBatches · requires bearer JWT (tenant scoping server-side via RLS) */
    public function vendorSettlement_listBatches(): mixed
    {
        return $this->client->request('GET', '/api/v1/vendor-settlements/batches');
    }

    /** POST /api/v1/vendor-settlements/batches · operationId: vendorSettlement_createBatch · requires bearer JWT (tenant scoping server-side via RLS) */
    public function vendorSettlement_createBatch(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/vendor-settlements/batches', body: $body);
    }

    /** POST /api/v1/vendor-settlements/batches/{id}/submit · operationId: vendorSettlement_submitBatch · requires bearer JWT (tenant scoping server-side via RLS) */
    public function vendorSettlement_submitBatch(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/vendor-settlements/batches/{id}/submit', ['id' => $id], body: $body);
    }

    /** POST /api/v1/vendor-settlements/daily-job · operationId: vendorSettlement_runDailyJob · requires bearer JWT (tenant scoping server-side via RLS) */
    public function vendorSettlement_runDailyJob(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/vendor-settlements/daily-job', body: $body);
    }

    /** GET /api/v1/vendor-settlements/dashboard · operationId: vendorSettlement_dashboard · requires bearer JWT (tenant scoping server-side via RLS) */
    public function vendorSettlement_dashboard(): mixed
    {
        return $this->client->request('GET', '/api/v1/vendor-settlements/dashboard');
    }

    /** GET /api/v1/vendor-settlements/funds-checks · operationId: vendorSettlement_listFunds · requires bearer JWT (tenant scoping server-side via RLS) */
    public function vendorSettlement_listFunds(): mixed
    {
        return $this->client->request('GET', '/api/v1/vendor-settlements/funds-checks');
    }

    /** POST /api/v1/vendor-settlements/funds-checks · operationId: vendorSettlement_recordFunds · requires bearer JWT (tenant scoping server-side via RLS) */
    public function vendorSettlement_recordFunds(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/vendor-settlements/funds-checks', body: $body);
    }

    /** GET /api/v1/vendor-settlements/rules · operationId: vendorSettlement_listRules · requires bearer JWT (tenant scoping server-side via RLS) */
    public function vendorSettlement_listRules(): mixed
    {
        return $this->client->request('GET', '/api/v1/vendor-settlements/rules');
    }

    /** POST /api/v1/vendor-settlements/rules · operationId: vendorSettlement_upsertRule · requires bearer JWT (tenant scoping server-side via RLS) */
    public function vendorSettlement_upsertRule(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/vendor-settlements/rules', body: $body);
    }

    /** GET /api/v1/vendor-settlements/settlements · operationId: vendorSettlement_listSettlements · requires bearer JWT (tenant scoping server-side via RLS) */
    public function vendorSettlement_listSettlements(): mixed
    {
        return $this->client->request('GET', '/api/v1/vendor-settlements/settlements');
    }

    /** POST /api/v1/vendor-settlements/settlements · operationId: vendorSettlement_createSettlement · requires bearer JWT (tenant scoping server-side via RLS) */
    public function vendorSettlement_createSettlement(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/vendor-settlements/settlements', body: $body);
    }

    /** POST /api/v1/vendor-settlements/settlements/{id}/approve · operationId: vendorSettlement_approveSettlement · requires bearer JWT (tenant scoping server-side via RLS) */
    public function vendorSettlement_approveSettlement(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/vendor-settlements/settlements/{id}/approve', ['id' => $id], body: $body);
    }

    /** POST /api/v1/vendor-settlements/settlements/{id}/eligibility · operationId: vendorSettlement_checkEligibility · requires bearer JWT (tenant scoping server-side via RLS) */
    public function vendorSettlement_checkEligibility(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/vendor-settlements/settlements/{id}/eligibility', ['id' => $id], body: $body);
    }

    /** POST /api/v1/vendor-settlements/settlements/{id}/hold · operationId: vendorSettlement_holdSettlement · requires bearer JWT (tenant scoping server-side via RLS) */
    public function vendorSettlement_holdSettlement(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/vendor-settlements/settlements/{id}/hold', ['id' => $id], body: $body);
    }

    /** POST /api/v1/vendor-settlements/settlements/{id}/release · operationId: vendorSettlement_releaseSettlement · requires bearer JWT (tenant scoping server-side via RLS) */
    public function vendorSettlement_releaseSettlement(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/vendor-settlements/settlements/{id}/release', ['id' => $id], body: $body);
    }

    /** POST /api/v1/vendor-settlements/settlements/{id}/transfer · operationId: vendorSettlement_createTransfer · requires bearer JWT (tenant scoping server-side via RLS) */
    public function vendorSettlement_createTransfer(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/vendor-settlements/settlements/{id}/transfer', ['id' => $id], body: $body);
    }

    /** GET /api/v1/vendor-settlements/transfers · operationId: vendorSettlement_listTransfers · requires bearer JWT (tenant scoping server-side via RLS) */
    public function vendorSettlement_listTransfers(): mixed
    {
        return $this->client->request('GET', '/api/v1/vendor-settlements/transfers');
    }

    /** POST /api/v1/vendor-settlements/transfers/{id}/complete · operationId: vendorSettlement_completeTransfer · requires bearer JWT (tenant scoping server-side via RLS) */
    public function vendorSettlement_completeTransfer(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/vendor-settlements/transfers/{id}/complete', ['id' => $id], body: $body);
    }

    /** POST /api/v1/vendor-settlements/transfers/{id}/fail · operationId: vendorSettlement_failTransfer · requires bearer JWT (tenant scoping server-side via RLS) */
    public function vendorSettlement_failTransfer(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/vendor-settlements/transfers/{id}/fail', ['id' => $id], body: $body);
    }

    /** POST /api/v1/vendor-settlements/transfers/{id}/submit · operationId: vendorSettlement_submitTransfer · requires bearer JWT (tenant scoping server-side via RLS) */
    public function vendorSettlement_submitTransfer(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/vendor-settlements/transfers/{id}/submit', ['id' => $id], body: $body);
    }

    /** GET /api/v1/vendor-sla/me · operationId: vendorSla_getMySlaScore · requires bearer JWT (tenant scoping server-side via RLS) */
    public function vendorSla_getMySlaScore(): mixed
    {
        return $this->client->request('GET', '/api/v1/vendor-sla/me');
    }

    /** PUT /api/v1/vendor-sla/me/config · operationId: vendorSla_updateMySlaConfig · requires bearer JWT (tenant scoping server-side via RLS) */
    public function vendorSla_updateMySlaConfig(array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/vendor-sla/me/config', body: $body);
    }

    /** GET /api/v1/vendor-sla/vendors/{vendorId} · operationId: vendorSla_getVendorSlaScore · requires bearer JWT (tenant scoping server-side via RLS) */
    public function vendorSla_getVendorSlaScore(string $vendorId): mixed
    {
        return $this->client->request('GET', '/api/v1/vendor-sla/vendors/{vendorId}', ['vendorId' => $vendorId]);
    }

    /** GET /api/v1/vendor-success/benchmark · operationId: vendorSuccess_benchmark · requires bearer JWT (tenant scoping server-side via RLS) */
    public function vendorSuccess_benchmark(): mixed
    {
        return $this->client->request('GET', '/api/v1/vendor-success/benchmark');
    }

    /** GET /api/v1/vendor-success/coach · operationId: vendorSuccess_coach · requires bearer JWT (tenant scoping server-side via RLS) */
    public function vendorSuccess_coach(): mixed
    {
        return $this->client->request('GET', '/api/v1/vendor-success/coach');
    }

    /** GET /api/v1/vendor-success/health-score · operationId: vendorSuccess_healthScore · requires bearer JWT (tenant scoping server-side via RLS) */
    public function vendorSuccess_healthScore(): mixed
    {
        return $this->client->request('GET', '/api/v1/vendor-success/health-score');
    }

    /** GET /api/v1/vendor-success/performance · operationId: vendorSuccess_performance · requires bearer JWT (tenant scoping server-side via RLS) */
    public function vendorSuccess_performance(): mixed
    {
        return $this->client->request('GET', '/api/v1/vendor-success/performance');
    }

    /** POST /api/v1/vendor-success/performance · operationId: vendorSuccess_record · requires bearer JWT (tenant scoping server-side via RLS) */
    public function vendorSuccess_record(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/vendor-success/performance', body: $body);
    }

    /** POST /api/v1/vendor/delivery/exceptions/{exceptionId}/resolve · operationId: vendorDelivery_resolveException · requires bearer JWT (tenant scoping server-side via RLS) */
    public function vendorDelivery_resolveException(string $exceptionId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/vendor/delivery/exceptions/{exceptionId}/resolve', ['exceptionId' => $exceptionId], body: $body);
    }

    /** GET /api/v1/vendor/delivery/orders · operationId: vendorDelivery_listFulfilments · requires bearer JWT (tenant scoping server-side via RLS) */
    public function vendorDelivery_listFulfilments(): mixed
    {
        return $this->client->request('GET', '/api/v1/vendor/delivery/orders');
    }

    /** POST /api/v1/vendor/delivery/orders/{groupId}/accept · operationId: vendorDelivery_acceptOrder · requires bearer JWT (tenant scoping server-side via RLS) */
    public function vendorDelivery_acceptOrder(string $groupId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/vendor/delivery/orders/{groupId}/accept', ['groupId' => $groupId], body: $body);
    }

    /** POST /api/v1/vendor/delivery/orders/{groupId}/dispatch · operationId: vendorDelivery_dispatch · requires bearer JWT (tenant scoping server-side via RLS) */
    public function vendorDelivery_dispatch(string $groupId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/vendor/delivery/orders/{groupId}/dispatch', ['groupId' => $groupId], body: $body);
    }

    /** POST /api/v1/vendor/delivery/orders/{groupId}/prepared · operationId: vendorDelivery_markPrepared · requires bearer JWT (tenant scoping server-side via RLS) */
    public function vendorDelivery_markPrepared(string $groupId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/vendor/delivery/orders/{groupId}/prepared', ['groupId' => $groupId], body: $body);
    }

    /** POST /api/v1/vendor/delivery/orders/{groupId}/ready · operationId: vendorDelivery_markReady · requires bearer JWT (tenant scoping server-side via RLS) */
    public function vendorDelivery_markReady(string $groupId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/vendor/delivery/orders/{groupId}/ready', ['groupId' => $groupId], body: $body);
    }

    /** POST /api/v1/vendor/delivery/orders/{groupId}/reject · operationId: vendorDelivery_rejectOrder · requires bearer JWT (tenant scoping server-side via RLS) */
    public function vendorDelivery_rejectOrder(string $groupId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/vendor/delivery/orders/{groupId}/reject', ['groupId' => $groupId], body: $body);
    }

    /** GET /api/v1/vendor/delivery/orders/{orderId}/tracking · operationId: vendorDelivery_orderTracking · requires bearer JWT (tenant scoping server-side via RLS) */
    public function vendorDelivery_orderTracking(string $orderId): mixed
    {
        return $this->client->request('GET', '/api/v1/vendor/delivery/orders/{orderId}/tracking', ['orderId' => $orderId]);
    }

    /** GET /api/v1/vendor/delivery/performance · operationId: vendorDelivery_performance · requires bearer JWT (tenant scoping server-side via RLS) */
    public function vendorDelivery_performance(): mixed
    {
        return $this->client->request('GET', '/api/v1/vendor/delivery/performance');
    }

    /** GET /api/v1/vendor/delivery/returns · operationId: vendorDelivery_listReturns · requires bearer JWT (tenant scoping server-side via RLS) */
    public function vendorDelivery_listReturns(): mixed
    {
        return $this->client->request('GET', '/api/v1/vendor/delivery/returns');
    }

    /** POST /api/v1/vendor/delivery/returns/{returnId}/arrange · operationId: vendorDelivery_arrangeReturn · requires bearer JWT (tenant scoping server-side via RLS) */
    public function vendorDelivery_arrangeReturn(string $returnId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/vendor/delivery/returns/{returnId}/arrange', ['returnId' => $returnId], body: $body);
    }

    /** POST /api/v1/vendor/delivery/returns/{returnId}/inspect · operationId: vendorDelivery_inspectReturn · requires bearer JWT (tenant scoping server-side via RLS) */
    public function vendorDelivery_inspectReturn(string $returnId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/vendor/delivery/returns/{returnId}/inspect', ['returnId' => $returnId], body: $body);
    }

    /** POST /api/v1/vendor/delivery/returns/{returnId}/receive · operationId: vendorDelivery_receiveReturn · requires bearer JWT (tenant scoping server-side via RLS) */
    public function vendorDelivery_receiveReturn(string $returnId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/vendor/delivery/returns/{returnId}/receive', ['returnId' => $returnId], body: $body);
    }

    /** GET /api/v1/vendor/delivery/shipments/{shipmentId} · operationId: vendorDelivery_shipmentDetail · requires bearer JWT (tenant scoping server-side via RLS) */
    public function vendorDelivery_shipmentDetail(string $shipmentId): mixed
    {
        return $this->client->request('GET', '/api/v1/vendor/delivery/shipments/{shipmentId}', ['shipmentId' => $shipmentId]);
    }

    /** POST /api/v1/vendor/delivery/shipments/{shipmentId}/cancel · operationId: vendorDelivery_cancelShipment · requires bearer JWT (tenant scoping server-side via RLS) */
    public function vendorDelivery_cancelShipment(string $shipmentId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/vendor/delivery/shipments/{shipmentId}/cancel', ['shipmentId' => $shipmentId], body: $body);
    }

    /** POST /api/v1/vendor/delivery/shipments/{shipmentId}/exceptions · operationId: vendorDelivery_raiseException · requires bearer JWT (tenant scoping server-side via RLS) */
    public function vendorDelivery_raiseException(string $shipmentId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/vendor/delivery/shipments/{shipmentId}/exceptions', ['shipmentId' => $shipmentId], body: $body);
    }

    /** GET /api/v1/vendor/delivery/shipments/{shipmentId}/label · operationId: vendorDelivery_label · requires bearer JWT (tenant scoping server-side via RLS) */
    public function vendorDelivery_label(string $shipmentId): mixed
    {
        return $this->client->request('GET', '/api/v1/vendor/delivery/shipments/{shipmentId}/label', ['shipmentId' => $shipmentId]);
    }

    /** POST /api/v1/vendor/delivery/shipments/{shipmentId}/waybill · operationId: vendorDelivery_recordWaybill · requires bearer JWT (tenant scoping server-side via RLS) */
    public function vendorDelivery_recordWaybill(string $shipmentId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/vendor/delivery/shipments/{shipmentId}/waybill', ['shipmentId' => $shipmentId], body: $body);
    }

    /** GET /api/v1/vendor/delivery/track/{trackingNumber} · operationId: vendorDelivery_trackByNumber · requires bearer JWT (tenant scoping server-side via RLS) */
    public function vendorDelivery_trackByNumber(string $trackingNumber): mixed
    {
        return $this->client->request('GET', '/api/v1/vendor/delivery/track/{trackingNumber}', ['trackingNumber' => $trackingNumber]);
    }

    /** GET /api/v1/visitor-intelligence/analytics · operationId: visitorIntelligence_analyticsSummary · requires bearer JWT (tenant scoping server-side via RLS) */
    public function visitorIntelligence_analyticsSummary(): mixed
    {
        return $this->client->request('GET', '/api/v1/visitor-intelligence/analytics');
    }

    /** GET /api/v1/visitor-intelligence/config · operationId: visitorIntelligence_getConfig · requires bearer JWT (tenant scoping server-side via RLS) */
    public function visitorIntelligence_getConfig(): mixed
    {
        return $this->client->request('GET', '/api/v1/visitor-intelligence/config');
    }

    /** PUT /api/v1/visitor-intelligence/config · operationId: visitorIntelligence_updateConfig · requires bearer JWT (tenant scoping server-side via RLS) */
    public function visitorIntelligence_updateConfig(array $body): mixed
    {
        return $this->client->request('PUT', '/api/v1/visitor-intelligence/config', body: $body);
    }

    /** GET /api/v1/visitor-intelligence/map · operationId: visitorIntelligence_liveMap · requires bearer JWT (tenant scoping server-side via RLS) */
    public function visitorIntelligence_liveMap(): mixed
    {
        return $this->client->request('GET', '/api/v1/visitor-intelligence/map');
    }

    /** GET /api/v1/visitor-intelligence/online · operationId: visitorIntelligence_online · requires bearer JWT (tenant scoping server-side via RLS) */
    public function visitorIntelligence_online(): mixed
    {
        return $this->client->request('GET', '/api/v1/visitor-intelligence/online');
    }

    /** GET /api/v1/visitor-intelligence/realtime/stream · operationId: visitorIntelligence_realtimeStream · requires bearer JWT (tenant scoping server-side via RLS) */
    public function visitorIntelligence_realtimeStream(): mixed
    {
        return $this->client->request('GET', '/api/v1/visitor-intelligence/realtime/stream');
    }

    /** GET /api/v1/visitor-intelligence/reports · operationId: visitorIntelligence_reports · requires bearer JWT (tenant scoping server-side via RLS) */
    public function visitorIntelligence_reports(): mixed
    {
        return $this->client->request('GET', '/api/v1/visitor-intelligence/reports');
    }

    /** POST /api/v1/visitor-intelligence/session/end · operationId: visitorIntelligence_endSession · public endpoint (no bearer token required) */
    public function visitorIntelligence_endSession(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/visitor-intelligence/session/end', body: $body);
    }

    /** POST /api/v1/visitor-intelligence/track · operationId: visitorIntelligence_track · public endpoint (no bearer token required) */
    public function visitorIntelligence_track(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/visitor-intelligence/track', body: $body);
    }

    /** GET /api/v1/visitor-intelligence/traffic-sources · operationId: visitorIntelligence_trafficSources · requires bearer JWT (tenant scoping server-side via RLS) */
    public function visitorIntelligence_trafficSources(): mixed
    {
        return $this->client->request('GET', '/api/v1/visitor-intelligence/traffic-sources');
    }

    /** GET /api/v1/voice/calls · operationId: voiceCall_listMyCalls · requires bearer JWT (tenant scoping server-side via RLS) */
    public function voiceCall_listMyCalls(): mixed
    {
        return $this->client->request('GET', '/api/v1/voice/calls');
    }

    /** POST /api/v1/voice/calls · operationId: voiceCall_initiateCall · requires bearer JWT (tenant scoping server-side via RLS) */
    public function voiceCall_initiateCall(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/voice/calls', body: $body);
    }

    /** GET /api/v1/voice/calls/{id} · operationId: voiceCall_getCall · requires bearer JWT (tenant scoping server-side via RLS) */
    public function voiceCall_getCall(string $id): mixed
    {
        return $this->client->request('GET', '/api/v1/voice/calls/{id}', ['id' => $id]);
    }

    /** POST /api/v1/voice/calls/{id}/accept · operationId: voiceCall_acceptCall · requires bearer JWT (tenant scoping server-side via RLS) */
    public function voiceCall_acceptCall(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/voice/calls/{id}/accept', ['id' => $id], body: $body);
    }

    /** POST /api/v1/voice/calls/{id}/answer · operationId: voiceCall_relaySignal_2 · requires bearer JWT (tenant scoping server-side via RLS) */
    public function voiceCall_relaySignal_2(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/voice/calls/{id}/answer', ['id' => $id], body: $body);
    }

    /** POST /api/v1/voice/calls/{id}/end · operationId: voiceCall_endCall · requires bearer JWT (tenant scoping server-side via RLS) */
    public function voiceCall_endCall(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/voice/calls/{id}/end', ['id' => $id], body: $body);
    }

    /** POST /api/v1/voice/calls/{id}/ice · operationId: voiceCall_relaySignal_3 · requires bearer JWT (tenant scoping server-side via RLS) */
    public function voiceCall_relaySignal_3(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/voice/calls/{id}/ice', ['id' => $id], body: $body);
    }

    /** POST /api/v1/voice/calls/{id}/offer · operationId: voiceCall_relaySignal · requires bearer JWT (tenant scoping server-side via RLS) */
    public function voiceCall_relaySignal(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/voice/calls/{id}/offer', ['id' => $id], body: $body);
    }

    /** POST /api/v1/voice/calls/{id}/reject · operationId: voiceCall_rejectCall · requires bearer JWT (tenant scoping server-side via RLS) */
    public function voiceCall_rejectCall(string $id, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/voice/calls/{id}/reject', ['id' => $id], body: $body);
    }

    /** GET /api/v1/wallet · operationId: wallet_getMyWallet · requires bearer JWT (tenant scoping server-side via RLS) */
    public function wallet_getMyWallet(): mixed
    {
        return $this->client->request('GET', '/api/v1/wallet');
    }

    /** GET /api/v1/wallet/{userId} · operationId: wallet_getUserWallet · requires bearer JWT (tenant scoping server-side via RLS) */
    public function wallet_getUserWallet(string $userId): mixed
    {
        return $this->client->request('GET', '/api/v1/wallet/{userId}', ['userId' => $userId]);
    }

    /** POST /api/v1/wallet/{userId}/freeze · operationId: wallet_freezeWallet · requires bearer JWT (tenant scoping server-side via RLS) */
    public function wallet_freezeWallet(string $userId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/wallet/{userId}/freeze', ['userId' => $userId], body: $body);
    }

    /** GET /api/v1/wallet/{userId}/reconcile · operationId: wallet_reconcileUserWallet · requires bearer JWT (tenant scoping server-side via RLS) */
    public function wallet_reconcileUserWallet(string $userId): mixed
    {
        return $this->client->request('GET', '/api/v1/wallet/{userId}/reconcile', ['userId' => $userId]);
    }

    /** POST /api/v1/wallet/{userId}/unfreeze · operationId: wallet_unfreezeWallet · requires bearer JWT (tenant scoping server-side via RLS) */
    public function wallet_unfreezeWallet(string $userId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/wallet/{userId}/unfreeze', ['userId' => $userId], body: $body);
    }

    /** POST /api/v1/wallet/fund · operationId: wallet_fundMyWallet · requires bearer JWT (tenant scoping server-side via RLS) */
    public function wallet_fundMyWallet(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/wallet/fund', body: $body);
    }

    /** POST /api/v1/wallet/redeem-gift-card · operationId: wallet_redeemGiftCard · requires bearer JWT (tenant scoping server-side via RLS) */
    public function wallet_redeemGiftCard(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/wallet/redeem-gift-card', body: $body);
    }

    /** GET /api/v1/wallet/stats · operationId: wallet_getWalletStats · requires bearer JWT (tenant scoping server-side via RLS) */
    public function wallet_getWalletStats(): mixed
    {
        return $this->client->request('GET', '/api/v1/wallet/stats');
    }

    /** GET /api/v1/wallet/transactions · operationId: wallet_getTransactions · requires bearer JWT (tenant scoping server-side via RLS) */
    public function wallet_getTransactions(): mixed
    {
        return $this->client->request('GET', '/api/v1/wallet/transactions');
    }

    /** POST /api/v1/wallet/withdraw · operationId: wallet_withdraw · requires bearer JWT (tenant scoping server-side via RLS) */
    public function wallet_withdraw(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/wallet/withdraw', body: $body);
    }

    /** POST /api/v1/webhooks/delivery/{providerCode} · operationId: deliveryWebhook_receiveWebhook · public endpoint (no bearer token required) */
    public function deliveryWebhook_receiveWebhook(string $providerCode, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/webhooks/delivery/{providerCode}', ['providerCode' => $providerCode], body: $body);
    }

    /** GET /api/v1/whatsapp/admin/analytics · operationId: whatsApp_analytics · requires bearer JWT (tenant scoping server-side via RLS) */
    public function whatsApp_analytics(): mixed
    {
        return $this->client->request('GET', '/api/v1/whatsapp/admin/analytics');
    }

    /** GET /api/v1/whatsapp/admin/config · operationId: whatsApp_getConfig · requires bearer JWT (tenant scoping server-side via RLS) */
    public function whatsApp_getConfig(): mixed
    {
        return $this->client->request('GET', '/api/v1/whatsapp/admin/config');
    }

    /** POST /api/v1/whatsapp/admin/config · operationId: whatsApp_updateConfig · requires bearer JWT (tenant scoping server-side via RLS) */
    public function whatsApp_updateConfig(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/whatsapp/admin/config', body: $body);
    }

    /** GET /api/v1/whatsapp/admin/health · operationId: whatsApp_health · requires bearer JWT (tenant scoping server-side via RLS) */
    public function whatsApp_health(): mixed
    {
        return $this->client->request('GET', '/api/v1/whatsapp/admin/health');
    }

    /** GET /api/v1/whatsapp/admin/usage · operationId: whatsApp_usage · requires bearer JWT (tenant scoping server-side via RLS) */
    public function whatsApp_usage(): mixed
    {
        return $this->client->request('GET', '/api/v1/whatsapp/admin/usage');
    }

    /** POST /api/v1/whatsapp/checkout/resume · operationId: whatsApp_resumeCheckout · requires bearer JWT (tenant scoping server-side via RLS) */
    public function whatsApp_resumeCheckout(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/whatsapp/checkout/resume', body: $body);
    }

    /** GET /api/v1/whatsapp/webhook · operationId: whatsApp_webhookVerify · requires bearer JWT (tenant scoping server-side via RLS) */
    public function whatsApp_webhookVerify(): mixed
    {
        return $this->client->request('GET', '/api/v1/whatsapp/webhook');
    }

    /** POST /api/v1/whatsapp/webhook · operationId: whatsApp_webhookEvent · requires bearer JWT (tenant scoping server-side via RLS) */
    public function whatsApp_webhookEvent(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/whatsapp/webhook', body: $body);
    }

    /** GET /api/v1/wishlist · operationId: wishlist_getMyWishlist · requires bearer JWT (tenant scoping server-side via RLS) */
    public function wishlist_getMyWishlist(): mixed
    {
        return $this->client->request('GET', '/api/v1/wishlist');
    }

    /** POST /api/v1/wishlist · operationId: wishlist_addToWishlist · requires bearer JWT (tenant scoping server-side via RLS) */
    public function wishlist_addToWishlist(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/wishlist', body: $body);
    }

    /** DELETE /api/v1/wishlist/{productId} · operationId: wishlist_removeFromWishlist · requires bearer JWT (tenant scoping server-side via RLS) */
    public function wishlist_removeFromWishlist(string $productId): mixed
    {
        return $this->client->request('DELETE', '/api/v1/wishlist/{productId}', ['productId' => $productId]);
    }

    /** GET /api/v1/wishlist/{productId}/status · operationId: wishlist_isInWishlist · requires bearer JWT (tenant scoping server-side via RLS) */
    public function wishlist_isInWishlist(string $productId): mixed
    {
        return $this->client->request('GET', '/api/v1/wishlist/{productId}/status', ['productId' => $productId]);
    }

    /** POST /api/v1/wishlist/alerts · operationId: wishlist_upsertAlert · requires bearer JWT (tenant scoping server-side via RLS) */
    public function wishlist_upsertAlert(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/wishlist/alerts', body: $body);
    }

    /** GET /api/v1/wishlist/alerts/{productId} · operationId: wishlist_getAlertStatus · requires bearer JWT (tenant scoping server-side via RLS) */
    public function wishlist_getAlertStatus(string $productId): mixed
    {
        return $this->client->request('GET', '/api/v1/wishlist/alerts/{productId}', ['productId' => $productId]);
    }

    /** DELETE /api/v1/wishlist/alerts/{productId} · operationId: wishlist_disableAlert · requires bearer JWT (tenant scoping server-side via RLS) */
    public function wishlist_disableAlert(string $productId): mixed
    {
        return $this->client->request('DELETE', '/api/v1/wishlist/alerts/{productId}', ['productId' => $productId]);
    }

    /** POST /api/v1/wishlist/items/move · operationId: wishlist_moveItem · requires bearer JWT (tenant scoping server-side via RLS) */
    public function wishlist_moveItem(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/wishlist/items/move', body: $body);
    }

    /** POST /api/v1/wishlist/lists · operationId: wishlist_createList · requires bearer JWT (tenant scoping server-side via RLS) */
    public function wishlist_createList(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/wishlist/lists', body: $body);
    }

    /** PATCH /api/v1/wishlist/lists/{listId} · operationId: wishlist_renameList · requires bearer JWT (tenant scoping server-side via RLS) */
    public function wishlist_renameList(string $listId, array $body): mixed
    {
        return $this->client->request('PATCH', '/api/v1/wishlist/lists/{listId}', ['listId' => $listId], body: $body);
    }

    /** DELETE /api/v1/wishlist/lists/{listId} · operationId: wishlist_deleteList · requires bearer JWT (tenant scoping server-side via RLS) */
    public function wishlist_deleteList(string $listId): mixed
    {
        return $this->client->request('DELETE', '/api/v1/wishlist/lists/{listId}', ['listId' => $listId]);
    }

    /** POST /api/v1/wishlist/lists/{listId}/share · operationId: wishlist_shareList · requires bearer JWT (tenant scoping server-side via RLS) */
    public function wishlist_shareList(string $listId, array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/wishlist/lists/{listId}/share', ['listId' => $listId], body: $body);
    }

    /** GET /api/v1/wishlist/lists/mine · operationId: wishlist_myLists · requires bearer JWT (tenant scoping server-side via RLS) */
    public function wishlist_myLists(): mixed
    {
        return $this->client->request('GET', '/api/v1/wishlist/lists/mine');
    }

    /** GET /api/v1/wishlist/price-drops · operationId: wishlist_priceDrops · requires bearer JWT (tenant scoping server-side via RLS) */
    public function wishlist_priceDrops(): mixed
    {
        return $this->client->request('GET', '/api/v1/wishlist/price-drops');
    }

    /** GET /api/v1/wishlist/shared/{token} · operationId: wishlist_getSharedList · requires bearer JWT (tenant scoping server-side via RLS) */
    public function wishlist_getSharedList(string $token): mixed
    {
        return $this->client->request('GET', '/api/v1/wishlist/shared/{token}', ['token' => $token]);
    }

    /** GET /api/v1/workflows · operationId: workflow_list · requires bearer JWT (tenant scoping server-side via RLS) */
    public function workflow_list(): mixed
    {
        return $this->client->request('GET', '/api/v1/workflows');
    }

    /** POST /api/v1/workflows · operationId: workflow_create · requires bearer JWT (tenant scoping server-side via RLS) */
    public function workflow_create(array $body): mixed
    {
        return $this->client->request('POST', '/api/v1/workflows', body: $body);
    }

    /** GET /api/v1/workflows/runs · operationId: workflow_runs · requires bearer JWT (tenant scoping server-side via RLS) */
    public function workflow_runs(): mixed
    {
        return $this->client->request('GET', '/api/v1/workflows/runs');
    }

}