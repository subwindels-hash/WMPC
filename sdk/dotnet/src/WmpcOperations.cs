// GENERATED FILE — DO NOT EDIT BY HAND.
// Regenerate with:   npm --prefix backend run sdk:generate
// Verify in CI with: npm --prefix backend run sdk:check
// 
// Derived from backend/docs/windels-platform.openapi.yaml (itself derived
// from the Express router tree). One method per REST operation, named from
// its operationId. Operations whose OpenAPI shapes are untyped
// (x-schema-derived: false) accept/return untyped values.

using System;
using System.Collections.Generic;
using System.Threading.Tasks;

namespace Windels.Wmpc;

public sealed class WmpcOperations
{
    private readonly WmpcClient _client;

    public WmpcOperations(WmpcClient client)
    {
        _client = client;
    }

    /// <summary>GET /api/v1/ab-tests · operationId: abTest_get_ · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AbTestGet() =>
        _client.Request("GET", "/api/v1/ab-tests");

    /// <summary>POST /api/v1/ab-tests · operationId: abTest_post_ · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AbTestPost(object? body) =>
        _client.Request("POST", "/api/v1/ab-tests", body: body);

    /// <summary>GET /api/v1/ab-tests/{id} · operationId: abTest_get_id · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AbTestGetId(string id) =>
        _client.Request("GET", "/api/v1/ab-tests/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>PATCH /api/v1/ab-tests/{id} · operationId: abTest_patch_id · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AbTestPatchId(string id, object? body) =>
        _client.Request("PATCH", "/api/v1/ab-tests/{id}", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>DELETE /api/v1/ab-tests/{id} · operationId: abTest_delete_id · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AbTestDeleteId(string id) =>
        _client.Request("DELETE", "/api/v1/ab-tests/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>GET /api/v1/accessibility-compliance · operationId: accessibilityCompliance_get_ · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AccessibilityComplianceGet() =>
        _client.Request("GET", "/api/v1/accessibility-compliance");

    /// <summary>POST /api/v1/accessibility-compliance · operationId: accessibilityCompliance_post_ · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AccessibilityCompliancePost(object? body) =>
        _client.Request("POST", "/api/v1/accessibility-compliance", body: body);

    /// <summary>GET /api/v1/accessibility-compliance/{id} · operationId: accessibilityCompliance_get_id · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AccessibilityComplianceGetId(string id) =>
        _client.Request("GET", "/api/v1/accessibility-compliance/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>PATCH /api/v1/accessibility-compliance/{id} · operationId: accessibilityCompliance_patch_id · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AccessibilityCompliancePatchId(string id, object? body) =>
        _client.Request("PATCH", "/api/v1/accessibility-compliance/{id}", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>DELETE /api/v1/accessibility-compliance/{id} · operationId: accessibilityCompliance_delete_id · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AccessibilityComplianceDeleteId(string id) =>
        _client.Request("DELETE", "/api/v1/accessibility-compliance/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>GET /api/v1/accessibility/audits · operationId: accessibilityFramework_listAudits · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AccessibilityFrameworkListAudits() =>
        _client.Request("GET", "/api/v1/accessibility/audits");

    /// <summary>POST /api/v1/accessibility/audits · operationId: accessibilityFramework_createAudit · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AccessibilityFrameworkCreateAudit(object? body) =>
        _client.Request("POST", "/api/v1/accessibility/audits", body: body);

    /// <summary>GET /api/v1/account-security/me · operationId: accountSecurity_myIdentity · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AccountSecurityMyIdentity() =>
        _client.Request("GET", "/api/v1/account-security/me");

    /// <summary>GET /api/v1/account-security/payout-destinations · operationId: accountSecurity_myDestinationChanges · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AccountSecurityMyDestinationChanges() =>
        _client.Request("GET", "/api/v1/account-security/payout-destinations");

    /// <summary>GET /api/v1/account-security/payout-destinations/{changeUid} · operationId: accountSecurity_myDestinationChange · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AccountSecurityMyDestinationChange(string changeUid) =>
        _client.Request("GET", "/api/v1/account-security/payout-destinations/{changeUid}", new Dictionary<string, object?> { ["changeUid"] = changeUid });

    /// <summary>POST /api/v1/account-security/payout-destinations/{changeUid}/verify-identity · operationId: accountSecurity_verifyDestinationIdentity · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AccountSecurityVerifyDestinationIdentity(string changeUid, object? body) =>
        _client.Request("POST", "/api/v1/account-security/payout-destinations/{changeUid}/verify-identity", new Dictionary<string, object?> { ["changeUid"] = changeUid }, body: body);

    /// <summary>POST /api/v1/account-security/payout-destinations/{changeUid}/verify-ownership · operationId: accountSecurity_verifyDestinationOwnership · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AccountSecurityVerifyDestinationOwnership(string changeUid, object? body) =>
        _client.Request("POST", "/api/v1/account-security/payout-destinations/{changeUid}/verify-ownership", new Dictionary<string, object?> { ["changeUid"] = changeUid }, body: body);

    /// <summary>GET /api/v1/account-security/pin · operationId: accountSecurity_myPinStatus · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AccountSecurityMyPinStatus() =>
        _client.Request("GET", "/api/v1/account-security/pin");

    /// <summary>POST /api/v1/account-security/pin/reveal · operationId: accountSecurity_revealMyPin · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AccountSecurityRevealMyPin(object? body) =>
        _client.Request("POST", "/api/v1/account-security/pin/reveal", body: body);

    /// <summary>POST /api/v1/account-security/pin/verify · operationId: accountSecurity_verifyMyPin · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AccountSecurityVerifyMyPin(object? body) =>
        _client.Request("POST", "/api/v1/account-security/pin/verify", body: body);

    /// <summary>GET /api/v1/account-security/previous-payout-account · operationId: accountSecurity_myPreviousPayoutAccount · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AccountSecurityMyPreviousPayoutAccount() =>
        _client.Request("GET", "/api/v1/account-security/previous-payout-account");

    /// <summary>POST /api/v1/account-security/previous-payout-account/verify · operationId: accountSecurity_verifyMyPreviousPayoutAccount · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AccountSecurityVerifyMyPreviousPayoutAccount(object? body) =>
        _client.Request("POST", "/api/v1/account-security/previous-payout-account/verify", body: body);

    /// <summary>GET /api/v1/account-security/status · operationId: accountSecurity_mySecurityStatus · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AccountSecurityMySecurityStatus() =>
        _client.Request("GET", "/api/v1/account-security/status");

    /// <summary>POST /api/v1/account-security/step-up · operationId: accountSecurity_issueStepUp · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AccountSecurityIssueStepUp(object? body) =>
        _client.Request("POST", "/api/v1/account-security/step-up", body: body);

    /// <summary>POST /api/v1/account-security/username · operationId: accountSecurity_changeMyUsername · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AccountSecurityChangeMyUsername(object? body) =>
        _client.Request("POST", "/api/v1/account-security/username", body: body);

    /// <summary>GET /api/v1/admin-products · operationId: adminProduct_list · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminProductList() =>
        _client.Request("GET", "/api/v1/admin-products");

    /// <summary>GET /api/v1/admin-products/{id} · operationId: adminProduct_detail · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminProductDetail(string id) =>
        _client.Request("GET", "/api/v1/admin-products/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>PUT /api/v1/admin-products/{id} · operationId: adminProduct_saveProduct · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminProductSaveProduct(string id, object? body) =>
        _client.Request("PUT", "/api/v1/admin-products/{id}", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/admin-products/{id}/moderate · operationId: adminProduct_moderate · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminProductModerate(string id, object? body) =>
        _client.Request("POST", "/api/v1/admin-products/{id}/moderate", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/admin-products/{id}/replace-demo-vendor · operationId: adminProduct_replaceDemoVendor · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminProductReplaceDemoVendor(string id, object? body) =>
        _client.Request("POST", "/api/v1/admin-products/{id}/replace-demo-vendor", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/admin-products/categories/{categoryId}/attributes · operationId: adminProduct_listAttributes · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminProductListAttributes(string categoryId) =>
        _client.Request("GET", "/api/v1/admin-products/categories/{categoryId}/attributes", new Dictionary<string, object?> { ["categoryId"] = categoryId });

    /// <summary>POST /api/v1/admin-products/categories/attributes · operationId: adminProduct_upsertAttribute · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminProductUpsertAttribute(object? body) =>
        _client.Request("POST", "/api/v1/admin-products/categories/attributes", body: body);

    /// <summary>DELETE /api/v1/admin-products/categories/attributes/{id} · operationId: adminProduct_deleteAttribute · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminProductDeleteAttribute(string id) =>
        _client.Request("DELETE", "/api/v1/admin-products/categories/attributes/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>GET /api/v1/admin-products/limits · operationId: adminProduct_getLimits · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminProductGetLimits() =>
        _client.Request("GET", "/api/v1/admin-products/limits");

    /// <summary>PUT /api/v1/admin-products/limits · operationId: adminProduct_updateLimits · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminProductUpdateLimits(object? body) =>
        _client.Request("PUT", "/api/v1/admin-products/limits", body: body);

    /// <summary>GET /api/v1/admin-products/promotions · operationId: adminProduct_listPromotions · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminProductListPromotions() =>
        _client.Request("GET", "/api/v1/admin-products/promotions");

    /// <summary>POST /api/v1/admin-products/promotions/{requestId}/decide · operationId: adminProduct_decidePromotion · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminProductDecidePromotion(string requestId, object? body) =>
        _client.Request("POST", "/api/v1/admin-products/promotions/{requestId}/decide", new Dictionary<string, object?> { ["requestId"] = requestId }, body: body);

    /// <summary>GET /api/v1/admin-products/stats · operationId: adminProduct_stats · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminProductStats() =>
        _client.Request("GET", "/api/v1/admin-products/stats");

    /// <summary>GET /api/v1/admin-products/vendors/{vendorId}/history · operationId: adminProduct_vendorHistory · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminProductVendorHistory(string vendorId) =>
        _client.Request("GET", "/api/v1/admin-products/vendors/{vendorId}/history", new Dictionary<string, object?> { ["vendorId"] = vendorId });

    /// <summary>GET /api/v1/admin/accounts · operationId: admin_listAdmins · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminListAdmins() =>
        _client.Request("GET", "/api/v1/admin/accounts");

    /// <summary>POST /api/v1/admin/accounts · operationId: admin_createAdmin · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminCreateAdmin(object? body) =>
        _client.Request("POST", "/api/v1/admin/accounts", body: body);

    /// <summary>GET /api/v1/admin/api-usage · operationId: admin_getApiUsage · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminGetApiUsage() =>
        _client.Request("GET", "/api/v1/admin/api-usage");

    /// <summary>GET /api/v1/admin/auctions · operationId: auctionAdmin_adminListAuctions · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AuctionAdminAdminListAuctions() =>
        _client.Request("GET", "/api/v1/admin/auctions");

    /// <summary>POST /api/v1/admin/auctions/{id}/cancel · operationId: auctionAdmin_adminCancelAuction · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AuctionAdminAdminCancelAuction(string id, object? body) =>
        _client.Request("POST", "/api/v1/admin/auctions/{id}/cancel", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/admin/auctions/{id}/dispute · operationId: auctionAdmin_adminFlagDispute · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AuctionAdminAdminFlagDispute(string id, object? body) =>
        _client.Request("POST", "/api/v1/admin/auctions/{id}/dispute", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/admin/auctions/{id}/resolve · operationId: auctionAdmin_adminResolveDispute · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AuctionAdminAdminResolveDispute(string id, object? body) =>
        _client.Request("POST", "/api/v1/admin/auctions/{id}/resolve", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/admin/auctions/config · operationId: auctionAdmin_adminGetConfig · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AuctionAdminAdminGetConfig() =>
        _client.Request("GET", "/api/v1/admin/auctions/config");

    /// <summary>PATCH /api/v1/admin/auctions/config · operationId: auctionAdmin_adminUpdateConfig · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AuctionAdminAdminUpdateConfig(object? body) =>
        _client.Request("PATCH", "/api/v1/admin/auctions/config", body: body);

    /// <summary>POST /api/v1/admin/auctions/lifecycle/run · operationId: auctionAdmin_adminRunLifecycle · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AuctionAdminAdminRunLifecycle(object? body) =>
        _client.Request("POST", "/api/v1/admin/auctions/lifecycle/run", body: body);

    /// <summary>GET /api/v1/admin/audit-log · operationId: admin_getAuditLog · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminGetAuditLog() =>
        _client.Request("GET", "/api/v1/admin/audit-log");

    /// <summary>GET /api/v1/admin/audit-log/export.csv · operationId: admin_exportAuditLogCsv · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminExportAuditLogCsv() =>
        _client.Request("GET", "/api/v1/admin/audit-log/export.csv");

    /// <summary>GET /api/v1/admin/auto-delete · operationId: admin_getAutoDeleteSetting · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminGetAutoDeleteSetting() =>
        _client.Request("GET", "/api/v1/admin/auto-delete");

    /// <summary>PUT /api/v1/admin/auto-delete · operationId: admin_setAutoDeleteSetting · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminSetAutoDeleteSetting(object? body) =>
        _client.Request("PUT", "/api/v1/admin/auto-delete", body: body);

    /// <summary>GET /api/v1/admin/automotive/config · operationId: automotiveAdmin_get_config · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AutomotiveAdminGetConfig() =>
        _client.Request("GET", "/api/v1/admin/automotive/config");

    /// <summary>PATCH /api/v1/admin/automotive/config · operationId: automotiveAdmin_patch_config · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AutomotiveAdminPatchConfig(object? body) =>
        _client.Request("PATCH", "/api/v1/admin/automotive/config", body: body);

    /// <summary>POST /api/v1/admin/automotive/documents/{id}/review · operationId: automotiveAdmin_post_documents_id_review · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AutomotiveAdminPostDocumentsIdReview(string id, object? body) =>
        _client.Request("POST", "/api/v1/admin/automotive/documents/{id}/review", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/admin/automotive/orders · operationId: automotiveAdmin_get_orders · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AutomotiveAdminGetOrders() =>
        _client.Request("GET", "/api/v1/admin/automotive/orders");

    /// <summary>POST /api/v1/admin/automotive/orders/{id}/resolve · operationId: automotiveAdmin_post_orders_id_resolve · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AutomotiveAdminPostOrdersIdResolve(string id, object? body) =>
        _client.Request("POST", "/api/v1/admin/automotive/orders/{id}/resolve", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/admin/automotive/overview · operationId: automotiveAdmin_get_overview · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AutomotiveAdminGetOverview() =>
        _client.Request("GET", "/api/v1/admin/automotive/overview");

    /// <summary>POST /api/v1/admin/automotive/reports/{id}/resolve · operationId: automotiveAdmin_post_reports_id_resolve · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AutomotiveAdminPostReportsIdResolve(string id, object? body) =>
        _client.Request("POST", "/api/v1/admin/automotive/reports/{id}/resolve", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/admin/automotive/reviews/{id}/moderate · operationId: automotiveAdmin_post_reviews_id_moderate · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AutomotiveAdminPostReviewsIdModerate(string id, object? body) =>
        _client.Request("POST", "/api/v1/admin/automotive/reviews/{id}/moderate", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/admin/automotive/sellers/{id}/review · operationId: automotiveAdmin_post_sellers_id_review · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AutomotiveAdminPostSellersIdReview(string id, object? body) =>
        _client.Request("POST", "/api/v1/admin/automotive/sellers/{id}/review", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/admin/automotive/vehicles/{id}/moderate · operationId: automotiveAdmin_post_vehicles_id_moderate · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AutomotiveAdminPostVehiclesIdModerate(string id, object? body) =>
        _client.Request("POST", "/api/v1/admin/automotive/vehicles/{id}/moderate", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/admin/delivery/audit · operationId: adminDelivery_auditTrail · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminDeliveryAuditTrail() =>
        _client.Request("GET", "/api/v1/admin/delivery/audit");

    /// <summary>GET /api/v1/admin/delivery/billing · operationId: adminDelivery_listBilling · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminDeliveryListBilling() =>
        _client.Request("GET", "/api/v1/admin/delivery/billing");

    /// <summary>POST /api/v1/admin/delivery/billing/{billingId}/reconcile · operationId: adminDelivery_reconcileBilling · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminDeliveryReconcileBilling(string billingId, object? body) =>
        _client.Request("POST", "/api/v1/admin/delivery/billing/{billingId}/reconcile", new Dictionary<string, object?> { ["billingId"] = billingId }, body: body);

    /// <summary>POST /api/v1/admin/delivery/billing/invoices · operationId: adminDelivery_recordInvoice · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminDeliveryRecordInvoice(object? body) =>
        _client.Request("POST", "/api/v1/admin/delivery/billing/invoices", body: body);

    /// <summary>GET /api/v1/admin/delivery/dashboard · operationId: adminDelivery_dashboard · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminDeliveryDashboard() =>
        _client.Request("GET", "/api/v1/admin/delivery/dashboard");

    /// <summary>GET /api/v1/admin/delivery/exceptions · operationId: adminDelivery_listShipments_2 · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminDeliveryListShipments_2() =>
        _client.Request("GET", "/api/v1/admin/delivery/exceptions");

    /// <summary>POST /api/v1/admin/delivery/exceptions/{exceptionId}/resolve · operationId: adminDelivery_resolveException · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminDeliveryResolveException(string exceptionId, object? body) =>
        _client.Request("POST", "/api/v1/admin/delivery/exceptions/{exceptionId}/resolve", new Dictionary<string, object?> { ["exceptionId"] = exceptionId }, body: body);

    /// <summary>GET /api/v1/admin/delivery/pickup-locations · operationId: adminDelivery_listPickupLocations · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminDeliveryListPickupLocations() =>
        _client.Request("GET", "/api/v1/admin/delivery/pickup-locations");

    /// <summary>POST /api/v1/admin/delivery/pickup-locations · operationId: adminDelivery_createPickupLocation · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminDeliveryCreatePickupLocation(object? body) =>
        _client.Request("POST", "/api/v1/admin/delivery/pickup-locations", body: body);

    /// <summary>POST /api/v1/admin/delivery/pickup-locations/{locationId}/suspend · operationId: adminDelivery_suspendPickupLocation · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminDeliverySuspendPickupLocation(string locationId, object? body) =>
        _client.Request("POST", "/api/v1/admin/delivery/pickup-locations/{locationId}/suspend", new Dictionary<string, object?> { ["locationId"] = locationId }, body: body);

    /// <summary>POST /api/v1/admin/delivery/pickup-locations/{locationId}/verify · operationId: adminDelivery_verifyPickupLocation · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminDeliveryVerifyPickupLocation(string locationId, object? body) =>
        _client.Request("POST", "/api/v1/admin/delivery/pickup-locations/{locationId}/verify", new Dictionary<string, object?> { ["locationId"] = locationId }, body: body);

    /// <summary>GET /api/v1/admin/delivery/policy · operationId: adminDelivery_getPolicy · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminDeliveryGetPolicy() =>
        _client.Request("GET", "/api/v1/admin/delivery/policy");

    /// <summary>PATCH /api/v1/admin/delivery/policy · operationId: adminDelivery_updatePolicy · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminDeliveryUpdatePolicy(object? body) =>
        _client.Request("PATCH", "/api/v1/admin/delivery/policy", body: body);

    /// <summary>GET /api/v1/admin/delivery/pricing-rules · operationId: adminDelivery_listRules · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminDeliveryListRules() =>
        _client.Request("GET", "/api/v1/admin/delivery/pricing-rules");

    /// <summary>POST /api/v1/admin/delivery/pricing-rules · operationId: adminDelivery_upsertRule · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminDeliveryUpsertRule(object? body) =>
        _client.Request("POST", "/api/v1/admin/delivery/pricing-rules", body: body);

    /// <summary>GET /api/v1/admin/delivery/providers · operationId: adminDelivery_listProviders · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminDeliveryListProviders() =>
        _client.Request("GET", "/api/v1/admin/delivery/providers");

    /// <summary>POST /api/v1/admin/delivery/providers · operationId: adminDelivery_createProvider · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminDeliveryCreateProvider(object? body) =>
        _client.Request("POST", "/api/v1/admin/delivery/providers", body: body);

    /// <summary>PATCH /api/v1/admin/delivery/providers/{providerId} · operationId: adminDelivery_updateProvider · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminDeliveryUpdateProvider(string providerId, object? body) =>
        _client.Request("PATCH", "/api/v1/admin/delivery/providers/{providerId}", new Dictionary<string, object?> { ["providerId"] = providerId }, body: body);

    /// <summary>GET /api/v1/admin/delivery/providers/{providerId}/readiness · operationId: adminDelivery_providerReadiness · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminDeliveryProviderReadiness(string providerId) =>
        _client.Request("GET", "/api/v1/admin/delivery/providers/{providerId}/readiness", new Dictionary<string, object?> { ["providerId"] = providerId });

    /// <summary>GET /api/v1/admin/delivery/returns · operationId: adminDelivery_listReturns · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminDeliveryListReturns() =>
        _client.Request("GET", "/api/v1/admin/delivery/returns");

    /// <summary>GET /api/v1/admin/delivery/shipments · operationId: adminDelivery_listShipments · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminDeliveryListShipments() =>
        _client.Request("GET", "/api/v1/admin/delivery/shipments");

    /// <summary>POST /api/v1/admin/delivery/shipments/{shipmentId}/cancel · operationId: adminDelivery_cancelShipment · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminDeliveryCancelShipment(string shipmentId, object? body) =>
        _client.Request("POST", "/api/v1/admin/delivery/shipments/{shipmentId}/cancel", new Dictionary<string, object?> { ["shipmentId"] = shipmentId }, body: body);

    /// <summary>POST /api/v1/admin/delivery/shipments/{shipmentId}/ready-for-pickup · operationId: adminDelivery_markReadyForPickup · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminDeliveryMarkReadyForPickup(string shipmentId, object? body) =>
        _client.Request("POST", "/api/v1/admin/delivery/shipments/{shipmentId}/ready-for-pickup", new Dictionary<string, object?> { ["shipmentId"] = shipmentId }, body: body);

    /// <summary>POST /api/v1/admin/delivery/shipments/{shipmentId}/sync · operationId: adminDelivery_syncShipment · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminDeliverySyncShipment(string shipmentId, object? body) =>
        _client.Request("POST", "/api/v1/admin/delivery/shipments/{shipmentId}/sync", new Dictionary<string, object?> { ["shipmentId"] = shipmentId }, body: body);

    /// <summary>POST /api/v1/admin/delivery/sweeps/deadlines · operationId: adminDelivery_sweepDeadlines · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminDeliverySweepDeadlines(object? body) =>
        _client.Request("POST", "/api/v1/admin/delivery/sweeps/deadlines", body: body);

    /// <summary>POST /api/v1/admin/delivery/sweeps/uncollected · operationId: adminDelivery_sweepUncollected · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminDeliverySweepUncollected(object? body) =>
        _client.Request("POST", "/api/v1/admin/delivery/sweeps/uncollected", body: body);

    /// <summary>GET /api/v1/admin/delivery/webhooks/health · operationId: adminDelivery_webhookHealth · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminDeliveryWebhookHealth() =>
        _client.Request("GET", "/api/v1/admin/delivery/webhooks/health");

    /// <summary>GET /api/v1/admin/delivery/zones · operationId: adminDelivery_listZones · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminDeliveryListZones() =>
        _client.Request("GET", "/api/v1/admin/delivery/zones");

    /// <summary>POST /api/v1/admin/delivery/zones · operationId: adminDelivery_upsertZone · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminDeliveryUpsertZone(object? body) =>
        _client.Request("POST", "/api/v1/admin/delivery/zones", body: body);

    /// <summary>GET /api/v1/admin/email-templates · operationId: admin_getEmailTemplates · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminGetEmailTemplates() =>
        _client.Request("GET", "/api/v1/admin/email-templates");

    /// <summary>PUT /api/v1/admin/email-templates/{name} · operationId: admin_upsertEmailTemplate · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminUpsertEmailTemplate(string name, object? body) =>
        _client.Request("PUT", "/api/v1/admin/email-templates/{name}", new Dictionary<string, object?> { ["name"] = name }, body: body);

    /// <summary>GET /api/v1/admin/features · operationId: platformFeatureControl_listFeatures · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PlatformFeatureControlListFeatures() =>
        _client.Request("GET", "/api/v1/admin/features");

    /// <summary>GET /api/v1/admin/features/{key} · operationId: platformFeatureControl_getFeature · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PlatformFeatureControlGetFeature(string key) =>
        _client.Request("GET", "/api/v1/admin/features/{key}", new Dictionary<string, object?> { ["key"] = key });

    /// <summary>GET /api/v1/admin/features/{key}/audit · operationId: platformFeatureControl_featureAudit · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PlatformFeatureControlFeatureAudit(string key) =>
        _client.Request("GET", "/api/v1/admin/features/{key}/audit", new Dictionary<string, object?> { ["key"] = key });

    /// <summary>POST /api/v1/admin/features/{key}/beta · operationId: platformFeatureControl_betaFeature · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PlatformFeatureControlBetaFeature(string key, object? body) =>
        _client.Request("POST", "/api/v1/admin/features/{key}/beta", new Dictionary<string, object?> { ["key"] = key }, body: body);

    /// <summary>POST /api/v1/admin/features/{key}/disable · operationId: platformFeatureControl_disableFeature · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PlatformFeatureControlDisableFeature(string key, object? body) =>
        _client.Request("POST", "/api/v1/admin/features/{key}/disable", new Dictionary<string, object?> { ["key"] = key }, body: body);

    /// <summary>POST /api/v1/admin/features/{key}/enable · operationId: platformFeatureControl_enableFeature · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PlatformFeatureControlEnableFeature(string key, object? body) =>
        _client.Request("POST", "/api/v1/admin/features/{key}/enable", new Dictionary<string, object?> { ["key"] = key }, body: body);

    /// <summary>POST /api/v1/admin/features/{key}/maintenance · operationId: platformFeatureControl_maintenanceFeature · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PlatformFeatureControlMaintenanceFeature(string key, object? body) =>
        _client.Request("POST", "/api/v1/admin/features/{key}/maintenance", new Dictionary<string, object?> { ["key"] = key }, body: body);

    /// <summary>POST /api/v1/admin/features/{key}/restore · operationId: platformFeatureControl_restoreFeature · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PlatformFeatureControlRestoreFeature(string key, object? body) =>
        _client.Request("POST", "/api/v1/admin/features/{key}/restore", new Dictionary<string, object?> { ["key"] = key }, body: body);

    /// <summary>POST /api/v1/admin/features/{key}/schedule · operationId: platformFeatureControl_scheduleFeature · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PlatformFeatureControlScheduleFeature(string key, object? body) =>
        _client.Request("POST", "/api/v1/admin/features/{key}/schedule", new Dictionary<string, object?> { ["key"] = key }, body: body);

    /// <summary>POST /api/v1/admin/features/{key}/suspend · operationId: platformFeatureControl_suspendFeature · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PlatformFeatureControlSuspendFeature(string key, object? body) =>
        _client.Request("POST", "/api/v1/admin/features/{key}/suspend", new Dictionary<string, object?> { ["key"] = key }, body: body);

    /// <summary>GET /api/v1/admin/features/audit · operationId: platformFeatureControl_globalAudit · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PlatformFeatureControlGlobalAudit() =>
        _client.Request("GET", "/api/v1/admin/features/audit");

    /// <summary>POST /api/v1/admin/features/ops/registry/sync · operationId: platformFeatureControl_syncRegistry · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PlatformFeatureControlSyncRegistry(object? body) =>
        _client.Request("POST", "/api/v1/admin/features/ops/registry/sync", body: body);

    /// <summary>POST /api/v1/admin/features/ops/scheduler/run · operationId: platformFeatureControl_runScheduler · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PlatformFeatureControlRunScheduler(object? body) =>
        _client.Request("POST", "/api/v1/admin/features/ops/scheduler/run", body: body);

    /// <summary>GET /api/v1/admin/financial-overview · operationId: admin_getFinancialOverview · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminGetFinancialOverview() =>
        _client.Request("GET", "/api/v1/admin/financial-overview");

    /// <summary>GET /api/v1/admin/flights/adapters · operationId: adminFlight_supplierAdapterCatalogue · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminFlightSupplierAdapterCatalogue() =>
        _client.Request("GET", "/api/v1/admin/flights/adapters");

    /// <summary>GET /api/v1/admin/flights/bookings · operationId: adminFlight_listBookings · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminFlightListBookings() =>
        _client.Request("GET", "/api/v1/admin/flights/bookings");

    /// <summary>GET /api/v1/admin/flights/bookings/{bookingRef} · operationId: adminFlight_getBooking · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminFlightGetBooking(string bookingRef) =>
        _client.Request("GET", "/api/v1/admin/flights/bookings/{bookingRef}", new Dictionary<string, object?> { ["bookingRef"] = bookingRef });

    /// <summary>POST /api/v1/admin/flights/bookings/{bookingRef}/retry · operationId: adminFlight_retryFulfilment · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminFlightRetryFulfilment(string bookingRef, object? body) =>
        _client.Request("POST", "/api/v1/admin/flights/bookings/{bookingRef}/retry", new Dictionary<string, object?> { ["bookingRef"] = bookingRef }, body: body);

    /// <summary>POST /api/v1/admin/flights/bookings/{bookingRef}/tickets · operationId: adminFlight_recordTickets · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminFlightRecordTickets(string bookingRef, object? body) =>
        _client.Request("POST", "/api/v1/admin/flights/bookings/{bookingRef}/tickets", new Dictionary<string, object?> { ["bookingRef"] = bookingRef }, body: body);

    /// <summary>GET /api/v1/admin/flights/dashboard · operationId: adminFlight_dashboard · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminFlightDashboard() =>
        _client.Request("GET", "/api/v1/admin/flights/dashboard");

    /// <summary>GET /api/v1/admin/flights/markup-rules · operationId: adminFlight_listMarkupRules · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminFlightListMarkupRules() =>
        _client.Request("GET", "/api/v1/admin/flights/markup-rules");

    /// <summary>POST /api/v1/admin/flights/markup-rules · operationId: adminFlight_createMarkupRule · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminFlightCreateMarkupRule(object? body) =>
        _client.Request("POST", "/api/v1/admin/flights/markup-rules", body: body);

    /// <summary>PATCH /api/v1/admin/flights/markup-rules/{ruleId} · operationId: adminFlight_updateMarkupRule · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminFlightUpdateMarkupRule(string ruleId, object? body) =>
        _client.Request("PATCH", "/api/v1/admin/flights/markup-rules/{ruleId}", new Dictionary<string, object?> { ["ruleId"] = ruleId }, body: body);

    /// <summary>DELETE /api/v1/admin/flights/markup-rules/{ruleId} · operationId: adminFlight_deleteMarkupRule · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminFlightDeleteMarkupRule(string ruleId) =>
        _client.Request("DELETE", "/api/v1/admin/flights/markup-rules/{ruleId}", new Dictionary<string, object?> { ["ruleId"] = ruleId });

    /// <summary>POST /api/v1/admin/flights/payments/reconcile · operationId: adminFlight_reconcilePendingPayments · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminFlightReconcilePendingPayments(object? body) =>
        _client.Request("POST", "/api/v1/admin/flights/payments/reconcile", body: body);

    /// <summary>GET /api/v1/admin/flights/reports/failures · operationId: adminFlight_failureReport · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminFlightFailureReport() =>
        _client.Request("GET", "/api/v1/admin/flights/reports/failures");

    /// <summary>GET /api/v1/admin/flights/reports/revenue · operationId: adminFlight_revenueReport · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminFlightRevenueReport() =>
        _client.Request("GET", "/api/v1/admin/flights/reports/revenue");

    /// <summary>GET /api/v1/admin/flights/requests · operationId: adminFlight_listRefundRequests · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminFlightListRefundRequests() =>
        _client.Request("GET", "/api/v1/admin/flights/requests");

    /// <summary>POST /api/v1/admin/flights/requests/{requestId}/complete-refund · operationId: adminFlight_completeRefund · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminFlightCompleteRefund(string requestId, object? body) =>
        _client.Request("POST", "/api/v1/admin/flights/requests/{requestId}/complete-refund", new Dictionary<string, object?> { ["requestId"] = requestId }, body: body);

    /// <summary>POST /api/v1/admin/flights/requests/{requestId}/decision · operationId: adminFlight_decideRefund · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminFlightDecideRefund(string requestId, object? body) =>
        _client.Request("POST", "/api/v1/admin/flights/requests/{requestId}/decision", new Dictionary<string, object?> { ["requestId"] = requestId }, body: body);

    /// <summary>GET /api/v1/admin/flights/suppliers · operationId: adminFlight_listSuppliers · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminFlightListSuppliers() =>
        _client.Request("GET", "/api/v1/admin/flights/suppliers");

    /// <summary>PATCH /api/v1/admin/flights/suppliers/{code} · operationId: adminFlight_updateSupplier · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminFlightUpdateSupplier(string code, object? body) =>
        _client.Request("PATCH", "/api/v1/admin/flights/suppliers/{code}", new Dictionary<string, object?> { ["code"] = code }, body: body);

    /// <summary>PUT /api/v1/admin/flights/suppliers/{code}/credentials · operationId: adminFlight_saveCredentials · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminFlightSaveCredentials(string code, object? body) =>
        _client.Request("PUT", "/api/v1/admin/flights/suppliers/{code}/credentials", new Dictionary<string, object?> { ["code"] = code }, body: body);

    /// <summary>POST /api/v1/admin/flights/suppliers/{code}/test · operationId: adminFlight_testConnection · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminFlightTestConnection(string code, object? body) =>
        _client.Request("POST", "/api/v1/admin/flights/suppliers/{code}/test", new Dictionary<string, object?> { ["code"] = code }, body: body);

    /// <summary>POST /api/v1/admin/flights/suppliers/{code}/verify · operationId: adminFlight_probeCoverage · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminFlightProbeCoverage(string code, object? body) =>
        _client.Request("POST", "/api/v1/admin/flights/suppliers/{code}/verify", new Dictionary<string, object?> { ["code"] = code }, body: body);

    /// <summary>GET /api/v1/admin/flights/transactions · operationId: adminFlight_listSupplierTransactions · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminFlightListSupplierTransactions() =>
        _client.Request("GET", "/api/v1/admin/flights/transactions");

    /// <summary>POST /api/v1/admin/flights/transactions/{transactionId}/reconcile · operationId: adminFlight_reconcileTransaction · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminFlightReconcileTransaction(string transactionId, object? body) =>
        _client.Request("POST", "/api/v1/admin/flights/transactions/{transactionId}/reconcile", new Dictionary<string, object?> { ["transactionId"] = transactionId }, body: body);

    /// <summary>GET /api/v1/admin/global-logistics/{country}/agents · operationId: globalLogistics_get_country_agents · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GlobalLogisticsGetCountryAgents(string country) =>
        _client.Request("GET", "/api/v1/admin/global-logistics/{country}/agents", new Dictionary<string, object?> { ["country"] = country });

    /// <summary>POST /api/v1/admin/global-logistics/{country}/agents · operationId: globalLogistics_post_country_agents · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GlobalLogisticsPostCountryAgents(string country, object? body) =>
        _client.Request("POST", "/api/v1/admin/global-logistics/{country}/agents", new Dictionary<string, object?> { ["country"] = country }, body: body);

    /// <summary>GET /api/v1/admin/global-logistics/{country}/grants · operationId: globalLogistics_get_country_grants · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GlobalLogisticsGetCountryGrants(string country) =>
        _client.Request("GET", "/api/v1/admin/global-logistics/{country}/grants", new Dictionary<string, object?> { ["country"] = country });

    /// <summary>PUT /api/v1/admin/global-logistics/{country}/grants · operationId: globalLogistics_put_country_grants · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GlobalLogisticsPutCountryGrants(string country, object? body) =>
        _client.Request("PUT", "/api/v1/admin/global-logistics/{country}/grants", new Dictionary<string, object?> { ["country"] = country }, body: body);

    /// <summary>GET /api/v1/admin/global-logistics/{country}/rates · operationId: globalLogistics_get_country_rates · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GlobalLogisticsGetCountryRates(string country) =>
        _client.Request("GET", "/api/v1/admin/global-logistics/{country}/rates", new Dictionary<string, object?> { ["country"] = country });

    /// <summary>POST /api/v1/admin/global-logistics/{country}/rates · operationId: globalLogistics_post_country_rates · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GlobalLogisticsPostCountryRates(string country, object? body) =>
        _client.Request("POST", "/api/v1/admin/global-logistics/{country}/rates", new Dictionary<string, object?> { ["country"] = country }, body: body);

    /// <summary>POST /api/v1/admin/global-logistics/{country}/rates/{id}/deactivate · operationId: globalLogistics_post_country_rates_id_deactivate · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GlobalLogisticsPostCountryRatesIdDeactivate(string country, string id, object? body) =>
        _client.Request("POST", "/api/v1/admin/global-logistics/{country}/rates/{id}/deactivate", new Dictionary<string, object?> { ["country"] = country, ["id"] = id }, body: body);

    /// <summary>GET /api/v1/admin/google-ads · operationId: admin_getGoogleAdsSettings · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminGetGoogleAdsSettings() =>
        _client.Request("GET", "/api/v1/admin/google-ads");

    /// <summary>PUT /api/v1/admin/google-ads · operationId: admin_updateGoogleAdsSettings · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminUpdateGoogleAdsSettings(object? body) =>
        _client.Request("PUT", "/api/v1/admin/google-ads", body: body);

    /// <summary>GET /api/v1/admin/google-ads/events · operationId: admin_googleAdsEventBreakdown · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminGoogleAdsEventBreakdown() =>
        _client.Request("GET", "/api/v1/admin/google-ads/events");

    /// <summary>DELETE /api/v1/admin/google-ads/oauth · operationId: admin_disconnectGoogleAds · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminDisconnectGoogleAds() =>
        _client.Request("DELETE", "/api/v1/admin/google-ads/oauth");

    /// <summary>GET /api/v1/admin/google-ads/oauth/callback · operationId: admin_googleAdsOAuthCallback · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminGoogleAdsOAuthCallback() =>
        _client.Request("GET", "/api/v1/admin/google-ads/oauth/callback");

    /// <summary>POST /api/v1/admin/google-ads/oauth/start · operationId: admin_startGoogleAdsOAuth · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminStartGoogleAdsOAuth(object? body) =>
        _client.Request("POST", "/api/v1/admin/google-ads/oauth/start", body: body);

    /// <summary>GET /api/v1/admin/google-ads/report · operationId: admin_googleAdsReport · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminGoogleAdsReport() =>
        _client.Request("GET", "/api/v1/admin/google-ads/report");

    /// <summary>POST /api/v1/admin/google-ads/verify · operationId: admin_verifyGoogleAds · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminVerifyGoogleAds(object? body) =>
        _client.Request("POST", "/api/v1/admin/google-ads/verify", body: body);

    /// <summary>GET /api/v1/admin/google-analytics · operationId: admin_getGoogleAnalyticsSettings · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminGetGoogleAnalyticsSettings() =>
        _client.Request("GET", "/api/v1/admin/google-analytics");

    /// <summary>PUT /api/v1/admin/google-analytics · operationId: admin_updateGoogleAnalyticsSettings · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminUpdateGoogleAnalyticsSettings(object? body) =>
        _client.Request("PUT", "/api/v1/admin/google-analytics", body: body);

    /// <summary>PUT /api/v1/admin/google-analytics/credentials · operationId: admin_saveGoogleAnalyticsCredentials · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminSaveGoogleAnalyticsCredentials(object? body) =>
        _client.Request("PUT", "/api/v1/admin/google-analytics/credentials", body: body);

    /// <summary>DELETE /api/v1/admin/google-analytics/credentials · operationId: admin_removeGoogleAnalyticsCredentials · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminRemoveGoogleAnalyticsCredentials() =>
        _client.Request("DELETE", "/api/v1/admin/google-analytics/credentials");

    /// <summary>GET /api/v1/admin/google-analytics/report · operationId: admin_getGoogleAnalyticsReport · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminGetGoogleAnalyticsReport() =>
        _client.Request("GET", "/api/v1/admin/google-analytics/report");

    /// <summary>POST /api/v1/admin/google-analytics/test · operationId: admin_testGoogleAnalyticsConnection · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminTestGoogleAnalyticsConnection(object? body) =>
        _client.Request("POST", "/api/v1/admin/google-analytics/test", body: body);

    /// <summary>GET /api/v1/admin/homepage-builder · operationId: homepageBuilder_get_ · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> HomepageBuilderGet() =>
        _client.Request("GET", "/api/v1/admin/homepage-builder");

    /// <summary>PUT /api/v1/admin/homepage-builder/admin-access · operationId: homepageBuilder_put_admin_access · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> HomepageBuilderPutAdminAccess(object? body) =>
        _client.Request("PUT", "/api/v1/admin/homepage-builder/admin-access", body: body);

    /// <summary>GET /api/v1/admin/homepage-builder/audit · operationId: homepageBuilder_get_audit · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> HomepageBuilderGetAudit() =>
        _client.Request("GET", "/api/v1/admin/homepage-builder/audit");

    /// <summary>PUT /api/v1/admin/homepage-builder/draft · operationId: homepageBuilder_put_draft · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> HomepageBuilderPutDraft(object? body) =>
        _client.Request("PUT", "/api/v1/admin/homepage-builder/draft", body: body);

    /// <summary>POST /api/v1/admin/homepage-builder/media · operationId: homepageBuilder_post_media · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> HomepageBuilderPostMedia(object? body) =>
        _client.Request("POST", "/api/v1/admin/homepage-builder/media", body: body);

    /// <summary>GET /api/v1/admin/homepage-builder/options · operationId: homepageBuilder_get_options · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> HomepageBuilderGetOptions() =>
        _client.Request("GET", "/api/v1/admin/homepage-builder/options");

    /// <summary>POST /api/v1/admin/homepage-builder/preview · operationId: homepageBuilder_post_preview · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> HomepageBuilderPostPreview(object? body) =>
        _client.Request("POST", "/api/v1/admin/homepage-builder/preview", body: body);

    /// <summary>POST /api/v1/admin/homepage-builder/publish · operationId: homepageBuilder_post_publish · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> HomepageBuilderPostPublish(object? body) =>
        _client.Request("POST", "/api/v1/admin/homepage-builder/publish", body: body);

    /// <summary>POST /api/v1/admin/homepage-builder/schedule · operationId: homepageBuilder_post_schedule · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> HomepageBuilderPostSchedule(object? body) =>
        _client.Request("POST", "/api/v1/admin/homepage-builder/schedule", body: body);

    /// <summary>DELETE /api/v1/admin/homepage-builder/schedule · operationId: homepageBuilder_delete_schedule · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> HomepageBuilderDeleteSchedule() =>
        _client.Request("DELETE", "/api/v1/admin/homepage-builder/schedule");

    /// <summary>GET /api/v1/admin/homepage-builder/templates · operationId: homepageBuilder_get_templates · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> HomepageBuilderGetTemplates() =>
        _client.Request("GET", "/api/v1/admin/homepage-builder/templates");

    /// <summary>POST /api/v1/admin/homepage-builder/templates · operationId: homepageBuilder_post_templates · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> HomepageBuilderPostTemplates(object? body) =>
        _client.Request("POST", "/api/v1/admin/homepage-builder/templates", body: body);

    /// <summary>DELETE /api/v1/admin/homepage-builder/templates/{id} · operationId: homepageBuilder_delete_templates_id · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> HomepageBuilderDeleteTemplatesId(string id) =>
        _client.Request("DELETE", "/api/v1/admin/homepage-builder/templates/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>POST /api/v1/admin/homepage-builder/unpublish · operationId: homepageBuilder_post_unpublish · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> HomepageBuilderPostUnpublish(object? body) =>
        _client.Request("POST", "/api/v1/admin/homepage-builder/unpublish", body: body);

    /// <summary>GET /api/v1/admin/homepage-builder/versions · operationId: homepageBuilder_get_versions · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> HomepageBuilderGetVersions() =>
        _client.Request("GET", "/api/v1/admin/homepage-builder/versions");

    /// <summary>POST /api/v1/admin/homepage-builder/versions/{id}/restore · operationId: homepageBuilder_post_versions_id_restore · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> HomepageBuilderPostVersionsIdRestore(string id, object? body) =>
        _client.Request("POST", "/api/v1/admin/homepage-builder/versions/{id}/restore", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/admin/knowledge/history · operationId: adminKnowledge_get_history · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminKnowledgeGetHistory() =>
        _client.Request("GET", "/api/v1/admin/knowledge/history");

    /// <summary>GET /api/v1/admin/knowledge/ledger · operationId: adminKnowledge_get_ledger · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminKnowledgeGetLedger() =>
        _client.Request("GET", "/api/v1/admin/knowledge/ledger");

    /// <summary>GET /api/v1/admin/knowledge/ledger/{entityType}/{entityId}/history · operationId: adminKnowledge_get_ledger_entityType_entityId_history · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminKnowledgeGetLedgerEntityTypeEntityIdHistory(string entityType, string entityId) =>
        _client.Request("GET", "/api/v1/admin/knowledge/ledger/{entityType}/{entityId}/history", new Dictionary<string, object?> { ["entityType"] = entityType, ["entityId"] = entityId });

    /// <summary>GET /api/v1/admin/knowledge/query-insights · operationId: adminKnowledge_get_query_insights · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminKnowledgeGetQueryInsights() =>
        _client.Request("GET", "/api/v1/admin/knowledge/query-insights");

    /// <summary>POST /api/v1/admin/knowledge/query-insights/synonym · operationId: adminKnowledge_post_query_insights_synonym · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminKnowledgePostQueryInsightsSynonym(object? body) =>
        _client.Request("POST", "/api/v1/admin/knowledge/query-insights/synonym", body: body);

    /// <summary>POST /api/v1/admin/knowledge/rebuild · operationId: adminKnowledge_post_rebuild · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminKnowledgePostRebuild(object? body) =>
        _client.Request("POST", "/api/v1/admin/knowledge/rebuild", body: body);

    /// <summary>GET /api/v1/admin/knowledge/records · operationId: adminKnowledge_get_records · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminKnowledgeGetRecords() =>
        _client.Request("GET", "/api/v1/admin/knowledge/records");

    /// <summary>GET /api/v1/admin/knowledge/records/{entityType}/{entityId} · operationId: adminKnowledge_get_records_entityType_entityId · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminKnowledgeGetRecordsEntityTypeEntityId(string entityType, string entityId) =>
        _client.Request("GET", "/api/v1/admin/knowledge/records/{entityType}/{entityId}", new Dictionary<string, object?> { ["entityType"] = entityType, ["entityId"] = entityId });

    /// <summary>POST /api/v1/admin/knowledge/retry-failed · operationId: adminKnowledge_post_retry_failed · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminKnowledgePostRetryFailed(object? body) =>
        _client.Request("POST", "/api/v1/admin/knowledge/retry-failed", body: body);

    /// <summary>GET /api/v1/admin/knowledge/semantic-search · operationId: adminKnowledge_get_semantic_search · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminKnowledgeGetSemanticSearch() =>
        _client.Request("GET", "/api/v1/admin/knowledge/semantic-search");

    /// <summary>GET /api/v1/admin/knowledge/status · operationId: adminKnowledge_get_status · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminKnowledgeGetStatus() =>
        _client.Request("GET", "/api/v1/admin/knowledge/status");

    /// <summary>POST /api/v1/admin/knowledge/sync/entity · operationId: adminKnowledge_post_sync_entity · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminKnowledgePostSyncEntity(object? body) =>
        _client.Request("POST", "/api/v1/admin/knowledge/sync/entity", body: body);

    /// <summary>POST /api/v1/admin/knowledge/sync/type · operationId: adminKnowledge_post_sync_type · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminKnowledgePostSyncType(object? body) =>
        _client.Request("POST", "/api/v1/admin/knowledge/sync/type", body: body);

    /// <summary>GET /api/v1/admin/launch-readiness · operationId: admin_getLaunchReadiness · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminGetLaunchReadiness() =>
        _client.Request("GET", "/api/v1/admin/launch-readiness");

    /// <summary>GET /api/v1/admin/meta-pixel · operationId: admin_getMetaPixelSettings · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminGetMetaPixelSettings() =>
        _client.Request("GET", "/api/v1/admin/meta-pixel");

    /// <summary>PUT /api/v1/admin/meta-pixel · operationId: admin_updateMetaPixelSettings · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminUpdateMetaPixelSettings(object? body) =>
        _client.Request("PUT", "/api/v1/admin/meta-pixel", body: body);

    /// <summary>GET /api/v1/admin/mobility/catalog · operationId: mobilityAdmin_get_catalog · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> MobilityAdminGetCatalog() =>
        _client.Request("GET", "/api/v1/admin/mobility/catalog");

    /// <summary>POST /api/v1/admin/mobility/catalog · operationId: mobilityAdmin_post_catalog · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> MobilityAdminPostCatalog(object? body) =>
        _client.Request("POST", "/api/v1/admin/mobility/catalog", body: body);

    /// <summary>PATCH /api/v1/admin/mobility/catalog/{id} · operationId: mobilityAdmin_patch_catalog_id · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> MobilityAdminPatchCatalogId(string id, object? body) =>
        _client.Request("PATCH", "/api/v1/admin/mobility/catalog/{id}", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/admin/mobility/commissions · operationId: mobilityAdmin_get_commissions · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> MobilityAdminGetCommissions() =>
        _client.Request("GET", "/api/v1/admin/mobility/commissions");

    /// <summary>POST /api/v1/admin/mobility/commissions · operationId: mobilityAdmin_post_commissions · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> MobilityAdminPostCommissions(object? body) =>
        _client.Request("POST", "/api/v1/admin/mobility/commissions", body: body);

    /// <summary>GET /api/v1/admin/mobility/listings · operationId: mobilityAdmin_get_listings · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> MobilityAdminGetListings() =>
        _client.Request("GET", "/api/v1/admin/mobility/listings");

    /// <summary>POST /api/v1/admin/mobility/listings/{id}/feature · operationId: mobilityAdmin_post_listings_id_feature · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> MobilityAdminPostListingsIdFeature(string id, object? body) =>
        _client.Request("POST", "/api/v1/admin/mobility/listings/{id}/feature", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/admin/mobility/listings/{id}/review · operationId: mobilityAdmin_post_listings_id_review · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> MobilityAdminPostListingsIdReview(string id, object? body) =>
        _client.Request("POST", "/api/v1/admin/mobility/listings/{id}/review", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/admin/moderation · operationId: admin_moderationQueueHandler · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminModerationQueueHandler() =>
        _client.Request("GET", "/api/v1/admin/moderation");

    /// <summary>PUT /api/v1/admin/moderation/messages/{messageId} · operationId: admin_adminModerateMessage · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminAdminModerateMessage(string messageId, object? body) =>
        _client.Request("PUT", "/api/v1/admin/moderation/messages/{messageId}", new Dictionary<string, object?> { ["messageId"] = messageId }, body: body);

    /// <summary>PUT /api/v1/admin/moderation/reviews/{reviewId} · operationId: admin_adminModerateReview · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminAdminModerateReview(string reviewId, object? body) =>
        _client.Request("PUT", "/api/v1/admin/moderation/reviews/{reviewId}", new Dictionary<string, object?> { ["reviewId"] = reviewId }, body: body);

    /// <summary>GET /api/v1/admin/operations-overview · operationId: admin_getOperationsOverview · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminGetOperationsOverview() =>
        _client.Request("GET", "/api/v1/admin/operations-overview");

    /// <summary>GET /api/v1/admin/permissions · operationId: admin_getPermissionMatrix · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminGetPermissionMatrix() =>
        _client.Request("GET", "/api/v1/admin/permissions");

    /// <summary>GET /api/v1/admin/queue-status · operationId: admin_getQueueStatus · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminGetQueueStatus() =>
        _client.Request("GET", "/api/v1/admin/queue-status");

    /// <summary>GET /api/v1/admin/queues/{queue}/dead-letter · operationId: admin_getDeadLetterJobs · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminGetDeadLetterJobs(string queue) =>
        _client.Request("GET", "/api/v1/admin/queues/{queue}/dead-letter", new Dictionary<string, object?> { ["queue"] = queue });

    /// <summary>POST /api/v1/admin/queues/{queue}/dead-letter/{jobId}/replay · operationId: admin_replayDeadLetterJob · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminReplayDeadLetterJob(string queue, string jobId, object? body) =>
        _client.Request("POST", "/api/v1/admin/queues/{queue}/dead-letter/{jobId}/replay", new Dictionary<string, object?> { ["queue"] = queue, ["jobId"] = jobId }, body: body);

    /// <summary>GET /api/v1/admin/reports/financial-summary.csv · operationId: admin_exportFinancialSummaryCsv · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminExportFinancialSummaryCsv() =>
        _client.Request("GET", "/api/v1/admin/reports/financial-summary.csv");

    /// <summary>GET /api/v1/admin/reports/payouts · operationId: admin_getPayoutSummary · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminGetPayoutSummary() =>
        _client.Request("GET", "/api/v1/admin/reports/payouts");

    /// <summary>GET /api/v1/admin/reports/retention · operationId: admin_getRetentionCohorts · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminGetRetentionCohorts() =>
        _client.Request("GET", "/api/v1/admin/reports/retention");

    /// <summary>GET /api/v1/admin/reports/revenue · operationId: admin_getRevenueSeries · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminGetRevenueSeries() =>
        _client.Request("GET", "/api/v1/admin/reports/revenue");

    /// <summary>GET /api/v1/admin/reports/tax · operationId: admin_getTaxSummary · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminGetTaxSummary() =>
        _client.Request("GET", "/api/v1/admin/reports/tax");

    /// <summary>GET /api/v1/admin/retail/audit-movements · operationId: adminRetail_platformAuditMovements · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminRetailPlatformAuditMovements() =>
        _client.Request("GET", "/api/v1/admin/retail/audit-movements");

    /// <summary>GET /api/v1/admin/retail/demo-batches · operationId: adminRetail_listDemos · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminRetailListDemos() =>
        _client.Request("GET", "/api/v1/admin/retail/demo-batches");

    /// <summary>POST /api/v1/admin/retail/demo/purge · operationId: adminRetail_purgeDemo · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminRetailPurgeDemo(object? body) =>
        _client.Request("POST", "/api/v1/admin/retail/demo/purge", body: body);

    /// <summary>GET /api/v1/admin/retail/overview · operationId: adminRetail_platformOverview · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminRetailPlatformOverview() =>
        _client.Request("GET", "/api/v1/admin/retail/overview");

    /// <summary>POST /api/v1/admin/retail/reconcile · operationId: adminRetail_runReconciliation · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminRetailRunReconciliation(object? body) =>
        _client.Request("POST", "/api/v1/admin/retail/reconcile", body: body);

    /// <summary>GET /api/v1/admin/retail/refunds · operationId: adminRetail_platformRefunds · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminRetailPlatformRefunds() =>
        _client.Request("GET", "/api/v1/admin/retail/refunds");

    /// <summary>GET /api/v1/admin/retail/terminals · operationId: adminRetail_platformTerminals · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminRetailPlatformTerminals() =>
        _client.Request("GET", "/api/v1/admin/retail/terminals");

    /// <summary>POST /api/v1/admin/retail/terminals/{id}/status · operationId: adminRetail_suspendTerminal · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminRetailSuspendTerminal(string id, object? body) =>
        _client.Request("POST", "/api/v1/admin/retail/terminals/{id}/status", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/admin/retail/transactions · operationId: adminRetail_platformTransactions · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminRetailPlatformTransactions() =>
        _client.Request("GET", "/api/v1/admin/retail/transactions");

    /// <summary>GET /api/v1/admin/settings · operationId: admin_getSettings · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminGetSettings() =>
        _client.Request("GET", "/api/v1/admin/settings");

    /// <summary>PUT /api/v1/admin/settings/{key} · operationId: admin_upsertSetting · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminUpsertSetting(string key, object? body) =>
        _client.Request("PUT", "/api/v1/admin/settings/{key}", new Dictionary<string, object?> { ["key"] = key }, body: body);

    /// <summary>GET /api/v1/admin/stats · operationId: admin_getPlatformStats · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminGetPlatformStats() =>
        _client.Request("GET", "/api/v1/admin/stats");

    /// <summary>GET /api/v1/admin/suppliers · operationId: supplierAdmin_get_ · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SupplierAdminGet() =>
        _client.Request("GET", "/api/v1/admin/suppliers");

    /// <summary>GET /api/v1/admin/suppliers/{id} · operationId: supplierAdmin_get_id · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SupplierAdminGetId(string id) =>
        _client.Request("GET", "/api/v1/admin/suppliers/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>POST /api/v1/admin/suppliers/{id}/status · operationId: supplierAdmin_post_id_status · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SupplierAdminPostIdStatus(string id, object? body) =>
        _client.Request("POST", "/api/v1/admin/suppliers/{id}/status", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/admin/suppliers/documents/{documentId}/download · operationId: supplierAdmin_get_documents_documentId_download · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SupplierAdminGetDocumentsDocumentIdDownload(string documentId) =>
        _client.Request("GET", "/api/v1/admin/suppliers/documents/{documentId}/download", new Dictionary<string, object?> { ["documentId"] = documentId });

    /// <summary>POST /api/v1/admin/suppliers/documents/{documentId}/review · operationId: supplierAdmin_post_documents_documentId_review · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SupplierAdminPostDocumentsDocumentIdReview(string documentId, object? body) =>
        _client.Request("POST", "/api/v1/admin/suppliers/documents/{documentId}/review", new Dictionary<string, object?> { ["documentId"] = documentId }, body: body);

    /// <summary>POST /api/v1/admin/suppliers/listings/{id}/review · operationId: supplierAdmin_post_listings_id_review · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SupplierAdminPostListingsIdReview(string id, object? body) =>
        _client.Request("POST", "/api/v1/admin/suppliers/listings/{id}/review", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/admin/suppliers/listings/pending · operationId: supplierAdmin_get_listings_pending · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SupplierAdminGetListingsPending() =>
        _client.Request("GET", "/api/v1/admin/suppliers/listings/pending");

    /// <summary>POST /api/v1/admin/sweep/abandoned-carts · operationId: admin_sweepAbandonedCarts · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminSweepAbandonedCarts(object? body) =>
        _client.Request("POST", "/api/v1/admin/sweep/abandoned-carts", body: body);

    /// <summary>POST /api/v1/admin/sweep/out-of-stock · operationId: admin_sweepOutOfStock · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminSweepOutOfStock(object? body) =>
        _client.Request("POST", "/api/v1/admin/sweep/out-of-stock", body: body);

    /// <summary>GET /api/v1/admin/system-health · operationId: admin_getSystemHealth · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminGetSystemHealth() =>
        _client.Request("GET", "/api/v1/admin/system-health");

    /// <summary>GET /api/v1/admin/tiktok-pixel · operationId: admin_getTikTokPixelSettings · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminGetTikTokPixelSettings() =>
        _client.Request("GET", "/api/v1/admin/tiktok-pixel");

    /// <summary>PUT /api/v1/admin/tiktok-pixel · operationId: admin_updateTikTokPixelSettings · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminUpdateTikTokPixelSettings(object? body) =>
        _client.Request("PUT", "/api/v1/admin/tiktok-pixel", body: body);

    /// <summary>GET /api/v1/admin/tiktok-pixel/diagnostics · operationId: admin_getTikTokPixelDiagnostics · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdminGetTikTokPixelDiagnostics() =>
        _client.Request("GET", "/api/v1/admin/tiktok-pixel/diagnostics");

    /// <summary>GET /api/v1/adrs · operationId: adr_get_ · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdrGet() =>
        _client.Request("GET", "/api/v1/adrs");

    /// <summary>POST /api/v1/adrs · operationId: adr_post_ · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdrPost(object? body) =>
        _client.Request("POST", "/api/v1/adrs", body: body);

    /// <summary>GET /api/v1/adrs/{id} · operationId: adr_get_id · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdrGetId(string id) =>
        _client.Request("GET", "/api/v1/adrs/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>PATCH /api/v1/adrs/{id} · operationId: adr_patch_id · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdrPatchId(string id, object? body) =>
        _client.Request("PATCH", "/api/v1/adrs/{id}", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>DELETE /api/v1/adrs/{id} · operationId: adr_delete_id · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdrDeleteId(string id) =>
        _client.Request("DELETE", "/api/v1/adrs/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>GET /api/v1/adrs/search · operationId: adr_get_search · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AdrGetSearch() =>
        _client.Request("GET", "/api/v1/adrs/search");

    /// <summary>PUT /api/v1/affiliate/admin/accounts/{affiliateId}/status · operationId: affiliate_updateAffiliateAccountStatus · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AffiliateUpdateAffiliateAccountStatus(string affiliateId, object? body) =>
        _client.Request("PUT", "/api/v1/affiliate/admin/accounts/{affiliateId}/status", new Dictionary<string, object?> { ["affiliateId"] = affiliateId }, body: body);

    /// <summary>PUT /api/v1/affiliate/admin/policy · operationId: affiliate_updateAffiliatePolicy · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AffiliateUpdateAffiliatePolicy(object? body) =>
        _client.Request("PUT", "/api/v1/affiliate/admin/policy", body: body);

    /// <summary>PUT /api/v1/affiliate/admin/products/{productId}/review · operationId: affiliate_reviewAffiliateProduct · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AffiliateReviewAffiliateProduct(string productId, object? body) =>
        _client.Request("PUT", "/api/v1/affiliate/admin/products/{productId}/review", new Dictionary<string, object?> { ["productId"] = productId }, body: body);

    /// <summary>GET /api/v1/affiliate/admin/referrals · operationId: affiliate_adminListReferrals · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AffiliateAdminListReferrals() =>
        _client.Request("GET", "/api/v1/affiliate/admin/referrals");

    /// <summary>POST /api/v1/affiliate/admin/referrals/{id}/approve · operationId: affiliate_adminApproveReferral · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AffiliateAdminApproveReferral(string id, object? body) =>
        _client.Request("POST", "/api/v1/affiliate/admin/referrals/{id}/approve", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/affiliate/admin/referrals/{id}/reject · operationId: affiliate_adminRejectReferral · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AffiliateAdminRejectReferral(string id, object? body) =>
        _client.Request("POST", "/api/v1/affiliate/admin/referrals/{id}/reject", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/affiliate/admin/settings · operationId: affiliate_getAffiliateAdminSettings · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AffiliateGetAffiliateAdminSettings() =>
        _client.Request("GET", "/api/v1/affiliate/admin/settings");

    /// <summary>GET /api/v1/affiliate/eligible-products · operationId: affiliate_eligibleProducts · public endpoint (no bearer token required)</summary>
    public Task<object?> AffiliateEligibleProducts() =>
        _client.Request("GET", "/api/v1/affiliate/eligible-products");

    /// <summary>POST /api/v1/affiliate/links · operationId: affiliate_generateLink · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AffiliateGenerateLink(object? body) =>
        _client.Request("POST", "/api/v1/affiliate/links", body: body);

    /// <summary>GET /api/v1/affiliate/my-links · operationId: affiliate_myLinks · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AffiliateMyLinks() =>
        _client.Request("GET", "/api/v1/affiliate/my-links");

    /// <summary>GET /api/v1/affiliate/my-payouts · operationId: affiliate_myPayouts · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AffiliateMyPayouts() =>
        _client.Request("GET", "/api/v1/affiliate/my-payouts");

    /// <summary>GET /api/v1/affiliate/my-program · operationId: affiliate_getMyProgram · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AffiliateGetMyProgram() =>
        _client.Request("GET", "/api/v1/affiliate/my-program");

    /// <summary>GET /api/v1/affiliate/my-referrals · operationId: affiliate_myReferrals · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AffiliateMyReferrals() =>
        _client.Request("GET", "/api/v1/affiliate/my-referrals");

    /// <summary>POST /api/v1/affiliate/payouts · operationId: affiliate_requestPayout · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AffiliateRequestPayout(object? body) =>
        _client.Request("POST", "/api/v1/affiliate/payouts", body: body);

    /// <summary>GET /api/v1/affiliate/programs · operationId: affiliate_listPrograms · public endpoint (no bearer token required)</summary>
    public Task<object?> AffiliateListPrograms() =>
        _client.Request("GET", "/api/v1/affiliate/programs");

    /// <summary>POST /api/v1/affiliate/programs · operationId: affiliate_createOrUpdateProgram · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AffiliateCreateOrUpdateProgram(object? body) =>
        _client.Request("POST", "/api/v1/affiliate/programs", body: body);

    /// <summary>GET /api/v1/affiliate/programs/{id} · operationId: affiliate_getProgram · public endpoint (no bearer token required)</summary>
    public Task<object?> AffiliateGetProgram(string id) =>
        _client.Request("GET", "/api/v1/affiliate/programs/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>GET /api/v1/affiliate/r/{code} · operationId: affiliate_resolveLink · public endpoint (no bearer token required)</summary>
    public Task<object?> AffiliateResolveLink(string code) =>
        _client.Request("GET", "/api/v1/affiliate/r/{code}", new Dictionary<string, object?> { ["code"] = code });

    /// <summary>GET /api/v1/affiliate/vendor-settings · operationId: affiliate_getVendorSettings · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AffiliateGetVendorSettings() =>
        _client.Request("GET", "/api/v1/affiliate/vendor-settings");

    /// <summary>PUT /api/v1/affiliate/vendor-settings · operationId: affiliate_updateVendorSettings · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AffiliateUpdateVendorSettings(object? body) =>
        _client.Request("PUT", "/api/v1/affiliate/vendor-settings", body: body);

    /// <summary>GET /api/v1/agent-marketplace/installations · operationId: aiAgentMarketplace_listInstallations · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AiAgentMarketplaceListInstallations() =>
        _client.Request("GET", "/api/v1/agent-marketplace/installations");

    /// <summary>POST /api/v1/agent-marketplace/installations · operationId: aiAgentMarketplace_installListing · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AiAgentMarketplaceInstallListing(object? body) =>
        _client.Request("POST", "/api/v1/agent-marketplace/installations", body: body);

    /// <summary>GET /api/v1/agent-marketplace/listings · operationId: aiAgentMarketplace_listListings · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AiAgentMarketplaceListListings() =>
        _client.Request("GET", "/api/v1/agent-marketplace/listings");

    /// <summary>POST /api/v1/agent-marketplace/listings · operationId: aiAgentMarketplace_createListing · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AiAgentMarketplaceCreateListing(object? body) =>
        _client.Request("POST", "/api/v1/agent-marketplace/listings", body: body);

    /// <summary>POST /api/v1/agent-marketplace/listings/{id}/approve · operationId: aiAgentMarketplace_approveListing · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AiAgentMarketplaceApproveListing(string id, object? body) =>
        _client.Request("POST", "/api/v1/agent-marketplace/listings/{id}/approve", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/ai-agent/public/messages · operationId: aiAgent_publicMessage · public endpoint (no bearer token required)</summary>
    public Task<object?> AiAgentPublicMessage(object? body) =>
        _client.Request("POST", "/api/v1/ai-agent/public/messages", body: body);

    /// <summary>GET /api/v1/ai-agent/runtime/health · operationId: aiAgent_health · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AiAgentHealth() =>
        _client.Request("GET", "/api/v1/ai-agent/runtime/health");

    /// <summary>GET /api/v1/ai-agent/sessions · operationId: aiAgent_listSessions · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AiAgentListSessions() =>
        _client.Request("GET", "/api/v1/ai-agent/sessions");

    /// <summary>POST /api/v1/ai-agent/sessions · operationId: aiAgent_createSession · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AiAgentCreateSession(object? body) =>
        _client.Request("POST", "/api/v1/ai-agent/sessions", body: body);

    /// <summary>GET /api/v1/ai-agent/sessions/{sessionId}/messages · operationId: aiAgent_history · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AiAgentHistory(string sessionId) =>
        _client.Request("GET", "/api/v1/ai-agent/sessions/{sessionId}/messages", new Dictionary<string, object?> { ["sessionId"] = sessionId });

    /// <summary>POST /api/v1/ai-agent/sessions/{sessionId}/messages · operationId: aiAgent_sendMessage · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AiAgentSendMessage(string sessionId, object? body) =>
        _client.Request("POST", "/api/v1/ai-agent/sessions/{sessionId}/messages", new Dictionary<string, object?> { ["sessionId"] = sessionId }, body: body);

    /// <summary>POST /api/v1/ai-agent/sessions/{sessionId}/messages/{messageId}/approve · operationId: aiAgent_approve · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AiAgentApprove(string sessionId, string messageId, object? body) =>
        _client.Request("POST", "/api/v1/ai-agent/sessions/{sessionId}/messages/{messageId}/approve", new Dictionary<string, object?> { ["sessionId"] = sessionId, ["messageId"] = messageId }, body: body);

    /// <summary>POST /api/v1/ai-agent/sessions/{sessionId}/messages/{messageId}/confirm · operationId: aiAgent_approve_2 · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AiAgentApprove_2(string sessionId, string messageId, object? body) =>
        _client.Request("POST", "/api/v1/ai-agent/sessions/{sessionId}/messages/{messageId}/confirm", new Dictionary<string, object?> { ["sessionId"] = sessionId, ["messageId"] = messageId }, body: body);

    /// <summary>GET /api/v1/ai-agent/tools · operationId: aiAgent_tools · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AiAgentTools() =>
        _client.Request("GET", "/api/v1/ai-agent/tools");

    /// <summary>GET /api/v1/ai-agents/agents/{agentId}/memories · operationId: aiAgentOs_listMemories · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AiAgentOsListMemories(string agentId) =>
        _client.Request("GET", "/api/v1/ai-agents/agents/{agentId}/memories", new Dictionary<string, object?> { ["agentId"] = agentId });

    /// <summary>POST /api/v1/ai-agents/customer-care-workforce · operationId: aiAgentOs_registerWorkforce · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AiAgentOsRegisterWorkforce(object? body) =>
        _client.Request("POST", "/api/v1/ai-agents/customer-care-workforce", body: body);

    /// <summary>GET /api/v1/ai-agents/departments · operationId: aiAgentOs_listDepartments · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AiAgentOsListDepartments() =>
        _client.Request("GET", "/api/v1/ai-agents/departments");

    /// <summary>POST /api/v1/ai-agents/departments · operationId: aiAgentOs_createDepartment · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AiAgentOsCreateDepartment(object? body) =>
        _client.Request("POST", "/api/v1/ai-agents/departments", body: body);

    /// <summary>POST /api/v1/ai-agents/memories · operationId: aiAgentOs_addMemory · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AiAgentOsAddMemory(object? body) =>
        _client.Request("POST", "/api/v1/ai-agents/memories", body: body);

    /// <summary>POST /api/v1/ai-agents/metrics · operationId: aiAgentOs_recordMetric · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AiAgentOsRecordMetric(object? body) =>
        _client.Request("POST", "/api/v1/ai-agents/metrics", body: body);

    /// <summary>POST /api/v1/ai-agents/permissions · operationId: aiAgentOs_grantPermission · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AiAgentOsGrantPermission(object? body) =>
        _client.Request("POST", "/api/v1/ai-agents/permissions", body: body);

    /// <summary>POST /api/v1/ai-agents/prompt-versions · operationId: aiAgentOs_addPromptVersion · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AiAgentOsAddPromptVersion(object? body) =>
        _client.Request("POST", "/api/v1/ai-agents/prompt-versions", body: body);

    /// <summary>POST /api/v1/ai-agents/sessions · operationId: aiAgentOs_openSession · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AiAgentOsOpenSession(object? body) =>
        _client.Request("POST", "/api/v1/ai-agents/sessions", body: body);

    /// <summary>POST /api/v1/ai-agents/sessions/{id}/handoff · operationId: aiAgentOs_handoff · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AiAgentOsHandoff(string id, object? body) =>
        _client.Request("POST", "/api/v1/ai-agents/sessions/{id}/handoff", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/ai-agents/tools · operationId: aiAgentOs_addTool · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AiAgentOsAddTool(object? body) =>
        _client.Request("POST", "/api/v1/ai-agents/tools", body: body);

    /// <summary>POST /api/v1/ai-agents/visual-discovery · operationId: aiAgentOs_visualDiscovery · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AiAgentOsVisualDiscovery(object? body) =>
        _client.Request("POST", "/api/v1/ai-agents/visual-discovery", body: body);

    /// <summary>GET /api/v1/ai-audit-logs · operationId: aiAuditLog_get_ · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AiAuditLogGet() =>
        _client.Request("GET", "/api/v1/ai-audit-logs");

    /// <summary>POST /api/v1/ai-audit-logs · operationId: aiAuditLog_post_ · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AiAuditLogPost(object? body) =>
        _client.Request("POST", "/api/v1/ai-audit-logs", body: body);

    /// <summary>GET /api/v1/ai-audit-logs/{id} · operationId: aiAuditLog_get_id · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AiAuditLogGetId(string id) =>
        _client.Request("GET", "/api/v1/ai-audit-logs/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>DELETE /api/v1/ai-audit-logs/{id} · operationId: aiAuditLog_delete_id · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AiAuditLogDeleteId(string id) =>
        _client.Request("DELETE", "/api/v1/ai-audit-logs/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>GET /api/v1/ai-audit-logs/by-date · operationId: aiAuditLog_get_by_date · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AiAuditLogGetByDate() =>
        _client.Request("GET", "/api/v1/ai-audit-logs/by-date");

    /// <summary>GET /api/v1/ai-audit-logs/high-risk · operationId: aiAuditLog_get_high_risk · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AiAuditLogGetHighRisk() =>
        _client.Request("GET", "/api/v1/ai-audit-logs/high-risk");

    /// <summary>POST /api/v1/ai-commerce-assistant/messages/{messageId}/feedback · operationId: commerceAssistant_feedbackHandler · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CommerceAssistantFeedbackHandler(string messageId, object? body) =>
        _client.Request("POST", "/api/v1/ai-commerce-assistant/messages/{messageId}/feedback", new Dictionary<string, object?> { ["messageId"] = messageId }, body: body);

    /// <summary>GET /api/v1/ai-commerce-assistant/sessions · operationId: commerceAssistant_listSessionsHandler · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CommerceAssistantListSessionsHandler() =>
        _client.Request("GET", "/api/v1/ai-commerce-assistant/sessions");

    /// <summary>POST /api/v1/ai-commerce-assistant/sessions · operationId: commerceAssistant_createSessionHandler · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CommerceAssistantCreateSessionHandler(object? body) =>
        _client.Request("POST", "/api/v1/ai-commerce-assistant/sessions", body: body);

    /// <summary>GET /api/v1/ai-commerce-assistant/sessions/{sessionKey} · operationId: commerceAssistant_getSessionHandler · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CommerceAssistantGetSessionHandler(string sessionKey) =>
        _client.Request("GET", "/api/v1/ai-commerce-assistant/sessions/{sessionKey}", new Dictionary<string, object?> { ["sessionKey"] = sessionKey });

    /// <summary>POST /api/v1/ai-commerce-assistant/sessions/{sessionKey}/escalate · operationId: commerceAssistant_escalateHandler · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CommerceAssistantEscalateHandler(string sessionKey, object? body) =>
        _client.Request("POST", "/api/v1/ai-commerce-assistant/sessions/{sessionKey}/escalate", new Dictionary<string, object?> { ["sessionKey"] = sessionKey }, body: body);

    /// <summary>POST /api/v1/ai-commerce-assistant/sessions/{sessionKey}/messages · operationId: commerceAssistant_sendMessageHandler · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CommerceAssistantSendMessageHandler(string sessionKey, object? body) =>
        _client.Request("POST", "/api/v1/ai-commerce-assistant/sessions/{sessionKey}/messages", new Dictionary<string, object?> { ["sessionKey"] = sessionKey }, body: body);

    /// <summary>GET /api/v1/ai-community-assistants · operationId: aiCommunityAssistant_get_ · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AiCommunityAssistantGet() =>
        _client.Request("GET", "/api/v1/ai-community-assistants");

    /// <summary>POST /api/v1/ai-community-assistants · operationId: aiCommunityAssistant_post_ · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AiCommunityAssistantPost(object? body) =>
        _client.Request("POST", "/api/v1/ai-community-assistants", body: body);

    /// <summary>GET /api/v1/ai-community-assistants/{id} · operationId: aiCommunityAssistant_get_id · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AiCommunityAssistantGetId(string id) =>
        _client.Request("GET", "/api/v1/ai-community-assistants/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>PATCH /api/v1/ai-community-assistants/{id} · operationId: aiCommunityAssistant_patch_id · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AiCommunityAssistantPatchId(string id, object? body) =>
        _client.Request("PATCH", "/api/v1/ai-community-assistants/{id}", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>DELETE /api/v1/ai-community-assistants/{id} · operationId: aiCommunityAssistant_delete_id · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AiCommunityAssistantDeleteId(string id) =>
        _client.Request("DELETE", "/api/v1/ai-community-assistants/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>PATCH /api/v1/ai-community-assistants/{id}/toggle · operationId: aiCommunityAssistant_patch_id_toggle · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AiCommunityAssistantPatchIdToggle(string id, object? body) =>
        _client.Request("PATCH", "/api/v1/ai-community-assistants/{id}/toggle", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/ai-learning-assistants · operationId: aiLearningAssistant_get_ · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AiLearningAssistantGet() =>
        _client.Request("GET", "/api/v1/ai-learning-assistants");

    /// <summary>POST /api/v1/ai-learning-assistants · operationId: aiLearningAssistant_post_ · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AiLearningAssistantPost(object? body) =>
        _client.Request("POST", "/api/v1/ai-learning-assistants", body: body);

    /// <summary>GET /api/v1/ai-learning-assistants/{id} · operationId: aiLearningAssistant_get_id · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AiLearningAssistantGetId(string id) =>
        _client.Request("GET", "/api/v1/ai-learning-assistants/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>PATCH /api/v1/ai-learning-assistants/{id} · operationId: aiLearningAssistant_patch_id · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AiLearningAssistantPatchId(string id, object? body) =>
        _client.Request("PATCH", "/api/v1/ai-learning-assistants/{id}", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>DELETE /api/v1/ai-learning-assistants/{id} · operationId: aiLearningAssistant_delete_id · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AiLearningAssistantDeleteId(string id) =>
        _client.Request("DELETE", "/api/v1/ai-learning-assistants/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>GET /api/v1/ai-model-versions · operationId: aiModelVersion_get_ · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AiModelVersionGet() =>
        _client.Request("GET", "/api/v1/ai-model-versions");

    /// <summary>POST /api/v1/ai-model-versions · operationId: aiModelVersion_post_ · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AiModelVersionPost(object? body) =>
        _client.Request("POST", "/api/v1/ai-model-versions", body: body);

    /// <summary>GET /api/v1/ai-model-versions/{id} · operationId: aiModelVersion_get_id · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AiModelVersionGetId(string id) =>
        _client.Request("GET", "/api/v1/ai-model-versions/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>PATCH /api/v1/ai-model-versions/{id} · operationId: aiModelVersion_patch_id · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AiModelVersionPatchId(string id, object? body) =>
        _client.Request("PATCH", "/api/v1/ai-model-versions/{id}", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>DELETE /api/v1/ai-model-versions/{id} · operationId: aiModelVersion_delete_id · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AiModelVersionDeleteId(string id) =>
        _client.Request("DELETE", "/api/v1/ai-model-versions/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>GET /api/v1/ai-model-versions/latest/{modelId} · operationId: aiModelVersion_get_latest_modelId · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AiModelVersionGetLatestModelId(string modelId) =>
        _client.Request("GET", "/api/v1/ai-model-versions/latest/{modelId}", new Dictionary<string, object?> { ["modelId"] = modelId });

    /// <summary>GET /api/v1/ai-soc/agents · operationId: aiSOC_listAgents · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AiSOCListAgents() =>
        _client.Request("GET", "/api/v1/ai-soc/agents");

    /// <summary>POST /api/v1/ai-soc/agents · operationId: aiSOC_spawnAgent · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AiSOCSpawnAgent(object? body) =>
        _client.Request("POST", "/api/v1/ai-soc/agents", body: body);

    /// <summary>POST /api/v1/ai-soc/agents/{id}/heartbeat · operationId: aiSOC_heartbeatAgent · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AiSOCHeartbeatAgent(string id, object? body) =>
        _client.Request("POST", "/api/v1/ai-soc/agents/{id}/heartbeat", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/ai-soc/agents/{id}/retire · operationId: aiSOC_retireAgent · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AiSOCRetireAgent(string id, object? body) =>
        _client.Request("POST", "/api/v1/ai-soc/agents/{id}/retire", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/ai-soc/behavior-profiles · operationId: aiSOC_upsertBehavior · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AiSOCUpsertBehavior(object? body) =>
        _client.Request("POST", "/api/v1/ai-soc/behavior-profiles", body: body);

    /// <summary>GET /api/v1/ai-soc/dashboard · operationId: aiSOC_dashboard · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AiSOCDashboard() =>
        _client.Request("GET", "/api/v1/ai-soc/dashboard");

    /// <summary>POST /api/v1/ai-soc/device-profiles · operationId: aiSOC_upsertDevice · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AiSOCUpsertDevice(object? body) =>
        _client.Request("POST", "/api/v1/ai-soc/device-profiles", body: body);

    /// <summary>GET /api/v1/ai-soc/events · operationId: aiSOC_listEvents · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AiSOCListEvents() =>
        _client.Request("GET", "/api/v1/ai-soc/events");

    /// <summary>POST /api/v1/ai-soc/events · operationId: aiSOC_createEvent · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AiSOCCreateEvent(object? body) =>
        _client.Request("POST", "/api/v1/ai-soc/events", body: body);

    /// <summary>GET /api/v1/ai-soc/feeds · operationId: aiSOC_listFeeds · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AiSOCListFeeds() =>
        _client.Request("GET", "/api/v1/ai-soc/feeds");

    /// <summary>POST /api/v1/ai-soc/feeds · operationId: aiSOC_registerFeed · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AiSOCRegisterFeed(object? body) =>
        _client.Request("POST", "/api/v1/ai-soc/feeds", body: body);

    /// <summary>PUT /api/v1/ai-soc/feeds/{id}/update · operationId: aiSOC_updateFeed · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AiSOCUpdateFeed(string id, object? body) =>
        _client.Request("PUT", "/api/v1/ai-soc/feeds/{id}/update", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/ai-soc/incidents · operationId: aiSOC_createIncident · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AiSOCCreateIncident(object? body) =>
        _client.Request("POST", "/api/v1/ai-soc/incidents", body: body);

    /// <summary>PUT /api/v1/ai-soc/incidents/{id}/resolve · operationId: aiSOC_resolveIncident · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AiSOCResolveIncident(string id, object? body) =>
        _client.Request("PUT", "/api/v1/ai-soc/incidents/{id}/resolve", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/ai-soc/predictions · operationId: aiSOC_listPredictions · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AiSOCListPredictions() =>
        _client.Request("GET", "/api/v1/ai-soc/predictions");

    /// <summary>POST /api/v1/ai-soc/predictions · operationId: aiSOC_createPrediction · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AiSOCCreatePrediction(object? body) =>
        _client.Request("POST", "/api/v1/ai-soc/predictions", body: body);

    /// <summary>GET /api/v1/ai-soc/reports · operationId: aiSOC_listReports · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AiSOCListReports() =>
        _client.Request("GET", "/api/v1/ai-soc/reports");

    /// <summary>POST /api/v1/ai-soc/reports · operationId: aiSOC_generateReport · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AiSOCGenerateReport(object? body) =>
        _client.Request("POST", "/api/v1/ai-soc/reports", body: body);

    /// <summary>POST /api/v1/ai-soc/responses · operationId: aiSOC_executeResponse · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AiSOCExecuteResponse(object? body) =>
        _client.Request("POST", "/api/v1/ai-soc/responses", body: body);

    /// <summary>GET /api/v1/ai-soc/risk/users/{userId} · operationId: aiSOC_userRisk · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AiSOCUserRisk(string userId) =>
        _client.Request("GET", "/api/v1/ai-soc/risk/users/{userId}", new Dictionary<string, object?> { ["userId"] = userId });

    /// <summary>GET /api/v1/ai-training-datasets · operationId: aiTrainingDataset_get_ · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AiTrainingDatasetGet() =>
        _client.Request("GET", "/api/v1/ai-training-datasets");

    /// <summary>POST /api/v1/ai-training-datasets · operationId: aiTrainingDataset_post_ · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AiTrainingDatasetPost(object? body) =>
        _client.Request("POST", "/api/v1/ai-training-datasets", body: body);

    /// <summary>GET /api/v1/ai-training-datasets/{id} · operationId: aiTrainingDataset_get_id · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AiTrainingDatasetGetId(string id) =>
        _client.Request("GET", "/api/v1/ai-training-datasets/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>PATCH /api/v1/ai-training-datasets/{id} · operationId: aiTrainingDataset_patch_id · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AiTrainingDatasetPatchId(string id, object? body) =>
        _client.Request("PATCH", "/api/v1/ai-training-datasets/{id}", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>DELETE /api/v1/ai-training-datasets/{id} · operationId: aiTrainingDataset_delete_id · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AiTrainingDatasetDeleteId(string id) =>
        _client.Request("DELETE", "/api/v1/ai-training-datasets/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>GET /api/v1/ai-training-datasets/by-size · operationId: aiTrainingDataset_get_by_size · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AiTrainingDatasetGetBySize() =>
        _client.Request("GET", "/api/v1/ai-training-datasets/by-size");

    /// <summary>GET /api/v1/ai-training-datasets/statistics · operationId: aiTrainingDataset_get_statistics · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AiTrainingDatasetGetStatistics() =>
        _client.Request("GET", "/api/v1/ai-training-datasets/statistics");

    /// <summary>PATCH /api/v1/ai-workforce/agents/{agentType} · operationId: aiWorkforce_setAgentStatus · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AiWorkforceSetAgentStatus(string agentType, object? body) =>
        _client.Request("PATCH", "/api/v1/ai-workforce/agents/{agentType}", new Dictionary<string, object?> { ["agentType"] = agentType }, body: body);

    /// <summary>PUT /api/v1/ai-workforce/agents/{agentType}/tools · operationId: aiWorkforce_setAgentTool · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AiWorkforceSetAgentTool(string agentType, object? body) =>
        _client.Request("PUT", "/api/v1/ai-workforce/agents/{agentType}/tools", new Dictionary<string, object?> { ["agentType"] = agentType }, body: body);

    /// <summary>GET /api/v1/ai-workforce/audit · operationId: aiWorkforce_auditTrail · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AiWorkforceAuditTrail() =>
        _client.Request("GET", "/api/v1/ai-workforce/audit");

    /// <summary>GET /api/v1/ai-workforce/autonomy · operationId: aiWorkforce_autonomyOverview · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AiWorkforceAutonomyOverview() =>
        _client.Request("GET", "/api/v1/ai-workforce/autonomy");

    /// <summary>GET /api/v1/ai-workforce/findings · operationId: aiWorkforce_listFindings · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AiWorkforceListFindings() =>
        _client.Request("GET", "/api/v1/ai-workforce/findings");

    /// <summary>POST /api/v1/ai-workforce/findings/{id}/resolve · operationId: aiWorkforce_resolveFinding · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AiWorkforceResolveFinding(string id, object? body) =>
        _client.Request("POST", "/api/v1/ai-workforce/findings/{id}/resolve", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/ai-workforce/goals · operationId: aiWorkforce_listGoals · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AiWorkforceListGoals() =>
        _client.Request("GET", "/api/v1/ai-workforce/goals");

    /// <summary>POST /api/v1/ai-workforce/goals · operationId: aiWorkforce_createGoal · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AiWorkforceCreateGoal(object? body) =>
        _client.Request("POST", "/api/v1/ai-workforce/goals", body: body);

    /// <summary>GET /api/v1/ai-workforce/goals/{id} · operationId: aiWorkforce_getGoal · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AiWorkforceGetGoal(string id) =>
        _client.Request("GET", "/api/v1/ai-workforce/goals/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>POST /api/v1/ai-workforce/goals/{id}/approve · operationId: aiWorkforce_approveGoalPlan · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AiWorkforceApproveGoalPlan(string id, object? body) =>
        _client.Request("POST", "/api/v1/ai-workforce/goals/{id}/approve", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/ai-workforce/goals/{id}/cancel · operationId: aiWorkforce_cancelGoal · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AiWorkforceCancelGoal(string id, object? body) =>
        _client.Request("POST", "/api/v1/ai-workforce/goals/{id}/cancel", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/ai-workforce/goals/{id}/reject · operationId: aiWorkforce_rejectGoalPlan · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AiWorkforceRejectGoalPlan(string id, object? body) =>
        _client.Request("POST", "/api/v1/ai-workforce/goals/{id}/reject", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/ai-workforce/goals/{id}/run · operationId: aiWorkforce_runGoal · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AiWorkforceRunGoal(string id, object? body) =>
        _client.Request("POST", "/api/v1/ai-workforce/goals/{id}/run", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/ai-workforce/halt · operationId: aiWorkforce_getHalt · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AiWorkforceGetHalt() =>
        _client.Request("GET", "/api/v1/ai-workforce/halt");

    /// <summary>POST /api/v1/ai-workforce/halt · operationId: aiWorkforce_setHalt · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AiWorkforceSetHalt(object? body) =>
        _client.Request("POST", "/api/v1/ai-workforce/halt", body: body);

    /// <summary>GET /api/v1/ai-workforce/insights · operationId: aiWorkforce_learningInsights · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AiWorkforceLearningInsights() =>
        _client.Request("GET", "/api/v1/ai-workforce/insights");

    /// <summary>GET /api/v1/ai-workforce/messages · operationId: aiWorkforce_listAgentMessages · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AiWorkforceListAgentMessages() =>
        _client.Request("GET", "/api/v1/ai-workforce/messages");

    /// <summary>GET /api/v1/ai-workforce/overview · operationId: aiWorkforce_overview · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AiWorkforceOverview() =>
        _client.Request("GET", "/api/v1/ai-workforce/overview");

    /// <summary>GET /api/v1/ai-workforce/runtime · operationId: aiWorkforce_runtimeStatus · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AiWorkforceRuntimeStatus() =>
        _client.Request("GET", "/api/v1/ai-workforce/runtime");

    /// <summary>POST /api/v1/ai-workforce/sessions/{sessionKey}/resume · operationId: aiWorkforce_resumeSession · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AiWorkforceResumeSession(string sessionKey, object? body) =>
        _client.Request("POST", "/api/v1/ai-workforce/sessions/{sessionKey}/resume", new Dictionary<string, object?> { ["sessionKey"] = sessionKey }, body: body);

    /// <summary>POST /api/v1/ai-workforce/sweep · operationId: aiWorkforce_runSweep · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AiWorkforceRunSweep(object? body) =>
        _client.Request("POST", "/api/v1/ai-workforce/sweep", body: body);

    /// <summary>GET /api/v1/ai-workforce/tasks · operationId: aiWorkforce_listTasks · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AiWorkforceListTasks() =>
        _client.Request("GET", "/api/v1/ai-workforce/tasks");

    /// <summary>POST /api/v1/ai-workforce/tasks · operationId: aiWorkforce_submitTask · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AiWorkforceSubmitTask(object? body) =>
        _client.Request("POST", "/api/v1/ai-workforce/tasks", body: body);

    /// <summary>GET /api/v1/ai-workforce/tasks/{id} · operationId: aiWorkforce_getTask · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AiWorkforceGetTask(string id) =>
        _client.Request("GET", "/api/v1/ai-workforce/tasks/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>POST /api/v1/ai-workforce/tasks/{id}/approve · operationId: aiWorkforce_approveTask · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AiWorkforceApproveTask(string id, object? body) =>
        _client.Request("POST", "/api/v1/ai-workforce/tasks/{id}/approve", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/ai-workforce/tasks/{id}/cancel · operationId: aiWorkforce_cancelTask · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AiWorkforceCancelTask(string id, object? body) =>
        _client.Request("POST", "/api/v1/ai-workforce/tasks/{id}/cancel", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/ai-workforce/tasks/{id}/handoff · operationId: aiWorkforce_handoffTask · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AiWorkforceHandoffTask(string id, object? body) =>
        _client.Request("POST", "/api/v1/ai-workforce/tasks/{id}/handoff", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/ai-workforce/tasks/{id}/reject · operationId: aiWorkforce_rejectTask · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AiWorkforceRejectTask(string id, object? body) =>
        _client.Request("POST", "/api/v1/ai-workforce/tasks/{id}/reject", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/ai-workforce/tasks/{id}/run · operationId: aiWorkforce_runTask · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AiWorkforceRunTask(string id, object? body) =>
        _client.Request("POST", "/api/v1/ai-workforce/tasks/{id}/run", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/ai-workforce/tasks/{id}/summarize · operationId: aiWorkforce_summarizeTask · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AiWorkforceSummarizeTask(string id, object? body) =>
        _client.Request("POST", "/api/v1/ai-workforce/tasks/{id}/summarize", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/ai/assistant/capabilities · operationId: aiAssistant_capabilities · public endpoint (no bearer token required)</summary>
    public Task<object?> AiAssistantCapabilities() =>
        _client.Request("GET", "/api/v1/ai/assistant/capabilities");

    /// <summary>GET /api/v1/ai/assistant/health · operationId: aiAssistant_health · public endpoint (no bearer token required)</summary>
    public Task<object?> AiAssistantHealth() =>
        _client.Request("GET", "/api/v1/ai/assistant/health");

    /// <summary>DELETE /api/v1/ai/assistant/history · operationId: aiAssistant_clearHistory · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AiAssistantClearHistory() =>
        _client.Request("DELETE", "/api/v1/ai/assistant/history");

    /// <summary>GET /api/v1/ai/assistant/preferences · operationId: aiAssistant_preferences · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AiAssistantPreferences() =>
        _client.Request("GET", "/api/v1/ai/assistant/preferences");

    /// <summary>POST /api/v1/ai/assistant/preferences · operationId: aiAssistant_setPreferences · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AiAssistantSetPreferences(object? body) =>
        _client.Request("POST", "/api/v1/ai/assistant/preferences", body: body);

    /// <summary>POST /api/v1/ai/assistant/public/multimodal/turn · operationId: aiAssistant_multimodalTurn · public endpoint (no bearer token required)</summary>
    public Task<object?> AiAssistantMultimodalTurn(object? body) =>
        _client.Request("POST", "/api/v1/ai/assistant/public/multimodal/turn", body: body);

    /// <summary>POST /api/v1/ai/assistant/public/turn · operationId: aiAssistant_publicTurn · public endpoint (no bearer token required)</summary>
    public Task<object?> AiAssistantPublicTurn(object? body) =>
        _client.Request("POST", "/api/v1/ai/assistant/public/turn", body: body);

    /// <summary>POST /api/v1/ai/assistant/retention/purge · operationId: aiAssistant_retentionPurge · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AiAssistantRetentionPurge(object? body) =>
        _client.Request("POST", "/api/v1/ai/assistant/retention/purge", body: body);

    /// <summary>GET /api/v1/ai/assistant/sessions · operationId: aiAssistant_sessions · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AiAssistantSessions() =>
        _client.Request("GET", "/api/v1/ai/assistant/sessions");

    /// <summary>GET /api/v1/ai/assistant/sessions/{id} · operationId: aiAssistant_sessionHistory · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AiAssistantSessionHistory(string id) =>
        _client.Request("GET", "/api/v1/ai/assistant/sessions/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>POST /api/v1/ai/assistant/sessions/{id}/messages/{messageId}/confirm · operationId: aiAssistant_confirm · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AiAssistantConfirm(string id, string messageId, object? body) =>
        _client.Request("POST", "/api/v1/ai/assistant/sessions/{id}/messages/{messageId}/confirm", new Dictionary<string, object?> { ["id"] = id, ["messageId"] = messageId }, body: body);

    /// <summary>POST /api/v1/ai/assistant/turn · operationId: aiAssistant_turn · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AiAssistantTurn(object? body) =>
        _client.Request("POST", "/api/v1/ai/assistant/turn", body: body);

    /// <summary>GET /api/v1/aml-monitoring · operationId: amlTransactionMonitoring_get_ · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AmlTransactionMonitoringGet() =>
        _client.Request("GET", "/api/v1/aml-monitoring");

    /// <summary>POST /api/v1/aml-monitoring · operationId: amlTransactionMonitoring_post_ · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AmlTransactionMonitoringPost(object? body) =>
        _client.Request("POST", "/api/v1/aml-monitoring", body: body);

    /// <summary>GET /api/v1/aml-monitoring/{id} · operationId: amlTransactionMonitoring_get_id · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AmlTransactionMonitoringGetId(string id) =>
        _client.Request("GET", "/api/v1/aml-monitoring/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>PATCH /api/v1/aml-monitoring/{id} · operationId: amlTransactionMonitoring_patch_id · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AmlTransactionMonitoringPatchId(string id, object? body) =>
        _client.Request("PATCH", "/api/v1/aml-monitoring/{id}", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>DELETE /api/v1/aml-monitoring/{id} · operationId: amlTransactionMonitoring_delete_id · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AmlTransactionMonitoringDeleteId(string id) =>
        _client.Request("DELETE", "/api/v1/aml-monitoring/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>GET /api/v1/aml-monitoring/high-risk · operationId: amlTransactionMonitoring_get_high_risk · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AmlTransactionMonitoringGetHighRisk() =>
        _client.Request("GET", "/api/v1/aml-monitoring/high-risk");

    /// <summary>GET /api/v1/aml-monitoring/statistics · operationId: amlTransactionMonitoring_get_statistics · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AmlTransactionMonitoringGetStatistics() =>
        _client.Request("GET", "/api/v1/aml-monitoring/statistics");

    /// <summary>GET /api/v1/analytics/admin/events · operationId: analytics_listEvents · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AnalyticsListEvents() =>
        _client.Request("GET", "/api/v1/analytics/admin/events");

    /// <summary>GET /api/v1/analytics/admin/stats · operationId: analytics_adminPlatformStats · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AnalyticsAdminPlatformStats() =>
        _client.Request("GET", "/api/v1/analytics/admin/stats");

    /// <summary>GET /api/v1/analytics/google-ads/config · operationId: analytics_googleAdsConfig · public endpoint (no bearer token required)</summary>
    public Task<object?> AnalyticsGoogleAdsConfig() =>
        _client.Request("GET", "/api/v1/analytics/google-ads/config");

    /// <summary>POST /api/v1/analytics/google-ads/conversions/claim · operationId: analytics_claimGoogleAdsConversions · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AnalyticsClaimGoogleAdsConversions(object? body) =>
        _client.Request("POST", "/api/v1/analytics/google-ads/conversions/claim", body: body);

    /// <summary>GET /api/v1/analytics/google-analytics/config · operationId: analytics_googleAnalyticsConfig · public endpoint (no bearer token required)</summary>
    public Task<object?> AnalyticsGoogleAnalyticsConfig() =>
        _client.Request("GET", "/api/v1/analytics/google-analytics/config");

    /// <summary>POST /api/v1/analytics/google-analytics/events/claim · operationId: analytics_claimGoogleAnalyticsEvents · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AnalyticsClaimGoogleAnalyticsEvents(object? body) =>
        _client.Request("POST", "/api/v1/analytics/google-analytics/events/claim", body: body);

    /// <summary>GET /api/v1/analytics/google-analytics/products/screen · operationId: analytics_screenGoogleAnalyticsProducts · public endpoint (no bearer token required)</summary>
    public Task<object?> AnalyticsScreenGoogleAnalyticsProducts() =>
        _client.Request("GET", "/api/v1/analytics/google-analytics/products/screen");

    /// <summary>GET /api/v1/analytics/meta-pixel/config · operationId: analytics_metaPixelConfig · public endpoint (no bearer token required)</summary>
    public Task<object?> AnalyticsMetaPixelConfig() =>
        _client.Request("GET", "/api/v1/analytics/meta-pixel/config");

    /// <summary>POST /api/v1/analytics/meta-pixel/conversions/claim · operationId: analytics_claimMetaPixelConversions · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AnalyticsClaimMetaPixelConversions(object? body) =>
        _client.Request("POST", "/api/v1/analytics/meta-pixel/conversions/claim", body: body);

    /// <summary>GET /api/v1/analytics/tiktok-pixel/config · operationId: analytics_tiktokPixelConfig · public endpoint (no bearer token required)</summary>
    public Task<object?> AnalyticsTiktokPixelConfig() =>
        _client.Request("GET", "/api/v1/analytics/tiktok-pixel/config");

    /// <summary>POST /api/v1/analytics/tiktok-pixel/conversions/claim · operationId: analytics_claimTikTokPixelConversions · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AnalyticsClaimTikTokPixelConversions(object? body) =>
        _client.Request("POST", "/api/v1/analytics/tiktok-pixel/conversions/claim", body: body);

    /// <summary>POST /api/v1/analytics/tiktok-pixel/diagnostics · operationId: analytics_reportTikTokPixelDiagnostics · public endpoint (no bearer token required)</summary>
    public Task<object?> AnalyticsReportTikTokPixelDiagnostics(object? body) =>
        _client.Request("POST", "/api/v1/analytics/tiktok-pixel/diagnostics", body: body);

    /// <summary>POST /api/v1/analytics/track · operationId: analytics_trackEvent · public endpoint (no bearer token required)</summary>
    public Task<object?> AnalyticsTrackEvent(object? body) =>
        _client.Request("POST", "/api/v1/analytics/track", body: body);

    /// <summary>GET /api/v1/analytics/vendor/dashboard · operationId: analytics_vendorDashboard · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AnalyticsVendorDashboard() =>
        _client.Request("GET", "/api/v1/analytics/vendor/dashboard");

    /// <summary>GET /api/v1/analytics/vendor/products/{productId} · operationId: analytics_productPerformance · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AnalyticsProductPerformance(string productId) =>
        _client.Request("GET", "/api/v1/analytics/vendor/products/{productId}", new Dictionary<string, object?> { ["productId"] = productId });

    /// <summary>GET /api/v1/animal-marketplace/analytics · operationId: animalMarketplace_getAnalytics · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AnimalMarketplaceGetAnalytics() =>
        _client.Request("GET", "/api/v1/animal-marketplace/analytics");

    /// <summary>POST /api/v1/animal-marketplace/assistant/search · operationId: animalMarketplace_searchAssistant · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AnimalMarketplaceSearchAssistant(object? body) =>
        _client.Request("POST", "/api/v1/animal-marketplace/assistant/search", body: body);

    /// <summary>GET /api/v1/animal-marketplace/listings · operationId: animalMarketplace_listAnimalListings · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AnimalMarketplaceListAnimalListings() =>
        _client.Request("GET", "/api/v1/animal-marketplace/listings");

    /// <summary>GET /api/v1/animal-marketplace/listings/{productId} · operationId: animalMarketplace_getAnimalListing · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AnimalMarketplaceGetAnimalListing(string productId) =>
        _client.Request("GET", "/api/v1/animal-marketplace/listings/{productId}", new Dictionary<string, object?> { ["productId"] = productId });

    /// <summary>POST /api/v1/animal-marketplace/listings/{productId}/review · operationId: animalMarketplace_reviewListing · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AnimalMarketplaceReviewListing(string productId, object? body) =>
        _client.Request("POST", "/api/v1/animal-marketplace/listings/{productId}/review", new Dictionary<string, object?> { ["productId"] = productId }, body: body);

    /// <summary>POST /api/v1/animal-marketplace/orders/{orderId}/fulfillment · operationId: animalMarketplace_updateFulfillment · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AnimalMarketplaceUpdateFulfillment(string orderId, object? body) =>
        _client.Request("POST", "/api/v1/animal-marketplace/orders/{orderId}/fulfillment", new Dictionary<string, object?> { ["orderId"] = orderId }, body: body);

    /// <summary>GET /api/v1/animal-marketplace/policy · operationId: animalMarketplace_getPolicy · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AnimalMarketplaceGetPolicy() =>
        _client.Request("GET", "/api/v1/animal-marketplace/policy");

    /// <summary>PUT /api/v1/animal-marketplace/policy · operationId: animalMarketplace_upsertPolicy · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AnimalMarketplaceUpsertPolicy(object? body) =>
        _client.Request("PUT", "/api/v1/animal-marketplace/policy", body: body);

    /// <summary>POST /api/v1/animal-marketplace/products/{productId}/listing · operationId: animalMarketplace_createAnimalListing · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AnimalMarketplaceCreateAnimalListing(string productId, object? body) =>
        _client.Request("POST", "/api/v1/animal-marketplace/products/{productId}/listing", new Dictionary<string, object?> { ["productId"] = productId }, body: body);

    /// <summary>POST /api/v1/animal-marketplace/sellers/{vendorId}/review · operationId: animalMarketplace_reviewSeller · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AnimalMarketplaceReviewSeller(string vendorId, object? body) =>
        _client.Request("POST", "/api/v1/animal-marketplace/sellers/{vendorId}/review", new Dictionary<string, object?> { ["vendorId"] = vendorId }, body: body);

    /// <summary>POST /api/v1/animal-marketplace/sellers/apply · operationId: animalMarketplace_applySeller · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AnimalMarketplaceApplySeller(object? body) =>
        _client.Request("POST", "/api/v1/animal-marketplace/sellers/apply", body: body);

    /// <summary>GET /api/v1/animal-marketplace/sellers/me · operationId: animalMarketplace_getMyEligibility · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AnimalMarketplaceGetMyEligibility() =>
        _client.Request("GET", "/api/v1/animal-marketplace/sellers/me");

    /// <summary>GET /api/v1/announcements · operationId: announcement_list · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AnnouncementList() =>
        _client.Request("GET", "/api/v1/announcements");

    /// <summary>POST /api/v1/announcements · operationId: announcement_create_2 · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AnnouncementCreate_2(object? body) =>
        _client.Request("POST", "/api/v1/announcements", body: body);

    /// <summary>PUT /api/v1/announcements/{id} · operationId: announcement_update · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AnnouncementUpdate(string id, object? body) =>
        _client.Request("PUT", "/api/v1/announcements/{id}", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/announcements/{id}/analytics · operationId: announcement_analytics · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AnnouncementAnalytics(string id) =>
        _client.Request("GET", "/api/v1/announcements/{id}/analytics", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>POST /api/v1/announcements/{id}/click · operationId: announcement_click · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AnnouncementClick(string id, object? body) =>
        _client.Request("POST", "/api/v1/announcements/{id}/click", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/announcements/{id}/dismiss · operationId: announcement_dismiss · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AnnouncementDismiss(string id, object? body) =>
        _client.Request("POST", "/api/v1/announcements/{id}/dismiss", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/announcements/{id}/dispatch · operationId: announcement_dispatch · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AnnouncementDispatch(string id, object? body) =>
        _client.Request("POST", "/api/v1/announcements/{id}/dispatch", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/announcements/{id}/impression · operationId: announcement_impression · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AnnouncementImpression(string id, object? body) =>
        _client.Request("POST", "/api/v1/announcements/{id}/impression", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/announcements/{id}/preview · operationId: announcement_preview · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AnnouncementPreview(string id) =>
        _client.Request("GET", "/api/v1/announcements/{id}/preview", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>POST /api/v1/announcements/{id}/status · operationId: announcement_setStatus · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AnnouncementSetStatus(string id, object? body) =>
        _client.Request("POST", "/api/v1/announcements/{id}/status", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/announcements/bar · operationId: announcement_bar · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AnnouncementBar() =>
        _client.Request("GET", "/api/v1/announcements/bar");

    /// <summary>GET /api/v1/announcements/campaigns/{campaign}/analytics · operationId: announcement_campaignAnalytics · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AnnouncementCampaignAnalytics(string campaign) =>
        _client.Request("GET", "/api/v1/announcements/campaigns/{campaign}/analytics", new Dictionary<string, object?> { ["campaign"] = campaign });

    /// <summary>POST /api/v1/announcements/click · operationId: announcement_campaignClick · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AnnouncementCampaignClick(object? body) =>
        _client.Request("POST", "/api/v1/announcements/click", body: body);

    /// <summary>POST /api/v1/announcements/vendors/me · operationId: announcement_create · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AnnouncementCreate(object? body) =>
        _client.Request("POST", "/api/v1/announcements/vendors/me", body: body);

    /// <summary>GET /api/v1/anomaly-detection · operationId: anomalyDetection_get_ · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AnomalyDetectionGet() =>
        _client.Request("GET", "/api/v1/anomaly-detection");

    /// <summary>POST /api/v1/anomaly-detection · operationId: anomalyDetection_post_ · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AnomalyDetectionPost(object? body) =>
        _client.Request("POST", "/api/v1/anomaly-detection", body: body);

    /// <summary>GET /api/v1/anomaly-detection/{id} · operationId: anomalyDetection_get_id · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AnomalyDetectionGetId(string id) =>
        _client.Request("GET", "/api/v1/anomaly-detection/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>PATCH /api/v1/anomaly-detection/{id} · operationId: anomalyDetection_patch_id · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AnomalyDetectionPatchId(string id, object? body) =>
        _client.Request("PATCH", "/api/v1/anomaly-detection/{id}", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>DELETE /api/v1/anomaly-detection/{id} · operationId: anomalyDetection_delete_id · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AnomalyDetectionDeleteId(string id) =>
        _client.Request("DELETE", "/api/v1/anomaly-detection/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>POST /api/v1/anomaly-detection/{id}/false-positive · operationId: anomalyDetection_post_id_false_positive · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AnomalyDetectionPostIdFalsePositive(string id, object? body) =>
        _client.Request("POST", "/api/v1/anomaly-detection/{id}/false-positive", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/anomaly-detection/{id}/resolve · operationId: anomalyDetection_post_id_resolve · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AnomalyDetectionPostIdResolve(string id, object? body) =>
        _client.Request("POST", "/api/v1/anomaly-detection/{id}/resolve", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/anomaly-detection/high-severity · operationId: anomalyDetection_get_high_severity · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AnomalyDetectionGetHighSeverity() =>
        _client.Request("GET", "/api/v1/anomaly-detection/high-severity");

    /// <summary>GET /api/v1/anomaly-detection/statistics · operationId: anomalyDetection_get_statistics · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AnomalyDetectionGetStatistics() =>
        _client.Request("GET", "/api/v1/anomaly-detection/statistics");

    /// <summary>GET /api/v1/api-gateways · operationId: apiGateway_get_ · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ApiGatewayGet() =>
        _client.Request("GET", "/api/v1/api-gateways");

    /// <summary>POST /api/v1/api-gateways · operationId: apiGateway_post_ · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ApiGatewayPost(object? body) =>
        _client.Request("POST", "/api/v1/api-gateways", body: body);

    /// <summary>GET /api/v1/api-gateways/{id} · operationId: apiGateway_get_id · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ApiGatewayGetId(string id) =>
        _client.Request("GET", "/api/v1/api-gateways/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>PATCH /api/v1/api-gateways/{id} · operationId: apiGateway_patch_id · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ApiGatewayPatchId(string id, object? body) =>
        _client.Request("PATCH", "/api/v1/api-gateways/{id}", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>DELETE /api/v1/api-gateways/{id} · operationId: apiGateway_delete_id · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ApiGatewayDeleteId(string id) =>
        _client.Request("DELETE", "/api/v1/api-gateways/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>GET /api/v1/api-keys · operationId: apiKey_get_ · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ApiKeyGet() =>
        _client.Request("GET", "/api/v1/api-keys");

    /// <summary>POST /api/v1/api-keys · operationId: apiKey_post_ · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ApiKeyPost(object? body) =>
        _client.Request("POST", "/api/v1/api-keys", body: body);

    /// <summary>GET /api/v1/api-keys/{id} · operationId: apiKey_get_id · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ApiKeyGetId(string id) =>
        _client.Request("GET", "/api/v1/api-keys/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>PATCH /api/v1/api-keys/{id} · operationId: apiKey_patch_id · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ApiKeyPatchId(string id, object? body) =>
        _client.Request("PATCH", "/api/v1/api-keys/{id}", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>DELETE /api/v1/api-keys/{id} · operationId: apiKey_delete_id · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ApiKeyDeleteId(string id) =>
        _client.Request("DELETE", "/api/v1/api-keys/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>GET /api/v1/api-keys/prefix/{keyPrefix} · operationId: apiKey_get_prefix_keyPrefix · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ApiKeyGetPrefixKeyPrefix(string keyPrefix) =>
        _client.Request("GET", "/api/v1/api-keys/prefix/{keyPrefix}", new Dictionary<string, object?> { ["keyPrefix"] = keyPrefix });

    /// <summary>GET /api/v1/api-lifecycles · operationId: apiLifecycle_get_ · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ApiLifecycleGet() =>
        _client.Request("GET", "/api/v1/api-lifecycles");

    /// <summary>POST /api/v1/api-lifecycles · operationId: apiLifecycle_post_ · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ApiLifecyclePost(object? body) =>
        _client.Request("POST", "/api/v1/api-lifecycles", body: body);

    /// <summary>GET /api/v1/api-lifecycles/{id} · operationId: apiLifecycle_get_id · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ApiLifecycleGetId(string id) =>
        _client.Request("GET", "/api/v1/api-lifecycles/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>PATCH /api/v1/api-lifecycles/{id} · operationId: apiLifecycle_patch_id · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ApiLifecyclePatchId(string id, object? body) =>
        _client.Request("PATCH", "/api/v1/api-lifecycles/{id}", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>DELETE /api/v1/api-lifecycles/{id} · operationId: apiLifecycle_delete_id · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ApiLifecycleDeleteId(string id) =>
        _client.Request("DELETE", "/api/v1/api-lifecycles/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>GET /api/v1/api-lifecycles/api/{apiId}/version/{version} · operationId: apiLifecycle_get_api_apiId_version_version · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ApiLifecycleGetApiApiIdVersionVersion(string apiId, string version) =>
        _client.Request("GET", "/api/v1/api-lifecycles/api/{apiId}/version/{version}", new Dictionary<string, object?> { ["apiId"] = apiId, ["version"] = version });

    /// <summary>GET /api/v1/api-marketplaces · operationId: apiMarketplace_get_ · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ApiMarketplaceGet() =>
        _client.Request("GET", "/api/v1/api-marketplaces");

    /// <summary>POST /api/v1/api-marketplaces · operationId: apiMarketplace_post_ · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ApiMarketplacePost(object? body) =>
        _client.Request("POST", "/api/v1/api-marketplaces", body: body);

    /// <summary>GET /api/v1/api-marketplaces/{id} · operationId: apiMarketplace_get_id · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ApiMarketplaceGetId(string id) =>
        _client.Request("GET", "/api/v1/api-marketplaces/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>PATCH /api/v1/api-marketplaces/{id} · operationId: apiMarketplace_patch_id · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ApiMarketplacePatchId(string id, object? body) =>
        _client.Request("PATCH", "/api/v1/api-marketplaces/{id}", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>DELETE /api/v1/api-marketplaces/{id} · operationId: apiMarketplace_delete_id · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ApiMarketplaceDeleteId(string id) =>
        _client.Request("DELETE", "/api/v1/api-marketplaces/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>GET /api/v1/api-marketplaces/api/{apiId} · operationId: apiMarketplace_get_api_apiId · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ApiMarketplaceGetApiApiId(string apiId) =>
        _client.Request("GET", "/api/v1/api-marketplaces/api/{apiId}", new Dictionary<string, object?> { ["apiId"] = apiId });

    /// <summary>GET /api/v1/api-monetization · operationId: apiMonetization_get_ · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ApiMonetizationGet() =>
        _client.Request("GET", "/api/v1/api-monetization");

    /// <summary>POST /api/v1/api-monetization · operationId: apiMonetization_post_ · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ApiMonetizationPost(object? body) =>
        _client.Request("POST", "/api/v1/api-monetization", body: body);

    /// <summary>GET /api/v1/api-monetization/{id} · operationId: apiMonetization_get_id · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ApiMonetizationGetId(string id) =>
        _client.Request("GET", "/api/v1/api-monetization/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>PATCH /api/v1/api-monetization/{id} · operationId: apiMonetization_patch_id · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ApiMonetizationPatchId(string id, object? body) =>
        _client.Request("PATCH", "/api/v1/api-monetization/{id}", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>DELETE /api/v1/api-monetization/{id} · operationId: apiMonetization_delete_id · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ApiMonetizationDeleteId(string id) =>
        _client.Request("DELETE", "/api/v1/api-monetization/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>GET /api/v1/api-monetization/api/{apiId} · operationId: apiMonetization_get_api_apiId · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ApiMonetizationGetApiApiId(string apiId) =>
        _client.Request("GET", "/api/v1/api-monetization/api/{apiId}", new Dictionary<string, object?> { ["apiId"] = apiId });

    /// <summary>GET /api/v1/app-permissions · operationId: appPermission_get_ · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AppPermissionGet() =>
        _client.Request("GET", "/api/v1/app-permissions");

    /// <summary>POST /api/v1/app-permissions · operationId: appPermission_post_ · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AppPermissionPost(object? body) =>
        _client.Request("POST", "/api/v1/app-permissions", body: body);

    /// <summary>GET /api/v1/app-permissions/{id} · operationId: appPermission_get_id · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AppPermissionGetId(string id) =>
        _client.Request("GET", "/api/v1/app-permissions/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>PATCH /api/v1/app-permissions/{id} · operationId: appPermission_patch_id · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AppPermissionPatchId(string id, object? body) =>
        _client.Request("PATCH", "/api/v1/app-permissions/{id}", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>DELETE /api/v1/app-permissions/{id} · operationId: appPermission_delete_id · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AppPermissionDeleteId(string id) =>
        _client.Request("DELETE", "/api/v1/app-permissions/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>GET /api/v1/app-permissions/app/{appId}/permission/{permission} · operationId: appPermission_get_app_appId_permission_permission · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AppPermissionGetAppAppIdPermissionPermission(string appId, string permission) =>
        _client.Request("GET", "/api/v1/app-permissions/app/{appId}/permission/{permission}", new Dictionary<string, object?> { ["appId"] = appId, ["permission"] = permission });

    /// <summary>GET /api/v1/app-reviews · operationId: appReview_get_ · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AppReviewGet() =>
        _client.Request("GET", "/api/v1/app-reviews");

    /// <summary>POST /api/v1/app-reviews · operationId: appReview_post_ · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AppReviewPost(object? body) =>
        _client.Request("POST", "/api/v1/app-reviews", body: body);

    /// <summary>GET /api/v1/app-reviews/{id} · operationId: appReview_get_id · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AppReviewGetId(string id) =>
        _client.Request("GET", "/api/v1/app-reviews/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>PATCH /api/v1/app-reviews/{id} · operationId: appReview_patch_id · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AppReviewPatchId(string id, object? body) =>
        _client.Request("PATCH", "/api/v1/app-reviews/{id}", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>DELETE /api/v1/app-reviews/{id} · operationId: appReview_delete_id · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AppReviewDeleteId(string id) =>
        _client.Request("DELETE", "/api/v1/app-reviews/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>GET /api/v1/app-reviews/app/{appId}/average-rating · operationId: appReview_get_app_appId_average_rating · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AppReviewGetAppAppIdAverageRating(string appId) =>
        _client.Request("GET", "/api/v1/app-reviews/app/{appId}/average-rating", new Dictionary<string, object?> { ["appId"] = appId });

    /// <summary>GET /api/v1/app-reviews/app/{appId}/user/{userId} · operationId: appReview_get_app_appId_user_userId · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AppReviewGetAppAppIdUserUserId(string appId, string userId) =>
        _client.Request("GET", "/api/v1/app-reviews/app/{appId}/user/{userId}", new Dictionary<string, object?> { ["appId"] = appId, ["userId"] = userId });

    /// <summary>GET /api/v1/app-store-apps · operationId: appStoreApp_get_ · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AppStoreAppGet() =>
        _client.Request("GET", "/api/v1/app-store-apps");

    /// <summary>POST /api/v1/app-store-apps · operationId: appStoreApp_post_ · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AppStoreAppPost(object? body) =>
        _client.Request("POST", "/api/v1/app-store-apps", body: body);

    /// <summary>GET /api/v1/app-store-apps/{id} · operationId: appStoreApp_get_id · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AppStoreAppGetId(string id) =>
        _client.Request("GET", "/api/v1/app-store-apps/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>PATCH /api/v1/app-store-apps/{id} · operationId: appStoreApp_patch_id · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AppStoreAppPatchId(string id, object? body) =>
        _client.Request("PATCH", "/api/v1/app-store-apps/{id}", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>DELETE /api/v1/app-store-apps/{id} · operationId: appStoreApp_delete_id · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AppStoreAppDeleteId(string id) =>
        _client.Request("DELETE", "/api/v1/app-store-apps/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>POST /api/v1/app-store-apps/{id}/increment-installs · operationId: appStoreApp_post_id_increment_installs · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AppStoreAppPostIdIncrementInstalls(string id, object? body) =>
        _client.Request("POST", "/api/v1/app-store-apps/{id}/increment-installs", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/app-store-apps/slug/{slug} · operationId: appStoreApp_get_slug_slug · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AppStoreAppGetSlugSlug(string slug) =>
        _client.Request("GET", "/api/v1/app-store-apps/slug/{slug}", new Dictionary<string, object?> { ["slug"] = slug });

    /// <summary>GET /api/v1/app-store-versions · operationId: appStoreVersion_get_ · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AppStoreVersionGet() =>
        _client.Request("GET", "/api/v1/app-store-versions");

    /// <summary>POST /api/v1/app-store-versions · operationId: appStoreVersion_post_ · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AppStoreVersionPost(object? body) =>
        _client.Request("POST", "/api/v1/app-store-versions", body: body);

    /// <summary>GET /api/v1/app-store-versions/{id} · operationId: appStoreVersion_get_id · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AppStoreVersionGetId(string id) =>
        _client.Request("GET", "/api/v1/app-store-versions/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>PATCH /api/v1/app-store-versions/{id} · operationId: appStoreVersion_patch_id · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AppStoreVersionPatchId(string id, object? body) =>
        _client.Request("PATCH", "/api/v1/app-store-versions/{id}", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>DELETE /api/v1/app-store-versions/{id} · operationId: appStoreVersion_delete_id · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AppStoreVersionDeleteId(string id) =>
        _client.Request("DELETE", "/api/v1/app-store-versions/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>GET /api/v1/app-store-versions/app/{appId}/latest · operationId: appStoreVersion_get_app_appId_latest · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AppStoreVersionGetAppAppIdLatest(string appId) =>
        _client.Request("GET", "/api/v1/app-store-versions/app/{appId}/latest", new Dictionary<string, object?> { ["appId"] = appId });

    /// <summary>GET /api/v1/app-store-versions/app/{appId}/version/{version} · operationId: appStoreVersion_get_app_appId_version_version · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AppStoreVersionGetAppAppIdVersionVersion(string appId, string version) =>
        _client.Request("GET", "/api/v1/app-store-versions/app/{appId}/version/{version}", new Dictionary<string, object?> { ["appId"] = appId, ["version"] = version });

    /// <summary>GET /api/v1/app-store/apps · operationId: appStore_listApps · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AppStoreListApps() =>
        _client.Request("GET", "/api/v1/app-store/apps");

    /// <summary>POST /api/v1/app-store/apps · operationId: appStore_createApp · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AppStoreCreateApp(object? body) =>
        _client.Request("POST", "/api/v1/app-store/apps", body: body);

    /// <summary>POST /api/v1/app-store/apps/{id}/install · operationId: appStore_installApp · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AppStoreInstallApp(string id, object? body) =>
        _client.Request("POST", "/api/v1/app-store/apps/{id}/install", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/app-store/apps/{id}/reviews · operationId: appStore_addReview · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AppStoreAddReview(string id, object? body) =>
        _client.Request("POST", "/api/v1/app-store/apps/{id}/reviews", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/app-store/apps/{id}/versions · operationId: appStore_createVersion · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AppStoreCreateVersion(string id, object? body) =>
        _client.Request("POST", "/api/v1/app-store/apps/{id}/versions", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/applause/{targetType}/{targetId} · operationId: applause_getApplauseState · public endpoint (no bearer token required)</summary>
    public Task<object?> ApplauseGetApplauseState(string targetType, string targetId) =>
        _client.Request("GET", "/api/v1/applause/{targetType}/{targetId}", new Dictionary<string, object?> { ["targetType"] = targetType, ["targetId"] = targetId });

    /// <summary>POST /api/v1/applause/{targetType}/{targetId} · operationId: applause_applyApplause · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ApplauseApplyApplause(string targetType, string targetId, object? body) =>
        _client.Request("POST", "/api/v1/applause/{targetType}/{targetId}", new Dictionary<string, object?> { ["targetType"] = targetType, ["targetId"] = targetId }, body: body);

    /// <summary>PUT /api/v1/applause/{targetType}/{targetId}/enabled · operationId: applause_put_targetType_targetId_enabled · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ApplausePutTargetTypeTargetIdEnabled(string targetType, string targetId, object? body) =>
        _client.Request("PUT", "/api/v1/applause/{targetType}/{targetId}/enabled", new Dictionary<string, object?> { ["targetType"] = targetType, ["targetId"] = targetId }, body: body);

    /// <summary>GET /api/v1/applause/admin/suspicious · operationId: applause_get_admin_suspicious · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ApplauseGetAdminSuspicious() =>
        _client.Request("GET", "/api/v1/applause/admin/suspicious");

    /// <summary>GET /api/v1/applause/vendor/stats · operationId: applause_vendorApplauseStats · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ApplauseVendorApplauseStats() =>
        _client.Request("GET", "/api/v1/applause/vendor/stats");

    /// <summary>POST /api/v1/appointments/{id}/cancel · operationId: appointment_cancel · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AppointmentCancel(string id, object? body) =>
        _client.Request("POST", "/api/v1/appointments/{id}/cancel", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/appointments/{id}/reschedule · operationId: appointment_reschedule · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AppointmentReschedule(string id, object? body) =>
        _client.Request("POST", "/api/v1/appointments/{id}/reschedule", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/appointments/{productId}/book · operationId: appointment_book · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AppointmentBook(string productId, object? body) =>
        _client.Request("POST", "/api/v1/appointments/{productId}/book", new Dictionary<string, object?> { ["productId"] = productId }, body: body);

    /// <summary>GET /api/v1/appointments/my/upcoming · operationId: appointment_upcoming · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AppointmentUpcoming() =>
        _client.Request("GET", "/api/v1/appointments/my/upcoming");

    /// <summary>GET /api/v1/appointments/vendor · operationId: appointment_listVendor · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AppointmentListVendor() =>
        _client.Request("GET", "/api/v1/appointments/vendor");

    /// <summary>GET /api/v1/appointments/vendor/{productId} · operationId: appointment_listVendor_2 · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AppointmentListVendor_2(string productId) =>
        _client.Request("GET", "/api/v1/appointments/vendor/{productId}", new Dictionary<string, object?> { ["productId"] = productId });

    /// <summary>GET /api/v1/architecture-decisions · operationId: architectureDecision_get_ · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ArchitectureDecisionGet() =>
        _client.Request("GET", "/api/v1/architecture-decisions");

    /// <summary>POST /api/v1/architecture-decisions · operationId: architectureDecision_post_ · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ArchitectureDecisionPost(object? body) =>
        _client.Request("POST", "/api/v1/architecture-decisions", body: body);

    /// <summary>GET /api/v1/architecture-decisions/{id} · operationId: architectureDecision_get_id · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ArchitectureDecisionGetId(string id) =>
        _client.Request("GET", "/api/v1/architecture-decisions/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>PATCH /api/v1/architecture-decisions/{id} · operationId: architectureDecision_patch_id · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ArchitectureDecisionPatchId(string id, object? body) =>
        _client.Request("PATCH", "/api/v1/architecture-decisions/{id}", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>DELETE /api/v1/architecture-decisions/{id} · operationId: architectureDecision_delete_id · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ArchitectureDecisionDeleteId(string id) =>
        _client.Request("DELETE", "/api/v1/architecture-decisions/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>GET /api/v1/assessment-results · operationId: assessmentResult_get_ · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AssessmentResultGet() =>
        _client.Request("GET", "/api/v1/assessment-results");

    /// <summary>POST /api/v1/assessment-results · operationId: assessmentResult_post_ · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AssessmentResultPost(object? body) =>
        _client.Request("POST", "/api/v1/assessment-results", body: body);

    /// <summary>GET /api/v1/assessment-results/{id} · operationId: assessmentResult_get_id · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AssessmentResultGetId(string id) =>
        _client.Request("GET", "/api/v1/assessment-results/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>PATCH /api/v1/assessment-results/{id} · operationId: assessmentResult_patch_id · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AssessmentResultPatchId(string id, object? body) =>
        _client.Request("PATCH", "/api/v1/assessment-results/{id}", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>DELETE /api/v1/assessment-results/{id} · operationId: assessmentResult_delete_id · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AssessmentResultDeleteId(string id) =>
        _client.Request("DELETE", "/api/v1/assessment-results/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>GET /api/v1/assessment-results/assessment/{assessmentId}/user/{userId} · operationId: assessmentResult_get_assessment_assessmentId_user_userId · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AssessmentResultGetAssessmentAssessmentIdUserUserId(string assessmentId, string userId) =>
        _client.Request("GET", "/api/v1/assessment-results/assessment/{assessmentId}/user/{userId}", new Dictionary<string, object?> { ["assessmentId"] = assessmentId, ["userId"] = userId });

    /// <summary>GET /api/v1/assessments · operationId: assessment_get_ · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AssessmentGet() =>
        _client.Request("GET", "/api/v1/assessments");

    /// <summary>POST /api/v1/assessments · operationId: assessment_post_ · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AssessmentPost(object? body) =>
        _client.Request("POST", "/api/v1/assessments", body: body);

    /// <summary>GET /api/v1/assessments/{id} · operationId: assessment_get_id · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AssessmentGetId(string id) =>
        _client.Request("GET", "/api/v1/assessments/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>PATCH /api/v1/assessments/{id} · operationId: assessment_patch_id · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AssessmentPatchId(string id, object? body) =>
        _client.Request("PATCH", "/api/v1/assessments/{id}", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>DELETE /api/v1/assessments/{id} · operationId: assessment_delete_id · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AssessmentDeleteId(string id) =>
        _client.Request("DELETE", "/api/v1/assessments/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>GET /api/v1/asset-assignments · operationId: assetAssignment_get_ · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AssetAssignmentGet() =>
        _client.Request("GET", "/api/v1/asset-assignments");

    /// <summary>POST /api/v1/asset-assignments · operationId: assetAssignment_post_ · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AssetAssignmentPost(object? body) =>
        _client.Request("POST", "/api/v1/asset-assignments", body: body);

    /// <summary>GET /api/v1/asset-assignments/{id} · operationId: assetAssignment_get_id · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AssetAssignmentGetId(string id) =>
        _client.Request("GET", "/api/v1/asset-assignments/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>PATCH /api/v1/asset-assignments/{id} · operationId: assetAssignment_patch_id · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AssetAssignmentPatchId(string id, object? body) =>
        _client.Request("PATCH", "/api/v1/asset-assignments/{id}", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>DELETE /api/v1/asset-assignments/{id} · operationId: assetAssignment_delete_id · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AssetAssignmentDeleteId(string id) =>
        _client.Request("DELETE", "/api/v1/asset-assignments/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>POST /api/v1/asset-assignments/{id}/return · operationId: assetAssignment_post_id_return · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AssetAssignmentPostIdReturn(string id, object? body) =>
        _client.Request("POST", "/api/v1/asset-assignments/{id}/return", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/asset-assignments/asset/{assetId}/current · operationId: assetAssignment_get_asset_assetId_current · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AssetAssignmentGetAssetAssetIdCurrent(string assetId) =>
        _client.Request("GET", "/api/v1/asset-assignments/asset/{assetId}/current", new Dictionary<string, object?> { ["assetId"] = assetId });

    /// <summary>GET /api/v1/asset-audits · operationId: assetAudit_get_ · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AssetAuditGet() =>
        _client.Request("GET", "/api/v1/asset-audits");

    /// <summary>POST /api/v1/asset-audits · operationId: assetAudit_post_ · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AssetAuditPost(object? body) =>
        _client.Request("POST", "/api/v1/asset-audits", body: body);

    /// <summary>GET /api/v1/asset-audits/{id} · operationId: assetAudit_get_id · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AssetAuditGetId(string id) =>
        _client.Request("GET", "/api/v1/asset-audits/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>PATCH /api/v1/asset-audits/{id} · operationId: assetAudit_patch_id · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AssetAuditPatchId(string id, object? body) =>
        _client.Request("PATCH", "/api/v1/asset-audits/{id}", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>DELETE /api/v1/asset-audits/{id} · operationId: assetAudit_delete_id · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AssetAuditDeleteId(string id) =>
        _client.Request("DELETE", "/api/v1/asset-audits/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>POST /api/v1/asset-audits/{id}/close · operationId: assetAudit_post_id_close · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AssetAuditPostIdClose(string id, object? body) =>
        _client.Request("POST", "/api/v1/asset-audits/{id}/close", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/asset-audits/asset/{assetId}/latest · operationId: assetAudit_get_asset_assetId_latest · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AssetAuditGetAssetAssetIdLatest(string assetId) =>
        _client.Request("GET", "/api/v1/asset-audits/asset/{assetId}/latest", new Dictionary<string, object?> { ["assetId"] = assetId });

    /// <summary>GET /api/v1/asset-depreciation · operationId: assetDepreciation_get_ · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AssetDepreciationGet() =>
        _client.Request("GET", "/api/v1/asset-depreciation");

    /// <summary>POST /api/v1/asset-depreciation · operationId: assetDepreciation_post_ · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AssetDepreciationPost(object? body) =>
        _client.Request("POST", "/api/v1/asset-depreciation", body: body);

    /// <summary>GET /api/v1/asset-depreciation/{id} · operationId: assetDepreciation_get_id · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AssetDepreciationGetId(string id) =>
        _client.Request("GET", "/api/v1/asset-depreciation/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>PATCH /api/v1/asset-depreciation/{id} · operationId: assetDepreciation_patch_id · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AssetDepreciationPatchId(string id, object? body) =>
        _client.Request("PATCH", "/api/v1/asset-depreciation/{id}", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>DELETE /api/v1/asset-depreciation/{id} · operationId: assetDepreciation_delete_id · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AssetDepreciationDeleteId(string id) =>
        _client.Request("DELETE", "/api/v1/asset-depreciation/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>GET /api/v1/asset-depreciation/asset/{assetId}/history · operationId: assetDepreciation_get_asset_assetId_history · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AssetDepreciationGetAssetAssetIdHistory(string assetId) =>
        _client.Request("GET", "/api/v1/asset-depreciation/asset/{assetId}/history", new Dictionary<string, object?> { ["assetId"] = assetId });

    /// <summary>GET /api/v1/asset-depreciation/asset/{assetId}/period/{period} · operationId: assetDepreciation_get_asset_assetId_period_period · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AssetDepreciationGetAssetAssetIdPeriodPeriod(string assetId, string period) =>
        _client.Request("GET", "/api/v1/asset-depreciation/asset/{assetId}/period/{period}", new Dictionary<string, object?> { ["assetId"] = assetId, ["period"] = period });

    /// <summary>GET /api/v1/asset-depreciation/asset/{assetId}/total · operationId: assetDepreciation_get_asset_assetId_total · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AssetDepreciationGetAssetAssetIdTotal(string assetId) =>
        _client.Request("GET", "/api/v1/asset-depreciation/asset/{assetId}/total", new Dictionary<string, object?> { ["assetId"] = assetId });

    /// <summary>GET /api/v1/asset-maintenance · operationId: assetMaintenance_get_ · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AssetMaintenanceGet() =>
        _client.Request("GET", "/api/v1/asset-maintenance");

    /// <summary>POST /api/v1/asset-maintenance · operationId: assetMaintenance_post_ · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AssetMaintenancePost(object? body) =>
        _client.Request("POST", "/api/v1/asset-maintenance", body: body);

    /// <summary>GET /api/v1/asset-maintenance/{id} · operationId: assetMaintenance_get_id · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AssetMaintenanceGetId(string id) =>
        _client.Request("GET", "/api/v1/asset-maintenance/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>PATCH /api/v1/asset-maintenance/{id} · operationId: assetMaintenance_patch_id · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AssetMaintenancePatchId(string id, object? body) =>
        _client.Request("PATCH", "/api/v1/asset-maintenance/{id}", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>DELETE /api/v1/asset-maintenance/{id} · operationId: assetMaintenance_delete_id · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AssetMaintenanceDeleteId(string id) =>
        _client.Request("DELETE", "/api/v1/asset-maintenance/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>POST /api/v1/asset-maintenance/{id}/complete · operationId: assetMaintenance_post_id_complete · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AssetMaintenancePostIdComplete(string id, object? body) =>
        _client.Request("POST", "/api/v1/asset-maintenance/{id}/complete", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/asset-maintenance/{id}/start · operationId: assetMaintenance_post_id_start · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AssetMaintenancePostIdStart(string id, object? body) =>
        _client.Request("POST", "/api/v1/asset-maintenance/{id}/start", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/asset-maintenance/overdue · operationId: assetMaintenance_get_overdue · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AssetMaintenanceGetOverdue() =>
        _client.Request("GET", "/api/v1/asset-maintenance/overdue");

    /// <summary>GET /api/v1/asset-maintenance/upcoming · operationId: assetMaintenance_get_upcoming · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AssetMaintenanceGetUpcoming() =>
        _client.Request("GET", "/api/v1/asset-maintenance/upcoming");

    /// <summary>GET /api/v1/assets · operationId: asset_get_ · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AssetGet() =>
        _client.Request("GET", "/api/v1/assets");

    /// <summary>POST /api/v1/assets · operationId: asset_post_ · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AssetPost(object? body) =>
        _client.Request("POST", "/api/v1/assets", body: body);

    /// <summary>GET /api/v1/assets/{id} · operationId: asset_get_id · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AssetGetId(string id) =>
        _client.Request("GET", "/api/v1/assets/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>PATCH /api/v1/assets/{id} · operationId: asset_patch_id · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AssetPatchId(string id, object? body) =>
        _client.Request("PATCH", "/api/v1/assets/{id}", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>DELETE /api/v1/assets/{id} · operationId: asset_delete_id · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AssetDeleteId(string id) =>
        _client.Request("DELETE", "/api/v1/assets/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>GET /api/v1/attack-predictions · operationId: attackPrediction_get_ · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AttackPredictionGet() =>
        _client.Request("GET", "/api/v1/attack-predictions");

    /// <summary>POST /api/v1/attack-predictions · operationId: attackPrediction_post_ · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AttackPredictionPost(object? body) =>
        _client.Request("POST", "/api/v1/attack-predictions", body: body);

    /// <summary>GET /api/v1/attack-predictions/{id} · operationId: attackPrediction_get_id · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AttackPredictionGetId(string id) =>
        _client.Request("GET", "/api/v1/attack-predictions/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>PATCH /api/v1/attack-predictions/{id} · operationId: attackPrediction_patch_id · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AttackPredictionPatchId(string id, object? body) =>
        _client.Request("PATCH", "/api/v1/attack-predictions/{id}", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>DELETE /api/v1/attack-predictions/{id} · operationId: attackPrediction_delete_id · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AttackPredictionDeleteId(string id) =>
        _client.Request("DELETE", "/api/v1/attack-predictions/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>POST /api/v1/attack-predictions/{id}/dismiss · operationId: attackPrediction_post_id_dismiss · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AttackPredictionPostIdDismiss(string id, object? body) =>
        _client.Request("POST", "/api/v1/attack-predictions/{id}/dismiss", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/attack-predictions/{id}/mitigate · operationId: attackPrediction_post_id_mitigate · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AttackPredictionPostIdMitigate(string id, object? body) =>
        _client.Request("POST", "/api/v1/attack-predictions/{id}/mitigate", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/attack-predictions/high-risk · operationId: attackPrediction_get_high_risk · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AttackPredictionGetHighRisk() =>
        _client.Request("GET", "/api/v1/attack-predictions/high-risk");

    /// <summary>GET /api/v1/attack-predictions/target/{targetEntityType}/{targetEntityId} · operationId: attackPrediction_get_target_targetEntityType_targetEntityId · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AttackPredictionGetTargetTargetEntityTypeTargetEntityId(string targetEntityType, string targetEntityId) =>
        _client.Request("GET", "/api/v1/attack-predictions/target/{targetEntityType}/{targetEntityId}", new Dictionary<string, object?> { ["targetEntityType"] = targetEntityType, ["targetEntityId"] = targetEntityId });

    /// <summary>GET /api/v1/auctions · operationId: auction_listAuctions · public endpoint (no bearer token required)</summary>
    public Task<object?> AuctionListAuctions() =>
        _client.Request("GET", "/api/v1/auctions");

    /// <summary>POST /api/v1/auctions · operationId: auction_createAuction · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AuctionCreateAuction(object? body) =>
        _client.Request("POST", "/api/v1/auctions", body: body);

    /// <summary>GET /api/v1/auctions/{id} · operationId: auction_getAuction · public endpoint (no bearer token required)</summary>
    public Task<object?> AuctionGetAuction(string id) =>
        _client.Request("GET", "/api/v1/auctions/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>PATCH /api/v1/auctions/{id} · operationId: auction_updateAuction · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AuctionUpdateAuction(string id, object? body) =>
        _client.Request("PATCH", "/api/v1/auctions/{id}", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/auctions/{id}/accept-fallback · operationId: auction_acceptFallbackOffer · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AuctionAcceptFallbackOffer(string id, object? body) =>
        _client.Request("POST", "/api/v1/auctions/{id}/accept-fallback", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/auctions/{id}/bids · operationId: auction_listAuctionBids · public endpoint (no bearer token required)</summary>
    public Task<object?> AuctionListAuctionBids(string id) =>
        _client.Request("GET", "/api/v1/auctions/{id}/bids", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>POST /api/v1/auctions/{id}/bids · operationId: auction_placeBid · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AuctionPlaceBid(string id, object? body) =>
        _client.Request("POST", "/api/v1/auctions/{id}/bids", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/auctions/{id}/buy-now · operationId: auction_buyNow · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AuctionBuyNow(string id, object? body) =>
        _client.Request("POST", "/api/v1/auctions/{id}/buy-now", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/auctions/{id}/cancel · operationId: auction_cancelAuction · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AuctionCancelAuction(string id, object? body) =>
        _client.Request("POST", "/api/v1/auctions/{id}/cancel", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/auctions/{id}/pay · operationId: auction_finalizeWinnerPurchase · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AuctionFinalizeWinnerPurchase(string id, object? body) =>
        _client.Request("POST", "/api/v1/auctions/{id}/pay", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/auctions/{id}/publish · operationId: auction_publishAuction · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AuctionPublishAuction(string id, object? body) =>
        _client.Request("POST", "/api/v1/auctions/{id}/publish", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/auctions/{id}/vendor-bids · operationId: auction_vendorBidHistory · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AuctionVendorBidHistory(string id) =>
        _client.Request("GET", "/api/v1/auctions/{id}/vendor-bids", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>POST /api/v1/auctions/{id}/watch · operationId: auction_watchAuction · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AuctionWatchAuction(string id, object? body) =>
        _client.Request("POST", "/api/v1/auctions/{id}/watch", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>DELETE /api/v1/auctions/{id}/watch · operationId: auction_unwatchAuction · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AuctionUnwatchAuction(string id) =>
        _client.Request("DELETE", "/api/v1/auctions/{id}/watch", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>GET /api/v1/auctions/me/auctions · operationId: auction_listMyAuctions · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AuctionListMyAuctions() =>
        _client.Request("GET", "/api/v1/auctions/me/auctions");

    /// <summary>GET /api/v1/auctions/me/bids · operationId: auction_listMyBids · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AuctionListMyBids() =>
        _client.Request("GET", "/api/v1/auctions/me/bids");

    /// <summary>GET /api/v1/auctions/product/{productId} · operationId: auction_getAuctionForProduct · public endpoint (no bearer token required)</summary>
    public Task<object?> AuctionGetAuctionForProduct(string productId) =>
        _client.Request("GET", "/api/v1/auctions/product/{productId}", new Dictionary<string, object?> { ["productId"] = productId });

    /// <summary>GET /api/v1/audit-logs · operationId: auditLog_get_ · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AuditLogGet() =>
        _client.Request("GET", "/api/v1/audit-logs");

    /// <summary>POST /api/v1/audit-logs · operationId: auditLog_post_ · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AuditLogPost(object? body) =>
        _client.Request("POST", "/api/v1/audit-logs", body: body);

    /// <summary>GET /api/v1/audit-logs/{id} · operationId: auditLog_get_id · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AuditLogGetId(string id) =>
        _client.Request("GET", "/api/v1/audit-logs/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>GET /api/v1/audit-logs/entity/{entityType}/{entityId} · operationId: auditLog_get_entity_entityType_entityId · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AuditLogGetEntityEntityTypeEntityId(string entityType, string entityId) =>
        _client.Request("GET", "/api/v1/audit-logs/entity/{entityType}/{entityId}", new Dictionary<string, object?> { ["entityType"] = entityType, ["entityId"] = entityId });

    /// <summary>GET /api/v1/audit-logs/recent · operationId: auditLog_get_recent · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AuditLogGetRecent() =>
        _client.Request("GET", "/api/v1/audit-logs/recent");

    /// <summary>GET /api/v1/audit-logs/summary/action · operationId: auditLog_get_summary_action · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AuditLogGetSummaryAction() =>
        _client.Request("GET", "/api/v1/audit-logs/summary/action");

    /// <summary>GET /api/v1/audit-logs/summary/entity · operationId: auditLog_get_summary_entity · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AuditLogGetSummaryEntity() =>
        _client.Request("GET", "/api/v1/audit-logs/summary/entity");

    /// <summary>GET /api/v1/audit-logs/user/{userId} · operationId: auditLog_get_user_userId · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AuditLogGetUserUserId(string userId) =>
        _client.Request("GET", "/api/v1/audit-logs/user/{userId}", new Dictionary<string, object?> { ["userId"] = userId });

    /// <summary>POST /api/v1/auth/2fa/verify · operationId: auth_loginWithTwoFactor · public endpoint (no bearer token required)</summary>
    public Task<object?> AuthLoginWithTwoFactor(object? body) =>
        _client.Request("POST", "/api/v1/auth/2fa/verify", body: body);

    /// <summary>POST /api/v1/auth/forgot-password · operationId: auth_requestPasswordReset · public endpoint (no bearer token required)</summary>
    public Task<object?> AuthRequestPasswordReset(object? body) =>
        _client.Request("POST", "/api/v1/auth/forgot-password", body: body);

    /// <summary>POST /api/v1/auth/login · operationId: auth_login · public endpoint (no bearer token required)</summary>
    public Task<object?> AuthLogin(object? body) =>
        _client.Request("POST", "/api/v1/auth/login", body: body);

    /// <summary>POST /api/v1/auth/logout · operationId: auth_logout · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AuthLogout(object? body) =>
        _client.Request("POST", "/api/v1/auth/logout", body: body);

    /// <summary>GET /api/v1/auth/oauth/{provider}/callback · operationId: auth_oauthCallback · public endpoint (no bearer token required)</summary>
    public Task<object?> AuthOauthCallback(string provider) =>
        _client.Request("GET", "/api/v1/auth/oauth/{provider}/callback", new Dictionary<string, object?> { ["provider"] = provider });

    /// <summary>POST /api/v1/auth/oauth/{provider}/callback · operationId: auth_oauthCallback_2 · public endpoint (no bearer token required)</summary>
    public Task<object?> AuthOauthCallback_2(string provider, object? body) =>
        _client.Request("POST", "/api/v1/auth/oauth/{provider}/callback", new Dictionary<string, object?> { ["provider"] = provider }, body: body);

    /// <summary>POST /api/v1/auth/oauth/{provider}/link/start · operationId: auth_startOauthLink · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AuthStartOauthLink(string provider, object? body) =>
        _client.Request("POST", "/api/v1/auth/oauth/{provider}/link/start", new Dictionary<string, object?> { ["provider"] = provider }, body: body);

    /// <summary>GET /api/v1/auth/oauth/{provider}/start · operationId: auth_startOauth · public endpoint (no bearer token required)</summary>
    public Task<object?> AuthStartOauth(string provider) =>
        _client.Request("GET", "/api/v1/auth/oauth/{provider}/start", new Dictionary<string, object?> { ["provider"] = provider });

    /// <summary>POST /api/v1/auth/oauth/exchange · operationId: auth_exchangeOauthCode · public endpoint (no bearer token required)</summary>
    public Task<object?> AuthExchangeOauthCode(object? body) =>
        _client.Request("POST", "/api/v1/auth/oauth/exchange", body: body);

    /// <summary>GET /api/v1/auth/providers · operationId: auth_publicProviderConfig · public endpoint (no bearer token required)</summary>
    public Task<object?> AuthPublicProviderConfig() =>
        _client.Request("GET", "/api/v1/auth/providers");

    /// <summary>POST /api/v1/auth/refresh-token · operationId: auth_refreshToken · public endpoint (no bearer token required)</summary>
    public Task<object?> AuthRefreshToken(object? body) =>
        _client.Request("POST", "/api/v1/auth/refresh-token", body: body);

    /// <summary>POST /api/v1/auth/register · operationId: auth_register · public endpoint (no bearer token required)</summary>
    public Task<object?> AuthRegister(object? body) =>
        _client.Request("POST", "/api/v1/auth/register", body: body);

    /// <summary>POST /api/v1/auth/reset-password · operationId: auth_resetPassword · public endpoint (no bearer token required)</summary>
    public Task<object?> AuthResetPassword(object? body) =>
        _client.Request("POST", "/api/v1/auth/reset-password", body: body);

    /// <summary>POST /api/v1/auth/verify-email · operationId: auth_verifyEmail · public endpoint (no bearer token required)</summary>
    public Task<object?> AuthVerifyEmail(object? body) =>
        _client.Request("POST", "/api/v1/auth/verify-email", body: body);

    /// <summary>POST /api/v1/auth/verify-email/change-email · operationId: auth_changeVerificationEmail · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AuthChangeVerificationEmail(object? body) =>
        _client.Request("POST", "/api/v1/auth/verify-email/change-email", body: body);

    /// <summary>POST /api/v1/auth/verify-email/resend · operationId: auth_resendVerification · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AuthResendVerification(object? body) =>
        _client.Request("POST", "/api/v1/auth/verify-email/resend", body: body);

    /// <summary>GET /api/v1/automotive/documents · operationId: automotive_get_documents · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AutomotiveGetDocuments() =>
        _client.Request("GET", "/api/v1/automotive/documents");

    /// <summary>POST /api/v1/automotive/documents · operationId: automotive_post_documents · public endpoint (no bearer token required)</summary>
    public Task<object?> AutomotivePostDocuments(object? body) =>
        _client.Request("POST", "/api/v1/automotive/documents", body: body);

    /// <summary>GET /api/v1/automotive/documents/{id}/download · operationId: automotive_get_documents_id_download · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AutomotiveGetDocumentsIdDownload(string id) =>
        _client.Request("GET", "/api/v1/automotive/documents/{id}/download", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>GET /api/v1/automotive/home · operationId: automotive_get_home · public endpoint (no bearer token required)</summary>
    public Task<object?> AutomotiveGetHome() =>
        _client.Request("GET", "/api/v1/automotive/home");

    /// <summary>PATCH /api/v1/automotive/inquiries/{id} · operationId: automotive_patch_inquiries_id · public endpoint (no bearer token required)</summary>
    public Task<object?> AutomotivePatchInquiriesId(string id, object? body) =>
        _client.Request("PATCH", "/api/v1/automotive/inquiries/{id}", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/automotive/me/inquiries · operationId: automotive_get_me_inquiries · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AutomotiveGetMeInquiries() =>
        _client.Request("GET", "/api/v1/automotive/me/inquiries");

    /// <summary>GET /api/v1/automotive/me/orders · operationId: automotive_get_me_orders · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AutomotiveGetMeOrders() =>
        _client.Request("GET", "/api/v1/automotive/me/orders");

    /// <summary>POST /api/v1/automotive/orders/{id}/{action} · operationId: automotive_post_orders_id_action · public endpoint (no bearer token required)</summary>
    public Task<object?> AutomotivePostOrdersIdAction(string id, string action, object? body) =>
        _client.Request("POST", "/api/v1/automotive/orders/{id}/{action}", new Dictionary<string, object?> { ["id"] = id, ["action"] = action }, body: body);

    /// <summary>POST /api/v1/automotive/orders/{id}/review · operationId: automotive_post_orders_id_review · public endpoint (no bearer token required)</summary>
    public Task<object?> AutomotivePostOrdersIdReview(string id, object? body) =>
        _client.Request("POST", "/api/v1/automotive/orders/{id}/review", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/automotive/seller · operationId: automotive_get_seller · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AutomotiveGetSeller() =>
        _client.Request("GET", "/api/v1/automotive/seller");

    /// <summary>PUT /api/v1/automotive/seller · operationId: automotive_put_seller · public endpoint (no bearer token required)</summary>
    public Task<object?> AutomotivePutSeller(object? body) =>
        _client.Request("PUT", "/api/v1/automotive/seller", body: body);

    /// <summary>GET /api/v1/automotive/seller/inquiries · operationId: automotive_get_seller_inquiries · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AutomotiveGetSellerInquiries() =>
        _client.Request("GET", "/api/v1/automotive/seller/inquiries");

    /// <summary>GET /api/v1/automotive/seller/orders · operationId: automotive_get_seller_orders · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AutomotiveGetSellerOrders() =>
        _client.Request("GET", "/api/v1/automotive/seller/orders");

    /// <summary>POST /api/v1/automotive/seller/photos · operationId: automotive_post_seller_photos · public endpoint (no bearer token required)</summary>
    public Task<object?> AutomotivePostSellerPhotos(object? body) =>
        _client.Request("POST", "/api/v1/automotive/seller/photos", body: body);

    /// <summary>GET /api/v1/automotive/seller/vehicles · operationId: automotive_get_seller_vehicles · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AutomotiveGetSellerVehicles() =>
        _client.Request("GET", "/api/v1/automotive/seller/vehicles");

    /// <summary>POST /api/v1/automotive/seller/vehicles · operationId: automotive_post_seller_vehicles · public endpoint (no bearer token required)</summary>
    public Task<object?> AutomotivePostSellerVehicles(object? body) =>
        _client.Request("POST", "/api/v1/automotive/seller/vehicles", body: body);

    /// <summary>PUT /api/v1/automotive/seller/vehicles/{id} · operationId: automotive_put_seller_vehicles_id · public endpoint (no bearer token required)</summary>
    public Task<object?> AutomotivePutSellerVehiclesId(string id, object? body) =>
        _client.Request("PUT", "/api/v1/automotive/seller/vehicles/{id}", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/automotive/seller/vehicles/{id}/{action} · operationId: automotive_post_seller_vehicles_id_action · public endpoint (no bearer token required)</summary>
    public Task<object?> AutomotivePostSellerVehiclesIdAction(string id, string action, object? body) =>
        _client.Request("POST", "/api/v1/automotive/seller/vehicles/{id}/{action}", new Dictionary<string, object?> { ["id"] = id, ["action"] = action }, body: body);

    /// <summary>GET /api/v1/automotive/vehicles · operationId: automotive_get_vehicles · public endpoint (no bearer token required)</summary>
    public Task<object?> AutomotiveGetVehicles() =>
        _client.Request("GET", "/api/v1/automotive/vehicles");

    /// <summary>POST /api/v1/automotive/vehicles/{id}/inquiries · operationId: automotive_post_vehicles_id_inquiries · public endpoint (no bearer token required)</summary>
    public Task<object?> AutomotivePostVehiclesIdInquiries(string id, object? body) =>
        _client.Request("POST", "/api/v1/automotive/vehicles/{id}/inquiries", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/automotive/vehicles/{id}/orders · operationId: automotive_post_vehicles_id_orders · public endpoint (no bearer token required)</summary>
    public Task<object?> AutomotivePostVehiclesIdOrders(string id, object? body) =>
        _client.Request("POST", "/api/v1/automotive/vehicles/{id}/orders", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/automotive/vehicles/{id}/report · operationId: automotive_post_vehicles_id_report · public endpoint (no bearer token required)</summary>
    public Task<object?> AutomotivePostVehiclesIdReport(string id, object? body) =>
        _client.Request("POST", "/api/v1/automotive/vehicles/{id}/report", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/automotive/vehicles/{slug} · operationId: automotive_get_vehicles_slug · public endpoint (no bearer token required)</summary>
    public Task<object?> AutomotiveGetVehiclesSlug(string slug) =>
        _client.Request("GET", "/api/v1/automotive/vehicles/{slug}", new Dictionary<string, object?> { ["slug"] = slug });

    /// <summary>GET /api/v1/b2b-accounts · operationId: b2bAccount_get_ · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> B2bAccountGet() =>
        _client.Request("GET", "/api/v1/b2b-accounts");

    /// <summary>POST /api/v1/b2b-accounts · operationId: b2bAccount_post_ · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> B2bAccountPost(object? body) =>
        _client.Request("POST", "/api/v1/b2b-accounts", body: body);

    /// <summary>GET /api/v1/b2b-accounts/{id} · operationId: b2bAccount_get_id · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> B2bAccountGetId(string id) =>
        _client.Request("GET", "/api/v1/b2b-accounts/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>PATCH /api/v1/b2b-accounts/{id} · operationId: b2bAccount_patch_id · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> B2bAccountPatchId(string id, object? body) =>
        _client.Request("PATCH", "/api/v1/b2b-accounts/{id}", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>DELETE /api/v1/b2b-accounts/{id} · operationId: b2bAccount_delete_id · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> B2bAccountDeleteId(string id) =>
        _client.Request("DELETE", "/api/v1/b2b-accounts/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>POST /api/v1/b2b-accounts/{id}/approve · operationId: b2bAccount_post_id_approve · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> B2bAccountPostIdApprove(string id, object? body) =>
        _client.Request("POST", "/api/v1/b2b-accounts/{id}/approve", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>PATCH /api/v1/b2b-accounts/{id}/credit-limit · operationId: b2bAccount_patch_id_credit_limit · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> B2bAccountPatchIdCreditLimit(string id, object? body) =>
        _client.Request("PATCH", "/api/v1/b2b-accounts/{id}/credit-limit", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/b2b-accounts/{id}/suspend · operationId: b2bAccount_post_id_suspend · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> B2bAccountPostIdSuspend(string id, object? body) =>
        _client.Request("POST", "/api/v1/b2b-accounts/{id}/suspend", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/b2b-accounts/owner/{ownerId} · operationId: b2bAccount_get_owner_ownerId · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> B2bAccountGetOwnerOwnerId(string ownerId) =>
        _client.Request("GET", "/api/v1/b2b-accounts/owner/{ownerId}", new Dictionary<string, object?> { ["ownerId"] = ownerId });

    /// <summary>GET /api/v1/b2b-accounts/reg-number/{regNumber} · operationId: b2bAccount_get_reg_number_regNumber · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> B2bAccountGetRegNumberRegNumber(string regNumber) =>
        _client.Request("GET", "/api/v1/b2b-accounts/reg-number/{regNumber}", new Dictionary<string, object?> { ["regNumber"] = regNumber });

    /// <summary>GET /api/v1/b2b-quotes · operationId: b2bQuote_get_ · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> B2bQuoteGet() =>
        _client.Request("GET", "/api/v1/b2b-quotes");

    /// <summary>POST /api/v1/b2b-quotes · operationId: b2bQuote_post_ · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> B2bQuotePost(object? body) =>
        _client.Request("POST", "/api/v1/b2b-quotes", body: body);

    /// <summary>GET /api/v1/b2b-quotes/{id} · operationId: b2bQuote_get_id · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> B2bQuoteGetId(string id) =>
        _client.Request("GET", "/api/v1/b2b-quotes/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>PATCH /api/v1/b2b-quotes/{id} · operationId: b2bQuote_patch_id · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> B2bQuotePatchId(string id, object? body) =>
        _client.Request("PATCH", "/api/v1/b2b-quotes/{id}", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>DELETE /api/v1/b2b-quotes/{id} · operationId: b2bQuote_delete_id · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> B2bQuoteDeleteId(string id) =>
        _client.Request("DELETE", "/api/v1/b2b-quotes/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>POST /api/v1/b2b-quotes/{id}/accept · operationId: b2bQuote_post_id_accept · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> B2bQuotePostIdAccept(string id, object? body) =>
        _client.Request("POST", "/api/v1/b2b-quotes/{id}/accept", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/b2b-quotes/{id}/reject · operationId: b2bQuote_post_id_reject · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> B2bQuotePostIdReject(string id, object? body) =>
        _client.Request("POST", "/api/v1/b2b-quotes/{id}/reject", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/b2b-quotes/{id}/send · operationId: b2bQuote_post_id_send · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> B2bQuotePostIdSend(string id, object? body) =>
        _client.Request("POST", "/api/v1/b2b-quotes/{id}/send", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/b2b-quotes/account/{accountId} · operationId: b2bQuote_get_account_accountId · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> B2bQuoteGetAccountAccountId(string accountId) =>
        _client.Request("GET", "/api/v1/b2b-quotes/account/{accountId}", new Dictionary<string, object?> { ["accountId"] = accountId });

    /// <summary>GET /api/v1/b2b-quotes/expired · operationId: b2bQuote_get_expired · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> B2bQuoteGetExpired() =>
        _client.Request("GET", "/api/v1/b2b-quotes/expired");

    /// <summary>GET /api/v1/b2b-quotes/needing-follow-up · operationId: b2bQuote_get_needing_follow_up · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> B2bQuoteGetNeedingFollowUp() =>
        _client.Request("GET", "/api/v1/b2b-quotes/needing-follow-up");

    /// <summary>GET /api/v1/b2b-quotes/number/{quoteNumber} · operationId: b2bQuote_get_number_quoteNumber · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> B2bQuoteGetNumberQuoteNumber(string quoteNumber) =>
        _client.Request("GET", "/api/v1/b2b-quotes/number/{quoteNumber}", new Dictionary<string, object?> { ["quoteNumber"] = quoteNumber });

    /// <summary>GET /api/v1/b2b-quotes/vendor/{vendorId} · operationId: b2bQuote_get_vendor_vendorId · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> B2bQuoteGetVendorVendorId(string vendorId) =>
        _client.Request("GET", "/api/v1/b2b-quotes/vendor/{vendorId}", new Dictionary<string, object?> { ["vendorId"] = vendorId });

    /// <summary>GET /api/v1/b2b/accounts · operationId: b2b_listAccts · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> B2bListAccts() =>
        _client.Request("GET", "/api/v1/b2b/accounts");

    /// <summary>POST /api/v1/b2b/accounts · operationId: b2b_createAcct · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> B2bCreateAcct(object? body) =>
        _client.Request("POST", "/api/v1/b2b/accounts", body: body);

    /// <summary>POST /api/v1/b2b/accounts/{accountId}/purchase-orders · operationId: b2b_createPO · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> B2bCreatePO(string accountId, object? body) =>
        _client.Request("POST", "/api/v1/b2b/accounts/{accountId}/purchase-orders", new Dictionary<string, object?> { ["accountId"] = accountId }, body: body);

    /// <summary>PUT /api/v1/b2b/accounts/{id}/approve · operationId: b2b_approveAcct · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> B2bApproveAcct(string id, object? body) =>
        _client.Request("PUT", "/api/v1/b2b/accounts/{id}/approve", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/b2b/purchase-orders · operationId: b2b_listPOs · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> B2bListPOs() =>
        _client.Request("GET", "/api/v1/b2b/purchase-orders");

    /// <summary>PUT /api/v1/b2b/purchase-orders/{id} · operationId: b2b_updatePO · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> B2bUpdatePO(string id, object? body) =>
        _client.Request("PUT", "/api/v1/b2b/purchase-orders/{id}", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/b2b/teams · operationId: b2b_listTeams · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> B2bListTeams() =>
        _client.Request("GET", "/api/v1/b2b/teams");

    /// <summary>POST /api/v1/b2b/teams · operationId: b2b_createTeam · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> B2bCreateTeam(object? body) =>
        _client.Request("POST", "/api/v1/b2b/teams", body: body);

    /// <summary>POST /api/v1/backup/dr-plans · operationId: backupRecovery_createDrPlan · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> BackupRecoveryCreateDrPlan(object? body) =>
        _client.Request("POST", "/api/v1/backup/dr-plans", body: body);

    /// <summary>POST /api/v1/backup/failover · operationId: backupRecovery_failover · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> BackupRecoveryFailover(object? body) =>
        _client.Request("POST", "/api/v1/backup/failover", body: body);

    /// <summary>GET /api/v1/backup/ha-status · operationId: backupRecovery_listHa · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> BackupRecoveryListHa() =>
        _client.Request("GET", "/api/v1/backup/ha-status");

    /// <summary>GET /api/v1/backup/records · operationId: backupRecovery_listBackups · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> BackupRecoveryListBackups() =>
        _client.Request("GET", "/api/v1/backup/records");

    /// <summary>POST /api/v1/backup/records · operationId: backupRecovery_createBackup · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> BackupRecoveryCreateBackup(object? body) =>
        _client.Request("POST", "/api/v1/backup/records", body: body);

    /// <summary>POST /api/v1/backup/records/{id}/test-restore · operationId: backupRecovery_testRestore · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> BackupRecoveryTestRestore(string id, object? body) =>
        _client.Request("POST", "/api/v1/backup/records/{id}/test-restore", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/barcode-studio/admin/policy · operationId: barcodeStudio_getPolicy · public endpoint (no bearer token required)</summary>
    public Task<object?> BarcodeStudioGetPolicy() =>
        _client.Request("GET", "/api/v1/barcode-studio/admin/policy");

    /// <summary>PUT /api/v1/barcode-studio/admin/policy · operationId: barcodeStudio_putPolicy · public endpoint (no bearer token required)</summary>
    public Task<object?> BarcodeStudioPutPolicy(object? body) =>
        _client.Request("PUT", "/api/v1/barcode-studio/admin/policy", body: body);

    /// <summary>POST /api/v1/barcode-studio/barcodes/generate · operationId: barcodeStudio_generateBarcodeHandler · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> BarcodeStudioGenerateBarcodeHandler(object? body) =>
        _client.Request("POST", "/api/v1/barcode-studio/barcodes/generate", body: body);

    /// <summary>POST /api/v1/barcode-studio/barcodes/validate · operationId: barcodeStudio_validateBarcode · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> BarcodeStudioValidateBarcode(object? body) =>
        _client.Request("POST", "/api/v1/barcode-studio/barcodes/validate", body: body);

    /// <summary>GET /api/v1/barcode-studio/bulk/jobs · operationId: barcodeStudio_listBulkJobsHandler · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> BarcodeStudioListBulkJobsHandler() =>
        _client.Request("GET", "/api/v1/barcode-studio/bulk/jobs");

    /// <summary>POST /api/v1/barcode-studio/bulk/jobs · operationId: barcodeStudio_createBulkJob · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> BarcodeStudioCreateBulkJob(object? body) =>
        _client.Request("POST", "/api/v1/barcode-studio/bulk/jobs", body: body);

    /// <summary>GET /api/v1/barcode-studio/bulk/jobs/{id} · operationId: barcodeStudio_getBulkJobHandler · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> BarcodeStudioGetBulkJobHandler(string id) =>
        _client.Request("GET", "/api/v1/barcode-studio/bulk/jobs/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>POST /api/v1/barcode-studio/bulk/jobs/{id}/process · operationId: barcodeStudio_processBulkJobHandler · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> BarcodeStudioProcessBulkJobHandler(string id, object? body) =>
        _client.Request("POST", "/api/v1/barcode-studio/bulk/jobs/{id}/process", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/barcode-studio/bulk/preview · operationId: barcodeStudio_bulkPreview · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> BarcodeStudioBulkPreview(object? body) =>
        _client.Request("POST", "/api/v1/barcode-studio/bulk/preview", body: body);

    /// <summary>POST /api/v1/barcode-studio/business-cards/render · operationId: barcodeStudio_renderBusinessCard · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> BarcodeStudioRenderBusinessCard(object? body) =>
        _client.Request("POST", "/api/v1/barcode-studio/business-cards/render", body: body);

    /// <summary>GET /api/v1/barcode-studio/history · operationId: barcodeStudio_history · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> BarcodeStudioHistory() =>
        _client.Request("GET", "/api/v1/barcode-studio/history");

    /// <summary>POST /api/v1/barcode-studio/labels/render · operationId: barcodeStudio_renderLabel · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> BarcodeStudioRenderLabel(object? body) =>
        _client.Request("POST", "/api/v1/barcode-studio/labels/render", body: body);

    /// <summary>GET /api/v1/barcode-studio/profile · operationId: barcodeStudio_studioProfile · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> BarcodeStudioStudioProfile() =>
        _client.Request("GET", "/api/v1/barcode-studio/profile");

    /// <summary>POST /api/v1/barcode-studio/qr/generate · operationId: barcodeStudio_generateQrHandler · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> BarcodeStudioGenerateQrHandler(object? body) =>
        _client.Request("POST", "/api/v1/barcode-studio/qr/generate", body: body);

    /// <summary>POST /api/v1/barcode-studio/shipping/label · operationId: barcodeStudio_createShippingLabel · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> BarcodeStudioCreateShippingLabel(object? body) =>
        _client.Request("POST", "/api/v1/barcode-studio/shipping/label", body: body);

    /// <summary>GET /api/v1/barcode-studio/shipping/orders · operationId: barcodeStudio_shippingOrders · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> BarcodeStudioShippingOrders() =>
        _client.Request("GET", "/api/v1/barcode-studio/shipping/orders");

    /// <summary>GET /api/v1/barcode-studio/symbologies · operationId: barcodeStudio_symbologies · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> BarcodeStudioSymbologies() =>
        _client.Request("GET", "/api/v1/barcode-studio/symbologies");

    /// <summary>GET /api/v1/barcode-studio/templates · operationId: barcodeStudio_templates · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> BarcodeStudioTemplates() =>
        _client.Request("GET", "/api/v1/barcode-studio/templates");

    /// <summary>POST /api/v1/barcode-studio/templates · operationId: barcodeStudio_createTemplate · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> BarcodeStudioCreateTemplate(object? body) =>
        _client.Request("POST", "/api/v1/barcode-studio/templates", body: body);

    /// <summary>DELETE /api/v1/barcode-studio/templates/{id} · operationId: barcodeStudio_deleteTemplateHandler · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> BarcodeStudioDeleteTemplateHandler(string id) =>
        _client.Request("DELETE", "/api/v1/barcode-studio/templates/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>GET /api/v1/bi/executive-summary · operationId: biReporting_executiveSummary · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> BiReportingExecutiveSummary() =>
        _client.Request("GET", "/api/v1/bi/executive-summary");

    /// <summary>POST /api/v1/bi/marketplace-health · operationId: biReporting_marketplaceHealth · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> BiReportingMarketplaceHealth(object? body) =>
        _client.Request("POST", "/api/v1/bi/marketplace-health", body: body);

    /// <summary>GET /api/v1/bi/reports · operationId: biReporting_listReports · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> BiReportingListReports() =>
        _client.Request("GET", "/api/v1/bi/reports");

    /// <summary>POST /api/v1/bi/reports · operationId: biReporting_createReport · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> BiReportingCreateReport(object? body) =>
        _client.Request("POST", "/api/v1/bi/reports", body: body);

    /// <summary>GET /api/v1/bi/revenue-forecast · operationId: biReporting_revenueForecast · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> BiReportingRevenueForecast() =>
        _client.Request("GET", "/api/v1/bi/revenue-forecast");

    /// <summary>GET /api/v1/bi/scheduled · operationId: biReporting_scheduledReports · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> BiReportingScheduledReports() =>
        _client.Request("GET", "/api/v1/bi/scheduled");

    /// <summary>POST /api/v1/bi/scheduled · operationId: biReporting_createScheduled · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> BiReportingCreateScheduled(object? body) =>
        _client.Request("POST", "/api/v1/bi/scheduled", body: body);

    /// <summary>POST /api/v1/blog/admin/media · operationId: blog_uploadCoverImage · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> BlogUploadCoverImage(object? body) =>
        _client.Request("POST", "/api/v1/blog/admin/media", body: body);

    /// <summary>GET /api/v1/blog/admin/posts · operationId: blog_adminListPosts · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> BlogAdminListPosts() =>
        _client.Request("GET", "/api/v1/blog/admin/posts");

    /// <summary>GET /api/v1/blog/admin/posts/{slug} · operationId: blog_adminGetPost · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> BlogAdminGetPost(string slug) =>
        _client.Request("GET", "/api/v1/blog/admin/posts/{slug}", new Dictionary<string, object?> { ["slug"] = slug });

    /// <summary>GET /api/v1/blog/categories · operationId: blog_listCategories · public endpoint (no bearer token required)</summary>
    public Task<object?> BlogListCategories() =>
        _client.Request("GET", "/api/v1/blog/categories");

    /// <summary>POST /api/v1/blog/categories · operationId: blog_createCategory · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> BlogCreateCategory(object? body) =>
        _client.Request("POST", "/api/v1/blog/categories", body: body);

    /// <summary>GET /api/v1/blog/posts · operationId: blog_listPosts · public endpoint (no bearer token required)</summary>
    public Task<object?> BlogListPosts() =>
        _client.Request("GET", "/api/v1/blog/posts");

    /// <summary>POST /api/v1/blog/posts · operationId: blog_createPost · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> BlogCreatePost(object? body) =>
        _client.Request("POST", "/api/v1/blog/posts", body: body);

    /// <summary>GET /api/v1/blog/posts/{slug} · operationId: blog_getPost · public endpoint (no bearer token required)</summary>
    public Task<object?> BlogGetPost(string slug) =>
        _client.Request("GET", "/api/v1/blog/posts/{slug}", new Dictionary<string, object?> { ["slug"] = slug });

    /// <summary>PUT /api/v1/blog/posts/{slug} · operationId: blog_updatePost · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> BlogUpdatePost(string slug, object? body) =>
        _client.Request("PUT", "/api/v1/blog/posts/{slug}", new Dictionary<string, object?> { ["slug"] = slug }, body: body);

    /// <summary>GET /api/v1/builder/catalog · operationId: visualBuilder_vendorCatalog · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VisualBuilderVendorCatalog() =>
        _client.Request("GET", "/api/v1/builder/catalog");

    /// <summary>GET /api/v1/builder/chrome · operationId: visualBuilder_renderChrome · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VisualBuilderRenderChrome() =>
        _client.Request("GET", "/api/v1/builder/chrome");

    /// <summary>GET /api/v1/builder/components · operationId: visualBuilder_listComponents · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VisualBuilderListComponents() =>
        _client.Request("GET", "/api/v1/builder/components");

    /// <summary>PUT /api/v1/builder/components · operationId: visualBuilder_saveComponent · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VisualBuilderSaveComponent(object? body) =>
        _client.Request("PUT", "/api/v1/builder/components", body: body);

    /// <summary>DELETE /api/v1/builder/components/{id} · operationId: visualBuilder_deleteComponent · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VisualBuilderDeleteComponent(string id) =>
        _client.Request("DELETE", "/api/v1/builder/components/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>GET /api/v1/builder/documents · operationId: visualBuilder_listDocuments · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VisualBuilderListDocuments() =>
        _client.Request("GET", "/api/v1/builder/documents");

    /// <summary>POST /api/v1/builder/documents · operationId: visualBuilder_createDocument · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VisualBuilderCreateDocument(object? body) =>
        _client.Request("POST", "/api/v1/builder/documents", body: body);

    /// <summary>GET /api/v1/builder/documents/{id} · operationId: visualBuilder_getDocument · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VisualBuilderGetDocument(string id) =>
        _client.Request("GET", "/api/v1/builder/documents/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>PUT /api/v1/builder/documents/{id} · operationId: visualBuilder_saveDraft · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VisualBuilderSaveDraft(string id, object? body) =>
        _client.Request("PUT", "/api/v1/builder/documents/{id}", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>DELETE /api/v1/builder/documents/{id} · operationId: visualBuilder_deleteDocument · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VisualBuilderDeleteDocument(string id) =>
        _client.Request("DELETE", "/api/v1/builder/documents/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>GET /api/v1/builder/documents/{id}/export · operationId: visualBuilder_exportDocument · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VisualBuilderExportDocument(string id) =>
        _client.Request("GET", "/api/v1/builder/documents/{id}/export", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>GET /api/v1/builder/documents/{id}/preview · operationId: visualBuilder_previewDocument · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VisualBuilderPreviewDocument(string id) =>
        _client.Request("GET", "/api/v1/builder/documents/{id}/preview", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>POST /api/v1/builder/documents/{id}/publish · operationId: visualBuilder_publishDocument · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VisualBuilderPublishDocument(string id, object? body) =>
        _client.Request("POST", "/api/v1/builder/documents/{id}/publish", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/builder/documents/{id}/unpublish · operationId: visualBuilder_unpublishDocument · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VisualBuilderUnpublishDocument(string id, object? body) =>
        _client.Request("POST", "/api/v1/builder/documents/{id}/unpublish", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/builder/documents/{id}/validate · operationId: visualBuilder_validateDraft · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VisualBuilderValidateDraft(string id, object? body) =>
        _client.Request("POST", "/api/v1/builder/documents/{id}/validate", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/builder/documents/{id}/versions · operationId: visualBuilder_listVersions · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VisualBuilderListVersions(string id) =>
        _client.Request("GET", "/api/v1/builder/documents/{id}/versions", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>POST /api/v1/builder/documents/{id}/versions/{versionId}/restore · operationId: visualBuilder_restoreVersion · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VisualBuilderRestoreVersion(string id, string versionId, object? body) =>
        _client.Request("POST", "/api/v1/builder/documents/{id}/versions/{versionId}/restore", new Dictionary<string, object?> { ["id"] = id, ["versionId"] = versionId }, body: body);

    /// <summary>POST /api/v1/builder/documents/import · operationId: visualBuilder_importDocument · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VisualBuilderImportDocument(object? body) =>
        _client.Request("POST", "/api/v1/builder/documents/import", body: body);

    /// <summary>GET /api/v1/builder/experiments · operationId: visualBuilder_listExperiments · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VisualBuilderListExperiments() =>
        _client.Request("GET", "/api/v1/builder/experiments");

    /// <summary>POST /api/v1/builder/experiments · operationId: visualBuilder_createExperiment · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VisualBuilderCreateExperiment(object? body) =>
        _client.Request("POST", "/api/v1/builder/experiments", body: body);

    /// <summary>PATCH /api/v1/builder/experiments/{id} · operationId: visualBuilder_setExperimentStatus · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VisualBuilderSetExperimentStatus(string id, object? body) =>
        _client.Request("PATCH", "/api/v1/builder/experiments/{id}", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/builder/experiments/{id}/convert · operationId: visualBuilder_recordConversion · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VisualBuilderRecordConversion(string id, object? body) =>
        _client.Request("POST", "/api/v1/builder/experiments/{id}/convert", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/builder/forms · operationId: visualBuilder_listForms · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VisualBuilderListForms() =>
        _client.Request("GET", "/api/v1/builder/forms");

    /// <summary>PUT /api/v1/builder/forms · operationId: visualBuilder_saveForm · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VisualBuilderSaveForm(object? body) =>
        _client.Request("PUT", "/api/v1/builder/forms", body: body);

    /// <summary>GET /api/v1/builder/forms/{id}/submissions · operationId: visualBuilder_formSubmissions · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VisualBuilderFormSubmissions(string id) =>
        _client.Request("GET", "/api/v1/builder/forms/{id}/submissions", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>POST /api/v1/builder/forms/{id}/submit · operationId: visualBuilder_submitPublicForm · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VisualBuilderSubmitPublicForm(string id, object? body) =>
        _client.Request("POST", "/api/v1/builder/forms/{id}/submit", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/builder/media · operationId: visualBuilder_listMedia · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VisualBuilderListMedia() =>
        _client.Request("GET", "/api/v1/builder/media");

    /// <summary>POST /api/v1/builder/media · operationId: visualBuilder_uploadMedia · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VisualBuilderUploadMedia(object? body) =>
        _client.Request("POST", "/api/v1/builder/media", body: body);

    /// <summary>PATCH /api/v1/builder/media/{id} · operationId: visualBuilder_updateMedia · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VisualBuilderUpdateMedia(string id, object? body) =>
        _client.Request("PATCH", "/api/v1/builder/media/{id}", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>DELETE /api/v1/builder/media/{id} · operationId: visualBuilder_deleteMedia · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VisualBuilderDeleteMedia(string id) =>
        _client.Request("DELETE", "/api/v1/builder/media/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>GET /api/v1/builder/media/folders · operationId: visualBuilder_listMediaFolders · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VisualBuilderListMediaFolders() =>
        _client.Request("GET", "/api/v1/builder/media/folders");

    /// <summary>POST /api/v1/builder/newsletter/subscribe · operationId: visualBuilder_subscribeNewsletter · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VisualBuilderSubscribeNewsletter(object? body) =>
        _client.Request("POST", "/api/v1/builder/newsletter/subscribe", body: body);

    /// <summary>GET /api/v1/builder/popups · operationId: visualBuilder_listPopups · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VisualBuilderListPopups() =>
        _client.Request("GET", "/api/v1/builder/popups");

    /// <summary>GET /api/v1/builder/render · operationId: visualBuilder_renderPublished · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VisualBuilderRenderPublished() =>
        _client.Request("GET", "/api/v1/builder/render");

    /// <summary>GET /api/v1/builder/theme · operationId: visualBuilder_getTheme · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VisualBuilderGetTheme() =>
        _client.Request("GET", "/api/v1/builder/theme");

    /// <summary>PUT /api/v1/builder/theme · operationId: visualBuilder_saveTheme · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VisualBuilderSaveTheme(object? body) =>
        _client.Request("PUT", "/api/v1/builder/theme", body: body);

    /// <summary>GET /api/v1/builder/widgets · operationId: visualBuilder_widgetCatalog · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VisualBuilderWidgetCatalog() =>
        _client.Request("GET", "/api/v1/builder/widgets");

    /// <summary>GET /api/v1/bundles · operationId: bundle_listBundles · public endpoint (no bearer token required)</summary>
    public Task<object?> BundleListBundles() =>
        _client.Request("GET", "/api/v1/bundles");

    /// <summary>POST /api/v1/bundles · operationId: bundle_createBundle · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> BundleCreateBundle(object? body) =>
        _client.Request("POST", "/api/v1/bundles", body: body);

    /// <summary>GET /api/v1/business-rules/rules · operationId: businessRule_listRules · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> BusinessRuleListRules() =>
        _client.Request("GET", "/api/v1/business-rules/rules");

    /// <summary>POST /api/v1/business-rules/rules · operationId: businessRule_createRule · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> BusinessRuleCreateRule(object? body) =>
        _client.Request("POST", "/api/v1/business-rules/rules", body: body);

    /// <summary>POST /api/v1/business-rules/rules/{id}/execute · operationId: businessRule_executeRule · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> BusinessRuleExecuteRule(string id, object? body) =>
        _client.Request("POST", "/api/v1/business-rules/rules/{id}/execute", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/calendar/availability · operationId: schedulingCalendar_listAvailability · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SchedulingCalendarListAvailability() =>
        _client.Request("GET", "/api/v1/calendar/availability");

    /// <summary>POST /api/v1/calendar/availability · operationId: schedulingCalendar_createAvailability · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SchedulingCalendarCreateAvailability(object? body) =>
        _client.Request("POST", "/api/v1/calendar/availability", body: body);

    /// <summary>POST /api/v1/calendar/recurring · operationId: schedulingCalendar_addRecurring · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SchedulingCalendarAddRecurring(object? body) =>
        _client.Request("POST", "/api/v1/calendar/recurring", body: body);

    /// <summary>GET /api/v1/calendar/resources · operationId: schedulingCalendar_listResources · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SchedulingCalendarListResources() =>
        _client.Request("GET", "/api/v1/calendar/resources");

    /// <summary>POST /api/v1/calendar/resources · operationId: schedulingCalendar_createResource · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SchedulingCalendarCreateResource(object? body) =>
        _client.Request("POST", "/api/v1/calendar/resources", body: body);

    /// <summary>GET /api/v1/calendar/syncs · operationId: schedulingCalendar_listSyncs · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SchedulingCalendarListSyncs() =>
        _client.Request("GET", "/api/v1/calendar/syncs");

    /// <summary>POST /api/v1/calendar/syncs · operationId: schedulingCalendar_createSync · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SchedulingCalendarCreateSync(object? body) =>
        _client.Request("POST", "/api/v1/calendar/syncs", body: body);

    /// <summary>GET /api/v1/campaigns · operationId: campaign_listCampaigns · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CampaignListCampaigns() =>
        _client.Request("GET", "/api/v1/campaigns");

    /// <summary>POST /api/v1/campaigns · operationId: campaign_createCampaign · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CampaignCreateCampaign(object? body) =>
        _client.Request("POST", "/api/v1/campaigns", body: body);

    /// <summary>GET /api/v1/campaigns/{id}/analytics · operationId: campaign_analytics · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CampaignAnalytics(string id) =>
        _client.Request("GET", "/api/v1/campaigns/{id}/analytics", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>POST /api/v1/campaigns/{id}/send · operationId: campaign_sendCampaign · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CampaignSendCampaign(string id, object? body) =>
        _client.Request("POST", "/api/v1/campaigns/{id}/send", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/catalog/approval/{productId}/admin · operationId: catalog_adminApprove · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CatalogAdminApprove(string productId, object? body) =>
        _client.Request("POST", "/api/v1/catalog/approval/{productId}/admin", new Dictionary<string, object?> { ["productId"] = productId }, body: body);

    /// <summary>GET /api/v1/catalog/approval/{productId}/history · operationId: catalog_statusHistory · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CatalogStatusHistory(string productId) =>
        _client.Request("GET", "/api/v1/catalog/approval/{productId}/history", new Dictionary<string, object?> { ["productId"] = productId });

    /// <summary>POST /api/v1/catalog/approval/{productId}/transition · operationId: catalog_transitionStatus · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CatalogTransitionStatus(string productId, object? body) =>
        _client.Request("POST", "/api/v1/catalog/approval/{productId}/transition", new Dictionary<string, object?> { ["productId"] = productId }, body: body);

    /// <summary>GET /api/v1/catalog/approval/pending · operationId: catalog_pendingReview · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CatalogPendingReview() =>
        _client.Request("GET", "/api/v1/catalog/approval/pending");

    /// <summary>GET /api/v1/catalog/brands · operationId: catalog_listBrands · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CatalogListBrands() =>
        _client.Request("GET", "/api/v1/catalog/brands");

    /// <summary>POST /api/v1/catalog/brands · operationId: catalog_createBrand · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CatalogCreateBrand(object? body) =>
        _client.Request("POST", "/api/v1/catalog/brands", body: body);

    /// <summary>GET /api/v1/catalog/brands/{id} · operationId: catalog_getBrand · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CatalogGetBrand(string id) =>
        _client.Request("GET", "/api/v1/catalog/brands/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>PUT /api/v1/catalog/brands/{id} · operationId: catalog_updateBrand · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CatalogUpdateBrand(string id, object? body) =>
        _client.Request("PUT", "/api/v1/catalog/brands/{id}", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>DELETE /api/v1/catalog/brands/{id} · operationId: catalog_deleteBrand · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CatalogDeleteBrand(string id) =>
        _client.Request("DELETE", "/api/v1/catalog/brands/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>GET /api/v1/catalog/collections · operationId: catalog_listCollections · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CatalogListCollections() =>
        _client.Request("GET", "/api/v1/catalog/collections");

    /// <summary>POST /api/v1/catalog/collections · operationId: catalog_createCollection · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CatalogCreateCollection(object? body) =>
        _client.Request("POST", "/api/v1/catalog/collections", body: body);

    /// <summary>GET /api/v1/catalog/inventory/{productId} · operationId: catalog_getInventory · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CatalogGetInventory(string productId) =>
        _client.Request("GET", "/api/v1/catalog/inventory/{productId}", new Dictionary<string, object?> { ["productId"] = productId });

    /// <summary>POST /api/v1/catalog/inventory/{productId}/adjust · operationId: catalog_adjustInventory · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CatalogAdjustInventory(string productId, object? body) =>
        _client.Request("POST", "/api/v1/catalog/inventory/{productId}/adjust", new Dictionary<string, object?> { ["productId"] = productId }, body: body);

    /// <summary>GET /api/v1/catalog/media/{productId} · operationId: catalog_listMedia · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CatalogListMedia(string productId) =>
        _client.Request("GET", "/api/v1/catalog/media/{productId}", new Dictionary<string, object?> { ["productId"] = productId });

    /// <summary>POST /api/v1/catalog/media/{productId} · operationId: catalog_addMedia · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CatalogAddMedia(string productId, object? body) =>
        _client.Request("POST", "/api/v1/catalog/media/{productId}", new Dictionary<string, object?> { ["productId"] = productId }, body: body);

    /// <summary>GET /api/v1/catalog/pricing/{productId} · operationId: catalog_listPricingRules · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CatalogListPricingRules(string productId) =>
        _client.Request("GET", "/api/v1/catalog/pricing/{productId}", new Dictionary<string, object?> { ["productId"] = productId });

    /// <summary>GET /api/v1/catalog/pricing/{productId}/final · operationId: catalog_finalPrice · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CatalogFinalPrice(string productId) =>
        _client.Request("GET", "/api/v1/catalog/pricing/{productId}/final", new Dictionary<string, object?> { ["productId"] = productId });

    /// <summary>POST /api/v1/catalog/pricing/{productId}/rules · operationId: catalog_createPricingRule · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CatalogCreatePricingRule(string productId, object? body) =>
        _client.Request("POST", "/api/v1/catalog/pricing/{productId}/rules", new Dictionary<string, object?> { ["productId"] = productId }, body: body);

    /// <summary>GET /api/v1/catalog/seo/{productId} · operationId: catalog_getSeo · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CatalogGetSeo(string productId) =>
        _client.Request("GET", "/api/v1/catalog/seo/{productId}", new Dictionary<string, object?> { ["productId"] = productId });

    /// <summary>PUT /api/v1/catalog/seo/{productId} · operationId: catalog_updateSeo · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CatalogUpdateSeo(string productId, object? body) =>
        _client.Request("PUT", "/api/v1/catalog/seo/{productId}", new Dictionary<string, object?> { ["productId"] = productId }, body: body);

    /// <summary>GET /api/v1/catalog/tags · operationId: catalog_listTags · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CatalogListTags() =>
        _client.Request("GET", "/api/v1/catalog/tags");

    /// <summary>POST /api/v1/catalog/tags · operationId: catalog_createTag · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CatalogCreateTag(object? body) =>
        _client.Request("POST", "/api/v1/catalog/tags", body: body);

    /// <summary>GET /api/v1/catalog/tags/trending · operationId: catalog_trendingTags · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CatalogTrendingTags() =>
        _client.Request("GET", "/api/v1/catalog/tags/trending");

    /// <summary>GET /api/v1/certifications/certifications · operationId: certificationFramework_listCertifications · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CertificationFrameworkListCertifications() =>
        _client.Request("GET", "/api/v1/certifications/certifications");

    /// <summary>POST /api/v1/certifications/certifications · operationId: certificationFramework_createCertification · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CertificationFrameworkCreateCertification(object? body) =>
        _client.Request("POST", "/api/v1/certifications/certifications", body: body);

    /// <summary>POST /api/v1/certifications/certifications/{id}/certify · operationId: certificationFramework_certify · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CertificationFrameworkCertify(string id, object? body) =>
        _client.Request("POST", "/api/v1/certifications/certifications/{id}/certify", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/certifications/certifications/{id}/checklist · operationId: certificationFramework_listChecklist · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CertificationFrameworkListChecklist(string id) =>
        _client.Request("GET", "/api/v1/certifications/certifications/{id}/checklist", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>POST /api/v1/certifications/checklist-items · operationId: certificationFramework_addChecklistItem · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CertificationFrameworkAddChecklistItem(object? body) =>
        _client.Request("POST", "/api/v1/certifications/checklist-items", body: body);

    /// <summary>GET /api/v1/chat/admin/flagged · operationId: chat_adminListFlagged · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ChatAdminListFlagged() =>
        _client.Request("GET", "/api/v1/chat/admin/flagged");

    /// <summary>POST /api/v1/chat/admin/messages/{id}/hide · operationId: chat_adminHideMessage · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ChatAdminHideMessage(string id, object? body) =>
        _client.Request("POST", "/api/v1/chat/admin/messages/{id}/hide", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/chat/conversations · operationId: chat_listMyConversations · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ChatListMyConversations() =>
        _client.Request("GET", "/api/v1/chat/conversations");

    /// <summary>GET /api/v1/chat/conversations/{id} · operationId: chat_getConversation · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ChatGetConversation(string id) =>
        _client.Request("GET", "/api/v1/chat/conversations/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>GET /api/v1/chat/conversations/{id}/messages · operationId: chat_listMessages · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ChatListMessages(string id) =>
        _client.Request("GET", "/api/v1/chat/conversations/{id}/messages", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>POST /api/v1/chat/conversations/{id}/messages · operationId: chat_sendMessage · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ChatSendMessage(string id, object? body) =>
        _client.Request("POST", "/api/v1/chat/conversations/{id}/messages", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/chat/conversations/{id}/read · operationId: chat_markRead · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ChatMarkRead(string id, object? body) =>
        _client.Request("POST", "/api/v1/chat/conversations/{id}/read", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/chat/conversations/direct · operationId: chat_createDirectConversation · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ChatCreateDirectConversation(object? body) =>
        _client.Request("POST", "/api/v1/chat/conversations/direct", body: body);

    /// <summary>POST /api/v1/chat/conversations/support · operationId: chat_createSupportConversation · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ChatCreateSupportConversation(object? body) =>
        _client.Request("POST", "/api/v1/chat/conversations/support", body: body);

    /// <summary>POST /api/v1/chat/messages/{id}/flag · operationId: chat_flagMessage · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ChatFlagMessage(string id, object? body) =>
        _client.Request("POST", "/api/v1/chat/messages/{id}/flag", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/chat/upload · operationId: chat_uploadAttachment · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ChatUploadAttachment(object? body) =>
        _client.Request("POST", "/api/v1/chat/upload", body: body);

    /// <summary>POST /api/v1/cms/ab-tests · operationId: cms_createAbTest · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CmsCreateAbTest(object? body) =>
        _client.Request("POST", "/api/v1/cms/ab-tests", body: body);

    /// <summary>GET /api/v1/cms/faq · operationId: cms_listFaq · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CmsListFaq() =>
        _client.Request("GET", "/api/v1/cms/faq");

    /// <summary>POST /api/v1/cms/faq · operationId: cms_createFaq · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CmsCreateFaq(object? body) =>
        _client.Request("POST", "/api/v1/cms/faq", body: body);

    /// <summary>GET /api/v1/cms/landing-pages · operationId: cms_listLanding · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CmsListLanding() =>
        _client.Request("GET", "/api/v1/cms/landing-pages");

    /// <summary>POST /api/v1/cms/landing-pages · operationId: cms_createLanding · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CmsCreateLanding(object? body) =>
        _client.Request("POST", "/api/v1/cms/landing-pages", body: body);

    /// <summary>POST /api/v1/cms/landing-pages/{id}/publish · operationId: cms_publishLanding · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CmsPublishLanding(string id, object? body) =>
        _client.Request("POST", "/api/v1/cms/landing-pages/{id}/publish", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/collaboration/members · operationId: collaboration_addMember · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CollaborationAddMember(object? body) =>
        _client.Request("POST", "/api/v1/collaboration/members", body: body);

    /// <summary>POST /api/v1/collaboration/messages · operationId: collaboration_sendMessage · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CollaborationSendMessage(object? body) =>
        _client.Request("POST", "/api/v1/collaboration/messages", body: body);

    /// <summary>POST /api/v1/collaboration/notes · operationId: collaboration_addNote · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CollaborationAddNote(object? body) =>
        _client.Request("POST", "/api/v1/collaboration/notes", body: body);

    /// <summary>POST /api/v1/collaboration/sessions · operationId: collaboration_openSession · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CollaborationOpenSession(object? body) =>
        _client.Request("POST", "/api/v1/collaboration/sessions", body: body);

    /// <summary>GET /api/v1/collaboration/sessions/{sessionId}/messages · operationId: collaboration_listMessages · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CollaborationListMessages(string sessionId) =>
        _client.Request("GET", "/api/v1/collaboration/sessions/{sessionId}/messages", new Dictionary<string, object?> { ["sessionId"] = sessionId });

    /// <summary>POST /api/v1/collaboration/whiteboards · operationId: collaboration_createWhiteboard · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CollaborationCreateWhiteboard(object? body) =>
        _client.Request("POST", "/api/v1/collaboration/whiteboards", body: body);

    /// <summary>GET /api/v1/collaboration/workspaces · operationId: collaboration_listWorkspaces · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CollaborationListWorkspaces() =>
        _client.Request("GET", "/api/v1/collaboration/workspaces");

    /// <summary>POST /api/v1/collaboration/workspaces · operationId: collaboration_createWorkspace · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CollaborationCreateWorkspace(object? body) =>
        _client.Request("POST", "/api/v1/collaboration/workspaces", body: body);

    /// <summary>GET /api/v1/collaboration/workspaces/{workspaceId}/members · operationId: collaboration_listMembers · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CollaborationListMembers(string workspaceId) =>
        _client.Request("GET", "/api/v1/collaboration/workspaces/{workspaceId}/members", new Dictionary<string, object?> { ["workspaceId"] = workspaceId });

    /// <summary>GET /api/v1/command-center/commands · operationId: commandCenter_listExecutions · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CommandCenterListExecutions() =>
        _client.Request("GET", "/api/v1/command-center/commands");

    /// <summary>POST /api/v1/command-center/commands · operationId: commandCenter_executeCommand · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CommandCenterExecuteCommand(object? body) =>
        _client.Request("POST", "/api/v1/command-center/commands", body: body);

    /// <summary>GET /api/v1/command-center/dashboards/{dashboardId}/widgets · operationId: commandCenter_listWidgets · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CommandCenterListWidgets(string dashboardId) =>
        _client.Request("GET", "/api/v1/command-center/dashboards/{dashboardId}/widgets", new Dictionary<string, object?> { ["dashboardId"] = dashboardId });

    /// <summary>POST /api/v1/command-center/widgets · operationId: commandCenter_addWidget · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CommandCenterAddWidget(object? body) =>
        _client.Request("POST", "/api/v1/command-center/widgets", body: body);

    /// <summary>GET /api/v1/commerce-engine/capabilities · operationId: unifiedCommerceEngine_listCapabilities · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> UnifiedCommerceEngineListCapabilities() =>
        _client.Request("GET", "/api/v1/commerce-engine/capabilities");

    /// <summary>GET /api/v1/commerce-engine/capabilities/{type} · operationId: unifiedCommerceEngine_capabilityForType · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> UnifiedCommerceEngineCapabilityForType(string type) =>
        _client.Request("GET", "/api/v1/commerce-engine/capabilities/{type}", new Dictionary<string, object?> { ["type"] = type });

    /// <summary>POST /api/v1/commerce-engine/capabilities/seed · operationId: unifiedCommerceEngine_seedCapabilities · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> UnifiedCommerceEngineSeedCapabilities(object? body) =>
        _client.Request("POST", "/api/v1/commerce-engine/capabilities/seed", body: body);

    /// <summary>GET /api/v1/commerce-engine/insights · operationId: unifiedCommerceEngine_listInsights · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> UnifiedCommerceEngineListInsights() =>
        _client.Request("GET", "/api/v1/commerce-engine/insights");

    /// <summary>POST /api/v1/commerce-engine/insights · operationId: unifiedCommerceEngine_recordInsight · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> UnifiedCommerceEngineRecordInsight(object? body) =>
        _client.Request("POST", "/api/v1/commerce-engine/insights", body: body);

    /// <summary>GET /api/v1/commerce-engine/vendor-configs · operationId: unifiedCommerceEngine_listVendorConfigs · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> UnifiedCommerceEngineListVendorConfigs() =>
        _client.Request("GET", "/api/v1/commerce-engine/vendor-configs");

    /// <summary>POST /api/v1/commerce-engine/vendor-configs · operationId: unifiedCommerceEngine_upsertVendorConfig · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> UnifiedCommerceEngineUpsertVendorConfig(object? body) =>
        _client.Request("POST", "/api/v1/commerce-engine/vendor-configs", body: body);

    /// <summary>GET /api/v1/commerce-os/agents · operationId: commerceOS_listAgents · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CommerceOSListAgents() =>
        _client.Request("GET", "/api/v1/commerce-os/agents");

    /// <summary>POST /api/v1/commerce-os/agents · operationId: commerceOS_registerAgent · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CommerceOSRegisterAgent(object? body) =>
        _client.Request("POST", "/api/v1/commerce-os/agents", body: body);

    /// <summary>PUT /api/v1/commerce-os/agents/{id}/activate · operationId: commerceOS_activateAgent · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CommerceOSActivateAgent(string id, object? body) =>
        _client.Request("PUT", "/api/v1/commerce-os/agents/{id}/activate", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/commerce-os/agents/tasks · operationId: commerceOS_listTasks · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CommerceOSListTasks() =>
        _client.Request("GET", "/api/v1/commerce-os/agents/tasks");

    /// <summary>POST /api/v1/commerce-os/agents/tasks · operationId: commerceOS_dispatchTask · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CommerceOSDispatchTask(object? body) =>
        _client.Request("POST", "/api/v1/commerce-os/agents/tasks", body: body);

    /// <summary>PUT /api/v1/commerce-os/agents/tasks/{id}/complete · operationId: commerceOS_completeTask · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CommerceOSCompleteTask(string id, object? body) =>
        _client.Request("PUT", "/api/v1/commerce-os/agents/tasks/{id}/complete", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/commerce-os/alerts · operationId: commerceOS_listAlerts · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CommerceOSListAlerts() =>
        _client.Request("GET", "/api/v1/commerce-os/alerts");

    /// <summary>POST /api/v1/commerce-os/alerts · operationId: commerceOS_createAlert · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CommerceOSCreateAlert(object? body) =>
        _client.Request("POST", "/api/v1/commerce-os/alerts", body: body);

    /// <summary>PUT /api/v1/commerce-os/alerts/{id}/acknowledge · operationId: commerceOS_acknowledgeAlert · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CommerceOSAcknowledgeAlert(string id, object? body) =>
        _client.Request("PUT", "/api/v1/commerce-os/alerts/{id}/acknowledge", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>PUT /api/v1/commerce-os/alerts/{id}/resolve · operationId: commerceOS_resolveAlert · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CommerceOSResolveAlert(string id, object? body) =>
        _client.Request("PUT", "/api/v1/commerce-os/alerts/{id}/resolve", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/commerce-os/contracts · operationId: commerceOS_listContracts · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CommerceOSListContracts() =>
        _client.Request("GET", "/api/v1/commerce-os/contracts");

    /// <summary>POST /api/v1/commerce-os/contracts · operationId: commerceOS_createContract · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CommerceOSCreateContract(object? body) =>
        _client.Request("POST", "/api/v1/commerce-os/contracts", body: body);

    /// <summary>PUT /api/v1/commerce-os/contracts/{id}/execute · operationId: commerceOS_executeContract · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CommerceOSExecuteContract(string id, object? body) =>
        _client.Request("PUT", "/api/v1/commerce-os/contracts/{id}/execute", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/commerce-os/dashboards · operationId: commerceOS_listDashboards · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CommerceOSListDashboards() =>
        _client.Request("GET", "/api/v1/commerce-os/dashboards");

    /// <summary>POST /api/v1/commerce-os/dashboards · operationId: commerceOS_createDashboard · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CommerceOSCreateDashboard(object? body) =>
        _client.Request("POST", "/api/v1/commerce-os/dashboards", body: body);

    /// <summary>GET /api/v1/commerce-os/identities · operationId: commerceOS_listIdentities · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CommerceOSListIdentities() =>
        _client.Request("GET", "/api/v1/commerce-os/identities");

    /// <summary>POST /api/v1/commerce-os/identities · operationId: commerceOS_createIdentity · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CommerceOSCreateIdentity(object? body) =>
        _client.Request("POST", "/api/v1/commerce-os/identities", body: body);

    /// <summary>POST /api/v1/commerce-os/identities/{id}/credentials · operationId: commerceOS_addCredential · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CommerceOSAddCredential(string id, object? body) =>
        _client.Request("POST", "/api/v1/commerce-os/identities/{id}/credentials", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/commissions/admin/records · operationId: commission_adminList · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CommissionAdminList() =>
        _client.Request("GET", "/api/v1/commissions/admin/records");

    /// <summary>POST /api/v1/commissions/resolve · operationId: commission_resolveRate · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CommissionResolveRate(object? body) =>
        _client.Request("POST", "/api/v1/commissions/resolve", body: body);

    /// <summary>GET /api/v1/commissions/rules · operationId: commission_listRules · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CommissionListRules() =>
        _client.Request("GET", "/api/v1/commissions/rules");

    /// <summary>POST /api/v1/commissions/rules · operationId: commission_createRule · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CommissionCreateRule(object? body) =>
        _client.Request("POST", "/api/v1/commissions/rules", body: body);

    /// <summary>PUT /api/v1/commissions/rules/{id} · operationId: commission_updateRule · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CommissionUpdateRule(string id, object? body) =>
        _client.Request("PUT", "/api/v1/commissions/rules/{id}", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/commissions/vendor/summary · operationId: commission_vendorSummary · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CommissionVendorSummary() =>
        _client.Request("GET", "/api/v1/commissions/vendor/summary");

    /// <summary>POST /api/v1/communities/{productId}/join · operationId: community_join · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CommunityJoin(string productId, object? body) =>
        _client.Request("POST", "/api/v1/communities/{productId}/join", new Dictionary<string, object?> { ["productId"] = productId }, body: body);

    /// <summary>GET /api/v1/communities/{productId}/members · operationId: community_listMembers · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CommunityListMembers(string productId) =>
        _client.Request("GET", "/api/v1/communities/{productId}/members", new Dictionary<string, object?> { ["productId"] = productId });

    /// <summary>POST /api/v1/communities/{productId}/moderate · operationId: community_moderate · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CommunityModerate(string productId, object? body) =>
        _client.Request("POST", "/api/v1/communities/{productId}/moderate", new Dictionary<string, object?> { ["productId"] = productId }, body: body);

    /// <summary>GET /api/v1/communities/{productId}/posts · operationId: community_listPosts · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CommunityListPosts(string productId) =>
        _client.Request("GET", "/api/v1/communities/{productId}/posts", new Dictionary<string, object?> { ["productId"] = productId });

    /// <summary>POST /api/v1/communities/{productId}/posts · operationId: community_createPost · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CommunityCreatePost(string productId, object? body) =>
        _client.Request("POST", "/api/v1/communities/{productId}/posts", new Dictionary<string, object?> { ["productId"] = productId }, body: body);

    /// <summary>POST /api/v1/community-platform/events · operationId: communityPlatform_createEvent · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CommunityPlatformCreateEvent(object? body) =>
        _client.Request("POST", "/api/v1/community-platform/events", body: body);

    /// <summary>POST /api/v1/community-platform/groups · operationId: communityPlatform_createGroup · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CommunityPlatformCreateGroup(object? body) =>
        _client.Request("POST", "/api/v1/community-platform/groups", body: body);

    /// <summary>POST /api/v1/consent-center/consent-versions · operationId: consentPrivacy_createVersion · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ConsentPrivacyCreateVersion(object? body) =>
        _client.Request("POST", "/api/v1/consent-center/consent-versions", body: body);

    /// <summary>GET /api/v1/consent-center/consents · operationId: consentPrivacy_listConsents · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ConsentPrivacyListConsents() =>
        _client.Request("GET", "/api/v1/consent-center/consents");

    /// <summary>POST /api/v1/consent-center/consents · operationId: consentPrivacy_setConsent · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ConsentPrivacySetConsent(object? body) =>
        _client.Request("POST", "/api/v1/consent-center/consents", body: body);

    /// <summary>GET /api/v1/consent-center/privacy-requests · operationId: consentPrivacy_listRequests · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ConsentPrivacyListRequests() =>
        _client.Request("GET", "/api/v1/consent-center/privacy-requests");

    /// <summary>POST /api/v1/consent-center/privacy-requests · operationId: consentPrivacy_createRequest · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ConsentPrivacyCreateRequest(object? body) =>
        _client.Request("POST", "/api/v1/consent-center/privacy-requests", body: body);

    /// <summary>GET /api/v1/content-intelligence/assets · operationId: contentIntelligence_listAssets · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ContentIntelligenceListAssets() =>
        _client.Request("GET", "/api/v1/content-intelligence/assets");

    /// <summary>POST /api/v1/content-intelligence/assets · operationId: contentIntelligence_registerAsset · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ContentIntelligenceRegisterAsset(object? body) =>
        _client.Request("POST", "/api/v1/content-intelligence/assets", body: body);

    /// <summary>GET /api/v1/content-intelligence/assets/{assetId}/tags · operationId: contentIntelligence_listTags · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ContentIntelligenceListTags(string assetId) =>
        _client.Request("GET", "/api/v1/content-intelligence/assets/{assetId}/tags", new Dictionary<string, object?> { ["assetId"] = assetId });

    /// <summary>POST /api/v1/content-intelligence/classifications · operationId: contentIntelligence_classifyAsset · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ContentIntelligenceClassifyAsset(object? body) =>
        _client.Request("POST", "/api/v1/content-intelligence/classifications", body: body);

    /// <summary>POST /api/v1/content-intelligence/tags · operationId: contentIntelligence_tagAsset · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ContentIntelligenceTagAsset(object? body) =>
        _client.Request("POST", "/api/v1/content-intelligence/tags", body: body);

    /// <summary>GET /api/v1/content-intelligence/transcode-jobs · operationId: contentIntelligence_listTranscodes · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ContentIntelligenceListTranscodes() =>
        _client.Request("GET", "/api/v1/content-intelligence/transcode-jobs");

    /// <summary>POST /api/v1/content-intelligence/transcode-jobs · operationId: contentIntelligence_createTranscode · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ContentIntelligenceCreateTranscode(object? body) =>
        _client.Request("POST", "/api/v1/content-intelligence/transcode-jobs", body: body);

    /// <summary>POST /api/v1/contracts-clm/approvals · operationId: contractLifecycle_addApproval · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ContractLifecycleAddApproval(object? body) =>
        _client.Request("POST", "/api/v1/contracts-clm/approvals", body: body);

    /// <summary>POST /api/v1/contracts-clm/clauses · operationId: contractLifecycle_addClause · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ContractLifecycleAddClause(object? body) =>
        _client.Request("POST", "/api/v1/contracts-clm/clauses", body: body);

    /// <summary>GET /api/v1/contracts-clm/contracts/{contractId}/approvals · operationId: contractLifecycle_listApprovals · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ContractLifecycleListApprovals(string contractId) =>
        _client.Request("GET", "/api/v1/contracts-clm/contracts/{contractId}/approvals", new Dictionary<string, object?> { ["contractId"] = contractId });

    /// <summary>GET /api/v1/contracts-clm/contracts/{contractId}/clauses · operationId: contractLifecycle_listClauses · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ContractLifecycleListClauses(string contractId) =>
        _client.Request("GET", "/api/v1/contracts-clm/contracts/{contractId}/clauses", new Dictionary<string, object?> { ["contractId"] = contractId });

    /// <summary>GET /api/v1/contracts-clm/contracts/{contractId}/obligations · operationId: contractLifecycle_listObligations · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ContractLifecycleListObligations(string contractId) =>
        _client.Request("GET", "/api/v1/contracts-clm/contracts/{contractId}/obligations", new Dictionary<string, object?> { ["contractId"] = contractId });

    /// <summary>POST /api/v1/contracts-clm/obligations · operationId: contractLifecycle_addObligation · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ContractLifecycleAddObligation(object? body) =>
        _client.Request("POST", "/api/v1/contracts-clm/obligations", body: body);

    /// <summary>GET /api/v1/contracts-clm/renewals · operationId: contractLifecycle_listRenewals · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ContractLifecycleListRenewals() =>
        _client.Request("GET", "/api/v1/contracts-clm/renewals");

    /// <summary>POST /api/v1/contracts-clm/renewals · operationId: contractLifecycle_scheduleRenewal · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ContractLifecycleScheduleRenewal(object? body) =>
        _client.Request("POST", "/api/v1/contracts-clm/renewals", body: body);

    /// <summary>POST /api/v1/contracts-clm/versions · operationId: contractLifecycle_versionContract · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ContractLifecycleVersionContract(object? body) =>
        _client.Request("POST", "/api/v1/contracts-clm/versions", body: body);

    /// <summary>GET /api/v1/coupons · operationId: coupon_listCoupons · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CouponListCoupons() =>
        _client.Request("GET", "/api/v1/coupons");

    /// <summary>POST /api/v1/coupons · operationId: coupon_createCoupon · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CouponCreateCoupon(object? body) =>
        _client.Request("POST", "/api/v1/coupons", body: body);

    /// <summary>POST /api/v1/coupons/validate · operationId: coupon_validateCoupon · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CouponValidateCoupon(object? body) =>
        _client.Request("POST", "/api/v1/coupons/validate", body: body);

    /// <summary>GET /api/v1/courses/{productId}/chapters · operationId: course_listChapters · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CourseListChapters(string productId) =>
        _client.Request("GET", "/api/v1/courses/{productId}/chapters", new Dictionary<string, object?> { ["productId"] = productId });

    /// <summary>POST /api/v1/courses/{productId}/chapters · operationId: course_createChapter · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CourseCreateChapter(string productId, object? body) =>
        _client.Request("POST", "/api/v1/courses/{productId}/chapters", new Dictionary<string, object?> { ["productId"] = productId }, body: body);

    /// <summary>POST /api/v1/courses/{productId}/enroll · operationId: course_enroll · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CourseEnroll(string productId, object? body) =>
        _client.Request("POST", "/api/v1/courses/{productId}/enroll", new Dictionary<string, object?> { ["productId"] = productId }, body: body);

    /// <summary>GET /api/v1/courses/{productId}/enrollment · operationId: course_getEnrollment · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CourseGetEnrollment(string productId) =>
        _client.Request("GET", "/api/v1/courses/{productId}/enrollment", new Dictionary<string, object?> { ["productId"] = productId });

    /// <summary>POST /api/v1/courses/{productId}/lessons · operationId: course_createLesson · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CourseCreateLesson(string productId, object? body) =>
        _client.Request("POST", "/api/v1/courses/{productId}/lessons", new Dictionary<string, object?> { ["productId"] = productId }, body: body);

    /// <summary>POST /api/v1/courses/{productId}/progress · operationId: course_updateProgress · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CourseUpdateProgress(string productId, object? body) =>
        _client.Request("POST", "/api/v1/courses/{productId}/progress", new Dictionary<string, object?> { ["productId"] = productId }, body: body);

    /// <summary>GET /api/v1/creator/digital · operationId: creator_listMyDigital · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CreatorListMyDigital() =>
        _client.Request("GET", "/api/v1/creator/digital");

    /// <summary>POST /api/v1/creator/digital · operationId: creator_createDigital · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CreatorCreateDigital(object? body) =>
        _client.Request("POST", "/api/v1/creator/digital", body: body);

    /// <summary>POST /api/v1/creator/digital/{productId}/private-artifact · operationId: creator_uploadDigitalArtifact · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CreatorUploadDigitalArtifact(string productId) =>
        _client.Request("POST", "/api/v1/creator/digital/{productId}/private-artifact", new Dictionary<string, object?> { ["productId"] = productId });

    /// <summary>POST /api/v1/creator/digital/mint-licenses · operationId: creator_mintLicenses · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CreatorMintLicenses(object? body) =>
        _client.Request("POST", "/api/v1/creator/digital/mint-licenses", body: body);

    /// <summary>POST /api/v1/creator/digital/private · operationId: creator_createPrivateDigital · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CreatorCreatePrivateDigital() =>
        _client.Request("POST", "/api/v1/creator/digital/private");

    /// <summary>GET /api/v1/creator/leaderboard · operationId: creator_leaderboard · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CreatorLeaderboard() =>
        _client.Request("GET", "/api/v1/creator/leaderboard");

    /// <summary>GET /api/v1/creator/library · operationId: creator_myLibrary · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CreatorMyLibrary() =>
        _client.Request("GET", "/api/v1/creator/library");

    /// <summary>GET /api/v1/creator/library/{digitalProductId}/content · operationId: creator_downloadPrivateContent · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CreatorDownloadPrivateContent(string digitalProductId) =>
        _client.Request("GET", "/api/v1/creator/library/{digitalProductId}/content", new Dictionary<string, object?> { ["digitalProductId"] = digitalProductId });

    /// <summary>POST /api/v1/creator/library/{digitalProductId}/download · operationId: creator_download · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CreatorDownload(string digitalProductId, object? body) =>
        _client.Request("POST", "/api/v1/creator/library/{digitalProductId}/download", new Dictionary<string, object?> { ["digitalProductId"] = digitalProductId }, body: body);

    /// <summary>POST /api/v1/creator/licenses/verify · operationId: creator_verifyLicense · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CreatorVerifyLicense(object? body) =>
        _client.Request("POST", "/api/v1/creator/licenses/verify", body: body);

    /// <summary>GET /api/v1/creator/onboarding · operationId: creator_getOnboarding · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CreatorGetOnboarding() =>
        _client.Request("GET", "/api/v1/creator/onboarding");

    /// <summary>POST /api/v1/creator/onboarding/complete · operationId: creator_completeStep · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CreatorCompleteStep(object? body) =>
        _client.Request("POST", "/api/v1/creator/onboarding/complete", body: body);

    /// <summary>PUT /api/v1/creator/onboarding/payment · operationId: creator_saveOnboardingPayment · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CreatorSaveOnboardingPayment(object? body) =>
        _client.Request("PUT", "/api/v1/creator/onboarding/payment", body: body);

    /// <summary>POST /api/v1/creator/progress · operationId: creator_upsertProgress · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CreatorUpsertProgress(object? body) =>
        _client.Request("POST", "/api/v1/creator/progress", body: body);

    /// <summary>GET /api/v1/creator/progress/{digitalProductId} · operationId: creator_getProgress · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CreatorGetProgress(string digitalProductId) =>
        _client.Request("GET", "/api/v1/creator/progress/{digitalProductId}", new Dictionary<string, object?> { ["digitalProductId"] = digitalProductId });

    /// <summary>GET /api/v1/creator/stats · operationId: creator_myCreatorStats · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CreatorMyCreatorStats() =>
        _client.Request("GET", "/api/v1/creator/stats");

    /// <summary>POST /api/v1/crm/churn/{userId} · operationId: customer360_churn · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> Customer360Churn(string userId, object? body) =>
        _client.Request("POST", "/api/v1/crm/churn/{userId}", new Dictionary<string, object?> { ["userId"] = userId }, body: body);

    /// <summary>GET /api/v1/crm/profiles/{userId} · operationId: customer360_getProfile · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> Customer360GetProfile(string userId) =>
        _client.Request("GET", "/api/v1/crm/profiles/{userId}", new Dictionary<string, object?> { ["userId"] = userId });

    /// <summary>GET /api/v1/crm/profiles/{userId}/timeline · operationId: customer360_timeline · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> Customer360Timeline(string userId) =>
        _client.Request("GET", "/api/v1/crm/profiles/{userId}/timeline", new Dictionary<string, object?> { ["userId"] = userId });

    /// <summary>POST /api/v1/crm/support-tickets · operationId: customer360_createTicket · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> Customer360CreateTicket(object? body) =>
        _client.Request("POST", "/api/v1/crm/support-tickets", body: body);

    /// <summary>PATCH /api/v1/crm/support-tickets/{id} · operationId: customer360_updateTicket · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> Customer360UpdateTicket(string id, object? body) =>
        _client.Request("PATCH", "/api/v1/crm/support-tickets/{id}", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/crm/support-tickets/{id}/escalate · operationId: customer360_escalateTicket · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> Customer360EscalateTicket(string id, object? body) =>
        _client.Request("POST", "/api/v1/crm/support-tickets/{id}/escalate", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/crm/support-tickets/mine · operationId: customer360_myTickets · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> Customer360MyTickets() =>
        _client.Request("GET", "/api/v1/crm/support-tickets/mine");

    /// <summary>GET /api/v1/crm/support-tickets/queue · operationId: customer360_supportQueue · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> Customer360SupportQueue() =>
        _client.Request("GET", "/api/v1/crm/support-tickets/queue");

    /// <summary>GET /api/v1/currency/audit · operationId: currency_auditLog · public endpoint (no bearer token required)</summary>
    public Task<object?> CurrencyAuditLog() =>
        _client.Request("GET", "/api/v1/currency/audit");

    /// <summary>GET /api/v1/currency/config · operationId: currency_getConfig · public endpoint (no bearer token required)</summary>
    public Task<object?> CurrencyGetConfig() =>
        _client.Request("GET", "/api/v1/currency/config");

    /// <summary>PUT /api/v1/currency/config · operationId: currency_putConfig · public endpoint (no bearer token required)</summary>
    public Task<object?> CurrencyPutConfig(object? body) =>
        _client.Request("PUT", "/api/v1/currency/config", body: body);

    /// <summary>POST /api/v1/currency/config/default-currency/confirm · operationId: currency_defaultCurrencyConfirm · public endpoint (no bearer token required)</summary>
    public Task<object?> CurrencyDefaultCurrencyConfirm(object? body) =>
        _client.Request("POST", "/api/v1/currency/config/default-currency/confirm", body: body);

    /// <summary>POST /api/v1/currency/config/default-currency/preview · operationId: currency_defaultCurrencyPreview · public endpoint (no bearer token required)</summary>
    public Task<object?> CurrencyDefaultCurrencyPreview(object? body) =>
        _client.Request("POST", "/api/v1/currency/config/default-currency/preview", body: body);

    /// <summary>GET /api/v1/currency/convert · operationId: currency_convert · public endpoint (no bearer token required)</summary>
    public Task<object?> CurrencyConvert() =>
        _client.Request("GET", "/api/v1/currency/convert");

    /// <summary>GET /api/v1/currency/listing-currencies · operationId: currency_listingCurrencies · public endpoint (no bearer token required)</summary>
    public Task<object?> CurrencyListingCurrencies() =>
        _client.Request("GET", "/api/v1/currency/listing-currencies");

    /// <summary>GET /api/v1/currency/listing-price/{entityType}/{entityId} · operationId: currency_listingPrice · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CurrencyListingPrice(string entityType, string entityId) =>
        _client.Request("GET", "/api/v1/currency/listing-price/{entityType}/{entityId}", new Dictionary<string, object?> { ["entityType"] = entityType, ["entityId"] = entityId });

    /// <summary>POST /api/v1/currency/listing-prices · operationId: currency_listingPricesBatch · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CurrencyListingPricesBatch(object? body) =>
        _client.Request("POST", "/api/v1/currency/listing-prices", body: body);

    /// <summary>GET /api/v1/currency/provider-credential · operationId: currency_getProviderCredential · public endpoint (no bearer token required)</summary>
    public Task<object?> CurrencyGetProviderCredential() =>
        _client.Request("GET", "/api/v1/currency/provider-credential");

    /// <summary>PUT /api/v1/currency/provider-credential · operationId: currency_putProviderCredential · public endpoint (no bearer token required)</summary>
    public Task<object?> CurrencyPutProviderCredential(object? body) =>
        _client.Request("PUT", "/api/v1/currency/provider-credential", body: body);

    /// <summary>POST /api/v1/currency/quote · operationId: currency_quote · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CurrencyQuote(object? body) =>
        _client.Request("POST", "/api/v1/currency/quote", body: body);

    /// <summary>GET /api/v1/currency/rates · operationId: currency_rates · public endpoint (no bearer token required)</summary>
    public Task<object?> CurrencyRates() =>
        _client.Request("GET", "/api/v1/currency/rates");

    /// <summary>PUT /api/v1/currency/rates/manual · operationId: currency_putManualRate · public endpoint (no bearer token required)</summary>
    public Task<object?> CurrencyPutManualRate(object? body) =>
        _client.Request("PUT", "/api/v1/currency/rates/manual", body: body);

    /// <summary>GET /api/v1/currency/sync · operationId: currency_getSyncStatus · public endpoint (no bearer token required)</summary>
    public Task<object?> CurrencyGetSyncStatus() =>
        _client.Request("GET", "/api/v1/currency/sync");

    /// <summary>POST /api/v1/currency/sync · operationId: currency_triggerSync · public endpoint (no bearer token required)</summary>
    public Task<object?> CurrencyTriggerSync(object? body) =>
        _client.Request("POST", "/api/v1/currency/sync", body: body);

    /// <summary>POST /api/v1/currency/test-conversion · operationId: currency_adminTestConversion · public endpoint (no bearer token required)</summary>
    public Task<object?> CurrencyAdminTestConversion(object? body) =>
        _client.Request("POST", "/api/v1/currency/test-conversion", body: body);

    /// <summary>GET /api/v1/customer-care/agents · operationId: customerCareWorkforce_listProfiles · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CustomerCareWorkforceListProfiles() =>
        _client.Request("GET", "/api/v1/customer-care/agents");

    /// <summary>GET /api/v1/customer-care/analytics · operationId: customerCareWorkforce_listAnalytics · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CustomerCareWorkforceListAnalytics() =>
        _client.Request("GET", "/api/v1/customer-care/analytics");

    /// <summary>POST /api/v1/customer-care/analytics · operationId: customerCareWorkforce_upsertAnalytics · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CustomerCareWorkforceUpsertAnalytics(object? body) =>
        _client.Request("POST", "/api/v1/customer-care/analytics", body: body);

    /// <summary>GET /api/v1/customer-care/conversations · operationId: customerCareWorkforce_listConversations · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CustomerCareWorkforceListConversations() =>
        _client.Request("GET", "/api/v1/customer-care/conversations");

    /// <summary>POST /api/v1/customer-care/conversations · operationId: customerCareWorkforce_createConversation · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CustomerCareWorkforceCreateConversation(object? body) =>
        _client.Request("POST", "/api/v1/customer-care/conversations", body: body);

    /// <summary>PATCH /api/v1/customer-care/conversations/{id} · operationId: customerCareWorkforce_updateConversation · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CustomerCareWorkforceUpdateConversation(string id, object? body) =>
        _client.Request("PATCH", "/api/v1/customer-care/conversations/{id}", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/customer-care/conversations/{id}/messages · operationId: customerCareWorkforce_appendMessage · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CustomerCareWorkforceAppendMessage(string id, object? body) =>
        _client.Request("POST", "/api/v1/customer-care/conversations/{id}/messages", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/customer-care/escalations · operationId: customerCareWorkforce_listEscalations · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CustomerCareWorkforceListEscalations() =>
        _client.Request("GET", "/api/v1/customer-care/escalations");

    /// <summary>POST /api/v1/customer-care/escalations · operationId: customerCareWorkforce_createEscalation · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CustomerCareWorkforceCreateEscalation(object? body) =>
        _client.Request("POST", "/api/v1/customer-care/escalations", body: body);

    /// <summary>POST /api/v1/customer-care/escalations/{id}/resolve · operationId: customerCareWorkforce_resolveEscalation · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CustomerCareWorkforceResolveEscalation(string id, object? body) =>
        _client.Request("POST", "/api/v1/customer-care/escalations/{id}/resolve", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/customer-care/identities · operationId: customerCareWorkforce_assignIdentities · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CustomerCareWorkforceAssignIdentities(object? body) =>
        _client.Request("POST", "/api/v1/customer-care/identities", body: body);

    /// <summary>GET /api/v1/customer-care/supervision · operationId: customerCareWorkforce_listSupervisionEvents · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CustomerCareWorkforceListSupervisionEvents() =>
        _client.Request("GET", "/api/v1/customer-care/supervision");

    /// <summary>POST /api/v1/customer-care/supervision · operationId: customerCareWorkforce_createSupervisionEvent · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CustomerCareWorkforceCreateSupervisionEvent(object? body) =>
        _client.Request("POST", "/api/v1/customer-care/supervision", body: body);

    /// <summary>POST /api/v1/customer-care/visual-discovery · operationId: customerCareWorkforce_visualDiscoveryConversational · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> CustomerCareWorkforceVisualDiscoveryConversational(object? body) =>
        _client.Request("POST", "/api/v1/customer-care/visual-discovery", body: body);

    /// <summary>GET /api/v1/customer/invoices · operationId: invoice_listCustomerInvoices · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> InvoiceListCustomerInvoices() =>
        _client.Request("GET", "/api/v1/customer/invoices");

    /// <summary>GET /api/v1/customer/invoices/{id} · operationId: invoice_getCustomerInvoice · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> InvoiceGetCustomerInvoice(string id) =>
        _client.Request("GET", "/api/v1/customer/invoices/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>POST /api/v1/customer/invoices/{id}/pay · operationId: invoice_initiatePayment · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> InvoiceInitiatePayment(string id, object? body) =>
        _client.Request("POST", "/api/v1/customer/invoices/{id}/pay", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/customer/invoices/{id}/pdf · operationId: invoice_downloadCustomerInvoicePdf · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> InvoiceDownloadCustomerInvoicePdf(string id) =>
        _client.Request("GET", "/api/v1/customer/invoices/{id}/pdf", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>GET /api/v1/data-governance/catalog · operationId: dataGovernance_listCatalog · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> DataGovernanceListCatalog() =>
        _client.Request("GET", "/api/v1/data-governance/catalog");

    /// <summary>POST /api/v1/data-governance/catalog · operationId: dataGovernance_createCatalog · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> DataGovernanceCreateCatalog(object? body) =>
        _client.Request("POST", "/api/v1/data-governance/catalog", body: body);

    /// <summary>GET /api/v1/data-governance/compliance-reports · operationId: dataGovernance_complianceReports · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> DataGovernanceComplianceReports() =>
        _client.Request("GET", "/api/v1/data-governance/compliance-reports");

    /// <summary>GET /api/v1/data-governance/quality-reports · operationId: dataGovernance_qualityReports · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> DataGovernanceQualityReports() =>
        _client.Request("GET", "/api/v1/data-governance/quality-reports");

    /// <summary>GET /api/v1/data-mesh/contracts · operationId: dataMesh_listContracts · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> DataMeshListContracts() =>
        _client.Request("GET", "/api/v1/data-mesh/contracts");

    /// <summary>POST /api/v1/data-mesh/contracts · operationId: dataMesh_createContract · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> DataMeshCreateContract(object? body) =>
        _client.Request("POST", "/api/v1/data-mesh/contracts", body: body);

    /// <summary>GET /api/v1/data-mesh/products · operationId: dataMesh_listProducts · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> DataMeshListProducts() =>
        _client.Request("GET", "/api/v1/data-mesh/products");

    /// <summary>POST /api/v1/data-mesh/products · operationId: dataMesh_createProduct · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> DataMeshCreateProduct(object? body) =>
        _client.Request("POST", "/api/v1/data-mesh/products", body: body);

    /// <summary>POST /api/v1/data-platform/etl-jobs · operationId: dataPlatform_createEtl · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> DataPlatformCreateEtl(object? body) =>
        _client.Request("POST", "/api/v1/data-platform/etl-jobs", body: body);

    /// <summary>POST /api/v1/data-platform/lakes · operationId: dataPlatform_createLake · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> DataPlatformCreateLake(object? body) =>
        _client.Request("POST", "/api/v1/data-platform/lakes", body: body);

    /// <summary>GET /api/v1/decision-management/tables · operationId: decisionManagement_listTables · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> DecisionManagementListTables() =>
        _client.Request("GET", "/api/v1/decision-management/tables");

    /// <summary>POST /api/v1/decision-management/tables · operationId: decisionManagement_createTable · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> DecisionManagementCreateTable(object? body) =>
        _client.Request("POST", "/api/v1/decision-management/tables", body: body);

    /// <summary>GET /api/v1/decision-management/trees · operationId: decisionManagement_listTrees · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> DecisionManagementListTrees() =>
        _client.Request("GET", "/api/v1/decision-management/trees");

    /// <summary>POST /api/v1/decision-management/trees · operationId: decisionManagement_createTree · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> DecisionManagementCreateTree(object? body) =>
        _client.Request("POST", "/api/v1/decision-management/trees", body: body);

    /// <summary>GET /api/v1/delivery-framework/evolution-reviews · operationId: deliveryFramework_listEvolutionReviews · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> DeliveryFrameworkListEvolutionReviews() =>
        _client.Request("GET", "/api/v1/delivery-framework/evolution-reviews");

    /// <summary>POST /api/v1/delivery-framework/evolution-reviews · operationId: deliveryFramework_createEvolutionReview · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> DeliveryFrameworkCreateEvolutionReview(object? body) =>
        _client.Request("POST", "/api/v1/delivery-framework/evolution-reviews", body: body);

    /// <summary>POST /api/v1/delivery-framework/evolution-reviews/{id}/complete · operationId: deliveryFramework_completeEvolutionReview · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> DeliveryFrameworkCompleteEvolutionReview(string id, object? body) =>
        _client.Request("POST", "/api/v1/delivery-framework/evolution-reviews/{id}/complete", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/delivery-framework/pipelines · operationId: deliveryFramework_listPipelines · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> DeliveryFrameworkListPipelines() =>
        _client.Request("GET", "/api/v1/delivery-framework/pipelines");

    /// <summary>POST /api/v1/delivery-framework/pipelines · operationId: deliveryFramework_createPipelineStage · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> DeliveryFrameworkCreatePipelineStage(object? body) =>
        _client.Request("POST", "/api/v1/delivery-framework/pipelines", body: body);

    /// <summary>POST /api/v1/delivery-framework/pipelines/{id}/gate · operationId: deliveryFramework_setGatePassed · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> DeliveryFrameworkSetGatePassed(string id, object? body) =>
        _client.Request("POST", "/api/v1/delivery-framework/pipelines/{id}/gate", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/delivery-framework/reference-implementations · operationId: deliveryFramework_listRefImpls · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> DeliveryFrameworkListRefImpls() =>
        _client.Request("GET", "/api/v1/delivery-framework/reference-implementations");

    /// <summary>POST /api/v1/delivery-framework/reference-implementations · operationId: deliveryFramework_addRefImpl · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> DeliveryFrameworkAddRefImpl(object? body) =>
        _client.Request("POST", "/api/v1/delivery-framework/reference-implementations", body: body);

    /// <summary>GET /api/v1/delivery-framework/repositories · operationId: deliveryFramework_listRepositories · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> DeliveryFrameworkListRepositories() =>
        _client.Request("GET", "/api/v1/delivery-framework/repositories");

    /// <summary>POST /api/v1/delivery-framework/repositories · operationId: deliveryFramework_createRepository · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> DeliveryFrameworkCreateRepository(object? body) =>
        _client.Request("POST", "/api/v1/delivery-framework/repositories", body: body);

    /// <summary>POST /api/v1/delivery-framework/repositories/{id}/populate · operationId: deliveryFramework_markPopulated · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> DeliveryFrameworkMarkPopulated(string id, object? body) =>
        _client.Request("POST", "/api/v1/delivery-framework/repositories/{id}/populate", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/delivery/addresses · operationId: delivery_listAddresses · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> DeliveryListAddresses() =>
        _client.Request("GET", "/api/v1/delivery/addresses");

    /// <summary>POST /api/v1/delivery/addresses · operationId: delivery_createAddress · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> DeliveryCreateAddress(object? body) =>
        _client.Request("POST", "/api/v1/delivery/addresses", body: body);

    /// <summary>PATCH /api/v1/delivery/addresses/{id} · operationId: delivery_updateAddress · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> DeliveryUpdateAddress(string id, object? body) =>
        _client.Request("PATCH", "/api/v1/delivery/addresses/{id}", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>DELETE /api/v1/delivery/addresses/{id} · operationId: delivery_deleteAddress · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> DeliveryDeleteAddress(string id) =>
        _client.Request("DELETE", "/api/v1/delivery/addresses/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>POST /api/v1/delivery/options · operationId: delivery_listOptions · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> DeliveryListOptions(object? body) =>
        _client.Request("POST", "/api/v1/delivery/options", body: body);

    /// <summary>GET /api/v1/delivery/orders/{orderId}/shipments · operationId: delivery_orderShipments · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> DeliveryOrderShipments(string orderId) =>
        _client.Request("GET", "/api/v1/delivery/orders/{orderId}/shipments", new Dictionary<string, object?> { ["orderId"] = orderId });

    /// <summary>GET /api/v1/delivery/orders/{orderId}/tracking · operationId: delivery_trackOrder · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> DeliveryTrackOrder(string orderId) =>
        _client.Request("GET", "/api/v1/delivery/orders/{orderId}/tracking", new Dictionary<string, object?> { ["orderId"] = orderId });

    /// <summary>GET /api/v1/delivery/pickup-parcels · operationId: delivery_myPickupParcels · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> DeliveryMyPickupParcels() =>
        _client.Request("GET", "/api/v1/delivery/pickup-parcels");

    /// <summary>GET /api/v1/delivery/pickup-points · operationId: delivery_pickupPoints · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> DeliveryPickupPoints() =>
        _client.Request("GET", "/api/v1/delivery/pickup-points");

    /// <summary>POST /api/v1/delivery/quotes · operationId: delivery_createQuote · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> DeliveryCreateQuote(object? body) =>
        _client.Request("POST", "/api/v1/delivery/quotes", body: body);

    /// <summary>GET /api/v1/delivery/quotes/{quoteRef} · operationId: delivery_getQuote · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> DeliveryGetQuote(string quoteRef) =>
        _client.Request("GET", "/api/v1/delivery/quotes/{quoteRef}", new Dictionary<string, object?> { ["quoteRef"] = quoteRef });

    /// <summary>GET /api/v1/delivery/returns · operationId: delivery_listReturns · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> DeliveryListReturns() =>
        _client.Request("GET", "/api/v1/delivery/returns");

    /// <summary>POST /api/v1/delivery/returns · operationId: delivery_requestReturn · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> DeliveryRequestReturn(object? body) =>
        _client.Request("POST", "/api/v1/delivery/returns", body: body);

    /// <summary>GET /api/v1/delivery/returns/{id} · operationId: delivery_getReturn · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> DeliveryGetReturn(string id) =>
        _client.Request("GET", "/api/v1/delivery/returns/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>GET /api/v1/delivery/returns/eligibility/{orderId} · operationId: delivery_returnEligibility · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> DeliveryReturnEligibility(string orderId) =>
        _client.Request("GET", "/api/v1/delivery/returns/eligibility/{orderId}", new Dictionary<string, object?> { ["orderId"] = orderId });

    /// <summary>POST /api/v1/delivery/shipments/{shipmentId}/confirm-delivery · operationId: delivery_confirmDelivery · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> DeliveryConfirmDelivery(string shipmentId, object? body) =>
        _client.Request("POST", "/api/v1/delivery/shipments/{shipmentId}/confirm-delivery", new Dictionary<string, object?> { ["shipmentId"] = shipmentId }, body: body);

    /// <summary>POST /api/v1/delivery/shipments/{shipmentId}/confirm-evidence · operationId: delivery_confirmDeliveryWithEvidence · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> DeliveryConfirmDeliveryWithEvidence(string shipmentId, object? body) =>
        _client.Request("POST", "/api/v1/delivery/shipments/{shipmentId}/confirm-evidence", new Dictionary<string, object?> { ["shipmentId"] = shipmentId }, body: body);

    /// <summary>POST /api/v1/delivery/shipments/{shipmentId}/delivery-code · operationId: delivery_requestDeliveryCode · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> DeliveryRequestDeliveryCode(string shipmentId, object? body) =>
        _client.Request("POST", "/api/v1/delivery/shipments/{shipmentId}/delivery-code", new Dictionary<string, object?> { ["shipmentId"] = shipmentId }, body: body);

    /// <summary>GET /api/v1/delivery/track/{trackingNumber} · operationId: delivery_trackShipment · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> DeliveryTrackShipment(string trackingNumber) =>
        _client.Request("GET", "/api/v1/delivery/track/{trackingNumber}", new Dictionary<string, object?> { ["trackingNumber"] = trackingNumber });

    /// <summary>GET /api/v1/developer/admin/apps · operationId: giftCardApiAdmin_listApps · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardApiAdminListApps() =>
        _client.Request("GET", "/api/v1/developer/admin/apps");

    /// <summary>PATCH /api/v1/developer/admin/apps/{userId} · operationId: giftCardApiAdmin_configureApp · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardApiAdminConfigureApp(string userId, object? body) =>
        _client.Request("PATCH", "/api/v1/developer/admin/apps/{userId}", new Dictionary<string, object?> { ["userId"] = userId }, body: body);

    /// <summary>POST /api/v1/developer/admin/apps/{userId}/approval · operationId: giftCardApiAdmin_approveApp · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardApiAdminApproveApp(string userId, object? body) =>
        _client.Request("POST", "/api/v1/developer/admin/apps/{userId}/approval", new Dictionary<string, object?> { ["userId"] = userId }, body: body);

    /// <summary>GET /api/v1/developer/admin/audit · operationId: giftCardApiAdmin_auditLog · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardApiAdminAuditLog() =>
        _client.Request("GET", "/api/v1/developer/admin/audit");

    /// <summary>PATCH /api/v1/developer/admin/keys/{keyId} · operationId: giftCardApiAdmin_configureKey · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardApiAdminConfigureKey(string keyId, object? body) =>
        _client.Request("PATCH", "/api/v1/developer/admin/keys/{keyId}", new Dictionary<string, object?> { ["keyId"] = keyId }, body: body);

    /// <summary>POST /api/v1/developer/admin/keys/{keyId}/revoke · operationId: giftCardApiAdmin_revokeKey · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardApiAdminRevokeKey(string keyId, object? body) =>
        _client.Request("POST", "/api/v1/developer/admin/keys/{keyId}/revoke", new Dictionary<string, object?> { ["keyId"] = keyId }, body: body);

    /// <summary>GET /api/v1/developer/admin/usage · operationId: giftCardApiAdmin_usageStats · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardApiAdminUsageStats() =>
        _client.Request("GET", "/api/v1/developer/admin/usage");

    /// <summary>GET /api/v1/developer/api-keys · operationId: developerPlatform_listKeys · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> DeveloperPlatformListKeys() =>
        _client.Request("GET", "/api/v1/developer/api-keys");

    /// <summary>POST /api/v1/developer/api-keys · operationId: developerPlatform_createKey · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> DeveloperPlatformCreateKey(object? body) =>
        _client.Request("POST", "/api/v1/developer/api-keys", body: body);

    /// <summary>DELETE /api/v1/developer/api-keys/{id} · operationId: developerPlatform_revokeKey · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> DeveloperPlatformRevokeKey(string id) =>
        _client.Request("DELETE", "/api/v1/developer/api-keys/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>POST /api/v1/developer/api-keys/{id}/rotate · operationId: developerPlatform_rotateKey · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> DeveloperPlatformRotateKey(string id, object? body) =>
        _client.Request("POST", "/api/v1/developer/api-keys/{id}/rotate", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/developer/production-access · operationId: developerPlatform_productionAccessRequest · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> DeveloperPlatformProductionAccessRequest(object? body) =>
        _client.Request("POST", "/api/v1/developer/production-access", body: body);

    /// <summary>GET /api/v1/developer/usage · operationId: developerPlatform_usage · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> DeveloperPlatformUsage() =>
        _client.Request("GET", "/api/v1/developer/usage");

    /// <summary>GET /api/v1/developer/webhooks · operationId: developerPlatform_listHooks · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> DeveloperPlatformListHooks() =>
        _client.Request("GET", "/api/v1/developer/webhooks");

    /// <summary>POST /api/v1/developer/webhooks · operationId: developerPlatform_createHook · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> DeveloperPlatformCreateHook(object? body) =>
        _client.Request("POST", "/api/v1/developer/webhooks", body: body);

    /// <summary>DELETE /api/v1/developer/webhooks/{id} · operationId: developerPlatform_deleteHook · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> DeveloperPlatformDeleteHook(string id) =>
        _client.Request("DELETE", "/api/v1/developer/webhooks/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>POST /api/v1/developer/webhooks/{id}/rotate-secret · operationId: developerPlatform_rotateHookSecret · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> DeveloperPlatformRotateHookSecret(string id, object? body) =>
        _client.Request("POST", "/api/v1/developer/webhooks/{id}/rotate-secret", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/developers/api-keys · operationId: developers_createKey · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> DevelopersCreateKey(object? body) =>
        _client.Request("POST", "/api/v1/developers/api-keys", body: body);

    /// <summary>POST /api/v1/developers/api-keys/{id}/rotate · operationId: developers_rotateKey · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> DevelopersRotateKey(string id, object? body) =>
        _client.Request("POST", "/api/v1/developers/api-keys/{id}/rotate", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/developers/me · operationId: developers_me · public endpoint (no bearer token required)</summary>
    public Task<object?> DevelopersMe() =>
        _client.Request("GET", "/api/v1/developers/me");

    /// <summary>GET /api/v1/developers/me/session · operationId: developers_meSession · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> DevelopersMeSession() =>
        _client.Request("GET", "/api/v1/developers/me/session");

    /// <summary>POST /api/v1/digital-identity/credentials · operationId: digitalIdentity_createCredential · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> DigitalIdentityCreateCredential(object? body) =>
        _client.Request("POST", "/api/v1/digital-identity/credentials", body: body);

    /// <summary>GET /api/v1/digital-identity/identities/{identityId}/credentials · operationId: digitalIdentity_listCredentials · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> DigitalIdentityListCredentials(string identityId) =>
        _client.Request("GET", "/api/v1/digital-identity/identities/{identityId}/credentials", new Dictionary<string, object?> { ["identityId"] = identityId });

    /// <summary>POST /api/v1/digital-identity/trust-chains · operationId: digitalIdentity_addTrustChain · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> DigitalIdentityAddTrustChain(object? body) =>
        _client.Request("POST", "/api/v1/digital-identity/trust-chains", body: body);

    /// <summary>GET /api/v1/digital-identity/users/{userId}/verifiable-credentials · operationId: digitalIdentity_listVcs · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> DigitalIdentityListVcs(string userId) =>
        _client.Request("GET", "/api/v1/digital-identity/users/{userId}/verifiable-credentials", new Dictionary<string, object?> { ["userId"] = userId });

    /// <summary>POST /api/v1/digital-identity/verifiable-credentials · operationId: digitalIdentity_issueVc · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> DigitalIdentityIssueVc(object? body) =>
        _client.Request("POST", "/api/v1/digital-identity/verifiable-credentials", body: body);

    /// <summary>POST /api/v1/digital-identity/verifiable-credentials/{id}/revoke · operationId: digitalIdentity_revokeVc · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> DigitalIdentityRevokeVc(string id, object? body) =>
        _client.Request("POST", "/api/v1/digital-identity/verifiable-credentials/{id}/revoke", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/digital-identity/wallets · operationId: digitalIdentity_upsertWallet · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> DigitalIdentityUpsertWallet(object? body) =>
        _client.Request("POST", "/api/v1/digital-identity/wallets", body: body);

    /// <summary>GET /api/v1/digital-twin-platform/networks · operationId: digitalTwinPlatform_listNetworks · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> DigitalTwinPlatformListNetworks() =>
        _client.Request("GET", "/api/v1/digital-twin-platform/networks");

    /// <summary>POST /api/v1/digital-twin-platform/networks · operationId: digitalTwinPlatform_createNetwork · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> DigitalTwinPlatformCreateNetwork(object? body) =>
        _client.Request("POST", "/api/v1/digital-twin-platform/networks", body: body);

    /// <summary>POST /api/v1/digital-twin-platform/networks/{id}/health · operationId: digitalTwinPlatform_updateHealth · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> DigitalTwinPlatformUpdateHealth(string id, object? body) =>
        _client.Request("POST", "/api/v1/digital-twin-platform/networks/{id}/health", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/digital-twin-platform/replays · operationId: digitalTwinPlatform_listReplays · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> DigitalTwinPlatformListReplays() =>
        _client.Request("GET", "/api/v1/digital-twin-platform/replays");

    /// <summary>POST /api/v1/digital-twin-platform/replays · operationId: digitalTwinPlatform_createReplay · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> DigitalTwinPlatformCreateReplay(object? body) =>
        _client.Request("POST", "/api/v1/digital-twin-platform/replays", body: body);

    /// <summary>GET /api/v1/digital-twin/assets · operationId: digitalTwin_listAssets · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> DigitalTwinListAssets() =>
        _client.Request("GET", "/api/v1/digital-twin/assets");

    /// <summary>POST /api/v1/digital-twin/assets · operationId: digitalTwin_createAsset · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> DigitalTwinCreateAsset(object? body) =>
        _client.Request("POST", "/api/v1/digital-twin/assets", body: body);

    /// <summary>POST /api/v1/digital-twin/assets/{id}/events · operationId: digitalTwin_recordEvent · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> DigitalTwinRecordEvent(string id, object? body) =>
        _client.Request("POST", "/api/v1/digital-twin/assets/{id}/events", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/digital-twin/assets/{id}/metrics · operationId: digitalTwin_recordMetric · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> DigitalTwinRecordMetric(string id, object? body) =>
        _client.Request("POST", "/api/v1/digital-twin/assets/{id}/metrics", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/digital-twin/assets/{id}/simulate · operationId: digitalTwin_simulate · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> DigitalTwinSimulate(string id, object? body) =>
        _client.Request("POST", "/api/v1/digital-twin/assets/{id}/simulate", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/discovery/recompute · operationId: discoveryAdmin_recomputeHandler · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> DiscoveryAdminRecomputeHandler(object? body) =>
        _client.Request("POST", "/api/v1/discovery/recompute", body: body);

    /// <summary>GET /api/v1/disputes · operationId: dispute_listDisputes · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> DisputeListDisputes() =>
        _client.Request("GET", "/api/v1/disputes");

    /// <summary>POST /api/v1/disputes · operationId: dispute_openDispute · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> DisputeOpenDispute(object? body) =>
        _client.Request("POST", "/api/v1/disputes", body: body);

    /// <summary>PUT /api/v1/disputes/{id}/resolve · operationId: dispute_resolveDispute · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> DisputeResolveDispute(string id, object? body) =>
        _client.Request("PUT", "/api/v1/disputes/{id}/resolve", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/documentation/pages · operationId: documentationArchitecture_addPage · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> DocumentationArchitectureAddPage(object? body) =>
        _client.Request("POST", "/api/v1/documentation/pages", body: body);

    /// <summary>GET /api/v1/documentation/volumes · operationId: documentationArchitecture_listVolumes · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> DocumentationArchitectureListVolumes() =>
        _client.Request("GET", "/api/v1/documentation/volumes");

    /// <summary>POST /api/v1/documentation/volumes · operationId: documentationArchitecture_createVolume · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> DocumentationArchitectureCreateVolume(object? body) =>
        _client.Request("POST", "/api/v1/documentation/volumes", body: body);

    /// <summary>GET /api/v1/documentation/volumes/{volumeId}/pages · operationId: documentationArchitecture_listPages · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> DocumentationArchitectureListPages(string volumeId) =>
        _client.Request("GET", "/api/v1/documentation/volumes/{volumeId}/pages", new Dictionary<string, object?> { ["volumeId"] = volumeId });

    /// <summary>GET /api/v1/ecosystem/apps · operationId: ecosystem_listApps · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> EcosystemListApps() =>
        _client.Request("GET", "/api/v1/ecosystem/apps");

    /// <summary>POST /api/v1/ecosystem/apps · operationId: ecosystem_createApp · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> EcosystemCreateApp(object? body) =>
        _client.Request("POST", "/api/v1/ecosystem/apps", body: body);

    /// <summary>POST /api/v1/ecosystem/apps/{id}/install · operationId: ecosystem_installApp · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> EcosystemInstallApp(string id, object? body) =>
        _client.Request("POST", "/api/v1/ecosystem/apps/{id}/install", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/ecosystem/rules · operationId: ecosystem_listRules · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> EcosystemListRules() =>
        _client.Request("GET", "/api/v1/ecosystem/rules");

    /// <summary>POST /api/v1/ecosystem/rules · operationId: ecosystem_createRule · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> EcosystemCreateRule(object? body) =>
        _client.Request("POST", "/api/v1/ecosystem/rules", body: body);

    /// <summary>GET /api/v1/ecosystem/tenants · operationId: ecosystem_listTenants · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> EcosystemListTenants() =>
        _client.Request("GET", "/api/v1/ecosystem/tenants");

    /// <summary>POST /api/v1/ecosystem/tenants · operationId: ecosystem_createTenant · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> EcosystemCreateTenant(object? body) =>
        _client.Request("POST", "/api/v1/ecosystem/tenants", body: body);

    /// <summary>PUT /api/v1/ecosystem/tenants/{id}/plan · operationId: ecosystem_updateTenantPlan · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> EcosystemUpdateTenantPlan(string id, object? body) =>
        _client.Request("PUT", "/api/v1/ecosystem/tenants/{id}/plan", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/ecosystem/themes · operationId: ecosystem_listThemes · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> EcosystemListThemes() =>
        _client.Request("GET", "/api/v1/ecosystem/themes");

    /// <summary>POST /api/v1/ecosystem/themes · operationId: ecosystem_createTheme · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> EcosystemCreateTheme(object? body) =>
        _client.Request("POST", "/api/v1/ecosystem/themes", body: body);

    /// <summary>PUT /api/v1/ecosystem/themes/{id}/activate · operationId: ecosystem_activateTheme · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> EcosystemActivateTheme(string id, object? body) =>
        _client.Request("PUT", "/api/v1/ecosystem/themes/{id}/activate", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/edge/cache · operationId: edgeOffline_upsertCache · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> EdgeOfflineUpsertCache(object? body) =>
        _client.Request("POST", "/api/v1/edge/cache", body: body);

    /// <summary>POST /api/v1/edge/conflicts · operationId: edgeOffline_openConflict · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> EdgeOfflineOpenConflict(object? body) =>
        _client.Request("POST", "/api/v1/edge/conflicts", body: body);

    /// <summary>POST /api/v1/edge/conflicts/{id}/resolve · operationId: edgeOffline_resolveConflict · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> EdgeOfflineResolveConflict(string id, object? body) =>
        _client.Request("POST", "/api/v1/edge/conflicts/{id}/resolve", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/edge/devices · operationId: edgeOffline_listDevices · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> EdgeOfflineListDevices() =>
        _client.Request("GET", "/api/v1/edge/devices");

    /// <summary>POST /api/v1/edge/devices · operationId: edgeOffline_registerDevice · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> EdgeOfflineRegisterDevice(object? body) =>
        _client.Request("POST", "/api/v1/edge/devices", body: body);

    /// <summary>GET /api/v1/edge/queue · operationId: edgeOffline_listQueue · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> EdgeOfflineListQueue() =>
        _client.Request("GET", "/api/v1/edge/queue");

    /// <summary>POST /api/v1/edge/queue · operationId: edgeOffline_enqueue · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> EdgeOfflineEnqueue(object? body) =>
        _client.Request("POST", "/api/v1/edge/queue", body: body);

    /// <summary>POST /api/v1/edge/queue/{id}/synced · operationId: edgeOffline_markSynced · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> EdgeOfflineMarkSynced(string id, object? body) =>
        _client.Request("POST", "/api/v1/edge/queue/{id}/synced", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/engineering-blueprint/standards · operationId: engineeringBlueprint_listStandards · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> EngineeringBlueprintListStandards() =>
        _client.Request("GET", "/api/v1/engineering-blueprint/standards");

    /// <summary>POST /api/v1/engineering-blueprint/standards · operationId: engineeringBlueprint_createStandard · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> EngineeringBlueprintCreateStandard(object? body) =>
        _client.Request("POST", "/api/v1/engineering-blueprint/standards", body: body);

    /// <summary>GET /api/v1/enterprise-assets/assets · operationId: enterpriseAsset_listAssets · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> EnterpriseAssetListAssets() =>
        _client.Request("GET", "/api/v1/enterprise-assets/assets");

    /// <summary>POST /api/v1/enterprise-assets/assets · operationId: enterpriseAsset_createAsset · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> EnterpriseAssetCreateAsset(object? body) =>
        _client.Request("POST", "/api/v1/enterprise-assets/assets", body: body);

    /// <summary>POST /api/v1/enterprise-assets/assets/{id}/assign · operationId: enterpriseAsset_assignAsset · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> EnterpriseAssetAssignAsset(string id, object? body) =>
        _client.Request("POST", "/api/v1/enterprise-assets/assets/{id}/assign", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/enterprise-assets/audits · operationId: enterpriseAsset_conductAudit · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> EnterpriseAssetConductAudit(object? body) =>
        _client.Request("POST", "/api/v1/enterprise-assets/audits", body: body);

    /// <summary>POST /api/v1/enterprise-assets/depreciation · operationId: enterpriseAsset_recordDepreciation · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> EnterpriseAssetRecordDepreciation(object? body) =>
        _client.Request("POST", "/api/v1/enterprise-assets/depreciation", body: body);

    /// <summary>GET /api/v1/enterprise-assets/maintenance · operationId: enterpriseAsset_listMaintenance · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> EnterpriseAssetListMaintenance() =>
        _client.Request("GET", "/api/v1/enterprise-assets/maintenance");

    /// <summary>POST /api/v1/enterprise-assets/maintenance · operationId: enterpriseAsset_scheduleMaintenance · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> EnterpriseAssetScheduleMaintenance(object? body) =>
        _client.Request("POST", "/api/v1/enterprise-assets/maintenance", body: body);

    /// <summary>GET /api/v1/enterprise/ai-models · operationId: enterprisePlatform_listModels · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> EnterprisePlatformListModels() =>
        _client.Request("GET", "/api/v1/enterprise/ai-models");

    /// <summary>POST /api/v1/enterprise/ai-models · operationId: enterprisePlatform_createModel · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> EnterprisePlatformCreateModel(object? body) =>
        _client.Request("POST", "/api/v1/enterprise/ai-models", body: body);

    /// <summary>PUT /api/v1/enterprise/ai-models/{id}/deploy · operationId: enterprisePlatform_deployModel · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> EnterprisePlatformDeployModel(string id, object? body) =>
        _client.Request("PUT", "/api/v1/enterprise/ai-models/{id}/deploy", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>PUT /api/v1/enterprise/ai-models/{id}/retire · operationId: enterprisePlatform_retireModel · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> EnterprisePlatformRetireModel(string id, object? body) =>
        _client.Request("PUT", "/api/v1/enterprise/ai-models/{id}/retire", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/enterprise/ai-models/{modelId}/prompts · operationId: enterprisePlatform_listPrompts · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> EnterprisePlatformListPrompts(string modelId) =>
        _client.Request("GET", "/api/v1/enterprise/ai-models/{modelId}/prompts", new Dictionary<string, object?> { ["modelId"] = modelId });

    /// <summary>POST /api/v1/enterprise/ai-models/{modelId}/prompts · operationId: enterprisePlatform_createPrompt · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> EnterprisePlatformCreatePrompt(string modelId, object? body) =>
        _client.Request("POST", "/api/v1/enterprise/ai-models/{modelId}/prompts", new Dictionary<string, object?> { ["modelId"] = modelId }, body: body);

    /// <summary>GET /api/v1/enterprise/crm/customer-360 · operationId: enterprisePlatform_customer360 · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> EnterprisePlatformCustomer360() =>
        _client.Request("GET", "/api/v1/enterprise/crm/customer-360");

    /// <summary>GET /api/v1/enterprise/crm/customer-360/{userId} · operationId: enterprisePlatform_customer360_2 · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> EnterprisePlatformCustomer360_2(string userId) =>
        _client.Request("GET", "/api/v1/enterprise/crm/customer-360/{userId}", new Dictionary<string, object?> { ["userId"] = userId });

    /// <summary>GET /api/v1/enterprise/crm/segments · operationId: enterprisePlatform_listSegments · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> EnterprisePlatformListSegments() =>
        _client.Request("GET", "/api/v1/enterprise/crm/segments");

    /// <summary>POST /api/v1/enterprise/crm/segments · operationId: enterprisePlatform_createSegment · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> EnterprisePlatformCreateSegment(object? body) =>
        _client.Request("POST", "/api/v1/enterprise/crm/segments", body: body);

    /// <summary>GET /api/v1/enterprise/documents · operationId: enterprisePlatform_listDocs · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> EnterprisePlatformListDocs() =>
        _client.Request("GET", "/api/v1/enterprise/documents");

    /// <summary>POST /api/v1/enterprise/documents · operationId: enterprisePlatform_uploadDoc · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> EnterprisePlatformUploadDoc(object? body) =>
        _client.Request("POST", "/api/v1/enterprise/documents", body: body);

    /// <summary>GET /api/v1/enterprise/documents/{id} · operationId: enterprisePlatform_getDoc · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> EnterprisePlatformGetDoc(string id) =>
        _client.Request("GET", "/api/v1/enterprise/documents/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>GET /api/v1/enterprise/elevations · operationId: enterprisePlatform_listElevations · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> EnterprisePlatformListElevations() =>
        _client.Request("GET", "/api/v1/enterprise/elevations");

    /// <summary>POST /api/v1/enterprise/elevations · operationId: enterprisePlatform_requestElevation · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> EnterprisePlatformRequestElevation(object? body) =>
        _client.Request("POST", "/api/v1/enterprise/elevations", body: body);

    /// <summary>PUT /api/v1/enterprise/elevations/{id}/decide · operationId: enterprisePlatform_decideElevation · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> EnterprisePlatformDecideElevation(string id, object? body) =>
        _client.Request("PUT", "/api/v1/enterprise/elevations/{id}/decide", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/enterprise/iam/abac-policies · operationId: enterprisePlatform_listAbacPolicies · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> EnterprisePlatformListAbacPolicies() =>
        _client.Request("GET", "/api/v1/enterprise/iam/abac-policies");

    /// <summary>GET /api/v1/enterprise/sso · operationId: enterprisePlatform_listSso · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> EnterprisePlatformListSso() =>
        _client.Request("GET", "/api/v1/enterprise/sso");

    /// <summary>POST /api/v1/enterprise/sso · operationId: enterprisePlatform_upsertSso · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> EnterprisePlatformUpsertSso(object? body) =>
        _client.Request("POST", "/api/v1/enterprise/sso", body: body);

    /// <summary>PUT /api/v1/enterprise/sso/{provider} · operationId: enterprisePlatform_toggleSso · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> EnterprisePlatformToggleSso(string provider, object? body) =>
        _client.Request("PUT", "/api/v1/enterprise/sso/{provider}", new Dictionary<string, object?> { ["provider"] = provider }, body: body);

    /// <summary>POST /api/v1/erp/conflicts/{conflictId}/resolve · operationId: erpIntegration_resolveConflict · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ErpIntegrationResolveConflict(string conflictId, object? body) =>
        _client.Request("POST", "/api/v1/erp/conflicts/{conflictId}/resolve", new Dictionary<string, object?> { ["conflictId"] = conflictId }, body: body);

    /// <summary>GET /api/v1/erp/integrations · operationId: erpIntegration_listIntegrations · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ErpIntegrationListIntegrations() =>
        _client.Request("GET", "/api/v1/erp/integrations");

    /// <summary>POST /api/v1/erp/integrations · operationId: erpIntegration_createIntegration · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ErpIntegrationCreateIntegration(object? body) =>
        _client.Request("POST", "/api/v1/erp/integrations", body: body);

    /// <summary>GET /api/v1/erp/integrations/{id}/conflicts · operationId: erpIntegration_listConflicts · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ErpIntegrationListConflicts(string id) =>
        _client.Request("GET", "/api/v1/erp/integrations/{id}/conflicts", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>POST /api/v1/erp/integrations/{id}/mapping-rules · operationId: erpIntegration_createMapping · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ErpIntegrationCreateMapping(string id, object? body) =>
        _client.Request("POST", "/api/v1/erp/integrations/{id}/mapping-rules", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/erp/integrations/{id}/sync-logs · operationId: erpIntegration_listSyncLogs · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ErpIntegrationListSyncLogs(string id) =>
        _client.Request("GET", "/api/v1/erp/integrations/{id}/sync-logs", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>GET /api/v1/escrow · operationId: escrow_listEscrow · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> EscrowListEscrow() =>
        _client.Request("GET", "/api/v1/escrow");

    /// <summary>POST /api/v1/escrow/{id}/freeze · operationId: escrow_freezeEscrow · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> EscrowFreezeEscrow(string id, object? body) =>
        _client.Request("POST", "/api/v1/escrow/{id}/freeze", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/escrow/{id}/refund · operationId: escrow_refundEscrow · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> EscrowRefundEscrow(string id, object? body) =>
        _client.Request("POST", "/api/v1/escrow/{id}/refund", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/escrow/{id}/release · operationId: escrow_releaseEscrow · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> EscrowReleaseEscrow(string id, object? body) =>
        _client.Request("POST", "/api/v1/escrow/{id}/release", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/escrow/{id}/unfreeze · operationId: escrow_unfreezeEscrow · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> EscrowUnfreezeEscrow(string id, object? body) =>
        _client.Request("POST", "/api/v1/escrow/{id}/unfreeze", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/escrow/stats · operationId: escrow_getEscrowStats · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> EscrowGetEscrowStats() =>
        _client.Request("GET", "/api/v1/escrow/stats");

    /// <summary>GET /api/v1/esg/carbon · operationId: esgIntelligence_listCarbon · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> EsgIntelligenceListCarbon() =>
        _client.Request("GET", "/api/v1/esg/carbon");

    /// <summary>POST /api/v1/esg/carbon · operationId: esgIntelligence_recordCarbon · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> EsgIntelligenceRecordCarbon(object? body) =>
        _client.Request("POST", "/api/v1/esg/carbon", body: body);

    /// <summary>POST /api/v1/esg/carbon-goals · operationId: esgIntelligence_createGoal · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> EsgIntelligenceCreateGoal(object? body) =>
        _client.Request("POST", "/api/v1/esg/carbon-goals", body: body);

    /// <summary>POST /api/v1/esg/metrics · operationId: esgIntelligence_recordMetric · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> EsgIntelligenceRecordMetric(object? body) =>
        _client.Request("POST", "/api/v1/esg/metrics", body: body);

    /// <summary>GET /api/v1/esg/reports · operationId: esgIntelligence_listReports · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> EsgIntelligenceListReports() =>
        _client.Request("GET", "/api/v1/esg/reports");

    /// <summary>POST /api/v1/esg/reports · operationId: esgIntelligence_upsertReport · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> EsgIntelligenceUpsertReport(object? body) =>
        _client.Request("POST", "/api/v1/esg/reports", body: body);

    /// <summary>GET /api/v1/events · operationId: event_listEvents · public endpoint (no bearer token required)</summary>
    public Task<object?> EventListEvents() =>
        _client.Request("GET", "/api/v1/events");

    /// <summary>POST /api/v1/events · operationId: event_createEvent · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> EventCreateEvent(object? body) =>
        _client.Request("POST", "/api/v1/events", body: body);

    /// <summary>GET /api/v1/events/{id} · operationId: event_getEvent · public endpoint (no bearer token required)</summary>
    public Task<object?> EventGetEvent(string id) =>
        _client.Request("GET", "/api/v1/events/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>PUT /api/v1/events/{id} · operationId: event_updateEvent · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> EventUpdateEvent(string id, object? body) =>
        _client.Request("PUT", "/api/v1/events/{id}", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/events/{id}/publish · operationId: event_publishEvent · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> EventPublishEvent(string id, object? body) =>
        _client.Request("POST", "/api/v1/events/{id}/publish", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/events/{id}/purchase · operationId: event_purchaseTickets · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> EventPurchaseTickets(string id, object? body) =>
        _client.Request("POST", "/api/v1/events/{id}/purchase", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/events/{id}/tickets · operationId: event_createTicketType · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> EventCreateTicketType(string id, object? body) =>
        _client.Request("POST", "/api/v1/events/{id}/tickets", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/events/{id}/waitlist · operationId: event_joinWaitlist · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> EventJoinWaitlist(string id, object? body) =>
        _client.Request("POST", "/api/v1/events/{id}/waitlist", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>DELETE /api/v1/events/{id}/waitlist · operationId: event_leaveWaitlist · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> EventLeaveWaitlist(string id) =>
        _client.Request("DELETE", "/api/v1/events/{id}/waitlist", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>GET /api/v1/events/admin/all · operationId: event_adminListEvents · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> EventAdminListEvents() =>
        _client.Request("GET", "/api/v1/events/admin/all");

    /// <summary>GET /api/v1/events/admin/ticket-cleanup · operationId: event_get_admin_ticket_cleanup · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> EventGetAdminTicketCleanup() =>
        _client.Request("GET", "/api/v1/events/admin/ticket-cleanup");

    /// <summary>POST /api/v1/events/admin/ticket-cleanup/{id}/override · operationId: event_post_admin_ticket_cleanup_id_override · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> EventPostAdminTicketCleanupIdOverride(string id, object? body) =>
        _client.Request("POST", "/api/v1/events/admin/ticket-cleanup/{id}/override", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/events/admin/ticket-cleanup/summary · operationId: event_get_admin_ticket_cleanup_summary · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> EventGetAdminTicketCleanupSummary() =>
        _client.Request("GET", "/api/v1/events/admin/ticket-cleanup/summary");

    /// <summary>POST /api/v1/events/check-in/scan · operationId: event_checkIn · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> EventCheckIn(object? body) =>
        _client.Request("POST", "/api/v1/events/check-in/scan", body: body);

    /// <summary>POST /api/v1/events/media · operationId: event_uploadEventCoverImage · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> EventUploadEventCoverImage(object? body) =>
        _client.Request("POST", "/api/v1/events/media", body: body);

    /// <summary>GET /api/v1/events/my/tickets · operationId: event_myTickets · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> EventMyTickets() =>
        _client.Request("GET", "/api/v1/events/my/tickets");

    /// <summary>PUT /api/v1/events/tickets/{id} · operationId: event_updateTicketType · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> EventUpdateTicketType(string id, object? body) =>
        _client.Request("PUT", "/api/v1/events/tickets/{id}", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/events/vendor/my · operationId: event_vendorEvents · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> EventVendorEvents() =>
        _client.Request("GET", "/api/v1/events/vendor/my");

    /// <summary>GET /api/v1/experiments/experiments · operationId: experimentation_listExperiments · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ExperimentationListExperiments() =>
        _client.Request("GET", "/api/v1/experiments/experiments");

    /// <summary>POST /api/v1/experiments/experiments · operationId: experimentation_createExperiment · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ExperimentationCreateExperiment(object? body) =>
        _client.Request("POST", "/api/v1/experiments/experiments", body: body);

    /// <summary>PATCH /api/v1/experiments/experiments/{id}/status · operationId: experimentation_updateStatus · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ExperimentationUpdateStatus(string id, object? body) =>
        _client.Request("PATCH", "/api/v1/experiments/experiments/{id}/status", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/experiments/metrics · operationId: experimentation_recordMetric · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ExperimentationRecordMetric(object? body) =>
        _client.Request("POST", "/api/v1/experiments/metrics", body: body);

    /// <summary>POST /api/v1/experiments/variants · operationId: experimentation_addVariant · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ExperimentationAddVariant(object? body) =>
        _client.Request("POST", "/api/v1/experiments/variants", body: body);

    /// <summary>GET /api/v1/external-gift-card-payments/attempts · operationId: externalGiftCardPayment_listAttempts · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ExternalGiftCardPaymentListAttempts() =>
        _client.Request("GET", "/api/v1/external-gift-card-payments/attempts");

    /// <summary>GET /api/v1/external-gift-card-payments/chargebacks · operationId: externalGiftCardPayment_listChargebacks · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ExternalGiftCardPaymentListChargebacks() =>
        _client.Request("GET", "/api/v1/external-gift-card-payments/chargebacks");

    /// <summary>POST /api/v1/external-gift-card-payments/chargebacks · operationId: externalGiftCardPayment_openChargeback · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ExternalGiftCardPaymentOpenChargeback(object? body) =>
        _client.Request("POST", "/api/v1/external-gift-card-payments/chargebacks", body: body);

    /// <summary>POST /api/v1/external-gift-card-payments/chargebacks/{id}/resolve · operationId: externalGiftCardPayment_resolveChargeback · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ExternalGiftCardPaymentResolveChargeback(string id, object? body) =>
        _client.Request("POST", "/api/v1/external-gift-card-payments/chargebacks/{id}/resolve", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>PATCH /api/v1/external-gift-card-payments/onboarding · operationId: externalGiftCardPayment_updateOnboarding · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ExternalGiftCardPaymentUpdateOnboarding(object? body) =>
        _client.Request("PATCH", "/api/v1/external-gift-card-payments/onboarding", body: body);

    /// <summary>GET /api/v1/external-gift-card-payments/payments · operationId: externalGiftCardPayment_listPayments · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ExternalGiftCardPaymentListPayments() =>
        _client.Request("GET", "/api/v1/external-gift-card-payments/payments");

    /// <summary>POST /api/v1/external-gift-card-payments/payments · operationId: externalGiftCardPayment_createPayment · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ExternalGiftCardPaymentCreatePayment(object? body) =>
        _client.Request("POST", "/api/v1/external-gift-card-payments/payments", body: body);

    /// <summary>GET /api/v1/external-gift-card-payments/payments/{id} · operationId: externalGiftCardPayment_getPayment · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ExternalGiftCardPaymentGetPayment(string id) =>
        _client.Request("GET", "/api/v1/external-gift-card-payments/payments/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>POST /api/v1/external-gift-card-payments/payments/{id}/authorize · operationId: externalGiftCardPayment_authorizePayment · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ExternalGiftCardPaymentAuthorizePayment(string id, object? body) =>
        _client.Request("POST", "/api/v1/external-gift-card-payments/payments/{id}/authorize", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/external-gift-card-payments/payments/{id}/cancel · operationId: externalGiftCardPayment_cancelPayment · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ExternalGiftCardPaymentCancelPayment(string id, object? body) =>
        _client.Request("POST", "/api/v1/external-gift-card-payments/payments/{id}/cancel", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/external-gift-card-payments/payments/{id}/capture · operationId: externalGiftCardPayment_capturePayment · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ExternalGiftCardPaymentCapturePayment(string id, object? body) =>
        _client.Request("POST", "/api/v1/external-gift-card-payments/payments/{id}/capture", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/external-gift-card-payments/payments/{id}/refunds · operationId: externalGiftCardPayment_refundPayment · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ExternalGiftCardPaymentRefundPayment(string id, object? body) =>
        _client.Request("POST", "/api/v1/external-gift-card-payments/payments/{id}/refunds", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/external-gift-card-payments/payments/{id}/verify · operationId: externalGiftCardPayment_verifyCard · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ExternalGiftCardPaymentVerifyCard(string id, object? body) =>
        _client.Request("POST", "/api/v1/external-gift-card-payments/payments/{id}/verify", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/external-gift-card-payments/settlement-schedules · operationId: externalGiftCardPayment_listSchedules · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ExternalGiftCardPaymentListSchedules() =>
        _client.Request("GET", "/api/v1/external-gift-card-payments/settlement-schedules");

    /// <summary>POST /api/v1/external-gift-card-payments/settlement-schedules · operationId: externalGiftCardPayment_upsertSchedule · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ExternalGiftCardPaymentUpsertSchedule(object? body) =>
        _client.Request("POST", "/api/v1/external-gift-card-payments/settlement-schedules", body: body);

    /// <summary>GET /api/v1/external-gift-card-payments/settlements · operationId: externalGiftCardPayment_listSettlements · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ExternalGiftCardPaymentListSettlements() =>
        _client.Request("GET", "/api/v1/external-gift-card-payments/settlements");

    /// <summary>POST /api/v1/external-gift-card-payments/settlements · operationId: externalGiftCardPayment_createSettlement · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ExternalGiftCardPaymentCreateSettlement(object? body) =>
        _client.Request("POST", "/api/v1/external-gift-card-payments/settlements", body: body);

    /// <summary>POST /api/v1/external-gift-card-payments/settlements/{id}/hold · operationId: externalGiftCardPayment_holdSettlement · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ExternalGiftCardPaymentHoldSettlement(string id, object? body) =>
        _client.Request("POST", "/api/v1/external-gift-card-payments/settlements/{id}/hold", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/external-gift-card-payments/settlements/{id}/release · operationId: externalGiftCardPayment_releaseSettlement · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ExternalGiftCardPaymentReleaseSettlement(string id, object? body) =>
        _client.Request("POST", "/api/v1/external-gift-card-payments/settlements/{id}/release", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/external-gift-card-payments/settlements/{id}/settle · operationId: externalGiftCardPayment_settleSettlement · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ExternalGiftCardPaymentSettleSettlement(string id, object? body) =>
        _client.Request("POST", "/api/v1/external-gift-card-payments/settlements/{id}/settle", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/external-gift-cards/admin/monitoring · operationId: externalGiftCardMarketplace_adminMonitoring · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ExternalGiftCardMarketplaceAdminMonitoring() =>
        _client.Request("GET", "/api/v1/external-gift-cards/admin/monitoring");

    /// <summary>GET /api/v1/external-gift-cards/admin/orders · operationId: externalGiftCardMarketplace_adminOrders · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ExternalGiftCardMarketplaceAdminOrders() =>
        _client.Request("GET", "/api/v1/external-gift-cards/admin/orders");

    /// <summary>GET /api/v1/external-gift-cards/admin/pricing · operationId: externalGiftCardMarketplace_adminPricing · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ExternalGiftCardMarketplaceAdminPricing() =>
        _client.Request("GET", "/api/v1/external-gift-cards/admin/pricing");

    /// <summary>POST /api/v1/external-gift-cards/admin/pricing · operationId: externalGiftCardMarketplace_adminUpsertPricing · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ExternalGiftCardMarketplaceAdminUpsertPricing(object? body) =>
        _client.Request("POST", "/api/v1/external-gift-cards/admin/pricing", body: body);

    /// <summary>GET /api/v1/external-gift-cards/admin/providers · operationId: externalGiftCardMarketplace_adminProviders · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ExternalGiftCardMarketplaceAdminProviders() =>
        _client.Request("GET", "/api/v1/external-gift-cards/admin/providers");

    /// <summary>POST /api/v1/external-gift-cards/admin/providers · operationId: externalGiftCardMarketplace_adminUpsertProvider · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ExternalGiftCardMarketplaceAdminUpsertProvider(object? body) =>
        _client.Request("POST", "/api/v1/external-gift-cards/admin/providers", body: body);

    /// <summary>PUT /api/v1/external-gift-cards/admin/providers/{id}/commercial-approval · operationId: externalGiftCardMarketplace_adminProviderCommercialApproval · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ExternalGiftCardMarketplaceAdminProviderCommercialApproval(string id, object? body) =>
        _client.Request("PUT", "/api/v1/external-gift-cards/admin/providers/{id}/commercial-approval", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/external-gift-cards/admin/providers/{id}/credentials · operationId: externalGiftCardMarketplace_adminProviderCredentials · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ExternalGiftCardMarketplaceAdminProviderCredentials(string id, object? body) =>
        _client.Request("POST", "/api/v1/external-gift-cards/admin/providers/{id}/credentials", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/external-gift-cards/admin/providers/{id}/sync · operationId: externalGiftCardMarketplace_adminSyncCatalog · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ExternalGiftCardMarketplaceAdminSyncCatalog(string id, object? body) =>
        _client.Request("POST", "/api/v1/external-gift-cards/admin/providers/{id}/sync", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/external-gift-cards/admin/providers/{id}/test-connection · operationId: externalGiftCardMarketplace_adminTestConnection · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ExternalGiftCardMarketplaceAdminTestConnection(string id, object? body) =>
        _client.Request("POST", "/api/v1/external-gift-cards/admin/providers/{id}/test-connection", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/external-gift-cards/admin/syncs · operationId: externalGiftCardMarketplace_adminSyncs · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ExternalGiftCardMarketplaceAdminSyncs() =>
        _client.Request("GET", "/api/v1/external-gift-cards/admin/syncs");

    /// <summary>GET /api/v1/external-gift-cards/brands · operationId: externalGiftCardMarketplace_listBrands · public endpoint (no bearer token required)</summary>
    public Task<object?> ExternalGiftCardMarketplaceListBrands() =>
        _client.Request("GET", "/api/v1/external-gift-cards/brands");

    /// <summary>GET /api/v1/external-gift-cards/catalog · operationId: externalGiftCardMarketplace_listCatalog · public endpoint (no bearer token required)</summary>
    public Task<object?> ExternalGiftCardMarketplaceListCatalog() =>
        _client.Request("GET", "/api/v1/external-gift-cards/catalog");

    /// <summary>GET /api/v1/external-gift-cards/facets · operationId: externalGiftCardMarketplace_facets · public endpoint (no bearer token required)</summary>
    public Task<object?> ExternalGiftCardMarketplaceFacets() =>
        _client.Request("GET", "/api/v1/external-gift-cards/facets");

    /// <summary>GET /api/v1/external-gift-cards/my-gift-cards · operationId: externalGiftCardMarketplace_myGiftCards · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ExternalGiftCardMarketplaceMyGiftCards() =>
        _client.Request("GET", "/api/v1/external-gift-cards/my-gift-cards");

    /// <summary>POST /api/v1/external-gift-cards/orders · operationId: externalGiftCardMarketplace_createOrder · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ExternalGiftCardMarketplaceCreateOrder(object? body) =>
        _client.Request("POST", "/api/v1/external-gift-cards/orders", body: body);

    /// <summary>GET /api/v1/external-gift-cards/orders/{orderRef} · operationId: externalGiftCardMarketplace_getOrder · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ExternalGiftCardMarketplaceGetOrder(string orderRef) =>
        _client.Request("GET", "/api/v1/external-gift-cards/orders/{orderRef}", new Dictionary<string, object?> { ["orderRef"] = orderRef });

    /// <summary>GET /api/v1/external-gift-cards/products/{id} · operationId: externalGiftCardMarketplace_getProduct · public endpoint (no bearer token required)</summary>
    public Task<object?> ExternalGiftCardMarketplaceGetProduct(string id) =>
        _client.Request("GET", "/api/v1/external-gift-cards/products/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>GET /api/v1/external-gift-cards/products/{id}/quote · operationId: externalGiftCardMarketplace_quote · public endpoint (no bearer token required)</summary>
    public Task<object?> ExternalGiftCardMarketplaceQuote(string id) =>
        _client.Request("GET", "/api/v1/external-gift-cards/products/{id}/quote", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>POST /api/v1/external-gift-cards/webhooks/{provider} · operationId: externalGiftCardMarketplace_webhook · public endpoint (no bearer token required)</summary>
    public Task<object?> ExternalGiftCardMarketplaceWebhook(string provider, object? body) =>
        _client.Request("POST", "/api/v1/external-gift-cards/webhooks/{provider}", new Dictionary<string, object?> { ["provider"] = provider }, body: body);

    /// <summary>GET /api/v1/feature-flags · operationId: featureFlag_resolveFlags · public endpoint (no bearer token required)</summary>
    public Task<object?> FeatureFlagResolveFlags() =>
        _client.Request("GET", "/api/v1/feature-flags");

    /// <summary>GET /api/v1/feature-flags/admin · operationId: featureFlag_listFlags · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> FeatureFlagListFlags() =>
        _client.Request("GET", "/api/v1/feature-flags/admin");

    /// <summary>POST /api/v1/feature-flags/admin · operationId: featureFlag_upsertFlag · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> FeatureFlagUpsertFlag(object? body) =>
        _client.Request("POST", "/api/v1/feature-flags/admin", body: body);

    /// <summary>DELETE /api/v1/feature-flags/admin/{key} · operationId: featureFlag_deleteFlag · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> FeatureFlagDeleteFlag(string key) =>
        _client.Request("DELETE", "/api/v1/feature-flags/admin/{key}", new Dictionary<string, object?> { ["key"] = key });

    /// <summary>POST /api/v1/feature-management/accessibility-audits · operationId: featureManagement_createAccessibilityAudit · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> FeatureManagementCreateAccessibilityAudit(object? body) =>
        _client.Request("POST", "/api/v1/feature-management/accessibility-audits", body: body);

    /// <summary>GET /api/v1/feature-management/kill-switches · operationId: featureManagement_listKillSwitches · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> FeatureManagementListKillSwitches() =>
        _client.Request("GET", "/api/v1/feature-management/kill-switches");

    /// <summary>POST /api/v1/feature-management/kill-switches · operationId: featureManagement_killSwitch · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> FeatureManagementKillSwitch(object? body) =>
        _client.Request("POST", "/api/v1/feature-management/kill-switches", body: body);

    /// <summary>POST /api/v1/feature-management/rollouts · operationId: featureManagement_createRollout · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> FeatureManagementCreateRollout(object? body) =>
        _client.Request("POST", "/api/v1/feature-management/rollouts", body: body);

    /// <summary>POST /api/v1/feature-management/rollouts/{id}/complete · operationId: featureManagement_completeRollout · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> FeatureManagementCompleteRollout(string id, object? body) =>
        _client.Request("POST", "/api/v1/feature-management/rollouts/{id}/complete", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/feature-management/rollouts/{id}/start · operationId: featureManagement_startRollout · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> FeatureManagementStartRollout(string id, object? body) =>
        _client.Request("POST", "/api/v1/feature-management/rollouts/{id}/start", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/feature-management/sustainability/carbon-footprint · operationId: featureManagement_carbonFootprint · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> FeatureManagementCarbonFootprint(object? body) =>
        _client.Request("POST", "/api/v1/feature-management/sustainability/carbon-footprint", body: body);

    /// <summary>GET /api/v1/feature-management/sustainability/metrics · operationId: featureManagement_sustainabilityMetrics · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> FeatureManagementSustainabilityMetrics() =>
        _client.Request("GET", "/api/v1/feature-management/sustainability/metrics");

    /// <summary>POST /api/v1/financial-crime/aml-monitoring · operationId: financialCrime_monitor · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> FinancialCrimeMonitor(object? body) =>
        _client.Request("POST", "/api/v1/financial-crime/aml-monitoring", body: body);

    /// <summary>GET /api/v1/financial-crime/checks · operationId: financialCrime_listChecks · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> FinancialCrimeListChecks() =>
        _client.Request("GET", "/api/v1/financial-crime/checks");

    /// <summary>POST /api/v1/financial-crime/checks · operationId: financialCrime_createCheck · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> FinancialCrimeCreateCheck(object? body) =>
        _client.Request("POST", "/api/v1/financial-crime/checks", body: body);

    /// <summary>GET /api/v1/financial-events · operationId: financialEvents_listEvents · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> FinancialEventsListEvents() =>
        _client.Request("GET", "/api/v1/financial-events");

    /// <summary>GET /api/v1/financial-events/{id} · operationId: financialEvents_getEvent · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> FinancialEventsGetEvent(string id) =>
        _client.Request("GET", "/api/v1/financial-events/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>POST /api/v1/financial-events/{id}/replay · operationId: financialEvents_replay · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> FinancialEventsReplay(string id, object? body) =>
        _client.Request("POST", "/api/v1/financial-events/{id}/replay", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/financial-events/consumers · operationId: financialEvents_consumers · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> FinancialEventsConsumers() =>
        _client.Request("GET", "/api/v1/financial-events/consumers");

    /// <summary>GET /api/v1/financial-events/dashboard · operationId: financialEvents_dashboard · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> FinancialEventsDashboard() =>
        _client.Request("GET", "/api/v1/financial-events/dashboard");

    /// <summary>POST /api/v1/finops/budget-alerts · operationId: finOps_upsertAlert · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> FinOpsUpsertAlert(object? body) =>
        _client.Request("POST", "/api/v1/finops/budget-alerts", body: body);

    /// <summary>GET /api/v1/finops/costs · operationId: finOps_listCosts · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> FinOpsListCosts() =>
        _client.Request("GET", "/api/v1/finops/costs");

    /// <summary>POST /api/v1/finops/costs · operationId: finOps_recordCost · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> FinOpsRecordCost(object? body) =>
        _client.Request("POST", "/api/v1/finops/costs", body: body);

    /// <summary>POST /api/v1/finops/forecasts · operationId: finOps_upsertForecast · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> FinOpsUpsertForecast(object? body) =>
        _client.Request("POST", "/api/v1/finops/forecasts", body: body);

    /// <summary>GET /api/v1/flash-sales · operationId: flashSale_listFlashSales · public endpoint (no bearer token required)</summary>
    public Task<object?> FlashSaleListFlashSales() =>
        _client.Request("GET", "/api/v1/flash-sales");

    /// <summary>POST /api/v1/flash-sales · operationId: flashSale_createFlashSale · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> FlashSaleCreateFlashSale(object? body) =>
        _client.Request("POST", "/api/v1/flash-sales", body: body);

    /// <summary>DELETE /api/v1/flash-sales/{productId} · operationId: flashSale_stopFlashSale · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> FlashSaleStopFlashSale(string productId) =>
        _client.Request("DELETE", "/api/v1/flash-sales/{productId}", new Dictionary<string, object?> { ["productId"] = productId });

    /// <summary>GET /api/v1/flights/airlines · operationId: flight_listAirlines · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> FlightListAirlines() =>
        _client.Request("GET", "/api/v1/flights/airlines");

    /// <summary>GET /api/v1/flights/airlines/{airlineCode}/coverage · operationId: flight_airlineCoverage · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> FlightAirlineCoverage(string airlineCode) =>
        _client.Request("GET", "/api/v1/flights/airlines/{airlineCode}/coverage", new Dictionary<string, object?> { ["airlineCode"] = airlineCode });

    /// <summary>GET /api/v1/flights/airports · operationId: flight_listAirports · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> FlightListAirports() =>
        _client.Request("GET", "/api/v1/flights/airports");

    /// <summary>GET /api/v1/flights/bookings · operationId: flight_listBookings · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> FlightListBookings() =>
        _client.Request("GET", "/api/v1/flights/bookings");

    /// <summary>POST /api/v1/flights/bookings · operationId: flight_createBooking · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> FlightCreateBooking(object? body) =>
        _client.Request("POST", "/api/v1/flights/bookings", body: body);

    /// <summary>GET /api/v1/flights/bookings/{bookingRef} · operationId: flight_getBooking · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> FlightGetBooking(string bookingRef) =>
        _client.Request("GET", "/api/v1/flights/bookings/{bookingRef}", new Dictionary<string, object?> { ["bookingRef"] = bookingRef });

    /// <summary>POST /api/v1/flights/bookings/{bookingRef}/cancel · operationId: flight_cancelBooking · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> FlightCancelBooking(string bookingRef, object? body) =>
        _client.Request("POST", "/api/v1/flights/bookings/{bookingRef}/cancel", new Dictionary<string, object?> { ["bookingRef"] = bookingRef }, body: body);

    /// <summary>POST /api/v1/flights/bookings/{bookingRef}/confirm-payment · operationId: flight_confirmPayment · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> FlightConfirmPayment(string bookingRef, object? body) =>
        _client.Request("POST", "/api/v1/flights/bookings/{bookingRef}/confirm-payment", new Dictionary<string, object?> { ["bookingRef"] = bookingRef }, body: body);

    /// <summary>POST /api/v1/flights/bookings/{bookingRef}/pay · operationId: flight_initiatePayment · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> FlightInitiatePayment(string bookingRef, object? body) =>
        _client.Request("POST", "/api/v1/flights/bookings/{bookingRef}/pay", new Dictionary<string, object?> { ["bookingRef"] = bookingRef }, body: body);

    /// <summary>POST /api/v1/flights/bookings/{bookingRef}/requests · operationId: flight_createRequest · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> FlightCreateRequest(string bookingRef, object? body) =>
        _client.Request("POST", "/api/v1/flights/bookings/{bookingRef}/requests", new Dictionary<string, object?> { ["bookingRef"] = bookingRef }, body: body);

    /// <summary>GET /api/v1/flights/bookings/{bookingRef}/ticket.pdf · operationId: flight_downloadTicket · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> FlightDownloadTicket(string bookingRef) =>
        _client.Request("GET", "/api/v1/flights/bookings/{bookingRef}/ticket.pdf", new Dictionary<string, object?> { ["bookingRef"] = bookingRef });

    /// <summary>GET /api/v1/flights/offers/{offerRef} · operationId: flight_getOffer · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> FlightGetOffer(string offerRef) =>
        _client.Request("GET", "/api/v1/flights/offers/{offerRef}", new Dictionary<string, object?> { ["offerRef"] = offerRef });

    /// <summary>GET /api/v1/flights/requests · operationId: flight_listRequests · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> FlightListRequests() =>
        _client.Request("GET", "/api/v1/flights/requests");

    /// <summary>POST /api/v1/flights/search · operationId: flight_search · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> FlightSearch(object? body) =>
        _client.Request("POST", "/api/v1/flights/search", body: body);

    /// <summary>POST /api/v1/food/dishes · operationId: food_createDish · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> FoodCreateDish(object? body) =>
        _client.Request("POST", "/api/v1/food/dishes", body: body);

    /// <summary>GET /api/v1/food/kitchen · operationId: food_listKitchenQueue · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> FoodListKitchenQueue() =>
        _client.Request("GET", "/api/v1/food/kitchen");

    /// <summary>PUT /api/v1/food/kitchen/{orderId}/advance · operationId: food_advanceKitchenOrder · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> FoodAdvanceKitchenOrder(string orderId, object? body) =>
        _client.Request("PUT", "/api/v1/food/kitchen/{orderId}/advance", new Dictionary<string, object?> { ["orderId"] = orderId }, body: body);

    /// <summary>POST /api/v1/food/menu-categories · operationId: food_createMenuCategory · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> FoodCreateMenuCategory(object? body) =>
        _client.Request("POST", "/api/v1/food/menu-categories", body: body);

    /// <summary>GET /api/v1/food/menus · operationId: food_listMyMenus · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> FoodListMyMenus() =>
        _client.Request("GET", "/api/v1/food/menus");

    /// <summary>POST /api/v1/food/menus · operationId: food_createMenu · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> FoodCreateMenu(object? body) =>
        _client.Request("POST", "/api/v1/food/menus", body: body);

    /// <summary>GET /api/v1/food/vendors · operationId: food_listFoodVendors · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> FoodListFoodVendors() =>
        _client.Request("GET", "/api/v1/food/vendors");

    /// <summary>GET /api/v1/food/vendors/{vendorId}/menu · operationId: food_getVendorMenu · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> FoodGetVendorMenu(string vendorId) =>
        _client.Request("GET", "/api/v1/food/vendors/{vendorId}/menu", new Dictionary<string, object?> { ["vendorId"] = vendorId });

    /// <summary>GET /api/v1/food/vendors/{vendorId}/profile · operationId: food_getFoodVendorProfile · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> FoodGetFoodVendorProfile(string vendorId) =>
        _client.Request("GET", "/api/v1/food/vendors/{vendorId}/profile", new Dictionary<string, object?> { ["vendorId"] = vendorId });

    /// <summary>POST /api/v1/food/vendors/{vendorId}/requests · operationId: food_createFoodRequest · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> FoodCreateFoodRequest(string vendorId, object? body) =>
        _client.Request("POST", "/api/v1/food/vendors/{vendorId}/requests", new Dictionary<string, object?> { ["vendorId"] = vendorId }, body: body);

    /// <summary>POST /api/v1/forms-builder/forms/from-template · operationId: formsBuilder_createFromTemplate · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> FormsBuilderCreateFromTemplate(object? body) =>
        _client.Request("POST", "/api/v1/forms-builder/forms/from-template", body: body);

    /// <summary>GET /api/v1/forms-builder/templates · operationId: formsBuilder_listTemplates · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> FormsBuilderListTemplates() =>
        _client.Request("GET", "/api/v1/forms-builder/templates");

    /// <summary>POST /api/v1/forms-builder/templates · operationId: formsBuilder_createTemplate · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> FormsBuilderCreateTemplate(object? body) =>
        _client.Request("POST", "/api/v1/forms-builder/templates", body: body);

    /// <summary>GET /api/v1/forum/categories · operationId: forum_listCategories · public endpoint (no bearer token required)</summary>
    public Task<object?> ForumListCategories() =>
        _client.Request("GET", "/api/v1/forum/categories");

    /// <summary>POST /api/v1/forum/categories · operationId: forum_createCategory · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ForumCreateCategory(object? body) =>
        _client.Request("POST", "/api/v1/forum/categories", body: body);

    /// <summary>GET /api/v1/forum/topics · operationId: forum_listTopics · public endpoint (no bearer token required)</summary>
    public Task<object?> ForumListTopics() =>
        _client.Request("GET", "/api/v1/forum/topics");

    /// <summary>POST /api/v1/forum/topics · operationId: forum_createTopic · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ForumCreateTopic(object? body) =>
        _client.Request("POST", "/api/v1/forum/topics", body: body);

    /// <summary>GET /api/v1/forum/topics/{id} · operationId: forum_getTopic · public endpoint (no bearer token required)</summary>
    public Task<object?> ForumGetTopic(string id) =>
        _client.Request("GET", "/api/v1/forum/topics/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>GET /api/v1/forum/topics/{topicId}/posts · operationId: forum_listPosts · public endpoint (no bearer token required)</summary>
    public Task<object?> ForumListPosts(string topicId) =>
        _client.Request("GET", "/api/v1/forum/topics/{topicId}/posts", new Dictionary<string, object?> { ["topicId"] = topicId });

    /// <summary>POST /api/v1/forum/topics/{topicId}/posts · operationId: forum_createPost · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ForumCreatePost(string topicId, object? body) =>
        _client.Request("POST", "/api/v1/forum/topics/{topicId}/posts", new Dictionary<string, object?> { ["topicId"] = topicId }, body: body);

    /// <summary>GET /api/v1/fraud · operationId: fraud_listFraudAlerts · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> FraudListFraudAlerts() =>
        _client.Request("GET", "/api/v1/fraud");

    /// <summary>POST /api/v1/fraud/{id}/resolve · operationId: fraud_resolveFraudAlert · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> FraudResolveFraudAlert(string id, object? body) =>
        _client.Request("POST", "/api/v1/fraud/{id}/resolve", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/fraud/dashboard/at-risk · operationId: fraud_getAtRiskUsers · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> FraudGetAtRiskUsers() =>
        _client.Request("GET", "/api/v1/fraud/dashboard/at-risk");

    /// <summary>GET /api/v1/fraud/dashboard/breakdown · operationId: fraud_getFraudBreakdown · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> FraudGetFraudBreakdown() =>
        _client.Request("GET", "/api/v1/fraud/dashboard/breakdown");

    /// <summary>GET /api/v1/fraud/dashboard/trend · operationId: fraud_getFraudTrend · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> FraudGetFraudTrend() =>
        _client.Request("GET", "/api/v1/fraud/dashboard/trend");

    /// <summary>PUT /api/v1/fraud/rules/{id} · operationId: fraud_updateFraudRule · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> FraudUpdateFraudRule(string id, object? body) =>
        _client.Request("PUT", "/api/v1/fraud/rules/{id}", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/fraud/score · operationId: fraud_scoreFraud · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> FraudScoreFraud(object? body) =>
        _client.Request("POST", "/api/v1/fraud/score", body: body);

    /// <summary>GET /api/v1/fraud/stats · operationId: fraud_getFraudStats · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> FraudGetFraudStats() =>
        _client.Request("GET", "/api/v1/fraud/stats");

    /// <summary>GET /api/v1/fulfillment/pick-lists · operationId: warehouse_listPicks · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> WarehouseListPicks() =>
        _client.Request("GET", "/api/v1/fulfillment/pick-lists");

    /// <summary>POST /api/v1/fulfillment/pick-lists · operationId: warehouse_createPick · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> WarehouseCreatePick(object? body) =>
        _client.Request("POST", "/api/v1/fulfillment/pick-lists", body: body);

    /// <summary>PUT /api/v1/fulfillment/pick-lists/{id} · operationId: warehouse_advancePick · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> WarehouseAdvancePick(string id, object? body) =>
        _client.Request("PUT", "/api/v1/fulfillment/pick-lists/{id}", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/fulfillment/stock · operationId: warehouse_listStock · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> WarehouseListStock() =>
        _client.Request("GET", "/api/v1/fulfillment/stock");

    /// <summary>PUT /api/v1/fulfillment/stock · operationId: warehouse_upsertStock · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> WarehouseUpsertStock(object? body) =>
        _client.Request("PUT", "/api/v1/fulfillment/stock", body: body);

    /// <summary>GET /api/v1/fulfillment/warehouses · operationId: warehouse_listWH · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> WarehouseListWH() =>
        _client.Request("GET", "/api/v1/fulfillment/warehouses");

    /// <summary>POST /api/v1/fulfillment/warehouses · operationId: warehouse_createWH · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> WarehouseCreateWH(object? body) =>
        _client.Request("POST", "/api/v1/fulfillment/warehouses", body: body);

    /// <summary>POST /api/v1/gift-card-trading/admin/payouts/reconciliation/run · operationId: giftCardTrading_adminReconcileWithdrawals · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardTradingAdminReconcileWithdrawals(object? body) =>
        _client.Request("POST", "/api/v1/gift-card-trading/admin/payouts/reconciliation/run", body: body);

    /// <summary>GET /api/v1/gift-card-trading/admin/payouts/withdrawals · operationId: giftCardTrading_adminWithdrawals · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardTradingAdminWithdrawals() =>
        _client.Request("GET", "/api/v1/gift-card-trading/admin/payouts/withdrawals");

    /// <summary>GET /api/v1/gift-card-trading/admin/products · operationId: giftCardTrading_adminProducts · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardTradingAdminProducts() =>
        _client.Request("GET", "/api/v1/gift-card-trading/admin/products");

    /// <summary>POST /api/v1/gift-card-trading/admin/products · operationId: giftCardTrading_adminUpsertProduct · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardTradingAdminUpsertProduct(object? body) =>
        _client.Request("POST", "/api/v1/gift-card-trading/admin/products", body: body);

    /// <summary>PATCH /api/v1/gift-card-trading/admin/products/{id} · operationId: giftCardTrading_adminUpsertProduct_2 · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardTradingAdminUpsertProduct_2(string id, object? body) =>
        _client.Request("PATCH", "/api/v1/gift-card-trading/admin/products/{id}", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/gift-card-trading/admin/providers · operationId: giftCardTrading_adminProviders · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardTradingAdminProviders() =>
        _client.Request("GET", "/api/v1/gift-card-trading/admin/providers");

    /// <summary>POST /api/v1/gift-card-trading/admin/providers · operationId: giftCardTrading_adminSaveProvider · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardTradingAdminSaveProvider(object? body) =>
        _client.Request("POST", "/api/v1/gift-card-trading/admin/providers", body: body);

    /// <summary>PATCH /api/v1/gift-card-trading/admin/providers/{id} · operationId: giftCardTrading_adminSaveProvider_2 · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardTradingAdminSaveProvider_2(string id, object? body) =>
        _client.Request("PATCH", "/api/v1/gift-card-trading/admin/providers/{id}", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>PUT /api/v1/gift-card-trading/admin/providers/{id}/secrets · operationId: giftCardTrading_adminProviderSecrets · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardTradingAdminProviderSecrets(string id, object? body) =>
        _client.Request("PUT", "/api/v1/gift-card-trading/admin/providers/{id}/secrets", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/gift-card-trading/admin/providers/{id}/sync · operationId: giftCardTrading_adminSyncProvider · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardTradingAdminSyncProvider(string id, object? body) =>
        _client.Request("POST", "/api/v1/gift-card-trading/admin/providers/{id}/sync", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/gift-card-trading/admin/providers/{id}/test · operationId: giftCardTrading_adminTestProvider · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardTradingAdminTestProvider(string id, object? body) =>
        _client.Request("POST", "/api/v1/gift-card-trading/admin/providers/{id}/test", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/gift-card-trading/admin/reconciliation · operationId: giftCardTrading_adminReconciliation · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardTradingAdminReconciliation() =>
        _client.Request("GET", "/api/v1/gift-card-trading/admin/reconciliation");

    /// <summary>POST /api/v1/gift-card-trading/admin/reconciliation/run · operationId: giftCardTrading_adminReconciliation_2 · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardTradingAdminReconciliation_2(object? body) =>
        _client.Request("POST", "/api/v1/gift-card-trading/admin/reconciliation/run", body: body);

    /// <summary>GET /api/v1/gift-card-trading/admin/redemptions · operationId: giftCardTrading_adminRedemptions · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardTradingAdminRedemptions() =>
        _client.Request("GET", "/api/v1/gift-card-trading/admin/redemptions");

    /// <summary>POST /api/v1/gift-card-trading/admin/redemptions/{id}/transition · operationId: giftCardTrading_adminTransition · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardTradingAdminTransition(string id, object? body) =>
        _client.Request("POST", "/api/v1/gift-card-trading/admin/redemptions/{id}/transition", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/gift-card-trading/admin/withdrawal-policy · operationId: giftCardTrading_adminWithdrawalPolicy · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardTradingAdminWithdrawalPolicy() =>
        _client.Request("GET", "/api/v1/gift-card-trading/admin/withdrawal-policy");

    /// <summary>PUT /api/v1/gift-card-trading/admin/withdrawal-policy · operationId: giftCardTrading_adminSaveWithdrawalPolicy · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardTradingAdminSaveWithdrawalPolicy(object? body) =>
        _client.Request("PUT", "/api/v1/gift-card-trading/admin/withdrawal-policy", body: body);

    /// <summary>POST /api/v1/gift-card-trading/admin/withdrawals/{id}/retry · operationId: giftCardTrading_adminRetryWithdrawal · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardTradingAdminRetryWithdrawal(string id, object? body) =>
        _client.Request("POST", "/api/v1/gift-card-trading/admin/withdrawals/{id}/retry", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/gift-card-trading/admin/withdrawals/{id}/review · operationId: giftCardTrading_adminReviewWithdrawal · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardTradingAdminReviewWithdrawal(string id, object? body) =>
        _client.Request("POST", "/api/v1/gift-card-trading/admin/withdrawals/{id}/review", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/gift-card-trading/admin/withdrawals/pause · operationId: giftCardTrading_adminWithdrawalPause · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardTradingAdminWithdrawalPause(object? body) =>
        _client.Request("POST", "/api/v1/gift-card-trading/admin/withdrawals/pause", body: body);

    /// <summary>POST /api/v1/gift-card-trading/admin/withdrawals/process-now · operationId: giftCardTrading_adminProcessWithdrawals · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardTradingAdminProcessWithdrawals(object? body) =>
        _client.Request("POST", "/api/v1/gift-card-trading/admin/withdrawals/process-now", body: body);

    /// <summary>GET /api/v1/gift-card-trading/admin/withdrawals/queue · operationId: giftCardTrading_adminWithdrawalQueue · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardTradingAdminWithdrawalQueue() =>
        _client.Request("GET", "/api/v1/gift-card-trading/admin/withdrawals/queue");

    /// <summary>GET /api/v1/gift-card-trading/admin/withdrawals/summary · operationId: giftCardTrading_adminWithdrawalSummary · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardTradingAdminWithdrawalSummary() =>
        _client.Request("GET", "/api/v1/gift-card-trading/admin/withdrawals/summary");

    /// <summary>GET /api/v1/gift-card-trading/payouts/bank-accounts · operationId: giftCardTrading_myBankAccounts · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardTradingMyBankAccounts() =>
        _client.Request("GET", "/api/v1/gift-card-trading/payouts/bank-accounts");

    /// <summary>POST /api/v1/gift-card-trading/payouts/bank-accounts · operationId: giftCardTrading_post_payouts_bank_accounts · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardTradingPostPayoutsBankAccounts(object? body) =>
        _client.Request("POST", "/api/v1/gift-card-trading/payouts/bank-accounts", body: body);

    /// <summary>GET /api/v1/gift-card-trading/payouts/banks · operationId: giftCardTrading_banks · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardTradingBanks() =>
        _client.Request("GET", "/api/v1/gift-card-trading/payouts/banks");

    /// <summary>GET /api/v1/gift-card-trading/payouts/withdrawability · operationId: giftCardTrading_myWithdrawability · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardTradingMyWithdrawability() =>
        _client.Request("GET", "/api/v1/gift-card-trading/payouts/withdrawability");

    /// <summary>GET /api/v1/gift-card-trading/payouts/withdrawals · operationId: giftCardTrading_myWithdrawals · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardTradingMyWithdrawals() =>
        _client.Request("GET", "/api/v1/gift-card-trading/payouts/withdrawals");

    /// <summary>POST /api/v1/gift-card-trading/payouts/withdrawals · operationId: giftCardTrading_post_payouts_withdrawals · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardTradingPostPayoutsWithdrawals(object? body) =>
        _client.Request("POST", "/api/v1/gift-card-trading/payouts/withdrawals", body: body);

    /// <summary>POST /api/v1/gift-card-trading/payouts/withdrawals/{id}/verify · operationId: giftCardTrading_verifyWithdrawal · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardTradingVerifyWithdrawal(string id, object? body) =>
        _client.Request("POST", "/api/v1/gift-card-trading/payouts/withdrawals/{id}/verify", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/gift-card-trading/products · operationId: giftCardTrading_products · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardTradingProducts() =>
        _client.Request("GET", "/api/v1/gift-card-trading/products");

    /// <summary>POST /api/v1/gift-card-trading/quotes · operationId: giftCardTrading_createQuote · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardTradingCreateQuote(object? body) =>
        _client.Request("POST", "/api/v1/gift-card-trading/quotes", body: body);

    /// <summary>GET /api/v1/gift-card-trading/redemptions · operationId: giftCardTrading_myRedemptions · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardTradingMyRedemptions() =>
        _client.Request("GET", "/api/v1/gift-card-trading/redemptions");

    /// <summary>POST /api/v1/gift-card-trading/redemptions · operationId: giftCardTrading_submitRedemption · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardTradingSubmitRedemption(object? body) =>
        _client.Request("POST", "/api/v1/gift-card-trading/redemptions", body: body);

    /// <summary>GET /api/v1/gift-card-trading/redemptions/{id} · operationId: giftCardTrading_myRedemption · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardTradingMyRedemption(string id) =>
        _client.Request("GET", "/api/v1/gift-card-trading/redemptions/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>POST /api/v1/gift-card-trading/webhooks/payouts/{gateway} · operationId: giftCardTrading_payoutWebhook · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardTradingPayoutWebhook(string gateway, object? body) =>
        _client.Request("POST", "/api/v1/gift-card-trading/webhooks/payouts/{gateway}", new Dictionary<string, object?> { ["gateway"] = gateway }, body: body);

    /// <summary>POST /api/v1/gift-card-trading/webhooks/providers/{provider} · operationId: giftCardTrading_providerWebhook · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardTradingProviderWebhook(string provider, object? body) =>
        _client.Request("POST", "/api/v1/gift-card-trading/webhooks/providers/{provider}", new Dictionary<string, object?> { ["provider"] = provider }, body: body);

    /// <summary>POST /api/v1/gift-cards · operationId: giftCardPublicApi_issue · public endpoint (no bearer token required)</summary>
    public Task<object?> GiftCardPublicApiIssue(object? body) =>
        _client.Request("POST", "/api/v1/gift-cards", body: body);

    /// <summary>GET /api/v1/gift-cards/{id} · operationId: giftCardPublicApi_getCard · public endpoint (no bearer token required)</summary>
    public Task<object?> GiftCardPublicApiGetCard(string id) =>
        _client.Request("GET", "/api/v1/gift-cards/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>GET /api/v1/gift-cards/{id}/balance · operationId: giftCardPublicApi_balance · public endpoint (no bearer token required)</summary>
    public Task<object?> GiftCardPublicApiBalance(string id) =>
        _client.Request("GET", "/api/v1/gift-cards/{id}/balance", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>POST /api/v1/gift-cards/{id}/cancel · operationId: giftCardPublicApi_cancel · public endpoint (no bearer token required)</summary>
    public Task<object?> GiftCardPublicApiCancel(string id, object? body) =>
        _client.Request("POST", "/api/v1/gift-cards/{id}/cancel", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/gift-cards/admin/attempts · operationId: giftCardAdmin_listAttemptsAdmin · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardAdminListAttemptsAdmin() =>
        _client.Request("GET", "/api/v1/gift-cards/admin/attempts");

    /// <summary>GET /api/v1/gift-cards/admin/batches · operationId: giftCardAdmin_listBatches · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardAdminListBatches() =>
        _client.Request("GET", "/api/v1/gift-cards/admin/batches");

    /// <summary>POST /api/v1/gift-cards/admin/batches · operationId: giftCardAdmin_createBatch · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardAdminCreateBatch(object? body) =>
        _client.Request("POST", "/api/v1/gift-cards/admin/batches", body: body);

    /// <summary>POST /api/v1/gift-cards/admin/breakage/forecast · operationId: giftCardAdmin_forecastBreakage · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardAdminForecastBreakage(object? body) =>
        _client.Request("POST", "/api/v1/gift-cards/admin/breakage/forecast", body: body);

    /// <summary>GET /api/v1/gift-cards/admin/breakage/forecasts · operationId: giftCardAdmin_listBreakageForecasts · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardAdminListBreakageForecasts() =>
        _client.Request("GET", "/api/v1/gift-cards/admin/breakage/forecasts");

    /// <summary>GET /api/v1/gift-cards/admin/cards · operationId: giftCardAdmin_listCards · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardAdminListCards() =>
        _client.Request("GET", "/api/v1/gift-cards/admin/cards");

    /// <summary>POST /api/v1/gift-cards/admin/cards/{id}/cancel · operationId: giftCardAdmin_cancelCard · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardAdminCancelCard(string id, object? body) =>
        _client.Request("POST", "/api/v1/gift-cards/admin/cards/{id}/cancel", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/gift-cards/admin/cards/{id}/lock · operationId: giftCardAdmin_lockCard · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardAdminLockCard(string id, object? body) =>
        _client.Request("POST", "/api/v1/gift-cards/admin/cards/{id}/lock", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/gift-cards/admin/cards/{id}/pin/reset · operationId: giftCardAdmin_resetCardPinAdmin · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardAdminResetCardPinAdmin(string id, object? body) =>
        _client.Request("POST", "/api/v1/gift-cards/admin/cards/{id}/pin/reset", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/gift-cards/admin/cards/{id}/pin/unlock · operationId: giftCardAdmin_unlockCardPinAdmin · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardAdminUnlockCardPinAdmin(string id, object? body) =>
        _client.Request("POST", "/api/v1/gift-cards/admin/cards/{id}/pin/unlock", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/gift-cards/admin/cards/{id}/unlock · operationId: giftCardAdmin_unlockCard · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardAdminUnlockCard(string id, object? body) =>
        _client.Request("POST", "/api/v1/gift-cards/admin/cards/{id}/unlock", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/gift-cards/admin/corporate-issuances · operationId: giftCardAdmin_listCorporateIssuances · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardAdminListCorporateIssuances() =>
        _client.Request("GET", "/api/v1/gift-cards/admin/corporate-issuances");

    /// <summary>POST /api/v1/gift-cards/admin/corporate-issuances · operationId: giftCardAdmin_requestCorporateIssuance · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardAdminRequestCorporateIssuance(object? body) =>
        _client.Request("POST", "/api/v1/gift-cards/admin/corporate-issuances", body: body);

    /// <summary>POST /api/v1/gift-cards/admin/corporate-issuances/{id}/approve · operationId: giftCardAdmin_approveCorporateIssuance · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardAdminApproveCorporateIssuance(string id, object? body) =>
        _client.Request("POST", "/api/v1/gift-cards/admin/corporate-issuances/{id}/approve", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/gift-cards/admin/corporate-issuances/{id}/reject · operationId: giftCardAdmin_rejectCorporateIssuance · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardAdminRejectCorporateIssuance(string id, object? body) =>
        _client.Request("POST", "/api/v1/gift-cards/admin/corporate-issuances/{id}/reject", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/gift-cards/admin/corporate-programs/{id}/kyc · operationId: giftCardAdmin_setProgramKyc · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardAdminSetProgramKyc(string id, object? body) =>
        _client.Request("POST", "/api/v1/gift-cards/admin/corporate-programs/{id}/kyc", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/gift-cards/admin/distributions · operationId: giftCardAdmin_listDistributions · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardAdminListDistributions() =>
        _client.Request("GET", "/api/v1/gift-cards/admin/distributions");

    /// <summary>POST /api/v1/gift-cards/admin/distributions/process · operationId: giftCardAdmin_processQueuedDistributions · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardAdminProcessQueuedDistributions(object? body) =>
        _client.Request("POST", "/api/v1/gift-cards/admin/distributions/process", body: body);

    /// <summary>POST /api/v1/gift-cards/admin/merchant-network/credentials/{onboardingId} · operationId: giftCardMerchantNetworkAdmin_issueCredentials · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardMerchantNetworkAdminIssueCredentials(string onboardingId, object? body) =>
        _client.Request("POST", "/api/v1/gift-cards/admin/merchant-network/credentials/{onboardingId}", new Dictionary<string, object?> { ["onboardingId"] = onboardingId }, body: body);

    /// <summary>GET /api/v1/gift-cards/admin/merchant-network/intents · operationId: giftCardMerchantNetworkAdmin_adminListIntents · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardMerchantNetworkAdminAdminListIntents() =>
        _client.Request("GET", "/api/v1/gift-cards/admin/merchant-network/intents");

    /// <summary>GET /api/v1/gift-cards/admin/merchant-network/ledger · operationId: giftCardMerchantNetworkAdmin_adminListLedger · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardMerchantNetworkAdminAdminListLedger() =>
        _client.Request("GET", "/api/v1/gift-cards/admin/merchant-network/ledger");

    /// <summary>GET /api/v1/gift-cards/admin/merchant-network/payments · operationId: giftCardMerchantNetworkAdmin_adminListPayments · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardMerchantNetworkAdminAdminListPayments() =>
        _client.Request("GET", "/api/v1/gift-cards/admin/merchant-network/payments");

    /// <summary>GET /api/v1/gift-cards/admin/merchant-network/reconcile · operationId: giftCardMerchantNetworkAdmin_reconcile · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardMerchantNetworkAdminReconcile() =>
        _client.Request("GET", "/api/v1/gift-cards/admin/merchant-network/reconcile");

    /// <summary>GET /api/v1/gift-cards/admin/merchant-network/refunds · operationId: giftCardMerchantNetworkAdmin_adminListRefunds · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardMerchantNetworkAdminAdminListRefunds() =>
        _client.Request("GET", "/api/v1/gift-cards/admin/merchant-network/refunds");

    /// <summary>GET /api/v1/gift-cards/admin/merchant-network/settlements · operationId: giftCardMerchantNetworkAdmin_adminListSettlements · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardMerchantNetworkAdminAdminListSettlements() =>
        _client.Request("GET", "/api/v1/gift-cards/admin/merchant-network/settlements");

    /// <summary>POST /api/v1/gift-cards/admin/merchant-network/settlements/{settlementId}/settle · operationId: giftCardMerchantNetworkAdmin_settleMerchantSettlement · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardMerchantNetworkAdminSettleMerchantSettlement(string settlementId, object? body) =>
        _client.Request("POST", "/api/v1/gift-cards/admin/merchant-network/settlements/{settlementId}/settle", new Dictionary<string, object?> { ["settlementId"] = settlementId }, body: body);

    /// <summary>GET /api/v1/gift-cards/admin/merchant-network/webhook-events · operationId: giftCardMerchantNetworkAdmin_adminListWebhookEvents · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardMerchantNetworkAdminAdminListWebhookEvents() =>
        _client.Request("GET", "/api/v1/gift-cards/admin/merchant-network/webhook-events");

    /// <summary>POST /api/v1/gift-cards/admin/merchant-network/webhooks/process · operationId: giftCardMerchantNetworkAdmin_processWebhookQueue · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardMerchantNetworkAdminProcessWebhookQueue(object? body) =>
        _client.Request("POST", "/api/v1/gift-cards/admin/merchant-network/webhooks/process", body: body);

    /// <summary>GET /api/v1/gift-cards/admin/policy · operationId: giftCardAdmin_getGiftCardPolicy · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardAdminGetGiftCardPolicy() =>
        _client.Request("GET", "/api/v1/gift-cards/admin/policy");

    /// <summary>POST /api/v1/gift-cards/admin/policy · operationId: giftCardAdmin_updateGiftCardPolicy · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardAdminUpdateGiftCardPolicy(object? body) =>
        _client.Request("POST", "/api/v1/gift-cards/admin/policy", body: body);

    /// <summary>GET /api/v1/gift-cards/admin/redemptions · operationId: giftCardAdmin_listRedemptions · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardAdminListRedemptions() =>
        _client.Request("GET", "/api/v1/gift-cards/admin/redemptions");

    /// <summary>GET /api/v1/gift-cards/admin/security-checks · operationId: giftCardAdmin_listSecurityChecks · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardAdminListSecurityChecks() =>
        _client.Request("GET", "/api/v1/gift-cards/admin/security-checks");

    /// <summary>GET /api/v1/gift-cards/admin/summary · operationId: giftCardAdmin_adminSummary · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardAdminAdminSummary() =>
        _client.Request("GET", "/api/v1/gift-cards/admin/summary");

    /// <summary>GET /api/v1/gift-cards/admin/templates · operationId: giftCardAdmin_listTemplates · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardAdminListTemplates() =>
        _client.Request("GET", "/api/v1/gift-cards/admin/templates");

    /// <summary>POST /api/v1/gift-cards/admin/templates · operationId: giftCardAdmin_createTemplate · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardAdminCreateTemplate(object? body) =>
        _client.Request("POST", "/api/v1/gift-cards/admin/templates", body: body);

    /// <summary>GET /api/v1/gift-cards/admin/transfers · operationId: giftCardAdmin_listTransfersAdmin · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardAdminListTransfersAdmin() =>
        _client.Request("GET", "/api/v1/gift-cards/admin/transfers");

    /// <summary>GET /api/v1/gift-cards/admin/wallet-redemptions · operationId: giftCardAdmin_listWalletRedemptionsAdmin · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardAdminListWalletRedemptionsAdmin() =>
        _client.Request("GET", "/api/v1/gift-cards/admin/wallet-redemptions");

    /// <summary>POST /api/v1/gift-cards/admin/wallet-redemptions/{id}/reverse · operationId: giftCardAdmin_reverseWalletRedemptionAdmin · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardAdminReverseWalletRedemptionAdmin(string id, object? body) =>
        _client.Request("POST", "/api/v1/gift-cards/admin/wallet-redemptions/{id}/reverse", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/gift-cards/admin/wallet-redemptions/reconcile · operationId: giftCardAdmin_reconcileWalletRedemptionsAdmin · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardAdminReconcileWalletRedemptionsAdmin() =>
        _client.Request("GET", "/api/v1/gift-cards/admin/wallet-redemptions/reconcile");

    /// <summary>POST /api/v1/gift-cards/ai-recommendations · operationId: giftCardPlatform_createAiRecommendation · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardPlatformCreateAiRecommendation(object? body) =>
        _client.Request("POST", "/api/v1/gift-cards/ai-recommendations", body: body);

    /// <summary>GET /api/v1/gift-cards/analytics · operationId: giftCardPlatform_listAnalytics · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardPlatformListAnalytics() =>
        _client.Request("GET", "/api/v1/gift-cards/analytics");

    /// <summary>POST /api/v1/gift-cards/analytics · operationId: giftCardPlatform_upsertAnalytics · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardPlatformUpsertAnalytics(object? body) =>
        _client.Request("POST", "/api/v1/gift-cards/analytics", body: body);

    /// <summary>GET /api/v1/gift-cards/batches · operationId: giftCardPlatform_listBatches · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardPlatformListBatches() =>
        _client.Request("GET", "/api/v1/gift-cards/batches");

    /// <summary>POST /api/v1/gift-cards/batches · operationId: giftCardPlatform_createBatch · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardPlatformCreateBatch(object? body) =>
        _client.Request("POST", "/api/v1/gift-cards/batches", body: body);

    /// <summary>GET /api/v1/gift-cards/cards · operationId: giftCardPlatform_listCards · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardPlatformListCards() =>
        _client.Request("GET", "/api/v1/gift-cards/cards");

    /// <summary>POST /api/v1/gift-cards/cards/{id}/activate · operationId: giftCardPlatform_activateCard · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardPlatformActivateCard(string id, object? body) =>
        _client.Request("POST", "/api/v1/gift-cards/cards/{id}/activate", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/gift-cards/cards/{id}/balance · operationId: giftCardPlatform_getCardBalance · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardPlatformGetCardBalance(string id) =>
        _client.Request("GET", "/api/v1/gift-cards/cards/{id}/balance", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>GET /api/v1/gift-cards/cards/{id}/barcode.png · operationId: giftCardPlatform_getCardBarcodePng · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardPlatformGetCardBarcodePng(string id) =>
        _client.Request("GET", "/api/v1/gift-cards/cards/{id}/barcode.png", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>POST /api/v1/gift-cards/cards/{id}/events · operationId: giftCardPlatform_addLifecycleEvent · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardPlatformAddLifecycleEvent(string id, object? body) =>
        _client.Request("POST", "/api/v1/gift-cards/cards/{id}/events", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/gift-cards/cards/{id}/info · operationId: giftCardPlatform_getCardInfo · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardPlatformGetCardInfo(string id) =>
        _client.Request("GET", "/api/v1/gift-cards/cards/{id}/info", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>POST /api/v1/gift-cards/cards/{id}/issue · operationId: giftCardPlatform_issueAndDeliver · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardPlatformIssueAndDeliver(string id, object? body) =>
        _client.Request("POST", "/api/v1/gift-cards/cards/{id}/issue", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/gift-cards/cards/{id}/pin · operationId: giftCardPlatform_setCardPin · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardPlatformSetCardPin(string id, object? body) =>
        _client.Request("POST", "/api/v1/gift-cards/cards/{id}/pin", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/gift-cards/cards/{id}/pin/change · operationId: giftCardPlatform_changeCardPin · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardPlatformChangeCardPin(string id, object? body) =>
        _client.Request("POST", "/api/v1/gift-cards/cards/{id}/pin/change", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/gift-cards/cards/{id}/qr.png · operationId: giftCardPlatform_getCardQrPng · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardPlatformGetCardQrPng(string id) =>
        _client.Request("GET", "/api/v1/gift-cards/cards/{id}/qr.png", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>POST /api/v1/gift-cards/cards/{id}/redeem-to-wallet · operationId: giftCardPlatform_redeemToWallet · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardPlatformRedeemToWallet(string id, object? body) =>
        _client.Request("POST", "/api/v1/gift-cards/cards/{id}/redeem-to-wallet", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/gift-cards/cards/{id}/reload · operationId: giftCardPlatform_reloadCard · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardPlatformReloadCard(string id, object? body) =>
        _client.Request("POST", "/api/v1/gift-cards/cards/{id}/reload", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/gift-cards/cards/{id}/reloads · operationId: giftCardPlatform_listReloads · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardPlatformListReloads(string id) =>
        _client.Request("GET", "/api/v1/gift-cards/cards/{id}/reloads", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>GET /api/v1/gift-cards/cards/{id}/transactions · operationId: giftCardPlatform_getCardTransactions · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardPlatformGetCardTransactions(string id) =>
        _client.Request("GET", "/api/v1/gift-cards/cards/{id}/transactions", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>POST /api/v1/gift-cards/cards/{id}/transfer · operationId: giftCardPlatform_transferGiftCard · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardPlatformTransferGiftCard(string id, object? body) =>
        _client.Request("POST", "/api/v1/gift-cards/cards/{id}/transfer", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/gift-cards/cards/scan · operationId: giftCardPlatform_resolveScannedCard · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardPlatformResolveScannedCard(object? body) =>
        _client.Request("POST", "/api/v1/gift-cards/cards/scan", body: body);

    /// <summary>GET /api/v1/gift-cards/corporate-programs · operationId: giftCardPlatform_listCorporatePrograms · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardPlatformListCorporatePrograms() =>
        _client.Request("GET", "/api/v1/gift-cards/corporate-programs");

    /// <summary>POST /api/v1/gift-cards/corporate-programs · operationId: giftCardPlatform_createCorporateProgram · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardPlatformCreateCorporateProgram(object? body) =>
        _client.Request("POST", "/api/v1/gift-cards/corporate-programs", body: body);

    /// <summary>POST /api/v1/gift-cards/distributions · operationId: giftCardPlatform_createDistribution · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardPlatformCreateDistribution(object? body) =>
        _client.Request("POST", "/api/v1/gift-cards/distributions", body: body);

    /// <summary>POST /api/v1/gift-cards/distributions/{id}/deliver · operationId: giftCardPlatform_deliverDistribution · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardPlatformDeliverDistribution(string id, object? body) =>
        _client.Request("POST", "/api/v1/gift-cards/distributions/{id}/deliver", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/gift-cards/distributions/process · operationId: giftCardPlatform_processQueuedDistributions · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardPlatformProcessQueuedDistributions(object? body) =>
        _client.Request("POST", "/api/v1/gift-cards/distributions/process", body: body);

    /// <summary>GET /api/v1/gift-cards/external-orders · operationId: giftCardPlatform_listExternalOrders · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardPlatformListExternalOrders() =>
        _client.Request("GET", "/api/v1/gift-cards/external-orders");

    /// <summary>POST /api/v1/gift-cards/external-orders · operationId: giftCardPlatform_createExternalOrder · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardPlatformCreateExternalOrder(object? body) =>
        _client.Request("POST", "/api/v1/gift-cards/external-orders", body: body);

    /// <summary>POST /api/v1/gift-cards/external-orders/{id}/settle · operationId: giftCardPlatform_settleExternalOrder · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardPlatformSettleExternalOrder(string id, object? body) =>
        _client.Request("POST", "/api/v1/gift-cards/external-orders/{id}/settle", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/gift-cards/listings · operationId: giftCardPlatform_listListings · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardPlatformListListings() =>
        _client.Request("GET", "/api/v1/gift-cards/listings");

    /// <summary>POST /api/v1/gift-cards/listings · operationId: giftCardPlatform_createListing · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardPlatformCreateListing(object? body) =>
        _client.Request("POST", "/api/v1/gift-cards/listings", body: body);

    /// <summary>GET /api/v1/gift-cards/mine · operationId: giftCardPlatform_listMyCards · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardPlatformListMyCards() =>
        _client.Request("GET", "/api/v1/gift-cards/mine");

    /// <summary>GET /api/v1/gift-cards/onboardings · operationId: giftCardPlatform_listOnboardings · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardPlatformListOnboardings() =>
        _client.Request("GET", "/api/v1/gift-cards/onboardings");

    /// <summary>POST /api/v1/gift-cards/onboardings · operationId: giftCardPlatform_createOnboarding · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardPlatformCreateOnboarding(object? body) =>
        _client.Request("POST", "/api/v1/gift-cards/onboardings", body: body);

    /// <summary>PATCH /api/v1/gift-cards/onboardings/{id}/status · operationId: giftCardPlatform_updateOnboarding · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardPlatformUpdateOnboarding(string id, object? body) =>
        _client.Request("PATCH", "/api/v1/gift-cards/onboardings/{id}/status", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/gift-cards/payments/{intentId} · operationId: giftCardMerchantPayments_getPaymentStatus · public endpoint (no bearer token required)</summary>
    public Task<object?> GiftCardMerchantPaymentsGetPaymentStatus(string intentId) =>
        _client.Request("GET", "/api/v1/gift-cards/payments/{intentId}", new Dictionary<string, object?> { ["intentId"] = intentId });

    /// <summary>POST /api/v1/gift-cards/payments/{intentId}/capture · operationId: giftCardMerchantPayments_capturePayment · public endpoint (no bearer token required)</summary>
    public Task<object?> GiftCardMerchantPaymentsCapturePayment(string intentId, object? body) =>
        _client.Request("POST", "/api/v1/gift-cards/payments/{intentId}/capture", new Dictionary<string, object?> { ["intentId"] = intentId }, body: body);

    /// <summary>POST /api/v1/gift-cards/payments/{intentId}/void · operationId: giftCardMerchantPayments_voidAuthorization · public endpoint (no bearer token required)</summary>
    public Task<object?> GiftCardMerchantPaymentsVoidAuthorization(string intentId, object? body) =>
        _client.Request("POST", "/api/v1/gift-cards/payments/{intentId}/void", new Dictionary<string, object?> { ["intentId"] = intentId }, body: body);

    /// <summary>POST /api/v1/gift-cards/payments/authorize · operationId: giftCardMerchantPayments_authorizePayment · public endpoint (no bearer token required)</summary>
    public Task<object?> GiftCardMerchantPaymentsAuthorizePayment(object? body) =>
        _client.Request("POST", "/api/v1/gift-cards/payments/authorize", body: body);

    /// <summary>GET /api/v1/gift-cards/payments/intents · operationId: giftCardMerchantPayments_listMyIntents · public endpoint (no bearer token required)</summary>
    public Task<object?> GiftCardMerchantPaymentsListMyIntents() =>
        _client.Request("GET", "/api/v1/gift-cards/payments/intents");

    /// <summary>POST /api/v1/gift-cards/payments/intents · operationId: giftCardMerchantPayments_createIntent · public endpoint (no bearer token required)</summary>
    public Task<object?> GiftCardMerchantPaymentsCreateIntent(object? body) =>
        _client.Request("POST", "/api/v1/gift-cards/payments/intents", body: body);

    /// <summary>GET /api/v1/gift-cards/payments/payments · operationId: giftCardMerchantPayments_listMyPayments · public endpoint (no bearer token required)</summary>
    public Task<object?> GiftCardMerchantPaymentsListMyPayments() =>
        _client.Request("GET", "/api/v1/gift-cards/payments/payments");

    /// <summary>POST /api/v1/gift-cards/payments/payments/{paymentId}/refund · operationId: giftCardMerchantPayments_refundPayment · public endpoint (no bearer token required)</summary>
    public Task<object?> GiftCardMerchantPaymentsRefundPayment(string paymentId, object? body) =>
        _client.Request("POST", "/api/v1/gift-cards/payments/payments/{paymentId}/refund", new Dictionary<string, object?> { ["paymentId"] = paymentId }, body: body);

    /// <summary>GET /api/v1/gift-cards/payments/webhook-events · operationId: giftCardMerchantPayments_listMyWebhookEvents · public endpoint (no bearer token required)</summary>
    public Task<object?> GiftCardMerchantPaymentsListMyWebhookEvents() =>
        _client.Request("GET", "/api/v1/gift-cards/payments/webhook-events");

    /// <summary>GET /api/v1/gift-cards/policy · operationId: giftCardPlatform_getGiftCardPolicy · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardPlatformGetGiftCardPolicy() =>
        _client.Request("GET", "/api/v1/gift-cards/policy");

    /// <summary>GET /api/v1/gift-cards/providers · operationId: giftCardPlatform_listProviders · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardPlatformListProviders() =>
        _client.Request("GET", "/api/v1/gift-cards/providers");

    /// <summary>POST /api/v1/gift-cards/providers · operationId: giftCardPlatform_registerProvider · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardPlatformRegisterProvider(object? body) =>
        _client.Request("POST", "/api/v1/gift-cards/providers", body: body);

    /// <summary>POST /api/v1/gift-cards/redeem · operationId: giftCardPublicApi_redeem · public endpoint (no bearer token required)</summary>
    public Task<object?> GiftCardPublicApiRedeem(object? body) =>
        _client.Request("POST", "/api/v1/gift-cards/redeem", body: body);

    /// <summary>POST /api/v1/gift-cards/redemptions · operationId: giftCardPlatform_redeem · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardPlatformRedeem(object? body) =>
        _client.Request("POST", "/api/v1/gift-cards/redemptions", body: body);

    /// <summary>POST /api/v1/gift-cards/redemptions/{reference}/reverse · operationId: giftCardPublicApi_reverse · public endpoint (no bearer token required)</summary>
    public Task<object?> GiftCardPublicApiReverse(string reference, object? body) =>
        _client.Request("POST", "/api/v1/gift-cards/redemptions/{reference}/reverse", new Dictionary<string, object?> { ["reference"] = reference }, body: body);

    /// <summary>POST /api/v1/gift-cards/sandbox/test-cards · operationId: giftCardPublicApi_sandboxTestCards · public endpoint (no bearer token required)</summary>
    public Task<object?> GiftCardPublicApiSandboxTestCards(object? body) =>
        _client.Request("POST", "/api/v1/gift-cards/sandbox/test-cards", body: body);

    /// <summary>POST /api/v1/gift-cards/security-checks · operationId: giftCardPlatform_runSecurityCheck · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardPlatformRunSecurityCheck(object? body) =>
        _client.Request("POST", "/api/v1/gift-cards/security-checks", body: body);

    /// <summary>GET /api/v1/gift-cards/store/admin/cards · operationId: giftCardStore_adminCards · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardStoreAdminCards() =>
        _client.Request("GET", "/api/v1/gift-cards/store/admin/cards");

    /// <summary>GET /api/v1/gift-cards/store/admin/cards/{id} · operationId: giftCardStore_adminCardDetail · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardStoreAdminCardDetail(string id) =>
        _client.Request("GET", "/api/v1/gift-cards/store/admin/cards/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>POST /api/v1/gift-cards/store/admin/cards/{id}/cancel · operationId: giftCardStore_adminCancel · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardStoreAdminCancel(string id, object? body) =>
        _client.Request("POST", "/api/v1/gift-cards/store/admin/cards/{id}/cancel", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/gift-cards/store/admin/cards/{id}/reveal · operationId: giftCardStore_adminReveal · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardStoreAdminReveal(string id, object? body) =>
        _client.Request("POST", "/api/v1/gift-cards/store/admin/cards/{id}/reveal", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/gift-cards/store/admin/cards/{id}/suspend · operationId: giftCardStore_adminSuspend · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardStoreAdminSuspend(string id, object? body) =>
        _client.Request("POST", "/api/v1/gift-cards/store/admin/cards/{id}/suspend", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/gift-cards/store/admin/cards/{id}/unsuspend · operationId: giftCardStore_adminUnsuspend · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardStoreAdminUnsuspend(string id, object? body) =>
        _client.Request("POST", "/api/v1/gift-cards/store/admin/cards/{id}/unsuspend", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/gift-cards/store/admin/catalogue · operationId: giftCardStore_adminCatalogue · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardStoreAdminCatalogue() =>
        _client.Request("GET", "/api/v1/gift-cards/store/admin/catalogue");

    /// <summary>POST /api/v1/gift-cards/store/admin/catalogue/seed · operationId: giftCardStore_adminSeedCatalogue · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardStoreAdminSeedCatalogue(object? body) =>
        _client.Request("POST", "/api/v1/gift-cards/store/admin/catalogue/seed", body: body);

    /// <summary>POST /api/v1/gift-cards/store/admin/denominations · operationId: giftCardStore_adminCreateDenomination · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardStoreAdminCreateDenomination(object? body) =>
        _client.Request("POST", "/api/v1/gift-cards/store/admin/denominations", body: body);

    /// <summary>PATCH /api/v1/gift-cards/store/admin/denominations/{id} · operationId: giftCardStore_adminUpdateDenomination · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardStoreAdminUpdateDenomination(string id, object? body) =>
        _client.Request("PATCH", "/api/v1/gift-cards/store/admin/denominations/{id}", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/gift-cards/store/admin/denominations/refresh · operationId: giftCardStore_adminRefreshDenominationLadders · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardStoreAdminRefreshDenominationLadders(object? body) =>
        _client.Request("POST", "/api/v1/gift-cards/store/admin/denominations/refresh", body: body);

    /// <summary>GET /api/v1/gift-cards/store/admin/design · operationId: giftCardStore_adminGetDesign · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardStoreAdminGetDesign() =>
        _client.Request("GET", "/api/v1/gift-cards/store/admin/design");

    /// <summary>PUT /api/v1/gift-cards/store/admin/design · operationId: giftCardStore_adminUpdateDesign · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardStoreAdminUpdateDesign(object? body) =>
        _client.Request("PUT", "/api/v1/gift-cards/store/admin/design", body: body);

    /// <summary>GET /api/v1/gift-cards/store/admin/fx · operationId: giftCardStore_adminFxStatus · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardStoreAdminFxStatus() =>
        _client.Request("GET", "/api/v1/gift-cards/store/admin/fx");

    /// <summary>PUT /api/v1/gift-cards/store/admin/fx · operationId: giftCardStore_adminUpdateFxConfig · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardStoreAdminUpdateFxConfig(object? body) =>
        _client.Request("PUT", "/api/v1/gift-cards/store/admin/fx", body: body);

    /// <summary>POST /api/v1/gift-cards/store/admin/fx-policies · operationId: giftCardStore_adminUpsertFxPolicy · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardStoreAdminUpsertFxPolicy(object? body) =>
        _client.Request("POST", "/api/v1/gift-cards/store/admin/fx-policies", body: body);

    /// <summary>POST /api/v1/gift-cards/store/admin/fx/refresh · operationId: giftCardStore_adminRefreshFxRates · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardStoreAdminRefreshFxRates(object? body) =>
        _client.Request("POST", "/api/v1/gift-cards/store/admin/fx/refresh", body: body);

    /// <summary>GET /api/v1/gift-cards/store/admin/orders · operationId: giftCardStore_adminOrders · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardStoreAdminOrders() =>
        _client.Request("GET", "/api/v1/gift-cards/store/admin/orders");

    /// <summary>POST /api/v1/gift-cards/store/admin/regions · operationId: giftCardStore_adminUpsertRegion · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardStoreAdminUpsertRegion(object? body) =>
        _client.Request("POST", "/api/v1/gift-cards/store/admin/regions", body: body);

    /// <summary>GET /api/v1/gift-cards/store/cards/{id} · operationId: giftCardStore_cardPackage · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardStoreCardPackage(string id) =>
        _client.Request("GET", "/api/v1/gift-cards/store/cards/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>GET /api/v1/gift-cards/store/cards/{id}/back.png · operationId: giftCardStore_cardBackPng · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardStoreCardBackPng(string id) =>
        _client.Request("GET", "/api/v1/gift-cards/store/cards/{id}/back.png", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>GET /api/v1/gift-cards/store/cards/{id}/barcode.png · operationId: giftCardStore_cardBarcodePng · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardStoreCardBarcodePng(string id) =>
        _client.Request("GET", "/api/v1/gift-cards/store/cards/{id}/barcode.png", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>GET /api/v1/gift-cards/store/cards/{id}/front.png · operationId: giftCardStore_cardFrontPng · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardStoreCardFrontPng(string id) =>
        _client.Request("GET", "/api/v1/gift-cards/store/cards/{id}/front.png", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>GET /api/v1/gift-cards/store/cards/{id}/qr.png · operationId: giftCardStore_cardQrPng · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardStoreCardQrPng(string id) =>
        _client.Request("GET", "/api/v1/gift-cards/store/cards/{id}/qr.png", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>POST /api/v1/gift-cards/store/cards/{id}/redeem-to-wallet · operationId: giftCardStore_redeemToWallet · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardStoreRedeemToWallet(string id, object? body) =>
        _client.Request("POST", "/api/v1/gift-cards/store/cards/{id}/redeem-to-wallet", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/gift-cards/store/cards/{id}/reveal · operationId: giftCardStore_revealCardCredentials · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardStoreRevealCardCredentials(string id, object? body) =>
        _client.Request("POST", "/api/v1/gift-cards/store/cards/{id}/reveal", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/gift-cards/store/catalogue · operationId: giftCardStore_getCatalogue · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardStoreGetCatalogue() =>
        _client.Request("GET", "/api/v1/gift-cards/store/catalogue");

    /// <summary>POST /api/v1/gift-cards/store/claim · operationId: giftCardStore_claim · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardStoreClaim(object? body) =>
        _client.Request("POST", "/api/v1/gift-cards/store/claim", body: body);

    /// <summary>GET /api/v1/gift-cards/store/designs/{id}/back.png · operationId: giftCardStore_getDesignPreviewBack · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardStoreGetDesignPreviewBack(string id) =>
        _client.Request("GET", "/api/v1/gift-cards/store/designs/{id}/back.png", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>GET /api/v1/gift-cards/store/designs/{id}/front.png · operationId: giftCardStore_getDesignPreviewFront · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardStoreGetDesignPreviewFront(string id) =>
        _client.Request("GET", "/api/v1/gift-cards/store/designs/{id}/front.png", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>GET /api/v1/gift-cards/store/mine · operationId: giftCardStore_myCards · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardStoreMyCards() =>
        _client.Request("GET", "/api/v1/gift-cards/store/mine");

    /// <summary>GET /api/v1/gift-cards/store/orders/{orderId} · operationId: giftCardStore_purchaseByOrder · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardStorePurchaseByOrder(string orderId) =>
        _client.Request("GET", "/api/v1/gift-cards/store/orders/{orderId}", new Dictionary<string, object?> { ["orderId"] = orderId });

    /// <summary>GET /api/v1/gift-cards/store/orders/{orderId}/receipt · operationId: giftCardStore_orderReceipt · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardStoreOrderReceipt(string orderId) =>
        _client.Request("GET", "/api/v1/gift-cards/store/orders/{orderId}/receipt", new Dictionary<string, object?> { ["orderId"] = orderId });

    /// <summary>POST /api/v1/gift-cards/store/purchase · operationId: giftCardStore_purchase · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardStorePurchase(object? body) =>
        _client.Request("POST", "/api/v1/gift-cards/store/purchase", body: body);

    /// <summary>POST /api/v1/gift-cards/store/quote · operationId: giftCardStore_quote · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardStoreQuote(object? body) =>
        _client.Request("POST", "/api/v1/gift-cards/store/quote", body: body);

    /// <summary>POST /api/v1/gift-cards/store/redeem-code-to-wallet · operationId: giftCardStore_redeemCodeToWallet · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardStoreRedeemCodeToWallet(object? body) =>
        _client.Request("POST", "/api/v1/gift-cards/store/redeem-code-to-wallet", body: body);

    /// <summary>GET /api/v1/gift-cards/store/themes · operationId: giftCardStore_getThemeLibrary · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardStoreGetThemeLibrary() =>
        _client.Request("GET", "/api/v1/gift-cards/store/themes");

    /// <summary>POST /api/v1/gift-cards/store/verify · operationId: giftCardStore_verifyCardByReferencePost · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardStoreVerifyCardByReferencePost(object? body) =>
        _client.Request("POST", "/api/v1/gift-cards/store/verify", body: body);

    /// <summary>GET /api/v1/gift-cards/store/verify/{reference} · operationId: giftCardStore_verifyCard · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardStoreVerifyCard(string reference) =>
        _client.Request("GET", "/api/v1/gift-cards/store/verify/{reference}", new Dictionary<string, object?> { ["reference"] = reference });

    /// <summary>POST /api/v1/gift-cards/store/webhooks/payment · operationId: giftCardStore_webhook · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardStoreWebhook(object? body) =>
        _client.Request("POST", "/api/v1/gift-cards/store/webhooks/payment", body: body);

    /// <summary>GET /api/v1/gift-cards/templates · operationId: giftCardPlatform_listTemplates · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardPlatformListTemplates() =>
        _client.Request("GET", "/api/v1/gift-cards/templates");

    /// <summary>POST /api/v1/gift-cards/templates · operationId: giftCardPlatform_createTemplate · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardPlatformCreateTemplate(object? body) =>
        _client.Request("POST", "/api/v1/gift-cards/templates", body: body);

    /// <summary>GET /api/v1/gift-cards/transactions · operationId: giftCardPublicApi_transactions · public endpoint (no bearer token required)</summary>
    public Task<object?> GiftCardPublicApiTransactions() =>
        _client.Request("GET", "/api/v1/gift-cards/transactions");

    /// <summary>POST /api/v1/gift-cards/transfers/{id}/accept · operationId: giftCardPlatform_acceptTransfer · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardPlatformAcceptTransfer(string id, object? body) =>
        _client.Request("POST", "/api/v1/gift-cards/transfers/{id}/accept", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/gift-cards/transfers/{id}/decline · operationId: giftCardPlatform_declineTransfer · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardPlatformDeclineTransfer(string id, object? body) =>
        _client.Request("POST", "/api/v1/gift-cards/transfers/{id}/decline", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/gift-cards/transfers/mine · operationId: giftCardPlatform_listMyTransfers · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GiftCardPlatformListMyTransfers() =>
        _client.Request("GET", "/api/v1/gift-cards/transfers/mine");

    /// <summary>POST /api/v1/gift-cards/validate · operationId: giftCardPublicApi_validateCard · public endpoint (no bearer token required)</summary>
    public Task<object?> GiftCardPublicApiValidateCard(object? body) =>
        _client.Request("POST", "/api/v1/gift-cards/validate", body: body);

    /// <summary>GET /api/v1/global-readiness/scores · operationId: globalReadiness_listScores · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GlobalReadinessListScores() =>
        _client.Request("GET", "/api/v1/global-readiness/scores");

    /// <summary>POST /api/v1/global-readiness/scores · operationId: globalReadiness_upsertScore · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GlobalReadinessUpsertScore(object? body) =>
        _client.Request("POST", "/api/v1/global-readiness/scores", body: body);

    /// <summary>GET /api/v1/governance-charter/bodies · operationId: governanceCharter_listBodies · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GovernanceCharterListBodies() =>
        _client.Request("GET", "/api/v1/governance-charter/bodies");

    /// <summary>POST /api/v1/governance-charter/bodies · operationId: governanceCharter_createBody · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GovernanceCharterCreateBody(object? body) =>
        _client.Request("POST", "/api/v1/governance-charter/bodies", body: body);

    /// <summary>GET /api/v1/governance-charter/bodies/{bodyId}/members · operationId: governanceCharter_listMembers · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GovernanceCharterListMembers(string bodyId) =>
        _client.Request("GET", "/api/v1/governance-charter/bodies/{bodyId}/members", new Dictionary<string, object?> { ["bodyId"] = bodyId });

    /// <summary>POST /api/v1/governance-charter/members · operationId: governanceCharter_addMember · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GovernanceCharterAddMember(object? body) =>
        _client.Request("POST", "/api/v1/governance-charter/members", body: body);

    /// <summary>GET /api/v1/governance-repository/checklists · operationId: governanceRepository_listChecklists · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GovernanceRepositoryListChecklists() =>
        _client.Request("GET", "/api/v1/governance-repository/checklists");

    /// <summary>POST /api/v1/governance-repository/checklists · operationId: governanceRepository_createChecklist · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GovernanceRepositoryCreateChecklist(object? body) =>
        _client.Request("POST", "/api/v1/governance-repository/checklists", body: body);

    /// <summary>GET /api/v1/governance-repository/metadata-schemas · operationId: governanceRepository_listSchemas · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GovernanceRepositoryListSchemas() =>
        _client.Request("GET", "/api/v1/governance-repository/metadata-schemas");

    /// <summary>POST /api/v1/governance-repository/metadata-schemas · operationId: governanceRepository_createSchema · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GovernanceRepositoryCreateSchema(object? body) =>
        _client.Request("POST", "/api/v1/governance-repository/metadata-schemas", body: body);

    /// <summary>GET /api/v1/governance-repository/policies · operationId: governanceRepository_listPolicies · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GovernanceRepositoryListPolicies() =>
        _client.Request("GET", "/api/v1/governance-repository/policies");

    /// <summary>POST /api/v1/governance-repository/policies · operationId: governanceRepository_createPolicy · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GovernanceRepositoryCreatePolicy(object? body) =>
        _client.Request("POST", "/api/v1/governance-repository/policies", body: body);

    /// <summary>GET /api/v1/governance-repository/risks · operationId: governanceRepository_listRisks · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GovernanceRepositoryListRisks() =>
        _client.Request("GET", "/api/v1/governance-repository/risks");

    /// <summary>POST /api/v1/governance-repository/risks · operationId: governanceRepository_createRisk · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GovernanceRepositoryCreateRisk(object? body) =>
        _client.Request("POST", "/api/v1/governance-repository/risks", body: body);

    /// <summary>GET /api/v1/governance-repository/sops · operationId: governanceRepository_listSops · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GovernanceRepositoryListSops() =>
        _client.Request("GET", "/api/v1/governance-repository/sops");

    /// <summary>POST /api/v1/governance-repository/sops · operationId: governanceRepository_createSop · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GovernanceRepositoryCreateSop(object? body) =>
        _client.Request("POST", "/api/v1/governance-repository/sops", body: body);

    /// <summary>GET /api/v1/governance-repository/technology-radar · operationId: governanceRepository_listRadar · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GovernanceRepositoryListRadar() =>
        _client.Request("GET", "/api/v1/governance-repository/technology-radar");

    /// <summary>POST /api/v1/governance-repository/technology-radar · operationId: governanceRepository_addRadar · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GovernanceRepositoryAddRadar(object? body) =>
        _client.Request("POST", "/api/v1/governance-repository/technology-radar", body: body);

    /// <summary>GET /api/v1/government-services/agencies · operationId: governmentCatalogue_get_agencies · public endpoint (no bearer token required)</summary>
    public Task<object?> GovernmentCatalogueGetAgencies() =>
        _client.Request("GET", "/api/v1/government-services/agencies");

    /// <summary>GET /api/v1/government-services/categories · operationId: governmentCatalogue_get_categories · public endpoint (no bearer token required)</summary>
    public Task<object?> GovernmentCatalogueGetCategories() =>
        _client.Request("GET", "/api/v1/government-services/categories");

    /// <summary>POST /api/v1/government-services/notifications/{provider} · operationId: governmentCatalogue_post_notifications_provider · public endpoint (no bearer token required)</summary>
    public Task<object?> GovernmentCataloguePostNotificationsProvider(string provider, object? body) =>
        _client.Request("POST", "/api/v1/government-services/notifications/{provider}", new Dictionary<string, object?> { ["provider"] = provider }, body: body);

    /// <summary>GET /api/v1/government-services/payments · operationId: governmentCatalogue_get_payments · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GovernmentCatalogueGetPayments() =>
        _client.Request("GET", "/api/v1/government-services/payments");

    /// <summary>GET /api/v1/government-services/payments/{id} · operationId: governmentCatalogue_get_payments_id · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GovernmentCatalogueGetPaymentsId(string id) =>
        _client.Request("GET", "/api/v1/government-services/payments/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>GET /api/v1/government-services/payments/{id}/verifications · operationId: governmentCatalogue_get_payments_id_verifications · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GovernmentCatalogueGetPaymentsIdVerifications(string id) =>
        _client.Request("GET", "/api/v1/government-services/payments/{id}/verifications", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>POST /api/v1/government-services/payments/{id}/verify · operationId: governmentCatalogue_post_payments_id_verify · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GovernmentCataloguePostPaymentsIdVerify(string id, object? body) =>
        _client.Request("POST", "/api/v1/government-services/payments/{id}/verify", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/government-services/payments/initiate · operationId: governmentCatalogue_post_payments_initiate · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GovernmentCataloguePostPaymentsInitiate(object? body) =>
        _client.Request("POST", "/api/v1/government-services/payments/initiate", body: body);

    /// <summary>GET /api/v1/government-services/provider/readiness · operationId: governmentProvider_get_readiness · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GovernmentProviderGetReadiness() =>
        _client.Request("GET", "/api/v1/government-services/provider/readiness");

    /// <summary>POST /api/v1/government-services/provider/sync · operationId: governmentProvider_post_sync · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GovernmentProviderPostSync(object? body) =>
        _client.Request("POST", "/api/v1/government-services/provider/sync", body: body);

    /// <summary>GET /api/v1/government-services/services · operationId: governmentCatalogue_get_services · public endpoint (no bearer token required)</summary>
    public Task<object?> GovernmentCatalogueGetServices() =>
        _client.Request("GET", "/api/v1/government-services/services");

    /// <summary>GET /api/v1/government-services/services/{id} · operationId: governmentCatalogue_get_services_id · public endpoint (no bearer token required)</summary>
    public Task<object?> GovernmentCatalogueGetServicesId(string id) =>
        _client.Request("GET", "/api/v1/government-services/services/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>POST /api/v1/government/procurement · operationId: governmentEdition_createProcurement · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GovernmentEditionCreateProcurement(object? body) =>
        _client.Request("POST", "/api/v1/government/procurement", body: body);

    /// <summary>POST /api/v1/government/public-tenders · operationId: governmentEdition_createPublicTender · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> GovernmentEditionCreatePublicTender(object? body) =>
        _client.Request("POST", "/api/v1/government/public-tenders", body: body);

    /// <summary>GET /api/v1/i18n/translation-jobs · operationId: i18nPlatform_listJobs · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> I18nPlatformListJobs() =>
        _client.Request("GET", "/api/v1/i18n/translation-jobs");

    /// <summary>POST /api/v1/i18n/translation-jobs · operationId: i18nPlatform_createJob · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> I18nPlatformCreateJob(object? body) =>
        _client.Request("POST", "/api/v1/i18n/translation-jobs", body: body);

    /// <summary>GET /api/v1/i18n/translation-memories · operationId: i18nPlatform_listMemories · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> I18nPlatformListMemories() =>
        _client.Request("GET", "/api/v1/i18n/translation-memories");

    /// <summary>POST /api/v1/i18n/translation-memories · operationId: i18nPlatform_storeMemory · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> I18nPlatformStoreMemory(object? body) =>
        _client.Request("POST", "/api/v1/i18n/translation-memories", body: body);

    /// <summary>GET /api/v1/identity-verification/attempts · operationId: identityVerification_listAttempts · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> IdentityVerificationListAttempts() =>
        _client.Request("GET", "/api/v1/identity-verification/attempts");

    /// <summary>POST /api/v1/identity-verification/attempts · operationId: identityVerification_createAttempt · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> IdentityVerificationCreateAttempt(object? body) =>
        _client.Request("POST", "/api/v1/identity-verification/attempts", body: body);

    /// <summary>POST /api/v1/identity-verification/documents · operationId: identityVerification_attachDocument · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> IdentityVerificationAttachDocument(object? body) =>
        _client.Request("POST", "/api/v1/identity-verification/documents", body: body);

    /// <summary>GET /api/v1/identity-verification/providers · operationId: identityVerification_listProviders · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> IdentityVerificationListProviders() =>
        _client.Request("GET", "/api/v1/identity-verification/providers");

    /// <summary>POST /api/v1/identity-verification/providers · operationId: identityVerification_registerProvider · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> IdentityVerificationRegisterProvider(object? body) =>
        _client.Request("POST", "/api/v1/identity-verification/providers", body: body);

    /// <summary>POST /api/v1/innovation-lab/betas · operationId: innovationLab_createBeta · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> InnovationLabCreateBeta(object? body) =>
        _client.Request("POST", "/api/v1/innovation-lab/betas", body: body);

    /// <summary>POST /api/v1/innovation-lab/betas/{id}/join · operationId: innovationLab_joinBeta · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> InnovationLabJoinBeta(string id, object? body) =>
        _client.Request("POST", "/api/v1/innovation-lab/betas/{id}/join", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/innovation-lab/projects · operationId: innovationLab_listProjects · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> InnovationLabListProjects() =>
        _client.Request("GET", "/api/v1/innovation-lab/projects");

    /// <summary>POST /api/v1/innovation-lab/projects · operationId: innovationLab_createProject · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> InnovationLabCreateProject(object? body) =>
        _client.Request("POST", "/api/v1/innovation-lab/projects", body: body);

    /// <summary>POST /api/v1/innovation-lab/projects/{id}/stage · operationId: innovationLab_advanceStage · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> InnovationLabAdvanceStage(string id, object? body) =>
        _client.Request("POST", "/api/v1/innovation-lab/projects/{id}/stage", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/installments/{productId}/plans · operationId: installment_createPlan · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> InstallmentCreatePlan(string productId, object? body) =>
        _client.Request("POST", "/api/v1/installments/{productId}/plans", new Dictionary<string, object?> { ["productId"] = productId }, body: body);

    /// <summary>GET /api/v1/installments/my/plans · operationId: installment_listPlans · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> InstallmentListPlans() =>
        _client.Request("GET", "/api/v1/installments/my/plans");

    /// <summary>POST /api/v1/installments/plans/{planId}/payoff · operationId: installment_payoff · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> InstallmentPayoff(string planId, object? body) =>
        _client.Request("POST", "/api/v1/installments/plans/{planId}/payoff", new Dictionary<string, object?> { ["planId"] = planId }, body: body);

    /// <summary>POST /api/v1/installments/schedules/{scheduleId}/pay · operationId: installment_pay · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> InstallmentPay(string scheduleId, object? body) =>
        _client.Request("POST", "/api/v1/installments/schedules/{scheduleId}/pay", new Dictionary<string, object?> { ["scheduleId"] = scheduleId }, body: body);

    /// <summary>POST /api/v1/integration-gateway/adrs · operationId: integrationGateway_createAdr · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> IntegrationGatewayCreateAdr(object? body) =>
        _client.Request("POST", "/api/v1/integration-gateway/adrs", body: body);

    /// <summary>POST /api/v1/integration-gateway/gateways · operationId: integrationGateway_createGateway · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> IntegrationGatewayCreateGateway(object? body) =>
        _client.Request("POST", "/api/v1/integration-gateway/gateways", body: body);

    /// <summary>GET /api/v1/integration-marketplace/connectors · operationId: integrationMarketplace_listConnectors · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> IntegrationMarketplaceListConnectors() =>
        _client.Request("GET", "/api/v1/integration-marketplace/connectors");

    /// <summary>POST /api/v1/integration-marketplace/connectors · operationId: integrationMarketplace_registerConnector · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> IntegrationMarketplaceRegisterConnector(object? body) =>
        _client.Request("POST", "/api/v1/integration-marketplace/connectors", body: body);

    /// <summary>GET /api/v1/integration-marketplace/installations · operationId: integrationMarketplace_listInstallations · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> IntegrationMarketplaceListInstallations() =>
        _client.Request("GET", "/api/v1/integration-marketplace/installations");

    /// <summary>POST /api/v1/integration-marketplace/installations · operationId: integrationMarketplace_installConnector · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> IntegrationMarketplaceInstallConnector(object? body) =>
        _client.Request("POST", "/api/v1/integration-marketplace/installations", body: body);

    /// <summary>POST /api/v1/integrations/telegram/account/link · operationId: telegram_completeAccountLink · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> TelegramCompleteAccountLink(object? body) =>
        _client.Request("POST", "/api/v1/integrations/telegram/account/link", body: body);

    /// <summary>GET /api/v1/integrations/telegram/admin/analytics · operationId: telegram_analytics · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> TelegramAnalytics() =>
        _client.Request("GET", "/api/v1/integrations/telegram/admin/analytics");

    /// <summary>GET /api/v1/integrations/telegram/admin/config · operationId: telegram_getConfig · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> TelegramGetConfig() =>
        _client.Request("GET", "/api/v1/integrations/telegram/admin/config");

    /// <summary>POST /api/v1/integrations/telegram/admin/config · operationId: telegram_updateConfig · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> TelegramUpdateConfig(object? body) =>
        _client.Request("POST", "/api/v1/integrations/telegram/admin/config", body: body);

    /// <summary>POST /api/v1/integrations/telegram/admin/disconnect · operationId: telegram_disconnect · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> TelegramDisconnect(object? body) =>
        _client.Request("POST", "/api/v1/integrations/telegram/admin/disconnect", body: body);

    /// <summary>GET /api/v1/integrations/telegram/admin/health · operationId: telegram_health · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> TelegramHealth() =>
        _client.Request("GET", "/api/v1/integrations/telegram/admin/health");

    /// <summary>POST /api/v1/integrations/telegram/admin/set-webhook · operationId: telegram_setWebhook · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> TelegramSetWebhook(object? body) =>
        _client.Request("POST", "/api/v1/integrations/telegram/admin/set-webhook", body: body);

    /// <summary>POST /api/v1/integrations/telegram/admin/test-connection · operationId: telegram_testConnection · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> TelegramTestConnection(object? body) =>
        _client.Request("POST", "/api/v1/integrations/telegram/admin/test-connection", body: body);

    /// <summary>GET /api/v1/integrations/telegram/admin/usage · operationId: telegram_usage · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> TelegramUsage() =>
        _client.Request("GET", "/api/v1/integrations/telegram/admin/usage");

    /// <summary>POST /api/v1/integrations/telegram/checkout/resume · operationId: telegram_resumeCheckout · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> TelegramResumeCheckout(object? body) =>
        _client.Request("POST", "/api/v1/integrations/telegram/checkout/resume", body: body);

    /// <summary>POST /api/v1/integrations/telegram/mini-app/session · operationId: telegram_miniAppSession · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> TelegramMiniAppSession(object? body) =>
        _client.Request("POST", "/api/v1/integrations/telegram/mini-app/session", body: body);

    /// <summary>GET /api/v1/integrations/telegram/vendor/config · operationId: telegram_vendorTelegramConfig · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> TelegramVendorTelegramConfig() =>
        _client.Request("GET", "/api/v1/integrations/telegram/vendor/config");

    /// <summary>POST /api/v1/integrations/telegram/webhook · operationId: telegram_webhookEvent · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> TelegramWebhookEvent(object? body) =>
        _client.Request("POST", "/api/v1/integrations/telegram/webhook", body: body);

    /// <summary>GET /api/v1/integrations/windels/admin/health · operationId: windels_health · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> WindelsHealth() =>
        _client.Request("GET", "/api/v1/integrations/windels/admin/health");

    /// <summary>GET /api/v1/integrations/windels/admin/profile · operationId: windels_profile · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> WindelsProfile() =>
        _client.Request("GET", "/api/v1/integrations/windels/admin/profile");

    /// <summary>POST /api/v1/integrations/windels/admin/register · operationId: windels_registerService · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> WindelsRegisterService(object? body) =>
        _client.Request("POST", "/api/v1/integrations/windels/admin/register", body: body);

    /// <summary>POST /api/v1/integrations/windels/admin/replay · operationId: windels_replayEvents · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> WindelsReplayEvents(object? body) =>
        _client.Request("POST", "/api/v1/integrations/windels/admin/replay", body: body);

    /// <summary>POST /api/v1/integrations/windels/admin/webhook · operationId: windels_configureWebhook · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> WindelsConfigureWebhook(object? body) =>
        _client.Request("POST", "/api/v1/integrations/windels/admin/webhook", body: body);

    /// <summary>POST /api/v1/integrations/windels/auth/token · operationId: windels_serviceToken · public endpoint (no bearer token required)</summary>
    public Task<object?> WindelsServiceToken(object? body) =>
        _client.Request("POST", "/api/v1/integrations/windels/auth/token", body: body);

    /// <summary>GET /api/v1/integrations/windels/cart · operationId: windels_cart · public endpoint (no bearer token required)</summary>
    public Task<object?> WindelsCart() =>
        _client.Request("GET", "/api/v1/integrations/windels/cart");

    /// <summary>DELETE /api/v1/integrations/windels/cart · operationId: windels_cartClear · public endpoint (no bearer token required)</summary>
    public Task<object?> WindelsCartClear() =>
        _client.Request("DELETE", "/api/v1/integrations/windels/cart");

    /// <summary>POST /api/v1/integrations/windels/cart/items · operationId: windels_cartAdd · public endpoint (no bearer token required)</summary>
    public Task<object?> WindelsCartAdd(object? body) =>
        _client.Request("POST", "/api/v1/integrations/windels/cart/items", body: body);

    /// <summary>PATCH /api/v1/integrations/windels/cart/items/{productId} · operationId: windels_cartUpdate · public endpoint (no bearer token required)</summary>
    public Task<object?> WindelsCartUpdate(string productId, object? body) =>
        _client.Request("PATCH", "/api/v1/integrations/windels/cart/items/{productId}", new Dictionary<string, object?> { ["productId"] = productId }, body: body);

    /// <summary>DELETE /api/v1/integrations/windels/cart/items/{productId} · operationId: windels_cartRemove · public endpoint (no bearer token required)</summary>
    public Task<object?> WindelsCartRemove(string productId) =>
        _client.Request("DELETE", "/api/v1/integrations/windels/cart/items/{productId}", new Dictionary<string, object?> { ["productId"] = productId });

    /// <summary>GET /api/v1/integrations/windels/catalog/products/{id} · operationId: windels_productDetail · public endpoint (no bearer token required)</summary>
    public Task<object?> WindelsProductDetail(string id) =>
        _client.Request("GET", "/api/v1/integrations/windels/catalog/products/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>GET /api/v1/integrations/windels/catalog/products/{id}/inventory · operationId: windels_inventory · public endpoint (no bearer token required)</summary>
    public Task<object?> WindelsInventory(string id) =>
        _client.Request("GET", "/api/v1/integrations/windels/catalog/products/{id}/inventory", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>GET /api/v1/integrations/windels/catalog/search · operationId: windels_search · public endpoint (no bearer token required)</summary>
    public Task<object?> WindelsSearch() =>
        _client.Request("GET", "/api/v1/integrations/windels/catalog/search");

    /// <summary>POST /api/v1/integrations/windels/checkout · operationId: windels_checkoutCreate · public endpoint (no bearer token required)</summary>
    public Task<object?> WindelsCheckoutCreate(object? body) =>
        _client.Request("POST", "/api/v1/integrations/windels/checkout", body: body);

    /// <summary>GET /api/v1/integrations/windels/checkout/{orderId} · operationId: windels_checkoutGet · public endpoint (no bearer token required)</summary>
    public Task<object?> WindelsCheckoutGet(string orderId) =>
        _client.Request("GET", "/api/v1/integrations/windels/checkout/{orderId}", new Dictionary<string, object?> { ["orderId"] = orderId });

    /// <summary>POST /api/v1/integrations/windels/checkout/{orderId}/refresh · operationId: windels_checkoutRefresh · public endpoint (no bearer token required)</summary>
    public Task<object?> WindelsCheckoutRefresh(string orderId, object? body) =>
        _client.Request("POST", "/api/v1/integrations/windels/checkout/{orderId}/refresh", new Dictionary<string, object?> { ["orderId"] = orderId }, body: body);

    /// <summary>GET /api/v1/integrations/windels/customer/context · operationId: windels_customerContext · public endpoint (no bearer token required)</summary>
    public Task<object?> WindelsCustomerContext() =>
        _client.Request("GET", "/api/v1/integrations/windels/customer/context");

    /// <summary>POST /api/v1/integrations/windels/gift-cards/apply · operationId: windels_giftApply · public endpoint (no bearer token required)</summary>
    public Task<object?> WindelsGiftApply(object? body) =>
        _client.Request("POST", "/api/v1/integrations/windels/gift-cards/apply", body: body);

    /// <summary>GET /api/v1/integrations/windels/gift-cards/transactions · operationId: windels_giftTransactions · public endpoint (no bearer token required)</summary>
    public Task<object?> WindelsGiftTransactions() =>
        _client.Request("GET", "/api/v1/integrations/windels/gift-cards/transactions");

    /// <summary>GET /api/v1/integrations/windels/gift-cards/validate · operationId: windels_giftValidate · public endpoint (no bearer token required)</summary>
    public Task<object?> WindelsGiftValidate() =>
        _client.Request("GET", "/api/v1/integrations/windels/gift-cards/validate");

    /// <summary>GET /api/v1/integrations/windels/orders · operationId: windels_orders · public endpoint (no bearer token required)</summary>
    public Task<object?> WindelsOrders() =>
        _client.Request("GET", "/api/v1/integrations/windels/orders");

    /// <summary>GET /api/v1/integrations/windels/orders/{orderId} · operationId: windels_orderDetail · public endpoint (no bearer token required)</summary>
    public Task<object?> WindelsOrderDetail(string orderId) =>
        _client.Request("GET", "/api/v1/integrations/windels/orders/{orderId}", new Dictionary<string, object?> { ["orderId"] = orderId });

    /// <summary>POST /api/v1/integrations/windels/orders/{orderId}/cancel · operationId: windels_orderCancel · public endpoint (no bearer token required)</summary>
    public Task<object?> WindelsOrderCancel(string orderId, object? body) =>
        _client.Request("POST", "/api/v1/integrations/windels/orders/{orderId}/cancel", new Dictionary<string, object?> { ["orderId"] = orderId }, body: body);

    /// <summary>GET /api/v1/integrations/windels/orders/{orderId}/items · operationId: windels_orderItems · public endpoint (no bearer token required)</summary>
    public Task<object?> WindelsOrderItems(string orderId) =>
        _client.Request("GET", "/api/v1/integrations/windels/orders/{orderId}/items", new Dictionary<string, object?> { ["orderId"] = orderId });

    /// <summary>GET /api/v1/integrations/windels/orders/{orderId}/status · operationId: windels_orderStatus · public endpoint (no bearer token required)</summary>
    public Task<object?> WindelsOrderStatus(string orderId) =>
        _client.Request("GET", "/api/v1/integrations/windels/orders/{orderId}/status", new Dictionary<string, object?> { ["orderId"] = orderId });

    /// <summary>GET /api/v1/integrations/windels/orders/{orderId}/tracking · operationId: windels_tracking · public endpoint (no bearer token required)</summary>
    public Task<object?> WindelsTracking(string orderId) =>
        _client.Request("GET", "/api/v1/integrations/windels/orders/{orderId}/tracking", new Dictionary<string, object?> { ["orderId"] = orderId });

    /// <summary>POST /api/v1/integrations/windels/payment/initiate · operationId: windels_paymentInitiate · public endpoint (no bearer token required)</summary>
    public Task<object?> WindelsPaymentInitiate(object? body) =>
        _client.Request("POST", "/api/v1/integrations/windels/payment/initiate", body: body);

    /// <summary>GET /api/v1/integrations/windels/payment/methods · operationId: windels_paymentMethods · public endpoint (no bearer token required)</summary>
    public Task<object?> WindelsPaymentMethods() =>
        _client.Request("GET", "/api/v1/integrations/windels/payment/methods");

    /// <summary>GET /api/v1/integrations/windels/payment/status · operationId: windels_paymentStatus · public endpoint (no bearer token required)</summary>
    public Task<object?> WindelsPaymentStatus() =>
        _client.Request("GET", "/api/v1/integrations/windels/payment/status");

    /// <summary>POST /api/v1/integrations/windels/refunds · operationId: windels_refundRequest · public endpoint (no bearer token required)</summary>
    public Task<object?> WindelsRefundRequest(object? body) =>
        _client.Request("POST", "/api/v1/integrations/windels/refunds", body: body);

    /// <summary>GET /api/v1/integrations/windels/refunds/{orderId} · operationId: windels_refundStatus · public endpoint (no bearer token required)</summary>
    public Task<object?> WindelsRefundStatus(string orderId) =>
        _client.Request("GET", "/api/v1/integrations/windels/refunds/{orderId}", new Dictionary<string, object?> { ["orderId"] = orderId });

    /// <summary>GET /api/v1/intelligence/adr · operationId: intelligence_listAdrs · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> IntelligenceListAdrs() =>
        _client.Request("GET", "/api/v1/intelligence/adr");

    /// <summary>POST /api/v1/intelligence/adr · operationId: intelligence_createAdr · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> IntelligenceCreateAdr(object? body) =>
        _client.Request("POST", "/api/v1/intelligence/adr", body: body);

    /// <summary>GET /api/v1/intelligence/calendar/events · operationId: intelligence_listEvents · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> IntelligenceListEvents() =>
        _client.Request("GET", "/api/v1/intelligence/calendar/events");

    /// <summary>POST /api/v1/intelligence/calendar/events · operationId: intelligence_createEvent · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> IntelligenceCreateEvent(object? body) =>
        _client.Request("POST", "/api/v1/intelligence/calendar/events", body: body);

    /// <summary>GET /api/v1/intelligence/forms · operationId: intelligence_listForms · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> IntelligenceListForms() =>
        _client.Request("GET", "/api/v1/intelligence/forms");

    /// <summary>POST /api/v1/intelligence/forms · operationId: intelligence_createForm · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> IntelligenceCreateForm(object? body) =>
        _client.Request("POST", "/api/v1/intelligence/forms", body: body);

    /// <summary>POST /api/v1/intelligence/forms/{formId}/submit · operationId: intelligence_submitForm · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> IntelligenceSubmitForm(string formId, object? body) =>
        _client.Request("POST", "/api/v1/intelligence/forms/{formId}/submit", new Dictionary<string, object?> { ["formId"] = formId }, body: body);

    /// <summary>GET /api/v1/intelligence/secrets · operationId: intelligence_listSecrets · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> IntelligenceListSecrets() =>
        _client.Request("GET", "/api/v1/intelligence/secrets");

    /// <summary>POST /api/v1/intelligence/secrets · operationId: intelligence_storeSecret · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> IntelligenceStoreSecret(object? body) =>
        _client.Request("POST", "/api/v1/intelligence/secrets", body: body);

    /// <summary>GET /api/v1/invoices · operationId: invoice_listInvoices · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> InvoiceListInvoices() =>
        _client.Request("GET", "/api/v1/invoices");

    /// <summary>POST /api/v1/invoices · operationId: invoice_createInvoice · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> InvoiceCreateInvoice(object? body) =>
        _client.Request("POST", "/api/v1/invoices", body: body);

    /// <summary>GET /api/v1/invoices/{id} · operationId: invoice_getInvoice · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> InvoiceGetInvoice(string id) =>
        _client.Request("GET", "/api/v1/invoices/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>PUT /api/v1/invoices/{id} · operationId: invoice_updateInvoice · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> InvoiceUpdateInvoice(string id, object? body) =>
        _client.Request("PUT", "/api/v1/invoices/{id}", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/invoices/{id}/cancel · operationId: invoice_cancelInvoice · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> InvoiceCancelInvoice(string id, object? body) =>
        _client.Request("POST", "/api/v1/invoices/{id}/cancel", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/invoices/{id}/issue · operationId: invoice_issueInvoice · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> InvoiceIssueInvoice(string id, object? body) =>
        _client.Request("POST", "/api/v1/invoices/{id}/issue", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/invoices/{id}/pdf · operationId: invoice_downloadInvoicePdf · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> InvoiceDownloadInvoicePdf(string id) =>
        _client.Request("GET", "/api/v1/invoices/{id}/pdf", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>GET /api/v1/invoices/{id}/receipt · operationId: invoice_getInvoiceReceipt · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> InvoiceGetInvoiceReceipt(string id) =>
        _client.Request("GET", "/api/v1/invoices/{id}/receipt", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>POST /api/v1/invoices/{id}/refund · operationId: invoice_refundInvoice · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> InvoiceRefundInvoice(string id, object? body) =>
        _client.Request("POST", "/api/v1/invoices/{id}/refund", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/invoices/{id}/send · operationId: invoice_sendInvoice · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> InvoiceSendInvoice(string id, object? body) =>
        _client.Request("POST", "/api/v1/invoices/{id}/send", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/knowledge-graph/edges · operationId: knowledgeGraph_createEdge · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> KnowledgeGraphCreateEdge(object? body) =>
        _client.Request("POST", "/api/v1/knowledge-graph/edges", body: body);

    /// <summary>GET /api/v1/knowledge-graph/nodes · operationId: knowledgeGraph_listNodes · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> KnowledgeGraphListNodes() =>
        _client.Request("GET", "/api/v1/knowledge-graph/nodes");

    /// <summary>POST /api/v1/knowledge-graph/nodes · operationId: knowledgeGraph_createNode · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> KnowledgeGraphCreateNode(object? body) =>
        _client.Request("POST", "/api/v1/knowledge-graph/nodes", body: body);

    /// <summary>GET /api/v1/knowledge-graph/search · operationId: knowledgeGraph_search · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> KnowledgeGraphSearch() =>
        _client.Request("GET", "/api/v1/knowledge-graph/search");

    /// <summary>GET /api/v1/learning-kb/assessments · operationId: knowledgeLearning_listAssessments · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> KnowledgeLearningListAssessments() =>
        _client.Request("GET", "/api/v1/learning-kb/assessments");

    /// <summary>POST /api/v1/learning-kb/assessments · operationId: knowledgeLearning_createAssessment · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> KnowledgeLearningCreateAssessment(object? body) =>
        _client.Request("POST", "/api/v1/learning-kb/assessments", body: body);

    /// <summary>POST /api/v1/learning-kb/assessments/{id}/attempt · operationId: knowledgeLearning_recordAttempt · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> KnowledgeLearningRecordAttempt(string id, object? body) =>
        _client.Request("POST", "/api/v1/learning-kb/assessments/{id}/attempt", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/learning-kb/tutorials · operationId: knowledgeLearning_listTutorials · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> KnowledgeLearningListTutorials() =>
        _client.Request("GET", "/api/v1/learning-kb/tutorials");

    /// <summary>POST /api/v1/learning-kb/tutorials · operationId: knowledgeLearning_createTutorial · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> KnowledgeLearningCreateTutorial(object? body) =>
        _client.Request("POST", "/api/v1/learning-kb/tutorials", body: body);

    /// <summary>POST /api/v1/learning/assessments · operationId: learningPlatform_createAssessment · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LearningPlatformCreateAssessment(object? body) =>
        _client.Request("POST", "/api/v1/learning/assessments", body: body);

    /// <summary>POST /api/v1/learning/paths · operationId: learningPlatform_createPath · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LearningPlatformCreatePath(object? body) =>
        _client.Request("POST", "/api/v1/learning/paths", body: body);

    /// <summary>POST /api/v1/legal/accept/{documentId} · operationId: legal_acceptDocument · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LegalAcceptDocument(string documentId, object? body) =>
        _client.Request("POST", "/api/v1/legal/accept/{documentId}", new Dictionary<string, object?> { ["documentId"] = documentId }, body: body);

    /// <summary>GET /api/v1/legal/acceptance · operationId: legal_getAcceptanceStatus · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LegalGetAcceptanceStatus() =>
        _client.Request("GET", "/api/v1/legal/acceptance");

    /// <summary>GET /api/v1/legal/admin/data-requests · operationId: legal_listAllDataRequests · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LegalListAllDataRequests() =>
        _client.Request("GET", "/api/v1/legal/admin/data-requests");

    /// <summary>PUT /api/v1/legal/admin/data-requests/{id}/fulfill · operationId: legal_fulfillDataRequest · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LegalFulfillDataRequest(string id, object? body) =>
        _client.Request("PUT", "/api/v1/legal/admin/data-requests/{id}/fulfill", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/legal/admin/documents · operationId: legal_listAllDocuments · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LegalListAllDocuments() =>
        _client.Request("GET", "/api/v1/legal/admin/documents");

    /// <summary>POST /api/v1/legal/admin/documents · operationId: legal_publishDocument · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LegalPublishDocument(object? body) =>
        _client.Request("POST", "/api/v1/legal/admin/documents", body: body);

    /// <summary>GET /api/v1/legal/data-requests · operationId: legal_listMyDataRequests · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LegalListMyDataRequests() =>
        _client.Request("GET", "/api/v1/legal/data-requests");

    /// <summary>POST /api/v1/legal/data-requests · operationId: legal_createDataRequest · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LegalCreateDataRequest(object? body) =>
        _client.Request("POST", "/api/v1/legal/data-requests", body: body);

    /// <summary>GET /api/v1/legal/documents · operationId: legal_listPublicDocuments · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LegalListPublicDocuments() =>
        _client.Request("GET", "/api/v1/legal/documents");

    /// <summary>GET /api/v1/legal/documents/{type} · operationId: legal_getActiveDocument · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LegalGetActiveDocument(string type) =>
        _client.Request("GET", "/api/v1/legal/documents/{type}", new Dictionary<string, object?> { ["type"] = type });

    /// <summary>GET /api/v1/legal/export-my-data · operationId: legal_exportMyData · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LegalExportMyData() =>
        _client.Request("GET", "/api/v1/legal/export-my-data");

    /// <summary>POST /api/v1/licensing/activations · operationId: licensing_post_activations · signed installation request only (installation signing not included in the generic client)</summary>
    public Task<object?> LicensingPostActivations(object? body) =>
        _client.Request("POST", "/api/v1/licensing/activations", body: body);

    /// <summary>POST /api/v1/licensing/activations/{activationId}/deactivate · operationId: licensing_post_activations_activationId_deactivate · owner JWT or signed installation request (installation signing not included in the generic client)</summary>
    public Task<object?> LicensingPostActivationsActivationIdDeactivate(string activationId, object? body) =>
        _client.Request("POST", "/api/v1/licensing/activations/{activationId}/deactivate", new Dictionary<string, object?> { ["activationId"] = activationId }, body: body);

    /// <summary>GET /api/v1/licensing/admin/branding · operationId: licensing_get_admin_branding · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LicensingGetAdminBranding(Dictionary<string, object?>? query = null) =>
        _client.Request("GET", "/api/v1/licensing/admin/branding", query: query);

    /// <summary>POST /api/v1/licensing/admin/branding/{id} · operationId: licensing_post_admin_branding_id · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LicensingPostAdminBrandingId(string id, object? body) =>
        _client.Request("POST", "/api/v1/licensing/admin/branding/{id}", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/licensing/admin/licenses · operationId: licensing_get_admin_licenses · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LicensingGetAdminLicenses(Dictionary<string, object?>? query = null) =>
        _client.Request("GET", "/api/v1/licensing/admin/licenses", query: query);

    /// <summary>POST /api/v1/licensing/admin/licenses/{id}/actions · operationId: licensing_post_admin_licenses_id_actions · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LicensingPostAdminLicensesIdActions(string id, object? body) =>
        _client.Request("POST", "/api/v1/licensing/admin/licenses/{id}/actions", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/licensing/admin/licenses/{id}/activations · operationId: licensing_get_admin_licenses_id_activations · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LicensingGetAdminLicensesIdActivations(string id) =>
        _client.Request("GET", "/api/v1/licensing/admin/licenses/{id}/activations", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>POST /api/v1/licensing/admin/licenses/{id}/activations/{activationId}/reset · operationId: licensing_post_admin_licenses_id_activations_activationId_reset · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LicensingPostAdminLicensesIdActivationsActivationIdReset(string id, string activationId, object? body) =>
        _client.Request("POST", "/api/v1/licensing/admin/licenses/{id}/activations/{activationId}/reset", new Dictionary<string, object?> { ["id"] = id, ["activationId"] = activationId }, body: body);

    /// <summary>POST /api/v1/licensing/admin/licenses/{id}/activity-review · operationId: licensing_post_admin_licenses_id_activity_review · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LicensingPostAdminLicensesIdActivityReview(string id, object? body) =>
        _client.Request("POST", "/api/v1/licensing/admin/licenses/{id}/activity-review", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/licensing/admin/licenses/{id}/compliance · operationId: licensing_post_admin_licenses_id_compliance · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LicensingPostAdminLicensesIdCompliance(string id, object? body) =>
        _client.Request("POST", "/api/v1/licensing/admin/licenses/{id}/compliance", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/licensing/admin/licenses/{id}/events · operationId: licensing_get_admin_licenses_id_events · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LicensingGetAdminLicensesIdEvents(string id) =>
        _client.Request("GET", "/api/v1/licensing/admin/licenses/{id}/events", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>POST /api/v1/licensing/admin/licenses/{id}/extensions · operationId: licensing_post_admin_licenses_id_extensions · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LicensingPostAdminLicensesIdExtensions(string id, object? body) =>
        _client.Request("POST", "/api/v1/licensing/admin/licenses/{id}/extensions", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/licensing/admin/licenses/{id}/payments · operationId: licensing_get_admin_licenses_id_payments · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LicensingGetAdminLicensesIdPayments(string id) =>
        _client.Request("GET", "/api/v1/licensing/admin/licenses/{id}/payments", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>POST /api/v1/licensing/admin/licenses/{id}/payments · operationId: licensing_post_admin_licenses_id_payments · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LicensingPostAdminLicensesIdPayments(string id, object? body) =>
        _client.Request("POST", "/api/v1/licensing/admin/licenses/{id}/payments", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/licensing/admin/reports · operationId: licensing_get_admin_reports · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LicensingGetAdminReports(Dictionary<string, object?>? query = null) =>
        _client.Request("GET", "/api/v1/licensing/admin/reports", query: query);

    /// <summary>GET /api/v1/licensing/admin/support-ratings · operationId: licensing_get_admin_support_ratings · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LicensingGetAdminSupportRatings(Dictionary<string, object?>? query = null) =>
        _client.Request("GET", "/api/v1/licensing/admin/support-ratings", query: query);

    /// <summary>POST /api/v1/licensing/admin/support-ratings/{ticketId} · operationId: licensing_post_admin_support_ratings_ticketId · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LicensingPostAdminSupportRatingsTicketId(string ticketId, object? body) =>
        _client.Request("POST", "/api/v1/licensing/admin/support-ratings/{ticketId}", new Dictionary<string, object?> { ["ticketId"] = ticketId }, body: body);

    /// <summary>POST /api/v1/licensing/downloads · operationId: licensing_post_downloads · owner JWT or signed installation request (installation signing not included in the generic client)</summary>
    public Task<object?> LicensingPostDownloads(object? body) =>
        _client.Request("POST", "/api/v1/licensing/downloads", body: body);

    /// <summary>POST /api/v1/licensing/downloads/consume · operationId: licensing_post_downloads_consume · owner JWT or signed installation request (installation signing not included in the generic client)</summary>
    public Task<object?> LicensingPostDownloadsConsume(object? body) =>
        _client.Request("POST", "/api/v1/licensing/downloads/consume", body: body);

    /// <summary>POST /api/v1/licensing/installations/check · operationId: licensing_post_installations_check · signed installation request only (installation signing not included in the generic client)</summary>
    public Task<object?> LicensingPostInstallationsCheck(object? body) =>
        _client.Request("POST", "/api/v1/licensing/installations/check", body: body);

    /// <summary>GET /api/v1/licensing/me/agreements · operationId: licensing_get_me_agreements · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LicensingGetMeAgreements(Dictionary<string, object?>? query = null) =>
        _client.Request("GET", "/api/v1/licensing/me/agreements", query: query);

    /// <summary>POST /api/v1/licensing/me/agreements · operationId: licensing_post_me_agreements · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LicensingPostMeAgreements(object? body) =>
        _client.Request("POST", "/api/v1/licensing/me/agreements", body: body);

    /// <summary>GET /api/v1/licensing/me/licenses · operationId: licensing_get_me_licenses · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LicensingGetMeLicenses(Dictionary<string, object?>? query = null) =>
        _client.Request("GET", "/api/v1/licensing/me/licenses", query: query);

    /// <summary>GET /api/v1/licensing/me/licenses/{id}/activations · operationId: licensing_get_me_licenses_id_activations · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LicensingGetMeLicensesIdActivations(string id) =>
        _client.Request("GET", "/api/v1/licensing/me/licenses/{id}/activations", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>POST /api/v1/licensing/me/licenses/{id}/activity-review · operationId: licensing_post_me_licenses_id_activity_review · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LicensingPostMeLicensesIdActivityReview(string id, object? body) =>
        _client.Request("POST", "/api/v1/licensing/me/licenses/{id}/activity-review", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/licensing/me/licenses/{id}/compliance · operationId: licensing_post_me_licenses_id_compliance · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LicensingPostMeLicensesIdCompliance(string id, object? body) =>
        _client.Request("POST", "/api/v1/licensing/me/licenses/{id}/compliance", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/licensing/me/licenses/{id}/downloads · operationId: licensing_get_me_licenses_id_downloads · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LicensingGetMeLicensesIdDownloads(string id) =>
        _client.Request("GET", "/api/v1/licensing/me/licenses/{id}/downloads", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>POST /api/v1/licensing/me/licenses/{id}/pairings · operationId: licensing_post_me_licenses_id_pairings · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LicensingPostMeLicensesIdPairings(string id, object? body) =>
        _client.Request("POST", "/api/v1/licensing/me/licenses/{id}/pairings", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/licensing/me/licenses/{id}/renewals · operationId: licensing_get_me_licenses_id_renewals · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LicensingGetMeLicensesIdRenewals(string id, Dictionary<string, object?>? query = null) =>
        _client.Request("GET", "/api/v1/licensing/me/licenses/{id}/renewals", new Dictionary<string, object?> { ["id"] = id }, query: query);

    /// <summary>POST /api/v1/licensing/me/licenses/{id}/renewals · operationId: licensing_post_me_licenses_id_renewals · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LicensingPostMeLicensesIdRenewals(string id, object? body) =>
        _client.Request("POST", "/api/v1/licensing/me/licenses/{id}/renewals", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/licensing/me/licenses/{id}/reveal · operationId: licensing_post_me_licenses_id_reveal · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LicensingPostMeLicensesIdReveal(string id, object? body) =>
        _client.Request("POST", "/api/v1/licensing/me/licenses/{id}/reveal", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/licensing/me/licenses/{id}/rotate · operationId: licensing_post_me_licenses_id_rotate · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LicensingPostMeLicensesIdRotate(string id, object? body) =>
        _client.Request("POST", "/api/v1/licensing/me/licenses/{id}/rotate", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/licensing/me/licenses/{id}/support-mandate · operationId: licensing_post_me_licenses_id_support_mandate · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LicensingPostMeLicensesIdSupportMandate(string id, object? body) =>
        _client.Request("POST", "/api/v1/licensing/me/licenses/{id}/support-mandate", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/licensing/me/licenses/{id}/versions · operationId: licensing_get_me_licenses_id_versions · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LicensingGetMeLicensesIdVersions(string id) =>
        _client.Request("GET", "/api/v1/licensing/me/licenses/{id}/versions", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>GET /api/v1/licensing/me/managed-products · operationId: licensing_get_me_managed_products · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LicensingGetMeManagedProducts() =>
        _client.Request("GET", "/api/v1/licensing/me/managed-products");

    /// <summary>GET /api/v1/licensing/me/products/{productId}/guides · operationId: licensing_get_me_products_productId_guides · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LicensingGetMeProductsProductIdGuides(string productId, Dictionary<string, object?>? query = null) =>
        _client.Request("GET", "/api/v1/licensing/me/products/{productId}/guides", new Dictionary<string, object?> { ["productId"] = productId }, query: query);

    /// <summary>GET /api/v1/licensing/me/team-seats · operationId: licensing_get_me_team_seats · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LicensingGetMeTeamSeats() =>
        _client.Request("GET", "/api/v1/licensing/me/team-seats");

    /// <summary>POST /api/v1/licensing/me/team-seats · operationId: licensing_post_me_team_seats · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LicensingPostMeTeamSeats(object? body) =>
        _client.Request("POST", "/api/v1/licensing/me/team-seats", body: body);

    /// <summary>GET /api/v1/licensing/me/transfers · operationId: licensing_get_me_transfers · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LicensingGetMeTransfers() =>
        _client.Request("GET", "/api/v1/licensing/me/transfers");

    /// <summary>POST /api/v1/licensing/me/transfers · operationId: licensing_post_me_transfers · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LicensingPostMeTransfers(object? body) =>
        _client.Request("POST", "/api/v1/licensing/me/transfers", body: body);

    /// <summary>GET /api/v1/licensing/products/{productId}/guides · operationId: licensing_get_products_productId_guides · public endpoint (no bearer token required)</summary>
    public Task<object?> LicensingGetProductsProductIdGuides(string productId, Dictionary<string, object?>? query = null) =>
        _client.Request("GET", "/api/v1/licensing/products/{productId}/guides", new Dictionary<string, object?> { ["productId"] = productId }, query: query);

    /// <summary>GET /api/v1/licensing/products/{productId}/plans · operationId: licensing_get_products_productId_plans · public endpoint (no bearer token required)</summary>
    public Task<object?> LicensingGetProductsProductIdPlans(string productId) =>
        _client.Request("GET", "/api/v1/licensing/products/{productId}/plans", new Dictionary<string, object?> { ["productId"] = productId });

    /// <summary>GET /api/v1/licensing/products/{productId}/support-ratings · operationId: licensing_get_products_productId_support_ratings · public endpoint (no bearer token required)</summary>
    public Task<object?> LicensingGetProductsProductIdSupportRatings(string productId) =>
        _client.Request("GET", "/api/v1/licensing/products/{productId}/support-ratings", new Dictionary<string, object?> { ["productId"] = productId });

    /// <summary>POST /api/v1/licensing/public/verify · operationId: licensing_post_public_verify · public endpoint (no bearer token required)</summary>
    public Task<object?> LicensingPostPublicVerify(object? body) =>
        _client.Request("POST", "/api/v1/licensing/public/verify", body: body);

    /// <summary>GET /api/v1/licensing/tickets · operationId: licensing_get_tickets · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LicensingGetTickets() =>
        _client.Request("GET", "/api/v1/licensing/tickets");

    /// <summary>GET /api/v1/licensing/tickets/{ticketId} · operationId: licensing_get_tickets_ticketId · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LicensingGetTicketsTicketId(string ticketId) =>
        _client.Request("GET", "/api/v1/licensing/tickets/{ticketId}", new Dictionary<string, object?> { ["ticketId"] = ticketId });

    /// <summary>POST /api/v1/licensing/tickets/{ticketId}/attachments · operationId: licensing_post_tickets_ticketId_attachments · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LicensingPostTicketsTicketIdAttachments(string ticketId) =>
        _client.Request("POST", "/api/v1/licensing/tickets/{ticketId}/attachments", new Dictionary<string, object?> { ["ticketId"] = ticketId });

    /// <summary>POST /api/v1/licensing/tickets/{ticketId}/attachments/{attachmentId}/access · operationId: licensing_post_tickets_ticketId_attachments_attachmentId_access · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LicensingPostTicketsTicketIdAttachmentsAttachmentIdAccess(string ticketId, string attachmentId) =>
        _client.Request("POST", "/api/v1/licensing/tickets/{ticketId}/attachments/{attachmentId}/access", new Dictionary<string, object?> { ["ticketId"] = ticketId, ["attachmentId"] = attachmentId });

    /// <summary>POST /api/v1/licensing/tickets/{ticketId}/rating · operationId: licensing_post_tickets_ticketId_rating · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LicensingPostTicketsTicketIdRating(string ticketId, object? body) =>
        _client.Request("POST", "/api/v1/licensing/tickets/{ticketId}/rating", new Dictionary<string, object?> { ["ticketId"] = ticketId }, body: body);

    /// <summary>POST /api/v1/licensing/tickets/{ticketId}/replies · operationId: licensing_post_tickets_ticketId_replies · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LicensingPostTicketsTicketIdReplies(string ticketId, object? body) =>
        _client.Request("POST", "/api/v1/licensing/tickets/{ticketId}/replies", new Dictionary<string, object?> { ["ticketId"] = ticketId }, body: body);

    /// <summary>POST /api/v1/licensing/updates/check · operationId: licensing_post_updates_check · signed installation request only (installation signing not included in the generic client)</summary>
    public Task<object?> LicensingPostUpdatesCheck(object? body) =>
        _client.Request("POST", "/api/v1/licensing/updates/check", body: body);

    /// <summary>GET /api/v1/licensing/vendor/licenses · operationId: licensing_get_vendor_licenses · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LicensingGetVendorLicenses() =>
        _client.Request("GET", "/api/v1/licensing/vendor/licenses");

    /// <summary>POST /api/v1/licensing/vendor/licenses/{id}/actions · operationId: licensing_post_vendor_licenses_id_actions · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LicensingPostVendorLicensesIdActions(string id, object? body) =>
        _client.Request("POST", "/api/v1/licensing/vendor/licenses/{id}/actions", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/licensing/vendor/licenses/{id}/activations · operationId: licensing_get_vendor_licenses_id_activations · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LicensingGetVendorLicensesIdActivations(string id) =>
        _client.Request("GET", "/api/v1/licensing/vendor/licenses/{id}/activations", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>GET /api/v1/licensing/vendor/licenses/{id}/events · operationId: licensing_get_vendor_licenses_id_events · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LicensingGetVendorLicensesIdEvents(string id) =>
        _client.Request("GET", "/api/v1/licensing/vendor/licenses/{id}/events", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>POST /api/v1/licensing/vendor/licenses/{id}/extensions · operationId: licensing_post_vendor_licenses_id_extensions · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LicensingPostVendorLicensesIdExtensions(string id, object? body) =>
        _client.Request("POST", "/api/v1/licensing/vendor/licenses/{id}/extensions", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/licensing/vendor/plans/{planId}/revisions · operationId: licensing_post_vendor_plans_planId_revisions · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LicensingPostVendorPlansPlanIdRevisions(string planId, object? body) =>
        _client.Request("POST", "/api/v1/licensing/vendor/plans/{planId}/revisions", new Dictionary<string, object?> { ["planId"] = planId }, body: body);

    /// <summary>POST /api/v1/licensing/vendor/plans/{planId}/revisions/{revision}/state · operationId: licensing_post_vendor_plans_planId_revisions_revision_state · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LicensingPostVendorPlansPlanIdRevisionsRevisionState(string planId, string revision, object? body) =>
        _client.Request("POST", "/api/v1/licensing/vendor/plans/{planId}/revisions/{revision}/state", new Dictionary<string, object?> { ["planId"] = planId, ["revision"] = revision }, body: body);

    /// <summary>GET /api/v1/licensing/vendor/products · operationId: licensing_get_vendor_products · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LicensingGetVendorProducts() =>
        _client.Request("GET", "/api/v1/licensing/vendor/products");

    /// <summary>GET /api/v1/licensing/vendor/products/{productId}/agreements · operationId: licensing_get_vendor_products_productId_agreements · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LicensingGetVendorProductsProductIdAgreements(string productId, Dictionary<string, object?>? query = null) =>
        _client.Request("GET", "/api/v1/licensing/vendor/products/{productId}/agreements", new Dictionary<string, object?> { ["productId"] = productId }, query: query);

    /// <summary>POST /api/v1/licensing/vendor/products/{productId}/agreements · operationId: licensing_post_vendor_products_productId_agreements · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LicensingPostVendorProductsProductIdAgreements(string productId, object? body) =>
        _client.Request("POST", "/api/v1/licensing/vendor/products/{productId}/agreements", new Dictionary<string, object?> { ["productId"] = productId }, body: body);

    /// <summary>GET /api/v1/licensing/vendor/products/{productId}/branding · operationId: licensing_get_vendor_products_productId_branding · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LicensingGetVendorProductsProductIdBranding(string productId, Dictionary<string, object?>? query = null) =>
        _client.Request("GET", "/api/v1/licensing/vendor/products/{productId}/branding", new Dictionary<string, object?> { ["productId"] = productId }, query: query);

    /// <summary>POST /api/v1/licensing/vendor/products/{productId}/branding · operationId: licensing_post_vendor_products_productId_branding · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LicensingPostVendorProductsProductIdBranding(string productId, object? body) =>
        _client.Request("POST", "/api/v1/licensing/vendor/products/{productId}/branding", new Dictionary<string, object?> { ["productId"] = productId }, body: body);

    /// <summary>GET /api/v1/licensing/vendor/products/{productId}/guides · operationId: licensing_get_vendor_products_productId_guides · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LicensingGetVendorProductsProductIdGuides(string productId, Dictionary<string, object?>? query = null) =>
        _client.Request("GET", "/api/v1/licensing/vendor/products/{productId}/guides", new Dictionary<string, object?> { ["productId"] = productId }, query: query);

    /// <summary>POST /api/v1/licensing/vendor/products/{productId}/guides · operationId: licensing_post_vendor_products_productId_guides · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LicensingPostVendorProductsProductIdGuides(string productId, object? body) =>
        _client.Request("POST", "/api/v1/licensing/vendor/products/{productId}/guides", new Dictionary<string, object?> { ["productId"] = productId }, body: body);

    /// <summary>GET /api/v1/licensing/vendor/products/{productId}/plans · operationId: licensing_get_vendor_products_productId_plans · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LicensingGetVendorProductsProductIdPlans(string productId) =>
        _client.Request("GET", "/api/v1/licensing/vendor/products/{productId}/plans", new Dictionary<string, object?> { ["productId"] = productId });

    /// <summary>POST /api/v1/licensing/vendor/products/{productId}/plans · operationId: licensing_post_vendor_products_productId_plans · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LicensingPostVendorProductsProductIdPlans(string productId, object? body) =>
        _client.Request("POST", "/api/v1/licensing/vendor/products/{productId}/plans", new Dictionary<string, object?> { ["productId"] = productId }, body: body);

    /// <summary>GET /api/v1/licensing/vendor/products/{productId}/versions · operationId: licensing_get_vendor_products_productId_versions · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LicensingGetVendorProductsProductIdVersions(string productId) =>
        _client.Request("GET", "/api/v1/licensing/vendor/products/{productId}/versions", new Dictionary<string, object?> { ["productId"] = productId });

    /// <summary>POST /api/v1/licensing/vendor/products/{productId}/versions · operationId: licensing_post_vendor_products_productId_versions · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LicensingPostVendorProductsProductIdVersions(string productId, object? body) =>
        _client.Request("POST", "/api/v1/licensing/vendor/products/{productId}/versions", new Dictionary<string, object?> { ["productId"] = productId }, body: body);

    /// <summary>GET /api/v1/licensing/vendor/products/{productId}/webhooks · operationId: licensing_get_vendor_products_productId_webhooks · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LicensingGetVendorProductsProductIdWebhooks(string productId, Dictionary<string, object?>? query = null) =>
        _client.Request("GET", "/api/v1/licensing/vendor/products/{productId}/webhooks", new Dictionary<string, object?> { ["productId"] = productId }, query: query);

    /// <summary>POST /api/v1/licensing/vendor/products/{productId}/webhooks · operationId: licensing_post_vendor_products_productId_webhooks · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LicensingPostVendorProductsProductIdWebhooks(string productId, object? body) =>
        _client.Request("POST", "/api/v1/licensing/vendor/products/{productId}/webhooks", new Dictionary<string, object?> { ["productId"] = productId }, body: body);

    /// <summary>GET /api/v1/licensing/vendor/reports · operationId: licensing_get_vendor_reports · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LicensingGetVendorReports(Dictionary<string, object?>? query = null) =>
        _client.Request("GET", "/api/v1/licensing/vendor/reports", query: query);

    /// <summary>GET /api/v1/licensing/vendor/tickets · operationId: licensing_get_vendor_tickets · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LicensingGetVendorTickets() =>
        _client.Request("GET", "/api/v1/licensing/vendor/tickets");

    /// <summary>GET /api/v1/licensing/vendor/tickets/{ticketId} · operationId: licensing_get_vendor_tickets_ticketId · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LicensingGetVendorTicketsTicketId(string ticketId) =>
        _client.Request("GET", "/api/v1/licensing/vendor/tickets/{ticketId}", new Dictionary<string, object?> { ["ticketId"] = ticketId });

    /// <summary>PATCH /api/v1/licensing/vendor/tickets/{ticketId} · operationId: licensing_patch_vendor_tickets_ticketId · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LicensingPatchVendorTicketsTicketId(string ticketId, object? body) =>
        _client.Request("PATCH", "/api/v1/licensing/vendor/tickets/{ticketId}", new Dictionary<string, object?> { ["ticketId"] = ticketId }, body: body);

    /// <summary>POST /api/v1/licensing/vendor/tickets/{ticketId}/attachments · operationId: licensing_post_vendor_tickets_ticketId_attachments · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LicensingPostVendorTicketsTicketIdAttachments(string ticketId) =>
        _client.Request("POST", "/api/v1/licensing/vendor/tickets/{ticketId}/attachments", new Dictionary<string, object?> { ["ticketId"] = ticketId });

    /// <summary>POST /api/v1/licensing/vendor/tickets/{ticketId}/attachments/{attachmentId}/access · operationId: licensing_post_vendor_tickets_ticketId_attachments_attachmentId_access · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LicensingPostVendorTicketsTicketIdAttachmentsAttachmentIdAccess(string ticketId, string attachmentId) =>
        _client.Request("POST", "/api/v1/licensing/vendor/tickets/{ticketId}/attachments/{attachmentId}/access", new Dictionary<string, object?> { ["ticketId"] = ticketId, ["attachmentId"] = attachmentId });

    /// <summary>POST /api/v1/licensing/vendor/tickets/{ticketId}/replies · operationId: licensing_post_vendor_tickets_ticketId_replies · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LicensingPostVendorTicketsTicketIdReplies(string ticketId, object? body) =>
        _client.Request("POST", "/api/v1/licensing/vendor/tickets/{ticketId}/replies", new Dictionary<string, object?> { ["ticketId"] = ticketId }, body: body);

    /// <summary>PUT /api/v1/licensing/vendor/versions/{versionId}/package · operationId: licensing_put_vendor_versions_versionId_package · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LicensingPutVendorVersionsVersionIdPackage(string versionId) =>
        _client.Request("PUT", "/api/v1/licensing/vendor/versions/{versionId}/package", new Dictionary<string, object?> { ["versionId"] = versionId });

    /// <summary>POST /api/v1/licensing/vendor/versions/{versionId}/publish · operationId: licensing_post_vendor_versions_versionId_publish · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LicensingPostVendorVersionsVersionIdPublish(string versionId, object? body) =>
        _client.Request("POST", "/api/v1/licensing/vendor/versions/{versionId}/publish", new Dictionary<string, object?> { ["versionId"] = versionId }, body: body);

    /// <summary>POST /api/v1/licensing/vendor/versions/{versionId}/restore · operationId: licensing_post_vendor_versions_versionId_restore · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LicensingPostVendorVersionsVersionIdRestore(string versionId, object? body) =>
        _client.Request("POST", "/api/v1/licensing/vendor/versions/{versionId}/restore", new Dictionary<string, object?> { ["versionId"] = versionId }, body: body);

    /// <summary>POST /api/v1/licensing/vendor/versions/{versionId}/withdraw · operationId: licensing_post_vendor_versions_versionId_withdraw · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LicensingPostVendorVersionsVersionIdWithdraw(string versionId, object? body) =>
        _client.Request("POST", "/api/v1/licensing/vendor/versions/{versionId}/withdraw", new Dictionary<string, object?> { ["versionId"] = versionId }, body: body);

    /// <summary>POST /api/v1/licensing/verify · operationId: licensing_post_verify · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LicensingPostVerify(object? body) =>
        _client.Request("POST", "/api/v1/licensing/verify", body: body);

    /// <summary>GET /api/v1/livestreams · operationId: livestream_listStreams · public endpoint (no bearer token required)</summary>
    public Task<object?> LivestreamListStreams() =>
        _client.Request("GET", "/api/v1/livestreams");

    /// <summary>POST /api/v1/livestreams · operationId: livestream_createStream · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LivestreamCreateStream(object? body) =>
        _client.Request("POST", "/api/v1/livestreams", body: body);

    /// <summary>GET /api/v1/livestreams/{id} · operationId: livestream_getStream · public endpoint (no bearer token required)</summary>
    public Task<object?> LivestreamGetStream(string id) =>
        _client.Request("GET", "/api/v1/livestreams/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>PUT /api/v1/livestreams/{id} · operationId: livestream_updateStream · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LivestreamUpdateStream(string id, object? body) =>
        _client.Request("PUT", "/api/v1/livestreams/{id}", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/livestreams/{id}/chat · operationId: livestream_getStreamChat · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LivestreamGetStreamChat(string id) =>
        _client.Request("GET", "/api/v1/livestreams/{id}/chat", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>POST /api/v1/livestreams/{id}/chat/join · operationId: livestream_joinStreamChat · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LivestreamJoinStreamChat(string id, object? body) =>
        _client.Request("POST", "/api/v1/livestreams/{id}/chat/join", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/livestreams/{id}/end · operationId: livestream_endStream · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LivestreamEndStream(string id, object? body) =>
        _client.Request("POST", "/api/v1/livestreams/{id}/end", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/livestreams/{id}/ingest · operationId: livestream_getStreamIngest · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LivestreamGetStreamIngest(string id) =>
        _client.Request("GET", "/api/v1/livestreams/{id}/ingest", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>POST /api/v1/livestreams/{id}/start · operationId: livestream_startStream · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LivestreamStartStream(string id, object? body) =>
        _client.Request("POST", "/api/v1/livestreams/{id}/start", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/livestreams/{id}/view · operationId: livestream_recordStreamView · public endpoint (no bearer token required)</summary>
    public Task<object?> LivestreamRecordStreamView(string id, object? body) =>
        _client.Request("POST", "/api/v1/livestreams/{id}/view", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/livestreams/vendor/my · operationId: livestream_vendorStreams · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LivestreamVendorStreams() =>
        _client.Request("GET", "/api/v1/livestreams/vendor/my");

    /// <summary>GET /api/v1/localization/context · operationId: localization_context · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LocalizationContext() =>
        _client.Request("GET", "/api/v1/localization/context");

    /// <summary>GET /api/v1/localization/countries · operationId: localization_countries · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LocalizationCountries() =>
        _client.Request("GET", "/api/v1/localization/countries");

    /// <summary>GET /api/v1/localization/currencies · operationId: localization_listCurrencies · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LocalizationListCurrencies() =>
        _client.Request("GET", "/api/v1/localization/currencies");

    /// <summary>GET /api/v1/localization/display-currencies · operationId: localization_displayCurrencies · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LocalizationDisplayCurrencies() =>
        _client.Request("GET", "/api/v1/localization/display-currencies");

    /// <summary>POST /api/v1/localization/fx · operationId: localization_upsertFx · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LocalizationUpsertFx(object? body) =>
        _client.Request("POST", "/api/v1/localization/fx", body: body);

    /// <summary>GET /api/v1/localization/fx/convert · operationId: localization_convert · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LocalizationConvert() =>
        _client.Request("GET", "/api/v1/localization/fx/convert");

    /// <summary>GET /api/v1/localization/holidays · operationId: localization_holidays · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LocalizationHolidays() =>
        _client.Request("GET", "/api/v1/localization/holidays");

    /// <summary>GET /api/v1/localization/languages · operationId: localization_listLanguages · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LocalizationListLanguages() =>
        _client.Request("GET", "/api/v1/localization/languages");

    /// <summary>POST /api/v1/localization/languages · operationId: localization_createLanguage · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LocalizationCreateLanguage(object? body) =>
        _client.Request("POST", "/api/v1/localization/languages", body: body);

    /// <summary>POST /api/v1/localization/prices · operationId: localization_prices · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LocalizationPrices(object? body) =>
        _client.Request("POST", "/api/v1/localization/prices", body: body);

    /// <summary>GET /api/v1/localization/rates/health · operationId: localization_ratesHealth · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LocalizationRatesHealth() =>
        _client.Request("GET", "/api/v1/localization/rates/health");

    /// <summary>GET /api/v1/localization/restrictions/{country}/{type} · operationId: localization_checkRestriction · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LocalizationCheckRestriction(string country, string type) =>
        _client.Request("GET", "/api/v1/localization/restrictions/{country}/{type}", new Dictionary<string, object?> { ["country"] = country, ["type"] = type });

    /// <summary>GET /api/v1/locations/admin/analytics · operationId: location_analytics · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LocationAnalytics() =>
        _client.Request("GET", "/api/v1/locations/admin/analytics");

    /// <summary>POST /api/v1/locations/admin/countries · operationId: location_adminUpsertCountry · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LocationAdminUpsertCountry(object? body) =>
        _client.Request("POST", "/api/v1/locations/admin/countries", body: body);

    /// <summary>PUT /api/v1/locations/admin/countries/{iso2}/{field} · operationId: location_adminToggleCountry · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LocationAdminToggleCountry(string iso2, string field, object? body) =>
        _client.Request("PUT", "/api/v1/locations/admin/countries/{iso2}/{field}", new Dictionary<string, object?> { ["iso2"] = iso2, ["field"] = field }, body: body);

    /// <summary>GET /api/v1/locations/countries · operationId: location_listCountries · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LocationListCountries() =>
        _client.Request("GET", "/api/v1/locations/countries");

    /// <summary>GET /api/v1/locations/countries/{countryId}/states · operationId: location_listStates · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LocationListStates(string countryId) =>
        _client.Request("GET", "/api/v1/locations/countries/{countryId}/states", new Dictionary<string, object?> { ["countryId"] = countryId });

    /// <summary>GET /api/v1/locations/defaults · operationId: location_getMyDefaults · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LocationGetMyDefaults() =>
        _client.Request("GET", "/api/v1/locations/defaults");

    /// <summary>PUT /api/v1/locations/defaults · operationId: location_updateMyDefaults · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LocationUpdateMyDefaults(object? body) =>
        _client.Request("PUT", "/api/v1/locations/defaults", body: body);

    /// <summary>GET /api/v1/locations/detect · operationId: location_detect · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LocationDetect() =>
        _client.Request("GET", "/api/v1/locations/detect");

    /// <summary>GET /api/v1/locations/geo/status · operationId: location_geoStatus · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LocationGeoStatus() =>
        _client.Request("GET", "/api/v1/locations/geo/status");

    /// <summary>GET /api/v1/locations/products/{productId}/display · operationId: location_getDisplayLocations · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LocationGetDisplayLocations(string productId) =>
        _client.Request("GET", "/api/v1/locations/products/{productId}/display", new Dictionary<string, object?> { ["productId"] = productId });

    /// <summary>PUT /api/v1/locations/products/{productId}/display · operationId: location_setDisplayLocations · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LocationSetDisplayLocations(string productId, object? body) =>
        _client.Request("PUT", "/api/v1/locations/products/{productId}/display", new Dictionary<string, object?> { ["productId"] = productId }, body: body);

    /// <summary>GET /api/v1/locations/products/{productId}/region-pricing · operationId: location_getRegionPricing · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LocationGetRegionPricing(string productId) =>
        _client.Request("GET", "/api/v1/locations/products/{productId}/region-pricing", new Dictionary<string, object?> { ["productId"] = productId });

    /// <summary>PUT /api/v1/locations/products/{productId}/shipping · operationId: location_setShippingLocations · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LocationSetShippingLocations(string productId, object? body) =>
        _client.Request("PUT", "/api/v1/locations/products/{productId}/shipping", new Dictionary<string, object?> { ["productId"] = productId }, body: body);

    /// <summary>POST /api/v1/locations/region-pricing · operationId: location_setRegionPricing · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LocationSetRegionPricing(object? body) =>
        _client.Request("POST", "/api/v1/locations/region-pricing", body: body);

    /// <summary>GET /api/v1/locations/resolve · operationId: location_resolve · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LocationResolve() =>
        _client.Request("GET", "/api/v1/locations/resolve");

    /// <summary>GET /api/v1/locations/reverse · operationId: location_reverse · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LocationReverse() =>
        _client.Request("GET", "/api/v1/locations/reverse");

    /// <summary>GET /api/v1/locations/search · operationId: location_search · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LocationSearch() =>
        _client.Request("GET", "/api/v1/locations/search");

    /// <summary>GET /api/v1/locations/states/{stateId}/cities · operationId: location_listCities · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LocationListCities(string stateId) =>
        _client.Request("GET", "/api/v1/locations/states/{stateId}/cities", new Dictionary<string, object?> { ["stateId"] = stateId });

    /// <summary>GET /api/v1/logistics/couriers · operationId: logisticsNetwork_listCouriers · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LogisticsNetworkListCouriers() =>
        _client.Request("GET", "/api/v1/logistics/couriers");

    /// <summary>POST /api/v1/logistics/couriers · operationId: logisticsNetwork_createCourier · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LogisticsNetworkCreateCourier(object? body) =>
        _client.Request("POST", "/api/v1/logistics/couriers", body: body);

    /// <summary>POST /api/v1/logistics/routes · operationId: logisticsNetwork_createRoute · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LogisticsNetworkCreateRoute(object? body) =>
        _client.Request("POST", "/api/v1/logistics/routes", body: body);

    /// <summary>GET /api/v1/low-code/apps · operationId: lowCode_listApps · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LowCodeListApps() =>
        _client.Request("GET", "/api/v1/low-code/apps");

    /// <summary>POST /api/v1/low-code/apps · operationId: lowCode_createApp · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LowCodeCreateApp(object? body) =>
        _client.Request("POST", "/api/v1/low-code/apps", body: body);

    /// <summary>POST /api/v1/low-code/endpoints · operationId: lowCode_addEndpoint · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LowCodeAddEndpoint(object? body) =>
        _client.Request("POST", "/api/v1/low-code/endpoints", body: body);

    /// <summary>POST /api/v1/low-code/objects · operationId: lowCode_addObject · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LowCodeAddObject(object? body) =>
        _client.Request("POST", "/api/v1/low-code/objects", body: body);

    /// <summary>POST /api/v1/low-code/pages · operationId: lowCode_addPage · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LowCodeAddPage(object? body) =>
        _client.Request("POST", "/api/v1/low-code/pages", body: body);

    /// <summary>GET /api/v1/loyalty/account · operationId: loyalty_getAccount · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LoyaltyGetAccount() =>
        _client.Request("GET", "/api/v1/loyalty/account");

    /// <summary>POST /api/v1/loyalty/redeem · operationId: loyalty_redeem · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LoyaltyRedeem(object? body) =>
        _client.Request("POST", "/api/v1/loyalty/redeem", body: body);

    /// <summary>GET /api/v1/loyalty/transactions · operationId: loyalty_listTransactions · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> LoyaltyListTransactions() =>
        _client.Request("GET", "/api/v1/loyalty/transactions");

    /// <summary>GET /api/v1/marketplace-governance/review-cases · operationId: marketplaceGovernance_listReviewCases · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> MarketplaceGovernanceListReviewCases() =>
        _client.Request("GET", "/api/v1/marketplace-governance/review-cases");

    /// <summary>POST /api/v1/marketplace-governance/review-cases · operationId: marketplaceGovernance_createReviewCase · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> MarketplaceGovernanceCreateReviewCase(object? body) =>
        _client.Request("POST", "/api/v1/marketplace-governance/review-cases", body: body);

    /// <summary>POST /api/v1/marketplace-governance/review-cases/{id}/resolve · operationId: marketplaceGovernance_resolveReviewCase · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> MarketplaceGovernanceResolveReviewCase(string id, object? body) =>
        _client.Request("POST", "/api/v1/marketplace-governance/review-cases/{id}/resolve", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/marketplace/rfq · operationId: marketplaceRfq_adminListRfqs · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> MarketplaceRfqAdminListRfqs() =>
        _client.Request("GET", "/api/v1/marketplace/rfq");

    /// <summary>POST /api/v1/marketplace/rfq · operationId: marketplaceRfq_createRfq · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> MarketplaceRfqCreateRfq(object? body) =>
        _client.Request("POST", "/api/v1/marketplace/rfq", body: body);

    /// <summary>GET /api/v1/marketplace/rfq/{id} · operationId: marketplaceRfq_getRfq · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> MarketplaceRfqGetRfq(string id) =>
        _client.Request("GET", "/api/v1/marketplace/rfq/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>POST /api/v1/marketplace/rfq/{id}/close · operationId: marketplaceRfq_closeRfq · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> MarketplaceRfqCloseRfq(string id, object? body) =>
        _client.Request("POST", "/api/v1/marketplace/rfq/{id}/close", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/marketplace/rfq/{id}/quotes · operationId: marketplaceRfq_submitQuote · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> MarketplaceRfqSubmitQuote(string id, object? body) =>
        _client.Request("POST", "/api/v1/marketplace/rfq/{id}/quotes", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/marketplace/rfq/mine · operationId: marketplaceRfq_myRfqs · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> MarketplaceRfqMyRfqs() =>
        _client.Request("GET", "/api/v1/marketplace/rfq/mine");

    /// <summary>POST /api/v1/marketplace/rfq/quotes/{quoteId}/accept · operationId: marketplaceRfq_acceptQuote · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> MarketplaceRfqAcceptQuote(string quoteId, object? body) =>
        _client.Request("POST", "/api/v1/marketplace/rfq/quotes/{quoteId}/accept", new Dictionary<string, object?> { ["quoteId"] = quoteId }, body: body);

    /// <summary>GET /api/v1/marketplace/rfq/quotes/mine · operationId: marketplaceRfq_myQuotes · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> MarketplaceRfqMyQuotes() =>
        _client.Request("GET", "/api/v1/marketplace/rfq/quotes/mine");

    /// <summary>GET /api/v1/marketplaces/marketplaces · operationId: marketplaceFederation_listMarketplaces · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> MarketplaceFederationListMarketplaces() =>
        _client.Request("GET", "/api/v1/marketplaces/marketplaces");

    /// <summary>POST /api/v1/marketplaces/marketplaces · operationId: marketplaceFederation_createMarketplace · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> MarketplaceFederationCreateMarketplace(object? body) =>
        _client.Request("POST", "/api/v1/marketplaces/marketplaces", body: body);

    /// <summary>POST /api/v1/marketplaces/marketplaces/{id}/regions · operationId: marketplaceFederation_addRegion · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> MarketplaceFederationAddRegion(string id, object? body) =>
        _client.Request("POST", "/api/v1/marketplaces/marketplaces/{id}/regions", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/master-data/duplicates · operationId: masterData_listDuplicates · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> MasterDataListDuplicates() =>
        _client.Request("GET", "/api/v1/master-data/duplicates");

    /// <summary>POST /api/v1/master-data/duplicates · operationId: masterData_recordDuplicate · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> MasterDataRecordDuplicate(object? body) =>
        _client.Request("POST", "/api/v1/master-data/duplicates", body: body);

    /// <summary>POST /api/v1/master-data/merge-requests · operationId: masterData_createMerge · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> MasterDataCreateMerge(object? body) =>
        _client.Request("POST", "/api/v1/master-data/merge-requests", body: body);

    /// <summary>POST /api/v1/master-data/merge-requests/{id}/approve · operationId: masterData_approveMerge · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> MasterDataApproveMerge(string id, object? body) =>
        _client.Request("POST", "/api/v1/master-data/merge-requests/{id}/approve", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/master-data/quality · operationId: masterData_updateQuality · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> MasterDataUpdateQuality(object? body) =>
        _client.Request("POST", "/api/v1/master-data/quality", body: body);

    /// <summary>GET /api/v1/master-data/records · operationId: masterData_listRecords · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> MasterDataListRecords() =>
        _client.Request("GET", "/api/v1/master-data/records");

    /// <summary>POST /api/v1/master-data/records · operationId: masterData_createRecord · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> MasterDataCreateRecord(object? body) =>
        _client.Request("POST", "/api/v1/master-data/records", body: body);

    /// <summary>GET /api/v1/maturity/assessments · operationId: maturityModel_listAssessments · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> MaturityModelListAssessments() =>
        _client.Request("GET", "/api/v1/maturity/assessments");

    /// <summary>POST /api/v1/maturity/assessments · operationId: maturityModel_createAssessment · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> MaturityModelCreateAssessment(object? body) =>
        _client.Request("POST", "/api/v1/maturity/assessments", body: body);

    /// <summary>GET /api/v1/maturity/dimensions · operationId: maturityModel_listDimensions · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> MaturityModelListDimensions() =>
        _client.Request("GET", "/api/v1/maturity/dimensions");

    /// <summary>POST /api/v1/maturity/dimensions · operationId: maturityModel_upsertDimension · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> MaturityModelUpsertDimension(object? body) =>
        _client.Request("POST", "/api/v1/maturity/dimensions", body: body);

    /// <summary>GET /api/v1/mobility/catalog · operationId: mobility_get_catalog · public endpoint (no bearer token required)</summary>
    public Task<object?> MobilityGetCatalog() =>
        _client.Request("GET", "/api/v1/mobility/catalog");

    /// <summary>GET /api/v1/mobility/categories · operationId: mobility_get_categories · public endpoint (no bearer token required)</summary>
    public Task<object?> MobilityGetCategories() =>
        _client.Request("GET", "/api/v1/mobility/categories");

    /// <summary>GET /api/v1/mobility/listings · operationId: mobility_get_listings · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> MobilityGetListings() =>
        _client.Request("GET", "/api/v1/mobility/listings");

    /// <summary>POST /api/v1/mobility/listings · operationId: mobility_post_listings · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> MobilityPostListings(object? body) =>
        _client.Request("POST", "/api/v1/mobility/listings", body: body);

    /// <summary>GET /api/v1/mobility/products/{id} · operationId: mobility_get_products_id · public endpoint (no bearer token required)</summary>
    public Task<object?> MobilityGetProductsId(string id) =>
        _client.Request("GET", "/api/v1/mobility/products/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>GET /api/v1/mobility/search · operationId: mobility_get_search · public endpoint (no bearer token required)</summary>
    public Task<object?> MobilityGetSearch() =>
        _client.Request("GET", "/api/v1/mobility/search");

    /// <summary>GET /api/v1/monetization/admin/banners · operationId: monetization_adminListBanners · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> MonetizationAdminListBanners() =>
        _client.Request("GET", "/api/v1/monetization/admin/banners");

    /// <summary>POST /api/v1/monetization/admin/banners · operationId: monetization_createBanner · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> MonetizationCreateBanner(object? body) =>
        _client.Request("POST", "/api/v1/monetization/admin/banners", body: body);

    /// <summary>DELETE /api/v1/monetization/admin/banners/{id} · operationId: monetization_deleteBanner · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> MonetizationDeleteBanner(string id) =>
        _client.Request("DELETE", "/api/v1/monetization/admin/banners/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>GET /api/v1/monetization/admin/promotions · operationId: monetization_adminListCards · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> MonetizationAdminListCards() =>
        _client.Request("GET", "/api/v1/monetization/admin/promotions");

    /// <summary>POST /api/v1/monetization/admin/promotions · operationId: monetization_createCard · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> MonetizationCreateCard(object? body) =>
        _client.Request("POST", "/api/v1/monetization/admin/promotions", body: body);

    /// <summary>PUT /api/v1/monetization/admin/promotions/{id} · operationId: monetization_updateCard · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> MonetizationUpdateCard(string id, object? body) =>
        _client.Request("PUT", "/api/v1/monetization/admin/promotions/{id}", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>DELETE /api/v1/monetization/admin/promotions/{id} · operationId: monetization_removeCard · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> MonetizationRemoveCard(string id) =>
        _client.Request("DELETE", "/api/v1/monetization/admin/promotions/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>POST /api/v1/monetization/admin/promotions/media · operationId: monetization_uploadCardImage · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> MonetizationUploadCardImage(object? body) =>
        _client.Request("POST", "/api/v1/monetization/admin/promotions/media", body: body);

    /// <summary>PUT /api/v1/monetization/admin/promotions/order · operationId: monetization_reorderCards · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> MonetizationReorderCards(object? body) =>
        _client.Request("PUT", "/api/v1/monetization/admin/promotions/order", body: body);

    /// <summary>GET /api/v1/monetization/admin/promotions/preview · operationId: monetization_previewCards · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> MonetizationPreviewCards() =>
        _client.Request("GET", "/api/v1/monetization/admin/promotions/preview");

    /// <summary>GET /api/v1/monetization/banners · operationId: monetization_listBanners · public endpoint (no bearer token required)</summary>
    public Task<object?> MonetizationListBanners() =>
        _client.Request("GET", "/api/v1/monetization/banners");

    /// <summary>GET /api/v1/monetization/featured · operationId: monetization_listFeatured · public endpoint (no bearer token required)</summary>
    public Task<object?> MonetizationListFeatured() =>
        _client.Request("GET", "/api/v1/monetization/featured");

    /// <summary>POST /api/v1/monetization/featured · operationId: monetization_createFeatured · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> MonetizationCreateFeatured(object? body) =>
        _client.Request("POST", "/api/v1/monetization/featured", body: body);

    /// <summary>POST /api/v1/monetization/featured/quote · operationId: monetization_quoteFeatured · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> MonetizationQuoteFeatured(object? body) =>
        _client.Request("POST", "/api/v1/monetization/featured/quote", body: body);

    /// <summary>GET /api/v1/monetization/promotions · operationId: monetization_listCards · public endpoint (no bearer token required)</summary>
    public Task<object?> MonetizationListCards() =>
        _client.Request("GET", "/api/v1/monetization/promotions");

    /// <summary>POST /api/v1/newsletters/campaigns · operationId: newsletter_createCampaign · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> NewsletterCreateCampaign(object? body) =>
        _client.Request("POST", "/api/v1/newsletters/campaigns", body: body);

    /// <summary>POST /api/v1/newsletters/campaigns/{id}/send · operationId: newsletter_sendCampaign · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> NewsletterSendCampaign(string id, object? body) =>
        _client.Request("POST", "/api/v1/newsletters/campaigns/{id}/send", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/newsletters/preview · operationId: newsletter_preview · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> NewsletterPreview(object? body) =>
        _client.Request("POST", "/api/v1/newsletters/preview", body: body);

    /// <summary>GET /api/v1/newsletters/subscribers · operationId: newsletter_subscribers · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> NewsletterSubscribers() =>
        _client.Request("GET", "/api/v1/newsletters/subscribers");

    /// <summary>GET /api/v1/newsletters/subscription · operationId: newsletter_getSubscription · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> NewsletterGetSubscription() =>
        _client.Request("GET", "/api/v1/newsletters/subscription");

    /// <summary>PUT /api/v1/newsletters/subscription · operationId: newsletter_setSubscription · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> NewsletterSetSubscription(object? body) =>
        _client.Request("PUT", "/api/v1/newsletters/subscription", body: body);

    /// <summary>GET /api/v1/newsletters/templates · operationId: newsletter_listTemplates · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> NewsletterListTemplates() =>
        _client.Request("GET", "/api/v1/newsletters/templates");

    /// <summary>POST /api/v1/newsletters/templates · operationId: newsletter_saveTemplate · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> NewsletterSaveTemplate(object? body) =>
        _client.Request("POST", "/api/v1/newsletters/templates", body: body);

    /// <summary>PUT /api/v1/newsletters/templates/{name} · operationId: newsletter_saveTemplate_2 · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> NewsletterSaveTemplate_2(string name, object? body) =>
        _client.Request("PUT", "/api/v1/newsletters/templates/{name}", new Dictionary<string, object?> { ["name"] = name }, body: body);

    /// <summary>DELETE /api/v1/newsletters/templates/{name} · operationId: newsletter_deleteTemplate · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> NewsletterDeleteTemplate(string name) =>
        _client.Request("DELETE", "/api/v1/newsletters/templates/{name}", new Dictionary<string, object?> { ["name"] = name });

    /// <summary>GET /api/v1/ng/admin/certification · operationId: nigerianService_adminCertificationReport · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> NigerianServiceAdminCertificationReport() =>
        _client.Request("GET", "/api/v1/ng/admin/certification");

    /// <summary>POST /api/v1/ng/admin/orders/{id}/provider-refund · operationId: nigerianService_adminProviderRefund · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> NigerianServiceAdminProviderRefund(string id, object? body) =>
        _client.Request("POST", "/api/v1/ng/admin/orders/{id}/provider-refund", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/ng/admin/provider-health · operationId: nigerianService_adminProviderHealth · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> NigerianServiceAdminProviderHealth() =>
        _client.Request("GET", "/api/v1/ng/admin/provider-health");

    /// <summary>POST /api/v1/ng/admin/provider-health/rollup · operationId: nigerianService_adminRunHealthRollup · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> NigerianServiceAdminRunHealthRollup(object? body) =>
        _client.Request("POST", "/api/v1/ng/admin/provider-health/rollup", body: body);

    /// <summary>GET /api/v1/ng/admin/providers/airalo · operationId: nigerianService_adminGetAiraloConfig · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> NigerianServiceAdminGetAiraloConfig() =>
        _client.Request("GET", "/api/v1/ng/admin/providers/airalo");

    /// <summary>PUT /api/v1/ng/admin/providers/airalo · operationId: nigerianService_adminSaveAiraloConfig · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> NigerianServiceAdminSaveAiraloConfig(object? body) =>
        _client.Request("PUT", "/api/v1/ng/admin/providers/airalo", body: body);

    /// <summary>POST /api/v1/ng/admin/providers/airalo/test · operationId: nigerianService_adminTestAiralo · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> NigerianServiceAdminTestAiralo(object? body) =>
        _client.Request("POST", "/api/v1/ng/admin/providers/airalo/test", body: body);

    /// <summary>GET /api/v1/ng/admin/providers/gds · operationId: nigerianService_adminGetGdsConfig · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> NigerianServiceAdminGetGdsConfig() =>
        _client.Request("GET", "/api/v1/ng/admin/providers/gds");

    /// <summary>PUT /api/v1/ng/admin/providers/gds · operationId: nigerianService_adminSaveGdsConfig · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> NigerianServiceAdminSaveGdsConfig(object? body) =>
        _client.Request("PUT", "/api/v1/ng/admin/providers/gds", body: body);

    /// <summary>POST /api/v1/ng/admin/providers/gds/test · operationId: nigerianService_adminTestGds · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> NigerianServiceAdminTestGds(object? body) =>
        _client.Request("POST", "/api/v1/ng/admin/providers/gds/test", body: body);

    /// <summary>GET /api/v1/ng/admin/providers/herosms · operationId: nigerianService_adminGetHerosmsConfig · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> NigerianServiceAdminGetHerosmsConfig() =>
        _client.Request("GET", "/api/v1/ng/admin/providers/herosms");

    /// <summary>PUT /api/v1/ng/admin/providers/herosms · operationId: nigerianService_adminSaveHerosmsConfig · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> NigerianServiceAdminSaveHerosmsConfig(object? body) =>
        _client.Request("PUT", "/api/v1/ng/admin/providers/herosms", body: body);

    /// <summary>POST /api/v1/ng/admin/providers/herosms/test · operationId: nigerianService_adminTestHerosms · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> NigerianServiceAdminTestHerosms(object? body) =>
        _client.Request("POST", "/api/v1/ng/admin/providers/herosms/test", body: body);

    /// <summary>GET /api/v1/ng/admin/providers/reloadly · operationId: nigerianService_adminGetReloadlyConfig · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> NigerianServiceAdminGetReloadlyConfig() =>
        _client.Request("GET", "/api/v1/ng/admin/providers/reloadly");

    /// <summary>PUT /api/v1/ng/admin/providers/reloadly · operationId: nigerianService_adminSaveReloadlyConfig · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> NigerianServiceAdminSaveReloadlyConfig(object? body) =>
        _client.Request("PUT", "/api/v1/ng/admin/providers/reloadly", body: body);

    /// <summary>POST /api/v1/ng/admin/providers/reloadly/test · operationId: nigerianService_adminTestReloadly · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> NigerianServiceAdminTestReloadly(object? body) =>
        _client.Request("POST", "/api/v1/ng/admin/providers/reloadly/test", body: body);

    /// <summary>GET /api/v1/ng/admin/providers/truphone · operationId: nigerianService_adminGetTruphoneConfig · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> NigerianServiceAdminGetTruphoneConfig() =>
        _client.Request("GET", "/api/v1/ng/admin/providers/truphone");

    /// <summary>PUT /api/v1/ng/admin/providers/truphone · operationId: nigerianService_adminSaveTruphoneConfig · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> NigerianServiceAdminSaveTruphoneConfig(object? body) =>
        _client.Request("PUT", "/api/v1/ng/admin/providers/truphone", body: body);

    /// <summary>POST /api/v1/ng/admin/providers/truphone/test · operationId: nigerianService_adminTestTruphone · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> NigerianServiceAdminTestTruphone(object? body) =>
        _client.Request("POST", "/api/v1/ng/admin/providers/truphone/test", body: body);

    /// <summary>GET /api/v1/ng/admin/providers/twilio · operationId: nigerianService_adminGetTwilioConfig · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> NigerianServiceAdminGetTwilioConfig() =>
        _client.Request("GET", "/api/v1/ng/admin/providers/twilio");

    /// <summary>PUT /api/v1/ng/admin/providers/twilio · operationId: nigerianService_adminSaveTwilioConfig · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> NigerianServiceAdminSaveTwilioConfig(object? body) =>
        _client.Request("PUT", "/api/v1/ng/admin/providers/twilio", body: body);

    /// <summary>POST /api/v1/ng/admin/providers/twilio/test · operationId: nigerianService_adminTestTwilio · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> NigerianServiceAdminTestTwilio(object? body) =>
        _client.Request("POST", "/api/v1/ng/admin/providers/twilio/test", body: body);

    /// <summary>GET /api/v1/ng/admin/providers/vonage · operationId: nigerianService_adminGetVonageConfig · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> NigerianServiceAdminGetVonageConfig() =>
        _client.Request("GET", "/api/v1/ng/admin/providers/vonage");

    /// <summary>PUT /api/v1/ng/admin/providers/vonage · operationId: nigerianService_adminSaveVonageConfig · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> NigerianServiceAdminSaveVonageConfig(object? body) =>
        _client.Request("PUT", "/api/v1/ng/admin/providers/vonage", body: body);

    /// <summary>POST /api/v1/ng/admin/providers/vonage/test · operationId: nigerianService_adminTestVonage · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> NigerianServiceAdminTestVonage(object? body) =>
        _client.Request("POST", "/api/v1/ng/admin/providers/vonage/test", body: body);

    /// <summary>GET /api/v1/ng/admin/providers/vtpass · operationId: nigerianService_adminGetVtpassConfig · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> NigerianServiceAdminGetVtpassConfig() =>
        _client.Request("GET", "/api/v1/ng/admin/providers/vtpass");

    /// <summary>PUT /api/v1/ng/admin/providers/vtpass · operationId: nigerianService_adminSaveVtpassConfig · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> NigerianServiceAdminSaveVtpassConfig(object? body) =>
        _client.Request("PUT", "/api/v1/ng/admin/providers/vtpass", body: body);

    /// <summary>POST /api/v1/ng/admin/providers/vtpass/test · operationId: nigerianService_adminTestVtpass · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> NigerianServiceAdminTestVtpass(object? body) =>
        _client.Request("POST", "/api/v1/ng/admin/providers/vtpass/test", body: body);

    /// <summary>GET /api/v1/ng/admin/providers/vtpass/variations · operationId: nigerianService_adminVtpassVariations · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> NigerianServiceAdminVtpassVariations() =>
        _client.Request("GET", "/api/v1/ng/admin/providers/vtpass/variations");

    /// <summary>GET /api/v1/ng/admin/reconciliation · operationId: nigerianService_adminReconciliationDashboard · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> NigerianServiceAdminReconciliationDashboard() =>
        _client.Request("GET", "/api/v1/ng/admin/reconciliation");

    /// <summary>POST /api/v1/ng/admin/reconciliation/run · operationId: nigerianService_adminRunReconciliation · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> NigerianServiceAdminRunReconciliation(object? body) =>
        _client.Request("POST", "/api/v1/ng/admin/reconciliation/run", body: body);

    /// <summary>GET /api/v1/ng/admin/services · operationId: nigerianService_adminListCatalog · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> NigerianServiceAdminListCatalog() =>
        _client.Request("GET", "/api/v1/ng/admin/services");

    /// <summary>PUT /api/v1/ng/admin/services · operationId: nigerianService_adminUpsertCatalog · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> NigerianServiceAdminUpsertCatalog(object? body) =>
        _client.Request("PUT", "/api/v1/ng/admin/services", body: body);

    /// <summary>GET /api/v1/ng/admin/usage · operationId: nigerianService_adminUsage · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> NigerianServiceAdminUsage() =>
        _client.Request("GET", "/api/v1/ng/admin/usage");

    /// <summary>GET /api/v1/ng/flights/admin/bookings · operationId: flightBooking_adminListBookings · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> FlightBookingAdminListBookings() =>
        _client.Request("GET", "/api/v1/ng/flights/admin/bookings");

    /// <summary>GET /api/v1/ng/flights/airlines · operationId: flightBooking_listAirlines · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> FlightBookingListAirlines() =>
        _client.Request("GET", "/api/v1/ng/flights/airlines");

    /// <summary>GET /api/v1/ng/flights/bookings · operationId: flightBooking_listMyBookings · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> FlightBookingListMyBookings() =>
        _client.Request("GET", "/api/v1/ng/flights/bookings");

    /// <summary>POST /api/v1/ng/flights/bookings · operationId: flightBooking_createBooking · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> FlightBookingCreateBooking(object? body) =>
        _client.Request("POST", "/api/v1/ng/flights/bookings", body: body);

    /// <summary>GET /api/v1/ng/flights/bookings/{id} · operationId: flightBooking_getBooking · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> FlightBookingGetBooking(string id) =>
        _client.Request("GET", "/api/v1/ng/flights/bookings/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>POST /api/v1/ng/flights/bookings/{id}/cancel · operationId: flightBooking_cancelBooking · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> FlightBookingCancelBooking(string id, object? body) =>
        _client.Request("POST", "/api/v1/ng/flights/bookings/{id}/cancel", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/ng/flights/bookings/{id}/confirm · operationId: flightBooking_confirmBooking · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> FlightBookingConfirmBooking(string id, object? body) =>
        _client.Request("POST", "/api/v1/ng/flights/bookings/{id}/confirm", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/ng/flights/bookings/{id}/pay · operationId: flightBooking_payBooking · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> FlightBookingPayBooking(string id, object? body) =>
        _client.Request("POST", "/api/v1/ng/flights/bookings/{id}/pay", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/ng/flights/search · operationId: flightBooking_searchFlights · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> FlightBookingSearchFlights() =>
        _client.Request("GET", "/api/v1/ng/flights/search");

    /// <summary>GET /api/v1/ng/orders · operationId: nigerianService_listMyOrders · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> NigerianServiceListMyOrders() =>
        _client.Request("GET", "/api/v1/ng/orders");

    /// <summary>POST /api/v1/ng/orders/{id}/assign-number · operationId: nigerianService_assignNumber · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> NigerianServiceAssignNumber(string id, object? body) =>
        _client.Request("POST", "/api/v1/ng/orders/{id}/assign-number", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/ng/orders/{id}/esim/instructions · operationId: nigerianService_esimInstructions · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> NigerianServiceEsimInstructions(string id) =>
        _client.Request("GET", "/api/v1/ng/orders/{id}/esim/instructions", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>GET /api/v1/ng/orders/{id}/esim/usage · operationId: nigerianService_esimUsage · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> NigerianServiceEsimUsage(string id) =>
        _client.Request("GET", "/api/v1/ng/orders/{id}/esim/usage", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>GET /api/v1/ng/orders/{id}/logs · operationId: nigerianService_orderLogs · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> NigerianServiceOrderLogs(string id) =>
        _client.Request("GET", "/api/v1/ng/orders/{id}/logs", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>POST /api/v1/ng/orders/{id}/payment/confirm · operationId: nigerianService_confirmGatewayPayment · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> NigerianServiceConfirmGatewayPayment(string id, object? body) =>
        _client.Request("POST", "/api/v1/ng/orders/{id}/payment/confirm", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/ng/orders/{id}/payment/resume · operationId: nigerianService_resumeGatewayService · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> NigerianServiceResumeGatewayService(string id, object? body) =>
        _client.Request("POST", "/api/v1/ng/orders/{id}/payment/resume", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/ng/orders/{id}/poll · operationId: nigerianService_pollStatus · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> NigerianServicePollStatus(string id, object? body) =>
        _client.Request("POST", "/api/v1/ng/orders/{id}/poll", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/ng/orders/{id}/release-number · operationId: nigerianService_releaseNumber · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> NigerianServiceReleaseNumber(string id, object? body) =>
        _client.Request("POST", "/api/v1/ng/orders/{id}/release-number", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/ng/orders/{id}/renew-number · operationId: nigerianService_renewNumber · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> NigerianServiceRenewNumber(string id, object? body) =>
        _client.Request("POST", "/api/v1/ng/orders/{id}/renew-number", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/ng/orders/{id}/resume-number · operationId: nigerianService_resumeNumber · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> NigerianServiceResumeNumber(string id, object? body) =>
        _client.Request("POST", "/api/v1/ng/orders/{id}/resume-number", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/ng/orders/{id}/suspend-number · operationId: nigerianService_suspendNumber · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> NigerianServiceSuspendNumber(string id, object? body) =>
        _client.Request("POST", "/api/v1/ng/orders/{id}/suspend-number", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/ng/orders/{id}/top-up · operationId: nigerianService_topUpResource · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> NigerianServiceTopUpResource(string id, object? body) =>
        _client.Request("POST", "/api/v1/ng/orders/{id}/top-up", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/ng/orders/{id}/verify-otp · operationId: nigerianService_verifyOtp · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> NigerianServiceVerifyOtp(string id, object? body) =>
        _client.Request("POST", "/api/v1/ng/orders/{id}/verify-otp", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/ng/services · operationId: nigerianService_listCatalog · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> NigerianServiceListCatalog() =>
        _client.Request("GET", "/api/v1/ng/services");

    /// <summary>GET /api/v1/ng/services/esim/packages · operationId: nigerianService_listEsimPackages · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> NigerianServiceListEsimPackages() =>
        _client.Request("GET", "/api/v1/ng/services/esim/packages");

    /// <summary>POST /api/v1/ng/services/gateway-checkout · operationId: nigerianService_gatewayCheckout · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> NigerianServiceGatewayCheckout(object? body) =>
        _client.Request("POST", "/api/v1/ng/services/gateway-checkout", body: body);

    /// <summary>GET /api/v1/ng/services/phone-numbers/search · operationId: nigerianService_searchPhoneNumbers · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> NigerianServiceSearchPhoneNumbers() =>
        _client.Request("GET", "/api/v1/ng/services/phone-numbers/search");

    /// <summary>POST /api/v1/ng/services/purchase · operationId: nigerianService_purchase · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> NigerianServicePurchase(object? body) =>
        _client.Request("POST", "/api/v1/ng/services/purchase", body: body);

    /// <summary>POST /api/v1/ng/services/quote · operationId: nigerianService_quote · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> NigerianServiceQuote(object? body) =>
        _client.Request("POST", "/api/v1/ng/services/quote", body: body);

    /// <summary>POST /api/v1/ng/services/vtpass/verify · operationId: nigerianService_verifyVtpassDestination · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> NigerianServiceVerifyVtpassDestination(object? body) =>
        _client.Request("POST", "/api/v1/ng/services/vtpass/verify", body: body);

    /// <summary>POST /api/v1/ng/webhooks/{provider} · operationId: nigerianService_providerWebhook · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> NigerianServiceProviderWebhook(string provider, object? body) =>
        _client.Request("POST", "/api/v1/ng/webhooks/{provider}", new Dictionary<string, object?> { ["provider"] = provider }, body: body);

    /// <summary>GET /api/v1/notification-center/inbox · operationId: notificationCenter_inbox · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> NotificationCenterInbox() =>
        _client.Request("GET", "/api/v1/notification-center/inbox");

    /// <summary>POST /api/v1/notification-center/inbox/{notificationId}/read · operationId: notificationCenter_markRead · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> NotificationCenterMarkRead(string notificationId, object? body) =>
        _client.Request("POST", "/api/v1/notification-center/inbox/{notificationId}/read", new Dictionary<string, object?> { ["notificationId"] = notificationId }, body: body);

    /// <summary>GET /api/v1/notification-center/templates · operationId: notificationCenter_listTemplates · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> NotificationCenterListTemplates() =>
        _client.Request("GET", "/api/v1/notification-center/templates");

    /// <summary>POST /api/v1/notification-center/templates · operationId: notificationCenter_createTemplate · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> NotificationCenterCreateTemplate(object? body) =>
        _client.Request("POST", "/api/v1/notification-center/templates", body: body);

    /// <summary>GET /api/v1/notification-center/timeline/{entityType}/{entityId} · operationId: notificationCenter_timeline · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> NotificationCenterTimeline(string entityType, string entityId) =>
        _client.Request("GET", "/api/v1/notification-center/timeline/{entityType}/{entityId}", new Dictionary<string, object?> { ["entityType"] = entityType, ["entityId"] = entityId });

    /// <summary>POST /api/v1/notification-center/timeline/{entityType}/{entityId} · operationId: notificationCenter_appendTimeline · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> NotificationCenterAppendTimeline(string entityType, string entityId, object? body) =>
        _client.Request("POST", "/api/v1/notification-center/timeline/{entityType}/{entityId}", new Dictionary<string, object?> { ["entityType"] = entityType, ["entityId"] = entityId }, body: body);

    /// <summary>GET /api/v1/notifications · operationId: notification_getMyNotifications · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> NotificationGetMyNotifications() =>
        _client.Request("GET", "/api/v1/notifications");

    /// <summary>DELETE /api/v1/notifications/{id} · operationId: notification_deleteNotification · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> NotificationDeleteNotification(string id) =>
        _client.Request("DELETE", "/api/v1/notifications/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>POST /api/v1/notifications/{id}/archive · operationId: notification_archive · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> NotificationArchive(string id, object? body) =>
        _client.Request("POST", "/api/v1/notifications/{id}/archive", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/notifications/{id}/read · operationId: notification_markRead_2 · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> NotificationMarkRead_2(string id, object? body) =>
        _client.Request("POST", "/api/v1/notifications/{id}/read", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>PUT /api/v1/notifications/{id}/read · operationId: notification_markRead · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> NotificationMarkRead(string id, object? body) =>
        _client.Request("PUT", "/api/v1/notifications/{id}/read", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/notifications/{id}/unarchive · operationId: notification_unarchive · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> NotificationUnarchive(string id, object? body) =>
        _client.Request("POST", "/api/v1/notifications/{id}/unarchive", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/notifications/archive-all · operationId: notification_archiveAll · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> NotificationArchiveAll(object? body) =>
        _client.Request("POST", "/api/v1/notifications/archive-all", body: body);

    /// <summary>GET /api/v1/notifications/history · operationId: notification_history · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> NotificationHistory() =>
        _client.Request("GET", "/api/v1/notifications/history");

    /// <summary>GET /api/v1/notifications/preferences · operationId: notification_getPreferences · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> NotificationGetPreferences() =>
        _client.Request("GET", "/api/v1/notifications/preferences");

    /// <summary>PUT /api/v1/notifications/preferences · operationId: notification_updatePreference · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> NotificationUpdatePreference(object? body) =>
        _client.Request("PUT", "/api/v1/notifications/preferences", body: body);

    /// <summary>GET /api/v1/notifications/push/public-key · operationId: notification_getPushPublicKey · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> NotificationGetPushPublicKey() =>
        _client.Request("GET", "/api/v1/notifications/push/public-key");

    /// <summary>POST /api/v1/notifications/push/subscribe · operationId: notification_registerPushSubscription · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> NotificationRegisterPushSubscription(object? body) =>
        _client.Request("POST", "/api/v1/notifications/push/subscribe", body: body);

    /// <summary>GET /api/v1/notifications/push/subscriptions · operationId: notification_listPushSubscriptions · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> NotificationListPushSubscriptions() =>
        _client.Request("GET", "/api/v1/notifications/push/subscriptions");

    /// <summary>DELETE /api/v1/notifications/push/subscriptions/{id} · operationId: notification_removePushSubscription · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> NotificationRemovePushSubscription(string id) =>
        _client.Request("DELETE", "/api/v1/notifications/push/subscriptions/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>POST /api/v1/notifications/push/test · operationId: notification_sendTestPush · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> NotificationSendTestPush(object? body) =>
        _client.Request("POST", "/api/v1/notifications/push/test", body: body);

    /// <summary>POST /api/v1/notifications/read-all · operationId: notification_markAllRead · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> NotificationMarkAllRead(object? body) =>
        _client.Request("POST", "/api/v1/notifications/read-all", body: body);

    /// <summary>GET /api/v1/observability/anomalies · operationId: observability_anomalies · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ObservabilityAnomalies() =>
        _client.Request("GET", "/api/v1/observability/anomalies");

    /// <summary>POST /api/v1/observability/health · operationId: observability_health · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ObservabilityHealth(object? body) =>
        _client.Request("POST", "/api/v1/observability/health", body: body);

    /// <summary>POST /api/v1/observability/logs · operationId: observability_createLog · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ObservabilityCreateLog(object? body) =>
        _client.Request("POST", "/api/v1/observability/logs", body: body);

    /// <summary>GET /api/v1/observability/metrics · operationId: observability_get_metrics · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ObservabilityGetMetrics() =>
        _client.Request("GET", "/api/v1/observability/metrics");

    /// <summary>POST /api/v1/observability/metrics · operationId: observability_createMetric · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ObservabilityCreateMetric(object? body) =>
        _client.Request("POST", "/api/v1/observability/metrics", body: body);

    /// <summary>GET /api/v1/observability/summary · operationId: observability_summary · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ObservabilitySummary() =>
        _client.Request("GET", "/api/v1/observability/summary");

    /// <summary>GET /api/v1/omnichannel/channels · operationId: omnichannel_listChannels · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> OmnichannelListChannels() =>
        _client.Request("GET", "/api/v1/omnichannel/channels");

    /// <summary>POST /api/v1/omnichannel/channels · operationId: omnichannel_createChannel · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> OmnichannelCreateChannel(object? body) =>
        _client.Request("POST", "/api/v1/omnichannel/channels", body: body);

    /// <summary>POST /api/v1/omnichannel/channels/{channelId}/inventory-sync · operationId: omnichannel_syncInventory · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> OmnichannelSyncInventory(string channelId, object? body) =>
        _client.Request("POST", "/api/v1/omnichannel/channels/{channelId}/inventory-sync", new Dictionary<string, object?> { ["channelId"] = channelId }, body: body);

    /// <summary>GET /api/v1/omnichannel/channels/{channelId}/orders · operationId: omnichannel_channelOrders_2 · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> OmnichannelChannelOrders_2(string channelId) =>
        _client.Request("GET", "/api/v1/omnichannel/channels/{channelId}/orders", new Dictionary<string, object?> { ["channelId"] = channelId });

    /// <summary>GET /api/v1/omnichannel/orders · operationId: omnichannel_channelOrders · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> OmnichannelChannelOrders() =>
        _client.Request("GET", "/api/v1/omnichannel/orders");

    /// <summary>POST /api/v1/operations/certification/issue · operationId: operations_issueCert · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> OperationsIssueCert(object? body) =>
        _client.Request("POST", "/api/v1/operations/certification/issue", body: body);

    /// <summary>GET /api/v1/operations/certification/mine · operationId: operations_myCerts · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> OperationsMyCerts() =>
        _client.Request("GET", "/api/v1/operations/certification/mine");

    /// <summary>GET /api/v1/operations/certification/programs · operationId: operations_listPrograms · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> OperationsListPrograms() =>
        _client.Request("GET", "/api/v1/operations/certification/programs");

    /// <summary>POST /api/v1/operations/certification/programs · operationId: operations_createProgram · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> OperationsCreateProgram(object? body) =>
        _client.Request("POST", "/api/v1/operations/certification/programs", body: body);

    /// <summary>GET /api/v1/operations/compliance/checks · operationId: operations_listChecks · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> OperationsListChecks() =>
        _client.Request("GET", "/api/v1/operations/compliance/checks");

    /// <summary>POST /api/v1/operations/compliance/checks · operationId: operations_createCheck · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> OperationsCreateCheck(object? body) =>
        _client.Request("POST", "/api/v1/operations/compliance/checks", body: body);

    /// <summary>PUT /api/v1/operations/compliance/checks/{id}/resolve · operationId: operations_resolveCheck · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> OperationsResolveCheck(string id, object? body) =>
        _client.Request("PUT", "/api/v1/operations/compliance/checks/{id}/resolve", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/operations/procurement · operationId: operations_listProcurement · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> OperationsListProcurement() =>
        _client.Request("GET", "/api/v1/operations/procurement");

    /// <summary>POST /api/v1/operations/procurement · operationId: operations_createProcurement · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> OperationsCreateProcurement(object? body) =>
        _client.Request("POST", "/api/v1/operations/procurement", body: body);

    /// <summary>GET /api/v1/operations/suppliers · operationId: operations_listSuppliers · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> OperationsListSuppliers() =>
        _client.Request("GET", "/api/v1/operations/suppliers");

    /// <summary>POST /api/v1/operations/suppliers · operationId: operations_createSupplier · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> OperationsCreateSupplier(object? body) =>
        _client.Request("POST", "/api/v1/operations/suppliers", body: body);

    /// <summary>GET /api/v1/operations/tax/rules · operationId: operations_listTax · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> OperationsListTax() =>
        _client.Request("GET", "/api/v1/operations/tax/rules");

    /// <summary>POST /api/v1/operations/tax/rules · operationId: operations_upsertTax · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> OperationsUpsertTax(object? body) =>
        _client.Request("POST", "/api/v1/operations/tax/rules", body: body);

    /// <summary>GET /api/v1/orders · operationId: order_listOrders · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> OrderListOrders() =>
        _client.Request("GET", "/api/v1/orders");

    /// <summary>POST /api/v1/orders · operationId: order_createOrder · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> OrderCreateOrder(object? body) =>
        _client.Request("POST", "/api/v1/orders", body: body);

    /// <summary>GET /api/v1/orders/{id} · operationId: order_getOrder · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> OrderGetOrder(string id) =>
        _client.Request("GET", "/api/v1/orders/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>POST /api/v1/orders/{id}/cancel · operationId: order_cancelOrder · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> OrderCancelOrder(string id, object? body) =>
        _client.Request("POST", "/api/v1/orders/{id}/cancel", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/orders/{id}/confirm-delivery · operationId: order_confirmOrderDelivery · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> OrderConfirmOrderDelivery(string id, object? body) =>
        _client.Request("POST", "/api/v1/orders/{id}/confirm-delivery", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/orders/{id}/receipt · operationId: order_getOrderReceipt · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> OrderGetOrderReceipt(string id) =>
        _client.Request("GET", "/api/v1/orders/{id}/receipt", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>PUT /api/v1/orders/{id}/status · operationId: order_updateOrderStatus · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> OrderUpdateOrderStatus(string id, object? body) =>
        _client.Request("PUT", "/api/v1/orders/{id}/status", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/organizations/members · operationId: organizationBuilder_addMember · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> OrganizationBuilderAddMember(object? body) =>
        _client.Request("POST", "/api/v1/organizations/members", body: body);

    /// <summary>GET /api/v1/organizations/organizations · operationId: organizationBuilder_listOrgs · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> OrganizationBuilderListOrgs() =>
        _client.Request("GET", "/api/v1/organizations/organizations");

    /// <summary>POST /api/v1/organizations/organizations · operationId: organizationBuilder_createOrg · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> OrganizationBuilderCreateOrg(object? body) =>
        _client.Request("POST", "/api/v1/organizations/organizations", body: body);

    /// <summary>GET /api/v1/organizations/organizations/{orgId}/members · operationId: organizationBuilder_listMembers · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> OrganizationBuilderListMembers(string orgId) =>
        _client.Request("GET", "/api/v1/organizations/organizations/{orgId}/members", new Dictionary<string, object?> { ["orgId"] = orgId });

    /// <summary>POST /api/v1/organizations/units · operationId: organizationBuilder_addUnit · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> OrganizationBuilderAddUnit(object? body) =>
        _client.Request("POST", "/api/v1/organizations/units", body: body);

    /// <summary>GET /api/v1/pages · operationId: pageBuilder_listPages · public endpoint (no bearer token required)</summary>
    public Task<object?> PageBuilderListPages() =>
        _client.Request("GET", "/api/v1/pages");

    /// <summary>POST /api/v1/pages · operationId: pageBuilder_createPage · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PageBuilderCreatePage(object? body) =>
        _client.Request("POST", "/api/v1/pages", body: body);

    /// <summary>PUT /api/v1/pages/{id}/blocks · operationId: pageBuilder_setBlocks · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PageBuilderSetBlocks(string id, object? body) =>
        _client.Request("PUT", "/api/v1/pages/{id}/blocks", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>PUT /api/v1/pages/{id}/publish · operationId: pageBuilder_publishPage · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PageBuilderPublishPage(string id, object? body) =>
        _client.Request("PUT", "/api/v1/pages/{id}/publish", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/pages/{slug} · operationId: pageBuilder_getPage · public endpoint (no bearer token required)</summary>
    public Task<object?> PageBuilderGetPage(string slug) =>
        _client.Request("GET", "/api/v1/pages/{slug}", new Dictionary<string, object?> { ["slug"] = slug });

    /// <summary>GET /api/v1/partners/certifications · operationId: partnerEcosystem_listCertifications · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PartnerEcosystemListCertifications() =>
        _client.Request("GET", "/api/v1/partners/certifications");

    /// <summary>POST /api/v1/partners/certifications · operationId: partnerEcosystem_certifyPartner · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PartnerEcosystemCertifyPartner(object? body) =>
        _client.Request("POST", "/api/v1/partners/certifications", body: body);

    /// <summary>GET /api/v1/partners/partners · operationId: partnerEcosystem_listPartners · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PartnerEcosystemListPartners() =>
        _client.Request("GET", "/api/v1/partners/partners");

    /// <summary>POST /api/v1/partners/partners · operationId: partnerEcosystem_createPartner · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PartnerEcosystemCreatePartner(object? body) =>
        _client.Request("POST", "/api/v1/partners/partners", body: body);

    /// <summary>GET /api/v1/payment-intent-engine/attempts · operationId: paymentIntentEngine_listAttempts · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PaymentIntentEngineListAttempts() =>
        _client.Request("GET", "/api/v1/payment-intent-engine/attempts");

    /// <summary>POST /api/v1/payment-intent-engine/attempts · operationId: paymentIntentEngine_recordAttempt · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PaymentIntentEngineRecordAttempt(object? body) =>
        _client.Request("POST", "/api/v1/payment-intent-engine/attempts", body: body);

    /// <summary>GET /api/v1/payment-intent-engine/currencies · operationId: paymentIntentEngine_listCurrencies · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PaymentIntentEngineListCurrencies() =>
        _client.Request("GET", "/api/v1/payment-intent-engine/currencies");

    /// <summary>POST /api/v1/payment-intent-engine/currencies · operationId: paymentIntentEngine_upsertCurrency · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PaymentIntentEngineUpsertCurrency(object? body) =>
        _client.Request("POST", "/api/v1/payment-intent-engine/currencies", body: body);

    /// <summary>GET /api/v1/payment-intent-engine/disputes · operationId: paymentIntentEngine_listDisputes · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PaymentIntentEngineListDisputes() =>
        _client.Request("GET", "/api/v1/payment-intent-engine/disputes");

    /// <summary>POST /api/v1/payment-intent-engine/disputes · operationId: paymentIntentEngine_createDispute · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PaymentIntentEngineCreateDispute(object? body) =>
        _client.Request("POST", "/api/v1/payment-intent-engine/disputes", body: body);

    /// <summary>POST /api/v1/payment-intent-engine/disputes/{id}/resolve · operationId: paymentIntentEngine_resolveDispute · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PaymentIntentEngineResolveDispute(string id, object? body) =>
        _client.Request("POST", "/api/v1/payment-intent-engine/disputes/{id}/resolve", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/payment-intent-engine/geo-rules · operationId: paymentIntentEngine_listGeoRules · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PaymentIntentEngineListGeoRules() =>
        _client.Request("GET", "/api/v1/payment-intent-engine/geo-rules");

    /// <summary>POST /api/v1/payment-intent-engine/geo-rules · operationId: paymentIntentEngine_createGeoRule · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PaymentIntentEngineCreateGeoRule(object? body) =>
        _client.Request("POST", "/api/v1/payment-intent-engine/geo-rules", body: body);

    /// <summary>GET /api/v1/payment-intent-engine/health · operationId: paymentIntentEngine_listHealth · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PaymentIntentEngineListHealth() =>
        _client.Request("GET", "/api/v1/payment-intent-engine/health");

    /// <summary>POST /api/v1/payment-intent-engine/health · operationId: paymentIntentEngine_recordHealth · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PaymentIntentEngineRecordHealth(object? body) =>
        _client.Request("POST", "/api/v1/payment-intent-engine/health", body: body);

    /// <summary>GET /api/v1/payment-intent-engine/intents · operationId: paymentIntentEngine_listIntents · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PaymentIntentEngineListIntents() =>
        _client.Request("GET", "/api/v1/payment-intent-engine/intents");

    /// <summary>POST /api/v1/payment-intent-engine/intents · operationId: paymentIntentEngine_createIntent · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PaymentIntentEngineCreateIntent(object? body) =>
        _client.Request("POST", "/api/v1/payment-intent-engine/intents", body: body);

    /// <summary>POST /api/v1/payment-intent-engine/intents/{id}/confirm · operationId: paymentExecution_confirmIntent · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PaymentExecutionConfirmIntent(string id, object? body) =>
        _client.Request("POST", "/api/v1/payment-intent-engine/intents/{id}/confirm", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/payment-intent-engine/intents/{id}/execute · operationId: paymentExecution_executeIntent · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PaymentExecutionExecuteIntent(string id, object? body) =>
        _client.Request("POST", "/api/v1/payment-intent-engine/intents/{id}/execute", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/payment-intent-engine/intents/{id}/provider · operationId: paymentIntentEngine_selectProvider · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PaymentIntentEngineSelectProvider(string id, object? body) =>
        _client.Request("POST", "/api/v1/payment-intent-engine/intents/{id}/provider", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>PATCH /api/v1/payment-intent-engine/intents/{id}/status · operationId: paymentIntentEngine_updateStatus · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PaymentIntentEngineUpdateStatus(string id, object? body) =>
        _client.Request("PATCH", "/api/v1/payment-intent-engine/intents/{id}/status", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/payment-intent-engine/providers · operationId: paymentIntentEngine_listProviders · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PaymentIntentEngineListProviders() =>
        _client.Request("GET", "/api/v1/payment-intent-engine/providers");

    /// <summary>POST /api/v1/payment-intent-engine/providers · operationId: paymentIntentEngine_upsertProvider · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PaymentIntentEngineUpsertProvider(object? body) =>
        _client.Request("POST", "/api/v1/payment-intent-engine/providers", body: body);

    /// <summary>GET /api/v1/payment-intent-engine/providers/execution · operationId: paymentExecution_executionModes · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PaymentExecutionExecutionModes() =>
        _client.Request("GET", "/api/v1/payment-intent-engine/providers/execution");

    /// <summary>POST /api/v1/payment-intent-engine/providers/sync · operationId: paymentExecution_syncProviders · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PaymentExecutionSyncProviders(object? body) =>
        _client.Request("POST", "/api/v1/payment-intent-engine/providers/sync", body: body);

    /// <summary>GET /api/v1/payment-intent-engine/reconciliation · operationId: paymentIntentEngine_listReconciliations · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PaymentIntentEngineListReconciliations() =>
        _client.Request("GET", "/api/v1/payment-intent-engine/reconciliation");

    /// <summary>POST /api/v1/payment-intent-engine/reconciliation · operationId: paymentIntentEngine_createReconciliation · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PaymentIntentEngineCreateReconciliation(object? body) =>
        _client.Request("POST", "/api/v1/payment-intent-engine/reconciliation", body: body);

    /// <summary>GET /api/v1/payment-intent-engine/reconciliation-cases · operationId: paymentIntentEngine_listReconCases · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PaymentIntentEngineListReconCases() =>
        _client.Request("GET", "/api/v1/payment-intent-engine/reconciliation-cases");

    /// <summary>POST /api/v1/payment-intent-engine/reconciliation-cases · operationId: paymentIntentEngine_createReconCase · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PaymentIntentEngineCreateReconCase(object? body) =>
        _client.Request("POST", "/api/v1/payment-intent-engine/reconciliation-cases", body: body);

    /// <summary>POST /api/v1/payment-intent-engine/reconciliation-cases/{id}/resolve · operationId: paymentIntentEngine_resolveReconCase · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PaymentIntentEngineResolveReconCase(string id, object? body) =>
        _client.Request("POST", "/api/v1/payment-intent-engine/reconciliation-cases/{id}/resolve", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/payment-intent-engine/webhooks · operationId: paymentIntentEngine_listWebhooks · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PaymentIntentEngineListWebhooks() =>
        _client.Request("GET", "/api/v1/payment-intent-engine/webhooks");

    /// <summary>POST /api/v1/payment-intent-engine/webhooks · operationId: paymentIntentEngine_ingestWebhook · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PaymentIntentEngineIngestWebhook(object? body) =>
        _client.Request("POST", "/api/v1/payment-intent-engine/webhooks", body: body);

    /// <summary>POST /api/v1/payment-intent-engine/webhooks/{id}/processed · operationId: paymentIntentEngine_markWebhookProcessed · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PaymentIntentEngineMarkWebhookProcessed(string id, object? body) =>
        _client.Request("POST", "/api/v1/payment-intent-engine/webhooks/{id}/processed", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/payment-intent-engine/webhooks/{provider} · operationId: paymentExecution_engineWebhook_2 · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PaymentExecutionEngineWebhook_2(string provider) =>
        _client.Request("GET", "/api/v1/payment-intent-engine/webhooks/{provider}", new Dictionary<string, object?> { ["provider"] = provider });

    /// <summary>POST /api/v1/payment-intent-engine/webhooks/{provider} · operationId: paymentExecution_engineWebhook · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PaymentExecutionEngineWebhook(string provider, object? body) =>
        _client.Request("POST", "/api/v1/payment-intent-engine/webhooks/{provider}", new Dictionary<string, object?> { ["provider"] = provider }, body: body);

    /// <summary>GET /api/v1/payments/gateways · operationId: payment_listConfiguredGateways · public endpoint (no bearer token required)</summary>
    public Task<object?> PaymentListConfiguredGateways() =>
        _client.Request("GET", "/api/v1/payments/gateways");

    /// <summary>POST /api/v1/payments/initialize · operationId: payment_initializePayment · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PaymentInitializePayment(object? body) =>
        _client.Request("POST", "/api/v1/payments/initialize", body: body);

    /// <summary>GET /api/v1/payments/transactions · operationId: payment_myTransactions · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PaymentMyTransactions() =>
        _client.Request("GET", "/api/v1/payments/transactions");

    /// <summary>GET /api/v1/payments/verify · operationId: payment_verifyPayment · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PaymentVerifyPayment() =>
        _client.Request("GET", "/api/v1/payments/verify");

    /// <summary>GET /api/v1/payments/webhook/{gateway} · operationId: payment_webhook_2 · public endpoint (no bearer token required)</summary>
    public Task<object?> PaymentWebhook_2(string gateway) =>
        _client.Request("GET", "/api/v1/payments/webhook/{gateway}", new Dictionary<string, object?> { ["gateway"] = gateway });

    /// <summary>POST /api/v1/payments/webhook/{gateway} · operationId: payment_webhook · public endpoint (no bearer token required)</summary>
    public Task<object?> PaymentWebhook(string gateway, object? body) =>
        _client.Request("POST", "/api/v1/payments/webhook/{gateway}", new Dictionary<string, object?> { ["gateway"] = gateway }, body: body);

    /// <summary>GET /api/v1/pharmacy · operationId: pharmacy_getHealthcareOverview · public endpoint (no bearer token required)</summary>
    public Task<object?> PharmacyGetHealthcareOverview() =>
        _client.Request("GET", "/api/v1/pharmacy");

    /// <summary>GET /api/v1/pharmacy/admin/audit/access · operationId: pharmacy_adminAccessLogs · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PharmacyAdminAccessLogs() =>
        _client.Request("GET", "/api/v1/pharmacy/admin/audit/access");

    /// <summary>GET /api/v1/pharmacy/admin/audit/decisions · operationId: pharmacy_adminReviewDecisions · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PharmacyAdminReviewDecisions() =>
        _client.Request("GET", "/api/v1/pharmacy/admin/audit/decisions");

    /// <summary>GET /api/v1/pharmacy/admin/audit/verify · operationId: pharmacy_adminVerifyAuditChain · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PharmacyAdminVerifyAuditChain() =>
        _client.Request("GET", "/api/v1/pharmacy/admin/audit/verify");

    /// <summary>POST /api/v1/pharmacy/admin/credentials/{credentialId}/review · operationId: pharmacy_adminReviewCredential · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PharmacyAdminReviewCredential(string credentialId, object? body) =>
        _client.Request("POST", "/api/v1/pharmacy/admin/credentials/{credentialId}/review", new Dictionary<string, object?> { ["credentialId"] = credentialId }, body: body);

    /// <summary>GET /api/v1/pharmacy/admin/expiring-credentials · operationId: pharmacy_adminExpiringCredentials · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PharmacyAdminExpiringCredentials() =>
        _client.Request("GET", "/api/v1/pharmacy/admin/expiring-credentials");

    /// <summary>GET /api/v1/pharmacy/admin/incidents · operationId: pharmacy_adminListIncidents · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PharmacyAdminListIncidents() =>
        _client.Request("GET", "/api/v1/pharmacy/admin/incidents");

    /// <summary>GET /api/v1/pharmacy/admin/incidents/{ref} · operationId: pharmacy_adminGetIncident · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PharmacyAdminGetIncident(string @ref) =>
        _client.Request("GET", "/api/v1/pharmacy/admin/incidents/{ref}", new Dictionary<string, object?> { ["ref"] = @ref });

    /// <summary>POST /api/v1/pharmacy/admin/incidents/{ref}/action · operationId: pharmacy_adminActOnIncident · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PharmacyAdminActOnIncident(string @ref, object? body) =>
        _client.Request("POST", "/api/v1/pharmacy/admin/incidents/{ref}/action", new Dictionary<string, object?> { ["ref"] = @ref }, body: body);

    /// <summary>GET /api/v1/pharmacy/admin/incidents/stats · operationId: pharmacy_adminIncidentStats · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PharmacyAdminIncidentStats() =>
        _client.Request("GET", "/api/v1/pharmacy/admin/incidents/stats");

    /// <summary>GET /api/v1/pharmacy/admin/medicines · operationId: pharmacy_adminListMedicines · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PharmacyAdminListMedicines() =>
        _client.Request("GET", "/api/v1/pharmacy/admin/medicines");

    /// <summary>POST /api/v1/pharmacy/admin/medicines/{medicineId}/review · operationId: pharmacy_adminReviewMedicine · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PharmacyAdminReviewMedicine(string medicineId, object? body) =>
        _client.Request("POST", "/api/v1/pharmacy/admin/medicines/{medicineId}/review", new Dictionary<string, object?> { ["medicineId"] = medicineId }, body: body);

    /// <summary>GET /api/v1/pharmacy/admin/providers · operationId: pharmacy_adminListProviders · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PharmacyAdminListProviders() =>
        _client.Request("GET", "/api/v1/pharmacy/admin/providers");

    /// <summary>POST /api/v1/pharmacy/admin/providers/{providerId}/review · operationId: pharmacy_adminReviewProvider · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PharmacyAdminReviewProvider(string providerId, object? body) =>
        _client.Request("POST", "/api/v1/pharmacy/admin/providers/{providerId}/review", new Dictionary<string, object?> { ["providerId"] = providerId }, body: body);

    /// <summary>GET /api/v1/pharmacy/admin/regions · operationId: pharmacy_adminListRegions · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PharmacyAdminListRegions() =>
        _client.Request("GET", "/api/v1/pharmacy/admin/regions");

    /// <summary>PUT /api/v1/pharmacy/admin/regions · operationId: pharmacy_adminUpsertRegion · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PharmacyAdminUpsertRegion(object? body) =>
        _client.Request("PUT", "/api/v1/pharmacy/admin/regions", body: body);

    /// <summary>POST /api/v1/pharmacy/admin/regions/{countryCode}/suspend · operationId: pharmacy_adminSuspendRegion · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PharmacyAdminSuspendRegion(string countryCode, object? body) =>
        _client.Request("POST", "/api/v1/pharmacy/admin/regions/{countryCode}/suspend", new Dictionary<string, object?> { ["countryCode"] = countryCode }, body: body);

    /// <summary>GET /api/v1/pharmacy/admin/services · operationId: pharmacy_adminListServices · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PharmacyAdminListServices() =>
        _client.Request("GET", "/api/v1/pharmacy/admin/services");

    /// <summary>POST /api/v1/pharmacy/admin/services/{serviceUid}/review · operationId: pharmacy_adminReviewService · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PharmacyAdminReviewService(string serviceUid, object? body) =>
        _client.Request("POST", "/api/v1/pharmacy/admin/services/{serviceUid}/review", new Dictionary<string, object?> { ["serviceUid"] = serviceUid }, body: body);

    /// <summary>GET /api/v1/pharmacy/admin/stats · operationId: pharmacy_adminHealthcareStats · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PharmacyAdminHealthcareStats() =>
        _client.Request("GET", "/api/v1/pharmacy/admin/stats");

    /// <summary>POST /api/v1/pharmacy/admin/sweep · operationId: pharmacy_adminRunHealthcareSweep · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PharmacyAdminRunHealthcareSweep(object? body) =>
        _client.Request("POST", "/api/v1/pharmacy/admin/sweep", body: body);

    /// <summary>GET /api/v1/pharmacy/assistant · operationId: pharmacy_healthAssistantCapabilities · public endpoint (no bearer token required)</summary>
    public Task<object?> PharmacyHealthAssistantCapabilities() =>
        _client.Request("GET", "/api/v1/pharmacy/assistant");

    /// <summary>POST /api/v1/pharmacy/assistant · operationId: pharmacy_askHealthAssistant · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PharmacyAskHealthAssistant(object? body) =>
        _client.Request("POST", "/api/v1/pharmacy/assistant", body: body);

    /// <summary>GET /api/v1/pharmacy/availability · operationId: pharmacy_getHealthcareAvailability · public endpoint (no bearer token required)</summary>
    public Task<object?> PharmacyGetHealthcareAvailability() =>
        _client.Request("GET", "/api/v1/pharmacy/availability");

    /// <summary>GET /api/v1/pharmacy/benefits · operationId: pharmacy_getBenefits · public endpoint (no bearer token required)</summary>
    public Task<object?> PharmacyGetBenefits() =>
        _client.Request("GET", "/api/v1/pharmacy/benefits");

    /// <summary>POST /api/v1/pharmacy/benefits/check · operationId: pharmacy_checkBenefits · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PharmacyCheckBenefits(object? body) =>
        _client.Request("POST", "/api/v1/pharmacy/benefits/check", body: body);

    /// <summary>GET /api/v1/pharmacy/consents · operationId: pharmacy_getMyHealthcareConsents · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PharmacyGetMyHealthcareConsents() =>
        _client.Request("GET", "/api/v1/pharmacy/consents");

    /// <summary>POST /api/v1/pharmacy/consents · operationId: pharmacy_setMyHealthcareConsent · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PharmacySetMyHealthcareConsent(object? body) =>
        _client.Request("POST", "/api/v1/pharmacy/consents", body: body);

    /// <summary>POST /api/v1/pharmacy/documents · operationId: pharmacy_uploadHealthcareDocument · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PharmacyUploadHealthcareDocument(object? body) =>
        _client.Request("POST", "/api/v1/pharmacy/documents", body: body);

    /// <summary>GET /api/v1/pharmacy/education · operationId: pharmacy_listEducation · public endpoint (no bearer token required)</summary>
    public Task<object?> PharmacyListEducation() =>
        _client.Request("GET", "/api/v1/pharmacy/education");

    /// <summary>GET /api/v1/pharmacy/education/{slug} · operationId: pharmacy_getEducationArticle · public endpoint (no bearer token required)</summary>
    public Task<object?> PharmacyGetEducationArticle(string slug) =>
        _client.Request("GET", "/api/v1/pharmacy/education/{slug}", new Dictionary<string, object?> { ["slug"] = slug });

    /// <summary>POST /api/v1/pharmacy/incidents · operationId: pharmacy_reportIncident · public endpoint (no bearer token required)</summary>
    public Task<object?> PharmacyReportIncident(object? body) =>
        _client.Request("POST", "/api/v1/pharmacy/incidents", body: body);

    /// <summary>GET /api/v1/pharmacy/incidents/mine · operationId: pharmacy_listMyIncidents · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PharmacyListMyIncidents() =>
        _client.Request("GET", "/api/v1/pharmacy/incidents/mine");

    /// <summary>GET /api/v1/pharmacy/medicines · operationId: pharmacy_listHealthcareMedicines · public endpoint (no bearer token required)</summary>
    public Task<object?> PharmacyListHealthcareMedicines() =>
        _client.Request("GET", "/api/v1/pharmacy/medicines");

    /// <summary>GET /api/v1/pharmacy/medicines/{productId} · operationId: pharmacy_getHealthcareMedicine · public endpoint (no bearer token required)</summary>
    public Task<object?> PharmacyGetHealthcareMedicine(string productId) =>
        _client.Request("GET", "/api/v1/pharmacy/medicines/{productId}", new Dictionary<string, object?> { ["productId"] = productId });

    /// <summary>GET /api/v1/pharmacy/orders · operationId: pharmacy_listMyPharmacyOrders · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PharmacyListMyPharmacyOrders() =>
        _client.Request("GET", "/api/v1/pharmacy/orders");

    /// <summary>POST /api/v1/pharmacy/orders/{orderId}/cancel · operationId: pharmacy_cancelPharmacyOrder · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PharmacyCancelPharmacyOrder(string orderId, object? body) =>
        _client.Request("POST", "/api/v1/pharmacy/orders/{orderId}/cancel", new Dictionary<string, object?> { ["orderId"] = orderId }, body: body);

    /// <summary>GET /api/v1/pharmacy/orders/{orderId}/manifest · operationId: pharmacy_getPharmacyOrderManifest · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PharmacyGetPharmacyOrderManifest(string orderId) =>
        _client.Request("GET", "/api/v1/pharmacy/orders/{orderId}/manifest", new Dictionary<string, object?> { ["orderId"] = orderId });

    /// <summary>POST /api/v1/pharmacy/orders/{orderId}/review · operationId: pharmacy_reviewPharmacyOrder · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PharmacyReviewPharmacyOrder(string orderId, object? body) =>
        _client.Request("POST", "/api/v1/pharmacy/orders/{orderId}/review", new Dictionary<string, object?> { ["orderId"] = orderId }, body: body);

    /// <summary>GET /api/v1/pharmacy/orders/queue · operationId: pharmacy_listProviderPharmacyOrders · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PharmacyListProviderPharmacyOrders() =>
        _client.Request("GET", "/api/v1/pharmacy/orders/queue");

    /// <summary>GET /api/v1/pharmacy/pharmacy-product-flags · operationId: pharmacy_getMyPrescriptionFlags · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PharmacyGetMyPrescriptionFlags() =>
        _client.Request("GET", "/api/v1/pharmacy/pharmacy-product-flags");

    /// <summary>GET /api/v1/pharmacy/prescription-requirements · operationId: pharmacy_getPrescriptionRequirements · public endpoint (no bearer token required)</summary>
    public Task<object?> PharmacyGetPrescriptionRequirements() =>
        _client.Request("GET", "/api/v1/pharmacy/prescription-requirements");

    /// <summary>GET /api/v1/pharmacy/prescriptions · operationId: pharmacy_listMyPrescriptions · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PharmacyListMyPrescriptions() =>
        _client.Request("GET", "/api/v1/pharmacy/prescriptions");

    /// <summary>POST /api/v1/pharmacy/prescriptions · operationId: pharmacy_submitPrescription · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PharmacySubmitPrescription(object? body) =>
        _client.Request("POST", "/api/v1/pharmacy/prescriptions", body: body);

    /// <summary>GET /api/v1/pharmacy/prescriptions/{ref} · operationId: pharmacy_getMyPrescription · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PharmacyGetMyPrescription(string @ref) =>
        _client.Request("GET", "/api/v1/pharmacy/prescriptions/{ref}", new Dictionary<string, object?> { ["ref"] = @ref });

    /// <summary>DELETE /api/v1/pharmacy/prescriptions/{ref} · operationId: pharmacy_deleteMyPrescription · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PharmacyDeleteMyPrescription(string @ref) =>
        _client.Request("DELETE", "/api/v1/pharmacy/prescriptions/{ref}", new Dictionary<string, object?> { ["ref"] = @ref });

    /// <summary>GET /api/v1/pharmacy/prescriptions/{ref}/access-log · operationId: pharmacy_getMyPrescriptionAccess · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PharmacyGetMyPrescriptionAccess(string @ref) =>
        _client.Request("GET", "/api/v1/pharmacy/prescriptions/{ref}/access-log", new Dictionary<string, object?> { ["ref"] = @ref });

    /// <summary>POST /api/v1/pharmacy/prescriptions/{ref}/cancel · operationId: pharmacy_cancelMyPrescription · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PharmacyCancelMyPrescription(string @ref, object? body) =>
        _client.Request("POST", "/api/v1/pharmacy/prescriptions/{ref}/cancel", new Dictionary<string, object?> { ["ref"] = @ref }, body: body);

    /// <summary>POST /api/v1/pharmacy/prescriptions/{ref}/review · operationId: pharmacy_reviewPrescription · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PharmacyReviewPrescription(string @ref, object? body) =>
        _client.Request("POST", "/api/v1/pharmacy/prescriptions/{ref}/review", new Dictionary<string, object?> { ["ref"] = @ref }, body: body);

    /// <summary>GET /api/v1/pharmacy/prescriptions/queue · operationId: pharmacy_listPharmacyPrescriptionQueue · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PharmacyListPharmacyPrescriptionQueue() =>
        _client.Request("GET", "/api/v1/pharmacy/prescriptions/queue");

    /// <summary>POST /api/v1/pharmacy/provider/apply · operationId: pharmacy_applyAsHealthcareProvider · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PharmacyApplyAsHealthcareProvider(object? body) =>
        _client.Request("POST", "/api/v1/pharmacy/provider/apply", body: body);

    /// <summary>POST /api/v1/pharmacy/provider/credentials · operationId: pharmacy_addHealthcareCredential · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PharmacyAddHealthcareCredential(object? body) =>
        _client.Request("POST", "/api/v1/pharmacy/provider/credentials", body: body);

    /// <summary>GET /api/v1/pharmacy/provider/me · operationId: pharmacy_getMyHealthcareProvider · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PharmacyGetMyHealthcareProvider() =>
        _client.Request("GET", "/api/v1/pharmacy/provider/me");

    /// <summary>GET /api/v1/pharmacy/provider/medicines · operationId: pharmacy_listMyMedicines · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PharmacyListMyMedicines() =>
        _client.Request("GET", "/api/v1/pharmacy/provider/medicines");

    /// <summary>POST /api/v1/pharmacy/provider/medicines · operationId: pharmacy_upsertMyMedicine · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PharmacyUpsertMyMedicine(object? body) =>
        _client.Request("POST", "/api/v1/pharmacy/provider/medicines", body: body);

    /// <summary>GET /api/v1/pharmacy/provider/medicines/{productId}/batches · operationId: pharmacy_listMedicineBatches · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PharmacyListMedicineBatches(string productId) =>
        _client.Request("GET", "/api/v1/pharmacy/provider/medicines/{productId}/batches", new Dictionary<string, object?> { ["productId"] = productId });

    /// <summary>POST /api/v1/pharmacy/provider/medicines/{productId}/batches · operationId: pharmacy_addMedicineBatch · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PharmacyAddMedicineBatch(string productId, object? body) =>
        _client.Request("POST", "/api/v1/pharmacy/provider/medicines/{productId}/batches", new Dictionary<string, object?> { ["productId"] = productId }, body: body);

    /// <summary>POST /api/v1/pharmacy/provider/medicines/{productId}/submit · operationId: pharmacy_submitMyMedicine · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PharmacySubmitMyMedicine(string productId, object? body) =>
        _client.Request("POST", "/api/v1/pharmacy/provider/medicines/{productId}/submit", new Dictionary<string, object?> { ["productId"] = productId }, body: body);

    /// <summary>GET /api/v1/pharmacy/provider/services · operationId: pharmacy_listMyHealthcareServices · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PharmacyListMyHealthcareServices() =>
        _client.Request("GET", "/api/v1/pharmacy/provider/services");

    /// <summary>POST /api/v1/pharmacy/provider/services · operationId: pharmacy_upsertMyHealthcareService · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PharmacyUpsertMyHealthcareService(object? body) =>
        _client.Request("POST", "/api/v1/pharmacy/provider/services", body: body);

    /// <summary>GET /api/v1/pharmacy/provider/staff · operationId: pharmacy_listHealthcareStaff · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PharmacyListHealthcareStaff() =>
        _client.Request("GET", "/api/v1/pharmacy/provider/staff");

    /// <summary>POST /api/v1/pharmacy/provider/staff · operationId: pharmacy_addHealthcareStaff · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PharmacyAddHealthcareStaff(object? body) =>
        _client.Request("POST", "/api/v1/pharmacy/provider/staff", body: body);

    /// <summary>POST /api/v1/pharmacy/provider/submit-verification · operationId: pharmacy_submitHealthcareVerification · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PharmacySubmitHealthcareVerification(object? body) =>
        _client.Request("POST", "/api/v1/pharmacy/provider/submit-verification", body: body);

    /// <summary>GET /api/v1/pharmacy/providers · operationId: pharmacy_listHealthcareProviders · public endpoint (no bearer token required)</summary>
    public Task<object?> PharmacyListHealthcareProviders() =>
        _client.Request("GET", "/api/v1/pharmacy/providers");

    /// <summary>GET /api/v1/pharmacy/providers/{slug} · operationId: pharmacy_getHealthcareProvider · public endpoint (no bearer token required)</summary>
    public Task<object?> PharmacyGetHealthcareProvider(string slug) =>
        _client.Request("GET", "/api/v1/pharmacy/providers/{slug}", new Dictionary<string, object?> { ["slug"] = slug });

    /// <summary>GET /api/v1/pharmacy/services · operationId: pharmacy_listHealthcareServices · public endpoint (no bearer token required)</summary>
    public Task<object?> PharmacyListHealthcareServices() =>
        _client.Request("GET", "/api/v1/pharmacy/services");

    /// <summary>POST /api/v1/pharmacy/services/{serviceUid}/book · operationId: pharmacy_bookHealthcareService · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PharmacyBookHealthcareService(string serviceUid, object? body) =>
        _client.Request("POST", "/api/v1/pharmacy/services/{serviceUid}/book", new Dictionary<string, object?> { ["serviceUid"] = serviceUid }, body: body);

    /// <summary>GET /api/v1/pharmacy/wellness · operationId: pharmacy_listWellnessProgrammes · public endpoint (no bearer token required)</summary>
    public Task<object?> PharmacyListWellnessProgrammes() =>
        _client.Request("GET", "/api/v1/pharmacy/wellness");

    /// <summary>POST /api/v1/policies/approvals · operationId: policyManagement_addApproval · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PolicyManagementAddApproval(object? body) =>
        _client.Request("POST", "/api/v1/policies/approvals", body: body);

    /// <summary>POST /api/v1/policies/compliance-dashboard · operationId: policyManagement_upsertDashboard · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PolicyManagementUpsertDashboard(object? body) =>
        _client.Request("POST", "/api/v1/policies/compliance-dashboard", body: body);

    /// <summary>GET /api/v1/policies/enforcements · operationId: policyManagement_listEnforcements · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PolicyManagementListEnforcements() =>
        _client.Request("GET", "/api/v1/policies/enforcements");

    /// <summary>POST /api/v1/policies/enforcements · operationId: policyManagement_recordEnforcement · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PolicyManagementRecordEnforcement(object? body) =>
        _client.Request("POST", "/api/v1/policies/enforcements", body: body);

    /// <summary>POST /api/v1/policies/evidence · operationId: policyManagement_attachEvidence · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PolicyManagementAttachEvidence(object? body) =>
        _client.Request("POST", "/api/v1/policies/evidence", body: body);

    /// <summary>GET /api/v1/policies/policies/{policyId}/approvals · operationId: policyManagement_listApprovals · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PolicyManagementListApprovals(string policyId) =>
        _client.Request("GET", "/api/v1/policies/policies/{policyId}/approvals", new Dictionary<string, object?> { ["policyId"] = policyId });

    /// <summary>GET /api/v1/policies/policies/{policyId}/evidence · operationId: policyManagement_listEvidence · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PolicyManagementListEvidence(string policyId) =>
        _client.Request("GET", "/api/v1/policies/policies/{policyId}/evidence", new Dictionary<string, object?> { ["policyId"] = policyId });

    /// <summary>GET /api/v1/policies/policies/{policyId}/versions · operationId: policyManagement_listVersions · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PolicyManagementListVersions(string policyId, Dictionary<string, object?>? query = null) =>
        _client.Request("GET", "/api/v1/policies/policies/{policyId}/versions", new Dictionary<string, object?> { ["policyId"] = policyId }, query: query);

    /// <summary>POST /api/v1/policies/versions · operationId: policyManagement_createVersion · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PolicyManagementCreateVersion(object? body) =>
        _client.Request("POST", "/api/v1/policies/versions", body: body);

    /// <summary>GET /api/v1/pos/availability · operationId: pos_branchAvailability · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PosBranchAvailability() =>
        _client.Request("GET", "/api/v1/pos/availability");

    /// <summary>POST /api/v1/pos/cash-movements · operationId: pos_cashMovement · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PosCashMovement(object? body) =>
        _client.Request("POST", "/api/v1/pos/cash-movements", body: body);

    /// <summary>POST /api/v1/pos/checkout · operationId: pos_checkout · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PosCheckout(object? body) =>
        _client.Request("POST", "/api/v1/pos/checkout", body: body);

    /// <summary>GET /api/v1/pos/hardware · operationId: pos_hardwareList · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PosHardwareList() =>
        _client.Request("GET", "/api/v1/pos/hardware");

    /// <summary>GET /api/v1/pos/hardware/{kind}/guidance · operationId: pos_hardwareGuidance · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PosHardwareGuidance(string kind) =>
        _client.Request("GET", "/api/v1/pos/hardware/{kind}/guidance", new Dictionary<string, object?> { ["kind"] = kind });

    /// <summary>GET /api/v1/pos/hardware/kinds · operationId: pos_get_hardware_kinds · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PosGetHardwareKinds() =>
        _client.Request("GET", "/api/v1/pos/hardware/kinds");

    /// <summary>POST /api/v1/pos/hardware/test · operationId: pos_hardwareTest · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PosHardwareTest(object? body) =>
        _client.Request("POST", "/api/v1/pos/hardware/test", body: body);

    /// <summary>POST /api/v1/pos/heartbeat · operationId: pos_post_heartbeat · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PosPostHeartbeat(object? body) =>
        _client.Request("POST", "/api/v1/pos/heartbeat", body: body);

    /// <summary>GET /api/v1/pos/lookup · operationId: pos_lookup · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PosLookup() =>
        _client.Request("GET", "/api/v1/pos/lookup");

    /// <summary>GET /api/v1/pos/me · operationId: pos_myCashier · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PosMyCashier() =>
        _client.Request("GET", "/api/v1/pos/me");

    /// <summary>GET /api/v1/pos/ping · operationId: pos_ping · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PosPing() =>
        _client.Request("GET", "/api/v1/pos/ping");

    /// <summary>GET /api/v1/pos/receipts · operationId: pos_get_receipts · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PosGetReceipts() =>
        _client.Request("GET", "/api/v1/pos/receipts");

    /// <summary>POST /api/v1/pos/returns · operationId: pos_post_returns · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PosPostReturns(object? body) =>
        _client.Request("POST", "/api/v1/pos/returns", body: body);

    /// <summary>POST /api/v1/pos/returns/{id}/approve · operationId: pos_post_returns_id_approve · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PosPostReturnsIdApprove(string id, object? body) =>
        _client.Request("POST", "/api/v1/pos/returns/{id}/approve", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/pos/returns/{id}/inspect · operationId: pos_post_returns_id_inspect · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PosPostReturnsIdInspect(string id, object? body) =>
        _client.Request("POST", "/api/v1/pos/returns/{id}/inspect", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/pos/returns/{id}/refund · operationId: pos_post_returns_id_refund · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PosPostReturnsIdRefund(string id, object? body) =>
        _client.Request("POST", "/api/v1/pos/returns/{id}/refund", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/pos/shifts · operationId: pos_myShifts · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PosMyShifts() =>
        _client.Request("GET", "/api/v1/pos/shifts");

    /// <summary>POST /api/v1/pos/shifts/close · operationId: pos_closeShift · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PosCloseShift(object? body) =>
        _client.Request("POST", "/api/v1/pos/shifts/close", body: body);

    /// <summary>POST /api/v1/pos/shifts/open · operationId: pos_openShift · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PosOpenShift(object? body) =>
        _client.Request("POST", "/api/v1/pos/shifts/open", body: body);

    /// <summary>POST /api/v1/pos/sync · operationId: pos_syncOffline · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PosSyncOffline(object? body) =>
        _client.Request("POST", "/api/v1/pos/sync", body: body);

    /// <summary>GET /api/v1/pos/transactions · operationId: pos_myTransactions · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PosMyTransactions() =>
        _client.Request("GET", "/api/v1/pos/transactions");

    /// <summary>POST /api/v1/pos/transactions/{id}/cancel · operationId: pos_cancelTransaction · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PosCancelTransaction(string id, object? body) =>
        _client.Request("POST", "/api/v1/pos/transactions/{id}/cancel", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/private-security/admin/analytics · operationId: privateSecurity_adminAnalytics · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PrivateSecurityAdminAnalytics() =>
        _client.Request("GET", "/api/v1/private-security/admin/analytics");

    /// <summary>GET /api/v1/private-security/admin/assignments · operationId: privateSecurity_adminAssignments · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PrivateSecurityAdminAssignments() =>
        _client.Request("GET", "/api/v1/private-security/admin/assignments");

    /// <summary>POST /api/v1/private-security/admin/documents/{documentId}/review · operationId: privateSecurity_adminReviewDocument · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PrivateSecurityAdminReviewDocument(string documentId, object? body) =>
        _client.Request("POST", "/api/v1/private-security/admin/documents/{documentId}/review", new Dictionary<string, object?> { ["documentId"] = documentId }, body: body);

    /// <summary>POST /api/v1/private-security/admin/expire-sweep · operationId: privateSecurity_adminExpireSweep · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PrivateSecurityAdminExpireSweep(object? body) =>
        _client.Request("POST", "/api/v1/private-security/admin/expire-sweep", body: body);

    /// <summary>GET /api/v1/private-security/admin/policies · operationId: privateSecurity_adminPolicies · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PrivateSecurityAdminPolicies() =>
        _client.Request("GET", "/api/v1/private-security/admin/policies");

    /// <summary>PUT /api/v1/private-security/admin/policies · operationId: privateSecurity_adminUpsertPolicy · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PrivateSecurityAdminUpsertPolicy(object? body) =>
        _client.Request("PUT", "/api/v1/private-security/admin/policies", body: body);

    /// <summary>GET /api/v1/private-security/admin/reports · operationId: privateSecurity_adminReports · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PrivateSecurityAdminReports() =>
        _client.Request("GET", "/api/v1/private-security/admin/reports");

    /// <summary>POST /api/v1/private-security/admin/reports/{reportId}/resolve · operationId: privateSecurity_adminResolveReport · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PrivateSecurityAdminResolveReport(string reportId, object? body) =>
        _client.Request("POST", "/api/v1/private-security/admin/reports/{reportId}/resolve", new Dictionary<string, object?> { ["reportId"] = reportId }, body: body);

    /// <summary>GET /api/v1/private-security/admin/requests · operationId: privateSecurity_adminRequests · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PrivateSecurityAdminRequests() =>
        _client.Request("GET", "/api/v1/private-security/admin/requests");

    /// <summary>GET /api/v1/private-security/admin/verifications · operationId: privateSecurity_adminVerifications · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PrivateSecurityAdminVerifications() =>
        _client.Request("GET", "/api/v1/private-security/admin/verifications");

    /// <summary>GET /api/v1/private-security/admin/verifications/{vendorId} · operationId: privateSecurity_adminVerification · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PrivateSecurityAdminVerification(string vendorId) =>
        _client.Request("GET", "/api/v1/private-security/admin/verifications/{vendorId}", new Dictionary<string, object?> { ["vendorId"] = vendorId });

    /// <summary>POST /api/v1/private-security/admin/verifications/{vendorId}/review · operationId: privateSecurity_adminReviewVerification · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PrivateSecurityAdminReviewVerification(string vendorId, object? body) =>
        _client.Request("POST", "/api/v1/private-security/admin/verifications/{vendorId}/review", new Dictionary<string, object?> { ["vendorId"] = vendorId }, body: body);

    /// <summary>POST /api/v1/private-security/assignments/{assignmentId}/cancel · operationId: privateSecurity_cancelAssignment · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PrivateSecurityCancelAssignment(string assignmentId, object? body) =>
        _client.Request("POST", "/api/v1/private-security/assignments/{assignmentId}/cancel", new Dictionary<string, object?> { ["assignmentId"] = assignmentId }, body: body);

    /// <summary>POST /api/v1/private-security/assignments/{assignmentId}/claim-completion · operationId: privateSecurity_claimCompletion · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PrivateSecurityClaimCompletion(string assignmentId, object? body) =>
        _client.Request("POST", "/api/v1/private-security/assignments/{assignmentId}/claim-completion", new Dictionary<string, object?> { ["assignmentId"] = assignmentId }, body: body);

    /// <summary>POST /api/v1/private-security/assignments/{assignmentId}/confirm-completion · operationId: privateSecurity_confirmCompletion · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PrivateSecurityConfirmCompletion(string assignmentId, object? body) =>
        _client.Request("POST", "/api/v1/private-security/assignments/{assignmentId}/confirm-completion", new Dictionary<string, object?> { ["assignmentId"] = assignmentId }, body: body);

    /// <summary>POST /api/v1/private-security/assignments/{assignmentId}/dispute · operationId: privateSecurity_disputeAssignment · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PrivateSecurityDisputeAssignment(string assignmentId, object? body) =>
        _client.Request("POST", "/api/v1/private-security/assignments/{assignmentId}/dispute", new Dictionary<string, object?> { ["assignmentId"] = assignmentId }, body: body);

    /// <summary>POST /api/v1/private-security/assignments/{assignmentId}/reject-claim · operationId: privateSecurity_rejectClaim · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PrivateSecurityRejectClaim(string assignmentId, object? body) =>
        _client.Request("POST", "/api/v1/private-security/assignments/{assignmentId}/reject-claim", new Dictionary<string, object?> { ["assignmentId"] = assignmentId }, body: body);

    /// <summary>POST /api/v1/private-security/assignments/{assignmentId}/start · operationId: privateSecurity_startAssignment · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PrivateSecurityStartAssignment(string assignmentId, object? body) =>
        _client.Request("POST", "/api/v1/private-security/assignments/{assignmentId}/start", new Dictionary<string, object?> { ["assignmentId"] = assignmentId }, body: body);

    /// <summary>GET /api/v1/private-security/assignments/mine · operationId: privateSecurity_myAssignments · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PrivateSecurityMyAssignments() =>
        _client.Request("GET", "/api/v1/private-security/assignments/mine");

    /// <summary>GET /api/v1/private-security/catalog · operationId: privateSecurity_catalog · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PrivateSecurityCatalog() =>
        _client.Request("GET", "/api/v1/private-security/catalog");

    /// <summary>GET /api/v1/private-security/listings · operationId: privateSecurity_listings · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PrivateSecurityListings() =>
        _client.Request("GET", "/api/v1/private-security/listings");

    /// <summary>PUT /api/v1/private-security/listings/{productId}/detail · operationId: privateSecurity_upsertListingDetail · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PrivateSecurityUpsertListingDetail(string productId, object? body) =>
        _client.Request("PUT", "/api/v1/private-security/listings/{productId}/detail", new Dictionary<string, object?> { ["productId"] = productId }, body: body);

    /// <summary>GET /api/v1/private-security/providers · operationId: privateSecurity_providers · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PrivateSecurityProviders() =>
        _client.Request("GET", "/api/v1/private-security/providers");

    /// <summary>GET /api/v1/private-security/providers/{vendorId} · operationId: privateSecurity_provider · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PrivateSecurityProvider(string vendorId) =>
        _client.Request("GET", "/api/v1/private-security/providers/{vendorId}", new Dictionary<string, object?> { ["vendorId"] = vendorId });

    /// <summary>POST /api/v1/private-security/quotes/{quoteId}/accept · operationId: privateSecurity_acceptQuote · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PrivateSecurityAcceptQuote(string quoteId, object? body) =>
        _client.Request("POST", "/api/v1/private-security/quotes/{quoteId}/accept", new Dictionary<string, object?> { ["quoteId"] = quoteId }, body: body);

    /// <summary>POST /api/v1/private-security/quotes/{quoteId}/reject · operationId: privateSecurity_rejectQuote · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PrivateSecurityRejectQuote(string quoteId, object? body) =>
        _client.Request("POST", "/api/v1/private-security/quotes/{quoteId}/reject", new Dictionary<string, object?> { ["quoteId"] = quoteId }, body: body);

    /// <summary>POST /api/v1/private-security/quotes/{quoteId}/withdraw · operationId: privateSecurity_withdrawQuote · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PrivateSecurityWithdrawQuote(string quoteId, object? body) =>
        _client.Request("POST", "/api/v1/private-security/quotes/{quoteId}/withdraw", new Dictionary<string, object?> { ["quoteId"] = quoteId }, body: body);

    /// <summary>POST /api/v1/private-security/reports · operationId: privateSecurity_reportProvider · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PrivateSecurityReportProvider(object? body) =>
        _client.Request("POST", "/api/v1/private-security/reports", body: body);

    /// <summary>POST /api/v1/private-security/requests · operationId: privateSecurity_createRequest · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PrivateSecurityCreateRequest(object? body) =>
        _client.Request("POST", "/api/v1/private-security/requests", body: body);

    /// <summary>GET /api/v1/private-security/requests/{requestId} · operationId: privateSecurity_getRequest · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PrivateSecurityGetRequest(string requestId) =>
        _client.Request("GET", "/api/v1/private-security/requests/{requestId}", new Dictionary<string, object?> { ["requestId"] = requestId });

    /// <summary>POST /api/v1/private-security/requests/{requestId}/cancel · operationId: privateSecurity_cancelRequest · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PrivateSecurityCancelRequest(string requestId, object? body) =>
        _client.Request("POST", "/api/v1/private-security/requests/{requestId}/cancel", new Dictionary<string, object?> { ["requestId"] = requestId }, body: body);

    /// <summary>POST /api/v1/private-security/requests/{requestId}/quotes · operationId: privateSecurity_submitQuote · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PrivateSecuritySubmitQuote(string requestId, object? body) =>
        _client.Request("POST", "/api/v1/private-security/requests/{requestId}/quotes", new Dictionary<string, object?> { ["requestId"] = requestId }, body: body);

    /// <summary>GET /api/v1/private-security/requests/mine · operationId: privateSecurity_myRequests · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PrivateSecurityMyRequests() =>
        _client.Request("GET", "/api/v1/private-security/requests/mine");

    /// <summary>GET /api/v1/private-security/vendor/open-requests · operationId: privateSecurity_openRequests · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PrivateSecurityOpenRequests() =>
        _client.Request("GET", "/api/v1/private-security/vendor/open-requests");

    /// <summary>GET /api/v1/private-security/vendor/quotes · operationId: privateSecurity_myQuotes · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PrivateSecurityMyQuotes() =>
        _client.Request("GET", "/api/v1/private-security/vendor/quotes");

    /// <summary>POST /api/v1/private-security/verification/apply · operationId: privateSecurity_apply · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PrivateSecurityApply(object? body) =>
        _client.Request("POST", "/api/v1/private-security/verification/apply", body: body);

    /// <summary>POST /api/v1/private-security/verification/documents · operationId: privateSecurity_addDocument · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PrivateSecurityAddDocument(object? body) =>
        _client.Request("POST", "/api/v1/private-security/verification/documents", body: body);

    /// <summary>DELETE /api/v1/private-security/verification/documents/{documentId} · operationId: privateSecurity_removeDocument · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PrivateSecurityRemoveDocument(string documentId) =>
        _client.Request("DELETE", "/api/v1/private-security/verification/documents/{documentId}", new Dictionary<string, object?> { ["documentId"] = documentId });

    /// <summary>GET /api/v1/private-security/verification/me · operationId: privateSecurity_myVerification · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PrivateSecurityMyVerification() =>
        _client.Request("GET", "/api/v1/private-security/verification/me");

    /// <summary>POST /api/v1/procurement/approvals · operationId: procurement_approvePurchase · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ProcurementApprovePurchase(object? body) =>
        _client.Request("POST", "/api/v1/procurement/approvals", body: body);

    /// <summary>POST /api/v1/procurement/bid-evaluations · operationId: procurement_evaluateBid · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ProcurementEvaluateBid(object? body) =>
        _client.Request("POST", "/api/v1/procurement/bid-evaluations", body: body);

    /// <summary>GET /api/v1/procurement/bids · operationId: procurement_listBids · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ProcurementListBids() =>
        _client.Request("GET", "/api/v1/procurement/bids");

    /// <summary>POST /api/v1/procurement/bids · operationId: procurement_submitBid · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ProcurementSubmitBid(object? body) =>
        _client.Request("POST", "/api/v1/procurement/bids", body: body);

    /// <summary>GET /api/v1/procurement/contracts · operationId: procurement_listContracts · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ProcurementListContracts() =>
        _client.Request("GET", "/api/v1/procurement/contracts");

    /// <summary>POST /api/v1/procurement/contracts · operationId: procurement_createContract · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ProcurementCreateContract(object? body) =>
        _client.Request("POST", "/api/v1/procurement/contracts", body: body);

    /// <summary>POST /api/v1/procurement/dashboard · operationId: procurement_dashboard · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ProcurementDashboard(object? body) =>
        _client.Request("POST", "/api/v1/procurement/dashboard", body: body);

    /// <summary>POST /api/v1/procurement/supplier-performance · operationId: procurement_recordSupplierPerformance · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ProcurementRecordSupplierPerformance(object? body) =>
        _client.Request("POST", "/api/v1/procurement/supplier-performance", body: body);

    /// <summary>GET /api/v1/procurement/suppliers · operationId: procurement_listSuppliers · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ProcurementListSuppliers() =>
        _client.Request("GET", "/api/v1/procurement/suppliers");

    /// <summary>POST /api/v1/procurement/suppliers · operationId: procurement_registerSupplier · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ProcurementRegisterSupplier(object? body) =>
        _client.Request("POST", "/api/v1/procurement/suppliers", body: body);

    /// <summary>GET /api/v1/procurement/tenders · operationId: procurement_listTenders · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ProcurementListTenders() =>
        _client.Request("GET", "/api/v1/procurement/tenders");

    /// <summary>POST /api/v1/procurement/tenders · operationId: procurement_createTender · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ProcurementCreateTender(object? body) =>
        _client.Request("POST", "/api/v1/procurement/tenders", body: body);

    /// <summary>GET /api/v1/product-types · operationId: productTypeEngine_listTypes · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ProductTypeEngineListTypes() =>
        _client.Request("GET", "/api/v1/product-types");

    /// <summary>GET /api/v1/product-types/{type} · operationId: productTypeEngine_typeSchema · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ProductTypeEngineTypeSchema(string type) =>
        _client.Request("GET", "/api/v1/product-types/{type}", new Dictionary<string, object?> { ["type"] = type });

    /// <summary>PATCH /api/v1/product-types/{type}/availability · operationId: productTypeEngine_setAvailability · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ProductTypeEngineSetAvailability(string type, object? body) =>
        _client.Request("PATCH", "/api/v1/product-types/{type}/availability", new Dictionary<string, object?> { ["type"] = type }, body: body);

    /// <summary>POST /api/v1/product-types/{type}/products · operationId: productTypeEngine_createTypedProduct · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ProductTypeEngineCreateTypedProduct(string type, object? body) =>
        _client.Request("POST", "/api/v1/product-types/{type}/products", new Dictionary<string, object?> { ["type"] = type }, body: body);

    /// <summary>POST /api/v1/product-types/{type}/validate · operationId: productTypeEngine_validateType · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ProductTypeEngineValidateType(string type, object? body) =>
        _client.Request("POST", "/api/v1/product-types/{type}/validate", new Dictionary<string, object?> { ["type"] = type }, body: body);

    /// <summary>GET /api/v1/product-types/products/{productId} · operationId: productTypeEngine_getTypedProduct · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ProductTypeEngineGetTypedProduct(string productId) =>
        _client.Request("GET", "/api/v1/product-types/products/{productId}", new Dictionary<string, object?> { ["productId"] = productId });

    /// <summary>GET /api/v1/products · operationId: product_listProducts · public endpoint (no bearer token required)</summary>
    public Task<object?> ProductListProducts() =>
        _client.Request("GET", "/api/v1/products");

    /// <summary>POST /api/v1/products · operationId: product_createProduct · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ProductCreateProduct(object? body) =>
        _client.Request("POST", "/api/v1/products", body: body);

    /// <summary>GET /api/v1/products/{id} · operationId: product_getProduct · public endpoint (no bearer token required)</summary>
    public Task<object?> ProductGetProduct(string id) =>
        _client.Request("GET", "/api/v1/products/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>PUT /api/v1/products/{id} · operationId: product_updateProduct · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ProductUpdateProduct(string id, object? body) =>
        _client.Request("PUT", "/api/v1/products/{id}", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>DELETE /api/v1/products/{id} · operationId: product_deleteProduct · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ProductDeleteProduct(string id) =>
        _client.Request("DELETE", "/api/v1/products/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>GET /api/v1/products/{id}/frequently-bought-with · operationId: productDiscovery_frequentlyPurchasedHandler · public endpoint (no bearer token required)</summary>
    public Task<object?> ProductDiscoveryFrequentlyPurchasedHandler(string id) =>
        _client.Request("GET", "/api/v1/products/{id}/frequently-bought-with", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>GET /api/v1/products/{id}/offers · operationId: product_getProductOffers · public endpoint (no bearer token required)</summary>
    public Task<object?> ProductGetProductOffers(string id) =>
        _client.Request("GET", "/api/v1/products/{id}/offers", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>GET /api/v1/products/{id}/questions · operationId: product_listProductQuestions · public endpoint (no bearer token required)</summary>
    public Task<object?> ProductListProductQuestions(string id) =>
        _client.Request("GET", "/api/v1/products/{id}/questions", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>POST /api/v1/products/{id}/questions · operationId: product_askProductQuestion · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ProductAskProductQuestion(string id, object? body) =>
        _client.Request("POST", "/api/v1/products/{id}/questions", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/products/{id}/questions/{questionId}/answers · operationId: product_answerProductQuestion · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ProductAnswerProductQuestion(string id, string questionId, object? body) =>
        _client.Request("POST", "/api/v1/products/{id}/questions/{questionId}/answers", new Dictionary<string, object?> { ["id"] = id, ["questionId"] = questionId }, body: body);

    /// <summary>PUT /api/v1/products/{id}/reaction · operationId: product_setReaction · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ProductSetReaction(string id, object? body) =>
        _client.Request("PUT", "/api/v1/products/{id}/reaction", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/products/{id}/reactions · operationId: product_getReactions · public endpoint (no bearer token required)</summary>
    public Task<object?> ProductGetReactions(string id) =>
        _client.Request("GET", "/api/v1/products/{id}/reactions", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>GET /api/v1/products/{id}/similar · operationId: productDiscovery_similarHandler · public endpoint (no bearer token required)</summary>
    public Task<object?> ProductDiscoverySimilarHandler(string id) =>
        _client.Request("GET", "/api/v1/products/{id}/similar", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>POST /api/v1/products/bulk-csv · operationId: product_bulkUploadCsv · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ProductBulkUploadCsv(object? body) =>
        _client.Request("POST", "/api/v1/products/bulk-csv", body: body);

    /// <summary>GET /api/v1/products/categories · operationId: product_listCategories · public endpoint (no bearer token required)</summary>
    public Task<object?> ProductListCategories() =>
        _client.Request("GET", "/api/v1/products/categories");

    /// <summary>POST /api/v1/products/categories · operationId: product_createCategory · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ProductCreateCategory(object? body) =>
        _client.Request("POST", "/api/v1/products/categories", body: body);

    /// <summary>PATCH /api/v1/products/categories/{id} · operationId: product_updateCategory · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ProductUpdateCategory(string id, object? body) =>
        _client.Request("PATCH", "/api/v1/products/categories/{id}", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/products/categories/manage · operationId: product_listManagedCategories · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ProductListManagedCategories() =>
        _client.Request("GET", "/api/v1/products/categories/manage");

    /// <summary>GET /api/v1/products/compare · operationId: product_compareProducts · public endpoint (no bearer token required)</summary>
    public Task<object?> ProductCompareProducts() =>
        _client.Request("GET", "/api/v1/products/compare");

    /// <summary>GET /api/v1/products/compare/saved · operationId: product_getSavedComparison · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ProductGetSavedComparison() =>
        _client.Request("GET", "/api/v1/products/compare/saved");

    /// <summary>POST /api/v1/products/compare/saved · operationId: product_addSavedComparison · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ProductAddSavedComparison(object? body) =>
        _client.Request("POST", "/api/v1/products/compare/saved", body: body);

    /// <summary>DELETE /api/v1/products/compare/saved/{productId} · operationId: product_removeSavedComparison · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ProductRemoveSavedComparison(string productId) =>
        _client.Request("DELETE", "/api/v1/products/compare/saved/{productId}", new Dictionary<string, object?> { ["productId"] = productId });

    /// <summary>POST /api/v1/products/media-upload · operationId: product_uploadProductMedia · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ProductUploadProductMedia(object? body) =>
        _client.Request("POST", "/api/v1/products/media-upload", body: body);

    /// <summary>GET /api/v1/products/reactions · operationId: product_listReactions · public endpoint (no bearer token required)</summary>
    public Task<object?> ProductListReactions() =>
        _client.Request("GET", "/api/v1/products/reactions");

    /// <summary>GET /api/v1/professional-services/bookings · operationId: professionalService_bookings · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ProfessionalServiceBookings() =>
        _client.Request("GET", "/api/v1/professional-services/bookings");

    /// <summary>POST /api/v1/professional-services/listings · operationId: professionalService_createListing · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ProfessionalServiceCreateListing(object? body) =>
        _client.Request("POST", "/api/v1/professional-services/listings", body: body);

    /// <summary>GET /api/v1/professional-services/listings/{id} · operationId: professionalService_getListing · public endpoint (no bearer token required)</summary>
    public Task<object?> ProfessionalServiceGetListing(string id) =>
        _client.Request("GET", "/api/v1/professional-services/listings/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>PATCH /api/v1/professional-services/listings/{id} · operationId: professionalService_updateListing · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ProfessionalServiceUpdateListing(string id, object? body) =>
        _client.Request("PATCH", "/api/v1/professional-services/listings/{id}", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/professional-services/listings/{id}/availability · operationId: professionalService_availability · public endpoint (no bearer token required)</summary>
    public Task<object?> ProfessionalServiceAvailability(string id) =>
        _client.Request("GET", "/api/v1/professional-services/listings/{id}/availability", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>POST /api/v1/professional-services/listings/{id}/book · operationId: professionalService_book · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ProfessionalServiceBook(string id, object? body) =>
        _client.Request("POST", "/api/v1/professional-services/listings/{id}/book", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/professional-services/my-listings · operationId: professionalService_myListings · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ProfessionalServiceMyListings() =>
        _client.Request("GET", "/api/v1/professional-services/my-listings");

    /// <summary>GET /api/v1/professional-services/profile · operationId: professionalService_getMyProfile · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ProfessionalServiceGetMyProfile() =>
        _client.Request("GET", "/api/v1/professional-services/profile");

    /// <summary>PUT /api/v1/professional-services/profile · operationId: professionalService_upsertProfile · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ProfessionalServiceUpsertProfile(object? body) =>
        _client.Request("PUT", "/api/v1/professional-services/profile", body: body);

    /// <summary>GET /api/v1/professional-services/profiles/{userId} · operationId: professionalService_getProfile · public endpoint (no bearer token required)</summary>
    public Task<object?> ProfessionalServiceGetProfile(string userId) =>
        _client.Request("GET", "/api/v1/professional-services/profiles/{userId}", new Dictionary<string, object?> { ["userId"] = userId });

    /// <summary>POST /api/v1/professional-services/reindex · operationId: professionalService_reindex · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ProfessionalServiceReindex(object? body) =>
        _client.Request("POST", "/api/v1/professional-services/reindex", body: body);

    /// <summary>GET /api/v1/promotions · operationId: promotion_listPromotions · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PromotionListPromotions() =>
        _client.Request("GET", "/api/v1/promotions");

    /// <summary>POST /api/v1/promotions · operationId: promotion_createPromotion · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PromotionCreatePromotion(object? body) =>
        _client.Request("POST", "/api/v1/promotions", body: body);

    /// <summary>POST /api/v1/promotions/{id}/apply · operationId: promotion_validateAndApply_2 · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PromotionValidateAndApply_2(string id, object? body) =>
        _client.Request("POST", "/api/v1/promotions/{id}/apply", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/promotions/{id}/validate · operationId: promotion_validateAndApply · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PromotionValidateAndApply(string id) =>
        _client.Request("GET", "/api/v1/promotions/{id}/validate", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>GET /api/v1/promotions/mine · operationId: promotion_listMyPromotions · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> PromotionListMyPromotions() =>
        _client.Request("GET", "/api/v1/promotions/mine");

    /// <summary>GET /api/v1/public/invoices/{token} · operationId: invoice_viewInvoiceByToken · public endpoint (no bearer token required)</summary>
    public Task<object?> InvoiceViewInvoiceByToken(string token) =>
        _client.Request("GET", "/api/v1/public/invoices/{token}", new Dictionary<string, object?> { ["token"] = token });

    /// <summary>GET /api/v1/public/invoices/{token}/pdf · operationId: invoice_downloadInvoicePdfByToken · public endpoint (no bearer token required)</summary>
    public Task<object?> InvoiceDownloadInvoicePdfByToken(string token) =>
        _client.Request("GET", "/api/v1/public/invoices/{token}/pdf", new Dictionary<string, object?> { ["token"] = token });

    /// <summary>GET /api/v1/realtime/events · operationId: realtime_listEvents · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> RealtimeListEvents() =>
        _client.Request("GET", "/api/v1/realtime/events");

    /// <summary>POST /api/v1/recommendations/assistant · operationId: aiRecommendation_assistant · public endpoint (no bearer token required)</summary>
    public Task<object?> AiRecommendationAssistant(object? body) =>
        _client.Request("POST", "/api/v1/recommendations/assistant", body: body);

    /// <summary>GET /api/v1/recommendations/for-you/{userId} · operationId: aiRecommendation_forYou · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> AiRecommendationForYou(string userId) =>
        _client.Request("GET", "/api/v1/recommendations/for-you/{userId}", new Dictionary<string, object?> { ["userId"] = userId });

    /// <summary>GET /api/v1/recommendations/frequently-bought/{productId} · operationId: aiRecommendation_frequentlyBought · public endpoint (no bearer token required)</summary>
    public Task<object?> AiRecommendationFrequentlyBought(string productId) =>
        _client.Request("GET", "/api/v1/recommendations/frequently-bought/{productId}", new Dictionary<string, object?> { ["productId"] = productId });

    /// <summary>GET /api/v1/recommendations/similar/{productId} · operationId: aiRecommendation_similar · public endpoint (no bearer token required)</summary>
    public Task<object?> AiRecommendationSimilar(string productId) =>
        _client.Request("GET", "/api/v1/recommendations/similar/{productId}", new Dictionary<string, object?> { ["productId"] = productId });

    /// <summary>GET /api/v1/refunds · operationId: refund_listRefunds · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> RefundListRefunds() =>
        _client.Request("GET", "/api/v1/refunds");

    /// <summary>POST /api/v1/refunds · operationId: refund_requestRefund · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> RefundRequestRefund(object? body) =>
        _client.Request("POST", "/api/v1/refunds", body: body);

    /// <summary>PUT /api/v1/refunds/{id}/approve · operationId: refund_approveRefund · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> RefundApproveRefund(string id, object? body) =>
        _client.Request("PUT", "/api/v1/refunds/{id}/approve", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>PUT /api/v1/refunds/{id}/reject · operationId: refund_rejectRefund · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> RefundRejectRefund(string id, object? body) =>
        _client.Request("PUT", "/api/v1/refunds/{id}/reject", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/reliability/error-budgets · operationId: reliabilityPlatform_listBudgets · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ReliabilityPlatformListBudgets() =>
        _client.Request("GET", "/api/v1/reliability/error-budgets");

    /// <summary>POST /api/v1/reliability/error-budgets · operationId: reliabilityPlatform_upsertBudget · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ReliabilityPlatformUpsertBudget(object? body) =>
        _client.Request("POST", "/api/v1/reliability/error-budgets", body: body);

    /// <summary>GET /api/v1/reliability/rcas · operationId: reliabilityPlatform_listRcas · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ReliabilityPlatformListRcas() =>
        _client.Request("GET", "/api/v1/reliability/rcas");

    /// <summary>POST /api/v1/reliability/rcas · operationId: reliabilityPlatform_createRca · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ReliabilityPlatformCreateRca(object? body) =>
        _client.Request("POST", "/api/v1/reliability/rcas", body: body);

    /// <summary>GET /api/v1/reserved-standards · operationId: futureReadyStandards_listStandards · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> FutureReadyStandardsListStandards() =>
        _client.Request("GET", "/api/v1/reserved-standards");

    /// <summary>PATCH /api/v1/reserved-standards/{id}/notes · operationId: futureReadyStandards_updateNotes · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> FutureReadyStandardsUpdateNotes(string id, object? body) =>
        _client.Request("PATCH", "/api/v1/reserved-standards/{id}/notes", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>PATCH /api/v1/reserved-standards/{id}/status · operationId: futureReadyStandards_updateStatus · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> FutureReadyStandardsUpdateStatus(string id, object? body) =>
        _client.Request("PATCH", "/api/v1/reserved-standards/{id}/status", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/reserved-standards/seed · operationId: futureReadyStandards_seedStandards · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> FutureReadyStandardsSeedStandards(object? body) =>
        _client.Request("POST", "/api/v1/reserved-standards/seed", body: body);

    /// <summary>GET /api/v1/retail/branches · operationId: retail_listBranches · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> RetailListBranches() =>
        _client.Request("GET", "/api/v1/retail/branches");

    /// <summary>POST /api/v1/retail/branches · operationId: retail_createBranch · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> RetailCreateBranch(object? body) =>
        _client.Request("POST", "/api/v1/retail/branches", body: body);

    /// <summary>PUT /api/v1/retail/branches/{id} · operationId: retail_updateBranch · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> RetailUpdateBranch(string id, object? body) =>
        _client.Request("PUT", "/api/v1/retail/branches/{id}", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/retail/cashiers · operationId: retail_listCashiers · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> RetailListCashiers() =>
        _client.Request("GET", "/api/v1/retail/cashiers");

    /// <summary>POST /api/v1/retail/cashiers · operationId: retail_createCashier · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> RetailCreateCashier(object? body) =>
        _client.Request("POST", "/api/v1/retail/cashiers", body: body);

    /// <summary>PATCH /api/v1/retail/cashiers/{id}/status · operationId: retail_setCashierStatus · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> RetailSetCashierStatus(string id, object? body) =>
        _client.Request("PATCH", "/api/v1/retail/cashiers/{id}/status", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/retail/demo/seed · operationId: retail_seedDemo · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> RetailSeedDemo(object? body) =>
        _client.Request("POST", "/api/v1/retail/demo/seed", body: body);

    /// <summary>GET /api/v1/retail/goods-receipts · operationId: retail_listReceipts · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> RetailListReceipts() =>
        _client.Request("GET", "/api/v1/retail/goods-receipts");

    /// <summary>GET /api/v1/retail/inventory · operationId: retail_listInventory · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> RetailListInventory() =>
        _client.Request("GET", "/api/v1/retail/inventory");

    /// <summary>GET /api/v1/retail/inventory/availability · operationId: retail_availability · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> RetailAvailability() =>
        _client.Request("GET", "/api/v1/retail/inventory/availability");

    /// <summary>GET /api/v1/retail/inventory/movements · operationId: retail_listMovements · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> RetailListMovements() =>
        _client.Request("GET", "/api/v1/retail/inventory/movements");

    /// <summary>PUT /api/v1/retail/inventory/stock · operationId: retail_setStock · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> RetailSetStock(object? body) =>
        _client.Request("PUT", "/api/v1/retail/inventory/stock", body: body);

    /// <summary>GET /api/v1/retail/pos-session · operationId: retail_myCashier · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> RetailMyCashier() =>
        _client.Request("GET", "/api/v1/retail/pos-session");

    /// <summary>GET /api/v1/retail/purchase-orders · operationId: retail_listPos · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> RetailListPos() =>
        _client.Request("GET", "/api/v1/retail/purchase-orders");

    /// <summary>POST /api/v1/retail/purchase-orders · operationId: retail_createPo · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> RetailCreatePo(object? body) =>
        _client.Request("POST", "/api/v1/retail/purchase-orders", body: body);

    /// <summary>POST /api/v1/retail/purchase-orders/{id}/advance · operationId: retail_advancePo · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> RetailAdvancePo(string id, object? body) =>
        _client.Request("POST", "/api/v1/retail/purchase-orders/{id}/advance", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/retail/purchase-orders/{id}/receive · operationId: retail_receivePo · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> RetailReceivePo(string id, object? body) =>
        _client.Request("POST", "/api/v1/retail/purchase-orders/{id}/receive", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/retail/reports/discrepancies · operationId: retail_discrepancies · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> RetailDiscrepancies() =>
        _client.Request("GET", "/api/v1/retail/reports/discrepancies");

    /// <summary>GET /api/v1/retail/reports/products · operationId: retail_productPerformance · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> RetailProductPerformance() =>
        _client.Request("GET", "/api/v1/retail/reports/products");

    /// <summary>GET /api/v1/retail/reports/sales · operationId: retail_salesOverview · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> RetailSalesOverview() =>
        _client.Request("GET", "/api/v1/retail/reports/sales");

    /// <summary>GET /api/v1/retail/reports/valuation · operationId: retail_inventoryValuation · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> RetailInventoryValuation() =>
        _client.Request("GET", "/api/v1/retail/reports/valuation");

    /// <summary>GET /api/v1/retail/returns · operationId: retail_listReturns · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> RetailListReturns() =>
        _client.Request("GET", "/api/v1/retail/returns");

    /// <summary>GET /api/v1/retail/shifts · operationId: retail_get_shifts · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> RetailGetShifts() =>
        _client.Request("GET", "/api/v1/retail/shifts");

    /// <summary>GET /api/v1/retail/stores · operationId: retail_listStores · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> RetailListStores() =>
        _client.Request("GET", "/api/v1/retail/stores");

    /// <summary>POST /api/v1/retail/stores · operationId: retail_createStore · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> RetailCreateStore(object? body) =>
        _client.Request("POST", "/api/v1/retail/stores", body: body);

    /// <summary>PUT /api/v1/retail/stores/{id} · operationId: retail_updateStore · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> RetailUpdateStore(string id, object? body) =>
        _client.Request("PUT", "/api/v1/retail/stores/{id}", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/retail/supplier-returns · operationId: retail_supplierReturn · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> RetailSupplierReturn(object? body) =>
        _client.Request("POST", "/api/v1/retail/supplier-returns", body: body);

    /// <summary>GET /api/v1/retail/suppliers · operationId: retail_listSuppliers · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> RetailListSuppliers() =>
        _client.Request("GET", "/api/v1/retail/suppliers");

    /// <summary>POST /api/v1/retail/suppliers · operationId: retail_createSupplier · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> RetailCreateSupplier(object? body) =>
        _client.Request("POST", "/api/v1/retail/suppliers", body: body);

    /// <summary>PUT /api/v1/retail/suppliers/{id} · operationId: retail_updateSupplier · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> RetailUpdateSupplier(string id, object? body) =>
        _client.Request("PUT", "/api/v1/retail/suppliers/{id}", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/retail/terminals · operationId: retail_listTerminals · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> RetailListTerminals() =>
        _client.Request("GET", "/api/v1/retail/terminals");

    /// <summary>POST /api/v1/retail/terminals · operationId: retail_registerTerminal · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> RetailRegisterTerminal(object? body) =>
        _client.Request("POST", "/api/v1/retail/terminals", body: body);

    /// <summary>PATCH /api/v1/retail/terminals/{id}/status · operationId: retail_setTerminalStatus · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> RetailSetTerminalStatus(string id, object? body) =>
        _client.Request("PATCH", "/api/v1/retail/terminals/{id}/status", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/retail/transactions · operationId: retail_listTransactions · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> RetailListTransactions() =>
        _client.Request("GET", "/api/v1/retail/transactions");

    /// <summary>GET /api/v1/retail/transfers · operationId: retail_listTransfers · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> RetailListTransfers() =>
        _client.Request("GET", "/api/v1/retail/transfers");

    /// <summary>POST /api/v1/retail/transfers · operationId: retail_createTransfer · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> RetailCreateTransfer(object? body) =>
        _client.Request("POST", "/api/v1/retail/transfers", body: body);

    /// <summary>POST /api/v1/retail/transfers/{id}/advance · operationId: retail_advanceTransfer · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> RetailAdvanceTransfer(string id, object? body) =>
        _client.Request("POST", "/api/v1/retail/transfers/{id}/advance", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/returns · operationId: returnRequest_listReturns · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ReturnRequestListReturns() =>
        _client.Request("GET", "/api/v1/returns");

    /// <summary>POST /api/v1/returns · operationId: returnRequest_createReturn · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ReturnRequestCreateReturn(object? body) =>
        _client.Request("POST", "/api/v1/returns", body: body);

    /// <summary>POST /api/v1/returns/{id}/inspect · operationId: returnRequest_inspect · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ReturnRequestInspect(string id, object? body) =>
        _client.Request("POST", "/api/v1/returns/{id}/inspect", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/returns/{id}/label · operationId: returnRequest_label · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ReturnRequestLabel(string id, object? body) =>
        _client.Request("POST", "/api/v1/returns/{id}/label", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/returns/{id}/transition · operationId: returnRequest_transition · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ReturnRequestTransition(string id, object? body) =>
        _client.Request("POST", "/api/v1/returns/{id}/transition", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/revenue-guardian/activities · operationId: revenueGuardian_listActivities · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> RevenueGuardianListActivities() =>
        _client.Request("GET", "/api/v1/revenue-guardian/activities");

    /// <summary>POST /api/v1/revenue-guardian/activities · operationId: revenueGuardian_recordActivity · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> RevenueGuardianRecordActivity(object? body) =>
        _client.Request("POST", "/api/v1/revenue-guardian/activities", body: body);

    /// <summary>GET /api/v1/revenue-guardian/aging · operationId: revenueGuardian_listAging · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> RevenueGuardianListAging() =>
        _client.Request("GET", "/api/v1/revenue-guardian/aging");

    /// <summary>POST /api/v1/revenue-guardian/aging · operationId: revenueGuardian_recordAging · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> RevenueGuardianRecordAging(object? body) =>
        _client.Request("POST", "/api/v1/revenue-guardian/aging", body: body);

    /// <summary>GET /api/v1/revenue-guardian/cases · operationId: revenueGuardian_listCases · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> RevenueGuardianListCases() =>
        _client.Request("GET", "/api/v1/revenue-guardian/cases");

    /// <summary>POST /api/v1/revenue-guardian/cases · operationId: revenueGuardian_createCase · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> RevenueGuardianCreateCase(object? body) =>
        _client.Request("POST", "/api/v1/revenue-guardian/cases", body: body);

    /// <summary>PATCH /api/v1/revenue-guardian/cases/{id} · operationId: revenueGuardian_updateCase · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> RevenueGuardianUpdateCase(string id, object? body) =>
        _client.Request("PATCH", "/api/v1/revenue-guardian/cases/{id}", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/revenue-guardian/config · operationId: revenueGuardian_getConfig · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> RevenueGuardianGetConfig() =>
        _client.Request("GET", "/api/v1/revenue-guardian/config");

    /// <summary>POST /api/v1/revenue-guardian/config · operationId: revenueGuardian_upsertConfig · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> RevenueGuardianUpsertConfig(object? body) =>
        _client.Request("POST", "/api/v1/revenue-guardian/config", body: body);

    /// <summary>GET /api/v1/revenue-guardian/dashboard · operationId: revenueGuardian_dashboard · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> RevenueGuardianDashboard() =>
        _client.Request("GET", "/api/v1/revenue-guardian/dashboard");

    /// <summary>GET /api/v1/revenue-guardian/executive-summaries · operationId: revenueGuardian_listSummaries · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> RevenueGuardianListSummaries() =>
        _client.Request("GET", "/api/v1/revenue-guardian/executive-summaries");

    /// <summary>POST /api/v1/revenue-guardian/executive-summaries · operationId: revenueGuardian_createSummary · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> RevenueGuardianCreateSummary(object? body) =>
        _client.Request("POST", "/api/v1/revenue-guardian/executive-summaries", body: body);

    /// <summary>GET /api/v1/revenue-guardian/forecasts · operationId: revenueGuardian_listForecasts · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> RevenueGuardianListForecasts() =>
        _client.Request("GET", "/api/v1/revenue-guardian/forecasts");

    /// <summary>POST /api/v1/revenue-guardian/forecasts · operationId: revenueGuardian_upsertForecast · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> RevenueGuardianUpsertForecast(object? body) =>
        _client.Request("POST", "/api/v1/revenue-guardian/forecasts", body: body);

    /// <summary>GET /api/v1/revenue-guardian/leakage · operationId: revenueGuardian_listLeakage · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> RevenueGuardianListLeakage() =>
        _client.Request("GET", "/api/v1/revenue-guardian/leakage");

    /// <summary>POST /api/v1/revenue-guardian/leakage · operationId: revenueGuardian_createLeakage · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> RevenueGuardianCreateLeakage(object? body) =>
        _client.Request("POST", "/api/v1/revenue-guardian/leakage", body: body);

    /// <summary>POST /api/v1/revenue-guardian/leakage/{id}/resolve · operationId: revenueGuardian_resolveLeakage · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> RevenueGuardianResolveLeakage(string id, object? body) =>
        _client.Request("POST", "/api/v1/revenue-guardian/leakage/{id}/resolve", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/revenue-guardian/profiles · operationId: revenueGuardian_listProfiles · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> RevenueGuardianListProfiles() =>
        _client.Request("GET", "/api/v1/revenue-guardian/profiles");

    /// <summary>POST /api/v1/revenue-guardian/profiles · operationId: revenueGuardian_upsertProfile · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> RevenueGuardianUpsertProfile(object? body) =>
        _client.Request("POST", "/api/v1/revenue-guardian/profiles", body: body);

    /// <summary>POST /api/v1/revenue-guardian/profiles/{customerId}/risk · operationId: revenueGuardian_updateRisk · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> RevenueGuardianUpdateRisk(string customerId, object? body) =>
        _client.Request("POST", "/api/v1/revenue-guardian/profiles/{customerId}/risk", new Dictionary<string, object?> { ["customerId"] = customerId }, body: body);

    /// <summary>GET /api/v1/revenue-guardian/promises · operationId: revenueGuardian_listPromises · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> RevenueGuardianListPromises() =>
        _client.Request("GET", "/api/v1/revenue-guardian/promises");

    /// <summary>POST /api/v1/revenue-guardian/promises · operationId: revenueGuardian_createPromise · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> RevenueGuardianCreatePromise(object? body) =>
        _client.Request("POST", "/api/v1/revenue-guardian/promises", body: body);

    /// <summary>POST /api/v1/revenue-guardian/promises/monitor · operationId: revenueGuardian_monitorPromises · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> RevenueGuardianMonitorPromises(object? body) =>
        _client.Request("POST", "/api/v1/revenue-guardian/promises/monitor", body: body);

    /// <summary>GET /api/v1/revenue-guardian/recommendations · operationId: revenueGuardian_listRecommendations · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> RevenueGuardianListRecommendations() =>
        _client.Request("GET", "/api/v1/revenue-guardian/recommendations");

    /// <summary>POST /api/v1/revenue-guardian/recommendations · operationId: revenueGuardian_createRecommendation · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> RevenueGuardianCreateRecommendation(object? body) =>
        _client.Request("POST", "/api/v1/revenue-guardian/recommendations", body: body);

    /// <summary>GET /api/v1/revenue-guardian/workforce · operationId: revenueGuardian_listWorkforce · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> RevenueGuardianListWorkforce() =>
        _client.Request("GET", "/api/v1/revenue-guardian/workforce");

    /// <summary>POST /api/v1/revenue-guardian/workforce · operationId: revenueGuardian_registerWorkforce · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> RevenueGuardianRegisterWorkforce(object? body) =>
        _client.Request("POST", "/api/v1/revenue-guardian/workforce", body: body);

    /// <summary>POST /api/v1/reviews · operationId: review_createReview · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ReviewCreateReview(object? body) =>
        _client.Request("POST", "/api/v1/reviews", body: body);

    /// <summary>PUT /api/v1/reviews/{id} · operationId: review_updateReview · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ReviewUpdateReview(string id, object? body) =>
        _client.Request("PUT", "/api/v1/reviews/{id}", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>DELETE /api/v1/reviews/{id} · operationId: review_deleteReview · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ReviewDeleteReview(string id) =>
        _client.Request("DELETE", "/api/v1/reviews/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>POST /api/v1/reviews/{id}/helpful · operationId: review_toggleHelpful · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ReviewToggleHelpful(string id, object? body) =>
        _client.Request("POST", "/api/v1/reviews/{id}/helpful", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/reviews/{id}/reply · operationId: review_replyToReview · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ReviewReplyToReview(string id, object? body) =>
        _client.Request("POST", "/api/v1/reviews/{id}/reply", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>PUT /api/v1/reviews/admin/{id}/status · operationId: review_adminSetReviewStatus · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ReviewAdminSetReviewStatus(string id, object? body) =>
        _client.Request("PUT", "/api/v1/reviews/admin/{id}/status", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/reviews/admin/all · operationId: review_adminListReviews · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ReviewAdminListReviews() =>
        _client.Request("GET", "/api/v1/reviews/admin/all");

    /// <summary>GET /api/v1/reviews/me · operationId: review_listMyReviews · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ReviewListMyReviews() =>
        _client.Request("GET", "/api/v1/reviews/me");

    /// <summary>GET /api/v1/reviews/product/{productId} · operationId: review_listProductReviews · public endpoint (no bearer token required)</summary>
    public Task<object?> ReviewListProductReviews(string productId) =>
        _client.Request("GET", "/api/v1/reviews/product/{productId}", new Dictionary<string, object?> { ["productId"] = productId });

    /// <summary>POST /api/v1/reviews/upload-photo · operationId: review_uploadReviewPhoto · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ReviewUploadReviewPhoto(object? body) =>
        _client.Request("POST", "/api/v1/reviews/upload-photo", body: body);

    /// <summary>GET /api/v1/search · operationId: search_search · public endpoint (no bearer token required)</summary>
    public Task<object?> SearchSearch() =>
        _client.Request("GET", "/api/v1/search");

    /// <summary>POST /api/v1/search-intelligence/analytics · operationId: searchIntelligence_recordAnalytics · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SearchIntelligenceRecordAnalytics(object? body) =>
        _client.Request("POST", "/api/v1/search-intelligence/analytics", body: body);

    /// <summary>GET /api/v1/search-intelligence/index · operationId: searchIntelligence_listIndexes · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SearchIntelligenceListIndexes() =>
        _client.Request("GET", "/api/v1/search-intelligence/index");

    /// <summary>POST /api/v1/search-intelligence/index · operationId: searchIntelligence_createIndex · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SearchIntelligenceCreateIndex(object? body) =>
        _client.Request("POST", "/api/v1/search-intelligence/index", body: body);

    /// <summary>POST /api/v1/search-intelligence/saved · operationId: searchIntelligence_saveSearch · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SearchIntelligenceSaveSearch(object? body) =>
        _client.Request("POST", "/api/v1/search-intelligence/saved", body: body);

    /// <summary>POST /api/v1/search-intelligence/suggestions · operationId: searchIntelligence_createSuggestion · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SearchIntelligenceCreateSuggestion(object? body) =>
        _client.Request("POST", "/api/v1/search-intelligence/suggestions", body: body);

    /// <summary>POST /api/v1/search-intelligence/synonyms · operationId: searchIntelligence_createSynonym · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SearchIntelligenceCreateSynonym(object? body) =>
        _client.Request("POST", "/api/v1/search-intelligence/synonyms", body: body);

    /// <summary>GET /api/v1/search/autocomplete · operationId: search_autocomplete · public endpoint (no bearer token required)</summary>
    public Task<object?> SearchAutocomplete() =>
        _client.Request("GET", "/api/v1/search/autocomplete");

    /// <summary>POST /api/v1/search/barcode · operationId: search_barcodeSearch · public endpoint (no bearer token required)</summary>
    public Task<object?> SearchBarcodeSearch(object? body) =>
        _client.Request("POST", "/api/v1/search/barcode", body: body);

    /// <summary>POST /api/v1/search/barcode/decode · operationId: search_barcodeDecode · public endpoint (no bearer token required)</summary>
    public Task<object?> SearchBarcodeDecode(object? body) =>
        _client.Request("POST", "/api/v1/search/barcode/decode", body: body);

    /// <summary>GET /api/v1/search/barcode/validate · operationId: search_barcodeValidate · public endpoint (no bearer token required)</summary>
    public Task<object?> SearchBarcodeValidate() =>
        _client.Request("GET", "/api/v1/search/barcode/validate");

    /// <summary>GET /api/v1/search/barcodes · operationId: search_listProductBarcodes · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SearchListProductBarcodes() =>
        _client.Request("GET", "/api/v1/search/barcodes");

    /// <summary>PUT /api/v1/search/barcodes · operationId: search_setProductBarcodes · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SearchSetProductBarcodes(object? body) =>
        _client.Request("PUT", "/api/v1/search/barcodes", body: body);

    /// <summary>GET /api/v1/search/barcodes/availability · operationId: search_checkBarcodeAvailability · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SearchCheckBarcodeAvailability() =>
        _client.Request("GET", "/api/v1/search/barcodes/availability");

    /// <summary>GET /api/v1/search/capabilities · operationId: search_capabilities · public endpoint (no bearer token required)</summary>
    public Task<object?> SearchCapabilities() =>
        _client.Request("GET", "/api/v1/search/capabilities");

    /// <summary>POST /api/v1/search/click · operationId: search_recordClick · public endpoint (no bearer token required)</summary>
    public Task<object?> SearchRecordClick(object? body) =>
        _client.Request("POST", "/api/v1/search/click", body: body);

    /// <summary>GET /api/v1/search/history · operationId: search_recentSearches · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SearchRecentSearches() =>
        _client.Request("GET", "/api/v1/search/history");

    /// <summary>DELETE /api/v1/search/history · operationId: search_clearSearchHistory · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SearchClearSearchHistory() =>
        _client.Request("DELETE", "/api/v1/search/history");

    /// <summary>POST /api/v1/search/image · operationId: search_imageSearch · public endpoint (no bearer token required)</summary>
    public Task<object?> SearchImageSearch(object? body) =>
        _client.Request("POST", "/api/v1/search/image", body: body);

    /// <summary>POST /api/v1/search/image/index · operationId: search_indexProductImage · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SearchIndexProductImage(object? body) =>
        _client.Request("POST", "/api/v1/search/image/index", body: body);

    /// <summary>POST /api/v1/search/image/reindex · operationId: search_reindexAllImages · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SearchReindexAllImages(object? body) =>
        _client.Request("POST", "/api/v1/search/image/reindex", body: body);

    /// <summary>GET /api/v1/search/measurement · operationId: search_measurementSummary · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SearchMeasurementSummary() =>
        _client.Request("GET", "/api/v1/search/measurement");

    /// <summary>GET /api/v1/search/trending · operationId: search_trending · public endpoint (no bearer token required)</summary>
    public Task<object?> SearchTrending() =>
        _client.Request("GET", "/api/v1/search/trending");

    /// <summary>GET /api/v1/search/unified · operationId: search_unifiedSearch · public endpoint (no bearer token required)</summary>
    public Task<object?> SearchUnifiedSearch() =>
        _client.Request("GET", "/api/v1/search/unified");

    /// <summary>POST /api/v1/search/voice · operationId: search_voiceSearch · public endpoint (no bearer token required)</summary>
    public Task<object?> SearchVoiceSearch(object? body) =>
        _client.Request("POST", "/api/v1/search/voice", body: body);

    /// <summary>GET /api/v1/secrets/certificates · operationId: secretsKeyManagement_listCertificates · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SecretsKeyManagementListCertificates() =>
        _client.Request("GET", "/api/v1/secrets/certificates");

    /// <summary>POST /api/v1/secrets/certificates · operationId: secretsKeyManagement_createCertificate · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SecretsKeyManagementCreateCertificate(object? body) =>
        _client.Request("POST", "/api/v1/secrets/certificates", body: body);

    /// <summary>GET /api/v1/secrets/keys · operationId: secretsKeyManagement_listKeys · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SecretsKeyManagementListKeys() =>
        _client.Request("GET", "/api/v1/secrets/keys");

    /// <summary>POST /api/v1/secrets/keys · operationId: secretsKeyManagement_createKey · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SecretsKeyManagementCreateKey(object? body) =>
        _client.Request("POST", "/api/v1/secrets/keys", body: body);

    /// <summary>GET /api/v1/secrets/rotation-policies · operationId: secretsKeyManagement_listRotationPolicies · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SecretsKeyManagementListRotationPolicies() =>
        _client.Request("GET", "/api/v1/secrets/rotation-policies");

    /// <summary>POST /api/v1/secrets/rotation-policies · operationId: secretsKeyManagement_createRotationPolicy · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SecretsKeyManagementCreateRotationPolicy(object? body) =>
        _client.Request("POST", "/api/v1/secrets/rotation-policies", body: body);

    /// <summary>GET /api/v1/secrets/secrets · operationId: secretsKeyManagement_listSecrets · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SecretsKeyManagementListSecrets() =>
        _client.Request("GET", "/api/v1/secrets/secrets");

    /// <summary>POST /api/v1/secrets/secrets · operationId: secretsKeyManagement_storeSecret · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SecretsKeyManagementStoreSecret(object? body) =>
        _client.Request("POST", "/api/v1/secrets/secrets", body: body);

    /// <summary>POST /api/v1/security-comm/actions · operationId: securityComm_moderatorAction · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SecurityCommModeratorAction(object? body) =>
        _client.Request("POST", "/api/v1/security-comm/actions", body: body);

    /// <summary>POST /api/v1/security-comm/attachments · operationId: securityComm_addAttachment · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SecurityCommAddAttachment(object? body) =>
        _client.Request("POST", "/api/v1/security-comm/attachments", body: body);

    /// <summary>POST /api/v1/security-comm/calls/{id}/recordings · operationId: securityComm_addRecording · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SecurityCommAddRecording(string id, object? body) =>
        _client.Request("POST", "/api/v1/security-comm/calls/{id}/recordings", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/security-comm/calls/video · operationId: securityComm_startVideo · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SecurityCommStartVideo(object? body) =>
        _client.Request("POST", "/api/v1/security-comm/calls/video", body: body);

    /// <summary>PUT /api/v1/security-comm/calls/video/{id}/end · operationId: securityComm_endVideo · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SecurityCommEndVideo(string id, object? body) =>
        _client.Request("PUT", "/api/v1/security-comm/calls/video/{id}/end", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/security-comm/calls/voice · operationId: securityComm_startVoice · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SecurityCommStartVoice(object? body) =>
        _client.Request("POST", "/api/v1/security-comm/calls/voice", body: body);

    /// <summary>PUT /api/v1/security-comm/calls/voice/{id}/end · operationId: securityComm_endVoice · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SecurityCommEndVoice(string id, object? body) =>
        _client.Request("PUT", "/api/v1/security-comm/calls/voice/{id}/end", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/security-comm/investigations · operationId: securityComm_createInvestigation · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SecurityCommCreateInvestigation(object? body) =>
        _client.Request("POST", "/api/v1/security-comm/investigations", body: body);

    /// <summary>GET /api/v1/security-comm/reports · operationId: securityComm_listReports · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SecurityCommListReports() =>
        _client.Request("GET", "/api/v1/security-comm/reports");

    /// <summary>POST /api/v1/security-comm/reports · operationId: securityComm_report · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SecurityCommReport(object? body) =>
        _client.Request("POST", "/api/v1/security-comm/reports", body: body);

    /// <summary>PUT /api/v1/security-comm/reports/{id}/resolve · operationId: securityComm_resolveReport · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SecurityCommResolveReport(string id, object? body) =>
        _client.Request("PUT", "/api/v1/security-comm/reports/{id}/resolve", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/security-comm/scan · operationId: securityComm_scanContent · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SecurityCommScanContent(object? body) =>
        _client.Request("POST", "/api/v1/security-comm/scan", body: body);

    /// <summary>GET /api/v1/security-review · operationId: securityReview_getReviewCenter · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SecurityReviewGetReviewCenter() =>
        _client.Request("GET", "/api/v1/security-review");

    /// <summary>GET /api/v1/security-review/audit · operationId: securityReview_listAuditTrail · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SecurityReviewListAuditTrail() =>
        _client.Request("GET", "/api/v1/security-review/audit");

    /// <summary>POST /api/v1/security-review/audit/verify · operationId: securityReview_verifyAuditTrail · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SecurityReviewVerifyAuditTrail(object? body) =>
        _client.Request("POST", "/api/v1/security-review/audit/verify", body: body);

    /// <summary>POST /api/v1/security-review/destinations/{changeUid}/decision · operationId: securityReview_decideDestination · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SecurityReviewDecideDestination(string changeUid, object? body) =>
        _client.Request("POST", "/api/v1/security-review/destinations/{changeUid}/decision", new Dictionary<string, object?> { ["changeUid"] = changeUid }, body: body);

    /// <summary>GET /api/v1/security-review/holds · operationId: securityReview_listPaymentHolds · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SecurityReviewListPaymentHolds() =>
        _client.Request("GET", "/api/v1/security-review/holds");

    /// <summary>POST /api/v1/security-review/holds/{holdUid}/decision · operationId: securityReview_decideHold · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SecurityReviewDecideHold(string holdUid, object? body) =>
        _client.Request("POST", "/api/v1/security-review/holds/{holdUid}/decision", new Dictionary<string, object?> { ["holdUid"] = holdUid }, body: body);

    /// <summary>POST /api/v1/security-review/pin/challenge · operationId: securityReview_createPinChallenge · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SecurityReviewCreatePinChallenge(object? body) =>
        _client.Request("POST", "/api/v1/security-review/pin/challenge", body: body);

    /// <summary>POST /api/v1/security-review/pin/challenge/{challengeUid}/verify · operationId: securityReview_verifyPinChallenge · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SecurityReviewVerifyPinChallenge(string challengeUid, object? body) =>
        _client.Request("POST", "/api/v1/security-review/pin/challenge/{challengeUid}/verify", new Dictionary<string, object?> { ["challengeUid"] = challengeUid }, body: body);

    /// <summary>POST /api/v1/security-review/pin/status · operationId: securityReview_getPinStatus · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SecurityReviewGetPinStatus(object? body) =>
        _client.Request("POST", "/api/v1/security-review/pin/status", body: body);

    /// <summary>POST /api/v1/security-review/pin/verify · operationId: securityReview_verifyPin · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SecurityReviewVerifyPin(object? body) =>
        _client.Request("POST", "/api/v1/security-review/pin/verify", body: body);

    /// <summary>POST /api/v1/security-review/protection/trigger · operationId: securityReview_triggerProtection · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SecurityReviewTriggerProtection(object? body) =>
        _client.Request("POST", "/api/v1/security-review/protection/trigger", body: body);

    /// <summary>POST /api/v1/security-review/staff/role · operationId: securityReview_assignStaffRole · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SecurityReviewAssignStaffRole(object? body) =>
        _client.Request("POST", "/api/v1/security-review/staff/role", body: body);

    /// <summary>POST /api/v1/security-review/support/challenges · operationId: securityReview_createChallenge · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SecurityReviewCreateChallenge(object? body) =>
        _client.Request("POST", "/api/v1/security-review/support/challenges", body: body);

    /// <summary>POST /api/v1/security-review/support/challenges/{challengeUid}/verify · operationId: securityReview_submitChallenge · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SecurityReviewSubmitChallenge(string challengeUid, object? body) =>
        _client.Request("POST", "/api/v1/security-review/support/challenges/{challengeUid}/verify", new Dictionary<string, object?> { ["challengeUid"] = challengeUid }, body: body);

    /// <summary>POST /api/v1/security-review/support/locate · operationId: securityReview_locateForSupport · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SecurityReviewLocateForSupport(object? body) =>
        _client.Request("POST", "/api/v1/security-review/support/locate", body: body);

    /// <summary>GET /api/v1/security-review/support/sessions · operationId: securityReview_listSessions · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SecurityReviewListSessions() =>
        _client.Request("GET", "/api/v1/security-review/support/sessions");

    /// <summary>POST /api/v1/security-review/support/sessions · operationId: securityReview_post_support_sessions · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SecurityReviewPostSupportSessions(object? body) =>
        _client.Request("POST", "/api/v1/security-review/support/sessions", body: body);

    /// <summary>POST /api/v1/security-review/support/sessions/{sessionUid}/end · operationId: securityReview_endSession · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SecurityReviewEndSession(string sessionUid, object? body) =>
        _client.Request("POST", "/api/v1/security-review/support/sessions/{sessionUid}/end", new Dictionary<string, object?> { ["sessionUid"] = sessionUid }, body: body);

    /// <summary>GET /api/v1/security-review/support/sessions/account/{area} · operationId: securityReview_get_support_sessions_account_area · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SecurityReviewGetSupportSessionsAccountArea(string area) =>
        _client.Request("GET", "/api/v1/security-review/support/sessions/account/{area}", new Dictionary<string, object?> { ["area"] = area });

    /// <summary>POST /api/v1/security/2fa/confirm · operationId: security_confirmTwoFactorSetup · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SecurityConfirmTwoFactorSetup(object? body) =>
        _client.Request("POST", "/api/v1/security/2fa/confirm", body: body);

    /// <summary>POST /api/v1/security/2fa/disable · operationId: security_disableTwoFactor · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SecurityDisableTwoFactor(object? body) =>
        _client.Request("POST", "/api/v1/security/2fa/disable", body: body);

    /// <summary>POST /api/v1/security/2fa/setup · operationId: security_startTwoFactorSetup · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SecurityStartTwoFactorSetup(object? body) =>
        _client.Request("POST", "/api/v1/security/2fa/setup", body: body);

    /// <summary>GET /api/v1/security/2fa/status · operationId: security_getTwoFactorStatus · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SecurityGetTwoFactorStatus() =>
        _client.Request("GET", "/api/v1/security/2fa/status");

    /// <summary>GET /api/v1/security/admin/ip-overview · operationId: security_adminIpOverview · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SecurityAdminIpOverview() =>
        _client.Request("GET", "/api/v1/security/admin/ip-overview");

    /// <summary>GET /api/v1/security/devices · operationId: security_getDevices · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SecurityGetDevices() =>
        _client.Request("GET", "/api/v1/security/devices");

    /// <summary>DELETE /api/v1/security/devices/{id} · operationId: security_revokeDevice · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SecurityRevokeDevice(string id) =>
        _client.Request("DELETE", "/api/v1/security/devices/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>GET /api/v1/security/login-activity · operationId: security_getLoginActivity · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SecurityGetLoginActivity() =>
        _client.Request("GET", "/api/v1/security/login-activity");

    /// <summary>GET /api/v1/seo-intelligence/audit · operationId: seoIntelligence_audit · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SeoIntelligenceAudit() =>
        _client.Request("GET", "/api/v1/seo-intelligence/audit");

    /// <summary>GET /api/v1/seo-intelligence/products/{productId} · operationId: seoIntelligence_getProductSeo · public endpoint (no bearer token required)</summary>
    public Task<object?> SeoIntelligenceGetProductSeo(string productId) =>
        _client.Request("GET", "/api/v1/seo-intelligence/products/{productId}", new Dictionary<string, object?> { ["productId"] = productId });

    /// <summary>GET /api/v1/seo-intelligence/security-config · operationId: seoIntelligence_getSecurityConfig · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SeoIntelligenceGetSecurityConfig() =>
        _client.Request("GET", "/api/v1/seo-intelligence/security-config");

    /// <summary>PUT /api/v1/seo-intelligence/security-config · operationId: seoIntelligence_updateSecurityConfig · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SeoIntelligenceUpdateSecurityConfig(object? body) =>
        _client.Request("PUT", "/api/v1/seo-intelligence/security-config", body: body);

    /// <summary>GET /api/v1/seo-intelligence/settings · operationId: seoIntelligence_getSeoSettings · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SeoIntelligenceGetSeoSettings() =>
        _client.Request("GET", "/api/v1/seo-intelligence/settings");

    /// <summary>PUT /api/v1/seo-intelligence/settings · operationId: seoIntelligence_updateSeoSetting · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SeoIntelligenceUpdateSeoSetting(object? body) =>
        _client.Request("PUT", "/api/v1/seo-intelligence/settings", body: body);

    /// <summary>GET /api/v1/seo-intelligence/sitemap · operationId: seoIntelligence_sitemap · public endpoint (no bearer token required)</summary>
    public Task<object?> SeoIntelligenceSitemap() =>
        _client.Request("GET", "/api/v1/seo-intelligence/sitemap");

    /// <summary>POST /api/v1/shipments · operationId: shipment_createShipment · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ShipmentCreateShipment(object? body) =>
        _client.Request("POST", "/api/v1/shipments", body: body);

    /// <summary>GET /api/v1/shipments/{id} · operationId: shipment_getShipment · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ShipmentGetShipment(string id) =>
        _client.Request("GET", "/api/v1/shipments/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>POST /api/v1/shipments/{id}/assign · operationId: shipment_assignDriver · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ShipmentAssignDriver(string id, object? body) =>
        _client.Request("POST", "/api/v1/shipments/{id}/assign", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/shipments/{id}/proof · operationId: shipment_uploadProof · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ShipmentUploadProof(string id, object? body) =>
        _client.Request("POST", "/api/v1/shipments/{id}/proof", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>PUT /api/v1/shipments/{id}/status · operationId: shipment_updateStatus · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ShipmentUpdateStatus(string id, object? body) =>
        _client.Request("PUT", "/api/v1/shipments/{id}/status", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/shipments/driver/jobs · operationId: shipment_deliveryJobs · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ShipmentDeliveryJobs() =>
        _client.Request("GET", "/api/v1/shipments/driver/jobs");

    /// <summary>GET /api/v1/shipments/order/{orderId} · operationId: shipment_getByOrder · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ShipmentGetByOrder(string orderId) =>
        _client.Request("GET", "/api/v1/shipments/order/{orderId}", new Dictionary<string, object?> { ["orderId"] = orderId });

    /// <summary>GET /api/v1/shipments/track/{trackingNumber} · operationId: shipment_track · public endpoint (no bearer token required)</summary>
    public Task<object?> ShipmentTrack(string trackingNumber) =>
        _client.Request("GET", "/api/v1/shipments/track/{trackingNumber}", new Dictionary<string, object?> { ["trackingNumber"] = trackingNumber });

    /// <summary>GET /api/v1/shipments/vendor/all · operationId: shipment_vendorShipments · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ShipmentVendorShipments() =>
        _client.Request("GET", "/api/v1/shipments/vendor/all");

    /// <summary>POST /api/v1/show-love/gift · operationId: showLove_sendLove · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ShowLoveSendLove(object? body) =>
        _client.Request("POST", "/api/v1/show-love/gift", body: body);

    /// <summary>POST /api/v1/show-love/products/{productId}/like · operationId: showLove_likeProduct · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ShowLoveLikeProduct(string productId, object? body) =>
        _client.Request("POST", "/api/v1/show-love/products/{productId}/like", new Dictionary<string, object?> { ["productId"] = productId }, body: body);

    /// <summary>DELETE /api/v1/show-love/products/{productId}/like · operationId: showLove_unlikeProduct · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ShowLoveUnlikeProduct(string productId) =>
        _client.Request("DELETE", "/api/v1/show-love/products/{productId}/like", new Dictionary<string, object?> { ["productId"] = productId });

    /// <summary>GET /api/v1/show-love/received · operationId: showLove_loveReceived · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ShowLoveLoveReceived() =>
        _client.Request("GET", "/api/v1/show-love/received");

    /// <summary>POST /api/v1/show-love/vendors/{vendorId}/follow · operationId: showLove_followVendor · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ShowLoveFollowVendor(string vendorId, object? body) =>
        _client.Request("POST", "/api/v1/show-love/vendors/{vendorId}/follow", new Dictionary<string, object?> { ["vendorId"] = vendorId }, body: body);

    /// <summary>DELETE /api/v1/show-love/vendors/{vendorId}/follow · operationId: showLove_unfollowVendor · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ShowLoveUnfollowVendor(string vendorId) =>
        _client.Request("DELETE", "/api/v1/show-love/vendors/{vendorId}/follow", new Dictionary<string, object?> { ["vendorId"] = vendorId });

    /// <summary>POST /api/v1/simulation/runs · operationId: businessSimulation_runScenario · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> BusinessSimulationRunScenario(object? body) =>
        _client.Request("POST", "/api/v1/simulation/runs", body: body);

    /// <summary>GET /api/v1/simulation/scenarios · operationId: businessSimulation_listScenarios · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> BusinessSimulationListScenarios() =>
        _client.Request("GET", "/api/v1/simulation/scenarios");

    /// <summary>POST /api/v1/simulation/scenarios · operationId: businessSimulation_createScenario · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> BusinessSimulationCreateScenario(object? body) =>
        _client.Request("POST", "/api/v1/simulation/scenarios", body: body);

    /// <summary>GET /api/v1/simulation/scenarios/{scenarioId}/runs · operationId: businessSimulation_listRuns · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> BusinessSimulationListRuns(string scenarioId) =>
        _client.Request("GET", "/api/v1/simulation/scenarios/{scenarioId}/runs", new Dictionary<string, object?> { ["scenarioId"] = scenarioId });

    /// <summary>GET /api/v1/smm/admin/orders · operationId: smmPanel_adminListOrders · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SmmPanelAdminListOrders() =>
        _client.Request("GET", "/api/v1/smm/admin/orders");

    /// <summary>GET /api/v1/smm/admin/providers · operationId: smmPanel_adminListProviders · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SmmPanelAdminListProviders() =>
        _client.Request("GET", "/api/v1/smm/admin/providers");

    /// <summary>PUT /api/v1/smm/admin/providers · operationId: smmPanel_adminUpsertProvider · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SmmPanelAdminUpsertProvider(object? body) =>
        _client.Request("PUT", "/api/v1/smm/admin/providers", body: body);

    /// <summary>DELETE /api/v1/smm/admin/providers/{id} · operationId: smmPanel_adminDeleteProvider · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SmmPanelAdminDeleteProvider(string id) =>
        _client.Request("DELETE", "/api/v1/smm/admin/providers/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>GET /api/v1/smm/admin/providers/{id}/impact · operationId: smmPanel_adminProviderDeletionImpact · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SmmPanelAdminProviderDeletionImpact(string id) =>
        _client.Request("GET", "/api/v1/smm/admin/providers/{id}/impact", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>POST /api/v1/smm/admin/providers/{id}/sync-balance · operationId: smmPanel_adminSyncProviderBalance · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SmmPanelAdminSyncProviderBalance(string id, object? body) =>
        _client.Request("POST", "/api/v1/smm/admin/providers/{id}/sync-balance", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/smm/admin/providers/{id}/sync-services · operationId: smmPanel_adminSyncProviderServices · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SmmPanelAdminSyncProviderServices(string id, object? body) =>
        _client.Request("POST", "/api/v1/smm/admin/providers/{id}/sync-services", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/smm/admin/services · operationId: smmPanel_adminListServices · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SmmPanelAdminListServices() =>
        _client.Request("GET", "/api/v1/smm/admin/services");

    /// <summary>DELETE /api/v1/smm/admin/services · operationId: smmPanel_adminDeleteAllServices · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SmmPanelAdminDeleteAllServices() =>
        _client.Request("DELETE", "/api/v1/smm/admin/services");

    /// <summary>PATCH /api/v1/smm/admin/services/{id} · operationId: smmPanel_adminUpdateService · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SmmPanelAdminUpdateService(string id, object? body) =>
        _client.Request("PATCH", "/api/v1/smm/admin/services/{id}", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/smm/admin/services/impact · operationId: smmPanel_adminCatalogDeletionImpact · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SmmPanelAdminCatalogDeletionImpact() =>
        _client.Request("GET", "/api/v1/smm/admin/services/impact");

    /// <summary>GET /api/v1/smm/admin/stats · operationId: smmPanel_adminStats · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SmmPanelAdminStats() =>
        _client.Request("GET", "/api/v1/smm/admin/stats");

    /// <summary>POST /api/v1/smm/admin/sweep · operationId: smmPanel_adminRunSweep · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SmmPanelAdminRunSweep(object? body) =>
        _client.Request("POST", "/api/v1/smm/admin/sweep", body: body);

    /// <summary>POST /api/v1/smm/admin/sweep/avg-time · operationId: smmPanel_adminRunAvgTimeSweep · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SmmPanelAdminRunAvgTimeSweep(object? body) =>
        _client.Request("POST", "/api/v1/smm/admin/sweep/avg-time", body: body);

    /// <summary>POST /api/v1/smm/admin/sweep/subscriptions · operationId: smmPanel_adminRunSubscriptionSweep · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SmmPanelAdminRunSubscriptionSweep(object? body) =>
        _client.Request("POST", "/api/v1/smm/admin/sweep/subscriptions", body: body);

    /// <summary>GET /api/v1/smm/admin/users/{userId}/prices · operationId: smmPanel_adminListUserPrices · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SmmPanelAdminListUserPrices(string userId) =>
        _client.Request("GET", "/api/v1/smm/admin/users/{userId}/prices", new Dictionary<string, object?> { ["userId"] = userId });

    /// <summary>PUT /api/v1/smm/admin/users/prices · operationId: smmPanel_adminSetUserPrice · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SmmPanelAdminSetUserPrice(object? body) =>
        _client.Request("PUT", "/api/v1/smm/admin/users/prices", body: body);

    /// <summary>GET /api/v1/smm/favorites · operationId: smmPanel_listFavorites · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SmmPanelListFavorites() =>
        _client.Request("GET", "/api/v1/smm/favorites");

    /// <summary>POST /api/v1/smm/favorites/{id} · operationId: smmPanel_toggleFavorite · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SmmPanelToggleFavorite(string id, object? body) =>
        _client.Request("POST", "/api/v1/smm/favorites/{id}", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/smm/orders · operationId: smmPanel_listMyOrders · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SmmPanelListMyOrders() =>
        _client.Request("GET", "/api/v1/smm/orders");

    /// <summary>POST /api/v1/smm/orders · operationId: smmPanel_placeOrder · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SmmPanelPlaceOrder(object? body) =>
        _client.Request("POST", "/api/v1/smm/orders", body: body);

    /// <summary>POST /api/v1/smm/orders/{id}/cancel · operationId: smmPanel_cancelOrder · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SmmPanelCancelOrder(string id, object? body) =>
        _client.Request("POST", "/api/v1/smm/orders/{id}/cancel", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/smm/orders/{id}/refill · operationId: smmPanel_refillOrder · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SmmPanelRefillOrder(string id, object? body) =>
        _client.Request("POST", "/api/v1/smm/orders/{id}/refill", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/smm/orders/{id}/sync · operationId: smmPanel_syncMyOrder · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SmmPanelSyncMyOrder(string id, object? body) =>
        _client.Request("POST", "/api/v1/smm/orders/{id}/sync", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/smm/orders/mass · operationId: smmPanel_massOrder · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SmmPanelMassOrder(object? body) =>
        _client.Request("POST", "/api/v1/smm/orders/mass", body: body);

    /// <summary>POST /api/v1/smm/reseller/keys · operationId: smmPanel_issueResellerKey · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SmmPanelIssueResellerKey(object? body) =>
        _client.Request("POST", "/api/v1/smm/reseller/keys", body: body);

    /// <summary>GET /api/v1/smm/services · operationId: smmPanel_listServices · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SmmPanelListServices() =>
        _client.Request("GET", "/api/v1/smm/services");

    /// <summary>POST /api/v1/smm/services/quote · operationId: smmPanel_quote · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SmmPanelQuote(object? body) =>
        _client.Request("POST", "/api/v1/smm/services/quote", body: body);

    /// <summary>GET /api/v1/smm/subscriptions · operationId: smmPanel_listSubscriptions · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SmmPanelListSubscriptions() =>
        _client.Request("GET", "/api/v1/smm/subscriptions");

    /// <summary>POST /api/v1/smm/subscriptions · operationId: smmPanel_createSubscription · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SmmPanelCreateSubscription(object? body) =>
        _client.Request("POST", "/api/v1/smm/subscriptions", body: body);

    /// <summary>PATCH /api/v1/smm/subscriptions/{id} · operationId: smmPanel_updateSubscription · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SmmPanelUpdateSubscription(string id, object? body) =>
        _client.Request("PATCH", "/api/v1/smm/subscriptions/{id}", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/sms-api/account · operationId: sms_account_2 · public endpoint (no bearer token required)</summary>
    public Task<object?> SmsAccount_2() =>
        _client.Request("GET", "/api/v1/sms-api/account");

    /// <summary>POST /api/v1/sms-api/account · operationId: sms_requestAccount_2 · public endpoint (no bearer token required)</summary>
    public Task<object?> SmsRequestAccount_2(object? body) =>
        _client.Request("POST", "/api/v1/sms-api/account", body: body);

    /// <summary>GET /api/v1/sms-api/balance · operationId: sms_balance_2 · public endpoint (no bearer token required)</summary>
    public Task<object?> SmsBalance_2() =>
        _client.Request("GET", "/api/v1/sms-api/balance");

    /// <summary>GET /api/v1/sms-api/campaigns · operationId: sms_campaigns_2 · public endpoint (no bearer token required)</summary>
    public Task<object?> SmsCampaigns_2() =>
        _client.Request("GET", "/api/v1/sms-api/campaigns");

    /// <summary>GET /api/v1/sms-api/campaigns/{id} · operationId: sms_campaign_2 · public endpoint (no bearer token required)</summary>
    public Task<object?> SmsCampaign_2(string id) =>
        _client.Request("GET", "/api/v1/sms-api/campaigns/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>POST /api/v1/sms-api/campaigns/{id}/cancel · operationId: sms_cancel_2 · public endpoint (no bearer token required)</summary>
    public Task<object?> SmsCancel_2(string id, object? body) =>
        _client.Request("POST", "/api/v1/sms-api/campaigns/{id}/cancel", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/sms-api/campaigns/lookup · operationId: sms_lookupCampaign_2 · public endpoint (no bearer token required)</summary>
    public Task<object?> SmsLookupCampaign_2() =>
        _client.Request("GET", "/api/v1/sms-api/campaigns/lookup");

    /// <summary>GET /api/v1/sms-api/contacts · operationId: sms_contacts_2 · public endpoint (no bearer token required)</summary>
    public Task<object?> SmsContacts_2() =>
        _client.Request("GET", "/api/v1/sms-api/contacts");

    /// <summary>POST /api/v1/sms-api/contacts · operationId: sms_saveContacts_2 · public endpoint (no bearer token required)</summary>
    public Task<object?> SmsSaveContacts_2(object? body) =>
        _client.Request("POST", "/api/v1/sms-api/contacts", body: body);

    /// <summary>POST /api/v1/sms-api/contacts/opt-out · operationId: sms_optOut_2 · public endpoint (no bearer token required)</summary>
    public Task<object?> SmsOptOut_2(object? body) =>
        _client.Request("POST", "/api/v1/sms-api/contacts/opt-out", body: body);

    /// <summary>POST /api/v1/sms-api/messages · operationId: sms_submit_2 · public endpoint (no bearer token required)</summary>
    public Task<object?> SmsSubmit_2(object? body) =>
        _client.Request("POST", "/api/v1/sms-api/messages", body: body);

    /// <summary>GET /api/v1/sms-api/messages/{id} · operationId: sms_message_2 · public endpoint (no bearer token required)</summary>
    public Task<object?> SmsMessage_2(string id) =>
        _client.Request("GET", "/api/v1/sms-api/messages/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>POST /api/v1/sms-api/quote · operationId: sms_quote_2 · public endpoint (no bearer token required)</summary>
    public Task<object?> SmsQuote_2(object? body) =>
        _client.Request("POST", "/api/v1/sms-api/quote", body: body);

    /// <summary>POST /api/v1/sms-api/sandbox/validate · operationId: sms_sandboxValidate · public endpoint (no bearer token required)</summary>
    public Task<object?> SmsSandboxValidate(object? body) =>
        _client.Request("POST", "/api/v1/sms-api/sandbox/validate", body: body);

    /// <summary>GET /api/v1/sms-api/sender-ids · operationId: sms_senders_2 · public endpoint (no bearer token required)</summary>
    public Task<object?> SmsSenders_2() =>
        _client.Request("GET", "/api/v1/sms-api/sender-ids");

    /// <summary>POST /api/v1/sms-api/sender-ids · operationId: sms_requestSender_2 · public endpoint (no bearer token required)</summary>
    public Task<object?> SmsRequestSender_2(object? body) =>
        _client.Request("POST", "/api/v1/sms-api/sender-ids", body: body);

    /// <summary>GET /api/v1/sms-api/transactions · operationId: sms_transactions_2 · public endpoint (no bearer token required)</summary>
    public Task<object?> SmsTransactions_2() =>
        _client.Request("GET", "/api/v1/sms-api/transactions");

    /// <summary>GET /api/v1/sms/account · operationId: sms_account · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SmsAccount() =>
        _client.Request("GET", "/api/v1/sms/account");

    /// <summary>POST /api/v1/sms/account · operationId: sms_requestAccount · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SmsRequestAccount(object? body) =>
        _client.Request("POST", "/api/v1/sms/account", body: body);

    /// <summary>GET /api/v1/sms/admin/accounts · operationId: sms_accountReviews · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SmsAccountReviews() =>
        _client.Request("GET", "/api/v1/sms/admin/accounts");

    /// <summary>POST /api/v1/sms/admin/accounts/{id}/review · operationId: sms_reviewAccount · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SmsReviewAccount(string id, object? body) =>
        _client.Request("POST", "/api/v1/sms/admin/accounts/{id}/review", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/sms/admin/finance-estimate · operationId: sms_financeEstimate · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SmsFinanceEstimate() =>
        _client.Request("GET", "/api/v1/sms/admin/finance-estimate");

    /// <summary>GET /api/v1/sms/admin/issues · operationId: sms_issues · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SmsIssues() =>
        _client.Request("GET", "/api/v1/sms/admin/issues");

    /// <summary>POST /api/v1/sms/admin/messages/{id}/refund · operationId: sms_refund · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SmsRefund(string id, object? body) =>
        _client.Request("POST", "/api/v1/sms/admin/messages/{id}/refund", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/sms/admin/operations · operationId: sms_operations · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SmsOperations() =>
        _client.Request("GET", "/api/v1/sms/admin/operations");

    /// <summary>GET /api/v1/sms/admin/prices · operationId: sms_prices · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SmsPrices() =>
        _client.Request("GET", "/api/v1/sms/admin/prices");

    /// <summary>POST /api/v1/sms/admin/prices · operationId: sms_createPrice · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SmsCreatePrice(object? body) =>
        _client.Request("POST", "/api/v1/sms/admin/prices", body: body);

    /// <summary>POST /api/v1/sms/admin/prices/{id}/deactivate · operationId: sms_deactivatePrice · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SmsDeactivatePrice(string id, object? body) =>
        _client.Request("POST", "/api/v1/sms/admin/prices/{id}/deactivate", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/sms/admin/provider · operationId: sms_providerConfig · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SmsProviderConfig() =>
        _client.Request("GET", "/api/v1/sms/admin/provider");

    /// <summary>PUT /api/v1/sms/admin/provider · operationId: sms_saveProvider · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SmsSaveProvider(object? body) =>
        _client.Request("PUT", "/api/v1/sms/admin/provider", body: body);

    /// <summary>GET /api/v1/sms/admin/sender-ids · operationId: sms_approvals · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SmsApprovals() =>
        _client.Request("GET", "/api/v1/sms/admin/sender-ids");

    /// <summary>POST /api/v1/sms/admin/sender-ids/{id}/review · operationId: sms_reviewSender · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SmsReviewSender(string id, object? body) =>
        _client.Request("POST", "/api/v1/sms/admin/sender-ids/{id}/review", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/sms/balance · operationId: sms_balance · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SmsBalance() =>
        _client.Request("GET", "/api/v1/sms/balance");

    /// <summary>GET /api/v1/sms/campaigns · operationId: sms_campaigns · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SmsCampaigns() =>
        _client.Request("GET", "/api/v1/sms/campaigns");

    /// <summary>POST /api/v1/sms/campaigns · operationId: sms_submit · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SmsSubmit(object? body) =>
        _client.Request("POST", "/api/v1/sms/campaigns", body: body);

    /// <summary>GET /api/v1/sms/campaigns/{id} · operationId: sms_campaign · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SmsCampaign(string id) =>
        _client.Request("GET", "/api/v1/sms/campaigns/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>POST /api/v1/sms/campaigns/{id}/cancel · operationId: sms_cancel · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SmsCancel(string id, object? body) =>
        _client.Request("POST", "/api/v1/sms/campaigns/{id}/cancel", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/sms/campaigns/lookup · operationId: sms_lookupCampaign · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SmsLookupCampaign() =>
        _client.Request("GET", "/api/v1/sms/campaigns/lookup");

    /// <summary>GET /api/v1/sms/contacts · operationId: sms_contacts · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SmsContacts() =>
        _client.Request("GET", "/api/v1/sms/contacts");

    /// <summary>POST /api/v1/sms/contacts · operationId: sms_saveContacts · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SmsSaveContacts(object? body) =>
        _client.Request("POST", "/api/v1/sms/contacts", body: body);

    /// <summary>POST /api/v1/sms/contacts/opt-out · operationId: sms_optOut · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SmsOptOut(object? body) =>
        _client.Request("POST", "/api/v1/sms/contacts/opt-out", body: body);

    /// <summary>GET /api/v1/sms/messages/{id} · operationId: sms_message · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SmsMessage(string id) =>
        _client.Request("GET", "/api/v1/sms/messages/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>POST /api/v1/sms/quote · operationId: sms_quote · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SmsQuote(object? body) =>
        _client.Request("POST", "/api/v1/sms/quote", body: body);

    /// <summary>GET /api/v1/sms/sender-ids · operationId: sms_senders · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SmsSenders() =>
        _client.Request("GET", "/api/v1/sms/sender-ids");

    /// <summary>POST /api/v1/sms/sender-ids · operationId: sms_requestSender · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SmsRequestSender(object? body) =>
        _client.Request("POST", "/api/v1/sms/sender-ids", body: body);

    /// <summary>GET /api/v1/sms/transactions · operationId: sms_transactions · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SmsTransactions() =>
        _client.Request("GET", "/api/v1/sms/transactions");

    /// <summary>GET /api/v1/store/settings · operationId: store_getStoreSettings · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> StoreGetStoreSettings() =>
        _client.Request("GET", "/api/v1/store/settings");

    /// <summary>PUT /api/v1/store/settings · operationId: store_updateStoreSettings · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> StoreUpdateStoreSettings(object? body) =>
        _client.Request("PUT", "/api/v1/store/settings", body: body);

    /// <summary>GET /api/v1/store/settings/{category} · operationId: store_getStoreSettingsCategory · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> StoreGetStoreSettingsCategory(string category) =>
        _client.Request("GET", "/api/v1/store/settings/{category}", new Dictionary<string, object?> { ["category"] = category });

    /// <summary>PUT /api/v1/store/settings/{category} · operationId: store_updateStoreSettingsCategory · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> StoreUpdateStoreSettingsCategory(string category, object? body) =>
        _client.Request("PUT", "/api/v1/store/settings/{category}", new Dictionary<string, object?> { ["category"] = category }, body: body);

    /// <summary>DELETE /api/v1/storefront/browsing-history · operationId: storefront_clearBrowsingHistory · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> StorefrontClearBrowsingHistory() =>
        _client.Request("DELETE", "/api/v1/storefront/browsing-history");

    /// <summary>GET /api/v1/storefront/feed · operationId: storefront_getStorefrontFeed · public endpoint (no bearer token required)</summary>
    public Task<object?> StorefrontGetStorefrontFeed() =>
        _client.Request("GET", "/api/v1/storefront/feed");

    /// <summary>GET /api/v1/storefront/homepage · operationId: storefront_getActiveHomepage · public endpoint (no bearer token required)</summary>
    public Task<object?> StorefrontGetActiveHomepage() =>
        _client.Request("GET", "/api/v1/storefront/homepage");

    /// <summary>GET /api/v1/storefront/homepages · operationId: storefront_listHomepages · public endpoint (no bearer token required)</summary>
    public Task<object?> StorefrontListHomepages() =>
        _client.Request("GET", "/api/v1/storefront/homepages");

    /// <summary>PUT /api/v1/storefront/homepages/{id}/activate · operationId: storefront_activateHomepage · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> StorefrontActivateHomepage(string id, object? body) =>
        _client.Request("PUT", "/api/v1/storefront/homepages/{id}/activate", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>PUT /api/v1/storefront/homepages/{id}/config · operationId: storefront_updateHomepageConfig · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> StorefrontUpdateHomepageConfig(string id, object? body) =>
        _client.Request("PUT", "/api/v1/storefront/homepages/{id}/config", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/storefront/products/{id}/also-viewed · operationId: storefront_getAlsoViewed · public endpoint (no bearer token required)</summary>
    public Task<object?> StorefrontGetAlsoViewed(string id) =>
        _client.Request("GET", "/api/v1/storefront/products/{id}/also-viewed", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>GET /api/v1/storefront/products/{id}/frequently-bought · operationId: storefront_getFrequentlyBought · public endpoint (no bearer token required)</summary>
    public Task<object?> StorefrontGetFrequentlyBought(string id) =>
        _client.Request("GET", "/api/v1/storefront/products/{id}/frequently-bought", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>GET /api/v1/storefront/products/{id}/recommendations · operationId: storefront_getRecommendations · public endpoint (no bearer token required)</summary>
    public Task<object?> StorefrontGetRecommendations(string id) =>
        _client.Request("GET", "/api/v1/storefront/products/{id}/recommendations", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>POST /api/v1/storefront/products/{id}/view · operationId: storefront_recordView · public endpoint (no bearer token required)</summary>
    public Task<object?> StorefrontRecordView(string id, object? body) =>
        _client.Request("POST", "/api/v1/storefront/products/{id}/view", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/storefront/recently-viewed · operationId: storefront_getRecentlyViewed · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> StorefrontGetRecentlyViewed() =>
        _client.Request("GET", "/api/v1/storefront/recently-viewed");

    /// <summary>POST /api/v1/storefront/recommendations/browsing-history · operationId: storefront_getBrowsingHistoryRail · public endpoint (no bearer token required)</summary>
    public Task<object?> StorefrontGetBrowsingHistoryRail(object? body) =>
        _client.Request("POST", "/api/v1/storefront/recommendations/browsing-history", body: body);

    /// <summary>POST /api/v1/storefront/recommendations/feedback · operationId: storefront_recordFeedback · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> StorefrontRecordFeedback(object? body) =>
        _client.Request("POST", "/api/v1/storefront/recommendations/feedback", body: body);

    /// <summary>GET /api/v1/storefront/recommendations/personalized · operationId: storefront_getPersonalized · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> StorefrontGetPersonalized() =>
        _client.Request("GET", "/api/v1/storefront/recommendations/personalized");

    /// <summary>GET /api/v1/storefront/top-selling · operationId: storefront_getTopSellingProducts · public endpoint (no bearer token required)</summary>
    public Task<object?> StorefrontGetTopSellingProducts() =>
        _client.Request("GET", "/api/v1/storefront/top-selling");

    /// <summary>POST /api/v1/stream-products/{productId}/playback · operationId: stream_track · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> StreamTrack(string productId, object? body) =>
        _client.Request("POST", "/api/v1/stream-products/{productId}/playback", new Dictionary<string, object?> { ["productId"] = productId }, body: body);

    /// <summary>GET /api/v1/stream-products/{productId}/playback/summary · operationId: stream_summary · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> StreamSummary(string productId) =>
        _client.Request("GET", "/api/v1/stream-products/{productId}/playback/summary", new Dictionary<string, object?> { ["productId"] = productId });

    /// <summary>GET /api/v1/stream-products/{productId}/sessions · operationId: stream_listSessions · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> StreamListSessions(string productId) =>
        _client.Request("GET", "/api/v1/stream-products/{productId}/sessions", new Dictionary<string, object?> { ["productId"] = productId });

    /// <summary>POST /api/v1/stream-products/{productId}/sessions · operationId: stream_createSession · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> StreamCreateSession(string productId, object? body) =>
        _client.Request("POST", "/api/v1/stream-products/{productId}/sessions", new Dictionary<string, object?> { ["productId"] = productId }, body: body);

    /// <summary>GET /api/v1/subscription-commerce/boxes · operationId: subscriptionCommerce_get_boxes · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SubscriptionCommerceGetBoxes() =>
        _client.Request("GET", "/api/v1/subscription-commerce/boxes");

    /// <summary>POST /api/v1/subscription-commerce/boxes · operationId: subscriptionCommerce_post_boxes · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SubscriptionCommercePostBoxes(object? body) =>
        _client.Request("POST", "/api/v1/subscription-commerce/boxes", body: body);

    /// <summary>POST /api/v1/subscription-commerce/usage · operationId: subscriptionCommerce_post_usage · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SubscriptionCommercePostUsage(object? body) =>
        _client.Request("POST", "/api/v1/subscription-commerce/usage", body: body);

    /// <summary>GET /api/v1/subscription-commerce/usage/{subscriptionId} · operationId: subscriptionCommerce_get_usage_subscriptionId · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SubscriptionCommerceGetUsageSubscriptionId(string subscriptionId) =>
        _client.Request("GET", "/api/v1/subscription-commerce/usage/{subscriptionId}", new Dictionary<string, object?> { ["subscriptionId"] = subscriptionId });

    /// <summary>GET /api/v1/subscriptions/admin/all · operationId: subscription_adminListSubscriptions · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SubscriptionAdminListSubscriptions() =>
        _client.Request("GET", "/api/v1/subscriptions/admin/all");

    /// <summary>GET /api/v1/subscriptions/admin/plans · operationId: subscription_adminListPlans · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SubscriptionAdminListPlans() =>
        _client.Request("GET", "/api/v1/subscriptions/admin/plans");

    /// <summary>GET /api/v1/subscriptions/admin/stats · operationId: subscription_adminSubscriptionStats · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SubscriptionAdminSubscriptionStats() =>
        _client.Request("GET", "/api/v1/subscriptions/admin/stats");

    /// <summary>POST /api/v1/subscriptions/cancel · operationId: subscription_cancelSubscription · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SubscriptionCancelSubscription(object? body) =>
        _client.Request("POST", "/api/v1/subscriptions/cancel", body: body);

    /// <summary>POST /api/v1/subscriptions/change-plan · operationId: subscription_upgradeDowngrade · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SubscriptionUpgradeDowngrade(object? body) =>
        _client.Request("POST", "/api/v1/subscriptions/change-plan", body: body);

    /// <summary>GET /api/v1/subscriptions/me · operationId: subscription_getMySubscription · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SubscriptionGetMySubscription() =>
        _client.Request("GET", "/api/v1/subscriptions/me");

    /// <summary>GET /api/v1/subscriptions/me/invoices · operationId: subscription_myInvoices · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SubscriptionMyInvoices() =>
        _client.Request("GET", "/api/v1/subscriptions/me/invoices");

    /// <summary>POST /api/v1/subscriptions/pause · operationId: subscription_pauseSubscription · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SubscriptionPauseSubscription(object? body) =>
        _client.Request("POST", "/api/v1/subscriptions/pause", body: body);

    /// <summary>GET /api/v1/subscriptions/plans · operationId: subscription_listPlans · public endpoint (no bearer token required)</summary>
    public Task<object?> SubscriptionListPlans() =>
        _client.Request("GET", "/api/v1/subscriptions/plans");

    /// <summary>POST /api/v1/subscriptions/plans · operationId: subscription_createPlan · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SubscriptionCreatePlan(object? body) =>
        _client.Request("POST", "/api/v1/subscriptions/plans", body: body);

    /// <summary>PUT /api/v1/subscriptions/plans/{id} · operationId: subscription_updatePlan · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SubscriptionUpdatePlan(string id, object? body) =>
        _client.Request("PUT", "/api/v1/subscriptions/plans/{id}", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/subscriptions/resume · operationId: subscription_resumeSubscription · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SubscriptionResumeSubscription(object? body) =>
        _client.Request("POST", "/api/v1/subscriptions/resume", body: body);

    /// <summary>POST /api/v1/subscriptions/subscribe · operationId: subscription_subscribe · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SubscriptionSubscribe(object? body) =>
        _client.Request("POST", "/api/v1/subscriptions/subscribe", body: body);

    /// <summary>GET /api/v1/super-admin/configuration · operationId: superAdminConfiguration_configurationOverview · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SuperAdminConfigurationConfigurationOverview() =>
        _client.Request("GET", "/api/v1/super-admin/configuration");

    /// <summary>GET /api/v1/super-admin/configuration/auth-providers · operationId: superAdminConfiguration_providerOverview · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SuperAdminConfigurationProviderOverview() =>
        _client.Request("GET", "/api/v1/super-admin/configuration/auth-providers");

    /// <summary>PATCH /api/v1/super-admin/configuration/auth-providers/{provider} · operationId: superAdminConfiguration_saveProvider · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SuperAdminConfigurationSaveProvider(string provider, object? body) =>
        _client.Request("PATCH", "/api/v1/super-admin/configuration/auth-providers/{provider}", new Dictionary<string, object?> { ["provider"] = provider }, body: body);

    /// <summary>PATCH /api/v1/super-admin/configuration/auth-providers/{provider}/state · operationId: superAdminConfiguration_setProviderState · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SuperAdminConfigurationSetProviderState(string provider, object? body) =>
        _client.Request("PATCH", "/api/v1/super-admin/configuration/auth-providers/{provider}/state", new Dictionary<string, object?> { ["provider"] = provider }, body: body);

    /// <summary>POST /api/v1/super-admin/configuration/auth-providers/{provider}/validate · operationId: superAdminConfiguration_validateProvider · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SuperAdminConfigurationValidateProvider(string provider, object? body) =>
        _client.Request("POST", "/api/v1/super-admin/configuration/auth-providers/{provider}/validate", new Dictionary<string, object?> { ["provider"] = provider }, body: body);

    /// <summary>PATCH /api/v1/super-admin/configuration/integrations/{id} · operationId: superAdminConfiguration_updateIntegrationConfig · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SuperAdminConfigurationUpdateIntegrationConfig(string id, object? body) =>
        _client.Request("PATCH", "/api/v1/super-admin/configuration/integrations/{id}", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>PUT /api/v1/super-admin/configuration/secrets/{key} · operationId: superAdminConfiguration_storeSecret · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SuperAdminConfigurationStoreSecret(string key, object? body) =>
        _client.Request("PUT", "/api/v1/super-admin/configuration/secrets/{key}", new Dictionary<string, object?> { ["key"] = key }, body: body);

    /// <summary>PATCH /api/v1/super-admin/configuration/secrets/{key} · operationId: superAdminConfiguration_updateSecretState · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SuperAdminConfigurationUpdateSecretState(string key, object? body) =>
        _client.Request("PATCH", "/api/v1/super-admin/configuration/secrets/{key}", new Dictionary<string, object?> { ["key"] = key }, body: body);

    /// <summary>DELETE /api/v1/super-admin/configuration/secrets/{key} · operationId: superAdminConfiguration_retireSecret · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SuperAdminConfigurationRetireSecret(string key) =>
        _client.Request("DELETE", "/api/v1/super-admin/configuration/secrets/{key}", new Dictionary<string, object?> { ["key"] = key });

    /// <summary>PUT /api/v1/super-admin/configuration/settings/{key} · operationId: superAdminConfiguration_updatePlatformSetting · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SuperAdminConfigurationUpdatePlatformSetting(string key, object? body) =>
        _client.Request("PUT", "/api/v1/super-admin/configuration/settings/{key}", new Dictionary<string, object?> { ["key"] = key }, body: body);

    /// <summary>GET /api/v1/super-admin/payout-policy · operationId: superAdminConfiguration_getPolicy · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SuperAdminConfigurationGetPolicy() =>
        _client.Request("GET", "/api/v1/super-admin/payout-policy");

    /// <summary>PUT /api/v1/super-admin/payout-policy · operationId: superAdminConfiguration_updatePolicy · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SuperAdminConfigurationUpdatePolicy(object? body) =>
        _client.Request("PUT", "/api/v1/super-admin/payout-policy", body: body);

    /// <summary>POST /api/v1/super-admin/payout-policy/sweep · operationId: superAdminConfiguration_runSweep · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SuperAdminConfigurationRunSweep(object? body) =>
        _client.Request("POST", "/api/v1/super-admin/payout-policy/sweep", body: body);

    /// <summary>GET /api/v1/super-admin/tripgic · operationId: superAdminConfiguration_overview · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SuperAdminConfigurationOverview() =>
        _client.Request("GET", "/api/v1/super-admin/tripgic");

    /// <summary>PUT /api/v1/super-admin/tripgic/credentials/{environment} · operationId: superAdminConfiguration_saveCredentials · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SuperAdminConfigurationSaveCredentials(string environment, object? body) =>
        _client.Request("PUT", "/api/v1/super-admin/tripgic/credentials/{environment}", new Dictionary<string, object?> { ["environment"] = environment }, body: body);

    /// <summary>PATCH /api/v1/super-admin/tripgic/environment · operationId: superAdminConfiguration_selectEnvironment · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SuperAdminConfigurationSelectEnvironment(object? body) =>
        _client.Request("PATCH", "/api/v1/super-admin/tripgic/environment", body: body);

    /// <summary>GET /api/v1/super-admin/tripgic/logs · operationId: superAdminConfiguration_logs · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SuperAdminConfigurationLogs() =>
        _client.Request("GET", "/api/v1/super-admin/tripgic/logs");

    /// <summary>POST /api/v1/super-admin/tripgic/logs/{logId}/retry · operationId: superAdminConfiguration_retry · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SuperAdminConfigurationRetry(string logId, object? body) =>
        _client.Request("POST", "/api/v1/super-admin/tripgic/logs/{logId}/retry", new Dictionary<string, object?> { ["logId"] = logId }, body: body);

    /// <summary>GET /api/v1/super-admin/tripgic/monitoring · operationId: superAdminConfiguration_monitoring · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SuperAdminConfigurationMonitoring() =>
        _client.Request("GET", "/api/v1/super-admin/tripgic/monitoring");

    /// <summary>PATCH /api/v1/super-admin/tripgic/services/{service} · operationId: superAdminConfiguration_changeService · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SuperAdminConfigurationChangeService(string service, object? body) =>
        _client.Request("PATCH", "/api/v1/super-admin/tripgic/services/{service}", new Dictionary<string, object?> { ["service"] = service }, body: body);

    /// <summary>POST /api/v1/super-admin/tripgic/services/{service}/test · operationId: superAdminConfiguration_testConnection · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SuperAdminConfigurationTestConnection(string service, object? body) =>
        _client.Request("POST", "/api/v1/super-admin/tripgic/services/{service}/test", new Dictionary<string, object?> { ["service"] = service }, body: body);

    /// <summary>GET /api/v1/suppliers/me · operationId: supplier_get_me · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SupplierGetMe() =>
        _client.Request("GET", "/api/v1/suppliers/me");

    /// <summary>PUT /api/v1/suppliers/me · operationId: supplier_put_me · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SupplierPutMe(object? body) =>
        _client.Request("PUT", "/api/v1/suppliers/me", body: body);

    /// <summary>POST /api/v1/suppliers/me/documents · operationId: supplier_post_me_documents · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SupplierPostMeDocuments(object? body) =>
        _client.Request("POST", "/api/v1/suppliers/me/documents", body: body);

    /// <summary>GET /api/v1/suppliers/me/documents/{documentId}/download · operationId: supplier_get_me_documents_documentId_download · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SupplierGetMeDocumentsDocumentIdDownload(string documentId) =>
        _client.Request("GET", "/api/v1/suppliers/me/documents/{documentId}/download", new Dictionary<string, object?> { ["documentId"] = documentId });

    /// <summary>GET /api/v1/suppliers/me/listings · operationId: supplier_get_me_listings · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SupplierGetMeListings() =>
        _client.Request("GET", "/api/v1/suppliers/me/listings");

    /// <summary>PUT /api/v1/suppliers/me/listings/{id} · operationId: supplier_put_me_listings_id · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SupplierPutMeListingsId(string id, object? body) =>
        _client.Request("PUT", "/api/v1/suppliers/me/listings/{id}", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/suppliers/me/submit · operationId: supplier_post_me_submit · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SupplierPostMeSubmit(object? body) =>
        _client.Request("POST", "/api/v1/suppliers/me/submit", body: body);

    /// <summary>POST /api/v1/supply-chain/forecasts · operationId: supplyChain_forecast · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SupplyChainForecast(object? body) =>
        _client.Request("POST", "/api/v1/supply-chain/forecasts", body: body);

    /// <summary>POST /api/v1/supply-chain/optimization · operationId: supplyChain_optimization · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SupplyChainOptimization(object? body) =>
        _client.Request("POST", "/api/v1/supply-chain/optimization", body: body);

    /// <summary>POST /api/v1/tax/invoices · operationId: taxIntelligence_createInvoice · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> TaxIntelligenceCreateInvoice(object? body) =>
        _client.Request("POST", "/api/v1/tax/invoices", body: body);

    /// <summary>GET /api/v1/tax/rules · operationId: taxIntelligence_listRules · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> TaxIntelligenceListRules() =>
        _client.Request("GET", "/api/v1/tax/rules");

    /// <summary>POST /api/v1/tax/rules · operationId: taxIntelligence_createRule · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> TaxIntelligenceCreateRule(object? body) =>
        _client.Request("POST", "/api/v1/tax/rules", body: body);

    /// <summary>POST /api/v1/telegram/account/link · operationId: telegram_completeAccountLink_2 · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> TelegramCompleteAccountLink_2(object? body) =>
        _client.Request("POST", "/api/v1/telegram/account/link", body: body);

    /// <summary>GET /api/v1/telegram/admin/analytics · operationId: telegram_analytics_2 · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> TelegramAnalytics_2() =>
        _client.Request("GET", "/api/v1/telegram/admin/analytics");

    /// <summary>GET /api/v1/telegram/admin/config · operationId: telegram_getConfig_2 · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> TelegramGetConfig_2() =>
        _client.Request("GET", "/api/v1/telegram/admin/config");

    /// <summary>POST /api/v1/telegram/admin/config · operationId: telegram_updateConfig_2 · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> TelegramUpdateConfig_2(object? body) =>
        _client.Request("POST", "/api/v1/telegram/admin/config", body: body);

    /// <summary>POST /api/v1/telegram/admin/disconnect · operationId: telegram_disconnect_2 · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> TelegramDisconnect_2(object? body) =>
        _client.Request("POST", "/api/v1/telegram/admin/disconnect", body: body);

    /// <summary>GET /api/v1/telegram/admin/health · operationId: telegram_health_2 · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> TelegramHealth_2() =>
        _client.Request("GET", "/api/v1/telegram/admin/health");

    /// <summary>POST /api/v1/telegram/admin/set-webhook · operationId: telegram_setWebhook_2 · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> TelegramSetWebhook_2(object? body) =>
        _client.Request("POST", "/api/v1/telegram/admin/set-webhook", body: body);

    /// <summary>POST /api/v1/telegram/admin/test-connection · operationId: telegram_testConnection_2 · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> TelegramTestConnection_2(object? body) =>
        _client.Request("POST", "/api/v1/telegram/admin/test-connection", body: body);

    /// <summary>GET /api/v1/telegram/admin/usage · operationId: telegram_usage_2 · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> TelegramUsage_2() =>
        _client.Request("GET", "/api/v1/telegram/admin/usage");

    /// <summary>POST /api/v1/telegram/checkout/resume · operationId: telegram_resumeCheckout_2 · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> TelegramResumeCheckout_2(object? body) =>
        _client.Request("POST", "/api/v1/telegram/checkout/resume", body: body);

    /// <summary>POST /api/v1/telegram/mini-app/session · operationId: telegram_miniAppSession_2 · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> TelegramMiniAppSession_2(object? body) =>
        _client.Request("POST", "/api/v1/telegram/mini-app/session", body: body);

    /// <summary>GET /api/v1/telegram/vendor/config · operationId: telegram_vendorTelegramConfig_2 · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> TelegramVendorTelegramConfig_2() =>
        _client.Request("GET", "/api/v1/telegram/vendor/config");

    /// <summary>POST /api/v1/telegram/webhook · operationId: telegram_webhookEvent_2 · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> TelegramWebhookEvent_2(object? body) =>
        _client.Request("POST", "/api/v1/telegram/webhook", body: body);

    /// <summary>GET /api/v1/tenants/tenants · operationId: saasTenant_listTenants · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SaasTenantListTenants() =>
        _client.Request("GET", "/api/v1/tenants/tenants");

    /// <summary>POST /api/v1/tenants/tenants · operationId: saasTenant_createTenant · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SaasTenantCreateTenant(object? body) =>
        _client.Request("POST", "/api/v1/tenants/tenants", body: body);

    /// <summary>POST /api/v1/tenants/tenants/{id}/subscriptions · operationId: saasTenant_createSubscription · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SaasTenantCreateSubscription(string id, object? body) =>
        _client.Request("POST", "/api/v1/tenants/tenants/{id}/subscriptions", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/tenants/tenants/{id}/usage · operationId: saasTenant_recordUsage · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> SaasTenantRecordUsage(string id, object? body) =>
        _client.Request("POST", "/api/v1/tenants/tenants/{id}/usage", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/themes/branding-footer · operationId: themeStudio_brandingFooter · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ThemeStudioBrandingFooter() =>
        _client.Request("GET", "/api/v1/themes/branding-footer");

    /// <summary>POST /api/v1/themes/branding-footer · operationId: themeStudio_upsertBrandingFooter · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ThemeStudioUpsertBrandingFooter(object? body) =>
        _client.Request("POST", "/api/v1/themes/branding-footer", body: body);

    /// <summary>GET /api/v1/themes/packages · operationId: themeStudio_listPackages · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ThemeStudioListPackages() =>
        _client.Request("GET", "/api/v1/themes/packages");

    /// <summary>POST /api/v1/themes/packages · operationId: themeStudio_createPackage · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> ThemeStudioCreatePackage(object? body) =>
        _client.Request("POST", "/api/v1/themes/packages", body: body);

    /// <summary>GET /api/v1/tripgic/services · operationId: tripgic_get_services · public endpoint (no bearer token required)</summary>
    public Task<object?> TripgicGetServices() =>
        _client.Request("GET", "/api/v1/tripgic/services");

    /// <summary>POST /api/v1/trust-reputation/adjustments · operationId: trustReputation_recordAdjustment · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> TrustReputationRecordAdjustment(object? body) =>
        _client.Request("POST", "/api/v1/trust-reputation/adjustments", body: body);

    /// <summary>POST /api/v1/trust-reputation/audit · operationId: trustReputation_logAudit · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> TrustReputationLogAudit(object? body) =>
        _client.Request("POST", "/api/v1/trust-reputation/audit", body: body);

    /// <summary>POST /api/v1/trust-reputation/factors · operationId: trustReputation_addFactor · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> TrustReputationAddFactor(object? body) =>
        _client.Request("POST", "/api/v1/trust-reputation/factors", body: body);

    /// <summary>GET /api/v1/trust-reputation/scores · operationId: trustReputation_listScores · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> TrustReputationListScores() =>
        _client.Request("GET", "/api/v1/trust-reputation/scores");

    /// <summary>POST /api/v1/trust-reputation/scores · operationId: trustReputation_upsertScore · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> TrustReputationUpsertScore(object? body) =>
        _client.Request("POST", "/api/v1/trust-reputation/scores", body: body);

    /// <summary>GET /api/v1/unified-products/{id} · operationId: unifiedProduct_getProduct · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> UnifiedProductGetProduct(string id) =>
        _client.Request("GET", "/api/v1/unified-products/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>POST /api/v1/unified-products/{id}/attributes · operationId: unifiedProduct_createAttribute · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> UnifiedProductCreateAttribute(string id, object? body) =>
        _client.Request("POST", "/api/v1/unified-products/{id}/attributes", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/unified-products/{id}/extension/animal · operationId: unifiedProduct_createAnimalExt · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> UnifiedProductCreateAnimalExt(string id, object? body) =>
        _client.Request("POST", "/api/v1/unified-products/{id}/extension/animal", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/unified-products/{id}/extension/booking · operationId: unifiedProduct_createBookingExt · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> UnifiedProductCreateBookingExt(string id, object? body) =>
        _client.Request("POST", "/api/v1/unified-products/{id}/extension/booking", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/unified-products/{id}/extension/community · operationId: unifiedProduct_createCommunityExt · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> UnifiedProductCreateCommunityExt(string id, object? body) =>
        _client.Request("POST", "/api/v1/unified-products/{id}/extension/community", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/unified-products/{id}/extension/course · operationId: unifiedProduct_createCourseExt · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> UnifiedProductCreateCourseExt(string id, object? body) =>
        _client.Request("POST", "/api/v1/unified-products/{id}/extension/course", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/unified-products/{id}/extension/membership · operationId: unifiedProduct_createMembershipExt · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> UnifiedProductCreateMembershipExt(string id, object? body) =>
        _client.Request("POST", "/api/v1/unified-products/{id}/extension/membership", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/unified-products/{id}/extension/service · operationId: unifiedProduct_createServiceExt · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> UnifiedProductCreateServiceExt(string id, object? body) =>
        _client.Request("POST", "/api/v1/unified-products/{id}/extension/service", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/unified-products/{id}/extension/stream · operationId: unifiedProduct_createStreamExt · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> UnifiedProductCreateStreamExt(string id, object? body) =>
        _client.Request("POST", "/api/v1/unified-products/{id}/extension/stream", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>PUT /api/v1/unified-products/{id}/type · operationId: unifiedProduct_setType · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> UnifiedProductSetType(string id, object? body) =>
        _client.Request("PUT", "/api/v1/unified-products/{id}/type", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/unified-products/{id}/variations · operationId: unifiedProduct_createVariation · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> UnifiedProductCreateVariation(string id, object? body) =>
        _client.Request("POST", "/api/v1/unified-products/{id}/variations", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/users · operationId: user_listUsers · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> UserListUsers() =>
        _client.Request("GET", "/api/v1/users");

    /// <summary>GET /api/v1/users/{id} · operationId: user_getUserById · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> UserGetUserById(string id) =>
        _client.Request("GET", "/api/v1/users/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>PUT /api/v1/users/{id}/role · operationId: user_updateUserRole · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> UserUpdateUserRole(string id, object? body) =>
        _client.Request("PUT", "/api/v1/users/{id}/role", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>PUT /api/v1/users/{id}/status · operationId: user_updateUserStatus · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> UserUpdateUserStatus(string id, object? body) =>
        _client.Request("PUT", "/api/v1/users/{id}/status", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>PUT /api/v1/users/change-password · operationId: user_changePassword · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> UserChangePassword(object? body) =>
        _client.Request("PUT", "/api/v1/users/change-password", body: body);

    /// <summary>GET /api/v1/users/profile · operationId: user_getProfile · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> UserGetProfile() =>
        _client.Request("GET", "/api/v1/users/profile");

    /// <summary>PUT /api/v1/users/profile · operationId: user_updateProfile · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> UserUpdateProfile(object? body) =>
        _client.Request("PUT", "/api/v1/users/profile", body: body);

    /// <summary>GET /api/v1/vendor-payouts/dashboard · operationId: vendorPayout_dashboard · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VendorPayoutDashboard() =>
        _client.Request("GET", "/api/v1/vendor-payouts/dashboard");

    /// <summary>GET /api/v1/vendor-payouts/earnings · operationId: vendorPayout_earnings · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VendorPayoutEarnings() =>
        _client.Request("GET", "/api/v1/vendor-payouts/earnings");

    /// <summary>GET /api/v1/vendor-payouts/finance · operationId: vendorPayout_financeDashboard · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VendorPayoutFinanceDashboard() =>
        _client.Request("GET", "/api/v1/vendor-payouts/finance");

    /// <summary>GET /api/v1/vendor-payouts/funding · operationId: vendorPayout_fundingAccounts · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VendorPayoutFundingAccounts() =>
        _client.Request("GET", "/api/v1/vendor-payouts/funding");

    /// <summary>PUT /api/v1/vendor-payouts/funding/balance · operationId: vendorPayout_setProviderBalance · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VendorPayoutSetProviderBalance(object? body) =>
        _client.Request("PUT", "/api/v1/vendor-payouts/funding/balance", body: body);

    /// <summary>POST /api/v1/vendor-payouts/orders/{orderId}/confirm-completion · operationId: vendorPayout_completionConfirmation · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VendorPayoutCompletionConfirmation(string orderId, object? body) =>
        _client.Request("POST", "/api/v1/vendor-payouts/orders/{orderId}/confirm-completion", new Dictionary<string, object?> { ["orderId"] = orderId }, body: body);

    /// <summary>POST /api/v1/vendor-payouts/orders/{orderId}/confirm-delivery · operationId: vendorPayout_deliveryConfirmation · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VendorPayoutDeliveryConfirmation(string orderId, object? body) =>
        _client.Request("POST", "/api/v1/vendor-payouts/orders/{orderId}/confirm-delivery", new Dictionary<string, object?> { ["orderId"] = orderId }, body: body);

    /// <summary>GET /api/v1/vendor-payouts/policy · operationId: vendorPayout_getPolicy · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VendorPayoutGetPolicy() =>
        _client.Request("GET", "/api/v1/vendor-payouts/policy");

    /// <summary>PUT /api/v1/vendor-payouts/policy · operationId: vendorPayout_updatePolicy · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VendorPayoutUpdatePolicy(object? body) =>
        _client.Request("PUT", "/api/v1/vendor-payouts/policy", body: body);

    /// <summary>POST /api/v1/vendor-payouts/reconcile · operationId: vendorPayout_reconcile · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VendorPayoutReconcile(object? body) =>
        _client.Request("POST", "/api/v1/vendor-payouts/reconcile", body: body);

    /// <summary>POST /api/v1/vendor-payouts/run-sweep · operationId: vendorPayout_runSweep · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VendorPayoutRunSweep(object? body) =>
        _client.Request("POST", "/api/v1/vendor-payouts/run-sweep", body: body);

    /// <summary>GET /api/v1/vendor-payouts/settlements · operationId: vendorPayout_listSettlements · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VendorPayoutListSettlements() =>
        _client.Request("GET", "/api/v1/vendor-payouts/settlements");

    /// <summary>GET /api/v1/vendor-payouts/settlements/{id} · operationId: vendorPayout_settlementDetail · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VendorPayoutSettlementDetail(string id) =>
        _client.Request("GET", "/api/v1/vendor-payouts/settlements/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>POST /api/v1/vendor-payouts/settlements/{id}/approve · operationId: vendorPayout_approve · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VendorPayoutApprove(string id, object? body) =>
        _client.Request("POST", "/api/v1/vendor-payouts/settlements/{id}/approve", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/vendor-payouts/settlements/{id}/cancel · operationId: vendorPayout_cancel · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VendorPayoutCancel(string id, object? body) =>
        _client.Request("POST", "/api/v1/vendor-payouts/settlements/{id}/cancel", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/vendor-payouts/settlements/{id}/hold · operationId: vendorPayout_hold · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VendorPayoutHold(string id, object? body) =>
        _client.Request("POST", "/api/v1/vendor-payouts/settlements/{id}/hold", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/vendor-payouts/settlements/{id}/ledger · operationId: vendorPayout_settlementLedger · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VendorPayoutSettlementLedger(string id) =>
        _client.Request("GET", "/api/v1/vendor-payouts/settlements/{id}/ledger", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>POST /api/v1/vendor-payouts/settlements/{id}/release · operationId: vendorPayout_release · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VendorPayoutRelease(string id, object? body) =>
        _client.Request("POST", "/api/v1/vendor-payouts/settlements/{id}/release", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/vendor-payouts/settlements/{id}/retry · operationId: vendorPayout_retry · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VendorPayoutRetry(string id, object? body) =>
        _client.Request("POST", "/api/v1/vendor-payouts/settlements/{id}/retry", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/vendor-payouts/settlements/{id}/sync-funding · operationId: vendorPayout_syncFunding · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VendorPayoutSyncFunding(string id, object? body) =>
        _client.Request("POST", "/api/v1/vendor-payouts/settlements/{id}/sync-funding", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/vendor-payouts/webhooks/{provider} · operationId: vendorPayout_payoutWebhook · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VendorPayoutPayoutWebhook(string provider, object? body) =>
        _client.Request("POST", "/api/v1/vendor-payouts/webhooks/{provider}", new Dictionary<string, object?> { ["provider"] = provider }, body: body);

    /// <summary>GET /api/v1/vendor-products · operationId: vendorProduct_list · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VendorProductList() =>
        _client.Request("GET", "/api/v1/vendor-products");

    /// <summary>POST /api/v1/vendor-products · operationId: vendorProduct_save · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VendorProductSave(object? body) =>
        _client.Request("POST", "/api/v1/vendor-products", body: body);

    /// <summary>GET /api/v1/vendor-products/{id} · operationId: vendorProduct_detail · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VendorProductDetail(string id) =>
        _client.Request("GET", "/api/v1/vendor-products/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>POST /api/v1/vendor-products/{id}/duplicate · operationId: vendorProduct_duplicate · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VendorProductDuplicate(string id, object? body) =>
        _client.Request("POST", "/api/v1/vendor-products/{id}/duplicate", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/vendor-products/{id}/inventory/adjust · operationId: vendorProduct_adjustInventory · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VendorProductAdjustInventory(string id, object? body) =>
        _client.Request("POST", "/api/v1/vendor-products/{id}/inventory/adjust", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/vendor-products/{id}/inventory/history · operationId: vendorProduct_inventoryHistoryHandler · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VendorProductInventoryHistoryHandler(string id) =>
        _client.Request("GET", "/api/v1/vendor-products/{id}/inventory/history", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>POST /api/v1/vendor-products/{id}/media/reorder · operationId: vendorProduct_reorderMedia · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VendorProductReorderMedia(string id, object? body) =>
        _client.Request("POST", "/api/v1/vendor-products/{id}/media/reorder", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/vendor-products/{id}/publish · operationId: vendorProduct_publish · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VendorProductPublish(string id, object? body) =>
        _client.Request("POST", "/api/v1/vendor-products/{id}/publish", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/vendor-products/{id}/publish-check · operationId: vendorProduct_publishCheck · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VendorProductPublishCheck(string id) =>
        _client.Request("GET", "/api/v1/vendor-products/{id}/publish-check", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>POST /api/v1/vendor-products/ai/assist · operationId: vendorProduct_aiAssist · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VendorProductAiAssist(object? body) =>
        _client.Request("POST", "/api/v1/vendor-products/ai/assist", body: body);

    /// <summary>GET /api/v1/vendor-products/analytics/overview · operationId: vendorProduct_analytics · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VendorProductAnalytics() =>
        _client.Request("GET", "/api/v1/vendor-products/analytics/overview");

    /// <summary>GET /api/v1/vendor-products/barcode/{code} · operationId: vendorProduct_barcodeLookup · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VendorProductBarcodeLookup(string code) =>
        _client.Request("GET", "/api/v1/vendor-products/barcode/{code}", new Dictionary<string, object?> { ["code"] = code });

    /// <summary>POST /api/v1/vendor-products/bulk · operationId: vendorProduct_bulk · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VendorProductBulk(object? body) =>
        _client.Request("POST", "/api/v1/vendor-products/bulk", body: body);

    /// <summary>GET /api/v1/vendor-products/capabilities · operationId: vendorProduct_mediaCapabilities · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VendorProductMediaCapabilities() =>
        _client.Request("GET", "/api/v1/vendor-products/capabilities");

    /// <summary>GET /api/v1/vendor-products/categories/{categoryId}/attributes · operationId: vendorProduct_categoryAttributes · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VendorProductCategoryAttributes(string categoryId) =>
        _client.Request("GET", "/api/v1/vendor-products/categories/{categoryId}/attributes", new Dictionary<string, object?> { ["categoryId"] = categoryId });

    /// <summary>GET /api/v1/vendor-products/categories/tree · operationId: vendorProduct_categories · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VendorProductCategories() =>
        _client.Request("GET", "/api/v1/vendor-products/categories/tree");

    /// <summary>GET /api/v1/vendor-products/drafts · operationId: vendorProduct_listDrafts · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VendorProductListDrafts() =>
        _client.Request("GET", "/api/v1/vendor-products/drafts");

    /// <summary>POST /api/v1/vendor-products/drafts · operationId: vendorProduct_saveDraft · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VendorProductSaveDraft(object? body) =>
        _client.Request("POST", "/api/v1/vendor-products/drafts", body: body);

    /// <summary>GET /api/v1/vendor-products/drafts/{id} · operationId: vendorProduct_getDraft · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VendorProductGetDraft(string id) =>
        _client.Request("GET", "/api/v1/vendor-products/drafts/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>DELETE /api/v1/vendor-products/drafts/{id} · operationId: vendorProduct_deleteDraft · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VendorProductDeleteDraft(string id) =>
        _client.Request("DELETE", "/api/v1/vendor-products/drafts/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>POST /api/v1/vendor-products/export · operationId: vendorProduct_exportProducts · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VendorProductExportProducts(object? body) =>
        _client.Request("POST", "/api/v1/vendor-products/export", body: body);

    /// <summary>POST /api/v1/vendor-products/import · operationId: vendorProduct_startImport · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VendorProductStartImport(object? body) =>
        _client.Request("POST", "/api/v1/vendor-products/import", body: body);

    /// <summary>GET /api/v1/vendor-products/import/jobs · operationId: vendorProduct_listJobs · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VendorProductListJobs() =>
        _client.Request("GET", "/api/v1/vendor-products/import/jobs");

    /// <summary>GET /api/v1/vendor-products/import/jobs/{jobId} · operationId: vendorProduct_getJob · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VendorProductGetJob(string jobId) =>
        _client.Request("GET", "/api/v1/vendor-products/import/jobs/{jobId}", new Dictionary<string, object?> { ["jobId"] = jobId });

    /// <summary>POST /api/v1/vendor-products/import/jobs/{jobId}/confirm · operationId: vendorProduct_confirmImport · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VendorProductConfirmImport(string jobId, object? body) =>
        _client.Request("POST", "/api/v1/vendor-products/import/jobs/{jobId}/confirm", new Dictionary<string, object?> { ["jobId"] = jobId }, body: body);

    /// <summary>GET /api/v1/vendor-products/import/template · operationId: vendorProduct_importTemplate · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VendorProductImportTemplate() =>
        _client.Request("GET", "/api/v1/vendor-products/import/template");

    /// <summary>GET /api/v1/vendor-products/limits · operationId: vendorProduct_limits · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VendorProductLimits() =>
        _client.Request("GET", "/api/v1/vendor-products/limits");

    /// <summary>GET /api/v1/vendor-products/media · operationId: vendorProduct_mediaLibrary · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VendorProductMediaLibrary() =>
        _client.Request("GET", "/api/v1/vendor-products/media");

    /// <summary>PATCH /api/v1/vendor-products/media/{mediaId} · operationId: vendorProduct_updateMedia · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VendorProductUpdateMedia(string mediaId, object? body) =>
        _client.Request("PATCH", "/api/v1/vendor-products/media/{mediaId}", new Dictionary<string, object?> { ["mediaId"] = mediaId }, body: body);

    /// <summary>DELETE /api/v1/vendor-products/media/{mediaId} · operationId: vendorProduct_deleteMedia · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VendorProductDeleteMedia(string mediaId) =>
        _client.Request("DELETE", "/api/v1/vendor-products/media/{mediaId}", new Dictionary<string, object?> { ["mediaId"] = mediaId });

    /// <summary>POST /api/v1/vendor-products/media/crop-image · operationId: vendorProduct_cropImage · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VendorProductCropImage(object? body) =>
        _client.Request("POST", "/api/v1/vendor-products/media/crop-image", body: body);

    /// <summary>POST /api/v1/vendor-products/media/remove-background · operationId: vendorProduct_removeBg · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VendorProductRemoveBg(object? body) =>
        _client.Request("POST", "/api/v1/vendor-products/media/remove-background", body: body);

    /// <summary>POST /api/v1/vendor-products/media/upload-file · operationId: vendorProduct_uploadFile · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VendorProductUploadFile(object? body) =>
        _client.Request("POST", "/api/v1/vendor-products/media/upload-file", body: body);

    /// <summary>POST /api/v1/vendor-products/media/upload-image · operationId: vendorProduct_uploadImage · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VendorProductUploadImage(object? body) =>
        _client.Request("POST", "/api/v1/vendor-products/media/upload-image", body: body);

    /// <summary>GET /api/v1/vendor-products/promotions · operationId: vendorProduct_listPromotions · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VendorProductListPromotions() =>
        _client.Request("GET", "/api/v1/vendor-products/promotions");

    /// <summary>POST /api/v1/vendor-products/promotions · operationId: vendorProduct_createPromotion · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VendorProductCreatePromotion(object? body) =>
        _client.Request("POST", "/api/v1/vendor-products/promotions", body: body);

    /// <summary>GET /api/v1/vendor-products/reviews · operationId: vendorProduct_reviews · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VendorProductReviews() =>
        _client.Request("GET", "/api/v1/vendor-products/reviews");

    /// <summary>POST /api/v1/vendor-products/reviews/{reviewId}/reply · operationId: vendorProduct_replyReview · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VendorProductReplyReview(string reviewId, object? body) =>
        _client.Request("POST", "/api/v1/vendor-products/reviews/{reviewId}/reply", new Dictionary<string, object?> { ["reviewId"] = reviewId }, body: body);

    /// <summary>POST /api/v1/vendor-products/seo/suggest · operationId: vendorProduct_seoSuggest · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VendorProductSeoSuggest(object? body) =>
        _client.Request("POST", "/api/v1/vendor-products/seo/suggest", body: body);

    /// <summary>GET /api/v1/vendor-products/stats · operationId: vendorProduct_stats · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VendorProductStats() =>
        _client.Request("GET", "/api/v1/vendor-products/stats");

    /// <summary>POST /api/v1/vendor-products/sync · operationId: vendorProduct_startSync · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VendorProductStartSync(object? body) =>
        _client.Request("POST", "/api/v1/vendor-products/sync", body: body);

    /// <summary>POST /api/v1/vendor-products/variations/combinations · operationId: vendorProduct_variationCombinations · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VendorProductVariationCombinations(object? body) =>
        _client.Request("POST", "/api/v1/vendor-products/variations/combinations", body: body);

    /// <summary>GET /api/v1/vendor-products/warehouses · operationId: vendorProduct_listWarehouses · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VendorProductListWarehouses() =>
        _client.Request("GET", "/api/v1/vendor-products/warehouses");

    /// <summary>POST /api/v1/vendor-products/warehouses · operationId: vendorProduct_createWarehouse · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VendorProductCreateWarehouse(object? body) =>
        _client.Request("POST", "/api/v1/vendor-products/warehouses", body: body);

    /// <summary>GET /api/v1/vendor-products/warehouses/stock · operationId: vendorProduct_warehouseStock · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VendorProductWarehouseStock() =>
        _client.Request("GET", "/api/v1/vendor-products/warehouses/stock");

    /// <summary>POST /api/v1/vendor-products/warehouses/stock · operationId: vendorProduct_upsertWarehouseStock · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VendorProductUpsertWarehouseStock(object? body) =>
        _client.Request("POST", "/api/v1/vendor-products/warehouses/stock", body: body);

    /// <summary>GET /api/v1/vendor-products/warehouses/transfers · operationId: vendorProduct_listTransfers · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VendorProductListTransfers() =>
        _client.Request("GET", "/api/v1/vendor-products/warehouses/transfers");

    /// <summary>POST /api/v1/vendor-products/warehouses/transfers · operationId: vendorProduct_createTransfer · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VendorProductCreateTransfer(object? body) =>
        _client.Request("POST", "/api/v1/vendor-products/warehouses/transfers", body: body);

    /// <summary>POST /api/v1/vendor-products/warehouses/transfers/{transferId}/complete · operationId: vendorProduct_completeTransfer · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VendorProductCompleteTransfer(string transferId, object? body) =>
        _client.Request("POST", "/api/v1/vendor-products/warehouses/transfers/{transferId}/complete", new Dictionary<string, object?> { ["transferId"] = transferId }, body: body);

    /// <summary>GET /api/v1/vendor-settlements/accounts · operationId: vendorSettlement_listAccounts · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VendorSettlementListAccounts() =>
        _client.Request("GET", "/api/v1/vendor-settlements/accounts");

    /// <summary>POST /api/v1/vendor-settlements/accounts · operationId: vendorSettlement_upsertAccount · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VendorSettlementUpsertAccount(object? body) =>
        _client.Request("POST", "/api/v1/vendor-settlements/accounts", body: body);

    /// <summary>GET /api/v1/vendor-settlements/accounts/pending · operationId: vendorSettlement_listPendingAccounts · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VendorSettlementListPendingAccounts() =>
        _client.Request("GET", "/api/v1/vendor-settlements/accounts/pending");

    /// <summary>GET /api/v1/vendor-settlements/audit · operationId: vendorSettlement_listAudit · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VendorSettlementListAudit() =>
        _client.Request("GET", "/api/v1/vendor-settlements/audit");

    /// <summary>GET /api/v1/vendor-settlements/batches · operationId: vendorSettlement_listBatches · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VendorSettlementListBatches() =>
        _client.Request("GET", "/api/v1/vendor-settlements/batches");

    /// <summary>POST /api/v1/vendor-settlements/batches · operationId: vendorSettlement_createBatch · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VendorSettlementCreateBatch(object? body) =>
        _client.Request("POST", "/api/v1/vendor-settlements/batches", body: body);

    /// <summary>POST /api/v1/vendor-settlements/batches/{id}/submit · operationId: vendorSettlement_submitBatch · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VendorSettlementSubmitBatch(string id, object? body) =>
        _client.Request("POST", "/api/v1/vendor-settlements/batches/{id}/submit", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/vendor-settlements/daily-job · operationId: vendorSettlement_runDailyJob · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VendorSettlementRunDailyJob(object? body) =>
        _client.Request("POST", "/api/v1/vendor-settlements/daily-job", body: body);

    /// <summary>GET /api/v1/vendor-settlements/dashboard · operationId: vendorSettlement_dashboard · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VendorSettlementDashboard() =>
        _client.Request("GET", "/api/v1/vendor-settlements/dashboard");

    /// <summary>GET /api/v1/vendor-settlements/funds-checks · operationId: vendorSettlement_listFunds · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VendorSettlementListFunds() =>
        _client.Request("GET", "/api/v1/vendor-settlements/funds-checks");

    /// <summary>POST /api/v1/vendor-settlements/funds-checks · operationId: vendorSettlement_recordFunds · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VendorSettlementRecordFunds(object? body) =>
        _client.Request("POST", "/api/v1/vendor-settlements/funds-checks", body: body);

    /// <summary>GET /api/v1/vendor-settlements/rules · operationId: vendorSettlement_listRules · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VendorSettlementListRules() =>
        _client.Request("GET", "/api/v1/vendor-settlements/rules");

    /// <summary>POST /api/v1/vendor-settlements/rules · operationId: vendorSettlement_upsertRule · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VendorSettlementUpsertRule(object? body) =>
        _client.Request("POST", "/api/v1/vendor-settlements/rules", body: body);

    /// <summary>GET /api/v1/vendor-settlements/settlements · operationId: vendorSettlement_listSettlements · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VendorSettlementListSettlements() =>
        _client.Request("GET", "/api/v1/vendor-settlements/settlements");

    /// <summary>POST /api/v1/vendor-settlements/settlements · operationId: vendorSettlement_createSettlement · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VendorSettlementCreateSettlement(object? body) =>
        _client.Request("POST", "/api/v1/vendor-settlements/settlements", body: body);

    /// <summary>POST /api/v1/vendor-settlements/settlements/{id}/approve · operationId: vendorSettlement_approveSettlement · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VendorSettlementApproveSettlement(string id, object? body) =>
        _client.Request("POST", "/api/v1/vendor-settlements/settlements/{id}/approve", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/vendor-settlements/settlements/{id}/eligibility · operationId: vendorSettlement_checkEligibility · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VendorSettlementCheckEligibility(string id, object? body) =>
        _client.Request("POST", "/api/v1/vendor-settlements/settlements/{id}/eligibility", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/vendor-settlements/settlements/{id}/hold · operationId: vendorSettlement_holdSettlement · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VendorSettlementHoldSettlement(string id, object? body) =>
        _client.Request("POST", "/api/v1/vendor-settlements/settlements/{id}/hold", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/vendor-settlements/settlements/{id}/release · operationId: vendorSettlement_releaseSettlement · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VendorSettlementReleaseSettlement(string id, object? body) =>
        _client.Request("POST", "/api/v1/vendor-settlements/settlements/{id}/release", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/vendor-settlements/settlements/{id}/transfer · operationId: vendorSettlement_createTransfer · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VendorSettlementCreateTransfer(string id, object? body) =>
        _client.Request("POST", "/api/v1/vendor-settlements/settlements/{id}/transfer", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/vendor-settlements/transfers · operationId: vendorSettlement_listTransfers · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VendorSettlementListTransfers() =>
        _client.Request("GET", "/api/v1/vendor-settlements/transfers");

    /// <summary>POST /api/v1/vendor-settlements/transfers/{id}/complete · operationId: vendorSettlement_completeTransfer · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VendorSettlementCompleteTransfer(string id, object? body) =>
        _client.Request("POST", "/api/v1/vendor-settlements/transfers/{id}/complete", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/vendor-settlements/transfers/{id}/fail · operationId: vendorSettlement_failTransfer · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VendorSettlementFailTransfer(string id, object? body) =>
        _client.Request("POST", "/api/v1/vendor-settlements/transfers/{id}/fail", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/vendor-settlements/transfers/{id}/submit · operationId: vendorSettlement_submitTransfer · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VendorSettlementSubmitTransfer(string id, object? body) =>
        _client.Request("POST", "/api/v1/vendor-settlements/transfers/{id}/submit", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/vendor-sla/me · operationId: vendorSla_getMySlaScore · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VendorSlaGetMySlaScore() =>
        _client.Request("GET", "/api/v1/vendor-sla/me");

    /// <summary>PUT /api/v1/vendor-sla/me/config · operationId: vendorSla_updateMySlaConfig · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VendorSlaUpdateMySlaConfig(object? body) =>
        _client.Request("PUT", "/api/v1/vendor-sla/me/config", body: body);

    /// <summary>GET /api/v1/vendor-sla/vendors/{vendorId} · operationId: vendorSla_getVendorSlaScore · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VendorSlaGetVendorSlaScore(string vendorId) =>
        _client.Request("GET", "/api/v1/vendor-sla/vendors/{vendorId}", new Dictionary<string, object?> { ["vendorId"] = vendorId });

    /// <summary>GET /api/v1/vendor-success/benchmark · operationId: vendorSuccess_benchmark · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VendorSuccessBenchmark() =>
        _client.Request("GET", "/api/v1/vendor-success/benchmark");

    /// <summary>GET /api/v1/vendor-success/coach · operationId: vendorSuccess_coach · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VendorSuccessCoach() =>
        _client.Request("GET", "/api/v1/vendor-success/coach");

    /// <summary>GET /api/v1/vendor-success/health-score · operationId: vendorSuccess_healthScore · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VendorSuccessHealthScore() =>
        _client.Request("GET", "/api/v1/vendor-success/health-score");

    /// <summary>GET /api/v1/vendor-success/performance · operationId: vendorSuccess_performance · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VendorSuccessPerformance() =>
        _client.Request("GET", "/api/v1/vendor-success/performance");

    /// <summary>POST /api/v1/vendor-success/performance · operationId: vendorSuccess_record · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VendorSuccessRecord(object? body) =>
        _client.Request("POST", "/api/v1/vendor-success/performance", body: body);

    /// <summary>POST /api/v1/vendor/delivery/exceptions/{exceptionId}/resolve · operationId: vendorDelivery_resolveException · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VendorDeliveryResolveException(string exceptionId, object? body) =>
        _client.Request("POST", "/api/v1/vendor/delivery/exceptions/{exceptionId}/resolve", new Dictionary<string, object?> { ["exceptionId"] = exceptionId }, body: body);

    /// <summary>GET /api/v1/vendor/delivery/orders · operationId: vendorDelivery_listFulfilments · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VendorDeliveryListFulfilments() =>
        _client.Request("GET", "/api/v1/vendor/delivery/orders");

    /// <summary>POST /api/v1/vendor/delivery/orders/{groupId}/accept · operationId: vendorDelivery_acceptOrder · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VendorDeliveryAcceptOrder(string groupId, object? body) =>
        _client.Request("POST", "/api/v1/vendor/delivery/orders/{groupId}/accept", new Dictionary<string, object?> { ["groupId"] = groupId }, body: body);

    /// <summary>POST /api/v1/vendor/delivery/orders/{groupId}/dispatch · operationId: vendorDelivery_dispatch · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VendorDeliveryDispatch(string groupId, object? body) =>
        _client.Request("POST", "/api/v1/vendor/delivery/orders/{groupId}/dispatch", new Dictionary<string, object?> { ["groupId"] = groupId }, body: body);

    /// <summary>POST /api/v1/vendor/delivery/orders/{groupId}/prepared · operationId: vendorDelivery_markPrepared · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VendorDeliveryMarkPrepared(string groupId, object? body) =>
        _client.Request("POST", "/api/v1/vendor/delivery/orders/{groupId}/prepared", new Dictionary<string, object?> { ["groupId"] = groupId }, body: body);

    /// <summary>POST /api/v1/vendor/delivery/orders/{groupId}/ready · operationId: vendorDelivery_markReady · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VendorDeliveryMarkReady(string groupId, object? body) =>
        _client.Request("POST", "/api/v1/vendor/delivery/orders/{groupId}/ready", new Dictionary<string, object?> { ["groupId"] = groupId }, body: body);

    /// <summary>POST /api/v1/vendor/delivery/orders/{groupId}/reject · operationId: vendorDelivery_rejectOrder · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VendorDeliveryRejectOrder(string groupId, object? body) =>
        _client.Request("POST", "/api/v1/vendor/delivery/orders/{groupId}/reject", new Dictionary<string, object?> { ["groupId"] = groupId }, body: body);

    /// <summary>GET /api/v1/vendor/delivery/orders/{orderId}/tracking · operationId: vendorDelivery_orderTracking · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VendorDeliveryOrderTracking(string orderId) =>
        _client.Request("GET", "/api/v1/vendor/delivery/orders/{orderId}/tracking", new Dictionary<string, object?> { ["orderId"] = orderId });

    /// <summary>GET /api/v1/vendor/delivery/performance · operationId: vendorDelivery_performance · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VendorDeliveryPerformance() =>
        _client.Request("GET", "/api/v1/vendor/delivery/performance");

    /// <summary>GET /api/v1/vendor/delivery/returns · operationId: vendorDelivery_listReturns · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VendorDeliveryListReturns() =>
        _client.Request("GET", "/api/v1/vendor/delivery/returns");

    /// <summary>POST /api/v1/vendor/delivery/returns/{returnId}/arrange · operationId: vendorDelivery_arrangeReturn · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VendorDeliveryArrangeReturn(string returnId, object? body) =>
        _client.Request("POST", "/api/v1/vendor/delivery/returns/{returnId}/arrange", new Dictionary<string, object?> { ["returnId"] = returnId }, body: body);

    /// <summary>POST /api/v1/vendor/delivery/returns/{returnId}/inspect · operationId: vendorDelivery_inspectReturn · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VendorDeliveryInspectReturn(string returnId, object? body) =>
        _client.Request("POST", "/api/v1/vendor/delivery/returns/{returnId}/inspect", new Dictionary<string, object?> { ["returnId"] = returnId }, body: body);

    /// <summary>POST /api/v1/vendor/delivery/returns/{returnId}/receive · operationId: vendorDelivery_receiveReturn · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VendorDeliveryReceiveReturn(string returnId, object? body) =>
        _client.Request("POST", "/api/v1/vendor/delivery/returns/{returnId}/receive", new Dictionary<string, object?> { ["returnId"] = returnId }, body: body);

    /// <summary>GET /api/v1/vendor/delivery/shipments/{shipmentId} · operationId: vendorDelivery_shipmentDetail · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VendorDeliveryShipmentDetail(string shipmentId) =>
        _client.Request("GET", "/api/v1/vendor/delivery/shipments/{shipmentId}", new Dictionary<string, object?> { ["shipmentId"] = shipmentId });

    /// <summary>POST /api/v1/vendor/delivery/shipments/{shipmentId}/cancel · operationId: vendorDelivery_cancelShipment · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VendorDeliveryCancelShipment(string shipmentId, object? body) =>
        _client.Request("POST", "/api/v1/vendor/delivery/shipments/{shipmentId}/cancel", new Dictionary<string, object?> { ["shipmentId"] = shipmentId }, body: body);

    /// <summary>POST /api/v1/vendor/delivery/shipments/{shipmentId}/exceptions · operationId: vendorDelivery_raiseException · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VendorDeliveryRaiseException(string shipmentId, object? body) =>
        _client.Request("POST", "/api/v1/vendor/delivery/shipments/{shipmentId}/exceptions", new Dictionary<string, object?> { ["shipmentId"] = shipmentId }, body: body);

    /// <summary>GET /api/v1/vendor/delivery/shipments/{shipmentId}/label · operationId: vendorDelivery_label · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VendorDeliveryLabel(string shipmentId) =>
        _client.Request("GET", "/api/v1/vendor/delivery/shipments/{shipmentId}/label", new Dictionary<string, object?> { ["shipmentId"] = shipmentId });

    /// <summary>POST /api/v1/vendor/delivery/shipments/{shipmentId}/waybill · operationId: vendorDelivery_recordWaybill · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VendorDeliveryRecordWaybill(string shipmentId, object? body) =>
        _client.Request("POST", "/api/v1/vendor/delivery/shipments/{shipmentId}/waybill", new Dictionary<string, object?> { ["shipmentId"] = shipmentId }, body: body);

    /// <summary>GET /api/v1/vendor/delivery/track/{trackingNumber} · operationId: vendorDelivery_trackByNumber · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VendorDeliveryTrackByNumber(string trackingNumber) =>
        _client.Request("GET", "/api/v1/vendor/delivery/track/{trackingNumber}", new Dictionary<string, object?> { ["trackingNumber"] = trackingNumber });

    /// <summary>GET /api/v1/visitor-intelligence/analytics · operationId: visitorIntelligence_analyticsSummary · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VisitorIntelligenceAnalyticsSummary() =>
        _client.Request("GET", "/api/v1/visitor-intelligence/analytics");

    /// <summary>GET /api/v1/visitor-intelligence/config · operationId: visitorIntelligence_getConfig · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VisitorIntelligenceGetConfig() =>
        _client.Request("GET", "/api/v1/visitor-intelligence/config");

    /// <summary>PUT /api/v1/visitor-intelligence/config · operationId: visitorIntelligence_updateConfig · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VisitorIntelligenceUpdateConfig(object? body) =>
        _client.Request("PUT", "/api/v1/visitor-intelligence/config", body: body);

    /// <summary>GET /api/v1/visitor-intelligence/map · operationId: visitorIntelligence_liveMap · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VisitorIntelligenceLiveMap() =>
        _client.Request("GET", "/api/v1/visitor-intelligence/map");

    /// <summary>GET /api/v1/visitor-intelligence/online · operationId: visitorIntelligence_online · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VisitorIntelligenceOnline() =>
        _client.Request("GET", "/api/v1/visitor-intelligence/online");

    /// <summary>GET /api/v1/visitor-intelligence/realtime/stream · operationId: visitorIntelligence_realtimeStream · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VisitorIntelligenceRealtimeStream() =>
        _client.Request("GET", "/api/v1/visitor-intelligence/realtime/stream");

    /// <summary>GET /api/v1/visitor-intelligence/reports · operationId: visitorIntelligence_reports · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VisitorIntelligenceReports() =>
        _client.Request("GET", "/api/v1/visitor-intelligence/reports");

    /// <summary>POST /api/v1/visitor-intelligence/session/end · operationId: visitorIntelligence_endSession · public endpoint (no bearer token required)</summary>
    public Task<object?> VisitorIntelligenceEndSession(object? body) =>
        _client.Request("POST", "/api/v1/visitor-intelligence/session/end", body: body);

    /// <summary>POST /api/v1/visitor-intelligence/track · operationId: visitorIntelligence_track · public endpoint (no bearer token required)</summary>
    public Task<object?> VisitorIntelligenceTrack(object? body) =>
        _client.Request("POST", "/api/v1/visitor-intelligence/track", body: body);

    /// <summary>GET /api/v1/visitor-intelligence/traffic-sources · operationId: visitorIntelligence_trafficSources · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VisitorIntelligenceTrafficSources() =>
        _client.Request("GET", "/api/v1/visitor-intelligence/traffic-sources");

    /// <summary>GET /api/v1/voice/calls · operationId: voiceCall_listMyCalls · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VoiceCallListMyCalls() =>
        _client.Request("GET", "/api/v1/voice/calls");

    /// <summary>POST /api/v1/voice/calls · operationId: voiceCall_initiateCall · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VoiceCallInitiateCall(object? body) =>
        _client.Request("POST", "/api/v1/voice/calls", body: body);

    /// <summary>GET /api/v1/voice/calls/{id} · operationId: voiceCall_getCall · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VoiceCallGetCall(string id) =>
        _client.Request("GET", "/api/v1/voice/calls/{id}", new Dictionary<string, object?> { ["id"] = id });

    /// <summary>POST /api/v1/voice/calls/{id}/accept · operationId: voiceCall_acceptCall · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VoiceCallAcceptCall(string id, object? body) =>
        _client.Request("POST", "/api/v1/voice/calls/{id}/accept", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/voice/calls/{id}/answer · operationId: voiceCall_relaySignal_2 · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VoiceCallRelaySignal_2(string id, object? body) =>
        _client.Request("POST", "/api/v1/voice/calls/{id}/answer", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/voice/calls/{id}/end · operationId: voiceCall_endCall · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VoiceCallEndCall(string id, object? body) =>
        _client.Request("POST", "/api/v1/voice/calls/{id}/end", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/voice/calls/{id}/ice · operationId: voiceCall_relaySignal_3 · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VoiceCallRelaySignal_3(string id, object? body) =>
        _client.Request("POST", "/api/v1/voice/calls/{id}/ice", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/voice/calls/{id}/offer · operationId: voiceCall_relaySignal · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VoiceCallRelaySignal(string id, object? body) =>
        _client.Request("POST", "/api/v1/voice/calls/{id}/offer", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>POST /api/v1/voice/calls/{id}/reject · operationId: voiceCall_rejectCall · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> VoiceCallRejectCall(string id, object? body) =>
        _client.Request("POST", "/api/v1/voice/calls/{id}/reject", new Dictionary<string, object?> { ["id"] = id }, body: body);

    /// <summary>GET /api/v1/wallet · operationId: wallet_getMyWallet · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> WalletGetMyWallet() =>
        _client.Request("GET", "/api/v1/wallet");

    /// <summary>GET /api/v1/wallet/{userId} · operationId: wallet_getUserWallet · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> WalletGetUserWallet(string userId) =>
        _client.Request("GET", "/api/v1/wallet/{userId}", new Dictionary<string, object?> { ["userId"] = userId });

    /// <summary>POST /api/v1/wallet/{userId}/freeze · operationId: wallet_freezeWallet · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> WalletFreezeWallet(string userId, object? body) =>
        _client.Request("POST", "/api/v1/wallet/{userId}/freeze", new Dictionary<string, object?> { ["userId"] = userId }, body: body);

    /// <summary>GET /api/v1/wallet/{userId}/reconcile · operationId: wallet_reconcileUserWallet · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> WalletReconcileUserWallet(string userId) =>
        _client.Request("GET", "/api/v1/wallet/{userId}/reconcile", new Dictionary<string, object?> { ["userId"] = userId });

    /// <summary>POST /api/v1/wallet/{userId}/unfreeze · operationId: wallet_unfreezeWallet · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> WalletUnfreezeWallet(string userId, object? body) =>
        _client.Request("POST", "/api/v1/wallet/{userId}/unfreeze", new Dictionary<string, object?> { ["userId"] = userId }, body: body);

    /// <summary>POST /api/v1/wallet/fund · operationId: wallet_fundMyWallet · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> WalletFundMyWallet(object? body) =>
        _client.Request("POST", "/api/v1/wallet/fund", body: body);

    /// <summary>POST /api/v1/wallet/redeem-gift-card · operationId: wallet_redeemGiftCard · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> WalletRedeemGiftCard(object? body) =>
        _client.Request("POST", "/api/v1/wallet/redeem-gift-card", body: body);

    /// <summary>GET /api/v1/wallet/stats · operationId: wallet_getWalletStats · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> WalletGetWalletStats() =>
        _client.Request("GET", "/api/v1/wallet/stats");

    /// <summary>GET /api/v1/wallet/transactions · operationId: wallet_getTransactions · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> WalletGetTransactions() =>
        _client.Request("GET", "/api/v1/wallet/transactions");

    /// <summary>POST /api/v1/wallet/withdraw · operationId: wallet_withdraw · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> WalletWithdraw(object? body) =>
        _client.Request("POST", "/api/v1/wallet/withdraw", body: body);

    /// <summary>POST /api/v1/webhooks/delivery/{providerCode} · operationId: deliveryWebhook_receiveWebhook · public endpoint (no bearer token required)</summary>
    public Task<object?> DeliveryWebhookReceiveWebhook(string providerCode, object? body) =>
        _client.Request("POST", "/api/v1/webhooks/delivery/{providerCode}", new Dictionary<string, object?> { ["providerCode"] = providerCode }, body: body);

    /// <summary>GET /api/v1/whatsapp/admin/analytics · operationId: whatsApp_analytics · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> WhatsAppAnalytics() =>
        _client.Request("GET", "/api/v1/whatsapp/admin/analytics");

    /// <summary>GET /api/v1/whatsapp/admin/config · operationId: whatsApp_getConfig · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> WhatsAppGetConfig() =>
        _client.Request("GET", "/api/v1/whatsapp/admin/config");

    /// <summary>POST /api/v1/whatsapp/admin/config · operationId: whatsApp_updateConfig · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> WhatsAppUpdateConfig(object? body) =>
        _client.Request("POST", "/api/v1/whatsapp/admin/config", body: body);

    /// <summary>GET /api/v1/whatsapp/admin/health · operationId: whatsApp_health · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> WhatsAppHealth() =>
        _client.Request("GET", "/api/v1/whatsapp/admin/health");

    /// <summary>GET /api/v1/whatsapp/admin/usage · operationId: whatsApp_usage · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> WhatsAppUsage() =>
        _client.Request("GET", "/api/v1/whatsapp/admin/usage");

    /// <summary>POST /api/v1/whatsapp/checkout/resume · operationId: whatsApp_resumeCheckout · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> WhatsAppResumeCheckout(object? body) =>
        _client.Request("POST", "/api/v1/whatsapp/checkout/resume", body: body);

    /// <summary>GET /api/v1/whatsapp/webhook · operationId: whatsApp_webhookVerify · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> WhatsAppWebhookVerify() =>
        _client.Request("GET", "/api/v1/whatsapp/webhook");

    /// <summary>POST /api/v1/whatsapp/webhook · operationId: whatsApp_webhookEvent · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> WhatsAppWebhookEvent(object? body) =>
        _client.Request("POST", "/api/v1/whatsapp/webhook", body: body);

    /// <summary>GET /api/v1/wishlist · operationId: wishlist_getMyWishlist · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> WishlistGetMyWishlist() =>
        _client.Request("GET", "/api/v1/wishlist");

    /// <summary>POST /api/v1/wishlist · operationId: wishlist_addToWishlist · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> WishlistAddToWishlist(object? body) =>
        _client.Request("POST", "/api/v1/wishlist", body: body);

    /// <summary>DELETE /api/v1/wishlist/{productId} · operationId: wishlist_removeFromWishlist · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> WishlistRemoveFromWishlist(string productId) =>
        _client.Request("DELETE", "/api/v1/wishlist/{productId}", new Dictionary<string, object?> { ["productId"] = productId });

    /// <summary>GET /api/v1/wishlist/{productId}/status · operationId: wishlist_isInWishlist · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> WishlistIsInWishlist(string productId) =>
        _client.Request("GET", "/api/v1/wishlist/{productId}/status", new Dictionary<string, object?> { ["productId"] = productId });

    /// <summary>POST /api/v1/wishlist/alerts · operationId: wishlist_upsertAlert · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> WishlistUpsertAlert(object? body) =>
        _client.Request("POST", "/api/v1/wishlist/alerts", body: body);

    /// <summary>GET /api/v1/wishlist/alerts/{productId} · operationId: wishlist_getAlertStatus · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> WishlistGetAlertStatus(string productId) =>
        _client.Request("GET", "/api/v1/wishlist/alerts/{productId}", new Dictionary<string, object?> { ["productId"] = productId });

    /// <summary>DELETE /api/v1/wishlist/alerts/{productId} · operationId: wishlist_disableAlert · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> WishlistDisableAlert(string productId) =>
        _client.Request("DELETE", "/api/v1/wishlist/alerts/{productId}", new Dictionary<string, object?> { ["productId"] = productId });

    /// <summary>POST /api/v1/wishlist/items/move · operationId: wishlist_moveItem · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> WishlistMoveItem(object? body) =>
        _client.Request("POST", "/api/v1/wishlist/items/move", body: body);

    /// <summary>POST /api/v1/wishlist/lists · operationId: wishlist_createList · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> WishlistCreateList(object? body) =>
        _client.Request("POST", "/api/v1/wishlist/lists", body: body);

    /// <summary>PATCH /api/v1/wishlist/lists/{listId} · operationId: wishlist_renameList · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> WishlistRenameList(string listId, object? body) =>
        _client.Request("PATCH", "/api/v1/wishlist/lists/{listId}", new Dictionary<string, object?> { ["listId"] = listId }, body: body);

    /// <summary>DELETE /api/v1/wishlist/lists/{listId} · operationId: wishlist_deleteList · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> WishlistDeleteList(string listId) =>
        _client.Request("DELETE", "/api/v1/wishlist/lists/{listId}", new Dictionary<string, object?> { ["listId"] = listId });

    /// <summary>POST /api/v1/wishlist/lists/{listId}/share · operationId: wishlist_shareList · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> WishlistShareList(string listId, object? body) =>
        _client.Request("POST", "/api/v1/wishlist/lists/{listId}/share", new Dictionary<string, object?> { ["listId"] = listId }, body: body);

    /// <summary>GET /api/v1/wishlist/lists/mine · operationId: wishlist_myLists · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> WishlistMyLists() =>
        _client.Request("GET", "/api/v1/wishlist/lists/mine");

    /// <summary>GET /api/v1/wishlist/price-drops · operationId: wishlist_priceDrops · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> WishlistPriceDrops() =>
        _client.Request("GET", "/api/v1/wishlist/price-drops");

    /// <summary>GET /api/v1/wishlist/shared/{token} · operationId: wishlist_getSharedList · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> WishlistGetSharedList(string token) =>
        _client.Request("GET", "/api/v1/wishlist/shared/{token}", new Dictionary<string, object?> { ["token"] = token });

    /// <summary>GET /api/v1/workflows · operationId: workflow_list · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> WorkflowList() =>
        _client.Request("GET", "/api/v1/workflows");

    /// <summary>POST /api/v1/workflows · operationId: workflow_create · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> WorkflowCreate(object? body) =>
        _client.Request("POST", "/api/v1/workflows", body: body);

    /// <summary>GET /api/v1/workflows/runs · operationId: workflow_runs · requires bearer JWT (tenant scoping server-side via RLS)</summary>
    public Task<object?> WorkflowRuns() =>
        _client.Request("GET", "/api/v1/workflows/runs");

}