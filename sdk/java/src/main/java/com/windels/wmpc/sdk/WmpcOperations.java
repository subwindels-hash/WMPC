// GENERATED FILE — DO NOT EDIT BY HAND.
// Regenerate with:   npm --prefix backend run sdk:generate
// Verify in CI with: npm --prefix backend run sdk:check
// 
// Derived from backend/docs/windels-platform.openapi.yaml (itself derived
// from the Express router tree). One method per REST operation, named from
// its operationId. Operations whose OpenAPI shapes are untyped
// (x-schema-derived: false) accept/return untyped values.

package com.windels.wmpc.sdk;

import java.util.Map;

public final class WmpcOperations
{
    private final WmpcClient client;

    public WmpcOperations(WmpcClient client)
    {
        this.client = client;
    }

    /** GET /api/v1/ab-tests · operationId: abTest_get_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object abTest_get_()
    {
        return client.request("GET", "/api/v1/ab-tests", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/ab-tests · operationId: abTest_post_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object abTest_post_(String body)
    {
        return client.request("POST", "/api/v1/ab-tests", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/ab-tests/{id} · operationId: abTest_get_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object abTest_get_id(String id)
    {
        return client.request("GET", "/api/v1/ab-tests/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** PATCH /api/v1/ab-tests/{id} · operationId: abTest_patch_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object abTest_patch_id(String id, String body)
    {
        return client.request("PATCH", "/api/v1/ab-tests/{id}", WmpcClient.of("id", id), Map.of(), body);
    }

    /** DELETE /api/v1/ab-tests/{id} · operationId: abTest_delete_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object abTest_delete_id(String id)
    {
        return client.request("DELETE", "/api/v1/ab-tests/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** GET /api/v1/accessibility-compliance · operationId: accessibilityCompliance_get_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object accessibilityCompliance_get_()
    {
        return client.request("GET", "/api/v1/accessibility-compliance", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/accessibility-compliance · operationId: accessibilityCompliance_post_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object accessibilityCompliance_post_(String body)
    {
        return client.request("POST", "/api/v1/accessibility-compliance", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/accessibility-compliance/{id} · operationId: accessibilityCompliance_get_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object accessibilityCompliance_get_id(String id)
    {
        return client.request("GET", "/api/v1/accessibility-compliance/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** PATCH /api/v1/accessibility-compliance/{id} · operationId: accessibilityCompliance_patch_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object accessibilityCompliance_patch_id(String id, String body)
    {
        return client.request("PATCH", "/api/v1/accessibility-compliance/{id}", WmpcClient.of("id", id), Map.of(), body);
    }

    /** DELETE /api/v1/accessibility-compliance/{id} · operationId: accessibilityCompliance_delete_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object accessibilityCompliance_delete_id(String id)
    {
        return client.request("DELETE", "/api/v1/accessibility-compliance/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** GET /api/v1/accessibility/audits · operationId: accessibilityFramework_listAudits · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object accessibilityFramework_listAudits()
    {
        return client.request("GET", "/api/v1/accessibility/audits", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/accessibility/audits · operationId: accessibilityFramework_createAudit · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object accessibilityFramework_createAudit(String body)
    {
        return client.request("POST", "/api/v1/accessibility/audits", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/account-security/me · operationId: accountSecurity_myIdentity · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object accountSecurity_myIdentity()
    {
        return client.request("GET", "/api/v1/account-security/me", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/account-security/payout-destinations · operationId: accountSecurity_myDestinationChanges · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object accountSecurity_myDestinationChanges()
    {
        return client.request("GET", "/api/v1/account-security/payout-destinations", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/account-security/payout-destinations/{changeUid} · operationId: accountSecurity_myDestinationChange · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object accountSecurity_myDestinationChange(String changeUid)
    {
        return client.request("GET", "/api/v1/account-security/payout-destinations/{changeUid}", WmpcClient.of("changeUid", changeUid), Map.of(), null);
    }

    /** POST /api/v1/account-security/payout-destinations/{changeUid}/verify-identity · operationId: accountSecurity_verifyDestinationIdentity · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object accountSecurity_verifyDestinationIdentity(String changeUid, String body)
    {
        return client.request("POST", "/api/v1/account-security/payout-destinations/{changeUid}/verify-identity", WmpcClient.of("changeUid", changeUid), Map.of(), body);
    }

    /** POST /api/v1/account-security/payout-destinations/{changeUid}/verify-ownership · operationId: accountSecurity_verifyDestinationOwnership · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object accountSecurity_verifyDestinationOwnership(String changeUid, String body)
    {
        return client.request("POST", "/api/v1/account-security/payout-destinations/{changeUid}/verify-ownership", WmpcClient.of("changeUid", changeUid), Map.of(), body);
    }

    /** GET /api/v1/account-security/pin · operationId: accountSecurity_myPinStatus · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object accountSecurity_myPinStatus()
    {
        return client.request("GET", "/api/v1/account-security/pin", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/account-security/pin/reveal · operationId: accountSecurity_revealMyPin · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object accountSecurity_revealMyPin(String body)
    {
        return client.request("POST", "/api/v1/account-security/pin/reveal", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/account-security/pin/verify · operationId: accountSecurity_verifyMyPin · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object accountSecurity_verifyMyPin(String body)
    {
        return client.request("POST", "/api/v1/account-security/pin/verify", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/account-security/previous-payout-account · operationId: accountSecurity_myPreviousPayoutAccount · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object accountSecurity_myPreviousPayoutAccount()
    {
        return client.request("GET", "/api/v1/account-security/previous-payout-account", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/account-security/previous-payout-account/verify · operationId: accountSecurity_verifyMyPreviousPayoutAccount · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object accountSecurity_verifyMyPreviousPayoutAccount(String body)
    {
        return client.request("POST", "/api/v1/account-security/previous-payout-account/verify", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/account-security/status · operationId: accountSecurity_mySecurityStatus · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object accountSecurity_mySecurityStatus()
    {
        return client.request("GET", "/api/v1/account-security/status", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/account-security/step-up · operationId: accountSecurity_issueStepUp · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object accountSecurity_issueStepUp(String body)
    {
        return client.request("POST", "/api/v1/account-security/step-up", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/account-security/username · operationId: accountSecurity_changeMyUsername · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object accountSecurity_changeMyUsername(String body)
    {
        return client.request("POST", "/api/v1/account-security/username", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/admin-products · operationId: adminProduct_list · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object adminProduct_list()
    {
        return client.request("GET", "/api/v1/admin-products", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/admin-products/{id} · operationId: adminProduct_detail · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object adminProduct_detail(String id)
    {
        return client.request("GET", "/api/v1/admin-products/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** PUT /api/v1/admin-products/{id} · operationId: adminProduct_saveProduct · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object adminProduct_saveProduct(String id, String body)
    {
        return client.request("PUT", "/api/v1/admin-products/{id}", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/admin-products/{id}/moderate · operationId: adminProduct_moderate · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object adminProduct_moderate(String id, String body)
    {
        return client.request("POST", "/api/v1/admin-products/{id}/moderate", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/admin-products/{id}/replace-demo-vendor · operationId: adminProduct_replaceDemoVendor · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object adminProduct_replaceDemoVendor(String id, String body)
    {
        return client.request("POST", "/api/v1/admin-products/{id}/replace-demo-vendor", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/admin-products/categories/{categoryId}/attributes · operationId: adminProduct_listAttributes · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object adminProduct_listAttributes(String categoryId)
    {
        return client.request("GET", "/api/v1/admin-products/categories/{categoryId}/attributes", WmpcClient.of("categoryId", categoryId), Map.of(), null);
    }

    /** POST /api/v1/admin-products/categories/attributes · operationId: adminProduct_upsertAttribute · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object adminProduct_upsertAttribute(String body)
    {
        return client.request("POST", "/api/v1/admin-products/categories/attributes", Map.of(), Map.of(), body);
    }

    /** DELETE /api/v1/admin-products/categories/attributes/{id} · operationId: adminProduct_deleteAttribute · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object adminProduct_deleteAttribute(String id)
    {
        return client.request("DELETE", "/api/v1/admin-products/categories/attributes/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** GET /api/v1/admin-products/limits · operationId: adminProduct_getLimits · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object adminProduct_getLimits()
    {
        return client.request("GET", "/api/v1/admin-products/limits", Map.of(), Map.of(), null);
    }

    /** PUT /api/v1/admin-products/limits · operationId: adminProduct_updateLimits · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object adminProduct_updateLimits(String body)
    {
        return client.request("PUT", "/api/v1/admin-products/limits", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/admin-products/promotions · operationId: adminProduct_listPromotions · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object adminProduct_listPromotions()
    {
        return client.request("GET", "/api/v1/admin-products/promotions", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/admin-products/promotions/{requestId}/decide · operationId: adminProduct_decidePromotion · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object adminProduct_decidePromotion(String requestId, String body)
    {
        return client.request("POST", "/api/v1/admin-products/promotions/{requestId}/decide", WmpcClient.of("requestId", requestId), Map.of(), body);
    }

    /** GET /api/v1/admin-products/stats · operationId: adminProduct_stats · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object adminProduct_stats()
    {
        return client.request("GET", "/api/v1/admin-products/stats", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/admin-products/vendors/{vendorId}/history · operationId: adminProduct_vendorHistory · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object adminProduct_vendorHistory(String vendorId)
    {
        return client.request("GET", "/api/v1/admin-products/vendors/{vendorId}/history", WmpcClient.of("vendorId", vendorId), Map.of(), null);
    }

    /** GET /api/v1/admin/accounts · operationId: admin_listAdmins · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object admin_listAdmins()
    {
        return client.request("GET", "/api/v1/admin/accounts", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/admin/accounts · operationId: admin_createAdmin · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object admin_createAdmin(String body)
    {
        return client.request("POST", "/api/v1/admin/accounts", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/admin/api-usage · operationId: admin_getApiUsage · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object admin_getApiUsage()
    {
        return client.request("GET", "/api/v1/admin/api-usage", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/admin/auctions · operationId: auctionAdmin_adminListAuctions · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object auctionAdmin_adminListAuctions()
    {
        return client.request("GET", "/api/v1/admin/auctions", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/admin/auctions/{id}/cancel · operationId: auctionAdmin_adminCancelAuction · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object auctionAdmin_adminCancelAuction(String id, String body)
    {
        return client.request("POST", "/api/v1/admin/auctions/{id}/cancel", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/admin/auctions/{id}/dispute · operationId: auctionAdmin_adminFlagDispute · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object auctionAdmin_adminFlagDispute(String id, String body)
    {
        return client.request("POST", "/api/v1/admin/auctions/{id}/dispute", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/admin/auctions/{id}/resolve · operationId: auctionAdmin_adminResolveDispute · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object auctionAdmin_adminResolveDispute(String id, String body)
    {
        return client.request("POST", "/api/v1/admin/auctions/{id}/resolve", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/admin/auctions/config · operationId: auctionAdmin_adminGetConfig · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object auctionAdmin_adminGetConfig()
    {
        return client.request("GET", "/api/v1/admin/auctions/config", Map.of(), Map.of(), null);
    }

    /** PATCH /api/v1/admin/auctions/config · operationId: auctionAdmin_adminUpdateConfig · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object auctionAdmin_adminUpdateConfig(String body)
    {
        return client.request("PATCH", "/api/v1/admin/auctions/config", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/admin/auctions/lifecycle/run · operationId: auctionAdmin_adminRunLifecycle · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object auctionAdmin_adminRunLifecycle(String body)
    {
        return client.request("POST", "/api/v1/admin/auctions/lifecycle/run", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/admin/audit-log · operationId: admin_getAuditLog · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object admin_getAuditLog()
    {
        return client.request("GET", "/api/v1/admin/audit-log", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/admin/audit-log/export.csv · operationId: admin_exportAuditLogCsv · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object admin_exportAuditLogCsv()
    {
        return client.request("GET", "/api/v1/admin/audit-log/export.csv", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/admin/auto-delete · operationId: admin_getAutoDeleteSetting · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object admin_getAutoDeleteSetting()
    {
        return client.request("GET", "/api/v1/admin/auto-delete", Map.of(), Map.of(), null);
    }

    /** PUT /api/v1/admin/auto-delete · operationId: admin_setAutoDeleteSetting · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object admin_setAutoDeleteSetting(String body)
    {
        return client.request("PUT", "/api/v1/admin/auto-delete", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/admin/automotive/config · operationId: automotiveAdmin_get_config · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object automotiveAdmin_get_config()
    {
        return client.request("GET", "/api/v1/admin/automotive/config", Map.of(), Map.of(), null);
    }

    /** PATCH /api/v1/admin/automotive/config · operationId: automotiveAdmin_patch_config · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object automotiveAdmin_patch_config(String body)
    {
        return client.request("PATCH", "/api/v1/admin/automotive/config", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/admin/automotive/documents/{id}/review · operationId: automotiveAdmin_post_documents_id_review · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object automotiveAdmin_post_documents_id_review(String id, String body)
    {
        return client.request("POST", "/api/v1/admin/automotive/documents/{id}/review", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/admin/automotive/orders · operationId: automotiveAdmin_get_orders · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object automotiveAdmin_get_orders()
    {
        return client.request("GET", "/api/v1/admin/automotive/orders", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/admin/automotive/orders/{id}/resolve · operationId: automotiveAdmin_post_orders_id_resolve · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object automotiveAdmin_post_orders_id_resolve(String id, String body)
    {
        return client.request("POST", "/api/v1/admin/automotive/orders/{id}/resolve", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/admin/automotive/overview · operationId: automotiveAdmin_get_overview · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object automotiveAdmin_get_overview()
    {
        return client.request("GET", "/api/v1/admin/automotive/overview", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/admin/automotive/reports/{id}/resolve · operationId: automotiveAdmin_post_reports_id_resolve · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object automotiveAdmin_post_reports_id_resolve(String id, String body)
    {
        return client.request("POST", "/api/v1/admin/automotive/reports/{id}/resolve", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/admin/automotive/reviews/{id}/moderate · operationId: automotiveAdmin_post_reviews_id_moderate · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object automotiveAdmin_post_reviews_id_moderate(String id, String body)
    {
        return client.request("POST", "/api/v1/admin/automotive/reviews/{id}/moderate", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/admin/automotive/sellers/{id}/review · operationId: automotiveAdmin_post_sellers_id_review · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object automotiveAdmin_post_sellers_id_review(String id, String body)
    {
        return client.request("POST", "/api/v1/admin/automotive/sellers/{id}/review", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/admin/automotive/vehicles/{id}/moderate · operationId: automotiveAdmin_post_vehicles_id_moderate · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object automotiveAdmin_post_vehicles_id_moderate(String id, String body)
    {
        return client.request("POST", "/api/v1/admin/automotive/vehicles/{id}/moderate", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/admin/delivery/audit · operationId: adminDelivery_auditTrail · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object adminDelivery_auditTrail()
    {
        return client.request("GET", "/api/v1/admin/delivery/audit", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/admin/delivery/billing · operationId: adminDelivery_listBilling · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object adminDelivery_listBilling()
    {
        return client.request("GET", "/api/v1/admin/delivery/billing", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/admin/delivery/billing/{billingId}/reconcile · operationId: adminDelivery_reconcileBilling · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object adminDelivery_reconcileBilling(String billingId, String body)
    {
        return client.request("POST", "/api/v1/admin/delivery/billing/{billingId}/reconcile", WmpcClient.of("billingId", billingId), Map.of(), body);
    }

    /** POST /api/v1/admin/delivery/billing/invoices · operationId: adminDelivery_recordInvoice · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object adminDelivery_recordInvoice(String body)
    {
        return client.request("POST", "/api/v1/admin/delivery/billing/invoices", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/admin/delivery/dashboard · operationId: adminDelivery_dashboard · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object adminDelivery_dashboard()
    {
        return client.request("GET", "/api/v1/admin/delivery/dashboard", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/admin/delivery/exceptions · operationId: adminDelivery_listShipments_2 · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object adminDelivery_listShipments_2()
    {
        return client.request("GET", "/api/v1/admin/delivery/exceptions", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/admin/delivery/exceptions/{exceptionId}/resolve · operationId: adminDelivery_resolveException · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object adminDelivery_resolveException(String exceptionId, String body)
    {
        return client.request("POST", "/api/v1/admin/delivery/exceptions/{exceptionId}/resolve", WmpcClient.of("exceptionId", exceptionId), Map.of(), body);
    }

    /** GET /api/v1/admin/delivery/pickup-locations · operationId: adminDelivery_listPickupLocations · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object adminDelivery_listPickupLocations()
    {
        return client.request("GET", "/api/v1/admin/delivery/pickup-locations", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/admin/delivery/pickup-locations · operationId: adminDelivery_createPickupLocation · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object adminDelivery_createPickupLocation(String body)
    {
        return client.request("POST", "/api/v1/admin/delivery/pickup-locations", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/admin/delivery/pickup-locations/{locationId}/suspend · operationId: adminDelivery_suspendPickupLocation · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object adminDelivery_suspendPickupLocation(String locationId, String body)
    {
        return client.request("POST", "/api/v1/admin/delivery/pickup-locations/{locationId}/suspend", WmpcClient.of("locationId", locationId), Map.of(), body);
    }

    /** POST /api/v1/admin/delivery/pickup-locations/{locationId}/verify · operationId: adminDelivery_verifyPickupLocation · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object adminDelivery_verifyPickupLocation(String locationId, String body)
    {
        return client.request("POST", "/api/v1/admin/delivery/pickup-locations/{locationId}/verify", WmpcClient.of("locationId", locationId), Map.of(), body);
    }

    /** GET /api/v1/admin/delivery/policy · operationId: adminDelivery_getPolicy · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object adminDelivery_getPolicy()
    {
        return client.request("GET", "/api/v1/admin/delivery/policy", Map.of(), Map.of(), null);
    }

    /** PATCH /api/v1/admin/delivery/policy · operationId: adminDelivery_updatePolicy · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object adminDelivery_updatePolicy(String body)
    {
        return client.request("PATCH", "/api/v1/admin/delivery/policy", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/admin/delivery/pricing-rules · operationId: adminDelivery_listRules · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object adminDelivery_listRules()
    {
        return client.request("GET", "/api/v1/admin/delivery/pricing-rules", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/admin/delivery/pricing-rules · operationId: adminDelivery_upsertRule · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object adminDelivery_upsertRule(String body)
    {
        return client.request("POST", "/api/v1/admin/delivery/pricing-rules", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/admin/delivery/providers · operationId: adminDelivery_listProviders · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object adminDelivery_listProviders()
    {
        return client.request("GET", "/api/v1/admin/delivery/providers", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/admin/delivery/providers · operationId: adminDelivery_createProvider · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object adminDelivery_createProvider(String body)
    {
        return client.request("POST", "/api/v1/admin/delivery/providers", Map.of(), Map.of(), body);
    }

    /** PATCH /api/v1/admin/delivery/providers/{providerId} · operationId: adminDelivery_updateProvider · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object adminDelivery_updateProvider(String providerId, String body)
    {
        return client.request("PATCH", "/api/v1/admin/delivery/providers/{providerId}", WmpcClient.of("providerId", providerId), Map.of(), body);
    }

    /** GET /api/v1/admin/delivery/providers/{providerId}/readiness · operationId: adminDelivery_providerReadiness · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object adminDelivery_providerReadiness(String providerId)
    {
        return client.request("GET", "/api/v1/admin/delivery/providers/{providerId}/readiness", WmpcClient.of("providerId", providerId), Map.of(), null);
    }

    /** GET /api/v1/admin/delivery/returns · operationId: adminDelivery_listReturns · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object adminDelivery_listReturns()
    {
        return client.request("GET", "/api/v1/admin/delivery/returns", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/admin/delivery/shipments · operationId: adminDelivery_listShipments · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object adminDelivery_listShipments()
    {
        return client.request("GET", "/api/v1/admin/delivery/shipments", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/admin/delivery/shipments/{shipmentId}/cancel · operationId: adminDelivery_cancelShipment · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object adminDelivery_cancelShipment(String shipmentId, String body)
    {
        return client.request("POST", "/api/v1/admin/delivery/shipments/{shipmentId}/cancel", WmpcClient.of("shipmentId", shipmentId), Map.of(), body);
    }

    /** POST /api/v1/admin/delivery/shipments/{shipmentId}/ready-for-pickup · operationId: adminDelivery_markReadyForPickup · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object adminDelivery_markReadyForPickup(String shipmentId, String body)
    {
        return client.request("POST", "/api/v1/admin/delivery/shipments/{shipmentId}/ready-for-pickup", WmpcClient.of("shipmentId", shipmentId), Map.of(), body);
    }

    /** POST /api/v1/admin/delivery/shipments/{shipmentId}/sync · operationId: adminDelivery_syncShipment · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object adminDelivery_syncShipment(String shipmentId, String body)
    {
        return client.request("POST", "/api/v1/admin/delivery/shipments/{shipmentId}/sync", WmpcClient.of("shipmentId", shipmentId), Map.of(), body);
    }

    /** POST /api/v1/admin/delivery/sweeps/deadlines · operationId: adminDelivery_sweepDeadlines · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object adminDelivery_sweepDeadlines(String body)
    {
        return client.request("POST", "/api/v1/admin/delivery/sweeps/deadlines", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/admin/delivery/sweeps/uncollected · operationId: adminDelivery_sweepUncollected · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object adminDelivery_sweepUncollected(String body)
    {
        return client.request("POST", "/api/v1/admin/delivery/sweeps/uncollected", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/admin/delivery/webhooks/health · operationId: adminDelivery_webhookHealth · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object adminDelivery_webhookHealth()
    {
        return client.request("GET", "/api/v1/admin/delivery/webhooks/health", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/admin/delivery/zones · operationId: adminDelivery_listZones · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object adminDelivery_listZones()
    {
        return client.request("GET", "/api/v1/admin/delivery/zones", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/admin/delivery/zones · operationId: adminDelivery_upsertZone · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object adminDelivery_upsertZone(String body)
    {
        return client.request("POST", "/api/v1/admin/delivery/zones", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/admin/email-templates · operationId: admin_getEmailTemplates · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object admin_getEmailTemplates()
    {
        return client.request("GET", "/api/v1/admin/email-templates", Map.of(), Map.of(), null);
    }

    /** PUT /api/v1/admin/email-templates/{name} · operationId: admin_upsertEmailTemplate · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object admin_upsertEmailTemplate(String name, String body)
    {
        return client.request("PUT", "/api/v1/admin/email-templates/{name}", WmpcClient.of("name", name), Map.of(), body);
    }

    /** GET /api/v1/admin/features · operationId: platformFeatureControl_listFeatures · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object platformFeatureControl_listFeatures()
    {
        return client.request("GET", "/api/v1/admin/features", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/admin/features/{key} · operationId: platformFeatureControl_getFeature · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object platformFeatureControl_getFeature(String key)
    {
        return client.request("GET", "/api/v1/admin/features/{key}", WmpcClient.of("key", key), Map.of(), null);
    }

    /** GET /api/v1/admin/features/{key}/audit · operationId: platformFeatureControl_featureAudit · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object platformFeatureControl_featureAudit(String key)
    {
        return client.request("GET", "/api/v1/admin/features/{key}/audit", WmpcClient.of("key", key), Map.of(), null);
    }

    /** POST /api/v1/admin/features/{key}/beta · operationId: platformFeatureControl_betaFeature · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object platformFeatureControl_betaFeature(String key, String body)
    {
        return client.request("POST", "/api/v1/admin/features/{key}/beta", WmpcClient.of("key", key), Map.of(), body);
    }

    /** POST /api/v1/admin/features/{key}/disable · operationId: platformFeatureControl_disableFeature · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object platformFeatureControl_disableFeature(String key, String body)
    {
        return client.request("POST", "/api/v1/admin/features/{key}/disable", WmpcClient.of("key", key), Map.of(), body);
    }

    /** POST /api/v1/admin/features/{key}/enable · operationId: platformFeatureControl_enableFeature · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object platformFeatureControl_enableFeature(String key, String body)
    {
        return client.request("POST", "/api/v1/admin/features/{key}/enable", WmpcClient.of("key", key), Map.of(), body);
    }

    /** POST /api/v1/admin/features/{key}/maintenance · operationId: platformFeatureControl_maintenanceFeature · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object platformFeatureControl_maintenanceFeature(String key, String body)
    {
        return client.request("POST", "/api/v1/admin/features/{key}/maintenance", WmpcClient.of("key", key), Map.of(), body);
    }

    /** POST /api/v1/admin/features/{key}/restore · operationId: platformFeatureControl_restoreFeature · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object platformFeatureControl_restoreFeature(String key, String body)
    {
        return client.request("POST", "/api/v1/admin/features/{key}/restore", WmpcClient.of("key", key), Map.of(), body);
    }

    /** POST /api/v1/admin/features/{key}/schedule · operationId: platformFeatureControl_scheduleFeature · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object platformFeatureControl_scheduleFeature(String key, String body)
    {
        return client.request("POST", "/api/v1/admin/features/{key}/schedule", WmpcClient.of("key", key), Map.of(), body);
    }

    /** POST /api/v1/admin/features/{key}/suspend · operationId: platformFeatureControl_suspendFeature · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object platformFeatureControl_suspendFeature(String key, String body)
    {
        return client.request("POST", "/api/v1/admin/features/{key}/suspend", WmpcClient.of("key", key), Map.of(), body);
    }

    /** GET /api/v1/admin/features/audit · operationId: platformFeatureControl_globalAudit · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object platformFeatureControl_globalAudit()
    {
        return client.request("GET", "/api/v1/admin/features/audit", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/admin/features/ops/registry/sync · operationId: platformFeatureControl_syncRegistry · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object platformFeatureControl_syncRegistry(String body)
    {
        return client.request("POST", "/api/v1/admin/features/ops/registry/sync", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/admin/features/ops/scheduler/run · operationId: platformFeatureControl_runScheduler · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object platformFeatureControl_runScheduler(String body)
    {
        return client.request("POST", "/api/v1/admin/features/ops/scheduler/run", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/admin/financial-overview · operationId: admin_getFinancialOverview · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object admin_getFinancialOverview()
    {
        return client.request("GET", "/api/v1/admin/financial-overview", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/admin/flights/adapters · operationId: adminFlight_supplierAdapterCatalogue · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object adminFlight_supplierAdapterCatalogue()
    {
        return client.request("GET", "/api/v1/admin/flights/adapters", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/admin/flights/bookings · operationId: adminFlight_listBookings · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object adminFlight_listBookings()
    {
        return client.request("GET", "/api/v1/admin/flights/bookings", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/admin/flights/bookings/{bookingRef} · operationId: adminFlight_getBooking · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object adminFlight_getBooking(String bookingRef)
    {
        return client.request("GET", "/api/v1/admin/flights/bookings/{bookingRef}", WmpcClient.of("bookingRef", bookingRef), Map.of(), null);
    }

    /** POST /api/v1/admin/flights/bookings/{bookingRef}/retry · operationId: adminFlight_retryFulfilment · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object adminFlight_retryFulfilment(String bookingRef, String body)
    {
        return client.request("POST", "/api/v1/admin/flights/bookings/{bookingRef}/retry", WmpcClient.of("bookingRef", bookingRef), Map.of(), body);
    }

    /** POST /api/v1/admin/flights/bookings/{bookingRef}/tickets · operationId: adminFlight_recordTickets · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object adminFlight_recordTickets(String bookingRef, String body)
    {
        return client.request("POST", "/api/v1/admin/flights/bookings/{bookingRef}/tickets", WmpcClient.of("bookingRef", bookingRef), Map.of(), body);
    }

    /** GET /api/v1/admin/flights/dashboard · operationId: adminFlight_dashboard · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object adminFlight_dashboard()
    {
        return client.request("GET", "/api/v1/admin/flights/dashboard", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/admin/flights/markup-rules · operationId: adminFlight_listMarkupRules · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object adminFlight_listMarkupRules()
    {
        return client.request("GET", "/api/v1/admin/flights/markup-rules", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/admin/flights/markup-rules · operationId: adminFlight_createMarkupRule · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object adminFlight_createMarkupRule(String body)
    {
        return client.request("POST", "/api/v1/admin/flights/markup-rules", Map.of(), Map.of(), body);
    }

    /** PATCH /api/v1/admin/flights/markup-rules/{ruleId} · operationId: adminFlight_updateMarkupRule · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object adminFlight_updateMarkupRule(String ruleId, String body)
    {
        return client.request("PATCH", "/api/v1/admin/flights/markup-rules/{ruleId}", WmpcClient.of("ruleId", ruleId), Map.of(), body);
    }

    /** DELETE /api/v1/admin/flights/markup-rules/{ruleId} · operationId: adminFlight_deleteMarkupRule · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object adminFlight_deleteMarkupRule(String ruleId)
    {
        return client.request("DELETE", "/api/v1/admin/flights/markup-rules/{ruleId}", WmpcClient.of("ruleId", ruleId), Map.of(), null);
    }

    /** POST /api/v1/admin/flights/payments/reconcile · operationId: adminFlight_reconcilePendingPayments · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object adminFlight_reconcilePendingPayments(String body)
    {
        return client.request("POST", "/api/v1/admin/flights/payments/reconcile", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/admin/flights/reports/failures · operationId: adminFlight_failureReport · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object adminFlight_failureReport()
    {
        return client.request("GET", "/api/v1/admin/flights/reports/failures", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/admin/flights/reports/revenue · operationId: adminFlight_revenueReport · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object adminFlight_revenueReport()
    {
        return client.request("GET", "/api/v1/admin/flights/reports/revenue", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/admin/flights/requests · operationId: adminFlight_listRefundRequests · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object adminFlight_listRefundRequests()
    {
        return client.request("GET", "/api/v1/admin/flights/requests", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/admin/flights/requests/{requestId}/complete-refund · operationId: adminFlight_completeRefund · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object adminFlight_completeRefund(String requestId, String body)
    {
        return client.request("POST", "/api/v1/admin/flights/requests/{requestId}/complete-refund", WmpcClient.of("requestId", requestId), Map.of(), body);
    }

    /** POST /api/v1/admin/flights/requests/{requestId}/decision · operationId: adminFlight_decideRefund · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object adminFlight_decideRefund(String requestId, String body)
    {
        return client.request("POST", "/api/v1/admin/flights/requests/{requestId}/decision", WmpcClient.of("requestId", requestId), Map.of(), body);
    }

    /** GET /api/v1/admin/flights/suppliers · operationId: adminFlight_listSuppliers · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object adminFlight_listSuppliers()
    {
        return client.request("GET", "/api/v1/admin/flights/suppliers", Map.of(), Map.of(), null);
    }

    /** PATCH /api/v1/admin/flights/suppliers/{code} · operationId: adminFlight_updateSupplier · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object adminFlight_updateSupplier(String code, String body)
    {
        return client.request("PATCH", "/api/v1/admin/flights/suppliers/{code}", WmpcClient.of("code", code), Map.of(), body);
    }

    /** PUT /api/v1/admin/flights/suppliers/{code}/credentials · operationId: adminFlight_saveCredentials · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object adminFlight_saveCredentials(String code, String body)
    {
        return client.request("PUT", "/api/v1/admin/flights/suppliers/{code}/credentials", WmpcClient.of("code", code), Map.of(), body);
    }

    /** POST /api/v1/admin/flights/suppliers/{code}/test · operationId: adminFlight_testConnection · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object adminFlight_testConnection(String code, String body)
    {
        return client.request("POST", "/api/v1/admin/flights/suppliers/{code}/test", WmpcClient.of("code", code), Map.of(), body);
    }

    /** POST /api/v1/admin/flights/suppliers/{code}/verify · operationId: adminFlight_probeCoverage · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object adminFlight_probeCoverage(String code, String body)
    {
        return client.request("POST", "/api/v1/admin/flights/suppliers/{code}/verify", WmpcClient.of("code", code), Map.of(), body);
    }

    /** GET /api/v1/admin/flights/transactions · operationId: adminFlight_listSupplierTransactions · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object adminFlight_listSupplierTransactions()
    {
        return client.request("GET", "/api/v1/admin/flights/transactions", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/admin/flights/transactions/{transactionId}/reconcile · operationId: adminFlight_reconcileTransaction · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object adminFlight_reconcileTransaction(String transactionId, String body)
    {
        return client.request("POST", "/api/v1/admin/flights/transactions/{transactionId}/reconcile", WmpcClient.of("transactionId", transactionId), Map.of(), body);
    }

    /** GET /api/v1/admin/global-logistics/{country}/agents · operationId: globalLogistics_get_country_agents · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object globalLogistics_get_country_agents(String country)
    {
        return client.request("GET", "/api/v1/admin/global-logistics/{country}/agents", WmpcClient.of("country", country), Map.of(), null);
    }

    /** POST /api/v1/admin/global-logistics/{country}/agents · operationId: globalLogistics_post_country_agents · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object globalLogistics_post_country_agents(String country, String body)
    {
        return client.request("POST", "/api/v1/admin/global-logistics/{country}/agents", WmpcClient.of("country", country), Map.of(), body);
    }

    /** GET /api/v1/admin/global-logistics/{country}/grants · operationId: globalLogistics_get_country_grants · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object globalLogistics_get_country_grants(String country)
    {
        return client.request("GET", "/api/v1/admin/global-logistics/{country}/grants", WmpcClient.of("country", country), Map.of(), null);
    }

    /** PUT /api/v1/admin/global-logistics/{country}/grants · operationId: globalLogistics_put_country_grants · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object globalLogistics_put_country_grants(String country, String body)
    {
        return client.request("PUT", "/api/v1/admin/global-logistics/{country}/grants", WmpcClient.of("country", country), Map.of(), body);
    }

    /** GET /api/v1/admin/global-logistics/{country}/rates · operationId: globalLogistics_get_country_rates · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object globalLogistics_get_country_rates(String country)
    {
        return client.request("GET", "/api/v1/admin/global-logistics/{country}/rates", WmpcClient.of("country", country), Map.of(), null);
    }

    /** POST /api/v1/admin/global-logistics/{country}/rates · operationId: globalLogistics_post_country_rates · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object globalLogistics_post_country_rates(String country, String body)
    {
        return client.request("POST", "/api/v1/admin/global-logistics/{country}/rates", WmpcClient.of("country", country), Map.of(), body);
    }

    /** POST /api/v1/admin/global-logistics/{country}/rates/{id}/deactivate · operationId: globalLogistics_post_country_rates_id_deactivate · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object globalLogistics_post_country_rates_id_deactivate(String country, String id, String body)
    {
        return client.request("POST", "/api/v1/admin/global-logistics/{country}/rates/{id}/deactivate", WmpcClient.of("country", country, "id", id), Map.of(), body);
    }

    /** GET /api/v1/admin/google-ads · operationId: admin_getGoogleAdsSettings · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object admin_getGoogleAdsSettings()
    {
        return client.request("GET", "/api/v1/admin/google-ads", Map.of(), Map.of(), null);
    }

    /** PUT /api/v1/admin/google-ads · operationId: admin_updateGoogleAdsSettings · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object admin_updateGoogleAdsSettings(String body)
    {
        return client.request("PUT", "/api/v1/admin/google-ads", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/admin/google-ads/events · operationId: admin_googleAdsEventBreakdown · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object admin_googleAdsEventBreakdown()
    {
        return client.request("GET", "/api/v1/admin/google-ads/events", Map.of(), Map.of(), null);
    }

    /** DELETE /api/v1/admin/google-ads/oauth · operationId: admin_disconnectGoogleAds · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object admin_disconnectGoogleAds()
    {
        return client.request("DELETE", "/api/v1/admin/google-ads/oauth", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/admin/google-ads/oauth/callback · operationId: admin_googleAdsOAuthCallback · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object admin_googleAdsOAuthCallback()
    {
        return client.request("GET", "/api/v1/admin/google-ads/oauth/callback", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/admin/google-ads/oauth/start · operationId: admin_startGoogleAdsOAuth · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object admin_startGoogleAdsOAuth(String body)
    {
        return client.request("POST", "/api/v1/admin/google-ads/oauth/start", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/admin/google-ads/report · operationId: admin_googleAdsReport · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object admin_googleAdsReport()
    {
        return client.request("GET", "/api/v1/admin/google-ads/report", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/admin/google-ads/verify · operationId: admin_verifyGoogleAds · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object admin_verifyGoogleAds(String body)
    {
        return client.request("POST", "/api/v1/admin/google-ads/verify", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/admin/google-analytics · operationId: admin_getGoogleAnalyticsSettings · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object admin_getGoogleAnalyticsSettings()
    {
        return client.request("GET", "/api/v1/admin/google-analytics", Map.of(), Map.of(), null);
    }

    /** PUT /api/v1/admin/google-analytics · operationId: admin_updateGoogleAnalyticsSettings · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object admin_updateGoogleAnalyticsSettings(String body)
    {
        return client.request("PUT", "/api/v1/admin/google-analytics", Map.of(), Map.of(), body);
    }

    /** PUT /api/v1/admin/google-analytics/credentials · operationId: admin_saveGoogleAnalyticsCredentials · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object admin_saveGoogleAnalyticsCredentials(String body)
    {
        return client.request("PUT", "/api/v1/admin/google-analytics/credentials", Map.of(), Map.of(), body);
    }

    /** DELETE /api/v1/admin/google-analytics/credentials · operationId: admin_removeGoogleAnalyticsCredentials · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object admin_removeGoogleAnalyticsCredentials()
    {
        return client.request("DELETE", "/api/v1/admin/google-analytics/credentials", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/admin/google-analytics/report · operationId: admin_getGoogleAnalyticsReport · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object admin_getGoogleAnalyticsReport()
    {
        return client.request("GET", "/api/v1/admin/google-analytics/report", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/admin/google-analytics/test · operationId: admin_testGoogleAnalyticsConnection · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object admin_testGoogleAnalyticsConnection(String body)
    {
        return client.request("POST", "/api/v1/admin/google-analytics/test", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/admin/homepage-builder · operationId: homepageBuilder_get_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object homepageBuilder_get_()
    {
        return client.request("GET", "/api/v1/admin/homepage-builder", Map.of(), Map.of(), null);
    }

    /** PUT /api/v1/admin/homepage-builder/admin-access · operationId: homepageBuilder_put_admin_access · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object homepageBuilder_put_admin_access(String body)
    {
        return client.request("PUT", "/api/v1/admin/homepage-builder/admin-access", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/admin/homepage-builder/audit · operationId: homepageBuilder_get_audit · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object homepageBuilder_get_audit()
    {
        return client.request("GET", "/api/v1/admin/homepage-builder/audit", Map.of(), Map.of(), null);
    }

    /** PUT /api/v1/admin/homepage-builder/draft · operationId: homepageBuilder_put_draft · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object homepageBuilder_put_draft(String body)
    {
        return client.request("PUT", "/api/v1/admin/homepage-builder/draft", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/admin/homepage-builder/media · operationId: homepageBuilder_post_media · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object homepageBuilder_post_media(String body)
    {
        return client.request("POST", "/api/v1/admin/homepage-builder/media", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/admin/homepage-builder/options · operationId: homepageBuilder_get_options · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object homepageBuilder_get_options()
    {
        return client.request("GET", "/api/v1/admin/homepage-builder/options", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/admin/homepage-builder/preview · operationId: homepageBuilder_post_preview · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object homepageBuilder_post_preview(String body)
    {
        return client.request("POST", "/api/v1/admin/homepage-builder/preview", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/admin/homepage-builder/publish · operationId: homepageBuilder_post_publish · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object homepageBuilder_post_publish(String body)
    {
        return client.request("POST", "/api/v1/admin/homepage-builder/publish", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/admin/homepage-builder/schedule · operationId: homepageBuilder_post_schedule · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object homepageBuilder_post_schedule(String body)
    {
        return client.request("POST", "/api/v1/admin/homepage-builder/schedule", Map.of(), Map.of(), body);
    }

    /** DELETE /api/v1/admin/homepage-builder/schedule · operationId: homepageBuilder_delete_schedule · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object homepageBuilder_delete_schedule()
    {
        return client.request("DELETE", "/api/v1/admin/homepage-builder/schedule", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/admin/homepage-builder/templates · operationId: homepageBuilder_get_templates · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object homepageBuilder_get_templates()
    {
        return client.request("GET", "/api/v1/admin/homepage-builder/templates", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/admin/homepage-builder/templates · operationId: homepageBuilder_post_templates · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object homepageBuilder_post_templates(String body)
    {
        return client.request("POST", "/api/v1/admin/homepage-builder/templates", Map.of(), Map.of(), body);
    }

    /** DELETE /api/v1/admin/homepage-builder/templates/{id} · operationId: homepageBuilder_delete_templates_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object homepageBuilder_delete_templates_id(String id)
    {
        return client.request("DELETE", "/api/v1/admin/homepage-builder/templates/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** POST /api/v1/admin/homepage-builder/unpublish · operationId: homepageBuilder_post_unpublish · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object homepageBuilder_post_unpublish(String body)
    {
        return client.request("POST", "/api/v1/admin/homepage-builder/unpublish", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/admin/homepage-builder/versions · operationId: homepageBuilder_get_versions · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object homepageBuilder_get_versions()
    {
        return client.request("GET", "/api/v1/admin/homepage-builder/versions", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/admin/homepage-builder/versions/{id}/restore · operationId: homepageBuilder_post_versions_id_restore · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object homepageBuilder_post_versions_id_restore(String id, String body)
    {
        return client.request("POST", "/api/v1/admin/homepage-builder/versions/{id}/restore", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/admin/knowledge/history · operationId: adminKnowledge_get_history · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object adminKnowledge_get_history()
    {
        return client.request("GET", "/api/v1/admin/knowledge/history", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/admin/knowledge/ledger · operationId: adminKnowledge_get_ledger · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object adminKnowledge_get_ledger()
    {
        return client.request("GET", "/api/v1/admin/knowledge/ledger", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/admin/knowledge/ledger/{entityType}/{entityId}/history · operationId: adminKnowledge_get_ledger_entityType_entityId_history · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object adminKnowledge_get_ledger_entityType_entityId_history(String entityType, String entityId)
    {
        return client.request("GET", "/api/v1/admin/knowledge/ledger/{entityType}/{entityId}/history", WmpcClient.of("entityType", entityType, "entityId", entityId), Map.of(), null);
    }

    /** GET /api/v1/admin/knowledge/query-insights · operationId: adminKnowledge_get_query_insights · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object adminKnowledge_get_query_insights()
    {
        return client.request("GET", "/api/v1/admin/knowledge/query-insights", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/admin/knowledge/query-insights/synonym · operationId: adminKnowledge_post_query_insights_synonym · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object adminKnowledge_post_query_insights_synonym(String body)
    {
        return client.request("POST", "/api/v1/admin/knowledge/query-insights/synonym", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/admin/knowledge/rebuild · operationId: adminKnowledge_post_rebuild · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object adminKnowledge_post_rebuild(String body)
    {
        return client.request("POST", "/api/v1/admin/knowledge/rebuild", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/admin/knowledge/records · operationId: adminKnowledge_get_records · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object adminKnowledge_get_records()
    {
        return client.request("GET", "/api/v1/admin/knowledge/records", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/admin/knowledge/records/{entityType}/{entityId} · operationId: adminKnowledge_get_records_entityType_entityId · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object adminKnowledge_get_records_entityType_entityId(String entityType, String entityId)
    {
        return client.request("GET", "/api/v1/admin/knowledge/records/{entityType}/{entityId}", WmpcClient.of("entityType", entityType, "entityId", entityId), Map.of(), null);
    }

    /** POST /api/v1/admin/knowledge/retry-failed · operationId: adminKnowledge_post_retry_failed · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object adminKnowledge_post_retry_failed(String body)
    {
        return client.request("POST", "/api/v1/admin/knowledge/retry-failed", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/admin/knowledge/semantic-search · operationId: adminKnowledge_get_semantic_search · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object adminKnowledge_get_semantic_search()
    {
        return client.request("GET", "/api/v1/admin/knowledge/semantic-search", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/admin/knowledge/status · operationId: adminKnowledge_get_status · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object adminKnowledge_get_status()
    {
        return client.request("GET", "/api/v1/admin/knowledge/status", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/admin/knowledge/sync/entity · operationId: adminKnowledge_post_sync_entity · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object adminKnowledge_post_sync_entity(String body)
    {
        return client.request("POST", "/api/v1/admin/knowledge/sync/entity", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/admin/knowledge/sync/type · operationId: adminKnowledge_post_sync_type · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object adminKnowledge_post_sync_type(String body)
    {
        return client.request("POST", "/api/v1/admin/knowledge/sync/type", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/admin/launch-readiness · operationId: admin_getLaunchReadiness · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object admin_getLaunchReadiness()
    {
        return client.request("GET", "/api/v1/admin/launch-readiness", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/admin/meta-pixel · operationId: admin_getMetaPixelSettings · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object admin_getMetaPixelSettings()
    {
        return client.request("GET", "/api/v1/admin/meta-pixel", Map.of(), Map.of(), null);
    }

    /** PUT /api/v1/admin/meta-pixel · operationId: admin_updateMetaPixelSettings · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object admin_updateMetaPixelSettings(String body)
    {
        return client.request("PUT", "/api/v1/admin/meta-pixel", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/admin/mobility/catalog · operationId: mobilityAdmin_get_catalog · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object mobilityAdmin_get_catalog()
    {
        return client.request("GET", "/api/v1/admin/mobility/catalog", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/admin/mobility/catalog · operationId: mobilityAdmin_post_catalog · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object mobilityAdmin_post_catalog(String body)
    {
        return client.request("POST", "/api/v1/admin/mobility/catalog", Map.of(), Map.of(), body);
    }

    /** PATCH /api/v1/admin/mobility/catalog/{id} · operationId: mobilityAdmin_patch_catalog_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object mobilityAdmin_patch_catalog_id(String id, String body)
    {
        return client.request("PATCH", "/api/v1/admin/mobility/catalog/{id}", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/admin/mobility/commissions · operationId: mobilityAdmin_get_commissions · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object mobilityAdmin_get_commissions()
    {
        return client.request("GET", "/api/v1/admin/mobility/commissions", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/admin/mobility/commissions · operationId: mobilityAdmin_post_commissions · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object mobilityAdmin_post_commissions(String body)
    {
        return client.request("POST", "/api/v1/admin/mobility/commissions", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/admin/mobility/listings · operationId: mobilityAdmin_get_listings · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object mobilityAdmin_get_listings()
    {
        return client.request("GET", "/api/v1/admin/mobility/listings", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/admin/mobility/listings/{id}/feature · operationId: mobilityAdmin_post_listings_id_feature · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object mobilityAdmin_post_listings_id_feature(String id, String body)
    {
        return client.request("POST", "/api/v1/admin/mobility/listings/{id}/feature", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/admin/mobility/listings/{id}/review · operationId: mobilityAdmin_post_listings_id_review · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object mobilityAdmin_post_listings_id_review(String id, String body)
    {
        return client.request("POST", "/api/v1/admin/mobility/listings/{id}/review", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/admin/moderation · operationId: admin_moderationQueueHandler · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object admin_moderationQueueHandler()
    {
        return client.request("GET", "/api/v1/admin/moderation", Map.of(), Map.of(), null);
    }

    /** PUT /api/v1/admin/moderation/messages/{messageId} · operationId: admin_adminModerateMessage · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object admin_adminModerateMessage(String messageId, String body)
    {
        return client.request("PUT", "/api/v1/admin/moderation/messages/{messageId}", WmpcClient.of("messageId", messageId), Map.of(), body);
    }

    /** PUT /api/v1/admin/moderation/reviews/{reviewId} · operationId: admin_adminModerateReview · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object admin_adminModerateReview(String reviewId, String body)
    {
        return client.request("PUT", "/api/v1/admin/moderation/reviews/{reviewId}", WmpcClient.of("reviewId", reviewId), Map.of(), body);
    }

    /** GET /api/v1/admin/operations-overview · operationId: admin_getOperationsOverview · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object admin_getOperationsOverview()
    {
        return client.request("GET", "/api/v1/admin/operations-overview", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/admin/permissions · operationId: admin_getPermissionMatrix · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object admin_getPermissionMatrix()
    {
        return client.request("GET", "/api/v1/admin/permissions", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/admin/queue-status · operationId: admin_getQueueStatus · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object admin_getQueueStatus()
    {
        return client.request("GET", "/api/v1/admin/queue-status", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/admin/queues/{queue}/dead-letter · operationId: admin_getDeadLetterJobs · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object admin_getDeadLetterJobs(String queue)
    {
        return client.request("GET", "/api/v1/admin/queues/{queue}/dead-letter", WmpcClient.of("queue", queue), Map.of(), null);
    }

    /** POST /api/v1/admin/queues/{queue}/dead-letter/{jobId}/replay · operationId: admin_replayDeadLetterJob · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object admin_replayDeadLetterJob(String queue, String jobId, String body)
    {
        return client.request("POST", "/api/v1/admin/queues/{queue}/dead-letter/{jobId}/replay", WmpcClient.of("queue", queue, "jobId", jobId), Map.of(), body);
    }

    /** GET /api/v1/admin/reports/financial-summary.csv · operationId: admin_exportFinancialSummaryCsv · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object admin_exportFinancialSummaryCsv()
    {
        return client.request("GET", "/api/v1/admin/reports/financial-summary.csv", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/admin/reports/payouts · operationId: admin_getPayoutSummary · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object admin_getPayoutSummary()
    {
        return client.request("GET", "/api/v1/admin/reports/payouts", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/admin/reports/retention · operationId: admin_getRetentionCohorts · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object admin_getRetentionCohorts()
    {
        return client.request("GET", "/api/v1/admin/reports/retention", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/admin/reports/revenue · operationId: admin_getRevenueSeries · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object admin_getRevenueSeries()
    {
        return client.request("GET", "/api/v1/admin/reports/revenue", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/admin/reports/tax · operationId: admin_getTaxSummary · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object admin_getTaxSummary()
    {
        return client.request("GET", "/api/v1/admin/reports/tax", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/admin/retail/audit-movements · operationId: adminRetail_platformAuditMovements · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object adminRetail_platformAuditMovements()
    {
        return client.request("GET", "/api/v1/admin/retail/audit-movements", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/admin/retail/demo-batches · operationId: adminRetail_listDemos · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object adminRetail_listDemos()
    {
        return client.request("GET", "/api/v1/admin/retail/demo-batches", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/admin/retail/demo/purge · operationId: adminRetail_purgeDemo · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object adminRetail_purgeDemo(String body)
    {
        return client.request("POST", "/api/v1/admin/retail/demo/purge", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/admin/retail/overview · operationId: adminRetail_platformOverview · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object adminRetail_platformOverview()
    {
        return client.request("GET", "/api/v1/admin/retail/overview", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/admin/retail/reconcile · operationId: adminRetail_runReconciliation · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object adminRetail_runReconciliation(String body)
    {
        return client.request("POST", "/api/v1/admin/retail/reconcile", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/admin/retail/refunds · operationId: adminRetail_platformRefunds · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object adminRetail_platformRefunds()
    {
        return client.request("GET", "/api/v1/admin/retail/refunds", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/admin/retail/terminals · operationId: adminRetail_platformTerminals · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object adminRetail_platformTerminals()
    {
        return client.request("GET", "/api/v1/admin/retail/terminals", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/admin/retail/terminals/{id}/status · operationId: adminRetail_suspendTerminal · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object adminRetail_suspendTerminal(String id, String body)
    {
        return client.request("POST", "/api/v1/admin/retail/terminals/{id}/status", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/admin/retail/transactions · operationId: adminRetail_platformTransactions · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object adminRetail_platformTransactions()
    {
        return client.request("GET", "/api/v1/admin/retail/transactions", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/admin/settings · operationId: admin_getSettings · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object admin_getSettings()
    {
        return client.request("GET", "/api/v1/admin/settings", Map.of(), Map.of(), null);
    }

    /** PUT /api/v1/admin/settings/{key} · operationId: admin_upsertSetting · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object admin_upsertSetting(String key, String body)
    {
        return client.request("PUT", "/api/v1/admin/settings/{key}", WmpcClient.of("key", key), Map.of(), body);
    }

    /** GET /api/v1/admin/stats · operationId: admin_getPlatformStats · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object admin_getPlatformStats()
    {
        return client.request("GET", "/api/v1/admin/stats", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/admin/suppliers · operationId: supplierAdmin_get_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object supplierAdmin_get_()
    {
        return client.request("GET", "/api/v1/admin/suppliers", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/admin/suppliers/{id} · operationId: supplierAdmin_get_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object supplierAdmin_get_id(String id)
    {
        return client.request("GET", "/api/v1/admin/suppliers/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** POST /api/v1/admin/suppliers/{id}/status · operationId: supplierAdmin_post_id_status · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object supplierAdmin_post_id_status(String id, String body)
    {
        return client.request("POST", "/api/v1/admin/suppliers/{id}/status", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/admin/suppliers/documents/{documentId}/download · operationId: supplierAdmin_get_documents_documentId_download · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object supplierAdmin_get_documents_documentId_download(String documentId)
    {
        return client.request("GET", "/api/v1/admin/suppliers/documents/{documentId}/download", WmpcClient.of("documentId", documentId), Map.of(), null);
    }

    /** POST /api/v1/admin/suppliers/documents/{documentId}/review · operationId: supplierAdmin_post_documents_documentId_review · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object supplierAdmin_post_documents_documentId_review(String documentId, String body)
    {
        return client.request("POST", "/api/v1/admin/suppliers/documents/{documentId}/review", WmpcClient.of("documentId", documentId), Map.of(), body);
    }

    /** POST /api/v1/admin/suppliers/listings/{id}/review · operationId: supplierAdmin_post_listings_id_review · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object supplierAdmin_post_listings_id_review(String id, String body)
    {
        return client.request("POST", "/api/v1/admin/suppliers/listings/{id}/review", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/admin/suppliers/listings/pending · operationId: supplierAdmin_get_listings_pending · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object supplierAdmin_get_listings_pending()
    {
        return client.request("GET", "/api/v1/admin/suppliers/listings/pending", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/admin/sweep/abandoned-carts · operationId: admin_sweepAbandonedCarts · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object admin_sweepAbandonedCarts(String body)
    {
        return client.request("POST", "/api/v1/admin/sweep/abandoned-carts", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/admin/sweep/out-of-stock · operationId: admin_sweepOutOfStock · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object admin_sweepOutOfStock(String body)
    {
        return client.request("POST", "/api/v1/admin/sweep/out-of-stock", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/admin/system-health · operationId: admin_getSystemHealth · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object admin_getSystemHealth()
    {
        return client.request("GET", "/api/v1/admin/system-health", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/admin/tiktok-pixel · operationId: admin_getTikTokPixelSettings · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object admin_getTikTokPixelSettings()
    {
        return client.request("GET", "/api/v1/admin/tiktok-pixel", Map.of(), Map.of(), null);
    }

    /** PUT /api/v1/admin/tiktok-pixel · operationId: admin_updateTikTokPixelSettings · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object admin_updateTikTokPixelSettings(String body)
    {
        return client.request("PUT", "/api/v1/admin/tiktok-pixel", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/admin/tiktok-pixel/diagnostics · operationId: admin_getTikTokPixelDiagnostics · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object admin_getTikTokPixelDiagnostics()
    {
        return client.request("GET", "/api/v1/admin/tiktok-pixel/diagnostics", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/adrs · operationId: adr_get_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object adr_get_()
    {
        return client.request("GET", "/api/v1/adrs", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/adrs · operationId: adr_post_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object adr_post_(String body)
    {
        return client.request("POST", "/api/v1/adrs", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/adrs/{id} · operationId: adr_get_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object adr_get_id(String id)
    {
        return client.request("GET", "/api/v1/adrs/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** PATCH /api/v1/adrs/{id} · operationId: adr_patch_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object adr_patch_id(String id, String body)
    {
        return client.request("PATCH", "/api/v1/adrs/{id}", WmpcClient.of("id", id), Map.of(), body);
    }

    /** DELETE /api/v1/adrs/{id} · operationId: adr_delete_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object adr_delete_id(String id)
    {
        return client.request("DELETE", "/api/v1/adrs/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** GET /api/v1/adrs/search · operationId: adr_get_search · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object adr_get_search()
    {
        return client.request("GET", "/api/v1/adrs/search", Map.of(), Map.of(), null);
    }

    /** PUT /api/v1/affiliate/admin/accounts/{affiliateId}/status · operationId: affiliate_updateAffiliateAccountStatus · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object affiliate_updateAffiliateAccountStatus(String affiliateId, String body)
    {
        return client.request("PUT", "/api/v1/affiliate/admin/accounts/{affiliateId}/status", WmpcClient.of("affiliateId", affiliateId), Map.of(), body);
    }

    /** PUT /api/v1/affiliate/admin/policy · operationId: affiliate_updateAffiliatePolicy · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object affiliate_updateAffiliatePolicy(String body)
    {
        return client.request("PUT", "/api/v1/affiliate/admin/policy", Map.of(), Map.of(), body);
    }

    /** PUT /api/v1/affiliate/admin/products/{productId}/review · operationId: affiliate_reviewAffiliateProduct · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object affiliate_reviewAffiliateProduct(String productId, String body)
    {
        return client.request("PUT", "/api/v1/affiliate/admin/products/{productId}/review", WmpcClient.of("productId", productId), Map.of(), body);
    }

    /** GET /api/v1/affiliate/admin/referrals · operationId: affiliate_adminListReferrals · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object affiliate_adminListReferrals()
    {
        return client.request("GET", "/api/v1/affiliate/admin/referrals", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/affiliate/admin/referrals/{id}/approve · operationId: affiliate_adminApproveReferral · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object affiliate_adminApproveReferral(String id, String body)
    {
        return client.request("POST", "/api/v1/affiliate/admin/referrals/{id}/approve", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/affiliate/admin/referrals/{id}/reject · operationId: affiliate_adminRejectReferral · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object affiliate_adminRejectReferral(String id, String body)
    {
        return client.request("POST", "/api/v1/affiliate/admin/referrals/{id}/reject", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/affiliate/admin/settings · operationId: affiliate_getAffiliateAdminSettings · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object affiliate_getAffiliateAdminSettings()
    {
        return client.request("GET", "/api/v1/affiliate/admin/settings", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/affiliate/eligible-products · operationId: affiliate_eligibleProducts · public endpoint (no bearer token required) */
    public Object affiliate_eligibleProducts()
    {
        return client.request("GET", "/api/v1/affiliate/eligible-products", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/affiliate/links · operationId: affiliate_generateLink · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object affiliate_generateLink(String body)
    {
        return client.request("POST", "/api/v1/affiliate/links", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/affiliate/my-links · operationId: affiliate_myLinks · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object affiliate_myLinks()
    {
        return client.request("GET", "/api/v1/affiliate/my-links", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/affiliate/my-payouts · operationId: affiliate_myPayouts · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object affiliate_myPayouts()
    {
        return client.request("GET", "/api/v1/affiliate/my-payouts", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/affiliate/my-program · operationId: affiliate_getMyProgram · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object affiliate_getMyProgram()
    {
        return client.request("GET", "/api/v1/affiliate/my-program", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/affiliate/my-referrals · operationId: affiliate_myReferrals · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object affiliate_myReferrals()
    {
        return client.request("GET", "/api/v1/affiliate/my-referrals", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/affiliate/payouts · operationId: affiliate_requestPayout · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object affiliate_requestPayout(String body)
    {
        return client.request("POST", "/api/v1/affiliate/payouts", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/affiliate/programs · operationId: affiliate_listPrograms · public endpoint (no bearer token required) */
    public Object affiliate_listPrograms()
    {
        return client.request("GET", "/api/v1/affiliate/programs", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/affiliate/programs · operationId: affiliate_createOrUpdateProgram · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object affiliate_createOrUpdateProgram(String body)
    {
        return client.request("POST", "/api/v1/affiliate/programs", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/affiliate/programs/{id} · operationId: affiliate_getProgram · public endpoint (no bearer token required) */
    public Object affiliate_getProgram(String id)
    {
        return client.request("GET", "/api/v1/affiliate/programs/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** GET /api/v1/affiliate/r/{code} · operationId: affiliate_resolveLink · public endpoint (no bearer token required) */
    public Object affiliate_resolveLink(String code)
    {
        return client.request("GET", "/api/v1/affiliate/r/{code}", WmpcClient.of("code", code), Map.of(), null);
    }

    /** GET /api/v1/affiliate/vendor-settings · operationId: affiliate_getVendorSettings · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object affiliate_getVendorSettings()
    {
        return client.request("GET", "/api/v1/affiliate/vendor-settings", Map.of(), Map.of(), null);
    }

    /** PUT /api/v1/affiliate/vendor-settings · operationId: affiliate_updateVendorSettings · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object affiliate_updateVendorSettings(String body)
    {
        return client.request("PUT", "/api/v1/affiliate/vendor-settings", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/agent-marketplace/installations · operationId: aiAgentMarketplace_listInstallations · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object aiAgentMarketplace_listInstallations()
    {
        return client.request("GET", "/api/v1/agent-marketplace/installations", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/agent-marketplace/installations · operationId: aiAgentMarketplace_installListing · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object aiAgentMarketplace_installListing(String body)
    {
        return client.request("POST", "/api/v1/agent-marketplace/installations", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/agent-marketplace/listings · operationId: aiAgentMarketplace_listListings · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object aiAgentMarketplace_listListings()
    {
        return client.request("GET", "/api/v1/agent-marketplace/listings", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/agent-marketplace/listings · operationId: aiAgentMarketplace_createListing · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object aiAgentMarketplace_createListing(String body)
    {
        return client.request("POST", "/api/v1/agent-marketplace/listings", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/agent-marketplace/listings/{id}/approve · operationId: aiAgentMarketplace_approveListing · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object aiAgentMarketplace_approveListing(String id, String body)
    {
        return client.request("POST", "/api/v1/agent-marketplace/listings/{id}/approve", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/ai-agent/public/messages · operationId: aiAgent_publicMessage · public endpoint (no bearer token required) */
    public Object aiAgent_publicMessage(String body)
    {
        return client.request("POST", "/api/v1/ai-agent/public/messages", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/ai-agent/runtime/health · operationId: aiAgent_health · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object aiAgent_health()
    {
        return client.request("GET", "/api/v1/ai-agent/runtime/health", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/ai-agent/sessions · operationId: aiAgent_listSessions · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object aiAgent_listSessions()
    {
        return client.request("GET", "/api/v1/ai-agent/sessions", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/ai-agent/sessions · operationId: aiAgent_createSession · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object aiAgent_createSession(String body)
    {
        return client.request("POST", "/api/v1/ai-agent/sessions", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/ai-agent/sessions/{sessionId}/messages · operationId: aiAgent_history · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object aiAgent_history(String sessionId)
    {
        return client.request("GET", "/api/v1/ai-agent/sessions/{sessionId}/messages", WmpcClient.of("sessionId", sessionId), Map.of(), null);
    }

    /** POST /api/v1/ai-agent/sessions/{sessionId}/messages · operationId: aiAgent_sendMessage · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object aiAgent_sendMessage(String sessionId, String body)
    {
        return client.request("POST", "/api/v1/ai-agent/sessions/{sessionId}/messages", WmpcClient.of("sessionId", sessionId), Map.of(), body);
    }

    /** POST /api/v1/ai-agent/sessions/{sessionId}/messages/{messageId}/approve · operationId: aiAgent_approve · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object aiAgent_approve(String sessionId, String messageId, String body)
    {
        return client.request("POST", "/api/v1/ai-agent/sessions/{sessionId}/messages/{messageId}/approve", WmpcClient.of("sessionId", sessionId, "messageId", messageId), Map.of(), body);
    }

    /** POST /api/v1/ai-agent/sessions/{sessionId}/messages/{messageId}/confirm · operationId: aiAgent_approve_2 · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object aiAgent_approve_2(String sessionId, String messageId, String body)
    {
        return client.request("POST", "/api/v1/ai-agent/sessions/{sessionId}/messages/{messageId}/confirm", WmpcClient.of("sessionId", sessionId, "messageId", messageId), Map.of(), body);
    }

    /** GET /api/v1/ai-agent/tools · operationId: aiAgent_tools · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object aiAgent_tools()
    {
        return client.request("GET", "/api/v1/ai-agent/tools", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/ai-agents/agents/{agentId}/memories · operationId: aiAgentOs_listMemories · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object aiAgentOs_listMemories(String agentId)
    {
        return client.request("GET", "/api/v1/ai-agents/agents/{agentId}/memories", WmpcClient.of("agentId", agentId), Map.of(), null);
    }

    /** POST /api/v1/ai-agents/customer-care-workforce · operationId: aiAgentOs_registerWorkforce · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object aiAgentOs_registerWorkforce(String body)
    {
        return client.request("POST", "/api/v1/ai-agents/customer-care-workforce", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/ai-agents/departments · operationId: aiAgentOs_listDepartments · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object aiAgentOs_listDepartments()
    {
        return client.request("GET", "/api/v1/ai-agents/departments", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/ai-agents/departments · operationId: aiAgentOs_createDepartment · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object aiAgentOs_createDepartment(String body)
    {
        return client.request("POST", "/api/v1/ai-agents/departments", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/ai-agents/memories · operationId: aiAgentOs_addMemory · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object aiAgentOs_addMemory(String body)
    {
        return client.request("POST", "/api/v1/ai-agents/memories", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/ai-agents/metrics · operationId: aiAgentOs_recordMetric · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object aiAgentOs_recordMetric(String body)
    {
        return client.request("POST", "/api/v1/ai-agents/metrics", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/ai-agents/permissions · operationId: aiAgentOs_grantPermission · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object aiAgentOs_grantPermission(String body)
    {
        return client.request("POST", "/api/v1/ai-agents/permissions", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/ai-agents/prompt-versions · operationId: aiAgentOs_addPromptVersion · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object aiAgentOs_addPromptVersion(String body)
    {
        return client.request("POST", "/api/v1/ai-agents/prompt-versions", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/ai-agents/sessions · operationId: aiAgentOs_openSession · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object aiAgentOs_openSession(String body)
    {
        return client.request("POST", "/api/v1/ai-agents/sessions", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/ai-agents/sessions/{id}/handoff · operationId: aiAgentOs_handoff · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object aiAgentOs_handoff(String id, String body)
    {
        return client.request("POST", "/api/v1/ai-agents/sessions/{id}/handoff", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/ai-agents/tools · operationId: aiAgentOs_addTool · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object aiAgentOs_addTool(String body)
    {
        return client.request("POST", "/api/v1/ai-agents/tools", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/ai-agents/visual-discovery · operationId: aiAgentOs_visualDiscovery · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object aiAgentOs_visualDiscovery(String body)
    {
        return client.request("POST", "/api/v1/ai-agents/visual-discovery", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/ai-audit-logs · operationId: aiAuditLog_get_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object aiAuditLog_get_()
    {
        return client.request("GET", "/api/v1/ai-audit-logs", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/ai-audit-logs · operationId: aiAuditLog_post_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object aiAuditLog_post_(String body)
    {
        return client.request("POST", "/api/v1/ai-audit-logs", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/ai-audit-logs/{id} · operationId: aiAuditLog_get_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object aiAuditLog_get_id(String id)
    {
        return client.request("GET", "/api/v1/ai-audit-logs/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** DELETE /api/v1/ai-audit-logs/{id} · operationId: aiAuditLog_delete_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object aiAuditLog_delete_id(String id)
    {
        return client.request("DELETE", "/api/v1/ai-audit-logs/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** GET /api/v1/ai-audit-logs/by-date · operationId: aiAuditLog_get_by_date · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object aiAuditLog_get_by_date()
    {
        return client.request("GET", "/api/v1/ai-audit-logs/by-date", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/ai-audit-logs/high-risk · operationId: aiAuditLog_get_high_risk · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object aiAuditLog_get_high_risk()
    {
        return client.request("GET", "/api/v1/ai-audit-logs/high-risk", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/ai-commerce-assistant/messages/{messageId}/feedback · operationId: commerceAssistant_feedbackHandler · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object commerceAssistant_feedbackHandler(String messageId, String body)
    {
        return client.request("POST", "/api/v1/ai-commerce-assistant/messages/{messageId}/feedback", WmpcClient.of("messageId", messageId), Map.of(), body);
    }

    /** GET /api/v1/ai-commerce-assistant/sessions · operationId: commerceAssistant_listSessionsHandler · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object commerceAssistant_listSessionsHandler()
    {
        return client.request("GET", "/api/v1/ai-commerce-assistant/sessions", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/ai-commerce-assistant/sessions · operationId: commerceAssistant_createSessionHandler · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object commerceAssistant_createSessionHandler(String body)
    {
        return client.request("POST", "/api/v1/ai-commerce-assistant/sessions", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/ai-commerce-assistant/sessions/{sessionKey} · operationId: commerceAssistant_getSessionHandler · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object commerceAssistant_getSessionHandler(String sessionKey)
    {
        return client.request("GET", "/api/v1/ai-commerce-assistant/sessions/{sessionKey}", WmpcClient.of("sessionKey", sessionKey), Map.of(), null);
    }

    /** POST /api/v1/ai-commerce-assistant/sessions/{sessionKey}/escalate · operationId: commerceAssistant_escalateHandler · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object commerceAssistant_escalateHandler(String sessionKey, String body)
    {
        return client.request("POST", "/api/v1/ai-commerce-assistant/sessions/{sessionKey}/escalate", WmpcClient.of("sessionKey", sessionKey), Map.of(), body);
    }

    /** POST /api/v1/ai-commerce-assistant/sessions/{sessionKey}/messages · operationId: commerceAssistant_sendMessageHandler · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object commerceAssistant_sendMessageHandler(String sessionKey, String body)
    {
        return client.request("POST", "/api/v1/ai-commerce-assistant/sessions/{sessionKey}/messages", WmpcClient.of("sessionKey", sessionKey), Map.of(), body);
    }

    /** GET /api/v1/ai-community-assistants · operationId: aiCommunityAssistant_get_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object aiCommunityAssistant_get_()
    {
        return client.request("GET", "/api/v1/ai-community-assistants", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/ai-community-assistants · operationId: aiCommunityAssistant_post_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object aiCommunityAssistant_post_(String body)
    {
        return client.request("POST", "/api/v1/ai-community-assistants", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/ai-community-assistants/{id} · operationId: aiCommunityAssistant_get_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object aiCommunityAssistant_get_id(String id)
    {
        return client.request("GET", "/api/v1/ai-community-assistants/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** PATCH /api/v1/ai-community-assistants/{id} · operationId: aiCommunityAssistant_patch_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object aiCommunityAssistant_patch_id(String id, String body)
    {
        return client.request("PATCH", "/api/v1/ai-community-assistants/{id}", WmpcClient.of("id", id), Map.of(), body);
    }

    /** DELETE /api/v1/ai-community-assistants/{id} · operationId: aiCommunityAssistant_delete_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object aiCommunityAssistant_delete_id(String id)
    {
        return client.request("DELETE", "/api/v1/ai-community-assistants/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** PATCH /api/v1/ai-community-assistants/{id}/toggle · operationId: aiCommunityAssistant_patch_id_toggle · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object aiCommunityAssistant_patch_id_toggle(String id, String body)
    {
        return client.request("PATCH", "/api/v1/ai-community-assistants/{id}/toggle", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/ai-learning-assistants · operationId: aiLearningAssistant_get_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object aiLearningAssistant_get_()
    {
        return client.request("GET", "/api/v1/ai-learning-assistants", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/ai-learning-assistants · operationId: aiLearningAssistant_post_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object aiLearningAssistant_post_(String body)
    {
        return client.request("POST", "/api/v1/ai-learning-assistants", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/ai-learning-assistants/{id} · operationId: aiLearningAssistant_get_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object aiLearningAssistant_get_id(String id)
    {
        return client.request("GET", "/api/v1/ai-learning-assistants/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** PATCH /api/v1/ai-learning-assistants/{id} · operationId: aiLearningAssistant_patch_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object aiLearningAssistant_patch_id(String id, String body)
    {
        return client.request("PATCH", "/api/v1/ai-learning-assistants/{id}", WmpcClient.of("id", id), Map.of(), body);
    }

    /** DELETE /api/v1/ai-learning-assistants/{id} · operationId: aiLearningAssistant_delete_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object aiLearningAssistant_delete_id(String id)
    {
        return client.request("DELETE", "/api/v1/ai-learning-assistants/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** GET /api/v1/ai-model-versions · operationId: aiModelVersion_get_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object aiModelVersion_get_()
    {
        return client.request("GET", "/api/v1/ai-model-versions", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/ai-model-versions · operationId: aiModelVersion_post_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object aiModelVersion_post_(String body)
    {
        return client.request("POST", "/api/v1/ai-model-versions", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/ai-model-versions/{id} · operationId: aiModelVersion_get_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object aiModelVersion_get_id(String id)
    {
        return client.request("GET", "/api/v1/ai-model-versions/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** PATCH /api/v1/ai-model-versions/{id} · operationId: aiModelVersion_patch_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object aiModelVersion_patch_id(String id, String body)
    {
        return client.request("PATCH", "/api/v1/ai-model-versions/{id}", WmpcClient.of("id", id), Map.of(), body);
    }

    /** DELETE /api/v1/ai-model-versions/{id} · operationId: aiModelVersion_delete_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object aiModelVersion_delete_id(String id)
    {
        return client.request("DELETE", "/api/v1/ai-model-versions/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** GET /api/v1/ai-model-versions/latest/{modelId} · operationId: aiModelVersion_get_latest_modelId · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object aiModelVersion_get_latest_modelId(String modelId)
    {
        return client.request("GET", "/api/v1/ai-model-versions/latest/{modelId}", WmpcClient.of("modelId", modelId), Map.of(), null);
    }

    /** GET /api/v1/ai-soc/agents · operationId: aiSOC_listAgents · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object aiSOC_listAgents()
    {
        return client.request("GET", "/api/v1/ai-soc/agents", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/ai-soc/agents · operationId: aiSOC_spawnAgent · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object aiSOC_spawnAgent(String body)
    {
        return client.request("POST", "/api/v1/ai-soc/agents", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/ai-soc/agents/{id}/heartbeat · operationId: aiSOC_heartbeatAgent · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object aiSOC_heartbeatAgent(String id, String body)
    {
        return client.request("POST", "/api/v1/ai-soc/agents/{id}/heartbeat", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/ai-soc/agents/{id}/retire · operationId: aiSOC_retireAgent · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object aiSOC_retireAgent(String id, String body)
    {
        return client.request("POST", "/api/v1/ai-soc/agents/{id}/retire", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/ai-soc/behavior-profiles · operationId: aiSOC_upsertBehavior · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object aiSOC_upsertBehavior(String body)
    {
        return client.request("POST", "/api/v1/ai-soc/behavior-profiles", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/ai-soc/dashboard · operationId: aiSOC_dashboard · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object aiSOC_dashboard()
    {
        return client.request("GET", "/api/v1/ai-soc/dashboard", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/ai-soc/device-profiles · operationId: aiSOC_upsertDevice · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object aiSOC_upsertDevice(String body)
    {
        return client.request("POST", "/api/v1/ai-soc/device-profiles", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/ai-soc/events · operationId: aiSOC_listEvents · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object aiSOC_listEvents()
    {
        return client.request("GET", "/api/v1/ai-soc/events", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/ai-soc/events · operationId: aiSOC_createEvent · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object aiSOC_createEvent(String body)
    {
        return client.request("POST", "/api/v1/ai-soc/events", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/ai-soc/feeds · operationId: aiSOC_listFeeds · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object aiSOC_listFeeds()
    {
        return client.request("GET", "/api/v1/ai-soc/feeds", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/ai-soc/feeds · operationId: aiSOC_registerFeed · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object aiSOC_registerFeed(String body)
    {
        return client.request("POST", "/api/v1/ai-soc/feeds", Map.of(), Map.of(), body);
    }

    /** PUT /api/v1/ai-soc/feeds/{id}/update · operationId: aiSOC_updateFeed · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object aiSOC_updateFeed(String id, String body)
    {
        return client.request("PUT", "/api/v1/ai-soc/feeds/{id}/update", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/ai-soc/incidents · operationId: aiSOC_createIncident · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object aiSOC_createIncident(String body)
    {
        return client.request("POST", "/api/v1/ai-soc/incidents", Map.of(), Map.of(), body);
    }

    /** PUT /api/v1/ai-soc/incidents/{id}/resolve · operationId: aiSOC_resolveIncident · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object aiSOC_resolveIncident(String id, String body)
    {
        return client.request("PUT", "/api/v1/ai-soc/incidents/{id}/resolve", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/ai-soc/predictions · operationId: aiSOC_listPredictions · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object aiSOC_listPredictions()
    {
        return client.request("GET", "/api/v1/ai-soc/predictions", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/ai-soc/predictions · operationId: aiSOC_createPrediction · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object aiSOC_createPrediction(String body)
    {
        return client.request("POST", "/api/v1/ai-soc/predictions", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/ai-soc/reports · operationId: aiSOC_listReports · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object aiSOC_listReports()
    {
        return client.request("GET", "/api/v1/ai-soc/reports", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/ai-soc/reports · operationId: aiSOC_generateReport · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object aiSOC_generateReport(String body)
    {
        return client.request("POST", "/api/v1/ai-soc/reports", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/ai-soc/responses · operationId: aiSOC_executeResponse · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object aiSOC_executeResponse(String body)
    {
        return client.request("POST", "/api/v1/ai-soc/responses", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/ai-soc/risk/users/{userId} · operationId: aiSOC_userRisk · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object aiSOC_userRisk(String userId)
    {
        return client.request("GET", "/api/v1/ai-soc/risk/users/{userId}", WmpcClient.of("userId", userId), Map.of(), null);
    }

    /** GET /api/v1/ai-training-datasets · operationId: aiTrainingDataset_get_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object aiTrainingDataset_get_()
    {
        return client.request("GET", "/api/v1/ai-training-datasets", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/ai-training-datasets · operationId: aiTrainingDataset_post_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object aiTrainingDataset_post_(String body)
    {
        return client.request("POST", "/api/v1/ai-training-datasets", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/ai-training-datasets/{id} · operationId: aiTrainingDataset_get_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object aiTrainingDataset_get_id(String id)
    {
        return client.request("GET", "/api/v1/ai-training-datasets/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** PATCH /api/v1/ai-training-datasets/{id} · operationId: aiTrainingDataset_patch_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object aiTrainingDataset_patch_id(String id, String body)
    {
        return client.request("PATCH", "/api/v1/ai-training-datasets/{id}", WmpcClient.of("id", id), Map.of(), body);
    }

    /** DELETE /api/v1/ai-training-datasets/{id} · operationId: aiTrainingDataset_delete_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object aiTrainingDataset_delete_id(String id)
    {
        return client.request("DELETE", "/api/v1/ai-training-datasets/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** GET /api/v1/ai-training-datasets/by-size · operationId: aiTrainingDataset_get_by_size · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object aiTrainingDataset_get_by_size()
    {
        return client.request("GET", "/api/v1/ai-training-datasets/by-size", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/ai-training-datasets/statistics · operationId: aiTrainingDataset_get_statistics · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object aiTrainingDataset_get_statistics()
    {
        return client.request("GET", "/api/v1/ai-training-datasets/statistics", Map.of(), Map.of(), null);
    }

    /** PATCH /api/v1/ai-workforce/agents/{agentType} · operationId: aiWorkforce_setAgentStatus · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object aiWorkforce_setAgentStatus(String agentType, String body)
    {
        return client.request("PATCH", "/api/v1/ai-workforce/agents/{agentType}", WmpcClient.of("agentType", agentType), Map.of(), body);
    }

    /** PUT /api/v1/ai-workforce/agents/{agentType}/tools · operationId: aiWorkforce_setAgentTool · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object aiWorkforce_setAgentTool(String agentType, String body)
    {
        return client.request("PUT", "/api/v1/ai-workforce/agents/{agentType}/tools", WmpcClient.of("agentType", agentType), Map.of(), body);
    }

    /** GET /api/v1/ai-workforce/audit · operationId: aiWorkforce_auditTrail · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object aiWorkforce_auditTrail()
    {
        return client.request("GET", "/api/v1/ai-workforce/audit", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/ai-workforce/autonomy · operationId: aiWorkforce_autonomyOverview · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object aiWorkforce_autonomyOverview()
    {
        return client.request("GET", "/api/v1/ai-workforce/autonomy", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/ai-workforce/findings · operationId: aiWorkforce_listFindings · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object aiWorkforce_listFindings()
    {
        return client.request("GET", "/api/v1/ai-workforce/findings", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/ai-workforce/findings/{id}/resolve · operationId: aiWorkforce_resolveFinding · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object aiWorkforce_resolveFinding(String id, String body)
    {
        return client.request("POST", "/api/v1/ai-workforce/findings/{id}/resolve", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/ai-workforce/goals · operationId: aiWorkforce_listGoals · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object aiWorkforce_listGoals()
    {
        return client.request("GET", "/api/v1/ai-workforce/goals", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/ai-workforce/goals · operationId: aiWorkforce_createGoal · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object aiWorkforce_createGoal(String body)
    {
        return client.request("POST", "/api/v1/ai-workforce/goals", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/ai-workforce/goals/{id} · operationId: aiWorkforce_getGoal · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object aiWorkforce_getGoal(String id)
    {
        return client.request("GET", "/api/v1/ai-workforce/goals/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** POST /api/v1/ai-workforce/goals/{id}/approve · operationId: aiWorkforce_approveGoalPlan · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object aiWorkforce_approveGoalPlan(String id, String body)
    {
        return client.request("POST", "/api/v1/ai-workforce/goals/{id}/approve", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/ai-workforce/goals/{id}/cancel · operationId: aiWorkforce_cancelGoal · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object aiWorkforce_cancelGoal(String id, String body)
    {
        return client.request("POST", "/api/v1/ai-workforce/goals/{id}/cancel", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/ai-workforce/goals/{id}/reject · operationId: aiWorkforce_rejectGoalPlan · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object aiWorkforce_rejectGoalPlan(String id, String body)
    {
        return client.request("POST", "/api/v1/ai-workforce/goals/{id}/reject", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/ai-workforce/goals/{id}/run · operationId: aiWorkforce_runGoal · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object aiWorkforce_runGoal(String id, String body)
    {
        return client.request("POST", "/api/v1/ai-workforce/goals/{id}/run", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/ai-workforce/halt · operationId: aiWorkforce_getHalt · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object aiWorkforce_getHalt()
    {
        return client.request("GET", "/api/v1/ai-workforce/halt", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/ai-workforce/halt · operationId: aiWorkforce_setHalt · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object aiWorkforce_setHalt(String body)
    {
        return client.request("POST", "/api/v1/ai-workforce/halt", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/ai-workforce/insights · operationId: aiWorkforce_learningInsights · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object aiWorkforce_learningInsights()
    {
        return client.request("GET", "/api/v1/ai-workforce/insights", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/ai-workforce/messages · operationId: aiWorkforce_listAgentMessages · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object aiWorkforce_listAgentMessages()
    {
        return client.request("GET", "/api/v1/ai-workforce/messages", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/ai-workforce/overview · operationId: aiWorkforce_overview · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object aiWorkforce_overview()
    {
        return client.request("GET", "/api/v1/ai-workforce/overview", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/ai-workforce/runtime · operationId: aiWorkforce_runtimeStatus · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object aiWorkforce_runtimeStatus()
    {
        return client.request("GET", "/api/v1/ai-workforce/runtime", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/ai-workforce/sessions/{sessionKey}/resume · operationId: aiWorkforce_resumeSession · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object aiWorkforce_resumeSession(String sessionKey, String body)
    {
        return client.request("POST", "/api/v1/ai-workforce/sessions/{sessionKey}/resume", WmpcClient.of("sessionKey", sessionKey), Map.of(), body);
    }

    /** POST /api/v1/ai-workforce/sweep · operationId: aiWorkforce_runSweep · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object aiWorkforce_runSweep(String body)
    {
        return client.request("POST", "/api/v1/ai-workforce/sweep", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/ai-workforce/tasks · operationId: aiWorkforce_listTasks · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object aiWorkforce_listTasks()
    {
        return client.request("GET", "/api/v1/ai-workforce/tasks", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/ai-workforce/tasks · operationId: aiWorkforce_submitTask · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object aiWorkforce_submitTask(String body)
    {
        return client.request("POST", "/api/v1/ai-workforce/tasks", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/ai-workforce/tasks/{id} · operationId: aiWorkforce_getTask · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object aiWorkforce_getTask(String id)
    {
        return client.request("GET", "/api/v1/ai-workforce/tasks/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** POST /api/v1/ai-workforce/tasks/{id}/approve · operationId: aiWorkforce_approveTask · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object aiWorkforce_approveTask(String id, String body)
    {
        return client.request("POST", "/api/v1/ai-workforce/tasks/{id}/approve", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/ai-workforce/tasks/{id}/cancel · operationId: aiWorkforce_cancelTask · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object aiWorkforce_cancelTask(String id, String body)
    {
        return client.request("POST", "/api/v1/ai-workforce/tasks/{id}/cancel", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/ai-workforce/tasks/{id}/handoff · operationId: aiWorkforce_handoffTask · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object aiWorkforce_handoffTask(String id, String body)
    {
        return client.request("POST", "/api/v1/ai-workforce/tasks/{id}/handoff", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/ai-workforce/tasks/{id}/reject · operationId: aiWorkforce_rejectTask · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object aiWorkforce_rejectTask(String id, String body)
    {
        return client.request("POST", "/api/v1/ai-workforce/tasks/{id}/reject", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/ai-workforce/tasks/{id}/run · operationId: aiWorkforce_runTask · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object aiWorkforce_runTask(String id, String body)
    {
        return client.request("POST", "/api/v1/ai-workforce/tasks/{id}/run", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/ai-workforce/tasks/{id}/summarize · operationId: aiWorkforce_summarizeTask · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object aiWorkforce_summarizeTask(String id, String body)
    {
        return client.request("POST", "/api/v1/ai-workforce/tasks/{id}/summarize", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/ai/assistant/capabilities · operationId: aiAssistant_capabilities · public endpoint (no bearer token required) */
    public Object aiAssistant_capabilities()
    {
        return client.request("GET", "/api/v1/ai/assistant/capabilities", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/ai/assistant/health · operationId: aiAssistant_health · public endpoint (no bearer token required) */
    public Object aiAssistant_health()
    {
        return client.request("GET", "/api/v1/ai/assistant/health", Map.of(), Map.of(), null);
    }

    /** DELETE /api/v1/ai/assistant/history · operationId: aiAssistant_clearHistory · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object aiAssistant_clearHistory()
    {
        return client.request("DELETE", "/api/v1/ai/assistant/history", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/ai/assistant/preferences · operationId: aiAssistant_preferences · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object aiAssistant_preferences()
    {
        return client.request("GET", "/api/v1/ai/assistant/preferences", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/ai/assistant/preferences · operationId: aiAssistant_setPreferences · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object aiAssistant_setPreferences(String body)
    {
        return client.request("POST", "/api/v1/ai/assistant/preferences", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/ai/assistant/public/multimodal/turn · operationId: aiAssistant_multimodalTurn · public endpoint (no bearer token required) */
    public Object aiAssistant_multimodalTurn(String body)
    {
        return client.request("POST", "/api/v1/ai/assistant/public/multimodal/turn", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/ai/assistant/public/turn · operationId: aiAssistant_publicTurn · public endpoint (no bearer token required) */
    public Object aiAssistant_publicTurn(String body)
    {
        return client.request("POST", "/api/v1/ai/assistant/public/turn", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/ai/assistant/retention/purge · operationId: aiAssistant_retentionPurge · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object aiAssistant_retentionPurge(String body)
    {
        return client.request("POST", "/api/v1/ai/assistant/retention/purge", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/ai/assistant/sessions · operationId: aiAssistant_sessions · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object aiAssistant_sessions()
    {
        return client.request("GET", "/api/v1/ai/assistant/sessions", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/ai/assistant/sessions/{id} · operationId: aiAssistant_sessionHistory · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object aiAssistant_sessionHistory(String id)
    {
        return client.request("GET", "/api/v1/ai/assistant/sessions/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** POST /api/v1/ai/assistant/sessions/{id}/messages/{messageId}/confirm · operationId: aiAssistant_confirm · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object aiAssistant_confirm(String id, String messageId, String body)
    {
        return client.request("POST", "/api/v1/ai/assistant/sessions/{id}/messages/{messageId}/confirm", WmpcClient.of("id", id, "messageId", messageId), Map.of(), body);
    }

    /** POST /api/v1/ai/assistant/turn · operationId: aiAssistant_turn · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object aiAssistant_turn(String body)
    {
        return client.request("POST", "/api/v1/ai/assistant/turn", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/aml-monitoring · operationId: amlTransactionMonitoring_get_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object amlTransactionMonitoring_get_()
    {
        return client.request("GET", "/api/v1/aml-monitoring", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/aml-monitoring · operationId: amlTransactionMonitoring_post_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object amlTransactionMonitoring_post_(String body)
    {
        return client.request("POST", "/api/v1/aml-monitoring", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/aml-monitoring/{id} · operationId: amlTransactionMonitoring_get_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object amlTransactionMonitoring_get_id(String id)
    {
        return client.request("GET", "/api/v1/aml-monitoring/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** PATCH /api/v1/aml-monitoring/{id} · operationId: amlTransactionMonitoring_patch_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object amlTransactionMonitoring_patch_id(String id, String body)
    {
        return client.request("PATCH", "/api/v1/aml-monitoring/{id}", WmpcClient.of("id", id), Map.of(), body);
    }

    /** DELETE /api/v1/aml-monitoring/{id} · operationId: amlTransactionMonitoring_delete_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object amlTransactionMonitoring_delete_id(String id)
    {
        return client.request("DELETE", "/api/v1/aml-monitoring/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** GET /api/v1/aml-monitoring/high-risk · operationId: amlTransactionMonitoring_get_high_risk · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object amlTransactionMonitoring_get_high_risk()
    {
        return client.request("GET", "/api/v1/aml-monitoring/high-risk", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/aml-monitoring/statistics · operationId: amlTransactionMonitoring_get_statistics · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object amlTransactionMonitoring_get_statistics()
    {
        return client.request("GET", "/api/v1/aml-monitoring/statistics", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/analytics/admin/events · operationId: analytics_listEvents · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object analytics_listEvents()
    {
        return client.request("GET", "/api/v1/analytics/admin/events", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/analytics/admin/stats · operationId: analytics_adminPlatformStats · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object analytics_adminPlatformStats()
    {
        return client.request("GET", "/api/v1/analytics/admin/stats", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/analytics/google-ads/config · operationId: analytics_googleAdsConfig · public endpoint (no bearer token required) */
    public Object analytics_googleAdsConfig()
    {
        return client.request("GET", "/api/v1/analytics/google-ads/config", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/analytics/google-ads/conversions/claim · operationId: analytics_claimGoogleAdsConversions · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object analytics_claimGoogleAdsConversions(String body)
    {
        return client.request("POST", "/api/v1/analytics/google-ads/conversions/claim", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/analytics/google-analytics/config · operationId: analytics_googleAnalyticsConfig · public endpoint (no bearer token required) */
    public Object analytics_googleAnalyticsConfig()
    {
        return client.request("GET", "/api/v1/analytics/google-analytics/config", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/analytics/google-analytics/events/claim · operationId: analytics_claimGoogleAnalyticsEvents · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object analytics_claimGoogleAnalyticsEvents(String body)
    {
        return client.request("POST", "/api/v1/analytics/google-analytics/events/claim", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/analytics/google-analytics/products/screen · operationId: analytics_screenGoogleAnalyticsProducts · public endpoint (no bearer token required) */
    public Object analytics_screenGoogleAnalyticsProducts()
    {
        return client.request("GET", "/api/v1/analytics/google-analytics/products/screen", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/analytics/meta-pixel/config · operationId: analytics_metaPixelConfig · public endpoint (no bearer token required) */
    public Object analytics_metaPixelConfig()
    {
        return client.request("GET", "/api/v1/analytics/meta-pixel/config", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/analytics/meta-pixel/conversions/claim · operationId: analytics_claimMetaPixelConversions · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object analytics_claimMetaPixelConversions(String body)
    {
        return client.request("POST", "/api/v1/analytics/meta-pixel/conversions/claim", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/analytics/tiktok-pixel/config · operationId: analytics_tiktokPixelConfig · public endpoint (no bearer token required) */
    public Object analytics_tiktokPixelConfig()
    {
        return client.request("GET", "/api/v1/analytics/tiktok-pixel/config", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/analytics/tiktok-pixel/conversions/claim · operationId: analytics_claimTikTokPixelConversions · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object analytics_claimTikTokPixelConversions(String body)
    {
        return client.request("POST", "/api/v1/analytics/tiktok-pixel/conversions/claim", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/analytics/tiktok-pixel/diagnostics · operationId: analytics_reportTikTokPixelDiagnostics · public endpoint (no bearer token required) */
    public Object analytics_reportTikTokPixelDiagnostics(String body)
    {
        return client.request("POST", "/api/v1/analytics/tiktok-pixel/diagnostics", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/analytics/track · operationId: analytics_trackEvent · public endpoint (no bearer token required) */
    public Object analytics_trackEvent(String body)
    {
        return client.request("POST", "/api/v1/analytics/track", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/analytics/vendor/dashboard · operationId: analytics_vendorDashboard · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object analytics_vendorDashboard()
    {
        return client.request("GET", "/api/v1/analytics/vendor/dashboard", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/analytics/vendor/products/{productId} · operationId: analytics_productPerformance · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object analytics_productPerformance(String productId)
    {
        return client.request("GET", "/api/v1/analytics/vendor/products/{productId}", WmpcClient.of("productId", productId), Map.of(), null);
    }

    /** GET /api/v1/animal-marketplace/analytics · operationId: animalMarketplace_getAnalytics · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object animalMarketplace_getAnalytics()
    {
        return client.request("GET", "/api/v1/animal-marketplace/analytics", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/animal-marketplace/assistant/search · operationId: animalMarketplace_searchAssistant · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object animalMarketplace_searchAssistant(String body)
    {
        return client.request("POST", "/api/v1/animal-marketplace/assistant/search", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/animal-marketplace/listings · operationId: animalMarketplace_listAnimalListings · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object animalMarketplace_listAnimalListings()
    {
        return client.request("GET", "/api/v1/animal-marketplace/listings", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/animal-marketplace/listings/{productId} · operationId: animalMarketplace_getAnimalListing · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object animalMarketplace_getAnimalListing(String productId)
    {
        return client.request("GET", "/api/v1/animal-marketplace/listings/{productId}", WmpcClient.of("productId", productId), Map.of(), null);
    }

    /** POST /api/v1/animal-marketplace/listings/{productId}/review · operationId: animalMarketplace_reviewListing · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object animalMarketplace_reviewListing(String productId, String body)
    {
        return client.request("POST", "/api/v1/animal-marketplace/listings/{productId}/review", WmpcClient.of("productId", productId), Map.of(), body);
    }

    /** POST /api/v1/animal-marketplace/orders/{orderId}/fulfillment · operationId: animalMarketplace_updateFulfillment · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object animalMarketplace_updateFulfillment(String orderId, String body)
    {
        return client.request("POST", "/api/v1/animal-marketplace/orders/{orderId}/fulfillment", WmpcClient.of("orderId", orderId), Map.of(), body);
    }

    /** GET /api/v1/animal-marketplace/policy · operationId: animalMarketplace_getPolicy · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object animalMarketplace_getPolicy()
    {
        return client.request("GET", "/api/v1/animal-marketplace/policy", Map.of(), Map.of(), null);
    }

    /** PUT /api/v1/animal-marketplace/policy · operationId: animalMarketplace_upsertPolicy · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object animalMarketplace_upsertPolicy(String body)
    {
        return client.request("PUT", "/api/v1/animal-marketplace/policy", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/animal-marketplace/products/{productId}/listing · operationId: animalMarketplace_createAnimalListing · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object animalMarketplace_createAnimalListing(String productId, String body)
    {
        return client.request("POST", "/api/v1/animal-marketplace/products/{productId}/listing", WmpcClient.of("productId", productId), Map.of(), body);
    }

    /** POST /api/v1/animal-marketplace/sellers/{vendorId}/review · operationId: animalMarketplace_reviewSeller · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object animalMarketplace_reviewSeller(String vendorId, String body)
    {
        return client.request("POST", "/api/v1/animal-marketplace/sellers/{vendorId}/review", WmpcClient.of("vendorId", vendorId), Map.of(), body);
    }

    /** POST /api/v1/animal-marketplace/sellers/apply · operationId: animalMarketplace_applySeller · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object animalMarketplace_applySeller(String body)
    {
        return client.request("POST", "/api/v1/animal-marketplace/sellers/apply", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/animal-marketplace/sellers/me · operationId: animalMarketplace_getMyEligibility · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object animalMarketplace_getMyEligibility()
    {
        return client.request("GET", "/api/v1/animal-marketplace/sellers/me", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/announcements · operationId: announcement_list · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object announcement_list()
    {
        return client.request("GET", "/api/v1/announcements", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/announcements · operationId: announcement_create_2 · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object announcement_create_2(String body)
    {
        return client.request("POST", "/api/v1/announcements", Map.of(), Map.of(), body);
    }

    /** PUT /api/v1/announcements/{id} · operationId: announcement_update · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object announcement_update(String id, String body)
    {
        return client.request("PUT", "/api/v1/announcements/{id}", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/announcements/{id}/analytics · operationId: announcement_analytics · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object announcement_analytics(String id)
    {
        return client.request("GET", "/api/v1/announcements/{id}/analytics", WmpcClient.of("id", id), Map.of(), null);
    }

    /** POST /api/v1/announcements/{id}/click · operationId: announcement_click · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object announcement_click(String id, String body)
    {
        return client.request("POST", "/api/v1/announcements/{id}/click", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/announcements/{id}/dismiss · operationId: announcement_dismiss · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object announcement_dismiss(String id, String body)
    {
        return client.request("POST", "/api/v1/announcements/{id}/dismiss", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/announcements/{id}/dispatch · operationId: announcement_dispatch · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object announcement_dispatch(String id, String body)
    {
        return client.request("POST", "/api/v1/announcements/{id}/dispatch", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/announcements/{id}/impression · operationId: announcement_impression · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object announcement_impression(String id, String body)
    {
        return client.request("POST", "/api/v1/announcements/{id}/impression", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/announcements/{id}/preview · operationId: announcement_preview · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object announcement_preview(String id)
    {
        return client.request("GET", "/api/v1/announcements/{id}/preview", WmpcClient.of("id", id), Map.of(), null);
    }

    /** POST /api/v1/announcements/{id}/status · operationId: announcement_setStatus · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object announcement_setStatus(String id, String body)
    {
        return client.request("POST", "/api/v1/announcements/{id}/status", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/announcements/bar · operationId: announcement_bar · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object announcement_bar()
    {
        return client.request("GET", "/api/v1/announcements/bar", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/announcements/campaigns/{campaign}/analytics · operationId: announcement_campaignAnalytics · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object announcement_campaignAnalytics(String campaign)
    {
        return client.request("GET", "/api/v1/announcements/campaigns/{campaign}/analytics", WmpcClient.of("campaign", campaign), Map.of(), null);
    }

    /** POST /api/v1/announcements/click · operationId: announcement_campaignClick · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object announcement_campaignClick(String body)
    {
        return client.request("POST", "/api/v1/announcements/click", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/announcements/vendors/me · operationId: announcement_create · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object announcement_create(String body)
    {
        return client.request("POST", "/api/v1/announcements/vendors/me", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/anomaly-detection · operationId: anomalyDetection_get_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object anomalyDetection_get_()
    {
        return client.request("GET", "/api/v1/anomaly-detection", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/anomaly-detection · operationId: anomalyDetection_post_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object anomalyDetection_post_(String body)
    {
        return client.request("POST", "/api/v1/anomaly-detection", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/anomaly-detection/{id} · operationId: anomalyDetection_get_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object anomalyDetection_get_id(String id)
    {
        return client.request("GET", "/api/v1/anomaly-detection/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** PATCH /api/v1/anomaly-detection/{id} · operationId: anomalyDetection_patch_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object anomalyDetection_patch_id(String id, String body)
    {
        return client.request("PATCH", "/api/v1/anomaly-detection/{id}", WmpcClient.of("id", id), Map.of(), body);
    }

    /** DELETE /api/v1/anomaly-detection/{id} · operationId: anomalyDetection_delete_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object anomalyDetection_delete_id(String id)
    {
        return client.request("DELETE", "/api/v1/anomaly-detection/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** POST /api/v1/anomaly-detection/{id}/false-positive · operationId: anomalyDetection_post_id_false_positive · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object anomalyDetection_post_id_false_positive(String id, String body)
    {
        return client.request("POST", "/api/v1/anomaly-detection/{id}/false-positive", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/anomaly-detection/{id}/resolve · operationId: anomalyDetection_post_id_resolve · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object anomalyDetection_post_id_resolve(String id, String body)
    {
        return client.request("POST", "/api/v1/anomaly-detection/{id}/resolve", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/anomaly-detection/high-severity · operationId: anomalyDetection_get_high_severity · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object anomalyDetection_get_high_severity()
    {
        return client.request("GET", "/api/v1/anomaly-detection/high-severity", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/anomaly-detection/statistics · operationId: anomalyDetection_get_statistics · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object anomalyDetection_get_statistics()
    {
        return client.request("GET", "/api/v1/anomaly-detection/statistics", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/api-gateways · operationId: apiGateway_get_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object apiGateway_get_()
    {
        return client.request("GET", "/api/v1/api-gateways", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/api-gateways · operationId: apiGateway_post_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object apiGateway_post_(String body)
    {
        return client.request("POST", "/api/v1/api-gateways", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/api-gateways/{id} · operationId: apiGateway_get_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object apiGateway_get_id(String id)
    {
        return client.request("GET", "/api/v1/api-gateways/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** PATCH /api/v1/api-gateways/{id} · operationId: apiGateway_patch_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object apiGateway_patch_id(String id, String body)
    {
        return client.request("PATCH", "/api/v1/api-gateways/{id}", WmpcClient.of("id", id), Map.of(), body);
    }

    /** DELETE /api/v1/api-gateways/{id} · operationId: apiGateway_delete_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object apiGateway_delete_id(String id)
    {
        return client.request("DELETE", "/api/v1/api-gateways/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** GET /api/v1/api-keys · operationId: apiKey_get_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object apiKey_get_()
    {
        return client.request("GET", "/api/v1/api-keys", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/api-keys · operationId: apiKey_post_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object apiKey_post_(String body)
    {
        return client.request("POST", "/api/v1/api-keys", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/api-keys/{id} · operationId: apiKey_get_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object apiKey_get_id(String id)
    {
        return client.request("GET", "/api/v1/api-keys/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** PATCH /api/v1/api-keys/{id} · operationId: apiKey_patch_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object apiKey_patch_id(String id, String body)
    {
        return client.request("PATCH", "/api/v1/api-keys/{id}", WmpcClient.of("id", id), Map.of(), body);
    }

    /** DELETE /api/v1/api-keys/{id} · operationId: apiKey_delete_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object apiKey_delete_id(String id)
    {
        return client.request("DELETE", "/api/v1/api-keys/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** GET /api/v1/api-keys/prefix/{keyPrefix} · operationId: apiKey_get_prefix_keyPrefix · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object apiKey_get_prefix_keyPrefix(String keyPrefix)
    {
        return client.request("GET", "/api/v1/api-keys/prefix/{keyPrefix}", WmpcClient.of("keyPrefix", keyPrefix), Map.of(), null);
    }

    /** GET /api/v1/api-lifecycles · operationId: apiLifecycle_get_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object apiLifecycle_get_()
    {
        return client.request("GET", "/api/v1/api-lifecycles", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/api-lifecycles · operationId: apiLifecycle_post_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object apiLifecycle_post_(String body)
    {
        return client.request("POST", "/api/v1/api-lifecycles", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/api-lifecycles/{id} · operationId: apiLifecycle_get_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object apiLifecycle_get_id(String id)
    {
        return client.request("GET", "/api/v1/api-lifecycles/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** PATCH /api/v1/api-lifecycles/{id} · operationId: apiLifecycle_patch_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object apiLifecycle_patch_id(String id, String body)
    {
        return client.request("PATCH", "/api/v1/api-lifecycles/{id}", WmpcClient.of("id", id), Map.of(), body);
    }

    /** DELETE /api/v1/api-lifecycles/{id} · operationId: apiLifecycle_delete_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object apiLifecycle_delete_id(String id)
    {
        return client.request("DELETE", "/api/v1/api-lifecycles/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** GET /api/v1/api-lifecycles/api/{apiId}/version/{version} · operationId: apiLifecycle_get_api_apiId_version_version · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object apiLifecycle_get_api_apiId_version_version(String apiId, String version)
    {
        return client.request("GET", "/api/v1/api-lifecycles/api/{apiId}/version/{version}", WmpcClient.of("apiId", apiId, "version", version), Map.of(), null);
    }

    /** GET /api/v1/api-marketplaces · operationId: apiMarketplace_get_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object apiMarketplace_get_()
    {
        return client.request("GET", "/api/v1/api-marketplaces", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/api-marketplaces · operationId: apiMarketplace_post_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object apiMarketplace_post_(String body)
    {
        return client.request("POST", "/api/v1/api-marketplaces", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/api-marketplaces/{id} · operationId: apiMarketplace_get_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object apiMarketplace_get_id(String id)
    {
        return client.request("GET", "/api/v1/api-marketplaces/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** PATCH /api/v1/api-marketplaces/{id} · operationId: apiMarketplace_patch_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object apiMarketplace_patch_id(String id, String body)
    {
        return client.request("PATCH", "/api/v1/api-marketplaces/{id}", WmpcClient.of("id", id), Map.of(), body);
    }

    /** DELETE /api/v1/api-marketplaces/{id} · operationId: apiMarketplace_delete_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object apiMarketplace_delete_id(String id)
    {
        return client.request("DELETE", "/api/v1/api-marketplaces/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** GET /api/v1/api-marketplaces/api/{apiId} · operationId: apiMarketplace_get_api_apiId · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object apiMarketplace_get_api_apiId(String apiId)
    {
        return client.request("GET", "/api/v1/api-marketplaces/api/{apiId}", WmpcClient.of("apiId", apiId), Map.of(), null);
    }

    /** GET /api/v1/api-monetization · operationId: apiMonetization_get_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object apiMonetization_get_()
    {
        return client.request("GET", "/api/v1/api-monetization", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/api-monetization · operationId: apiMonetization_post_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object apiMonetization_post_(String body)
    {
        return client.request("POST", "/api/v1/api-monetization", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/api-monetization/{id} · operationId: apiMonetization_get_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object apiMonetization_get_id(String id)
    {
        return client.request("GET", "/api/v1/api-monetization/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** PATCH /api/v1/api-monetization/{id} · operationId: apiMonetization_patch_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object apiMonetization_patch_id(String id, String body)
    {
        return client.request("PATCH", "/api/v1/api-monetization/{id}", WmpcClient.of("id", id), Map.of(), body);
    }

    /** DELETE /api/v1/api-monetization/{id} · operationId: apiMonetization_delete_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object apiMonetization_delete_id(String id)
    {
        return client.request("DELETE", "/api/v1/api-monetization/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** GET /api/v1/api-monetization/api/{apiId} · operationId: apiMonetization_get_api_apiId · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object apiMonetization_get_api_apiId(String apiId)
    {
        return client.request("GET", "/api/v1/api-monetization/api/{apiId}", WmpcClient.of("apiId", apiId), Map.of(), null);
    }

    /** GET /api/v1/app-permissions · operationId: appPermission_get_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object appPermission_get_()
    {
        return client.request("GET", "/api/v1/app-permissions", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/app-permissions · operationId: appPermission_post_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object appPermission_post_(String body)
    {
        return client.request("POST", "/api/v1/app-permissions", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/app-permissions/{id} · operationId: appPermission_get_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object appPermission_get_id(String id)
    {
        return client.request("GET", "/api/v1/app-permissions/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** PATCH /api/v1/app-permissions/{id} · operationId: appPermission_patch_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object appPermission_patch_id(String id, String body)
    {
        return client.request("PATCH", "/api/v1/app-permissions/{id}", WmpcClient.of("id", id), Map.of(), body);
    }

    /** DELETE /api/v1/app-permissions/{id} · operationId: appPermission_delete_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object appPermission_delete_id(String id)
    {
        return client.request("DELETE", "/api/v1/app-permissions/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** GET /api/v1/app-permissions/app/{appId}/permission/{permission} · operationId: appPermission_get_app_appId_permission_permission · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object appPermission_get_app_appId_permission_permission(String appId, String permission)
    {
        return client.request("GET", "/api/v1/app-permissions/app/{appId}/permission/{permission}", WmpcClient.of("appId", appId, "permission", permission), Map.of(), null);
    }

    /** GET /api/v1/app-reviews · operationId: appReview_get_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object appReview_get_()
    {
        return client.request("GET", "/api/v1/app-reviews", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/app-reviews · operationId: appReview_post_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object appReview_post_(String body)
    {
        return client.request("POST", "/api/v1/app-reviews", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/app-reviews/{id} · operationId: appReview_get_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object appReview_get_id(String id)
    {
        return client.request("GET", "/api/v1/app-reviews/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** PATCH /api/v1/app-reviews/{id} · operationId: appReview_patch_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object appReview_patch_id(String id, String body)
    {
        return client.request("PATCH", "/api/v1/app-reviews/{id}", WmpcClient.of("id", id), Map.of(), body);
    }

    /** DELETE /api/v1/app-reviews/{id} · operationId: appReview_delete_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object appReview_delete_id(String id)
    {
        return client.request("DELETE", "/api/v1/app-reviews/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** GET /api/v1/app-reviews/app/{appId}/average-rating · operationId: appReview_get_app_appId_average_rating · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object appReview_get_app_appId_average_rating(String appId)
    {
        return client.request("GET", "/api/v1/app-reviews/app/{appId}/average-rating", WmpcClient.of("appId", appId), Map.of(), null);
    }

    /** GET /api/v1/app-reviews/app/{appId}/user/{userId} · operationId: appReview_get_app_appId_user_userId · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object appReview_get_app_appId_user_userId(String appId, String userId)
    {
        return client.request("GET", "/api/v1/app-reviews/app/{appId}/user/{userId}", WmpcClient.of("appId", appId, "userId", userId), Map.of(), null);
    }

    /** GET /api/v1/app-store-apps · operationId: appStoreApp_get_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object appStoreApp_get_()
    {
        return client.request("GET", "/api/v1/app-store-apps", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/app-store-apps · operationId: appStoreApp_post_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object appStoreApp_post_(String body)
    {
        return client.request("POST", "/api/v1/app-store-apps", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/app-store-apps/{id} · operationId: appStoreApp_get_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object appStoreApp_get_id(String id)
    {
        return client.request("GET", "/api/v1/app-store-apps/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** PATCH /api/v1/app-store-apps/{id} · operationId: appStoreApp_patch_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object appStoreApp_patch_id(String id, String body)
    {
        return client.request("PATCH", "/api/v1/app-store-apps/{id}", WmpcClient.of("id", id), Map.of(), body);
    }

    /** DELETE /api/v1/app-store-apps/{id} · operationId: appStoreApp_delete_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object appStoreApp_delete_id(String id)
    {
        return client.request("DELETE", "/api/v1/app-store-apps/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** POST /api/v1/app-store-apps/{id}/increment-installs · operationId: appStoreApp_post_id_increment_installs · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object appStoreApp_post_id_increment_installs(String id, String body)
    {
        return client.request("POST", "/api/v1/app-store-apps/{id}/increment-installs", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/app-store-apps/slug/{slug} · operationId: appStoreApp_get_slug_slug · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object appStoreApp_get_slug_slug(String slug)
    {
        return client.request("GET", "/api/v1/app-store-apps/slug/{slug}", WmpcClient.of("slug", slug), Map.of(), null);
    }

    /** GET /api/v1/app-store-versions · operationId: appStoreVersion_get_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object appStoreVersion_get_()
    {
        return client.request("GET", "/api/v1/app-store-versions", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/app-store-versions · operationId: appStoreVersion_post_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object appStoreVersion_post_(String body)
    {
        return client.request("POST", "/api/v1/app-store-versions", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/app-store-versions/{id} · operationId: appStoreVersion_get_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object appStoreVersion_get_id(String id)
    {
        return client.request("GET", "/api/v1/app-store-versions/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** PATCH /api/v1/app-store-versions/{id} · operationId: appStoreVersion_patch_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object appStoreVersion_patch_id(String id, String body)
    {
        return client.request("PATCH", "/api/v1/app-store-versions/{id}", WmpcClient.of("id", id), Map.of(), body);
    }

    /** DELETE /api/v1/app-store-versions/{id} · operationId: appStoreVersion_delete_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object appStoreVersion_delete_id(String id)
    {
        return client.request("DELETE", "/api/v1/app-store-versions/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** GET /api/v1/app-store-versions/app/{appId}/latest · operationId: appStoreVersion_get_app_appId_latest · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object appStoreVersion_get_app_appId_latest(String appId)
    {
        return client.request("GET", "/api/v1/app-store-versions/app/{appId}/latest", WmpcClient.of("appId", appId), Map.of(), null);
    }

    /** GET /api/v1/app-store-versions/app/{appId}/version/{version} · operationId: appStoreVersion_get_app_appId_version_version · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object appStoreVersion_get_app_appId_version_version(String appId, String version)
    {
        return client.request("GET", "/api/v1/app-store-versions/app/{appId}/version/{version}", WmpcClient.of("appId", appId, "version", version), Map.of(), null);
    }

    /** GET /api/v1/app-store/apps · operationId: appStore_listApps · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object appStore_listApps()
    {
        return client.request("GET", "/api/v1/app-store/apps", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/app-store/apps · operationId: appStore_createApp · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object appStore_createApp(String body)
    {
        return client.request("POST", "/api/v1/app-store/apps", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/app-store/apps/{id}/install · operationId: appStore_installApp · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object appStore_installApp(String id, String body)
    {
        return client.request("POST", "/api/v1/app-store/apps/{id}/install", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/app-store/apps/{id}/reviews · operationId: appStore_addReview · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object appStore_addReview(String id, String body)
    {
        return client.request("POST", "/api/v1/app-store/apps/{id}/reviews", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/app-store/apps/{id}/versions · operationId: appStore_createVersion · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object appStore_createVersion(String id, String body)
    {
        return client.request("POST", "/api/v1/app-store/apps/{id}/versions", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/applause/{targetType}/{targetId} · operationId: applause_getApplauseState · public endpoint (no bearer token required) */
    public Object applause_getApplauseState(String targetType, String targetId)
    {
        return client.request("GET", "/api/v1/applause/{targetType}/{targetId}", WmpcClient.of("targetType", targetType, "targetId", targetId), Map.of(), null);
    }

    /** POST /api/v1/applause/{targetType}/{targetId} · operationId: applause_applyApplause · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object applause_applyApplause(String targetType, String targetId, String body)
    {
        return client.request("POST", "/api/v1/applause/{targetType}/{targetId}", WmpcClient.of("targetType", targetType, "targetId", targetId), Map.of(), body);
    }

    /** PUT /api/v1/applause/{targetType}/{targetId}/enabled · operationId: applause_put_targetType_targetId_enabled · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object applause_put_targetType_targetId_enabled(String targetType, String targetId, String body)
    {
        return client.request("PUT", "/api/v1/applause/{targetType}/{targetId}/enabled", WmpcClient.of("targetType", targetType, "targetId", targetId), Map.of(), body);
    }

    /** GET /api/v1/applause/admin/suspicious · operationId: applause_get_admin_suspicious · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object applause_get_admin_suspicious()
    {
        return client.request("GET", "/api/v1/applause/admin/suspicious", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/applause/vendor/stats · operationId: applause_vendorApplauseStats · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object applause_vendorApplauseStats()
    {
        return client.request("GET", "/api/v1/applause/vendor/stats", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/appointments/{id}/cancel · operationId: appointment_cancel · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object appointment_cancel(String id, String body)
    {
        return client.request("POST", "/api/v1/appointments/{id}/cancel", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/appointments/{id}/reschedule · operationId: appointment_reschedule · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object appointment_reschedule(String id, String body)
    {
        return client.request("POST", "/api/v1/appointments/{id}/reschedule", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/appointments/{productId}/book · operationId: appointment_book · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object appointment_book(String productId, String body)
    {
        return client.request("POST", "/api/v1/appointments/{productId}/book", WmpcClient.of("productId", productId), Map.of(), body);
    }

    /** GET /api/v1/appointments/my/upcoming · operationId: appointment_upcoming · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object appointment_upcoming()
    {
        return client.request("GET", "/api/v1/appointments/my/upcoming", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/appointments/vendor · operationId: appointment_listVendor · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object appointment_listVendor()
    {
        return client.request("GET", "/api/v1/appointments/vendor", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/appointments/vendor/{productId} · operationId: appointment_listVendor_2 · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object appointment_listVendor_2(String productId)
    {
        return client.request("GET", "/api/v1/appointments/vendor/{productId}", WmpcClient.of("productId", productId), Map.of(), null);
    }

    /** GET /api/v1/architecture-decisions · operationId: architectureDecision_get_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object architectureDecision_get_()
    {
        return client.request("GET", "/api/v1/architecture-decisions", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/architecture-decisions · operationId: architectureDecision_post_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object architectureDecision_post_(String body)
    {
        return client.request("POST", "/api/v1/architecture-decisions", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/architecture-decisions/{id} · operationId: architectureDecision_get_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object architectureDecision_get_id(String id)
    {
        return client.request("GET", "/api/v1/architecture-decisions/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** PATCH /api/v1/architecture-decisions/{id} · operationId: architectureDecision_patch_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object architectureDecision_patch_id(String id, String body)
    {
        return client.request("PATCH", "/api/v1/architecture-decisions/{id}", WmpcClient.of("id", id), Map.of(), body);
    }

    /** DELETE /api/v1/architecture-decisions/{id} · operationId: architectureDecision_delete_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object architectureDecision_delete_id(String id)
    {
        return client.request("DELETE", "/api/v1/architecture-decisions/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** GET /api/v1/assessment-results · operationId: assessmentResult_get_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object assessmentResult_get_()
    {
        return client.request("GET", "/api/v1/assessment-results", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/assessment-results · operationId: assessmentResult_post_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object assessmentResult_post_(String body)
    {
        return client.request("POST", "/api/v1/assessment-results", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/assessment-results/{id} · operationId: assessmentResult_get_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object assessmentResult_get_id(String id)
    {
        return client.request("GET", "/api/v1/assessment-results/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** PATCH /api/v1/assessment-results/{id} · operationId: assessmentResult_patch_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object assessmentResult_patch_id(String id, String body)
    {
        return client.request("PATCH", "/api/v1/assessment-results/{id}", WmpcClient.of("id", id), Map.of(), body);
    }

    /** DELETE /api/v1/assessment-results/{id} · operationId: assessmentResult_delete_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object assessmentResult_delete_id(String id)
    {
        return client.request("DELETE", "/api/v1/assessment-results/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** GET /api/v1/assessment-results/assessment/{assessmentId}/user/{userId} · operationId: assessmentResult_get_assessment_assessmentId_user_userId · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object assessmentResult_get_assessment_assessmentId_user_userId(String assessmentId, String userId)
    {
        return client.request("GET", "/api/v1/assessment-results/assessment/{assessmentId}/user/{userId}", WmpcClient.of("assessmentId", assessmentId, "userId", userId), Map.of(), null);
    }

    /** GET /api/v1/assessments · operationId: assessment_get_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object assessment_get_()
    {
        return client.request("GET", "/api/v1/assessments", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/assessments · operationId: assessment_post_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object assessment_post_(String body)
    {
        return client.request("POST", "/api/v1/assessments", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/assessments/{id} · operationId: assessment_get_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object assessment_get_id(String id)
    {
        return client.request("GET", "/api/v1/assessments/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** PATCH /api/v1/assessments/{id} · operationId: assessment_patch_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object assessment_patch_id(String id, String body)
    {
        return client.request("PATCH", "/api/v1/assessments/{id}", WmpcClient.of("id", id), Map.of(), body);
    }

    /** DELETE /api/v1/assessments/{id} · operationId: assessment_delete_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object assessment_delete_id(String id)
    {
        return client.request("DELETE", "/api/v1/assessments/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** GET /api/v1/asset-assignments · operationId: assetAssignment_get_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object assetAssignment_get_()
    {
        return client.request("GET", "/api/v1/asset-assignments", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/asset-assignments · operationId: assetAssignment_post_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object assetAssignment_post_(String body)
    {
        return client.request("POST", "/api/v1/asset-assignments", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/asset-assignments/{id} · operationId: assetAssignment_get_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object assetAssignment_get_id(String id)
    {
        return client.request("GET", "/api/v1/asset-assignments/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** PATCH /api/v1/asset-assignments/{id} · operationId: assetAssignment_patch_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object assetAssignment_patch_id(String id, String body)
    {
        return client.request("PATCH", "/api/v1/asset-assignments/{id}", WmpcClient.of("id", id), Map.of(), body);
    }

    /** DELETE /api/v1/asset-assignments/{id} · operationId: assetAssignment_delete_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object assetAssignment_delete_id(String id)
    {
        return client.request("DELETE", "/api/v1/asset-assignments/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** POST /api/v1/asset-assignments/{id}/return · operationId: assetAssignment_post_id_return · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object assetAssignment_post_id_return(String id, String body)
    {
        return client.request("POST", "/api/v1/asset-assignments/{id}/return", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/asset-assignments/asset/{assetId}/current · operationId: assetAssignment_get_asset_assetId_current · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object assetAssignment_get_asset_assetId_current(String assetId)
    {
        return client.request("GET", "/api/v1/asset-assignments/asset/{assetId}/current", WmpcClient.of("assetId", assetId), Map.of(), null);
    }

    /** GET /api/v1/asset-audits · operationId: assetAudit_get_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object assetAudit_get_()
    {
        return client.request("GET", "/api/v1/asset-audits", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/asset-audits · operationId: assetAudit_post_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object assetAudit_post_(String body)
    {
        return client.request("POST", "/api/v1/asset-audits", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/asset-audits/{id} · operationId: assetAudit_get_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object assetAudit_get_id(String id)
    {
        return client.request("GET", "/api/v1/asset-audits/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** PATCH /api/v1/asset-audits/{id} · operationId: assetAudit_patch_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object assetAudit_patch_id(String id, String body)
    {
        return client.request("PATCH", "/api/v1/asset-audits/{id}", WmpcClient.of("id", id), Map.of(), body);
    }

    /** DELETE /api/v1/asset-audits/{id} · operationId: assetAudit_delete_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object assetAudit_delete_id(String id)
    {
        return client.request("DELETE", "/api/v1/asset-audits/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** POST /api/v1/asset-audits/{id}/close · operationId: assetAudit_post_id_close · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object assetAudit_post_id_close(String id, String body)
    {
        return client.request("POST", "/api/v1/asset-audits/{id}/close", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/asset-audits/asset/{assetId}/latest · operationId: assetAudit_get_asset_assetId_latest · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object assetAudit_get_asset_assetId_latest(String assetId)
    {
        return client.request("GET", "/api/v1/asset-audits/asset/{assetId}/latest", WmpcClient.of("assetId", assetId), Map.of(), null);
    }

    /** GET /api/v1/asset-depreciation · operationId: assetDepreciation_get_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object assetDepreciation_get_()
    {
        return client.request("GET", "/api/v1/asset-depreciation", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/asset-depreciation · operationId: assetDepreciation_post_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object assetDepreciation_post_(String body)
    {
        return client.request("POST", "/api/v1/asset-depreciation", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/asset-depreciation/{id} · operationId: assetDepreciation_get_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object assetDepreciation_get_id(String id)
    {
        return client.request("GET", "/api/v1/asset-depreciation/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** PATCH /api/v1/asset-depreciation/{id} · operationId: assetDepreciation_patch_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object assetDepreciation_patch_id(String id, String body)
    {
        return client.request("PATCH", "/api/v1/asset-depreciation/{id}", WmpcClient.of("id", id), Map.of(), body);
    }

    /** DELETE /api/v1/asset-depreciation/{id} · operationId: assetDepreciation_delete_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object assetDepreciation_delete_id(String id)
    {
        return client.request("DELETE", "/api/v1/asset-depreciation/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** GET /api/v1/asset-depreciation/asset/{assetId}/history · operationId: assetDepreciation_get_asset_assetId_history · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object assetDepreciation_get_asset_assetId_history(String assetId)
    {
        return client.request("GET", "/api/v1/asset-depreciation/asset/{assetId}/history", WmpcClient.of("assetId", assetId), Map.of(), null);
    }

    /** GET /api/v1/asset-depreciation/asset/{assetId}/period/{period} · operationId: assetDepreciation_get_asset_assetId_period_period · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object assetDepreciation_get_asset_assetId_period_period(String assetId, String period)
    {
        return client.request("GET", "/api/v1/asset-depreciation/asset/{assetId}/period/{period}", WmpcClient.of("assetId", assetId, "period", period), Map.of(), null);
    }

    /** GET /api/v1/asset-depreciation/asset/{assetId}/total · operationId: assetDepreciation_get_asset_assetId_total · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object assetDepreciation_get_asset_assetId_total(String assetId)
    {
        return client.request("GET", "/api/v1/asset-depreciation/asset/{assetId}/total", WmpcClient.of("assetId", assetId), Map.of(), null);
    }

    /** GET /api/v1/asset-maintenance · operationId: assetMaintenance_get_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object assetMaintenance_get_()
    {
        return client.request("GET", "/api/v1/asset-maintenance", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/asset-maintenance · operationId: assetMaintenance_post_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object assetMaintenance_post_(String body)
    {
        return client.request("POST", "/api/v1/asset-maintenance", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/asset-maintenance/{id} · operationId: assetMaintenance_get_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object assetMaintenance_get_id(String id)
    {
        return client.request("GET", "/api/v1/asset-maintenance/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** PATCH /api/v1/asset-maintenance/{id} · operationId: assetMaintenance_patch_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object assetMaintenance_patch_id(String id, String body)
    {
        return client.request("PATCH", "/api/v1/asset-maintenance/{id}", WmpcClient.of("id", id), Map.of(), body);
    }

    /** DELETE /api/v1/asset-maintenance/{id} · operationId: assetMaintenance_delete_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object assetMaintenance_delete_id(String id)
    {
        return client.request("DELETE", "/api/v1/asset-maintenance/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** POST /api/v1/asset-maintenance/{id}/complete · operationId: assetMaintenance_post_id_complete · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object assetMaintenance_post_id_complete(String id, String body)
    {
        return client.request("POST", "/api/v1/asset-maintenance/{id}/complete", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/asset-maintenance/{id}/start · operationId: assetMaintenance_post_id_start · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object assetMaintenance_post_id_start(String id, String body)
    {
        return client.request("POST", "/api/v1/asset-maintenance/{id}/start", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/asset-maintenance/overdue · operationId: assetMaintenance_get_overdue · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object assetMaintenance_get_overdue()
    {
        return client.request("GET", "/api/v1/asset-maintenance/overdue", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/asset-maintenance/upcoming · operationId: assetMaintenance_get_upcoming · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object assetMaintenance_get_upcoming()
    {
        return client.request("GET", "/api/v1/asset-maintenance/upcoming", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/assets · operationId: asset_get_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object asset_get_()
    {
        return client.request("GET", "/api/v1/assets", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/assets · operationId: asset_post_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object asset_post_(String body)
    {
        return client.request("POST", "/api/v1/assets", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/assets/{id} · operationId: asset_get_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object asset_get_id(String id)
    {
        return client.request("GET", "/api/v1/assets/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** PATCH /api/v1/assets/{id} · operationId: asset_patch_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object asset_patch_id(String id, String body)
    {
        return client.request("PATCH", "/api/v1/assets/{id}", WmpcClient.of("id", id), Map.of(), body);
    }

    /** DELETE /api/v1/assets/{id} · operationId: asset_delete_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object asset_delete_id(String id)
    {
        return client.request("DELETE", "/api/v1/assets/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** GET /api/v1/attack-predictions · operationId: attackPrediction_get_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object attackPrediction_get_()
    {
        return client.request("GET", "/api/v1/attack-predictions", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/attack-predictions · operationId: attackPrediction_post_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object attackPrediction_post_(String body)
    {
        return client.request("POST", "/api/v1/attack-predictions", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/attack-predictions/{id} · operationId: attackPrediction_get_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object attackPrediction_get_id(String id)
    {
        return client.request("GET", "/api/v1/attack-predictions/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** PATCH /api/v1/attack-predictions/{id} · operationId: attackPrediction_patch_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object attackPrediction_patch_id(String id, String body)
    {
        return client.request("PATCH", "/api/v1/attack-predictions/{id}", WmpcClient.of("id", id), Map.of(), body);
    }

    /** DELETE /api/v1/attack-predictions/{id} · operationId: attackPrediction_delete_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object attackPrediction_delete_id(String id)
    {
        return client.request("DELETE", "/api/v1/attack-predictions/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** POST /api/v1/attack-predictions/{id}/dismiss · operationId: attackPrediction_post_id_dismiss · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object attackPrediction_post_id_dismiss(String id, String body)
    {
        return client.request("POST", "/api/v1/attack-predictions/{id}/dismiss", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/attack-predictions/{id}/mitigate · operationId: attackPrediction_post_id_mitigate · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object attackPrediction_post_id_mitigate(String id, String body)
    {
        return client.request("POST", "/api/v1/attack-predictions/{id}/mitigate", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/attack-predictions/high-risk · operationId: attackPrediction_get_high_risk · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object attackPrediction_get_high_risk()
    {
        return client.request("GET", "/api/v1/attack-predictions/high-risk", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/attack-predictions/target/{targetEntityType}/{targetEntityId} · operationId: attackPrediction_get_target_targetEntityType_targetEntityId · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object attackPrediction_get_target_targetEntityType_targetEntityId(String targetEntityType, String targetEntityId)
    {
        return client.request("GET", "/api/v1/attack-predictions/target/{targetEntityType}/{targetEntityId}", WmpcClient.of("targetEntityType", targetEntityType, "targetEntityId", targetEntityId), Map.of(), null);
    }

    /** GET /api/v1/auctions · operationId: auction_listAuctions · public endpoint (no bearer token required) */
    public Object auction_listAuctions()
    {
        return client.request("GET", "/api/v1/auctions", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/auctions · operationId: auction_createAuction · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object auction_createAuction(String body)
    {
        return client.request("POST", "/api/v1/auctions", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/auctions/{id} · operationId: auction_getAuction · public endpoint (no bearer token required) */
    public Object auction_getAuction(String id)
    {
        return client.request("GET", "/api/v1/auctions/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** PATCH /api/v1/auctions/{id} · operationId: auction_updateAuction · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object auction_updateAuction(String id, String body)
    {
        return client.request("PATCH", "/api/v1/auctions/{id}", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/auctions/{id}/accept-fallback · operationId: auction_acceptFallbackOffer · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object auction_acceptFallbackOffer(String id, String body)
    {
        return client.request("POST", "/api/v1/auctions/{id}/accept-fallback", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/auctions/{id}/bids · operationId: auction_listAuctionBids · public endpoint (no bearer token required) */
    public Object auction_listAuctionBids(String id)
    {
        return client.request("GET", "/api/v1/auctions/{id}/bids", WmpcClient.of("id", id), Map.of(), null);
    }

    /** POST /api/v1/auctions/{id}/bids · operationId: auction_placeBid · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object auction_placeBid(String id, String body)
    {
        return client.request("POST", "/api/v1/auctions/{id}/bids", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/auctions/{id}/buy-now · operationId: auction_buyNow · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object auction_buyNow(String id, String body)
    {
        return client.request("POST", "/api/v1/auctions/{id}/buy-now", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/auctions/{id}/cancel · operationId: auction_cancelAuction · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object auction_cancelAuction(String id, String body)
    {
        return client.request("POST", "/api/v1/auctions/{id}/cancel", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/auctions/{id}/pay · operationId: auction_finalizeWinnerPurchase · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object auction_finalizeWinnerPurchase(String id, String body)
    {
        return client.request("POST", "/api/v1/auctions/{id}/pay", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/auctions/{id}/publish · operationId: auction_publishAuction · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object auction_publishAuction(String id, String body)
    {
        return client.request("POST", "/api/v1/auctions/{id}/publish", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/auctions/{id}/vendor-bids · operationId: auction_vendorBidHistory · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object auction_vendorBidHistory(String id)
    {
        return client.request("GET", "/api/v1/auctions/{id}/vendor-bids", WmpcClient.of("id", id), Map.of(), null);
    }

    /** POST /api/v1/auctions/{id}/watch · operationId: auction_watchAuction · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object auction_watchAuction(String id, String body)
    {
        return client.request("POST", "/api/v1/auctions/{id}/watch", WmpcClient.of("id", id), Map.of(), body);
    }

    /** DELETE /api/v1/auctions/{id}/watch · operationId: auction_unwatchAuction · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object auction_unwatchAuction(String id)
    {
        return client.request("DELETE", "/api/v1/auctions/{id}/watch", WmpcClient.of("id", id), Map.of(), null);
    }

    /** GET /api/v1/auctions/me/auctions · operationId: auction_listMyAuctions · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object auction_listMyAuctions()
    {
        return client.request("GET", "/api/v1/auctions/me/auctions", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/auctions/me/bids · operationId: auction_listMyBids · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object auction_listMyBids()
    {
        return client.request("GET", "/api/v1/auctions/me/bids", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/auctions/product/{productId} · operationId: auction_getAuctionForProduct · public endpoint (no bearer token required) */
    public Object auction_getAuctionForProduct(String productId)
    {
        return client.request("GET", "/api/v1/auctions/product/{productId}", WmpcClient.of("productId", productId), Map.of(), null);
    }

    /** GET /api/v1/audit-logs · operationId: auditLog_get_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object auditLog_get_()
    {
        return client.request("GET", "/api/v1/audit-logs", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/audit-logs · operationId: auditLog_post_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object auditLog_post_(String body)
    {
        return client.request("POST", "/api/v1/audit-logs", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/audit-logs/{id} · operationId: auditLog_get_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object auditLog_get_id(String id)
    {
        return client.request("GET", "/api/v1/audit-logs/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** GET /api/v1/audit-logs/entity/{entityType}/{entityId} · operationId: auditLog_get_entity_entityType_entityId · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object auditLog_get_entity_entityType_entityId(String entityType, String entityId)
    {
        return client.request("GET", "/api/v1/audit-logs/entity/{entityType}/{entityId}", WmpcClient.of("entityType", entityType, "entityId", entityId), Map.of(), null);
    }

    /** GET /api/v1/audit-logs/recent · operationId: auditLog_get_recent · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object auditLog_get_recent()
    {
        return client.request("GET", "/api/v1/audit-logs/recent", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/audit-logs/summary/action · operationId: auditLog_get_summary_action · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object auditLog_get_summary_action()
    {
        return client.request("GET", "/api/v1/audit-logs/summary/action", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/audit-logs/summary/entity · operationId: auditLog_get_summary_entity · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object auditLog_get_summary_entity()
    {
        return client.request("GET", "/api/v1/audit-logs/summary/entity", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/audit-logs/user/{userId} · operationId: auditLog_get_user_userId · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object auditLog_get_user_userId(String userId)
    {
        return client.request("GET", "/api/v1/audit-logs/user/{userId}", WmpcClient.of("userId", userId), Map.of(), null);
    }

    /** POST /api/v1/auth/2fa/verify · operationId: auth_loginWithTwoFactor · public endpoint (no bearer token required) */
    public Object auth_loginWithTwoFactor(String body)
    {
        return client.request("POST", "/api/v1/auth/2fa/verify", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/auth/forgot-password · operationId: auth_requestPasswordReset · public endpoint (no bearer token required) */
    public Object auth_requestPasswordReset(String body)
    {
        return client.request("POST", "/api/v1/auth/forgot-password", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/auth/login · operationId: auth_login · public endpoint (no bearer token required) */
    public Object auth_login(String body)
    {
        return client.request("POST", "/api/v1/auth/login", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/auth/logout · operationId: auth_logout · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object auth_logout(String body)
    {
        return client.request("POST", "/api/v1/auth/logout", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/auth/oauth/{provider}/callback · operationId: auth_oauthCallback · public endpoint (no bearer token required) */
    public Object auth_oauthCallback(String provider)
    {
        return client.request("GET", "/api/v1/auth/oauth/{provider}/callback", WmpcClient.of("provider", provider), Map.of(), null);
    }

    /** POST /api/v1/auth/oauth/{provider}/callback · operationId: auth_oauthCallback_2 · public endpoint (no bearer token required) */
    public Object auth_oauthCallback_2(String provider, String body)
    {
        return client.request("POST", "/api/v1/auth/oauth/{provider}/callback", WmpcClient.of("provider", provider), Map.of(), body);
    }

    /** POST /api/v1/auth/oauth/{provider}/link/start · operationId: auth_startOauthLink · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object auth_startOauthLink(String provider, String body)
    {
        return client.request("POST", "/api/v1/auth/oauth/{provider}/link/start", WmpcClient.of("provider", provider), Map.of(), body);
    }

    /** GET /api/v1/auth/oauth/{provider}/start · operationId: auth_startOauth · public endpoint (no bearer token required) */
    public Object auth_startOauth(String provider)
    {
        return client.request("GET", "/api/v1/auth/oauth/{provider}/start", WmpcClient.of("provider", provider), Map.of(), null);
    }

    /** POST /api/v1/auth/oauth/exchange · operationId: auth_exchangeOauthCode · public endpoint (no bearer token required) */
    public Object auth_exchangeOauthCode(String body)
    {
        return client.request("POST", "/api/v1/auth/oauth/exchange", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/auth/providers · operationId: auth_publicProviderConfig · public endpoint (no bearer token required) */
    public Object auth_publicProviderConfig()
    {
        return client.request("GET", "/api/v1/auth/providers", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/auth/refresh-token · operationId: auth_refreshToken · public endpoint (no bearer token required) */
    public Object auth_refreshToken(String body)
    {
        return client.request("POST", "/api/v1/auth/refresh-token", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/auth/register · operationId: auth_register · public endpoint (no bearer token required) */
    public Object auth_register(String body)
    {
        return client.request("POST", "/api/v1/auth/register", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/auth/reset-password · operationId: auth_resetPassword · public endpoint (no bearer token required) */
    public Object auth_resetPassword(String body)
    {
        return client.request("POST", "/api/v1/auth/reset-password", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/auth/verify-email · operationId: auth_verifyEmail · public endpoint (no bearer token required) */
    public Object auth_verifyEmail(String body)
    {
        return client.request("POST", "/api/v1/auth/verify-email", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/auth/verify-email/change-email · operationId: auth_changeVerificationEmail · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object auth_changeVerificationEmail(String body)
    {
        return client.request("POST", "/api/v1/auth/verify-email/change-email", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/auth/verify-email/resend · operationId: auth_resendVerification · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object auth_resendVerification(String body)
    {
        return client.request("POST", "/api/v1/auth/verify-email/resend", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/automotive/documents · operationId: automotive_get_documents · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object automotive_get_documents()
    {
        return client.request("GET", "/api/v1/automotive/documents", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/automotive/documents · operationId: automotive_post_documents · public endpoint (no bearer token required) */
    public Object automotive_post_documents(String body)
    {
        return client.request("POST", "/api/v1/automotive/documents", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/automotive/documents/{id}/download · operationId: automotive_get_documents_id_download · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object automotive_get_documents_id_download(String id)
    {
        return client.request("GET", "/api/v1/automotive/documents/{id}/download", WmpcClient.of("id", id), Map.of(), null);
    }

    /** GET /api/v1/automotive/home · operationId: automotive_get_home · public endpoint (no bearer token required) */
    public Object automotive_get_home()
    {
        return client.request("GET", "/api/v1/automotive/home", Map.of(), Map.of(), null);
    }

    /** PATCH /api/v1/automotive/inquiries/{id} · operationId: automotive_patch_inquiries_id · public endpoint (no bearer token required) */
    public Object automotive_patch_inquiries_id(String id, String body)
    {
        return client.request("PATCH", "/api/v1/automotive/inquiries/{id}", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/automotive/me/inquiries · operationId: automotive_get_me_inquiries · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object automotive_get_me_inquiries()
    {
        return client.request("GET", "/api/v1/automotive/me/inquiries", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/automotive/me/orders · operationId: automotive_get_me_orders · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object automotive_get_me_orders()
    {
        return client.request("GET", "/api/v1/automotive/me/orders", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/automotive/orders/{id}/{action} · operationId: automotive_post_orders_id_action · public endpoint (no bearer token required) */
    public Object automotive_post_orders_id_action(String id, String action, String body)
    {
        return client.request("POST", "/api/v1/automotive/orders/{id}/{action}", WmpcClient.of("id", id, "action", action), Map.of(), body);
    }

    /** POST /api/v1/automotive/orders/{id}/review · operationId: automotive_post_orders_id_review · public endpoint (no bearer token required) */
    public Object automotive_post_orders_id_review(String id, String body)
    {
        return client.request("POST", "/api/v1/automotive/orders/{id}/review", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/automotive/seller · operationId: automotive_get_seller · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object automotive_get_seller()
    {
        return client.request("GET", "/api/v1/automotive/seller", Map.of(), Map.of(), null);
    }

    /** PUT /api/v1/automotive/seller · operationId: automotive_put_seller · public endpoint (no bearer token required) */
    public Object automotive_put_seller(String body)
    {
        return client.request("PUT", "/api/v1/automotive/seller", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/automotive/seller/inquiries · operationId: automotive_get_seller_inquiries · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object automotive_get_seller_inquiries()
    {
        return client.request("GET", "/api/v1/automotive/seller/inquiries", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/automotive/seller/orders · operationId: automotive_get_seller_orders · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object automotive_get_seller_orders()
    {
        return client.request("GET", "/api/v1/automotive/seller/orders", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/automotive/seller/photos · operationId: automotive_post_seller_photos · public endpoint (no bearer token required) */
    public Object automotive_post_seller_photos(String body)
    {
        return client.request("POST", "/api/v1/automotive/seller/photos", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/automotive/seller/vehicles · operationId: automotive_get_seller_vehicles · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object automotive_get_seller_vehicles()
    {
        return client.request("GET", "/api/v1/automotive/seller/vehicles", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/automotive/seller/vehicles · operationId: automotive_post_seller_vehicles · public endpoint (no bearer token required) */
    public Object automotive_post_seller_vehicles(String body)
    {
        return client.request("POST", "/api/v1/automotive/seller/vehicles", Map.of(), Map.of(), body);
    }

    /** PUT /api/v1/automotive/seller/vehicles/{id} · operationId: automotive_put_seller_vehicles_id · public endpoint (no bearer token required) */
    public Object automotive_put_seller_vehicles_id(String id, String body)
    {
        return client.request("PUT", "/api/v1/automotive/seller/vehicles/{id}", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/automotive/seller/vehicles/{id}/{action} · operationId: automotive_post_seller_vehicles_id_action · public endpoint (no bearer token required) */
    public Object automotive_post_seller_vehicles_id_action(String id, String action, String body)
    {
        return client.request("POST", "/api/v1/automotive/seller/vehicles/{id}/{action}", WmpcClient.of("id", id, "action", action), Map.of(), body);
    }

    /** GET /api/v1/automotive/vehicles · operationId: automotive_get_vehicles · public endpoint (no bearer token required) */
    public Object automotive_get_vehicles()
    {
        return client.request("GET", "/api/v1/automotive/vehicles", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/automotive/vehicles/{id}/inquiries · operationId: automotive_post_vehicles_id_inquiries · public endpoint (no bearer token required) */
    public Object automotive_post_vehicles_id_inquiries(String id, String body)
    {
        return client.request("POST", "/api/v1/automotive/vehicles/{id}/inquiries", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/automotive/vehicles/{id}/orders · operationId: automotive_post_vehicles_id_orders · public endpoint (no bearer token required) */
    public Object automotive_post_vehicles_id_orders(String id, String body)
    {
        return client.request("POST", "/api/v1/automotive/vehicles/{id}/orders", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/automotive/vehicles/{id}/report · operationId: automotive_post_vehicles_id_report · public endpoint (no bearer token required) */
    public Object automotive_post_vehicles_id_report(String id, String body)
    {
        return client.request("POST", "/api/v1/automotive/vehicles/{id}/report", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/automotive/vehicles/{slug} · operationId: automotive_get_vehicles_slug · public endpoint (no bearer token required) */
    public Object automotive_get_vehicles_slug(String slug)
    {
        return client.request("GET", "/api/v1/automotive/vehicles/{slug}", WmpcClient.of("slug", slug), Map.of(), null);
    }

    /** GET /api/v1/b2b-accounts · operationId: b2bAccount_get_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object b2bAccount_get_()
    {
        return client.request("GET", "/api/v1/b2b-accounts", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/b2b-accounts · operationId: b2bAccount_post_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object b2bAccount_post_(String body)
    {
        return client.request("POST", "/api/v1/b2b-accounts", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/b2b-accounts/{id} · operationId: b2bAccount_get_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object b2bAccount_get_id(String id)
    {
        return client.request("GET", "/api/v1/b2b-accounts/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** PATCH /api/v1/b2b-accounts/{id} · operationId: b2bAccount_patch_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object b2bAccount_patch_id(String id, String body)
    {
        return client.request("PATCH", "/api/v1/b2b-accounts/{id}", WmpcClient.of("id", id), Map.of(), body);
    }

    /** DELETE /api/v1/b2b-accounts/{id} · operationId: b2bAccount_delete_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object b2bAccount_delete_id(String id)
    {
        return client.request("DELETE", "/api/v1/b2b-accounts/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** POST /api/v1/b2b-accounts/{id}/approve · operationId: b2bAccount_post_id_approve · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object b2bAccount_post_id_approve(String id, String body)
    {
        return client.request("POST", "/api/v1/b2b-accounts/{id}/approve", WmpcClient.of("id", id), Map.of(), body);
    }

    /** PATCH /api/v1/b2b-accounts/{id}/credit-limit · operationId: b2bAccount_patch_id_credit_limit · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object b2bAccount_patch_id_credit_limit(String id, String body)
    {
        return client.request("PATCH", "/api/v1/b2b-accounts/{id}/credit-limit", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/b2b-accounts/{id}/suspend · operationId: b2bAccount_post_id_suspend · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object b2bAccount_post_id_suspend(String id, String body)
    {
        return client.request("POST", "/api/v1/b2b-accounts/{id}/suspend", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/b2b-accounts/owner/{ownerId} · operationId: b2bAccount_get_owner_ownerId · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object b2bAccount_get_owner_ownerId(String ownerId)
    {
        return client.request("GET", "/api/v1/b2b-accounts/owner/{ownerId}", WmpcClient.of("ownerId", ownerId), Map.of(), null);
    }

    /** GET /api/v1/b2b-accounts/reg-number/{regNumber} · operationId: b2bAccount_get_reg_number_regNumber · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object b2bAccount_get_reg_number_regNumber(String regNumber)
    {
        return client.request("GET", "/api/v1/b2b-accounts/reg-number/{regNumber}", WmpcClient.of("regNumber", regNumber), Map.of(), null);
    }

    /** GET /api/v1/b2b-quotes · operationId: b2bQuote_get_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object b2bQuote_get_()
    {
        return client.request("GET", "/api/v1/b2b-quotes", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/b2b-quotes · operationId: b2bQuote_post_ · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object b2bQuote_post_(String body)
    {
        return client.request("POST", "/api/v1/b2b-quotes", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/b2b-quotes/{id} · operationId: b2bQuote_get_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object b2bQuote_get_id(String id)
    {
        return client.request("GET", "/api/v1/b2b-quotes/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** PATCH /api/v1/b2b-quotes/{id} · operationId: b2bQuote_patch_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object b2bQuote_patch_id(String id, String body)
    {
        return client.request("PATCH", "/api/v1/b2b-quotes/{id}", WmpcClient.of("id", id), Map.of(), body);
    }

    /** DELETE /api/v1/b2b-quotes/{id} · operationId: b2bQuote_delete_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object b2bQuote_delete_id(String id)
    {
        return client.request("DELETE", "/api/v1/b2b-quotes/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** POST /api/v1/b2b-quotes/{id}/accept · operationId: b2bQuote_post_id_accept · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object b2bQuote_post_id_accept(String id, String body)
    {
        return client.request("POST", "/api/v1/b2b-quotes/{id}/accept", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/b2b-quotes/{id}/reject · operationId: b2bQuote_post_id_reject · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object b2bQuote_post_id_reject(String id, String body)
    {
        return client.request("POST", "/api/v1/b2b-quotes/{id}/reject", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/b2b-quotes/{id}/send · operationId: b2bQuote_post_id_send · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object b2bQuote_post_id_send(String id, String body)
    {
        return client.request("POST", "/api/v1/b2b-quotes/{id}/send", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/b2b-quotes/account/{accountId} · operationId: b2bQuote_get_account_accountId · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object b2bQuote_get_account_accountId(String accountId)
    {
        return client.request("GET", "/api/v1/b2b-quotes/account/{accountId}", WmpcClient.of("accountId", accountId), Map.of(), null);
    }

    /** GET /api/v1/b2b-quotes/expired · operationId: b2bQuote_get_expired · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object b2bQuote_get_expired()
    {
        return client.request("GET", "/api/v1/b2b-quotes/expired", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/b2b-quotes/needing-follow-up · operationId: b2bQuote_get_needing_follow_up · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object b2bQuote_get_needing_follow_up()
    {
        return client.request("GET", "/api/v1/b2b-quotes/needing-follow-up", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/b2b-quotes/number/{quoteNumber} · operationId: b2bQuote_get_number_quoteNumber · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object b2bQuote_get_number_quoteNumber(String quoteNumber)
    {
        return client.request("GET", "/api/v1/b2b-quotes/number/{quoteNumber}", WmpcClient.of("quoteNumber", quoteNumber), Map.of(), null);
    }

    /** GET /api/v1/b2b-quotes/vendor/{vendorId} · operationId: b2bQuote_get_vendor_vendorId · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object b2bQuote_get_vendor_vendorId(String vendorId)
    {
        return client.request("GET", "/api/v1/b2b-quotes/vendor/{vendorId}", WmpcClient.of("vendorId", vendorId), Map.of(), null);
    }

    /** GET /api/v1/b2b/accounts · operationId: b2b_listAccts · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object b2b_listAccts()
    {
        return client.request("GET", "/api/v1/b2b/accounts", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/b2b/accounts · operationId: b2b_createAcct · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object b2b_createAcct(String body)
    {
        return client.request("POST", "/api/v1/b2b/accounts", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/b2b/accounts/{accountId}/purchase-orders · operationId: b2b_createPO · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object b2b_createPO(String accountId, String body)
    {
        return client.request("POST", "/api/v1/b2b/accounts/{accountId}/purchase-orders", WmpcClient.of("accountId", accountId), Map.of(), body);
    }

    /** PUT /api/v1/b2b/accounts/{id}/approve · operationId: b2b_approveAcct · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object b2b_approveAcct(String id, String body)
    {
        return client.request("PUT", "/api/v1/b2b/accounts/{id}/approve", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/b2b/purchase-orders · operationId: b2b_listPOs · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object b2b_listPOs()
    {
        return client.request("GET", "/api/v1/b2b/purchase-orders", Map.of(), Map.of(), null);
    }

    /** PUT /api/v1/b2b/purchase-orders/{id} · operationId: b2b_updatePO · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object b2b_updatePO(String id, String body)
    {
        return client.request("PUT", "/api/v1/b2b/purchase-orders/{id}", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/b2b/teams · operationId: b2b_listTeams · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object b2b_listTeams()
    {
        return client.request("GET", "/api/v1/b2b/teams", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/b2b/teams · operationId: b2b_createTeam · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object b2b_createTeam(String body)
    {
        return client.request("POST", "/api/v1/b2b/teams", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/backup/dr-plans · operationId: backupRecovery_createDrPlan · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object backupRecovery_createDrPlan(String body)
    {
        return client.request("POST", "/api/v1/backup/dr-plans", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/backup/failover · operationId: backupRecovery_failover · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object backupRecovery_failover(String body)
    {
        return client.request("POST", "/api/v1/backup/failover", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/backup/ha-status · operationId: backupRecovery_listHa · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object backupRecovery_listHa()
    {
        return client.request("GET", "/api/v1/backup/ha-status", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/backup/records · operationId: backupRecovery_listBackups · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object backupRecovery_listBackups()
    {
        return client.request("GET", "/api/v1/backup/records", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/backup/records · operationId: backupRecovery_createBackup · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object backupRecovery_createBackup(String body)
    {
        return client.request("POST", "/api/v1/backup/records", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/backup/records/{id}/test-restore · operationId: backupRecovery_testRestore · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object backupRecovery_testRestore(String id, String body)
    {
        return client.request("POST", "/api/v1/backup/records/{id}/test-restore", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/barcode-studio/admin/policy · operationId: barcodeStudio_getPolicy · public endpoint (no bearer token required) */
    public Object barcodeStudio_getPolicy()
    {
        return client.request("GET", "/api/v1/barcode-studio/admin/policy", Map.of(), Map.of(), null);
    }

    /** PUT /api/v1/barcode-studio/admin/policy · operationId: barcodeStudio_putPolicy · public endpoint (no bearer token required) */
    public Object barcodeStudio_putPolicy(String body)
    {
        return client.request("PUT", "/api/v1/barcode-studio/admin/policy", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/barcode-studio/barcodes/generate · operationId: barcodeStudio_generateBarcodeHandler · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object barcodeStudio_generateBarcodeHandler(String body)
    {
        return client.request("POST", "/api/v1/barcode-studio/barcodes/generate", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/barcode-studio/barcodes/validate · operationId: barcodeStudio_validateBarcode · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object barcodeStudio_validateBarcode(String body)
    {
        return client.request("POST", "/api/v1/barcode-studio/barcodes/validate", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/barcode-studio/bulk/jobs · operationId: barcodeStudio_listBulkJobsHandler · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object barcodeStudio_listBulkJobsHandler()
    {
        return client.request("GET", "/api/v1/barcode-studio/bulk/jobs", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/barcode-studio/bulk/jobs · operationId: barcodeStudio_createBulkJob · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object barcodeStudio_createBulkJob(String body)
    {
        return client.request("POST", "/api/v1/barcode-studio/bulk/jobs", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/barcode-studio/bulk/jobs/{id} · operationId: barcodeStudio_getBulkJobHandler · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object barcodeStudio_getBulkJobHandler(String id)
    {
        return client.request("GET", "/api/v1/barcode-studio/bulk/jobs/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** POST /api/v1/barcode-studio/bulk/jobs/{id}/process · operationId: barcodeStudio_processBulkJobHandler · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object barcodeStudio_processBulkJobHandler(String id, String body)
    {
        return client.request("POST", "/api/v1/barcode-studio/bulk/jobs/{id}/process", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/barcode-studio/bulk/preview · operationId: barcodeStudio_bulkPreview · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object barcodeStudio_bulkPreview(String body)
    {
        return client.request("POST", "/api/v1/barcode-studio/bulk/preview", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/barcode-studio/business-cards/render · operationId: barcodeStudio_renderBusinessCard · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object barcodeStudio_renderBusinessCard(String body)
    {
        return client.request("POST", "/api/v1/barcode-studio/business-cards/render", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/barcode-studio/history · operationId: barcodeStudio_history · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object barcodeStudio_history()
    {
        return client.request("GET", "/api/v1/barcode-studio/history", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/barcode-studio/labels/render · operationId: barcodeStudio_renderLabel · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object barcodeStudio_renderLabel(String body)
    {
        return client.request("POST", "/api/v1/barcode-studio/labels/render", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/barcode-studio/profile · operationId: barcodeStudio_studioProfile · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object barcodeStudio_studioProfile()
    {
        return client.request("GET", "/api/v1/barcode-studio/profile", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/barcode-studio/qr/generate · operationId: barcodeStudio_generateQrHandler · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object barcodeStudio_generateQrHandler(String body)
    {
        return client.request("POST", "/api/v1/barcode-studio/qr/generate", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/barcode-studio/shipping/label · operationId: barcodeStudio_createShippingLabel · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object barcodeStudio_createShippingLabel(String body)
    {
        return client.request("POST", "/api/v1/barcode-studio/shipping/label", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/barcode-studio/shipping/orders · operationId: barcodeStudio_shippingOrders · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object barcodeStudio_shippingOrders()
    {
        return client.request("GET", "/api/v1/barcode-studio/shipping/orders", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/barcode-studio/symbologies · operationId: barcodeStudio_symbologies · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object barcodeStudio_symbologies()
    {
        return client.request("GET", "/api/v1/barcode-studio/symbologies", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/barcode-studio/templates · operationId: barcodeStudio_templates · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object barcodeStudio_templates()
    {
        return client.request("GET", "/api/v1/barcode-studio/templates", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/barcode-studio/templates · operationId: barcodeStudio_createTemplate · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object barcodeStudio_createTemplate(String body)
    {
        return client.request("POST", "/api/v1/barcode-studio/templates", Map.of(), Map.of(), body);
    }

    /** DELETE /api/v1/barcode-studio/templates/{id} · operationId: barcodeStudio_deleteTemplateHandler · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object barcodeStudio_deleteTemplateHandler(String id)
    {
        return client.request("DELETE", "/api/v1/barcode-studio/templates/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** GET /api/v1/bi/executive-summary · operationId: biReporting_executiveSummary · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object biReporting_executiveSummary()
    {
        return client.request("GET", "/api/v1/bi/executive-summary", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/bi/marketplace-health · operationId: biReporting_marketplaceHealth · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object biReporting_marketplaceHealth(String body)
    {
        return client.request("POST", "/api/v1/bi/marketplace-health", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/bi/reports · operationId: biReporting_listReports · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object biReporting_listReports()
    {
        return client.request("GET", "/api/v1/bi/reports", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/bi/reports · operationId: biReporting_createReport · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object biReporting_createReport(String body)
    {
        return client.request("POST", "/api/v1/bi/reports", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/bi/revenue-forecast · operationId: biReporting_revenueForecast · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object biReporting_revenueForecast()
    {
        return client.request("GET", "/api/v1/bi/revenue-forecast", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/bi/scheduled · operationId: biReporting_scheduledReports · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object biReporting_scheduledReports()
    {
        return client.request("GET", "/api/v1/bi/scheduled", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/bi/scheduled · operationId: biReporting_createScheduled · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object biReporting_createScheduled(String body)
    {
        return client.request("POST", "/api/v1/bi/scheduled", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/blog/admin/media · operationId: blog_uploadCoverImage · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object blog_uploadCoverImage(String body)
    {
        return client.request("POST", "/api/v1/blog/admin/media", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/blog/admin/posts · operationId: blog_adminListPosts · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object blog_adminListPosts()
    {
        return client.request("GET", "/api/v1/blog/admin/posts", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/blog/admin/posts/{slug} · operationId: blog_adminGetPost · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object blog_adminGetPost(String slug)
    {
        return client.request("GET", "/api/v1/blog/admin/posts/{slug}", WmpcClient.of("slug", slug), Map.of(), null);
    }

    /** GET /api/v1/blog/categories · operationId: blog_listCategories · public endpoint (no bearer token required) */
    public Object blog_listCategories()
    {
        return client.request("GET", "/api/v1/blog/categories", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/blog/categories · operationId: blog_createCategory · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object blog_createCategory(String body)
    {
        return client.request("POST", "/api/v1/blog/categories", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/blog/posts · operationId: blog_listPosts · public endpoint (no bearer token required) */
    public Object blog_listPosts()
    {
        return client.request("GET", "/api/v1/blog/posts", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/blog/posts · operationId: blog_createPost · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object blog_createPost(String body)
    {
        return client.request("POST", "/api/v1/blog/posts", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/blog/posts/{slug} · operationId: blog_getPost · public endpoint (no bearer token required) */
    public Object blog_getPost(String slug)
    {
        return client.request("GET", "/api/v1/blog/posts/{slug}", WmpcClient.of("slug", slug), Map.of(), null);
    }

    /** PUT /api/v1/blog/posts/{slug} · operationId: blog_updatePost · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object blog_updatePost(String slug, String body)
    {
        return client.request("PUT", "/api/v1/blog/posts/{slug}", WmpcClient.of("slug", slug), Map.of(), body);
    }

    /** GET /api/v1/builder/catalog · operationId: visualBuilder_vendorCatalog · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object visualBuilder_vendorCatalog()
    {
        return client.request("GET", "/api/v1/builder/catalog", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/builder/chrome · operationId: visualBuilder_renderChrome · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object visualBuilder_renderChrome()
    {
        return client.request("GET", "/api/v1/builder/chrome", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/builder/components · operationId: visualBuilder_listComponents · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object visualBuilder_listComponents()
    {
        return client.request("GET", "/api/v1/builder/components", Map.of(), Map.of(), null);
    }

    /** PUT /api/v1/builder/components · operationId: visualBuilder_saveComponent · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object visualBuilder_saveComponent(String body)
    {
        return client.request("PUT", "/api/v1/builder/components", Map.of(), Map.of(), body);
    }

    /** DELETE /api/v1/builder/components/{id} · operationId: visualBuilder_deleteComponent · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object visualBuilder_deleteComponent(String id)
    {
        return client.request("DELETE", "/api/v1/builder/components/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** GET /api/v1/builder/documents · operationId: visualBuilder_listDocuments · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object visualBuilder_listDocuments()
    {
        return client.request("GET", "/api/v1/builder/documents", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/builder/documents · operationId: visualBuilder_createDocument · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object visualBuilder_createDocument(String body)
    {
        return client.request("POST", "/api/v1/builder/documents", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/builder/documents/{id} · operationId: visualBuilder_getDocument · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object visualBuilder_getDocument(String id)
    {
        return client.request("GET", "/api/v1/builder/documents/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** PUT /api/v1/builder/documents/{id} · operationId: visualBuilder_saveDraft · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object visualBuilder_saveDraft(String id, String body)
    {
        return client.request("PUT", "/api/v1/builder/documents/{id}", WmpcClient.of("id", id), Map.of(), body);
    }

    /** DELETE /api/v1/builder/documents/{id} · operationId: visualBuilder_deleteDocument · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object visualBuilder_deleteDocument(String id)
    {
        return client.request("DELETE", "/api/v1/builder/documents/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** GET /api/v1/builder/documents/{id}/export · operationId: visualBuilder_exportDocument · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object visualBuilder_exportDocument(String id)
    {
        return client.request("GET", "/api/v1/builder/documents/{id}/export", WmpcClient.of("id", id), Map.of(), null);
    }

    /** GET /api/v1/builder/documents/{id}/preview · operationId: visualBuilder_previewDocument · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object visualBuilder_previewDocument(String id)
    {
        return client.request("GET", "/api/v1/builder/documents/{id}/preview", WmpcClient.of("id", id), Map.of(), null);
    }

    /** POST /api/v1/builder/documents/{id}/publish · operationId: visualBuilder_publishDocument · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object visualBuilder_publishDocument(String id, String body)
    {
        return client.request("POST", "/api/v1/builder/documents/{id}/publish", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/builder/documents/{id}/unpublish · operationId: visualBuilder_unpublishDocument · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object visualBuilder_unpublishDocument(String id, String body)
    {
        return client.request("POST", "/api/v1/builder/documents/{id}/unpublish", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/builder/documents/{id}/validate · operationId: visualBuilder_validateDraft · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object visualBuilder_validateDraft(String id, String body)
    {
        return client.request("POST", "/api/v1/builder/documents/{id}/validate", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/builder/documents/{id}/versions · operationId: visualBuilder_listVersions · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object visualBuilder_listVersions(String id)
    {
        return client.request("GET", "/api/v1/builder/documents/{id}/versions", WmpcClient.of("id", id), Map.of(), null);
    }

    /** POST /api/v1/builder/documents/{id}/versions/{versionId}/restore · operationId: visualBuilder_restoreVersion · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object visualBuilder_restoreVersion(String id, String versionId, String body)
    {
        return client.request("POST", "/api/v1/builder/documents/{id}/versions/{versionId}/restore", WmpcClient.of("id", id, "versionId", versionId), Map.of(), body);
    }

    /** POST /api/v1/builder/documents/import · operationId: visualBuilder_importDocument · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object visualBuilder_importDocument(String body)
    {
        return client.request("POST", "/api/v1/builder/documents/import", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/builder/experiments · operationId: visualBuilder_listExperiments · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object visualBuilder_listExperiments()
    {
        return client.request("GET", "/api/v1/builder/experiments", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/builder/experiments · operationId: visualBuilder_createExperiment · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object visualBuilder_createExperiment(String body)
    {
        return client.request("POST", "/api/v1/builder/experiments", Map.of(), Map.of(), body);
    }

    /** PATCH /api/v1/builder/experiments/{id} · operationId: visualBuilder_setExperimentStatus · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object visualBuilder_setExperimentStatus(String id, String body)
    {
        return client.request("PATCH", "/api/v1/builder/experiments/{id}", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/builder/experiments/{id}/convert · operationId: visualBuilder_recordConversion · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object visualBuilder_recordConversion(String id, String body)
    {
        return client.request("POST", "/api/v1/builder/experiments/{id}/convert", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/builder/forms · operationId: visualBuilder_listForms · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object visualBuilder_listForms()
    {
        return client.request("GET", "/api/v1/builder/forms", Map.of(), Map.of(), null);
    }

    /** PUT /api/v1/builder/forms · operationId: visualBuilder_saveForm · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object visualBuilder_saveForm(String body)
    {
        return client.request("PUT", "/api/v1/builder/forms", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/builder/forms/{id}/submissions · operationId: visualBuilder_formSubmissions · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object visualBuilder_formSubmissions(String id)
    {
        return client.request("GET", "/api/v1/builder/forms/{id}/submissions", WmpcClient.of("id", id), Map.of(), null);
    }

    /** POST /api/v1/builder/forms/{id}/submit · operationId: visualBuilder_submitPublicForm · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object visualBuilder_submitPublicForm(String id, String body)
    {
        return client.request("POST", "/api/v1/builder/forms/{id}/submit", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/builder/media · operationId: visualBuilder_listMedia · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object visualBuilder_listMedia()
    {
        return client.request("GET", "/api/v1/builder/media", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/builder/media · operationId: visualBuilder_uploadMedia · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object visualBuilder_uploadMedia(String body)
    {
        return client.request("POST", "/api/v1/builder/media", Map.of(), Map.of(), body);
    }

    /** PATCH /api/v1/builder/media/{id} · operationId: visualBuilder_updateMedia · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object visualBuilder_updateMedia(String id, String body)
    {
        return client.request("PATCH", "/api/v1/builder/media/{id}", WmpcClient.of("id", id), Map.of(), body);
    }

    /** DELETE /api/v1/builder/media/{id} · operationId: visualBuilder_deleteMedia · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object visualBuilder_deleteMedia(String id)
    {
        return client.request("DELETE", "/api/v1/builder/media/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** GET /api/v1/builder/media/folders · operationId: visualBuilder_listMediaFolders · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object visualBuilder_listMediaFolders()
    {
        return client.request("GET", "/api/v1/builder/media/folders", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/builder/newsletter/subscribe · operationId: visualBuilder_subscribeNewsletter · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object visualBuilder_subscribeNewsletter(String body)
    {
        return client.request("POST", "/api/v1/builder/newsletter/subscribe", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/builder/popups · operationId: visualBuilder_listPopups · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object visualBuilder_listPopups()
    {
        return client.request("GET", "/api/v1/builder/popups", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/builder/render · operationId: visualBuilder_renderPublished · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object visualBuilder_renderPublished()
    {
        return client.request("GET", "/api/v1/builder/render", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/builder/theme · operationId: visualBuilder_getTheme · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object visualBuilder_getTheme()
    {
        return client.request("GET", "/api/v1/builder/theme", Map.of(), Map.of(), null);
    }

    /** PUT /api/v1/builder/theme · operationId: visualBuilder_saveTheme · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object visualBuilder_saveTheme(String body)
    {
        return client.request("PUT", "/api/v1/builder/theme", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/builder/widgets · operationId: visualBuilder_widgetCatalog · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object visualBuilder_widgetCatalog()
    {
        return client.request("GET", "/api/v1/builder/widgets", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/bundles · operationId: bundle_listBundles · public endpoint (no bearer token required) */
    public Object bundle_listBundles()
    {
        return client.request("GET", "/api/v1/bundles", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/bundles · operationId: bundle_createBundle · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object bundle_createBundle(String body)
    {
        return client.request("POST", "/api/v1/bundles", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/business-rules/rules · operationId: businessRule_listRules · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object businessRule_listRules()
    {
        return client.request("GET", "/api/v1/business-rules/rules", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/business-rules/rules · operationId: businessRule_createRule · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object businessRule_createRule(String body)
    {
        return client.request("POST", "/api/v1/business-rules/rules", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/business-rules/rules/{id}/execute · operationId: businessRule_executeRule · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object businessRule_executeRule(String id, String body)
    {
        return client.request("POST", "/api/v1/business-rules/rules/{id}/execute", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/calendar/availability · operationId: schedulingCalendar_listAvailability · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object schedulingCalendar_listAvailability()
    {
        return client.request("GET", "/api/v1/calendar/availability", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/calendar/availability · operationId: schedulingCalendar_createAvailability · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object schedulingCalendar_createAvailability(String body)
    {
        return client.request("POST", "/api/v1/calendar/availability", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/calendar/recurring · operationId: schedulingCalendar_addRecurring · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object schedulingCalendar_addRecurring(String body)
    {
        return client.request("POST", "/api/v1/calendar/recurring", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/calendar/resources · operationId: schedulingCalendar_listResources · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object schedulingCalendar_listResources()
    {
        return client.request("GET", "/api/v1/calendar/resources", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/calendar/resources · operationId: schedulingCalendar_createResource · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object schedulingCalendar_createResource(String body)
    {
        return client.request("POST", "/api/v1/calendar/resources", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/calendar/syncs · operationId: schedulingCalendar_listSyncs · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object schedulingCalendar_listSyncs()
    {
        return client.request("GET", "/api/v1/calendar/syncs", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/calendar/syncs · operationId: schedulingCalendar_createSync · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object schedulingCalendar_createSync(String body)
    {
        return client.request("POST", "/api/v1/calendar/syncs", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/campaigns · operationId: campaign_listCampaigns · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object campaign_listCampaigns()
    {
        return client.request("GET", "/api/v1/campaigns", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/campaigns · operationId: campaign_createCampaign · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object campaign_createCampaign(String body)
    {
        return client.request("POST", "/api/v1/campaigns", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/campaigns/{id}/analytics · operationId: campaign_analytics · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object campaign_analytics(String id)
    {
        return client.request("GET", "/api/v1/campaigns/{id}/analytics", WmpcClient.of("id", id), Map.of(), null);
    }

    /** POST /api/v1/campaigns/{id}/send · operationId: campaign_sendCampaign · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object campaign_sendCampaign(String id, String body)
    {
        return client.request("POST", "/api/v1/campaigns/{id}/send", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/catalog/approval/{productId}/admin · operationId: catalog_adminApprove · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object catalog_adminApprove(String productId, String body)
    {
        return client.request("POST", "/api/v1/catalog/approval/{productId}/admin", WmpcClient.of("productId", productId), Map.of(), body);
    }

    /** GET /api/v1/catalog/approval/{productId}/history · operationId: catalog_statusHistory · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object catalog_statusHistory(String productId)
    {
        return client.request("GET", "/api/v1/catalog/approval/{productId}/history", WmpcClient.of("productId", productId), Map.of(), null);
    }

    /** POST /api/v1/catalog/approval/{productId}/transition · operationId: catalog_transitionStatus · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object catalog_transitionStatus(String productId, String body)
    {
        return client.request("POST", "/api/v1/catalog/approval/{productId}/transition", WmpcClient.of("productId", productId), Map.of(), body);
    }

    /** GET /api/v1/catalog/approval/pending · operationId: catalog_pendingReview · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object catalog_pendingReview()
    {
        return client.request("GET", "/api/v1/catalog/approval/pending", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/catalog/brands · operationId: catalog_listBrands · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object catalog_listBrands()
    {
        return client.request("GET", "/api/v1/catalog/brands", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/catalog/brands · operationId: catalog_createBrand · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object catalog_createBrand(String body)
    {
        return client.request("POST", "/api/v1/catalog/brands", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/catalog/brands/{id} · operationId: catalog_getBrand · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object catalog_getBrand(String id)
    {
        return client.request("GET", "/api/v1/catalog/brands/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** PUT /api/v1/catalog/brands/{id} · operationId: catalog_updateBrand · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object catalog_updateBrand(String id, String body)
    {
        return client.request("PUT", "/api/v1/catalog/brands/{id}", WmpcClient.of("id", id), Map.of(), body);
    }

    /** DELETE /api/v1/catalog/brands/{id} · operationId: catalog_deleteBrand · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object catalog_deleteBrand(String id)
    {
        return client.request("DELETE", "/api/v1/catalog/brands/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** GET /api/v1/catalog/collections · operationId: catalog_listCollections · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object catalog_listCollections()
    {
        return client.request("GET", "/api/v1/catalog/collections", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/catalog/collections · operationId: catalog_createCollection · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object catalog_createCollection(String body)
    {
        return client.request("POST", "/api/v1/catalog/collections", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/catalog/inventory/{productId} · operationId: catalog_getInventory · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object catalog_getInventory(String productId)
    {
        return client.request("GET", "/api/v1/catalog/inventory/{productId}", WmpcClient.of("productId", productId), Map.of(), null);
    }

    /** POST /api/v1/catalog/inventory/{productId}/adjust · operationId: catalog_adjustInventory · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object catalog_adjustInventory(String productId, String body)
    {
        return client.request("POST", "/api/v1/catalog/inventory/{productId}/adjust", WmpcClient.of("productId", productId), Map.of(), body);
    }

    /** GET /api/v1/catalog/media/{productId} · operationId: catalog_listMedia · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object catalog_listMedia(String productId)
    {
        return client.request("GET", "/api/v1/catalog/media/{productId}", WmpcClient.of("productId", productId), Map.of(), null);
    }

    /** POST /api/v1/catalog/media/{productId} · operationId: catalog_addMedia · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object catalog_addMedia(String productId, String body)
    {
        return client.request("POST", "/api/v1/catalog/media/{productId}", WmpcClient.of("productId", productId), Map.of(), body);
    }

    /** GET /api/v1/catalog/pricing/{productId} · operationId: catalog_listPricingRules · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object catalog_listPricingRules(String productId)
    {
        return client.request("GET", "/api/v1/catalog/pricing/{productId}", WmpcClient.of("productId", productId), Map.of(), null);
    }

    /** GET /api/v1/catalog/pricing/{productId}/final · operationId: catalog_finalPrice · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object catalog_finalPrice(String productId)
    {
        return client.request("GET", "/api/v1/catalog/pricing/{productId}/final", WmpcClient.of("productId", productId), Map.of(), null);
    }

    /** POST /api/v1/catalog/pricing/{productId}/rules · operationId: catalog_createPricingRule · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object catalog_createPricingRule(String productId, String body)
    {
        return client.request("POST", "/api/v1/catalog/pricing/{productId}/rules", WmpcClient.of("productId", productId), Map.of(), body);
    }

    /** GET /api/v1/catalog/seo/{productId} · operationId: catalog_getSeo · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object catalog_getSeo(String productId)
    {
        return client.request("GET", "/api/v1/catalog/seo/{productId}", WmpcClient.of("productId", productId), Map.of(), null);
    }

    /** PUT /api/v1/catalog/seo/{productId} · operationId: catalog_updateSeo · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object catalog_updateSeo(String productId, String body)
    {
        return client.request("PUT", "/api/v1/catalog/seo/{productId}", WmpcClient.of("productId", productId), Map.of(), body);
    }

    /** GET /api/v1/catalog/tags · operationId: catalog_listTags · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object catalog_listTags()
    {
        return client.request("GET", "/api/v1/catalog/tags", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/catalog/tags · operationId: catalog_createTag · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object catalog_createTag(String body)
    {
        return client.request("POST", "/api/v1/catalog/tags", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/catalog/tags/trending · operationId: catalog_trendingTags · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object catalog_trendingTags()
    {
        return client.request("GET", "/api/v1/catalog/tags/trending", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/certifications/certifications · operationId: certificationFramework_listCertifications · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object certificationFramework_listCertifications()
    {
        return client.request("GET", "/api/v1/certifications/certifications", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/certifications/certifications · operationId: certificationFramework_createCertification · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object certificationFramework_createCertification(String body)
    {
        return client.request("POST", "/api/v1/certifications/certifications", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/certifications/certifications/{id}/certify · operationId: certificationFramework_certify · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object certificationFramework_certify(String id, String body)
    {
        return client.request("POST", "/api/v1/certifications/certifications/{id}/certify", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/certifications/certifications/{id}/checklist · operationId: certificationFramework_listChecklist · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object certificationFramework_listChecklist(String id)
    {
        return client.request("GET", "/api/v1/certifications/certifications/{id}/checklist", WmpcClient.of("id", id), Map.of(), null);
    }

    /** POST /api/v1/certifications/checklist-items · operationId: certificationFramework_addChecklistItem · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object certificationFramework_addChecklistItem(String body)
    {
        return client.request("POST", "/api/v1/certifications/checklist-items", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/chat/admin/flagged · operationId: chat_adminListFlagged · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object chat_adminListFlagged()
    {
        return client.request("GET", "/api/v1/chat/admin/flagged", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/chat/admin/messages/{id}/hide · operationId: chat_adminHideMessage · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object chat_adminHideMessage(String id, String body)
    {
        return client.request("POST", "/api/v1/chat/admin/messages/{id}/hide", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/chat/conversations · operationId: chat_listMyConversations · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object chat_listMyConversations()
    {
        return client.request("GET", "/api/v1/chat/conversations", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/chat/conversations/{id} · operationId: chat_getConversation · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object chat_getConversation(String id)
    {
        return client.request("GET", "/api/v1/chat/conversations/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** GET /api/v1/chat/conversations/{id}/messages · operationId: chat_listMessages · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object chat_listMessages(String id)
    {
        return client.request("GET", "/api/v1/chat/conversations/{id}/messages", WmpcClient.of("id", id), Map.of(), null);
    }

    /** POST /api/v1/chat/conversations/{id}/messages · operationId: chat_sendMessage · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object chat_sendMessage(String id, String body)
    {
        return client.request("POST", "/api/v1/chat/conversations/{id}/messages", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/chat/conversations/{id}/read · operationId: chat_markRead · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object chat_markRead(String id, String body)
    {
        return client.request("POST", "/api/v1/chat/conversations/{id}/read", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/chat/conversations/direct · operationId: chat_createDirectConversation · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object chat_createDirectConversation(String body)
    {
        return client.request("POST", "/api/v1/chat/conversations/direct", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/chat/conversations/support · operationId: chat_createSupportConversation · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object chat_createSupportConversation(String body)
    {
        return client.request("POST", "/api/v1/chat/conversations/support", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/chat/messages/{id}/flag · operationId: chat_flagMessage · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object chat_flagMessage(String id, String body)
    {
        return client.request("POST", "/api/v1/chat/messages/{id}/flag", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/chat/upload · operationId: chat_uploadAttachment · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object chat_uploadAttachment(String body)
    {
        return client.request("POST", "/api/v1/chat/upload", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/cms/ab-tests · operationId: cms_createAbTest · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object cms_createAbTest(String body)
    {
        return client.request("POST", "/api/v1/cms/ab-tests", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/cms/faq · operationId: cms_listFaq · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object cms_listFaq()
    {
        return client.request("GET", "/api/v1/cms/faq", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/cms/faq · operationId: cms_createFaq · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object cms_createFaq(String body)
    {
        return client.request("POST", "/api/v1/cms/faq", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/cms/landing-pages · operationId: cms_listLanding · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object cms_listLanding()
    {
        return client.request("GET", "/api/v1/cms/landing-pages", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/cms/landing-pages · operationId: cms_createLanding · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object cms_createLanding(String body)
    {
        return client.request("POST", "/api/v1/cms/landing-pages", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/cms/landing-pages/{id}/publish · operationId: cms_publishLanding · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object cms_publishLanding(String id, String body)
    {
        return client.request("POST", "/api/v1/cms/landing-pages/{id}/publish", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/collaboration/members · operationId: collaboration_addMember · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object collaboration_addMember(String body)
    {
        return client.request("POST", "/api/v1/collaboration/members", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/collaboration/messages · operationId: collaboration_sendMessage · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object collaboration_sendMessage(String body)
    {
        return client.request("POST", "/api/v1/collaboration/messages", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/collaboration/notes · operationId: collaboration_addNote · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object collaboration_addNote(String body)
    {
        return client.request("POST", "/api/v1/collaboration/notes", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/collaboration/sessions · operationId: collaboration_openSession · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object collaboration_openSession(String body)
    {
        return client.request("POST", "/api/v1/collaboration/sessions", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/collaboration/sessions/{sessionId}/messages · operationId: collaboration_listMessages · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object collaboration_listMessages(String sessionId)
    {
        return client.request("GET", "/api/v1/collaboration/sessions/{sessionId}/messages", WmpcClient.of("sessionId", sessionId), Map.of(), null);
    }

    /** POST /api/v1/collaboration/whiteboards · operationId: collaboration_createWhiteboard · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object collaboration_createWhiteboard(String body)
    {
        return client.request("POST", "/api/v1/collaboration/whiteboards", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/collaboration/workspaces · operationId: collaboration_listWorkspaces · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object collaboration_listWorkspaces()
    {
        return client.request("GET", "/api/v1/collaboration/workspaces", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/collaboration/workspaces · operationId: collaboration_createWorkspace · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object collaboration_createWorkspace(String body)
    {
        return client.request("POST", "/api/v1/collaboration/workspaces", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/collaboration/workspaces/{workspaceId}/members · operationId: collaboration_listMembers · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object collaboration_listMembers(String workspaceId)
    {
        return client.request("GET", "/api/v1/collaboration/workspaces/{workspaceId}/members", WmpcClient.of("workspaceId", workspaceId), Map.of(), null);
    }

    /** GET /api/v1/command-center/commands · operationId: commandCenter_listExecutions · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object commandCenter_listExecutions()
    {
        return client.request("GET", "/api/v1/command-center/commands", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/command-center/commands · operationId: commandCenter_executeCommand · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object commandCenter_executeCommand(String body)
    {
        return client.request("POST", "/api/v1/command-center/commands", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/command-center/dashboards/{dashboardId}/widgets · operationId: commandCenter_listWidgets · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object commandCenter_listWidgets(String dashboardId)
    {
        return client.request("GET", "/api/v1/command-center/dashboards/{dashboardId}/widgets", WmpcClient.of("dashboardId", dashboardId), Map.of(), null);
    }

    /** POST /api/v1/command-center/widgets · operationId: commandCenter_addWidget · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object commandCenter_addWidget(String body)
    {
        return client.request("POST", "/api/v1/command-center/widgets", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/commerce-engine/capabilities · operationId: unifiedCommerceEngine_listCapabilities · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object unifiedCommerceEngine_listCapabilities()
    {
        return client.request("GET", "/api/v1/commerce-engine/capabilities", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/commerce-engine/capabilities/{type} · operationId: unifiedCommerceEngine_capabilityForType · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object unifiedCommerceEngine_capabilityForType(String type)
    {
        return client.request("GET", "/api/v1/commerce-engine/capabilities/{type}", WmpcClient.of("type", type), Map.of(), null);
    }

    /** POST /api/v1/commerce-engine/capabilities/seed · operationId: unifiedCommerceEngine_seedCapabilities · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object unifiedCommerceEngine_seedCapabilities(String body)
    {
        return client.request("POST", "/api/v1/commerce-engine/capabilities/seed", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/commerce-engine/insights · operationId: unifiedCommerceEngine_listInsights · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object unifiedCommerceEngine_listInsights()
    {
        return client.request("GET", "/api/v1/commerce-engine/insights", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/commerce-engine/insights · operationId: unifiedCommerceEngine_recordInsight · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object unifiedCommerceEngine_recordInsight(String body)
    {
        return client.request("POST", "/api/v1/commerce-engine/insights", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/commerce-engine/vendor-configs · operationId: unifiedCommerceEngine_listVendorConfigs · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object unifiedCommerceEngine_listVendorConfigs()
    {
        return client.request("GET", "/api/v1/commerce-engine/vendor-configs", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/commerce-engine/vendor-configs · operationId: unifiedCommerceEngine_upsertVendorConfig · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object unifiedCommerceEngine_upsertVendorConfig(String body)
    {
        return client.request("POST", "/api/v1/commerce-engine/vendor-configs", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/commerce-os/agents · operationId: commerceOS_listAgents · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object commerceOS_listAgents()
    {
        return client.request("GET", "/api/v1/commerce-os/agents", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/commerce-os/agents · operationId: commerceOS_registerAgent · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object commerceOS_registerAgent(String body)
    {
        return client.request("POST", "/api/v1/commerce-os/agents", Map.of(), Map.of(), body);
    }

    /** PUT /api/v1/commerce-os/agents/{id}/activate · operationId: commerceOS_activateAgent · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object commerceOS_activateAgent(String id, String body)
    {
        return client.request("PUT", "/api/v1/commerce-os/agents/{id}/activate", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/commerce-os/agents/tasks · operationId: commerceOS_listTasks · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object commerceOS_listTasks()
    {
        return client.request("GET", "/api/v1/commerce-os/agents/tasks", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/commerce-os/agents/tasks · operationId: commerceOS_dispatchTask · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object commerceOS_dispatchTask(String body)
    {
        return client.request("POST", "/api/v1/commerce-os/agents/tasks", Map.of(), Map.of(), body);
    }

    /** PUT /api/v1/commerce-os/agents/tasks/{id}/complete · operationId: commerceOS_completeTask · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object commerceOS_completeTask(String id, String body)
    {
        return client.request("PUT", "/api/v1/commerce-os/agents/tasks/{id}/complete", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/commerce-os/alerts · operationId: commerceOS_listAlerts · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object commerceOS_listAlerts()
    {
        return client.request("GET", "/api/v1/commerce-os/alerts", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/commerce-os/alerts · operationId: commerceOS_createAlert · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object commerceOS_createAlert(String body)
    {
        return client.request("POST", "/api/v1/commerce-os/alerts", Map.of(), Map.of(), body);
    }

    /** PUT /api/v1/commerce-os/alerts/{id}/acknowledge · operationId: commerceOS_acknowledgeAlert · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object commerceOS_acknowledgeAlert(String id, String body)
    {
        return client.request("PUT", "/api/v1/commerce-os/alerts/{id}/acknowledge", WmpcClient.of("id", id), Map.of(), body);
    }

    /** PUT /api/v1/commerce-os/alerts/{id}/resolve · operationId: commerceOS_resolveAlert · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object commerceOS_resolveAlert(String id, String body)
    {
        return client.request("PUT", "/api/v1/commerce-os/alerts/{id}/resolve", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/commerce-os/contracts · operationId: commerceOS_listContracts · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object commerceOS_listContracts()
    {
        return client.request("GET", "/api/v1/commerce-os/contracts", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/commerce-os/contracts · operationId: commerceOS_createContract · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object commerceOS_createContract(String body)
    {
        return client.request("POST", "/api/v1/commerce-os/contracts", Map.of(), Map.of(), body);
    }

    /** PUT /api/v1/commerce-os/contracts/{id}/execute · operationId: commerceOS_executeContract · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object commerceOS_executeContract(String id, String body)
    {
        return client.request("PUT", "/api/v1/commerce-os/contracts/{id}/execute", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/commerce-os/dashboards · operationId: commerceOS_listDashboards · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object commerceOS_listDashboards()
    {
        return client.request("GET", "/api/v1/commerce-os/dashboards", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/commerce-os/dashboards · operationId: commerceOS_createDashboard · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object commerceOS_createDashboard(String body)
    {
        return client.request("POST", "/api/v1/commerce-os/dashboards", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/commerce-os/identities · operationId: commerceOS_listIdentities · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object commerceOS_listIdentities()
    {
        return client.request("GET", "/api/v1/commerce-os/identities", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/commerce-os/identities · operationId: commerceOS_createIdentity · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object commerceOS_createIdentity(String body)
    {
        return client.request("POST", "/api/v1/commerce-os/identities", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/commerce-os/identities/{id}/credentials · operationId: commerceOS_addCredential · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object commerceOS_addCredential(String id, String body)
    {
        return client.request("POST", "/api/v1/commerce-os/identities/{id}/credentials", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/commissions/admin/records · operationId: commission_adminList · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object commission_adminList()
    {
        return client.request("GET", "/api/v1/commissions/admin/records", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/commissions/resolve · operationId: commission_resolveRate · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object commission_resolveRate(String body)
    {
        return client.request("POST", "/api/v1/commissions/resolve", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/commissions/rules · operationId: commission_listRules · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object commission_listRules()
    {
        return client.request("GET", "/api/v1/commissions/rules", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/commissions/rules · operationId: commission_createRule · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object commission_createRule(String body)
    {
        return client.request("POST", "/api/v1/commissions/rules", Map.of(), Map.of(), body);
    }

    /** PUT /api/v1/commissions/rules/{id} · operationId: commission_updateRule · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object commission_updateRule(String id, String body)
    {
        return client.request("PUT", "/api/v1/commissions/rules/{id}", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/commissions/vendor/summary · operationId: commission_vendorSummary · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object commission_vendorSummary()
    {
        return client.request("GET", "/api/v1/commissions/vendor/summary", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/communities/{productId}/join · operationId: community_join · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object community_join(String productId, String body)
    {
        return client.request("POST", "/api/v1/communities/{productId}/join", WmpcClient.of("productId", productId), Map.of(), body);
    }

    /** GET /api/v1/communities/{productId}/members · operationId: community_listMembers · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object community_listMembers(String productId)
    {
        return client.request("GET", "/api/v1/communities/{productId}/members", WmpcClient.of("productId", productId), Map.of(), null);
    }

    /** POST /api/v1/communities/{productId}/moderate · operationId: community_moderate · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object community_moderate(String productId, String body)
    {
        return client.request("POST", "/api/v1/communities/{productId}/moderate", WmpcClient.of("productId", productId), Map.of(), body);
    }

    /** GET /api/v1/communities/{productId}/posts · operationId: community_listPosts · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object community_listPosts(String productId)
    {
        return client.request("GET", "/api/v1/communities/{productId}/posts", WmpcClient.of("productId", productId), Map.of(), null);
    }

    /** POST /api/v1/communities/{productId}/posts · operationId: community_createPost · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object community_createPost(String productId, String body)
    {
        return client.request("POST", "/api/v1/communities/{productId}/posts", WmpcClient.of("productId", productId), Map.of(), body);
    }

    /** POST /api/v1/community-platform/events · operationId: communityPlatform_createEvent · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object communityPlatform_createEvent(String body)
    {
        return client.request("POST", "/api/v1/community-platform/events", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/community-platform/groups · operationId: communityPlatform_createGroup · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object communityPlatform_createGroup(String body)
    {
        return client.request("POST", "/api/v1/community-platform/groups", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/consent-center/consent-versions · operationId: consentPrivacy_createVersion · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object consentPrivacy_createVersion(String body)
    {
        return client.request("POST", "/api/v1/consent-center/consent-versions", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/consent-center/consents · operationId: consentPrivacy_listConsents · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object consentPrivacy_listConsents()
    {
        return client.request("GET", "/api/v1/consent-center/consents", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/consent-center/consents · operationId: consentPrivacy_setConsent · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object consentPrivacy_setConsent(String body)
    {
        return client.request("POST", "/api/v1/consent-center/consents", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/consent-center/privacy-requests · operationId: consentPrivacy_listRequests · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object consentPrivacy_listRequests()
    {
        return client.request("GET", "/api/v1/consent-center/privacy-requests", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/consent-center/privacy-requests · operationId: consentPrivacy_createRequest · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object consentPrivacy_createRequest(String body)
    {
        return client.request("POST", "/api/v1/consent-center/privacy-requests", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/content-intelligence/assets · operationId: contentIntelligence_listAssets · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object contentIntelligence_listAssets()
    {
        return client.request("GET", "/api/v1/content-intelligence/assets", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/content-intelligence/assets · operationId: contentIntelligence_registerAsset · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object contentIntelligence_registerAsset(String body)
    {
        return client.request("POST", "/api/v1/content-intelligence/assets", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/content-intelligence/assets/{assetId}/tags · operationId: contentIntelligence_listTags · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object contentIntelligence_listTags(String assetId)
    {
        return client.request("GET", "/api/v1/content-intelligence/assets/{assetId}/tags", WmpcClient.of("assetId", assetId), Map.of(), null);
    }

    /** POST /api/v1/content-intelligence/classifications · operationId: contentIntelligence_classifyAsset · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object contentIntelligence_classifyAsset(String body)
    {
        return client.request("POST", "/api/v1/content-intelligence/classifications", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/content-intelligence/tags · operationId: contentIntelligence_tagAsset · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object contentIntelligence_tagAsset(String body)
    {
        return client.request("POST", "/api/v1/content-intelligence/tags", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/content-intelligence/transcode-jobs · operationId: contentIntelligence_listTranscodes · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object contentIntelligence_listTranscodes()
    {
        return client.request("GET", "/api/v1/content-intelligence/transcode-jobs", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/content-intelligence/transcode-jobs · operationId: contentIntelligence_createTranscode · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object contentIntelligence_createTranscode(String body)
    {
        return client.request("POST", "/api/v1/content-intelligence/transcode-jobs", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/contracts-clm/approvals · operationId: contractLifecycle_addApproval · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object contractLifecycle_addApproval(String body)
    {
        return client.request("POST", "/api/v1/contracts-clm/approvals", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/contracts-clm/clauses · operationId: contractLifecycle_addClause · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object contractLifecycle_addClause(String body)
    {
        return client.request("POST", "/api/v1/contracts-clm/clauses", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/contracts-clm/contracts/{contractId}/approvals · operationId: contractLifecycle_listApprovals · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object contractLifecycle_listApprovals(String contractId)
    {
        return client.request("GET", "/api/v1/contracts-clm/contracts/{contractId}/approvals", WmpcClient.of("contractId", contractId), Map.of(), null);
    }

    /** GET /api/v1/contracts-clm/contracts/{contractId}/clauses · operationId: contractLifecycle_listClauses · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object contractLifecycle_listClauses(String contractId)
    {
        return client.request("GET", "/api/v1/contracts-clm/contracts/{contractId}/clauses", WmpcClient.of("contractId", contractId), Map.of(), null);
    }

    /** GET /api/v1/contracts-clm/contracts/{contractId}/obligations · operationId: contractLifecycle_listObligations · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object contractLifecycle_listObligations(String contractId)
    {
        return client.request("GET", "/api/v1/contracts-clm/contracts/{contractId}/obligations", WmpcClient.of("contractId", contractId), Map.of(), null);
    }

    /** POST /api/v1/contracts-clm/obligations · operationId: contractLifecycle_addObligation · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object contractLifecycle_addObligation(String body)
    {
        return client.request("POST", "/api/v1/contracts-clm/obligations", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/contracts-clm/renewals · operationId: contractLifecycle_listRenewals · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object contractLifecycle_listRenewals()
    {
        return client.request("GET", "/api/v1/contracts-clm/renewals", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/contracts-clm/renewals · operationId: contractLifecycle_scheduleRenewal · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object contractLifecycle_scheduleRenewal(String body)
    {
        return client.request("POST", "/api/v1/contracts-clm/renewals", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/contracts-clm/versions · operationId: contractLifecycle_versionContract · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object contractLifecycle_versionContract(String body)
    {
        return client.request("POST", "/api/v1/contracts-clm/versions", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/coupons · operationId: coupon_listCoupons · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object coupon_listCoupons()
    {
        return client.request("GET", "/api/v1/coupons", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/coupons · operationId: coupon_createCoupon · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object coupon_createCoupon(String body)
    {
        return client.request("POST", "/api/v1/coupons", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/coupons/validate · operationId: coupon_validateCoupon · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object coupon_validateCoupon(String body)
    {
        return client.request("POST", "/api/v1/coupons/validate", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/courses/{productId}/chapters · operationId: course_listChapters · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object course_listChapters(String productId)
    {
        return client.request("GET", "/api/v1/courses/{productId}/chapters", WmpcClient.of("productId", productId), Map.of(), null);
    }

    /** POST /api/v1/courses/{productId}/chapters · operationId: course_createChapter · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object course_createChapter(String productId, String body)
    {
        return client.request("POST", "/api/v1/courses/{productId}/chapters", WmpcClient.of("productId", productId), Map.of(), body);
    }

    /** POST /api/v1/courses/{productId}/enroll · operationId: course_enroll · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object course_enroll(String productId, String body)
    {
        return client.request("POST", "/api/v1/courses/{productId}/enroll", WmpcClient.of("productId", productId), Map.of(), body);
    }

    /** GET /api/v1/courses/{productId}/enrollment · operationId: course_getEnrollment · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object course_getEnrollment(String productId)
    {
        return client.request("GET", "/api/v1/courses/{productId}/enrollment", WmpcClient.of("productId", productId), Map.of(), null);
    }

    /** POST /api/v1/courses/{productId}/lessons · operationId: course_createLesson · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object course_createLesson(String productId, String body)
    {
        return client.request("POST", "/api/v1/courses/{productId}/lessons", WmpcClient.of("productId", productId), Map.of(), body);
    }

    /** POST /api/v1/courses/{productId}/progress · operationId: course_updateProgress · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object course_updateProgress(String productId, String body)
    {
        return client.request("POST", "/api/v1/courses/{productId}/progress", WmpcClient.of("productId", productId), Map.of(), body);
    }

    /** GET /api/v1/creator/digital · operationId: creator_listMyDigital · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object creator_listMyDigital()
    {
        return client.request("GET", "/api/v1/creator/digital", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/creator/digital · operationId: creator_createDigital · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object creator_createDigital(String body)
    {
        return client.request("POST", "/api/v1/creator/digital", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/creator/digital/{productId}/private-artifact · operationId: creator_uploadDigitalArtifact · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object creator_uploadDigitalArtifact(String productId)
    {
        return client.request("POST", "/api/v1/creator/digital/{productId}/private-artifact", WmpcClient.of("productId", productId), Map.of(), null);
    }

    /** POST /api/v1/creator/digital/mint-licenses · operationId: creator_mintLicenses · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object creator_mintLicenses(String body)
    {
        return client.request("POST", "/api/v1/creator/digital/mint-licenses", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/creator/digital/private · operationId: creator_createPrivateDigital · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object creator_createPrivateDigital()
    {
        return client.request("POST", "/api/v1/creator/digital/private", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/creator/leaderboard · operationId: creator_leaderboard · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object creator_leaderboard()
    {
        return client.request("GET", "/api/v1/creator/leaderboard", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/creator/library · operationId: creator_myLibrary · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object creator_myLibrary()
    {
        return client.request("GET", "/api/v1/creator/library", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/creator/library/{digitalProductId}/content · operationId: creator_downloadPrivateContent · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object creator_downloadPrivateContent(String digitalProductId)
    {
        return client.request("GET", "/api/v1/creator/library/{digitalProductId}/content", WmpcClient.of("digitalProductId", digitalProductId), Map.of(), null);
    }

    /** POST /api/v1/creator/library/{digitalProductId}/download · operationId: creator_download · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object creator_download(String digitalProductId, String body)
    {
        return client.request("POST", "/api/v1/creator/library/{digitalProductId}/download", WmpcClient.of("digitalProductId", digitalProductId), Map.of(), body);
    }

    /** POST /api/v1/creator/licenses/verify · operationId: creator_verifyLicense · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object creator_verifyLicense(String body)
    {
        return client.request("POST", "/api/v1/creator/licenses/verify", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/creator/onboarding · operationId: creator_getOnboarding · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object creator_getOnboarding()
    {
        return client.request("GET", "/api/v1/creator/onboarding", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/creator/onboarding/complete · operationId: creator_completeStep · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object creator_completeStep(String body)
    {
        return client.request("POST", "/api/v1/creator/onboarding/complete", Map.of(), Map.of(), body);
    }

    /** PUT /api/v1/creator/onboarding/payment · operationId: creator_saveOnboardingPayment · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object creator_saveOnboardingPayment(String body)
    {
        return client.request("PUT", "/api/v1/creator/onboarding/payment", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/creator/progress · operationId: creator_upsertProgress · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object creator_upsertProgress(String body)
    {
        return client.request("POST", "/api/v1/creator/progress", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/creator/progress/{digitalProductId} · operationId: creator_getProgress · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object creator_getProgress(String digitalProductId)
    {
        return client.request("GET", "/api/v1/creator/progress/{digitalProductId}", WmpcClient.of("digitalProductId", digitalProductId), Map.of(), null);
    }

    /** GET /api/v1/creator/stats · operationId: creator_myCreatorStats · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object creator_myCreatorStats()
    {
        return client.request("GET", "/api/v1/creator/stats", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/crm/churn/{userId} · operationId: customer360_churn · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object customer360_churn(String userId, String body)
    {
        return client.request("POST", "/api/v1/crm/churn/{userId}", WmpcClient.of("userId", userId), Map.of(), body);
    }

    /** GET /api/v1/crm/profiles/{userId} · operationId: customer360_getProfile · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object customer360_getProfile(String userId)
    {
        return client.request("GET", "/api/v1/crm/profiles/{userId}", WmpcClient.of("userId", userId), Map.of(), null);
    }

    /** GET /api/v1/crm/profiles/{userId}/timeline · operationId: customer360_timeline · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object customer360_timeline(String userId)
    {
        return client.request("GET", "/api/v1/crm/profiles/{userId}/timeline", WmpcClient.of("userId", userId), Map.of(), null);
    }

    /** POST /api/v1/crm/support-tickets · operationId: customer360_createTicket · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object customer360_createTicket(String body)
    {
        return client.request("POST", "/api/v1/crm/support-tickets", Map.of(), Map.of(), body);
    }

    /** PATCH /api/v1/crm/support-tickets/{id} · operationId: customer360_updateTicket · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object customer360_updateTicket(String id, String body)
    {
        return client.request("PATCH", "/api/v1/crm/support-tickets/{id}", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/crm/support-tickets/{id}/escalate · operationId: customer360_escalateTicket · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object customer360_escalateTicket(String id, String body)
    {
        return client.request("POST", "/api/v1/crm/support-tickets/{id}/escalate", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/crm/support-tickets/mine · operationId: customer360_myTickets · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object customer360_myTickets()
    {
        return client.request("GET", "/api/v1/crm/support-tickets/mine", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/crm/support-tickets/queue · operationId: customer360_supportQueue · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object customer360_supportQueue()
    {
        return client.request("GET", "/api/v1/crm/support-tickets/queue", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/currency/audit · operationId: currency_auditLog · public endpoint (no bearer token required) */
    public Object currency_auditLog()
    {
        return client.request("GET", "/api/v1/currency/audit", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/currency/config · operationId: currency_getConfig · public endpoint (no bearer token required) */
    public Object currency_getConfig()
    {
        return client.request("GET", "/api/v1/currency/config", Map.of(), Map.of(), null);
    }

    /** PUT /api/v1/currency/config · operationId: currency_putConfig · public endpoint (no bearer token required) */
    public Object currency_putConfig(String body)
    {
        return client.request("PUT", "/api/v1/currency/config", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/currency/config/default-currency/confirm · operationId: currency_defaultCurrencyConfirm · public endpoint (no bearer token required) */
    public Object currency_defaultCurrencyConfirm(String body)
    {
        return client.request("POST", "/api/v1/currency/config/default-currency/confirm", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/currency/config/default-currency/preview · operationId: currency_defaultCurrencyPreview · public endpoint (no bearer token required) */
    public Object currency_defaultCurrencyPreview(String body)
    {
        return client.request("POST", "/api/v1/currency/config/default-currency/preview", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/currency/convert · operationId: currency_convert · public endpoint (no bearer token required) */
    public Object currency_convert()
    {
        return client.request("GET", "/api/v1/currency/convert", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/currency/listing-currencies · operationId: currency_listingCurrencies · public endpoint (no bearer token required) */
    public Object currency_listingCurrencies()
    {
        return client.request("GET", "/api/v1/currency/listing-currencies", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/currency/listing-price/{entityType}/{entityId} · operationId: currency_listingPrice · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object currency_listingPrice(String entityType, String entityId)
    {
        return client.request("GET", "/api/v1/currency/listing-price/{entityType}/{entityId}", WmpcClient.of("entityType", entityType, "entityId", entityId), Map.of(), null);
    }

    /** POST /api/v1/currency/listing-prices · operationId: currency_listingPricesBatch · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object currency_listingPricesBatch(String body)
    {
        return client.request("POST", "/api/v1/currency/listing-prices", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/currency/provider-credential · operationId: currency_getProviderCredential · public endpoint (no bearer token required) */
    public Object currency_getProviderCredential()
    {
        return client.request("GET", "/api/v1/currency/provider-credential", Map.of(), Map.of(), null);
    }

    /** PUT /api/v1/currency/provider-credential · operationId: currency_putProviderCredential · public endpoint (no bearer token required) */
    public Object currency_putProviderCredential(String body)
    {
        return client.request("PUT", "/api/v1/currency/provider-credential", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/currency/quote · operationId: currency_quote · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object currency_quote(String body)
    {
        return client.request("POST", "/api/v1/currency/quote", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/currency/rates · operationId: currency_rates · public endpoint (no bearer token required) */
    public Object currency_rates()
    {
        return client.request("GET", "/api/v1/currency/rates", Map.of(), Map.of(), null);
    }

    /** PUT /api/v1/currency/rates/manual · operationId: currency_putManualRate · public endpoint (no bearer token required) */
    public Object currency_putManualRate(String body)
    {
        return client.request("PUT", "/api/v1/currency/rates/manual", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/currency/sync · operationId: currency_getSyncStatus · public endpoint (no bearer token required) */
    public Object currency_getSyncStatus()
    {
        return client.request("GET", "/api/v1/currency/sync", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/currency/sync · operationId: currency_triggerSync · public endpoint (no bearer token required) */
    public Object currency_triggerSync(String body)
    {
        return client.request("POST", "/api/v1/currency/sync", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/currency/test-conversion · operationId: currency_adminTestConversion · public endpoint (no bearer token required) */
    public Object currency_adminTestConversion(String body)
    {
        return client.request("POST", "/api/v1/currency/test-conversion", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/customer-care/agents · operationId: customerCareWorkforce_listProfiles · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object customerCareWorkforce_listProfiles()
    {
        return client.request("GET", "/api/v1/customer-care/agents", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/customer-care/analytics · operationId: customerCareWorkforce_listAnalytics · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object customerCareWorkforce_listAnalytics()
    {
        return client.request("GET", "/api/v1/customer-care/analytics", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/customer-care/analytics · operationId: customerCareWorkforce_upsertAnalytics · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object customerCareWorkforce_upsertAnalytics(String body)
    {
        return client.request("POST", "/api/v1/customer-care/analytics", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/customer-care/conversations · operationId: customerCareWorkforce_listConversations · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object customerCareWorkforce_listConversations()
    {
        return client.request("GET", "/api/v1/customer-care/conversations", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/customer-care/conversations · operationId: customerCareWorkforce_createConversation · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object customerCareWorkforce_createConversation(String body)
    {
        return client.request("POST", "/api/v1/customer-care/conversations", Map.of(), Map.of(), body);
    }

    /** PATCH /api/v1/customer-care/conversations/{id} · operationId: customerCareWorkforce_updateConversation · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object customerCareWorkforce_updateConversation(String id, String body)
    {
        return client.request("PATCH", "/api/v1/customer-care/conversations/{id}", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/customer-care/conversations/{id}/messages · operationId: customerCareWorkforce_appendMessage · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object customerCareWorkforce_appendMessage(String id, String body)
    {
        return client.request("POST", "/api/v1/customer-care/conversations/{id}/messages", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/customer-care/escalations · operationId: customerCareWorkforce_listEscalations · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object customerCareWorkforce_listEscalations()
    {
        return client.request("GET", "/api/v1/customer-care/escalations", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/customer-care/escalations · operationId: customerCareWorkforce_createEscalation · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object customerCareWorkforce_createEscalation(String body)
    {
        return client.request("POST", "/api/v1/customer-care/escalations", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/customer-care/escalations/{id}/resolve · operationId: customerCareWorkforce_resolveEscalation · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object customerCareWorkforce_resolveEscalation(String id, String body)
    {
        return client.request("POST", "/api/v1/customer-care/escalations/{id}/resolve", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/customer-care/identities · operationId: customerCareWorkforce_assignIdentities · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object customerCareWorkforce_assignIdentities(String body)
    {
        return client.request("POST", "/api/v1/customer-care/identities", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/customer-care/supervision · operationId: customerCareWorkforce_listSupervisionEvents · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object customerCareWorkforce_listSupervisionEvents()
    {
        return client.request("GET", "/api/v1/customer-care/supervision", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/customer-care/supervision · operationId: customerCareWorkforce_createSupervisionEvent · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object customerCareWorkforce_createSupervisionEvent(String body)
    {
        return client.request("POST", "/api/v1/customer-care/supervision", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/customer-care/visual-discovery · operationId: customerCareWorkforce_visualDiscoveryConversational · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object customerCareWorkforce_visualDiscoveryConversational(String body)
    {
        return client.request("POST", "/api/v1/customer-care/visual-discovery", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/customer/invoices · operationId: invoice_listCustomerInvoices · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object invoice_listCustomerInvoices()
    {
        return client.request("GET", "/api/v1/customer/invoices", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/customer/invoices/{id} · operationId: invoice_getCustomerInvoice · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object invoice_getCustomerInvoice(String id)
    {
        return client.request("GET", "/api/v1/customer/invoices/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** POST /api/v1/customer/invoices/{id}/pay · operationId: invoice_initiatePayment · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object invoice_initiatePayment(String id, String body)
    {
        return client.request("POST", "/api/v1/customer/invoices/{id}/pay", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/customer/invoices/{id}/pdf · operationId: invoice_downloadCustomerInvoicePdf · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object invoice_downloadCustomerInvoicePdf(String id)
    {
        return client.request("GET", "/api/v1/customer/invoices/{id}/pdf", WmpcClient.of("id", id), Map.of(), null);
    }

    /** GET /api/v1/data-governance/catalog · operationId: dataGovernance_listCatalog · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object dataGovernance_listCatalog()
    {
        return client.request("GET", "/api/v1/data-governance/catalog", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/data-governance/catalog · operationId: dataGovernance_createCatalog · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object dataGovernance_createCatalog(String body)
    {
        return client.request("POST", "/api/v1/data-governance/catalog", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/data-governance/compliance-reports · operationId: dataGovernance_complianceReports · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object dataGovernance_complianceReports()
    {
        return client.request("GET", "/api/v1/data-governance/compliance-reports", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/data-governance/quality-reports · operationId: dataGovernance_qualityReports · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object dataGovernance_qualityReports()
    {
        return client.request("GET", "/api/v1/data-governance/quality-reports", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/data-mesh/contracts · operationId: dataMesh_listContracts · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object dataMesh_listContracts()
    {
        return client.request("GET", "/api/v1/data-mesh/contracts", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/data-mesh/contracts · operationId: dataMesh_createContract · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object dataMesh_createContract(String body)
    {
        return client.request("POST", "/api/v1/data-mesh/contracts", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/data-mesh/products · operationId: dataMesh_listProducts · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object dataMesh_listProducts()
    {
        return client.request("GET", "/api/v1/data-mesh/products", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/data-mesh/products · operationId: dataMesh_createProduct · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object dataMesh_createProduct(String body)
    {
        return client.request("POST", "/api/v1/data-mesh/products", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/data-platform/etl-jobs · operationId: dataPlatform_createEtl · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object dataPlatform_createEtl(String body)
    {
        return client.request("POST", "/api/v1/data-platform/etl-jobs", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/data-platform/lakes · operationId: dataPlatform_createLake · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object dataPlatform_createLake(String body)
    {
        return client.request("POST", "/api/v1/data-platform/lakes", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/decision-management/tables · operationId: decisionManagement_listTables · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object decisionManagement_listTables()
    {
        return client.request("GET", "/api/v1/decision-management/tables", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/decision-management/tables · operationId: decisionManagement_createTable · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object decisionManagement_createTable(String body)
    {
        return client.request("POST", "/api/v1/decision-management/tables", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/decision-management/trees · operationId: decisionManagement_listTrees · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object decisionManagement_listTrees()
    {
        return client.request("GET", "/api/v1/decision-management/trees", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/decision-management/trees · operationId: decisionManagement_createTree · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object decisionManagement_createTree(String body)
    {
        return client.request("POST", "/api/v1/decision-management/trees", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/delivery-framework/evolution-reviews · operationId: deliveryFramework_listEvolutionReviews · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object deliveryFramework_listEvolutionReviews()
    {
        return client.request("GET", "/api/v1/delivery-framework/evolution-reviews", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/delivery-framework/evolution-reviews · operationId: deliveryFramework_createEvolutionReview · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object deliveryFramework_createEvolutionReview(String body)
    {
        return client.request("POST", "/api/v1/delivery-framework/evolution-reviews", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/delivery-framework/evolution-reviews/{id}/complete · operationId: deliveryFramework_completeEvolutionReview · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object deliveryFramework_completeEvolutionReview(String id, String body)
    {
        return client.request("POST", "/api/v1/delivery-framework/evolution-reviews/{id}/complete", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/delivery-framework/pipelines · operationId: deliveryFramework_listPipelines · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object deliveryFramework_listPipelines()
    {
        return client.request("GET", "/api/v1/delivery-framework/pipelines", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/delivery-framework/pipelines · operationId: deliveryFramework_createPipelineStage · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object deliveryFramework_createPipelineStage(String body)
    {
        return client.request("POST", "/api/v1/delivery-framework/pipelines", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/delivery-framework/pipelines/{id}/gate · operationId: deliveryFramework_setGatePassed · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object deliveryFramework_setGatePassed(String id, String body)
    {
        return client.request("POST", "/api/v1/delivery-framework/pipelines/{id}/gate", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/delivery-framework/reference-implementations · operationId: deliveryFramework_listRefImpls · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object deliveryFramework_listRefImpls()
    {
        return client.request("GET", "/api/v1/delivery-framework/reference-implementations", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/delivery-framework/reference-implementations · operationId: deliveryFramework_addRefImpl · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object deliveryFramework_addRefImpl(String body)
    {
        return client.request("POST", "/api/v1/delivery-framework/reference-implementations", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/delivery-framework/repositories · operationId: deliveryFramework_listRepositories · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object deliveryFramework_listRepositories()
    {
        return client.request("GET", "/api/v1/delivery-framework/repositories", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/delivery-framework/repositories · operationId: deliveryFramework_createRepository · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object deliveryFramework_createRepository(String body)
    {
        return client.request("POST", "/api/v1/delivery-framework/repositories", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/delivery-framework/repositories/{id}/populate · operationId: deliveryFramework_markPopulated · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object deliveryFramework_markPopulated(String id, String body)
    {
        return client.request("POST", "/api/v1/delivery-framework/repositories/{id}/populate", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/delivery/addresses · operationId: delivery_listAddresses · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object delivery_listAddresses()
    {
        return client.request("GET", "/api/v1/delivery/addresses", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/delivery/addresses · operationId: delivery_createAddress · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object delivery_createAddress(String body)
    {
        return client.request("POST", "/api/v1/delivery/addresses", Map.of(), Map.of(), body);
    }

    /** PATCH /api/v1/delivery/addresses/{id} · operationId: delivery_updateAddress · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object delivery_updateAddress(String id, String body)
    {
        return client.request("PATCH", "/api/v1/delivery/addresses/{id}", WmpcClient.of("id", id), Map.of(), body);
    }

    /** DELETE /api/v1/delivery/addresses/{id} · operationId: delivery_deleteAddress · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object delivery_deleteAddress(String id)
    {
        return client.request("DELETE", "/api/v1/delivery/addresses/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** POST /api/v1/delivery/options · operationId: delivery_listOptions · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object delivery_listOptions(String body)
    {
        return client.request("POST", "/api/v1/delivery/options", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/delivery/orders/{orderId}/shipments · operationId: delivery_orderShipments · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object delivery_orderShipments(String orderId)
    {
        return client.request("GET", "/api/v1/delivery/orders/{orderId}/shipments", WmpcClient.of("orderId", orderId), Map.of(), null);
    }

    /** GET /api/v1/delivery/orders/{orderId}/tracking · operationId: delivery_trackOrder · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object delivery_trackOrder(String orderId)
    {
        return client.request("GET", "/api/v1/delivery/orders/{orderId}/tracking", WmpcClient.of("orderId", orderId), Map.of(), null);
    }

    /** GET /api/v1/delivery/pickup-parcels · operationId: delivery_myPickupParcels · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object delivery_myPickupParcels()
    {
        return client.request("GET", "/api/v1/delivery/pickup-parcels", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/delivery/pickup-points · operationId: delivery_pickupPoints · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object delivery_pickupPoints()
    {
        return client.request("GET", "/api/v1/delivery/pickup-points", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/delivery/quotes · operationId: delivery_createQuote · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object delivery_createQuote(String body)
    {
        return client.request("POST", "/api/v1/delivery/quotes", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/delivery/quotes/{quoteRef} · operationId: delivery_getQuote · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object delivery_getQuote(String quoteRef)
    {
        return client.request("GET", "/api/v1/delivery/quotes/{quoteRef}", WmpcClient.of("quoteRef", quoteRef), Map.of(), null);
    }

    /** GET /api/v1/delivery/returns · operationId: delivery_listReturns · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object delivery_listReturns()
    {
        return client.request("GET", "/api/v1/delivery/returns", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/delivery/returns · operationId: delivery_requestReturn · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object delivery_requestReturn(String body)
    {
        return client.request("POST", "/api/v1/delivery/returns", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/delivery/returns/{id} · operationId: delivery_getReturn · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object delivery_getReturn(String id)
    {
        return client.request("GET", "/api/v1/delivery/returns/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** GET /api/v1/delivery/returns/eligibility/{orderId} · operationId: delivery_returnEligibility · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object delivery_returnEligibility(String orderId)
    {
        return client.request("GET", "/api/v1/delivery/returns/eligibility/{orderId}", WmpcClient.of("orderId", orderId), Map.of(), null);
    }

    /** POST /api/v1/delivery/shipments/{shipmentId}/confirm-delivery · operationId: delivery_confirmDelivery · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object delivery_confirmDelivery(String shipmentId, String body)
    {
        return client.request("POST", "/api/v1/delivery/shipments/{shipmentId}/confirm-delivery", WmpcClient.of("shipmentId", shipmentId), Map.of(), body);
    }

    /** POST /api/v1/delivery/shipments/{shipmentId}/confirm-evidence · operationId: delivery_confirmDeliveryWithEvidence · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object delivery_confirmDeliveryWithEvidence(String shipmentId, String body)
    {
        return client.request("POST", "/api/v1/delivery/shipments/{shipmentId}/confirm-evidence", WmpcClient.of("shipmentId", shipmentId), Map.of(), body);
    }

    /** POST /api/v1/delivery/shipments/{shipmentId}/delivery-code · operationId: delivery_requestDeliveryCode · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object delivery_requestDeliveryCode(String shipmentId, String body)
    {
        return client.request("POST", "/api/v1/delivery/shipments/{shipmentId}/delivery-code", WmpcClient.of("shipmentId", shipmentId), Map.of(), body);
    }

    /** GET /api/v1/delivery/track/{trackingNumber} · operationId: delivery_trackShipment · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object delivery_trackShipment(String trackingNumber)
    {
        return client.request("GET", "/api/v1/delivery/track/{trackingNumber}", WmpcClient.of("trackingNumber", trackingNumber), Map.of(), null);
    }

    /** GET /api/v1/developer/admin/apps · operationId: giftCardApiAdmin_listApps · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardApiAdmin_listApps()
    {
        return client.request("GET", "/api/v1/developer/admin/apps", Map.of(), Map.of(), null);
    }

    /** PATCH /api/v1/developer/admin/apps/{userId} · operationId: giftCardApiAdmin_configureApp · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardApiAdmin_configureApp(String userId, String body)
    {
        return client.request("PATCH", "/api/v1/developer/admin/apps/{userId}", WmpcClient.of("userId", userId), Map.of(), body);
    }

    /** POST /api/v1/developer/admin/apps/{userId}/approval · operationId: giftCardApiAdmin_approveApp · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardApiAdmin_approveApp(String userId, String body)
    {
        return client.request("POST", "/api/v1/developer/admin/apps/{userId}/approval", WmpcClient.of("userId", userId), Map.of(), body);
    }

    /** GET /api/v1/developer/admin/audit · operationId: giftCardApiAdmin_auditLog · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardApiAdmin_auditLog()
    {
        return client.request("GET", "/api/v1/developer/admin/audit", Map.of(), Map.of(), null);
    }

    /** PATCH /api/v1/developer/admin/keys/{keyId} · operationId: giftCardApiAdmin_configureKey · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardApiAdmin_configureKey(String keyId, String body)
    {
        return client.request("PATCH", "/api/v1/developer/admin/keys/{keyId}", WmpcClient.of("keyId", keyId), Map.of(), body);
    }

    /** POST /api/v1/developer/admin/keys/{keyId}/revoke · operationId: giftCardApiAdmin_revokeKey · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardApiAdmin_revokeKey(String keyId, String body)
    {
        return client.request("POST", "/api/v1/developer/admin/keys/{keyId}/revoke", WmpcClient.of("keyId", keyId), Map.of(), body);
    }

    /** GET /api/v1/developer/admin/usage · operationId: giftCardApiAdmin_usageStats · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardApiAdmin_usageStats()
    {
        return client.request("GET", "/api/v1/developer/admin/usage", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/developer/api-keys · operationId: developerPlatform_listKeys · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object developerPlatform_listKeys()
    {
        return client.request("GET", "/api/v1/developer/api-keys", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/developer/api-keys · operationId: developerPlatform_createKey · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object developerPlatform_createKey(String body)
    {
        return client.request("POST", "/api/v1/developer/api-keys", Map.of(), Map.of(), body);
    }

    /** DELETE /api/v1/developer/api-keys/{id} · operationId: developerPlatform_revokeKey · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object developerPlatform_revokeKey(String id)
    {
        return client.request("DELETE", "/api/v1/developer/api-keys/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** POST /api/v1/developer/api-keys/{id}/rotate · operationId: developerPlatform_rotateKey · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object developerPlatform_rotateKey(String id, String body)
    {
        return client.request("POST", "/api/v1/developer/api-keys/{id}/rotate", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/developer/production-access · operationId: developerPlatform_productionAccessRequest · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object developerPlatform_productionAccessRequest(String body)
    {
        return client.request("POST", "/api/v1/developer/production-access", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/developer/usage · operationId: developerPlatform_usage · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object developerPlatform_usage()
    {
        return client.request("GET", "/api/v1/developer/usage", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/developer/webhooks · operationId: developerPlatform_listHooks · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object developerPlatform_listHooks()
    {
        return client.request("GET", "/api/v1/developer/webhooks", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/developer/webhooks · operationId: developerPlatform_createHook · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object developerPlatform_createHook(String body)
    {
        return client.request("POST", "/api/v1/developer/webhooks", Map.of(), Map.of(), body);
    }

    /** DELETE /api/v1/developer/webhooks/{id} · operationId: developerPlatform_deleteHook · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object developerPlatform_deleteHook(String id)
    {
        return client.request("DELETE", "/api/v1/developer/webhooks/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** POST /api/v1/developer/webhooks/{id}/rotate-secret · operationId: developerPlatform_rotateHookSecret · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object developerPlatform_rotateHookSecret(String id, String body)
    {
        return client.request("POST", "/api/v1/developer/webhooks/{id}/rotate-secret", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/developers/api-keys · operationId: developers_createKey · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object developers_createKey(String body)
    {
        return client.request("POST", "/api/v1/developers/api-keys", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/developers/api-keys/{id}/rotate · operationId: developers_rotateKey · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object developers_rotateKey(String id, String body)
    {
        return client.request("POST", "/api/v1/developers/api-keys/{id}/rotate", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/developers/me · operationId: developers_me · public endpoint (no bearer token required) */
    public Object developers_me()
    {
        return client.request("GET", "/api/v1/developers/me", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/developers/me/session · operationId: developers_meSession · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object developers_meSession()
    {
        return client.request("GET", "/api/v1/developers/me/session", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/digital-identity/credentials · operationId: digitalIdentity_createCredential · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object digitalIdentity_createCredential(String body)
    {
        return client.request("POST", "/api/v1/digital-identity/credentials", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/digital-identity/identities/{identityId}/credentials · operationId: digitalIdentity_listCredentials · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object digitalIdentity_listCredentials(String identityId)
    {
        return client.request("GET", "/api/v1/digital-identity/identities/{identityId}/credentials", WmpcClient.of("identityId", identityId), Map.of(), null);
    }

    /** POST /api/v1/digital-identity/trust-chains · operationId: digitalIdentity_addTrustChain · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object digitalIdentity_addTrustChain(String body)
    {
        return client.request("POST", "/api/v1/digital-identity/trust-chains", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/digital-identity/users/{userId}/verifiable-credentials · operationId: digitalIdentity_listVcs · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object digitalIdentity_listVcs(String userId)
    {
        return client.request("GET", "/api/v1/digital-identity/users/{userId}/verifiable-credentials", WmpcClient.of("userId", userId), Map.of(), null);
    }

    /** POST /api/v1/digital-identity/verifiable-credentials · operationId: digitalIdentity_issueVc · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object digitalIdentity_issueVc(String body)
    {
        return client.request("POST", "/api/v1/digital-identity/verifiable-credentials", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/digital-identity/verifiable-credentials/{id}/revoke · operationId: digitalIdentity_revokeVc · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object digitalIdentity_revokeVc(String id, String body)
    {
        return client.request("POST", "/api/v1/digital-identity/verifiable-credentials/{id}/revoke", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/digital-identity/wallets · operationId: digitalIdentity_upsertWallet · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object digitalIdentity_upsertWallet(String body)
    {
        return client.request("POST", "/api/v1/digital-identity/wallets", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/digital-twin-platform/networks · operationId: digitalTwinPlatform_listNetworks · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object digitalTwinPlatform_listNetworks()
    {
        return client.request("GET", "/api/v1/digital-twin-platform/networks", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/digital-twin-platform/networks · operationId: digitalTwinPlatform_createNetwork · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object digitalTwinPlatform_createNetwork(String body)
    {
        return client.request("POST", "/api/v1/digital-twin-platform/networks", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/digital-twin-platform/networks/{id}/health · operationId: digitalTwinPlatform_updateHealth · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object digitalTwinPlatform_updateHealth(String id, String body)
    {
        return client.request("POST", "/api/v1/digital-twin-platform/networks/{id}/health", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/digital-twin-platform/replays · operationId: digitalTwinPlatform_listReplays · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object digitalTwinPlatform_listReplays()
    {
        return client.request("GET", "/api/v1/digital-twin-platform/replays", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/digital-twin-platform/replays · operationId: digitalTwinPlatform_createReplay · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object digitalTwinPlatform_createReplay(String body)
    {
        return client.request("POST", "/api/v1/digital-twin-platform/replays", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/digital-twin/assets · operationId: digitalTwin_listAssets · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object digitalTwin_listAssets()
    {
        return client.request("GET", "/api/v1/digital-twin/assets", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/digital-twin/assets · operationId: digitalTwin_createAsset · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object digitalTwin_createAsset(String body)
    {
        return client.request("POST", "/api/v1/digital-twin/assets", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/digital-twin/assets/{id}/events · operationId: digitalTwin_recordEvent · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object digitalTwin_recordEvent(String id, String body)
    {
        return client.request("POST", "/api/v1/digital-twin/assets/{id}/events", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/digital-twin/assets/{id}/metrics · operationId: digitalTwin_recordMetric · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object digitalTwin_recordMetric(String id, String body)
    {
        return client.request("POST", "/api/v1/digital-twin/assets/{id}/metrics", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/digital-twin/assets/{id}/simulate · operationId: digitalTwin_simulate · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object digitalTwin_simulate(String id, String body)
    {
        return client.request("POST", "/api/v1/digital-twin/assets/{id}/simulate", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/discovery/recompute · operationId: discoveryAdmin_recomputeHandler · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object discoveryAdmin_recomputeHandler(String body)
    {
        return client.request("POST", "/api/v1/discovery/recompute", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/disputes · operationId: dispute_listDisputes · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object dispute_listDisputes()
    {
        return client.request("GET", "/api/v1/disputes", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/disputes · operationId: dispute_openDispute · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object dispute_openDispute(String body)
    {
        return client.request("POST", "/api/v1/disputes", Map.of(), Map.of(), body);
    }

    /** PUT /api/v1/disputes/{id}/resolve · operationId: dispute_resolveDispute · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object dispute_resolveDispute(String id, String body)
    {
        return client.request("PUT", "/api/v1/disputes/{id}/resolve", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/documentation/pages · operationId: documentationArchitecture_addPage · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object documentationArchitecture_addPage(String body)
    {
        return client.request("POST", "/api/v1/documentation/pages", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/documentation/volumes · operationId: documentationArchitecture_listVolumes · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object documentationArchitecture_listVolumes()
    {
        return client.request("GET", "/api/v1/documentation/volumes", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/documentation/volumes · operationId: documentationArchitecture_createVolume · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object documentationArchitecture_createVolume(String body)
    {
        return client.request("POST", "/api/v1/documentation/volumes", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/documentation/volumes/{volumeId}/pages · operationId: documentationArchitecture_listPages · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object documentationArchitecture_listPages(String volumeId)
    {
        return client.request("GET", "/api/v1/documentation/volumes/{volumeId}/pages", WmpcClient.of("volumeId", volumeId), Map.of(), null);
    }

    /** GET /api/v1/ecosystem/apps · operationId: ecosystem_listApps · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object ecosystem_listApps()
    {
        return client.request("GET", "/api/v1/ecosystem/apps", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/ecosystem/apps · operationId: ecosystem_createApp · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object ecosystem_createApp(String body)
    {
        return client.request("POST", "/api/v1/ecosystem/apps", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/ecosystem/apps/{id}/install · operationId: ecosystem_installApp · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object ecosystem_installApp(String id, String body)
    {
        return client.request("POST", "/api/v1/ecosystem/apps/{id}/install", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/ecosystem/rules · operationId: ecosystem_listRules · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object ecosystem_listRules()
    {
        return client.request("GET", "/api/v1/ecosystem/rules", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/ecosystem/rules · operationId: ecosystem_createRule · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object ecosystem_createRule(String body)
    {
        return client.request("POST", "/api/v1/ecosystem/rules", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/ecosystem/tenants · operationId: ecosystem_listTenants · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object ecosystem_listTenants()
    {
        return client.request("GET", "/api/v1/ecosystem/tenants", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/ecosystem/tenants · operationId: ecosystem_createTenant · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object ecosystem_createTenant(String body)
    {
        return client.request("POST", "/api/v1/ecosystem/tenants", Map.of(), Map.of(), body);
    }

    /** PUT /api/v1/ecosystem/tenants/{id}/plan · operationId: ecosystem_updateTenantPlan · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object ecosystem_updateTenantPlan(String id, String body)
    {
        return client.request("PUT", "/api/v1/ecosystem/tenants/{id}/plan", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/ecosystem/themes · operationId: ecosystem_listThemes · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object ecosystem_listThemes()
    {
        return client.request("GET", "/api/v1/ecosystem/themes", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/ecosystem/themes · operationId: ecosystem_createTheme · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object ecosystem_createTheme(String body)
    {
        return client.request("POST", "/api/v1/ecosystem/themes", Map.of(), Map.of(), body);
    }

    /** PUT /api/v1/ecosystem/themes/{id}/activate · operationId: ecosystem_activateTheme · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object ecosystem_activateTheme(String id, String body)
    {
        return client.request("PUT", "/api/v1/ecosystem/themes/{id}/activate", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/edge/cache · operationId: edgeOffline_upsertCache · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object edgeOffline_upsertCache(String body)
    {
        return client.request("POST", "/api/v1/edge/cache", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/edge/conflicts · operationId: edgeOffline_openConflict · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object edgeOffline_openConflict(String body)
    {
        return client.request("POST", "/api/v1/edge/conflicts", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/edge/conflicts/{id}/resolve · operationId: edgeOffline_resolveConflict · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object edgeOffline_resolveConflict(String id, String body)
    {
        return client.request("POST", "/api/v1/edge/conflicts/{id}/resolve", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/edge/devices · operationId: edgeOffline_listDevices · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object edgeOffline_listDevices()
    {
        return client.request("GET", "/api/v1/edge/devices", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/edge/devices · operationId: edgeOffline_registerDevice · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object edgeOffline_registerDevice(String body)
    {
        return client.request("POST", "/api/v1/edge/devices", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/edge/queue · operationId: edgeOffline_listQueue · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object edgeOffline_listQueue()
    {
        return client.request("GET", "/api/v1/edge/queue", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/edge/queue · operationId: edgeOffline_enqueue · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object edgeOffline_enqueue(String body)
    {
        return client.request("POST", "/api/v1/edge/queue", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/edge/queue/{id}/synced · operationId: edgeOffline_markSynced · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object edgeOffline_markSynced(String id, String body)
    {
        return client.request("POST", "/api/v1/edge/queue/{id}/synced", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/engineering-blueprint/standards · operationId: engineeringBlueprint_listStandards · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object engineeringBlueprint_listStandards()
    {
        return client.request("GET", "/api/v1/engineering-blueprint/standards", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/engineering-blueprint/standards · operationId: engineeringBlueprint_createStandard · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object engineeringBlueprint_createStandard(String body)
    {
        return client.request("POST", "/api/v1/engineering-blueprint/standards", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/enterprise-assets/assets · operationId: enterpriseAsset_listAssets · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object enterpriseAsset_listAssets()
    {
        return client.request("GET", "/api/v1/enterprise-assets/assets", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/enterprise-assets/assets · operationId: enterpriseAsset_createAsset · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object enterpriseAsset_createAsset(String body)
    {
        return client.request("POST", "/api/v1/enterprise-assets/assets", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/enterprise-assets/assets/{id}/assign · operationId: enterpriseAsset_assignAsset · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object enterpriseAsset_assignAsset(String id, String body)
    {
        return client.request("POST", "/api/v1/enterprise-assets/assets/{id}/assign", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/enterprise-assets/audits · operationId: enterpriseAsset_conductAudit · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object enterpriseAsset_conductAudit(String body)
    {
        return client.request("POST", "/api/v1/enterprise-assets/audits", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/enterprise-assets/depreciation · operationId: enterpriseAsset_recordDepreciation · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object enterpriseAsset_recordDepreciation(String body)
    {
        return client.request("POST", "/api/v1/enterprise-assets/depreciation", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/enterprise-assets/maintenance · operationId: enterpriseAsset_listMaintenance · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object enterpriseAsset_listMaintenance()
    {
        return client.request("GET", "/api/v1/enterprise-assets/maintenance", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/enterprise-assets/maintenance · operationId: enterpriseAsset_scheduleMaintenance · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object enterpriseAsset_scheduleMaintenance(String body)
    {
        return client.request("POST", "/api/v1/enterprise-assets/maintenance", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/enterprise/ai-models · operationId: enterprisePlatform_listModels · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object enterprisePlatform_listModels()
    {
        return client.request("GET", "/api/v1/enterprise/ai-models", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/enterprise/ai-models · operationId: enterprisePlatform_createModel · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object enterprisePlatform_createModel(String body)
    {
        return client.request("POST", "/api/v1/enterprise/ai-models", Map.of(), Map.of(), body);
    }

    /** PUT /api/v1/enterprise/ai-models/{id}/deploy · operationId: enterprisePlatform_deployModel · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object enterprisePlatform_deployModel(String id, String body)
    {
        return client.request("PUT", "/api/v1/enterprise/ai-models/{id}/deploy", WmpcClient.of("id", id), Map.of(), body);
    }

    /** PUT /api/v1/enterprise/ai-models/{id}/retire · operationId: enterprisePlatform_retireModel · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object enterprisePlatform_retireModel(String id, String body)
    {
        return client.request("PUT", "/api/v1/enterprise/ai-models/{id}/retire", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/enterprise/ai-models/{modelId}/prompts · operationId: enterprisePlatform_listPrompts · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object enterprisePlatform_listPrompts(String modelId)
    {
        return client.request("GET", "/api/v1/enterprise/ai-models/{modelId}/prompts", WmpcClient.of("modelId", modelId), Map.of(), null);
    }

    /** POST /api/v1/enterprise/ai-models/{modelId}/prompts · operationId: enterprisePlatform_createPrompt · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object enterprisePlatform_createPrompt(String modelId, String body)
    {
        return client.request("POST", "/api/v1/enterprise/ai-models/{modelId}/prompts", WmpcClient.of("modelId", modelId), Map.of(), body);
    }

    /** GET /api/v1/enterprise/crm/customer-360 · operationId: enterprisePlatform_customer360 · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object enterprisePlatform_customer360()
    {
        return client.request("GET", "/api/v1/enterprise/crm/customer-360", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/enterprise/crm/customer-360/{userId} · operationId: enterprisePlatform_customer360_2 · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object enterprisePlatform_customer360_2(String userId)
    {
        return client.request("GET", "/api/v1/enterprise/crm/customer-360/{userId}", WmpcClient.of("userId", userId), Map.of(), null);
    }

    /** GET /api/v1/enterprise/crm/segments · operationId: enterprisePlatform_listSegments · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object enterprisePlatform_listSegments()
    {
        return client.request("GET", "/api/v1/enterprise/crm/segments", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/enterprise/crm/segments · operationId: enterprisePlatform_createSegment · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object enterprisePlatform_createSegment(String body)
    {
        return client.request("POST", "/api/v1/enterprise/crm/segments", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/enterprise/documents · operationId: enterprisePlatform_listDocs · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object enterprisePlatform_listDocs()
    {
        return client.request("GET", "/api/v1/enterprise/documents", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/enterprise/documents · operationId: enterprisePlatform_uploadDoc · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object enterprisePlatform_uploadDoc(String body)
    {
        return client.request("POST", "/api/v1/enterprise/documents", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/enterprise/documents/{id} · operationId: enterprisePlatform_getDoc · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object enterprisePlatform_getDoc(String id)
    {
        return client.request("GET", "/api/v1/enterprise/documents/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** GET /api/v1/enterprise/elevations · operationId: enterprisePlatform_listElevations · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object enterprisePlatform_listElevations()
    {
        return client.request("GET", "/api/v1/enterprise/elevations", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/enterprise/elevations · operationId: enterprisePlatform_requestElevation · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object enterprisePlatform_requestElevation(String body)
    {
        return client.request("POST", "/api/v1/enterprise/elevations", Map.of(), Map.of(), body);
    }

    /** PUT /api/v1/enterprise/elevations/{id}/decide · operationId: enterprisePlatform_decideElevation · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object enterprisePlatform_decideElevation(String id, String body)
    {
        return client.request("PUT", "/api/v1/enterprise/elevations/{id}/decide", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/enterprise/iam/abac-policies · operationId: enterprisePlatform_listAbacPolicies · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object enterprisePlatform_listAbacPolicies()
    {
        return client.request("GET", "/api/v1/enterprise/iam/abac-policies", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/enterprise/sso · operationId: enterprisePlatform_listSso · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object enterprisePlatform_listSso()
    {
        return client.request("GET", "/api/v1/enterprise/sso", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/enterprise/sso · operationId: enterprisePlatform_upsertSso · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object enterprisePlatform_upsertSso(String body)
    {
        return client.request("POST", "/api/v1/enterprise/sso", Map.of(), Map.of(), body);
    }

    /** PUT /api/v1/enterprise/sso/{provider} · operationId: enterprisePlatform_toggleSso · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object enterprisePlatform_toggleSso(String provider, String body)
    {
        return client.request("PUT", "/api/v1/enterprise/sso/{provider}", WmpcClient.of("provider", provider), Map.of(), body);
    }

    /** POST /api/v1/erp/conflicts/{conflictId}/resolve · operationId: erpIntegration_resolveConflict · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object erpIntegration_resolveConflict(String conflictId, String body)
    {
        return client.request("POST", "/api/v1/erp/conflicts/{conflictId}/resolve", WmpcClient.of("conflictId", conflictId), Map.of(), body);
    }

    /** GET /api/v1/erp/integrations · operationId: erpIntegration_listIntegrations · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object erpIntegration_listIntegrations()
    {
        return client.request("GET", "/api/v1/erp/integrations", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/erp/integrations · operationId: erpIntegration_createIntegration · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object erpIntegration_createIntegration(String body)
    {
        return client.request("POST", "/api/v1/erp/integrations", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/erp/integrations/{id}/conflicts · operationId: erpIntegration_listConflicts · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object erpIntegration_listConflicts(String id)
    {
        return client.request("GET", "/api/v1/erp/integrations/{id}/conflicts", WmpcClient.of("id", id), Map.of(), null);
    }

    /** POST /api/v1/erp/integrations/{id}/mapping-rules · operationId: erpIntegration_createMapping · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object erpIntegration_createMapping(String id, String body)
    {
        return client.request("POST", "/api/v1/erp/integrations/{id}/mapping-rules", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/erp/integrations/{id}/sync-logs · operationId: erpIntegration_listSyncLogs · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object erpIntegration_listSyncLogs(String id)
    {
        return client.request("GET", "/api/v1/erp/integrations/{id}/sync-logs", WmpcClient.of("id", id), Map.of(), null);
    }

    /** GET /api/v1/escrow · operationId: escrow_listEscrow · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object escrow_listEscrow()
    {
        return client.request("GET", "/api/v1/escrow", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/escrow/{id}/freeze · operationId: escrow_freezeEscrow · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object escrow_freezeEscrow(String id, String body)
    {
        return client.request("POST", "/api/v1/escrow/{id}/freeze", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/escrow/{id}/refund · operationId: escrow_refundEscrow · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object escrow_refundEscrow(String id, String body)
    {
        return client.request("POST", "/api/v1/escrow/{id}/refund", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/escrow/{id}/release · operationId: escrow_releaseEscrow · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object escrow_releaseEscrow(String id, String body)
    {
        return client.request("POST", "/api/v1/escrow/{id}/release", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/escrow/{id}/unfreeze · operationId: escrow_unfreezeEscrow · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object escrow_unfreezeEscrow(String id, String body)
    {
        return client.request("POST", "/api/v1/escrow/{id}/unfreeze", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/escrow/stats · operationId: escrow_getEscrowStats · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object escrow_getEscrowStats()
    {
        return client.request("GET", "/api/v1/escrow/stats", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/esg/carbon · operationId: esgIntelligence_listCarbon · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object esgIntelligence_listCarbon()
    {
        return client.request("GET", "/api/v1/esg/carbon", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/esg/carbon · operationId: esgIntelligence_recordCarbon · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object esgIntelligence_recordCarbon(String body)
    {
        return client.request("POST", "/api/v1/esg/carbon", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/esg/carbon-goals · operationId: esgIntelligence_createGoal · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object esgIntelligence_createGoal(String body)
    {
        return client.request("POST", "/api/v1/esg/carbon-goals", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/esg/metrics · operationId: esgIntelligence_recordMetric · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object esgIntelligence_recordMetric(String body)
    {
        return client.request("POST", "/api/v1/esg/metrics", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/esg/reports · operationId: esgIntelligence_listReports · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object esgIntelligence_listReports()
    {
        return client.request("GET", "/api/v1/esg/reports", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/esg/reports · operationId: esgIntelligence_upsertReport · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object esgIntelligence_upsertReport(String body)
    {
        return client.request("POST", "/api/v1/esg/reports", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/events · operationId: event_listEvents · public endpoint (no bearer token required) */
    public Object event_listEvents()
    {
        return client.request("GET", "/api/v1/events", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/events · operationId: event_createEvent · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object event_createEvent(String body)
    {
        return client.request("POST", "/api/v1/events", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/events/{id} · operationId: event_getEvent · public endpoint (no bearer token required) */
    public Object event_getEvent(String id)
    {
        return client.request("GET", "/api/v1/events/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** PUT /api/v1/events/{id} · operationId: event_updateEvent · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object event_updateEvent(String id, String body)
    {
        return client.request("PUT", "/api/v1/events/{id}", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/events/{id}/publish · operationId: event_publishEvent · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object event_publishEvent(String id, String body)
    {
        return client.request("POST", "/api/v1/events/{id}/publish", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/events/{id}/purchase · operationId: event_purchaseTickets · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object event_purchaseTickets(String id, String body)
    {
        return client.request("POST", "/api/v1/events/{id}/purchase", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/events/{id}/tickets · operationId: event_createTicketType · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object event_createTicketType(String id, String body)
    {
        return client.request("POST", "/api/v1/events/{id}/tickets", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/events/{id}/waitlist · operationId: event_joinWaitlist · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object event_joinWaitlist(String id, String body)
    {
        return client.request("POST", "/api/v1/events/{id}/waitlist", WmpcClient.of("id", id), Map.of(), body);
    }

    /** DELETE /api/v1/events/{id}/waitlist · operationId: event_leaveWaitlist · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object event_leaveWaitlist(String id)
    {
        return client.request("DELETE", "/api/v1/events/{id}/waitlist", WmpcClient.of("id", id), Map.of(), null);
    }

    /** GET /api/v1/events/admin/all · operationId: event_adminListEvents · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object event_adminListEvents()
    {
        return client.request("GET", "/api/v1/events/admin/all", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/events/admin/ticket-cleanup · operationId: event_get_admin_ticket_cleanup · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object event_get_admin_ticket_cleanup()
    {
        return client.request("GET", "/api/v1/events/admin/ticket-cleanup", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/events/admin/ticket-cleanup/{id}/override · operationId: event_post_admin_ticket_cleanup_id_override · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object event_post_admin_ticket_cleanup_id_override(String id, String body)
    {
        return client.request("POST", "/api/v1/events/admin/ticket-cleanup/{id}/override", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/events/admin/ticket-cleanup/summary · operationId: event_get_admin_ticket_cleanup_summary · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object event_get_admin_ticket_cleanup_summary()
    {
        return client.request("GET", "/api/v1/events/admin/ticket-cleanup/summary", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/events/check-in/scan · operationId: event_checkIn · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object event_checkIn(String body)
    {
        return client.request("POST", "/api/v1/events/check-in/scan", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/events/media · operationId: event_uploadEventCoverImage · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object event_uploadEventCoverImage(String body)
    {
        return client.request("POST", "/api/v1/events/media", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/events/my/tickets · operationId: event_myTickets · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object event_myTickets()
    {
        return client.request("GET", "/api/v1/events/my/tickets", Map.of(), Map.of(), null);
    }

    /** PUT /api/v1/events/tickets/{id} · operationId: event_updateTicketType · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object event_updateTicketType(String id, String body)
    {
        return client.request("PUT", "/api/v1/events/tickets/{id}", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/events/vendor/my · operationId: event_vendorEvents · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object event_vendorEvents()
    {
        return client.request("GET", "/api/v1/events/vendor/my", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/experiments/experiments · operationId: experimentation_listExperiments · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object experimentation_listExperiments()
    {
        return client.request("GET", "/api/v1/experiments/experiments", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/experiments/experiments · operationId: experimentation_createExperiment · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object experimentation_createExperiment(String body)
    {
        return client.request("POST", "/api/v1/experiments/experiments", Map.of(), Map.of(), body);
    }

    /** PATCH /api/v1/experiments/experiments/{id}/status · operationId: experimentation_updateStatus · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object experimentation_updateStatus(String id, String body)
    {
        return client.request("PATCH", "/api/v1/experiments/experiments/{id}/status", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/experiments/metrics · operationId: experimentation_recordMetric · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object experimentation_recordMetric(String body)
    {
        return client.request("POST", "/api/v1/experiments/metrics", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/experiments/variants · operationId: experimentation_addVariant · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object experimentation_addVariant(String body)
    {
        return client.request("POST", "/api/v1/experiments/variants", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/external-gift-card-payments/attempts · operationId: externalGiftCardPayment_listAttempts · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object externalGiftCardPayment_listAttempts()
    {
        return client.request("GET", "/api/v1/external-gift-card-payments/attempts", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/external-gift-card-payments/chargebacks · operationId: externalGiftCardPayment_listChargebacks · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object externalGiftCardPayment_listChargebacks()
    {
        return client.request("GET", "/api/v1/external-gift-card-payments/chargebacks", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/external-gift-card-payments/chargebacks · operationId: externalGiftCardPayment_openChargeback · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object externalGiftCardPayment_openChargeback(String body)
    {
        return client.request("POST", "/api/v1/external-gift-card-payments/chargebacks", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/external-gift-card-payments/chargebacks/{id}/resolve · operationId: externalGiftCardPayment_resolveChargeback · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object externalGiftCardPayment_resolveChargeback(String id, String body)
    {
        return client.request("POST", "/api/v1/external-gift-card-payments/chargebacks/{id}/resolve", WmpcClient.of("id", id), Map.of(), body);
    }

    /** PATCH /api/v1/external-gift-card-payments/onboarding · operationId: externalGiftCardPayment_updateOnboarding · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object externalGiftCardPayment_updateOnboarding(String body)
    {
        return client.request("PATCH", "/api/v1/external-gift-card-payments/onboarding", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/external-gift-card-payments/payments · operationId: externalGiftCardPayment_listPayments · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object externalGiftCardPayment_listPayments()
    {
        return client.request("GET", "/api/v1/external-gift-card-payments/payments", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/external-gift-card-payments/payments · operationId: externalGiftCardPayment_createPayment · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object externalGiftCardPayment_createPayment(String body)
    {
        return client.request("POST", "/api/v1/external-gift-card-payments/payments", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/external-gift-card-payments/payments/{id} · operationId: externalGiftCardPayment_getPayment · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object externalGiftCardPayment_getPayment(String id)
    {
        return client.request("GET", "/api/v1/external-gift-card-payments/payments/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** POST /api/v1/external-gift-card-payments/payments/{id}/authorize · operationId: externalGiftCardPayment_authorizePayment · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object externalGiftCardPayment_authorizePayment(String id, String body)
    {
        return client.request("POST", "/api/v1/external-gift-card-payments/payments/{id}/authorize", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/external-gift-card-payments/payments/{id}/cancel · operationId: externalGiftCardPayment_cancelPayment · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object externalGiftCardPayment_cancelPayment(String id, String body)
    {
        return client.request("POST", "/api/v1/external-gift-card-payments/payments/{id}/cancel", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/external-gift-card-payments/payments/{id}/capture · operationId: externalGiftCardPayment_capturePayment · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object externalGiftCardPayment_capturePayment(String id, String body)
    {
        return client.request("POST", "/api/v1/external-gift-card-payments/payments/{id}/capture", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/external-gift-card-payments/payments/{id}/refunds · operationId: externalGiftCardPayment_refundPayment · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object externalGiftCardPayment_refundPayment(String id, String body)
    {
        return client.request("POST", "/api/v1/external-gift-card-payments/payments/{id}/refunds", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/external-gift-card-payments/payments/{id}/verify · operationId: externalGiftCardPayment_verifyCard · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object externalGiftCardPayment_verifyCard(String id, String body)
    {
        return client.request("POST", "/api/v1/external-gift-card-payments/payments/{id}/verify", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/external-gift-card-payments/settlement-schedules · operationId: externalGiftCardPayment_listSchedules · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object externalGiftCardPayment_listSchedules()
    {
        return client.request("GET", "/api/v1/external-gift-card-payments/settlement-schedules", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/external-gift-card-payments/settlement-schedules · operationId: externalGiftCardPayment_upsertSchedule · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object externalGiftCardPayment_upsertSchedule(String body)
    {
        return client.request("POST", "/api/v1/external-gift-card-payments/settlement-schedules", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/external-gift-card-payments/settlements · operationId: externalGiftCardPayment_listSettlements · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object externalGiftCardPayment_listSettlements()
    {
        return client.request("GET", "/api/v1/external-gift-card-payments/settlements", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/external-gift-card-payments/settlements · operationId: externalGiftCardPayment_createSettlement · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object externalGiftCardPayment_createSettlement(String body)
    {
        return client.request("POST", "/api/v1/external-gift-card-payments/settlements", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/external-gift-card-payments/settlements/{id}/hold · operationId: externalGiftCardPayment_holdSettlement · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object externalGiftCardPayment_holdSettlement(String id, String body)
    {
        return client.request("POST", "/api/v1/external-gift-card-payments/settlements/{id}/hold", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/external-gift-card-payments/settlements/{id}/release · operationId: externalGiftCardPayment_releaseSettlement · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object externalGiftCardPayment_releaseSettlement(String id, String body)
    {
        return client.request("POST", "/api/v1/external-gift-card-payments/settlements/{id}/release", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/external-gift-card-payments/settlements/{id}/settle · operationId: externalGiftCardPayment_settleSettlement · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object externalGiftCardPayment_settleSettlement(String id, String body)
    {
        return client.request("POST", "/api/v1/external-gift-card-payments/settlements/{id}/settle", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/external-gift-cards/admin/monitoring · operationId: externalGiftCardMarketplace_adminMonitoring · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object externalGiftCardMarketplace_adminMonitoring()
    {
        return client.request("GET", "/api/v1/external-gift-cards/admin/monitoring", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/external-gift-cards/admin/orders · operationId: externalGiftCardMarketplace_adminOrders · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object externalGiftCardMarketplace_adminOrders()
    {
        return client.request("GET", "/api/v1/external-gift-cards/admin/orders", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/external-gift-cards/admin/pricing · operationId: externalGiftCardMarketplace_adminPricing · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object externalGiftCardMarketplace_adminPricing()
    {
        return client.request("GET", "/api/v1/external-gift-cards/admin/pricing", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/external-gift-cards/admin/pricing · operationId: externalGiftCardMarketplace_adminUpsertPricing · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object externalGiftCardMarketplace_adminUpsertPricing(String body)
    {
        return client.request("POST", "/api/v1/external-gift-cards/admin/pricing", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/external-gift-cards/admin/providers · operationId: externalGiftCardMarketplace_adminProviders · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object externalGiftCardMarketplace_adminProviders()
    {
        return client.request("GET", "/api/v1/external-gift-cards/admin/providers", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/external-gift-cards/admin/providers · operationId: externalGiftCardMarketplace_adminUpsertProvider · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object externalGiftCardMarketplace_adminUpsertProvider(String body)
    {
        return client.request("POST", "/api/v1/external-gift-cards/admin/providers", Map.of(), Map.of(), body);
    }

    /** PUT /api/v1/external-gift-cards/admin/providers/{id}/commercial-approval · operationId: externalGiftCardMarketplace_adminProviderCommercialApproval · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object externalGiftCardMarketplace_adminProviderCommercialApproval(String id, String body)
    {
        return client.request("PUT", "/api/v1/external-gift-cards/admin/providers/{id}/commercial-approval", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/external-gift-cards/admin/providers/{id}/credentials · operationId: externalGiftCardMarketplace_adminProviderCredentials · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object externalGiftCardMarketplace_adminProviderCredentials(String id, String body)
    {
        return client.request("POST", "/api/v1/external-gift-cards/admin/providers/{id}/credentials", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/external-gift-cards/admin/providers/{id}/sync · operationId: externalGiftCardMarketplace_adminSyncCatalog · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object externalGiftCardMarketplace_adminSyncCatalog(String id, String body)
    {
        return client.request("POST", "/api/v1/external-gift-cards/admin/providers/{id}/sync", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/external-gift-cards/admin/providers/{id}/test-connection · operationId: externalGiftCardMarketplace_adminTestConnection · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object externalGiftCardMarketplace_adminTestConnection(String id, String body)
    {
        return client.request("POST", "/api/v1/external-gift-cards/admin/providers/{id}/test-connection", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/external-gift-cards/admin/syncs · operationId: externalGiftCardMarketplace_adminSyncs · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object externalGiftCardMarketplace_adminSyncs()
    {
        return client.request("GET", "/api/v1/external-gift-cards/admin/syncs", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/external-gift-cards/brands · operationId: externalGiftCardMarketplace_listBrands · public endpoint (no bearer token required) */
    public Object externalGiftCardMarketplace_listBrands()
    {
        return client.request("GET", "/api/v1/external-gift-cards/brands", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/external-gift-cards/catalog · operationId: externalGiftCardMarketplace_listCatalog · public endpoint (no bearer token required) */
    public Object externalGiftCardMarketplace_listCatalog()
    {
        return client.request("GET", "/api/v1/external-gift-cards/catalog", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/external-gift-cards/facets · operationId: externalGiftCardMarketplace_facets · public endpoint (no bearer token required) */
    public Object externalGiftCardMarketplace_facets()
    {
        return client.request("GET", "/api/v1/external-gift-cards/facets", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/external-gift-cards/my-gift-cards · operationId: externalGiftCardMarketplace_myGiftCards · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object externalGiftCardMarketplace_myGiftCards()
    {
        return client.request("GET", "/api/v1/external-gift-cards/my-gift-cards", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/external-gift-cards/orders · operationId: externalGiftCardMarketplace_createOrder · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object externalGiftCardMarketplace_createOrder(String body)
    {
        return client.request("POST", "/api/v1/external-gift-cards/orders", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/external-gift-cards/orders/{orderRef} · operationId: externalGiftCardMarketplace_getOrder · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object externalGiftCardMarketplace_getOrder(String orderRef)
    {
        return client.request("GET", "/api/v1/external-gift-cards/orders/{orderRef}", WmpcClient.of("orderRef", orderRef), Map.of(), null);
    }

    /** GET /api/v1/external-gift-cards/products/{id} · operationId: externalGiftCardMarketplace_getProduct · public endpoint (no bearer token required) */
    public Object externalGiftCardMarketplace_getProduct(String id)
    {
        return client.request("GET", "/api/v1/external-gift-cards/products/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** GET /api/v1/external-gift-cards/products/{id}/quote · operationId: externalGiftCardMarketplace_quote · public endpoint (no bearer token required) */
    public Object externalGiftCardMarketplace_quote(String id)
    {
        return client.request("GET", "/api/v1/external-gift-cards/products/{id}/quote", WmpcClient.of("id", id), Map.of(), null);
    }

    /** POST /api/v1/external-gift-cards/webhooks/{provider} · operationId: externalGiftCardMarketplace_webhook · public endpoint (no bearer token required) */
    public Object externalGiftCardMarketplace_webhook(String provider, String body)
    {
        return client.request("POST", "/api/v1/external-gift-cards/webhooks/{provider}", WmpcClient.of("provider", provider), Map.of(), body);
    }

    /** GET /api/v1/feature-flags · operationId: featureFlag_resolveFlags · public endpoint (no bearer token required) */
    public Object featureFlag_resolveFlags()
    {
        return client.request("GET", "/api/v1/feature-flags", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/feature-flags/admin · operationId: featureFlag_listFlags · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object featureFlag_listFlags()
    {
        return client.request("GET", "/api/v1/feature-flags/admin", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/feature-flags/admin · operationId: featureFlag_upsertFlag · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object featureFlag_upsertFlag(String body)
    {
        return client.request("POST", "/api/v1/feature-flags/admin", Map.of(), Map.of(), body);
    }

    /** DELETE /api/v1/feature-flags/admin/{key} · operationId: featureFlag_deleteFlag · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object featureFlag_deleteFlag(String key)
    {
        return client.request("DELETE", "/api/v1/feature-flags/admin/{key}", WmpcClient.of("key", key), Map.of(), null);
    }

    /** POST /api/v1/feature-management/accessibility-audits · operationId: featureManagement_createAccessibilityAudit · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object featureManagement_createAccessibilityAudit(String body)
    {
        return client.request("POST", "/api/v1/feature-management/accessibility-audits", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/feature-management/kill-switches · operationId: featureManagement_listKillSwitches · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object featureManagement_listKillSwitches()
    {
        return client.request("GET", "/api/v1/feature-management/kill-switches", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/feature-management/kill-switches · operationId: featureManagement_killSwitch · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object featureManagement_killSwitch(String body)
    {
        return client.request("POST", "/api/v1/feature-management/kill-switches", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/feature-management/rollouts · operationId: featureManagement_createRollout · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object featureManagement_createRollout(String body)
    {
        return client.request("POST", "/api/v1/feature-management/rollouts", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/feature-management/rollouts/{id}/complete · operationId: featureManagement_completeRollout · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object featureManagement_completeRollout(String id, String body)
    {
        return client.request("POST", "/api/v1/feature-management/rollouts/{id}/complete", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/feature-management/rollouts/{id}/start · operationId: featureManagement_startRollout · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object featureManagement_startRollout(String id, String body)
    {
        return client.request("POST", "/api/v1/feature-management/rollouts/{id}/start", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/feature-management/sustainability/carbon-footprint · operationId: featureManagement_carbonFootprint · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object featureManagement_carbonFootprint(String body)
    {
        return client.request("POST", "/api/v1/feature-management/sustainability/carbon-footprint", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/feature-management/sustainability/metrics · operationId: featureManagement_sustainabilityMetrics · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object featureManagement_sustainabilityMetrics()
    {
        return client.request("GET", "/api/v1/feature-management/sustainability/metrics", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/financial-crime/aml-monitoring · operationId: financialCrime_monitor · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object financialCrime_monitor(String body)
    {
        return client.request("POST", "/api/v1/financial-crime/aml-monitoring", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/financial-crime/checks · operationId: financialCrime_listChecks · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object financialCrime_listChecks()
    {
        return client.request("GET", "/api/v1/financial-crime/checks", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/financial-crime/checks · operationId: financialCrime_createCheck · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object financialCrime_createCheck(String body)
    {
        return client.request("POST", "/api/v1/financial-crime/checks", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/financial-events · operationId: financialEvents_listEvents · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object financialEvents_listEvents()
    {
        return client.request("GET", "/api/v1/financial-events", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/financial-events/{id} · operationId: financialEvents_getEvent · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object financialEvents_getEvent(String id)
    {
        return client.request("GET", "/api/v1/financial-events/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** POST /api/v1/financial-events/{id}/replay · operationId: financialEvents_replay · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object financialEvents_replay(String id, String body)
    {
        return client.request("POST", "/api/v1/financial-events/{id}/replay", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/financial-events/consumers · operationId: financialEvents_consumers · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object financialEvents_consumers()
    {
        return client.request("GET", "/api/v1/financial-events/consumers", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/financial-events/dashboard · operationId: financialEvents_dashboard · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object financialEvents_dashboard()
    {
        return client.request("GET", "/api/v1/financial-events/dashboard", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/finops/budget-alerts · operationId: finOps_upsertAlert · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object finOps_upsertAlert(String body)
    {
        return client.request("POST", "/api/v1/finops/budget-alerts", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/finops/costs · operationId: finOps_listCosts · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object finOps_listCosts()
    {
        return client.request("GET", "/api/v1/finops/costs", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/finops/costs · operationId: finOps_recordCost · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object finOps_recordCost(String body)
    {
        return client.request("POST", "/api/v1/finops/costs", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/finops/forecasts · operationId: finOps_upsertForecast · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object finOps_upsertForecast(String body)
    {
        return client.request("POST", "/api/v1/finops/forecasts", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/flash-sales · operationId: flashSale_listFlashSales · public endpoint (no bearer token required) */
    public Object flashSale_listFlashSales()
    {
        return client.request("GET", "/api/v1/flash-sales", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/flash-sales · operationId: flashSale_createFlashSale · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object flashSale_createFlashSale(String body)
    {
        return client.request("POST", "/api/v1/flash-sales", Map.of(), Map.of(), body);
    }

    /** DELETE /api/v1/flash-sales/{productId} · operationId: flashSale_stopFlashSale · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object flashSale_stopFlashSale(String productId)
    {
        return client.request("DELETE", "/api/v1/flash-sales/{productId}", WmpcClient.of("productId", productId), Map.of(), null);
    }

    /** GET /api/v1/flights/airlines · operationId: flight_listAirlines · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object flight_listAirlines()
    {
        return client.request("GET", "/api/v1/flights/airlines", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/flights/airlines/{airlineCode}/coverage · operationId: flight_airlineCoverage · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object flight_airlineCoverage(String airlineCode)
    {
        return client.request("GET", "/api/v1/flights/airlines/{airlineCode}/coverage", WmpcClient.of("airlineCode", airlineCode), Map.of(), null);
    }

    /** GET /api/v1/flights/airports · operationId: flight_listAirports · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object flight_listAirports()
    {
        return client.request("GET", "/api/v1/flights/airports", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/flights/bookings · operationId: flight_listBookings · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object flight_listBookings()
    {
        return client.request("GET", "/api/v1/flights/bookings", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/flights/bookings · operationId: flight_createBooking · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object flight_createBooking(String body)
    {
        return client.request("POST", "/api/v1/flights/bookings", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/flights/bookings/{bookingRef} · operationId: flight_getBooking · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object flight_getBooking(String bookingRef)
    {
        return client.request("GET", "/api/v1/flights/bookings/{bookingRef}", WmpcClient.of("bookingRef", bookingRef), Map.of(), null);
    }

    /** POST /api/v1/flights/bookings/{bookingRef}/cancel · operationId: flight_cancelBooking · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object flight_cancelBooking(String bookingRef, String body)
    {
        return client.request("POST", "/api/v1/flights/bookings/{bookingRef}/cancel", WmpcClient.of("bookingRef", bookingRef), Map.of(), body);
    }

    /** POST /api/v1/flights/bookings/{bookingRef}/confirm-payment · operationId: flight_confirmPayment · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object flight_confirmPayment(String bookingRef, String body)
    {
        return client.request("POST", "/api/v1/flights/bookings/{bookingRef}/confirm-payment", WmpcClient.of("bookingRef", bookingRef), Map.of(), body);
    }

    /** POST /api/v1/flights/bookings/{bookingRef}/pay · operationId: flight_initiatePayment · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object flight_initiatePayment(String bookingRef, String body)
    {
        return client.request("POST", "/api/v1/flights/bookings/{bookingRef}/pay", WmpcClient.of("bookingRef", bookingRef), Map.of(), body);
    }

    /** POST /api/v1/flights/bookings/{bookingRef}/requests · operationId: flight_createRequest · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object flight_createRequest(String bookingRef, String body)
    {
        return client.request("POST", "/api/v1/flights/bookings/{bookingRef}/requests", WmpcClient.of("bookingRef", bookingRef), Map.of(), body);
    }

    /** GET /api/v1/flights/bookings/{bookingRef}/ticket.pdf · operationId: flight_downloadTicket · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object flight_downloadTicket(String bookingRef)
    {
        return client.request("GET", "/api/v1/flights/bookings/{bookingRef}/ticket.pdf", WmpcClient.of("bookingRef", bookingRef), Map.of(), null);
    }

    /** GET /api/v1/flights/offers/{offerRef} · operationId: flight_getOffer · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object flight_getOffer(String offerRef)
    {
        return client.request("GET", "/api/v1/flights/offers/{offerRef}", WmpcClient.of("offerRef", offerRef), Map.of(), null);
    }

    /** GET /api/v1/flights/requests · operationId: flight_listRequests · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object flight_listRequests()
    {
        return client.request("GET", "/api/v1/flights/requests", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/flights/search · operationId: flight_search · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object flight_search(String body)
    {
        return client.request("POST", "/api/v1/flights/search", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/food/dishes · operationId: food_createDish · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object food_createDish(String body)
    {
        return client.request("POST", "/api/v1/food/dishes", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/food/kitchen · operationId: food_listKitchenQueue · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object food_listKitchenQueue()
    {
        return client.request("GET", "/api/v1/food/kitchen", Map.of(), Map.of(), null);
    }

    /** PUT /api/v1/food/kitchen/{orderId}/advance · operationId: food_advanceKitchenOrder · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object food_advanceKitchenOrder(String orderId, String body)
    {
        return client.request("PUT", "/api/v1/food/kitchen/{orderId}/advance", WmpcClient.of("orderId", orderId), Map.of(), body);
    }

    /** POST /api/v1/food/menu-categories · operationId: food_createMenuCategory · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object food_createMenuCategory(String body)
    {
        return client.request("POST", "/api/v1/food/menu-categories", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/food/menus · operationId: food_listMyMenus · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object food_listMyMenus()
    {
        return client.request("GET", "/api/v1/food/menus", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/food/menus · operationId: food_createMenu · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object food_createMenu(String body)
    {
        return client.request("POST", "/api/v1/food/menus", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/food/vendors · operationId: food_listFoodVendors · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object food_listFoodVendors()
    {
        return client.request("GET", "/api/v1/food/vendors", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/food/vendors/{vendorId}/menu · operationId: food_getVendorMenu · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object food_getVendorMenu(String vendorId)
    {
        return client.request("GET", "/api/v1/food/vendors/{vendorId}/menu", WmpcClient.of("vendorId", vendorId), Map.of(), null);
    }

    /** GET /api/v1/food/vendors/{vendorId}/profile · operationId: food_getFoodVendorProfile · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object food_getFoodVendorProfile(String vendorId)
    {
        return client.request("GET", "/api/v1/food/vendors/{vendorId}/profile", WmpcClient.of("vendorId", vendorId), Map.of(), null);
    }

    /** POST /api/v1/food/vendors/{vendorId}/requests · operationId: food_createFoodRequest · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object food_createFoodRequest(String vendorId, String body)
    {
        return client.request("POST", "/api/v1/food/vendors/{vendorId}/requests", WmpcClient.of("vendorId", vendorId), Map.of(), body);
    }

    /** POST /api/v1/forms-builder/forms/from-template · operationId: formsBuilder_createFromTemplate · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object formsBuilder_createFromTemplate(String body)
    {
        return client.request("POST", "/api/v1/forms-builder/forms/from-template", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/forms-builder/templates · operationId: formsBuilder_listTemplates · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object formsBuilder_listTemplates()
    {
        return client.request("GET", "/api/v1/forms-builder/templates", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/forms-builder/templates · operationId: formsBuilder_createTemplate · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object formsBuilder_createTemplate(String body)
    {
        return client.request("POST", "/api/v1/forms-builder/templates", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/forum/categories · operationId: forum_listCategories · public endpoint (no bearer token required) */
    public Object forum_listCategories()
    {
        return client.request("GET", "/api/v1/forum/categories", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/forum/categories · operationId: forum_createCategory · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object forum_createCategory(String body)
    {
        return client.request("POST", "/api/v1/forum/categories", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/forum/topics · operationId: forum_listTopics · public endpoint (no bearer token required) */
    public Object forum_listTopics()
    {
        return client.request("GET", "/api/v1/forum/topics", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/forum/topics · operationId: forum_createTopic · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object forum_createTopic(String body)
    {
        return client.request("POST", "/api/v1/forum/topics", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/forum/topics/{id} · operationId: forum_getTopic · public endpoint (no bearer token required) */
    public Object forum_getTopic(String id)
    {
        return client.request("GET", "/api/v1/forum/topics/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** GET /api/v1/forum/topics/{topicId}/posts · operationId: forum_listPosts · public endpoint (no bearer token required) */
    public Object forum_listPosts(String topicId)
    {
        return client.request("GET", "/api/v1/forum/topics/{topicId}/posts", WmpcClient.of("topicId", topicId), Map.of(), null);
    }

    /** POST /api/v1/forum/topics/{topicId}/posts · operationId: forum_createPost · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object forum_createPost(String topicId, String body)
    {
        return client.request("POST", "/api/v1/forum/topics/{topicId}/posts", WmpcClient.of("topicId", topicId), Map.of(), body);
    }

    /** GET /api/v1/fraud · operationId: fraud_listFraudAlerts · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object fraud_listFraudAlerts()
    {
        return client.request("GET", "/api/v1/fraud", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/fraud/{id}/resolve · operationId: fraud_resolveFraudAlert · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object fraud_resolveFraudAlert(String id, String body)
    {
        return client.request("POST", "/api/v1/fraud/{id}/resolve", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/fraud/dashboard/at-risk · operationId: fraud_getAtRiskUsers · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object fraud_getAtRiskUsers()
    {
        return client.request("GET", "/api/v1/fraud/dashboard/at-risk", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/fraud/dashboard/breakdown · operationId: fraud_getFraudBreakdown · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object fraud_getFraudBreakdown()
    {
        return client.request("GET", "/api/v1/fraud/dashboard/breakdown", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/fraud/dashboard/trend · operationId: fraud_getFraudTrend · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object fraud_getFraudTrend()
    {
        return client.request("GET", "/api/v1/fraud/dashboard/trend", Map.of(), Map.of(), null);
    }

    /** PUT /api/v1/fraud/rules/{id} · operationId: fraud_updateFraudRule · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object fraud_updateFraudRule(String id, String body)
    {
        return client.request("PUT", "/api/v1/fraud/rules/{id}", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/fraud/score · operationId: fraud_scoreFraud · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object fraud_scoreFraud(String body)
    {
        return client.request("POST", "/api/v1/fraud/score", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/fraud/stats · operationId: fraud_getFraudStats · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object fraud_getFraudStats()
    {
        return client.request("GET", "/api/v1/fraud/stats", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/fulfillment/pick-lists · operationId: warehouse_listPicks · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object warehouse_listPicks()
    {
        return client.request("GET", "/api/v1/fulfillment/pick-lists", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/fulfillment/pick-lists · operationId: warehouse_createPick · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object warehouse_createPick(String body)
    {
        return client.request("POST", "/api/v1/fulfillment/pick-lists", Map.of(), Map.of(), body);
    }

    /** PUT /api/v1/fulfillment/pick-lists/{id} · operationId: warehouse_advancePick · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object warehouse_advancePick(String id, String body)
    {
        return client.request("PUT", "/api/v1/fulfillment/pick-lists/{id}", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/fulfillment/stock · operationId: warehouse_listStock · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object warehouse_listStock()
    {
        return client.request("GET", "/api/v1/fulfillment/stock", Map.of(), Map.of(), null);
    }

    /** PUT /api/v1/fulfillment/stock · operationId: warehouse_upsertStock · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object warehouse_upsertStock(String body)
    {
        return client.request("PUT", "/api/v1/fulfillment/stock", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/fulfillment/warehouses · operationId: warehouse_listWH · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object warehouse_listWH()
    {
        return client.request("GET", "/api/v1/fulfillment/warehouses", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/fulfillment/warehouses · operationId: warehouse_createWH · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object warehouse_createWH(String body)
    {
        return client.request("POST", "/api/v1/fulfillment/warehouses", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/gift-card-trading/admin/payouts/reconciliation/run · operationId: giftCardTrading_adminReconcileWithdrawals · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardTrading_adminReconcileWithdrawals(String body)
    {
        return client.request("POST", "/api/v1/gift-card-trading/admin/payouts/reconciliation/run", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/gift-card-trading/admin/payouts/withdrawals · operationId: giftCardTrading_adminWithdrawals · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardTrading_adminWithdrawals()
    {
        return client.request("GET", "/api/v1/gift-card-trading/admin/payouts/withdrawals", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/gift-card-trading/admin/products · operationId: giftCardTrading_adminProducts · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardTrading_adminProducts()
    {
        return client.request("GET", "/api/v1/gift-card-trading/admin/products", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/gift-card-trading/admin/products · operationId: giftCardTrading_adminUpsertProduct · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardTrading_adminUpsertProduct(String body)
    {
        return client.request("POST", "/api/v1/gift-card-trading/admin/products", Map.of(), Map.of(), body);
    }

    /** PATCH /api/v1/gift-card-trading/admin/products/{id} · operationId: giftCardTrading_adminUpsertProduct_2 · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardTrading_adminUpsertProduct_2(String id, String body)
    {
        return client.request("PATCH", "/api/v1/gift-card-trading/admin/products/{id}", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/gift-card-trading/admin/providers · operationId: giftCardTrading_adminProviders · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardTrading_adminProviders()
    {
        return client.request("GET", "/api/v1/gift-card-trading/admin/providers", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/gift-card-trading/admin/providers · operationId: giftCardTrading_adminSaveProvider · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardTrading_adminSaveProvider(String body)
    {
        return client.request("POST", "/api/v1/gift-card-trading/admin/providers", Map.of(), Map.of(), body);
    }

    /** PATCH /api/v1/gift-card-trading/admin/providers/{id} · operationId: giftCardTrading_adminSaveProvider_2 · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardTrading_adminSaveProvider_2(String id, String body)
    {
        return client.request("PATCH", "/api/v1/gift-card-trading/admin/providers/{id}", WmpcClient.of("id", id), Map.of(), body);
    }

    /** PUT /api/v1/gift-card-trading/admin/providers/{id}/secrets · operationId: giftCardTrading_adminProviderSecrets · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardTrading_adminProviderSecrets(String id, String body)
    {
        return client.request("PUT", "/api/v1/gift-card-trading/admin/providers/{id}/secrets", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/gift-card-trading/admin/providers/{id}/sync · operationId: giftCardTrading_adminSyncProvider · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardTrading_adminSyncProvider(String id, String body)
    {
        return client.request("POST", "/api/v1/gift-card-trading/admin/providers/{id}/sync", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/gift-card-trading/admin/providers/{id}/test · operationId: giftCardTrading_adminTestProvider · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardTrading_adminTestProvider(String id, String body)
    {
        return client.request("POST", "/api/v1/gift-card-trading/admin/providers/{id}/test", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/gift-card-trading/admin/reconciliation · operationId: giftCardTrading_adminReconciliation · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardTrading_adminReconciliation()
    {
        return client.request("GET", "/api/v1/gift-card-trading/admin/reconciliation", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/gift-card-trading/admin/reconciliation/run · operationId: giftCardTrading_adminReconciliation_2 · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardTrading_adminReconciliation_2(String body)
    {
        return client.request("POST", "/api/v1/gift-card-trading/admin/reconciliation/run", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/gift-card-trading/admin/redemptions · operationId: giftCardTrading_adminRedemptions · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardTrading_adminRedemptions()
    {
        return client.request("GET", "/api/v1/gift-card-trading/admin/redemptions", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/gift-card-trading/admin/redemptions/{id}/transition · operationId: giftCardTrading_adminTransition · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardTrading_adminTransition(String id, String body)
    {
        return client.request("POST", "/api/v1/gift-card-trading/admin/redemptions/{id}/transition", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/gift-card-trading/admin/withdrawal-policy · operationId: giftCardTrading_adminWithdrawalPolicy · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardTrading_adminWithdrawalPolicy()
    {
        return client.request("GET", "/api/v1/gift-card-trading/admin/withdrawal-policy", Map.of(), Map.of(), null);
    }

    /** PUT /api/v1/gift-card-trading/admin/withdrawal-policy · operationId: giftCardTrading_adminSaveWithdrawalPolicy · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardTrading_adminSaveWithdrawalPolicy(String body)
    {
        return client.request("PUT", "/api/v1/gift-card-trading/admin/withdrawal-policy", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/gift-card-trading/admin/withdrawals/{id}/retry · operationId: giftCardTrading_adminRetryWithdrawal · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardTrading_adminRetryWithdrawal(String id, String body)
    {
        return client.request("POST", "/api/v1/gift-card-trading/admin/withdrawals/{id}/retry", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/gift-card-trading/admin/withdrawals/{id}/review · operationId: giftCardTrading_adminReviewWithdrawal · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardTrading_adminReviewWithdrawal(String id, String body)
    {
        return client.request("POST", "/api/v1/gift-card-trading/admin/withdrawals/{id}/review", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/gift-card-trading/admin/withdrawals/pause · operationId: giftCardTrading_adminWithdrawalPause · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardTrading_adminWithdrawalPause(String body)
    {
        return client.request("POST", "/api/v1/gift-card-trading/admin/withdrawals/pause", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/gift-card-trading/admin/withdrawals/process-now · operationId: giftCardTrading_adminProcessWithdrawals · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardTrading_adminProcessWithdrawals(String body)
    {
        return client.request("POST", "/api/v1/gift-card-trading/admin/withdrawals/process-now", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/gift-card-trading/admin/withdrawals/queue · operationId: giftCardTrading_adminWithdrawalQueue · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardTrading_adminWithdrawalQueue()
    {
        return client.request("GET", "/api/v1/gift-card-trading/admin/withdrawals/queue", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/gift-card-trading/admin/withdrawals/summary · operationId: giftCardTrading_adminWithdrawalSummary · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardTrading_adminWithdrawalSummary()
    {
        return client.request("GET", "/api/v1/gift-card-trading/admin/withdrawals/summary", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/gift-card-trading/payouts/bank-accounts · operationId: giftCardTrading_myBankAccounts · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardTrading_myBankAccounts()
    {
        return client.request("GET", "/api/v1/gift-card-trading/payouts/bank-accounts", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/gift-card-trading/payouts/bank-accounts · operationId: giftCardTrading_post_payouts_bank_accounts · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardTrading_post_payouts_bank_accounts(String body)
    {
        return client.request("POST", "/api/v1/gift-card-trading/payouts/bank-accounts", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/gift-card-trading/payouts/banks · operationId: giftCardTrading_banks · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardTrading_banks()
    {
        return client.request("GET", "/api/v1/gift-card-trading/payouts/banks", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/gift-card-trading/payouts/withdrawability · operationId: giftCardTrading_myWithdrawability · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardTrading_myWithdrawability()
    {
        return client.request("GET", "/api/v1/gift-card-trading/payouts/withdrawability", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/gift-card-trading/payouts/withdrawals · operationId: giftCardTrading_myWithdrawals · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardTrading_myWithdrawals()
    {
        return client.request("GET", "/api/v1/gift-card-trading/payouts/withdrawals", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/gift-card-trading/payouts/withdrawals · operationId: giftCardTrading_post_payouts_withdrawals · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardTrading_post_payouts_withdrawals(String body)
    {
        return client.request("POST", "/api/v1/gift-card-trading/payouts/withdrawals", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/gift-card-trading/payouts/withdrawals/{id}/verify · operationId: giftCardTrading_verifyWithdrawal · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardTrading_verifyWithdrawal(String id, String body)
    {
        return client.request("POST", "/api/v1/gift-card-trading/payouts/withdrawals/{id}/verify", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/gift-card-trading/products · operationId: giftCardTrading_products · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardTrading_products()
    {
        return client.request("GET", "/api/v1/gift-card-trading/products", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/gift-card-trading/quotes · operationId: giftCardTrading_createQuote · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardTrading_createQuote(String body)
    {
        return client.request("POST", "/api/v1/gift-card-trading/quotes", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/gift-card-trading/redemptions · operationId: giftCardTrading_myRedemptions · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardTrading_myRedemptions()
    {
        return client.request("GET", "/api/v1/gift-card-trading/redemptions", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/gift-card-trading/redemptions · operationId: giftCardTrading_submitRedemption · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardTrading_submitRedemption(String body)
    {
        return client.request("POST", "/api/v1/gift-card-trading/redemptions", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/gift-card-trading/redemptions/{id} · operationId: giftCardTrading_myRedemption · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardTrading_myRedemption(String id)
    {
        return client.request("GET", "/api/v1/gift-card-trading/redemptions/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** POST /api/v1/gift-card-trading/webhooks/payouts/{gateway} · operationId: giftCardTrading_payoutWebhook · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardTrading_payoutWebhook(String gateway, String body)
    {
        return client.request("POST", "/api/v1/gift-card-trading/webhooks/payouts/{gateway}", WmpcClient.of("gateway", gateway), Map.of(), body);
    }

    /** POST /api/v1/gift-card-trading/webhooks/providers/{provider} · operationId: giftCardTrading_providerWebhook · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardTrading_providerWebhook(String provider, String body)
    {
        return client.request("POST", "/api/v1/gift-card-trading/webhooks/providers/{provider}", WmpcClient.of("provider", provider), Map.of(), body);
    }

    /** POST /api/v1/gift-cards · operationId: giftCardPublicApi_issue · public endpoint (no bearer token required) */
    public Object giftCardPublicApi_issue(String body)
    {
        return client.request("POST", "/api/v1/gift-cards", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/gift-cards/{id} · operationId: giftCardPublicApi_getCard · public endpoint (no bearer token required) */
    public Object giftCardPublicApi_getCard(String id)
    {
        return client.request("GET", "/api/v1/gift-cards/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** GET /api/v1/gift-cards/{id}/balance · operationId: giftCardPublicApi_balance · public endpoint (no bearer token required) */
    public Object giftCardPublicApi_balance(String id)
    {
        return client.request("GET", "/api/v1/gift-cards/{id}/balance", WmpcClient.of("id", id), Map.of(), null);
    }

    /** POST /api/v1/gift-cards/{id}/cancel · operationId: giftCardPublicApi_cancel · public endpoint (no bearer token required) */
    public Object giftCardPublicApi_cancel(String id, String body)
    {
        return client.request("POST", "/api/v1/gift-cards/{id}/cancel", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/gift-cards/admin/attempts · operationId: giftCardAdmin_listAttemptsAdmin · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardAdmin_listAttemptsAdmin()
    {
        return client.request("GET", "/api/v1/gift-cards/admin/attempts", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/gift-cards/admin/batches · operationId: giftCardAdmin_listBatches · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardAdmin_listBatches()
    {
        return client.request("GET", "/api/v1/gift-cards/admin/batches", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/gift-cards/admin/batches · operationId: giftCardAdmin_createBatch · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardAdmin_createBatch(String body)
    {
        return client.request("POST", "/api/v1/gift-cards/admin/batches", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/gift-cards/admin/breakage/forecast · operationId: giftCardAdmin_forecastBreakage · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardAdmin_forecastBreakage(String body)
    {
        return client.request("POST", "/api/v1/gift-cards/admin/breakage/forecast", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/gift-cards/admin/breakage/forecasts · operationId: giftCardAdmin_listBreakageForecasts · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardAdmin_listBreakageForecasts()
    {
        return client.request("GET", "/api/v1/gift-cards/admin/breakage/forecasts", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/gift-cards/admin/cards · operationId: giftCardAdmin_listCards · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardAdmin_listCards()
    {
        return client.request("GET", "/api/v1/gift-cards/admin/cards", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/gift-cards/admin/cards/{id}/cancel · operationId: giftCardAdmin_cancelCard · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardAdmin_cancelCard(String id, String body)
    {
        return client.request("POST", "/api/v1/gift-cards/admin/cards/{id}/cancel", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/gift-cards/admin/cards/{id}/lock · operationId: giftCardAdmin_lockCard · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardAdmin_lockCard(String id, String body)
    {
        return client.request("POST", "/api/v1/gift-cards/admin/cards/{id}/lock", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/gift-cards/admin/cards/{id}/pin/reset · operationId: giftCardAdmin_resetCardPinAdmin · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardAdmin_resetCardPinAdmin(String id, String body)
    {
        return client.request("POST", "/api/v1/gift-cards/admin/cards/{id}/pin/reset", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/gift-cards/admin/cards/{id}/pin/unlock · operationId: giftCardAdmin_unlockCardPinAdmin · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardAdmin_unlockCardPinAdmin(String id, String body)
    {
        return client.request("POST", "/api/v1/gift-cards/admin/cards/{id}/pin/unlock", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/gift-cards/admin/cards/{id}/unlock · operationId: giftCardAdmin_unlockCard · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardAdmin_unlockCard(String id, String body)
    {
        return client.request("POST", "/api/v1/gift-cards/admin/cards/{id}/unlock", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/gift-cards/admin/corporate-issuances · operationId: giftCardAdmin_listCorporateIssuances · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardAdmin_listCorporateIssuances()
    {
        return client.request("GET", "/api/v1/gift-cards/admin/corporate-issuances", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/gift-cards/admin/corporate-issuances · operationId: giftCardAdmin_requestCorporateIssuance · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardAdmin_requestCorporateIssuance(String body)
    {
        return client.request("POST", "/api/v1/gift-cards/admin/corporate-issuances", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/gift-cards/admin/corporate-issuances/{id}/approve · operationId: giftCardAdmin_approveCorporateIssuance · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardAdmin_approveCorporateIssuance(String id, String body)
    {
        return client.request("POST", "/api/v1/gift-cards/admin/corporate-issuances/{id}/approve", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/gift-cards/admin/corporate-issuances/{id}/reject · operationId: giftCardAdmin_rejectCorporateIssuance · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardAdmin_rejectCorporateIssuance(String id, String body)
    {
        return client.request("POST", "/api/v1/gift-cards/admin/corporate-issuances/{id}/reject", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/gift-cards/admin/corporate-programs/{id}/kyc · operationId: giftCardAdmin_setProgramKyc · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardAdmin_setProgramKyc(String id, String body)
    {
        return client.request("POST", "/api/v1/gift-cards/admin/corporate-programs/{id}/kyc", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/gift-cards/admin/distributions · operationId: giftCardAdmin_listDistributions · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardAdmin_listDistributions()
    {
        return client.request("GET", "/api/v1/gift-cards/admin/distributions", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/gift-cards/admin/distributions/process · operationId: giftCardAdmin_processQueuedDistributions · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardAdmin_processQueuedDistributions(String body)
    {
        return client.request("POST", "/api/v1/gift-cards/admin/distributions/process", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/gift-cards/admin/merchant-network/credentials/{onboardingId} · operationId: giftCardMerchantNetworkAdmin_issueCredentials · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardMerchantNetworkAdmin_issueCredentials(String onboardingId, String body)
    {
        return client.request("POST", "/api/v1/gift-cards/admin/merchant-network/credentials/{onboardingId}", WmpcClient.of("onboardingId", onboardingId), Map.of(), body);
    }

    /** GET /api/v1/gift-cards/admin/merchant-network/intents · operationId: giftCardMerchantNetworkAdmin_adminListIntents · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardMerchantNetworkAdmin_adminListIntents()
    {
        return client.request("GET", "/api/v1/gift-cards/admin/merchant-network/intents", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/gift-cards/admin/merchant-network/ledger · operationId: giftCardMerchantNetworkAdmin_adminListLedger · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardMerchantNetworkAdmin_adminListLedger()
    {
        return client.request("GET", "/api/v1/gift-cards/admin/merchant-network/ledger", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/gift-cards/admin/merchant-network/payments · operationId: giftCardMerchantNetworkAdmin_adminListPayments · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardMerchantNetworkAdmin_adminListPayments()
    {
        return client.request("GET", "/api/v1/gift-cards/admin/merchant-network/payments", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/gift-cards/admin/merchant-network/reconcile · operationId: giftCardMerchantNetworkAdmin_reconcile · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardMerchantNetworkAdmin_reconcile()
    {
        return client.request("GET", "/api/v1/gift-cards/admin/merchant-network/reconcile", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/gift-cards/admin/merchant-network/refunds · operationId: giftCardMerchantNetworkAdmin_adminListRefunds · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardMerchantNetworkAdmin_adminListRefunds()
    {
        return client.request("GET", "/api/v1/gift-cards/admin/merchant-network/refunds", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/gift-cards/admin/merchant-network/settlements · operationId: giftCardMerchantNetworkAdmin_adminListSettlements · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardMerchantNetworkAdmin_adminListSettlements()
    {
        return client.request("GET", "/api/v1/gift-cards/admin/merchant-network/settlements", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/gift-cards/admin/merchant-network/settlements/{settlementId}/settle · operationId: giftCardMerchantNetworkAdmin_settleMerchantSettlement · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardMerchantNetworkAdmin_settleMerchantSettlement(String settlementId, String body)
    {
        return client.request("POST", "/api/v1/gift-cards/admin/merchant-network/settlements/{settlementId}/settle", WmpcClient.of("settlementId", settlementId), Map.of(), body);
    }

    /** GET /api/v1/gift-cards/admin/merchant-network/webhook-events · operationId: giftCardMerchantNetworkAdmin_adminListWebhookEvents · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardMerchantNetworkAdmin_adminListWebhookEvents()
    {
        return client.request("GET", "/api/v1/gift-cards/admin/merchant-network/webhook-events", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/gift-cards/admin/merchant-network/webhooks/process · operationId: giftCardMerchantNetworkAdmin_processWebhookQueue · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardMerchantNetworkAdmin_processWebhookQueue(String body)
    {
        return client.request("POST", "/api/v1/gift-cards/admin/merchant-network/webhooks/process", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/gift-cards/admin/policy · operationId: giftCardAdmin_getGiftCardPolicy · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardAdmin_getGiftCardPolicy()
    {
        return client.request("GET", "/api/v1/gift-cards/admin/policy", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/gift-cards/admin/policy · operationId: giftCardAdmin_updateGiftCardPolicy · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardAdmin_updateGiftCardPolicy(String body)
    {
        return client.request("POST", "/api/v1/gift-cards/admin/policy", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/gift-cards/admin/redemptions · operationId: giftCardAdmin_listRedemptions · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardAdmin_listRedemptions()
    {
        return client.request("GET", "/api/v1/gift-cards/admin/redemptions", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/gift-cards/admin/security-checks · operationId: giftCardAdmin_listSecurityChecks · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardAdmin_listSecurityChecks()
    {
        return client.request("GET", "/api/v1/gift-cards/admin/security-checks", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/gift-cards/admin/summary · operationId: giftCardAdmin_adminSummary · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardAdmin_adminSummary()
    {
        return client.request("GET", "/api/v1/gift-cards/admin/summary", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/gift-cards/admin/templates · operationId: giftCardAdmin_listTemplates · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardAdmin_listTemplates()
    {
        return client.request("GET", "/api/v1/gift-cards/admin/templates", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/gift-cards/admin/templates · operationId: giftCardAdmin_createTemplate · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardAdmin_createTemplate(String body)
    {
        return client.request("POST", "/api/v1/gift-cards/admin/templates", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/gift-cards/admin/transfers · operationId: giftCardAdmin_listTransfersAdmin · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardAdmin_listTransfersAdmin()
    {
        return client.request("GET", "/api/v1/gift-cards/admin/transfers", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/gift-cards/admin/wallet-redemptions · operationId: giftCardAdmin_listWalletRedemptionsAdmin · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardAdmin_listWalletRedemptionsAdmin()
    {
        return client.request("GET", "/api/v1/gift-cards/admin/wallet-redemptions", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/gift-cards/admin/wallet-redemptions/{id}/reverse · operationId: giftCardAdmin_reverseWalletRedemptionAdmin · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardAdmin_reverseWalletRedemptionAdmin(String id, String body)
    {
        return client.request("POST", "/api/v1/gift-cards/admin/wallet-redemptions/{id}/reverse", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/gift-cards/admin/wallet-redemptions/reconcile · operationId: giftCardAdmin_reconcileWalletRedemptionsAdmin · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardAdmin_reconcileWalletRedemptionsAdmin()
    {
        return client.request("GET", "/api/v1/gift-cards/admin/wallet-redemptions/reconcile", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/gift-cards/ai-recommendations · operationId: giftCardPlatform_createAiRecommendation · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardPlatform_createAiRecommendation(String body)
    {
        return client.request("POST", "/api/v1/gift-cards/ai-recommendations", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/gift-cards/analytics · operationId: giftCardPlatform_listAnalytics · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardPlatform_listAnalytics()
    {
        return client.request("GET", "/api/v1/gift-cards/analytics", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/gift-cards/analytics · operationId: giftCardPlatform_upsertAnalytics · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardPlatform_upsertAnalytics(String body)
    {
        return client.request("POST", "/api/v1/gift-cards/analytics", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/gift-cards/batches · operationId: giftCardPlatform_listBatches · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardPlatform_listBatches()
    {
        return client.request("GET", "/api/v1/gift-cards/batches", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/gift-cards/batches · operationId: giftCardPlatform_createBatch · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardPlatform_createBatch(String body)
    {
        return client.request("POST", "/api/v1/gift-cards/batches", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/gift-cards/cards · operationId: giftCardPlatform_listCards · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardPlatform_listCards()
    {
        return client.request("GET", "/api/v1/gift-cards/cards", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/gift-cards/cards/{id}/activate · operationId: giftCardPlatform_activateCard · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardPlatform_activateCard(String id, String body)
    {
        return client.request("POST", "/api/v1/gift-cards/cards/{id}/activate", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/gift-cards/cards/{id}/balance · operationId: giftCardPlatform_getCardBalance · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardPlatform_getCardBalance(String id)
    {
        return client.request("GET", "/api/v1/gift-cards/cards/{id}/balance", WmpcClient.of("id", id), Map.of(), null);
    }

    /** GET /api/v1/gift-cards/cards/{id}/barcode.png · operationId: giftCardPlatform_getCardBarcodePng · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardPlatform_getCardBarcodePng(String id)
    {
        return client.request("GET", "/api/v1/gift-cards/cards/{id}/barcode.png", WmpcClient.of("id", id), Map.of(), null);
    }

    /** POST /api/v1/gift-cards/cards/{id}/events · operationId: giftCardPlatform_addLifecycleEvent · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardPlatform_addLifecycleEvent(String id, String body)
    {
        return client.request("POST", "/api/v1/gift-cards/cards/{id}/events", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/gift-cards/cards/{id}/info · operationId: giftCardPlatform_getCardInfo · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardPlatform_getCardInfo(String id)
    {
        return client.request("GET", "/api/v1/gift-cards/cards/{id}/info", WmpcClient.of("id", id), Map.of(), null);
    }

    /** POST /api/v1/gift-cards/cards/{id}/issue · operationId: giftCardPlatform_issueAndDeliver · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardPlatform_issueAndDeliver(String id, String body)
    {
        return client.request("POST", "/api/v1/gift-cards/cards/{id}/issue", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/gift-cards/cards/{id}/pin · operationId: giftCardPlatform_setCardPin · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardPlatform_setCardPin(String id, String body)
    {
        return client.request("POST", "/api/v1/gift-cards/cards/{id}/pin", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/gift-cards/cards/{id}/pin/change · operationId: giftCardPlatform_changeCardPin · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardPlatform_changeCardPin(String id, String body)
    {
        return client.request("POST", "/api/v1/gift-cards/cards/{id}/pin/change", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/gift-cards/cards/{id}/qr.png · operationId: giftCardPlatform_getCardQrPng · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardPlatform_getCardQrPng(String id)
    {
        return client.request("GET", "/api/v1/gift-cards/cards/{id}/qr.png", WmpcClient.of("id", id), Map.of(), null);
    }

    /** POST /api/v1/gift-cards/cards/{id}/redeem-to-wallet · operationId: giftCardPlatform_redeemToWallet · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardPlatform_redeemToWallet(String id, String body)
    {
        return client.request("POST", "/api/v1/gift-cards/cards/{id}/redeem-to-wallet", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/gift-cards/cards/{id}/reload · operationId: giftCardPlatform_reloadCard · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardPlatform_reloadCard(String id, String body)
    {
        return client.request("POST", "/api/v1/gift-cards/cards/{id}/reload", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/gift-cards/cards/{id}/reloads · operationId: giftCardPlatform_listReloads · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardPlatform_listReloads(String id)
    {
        return client.request("GET", "/api/v1/gift-cards/cards/{id}/reloads", WmpcClient.of("id", id), Map.of(), null);
    }

    /** GET /api/v1/gift-cards/cards/{id}/transactions · operationId: giftCardPlatform_getCardTransactions · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardPlatform_getCardTransactions(String id)
    {
        return client.request("GET", "/api/v1/gift-cards/cards/{id}/transactions", WmpcClient.of("id", id), Map.of(), null);
    }

    /** POST /api/v1/gift-cards/cards/{id}/transfer · operationId: giftCardPlatform_transferGiftCard · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardPlatform_transferGiftCard(String id, String body)
    {
        return client.request("POST", "/api/v1/gift-cards/cards/{id}/transfer", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/gift-cards/cards/scan · operationId: giftCardPlatform_resolveScannedCard · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardPlatform_resolveScannedCard(String body)
    {
        return client.request("POST", "/api/v1/gift-cards/cards/scan", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/gift-cards/corporate-programs · operationId: giftCardPlatform_listCorporatePrograms · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardPlatform_listCorporatePrograms()
    {
        return client.request("GET", "/api/v1/gift-cards/corporate-programs", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/gift-cards/corporate-programs · operationId: giftCardPlatform_createCorporateProgram · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardPlatform_createCorporateProgram(String body)
    {
        return client.request("POST", "/api/v1/gift-cards/corporate-programs", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/gift-cards/distributions · operationId: giftCardPlatform_createDistribution · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardPlatform_createDistribution(String body)
    {
        return client.request("POST", "/api/v1/gift-cards/distributions", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/gift-cards/distributions/{id}/deliver · operationId: giftCardPlatform_deliverDistribution · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardPlatform_deliverDistribution(String id, String body)
    {
        return client.request("POST", "/api/v1/gift-cards/distributions/{id}/deliver", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/gift-cards/distributions/process · operationId: giftCardPlatform_processQueuedDistributions · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardPlatform_processQueuedDistributions(String body)
    {
        return client.request("POST", "/api/v1/gift-cards/distributions/process", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/gift-cards/external-orders · operationId: giftCardPlatform_listExternalOrders · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardPlatform_listExternalOrders()
    {
        return client.request("GET", "/api/v1/gift-cards/external-orders", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/gift-cards/external-orders · operationId: giftCardPlatform_createExternalOrder · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardPlatform_createExternalOrder(String body)
    {
        return client.request("POST", "/api/v1/gift-cards/external-orders", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/gift-cards/external-orders/{id}/settle · operationId: giftCardPlatform_settleExternalOrder · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardPlatform_settleExternalOrder(String id, String body)
    {
        return client.request("POST", "/api/v1/gift-cards/external-orders/{id}/settle", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/gift-cards/listings · operationId: giftCardPlatform_listListings · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardPlatform_listListings()
    {
        return client.request("GET", "/api/v1/gift-cards/listings", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/gift-cards/listings · operationId: giftCardPlatform_createListing · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardPlatform_createListing(String body)
    {
        return client.request("POST", "/api/v1/gift-cards/listings", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/gift-cards/mine · operationId: giftCardPlatform_listMyCards · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardPlatform_listMyCards()
    {
        return client.request("GET", "/api/v1/gift-cards/mine", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/gift-cards/onboardings · operationId: giftCardPlatform_listOnboardings · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardPlatform_listOnboardings()
    {
        return client.request("GET", "/api/v1/gift-cards/onboardings", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/gift-cards/onboardings · operationId: giftCardPlatform_createOnboarding · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardPlatform_createOnboarding(String body)
    {
        return client.request("POST", "/api/v1/gift-cards/onboardings", Map.of(), Map.of(), body);
    }

    /** PATCH /api/v1/gift-cards/onboardings/{id}/status · operationId: giftCardPlatform_updateOnboarding · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardPlatform_updateOnboarding(String id, String body)
    {
        return client.request("PATCH", "/api/v1/gift-cards/onboardings/{id}/status", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/gift-cards/payments/{intentId} · operationId: giftCardMerchantPayments_getPaymentStatus · public endpoint (no bearer token required) */
    public Object giftCardMerchantPayments_getPaymentStatus(String intentId)
    {
        return client.request("GET", "/api/v1/gift-cards/payments/{intentId}", WmpcClient.of("intentId", intentId), Map.of(), null);
    }

    /** POST /api/v1/gift-cards/payments/{intentId}/capture · operationId: giftCardMerchantPayments_capturePayment · public endpoint (no bearer token required) */
    public Object giftCardMerchantPayments_capturePayment(String intentId, String body)
    {
        return client.request("POST", "/api/v1/gift-cards/payments/{intentId}/capture", WmpcClient.of("intentId", intentId), Map.of(), body);
    }

    /** POST /api/v1/gift-cards/payments/{intentId}/void · operationId: giftCardMerchantPayments_voidAuthorization · public endpoint (no bearer token required) */
    public Object giftCardMerchantPayments_voidAuthorization(String intentId, String body)
    {
        return client.request("POST", "/api/v1/gift-cards/payments/{intentId}/void", WmpcClient.of("intentId", intentId), Map.of(), body);
    }

    /** POST /api/v1/gift-cards/payments/authorize · operationId: giftCardMerchantPayments_authorizePayment · public endpoint (no bearer token required) */
    public Object giftCardMerchantPayments_authorizePayment(String body)
    {
        return client.request("POST", "/api/v1/gift-cards/payments/authorize", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/gift-cards/payments/intents · operationId: giftCardMerchantPayments_listMyIntents · public endpoint (no bearer token required) */
    public Object giftCardMerchantPayments_listMyIntents()
    {
        return client.request("GET", "/api/v1/gift-cards/payments/intents", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/gift-cards/payments/intents · operationId: giftCardMerchantPayments_createIntent · public endpoint (no bearer token required) */
    public Object giftCardMerchantPayments_createIntent(String body)
    {
        return client.request("POST", "/api/v1/gift-cards/payments/intents", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/gift-cards/payments/payments · operationId: giftCardMerchantPayments_listMyPayments · public endpoint (no bearer token required) */
    public Object giftCardMerchantPayments_listMyPayments()
    {
        return client.request("GET", "/api/v1/gift-cards/payments/payments", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/gift-cards/payments/payments/{paymentId}/refund · operationId: giftCardMerchantPayments_refundPayment · public endpoint (no bearer token required) */
    public Object giftCardMerchantPayments_refundPayment(String paymentId, String body)
    {
        return client.request("POST", "/api/v1/gift-cards/payments/payments/{paymentId}/refund", WmpcClient.of("paymentId", paymentId), Map.of(), body);
    }

    /** GET /api/v1/gift-cards/payments/webhook-events · operationId: giftCardMerchantPayments_listMyWebhookEvents · public endpoint (no bearer token required) */
    public Object giftCardMerchantPayments_listMyWebhookEvents()
    {
        return client.request("GET", "/api/v1/gift-cards/payments/webhook-events", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/gift-cards/policy · operationId: giftCardPlatform_getGiftCardPolicy · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardPlatform_getGiftCardPolicy()
    {
        return client.request("GET", "/api/v1/gift-cards/policy", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/gift-cards/providers · operationId: giftCardPlatform_listProviders · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardPlatform_listProviders()
    {
        return client.request("GET", "/api/v1/gift-cards/providers", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/gift-cards/providers · operationId: giftCardPlatform_registerProvider · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardPlatform_registerProvider(String body)
    {
        return client.request("POST", "/api/v1/gift-cards/providers", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/gift-cards/redeem · operationId: giftCardPublicApi_redeem · public endpoint (no bearer token required) */
    public Object giftCardPublicApi_redeem(String body)
    {
        return client.request("POST", "/api/v1/gift-cards/redeem", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/gift-cards/redemptions · operationId: giftCardPlatform_redeem · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardPlatform_redeem(String body)
    {
        return client.request("POST", "/api/v1/gift-cards/redemptions", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/gift-cards/redemptions/{reference}/reverse · operationId: giftCardPublicApi_reverse · public endpoint (no bearer token required) */
    public Object giftCardPublicApi_reverse(String reference, String body)
    {
        return client.request("POST", "/api/v1/gift-cards/redemptions/{reference}/reverse", WmpcClient.of("reference", reference), Map.of(), body);
    }

    /** POST /api/v1/gift-cards/sandbox/test-cards · operationId: giftCardPublicApi_sandboxTestCards · public endpoint (no bearer token required) */
    public Object giftCardPublicApi_sandboxTestCards(String body)
    {
        return client.request("POST", "/api/v1/gift-cards/sandbox/test-cards", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/gift-cards/security-checks · operationId: giftCardPlatform_runSecurityCheck · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardPlatform_runSecurityCheck(String body)
    {
        return client.request("POST", "/api/v1/gift-cards/security-checks", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/gift-cards/store/admin/cards · operationId: giftCardStore_adminCards · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardStore_adminCards()
    {
        return client.request("GET", "/api/v1/gift-cards/store/admin/cards", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/gift-cards/store/admin/cards/{id} · operationId: giftCardStore_adminCardDetail · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardStore_adminCardDetail(String id)
    {
        return client.request("GET", "/api/v1/gift-cards/store/admin/cards/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** POST /api/v1/gift-cards/store/admin/cards/{id}/cancel · operationId: giftCardStore_adminCancel · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardStore_adminCancel(String id, String body)
    {
        return client.request("POST", "/api/v1/gift-cards/store/admin/cards/{id}/cancel", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/gift-cards/store/admin/cards/{id}/reveal · operationId: giftCardStore_adminReveal · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardStore_adminReveal(String id, String body)
    {
        return client.request("POST", "/api/v1/gift-cards/store/admin/cards/{id}/reveal", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/gift-cards/store/admin/cards/{id}/suspend · operationId: giftCardStore_adminSuspend · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardStore_adminSuspend(String id, String body)
    {
        return client.request("POST", "/api/v1/gift-cards/store/admin/cards/{id}/suspend", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/gift-cards/store/admin/cards/{id}/unsuspend · operationId: giftCardStore_adminUnsuspend · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardStore_adminUnsuspend(String id, String body)
    {
        return client.request("POST", "/api/v1/gift-cards/store/admin/cards/{id}/unsuspend", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/gift-cards/store/admin/catalogue · operationId: giftCardStore_adminCatalogue · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardStore_adminCatalogue()
    {
        return client.request("GET", "/api/v1/gift-cards/store/admin/catalogue", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/gift-cards/store/admin/catalogue/seed · operationId: giftCardStore_adminSeedCatalogue · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardStore_adminSeedCatalogue(String body)
    {
        return client.request("POST", "/api/v1/gift-cards/store/admin/catalogue/seed", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/gift-cards/store/admin/denominations · operationId: giftCardStore_adminCreateDenomination · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardStore_adminCreateDenomination(String body)
    {
        return client.request("POST", "/api/v1/gift-cards/store/admin/denominations", Map.of(), Map.of(), body);
    }

    /** PATCH /api/v1/gift-cards/store/admin/denominations/{id} · operationId: giftCardStore_adminUpdateDenomination · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardStore_adminUpdateDenomination(String id, String body)
    {
        return client.request("PATCH", "/api/v1/gift-cards/store/admin/denominations/{id}", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/gift-cards/store/admin/denominations/refresh · operationId: giftCardStore_adminRefreshDenominationLadders · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardStore_adminRefreshDenominationLadders(String body)
    {
        return client.request("POST", "/api/v1/gift-cards/store/admin/denominations/refresh", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/gift-cards/store/admin/design · operationId: giftCardStore_adminGetDesign · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardStore_adminGetDesign()
    {
        return client.request("GET", "/api/v1/gift-cards/store/admin/design", Map.of(), Map.of(), null);
    }

    /** PUT /api/v1/gift-cards/store/admin/design · operationId: giftCardStore_adminUpdateDesign · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardStore_adminUpdateDesign(String body)
    {
        return client.request("PUT", "/api/v1/gift-cards/store/admin/design", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/gift-cards/store/admin/fx · operationId: giftCardStore_adminFxStatus · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardStore_adminFxStatus()
    {
        return client.request("GET", "/api/v1/gift-cards/store/admin/fx", Map.of(), Map.of(), null);
    }

    /** PUT /api/v1/gift-cards/store/admin/fx · operationId: giftCardStore_adminUpdateFxConfig · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardStore_adminUpdateFxConfig(String body)
    {
        return client.request("PUT", "/api/v1/gift-cards/store/admin/fx", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/gift-cards/store/admin/fx-policies · operationId: giftCardStore_adminUpsertFxPolicy · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardStore_adminUpsertFxPolicy(String body)
    {
        return client.request("POST", "/api/v1/gift-cards/store/admin/fx-policies", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/gift-cards/store/admin/fx/refresh · operationId: giftCardStore_adminRefreshFxRates · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardStore_adminRefreshFxRates(String body)
    {
        return client.request("POST", "/api/v1/gift-cards/store/admin/fx/refresh", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/gift-cards/store/admin/orders · operationId: giftCardStore_adminOrders · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardStore_adminOrders()
    {
        return client.request("GET", "/api/v1/gift-cards/store/admin/orders", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/gift-cards/store/admin/regions · operationId: giftCardStore_adminUpsertRegion · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardStore_adminUpsertRegion(String body)
    {
        return client.request("POST", "/api/v1/gift-cards/store/admin/regions", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/gift-cards/store/cards/{id} · operationId: giftCardStore_cardPackage · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardStore_cardPackage(String id)
    {
        return client.request("GET", "/api/v1/gift-cards/store/cards/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** GET /api/v1/gift-cards/store/cards/{id}/back.png · operationId: giftCardStore_cardBackPng · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardStore_cardBackPng(String id)
    {
        return client.request("GET", "/api/v1/gift-cards/store/cards/{id}/back.png", WmpcClient.of("id", id), Map.of(), null);
    }

    /** GET /api/v1/gift-cards/store/cards/{id}/barcode.png · operationId: giftCardStore_cardBarcodePng · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardStore_cardBarcodePng(String id)
    {
        return client.request("GET", "/api/v1/gift-cards/store/cards/{id}/barcode.png", WmpcClient.of("id", id), Map.of(), null);
    }

    /** GET /api/v1/gift-cards/store/cards/{id}/front.png · operationId: giftCardStore_cardFrontPng · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardStore_cardFrontPng(String id)
    {
        return client.request("GET", "/api/v1/gift-cards/store/cards/{id}/front.png", WmpcClient.of("id", id), Map.of(), null);
    }

    /** GET /api/v1/gift-cards/store/cards/{id}/qr.png · operationId: giftCardStore_cardQrPng · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardStore_cardQrPng(String id)
    {
        return client.request("GET", "/api/v1/gift-cards/store/cards/{id}/qr.png", WmpcClient.of("id", id), Map.of(), null);
    }

    /** POST /api/v1/gift-cards/store/cards/{id}/redeem-to-wallet · operationId: giftCardStore_redeemToWallet · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardStore_redeemToWallet(String id, String body)
    {
        return client.request("POST", "/api/v1/gift-cards/store/cards/{id}/redeem-to-wallet", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/gift-cards/store/cards/{id}/reveal · operationId: giftCardStore_revealCardCredentials · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardStore_revealCardCredentials(String id, String body)
    {
        return client.request("POST", "/api/v1/gift-cards/store/cards/{id}/reveal", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/gift-cards/store/catalogue · operationId: giftCardStore_getCatalogue · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardStore_getCatalogue()
    {
        return client.request("GET", "/api/v1/gift-cards/store/catalogue", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/gift-cards/store/claim · operationId: giftCardStore_claim · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardStore_claim(String body)
    {
        return client.request("POST", "/api/v1/gift-cards/store/claim", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/gift-cards/store/designs/{id}/back.png · operationId: giftCardStore_getDesignPreviewBack · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardStore_getDesignPreviewBack(String id)
    {
        return client.request("GET", "/api/v1/gift-cards/store/designs/{id}/back.png", WmpcClient.of("id", id), Map.of(), null);
    }

    /** GET /api/v1/gift-cards/store/designs/{id}/front.png · operationId: giftCardStore_getDesignPreviewFront · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardStore_getDesignPreviewFront(String id)
    {
        return client.request("GET", "/api/v1/gift-cards/store/designs/{id}/front.png", WmpcClient.of("id", id), Map.of(), null);
    }

    /** GET /api/v1/gift-cards/store/mine · operationId: giftCardStore_myCards · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardStore_myCards()
    {
        return client.request("GET", "/api/v1/gift-cards/store/mine", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/gift-cards/store/orders/{orderId} · operationId: giftCardStore_purchaseByOrder · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardStore_purchaseByOrder(String orderId)
    {
        return client.request("GET", "/api/v1/gift-cards/store/orders/{orderId}", WmpcClient.of("orderId", orderId), Map.of(), null);
    }

    /** GET /api/v1/gift-cards/store/orders/{orderId}/receipt · operationId: giftCardStore_orderReceipt · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardStore_orderReceipt(String orderId)
    {
        return client.request("GET", "/api/v1/gift-cards/store/orders/{orderId}/receipt", WmpcClient.of("orderId", orderId), Map.of(), null);
    }

    /** POST /api/v1/gift-cards/store/purchase · operationId: giftCardStore_purchase · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardStore_purchase(String body)
    {
        return client.request("POST", "/api/v1/gift-cards/store/purchase", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/gift-cards/store/quote · operationId: giftCardStore_quote · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardStore_quote(String body)
    {
        return client.request("POST", "/api/v1/gift-cards/store/quote", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/gift-cards/store/redeem-code-to-wallet · operationId: giftCardStore_redeemCodeToWallet · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardStore_redeemCodeToWallet(String body)
    {
        return client.request("POST", "/api/v1/gift-cards/store/redeem-code-to-wallet", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/gift-cards/store/themes · operationId: giftCardStore_getThemeLibrary · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardStore_getThemeLibrary()
    {
        return client.request("GET", "/api/v1/gift-cards/store/themes", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/gift-cards/store/verify · operationId: giftCardStore_verifyCardByReferencePost · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardStore_verifyCardByReferencePost(String body)
    {
        return client.request("POST", "/api/v1/gift-cards/store/verify", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/gift-cards/store/verify/{reference} · operationId: giftCardStore_verifyCard · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardStore_verifyCard(String reference)
    {
        return client.request("GET", "/api/v1/gift-cards/store/verify/{reference}", WmpcClient.of("reference", reference), Map.of(), null);
    }

    /** POST /api/v1/gift-cards/store/webhooks/payment · operationId: giftCardStore_webhook · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardStore_webhook(String body)
    {
        return client.request("POST", "/api/v1/gift-cards/store/webhooks/payment", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/gift-cards/templates · operationId: giftCardPlatform_listTemplates · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardPlatform_listTemplates()
    {
        return client.request("GET", "/api/v1/gift-cards/templates", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/gift-cards/templates · operationId: giftCardPlatform_createTemplate · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardPlatform_createTemplate(String body)
    {
        return client.request("POST", "/api/v1/gift-cards/templates", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/gift-cards/transactions · operationId: giftCardPublicApi_transactions · public endpoint (no bearer token required) */
    public Object giftCardPublicApi_transactions()
    {
        return client.request("GET", "/api/v1/gift-cards/transactions", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/gift-cards/transfers/{id}/accept · operationId: giftCardPlatform_acceptTransfer · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardPlatform_acceptTransfer(String id, String body)
    {
        return client.request("POST", "/api/v1/gift-cards/transfers/{id}/accept", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/gift-cards/transfers/{id}/decline · operationId: giftCardPlatform_declineTransfer · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardPlatform_declineTransfer(String id, String body)
    {
        return client.request("POST", "/api/v1/gift-cards/transfers/{id}/decline", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/gift-cards/transfers/mine · operationId: giftCardPlatform_listMyTransfers · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object giftCardPlatform_listMyTransfers()
    {
        return client.request("GET", "/api/v1/gift-cards/transfers/mine", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/gift-cards/validate · operationId: giftCardPublicApi_validateCard · public endpoint (no bearer token required) */
    public Object giftCardPublicApi_validateCard(String body)
    {
        return client.request("POST", "/api/v1/gift-cards/validate", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/global-readiness/scores · operationId: globalReadiness_listScores · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object globalReadiness_listScores()
    {
        return client.request("GET", "/api/v1/global-readiness/scores", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/global-readiness/scores · operationId: globalReadiness_upsertScore · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object globalReadiness_upsertScore(String body)
    {
        return client.request("POST", "/api/v1/global-readiness/scores", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/governance-charter/bodies · operationId: governanceCharter_listBodies · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object governanceCharter_listBodies()
    {
        return client.request("GET", "/api/v1/governance-charter/bodies", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/governance-charter/bodies · operationId: governanceCharter_createBody · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object governanceCharter_createBody(String body)
    {
        return client.request("POST", "/api/v1/governance-charter/bodies", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/governance-charter/bodies/{bodyId}/members · operationId: governanceCharter_listMembers · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object governanceCharter_listMembers(String bodyId)
    {
        return client.request("GET", "/api/v1/governance-charter/bodies/{bodyId}/members", WmpcClient.of("bodyId", bodyId), Map.of(), null);
    }

    /** POST /api/v1/governance-charter/members · operationId: governanceCharter_addMember · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object governanceCharter_addMember(String body)
    {
        return client.request("POST", "/api/v1/governance-charter/members", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/governance-repository/checklists · operationId: governanceRepository_listChecklists · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object governanceRepository_listChecklists()
    {
        return client.request("GET", "/api/v1/governance-repository/checklists", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/governance-repository/checklists · operationId: governanceRepository_createChecklist · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object governanceRepository_createChecklist(String body)
    {
        return client.request("POST", "/api/v1/governance-repository/checklists", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/governance-repository/metadata-schemas · operationId: governanceRepository_listSchemas · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object governanceRepository_listSchemas()
    {
        return client.request("GET", "/api/v1/governance-repository/metadata-schemas", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/governance-repository/metadata-schemas · operationId: governanceRepository_createSchema · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object governanceRepository_createSchema(String body)
    {
        return client.request("POST", "/api/v1/governance-repository/metadata-schemas", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/governance-repository/policies · operationId: governanceRepository_listPolicies · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object governanceRepository_listPolicies()
    {
        return client.request("GET", "/api/v1/governance-repository/policies", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/governance-repository/policies · operationId: governanceRepository_createPolicy · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object governanceRepository_createPolicy(String body)
    {
        return client.request("POST", "/api/v1/governance-repository/policies", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/governance-repository/risks · operationId: governanceRepository_listRisks · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object governanceRepository_listRisks()
    {
        return client.request("GET", "/api/v1/governance-repository/risks", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/governance-repository/risks · operationId: governanceRepository_createRisk · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object governanceRepository_createRisk(String body)
    {
        return client.request("POST", "/api/v1/governance-repository/risks", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/governance-repository/sops · operationId: governanceRepository_listSops · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object governanceRepository_listSops()
    {
        return client.request("GET", "/api/v1/governance-repository/sops", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/governance-repository/sops · operationId: governanceRepository_createSop · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object governanceRepository_createSop(String body)
    {
        return client.request("POST", "/api/v1/governance-repository/sops", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/governance-repository/technology-radar · operationId: governanceRepository_listRadar · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object governanceRepository_listRadar()
    {
        return client.request("GET", "/api/v1/governance-repository/technology-radar", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/governance-repository/technology-radar · operationId: governanceRepository_addRadar · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object governanceRepository_addRadar(String body)
    {
        return client.request("POST", "/api/v1/governance-repository/technology-radar", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/government-services/agencies · operationId: governmentCatalogue_get_agencies · public endpoint (no bearer token required) */
    public Object governmentCatalogue_get_agencies()
    {
        return client.request("GET", "/api/v1/government-services/agencies", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/government-services/categories · operationId: governmentCatalogue_get_categories · public endpoint (no bearer token required) */
    public Object governmentCatalogue_get_categories()
    {
        return client.request("GET", "/api/v1/government-services/categories", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/government-services/notifications/{provider} · operationId: governmentCatalogue_post_notifications_provider · public endpoint (no bearer token required) */
    public Object governmentCatalogue_post_notifications_provider(String provider, String body)
    {
        return client.request("POST", "/api/v1/government-services/notifications/{provider}", WmpcClient.of("provider", provider), Map.of(), body);
    }

    /** GET /api/v1/government-services/payments · operationId: governmentCatalogue_get_payments · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object governmentCatalogue_get_payments()
    {
        return client.request("GET", "/api/v1/government-services/payments", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/government-services/payments/{id} · operationId: governmentCatalogue_get_payments_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object governmentCatalogue_get_payments_id(String id)
    {
        return client.request("GET", "/api/v1/government-services/payments/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** GET /api/v1/government-services/payments/{id}/verifications · operationId: governmentCatalogue_get_payments_id_verifications · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object governmentCatalogue_get_payments_id_verifications(String id)
    {
        return client.request("GET", "/api/v1/government-services/payments/{id}/verifications", WmpcClient.of("id", id), Map.of(), null);
    }

    /** POST /api/v1/government-services/payments/{id}/verify · operationId: governmentCatalogue_post_payments_id_verify · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object governmentCatalogue_post_payments_id_verify(String id, String body)
    {
        return client.request("POST", "/api/v1/government-services/payments/{id}/verify", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/government-services/payments/initiate · operationId: governmentCatalogue_post_payments_initiate · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object governmentCatalogue_post_payments_initiate(String body)
    {
        return client.request("POST", "/api/v1/government-services/payments/initiate", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/government-services/provider/readiness · operationId: governmentProvider_get_readiness · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object governmentProvider_get_readiness()
    {
        return client.request("GET", "/api/v1/government-services/provider/readiness", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/government-services/provider/sync · operationId: governmentProvider_post_sync · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object governmentProvider_post_sync(String body)
    {
        return client.request("POST", "/api/v1/government-services/provider/sync", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/government-services/services · operationId: governmentCatalogue_get_services · public endpoint (no bearer token required) */
    public Object governmentCatalogue_get_services()
    {
        return client.request("GET", "/api/v1/government-services/services", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/government-services/services/{id} · operationId: governmentCatalogue_get_services_id · public endpoint (no bearer token required) */
    public Object governmentCatalogue_get_services_id(String id)
    {
        return client.request("GET", "/api/v1/government-services/services/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** POST /api/v1/government/procurement · operationId: governmentEdition_createProcurement · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object governmentEdition_createProcurement(String body)
    {
        return client.request("POST", "/api/v1/government/procurement", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/government/public-tenders · operationId: governmentEdition_createPublicTender · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object governmentEdition_createPublicTender(String body)
    {
        return client.request("POST", "/api/v1/government/public-tenders", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/i18n/translation-jobs · operationId: i18nPlatform_listJobs · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object i18nPlatform_listJobs()
    {
        return client.request("GET", "/api/v1/i18n/translation-jobs", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/i18n/translation-jobs · operationId: i18nPlatform_createJob · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object i18nPlatform_createJob(String body)
    {
        return client.request("POST", "/api/v1/i18n/translation-jobs", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/i18n/translation-memories · operationId: i18nPlatform_listMemories · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object i18nPlatform_listMemories()
    {
        return client.request("GET", "/api/v1/i18n/translation-memories", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/i18n/translation-memories · operationId: i18nPlatform_storeMemory · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object i18nPlatform_storeMemory(String body)
    {
        return client.request("POST", "/api/v1/i18n/translation-memories", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/identity-verification/attempts · operationId: identityVerification_listAttempts · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object identityVerification_listAttempts()
    {
        return client.request("GET", "/api/v1/identity-verification/attempts", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/identity-verification/attempts · operationId: identityVerification_createAttempt · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object identityVerification_createAttempt(String body)
    {
        return client.request("POST", "/api/v1/identity-verification/attempts", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/identity-verification/documents · operationId: identityVerification_attachDocument · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object identityVerification_attachDocument(String body)
    {
        return client.request("POST", "/api/v1/identity-verification/documents", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/identity-verification/providers · operationId: identityVerification_listProviders · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object identityVerification_listProviders()
    {
        return client.request("GET", "/api/v1/identity-verification/providers", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/identity-verification/providers · operationId: identityVerification_registerProvider · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object identityVerification_registerProvider(String body)
    {
        return client.request("POST", "/api/v1/identity-verification/providers", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/innovation-lab/betas · operationId: innovationLab_createBeta · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object innovationLab_createBeta(String body)
    {
        return client.request("POST", "/api/v1/innovation-lab/betas", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/innovation-lab/betas/{id}/join · operationId: innovationLab_joinBeta · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object innovationLab_joinBeta(String id, String body)
    {
        return client.request("POST", "/api/v1/innovation-lab/betas/{id}/join", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/innovation-lab/projects · operationId: innovationLab_listProjects · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object innovationLab_listProjects()
    {
        return client.request("GET", "/api/v1/innovation-lab/projects", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/innovation-lab/projects · operationId: innovationLab_createProject · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object innovationLab_createProject(String body)
    {
        return client.request("POST", "/api/v1/innovation-lab/projects", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/innovation-lab/projects/{id}/stage · operationId: innovationLab_advanceStage · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object innovationLab_advanceStage(String id, String body)
    {
        return client.request("POST", "/api/v1/innovation-lab/projects/{id}/stage", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/installments/{productId}/plans · operationId: installment_createPlan · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object installment_createPlan(String productId, String body)
    {
        return client.request("POST", "/api/v1/installments/{productId}/plans", WmpcClient.of("productId", productId), Map.of(), body);
    }

    /** GET /api/v1/installments/my/plans · operationId: installment_listPlans · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object installment_listPlans()
    {
        return client.request("GET", "/api/v1/installments/my/plans", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/installments/plans/{planId}/payoff · operationId: installment_payoff · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object installment_payoff(String planId, String body)
    {
        return client.request("POST", "/api/v1/installments/plans/{planId}/payoff", WmpcClient.of("planId", planId), Map.of(), body);
    }

    /** POST /api/v1/installments/schedules/{scheduleId}/pay · operationId: installment_pay · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object installment_pay(String scheduleId, String body)
    {
        return client.request("POST", "/api/v1/installments/schedules/{scheduleId}/pay", WmpcClient.of("scheduleId", scheduleId), Map.of(), body);
    }

    /** POST /api/v1/integration-gateway/adrs · operationId: integrationGateway_createAdr · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object integrationGateway_createAdr(String body)
    {
        return client.request("POST", "/api/v1/integration-gateway/adrs", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/integration-gateway/gateways · operationId: integrationGateway_createGateway · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object integrationGateway_createGateway(String body)
    {
        return client.request("POST", "/api/v1/integration-gateway/gateways", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/integration-marketplace/connectors · operationId: integrationMarketplace_listConnectors · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object integrationMarketplace_listConnectors()
    {
        return client.request("GET", "/api/v1/integration-marketplace/connectors", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/integration-marketplace/connectors · operationId: integrationMarketplace_registerConnector · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object integrationMarketplace_registerConnector(String body)
    {
        return client.request("POST", "/api/v1/integration-marketplace/connectors", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/integration-marketplace/installations · operationId: integrationMarketplace_listInstallations · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object integrationMarketplace_listInstallations()
    {
        return client.request("GET", "/api/v1/integration-marketplace/installations", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/integration-marketplace/installations · operationId: integrationMarketplace_installConnector · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object integrationMarketplace_installConnector(String body)
    {
        return client.request("POST", "/api/v1/integration-marketplace/installations", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/integrations/telegram/account/link · operationId: telegram_completeAccountLink · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object telegram_completeAccountLink(String body)
    {
        return client.request("POST", "/api/v1/integrations/telegram/account/link", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/integrations/telegram/admin/analytics · operationId: telegram_analytics · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object telegram_analytics()
    {
        return client.request("GET", "/api/v1/integrations/telegram/admin/analytics", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/integrations/telegram/admin/config · operationId: telegram_getConfig · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object telegram_getConfig()
    {
        return client.request("GET", "/api/v1/integrations/telegram/admin/config", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/integrations/telegram/admin/config · operationId: telegram_updateConfig · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object telegram_updateConfig(String body)
    {
        return client.request("POST", "/api/v1/integrations/telegram/admin/config", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/integrations/telegram/admin/disconnect · operationId: telegram_disconnect · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object telegram_disconnect(String body)
    {
        return client.request("POST", "/api/v1/integrations/telegram/admin/disconnect", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/integrations/telegram/admin/health · operationId: telegram_health · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object telegram_health()
    {
        return client.request("GET", "/api/v1/integrations/telegram/admin/health", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/integrations/telegram/admin/set-webhook · operationId: telegram_setWebhook · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object telegram_setWebhook(String body)
    {
        return client.request("POST", "/api/v1/integrations/telegram/admin/set-webhook", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/integrations/telegram/admin/test-connection · operationId: telegram_testConnection · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object telegram_testConnection(String body)
    {
        return client.request("POST", "/api/v1/integrations/telegram/admin/test-connection", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/integrations/telegram/admin/usage · operationId: telegram_usage · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object telegram_usage()
    {
        return client.request("GET", "/api/v1/integrations/telegram/admin/usage", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/integrations/telegram/checkout/resume · operationId: telegram_resumeCheckout · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object telegram_resumeCheckout(String body)
    {
        return client.request("POST", "/api/v1/integrations/telegram/checkout/resume", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/integrations/telegram/mini-app/session · operationId: telegram_miniAppSession · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object telegram_miniAppSession(String body)
    {
        return client.request("POST", "/api/v1/integrations/telegram/mini-app/session", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/integrations/telegram/vendor/config · operationId: telegram_vendorTelegramConfig · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object telegram_vendorTelegramConfig()
    {
        return client.request("GET", "/api/v1/integrations/telegram/vendor/config", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/integrations/telegram/webhook · operationId: telegram_webhookEvent · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object telegram_webhookEvent(String body)
    {
        return client.request("POST", "/api/v1/integrations/telegram/webhook", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/integrations/windels/admin/health · operationId: windels_health · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object windels_health()
    {
        return client.request("GET", "/api/v1/integrations/windels/admin/health", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/integrations/windels/admin/profile · operationId: windels_profile · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object windels_profile()
    {
        return client.request("GET", "/api/v1/integrations/windels/admin/profile", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/integrations/windels/admin/register · operationId: windels_registerService · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object windels_registerService(String body)
    {
        return client.request("POST", "/api/v1/integrations/windels/admin/register", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/integrations/windels/admin/replay · operationId: windels_replayEvents · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object windels_replayEvents(String body)
    {
        return client.request("POST", "/api/v1/integrations/windels/admin/replay", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/integrations/windels/admin/webhook · operationId: windels_configureWebhook · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object windels_configureWebhook(String body)
    {
        return client.request("POST", "/api/v1/integrations/windels/admin/webhook", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/integrations/windels/auth/token · operationId: windels_serviceToken · public endpoint (no bearer token required) */
    public Object windels_serviceToken(String body)
    {
        return client.request("POST", "/api/v1/integrations/windels/auth/token", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/integrations/windels/cart · operationId: windels_cart · public endpoint (no bearer token required) */
    public Object windels_cart()
    {
        return client.request("GET", "/api/v1/integrations/windels/cart", Map.of(), Map.of(), null);
    }

    /** DELETE /api/v1/integrations/windels/cart · operationId: windels_cartClear · public endpoint (no bearer token required) */
    public Object windels_cartClear()
    {
        return client.request("DELETE", "/api/v1/integrations/windels/cart", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/integrations/windels/cart/items · operationId: windels_cartAdd · public endpoint (no bearer token required) */
    public Object windels_cartAdd(String body)
    {
        return client.request("POST", "/api/v1/integrations/windels/cart/items", Map.of(), Map.of(), body);
    }

    /** PATCH /api/v1/integrations/windels/cart/items/{productId} · operationId: windels_cartUpdate · public endpoint (no bearer token required) */
    public Object windels_cartUpdate(String productId, String body)
    {
        return client.request("PATCH", "/api/v1/integrations/windels/cart/items/{productId}", WmpcClient.of("productId", productId), Map.of(), body);
    }

    /** DELETE /api/v1/integrations/windels/cart/items/{productId} · operationId: windels_cartRemove · public endpoint (no bearer token required) */
    public Object windels_cartRemove(String productId)
    {
        return client.request("DELETE", "/api/v1/integrations/windels/cart/items/{productId}", WmpcClient.of("productId", productId), Map.of(), null);
    }

    /** GET /api/v1/integrations/windels/catalog/products/{id} · operationId: windels_productDetail · public endpoint (no bearer token required) */
    public Object windels_productDetail(String id)
    {
        return client.request("GET", "/api/v1/integrations/windels/catalog/products/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** GET /api/v1/integrations/windels/catalog/products/{id}/inventory · operationId: windels_inventory · public endpoint (no bearer token required) */
    public Object windels_inventory(String id)
    {
        return client.request("GET", "/api/v1/integrations/windels/catalog/products/{id}/inventory", WmpcClient.of("id", id), Map.of(), null);
    }

    /** GET /api/v1/integrations/windels/catalog/search · operationId: windels_search · public endpoint (no bearer token required) */
    public Object windels_search()
    {
        return client.request("GET", "/api/v1/integrations/windels/catalog/search", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/integrations/windels/checkout · operationId: windels_checkoutCreate · public endpoint (no bearer token required) */
    public Object windels_checkoutCreate(String body)
    {
        return client.request("POST", "/api/v1/integrations/windels/checkout", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/integrations/windels/checkout/{orderId} · operationId: windels_checkoutGet · public endpoint (no bearer token required) */
    public Object windels_checkoutGet(String orderId)
    {
        return client.request("GET", "/api/v1/integrations/windels/checkout/{orderId}", WmpcClient.of("orderId", orderId), Map.of(), null);
    }

    /** POST /api/v1/integrations/windels/checkout/{orderId}/refresh · operationId: windels_checkoutRefresh · public endpoint (no bearer token required) */
    public Object windels_checkoutRefresh(String orderId, String body)
    {
        return client.request("POST", "/api/v1/integrations/windels/checkout/{orderId}/refresh", WmpcClient.of("orderId", orderId), Map.of(), body);
    }

    /** GET /api/v1/integrations/windels/customer/context · operationId: windels_customerContext · public endpoint (no bearer token required) */
    public Object windels_customerContext()
    {
        return client.request("GET", "/api/v1/integrations/windels/customer/context", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/integrations/windels/gift-cards/apply · operationId: windels_giftApply · public endpoint (no bearer token required) */
    public Object windels_giftApply(String body)
    {
        return client.request("POST", "/api/v1/integrations/windels/gift-cards/apply", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/integrations/windels/gift-cards/transactions · operationId: windels_giftTransactions · public endpoint (no bearer token required) */
    public Object windels_giftTransactions()
    {
        return client.request("GET", "/api/v1/integrations/windels/gift-cards/transactions", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/integrations/windels/gift-cards/validate · operationId: windels_giftValidate · public endpoint (no bearer token required) */
    public Object windels_giftValidate()
    {
        return client.request("GET", "/api/v1/integrations/windels/gift-cards/validate", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/integrations/windels/orders · operationId: windels_orders · public endpoint (no bearer token required) */
    public Object windels_orders()
    {
        return client.request("GET", "/api/v1/integrations/windels/orders", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/integrations/windels/orders/{orderId} · operationId: windels_orderDetail · public endpoint (no bearer token required) */
    public Object windels_orderDetail(String orderId)
    {
        return client.request("GET", "/api/v1/integrations/windels/orders/{orderId}", WmpcClient.of("orderId", orderId), Map.of(), null);
    }

    /** POST /api/v1/integrations/windels/orders/{orderId}/cancel · operationId: windels_orderCancel · public endpoint (no bearer token required) */
    public Object windels_orderCancel(String orderId, String body)
    {
        return client.request("POST", "/api/v1/integrations/windels/orders/{orderId}/cancel", WmpcClient.of("orderId", orderId), Map.of(), body);
    }

    /** GET /api/v1/integrations/windels/orders/{orderId}/items · operationId: windels_orderItems · public endpoint (no bearer token required) */
    public Object windels_orderItems(String orderId)
    {
        return client.request("GET", "/api/v1/integrations/windels/orders/{orderId}/items", WmpcClient.of("orderId", orderId), Map.of(), null);
    }

    /** GET /api/v1/integrations/windels/orders/{orderId}/status · operationId: windels_orderStatus · public endpoint (no bearer token required) */
    public Object windels_orderStatus(String orderId)
    {
        return client.request("GET", "/api/v1/integrations/windels/orders/{orderId}/status", WmpcClient.of("orderId", orderId), Map.of(), null);
    }

    /** GET /api/v1/integrations/windels/orders/{orderId}/tracking · operationId: windels_tracking · public endpoint (no bearer token required) */
    public Object windels_tracking(String orderId)
    {
        return client.request("GET", "/api/v1/integrations/windels/orders/{orderId}/tracking", WmpcClient.of("orderId", orderId), Map.of(), null);
    }

    /** POST /api/v1/integrations/windels/payment/initiate · operationId: windels_paymentInitiate · public endpoint (no bearer token required) */
    public Object windels_paymentInitiate(String body)
    {
        return client.request("POST", "/api/v1/integrations/windels/payment/initiate", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/integrations/windels/payment/methods · operationId: windels_paymentMethods · public endpoint (no bearer token required) */
    public Object windels_paymentMethods()
    {
        return client.request("GET", "/api/v1/integrations/windels/payment/methods", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/integrations/windels/payment/status · operationId: windels_paymentStatus · public endpoint (no bearer token required) */
    public Object windels_paymentStatus()
    {
        return client.request("GET", "/api/v1/integrations/windels/payment/status", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/integrations/windels/refunds · operationId: windels_refundRequest · public endpoint (no bearer token required) */
    public Object windels_refundRequest(String body)
    {
        return client.request("POST", "/api/v1/integrations/windels/refunds", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/integrations/windels/refunds/{orderId} · operationId: windels_refundStatus · public endpoint (no bearer token required) */
    public Object windels_refundStatus(String orderId)
    {
        return client.request("GET", "/api/v1/integrations/windels/refunds/{orderId}", WmpcClient.of("orderId", orderId), Map.of(), null);
    }

    /** GET /api/v1/intelligence/adr · operationId: intelligence_listAdrs · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object intelligence_listAdrs()
    {
        return client.request("GET", "/api/v1/intelligence/adr", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/intelligence/adr · operationId: intelligence_createAdr · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object intelligence_createAdr(String body)
    {
        return client.request("POST", "/api/v1/intelligence/adr", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/intelligence/calendar/events · operationId: intelligence_listEvents · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object intelligence_listEvents()
    {
        return client.request("GET", "/api/v1/intelligence/calendar/events", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/intelligence/calendar/events · operationId: intelligence_createEvent · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object intelligence_createEvent(String body)
    {
        return client.request("POST", "/api/v1/intelligence/calendar/events", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/intelligence/forms · operationId: intelligence_listForms · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object intelligence_listForms()
    {
        return client.request("GET", "/api/v1/intelligence/forms", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/intelligence/forms · operationId: intelligence_createForm · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object intelligence_createForm(String body)
    {
        return client.request("POST", "/api/v1/intelligence/forms", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/intelligence/forms/{formId}/submit · operationId: intelligence_submitForm · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object intelligence_submitForm(String formId, String body)
    {
        return client.request("POST", "/api/v1/intelligence/forms/{formId}/submit", WmpcClient.of("formId", formId), Map.of(), body);
    }

    /** GET /api/v1/intelligence/secrets · operationId: intelligence_listSecrets · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object intelligence_listSecrets()
    {
        return client.request("GET", "/api/v1/intelligence/secrets", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/intelligence/secrets · operationId: intelligence_storeSecret · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object intelligence_storeSecret(String body)
    {
        return client.request("POST", "/api/v1/intelligence/secrets", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/invoices · operationId: invoice_listInvoices · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object invoice_listInvoices()
    {
        return client.request("GET", "/api/v1/invoices", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/invoices · operationId: invoice_createInvoice · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object invoice_createInvoice(String body)
    {
        return client.request("POST", "/api/v1/invoices", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/invoices/{id} · operationId: invoice_getInvoice · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object invoice_getInvoice(String id)
    {
        return client.request("GET", "/api/v1/invoices/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** PUT /api/v1/invoices/{id} · operationId: invoice_updateInvoice · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object invoice_updateInvoice(String id, String body)
    {
        return client.request("PUT", "/api/v1/invoices/{id}", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/invoices/{id}/cancel · operationId: invoice_cancelInvoice · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object invoice_cancelInvoice(String id, String body)
    {
        return client.request("POST", "/api/v1/invoices/{id}/cancel", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/invoices/{id}/issue · operationId: invoice_issueInvoice · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object invoice_issueInvoice(String id, String body)
    {
        return client.request("POST", "/api/v1/invoices/{id}/issue", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/invoices/{id}/pdf · operationId: invoice_downloadInvoicePdf · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object invoice_downloadInvoicePdf(String id)
    {
        return client.request("GET", "/api/v1/invoices/{id}/pdf", WmpcClient.of("id", id), Map.of(), null);
    }

    /** GET /api/v1/invoices/{id}/receipt · operationId: invoice_getInvoiceReceipt · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object invoice_getInvoiceReceipt(String id)
    {
        return client.request("GET", "/api/v1/invoices/{id}/receipt", WmpcClient.of("id", id), Map.of(), null);
    }

    /** POST /api/v1/invoices/{id}/refund · operationId: invoice_refundInvoice · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object invoice_refundInvoice(String id, String body)
    {
        return client.request("POST", "/api/v1/invoices/{id}/refund", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/invoices/{id}/send · operationId: invoice_sendInvoice · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object invoice_sendInvoice(String id, String body)
    {
        return client.request("POST", "/api/v1/invoices/{id}/send", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/knowledge-graph/edges · operationId: knowledgeGraph_createEdge · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object knowledgeGraph_createEdge(String body)
    {
        return client.request("POST", "/api/v1/knowledge-graph/edges", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/knowledge-graph/nodes · operationId: knowledgeGraph_listNodes · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object knowledgeGraph_listNodes()
    {
        return client.request("GET", "/api/v1/knowledge-graph/nodes", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/knowledge-graph/nodes · operationId: knowledgeGraph_createNode · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object knowledgeGraph_createNode(String body)
    {
        return client.request("POST", "/api/v1/knowledge-graph/nodes", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/knowledge-graph/search · operationId: knowledgeGraph_search · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object knowledgeGraph_search()
    {
        return client.request("GET", "/api/v1/knowledge-graph/search", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/learning-kb/assessments · operationId: knowledgeLearning_listAssessments · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object knowledgeLearning_listAssessments()
    {
        return client.request("GET", "/api/v1/learning-kb/assessments", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/learning-kb/assessments · operationId: knowledgeLearning_createAssessment · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object knowledgeLearning_createAssessment(String body)
    {
        return client.request("POST", "/api/v1/learning-kb/assessments", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/learning-kb/assessments/{id}/attempt · operationId: knowledgeLearning_recordAttempt · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object knowledgeLearning_recordAttempt(String id, String body)
    {
        return client.request("POST", "/api/v1/learning-kb/assessments/{id}/attempt", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/learning-kb/tutorials · operationId: knowledgeLearning_listTutorials · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object knowledgeLearning_listTutorials()
    {
        return client.request("GET", "/api/v1/learning-kb/tutorials", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/learning-kb/tutorials · operationId: knowledgeLearning_createTutorial · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object knowledgeLearning_createTutorial(String body)
    {
        return client.request("POST", "/api/v1/learning-kb/tutorials", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/learning/assessments · operationId: learningPlatform_createAssessment · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object learningPlatform_createAssessment(String body)
    {
        return client.request("POST", "/api/v1/learning/assessments", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/learning/paths · operationId: learningPlatform_createPath · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object learningPlatform_createPath(String body)
    {
        return client.request("POST", "/api/v1/learning/paths", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/legal/accept/{documentId} · operationId: legal_acceptDocument · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object legal_acceptDocument(String documentId, String body)
    {
        return client.request("POST", "/api/v1/legal/accept/{documentId}", WmpcClient.of("documentId", documentId), Map.of(), body);
    }

    /** GET /api/v1/legal/acceptance · operationId: legal_getAcceptanceStatus · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object legal_getAcceptanceStatus()
    {
        return client.request("GET", "/api/v1/legal/acceptance", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/legal/admin/data-requests · operationId: legal_listAllDataRequests · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object legal_listAllDataRequests()
    {
        return client.request("GET", "/api/v1/legal/admin/data-requests", Map.of(), Map.of(), null);
    }

    /** PUT /api/v1/legal/admin/data-requests/{id}/fulfill · operationId: legal_fulfillDataRequest · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object legal_fulfillDataRequest(String id, String body)
    {
        return client.request("PUT", "/api/v1/legal/admin/data-requests/{id}/fulfill", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/legal/admin/documents · operationId: legal_listAllDocuments · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object legal_listAllDocuments()
    {
        return client.request("GET", "/api/v1/legal/admin/documents", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/legal/admin/documents · operationId: legal_publishDocument · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object legal_publishDocument(String body)
    {
        return client.request("POST", "/api/v1/legal/admin/documents", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/legal/data-requests · operationId: legal_listMyDataRequests · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object legal_listMyDataRequests()
    {
        return client.request("GET", "/api/v1/legal/data-requests", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/legal/data-requests · operationId: legal_createDataRequest · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object legal_createDataRequest(String body)
    {
        return client.request("POST", "/api/v1/legal/data-requests", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/legal/documents · operationId: legal_listPublicDocuments · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object legal_listPublicDocuments()
    {
        return client.request("GET", "/api/v1/legal/documents", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/legal/documents/{type} · operationId: legal_getActiveDocument · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object legal_getActiveDocument(String type)
    {
        return client.request("GET", "/api/v1/legal/documents/{type}", WmpcClient.of("type", type), Map.of(), null);
    }

    /** GET /api/v1/legal/export-my-data · operationId: legal_exportMyData · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object legal_exportMyData()
    {
        return client.request("GET", "/api/v1/legal/export-my-data", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/licensing/activations · operationId: licensing_post_activations · signed installation request only (installation signing not included in the generic client) */
    public Object licensing_post_activations(String body)
    {
        return client.request("POST", "/api/v1/licensing/activations", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/licensing/activations/{activationId}/deactivate · operationId: licensing_post_activations_activationId_deactivate · owner JWT or signed installation request (installation signing not included in the generic client) */
    public Object licensing_post_activations_activationId_deactivate(String activationId, String body)
    {
        return client.request("POST", "/api/v1/licensing/activations/{activationId}/deactivate", WmpcClient.of("activationId", activationId), Map.of(), body);
    }

    /** GET /api/v1/licensing/admin/branding · operationId: licensing_get_admin_branding · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object licensing_get_admin_branding(Map<String, Object> query)
    {
        return client.request("GET", "/api/v1/licensing/admin/branding", Map.of(), query == null ? Map.of() : query, null);
    }

    /** POST /api/v1/licensing/admin/branding/{id} · operationId: licensing_post_admin_branding_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object licensing_post_admin_branding_id(String id, String body)
    {
        return client.request("POST", "/api/v1/licensing/admin/branding/{id}", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/licensing/admin/licenses · operationId: licensing_get_admin_licenses · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object licensing_get_admin_licenses(Map<String, Object> query)
    {
        return client.request("GET", "/api/v1/licensing/admin/licenses", Map.of(), query == null ? Map.of() : query, null);
    }

    /** POST /api/v1/licensing/admin/licenses/{id}/actions · operationId: licensing_post_admin_licenses_id_actions · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object licensing_post_admin_licenses_id_actions(String id, String body)
    {
        return client.request("POST", "/api/v1/licensing/admin/licenses/{id}/actions", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/licensing/admin/licenses/{id}/activations · operationId: licensing_get_admin_licenses_id_activations · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object licensing_get_admin_licenses_id_activations(String id)
    {
        return client.request("GET", "/api/v1/licensing/admin/licenses/{id}/activations", WmpcClient.of("id", id), Map.of(), null);
    }

    /** POST /api/v1/licensing/admin/licenses/{id}/activations/{activationId}/reset · operationId: licensing_post_admin_licenses_id_activations_activationId_reset · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object licensing_post_admin_licenses_id_activations_activationId_reset(String id, String activationId, String body)
    {
        return client.request("POST", "/api/v1/licensing/admin/licenses/{id}/activations/{activationId}/reset", WmpcClient.of("id", id, "activationId", activationId), Map.of(), body);
    }

    /** POST /api/v1/licensing/admin/licenses/{id}/activity-review · operationId: licensing_post_admin_licenses_id_activity_review · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object licensing_post_admin_licenses_id_activity_review(String id, String body)
    {
        return client.request("POST", "/api/v1/licensing/admin/licenses/{id}/activity-review", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/licensing/admin/licenses/{id}/compliance · operationId: licensing_post_admin_licenses_id_compliance · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object licensing_post_admin_licenses_id_compliance(String id, String body)
    {
        return client.request("POST", "/api/v1/licensing/admin/licenses/{id}/compliance", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/licensing/admin/licenses/{id}/events · operationId: licensing_get_admin_licenses_id_events · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object licensing_get_admin_licenses_id_events(String id)
    {
        return client.request("GET", "/api/v1/licensing/admin/licenses/{id}/events", WmpcClient.of("id", id), Map.of(), null);
    }

    /** POST /api/v1/licensing/admin/licenses/{id}/extensions · operationId: licensing_post_admin_licenses_id_extensions · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object licensing_post_admin_licenses_id_extensions(String id, String body)
    {
        return client.request("POST", "/api/v1/licensing/admin/licenses/{id}/extensions", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/licensing/admin/licenses/{id}/payments · operationId: licensing_get_admin_licenses_id_payments · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object licensing_get_admin_licenses_id_payments(String id)
    {
        return client.request("GET", "/api/v1/licensing/admin/licenses/{id}/payments", WmpcClient.of("id", id), Map.of(), null);
    }

    /** POST /api/v1/licensing/admin/licenses/{id}/payments · operationId: licensing_post_admin_licenses_id_payments · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object licensing_post_admin_licenses_id_payments(String id, String body)
    {
        return client.request("POST", "/api/v1/licensing/admin/licenses/{id}/payments", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/licensing/admin/reports · operationId: licensing_get_admin_reports · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object licensing_get_admin_reports(Map<String, Object> query)
    {
        return client.request("GET", "/api/v1/licensing/admin/reports", Map.of(), query == null ? Map.of() : query, null);
    }

    /** GET /api/v1/licensing/admin/support-ratings · operationId: licensing_get_admin_support_ratings · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object licensing_get_admin_support_ratings(Map<String, Object> query)
    {
        return client.request("GET", "/api/v1/licensing/admin/support-ratings", Map.of(), query == null ? Map.of() : query, null);
    }

    /** POST /api/v1/licensing/admin/support-ratings/{ticketId} · operationId: licensing_post_admin_support_ratings_ticketId · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object licensing_post_admin_support_ratings_ticketId(String ticketId, String body)
    {
        return client.request("POST", "/api/v1/licensing/admin/support-ratings/{ticketId}", WmpcClient.of("ticketId", ticketId), Map.of(), body);
    }

    /** POST /api/v1/licensing/downloads · operationId: licensing_post_downloads · owner JWT or signed installation request (installation signing not included in the generic client) */
    public Object licensing_post_downloads(String body)
    {
        return client.request("POST", "/api/v1/licensing/downloads", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/licensing/downloads/consume · operationId: licensing_post_downloads_consume · owner JWT or signed installation request (installation signing not included in the generic client) */
    public Object licensing_post_downloads_consume(String body)
    {
        return client.request("POST", "/api/v1/licensing/downloads/consume", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/licensing/installations/check · operationId: licensing_post_installations_check · signed installation request only (installation signing not included in the generic client) */
    public Object licensing_post_installations_check(String body)
    {
        return client.request("POST", "/api/v1/licensing/installations/check", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/licensing/me/agreements · operationId: licensing_get_me_agreements · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object licensing_get_me_agreements(Map<String, Object> query)
    {
        return client.request("GET", "/api/v1/licensing/me/agreements", Map.of(), query == null ? Map.of() : query, null);
    }

    /** POST /api/v1/licensing/me/agreements · operationId: licensing_post_me_agreements · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object licensing_post_me_agreements(String body)
    {
        return client.request("POST", "/api/v1/licensing/me/agreements", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/licensing/me/licenses · operationId: licensing_get_me_licenses · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object licensing_get_me_licenses(Map<String, Object> query)
    {
        return client.request("GET", "/api/v1/licensing/me/licenses", Map.of(), query == null ? Map.of() : query, null);
    }

    /** GET /api/v1/licensing/me/licenses/{id}/activations · operationId: licensing_get_me_licenses_id_activations · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object licensing_get_me_licenses_id_activations(String id)
    {
        return client.request("GET", "/api/v1/licensing/me/licenses/{id}/activations", WmpcClient.of("id", id), Map.of(), null);
    }

    /** POST /api/v1/licensing/me/licenses/{id}/activity-review · operationId: licensing_post_me_licenses_id_activity_review · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object licensing_post_me_licenses_id_activity_review(String id, String body)
    {
        return client.request("POST", "/api/v1/licensing/me/licenses/{id}/activity-review", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/licensing/me/licenses/{id}/compliance · operationId: licensing_post_me_licenses_id_compliance · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object licensing_post_me_licenses_id_compliance(String id, String body)
    {
        return client.request("POST", "/api/v1/licensing/me/licenses/{id}/compliance", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/licensing/me/licenses/{id}/downloads · operationId: licensing_get_me_licenses_id_downloads · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object licensing_get_me_licenses_id_downloads(String id)
    {
        return client.request("GET", "/api/v1/licensing/me/licenses/{id}/downloads", WmpcClient.of("id", id), Map.of(), null);
    }

    /** POST /api/v1/licensing/me/licenses/{id}/pairings · operationId: licensing_post_me_licenses_id_pairings · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object licensing_post_me_licenses_id_pairings(String id, String body)
    {
        return client.request("POST", "/api/v1/licensing/me/licenses/{id}/pairings", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/licensing/me/licenses/{id}/renewals · operationId: licensing_get_me_licenses_id_renewals · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object licensing_get_me_licenses_id_renewals(String id, Map<String, Object> query)
    {
        return client.request("GET", "/api/v1/licensing/me/licenses/{id}/renewals", WmpcClient.of("id", id), query == null ? Map.of() : query, null);
    }

    /** POST /api/v1/licensing/me/licenses/{id}/renewals · operationId: licensing_post_me_licenses_id_renewals · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object licensing_post_me_licenses_id_renewals(String id, String body)
    {
        return client.request("POST", "/api/v1/licensing/me/licenses/{id}/renewals", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/licensing/me/licenses/{id}/reveal · operationId: licensing_post_me_licenses_id_reveal · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object licensing_post_me_licenses_id_reveal(String id, String body)
    {
        return client.request("POST", "/api/v1/licensing/me/licenses/{id}/reveal", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/licensing/me/licenses/{id}/rotate · operationId: licensing_post_me_licenses_id_rotate · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object licensing_post_me_licenses_id_rotate(String id, String body)
    {
        return client.request("POST", "/api/v1/licensing/me/licenses/{id}/rotate", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/licensing/me/licenses/{id}/support-mandate · operationId: licensing_post_me_licenses_id_support_mandate · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object licensing_post_me_licenses_id_support_mandate(String id, String body)
    {
        return client.request("POST", "/api/v1/licensing/me/licenses/{id}/support-mandate", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/licensing/me/licenses/{id}/versions · operationId: licensing_get_me_licenses_id_versions · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object licensing_get_me_licenses_id_versions(String id)
    {
        return client.request("GET", "/api/v1/licensing/me/licenses/{id}/versions", WmpcClient.of("id", id), Map.of(), null);
    }

    /** GET /api/v1/licensing/me/managed-products · operationId: licensing_get_me_managed_products · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object licensing_get_me_managed_products()
    {
        return client.request("GET", "/api/v1/licensing/me/managed-products", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/licensing/me/products/{productId}/guides · operationId: licensing_get_me_products_productId_guides · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object licensing_get_me_products_productId_guides(String productId, Map<String, Object> query)
    {
        return client.request("GET", "/api/v1/licensing/me/products/{productId}/guides", WmpcClient.of("productId", productId), query == null ? Map.of() : query, null);
    }

    /** GET /api/v1/licensing/me/team-seats · operationId: licensing_get_me_team_seats · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object licensing_get_me_team_seats()
    {
        return client.request("GET", "/api/v1/licensing/me/team-seats", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/licensing/me/team-seats · operationId: licensing_post_me_team_seats · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object licensing_post_me_team_seats(String body)
    {
        return client.request("POST", "/api/v1/licensing/me/team-seats", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/licensing/me/transfers · operationId: licensing_get_me_transfers · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object licensing_get_me_transfers()
    {
        return client.request("GET", "/api/v1/licensing/me/transfers", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/licensing/me/transfers · operationId: licensing_post_me_transfers · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object licensing_post_me_transfers(String body)
    {
        return client.request("POST", "/api/v1/licensing/me/transfers", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/licensing/products/{productId}/guides · operationId: licensing_get_products_productId_guides · public endpoint (no bearer token required) */
    public Object licensing_get_products_productId_guides(String productId, Map<String, Object> query)
    {
        return client.request("GET", "/api/v1/licensing/products/{productId}/guides", WmpcClient.of("productId", productId), query == null ? Map.of() : query, null);
    }

    /** GET /api/v1/licensing/products/{productId}/plans · operationId: licensing_get_products_productId_plans · public endpoint (no bearer token required) */
    public Object licensing_get_products_productId_plans(String productId)
    {
        return client.request("GET", "/api/v1/licensing/products/{productId}/plans", WmpcClient.of("productId", productId), Map.of(), null);
    }

    /** GET /api/v1/licensing/products/{productId}/support-ratings · operationId: licensing_get_products_productId_support_ratings · public endpoint (no bearer token required) */
    public Object licensing_get_products_productId_support_ratings(String productId)
    {
        return client.request("GET", "/api/v1/licensing/products/{productId}/support-ratings", WmpcClient.of("productId", productId), Map.of(), null);
    }

    /** POST /api/v1/licensing/public/verify · operationId: licensing_post_public_verify · public endpoint (no bearer token required) */
    public Object licensing_post_public_verify(String body)
    {
        return client.request("POST", "/api/v1/licensing/public/verify", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/licensing/tickets · operationId: licensing_get_tickets · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object licensing_get_tickets()
    {
        return client.request("GET", "/api/v1/licensing/tickets", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/licensing/tickets/{ticketId} · operationId: licensing_get_tickets_ticketId · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object licensing_get_tickets_ticketId(String ticketId)
    {
        return client.request("GET", "/api/v1/licensing/tickets/{ticketId}", WmpcClient.of("ticketId", ticketId), Map.of(), null);
    }

    /** POST /api/v1/licensing/tickets/{ticketId}/attachments · operationId: licensing_post_tickets_ticketId_attachments · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object licensing_post_tickets_ticketId_attachments(String ticketId)
    {
        return client.request("POST", "/api/v1/licensing/tickets/{ticketId}/attachments", WmpcClient.of("ticketId", ticketId), Map.of(), null);
    }

    /** POST /api/v1/licensing/tickets/{ticketId}/attachments/{attachmentId}/access · operationId: licensing_post_tickets_ticketId_attachments_attachmentId_access · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object licensing_post_tickets_ticketId_attachments_attachmentId_access(String ticketId, String attachmentId)
    {
        return client.request("POST", "/api/v1/licensing/tickets/{ticketId}/attachments/{attachmentId}/access", WmpcClient.of("ticketId", ticketId, "attachmentId", attachmentId), Map.of(), null);
    }

    /** POST /api/v1/licensing/tickets/{ticketId}/rating · operationId: licensing_post_tickets_ticketId_rating · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object licensing_post_tickets_ticketId_rating(String ticketId, String body)
    {
        return client.request("POST", "/api/v1/licensing/tickets/{ticketId}/rating", WmpcClient.of("ticketId", ticketId), Map.of(), body);
    }

    /** POST /api/v1/licensing/tickets/{ticketId}/replies · operationId: licensing_post_tickets_ticketId_replies · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object licensing_post_tickets_ticketId_replies(String ticketId, String body)
    {
        return client.request("POST", "/api/v1/licensing/tickets/{ticketId}/replies", WmpcClient.of("ticketId", ticketId), Map.of(), body);
    }

    /** POST /api/v1/licensing/updates/check · operationId: licensing_post_updates_check · signed installation request only (installation signing not included in the generic client) */
    public Object licensing_post_updates_check(String body)
    {
        return client.request("POST", "/api/v1/licensing/updates/check", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/licensing/vendor/licenses · operationId: licensing_get_vendor_licenses · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object licensing_get_vendor_licenses()
    {
        return client.request("GET", "/api/v1/licensing/vendor/licenses", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/licensing/vendor/licenses/{id}/actions · operationId: licensing_post_vendor_licenses_id_actions · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object licensing_post_vendor_licenses_id_actions(String id, String body)
    {
        return client.request("POST", "/api/v1/licensing/vendor/licenses/{id}/actions", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/licensing/vendor/licenses/{id}/activations · operationId: licensing_get_vendor_licenses_id_activations · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object licensing_get_vendor_licenses_id_activations(String id)
    {
        return client.request("GET", "/api/v1/licensing/vendor/licenses/{id}/activations", WmpcClient.of("id", id), Map.of(), null);
    }

    /** GET /api/v1/licensing/vendor/licenses/{id}/events · operationId: licensing_get_vendor_licenses_id_events · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object licensing_get_vendor_licenses_id_events(String id)
    {
        return client.request("GET", "/api/v1/licensing/vendor/licenses/{id}/events", WmpcClient.of("id", id), Map.of(), null);
    }

    /** POST /api/v1/licensing/vendor/licenses/{id}/extensions · operationId: licensing_post_vendor_licenses_id_extensions · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object licensing_post_vendor_licenses_id_extensions(String id, String body)
    {
        return client.request("POST", "/api/v1/licensing/vendor/licenses/{id}/extensions", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/licensing/vendor/plans/{planId}/revisions · operationId: licensing_post_vendor_plans_planId_revisions · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object licensing_post_vendor_plans_planId_revisions(String planId, String body)
    {
        return client.request("POST", "/api/v1/licensing/vendor/plans/{planId}/revisions", WmpcClient.of("planId", planId), Map.of(), body);
    }

    /** POST /api/v1/licensing/vendor/plans/{planId}/revisions/{revision}/state · operationId: licensing_post_vendor_plans_planId_revisions_revision_state · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object licensing_post_vendor_plans_planId_revisions_revision_state(String planId, String revision, String body)
    {
        return client.request("POST", "/api/v1/licensing/vendor/plans/{planId}/revisions/{revision}/state", WmpcClient.of("planId", planId, "revision", revision), Map.of(), body);
    }

    /** GET /api/v1/licensing/vendor/products · operationId: licensing_get_vendor_products · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object licensing_get_vendor_products()
    {
        return client.request("GET", "/api/v1/licensing/vendor/products", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/licensing/vendor/products/{productId}/agreements · operationId: licensing_get_vendor_products_productId_agreements · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object licensing_get_vendor_products_productId_agreements(String productId, Map<String, Object> query)
    {
        return client.request("GET", "/api/v1/licensing/vendor/products/{productId}/agreements", WmpcClient.of("productId", productId), query == null ? Map.of() : query, null);
    }

    /** POST /api/v1/licensing/vendor/products/{productId}/agreements · operationId: licensing_post_vendor_products_productId_agreements · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object licensing_post_vendor_products_productId_agreements(String productId, String body)
    {
        return client.request("POST", "/api/v1/licensing/vendor/products/{productId}/agreements", WmpcClient.of("productId", productId), Map.of(), body);
    }

    /** GET /api/v1/licensing/vendor/products/{productId}/branding · operationId: licensing_get_vendor_products_productId_branding · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object licensing_get_vendor_products_productId_branding(String productId, Map<String, Object> query)
    {
        return client.request("GET", "/api/v1/licensing/vendor/products/{productId}/branding", WmpcClient.of("productId", productId), query == null ? Map.of() : query, null);
    }

    /** POST /api/v1/licensing/vendor/products/{productId}/branding · operationId: licensing_post_vendor_products_productId_branding · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object licensing_post_vendor_products_productId_branding(String productId, String body)
    {
        return client.request("POST", "/api/v1/licensing/vendor/products/{productId}/branding", WmpcClient.of("productId", productId), Map.of(), body);
    }

    /** GET /api/v1/licensing/vendor/products/{productId}/guides · operationId: licensing_get_vendor_products_productId_guides · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object licensing_get_vendor_products_productId_guides(String productId, Map<String, Object> query)
    {
        return client.request("GET", "/api/v1/licensing/vendor/products/{productId}/guides", WmpcClient.of("productId", productId), query == null ? Map.of() : query, null);
    }

    /** POST /api/v1/licensing/vendor/products/{productId}/guides · operationId: licensing_post_vendor_products_productId_guides · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object licensing_post_vendor_products_productId_guides(String productId, String body)
    {
        return client.request("POST", "/api/v1/licensing/vendor/products/{productId}/guides", WmpcClient.of("productId", productId), Map.of(), body);
    }

    /** GET /api/v1/licensing/vendor/products/{productId}/plans · operationId: licensing_get_vendor_products_productId_plans · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object licensing_get_vendor_products_productId_plans(String productId)
    {
        return client.request("GET", "/api/v1/licensing/vendor/products/{productId}/plans", WmpcClient.of("productId", productId), Map.of(), null);
    }

    /** POST /api/v1/licensing/vendor/products/{productId}/plans · operationId: licensing_post_vendor_products_productId_plans · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object licensing_post_vendor_products_productId_plans(String productId, String body)
    {
        return client.request("POST", "/api/v1/licensing/vendor/products/{productId}/plans", WmpcClient.of("productId", productId), Map.of(), body);
    }

    /** GET /api/v1/licensing/vendor/products/{productId}/versions · operationId: licensing_get_vendor_products_productId_versions · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object licensing_get_vendor_products_productId_versions(String productId)
    {
        return client.request("GET", "/api/v1/licensing/vendor/products/{productId}/versions", WmpcClient.of("productId", productId), Map.of(), null);
    }

    /** POST /api/v1/licensing/vendor/products/{productId}/versions · operationId: licensing_post_vendor_products_productId_versions · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object licensing_post_vendor_products_productId_versions(String productId, String body)
    {
        return client.request("POST", "/api/v1/licensing/vendor/products/{productId}/versions", WmpcClient.of("productId", productId), Map.of(), body);
    }

    /** GET /api/v1/licensing/vendor/products/{productId}/webhooks · operationId: licensing_get_vendor_products_productId_webhooks · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object licensing_get_vendor_products_productId_webhooks(String productId, Map<String, Object> query)
    {
        return client.request("GET", "/api/v1/licensing/vendor/products/{productId}/webhooks", WmpcClient.of("productId", productId), query == null ? Map.of() : query, null);
    }

    /** POST /api/v1/licensing/vendor/products/{productId}/webhooks · operationId: licensing_post_vendor_products_productId_webhooks · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object licensing_post_vendor_products_productId_webhooks(String productId, String body)
    {
        return client.request("POST", "/api/v1/licensing/vendor/products/{productId}/webhooks", WmpcClient.of("productId", productId), Map.of(), body);
    }

    /** GET /api/v1/licensing/vendor/reports · operationId: licensing_get_vendor_reports · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object licensing_get_vendor_reports(Map<String, Object> query)
    {
        return client.request("GET", "/api/v1/licensing/vendor/reports", Map.of(), query == null ? Map.of() : query, null);
    }

    /** GET /api/v1/licensing/vendor/tickets · operationId: licensing_get_vendor_tickets · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object licensing_get_vendor_tickets()
    {
        return client.request("GET", "/api/v1/licensing/vendor/tickets", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/licensing/vendor/tickets/{ticketId} · operationId: licensing_get_vendor_tickets_ticketId · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object licensing_get_vendor_tickets_ticketId(String ticketId)
    {
        return client.request("GET", "/api/v1/licensing/vendor/tickets/{ticketId}", WmpcClient.of("ticketId", ticketId), Map.of(), null);
    }

    /** PATCH /api/v1/licensing/vendor/tickets/{ticketId} · operationId: licensing_patch_vendor_tickets_ticketId · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object licensing_patch_vendor_tickets_ticketId(String ticketId, String body)
    {
        return client.request("PATCH", "/api/v1/licensing/vendor/tickets/{ticketId}", WmpcClient.of("ticketId", ticketId), Map.of(), body);
    }

    /** POST /api/v1/licensing/vendor/tickets/{ticketId}/attachments · operationId: licensing_post_vendor_tickets_ticketId_attachments · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object licensing_post_vendor_tickets_ticketId_attachments(String ticketId)
    {
        return client.request("POST", "/api/v1/licensing/vendor/tickets/{ticketId}/attachments", WmpcClient.of("ticketId", ticketId), Map.of(), null);
    }

    /** POST /api/v1/licensing/vendor/tickets/{ticketId}/attachments/{attachmentId}/access · operationId: licensing_post_vendor_tickets_ticketId_attachments_attachmentId_access · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object licensing_post_vendor_tickets_ticketId_attachments_attachmentId_access(String ticketId, String attachmentId)
    {
        return client.request("POST", "/api/v1/licensing/vendor/tickets/{ticketId}/attachments/{attachmentId}/access", WmpcClient.of("ticketId", ticketId, "attachmentId", attachmentId), Map.of(), null);
    }

    /** POST /api/v1/licensing/vendor/tickets/{ticketId}/replies · operationId: licensing_post_vendor_tickets_ticketId_replies · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object licensing_post_vendor_tickets_ticketId_replies(String ticketId, String body)
    {
        return client.request("POST", "/api/v1/licensing/vendor/tickets/{ticketId}/replies", WmpcClient.of("ticketId", ticketId), Map.of(), body);
    }

    /** PUT /api/v1/licensing/vendor/versions/{versionId}/package · operationId: licensing_put_vendor_versions_versionId_package · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object licensing_put_vendor_versions_versionId_package(String versionId)
    {
        return client.request("PUT", "/api/v1/licensing/vendor/versions/{versionId}/package", WmpcClient.of("versionId", versionId), Map.of(), null);
    }

    /** POST /api/v1/licensing/vendor/versions/{versionId}/publish · operationId: licensing_post_vendor_versions_versionId_publish · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object licensing_post_vendor_versions_versionId_publish(String versionId, String body)
    {
        return client.request("POST", "/api/v1/licensing/vendor/versions/{versionId}/publish", WmpcClient.of("versionId", versionId), Map.of(), body);
    }

    /** POST /api/v1/licensing/vendor/versions/{versionId}/restore · operationId: licensing_post_vendor_versions_versionId_restore · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object licensing_post_vendor_versions_versionId_restore(String versionId, String body)
    {
        return client.request("POST", "/api/v1/licensing/vendor/versions/{versionId}/restore", WmpcClient.of("versionId", versionId), Map.of(), body);
    }

    /** POST /api/v1/licensing/vendor/versions/{versionId}/withdraw · operationId: licensing_post_vendor_versions_versionId_withdraw · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object licensing_post_vendor_versions_versionId_withdraw(String versionId, String body)
    {
        return client.request("POST", "/api/v1/licensing/vendor/versions/{versionId}/withdraw", WmpcClient.of("versionId", versionId), Map.of(), body);
    }

    /** POST /api/v1/licensing/verify · operationId: licensing_post_verify · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object licensing_post_verify(String body)
    {
        return client.request("POST", "/api/v1/licensing/verify", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/livestreams · operationId: livestream_listStreams · public endpoint (no bearer token required) */
    public Object livestream_listStreams()
    {
        return client.request("GET", "/api/v1/livestreams", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/livestreams · operationId: livestream_createStream · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object livestream_createStream(String body)
    {
        return client.request("POST", "/api/v1/livestreams", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/livestreams/{id} · operationId: livestream_getStream · public endpoint (no bearer token required) */
    public Object livestream_getStream(String id)
    {
        return client.request("GET", "/api/v1/livestreams/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** PUT /api/v1/livestreams/{id} · operationId: livestream_updateStream · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object livestream_updateStream(String id, String body)
    {
        return client.request("PUT", "/api/v1/livestreams/{id}", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/livestreams/{id}/chat · operationId: livestream_getStreamChat · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object livestream_getStreamChat(String id)
    {
        return client.request("GET", "/api/v1/livestreams/{id}/chat", WmpcClient.of("id", id), Map.of(), null);
    }

    /** POST /api/v1/livestreams/{id}/chat/join · operationId: livestream_joinStreamChat · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object livestream_joinStreamChat(String id, String body)
    {
        return client.request("POST", "/api/v1/livestreams/{id}/chat/join", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/livestreams/{id}/end · operationId: livestream_endStream · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object livestream_endStream(String id, String body)
    {
        return client.request("POST", "/api/v1/livestreams/{id}/end", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/livestreams/{id}/ingest · operationId: livestream_getStreamIngest · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object livestream_getStreamIngest(String id)
    {
        return client.request("GET", "/api/v1/livestreams/{id}/ingest", WmpcClient.of("id", id), Map.of(), null);
    }

    /** POST /api/v1/livestreams/{id}/start · operationId: livestream_startStream · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object livestream_startStream(String id, String body)
    {
        return client.request("POST", "/api/v1/livestreams/{id}/start", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/livestreams/{id}/view · operationId: livestream_recordStreamView · public endpoint (no bearer token required) */
    public Object livestream_recordStreamView(String id, String body)
    {
        return client.request("POST", "/api/v1/livestreams/{id}/view", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/livestreams/vendor/my · operationId: livestream_vendorStreams · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object livestream_vendorStreams()
    {
        return client.request("GET", "/api/v1/livestreams/vendor/my", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/localization/context · operationId: localization_context · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object localization_context()
    {
        return client.request("GET", "/api/v1/localization/context", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/localization/countries · operationId: localization_countries · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object localization_countries()
    {
        return client.request("GET", "/api/v1/localization/countries", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/localization/currencies · operationId: localization_listCurrencies · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object localization_listCurrencies()
    {
        return client.request("GET", "/api/v1/localization/currencies", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/localization/display-currencies · operationId: localization_displayCurrencies · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object localization_displayCurrencies()
    {
        return client.request("GET", "/api/v1/localization/display-currencies", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/localization/fx · operationId: localization_upsertFx · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object localization_upsertFx(String body)
    {
        return client.request("POST", "/api/v1/localization/fx", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/localization/fx/convert · operationId: localization_convert · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object localization_convert()
    {
        return client.request("GET", "/api/v1/localization/fx/convert", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/localization/holidays · operationId: localization_holidays · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object localization_holidays()
    {
        return client.request("GET", "/api/v1/localization/holidays", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/localization/languages · operationId: localization_listLanguages · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object localization_listLanguages()
    {
        return client.request("GET", "/api/v1/localization/languages", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/localization/languages · operationId: localization_createLanguage · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object localization_createLanguage(String body)
    {
        return client.request("POST", "/api/v1/localization/languages", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/localization/prices · operationId: localization_prices · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object localization_prices(String body)
    {
        return client.request("POST", "/api/v1/localization/prices", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/localization/rates/health · operationId: localization_ratesHealth · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object localization_ratesHealth()
    {
        return client.request("GET", "/api/v1/localization/rates/health", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/localization/restrictions/{country}/{type} · operationId: localization_checkRestriction · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object localization_checkRestriction(String country, String type)
    {
        return client.request("GET", "/api/v1/localization/restrictions/{country}/{type}", WmpcClient.of("country", country, "type", type), Map.of(), null);
    }

    /** GET /api/v1/locations/admin/analytics · operationId: location_analytics · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object location_analytics()
    {
        return client.request("GET", "/api/v1/locations/admin/analytics", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/locations/admin/countries · operationId: location_adminUpsertCountry · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object location_adminUpsertCountry(String body)
    {
        return client.request("POST", "/api/v1/locations/admin/countries", Map.of(), Map.of(), body);
    }

    /** PUT /api/v1/locations/admin/countries/{iso2}/{field} · operationId: location_adminToggleCountry · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object location_adminToggleCountry(String iso2, String field, String body)
    {
        return client.request("PUT", "/api/v1/locations/admin/countries/{iso2}/{field}", WmpcClient.of("iso2", iso2, "field", field), Map.of(), body);
    }

    /** GET /api/v1/locations/countries · operationId: location_listCountries · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object location_listCountries()
    {
        return client.request("GET", "/api/v1/locations/countries", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/locations/countries/{countryId}/states · operationId: location_listStates · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object location_listStates(String countryId)
    {
        return client.request("GET", "/api/v1/locations/countries/{countryId}/states", WmpcClient.of("countryId", countryId), Map.of(), null);
    }

    /** GET /api/v1/locations/defaults · operationId: location_getMyDefaults · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object location_getMyDefaults()
    {
        return client.request("GET", "/api/v1/locations/defaults", Map.of(), Map.of(), null);
    }

    /** PUT /api/v1/locations/defaults · operationId: location_updateMyDefaults · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object location_updateMyDefaults(String body)
    {
        return client.request("PUT", "/api/v1/locations/defaults", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/locations/detect · operationId: location_detect · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object location_detect()
    {
        return client.request("GET", "/api/v1/locations/detect", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/locations/geo/status · operationId: location_geoStatus · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object location_geoStatus()
    {
        return client.request("GET", "/api/v1/locations/geo/status", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/locations/products/{productId}/display · operationId: location_getDisplayLocations · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object location_getDisplayLocations(String productId)
    {
        return client.request("GET", "/api/v1/locations/products/{productId}/display", WmpcClient.of("productId", productId), Map.of(), null);
    }

    /** PUT /api/v1/locations/products/{productId}/display · operationId: location_setDisplayLocations · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object location_setDisplayLocations(String productId, String body)
    {
        return client.request("PUT", "/api/v1/locations/products/{productId}/display", WmpcClient.of("productId", productId), Map.of(), body);
    }

    /** GET /api/v1/locations/products/{productId}/region-pricing · operationId: location_getRegionPricing · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object location_getRegionPricing(String productId)
    {
        return client.request("GET", "/api/v1/locations/products/{productId}/region-pricing", WmpcClient.of("productId", productId), Map.of(), null);
    }

    /** PUT /api/v1/locations/products/{productId}/shipping · operationId: location_setShippingLocations · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object location_setShippingLocations(String productId, String body)
    {
        return client.request("PUT", "/api/v1/locations/products/{productId}/shipping", WmpcClient.of("productId", productId), Map.of(), body);
    }

    /** POST /api/v1/locations/region-pricing · operationId: location_setRegionPricing · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object location_setRegionPricing(String body)
    {
        return client.request("POST", "/api/v1/locations/region-pricing", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/locations/resolve · operationId: location_resolve · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object location_resolve()
    {
        return client.request("GET", "/api/v1/locations/resolve", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/locations/reverse · operationId: location_reverse · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object location_reverse()
    {
        return client.request("GET", "/api/v1/locations/reverse", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/locations/search · operationId: location_search · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object location_search()
    {
        return client.request("GET", "/api/v1/locations/search", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/locations/states/{stateId}/cities · operationId: location_listCities · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object location_listCities(String stateId)
    {
        return client.request("GET", "/api/v1/locations/states/{stateId}/cities", WmpcClient.of("stateId", stateId), Map.of(), null);
    }

    /** GET /api/v1/logistics/couriers · operationId: logisticsNetwork_listCouriers · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object logisticsNetwork_listCouriers()
    {
        return client.request("GET", "/api/v1/logistics/couriers", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/logistics/couriers · operationId: logisticsNetwork_createCourier · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object logisticsNetwork_createCourier(String body)
    {
        return client.request("POST", "/api/v1/logistics/couriers", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/logistics/routes · operationId: logisticsNetwork_createRoute · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object logisticsNetwork_createRoute(String body)
    {
        return client.request("POST", "/api/v1/logistics/routes", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/low-code/apps · operationId: lowCode_listApps · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object lowCode_listApps()
    {
        return client.request("GET", "/api/v1/low-code/apps", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/low-code/apps · operationId: lowCode_createApp · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object lowCode_createApp(String body)
    {
        return client.request("POST", "/api/v1/low-code/apps", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/low-code/endpoints · operationId: lowCode_addEndpoint · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object lowCode_addEndpoint(String body)
    {
        return client.request("POST", "/api/v1/low-code/endpoints", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/low-code/objects · operationId: lowCode_addObject · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object lowCode_addObject(String body)
    {
        return client.request("POST", "/api/v1/low-code/objects", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/low-code/pages · operationId: lowCode_addPage · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object lowCode_addPage(String body)
    {
        return client.request("POST", "/api/v1/low-code/pages", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/loyalty/account · operationId: loyalty_getAccount · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object loyalty_getAccount()
    {
        return client.request("GET", "/api/v1/loyalty/account", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/loyalty/redeem · operationId: loyalty_redeem · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object loyalty_redeem(String body)
    {
        return client.request("POST", "/api/v1/loyalty/redeem", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/loyalty/transactions · operationId: loyalty_listTransactions · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object loyalty_listTransactions()
    {
        return client.request("GET", "/api/v1/loyalty/transactions", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/marketplace-governance/review-cases · operationId: marketplaceGovernance_listReviewCases · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object marketplaceGovernance_listReviewCases()
    {
        return client.request("GET", "/api/v1/marketplace-governance/review-cases", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/marketplace-governance/review-cases · operationId: marketplaceGovernance_createReviewCase · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object marketplaceGovernance_createReviewCase(String body)
    {
        return client.request("POST", "/api/v1/marketplace-governance/review-cases", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/marketplace-governance/review-cases/{id}/resolve · operationId: marketplaceGovernance_resolveReviewCase · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object marketplaceGovernance_resolveReviewCase(String id, String body)
    {
        return client.request("POST", "/api/v1/marketplace-governance/review-cases/{id}/resolve", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/marketplace/rfq · operationId: marketplaceRfq_adminListRfqs · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object marketplaceRfq_adminListRfqs()
    {
        return client.request("GET", "/api/v1/marketplace/rfq", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/marketplace/rfq · operationId: marketplaceRfq_createRfq · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object marketplaceRfq_createRfq(String body)
    {
        return client.request("POST", "/api/v1/marketplace/rfq", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/marketplace/rfq/{id} · operationId: marketplaceRfq_getRfq · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object marketplaceRfq_getRfq(String id)
    {
        return client.request("GET", "/api/v1/marketplace/rfq/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** POST /api/v1/marketplace/rfq/{id}/close · operationId: marketplaceRfq_closeRfq · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object marketplaceRfq_closeRfq(String id, String body)
    {
        return client.request("POST", "/api/v1/marketplace/rfq/{id}/close", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/marketplace/rfq/{id}/quotes · operationId: marketplaceRfq_submitQuote · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object marketplaceRfq_submitQuote(String id, String body)
    {
        return client.request("POST", "/api/v1/marketplace/rfq/{id}/quotes", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/marketplace/rfq/mine · operationId: marketplaceRfq_myRfqs · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object marketplaceRfq_myRfqs()
    {
        return client.request("GET", "/api/v1/marketplace/rfq/mine", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/marketplace/rfq/quotes/{quoteId}/accept · operationId: marketplaceRfq_acceptQuote · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object marketplaceRfq_acceptQuote(String quoteId, String body)
    {
        return client.request("POST", "/api/v1/marketplace/rfq/quotes/{quoteId}/accept", WmpcClient.of("quoteId", quoteId), Map.of(), body);
    }

    /** GET /api/v1/marketplace/rfq/quotes/mine · operationId: marketplaceRfq_myQuotes · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object marketplaceRfq_myQuotes()
    {
        return client.request("GET", "/api/v1/marketplace/rfq/quotes/mine", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/marketplaces/marketplaces · operationId: marketplaceFederation_listMarketplaces · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object marketplaceFederation_listMarketplaces()
    {
        return client.request("GET", "/api/v1/marketplaces/marketplaces", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/marketplaces/marketplaces · operationId: marketplaceFederation_createMarketplace · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object marketplaceFederation_createMarketplace(String body)
    {
        return client.request("POST", "/api/v1/marketplaces/marketplaces", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/marketplaces/marketplaces/{id}/regions · operationId: marketplaceFederation_addRegion · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object marketplaceFederation_addRegion(String id, String body)
    {
        return client.request("POST", "/api/v1/marketplaces/marketplaces/{id}/regions", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/master-data/duplicates · operationId: masterData_listDuplicates · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object masterData_listDuplicates()
    {
        return client.request("GET", "/api/v1/master-data/duplicates", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/master-data/duplicates · operationId: masterData_recordDuplicate · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object masterData_recordDuplicate(String body)
    {
        return client.request("POST", "/api/v1/master-data/duplicates", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/master-data/merge-requests · operationId: masterData_createMerge · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object masterData_createMerge(String body)
    {
        return client.request("POST", "/api/v1/master-data/merge-requests", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/master-data/merge-requests/{id}/approve · operationId: masterData_approveMerge · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object masterData_approveMerge(String id, String body)
    {
        return client.request("POST", "/api/v1/master-data/merge-requests/{id}/approve", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/master-data/quality · operationId: masterData_updateQuality · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object masterData_updateQuality(String body)
    {
        return client.request("POST", "/api/v1/master-data/quality", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/master-data/records · operationId: masterData_listRecords · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object masterData_listRecords()
    {
        return client.request("GET", "/api/v1/master-data/records", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/master-data/records · operationId: masterData_createRecord · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object masterData_createRecord(String body)
    {
        return client.request("POST", "/api/v1/master-data/records", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/maturity/assessments · operationId: maturityModel_listAssessments · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object maturityModel_listAssessments()
    {
        return client.request("GET", "/api/v1/maturity/assessments", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/maturity/assessments · operationId: maturityModel_createAssessment · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object maturityModel_createAssessment(String body)
    {
        return client.request("POST", "/api/v1/maturity/assessments", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/maturity/dimensions · operationId: maturityModel_listDimensions · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object maturityModel_listDimensions()
    {
        return client.request("GET", "/api/v1/maturity/dimensions", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/maturity/dimensions · operationId: maturityModel_upsertDimension · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object maturityModel_upsertDimension(String body)
    {
        return client.request("POST", "/api/v1/maturity/dimensions", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/mobility/catalog · operationId: mobility_get_catalog · public endpoint (no bearer token required) */
    public Object mobility_get_catalog()
    {
        return client.request("GET", "/api/v1/mobility/catalog", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/mobility/categories · operationId: mobility_get_categories · public endpoint (no bearer token required) */
    public Object mobility_get_categories()
    {
        return client.request("GET", "/api/v1/mobility/categories", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/mobility/listings · operationId: mobility_get_listings · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object mobility_get_listings()
    {
        return client.request("GET", "/api/v1/mobility/listings", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/mobility/listings · operationId: mobility_post_listings · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object mobility_post_listings(String body)
    {
        return client.request("POST", "/api/v1/mobility/listings", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/mobility/products/{id} · operationId: mobility_get_products_id · public endpoint (no bearer token required) */
    public Object mobility_get_products_id(String id)
    {
        return client.request("GET", "/api/v1/mobility/products/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** GET /api/v1/mobility/search · operationId: mobility_get_search · public endpoint (no bearer token required) */
    public Object mobility_get_search()
    {
        return client.request("GET", "/api/v1/mobility/search", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/monetization/admin/banners · operationId: monetization_adminListBanners · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object monetization_adminListBanners()
    {
        return client.request("GET", "/api/v1/monetization/admin/banners", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/monetization/admin/banners · operationId: monetization_createBanner · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object monetization_createBanner(String body)
    {
        return client.request("POST", "/api/v1/monetization/admin/banners", Map.of(), Map.of(), body);
    }

    /** DELETE /api/v1/monetization/admin/banners/{id} · operationId: monetization_deleteBanner · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object monetization_deleteBanner(String id)
    {
        return client.request("DELETE", "/api/v1/monetization/admin/banners/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** GET /api/v1/monetization/admin/promotions · operationId: monetization_adminListCards · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object monetization_adminListCards()
    {
        return client.request("GET", "/api/v1/monetization/admin/promotions", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/monetization/admin/promotions · operationId: monetization_createCard · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object monetization_createCard(String body)
    {
        return client.request("POST", "/api/v1/monetization/admin/promotions", Map.of(), Map.of(), body);
    }

    /** PUT /api/v1/monetization/admin/promotions/{id} · operationId: monetization_updateCard · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object monetization_updateCard(String id, String body)
    {
        return client.request("PUT", "/api/v1/monetization/admin/promotions/{id}", WmpcClient.of("id", id), Map.of(), body);
    }

    /** DELETE /api/v1/monetization/admin/promotions/{id} · operationId: monetization_removeCard · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object monetization_removeCard(String id)
    {
        return client.request("DELETE", "/api/v1/monetization/admin/promotions/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** POST /api/v1/monetization/admin/promotions/media · operationId: monetization_uploadCardImage · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object monetization_uploadCardImage(String body)
    {
        return client.request("POST", "/api/v1/monetization/admin/promotions/media", Map.of(), Map.of(), body);
    }

    /** PUT /api/v1/monetization/admin/promotions/order · operationId: monetization_reorderCards · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object monetization_reorderCards(String body)
    {
        return client.request("PUT", "/api/v1/monetization/admin/promotions/order", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/monetization/admin/promotions/preview · operationId: monetization_previewCards · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object monetization_previewCards()
    {
        return client.request("GET", "/api/v1/monetization/admin/promotions/preview", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/monetization/banners · operationId: monetization_listBanners · public endpoint (no bearer token required) */
    public Object monetization_listBanners()
    {
        return client.request("GET", "/api/v1/monetization/banners", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/monetization/featured · operationId: monetization_listFeatured · public endpoint (no bearer token required) */
    public Object monetization_listFeatured()
    {
        return client.request("GET", "/api/v1/monetization/featured", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/monetization/featured · operationId: monetization_createFeatured · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object monetization_createFeatured(String body)
    {
        return client.request("POST", "/api/v1/monetization/featured", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/monetization/featured/quote · operationId: monetization_quoteFeatured · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object monetization_quoteFeatured(String body)
    {
        return client.request("POST", "/api/v1/monetization/featured/quote", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/monetization/promotions · operationId: monetization_listCards · public endpoint (no bearer token required) */
    public Object monetization_listCards()
    {
        return client.request("GET", "/api/v1/monetization/promotions", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/newsletters/campaigns · operationId: newsletter_createCampaign · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object newsletter_createCampaign(String body)
    {
        return client.request("POST", "/api/v1/newsletters/campaigns", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/newsletters/campaigns/{id}/send · operationId: newsletter_sendCampaign · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object newsletter_sendCampaign(String id, String body)
    {
        return client.request("POST", "/api/v1/newsletters/campaigns/{id}/send", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/newsletters/preview · operationId: newsletter_preview · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object newsletter_preview(String body)
    {
        return client.request("POST", "/api/v1/newsletters/preview", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/newsletters/subscribers · operationId: newsletter_subscribers · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object newsletter_subscribers()
    {
        return client.request("GET", "/api/v1/newsletters/subscribers", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/newsletters/subscription · operationId: newsletter_getSubscription · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object newsletter_getSubscription()
    {
        return client.request("GET", "/api/v1/newsletters/subscription", Map.of(), Map.of(), null);
    }

    /** PUT /api/v1/newsletters/subscription · operationId: newsletter_setSubscription · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object newsletter_setSubscription(String body)
    {
        return client.request("PUT", "/api/v1/newsletters/subscription", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/newsletters/templates · operationId: newsletter_listTemplates · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object newsletter_listTemplates()
    {
        return client.request("GET", "/api/v1/newsletters/templates", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/newsletters/templates · operationId: newsletter_saveTemplate · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object newsletter_saveTemplate(String body)
    {
        return client.request("POST", "/api/v1/newsletters/templates", Map.of(), Map.of(), body);
    }

    /** PUT /api/v1/newsletters/templates/{name} · operationId: newsletter_saveTemplate_2 · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object newsletter_saveTemplate_2(String name, String body)
    {
        return client.request("PUT", "/api/v1/newsletters/templates/{name}", WmpcClient.of("name", name), Map.of(), body);
    }

    /** DELETE /api/v1/newsletters/templates/{name} · operationId: newsletter_deleteTemplate · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object newsletter_deleteTemplate(String name)
    {
        return client.request("DELETE", "/api/v1/newsletters/templates/{name}", WmpcClient.of("name", name), Map.of(), null);
    }

    /** GET /api/v1/ng/admin/certification · operationId: nigerianService_adminCertificationReport · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object nigerianService_adminCertificationReport()
    {
        return client.request("GET", "/api/v1/ng/admin/certification", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/ng/admin/orders/{id}/provider-refund · operationId: nigerianService_adminProviderRefund · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object nigerianService_adminProviderRefund(String id, String body)
    {
        return client.request("POST", "/api/v1/ng/admin/orders/{id}/provider-refund", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/ng/admin/provider-health · operationId: nigerianService_adminProviderHealth · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object nigerianService_adminProviderHealth()
    {
        return client.request("GET", "/api/v1/ng/admin/provider-health", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/ng/admin/provider-health/rollup · operationId: nigerianService_adminRunHealthRollup · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object nigerianService_adminRunHealthRollup(String body)
    {
        return client.request("POST", "/api/v1/ng/admin/provider-health/rollup", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/ng/admin/providers/airalo · operationId: nigerianService_adminGetAiraloConfig · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object nigerianService_adminGetAiraloConfig()
    {
        return client.request("GET", "/api/v1/ng/admin/providers/airalo", Map.of(), Map.of(), null);
    }

    /** PUT /api/v1/ng/admin/providers/airalo · operationId: nigerianService_adminSaveAiraloConfig · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object nigerianService_adminSaveAiraloConfig(String body)
    {
        return client.request("PUT", "/api/v1/ng/admin/providers/airalo", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/ng/admin/providers/airalo/test · operationId: nigerianService_adminTestAiralo · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object nigerianService_adminTestAiralo(String body)
    {
        return client.request("POST", "/api/v1/ng/admin/providers/airalo/test", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/ng/admin/providers/gds · operationId: nigerianService_adminGetGdsConfig · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object nigerianService_adminGetGdsConfig()
    {
        return client.request("GET", "/api/v1/ng/admin/providers/gds", Map.of(), Map.of(), null);
    }

    /** PUT /api/v1/ng/admin/providers/gds · operationId: nigerianService_adminSaveGdsConfig · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object nigerianService_adminSaveGdsConfig(String body)
    {
        return client.request("PUT", "/api/v1/ng/admin/providers/gds", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/ng/admin/providers/gds/test · operationId: nigerianService_adminTestGds · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object nigerianService_adminTestGds(String body)
    {
        return client.request("POST", "/api/v1/ng/admin/providers/gds/test", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/ng/admin/providers/herosms · operationId: nigerianService_adminGetHerosmsConfig · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object nigerianService_adminGetHerosmsConfig()
    {
        return client.request("GET", "/api/v1/ng/admin/providers/herosms", Map.of(), Map.of(), null);
    }

    /** PUT /api/v1/ng/admin/providers/herosms · operationId: nigerianService_adminSaveHerosmsConfig · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object nigerianService_adminSaveHerosmsConfig(String body)
    {
        return client.request("PUT", "/api/v1/ng/admin/providers/herosms", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/ng/admin/providers/herosms/test · operationId: nigerianService_adminTestHerosms · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object nigerianService_adminTestHerosms(String body)
    {
        return client.request("POST", "/api/v1/ng/admin/providers/herosms/test", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/ng/admin/providers/reloadly · operationId: nigerianService_adminGetReloadlyConfig · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object nigerianService_adminGetReloadlyConfig()
    {
        return client.request("GET", "/api/v1/ng/admin/providers/reloadly", Map.of(), Map.of(), null);
    }

    /** PUT /api/v1/ng/admin/providers/reloadly · operationId: nigerianService_adminSaveReloadlyConfig · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object nigerianService_adminSaveReloadlyConfig(String body)
    {
        return client.request("PUT", "/api/v1/ng/admin/providers/reloadly", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/ng/admin/providers/reloadly/test · operationId: nigerianService_adminTestReloadly · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object nigerianService_adminTestReloadly(String body)
    {
        return client.request("POST", "/api/v1/ng/admin/providers/reloadly/test", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/ng/admin/providers/truphone · operationId: nigerianService_adminGetTruphoneConfig · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object nigerianService_adminGetTruphoneConfig()
    {
        return client.request("GET", "/api/v1/ng/admin/providers/truphone", Map.of(), Map.of(), null);
    }

    /** PUT /api/v1/ng/admin/providers/truphone · operationId: nigerianService_adminSaveTruphoneConfig · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object nigerianService_adminSaveTruphoneConfig(String body)
    {
        return client.request("PUT", "/api/v1/ng/admin/providers/truphone", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/ng/admin/providers/truphone/test · operationId: nigerianService_adminTestTruphone · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object nigerianService_adminTestTruphone(String body)
    {
        return client.request("POST", "/api/v1/ng/admin/providers/truphone/test", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/ng/admin/providers/twilio · operationId: nigerianService_adminGetTwilioConfig · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object nigerianService_adminGetTwilioConfig()
    {
        return client.request("GET", "/api/v1/ng/admin/providers/twilio", Map.of(), Map.of(), null);
    }

    /** PUT /api/v1/ng/admin/providers/twilio · operationId: nigerianService_adminSaveTwilioConfig · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object nigerianService_adminSaveTwilioConfig(String body)
    {
        return client.request("PUT", "/api/v1/ng/admin/providers/twilio", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/ng/admin/providers/twilio/test · operationId: nigerianService_adminTestTwilio · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object nigerianService_adminTestTwilio(String body)
    {
        return client.request("POST", "/api/v1/ng/admin/providers/twilio/test", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/ng/admin/providers/vonage · operationId: nigerianService_adminGetVonageConfig · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object nigerianService_adminGetVonageConfig()
    {
        return client.request("GET", "/api/v1/ng/admin/providers/vonage", Map.of(), Map.of(), null);
    }

    /** PUT /api/v1/ng/admin/providers/vonage · operationId: nigerianService_adminSaveVonageConfig · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object nigerianService_adminSaveVonageConfig(String body)
    {
        return client.request("PUT", "/api/v1/ng/admin/providers/vonage", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/ng/admin/providers/vonage/test · operationId: nigerianService_adminTestVonage · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object nigerianService_adminTestVonage(String body)
    {
        return client.request("POST", "/api/v1/ng/admin/providers/vonage/test", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/ng/admin/providers/vtpass · operationId: nigerianService_adminGetVtpassConfig · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object nigerianService_adminGetVtpassConfig()
    {
        return client.request("GET", "/api/v1/ng/admin/providers/vtpass", Map.of(), Map.of(), null);
    }

    /** PUT /api/v1/ng/admin/providers/vtpass · operationId: nigerianService_adminSaveVtpassConfig · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object nigerianService_adminSaveVtpassConfig(String body)
    {
        return client.request("PUT", "/api/v1/ng/admin/providers/vtpass", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/ng/admin/providers/vtpass/test · operationId: nigerianService_adminTestVtpass · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object nigerianService_adminTestVtpass(String body)
    {
        return client.request("POST", "/api/v1/ng/admin/providers/vtpass/test", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/ng/admin/providers/vtpass/variations · operationId: nigerianService_adminVtpassVariations · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object nigerianService_adminVtpassVariations()
    {
        return client.request("GET", "/api/v1/ng/admin/providers/vtpass/variations", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/ng/admin/reconciliation · operationId: nigerianService_adminReconciliationDashboard · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object nigerianService_adminReconciliationDashboard()
    {
        return client.request("GET", "/api/v1/ng/admin/reconciliation", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/ng/admin/reconciliation/run · operationId: nigerianService_adminRunReconciliation · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object nigerianService_adminRunReconciliation(String body)
    {
        return client.request("POST", "/api/v1/ng/admin/reconciliation/run", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/ng/admin/services · operationId: nigerianService_adminListCatalog · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object nigerianService_adminListCatalog()
    {
        return client.request("GET", "/api/v1/ng/admin/services", Map.of(), Map.of(), null);
    }

    /** PUT /api/v1/ng/admin/services · operationId: nigerianService_adminUpsertCatalog · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object nigerianService_adminUpsertCatalog(String body)
    {
        return client.request("PUT", "/api/v1/ng/admin/services", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/ng/admin/usage · operationId: nigerianService_adminUsage · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object nigerianService_adminUsage()
    {
        return client.request("GET", "/api/v1/ng/admin/usage", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/ng/flights/admin/bookings · operationId: flightBooking_adminListBookings · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object flightBooking_adminListBookings()
    {
        return client.request("GET", "/api/v1/ng/flights/admin/bookings", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/ng/flights/airlines · operationId: flightBooking_listAirlines · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object flightBooking_listAirlines()
    {
        return client.request("GET", "/api/v1/ng/flights/airlines", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/ng/flights/bookings · operationId: flightBooking_listMyBookings · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object flightBooking_listMyBookings()
    {
        return client.request("GET", "/api/v1/ng/flights/bookings", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/ng/flights/bookings · operationId: flightBooking_createBooking · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object flightBooking_createBooking(String body)
    {
        return client.request("POST", "/api/v1/ng/flights/bookings", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/ng/flights/bookings/{id} · operationId: flightBooking_getBooking · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object flightBooking_getBooking(String id)
    {
        return client.request("GET", "/api/v1/ng/flights/bookings/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** POST /api/v1/ng/flights/bookings/{id}/cancel · operationId: flightBooking_cancelBooking · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object flightBooking_cancelBooking(String id, String body)
    {
        return client.request("POST", "/api/v1/ng/flights/bookings/{id}/cancel", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/ng/flights/bookings/{id}/confirm · operationId: flightBooking_confirmBooking · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object flightBooking_confirmBooking(String id, String body)
    {
        return client.request("POST", "/api/v1/ng/flights/bookings/{id}/confirm", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/ng/flights/bookings/{id}/pay · operationId: flightBooking_payBooking · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object flightBooking_payBooking(String id, String body)
    {
        return client.request("POST", "/api/v1/ng/flights/bookings/{id}/pay", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/ng/flights/search · operationId: flightBooking_searchFlights · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object flightBooking_searchFlights()
    {
        return client.request("GET", "/api/v1/ng/flights/search", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/ng/orders · operationId: nigerianService_listMyOrders · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object nigerianService_listMyOrders()
    {
        return client.request("GET", "/api/v1/ng/orders", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/ng/orders/{id}/assign-number · operationId: nigerianService_assignNumber · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object nigerianService_assignNumber(String id, String body)
    {
        return client.request("POST", "/api/v1/ng/orders/{id}/assign-number", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/ng/orders/{id}/esim/instructions · operationId: nigerianService_esimInstructions · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object nigerianService_esimInstructions(String id)
    {
        return client.request("GET", "/api/v1/ng/orders/{id}/esim/instructions", WmpcClient.of("id", id), Map.of(), null);
    }

    /** GET /api/v1/ng/orders/{id}/esim/usage · operationId: nigerianService_esimUsage · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object nigerianService_esimUsage(String id)
    {
        return client.request("GET", "/api/v1/ng/orders/{id}/esim/usage", WmpcClient.of("id", id), Map.of(), null);
    }

    /** GET /api/v1/ng/orders/{id}/logs · operationId: nigerianService_orderLogs · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object nigerianService_orderLogs(String id)
    {
        return client.request("GET", "/api/v1/ng/orders/{id}/logs", WmpcClient.of("id", id), Map.of(), null);
    }

    /** POST /api/v1/ng/orders/{id}/payment/confirm · operationId: nigerianService_confirmGatewayPayment · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object nigerianService_confirmGatewayPayment(String id, String body)
    {
        return client.request("POST", "/api/v1/ng/orders/{id}/payment/confirm", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/ng/orders/{id}/payment/resume · operationId: nigerianService_resumeGatewayService · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object nigerianService_resumeGatewayService(String id, String body)
    {
        return client.request("POST", "/api/v1/ng/orders/{id}/payment/resume", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/ng/orders/{id}/poll · operationId: nigerianService_pollStatus · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object nigerianService_pollStatus(String id, String body)
    {
        return client.request("POST", "/api/v1/ng/orders/{id}/poll", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/ng/orders/{id}/release-number · operationId: nigerianService_releaseNumber · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object nigerianService_releaseNumber(String id, String body)
    {
        return client.request("POST", "/api/v1/ng/orders/{id}/release-number", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/ng/orders/{id}/renew-number · operationId: nigerianService_renewNumber · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object nigerianService_renewNumber(String id, String body)
    {
        return client.request("POST", "/api/v1/ng/orders/{id}/renew-number", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/ng/orders/{id}/resume-number · operationId: nigerianService_resumeNumber · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object nigerianService_resumeNumber(String id, String body)
    {
        return client.request("POST", "/api/v1/ng/orders/{id}/resume-number", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/ng/orders/{id}/suspend-number · operationId: nigerianService_suspendNumber · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object nigerianService_suspendNumber(String id, String body)
    {
        return client.request("POST", "/api/v1/ng/orders/{id}/suspend-number", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/ng/orders/{id}/top-up · operationId: nigerianService_topUpResource · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object nigerianService_topUpResource(String id, String body)
    {
        return client.request("POST", "/api/v1/ng/orders/{id}/top-up", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/ng/orders/{id}/verify-otp · operationId: nigerianService_verifyOtp · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object nigerianService_verifyOtp(String id, String body)
    {
        return client.request("POST", "/api/v1/ng/orders/{id}/verify-otp", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/ng/services · operationId: nigerianService_listCatalog · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object nigerianService_listCatalog()
    {
        return client.request("GET", "/api/v1/ng/services", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/ng/services/esim/packages · operationId: nigerianService_listEsimPackages · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object nigerianService_listEsimPackages()
    {
        return client.request("GET", "/api/v1/ng/services/esim/packages", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/ng/services/gateway-checkout · operationId: nigerianService_gatewayCheckout · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object nigerianService_gatewayCheckout(String body)
    {
        return client.request("POST", "/api/v1/ng/services/gateway-checkout", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/ng/services/phone-numbers/search · operationId: nigerianService_searchPhoneNumbers · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object nigerianService_searchPhoneNumbers()
    {
        return client.request("GET", "/api/v1/ng/services/phone-numbers/search", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/ng/services/purchase · operationId: nigerianService_purchase · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object nigerianService_purchase(String body)
    {
        return client.request("POST", "/api/v1/ng/services/purchase", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/ng/services/quote · operationId: nigerianService_quote · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object nigerianService_quote(String body)
    {
        return client.request("POST", "/api/v1/ng/services/quote", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/ng/services/vtpass/verify · operationId: nigerianService_verifyVtpassDestination · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object nigerianService_verifyVtpassDestination(String body)
    {
        return client.request("POST", "/api/v1/ng/services/vtpass/verify", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/ng/webhooks/{provider} · operationId: nigerianService_providerWebhook · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object nigerianService_providerWebhook(String provider, String body)
    {
        return client.request("POST", "/api/v1/ng/webhooks/{provider}", WmpcClient.of("provider", provider), Map.of(), body);
    }

    /** GET /api/v1/notification-center/inbox · operationId: notificationCenter_inbox · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object notificationCenter_inbox()
    {
        return client.request("GET", "/api/v1/notification-center/inbox", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/notification-center/inbox/{notificationId}/read · operationId: notificationCenter_markRead · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object notificationCenter_markRead(String notificationId, String body)
    {
        return client.request("POST", "/api/v1/notification-center/inbox/{notificationId}/read", WmpcClient.of("notificationId", notificationId), Map.of(), body);
    }

    /** GET /api/v1/notification-center/templates · operationId: notificationCenter_listTemplates · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object notificationCenter_listTemplates()
    {
        return client.request("GET", "/api/v1/notification-center/templates", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/notification-center/templates · operationId: notificationCenter_createTemplate · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object notificationCenter_createTemplate(String body)
    {
        return client.request("POST", "/api/v1/notification-center/templates", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/notification-center/timeline/{entityType}/{entityId} · operationId: notificationCenter_timeline · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object notificationCenter_timeline(String entityType, String entityId)
    {
        return client.request("GET", "/api/v1/notification-center/timeline/{entityType}/{entityId}", WmpcClient.of("entityType", entityType, "entityId", entityId), Map.of(), null);
    }

    /** POST /api/v1/notification-center/timeline/{entityType}/{entityId} · operationId: notificationCenter_appendTimeline · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object notificationCenter_appendTimeline(String entityType, String entityId, String body)
    {
        return client.request("POST", "/api/v1/notification-center/timeline/{entityType}/{entityId}", WmpcClient.of("entityType", entityType, "entityId", entityId), Map.of(), body);
    }

    /** GET /api/v1/notifications · operationId: notification_getMyNotifications · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object notification_getMyNotifications()
    {
        return client.request("GET", "/api/v1/notifications", Map.of(), Map.of(), null);
    }

    /** DELETE /api/v1/notifications/{id} · operationId: notification_deleteNotification · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object notification_deleteNotification(String id)
    {
        return client.request("DELETE", "/api/v1/notifications/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** POST /api/v1/notifications/{id}/archive · operationId: notification_archive · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object notification_archive(String id, String body)
    {
        return client.request("POST", "/api/v1/notifications/{id}/archive", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/notifications/{id}/read · operationId: notification_markRead_2 · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object notification_markRead_2(String id, String body)
    {
        return client.request("POST", "/api/v1/notifications/{id}/read", WmpcClient.of("id", id), Map.of(), body);
    }

    /** PUT /api/v1/notifications/{id}/read · operationId: notification_markRead · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object notification_markRead(String id, String body)
    {
        return client.request("PUT", "/api/v1/notifications/{id}/read", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/notifications/{id}/unarchive · operationId: notification_unarchive · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object notification_unarchive(String id, String body)
    {
        return client.request("POST", "/api/v1/notifications/{id}/unarchive", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/notifications/archive-all · operationId: notification_archiveAll · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object notification_archiveAll(String body)
    {
        return client.request("POST", "/api/v1/notifications/archive-all", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/notifications/history · operationId: notification_history · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object notification_history()
    {
        return client.request("GET", "/api/v1/notifications/history", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/notifications/preferences · operationId: notification_getPreferences · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object notification_getPreferences()
    {
        return client.request("GET", "/api/v1/notifications/preferences", Map.of(), Map.of(), null);
    }

    /** PUT /api/v1/notifications/preferences · operationId: notification_updatePreference · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object notification_updatePreference(String body)
    {
        return client.request("PUT", "/api/v1/notifications/preferences", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/notifications/push/public-key · operationId: notification_getPushPublicKey · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object notification_getPushPublicKey()
    {
        return client.request("GET", "/api/v1/notifications/push/public-key", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/notifications/push/subscribe · operationId: notification_registerPushSubscription · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object notification_registerPushSubscription(String body)
    {
        return client.request("POST", "/api/v1/notifications/push/subscribe", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/notifications/push/subscriptions · operationId: notification_listPushSubscriptions · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object notification_listPushSubscriptions()
    {
        return client.request("GET", "/api/v1/notifications/push/subscriptions", Map.of(), Map.of(), null);
    }

    /** DELETE /api/v1/notifications/push/subscriptions/{id} · operationId: notification_removePushSubscription · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object notification_removePushSubscription(String id)
    {
        return client.request("DELETE", "/api/v1/notifications/push/subscriptions/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** POST /api/v1/notifications/push/test · operationId: notification_sendTestPush · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object notification_sendTestPush(String body)
    {
        return client.request("POST", "/api/v1/notifications/push/test", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/notifications/read-all · operationId: notification_markAllRead · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object notification_markAllRead(String body)
    {
        return client.request("POST", "/api/v1/notifications/read-all", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/observability/anomalies · operationId: observability_anomalies · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object observability_anomalies()
    {
        return client.request("GET", "/api/v1/observability/anomalies", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/observability/health · operationId: observability_health · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object observability_health(String body)
    {
        return client.request("POST", "/api/v1/observability/health", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/observability/logs · operationId: observability_createLog · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object observability_createLog(String body)
    {
        return client.request("POST", "/api/v1/observability/logs", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/observability/metrics · operationId: observability_get_metrics · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object observability_get_metrics()
    {
        return client.request("GET", "/api/v1/observability/metrics", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/observability/metrics · operationId: observability_createMetric · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object observability_createMetric(String body)
    {
        return client.request("POST", "/api/v1/observability/metrics", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/observability/summary · operationId: observability_summary · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object observability_summary()
    {
        return client.request("GET", "/api/v1/observability/summary", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/omnichannel/channels · operationId: omnichannel_listChannels · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object omnichannel_listChannels()
    {
        return client.request("GET", "/api/v1/omnichannel/channels", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/omnichannel/channels · operationId: omnichannel_createChannel · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object omnichannel_createChannel(String body)
    {
        return client.request("POST", "/api/v1/omnichannel/channels", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/omnichannel/channels/{channelId}/inventory-sync · operationId: omnichannel_syncInventory · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object omnichannel_syncInventory(String channelId, String body)
    {
        return client.request("POST", "/api/v1/omnichannel/channels/{channelId}/inventory-sync", WmpcClient.of("channelId", channelId), Map.of(), body);
    }

    /** GET /api/v1/omnichannel/channels/{channelId}/orders · operationId: omnichannel_channelOrders_2 · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object omnichannel_channelOrders_2(String channelId)
    {
        return client.request("GET", "/api/v1/omnichannel/channels/{channelId}/orders", WmpcClient.of("channelId", channelId), Map.of(), null);
    }

    /** GET /api/v1/omnichannel/orders · operationId: omnichannel_channelOrders · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object omnichannel_channelOrders()
    {
        return client.request("GET", "/api/v1/omnichannel/orders", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/operations/certification/issue · operationId: operations_issueCert · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object operations_issueCert(String body)
    {
        return client.request("POST", "/api/v1/operations/certification/issue", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/operations/certification/mine · operationId: operations_myCerts · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object operations_myCerts()
    {
        return client.request("GET", "/api/v1/operations/certification/mine", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/operations/certification/programs · operationId: operations_listPrograms · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object operations_listPrograms()
    {
        return client.request("GET", "/api/v1/operations/certification/programs", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/operations/certification/programs · operationId: operations_createProgram · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object operations_createProgram(String body)
    {
        return client.request("POST", "/api/v1/operations/certification/programs", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/operations/compliance/checks · operationId: operations_listChecks · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object operations_listChecks()
    {
        return client.request("GET", "/api/v1/operations/compliance/checks", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/operations/compliance/checks · operationId: operations_createCheck · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object operations_createCheck(String body)
    {
        return client.request("POST", "/api/v1/operations/compliance/checks", Map.of(), Map.of(), body);
    }

    /** PUT /api/v1/operations/compliance/checks/{id}/resolve · operationId: operations_resolveCheck · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object operations_resolveCheck(String id, String body)
    {
        return client.request("PUT", "/api/v1/operations/compliance/checks/{id}/resolve", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/operations/procurement · operationId: operations_listProcurement · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object operations_listProcurement()
    {
        return client.request("GET", "/api/v1/operations/procurement", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/operations/procurement · operationId: operations_createProcurement · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object operations_createProcurement(String body)
    {
        return client.request("POST", "/api/v1/operations/procurement", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/operations/suppliers · operationId: operations_listSuppliers · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object operations_listSuppliers()
    {
        return client.request("GET", "/api/v1/operations/suppliers", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/operations/suppliers · operationId: operations_createSupplier · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object operations_createSupplier(String body)
    {
        return client.request("POST", "/api/v1/operations/suppliers", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/operations/tax/rules · operationId: operations_listTax · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object operations_listTax()
    {
        return client.request("GET", "/api/v1/operations/tax/rules", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/operations/tax/rules · operationId: operations_upsertTax · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object operations_upsertTax(String body)
    {
        return client.request("POST", "/api/v1/operations/tax/rules", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/orders · operationId: order_listOrders · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object order_listOrders()
    {
        return client.request("GET", "/api/v1/orders", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/orders · operationId: order_createOrder · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object order_createOrder(String body)
    {
        return client.request("POST", "/api/v1/orders", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/orders/{id} · operationId: order_getOrder · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object order_getOrder(String id)
    {
        return client.request("GET", "/api/v1/orders/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** POST /api/v1/orders/{id}/cancel · operationId: order_cancelOrder · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object order_cancelOrder(String id, String body)
    {
        return client.request("POST", "/api/v1/orders/{id}/cancel", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/orders/{id}/confirm-delivery · operationId: order_confirmOrderDelivery · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object order_confirmOrderDelivery(String id, String body)
    {
        return client.request("POST", "/api/v1/orders/{id}/confirm-delivery", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/orders/{id}/receipt · operationId: order_getOrderReceipt · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object order_getOrderReceipt(String id)
    {
        return client.request("GET", "/api/v1/orders/{id}/receipt", WmpcClient.of("id", id), Map.of(), null);
    }

    /** PUT /api/v1/orders/{id}/status · operationId: order_updateOrderStatus · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object order_updateOrderStatus(String id, String body)
    {
        return client.request("PUT", "/api/v1/orders/{id}/status", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/organizations/members · operationId: organizationBuilder_addMember · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object organizationBuilder_addMember(String body)
    {
        return client.request("POST", "/api/v1/organizations/members", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/organizations/organizations · operationId: organizationBuilder_listOrgs · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object organizationBuilder_listOrgs()
    {
        return client.request("GET", "/api/v1/organizations/organizations", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/organizations/organizations · operationId: organizationBuilder_createOrg · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object organizationBuilder_createOrg(String body)
    {
        return client.request("POST", "/api/v1/organizations/organizations", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/organizations/organizations/{orgId}/members · operationId: organizationBuilder_listMembers · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object organizationBuilder_listMembers(String orgId)
    {
        return client.request("GET", "/api/v1/organizations/organizations/{orgId}/members", WmpcClient.of("orgId", orgId), Map.of(), null);
    }

    /** POST /api/v1/organizations/units · operationId: organizationBuilder_addUnit · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object organizationBuilder_addUnit(String body)
    {
        return client.request("POST", "/api/v1/organizations/units", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/pages · operationId: pageBuilder_listPages · public endpoint (no bearer token required) */
    public Object pageBuilder_listPages()
    {
        return client.request("GET", "/api/v1/pages", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/pages · operationId: pageBuilder_createPage · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object pageBuilder_createPage(String body)
    {
        return client.request("POST", "/api/v1/pages", Map.of(), Map.of(), body);
    }

    /** PUT /api/v1/pages/{id}/blocks · operationId: pageBuilder_setBlocks · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object pageBuilder_setBlocks(String id, String body)
    {
        return client.request("PUT", "/api/v1/pages/{id}/blocks", WmpcClient.of("id", id), Map.of(), body);
    }

    /** PUT /api/v1/pages/{id}/publish · operationId: pageBuilder_publishPage · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object pageBuilder_publishPage(String id, String body)
    {
        return client.request("PUT", "/api/v1/pages/{id}/publish", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/pages/{slug} · operationId: pageBuilder_getPage · public endpoint (no bearer token required) */
    public Object pageBuilder_getPage(String slug)
    {
        return client.request("GET", "/api/v1/pages/{slug}", WmpcClient.of("slug", slug), Map.of(), null);
    }

    /** GET /api/v1/partners/certifications · operationId: partnerEcosystem_listCertifications · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object partnerEcosystem_listCertifications()
    {
        return client.request("GET", "/api/v1/partners/certifications", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/partners/certifications · operationId: partnerEcosystem_certifyPartner · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object partnerEcosystem_certifyPartner(String body)
    {
        return client.request("POST", "/api/v1/partners/certifications", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/partners/partners · operationId: partnerEcosystem_listPartners · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object partnerEcosystem_listPartners()
    {
        return client.request("GET", "/api/v1/partners/partners", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/partners/partners · operationId: partnerEcosystem_createPartner · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object partnerEcosystem_createPartner(String body)
    {
        return client.request("POST", "/api/v1/partners/partners", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/payment-intent-engine/attempts · operationId: paymentIntentEngine_listAttempts · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object paymentIntentEngine_listAttempts()
    {
        return client.request("GET", "/api/v1/payment-intent-engine/attempts", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/payment-intent-engine/attempts · operationId: paymentIntentEngine_recordAttempt · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object paymentIntentEngine_recordAttempt(String body)
    {
        return client.request("POST", "/api/v1/payment-intent-engine/attempts", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/payment-intent-engine/currencies · operationId: paymentIntentEngine_listCurrencies · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object paymentIntentEngine_listCurrencies()
    {
        return client.request("GET", "/api/v1/payment-intent-engine/currencies", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/payment-intent-engine/currencies · operationId: paymentIntentEngine_upsertCurrency · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object paymentIntentEngine_upsertCurrency(String body)
    {
        return client.request("POST", "/api/v1/payment-intent-engine/currencies", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/payment-intent-engine/disputes · operationId: paymentIntentEngine_listDisputes · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object paymentIntentEngine_listDisputes()
    {
        return client.request("GET", "/api/v1/payment-intent-engine/disputes", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/payment-intent-engine/disputes · operationId: paymentIntentEngine_createDispute · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object paymentIntentEngine_createDispute(String body)
    {
        return client.request("POST", "/api/v1/payment-intent-engine/disputes", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/payment-intent-engine/disputes/{id}/resolve · operationId: paymentIntentEngine_resolveDispute · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object paymentIntentEngine_resolveDispute(String id, String body)
    {
        return client.request("POST", "/api/v1/payment-intent-engine/disputes/{id}/resolve", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/payment-intent-engine/geo-rules · operationId: paymentIntentEngine_listGeoRules · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object paymentIntentEngine_listGeoRules()
    {
        return client.request("GET", "/api/v1/payment-intent-engine/geo-rules", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/payment-intent-engine/geo-rules · operationId: paymentIntentEngine_createGeoRule · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object paymentIntentEngine_createGeoRule(String body)
    {
        return client.request("POST", "/api/v1/payment-intent-engine/geo-rules", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/payment-intent-engine/health · operationId: paymentIntentEngine_listHealth · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object paymentIntentEngine_listHealth()
    {
        return client.request("GET", "/api/v1/payment-intent-engine/health", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/payment-intent-engine/health · operationId: paymentIntentEngine_recordHealth · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object paymentIntentEngine_recordHealth(String body)
    {
        return client.request("POST", "/api/v1/payment-intent-engine/health", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/payment-intent-engine/intents · operationId: paymentIntentEngine_listIntents · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object paymentIntentEngine_listIntents()
    {
        return client.request("GET", "/api/v1/payment-intent-engine/intents", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/payment-intent-engine/intents · operationId: paymentIntentEngine_createIntent · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object paymentIntentEngine_createIntent(String body)
    {
        return client.request("POST", "/api/v1/payment-intent-engine/intents", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/payment-intent-engine/intents/{id}/confirm · operationId: paymentExecution_confirmIntent · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object paymentExecution_confirmIntent(String id, String body)
    {
        return client.request("POST", "/api/v1/payment-intent-engine/intents/{id}/confirm", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/payment-intent-engine/intents/{id}/execute · operationId: paymentExecution_executeIntent · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object paymentExecution_executeIntent(String id, String body)
    {
        return client.request("POST", "/api/v1/payment-intent-engine/intents/{id}/execute", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/payment-intent-engine/intents/{id}/provider · operationId: paymentIntentEngine_selectProvider · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object paymentIntentEngine_selectProvider(String id, String body)
    {
        return client.request("POST", "/api/v1/payment-intent-engine/intents/{id}/provider", WmpcClient.of("id", id), Map.of(), body);
    }

    /** PATCH /api/v1/payment-intent-engine/intents/{id}/status · operationId: paymentIntentEngine_updateStatus · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object paymentIntentEngine_updateStatus(String id, String body)
    {
        return client.request("PATCH", "/api/v1/payment-intent-engine/intents/{id}/status", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/payment-intent-engine/providers · operationId: paymentIntentEngine_listProviders · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object paymentIntentEngine_listProviders()
    {
        return client.request("GET", "/api/v1/payment-intent-engine/providers", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/payment-intent-engine/providers · operationId: paymentIntentEngine_upsertProvider · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object paymentIntentEngine_upsertProvider(String body)
    {
        return client.request("POST", "/api/v1/payment-intent-engine/providers", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/payment-intent-engine/providers/execution · operationId: paymentExecution_executionModes · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object paymentExecution_executionModes()
    {
        return client.request("GET", "/api/v1/payment-intent-engine/providers/execution", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/payment-intent-engine/providers/sync · operationId: paymentExecution_syncProviders · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object paymentExecution_syncProviders(String body)
    {
        return client.request("POST", "/api/v1/payment-intent-engine/providers/sync", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/payment-intent-engine/reconciliation · operationId: paymentIntentEngine_listReconciliations · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object paymentIntentEngine_listReconciliations()
    {
        return client.request("GET", "/api/v1/payment-intent-engine/reconciliation", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/payment-intent-engine/reconciliation · operationId: paymentIntentEngine_createReconciliation · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object paymentIntentEngine_createReconciliation(String body)
    {
        return client.request("POST", "/api/v1/payment-intent-engine/reconciliation", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/payment-intent-engine/reconciliation-cases · operationId: paymentIntentEngine_listReconCases · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object paymentIntentEngine_listReconCases()
    {
        return client.request("GET", "/api/v1/payment-intent-engine/reconciliation-cases", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/payment-intent-engine/reconciliation-cases · operationId: paymentIntentEngine_createReconCase · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object paymentIntentEngine_createReconCase(String body)
    {
        return client.request("POST", "/api/v1/payment-intent-engine/reconciliation-cases", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/payment-intent-engine/reconciliation-cases/{id}/resolve · operationId: paymentIntentEngine_resolveReconCase · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object paymentIntentEngine_resolveReconCase(String id, String body)
    {
        return client.request("POST", "/api/v1/payment-intent-engine/reconciliation-cases/{id}/resolve", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/payment-intent-engine/webhooks · operationId: paymentIntentEngine_listWebhooks · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object paymentIntentEngine_listWebhooks()
    {
        return client.request("GET", "/api/v1/payment-intent-engine/webhooks", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/payment-intent-engine/webhooks · operationId: paymentIntentEngine_ingestWebhook · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object paymentIntentEngine_ingestWebhook(String body)
    {
        return client.request("POST", "/api/v1/payment-intent-engine/webhooks", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/payment-intent-engine/webhooks/{id}/processed · operationId: paymentIntentEngine_markWebhookProcessed · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object paymentIntentEngine_markWebhookProcessed(String id, String body)
    {
        return client.request("POST", "/api/v1/payment-intent-engine/webhooks/{id}/processed", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/payment-intent-engine/webhooks/{provider} · operationId: paymentExecution_engineWebhook_2 · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object paymentExecution_engineWebhook_2(String provider)
    {
        return client.request("GET", "/api/v1/payment-intent-engine/webhooks/{provider}", WmpcClient.of("provider", provider), Map.of(), null);
    }

    /** POST /api/v1/payment-intent-engine/webhooks/{provider} · operationId: paymentExecution_engineWebhook · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object paymentExecution_engineWebhook(String provider, String body)
    {
        return client.request("POST", "/api/v1/payment-intent-engine/webhooks/{provider}", WmpcClient.of("provider", provider), Map.of(), body);
    }

    /** GET /api/v1/payments/gateways · operationId: payment_listConfiguredGateways · public endpoint (no bearer token required) */
    public Object payment_listConfiguredGateways()
    {
        return client.request("GET", "/api/v1/payments/gateways", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/payments/initialize · operationId: payment_initializePayment · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object payment_initializePayment(String body)
    {
        return client.request("POST", "/api/v1/payments/initialize", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/payments/transactions · operationId: payment_myTransactions · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object payment_myTransactions()
    {
        return client.request("GET", "/api/v1/payments/transactions", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/payments/verify · operationId: payment_verifyPayment · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object payment_verifyPayment()
    {
        return client.request("GET", "/api/v1/payments/verify", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/payments/webhook/{gateway} · operationId: payment_webhook_2 · public endpoint (no bearer token required) */
    public Object payment_webhook_2(String gateway)
    {
        return client.request("GET", "/api/v1/payments/webhook/{gateway}", WmpcClient.of("gateway", gateway), Map.of(), null);
    }

    /** POST /api/v1/payments/webhook/{gateway} · operationId: payment_webhook · public endpoint (no bearer token required) */
    public Object payment_webhook(String gateway, String body)
    {
        return client.request("POST", "/api/v1/payments/webhook/{gateway}", WmpcClient.of("gateway", gateway), Map.of(), body);
    }

    /** GET /api/v1/pharmacy · operationId: pharmacy_getHealthcareOverview · public endpoint (no bearer token required) */
    public Object pharmacy_getHealthcareOverview()
    {
        return client.request("GET", "/api/v1/pharmacy", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/pharmacy/admin/audit/access · operationId: pharmacy_adminAccessLogs · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object pharmacy_adminAccessLogs()
    {
        return client.request("GET", "/api/v1/pharmacy/admin/audit/access", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/pharmacy/admin/audit/decisions · operationId: pharmacy_adminReviewDecisions · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object pharmacy_adminReviewDecisions()
    {
        return client.request("GET", "/api/v1/pharmacy/admin/audit/decisions", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/pharmacy/admin/audit/verify · operationId: pharmacy_adminVerifyAuditChain · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object pharmacy_adminVerifyAuditChain()
    {
        return client.request("GET", "/api/v1/pharmacy/admin/audit/verify", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/pharmacy/admin/credentials/{credentialId}/review · operationId: pharmacy_adminReviewCredential · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object pharmacy_adminReviewCredential(String credentialId, String body)
    {
        return client.request("POST", "/api/v1/pharmacy/admin/credentials/{credentialId}/review", WmpcClient.of("credentialId", credentialId), Map.of(), body);
    }

    /** GET /api/v1/pharmacy/admin/expiring-credentials · operationId: pharmacy_adminExpiringCredentials · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object pharmacy_adminExpiringCredentials()
    {
        return client.request("GET", "/api/v1/pharmacy/admin/expiring-credentials", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/pharmacy/admin/incidents · operationId: pharmacy_adminListIncidents · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object pharmacy_adminListIncidents()
    {
        return client.request("GET", "/api/v1/pharmacy/admin/incidents", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/pharmacy/admin/incidents/{ref} · operationId: pharmacy_adminGetIncident · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object pharmacy_adminGetIncident(String ref)
    {
        return client.request("GET", "/api/v1/pharmacy/admin/incidents/{ref}", WmpcClient.of("ref", ref), Map.of(), null);
    }

    /** POST /api/v1/pharmacy/admin/incidents/{ref}/action · operationId: pharmacy_adminActOnIncident · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object pharmacy_adminActOnIncident(String ref, String body)
    {
        return client.request("POST", "/api/v1/pharmacy/admin/incidents/{ref}/action", WmpcClient.of("ref", ref), Map.of(), body);
    }

    /** GET /api/v1/pharmacy/admin/incidents/stats · operationId: pharmacy_adminIncidentStats · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object pharmacy_adminIncidentStats()
    {
        return client.request("GET", "/api/v1/pharmacy/admin/incidents/stats", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/pharmacy/admin/medicines · operationId: pharmacy_adminListMedicines · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object pharmacy_adminListMedicines()
    {
        return client.request("GET", "/api/v1/pharmacy/admin/medicines", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/pharmacy/admin/medicines/{medicineId}/review · operationId: pharmacy_adminReviewMedicine · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object pharmacy_adminReviewMedicine(String medicineId, String body)
    {
        return client.request("POST", "/api/v1/pharmacy/admin/medicines/{medicineId}/review", WmpcClient.of("medicineId", medicineId), Map.of(), body);
    }

    /** GET /api/v1/pharmacy/admin/providers · operationId: pharmacy_adminListProviders · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object pharmacy_adminListProviders()
    {
        return client.request("GET", "/api/v1/pharmacy/admin/providers", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/pharmacy/admin/providers/{providerId}/review · operationId: pharmacy_adminReviewProvider · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object pharmacy_adminReviewProvider(String providerId, String body)
    {
        return client.request("POST", "/api/v1/pharmacy/admin/providers/{providerId}/review", WmpcClient.of("providerId", providerId), Map.of(), body);
    }

    /** GET /api/v1/pharmacy/admin/regions · operationId: pharmacy_adminListRegions · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object pharmacy_adminListRegions()
    {
        return client.request("GET", "/api/v1/pharmacy/admin/regions", Map.of(), Map.of(), null);
    }

    /** PUT /api/v1/pharmacy/admin/regions · operationId: pharmacy_adminUpsertRegion · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object pharmacy_adminUpsertRegion(String body)
    {
        return client.request("PUT", "/api/v1/pharmacy/admin/regions", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/pharmacy/admin/regions/{countryCode}/suspend · operationId: pharmacy_adminSuspendRegion · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object pharmacy_adminSuspendRegion(String countryCode, String body)
    {
        return client.request("POST", "/api/v1/pharmacy/admin/regions/{countryCode}/suspend", WmpcClient.of("countryCode", countryCode), Map.of(), body);
    }

    /** GET /api/v1/pharmacy/admin/services · operationId: pharmacy_adminListServices · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object pharmacy_adminListServices()
    {
        return client.request("GET", "/api/v1/pharmacy/admin/services", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/pharmacy/admin/services/{serviceUid}/review · operationId: pharmacy_adminReviewService · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object pharmacy_adminReviewService(String serviceUid, String body)
    {
        return client.request("POST", "/api/v1/pharmacy/admin/services/{serviceUid}/review", WmpcClient.of("serviceUid", serviceUid), Map.of(), body);
    }

    /** GET /api/v1/pharmacy/admin/stats · operationId: pharmacy_adminHealthcareStats · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object pharmacy_adminHealthcareStats()
    {
        return client.request("GET", "/api/v1/pharmacy/admin/stats", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/pharmacy/admin/sweep · operationId: pharmacy_adminRunHealthcareSweep · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object pharmacy_adminRunHealthcareSweep(String body)
    {
        return client.request("POST", "/api/v1/pharmacy/admin/sweep", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/pharmacy/assistant · operationId: pharmacy_healthAssistantCapabilities · public endpoint (no bearer token required) */
    public Object pharmacy_healthAssistantCapabilities()
    {
        return client.request("GET", "/api/v1/pharmacy/assistant", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/pharmacy/assistant · operationId: pharmacy_askHealthAssistant · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object pharmacy_askHealthAssistant(String body)
    {
        return client.request("POST", "/api/v1/pharmacy/assistant", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/pharmacy/availability · operationId: pharmacy_getHealthcareAvailability · public endpoint (no bearer token required) */
    public Object pharmacy_getHealthcareAvailability()
    {
        return client.request("GET", "/api/v1/pharmacy/availability", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/pharmacy/benefits · operationId: pharmacy_getBenefits · public endpoint (no bearer token required) */
    public Object pharmacy_getBenefits()
    {
        return client.request("GET", "/api/v1/pharmacy/benefits", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/pharmacy/benefits/check · operationId: pharmacy_checkBenefits · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object pharmacy_checkBenefits(String body)
    {
        return client.request("POST", "/api/v1/pharmacy/benefits/check", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/pharmacy/consents · operationId: pharmacy_getMyHealthcareConsents · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object pharmacy_getMyHealthcareConsents()
    {
        return client.request("GET", "/api/v1/pharmacy/consents", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/pharmacy/consents · operationId: pharmacy_setMyHealthcareConsent · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object pharmacy_setMyHealthcareConsent(String body)
    {
        return client.request("POST", "/api/v1/pharmacy/consents", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/pharmacy/documents · operationId: pharmacy_uploadHealthcareDocument · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object pharmacy_uploadHealthcareDocument(String body)
    {
        return client.request("POST", "/api/v1/pharmacy/documents", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/pharmacy/education · operationId: pharmacy_listEducation · public endpoint (no bearer token required) */
    public Object pharmacy_listEducation()
    {
        return client.request("GET", "/api/v1/pharmacy/education", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/pharmacy/education/{slug} · operationId: pharmacy_getEducationArticle · public endpoint (no bearer token required) */
    public Object pharmacy_getEducationArticle(String slug)
    {
        return client.request("GET", "/api/v1/pharmacy/education/{slug}", WmpcClient.of("slug", slug), Map.of(), null);
    }

    /** POST /api/v1/pharmacy/incidents · operationId: pharmacy_reportIncident · public endpoint (no bearer token required) */
    public Object pharmacy_reportIncident(String body)
    {
        return client.request("POST", "/api/v1/pharmacy/incidents", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/pharmacy/incidents/mine · operationId: pharmacy_listMyIncidents · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object pharmacy_listMyIncidents()
    {
        return client.request("GET", "/api/v1/pharmacy/incidents/mine", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/pharmacy/medicines · operationId: pharmacy_listHealthcareMedicines · public endpoint (no bearer token required) */
    public Object pharmacy_listHealthcareMedicines()
    {
        return client.request("GET", "/api/v1/pharmacy/medicines", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/pharmacy/medicines/{productId} · operationId: pharmacy_getHealthcareMedicine · public endpoint (no bearer token required) */
    public Object pharmacy_getHealthcareMedicine(String productId)
    {
        return client.request("GET", "/api/v1/pharmacy/medicines/{productId}", WmpcClient.of("productId", productId), Map.of(), null);
    }

    /** GET /api/v1/pharmacy/orders · operationId: pharmacy_listMyPharmacyOrders · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object pharmacy_listMyPharmacyOrders()
    {
        return client.request("GET", "/api/v1/pharmacy/orders", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/pharmacy/orders/{orderId}/cancel · operationId: pharmacy_cancelPharmacyOrder · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object pharmacy_cancelPharmacyOrder(String orderId, String body)
    {
        return client.request("POST", "/api/v1/pharmacy/orders/{orderId}/cancel", WmpcClient.of("orderId", orderId), Map.of(), body);
    }

    /** GET /api/v1/pharmacy/orders/{orderId}/manifest · operationId: pharmacy_getPharmacyOrderManifest · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object pharmacy_getPharmacyOrderManifest(String orderId)
    {
        return client.request("GET", "/api/v1/pharmacy/orders/{orderId}/manifest", WmpcClient.of("orderId", orderId), Map.of(), null);
    }

    /** POST /api/v1/pharmacy/orders/{orderId}/review · operationId: pharmacy_reviewPharmacyOrder · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object pharmacy_reviewPharmacyOrder(String orderId, String body)
    {
        return client.request("POST", "/api/v1/pharmacy/orders/{orderId}/review", WmpcClient.of("orderId", orderId), Map.of(), body);
    }

    /** GET /api/v1/pharmacy/orders/queue · operationId: pharmacy_listProviderPharmacyOrders · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object pharmacy_listProviderPharmacyOrders()
    {
        return client.request("GET", "/api/v1/pharmacy/orders/queue", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/pharmacy/pharmacy-product-flags · operationId: pharmacy_getMyPrescriptionFlags · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object pharmacy_getMyPrescriptionFlags()
    {
        return client.request("GET", "/api/v1/pharmacy/pharmacy-product-flags", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/pharmacy/prescription-requirements · operationId: pharmacy_getPrescriptionRequirements · public endpoint (no bearer token required) */
    public Object pharmacy_getPrescriptionRequirements()
    {
        return client.request("GET", "/api/v1/pharmacy/prescription-requirements", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/pharmacy/prescriptions · operationId: pharmacy_listMyPrescriptions · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object pharmacy_listMyPrescriptions()
    {
        return client.request("GET", "/api/v1/pharmacy/prescriptions", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/pharmacy/prescriptions · operationId: pharmacy_submitPrescription · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object pharmacy_submitPrescription(String body)
    {
        return client.request("POST", "/api/v1/pharmacy/prescriptions", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/pharmacy/prescriptions/{ref} · operationId: pharmacy_getMyPrescription · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object pharmacy_getMyPrescription(String ref)
    {
        return client.request("GET", "/api/v1/pharmacy/prescriptions/{ref}", WmpcClient.of("ref", ref), Map.of(), null);
    }

    /** DELETE /api/v1/pharmacy/prescriptions/{ref} · operationId: pharmacy_deleteMyPrescription · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object pharmacy_deleteMyPrescription(String ref)
    {
        return client.request("DELETE", "/api/v1/pharmacy/prescriptions/{ref}", WmpcClient.of("ref", ref), Map.of(), null);
    }

    /** GET /api/v1/pharmacy/prescriptions/{ref}/access-log · operationId: pharmacy_getMyPrescriptionAccess · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object pharmacy_getMyPrescriptionAccess(String ref)
    {
        return client.request("GET", "/api/v1/pharmacy/prescriptions/{ref}/access-log", WmpcClient.of("ref", ref), Map.of(), null);
    }

    /** POST /api/v1/pharmacy/prescriptions/{ref}/cancel · operationId: pharmacy_cancelMyPrescription · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object pharmacy_cancelMyPrescription(String ref, String body)
    {
        return client.request("POST", "/api/v1/pharmacy/prescriptions/{ref}/cancel", WmpcClient.of("ref", ref), Map.of(), body);
    }

    /** POST /api/v1/pharmacy/prescriptions/{ref}/review · operationId: pharmacy_reviewPrescription · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object pharmacy_reviewPrescription(String ref, String body)
    {
        return client.request("POST", "/api/v1/pharmacy/prescriptions/{ref}/review", WmpcClient.of("ref", ref), Map.of(), body);
    }

    /** GET /api/v1/pharmacy/prescriptions/queue · operationId: pharmacy_listPharmacyPrescriptionQueue · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object pharmacy_listPharmacyPrescriptionQueue()
    {
        return client.request("GET", "/api/v1/pharmacy/prescriptions/queue", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/pharmacy/provider/apply · operationId: pharmacy_applyAsHealthcareProvider · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object pharmacy_applyAsHealthcareProvider(String body)
    {
        return client.request("POST", "/api/v1/pharmacy/provider/apply", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/pharmacy/provider/credentials · operationId: pharmacy_addHealthcareCredential · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object pharmacy_addHealthcareCredential(String body)
    {
        return client.request("POST", "/api/v1/pharmacy/provider/credentials", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/pharmacy/provider/me · operationId: pharmacy_getMyHealthcareProvider · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object pharmacy_getMyHealthcareProvider()
    {
        return client.request("GET", "/api/v1/pharmacy/provider/me", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/pharmacy/provider/medicines · operationId: pharmacy_listMyMedicines · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object pharmacy_listMyMedicines()
    {
        return client.request("GET", "/api/v1/pharmacy/provider/medicines", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/pharmacy/provider/medicines · operationId: pharmacy_upsertMyMedicine · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object pharmacy_upsertMyMedicine(String body)
    {
        return client.request("POST", "/api/v1/pharmacy/provider/medicines", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/pharmacy/provider/medicines/{productId}/batches · operationId: pharmacy_listMedicineBatches · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object pharmacy_listMedicineBatches(String productId)
    {
        return client.request("GET", "/api/v1/pharmacy/provider/medicines/{productId}/batches", WmpcClient.of("productId", productId), Map.of(), null);
    }

    /** POST /api/v1/pharmacy/provider/medicines/{productId}/batches · operationId: pharmacy_addMedicineBatch · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object pharmacy_addMedicineBatch(String productId, String body)
    {
        return client.request("POST", "/api/v1/pharmacy/provider/medicines/{productId}/batches", WmpcClient.of("productId", productId), Map.of(), body);
    }

    /** POST /api/v1/pharmacy/provider/medicines/{productId}/submit · operationId: pharmacy_submitMyMedicine · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object pharmacy_submitMyMedicine(String productId, String body)
    {
        return client.request("POST", "/api/v1/pharmacy/provider/medicines/{productId}/submit", WmpcClient.of("productId", productId), Map.of(), body);
    }

    /** GET /api/v1/pharmacy/provider/services · operationId: pharmacy_listMyHealthcareServices · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object pharmacy_listMyHealthcareServices()
    {
        return client.request("GET", "/api/v1/pharmacy/provider/services", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/pharmacy/provider/services · operationId: pharmacy_upsertMyHealthcareService · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object pharmacy_upsertMyHealthcareService(String body)
    {
        return client.request("POST", "/api/v1/pharmacy/provider/services", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/pharmacy/provider/staff · operationId: pharmacy_listHealthcareStaff · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object pharmacy_listHealthcareStaff()
    {
        return client.request("GET", "/api/v1/pharmacy/provider/staff", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/pharmacy/provider/staff · operationId: pharmacy_addHealthcareStaff · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object pharmacy_addHealthcareStaff(String body)
    {
        return client.request("POST", "/api/v1/pharmacy/provider/staff", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/pharmacy/provider/submit-verification · operationId: pharmacy_submitHealthcareVerification · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object pharmacy_submitHealthcareVerification(String body)
    {
        return client.request("POST", "/api/v1/pharmacy/provider/submit-verification", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/pharmacy/providers · operationId: pharmacy_listHealthcareProviders · public endpoint (no bearer token required) */
    public Object pharmacy_listHealthcareProviders()
    {
        return client.request("GET", "/api/v1/pharmacy/providers", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/pharmacy/providers/{slug} · operationId: pharmacy_getHealthcareProvider · public endpoint (no bearer token required) */
    public Object pharmacy_getHealthcareProvider(String slug)
    {
        return client.request("GET", "/api/v1/pharmacy/providers/{slug}", WmpcClient.of("slug", slug), Map.of(), null);
    }

    /** GET /api/v1/pharmacy/services · operationId: pharmacy_listHealthcareServices · public endpoint (no bearer token required) */
    public Object pharmacy_listHealthcareServices()
    {
        return client.request("GET", "/api/v1/pharmacy/services", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/pharmacy/services/{serviceUid}/book · operationId: pharmacy_bookHealthcareService · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object pharmacy_bookHealthcareService(String serviceUid, String body)
    {
        return client.request("POST", "/api/v1/pharmacy/services/{serviceUid}/book", WmpcClient.of("serviceUid", serviceUid), Map.of(), body);
    }

    /** GET /api/v1/pharmacy/wellness · operationId: pharmacy_listWellnessProgrammes · public endpoint (no bearer token required) */
    public Object pharmacy_listWellnessProgrammes()
    {
        return client.request("GET", "/api/v1/pharmacy/wellness", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/policies/approvals · operationId: policyManagement_addApproval · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object policyManagement_addApproval(String body)
    {
        return client.request("POST", "/api/v1/policies/approvals", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/policies/compliance-dashboard · operationId: policyManagement_upsertDashboard · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object policyManagement_upsertDashboard(String body)
    {
        return client.request("POST", "/api/v1/policies/compliance-dashboard", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/policies/enforcements · operationId: policyManagement_listEnforcements · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object policyManagement_listEnforcements()
    {
        return client.request("GET", "/api/v1/policies/enforcements", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/policies/enforcements · operationId: policyManagement_recordEnforcement · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object policyManagement_recordEnforcement(String body)
    {
        return client.request("POST", "/api/v1/policies/enforcements", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/policies/evidence · operationId: policyManagement_attachEvidence · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object policyManagement_attachEvidence(String body)
    {
        return client.request("POST", "/api/v1/policies/evidence", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/policies/policies/{policyId}/approvals · operationId: policyManagement_listApprovals · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object policyManagement_listApprovals(String policyId)
    {
        return client.request("GET", "/api/v1/policies/policies/{policyId}/approvals", WmpcClient.of("policyId", policyId), Map.of(), null);
    }

    /** GET /api/v1/policies/policies/{policyId}/evidence · operationId: policyManagement_listEvidence · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object policyManagement_listEvidence(String policyId)
    {
        return client.request("GET", "/api/v1/policies/policies/{policyId}/evidence", WmpcClient.of("policyId", policyId), Map.of(), null);
    }

    /** GET /api/v1/policies/policies/{policyId}/versions · operationId: policyManagement_listVersions · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object policyManagement_listVersions(String policyId, Map<String, Object> query)
    {
        return client.request("GET", "/api/v1/policies/policies/{policyId}/versions", WmpcClient.of("policyId", policyId), query == null ? Map.of() : query, null);
    }

    /** POST /api/v1/policies/versions · operationId: policyManagement_createVersion · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object policyManagement_createVersion(String body)
    {
        return client.request("POST", "/api/v1/policies/versions", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/pos/availability · operationId: pos_branchAvailability · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object pos_branchAvailability()
    {
        return client.request("GET", "/api/v1/pos/availability", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/pos/cash-movements · operationId: pos_cashMovement · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object pos_cashMovement(String body)
    {
        return client.request("POST", "/api/v1/pos/cash-movements", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/pos/checkout · operationId: pos_checkout · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object pos_checkout(String body)
    {
        return client.request("POST", "/api/v1/pos/checkout", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/pos/hardware · operationId: pos_hardwareList · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object pos_hardwareList()
    {
        return client.request("GET", "/api/v1/pos/hardware", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/pos/hardware/{kind}/guidance · operationId: pos_hardwareGuidance · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object pos_hardwareGuidance(String kind)
    {
        return client.request("GET", "/api/v1/pos/hardware/{kind}/guidance", WmpcClient.of("kind", kind), Map.of(), null);
    }

    /** GET /api/v1/pos/hardware/kinds · operationId: pos_get_hardware_kinds · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object pos_get_hardware_kinds()
    {
        return client.request("GET", "/api/v1/pos/hardware/kinds", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/pos/hardware/test · operationId: pos_hardwareTest · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object pos_hardwareTest(String body)
    {
        return client.request("POST", "/api/v1/pos/hardware/test", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/pos/heartbeat · operationId: pos_post_heartbeat · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object pos_post_heartbeat(String body)
    {
        return client.request("POST", "/api/v1/pos/heartbeat", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/pos/lookup · operationId: pos_lookup · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object pos_lookup()
    {
        return client.request("GET", "/api/v1/pos/lookup", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/pos/me · operationId: pos_myCashier · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object pos_myCashier()
    {
        return client.request("GET", "/api/v1/pos/me", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/pos/ping · operationId: pos_ping · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object pos_ping()
    {
        return client.request("GET", "/api/v1/pos/ping", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/pos/receipts · operationId: pos_get_receipts · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object pos_get_receipts()
    {
        return client.request("GET", "/api/v1/pos/receipts", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/pos/returns · operationId: pos_post_returns · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object pos_post_returns(String body)
    {
        return client.request("POST", "/api/v1/pos/returns", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/pos/returns/{id}/approve · operationId: pos_post_returns_id_approve · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object pos_post_returns_id_approve(String id, String body)
    {
        return client.request("POST", "/api/v1/pos/returns/{id}/approve", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/pos/returns/{id}/inspect · operationId: pos_post_returns_id_inspect · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object pos_post_returns_id_inspect(String id, String body)
    {
        return client.request("POST", "/api/v1/pos/returns/{id}/inspect", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/pos/returns/{id}/refund · operationId: pos_post_returns_id_refund · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object pos_post_returns_id_refund(String id, String body)
    {
        return client.request("POST", "/api/v1/pos/returns/{id}/refund", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/pos/shifts · operationId: pos_myShifts · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object pos_myShifts()
    {
        return client.request("GET", "/api/v1/pos/shifts", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/pos/shifts/close · operationId: pos_closeShift · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object pos_closeShift(String body)
    {
        return client.request("POST", "/api/v1/pos/shifts/close", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/pos/shifts/open · operationId: pos_openShift · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object pos_openShift(String body)
    {
        return client.request("POST", "/api/v1/pos/shifts/open", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/pos/sync · operationId: pos_syncOffline · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object pos_syncOffline(String body)
    {
        return client.request("POST", "/api/v1/pos/sync", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/pos/transactions · operationId: pos_myTransactions · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object pos_myTransactions()
    {
        return client.request("GET", "/api/v1/pos/transactions", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/pos/transactions/{id}/cancel · operationId: pos_cancelTransaction · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object pos_cancelTransaction(String id, String body)
    {
        return client.request("POST", "/api/v1/pos/transactions/{id}/cancel", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/private-security/admin/analytics · operationId: privateSecurity_adminAnalytics · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object privateSecurity_adminAnalytics()
    {
        return client.request("GET", "/api/v1/private-security/admin/analytics", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/private-security/admin/assignments · operationId: privateSecurity_adminAssignments · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object privateSecurity_adminAssignments()
    {
        return client.request("GET", "/api/v1/private-security/admin/assignments", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/private-security/admin/documents/{documentId}/review · operationId: privateSecurity_adminReviewDocument · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object privateSecurity_adminReviewDocument(String documentId, String body)
    {
        return client.request("POST", "/api/v1/private-security/admin/documents/{documentId}/review", WmpcClient.of("documentId", documentId), Map.of(), body);
    }

    /** POST /api/v1/private-security/admin/expire-sweep · operationId: privateSecurity_adminExpireSweep · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object privateSecurity_adminExpireSweep(String body)
    {
        return client.request("POST", "/api/v1/private-security/admin/expire-sweep", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/private-security/admin/policies · operationId: privateSecurity_adminPolicies · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object privateSecurity_adminPolicies()
    {
        return client.request("GET", "/api/v1/private-security/admin/policies", Map.of(), Map.of(), null);
    }

    /** PUT /api/v1/private-security/admin/policies · operationId: privateSecurity_adminUpsertPolicy · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object privateSecurity_adminUpsertPolicy(String body)
    {
        return client.request("PUT", "/api/v1/private-security/admin/policies", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/private-security/admin/reports · operationId: privateSecurity_adminReports · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object privateSecurity_adminReports()
    {
        return client.request("GET", "/api/v1/private-security/admin/reports", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/private-security/admin/reports/{reportId}/resolve · operationId: privateSecurity_adminResolveReport · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object privateSecurity_adminResolveReport(String reportId, String body)
    {
        return client.request("POST", "/api/v1/private-security/admin/reports/{reportId}/resolve", WmpcClient.of("reportId", reportId), Map.of(), body);
    }

    /** GET /api/v1/private-security/admin/requests · operationId: privateSecurity_adminRequests · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object privateSecurity_adminRequests()
    {
        return client.request("GET", "/api/v1/private-security/admin/requests", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/private-security/admin/verifications · operationId: privateSecurity_adminVerifications · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object privateSecurity_adminVerifications()
    {
        return client.request("GET", "/api/v1/private-security/admin/verifications", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/private-security/admin/verifications/{vendorId} · operationId: privateSecurity_adminVerification · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object privateSecurity_adminVerification(String vendorId)
    {
        return client.request("GET", "/api/v1/private-security/admin/verifications/{vendorId}", WmpcClient.of("vendorId", vendorId), Map.of(), null);
    }

    /** POST /api/v1/private-security/admin/verifications/{vendorId}/review · operationId: privateSecurity_adminReviewVerification · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object privateSecurity_adminReviewVerification(String vendorId, String body)
    {
        return client.request("POST", "/api/v1/private-security/admin/verifications/{vendorId}/review", WmpcClient.of("vendorId", vendorId), Map.of(), body);
    }

    /** POST /api/v1/private-security/assignments/{assignmentId}/cancel · operationId: privateSecurity_cancelAssignment · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object privateSecurity_cancelAssignment(String assignmentId, String body)
    {
        return client.request("POST", "/api/v1/private-security/assignments/{assignmentId}/cancel", WmpcClient.of("assignmentId", assignmentId), Map.of(), body);
    }

    /** POST /api/v1/private-security/assignments/{assignmentId}/claim-completion · operationId: privateSecurity_claimCompletion · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object privateSecurity_claimCompletion(String assignmentId, String body)
    {
        return client.request("POST", "/api/v1/private-security/assignments/{assignmentId}/claim-completion", WmpcClient.of("assignmentId", assignmentId), Map.of(), body);
    }

    /** POST /api/v1/private-security/assignments/{assignmentId}/confirm-completion · operationId: privateSecurity_confirmCompletion · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object privateSecurity_confirmCompletion(String assignmentId, String body)
    {
        return client.request("POST", "/api/v1/private-security/assignments/{assignmentId}/confirm-completion", WmpcClient.of("assignmentId", assignmentId), Map.of(), body);
    }

    /** POST /api/v1/private-security/assignments/{assignmentId}/dispute · operationId: privateSecurity_disputeAssignment · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object privateSecurity_disputeAssignment(String assignmentId, String body)
    {
        return client.request("POST", "/api/v1/private-security/assignments/{assignmentId}/dispute", WmpcClient.of("assignmentId", assignmentId), Map.of(), body);
    }

    /** POST /api/v1/private-security/assignments/{assignmentId}/reject-claim · operationId: privateSecurity_rejectClaim · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object privateSecurity_rejectClaim(String assignmentId, String body)
    {
        return client.request("POST", "/api/v1/private-security/assignments/{assignmentId}/reject-claim", WmpcClient.of("assignmentId", assignmentId), Map.of(), body);
    }

    /** POST /api/v1/private-security/assignments/{assignmentId}/start · operationId: privateSecurity_startAssignment · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object privateSecurity_startAssignment(String assignmentId, String body)
    {
        return client.request("POST", "/api/v1/private-security/assignments/{assignmentId}/start", WmpcClient.of("assignmentId", assignmentId), Map.of(), body);
    }

    /** GET /api/v1/private-security/assignments/mine · operationId: privateSecurity_myAssignments · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object privateSecurity_myAssignments()
    {
        return client.request("GET", "/api/v1/private-security/assignments/mine", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/private-security/catalog · operationId: privateSecurity_catalog · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object privateSecurity_catalog()
    {
        return client.request("GET", "/api/v1/private-security/catalog", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/private-security/listings · operationId: privateSecurity_listings · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object privateSecurity_listings()
    {
        return client.request("GET", "/api/v1/private-security/listings", Map.of(), Map.of(), null);
    }

    /** PUT /api/v1/private-security/listings/{productId}/detail · operationId: privateSecurity_upsertListingDetail · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object privateSecurity_upsertListingDetail(String productId, String body)
    {
        return client.request("PUT", "/api/v1/private-security/listings/{productId}/detail", WmpcClient.of("productId", productId), Map.of(), body);
    }

    /** GET /api/v1/private-security/providers · operationId: privateSecurity_providers · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object privateSecurity_providers()
    {
        return client.request("GET", "/api/v1/private-security/providers", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/private-security/providers/{vendorId} · operationId: privateSecurity_provider · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object privateSecurity_provider(String vendorId)
    {
        return client.request("GET", "/api/v1/private-security/providers/{vendorId}", WmpcClient.of("vendorId", vendorId), Map.of(), null);
    }

    /** POST /api/v1/private-security/quotes/{quoteId}/accept · operationId: privateSecurity_acceptQuote · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object privateSecurity_acceptQuote(String quoteId, String body)
    {
        return client.request("POST", "/api/v1/private-security/quotes/{quoteId}/accept", WmpcClient.of("quoteId", quoteId), Map.of(), body);
    }

    /** POST /api/v1/private-security/quotes/{quoteId}/reject · operationId: privateSecurity_rejectQuote · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object privateSecurity_rejectQuote(String quoteId, String body)
    {
        return client.request("POST", "/api/v1/private-security/quotes/{quoteId}/reject", WmpcClient.of("quoteId", quoteId), Map.of(), body);
    }

    /** POST /api/v1/private-security/quotes/{quoteId}/withdraw · operationId: privateSecurity_withdrawQuote · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object privateSecurity_withdrawQuote(String quoteId, String body)
    {
        return client.request("POST", "/api/v1/private-security/quotes/{quoteId}/withdraw", WmpcClient.of("quoteId", quoteId), Map.of(), body);
    }

    /** POST /api/v1/private-security/reports · operationId: privateSecurity_reportProvider · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object privateSecurity_reportProvider(String body)
    {
        return client.request("POST", "/api/v1/private-security/reports", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/private-security/requests · operationId: privateSecurity_createRequest · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object privateSecurity_createRequest(String body)
    {
        return client.request("POST", "/api/v1/private-security/requests", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/private-security/requests/{requestId} · operationId: privateSecurity_getRequest · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object privateSecurity_getRequest(String requestId)
    {
        return client.request("GET", "/api/v1/private-security/requests/{requestId}", WmpcClient.of("requestId", requestId), Map.of(), null);
    }

    /** POST /api/v1/private-security/requests/{requestId}/cancel · operationId: privateSecurity_cancelRequest · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object privateSecurity_cancelRequest(String requestId, String body)
    {
        return client.request("POST", "/api/v1/private-security/requests/{requestId}/cancel", WmpcClient.of("requestId", requestId), Map.of(), body);
    }

    /** POST /api/v1/private-security/requests/{requestId}/quotes · operationId: privateSecurity_submitQuote · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object privateSecurity_submitQuote(String requestId, String body)
    {
        return client.request("POST", "/api/v1/private-security/requests/{requestId}/quotes", WmpcClient.of("requestId", requestId), Map.of(), body);
    }

    /** GET /api/v1/private-security/requests/mine · operationId: privateSecurity_myRequests · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object privateSecurity_myRequests()
    {
        return client.request("GET", "/api/v1/private-security/requests/mine", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/private-security/vendor/open-requests · operationId: privateSecurity_openRequests · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object privateSecurity_openRequests()
    {
        return client.request("GET", "/api/v1/private-security/vendor/open-requests", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/private-security/vendor/quotes · operationId: privateSecurity_myQuotes · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object privateSecurity_myQuotes()
    {
        return client.request("GET", "/api/v1/private-security/vendor/quotes", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/private-security/verification/apply · operationId: privateSecurity_apply · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object privateSecurity_apply(String body)
    {
        return client.request("POST", "/api/v1/private-security/verification/apply", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/private-security/verification/documents · operationId: privateSecurity_addDocument · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object privateSecurity_addDocument(String body)
    {
        return client.request("POST", "/api/v1/private-security/verification/documents", Map.of(), Map.of(), body);
    }

    /** DELETE /api/v1/private-security/verification/documents/{documentId} · operationId: privateSecurity_removeDocument · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object privateSecurity_removeDocument(String documentId)
    {
        return client.request("DELETE", "/api/v1/private-security/verification/documents/{documentId}", WmpcClient.of("documentId", documentId), Map.of(), null);
    }

    /** GET /api/v1/private-security/verification/me · operationId: privateSecurity_myVerification · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object privateSecurity_myVerification()
    {
        return client.request("GET", "/api/v1/private-security/verification/me", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/procurement/approvals · operationId: procurement_approvePurchase · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object procurement_approvePurchase(String body)
    {
        return client.request("POST", "/api/v1/procurement/approvals", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/procurement/bid-evaluations · operationId: procurement_evaluateBid · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object procurement_evaluateBid(String body)
    {
        return client.request("POST", "/api/v1/procurement/bid-evaluations", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/procurement/bids · operationId: procurement_listBids · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object procurement_listBids()
    {
        return client.request("GET", "/api/v1/procurement/bids", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/procurement/bids · operationId: procurement_submitBid · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object procurement_submitBid(String body)
    {
        return client.request("POST", "/api/v1/procurement/bids", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/procurement/contracts · operationId: procurement_listContracts · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object procurement_listContracts()
    {
        return client.request("GET", "/api/v1/procurement/contracts", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/procurement/contracts · operationId: procurement_createContract · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object procurement_createContract(String body)
    {
        return client.request("POST", "/api/v1/procurement/contracts", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/procurement/dashboard · operationId: procurement_dashboard · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object procurement_dashboard(String body)
    {
        return client.request("POST", "/api/v1/procurement/dashboard", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/procurement/supplier-performance · operationId: procurement_recordSupplierPerformance · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object procurement_recordSupplierPerformance(String body)
    {
        return client.request("POST", "/api/v1/procurement/supplier-performance", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/procurement/suppliers · operationId: procurement_listSuppliers · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object procurement_listSuppliers()
    {
        return client.request("GET", "/api/v1/procurement/suppliers", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/procurement/suppliers · operationId: procurement_registerSupplier · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object procurement_registerSupplier(String body)
    {
        return client.request("POST", "/api/v1/procurement/suppliers", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/procurement/tenders · operationId: procurement_listTenders · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object procurement_listTenders()
    {
        return client.request("GET", "/api/v1/procurement/tenders", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/procurement/tenders · operationId: procurement_createTender · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object procurement_createTender(String body)
    {
        return client.request("POST", "/api/v1/procurement/tenders", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/product-types · operationId: productTypeEngine_listTypes · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object productTypeEngine_listTypes()
    {
        return client.request("GET", "/api/v1/product-types", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/product-types/{type} · operationId: productTypeEngine_typeSchema · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object productTypeEngine_typeSchema(String type)
    {
        return client.request("GET", "/api/v1/product-types/{type}", WmpcClient.of("type", type), Map.of(), null);
    }

    /** PATCH /api/v1/product-types/{type}/availability · operationId: productTypeEngine_setAvailability · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object productTypeEngine_setAvailability(String type, String body)
    {
        return client.request("PATCH", "/api/v1/product-types/{type}/availability", WmpcClient.of("type", type), Map.of(), body);
    }

    /** POST /api/v1/product-types/{type}/products · operationId: productTypeEngine_createTypedProduct · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object productTypeEngine_createTypedProduct(String type, String body)
    {
        return client.request("POST", "/api/v1/product-types/{type}/products", WmpcClient.of("type", type), Map.of(), body);
    }

    /** POST /api/v1/product-types/{type}/validate · operationId: productTypeEngine_validateType · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object productTypeEngine_validateType(String type, String body)
    {
        return client.request("POST", "/api/v1/product-types/{type}/validate", WmpcClient.of("type", type), Map.of(), body);
    }

    /** GET /api/v1/product-types/products/{productId} · operationId: productTypeEngine_getTypedProduct · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object productTypeEngine_getTypedProduct(String productId)
    {
        return client.request("GET", "/api/v1/product-types/products/{productId}", WmpcClient.of("productId", productId), Map.of(), null);
    }

    /** GET /api/v1/products · operationId: product_listProducts · public endpoint (no bearer token required) */
    public Object product_listProducts()
    {
        return client.request("GET", "/api/v1/products", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/products · operationId: product_createProduct · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object product_createProduct(String body)
    {
        return client.request("POST", "/api/v1/products", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/products/{id} · operationId: product_getProduct · public endpoint (no bearer token required) */
    public Object product_getProduct(String id)
    {
        return client.request("GET", "/api/v1/products/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** PUT /api/v1/products/{id} · operationId: product_updateProduct · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object product_updateProduct(String id, String body)
    {
        return client.request("PUT", "/api/v1/products/{id}", WmpcClient.of("id", id), Map.of(), body);
    }

    /** DELETE /api/v1/products/{id} · operationId: product_deleteProduct · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object product_deleteProduct(String id)
    {
        return client.request("DELETE", "/api/v1/products/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** GET /api/v1/products/{id}/frequently-bought-with · operationId: productDiscovery_frequentlyPurchasedHandler · public endpoint (no bearer token required) */
    public Object productDiscovery_frequentlyPurchasedHandler(String id)
    {
        return client.request("GET", "/api/v1/products/{id}/frequently-bought-with", WmpcClient.of("id", id), Map.of(), null);
    }

    /** GET /api/v1/products/{id}/offers · operationId: product_getProductOffers · public endpoint (no bearer token required) */
    public Object product_getProductOffers(String id)
    {
        return client.request("GET", "/api/v1/products/{id}/offers", WmpcClient.of("id", id), Map.of(), null);
    }

    /** GET /api/v1/products/{id}/questions · operationId: product_listProductQuestions · public endpoint (no bearer token required) */
    public Object product_listProductQuestions(String id)
    {
        return client.request("GET", "/api/v1/products/{id}/questions", WmpcClient.of("id", id), Map.of(), null);
    }

    /** POST /api/v1/products/{id}/questions · operationId: product_askProductQuestion · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object product_askProductQuestion(String id, String body)
    {
        return client.request("POST", "/api/v1/products/{id}/questions", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/products/{id}/questions/{questionId}/answers · operationId: product_answerProductQuestion · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object product_answerProductQuestion(String id, String questionId, String body)
    {
        return client.request("POST", "/api/v1/products/{id}/questions/{questionId}/answers", WmpcClient.of("id", id, "questionId", questionId), Map.of(), body);
    }

    /** PUT /api/v1/products/{id}/reaction · operationId: product_setReaction · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object product_setReaction(String id, String body)
    {
        return client.request("PUT", "/api/v1/products/{id}/reaction", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/products/{id}/reactions · operationId: product_getReactions · public endpoint (no bearer token required) */
    public Object product_getReactions(String id)
    {
        return client.request("GET", "/api/v1/products/{id}/reactions", WmpcClient.of("id", id), Map.of(), null);
    }

    /** GET /api/v1/products/{id}/similar · operationId: productDiscovery_similarHandler · public endpoint (no bearer token required) */
    public Object productDiscovery_similarHandler(String id)
    {
        return client.request("GET", "/api/v1/products/{id}/similar", WmpcClient.of("id", id), Map.of(), null);
    }

    /** POST /api/v1/products/bulk-csv · operationId: product_bulkUploadCsv · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object product_bulkUploadCsv(String body)
    {
        return client.request("POST", "/api/v1/products/bulk-csv", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/products/categories · operationId: product_listCategories · public endpoint (no bearer token required) */
    public Object product_listCategories()
    {
        return client.request("GET", "/api/v1/products/categories", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/products/categories · operationId: product_createCategory · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object product_createCategory(String body)
    {
        return client.request("POST", "/api/v1/products/categories", Map.of(), Map.of(), body);
    }

    /** PATCH /api/v1/products/categories/{id} · operationId: product_updateCategory · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object product_updateCategory(String id, String body)
    {
        return client.request("PATCH", "/api/v1/products/categories/{id}", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/products/categories/manage · operationId: product_listManagedCategories · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object product_listManagedCategories()
    {
        return client.request("GET", "/api/v1/products/categories/manage", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/products/compare · operationId: product_compareProducts · public endpoint (no bearer token required) */
    public Object product_compareProducts()
    {
        return client.request("GET", "/api/v1/products/compare", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/products/compare/saved · operationId: product_getSavedComparison · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object product_getSavedComparison()
    {
        return client.request("GET", "/api/v1/products/compare/saved", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/products/compare/saved · operationId: product_addSavedComparison · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object product_addSavedComparison(String body)
    {
        return client.request("POST", "/api/v1/products/compare/saved", Map.of(), Map.of(), body);
    }

    /** DELETE /api/v1/products/compare/saved/{productId} · operationId: product_removeSavedComparison · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object product_removeSavedComparison(String productId)
    {
        return client.request("DELETE", "/api/v1/products/compare/saved/{productId}", WmpcClient.of("productId", productId), Map.of(), null);
    }

    /** POST /api/v1/products/media-upload · operationId: product_uploadProductMedia · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object product_uploadProductMedia(String body)
    {
        return client.request("POST", "/api/v1/products/media-upload", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/products/reactions · operationId: product_listReactions · public endpoint (no bearer token required) */
    public Object product_listReactions()
    {
        return client.request("GET", "/api/v1/products/reactions", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/professional-services/bookings · operationId: professionalService_bookings · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object professionalService_bookings()
    {
        return client.request("GET", "/api/v1/professional-services/bookings", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/professional-services/listings · operationId: professionalService_createListing · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object professionalService_createListing(String body)
    {
        return client.request("POST", "/api/v1/professional-services/listings", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/professional-services/listings/{id} · operationId: professionalService_getListing · public endpoint (no bearer token required) */
    public Object professionalService_getListing(String id)
    {
        return client.request("GET", "/api/v1/professional-services/listings/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** PATCH /api/v1/professional-services/listings/{id} · operationId: professionalService_updateListing · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object professionalService_updateListing(String id, String body)
    {
        return client.request("PATCH", "/api/v1/professional-services/listings/{id}", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/professional-services/listings/{id}/availability · operationId: professionalService_availability · public endpoint (no bearer token required) */
    public Object professionalService_availability(String id)
    {
        return client.request("GET", "/api/v1/professional-services/listings/{id}/availability", WmpcClient.of("id", id), Map.of(), null);
    }

    /** POST /api/v1/professional-services/listings/{id}/book · operationId: professionalService_book · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object professionalService_book(String id, String body)
    {
        return client.request("POST", "/api/v1/professional-services/listings/{id}/book", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/professional-services/my-listings · operationId: professionalService_myListings · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object professionalService_myListings()
    {
        return client.request("GET", "/api/v1/professional-services/my-listings", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/professional-services/profile · operationId: professionalService_getMyProfile · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object professionalService_getMyProfile()
    {
        return client.request("GET", "/api/v1/professional-services/profile", Map.of(), Map.of(), null);
    }

    /** PUT /api/v1/professional-services/profile · operationId: professionalService_upsertProfile · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object professionalService_upsertProfile(String body)
    {
        return client.request("PUT", "/api/v1/professional-services/profile", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/professional-services/profiles/{userId} · operationId: professionalService_getProfile · public endpoint (no bearer token required) */
    public Object professionalService_getProfile(String userId)
    {
        return client.request("GET", "/api/v1/professional-services/profiles/{userId}", WmpcClient.of("userId", userId), Map.of(), null);
    }

    /** POST /api/v1/professional-services/reindex · operationId: professionalService_reindex · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object professionalService_reindex(String body)
    {
        return client.request("POST", "/api/v1/professional-services/reindex", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/promotions · operationId: promotion_listPromotions · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object promotion_listPromotions()
    {
        return client.request("GET", "/api/v1/promotions", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/promotions · operationId: promotion_createPromotion · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object promotion_createPromotion(String body)
    {
        return client.request("POST", "/api/v1/promotions", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/promotions/{id}/apply · operationId: promotion_validateAndApply_2 · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object promotion_validateAndApply_2(String id, String body)
    {
        return client.request("POST", "/api/v1/promotions/{id}/apply", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/promotions/{id}/validate · operationId: promotion_validateAndApply · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object promotion_validateAndApply(String id)
    {
        return client.request("GET", "/api/v1/promotions/{id}/validate", WmpcClient.of("id", id), Map.of(), null);
    }

    /** GET /api/v1/promotions/mine · operationId: promotion_listMyPromotions · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object promotion_listMyPromotions()
    {
        return client.request("GET", "/api/v1/promotions/mine", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/public/invoices/{token} · operationId: invoice_viewInvoiceByToken · public endpoint (no bearer token required) */
    public Object invoice_viewInvoiceByToken(String token)
    {
        return client.request("GET", "/api/v1/public/invoices/{token}", WmpcClient.of("token", token), Map.of(), null);
    }

    /** GET /api/v1/public/invoices/{token}/pdf · operationId: invoice_downloadInvoicePdfByToken · public endpoint (no bearer token required) */
    public Object invoice_downloadInvoicePdfByToken(String token)
    {
        return client.request("GET", "/api/v1/public/invoices/{token}/pdf", WmpcClient.of("token", token), Map.of(), null);
    }

    /** GET /api/v1/realtime/events · operationId: realtime_listEvents · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object realtime_listEvents()
    {
        return client.request("GET", "/api/v1/realtime/events", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/recommendations/assistant · operationId: aiRecommendation_assistant · public endpoint (no bearer token required) */
    public Object aiRecommendation_assistant(String body)
    {
        return client.request("POST", "/api/v1/recommendations/assistant", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/recommendations/for-you/{userId} · operationId: aiRecommendation_forYou · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object aiRecommendation_forYou(String userId)
    {
        return client.request("GET", "/api/v1/recommendations/for-you/{userId}", WmpcClient.of("userId", userId), Map.of(), null);
    }

    /** GET /api/v1/recommendations/frequently-bought/{productId} · operationId: aiRecommendation_frequentlyBought · public endpoint (no bearer token required) */
    public Object aiRecommendation_frequentlyBought(String productId)
    {
        return client.request("GET", "/api/v1/recommendations/frequently-bought/{productId}", WmpcClient.of("productId", productId), Map.of(), null);
    }

    /** GET /api/v1/recommendations/similar/{productId} · operationId: aiRecommendation_similar · public endpoint (no bearer token required) */
    public Object aiRecommendation_similar(String productId)
    {
        return client.request("GET", "/api/v1/recommendations/similar/{productId}", WmpcClient.of("productId", productId), Map.of(), null);
    }

    /** GET /api/v1/refunds · operationId: refund_listRefunds · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object refund_listRefunds()
    {
        return client.request("GET", "/api/v1/refunds", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/refunds · operationId: refund_requestRefund · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object refund_requestRefund(String body)
    {
        return client.request("POST", "/api/v1/refunds", Map.of(), Map.of(), body);
    }

    /** PUT /api/v1/refunds/{id}/approve · operationId: refund_approveRefund · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object refund_approveRefund(String id, String body)
    {
        return client.request("PUT", "/api/v1/refunds/{id}/approve", WmpcClient.of("id", id), Map.of(), body);
    }

    /** PUT /api/v1/refunds/{id}/reject · operationId: refund_rejectRefund · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object refund_rejectRefund(String id, String body)
    {
        return client.request("PUT", "/api/v1/refunds/{id}/reject", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/reliability/error-budgets · operationId: reliabilityPlatform_listBudgets · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object reliabilityPlatform_listBudgets()
    {
        return client.request("GET", "/api/v1/reliability/error-budgets", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/reliability/error-budgets · operationId: reliabilityPlatform_upsertBudget · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object reliabilityPlatform_upsertBudget(String body)
    {
        return client.request("POST", "/api/v1/reliability/error-budgets", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/reliability/rcas · operationId: reliabilityPlatform_listRcas · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object reliabilityPlatform_listRcas()
    {
        return client.request("GET", "/api/v1/reliability/rcas", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/reliability/rcas · operationId: reliabilityPlatform_createRca · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object reliabilityPlatform_createRca(String body)
    {
        return client.request("POST", "/api/v1/reliability/rcas", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/reserved-standards · operationId: futureReadyStandards_listStandards · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object futureReadyStandards_listStandards()
    {
        return client.request("GET", "/api/v1/reserved-standards", Map.of(), Map.of(), null);
    }

    /** PATCH /api/v1/reserved-standards/{id}/notes · operationId: futureReadyStandards_updateNotes · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object futureReadyStandards_updateNotes(String id, String body)
    {
        return client.request("PATCH", "/api/v1/reserved-standards/{id}/notes", WmpcClient.of("id", id), Map.of(), body);
    }

    /** PATCH /api/v1/reserved-standards/{id}/status · operationId: futureReadyStandards_updateStatus · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object futureReadyStandards_updateStatus(String id, String body)
    {
        return client.request("PATCH", "/api/v1/reserved-standards/{id}/status", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/reserved-standards/seed · operationId: futureReadyStandards_seedStandards · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object futureReadyStandards_seedStandards(String body)
    {
        return client.request("POST", "/api/v1/reserved-standards/seed", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/retail/branches · operationId: retail_listBranches · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object retail_listBranches()
    {
        return client.request("GET", "/api/v1/retail/branches", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/retail/branches · operationId: retail_createBranch · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object retail_createBranch(String body)
    {
        return client.request("POST", "/api/v1/retail/branches", Map.of(), Map.of(), body);
    }

    /** PUT /api/v1/retail/branches/{id} · operationId: retail_updateBranch · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object retail_updateBranch(String id, String body)
    {
        return client.request("PUT", "/api/v1/retail/branches/{id}", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/retail/cashiers · operationId: retail_listCashiers · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object retail_listCashiers()
    {
        return client.request("GET", "/api/v1/retail/cashiers", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/retail/cashiers · operationId: retail_createCashier · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object retail_createCashier(String body)
    {
        return client.request("POST", "/api/v1/retail/cashiers", Map.of(), Map.of(), body);
    }

    /** PATCH /api/v1/retail/cashiers/{id}/status · operationId: retail_setCashierStatus · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object retail_setCashierStatus(String id, String body)
    {
        return client.request("PATCH", "/api/v1/retail/cashiers/{id}/status", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/retail/demo/seed · operationId: retail_seedDemo · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object retail_seedDemo(String body)
    {
        return client.request("POST", "/api/v1/retail/demo/seed", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/retail/goods-receipts · operationId: retail_listReceipts · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object retail_listReceipts()
    {
        return client.request("GET", "/api/v1/retail/goods-receipts", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/retail/inventory · operationId: retail_listInventory · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object retail_listInventory()
    {
        return client.request("GET", "/api/v1/retail/inventory", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/retail/inventory/availability · operationId: retail_availability · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object retail_availability()
    {
        return client.request("GET", "/api/v1/retail/inventory/availability", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/retail/inventory/movements · operationId: retail_listMovements · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object retail_listMovements()
    {
        return client.request("GET", "/api/v1/retail/inventory/movements", Map.of(), Map.of(), null);
    }

    /** PUT /api/v1/retail/inventory/stock · operationId: retail_setStock · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object retail_setStock(String body)
    {
        return client.request("PUT", "/api/v1/retail/inventory/stock", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/retail/pos-session · operationId: retail_myCashier · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object retail_myCashier()
    {
        return client.request("GET", "/api/v1/retail/pos-session", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/retail/purchase-orders · operationId: retail_listPos · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object retail_listPos()
    {
        return client.request("GET", "/api/v1/retail/purchase-orders", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/retail/purchase-orders · operationId: retail_createPo · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object retail_createPo(String body)
    {
        return client.request("POST", "/api/v1/retail/purchase-orders", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/retail/purchase-orders/{id}/advance · operationId: retail_advancePo · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object retail_advancePo(String id, String body)
    {
        return client.request("POST", "/api/v1/retail/purchase-orders/{id}/advance", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/retail/purchase-orders/{id}/receive · operationId: retail_receivePo · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object retail_receivePo(String id, String body)
    {
        return client.request("POST", "/api/v1/retail/purchase-orders/{id}/receive", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/retail/reports/discrepancies · operationId: retail_discrepancies · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object retail_discrepancies()
    {
        return client.request("GET", "/api/v1/retail/reports/discrepancies", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/retail/reports/products · operationId: retail_productPerformance · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object retail_productPerformance()
    {
        return client.request("GET", "/api/v1/retail/reports/products", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/retail/reports/sales · operationId: retail_salesOverview · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object retail_salesOverview()
    {
        return client.request("GET", "/api/v1/retail/reports/sales", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/retail/reports/valuation · operationId: retail_inventoryValuation · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object retail_inventoryValuation()
    {
        return client.request("GET", "/api/v1/retail/reports/valuation", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/retail/returns · operationId: retail_listReturns · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object retail_listReturns()
    {
        return client.request("GET", "/api/v1/retail/returns", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/retail/shifts · operationId: retail_get_shifts · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object retail_get_shifts()
    {
        return client.request("GET", "/api/v1/retail/shifts", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/retail/stores · operationId: retail_listStores · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object retail_listStores()
    {
        return client.request("GET", "/api/v1/retail/stores", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/retail/stores · operationId: retail_createStore · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object retail_createStore(String body)
    {
        return client.request("POST", "/api/v1/retail/stores", Map.of(), Map.of(), body);
    }

    /** PUT /api/v1/retail/stores/{id} · operationId: retail_updateStore · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object retail_updateStore(String id, String body)
    {
        return client.request("PUT", "/api/v1/retail/stores/{id}", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/retail/supplier-returns · operationId: retail_supplierReturn · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object retail_supplierReturn(String body)
    {
        return client.request("POST", "/api/v1/retail/supplier-returns", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/retail/suppliers · operationId: retail_listSuppliers · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object retail_listSuppliers()
    {
        return client.request("GET", "/api/v1/retail/suppliers", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/retail/suppliers · operationId: retail_createSupplier · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object retail_createSupplier(String body)
    {
        return client.request("POST", "/api/v1/retail/suppliers", Map.of(), Map.of(), body);
    }

    /** PUT /api/v1/retail/suppliers/{id} · operationId: retail_updateSupplier · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object retail_updateSupplier(String id, String body)
    {
        return client.request("PUT", "/api/v1/retail/suppliers/{id}", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/retail/terminals · operationId: retail_listTerminals · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object retail_listTerminals()
    {
        return client.request("GET", "/api/v1/retail/terminals", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/retail/terminals · operationId: retail_registerTerminal · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object retail_registerTerminal(String body)
    {
        return client.request("POST", "/api/v1/retail/terminals", Map.of(), Map.of(), body);
    }

    /** PATCH /api/v1/retail/terminals/{id}/status · operationId: retail_setTerminalStatus · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object retail_setTerminalStatus(String id, String body)
    {
        return client.request("PATCH", "/api/v1/retail/terminals/{id}/status", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/retail/transactions · operationId: retail_listTransactions · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object retail_listTransactions()
    {
        return client.request("GET", "/api/v1/retail/transactions", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/retail/transfers · operationId: retail_listTransfers · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object retail_listTransfers()
    {
        return client.request("GET", "/api/v1/retail/transfers", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/retail/transfers · operationId: retail_createTransfer · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object retail_createTransfer(String body)
    {
        return client.request("POST", "/api/v1/retail/transfers", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/retail/transfers/{id}/advance · operationId: retail_advanceTransfer · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object retail_advanceTransfer(String id, String body)
    {
        return client.request("POST", "/api/v1/retail/transfers/{id}/advance", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/returns · operationId: returnRequest_listReturns · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object returnRequest_listReturns()
    {
        return client.request("GET", "/api/v1/returns", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/returns · operationId: returnRequest_createReturn · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object returnRequest_createReturn(String body)
    {
        return client.request("POST", "/api/v1/returns", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/returns/{id}/inspect · operationId: returnRequest_inspect · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object returnRequest_inspect(String id, String body)
    {
        return client.request("POST", "/api/v1/returns/{id}/inspect", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/returns/{id}/label · operationId: returnRequest_label · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object returnRequest_label(String id, String body)
    {
        return client.request("POST", "/api/v1/returns/{id}/label", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/returns/{id}/transition · operationId: returnRequest_transition · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object returnRequest_transition(String id, String body)
    {
        return client.request("POST", "/api/v1/returns/{id}/transition", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/revenue-guardian/activities · operationId: revenueGuardian_listActivities · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object revenueGuardian_listActivities()
    {
        return client.request("GET", "/api/v1/revenue-guardian/activities", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/revenue-guardian/activities · operationId: revenueGuardian_recordActivity · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object revenueGuardian_recordActivity(String body)
    {
        return client.request("POST", "/api/v1/revenue-guardian/activities", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/revenue-guardian/aging · operationId: revenueGuardian_listAging · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object revenueGuardian_listAging()
    {
        return client.request("GET", "/api/v1/revenue-guardian/aging", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/revenue-guardian/aging · operationId: revenueGuardian_recordAging · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object revenueGuardian_recordAging(String body)
    {
        return client.request("POST", "/api/v1/revenue-guardian/aging", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/revenue-guardian/cases · operationId: revenueGuardian_listCases · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object revenueGuardian_listCases()
    {
        return client.request("GET", "/api/v1/revenue-guardian/cases", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/revenue-guardian/cases · operationId: revenueGuardian_createCase · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object revenueGuardian_createCase(String body)
    {
        return client.request("POST", "/api/v1/revenue-guardian/cases", Map.of(), Map.of(), body);
    }

    /** PATCH /api/v1/revenue-guardian/cases/{id} · operationId: revenueGuardian_updateCase · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object revenueGuardian_updateCase(String id, String body)
    {
        return client.request("PATCH", "/api/v1/revenue-guardian/cases/{id}", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/revenue-guardian/config · operationId: revenueGuardian_getConfig · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object revenueGuardian_getConfig()
    {
        return client.request("GET", "/api/v1/revenue-guardian/config", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/revenue-guardian/config · operationId: revenueGuardian_upsertConfig · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object revenueGuardian_upsertConfig(String body)
    {
        return client.request("POST", "/api/v1/revenue-guardian/config", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/revenue-guardian/dashboard · operationId: revenueGuardian_dashboard · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object revenueGuardian_dashboard()
    {
        return client.request("GET", "/api/v1/revenue-guardian/dashboard", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/revenue-guardian/executive-summaries · operationId: revenueGuardian_listSummaries · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object revenueGuardian_listSummaries()
    {
        return client.request("GET", "/api/v1/revenue-guardian/executive-summaries", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/revenue-guardian/executive-summaries · operationId: revenueGuardian_createSummary · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object revenueGuardian_createSummary(String body)
    {
        return client.request("POST", "/api/v1/revenue-guardian/executive-summaries", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/revenue-guardian/forecasts · operationId: revenueGuardian_listForecasts · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object revenueGuardian_listForecasts()
    {
        return client.request("GET", "/api/v1/revenue-guardian/forecasts", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/revenue-guardian/forecasts · operationId: revenueGuardian_upsertForecast · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object revenueGuardian_upsertForecast(String body)
    {
        return client.request("POST", "/api/v1/revenue-guardian/forecasts", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/revenue-guardian/leakage · operationId: revenueGuardian_listLeakage · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object revenueGuardian_listLeakage()
    {
        return client.request("GET", "/api/v1/revenue-guardian/leakage", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/revenue-guardian/leakage · operationId: revenueGuardian_createLeakage · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object revenueGuardian_createLeakage(String body)
    {
        return client.request("POST", "/api/v1/revenue-guardian/leakage", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/revenue-guardian/leakage/{id}/resolve · operationId: revenueGuardian_resolveLeakage · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object revenueGuardian_resolveLeakage(String id, String body)
    {
        return client.request("POST", "/api/v1/revenue-guardian/leakage/{id}/resolve", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/revenue-guardian/profiles · operationId: revenueGuardian_listProfiles · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object revenueGuardian_listProfiles()
    {
        return client.request("GET", "/api/v1/revenue-guardian/profiles", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/revenue-guardian/profiles · operationId: revenueGuardian_upsertProfile · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object revenueGuardian_upsertProfile(String body)
    {
        return client.request("POST", "/api/v1/revenue-guardian/profiles", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/revenue-guardian/profiles/{customerId}/risk · operationId: revenueGuardian_updateRisk · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object revenueGuardian_updateRisk(String customerId, String body)
    {
        return client.request("POST", "/api/v1/revenue-guardian/profiles/{customerId}/risk", WmpcClient.of("customerId", customerId), Map.of(), body);
    }

    /** GET /api/v1/revenue-guardian/promises · operationId: revenueGuardian_listPromises · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object revenueGuardian_listPromises()
    {
        return client.request("GET", "/api/v1/revenue-guardian/promises", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/revenue-guardian/promises · operationId: revenueGuardian_createPromise · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object revenueGuardian_createPromise(String body)
    {
        return client.request("POST", "/api/v1/revenue-guardian/promises", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/revenue-guardian/promises/monitor · operationId: revenueGuardian_monitorPromises · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object revenueGuardian_monitorPromises(String body)
    {
        return client.request("POST", "/api/v1/revenue-guardian/promises/monitor", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/revenue-guardian/recommendations · operationId: revenueGuardian_listRecommendations · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object revenueGuardian_listRecommendations()
    {
        return client.request("GET", "/api/v1/revenue-guardian/recommendations", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/revenue-guardian/recommendations · operationId: revenueGuardian_createRecommendation · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object revenueGuardian_createRecommendation(String body)
    {
        return client.request("POST", "/api/v1/revenue-guardian/recommendations", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/revenue-guardian/workforce · operationId: revenueGuardian_listWorkforce · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object revenueGuardian_listWorkforce()
    {
        return client.request("GET", "/api/v1/revenue-guardian/workforce", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/revenue-guardian/workforce · operationId: revenueGuardian_registerWorkforce · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object revenueGuardian_registerWorkforce(String body)
    {
        return client.request("POST", "/api/v1/revenue-guardian/workforce", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/reviews · operationId: review_createReview · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object review_createReview(String body)
    {
        return client.request("POST", "/api/v1/reviews", Map.of(), Map.of(), body);
    }

    /** PUT /api/v1/reviews/{id} · operationId: review_updateReview · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object review_updateReview(String id, String body)
    {
        return client.request("PUT", "/api/v1/reviews/{id}", WmpcClient.of("id", id), Map.of(), body);
    }

    /** DELETE /api/v1/reviews/{id} · operationId: review_deleteReview · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object review_deleteReview(String id)
    {
        return client.request("DELETE", "/api/v1/reviews/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** POST /api/v1/reviews/{id}/helpful · operationId: review_toggleHelpful · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object review_toggleHelpful(String id, String body)
    {
        return client.request("POST", "/api/v1/reviews/{id}/helpful", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/reviews/{id}/reply · operationId: review_replyToReview · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object review_replyToReview(String id, String body)
    {
        return client.request("POST", "/api/v1/reviews/{id}/reply", WmpcClient.of("id", id), Map.of(), body);
    }

    /** PUT /api/v1/reviews/admin/{id}/status · operationId: review_adminSetReviewStatus · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object review_adminSetReviewStatus(String id, String body)
    {
        return client.request("PUT", "/api/v1/reviews/admin/{id}/status", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/reviews/admin/all · operationId: review_adminListReviews · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object review_adminListReviews()
    {
        return client.request("GET", "/api/v1/reviews/admin/all", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/reviews/me · operationId: review_listMyReviews · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object review_listMyReviews()
    {
        return client.request("GET", "/api/v1/reviews/me", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/reviews/product/{productId} · operationId: review_listProductReviews · public endpoint (no bearer token required) */
    public Object review_listProductReviews(String productId)
    {
        return client.request("GET", "/api/v1/reviews/product/{productId}", WmpcClient.of("productId", productId), Map.of(), null);
    }

    /** POST /api/v1/reviews/upload-photo · operationId: review_uploadReviewPhoto · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object review_uploadReviewPhoto(String body)
    {
        return client.request("POST", "/api/v1/reviews/upload-photo", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/search · operationId: search_search · public endpoint (no bearer token required) */
    public Object search_search()
    {
        return client.request("GET", "/api/v1/search", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/search-intelligence/analytics · operationId: searchIntelligence_recordAnalytics · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object searchIntelligence_recordAnalytics(String body)
    {
        return client.request("POST", "/api/v1/search-intelligence/analytics", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/search-intelligence/index · operationId: searchIntelligence_listIndexes · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object searchIntelligence_listIndexes()
    {
        return client.request("GET", "/api/v1/search-intelligence/index", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/search-intelligence/index · operationId: searchIntelligence_createIndex · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object searchIntelligence_createIndex(String body)
    {
        return client.request("POST", "/api/v1/search-intelligence/index", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/search-intelligence/saved · operationId: searchIntelligence_saveSearch · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object searchIntelligence_saveSearch(String body)
    {
        return client.request("POST", "/api/v1/search-intelligence/saved", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/search-intelligence/suggestions · operationId: searchIntelligence_createSuggestion · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object searchIntelligence_createSuggestion(String body)
    {
        return client.request("POST", "/api/v1/search-intelligence/suggestions", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/search-intelligence/synonyms · operationId: searchIntelligence_createSynonym · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object searchIntelligence_createSynonym(String body)
    {
        return client.request("POST", "/api/v1/search-intelligence/synonyms", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/search/autocomplete · operationId: search_autocomplete · public endpoint (no bearer token required) */
    public Object search_autocomplete()
    {
        return client.request("GET", "/api/v1/search/autocomplete", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/search/barcode · operationId: search_barcodeSearch · public endpoint (no bearer token required) */
    public Object search_barcodeSearch(String body)
    {
        return client.request("POST", "/api/v1/search/barcode", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/search/barcode/decode · operationId: search_barcodeDecode · public endpoint (no bearer token required) */
    public Object search_barcodeDecode(String body)
    {
        return client.request("POST", "/api/v1/search/barcode/decode", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/search/barcode/validate · operationId: search_barcodeValidate · public endpoint (no bearer token required) */
    public Object search_barcodeValidate()
    {
        return client.request("GET", "/api/v1/search/barcode/validate", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/search/barcodes · operationId: search_listProductBarcodes · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object search_listProductBarcodes()
    {
        return client.request("GET", "/api/v1/search/barcodes", Map.of(), Map.of(), null);
    }

    /** PUT /api/v1/search/barcodes · operationId: search_setProductBarcodes · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object search_setProductBarcodes(String body)
    {
        return client.request("PUT", "/api/v1/search/barcodes", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/search/barcodes/availability · operationId: search_checkBarcodeAvailability · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object search_checkBarcodeAvailability()
    {
        return client.request("GET", "/api/v1/search/barcodes/availability", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/search/capabilities · operationId: search_capabilities · public endpoint (no bearer token required) */
    public Object search_capabilities()
    {
        return client.request("GET", "/api/v1/search/capabilities", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/search/click · operationId: search_recordClick · public endpoint (no bearer token required) */
    public Object search_recordClick(String body)
    {
        return client.request("POST", "/api/v1/search/click", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/search/history · operationId: search_recentSearches · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object search_recentSearches()
    {
        return client.request("GET", "/api/v1/search/history", Map.of(), Map.of(), null);
    }

    /** DELETE /api/v1/search/history · operationId: search_clearSearchHistory · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object search_clearSearchHistory()
    {
        return client.request("DELETE", "/api/v1/search/history", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/search/image · operationId: search_imageSearch · public endpoint (no bearer token required) */
    public Object search_imageSearch(String body)
    {
        return client.request("POST", "/api/v1/search/image", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/search/image/index · operationId: search_indexProductImage · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object search_indexProductImage(String body)
    {
        return client.request("POST", "/api/v1/search/image/index", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/search/image/reindex · operationId: search_reindexAllImages · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object search_reindexAllImages(String body)
    {
        return client.request("POST", "/api/v1/search/image/reindex", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/search/measurement · operationId: search_measurementSummary · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object search_measurementSummary()
    {
        return client.request("GET", "/api/v1/search/measurement", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/search/trending · operationId: search_trending · public endpoint (no bearer token required) */
    public Object search_trending()
    {
        return client.request("GET", "/api/v1/search/trending", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/search/unified · operationId: search_unifiedSearch · public endpoint (no bearer token required) */
    public Object search_unifiedSearch()
    {
        return client.request("GET", "/api/v1/search/unified", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/search/voice · operationId: search_voiceSearch · public endpoint (no bearer token required) */
    public Object search_voiceSearch(String body)
    {
        return client.request("POST", "/api/v1/search/voice", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/secrets/certificates · operationId: secretsKeyManagement_listCertificates · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object secretsKeyManagement_listCertificates()
    {
        return client.request("GET", "/api/v1/secrets/certificates", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/secrets/certificates · operationId: secretsKeyManagement_createCertificate · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object secretsKeyManagement_createCertificate(String body)
    {
        return client.request("POST", "/api/v1/secrets/certificates", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/secrets/keys · operationId: secretsKeyManagement_listKeys · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object secretsKeyManagement_listKeys()
    {
        return client.request("GET", "/api/v1/secrets/keys", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/secrets/keys · operationId: secretsKeyManagement_createKey · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object secretsKeyManagement_createKey(String body)
    {
        return client.request("POST", "/api/v1/secrets/keys", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/secrets/rotation-policies · operationId: secretsKeyManagement_listRotationPolicies · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object secretsKeyManagement_listRotationPolicies()
    {
        return client.request("GET", "/api/v1/secrets/rotation-policies", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/secrets/rotation-policies · operationId: secretsKeyManagement_createRotationPolicy · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object secretsKeyManagement_createRotationPolicy(String body)
    {
        return client.request("POST", "/api/v1/secrets/rotation-policies", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/secrets/secrets · operationId: secretsKeyManagement_listSecrets · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object secretsKeyManagement_listSecrets()
    {
        return client.request("GET", "/api/v1/secrets/secrets", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/secrets/secrets · operationId: secretsKeyManagement_storeSecret · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object secretsKeyManagement_storeSecret(String body)
    {
        return client.request("POST", "/api/v1/secrets/secrets", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/security-comm/actions · operationId: securityComm_moderatorAction · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object securityComm_moderatorAction(String body)
    {
        return client.request("POST", "/api/v1/security-comm/actions", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/security-comm/attachments · operationId: securityComm_addAttachment · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object securityComm_addAttachment(String body)
    {
        return client.request("POST", "/api/v1/security-comm/attachments", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/security-comm/calls/{id}/recordings · operationId: securityComm_addRecording · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object securityComm_addRecording(String id, String body)
    {
        return client.request("POST", "/api/v1/security-comm/calls/{id}/recordings", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/security-comm/calls/video · operationId: securityComm_startVideo · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object securityComm_startVideo(String body)
    {
        return client.request("POST", "/api/v1/security-comm/calls/video", Map.of(), Map.of(), body);
    }

    /** PUT /api/v1/security-comm/calls/video/{id}/end · operationId: securityComm_endVideo · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object securityComm_endVideo(String id, String body)
    {
        return client.request("PUT", "/api/v1/security-comm/calls/video/{id}/end", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/security-comm/calls/voice · operationId: securityComm_startVoice · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object securityComm_startVoice(String body)
    {
        return client.request("POST", "/api/v1/security-comm/calls/voice", Map.of(), Map.of(), body);
    }

    /** PUT /api/v1/security-comm/calls/voice/{id}/end · operationId: securityComm_endVoice · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object securityComm_endVoice(String id, String body)
    {
        return client.request("PUT", "/api/v1/security-comm/calls/voice/{id}/end", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/security-comm/investigations · operationId: securityComm_createInvestigation · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object securityComm_createInvestigation(String body)
    {
        return client.request("POST", "/api/v1/security-comm/investigations", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/security-comm/reports · operationId: securityComm_listReports · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object securityComm_listReports()
    {
        return client.request("GET", "/api/v1/security-comm/reports", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/security-comm/reports · operationId: securityComm_report · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object securityComm_report(String body)
    {
        return client.request("POST", "/api/v1/security-comm/reports", Map.of(), Map.of(), body);
    }

    /** PUT /api/v1/security-comm/reports/{id}/resolve · operationId: securityComm_resolveReport · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object securityComm_resolveReport(String id, String body)
    {
        return client.request("PUT", "/api/v1/security-comm/reports/{id}/resolve", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/security-comm/scan · operationId: securityComm_scanContent · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object securityComm_scanContent(String body)
    {
        return client.request("POST", "/api/v1/security-comm/scan", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/security-review · operationId: securityReview_getReviewCenter · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object securityReview_getReviewCenter()
    {
        return client.request("GET", "/api/v1/security-review", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/security-review/audit · operationId: securityReview_listAuditTrail · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object securityReview_listAuditTrail()
    {
        return client.request("GET", "/api/v1/security-review/audit", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/security-review/audit/verify · operationId: securityReview_verifyAuditTrail · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object securityReview_verifyAuditTrail(String body)
    {
        return client.request("POST", "/api/v1/security-review/audit/verify", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/security-review/destinations/{changeUid}/decision · operationId: securityReview_decideDestination · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object securityReview_decideDestination(String changeUid, String body)
    {
        return client.request("POST", "/api/v1/security-review/destinations/{changeUid}/decision", WmpcClient.of("changeUid", changeUid), Map.of(), body);
    }

    /** GET /api/v1/security-review/holds · operationId: securityReview_listPaymentHolds · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object securityReview_listPaymentHolds()
    {
        return client.request("GET", "/api/v1/security-review/holds", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/security-review/holds/{holdUid}/decision · operationId: securityReview_decideHold · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object securityReview_decideHold(String holdUid, String body)
    {
        return client.request("POST", "/api/v1/security-review/holds/{holdUid}/decision", WmpcClient.of("holdUid", holdUid), Map.of(), body);
    }

    /** POST /api/v1/security-review/pin/challenge · operationId: securityReview_createPinChallenge · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object securityReview_createPinChallenge(String body)
    {
        return client.request("POST", "/api/v1/security-review/pin/challenge", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/security-review/pin/challenge/{challengeUid}/verify · operationId: securityReview_verifyPinChallenge · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object securityReview_verifyPinChallenge(String challengeUid, String body)
    {
        return client.request("POST", "/api/v1/security-review/pin/challenge/{challengeUid}/verify", WmpcClient.of("challengeUid", challengeUid), Map.of(), body);
    }

    /** POST /api/v1/security-review/pin/status · operationId: securityReview_getPinStatus · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object securityReview_getPinStatus(String body)
    {
        return client.request("POST", "/api/v1/security-review/pin/status", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/security-review/pin/verify · operationId: securityReview_verifyPin · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object securityReview_verifyPin(String body)
    {
        return client.request("POST", "/api/v1/security-review/pin/verify", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/security-review/protection/trigger · operationId: securityReview_triggerProtection · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object securityReview_triggerProtection(String body)
    {
        return client.request("POST", "/api/v1/security-review/protection/trigger", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/security-review/staff/role · operationId: securityReview_assignStaffRole · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object securityReview_assignStaffRole(String body)
    {
        return client.request("POST", "/api/v1/security-review/staff/role", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/security-review/support/challenges · operationId: securityReview_createChallenge · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object securityReview_createChallenge(String body)
    {
        return client.request("POST", "/api/v1/security-review/support/challenges", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/security-review/support/challenges/{challengeUid}/verify · operationId: securityReview_submitChallenge · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object securityReview_submitChallenge(String challengeUid, String body)
    {
        return client.request("POST", "/api/v1/security-review/support/challenges/{challengeUid}/verify", WmpcClient.of("challengeUid", challengeUid), Map.of(), body);
    }

    /** POST /api/v1/security-review/support/locate · operationId: securityReview_locateForSupport · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object securityReview_locateForSupport(String body)
    {
        return client.request("POST", "/api/v1/security-review/support/locate", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/security-review/support/sessions · operationId: securityReview_listSessions · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object securityReview_listSessions()
    {
        return client.request("GET", "/api/v1/security-review/support/sessions", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/security-review/support/sessions · operationId: securityReview_post_support_sessions · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object securityReview_post_support_sessions(String body)
    {
        return client.request("POST", "/api/v1/security-review/support/sessions", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/security-review/support/sessions/{sessionUid}/end · operationId: securityReview_endSession · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object securityReview_endSession(String sessionUid, String body)
    {
        return client.request("POST", "/api/v1/security-review/support/sessions/{sessionUid}/end", WmpcClient.of("sessionUid", sessionUid), Map.of(), body);
    }

    /** GET /api/v1/security-review/support/sessions/account/{area} · operationId: securityReview_get_support_sessions_account_area · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object securityReview_get_support_sessions_account_area(String area)
    {
        return client.request("GET", "/api/v1/security-review/support/sessions/account/{area}", WmpcClient.of("area", area), Map.of(), null);
    }

    /** POST /api/v1/security/2fa/confirm · operationId: security_confirmTwoFactorSetup · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object security_confirmTwoFactorSetup(String body)
    {
        return client.request("POST", "/api/v1/security/2fa/confirm", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/security/2fa/disable · operationId: security_disableTwoFactor · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object security_disableTwoFactor(String body)
    {
        return client.request("POST", "/api/v1/security/2fa/disable", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/security/2fa/setup · operationId: security_startTwoFactorSetup · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object security_startTwoFactorSetup(String body)
    {
        return client.request("POST", "/api/v1/security/2fa/setup", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/security/2fa/status · operationId: security_getTwoFactorStatus · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object security_getTwoFactorStatus()
    {
        return client.request("GET", "/api/v1/security/2fa/status", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/security/admin/ip-overview · operationId: security_adminIpOverview · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object security_adminIpOverview()
    {
        return client.request("GET", "/api/v1/security/admin/ip-overview", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/security/devices · operationId: security_getDevices · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object security_getDevices()
    {
        return client.request("GET", "/api/v1/security/devices", Map.of(), Map.of(), null);
    }

    /** DELETE /api/v1/security/devices/{id} · operationId: security_revokeDevice · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object security_revokeDevice(String id)
    {
        return client.request("DELETE", "/api/v1/security/devices/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** GET /api/v1/security/login-activity · operationId: security_getLoginActivity · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object security_getLoginActivity()
    {
        return client.request("GET", "/api/v1/security/login-activity", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/seo-intelligence/audit · operationId: seoIntelligence_audit · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object seoIntelligence_audit()
    {
        return client.request("GET", "/api/v1/seo-intelligence/audit", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/seo-intelligence/products/{productId} · operationId: seoIntelligence_getProductSeo · public endpoint (no bearer token required) */
    public Object seoIntelligence_getProductSeo(String productId)
    {
        return client.request("GET", "/api/v1/seo-intelligence/products/{productId}", WmpcClient.of("productId", productId), Map.of(), null);
    }

    /** GET /api/v1/seo-intelligence/security-config · operationId: seoIntelligence_getSecurityConfig · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object seoIntelligence_getSecurityConfig()
    {
        return client.request("GET", "/api/v1/seo-intelligence/security-config", Map.of(), Map.of(), null);
    }

    /** PUT /api/v1/seo-intelligence/security-config · operationId: seoIntelligence_updateSecurityConfig · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object seoIntelligence_updateSecurityConfig(String body)
    {
        return client.request("PUT", "/api/v1/seo-intelligence/security-config", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/seo-intelligence/settings · operationId: seoIntelligence_getSeoSettings · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object seoIntelligence_getSeoSettings()
    {
        return client.request("GET", "/api/v1/seo-intelligence/settings", Map.of(), Map.of(), null);
    }

    /** PUT /api/v1/seo-intelligence/settings · operationId: seoIntelligence_updateSeoSetting · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object seoIntelligence_updateSeoSetting(String body)
    {
        return client.request("PUT", "/api/v1/seo-intelligence/settings", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/seo-intelligence/sitemap · operationId: seoIntelligence_sitemap · public endpoint (no bearer token required) */
    public Object seoIntelligence_sitemap()
    {
        return client.request("GET", "/api/v1/seo-intelligence/sitemap", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/shipments · operationId: shipment_createShipment · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object shipment_createShipment(String body)
    {
        return client.request("POST", "/api/v1/shipments", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/shipments/{id} · operationId: shipment_getShipment · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object shipment_getShipment(String id)
    {
        return client.request("GET", "/api/v1/shipments/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** POST /api/v1/shipments/{id}/assign · operationId: shipment_assignDriver · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object shipment_assignDriver(String id, String body)
    {
        return client.request("POST", "/api/v1/shipments/{id}/assign", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/shipments/{id}/proof · operationId: shipment_uploadProof · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object shipment_uploadProof(String id, String body)
    {
        return client.request("POST", "/api/v1/shipments/{id}/proof", WmpcClient.of("id", id), Map.of(), body);
    }

    /** PUT /api/v1/shipments/{id}/status · operationId: shipment_updateStatus · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object shipment_updateStatus(String id, String body)
    {
        return client.request("PUT", "/api/v1/shipments/{id}/status", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/shipments/driver/jobs · operationId: shipment_deliveryJobs · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object shipment_deliveryJobs()
    {
        return client.request("GET", "/api/v1/shipments/driver/jobs", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/shipments/order/{orderId} · operationId: shipment_getByOrder · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object shipment_getByOrder(String orderId)
    {
        return client.request("GET", "/api/v1/shipments/order/{orderId}", WmpcClient.of("orderId", orderId), Map.of(), null);
    }

    /** GET /api/v1/shipments/track/{trackingNumber} · operationId: shipment_track · public endpoint (no bearer token required) */
    public Object shipment_track(String trackingNumber)
    {
        return client.request("GET", "/api/v1/shipments/track/{trackingNumber}", WmpcClient.of("trackingNumber", trackingNumber), Map.of(), null);
    }

    /** GET /api/v1/shipments/vendor/all · operationId: shipment_vendorShipments · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object shipment_vendorShipments()
    {
        return client.request("GET", "/api/v1/shipments/vendor/all", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/show-love/gift · operationId: showLove_sendLove · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object showLove_sendLove(String body)
    {
        return client.request("POST", "/api/v1/show-love/gift", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/show-love/products/{productId}/like · operationId: showLove_likeProduct · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object showLove_likeProduct(String productId, String body)
    {
        return client.request("POST", "/api/v1/show-love/products/{productId}/like", WmpcClient.of("productId", productId), Map.of(), body);
    }

    /** DELETE /api/v1/show-love/products/{productId}/like · operationId: showLove_unlikeProduct · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object showLove_unlikeProduct(String productId)
    {
        return client.request("DELETE", "/api/v1/show-love/products/{productId}/like", WmpcClient.of("productId", productId), Map.of(), null);
    }

    /** GET /api/v1/show-love/received · operationId: showLove_loveReceived · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object showLove_loveReceived()
    {
        return client.request("GET", "/api/v1/show-love/received", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/show-love/vendors/{vendorId}/follow · operationId: showLove_followVendor · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object showLove_followVendor(String vendorId, String body)
    {
        return client.request("POST", "/api/v1/show-love/vendors/{vendorId}/follow", WmpcClient.of("vendorId", vendorId), Map.of(), body);
    }

    /** DELETE /api/v1/show-love/vendors/{vendorId}/follow · operationId: showLove_unfollowVendor · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object showLove_unfollowVendor(String vendorId)
    {
        return client.request("DELETE", "/api/v1/show-love/vendors/{vendorId}/follow", WmpcClient.of("vendorId", vendorId), Map.of(), null);
    }

    /** POST /api/v1/simulation/runs · operationId: businessSimulation_runScenario · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object businessSimulation_runScenario(String body)
    {
        return client.request("POST", "/api/v1/simulation/runs", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/simulation/scenarios · operationId: businessSimulation_listScenarios · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object businessSimulation_listScenarios()
    {
        return client.request("GET", "/api/v1/simulation/scenarios", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/simulation/scenarios · operationId: businessSimulation_createScenario · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object businessSimulation_createScenario(String body)
    {
        return client.request("POST", "/api/v1/simulation/scenarios", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/simulation/scenarios/{scenarioId}/runs · operationId: businessSimulation_listRuns · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object businessSimulation_listRuns(String scenarioId)
    {
        return client.request("GET", "/api/v1/simulation/scenarios/{scenarioId}/runs", WmpcClient.of("scenarioId", scenarioId), Map.of(), null);
    }

    /** GET /api/v1/smm/admin/orders · operationId: smmPanel_adminListOrders · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object smmPanel_adminListOrders()
    {
        return client.request("GET", "/api/v1/smm/admin/orders", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/smm/admin/providers · operationId: smmPanel_adminListProviders · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object smmPanel_adminListProviders()
    {
        return client.request("GET", "/api/v1/smm/admin/providers", Map.of(), Map.of(), null);
    }

    /** PUT /api/v1/smm/admin/providers · operationId: smmPanel_adminUpsertProvider · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object smmPanel_adminUpsertProvider(String body)
    {
        return client.request("PUT", "/api/v1/smm/admin/providers", Map.of(), Map.of(), body);
    }

    /** DELETE /api/v1/smm/admin/providers/{id} · operationId: smmPanel_adminDeleteProvider · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object smmPanel_adminDeleteProvider(String id)
    {
        return client.request("DELETE", "/api/v1/smm/admin/providers/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** GET /api/v1/smm/admin/providers/{id}/impact · operationId: smmPanel_adminProviderDeletionImpact · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object smmPanel_adminProviderDeletionImpact(String id)
    {
        return client.request("GET", "/api/v1/smm/admin/providers/{id}/impact", WmpcClient.of("id", id), Map.of(), null);
    }

    /** POST /api/v1/smm/admin/providers/{id}/sync-balance · operationId: smmPanel_adminSyncProviderBalance · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object smmPanel_adminSyncProviderBalance(String id, String body)
    {
        return client.request("POST", "/api/v1/smm/admin/providers/{id}/sync-balance", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/smm/admin/providers/{id}/sync-services · operationId: smmPanel_adminSyncProviderServices · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object smmPanel_adminSyncProviderServices(String id, String body)
    {
        return client.request("POST", "/api/v1/smm/admin/providers/{id}/sync-services", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/smm/admin/services · operationId: smmPanel_adminListServices · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object smmPanel_adminListServices()
    {
        return client.request("GET", "/api/v1/smm/admin/services", Map.of(), Map.of(), null);
    }

    /** DELETE /api/v1/smm/admin/services · operationId: smmPanel_adminDeleteAllServices · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object smmPanel_adminDeleteAllServices()
    {
        return client.request("DELETE", "/api/v1/smm/admin/services", Map.of(), Map.of(), null);
    }

    /** PATCH /api/v1/smm/admin/services/{id} · operationId: smmPanel_adminUpdateService · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object smmPanel_adminUpdateService(String id, String body)
    {
        return client.request("PATCH", "/api/v1/smm/admin/services/{id}", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/smm/admin/services/impact · operationId: smmPanel_adminCatalogDeletionImpact · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object smmPanel_adminCatalogDeletionImpact()
    {
        return client.request("GET", "/api/v1/smm/admin/services/impact", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/smm/admin/stats · operationId: smmPanel_adminStats · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object smmPanel_adminStats()
    {
        return client.request("GET", "/api/v1/smm/admin/stats", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/smm/admin/sweep · operationId: smmPanel_adminRunSweep · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object smmPanel_adminRunSweep(String body)
    {
        return client.request("POST", "/api/v1/smm/admin/sweep", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/smm/admin/sweep/avg-time · operationId: smmPanel_adminRunAvgTimeSweep · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object smmPanel_adminRunAvgTimeSweep(String body)
    {
        return client.request("POST", "/api/v1/smm/admin/sweep/avg-time", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/smm/admin/sweep/subscriptions · operationId: smmPanel_adminRunSubscriptionSweep · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object smmPanel_adminRunSubscriptionSweep(String body)
    {
        return client.request("POST", "/api/v1/smm/admin/sweep/subscriptions", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/smm/admin/users/{userId}/prices · operationId: smmPanel_adminListUserPrices · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object smmPanel_adminListUserPrices(String userId)
    {
        return client.request("GET", "/api/v1/smm/admin/users/{userId}/prices", WmpcClient.of("userId", userId), Map.of(), null);
    }

    /** PUT /api/v1/smm/admin/users/prices · operationId: smmPanel_adminSetUserPrice · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object smmPanel_adminSetUserPrice(String body)
    {
        return client.request("PUT", "/api/v1/smm/admin/users/prices", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/smm/favorites · operationId: smmPanel_listFavorites · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object smmPanel_listFavorites()
    {
        return client.request("GET", "/api/v1/smm/favorites", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/smm/favorites/{id} · operationId: smmPanel_toggleFavorite · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object smmPanel_toggleFavorite(String id, String body)
    {
        return client.request("POST", "/api/v1/smm/favorites/{id}", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/smm/orders · operationId: smmPanel_listMyOrders · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object smmPanel_listMyOrders()
    {
        return client.request("GET", "/api/v1/smm/orders", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/smm/orders · operationId: smmPanel_placeOrder · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object smmPanel_placeOrder(String body)
    {
        return client.request("POST", "/api/v1/smm/orders", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/smm/orders/{id}/cancel · operationId: smmPanel_cancelOrder · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object smmPanel_cancelOrder(String id, String body)
    {
        return client.request("POST", "/api/v1/smm/orders/{id}/cancel", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/smm/orders/{id}/refill · operationId: smmPanel_refillOrder · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object smmPanel_refillOrder(String id, String body)
    {
        return client.request("POST", "/api/v1/smm/orders/{id}/refill", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/smm/orders/{id}/sync · operationId: smmPanel_syncMyOrder · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object smmPanel_syncMyOrder(String id, String body)
    {
        return client.request("POST", "/api/v1/smm/orders/{id}/sync", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/smm/orders/mass · operationId: smmPanel_massOrder · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object smmPanel_massOrder(String body)
    {
        return client.request("POST", "/api/v1/smm/orders/mass", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/smm/reseller/keys · operationId: smmPanel_issueResellerKey · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object smmPanel_issueResellerKey(String body)
    {
        return client.request("POST", "/api/v1/smm/reseller/keys", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/smm/services · operationId: smmPanel_listServices · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object smmPanel_listServices()
    {
        return client.request("GET", "/api/v1/smm/services", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/smm/services/quote · operationId: smmPanel_quote · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object smmPanel_quote(String body)
    {
        return client.request("POST", "/api/v1/smm/services/quote", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/smm/subscriptions · operationId: smmPanel_listSubscriptions · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object smmPanel_listSubscriptions()
    {
        return client.request("GET", "/api/v1/smm/subscriptions", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/smm/subscriptions · operationId: smmPanel_createSubscription · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object smmPanel_createSubscription(String body)
    {
        return client.request("POST", "/api/v1/smm/subscriptions", Map.of(), Map.of(), body);
    }

    /** PATCH /api/v1/smm/subscriptions/{id} · operationId: smmPanel_updateSubscription · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object smmPanel_updateSubscription(String id, String body)
    {
        return client.request("PATCH", "/api/v1/smm/subscriptions/{id}", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/sms-api/account · operationId: sms_account_2 · public endpoint (no bearer token required) */
    public Object sms_account_2()
    {
        return client.request("GET", "/api/v1/sms-api/account", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/sms-api/account · operationId: sms_requestAccount_2 · public endpoint (no bearer token required) */
    public Object sms_requestAccount_2(String body)
    {
        return client.request("POST", "/api/v1/sms-api/account", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/sms-api/balance · operationId: sms_balance_2 · public endpoint (no bearer token required) */
    public Object sms_balance_2()
    {
        return client.request("GET", "/api/v1/sms-api/balance", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/sms-api/campaigns · operationId: sms_campaigns_2 · public endpoint (no bearer token required) */
    public Object sms_campaigns_2()
    {
        return client.request("GET", "/api/v1/sms-api/campaigns", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/sms-api/campaigns/{id} · operationId: sms_campaign_2 · public endpoint (no bearer token required) */
    public Object sms_campaign_2(String id)
    {
        return client.request("GET", "/api/v1/sms-api/campaigns/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** POST /api/v1/sms-api/campaigns/{id}/cancel · operationId: sms_cancel_2 · public endpoint (no bearer token required) */
    public Object sms_cancel_2(String id, String body)
    {
        return client.request("POST", "/api/v1/sms-api/campaigns/{id}/cancel", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/sms-api/campaigns/lookup · operationId: sms_lookupCampaign_2 · public endpoint (no bearer token required) */
    public Object sms_lookupCampaign_2()
    {
        return client.request("GET", "/api/v1/sms-api/campaigns/lookup", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/sms-api/contacts · operationId: sms_contacts_2 · public endpoint (no bearer token required) */
    public Object sms_contacts_2()
    {
        return client.request("GET", "/api/v1/sms-api/contacts", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/sms-api/contacts · operationId: sms_saveContacts_2 · public endpoint (no bearer token required) */
    public Object sms_saveContacts_2(String body)
    {
        return client.request("POST", "/api/v1/sms-api/contacts", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/sms-api/contacts/opt-out · operationId: sms_optOut_2 · public endpoint (no bearer token required) */
    public Object sms_optOut_2(String body)
    {
        return client.request("POST", "/api/v1/sms-api/contacts/opt-out", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/sms-api/messages · operationId: sms_submit_2 · public endpoint (no bearer token required) */
    public Object sms_submit_2(String body)
    {
        return client.request("POST", "/api/v1/sms-api/messages", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/sms-api/messages/{id} · operationId: sms_message_2 · public endpoint (no bearer token required) */
    public Object sms_message_2(String id)
    {
        return client.request("GET", "/api/v1/sms-api/messages/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** POST /api/v1/sms-api/quote · operationId: sms_quote_2 · public endpoint (no bearer token required) */
    public Object sms_quote_2(String body)
    {
        return client.request("POST", "/api/v1/sms-api/quote", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/sms-api/sandbox/validate · operationId: sms_sandboxValidate · public endpoint (no bearer token required) */
    public Object sms_sandboxValidate(String body)
    {
        return client.request("POST", "/api/v1/sms-api/sandbox/validate", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/sms-api/sender-ids · operationId: sms_senders_2 · public endpoint (no bearer token required) */
    public Object sms_senders_2()
    {
        return client.request("GET", "/api/v1/sms-api/sender-ids", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/sms-api/sender-ids · operationId: sms_requestSender_2 · public endpoint (no bearer token required) */
    public Object sms_requestSender_2(String body)
    {
        return client.request("POST", "/api/v1/sms-api/sender-ids", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/sms-api/transactions · operationId: sms_transactions_2 · public endpoint (no bearer token required) */
    public Object sms_transactions_2()
    {
        return client.request("GET", "/api/v1/sms-api/transactions", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/sms/account · operationId: sms_account · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object sms_account()
    {
        return client.request("GET", "/api/v1/sms/account", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/sms/account · operationId: sms_requestAccount · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object sms_requestAccount(String body)
    {
        return client.request("POST", "/api/v1/sms/account", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/sms/admin/accounts · operationId: sms_accountReviews · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object sms_accountReviews()
    {
        return client.request("GET", "/api/v1/sms/admin/accounts", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/sms/admin/accounts/{id}/review · operationId: sms_reviewAccount · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object sms_reviewAccount(String id, String body)
    {
        return client.request("POST", "/api/v1/sms/admin/accounts/{id}/review", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/sms/admin/finance-estimate · operationId: sms_financeEstimate · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object sms_financeEstimate()
    {
        return client.request("GET", "/api/v1/sms/admin/finance-estimate", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/sms/admin/issues · operationId: sms_issues · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object sms_issues()
    {
        return client.request("GET", "/api/v1/sms/admin/issues", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/sms/admin/messages/{id}/refund · operationId: sms_refund · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object sms_refund(String id, String body)
    {
        return client.request("POST", "/api/v1/sms/admin/messages/{id}/refund", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/sms/admin/operations · operationId: sms_operations · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object sms_operations()
    {
        return client.request("GET", "/api/v1/sms/admin/operations", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/sms/admin/prices · operationId: sms_prices · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object sms_prices()
    {
        return client.request("GET", "/api/v1/sms/admin/prices", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/sms/admin/prices · operationId: sms_createPrice · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object sms_createPrice(String body)
    {
        return client.request("POST", "/api/v1/sms/admin/prices", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/sms/admin/prices/{id}/deactivate · operationId: sms_deactivatePrice · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object sms_deactivatePrice(String id, String body)
    {
        return client.request("POST", "/api/v1/sms/admin/prices/{id}/deactivate", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/sms/admin/provider · operationId: sms_providerConfig · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object sms_providerConfig()
    {
        return client.request("GET", "/api/v1/sms/admin/provider", Map.of(), Map.of(), null);
    }

    /** PUT /api/v1/sms/admin/provider · operationId: sms_saveProvider · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object sms_saveProvider(String body)
    {
        return client.request("PUT", "/api/v1/sms/admin/provider", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/sms/admin/sender-ids · operationId: sms_approvals · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object sms_approvals()
    {
        return client.request("GET", "/api/v1/sms/admin/sender-ids", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/sms/admin/sender-ids/{id}/review · operationId: sms_reviewSender · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object sms_reviewSender(String id, String body)
    {
        return client.request("POST", "/api/v1/sms/admin/sender-ids/{id}/review", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/sms/balance · operationId: sms_balance · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object sms_balance()
    {
        return client.request("GET", "/api/v1/sms/balance", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/sms/campaigns · operationId: sms_campaigns · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object sms_campaigns()
    {
        return client.request("GET", "/api/v1/sms/campaigns", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/sms/campaigns · operationId: sms_submit · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object sms_submit(String body)
    {
        return client.request("POST", "/api/v1/sms/campaigns", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/sms/campaigns/{id} · operationId: sms_campaign · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object sms_campaign(String id)
    {
        return client.request("GET", "/api/v1/sms/campaigns/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** POST /api/v1/sms/campaigns/{id}/cancel · operationId: sms_cancel · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object sms_cancel(String id, String body)
    {
        return client.request("POST", "/api/v1/sms/campaigns/{id}/cancel", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/sms/campaigns/lookup · operationId: sms_lookupCampaign · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object sms_lookupCampaign()
    {
        return client.request("GET", "/api/v1/sms/campaigns/lookup", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/sms/contacts · operationId: sms_contacts · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object sms_contacts()
    {
        return client.request("GET", "/api/v1/sms/contacts", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/sms/contacts · operationId: sms_saveContacts · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object sms_saveContacts(String body)
    {
        return client.request("POST", "/api/v1/sms/contacts", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/sms/contacts/opt-out · operationId: sms_optOut · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object sms_optOut(String body)
    {
        return client.request("POST", "/api/v1/sms/contacts/opt-out", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/sms/messages/{id} · operationId: sms_message · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object sms_message(String id)
    {
        return client.request("GET", "/api/v1/sms/messages/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** POST /api/v1/sms/quote · operationId: sms_quote · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object sms_quote(String body)
    {
        return client.request("POST", "/api/v1/sms/quote", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/sms/sender-ids · operationId: sms_senders · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object sms_senders()
    {
        return client.request("GET", "/api/v1/sms/sender-ids", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/sms/sender-ids · operationId: sms_requestSender · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object sms_requestSender(String body)
    {
        return client.request("POST", "/api/v1/sms/sender-ids", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/sms/transactions · operationId: sms_transactions · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object sms_transactions()
    {
        return client.request("GET", "/api/v1/sms/transactions", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/store/settings · operationId: store_getStoreSettings · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object store_getStoreSettings()
    {
        return client.request("GET", "/api/v1/store/settings", Map.of(), Map.of(), null);
    }

    /** PUT /api/v1/store/settings · operationId: store_updateStoreSettings · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object store_updateStoreSettings(String body)
    {
        return client.request("PUT", "/api/v1/store/settings", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/store/settings/{category} · operationId: store_getStoreSettingsCategory · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object store_getStoreSettingsCategory(String category)
    {
        return client.request("GET", "/api/v1/store/settings/{category}", WmpcClient.of("category", category), Map.of(), null);
    }

    /** PUT /api/v1/store/settings/{category} · operationId: store_updateStoreSettingsCategory · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object store_updateStoreSettingsCategory(String category, String body)
    {
        return client.request("PUT", "/api/v1/store/settings/{category}", WmpcClient.of("category", category), Map.of(), body);
    }

    /** DELETE /api/v1/storefront/browsing-history · operationId: storefront_clearBrowsingHistory · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object storefront_clearBrowsingHistory()
    {
        return client.request("DELETE", "/api/v1/storefront/browsing-history", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/storefront/feed · operationId: storefront_getStorefrontFeed · public endpoint (no bearer token required) */
    public Object storefront_getStorefrontFeed()
    {
        return client.request("GET", "/api/v1/storefront/feed", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/storefront/homepage · operationId: storefront_getActiveHomepage · public endpoint (no bearer token required) */
    public Object storefront_getActiveHomepage()
    {
        return client.request("GET", "/api/v1/storefront/homepage", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/storefront/homepages · operationId: storefront_listHomepages · public endpoint (no bearer token required) */
    public Object storefront_listHomepages()
    {
        return client.request("GET", "/api/v1/storefront/homepages", Map.of(), Map.of(), null);
    }

    /** PUT /api/v1/storefront/homepages/{id}/activate · operationId: storefront_activateHomepage · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object storefront_activateHomepage(String id, String body)
    {
        return client.request("PUT", "/api/v1/storefront/homepages/{id}/activate", WmpcClient.of("id", id), Map.of(), body);
    }

    /** PUT /api/v1/storefront/homepages/{id}/config · operationId: storefront_updateHomepageConfig · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object storefront_updateHomepageConfig(String id, String body)
    {
        return client.request("PUT", "/api/v1/storefront/homepages/{id}/config", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/storefront/products/{id}/also-viewed · operationId: storefront_getAlsoViewed · public endpoint (no bearer token required) */
    public Object storefront_getAlsoViewed(String id)
    {
        return client.request("GET", "/api/v1/storefront/products/{id}/also-viewed", WmpcClient.of("id", id), Map.of(), null);
    }

    /** GET /api/v1/storefront/products/{id}/frequently-bought · operationId: storefront_getFrequentlyBought · public endpoint (no bearer token required) */
    public Object storefront_getFrequentlyBought(String id)
    {
        return client.request("GET", "/api/v1/storefront/products/{id}/frequently-bought", WmpcClient.of("id", id), Map.of(), null);
    }

    /** GET /api/v1/storefront/products/{id}/recommendations · operationId: storefront_getRecommendations · public endpoint (no bearer token required) */
    public Object storefront_getRecommendations(String id)
    {
        return client.request("GET", "/api/v1/storefront/products/{id}/recommendations", WmpcClient.of("id", id), Map.of(), null);
    }

    /** POST /api/v1/storefront/products/{id}/view · operationId: storefront_recordView · public endpoint (no bearer token required) */
    public Object storefront_recordView(String id, String body)
    {
        return client.request("POST", "/api/v1/storefront/products/{id}/view", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/storefront/recently-viewed · operationId: storefront_getRecentlyViewed · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object storefront_getRecentlyViewed()
    {
        return client.request("GET", "/api/v1/storefront/recently-viewed", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/storefront/recommendations/browsing-history · operationId: storefront_getBrowsingHistoryRail · public endpoint (no bearer token required) */
    public Object storefront_getBrowsingHistoryRail(String body)
    {
        return client.request("POST", "/api/v1/storefront/recommendations/browsing-history", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/storefront/recommendations/feedback · operationId: storefront_recordFeedback · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object storefront_recordFeedback(String body)
    {
        return client.request("POST", "/api/v1/storefront/recommendations/feedback", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/storefront/recommendations/personalized · operationId: storefront_getPersonalized · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object storefront_getPersonalized()
    {
        return client.request("GET", "/api/v1/storefront/recommendations/personalized", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/storefront/top-selling · operationId: storefront_getTopSellingProducts · public endpoint (no bearer token required) */
    public Object storefront_getTopSellingProducts()
    {
        return client.request("GET", "/api/v1/storefront/top-selling", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/stream-products/{productId}/playback · operationId: stream_track · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object stream_track(String productId, String body)
    {
        return client.request("POST", "/api/v1/stream-products/{productId}/playback", WmpcClient.of("productId", productId), Map.of(), body);
    }

    /** GET /api/v1/stream-products/{productId}/playback/summary · operationId: stream_summary · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object stream_summary(String productId)
    {
        return client.request("GET", "/api/v1/stream-products/{productId}/playback/summary", WmpcClient.of("productId", productId), Map.of(), null);
    }

    /** GET /api/v1/stream-products/{productId}/sessions · operationId: stream_listSessions · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object stream_listSessions(String productId)
    {
        return client.request("GET", "/api/v1/stream-products/{productId}/sessions", WmpcClient.of("productId", productId), Map.of(), null);
    }

    /** POST /api/v1/stream-products/{productId}/sessions · operationId: stream_createSession · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object stream_createSession(String productId, String body)
    {
        return client.request("POST", "/api/v1/stream-products/{productId}/sessions", WmpcClient.of("productId", productId), Map.of(), body);
    }

    /** GET /api/v1/subscription-commerce/boxes · operationId: subscriptionCommerce_get_boxes · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object subscriptionCommerce_get_boxes()
    {
        return client.request("GET", "/api/v1/subscription-commerce/boxes", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/subscription-commerce/boxes · operationId: subscriptionCommerce_post_boxes · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object subscriptionCommerce_post_boxes(String body)
    {
        return client.request("POST", "/api/v1/subscription-commerce/boxes", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/subscription-commerce/usage · operationId: subscriptionCommerce_post_usage · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object subscriptionCommerce_post_usage(String body)
    {
        return client.request("POST", "/api/v1/subscription-commerce/usage", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/subscription-commerce/usage/{subscriptionId} · operationId: subscriptionCommerce_get_usage_subscriptionId · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object subscriptionCommerce_get_usage_subscriptionId(String subscriptionId)
    {
        return client.request("GET", "/api/v1/subscription-commerce/usage/{subscriptionId}", WmpcClient.of("subscriptionId", subscriptionId), Map.of(), null);
    }

    /** GET /api/v1/subscriptions/admin/all · operationId: subscription_adminListSubscriptions · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object subscription_adminListSubscriptions()
    {
        return client.request("GET", "/api/v1/subscriptions/admin/all", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/subscriptions/admin/plans · operationId: subscription_adminListPlans · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object subscription_adminListPlans()
    {
        return client.request("GET", "/api/v1/subscriptions/admin/plans", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/subscriptions/admin/stats · operationId: subscription_adminSubscriptionStats · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object subscription_adminSubscriptionStats()
    {
        return client.request("GET", "/api/v1/subscriptions/admin/stats", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/subscriptions/cancel · operationId: subscription_cancelSubscription · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object subscription_cancelSubscription(String body)
    {
        return client.request("POST", "/api/v1/subscriptions/cancel", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/subscriptions/change-plan · operationId: subscription_upgradeDowngrade · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object subscription_upgradeDowngrade(String body)
    {
        return client.request("POST", "/api/v1/subscriptions/change-plan", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/subscriptions/me · operationId: subscription_getMySubscription · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object subscription_getMySubscription()
    {
        return client.request("GET", "/api/v1/subscriptions/me", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/subscriptions/me/invoices · operationId: subscription_myInvoices · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object subscription_myInvoices()
    {
        return client.request("GET", "/api/v1/subscriptions/me/invoices", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/subscriptions/pause · operationId: subscription_pauseSubscription · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object subscription_pauseSubscription(String body)
    {
        return client.request("POST", "/api/v1/subscriptions/pause", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/subscriptions/plans · operationId: subscription_listPlans · public endpoint (no bearer token required) */
    public Object subscription_listPlans()
    {
        return client.request("GET", "/api/v1/subscriptions/plans", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/subscriptions/plans · operationId: subscription_createPlan · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object subscription_createPlan(String body)
    {
        return client.request("POST", "/api/v1/subscriptions/plans", Map.of(), Map.of(), body);
    }

    /** PUT /api/v1/subscriptions/plans/{id} · operationId: subscription_updatePlan · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object subscription_updatePlan(String id, String body)
    {
        return client.request("PUT", "/api/v1/subscriptions/plans/{id}", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/subscriptions/resume · operationId: subscription_resumeSubscription · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object subscription_resumeSubscription(String body)
    {
        return client.request("POST", "/api/v1/subscriptions/resume", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/subscriptions/subscribe · operationId: subscription_subscribe · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object subscription_subscribe(String body)
    {
        return client.request("POST", "/api/v1/subscriptions/subscribe", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/super-admin/configuration · operationId: superAdminConfiguration_configurationOverview · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object superAdminConfiguration_configurationOverview()
    {
        return client.request("GET", "/api/v1/super-admin/configuration", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/super-admin/configuration/auth-providers · operationId: superAdminConfiguration_providerOverview · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object superAdminConfiguration_providerOverview()
    {
        return client.request("GET", "/api/v1/super-admin/configuration/auth-providers", Map.of(), Map.of(), null);
    }

    /** PATCH /api/v1/super-admin/configuration/auth-providers/{provider} · operationId: superAdminConfiguration_saveProvider · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object superAdminConfiguration_saveProvider(String provider, String body)
    {
        return client.request("PATCH", "/api/v1/super-admin/configuration/auth-providers/{provider}", WmpcClient.of("provider", provider), Map.of(), body);
    }

    /** PATCH /api/v1/super-admin/configuration/auth-providers/{provider}/state · operationId: superAdminConfiguration_setProviderState · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object superAdminConfiguration_setProviderState(String provider, String body)
    {
        return client.request("PATCH", "/api/v1/super-admin/configuration/auth-providers/{provider}/state", WmpcClient.of("provider", provider), Map.of(), body);
    }

    /** POST /api/v1/super-admin/configuration/auth-providers/{provider}/validate · operationId: superAdminConfiguration_validateProvider · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object superAdminConfiguration_validateProvider(String provider, String body)
    {
        return client.request("POST", "/api/v1/super-admin/configuration/auth-providers/{provider}/validate", WmpcClient.of("provider", provider), Map.of(), body);
    }

    /** PATCH /api/v1/super-admin/configuration/integrations/{id} · operationId: superAdminConfiguration_updateIntegrationConfig · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object superAdminConfiguration_updateIntegrationConfig(String id, String body)
    {
        return client.request("PATCH", "/api/v1/super-admin/configuration/integrations/{id}", WmpcClient.of("id", id), Map.of(), body);
    }

    /** PUT /api/v1/super-admin/configuration/secrets/{key} · operationId: superAdminConfiguration_storeSecret · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object superAdminConfiguration_storeSecret(String key, String body)
    {
        return client.request("PUT", "/api/v1/super-admin/configuration/secrets/{key}", WmpcClient.of("key", key), Map.of(), body);
    }

    /** PATCH /api/v1/super-admin/configuration/secrets/{key} · operationId: superAdminConfiguration_updateSecretState · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object superAdminConfiguration_updateSecretState(String key, String body)
    {
        return client.request("PATCH", "/api/v1/super-admin/configuration/secrets/{key}", WmpcClient.of("key", key), Map.of(), body);
    }

    /** DELETE /api/v1/super-admin/configuration/secrets/{key} · operationId: superAdminConfiguration_retireSecret · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object superAdminConfiguration_retireSecret(String key)
    {
        return client.request("DELETE", "/api/v1/super-admin/configuration/secrets/{key}", WmpcClient.of("key", key), Map.of(), null);
    }

    /** PUT /api/v1/super-admin/configuration/settings/{key} · operationId: superAdminConfiguration_updatePlatformSetting · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object superAdminConfiguration_updatePlatformSetting(String key, String body)
    {
        return client.request("PUT", "/api/v1/super-admin/configuration/settings/{key}", WmpcClient.of("key", key), Map.of(), body);
    }

    /** GET /api/v1/super-admin/payout-policy · operationId: superAdminConfiguration_getPolicy · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object superAdminConfiguration_getPolicy()
    {
        return client.request("GET", "/api/v1/super-admin/payout-policy", Map.of(), Map.of(), null);
    }

    /** PUT /api/v1/super-admin/payout-policy · operationId: superAdminConfiguration_updatePolicy · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object superAdminConfiguration_updatePolicy(String body)
    {
        return client.request("PUT", "/api/v1/super-admin/payout-policy", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/super-admin/payout-policy/sweep · operationId: superAdminConfiguration_runSweep · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object superAdminConfiguration_runSweep(String body)
    {
        return client.request("POST", "/api/v1/super-admin/payout-policy/sweep", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/super-admin/tripgic · operationId: superAdminConfiguration_overview · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object superAdminConfiguration_overview()
    {
        return client.request("GET", "/api/v1/super-admin/tripgic", Map.of(), Map.of(), null);
    }

    /** PUT /api/v1/super-admin/tripgic/credentials/{environment} · operationId: superAdminConfiguration_saveCredentials · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object superAdminConfiguration_saveCredentials(String environment, String body)
    {
        return client.request("PUT", "/api/v1/super-admin/tripgic/credentials/{environment}", WmpcClient.of("environment", environment), Map.of(), body);
    }

    /** PATCH /api/v1/super-admin/tripgic/environment · operationId: superAdminConfiguration_selectEnvironment · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object superAdminConfiguration_selectEnvironment(String body)
    {
        return client.request("PATCH", "/api/v1/super-admin/tripgic/environment", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/super-admin/tripgic/logs · operationId: superAdminConfiguration_logs · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object superAdminConfiguration_logs()
    {
        return client.request("GET", "/api/v1/super-admin/tripgic/logs", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/super-admin/tripgic/logs/{logId}/retry · operationId: superAdminConfiguration_retry · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object superAdminConfiguration_retry(String logId, String body)
    {
        return client.request("POST", "/api/v1/super-admin/tripgic/logs/{logId}/retry", WmpcClient.of("logId", logId), Map.of(), body);
    }

    /** GET /api/v1/super-admin/tripgic/monitoring · operationId: superAdminConfiguration_monitoring · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object superAdminConfiguration_monitoring()
    {
        return client.request("GET", "/api/v1/super-admin/tripgic/monitoring", Map.of(), Map.of(), null);
    }

    /** PATCH /api/v1/super-admin/tripgic/services/{service} · operationId: superAdminConfiguration_changeService · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object superAdminConfiguration_changeService(String service, String body)
    {
        return client.request("PATCH", "/api/v1/super-admin/tripgic/services/{service}", WmpcClient.of("service", service), Map.of(), body);
    }

    /** POST /api/v1/super-admin/tripgic/services/{service}/test · operationId: superAdminConfiguration_testConnection · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object superAdminConfiguration_testConnection(String service, String body)
    {
        return client.request("POST", "/api/v1/super-admin/tripgic/services/{service}/test", WmpcClient.of("service", service), Map.of(), body);
    }

    /** GET /api/v1/suppliers/me · operationId: supplier_get_me · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object supplier_get_me()
    {
        return client.request("GET", "/api/v1/suppliers/me", Map.of(), Map.of(), null);
    }

    /** PUT /api/v1/suppliers/me · operationId: supplier_put_me · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object supplier_put_me(String body)
    {
        return client.request("PUT", "/api/v1/suppliers/me", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/suppliers/me/documents · operationId: supplier_post_me_documents · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object supplier_post_me_documents(String body)
    {
        return client.request("POST", "/api/v1/suppliers/me/documents", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/suppliers/me/documents/{documentId}/download · operationId: supplier_get_me_documents_documentId_download · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object supplier_get_me_documents_documentId_download(String documentId)
    {
        return client.request("GET", "/api/v1/suppliers/me/documents/{documentId}/download", WmpcClient.of("documentId", documentId), Map.of(), null);
    }

    /** GET /api/v1/suppliers/me/listings · operationId: supplier_get_me_listings · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object supplier_get_me_listings()
    {
        return client.request("GET", "/api/v1/suppliers/me/listings", Map.of(), Map.of(), null);
    }

    /** PUT /api/v1/suppliers/me/listings/{id} · operationId: supplier_put_me_listings_id · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object supplier_put_me_listings_id(String id, String body)
    {
        return client.request("PUT", "/api/v1/suppliers/me/listings/{id}", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/suppliers/me/submit · operationId: supplier_post_me_submit · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object supplier_post_me_submit(String body)
    {
        return client.request("POST", "/api/v1/suppliers/me/submit", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/supply-chain/forecasts · operationId: supplyChain_forecast · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object supplyChain_forecast(String body)
    {
        return client.request("POST", "/api/v1/supply-chain/forecasts", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/supply-chain/optimization · operationId: supplyChain_optimization · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object supplyChain_optimization(String body)
    {
        return client.request("POST", "/api/v1/supply-chain/optimization", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/tax/invoices · operationId: taxIntelligence_createInvoice · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object taxIntelligence_createInvoice(String body)
    {
        return client.request("POST", "/api/v1/tax/invoices", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/tax/rules · operationId: taxIntelligence_listRules · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object taxIntelligence_listRules()
    {
        return client.request("GET", "/api/v1/tax/rules", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/tax/rules · operationId: taxIntelligence_createRule · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object taxIntelligence_createRule(String body)
    {
        return client.request("POST", "/api/v1/tax/rules", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/telegram/account/link · operationId: telegram_completeAccountLink_2 · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object telegram_completeAccountLink_2(String body)
    {
        return client.request("POST", "/api/v1/telegram/account/link", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/telegram/admin/analytics · operationId: telegram_analytics_2 · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object telegram_analytics_2()
    {
        return client.request("GET", "/api/v1/telegram/admin/analytics", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/telegram/admin/config · operationId: telegram_getConfig_2 · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object telegram_getConfig_2()
    {
        return client.request("GET", "/api/v1/telegram/admin/config", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/telegram/admin/config · operationId: telegram_updateConfig_2 · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object telegram_updateConfig_2(String body)
    {
        return client.request("POST", "/api/v1/telegram/admin/config", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/telegram/admin/disconnect · operationId: telegram_disconnect_2 · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object telegram_disconnect_2(String body)
    {
        return client.request("POST", "/api/v1/telegram/admin/disconnect", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/telegram/admin/health · operationId: telegram_health_2 · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object telegram_health_2()
    {
        return client.request("GET", "/api/v1/telegram/admin/health", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/telegram/admin/set-webhook · operationId: telegram_setWebhook_2 · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object telegram_setWebhook_2(String body)
    {
        return client.request("POST", "/api/v1/telegram/admin/set-webhook", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/telegram/admin/test-connection · operationId: telegram_testConnection_2 · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object telegram_testConnection_2(String body)
    {
        return client.request("POST", "/api/v1/telegram/admin/test-connection", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/telegram/admin/usage · operationId: telegram_usage_2 · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object telegram_usage_2()
    {
        return client.request("GET", "/api/v1/telegram/admin/usage", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/telegram/checkout/resume · operationId: telegram_resumeCheckout_2 · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object telegram_resumeCheckout_2(String body)
    {
        return client.request("POST", "/api/v1/telegram/checkout/resume", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/telegram/mini-app/session · operationId: telegram_miniAppSession_2 · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object telegram_miniAppSession_2(String body)
    {
        return client.request("POST", "/api/v1/telegram/mini-app/session", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/telegram/vendor/config · operationId: telegram_vendorTelegramConfig_2 · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object telegram_vendorTelegramConfig_2()
    {
        return client.request("GET", "/api/v1/telegram/vendor/config", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/telegram/webhook · operationId: telegram_webhookEvent_2 · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object telegram_webhookEvent_2(String body)
    {
        return client.request("POST", "/api/v1/telegram/webhook", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/tenants/tenants · operationId: saasTenant_listTenants · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object saasTenant_listTenants()
    {
        return client.request("GET", "/api/v1/tenants/tenants", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/tenants/tenants · operationId: saasTenant_createTenant · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object saasTenant_createTenant(String body)
    {
        return client.request("POST", "/api/v1/tenants/tenants", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/tenants/tenants/{id}/subscriptions · operationId: saasTenant_createSubscription · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object saasTenant_createSubscription(String id, String body)
    {
        return client.request("POST", "/api/v1/tenants/tenants/{id}/subscriptions", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/tenants/tenants/{id}/usage · operationId: saasTenant_recordUsage · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object saasTenant_recordUsage(String id, String body)
    {
        return client.request("POST", "/api/v1/tenants/tenants/{id}/usage", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/themes/branding-footer · operationId: themeStudio_brandingFooter · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object themeStudio_brandingFooter()
    {
        return client.request("GET", "/api/v1/themes/branding-footer", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/themes/branding-footer · operationId: themeStudio_upsertBrandingFooter · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object themeStudio_upsertBrandingFooter(String body)
    {
        return client.request("POST", "/api/v1/themes/branding-footer", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/themes/packages · operationId: themeStudio_listPackages · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object themeStudio_listPackages()
    {
        return client.request("GET", "/api/v1/themes/packages", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/themes/packages · operationId: themeStudio_createPackage · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object themeStudio_createPackage(String body)
    {
        return client.request("POST", "/api/v1/themes/packages", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/tripgic/services · operationId: tripgic_get_services · public endpoint (no bearer token required) */
    public Object tripgic_get_services()
    {
        return client.request("GET", "/api/v1/tripgic/services", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/trust-reputation/adjustments · operationId: trustReputation_recordAdjustment · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object trustReputation_recordAdjustment(String body)
    {
        return client.request("POST", "/api/v1/trust-reputation/adjustments", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/trust-reputation/audit · operationId: trustReputation_logAudit · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object trustReputation_logAudit(String body)
    {
        return client.request("POST", "/api/v1/trust-reputation/audit", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/trust-reputation/factors · operationId: trustReputation_addFactor · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object trustReputation_addFactor(String body)
    {
        return client.request("POST", "/api/v1/trust-reputation/factors", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/trust-reputation/scores · operationId: trustReputation_listScores · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object trustReputation_listScores()
    {
        return client.request("GET", "/api/v1/trust-reputation/scores", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/trust-reputation/scores · operationId: trustReputation_upsertScore · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object trustReputation_upsertScore(String body)
    {
        return client.request("POST", "/api/v1/trust-reputation/scores", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/unified-products/{id} · operationId: unifiedProduct_getProduct · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object unifiedProduct_getProduct(String id)
    {
        return client.request("GET", "/api/v1/unified-products/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** POST /api/v1/unified-products/{id}/attributes · operationId: unifiedProduct_createAttribute · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object unifiedProduct_createAttribute(String id, String body)
    {
        return client.request("POST", "/api/v1/unified-products/{id}/attributes", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/unified-products/{id}/extension/animal · operationId: unifiedProduct_createAnimalExt · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object unifiedProduct_createAnimalExt(String id, String body)
    {
        return client.request("POST", "/api/v1/unified-products/{id}/extension/animal", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/unified-products/{id}/extension/booking · operationId: unifiedProduct_createBookingExt · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object unifiedProduct_createBookingExt(String id, String body)
    {
        return client.request("POST", "/api/v1/unified-products/{id}/extension/booking", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/unified-products/{id}/extension/community · operationId: unifiedProduct_createCommunityExt · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object unifiedProduct_createCommunityExt(String id, String body)
    {
        return client.request("POST", "/api/v1/unified-products/{id}/extension/community", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/unified-products/{id}/extension/course · operationId: unifiedProduct_createCourseExt · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object unifiedProduct_createCourseExt(String id, String body)
    {
        return client.request("POST", "/api/v1/unified-products/{id}/extension/course", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/unified-products/{id}/extension/membership · operationId: unifiedProduct_createMembershipExt · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object unifiedProduct_createMembershipExt(String id, String body)
    {
        return client.request("POST", "/api/v1/unified-products/{id}/extension/membership", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/unified-products/{id}/extension/service · operationId: unifiedProduct_createServiceExt · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object unifiedProduct_createServiceExt(String id, String body)
    {
        return client.request("POST", "/api/v1/unified-products/{id}/extension/service", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/unified-products/{id}/extension/stream · operationId: unifiedProduct_createStreamExt · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object unifiedProduct_createStreamExt(String id, String body)
    {
        return client.request("POST", "/api/v1/unified-products/{id}/extension/stream", WmpcClient.of("id", id), Map.of(), body);
    }

    /** PUT /api/v1/unified-products/{id}/type · operationId: unifiedProduct_setType · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object unifiedProduct_setType(String id, String body)
    {
        return client.request("PUT", "/api/v1/unified-products/{id}/type", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/unified-products/{id}/variations · operationId: unifiedProduct_createVariation · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object unifiedProduct_createVariation(String id, String body)
    {
        return client.request("POST", "/api/v1/unified-products/{id}/variations", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/users · operationId: user_listUsers · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object user_listUsers()
    {
        return client.request("GET", "/api/v1/users", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/users/{id} · operationId: user_getUserById · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object user_getUserById(String id)
    {
        return client.request("GET", "/api/v1/users/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** PUT /api/v1/users/{id}/role · operationId: user_updateUserRole · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object user_updateUserRole(String id, String body)
    {
        return client.request("PUT", "/api/v1/users/{id}/role", WmpcClient.of("id", id), Map.of(), body);
    }

    /** PUT /api/v1/users/{id}/status · operationId: user_updateUserStatus · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object user_updateUserStatus(String id, String body)
    {
        return client.request("PUT", "/api/v1/users/{id}/status", WmpcClient.of("id", id), Map.of(), body);
    }

    /** PUT /api/v1/users/change-password · operationId: user_changePassword · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object user_changePassword(String body)
    {
        return client.request("PUT", "/api/v1/users/change-password", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/users/profile · operationId: user_getProfile · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object user_getProfile()
    {
        return client.request("GET", "/api/v1/users/profile", Map.of(), Map.of(), null);
    }

    /** PUT /api/v1/users/profile · operationId: user_updateProfile · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object user_updateProfile(String body)
    {
        return client.request("PUT", "/api/v1/users/profile", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/vendor-payouts/dashboard · operationId: vendorPayout_dashboard · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object vendorPayout_dashboard()
    {
        return client.request("GET", "/api/v1/vendor-payouts/dashboard", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/vendor-payouts/earnings · operationId: vendorPayout_earnings · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object vendorPayout_earnings()
    {
        return client.request("GET", "/api/v1/vendor-payouts/earnings", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/vendor-payouts/finance · operationId: vendorPayout_financeDashboard · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object vendorPayout_financeDashboard()
    {
        return client.request("GET", "/api/v1/vendor-payouts/finance", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/vendor-payouts/funding · operationId: vendorPayout_fundingAccounts · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object vendorPayout_fundingAccounts()
    {
        return client.request("GET", "/api/v1/vendor-payouts/funding", Map.of(), Map.of(), null);
    }

    /** PUT /api/v1/vendor-payouts/funding/balance · operationId: vendorPayout_setProviderBalance · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object vendorPayout_setProviderBalance(String body)
    {
        return client.request("PUT", "/api/v1/vendor-payouts/funding/balance", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/vendor-payouts/orders/{orderId}/confirm-completion · operationId: vendorPayout_completionConfirmation · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object vendorPayout_completionConfirmation(String orderId, String body)
    {
        return client.request("POST", "/api/v1/vendor-payouts/orders/{orderId}/confirm-completion", WmpcClient.of("orderId", orderId), Map.of(), body);
    }

    /** POST /api/v1/vendor-payouts/orders/{orderId}/confirm-delivery · operationId: vendorPayout_deliveryConfirmation · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object vendorPayout_deliveryConfirmation(String orderId, String body)
    {
        return client.request("POST", "/api/v1/vendor-payouts/orders/{orderId}/confirm-delivery", WmpcClient.of("orderId", orderId), Map.of(), body);
    }

    /** GET /api/v1/vendor-payouts/policy · operationId: vendorPayout_getPolicy · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object vendorPayout_getPolicy()
    {
        return client.request("GET", "/api/v1/vendor-payouts/policy", Map.of(), Map.of(), null);
    }

    /** PUT /api/v1/vendor-payouts/policy · operationId: vendorPayout_updatePolicy · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object vendorPayout_updatePolicy(String body)
    {
        return client.request("PUT", "/api/v1/vendor-payouts/policy", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/vendor-payouts/reconcile · operationId: vendorPayout_reconcile · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object vendorPayout_reconcile(String body)
    {
        return client.request("POST", "/api/v1/vendor-payouts/reconcile", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/vendor-payouts/run-sweep · operationId: vendorPayout_runSweep · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object vendorPayout_runSweep(String body)
    {
        return client.request("POST", "/api/v1/vendor-payouts/run-sweep", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/vendor-payouts/settlements · operationId: vendorPayout_listSettlements · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object vendorPayout_listSettlements()
    {
        return client.request("GET", "/api/v1/vendor-payouts/settlements", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/vendor-payouts/settlements/{id} · operationId: vendorPayout_settlementDetail · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object vendorPayout_settlementDetail(String id)
    {
        return client.request("GET", "/api/v1/vendor-payouts/settlements/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** POST /api/v1/vendor-payouts/settlements/{id}/approve · operationId: vendorPayout_approve · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object vendorPayout_approve(String id, String body)
    {
        return client.request("POST", "/api/v1/vendor-payouts/settlements/{id}/approve", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/vendor-payouts/settlements/{id}/cancel · operationId: vendorPayout_cancel · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object vendorPayout_cancel(String id, String body)
    {
        return client.request("POST", "/api/v1/vendor-payouts/settlements/{id}/cancel", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/vendor-payouts/settlements/{id}/hold · operationId: vendorPayout_hold · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object vendorPayout_hold(String id, String body)
    {
        return client.request("POST", "/api/v1/vendor-payouts/settlements/{id}/hold", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/vendor-payouts/settlements/{id}/ledger · operationId: vendorPayout_settlementLedger · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object vendorPayout_settlementLedger(String id)
    {
        return client.request("GET", "/api/v1/vendor-payouts/settlements/{id}/ledger", WmpcClient.of("id", id), Map.of(), null);
    }

    /** POST /api/v1/vendor-payouts/settlements/{id}/release · operationId: vendorPayout_release · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object vendorPayout_release(String id, String body)
    {
        return client.request("POST", "/api/v1/vendor-payouts/settlements/{id}/release", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/vendor-payouts/settlements/{id}/retry · operationId: vendorPayout_retry · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object vendorPayout_retry(String id, String body)
    {
        return client.request("POST", "/api/v1/vendor-payouts/settlements/{id}/retry", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/vendor-payouts/settlements/{id}/sync-funding · operationId: vendorPayout_syncFunding · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object vendorPayout_syncFunding(String id, String body)
    {
        return client.request("POST", "/api/v1/vendor-payouts/settlements/{id}/sync-funding", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/vendor-payouts/webhooks/{provider} · operationId: vendorPayout_payoutWebhook · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object vendorPayout_payoutWebhook(String provider, String body)
    {
        return client.request("POST", "/api/v1/vendor-payouts/webhooks/{provider}", WmpcClient.of("provider", provider), Map.of(), body);
    }

    /** GET /api/v1/vendor-products · operationId: vendorProduct_list · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object vendorProduct_list()
    {
        return client.request("GET", "/api/v1/vendor-products", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/vendor-products · operationId: vendorProduct_save · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object vendorProduct_save(String body)
    {
        return client.request("POST", "/api/v1/vendor-products", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/vendor-products/{id} · operationId: vendorProduct_detail · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object vendorProduct_detail(String id)
    {
        return client.request("GET", "/api/v1/vendor-products/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** POST /api/v1/vendor-products/{id}/duplicate · operationId: vendorProduct_duplicate · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object vendorProduct_duplicate(String id, String body)
    {
        return client.request("POST", "/api/v1/vendor-products/{id}/duplicate", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/vendor-products/{id}/inventory/adjust · operationId: vendorProduct_adjustInventory · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object vendorProduct_adjustInventory(String id, String body)
    {
        return client.request("POST", "/api/v1/vendor-products/{id}/inventory/adjust", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/vendor-products/{id}/inventory/history · operationId: vendorProduct_inventoryHistoryHandler · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object vendorProduct_inventoryHistoryHandler(String id)
    {
        return client.request("GET", "/api/v1/vendor-products/{id}/inventory/history", WmpcClient.of("id", id), Map.of(), null);
    }

    /** POST /api/v1/vendor-products/{id}/media/reorder · operationId: vendorProduct_reorderMedia · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object vendorProduct_reorderMedia(String id, String body)
    {
        return client.request("POST", "/api/v1/vendor-products/{id}/media/reorder", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/vendor-products/{id}/publish · operationId: vendorProduct_publish · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object vendorProduct_publish(String id, String body)
    {
        return client.request("POST", "/api/v1/vendor-products/{id}/publish", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/vendor-products/{id}/publish-check · operationId: vendorProduct_publishCheck · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object vendorProduct_publishCheck(String id)
    {
        return client.request("GET", "/api/v1/vendor-products/{id}/publish-check", WmpcClient.of("id", id), Map.of(), null);
    }

    /** POST /api/v1/vendor-products/ai/assist · operationId: vendorProduct_aiAssist · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object vendorProduct_aiAssist(String body)
    {
        return client.request("POST", "/api/v1/vendor-products/ai/assist", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/vendor-products/analytics/overview · operationId: vendorProduct_analytics · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object vendorProduct_analytics()
    {
        return client.request("GET", "/api/v1/vendor-products/analytics/overview", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/vendor-products/barcode/{code} · operationId: vendorProduct_barcodeLookup · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object vendorProduct_barcodeLookup(String code)
    {
        return client.request("GET", "/api/v1/vendor-products/barcode/{code}", WmpcClient.of("code", code), Map.of(), null);
    }

    /** POST /api/v1/vendor-products/bulk · operationId: vendorProduct_bulk · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object vendorProduct_bulk(String body)
    {
        return client.request("POST", "/api/v1/vendor-products/bulk", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/vendor-products/capabilities · operationId: vendorProduct_mediaCapabilities · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object vendorProduct_mediaCapabilities()
    {
        return client.request("GET", "/api/v1/vendor-products/capabilities", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/vendor-products/categories/{categoryId}/attributes · operationId: vendorProduct_categoryAttributes · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object vendorProduct_categoryAttributes(String categoryId)
    {
        return client.request("GET", "/api/v1/vendor-products/categories/{categoryId}/attributes", WmpcClient.of("categoryId", categoryId), Map.of(), null);
    }

    /** GET /api/v1/vendor-products/categories/tree · operationId: vendorProduct_categories · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object vendorProduct_categories()
    {
        return client.request("GET", "/api/v1/vendor-products/categories/tree", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/vendor-products/drafts · operationId: vendorProduct_listDrafts · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object vendorProduct_listDrafts()
    {
        return client.request("GET", "/api/v1/vendor-products/drafts", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/vendor-products/drafts · operationId: vendorProduct_saveDraft · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object vendorProduct_saveDraft(String body)
    {
        return client.request("POST", "/api/v1/vendor-products/drafts", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/vendor-products/drafts/{id} · operationId: vendorProduct_getDraft · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object vendorProduct_getDraft(String id)
    {
        return client.request("GET", "/api/v1/vendor-products/drafts/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** DELETE /api/v1/vendor-products/drafts/{id} · operationId: vendorProduct_deleteDraft · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object vendorProduct_deleteDraft(String id)
    {
        return client.request("DELETE", "/api/v1/vendor-products/drafts/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** POST /api/v1/vendor-products/export · operationId: vendorProduct_exportProducts · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object vendorProduct_exportProducts(String body)
    {
        return client.request("POST", "/api/v1/vendor-products/export", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/vendor-products/import · operationId: vendorProduct_startImport · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object vendorProduct_startImport(String body)
    {
        return client.request("POST", "/api/v1/vendor-products/import", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/vendor-products/import/jobs · operationId: vendorProduct_listJobs · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object vendorProduct_listJobs()
    {
        return client.request("GET", "/api/v1/vendor-products/import/jobs", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/vendor-products/import/jobs/{jobId} · operationId: vendorProduct_getJob · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object vendorProduct_getJob(String jobId)
    {
        return client.request("GET", "/api/v1/vendor-products/import/jobs/{jobId}", WmpcClient.of("jobId", jobId), Map.of(), null);
    }

    /** POST /api/v1/vendor-products/import/jobs/{jobId}/confirm · operationId: vendorProduct_confirmImport · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object vendorProduct_confirmImport(String jobId, String body)
    {
        return client.request("POST", "/api/v1/vendor-products/import/jobs/{jobId}/confirm", WmpcClient.of("jobId", jobId), Map.of(), body);
    }

    /** GET /api/v1/vendor-products/import/template · operationId: vendorProduct_importTemplate · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object vendorProduct_importTemplate()
    {
        return client.request("GET", "/api/v1/vendor-products/import/template", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/vendor-products/limits · operationId: vendorProduct_limits · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object vendorProduct_limits()
    {
        return client.request("GET", "/api/v1/vendor-products/limits", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/vendor-products/media · operationId: vendorProduct_mediaLibrary · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object vendorProduct_mediaLibrary()
    {
        return client.request("GET", "/api/v1/vendor-products/media", Map.of(), Map.of(), null);
    }

    /** PATCH /api/v1/vendor-products/media/{mediaId} · operationId: vendorProduct_updateMedia · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object vendorProduct_updateMedia(String mediaId, String body)
    {
        return client.request("PATCH", "/api/v1/vendor-products/media/{mediaId}", WmpcClient.of("mediaId", mediaId), Map.of(), body);
    }

    /** DELETE /api/v1/vendor-products/media/{mediaId} · operationId: vendorProduct_deleteMedia · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object vendorProduct_deleteMedia(String mediaId)
    {
        return client.request("DELETE", "/api/v1/vendor-products/media/{mediaId}", WmpcClient.of("mediaId", mediaId), Map.of(), null);
    }

    /** POST /api/v1/vendor-products/media/crop-image · operationId: vendorProduct_cropImage · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object vendorProduct_cropImage(String body)
    {
        return client.request("POST", "/api/v1/vendor-products/media/crop-image", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/vendor-products/media/remove-background · operationId: vendorProduct_removeBg · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object vendorProduct_removeBg(String body)
    {
        return client.request("POST", "/api/v1/vendor-products/media/remove-background", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/vendor-products/media/upload-file · operationId: vendorProduct_uploadFile · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object vendorProduct_uploadFile(String body)
    {
        return client.request("POST", "/api/v1/vendor-products/media/upload-file", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/vendor-products/media/upload-image · operationId: vendorProduct_uploadImage · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object vendorProduct_uploadImage(String body)
    {
        return client.request("POST", "/api/v1/vendor-products/media/upload-image", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/vendor-products/promotions · operationId: vendorProduct_listPromotions · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object vendorProduct_listPromotions()
    {
        return client.request("GET", "/api/v1/vendor-products/promotions", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/vendor-products/promotions · operationId: vendorProduct_createPromotion · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object vendorProduct_createPromotion(String body)
    {
        return client.request("POST", "/api/v1/vendor-products/promotions", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/vendor-products/reviews · operationId: vendorProduct_reviews · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object vendorProduct_reviews()
    {
        return client.request("GET", "/api/v1/vendor-products/reviews", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/vendor-products/reviews/{reviewId}/reply · operationId: vendorProduct_replyReview · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object vendorProduct_replyReview(String reviewId, String body)
    {
        return client.request("POST", "/api/v1/vendor-products/reviews/{reviewId}/reply", WmpcClient.of("reviewId", reviewId), Map.of(), body);
    }

    /** POST /api/v1/vendor-products/seo/suggest · operationId: vendorProduct_seoSuggest · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object vendorProduct_seoSuggest(String body)
    {
        return client.request("POST", "/api/v1/vendor-products/seo/suggest", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/vendor-products/stats · operationId: vendorProduct_stats · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object vendorProduct_stats()
    {
        return client.request("GET", "/api/v1/vendor-products/stats", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/vendor-products/sync · operationId: vendorProduct_startSync · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object vendorProduct_startSync(String body)
    {
        return client.request("POST", "/api/v1/vendor-products/sync", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/vendor-products/variations/combinations · operationId: vendorProduct_variationCombinations · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object vendorProduct_variationCombinations(String body)
    {
        return client.request("POST", "/api/v1/vendor-products/variations/combinations", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/vendor-products/warehouses · operationId: vendorProduct_listWarehouses · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object vendorProduct_listWarehouses()
    {
        return client.request("GET", "/api/v1/vendor-products/warehouses", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/vendor-products/warehouses · operationId: vendorProduct_createWarehouse · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object vendorProduct_createWarehouse(String body)
    {
        return client.request("POST", "/api/v1/vendor-products/warehouses", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/vendor-products/warehouses/stock · operationId: vendorProduct_warehouseStock · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object vendorProduct_warehouseStock()
    {
        return client.request("GET", "/api/v1/vendor-products/warehouses/stock", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/vendor-products/warehouses/stock · operationId: vendorProduct_upsertWarehouseStock · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object vendorProduct_upsertWarehouseStock(String body)
    {
        return client.request("POST", "/api/v1/vendor-products/warehouses/stock", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/vendor-products/warehouses/transfers · operationId: vendorProduct_listTransfers · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object vendorProduct_listTransfers()
    {
        return client.request("GET", "/api/v1/vendor-products/warehouses/transfers", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/vendor-products/warehouses/transfers · operationId: vendorProduct_createTransfer · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object vendorProduct_createTransfer(String body)
    {
        return client.request("POST", "/api/v1/vendor-products/warehouses/transfers", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/vendor-products/warehouses/transfers/{transferId}/complete · operationId: vendorProduct_completeTransfer · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object vendorProduct_completeTransfer(String transferId, String body)
    {
        return client.request("POST", "/api/v1/vendor-products/warehouses/transfers/{transferId}/complete", WmpcClient.of("transferId", transferId), Map.of(), body);
    }

    /** GET /api/v1/vendor-settlements/accounts · operationId: vendorSettlement_listAccounts · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object vendorSettlement_listAccounts()
    {
        return client.request("GET", "/api/v1/vendor-settlements/accounts", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/vendor-settlements/accounts · operationId: vendorSettlement_upsertAccount · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object vendorSettlement_upsertAccount(String body)
    {
        return client.request("POST", "/api/v1/vendor-settlements/accounts", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/vendor-settlements/accounts/pending · operationId: vendorSettlement_listPendingAccounts · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object vendorSettlement_listPendingAccounts()
    {
        return client.request("GET", "/api/v1/vendor-settlements/accounts/pending", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/vendor-settlements/audit · operationId: vendorSettlement_listAudit · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object vendorSettlement_listAudit()
    {
        return client.request("GET", "/api/v1/vendor-settlements/audit", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/vendor-settlements/batches · operationId: vendorSettlement_listBatches · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object vendorSettlement_listBatches()
    {
        return client.request("GET", "/api/v1/vendor-settlements/batches", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/vendor-settlements/batches · operationId: vendorSettlement_createBatch · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object vendorSettlement_createBatch(String body)
    {
        return client.request("POST", "/api/v1/vendor-settlements/batches", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/vendor-settlements/batches/{id}/submit · operationId: vendorSettlement_submitBatch · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object vendorSettlement_submitBatch(String id, String body)
    {
        return client.request("POST", "/api/v1/vendor-settlements/batches/{id}/submit", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/vendor-settlements/daily-job · operationId: vendorSettlement_runDailyJob · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object vendorSettlement_runDailyJob(String body)
    {
        return client.request("POST", "/api/v1/vendor-settlements/daily-job", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/vendor-settlements/dashboard · operationId: vendorSettlement_dashboard · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object vendorSettlement_dashboard()
    {
        return client.request("GET", "/api/v1/vendor-settlements/dashboard", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/vendor-settlements/funds-checks · operationId: vendorSettlement_listFunds · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object vendorSettlement_listFunds()
    {
        return client.request("GET", "/api/v1/vendor-settlements/funds-checks", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/vendor-settlements/funds-checks · operationId: vendorSettlement_recordFunds · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object vendorSettlement_recordFunds(String body)
    {
        return client.request("POST", "/api/v1/vendor-settlements/funds-checks", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/vendor-settlements/rules · operationId: vendorSettlement_listRules · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object vendorSettlement_listRules()
    {
        return client.request("GET", "/api/v1/vendor-settlements/rules", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/vendor-settlements/rules · operationId: vendorSettlement_upsertRule · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object vendorSettlement_upsertRule(String body)
    {
        return client.request("POST", "/api/v1/vendor-settlements/rules", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/vendor-settlements/settlements · operationId: vendorSettlement_listSettlements · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object vendorSettlement_listSettlements()
    {
        return client.request("GET", "/api/v1/vendor-settlements/settlements", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/vendor-settlements/settlements · operationId: vendorSettlement_createSettlement · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object vendorSettlement_createSettlement(String body)
    {
        return client.request("POST", "/api/v1/vendor-settlements/settlements", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/vendor-settlements/settlements/{id}/approve · operationId: vendorSettlement_approveSettlement · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object vendorSettlement_approveSettlement(String id, String body)
    {
        return client.request("POST", "/api/v1/vendor-settlements/settlements/{id}/approve", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/vendor-settlements/settlements/{id}/eligibility · operationId: vendorSettlement_checkEligibility · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object vendorSettlement_checkEligibility(String id, String body)
    {
        return client.request("POST", "/api/v1/vendor-settlements/settlements/{id}/eligibility", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/vendor-settlements/settlements/{id}/hold · operationId: vendorSettlement_holdSettlement · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object vendorSettlement_holdSettlement(String id, String body)
    {
        return client.request("POST", "/api/v1/vendor-settlements/settlements/{id}/hold", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/vendor-settlements/settlements/{id}/release · operationId: vendorSettlement_releaseSettlement · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object vendorSettlement_releaseSettlement(String id, String body)
    {
        return client.request("POST", "/api/v1/vendor-settlements/settlements/{id}/release", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/vendor-settlements/settlements/{id}/transfer · operationId: vendorSettlement_createTransfer · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object vendorSettlement_createTransfer(String id, String body)
    {
        return client.request("POST", "/api/v1/vendor-settlements/settlements/{id}/transfer", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/vendor-settlements/transfers · operationId: vendorSettlement_listTransfers · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object vendorSettlement_listTransfers()
    {
        return client.request("GET", "/api/v1/vendor-settlements/transfers", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/vendor-settlements/transfers/{id}/complete · operationId: vendorSettlement_completeTransfer · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object vendorSettlement_completeTransfer(String id, String body)
    {
        return client.request("POST", "/api/v1/vendor-settlements/transfers/{id}/complete", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/vendor-settlements/transfers/{id}/fail · operationId: vendorSettlement_failTransfer · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object vendorSettlement_failTransfer(String id, String body)
    {
        return client.request("POST", "/api/v1/vendor-settlements/transfers/{id}/fail", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/vendor-settlements/transfers/{id}/submit · operationId: vendorSettlement_submitTransfer · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object vendorSettlement_submitTransfer(String id, String body)
    {
        return client.request("POST", "/api/v1/vendor-settlements/transfers/{id}/submit", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/vendor-sla/me · operationId: vendorSla_getMySlaScore · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object vendorSla_getMySlaScore()
    {
        return client.request("GET", "/api/v1/vendor-sla/me", Map.of(), Map.of(), null);
    }

    /** PUT /api/v1/vendor-sla/me/config · operationId: vendorSla_updateMySlaConfig · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object vendorSla_updateMySlaConfig(String body)
    {
        return client.request("PUT", "/api/v1/vendor-sla/me/config", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/vendor-sla/vendors/{vendorId} · operationId: vendorSla_getVendorSlaScore · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object vendorSla_getVendorSlaScore(String vendorId)
    {
        return client.request("GET", "/api/v1/vendor-sla/vendors/{vendorId}", WmpcClient.of("vendorId", vendorId), Map.of(), null);
    }

    /** GET /api/v1/vendor-success/benchmark · operationId: vendorSuccess_benchmark · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object vendorSuccess_benchmark()
    {
        return client.request("GET", "/api/v1/vendor-success/benchmark", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/vendor-success/coach · operationId: vendorSuccess_coach · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object vendorSuccess_coach()
    {
        return client.request("GET", "/api/v1/vendor-success/coach", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/vendor-success/health-score · operationId: vendorSuccess_healthScore · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object vendorSuccess_healthScore()
    {
        return client.request("GET", "/api/v1/vendor-success/health-score", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/vendor-success/performance · operationId: vendorSuccess_performance · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object vendorSuccess_performance()
    {
        return client.request("GET", "/api/v1/vendor-success/performance", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/vendor-success/performance · operationId: vendorSuccess_record · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object vendorSuccess_record(String body)
    {
        return client.request("POST", "/api/v1/vendor-success/performance", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/vendor/delivery/exceptions/{exceptionId}/resolve · operationId: vendorDelivery_resolveException · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object vendorDelivery_resolveException(String exceptionId, String body)
    {
        return client.request("POST", "/api/v1/vendor/delivery/exceptions/{exceptionId}/resolve", WmpcClient.of("exceptionId", exceptionId), Map.of(), body);
    }

    /** GET /api/v1/vendor/delivery/orders · operationId: vendorDelivery_listFulfilments · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object vendorDelivery_listFulfilments()
    {
        return client.request("GET", "/api/v1/vendor/delivery/orders", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/vendor/delivery/orders/{groupId}/accept · operationId: vendorDelivery_acceptOrder · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object vendorDelivery_acceptOrder(String groupId, String body)
    {
        return client.request("POST", "/api/v1/vendor/delivery/orders/{groupId}/accept", WmpcClient.of("groupId", groupId), Map.of(), body);
    }

    /** POST /api/v1/vendor/delivery/orders/{groupId}/dispatch · operationId: vendorDelivery_dispatch · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object vendorDelivery_dispatch(String groupId, String body)
    {
        return client.request("POST", "/api/v1/vendor/delivery/orders/{groupId}/dispatch", WmpcClient.of("groupId", groupId), Map.of(), body);
    }

    /** POST /api/v1/vendor/delivery/orders/{groupId}/prepared · operationId: vendorDelivery_markPrepared · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object vendorDelivery_markPrepared(String groupId, String body)
    {
        return client.request("POST", "/api/v1/vendor/delivery/orders/{groupId}/prepared", WmpcClient.of("groupId", groupId), Map.of(), body);
    }

    /** POST /api/v1/vendor/delivery/orders/{groupId}/ready · operationId: vendorDelivery_markReady · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object vendorDelivery_markReady(String groupId, String body)
    {
        return client.request("POST", "/api/v1/vendor/delivery/orders/{groupId}/ready", WmpcClient.of("groupId", groupId), Map.of(), body);
    }

    /** POST /api/v1/vendor/delivery/orders/{groupId}/reject · operationId: vendorDelivery_rejectOrder · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object vendorDelivery_rejectOrder(String groupId, String body)
    {
        return client.request("POST", "/api/v1/vendor/delivery/orders/{groupId}/reject", WmpcClient.of("groupId", groupId), Map.of(), body);
    }

    /** GET /api/v1/vendor/delivery/orders/{orderId}/tracking · operationId: vendorDelivery_orderTracking · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object vendorDelivery_orderTracking(String orderId)
    {
        return client.request("GET", "/api/v1/vendor/delivery/orders/{orderId}/tracking", WmpcClient.of("orderId", orderId), Map.of(), null);
    }

    /** GET /api/v1/vendor/delivery/performance · operationId: vendorDelivery_performance · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object vendorDelivery_performance()
    {
        return client.request("GET", "/api/v1/vendor/delivery/performance", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/vendor/delivery/returns · operationId: vendorDelivery_listReturns · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object vendorDelivery_listReturns()
    {
        return client.request("GET", "/api/v1/vendor/delivery/returns", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/vendor/delivery/returns/{returnId}/arrange · operationId: vendorDelivery_arrangeReturn · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object vendorDelivery_arrangeReturn(String returnId, String body)
    {
        return client.request("POST", "/api/v1/vendor/delivery/returns/{returnId}/arrange", WmpcClient.of("returnId", returnId), Map.of(), body);
    }

    /** POST /api/v1/vendor/delivery/returns/{returnId}/inspect · operationId: vendorDelivery_inspectReturn · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object vendorDelivery_inspectReturn(String returnId, String body)
    {
        return client.request("POST", "/api/v1/vendor/delivery/returns/{returnId}/inspect", WmpcClient.of("returnId", returnId), Map.of(), body);
    }

    /** POST /api/v1/vendor/delivery/returns/{returnId}/receive · operationId: vendorDelivery_receiveReturn · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object vendorDelivery_receiveReturn(String returnId, String body)
    {
        return client.request("POST", "/api/v1/vendor/delivery/returns/{returnId}/receive", WmpcClient.of("returnId", returnId), Map.of(), body);
    }

    /** GET /api/v1/vendor/delivery/shipments/{shipmentId} · operationId: vendorDelivery_shipmentDetail · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object vendorDelivery_shipmentDetail(String shipmentId)
    {
        return client.request("GET", "/api/v1/vendor/delivery/shipments/{shipmentId}", WmpcClient.of("shipmentId", shipmentId), Map.of(), null);
    }

    /** POST /api/v1/vendor/delivery/shipments/{shipmentId}/cancel · operationId: vendorDelivery_cancelShipment · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object vendorDelivery_cancelShipment(String shipmentId, String body)
    {
        return client.request("POST", "/api/v1/vendor/delivery/shipments/{shipmentId}/cancel", WmpcClient.of("shipmentId", shipmentId), Map.of(), body);
    }

    /** POST /api/v1/vendor/delivery/shipments/{shipmentId}/exceptions · operationId: vendorDelivery_raiseException · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object vendorDelivery_raiseException(String shipmentId, String body)
    {
        return client.request("POST", "/api/v1/vendor/delivery/shipments/{shipmentId}/exceptions", WmpcClient.of("shipmentId", shipmentId), Map.of(), body);
    }

    /** GET /api/v1/vendor/delivery/shipments/{shipmentId}/label · operationId: vendorDelivery_label · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object vendorDelivery_label(String shipmentId)
    {
        return client.request("GET", "/api/v1/vendor/delivery/shipments/{shipmentId}/label", WmpcClient.of("shipmentId", shipmentId), Map.of(), null);
    }

    /** POST /api/v1/vendor/delivery/shipments/{shipmentId}/waybill · operationId: vendorDelivery_recordWaybill · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object vendorDelivery_recordWaybill(String shipmentId, String body)
    {
        return client.request("POST", "/api/v1/vendor/delivery/shipments/{shipmentId}/waybill", WmpcClient.of("shipmentId", shipmentId), Map.of(), body);
    }

    /** GET /api/v1/vendor/delivery/track/{trackingNumber} · operationId: vendorDelivery_trackByNumber · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object vendorDelivery_trackByNumber(String trackingNumber)
    {
        return client.request("GET", "/api/v1/vendor/delivery/track/{trackingNumber}", WmpcClient.of("trackingNumber", trackingNumber), Map.of(), null);
    }

    /** GET /api/v1/visitor-intelligence/analytics · operationId: visitorIntelligence_analyticsSummary · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object visitorIntelligence_analyticsSummary()
    {
        return client.request("GET", "/api/v1/visitor-intelligence/analytics", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/visitor-intelligence/config · operationId: visitorIntelligence_getConfig · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object visitorIntelligence_getConfig()
    {
        return client.request("GET", "/api/v1/visitor-intelligence/config", Map.of(), Map.of(), null);
    }

    /** PUT /api/v1/visitor-intelligence/config · operationId: visitorIntelligence_updateConfig · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object visitorIntelligence_updateConfig(String body)
    {
        return client.request("PUT", "/api/v1/visitor-intelligence/config", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/visitor-intelligence/map · operationId: visitorIntelligence_liveMap · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object visitorIntelligence_liveMap()
    {
        return client.request("GET", "/api/v1/visitor-intelligence/map", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/visitor-intelligence/online · operationId: visitorIntelligence_online · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object visitorIntelligence_online()
    {
        return client.request("GET", "/api/v1/visitor-intelligence/online", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/visitor-intelligence/realtime/stream · operationId: visitorIntelligence_realtimeStream · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object visitorIntelligence_realtimeStream()
    {
        return client.request("GET", "/api/v1/visitor-intelligence/realtime/stream", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/visitor-intelligence/reports · operationId: visitorIntelligence_reports · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object visitorIntelligence_reports()
    {
        return client.request("GET", "/api/v1/visitor-intelligence/reports", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/visitor-intelligence/session/end · operationId: visitorIntelligence_endSession · public endpoint (no bearer token required) */
    public Object visitorIntelligence_endSession(String body)
    {
        return client.request("POST", "/api/v1/visitor-intelligence/session/end", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/visitor-intelligence/track · operationId: visitorIntelligence_track · public endpoint (no bearer token required) */
    public Object visitorIntelligence_track(String body)
    {
        return client.request("POST", "/api/v1/visitor-intelligence/track", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/visitor-intelligence/traffic-sources · operationId: visitorIntelligence_trafficSources · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object visitorIntelligence_trafficSources()
    {
        return client.request("GET", "/api/v1/visitor-intelligence/traffic-sources", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/voice/calls · operationId: voiceCall_listMyCalls · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object voiceCall_listMyCalls()
    {
        return client.request("GET", "/api/v1/voice/calls", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/voice/calls · operationId: voiceCall_initiateCall · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object voiceCall_initiateCall(String body)
    {
        return client.request("POST", "/api/v1/voice/calls", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/voice/calls/{id} · operationId: voiceCall_getCall · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object voiceCall_getCall(String id)
    {
        return client.request("GET", "/api/v1/voice/calls/{id}", WmpcClient.of("id", id), Map.of(), null);
    }

    /** POST /api/v1/voice/calls/{id}/accept · operationId: voiceCall_acceptCall · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object voiceCall_acceptCall(String id, String body)
    {
        return client.request("POST", "/api/v1/voice/calls/{id}/accept", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/voice/calls/{id}/answer · operationId: voiceCall_relaySignal_2 · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object voiceCall_relaySignal_2(String id, String body)
    {
        return client.request("POST", "/api/v1/voice/calls/{id}/answer", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/voice/calls/{id}/end · operationId: voiceCall_endCall · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object voiceCall_endCall(String id, String body)
    {
        return client.request("POST", "/api/v1/voice/calls/{id}/end", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/voice/calls/{id}/ice · operationId: voiceCall_relaySignal_3 · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object voiceCall_relaySignal_3(String id, String body)
    {
        return client.request("POST", "/api/v1/voice/calls/{id}/ice", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/voice/calls/{id}/offer · operationId: voiceCall_relaySignal · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object voiceCall_relaySignal(String id, String body)
    {
        return client.request("POST", "/api/v1/voice/calls/{id}/offer", WmpcClient.of("id", id), Map.of(), body);
    }

    /** POST /api/v1/voice/calls/{id}/reject · operationId: voiceCall_rejectCall · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object voiceCall_rejectCall(String id, String body)
    {
        return client.request("POST", "/api/v1/voice/calls/{id}/reject", WmpcClient.of("id", id), Map.of(), body);
    }

    /** GET /api/v1/wallet · operationId: wallet_getMyWallet · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object wallet_getMyWallet()
    {
        return client.request("GET", "/api/v1/wallet", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/wallet/{userId} · operationId: wallet_getUserWallet · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object wallet_getUserWallet(String userId)
    {
        return client.request("GET", "/api/v1/wallet/{userId}", WmpcClient.of("userId", userId), Map.of(), null);
    }

    /** POST /api/v1/wallet/{userId}/freeze · operationId: wallet_freezeWallet · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object wallet_freezeWallet(String userId, String body)
    {
        return client.request("POST", "/api/v1/wallet/{userId}/freeze", WmpcClient.of("userId", userId), Map.of(), body);
    }

    /** GET /api/v1/wallet/{userId}/reconcile · operationId: wallet_reconcileUserWallet · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object wallet_reconcileUserWallet(String userId)
    {
        return client.request("GET", "/api/v1/wallet/{userId}/reconcile", WmpcClient.of("userId", userId), Map.of(), null);
    }

    /** POST /api/v1/wallet/{userId}/unfreeze · operationId: wallet_unfreezeWallet · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object wallet_unfreezeWallet(String userId, String body)
    {
        return client.request("POST", "/api/v1/wallet/{userId}/unfreeze", WmpcClient.of("userId", userId), Map.of(), body);
    }

    /** POST /api/v1/wallet/fund · operationId: wallet_fundMyWallet · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object wallet_fundMyWallet(String body)
    {
        return client.request("POST", "/api/v1/wallet/fund", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/wallet/redeem-gift-card · operationId: wallet_redeemGiftCard · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object wallet_redeemGiftCard(String body)
    {
        return client.request("POST", "/api/v1/wallet/redeem-gift-card", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/wallet/stats · operationId: wallet_getWalletStats · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object wallet_getWalletStats()
    {
        return client.request("GET", "/api/v1/wallet/stats", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/wallet/transactions · operationId: wallet_getTransactions · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object wallet_getTransactions()
    {
        return client.request("GET", "/api/v1/wallet/transactions", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/wallet/withdraw · operationId: wallet_withdraw · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object wallet_withdraw(String body)
    {
        return client.request("POST", "/api/v1/wallet/withdraw", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/webhooks/delivery/{providerCode} · operationId: deliveryWebhook_receiveWebhook · public endpoint (no bearer token required) */
    public Object deliveryWebhook_receiveWebhook(String providerCode, String body)
    {
        return client.request("POST", "/api/v1/webhooks/delivery/{providerCode}", WmpcClient.of("providerCode", providerCode), Map.of(), body);
    }

    /** GET /api/v1/whatsapp/admin/analytics · operationId: whatsApp_analytics · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object whatsApp_analytics()
    {
        return client.request("GET", "/api/v1/whatsapp/admin/analytics", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/whatsapp/admin/config · operationId: whatsApp_getConfig · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object whatsApp_getConfig()
    {
        return client.request("GET", "/api/v1/whatsapp/admin/config", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/whatsapp/admin/config · operationId: whatsApp_updateConfig · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object whatsApp_updateConfig(String body)
    {
        return client.request("POST", "/api/v1/whatsapp/admin/config", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/whatsapp/admin/health · operationId: whatsApp_health · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object whatsApp_health()
    {
        return client.request("GET", "/api/v1/whatsapp/admin/health", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/whatsapp/admin/usage · operationId: whatsApp_usage · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object whatsApp_usage()
    {
        return client.request("GET", "/api/v1/whatsapp/admin/usage", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/whatsapp/checkout/resume · operationId: whatsApp_resumeCheckout · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object whatsApp_resumeCheckout(String body)
    {
        return client.request("POST", "/api/v1/whatsapp/checkout/resume", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/whatsapp/webhook · operationId: whatsApp_webhookVerify · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object whatsApp_webhookVerify()
    {
        return client.request("GET", "/api/v1/whatsapp/webhook", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/whatsapp/webhook · operationId: whatsApp_webhookEvent · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object whatsApp_webhookEvent(String body)
    {
        return client.request("POST", "/api/v1/whatsapp/webhook", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/wishlist · operationId: wishlist_getMyWishlist · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object wishlist_getMyWishlist()
    {
        return client.request("GET", "/api/v1/wishlist", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/wishlist · operationId: wishlist_addToWishlist · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object wishlist_addToWishlist(String body)
    {
        return client.request("POST", "/api/v1/wishlist", Map.of(), Map.of(), body);
    }

    /** DELETE /api/v1/wishlist/{productId} · operationId: wishlist_removeFromWishlist · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object wishlist_removeFromWishlist(String productId)
    {
        return client.request("DELETE", "/api/v1/wishlist/{productId}", WmpcClient.of("productId", productId), Map.of(), null);
    }

    /** GET /api/v1/wishlist/{productId}/status · operationId: wishlist_isInWishlist · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object wishlist_isInWishlist(String productId)
    {
        return client.request("GET", "/api/v1/wishlist/{productId}/status", WmpcClient.of("productId", productId), Map.of(), null);
    }

    /** POST /api/v1/wishlist/alerts · operationId: wishlist_upsertAlert · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object wishlist_upsertAlert(String body)
    {
        return client.request("POST", "/api/v1/wishlist/alerts", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/wishlist/alerts/{productId} · operationId: wishlist_getAlertStatus · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object wishlist_getAlertStatus(String productId)
    {
        return client.request("GET", "/api/v1/wishlist/alerts/{productId}", WmpcClient.of("productId", productId), Map.of(), null);
    }

    /** DELETE /api/v1/wishlist/alerts/{productId} · operationId: wishlist_disableAlert · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object wishlist_disableAlert(String productId)
    {
        return client.request("DELETE", "/api/v1/wishlist/alerts/{productId}", WmpcClient.of("productId", productId), Map.of(), null);
    }

    /** POST /api/v1/wishlist/items/move · operationId: wishlist_moveItem · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object wishlist_moveItem(String body)
    {
        return client.request("POST", "/api/v1/wishlist/items/move", Map.of(), Map.of(), body);
    }

    /** POST /api/v1/wishlist/lists · operationId: wishlist_createList · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object wishlist_createList(String body)
    {
        return client.request("POST", "/api/v1/wishlist/lists", Map.of(), Map.of(), body);
    }

    /** PATCH /api/v1/wishlist/lists/{listId} · operationId: wishlist_renameList · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object wishlist_renameList(String listId, String body)
    {
        return client.request("PATCH", "/api/v1/wishlist/lists/{listId}", WmpcClient.of("listId", listId), Map.of(), body);
    }

    /** DELETE /api/v1/wishlist/lists/{listId} · operationId: wishlist_deleteList · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object wishlist_deleteList(String listId)
    {
        return client.request("DELETE", "/api/v1/wishlist/lists/{listId}", WmpcClient.of("listId", listId), Map.of(), null);
    }

    /** POST /api/v1/wishlist/lists/{listId}/share · operationId: wishlist_shareList · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object wishlist_shareList(String listId, String body)
    {
        return client.request("POST", "/api/v1/wishlist/lists/{listId}/share", WmpcClient.of("listId", listId), Map.of(), body);
    }

    /** GET /api/v1/wishlist/lists/mine · operationId: wishlist_myLists · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object wishlist_myLists()
    {
        return client.request("GET", "/api/v1/wishlist/lists/mine", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/wishlist/price-drops · operationId: wishlist_priceDrops · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object wishlist_priceDrops()
    {
        return client.request("GET", "/api/v1/wishlist/price-drops", Map.of(), Map.of(), null);
    }

    /** GET /api/v1/wishlist/shared/{token} · operationId: wishlist_getSharedList · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object wishlist_getSharedList(String token)
    {
        return client.request("GET", "/api/v1/wishlist/shared/{token}", WmpcClient.of("token", token), Map.of(), null);
    }

    /** GET /api/v1/workflows · operationId: workflow_list · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object workflow_list()
    {
        return client.request("GET", "/api/v1/workflows", Map.of(), Map.of(), null);
    }

    /** POST /api/v1/workflows · operationId: workflow_create · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object workflow_create(String body)
    {
        return client.request("POST", "/api/v1/workflows", Map.of(), Map.of(), body);
    }

    /** GET /api/v1/workflows/runs · operationId: workflow_runs · requires bearer JWT (tenant scoping server-side via RLS) */
    public Object workflow_runs()
    {
        return client.request("GET", "/api/v1/workflows/runs", Map.of(), Map.of(), null);
    }

}